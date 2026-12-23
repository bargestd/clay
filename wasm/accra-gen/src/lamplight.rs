//! The light a hand-built model's own lamps give it at night, worked into its vertices once, as it is loaded (22 Dec
//! 2026, the beach bars). The real lights (src/render/lights) reach so far from the camera and no further, and Low has
//! none: there a bar at night was a black box round a few lit bottles. Now its walls, floors and ceilings carry what its
//! lamps give them, and the shader adds it where no real lamp does (src/render/heroMaterial.ts, `lampGlow`).
//!
//! Each vertex gets the sum over the lamps near it, by the same rule as a real one's in glsl.ts: candela, the inverse
//! square, the soft end at its reach, the cone, how squarely the light falls. A light that is only known at the corners
//! says nothing of a wall 8 m long, so the triangles by a lamp are cut first, until the light a straight line makes of an
//! edge's two ends is nowhere more than `off` from what it is (of the byte's whole range): short edges close to a lamp,
//! where its light changes fast, long ones farther off (`Lamp::edge2`). Cut every 2.4 m wherever a lamp reached, Labadi's
//! bars were 197,000 triangles from 77,000, most of them for a light that did not change across them.
//! An edge is cut by what it is itself (its length, how near it comes to each lamp), so the two triangles on it cut it at
//! the same points and nothing opens between them; and one that is not cut has none beside or in it that would be, or
//! the cutting would never end (deciding by the light at its middle did not: 22 Dec 2026).
//!
//! It is one byte, the third of `extra` (aPbr), kept for this: 255 less the light, the light itself being 7 bits of its
//! square root over `MOST`, and the top bit the side it falls on. A roof's sheet is one face seen from both sides: lit
//! from below, its top stays dark. A wall is two faces with a wall's thickness between them, and each has the light of its
//! own side: what looks the other way right behind a face hides its back, so that side never counts (`Backs`). The side is
//! picked once for a flat piece, not for each of its triangles: with lamps on both sides those disagreed, and a wall lit
//! through a room had black triangles in it (22 Dec 2026).

use crate::landmark::{Landmark, Part};
use wasm_bindgen::prelude::*;

/// floats a lamp (src/gen/landmarkLamps.ts): where it is (x, y up, z south), its reach (m), its candela, its radius (m), the
/// way it shines (0 0 0: all round), the cosines of its cone's edge and of where that starts to fade
pub const LAMP: usize = 11;
/// no edge shorter than this is cut (m)
const EDGE: f32 = 1.8;
/// the lights' units (src/render/lights/index.ts `units`) over pi: what a white wall gives back of it
const UNITS: f32 = 0.1 / std::f32::consts::PI;
/// the brightest the byte says (the shader's LAMP_MOST)
const MOST: f32 = 4.0;
/// a lamp is at least so wide (m, squared): the light a metre of wall gets, not the spot under the bulb
const WIDE: f32 = 0.8;
/// what comes back off everything else in the room, of a lamp's light at that distance
const ROUND: f32 = 0.26;
/// what a lamp sends straight up, of what it sends down: most of them hang in a shade
const OVER: f32 = 0.5;
/// the lamps' grid (m)
const CELL: f32 = 8.0;

struct Lamp {
    p: [f32; 3],
    reach: f32,
    k: f32,
    r2: f32,
    dir: Option<([f32; 3], f32, f32)>,
}

impl Lamp {
    /// how long an edge may be (squared) that comes as near as this to it (squared): along a line at a distance D its light,
    /// as the byte says it, bends by its A / D^3 at most, and a straight line over a length e is off by an eighth of e^2 of it
    fn edge2(&self, d2: f32, off: f32) -> f32 {
        let d = (d2 + self.r2).sqrt();
        off * 8.0 / 1.5 * d * d * d / (self.k / MOST).sqrt()
    }

    /// what it sends a point, and how squarely that falls on a surface facing `n` there (under 0: on its back)
    fn at(&self, p: [f32; 3], n: [f32; 3]) -> (f32, f32) {
        let v = [self.p[0] - p[0], self.p[1] - p[1], self.p[2] - p[2]];
        let d2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
        let q = d2 / (self.reach * self.reach);
        if q >= 1.0 {
            return (0.0, 0.0);
        }
        let i = 1.0 / d2.max(1e-6).sqrt();
        let end = 1.0 - q * q;
        let mut k = self.k * end * end / (d2 + self.r2);
        if let Some((dir, outer, inner)) = self.dir {
            let c = ((-(v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) * i - outer) / (inner - outer)).clamp(0.0, 1.0);
            k *= c * c;
        }
        k *= 1.0 - (1.0 - OVER) * (-v[1] * i).max(0.0);
        (k, (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) * i)
    }
}

