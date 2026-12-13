//! A garment level (Phase H5, ADR-0024): the garment cut to a level's triangle count by half-edge collapses ordered by
//! quadric error, on the file's own UVs. These are the remesh tool's Keep UVs rules (its `docs/keep-uvs.md`), done as
//! half-edge collapses: every vertex left is one of the file's, at its place, with its own UVs. A level's vertices are a
//! subset of the editor's, and nothing is interpolated.
//!
//! Each triangle corner carries a wedge: its vertex, its UV and its triangle's key (material and rigid group). A
//! vertex's kind is set once, from the original:
//!
//!   Inside   one wedge, a closed fan: may go into any neighbour
//!   Opening  one wedge, two open edges: only into the next vertex along its opening
//!   Seam     two wedges, two seam edges (UV, material or group): only along its seam, each wedge into its own side's
//!   Fixed    anything else (seams meeting, a seam at an opening, an edge on three triangles, a pinch): never
//!
//! A collapse is refused when:
//!   - a wedge of the dropped vertex maps to none, or two, of the kept vertex's;
//!   - the link condition fails;
//!   - a triangle would turn over in space or in UV, or get thin;
//!   - an opening would go below `MIN_LOOP` edges, or a piece below `MIN_PIECE` triangles.
//!
//! Open edges, seam edges and creases (`CREASE_DEG`) add planes to the quadrics, so they hold their line. When the queue
//! runs dry short of the target, it is filled again from every edge left, until a pass makes no progress.

use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};

/// an opening keeps at least this many edges
pub const MIN_LOOP: usize = 8;
/// a separate piece (a button, an eyelet) keeps at least this many triangles
pub const MIN_PIECE: usize = 8;
/// edges whose faces meet at more than this (degrees) hold their line
pub const CREASE_DEG: f64 = 40.0;
/// an open, seam or crease edge's plane weight, over its length squared (a face's is its area)
const EDGE_WEIGHT: f64 = 16.0;
/// a triangle's quality (4√3·area / Σ edge²: 1 equilateral) may not fall below this, unless it already was
const THIN: f64 = 0.08;
/// a turned triangle's normal must stay within this cosine of its old one
const TURN_COS: f64 = 0.3;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Inside,
    Opening,
    Seam,
    Fixed,
}

/// a level cut: the triangles left (the original vertices' ids), each corner's source corner (3 × the original triangle +
/// its corner, whose UV and key it keeps), and what was done
#[derive(Clone, Debug, Default)]
pub struct Level {
    pub tris: Vec<[u32; 3]>,
    pub corner: Vec<[u32; 3]>,
    pub collapses: usize,
    pub refused: usize,
    pub passes: usize,
}

type Q = [f64; 10];

fn plane(q: &mut Q, n: [f64; 3], d: f64, w: f64) {
    let (a, b, c) = (n[0], n[1], n[2]);
    let e = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for i in 0..10 {
        q[i] += w * e[i];
    }
}

fn eval(q: &Q, p: [f64; 3]) -> f64 {
    let (x, y, z) = (p[0], p[1], p[2]);
    q[0] * x * x + 2.0 * q[1] * x * y + 2.0 * q[2] * x * z + 2.0 * q[3] * x + q[4] * y * y + 2.0 * q[5] * y * z + 2.0 * q[6] * y + q[7] * z * z + 2.0 * q[8] * z + q[9]
}

