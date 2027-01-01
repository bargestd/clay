//! New versions of the desktop apps (docs/research/studio, step 10). Each time Clay opens, and every six hours after, it is asked quietly
//! whether there is a newer one, and that is all: it is fetched only when the person says so. What there is to have is a list signed with
//! the maker's own key (Ed25519, its public half in `update.pub`): it names each file and its sum, so where it was fetched from does not
//! matter. Once asked for, the new app is made ready beside the one that runs, and takes its place when that one is closed, or at once.
//! Fetching is the system's own `curl`, with the system's certificates. The Mac only, as yet.
use crate::files::whole;
use crate::http::{Req, Res};
use crate::json::{self, quote, J};
use ring::{digest, signature};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

const FEED: &str = "https://github.com/bargestd/clay/releases/latest/download/latest.json";
const KEY: &str = include_str!("update.pub");
const MOST: u64 = 1 << 30;
const LEFT: &str = ".Clay-update-";

/** a machine's own loopback: the one place a check may put in the stead of the real ones */
pub fn loopback(url: &str) -> bool { url.starts_with("http://127.0.0.1:") }
/** what curl brings: into a file, or given back. Encrypted all the way, but for a check's own server */
pub fn fetch(url: &str, most: u64, secs: u64, to: Option<&Path>, form: Option<&str>) -> Result<Vec<u8>, String> {
    let how = if loopback(url) { "=http" } else { "=https" };
    let mut c = Command::new("curl");
    c.args(["--silent", "--show-error", "--fail", "--location", "--user-agent", "clay", "--connect-timeout", "20", "--proto", how, "--proto-redir", how]).args(["--max-time", &secs.to_string(), "--max-filesize", &most.to_string()]);
    if let Some(p) = to { c.arg("--output").arg(p); }
    // (what is secret goes in by its input, never into its arguments, which every program can read)
    if form.is_some() { c.args(["--data-binary", "@-"]); }
    let mut run = c.arg("--").arg(url).stdin(if form.is_some() { Stdio::piped() } else { Stdio::null() }).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| format!("curl: {e}"))?;
    if let (Some(f), Some(mut i)) = (form, run.stdin.take()) { std::io::Write::write_all(&mut i, f.as_bytes()).map_err(|e| e.to_string())?; }
    let o = run.wait_with_output().map_err(|e| e.to_string())?;
    if !o.status.success() { return Err(String::from_utf8_lossy(&o.stderr).trim().trim_start_matches("curl: ").to_string()); }
    if o.stdout.len() as u64 > most { return Err("it is too long".into()); }
    Ok(o.stdout)
}
/** a big file, however slow the line is and however often it drops: it goes on for as long as anything comes, from where it stopped, and so
    does the next call with the same `to`. Whether it is the right one, the caller asks its sum */
pub fn bring(url: &str, size: u64, to: &Path) -> Result<(), String> {
    let have = || std::fs::metadata(to).map_or(0, |m| m.len());
    let how = if loopback(url) { "=http" } else { "=https" };
    let mut idle = 0;
    loop {
        let was = have();
        if was == size { return Ok(()); }
        if was > size { let _ = std::fs::remove_file(to); return Err("more came than there should be".into()); }
        // (a minute with nothing at all is a line that is gone)
        let o = Command::new("curl").args(["--silent", "--show-error", "--fail", "--location", "--user-agent", "clay", "--connect-timeout", "20", "--speed-limit", "1", "--speed-time", "60", "--continue-at", "-", "--proto", how, "--proto-redir", how])
            .args(["--max-filesize", &size.to_string(), "--output"]).arg(to).arg("--").arg(url).stdin(Stdio::null()).output().map_err(|e| format!("curl: {e}"))?;
        // (it ended as it should, and is not as long as it should be: another file)
        if o.status.success() { return if have() == size { Ok(()) } else { let _ = std::fs::remove_file(to); Err("what came is not the file that was asked for: it was thrown away".into()) }; }
        let why = String::from_utf8_lossy(&o.stderr).trim().trim_start_matches("curl: ").to_string();
        match o.status.code() {
            // (it is not there, or it is longer than it should be: asking again changes nothing)
            Some(22 | 63) => return Err(why),
            // (this server cannot go on from the middle)
            Some(33) => { let _ = std::fs::remove_file(to); }
            _ => {}
        }
        idle = if have() > was { 0 } else { idle + 1 };
        if idle == 8 { return Err(if why.is_empty() { "the line keeps dropping".into() } else { why }); }
        std::thread::sleep(Duration::from_secs(1 << idle.min(5)));
    }
}
fn hex(t: &str) -> Option<Vec<u8>> { let t = t.trim(); (!t.is_empty() && t.len() % 2 == 0 && t.is_ascii()).then(|| (0..t.len()).step_by(2).map(|i| u8::from_str_radix(&t[i..i + 2], 16).ok()).collect())? }
fn version(t: &str) -> Option<[u32; 3]> { let l: Vec<u32> = t.split('.').map(|n| n.parse().ok()).collect::<Option<_>>()?; l.try_into().ok() }
fn run(what: &str, args: &[&std::ffi::OsStr]) -> Result<String, String> {
    let o = Command::new(what).args(args).stdin(Stdio::null()).output().map_err(|e| format!("{what}: {e}"))?;
    if o.status.success() { Ok(String::from_utf8_lossy(&o.stdout).trim().into()) } else { Err(format!("{what}: {}", String::from_utf8_lossy(&o.stderr).trim())) }
}
/** a word of an app's Info.plist */
fn plist(app: &Path, key: &str) -> Result<String, String> { run("plutil", &["-extract".as_ref(), key.as_ref(), "raw".as_ref(), app.join("Contents/Info.plist").as_ref()]) }