/// how a flat piece is lit by a lamp behind it
#[derive(Clone, Copy, PartialEq, Debug)]
enum Back {
    /// one sheet, seen from both sides: each its own light
    Sheet,
    /// a side of something wide (a wall, a floor): none of it comes round
    Wall,
    /// a side of something narrow (a post, a beam): what comes off the room does
    Post,
}

/// the lamps, and those that reach each cell of a grid on the plan
struct Lamps {
    all: Vec<Lamp>,
    x0: f32,
    z0: f32,
    nx: usize,
    nz: usize,
    first: Vec<u32>,
    list: Vec<u32>,
}

impl Lamps {
    fn of(rows: &[f32]) -> Option<Lamps> {
        let all: Vec<Lamp> = rows.as_chunks::<LAMP>().0.iter().filter(|r| r[3] > 0.0 && r[4] > 0.0).map(|r| Lamp {
            p: [r[0], r[1], r[2]],
            reach: r[3],
            k: r[4] * UNITS,
            r2: (r[5] * r[5]).max(WIDE),
            dir: (r[6] != 0.0 || r[7] != 0.0 || r[8] != 0.0).then(|| ([r[6], r[7], r[8]], r[9], r[10].max(r[9] + 1e-3))),
        }).collect();
        if all.is_empty() {
            return None;
        }
        let least = |f: &dyn Fn(&Lamp) -> f32| all.iter().map(f).fold(f32::INFINITY, f32::min);
        let (x0, z0) = (least(&|l| l.p[0] - l.reach), least(&|l| l.p[2] - l.reach));
        let (x1, z1) = (-least(&|l| -l.p[0] - l.reach), -least(&|l| -l.p[2] - l.reach));
        let (nx, nz) = (((x1 - x0) / CELL) as usize + 1, ((z1 - z0) / CELL) as usize + 1);
        let mut cells: Vec<Vec<u32>> = vec![Vec::new(); nx * nz];
        for (i, l) in all.iter().enumerate() {
            let at = |v: f32, n: usize| (v / CELL).clamp(0.0, (n - 1) as f32) as usize;
            for cz in at(l.p[2] - l.reach - z0, nz)..=at(l.p[2] + l.reach - z0, nz) {
                for cx in at(l.p[0] - l.reach - x0, nx)..=at(l.p[0] + l.reach - x0, nx) {
                    cells[cz * nx + cx].push(i as u32);
                }
            }
        }
        let mut first = vec![0];
        let mut list = Vec::new();
        for c in &cells {
            list.extend_from_slice(c);
            first.push(list.len() as u32);
        }
        Some(Lamps { all, x0, z0, nx, nz, first, list })
    }

    fn cell(&self, x: f32, z: f32) -> &[u32] {
        let (a, b) = ((x - self.x0) / CELL, (z - self.z0) / CELL);
        if a < 0.0 || b < 0.0 || a >= self.nx as f32 || b >= self.nz as f32 {
            return &[];
        }
        let c = b as usize * self.nx + a as usize;
        &self.list[self.first[c] as usize..self.first[c + 1] as usize]
    }

    /// what they give a point: on a surface facing `n`, on one facing the other way, and what falls on that one straight
    fn on(&self, p: [f32; 3], n: [f32; 3], back: Back) -> [f32; 3] {
        self.cell(p[0], p[2]).iter().fold([0.0; 3], |s, &i| {
            let (k, c) = self.all[i as usize].at(p, n);
            let round = if c < 0.0 && back == Back::Wall { (1.0 + 5.0 * c).max(0.0) } else { 1.0 };
            [s[0] + k * (c.max(0.0) + ROUND * (0.6 + 0.4 * c) * round), s[1] + k * ((-c).max(0.0) + ROUND * (0.6 - 0.4 * c)), s[2] + k * (-c).max(0.0)]
        })
    }

