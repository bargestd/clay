//! clay-host, started and spoken to by the app: as electron/host.mjs does.
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::{mpsc, Mutex};

pub struct Where { pub program: PathBuf, pub root: PathBuf, pub page: PathBuf, pub projects: PathBuf, pub app: Option<PathBuf> }
struct Talk { to: ChildStdin, from: mpsc::Receiver<String> }
pub struct Host { talk: Mutex<Talk>, _run: Child, pub url: String, pub base: String }

impl Host {
    /** `leave`: a new version is ready, and was asked for now */
    pub fn start(w: &Where, leave: impl Fn() + Send + 'static) -> Result<Host, String> {
        let mut why = String::new();
        // (the same address each time where it can be: what the page keeps is tied to it)
        for port in 5300..5310 {
            let arg = |k: &str, p: &Path| format!("--{k}={}", p.display());
            let mut run = Command::new(&w.program).args(["--shell".into(), format!("--port={port}"), arg("root", &w.root), arg("page", &w.page), arg("projects", &w.projects)]).args(w.app.iter().flat_map(|a| [arg("app", a), "--kind=tauri".into()]))
                .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| format!("{}: {e}", w.program.display()))?;
            let (to, mut from) = (run.stdin.take().ok_or("no input")?, BufReader::new(run.stdout.take().ok_or("no output")?));
            let mut l = String::new();
            from.read_line(&mut l).map_err(|e| e.to_string())?;
            let Some(url) = l.trim().strip_prefix("Clay is at ").map(String::from) else {
                why.clear();
                if let Some(mut e) = run.stderr.take() { let _ = e.read_to_string(&mut why); }
                if why.contains("cannot be used") { continue; }
                break;
            };
            // (what it complains of later is let through)
            if let Some(e) = run.stderr.take() { std::thread::spawn(move || for l in BufReader::new(e).lines().map_while(Result::ok) { eprintln!("{l}"); }); }
            let base = url.split("/project.html").next().unwrap_or("").to_string();
            let (say, hear) = mpsc::channel();
            std::thread::spawn(move || for l in from.lines().map_while(Result::ok) { if l == "leave" { leave(); } else if say.send(l).is_err() { return; } });
            return Ok(Host { talk: Mutex::new(Talk { to, from: hear }), _run: run, url, base });
        }
        Err(if why.trim().is_empty() { "clay-host did not start".into() } else { why.trim().into() })
    }
    /** a project's folder opened: its id */
    pub fn open(&self, path: &Path) -> Result<String, String> {
        let p = path.to_str().filter(|p| !p.contains(['\n', '\r'])).ok_or("this folder's name cannot be read")?;
        let mut t = self.talk.lock().unwrap_or_else(|e| e.into_inner());
        writeln!(t.to, "open {p}").and_then(|_| t.to.flush()).map_err(|_| "clay-host has ended")?;
        loop {
            let l = t.from.recv().map_err(|_| "clay-host has ended")?;
            if let Some(id) = l.trim_end().strip_prefix("opened ") { return Ok(id.into()); }
            if let Some(e) = l.trim_end().strip_prefix("refused ") { return Err(e.into()); }
        }
    }
}
