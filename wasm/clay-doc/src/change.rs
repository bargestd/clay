//! A change is one part of the file: at most three steps in ("blocks", "43,9", "kerbs"), a thing of a list by its own id
//! ("bridges", id=city-12), never by its place in the list, which moves. Two sets of changes clash only where they give one
//! part different values. (Until 31 Dec 2026 this was src/data/changes.ts: tools/editor/changescheck.mjs holds it.)
use crate::tree::*;
use std::collections::{HashMap, HashSet};
use std::sync::Arc;

#[derive(Clone, Debug, PartialEq)]
pub enum Step { Key(Arc<str>), Thing { by: Arc<str>, id: Arc<str> } }
#[derive(Clone, Debug)]
pub struct Change {
    pub path: Vec<Step>,
    pub was: Option<N>,
    pub now: Option<N>,
    /** a thing new to a list: what it comes after (None: the first). One taken out: what it came after, of those that stay */
    pub after: Option<Arc<str>>,
    /** how many of the things it sits in are there only while they hold something: made with it, gone with the last of it */
    pub bare: u8,
}

pub fn path_text(path: &[Step], out: &mut String) {
    out.push('[');
    for (i, s) in path.iter().enumerate() {
        if i > 0 { out.push(','); }
        match s { Step::Key(k) => out.push_str(k), Step::Thing { by, id } => { out.push_str("{\"by\":"); out.push_str(by); out.push_str(",\"id\":"); out.push_str(id); out.push('}'); } }
    }
    out.push(']');
}
pub fn path_of(t: &str) -> Vec<Step> {
    items(t).unwrap_or_default().into_iter().map(|s| match entries(s) {
        None => Step::Key(s.into()),
        Some(e) => { let f = |k: &str| e.iter().find(|x| x.0 == k).map_or("null", |x| x.1); Step::Thing { by: f("\"by\"").into(), id: f("\"id\"").into() } }
    }).collect()
}
/** how many levels are told apart under a path */
pub fn open_at(path: &[Step]) -> usize {
    match path.first() { Some(Step::Key(k)) => deep(k).saturating_sub(path.len()), _ => 0 }
}
pub fn value_at(path: &[Step], t: &str) -> Node { if path.is_empty() { parse_file(t) } else { parse(t, open_at(path)) } }

/** `whole`: with what an operation keeps beside it (`bare`, and where a thing taken out was) */
pub fn changes_text(l: &[Change], whole: bool) -> String {
    let mut o = String::from("[");
    for (i, c) in l.iter().enumerate() {
        if i > 0 { o.push(','); }
        o.push_str("{\"path\":"); path_text(&c.path, &mut o);
        if let Some(w) = &c.was { o.push_str(",\"was\":"); w.text(&mut o); }
        if let Some(n) = &c.now { o.push_str(",\"now\":"); n.text(&mut o); }
        if let (Some(a), true) = (&c.after, whole || c.now.is_some()) { o.push_str(",\"after\":"); o.push_str(a); }
        if whole && c.bare > 0 { o.push_str(",\"bare\":"); o.push_str(&c.bare.to_string()); }
        o.push('}');
    }
    o.push(']');
    o
}
pub fn changes_of(t: &str) -> Vec<Change> {
    items(t).unwrap_or_default().into_iter().filter_map(entries).map(|e| {
        let f = |k: &str| e.iter().find(|x| x.0 == k).map(|x| x.1);
        let path = path_of(f("\"path\"").unwrap_or("[]"));
        let v = |k: &str| f(k).map(|t| Arc::new(value_at(&path, t)));
        Change { was: v("\"was\""), now: v("\"now\""), after: f("\"after\"").map(|a| a.into()), bare: f("\"bare\"").and_then(|b| b.parse().ok()).unwrap_or(0), path }
    }).collect()
}

/** what `b` has that `a` has not. `fine`: a list or an object that is not there is an empty one, so its things are changes
 *  of their own (somebody else's thing in the same list is then never part of a change of yours) */
pub fn diff(a: Option<&N>, b: Option<&N>, path: &mut Vec<Step>, fine: bool, out: &mut Vec<Change>) { walk(a, b, path, fine, 0, out) }

