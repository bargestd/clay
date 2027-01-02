//! A project's edits as one document: what the file held, what it holds now, and every edit between as an operation with a
//! name on it (docs/research/studio D3). The browser's copy and the host's are this same code, so both judge alike.
pub mod change;
pub mod prefab;
pub mod tree;
#[cfg(target_arch = "wasm32")]
mod web;

use change::*;
use std::collections::{HashMap, VecDeque};
use std::sync::Arc;
use tree::*;

/** one edit: whose, which step of theirs (what one undo takes back), what it is called, and the parts it changed */
#[derive(Clone, Debug)]
pub struct Op {
    pub seq: u32,
    pub by: Arc<str>,
    pub step: u32,
    pub label: Arc<str>,
    pub changes: Vec<Change>,
    /** it was taken back; it is itself the taking back of one */
    pub gone: bool,
    pub back: bool,
}
impl Op {
    fn size(&self) -> usize { self.changes.iter().map(|c| 64 + c.was.as_ref().map_or(0, |n| n.size()) + c.now.as_ref().map_or(0, |n| n.size())).sum() }
    pub fn text(&self) -> String {
        format!("{{\"seq\":{},\"by\":{},\"step\":{},\"label\":{},\"back\":{},\"gone\":{},\"changes\":{}}}", self.seq, self.by, self.step, self.label, self.back, self.gone, changes_text(&self.changes, true))
    }
}

/** how many operations are kept, and how much they may hold (bytes): the oldest go first */
const KEPT: usize = 2000;
const HOLD: usize = 48 << 20;

pub struct Doc {
    /** what the file held as this copy read or saved it, what this copy holds, and the file where it holds more than this copy
     *  does (somebody else's, saved in with ours) */
    base: N,
    now: N,
    theirs: Option<N>,
    /** being saved: what was held when the Save began, and what goes into the file */
    going: Option<(N, N)>,
    /** where what is held differs from the file with nothing edited (a field written another way): no change */
    noise: HashMap<String, Option<N>>,
    log: VecDeque<Op>,
    seq: u32,
}

impl Doc {
    pub fn open(text: &str) -> Doc {
        let base = Arc::new(parse_file(text));
        Doc { now: base.clone(), base, theirs: None, going: None, noise: HashMap::new(), log: VecDeque::new(), seq: 0 }
    }

    /** the parts at these paths now hold this (None: they are gone). Returns the operation it made, or was added to, if
     *  anything changed: one step of one person is one operation, however many times a slider moved */
    pub fn edit(&mut self, by: &str, step: u32, label: &str, parts: &[(Vec<Step>, Option<&str>)]) -> Option<u32> {
        let before = self.now.clone();
        for (path, text) in parts {
            let was = part(&self.now, path).cloned();
            if let (Some(w), Some(t)) = (&was, text) { if w.strip(t) == Some("") { continue; } }
            let new = text.map(|t| { let n = value_at(path, t); match &was { Some(w) => graft(w, n), None => Arc::new(n) } });
            if was.is_none() && new.is_none() || matches!((&was, &new), (Some(a), Some(b)) if Arc::ptr_eq(a, b)) { continue; }
            lay(&mut self.now, path, new.as_ref(), None, 0);
        }
        let mut l = vec![];
        for (path, _) in parts { diff(part(&before, path), part(&self.now, path), &mut path.clone(), true, &mut l); }
        if l.is_empty() { None } else { Some(self.note(by, step, label, l)) }
    }

    fn note(&mut self, by: &str, step: u32, label: &str, l: Vec<Change>) -> u32 {
        if let Some(op) = self.log.back_mut().filter(|o| &*o.by == by && o.step == step && !o.back && !o.gone) {
            for c in l {
                let under = |a: &[Step], b: &[Step]| a.len() <= b.len() && b[..a.len()] == *a;
                // (the same part again: from what it was at first to what it is now, unless something round it came between)
                match op.changes.iter().rposition(|x| under(&x.path, &c.path) || under(&c.path, &x.path)) {
                    Some(i) if op.changes[i].path == c.path => {
                        let x = &mut op.changes[i];
                        // (put in or taken out just now: where, is what this last one says)
                        if c.was.is_none() || c.now.is_none() { x.after = c.after; }
                        x.now = c.now;
                        x.bare = x.bare.max(c.bare);
                        if same_opt(x.was.as_ref(), x.now.as_ref()) { op.changes.remove(i); }
                    }
                    _ => op.changes.push(c),
                }
            }
            let seq = op.seq;
            if op.changes.is_empty() { self.log.pop_back(); }
            return seq;
        }
        self.seq += 1;
        self.log.push_back(Op { seq: self.seq, by: by.into(), step, label: label.into(), changes: l, gone: false, back: false });
        self.trim();
        self.seq
    }
    fn trim(&mut self) {
        let mut hold: usize = self.log.iter().map(|o| o.size()).sum();
        while self.log.len() > KEPT || (hold > HOLD && self.log.len() > 1) { hold -= self.log.pop_front().unwrap().size(); }
    }

