//! A project made into a game (docs/research/targets, step A): the engine's player (`npm run build:player`), what it draws with, and of the
//! project only what a game needs, in <project>/builds/web, to put on any web server. Who is in the project, its backups and its plugins
//! are never in it. For the Mac the same goes into an app of its own (`mac`); for Windows, windows.rs. Also from the command line: clay-host --export=<project's folder>.
use crate::files::below;
use crate::json::{self, quote, J};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/** what a project can be built for (src/data/targets.ts) */
pub const TARGETS: [&str; 5] = ["web", "mac", "windows", "xbox", "ps5"];
/** what the library's own things are drawn with (src/render/kit/material.ts): in a game that has any */
const KIT: [&str; 4] = ["props.json", "props_albedo.ktx2", "props_normal.ktx2", "props_orm.ktx2"];
/** the engine's packs (src/data/packs.ts): what of public/ each draws with, and whether a world has anything of it. One that is on and has nothing in
 *  the world stays out of the game, its code too (packs.json, written with the player: tools/vite.player.config.ts) */
struct Pack { id: &'static str, files: fn(&J) -> &'static [&'static str], used: fn(&J) -> bool }
const PACKS: [Pack; 5] = [
    // (a sky is over everything)
    Pack { id: "sky", files: |_| &[], used: |_| true },
    // (the sea alone draws with pictures: its foam)
    Pack { id: "water", files: |w| if sea(w) { &["water/own"] } else { &[] }, used: |w| sea(w) || ["water", "rivers", "waterFeatures"].iter().any(|k| some(w, k)) },
    // (the trees' models, their pictures and the far trees'; a tree somebody made and planted nowhere is not anything of it)
    Pack { id: "plants", files: |_| &["veg/own", "veg/eden.bin", "veg/shrubs.bin"], used: planted },
    // (the models, and the small lane graph a project's roads are laid over; what roads are made of, where there is one)
    Pack { id: "cars", files: |w| if roads(w) { &["cars/own", "textures/roads_albedo.ktx2", "textures/roads_albedo_etc1s.ktx2", "textures/roads_normal.ktx2", "textures/roads_orm.ktx2"] } else { &["cars/own"] }, used: |w| some(w, "cars") || roads(w) },
    // (Adam's people, their clothes and motions: 118 MB, whoever is placed)
    Pack { id: "people", files: |_| &["people/own"], used: |w| some(w, "people") || some(w, "walks") },
];
fn some(w: &J, key: &str) -> bool { w.get(key).and_then(J::list).is_some_and(|l| !l.is_empty()) }
fn roads(w: &J) -> bool { w.get("paths").is_some_and(|p| some(p, "added")) }
fn planted(w: &J) -> bool { matches!(w.get("blocks"), Some(J::Obj(b)) if b.iter().any(|(_, b)| b.get("plants").is_some_and(|p| some(p, "added")))) }
fn sea(w: &J) -> bool { w.get("settings").and_then(|s| s.get("openSea")).and_then(|s| s.get("on")).is_some_and(|v| v.text() == "true") }
/** a project's own pictures: its icon and what is shown while its game loads. The editor makes them so (src/editor/project/builds.tsx), and nothing else is taken */
pub const PICTURES: [(&str, &[u8]); 2] = [("icon.png", b"\x89PNG\r\n\x1a\n"), ("loading.jpg", &[0xff, 0xd8, 0xff])];
/** says that a folder is an export of ours, which may be made again in its place */
const MARK: &str = "clay-build.json";

pub struct Built { pub folder: PathBuf, pub files: usize, pub bytes: u64 }
pub(crate) type No = (u16, String);
pub(crate) fn io_no(what: &Path) -> impl Fn(io::Error) -> No + '_ { move |e| (500, format!("{}: {e}", what.display())) }

pub(crate) struct Out { pub at: PathBuf, pub files: usize, pub bytes: u64 }
impl Out {
    pub fn write(&mut self, name: &str, b: &[u8]) -> Result<(), No> {
        let to = self.at.join(name);
        if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io_no(d))?; }
        fs::write(&to, b).map_err(io_no(&to))?;
        self.files += 1; self.bytes += b.len() as u64;
        Ok(())
    }
    pub fn copy(&mut self, from: &Path, name: &str) -> Result<(), No> {
        let to = self.at.join(name);
        if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io_no(d))?; }
        self.bytes += fs::copy(from, &to).map_err(io_no(from))?;
        self.files += 1;
        Ok(())
    }
    /** the files of one folder that `take` says yes to */
    pub fn some(&mut self, from: &Path, name: &str, take: &dyn Fn(&str) -> bool) -> Result<(), No> {
        for e in fs::read_dir(from).map_err(io_no(from))?.flatten() {
            let Ok(n) = e.file_name().into_string() else { continue };
            if !n.starts_with('.') && e.path().is_file() && take(&n) { self.copy(&e.path(), &format!("{name}/{n}"))?; }
        }
        Ok(())
    }
    /** a folder as it is, but for what starts with a dot */
    pub fn all(&mut self, from: &Path, name: &str) -> Result<(), No> {
        for e in fs::read_dir(from).map_err(io_no(from))? {
            let e = e.map_err(io_no(from))?;
            let Ok(n) = e.file_name().into_string() else { continue };
            if n.starts_with('.') { continue; }
            let to = if name.is_empty() { n } else { format!("{name}/{n}") };
            if e.file_type().map_err(io_no(from))?.is_dir() { self.all(&e.path(), &to)?; } else { self.copy(&e.path(), &to)?; }
        }
        Ok(())
    }
}
pub(crate) fn obj(at: &Path, f: &str) -> Result<J, No> {
    let t = fs::read_to_string(at.join(f)).map_err(|_| (404, format!("no such project: it has no {f}")))?;
    json::parse(&t).ok().filter(J::is_obj).ok_or((500, format!("{f} cannot be read")))
}
fn escaped(t: &str) -> String { t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") }
fn is_start(j: &J) -> bool { matches!(j, J::Obj(o) if o.len() == 5) && ["x", "y", "z", "yaw", "pitch"].iter().all(|k| matches!(j.get(k), Some(J::Num(_)))) }

/** what games are made of: the player, the checkout or what a desktop app carries of it, and Electron's app for the Mac where there is one */
pub struct Parts { pub player: PathBuf, pub root: PathBuf, pub shell: Option<PathBuf>, /** ~/.clay: where what a target needs is kept */ pub home: PathBuf }

/** the project made for `target`. `start`: where it is looked at from as it opens (none: as a new project is) */
pub fn build(target: &str, project: &Path, from: &Parts, start: Option<&J>) -> Result<Built, No> {
    match target {
        "web" => into(project, "web", |o| { let name = game(o, "", project, from, start)?; mark(o, "web", &name) }),
        "mac" => mac(project, from, start),
        "windows" => crate::windows::windows(project, from, start),
        t if TARGETS.contains(&t) => Err((501, "Clay builds for the web, the Mac and Windows, as yet".into())),
        _ => Err((400, format!("targets are {}", TARGETS.join(", ")))),
    }
}
pub(crate) fn mark(o: &mut Out, target: &str, name: &str) -> Result<(), No> { o.write(MARK, format!("{{\"target\":{},\"name\":{},\"clay\":{}}}\n", quote(target), quote(name), quote(env!("CARGO_PKG_VERSION"))).as_bytes()) }

/** <project>/builds/<folder>, made whole beside the last one before it takes its place. A folder of that name that is not ours is left alone */
pub(crate) fn into(project: &Path, folder: &str, make: impl FnOnce(&mut Out) -> Result<(), No>) -> Result<Built, No> {
    let (builds, end) = (project.join("builds"), project.join("builds").join(folder));
    if end.exists() && !end.join(MARK).is_file() { return Err((409, format!("{} is there, and is not an export of Clay's: move it first", end.display()))); }
    let mut o = Out { at: builds.join(format!(".{folder}-{}", std::process::id())), files: 0, bytes: 0 };
    let _ = fs::remove_dir_all(&o.at);
    let put = make(&mut o).and_then(|()| { if end.exists() { fs::remove_dir_all(&end).map_err(io_no(&end))?; } fs::rename(&o.at, &end).map_err(io_no(&end)) });
    if let Err(e) = put { let _ = fs::remove_dir_all(&o.at); return Err(e); }
    Ok(Built { folder: end, files: o.files, bytes: o.bytes })
}

/** the game itself, in `at` of what is made (with its slash): its page and all the page asks for. Its name */
pub(crate) fn game(o: &mut Out, at: &str, project: &Path, from: &Parts, start: Option<&J>) -> Result<String, No> {
    let (player, root) = (&from.player, &from.root);
    let (about, world) = (obj(project, "clay.project.json")?, obj(project, "world.json")?);
    let name = about.get("name").and_then(J::str).unwrap_or("Game");
    if start.is_some_and(|s| !is_start(s)) { return Err((400, "start is x, y, z, yaw and pitch".into())); }
    let page = fs::read_to_string(player.join("play.html")).map_err(|_| (501, format!("the player is not built yet: npm run build:player (looked in {})", player.display())))?;
    // (its icon, or Clay's; the manifest is what a phone puts on its Home Screen, and opens from there with no browser round it)
    let (own, poster) = (below(project, PICTURES[0].0), below(project, PICTURES[1].0));
    let icon = own.or_else(|| Some(root.join("public/icons/icon-512-maskable.png")).filter(|f| f.is_file()));
    let mut page = page.replacen("<title>Game</title>", &format!("<title>{}</title>", escaped(name)), 1).replacen("<b>Game</b>", &format!("<b>{}</b>", escaped(name)), 1);
    let mut head = String::from("<link rel=\"manifest\" href=\"./manifest.json\">");
    if let Some(f) = &icon { o.copy(f, &format!("{at}icon.png"))?; head += "<link rel=\"icon\" type=\"image/png\" href=\"./icon.png\"><link rel=\"apple-touch-icon\" href=\"./icon.png\">"; }
    if let Some(f) = &poster { o.copy(f, &format!("{at}loading.jpg"))?; page = page.replacen("<!-- its picture -->", "<img src=\"./loading.jpg\" alt=\"\">", 1); }
    o.write(&format!("{at}index.html"), page.replacen("<!-- its icon -->", &head, 1).as_bytes())?;
    let icons = if icon.is_some() { "{\"src\":\"icon.png\",\"sizes\":\"512x512\",\"type\":\"image/png\"}" } else { "" };
    o.write(&format!("{at}manifest.json"), format!("{{\"name\":{0},\"short_name\":{0},\"start_url\":\"./\",\"display\":\"fullscreen\",\"background_color\":\"#000000\",\"theme_color\":\"#000000\",\"icons\":[{icons}]}}\n", quote(name)).as_bytes())?;
    // (the packs that are on and used, and of the player's code all but what only the others need)
    let has: Vec<&Pack> = PACKS.iter().filter(|p| about.get("packs").and_then(|k| k.get(p.id)).is_some() && (p.used)(&world)).collect();
    let of = fs::read_to_string(player.join("packs.json")).ok().and_then(|t| json::parse(&t).ok()).unwrap_or(J::Obj(vec![]));
    o.some(&player.join("assets"), &format!("{at}assets"), &|n| of.get(n).and_then(J::list).is_none_or(|l| l.iter().filter_map(J::str).any(|p| has.iter().any(|h| h.id == p))))?;
    for f in has.iter().flat_map(|p| (p.files)(&world)) { let from = root.join("public").join(f); if from.is_dir() { o.all(&from, &format!("{at}{f}"))?; } else { o.copy(&from, &format!("{at}{f}"))?; } }
    o.all(&root.join("public/basis"), &format!("{at}basis"))?;
    o.copy(&root.join("public/clay/script.js"), &format!("{at}clay/script.js"))?;
    for (f, to) in [(player.join("licences.md"), "LICENCES.md"), (root.join("LICENSE"), "LICENCE-CLAY.txt")] { if f.is_file() { o.copy(&f, &format!("{at}{to}"))?; } }
    let kept = ["clay", "name", "engine", "block", "grid"].iter().filter_map(|k| about.get(k).map(|v| format!("{}:{}", quote(k), v.text())));
    o.write(&format!("{at}project/clay.project.json"), format!("{{{}}}", kept.chain((!has.is_empty()).then(|| format!("\"packs\":{{{}}}", has.iter().map(|p| format!("{}:{}", quote(p.id), about.get("packs").and_then(|k| k.get(p.id)).map_or("{}".into(), J::text))).collect::<Vec<_>>().join(",")))).chain(start.map(|s| format!("\"start\":{}", s.text()))).collect::<Vec<_>>().join(",")).as_bytes())?;
    o.write(&format!("{at}project/world.json"), world.text().as_bytes())?;
    for f in world.get("assetFiles").and_then(J::list).unwrap_or(&[]).iter().filter_map(|f| f.get("file").and_then(J::str)) {
        let from = below(project, &format!("assets/{f}")).ok_or((409, format!("the model {f} is in the world but not in the project's assets")))?;
        o.copy(&from, &format!("{at}project/assets/{f}"))?;
    }
    if world.get("assets").and_then(J::list).unwrap_or(&[]).iter().any(|a| a.get("asset").and_then(J::str).is_some_and(|a| !a.starts_with("imported/"))) {
        for f in KIT { o.copy(&root.join("public/textures").join(f), &format!("{at}textures/{f}"))?; }
    }
    if let Ok(l) = fs::read_dir(project.join("scripts")) {
        for n in l.flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|n| crate::routes::is_script(n)) {
            // (of one that is built, as in Rust, what it was built to: what it was written as is nobody's to read)
            let n = match crate::native::kind(&n).map(|k| k.0) {
                Some(b) if !project.join(format!("scripts/{b}.wasm")).is_file() => return Err((409, format!("the script {n} is not built: open it, put right what is wrong and save it"))),
                Some(b) => format!("{b}.wasm"),
                None => n,
            };
            let (Some(from), to) = (below(project, &format!("scripts/{n}")), format!("{at}project/scripts/{n}")) else { continue };
            // (with a count in each loop, for the player to stop one that never ends: src/script/limit.ts. What cannot be read goes as it is)
            let b = fs::read(&from).map_err(io_no(&from))?;
            let counted = if n.ends_with(".wasm") { clay_guard::guard(&b, false).ok() } else { std::str::from_utf8(&b).ok().and_then(clay_guard::counted).map(String::into_bytes) };
            o.write(&to, &counted.unwrap_or(b))?;
        }
    }
    Ok(name.into())
}

