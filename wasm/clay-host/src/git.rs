//! A project's history, kept by this computer's own git: what changed since the last commit, a commit of some of it, the branches, and sending and
//! fetching. For the one at this machine alone (routes.rs asks who it is), as the program it runs and the names and keys it uses are theirs.
//! Everything is about the one folder: a project that lies inside a larger repository (the city's does) has its own files shown and committed,
//! and nobody else's touched; what would change the whole of that repository (another branch, a pull) is left to whoever works on it.
//! A commit is made of the files named, as they are on the disk; what somebody put in the repository's index by other means stays there.
use crate::json::{quote, J};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

type No = (u16, String);
/** so much of a diff, and of what git says, and no more */
const MOST: usize = 400_000;
struct Out { ok: bool, out: Vec<u8>, err: String }
impl Out { fn text(&self) -> String { String::from_utf8_lossy(&self.out).into_owned() } fn line(&self) -> String { self.text().trim().to_string() } }

/** is there a git. (On a Mac with none, /usr/bin/git is a stand-in that opens a window to install one: it is not started then) */
fn there() -> bool {
    use std::sync::OnceLock;
    static IS: OnceLock<bool> = OnceLock::new();
    if IS.get() == Some(&true) { return true; }
    let real = !cfg!(target_os = "macos") || std::env::var_os("PATH").is_some_and(|p| std::env::split_paths(&p).any(|d| d != Path::new("/usr/bin") && d.join("git").is_file()))
        || Command::new("/usr/bin/xcode-select").arg("-p").stdin(Stdio::null()).output().is_ok_and(|o| o.status.success());
    let ok = real && quiet(Command::new("git").arg("--version")).output().is_ok_and(|o| o.status.success());
    // (one put in while Clay is open is found)
    if ok { let _ = IS.set(true); }
    ok
}
fn quiet(c: &mut Command) -> &mut Command {
    #[cfg(windows)] { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    c.stdin(Stdio::null())
}
fn run(at: &Path, args: &[&str], secs: u64) -> Result<Out, No> { run_with(at, args, secs, &[]) }
fn run_with(at: &Path, args: &[&str], secs: u64, env: &[(&str, &str)]) -> Result<Out, No> {
    let mut c = Command::new("git");
    // (no program that a repository's own settings name is started for looking at it, and nothing waits for somebody to type at it)
    c.current_dir(at).args(["--no-pager", "--literal-pathspecs", "-c", "core.fsmonitor=false", "-c", "core.quotepath=false", "-c", "color.ui=false"]).args(args)
        .env("LC_ALL", "C").env("GIT_TERMINAL_PROMPT", "0").env("SSH_ASKPASS_REQUIRE", "never").env("GIT_EDITOR", "true").env("GIT_OPTIONAL_LOCKS", "0").stdout(Stdio::piped()).stderr(Stdio::piped());
    for k in ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_PREFIX", "GIT_ASKPASS", "SSH_ASKPASS"] { c.env_remove(k); }
    for (k, v) in env { c.env(k, v); }
    let mut p = quiet(&mut c).spawn().map_err(|e| (500, format!("git could not be started: {e}")))?;
    let (mut o, mut e) = (p.stdout.take().unwrap(), p.stderr.take().unwrap());
    let a = std::thread::spawn(move || { let mut b = vec![]; let _ = o.read_to_end(&mut b); b });
    let b = std::thread::spawn(move || { let mut b = vec![]; let _ = e.read_to_end(&mut b); b });
    let (began, mut wait) = (Instant::now(), 2);
    let done = loop {
        if let Some(s) = p.try_wait().map_err(|e| (500, e.to_string()))? { break s; }
        if began.elapsed() > Duration::from_secs(secs) { let _ = p.kill(); let _ = p.wait(); return Err((504, "git did not finish, and was stopped. It may have been waiting for a password: do it once in a terminal, and it will be known here".into())); }
        std::thread::sleep(Duration::from_millis(wait)); wait = (wait * 2).min(40);
    };
    Ok(Out { ok: done.success(), out: a.join().unwrap_or_default(), err: String::from_utf8_lossy(&b.join().unwrap_or_default()).trim().to_string() })
}
/** what git says when it will not, without its own marks */
fn why(o: &Out) -> No { let t = if o.err.is_empty() { o.line() } else { o.err.clone() }; let t: Vec<&str> = t.lines().filter(|l| !l.starts_with("hint:")).map(|l| l.trim_start_matches("fatal: ").trim_start_matches("error: ")).collect(); (409, t.join("\n").chars().take(900).collect()) }
fn sure(o: Out) -> Result<Out, No> { if o.ok { Ok(o) } else { Err(why(&o)) } }

