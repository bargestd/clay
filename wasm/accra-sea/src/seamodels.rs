//! The models of what grows under the water and in the rivers, made once in the place worker (src/render/seaLife/models.ts and
//! src/render/fountain/riverModels.ts, which were all of it in TypeScript until 25 Dec 2026; the same to the bit, tools/sea/modelcheck.mjs):
//! each plant at three levels of detail (the same blades, branches or shape, fewer of them and coarser; the far level a few broad pieces with
//! the near one's outline), the rivers' plants at one. The rocks are reefrock.rs's, the fish src/render/seaLife/kitFish.ts's (ours were made here
//! too until 25 Dec 2026: tools/fish/own).
//! In metres, Y up, a plant standing on y = 0 at unit height.
//! Each vertex: position, normal (bytes), colour (bytes, times the placement's), and four bytes: how far the surge moves it (0 at the root to 1
//! at a tip), the phase of its own blade or branch, its roughness, its metalness.
use crate::js;
use std::collections::HashMap;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = Math)]
    fn sin(x: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn cos(x: f64) -> f64;
    #[wasm_bindgen(js_namespace = Math)]
    fn pow(x: f64, y: f64) -> f64;
}

type V3 = [f64; 3];
fn add(a: V3, b: V3, k: f64) -> V3 { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
fn sub(a: V3, b: V3) -> V3 { add(a, b, -1.0) }
fn scaled(a: V3, k: f64) -> V3 { [a[0] * k, a[1] * k, a[2] * k] }
fn mix(a: V3, b: V3, t: f64) -> V3 { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }
fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn or1(l: f64) -> f64 { if l == 0.0 || l.is_nan() { 1.0 } else { l } }
fn norm(a: V3) -> V3 { let l = or1(js::hypot3(a[0], a[1], a[2])); [a[0] / l, a[1] / l, a[2] / l] }
fn clamp01(x: f64) -> f64 { js::min(1.0, js::max(0.0, x)) }
fn smooth(a: f64, b: f64, x: f64) -> f64 { let t = clamp01((x - a) / (b - a)); t * t * (3.0 - 2.0 * t) }

/// a stream of numbers 0..1 (mulberry32)
struct Rng(u32);
impl Rng {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
}

/// a mesh being made: vertices (their place, normal, colour, four numbers) and triangles, packed at the end
#[derive(Default)]
struct Mesh { p: Vec<V3>, n: Vec<V3>, c: Vec<V3>, e: Vec<[f64; 4]>, i: Vec<u32> }
impl Mesh {
    fn len(&self) -> usize { self.p.len() }
    /// a vertex; its normal may be left at zero and made from the faces (`normals`)
    #[allow(clippy::too_many_arguments)]
    fn v(&mut self, p: V3, n: V3, c: V3, flex: f64, phase: f64, rough: f64, metal: f64) -> usize {
        self.p.push(p);
        self.n.push(n);
        self.c.push(c);
        self.e.push([clamp01(flex), phase - phase.floor(), clamp01(rough), clamp01(metal)]);
        self.p.len() - 1
    }
    fn tri(&mut self, a: usize, b: usize, c: usize) { self.i.extend([a as u32, b as u32, c as u32]); }
    fn quad(&mut self, a: usize, b: usize, c: usize, d: usize) { self.tri(a, b, c); self.tri(a, c, d); }
    /// the normals of the vertices given none, from their faces
    fn normals(&mut self, from: usize) {
        let mut acc = vec![[0.0; 3]; self.p.len()];
        for t in self.i.chunks_exact(3) {
            let [a, b, c] = [t[0] as usize, t[1] as usize, t[2] as usize];
            if a < from && b < from && c < from { continue; }
            let (pa, pb, pc) = (self.p[a], self.p[b], self.p[c]);
            let (u, w) = ([pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]]);
            let n = cross(u, w);
            for k in [a, b, c] { for j in 0..3 { acc[k][j] += n[j]; } }
        }
        for k in from..self.p.len() {
            if self.n[k].iter().any(|v| *v != 0.0) { continue; }
            self.n[k] = norm(acc[k]);
        }
    }
    /// `sway`: a plant's flex times its kind's
    fn done(self, sway: f64) -> SeaModel {
        let byte = |v: f64| js::round(v * 255.0);
        SeaModel {
            nrm: self.n.iter().flat_map(|n| { let l = or1(js::hypot3(n[0], n[1], n[2])); n.map(|v| js::round((v / l) * 127.0) as i8) }).collect(),
            col: self.c.iter().flat_map(|c| c.map(|v| byte(clamp01(v)) as u8)).collect(),
            ext: self.e.iter().flat_map(|e| { let mut b = e.map(byte); b[0] = js::round(b[0] * sway); b.map(|v| v as u8) }).collect(),
            top: self.p.iter().fold(0.0, |t, p| js::max(t, p[1])),
            idx: self.i.iter().map(|i| *i as u16).collect(), pos: self.p.iter().flat_map(|p| p.map(|v| v as f32)).collect(),
        }
    }
}