fn walk(a: Option<&N>, b: Option<&N>, path: &mut Vec<Step>, fine: bool, bare: u8, out: &mut Vec<Change>) {
    if same_opt(a, b) { return; }
    let open = path.is_empty() || open_at(path) > 0;
    let (no_obj, no_list) = (Arc::new(Node::Obj(vec![])), Arc::new(Node::List(vec![])));
    // (nothing against something, told apart finely: against an empty one of its kind)
    let against = |n: &N| match &**n { Node::Obj(e) if !e.is_empty() => Some(no_obj.clone()), Node::List(l) if !l.is_empty() && key_of(&[l]).is_some() => Some(no_list.clone()), _ => None };
    let (mut ea, mut eb, mut bare_in) = (a.cloned(), b.cloned(), 0);
    if fine && open && !path.is_empty() {
        match (a, b) {
            (None, Some(n)) => if let Some(e) = against(n) { ea = Some(e); bare_in = bare + 1; },
            (Some(n), None) => if let Some(e) = against(n) { eb = Some(e); bare_in = bare + 1; },
            _ => {}
        }
    }
    if let (true, Some(x), Some(y)) = (open, &ea, &eb) {
        match (&**x, &**y) {
            (Node::Obj(p), Node::Obj(q)) => {
                let (mp, mq): (HashMap<&str, &N>, HashMap<&str, &N>) = (p.iter().map(|e| (&*e.0, &e.1)).collect(), q.iter().map(|e| (&*e.0, &e.1)).collect());
                for k in p.iter().map(|e| &e.0).chain(q.iter().map(|e| &e.0).filter(|k| !mp.contains_key(&***k))) {
                    path.push(Step::Key(k.clone()));
                    walk(mp.get(&**k).copied(), mq.get(&**k).copied(), path, fine, bare_in, out);
                    path.pop();
                }
                return;
            }
            (Node::List(p), Node::List(q)) => if let Some(by) = key_of(&[p, q]) {
                let ids = |l: &Vec<N>| -> Vec<Arc<str>> { l.iter().map(|n| n.field(by).unwrap().into()).collect() };
                let (ia, ib) = (ids(p), ids(q));
                let had: HashMap<&str, usize> = ia.iter().enumerate().map(|(i, k)| (&**k, i)).collect();
                let has: HashSet<&str> = ib.iter().map(|k| &**k).collect();
                let stay: Vec<usize> = ib.iter().filter_map(|k| had.get(&**k).copied()).collect();
                // (put in another order: the list as a whole)
                if stay.windows(2).all(|w| w[0] < w[1]) {
                    let step = |id: &Arc<str>| Step::Thing { by: by.into(), id: id.clone() };
                    let mut last: Option<Arc<str>> = None;
                    for (i, id) in ia.iter().enumerate() {
                        if has.contains(&**id) { last = Some(id.clone()); continue; }
                        path.push(step(id));
                        out.push(Change { path: path.clone(), was: Some(p[i].clone()), now: None, after: last.clone(), bare: bare_in });
                        path.pop();
                    }
                    for (i, id) in ib.iter().enumerate() {
                        path.push(step(id));
                        match had.get(&**id) {
                            None => out.push(Change { path: path.clone(), was: None, now: Some(q[i].clone()), after: (i > 0).then(|| ib[i - 1].clone()), bare: bare_in }),
                            Some(&at) => if !same(&p[at], &q[i]) { out.push(Change { path: path.clone(), was: Some(p[at].clone()), now: Some(q[i].clone()), after: None, bare: 0 }) },
                        }
                        path.pop();
                    }
                    return;
                }
            },
            _ => {}
        }
    }
    out.push(Change { path: path.clone(), was: a.cloned(), now: b.cloned(), after: None, bare });
}

/** one of them is in the other, or they are the same part */
pub fn touch(a: &[Step], b: &[Step]) -> bool { let n = a.len().min(b.len()); a[..n] == b[..n] }

/** a part's value (None: not there) */
pub fn part<'a>(root: &'a N, path: &[Step]) -> Option<&'a N> {
    let mut v = root;
    for s in path {
        v = match (s, &**v) {
            (Step::Key(k), Node::Obj(_)) => v.get(k)?,
            (Step::Thing { by, id }, Node::List(l)) => l.iter().find(|n| n.field(by).as_deref() == Some(id))?,
            _ => return None,
        };
    }
    Some(v)
}

/** `theirs` has changed the same part, to something else. (What a change sits in was there when it was made, or the change
 *  would be that whole thing: gone from `theirs`, it was taken out there, and that is a clash too) */
pub fn clashes(c: &Change, theirs: &N) -> bool {
    let t = part(theirs, &c.path);
    if same_opt(t, c.now.as_ref()) { return false; }
    !same_opt(t, c.was.as_ref()) || (c.path.len() > 1 && part(theirs, &c.path[..c.path.len() - 1]).is_none())
}

/** one part set to `now` (None: taken out), with what it sits in made where it is missing */
pub fn lay(root: &mut N, path: &[Step], now: Option<&N>, after: Option<&Arc<str>>, bare: u8) {
    let Some((s, rest)) = path.split_first() else { if let Some(n) = now { *root = n.clone(); } return };
    let kind = matches!((s, &**root), (Step::Key(_), Node::Obj(_)) | (Step::Thing { .. }, Node::List(_)));
    // (one level copied, its things shared)
    let mut me = match (&**root, s) {
        (Node::Obj(e), _) if kind => Node::Obj(e.clone()),
        (Node::List(l), _) if kind => Node::List(l.clone()),
        (_, Step::Key(_)) => Node::Obj(vec![]),
        _ => Node::List(vec![]),
    };
    match (&mut me, s) {
        (Node::Obj(e), Step::Key(k)) => {
            let at = e.iter().position(|x| x.0 == *k);
            if rest.is_empty() {
                match (now, at) { (Some(n), _) => set_key(e, k, n.clone()), (None, Some(i)) => { e.remove(i); } (None, None) => return }
            } else {
                // (taking a part out of what is gone: nothing to do)
                if at.is_none() && now.is_none() { return; }
                let mut v = at.map(|i| e[i].1.clone()).unwrap_or_else(|| Arc::new(Node::Obj(vec![])));
                lay(&mut v, rest, now, after, bare);
                match at { Some(i) if now.is_none() && rest.len() <= bare as usize && v.empty() => { e.remove(i); } _ => set_key(e, k, v) }
            }
        }
        (Node::List(l), Step::Thing { by, id }) => {
            let find = |l: &Vec<N>, id: &str| l.iter().position(|n| n.field(by).as_deref() == Some(id));
            let at = find(l, id);
            if rest.is_empty() {
                match (now, at) {
                    (Some(n), Some(i)) => l[i] = n.clone(),
                    (None, Some(i)) => { l.remove(i); }
                    (None, None) => return,
                    (Some(n), None) => { let to = match after { None => 0, Some(a) => find(l, a).map_or(l.len(), |i| i + 1) }; l.insert(to, n.clone()); }
                }
            } else {
                let Some(i) = at else { return };
                lay(&mut l[i], rest, now, after, bare);
            }
        }
        _ => unreachable!(),
    }
    *root = Arc::new(me);
}