/** a name the Finder and the Terminal both take */
pub(crate) fn file_name(n: &str) -> String { let s: String = n.chars().map(|c| if c.is_control() || "/:\\".contains(c) { '-' } else { c }).collect(); let s = s.trim().trim_start_matches('.').trim(); if s.is_empty() { "Game".into() } else { s.into() } }
fn run(cmd: &str, args: &[&std::ffi::OsStr]) -> Result<(), No> {
    let r = std::process::Command::new(cmd).args(args).output().map_err(|e| (500, format!("{cmd}: {e}")))?;
    if r.status.success() { Ok(()) } else { Err((500, format!("{cmd}: {}", String::from_utf8_lossy(&r.stderr).trim()))) }
}
fn plist(f: &Path, verb: &str, key: &str, text: Option<&str>) -> Result<(), No> {
    let mut a: Vec<&std::ffi::OsStr> = vec![verb.as_ref(), key.as_ref()];
    if let Some(t) = text { a.extend(["-string".as_ref(), std::ffi::OsStr::new(t)]); }
    a.push(f.as_os_str());
    run("/usr/bin/plutil", &a)
}
/** the game as an app of its own: Electron's, taken from Clay itself or from the checkout, with the game in it and its name on it. Signed by nobody:
 *  it opens on this Mac, and on another one only after its owner allows it */