/// a model, packed: what src/render/seaLife/models.ts SeaMesh holds
#[wasm_bindgen]
pub struct SeaModel { pos: Vec<f32>, nrm: Vec<i8>, col: Vec<u8>, ext: Vec<u8>, idx: Vec<u16>, top: f64 }
#[wasm_bindgen]
impl SeaModel {
    /// a plant by its number (models.ts GROWS) at level `lod` (0 near, 2 far; the rivers' have one), its flex times `sway`
    pub fn plant(kind: u32, lod: usize, sway: f64) -> SeaModel {
        match kind {
            0 => grass(lod, false),
            1 => sargassum(lod),
            2 => ulva(lod),
            3 => seafan(lod),
            4 => seawhip(lod),
            5 => sponges(lod),
            6 => grass(lod, true),
            7 => sponge_lobe(lod),
            8 => reeds(),
            9 => papyrus(),
            _ => lilies(kind == 11),
        }.done(sway)
    }
    /// (each handed over once)
    pub fn pos(&mut self) -> Vec<f32> { std::mem::take(&mut self.pos) }
    pub fn nrm(&mut self) -> Vec<i8> { std::mem::take(&mut self.nrm) }
    pub fn col(&mut self) -> Vec<u8> { std::mem::take(&mut self.col) }
    pub fn ext(&mut self) -> Vec<u8> { std::mem::take(&mut self.ext) }
    pub fn idx(&mut self) -> Vec<u16> { std::mem::take(&mut self.idx) }
    pub fn top(&self) -> f64 { self.top }
}

/// how a line's pieces look along it: their width (or radius), the way across at the root, a twist along it (rad), their colour and sway at
/// each point, their phase and roughness
struct Along<'a> { width: &'a dyn Fn(f64) -> f64, colour: &'a dyn Fn(f64) -> V3, flex: &'a dyn Fn(f64) -> f64, phase: f64, rough: f64 }

/// a ribbon along a centre line (a blade, a frond)
fn ribbon(m: &mut Mesh, pts: &[V3], across: V3, twist: f64, l: Along) {
    let n = pts.len();
    let mut prev = None;
    for s in 0..n {
        let f = s as f64 / (n - 1) as f64;
        let t = norm(if s < n - 1 { sub(pts[s + 1], pts[s]) } else { sub(pts[s], pts[s - 1]) });
        // (the way across, kept square to the line and turned by the twist)
        let side0 = norm(cross(t, cross(across, t)));
        let face0 = norm(cross(side0, t));
        let tw = twist * f;
        let side = norm(add(scaled(side0, cos(tw)), face0, sin(tw)));
        let (face, w) = (norm(cross(side, t)), (l.width)(f) / 2.0);
        let a = m.v(add(pts[s], side, -w), face, (l.colour)(f), (l.flex)(f), l.phase, l.rough, 0.0);
        let b = m.v(add(pts[s], side, w), face, (l.colour)(f), (l.flex)(f), l.phase, l.rough, 0.0);
        if let Some(q) = prev { m.quad(q, q + 1, b, a); }
        prev = Some(a);
    }
}

/// a tube along a centre line (a stalk, a whip, a branch): `sides` round it (3 or more), its radius at each point
fn tube(m: &mut Mesh, pts: &[V3], sides: usize, cap: bool, l: Along) {
    let (n, base) = (pts.len(), m.len());
    let mut away = [0.0, 0.0, 1.0];
    for s in 0..n {
        let f = s as f64 / (n - 1) as f64;
        let t = norm(if s < n - 1 { sub(pts[s + 1], pts[s]) } else { sub(pts[s], pts[s - 1]) });
        if t[2].abs() > 0.9 { away = [1.0, 0.0, 0.0]; }
        let u = norm(cross(t, away));
        let (w, r) = (cross(t, u), (l.width)(f));
        for k in 0..sides {
            let a = (k as f64 / sides as f64) * PI * 2.0;
            let nn = add(scaled(u, cos(a)), w, sin(a));
            m.v(add(pts[s], nn, r), nn, (l.colour)(f), (l.flex)(f), l.phase, l.rough, 0.0);
        }
    }
    for s in 0..n - 1 { for k in 0..sides {
        let (a, b) = (base + s * sides + k, base + s * sides + (k + 1) % sides);
        m.quad(a, b, b + sides, a + sides);
    } }
    if cap {
        let t = norm(sub(pts[n - 1], pts[n - 2]));
        let c = m.v(add(pts[n - 1], t, (l.width)(1.0) * 0.8), t, (l.colour)(1.0), (l.flex)(1.0), l.phase, l.rough, 0.0);
        for k in 0..sides { m.tri(base + (n - 1) * sides + k, base + (n - 1) * sides + (k + 1) % sides, c); }
    }
}

// ------------------------------------------------------------------ the plants (unit height; level 0 near, 2 far)

