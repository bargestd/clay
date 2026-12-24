//! Balconies (Kobina, 12 Dec 2026: "you only cover the front but not the sides and there's only one shape plus not
//! modern styles"): a balcony's plan (src/gen/balconies.ts, SPEC floats each) laid out as the parts the instanced
//! renderer draws (src/render/balconies.ts): slabs, edge bands, rails, posts, balusters, bars, slats, glass, panels,
//! planters, cheek walls, brackets and columns. Every part is one archetype stretched by its record, so a city of
//! balconies is six meshes and a few thousand records near the camera.
//!
//! A record is REC floats:
//!   0..3   x (east), y (north), h (height of its foot), heading (the wall's direction: along (cos, sin), outward to
//!          its right (sin, -cos))
//!   4..7   length, height, depth, taper (BOX: the inner face's length over the outer's; LATHE: radius, height)
//!   8..11  BOX: rise (the bottom's height at the outer face), depth at the left and right end (times depth), flags
//!          (1 slab: soffit, drip and streaks); LATHE: profile, square; CARD: pattern, variant, 0, far (1: only drawn
//!          where the fine parts are not)
//!   12..15 colour (sRGB bytes, r << 16 | g << 8 | b), finish (0 render, 1 concrete, 2 painted steel, 3 stainless,
//!          4 timber, 5 leaves, 6 glass), age (0..1), seed (0..1)
//!
//! The lists (L_*): coarse parts are drawn to the far range, fine ones (balusters, bars, slats) near only, with a card
//! of their pattern (L_FAR) beyond. Each balcony's records are one run in each list, and the index gives, a balcony,
//! its centre, radius and (start, count) in every list, so the renderer chooses balconies, not parts, and copies runs.

use wasm_bindgen::prelude::*;

// (porches: src/gen/porches.ts plans them in this layout, shape S_PORCH: balcony/porch.rs)
mod porch;

pub const SPEC: usize = 28;
pub const REC: usize = 16;
pub const LISTS: usize = 7;
pub const IDX: usize = 4 + 2 * LISTS;
const L_BOX: usize = 0;
const L_BOXF: usize = 1;
const L_LATHE: usize = 2;
const L_LATHEF: usize = 3;
const L_CARD: usize = 4;
const L_FAR: usize = 5;
const L_GLASS: usize = 6;

// shapes (balconies.ts SHAPE)
const S_PROJECT: u32 = 0;
const S_RECESS: u32 = 1;
const S_SEMI: u32 = 2;
const S_WRAP: u32 = 3;
const S_CURVED: u32 = 4;
const S_JULIET: u32 = 5;
const S_VERANDAH: u32 = 6;
const S_PORCH: u32 = 7;
// rails (balconies.ts RAIL)
const R_BOTTLE: u32 = 0;
const R_SQUARE: u32 = 1;
const R_SOLID: u32 = 2;
const R_BARS: u32 = 3;
const R_ORNATE: u32 = 4;
const R_GLASS: u32 = 5;
const R_GLASSRAIL: u32 = 6;
const R_HBARS: u32 = 7;
const R_PERFORATED: u32 = 8;
const R_TIMBER: u32 = 9;
const R_LOUVRE: u32 = 10;
// finishes
const F_RENDER: f32 = 0.0;
const F_CONCRETE: f32 = 1.0;
const F_STEEL: f32 = 2.0;
const F_STAINLESS: f32 = 3.0;
const F_TIMBER: f32 = 4.0;
const F_LEAVES: f32 = 5.0;
const F_GLASS: f32 = 6.0;
// flags (spec 26)
const B_RET_L: u32 = 1;
const B_RET_R: u32 = 2;
const B_HOOD: u32 = 4;
const B_CHEEKS: u32 = 8;
const B_POSTS_UP: u32 = 16;
const B_ROUND: u32 = 32;

#[derive(Clone, Copy)]
struct P {
    x: f32,
    y: f32,
}
impl P {
    fn add(self, o: P) -> P { P { x: self.x + o.x, y: self.y + o.y } }
    fn sub(self, o: P) -> P { P { x: self.x - o.x, y: self.y - o.y } }
    fn mul(self, k: f32) -> P { P { x: self.x * k, y: self.y * k } }
    fn len(self) -> f32 { (self.x * self.x + self.y * self.y).sqrt() }
    fn lerp(self, o: P, t: f32) -> P { P { x: self.x + (o.x - self.x) * t, y: self.y + (o.y - self.y) * t } }
    /// outward of a direction: to its right
    fn right(self) -> P { P { x: self.y, y: -self.x } }
}
/// the heading whose direction is `d` (unit)
fn heading(d: P) -> f32 { d.y.atan2(d.x) }

