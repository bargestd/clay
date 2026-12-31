//! A project made into a folder for Windows (docs/research/targets, step B): Electron's own files for it with the game in them, on any kind of
//! computer. They are not in Clay: the first game made for Windows fetches them from Electron's page on GitHub, and they are kept in ~/.clay/shells.
use crate::export::{file_name, game, into, io_no, mark, obj, size, Built, No, Parts};
use crate::json::{quote, J};
use crate::{pe, update};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

/** the same Electron as Clay's own (apps/desktop/package.json), and what Electron says its file adds up to */
pub const ELECTRON: &str = "45.8.3";
const SUM: &str = "ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600";
const BYTES: u64 = 158_593_296;

/** Electron's files for Windows: where they are kept, once here */
fn shell(home: &Path) -> Result<PathBuf, No> {
    let all = home.join("shells");
    let end = all.join(format!("electron-{ELECTRON}-windows-x64"));
    if end.join("electron.exe").is_file() { return Ok(end); }
    let new = all.join(format!(".new-{}", std::process::id()));
    let _ = fs::remove_dir_all(&new);
    fs::create_dir_all(&new).map_err(io_no(&new))?;
    let got = (|| {
        let (zip, files) = (new.join("electron.zip"), new.join("files"));
        // (a check's own server, on this machine alone, may stand in for GitHub: what comes is held to the same sum)
        let url = std::env::var("CLAY_WINDOWS_FROM").ok().filter(|u| update::loopback(u)).unwrap_or(format!("https://github.com/electron/electron/releases/download/v{ELECTRON}/electron-v{ELECTRON}-win32-x64.zip"));
        update::fetch(&url, BYTES, 120 + BYTES / 250_000, Some(&zip), None).map_err(|e| (502, format!("Electron's files for Windows could not be fetched: {e}")))?;
        if update::sum(&zip).ok().as_deref() != Some(SUM) { return Err((502, "what came is not Electron's file for Windows: it was thrown away".into())); }
        fs::create_dir(&files).map_err(io_no(&files))?;
        // (the system's own: on a Mac and on Windows tar opens a zip, elsewhere unzip does)
        let open = if cfg!(any(windows, target_os = "macos")) { Command::new("tar").arg("-xf").arg(&zip).arg("-C").arg(&files).output() } else { Command::new("unzip").arg("-q").arg(&zip).arg("-d").arg(&files).output() }.map_err(|e| (500, format!("opening it: {e}")))?;
        if !open.status.success() || !files.join("electron.exe").is_file() { return Err((500, format!("opening it: {}", String::from_utf8_lossy(&open.stderr).trim()))); }
        // (another may have been as quick)
        if end.is_dir() { return Ok(()); }
        fs::rename(&files, &end).map_err(io_no(&end))
    })();
    let _ = fs::remove_dir_all(&new);
    got.map(|()| end)
}

/** a name Windows takes: none of its signs, no dot or space at the end, and none of the words it keeps for itself */
pub fn plain(n: &str) -> String {
    let s: String = file_name(n).chars().map(|c| if "<>\"|?*".contains(c) { '-' } else { c }).collect();
    let s = s.trim_end_matches(['.', ' ']);
    let first = s.split('.').next().unwrap_or("").trim().to_uppercase();
    let kept = ["CON", "PRN", "AUX", "NUL"].contains(&&*first) || (first.len() == 4 && (first.starts_with("COM") || first.starts_with("LPT")) && first.as_bytes()[3].is_ascii_digit());
    if s.is_empty() { "Game".into() } else if kept { format!("{s} game") } else { s.into() }
}

pub fn windows(project: &Path, from: &Parts, start: Option<&J>) -> Result<Built, No> {
    let us = [from.root.join("shell"), from.root.join("apps/desktop/game")].into_iter().find(|f| f.join("main.js").is_file()).ok_or((501, "the game's window is not here (apps/desktop/game)".to_string()))?;
    obj(project, "clay.project.json")?;
    let shell = shell(&from.home)?;
    into(project, "windows", |o| {
        let about = obj(project, "clay.project.json")?;
        let real = about.get("name").and_then(J::str).unwrap_or("Game");
        let name = plain(real);
        o.all(&shell, &name)?;
        let at = o.at.join(&name);
        // (Electron's own page and program out, its licences by its name)
        for f in ["resources/default_app.asar", "version", "electron.exe"] { let _ = fs::remove_file(at.join(f)); }
        for f in ["LICENSE", "LICENSES.chromium.html"] { fs::rename(at.join(f), at.join(format!("electron-{f}"))).map_err(io_no(&at))?; }
        let (exe, ico) = (shell.join("electron.exe"), us.join("game.ico"));
        let file = format!("{name}.exe");
        let b = pe::dress(fs::read(&exe).map_err(io_no(&exe))?, real, &file, &fs::read(&ico).map_err(io_no(&ico))?).map_err(|e| (500, e))?;
        o.write(&format!("{name}/{file}"), &b)?;
        o.copy(&us.join("main.js"), &format!("{name}/resources/app/main.js"))?;
        o.write(&format!("{name}/resources/app/package.json"), format!("{{\"name\":\"game\",\"productName\":{},\"version\":\"1.0.0\",\"main\":\"main.js\"}}\n", quote(&name)).as_bytes())?;
        game(o, &format!("{name}/resources/app/game/"), project, from, start)?;
        (o.files, o.bytes) = size(&o.at)?;
        mark(o, "windows", &name)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names() { for (a, b) in [("My <game>: é", "My -game-- é"), ("a. .", "a"), ("con", "con game"), ("Com1.x", "Com1.x game"), ("command", "command"), ("...", "Game")] { assert_eq!(plain(a), b); } }
    #[test]
    fn the_same_electron_as_clays() {
        let p = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../apps/desktop/package.json");
        assert!(fs::read_to_string(p).unwrap().contains(&format!("\"electron\": \"{ELECTRON}\"")), "another Electron: its number, sum and size go in windows.rs");
    }
}