/// a tuft of narrow blades from a short rhizome, leaning out and drooping towards their tips: seagrass, or (`tape`) the longer, wider, ribbon
/// leaves of tape grass, which arch up and over towards the surface
fn grass(lod: usize, tape: bool) -> Mesh {
    let mut m = Mesh::default();
    let mut r = Rng(if tape { 8807 } else { 1101 });
    let (most, parts, wide) = if tape { [(22, 9, 1.0), (10, 4, 1.7), (5, 2, 2.6)] } else { [(30, 7, 1.0), (12, 3, 1.8), (6, 2, 2.8)] }[lod];
    let or = |a: f64, b: f64| if tape { a } else { b };
    for b in 0..if tape { 22 } else { 30 } {
        // (the same blades on every level: the far ones are the first few, wider)
        let a = r.next() * PI * 2.0;
        let rad = r.next().sqrt() * or(0.1, 0.07);
        let len = 0.62 + 0.38 * r.next();
        let lean = or(0.05, 0.1) + or(0.3, 0.42) * r.next();
        let az = a + (r.next() - 0.5) * 1.1;
        let ph = r.next();
        let tw = (r.next() - 0.5) * or(2.4, 1.6);
        let brown = r.next() < or(0.18, 0.3);
        let w = or(0.016, 0.024) * (0.8 + 0.4 * r.next());
        if b >= most { continue; }
        let mut pts = Vec::with_capacity(parts + 1);
        let (mut p, mut tilt) = ([cos(a) * rad, 0.0, sin(a) * rad], lean * 0.4);
        for _ in 0..=parts {
            pts.push(p);
            let step = len / parts as f64;
            p = add(p, [cos(az) * sin(tilt), cos(tilt), sin(az) * sin(tilt)], step);
            tilt += (or(lean * 1.6, lean * 1.1) + or(0.15, 0.25)) * step / len * 1.6;
        }
        let tip = if brown { [1.0, 0.82, 0.5] } else if tape { [0.85, 1.0, 0.66] } else { [0.92, 1.0, 0.78] };
        ribbon(&mut m, &pts, [-sin(az), 0.0, cos(az)], tw, Along { width: &|f| w * wide * if tape { 1.0 - 0.25 * f * f * f } else { 1.0 - 0.6 * f * f },
            colour: &|f| mix([0.5, 0.56, 0.45], tip, pow(f, 0.8)), flex: &|f| pow(f, or(1.1, 1.4)), phase: ph, rough: 0.75 });
    }
    m
}

/// sargassum: stalks from a holdfast with narrow toothed leaves turning round them and berry-like floats in their angles, golden brown
fn sargassum(lod: usize) -> Mesh {
    let mut m = Mesh::default();
    let (stalks, parts, leaves, floats) = [(4, 8, 14, 9), (3, 4, 6, 0), (4, 2, 0, 0)][lod];
    for k in 0..4u32 {
        // (each stalk its own numbers, so a level with fewer leaves has the same stalks)
        let mut r = Rng(2203 + k * 977);
        let az = (k as f64 / 4.0) * PI * 2.0 + r.next() * 0.8;
        let lean = 0.08 + 0.25 * r.next();
        let h = 0.7 + 0.3 * r.next();
        let ph = r.next();
        let curl = (r.next() - 0.5) * 0.3;
        if k >= stalks { continue; }
        let at = |f: f64| [cos(az) * (lean * f * h + sin(f * 2.6) * curl * 0.3), f * h, sin(az) * (lean * f * h + cos(f * 2.2) * curl * 0.3)];
        let pts: Vec<V3> = (0..=parts).map(|s| at(s as f64 / parts as f64)).collect();
        let across = [-sin(az), 0.0, cos(az)];
        let flex = |f: f64| pow(f, 1.2);
        if lod == 2 {
            // (far: a frond for each stalk, its leaves' colour, as wide as its leaves reach)
            ribbon(&mut m, &pts, across, 0.6, Along { width: &|f| 0.1 * (1.0 - 0.4 * f), colour: &|f| mix([0.6, 0.55, 0.45], [1.0, 0.95, 0.85], f), flex: &flex, phase: ph, rough: 0.75 });
            continue;
        }
        // (its stalk round near; a flat strip at the middle level)
        let bark = |_: f64| [0.55, 0.48, 0.38];
        if lod == 0 { tube(&mut m, &pts, 3, true, Along { width: &|f| 0.009 * (1.0 - 0.5 * f), colour: &bark, flex: &flex, phase: ph, rough: 0.7 }); }
        else { ribbon(&mut m, &pts, across, 1.2, Along { width: &|f| 0.03 * (1.0 - 0.5 * f), colour: &bark, flex: &flex, phase: ph, rough: 0.7 }); }
        let big = if lod > 0 { 1.7 } else { 1.0 };
        for j in 0..leaves {
            let f = 0.12 + (0.86 * (j as f64 + 0.5)) / leaves as f64;
            let (o, ga) = (at(f), j as f64 * 2.39996 + az);
            let out = [cos(ga), 0.55 + 0.3 * r.next(), sin(ga)];
            let len = (0.09 + 0.05 * r.next()) * big;
            let wd = (0.024 + 0.01 * r.next()) * big;
            let d = norm(out);
            // (a lanceolate leaf: its stalk end, two shoulders, its tip; folded a little along its midrib)
            let side = norm(cross(d, [0.0, 1.0, 0.0]));
            let up = norm(cross(side, d));
            let (tip, mid) = (add(o, d, len), add(add(o, d, len * 0.42), up, wd * 0.18));
            let c = mix([0.78, 0.74, 0.62], [1.0, 1.0, 0.92], r.next());
            let a = m.v(o, up, c, f, ph, 0.8, 0.0);
            let b = m.v(add(mid, side, wd / 2.0), up, c, js::min(1.0, f + 0.05), ph, 0.8, 0.0);
            let e = m.v(tip, up, c, js::min(1.0, f + 0.08), ph, 0.8, 0.0);
            let g = m.v(add(mid, side, -wd / 2.0), up, c, js::min(1.0, f + 0.05), ph, 0.8, 0.0);
            m.quad(a, b, e, g);
        }
        for j in 0..floats {
            let f = 0.25 + (0.7 * (j as f64 + 0.3)) / floats as f64;
            let ga = j as f64 * 2.1 + az + 1.2;
            let c = add(at(f), [cos(ga), 0.2, sin(ga)], 0.02);
            let rr = 0.011 + 0.004 * r.next();
            let base = m.len();
            for d in [[1.0, 0.0, 0.0], [-1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, -1.0, 0.0], [0.0, 0.0, 1.0], [0.0, 0.0, -1.0]] { m.v(add(c, d, rr), d, [0.72, 0.6, 0.42], f, ph, 0.5, 0.0); }
            for [a, b, c] in [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]] { m.tri(base + a, base + b, base + c); }
        }
    }
    m
}

