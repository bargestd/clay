//! As much of HTTP/1.1 as a browser speaks to it: one thread a connection, kept open between requests.
use std::io::{self, BufRead, BufReader, Read, Write};
use crate::wire::Wire;
use std::time::Duration;

const HEAD: usize = 64 << 10;

pub struct Req {
    pub method: String,
    /** the path decoded, and what followed the question mark as it came */
    pub path: String,
    pub raw: String,
    pub query: String,
    pub heads: Vec<(String, String)>,
    pub body: Vec<u8>,
    /** from another machine */
    pub far: bool,
}
impl Req {
    pub fn head(&self, k: &str) -> Option<&str> { self.heads.iter().find(|h| h.0 == k).map(|h| h.1.as_str()) }
    pub fn q(&self, k: &str) -> Option<String> { param(&self.query, k) }
    pub fn reads(&self) -> bool { self.method == "GET" || self.method == "HEAD" }
}
pub fn param(query: &str, k: &str) -> Option<String> { query.split('&').filter_map(|p| { let (a, b) = p.split_once('=').unwrap_or((p, "")); Some((form(a)?, form(b)?)) }).find(|p| p.0 == k).map(|p| p.1) }
fn form(s: &str) -> Option<String> { decode(&s.replace('+', " ")) }
/** %41 to A; None where it is not text */
pub fn decode(s: &str) -> Option<String> {
    let b = s.as_bytes();
    let (mut o, mut i) = (Vec::with_capacity(b.len()), 0);
    while i < b.len() {
        if b[i] == b'%' {
            let h = b.get(i + 1..i + 3).filter(|h| h.iter().all(|c| c.is_ascii_hexdigit()))?;
            o.push(u8::from_str_radix(std::str::from_utf8(h).ok()?, 16).ok()?);
            i += 3;
        } else { o.push(b[i]); i += 1; }
    }
    String::from_utf8(o).ok()
}

pub enum Body { Bytes(Vec<u8>), File(std::fs::File, u64) }
pub struct Res { pub code: u16, pub heads: Vec<(String, String)>, pub body: Body }
impl Res {
    pub fn new(code: u16, body: impl Into<Vec<u8>>) -> Res { Res { code, heads: vec![], body: Body::Bytes(body.into()) } }
    pub fn json(code: u16, t: impl Into<Vec<u8>>) -> Res { Res::new(code, t).with("Content-Type", "application/json") }
    pub fn with(mut self, k: &str, v: impl Into<String>) -> Res { self.heads.push((k.into(), v.into())); self }
}
fn said(code: u16) -> &'static str {
    match code { 200 => "OK", 204 => "No Content", 206 => "Partial Content", 302 => "Found", 304 => "Not Modified", 400 => "Bad Request", 403 => "Forbidden", 404 => "Not Found", 405 => "Method Not Allowed",
        409 => "Conflict", 411 => "Length Required", 413 => "Content Too Large", 416 => "Range Not Satisfiable", 421 => "Misdirected Request", 423 => "Locked", 431 => "Request Header Fields Too Large", 502 => "Bad Gateway", _ => "Error" }
}

/** what every answer carries: the page may share memory with its workers (vite.config.ts ISOLATE), and nothing is guessed */
pub const ALWAYS: &str = "Cross-Origin-Opener-Policy: same-origin\r\nCross-Origin-Embedder-Policy: require-corp\r\nCross-Origin-Resource-Policy: same-origin\r\nX-Content-Type-Options: nosniff\r\n";

/** what a request may be, known from its head alone, before any of its body is taken in: the most it may send, or a refusal */
pub type Admit<'a> = &'a dyn Fn(&Req) -> Result<u64, Res>;
/** a request answered, or one that took the connection for itself (a stream of news, something passed on) */
pub enum Done { Answer(Res), Taken }

