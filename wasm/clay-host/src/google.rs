//! Coming in with a company's Google account instead of a secret in an invitation (docs/research/studio, step 10). An admin names an
//! address, or a whole company; whoever signs in as that is given a key of their own, good for a month.
//!  - the machine the project is on has the company's own client at Google (~/.clay/google.json), and asks Google itself who it was: so
//!    what it is told came straight from Google, over an encrypted line, and the client's secret goes to nobody else.
//!  - who comes from their own Clay signs in in their own browser, which hands the answer to that Clay (Google's rules for desktop apps:
//!    PKCE, and an address on their own machine). What Google signs carries the sum of the certificate they were invited to, so a machine
//!    that is not that one cannot take the sign-in further and pass for them.
//!  - with a company's own certificate and name it is all in the browser.
use crate::http::param;
use crate::json::{self, quote, J};
use crate::sha256;
use ring::digest;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::Path;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

/** where Google is asked; a check puts its own there, on this machine alone */
fn at(what: &str) -> String {
    let test = std::env::var("CLAY_GOOGLE").ok().filter(|u| crate::update::loopback(u));
    match (test, what) { (Some(t), w) => format!("{t}/{w}"), (None, "auth") => "https://accounts.google.com/o/oauth2/v2/auth".into(), _ => "https://oauth2.googleapis.com/token".into() }
}
pub fn testing() -> bool { std::env::var("CLAY_GOOGLE").is_ok_and(|u| crate::update::loopback(&u)) }

#[derive(Clone, Default)]
pub struct Client { pub id: String, pub secret: String }
pub fn client(home: &Path) -> Option<Client> {
    let j = json::parse(&std::fs::read_to_string(home.join("google.json")).ok()?).ok()?;
    let f = |k: &str| j.get(k).and_then(J::str).unwrap_or("").to_string();
    Some(Client { id: f("id"), secret: f("secret") }).filter(|c| is_client(&c.id))
}
pub fn is_client(id: &str) -> bool { id.len() < 200 && id.ends_with(".apps.googleusercontent.com") && id.bytes().all(|c| c.is_ascii_alphanumeric() || b".-_".contains(&c)) }