/// one balcony's look, as the parts read it
struct Look {
    base: f32,
    rh: f32,
    rail: u32,
    pat: f32,
    cs: f32,
    cr: f32,
    ca: f32,
    cw: f32,
    age: f32,
    seed: f32,
}

#[wasm_bindgen]
pub struct BalconyLayout {
    lists: [Vec<f32>; LISTS],
    index: Vec<f32>,
}

impl Default for BalconyLayout {
    fn default() -> Self { Self::new() }
}

#[wasm_bindgen]
impl BalconyLayout {
    #[wasm_bindgen(constructor)]
    pub fn new() -> BalconyLayout {
        BalconyLayout { lists: Default::default(), index: Vec::new() }
    }

    /// lays out the balconies in `specs` (SPEC floats each); returns how many
    pub fn run(&mut self, specs: &[f32]) -> u32 {
        for l in self.lists.iter_mut() {
            l.clear();
        }
        self.index.clear();
        let n = specs.len() / SPEC;
        for i in 0..n {
            let s = &specs[i * SPEC..(i + 1) * SPEC];
            let starts: [usize; LISTS] = std::array::from_fn(|k| self.lists[k].len() / REC);
            let (c, r) = self.balcony(s);
            self.index.extend_from_slice(&[c.x, c.y, s[8], r]);
            for k in 0..LISTS {
                self.index.push(starts[k] as f32);
                self.index.push((self.lists[k].len() / REC - starts[k]) as f32);
            }
        }
        n as u32
    }

    /// list `k`'s records (REC floats each)
    pub fn list(&self, k: usize) -> Vec<f32> { self.lists[k].clone() }
    /// IDX floats a balcony: centre x, y, height, radius, then (start, count) in each list
    pub fn index(&self) -> Vec<f32> { self.index.clone() }
}

impl BalconyLayout {
    #[allow(clippy::too_many_arguments)]
    fn put(&mut self, l: usize, at: P, h: f32, head: f32, b: [f32; 4], c: [f32; 4], col: f32, fin: f32, k: &Look) {
        self.lists[l].extend_from_slice(&[at.x, at.y, h, head, b[0], b[1], b[2], b[3], c[0], c[1], c[2], c[3], col, fin, k.age, k.seed]);
    }

    /// a box centred on the line a..b (its thickness either side), foot at `h`
    #[allow(clippy::too_many_arguments)]
    fn bar(&mut self, l: usize, a: P, b: P, h: f32, height: f32, thick: f32, col: f32, fin: f32, k: &Look) {
        let d = b.sub(a);
        let len = d.len();
        if len < 1e-3 {
            return;
        }
        let u = d.mul(1.0 / len);
        let o = a.lerp(b, 0.5).sub(u.right().mul(thick * 0.5));
        self.put(l, o, h, heading(u), [len, height, thick, 1.0], [0.0, 1.0, 1.0, 0.0], col, fin, k);
    }

    /// a vertical post (a square box) centred at `p`
    fn post(&mut self, l: usize, p: P, u: P, h: f32, height: f32, w: f32, col: f32, fin: f32, k: &Look) {
        self.bar(l, p.sub(u.mul(w * 0.5)), p.add(u.mul(w * 0.5)), h, height, w, col, fin, k);
    }

