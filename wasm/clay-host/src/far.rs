//! Other machines (docs/research/studio D3, step 7). Two sides of one thing:
//!  - this machine reached from others: only once its owner says so, only encrypted (TLS), and only by who was invited. The owner's own
//!    key opens nothing from there. Without a certificate of a company's own, the machine makes one, and an invitation carries its sum.
//!  - a project on another machine opened here: this program asks that machine for it, and goes on only if its certificate is the one the
//!    invitation named. The page keeps talking to this machine alone, as a browser wants of a page with shared memory.
use crate::files::whole;
use crate::http::{Req, Res, ALWAYS};
use crate::json::{self, quote, J};
use crate::routes::{is_id, Host};
use crate::sha256;
use crate::wire::Wire;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{pem::PemObject, CertificateDer, PrivateKeyDer, ServerName, UnixTime};
use rustls::{crypto::ring, ClientConfig, ClientConnection, DigitallySignedStruct, ServerConfig, ServerConnection, SignatureScheme, StreamOwned};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, Shutdown, SocketAddr, TcpListener, TcpStream, ToSocketAddrs, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::{atomic::{AtomicBool, AtomicUsize, Ordering}, Arc, Mutex, MutexGuard, OnceLock, Weak};
use std::time::{Duration, Instant};

pub const PORT: u16 = 5281;
const MOST: usize = 256;

/** (ring: it builds with nothing but Rust and a C compiler, on every system. What it lacks is the newest key exchange, against machines that do not exist yet) */
#[allow(deprecated)]
fn ring_() -> rustls::crypto::CryptoProvider { ring::default_provider() }

/** a company's own certificate, for the name it was given */
pub struct Own { pub name: String, pub cert: PathBuf, pub key: PathBuf }
struct On { at: SocketAddr, sum: String, end: Arc<AtomicBool>, lines: Arc<Mutex<Vec<Weak<TcpStream>>>> }
#[derive(Clone)]
struct Joined { id: String, name: String, addr: String, project: String, key: String, sum: String }
pub struct Far {
    /** this person's own folder on this machine: its certificate, and the ways in to other people's projects */
    home: PathBuf,
    listen: String,
    own: Option<Own>,
    on: Mutex<Option<On>>,
    joined: Mutex<Option<Vec<Joined>>>,
    idle: Mutex<Vec<(String, Instant, Line)>>,
    pub host: OnceLock<Weak<Host>>,
}
type Line = BufReader<StreamOwned<ClientConnection, TcpStream>>;
type Said = Result<Res, (u16, String)>;
fn no<T>(code: u16, why: impl Into<String>) -> Result<T, (u16, String)> { Err((code, why.into())) }
fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> { m.lock().unwrap_or_else(|e| e.into_inner()) }

/** a file of this person's alone: nobody else on the machine may read it, not even while it is written */
fn secret(p: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(d) = p.parent() { std::fs::create_dir_all(d)?; #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; std::fs::set_permissions(d, std::fs::Permissions::from_mode(0o700))?; } }
    whole(p, bytes)?;
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; std::fs::set_permissions(p, std::fs::Permissions::from_mode(0o600))?; }
    Ok(())
}
/** the address the others on this network have for this machine. (Nothing is sent: the system is asked which way it would go) */
fn here() -> IpAddr { UdpSocket::bind("0.0.0.0:0").and_then(|s| { s.connect("192.0.2.1:9")?; s.local_addr() }).map_or(IpAddr::V4(Ipv4Addr::LOCALHOST), |a| a.ip()) }

