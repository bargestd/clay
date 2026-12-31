//! A project worked on by several at once: the rules are clay-live's; here are its people's keys, the news that goes out to each page
//! (server-sent events), what comes in, and the files. While a room is open it alone writes the project's world.
//!   GET  /__live/<project>/news?run=&after=   the whole, or what is new since; then as it happens
//!   POST /__live/<project>/do                 { "op": "edit" | "claim" | "release" | "hand" | "answer" | "at" | "name" | "invite" | "role" | "expel" | "drafts" | "drop" | "history" }
use crate::door::new_key;
use crate::google::Who;
use crate::files::whole;
use crate::http::{Req, Res};
use crate::json::{self, quote, J};
use crate::sha256;
use clay_doc::{change::{changes_of, changes_text, diff}, tree::parse_file};
use clay_live::{owner::Grid, *};
use std::collections::{BTreeMap, HashMap};
use std::io::Write;
use crate::wire::Wire;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

type Said = Result<Res, (u16, String)>;
fn no<T>(code: u16, why: impl Into<String>) -> Result<T, (u16, String)> { Err((code, why.into())) }
fn now() -> i64 { SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64) }
/** whoever works on the machine the project is on, with that machine's own key: an owner nobody can take out. The others of the team, other
 *  owners among them, are invited */
pub const OWNER: &str = "owner";

/** somebody invited: their key itself is kept nowhere, only its sum. Who comes in with Google (google.rs) has the address they were invited
 *  by (@company for all of one), who that is at Google once they came, and up to five keys, each with the time it ends. `out`: taken out,
 *  though their company may come in */
#[derive(Clone, Default)]
struct Guest { name: String, role: Role, sum: String, mail: String, sub: String, out: bool }
/** what stands for a whole company in the list of people: nobody themself */
const COMPANY: &str = "at-";
const MONTH: i64 = 30 * 24 * 3_600_000;
impl Guest {
    fn has(&self, sum: &str) -> bool { !self.out && self.sum.split(' ').any(|s| s.split_once('@').map_or(s == sum, |(s, end)| s == sum && end.parse::<i64>().is_ok_and(|e| e > now()))) }
}
struct Inside {
    room: Room,
    guests: BTreeMap<String, Guest>,
    /** where each is and what they have picked, as their page says it; and how many times it was said */
    at: BTreeMap<String, (u64, String)>,
    moves: u64,
    pages: HashMap<String, usize>,
    /** the world as it was last written or read, and since when there is something to write */
    file: String,
    due: Option<Instant>,
}
pub struct Live { dir: PathBuf, run: String, in_: Mutex<Inside>, news: Condvar }
#[derive(Default)]
pub struct Lives(Mutex<HashMap<PathBuf, Arc<Live>>>);

fn role_of(s: &str) -> Option<Role> { Some(match s { "viewer" => Role::Viewer, "builder" => Role::Builder, "admin" => Role::Admin, "owner" => Role::Owner, _ => return None }) }
fn role(r: Role) -> &'static str { match r { Role::Viewer => "viewer", Role::Builder => "builder", Role::Admin => "admin", Role::Owner => "owner" } }
fn read_guests(dir: &Path) -> BTreeMap<String, Guest> {
    let Some(J::Obj(o)) = std::fs::read_to_string(dir.join("people.json")).ok().and_then(|t| json::parse(&t).ok()) else { return BTreeMap::new() };
    o.into_iter().filter_map(|(id, g)| { let f = |k: &str| g.get(k).and_then(J::str); Some((id, Guest { name: f("name")?.into(), role: role_of(f("role")?)?, sum: f("sum")?.into(), mail: f("mail").unwrap_or("").into(), sub: f("google").unwrap_or("").into(), out: g.get("out") == Some(&J::Bool(true)) })) }).collect()
}
/** a guest's key has the project's name in it: "<project>~<32 letters and figures>" */
pub fn project_of(key: &str) -> Option<&str> { key.split_once('~').filter(|k| k.1.len() == 32).map(|k| k.0) }