struct Repo { /** the folder everything is about */ at: PathBuf, /** where that lies in the repository: "", or "public/edits/" */ within: String, top: PathBuf }
fn repo(at: &Path) -> Result<Option<Repo>, No> {
    let o = run(at, &["rev-parse", "--show-toplevel", "--show-prefix"], 10)?;
    if !o.ok { return if o.err.contains("not a git repository") { Ok(None) } else { Err(why(&o)) }; }
    let t = o.text(); let mut l = t.lines();
    let r = Repo { at: at.into(), top: l.next().unwrap_or("").into(), within: l.next().unwrap_or("").into() };
    // (a folder got from somebody else can have a repository in it whose own settings start a program as its files are looked at)
    let set = run(at, &["config", "--local", "--get-regexp", r"^(filter\..*\.(clean|smudge|process)|core\.(sshcommand|gitproxy|askpass))$"], 10)?;
    if let Some(x) = set.text().lines().find(|l| !l.split_once(' ').is_some_and(|(_, v)| v.starts_with("git-lfs "))) {
        return Err((403, format!("This project's repository has a setting of its own that starts a program ({}). Clay does not run it: use your own git program here", x.split(' ').next().unwrap_or(""))));
    }
    Ok(Some(r))
}
impl Repo {
    fn own(&self) -> bool { self.within.is_empty() }
    fn whole(&self) -> Result<(), No> { if self.own() { Ok(()) } else { Err((409, "this project is inside a larger repository, and this would change all of it: do it in your own git program".into())) } }
    fn born(&self) -> Result<bool, No> { Ok(run(&self.at, &["rev-parse", "--verify", "-q", "HEAD"], 10)?.ok) }
    fn get(&self, args: &[&str]) -> Result<String, No> { Ok(run(&self.at, args, 10)?.line()) }
}
/** a file of the project, as git is told of it: never out of it, never an option */
fn good(p: &str) -> bool { !p.is_empty() && p.len() < 1000 && !p.contains('\\') && !p.contains(char::is_control) && p.split('/').all(|x| !x.is_empty() && x != "." && x != ".." && !x.eq_ignore_ascii_case(".git")) && !p.contains(':') }
fn paths(j: &J) -> Result<Vec<String>, No> {
    let l: Vec<String> = j.get("paths").and_then(J::list).unwrap_or(&[]).iter().filter_map(J::str).map(str::to_string).collect();
    if l.is_empty() || l.len() > 5000 || !l.iter().all(|p| good(p)) { return Err((400, "which files".into())); }
    Ok(l)
}