fn mac(project: &Path, from: &Parts, start: Option<&J>) -> Result<Built, No> {
    if !cfg!(target_os = "macos") { return Err((501, "an app for the Mac is made on a Mac".into())); }
    let shell = from.shell.as_ref().filter(|s| s.join("Contents/Info.plist").is_file()).ok_or((501, "this Clay has no shell to put a game in: the Electron app of Clay has, and a checkout after npm install in apps/desktop".to_string()))?;
    let (main, icon) = ([from.root.join("shell/main.js"), from.root.join("apps/desktop/game/main.js")].into_iter().find(|f| f.is_file()).ok_or((501, "the game's window is not here (apps/desktop/game)".to_string()))?, from.root.join("public/icons/icon-512-maskable.png"));
    into(project, "mac", |o| {
        let about = obj(project, "clay.project.json")?;
        let name = file_name(about.get("name").and_then(J::str).unwrap_or("Game"));
        // (what macOS knows it by: small letters, figures and dashes; its folder's name has only those)
        let id: String = project.file_name().and_then(|n| n.to_str()).unwrap_or("game").to_lowercase().chars().map(|c| if c.is_ascii_alphanumeric() { c } else { '-' }).collect();
        let (app, inside) = (o.at.join(format!("{name}.app")), format!("{name}.app/Contents/Resources/app/"));
        fs::create_dir_all(&o.at).map_err(io_no(&o.at))?;
        // (cloned, not copied, where the disk can: no room taken and no time)
        run("/bin/cp", &["-Rc".as_ref(), shell.as_os_str(), app.as_os_str()]).or_else(|_| { let _ = fs::remove_dir_all(&app); run("/bin/cp", &["-R".as_ref(), shell.as_os_str(), app.as_os_str()]) })?;
        let (c, res) = (app.join("Contents"), app.join("Contents/Resources"));
        // (Clay's own things out of it, or Electron's)
        for f in ["clay", "app"] { let _ = fs::remove_dir_all(res.join(f)); }
        for f in ["app.asar", "default_app.asar", "electron.icns"] { let _ = fs::remove_file(res.join(f)); }
        let info = c.join("Info.plist");
        let read = std::process::Command::new("/usr/bin/plutil").args(["-extract", "CFBundleExecutable", "raw", "-o", "-"]).arg(&info).output().map_err(io_no(&info))?;
        let was = String::from_utf8_lossy(&read.stdout).trim().to_string();
        if was.is_empty() || was.contains('/') { return Err((500, "the shell does not say what it runs".into())); }
        // (plain letters here only: Apple's codesign falls over at a program called "é")
        fs::rename(c.join("MacOS").join(&was), c.join("MacOS").join(&id)).map_err(io_no(&c))?;
        for (k, v) in [("CFBundleExecutable", id.as_str()), ("CFBundleName", &name), ("CFBundleDisplayName", &name), ("CFBundleIdentifier", &format!("game.clay.{id}")), ("CFBundleIconFile", "game.icns"), ("CFBundleShortVersionString", "1.0"), ("CFBundleVersion", "1.0"), ("LSApplicationCategoryType", "public.app-category.games")] { plist(&info, "-replace", k, Some(v))?; }
        for k in ["CFBundleDocumentTypes", "ElectronAsarIntegrity", "NSAudioCaptureUsageDescription", "NSBluetoothAlwaysUsageDescription", "NSBluetoothPeripheralUsageDescription", "NSCameraUsageDescription", "NSMicrophoneUsageDescription"] { let _ = plist(&info, "-remove", k, None); }
        // (its helpers go by Electron's own name, which it looks for first, whatever the app is called)
        for e in fs::read_dir(c.join("Frameworks")).map_err(io_no(&c))?.flatten() {
            let n = e.file_name().to_string_lossy().into_owned();
            let Some((_, tail)) = n.strip_suffix(".app").and_then(|n| n.split_once(" Helper")) else { continue };
            let (old, new) = (n.trim_end_matches(".app").to_string(), format!("Electron Helper{tail}"));
            if old != new {
                fs::rename(e.path().join("Contents/MacOS").join(&old), e.path().join("Contents/MacOS").join(&new)).map_err(io_no(&e.path()))?;
                for k in ["CFBundleExecutable", "CFBundleName", "CFBundleDisplayName"] { plist(&e.path().join("Contents/Info.plist"), "-replace", k, Some(&new))?; }
                fs::rename(e.path(), e.path().with_file_name(format!("{new}.app"))).map_err(io_no(&e.path()))?;
            }
            let kind: String = tail.to_lowercase().chars().filter(char::is_ascii_alphanumeric).collect();
            plist(&e.path().with_file_name(format!("{new}.app")).join("Contents/Info.plist"), "-replace", "CFBundleIdentifier", Some(&format!("game.clay.{id}.helper{}{kind}", if kind.is_empty() { "" } else { "." })))?;
        }
        if icon.is_file() { run("/usr/bin/sips", &["-s".as_ref(), "format".as_ref(), "icns".as_ref(), icon.as_os_str(), "--out".as_ref(), res.join("game.icns").as_os_str()])?; }
        let dist = shell.with_file_name("");
        for f in ["LICENSE", "LICENSES.chromium.html"] { let (f, to) = (dist.join(f), res.join(format!("electron-{f}"))); if f.is_file() && !to.exists() { fs::copy(&f, &to).map_err(io_no(&f))?; } }
        o.copy(&main, &format!("{inside}main.js"))?;
        o.write(&format!("{inside}package.json"), format!("{{\"name\":{},\"productName\":{},\"version\":\"1.0.0\",\"main\":\"main.js\"}}\n", quote(&id), quote(&name)).as_bytes())?;
        game(o, &format!("{inside}game/"), project, from, start)?;
        run("/usr/bin/codesign", &["--force".as_ref(), "--deep".as_ref(), "--sign".as_ref(), "-".as_ref(), app.as_os_str()])?;
        (o.files, o.bytes) = size(&o.at)?;
        mark(o, "mac", &name)
    })
}
pub(crate) fn size(at: &Path) -> Result<(usize, u64), No> {
    let mut s = (0, 0);
    for e in fs::read_dir(at).map_err(io_no(at))?.flatten() {
        let t = e.file_type().map_err(io_no(at))?;
        if t.is_dir() { let (n, b) = size(&e.path())?; s.0 += n; s.1 += b; } else if t.is_file() { s.0 += 1; s.1 += e.metadata().map_err(io_no(at))?.len(); }
    }
    Ok(s)
}
impl Built { pub fn json(&self) -> String { format!("{{\"folder\":{},\"files\":{},\"bytes\":{}}}", quote(&self.folder.to_string_lossy()), self.files, self.bytes) } }

