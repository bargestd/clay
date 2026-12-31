//! The file as a tree, open only as deep as a change is told apart (at most three steps in: `deep`); below that a value is
//! its JSON text, as JSON.stringify writes it. So a world of 3.5 MB is about 3.5 MB here, two copies of it share every part
//! neither changed, and the text that comes out is the text that went in.
use std::collections::HashMap;
use std::sync::Arc;

#[derive(Debug)]
pub enum Node {
    /** keys as they are in the text, with their quotes */
    Obj(Vec<(Arc<str>, Arc<Node>)>),
    List(Vec<Arc<Node>>),
    Leaf(Box<str>),
}
pub type N = Arc<Node>;

/** how far in a change is told apart, by the file's own part: a setting of a row, a part of a block, one light and one group are three steps in;
 *  anything else is a thing as a whole (a landmark moved one way by one and another way by another must not end up with
 *  one's x and the other's y) */
pub fn deep(top: &str) -> usize {
    match top { "\"settings\"" | "\"blocks\"" | "\"paths\"" | "\"lights\"" | "\"layers\"" => 3, _ => 2 }
}

// ------------------------------------------------------------------ text
/** where the value that starts at `i` ends (one past it). The text is JSON.stringify's: valid, with no spaces */
fn end_of(t: &[u8], mut i: usize) -> usize {
    let mut depth = 0usize;
    loop {
        match t[i] {
            b'"' => { i = end_of_string(t, i); if depth == 0 { return i; } }
            b'{' | b'[' => { depth += 1; i += 1; }
            b'}' | b']' => { depth -= 1; i += 1; if depth == 0 { return i; } }
            _ if depth == 0 => {
                while i < t.len() && !matches!(t[i], b',' | b'}' | b']') { i += 1; }
                return i;
            }
            _ => i += 1,
        }
    }
}
fn end_of_string(t: &[u8], mut i: usize) -> usize {
    i += 1;
    loop {
        match t[i] { b'\\' => i += 2, b'"' => return i + 1, _ => i += 1 }
    }
}
/** an object's keys and values, or None where it is not one */
pub fn entries(t: &str) -> Option<Vec<(&str, &str)>> {
    let b = t.as_bytes();
    if b.first() != Some(&b'{') { return None; }
    let (mut i, mut out) = (1, vec![]);
    while b[i] != b'}' {
        if b[i] == b',' { i += 1; }
        let k = end_of_string(b, i);
        let e = end_of(b, k + 1);
        out.push((&t[i..k], &t[k + 1..e]));
        i = e;
    }
    Some(out)
}
/** a list's things, or None where it is not one */
pub fn items(t: &str) -> Option<Vec<&str>> {
    let b = t.as_bytes();
    if b.first() != Some(&b'[') { return None; }
    let (mut i, mut out) = (1, vec![]);
    while b[i] != b']' {
        if b[i] == b',' { i += 1; }
        let e = end_of(b, i);
        out.push(&t[i..e]);
        i = e;
    }
    Some(out)
}

/** two values the same: keys in any order */
fn same_text(a: &str, b: &str) -> bool {
    if a == b { return true; }
    if let (Some(p), Some(q)) = (items(a), items(b)) {
        return p.len() == q.len() && p.iter().zip(&q).all(|(x, y)| same_text(x, y));
    }
    let (Some(p), Some(q)) = (entries(a), entries(b)) else { return false };
    if p.len() != q.len() { return false; }
    if p.iter().zip(&q).all(|(x, y)| x.0 == y.0) { return p.iter().zip(&q).all(|(x, y)| same_text(x.1, y.1)); }
    let m: HashMap<&str, &str> = q.into_iter().collect();
    p.iter().all(|(k, v)| m.get(k).is_some_and(|w| same_text(v, w)))
}

// ------------------------------------------------------------------ the tree
/** `open`: how many more levels are told apart from here */
pub fn parse(t: &str, open: usize) -> Node {
    if open > 0 {
        if let Some(e) = entries(t) { return Node::Obj(e.into_iter().map(|(k, v)| (k.into(), Arc::new(parse(v, open - 1)))).collect()); }
        if let Some(l) = items(t) { return Node::List(l.into_iter().map(|v| Arc::new(parse(v, open - 1))).collect()); }
    }
    Node::Leaf(t.into())
}
/** a whole file */
pub fn parse_file(t: &str) -> Node {
    match entries(t) {
        Some(e) => Node::Obj(e.into_iter().map(|(k, v)| (k.into(), Arc::new(parse(v, deep(k) - 1)))).collect()),
        None => Node::Leaf(t.into()),
    }
}