/** only the machine whose certificate the invitation named; its name and who signed it say nothing here */
#[derive(Debug)]
struct Pinned(String, Arc<rustls::crypto::CryptoProvider>);
impl ServerCertVerifier for Pinned {
    fn verify_server_cert(&self, cert: &CertificateDer<'_>, _: &[CertificateDer<'_>], _: &ServerName<'_>, _: &[u8], _: UnixTime) -> Result<ServerCertVerified, rustls::Error> {
        if sha256::hex(cert) == self.0 { Ok(ServerCertVerified::assertion()) } else { Err(rustls::Error::InvalidCertificate(rustls::CertificateError::ApplicationVerificationFailure)) }
    }
    fn verify_tls12_signature(&self, m: &[u8], c: &CertificateDer<'_>, s: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, rustls::Error> { rustls::crypto::verify_tls12_signature(m, c, s, &self.1.signature_verification_algorithms) }
    fn verify_tls13_signature(&self, m: &[u8], c: &CertificateDer<'_>, s: &DigitallySignedStruct) -> Result<HandshakeSignatureValid, rustls::Error> { rustls::crypto::verify_tls13_signature(m, c, s, &self.1.signature_verification_algorithms) }
    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> { self.1.signature_verification_algorithms.supported_schemes() }
}

/** clay://<address>/<project>#<their key>.<the certificate's sum> */
fn read_invite(t: &str) -> Option<(String, String, String, String)> {
    let (at, secret) = t.trim().strip_prefix("clay://")?.split_once('#')?;
    let (addr, project) = at.trim_end_matches('/').rsplit_once('/')?;
    let (key, sum) = secret.split_once('.')?;
    let hex = |s: &str, n: usize| s.len() == n && s.bytes().all(|c| c.is_ascii_hexdigit());
    let port = addr.rsplit_once(':')?.1.parse::<u16>().ok()?;
    (is_id(project) && hex(key, 32) && hex(sum, 64) && port > 0 && addr.len() < 200 && !addr.contains(['/', '@', ' '])).then(|| (addr.into(), project.into(), format!("{project}~{key}"), sum.into()))
}

impl Far {
    pub fn new(home: PathBuf, listen: String, own: Option<Own>) -> Far { Far { home, listen, own, on: Mutex::default(), joined: Mutex::default(), idle: Mutex::default(), host: OnceLock::new() } }

    // ---- this machine, reached from others
    /** the certificate of this machine: made the first time, the same ever after, since invitations name it */
    fn cert(&self) -> Result<(Vec<CertificateDer<'static>>, PrivateKeyDer<'static>), String> {
        if let Some(o) = &self.own {
            let c = CertificateDer::pem_file_iter(&o.cert).and_then(|l| l.collect::<Result<Vec<_>, _>>()).map_err(|e| format!("{}: {e}", o.cert.display()))?;
            if c.is_empty() { return Err(format!("{} has no certificate in it", o.cert.display())); }
            return Ok((c, PrivateKeyDer::from_pem_file(&o.key).map_err(|e| format!("{}: {e}", o.key.display()))?));
        }
        let (c, k) = (self.home.join("machine.cert"), self.home.join("machine.key"));
        if let (Ok(c), Ok(k)) = (std::fs::read(&c), std::fs::read(&k)) { return Ok((vec![c.into()], PrivateKeyDer::try_from(k).map_err(|e| e.to_string())?)); }
        let made = rcgen::generate_simple_self_signed(vec!["clay".to_string()]).map_err(|e| e.to_string())?;
        let (cert, key) = (made.cert.der().to_vec(), made.signing_key.serialize_der());
        secret(&k, &key).and_then(|_| secret(&c, &cert)).map_err(|e| format!("{}: {e}", self.home.display()))?;
        Ok((vec![cert.into()], PrivateKeyDer::try_from(key).map_err(|e| e.to_string())?))
    }
    pub fn start(&self) -> Result<(), String> {
        let mut on = lock(&self.on);
        if on.is_some() { return Ok(()); }
        let host = self.host.get().and_then(Weak::upgrade).ok_or("not ready yet")?;
        let (cert, key) = self.cert()?;
        let sum = sha256::hex(&cert[0]);
        let tls = Arc::new(ServerConfig::builder_with_provider(Arc::new(ring_())).with_safe_default_protocol_versions().and_then(|b| b.with_no_client_auth().with_single_cert(cert, key)).map_err(|e| e.to_string())?);
        let l = TcpListener::bind(&*self.listen).map_err(|e| format!("{} cannot be used ({e})", self.listen))?;
        let at = l.local_addr().map_err(|e| e.to_string())?;
        let (end, lines) = (Arc::new(AtomicBool::new(false)), Arc::new(Mutex::new(Vec::<Weak<TcpStream>>::new())));
        *on = Some(On { at, sum, end: end.clone(), lines: lines.clone() });
        let open = Arc::new(AtomicUsize::new(0));
        std::thread::spawn(move || for s in l.incoming() {
            if end.load(Ordering::Relaxed) { break; }
            let Ok(s) = s else { continue };
            // (counted apart from this machine's own pages: however many knock, the owner's go on)
            if open.fetch_add(1, Ordering::Relaxed) >= MOST { open.fetch_sub(1, Ordering::Relaxed); continue; }
            let (host, open, tls, lines) = (host.clone(), open.clone(), tls.clone(), lines.clone());
            std::thread::spawn(move || {
                struct Out(Arc<AtomicUsize>);
                impl Drop for Out { fn drop(&mut self) { self.0.fetch_sub(1, Ordering::Relaxed); } }
                let _out = Out(open);
                let Ok(cut) = s.try_clone().map(Arc::new) else { return };
                { let mut l = lock(&lines); l.retain(|w| w.strong_count() > 0); l.push(Arc::downgrade(&cut)); }
                let _ = greet(s, tls).and_then(|w| crate::http::serve(w, &|r| host.admit(r), &|r, out| host.answer(r, out)));
            });
        });
        Ok(())
    }
    pub fn stop(&self) {
        let Some(o) = lock(&self.on).take() else { return };
        o.end.store(true, Ordering::Relaxed);
        for l in lock(&o.lines).iter().filter_map(Weak::upgrade) { let _ = l.shutdown(Shutdown::Both); }
        // (the one that waits for the next to knock is knocked for)
        let ip = if o.at.ip().is_unspecified() { IpAddr::V4(Ipv4Addr::LOCALHOST) } else { o.at.ip() };
        let _ = TcpStream::connect_timeout(&SocketAddr::new(ip, o.at.port()), Duration::from_secs(1));
    }
    /** where the others find this machine */
    fn address(&self, o: &On) -> String {
        match &self.own { Some(w) if o.at.port() == 443 => w.name.clone(), Some(w) => format!("{}:{}", w.name, o.at.port()),
            None => SocketAddr::new(if o.at.ip().is_unspecified() { here() } else { o.at.ip() }, o.at.port()).to_string() }
    }
    pub fn own_name(&self) -> Option<&str> { self.own.as_ref().map(|o| &*o.name) }
    /** a way in that works from another machine; None: this machine is not reached from others */
    pub fn invite(&self, project: &str, key: &str) -> Option<String> {
        let on = lock(&self.on);
        let o = on.as_ref()?;
        let at = self.address(o);
        Some(if self.own.is_some() { format!("https://{at}/project.html?p={project}&key={key}") } else { format!("clay://{at}/{project}#{}.{}", key.split_once('~')?.1, o.sum) })
    }
    /** the owner's switch: GET, POST { "on": true } */
    pub fn share(&self, r: &Req) -> Said {
        if r.method == "POST" {
            match std::str::from_utf8(&r.body).ok().and_then(|t| json::parse(t).ok()).as_ref().and_then(|j| j.get("on")) {
                Some(J::Bool(true)) => self.start().map_err(|e| (409, e))?,
                Some(J::Bool(false)) => self.stop(),
                _ => return no(400, "on: true or false"),
            }
        } else if !r.reads() { return no(405, ""); }
        let on = lock(&self.on);
        Ok(Res::json(200, format!("{{\"on\":{},\"at\":{}}}", on.is_some(), quote(&on.as_ref().map_or(String::new(), |o| self.address(o))))).with("Cache-Control", "no-store"))
    }

    // ---- other people's projects, opened here
    fn all(&self) -> MutexGuard<'_, Option<Vec<Joined>>> {
        let mut g = lock(&self.joined);
        if g.is_none() {
            let read = || json::parse(&std::fs::read_to_string(self.home.join("joined.json")).ok()?).ok();
            *g = Some(read().as_ref().and_then(J::list).unwrap_or(&[]).iter().filter_map(|j| { let f = |k: &str| j.get(k).and_then(J::str).map(String::from); Some(Joined { id: f("id").filter(|i| is_id(i))?, name: f("name")?, addr: f("addr")?, project: f("project").filter(|i| is_id(i))?, key: f("key")?, sum: f("sum")? }) }).collect());
        }
        g
    }
    fn keep(&self, l: &[Joined]) -> Result<(), (u16, String)> {
        let t: Vec<String> = l.iter().map(|j| format!("  {{ \"id\": {}, \"name\": {}, \"addr\": {}, \"project\": {}, \"key\": {}, \"sum\": {} }}", quote(&j.id), quote(&j.name), quote(&j.addr), quote(&j.project), quote(&j.key), quote(&j.sum))).collect();
        secret(&self.home.join("joined.json"), format!("[\n{}\n]\n", t.join(",\n")).as_bytes()).map_err(|e| (500, e.to_string()))
    }
    /** for the list of projects: the id here, its name, and where it is */
    pub fn list(&self) -> Vec<(String, String, String)> { self.all().iter().flatten().map(|j| (j.id.clone(), j.name.clone(), j.addr.clone())).collect() }
    /** POST { "invite": "clay://…" }, DELETE ?id= */
    pub fn join(&self, r: &Req) -> Said {
        if r.method == "DELETE" {
            let id = r.q("id").unwrap_or_default();
            let mut g = self.all();
            let l = g.get_or_insert_default();
            l.retain(|j| j.id != id);
            self.keep(l)?;
            return Ok(Res::json(200, "{}"));
        }
        if r.method != "POST" { return no(405, ""); }
        let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
        let Some((addr, project, key, sum)) = j.get("invite").and_then(J::str).and_then(read_invite) else { return no(400, "That is not an invitation: it begins with clay://") };
        let short = project[..project.len().min(50)].trim_end_matches('-');
        let mut j = Joined { id: format!("{short}-{}", &sha256::hex(format!("{sum}/{project}").as_bytes())[..8]), name: String::new(), addr, project, key, sum };
        let get = |path: &str| -> Result<J, (u16, String)> {
            let (code, _, mut l, len) = self.ask(&j, "GET", path, &[], &[])?;
            let mut b = vec![];
            (&mut l).take(len.unwrap_or(1 << 20).min(1 << 20)).read_to_end(&mut b).map_err(|e| (502, e.to_string()))?;
            if code == 403 { return no(403, "This invitation is no longer good: ask for a new one"); }
            if code != 200 { return no(502, format!("{} answered {code}", j.addr)); }
            std::str::from_utf8(&b).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (502, e))
        };
        let theirs = get("/__clay")?;
        let v = theirs.get("version").and_then(J::str).unwrap_or("?");
        if v != env!("CARGO_PKG_VERSION") { return no(409, format!("They run Clay {v} and this is {}: both must be the same", env!("CARGO_PKG_VERSION"))); }
        let name = get(&format!("/__projects/{}/clay.project.json", j.project))?.get("name").and_then(J::str).unwrap_or(&j.project).chars().take(60).collect();
        j.name = name;
        let id = j.id.clone();
        let mut g = self.all();
        let l = g.get_or_insert_default();
        l.retain(|x| x.id != id);
        l.push(j);
        self.keep(l)?;
        Ok(Res::json(200, format!("{{\"id\":{}}}", quote(&id))))
    }

    /** a request sent there and the head of its answer: its code, its lines, the rest to read, and how long that is */
    #[allow(clippy::type_complexity)]
    fn ask(&self, j: &Joined, method: &str, target: &str, heads: &[(&str, &str)], body: &[u8]) -> Result<(u16, Vec<(String, String)>, Line, Option<u64>), (u16, String)> {
        let mut t = format!("{method} {target} HTTP/1.1\r\nHost: {}\r\nx-clay-key: {}\r\nContent-Length: {}\r\n", j.addr, j.key, body.len());
        for (k, v) in heads { t.push_str(&format!("{k}: {}\r\n", v.replace(['\r', '\n'], ""))); }
        t.push_str("\r\n");
        let go = |l: &mut Line| -> io::Result<(u16, Vec<(String, String)>)> {
            let s = l.get_mut();
            s.write_all(t.as_bytes())?; s.write_all(body)?; s.flush()?;
            let mut line = || -> io::Result<String> { let mut b = String::new(); let n = l.by_ref().take(16 << 10).read_line(&mut b)?; if n == 0 || !b.ends_with('\n') { return Err(io::ErrorKind::UnexpectedEof.into()); } Ok(b.trim_end().into()) };
            let code = line()?.strip_prefix("HTTP/1.1 ").and_then(|c| c.get(..3)?.parse().ok()).ok_or(io::ErrorKind::InvalidData)?;
            let mut h = vec![];
            loop { let x = line()?; if x.is_empty() { break; } if h.len() > 60 { return Err(io::ErrorKind::InvalidData.into()); } if let Some((k, v)) = x.split_once(':') { h.push((k.to_ascii_lowercase(), v.trim().to_string())); } }
            Ok((code, h))
        };
        // a line still open from the request before; it may have been shut there meanwhile, and then a new one is made. (Asking twice does
        // no harm: an edit says what a thing is, not how far to move it)
        let old = { let mut i = lock(&self.idle); i.retain(|l| l.1.elapsed() < Duration::from_secs(30)); i.iter().position(|l| l.0 == j.id && l.2.buffer().is_empty()).map(|k| i.swap_remove(k).2) };
        let mut done = old.and_then(|mut l| go(&mut l).ok().map(|a| (a, l)));
        if done.is_none() {
            let mut l = self.line(j)?;
            done = Some((go(&mut l).map_err(|e| self.why(j, e))?, l));
        }
        let ((code, heads), l) = done.ok_or((502, String::new()))?;
        let len = heads.iter().find(|h| h.0 == "content-length").and_then(|h| h.1.parse().ok()).or(if matches!(code, 204 | 304) { Some(0) } else { None });
        Ok((code, heads, l, if method == "HEAD" { Some(0) } else { len }))
    }
    fn why(&self, j: &Joined, e: io::Error) -> (u16, String) {
        let pin = e.get_ref().and_then(|e| e.downcast_ref::<rustls::Error>()).is_some_and(|e| matches!(e, rustls::Error::InvalidCertificate(_)));
        (502, if pin { format!("The machine at {} is not the one that invited you: nothing was sent to it", j.addr) } else { format!("Nobody answers at {}: is Clay open there, and reached from other machines? ({e})", j.addr) })
    }
    fn line(&self, j: &Joined) -> Result<Line, (u16, String)> {
        let make = || -> io::Result<Line> {
            let p = Arc::new(ring_());
            let c = ClientConfig::builder_with_provider(p.clone()).with_protocol_versions(&[&rustls::version::TLS13]).map_err(io::Error::other)?
                .dangerous().with_custom_certificate_verifier(Arc::new(Pinned(j.sum.clone(), p))).with_no_client_auth();
            let mut last = io::Error::from(io::ErrorKind::NotFound);
            for a in j.addr.to_socket_addrs()? {
                match TcpStream::connect_timeout(&a, Duration::from_secs(5)) {
                    Ok(mut s) => {
                        s.set_nodelay(true)?; s.set_read_timeout(Some(Duration::from_secs(30)))?; s.set_write_timeout(Some(Duration::from_secs(30)))?;
                        let mut conn = ClientConnection::new(Arc::new(c), ServerName::try_from("clay").map_err(io::Error::other)?).map_err(io::Error::other)?;
                        // (whose machine it is, before a word of the key is said)
                        while conn.is_handshaking() { conn.complete_io(&mut s)?; }
                        return Ok(BufReader::with_capacity(64 << 10, StreamOwned::new(conn, s)));
                    }
                    Err(e) => last = e,
                }
            }
            Err(last)
        };
        make().map_err(|e| self.why(j, e))
    }
    /** a request for a project that is on another machine: asked there, and its answer passed on as it comes. None: it is not one */
    pub fn pass(&self, r: &Req, out: &mut Wire) -> Option<Result<(), (u16, String)>> {
        let mut p = r.raw.splitn(4, '/').skip(1);
        let (first, id, rest) = (p.next()?, p.next(), p.next());
        let id = match first { "__projects" | "__live" => id?.to_string(), "__watch" => r.q("p")?, _ => return None };
        let j = self.all().iter().flatten().find(|j| j.id == id).cloned()?;
        let to = if first == "__watch" { format!("/__watch?p={}", j.project) } else { format!("/{first}/{}{}{}", j.project, rest.map_or(String::new(), |r| format!("/{r}")), if r.query.is_empty() { String::new() } else { format!("?{}", r.query) }) };
        let heads: Vec<(&str, &str)> = ["content-type", "x-onto", "range", "if-none-match", "if-range"].iter().filter_map(|k| Some((*k, r.head(k)?))).collect();
        Some(self.ask(&j, &r.method, &to, &heads, &r.body).map(|(code, heads, mut l, len)| {
            let mut h = format!("HTTP/1.1 {code} .\r\n{ALWAYS}Connection: close\r\n");
            for (k, v) in &heads { if ["content-type", "content-length", "content-range", "accept-ranges", "etag", "cache-control", "last-modified"].contains(&&**k) { h.push_str(&format!("{k}: {v}\r\n")); } }
            h.push_str("\r\n");
            let mut send = || -> io::Result<bool> {
                out.write_all(h.as_bytes())?;
                if first == "__watch" {
                    // (the files' addresses there are not the ones here)
                    let (a, b) = (format!("\"/__projects/{}/", j.project), format!("\"/__projects/{}/", j.id));
                    loop { let mut t = String::new(); if l.read_line(&mut t)? == 0 { return Ok(false); } out.write_all(t.replace(&a, &b).as_bytes())?; }
                }
                let (mut left, mut buf) = (len.unwrap_or(u64::MAX), vec![0u8; 64 << 10]);
                while left > 0 {
                    let n = l.read(&mut buf[..(left.min(64 << 10)) as usize])?;
                    if n == 0 { return Ok(false); }
                    out.write_all(&buf[..n])?;
                    left -= n as u64;
                }
                Ok(!heads.iter().any(|h| h.0 == "connection" && h.1.eq_ignore_ascii_case("close")))
            };
            // (cut short on either side: this end is shut, and the page sees it)
            if let Ok(true) = send() { let mut i = lock(&self.idle); if i.len() < 8 { i.push((j.id.clone(), Instant::now(), l)); } }
        }))
    }
}
/** the greeting: ten seconds for it, so that what only knocks does not hold a place */
fn greet(mut s: TcpStream, tls: Arc<ServerConfig>) -> io::Result<Wire> {
    s.set_read_timeout(Some(Duration::from_secs(10)))?;
    s.set_write_timeout(Some(Duration::from_secs(10)))?;
    let (mut c, t) = (ServerConnection::new(tls).map_err(io::Error::other)?, Instant::now());
    while c.is_handshaking() { if t.elapsed() > Duration::from_secs(10) { return Err(io::ErrorKind::TimedOut.into()); } c.complete_io(&mut s)?; }
    Ok(Wire::tls(c, s))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn invitations() {
        let (k, s) = ("a1".repeat(16), "0f".repeat(32));
        assert_eq!(read_invite(&format!(" clay://10.0.0.4:5281/mine#{k}.{s}\n")).unwrap(), ("10.0.0.4:5281".into(), "mine".into(), format!("mine~{k}"), s.clone()));
        assert!(read_invite(&format!("clay://[fe80::1]:5281/mine#{k}.{s}")).is_some());
        for bad in ["https://10.0.0.4:5281/mine#K.S", "clay://10.0.0.4/mine#K.S", "clay://10.0.0.4:5281/../x#K.S", "clay://a@b:1/mine#K.S", "clay://10.0.0.4:5281/mine#K", "clay://10.0.0.4:5281/mine#KK.S"] { assert!(read_invite(&bad.replace('K', &k).replace('S', &s)).is_none(), "{bad}"); }
    }
}
