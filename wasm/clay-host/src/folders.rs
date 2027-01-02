//! The folders a project's scripts are in. A script's name is its path from `scripts`, `enemies/move.js`, each part small letters, figures and
//! dashes. What is made, moved and deleted here is a folder, or a file with what it was built to; a file's text is written as before, onto the
//! version it was read at (routes.rs).
use crate::files::alone;
use crate::json::J;
use crate::routes::{is_id, is_script};
use std::fs;
use std::path::Path;

type No = (u16, String);
/** no deeper than this, the file's own name with them */
const DEEP: usize = 8;
/** `enemies/boss`: a folder's, or a script's without its ending */
pub fn path(s: &str) -> bool { s.split('/').count() <= DEEP && s.split('/').all(is_id) }

fn into(dir: &Path, above: &str, deep: usize, out: &mut Vec<String>) {
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let (Ok(n), Ok(t)) = (e.file_name().into_string(), e.file_type()) else { continue };
        let at = format!("{above}{n}");
        // (a link is not followed: it may lead out of the project, or back into itself)
        if t.is_dir() { if is_id(&n) && deep < DEEP { into(&e.path(), &format!("{at}/"), deep + 1, out); out.push(format!("{at}/")); } }
        else if is_script(&n) { out.push(at); }
    }
}
/** every script, and every folder with a stroke at its end */
pub fn all(dir: &Path) -> Vec<String> { let mut l = vec![]; into(dir, "", 1, &mut l); l.sort(); l }
/** is one of the folders it is in a link */
pub fn linked(dir: &Path, name: &str) -> bool {
    let (mut at, parts) = (dir.to_path_buf(), name.split('/').collect::<Vec<_>>());
    parts[..parts.len() - 1].iter().any(|p| { at.push(p); fs::symlink_metadata(&at).is_ok_and(|m| m.is_symlink()) })
}

/** `{"folder": "enemies"}` made; `{"move": "enemies/move.js", "to": "move.js"}`, a file or a folder, never over another; `{"drop": "enemies"}`, a folder
 *  with nothing in it */
pub fn put(dir: &Path, j: &J) -> Result<(), No> {
    let io = |e: std::io::Error| (500, e.to_string());
    let get = |k: &str| j.get(k).and_then(J::str);
    let no = |code: u16, t: &str| Err((code, t.to_string()));
    const NAME: &str = "a folder's name is small letters, figures and dashes";
    if let Some(f) = get("folder") {
        if !path(f) || f.split('/').count() >= DEEP { return no(400, NAME); }
        if linked(dir, &format!("{f}/x")) { return no(403, "that folder is a link to somewhere else"); }
        if dir.join(f).exists() { return no(409, "there is one of that name"); }
        return fs::create_dir_all(dir.join(f)).map_err(io);
    }
    if let Some(f) = get("drop") {
        if !path(f) { return no(400, NAME); }
        if linked(dir, &format!("{f}/x")) { return no(403, "that folder is a link to somewhere else"); }
        // (what the Finder leaves in every folder it has shown is nothing)
        let at = dir.join(f);
        if fs::read_dir(&at).map_err(|_| (404, "no such folder".to_string()))?.flatten().any(|e| e.file_name() != ".DS_Store") { return no(409, "there are files in it"); }
        let _ = fs::remove_file(at.join(".DS_Store"));
        return fs::remove_dir(&at).map_err(io);
    }
    let (Some(from), Some(to)) = (get("move"), get("to")) else { return no(400, "a folder to make, something to move, or a folder to delete") };
    let (a, b) = (is_script(from), is_script(to));
    if a != b || (!a && !(path(from) && path(to) && to.split('/').count() < DEEP)) { return no(400, NAME); }
    if !a && to.starts_with(&format!("{from}/")) { return no(400, "a folder cannot go into itself"); }
    if linked(dir, &format!("{from}/x")) || linked(dir, to) { return no(403, "that folder is a link to somewhere else"); }
    // (what is in it may not come to lie deeper than can be named)
    if !a && all(&dir.join(from)).iter().map(|n| n.trim_end_matches('/').split('/').count()).max().unwrap_or(0) + to.split('/').count() > DEEP { return no(400, "that is too many folders in each other"); }
    alone(|| {
        let (p, q) = (dir.join(from), dir.join(to));
        if !p.exists() { return no(404, "no such file"); }
        if q.exists() { return no(409, "there is one of that name"); }
        if let Some(d) = q.parent() { fs::create_dir_all(d).map_err(io)?; }
        fs::rename(&p, &q).map_err(io)?;
        if let (Some((m, k)), Some((n, l))) = (crate::native::kind(from), crate::native::kind(to)) { let _ = k == l && fs::rename(dir.join(format!("{m}.wasm")), dir.join(format!("{n}.wasm"))).is_ok(); }
        Ok(())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn named_moved_and_never_over_another() {
        let d = std::env::temp_dir().join(format!("clay-folders-{}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        let s = |t: &str| put(&d, &crate::json::parse(t).unwrap()).map_err(|e| e.0);
        assert_eq!(s(r#"{"folder":"a/b"}"#), Ok(())); assert_eq!(s(r#"{"folder":"a"}"#), Err(409)); assert_eq!(s(r#"{"folder":"../a"}"#), Err(400)); assert_eq!(s(r#"{"folder":"A"}"#), Err(400));
        fs::write(d.join("x.rs"), "1").unwrap(); fs::write(d.join("x.wasm"), "2").unwrap(); fs::write(d.join("y.js"), "3").unwrap();
        assert_eq!(s(r#"{"move":"x.rs","to":"a/x.rs"}"#), Ok(())); assert_eq!(all(&d), ["a/", "a/b/", "a/x.rs", "y.js"]); assert!(d.join("a/x.wasm").is_file());
        assert_eq!(s(r#"{"move":"y.js","to":"a/x.rs"}"#), Err(409)); assert_eq!(s(r#"{"move":"a","to":"a/b/c"}"#), Err(400)); assert_eq!(s(r#"{"move":"y.js","to":"../y.js"}"#), Err(400)); assert_eq!(s(r#"{"move":"none","to":"c"}"#), Err(404));
        assert_eq!(s(r#"{"drop":"a"}"#), Err(409)); assert_eq!(s(r#"{"drop":"a/b"}"#), Ok(())); assert_eq!(s(r#"{"move":"a","to":"c/a"}"#), Ok(())); assert_eq!(all(&d), ["c/", "c/a/", "c/a/x.rs", "y.js"]);
        #[cfg(unix)]
        { std::os::unix::fs::symlink("/tmp", d.join("out")).unwrap(); assert!(linked(&d, "out/z.js")); assert_eq!(s(r#"{"move":"y.js","to":"out/y.js"}"#), Err(403)); assert!(!all(&d).contains(&"out/".to_string())); }
        let _ = fs::remove_dir_all(&d);
    }
}