pub fn serve(stream: Wire, admit: Admit, answer: &dyn Fn(Req, &mut Wire) -> Done) -> io::Result<()> {
    stream.times(Duration::from_secs(75), Duration::from_secs(60))?;
    let far = stream.far();
    let mut out = stream.try_clone()?;
    let mut r = BufReader::with_capacity(64 << 10, stream);
    loop {
        let Some(mut req) = (match head(&mut r) { Ok(q) => q, Err(code) => { send(&mut out, Res::new(code, ""), false, true)?; return Ok(()); } }) else { return Ok(()) };
        req.far = far;
        let only = req.method == "HEAD";
        let mut last = req.head("connection").is_some_and(|c| c.eq_ignore_ascii_case("close"));
        let most = match admit(&req) { Ok(n) => n, Err(res) => { send(&mut out, res, only, true)?; return Ok(()); } };
        // (a body of unknown length: no browser sends one from a page unless asked to)
        if req.head("transfer-encoding").is_some() { send(&mut out, Res::new(411, "how long it is must be said"), only, true)?; return Ok(()); }
        let len = match req.head("content-length") {
            None => 0,
            Some(l) => match l.parse::<u64>() { Ok(n) if l.bytes().all(|c| c.is_ascii_digit()) => n, _ => { send(&mut out, Res::new(400, ""), only, true)?; return Ok(()); } },
        };
        if len > most { send(&mut out, Res::new(413, format!("more than {} MB", most as f64 / 1e6)), only, true)?; return Ok(()); }
        if req.head("expect").is_some_and(|e| e.eq_ignore_ascii_case("100-continue")) { out.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")?; }
        (&mut r).take(len).read_to_end(&mut req.body)?;
        if (req.body.len() as u64) < len { return Ok(()); }
        match answer(req, &mut out) {
            Done::Taken => return Ok(()),
            Done::Answer(res) => { last |= res.code >= 500; send(&mut out, res, only, last)?; }
        }
        if last { return Ok(()); }
    }
}
/** the head of the next request; None: there is no more; Err: what is wrong with it */
fn head(r: &mut BufReader<Wire>) -> Result<Option<Req>, u16> {
    let mut lines: Vec<String> = vec![];
    let mut left = HEAD;
    loop {
        let mut l = vec![];
        let n = match r.by_ref().take(left as u64).read_until(b'\n', &mut l) { Ok(n) => n, Err(_) => return Ok(None) };
        if n == 0 { return if left == 0 { Err(431) } else { Ok(None) }; }
        left -= n;
        if l.last() != Some(&b'\n') { return if left == 0 { Err(431) } else { Ok(None) }; }
        l.pop();
        if l.last() == Some(&b'\r') { l.pop(); }
        if l.is_empty() { if lines.is_empty() { continue; } break; }
        lines.push(String::from_utf8(l).map_err(|_| 400u16)?);
    }
    let mut first = lines[0].split(' ');
    let (Some(method), Some(target), Some("HTTP/1.1"), None) = (first.next(), first.next(), first.next(), first.next()) else { return Err(400) };
    if !target.starts_with('/') { return Err(400); }
    let (raw, query) = target.split_once('?').unwrap_or((target, ""));
    let path = decode(raw).filter(|p| !p.contains('\0')).ok_or(400u16)?;
    let mut heads: Vec<(String, String)> = vec![];
    for l in &lines[1..] {
        let (k, v) = l.split_once(':').ok_or(400u16)?;
        // (a name with a gap in it, or a length said twice, is how one request is made to look like two)
        if k.is_empty() || k.bytes().any(|c| c <= b' ') { return Err(400); }
        let k = k.to_ascii_lowercase();
        if matches!(k.as_str(), "content-length" | "host" | "transfer-encoding" | "origin") && heads.iter().any(|h| h.0 == k) { return Err(400); }
        heads.push((k, v.trim().into()));
    }
    Ok(Some(Req { method: method.into(), path, raw: raw.into(), query: query.into(), heads, body: vec![], far: false }))
}
pub fn send(out: &mut Wire, res: Res, only: bool, last: bool) -> io::Result<()> {
    let len = match &res.body { Body::Bytes(b) => b.len() as u64, Body::File(_, n) => *n };
    let mut h = format!("HTTP/1.1 {} {}\r\n{ALWAYS}", res.code, said(res.code));
    for (k, v) in &res.heads { h.push_str(k); h.push_str(": "); h.extend(v.chars().filter(|c| *c != '\r' && *c != '\n')); h.push_str("\r\n"); }
    if !matches!(res.code, 204 | 304) { h.push_str(&format!("Content-Length: {len}\r\n")); }
    h.push_str(if last { "Connection: close\r\n\r\n" } else { "\r\n" });
    let mut h = h.into_bytes();
    if only || matches!(res.code, 204 | 304) { return out.write_all(&h); }
    match res.body {
        Body::Bytes(b) => { if b.len() < 32 << 10 { h.extend(b); out.write_all(&h) } else { out.write_all(&h)?; out.write_all(&b) } }
        Body::File(mut f, n) => {
            out.write_all(&h)?;
            let (mut left, mut buf) = (n, vec![0u8; (n as usize).clamp(1, 256 << 10)]);
            while left > 0 {
                let k = f.read(&mut buf[..(left as usize).min(256 << 10)])?;
                // (cut short under us: the length is said already, so the connection ends and the page sees it)
                if k == 0 { return Err(io::ErrorKind::UnexpectedEof.into()); }
                out.write_all(&buf[..k])?;
                left -= k as u64;
            }
            Ok(())
        }
    }
}
