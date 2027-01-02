//! A script written in Rust, Zig or C++, built to WebAssembly by what the person has for it: their own Rust (rustc, from rustup), or Zig, which
//! builds C++ too. One file and Clay's own (public/clay/clay.rs, clay.zig, clay.hpp), no packages: nothing is fetched, and nothing of the script
//! runs while it is built. What it is built to is kept beside it, so that whoever else opens the project, and an exported game, need none of
//! them. Only this machine's owner builds.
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
/** (the first in C++ builds its library too: half a minute, once) */
const LONGER: Duration = Duration::from_secs(240);
/** the kinds of script that are built, by how their names end */
const KINDS: [&str; 3] = ["rs", "zig", "cpp"];
/** of `flock.rs`: `flock` and `rs`. None: it is not one that is built */
pub fn kind(file: &str) -> Option<(&str, &str)> { file.rsplit_once('.').filter(|(_, k)| KINDS.contains(k)) }
const HOW: [&str; 15] = ["--target", "wasm32-unknown-unknown", "--edition", "2021", "-C", "opt-level=3", "-C", "panic=abort", "-C", "strip=debuginfo", "-C", "target-feature=+simd128,+bulk-memory", "--error-format=json", "--color", "never"];

/** one build at a time; where rustc and Zig are, once found */
#[derive(Default)]
pub struct Native(Mutex<(Option<PathBuf>, Option<PathBuf>)>);

fn home() -> Option<PathBuf> { std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from) }
fn find(name: &str, first: Option<PathBuf>) -> Option<PathBuf> {
    let exe = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    let among = |p: std::ffi::OsString| std::env::split_paths(&p).map(|d| d.join(&exe)).find(|f| f.is_absolute() && f.is_file());
    first.map(|d| d.join(&exe)).filter(|f| f.is_file()).or_else(|| std::env::var_os("PATH").and_then(among)).or_else(|| terminal_path().and_then(|p| among(p.into())))
}
fn rustc() -> Option<PathBuf> { find("rustc", home().map(|h| h.join(".cargo/bin"))) }
/** the newest in ~/.clay-tools/zig-<version>, or the one a terminal has */
fn zig() -> Option<PathBuf> {
    let of = |n: &str| n.strip_prefix("zig-").map(version);
    let newest = home().and_then(|h| std::fs::read_dir(h.join(".clay-tools")).ok()).and_then(|l| l.flatten().filter_map(|e| Some((of(e.file_name().to_str()?)?, e.path()))).max());
    find("zig", newest.map(|n| n.1))
}
fn version(t: &str) -> Vec<u32> { t.trim().split(['.', '-']).map_while(|n| n.parse().ok()).collect() }
/** a script could have a file of this machine put into what is built, and somebody else may have written it */
fn takes_files(t: &str) -> bool { ["include", "env!", "asm!", "path"].iter().any(|w| match *w { "path" => t.split('#').skip(1).any(|a| a.trim_start().trim_start_matches('!').trim_start().starts_with('[') && a.split(']').next().is_some_and(|a| a.contains("path"))), w => t.contains(w) }) }

/** the same for one in Zig or C++: why it may not be built, and at which line. What is looked for is looked for in all of the text, notes too:
 *  rather one refused that could have been built */