    /// the edge is too long for a lamp it comes near (the same whichever way round it is given)
    fn long(&self, a: [f32; 3], b: [f32; 3], off: f32) -> bool {
        let (a, b) = if (a[0], a[1], a[2]) <= (b[0], b[1], b[2]) { (a, b) } else { (b, a) };
        let e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let l2 = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
        let hit = |l: &Lamp| {
            let v = [l.p[0] - a[0], l.p[1] - a[1], l.p[2] - a[2]];
            let t = ((v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) / l2).clamp(0.0, 1.0);
            let d = [v[0] - e[0] * t, v[1] - e[1] * t, v[2] - e[2] * t];
            let d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
            d2 < l.reach * l.reach && l2 > l.edge2(d2, off)
        };
        if l2 < CELL * CELL {
            // (a short one: by the cells its ends and its middle are in, which between them have every lamp near it)
            let m = [(a[0] + b[0]) * 0.5, 0.0, (a[2] + b[2]) * 0.5];
            return [a, m, b].iter().any(|p| self.cell(p[0], p[2]).iter().any(|&i| hit(&self.all[i as usize])));
        }
        self.all.iter().any(hit)
    }
}

/// how far behind a face another that looks the other way makes one body of the two (m): a wall, a counter, a cupboard
const DEEP: f32 = 0.8;
/// a piece no wider than this may be a post's side (m)
const SLIM: f32 = 0.7;

fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: [f32; 3], b: [f32; 3]) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn step(a: [f32; 3], d: [f32; 3], k: f32) -> [f32; 3] { [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k] }

/// the triangles by the metre of the plan they stand on: what is right behind a face
struct Backs<'a> {
    p: &'a Part,
    x0: f32,
    z0: f32,
    nx: usize,
    nz: usize,
    first: Vec<u32>,
    list: Vec<u32>,
}