    /** somebody's changes laid over this copy, as an operation of theirs */
    pub fn take(&mut self, by: &str, step: u32, label: &str, l: &[Change]) {
        let mut did = vec![];
        for c in l {
            let was = part(&self.now, &c.path).cloned();
            if same_opt(was.as_ref(), c.now.as_ref()) { continue; }
            lay(&mut self.now, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare);
            did.push(Change { was, ..c.clone() });
        }
        if !did.is_empty() { self.note(by, step, label, did); }
    }

    /** the last thing this person did, taken back; or the last they took back, done again. Only what is still as they left it:
     *  a part somebody else has changed since stays theirs. Returns the parts set, and how many were left; None: nothing to do */
    pub fn turn(&mut self, by: &str, again: bool) -> Option<(Vec<Change>, usize)> {
        let i = if again {
            // (something new done since: there is nothing to do again)
            let new = self.log.iter().rposition(|o| &*o.by == by && !o.back && !o.gone).map_or(0, |i| i + 1);
            (new..self.log.len()).find(|&i| &*self.log[i].by == by && self.log[i].gone)?
        } else { self.log.iter().rposition(|o| &*o.by == by && !o.back && !o.gone)? };
        let (mut did, mut left) = (vec![], 0);
        let l: Vec<Change> = if again { self.log[i].changes.clone() } else { self.log[i].changes.iter().rev().map(|c| Change { was: c.now.clone(), now: c.was.clone(), ..c.clone() }).collect() };
        for c in l {
            if !same_opt(part(&self.now, &c.path), c.was.as_ref()) { left += 1; continue; }
            lay(&mut self.now, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare);
            did.push(c);
        }
        self.log[i].gone = !again;
        self.seq += 1;
        let (step, label) = (self.log[i].step, self.log[i].label.clone());
        self.log.push_back(Op { seq: self.seq, by: by.into(), step, label, changes: did.clone(), gone: false, back: true });
        self.trim();
        Some((did, left))
    }

    /** what this copy has changed since the file was read or saved */
    pub fn changes(&self) -> Vec<Change> {
        let mut l = vec![];
        diff(Some(&self.base), Some(&self.now), &mut vec![], false, &mut l);
        if !self.noise.is_empty() {
            l.retain(|c| { let mut p = String::new(); path_text(&c.path, &mut p); self.noise.get(&p).is_none_or(|n| !same_opt(n.as_ref(), c.now.as_ref())) });
        }
        l
    }
    /** what is held now is the file with nothing edited */
    pub fn untouched(&mut self) {
        self.noise.clear();
        self.noise = self.changes().into_iter().map(|c| { let mut p = String::new(); path_text(&c.path, &mut p); (p, c.now) }).collect();
    }
    pub fn clashes(&self, l: Vec<Change>) -> Vec<Change> {
        let t = self.theirs.as_ref().unwrap_or(&self.base);
        l.into_iter().filter(|c| clashes(c, t)).collect()
    }

    // ---- a Save: what goes, onto what, and that it went
    /** the file as somebody else has left it */
    pub fn found(&mut self, text: &str) { self.theirs = Some(Arc::new(parse_file(text))); }
    pub fn behind(&self) -> bool { self.theirs.is_some() }
    /** a Save begins: with what is held now, however much is edited while it goes. Returns what it changes */
    pub fn begin(&mut self) -> Vec<Change> { self.going = Some((self.now.clone(), self.now.clone())); self.changes() }
    /** what is to go into the file: this copy, or these changes of it laid over the file as somebody else has left it */
    pub fn go(&mut self, l: &[Change], saved_at: &str) -> String {
        let held = self.going.take().map_or_else(|| self.now.clone(), |g| g.0);
        let mut out = self.theirs.clone().unwrap_or_else(|| held.clone());
        if self.theirs.is_some() { for c in l { lay(&mut out, &c.path, c.now.as_ref(), c.after.as_ref(), 0); } }
        let text = file_text(&out, Some(saved_at));
        self.going = Some((held, out));
        text
    }
    pub fn went(&mut self) {
        let Some((held, out)) = self.going.take() else { return };
        self.theirs = if self.theirs.is_some() && !same(&held, &out) { Some(out) } else { None };
        self.base = held;
    }
    pub fn stop(&mut self) { self.going = None; }
    /** saved elsewhere */
    pub fn settled(&mut self) { self.base = self.now.clone(); }