    /// returns the balcony's centre and radius
    fn balcony(&mut self, s: &[f32]) -> (P, f32) {
        if s[0] as u32 == S_PORCH {
            return self.porch(s);
        }
        let shape = s[0] as u32;
        let np = (s[1] as usize).clamp(2, 3);
        let pts: Vec<P> = (0..np).map(|i| P { x: s[2 + 2 * i], y: s[3 + 2 * i] }).collect();
        let (y, d, t) = (s[8], s[9].max(0.05), s[10].max(0.06));
        let edge = s[11] as u32;
        let sup = s[14] as u32;
        let drop = s[15];
        let planter = s[19] > 0.5;
        let fh = s[24].max(2.4);
        let flags = s[26] as u32;
        let k = Look { base: y, rh: s[13], rail: s[12] as u32, pat: s[25], cs: s[16], cr: s[17], ca: s[18], cw: s[27], age: s[22 + 1], seed: s[22] };

        // ---- the outline: the wall's segments, their outward normals, the slab's outer edge
        let segs: Vec<(P, P, P, f32)> = (0..np - 1)
            .filter_map(|i| {
                let dd = pts[i + 1].sub(pts[i]);
                let l = dd.len();
                if l < 0.3 { None } else { let u = dd.mul(1.0 / l); Some((pts[i], u, u.right(), l)) }
            })
            .collect();
        if segs.is_empty() {
            return (pts[0], 1.0);
        }
        let mut lo = P { x: f32::MAX, y: f32::MAX };
        let mut hi = P { x: f32::MIN, y: f32::MIN };
        for p in &pts {
            for q in [*p, p.add(segs[0].2.mul(d)), p.add(segs[segs.len() - 1].2.mul(d))] {
                lo = P { x: lo.x.min(q.x), y: lo.y.min(q.y) };
                hi = P { x: hi.x.max(q.x), y: hi.y.max(q.y) };
            }
        }
        let centre = lo.lerp(hi, 0.5);
        let radius = hi.sub(lo).len() * 0.5 + fh;
        let slab_top = y;
        let foot = y - t;
        // the rail's line: just inside the slab's edge
        let inset = if shape == S_JULIET { 0.06 } else { 0.07 };
        let mut rail: Vec<P> = Vec::new();
        let curved = shape == S_CURVED;

        if curved {
            // a bowed slab: the outer edge a parabola, `d` at the middle, a third of it at the ends, in strips
            let (a, u, nn, l) = segs[0];
            let m = 10usize;
            let de = d * 0.35;
            let dep = |x: f32| de + (d - de) * (1.0 - (2.0 * x / l - 1.0).powi(2));
            for j in 0..m {
                let x0 = l * j as f32 / m as f32;
                let x1 = l * (j + 1) as f32 / m as f32;
                let o = a.add(u.mul((x0 + x1) * 0.5));
                self.put(L_BOX, o, foot, heading(u), [x1 - x0, t, d, 1.0], [0.0, dep(x0) / d, dep(x1) / d, 1.0], k.cs, F_RENDER, &k);
            }
            for j in 0..=m {
                let x = l * j as f32 / m as f32;
                rail.push(a.add(u.mul(x)).add(nn.mul(dep(x) - inset)));
            }
            if edge >= 1 {
                for j in 0..m {
                    self.bar(L_BOX, rail[j].add(segs[0].2.mul(inset - 0.05)), rail[j + 1].add(segs[0].2.mul(inset - 0.05)), foot - 0.08, t + 0.1, 0.1, k.cs, F_RENDER, &k);
                }
            }
        } else {
            for (i, &(a, u, nn, l)) in segs.iter().enumerate() {
                // (a wrap's first run reaches round the corner, unless the corner is rounded)
                let ext = if segs.len() > 1 && i == 0 && flags & B_ROUND == 0 { d } else { 0.0 };
                let o = a.add(u.mul((l + ext) * 0.5));
                self.put(L_BOX, o, foot, heading(u), [l + ext, t, d, 1.0], [0.0, 1.0, 1.0, 1.0], k.cs, F_RENDER, &k);
                let r0 = a.add(nn.mul(d - inset));
                let r1 = a.add(u.mul(l)).add(nn.mul(d - inset));
                if i == 0 {
                    rail.push(r0);
                }
                if segs.len() > 1 && i == 0 {
                    if flags & B_ROUND != 0 {
                        // the rounded corner: a fan of wedges about the building's corner, the rail round it
                        let c = a.add(u.mul(l));
                        let n1 = segs[1].2;
                        let a0 = nn.y.atan2(nn.x);
                        let mut a1 = n1.y.atan2(n1.x);
                        while a1 < a0 {
                            a1 += std::f32::consts::TAU;
                        }
                        let m = 6;
                        let da = (a1 - a0) / m as f32;
                        rail.push(r1);
                        for j in 0..m {
                            let am = a0 + da * (j as f32 + 0.5);
                            let bis = P { x: am.cos(), y: am.sin() };
                            let w = 2.0 * d * (da.abs() * 0.5).sin() * 1.04;
                            // (outward = bisector: the heading whose right, (sin, -cos), is `bis`)
                            let head = bis.x.atan2(-bis.y);
                            self.put(L_BOX, c, foot, head, [w, t, d, 0.0], [0.0, 1.0, 1.0, 1.0], k.cs, F_RENDER, &k);
                            let aj = a0 + da * (j + 1) as f32;
                            rail.push(c.add(P { x: aj.cos(), y: aj.sin() }.mul(d - inset)));
                        }
                    } else {
                        // the square corner: the first run's rail on to where the two rails meet
                        rail.push(r1.add(u.mul(d - inset * 2.0 + inset)));
                    }
                } else {
                    rail.push(r1);
                }
                // the edge band (a downstand round the slab's edge) or the slim edge alone
                if edge >= 1 && shape != S_JULIET {
                    let e0 = a.add(nn.mul(d - 0.05));
                    let e1 = a.add(u.mul(l + ext)).add(nn.mul(d - 0.05));
                    self.bar(L_BOX, e0, e1, foot - 0.08, t + 0.1, 0.1, k.cs, F_RENDER, &k);
                }
            }
        }

        // ---- the ends: rails back to the wall, or cheek walls
        let first = segs[0];
        let last = segs[segs.len() - 1];
        let wall_l = first.0.add(first.2.mul(inset));
        let wall_r = last.0.add(last.1.mul(last.3)).add(last.2.mul(inset));
        let mut runs: Vec<Vec<P>> = Vec::new();
        let cheeks = flags & B_CHEEKS != 0;
        let mut main = rail.clone();
        if !cheeks && flags & B_RET_L != 0 && shape != S_JULIET {
            main.insert(0, wall_l.add(first.1.mul(inset)));
        }
        if !cheeks && flags & B_RET_R != 0 && shape != S_JULIET {
            main.push(wall_r.sub(last.1.mul(inset)));
        }
        runs.push(main);
        if cheeks {
            // the cheek walls (semi-recessed, picture frame): the wall's own render, the storey high
            for (p, u, nn) in [(first.0, first.1, first.2), (wall_r.sub(last.2.mul(inset)), last.1.mul(-1.0), last.2)] {
                let a = p.add(u.mul(0.1));
                self.bar(L_BOX, a, a.add(nn.mul(d)), slab_top, fh - t, 0.2, k.cw, F_RENDER, &k);
            }
        }
        if flags & B_HOOD != 0 && !curved {
            for &(a, u, _nn, l) in &segs {
                let o = a.add(u.mul(l * 0.5));
                self.put(L_BOX, o, y + fh - t, heading(u), [l, t, d, 1.0], [0.0, 1.0, 1.0, 1.0], k.cs, F_RENDER, &k);
            }
        }

        // ---- the rail
        for run in &runs {
            self.rail_run(run, &k);
        }

        // ---- a planter inside the rail
        if planter && !curved && k.rail != R_GLASS {
            for &(a, u, nn, l) in &segs {
                let p0 = a.add(nn.mul(d - inset - 0.25)).add(u.mul(0.2));
                let p1 = a.add(u.mul(l - 0.2)).add(nn.mul(d - inset - 0.25));
                self.bar(L_BOX, p0, p1, slab_top, 0.45, 0.32, k.ca, F_CONCRETE, &k);
                self.bar(L_BOX, p0.add(u.mul(0.05)), p1.sub(u.mul(0.05)), slab_top + 0.45, 0.22, 0.26, 0x3c5a2a as f32, F_LEAVES, &k);
            }
        }

        // ---- underneath: brackets on the wall, or columns to the ground (or the storey below)
        if sup == 1 && shape != S_JULIET {
            for &(a, u, _nn, l) in &segs {
                let nb = ((l / 2.0).ceil() as usize).max(1);
                for j in 0..=nb {
                    let x = accra_ground::small::clamp(0.15 + (l - 0.3) * j as f32 / nb as f32, 0.1, l - 0.1);
                    let p = a.add(u.mul(x));
                    self.put(L_BOX, p, foot - 0.45, heading(u), [0.14, 0.45, d * 0.85, 1.0], [0.36, 1.0, 1.0, 0.0], k.cs, F_RENDER, &k);
                }
            }
        } else if (sup == 2 || sup == 3) && drop > 0.5 {
            let mut cols: Vec<(P, P)> = Vec::new();
            for &(a, u, nn, l) in &segs {
                let nb = ((l / 3.2).ceil() as usize).max(1);
                for j in 0..=nb {
                    if j == 0 && !cols.is_empty() {
                        continue;
                    }
                    let x = accra_ground::small::clamp(0.2 + (l - 0.4) * j as f32 / nb as f32, 0.15, l - 0.15);
                    cols.push((a.add(u.mul(x)).add(nn.mul(d - 0.2)), u));
                }
            }
            for (p, u) in cols {
                if sup == 2 {
                    self.put(L_LATHE, p, foot - drop, 0.0, [0.15, drop, 0.0, 0.0], [2.0, 0.0, 0.0, 0.0], k.cs, F_RENDER, &k);
                    if flags & B_POSTS_UP != 0 {
                        self.put(L_LATHE, p, slab_top, 0.0, [0.13, fh - t, 0.0, 0.0], [2.0, 0.0, 0.0, 0.0], k.cs, F_RENDER, &k);
                    }
                } else {
                    self.post(L_BOX, p, u, foot - drop, drop, 0.26, k.cs, F_RENDER, &k);
                    if flags & B_POSTS_UP != 0 {
                        self.post(L_BOX, p, u, slab_top, fh - t, 0.22, k.cs, F_RENDER, &k);
                    }
                }
            }
        }
        let _ = (S_PROJECT, S_RECESS, S_SEMI, S_WRAP, S_VERANDAH);
        (centre, radius)
    }