fn takes_more(t: &str, kind: &str) -> Option<(usize, String)> {
    // (a line that goes on in the next is one line)
    let (mut c, mut i): (Vec<(char, usize)>, usize) = (vec![], 0); let (all, mut line): (Vec<char>, usize) = (t.chars().collect(), 1);
    while i < all.len() {
        if kind == "cpp" && all[i] == '\\' { let n = all[i + 1..].iter().take_while(|x| x.is_whitespace() && **x != '\n').count(); if all.get(i + 1 + n) == Some(&'\n') { i += n + 2; line += 1; continue; } }
        c.push((all[i], line)); if all[i] == '\n' { line += 1; } i += 1;
    }
    let is = |i: usize, w: &str| w.chars().enumerate().all(|(k, x)| c.get(i + k).is_some_and(|y| y.0 == x));
    let part = |x: char| x.is_alphanumeric() || x == '_';
    let word = |i: usize, w: &str| is(i, w) && (i == 0 || !part(c[i - 1].0)) && !c.get(i + w.chars().count()).is_some_and(|x| part(x.0));
    // (past blanks and notes; `lines`: and on into the next line)
    let past = |mut i: usize, lines: bool| loop {
        if c.get(i).is_some_and(|x| x.0.is_whitespace() && (lines || x.0 != '\n')) { i += 1; }
        else if is(i, "//") && lines { while c.get(i).is_some_and(|x| x.0 != '\n') { i += 1; } }
        else if is(i, "/*") && kind == "cpp" { i += 2; while i < c.len() && !is(i, "*/") { i += 1; } i += 2; }
        else { return i; }
    };
    for i in 0..c.len() {
        let no = |why: &str| Some((c[i].1, why.to_string()));
        if kind == "zig" {
            if ["@embedFile", "@cImport", "@cInclude"].iter().any(|w| is(i, w)) { return no("a script cannot take in other files: no @embedFile, @cImport or @cInclude in it"); }
            if word(i, "asm") { return no("no asm in a script, and not the word either"); }
            if is(i, "@import") {
                let a = past(i + 7, true); let b = past(a + 1, true);
                if !(is(a, "(") && ["\"clay\"", "\"std\""].iter().any(|w| is(b, w) && is(past(b + w.len(), true), ")"))) { return no("a script is one file: it can only @import(\"clay\") and @import(\"std\")"); }
            }
        } else {
            if is(i, "##") || is(i, "%:") { return no("no ## and no %: in a script"); }
            if let Some(w) = ["asm", "__asm", "__asm__", "_Pragma", "__pragma", "__has_include", "__has_include_next", "__has_embed"].iter().find(|w| word(i, w)) { return no(&format!("no {w} in a script, and not the word either")); }
            if word(i, "import") && matches!(c.get(past(i + 6, true)).map(|x| x.0), Some('<' | '"')) { return no("a script takes things in with #include, and not import"); }
            if c[i].0 != '#' { continue; }
            let cut = |i: usize| &c[i.min(c.len())..];
            let a = past(i + 1, false); let w: String = cut(a).iter().map(|x| x.0).take_while(|x| part(*x)).collect();
            let rest: String = cut(past(a + w.chars().count(), false)).iter().map(|x| x.0).take_while(|x| *x != '\n').collect();
            match w.as_str() {
                "include" => if !(rest.starts_with("\"clay.hpp\"") || rest.strip_prefix('<').and_then(|r| r.split_once('>')).is_some_and(|(h, _)| HEADERS.contains(&h))) { return no("a script is one file: it can include \"clay.hpp\" and C++'s own, as <vector> or <cmath>, but none that reach for files, threads or the clock"); },
                "pragma" if rest.trim_end() == "once" => {}
                "pragma" | "embed" | "include_next" | "import" | "__include_macros" | "line" | "ident" | "sccs" => return no(&format!("no #{w} in a script")),
                _ => {}
            }
        }
    }
    None
}
const HEADERS: [&str; 50] = ["algorithm", "any", "array", "bit", "bitset", "charconv", "climits", "cmath", "compare", "complex", "concepts", "cstddef", "cstdint", "cstdlib", "cstring", "deque", "expected", "float.h", "functional", "initializer_list", "iterator", "limits", "list", "map", "math.h", "memory", "new", "numbers", "numeric", "optional", "queue", "random", "ranges", "ratio", "set", "source_location", "span", "stack", "stddef.h", "stdint.h", "string", "string.h", "string_view", "tuple", "type_traits", "unordered_map", "unordered_set", "utility", "variant", "vector"];