/** what the signed list says there is for this app */
#[derive(Debug, PartialEq, Clone)]
struct New { version: String, notes: String, url: String, size: u64, sum: String }
/** None: nothing newer. The signature is checked before a word of the list is read */
fn read(list: &[u8], sig: &str, key: &[u8], now: &str, which: &str) -> Result<Option<New>, String> {
    signature::UnparsedPublicKey::new(&signature::ED25519, key).verify(list, &hex(sig).ok_or("the list has no signature")?).map_err(|_| "the list was not signed by who makes Clay")?;
    let j = json::parse(std::str::from_utf8(list).map_err(|e| e.to_string())?)?;
    let s = |j: &J, k: &str| j.get(k).and_then(J::str).map(String::from).ok_or(format!("the list says no {k}"));
    let v = s(&j, "version")?;
    if version(&v).ok_or("the list's version is not one")? <= version(now).ok_or("this app's version is not one")? { return Ok(None); }
    let f = j.get("files").and_then(|f| f.get(which)).ok_or(format!("version {v} was not made for this kind of computer ({which})"))?;
    let size = match f.get("size") { Some(J::Num(n)) => n.parse().ok(), _ => None }.filter(|n| *n > 0 && *n <= MOST).ok_or("the list says no size")?;
    Ok(Some(New { url: format!("{}{}", s(&j, "at")?, s(f, "name")?), sum: s(f, "sha256")?, notes: s(&j, "notes").unwrap_or_default(), version: v, size }))
}
pub fn sum(p: &Path) -> std::io::Result<String> {
    let (mut f, mut d, mut b) = (std::fs::File::open(p)?, digest::Context::new(&digest::SHA256), vec![0; 1 << 20]);
    loop { let n = f.read(&mut b)?; if n == 0 { break; } d.update(&b[..n]); }
    Ok(d.finish().as_ref().iter().map(|b| format!("{b:02x}")).collect())
}

