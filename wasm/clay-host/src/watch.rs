//! What changed in a project's files, told to its page as it happens (server-sent events). The folders are looked over while a
//! page listens and at no other time. A file is told once it has stopped changing, so a picture half written is never read.
use crate::json::quote;
use std::collections::HashMap;
use std::io::Write;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant, SystemTime};

/** a folder watched, and what its files are called by the page */
pub struct Watched { pub dir: PathBuf, pub url: String }
type Seen = HashMap<PathBuf, (u64, SystemTime)>;

fn look(dir: &Path, seen: &mut Seen) {
    let Ok(d) = std::fs::read_dir(dir) else { return };
    for e in d.flatten() {
        let name = e.file_name();
        let n = name.to_string_lossy();
        if n.starts_with('.') || n.ends_with(".tmp") { continue; }
        let Ok(m) = e.metadata() else { continue };
        if m.is_dir() { look(&e.path(), seen); } else if let Ok(t) = m.modified() { seen.insert(e.path(), (m.len(), t)); }
    }
}
/** what is new, changed or gone since `was`, once it is the same twice running; `was` takes in what is told */
fn news(was: &mut Seen, before: &Seen, now: &Seen) -> Vec<(PathBuf, bool)> {
    let mut out: Vec<(PathBuf, bool)> = now.iter().filter(|(p, v)| was.get(*p) != Some(v) && before.get(*p) == Some(v)).map(|(p, _)| (p.clone(), false)).collect();
    out.extend(was.keys().filter(|p| !now.contains_key(*p) && !before.contains_key(*p)).map(|p| (p.clone(), true)));
    for (p, gone) in &out { if *gone { was.remove(p); } else { was.insert(p.clone(), now[p]); } }
    out.sort();
    out
}
fn url_of(w: &[Watched], p: &Path) -> Option<String> {
    w.iter().find_map(|w| p.strip_prefix(&w.dir).ok().map(|r| format!("{}/{}", w.url, r.components().map(|c| c.as_os_str().to_string_lossy()).collect::<Vec<_>>().join("/"))))
}

/** until the page goes away */
pub fn tell(out: &mut TcpStream, w: &[Watched]) {
    let all = || { let mut s = Seen::new(); for w in w { look(&w.dir, &mut s); } s };
    let head = format!("HTTP/1.1 200 OK\r\n{}Content-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 2000\nevent: ready\ndata: {{}}\n\n", crate::http::ALWAYS);
    let mut was = all();
    if out.write_all(head.as_bytes()).is_err() { return; }
    let (mut before, mut spoke) = (was.clone(), Instant::now());
    loop {
        let t = Instant::now();
        let now = all();
        let files: Vec<String> = news(&mut was, &before, &now).into_iter().filter_map(|(p, gone)| Some(format!("{{\"url\":{},\"gone\":{gone}}}", quote(&url_of(w, &p)?)))).collect();
        before = now;
        if !files.is_empty() {
            if out.write_all(format!("event: files\ndata: [{}]\n\n", files.join(",")).as_bytes()).is_err() { return; }
            spoke = Instant::now();
        } else if spoke.elapsed() > Duration::from_secs(5) {
            if out.write_all(b":\n\n").is_err() { return; }
            spoke = Instant::now();
        }
        // (never more than a tenth of one core, however many files there are)
        std::thread::sleep(Duration::from_millis(400).max(t.elapsed() * 9));
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn told_once_it_rests() {
        let at = |n| SystemTime::UNIX_EPOCH + Duration::from_secs(n);
        let s = |l: &[(&str, u64, u64)]| l.iter().map(|x| (PathBuf::from(x.0), (x.1, at(x.2)))).collect::<Seen>();
        let mut was = s(&[("a", 1, 1), ("b", 1, 1)]);
        let (n1, n2, n3) = (s(&[("a", 2, 2)]), s(&[("a", 3, 3)]), s(&[("a", 3, 3), ("c", 1, 4)]));
        let first = was.clone();
        assert!(news(&mut was, &first, &n1).is_empty());
        assert_eq!(news(&mut was, &n1, &n2), vec![("b".into(), true)]);
        assert_eq!(news(&mut was, &n2, &n3), vec![("a".into(), false)]);
        assert_eq!(news(&mut was, &n3, &n3), vec![("c".into(), false)]);
        assert!(news(&mut was, &n3, &n3).is_empty());
    }
}
