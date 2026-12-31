//! What helps while a script is written: completion, mistakes, renaming. It is TypeScript's own language server (the program `tsc`,
//! Microsoft's, Apache 2.0), one for each page that writes, gone when that page is. It sees none of the project's folder: the page tells
//! it what is in each script, saved or not, and a folder of its own holds only what Clay's scripts can call. So it works the same for a
//! project on another machine, and only this machine's owner has one.
use crate::http::Req;
use crate::json::{self, quote};
use crate::wire::Wire;
use std::collections::BTreeMap;
use std::io::{self, BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{channel, RecvTimeoutError};
use std::sync::Mutex;
use std::time::Duration;

const SETUP: &str = r#"{"compilerOptions":{"checkJs":true,"strict":false,"noImplicitAny":false,"target":"es2024","module":"esnext","moduleResolution":"bundler","lib":["es2024","dom","dom.iterable"],"types":[],"noEmit":true,"paths":{"clay/*":["./clay/*.d.ts"]}},"include":["scripts","plugins"]}"#;
/** one says no more than this at once */
const LONGEST: usize = 32 << 20;

#[derive(Default)]
pub struct Code { on: Mutex<BTreeMap<String, ChildStdin>>, n: AtomicU32 }

/** where the program is: carried by the app, or in a checkout's packages */
fn program(root: &Path) -> Option<PathBuf> {
    let exe = if cfg!(windows) { "tsc.exe" } else { "tsc" };
    let os = match std::env::consts::OS { "macos" => "darwin", "windows" => "win32", o => o };
    let cpu = match std::env::consts::ARCH { "aarch64" => "arm64", "x86_64" => "x64", a => a };
    [root.join("code"), root.join(format!("node_modules/@typescript/typescript-{os}-{cpu}/lib"))].into_iter().map(|d| d.join(exe)).find(|f| f.is_file())
}
/** a folder as an address */
fn uri(p: &Path) -> String {
    let mut s = String::from(if cfg!(windows) { "file:///" } else { "file://" });
    for b in p.to_string_lossy().trim_start_matches(r"\\?\").replace('\\', "/").bytes() {
        if b.is_ascii_alphanumeric() || b"/-._~".contains(&b) { s.push(b as char); } else { s.push_str(&format!("%{b:02X}")); }
    }
    s
}
/** the next thing it says; None when it has ended */
fn next(r: &mut impl BufRead) -> Option<Vec<u8>> {
    let (mut l, mut n) = (String::new(), None);
    loop {
        l.clear();
        if r.read_line(&mut l).ok()? == 0 { return None; }
        let t = l.trim_end();
        if t.is_empty() { break; }
        if let Some((k, v)) = t.split_once(':') { if k.eq_ignore_ascii_case("content-length") { n = v.trim().parse::<usize>().ok(); } }
    }
    let mut b = vec![0; n.filter(|n| *n <= LONGEST)?];
    r.read_exact(&mut b).ok()?;
    Some(b)
}
fn say(to: &mut impl Write, b: &[u8]) -> io::Result<()> { to.write_all(format!("Content-Length: {}\r\n\r\n", b.len()).as_bytes())?; to.write_all(b)?; to.flush() }

/** ended with whatever holds it */
struct Up { child: Child, dir: PathBuf }
impl Drop for Up { fn drop(&mut self) { let _ = self.child.kill(); let _ = self.child.wait(); let _ = std::fs::remove_dir_all(&self.dir); } }

impl Code {
    pub fn there(root: &Path) -> bool { program(root).is_some() }
    fn all(&self) -> std::sync::MutexGuard<'_, BTreeMap<String, ChildStdin>> { self.on.lock().unwrap_or_else(|e| e.into_inner()) }

    fn start(&self, root: &Path) -> Result<Up, String> {
        let exe = program(root).ok_or("this Clay has no help for scripts in it")?;
        let dir = std::env::temp_dir().join(format!("clay-code-{}-{}", std::process::id(), self.n.fetch_add(1, Ordering::Relaxed)));
        let make = || -> io::Result<PathBuf> {
            for d in ["clay", "scripts", "plugins"] { std::fs::create_dir_all(dir.join(d))?; }
            for f in ["script.d.ts", "plugin.d.ts"] { std::fs::copy(root.join("public/clay").join(f), dir.join("clay").join(f))?; }
            std::fs::write(dir.join("jsconfig.json"), SETUP)?;
            // (as the server calls it: a Mac's temporary folder is reached by a link)
            dir.canonicalize()
        };
        let real = make().map_err(|e| { let _ = std::fs::remove_dir_all(&dir); e.to_string() })?;
        match Command::new(&exe).args(["--lsp", "--stdio"]).current_dir(&real).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn() {
            Ok(child) => Ok(Up { child, dir: real }),
            Err(e) => { let _ = std::fs::remove_dir_all(&dir); Err(format!("{}: {e}", exe.display())) }
        }
    }

    /** the page listens, and what the server says is passed on, until the page goes away. Err: nothing was sent */
    pub fn listen(&self, root: &Path, out: &mut Wire) -> Result<(), (u16, String)> {
        let mut up = self.start(root).map_err(|e| (501, e))?;
        let (Some(to), Some(from)) = (up.child.stdin.take(), up.child.stdout.take()) else { return Err((500, "it did not start".into())) };
        let id = crate::door::new_key();
        self.all().insert(id.clone(), to);
        let (tx, rx) = channel();
        std::thread::spawn(move || { let mut r = BufReader::new(from); while let Some(b) = next(&mut r) { if tx.send(b).is_err() { break; } } });
        let mut tell = || -> io::Result<()> {
            out.write_all(format!("HTTP/1.1 200 OK\r\n{}Content-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nevent: ready\ndata: {{\"id\":{},\"root\":{}}}\n\n", crate::http::ALWAYS, quote(&id), quote(&uri(&up.dir))).as_bytes())?;
            loop {
                match rx.recv_timeout(Duration::from_secs(5)) {
                    Ok(mut b) => {
                        // (a line end can only stand between the parts of JSON, and would end the event)
                        for c in &mut b { if matches!(c, b'\n' | b'\r') { *c = b' '; } }
                        out.write_all(b"data: ")?; out.write_all(&b)?; out.write_all(b"\n\n")?;
                    }
                    Err(RecvTimeoutError::Timeout) => out.write_all(b":\n\n")?,
                    Err(RecvTimeoutError::Disconnected) => return out.write_all(b"event: ended\ndata: {}\n\n"),
                }
            }
        };
        let _ = tell();
        self.all().remove(&id);
        Ok(())
    }

    /** what the page says to its own server */
    pub fn tell(&self, r: &Req) -> Result<(), (u16, String)> {
        let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
        if !j.is_obj() { return Err((400, "not a message".into())); }
        let mut on = self.all();
        let to = r.q("id").and_then(|id| on.get_mut(&id)).ok_or((410, "that one has ended".to_string()))?;
        say(to, &r.body).map_err(|e| (410, e.to_string()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn letters_in_and_out() {
        let mut b = Vec::new();
        say(&mut b, b"{\"a\":1}").unwrap(); say(&mut b, "\"\u{e9}\"".as_bytes()).unwrap();
        let mut r = &b[..];
        assert_eq!(next(&mut r).unwrap(), b"{\"a\":1}");
        assert_eq!(next(&mut r).unwrap(), "\"\u{e9}\"".as_bytes());
        assert!(next(&mut r).is_none());
        assert!(next(&mut &b"Content-Length: 99999999999\r\n\r\n"[..]).is_none());
        #[cfg(not(windows))]
        assert_eq!(uri(Path::new("/a b/\u{e9}#1")), "file:///a%20b/%C3%A9%231");
    }
}
