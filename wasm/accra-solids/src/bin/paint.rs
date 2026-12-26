//! What the buildings open at the ground are coloured with where they are drawn as their solids (Low and Medium, near the
//! camera: src/gen/opens.ts): each solid's triangle the colour of what the model draws there, and each building's walls and
//! roof for the closed block it is from afar:
//!   cargo run --release --bin paint -- <pipeline/cache/solids> <public/data/v1> <src/gen/opens.gen.ts>
//! Writes <data>/solids/<chunk>.rgb (a u16 a triangle, RGB565 of the sRGB colour, in the solids file's order; then two bits a
//! triangle, eight to a u16: how many layers lie right under it, which the simplified solids may have pressed into one plane;
//! then each building's panes, thinner than what the solids keep: how many, and fourteen numbers a pane: the solid part whose
//! ground it stands on, its colour, and four corners in centimetres as that part's are) and the table.
//! Run after `bake.mjs`; it reads what dump.mjs and bake.mjs wrote and leaves the solids as they are.
use accra_solids::items::{from_edge, inside, Item, Items, Tri};
use std::collections::HashMap;
use std::fmt::Write;
use std::path::PathBuf;

const CELL: f32 = 1.0;
/// a pane (dump.mjs PANE): never what a wall is coloured with
const PANE: [u8; 3] = [60, 69, 77];
/// how near under a face another counts as a layer of it (m; bake.mjs simplifies to 12 cm)
const LAYERS: f32 = 0.14;
/// a model with less of its sides in glass than this has no windows on its closed block either
const GLASS: f32 = 0.06;
/// panes nearer each other than this are drawn as one (m: a mullion), and no pane smaller than this is (m2)
const MULLION: f32 = 0.3;
const SMALL: f32 = 0.2;
/// many small ones joined that cover this share of the box round them are that box
const LATTICE: f32 = 0.85;
/// a pane so large (m2) that five places do not speak for it (`missing`)
const LARGE: f32 = 6.0;
/// how far in front of a pane a solid wall still stands for the wall the pane is in (m; its reveal), and how far before it the pane is laid
const REVEAL: f32 = 0.7;
const PROUD: f32 = 0.03;
/// how far behind the outline's wall a window over an open ground floor is still drawn on it (m: a gallery's, a round tower's)
const GALLERY: f32 = 6.0;
/// how near the outline's wall one counts as in it, and what is looked at in steps of (m)
const FLUSH: f32 = 0.1;
const STEP: f32 = 0.1;
/// a wall with more than one box of glass in this much of it is drawn plainer (m2)
const CROWDED: f32 = 4.0;
/// a model with little glass has its patches of another colour drawn on the outline's wall instead: how far from the wall's (red,
/// green and blue together, of 255 each), and none smaller than this (m2)
const OTHER: i32 = 90;
const PATCH: f32 = 1.5;
/// a paving or lawn laid on the terrain is drawn when the solids have this share of it
const WHOLE: f32 = 0.97;