impl Lives {
    fn all(&self) -> MutexGuard<'_, HashMap<PathBuf, Arc<Live>>> { self.0.lock().unwrap_or_else(|e| e.into_inner()) }
    pub fn open(&self, dir: &Path) -> bool { self.all().contains_key(dir) }
    /** whose key this is */
    pub fn guest(&self, dir: &Path, key: &str) -> Option<(String, Role)> {
        let sum = sha256::hex(key.as_bytes());
        let find = |g: &BTreeMap<String, Guest>| g.iter().find(|g| g.1.has(&sum)).map(|g| (g.0.clone(), g.1.role));
        let l = self.all().get(dir).cloned();
        match l { Some(l) => find(&l.lock().guests), None => find(&read_guests(dir)) }
    }
    pub fn room(&self, dir: &Path) -> Result<Arc<Live>, (u16, String)> {
        let mut all = self.all();
        if let Some(l) = all.get(dir) { return Ok(l.clone()); }
        let l = Arc::new(Live::new(dir)?);
        all.insert(dir.into(), l.clone());
        let me = l.clone();
        std::thread::spawn(move || me.keep());
        Ok(l)
    }
    /** somebody Google knows: their own key, if they or their company were invited */
    pub fn sign_in(&self, dir: &Path, project: &str, who: &Who) -> Result<String, (u16, String)> { self.room(dir)?.sign_in(project, who) }
    pub fn flush(&self) { for l in self.all().values() { l.write(&mut l.lock()); } }
}

impl Live {
    fn lock(&self) -> MutexGuard<'_, Inside> { self.in_.lock().unwrap_or_else(|e| e.into_inner()) }
    fn new(dir: &Path) -> Result<Live, (u16, String)> {
        let read = |f: &str| std::fs::read_to_string(dir.join(f)).map_err(|e| (404, format!("{f}: {e}")));
        let (p, file) = (json::parse(&read("clay.project.json")?).map_err(|e| (500, e))?, read("world.json")?);
        let num = |j: &J| match j { J::Num(n) => n.parse::<f64>().ok(), _ => None };
        let grid = p.get("grid").and_then(J::list).map(|l| l.iter().filter_map(num).collect::<Vec<_>>()).unwrap_or_default();
        let (Some(size), &[nx, ny]) = (p.get("block").and_then(num).filter(|s| *s > 0.0), &grid[..]) else { return no(500, "clay.project.json does not say its blocks") };
        let mut room = Room::new(Grid::round_middle(size, nx as i32, ny as i32), &plain(&file)?);
        let guests = read_guests(dir);
        for (id, g) in guests.iter().filter(|g| !g.1.out) { room.people.insert(id.clone(), Person { name: g.name.clone(), role: g.role, here: false, seen: now() }); }
        // (they were here when this stopped: half an hour from now, and not from then)
        room.people.insert(OWNER.into(), Person { name: "Owner".into(), role: Role::Owner, here: false, seen: now() });
        if let Some(j) = std::fs::read_to_string(dir.join("live.json")).ok().and_then(|t| json::parse(&t).ok()) { restore(&mut room, &j); }
        Ok(Live { dir: dir.into(), run: new_key(), news: Condvar::new(), in_: Mutex::new(Inside { room, guests, at: BTreeMap::new(), moves: 0, pages: HashMap::new(), file, due: None }) })
    }

