//! One project with several people in it. The room puts their edits in one order, and checks each against who holds what. Nothing here
//! reads a clock or a socket: the time is given (ms), and what everyone is to be told comes out as lines (`since`).
pub mod owner;
use clay_doc::{change::*, Doc};
use owner::*;
use std::collections::{BTreeMap, BTreeSet, VecDeque};

#[derive(Clone, Copy, Debug, Default, PartialEq, PartialOrd)]
pub enum Role { #[default] Viewer, Builder, Admin, Owner }

#[derive(Clone, Debug)]
pub struct Person { pub name: String, pub role: Role, pub here: bool, /** when last heard of */ pub seen: i64 }
/** `number` goes up each time what is held changes hands: an edit made under an older one is late */
#[derive(Clone, Debug, Default)]
pub struct Claim { pub holder: Option<String>, pub number: u32, pub since: i64 }
/** an edit that was refused, kept for whoever made it */
#[derive(Clone, Debug)]
pub struct Draft { pub id: u32, pub by: String, pub label: String, pub changes: Vec<Change>, pub why: No, pub at: i64 }
/** a line going into blocks others hold: it waits for each of them */
#[derive(Clone, Debug)]
pub struct Proposal { pub id: u32, pub by: String, pub step: u32, pub label: String, pub changes: Vec<Change>, pub waits: BTreeSet<String>, pub at: i64 }
#[derive(Clone, Debug, PartialEq)]
pub struct Note { pub at: i64, pub who: String, pub did: Did, pub key: String, pub other: Option<String> }
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Did { Claimed, Released, Forced, Handed, Took, Accepted, SentBack, Expelled }
#[derive(Clone, Debug, PartialEq)]
pub enum No { Unknown, MayNot, /** held by this person */ Held { key: String, by: String }, /** changed hands since it was made */ Late { key: String }, NotHeld { key: String }, NotThere, SentBack { by: String }, /** it would leave the file something else than it is */ Broken }
#[derive(Clone, Debug, PartialEq)]
pub enum Went { /** in: its place in the order, and what it claimed on the way */ In { n: u64, claimed: Vec<(String, u32)> }, Waits { id: u32, on: Vec<String> }, Nothing }
/** what everyone is told, in order */
#[derive(Clone, Debug)]
pub enum Told {
    Edit { by: String, step: u32, label: String, changes: Vec<Change> },
    Claim { key: String, claim: Claim },
    Person { id: String, person: Person },
    /** sent away for good */
    Gone { id: String },
    Asked(Proposal),
    Settled { id: u32 },
}

/** someone gone this long may have what they hold taken (Kobina's call, 31 Dec 2026) */
pub const AWAY: i64 = 30 * 60 * 1000;
/** how many things told are kept for someone who comes back; further behind, they are given the whole project again */
const KEPT: usize = 4000;
/** how many refused edits are kept of one person's, and how much history there is */
const DRAFTS: usize = 200;
const HISTORY: usize = 5000;

pub struct Room {
    pub grid: Grid,
    pub doc: Doc,
    pub people: BTreeMap<String, Person>,
    pub claims: BTreeMap<String, Claim>,
    pub drafts: Vec<Draft>,
    pub proposals: Vec<Proposal>,
    pub history: VecDeque<Note>,
    told: VecDeque<(u64, Told)>,
    n: u64,
    ids: u32,
}

impl Room {
    pub fn new(grid: Grid, world: &str) -> Room {
        Room { grid, doc: Doc::open(world), people: BTreeMap::new(), claims: BTreeMap::new(), drafts: vec![], proposals: vec![], history: VecDeque::new(), told: VecDeque::new(), n: 0, ids: 0 }
    }
    pub fn at(&self) -> u64 { self.n }
    /** everything told after `n`; None: too long ago, start again from the whole */
    pub fn since(&self, n: u64) -> Option<impl Iterator<Item = &(u64, Told)>> {
        let first = self.n - self.told.len() as u64;
        (n >= first && n <= self.n).then(|| self.told.iter().filter(move |t| t.0 > n))
    }
    fn tell(&mut self, t: Told) -> u64 {
        self.n += 1;
        self.told.push_back((self.n, t));
        if self.told.len() > KEPT { self.told.pop_front(); }
        self.n
    }
    fn write(&mut self, at: i64, who: &str, did: Did, key: &str, other: Option<&str>) {
        self.history.push_back(Note { at, who: who.into(), did, key: key.into(), other: other.map(Into::into) });
        if self.history.len() > HISTORY { self.history.pop_front(); }
    }
    fn role(&self, who: &str) -> Result<Role, No> { self.people.get(who).map(|p| p.role).ok_or(No::Unknown) }
    fn may(&self, who: &str, least: Role) -> Result<(), No> { if self.role(who)? >= least { Ok(()) } else { Err(No::MayNot) } }

