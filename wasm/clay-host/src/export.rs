//! A project made into a game (docs/research/targets, step A): the engine's player (`npm run build:player`), what it draws with, and of the
//! project only what a game needs, in <project>/builds/web, to put on any web server. Who is in the project, its backups and its plugins
//! are never in it. Also from the command line: clay-host --export=<project's folder>.
use crate::files::below;
use crate::json::{self, quote, J};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

/** what a project can be built for (src/data/targets.ts) */
pub const TARGETS: [&str; 5] = ["web", "mac", "windows", "xbox", "ps5"];
/** what the library's own things are drawn with (src/render/kit/material.ts): in a game that has any */
const KIT: [&str; 4] = ["props.json", "props_albedo.ktx2", "props_normal.ktx2", "props_orm.ktx2"];
/** says that a folder is an export of ours, which may be made again in its place */
const MARK: &str = "clay-build.json";

pub struct Built { pub folder: PathBuf, pub files: usize, pub bytes: u64 }
type No = (u16, String);
fn io_no(what: &Path) -> impl Fn(io::Error) -> No + '_ { move |e| (500, format!("{}: {e}", what.display())) }

struct Out { at: PathBuf, files: usize, bytes: u64 }
impl Out {
    fn write(&mut self, name: &str, b: &[u8]) -> Result<(), No> {
        let to = self.at.join(name);
        if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io_no(d))?; }
        fs::write(&to, b).map_err(io_no(&to))?;
        self.files += 1; self.bytes += b.len() as u64;
        Ok(())
    }
    fn copy(&mut self, from: &Path, name: &str) -> Result<(), No> {
        let to = self.at.join(name);
        if let Some(d) = to.parent() { fs::create_dir_all(d).map_err(io_no(d))?; }
        self.bytes += fs::copy(from, &to).map_err(io_no(from))?;
        self.files += 1;
        Ok(())
    }
    /** a folder as it is, but for what starts with a dot */
    fn all(&mut self, from: &Path, name: &str) -> Result<(), No> {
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
fn obj(at: &Path, f: &str) -> Result<J, No> {
    let t = fs::read_to_string(at.join(f)).map_err(|_| (404, format!("no such project: it has no {f}")))?;
    json::parse(&t).ok().filter(J::is_obj).ok_or((500, format!("{f} cannot be read")))
}
fn escaped(t: &str) -> String { t.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") }
fn is_start(j: &J) -> bool { matches!(j, J::Obj(o) if o.len() == 5) && ["x", "y", "z", "yaw", "pitch"].iter().all(|k| matches!(j.get(k), Some(J::Num(_)))) }

/** `start`: where it is looked at from as it opens (none: as a new project is) */
pub fn web(project: &Path, player: &Path, root: &Path, start: Option<&J>) -> Result<Built, No> {
    let (about, world) = (obj(project, "clay.project.json")?, obj(project, "world.json")?);
    let name = about.get("name").and_then(J::str).unwrap_or("Game");
    if start.is_some_and(|s| !is_start(s)) { return Err((400, "start is x, y, z, yaw and pitch".into())); }
    let page = fs::read_to_string(player.join("play.html")).map_err(|_| (501, format!("the player is not built yet: npm run build:player (looked in {})", player.display())))?;
    let (builds, end) = (project.join("builds"), project.join("builds/web"));
    // (a folder of the same name that is not ours is left alone)
    if end.exists() && !end.join(MARK).is_file() { return Err((409, format!("{} is there, and is not an export of Clay's: move it first", end.display()))); }
    let mut o = Out { at: builds.join(format!(".web-{}", std::process::id())), files: 0, bytes: 0 };
    let _ = fs::remove_dir_all(&o.at);
    let made = (|| -> Result<(), No> {
        o.write("index.html", page.replacen("<title>Game</title>", &format!("<title>{}</title>", escaped(name)), 1).as_bytes())?;
        o.all(&player.join("assets"), "assets")?;
        o.all(&root.join("public/basis"), "basis")?;
        o.copy(&root.join("public/clay/script.js"), "clay/script.js")?;
        for (f, to) in [(player.join("licences.md"), "LICENCES.md"), (root.join("LICENSE"), "LICENCE-CLAY.txt")] { if f.is_file() { o.copy(&f, to)?; } }
        let kept = ["clay", "name", "engine", "block", "grid"].iter().filter_map(|k| about.get(k).map(|v| format!("{}:{}", quote(k), v.text())));
        o.write("project/clay.project.json", format!("{{{}}}", kept.chain(start.map(|s| format!("\"start\":{}", s.text()))).collect::<Vec<_>>().join(",")).as_bytes())?;
        o.write("project/world.json", world.text().as_bytes())?;
        for f in world.get("assetFiles").and_then(J::list).unwrap_or(&[]).iter().filter_map(|f| f.get("file").and_then(J::str)) {
            let from = below(project, &format!("assets/{f}")).ok_or((409, format!("the model {f} is in the world but not in the project's assets")))?;
            o.copy(&from, &format!("project/assets/{f}"))?;
        }
        if world.get("assets").and_then(J::list).unwrap_or(&[]).iter().any(|a| a.get("asset").and_then(J::str).is_some_and(|a| !a.starts_with("imported/"))) {
            for f in KIT { o.copy(&root.join("public/textures").join(f), &format!("textures/{f}"))?; }
        }
        if let Ok(l) = fs::read_dir(project.join("scripts")) {
            for n in l.flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|n| crate::routes::is_script(n)) {
                if let Some(from) = below(project, &format!("scripts/{n}")) { o.copy(&from, &format!("project/scripts/{n}"))?; }
            }
        }
        o.write(MARK, format!("{{\"target\":\"web\",\"name\":{},\"clay\":{}}}\n", quote(name), quote(env!("CARGO_PKG_VERSION"))).as_bytes())
    })();
    // (whole before it takes the last one's place)
    let put = made.and_then(|()| { if end.exists() { fs::remove_dir_all(&end).map_err(io_no(&end))?; } fs::rename(&o.at, &end).map_err(io_no(&end)) });
    if let Err(e) = put { let _ = fs::remove_dir_all(&o.at); return Err(e); }
    Ok(Built { folder: end, files: o.files, bytes: o.bytes })
}
impl Built { pub fn json(&self) -> String { format!("{{\"folder\":{},\"files\":{},\"bytes\":{}}}", quote(&self.folder.to_string_lossy()), self.files, self.bytes) } }

/** what a project is for, as asked: known targets, each with an object of its own */
pub fn targets(j: &J) -> Result<J, No> {
    match j { J::Obj(o) if o.iter().all(|(k, v)| TARGETS.contains(&k.as_str()) && v.is_obj()) => Ok(j.clone()), _ => Err((400, format!("targets are {}", TARGETS.join(", ")))) }
}
/** ... written into its clay.project.json */
pub fn aim(project: &Path, t: J) -> Result<(), No> {
    let J::Obj(mut o) = obj(project, "clay.project.json")? else { return Err((500, "clay.project.json cannot be read".into())) };
    match o.iter_mut().find(|e| e.0 == "targets") { Some(e) => e.1 = t, None => o.push(("targets".into(), t)) }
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
        put(player.join("play.html"), "<title>Game</title>"); put(player.join("assets/a.js"), "a");
        put(root.join("public/basis/b.js"), "b"); put(root.join("public/clay/script.js"), "s"); put(root.join("public/clay/plugins.md"), "x");
        put(p.join("clay.project.json"), r#"{"clay":1,"name":"A <b>","engine":"0.1","block":500,"grid":[65,65],"targets":{"web":{}}}"#);
        put(p.join("world.json"), r#"{"v":1,"settings":{},"blocks":{},"landmarks":{},"assetFiles":[{"file":"m.glb"}]}"#);
        for (f, s) in [("assets/m.glb", "m"), ("assets/unused.glb", "u"), ("scripts/spin.js", "k"), ("scripts/notes.txt", "n"), ("people.json", "keys"), ("backups/1.json", "old"), ("plugins/a.b/main.js", "pl")] { put(p.join(f), s); }
        let start = json::parse(r#"{"x":1,"y":2,"z":3,"yaw":0,"pitch":-0.5}"#).unwrap();
        let b = web(&p, &player, &root, Some(&start)).ok().unwrap();
        let mut l = vec![]; let mut dirs = vec![b.folder.clone()];
        while let Some(d) = dirs.pop() { for e in fs::read_dir(d).unwrap().flatten() { if e.path().is_dir() { dirs.push(e.path()); } else { l.push(e.path().strip_prefix(&b.folder).unwrap().to_string_lossy().replace('\\', "/")); } } }
        l.sort();
        assert_eq!(l, ["assets/a.js", "basis/b.js", "clay-build.json", "clay/script.js", "index.html", "project/assets/m.glb", "project/clay.project.json", "project/scripts/spin.js", "project/world.json"]);
        assert_eq!(b.files, l.len());
        assert_eq!(fs::read_to_string(b.folder.join("index.html")).unwrap(), "<title>A &lt;b&gt;</title>");
        let about = fs::read_to_string(b.folder.join("project/clay.project.json")).unwrap();
        assert!(about.contains("\"start\"") && !about.contains("targets"));
        // again, in its place; never over a folder that is not ours; nothing half made left behind
        assert!(web(&p, &player, &root, None).is_ok());
        fs::remove_file(p.join("assets/m.glb")).unwrap();
        assert_eq!(web(&p, &player, &root, None).err().unwrap().0, 409);
        assert!(b.folder.join("index.html").is_file() && fs::read_dir(p.join("builds")).unwrap().count() == 1);
        fs::remove_file(b.folder.join(MARK)).unwrap();
        assert_eq!(web(&p, &player, &root, None).err().unwrap().0, 409);
        assert!(targets(&json::parse(r#"{"web":{},"xbox":{}}"#).unwrap()).is_ok() && targets(&json::parse(r#"{"dos":{}}"#).unwrap()).is_err());
        fs::remove_dir_all(t).unwrap();
    }
}
