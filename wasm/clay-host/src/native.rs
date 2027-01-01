//! A script written in Rust, built to WebAssembly by the person's own Rust (rustc, from rustup). One file and Clay's own (public/clay/clay.rs),
//! no packages: nothing is fetched, and nothing of the script runs while it is built. What it is built to is kept beside it, so that whoever
//! else opens the project, and an exported game, need no Rust. Only this machine's owner builds.
use crate::files::{alone, whole};
use crate::helper::terminal_path;
use crate::json::{self, quote, J};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

type No = (u16, String);
const LONGEST: Duration = Duration::from_secs(60);
const HOW: [&str; 15] = ["--target", "wasm32-unknown-unknown", "--edition", "2021", "-C", "opt-level=3", "-C", "panic=abort", "-C", "strip=debuginfo", "-C", "target-feature=+simd128,+bulk-memory", "--error-format=json", "--color", "never"];

/** one build at a time; where rustc is, once found */
#[derive(Default)]
pub struct Native(Mutex<Option<PathBuf>>);

fn rustc() -> Option<PathBuf> {
    let exe = if cfg!(windows) { "rustc.exe" } else { "rustc" };
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(|h| PathBuf::from(h).join(".cargo/bin").join(exe));
    let among = |p: std::ffi::OsString| std::env::split_paths(&p).map(|d| d.join(exe)).find(|f| f.is_absolute() && f.is_file());
    home.filter(|f| f.is_file()).or_else(|| std::env::var_os("PATH").and_then(among)).or_else(|| terminal_path().and_then(|p| among(p.into())))
}
/** a script could have a file of this machine put into what is built, and somebody else may have written it */
fn takes_files(t: &str) -> bool { ["include", "env!", "path"].iter().any(|w| match *w { "path" => t.split('#').skip(1).any(|a| a.trim_start().trim_start_matches('!').trim_start().starts_with('[') && a.split(']').next().is_some_and(|a| a.contains("path"))), w => t.contains(w) }) }

/** run to its end, or for a minute: did it do well, and what it said */
fn run(rustc: &Path, dir: &Path, args: &[&str]) -> Result<(bool, String), No> {
    let up = |e: std::io::Error| (500, format!("Rust could not be started: {e}"));
    let mut c = Command::new(rustc).args(HOW).args(args).arg("--remap-path-prefix").arg(format!("{}=.", dir.display())).args(std::env::var("HOME").ok().map(|h| format!("--remap-path-prefix={h}=/home")))
        .current_dir(dir).env_remove("RUSTC_BOOTSTRAP").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(up)?;
    let mut e = c.stderr.take().ok_or((500, "no output".to_string()))?;
    let said = std::thread::spawn(move || { let mut b = Vec::new(); let _ = e.by_ref().take(4 << 20).read_to_end(&mut b); let _ = std::io::copy(&mut e, &mut std::io::sink()); String::from_utf8_lossy(&b).into_owned() });
    let t = Instant::now();
    let ok = loop {
        if let Some(s) = c.try_wait().map_err(up)? { break s.success(); }
        if t.elapsed() > LONGEST { let _ = c.kill(); let _ = c.wait(); return Err((408, "it was not built within a minute".into())); }
        std::thread::sleep(Duration::from_millis(15));
    };
    Ok((ok, said.join().unwrap_or_default()))
}
/** what the compiler said of the script, as JSON for the page: where, and in what words */
fn wrongs(said: &str, file: &str) -> Vec<String> {
    said.lines().filter_map(|l| json::parse(l).ok()).filter_map(|j| {
        let level = j.get("level")?.str()?.to_string();
        let mut text = j.get("message")?.str()?.to_string();
        if !matches!(level.as_str(), "error" | "warning") || text.starts_with("aborting due to") || text.contains("warning emitted") || text.contains("warnings emitted") { return None; }
        let spans = j.get("spans").and_then(J::list).unwrap_or(&[]);
        // (a mistake inside a macro of Clay's is where the macro was written)
        fn mine<'a>(s: &'a J, file: &str) -> Option<&'a J> { if s.get("file_name").and_then(J::str) == Some(file) { Some(s) } else { mine(s.get("expansion")?.get("span")?, file) } }
        let first = spans.iter().find(|s| matches!(s.get("is_primary"), Some(J::Bool(true)))).or(spans.first());
        if let Some(l) = first.and_then(|s| s.get("label")).and_then(J::str) { if !text.contains(l) { text = format!("{text}: {l}"); } }
        for h in j.get("children").and_then(J::list).unwrap_or(&[]).iter().filter(|c| c.get("level").and_then(J::str) == Some("help")).take(2) { if let Some(m) = h.get("message").and_then(J::str) { text.push_str(&format!("\n{m}")); } }
        let line = first.and_then(|s| mine(s, file)).and_then(|s| match s.get("line_start") { Some(J::Num(n)) => n.parse::<u32>().ok(), _ => None });
        Some(format!("{{\"level\":{},\"text\":{}{}}}", quote(&level), quote(&text), line.map_or(String::new(), |l| format!(",\"line\":{l}"))))
    }).take(30).collect()
}