/// sea lettuce: thin bright green sheets, cupped and ruffled at their edges, in a low clump
fn ulva(lod: usize) -> Mesh {
    let (mut m, mut r) = (Mesh::default(), Rng(3307));
    let (sheets, rings, segs) = [(6, 5, 10), (4, 2, 5), (3, 1, 2)][lod];
    for k in 0..6 {
        let az = (k as f64 / 6.0) * PI * 2.0 + r.next() * 0.6;
        let tilt = 0.55 + 0.6 * r.next();
        let big = 0.55 + 0.4 * r.next();
        let spread = 1.8 + 0.8 * r.next();
        let ph = r.next();
        if k >= sheets { continue; }
        let (out, side, base) = ([cos(az), 0.0, sin(az)], [-sin(az), 0.0, cos(az)], m.len());
        for i in 0..=rings { for j in 0..=segs {
            let (rr, th) = ((big * i as f64) / rings as f64, -spread / 2.0 + (spread * j as f64) / segs as f64);
            let (u, v) = (rr * cos(th), rr * sin(th) * 0.8);
            let ruffle = 0.07 * sin(th * 7.0 + ph * 6.0) * pow(rr / big, 2.0);
            let p = add(add(add([0.0, 0.02, 0.0], out, u * cos(tilt)), [0.0, 1.0, 0.0], u * sin(tilt) * 0.8 + ruffle), side, v);
            m.v(p, [0.0; 3], mix([0.7, 0.78, 0.62], [1.0, 1.0, 0.9], rr / big), pow(rr / big, 1.5) * 0.7, ph, 0.55, 0.0);
        } }
        for i in 0..rings { for j in 0..segs {
            let a = base + i * (segs + 1) + j;
            m.quad(a, a + 1, a + segs + 2, a + segs + 1);
        } }
        m.normals(base);
    }
    m
}

