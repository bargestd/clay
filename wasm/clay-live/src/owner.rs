//! What must be held to make a change. A thing that stands in one place belongs to the block it stands in; a thing with a line or an
//! outline (a road, a bridge, a power line, an area) owns itself, and so does everything that stands nowhere (a setting, a table's
//! row). It is told from the thing's own fields, so a new kind of thing needs no word here.
use clay_doc::change::*;
use clay_doc::tree::*;
use std::collections::BTreeSet;

/** the project's blocks: the corner they are counted from (m), how large one is, and how many */
#[derive(Clone, Copy, Debug)]
pub struct Grid { pub x0: f64, pub y0: f64, pub size: f64, pub nx: i32, pub ny: i32 }
impl Grid {
    /** a project's own: `nx` by `ny` round the middle */
    pub fn round_middle(size: f64, nx: i32, ny: i32) -> Grid { Grid { x0: -size * nx as f64 / 2.0, y0: -size * ny as f64 / 2.0, size, nx, ny } }
    pub fn block(&self, x: f64, y: f64) -> Option<String> {
        let (i, j) = (((x - self.x0) / self.size).floor(), ((y - self.y0) / self.size).floor());
        (i >= 0.0 && j >= 0.0 && i < self.nx as f64 && j < self.ny as f64).then(|| format!("block:{},{}", i as i32, j as i32))
    }
    /** the blocks a line goes through, in steps of an eighth of a block: a corner cut by less is not going into it */
    fn along(&self, l: &[(f64, f64)], out: &mut BTreeSet<String>) {
        // (a line cannot make this walk for ever: longer than the grid is across, it is taken in longer steps)
        for w in l.windows(2) {
            let (dx, dy) = (w[1].0 - w[0].0, w[1].1 - w[0].1);
            let n = (dx.hypot(dy) / (self.size / 8.0)).ceil().clamp(1.0, 4096.0) as usize;
            for i in 0..=n { let t = i as f64 / n as f64; out.extend(self.block(w[0].0 + dx * t, w[0].1 + dy * t)); }
        }
        if let [p] = l { out.extend(self.block(p.0, p.1)); }
    }
}

fn number(t: &str) -> Option<f64> { t.parse::<f64>().ok().filter(|n| n.is_finite()) }
fn pair(t: &str) -> Option<(f64, f64)> {
    if let Some(l) = items(t) { return Some((number(l.first()?)?, number(l.get(1)?)?)); }
    let e = entries(t)?;
    let f = |k: &str| e.iter().find(|x| x.0 == k).and_then(|x| number(x.1));
    Some((f("\"x\"")?, f("\"y\"")?))
}
/** a thing's line, by whichever name it has */
fn line(n: &N) -> Option<Vec<(f64, f64)>> {
    ["\"pts\"", "\"nodes\"", "\"ring\"", "\"points\""].iter().find_map(|k| Some(items(&n.field(k)?)?.into_iter().filter_map(pair).collect()))
}
fn place(n: &N) -> Option<(f64, f64)> {
    let f = |k: &str| n.field(k).and_then(|t| number(&t));
    f("\"x\"").zip(f("\"y\"")).or_else(|| n.field("\"at\"").and_then(|t| pair(&t)))
}
fn bare(k: &str) -> &str { k.strip_prefix('"').and_then(|k| k.strip_suffix('"')).unwrap_or(k) }
fn name(s: &Step) -> &str { bare(match s { Step::Key(k) => k, Step::Thing { id, .. } => id }) }

/** each change goes into the kind of thing its path says, and the three parts every world has stay what they are */
pub fn fits(before: &N, l: &[Change]) -> bool {
    let mut n = before.clone();
    for c in l {
        for i in 0..c.path.len() {
            if let Some(at) = part(&n, &c.path[..i]) { if !matches!((&c.path[i], &**at), (Step::Key(_), Node::Obj(_)) | (Step::Thing { .. }, Node::List(_))) { return false; } }
        }
        // (a thing keeps the id it is found by)
        if let (Some(Step::Thing { by, id }), Some(v)) = (c.path.last(), &c.now) { if v.field(by).as_deref() != Some(id) { return false; } }
        lay(&mut n, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare);
    }
    ["\"settings\"", "\"blocks\"", "\"landmarks\""].iter().all(|k| before.get(k).is_none() || n.get(k).is_some_and(|v| matches!(&**v, Node::Obj(_))))
}

/** what a set of changes asks for */
#[derive(Default, Debug, PartialEq)]
pub struct Asks {
    /** to be held by whoever makes them: "block:43,9", "bridges:city-12", "settings:sky" */
    pub keys: BTreeSet<String>,
    /** blocks a line goes into that it was not in before */
    pub into: BTreeSet<String>,
}

pub fn asks(grid: &Grid, before: &N, l: &[Change]) -> Asks {
    let mut after = before.clone();
    for c in l { lay(&mut after, &c.path, c.now.as_ref(), c.after.as_ref(), c.bare); }
    let mut out = Asks::default();
    for c in l {
        if c.path.len() > 1 { thing(grid, before, &after, &c.path[..2], &mut out); continue; }
        // (a whole part of the file given at once: each thing in it that differs; put in another order, the list itself)
        let (mut each, had) = (vec![], out.keys.len());
        diff(part(before, &c.path), part(&after, &c.path), &mut c.path.clone(), true, &mut each);
        for e in each.iter().filter(|e| e.path.len() > 1) { thing(grid, before, &after, &e.path[..2], &mut out); }
        if each.iter().any(|e| e.path.len() < 2) || out.keys.len() == had { out.keys.insert(format!("all:{}", c.path.first().map_or("", |s| name(s)))); }
    }
    out
}
fn thing(grid: &Grid, before: &N, after: &N, path: &[Step], out: &mut Asks) {
    let (top, id) = (name(&path[0]), name(&path[1]));
    if top == "blocks" { out.keys.insert(format!("block:{id}")); return; }
    let (was, now) = (part(before, path), part(after, path));
    let own = || format!("{top}:{id}");
    let (la, lb) = (was.and_then(line), now.and_then(line));
    if la.is_some() || lb.is_some() {
        out.keys.insert(own());
        let (mut a, mut b) = (BTreeSet::new(), BTreeSet::new());
        grid.along(&la.unwrap_or_default(), &mut a);
        grid.along(&lb.unwrap_or_default(), &mut b);
        out.into.extend(b.difference(&a).cloned());
        return;
    }
    // (moved from one block to another: both)
    let at: Vec<_> = [was, now].into_iter().flatten().map(|n| place(n).and_then(|p| grid.block(p.0, p.1)).unwrap_or_else(own)).collect();
    if at.is_empty() { out.keys.insert(own()); } else { out.keys.extend(at); }
}
