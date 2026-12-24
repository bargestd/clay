//! The street's levels cut from the editor's body: tools/human/levels.py's cutter (ADR-0014; half-edge collapses ordered
//! by Garland and Heckbert's quadric error summed over the rest and three poses, the UV seams and borders kept, no
//! triangle turned over, folded or made a sliver, the levels nested), in Rust so the Adam window can cut and show a
//! level while a slider moves (Kobina, 20 Dec 2026: "there isn't a way for me to remesh and see how much I can remesh
//! and still keep detail"), and the pack's own levels are cut by the same code (tools/human/levels.mjs).
//!
//! What is new beside levels.py: a level is asked for **by region**: so many triangles for the head, the hands, the
//! feet and the rest of the body. levels.py's one number a level let the error share them out, and the fingers and toes,
//! all small round things, kept their rings while the limbs had gone flat: at 20,000 triangles the hands had 3,458 and
//! the feet 3,116. The collapses still go cheapest first; one at a region already at its number waits.
//!
//! The answer is levels.bin (HLVL v1, levels.rs), so nothing that reads a level knows who cut it.

use crate::bake::Topology;
use crate::levels::{MAGIC, NAMES, NONE, OWN_NORMALS, VERSION};
use std::cmp::Ordering;
use std::collections::BinaryHeap;

/// the body's regions a level is asked for by, and the face's parts' kinds
pub const REGIONS: usize = 4;
pub const HEAD: usize = 0;
pub const HANDS: usize = 1;
pub const FEET: usize = 2;
pub const BODY: usize = 3;
pub const KINDS: [&str; 4] = ["eyes", "teeth", "tongue", "lashes"];
/// a level's numbers in a spec: the regions', the parts' kinds' (0: left out), the face's weight
pub const PER_LEVEL: usize = REGIONS + 4 + 1;

const BORDER_W: f64 = 60.0;
const QMIN: f64 = 0.2;
const NMIN: f64 = 0.3;

