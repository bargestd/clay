//! Prefabs: one master, many copies. The file holds the master once and of each copy only where it stands and how it differs; here
//! the copies are laid out as the plain things every other part of the engine knows (a model, a light, an area), and what somebody did
//! to one of those things is told apart from what its master says. docs/research/prefabs.
//!
//!   "prefabs": { "stall": { name, pieces: [{ id, list, rec }], settings: [{ key, def, to: [[piece, "field.path"]] }], base?, set?, changes?, removed? } }
//!   "copies":  [{ id, prefab, x, y, dz, g, turn, size, set?, changes?, removed? }]
//!
//! A piece's record is as its own list keeps it, its place measured from the master's middle. Laid out, its id is `copy~piece`, and
//! `copy~inner~piece` in a prefab within a prefab: never a name, never a place in a list, so a change finds its piece whatever is
//! renamed or put in another order. Weakest first: the base, the variant, the outer prefab's, the copy's settings, the copy's changes.
use crate::tree::{entries, items};

/** between a copy's id and its piece's */
pub const IN: char = '~';
/** prefabs within prefabs, and variants of variants, at most */
const DEEP: usize = 6;
/** things laid out from one copy at most: a mistake in a file must not stop the world from opening */
const MOST: usize = 4096;

/** a record: its fields as they stand, each value its JSON text */
pub type Rec = Vec<(String, String)>;

fn bare(k: &str) -> String { k[1..k.len() - 1].to_string() }
pub fn rec(t: &str) -> Rec { entries(t).unwrap_or_default().into_iter().map(|(k, v)| (bare(k), v.to_string())).collect() }
pub fn text(r: &Rec) -> String {
    let mut s = String::from("{");
    for (i, (k, v)) in r.iter().enumerate() { if i > 0 { s.push(','); } s.push('"'); s.push_str(k); s.push_str("\":"); s.push_str(v); }
    s.push('}');
    s
}
pub fn get<'a>(r: &'a Rec, k: &str) -> Option<&'a str> { r.iter().find(|e| e.0 == k).map(|e| &*e.1) }
fn put(r: &mut Rec, k: &str, v: String) { match r.iter_mut().find(|e| e.0 == k) { Some(e) => e.1 = v, None => r.push((k.into(), v)) } }
fn drop(r: &mut Rec, k: &str) { r.retain(|e| e.0 != k); }
fn num(r: &Rec, k: &str, none: f64) -> f64 { get(r, k).and_then(|v| v.parse().ok()).unwrap_or(none) }
fn word(r: &Rec, k: &str) -> Option<String> { get(r, k).filter(|v| v.starts_with('"')).map(bare) }
fn sub(r: &Rec, k: &str) -> Rec { get(r, k).map(rec).unwrap_or_default() }
fn list<'a>(r: &'a Rec, k: &str) -> Vec<&'a str> { get(r, k).and_then(items).unwrap_or_default() }
fn n(v: f64, places: i32) -> String { let k = 10f64.powi(places); let v = (v * k).round() / k; format!("{}", if v == 0.0 { 0.0 } else { v }) }

/** a value set inside a value: `trade.name`, `scripts.0.props.speed`. Nothing is made where there is no list that long */
fn set_in(t: &str, path: &str, v: &str) -> String {
    let (head, rest) = path.split_once('.').map_or((path, None), |(a, b)| (a, Some(b)));
    if let (Some(l), Ok(i)) = (items(t), head.parse::<usize>()) {
        if i >= l.len() { return t.into(); }
        let l: Vec<String> = l.iter().enumerate().map(|(j, x)| if j != i { x.to_string() } else { rest.map_or_else(|| v.into(), |r| set_in(x, r, v)) }).collect();
        return format!("[{}]", l.join(","));
    }
    let mut r = rec(t);
    let now = match rest { Some(p) => set_in(get(&r, head).unwrap_or("{}"), p, v), None => v.into() };
    put(&mut r, head, now);
    text(&r)
}