/// a sea fan (a gorgonian, Leptogorgia as off West Africa): a short trunk branching again and again in one plane into a fan; far, its first
/// forks, thick: a fan's branching still, not a solid shape
fn seafan(lod: usize) -> Mesh {
    let mut m = Mesh::default();
    branch(&mut m, lod, [0.0; 3], PI / 2.0, 0.14, 0, [0.02, 0.03, 0.042][lod], 0);
    m
}
#[allow(clippy::too_many_arguments)]
fn branch(m: &mut Mesh, lod: usize, p: V3, a: f64, len0: f64, d: usize, rad: f64, id: u32) {
    let depth = [5, 3, 2][lod];
    // (a branch's numbers from its place in the tree, so a level that stops sooner has the same branches)
    let rb = |k: u32| Rng(4409 + id * 131 + k * 7).next();
    // (a tip of a level that stops sooner reaches as far as the branches it stands for: the fan's outline is the same)
    let (tip, mut len, mut l) = (d >= depth, len0, len0);
    if tip { for _ in d + 1..=5 { l *= 0.8; len += l; } }
    let mut q = [p[0] + cos(a) * len, p[1] + sin(a) * len, (rb(0) - 0.5) * 0.02];
    // (kept inside the fan: a branch that would leave it stops short)
    let within = |p: V3| js::hypot(p[0] / 0.6, (p[1] - 0.45) / 0.55) <= 1.0 && p[1] >= 0.0;
    for _ in 0..4 { if within(q) { break; } q = add(p, sub(q, p), 0.6); }
    let ph = rb(1);
    let colour = |f: f64| mix([0.72; 3], [1.0; 3], f * 0.6 + 0.3 * (1.0 - d as f64 / 5.0));
    let flex = |_: f64| q[1] * 0.6;
    // (the trunk and the first forks round; the fine twigs flat strips in the fan's plane, which is all a fan shows of them, and the far
    // level's few forks too)
    if d < [3, 2, 0][lod] { tube(m, &[p, q], 3, tip, Along { width: &|f| rad * (1.0 - 0.3 * f), colour: &colour, flex: &flex, phase: ph, rough: 0.75 }); }
    else { ribbon(m, &[p, q], [0.0, 0.0, 1.0], 0.0, Along { width: &|f| 2.2 * rad * (1.0 - 0.3 * f), colour: &colour, flex: &flex, phase: ph, rough: 0.75 }); }
    if tip { return; }
    // (three ways at the trunk and the next fork, so the fan fills out; two after)
    let kids = if d <= 1 { 3 } else { 2 };
    let spread = match d { 0 => 0.95, 1 => 0.5, _ => 0.36 + 0.2 * rb(2) };
    for k in 0..kids {
        let ka = a + (if kids == 3 { (k as f64 - 1.0) * spread } else { (k as f64 - 0.5) * spread }) + (rb(3 + k) - 0.5) * 0.18;
        branch(m, lod, q, ka, len * (0.74 + 0.12 * rb(6 + k)), d + 1, rad * 0.74, id * 3 + k + 1);
    }
}

/// sea whips: long slender rods from one base, unbranched, arching and drooping at their tips
fn seawhip(lod: usize) -> Mesh {
    let (mut m, mut r) = (Mesh::default(), Rng(5501));
    let (whips, segs, sides) = [(7, 8, 4), (4, 4, 3), (3, 2, 0)][lod];
    for k in 0..7 {
        let az = r.next() * PI * 2.0;
        let lean = 0.05 + 0.4 * r.next();
        let len = 0.6 + 0.4 * r.next();
        let ph = r.next();
        let droop = 0.4 + 0.6 * r.next();
        if k >= whips { continue; }
        let mut pts = Vec::with_capacity(segs + 1);
        let (mut p, mut tilt) = ([cos(az) * 0.02, 0.0, sin(az) * 0.02], lean);
        for _ in 0..=segs {
            pts.push(p);
            p = add(p, [cos(az) * sin(tilt), cos(tilt), sin(az) * sin(tilt)], len / segs as f64);
            tilt += (droop * 0.5) / segs as f64;
        }
        let flex = |f: f64| pow(f, 1.2);
        if sides == 0 { ribbon(&mut m, &pts, [-sin(az), 0.0, cos(az)], 1.5, Along { width: &|f| 0.05 * (1.0 - 0.5 * f), colour: &|f| mix([0.75; 3], [1.0; 3], f), flex: &flex, phase: ph, rough: 0.75 }); }
        else { tube(&mut m, &pts, sides, true, Along { width: &|f| (if lod > 0 { 0.018 } else { 0.013 }) * (1.0 - 0.6 * f), colour: &|f| mix([0.72, 0.7, 0.68], [1.0; 3], f), flex: &flex, phase: ph, rough: 0.7 }); }
    }
    m
}