/** what a project is for, as asked: known targets, each with an object of its own */
pub fn targets(j: &J) -> Result<J, No> {
    match j { J::Obj(o) if o.iter().all(|(k, v)| TARGETS.contains(&k.as_str()) && v.is_obj()) => Ok(j.clone()), _ => Err((400, format!("targets are {}", TARGETS.join(", ")))) }
}
/** the packs a project has on, as asked: known ones, each with an object of its own */
pub fn packs(j: &J) -> Result<J, No> {
    match j { J::Obj(o) if o.iter().all(|(k, v)| PACKS.iter().any(|p| p.id == k) && v.is_obj()) => Ok(j.clone()), _ => Err((400, format!("packs are {}", PACKS.map(|p| p.id).join(", ")))) }
}
/** `key` of a project (targets, packs) written into its clay.project.json */
pub fn aim(project: &Path, key: &str, t: J) -> Result<(), No> {
    let J::Obj(mut o) = obj(project, "clay.project.json")? else { return Err((500, "clay.project.json cannot be read".into())) };
    match o.iter_mut().find(|e| e.0 == key) { Some(e) => e.1 = t, None => o.push((key.into(), t)) }
    let f = project.join("clay.project.json");
    crate::files::whole(&f, (J::Obj(o).pretty() + "\n").as_bytes()).map_err(io_no(&f))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_game_and_nothing_else() {
        let t = std::env::temp_dir().join(format!("clay-export-{}", std::process::id()));
        let (p, player, root) = (t.join("mine"), t.join("player"), t.join("root"));
        let put = |f: PathBuf, s: &str| { fs::create_dir_all(f.parent().unwrap()).unwrap(); fs::write(f, s).unwrap(); };
        put(player.join("play.html"), "<title>Game</title><!-- its icon --><!-- its picture --><b>Game</b>"); put(p.join("loading.jpg"), "j"); put(root.join("public/icons/icon-512-maskable.png"), "clay"); put(player.join("assets/a.js"), "a"); put(player.join("assets/s.js"), "sky"); put(player.join("packs.json"), r#"{"s.js":["sky"]}"#);
        put(root.join("public/basis/b.js"), "b"); put(root.join("public/clay/script.js"), "s"); put(root.join("public/clay/plugins.md"), "x");
        put(p.join("clay.project.json"), r#"{"clay":1,"name":"A <b>","engine":"0.1","block":500,"grid":[65,65],"targets":{"web":{}}}"#);
        put(p.join("world.json"), r#"{"v":1,"settings":{},"blocks":{},"landmarks":{},"assetFiles":[{"file":"m.glb"}]}"#);
        for (f, s) in [("assets/m.glb", "m"), ("assets/unused.glb", "u"), ("scripts/spin.js", "for (;;) k()"), ("scripts/odd.js", "for (;;"), ("scripts/notes.txt", "n"), ("people.json", "keys"), ("backups/1.json", "old"), ("plugins/a.b/main.js", "pl")] { put(p.join(f), s); }
        let from = Parts { player: player.clone(), root: root.clone(), shell: None, home: t.join("home") };
        let web = |p: &Path, _: &Path, _: &Path, s: Option<&J>| build("web", p, &from, s);
        assert_eq!(build("xbox", &p, &from, None).err().unwrap().0, 501); assert_eq!(build("mac", &p, &from, None).err().unwrap().0, 501);
        assert_eq!((file_name("A/b: c"), file_name(" .. ")), ("A-b- c".into(), "Game".to_string()));
        let start = json::parse(r#"{"x":1,"y":2,"z":3,"yaw":0,"pitch":-0.5}"#).unwrap();
        let b = web(&p, &player, &root, Some(&start)).ok().unwrap();
        let mut l = vec![]; let mut dirs = vec![b.folder.clone()];
        while let Some(d) = dirs.pop() { for e in fs::read_dir(d).unwrap().flatten() { if e.path().is_dir() { dirs.push(e.path()); } else { l.push(e.path().strip_prefix(&b.folder).unwrap().to_string_lossy().replace('\\', "/")); } } }
        l.sort();
        assert_eq!(l, ["assets/a.js", "basis/b.js", "clay-build.json", "clay/script.js", "icon.png", "index.html", "loading.jpg", "manifest.json", "project/assets/m.glb", "project/clay.project.json", "project/scripts/odd.js", "project/scripts/spin.js", "project/world.json"]);
        assert_eq!(b.files, l.len());
        // (a count in its loops; what cannot be read goes as it is)
        let script = |n: &str| fs::read_to_string(b.folder.join("project/scripts").join(n)).unwrap();
        assert!(script("spin.js").contains("clay.loop") && script("odd.js") == "for (;;");
        let page = fs::read_to_string(b.folder.join("index.html")).unwrap();
        assert!(page.starts_with("<title>A &lt;b&gt;</title><link rel=\"manifest\"") && page.ends_with("<img src=\"./loading.jpg\" alt=\"\"><b>A &lt;b&gt;</b>"));
        assert_eq!(json::parse(&fs::read_to_string(b.folder.join("manifest.json")).unwrap()).unwrap().get("name").and_then(J::str), Some("A <b>"));
        assert_eq!(fs::read_to_string(b.folder.join("icon.png")).unwrap(), "clay"); put(p.join("icon.png"), "own");
        let about = fs::read_to_string(b.folder.join("project/clay.project.json")).unwrap();
        assert!(about.contains("\"start\"") && !about.contains("targets"));
        // (a pack that is on brings its code, and is said in the game's file; off, neither)
        assert!(!about.contains("packs"));
        aim(&p, "packs", packs(&json::parse(r#"{"sky":{}}"#).unwrap()).ok().unwrap()).ok().unwrap();
        assert!(web(&p, &player, &root, None).is_ok() && b.folder.join("assets/s.js").is_file() && fs::read_to_string(b.folder.join("project/clay.project.json")).unwrap().contains("\"packs\":{\"sky\":{}}"));
        assert!(packs(&json::parse(r#"{"moon":{}}"#).unwrap()).is_err());
        // (a road brings what roads are made of, a car alone does not)
        let brings = |s: &str| { let w = json::parse(s).unwrap(); let c = PACKS.iter().find(|k| k.id == "cars").unwrap(); ((c.used)(&w), (c.files)(&w).iter().filter(|f| f.starts_with("textures/roads_")).count()) };
        assert_eq!([brings("{}"), brings(r#"{"cars":[{}]}"#), brings(r#"{"paths":{"added":[{}]}}"#)], [(false, 0), (true, 0), (true, 4)]);
        // again, in its place (now with its own icon); never over a folder that is not ours; nothing half made left behind
        assert!(web(&p, &player, &root, None).is_ok()); assert_eq!(fs::read_to_string(b.folder.join("icon.png")).unwrap(), "own");
        fs::remove_file(p.join("assets/m.glb")).unwrap();
        assert_eq!(web(&p, &player, &root, None).err().unwrap().0, 409);
        assert!(b.folder.join("index.html").is_file() && fs::read_dir(p.join("builds")).unwrap().count() == 1);
        fs::remove_file(b.folder.join(MARK)).unwrap();
        assert_eq!(web(&p, &player, &root, None).err().unwrap().0, 409);
        assert!(targets(&json::parse(r#"{"web":{},"xbox":{}}"#).unwrap()).is_ok() && targets(&json::parse(r#"{"dos":{}}"#).unwrap()).is_err());
        fs::remove_dir_all(t).unwrap();
    }
}
