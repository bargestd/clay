//! clay-host [--root=<the checkout>] [--projects=<their folder>] [--port=5280] [--page=<the built editor>] [--key=<a key of your own>] [--shell]
//! --shell: a desktop app started it. That app says on its standard input which folders to open, and when it ends this does.
//! It prints the address to open. That address stays the same from start to start, since a browser ties what it keeps to it.
use clay_host::{door::{new_key, Door}, helper::Helper, http::serve, live::Lives, places::Places, routes::Host};
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::{atomic::{AtomicUsize, Ordering}, Arc};

const MOST: usize = 256;

fn main() {
    let arg = |k: &str| std::env::args().skip(1).find_map(|a| a.strip_prefix(&format!("--{k}=")).map(String::from));
    if let Some(a) = std::env::args().skip(1).find(|a| *a != "--shell" && !["root", "projects", "port", "page", "key"].iter().any(|k| a.starts_with(&format!("--{k}=")))) {
        eprintln!("clay-host does not know {a}\n  clay-host [--root=<folder>] [--projects=<folder>] [--port=5280] [--page=<folder>] [--key=<key>] [--shell]");
        std::process::exit(2);
    }
    let end = |why: String| -> ! { eprintln!("clay-host: {why}"); std::process::exit(1) };
    let root = PathBuf::from(arg("root").unwrap_or(".".into())).canonicalize().unwrap_or_else(|e| end(format!("no such folder: {e}")));
    let port: u16 = arg("port").map_or(Some(5280), |p| p.parse().ok()).unwrap_or_else(|| end("the port is a number".into()));
    let key = arg("key").unwrap_or_else(new_key);
    if key.len() < 16 || !key.bytes().all(|c| c.is_ascii_alphanumeric()) { end("a key is 16 letters and figures or more".into()); }
    let on = TcpListener::bind(("127.0.0.1", port)).unwrap_or_else(|e| end(format!("port {port} cannot be used ({e}): is it running already?")));
    let port = on.local_addr().map_or(port, |a| a.port());
    println!("Clay is at http://localhost:{port}/project.html?key={key}\n  this machine only; {}", root.display());
    let host = Arc::new(Host { page: arg("page").map_or(root.join("dist-editor"), PathBuf::from), places: Places::new(arg("projects").map_or(root.join("projects"), PathBuf::from)), root, door: Door { key, port }, helper: Helper::default(), lives: Lives::default() });
    if std::env::args().any(|a| a == "--shell") {
        let host = host.clone();
        std::thread::spawn(move || { host.places.listen(std::io::stdin().lock()); host.lives.flush(); std::process::exit(0); });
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
            let _ = serve(s, &|r| host.admit(r), &|r, out| host.answer(r, out));
        });
    }
}