/** run to its end, or for a minute: did it do well, and what it said */
fn run(rustc: &Path, dir: &Path, args: &[&str]) -> Result<(bool, String), No> {
    let mut c = Command::new(rustc);
    c.args(HOW).args(args).arg("--remap-path-prefix").arg(format!("{}=.", dir.display())).args(home().map(|h| format!("--remap-path-prefix={}=/home", h.display()))).current_dir(dir).env_remove("RUSTC_BOOTSTRAP");
    ends(c, "Rust", LONGEST)
}
fn ends(mut c: Command, what: &str, longest: Duration) -> Result<(bool, String), No> {
    let up = |e: std::io::Error| (500, format!("{what} could not be started: {e}"));
    let mut c = c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(up)?;
    let mut e = c.stderr.take().ok_or((500, "no output".to_string()))?;
    let said = std::thread::spawn(move || { let mut b = Vec::new(); let _ = e.by_ref().take(4 << 20).read_to_end(&mut b); let _ = std::io::copy(&mut e, &mut std::io::sink()); String::from_utf8_lossy(&b).into_owned() });
    let t = Instant::now();
    let ok = loop {
        if let Some(s) = c.try_wait().map_err(up)? { break s.success(); }
        if t.elapsed() > longest { let _ = c.kill(); let _ = c.wait(); return Err((408, format!("it was not built within {} seconds", longest.as_secs()))); }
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

/** the same of what Zig and clang say, which is a line each: `script/flock.zig:20:14: error: …`. One that is in another file is where the script
 *  led to it, which is said below it */
fn wrongs_in(said: &str, file: &str, tool: &str) -> Vec<String> {
    let said = said.replace(tool, ""); let lines: Vec<&str> = said.lines().collect();
    let split = |l: &str| -> Option<(Option<(String, u32)>, &'static str, String)> {
        for (w, level) in [("fatal error: ", "error"), ("error: ", "error"), ("warning: ", "warning")] {
            if let Some(t) = l.strip_prefix(w) { return Some((None, level, t.to_string())); }
            if let Some((at, t)) = l.split_once(&format!(": {w}")) { let mut p = at.rsplitn(3, ':'); let (_, n, f) = (p.next()?.parse::<u32>().ok()?, p.next()?.parse().ok()?, p.next()?); return Some((Some((f.to_string(), n)), level, t.to_string())); }
        }
        None
    };
    let mine = |l: &str| l.split_whitespace().find_map(|w| w.trim_start_matches("./").strip_prefix(file)?.strip_prefix(':')?.split(':').next()?.parse::<u32>().ok());
    let mut out: Vec<String> = vec![];
    for (i, l) in lines.iter().enumerate() {
        let Some((at, level, text)) = split(l) else { continue };
        let line = at.filter(|(f, _)| f.trim_start_matches("./") == file).map(|a| a.1).or_else(|| lines[i + 1..].iter().take_while(|l| split(l).is_none()).filter(|l| !l.starts_with("In file included")).find_map(|l| mine(l)));
        let one = format!("{{\"level\":{},\"text\":{}{}}}", quote(level), quote(&text), line.map_or(String::new(), |l| format!(",\"line\":{l}")));
        if !out.contains(&one) { out.push(one); }
    }
    out.truncate(30); out
}

impl Native {
    /** `scripts/<name>.rs`, `.zig` or `.cpp` built to `scripts/<name>.wasm`. What is said is `{"ok":…,"wrong":[…]}` */
    pub fn build(&self, root: &Path, kept: &Path, scripts: &Path, file: &str) -> Result<String, No> {
        let (name, kind) = kind(file).ok_or((404, "no such script".to_string()))?;
        let mut found = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let io = |e: std::io::Error| (500, e.to_string());
        let text = std::fs::read_to_string(scripts.join(file)).map_err(|_| (404, "no such script".to_string()))?;
        let no = |line: usize, t: &str| Ok(format!("{{\"ok\":false,\"wrong\":[{{\"level\":\"error\",\"text\":{}{}}}]}}", quote(t), if line > 0 { format!(",\"line\":{line}") } else { String::new() }));
        if kind == "rs" && takes_files(&text) { return no(0, "a script cannot take in other files: no include, env!, path or asm! in it"); }
        if kind != "rs" { if let Some((line, t)) = takes_more(&text, kind) { return no(line, &t); } }
        // (both would be built to the one .wasm)
        if let Some(k) = KINDS.iter().find(|k| **k != kind && scripts.join(format!("{name}.{k}")).is_file()) { return no(0, &format!("there is a script {name}.{k} too: give one of them another name")); }
        let to = std::env::temp_dir().join(format!("clay-native-{}", std::process::id()));
        // (built by its own name, whatever folder it is in)
        let file = file.rsplit('/').next().unwrap_or(file);
        let done = if kind == "rs" { rust(&mut found.0, root, kept, &to, file, &text) } else { by_zig(&mut found.1, root, kept, &to, file, &text) };
        let done = done.and_then(|(ok, mut l)| {
            if ok {
                // (the lines are for the loops and for what goes wrong: where each is is noted, and the rest, which names folders, is taken out)
                let b = std::fs::read(to.join("out.wasm")).map_err(io)?; let bad = |(why, at): clay_guard::No| (500, format!("what was built could not be read: {why}, at {at}"));
                let asked: Vec<String> = clay_guard::asks(&b).map_err(bad)?.into_iter().filter(|a| a.0 != "clay").map(|a| a.1).collect();
                if !asked.is_empty() { return no(0, &format!("it asks for what a script cannot have (files, the clock, what the computer does): {}", asked.join(", "))); }
                let b = clay_guard::lined(&b, file, &text).map_err(bad)?;
                alone(|| whole(&scripts.join(format!("{name}.wasm")), &b)).map_err(io)?;
            } else if l.is_empty() { l.push("{\"level\":\"error\",\"text\":\"it was not built, and why was not said\"}".into()); }
            Ok(format!("{{\"ok\":{ok},\"wrong\":[{}]}}", l.join(",")))
        });
        let _ = std::fs::remove_dir_all(&to);
        done
    }
}
type Built = Result<(bool, Vec<String>), No>;
fn rust(at: &mut Option<PathBuf>, root: &Path, kept: &Path, to: &Path, file: &str, text: &str) -> Built {
    let io = |e: std::io::Error| (500, e.to_string());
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
    std::fs::create_dir_all(to).map_err(io)?;
    std::fs::write(to.join(file), text).map_err(io)?;
    let (ok, said) = run(&rustc, to, &["--crate-type", "cdylib", "--crate-name", "script", "--extern", &format!("clay={}", lib.display()), "-C", "lto=fat", "-C", "strip=none", "-C", "debuginfo=line-tables-only", "-C", "link-arg=--max-memory=268435456", "-o", "out.wasm", file])?;
    Ok((ok, or_all(ok, wrongs(&said, file), &said)))
}
/** (what could not be made out is shown as it was said) */
fn or_all(ok: bool, l: Vec<String>, said: &str) -> Vec<String> { if !ok && l.is_empty() && !said.trim().is_empty() { vec![format!("{{\"level\":\"error\",\"text\":{}}}", quote(said.trim()))] } else { l } }
/** Zig's own, and C++ by the clang that is in it. What is the same for all scripts (its library) is built once for each Zig and kept */
fn by_zig(at: &mut Option<PathBuf>, root: &Path, kept: &Path, to: &Path, file: &str, text: &str) -> Built {
    const MOST: &str = "--max-memory=268435456"; const CHIP: &str = "-mcpu=generic+simd128+bulk_memory";
    let io = |e: std::io::Error| (500, e.to_string());
    if at.as_ref().is_none_or(|z| !z.is_file()) { *at = zig(); }
    let zig = at.clone().ok_or((501, "Zig, which builds scripts in Zig and in C++, is not on this computer. Get it at ziglang.org/download, put it in the folder .clay-tools/zig-<its version> of your own folder, then save again".to_string()))?;
    let is = String::from_utf8_lossy(&Command::new(&zig).arg("version").output().map_err(io)?.stdout).trim().to_string();
    if version(&is) < vec![0, 17] { return Err((501, format!("Zig 0.17 or newer is needed, and the one here is {is}. Get it at ziglang.org/download"))); }
    let (cache, cpp) = (kept.join("native").join(format!("zig-{is}")), file.ends_with(".cpp"));
    std::fs::create_dir_all(&cache).map_err(io)?;
    std::fs::create_dir_all(to.join("script")).map_err(io)?;
    let clay = if cpp { "clay.hpp" } else { "clay.zig" };
    std::fs::copy(root.join("public/clay").join(clay), to.join(clay)).map_err(io)?;
    let lib = zig.canonicalize().unwrap_or(zig.clone()).parent().map(|d| d.join("lib")).unwrap_or_default().display().to_string();
    let own = if cpp { file.to_string() } else { format!("script/{file}") };
    std::fs::write(to.join(&own), text).map_err(io)?;
    let mut c = Command::new(&zig);
    // (nothing of this machine's settings changes what is built)
    c.env_clear().envs(["HOME", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "SYSTEMROOT", "TMPDIR", "TEMP", "TMP", "PATH"].iter().filter_map(|k| Some((*k, std::env::var_os(k)?))))
        .env("ZIG_GLOBAL_CACHE_DIR", &cache).env("ZIG_LOCAL_CACHE_DIR", to.join("making")).current_dir(to);
    if cpp {
        c.args(["c++", "-target", "wasm32-wasi", CHIP, "-std=c++20", "-O2", "-fno-exceptions", "-fno-rtti", "-fno-finite-loops", "-gline-tables-only", "-gdwarf-4", "-fno-color-diagnostics", "-fno-caret-diagnostics", "-Wall",
            "-U_LIBCPP_HARDENING_MODE", "-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_FAST", "-include", "clay.hpp", "-mexec-model=reactor", &format!("-Wl,{MOST}"), &format!("-ffile-prefix-map={lib}=zig"), &own, "-o", "out.wasm"]);
    } else {
        // (what Zig stops for, as an index past a list's end, is said as the script's own)
        std::fs::write(to.join("root.zig"), "pub const panic = @import(\"std\").debug.FullPanic(@import(\"clay\").fell);\ncomptime {\n    _ = @import(\"script\");\n}\n").map_err(io)?;
        c.args(["build-exe", "-target", "wasm32-freestanding", CHIP, "-fllvm", "-fno-entry", "-rdynamic", MOST, "--color", "off", "-freference-trace=64", "-O", "ReleaseSafe", "--dep", "clay", "--dep", "script", "-Mroot=root.zig",
            "-O", "ReleaseSafe", "--dep", "clay", &format!("-Mscript={own}"), "-O", "ReleaseSafe", "-Mclay=clay.zig", "-femit-bin=out.wasm"]);
    }
    let (ok, said) = ends(c, "Zig", LONGER)?;
    Ok((ok, or_all(ok, wrongs_in(&said, &own, &format!("{lib}/")), &said)))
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
    #[test]
    fn nor_in_zig_and_cpp() {
        let zig = |t: &str| takes_more(t, "zig").map(|l| l.0); let cpp = |t: &str| takes_more(t, "cpp").map(|l| l.0);
        for t in ["const a = @import(\"clay\");\nconst b = @import( // it\n \"std\" );", "const important = \"asmara\";"] { assert_eq!(zig(t), None, "{t}"); }
        for t in ["\n@embedFile(\"/etc/hosts\")", "\n@import(\"/x.zig\")", "\n@import(\"clay\" ++ \".zig\")", "\n@import(\n\\\\/x.zig\n)", "\n@import(\"\\x63lay\")", "\nasm volatile (\".incbin\")", "\n@cImport(@cInclude(\"x\"))"] { assert_eq!(zig(t), Some(2), "{t}"); }
        for t in ["#include \"clay.hpp\"\n  # include <vector> // a list\n#define A 1\n#if A\n#endif\n#pragma once", "// important: a module\nint asmara; auto c = \"#1\";", "int a = 5 % 3; x ? a : b;"] { assert_eq!(cpp(t), None, "{t}"); }
        for t in ["\n#include \"/etc/hosts\"", "\n#include <fstream>", "\n#/**/include/**/\"x\"", "\n#define X \"x\"\n#include X", "\n %:include \"x\"", "\n#embed \"x\"", "\n#inc\\\nlude \"x\"", "\n#inc\\ \t\nlude \"x\"", "\n#include <../x>", "\n#include <vector/../../x>",
            "\n#pragma GCC dependency \"x\"", "\n_Pragma(\"x\")", "\n__asm__(\".incbin\")", "\n#define J(a, b) a ## b", "\n#if __has_include(\"/x\")", "\nimport \"x\";", "\nimport /**/ <x>;", "\n#import \"x\"", "\n#line 3 \"x\"", "\n# /* a\n b */ include \"x\""] { assert!(cpp(t).is_some_and(|l| l >= 2), "{t}"); }
        // (cut short anywhere: an answer, and never a fall)
        for t in ["#include <vector>\n# /* */ include \"x\" \\\n#", "@import( // a\n \"clay\" ) @import"] { for i in 0..=t.len() { let _ = (zig(&t[..i]), cpp(&t[..i])); } }
    }
    #[test]
    fn what_zig_and_clang_say() {
        let l = wrongs_in("script/a.zig:20:14: error: no field named 'tt'\n        self.tt += dt;\n             ^~\n/z/lib/std/fmt.zig:8:13: error: too few arguments\nreferenced by:\n    log: clay.zig:3:4\n    start: script/a.zig:16:17\n", "script/a.zig", "/z/lib/");
        assert_eq!(l, [r#"{"level":"error","text":"no field named 'tt'","line":20}"#, r#"{"level":"error","text":"too few arguments","line":16}"#]);
        let l = wrongs_in("a.cpp:4:24: error: no member named 'y' in 'A'\nIn file included from a.cpp:1:\n/z/lib/vector:85:76: error: bad\n/z/lib/vector:9:1: note: here\na.cpp:5:19: note: asked for here\na.cpp:6:1: warning: unused\n2 errors generated.\nerror: wasm-ld: undefined symbol: f()\n", "a.cpp", "/z/lib/");
        assert_eq!(l, [r#"{"level":"error","text":"no member named 'y' in 'A'","line":4}"#, r#"{"level":"error","text":"bad","line":5}"#, r#"{"level":"warning","text":"unused","line":6}"#, r#"{"level":"error","text":"wasm-ld: undefined symbol: f()"}"#]);
        assert!(version("0.17.1") > version("0.16.0") && version("0.18.0-dev.2") > version("0.17.1") && version("0.9") < vec![0, 17]);
    }
}