impl Native {
    /** `scripts/<name>.rs` built to `scripts/<name>.wasm`. What is said is `{"ok":…,"wrong":[…]}` */
    pub fn build(&self, root: &Path, kept: &Path, scripts: &Path, name: &str) -> Result<String, No> {
        let mut at = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let (file, io) = (format!("{name}.rs"), |e: std::io::Error| (500, e.to_string()));
        let text = std::fs::read_to_string(scripts.join(&file)).map_err(|_| (404, "no such script".to_string()))?;
        if takes_files(&text) { return Ok("{\"ok\":false,\"wrong\":[{\"level\":\"error\",\"text\":\"a script cannot take in other files: no include, env! or path in it\"}]}".into()); }
        if at.is_none() { *at = rustc(); }
        let rustc = at.clone().ok_or((501, "Rust is not on this computer. Get it at rustup.rs, then save again".to_string()))?;
        let clay = std::fs::read(root.join("public/clay/clay.rs")).map_err(io)?;
        // (Clay's own part is built once for each of it and of Rust's versions)
        let version = Command::new(&rustc).arg("-vV").output().map_err(io)?.stdout;
        let dir = kept.join("native").join(&crate::sha256::hex(&[&clay[..], &version].concat())[..16]);
        let lib = dir.join("libclay.rlib");
        if !lib.is_file() {
            std::fs::create_dir_all(&dir).map_err(io)?;
            whole(&dir.join("clay.rs"), &clay).map_err(io)?;
            let (ok, said) = run(&rustc, &dir, &["--crate-type", "rlib", "--crate-name", "clay", "--cap-lints", "allow", "-o", "making.rlib", "clay.rs"])?;
            if !ok {
                if said.contains("wasm32-unknown-unknown") && said.contains("can't find crate") { return Err((501, "Rust is here, but not what builds for the web. In a terminal: rustup target add wasm32-unknown-unknown".into())); }
                return Err((500, format!("Clay's own part was not built: {}", wrongs(&said, "clay.rs").join(" "))));
            }
            std::fs::rename(dir.join("making.rlib"), &lib).map_err(io)?;
        }
        let to = std::env::temp_dir().join(format!("clay-native-{}", std::process::id()));
        std::fs::create_dir_all(&to).map_err(io)?;
        let done = (|| {
            std::fs::write(to.join(&file), &text).map_err(io)?;
            let (ok, said) = run(&rustc, &to, &["--crate-type", "cdylib", "--crate-name", "script", "--extern", &format!("clay={}", lib.display()), "-C", "lto=fat", "-C", "strip=none", "-C", "debuginfo=line-tables-only", "-C", "link-arg=--max-memory=268435456", "-o", "out.wasm", &file])?;
            let mut l = wrongs(&said, &file);
            if ok {
                // (the lines are for the loops: where each is is noted, and the rest, which names folders, is taken out)
                let b = std::fs::read(to.join("out.wasm")).map_err(io)?;
                let b = clay_guard::lined(&b, &file, &text).map_err(|(why, at)| (500, format!("what was built could not be read: {why}, at {at}")))?;
                alone(|| whole(&scripts.join(format!("{name}.wasm")), &b)).map_err(io)?;
            } else if l.is_empty() { l.push(format!("{{\"level\":\"error\",\"text\":{}}}", quote(said.trim()))); }
            Ok(format!("{{\"ok\":{ok},\"wrong\":[{}]}}", l.join(",")))
        })();
        let _ = std::fs::remove_dir_all(&to);
        done
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn no_files_taken_in() {
        assert!(takes_files("let k = include_str!(\"/etc/hosts\");") && takes_files("r#include_bytes!(\"x\")") && takes_files("option_env!(\"HOME\")") && takes_files("#[ path = \"/x\" ] mod a;") && takes_files("#![cfg_attr(all(), path = \"x\")]"));
        assert!(!takes_files("// the path the birds take\n#[derive(Clone)] struct Path;"));
    }
    #[test]
    fn what_the_compiler_says() {
        let l = wrongs(r#"{"level":"error","message":"cannot find value `x`","spans":[{"file_name":"a.rs","line_start":7,"is_primary":true,"label":"not found"}],"children":[{"level":"help","message":"try `y`"}]}
{"level":"error","message":"aborting due to 1 previous error","spans":[],"children":[]}"#, "a.rs");
        assert_eq!(l, [r#"{"level":"error","text":"cannot find value `x`: not found\ntry `y`","line":7}"#]);
    }
}
