//! A file opened in another program of this machine, or shown in its folder: for the one at this machine alone (routes.rs asks who it is).
//! A file is only ever opened to be written in, never run: on Windows a .js would be.
use crate::json::quote;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

/** the code editors looked for on a Mac: what each is called, and its app's name */
const KNOWN: [(&str, &str); 14] = [
    ("WebStorm", "WebStorm"), ("IntelliJ IDEA", "IntelliJ IDEA"), ("RustRover", "RustRover"), ("CLion", "CLion"), ("VS Code", "Visual Studio Code"), ("Cursor", "Cursor"), ("Zed", "Zed"),
    ("Sublime Text", "Sublime Text"), ("Nova", "Nova"), ("BBEdit", "BBEdit"), ("Xcode", "Xcode"), ("MacVim", "MacVim"), ("Emacs", "Emacs"), ("TextEdit", "TextEdit"),
];
fn apps() -> Vec<(&'static str, PathBuf)> {
    if !cfg!(target_os = "macos") { return vec![]; }
    let mut dirs = vec![PathBuf::from("/Applications"), PathBuf::from("/System/Applications")];
    if let Some(h) = std::env::var_os("HOME") { dirs.push(PathBuf::from(h).join("Applications")); }
    KNOWN.iter().filter_map(|(name, app)| dirs.iter().map(|d| d.join(format!("{app}.app"))).find(|p| p.is_dir()).map(|p| (*name, p))).collect()
}
/** the programs a script can be opened in, by name; "" is this machine's own choice for text */
pub fn list() -> String { format!("[{}]", apps().iter().map(|a| quote(a.0)).collect::<Vec<_>>().join(",")) }

/** `app`: one of `list`, or none. `folder`: its folder is shown, with the file picked in it */
pub fn show(file: &Path, folder: bool, app: &str) -> Result<(), (u16, String)> {
    // (a check says what is asked for to a program of its own: nothing opens on the screen of whoever is at work)
    let (program, args): (PathBuf, Vec<String>) = {
        let f = file.to_string_lossy().trim_start_matches(r"\\?\").to_string();
        if cfg!(target_os = "macos") {
            let a = if folder { vec!["-R".into(), f] } else if app.is_empty() { vec!["-t".into(), f] } else {
                let Some((_, at)) = apps().into_iter().find(|a| a.0 == app) else { return Err((400, format!("there is no {app} on this computer"))) };
                vec!["-a".into(), at.to_string_lossy().into_owned(), f]
            };
            ("/usr/bin/open".into(), a)
        } else if cfg!(windows) {
            if folder { ("explorer.exe".into(), vec![format!("/select,{f}")]) } else { ("rundll32.exe".into(), vec!["shell32.dll,OpenAs_RunDLL".into(), f]) }
        } else { ("xdg-open".into(), vec![if folder { file.parent().unwrap_or(file).to_string_lossy().into_owned() } else { f }]) }
    };
    let program = std::env::var_os("CLAY_OPENER").map_or(program, PathBuf::from);
    let mut c = Command::new(&program).args(&args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().map_err(|e| (500, format!("it could not be opened: {e}")))?;
    std::thread::spawn(move || { let _ = c.wait(); });
    Ok(())
}