impl Backs<'_> {
    fn of(p: &Part) -> Backs<'_> {
        let n = p.col.len() / 3;
        let span = |t: usize, k: usize| {
            let (a, b, c) = (p.pos[t * 9 + k], p.pos[t * 9 + 3 + k], p.pos[t * 9 + 6 + k]);
            (a.min(b).min(c), a.max(b).max(c))
        };
        // (a corner that is no number, or a face as wide as the city, is behind nothing)
        let fit = |t: usize| (0..3).all(|k| { let (a, b) = span(t, k); b - a < 200.0 && a.abs() < 1e6 });
        let (mut lo, mut hi) = ([f32::INFINITY; 2], [f32::NEG_INFINITY; 2]);
        for t in (0..n).filter(|&t| fit(t)) {
            for (i, k) in [0, 2].into_iter().enumerate() {
                let (a, b) = span(t, k);
                lo[i] = lo[i].min(a);
                hi[i] = hi[i].max(b);
            }
        }
        if lo[0] > hi[0] {
            return Backs { p, x0: 0.0, z0: 0.0, nx: 0, nz: 0, first: vec![0], list: Vec::new() };
        }
        let (nx, nz) = ((hi[0] - lo[0]) as usize + 1, (hi[1] - lo[1]) as usize + 1);
        let each = |t: usize, f: &mut dyn FnMut(usize)| {
            let ((xa, xb), (za, zb)) = (span(t, 0), span(t, 2));
            for z in (za - lo[1]) as usize..=(zb - lo[1]) as usize {
                for x in (xa - lo[0]) as usize..=(xb - lo[0]) as usize {
                    f(z * nx + x);
                }
            }
        };
        let mut first = vec![0u32; nx * nz + 1];
        for t in (0..n).filter(|&t| fit(t)) {
            each(t, &mut |c| first[c + 1] += 1);
        }
        for i in 0..nx * nz {
            first[i + 1] += first[i];
        }
        let mut at = first.clone();
        let mut list = vec![0u32; first[nx * nz] as usize];
        for t in (0..n).filter(|&t| fit(t)) {
            each(t, &mut |c| {
                list[at[c] as usize] = t as u32;
                at[c] += 1;
            });
        }
        Backs { p, x0: lo[0], z0: lo[1], nx, nz, first, list }
    }

    /// going from `a` as far as `d` one comes out of a body: through a face that looks that way
    fn out(&self, a: [f32; 3], d: [f32; 3]) -> bool {
        let far = dot(d, d).sqrt();
        let p = &self.p;
        let corner = |t: usize, k: usize| { let i = (t * 3 + k) * 3; [p.pos[i], p.pos[i + 1], p.pos[i + 2]] };
        let hit = |t: usize| {
            let i = t * 9;
            if p.nrm[i] * d[0] + p.nrm[i + 1] * d[1] + p.nrm[i + 2] * d[2] < 0.3 * far {
                return false;
            }
            let o = corner(t, 0);
            let (e1, e2) = (sub(corner(t, 1), o), sub(corner(t, 2), o));
            let h = cross(d, e2);
            let det = dot(e1, h);
            if det.abs() < 1e-9 {
                return false;
            }
            let s = sub(a, o);
            let u = dot(s, h) / det;
            let q = cross(s, e1);
            let v = dot(d, q) / det;
            let w = dot(e2, q) / det;
            u > -1e-3 && v > -1e-3 && u + v < 1.002 && w * far > 0.003 && w <= 1.0
        };
        let e = step(a, d, 1.0);
        let cell = |v: f32, o: f32, n: usize| ((v - o).max(0.0) as usize).min(n.saturating_sub(1));
        let (xa, xb) = (cell(a[0].min(e[0]), self.x0, self.nx), cell(a[0].max(e[0]), self.x0, self.nx));
        let (za, zb) = (cell(a[2].min(e[2]), self.z0, self.nz), cell(a[2].max(e[2]), self.z0, self.nz));
        self.nx > 0 && (za..=zb).any(|z| (xa..=xb).any(|x| {
            let c = z * self.nx + x;
            self.list[self.first[c] as usize..self.first[c + 1] as usize].iter().any(|&t| hit(t as usize))
        }))
    }

    /// what a flat piece facing `n`, the triangles `from..to`, is a side of
    fn kind(&self, from: usize, to: usize, n: [f32; 3]) -> Back {
        let corner = |t: usize, k: usize| { let i = (t * 3 + k) * 3; [self.p.pos[i], self.p.pos[i + 1], self.p.pos[i + 2]] };
        // three places on each of its three largest triangles, most of them hidden from behind
        let mut big = [(0.0f32, from); 3];
        for t in from..to {
            let c = cross(sub(corner(t, 1), corner(t, 0)), sub(corner(t, 2), corner(t, 0)));
            let a = dot(c, c);
            if a > big[2].0 {
                big[2] = (a, t);
                big.sort_by(|a, b| b.0.total_cmp(&a.0));
            }
        }
        let deep = n.map(|c| -c * DEEP);
        let (mut on, mut all) = (0, 0);
        for &(a, t) in &big {
            for k in 0..3 {
                if a > 0.0 {
                    let (x, y, z) = (corner(t, k), corner(t, (k + 1) % 3), corner(t, (k + 2) % 3));
                    all += 1;
                    on += i32::from(self.out(std::array::from_fn(|i| x[i] * 0.6 + (y[i] + z[i]) * 0.2), deep));
                }
            }
        }
        let hid = on * 2 > all;
        // its narrower way across, and whether the body goes on beside it (a board of a wall) or ends there (a post)
        let u = if n[1].abs() > 0.9 { cross([1.0, 0.0, 0.0], n) } else { cross([0.0, 1.0, 0.0], n) };
        let l = dot(u, u).sqrt().max(1e-6);
        let u = u.map(|c| c / l);
        let v = cross(n, u);
        let o = corner(from, 0);
        let mut b = [f32::INFINITY, f32::NEG_INFINITY, f32::INFINITY, f32::NEG_INFINITY];
        for t in from..to {
            for k in 0..3 {
                let d = sub(corner(t, k), o);
                let (x, y) = (dot(d, u), dot(d, v));
                b = [b[0].min(x), b[1].max(x), b[2].min(y), b[3].max(y)];
            }
        }
        let (w, h) = (b[1] - b[0], b[3] - b[2]);
        if w.min(h) > SLIM {
            return if hid { Back::Wall } else { Back::Sheet };
        }
        let mid = step(step(o, u, (b[0] + b[1]) * 0.5), v, (b[2] + b[3]) * 0.5);
        let (m, r) = if w < h { (u, w) } else { (v, h) };
        if hid {
            let at = step(mid, n, 0.01);
            let by = r * 0.5 + 0.12;
            return if self.out(step(at, m, by), deep) || self.out(step(at, m, -by), deep) { Back::Wall } else { Back::Post };
        }
        // (the end of something long: just behind it, its sides are out on either hand)
        let at = step(mid, n, -0.03);
        let by = m.map(|c| c * (r * 0.5 + 0.05));
        if self.out(at, by) && self.out(at, by.map(|c| -c)) { Back::Post } else { Back::Sheet }
    }
}

/// a corner as it is drawn: place, normal, texture coordinates
type V = [f32; 8];

fn long(a: &V, b: &V) -> f32 {
    let d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    d[0] * d[0] + d[1] * d[1] + d[2] * d[2]
}