// ------------------------------------------------------------------ where a thing of each list stands
#[derive(Clone, Copy)]
pub struct Place { pub x: f64, pub y: f64, pub z: f64, pub g: f64, pub turn: f64, pub size: f64 }
impl Place {
    fn of(r: &Rec) -> Place { Place { x: num(r, "x", 0.0), y: num(r, "y", 0.0), z: num(r, "dz", 0.0), g: num(r, "g", 0.0), turn: num(r, "turn", 0.0), size: num(r, "size", 1.0).clamp(0.01, 100.0) } }
    fn out(&self, x: f64, y: f64) -> (f64, f64) { let (s, c) = self.turn.sin_cos(); (self.x + self.size * (x * c - y * s), self.y + self.size * (x * s + y * c)) }
    fn back(&self, x: f64, y: f64) -> (f64, f64) { let (s, c) = self.turn.sin_cos(); let (x, y) = ((x - self.x) / self.size, (y - self.y) / self.size); (x * c + y * s, -x * s + y * c) }
}
/** how a list's records say where they are: their height over the ground, the way they face (radians one way, degrees the other), how large */
struct Shape { up: &'static str, turn: &'static str, deg: bool, size: &'static [&'static str] }
fn shape(l: &str) -> Shape {
    let s = |up, turn, deg, size| Shape { up, turn, deg, size };
    match l {
        "assets" => s("dz", "turn", false, &["scale"]),
        "copies" => s("dz", "turn", false, &["size"]),
        "fx" => s("lift", "", false, &["size"]),
        "sounds" => s("lift", "", false, &["innerRadius", "outerRadius"]),
        "flags" => s("lift", "", false, &[]),
        "texts" => s("h", "", false, &[]),
        "people" => s("up", "rot", true, &[]),
        "cars" => s("", "rot", true, &[]),
        "signs" | "poles" => s("", "hd", true, &[]),
        _ => s("", "", false, &[]),
    }
}
/** outlines and lines: every corner is moved */
const RINGS: [&str; 2] = ["ring", "pts"];

/** a record moved from the master's middle to where its copy stands (`out`), or back */
pub fn carried(l: &str, r: &Rec, p: &Place, out: bool) -> Rec {
    let mut r = r.clone();
    let turned = p.turn.to_degrees();
    let way = |x: f64, y: f64| if out { p.out(x, y) } else { p.back(x, y) };
    let k = if out { p.size } else { 1.0 / p.size };
    let up = |z: f64| if out { z * p.size + p.z } else { (z - p.z) / p.size };
    let deg = |d: f64| (if out { d - turned } else { d + turned }).rem_euclid(360.0);
    if l == "lights" {
        if let Some(at) = get(&r, "at_m").and_then(items).filter(|a| a.len() == 3) {
            let v: Vec<f64> = at.iter().map(|t| t.parse().unwrap_or(0.0)).collect();
            let (x, y) = way(v[0], v[1]);
            let z = if out { up(v[2]) + p.g } else { up(v[2] - p.g) };
            put(&mut r, "at_m", format!("[{},{},{}]", n(x, 3), n(y, 3), n(z, 3)));
        }
        let b = deg(num(&r, "bearing_deg", 0.0)); put(&mut r, "bearing_deg", n(b, 2));
        // (found anew where it now stands)
        drop(&mut r, "fixed");
        return r;
    }
    for f in RINGS {
        if let Some(pts) = get(&r, f).and_then(items) {
            let t: Vec<String> = pts.iter().filter_map(|q| { let q = items(q)?; let (x, y) = way(q.first()?.parse().ok()?, q.get(1)?.parse().ok()?); Some(format!("[{},{}]", n(x, 2), n(y, 2))) }).collect();
            put(&mut r, f, format!("[{}]", t.join(",")));
        }
    }
    let s = shape(l);
    if get(&r, "x").is_some() && get(&r, "y").is_some() {
        let (x, y) = way(num(&r, "x", 0.0), num(&r, "y", 0.0));
        put(&mut r, "x", n(x, 2)); put(&mut r, "y", n(y, 2));
        if !s.up.is_empty() {
            let (had, z) = (get(&r, s.up).is_some(), up(num(&r, s.up, 0.0)));
            if had || z.abs() > 0.004 { put(&mut r, s.up, n(z, 2)); }
        }
    }
    if !s.turn.is_empty() {
        let (had, t) = (get(&r, s.turn).is_some(), num(&r, s.turn, 0.0));
        let t = if s.deg { deg(t) } else if out { t + p.turn } else { t - p.turn };
        if had || t.abs() > 1e-4 { put(&mut r, s.turn, n(t, if s.deg { 2 } else { 4 })); }
    }
    if k != 1.0 {
        for f in s.size {
            let now = match get(&r, f).and_then(items) {
                Some(v) => format!("[{}]", v.iter().map(|t| n(t.parse::<f64>().unwrap_or(1.0) * k, 3)).collect::<Vec<_>>().join(",")),
                None => n(num(&r, f, 1.0) * k, 3),
            };
            put(&mut r, f, now);
        }
    }
    if l == "copies" { let g = if out { p.g } else { 0.0 }; put(&mut r, "g", n(g, 2)); }
    r
}