fn sub(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn norm(a: [f64; 3]) -> f64 {
    dot(a, a).sqrt()
}
fn unit(a: [f64; 3]) -> [f64; 3] {
    let l = norm(a);
    if l > 0.0 {
        [a[0] / l, a[1] / l, a[2] / l]
    } else {
        [0.0; 3]
    }
}

/// a triangle's quality: 4√3·area / Σ edge² (1 equilateral, 0 degenerate)
fn quality(a: [f64; 3], b: [f64; 3], c: [f64; 3]) -> f64 {
    let area2 = norm(cross(sub(b, a), sub(c, a)));
    let s = dot(sub(b, a), sub(b, a)) + dot(sub(c, b), sub(c, b)) + dot(sub(a, c), sub(a, c));
    if s <= 0.0 {
        0.0
    } else {
        2.0 * 3f64.sqrt() * area2 / s
    }
}

fn uv_area(a: [f32; 2], b: [f32; 2], c: [f32; 2]) -> f64 {
    ((b[0] - a[0]) as f64) * ((c[1] - a[1]) as f64) - ((c[0] - a[0]) as f64) * ((b[1] - a[1]) as f64)
}

#[derive(Clone, Copy, PartialEq, Debug)]
struct Cand {
    cost: f64,
    u: u32,
    v: u32,
    su: u32,
    sv: u32,
}
impl Eq for Cand {}
impl Ord for Cand {
    fn cmp(&self, o: &Self) -> Ordering {
        // a min-heap on the cost; ties by the ids, so the order is the same every run
        o.cost.partial_cmp(&self.cost).unwrap_or(Ordering::Equal).then_with(|| o.u.cmp(&self.u)).then_with(|| o.v.cmp(&self.v))
    }
}
impl PartialOrd for Cand {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}

struct Work {
    p: Vec<[f64; 3]>,
    tri: Vec<[u32; 3]>,
    wedge: Vec<[u32; 3]>,
    alive: Vec<bool>,
    alive_count: usize,
    vt: Vec<Vec<u32>>,
    gone: Vec<bool>,
    kind: Vec<Kind>,
    q: Vec<Q>,
    stamp: Vec<u32>,
    wuv: Vec<[f32; 2]>,
    has_uv: bool,
    loop_of: Vec<u32>,
    loop_len: Vec<usize>,
    piece_of: Vec<u32>,
    piece_tris: Vec<usize>,
}

const NONE: u32 = u32::MAX;

impl Work {
    fn corner(&self, t: u32, v: u32) -> usize {
        let tr = &self.tri[t as usize];
        if tr[0] == v {
            0
        } else if tr[1] == v {
            1
        } else {
            2
        }
    }

    fn fan(&self, u: u32) -> Vec<u32> {
        self.vt[u as usize].iter().copied().filter(|&t| self.alive[t as usize]).collect()
    }

    fn neighbours(&self, fan: &[u32], u: u32) -> Vec<u32> {
        let mut n: Vec<u32> = fan.iter().flat_map(|&t| self.tri[t as usize]).filter(|&w| w != u).collect();
        n.sort_unstable();
        n.dedup();
        n
    }

    /// the edge (u, v)'s live triangles
    fn shared(&self, fan_u: &[u32], v: u32) -> Vec<u32> {
        fan_u.iter().copied().filter(|&t| self.tri[t as usize].contains(&v)).collect()
    }

    /// whether (u, v) is a seam edge now: on two triangles whose wedge differs at either end
    fn seam_edge(&self, sh: &[u32], u: u32, v: u32) -> bool {
        if sh.len() != 2 {
            return false;
        }
        let (a, b) = (sh[0], sh[1]);
        self.wedge[a as usize][self.corner(a, u)] != self.wedge[b as usize][self.corner(b, u)] || self.wedge[a as usize][self.corner(a, v)] != self.wedge[b as usize][self.corner(b, v)]
    }

    fn cost(&self, u: u32, v: u32) -> f64 {
        let (qu, qv) = (&self.q[u as usize], &self.q[v as usize]);
        let mut s = [0.0; 10];
        for i in 0..10 {
            s[i] = qu[i] + qv[i];
        }
        eval(&s, self.p[v as usize]).max(0.0)
    }

    fn push_from(&self, heap: &mut BinaryHeap<Cand>, u: u32) {
        if self.gone[u as usize] || self.kind[u as usize] == Kind::Fixed {
            return;
        }
        let fan = self.fan(u);
        for v in self.neighbours(&fan, u) {
            heap.push(Cand { cost: self.cost(u, v), u, v, su: self.stamp[u as usize], sv: self.stamp[v as usize] });
        }
    }

    /// whether u may go into v; the wedge map if so
    fn valid(&self, u: u32, v: u32) -> Option<Vec<(u32, u32)>> {
        let (ui, vi) = (u as usize, v as usize);
        if self.gone[ui] || self.gone[vi] || u == v {
            return None;
        }
        let kind = self.kind[ui];
        if kind == Kind::Fixed {
            return None;
        }
        let fan_u = self.fan(u);
        let sh = self.shared(&fan_u, v);
        match kind {
            Kind::Opening if sh.len() != 1 => return None,
            Kind::Inside if sh.len() != 2 => return None,
            Kind::Seam if !self.seam_edge(&sh, u, v) => return None,
            _ => {}
        }
        if sh.is_empty() {
            return None;
        }
        // the link condition: u's and v's common neighbours are the edge's opposite corners
        let nu = self.neighbours(&fan_u, u);
        let fan_v = self.fan(v);
        let nv = self.neighbours(&fan_v, v);
        let common = nu.iter().filter(|w| nv.binary_search(w).is_ok()).count();
        if common != sh.len() {
            return None;
        }
        // each of u's wedges into exactly one of v's, read off the edge's triangles
        let mut map: Vec<(u32, u32)> = Vec::new();
        for &t in &sh {
            let wu = self.wedge[t as usize][self.corner(t, u)];
            let wv = self.wedge[t as usize][self.corner(t, v)];
            match map.iter().find(|m| m.0 == wu) {
                Some(m) if m.1 != wv => return None,
                Some(_) => {}
                None => map.push((wu, wv)),
            }
        }
        for &t in &fan_u {
            let wu = self.wedge[t as usize][self.corner(t, u)];
            if !map.iter().any(|m| m.0 == wu) {
                return None;
            }
        }
        // what is left of an opening and of a piece
        if kind == Kind::Opening && self.loop_of[ui] != NONE && self.loop_len[self.loop_of[ui] as usize] <= MIN_LOOP {
            return None;
        }
        if self.piece_tris[self.piece_of[ui] as usize] < MIN_PIECE + sh.len() {
            return None;
        }
        // the triangles that move: not turned over, not thin, not turned over in UV
        let pv = self.p[vi];
        for &t in &fan_u {
            if sh.contains(&t) {
                continue;
            }
            let tr = self.tri[t as usize];
            let c = self.corner(t, u);
            let a = [self.p[tr[0] as usize], self.p[tr[1] as usize], self.p[tr[2] as usize]];
            let mut b = a;
            b[c] = pv;
            let n0 = cross(sub(a[1], a[0]), sub(a[2], a[0]));
            let n1 = cross(sub(b[1], b[0]), sub(b[2], b[0]));
            if norm(n1) <= 1e-18 || dot(unit(n0), unit(n1)) < TURN_COS {
                return None;
            }
            let (q0, q1) = (quality(a[0], a[1], a[2]), quality(b[0], b[1], b[2]));
            if q1 < THIN.min(q0) {
                return None;
            }
            if self.has_uv {
                let w = self.wedge[t as usize];
                let uv0 = [self.wuv[w[0] as usize], self.wuv[w[1] as usize], self.wuv[w[2] as usize]];
                let mut uv1 = uv0;
                let to = map.iter().find(|m| m.0 == w[c]).map(|m| m.1).unwrap_or(w[c]);
                uv1[c] = self.wuv[to as usize];
                let (s0, s1) = (uv_area(uv0[0], uv0[1], uv0[2]), uv_area(uv1[0], uv1[1], uv1[2]));
                if s0.abs() > 1e-14 && (s1 * s0 <= 0.0) {
                    return None;
                }
            }
        }
        Some(map)
    }

    fn collapse(&mut self, u: u32, v: u32, map: &[(u32, u32)]) {
        let fan_u = self.fan(u);
        for &t in &fan_u {
            let ti = t as usize;
            if self.tri[ti].contains(&v) {
                self.alive[ti] = false;
                self.alive_count -= 1;
                self.piece_tris[self.piece_of[u as usize] as usize] -= 1;
            } else {
                let c = self.corner(t, u);
                self.tri[ti][c] = v;
                let w = self.wedge[ti][c];
                self.wedge[ti][c] = map.iter().find(|m| m.0 == w).map(|m| m.1).unwrap_or(w);
                self.vt[v as usize].push(t);
            }
        }
        let qu = self.q[u as usize];
        for (q, x) in self.q[v as usize].iter_mut().zip(qu) {
            *q += x;
        }
        let ui = u as usize;
        self.gone[ui] = true;
        if self.kind[ui] == Kind::Opening && self.loop_of[ui] != NONE {
            self.loop_len[self.loop_of[ui] as usize] -= 1;
        }
        self.vt[ui].clear();
        let alive = &self.alive;
        self.vt[v as usize].retain(|&t| alive[t as usize]);
        self.stamp[v as usize] += 1;
    }
}

/// `pos` 3 a vertex (welded: a cloth vertex once), `tris` the triangles, `uv` 2 a corner (3 × triangle + corner; empty:
/// none), `key` a triangle's material and rigid group (equal where they are), `target` the triangles wanted
pub fn reduce(pos: &[f32], tris: &[[u32; 3]], uv: &[f32], key: &[u32], target: usize) -> Result<Level, String> {
    let n = pos.len() / 3;
    let t = tris.len();
    if key.len() != t {
        return Err(format!("reduce: {} keys for {t} triangles", key.len()));
    }
    let has_uv = !uv.is_empty();
    if has_uv && uv.len() != 6 * t {
        return Err(format!("reduce: {} UV floats for {t} triangles", uv.len()));
    }
    if tris.iter().flatten().any(|&v| v as usize >= n) {
        return Err("reduce: an index past the vertices".into());
    }
    let p: Vec<[f64; 3]> = (0..n).map(|v| [pos[3 * v] as f64, pos[3 * v + 1] as f64, pos[3 * v + 2] as f64]).collect();
    // the wedges: (vertex, UV bits, key)
    let mut ids: HashMap<(u32, u32, u32, u32), u32> = HashMap::new();
    let mut wsrc: Vec<u32> = Vec::new();
    let mut wuv: Vec<[f32; 2]> = Vec::new();
    let mut wedge = vec![[0u32; 3]; t];
    for (ti, tr) in tris.iter().enumerate() {
        for c in 0..3 {
            let (a, b) = if has_uv { (uv[6 * ti + 2 * c], uv[6 * ti + 2 * c + 1]) } else { (0.0, 0.0) };
            let k = (tr[c], a.to_bits(), b.to_bits(), key[ti]);
            let next = wsrc.len() as u32;
            let id = *ids.entry(k).or_insert_with(|| {
                wsrc.push((3 * ti + c) as u32);
                wuv.push([a, b]);
                next
            });
            wedge[ti][c] = id;
        }
    }
    let mut vt: Vec<Vec<u32>> = vec![Vec::new(); n];
    for (ti, tr) in tris.iter().enumerate() {
        for &v in tr {
            vt[v as usize].push(ti as u32);
        }
    }
    let mut w = Work {
        p,
        tri: tris.to_vec(),
        wedge,
        alive: vec![true; t],
        alive_count: t,
        vt,
        gone: vec![false; n],
        kind: vec![Kind::Fixed; n],
        q: vec![[0.0; 10]; n],
        stamp: vec![0; n],
        wuv,
        has_uv,
        loop_of: vec![NONE; n],
        loop_len: Vec::new(),
        piece_of: vec![0; n],
        piece_tris: Vec::new(),
    };
    // the faces' planes, area-weighted
    let normals: Vec<[f64; 3]> = w.tri.iter().map(|tr| cross(sub(w.p[tr[1] as usize], w.p[tr[0] as usize]), sub(w.p[tr[2] as usize], w.p[tr[0] as usize]))).collect();
    for (ti, tr) in w.tri.iter().enumerate() {
        let area = 0.5 * norm(normals[ti]);
        let nn = unit(normals[ti]);
        let d = -dot(nn, w.p[tr[0] as usize]);
        for &v in tr {
            plane(&mut w.q[v as usize], nn, d, area);
        }
    }
    // the edges: open, seam, crease, or on three triangles; and the open edges' direction for the loops
    let mut edges: HashMap<(u32, u32), Vec<u32>> = HashMap::new();
    for (ti, tr) in w.tri.iter().enumerate() {
        for c in 0..3 {
            let (a, b) = (tr[c], tr[(c + 1) % 3]);
            edges.entry((a.min(b), a.max(b))).or_default().push(ti as u32);
        }
    }
    let mut edge_keys: Vec<&(u32, u32)> = edges.keys().collect();
    edge_keys.sort_unstable();
    let crease_cos = CREASE_DEG.to_radians().cos();
    let mut open_at = vec![0u32; n];
    let mut seam_at = vec![0u32; n];
    let mut many_at = vec![false; n];
    let mut next_open: Vec<u32> = vec![NONE; n];
    let mut lines: Vec<(u32, u32, u32)> = Vec::new(); // (a, b, a triangle on it): the edges that hold their line
    for &&(a, b) in &edge_keys {
        let ts = &edges[&(a, b)];
        match ts.len() {
            1 => {
                open_at[a as usize] += 1;
                open_at[b as usize] += 1;
                lines.push((a, b, ts[0]));
                // the boundary's direction: along the triangle's own winding
                let tr = w.tri[ts[0] as usize];
                let (x, y) = if (0..3).any(|c| tr[c] == a && tr[(c + 1) % 3] == b) { (a, b) } else { (b, a) };
                if next_open[x as usize] == NONE {
                    next_open[x as usize] = y;
                } else {
                    many_at[x as usize] = true;
                }
            }
            2 => {
                let (s, r) = (ts[0], ts[1]);
                let wa = |tt: u32, v: u32| w.wedge[tt as usize][w.corner(tt, v)];
                let seam = wa(s, a) != wa(r, a) || wa(s, b) != wa(r, b);
                if seam {
                    seam_at[a as usize] += 1;
                    seam_at[b as usize] += 1;
                    lines.push((a, b, s));
                    lines.push((a, b, r));
                } else if dot(unit(normals[s as usize]), unit(normals[r as usize])) < crease_cos {
                    lines.push((a, b, s));
                    lines.push((a, b, r));
                }
            }
            _ => {
                many_at[a as usize] = true;
                many_at[b as usize] = true;
            }
        }
    }
    for (a, b, ti) in lines {
        let (pa, pb) = (w.p[a as usize], w.p[b as usize]);
        let e = sub(pb, pa);
        let m = unit(cross(e, unit(normals[ti as usize])));
        let d = -dot(m, pa);
        let wt = EDGE_WEIGHT * dot(e, e);
        plane(&mut w.q[a as usize], m, d, wt);
        plane(&mut w.q[b as usize], m, d, wt);
    }
    // the kinds
    for v in 0..n {
        let fan = w.fan(v as u32);
        if fan.is_empty() || many_at[v] {
            w.kind[v] = Kind::Fixed;
            continue;
        }
        let mut wedges: Vec<u32> = fan.iter().map(|&tt| w.wedge[tt as usize][w.corner(tt, v as u32)]).collect();
        wedges.sort_unstable();
        wedges.dedup();
        // one fan: walk it across its shared edges
        let mut reached = vec![fan[0]];
        let mut i = 0;
        while i < reached.len() {
            let tt = reached[i];
            i += 1;
            for &o in &fan {
                if reached.contains(&o) {
                    continue;
                }
                let shared = w.tri[tt as usize].iter().filter(|&&x| x != v as u32 && w.tri[o as usize].contains(&x)).count();
                if shared > 0 {
                    reached.push(o);
                }
            }
        }
        let one = reached.len() == fan.len();
        w.kind[v] = match (wedges.len(), open_at[v], seam_at[v]) {
            (1, 0, 0) if one => Kind::Inside,
            (1, 2, 0) if one => Kind::Opening,
            (2, 0, 2) if one => Kind::Seam,
            _ => Kind::Fixed,
        };
    }
    // the openings' loops (walked along the boundary) and their lengths
    for s in 0..n {
        if next_open[s] == NONE || w.loop_of[s] != NONE || many_at[s] {
            continue;
        }
        let id = w.loop_len.len() as u32;
        let (mut v, mut len) = (s as u32, 0usize);
        loop {
            if w.loop_of[v as usize] != NONE {
                break;
            }
            w.loop_of[v as usize] = id;
            len += 1;
            let nx = next_open[v as usize];
            if nx == NONE || many_at[nx as usize] {
                break;
            }
            v = nx;
        }
        w.loop_len.push(len);
    }
    // the pieces (connected over shared vertices) and their triangle counts
    let mut parent: Vec<u32> = (0..n as u32).collect();
    fn find(parent: &mut [u32], mut x: u32) -> u32 {
        while parent[x as usize] != x {
            parent[x as usize] = parent[parent[x as usize] as usize];
            x = parent[x as usize];
        }
        x
    }
    for tr in &w.tri {
        let a = find(&mut parent, tr[0]);
        for &b in &tr[1..] {
            let r = find(&mut parent, b);
            if r != a {
                let (lo, hi) = (a.min(r), a.max(r));
                parent[hi as usize] = lo;
            }
        }
    }
    let mut piece_id: HashMap<u32, u32> = HashMap::new();
    for v in 0..n {
        let r = find(&mut parent, v as u32);
        let next = piece_id.len() as u32;
        w.piece_of[v] = *piece_id.entry(r).or_insert(next);
    }
    w.piece_tris = vec![0; piece_id.len()];
    for tr in &w.tri {
        w.piece_tris[w.piece_of[tr[0] as usize] as usize] += 1;
    }

    let mut out = Level::default();
    let mut heap = BinaryHeap::new();
    loop {
        if w.alive_count <= target {
            break;
        }
        out.passes += 1;
        heap.clear();
        for u in 0..n as u32 {
            w.push_from(&mut heap, u);
        }
        let before = out.collapses;
        while w.alive_count > target {
            let Some(c) = heap.pop() else { break };
            if w.gone[c.u as usize] || w.gone[c.v as usize] || w.stamp[c.u as usize] != c.su || w.stamp[c.v as usize] != c.sv {
                continue;
            }
            let Some(map) = w.valid(c.u, c.v) else {
                out.refused += 1;
                continue;
            };
            w.collapse(c.u, c.v, &map);
            out.collapses += 1;
            // v's quadric changed: its edges again, both ways
            let fan_v = w.fan(c.v);
            let nb = w.neighbours(&fan_v, c.v);
            w.push_from(&mut heap, c.v);
            for x in nb {
                if !w.gone[x as usize] && w.kind[x as usize] != Kind::Fixed {
                    heap.push(Cand { cost: w.cost(x, c.v), u: x, v: c.v, su: w.stamp[x as usize], sv: w.stamp[c.v as usize] });
                }
            }
        }
        if out.collapses == before || out.passes > 64 {
            break;
        }
    }
    for (ti, tr) in w.tri.iter().enumerate() {
        if !w.alive[ti] {
            continue;
        }
        out.tris.push(*tr);
        let wd = w.wedge[ti];
        out.corner.push([wsrc[wd[0] as usize], wsrc[wd[1] as usize], wsrc[wd[2] as usize]]);
    }
    Ok(out)
}