/// `t` cut until every edge's ends say the light along it (to `off` of the byte's range), onto `out`
fn cut(l: &Lamps, off: f32, t: [V; 3], out: &mut Vec<[V; 3]>) {
    let mut todo = vec![t];
    while let Some(t) = todo.pop() {
        let mut at = None;
        let mut most = EDGE * EDGE;
        for k in 0..3 {
            let (a, b) = (&t[k], &t[(k + 1) % 3]);
            let d = long(a, b);
            // (a corner that is no number is never cut: it would be for ever)
            if d > most && d < 1e8 && l.long([a[0], a[1], a[2]], [b[0], b[1], b[2]], off) {
                most = d;
                at = Some(k);
            }
        }
        let Some(k) = at else {
            out.push(t);
            continue;
        };
        let (a, b, c) = (t[k], t[(k + 1) % 3], t[(k + 2) % 3]);
        let m: V = std::array::from_fn(|i| (a[i] + b[i]) * 0.5);
        todo.push([a, m, c]);
        todo.push([m, b, c]);
    }
}

fn byte(e: f32) -> u32 {
    ((e / MOST).clamp(0.0, 1.0).sqrt() * 127.0).round() as u32
}

/// the part with its lamps' light in it; how many triangles that made more
fn light(p: &mut Part, l: &Lamps, off: f32) -> usize {
    let n = p.col.len() / 3;
    let mut o = Part { sphere: p.sphere, ..Default::default() };
    o.pos.reserve(p.pos.len() * 5 / 4);
    o.nrm.reserve(p.nrm.len() * 5 / 4);
    o.uv.reserve(p.uv.len() * 5 / 4);
    o.col.reserve(p.col.len() * 5 / 4);
    o.extra.reserve(p.extra.len() * 5 / 4);
    let backs = Backs::of(p);
    let at = |t: usize, k: usize| { let i = (t * 3 + k) * 3; [p.pos[i], p.pos[i + 1], p.pos[i + 2]] };
    // the way a triangle faces, by its corners' normals (0 0 0: it is none)
    let faces = |t: usize| {
        let s: [f32; 3] = std::array::from_fn(|k| p.nrm[t * 9 + k] + p.nrm[t * 9 + 3 + k] + p.nrm[t * 9 + 6 + k]);
        let c = cross(sub(at(t, 1), at(t, 0)), sub(at(t, 2), at(t, 0)));
        let k = dot(c, c).sqrt();
        if k > 1e-9 { c.map(|v| if dot(c, s) < 0.0 { -v / k } else { v / k }) } else { [0.0; 3] }
    };
    let mut cuts: Vec<[V; 3]> = Vec::new();
    let mut ends: Vec<u32> = Vec::new();
    let mut lit: Vec<[[f32; 3]; 3]> = Vec::new();
    let mut from = 0;
    while from < n {
        // a flat piece: the triangles after this one that lie on beside it, of the same look
        let nn = faces(from);
        let a0 = at(from, 0);
        let (mut lo, mut hi) = (a0, a0);
        let mut to = from;
        while to < n {
            let near = (0..3).all(|c| {
                let (a, b) = ((0..3).map(|k| at(to, k)[c]).fold(f32::INFINITY, f32::min), (0..3).map(|k| at(to, k)[c]).fold(f32::NEG_INFINITY, f32::max));
                to == from || (a < hi[c] + 0.01 && b > lo[c] - 0.01)
            });
            let on = to == from || (near && p.col[to * 3] == p.col[from * 3] && (p.extra[to * 3] ^ p.extra[from * 3]) & 0xff00_ffff == 0
                && dot(faces(to), nn) > 0.9995 && (0..3).all(|k| dot(sub(at(to, k), a0), nn).abs() < 0.004));
            if !on {
                break;
            }
            for k in 0..3 {
                let v = at(to, k);
                lo = std::array::from_fn(|c| lo[c].min(v[c]));
                hi = std::array::from_fn(|c| hi[c].max(v[c]));
            }
            to += 1;
        }
        cuts.clear();
        ends.clear();
        for t in from..to {
            let tri: [V; 3] = std::array::from_fn(|k| {
                let v = t * 3 + k;
                [p.pos[v * 3], p.pos[v * 3 + 1], p.pos[v * 3 + 2], p.nrm[v * 3], p.nrm[v * 3 + 1], p.nrm[v * 3 + 2], p.uv[v * 2], p.uv[v * 2 + 1]]
            });
            cut(l, off, tri, &mut cuts);
            ends.push(cuts.len() as u32);
        }
        let mut all = |back: Back| {
            lit.clear();
            lit.extend(cuts.iter().map(|c| c.map(|v| l.on([v[0], v[1], v[2]], [v[3], v[4], v[5]], back))));
            // (each side's light over the piece, and the most that falls on its back)
            cuts.iter().zip(&lit).fold([0.0f32; 3], |s, (c, e)| {
                let k = |i: usize| [c[i][0], c[i][1], c[i][2]];
                let a = cross(sub(k(1), k(0)), sub(k(2), k(0)));
                let a = dot(a, a).sqrt();
                [s[0] + a * (e[0][0] + e[1][0] + e[2][0]), s[1] + a * (e[0][1] + e[1][1] + e[2][1]), s[2].max(e[0][2]).max(e[1][2]).max(e[2][2])]
            })
        };
        let sum = all(Back::Sheet);
        let mut s = 0;
        if sum[2] > 0.002 {
            match backs.kind(from, to, nn) {
                Back::Sheet => s = usize::from(sum[1] > sum[0]),
                Back::Wall => { all(Back::Wall); }
                Back::Post => {}
            }
        }
        let mut t = from;
        for (i, (c, e)) in cuts.iter().zip(&lit).enumerate() {
            while ends[t - from] <= i as u32 {
                t += 1;
            }
            for (k, v) in c.iter().enumerate() {
                let b = byte(e[k][s]) + if s == 1 { 128 } else { 0 };
                o.pos.extend_from_slice(&v[..3]);
                o.nrm.extend_from_slice(&v[3..6]);
                o.uv.extend_from_slice(&v[6..]);
                o.col.push(p.col[t * 3 + k]);
                o.extra.push(p.extra[t * 3 + k] & 0xff00_ffff | (255 - b) << 16);
            }
        }
        from = to;
    }
    let more = o.col.len() / 3 - n;
    *p = o;
    more
}