    // ---- the files
    /** for as long as the program runs: what is new is written a moment after it is made */
    fn keep(&self) {
        let mut g = self.lock();
        loop {
            match g.due {
                Some(t) if t.elapsed() >= Duration::from_millis(400) => self.write(&mut g),
                due => g = self.news.wait_timeout(g, Duration::from_millis(if due.is_some() { 100 } else { 5000 })).unwrap_or_else(|e| e.into_inner()).0,
            }
        }
    }
    /** what makes the one text of a world the other */
    fn between(old: &str, new: &str) -> Vec<clay_doc::change::Change> {
        let Ok(p) = plain(new) else { return vec![] };
        let (mut l, old) = (vec![], plain(old).map(|f| parse_file(&f)).ok().map(Arc::new));
        diff(old.as_ref(), Some(&Arc::new(parse_file(&p))), &mut vec![], true, &mut l);
        l.retain(|c| !c.path.is_empty() && !matches!(&c.path[0], clay_doc::change::Step::Key(k) if &**k == "\"savedAt\""));
        l
    }
    /** the world as it was at that time, for everyone in it; as it is now is kept first */
    pub fn bring_back(&self, at: i64) -> Result<(), (u16, String)> {
        let mut g = self.lock();
        self.write(&mut g);
        if g.due.is_some() { return no(500, "the world could not be written: nothing was brought back"); }
        crate::backups::keep(&self.dir, true);
        let text = crate::backups::take(&self.dir, at).map_err(|e| (404, e.to_string()))?;
        let l = Self::between(&g.file, &text);
        if !l.is_empty() { g.room.from_file(l); g.due = Some(Instant::now()); self.write(&mut g); }
        self.news.notify_all();
        Ok(())
    }
    fn write(&self, g: &mut Inside) {
        if g.due.is_none() { return; }
        let at = self.dir.join("world.json");
        // (changed on the disk by something else since: its changes are taken in, and told to everyone)
        if let Ok(t) = std::fs::read_to_string(&at) { if t != g.file { let l = Self::between(&g.file, &t); if !l.is_empty() { g.room.from_file(l); } } }
        crate::backups::keep(&self.dir, false);
        let text = g.room.doc.go(&[], &now().to_string());
        let done = whole(&at, text.as_bytes()).and_then(|_| whole(&self.dir.join("live.json"), kept(&g.room).as_bytes()));
        match done {
            Ok(()) => { g.room.doc.went(); g.file = text; g.due = None; }
            Err(e) => { g.room.doc.stop(); eprintln!("{} could not be written: {e}", self.dir.display()); g.due = Some(Instant::now() + Duration::from_secs(5)); }
        }
        self.news.notify_all();
    }
    fn write_people(&self, g: &Inside) -> Result<(), (u16, String)> {
        let l: Vec<String> = g.guests.iter().map(|(id, p)| format!("  {}: {{ \"name\": {}, \"role\": \"{}\", \"sum\": \"{}\"{}{}{} }}", quote(id), quote(&p.name), role(p.role), p.sum,
            if p.mail.is_empty() { String::new() } else { format!(", \"mail\": {}", quote(&p.mail)) }, if p.sub.is_empty() { String::new() } else { format!(", \"google\": {}", quote(&p.sub)) }, if p.out { ", \"out\": true" } else { "" })).collect();
        whole(&self.dir.join("people.json"), format!("{{\n{}\n}}\n", l.join(",\n")).as_bytes()).map_err(|e| (500, e.to_string()))
    }