pub struct Change { path: String, was: String, kind: &'static str, /** git does not know it */ loose: bool }
/** `status --porcelain=v2 -z`, for the files within `within` */
pub fn changes(b: &str, within: &str) -> Vec<Change> {
    let mut out = vec![]; let mut l = b.split('\0');
    let here = |p: &str| p.strip_prefix(within).map(str::to_string);
    while let Some(x) = l.next() {
        let (kind, path, was) = match x.as_bytes().first() {
            Some(b'1') => { let p = x.splitn(9, ' ').collect::<Vec<_>>(); let Some(n) = p.get(8) else { continue }; (if p[1].contains('D') { "gone" } else if p[1].starts_with('A') { "new" } else { "changed" }, *n, "") }
            Some(b'2') => { let p = x.splitn(10, ' ').collect::<Vec<_>>(); let Some(n) = p.get(9) else { continue }; ("moved", *n, l.next().unwrap_or("")) }
            Some(b'u') => { let p = x.splitn(11, ' ').collect::<Vec<_>>(); let Some(n) = p.get(10) else { continue }; ("clash", *n, "") }
            Some(b'?') => ("new", x.get(2..).unwrap_or(""), ""),
            _ => continue,
        };
        if let Some(path) = here(path) { out.push(Change { path, was: here(was).unwrap_or_default(), kind, loose: x.starts_with('?') }); }
    }
    out
}

/** what git was told to leave alone, folders as one: looked for only when somebody asks to see it */
pub fn ignored(at: &Path) -> Result<String, No> {
    if !there() || repo(at)?.is_none() { return Ok("[]".into()); }
    let o = sure(run(at, &["ls-files", "--others", "--ignored", "--exclude-standard", "--directory", "-z"], 60)?)?.text();
    Ok(format!("[{}]", o.split('\0').filter(|p| !p.is_empty()).take(2000).map(quote).collect::<Vec<_>>().join(",")))
}
pub fn status(at: &Path) -> Result<String, No> {
    if !there() { return Ok("{\"git\":false}".into()); }
    let Some(r) = repo(at)? else { return Ok("{\"git\":true,\"repo\":false}".into()) };
    let o = sure(run(at, &["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all", "--", "."], 60)?)?.text();
    let head = |k: &str| o.split('\0').find_map(|l| l.strip_prefix("# ")?.strip_prefix(k)?.strip_prefix(' ')).unwrap_or("").to_string();
    let ab = head("branch.ab"); let n = |s: char| ab.split(' ').find_map(|x| x.strip_prefix(s)?.parse::<u32>().ok()).unwrap_or(0);
    let (branch, up, born) = (head("branch.head"), head("branch.upstream"), head("branch.oid") != "(initial)");
    let l: Vec<String> = changes(&o, &r.within).iter().map(|c| format!("{{\"path\":{},\"kind\":\"{}\"{}{}}}", quote(&c.path), c.kind, if c.loose { ",\"loose\":true" } else { "" }, if c.was.is_empty() { String::new() } else { format!(",\"was\":{}", quote(&c.was)) })).collect();
    let remote = r.get(&["remote"])?.lines().next().unwrap_or("").to_string();
    let url = if remote.is_empty() { String::new() } else { bare(&r.get(&["remote", "get-url", "--", &remote])?) };
    // (not sent yet: where it was never sent, all of it)
    let ahead: Vec<String> = if !born { vec![] } else if up.is_empty() { vec![] } else { r.get(&["rev-list", "--max-count=200", &format!("{up}..HEAD")])?.lines().map(str::to_string).collect() };
    let log = if born { run(at, &["log", "--max-count=60", "--no-show-signature", "--format=%H%x1f%an%x1f%at%x1f%s%x1e", "--", "."], 30)?.text() } else { String::new() };
    let log: Vec<String> = log.split('\x1e').filter_map(|e| { let p: Vec<&str> = e.trim_start().split('\x1f').collect(); let [id, by, when, text] = p[..] else { return None }; Some(format!("{{\"id\":{},\"by\":{},\"at\":{},\"text\":{},\"sent\":{}}}", quote(id), quote(by), when.parse::<i64>().unwrap_or(0), quote(text), !up.is_empty() && !ahead.iter().any(|a| a == id))) }).collect();
    let all: Vec<String> = r.get(&["for-each-ref", "--sort=-committerdate", "--count=100", "--format=%(refname:short)", "refs/heads"])?.lines().map(quote).collect();
    // (the last commit's own words, for one that is put right; and what was put on the shelf)
    let last = if born { sure(run(at, &["log", "-1", "--no-show-signature", "--format=%B"], 10)?)?.line() } else { String::new() };
    let shelf = if born && r.own() { run(at, &["stash", "list", "--max-count=40", "--format=%H%x1f%ct%x1f%gs%x1e"], 10)?.text() } else { String::new() };
    let shelf: Vec<String> = shelf.split('\x1e').filter_map(|e| { let p: Vec<&str> = e.trim_start().split('\x1f').collect(); let [id, when, text] = p[..] else { return None }; Some(format!("{{\"id\":{},\"at\":{},\"text\":{}}}", quote(id), when.parse::<i64>().unwrap_or(0), quote(text.split_once(": ").map_or(text, |x| x.1)))) }).collect();
    let who = [r.get(&["config", "user.name"])?, r.get(&["config", "user.email"])?];
    Ok(format!("{{\"git\":true,\"repo\":true,\"own\":{},\"top\":{},\"within\":{},\"branch\":{},\"born\":{born},\"up\":{},\"ahead\":{},\"behind\":{},\"remote\":{},\"who\":{},\"branches\":[{}],\"changes\":[{}],\"log\":[{}],\"last\":{},\"shelf\":[{}]}}",
        r.own(), quote(&r.top.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()), quote(r.within.trim_end_matches('/')), quote(if branch == "(detached)" { "" } else { &branch }), quote(&up), n('+'), n('-'), quote(&url), !who[0].is_empty() && !who[1].is_empty(), all.join(","), l.join(","), log.join(","), quote(&last), shelf.join(",")))
}
/** an address as it may be shown: without a name and a password in it */
fn bare(u: &str) -> String { match u.split_once("://") { Some((a, b)) => match b.split_once('/') { Some((h, p)) => format!("{a}://{}/{p}", h.rsplit('@').next().unwrap_or(h)), None => format!("{a}://{}", b.rsplit('@').next().unwrap_or(b)) }, None => u.into() } }

/** what changed in a file since the last commit, or (`id`) in a commit, line by line as git writes it: with all that did not change round it, and where
 *  that is too much, a few lines of it */
pub fn diff(at: &Path, path: Option<&str>, id: Option<&str>) -> Result<String, No> {
    let t = patch(at, path, id, "-U1000000")?;
    if long(&t) { short(patch(at, path, id, "-U3")?) } else { Ok(t) }
}
fn long(t: &str) -> bool { t.len() > MOST || t.lines().any(|l| l.len() > 20_000) }
fn patch(at: &Path, path: Option<&str>, id: Option<&str>, round: &str) -> Result<String, No> {
    let r = repo(at)?.ok_or((404, "there is no git here".to_string()))?;
    let how = ["--no-ext-diff", "--no-textconv", "--no-color", "--relative", round];
    let o = match (path, id) {
        (_, Some(id)) if id.len() < 7 || id.len() > 64 || !id.bytes().all(|b| b.is_ascii_hexdigit()) => return Err((400, "which commit".into())),
        (None, Some(id)) => sure(run(at, &[&["show", "--format=", "--first-parent", "-M"], &how[..], &[id, "--", "."]].concat(), 30)?)?,
        (Some(p), None) if good(p) => {
            let known = r.born()? && !r.get(&["ls-tree", "--name-only", "HEAD", "--", p])?.is_empty();
            if known { sure(run(at, &[&["diff"], &how[..], &["HEAD", "--", p]].concat(), 30)?)? }
            // (one git does not know yet: all of it is new)
            else {
                let b = std::fs::read(at.join(p)).map_err(|_| (404, "no such file".to_string()))?;
                let t = match String::from_utf8(b) { Ok(t) if !t.contains('\0') => t, _ => return Ok("Binary files differ\n".into()) };
                let n = t.lines().count();
                Out { ok: true, err: String::new(), out: format!("--- /dev/null\n+++ b/{p}\n@@ -0,0 +1,{n} @@\n{}", t.lines().map(|l| format!("+{l}\n")).collect::<String>()).into_bytes() }
            }
        }
        _ => return Err((400, "which file".into())),
    };
    Ok(o.text())
}
fn short(t: String) -> Result<String, No> {
    // (a saved world is one long line: nobody reads that)
    Ok(if long(&t) { let names: Vec<String> = t.lines().filter(|l| l.starts_with("diff --git ") || l.starts_with("+++ ") || l.starts_with("--- ") || (l.len() < 400 && !l.starts_with(['+', '-', ' ']))).map(|l| format!("{l}\n")).collect(); format!("{}\\ Too long to show\n", names.concat()) } else { t })
}

/** `{"do": …}`. What it gives back: which files of the project are others now, for the page to take them anew */
pub fn act(at: &Path, j: &J) -> Result<String, No> {
    if !there() { return Err((501, "there is no git on this computer".into())); }
    let get = |k: &str| j.get(k).and_then(J::str).unwrap_or("").trim().to_string();
    let what = get("do");
    let said = |l: Vec<String>| Ok(format!("{{\"ok\":true,\"now\":[{}]}}", l.iter().map(|p| quote(p)).collect::<Vec<_>>().join(",")));
    if what == "init" {
        if repo(at)?.is_some() { return Err((409, "there is git here already".into())); }
        sure(run(at, &["init", "--initial-branch=main"], 20)?)?;
        let f = at.join(".gitignore");
        if !f.exists() { std::fs::write(f, "# made again by Clay whenever they are wanted\nbuilds/\n# Clay's own copies of the world as it was\nbackups/\n.DS_Store\n").map_err(|e| (500, e.to_string()))?; }
        return said(vec![]);
    }
    let r = repo(at)?.ok_or((404, "there is no git here yet".to_string()))?;
    let head = || r.get(&["rev-parse", "--verify", "-q", "HEAD"]);
    // what is different in the project's files between two commits
    let between = |a: &str, b: &str| -> Result<Vec<String>, No> { Ok(if a == b || a.is_empty() || b.is_empty() { vec![] } else { sure(run(at, &["diff", "--name-only", "--no-renames", "-z", "--relative", a, b, "--", "."], 30)?)?.text().split('\0').filter(|p| !p.is_empty()).map(str::to_string).collect() }) };
    let name = |n: &str| -> Result<(), No> { if n.is_empty() || n.starts_with('-') || n.len() > 200 || !run(at, &["check-ref-format", "--branch", n], 10)?.ok { Err((400, "a branch's name has no spaces, and none of ~ ^ : ? * [".into())) } else { Ok(()) } };
    match what.as_str() {
        "who" => {
            let (n, e) = (get("name"), get("email"));
            if n.is_empty() || !e.contains('@') || (n.clone() + &e).contains(char::is_control) { return Err((400, "a name and an email".into())); }
            sure(run(at, &["config", "user.name", &n], 10)?)?; sure(run(at, &["config", "user.email", &e], 10)?)?;
        }
        "commit" => {
            // (`amend`: the last commit made again with these in it too, or with other words alone)
            let (amend, text) = (matches!(j.get("amend"), Some(J::Bool(true))), get("text"));
            let l = if amend && j.get("paths").and_then(J::list).is_none_or(|l| l.is_empty()) { vec![] } else { paths(j)? };
            if amend {
                r.whole()?;
                if !r.born()? { return Err((409, "there is no commit yet".into())); }
                if run(at, &["merge-base", "--is-ancestor", "HEAD", "@{u}"], 10)?.ok { return Err((409, "the last commit was sent already, and others may have it: make a new one".into())); }
            }
            if text.is_empty() { return Err((400, "say what it does first".into())); }
            // (what git does not know yet is made known, and only that: the rest of the index is as somebody left it)
            let known = if l.is_empty() { String::new() } else { sure(run(at, &[&["ls-files", "-z", "--"][..], &l.iter().map(String::as_str).collect::<Vec<_>>()].concat(), 30)?)?.text() };
            let known: std::collections::HashSet<&str> = known.split('\0').collect();
            let fresh: Vec<&str> = l.iter().map(String::as_str).filter(|p| !known.contains(p) && at.join(p).exists()).collect();
            if !fresh.is_empty() { sure(run(at, &[&["add", "--"][..], &fresh].concat(), 60)?)?; }
            let o = run(at, &[&["commit", "--only", "--quiet"][..], if amend { &["--amend"] } else { &[] }, &["-m", &text, "--"], &l.iter().map(String::as_str).collect::<Vec<_>>()].concat(), 300)?;
            if !o.ok { if !fresh.is_empty() { let _ = run(at, &[&["rm", "--cached", "--quiet", "--force", "--"][..], &fresh].concat(), 30); } return Err(why(&o)); }
        }
        "discard" => {
            let l = paths(j)?; let born = r.born()?;
            for p in &l {
                if born && !r.get(&["ls-tree", "--name-only", "HEAD", "--", p])?.is_empty() { sure(run(at, &["restore", "--source=HEAD", "--staged", "--worktree", "--", p], 30)?)?; }
                else { let _ = run(at, &["rm", "--cached", "--quiet", "--force", "--ignore-unmatch", "--", p], 30)?; let f = at.join(p); if std::fs::symlink_metadata(&f).is_ok_and(|m| !m.is_dir()) { std::fs::remove_file(f).map_err(|e| (500, e.to_string()))?; } }
            }
            return said(l);
        }
        // (put aside as they are, and the files as they were committed; and back again, the newest shelf or any)
        "shelve" => {
            r.whole()?; let (l, text) = (paths(j)?, get("text"));
            if !r.born()? { return Err((409, "commit something first".into())); }
            sure(run(at, &[&["stash", "push", "--include-untracked", "--quiet", "-m", if text.is_empty() { "Shelved" } else { &text }, "--"][..], &l.iter().map(String::as_str).collect::<Vec<_>>()].concat(), 60)?)?;
            return said(l);
        }
        "unshelve" => {
            r.whole()?; let id = get("id");
            let Some(n) = r.get(&["stash", "list", "--format=%H"])?.lines().position(|x| x == id) else { return Err((404, "it is not on the shelf any more".into())) };
            let n = format!("stash@{{{n}}}");
            let l: Vec<String> = sure(run(at, &["stash", "show", "--include-untracked", "--name-only", "-z", &n], 30)?)?.text().split('\0').filter(|p| !p.is_empty()).map(str::to_string).collect();
            if matches!(j.get("saved"), Some(J::Bool(false))) && l.iter().any(|p| !p.starts_with("scripts/")) { return Err((409, "Save first: this brings other files in the place of these".into())); }
            // (never onto what is being worked on: two versions in one file would leave a project that does not open)
            let now = changes(&sure(run(at, &["status", "--porcelain=v2", "-z", "--untracked-files=all", "--", "."], 60)?)?.text(), &r.within);
            let both: Vec<&str> = l.iter().filter(|p| now.iter().any(|c| &c.path == *p || &c.was == *p)).map(String::as_str).collect();
            if !both.is_empty() { return Err((409, format!("Changed since, and on the shelf too: {}. Commit or shelve those first", both.join(", ")))); }
            let stood: Vec<&str> = l.iter().filter(|p| std::fs::symlink_metadata(at.join(p)).is_ok()).map(String::as_str).collect();
            let o = run(at, &["stash", "pop", "--quiet", &n], 60)?;
            if !o.ok {
                // (committed over since: as it was, and still on the shelf)
                for p in &l { if r.get(&["ls-tree", "--name-only", "HEAD", "--", p])?.is_empty() { if !stood.contains(&p.as_str()) { let _ = std::fs::remove_file(at.join(p)); } continue; } let _ = run(at, &["restore", "--source=HEAD", "--staged", "--worktree", "--", p], 30)?; }
                return Err((409, "These files were committed otherwise since, so it does not fit. It is still on the shelf: bring it back in your own git program".into()));
            }
            return said(l);
        }
        "branch" => { r.whole()?; let n = get("name"); name(&n)?; sure(run(at, &["switch", "-c", &n], 30)?)?; }
        "switch" => { r.whole()?; let (n, was) = (get("name"), head()?); name(&n)?; sure(run(at, &["switch", "--no-guess", &n], 60)?)?; return said(between(&was, &head()?)?); }
        "remote" => {
            r.whole()?; let u = get("url");
            if !(u.starts_with("https://") || u.starts_with("ssh://") || (u.starts_with("git@") && u.contains(':'))) || u.contains(char::is_whitespace) { return Err((400, "an address that begins with https:// or git@".into())); }
            if r.get(&["remote"])?.is_empty() { sure(run(at, &["remote", "add", "origin", &u], 10)?)?; } else { return Err((409, "it has one already".into())); }
        }
        "fetch" => { far(&r, &["fetch", "--quiet"])?; }
        "push" => {
            r.whole()?;
            let up = run(at, &["rev-parse", "--abbrev-ref", "@{u}"], 10)?.ok;
            let (b, to) = (r.get(&["branch", "--show-current"])?, r.get(&["remote"])?.lines().next().unwrap_or("").to_string());
            if b.is_empty() || to.is_empty() { return Err((409, if b.is_empty() { "this is no branch: make one first" } else { "there is nowhere to send it yet" }.into())); }
            if up { far(&r, &["push", "--quiet"])?; } else { far(&r, &["push", "--quiet", "--set-upstream", &to, &b])?; }
        }
        "pull" => {
            r.whole()?; let was = head()?;
            far(&r, &["fetch", "--quiet"])?;
            let o = run(at, &["merge", "--no-edit", "--quiet", "@{u}"], 120)?;
            if !o.ok {
                // (marks of two versions in a world would leave a project that does not open: it is as it was, and which files they are is said)
                let l = run(at, &["diff", "--name-only", "--diff-filter=U"], 10)?.line();
                if l.is_empty() { return Err(why(&o)); }
                sure(run(at, &["merge", "--abort"], 30)?)?;
                return Err((409, format!("Changed both here and there: {}. Nothing was changed: bring them together in your own git program", l.lines().collect::<Vec<_>>().join(", "))));
            }
            return said(between(&was, &head()?)?);
        }
        _ => return Err((400, "what to do".into())),
    }
    said(vec![])
}
/** to or from another computer: with the keys and the keychain git has, and never with a question nobody sees */
fn far(r: &Repo, args: &[&str]) -> Result<(), No> {
    let own = !r.get(&["config", "core.sshCommand"])?.is_empty() || std::env::var_os("GIT_SSH_COMMAND").is_some();
    let o = run_with(&r.at, args, 180, if own { &[] } else { &[("GIT_SSH_COMMAND", "ssh -oBatchMode=yes")] })?;
    if o.ok { return Ok(()); }
    let t = o.err.to_lowercase();
    Err(if t.contains("could not read username") || t.contains("permission denied") || t.contains("authentication failed") || t.contains("host key verification") { (409, format!("It does not let this computer in yet. Do it once in a terminal (git push), and it will be known here.\n{}", why(&o).1)) }
        else if t.contains("non-fast-forward") || t.contains("fetch first") { (409, "There is newer work there. Get that first, then send yours".into()) } else { why(&o) })
}

#[cfg(test)]
mod tests {
    use super::*;
    fn j(t: &str) -> J { crate::json::parse(t).unwrap() }
    #[test]
    fn what_changed_is_read() {
        let l = changes("# branch.head main\x001 .M N... 100644 100644 100644 a b p/scripts/a b.js\x002 R. N... 1 1 1 a b R100 p/n.js\0p/o.js\0? p/x.js\0? q/y.js\0u UU N... 1 1 1 1 a b c p/z.js\x001 .D N... 1 1 0 a b p/d.js\0", "p/");
        assert_eq!(l.iter().map(|c| (c.path.as_str(), c.was.as_str(), c.kind)).collect::<Vec<_>>(), [("scripts/a b.js", "", "changed"), ("n.js", "o.js", "moved"), ("x.js", "", "new"), ("z.js", "", "clash"), ("d.js", "", "gone")]);
        for p in ["", "../a", "a/../b", "/a", "a//b", ".git/config", "a/.GIT/x", ":(top)x"] { assert!(!good(p), "{p}"); }
        assert_eq!(bare("https://me:secret@github.com/a/b.git"), "https://github.com/a/b.git"); assert_eq!(bare("git@github.com:a/b.git"), "git@github.com:a/b.git");
    }
    #[test]
    fn a_project_and_its_history() {
        if !there() { return; }
        let d = std::env::temp_dir().join(format!("clay-git-{}", std::process::id())); let _ = std::fs::remove_dir_all(&d);
        let (one, far_) = (d.join("one"), d.join("far.git")); std::fs::create_dir_all(one.join("scripts")).unwrap();
        let w = |p: &str, t: &str| std::fs::write(one.join(p), t).unwrap();
        w("world.json", "{}"); w("scripts/a.js", "1\n2\n");
        assert_eq!(status(&one).unwrap(), "{\"git\":true,\"repo\":false}");
        act(&one, &j(r#"{"do":"init"}"#)).unwrap(); act(&one, &j(r#"{"do":"who","name":"T","email":"t@example.com"}"#)).unwrap();
        sure(run(&one, &["config", "commit.gpgsign", "false"], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}"));
        assert!(status(&one).unwrap().contains("\"born\":false"));
        act(&one, &j(r#"{"do":"commit","text":"First","paths":["world.json",".gitignore"]}"#)).unwrap();
        // (only what was named, and what somebody put in the index stays there)
        let s = status(&one).unwrap(); assert!(s.contains("\"path\":\"scripts/a.js\",\"kind\":\"new\"") && !s.contains("\"path\":\"world.json\""), "{s}");
        w("world.json", "{\"a\":1}"); sure(run(&one, &["add", "world.json"], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}"));
        act(&one, &j(r#"{"do":"commit","text":"-m and a \"word\"","paths":["scripts/a.js"]}"#)).unwrap();
        let s = status(&one).unwrap(); assert!(s.contains("\"path\":\"world.json\",\"kind\":\"changed\"") && s.contains("-m and a \\\"word\\\""), "{s}");
        w("scripts/a.js", "1\n3\n"); assert!(diff(&one, Some("scripts/a.js"), None).unwrap().contains("-2\n+3\n")); w("scripts/b.js", "x\n"); assert!(diff(&one, Some("scripts/b.js"), None).unwrap().ends_with("+x\n"));
        act(&one, &j(r#"{"do":"discard","paths":["scripts/a.js","scripts/b.js","world.json"]}"#)).unwrap();
        assert_eq!(std::fs::read_to_string(one.join("scripts/a.js")).unwrap(), "1\n2\n"); assert!(!one.join("scripts/b.js").exists());
        // put right, and put on the shelf and back
        act(&one, &j(r#"{"do":"commit","amend":true,"text":"Two","paths":[]}"#)).unwrap(); w("scripts/c.js", "c\n"); w("scripts/a.js", "1\n5\n");
        act(&one, &j(r#"{"do":"commit","amend":true,"text":"Two again\n\nand why","paths":["scripts/c.js"]}"#)).unwrap();
        let s = status(&one).unwrap(); assert!(s.contains("\"last\":\"Two again\\n\\nand why\"") && !s.contains("-m and a") && s.contains("a.js\",\"kind\":\"changed\"") && !s.contains("c.js"), "{s}");
        w("scripts/n.js", "n\n"); assert!(status(&one).unwrap().contains("n.js\",\"kind\":\"new\",\"loose\":true"));
        act(&one, &j(r#"{"do":"shelve","text":"Later","paths":["scripts/a.js","scripts/n.js"]}"#)).unwrap();
        let s = status(&one).unwrap(); assert!(s.contains("\"changes\":[]") && s.contains("\"text\":\"Later\""), "{s}");
        let id = s.split("\"shelf\":[{\"id\":\"").nth(1).unwrap()[..40].to_string(); let back = j(&format!("{{\"do\":\"unshelve\",\"id\":\"{id}\"}}"));
        w("scripts/a.js", "7\n"); assert!(act(&one, &back).is_err()); act(&one, &j(r#"{"do":"discard","paths":["scripts/a.js"]}"#)).unwrap();
        act(&one, &back).unwrap(); assert_eq!(std::fs::read_to_string(one.join("scripts/a.js")).unwrap(), "1\n5\n"); assert!(one.join("scripts/n.js").exists() && act(&one, &back).is_err());
        act(&one, &j(r#"{"do":"discard","paths":["scripts/a.js","scripts/n.js"]}"#)).unwrap();
        // (committed otherwise since: nothing half done, and it is on the shelf still)
        w("scripts/a.js", "1\n6\n"); w("scripts/n.js", "n\n"); act(&one, &j(r#"{"do":"shelve","text":"","paths":["scripts/a.js","scripts/n.js"]}"#)).unwrap(); w("scripts/a.js", "1\n8\n"); act(&one, &j(r#"{"do":"commit","text":"Eight","paths":["scripts/a.js"]}"#)).unwrap();
        let s = status(&one).unwrap(); let id = s.split("\"shelf\":[{\"id\":\"").nth(1).unwrap()[..40].to_string(); assert!(act(&one, &j(&format!("{{\"do\":\"unshelve\",\"id\":\"{id}\"}}"))).is_err());
        let s = status(&one).unwrap(); assert!(s.contains("\"changes\":[]") && s.contains(&id) && std::fs::read_to_string(one.join("scripts/a.js")).unwrap() == "1\n8\n", "{s}");
        // what it leaves alone
        w(".gitignore", "*.tmp\nbig/\n"); w("a.tmp", "x"); std::fs::create_dir_all(one.join("big/er")).unwrap(); w("big/er/b.bin", "x"); assert_eq!(ignored(&one).unwrap(), "[\"a.tmp\",\"big/\"]");
        act(&one, &j(r#"{"do":"commit","text":"Left alone","paths":[".gitignore"]}"#)).unwrap();
        // a branch, and back
        act(&one, &j(r#"{"do":"branch","name":"try"}"#)).unwrap(); w("scripts/a.js", "9\n"); act(&one, &j(r#"{"do":"commit","text":"Nine","paths":["scripts/a.js"]}"#)).unwrap();
        assert_eq!(act(&one, &j(r#"{"do":"switch","name":"main"}"#)).unwrap(), "{\"ok\":true,\"now\":[\"scripts/a.js\"]}");
        for n in ["--orphan", "a b", ""] { assert!(act(&one, &j(&format!("{{\"do\":\"switch\",\"name\":\"{n}\"}}"))).is_err()); }
        // sent, and the two sides changed: nothing is left half done
        sure(run(&d, &["init", "--bare", "--initial-branch=main", "far.git"], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}"));
        assert!(act(&one, &j(r#"{"do":"remote","url":"ext::sh -c x"}"#)).is_err()); assert!(act(&one, &j(r#"{"do":"push"}"#)).is_err());
        sure(run(&one, &["remote", "add", "origin", far_.to_str().unwrap()], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}"));
        act(&one, &j(r#"{"do":"push"}"#)).unwrap(); assert!(status(&one).unwrap().contains("\"up\":\"origin/main\"")); assert!(act(&one, &j(r#"{"do":"commit","amend":true,"text":"No","paths":[]}"#)).is_err());
        sure(run(&d, &["clone", "--quiet", "far.git", "two"], 20).unwrap()).unwrap_or_else(|e| panic!("{e:?}")); let two = d.join("two");
        act(&two, &j(r#"{"do":"who","name":"U","email":"u@example.com"}"#)).unwrap(); sure(run(&two, &["config", "commit.gpgsign", "false"], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}"));
        std::fs::write(two.join("scripts/a.js"), "theirs\n").unwrap(); act(&two, &j(r#"{"do":"commit","text":"Theirs","paths":["scripts/a.js"]}"#)).unwrap(); act(&two, &j(r#"{"do":"push"}"#)).unwrap();
        w("scripts/a.js", "mine\n"); act(&one, &j(r#"{"do":"commit","text":"Mine","paths":["scripts/a.js"]}"#)).unwrap();
        let e = act(&one, &j(r#"{"do":"push"}"#)).unwrap_err(); assert!(e.1.starts_with("There is newer work"), "{e:?}");
        let e = act(&one, &j(r#"{"do":"pull"}"#)).unwrap_err(); assert!(e.1.contains("scripts/a.js"), "{e:?}"); assert_eq!(std::fs::read_to_string(one.join("scripts/a.js")).unwrap(), "mine\n"); assert!(status(&one).unwrap().contains("\"changes\":[]"));
        // inside a larger one: only its own files, and nothing that changes the rest
        let p = one.join("inner"); std::fs::create_dir_all(&p).unwrap(); std::fs::write(p.join("i.js"), "i\n").unwrap(); w("scripts/a.js", "not its\n");
        let s = status(&p).unwrap(); assert!(s.contains("\"own\":false") && s.contains("\"path\":\"i.js\"") && !s.contains("a.js\",\"kind"), "{s}");
        act(&p, &j(r#"{"do":"commit","text":"Inner","paths":["i.js"]}"#)).unwrap(); assert!(act(&p, &j(r#"{"do":"switch","name":"try"}"#)).is_err());
        // one whose own settings would start a program
        sure(run(&one, &["config", "filter.x.clean", "touch /tmp/no"], 10).unwrap()).unwrap_or_else(|e| panic!("{e:?}")); assert_eq!(status(&one).unwrap_err().0, 403);
        let _ = std::fs::remove_dir_all(&d);
    }
}