/// the corners of three's IcosahedronGeometry of radius 1, each of its twenty faces cut `detail` + 1 ways: three to a triangle, as it lists them
fn ball(detail: usize) -> Vec<V3> {
    let t = (1.0 + 5f64.sqrt()) / 2.0;
    let v = [[-1.0, t, 0.0], [1.0, t, 0.0], [-1.0, -t, 0.0], [1.0, -t, 0.0], [0.0, -1.0, t], [0.0, 1.0, t], [0.0, -1.0, -t], [0.0, 1.0, -t], [t, 0.0, -1.0], [t, 0.0, 1.0], [-t, 0.0, -1.0], [-t, 0.0, 1.0]];
    let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11],
        [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    let cols = detail + 1;
    let mut out = Vec::with_capacity(60 * cols * cols);
    for [a, b, c] in faces.map(|f: [usize; 3]| f.map(|k| v[k])) {
        let grid: Vec<Vec<V3>> = (0..=cols).map(|i| {
            let (f, rows) = (i as f64 / cols as f64, cols - i);
            let (aj, bj) = (mix(a, c, f), mix(b, c, f));
            (0..=rows).map(|j| if rows == 0 { aj } else { mix(aj, bj, j as f64 / rows as f64) }).collect()
        }).collect();
        for i in 0..cols { for j in 0..2 * (cols - i) - 1 {
            let k = j / 2;
            if j % 2 == 0 { out.extend([grid[i][k + 1], grid[i + 1][k], grid[i][k]]); } else { out.extend([grid[i][k + 1], grid[i + 1][k + 1], grid[i + 1][k]]); }
        } }
    }
    // (its length by its root, and what is held of it is in single precision)
    for p in &mut out { let l = 1.0 / or1((p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt()); *p = p.map(|x| (x * l) as f32 as f64); }
    out
}

/// a mass from a sphere of directions (the sponges'): `shape` moves each direction to its point (the same on every level), the vertices shared
/// where the sphere's are, normals from the faces, the hollows (where a point lies inside its direction's mean radius) darker
fn mass(m: &mut Mesh, detail: usize, shape: &dyn Fn(V3) -> V3, centre: V3) {
    let (mut seen, mut at, mut sink, from) = (HashMap::new(), Vec::new(), Vec::new(), m.len());
    for q in ball(detail) {
        // (to four places, a hair under nothing its own)
        let v = *seen.entry(q.map(|x| (js::round(x.abs() * 1e4) as i32, x < 0.0))).or_insert_with(|| {
            let p = shape(norm(q));
            sink.push(js::hypot3(p[0], p[1], p[2]));
            m.v(add(centre, p, 1.0), [0.0; 3], [1.0; 3], 0.0, 0.0, 0.92, 0.0)
        });
        at.push(v);
    }
    for t in at.chunks_exact(3) { m.tri(t[0], t[1], t[2]); }
    m.normals(from);
    // (a hollow: a vertex nearer the middle than its neighbours on average, roughly, from the noise's own low part)
    let mean = sink.iter().sum::<f64>() / sink.len() as f64;
    for v in from..m.len() {
        let hollow = smooth(0.02, -0.12, sink[v - from] - mean) * 0.6 + smooth(0.0, -0.3, m.n[v][1]) * 0.35;
        let [x, y, z] = m.p[v];
        let h = sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
        let r = h - h.floor();
        m.c[v] = scaled([0.94 + 0.08 * r, 0.93 + 0.07 * r, 0.9 + 0.06 * r], 1.0 - 0.5 * hollow);
    }
}

/// sponges of the Gulf's reefs, a cluster of shapes: a vase with a ragged rim, leaning tubes, a lobed mound encrusting the rock at their feet,
/// their surfaces lumpy and pitted, dull (the placement's colour: orange, ochre, dull purple, brown), the insides dark
fn sponges(lod: usize) -> Mesh {
    let (mut m, mut r, seg) = (Mesh::default(), Rng(6611), [14, 7, 5][lod]);
    // the tubes and the vase: x, z, height, radius at the foot, at the middle, at the rim, lean x, lean z
    let parts = [[0.0, 0.0, 0.95, 0.12, 0.19, 0.16, 0.06, -0.04], [0.2, 0.08, 0.6, 0.06, 0.075, 0.07, 0.22, 0.12], [-0.12, 0.17, 0.48, 0.05, 0.06, 0.06, -0.18, 0.2], [0.05, -0.2, 0.38, 0.05, 0.055, 0.05, 0.1, -0.25]];
    for (k, [cx, cz, h, r0, r1, r2, lx, lz]) in parts.into_iter().take([4, 3, 2][lod]).enumerate() {
        let (ph, rows, from, k) = (r.next(), [8, 4, 3][lod], m.len(), k as f64);
        let prof = |f: f64| if f < 0.5 { r0 + (r1 - r0) * smooth(0.0, 0.5, f) } else { r1 + (r2 - r1) * smooth(0.5, 1.0, f) };
        // up the outside, over the lip, down inside (dark)
        let mut ring = |f: f64, inside: bool| {
            let (y, base) = (h * f, m.len());
            for j in 0..seg {
                let a = (j as f64 / seg as f64) * PI * 2.0;
                // (lumpy: low bumps round and up it; the rim ragged)
                let bump = 1.0 + 0.12 * sin(a * 3.0 + k + f * 5.0) * sin(f * 11.0 + k * 2.0) + 0.06 * sin(a * 7.0 + f * 17.0) + if f > 0.95 { 0.08 * sin(a * 5.0 + k) } else { 0.0 };
                let rr = (if inside { prof(f) * 0.72 } else { prof(f) }) * bump;
                let (tx, tz, dark) = (lx * f * f, lz * f * f, if inside { 0.28 } else { 0.72 + 0.28 * f });
                m.v([cx + tx + cos(a) * rr, if inside { y - 0.02 } else { y }, cz + tz + sin(a) * rr], [0.0; 3], [dark, dark * 0.97, dark * 0.93], f * 0.06, ph, 0.95, 0.0);
            }
            base
        };
        let mut at: Vec<usize> = (0..=rows).map(|i| ring(i as f64 / rows as f64, false)).collect();
        at.extend([ring(0.92, true), ring(0.55, true)]);
        for i in 0..at.len() - 1 { for j in 0..seg {
            let n = (j + 1) % seg;
            m.quad(at[i] + j, at[i + 1] + j, at[i + 1] + n, at[i] + n);
        } }
        m.normals(from);
    }
    // the lobed mound encrusting the foot: a flattened lumpy dome
    if lod < 2 { mass(&mut m, [3, 1][lod], &|d| {
        let lob = 1.0 + 0.25 * sin(d[0] * 5.0 + 1.1) * sin(d[2] * 4.0 + 0.3) + 0.1 * sin(d[0] * 13.0 + d[2] * 11.0);
        [d[0] * 0.34 * lob, js::max(-0.02, d[1] * 0.12 * lob), d[2] * 0.3 * lob]
    }, [0.02, 0.0, 0.02]); }
    m
}

/// an encrusting sponge: low lobes spread over the rock, a few short chimneys with their mouths open
fn sponge_lobe(lod: usize) -> Mesh {
    let mut m = Mesh::default();
    mass(&mut m, [6, 3, 1][lod], &|d| {
        let lob = 1.0 + 0.3 * sin(d[0] * 4.0 + 0.5) * sin(d[2] * 5.0 + 1.7) + 0.15 * sin(d[0] * 9.0 - d[2] * 7.0) + 0.08 * sin(d[0] * 21.0 + d[2] * 17.0);
        [d[0] * 0.5 * lob, js::max(-0.03, d[1] * 0.22 * lob), d[2] * 0.42 * lob]
    }, [0.0; 3]);
    if lod < 2 {
        let seg = [8, 5][lod];
        for [cx, cz, h, rr] in [[0.12, 0.05, 0.32, 0.05], [-0.15, -0.08, 0.28, 0.045], [0.02, -0.18, 0.24, 0.04]] {
            tube(&mut m, &[[cx, 0.05, cz], [cx * 1.05, 0.05 + h * 0.6, cz * 1.05], [cx * 1.1, 0.05 + h, cz * 1.1]], seg, false,
                Along { width: &|f| rr * (1.2 - 0.3 * f), colour: &|f| [0.75 + 0.2 * f, 0.72 + 0.2 * f, 0.7 + 0.2 * f], flex: &|_| 0.03, phase: 0.0, rough: 0.95 });
            // (the open mouth: a dark ring inside the top)
            let top = m.len() - seg;
            let c = m.v([cx * 1.1, 0.05 + h - 0.03, cz * 1.1], [0.0, 1.0, 0.0], [0.18, 0.16, 0.15], 0.03, 0.0, 0.95, 0.0);
            for k in 0..seg { m.tri(top + k, top + (k + 1) % seg, c); }
        }
    }
    m
}

// ------------------------------------------------------------------ the rivers' plants that the sea has none of, as they grow in and by Ghana's
// rivers and lagoons (a lily: its pads lie on y = 0, the water's surface)

/// a clump of reeds (Phragmites, the common reed of West Africa's margins): stiff tall leaves from the water, the old ones paler, a few plumes on top
fn reeds() -> Mesh {
    let (mut m, mut r) = (Mesh::default(), Rng(4421));
    for b in 0..26 {
        let a = r.next() * PI * 2.0;
        let rad = r.next().sqrt() * 0.22;
        let len = 0.7 + 0.3 * r.next();
        let lean = 0.04 + 0.16 * r.next();
        let az = a + (r.next() - 0.5) * 0.8;
        let mut pts = Vec::with_capacity(7);
        let (mut p, mut tilt) = ([cos(a) * rad, 0.0, sin(a) * rad], lean * 0.3);
        for _ in 0..=6 {
            pts.push(p);
            p = [p[0] + cos(az) * sin(tilt) * len / 6.0, p[1] + cos(tilt) * len / 6.0, p[2] + sin(az) * sin(tilt) * len / 6.0];
            tilt += lean * 0.35;
        }
        let old = r.next() < 0.25;
        let w = 0.018 + 0.01 * r.next();
        let tw = (r.next() - 0.5) * 1.5;
        let ph = r.next();
        ribbon(&mut m, &pts, [-sin(az), 0.0, cos(az)], tw, Along { width: &|f| w * (1.0 - 0.85 * f * f),
            colour: &|f| if old { mix([0.56, 0.5, 0.34], [0.78, 0.7, 0.5], f) } else { mix([0.3, 0.42, 0.18], [0.5, 0.62, 0.28], f) }, flex: &|f| pow(f, 1.3), phase: ph, rough: 0.75 });
        // (a plume of seed on the tallest: a soft purple-brown tuft)
        if b % 7 == 0 {
            let top = pts[6];
            let ph = r.next();
            tube(&mut m, &[top, [top[0] + 0.02, top[1] + 0.08, top[2]], [top[0] + 0.03, top[1] + 0.16, top[2]]], 5, true,
                Along { width: &|f| 0.03 * sin(PI * js::min(1.0, 0.15 + f)), colour: &|_| [0.52, 0.4, 0.38], flex: &|_| 1.0, phase: ph, rough: 0.9 });
        }
    }
    m.normals(0);
    m
}

/// papyrus (Cyperus papyrus, in the swamps of the Volta and the lagoons' edges): bare three-sided stems, each crowned with a mop of fine rays
fn papyrus() -> Mesh {
    let (mut m, mut r) = (Mesh::default(), Rng(9071));
    for _ in 0..9 {
        let a = r.next() * PI * 2.0;
        let rad = r.next().sqrt() * 0.18;
        let h = 0.6 + 0.4 * r.next();
        let lean = (r.next() - 0.5) * 0.25;
        let az = r.next() * PI * 2.0;
        let base = [cos(a) * rad, 0.0, sin(a) * rad];
        let top = [base[0] + cos(az) * lean * h, h, base[2] + sin(az) * lean * h];
        let mid = [(base[0] + top[0]) / 2.0, h / 2.0, (base[2] + top[2]) / 2.0];
        let ph = r.next();
        tube(&mut m, &[base, mid, top], 3, false, Along { width: &|f| 0.012 * (1.0 - 0.5 * f), colour: &|f| mix([0.32, 0.42, 0.2], [0.44, 0.58, 0.26], f), flex: &|f| pow(f, 1.4), phase: ph, rough: 0.7 });
        // the head: rays out and drooping from the stem's top
        let ph = r.next();
        for k in 0..16 {
            let ra = (k as f64 / 16.0) * PI * 2.0 + r.next() * 0.3;
            let l = 0.13 + 0.06 * r.next();
            let up = 0.3 + 0.3 * r.next();
            let tip = [top[0] + cos(ra) * l, top[1] + up * l * 0.6 - 0.04, top[2] + sin(ra) * l];
            let mid = [top[0] + cos(ra) * l * 0.5, top[1] + up * l * 0.5, top[2] + sin(ra) * l * 0.5];
            ribbon(&mut m, &[top, mid, tip], [-sin(ra), 0.0, cos(ra)], 0.0, Along { width: &|f| 0.012 * (1.0 - f), colour: &|f| mix([0.42, 0.56, 0.24], [0.58, 0.68, 0.32], f), flex: &|_| 1.0, phase: ph, rough: 0.75 });
        }
    }
    m.normals(0);
    m
}

/// water lilies (Nymphaea lotus, the white lotus of West Africa's still water): round pads with their notch lying on the surface, each a little
/// turned and lapped over its neighbour, and (`flower`) one standing (the placement's colour tints the pads; the flower keeps its own)
fn lilies(flower: bool) -> Mesh {
    let (mut m, mut r) = (Mesh::default(), Rng(if flower { 3317 } else { 2203 }));
    for p in 0..5 {
        let a = r.next() * PI * 2.0;
        let d = if p == 0 { 0.0 } else { 0.28 + 0.18 * r.next() };
        let big = 0.12 + 0.1 * r.next();
        let turn = r.next() * PI * 2.0;
        let (y, cx, cz, notch) = (0.004 * p as f64, cos(a) * d, sin(a) * d, 0.35);
        let tint = mix([0.2, 0.36, 0.14], [0.3, 0.42, 0.16], r.next());
        let ph = r.next();
        let c = m.v([cx, y + 0.006, cz], [0.0, 1.0, 0.0], tint, 0.2, ph, 0.35, 0.0);
        for k in 0..=14 {
            let t = notch / 2.0 + (k as f64 / 14.0) * (PI * 2.0 - notch);
            let v = m.v([cx + cos(t + turn) * big, y + 0.012 * sin(k as f64 * 1.7), cz + sin(t + turn) * big], [0.0, 1.0, 0.0], [0.22, 0.38, 0.15], 0.35, 0.0, 0.35, 0.0);
            if k > 0 { m.tri(c, v, v - 1); }
        }
    }
    if flower {
        // (a white flower of pointed petals in two rings, a yellow heart)
        let ph = r.next();
        for ring in 0..2 { for k in 0..8 {
            let ring = ring as f64;
            let a = (k as f64 / 8.0 + ring / 16.0) * PI * 2.0;
            let (l, up) = (0.09 - ring * 0.02, 0.6 + ring * 0.5);
            let tip = [cos(a) * l, 0.03 + up * l * 0.7, sin(a) * l];
            ribbon(&mut m, &[[0.0, 0.03, 0.0], [tip[0] * 0.5, 0.04 + up * l * 0.3, tip[2] * 0.5], tip], [-sin(a), 0.0, cos(a)], 0.0,
                Along { width: &|f| 0.045 * sin(PI * js::min(1.0, 0.2 + f * 0.9)), colour: &|_| [1.25, 1.25, 1.2], flex: &|_| 0.4, phase: ph, rough: 0.5 });
        } }
        tube(&mut m, &[[0.0, 0.02, 0.0], [0.0, 0.06, 0.0]], 6, true, Along { width: &|_| 0.018, colour: &|_| [1.3, 1.1, 0.3], flex: &|_| 0.4, phase: ph, rough: 0.6 });
    }
    m.normals(0);
    m
}