    /** by who they are at Google where they came before, else by the address they were invited by, else as one of their company */
    fn sign_in(&self, project: &str, w: &Who) -> Result<String, (u16, String)> {
        let mut g = self.lock();
        let g = &mut *g;
        let at = g.guests.iter().find(|x| x.1.sub == w.sub).or_else(|| g.guests.iter().find(|x| x.1.sub.is_empty() && x.1.mail == w.mail)).map(|x| x.0.clone());
        let id = match at {
            Some(id) => id,
            None => {
                let rule = w.company.as_ref().and_then(|c| g.guests.values().find(|x| x.mail.strip_prefix('@') == Some(c))).map(|x| x.role);
                let Some(role) = rule else { return no(403, format!("{} was not invited to this project", w.mail)) };
                if g.guests.len() >= 200 { return no(409, "two hundred people already"); }
                let id = new_key()[..12].to_string();
                g.guests.insert(id.clone(), Guest { name: w.name.clone(), role, mail: w.mail.clone(), ..Guest::default() });
                id
            }
        };
        let key = format!("{project}~{}", new_key());
        let Some(x) = g.guests.get_mut(&id).filter(|x| !x.out) else { return no(403, format!("{} was taken out of this project", w.mail)) };
        // (invited by their address alone: now they have a name)
        if x.name == x.mail { x.name = w.name.clone(); }
        x.sub = w.sub.clone();
        let mut l: Vec<&str> = x.sum.split(' ').filter(|s| !s.is_empty()).collect();
        let one = format!("{}@{}", sha256::hex(key.as_bytes()), now() + MONTH);
        l.push(&one);
        x.sum = l[l.len().saturating_sub(5)..].join(" ");
        let (name, role) = (x.name.clone(), x.role);
        self.write_people(g)?;
        let here = g.room.people.get(&id).is_some_and(|p| p.here);
        g.room.join(now(), &id, &name, role);
        if !here { g.room.leave(now(), &id); }
        g.due.get_or_insert_with(Instant::now);
        self.news.notify_all();
        Ok(key)
    }

    // ---- what goes out
    /** until the page goes away, or its person is sent away */
    pub fn tell(&self, r: &Req, who: &str, out: &mut Wire) {
        let head = format!("HTTP/1.1 200 OK\r\n{}Content-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 1000\n\n", crate::http::ALWAYS);
        if out.write_all(head.as_bytes()).is_err() { return; }
        let mut g = self.lock();
        let pages = g.pages.entry(who.into()).or_default();
        *pages += 1;
        if *pages == 1 { if let Some(p) = g.room.people.get(who).cloned() { g.room.join(now(), who, &p.name, p.role); self.news.notify_all(); } }
        let mut n = r.q("after").and_then(|n| n.parse::<u64>().ok()).filter(|n| r.q("run").as_deref() == Some(&self.run) && g.room.since(*n).is_some());
        let mut moves = 0;
        loop {
            // (sent away: the last word they get)
            if g.room.people.get(who).is_none() { let _ = out.write_all(b"event: out\ndata: {}\n\n"); break; }
            let mut say = String::new();
            // (new here, or too far behind to be told what was missed)
            match n.and_then(|n| g.room.since(n)) {
                Some(l) => for (n, t) in l { say.push_str(&format!("id: {n}\nevent: told\ndata: {}\n\n", told(*n, t))); },
                None => say.push_str(&format!("event: whole\ndata: {}\n\n", self.all(&g, who))),
            }
            n = Some(g.room.at());
            for (id, (m, t)) in &g.at { if *m > moves && id != who { say.push_str(&format!("event: at\ndata: {{\"who\":{},\"at\":{t}}}\n\n", quote(id))); } }
            moves = g.moves;
            drop(g);
            // (nothing for a while: a word, to hear whether the page is still there)
            if say.is_empty() { say.push_str(":\n\n"); }
            let gone = out.write_all(say.as_bytes()).is_err();
            g = self.lock();
            if gone { break; }
            let quiet = Instant::now();
            while g.room.at() == n.unwrap_or(0) && g.moves == moves && quiet.elapsed() < Duration::from_secs(5) { g = self.news.wait_timeout(g, Duration::from_secs(5)).unwrap_or_else(|e| e.into_inner()).0; }
        }
        let left = g.pages.get_mut(who).map_or(0, |p| { *p = p.saturating_sub(1); *p });
        if left == 0 { g.pages.remove(who); g.at.remove(who); g.room.leave(now(), who); self.news.notify_all(); }
    }
    fn all(&self, g: &Inside, who: &str) -> String {
        let r = &g.room;
        format!("{{\"run\":\"{}\",\"n\":{},\"me\":{},\"world\":{},\"people\":[{}],\"claims\":[{}],\"proposals\":[{}]}}", self.run, r.at(), quote(who), r.doc.held().string(),
            join(r.people.iter().map(|p| person(p.0, p.1))), join(r.claims.iter().filter(|c| c.1.holder.is_some()).map(|c| claim(c.0, c.1))), join(r.proposals.iter().map(proposal)))
    }