type V3 = [f64; 3];
fn sub(a: V3, b: V3) -> V3 { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn add(a: V3, b: V3) -> V3 { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn mul(a: V3, k: f64) -> V3 { [a[0] * k, a[1] * k, a[2] * k] }
fn dot(a: V3, b: V3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn len(a: V3) -> f64 { dot(a, a).sqrt() }
fn unit(a: V3) -> V3 { mul(a, 1.0 / len(a).max(1e-30)) }

/// a plane's quadric, its upper triangle
#[derive(Clone, Copy, Default)]
struct Q([f64; 10]);
impl Q {
    fn plane(n: V3, d: f64, w: f64) -> Q {
        let p = [n[0], n[1], n[2], d];
        let (mut q, mut k) = ([0.0; 10], 0);
        for i in 0..4 {
            for j in i..4 {
                q[k] = p[i] * p[j] * w;
                k += 1;
            }
        }
        Q(q)
    }
    fn add(&mut self, o: &Q) { self.0.iter_mut().zip(&o.0).for_each(|(a, b)| *a += b); }
    fn at(&self, v: V3) -> f64 {
        let q = &self.0;
        q[0] * v[0] * v[0] + q[4] * v[1] * v[1] + q[7] * v[2] * v[2] + q[9]
            + 2.0 * (q[1] * v[0] * v[1] + q[2] * v[0] * v[2] + q[3] * v[0] + q[5] * v[1] * v[2] + q[6] * v[1] + q[8] * v[2])
    }
}

/// a triangle's shape: 1 equilateral, 0 a line
fn quality(q: &[V3; 3]) -> f64 {
    let e = [sub(q[1], q[0]), sub(q[2], q[1]), sub(q[0], q[2])];
    let s: f64 = e.iter().map(|x| dot(*x, *x)).sum();
    if s > 0.0 { 2.0 * 3f64.sqrt() * len(cross(e[0], sub(q[2], q[0]))) / s } else { 0.0 }
}

#[derive(PartialEq)]
struct Move { cost: f64, u: u32, v: u32, su: u32, sv: u32 }
impl Eq for Move {}
impl PartialOrd for Move { fn partial_cmp(&self, o: &Move) -> Option<Ordering> { Some(self.cmp(o)) } }
impl Ord for Move {
    // (the cheapest first from a max-heap; ties by the vertices, so a cut is the same everywhere)
    fn cmp(&self, o: &Move) -> Ordering { o.cost.total_cmp(&self.cost).then((o.u, o.v).cmp(&(self.u, self.v))) }
}

/// a mesh being cut: its places (`p[pose][vertex]`, the rest first), its triangles and their UVs
pub struct Mesh {
    p: Vec<Vec<V3>>,
    uv: Vec<[f64; 2]>,
    t: Vec<[u32; 3]>,
    tuv: Vec<[u32; 3]>,
    alive: Vec<bool>,
    vt: Vec<Vec<u32>>,
    dead: Vec<bool>,
    stamp: Vec<u32>,
    normal: Vec<V3>,
    q: Vec<Vec<Q>>,
    /// each vertex's region, and each region's triangles left (a triangle its first corner's most shared region's)
    region: Vec<u8>,
    tri_region: Vec<u8>,
    count: [usize; REGIONS],
    keep_uv: bool,
    nmin: bool,
}

/// a cut's answer: each level vertex's own vertex and UV, and the triangles
pub struct Cut { pub vertex: Vec<u16>, pub uv: Vec<u16>, pub tris: Vec<u16> }

impl Mesh {
    /// `weight` a vertex's share of the error (the face's more)
    pub fn new(p: Vec<Vec<V3>>, t: Vec<[u32; 3]>, tuv: Vec<[u32; 3]>, uv: Vec<[f64; 2]>, weight: &[f64], region: Vec<u8>) -> Mesh {
        let n = p[0].len();
        let mut vt = vec![Vec::new(); n];
        let mut normal = vec![[0.0; 3]; n];
        for (k, tr) in t.iter().enumerate() {
            let c = tr.map(|v| p[0][v as usize]);
            let fnv = cross(sub(c[1], c[0]), sub(c[2], c[0]));
            for &v in tr {
                vt[v as usize].push(k as u32);
                normal[v as usize] = add(normal[v as usize], fnv);
            }
        }
        normal.iter_mut().for_each(|x| *x = if len(*x) > 0.0 { unit(*x) } else { [0.0; 3] });
        let tri_region: Vec<u8> = t.iter().map(|tr| {
            let r = tr.map(|v| region[v as usize]);
            if r[1] == r[2] { r[1] } else { r[0] }
        }).collect();
        let mut count = [0; REGIONS];
        tri_region.iter().for_each(|&r| count[r as usize] += 1);
        let q = p.iter().map(|pose| {
            let mut q = vec![Q::default(); n];
            for tr in &t {
                let c = tr.map(|v| pose[v as usize]);
                let nn = cross(sub(c[1], c[0]), sub(c[2], c[0]));
                let l = len(nn);
                if l <= 1e-14 { continue; }
                let nn = mul(nn, 1.0 / l);
                let w = tr.iter().map(|&v| weight[v as usize]).fold(0.0, f64::max);
                let pl = Q::plane(nn, -dot(nn, c[0]), l / 2.0 * w);
                tr.iter().for_each(|&v| q[v as usize].add(&pl));
            }
            q
        }).collect();
        let nt = t.len();
        let mut m = Mesh { p, uv, t, tuv, alive: vec![true; nt], vt, dead: vec![false; n], stamp: vec![0; n], normal, q, region, tri_region, count, keep_uv: true, nmin: true };
        // the borders' and the seams' planes
        for (a, b) in m.edges() {
            let et = m.shared(a, b);
            if et.len() == 1 || (et.len() == 2 && m.seam(a, b, &et)) {
                for &t in &et {
                    for k in 0..m.p.len() {
                        let c = m.t[t as usize].map(|v| m.p[k][v as usize]);
                        let nt = unit(cross(sub(c[1], c[0]), sub(c[2], c[0])));
                        let (pa, e) = (m.p[k][a as usize], sub(m.p[k][b as usize], m.p[k][a as usize]));
                        let w = cross(e, nt);
                        if len(w) < 1e-12 { continue; }
                        let w = unit(w);
                        let pl = Q::plane(w, -dot(w, pa), BORDER_W * dot(e, e));
                        m.q[k][a as usize].add(&pl);
                        m.q[k][b as usize].add(&pl);
                    }
                }
            }
        }
        m
    }

    fn shared(&self, a: u32, b: u32) -> Vec<u32> {
        let o = &self.vt[b as usize];
        self.vt[a as usize].iter().copied().filter(|t| o.contains(t)).collect()
    }
    fn corner(&self, t: u32, v: u32) -> usize { self.t[t as usize].iter().position(|&x| x == v).unwrap_or(0) }
    fn uv_at(&self, t: u32, v: u32) -> u32 { self.tuv[t as usize][self.corner(t, v)] }
    fn seam(&self, a: u32, b: u32, et: &[u32]) -> bool { self.uv_at(et[0], a) != self.uv_at(et[1], a) || self.uv_at(et[0], b) != self.uv_at(et[1], b) }
    fn neighbours(&self, v: u32) -> Vec<u32> {
        let mut o: Vec<u32> = self.vt[v as usize].iter().flat_map(|&t| self.t[t as usize]).filter(|&x| x != v).collect();
        o.sort_unstable();
        o.dedup();
        o
    }
    fn edges(&self) -> Vec<(u32, u32)> {
        (0..self.vt.len() as u32).filter(|&v| !self.dead[v as usize]).flat_map(|v| self.neighbours(v).into_iter().filter(move |&w| w > v).map(move |w| (v, w))).collect()
    }

    /// u onto v, if it may go: the UVs u's corners take (from, to)
    fn plan(&self, u: u32, v: u32) -> Option<Vec<(u32, u32)>> {
        let et = self.shared(u, v);
        if et.is_empty() || et.len() > 2 { return None; }
        // (the link condition: the mesh stays a manifold)
        let (nu, nv) = (self.neighbours(u), self.neighbours(v));
        let mut third: Vec<u32> = et.iter().flat_map(|&t| self.t[t as usize]).filter(|&x| x != u && x != v).collect();
        third.sort_unstable();
        third.dedup();
        if !nu.iter().filter(|x| nv.binary_search(x).is_ok()).eq(third.iter()) { return None; }
        let border = nu.iter().filter(|&&w| self.shared(u, w).len() == 1).count();
        if border > 0 && (border != 2 || et.len() != 1) { return None; }
        let mut m: Vec<(u32, u32)> = Vec::with_capacity(2);
        let to = |m: &[(u32, u32)], a: u32| m.iter().find(|x| x.0 == a).map(|x| x.1);
        if self.keep_uv {
            for &t in &et {
                let (a, b) = (self.uv_at(t, u), self.uv_at(t, v));
                match to(&m, a) { Some(x) if x != b => return None, Some(_) => {} None => m.push((a, b)) }
            }
            if self.vt[u as usize].iter().any(|&t| to(&m, self.uv_at(t, u)).is_none()) { return None; }
        }
        // nothing turns over (in any pose, or in its UVs) or becomes a sliver
        for &t in &self.vt[u as usize] {
            if et.contains(&t) { continue; }
            let (tr, c) = (self.t[t as usize], self.corner(t, u));
            for (k, pose) in self.p.iter().enumerate() {
                let mut q = tr.map(|x| pose[x as usize]);
                let n0 = cross(sub(q[1], q[0]), sub(q[2], q[0]));
                let q0 = if k == 0 { quality(&q) } else { 0.0 };
                q[c] = pose[v as usize];
                let n1 = cross(sub(q[1], q[0]), sub(q[2], q[0]));
                let (l0, l1) = (len(n0), len(n1));
                if l1 < 1e-12 || dot(n0, n1) < 0.25 * l0 * l1 { return None; }
                if k == 0 {
                    if quality(&q) < QMIN.min(q0) { return None; }
                    if self.nmin {
                        let old = tr.iter().map(|&x| dot(self.normal[x as usize], n0) / l0).fold(f64::INFINITY, f64::min);
                        let mut now = tr;
                        now[c] = v;
                        let new = now.iter().map(|&x| dot(self.normal[x as usize], n1) / l1).fold(f64::INFINITY, f64::min);
                        if new < NMIN.min(old) { return None; }
                    }
                }
            }
            if self.keep_uv {
                let area = |w: &[[f64; 2]; 3]| (w[1][0] - w[0][0]) * (w[2][1] - w[0][1]) - (w[2][0] - w[0][0]) * (w[1][1] - w[0][1]);
                let mut w = self.tuv[t as usize].map(|x| self.uv[x as usize]);
                let a0 = area(&w);
                w[c] = self.uv[to(&m, self.uv_at(t, u))? as usize];
                let a1 = area(&w);
                if a0 * a1 <= 0.0 || a1.abs() < 1e-12 { return None; }
            }
        }
        Some(m)
    }

    fn cost(&self, u: u32, v: u32) -> f64 {
        self.p.iter().zip(&self.q).map(|(p, q)| { let x = p[v as usize]; q[u as usize].at(x) + q[v as usize].at(x) }).sum()
    }
    fn push(&self, h: &mut BinaryHeap<Move>, u: u32, v: u32) {
        h.push(Move { cost: self.cost(u, v), u, v, su: self.stamp[u as usize], sv: self.stamp[v as usize] });
    }

    fn collapse(&mut self, u: u32, v: u32, m: &[(u32, u32)]) {
        for t in self.shared(u, v) {
            self.alive[t as usize] = false;
            self.count[self.tri_region[t as usize] as usize] -= 1;
            for x in self.t[t as usize] { self.vt[x as usize].retain(|&y| y != t); }
        }
        for t in std::mem::take(&mut self.vt[u as usize]) {
            let c = self.corner(t, u);
            self.t[t as usize][c] = v;
            if self.keep_uv {
                let a = self.tuv[t as usize][c];
                if let Some(x) = m.iter().find(|x| x.0 == a) { self.tuv[t as usize][c] = x.1; }
            }
            self.vt[v as usize].push(t);
        }
        self.dead[u as usize] = true;
        for q in &mut self.q { let a = q[u as usize]; q[v as usize].add(&a); }
        self.stamp[v as usize] += 1;
    }

    /// cut until each region is at its number or nothing more may go
    pub fn run(&mut self, target: &[usize; REGIONS]) {
        // (a move refused once may pass later: the heap is made again when it runs dry)
        for _ in 0..4 {
            if (0..REGIONS).all(|r| self.count[r] <= target[r]) { return; }
            let mut h = BinaryHeap::new();
            for (a, b) in self.edges() { self.push(&mut h, a, b); self.push(&mut h, b, a); }
            let start: usize = self.count.iter().sum();
            while let Some(Move { u, v, su, sv, .. }) = h.pop() {
                if self.dead[u as usize] || self.dead[v as usize] || self.stamp[u as usize] != su || self.stamp[v as usize] != sv { continue; }
                let r = self.region[u as usize] as usize;
                if self.count[r] <= target[r] { continue; }
                let Some(m) = self.plan(u, v) else { continue };
                self.collapse(u, v, &m);
                for w in self.neighbours(v) { self.push(&mut h, v, w); self.push(&mut h, w, v); }
            }
            if self.count.iter().sum::<usize>() == start { return; }
        }
    }

    /// the level now: its vertices (an own vertex and UV each, in their order) and triangles
    pub fn level(&self) -> Cut {
        let key = |t: usize, c: usize| (self.t[t][c] as u64) << 16 | if self.keep_uv { self.tuv[t][c] as u64 } else { NONE as u64 };
        let live: Vec<usize> = (0..self.t.len()).filter(|&t| self.alive[t]).collect();
        let mut keys: Vec<u64> = live.iter().flat_map(|&t| (0..3).map(move |c| (t, c))).map(|(t, c)| key(t, c)).collect();
        keys.sort_unstable();
        keys.dedup();
        Cut {
            vertex: keys.iter().map(|k| (k >> 16) as u16).collect(),
            uv: keys.iter().map(|k| (k & 0xFFFF) as u16).collect(),
            tris: live.iter().flat_map(|&t| (0..3).map(move |c| (t, c))).map(|(t, c)| keys.binary_search(&key(t, c)).unwrap_or(0) as u16).collect(),
        }
    }
}

/// a turn about `a` by `deg`
fn turn(a: V3, deg: f64) -> [V3; 3] {
    let (a, t) = (unit(a), deg.to_radians());
    let (s, c) = t.sin_cos();
    let k = 1.0 - c;
    [[c + a[0] * a[0] * k, a[0] * a[1] * k - a[2] * s, a[0] * a[2] * k + a[1] * s],
     [a[1] * a[0] * k + a[2] * s, c + a[1] * a[1] * k, a[1] * a[2] * k - a[0] * s],
     [a[2] * a[0] * k - a[1] * s, a[2] * a[1] * k + a[0] * s, c + a[2] * a[2] * k]]
}
fn apply(m: &[V3; 3], v: V3) -> V3 { [dot(m[0], v), dot(m[1], v), dot(m[2], v)] }
fn mm(a: &[V3; 3], b: &[V3; 3]) -> [V3; 3] {
    let col = |j: usize| [b[0][j], b[1][j], b[2][j]];
    a.map(|r| [dot(r, col(0)), dot(r, col(1)), dot(r, col(2))])
}

/// a turn in a pose: a street bone toward a direction (by its child's), or about an axis
enum Turn { Toward(&'static str, &'static str, V3, f64), About(&'static str, V3, f64) }
use Turn::{About, Toward};
/// levels.py POSES: a reach, a sit, a hang (X the person's left, Y up, Z forward; the body stands in an A)
fn poses() -> [Vec<Turn>; 3] {
    let y = [0.0, 1.0, 0.0];
    let (f, b) = ([0.0, 0.0, 1.0], [0.0, 0.0, -1.0]);
    [vec![Toward("upperArmL", "forearmL", [0.3, 1.0, 0.3], 100.0), Toward("upperArmR", "forearmR", [-0.3, 1.0, 0.3], 100.0),
          Toward("forearmL", "handL", f, 110.0), Toward("forearmR", "handR", f, 110.0), Toward("handL", "middle1L", f, 55.0), Toward("handR", "middle1R", f, 55.0),
          About("chest", y, 20.0), About("neck", y, 25.0), About("head", y, 30.0)],
     vec![Toward("thighL", "shinL", f, 95.0), Toward("thighR", "shinR", f, 95.0), Toward("shinL", "footL", b, 115.0), Toward("shinR", "footR", b, 115.0),
          About("footL", [1.0, 0.0, 0.0], -25.0), About("footR", [1.0, 0.0, 0.0], -25.0), Toward("spine", "chest", f, 20.0), Toward("chest", "neck", f, 15.0), About("head", [1.0, 0.0, 0.0], 30.0)],
     vec![Toward("upperArmL", "forearmL", [0.0, -1.0, 0.2], 40.0), Toward("upperArmR", "forearmR", [0.0, -1.0, -0.3], 45.0), Toward("forearmL", "handL", f, 135.0), Toward("forearmR", "handR", f, 90.0),
          Toward("thighL", "shinL", [1.0, 0.0, 0.0], 35.0), Toward("thighR", "shinR", b, 25.0), Toward("shinR", "footR", b, 70.0), About("spine", f, 15.0), Toward("neck", "head", [1.0, 0.0, 0.0], 25.0)]]
}

/// the pack's body and rig as the cutter reads them
pub struct Body<'a> {
    pub topo: &'a Topology,
    pub pos: &'a [f32],
    pub names: &'a [String],
    pub parent: &'a [i32],
    /// each street bone's joint in the base (3 each)
    pub joint: Vec<V3>,
    /// per body vertex its street bones and weights
    pub skin: Vec<Vec<(u8, f64)>>,
    /// per face part: its kind and its vertices at the base
    pub parts: Vec<(String, Vec<V3>)>,
}

fn posed(b: &Body, pos: &[V3], turns: &[Turn]) -> Vec<V3> {
    let at = |n: &str| b.names.iter().position(|x| x == n);
    let id = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    let mut local = vec![id; b.names.len()];
    for t in turns {
        match t {
            Toward(n, child, to, deg) => if let (Some(s), Some(c)) = (at(n), at(child)) {
                local[s] = turn(cross(unit(sub(b.joint[c], b.joint[s])), unit(*to)), *deg);
            },
            About(n, axis, deg) => if let Some(s) = at(n) { local[s] = turn(*axis, *deg); },
        }
    }
    let mut world: Vec<([V3; 3], V3)> = Vec::with_capacity(local.len());
    for (s, r) in local.iter().enumerate() {
        let l = (*r, sub(b.joint[s], apply(r, b.joint[s])));
        world.push(match usize::try_from(b.parent[s]) {
            Ok(p) => { let (a, o) = world[p]; (mm(&a, &l.0), add(apply(&a, l.1), o)) }
            Err(_) => l,
        });
    }
    pos.iter().zip(&b.skin).map(|(p, sk)| sk.iter().fold([0.0; 3], |o, &(s, w)| { let (r, t) = &world[s as usize]; add(o, mul(add(apply(r, *p), *t), w)) })).collect()
}

/// levels.bin for `spec` (PER_LEVEL numbers a level)
pub fn levels(b: &Body, spec: &[f32]) -> Result<Vec<u8>, String> {
    if spec.len() != PER_LEVEL * NAMES.len() { return Err(format!("cut: {} numbers, not {}", spec.len(), PER_LEVEL * NAMES.len())); }
    if b.topo.groups.len() != b.parts.len() + 1 { return Err("cut: the topology has other parts than the face".into()); }
    let n = b.pos.len() / 3;
    let pos: Vec<V3> = b.pos.chunks_exact(3).map(|p| [p[0] as f64, p[1] as f64, p[2] as f64]).collect();
    let height = pos.iter().map(|p| p[1]).fold(f64::MIN, f64::max);
    // each vertex's region by the bones that move it, and its weight (the face: over the chin, before the ears)
    let of = |name: &str| if name == "head" { HEAD } else if name.starts_with("hand") || ["thumb", "index", "middle", "ring", "pinky"].iter().any(|f| name.starts_with(f)) { HANDS } else if name.starts_with("foot") { FEET } else { BODY };
    let bone_region: Vec<usize> = b.names.iter().map(|x| of(x)).collect();
    let region: Vec<u8> = b.skin.iter().map(|sk| {
        let mut w = [0.0; REGIONS];
        sk.iter().for_each(|&(s, x)| w[bone_region[s as usize]] += x);
        (0..REGIONS).find(|&r| w[r] > 0.5).unwrap_or(BODY) as u8
    }).collect();
    let face = |w: f64| -> Vec<f64> { pos.iter().map(|p| if p[1] > 0.885 * height && p[2] > -0.02 { w } else { 1.0 }).collect() };
    let group = |g: usize, base: u32| -> (Vec<[u32; 3]>, Vec<[u32; 3]>, usize) {
        let [first, count] = b.topo.groups[g];
        let r = &b.topo.tris[first as usize..(first + count) as usize];
        let t = r.chunks_exact(3).map(|c| [0, 1, 2].map(|k| b.topo.src[c[k] as usize] - base)).collect();
        let u: Vec<[u32; 3]> = r.chunks_exact(3).map(|c| [0, 1, 2].map(|k| b.topo.uv_of[c[k] as usize])).collect();
        let m = u.iter().flatten().max().map_or(0, |&x| x as usize + 1);
        (t, u, m)
    };
    // (a group's UVs by their own numbers, read back from the render vertices that carry them)
    let uvs = |g: usize, m: usize| -> Vec<[f64; 2]> {
        let mut o = vec![[0.0; 2]; m];
        let [first, count] = b.topo.groups[g];
        for &r in &b.topo.tris[first as usize..(first + count) as usize] {
            let r = r as usize;
            o[b.topo.uv_of[r] as usize] = [b.topo.uv[2 * r] as f64, b.topo.uv[2 * r + 1] as f64];
        }
        o
    };
    let mut all = vec![pos.clone()];
    all.extend(poses().iter().map(|p| posed(b, &pos, p)));
    let (t, tuv, m) = group(0, 0);
    let mut body = Mesh::new(all, t, tuv, uvs(0, m), &face(spec[PER_LEVEL - 1] as f64), region);
    let mut parts = Vec::new();
    let mut base = n as u32;
    for (k, (kind, p)) in b.parts.iter().enumerate() {
        let (t, tuv, m) = group(k + 1, base);
        base += p.len() as u32;
        let i = KINDS.iter().position(|x| x == kind).ok_or_else(|| format!("cut: a part of kind {kind}"))?;
        parts.push((i, Mesh::new(vec![p.clone()], t, tuv, uvs(k + 1, m), &vec![1.0; p.len()], vec![0; p.len()])));
    }
    let mut out = Vec::new();
    out.extend_from_slice(MAGIC);
    for x in [VERSION, NAMES.len() as u16, b.parts.len() as u16, 0] { out.extend_from_slice(&x.to_le_bytes()); }
    for l in 0..NAMES.len() {
        let s = &spec[PER_LEVEL * l..PER_LEVEL * (l + 1)];
        body.keep_uv = body.keep_uv && !OWN_NORMALS[l];
        body.nmin = !OWN_NORMALS[l];
        body.run(&[HEAD, HANDS, FEET, BODY].map(|r| s[r].max(0.0) as usize));
        let mut groups = vec![(NONE, body.level())];
        for (k, (kind, m)) in parts.iter_mut().enumerate() {
            let want = s[REGIONS + *kind].max(0.0) as usize;
            if want == 0 { continue; }
            m.run(&[want, 0, 0, 0]);
            groups.push((k as u16, m.level()));
        }
        out.extend_from_slice(&(groups.len() as u32).to_le_bytes());
        for (part, c) in groups {
            out.extend_from_slice(&(part as u32).to_le_bytes());
            out.extend_from_slice(&(c.vertex.len() as u32).to_le_bytes());
            out.extend_from_slice(&(c.tris.len() as u32 / 3).to_le_bytes());
            for x in c.vertex.iter().chain(&c.uv).chain(&c.tris) { out.extend_from_slice(&x.to_le_bytes()); }
            while out.len() % 4 != 0 { out.push(0); }
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a bumpy sheet, `n` squares a side, its left half one region and its right another
    fn sheet(n: usize) -> Mesh {
        let w = n + 1;
        let p: Vec<V3> = (0..w * w).map(|i| { let (x, y) = ((i % w) as f64, (i / w) as f64); [x, y, 0.05 * (x * 0.7).sin() * (y * 0.5).cos()] }).collect();
        let uv = p.iter().map(|q| [q[0], q[1]]).collect();
        let mut t = Vec::new();
        for y in 0..n { for x in 0..n { let a = (y * w + x) as u32; let b = a + w as u32; t.push([a, a + 1, b + 1]); t.push([a, b + 1, b]); } }
        let region = p.iter().map(|q| (q[0] > n as f64 / 2.0) as u8).collect();
        Mesh::new(vec![p.clone()], t.clone(), t, uv, &vec![1.0; w * w], region)
    }

    #[test]
    fn each_region_to_its_own_number() {
        let mut m = sheet(24);
        let was = m.count;
        // (a move over the line takes a triangle or two of the other side's with it)
        m.run(&[200, 400, 0, 0]);
        assert!(m.count[0] <= 200 && m.count[0] >= 188, "{:?} from {was:?}", m.count);
        assert!(m.count[1] <= 400 && m.count[1] >= 380, "{:?}", m.count);
    }

    #[test]
    fn what_is_left_is_whole() {
        let mut m = sheet(20);
        m.run(&[60, 60, 0, 0]);
        let c = m.level();
        assert_eq!(c.tris.len() / 3, m.count.iter().sum::<usize>());
        // (flat on: the sheet's area is the same, so nothing has a hole or lies over another)
        let a: f64 = c.tris.chunks_exact(3).map(|t| { let q = [0, 1, 2].map(|k| m.p[0][c.vertex[t[k] as usize] as usize]); cross(sub(q[1], q[0]), sub(q[2], q[0]))[2] / 2.0 }).sum();
        assert!((a - 400.0).abs() < 1e-6, "{a}");
    }
}
