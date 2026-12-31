//! clay-host [--share] [--far=0.0.0.0:5281] [--cert=<file> --cert-key=<file> --name=<its name>] [--home=<~/.clay>]
//!           [--root=<the checkout>] [--projects=<their folder>] [--port=5280] [--page=<the built editor>] [--key=<a key of your own>] [--shell]
//! --shell: a desktop app started it. That app says on its standard input which folders to open, and when it ends this does.
//! --share: reached from other machines from the start, encrypted, by who was invited (the page has a switch for it too). --far: at what
//! address. With a certificate of your own and the name it is for, people come in by their browser; without, by their own Clay.
//! --app=<Clay.app> --kind=electron|tauri: the app that started it, which it brings up to date (update.rs).
//! --export=<a project's folder>: that project made into a game in its builds/web (or, with --target=mac, an app in builds/mac, or a folder in builds/windows), and nothing else is done. --start: where it is
//! looked at from as it opens, as {"x":…,"y":…,"z":…,"yaw":…,"pitch":…}. --player: the built player (npm run build:player).
//! It prints the address to open. That address stays the same from start to start, since a browser ties what it keeps to it.
use clay_host::{door::{new_key, Door}, export, far::{Far, Own, PORT}, helper::Helper, http::serve, json, live::Lives, places::Places, routes::Host, update::Update, wire::Wire};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::{atomic::{AtomicUsize, Ordering}, Arc};

const MOST: usize = 256;

fn main() {
    let arg = |k: &str| std::env::args().skip(1).find_map(|a| a.strip_prefix(&format!("--{k}=")).map(String::from));
    if let Some(a) = std::env::args().skip(1).find(|a| *a != "--shell" && *a != "--share" && !["root", "projects", "port", "page", "key", "far", "home", "cert", "cert-key", "name", "app", "kind", "player", "export", "start", "target", "electron"].iter().any(|k| a.starts_with(&format!("--{k}=")))) {
        eprintln!("clay-host does not know {a}\n  clay-host [--root=<folder>] [--projects=<folder>] [--port=5280] [--page=<folder>] [--key=<key>] [--shell]\n             [--share] [--far=<address:port>] [--cert=<file> --cert-key=<file> --name=<name>] [--home=<folder>] [--app=<Clay.app> --kind=<which>]\n  clay-host --export=<a project's folder> [--target=web|mac|windows] [--player=<folder>] [--electron=<Electron.app>] [--start=<json>]");
        std::process::exit(2);
    }
    let end = |why: String| -> ! { eprintln!("clay-host: {why}"); std::process::exit(1) };
    let root = PathBuf::from(arg("root").unwrap_or(".".into())).canonicalize().unwrap_or_else(|e| end(format!("no such folder: {e}")));
    let page = arg("page").map_or(root.join("dist-editor"), PathBuf::from);
    let player = arg("player").map(PathBuf::from).unwrap_or_else(|| Some(page.with_file_name("player")).filter(|p| p.is_dir()).unwrap_or(root.join("dist-player")));
    // (Electron's app: what Clay itself runs in, or the checkout's)
    let shell = arg("electron").or_else(|| arg("app").filter(|_| arg("kind").as_deref() == Some("electron"))).map_or(root.join("apps/desktop/node_modules/electron/dist/Electron.app"), PathBuf::from);
    let home = arg("home").or_else(|| std::env::var("CLAY_HOME").ok()).map(PathBuf::from).or_else(|| std::env::var_os("HOME").or(std::env::var_os("USERPROFILE")).map(|h| PathBuf::from(h).join(".clay"))).unwrap_or_else(|| end("no folder of your own: --home=<folder>".into()));
    let parts = export::Parts { player, root: root.clone(), shell: Some(shell), home: home.clone() };
    if let Some(p) = arg("export") {
        let start = arg("start").map(|s| json::parse(&s).unwrap_or_else(|e| end(format!("--start: {e}"))));
        match export::build(arg("target").as_deref().unwrap_or("web"), &PathBuf::from(p), &parts, start.as_ref()) { Ok(b) => { println!("{}", b.json()); return; } Err((_, why)) => end(why) }
    }
    let port: u16 = arg("port").map_or(Some(5280), |p| p.parse().ok()).unwrap_or_else(|| end("the port is a number".into()));
    let key = arg("key").unwrap_or_else(new_key);
    if key.len() < 16 || !key.bytes().all(|c| c.is_ascii_alphanumeric()) { end("a key is 16 letters and figures or more".into()); }
    let on = TcpListener::bind(("127.0.0.1", port)).unwrap_or_else(|e| end(format!("port {port} cannot be used ({e}): is it running already?")));
    let port = on.local_addr().map_or(port, |a| a.port());
    println!("Clay is at http://localhost:{port}/project.html?key={key}\n  this machine only; {}", root.display());
    let own = match (arg("cert"), arg("cert-key"), arg("name")) { (Some(c), Some(k), Some(name)) => Some(Own { name, cert: c.into(), key: k.into() }), (None, None, None) => None, _ => end("--cert, --cert-key and --name go together".into()) };
    let test = std::env::var("CLAY_UPDATE_FEED").ok().zip(std::env::var("CLAY_UPDATE_KEY").ok());
    let update = Update::new(&home, arg("app").map(|a| (PathBuf::from(a), arg("kind").unwrap_or_default())), test);
    let kept = home.clone();
    let far = Far::new(home, arg("far").unwrap_or(format!("0.0.0.0:{PORT}")), own);
    let host = Arc::new(Host { page, parts, places: Places::new(arg("projects").map_or(root.join("projects"), PathBuf::from)).remembering(&kept), root, door: Door { key, port }, helper: Helper::default(), lives: Lives::default(), code: Default::default(), native: Default::default(), kept: kept.clone(), far, update });
    let _ = host.far.host.set(Arc::downgrade(&host));
    if std::env::args().any(|a| a == "--share") { host.far.start().unwrap_or_else(|e| end(format!("other machines: {e}"))); println!("  reached from other machines, by who is invited"); }
    if std::env::args().any(|a| a == "--shell") {
        let host = host.clone();
        #[cfg(unix)]
        let parent = std::os::unix::process::parent_id();
        #[cfg(not(unix))]
        let parent = 0;
        std::thread::spawn(move || { host.places.listen(std::io::stdin().lock()); host.lives.flush(); host.update.finish(parent); std::process::exit(0); });
    }
    let open = Arc::new(AtomicUsize::new(0));
    for s in on.incoming() {
        let Ok(s) = s else { continue };
        if open.fetch_add(1, Ordering::Relaxed) >= MOST { open.fetch_sub(1, Ordering::Relaxed); continue; }
        let (host, open) = (host.clone(), open.clone());
        std::thread::spawn(move || {
            struct Out(Arc<AtomicUsize>);
            impl Drop for Out { fn drop(&mut self) { self.0.fetch_sub(1, Ordering::Relaxed); } }
            let _out = Out(open);
            // (a page that went away is no error)
            let _ = serve(Wire::Plain(s), &|r| host.admit(r), &|r, out| host.answer(r, out));
        });
    }
}