// ------------------------------------------------------------------ masters
#[derive(Clone, Debug)]
pub struct Piece { pub id: String, pub list: String, pub rec: Rec }
#[derive(Clone)]
struct Setting { key: String, def: Option<String>, to: Vec<(String, String)> }
#[derive(Clone, Default)]
struct Master { pieces: Vec<Piece>, settings: Vec<Setting>, /** changes to what is inside its inner copies, by the way down to it */ inner: Rec, gone: Vec<String> }

pub struct Prefabs { all: Rec, of: std::collections::HashMap<String, Result<Master, String>> }

/** what is wrong, for whoever looks: a copy whose prefab is not there, a prefab within itself, a change with nothing to change */
#[derive(Default)]
pub struct Said { pub bad: Vec<(String, String)>, pub asleep: Vec<(String, String)> }

fn piece_of(t: &str) -> Option<Piece> { let p = rec(t); Some(Piece { id: word(&p, "id")?, list: word(&p, "list")?, rec: sub(&p, "rec") }) }

impl Prefabs {
    pub fn new(masters: &str) -> Prefabs { Prefabs { all: rec(masters), of: Default::default() } }
    /** one of them changed, or is gone: it and what stands on it are worked out again */
    pub fn set(&mut self, id: &str, master: Option<&str>) {
        match master { Some(t) => put(&mut self.all, id, t.into()), None => drop(&mut self.all, id) }
        self.of.clear();
    }
    /** the prefabs this one is made with, itself among them, however far in */
    pub fn within(&self, id: &str) -> Vec<String> {
        let (mut out, mut todo) = (vec![], vec![id.to_string()]);
        while let Some(k) = todo.pop() {
            if out.contains(&k) { continue; }
            let m = sub(&self.all, &k);
            todo.extend(word(&m, "base"));
            todo.extend(list(&m, "pieces").into_iter().map(rec).filter(|p| word(p, "list").as_deref() == Some("copies")).filter_map(|p| word(&sub(&p, "rec"), "prefab")));
            out.push(k);
        }
        out
    }
    /** would putting `inner` into `outer` (or making it its base) have a prefab within itself? */
    pub fn loops(&self, outer: &str, inner: &str) -> bool { self.within(inner).iter().any(|k| k == outer) }

    fn master(&mut self, id: &str, deep: usize) -> Result<Master, String> {
        if let Some(m) = self.of.get(id) { return m.clone(); }
        let m = self.worked(id, deep);
        self.of.insert(id.into(), m.clone());
        m
    }
    fn worked(&mut self, id: &str, deep: usize) -> Result<Master, String> {
        if deep > DEEP { return Err("it is a variant of itself, or too far down".into()); }
        let Some(t) = get(&self.all, id).map(str::to_string) else { return Err(format!("there is no prefab \"{id}\"")) };
        let r = rec(&t);
        let mut m = match word(&r, "base") { Some(b) => self.master(&b, deep + 1)?, None => Master::default() };
        // (a variant: its base's settings and pieces as it has them)
        if word(&r, "base").is_some() { m = self.laid_on(m, &r, &mut vec![]); }
        for p in list(&r, "pieces") {
            let Some(p) = piece_of(p) else { continue };
            match m.pieces.iter_mut().find(|x| x.id == p.id) { Some(x) => *x = p, None => m.pieces.push(p) }
        }
        for s in list(&r, "settings") {
            let s = rec(s);
            let Some(key) = word(&s, "key") else { continue };
            let s = Setting { key, def: get(&s, "def").map(Into::into), to: list(&s, "to").into_iter().filter_map(|t| { let t = items(t)?; Some((bare(t.first()?), bare(t.get(1)?))) }).collect() };
            match m.settings.iter_mut().find(|x| x.key == s.key) { Some(x) => *x = s, None => m.settings.push(s) }
        }
        Ok(m)
    }