    // ---- several at once: `base` is the world as the room has told it, `now` that with this page's own on top
    /** this page's own that the room has not said back yet, thing by thing */
    pub fn mine(&self) -> Vec<Change> {
        let mut l = vec![];
        diff(Some(&self.base), Some(&self.now), &mut vec![], true, &mut l);
        l.retain(|c| !self.is_noise(c));
        l
    }
    fn is_noise(&self, c: &Change) -> bool {
        if self.noise.is_empty() { return false; }
        let mut p = String::new(); path_text(&c.path, &mut p);
        self.noise.get(&p).is_some_and(|n| same_opt(n.as_ref(), c.now.as_ref()))
    }
    /** (only the order of a list changed here is let go: laid as a whole list it would put back what others have changed in it) */
    fn on_top(&self) -> Vec<Change> {
        let mut l = vec![];
        diff(Some(&self.base), Some(&align(&self.base, &self.now, 3)), &mut vec![], true, &mut l);
        l.retain(|c| !self.is_noise(c));
        l
    }
    fn put_on(&mut self, mine: &[Change]) {
        self.now = self.base.clone();
        for c in mine { lay(&mut self.now, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare); }
    }
    /** an edit as the room put it in the order. `own`: this page's, come back; what was done to the same things since stays */
    pub fn hear(&mut self, by: &str, step: u32, label: &str, l: &[Change], own: bool) {
        let mine = if own { vec![] } else { self.on_top() };
        let mut did = vec![];
        for c in l {
            let was = part(&self.base, &c.path).cloned();
            lay(&mut self.base, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare);
            did.push(Change { was, ..c.clone() });
        }
        if own { self.now = align(&self.base, &self.now, 3); return; }
        self.noise.retain(|p, _| { let p = path_of(p); !l.iter().any(|c| touch(&p, &c.path)) });
        self.put_on(&mine);
        self.note(by, step, label, did);
    }
    /** the room given whole again (after being away): this page's own on top of it */
    pub fn whole(&mut self, text: &str) {
        let mine = self.on_top();
        self.base = Arc::new(parse_file(text));
        self.noise.clear();
        self.put_on(&mine);
    }
    /** the room said no to these: as it has them again */
    pub fn back(&mut self, l: &[Change]) {
        let mut mine = self.on_top();
        mine.retain(|m| !l.iter().any(|c| touch(&m.path, &c.path)));
        self.put_on(&mine);
    }
    /** what differs beside these (a field the editor's rows write another way) is nobody's work */
    pub fn quiet(&mut self, keep: &[Change]) {
        for c in self.mine() { if !keep.iter().any(|k| touch(&k.path, &c.path)) { let mut p = String::new(); path_text(&c.path, &mut p); self.noise.insert(p, c.now); } }
    }

    /** what this copy holds now */
    pub fn held(&self) -> &N { &self.now }
    pub fn text(&self) -> String { file_text(&self.now, None) }
    pub fn part_text(&self, path: &[Step]) -> Option<String> { part(&self.now, path).map(|n| n.string()) }
    pub fn ops(&self, after: u32) -> impl Iterator<Item = &Op> { self.log.iter().filter(move |o| o.seq > after) }
}

/** the file: JSON.stringify(…, null, 1) and a line's end, with when it was saved at the end of it */
fn file_text(n: &N, saved_at: Option<&str>) -> String {
    let mut t = String::with_capacity(n.size() + 64);
    n.text(&mut t);
    if let Some(at) = saved_at { t.pop(); if t.len() > 1 { t.push(','); } t.push_str("\"savedAt\":"); t.push_str(at); t.push('}'); }
    let mut o = String::with_capacity(t.len() * 2);
    pretty(&t, 0, &mut o);
    if saved_at.is_some() { o.push('\n'); }
    o
}

#[cfg(test)]
mod tests;
