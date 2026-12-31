//! The tools that bake are the city's own: Python, Blender and Node programs. What starts them is still JavaScript
//! (tools/host/helper.mjs), run by this program the first time one is asked for and gone when it is; their addresses are passed on
//! to it. They come over into Rust one at a time.
use crate::door::new_key;
use crate::http::{Req, Res};
use std::io::{self, BufRead, BufReader, Read, Write};
use crate::wire::Wire;
use std::net::TcpStream;
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

/** where the person's own terminal looks for programs */
pub fn terminal_path() -> Option<String> {
    let shell = std::env::var("SHELL").ok().filter(|s| Path::new(s).is_absolute())?;
    let o = Command::new(shell).args(["-ilc", "printf '\\n%s' \"clay-path:$PATH\""]).stdin(Stdio::null()).stderr(Stdio::null()).output().ok()?;
    String::from_utf8_lossy(&o.stdout).lines().rev().find_map(|l| l.strip_prefix("clay-path:").map(str::to_string))
}
struct Up { child: Child, port: u16, key: String }
#[derive(Default)]
pub struct Helper(Mutex<Option<Up>>);

impl Helper {
    /** it is there and running (nothing is started) */
    pub fn up(&self) -> bool { self.0.lock().is_ok_and(|mut g| g.as_mut().is_some_and(|u| matches!(u.child.try_wait(), Ok(None)))) }
    fn find(&self, root: &Path) -> Result<(u16, String), String> {
        let mut g = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(u) = g.as_mut() { if matches!(u.child.try_wait(), Ok(None)) { return Ok((u.port, u.key.clone())); } }
        let (key, script) = (new_key(), root.join("tools/host/helper.mjs"));
        if !script.is_file() { return Err("this project has no tools that bake".into()); }
        // (its standard input is held open by us: it ends when that does, however we end)
        let start = |path: Option<String>| {
            let mut c = Command::new("node");
            if let Some(p) = path { c.env("PATH", p); }
            c.arg(&script).current_dir(root).env("CLAY_HELPER_KEY", &key).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn()
        };
        // (an app opened from the Finder is not told where a terminal finds its programs)
        let mut child = start(None).or_else(|e| if e.kind() == io::ErrorKind::NotFound { start(Some(terminal_path().ok_or(e)?)) } else { Err(e) })
            .map_err(|e| format!("the tools that bake need Node, which could not be started: {e}"))?;
        let mut r = BufReader::new(child.stdout.take().ok_or("no output")?);
        let mut l = String::new();
        r.read_line(&mut l).map_err(|e| e.to_string())?;
        let Some(port) = l.trim().strip_prefix("clay-helper ").and_then(|p| p.parse::<u16>().ok()) else { let _ = child.kill(); let _ = child.wait(); return Err("the tools that bake did not start (see this program's window)".into()) };
        std::thread::spawn(move || for l in r.lines().map_while(Result::ok) { println!("{l}"); });
        *g = Some(Up { child, port, key: key.clone() });
        Ok((port, key))
    }
    /** passed on as it came, and the answer back as it comes. Err: an answer of our own, nothing having been sent */
    pub fn pass(&self, root: &Path, r: &Req, out: &mut Wire) -> Result<(), Res> {
        let (port, key) = self.find(root).map_err(|e| Res::new(502, e))?;
        let mut to = TcpStream::connect(("127.0.0.1", port)).map_err(|e| Res::new(502, e.to_string()))?;
        let mut h = format!("{} {}{}{} HTTP/1.1\r\n", r.method, r.raw, if r.query.is_empty() { "" } else { "?" }, r.query);
        for (k, v) in &r.heads { if !matches!(k.as_str(), "connection" | "cookie" | "expect" | "x-clay-key" | "content-length" | "keep-alive" | "te" | "upgrade") { h.push_str(&format!("{k}: {v}\r\n")); } }
        h.push_str(&format!("x-clay-helper: {key}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", r.body.len()));
        let sent = to.write_all(h.as_bytes()).and_then(|_| to.write_all(&r.body));
        // (it may answer before it has taken all of it in)
        let mut buf = vec![0u8; 64 << 10];
        let mut any = false;
        loop {
            let n = match to.read(&mut buf) { Ok(n) => n, Err(e) if e.kind() == io::ErrorKind::Interrupted => continue, Err(_) => 0 };
            if n == 0 { break; }
            any = true;
            if out.write_all(&buf[..n]).is_err() { break; }
        }
        if any { Ok(()) } else { Err(Res::new(502, sent.err().map_or("the tools gave no answer".into(), |e| e.to_string()))) }
    }
}