    /** a master as somebody has it who sets `set`, changes `changes` and takes `removed` out of it */
    fn laid_on(&self, mut m: Master, by: &Rec, asleep: &mut Vec<String>) -> Master {
        let set = sub(by, "set");
        for s in &mut m.settings {
            let Some(v) = get(&set, &s.key) else { continue };
            s.def = Some(v.into());
            for (piece, path) in &s.to { lay(&mut m.pieces, &mut m.inner, piece, &[(path.clone(), v.to_string())]); }
        }
        // (things of its own, kept as a piece is)
        for t in list(by, "added") { if let Some(p) = piece_of(t) { if !m.pieces.iter().any(|x| x.id == p.id) { m.pieces.push(p); } } }
        for (piece, c) in sub(by, "changes") { if !lay(&mut m.pieces, &mut m.inner, &piece, &rec(&c)) { asleep.push(piece); } }
        for t in list(by, "removed") { let id = bare(t); if m.pieces.iter().any(|p| p.id == id) { m.pieces.retain(|p| p.id != id); } else if id.contains(IN) { m.gone.push(id); } else { asleep.push(id); } }
        m
    }

    /** a copy's pieces where they stand, in lists: [list, record] */
    pub fn lay(&mut self, copy: &str, said: &mut Said) -> Vec<(String, Rec)> {
        let mut out = vec![];
        let c = rec(copy);
        let Some(id) = word(&c, "id") else { return out };
        self.into(&c, &id, 0, &mut out, said);
        out
    }
    fn into(&mut self, c: &Rec, at: &str, deep: usize, out: &mut Vec<(String, Rec)>, said: &mut Said) {
        let bad = |said: &mut Said, t: &str| said.bad.push((at.to_string(), t.to_string()));
        if deep > DEEP { return bad(said, "a prefab is within itself, or too far down"); }
        let Some(of) = word(c, "prefab") else { return bad(said, "it does not say which prefab it is a copy of") };
        let m = match self.master(&of, 0) { Ok(m) => m, Err(e) => return bad(said, &e) };
        let mut asleep = vec![];
        let m = self.laid_on(m, c, &mut asleep);
        said.asleep.extend(asleep.into_iter().map(|p| (at.to_string(), p)));
        let (p, hidden) = (Place::of(c), get(c, "hidden") == Some("true"));
        for piece in &m.pieces {
            if out.len() >= MOST { return bad(said, "it has too many pieces"); }
            let id = format!("{at}{IN}{}", piece.id);
            let mut r = carried(&piece.list, &piece.rec, &p, true);
            put(&mut r, "id", format!("\"{id}\""));
            if hidden { put(&mut r, "hidden", "true".into()); }
            if piece.list != "copies" { out.push((piece.list.clone(), r)); continue; }
            // (what is changed or gone in here, by the way down from here: the outer one's has the last word)
            let first = format!("{}{IN}", piece.id);
            let mut ch = sub(&r, "changes");
            for (k, v) in &m.inner { if let Some(k) = k.strip_prefix(&first) { let mut o = sub(&ch, k); for (f, x) in rec(v) { put(&mut o, &f, x); } put(&mut ch, k, text(&o)); } }
            if !ch.is_empty() { put(&mut r, "changes", text(&ch)); }
            let mut gone: Vec<String> = list(&r, "removed").into_iter().map(Into::into).collect();
            gone.extend(m.gone.iter().filter_map(|k| k.strip_prefix(&first)).map(|k| format!("\"{k}\"")));
            if !gone.is_empty() { put(&mut r, "removed", format!("[{}]", gone.join(","))); }
            // (the inner copy too, in the list "copies": whoever edits it moves it as one)
            out.push(("copies".into(), r.clone()));
            self.into(&r, &id, deep + 1, out, said);
        }
    }