    // ---- people
    /** the role is the invitation's, never what the page says of itself */
    pub fn join(&mut self, at: i64, who: &str, name: &str, role: Role) {
        let p = Person { name: name.into(), role, here: true, seen: at };
        self.people.insert(who.into(), p.clone());
        self.tell(Told::Person { id: who.into(), person: p });
    }
    pub fn leave(&mut self, at: i64, who: &str) {
        let Some(p) = self.people.get_mut(who).filter(|p| p.here) else { return };
        p.here = false; p.seen = at;
        let person = p.clone();
        self.tell(Told::Person { id: who.into(), person });
    }
    /** sent away: what they hold is free, what of theirs waits is called back */
    pub fn expel(&mut self, at: i64, who: &str, id: &str) {
        if self.people.remove(id).is_none() { return; }
        self.write(at, who, Did::Expelled, "", Some(id));
        while let Some(i) = self.proposals.iter().position(|p| p.by == id) { let p = self.proposals.remove(i); self.tell(Told::Settled { id: p.id }); }
        let held: Vec<String> = self.claims.iter().filter(|c| c.1.holder.as_deref() == Some(id)).map(|c| c.0.clone()).collect();
        for k in held { self.pass(at, &k, None); }
        self.drafts.retain(|d| d.by != id);
        self.tell(Told::Gone { id: id.into() });
    }
    /** the file was changed by something that is nobody here: taken in as it is, whoever holds what */
    pub fn from_file(&mut self, l: Vec<Change>) { self.lay("file", 0, "Changed on the disk", l); }
    /** read back from where it was kept: new numbers go on from the highest there was */
    pub fn restored(&mut self) { self.ids = self.proposals.iter().map(|p| p.id).chain(self.drafts.iter().map(|d| d.id)).max().unwrap_or(0); }
    fn away(&self, at: i64, who: &str) -> bool { self.people.get(who).is_none_or(|p| !p.here && at - p.seen >= AWAY) }

    // ---- claims
    pub fn holder(&self, key: &str) -> Option<&str> { self.claims.get(key)?.holder.as_deref() }
    fn pass(&mut self, at: i64, key: &str, to: Option<&str>) -> u32 {
        let c = self.claims.entry(key.into()).or_default();
        *c = Claim { holder: to.map(Into::into), number: c.number + 1, since: at };
        let claim = c.clone();
        self.tell(Told::Claim { key: key.into(), claim: claim.clone() });
        self.settle(at);
        claim.number
    }
    /** all of them or none. What someone away for half an hour holds may be taken */
    pub fn claim(&mut self, at: i64, who: &str, keys: &[String]) -> Result<Vec<(String, u32)>, No> {
        self.may(who, Role::Builder)?;
        for k in keys { if let Some(h) = self.holder(k).filter(|h| *h != who && !self.away(at, h)) { return Err(No::Held { key: k.clone(), by: h.into() }); } }
        let mut out = vec![];
        for k in keys {
            let had = self.holder(k).map(String::from);
            if had.as_deref() == Some(who) { out.push((k.clone(), self.claims[k].number)); continue; }
            let n = self.pass(at, k, Some(who));
            self.write(at, who, if had.is_some() { Did::Took } else { Did::Claimed }, k, had.as_deref());
            out.push((k.clone(), n));
        }
        Ok(out)
    }
    /** let go of; an admin lets go of anybody's */
    pub fn release(&mut self, at: i64, who: &str, key: &str) -> Result<(), No> {
        let role = self.role(who)?;
        let had = self.holder(key).ok_or_else(|| No::NotHeld { key: key.into() })?.to_string();
        if had != who && role < Role::Admin { return Err(No::Held { key: key.into(), by: had }); }
        self.pass(at, key, None);
        if had == who { self.write(at, who, Did::Released, key, None); } else { self.write(at, who, Did::Forced, key, Some(&had)); }
        Ok(())
    }
    /** given to somebody: one's own, or by an admin anybody's */
    pub fn hand(&mut self, at: i64, who: &str, key: &str, to: &str) -> Result<u32, No> {
        let role = self.role(who)?;
        self.may(to, Role::Builder)?;
        if let Some(h) = self.holder(key).filter(|h| *h != who && role < Role::Admin) { return Err(No::Held { key: key.into(), by: h.into() }); }
        if self.holder(key).is_none() && role < Role::Admin { return Err(No::NotHeld { key: key.into() }); }
        let n = self.pass(at, key, Some(to));
        self.write(at, who, Did::Handed, key, Some(to));
        Ok(n)
    }