    // ---- what comes in
    pub fn act(&self, r: &Req, who: &str, project: &str, way_in: &dyn Fn(Option<&str>) -> Result<String, (u16, String)>) -> Said {
        let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
        let s = |k: &str| j.get(k).and_then(J::str);
        let need = |k: &str| s(k).ok_or((400, format!("no {k}")));
        let n = |j: Option<&J>| match j { Some(J::Num(n)) => n.parse::<u32>().ok(), _ => None };
        let (t, op) = (now(), need("op")?);
        let mut g = self.lock();
        let mine = g.room.people.get(who).map(|p| p.role).ok_or((403, "not one of this project's people".to_string()))?;
        let g = &mut *g;
        let ok = |t: String| Ok(Res::json(200, t));
        let answer: Result<String, No> = match op {
            "edit" => {
                let l = j.get("changes").and_then(J::list).filter(|l| right(l)).ok_or((400, "not changes".to_string()))?;
                let under: Vec<(String, u32)> = match j.get("under") { Some(J::Obj(o)) => o.iter().filter_map(|(k, v)| Some((k.clone(), n(Some(v))?))).collect(), _ => vec![] };
                let l = changes_of(&J::List(l.to_vec()).text());
                g.room.edit(t, who, n(j.get("step")).unwrap_or(0), s("label").unwrap_or(""), l, &under).map(|w| match w {
                    Went::In { n, claimed } => format!("{{\"n\":{n},\"claimed\":{}}}", numbers(&claimed)),
                    Went::Waits { id, on } => format!("{{\"waits\":{id},\"on\":[{}]}}", join(on.iter().map(|o| quote(o)))),
                    Went::Nothing => "{}".into(),
                })
            }
            "claim" => {
                let keys: Vec<String> = j.get("keys").and_then(J::list).unwrap_or(&[]).iter().filter_map(J::str).filter(|k| k.len() <= 200 && k.contains(':')).map(String::from).collect();
                if keys.is_empty() || keys.len() > 1000 { return no(400, "which? up to a thousand"); }
                g.room.claim(t, who, &keys).map(|l| format!("{{\"claimed\":{}}}", numbers(&l)))
            }
            "release" => g.room.release(t, who, need("key")?).map(|_| "{}".into()),
            "hand" if s("to").is_some_and(|t| t.starts_with(COMPANY)) => return no(400, "a whole company holds nothing"),
            "hand" => g.room.hand(t, who, need("key")?, need("to")?).map(|n| format!("{{\"number\":{n}}}")),
            "answer" => g.room.answer(t, who, n(j.get("id")).unwrap_or(0), j.get("yes") == Some(&J::Bool(true))).map(|_| "{}".into()),
            "at" => {
                let a = j.get("at").map(J::text).filter(|a| a.len() <= 2000).ok_or((400, "where?".to_string()))?;
                g.moves += 1;
                g.at.insert(who.into(), (g.moves, a));
                self.news.notify_all();
                return ok("{}".into());
            }
            "name" => {
                let name = name_of(need("name")?)?;
                if let Some(x) = g.guests.get_mut(who) { x.name = name.clone(); self.write_people(g)?; }
                g.room.join(t, who, &name, mine);
                Ok("{}".into())
            }
            "invite" => {
                if mine < Role::Admin { return no(403, "an admin or an owner invites"); }
                let (name, as_) = (name_of(need("name")?)?, role_of(need("role")?).ok_or((400, "viewer, builder, admin or owner".to_string()))?);
                if as_ >= Role::Admin && mine < Role::Owner { return no(403, "only an owner makes admins"); }
                if g.guests.len() >= 200 { return no(409, "two hundred people already"); }
                if let Some(mail) = s("mail") {
                    let mail = mail.trim().to_lowercase();
                    let company = mail.starts_with('@');
                    if mail.len() > 200 || !mail.split_once('@').is_some_and(|(a, b)| (company || !a.is_empty()) && b.contains('.') && !b.starts_with('.')) || !mail.bytes().all(|c| c.is_ascii_alphanumeric() || b"@.-_+'".contains(&c)) { return no(400, "that is not an address, or a company's @name"); }
                    if company && as_ >= Role::Admin { return no(400, "a whole company are viewers or builders: make somebody an admin by themself"); }
                    if company && matches!(&*mail, "@gmail.com" | "@googlemail.com") { return no(400, "that is everybody, not a company"); }
                    let address = way_in(None)?;
                    if g.guests.values().any(|x| x.mail == mail && !x.out) { return no(409, "they are invited already"); }
                    // (taken out before, and wanted again)
                    let id = g.guests.iter().find(|x| x.1.mail == mail).map_or_else(|| format!("{}{}", if company { COMPANY } else { "" }, &new_key()[..12]), |x| x.0.clone());
                    let sub = g.guests.get(&id).map_or(String::new(), |x| x.sub.clone());
                    g.guests.insert(id.clone(), Guest { name: name.clone(), role: as_, mail, sub, ..Guest::default() });
                    self.write_people(g)?;
                    g.room.join(t, &id, &name, as_);
                    g.room.leave(t, &id);
                    g.due.get_or_insert_with(Instant::now);
                    self.news.notify_all();
                    return ok(format!("{{\"id\":{},\"address\":{}}}", quote(&id), quote(&address)));
                }
                let (id, key) = (new_key()[..12].to_string(), format!("{project}~{}", new_key()));
                g.guests.insert(id.clone(), Guest { name: name.clone(), role: as_, sum: sha256::hex(key.as_bytes()), ..Guest::default() });
                self.write_people(g)?;
                g.room.join(t, &id, &name, as_);
                g.room.leave(t, &id);
                // (said once, here, and never again)
                Ok(format!("{{\"id\":{},\"address\":{}}}", quote(&id), quote(&way_in(Some(&key))?)))
            }
            "expel" => {
                let id = need("id")?;
                let theirs = g.guests.get(id).filter(|x| !x.out).ok_or((404, "nobody of that name".to_string()))?.role;
                if mine < Role::Admin || theirs >= mine && who != OWNER { return no(403, "not by you"); }
                // (one of a company that may come in would be back at once: it is kept that they may not)
                let covered = g.guests.values().any(|x| x.mail.starts_with('@'));
                match g.guests.get_mut(id) { Some(x) if covered && !x.sub.is_empty() => { x.out = true; x.sum.clear(); } _ => { g.guests.remove(id); } }
                self.write_people(g)?;
                g.room.expel(t, who, id);
                Ok("{}".into())
            }
            "role" => {
                let (id, as_) = (need("id")?, role_of(need("role")?).ok_or((400, "viewer, builder, admin or owner".to_string()))?);
                let x = g.guests.get_mut(id).filter(|x| !x.out).ok_or((404, "nobody of that name".to_string()))?;
                if mine < Role::Admin || x.role >= mine && who != OWNER || as_ >= Role::Admin && mine < Role::Owner { return no(403, "not by you"); }
                x.role = as_;
                let name = x.name.clone();
                self.write_people(g)?;
                let here = g.room.people.get(id).is_some_and(|p| p.here);
                g.room.join(t, id, &name, as_);
                if !here { g.room.leave(t, id); }
                Ok("{}".into())
            }
            "drafts" => return ok(format!("[{}]", join(g.room.drafts.iter().filter(|d| d.by == who).map(draft)))),
            "drop" => { let id = n(j.get("id")); g.room.drafts.retain(|d| d.by != who || Some(d.id) != id); Ok("{}".into()) }
            "history" => return ok(format!("[{}]", join(g.room.history.iter().rev().take(500).map(note)))),
            _ => return no(400, "no such thing to do"),
        };
        // (a refused edit is kept too)
        g.due.get_or_insert_with(Instant::now);
        self.news.notify_all();
        match answer { Ok(t) => ok(t), Err(e) => Ok(Res::json(409, why(&e))) }
    }
}
fn name_of(s: &str) -> Result<String, (u16, String)> { let s = s.trim(); if s.is_empty() || s.chars().count() > 40 { no(400, "a name of 1 to 40 letters") } else { Ok(s.into()) } }
/** the file as the document reads it: strict JSON written the one way, without when it was saved */
fn plain(t: &str) -> Result<String, (u16, String)> {
    let J::Obj(mut o) = json::parse(t).map_err(|e| (500, format!("world.json: {e}")))? else { return no(500, "world.json is not a world") };
    o.retain(|e| e.0 != "savedAt");
    Ok(J::Obj(o).text())
}
/** changes as a page may send them: one to three steps in, a thing of a list by a plain id */
fn right(l: &[J]) -> bool {
    let id = |j: &J| matches!(j, J::Str(_) | J::Num(_));
    l.len() <= 20_000 && l.iter().all(|c| c.get("path").and_then(J::list).is_some_and(|p| (1..=3).contains(&p.len()) && matches!(&p[0], J::Str(k) if k != "v" && k != "savedAt")
        && p.iter().all(|s| s.str().is_some() || s.get("by").is_some_and(|b| b.str().is_some()) && s.get("id").is_some_and(id))) && c.get("after").is_none_or(id)
        && c.get("bare").is_none_or(|b| matches!(b, J::Num(n) if n.parse::<u8>().is_ok_and(|n| n <= 3))))
}