    /** what a copy's piece, as it now is in the world, has of its own: {field: value, a field it has no more: null}; None: it is as its
     *  master says. `piece`: the way down to it from the copy. In the master's own measure, so a copy moved away has no change */
    pub fn own(&mut self, copy: &str, piece: &str, now: &str) -> Option<String> {
        let mut c = rec(copy);
        let mut ch = sub(&c, "changes"); drop(&mut ch, piece); put(&mut c, "changes", text(&ch));
        let id = word(&c, "id")?;
        let all = self.lay(&text(&c), &mut Said::default());
        // (an inner copy's piece is measured from the inner copy, where that one now stands)
        let p = match piece.rsplit_once(IN) { None => Place::of(&c), Some((holder, _)) => { let want = format!("\"{id}{IN}{holder}\""); Place::of(&all.iter().find(|(l, r)| l == "copies" && get(r, "id") == Some(&want))?.1) } };
        let (l, was) = all.into_iter().find(|(_, r)| word(r, "id").is_some_and(|k| k.strip_prefix(&*id).and_then(|k| k.strip_prefix(IN)) == Some(piece)))?;
        let (was, now) = (carried(&l, &was, &p, false), carried(&l, &rec(now), &p, false));
        let mut out: Rec = vec![];
        for (k, v) in &now { if k != "id" && get(&was, k).is_none_or(|w| !near(w, v)) { out.push((k.clone(), v.clone())); } }
        for (k, _) in &was { if k != "id" && k != "fixed" && get(&now, k).is_none() { out.push((k.clone(), "null".into())); } }
        if out.is_empty() { None } else { Some(text(&out)) }
    }
    /** a thing of the world as a piece of a master whose middle is at `copy` */
    pub fn local(copy: &str, list: &str, now: &str) -> String {
        let mut r = carried(list, &rec(now), &Place::of(&rec(copy)), false);
        drop(&mut r, "id");
        text(&r)
    }
    /** ... and back */
    pub fn there(copy: &str, list: &str, piece: &str) -> String { text(&carried(list, &rec(piece), &Place::of(&rec(copy)), true)) }
}

/** the changes laid on a piece, or kept for the inner copy they belong to. Whether there was anything to change */
fn lay(pieces: &mut [Piece], inner: &mut Rec, piece: &str, c: &[(String, String)]) -> bool {
    if let Some(p) = pieces.iter_mut().find(|p| p.id == piece) {
        for (k, v) in c {
            if v == "null" { drop(&mut p.rec, k); } else if k.contains('.') { let t = set_in(&text(&p.rec), k, v); p.rec = rec(&t); } else { put(&mut p.rec, k, v.clone()); }
        }
        return true;
    }
    let Some((first, _)) = piece.split_once(IN) else { return false };
    if !pieces.iter().any(|p| p.id == first && p.list == "copies") { return false; }
    let mut o = sub(inner, piece);
    for (k, v) in c { put(&mut o, k, v.clone()); }
    put(inner, piece, text(&o));
    true
}
/** the same, as near as the numbers are kept: a place taken there and back is a hundredth out */
fn near(a: &str, b: &str) -> bool {
    if a == b { return true; }
    if let (Ok(x), Ok(y)) = (a.parse::<f64>(), b.parse::<f64>()) { let d = (x - y).abs(); return d < 0.0151 || (d - 360.0).abs() < 0.0151 || (d - std::f64::consts::TAU).abs() < 0.001; }
    if let (Some(x), Some(y)) = (items(a), items(b)) { return x.len() == y.len() && x.iter().zip(&y).all(|(p, q)| near(p, q)); }
    let (Some(x), Some(y)) = (entries(a), entries(b)) else { return false };
    x.len() == y.len() && x.iter().all(|(k, v)| y.iter().find(|e| e.0 == *k).is_some_and(|e| near(v, e.1)))
}

/** every copy laid out, as the lists they go into: {"lists":{"assets":[...]},"bad":[[id,why]],"asleep":[[id,piece]]} */
pub fn laid_text(p: &mut Prefabs, copies: &str) -> String {
    let (mut said, mut lists): (Said, Vec<(String, Vec<String>)>) = Default::default();
    for c in items(copies).unwrap_or_default() {
        for (l, r) in p.lay(c, &mut said) {
            let t = text(&r);
            match lists.iter_mut().find(|e| e.0 == l) { Some(e) => e.1.push(t), None => lists.push((l, vec![t])) }
        }
    }
    let q = |t: &str| format!("\"{}\"", t.replace('\\', "\\\\").replace('"', "\\\""));
    let pairs = |l: &[(String, String)]| l.iter().map(|(a, b)| format!("[{},{}]", q(a), q(b))).collect::<Vec<_>>().join(",");
    format!("{{\"lists\":{{{}}},\"bad\":[{}],\"asleep\":[{}]}}", lists.iter().map(|(l, t)| format!("\"{l}\":[{}]", t.join(","))).collect::<Vec<_>>().join(","), pairs(&said.bad), pairs(&said.asleep))
}