    // ---- edits
    /** an edit, with the numbers it was made under. A free block or thing is claimed by the first edit in it. Refused, it is kept as a draft */
    pub fn edit(&mut self, at: i64, who: &str, step: u32, label: &str, changes: Vec<Change>, under: &[(String, u32)]) -> Result<Went, No> {
        self.may(who, Role::Viewer)?;
        if !fits(self.doc.held(), &changes) { return Err(No::Broken); }
        let asks = asks(&self.grid, self.doc.held(), &changes);
        match self.judge(at, who, &asks, under) {
            Ok(waits) if !waits.is_empty() => {
                // (the thing itself is theirs meanwhile, or somebody could change it under the proposal)
                let keys: Vec<String> = asks.keys.into_iter().collect();
                self.claim(at, who, &keys)?;
                self.ids += 1;
                let p = Proposal { id: self.ids, by: who.into(), step, label: label.into(), changes, waits: waits.clone(), at };
                self.proposals.push(p.clone());
                self.tell(Told::Asked(p));
                Ok(Went::Waits { id: self.ids, on: waits.into_iter().collect() })
            }
            Ok(_) => {
                if changes.is_empty() { return Ok(Went::Nothing); }
                let free: Vec<String> = asks.keys.into_iter().filter(|k| self.holder(k) != Some(who)).collect();
                let claimed = self.claim(at, who, &free)?;
                Ok(Went::In { n: self.lay(who, step, label, changes), claimed })
            }
            Err(why) => {
                self.ids += 1;
                self.drafts.push(Draft { id: self.ids, by: who.into(), label: label.into(), changes, why: why.clone(), at });
                if self.drafts.iter().filter(|d| d.by == who).count() > DRAFTS { let i = self.drafts.iter().position(|d| d.by == who).unwrap(); self.drafts.remove(i); }
                Err(why)
            }
        }
    }
    fn judge(&self, at: i64, who: &str, asks: &Asks, under: &[(String, u32)]) -> Result<BTreeSet<String>, No> {
        self.may(who, Role::Builder)?;
        for k in &asks.keys {
            // (somebody away keeps what they hold until it is taken in so many words: an edit does not take it)
            if let Some(h) = self.holder(k).filter(|h| *h != who) { return Err(No::Held { key: k.clone(), by: h.into() }); }
            if under.iter().any(|u| u.0 == *k && u.1 != self.claims.get(k).map_or(0, |c| c.number)) { return Err(No::Late { key: k.clone() }); }
        }
        let _ = at;
        Ok(asks.into.iter().filter_map(|k| self.holder(k)).filter(|h| *h != who).map(Into::into).collect())
    }
    fn lay(&mut self, who: &str, step: u32, label: &str, changes: Vec<Change>) -> u64 {
        self.doc.take(&text(who), step, &text(label), &changes);
        self.tell(Told::Edit { by: who.into(), step, label: label.into(), changes })
    }

    // ---- lines into blocks others hold
    /** accepted or sent back by one of those it waits for; whoever made it may call it back */
    pub fn answer(&mut self, at: i64, who: &str, id: u32, yes: bool) -> Result<Option<u64>, No> {
        let i = self.proposals.iter().position(|p| p.id == id).ok_or(No::NotThere)?;
        let (waited, mine) = (self.proposals[i].waits.contains(who), self.proposals[i].by == who);
        if !waited && !(mine && !yes) { return Err(No::MayNot); }
        let by = self.proposals[i].by.clone();
        self.write(at, who, if yes { Did::Accepted } else { Did::SentBack }, &format!("proposal:{id}"), Some(&by));
        if yes {
            self.proposals[i].waits.remove(who);
            return Ok(if self.proposals[i].waits.is_empty() { self.finish(i) } else { None });
        }
        let p = self.proposals.remove(i);
        self.drafts.push(Draft { id: p.id, by: p.by, label: p.label, changes: p.changes, why: No::SentBack { by: who.into() }, at });
        self.tell(Told::Settled { id });
        Ok(None)
    }
    fn finish(&mut self, i: usize) -> Option<u64> {
        let p = self.proposals.remove(i);
        self.tell(Told::Settled { id: p.id });
        Some(self.lay(&p.by, p.step, &p.label, p.changes))
    }
    /** a block changed hands: a proposal waits for whoever holds it now, and for nobody where nobody does. One whose own thing was
     *  taken from its maker goes to their drafts */
    fn settle(&mut self, at: i64) {
        let mut i = 0;
        while i < self.proposals.len() {
            let p = &self.proposals[i];
            let a = asks(&self.grid, self.doc.held(), &p.changes);
            if a.keys.iter().any(|k| self.holder(k) != Some(&p.by)) && self.claims.keys().any(|k| a.keys.contains(k)) {
                let p = self.proposals.remove(i);
                let key = a.keys.iter().find(|k| self.holder(k) != Some(&p.by)).cloned().unwrap_or_default();
                self.tell(Told::Settled { id: p.id });
                self.drafts.push(Draft { id: p.id, by: p.by, label: p.label, changes: p.changes, why: No::Late { key }, at });
                continue;
            }
            let hold: BTreeSet<String> = a.into.iter().filter_map(|k| self.holder(k)).map(Into::into).collect();
            // (whoever has said yes is not asked again)
            let waits: BTreeSet<String> = p.waits.intersection(&hold).cloned().collect();
            if waits.is_empty() { self.finish(i); continue; }
            self.proposals[i].waits = waits;
            i += 1;
        }
    }
}

/** a name as JSON writes it: the document keeps names so */
pub fn text(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() { match c { '"' => o.push_str("\\\""), '\\' => o.push_str("\\\\"), c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)), c => o.push(c) } }
    o.push('"');
    o
}

#[cfg(test)]
mod tests;