impl Node {
    pub fn text(&self, out: &mut String) {
        match self {
            Node::Leaf(t) => out.push_str(t),
            Node::Obj(e) => {
                out.push('{');
                for (i, (k, v)) in e.iter().enumerate() { if i > 0 { out.push(','); } out.push_str(k); out.push(':'); v.text(out); }
                out.push('}');
            }
            Node::List(l) => {
                out.push('[');
                for (i, v) in l.iter().enumerate() { if i > 0 { out.push(','); } v.text(out); }
                out.push(']');
            }
        }
    }
    /** its text is the start of this one: what comes after it (most of what is written again is as it was, and is only held against it) */
    pub fn strip<'a>(&self, t: &'a str) -> Option<&'a str> {
        match self {
            Node::Leaf(x) => t.strip_prefix(&**x),
            Node::Obj(e) => {
                let mut t = t.strip_prefix('{')?;
                for (i, (k, v)) in e.iter().enumerate() { if i > 0 { t = t.strip_prefix(',')?; } t = v.strip(t.strip_prefix(&**k)?.strip_prefix(':')?)?; }
                t.strip_prefix('}')
            }
            Node::List(l) => {
                let mut t = t.strip_prefix('[')?;
                for (i, v) in l.iter().enumerate() { if i > 0 { t = t.strip_prefix(',')?; } t = v.strip(t)?; }
                t.strip_prefix(']')
            }
        }
    }
    pub fn string(&self) -> String { let mut s = String::new(); self.text(&mut s); s }
    pub fn empty(&self) -> bool { match self { Node::Obj(e) => e.is_empty(), Node::List(l) => l.is_empty(), Node::Leaf(_) => false } }
    /** about how much it holds (bytes) */
    pub fn size(&self) -> usize {
        match self { Node::Leaf(t) => t.len(), Node::Obj(e) => e.iter().map(|(k, v)| k.len() + v.size()).sum(), Node::List(l) => l.iter().map(|v| v.size()).sum() }
    }
    pub fn get(&self, key: &str) -> Option<&N> { match self { Node::Obj(e) => e.iter().find(|x| &*x.0 == key).map(|x| &x.1), _ => None } }
    /** a field of a thing, as text */
    pub fn field(&self, key: &str) -> Option<String> {
        match self {
            Node::Obj(_) => self.get(key).map(|n| n.string()),
            Node::Leaf(t) => entries(t)?.into_iter().find(|x| x.0 == key).map(|x| x.1.into()),
            Node::List(_) => None,
        }
    }
}

pub fn same(a: &N, b: &N) -> bool {
    if Arc::ptr_eq(a, b) { return true; }
    match (&**a, &**b) {
        (Node::Leaf(x), Node::Leaf(y)) => same_text(x, y),
        (Node::List(x), Node::List(y)) => x.len() == y.len() && x.iter().zip(y).all(|(p, q)| same(p, q)),
        (Node::Obj(x), Node::Obj(y)) => x.len() == y.len() && (
            if x.iter().zip(y).all(|(p, q)| p.0 == q.0) { x.iter().zip(y).all(|(p, q)| same(&p.1, &q.1)) }
            else { let m: HashMap<&str, &N> = y.iter().map(|e| (&*e.0, &e.1)).collect(); x.iter().all(|(k, v)| m.get(&**k).is_some_and(|w| same(v, w))) }),
        (Node::Leaf(_), _) | (_, Node::Leaf(_)) => same_text(&a.string(), &b.string()),
        _ => false,
    }
}
pub fn same_opt(a: Option<&N>, b: Option<&N>) -> bool { match (a, b) { (None, None) => true, (Some(a), Some(b)) => same(a, b), _ => false } }

/** `new` with every part that is as it was in `old` shared with it */
pub fn graft(old: &N, new: Node) -> N {
    match (&**old, new) {
        (Node::Leaf(a), Node::Leaf(b)) if *a == b => old.clone(),
        (Node::Obj(a), Node::Obj(b)) => {
            let at: HashMap<&str, &N> = if a.len() == b.len() && a.iter().zip(&b).all(|(p, q)| p.0 == q.0) { HashMap::new() } else { a.iter().map(|e| (&*e.0, &e.1)).collect() };
            let mut all = a.len() == b.len();
            let e: Vec<_> = b.into_iter().enumerate().map(|(i, (k, v))| {
                let was = if at.is_empty() { a.get(i).map(|e| &e.1) } else { at.get(&*k).copied() };
                let v = match was { Some(w) => graft(w, Arc::into_inner(v).unwrap()), None => v };
                all = all && a[i].0 == k && Arc::ptr_eq(&a[i].1, &v);
                (k, v)
            }).collect();
            if all { old.clone() } else { Arc::new(Node::Obj(e)) }
        }
        (Node::List(a), Node::List(b)) => {
            // (the things of a list are found by their own ids: one put in at the front moves every place)
            let by = key_of(&[a, &b]);
            let at: Option<HashMap<String, &N>> = by.map(|by| a.iter().map(|n| (n.field(by).unwrap(), n)).collect());
            let mut all = a.len() == b.len();
            let l: Vec<N> = b.into_iter().enumerate().map(|(i, v)| {
                let was = match (&at, by) { (Some(m), Some(by)) => m.get(&v.field(by).unwrap()).copied(), _ => a.get(i) };
                let v = match was { Some(w) => graft(w, Arc::into_inner(v).unwrap()), None => v };
                all = all && Arc::ptr_eq(&a[i], &v);
                v
            }).collect();
            if all { old.clone() } else { Arc::new(Node::List(l)) }
        }
        (_, n) => Arc::new(n),
    }
}

