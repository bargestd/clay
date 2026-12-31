//! Files: given out, written whole, and written only onto the version that was read (tools/guard.mjs, which this takes over from).
use crate::http::{Body, Req, Res};
use crate::sha256;
use std::fs;
use std::io::{self, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;

/** a file below `dir` by the path it was asked for: None where that would be hidden, above the folder, or through a link out of it */
pub fn below(dir: &Path, asked: &str) -> Option<PathBuf> {
    let mut at = dir.to_path_buf();
    for p in asked.split('/').filter(|p| !p.is_empty()) {
        if p.starts_with('.') || p.contains(['\\', ':', '\0']) { return None; }
        at.push(p);
    }
    let (real, top) = (at.canonicalize().ok()?, dir.canonicalize().ok()?);
    (real.starts_with(&top) && real.is_file()).then_some(real)
}

pub fn kind(p: &Path) -> &'static str {
    match p.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase().as_str() {
        "html" => "text/html; charset=utf-8", "js" | "mjs" => "text/javascript; charset=utf-8", "css" => "text/css; charset=utf-8", "json" | "map" => "application/json", "wasm" => "application/wasm",
        "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "webp" => "image/webp", "avif" => "image/avif", "svg" => "image/svg+xml", "gif" => "image/gif", "ico" => "image/x-icon", "ktx2" => "image/ktx2",
        "glb" => "model/gltf-binary", "gltf" => "model/gltf+json", "woff2" => "font/woff2", "woff" => "font/woff", "ttf" => "font/ttf", "txt" | "md" => "text/plain; charset=utf-8",
        "mp3" => "audio/mpeg", "ogg" => "audio/ogg", "wav" => "audio/wav", "m4a" => "audio/mp4", "flac" => "audio/flac", "mp4" => "video/mp4", "webm" => "video/webm",
        _ => "application/octet-stream",
    }
}

/** a file as an answer. `cache`: what the browser may do with it; it asks again with the version it has, and is told if that will do */
pub fn give(r: &Req, p: &Path, cache: &str) -> Res {
    let Ok((mut f, m)) = fs::File::open(p).and_then(|f| f.metadata().map(|m| (f, m))) else { return Res::new(404, "no such file") };
    let (len, at) = (m.len(), m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_nanos()));
    let tag = format!("\"{len:x}-{at:x}\"");
    let res = |code, body| Res { code, heads: vec![("Content-Type".into(), kind(p).into()), ("Cache-Control".into(), cache.into()), ("ETag".into(), tag.clone()), ("Accept-Ranges".into(), "bytes".into())], body };
    if r.head("if-none-match").is_some_and(|t| t.split(',').any(|t| t.trim().trim_start_matches("W/") == tag)) { return res(304, Body::Bytes(vec![])); }
    if let Some(s) = r.head("range").and_then(|s| s.strip_prefix("bytes=")).filter(|s| !s.contains(',') && r.head("if-range").is_none_or(|t| t == tag)) {
        let part = s.split_once('-').and_then(|(a, b)| match (a.parse::<u64>().ok(), b.parse::<u64>().ok()) {
            (Some(a), b) if a < len => Some((a, b.unwrap_or(len - 1).min(len - 1))).filter(|x| x.0 <= x.1),
            (None, Some(n)) if a.is_empty() && n > 0 && len > 0 => Some((len.saturating_sub(n), len - 1)),
            _ => None,
        });
        let Some((a, b)) = part else { return Res::new(416, "").with("Content-Range", format!("bytes */{len}")) };
        if f.seek(SeekFrom::Start(a)).is_err() { return Res::new(500, ""); }
        return res(206, Body::File(f, b - a + 1)).with("Content-Range", format!("bytes {a}-{b}/{len}"));
    }
    res(200, Body::File(f, len))
}

/** written whole and renamed, so that nobody reads half a file */
pub fn whole(p: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(d) = p.parent() { fs::create_dir_all(d)?; }
    let mut t = p.as_os_str().to_owned();
    t.push(".tmp");
    fs::write(&t, bytes)?;
    fs::rename(&t, p)
}
/** one at a time, so that two Saves at once cannot both pass */
static SAVING: Mutex<()> = Mutex::new(());
/** taken out, if it is still that version */
pub fn drop_onto(p: &Path, onto: &str) -> io::Result<bool> {
    let _one = SAVING.lock().unwrap_or_else(|e| e.into_inner());
    if sha256::hex(&fs::read(p)?) != onto { return Ok(false); }
    fs::remove_file(p).map(|_| true)
}
/** done with nobody saving meanwhile */
pub fn alone<T>(f: impl FnOnce() -> T) -> T { let _one = SAVING.lock().unwrap_or_else(|e| e.into_inner()); f() }
/** written if the file is still the version the page read (its SHA-256, or nothing for no file): false when it is another by now */
pub fn write_onto(p: &Path, onto: &str, bytes: &[u8]) -> io::Result<bool> { write_after(p, onto, bytes, || {}) }
/** the same, with something done just before it is written over */
pub fn write_after(p: &Path, onto: &str, bytes: &[u8], first: impl FnOnce()) -> io::Result<bool> {
    let _one = SAVING.lock().unwrap_or_else(|e| e.into_inner());
    let now = match fs::read(p) { Ok(b) => sha256::hex(&b), Err(e) if e.kind() == io::ErrorKind::NotFound => String::new(), Err(e) => return Err(e) };
    if now != onto { return Ok(false); }
    first();
    whole(p, bytes).map(|_| true)
}
