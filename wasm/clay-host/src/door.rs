//! Who may ask. Only this machine can reach the program, but any page open in the browser is on this machine too: so the name it
//! was asked for by must be this machine's (a site whose name was pointed here is refused), a page of another site may change
//! nothing, and all but the plain files of the build needs the key made at each start (docs/research/studio D2).
use crate::http::{Req, Res};
use crate::sha256;
use std::hash::{BuildHasher, RandomState};

pub struct Door { pub key: String, pub port: u16 }

/** a new key: the system's own chance, through the hash that Rust seeds with it */
pub fn new_key() -> String {
    let mut s = String::new();
    for i in 0..4u8 { s.push_str(&std::thread::spawn(move || format!("{:016x}", RandomState::new().hash_one(i))).join().unwrap_or_default()); }
    sha256::hex(s.as_bytes())[..32].into()
}
fn same(a: &str, b: &str) -> bool { a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0, |n, (x, y)| n | (x ^ y)) == 0 }

impl Door {
    fn cookie(&self) -> String { format!("clay_{}", self.port) }
    /** the key a request came with, whatever it is */
    pub fn given<'a>(&self, r: &'a Req) -> Option<&'a str> {
        r.head("x-clay-key").or_else(|| r.head("cookie")?.split(';').filter_map(|p| p.trim().split_once('=')).find(|(k, _)| *k == self.cookie()).map(|p| p.1))
    }
    pub fn has_key(&self, r: &Req) -> bool {
        // (from another machine the owner's own key opens nothing: whoever comes from there was invited)
        !r.far && (r.head("x-clay-key").is_some_and(|k| same(k, &self.key))
            || r.head("cookie").is_some_and(|c| c.split(';').filter_map(|p| p.trim().split_once('=')).any(|(k, v)| k == self.cookie() && same(v, &self.key))))
    }
    /** the key as the browser keeps it */
    pub fn cookie_of(&self, key: &str, far: bool) -> String { format!("{}={key}; Path=/; HttpOnly; SameSite=Strict{}", self.cookie(), if far { "; Secure" } else { "" }) }
    /** refused before anything of it is read (None: come in) */
    pub fn refuse(&self, r: &Req, guest: bool, name: Option<&str>) -> Option<Res> {
        let host = r.head("host").unwrap_or("");
        let ours = [format!("127.0.0.1:{}", self.port), format!("localhost:{}", self.port)];
        let known = if r.far { name.is_none_or(|n| host.split(':').next() == Some(n)) } else { ours.iter().any(|o| o == host) };
        if !known { return Some(Res::new(421, "this is not that site")); }
        if !r.reads() {
            let from_here = r.head("origin").is_none_or(|o| o.strip_prefix(if r.far { "https://" } else { "http://" }) == Some(host)) && r.head("sec-fetch-site").is_none_or(|s| s == "same-origin" || s == "none");
            if !from_here { return Some(Res::new(403, "from another site")); }
        }
        // (the browser says so where another site's page asks for ours: nothing here is for that)
        if r.head("sec-fetch-site").is_some_and(|s| s == "cross-site") && r.head("sec-fetch-mode").is_some_and(|m| m != "navigate") { return Some(Res::new(403, "from another site")); }
        // (signing in is for who is not in yet)
        let sign = r.far && matches!(&*r.path, "/__google" | "/__google/back");
        // (from another machine nothing at all is shown to who was not invited, but the way in)
        if r.far && !guest && !sign && !(r.path.ends_with(".html") && r.reads() && r.q("key").is_some()) { return Some(Res::new(403, "you were not invited, or the invitation is no longer good")); }
        if r.path.starts_with("/__") && !guest && !sign && !self.has_key(r) { return Some(Res::new(403, "open the address that clay-host printed: it has the key")); }
        None
    }
    /** a page asked for with the key in its address: the key into a cookie, and the address without it */
    pub fn let_in(&self, r: &Req, guest: impl Fn(&str) -> bool) -> Option<Res> {
        let k = r.q("key")?;
        if (r.far || !same(&k, &self.key)) && !guest(&k) { return None; }
        let rest: Vec<&str> = r.query.split('&').filter(|p| !p.starts_with("key=") && !p.is_empty()).collect();
        let to = format!("/{}{}{}", r.raw.trim_start_matches('/'), if rest.is_empty() { "" } else { "?" }, rest.join("&"));
        Some(Res::new(302, "").with("Location", to).with("Cache-Control", "no-store").with("Set-Cookie", self.cookie_of(&k, r.far)))
    }
}