    /// a rail along the points of `run`, in the balcony's rail style
    fn rail_run(&mut self, run: &[P], k: &Look) {
        let rh = k.rh.max(0.3);
        let b = k.base;
        let st = k.rail;
        if st > R_LOUVRE {
            return;
        }
        // (posts at every corner of the run: the ones between are each style's own)
        for w in run.windows(2) {
            let (a, c) = (w[0], w[1]);
            let dd = c.sub(a);
            let l = dd.len();
            if l < 0.05 {
                continue;
            }
            let u = dd.mul(1.0 / l);
            let head = heading(u);
            let at = |x: f32| a.add(u.mul(x));
            match st {
                R_BOTTLE | R_SQUARE => {
                    let pw = 0.23;
                    self.bar(L_BOX, a, c, b, 0.15, 0.24, k.cr, F_RENDER, k);
                    self.bar(L_BOX, a.sub(u.mul(0.1)), c.add(u.mul(0.1)), b + rh - 0.12, 0.12, 0.24, k.cr, F_RENDER, k);
                    let np = ((l / 2.2).ceil() as usize).max(1);
                    for j in 0..=np {
                        self.post(L_BOX, at(l * j as f32 / np as f32), u, b, rh - 0.1, pw, k.cr, F_RENDER, k);
                    }
                    let bh = rh - 0.27;
                    for j in 0..np {
                        let x0 = l * j as f32 / np as f32 + pw * 0.5 + 0.07;
                        let x1 = l * (j + 1) as f32 / np as f32 - pw * 0.5 - 0.07;
                        if x1 <= x0 {
                            continue;
                        }
                        let nb = ((x1 - x0) / 0.18).floor() as usize + 1;
                        for q in 0..nb {
                            let x = if nb == 1 { (x0 + x1) * 0.5 } else { x0 + (x1 - x0) * q as f32 / (nb - 1) as f32 };
                            if st == R_BOTTLE {
                                self.put(L_LATHEF, at(x), b + 0.15, head, [0.065, bh, 0.0, 0.0], [((k.pat as u32) & 1) as f32, 0.0, 0.0, 0.0], k.cr, F_RENDER, k);
                            } else {
                                self.post(L_BOXF, at(x), u, b + 0.15, bh, 0.1, k.cr, F_RENDER, k);
                            }
                        }
                    }
                    let o = a.lerp(c, 0.5);
                    self.put(L_FAR, o, b + 0.15, head, [l, bh, 0.0, 0.0], [0.0, if st == R_SQUARE { 1.0 } else { 0.0 }, 0.0, 1.0], k.cr, F_RENDER, k);
                }
                R_SOLID => {
                    self.bar(L_BOX, a, c, b, rh - 0.06, 0.12, k.cw, F_RENDER, k);
                    self.bar(L_BOX, a.sub(u.mul(0.04)), c.add(u.mul(0.04)), b + rh - 0.06, 0.06, 0.2, k.cr, F_CONCRETE, k);
                }
                R_BARS | R_ORNATE | R_PERFORATED | R_TIMBER => {
                    let timber = st == R_TIMBER;
                    let fin = if timber { F_TIMBER } else { F_STEEL };
                    let (tw, th) = if timber { (0.1, 0.06) } else { (0.05, 0.04) };
                    self.bar(L_BOX, a, c, b + rh - th, th, tw, k.cr, fin, k);
                    self.bar(L_BOX, a, c, b + 0.06, 0.04, 0.04, k.cr, fin, k);
                    let np = ((l / 1.6).ceil() as usize).max(1);
                    for j in 0..=np {
                        self.post(L_BOX, at(l * j as f32 / np as f32), u, b, rh - th, if timber { 0.07 } else { 0.05 }, k.cr, fin, k);
                    }
                    let o = a.lerp(c, 0.5);
                    let (y0, hh) = (b + 0.1, rh - th - 0.1);
                    match st {
                        R_BARS | R_TIMBER => {
                            let (step, w, thick, pat): (f32, f32, f32, f32) = if timber { (0.09, 0.045, 0.022, 6.0) } else { (0.12, 0.018, 0.018, 1.0) };
                            let nb = (l / step).floor() as usize;
                            for q in 1..nb.max(1) {
                                let x = l * q as f32 / nb as f32;
                                self.bar(L_BOXF, at(x - w * 0.5), at(x + w * 0.5), y0, hh, thick, k.cr, fin, k);
                            }
                            self.put(L_FAR, o, y0, head, [l, hh, 0.0, 0.0], [pat, 0.0, 0.0, 1.0], k.cr, fin, k);
                        }
                        R_ORNATE => self.put(L_CARD, o, y0, head, [l, hh, 0.0, 0.0], [2.0 + ((k.pat as u32) % 2) as f32, k.pat, 0.0, 0.0], k.cr, F_STEEL, k),
                        _ => self.put(L_CARD, o, y0, head, [l, hh, 0.0, 0.0], [4.0 + ((k.pat as u32) % 2) as f32, k.pat, 0.0, 0.0], k.cr, F_STEEL, k),
                    }
                }
                R_HBARS | R_LOUVRE => {
                    let louvre = st == R_LOUVRE;
                    let np = ((l / 1.6).ceil() as usize).max(1);
                    for j in 0..=np {
                        self.post(L_BOX, at(l * j as f32 / np as f32), u, b, rh, 0.05, k.cr, F_STEEL, k);
                    }
                    let (step, hh, thick) = if louvre { (0.14, 0.1, 0.012) } else { (0.11, 0.022, 0.03) };
                    let mut z = 0.1;
                    while z < rh - 0.06 {
                        self.bar(L_BOX, a, c, b + z, hh, thick, k.cr, F_STEEL, k);
                        z += step;
                    }
                    self.bar(L_BOX, a, c, b + rh - 0.04, 0.04, 0.06, k.cr, F_STEEL, k);
                }
                R_GLASS => {
                    self.bar(L_BOX, a, c, b, 0.1, 0.08, k.ca, F_STAINLESS, k);
                    self.bar(L_GLASS, a.add(u.mul(0.005)), c.sub(u.mul(0.005)), b + 0.05, rh - 0.03, 0.014, k.ca, F_GLASS, k);
                }
                R_GLASSRAIL => {
                    let np = ((l / 1.2).ceil() as usize).max(1);
                    for j in 0..=np {
                        self.put(L_LATHE, at(l * j as f32 / np as f32), b, 0.0, [0.024, rh - 0.05, 0.0, 0.0], [3.0, 0.0, 0.0, 0.0], k.ca, F_STAINLESS, k);
                    }
                    self.bar(L_BOX, a, c, b + rh - 0.05, 0.05, 0.05, k.ca, F_STAINLESS, k);
                    for j in 0..np {
                        let x0 = l * j as f32 / np as f32 + 0.05;
                        let x1 = l * (j + 1) as f32 / np as f32 - 0.05;
                        if x1 > x0 {
                            self.bar(L_GLASS, at(x0), at(x1), b + 0.1, rh - 0.25, 0.012, k.cr, F_GLASS, k);
                        }
                    }
                }
                _ => {}
            }
        }
    }
}