#[wasm_bindgen]
impl Landmark {
    /// The model's lamps' light worked into it (`rows`: LAMP floats each, in the scene; `off`: how far from true it may be
    /// between two corners, of 1): its opaque mesh has more triangles after, so `info` is read after this.
    pub fn lamps(&mut self, rows: &[f32], off: f32) {
        if let (Some(p), Some(l)) = (&mut self.parts[0], Lamps::of(rows)) {
            self.tris += light(p, &l, off) as f64;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    const LOOK: u32 = 0x40ff_0080;
    const OFF: f32 = 0.05;

    fn part(tris: &[[[f32; 3]; 3]], n: [f32; 3]) -> Part {
        let mut p = Part::default();
        for t in tris {
            for v in t {
                p.pos.extend(v);
                p.nrm.extend(n);
                p.uv.extend([v[0], v[1]]);
                p.col.push(7);
                p.extra.push(LOOK);
            }
        }
        p
    }
    fn bulb(x: f32, y: f32, z: f32) -> Vec<f32> { vec![x, y, z, 6.4, 276.0, 0.4, 0.0, 0.0, 0.0, 0.0, 1.0] }
    /// the light a vertex says (0..1 of its square root), and its side
    fn said(p: &Part, i: usize) -> (u32, bool) {
        let b = 255 - (p.extra[i] >> 16 & 255);
        (b & 127, b > 127)
    }

    /// a wall 9 m long and 3 high in two triangles, a lamp 2 m before its middle
    fn wall() -> Part {
        let (a, b, c, d) = ([0.0, 0.0, 0.0], [9.0, 0.0, 0.0], [9.0, 3.0, 0.0], [0.0, 3.0, 0.0]);
        part(&[[a, b, c], [a, c, d]], [0.0, 0.0, 1.0])
    }

    #[test]
    fn a_wall_is_cut_and_brightest_by_its_lamp() {
        let mut p = wall();
        let l = Lamps::of(&bulb(4.5, 2.2, 2.0)).unwrap();
        let more = light(&mut p, &l, OFF);
        assert!(more > 2 && more < 60, "{more}");
        let n = p.col.len();
        assert_eq!((p.pos.len(), p.nrm.len(), p.uv.len(), p.extra.len(), n % 3), (n * 3, n * 3, n * 2, n, 0));
        let (mut mid, mut end) = (0, 0);
        for i in 0..n {
            let (b, back) = said(&p, i);
            assert!(!back, "lit from behind");
            assert_eq!(p.extra[i] & 0xff00_ffff, LOOK & 0xff00_ffff);
            assert!((p.uv[i * 2] - p.pos[i * 3]).abs() < 1e-5);
            let d = (p.pos[i * 3] - 4.5).abs();
            if d < 1.2 { mid = mid.max(b); }
            if d > 4.4 { end = end.max(b); }
        }
        assert!(mid > 50 && end < mid / 2, "{mid} {end}");
        // what the corners say of the middle of each triangle is the light there
        for t in 0..n / 3 {
            let at: [f32; 3] = std::array::from_fn(|k| (0..3).map(|c| p.pos[(t * 3 + c) * 3 + k]).sum::<f32>() / 3.0);
            let say = (0..3).map(|c| said(&p, t * 3 + c).0 as f32 / 127.0).sum::<f32>() / 3.0;
            let is = (l.on(at, [0.0, 0.0, 1.0], Back::Sheet)[0] / MOST).sqrt();
            assert!((say - is).abs() < 0.1, "at {at:?} {say} for {is}");
        }
        // the same wall, no less of it
        let area: f32 = p.pos.as_chunks::<9>().0.iter().map(|t| ((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])).abs() * 0.5).sum();
        assert!((area - 27.0).abs() < 1e-3, "{area}");
    }

    #[test]
    fn nothing_opens_between_two_triangles() {
        let mut p = wall();
        light(&mut p, &Lamps::of(&[bulb(1.0, 2.2, 2.0), bulb(8.0, 1.0, 1.5)].concat()).unwrap(), OFF);
        let key = |i: usize| (p.pos[i * 3].to_bits(), p.pos[i * 3 + 1].to_bits());
        let mut edges: HashMap<_, i32> = HashMap::new();
        for t in 0..p.col.len() / 3 {
            for k in 0..3 {
                let (a, b) = (key(t * 3 + k), key(t * 3 + (k + 1) % 3));
                *edges.entry(if a < b { (a, b) } else { (b, a) }).or_default() += 1;
            }
        }
        for ((a, b), n) in edges {
            let v = [f32::from_bits(a.0), f32::from_bits(a.1), f32::from_bits(b.0), f32::from_bits(b.1)];
            let rim = (v[0] == v[2] && (v[0] == 0.0 || v[0] == 9.0)) || (v[1] == v[3] && (v[1] == 0.0 || v[1] == 3.0));
            assert_eq!(n, if rim { 1 } else { 2 }, "{v:?}");
        }
    }

    #[test]
    fn a_roof_is_lit_from_below_only() {
        // a sheet facing up, 3 m over the floor, the lamp under it; and one 30 m off, left as it was
        let mut p = part(&[[[0.0, 3.0, 0.0], [2.0, 3.0, 2.0], [2.0, 3.0, 0.0]], [[30.0, 3.0, 0.0], [38.0, 3.0, 8.0], [38.0, 3.0, 0.0]]], [0.0, 1.0, 0.0]);
        assert!(light(&mut p, &Lamps::of(&bulb(1.0, 2.0, 1.0)).unwrap(), OFF) < 6);
        let n = p.col.len();
        for i in 0..n - 3 {
            assert!(said(&p, i).1 && said(&p, i).0 > 60, "{:?}", said(&p, i));
        }
        for i in n - 3..n {
            assert_eq!(p.extra[i], LOOK);
        }
    }

    /// a box's four upright sides (x0, x1, z0, z1, 3 m high), each looking out
    fn body(x0: f32, x1: f32, z0: f32, z1: f32) -> Part {
        let mut all = Part::default();
        let mut side = |a: [f32; 2], b: [f32; 2], n: [f32; 3]| {
            let q = [[a[0], 0.0, a[1]], [b[0], 0.0, b[1]], [b[0], 3.0, b[1]], [a[0], 3.0, a[1]]];
            let p = part(&[[q[0], q[1], q[2]], [q[0], q[2], q[3]]], n);
            all.pos.extend(p.pos);
            all.nrm.extend(p.nrm);
            all.uv.extend(p.uv);
            all.col.extend(p.col);
            all.extra.extend(p.extra);
        };
        side([x0, z1], [x1, z1], [0.0, 0.0, 1.0]);
        side([x1, z0], [x0, z0], [0.0, 0.0, -1.0]);
        side([x1, z1], [x1, z0], [1.0, 0.0, 0.0]);
        side([x0, z0], [x0, z1], [-1.0, 0.0, 0.0]);
        all
    }

    #[test]
    fn a_wall_between_two_rooms_has_each_side_its_own_light() {
        // 8 m of wall, 12 cm thick: a weak lamp before it, a strong one behind it towards one end
        let mut p = body(0.0, 8.0, -0.12, 0.0);
        let mut weak = bulb(2.0, 2.2, 2.0);
        weak[4] = 60.0;
        let l = Lamps::of(&[weak, bulb(6.5, 2.2, -1.5)].concat()).unwrap();
        light(&mut p, &l, OFF);
        let (mut front, mut rear) = ([0u32; 2], [0u32; 2]);
        for i in 0..p.col.len() {
            let (b, back) = said(&p, i);
            assert!(!back, "a wall's hidden side counted");
            let end = usize::from(p.pos[i * 3] > 5.0);
            if p.nrm[i * 3 + 2] > 0.5 { front[end] = front[end].max(b); }
            if p.nrm[i * 3 + 2] < -0.5 { rear[end] = rear[end].max(b); }
        }
        // the front by the weak lamp, and none of the strong one's through it; the back the other way round
        assert!(front[0] > 20 && front[1] < front[0], "{front:?}");
        assert!(rear[1] > 50 && rear[0] < rear[1], "{rear:?}");
        let alone = {
            let mut q = body(0.0, 8.0, -0.12, 0.0);
            let mut weak = bulb(2.0, 2.2, 2.0);
            weak[4] = 60.0;
            light(&mut q, &Lamps::of(&weak).unwrap(), OFF);
            (0..q.col.len()).filter(|&i| q.nrm[i * 3 + 2] > 0.5).map(|i| said(&q, i).0).max().unwrap()
        };
        assert!(front[0].abs_diff(alone) < 3, "{front:?} {alone}");
    }

    #[test]
    fn a_post_has_the_rooms_light_all_round() {
        let mut p = body(0.0, 0.2, 0.0, 0.2);
        light(&mut p, &Lamps::of(&bulb(0.1, 2.0, 2.0)).unwrap(), OFF);
        for i in 0..p.col.len() {
            let (b, back) = said(&p, i);
            assert!(!back && b > 12, "{b} {back}");
        }
        // and a wall of such boards side by side is a wall
        let mut w = Part::default();
        for k in 0..12 {
            let q = body(k as f32 * 0.2, k as f32 * 0.2 + 0.195, 0.0, 0.1);
            w.pos.extend(q.pos);
            w.nrm.extend(q.nrm);
            w.uv.extend(q.uv);
            w.col.extend(q.col.iter().map(|c| c + k));
            w.extra.extend(q.extra);
        }
        light(&mut w, &Lamps::of(&bulb(1.2, 1.5, 1.5)).unwrap(), OFF);
        for i in 0..w.col.len() {
            if w.nrm[i * 3 + 2] < -0.5 && w.pos[i * 3] > 0.3 && w.pos[i * 3] < 2.1 {
                assert!(said(&w, i).0 < 4, "{} at {}", said(&w, i).0, w.pos[i * 3]);
            }
        }
    }

    #[test]
    fn a_sheet_takes_one_side_whole() {
        // an awning, one face: a strong lamp under one end, a weak one over the other
        let mut p = part(&[[[0.0, 3.0, 0.0], [9.0, 3.0, 2.0], [9.0, 3.0, 0.0]], [[0.0, 3.0, 0.0], [0.0, 3.0, 2.0], [9.0, 3.0, 2.0]]], [0.0, 1.0, 0.0]);
        let mut weak = bulb(8.0, 4.5, 1.0);
        weak[4] = 90.0;
        light(&mut p, &Lamps::of(&[bulb(1.5, 1.8, 1.0), weak].concat()).unwrap(), OFF);
        for i in 0..p.col.len() {
            assert!(said(&p, i).1, "a triangle of it on the other side");
        }
    }

    #[test]
    fn a_corner_that_is_no_number_ends_it() {
        let mut p = part(&[[[0.0, 1.0, 0.0], [f32::NAN, 1.0, 9.0], [9.0, 1.0, 0.0]], [[0.0, 1.0, 0.0], [f32::INFINITY, 1.0, 9.0], [9.0, 1.0, 0.0]]], [0.0, 1.0, 0.0]);
        assert!(light(&mut p, &Lamps::of(&bulb(4.0, 3.0, 2.0)).unwrap(), OFF) < 60);
    }

    #[test]
    fn a_flood_lights_its_own_way() {
        let mut row = bulb(0.0, 4.0, 0.0);
        row[3] = 46.0;
        row[4] = 3600.0;
        row[6..11].copy_from_slice(&[0.0, -0.5, 0.866, 0.2756, 0.866]);
        let l = Lamps::of(&row).unwrap();
        let up = [0.0, 1.0, 0.0];
        assert!(l.on([0.0, 0.0, 8.0], up, Back::Sheet)[0] > 0.3);
        assert_eq!(l.on([0.0, 0.0, -8.0], up, Back::Sheet)[0], 0.0);
        assert!(Lamps::of(&[]).is_none());
    }
}