fn url64(b: &[u8]) -> String {
    const L: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    b.chunks(3).flat_map(|c| { let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32; (0..=c.len()).map(move |i| L[(n >> (18 - 6 * i) & 63) as usize] as char) }).collect()
}
fn from64(t: &str) -> Option<Vec<u8>> {
    let (mut out, mut n, mut bits) = (vec![], 0u32, 0);
    for c in t.trim_end_matches('=').bytes() {
        n = n << 6 | match c { b'A'..=b'Z' => c - b'A', b'a'..=b'z' => c - b'a' + 26, b'0'..=b'9' => c - b'0' + 52, b'-' => 62, b'_' => 63, _ => return None } as u32;
        bits += 6;
        if bits >= 8 { bits -= 8; out.push((n >> bits) as u8); }
    }
    Some(out)
}
pub fn percent(t: &str) -> String { t.bytes().map(|b| if b.is_ascii_alphanumeric() || b"-._~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
/** what nobody can guess */
pub fn chance() -> String { let mut b = [0u8; 32]; let _ = ring::rand::SecureRandom::fill(&ring::rand::SystemRandom::new(), &mut b).map_err(|_| std::process::abort()); url64(&b) }
/** what Google is asked to sign: the machine this is meant for, and this one time */
pub fn nonce(sum: &str, salt: &str) -> String { sha256::hex(format!("clay {sum} {salt}").as_bytes()) }

/** a sign-in that is on its way */
pub struct Going { pub verifier: String, pub salt: String, pub state: String, pub back: String }
impl Going {
    pub fn new(back: String) -> Going { Going { verifier: chance(), salt: chance(), state: chance(), back } }
    pub fn url(&self, client: &str, sum: &str) -> String {
        let l = [("client_id", client), ("redirect_uri", &self.back), ("response_type", "code"), ("scope", "openid email profile"), ("code_challenge", &url64(digest::digest(&digest::SHA256, self.verifier.as_bytes()).as_ref())), ("code_challenge_method", "S256"), ("state", &self.state), ("nonce", &nonce(sum, &self.salt)), ("prompt", "select_account")];
        format!("{}?{}", at("auth"), l.iter().map(|(k, v)| format!("{k}={}", percent(v))).collect::<Vec<_>>().join("&"))
    }
}

/** who Google says it is */
#[derive(Debug, PartialEq, Clone)]
pub struct Who { pub sub: String, pub mail: String, pub company: Option<String>, pub name: String }
/** what Google was asked, and gave back over its own encrypted line */
pub fn who(c: &Client, code: &str, verifier: &str, back: &str, nonce: &str) -> Result<Who, String> {
    let mut form = format!("grant_type=authorization_code&code={}&code_verifier={}&redirect_uri={}&client_id={}", percent(code), percent(verifier), percent(back), percent(&c.id));
    if !c.secret.is_empty() { form.push_str(&format!("&client_secret={}", percent(&c.secret))); }
    let b = crate::update::fetch(&at("token"), 1 << 16, 20, None, Some(&form)).map_err(|e| format!("Google did not take the sign-in ({e})"))?;
    let j = std::str::from_utf8(&b).map_err(|e| e.to_string()).and_then(json::parse)?;
    read(j.get("id_token").and_then(J::str).ok_or("Google did not say who it was")?, &c.id, nonce, SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs()))
}
/** (its signature is not looked at: it is read only from Google's own answer, never from anybody who passes it on) */
fn read(token: &str, client: &str, nonce: &str, now: u64) -> Result<Who, String> {
    let j = token.split('.').nth(1).and_then(from64).and_then(|b| String::from_utf8(b).ok()).and_then(|t| json::parse(&t).ok()).ok_or("what Google said cannot be read")?;
    let s = |k: &str| j.get(k).and_then(J::str);
    if !matches!(s("iss"), Some("https://accounts.google.com" | "accounts.google.com")) || s("aud") != Some(client) { return Err("that sign-in is not for this Clay".into()); }
    if !matches!(j.get("exp"), Some(J::Num(n)) if n.parse::<u64>().is_ok_and(|e| e > now)) { return Err("that sign-in is too old: try again".into()); }
    if s("nonce") != Some(nonce) { return Err("that sign-in was meant for another machine".into()); }
    let sure = matches!(j.get("email_verified"), Some(J::Bool(true))) || s("email_verified") == Some("true");
    let (mail, company) = (s("email").unwrap_or("").to_lowercase(), s("hd").map(str::to_lowercase));
    // (of any other address Google only knew once whose it was)
    if !sure || company.is_none() && !mail.ends_with("@gmail.com") { return Err(format!("{mail} is not an address Google itself looks after: ask for an invitation with a key instead")); }
    let name = s("name").filter(|n| !n.trim().is_empty()).unwrap_or(&mail).trim().chars().take(40).collect();
    Ok(Who { sub: s("sub").filter(|s| !s.is_empty() && s.len() < 256).ok_or("Google did not say who it was")?.into(), mail, company, name })
}

/** the answer the browser brings to this person's own machine; five minutes for it */
pub fn hear(l: &TcpListener, state: &str) -> Result<String, String> {
    let _ = l.set_nonblocking(true);
    let t = Instant::now();
    while t.elapsed() < Duration::from_secs(300) {
        let Ok((mut s, _)) = l.accept() else { std::thread::sleep(Duration::from_millis(100)); continue };
        let _ = (s.set_nonblocking(false), s.set_read_timeout(Some(Duration::from_secs(3))));
        let mut b = vec![]; let mut part = [0; 2048];
        while !b.windows(4).any(|w| w == b"\r\n\r\n") && b.len() < 16 << 10 { match s.read(&mut part) { Ok(n) if n > 0 => b.extend(&part[..n]), _ => break } }
        let t = String::from_utf8_lossy(&b).into_owned();
        let q = t.strip_prefix("GET /?").and_then(|t| t.split(' ').next()).unwrap_or("").to_string();
        // (anything that does not know what was asked is not the answer to it)
        let ours = param(&q, "state").as_deref() == Some(state);
        let say = if !ours { "This is not the page you are looking for." } else if param(&q, "code").is_some() { "You are signed in. Go back to Clay: you can close this page." } else { "Google did not sign you in. Go back to Clay to try again." };
        let page = page(say);
        let _ = write!(s, "HTTP/1.1 {} .\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{page}", if ours { 200 } else { 404 }, page.len());
        if ours { return param(&q, "code").ok_or_else(|| "Google did not sign you in".into()); }
    }
    Err("nobody signed in".into())
}
pub fn page(say: &str) -> String { format!("<!doctype html><meta charset=utf-8><title>Clay</title><body style=\"font:16px system-ui;margin:20vh auto;max-width:28em;text-align:center\"><p>{}", say.replace('&', "&amp;").replace('<', "&lt;")) }
/** in the person's own browser: Google signs nobody in inside an app's window */
pub fn open(url: &str) {
    if testing() { return; }
    let (what, first): (&str, &[&str]) = if cfg!(target_os = "macos") { ("open", &[]) } else if cfg!(windows) { ("rundll32", &["url.dll,FileProtocolHandler"]) } else { ("xdg-open", &[]) };
    let _ = std::process::Command::new(what).args(first).arg(url).spawn().map(|mut c| std::thread::spawn(move || c.wait()));
}
pub fn text(c: &Client) -> String { format!("{{ \"id\": {}, \"secret\": {} }}\n", quote(&c.id), quote(&c.secret)) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn who_it_is() {
        for t in ["", "a", "ab", "abc", "~~~???"] { assert_eq!(from64(&url64(t.as_bytes())).unwrap(), t.as_bytes()); }
        let say = |t: &str| read(&format!("x.{}.y", url64(t.as_bytes())), "me", "n1", 100);
        let ok = r#"{"iss":"https://accounts.google.com","aud":"me","exp":200,"nonce":"n1","sub":"7","email":"Ama@Works.example","email_verified":true,"hd":"works.example","name":"Ama"}"#;
        assert_eq!(say(ok).unwrap(), Who { sub: "7".into(), mail: "ama@works.example".into(), company: Some("works.example".into()), name: "Ama".into() });
        assert!(say(&ok.replace("\"works.example\"", "null").replace("Ama@Works.example", "ama@gmail.com")).is_ok());
        for (a, b) in [("\"me\"", "\"other\""), ("200", "99"), ("\"n1\"", "\"n2\""), ("true", "false"), ("https://accounts.google.com", "https://accounts.google.com.example"), ("\"7\"", "\"\""), (",\"hd\":\"works.example\"", "")] { assert!(say(&ok.replace(a, b)).is_err(), "{a}"); }
    }
}