/** what tells the things of these lists apart: every one has it and no two in a list share it (None: nothing does) */
pub fn key_of(lists: &[&Vec<N>]) -> Option<&'static str> {
    ["\"id\"", "\"way\"", "\"node\""].into_iter().find(|by| lists.iter().all(|l| {
        let mut seen = std::collections::HashSet::new();
        l.iter().all(|n| n.field(by).is_some_and(|v| matches!(v.as_bytes()[0], b'"' | b'-' | b'0'..=b'9') && seen.insert(v)))
    }))
}

/** a whole number as a key: JavaScript keeps those first in an object, in order of size */
fn index(k: &str) -> Option<u32> {
    let k = &k[1..k.len() - 1];
    if k.is_empty() || k.len() > 10 || (k.len() > 1 && k.starts_with('0')) || !k.bytes().all(|c| c.is_ascii_digit()) { return None; }
    k.parse::<u32>().ok().filter(|n| *n != u32::MAX)
}
/** a key set as JavaScript sets it: in its place if it has one, else where a new one goes */
pub fn set_key(e: &mut Vec<(Arc<str>, N)>, k: &Arc<str>, v: N) {
    if let Some(x) = e.iter_mut().find(|x| x.0 == *k) { x.1 = v; return; }
    let at = match index(k) { Some(n) => e.iter().position(|x| index(&x.0).is_none_or(|m| m > n)).unwrap_or(e.len()), None => e.len() };
    e.insert(at, (k.clone(), v));
}

// ------------------------------------------------------------------ the text of the file
/** the value as JSON.stringify(value, null, 1) writes it, `depth` levels in */
pub fn pretty(t: &str, mut depth: usize, out: &mut String) {
    let b = t.as_bytes();
    let line = |out: &mut String, d: usize| { out.push('\n'); for _ in 0..d { out.push(' '); } };
    let (mut i, mut from) = (0, 0);
    while i < b.len() {
        match b[i] {
            b'"' => { i = end_of_string(b, i); continue; }
            b'{' | b'[' => {
                out.push_str(&t[from..=i]);
                if matches!(b[i + 1], b'}' | b']') { i += 1; out.push(b[i] as char); } else { depth += 1; line(out, depth); }
                from = i + 1;
            }
            b'}' | b']' => { out.push_str(&t[from..i]); depth -= 1; line(out, depth); out.push(b[i] as char); from = i + 1; }
            b',' => { out.push_str(&t[from..=i]); line(out, depth); from = i + 1; }
            b':' => { out.push_str(&t[from..=i]); out.push(' '); from = i + 1; }
            _ => {}
        }
        i += 1;
    }
    out.push_str(&t[from..]);
}

/** `n` with the things of its lists in the order `like` has them, `open` levels in; what only `n` has stays after what it was after */
pub fn align(like: &N, n: &N, open: usize) -> N {
    if Arc::ptr_eq(like, n) || open == 0 { return n.clone(); }
    match (&**like, &**n) {
        (Node::Obj(a), Node::Obj(b)) => Arc::new(Node::Obj(b.iter().map(|(k, v)| (k.clone(), a.iter().find(|x| x.0 == *k).map_or_else(|| v.clone(), |x| align(&x.1, v, open - 1)))).collect())),
        (Node::List(a), Node::List(b)) => {
            let Some(by) = key_of(&[a, b]) else { return n.clone() };
            let place: std::collections::HashMap<String, usize> = a.iter().enumerate().map(|(i, x)| (x.field(by).unwrap(), i + 1)).collect();
            let mut last = 0;
            let mut l: Vec<(usize, bool, &N)> = b.iter().map(|x| match place.get(&x.field(by).unwrap()) { Some(i) => { last = *i; (last, false, x) } None => (last, true, x) }).collect();
            if l.windows(2).all(|w| (w[0].0, w[0].1) <= (w[1].0, w[1].1)) { return n.clone(); }
            l.sort_by_key(|x| (x.0, x.1));
            Arc::new(Node::List(l.into_iter().map(|x| x.2.clone()).collect()))
        }
        _ => n.clone(),
    }
}