// ---- as the page reads it
fn join(l: impl Iterator<Item = String>) -> String { l.collect::<Vec<_>>().join(",") }
fn opt(s: &Option<String>) -> String { s.as_ref().map_or("null".into(), |s| quote(s)) }
fn numbers(l: &[(String, u32)]) -> String { format!("{{{}}}", join(l.iter().map(|(k, n)| format!("{}:{n}", quote(k))))) }
fn person(id: &str, p: &Person) -> String { format!("{{\"id\":{},\"name\":{},\"role\":\"{}\",\"here\":{},\"seen\":{}}}", quote(id), quote(&p.name), role(p.role), p.here, p.seen) }
fn claim(k: &str, c: &Claim) -> String { format!("{{\"key\":{},\"holder\":{},\"number\":{},\"since\":{}}}", quote(k), opt(&c.holder), c.number, c.since) }
fn proposal(p: &Proposal) -> String { format!("{{\"id\":{},\"by\":{},\"step\":{},\"label\":{},\"at\":{},\"waits\":[{}],\"changes\":{}}}", p.id, quote(&p.by), p.step, quote(&p.label), p.at, join(p.waits.iter().map(|w| quote(w))), changes_text(&p.changes, true)) }
fn draft(d: &Draft) -> String { format!("{{\"id\":{},\"by\":{},\"label\":{},\"at\":{},\"why\":{},\"changes\":{}}}", d.id, quote(&d.by), quote(&d.label), d.at, why(&d.why), changes_text(&d.changes, true)) }
const DID: [(Did, &str); 8] = [(Did::Claimed, "claimed"), (Did::Released, "released"), (Did::Forced, "forced"), (Did::Handed, "handed"), (Did::Took, "took"), (Did::Accepted, "accepted"), (Did::SentBack, "sent back"), (Did::Expelled, "expelled")];
fn note(n: &Note) -> String { format!("{{\"at\":{},\"who\":{},\"did\":\"{}\",\"key\":{},\"other\":{}}}", n.at, quote(&n.who), DID.iter().find(|d| d.0 == n.did).map_or("", |d| d.1), quote(&n.key), opt(&n.other)) }
fn why(e: &No) -> String {
    let (w, key, by) = match e { No::Unknown => ("unknown", "", ""), No::MayNot => ("may not", "", ""), No::Held { key, by } => ("held", &**key, &**by), No::Late { key } => ("late", &**key, ""), No::NotHeld { key } => ("not held", &**key, ""), No::NotThere => ("not there", "", ""), No::SentBack { by } => ("sent back", "", &**by), No::Broken => ("broken", "", "") };
    format!("{{\"no\":\"{w}\",\"key\":{},\"by\":{}}}", quote(key), quote(by))
}
fn why_of(j: &J) -> No {
    let f = |k: &str| j.get(k).and_then(J::str).unwrap_or("").to_string();
    match &*f("no") { "held" => No::Held { key: f("key"), by: f("by") }, "late" => No::Late { key: f("key") }, "sent back" => No::SentBack { by: f("by") }, "broken" => No::Broken, _ => No::MayNot }
}
fn told(n: u64, t: &Told) -> String {
    match t {
        Told::Edit { by, step, label, changes } => format!("{{\"n\":{n},\"edit\":{{\"by\":{},\"step\":{step},\"label\":{},\"changes\":{}}}}}", quote(by), quote(label), changes_text(changes, true)),
        Told::Claim { key, claim: c } => format!("{{\"n\":{n},\"claim\":{}}}", claim(key, c)),
        Told::Person { id, person: p } => format!("{{\"n\":{n},\"person\":{}}}", person(id, p)),
        Told::Gone { id } => format!("{{\"n\":{n},\"gone\":{}}}", quote(id)),
        Told::Asked(p) => format!("{{\"n\":{n},\"proposal\":{}}}", proposal(p)),
        Told::Settled { id } => format!("{{\"n\":{n},\"settled\":{id}}}"),
    }
}