#[derive(Default)]
struct At { stage: &'static str, why: String, new: Option<New>, ready: Option<PathBuf>, again: Option<Instant>, auto: bool, busy: bool }
pub struct Update { app: PathBuf, which: String, now: String, feed: String, key: Vec<u8>, home: PathBuf, off: String, at: Mutex<At> }

impl Update {
    /** `app`: the app that runs, None where there is none (a checkout, a server). `test`: a check's own feed and key, on this machine alone */
    pub fn new(home: &Path, app: Option<(PathBuf, String)>, test: Option<(String, String)>) -> Arc<Update> {
        let test = test.filter(|t| loopback(&t.0));
        let (feed, key) = test.unwrap_or((FEED.into(), KEY.into()));
        let (app, kind) = app.unwrap_or_default();
        let which = format!("mac-{}{}", if cfg!(target_arch = "aarch64") { "arm64" } else { "x64" }, if kind == "tauri" { "-small" } else { "" });
        let now = if app.as_os_str().is_empty() { String::new() } else { plist(&app, "CFBundleShortVersionString").unwrap_or_default() };
        let key = hex(&key).filter(|k| k.len() == 32).unwrap_or_default();
        let off = if now.is_empty() || !cfg!(target_os = "macos") { "Only the Mac app updates itself" } else if key.is_empty() { "This build of Clay does not update itself" }
            else if app.starts_with("/Volumes") || app.to_string_lossy().contains("/AppTranslocation/") { "Move Clay to Applications, and it will update itself" } else { "" }.to_string();
        let auto = !std::fs::read_to_string(home.join("update.json")).is_ok_and(|t| t.contains("\"auto\": false"));
        let u = Arc::new(Update { app, which, now, feed, key, home: home.into(), off, at: Mutex::new(At { stage: "idle", auto, ..At::default() }) });
        if u.off.is_empty() {
            u.sweep();
            let me = u.clone();
            // (not at once: the page comes first)
            std::thread::spawn(move || { std::thread::sleep(Duration::from_secs(if loopback(&me.feed) { 1 } else { 3 })); loop { if me.lock().auto { me.look(); } let failed = me.lock().stage == "failed"; std::thread::sleep(Duration::from_secs(if failed { 1800 } else { 6 * 3600 })); } });
        }
        u
    }
    fn lock(&self) -> MutexGuard<'_, At> { self.at.lock().unwrap_or_else(|e| e.into_inner()) }
    fn folder(&self) -> PathBuf { self.home.join("updates") }
    fn part(&self, n: &New) -> PathBuf { self.folder().join(format!("{}.dmg", n.sum.chars().filter(char::is_ascii_hexdigit).take(64).collect::<String>())) }
    /** what an update that was broken off left beside the app: only what carries this program's own mark */
    fn sweep(&self) {
        for e in self.app.parent().and_then(|p| std::fs::read_dir(p).ok()).into_iter().flatten().flatten() { if e.file_name().to_string_lossy().starts_with(LEFT) { let _ = std::fs::remove_dir_all(e.path()); } }
    }
    /** begun, unless something is under way or a new one stands ready already */
    fn begin(&self, stage: &'static str) -> bool { let mut g = self.lock(); if g.busy || g.ready.is_some() || !self.off.is_empty() { return false; } g.busy = true; g.stage = stage; g.why.clear(); true }
    fn end(&self, r: Result<&'static str, String>) { let mut g = self.lock(); g.busy = false; match r { Ok(s) => g.stage = s, Err(e) => { eprintln!("update: {e}"); g.stage = "failed"; g.why = e; } } }
    /** is there a newer one: only that is asked, and nothing of it is fetched */
    pub fn look(&self) {
        if !self.begin("looking") { return; }
        let r = self.list();
        // (what came of one before is kept for when it is asked for again; with nothing newer it is of no use)
        if matches!(r, Ok(None)) { let _ = std::fs::remove_dir_all(self.folder()); }
        self.end(r.map(|n| { let s = if n.is_some() { "found" } else { "none" }; self.lock().new = n; s }));
    }
    fn list(&self) -> Result<Option<New>, String> {
        let list = fetch(&self.feed, 1 << 20, 60, None, None)?;
        let sig = fetch(&format!("{}.sig", self.feed), 1000, 60, None, None)?;
        read(&list, &String::from_utf8_lossy(&sig), &self.key, &self.now, &self.which)
    }
    /** the person asked for it: the newest there is now is fetched and made ready */
    pub fn get(&self) {
        if !self.begin("getting") { return; }
        let r = self.list().and_then(|n| match n { None => Ok("none"), Some(new) => self.take(new).map(|p| { self.lock().ready = Some(p); "ready" }) });
        if r.is_ok() { let _ = std::fs::remove_dir_all(self.folder()); }
        self.end(r);
    }
    fn take(&self, new: New) -> Result<PathBuf, String> {
        self.lock().new = Some(new.clone());
        std::fs::create_dir_all(self.folder()).map_err(|e| e.to_string())?;
        let dmg = self.part(&new);
        // (what came of this one before is gone on with; of any other, nothing is kept)
        for e in std::fs::read_dir(self.folder()).into_iter().flatten().flatten() { if e.path() != dmg { let _ = std::fs::remove_file(e.path()); } }
        bring(&new.url, new.size, &dmg)?;
        if sum(&dmg).ok().as_deref() != Some(&*new.sum) { let _ = std::fs::remove_file(&dmg); return Err("what came is not what the list names: it was thrown away".into()); }
        self.unpack(&dmg, &new.version)
    }
    /** beside the app, so that taking its place is one rename */
    fn unpack(&self, dmg: &Path, v: &str) -> Result<PathBuf, String> {
        let (disk, to) = (self.folder().join("disk"), self.app.with_file_name(format!("{LEFT}{v}.app")));
        std::fs::create_dir_all(&disk).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_dir_all(&to);
        std::fs::create_dir(&to).map_err(|e| format!("Clay may not write into {} ({e}): put the new version there by hand", self.app.parent().unwrap_or(&self.app).display()))?;
        let done = (|| {
            run("hdiutil", &["attach".as_ref(), "-quiet".as_ref(), "-nobrowse".as_ref(), "-readonly".as_ref(), "-mountpoint".as_ref(), disk.as_ref(), dmg.as_ref()])?;
            let copied = run("ditto", &[disk.join("Clay.app").as_ref(), to.as_ref()]);
            let _ = run("hdiutil", &["detach".as_ref(), "-quiet".as_ref(), "-force".as_ref(), disk.as_ref()]);
            copied?;
            run("codesign", &["--verify".as_ref(), "--deep".as_ref(), "--strict".as_ref(), to.as_ref()])?;
            if plist(&to, "CFBundleShortVersionString")? != v || plist(&to, "CFBundleIdentifier")? != plist(&self.app, "CFBundleIdentifier")? { return Err("what came is another app".into()); }
            Ok(())
        })();
        if done.is_err() { let _ = std::fs::remove_dir_all(&to); }
        done.map(|_| to)
    }
    /** the app is closing: once it is gone the new one takes its place, and is opened if that was asked */
    pub fn finish(&self, parent: u32) {
        let (ready, again) = { let g = self.lock(); (g.ready.clone(), g.again.is_some_and(|t| t.elapsed() < Duration::from_secs(120))) };
        let Some(new) = ready else { return };
        #[cfg(unix)]
        for _ in 0..200 { if std::os::unix::process::parent_id() != parent { break; } std::thread::sleep(Duration::from_millis(100)); }
        #[cfg(not(unix))]
        let _ = parent;
        let old = self.app.with_file_name(format!("{LEFT}old.app"));
        let put = std::fs::rename(&self.app, &old).and_then(|_| std::fs::rename(&new, &self.app).inspect_err(|_| { let _ = std::fs::rename(&old, &self.app); }));
        if let Err(e) = put { eprintln!("update: {} could not be replaced: {e}", self.app.display()); }
        if again {
            // (what a check gave the first is given to the second)
            let env: Vec<String> = std::env::vars().filter(|(k, _)| k.starts_with("CLAY_")).flat_map(|(k, v)| ["--env".to_string(), format!("{k}={v}")]).collect();
            let _ = Command::new("open").args(env).arg(&self.app).status();
        }
        let _ = std::fs::remove_dir_all(old);
    }

    /** GET how it stands; POST { "do": "look" | "get" | "restart" | "auto", "on": … }: for who is at this machine alone */
    pub fn answer(self: &Arc<Self>, r: &Req) -> Result<Res, (u16, String)> {
        if r.method == "POST" {
            let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
            match j.get("do").and_then(J::str) {
                Some("look") => { let me = self.clone(); std::thread::spawn(move || me.look()); std::thread::sleep(Duration::from_millis(30)); }
                Some("get") => { let me = self.clone(); std::thread::spawn(move || me.get()); std::thread::sleep(Duration::from_millis(30)); }
                Some("restart") => { let mut g = self.lock(); if g.ready.is_none() { return Err((409, "there is nothing to put in its place yet".into())); } g.again = Some(Instant::now()); println!("leave"); }
                Some("auto") => {
                    let on = j.get("on") == Some(&J::Bool(true));
                    std::fs::create_dir_all(&self.home).and_then(|_| whole(&self.home.join("update.json"), format!("{{ \"auto\": {on} }}\n").as_bytes())).map_err(|e| (500, e.to_string()))?;
                    self.lock().auto = on;
                }
                _ => return Err((400, "look, get, restart or auto".into())),
            }
        } else if !r.reads() { return Err((405, String::new())); }
        let g = self.lock();
        let (v, notes, size) = g.new.as_ref().map_or(("", "", 0), |n| (&n.version, &n.notes, n.size));
        let got = g.new.as_ref().filter(|_| g.stage == "getting").map_or(0, |n| std::fs::metadata(self.part(n)).map_or(0, |m| m.len()));
        Ok(Res::json(200, format!("{{\"can\":{},\"now\":{},\"stage\":{},\"why\":{},\"version\":{},\"notes\":{},\"got\":{got},\"size\":{size},\"auto\":{}}}", self.off.is_empty(), quote(&self.now), quote(g.stage), quote(if self.off.is_empty() { &g.why } else { &self.off }), quote(v), quote(notes), g.auto)).with("Cache-Control", "no-store"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /** a server that breaks off after some bytes, each time: all of it comes in the end, in order; and what is not there is said at once */
    #[test]
    fn a_line_that_drops() {
        use std::io::{BufRead, BufReader, Write};
        let whole: Vec<u8> = (0..50_000u32).map(|i| (i % 251) as u8).collect();
        let on = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let at = format!("http://{}/", on.local_addr().unwrap());
        let give = whole.clone();
        std::thread::spawn(move || for s in on.incoming() {
            let mut s = s.unwrap();
            let (mut from, mut there) = (0, true);
            for l in BufReader::new(s.try_clone().unwrap()).lines().map_while(Result::ok).take_while(|l| !l.is_empty()) {
                if l.starts_with("GET /none") { there = false; }
                if let Some(f) = l.to_lowercase().strip_prefix("range: bytes=") { from = f.trim_end_matches('-').parse().unwrap(); }
            }
            if !there { let _ = s.write_all(b"HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\n\r\n"); continue; }
            let left = give.len() - from;
            let _ = s.write_all(format!("HTTP/1.1 206 Partial Content\r\ncontent-range: bytes {from}-{}/{}\r\ncontent-length: {left}\r\n\r\n", give.len() - 1, give.len()).as_bytes());
            let _ = s.write_all(&give[from..give.len().min(from + 20_000)]);
        });
        let to = std::env::temp_dir().join(format!("clay-bring-{}", std::process::id()));
        std::fs::write(&to, &whole[..7]).unwrap();
        bring(&at, whole.len() as u64, &to).unwrap();
        assert!(std::fs::read(&to).unwrap() == whole);
        let _ = std::fs::remove_file(&to);
        assert!(bring(&format!("{at}none"), 9, &to).unwrap_err().contains("404"));
        let _ = std::fs::remove_file(&to);
    }
    use ring::signature::KeyPair;
    #[test]
    fn only_what_is_signed_and_newer() {
        let k = signature::Ed25519KeyPair::from_seed_unchecked(&[7; 32]).unwrap();
        let sign = |t: &str| k.sign(t.as_bytes()).as_ref().iter().map(|b| format!("{b:02x}")).collect::<String>();
        let l = r#"{"version":"0.10.0","at":"https://x/","notes":"n","files":{"mac-arm64":{"name":"a.dmg","size":9,"sha256":"ab"}}}"#;
        let ask = |l: &str, s: &str, now: &str, w: &str| read(l.as_bytes(), s, k.public_key().as_ref(), now, w);
        assert_eq!(ask(l, &sign(l), "0.9.3", "mac-arm64").unwrap().unwrap().url, "https://x/a.dmg");
        assert_eq!(ask(l, &sign(l), "0.10.0", "mac-arm64"), Ok(None));
        assert_eq!(ask(l, &sign(l), "1.0.0", "mac-arm64"), Ok(None));
        assert!(ask(l, &sign(l), "0.9.3", "mac-x64").is_err());
        assert!(ask(&l.replace("0.10.0", "0.11.0"), &sign(l), "0.9.3", "mac-arm64").unwrap_err().contains("not signed"));
        for s in ["", "zz", "00"] { assert!(ask(l, s, "0.9.3", "mac-arm64").is_err()); }
        let big = l.replace(":9,", ":99999999999,");
        assert!(ask(&big, &sign(&big), "0.9.3", "mac-arm64").is_err());
    }
}
