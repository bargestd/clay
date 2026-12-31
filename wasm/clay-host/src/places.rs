//! Where the projects are: each in a folder of the projects' folder, and those opened from elsewhere on this machine. Only the program
//! that started this one opens a folder (`listen`: the desktop app, by a dialog or the Finder); no page can ask for one.
use crate::json;
use crate::routes::{folder_name, is_id};
use crate::sha256;
use std::collections::BTreeMap;
use std::io::BufRead;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

pub struct Places { pub dir: PathBuf, opened: Mutex<BTreeMap<String, PathBuf>> }

impl Places {
    pub fn new(dir: PathBuf) -> Places { Places { dir, opened: Mutex::default() } }
    fn all(&self) -> MutexGuard<'_, BTreeMap<String, PathBuf>> { self.opened.lock().unwrap_or_else(|e| e.into_inner()) }
    /** a project's folder; one of the projects' folder need not be there yet */
    pub fn at(&self, id: &str) -> Option<PathBuf> {
        if !is_id(id) { return None; }
        Some(self.all().get(id).cloned().unwrap_or_else(|| self.dir.join(id)))
    }
    pub fn opened(&self) -> Vec<(String, PathBuf)> { self.all().iter().map(|(k, v)| (k.clone(), v.clone())).collect() }

    /** a project's folder, or a file in it. Its id is the same each time: what the page keeps of it unsaved is under that */
    pub fn open(&self, path: &Path) -> Result<String, String> {
        let p = path.canonicalize().map_err(|e| format!("{}: {e}", path.display()))?;
        let at = if p.is_file() { p.parent().ok_or("no folder")?.to_path_buf() } else { p };
        let is = |f: &str| std::fs::read_to_string(at.join(f)).is_ok_and(|t| json::parse(&t).is_ok_and(|j| j.is_obj()));
        if !is("clay.project.json") || !is("world.json") { return Err(format!("{} is not a Clay project: it has no clay.project.json and world.json that can be read", at.display())); }
        let name = at.file_name().and_then(|n| n.to_str()).unwrap_or("project");
        if self.dir.canonicalize().is_ok_and(|d| at.parent() == Some(&d)) && is_id(name) { return Ok(name.into()); }
        let (short, sum) = (folder_name(name), sha256::hex(at.to_string_lossy().as_bytes()));
        let id = format!("{}-{}", if short.is_empty() { "project" } else { &short }, &sum[..8]);
        self.all().insert(id.clone(), at);
        Ok(id)
    }

    /** what the program that started this one says, a line at a time: "open <path>", answered with "opened <id>" or "refused <why>".
     *  When it says no more it has ended, and so does this */
    pub fn listen(&self, from: impl BufRead) {
        for l in from.lines().map_while(Result::ok) {
            if let Some(p) = l.strip_prefix("open ") {
                match self.open(Path::new(p)) { Ok(id) => println!("opened {id}"), Err(e) => println!("refused {}", e.replace('\n', " ")) }
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opening() {
        let t = std::env::temp_dir().join(format!("clay-places-{}", std::process::id()));
        let (inside, out, not) = (t.join("projects/one"), t.join("My World"), t.join("other"));
        for d in [&inside, &out, &not] { std::fs::create_dir_all(d).unwrap(); }
        for d in [&inside, &out] { for f in ["clay.project.json", "world.json"] { std::fs::write(d.join(f), "{}").unwrap(); } }
        let p = Places::new(t.join("projects"));
        assert_eq!(p.open(&inside).unwrap(), "one");
        let id = p.open(&out).unwrap();
        assert!(id.starts_with("my-world-") && p.open(&out.join("world.json")).unwrap() == id);
        assert_eq!(p.at(&id).unwrap(), out.canonicalize().unwrap());
        assert!(p.open(&not).is_err() && p.open(&t.join("none")).is_err() && p.at("../x").is_none());
        std::fs::remove_dir_all(t).unwrap();
    }
}