#[cfg(test)]
mod tests {
    use super::*;
    const M: &str = r##"{"stall":{"name":"Stall","pieces":[{"id":"p1","list":"assets","rec":{"asset":"kit/table","x":1,"y":0,"dz":0,"turn":0,"scale":[1,1,1],"colour":"#ff0000"}},{"id":"p2","list":"lights","rec":{"name":"Bulb","at_m":[0,2,3],"bearing_deg":90,"lumens":800}},{"id":"p3","list":"triggers","rec":{"name":"Near","ring":[[-1,-1],[1,-1],[1,1]],"low":-2,"high":3}}],"settings":[{"key":"paint","def":"#ff0000","to":[["p1","colour"]]},{"key":"who","to":[["p1","trade.name"]]}]},"row":{"name":"Row","pieces":[{"id":"a","list":"copies","rec":{"prefab":"stall","x":0,"y":0,"dz":0,"turn":0,"size":1}},{"id":"b","list":"copies","rec":{"prefab":"stall","x":5,"y":0,"dz":0,"turn":0,"size":1}}]},"blue":{"name":"Blue stall","base":"stall","set":{"paint":"#0000ff"},"removed":["p3"]}}"##;
    fn lay_one(copy: &str) -> Vec<(String, Rec)> { Prefabs::new(M).lay(copy, &mut Said::default()) }
    #[test]
    fn stands_turned_and_sized() {
        let l = lay_one(r#"{"id":"c1","prefab":"stall","x":10,"y":20,"dz":0.5,"g":4,"turn":1.5707963,"size":2}"#);
        assert_eq!(l.len(), 3);
        let t = &l[0].1;
        assert_eq!((get(t, "x"), get(t, "y"), get(t, "dz"), get(t, "scale"), get(t, "id")), (Some("10"), Some("22"), Some("0.5"), Some("[2,2,2]"), Some("\"c1~p1\"")));
        let b = &l[1].1;
        assert_eq!((get(b, "at_m"), get(b, "bearing_deg")), (Some("[6,20,10.5]"), Some("0")));
        assert_eq!(get(&l[2].1, "ring"), Some("[[12,18],[12,22],[8,22]]"));
    }
    #[test]
    fn settings_then_changes() {
        let l = lay_one(r##"{"id":"c","prefab":"stall","x":0,"y":0,"set":{"paint":"#00ff00","who":"Ama"},"changes":{"p2":{"lumens":50},"gone":{"x":1}},"removed":["p3"]}"##);
        assert_eq!(l.len(), 2);
        assert_eq!((get(&l[0].1, "colour"), get(&l[0].1, "trade"), get(&l[1].1, "lumens")), (Some("\"#00ff00\""), Some("{\"name\":\"Ama\"}"), Some("50")));
        let mut s = Said::default();
        Prefabs::new(M).lay(r#"{"id":"c","prefab":"stall","x":0,"y":0,"changes":{"gone":{"x":1}}}"#, &mut s);
        assert_eq!(s.asleep, vec![("c".to_string(), "gone".to_string())]);
    }
    #[test]
    fn within_one_another() {
        let l = lay_one(r#"{"id":"r","prefab":"row","x":100,"y":0,"turn":0,"changes":{"b~p2":{"lumens":9}},"removed":["a~p3"]}"#);
        assert_eq!(l.iter().map(|e| &*e.0).filter(|l| *l == "copies").count(), 2);
        assert_eq!(l.len(), 7);
        let b = l.iter().find(|e| get(&e.1, "id") == Some("\"r~b~p2\"")).unwrap();
        assert_eq!((get(&b.1, "lumens"), get(&b.1, "at_m")), (Some("9"), Some("[105,2,3]")));
    }
    #[test]
    fn a_variant_follows_its_base() {
        let l = lay_one(r#"{"id":"v","prefab":"blue","x":0,"y":0}"#);
        assert_eq!((l.len(), get(&l[0].1, "colour")), (2, Some("\"#0000ff\"")));
        let mut p = Prefabs::new(M);
        p.set("stall", Some(r#"{"name":"Stall","pieces":[{"id":"p1","list":"assets","rec":{"asset":"kit/bench","x":1,"y":0}}],"settings":[]}"#));
        assert_eq!(p.lay(r#"{"id":"v","prefab":"blue","x":0,"y":0}"#, &mut Said::default()).len(), 1);
    }
    #[test]
    fn what_is_its_own() {
        let mut p = Prefabs::new(M);
        for c in [r#"{"id":"c","prefab":"stall","x":3.37,"y":-8.11,"dz":0.2,"turn":0.77,"size":1.3}"#, r#"{"id":"c","prefab":"row","x":3.37,"y":-8.11,"turn":2.9}"#] {
            for (_, r) in p.lay(c, &mut Said::default()) {
                let id = word(&r, "id").unwrap(); let piece = id.strip_prefix("c~").unwrap();
                assert_eq!(p.own(c, piece, &text(&r)), None, "{piece} of {c}");
                let mut moved = r.clone();
                put(&mut moved, "name", "\"Mine\"".into());
                assert_eq!(p.own(c, piece, &text(&moved)).as_deref(), Some("{\"name\":\"Mine\"}"));
            }
        }
        // (moved by hand: laid out again it is where it was put)
        let c = r#"{"id":"c","prefab":"row","x":3,"y":4,"turn":0.5}"#;
        let mut r = p.lay(c, &mut Said::default()).into_iter().find(|e| get(&e.1, "id") == Some("\"c~b~p1\"")).unwrap().1;
        put(&mut r, "x", "50".into());
        let own = p.own(c, "b~p1", &text(&r)).unwrap();
        let again = p.lay(&format!("{},\"changes\":{{\"b~p1\":{own}}}}}", &c[..c.len() - 1]), &mut Said::default());
        let x = num(&again.iter().find(|e| get(&e.1, "id") == Some("\"c~b~p1\"")).unwrap().1, "x", 0.0);
        assert!((x - 50.0).abs() < 0.02, "{x}");
    }
    #[test]
    fn an_inner_copy_moved_takes_its_pieces_along() {
        let c = r#"{"id":"c","prefab":"row","x":0,"y":0,"turn":0,"changes":{"b":{"x":50}},"added":[{"id":"own","list":"assets","rec":{"asset":"kit/chair","x":2,"y":2}}]}"#;
        let mut p = Prefabs::new(M);
        let l = p.lay(c, &mut Said::default());
        let of = |id: &str| l.iter().find(|e| get(&e.1, "id") == Some(&format!("\"{id}\""))).map(|e| e.1.clone()).unwrap();
        assert_eq!((get(&of("c~b~p1"), "x"), get(&of("c~a~p1"), "x"), get(&of("c~own"), "x")), (Some("51"), Some("1"), Some("2")));
        assert_eq!(p.own(c, "b~p1", &text(&of("c~b~p1"))), None);
        assert_eq!(p.own(c, "b", &text(&of("c~b"))).as_deref(), Some("{\"x\":50}"));
    }
    #[test]
    fn never_within_itself() {
        let p = Prefabs::new(M);
        assert!(p.loops("stall", "row") && p.loops("row", "row") && !p.loops("row", "blue"));
        let mut s = Said::default();
        let l = Prefabs::new(r#"{"a":{"pieces":[{"id":"x","list":"copies","rec":{"prefab":"a","x":1,"y":0}}]},"b":{"base":"b"}}"#).lay(r#"{"id":"c","prefab":"a","x":0,"y":0}"#, &mut s);
        assert!(l.iter().all(|e| e.0 == "copies") && s.bad.len() == 1);
        let mut s = Said::default();
        Prefabs::new(r#"{"b":{"base":"b"}}"#).lay(r#"{"id":"c","prefab":"b","x":0,"y":0}"#, &mut s);
        assert_eq!(s.bad.len(), 1);
    }
    #[test]
    fn a_thing_made_a_piece() {
        let c = r#"{"id":"c","x":10,"y":5,"turn":1,"size":1,"g":2}"#;
        let was = r#"{"asset":"kit/table","x":12,"y":6,"dz":0,"turn":1.25,"scale":[1,1,1]}"#;
        let there = Prefabs::there(c, "assets", &Prefabs::local(c, "assets", was));
        assert!(near(&there, was), "{there}");
    }
}