type V = [f32; 3];
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn corners(t: &Tri) -> [V; 3] { [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]] }
/// a triangle's normal and its area
fn normal(c: &[V; 3]) -> (V, f32) {
    let n = cross(sub(c[1], c[0]), sub(c[2], c[0]));
    let l = dot(n, n).sqrt();
    if l < 1e-12 { ([0.0; 3], 0.0) } else { ([n[0] / l, n[1] / l, n[2] / l], l / 2.0) }
}
/// how far a point is from a triangle, squared (Ericson, Real-Time Collision Detection 5.1.5)
fn far(p: V, t: &[V; 3]) -> f32 {
    // (in f64: on a glass front 375 m long and 9 m high f32 was centimetres out)
    let (p, [a, b, c]) = (p.map(f64::from), t.map(|q| q.map(f64::from)));
    let sub = |a: [f64; 3], b: [f64; 3]| [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    let dot = |a: [f64; 3], b: [f64; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let (ab, ac, ap) = (sub(b, a), sub(c, a), sub(p, a));
    let to = |q: [f64; 3]| { let d = sub(p, q); dot(d, d) as f32 };
    let on = |v: f64, w: f64| [0, 1, 2].map(|k| a[k] + ab[k] * v + ac[k] * w);
    let (d1, d2) = (dot(ab, ap), dot(ac, ap));
    if d1 <= 0.0 && d2 <= 0.0 { return to(a); }
    let bp = sub(p, b);
    let (d3, d4) = (dot(ab, bp), dot(ac, bp));
    if d3 >= 0.0 && d4 <= d3 { return to(b); }
    let vc = d1 * d4 - d3 * d2;
    if vc <= 0.0 && d1 >= 0.0 && d3 <= 0.0 { return to(on(d1 / (d1 - d3), 0.0)); }
    let cp = sub(p, c);
    let (d5, d6) = (dot(ab, cp), dot(ac, cp));
    if d6 >= 0.0 && d5 <= d6 { return to(c); }
    let vb = d5 * d2 - d1 * d6;
    if vb <= 0.0 && d2 >= 0.0 && d6 <= 0.0 { return to(on(0.0, d2 / (d2 - d6))); }
    let va = d3 * d6 - d5 * d4;
    if va <= 0.0 && d4 - d3 >= 0.0 && d5 - d6 >= 0.0 { let w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return to(on(1.0 - w, w)); }
    let d = va + vb + vc;
    if d.abs() < 1e-20 { return to(a); }
    to(on(vb / d, vc / d))
}
fn lin(c: u8) -> f32 { let v = c as f32 / 255.0; if v <= 0.04045 { v / 12.92 } else { ((v + 0.055) / 1.055).powf(2.4) } }
fn srgb(v: f32) -> f32 { if v <= 0.0031308 { v * 12.92 } else { 1.055 * v.powf(1.0 / 2.4) - 0.055 } }
fn r565(c: [f32; 3]) -> u16 { let q = |v: f32, m: f32| (srgb(v).clamp(0.0, 1.0) * m).round() as u16; q(c[0], 31.0) << 11 | q(c[1], 63.0) << 5 | q(c[2], 31.0) }

/// a model's triangles by the metre they pass through
#[derive(Default)]
struct Model { t: Vec<[V; 3]>, n: Vec<V>, out: Vec<V>, c: Vec<[u8; 3]>, grid: HashMap<[i32; 3], Vec<u32>> }
impl Model {
    fn new(its: &Items, rgb: &[u8], it: &Item, near: &[[f32; 6]]) -> Model {
        let mut m = Model::default();
        for (_, a, n) in &it.parts {
            for k in *a..a + n {
                let t = corners(&its.tri(k));
                let lo: V = std::array::from_fn(|q| t[0][q].min(t[1][q]).min(t[2][q]) - 0.2);
                let hi: V = std::array::from_fn(|q| t[0][q].max(t[1][q]).max(t[2][q]) + 0.2);
                if !near.iter().any(|b| (0..3).all(|q| lo[q] <= b[q + 3] && hi[q] >= b[q])) { continue; }
                m.add(t, [rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]]);
            }
        }
        m
    }
    fn add(&mut self, t: [V; 3], c: [u8; 3]) -> bool {
        let lo: V = std::array::from_fn(|q| t[0][q].min(t[1][q]).min(t[2][q]) - 0.2);
        let hi: V = std::array::from_fn(|q| t[0][q].max(t[1][q]).max(t[2][q]) + 0.2);
        let (nn, area) = normal(&t);
        if area < 1e-7 { return false; }
        let id = self.t.len() as u32;
        let cell = |v: f32| (v / CELL).floor() as i32;
        for x in cell(lo[0])..=cell(hi[0]) { for y in cell(lo[1])..=cell(hi[1]) { for z in cell(lo[2])..=cell(hi[2]) {
            // (a big slanted face: only the metres its plane passes through)
            let mid = [(x as f32 + 0.5) * CELL, (y as f32 + 0.5) * CELL, (z as f32 + 0.5) * CELL];
            if dot(sub(mid, t[0]), nn).abs() > CELL * 0.87 + 0.2 { continue; }
            self.grid.entry([x, y, z]).or_default().push(id);
        } } }
        self.t.push(t);
        self.n.push(nn);
        self.c.push(c);
        true
    }
    /// the outermost face at a point that lies as `n` does (the game draws both its sides), from a little behind it to a reveal's depth before it: how far out, which
    fn front(&self, p: V, n: V) -> Option<(f32, usize)> {
        let mut best: Option<(f32, usize)> = None;
        for s in 0..=3 {
            let q: V = std::array::from_fn(|a| p[a] + n[a] * REVEAL * s as f32 / 3.0);
            let Some(l) = self.grid.get(&q.map(|v| (v / CELL).floor() as i32)) else { continue };
            for &k in l {
                let k = k as usize;
                if dot(self.n[k], n).abs() < 0.95 { continue; }
                // (where the way out meets it: a large face the bake left a few centimetres out of true was missed by its first corner)
                let h = dot(sub(self.t[k][0], p), self.n[k]) / dot(n, self.n[k]);
                if (-0.1..=REVEAL).contains(&h) && best.is_none_or(|b| h > b.0) && far(std::array::from_fn(|a| p[a] + n[a] * h), &self.t[k]) < 1e-4 { best = Some((h, k)); }
            }
        }
        best
    }
    /// what a pane has to be laid over: all of it if it is small; of a large one the boxes where the model shows it, no band or
    /// mullion over it, and the solids (`o`) do not (the five places `lay` looks at can all fall on bands: one pane of 41 by 30 m
    /// went over the whole grid of Standard Chartered's north side). `next`: the solids at the model's other footprints, who see to
    /// their own (half of a glass front 375 m long at Terminal 3 is its neighbour's)
    fn missing(&self, o: &Model, next: &Model, q: [V; 4], n: V) -> Vec<([V; 4], Option<f32>)> {
        let side = |a: V, b: V| dot(sub(b, a), sub(b, a)).sqrt();
        let (l, t) = (side(q[0], q[1]), side(q[1], q[2]));
        if l * t < LARGE { return vec![(q, None)]; }
        // (steps of 10 cm, wider ones on a front longer than 100 m)
        let k = (l.max(t) / (STEP * 1000.0)).ceil().max(1.0);
        let (w, h) = ((l / (STEP * k)).ceil() as usize, (t / (STEP * k)).ceil() as usize);
        let at = |x: f32, y: f32| -> V { std::array::from_fn(|a| (q[0][a] * (1.0 - x) + q[1][a] * x) * (1.0 - y) + (q[3][a] * (1.0 - x) + q[2][a] * x) * y) };
        let (mut shown, mut on, mut out) = (0usize, vec![false; w * h], vec![0.0f32; w * h]);
        for y in 0..h { for x in 0..w {
            let p = at((x as f32 + 0.5) / w as f32, (y as f32 + 0.5) / h as f32);
            if self.front(p, n).is_none_or(|f| self.c[f.1] != PANE) { continue; }
            shown += 1;
            let f = o.front(p, n);
            on[y * w + x] = f.map_or_else(|| next.front(p, n).is_none(), |f| o.c[f.1] != PANE);
            out[y * w + x] = f.map_or(0.0, |f| f.0);
        } }
        let gone = on.iter().filter(|&&g| g).count();
        if shown == 0 || gone == shown { return vec![(q, None)]; }
        let mut made = boxed(on.clone(), w, h, (MULLION / (STEP * k)).round() as usize, PATCH / (k * k), false);
        // (a ragged edge makes many: the one box round them)
        if made.len() > 12 { made = made.into_iter().reduce(|a, b| [a[0].min(b[0]), a[1].min(b[1]), a[2].max(b[2]), a[3].max(b[3])]).into_iter().collect(); }
        made.iter().map(|b| {
            // (as far out as the wall it hides, so the bars stay before it)
            let [x0, y0, x1, y1] = b.map(|v| (v / STEP).round() as usize);
            let up = (y0..y1.min(h)).flat_map(|y| (x0..x1.min(w)).map(move |x| y * w + x)).filter(|&i| on[i]).map(|i| out[i]).fold(0.0, f32::max);
            let b = [b[0] / l, b[1] / t, b[2] / l, b[3] / t].map(|v| (v * k).min(1.0));
            ([at(b[0], b[1]), at(b[2], b[1]), at(b[2], b[3]), at(b[0], b[3])], Some(up))
        }).collect()
    }
    /// a pane just before the wall the solids have there, and whose ground it stands on (none: they have it themselves)
    fn lay(&self, of: &[usize], q: [V; 4], n: V, wide: bool, c: [u8; 3], up: Option<f32>) -> Option<(usize, [V; 4], [u8; 3])> {
        let mid: V = std::array::from_fn(|k| (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4.0);
        let hits: Vec<(f32, usize)> = std::iter::once(mid).chain(q.iter().map(|c| std::array::from_fn(|k| c[k] + (mid[k] - c[k]) * 0.2))).filter_map(|p| self.front(p, n)).collect();
        // (a big one on the outline is laid all the same: five places do not speak for all of it)
        let big = wide && dot(sub(q[1], q[0]), sub(q[1], q[0])).sqrt() * dot(sub(q[2], q[1]), sub(q[2], q[1])).sqrt() > 25.0;
        if !big && up.is_none() && c == PANE && hits.iter().filter(|h| self.c[h.1] == PANE).count() > 2 { return None; }
        let up = if let Some(up) = up { up } else if hits.len() > 2 { hits.iter().map(|h| h.0).fold(0.0, f32::max) } else { 0.0 } + if wide && c == PANE { 2.0 * PROUD } else { PROUD };
        // (the wall's it is in, or the nearest solid's)
        let part = hits.iter().map(|h| of[h.1]).find(|&p| p != usize::MAX).unwrap_or_else(|| (0..self.t.len()).filter(|&k| of[k] != usize::MAX).min_by(|&a, &b| far(mid, &self.t[a]).total_cmp(&far(mid, &self.t[b]))).map_or(0, |k| of[k]));
        Some((part, q.map(|v| std::array::from_fn(|k| v[k] + n[k] * up)), c))
    }
    /// the glass seen straight before a stretch of the outline's wall (from `p` along `u` for `l` m, `z0` to `z1` up, `n` out of it):
    /// boxes on it, along and up, those a mullion apart as one; and for a building with little (`wall`: the colour of its walls)
    /// what is of another colour
    fn lit(&self, list: &[usize], p: [f32; 2], u: V, n: V, l: f32, z0: f32, z1: f32, wall: Option<[u8; 3]>) -> Vec<([f32; 4], [u8; 3])> {
        let (w, h) = ((l / STEP).ceil() as usize, ((z1 - z0) / STEP).ceil() as usize);
        let mut near = vec![(f32::MAX, PANE); w * h];
        for &k in list {
            let [a, b, c] = self.t[k].map(|c| { let d = [c[0] - p[0], c[1] - p[1], 0.0]; [dot(d, u) / STEP, (c[2] - z0) / STEP, -dot(d, n)] });
            let area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
            if area.abs() < 1e-9 { continue; }
            let span = |q: usize, m: usize| (a[q].min(b[q]).min(c[q]).floor().max(0.0) as usize)..(a[q].max(b[q]).max(c[q]).ceil().clamp(0.0, m as f32) as usize);
            for y in span(1, h) { for x in span(0, w) {
                let (i, j) = (x as f32 + 0.5, y as f32 + 0.5);
                let s = ((i - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (j - a[1])) / area;
                let t = ((b[0] - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / area;
                if s < 0.0 || t < 0.0 || s + t > 1.0 { continue; }
                let z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t;
                // (another wing before it is not looked at)
                let e = &mut near[y * w + x];
                if z > -2.0 && z < e.0 { *e = (z, self.c[k]); }
            } }
        }
        let there = |&(z, _): &(f32, [u8; 3])| (-FLUSH..GALLERY).contains(&z);
        let set = |on: Vec<bool>, small: f32| {
            let all = on.iter().filter(|&&g| g).count() as f32 * STEP * STEP;
            // (a wall of many small ones, or of ones too small to keep, a lattice before its glass, is joined over wider gaps)
            let mut made = Vec::new();
            for gap in [MULLION, 0.7, 1.5] {
                made = boxed(on.clone(), w, h, (gap / STEP).round() as usize, small, gap > MULLION);
                let joined = made.iter().map(|b| (b[2] - b[0]) * (b[3] - b[1])).sum::<f32>();
                // (a lattice joined but for a strip or a row of holes between is one pane: they were left as torn white bits)
                let whole = made.iter().copied().reduce(|a, b| [a[0].min(b[0]), a[1].min(b[1]), a[2].max(b[2]), a[3].max(b[3])]).unwrap_or_default();
                if gap > MULLION && joined > LATTICE * (whole[2] - whole[0]) * (whole[3] - whole[1]) { made = vec![whole]; }
                if made.len() as f32 * CROWDED < l * (z1 - z0) && joined > 0.6 * all { break; }
            }
            made
        };
        let mut out: Vec<([f32; 4], [u8; 3])> = Vec::new();
        if let Some(wall) = wall {
            for b in set(near.iter().map(|e| there(e) && e.1 != PANE && (0..3).map(|k| (e.1[k] as i32 - wall[k] as i32).abs()).sum::<i32>() > OTHER).collect(), PATCH) {
                let px = b.map(|v| (v / STEP).round() as usize);
                let (mut sum, mut n) = ([0u32; 3], 0u32);
                for y in px[1]..px[3] { for e in &near[y * w + px[0]..y * w + px[2]] { if there(e) { for k in 0..3 { sum[k] += e.1[k] as u32; } n += 1; } } }
                out.push((b, sum.map(|v| (v / n.max(1)) as u8)));
            }
        }
        out.extend(set(near.iter().map(|e| there(e) && e.1 == PANE).collect(), SMALL).into_iter().map(|b| (b, PANE)));
        out.into_iter().map(|(b, c)| ([b[0], z0 + b[1], b[2].min(l), (z0 + b[3]).min(z1)], c)).collect()
    }
    /// the model's panes seen from eight sides (`list`: its faces at this footprint), as few as they can be drawn with: one for
    /// a row or a column of them a mullion apart, each just before the wall the solids have there (`o`; `of`: whose part a triangle is). What `shut` says is behind the outline is left to `lit`
    fn panes(&self, list: &[usize], o: &Model, next: &Model, of: &[usize], side: V, shut: impl Fn(V) -> bool) -> Vec<(usize, [V; 4], [u8; 3])> {
        // (each with whether it is seen from behind: a model's panes look either way)
        let mut seen: Vec<(usize, bool)> = (0..8).flat_map(|k| {
            let (s, c) = (k as f32 * std::f32::consts::FRAC_PI_4).sin_cos();
            let d = [side[0] * c - side[1] * s, side[0] * s + side[1] * c, 0.0];
            self.seen(list, d, [0.0, 0.0, 1.0], 0.2).into_iter().map(move |k| (k, d)).collect::<Vec<_>>()
        }).filter(|&(k, _)| self.c[k] == PANE && self.n[k][2].abs() < 0.35).map(|(k, d)| (k, dot(self.n[k], d) > 0.0)).collect();
        seen.sort_unstable();
        seen.dedup();
        // the planes they lie in: the way they look, and how far out (each with its triangles' boxes in it)
        type Boxed = ([f32; 4], f32, [V; 3]);
        let mut planes: std::collections::BTreeMap<[i32; 4], (V, Vec<Boxed>)> = Default::default();
        for (k, back) in seen {
            let (n, t) = (if back { self.n[k].map(|v| -v) } else { self.n[k] }, self.t[k]);
            let key = [(n[0] * 40.0).round() as i32, (n[1] * 40.0).round() as i32, (n[2] * 40.0).round() as i32, (dot(n, t[0]) * 40.0).round() as i32];
            let (n, l) = planes.entry(key).or_insert((n, Vec::new()));
            let (u, v) = frame(*n);
            let q = t.map(|c| [dot(c, u), dot(c, v)]);
            let (lo, hi) = (|a: usize| q[0][a].min(q[1][a]).min(q[2][a]), |a: usize| q[0][a].max(q[1][a]).max(q[2][a]));
            l.push(([lo(0), lo(1), hi(0), hi(1)], normal(&t).1, t));
        }
        let mut out = Vec::new();
        for (n, l) in planes.into_values() {
            let ((u, v), w) = (frame(n), dot(n, l[0].2[0]));
            // two triangles that fill one box are a pane; what is not square to its wall stays the triangles it is
            let mut boxes: Vec<([f32; 4], f32, Vec<[V; 3]>)> = Vec::new();
            for (b, a, t) in l {
                match boxes.iter_mut().find(|q| (0..4).all(|k| (q.0[k] - b[k]).abs() < 0.02)) { Some(q) => { q.1 += a; q.2.push(t); } None => boxes.push((b, a, vec![t])) }
            }
            let mut rects: Vec<[f32; 4]> = Vec::new();
            let mut odd: Vec<[V; 4]> = Vec::new();
            for (b, a, t) in boxes {
                if a > 0.92 * (b[2] - b[0]) * (b[3] - b[1]) { rects.push(b); } else { odd.extend(t.into_iter().filter(|t| normal(t).1 > SMALL / 2.0).map(|t| [t[0], t[1], t[2], t[2]])); }
            }
            for a in [0usize, 1] {
                // (along the wall, then up it)
                let c = 1 - a;
                rects.sort_by(|p, q| ((p[c] * 20.0).round(), (p[c + 2] * 20.0).round()).partial_cmp(&((q[c] * 20.0).round(), (q[c + 2] * 20.0).round())).unwrap().then(p[a].total_cmp(&q[a])));
                let mut made: Vec<[f32; 4]> = Vec::new();
                for r in &rects {
                    match made.last_mut() {
                        Some(l) if (l[c] - r[c]).abs() < 0.06 && (l[c + 2] - r[c + 2]).abs() < 0.06 && r[a] - l[a + 2] < MULLION => { l[a + 2] = l[a + 2].max(r[a + 2]); }
                        _ => made.push(*r),
                    }
                }
                rects = made;
            }
            let at = |x: f32, y: f32| -> V { std::array::from_fn(|k| u[k] * x + v[k] * y + n[k] * w) };
            let all = rects.into_iter().filter(|r| (r[2] - r[0]) * (r[3] - r[1]) > SMALL).map(|r| [at(r[0], r[1]), at(r[2], r[1]), at(r[2], r[3]), at(r[0], r[3])]).chain(odd);
            for q in all {
                if !shut(std::array::from_fn(|k| (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4.0)) { out.extend(self.missing(o, next, q, n).into_iter().filter_map(|(q, up)| o.lay(of, q, n, false, PANE, up))); }
            }
        }
        out
    }
    /// what is drawn at a point of a face that looks along `n`: which triangle, and how far off it is
    fn at(&self, p: V, n: V) -> Option<(usize, f32)> {
        let l = self.grid.get(&p.map(|v| (v / CELL).floor() as i32))?;
        let mut best = (f32::MAX, 0usize);
        for &k in l {
            let k = k as usize;
            let c = dot(n, self.n[k]);
            // (the face that looks the same way; a wall drawn from one side only is its back's too)
            let d = far(p, &self.t[k]).sqrt() + (1.0 - c.abs()) * 0.4 + if c < 0.0 { 0.03 } else { 0.0 };
            if d < best.0 { best = (d, k); }
        }
        if best.0 == f32::MAX { return None; }
        // (two faces in one plane, a finish laid on a slab at the slab's own height: one colour for both, the one laid last)
        let last = l.iter().map(|&k| k as usize).filter(|&k| k > best.1 && dot(self.n[best.1], self.n[k]) > 0.999 && (far(p, &self.t[k]).sqrt() - far(p, &self.t[best.1]).sqrt()).abs() < 0.002 && dot(sub(self.t[k][0], self.t[best.1][0]), self.n[k]).abs() < 0.002).max();
        Some((last.unwrap_or(best.1), best.0))
    }
    /// how much of the model's faces has another face of another colour in the same plane (m2, by three points of each)
    fn twice(&self) -> f32 {
        (0..self.t.len()).map(|k| {
            let t = &self.t[k];
            let n = [[0.6f32, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]].iter().filter(|w| {
                let p: V = std::array::from_fn(|a| (0..3).map(|q| t[q][a] * w[q]).sum());
                self.grid.get(&p.map(|v| (v / CELL).floor() as i32)).is_some_and(|l| l.iter().map(|&j| j as usize).any(|j| j < k && self.c[j] != self.c[k] && dot(self.n[j], self.n[k]) > 0.999 && far(p, &self.t[j]) < 1e-6))
            }).count();
            normal(t).1 * n as f32 / 3.0
        }).sum()
    }
    /// the way each face looks to who sees it from outside: turned round where it is only seen from behind, from eight sides and from
    /// above. The north side of the Qodesh's hall, windows and wall, is drawn inside out: the wall counted as laid on them
    fn turn(&mut self) {
        let all: Vec<usize> = (0..self.t.len()).collect();
        let mut seen = vec![[false; 2]; self.t.len()];
        // (level from eight sides, and down at 45 degrees from four)
        for k in 0..12 {
            let (s, c) = (k as f32 * std::f32::consts::FRAC_PI_4 * if k < 8 { 1.0 } else { 2.0 }).sin_cos();
            let h = if k < 8 { 0.0 } else { std::f32::consts::FRAC_1_SQRT_2 };
            let w = (1.0 - h * h).sqrt();
            let d = [c * w, s * w, -h];
            for f in self.seen(&all, d, [c * h, s * h, w], 0.2) { seen[f][(dot(self.n[f], d) > 0.0) as usize] = true; }
        }
        for f in self.seen(&all, [0.0, 0.0, -1.0], [0.0, 1.0, 0.0], 0.2) { seen[f][(self.n[f][2] < 0.0) as usize] = true; }
        self.out = self.n.iter().zip(seen).map(|(n, s)| if s[1] && !s[0] { n.map(|v| -v) } else { *n }).collect();
    }
    /// how many faces lie right under face `k` at a point by it (a stripe on a beam, a finish on a roof), looking the same way (`turn`)
    fn over(&self, k: usize, p: V) -> usize {
        let Some(l) = self.grid.get(&p.map(|v| (v / CELL).floor() as i32)) else { return 0 };
        let n = self.out[k];
        let up = |j: usize| dot(sub(self.t[j][0], p), self.n[j]) / dot(n, self.n[j]);
        let top = up(k);
        let mut under: Vec<f32> = l.iter().map(|&j| j as usize).filter(|&j| j != k && dot(n, self.out[j]) > 0.98).filter_map(|j| {
            let h = up(j);
            (top - h > 0.002 && top - h < LAYERS && far([0, 1, 2].map(|q| p[q] + n[q] * h), &self.t[j]) < 1e-5).then_some(h)
        }).collect();
        under.sort_by(f32::total_cmp);
        under.dedup_by(|a, b| (*a - *b).abs() < 0.003);
        under.len().min(3)
    }
    /// what is seen of the triangles in `list` from far off along `d` (`up`: the picture's upward), a pixel each `px` m
    fn seen(&self, list: &[usize], d: V, up: V, px: f32) -> Vec<usize> {
        let r = cross(d, up);
        let flat = |t: &[V; 3]| t.map(|c| [dot(c, r) / px, dot(c, up) / px, dot(c, d)]);
        let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
        for &k in list { for c in flat(&self.t[k]) { for q in 0..2 { lo[q] = lo[q].min(c[q]); hi[q] = hi[q].max(c[q]); } } }
        if list.is_empty() { return Vec::new(); }
        let (w, h) = ((hi[0] - lo[0]).ceil() as usize + 1, (hi[1] - lo[1]).ceil() as usize + 1);
        let mut near = vec![(f32::MAX, usize::MAX); w * h];
        for &k in list {
            let [a, b, c] = flat(&self.t[k]).map(|c| [c[0] - lo[0], c[1] - lo[1], c[2]]);
            let area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
            if area.abs() < 1e-9 { continue; }
            let span = |q: usize| (a[q].min(b[q]).min(c[q]).floor() as usize, a[q].max(b[q]).max(c[q]).ceil() as usize);
            for y in span(1).0..=span(1).1.min(h - 1) { for x in span(0).0..=span(0).1.min(w - 1) {
                let (u, v) = (x as f32 + 0.5, y as f32 + 0.5);
                let s = ((u - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (v - a[1])) / area;
                let t = ((b[0] - a[0]) * (v - a[1]) - (u - a[0]) * (b[1] - a[1])) / area;
                if s < 0.0 || t < 0.0 || s + t > 1.0 { continue; }
                let z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t;
                let e = &mut near[y * w + x];
                if z < e.0 { *e = (z, k); }
            } }
        }
        near.into_iter().filter(|e| e.1 != usize::MAX).map(|e| e.1).collect()
    }
}

/// what is set in a picture (`w` by `h`, STEP a pixel) as boxes (m), those within `gap` pixels of each other as one, none under
/// `small` m2; `ends`: those that near the picture's edge go to it (the glass behind a lattice: a torn strip was left at the wall's end)
fn boxed(mut on: Vec<bool>, w: usize, h: usize, gap: usize, small: f32, ends: bool) -> Vec<[f32; 4]> {
    let mut shut = |from: usize, by: usize, n: usize| {
        // (counted from one, nought the edge before it)
        let mut last = ends.then_some(0);
        for k in 1..=n + ends as usize {
            if k <= n && !on[from + (k - 1) * by] { continue; }
            if let Some(l) = last { if k - l > 1 && k - l <= gap + 1 && (l > 0 || k <= n) { for q in l + 1..k { on[from + (q - 1) * by] = true; } } }
            last = Some(k);
        }
    };
    for y in 0..h { shut(y * w, 1, w); }
    for x in 0..w { shut(x, w, h); }
    // rows of the same reach are one box
    let mut open: Vec<[usize; 4]> = Vec::new();
    let mut done: Vec<[usize; 4]> = Vec::new();
    for y in 0..=h {
        let mut runs: Vec<[usize; 2]> = Vec::new();
        if y < h { let mut x = 0; while x < w { if on[y * w + x] { let a = x; while x < w && on[y * w + x] { x += 1; } runs.push([a, x]); } else { x += 1; } } }
        let (mut keep, mut left) = (Vec::new(), runs);
        for mut b in open {
            match left.iter().position(|r| r[0].abs_diff(b[0]) <= 2 && r[1].abs_diff(b[2]) <= 2) { Some(k) => { left.swap_remove(k); b[3] = y + 1; keep.push(b); } None => done.push(b) }
        }
        keep.extend(left.into_iter().map(|r| [r[0], y, r[1], y + 1]));
        open = keep;
    }
    done.into_iter().map(|b| b.map(|v| v as f32 * STEP)).filter(|b| (b[2] - b[0]) * (b[3] - b[1]) > small).collect()
}

/// a wall's own two directions, along it and up it (its normal's third)
fn frame(n: V) -> (V, V) {
    let l = (n[0] * n[0] + n[1] * n[1]).sqrt().max(1e-6);
    let u = [-n[1] / l, n[0] / l, 0.0];
    (u, cross(n, u))
}

/// the colour most of an area has: the heaviest of 12 bits' worth, its mean
fn most(of: impl Iterator<Item = ([u8; 3], f32)>) -> Option<u16> {
    let mut bins: HashMap<[u8; 3], (f32, [f32; 3])> = HashMap::new();
    for (c, a) in of {
        if c == PANE { continue; }
        let b = bins.entry(c.map(|v| v >> 4)).or_default();
        b.0 += a;
        for k in 0..3 { b.1[k] += lin(c[k]) * a; }
    }
    // (two of the same weight: always the same one)
    bins.into_iter().max_by(|a, b| a.1.0.total_cmp(&b.1.0).then(a.0.cmp(&b.0))).map(|(_, b)| r565(b.1.map(|v| v / b.0)))
}

struct Bytes(Vec<u8>, usize);
impl Bytes {
    fn u32(&mut self) -> usize { self.1 += 4; u32::from_le_bytes(self.0[self.1 - 4..self.1].try_into().unwrap()) as usize }
    fn f32(&mut self) -> f32 { self.1 += 4; f32::from_le_bytes(self.0[self.1 - 4..self.1].try_into().unwrap()) }
    fn f64(&mut self) -> f64 { self.1 += 8; f64::from_le_bytes(self.0[self.1 - 8..self.1].try_into().unwrap()) }
    fn u16s(&mut self, n: usize) -> Vec<u16> { let v = self.0[self.1..self.1 + n * 2].as_chunks::<2>().0.iter().map(|b| u16::from_le_bytes(*b)).collect(); self.1 = (self.1 + n * 2 + 3) & !3; v }
}
struct Part { at: [f64; 2], how: usize, v: Vec<u16>, i: Vec<u16> }
impl Part {
    fn read(b: &mut Bytes) -> Part {
        let at = [b.f64(), b.f64()];
        for _ in 0..4 { b.u32(); }
        let (how, nv, w, s) = (b.u32(), b.u32(), b.u32(), b.u32());
        Part { at, how, v: b.u16s(nv * 3), i: b.u16s(w + s) }
    }
    /// a corner from its item's origin (m)
    fn corner(&self, k: usize, of: [f64; 2]) -> [f64; 3] { let c = |q: usize| self.v[k * 3 + q] as i16 as f64 / 100.0; [self.at[0] - of[0] + c(0), self.at[1] - of[1] + c(1), c(2)] }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (dir, data) = (PathBuf::from(&a[0]), PathBuf::from(&a[1]));
    let kinds = ["landmark", "spec"].map(|k| (Items::read(&dir, k), std::fs::read(dir.join(format!("{k}.rgb"))).expect("run tools/solids/dump.mjs first")));
    let cm = |x: f64, y: f64| ((x * 100.0).round() as i64, (y * 100.0).round() as i64);
    // which model draws a footprint: a hand-built one before a street's (bake.mjs)
    let mut draws: HashMap<(i64, i64), (usize, usize, usize)> = HashMap::new();
    for (k, (its, _)) in kinds.iter().enumerate() {
        for (i, it) in its.list.iter().enumerate() {
            for (f, m) in it.meta["feet"].as_array().unwrap().iter().enumerate() { draws.entry(cm(m["at"][0].as_f64().unwrap(), m["at"][1].as_f64().unwrap())).or_insert((k, i, f)); }
        }
    }
    let man: serde_json::Value = serde_json::from_slice(&std::fs::read(data.join("manifest.json")).unwrap()).unwrap();
    let fr = &man["frame"];
    let (x0, y0, ch) = (fr["detail"][0].as_f64().unwrap(), fr["detail"][1].as_f64().unwrap(), fr["chunk"].as_f64().unwrap());
    let mut files: Vec<_> = std::fs::read_dir(data.join("solids")).unwrap().map(|e| e.unwrap().path()).filter(|p| p.extension().is_some_and(|e| e == "bin")).collect();
    files.sort();
    // the pavings and lawns laid on the terrain of which the solids have a part only: a torn-off corner of a lawn is not drawn
    // (the thin ones; pick.rs `laid` took the others whole). Their triangles by their corners, to the centimetre
    let cms = |t: [[f64; 3]; 3]| { let mut t = t.map(|c| c.map(|v| (v * 100.0).round() as i64)); t.sort_unstable(); t };
    let (its, rgb) = &kinds[0];
    let mut laid: Vec<(f32, f32)> = Vec::new();
    let mut lies: HashMap<(usize, [[i64; 3]; 3]), usize> = HashMap::new();
    for (i, it) in its.list.iter().enumerate() {
        for l in its.laid(it, rgb) {
            for &k in &l.tris { lies.insert((i, cms(corners(&its.tri(k)).map(|c| c.map(f64::from)))), laid.len()); }
            laid.push((l.area, 0.0));
        }
    }
    let mut rows: Vec<(String, Vec<[f64; 5]>)> = Vec::new();
    let mut boxes: HashMap<(i64, i64), [f64; 4]> = HashMap::new();
    let grow = |boxes: &mut HashMap<(i64, i64), [f64; 4]>, key: (i64, i64), x: f64, y: f64| {
        let b = boxes.entry(key).or_insert([f64::MAX, f64::MAX, f64::MIN, f64::MIN]);
        *b = [b[0].min(x), b[1].min(y), b[2].max(x), b[3].max(y)];
    };
    // a hand-built model's solids at all its footprints (each with which), from its origin
    let mut whole: HashMap<usize, Vec<(usize, [V; 3])>> = HashMap::new();
    for path in &files {
        let mut b = Bytes(std::fs::read(path).unwrap(), 4);
        for _ in 0..b.u32() {
            let (at, _, _, n) = ([b.f64(), b.f64()], b.f32(), b.f32(), b.u32());
            b.u32();
            let of = draws.get(&cm(at[0], at[1])).filter(|d| d.0 == 0);
            for _ in 0..n {
                let p = Part::read(&mut b);
                if let Some(&(_, i, f)) = of { whole.entry(i).or_default().extend(p.i.as_chunks::<3>().0.iter().map(|t| (f, t.map(|k| p.corner(k as usize, its.list[i].at).map(|v| v as f32))))); }
                if let Some(&(_, i, _)) = of.filter(|_| p.how == 4) {
                    for t in p.i.as_chunks::<3>().0 {
                        let c = t.map(|k| p.corner(k as usize, its.list[i].at));
                        if let Some(&l) = lies.get(&(i, cms(c))) { laid[l].1 += normal(&c.map(|c| c.map(|v| v as f32))).1; }
                    }
                }
            }
        }
    }
    let (mut done, mut lost, mut off, mut bytes, mut layered, mut set, mut blank, mut hidden) = (0usize, 0usize, 0usize, 0usize, 0usize, 0usize, 0usize, 0usize);
    let made: Vec<_> = files.iter().map(|path| {
        let key = path.file_stem().unwrap().to_str().unwrap().to_string();
        let (ci, cj) = key.split_once('_').map(|(i, j)| (i.parse::<i64>().unwrap(), j.parse::<i64>().unwrap())).unwrap();
        let mut b = Bytes(std::fs::read(path).unwrap(), 4);
        let (mut out, mut row): (Vec<u16>, Vec<[f64; 5]>) = (Vec::new(), Vec::new());
        let (mut ranks, mut glazed): (Vec<u16>, Vec<u16>) = Default::default();
        let pane = r565(PANE.map(lin));
        for _ in 0..b.u32() {
            let (at, cut, top, n) = ([b.f64(), b.f64()], b.f32(), b.f32(), b.u32());
            b.u32();
            let parts: Vec<Part> = (0..n).map(|_| Part::read(&mut b)).collect();
            let &(k, i, f) = draws.get(&cm(at[0], at[1])).unwrap_or_else(|| panic!("{key}: no model draws the footprint at {at:?}"));
            let (its, rgb) = &kinds[k];
            let it = &its.list[i];
            let foot = &it.feet[f];
            if parts.is_empty() && cut <= 0.0 { row.push([at[0], at[1], -2.0, -2.0, 0.0]); glazed.push(0); continue; }
            for p in foot.rings.iter().flatten() { grow(&mut boxes, (ci, cj), it.at[0] + p[0] as f64, it.at[1] + p[1] as f64); }
            let local = |p: &Part, k: usize| -> V { p.corner(k, it.at).map(|v| v as f32) };
            // (a part the simplifier left nothing of has no box: one without end had the stands' chunk drawn from everywhere)
            let mut near: Vec<[f32; 6]> = parts.iter().filter(|p| !p.v.is_empty()).map(|p| (0..p.v.len() / 3).fold([f32::MAX, f32::MAX, f32::MAX, f32::MIN, f32::MIN, f32::MIN], |b, k| { let c = local(p, k); std::array::from_fn(|q| if q < 3 { b[q].min(c[q]) } else { b[q].max(c[q - 3]) }) })).collect();
            for b in &near { grow(&mut boxes, (ci, cj), it.at[0] + b[0] as f64, it.at[1] + b[1] as f64); grow(&mut boxes, (ci, cj), it.at[0] + b[3] as f64, it.at[1] + b[4] as f64); }
            let ring = &foot.rings[0];
            near.push(ring.iter().fold([f32::MAX, f32::MAX, -5.0, f32::MIN, f32::MIN, 500.0], |b, p| [b[0].min(p[0]), b[1].min(p[1]), b[2], b[3].max(p[0]), b[4].max(p[1]), b[5]]));
            let mut m = Model::new(its, rgb, it, &near);
            m.turn();
            let tw = m.twice();
            if tw > 1.0 { println!("  {} {}: {tw:.0} m2 of faces with another in the same plane", it.id, it.name); }
            // (its solids, whose part each is, and over an open ground floor its outline's walls)
            let (mut o, mut of) = (Model::default(), Vec::new());
            for (part, p) in parts.iter().enumerate() {
                for t in p.i.as_chunks::<3>().0 {
                    let c = t.map(|k| local(p, k as usize));
                    let (nn, _) = normal(&c);
                    let mut sum = ([0.0f32; 3], 0.0f32);
                    let mut rank = 0;
                    for w in [[1.0f32 / 3.0; 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7], [0.45, 0.45, 0.1], [0.45, 0.1, 0.45], [0.1, 0.45, 0.45]] {
                        let q: V = std::array::from_fn(|a| (0..3).map(|k| c[k][a] * w[k]).sum());
                        if let Some((k, d)) = m.at(q, nn) { if d < 0.5 { for a in 0..3 { sum.0[a] += lin(m.c[k][a]); } sum.1 += 1.0; rank = rank.max(m.over(k, q)); } else { off += 1; } }
                    }
                    if sum.1 == 0.0 { lost += 1; }
                    done += 1;
                    // (0: not drawn. Black itself is a little blue)
                    let torn = k == 0 && p.how == 4 && lies.get(&(i, cms(t.map(|k| p.corner(k as usize, it.at))))).is_some_and(|&l| laid[l].1 < WHOLE * laid[l].0);
                    hidden += torn as usize;
                    out.push(if torn { 0 } else if sum.1 > 0.0 { r565(sum.0.map(|v| v / sum.1)).max(1) } else { 0xa514 });
                    let at = out.len() - 1;
                    if at % 8 == 0 { ranks.push(0); }
                    ranks[at / 8] |= (rank as u16) << (at % 8 * 2);
                    layered += (rank > 0) as usize;
                    if o.add(c, if out[at] == pane { PANE } else { [0; 3] }) { of.push(part); }
                }
            }
            // its walls and its roof as they are seen from its four sides and from above, over where it closes (or all of it)
            let over = |hi: f32| (0..m.t.len()).filter_map(|k| {
                let t = &m.t[k];
                let c: V = std::array::from_fn(|a| (t[0][a] + t[1][a] + t[2][a]) / 3.0);
                (c[2] > hi && (inside(foot, c[0], c[1]) || from_edge(foot, c[0], c[1]) < 1.5)).then_some(k)
            }).collect::<Vec<_>>();
            let list = over(if cut > 0.0 { cut } else { 0.3 });
            let long = (0..ring.len()).map(|k| { let (p, q) = (ring[k], ring[(k + 1) % ring.len()]); [q[0] - p[0], q[1] - p[1]] }).max_by(|a, b| (a[0] * a[0] + a[1] * a[1]).total_cmp(&(b[0] * b[0] + b[1] * b[1]))).unwrap();
            let l = (long[0] * long[0] + long[1] * long[1]).sqrt().max(1e-6);
            let (x, y) = (long[0] / l, long[1] / l);
            let tall = list.iter().flat_map(|&k| m.t[k]).map(|c| c[2]).fold(0.0f32, f32::max);
            let px = (tall / 80.0).clamp(0.1, 0.5);
            let sides: Vec<usize> = [[x, y, 0.0], [-x, -y, 0.0], [y, -x, 0.0], [-y, x, 0.0]].iter().flat_map(|&d| m.seen(&list, d, [0.0, 0.0, 1.0], px)).filter(|&k| m.n[k][2].abs() < 0.35).collect();
            let walls = most(sides.iter().map(|&k| (m.c[k], 1.0)));
            let glass = sides.iter().filter(|&&k| m.c[k] == PANE).count() as f32 / sides.len().max(1) as f32;
            let roof = most(m.seen(&list, [0.0, 0.0, -1.0], [0.0, 1.0, 0.0], px).into_iter().filter(|&k| m.n[k][2].abs() > 0.6).map(|k| (m.c[k], 1.0)));
            if cut > 0.0 {
                let top = top.max(cut + 0.5);
                for r in &foot.rings { for (k, p) in r.iter().enumerate() {
                    let q = r[(k + 1) % r.len()];
                    // (either way round: a pane before it is on one side)
                    let [a, b, c, d] = [[p[0], p[1], cut], [q[0], q[1], cut], [q[0], q[1], top], [p[0], p[1], top]];
                    for t in [[a, b, c], [a, c, d], [a, c, b], [a, d, c]] { if o.add(t, [0; 3]) { of.push(usize::MAX); } }
                } }
            }
            let (mut panes, mut next) = (Vec::new(), Model::default());
            if !parts.is_empty() {
                if k == 0 {
                    let b = near.iter().fold([f32::MAX, f32::MAX, f32::MIN, f32::MIN], |b, n| [b[0].min(n[0]), b[1].min(n[1]), b[2].max(n[3]), b[3].max(n[4])]);
                    for (_, t) in whole.get(&i).into_iter().flatten().filter(|t| t.0 != f) {
                        if (0..2).all(|a| t.iter().any(|c| c[a] >= b[a] - 1.0) && t.iter().any(|c| c[a] <= b[a + 2] + 1.0)) { next.add(*t, [0; 3]); }
                    }
                }
                let (all, top) = (over(0.3), top.max(cut + 0.5));
                panes = m.panes(&all, &o, &next, &of, [x, y, 0.0], |c| cut > 0.0 && c[2] > cut && c[2] < top && (inside(foot, c[0], c[1]) || from_edge(foot, c[0], c[1]) < FLUSH));
                if cut > 0.0 {
                    // (the colour most of its walls are, if there is little glass in them)
                    let mut tally: HashMap<[u8; 3], usize> = HashMap::new();
                    for &k in &sides { *tally.entry(m.c[k]).or_default() += 1; }
                    let wall = if glass < GLASS { tally.into_iter().max_by_key(|e| (e.1, e.0)).map(|e| e.0) } else { None };
                    for r in &foot.rings { for (k, p) in r.iter().enumerate() {
                        let q = r[(k + 1) % r.len()];
                        let l = ((q[0] - p[0]).powi(2) + (q[1] - p[1]).powi(2)).sqrt();
                        if l < 0.5 { continue; }
                        let u = [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0.0];
                        let side = |s: f32| inside(foot, (p[0] + q[0]) / 2.0 + u[1] * s, (p[1] + q[1]) / 2.0 - u[0] * s);
                        let n = if side(0.05) { [-u[1], u[0], 0.0] } else { [u[1], -u[0], 0.0] };
                        for (b, c) in m.lit(&all, *p, u, n, l, cut, top, wall) {
                            let at = |a: f32, z: f32| [p[0] + u[0] * a, p[1] + u[1] * a, z];
                            panes.extend(o.lay(&of, [at(b[0], b[1]), at(b[2], b[1]), at(b[2], b[3]), at(b[0], b[3])], n, true, c, None));
                        }
                    } }
                }
            }
            glazed.push(panes.len() as u16);
            for (p, q, c) in &panes {
                let to = |v: f64| { let v = (v * 100.0).round(); assert!(v.abs() < 32767.0, "{key}: a pane too far from its part"); v as i16 as u16 };
                glazed.extend([*p as u16, r565(c.map(lin))]);
                for c in q { glazed.extend([to(it.at[0] - parts[*p].at[0] + c[0] as f64), to(it.at[1] - parts[*p].at[1] + c[1] as f64), to(c[2] as f64)]); }
            }
            // how much of the model's glass is still seen from its four sides
            let had = sides.iter().filter(|&&k| m.c[k] == PANE).count();
            for (p, [a, b, c, d], of_it) in &panes { for t in [[*a, *b, *c], [*a, *c, *d]] { if o.add(t, *of_it) { of.push(*p); } } }
            for (t, n) in next.t.iter().zip(&next.n) {
                let p: V = std::array::from_fn(|a| (t[0][a] + t[1][a] + t[2][a]) / 3.0);
                if m.at(p, *n).is_some_and(|(k, d)| d < 0.5 && m.c[k] == PANE) { o.add(*t, PANE); }
            }
            let hi = if cut > 0.0 { cut } else { 0.3 };
            let now: Vec<usize> = (0..o.t.len()).filter(|&k| o.t[k].iter().map(|c| c[2]).sum::<f32>() / 3.0 > hi).collect();
            let has = [[x, y, 0.0], [-x, -y, 0.0], [y, -x, 0.0], [-y, x, 0.0]].iter().flat_map(|&d| o.seen(&now, d, [0.0, 0.0, 1.0], px)).filter(|&k| o.c[k] == PANE).count();
            if glass >= GLASS && (has as f32) < 0.6 * had as f32 { blank += 1; println!("  {} {}: {:.0} % of its glass is seen ({had} -> {has} of {}; cut {cut:.1} top {top:.1})", it.id, it.name, has as f32 / had as f32 * 100.0, sides.len()); }
            set += panes.iter().map(|p| if p.1[2] == p.1[3] { 1 } else { 2 }).sum::<usize>();
            if panes.len() > 60 { println!("  {} {}: {} panes", it.id, it.name, panes.len()); }
            // (one without windows: its height below nought)
            let cut = if glass < GLASS { -cut.max(1.0) } else { cut };
            row.push([at[0], at[1], walls.map_or(-1.0, |c| c as f64), roof.map_or(-1.0, |c| c as f64), cut as f64]);
        }
        out.extend(ranks);
        out.extend(glazed);
        (path.with_extension("rgb"), key, out, row)
    }).collect();
    for (path, key, out, row) in made {
        if !out.is_empty() {
            let raw: Vec<u8> = out.iter().flat_map(|c| c.to_le_bytes()).collect();
            bytes += raw.len();
            std::fs::write(path, raw).unwrap();
        }
        rows.push((key, row));
    }
    // the fuel stations, each in the chunk its canopy's middle is in
    let fuel = Items::read(&dir, "fuel");
    for it in &fuel.list {
        let key = (((it.at[0] - x0) / ch).floor() as i64, ((it.at[1] - y0) / ch).floor() as i64);
        for t in fuel.tris(it) { for c in corners(t) { grow(&mut boxes, key, it.at[0] + c[0] as f64, it.at[1] + c[1] as f64); } }
        // (a footprint under it is drawn, and left out near, with the chunk it is in)
        for (f, m) in it.feet.iter().zip(it.meta["feet"].as_array().unwrap()) {
            let of = (m["at"][2].as_i64().unwrap(), m["at"][3].as_i64().unwrap());
            for p in f.rings.iter().flatten() { grow(&mut boxes, of, it.at[0] + p[0] as f64, it.at[1] + p[1] as f64); }
        }
    }
    let mut ts = String::from("// Generated by tools (wasm/accra-solids, paint.rs): the buildings open at the ground as Low and Medium draw them\n// (src/gen/opens.ts, Quality.openNear).\n\n/** a chunk's open buildings, five numbers each: the middle of its footprint (m east, north), the colours of its walls and its\n *  roof as the model has them (RGB565, sRGB; -1: as its block had; -2: nothing is drawn there on any preset), and the height\n *  over the ground it closes at (m; 0: open all the way up; below nought: and it has no windows) */\nexport const OPENS: Readonly<Record<string, readonly number[]>> = {\n");
    for (key, row) in &rows {
        write!(ts, "  '{key}': [").unwrap();
        for (k, r) in row.iter().enumerate() { write!(ts, "{}{:.2}, {:.2}, {}, {}, {:.1}", if k > 0 { ", " } else { "" }, r[0], r[1], r[2], r[3], r[4]).unwrap(); }
        ts.push_str("],\n");
    }
    ts.push_str("};\n\n/** the chunks with something drawn open near the camera, theirs and the fuel stations' (each with its canopy's middle),\n *  six numbers each: column, row, and the box round it (m: west, south, east, north) */\nexport const OPEN_SITES: readonly number[] = [\n");
    let mut sites: Vec<_> = boxes.into_iter().collect();
    sites.sort_by_key(|s| s.0);
    for ((i, j), b) in &sites { assert!(b[2] - b[0] < 2000.0 && b[3] - b[1] < 2000.0, "{i}_{j}: a box too wide {b:?}"); }
    for ((i, j), b) in &sites { writeln!(ts, "  {i}, {j}, {}, {}, {}, {},", b[0].floor(), b[1].floor(), b[2].ceil(), b[3].ceil()).unwrap(); }
    ts.push_str("];\n");
    std::fs::write(&a[2], &ts).unwrap();
    println!("{done} triangles coloured ({lost} with nothing drawn near them, {off} samples off the model, {layered} on another), {hidden} of torn pavings and lawns not drawn, {set} more for panes ({blank} buildings with little of their glass), {} KB; {} buildings, {} chunks with something open; the table {} KB",
        bytes / 1024, rows.iter().map(|r| r.1.len()).sum::<usize>(), sites.len(), ts.len() / 1024);
}