// ---- kept beside the world: who holds what, what waits, what was refused, and the history
fn kept(r: &Room) -> String {
    format!("{{\"claims\":[{}],\n\"proposals\":[{}],\n\"drafts\":[{}],\n\"history\":[{}]}}\n", join(r.claims.iter().map(|c| claim(c.0, c.1))), join(r.proposals.iter().map(proposal)), join(r.drafts.iter().map(draft)), join(r.history.iter().map(note)))
}
fn restore(r: &mut Room, j: &J) {
    let l = |k: &str| j.get(k).and_then(J::list).unwrap_or(&[]).to_vec();
    let s = |j: &J, k: &str| j.get(k).and_then(J::str).map(String::from);
    let n = |j: &J, k: &str| match j.get(k) { Some(J::Num(n)) => n.parse::<i64>().unwrap_or(0), _ => 0 };
    let ch = |j: &J| j.get("changes").filter(|c| c.list().is_some_and(right)).map(|c| changes_of(&c.text()));
    for c in l("claims") { if let Some(k) = s(&c, "key") { r.claims.insert(k, Claim { holder: s(&c, "holder"), number: n(&c, "number") as u32, since: n(&c, "since") }); } }
    for p in l("proposals") { if let (Some(by), Some(changes)) = (s(&p, "by"), ch(&p)) { r.proposals.push(Proposal { id: n(&p, "id") as u32, by, step: n(&p, "step") as u32, label: s(&p, "label").unwrap_or_default(), changes, waits: p.get("waits").and_then(J::list).unwrap_or(&[]).iter().filter_map(J::str).map(String::from).collect(), at: n(&p, "at") }); } }
    for d in l("drafts") { if let (Some(by), Some(changes)) = (s(&d, "by"), ch(&d)) { r.drafts.push(Draft { id: n(&d, "id") as u32, by, label: s(&d, "label").unwrap_or_default(), changes, why: d.get("why").map_or(No::MayNot, why_of), at: n(&d, "at") }); } }
    for h in l("history") { if let (Some(who), Some(key), Some(did)) = (s(&h, "who"), s(&h, "key"), s(&h, "did").and_then(|d| DID.iter().find(|x| x.1 == d))) { r.history.push_back(Note { at: n(&h, "at"), who, did: did.0, key, other: s(&h, "other") }); } }
    r.restored();
}
