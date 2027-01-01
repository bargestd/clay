//! From the gates to the aircraft. Not bridges of our own (Kobina, 1 Jan 2027: "the outer building has the boarding bridges so why did you make other ones?"): the six fixed links, their towers, their
//! rotundas and seven jet bridges of the terminal as the city draws it, from its own table (blender/landmarks/kotoka_t3.py LINKS, heights over the apron), with the insides that fit them: one way down to
//! the aircraft and one off it side by side in the link, both into the rotunda, the bridge from there to the aircraft's door. A rotunda and a cab are rooms on a plan whose corners are also the corners of
//! what joins them, so nothing is left open between. Flat sides, two triangles each.
use crate::{gallery::*, hall::*, terminal::{DOWN, UPPER}};
use accra_rooms::{finish::*, shape::*, Mesh, P};

/// the tower's blue panels, drawn by the finish (hallShader.ts 56)
pub const MOSAIC: u8 = 56;
type V = [f32; 2];
/// a link of the outer building, its `s` along the pier and `d` out to the apron: the corridor's two sides, the tower's near side, the rotunda's middle and how wide it is, each jet bridge's cab and door
struct Link { c: V, tower: f32, at: f32, r: f32, to: &'static [(V, V)] }
const LINKS: [Link; 6] = [
    Link { c: [3.1, 8.7], tower: -3.7, at: 33.2, r: 2.7, to: &[([27.8, 47.0], [30.8, 46.1])] }, Link { c: [75.6, 81.4], tower: 68.6, at: 32.35, r: 2.7, to: &[([99.0, 44.4], [101.7, 43.0])] },
    Link { c: [148.2, 153.7], tower: 141.4, at: 32.4, r: 2.7, to: &[([175.2, 48.7], [176.5, 46.8])] }, Link { c: [220.8, 226.4], tower: 214.0, at: 31.7, r: 2.7, to: &[([242.8, 45.5], [245.2, 43.8])] },
    Link { c: [294.0, 299.5], tower: 287.1, at: 30.5, r: 2.7, to: &[([317.5, 45.9], [319.6, 44.1])] }, Link { c: [366.0, 371.6], tower: 359.2, at: 32.4, r: 4.2, to: &[([390.0, 47.6], [392.6, 49.3]), ([394.6, 33.7], [397.6, 33.9])] }];
/// the pier's face to the apron in the terminal's own frame, the links' floor and roof, the way down's head; how high one's way is, how high the rotunda
/// the frames the links' glass is held in
const FRAME: C = [44, 47, 52];
const FACE: f32 = -55.28; const DECK: f32 = DOWN + 5.0; const ROOF: f32 = DOWN + 9.75; const HEAD: f32 = -53.4; const LID: f32 = 2.42; const ROUND: f32 = 3.6;
const fn x(s: f32) -> f32 { s - 188.0 }
const fn y(d: f32) -> f32 { FACE - d }
const fn mid(l: &Link) -> f32 { x((l.c[0] + l.c[1]) / 2.0) }
/// the gates: the middle of each link's way down
pub const GATES: [f32; 6] = { let mut o = [0.0; 6]; let mut i = 0; while i < 6 { let l = &LINKS[i]; o[i] = (x(l.c[0]) + mid(l) + 0.06) / 2.0; i += 1; } o };
/// where the way off the aircraft comes into the upper corridor
pub const fn landing(i: usize) -> f32 { let l = &LINKS[i]; if i == 3 { 37.52 } else { (x(l.c[1]) + mid(l) - 0.06) / 2.0 } }
/** half its width (C5's comes in beside the balcony over the passport hall, which begins at 36.8) */ pub const fn wide(i: usize) -> f32 { if i == 3 { 0.70 } else { 1.1 } }
/// the gates an aircraft stands at, and its sill
pub const MANNED: [usize; 2] = [2, 4]; pub const SILL: f32 = DOWN + crate::plane::DOOR[2];
/// the middle of the cab's way out, where the aircraft's door comes to
pub fn door(i: usize) -> V { let q = LINKS[i].to[0].1; [x(q[0]), y(q[1])] }

/// the same, for the page: where each aircraft stands
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn gate_door(i: usize) -> Vec<f32> { door(i).to_vec() }

/// for what flies away from here: the building and its links as boxes (west, south, east, north, foot, top)
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn solid_boxes() -> Vec<f32> { let mut o = vec![-190.0, FACE, 190.0, 46.0, DOWN, 15.0]; for l in &LINKS { o.extend([x(l.c[0]) - 0.6, y(l.at + l.r), x(l.c[1]) + 0.6, FACE, DOWN, ROOF]); } o }

const WHITE: C = [236, 238, 238]; const SHELL: C = [230, 228, 223]; const SILVER: C = [200, 204, 208]; const GREY: C = [86, 90, 96]; const BLUE: C = [38, 64, 131]; const DARK: C = [46, 50, 54]; const SLANT: C = [96, 104, 112];
fn add(a: V, b: V, k: f32) -> V { [a[0] + b[0] * k, a[1] + b[1] * k] }
fn way(a: V, b: V) -> (V, f32) { let d = [b[0] - a[0], b[1] - a[1]]; let l = d[0].hypot(d[1]); ([d[0] / l, d[1] / l], l) }
fn left(d: V) -> V { [-d[1], d[0]] }
/// an upright face from p to q, seen from the left of that way: its foot and its head at either end
fn side(m: &mut Mesh, p: V, q: V, lo: V, hi: V, c: C, f: u8) { m.quad([[q[0], q[1], lo[1]], [p[0], p[1], lo[0]], [p[0], p[1], hi[0]], [q[0], q[1], hi[1]]], c, f); }
/// a lying face on a plan that turns left: seen from above, or from below
fn lie(m: &mut Mesh, p: &[V], z: &[f32], up: bool, c: C, f: u8) { let v: Vec<P> = p.iter().zip(z).map(|(p, &z)| [p[0], p[1], z]).collect(); for i in 1..v.len() - 1 { if up { m.tri(v[0], v[i], v[i + 1], c, f); } else { m.tri(v[0], v[i + 1], v[i], c, f); } } }
/// a square bar between two places: four flat sides of two triangles (Kobina, 1 Jan 2027: the steel is "cuboid kind of shapes", not round), its ends in what it joins
pub(crate) fn bar(m: &mut Mesh, a: P, b: P, w: f32, c: C, f: u8) {
    use accra_rooms::{cross, sub, unit}; let u = unit(sub(b, a)); let h = unit(cross(u, [0.0, 0.0, 1.0])); let v = cross(h, u); let p = |o: P, i: f32, j: f32| [0, 1, 2].map(|k| o[k] + (h[k] * i + v[k] * j) * w / 2.0);
    for (i, j) in [(1.0f32, 1.0f32), (-1.0, 1.0), (-1.0, -1.0), (1.0, -1.0)] { let (s, t) = (-j, i); m.quad([p(a, i, j), p(b, i, j), p(b, s, t), p(a, s, t)], c, f); }
}

impl Build {
    /// a sloping or level floor on any plan that turns left: `z` its height at each of the first corners
    fn deck(&mut self, p: &[V], z: &[f32]) { self.h.walk.ramps.push(crate::walk::Ramp::new(p, z)); }
    /// what bars one along a line, its foot at either end
    fn bound(&mut self, p: V, q: V, z: V) { self.h.walk.sides.push([p[0], p[1], q[0], q[1], z[0], z[1]]); }
    /// a room on a plan that turns left (`open`: the sides something joins, `over`: how high those are open): inside and out, its floor and lid
    fn room(&mut self, p: &[V], open: &[(usize, f32)], z: f32, high: f32, thick: f32, skin: C) {
        let n = p.len(); let out: Vec<V> = (0..n).map(|i| { let (a, b) = (way(p[(i + n - 1) % n], p[i]).0, way(p[i], p[(i + 1) % n]).0); let (u, v) = (left(a), left(b)); let t = |k: usize| if open.iter().any(|o| o.0 == k && o.1 > LID) { 0.0 } else { thick }; let (s, t) = (t((i + n - 1) % n), t(i)); let d = u[0] * v[1] - u[1] * v[0]; if d.abs() < 1e-3 { add(p[i], v, -t) } else { [p[i][0] - (s * v[1] - t * u[1]) / d, p[i][1] - (t * u[0] - s * v[0]) / d] } }).collect();
        let (lo, hi) = (z - 0.3, z + high + 0.28); let m = &mut self.h.solid; lie(m, p, &vec![z; n], true, GREY, CARPET); lie(m, p, &vec![z + high; n], false, WHITE, SATIN); lie(m, &out, &vec![lo; n], false, skin, SATIN); lie(m, &out, &vec![hi; n], true, skin, SATIN);
        for i in 0..n { let j = (i + 1) % n; let way = open.iter().find(|o| o.0 == i).map_or(0.0, |o| o.1); let m = &mut self.h.solid; if high - way > 0.01 { side(m, p[i], p[j], [z + way; 2], [z + high; 2], WHITE, SATIN); } if way == 0.0 { side(m, out[j], out[i], [lo; 2], [hi; 2], skin, PANEL); side(m, add(p[i], left(self::way(p[i], p[j]).0), 0.012), add(p[j], left(self::way(p[i], p[j]).0), 0.012), [z; 2], [z + 0.12; 2], GREY, SATIN); self.bound(p[i], p[j], [z; 2]); } else if way <= LID { side(m, out[j], out[i], [z + way; 2], [hi; 2], skin, PANEL); } }
        self.deck(p, &vec![z; n]);
    }
    /// each gate's way to its aircraft and back
    pub fn bridges(&mut self) { for (i, l) in LINKS.iter().enumerate() { self.link_out(i, l); let to: Vec<(V, f32)> = l.to.iter().enumerate().map(|(k, q)| (q.1, if k == 0 && MANNED.contains(&i) { SILL } else { DOWN + 4.3 })).collect(); self.rotunda(l, &to); self.tower(i, l); } }

    /// the fixed link: its white base and roof, glass both sides, a wall down its middle between who goes and who comes
    fn link_out(&mut self, i: usize, l: &Link) {
        let (x0, x1, c) = (x(l.c[0]), x(l.c[1]), mid(l)); let (a, b) = (x0 + 0.12, x1 - 0.12); let end = y(l.at - (l.r * l.r - 2.05 * 2.05f32).sqrt()); let meet = FACE - 26.2; let (g, h, wd) = (GATES[i], landing(i), wide(i)); let (base, sill, head, lid) = (DECK - 0.6, DECK + 0.6, ROOF - 0.7, ROOF - 0.08);
        let fall = |y: f32| DECK * ((HEAD - y) / (HEAD - meet)).clamp(0.0, 1.0); let foot = FACE - 7.5; let climb = |y: f32| UPPER + (DECK - UPPER) * ((FACE - y) / (FACE - foot)).clamp(0.0, 1.0);
        // ---- room for the way out, past the gate's black block and through the glass; its sides and head
        self.carve([g - 1.2, FACE - 0.1, 0.01, g + 1.2, -54.6, 2.15]); self.carve([g - 1.2, FACE - 0.1, -0.3, g + 1.2, HEAD, 0.05]);
        { let m = &mut self.h.solid; // (the block stands askew and the way is straight: each side bends to the corner of the block's own opening, and a head closes what is over it)
            let s = Spot { o: [g, -52.9, 0.0], d: [0.985, 0.17] }; let at = |x: f32, y: f32| { let p = s.at(x, y, 0.0); [p[0], p[1]] }; let (l0, l1, l2) = (at(-1.11, -0.56), [g - 1.2, -54.1], [g - 1.2, FACE - 0.008]); let (r0, r1, r2) = (at(1.11, -0.56), [g + 1.2, -54.1], [g + 1.2, FACE - 0.008]);
            for (p, q) in [(l0, l1), (l1, l2), (r2, r1), (r1, r0)] { side(m, p, q, [-0.3; 2], [2.15; 2], DARK, SATIN); let o = |v: [f32; 2]| [v[0] + if v[0] < g { -0.04 } else { 0.04 }, v[1]]; side(m, o(q), o(p), [-0.3; 2], [2.19; 2], DARK, SATIN); }
            lie(m, &[l2, r2, r1, r0, l0, l1], &[2.15; 6], false, DARK, SATIN); lie(m, &[l2, r2, r1, r0, l0, l1], &[2.19; 6], true, DARK, SATIN); side(m, r0, l0, [2.15; 2], [2.36; 2], DARK, SATIN); let n = |v: [f32; 2]| [v[0], v[1] + 0.02]; side(m, n(l0), n(r0), [2.15; 2], [2.36; 2], DARK, SATIN); lie(m, &[l0, r0, n(r0), n(l0)], &[2.15; 4], false, DARK, SATIN); }
        over(&mut self.h.solid, [g - 0.55, -54.55, g + 0.55, -54.37], 2.145, [255, 250, 240], LAMP); self.lamp([g, -54.46, 2.05], 2);
        self.bound([g - 1.2, HEAD], [g - 1.2, FACE], [0.0; 2]); self.bound([g + 1.2, FACE], [g + 1.2, HEAD], [0.0; 2]);
        // ---- outside: its foot, its sides, its roof, the end the rotunda stands in
        let (w, e) = (|y: f32| [x0, y], |y: f32| [x1, y]); let z = end - 0.1; let m = &mut self.h.solid; lie(m, &[w(FACE), w(z), e(z), e(FACE)], &[base; 4], false, SHELL, SATIN); lie(m, &[w(FACE), w(z), e(z), e(FACE)], &[ROOF; 4], true, SHELL, SATIN);
        for (u, v) in [(base, sill), (head, ROOF)] { side(m, w(z), w(FACE), [u; 2], [v; 2], SHELL, SATIN); side(m, e(FACE), e(z), [u; 2], [v; 2], SHELL, SATIN); }
        for (p, q, u, v) in [(x0, c - 2.25, base, ROOF), (c + 2.25, x1, base, ROOF), (c - 2.25, c + 2.25, DECK + ROUND + 0.1, ROOF), (c - 2.25, c + 2.25, base, DECK - 0.1)] { side(m, [q, z], [p, z], [u; 2], [v; 2], SHELL, SATIN); }
        // ---- inside: below the glass and over it, the lid, the wall at the pier round its two doors, the wall at the rotunda round its mouth
        for (p, q, s) in [(FACE, end, a), (end, FACE, b)] { side(m, [s, p], [s, q], [base; 2], [sill; 2], WHITE, SATIN); side(m, [s, p], [s, q], [head; 2], [lid; 2], WHITE, SATIN); } for (p, q) in [(x0, a), (b, x1)] { flat(m, [p, end, q, FACE], sill, WHITE, SATIN); over(m, [p, end, q, FACE], head, WHITE, SATIN); } over(m, [a, end, b, FACE], lid, WHITE, CEILING);
        let f = FACE - 0.006; for (p, q, u, v) in [(a, g - 1.2, base, lid), (g + 1.2, c, base, lid), (g - 1.2, g + 1.2, 2.15, lid), (g - 1.2, g + 1.2, base, fall(FACE) - 0.01), (c, h - wd, base, lid), (h + wd, b, base, lid), (h - wd, h + wd, UPPER + LID, lid), (h - wd, h + wd, base, UPPER)] { side(m, [q, f], [p, f], [u; 2], [v; 2], WHITE, SATIN); side(m, [p, f + 0.01], [q, f + 0.01], [u; 2], [v; 2], SHELL, PANEL); }
        for (p, q, u, v) in [(a, c - 2.05, DECK, lid), (c + 2.05, b, DECK, lid), (c - 2.05, c + 2.05, DECK + ROUND, lid)] { side(m, [p, end], [q, end], [u; 2], [v; 2], WHITE, SATIN); }
        // ---- its floors: down from the gate (and what is under it), up from the corridor, and level where they meet
        let (p, q) = (c - 0.06, c + 0.06); let deck = |m: &mut Mesh, r: [f32; 4], z: V, up: bool, c: C, f: u8| lie(m, &[[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], &[z[0], z[0], z[1], z[1]], up, c, f);
        deck(m, [a, meet, p, FACE], [DECK, fall(FACE)], true, GREY, CARPET); deck(m, [g - 1.2, FACE, g + 1.2, HEAD], [fall(FACE), 0.0], true, GREY, CARPET); deck(m, [a, meet, p, FACE], [DECK - 0.2, fall(FACE) - 0.2], false, SHELL, SATIN); flat(m, [a, FACE - 24.0, p, FACE], sill - 0.02, SHELL, SATIN);
        deck(m, [q, foot, b, FACE], [DECK, UPPER], true, GREY, CARPET); flat(m, [q, meet, b, foot], DECK, GREY, CARPET); flat(m, [a, end, b, meet], DECK, GREY, CARPET);
        // ---- the wall between, its free end, a rail either side and one along the glass
        side(m, [p, meet], [p, FACE], [base; 2], [lid; 2], WHITE, SATIN); side(m, [q, FACE], [q, meet], [base; 2], [lid; 2], WHITE, SATIN); side(m, [q, meet], [p, meet], [base; 2], [lid; 2], WHITE, SATIN);
        for s in [a + 0.10, p - 0.07] { bar(m, [s, FACE, fall(FACE) + 0.95], [s, meet, DECK + 0.95], 0.04, STEEL, ANODISED); } for s in [q + 0.07, b - 0.10] { bar(m, [s, FACE, UPPER + 0.95], [s, foot, DECK + 0.95], 0.04, STEEL, ANODISED); bar(m, [s, foot, DECK + 0.95], [s, if s < b - 1.0 { meet } else { end }, DECK + 0.95], 0.04, STEEL, ANODISED); } bar(m, [a + 0.10, meet, DECK + 0.95], [a + 0.10, end, DECK + 0.95], 0.04, STEEL, ANODISED);
        // (posts, and the steel that leans between them behind the glass)
        let n = 10; let t = |k: i32| FACE + (end - FACE) * k as f32 / n as f32; for s in [x0 + 0.10, x1 - 0.10] { for k in 0..=n { let u = t(k).clamp(end + 0.02, FACE - 0.07); HERE.boxed(m, s, u, sill, 0.22, if k == n { 0.24 } else { 0.14 }, head - sill, SHELL, SATIN); } for k in 0..n { let (u, v) = if k % 2 == 0 { (sill, head) } else { (head, sill) }; bar(m, [s, t(k), u], [s, t(k + 1), v], 0.10, SLANT, SATIN); } }
        // (the glass is held: a rail under it and over it from wall to wall, an upright at every post and halfway between)
        for s in [x0 + 0.01, x1 - 0.01] { self.h.glass.quad([[s, FACE, sill], [s, z, sill], [s, z, head], [s, FACE, head]], GLASS, 0); let m = &mut self.h.solid; for v in [sill + 0.045, head - 0.045] { bar(m, [s, FACE, v], [s, z, v], 0.10, FRAME, SATIN); } for k in 0..=2 * n { let u = (FACE + (end - FACE) * k as f32 / (2 * n) as f32).clamp(z + 0.04, FACE - 0.04); bar(m, [s, u, sill + 0.08], [s, u, head - 0.08], if k % 2 == 0 { 0.10 } else { 0.06 }, FRAME, SATIN); } }
        for (s, half) in [((a + p) / 2.0, 1), ((q + b) / 2.0, 0)] { for k in 0..8 { let u = FACE - 1.6 - k as f32 * 3.3; over(&mut self.h.solid, [s - 0.09, u - 0.75, s + 0.09, u + 0.75], lid - 0.005, [255, 250, 240], LAMP); self.lamp([s, u, lid - 0.1], if (k + half) % 2 == 0 { 0 } else { 2 }); } }
        // ---- the two piers that carry it
        for d in [9.0, 20.0] { let m = &mut self.h.solid; HERE.boxed(m, c, y(d), DOWN, 0.8, 1.0, base - DOWN + 0.01, SHELL, CONCRETE); self.h.walk.blocks.push([c - 0.4, y(d) - 0.5, c + 0.4, y(d) + 0.5, DOWN, DOWN + 2.5]); }
        // ---- where one walks in it
        self.deck(&[[g - 1.2, FACE], [g + 1.2, FACE], [g + 1.2, HEAD], [g - 1.2, HEAD]], &[fall(FACE), fall(FACE), 0.0]); self.deck(&[[a, meet], [p, meet], [p, FACE], [a, FACE]], &[DECK, DECK, fall(FACE)]); self.deck(&[[q, foot], [b, foot], [b, FACE], [q, FACE]], &[DECK, DECK, UPPER]); self.deck(&[[q, meet], [b, meet], [b, foot], [q, foot]], &[DECK; 3]); self.deck(&[[a, end], [b, end], [b, meet], [a, meet]], &[DECK; 3]);
        self.bound([a + 0.1, FACE], [a + 0.1, meet], [fall(FACE), DECK]); self.bound([a + 0.1, meet], [a + 0.1, end], [DECK; 2]); self.bound([p, FACE], [p, meet], [fall(FACE), DECK]); self.bound([q, FACE], [q, foot], [UPPER, DECK]); self.bound([q, foot], [q, meet], [DECK; 2]); self.bound([b - 0.1, FACE], [b - 0.1, foot], [UPPER, DECK]); self.bound([b - 0.1, foot], [b - 0.1, end], [DECK; 2]);
        for (u, v, z) in [(a, g - 1.2, fall(FACE)), (g + 1.2, p, fall(FACE)), (q, h - wd, UPPER), (h + wd, b, UPPER)] { self.bound([u, FACE], [v, FACE], [z; 2]); } for (u, v) in [(a, c - 2.05), (c + 2.05, b)] { self.bound([u, end], [v, end], [DECK; 2]); }
    }

    /// the round room at the link's end, on its column, and every bridge from it
    fn rotunda(&mut self, l: &Link, to: &[(V, f32)]) {
        let o = [mid(l), y(l.at)]; let on = |a: f32| [o[0] + l.r * a.cos(), o[1] + l.r * a.sin()]; let top = std::f32::consts::FRAC_PI_2; let half = (1.2 / l.r).asin(); let wide = (2.05 / l.r).asin();
        // (each bridge's cab: a room whose way out looks along x; the bridge comes into it at a slant)
        let cabs: Vec<(V, V, f32)> = to.iter().map(|&(q, z)| { let d = [x(q[0]), y(q[1])]; let steep = way(o, d).0[1]; ([d[0] - 3.1, d[1] - 2.1 * steep], d, z) }).collect();
        let mut dirs: Vec<(f32, usize)> = cabs.iter().enumerate().map(|(k, q)| { let d = way(o, q.0).0; (d[1].atan2(d[0]), k) }).collect(); dirs.sort_by(|a, b| a.0.total_cmp(&b.0));
        // its plan, turning left from the mouth's far side: facets, and a side for each that joins
        let (mut p, mut open) = (vec![], vec![]); let mut at = top + wide; let full = top - wide + std::f32::consts::TAU; let arc = |p: &mut Vec<V>, a: f32, b: f32| { let n = ((b - a) / 0.6).ceil().max(1.0) as i32; for i in 0..n { p.push(on(a + (b - a) * i as f32 / n as f32)); } };
        for &(a, _) in &dirs { let a = if a < at { a + std::f32::consts::TAU } else { a }; arc(&mut p, at, a - half); open.push((p.len(), LID)); p.push(on(a - half)); at = a + half; } arc(&mut p, at, full); open.push((p.len(), ROUND)); p.push(on(full));
        self.room(&p, &open, DECK, ROUND, 0.2, SILVER); self.strip(o[0], o[1], DECK + ROUND, 1.6, 0.3); self.lamp([o[0], o[1], DECK + ROUND - 0.1], 0);
        { let m = &mut self.h.solid; turned(m, [o[0], o[1], DOWN], &[(DECK - 0.3 - DOWN, 0.7), (0.0, 0.7)], 8, SILVER, SATIN); }
        for &(a, k) in &dirs { let (t, d, z) = cabs[k]; let u = [a.cos(), a.sin()]; let from = add(o, u, l.r * half.cos()); self.tunnel(from, t, DECK, z); self.cab(t, u, d, z, z == SILL); }
    }
    /// a jet bridge: one tunnel inside another, from the rotunda down to the cab; the leg it is driven on
    fn tunnel(&mut self, p: V, q: V, zp: f32, zq: f32) {
        let (u, l) = way(p, q); let n = left(u); let z = |t: f32| zp + (zq - zp) * t; let on = |t: f32, k: f32| add(add(p, u, l * t), n, k); let (w, o) = (1.2f32, [1.5f32, 1.65f32]); let split = 0.5f32; let m = &mut self.h.solid; let (lo, hi) = ([-0.3f32, -0.45f32], [2.70f32, 2.85f32]);
        // (floor, lid, sides; across from the left hand: -w is the right one)
        let level = |m: &mut Mesh, a: f32, b: f32, k: f32, h: f32, up: bool, c: C, f: u8| lie(m, &[on(a, -k), on(b, -k), on(b, k), on(a, k)], &[z(a) + h, z(b) + h, z(b) + h, z(a) + h], up, c, f);
        let wall = |m: &mut Mesh, a: f32, b: f32, k: f32, h: V, inn: bool, c: C, f: u8| { let (s, t) = if inn { (a, b) } else { (b, a) }; side(m, on(s, -k), on(t, -k), [z(s) + h[0], z(t) + h[0]], [z(s) + h[1], z(t) + h[1]], c, f); side(m, on(t, k), on(s, k), [z(t) + h[0], z(s) + h[0]], [z(t) + h[1], z(s) + h[1]], c, f); };
        level(m, 0.0, 1.0, w, 0.0, true, GREY, CARPET); level(m, 0.0, 1.0, w, LID, false, WHITE, SATIN); wall(m, 0.0, 1.0, w, [0.0, LID], true, WHITE, CLAD); wall(m, 0.0, 1.0, w - 0.012, [0.0, 0.16], true, GREY, SATIN);
        for (k, a, b) in [(0usize, 0.0f32, split), (1, split, 1.0)] { level(m, a, b, o[k], hi[k], true, SILVER, SATIN); level(m, a, b, o[k], lo[k], false, SILVER, SATIN); wall(m, a, b, o[k], [lo[k], hi[k]], false, SILVER, CLAD); }
        // (the ends of the metal: at the rotunda, where the wide one begins, at the cab)
        for (t, e, a, b) in [(0.0f32, -1.0f32, (w, 0.0, LID), (o[0], lo[0], hi[0])), (split, -1.0, (o[0], lo[0], hi[0]), (o[1], lo[1], hi[1])), (1.0, 1.0, (w, 0.0, LID), (o[1], lo[1], hi[1]))] { let z = z(t); let mut r = |k0: f32, k1: f32, v0: f32, v1: f32| { let (a, b) = if e < 0.0 { (on(t, k1), on(t, k0)) } else { (on(t, k0), on(t, k1)) }; side(m, b, a, [z + v0; 2], [z + v1; 2], SILVER, SATIN); }; r(-b.0, -a.0, b.1, b.2); r(a.0, b.0, b.1, b.2); r(-a.0, a.0, b.1, a.1); r(-a.0, a.0, a.2, b.2); }
        wall(m, split + 0.05, 0.90, o[1] + 0.02, [0.15, 2.45], false, BLUE, SATIN); wall(m, split - 0.012, split + 0.012, w - 0.016, [0.0, LID], true, DARK, SATIN); for k in [-w + 0.09, w - 0.09] { let (a, b) = (on(0.0, k), on(1.0, k)); bar(m, [a[0], a[1], zp + 0.95], [b[0], b[1], zq + 0.95], 0.04, STEEL, ANODISED); }
        // the leg: a beam under it, a post each side, a bogie on two wheels
        { let t = 0.76; let c = on(t, 0.0); let s = Spot { o: [c[0], c[1], 0.0], d: n }; let under = z(t) - 0.45; s.boxed(m, 0.0, 0.0, under - 0.36, 4.6, 0.34, 0.37, DARK, SATIN); for e in [-1.0f32, 1.0] { s.boxed(m, e * 2.14, 0.0, DOWN + 0.75, 0.32, 0.32, z(t) + 1.5 - DOWN - 0.75, SILVER, SATIN); } s.boxed(m, 0.0, 0.0, DOWN + 0.5, 4.6, 0.5, 0.36, DARK, SATIN); { let (a, b) = (s.at(-2.3, 0.0, 0.0), s.at(2.3, 0.0, 0.0)); self.h.walk.sides.push([a[0], a[1], b[0], b[1], DOWN, DOWN]); } let m = &mut self.h.solid;
          for e in [-1.0f32, 1.0] { let r = |y: f32| -> Vec<P> { (0..10).map(|i| { let a = i as f32 / 10.0 * std::f32::consts::TAU; s.at(e * 1.1 + y, 0.5 * a.cos(), DOWN + 0.5 + 0.5 * a.sin()) }).collect() }; let (a, b) = (r(0.17), r(-0.17)); let mut back = b.clone(); back.reverse(); accra_rooms::shape::skin(m, &[a.clone(), b], [26, 26, 28], RUBBER); accra_rooms::shape::cap(m, &a, [26, 26, 28], RUBBER); accra_rooms::shape::cap(m, &back, [26, 26, 28], RUBBER); } }
        let k = (l / 3.4) as i32; for i in 0..k { let t = (i as f32 + 0.5) / k as f32; let h = 0.75 / l; level(&mut self.h.solid, t - h, t + h, 0.09, LID - 0.006, false, [255, 250, 240], LAMP); let c = on(t, 0.0); self.lamp([c[0], c[1], z(t) + LID - 0.1], 2); }
        self.deck(&[on(0.0, -w), on(1.0, -w), on(1.0, w), on(0.0, w)], &[zp, zq, zq]); for k in [-w, w] { self.bound(on(0.0, k), on(1.0, k), [zp, zq]); }
    }
    /// the cab at its end: five sides, one the tunnel's, one the way to the aircraft, with a hood of black folds where one stands there and a shutter where none does
    fn cab(&mut self, t: V, u: V, d: V, z: f32, manned: bool) {
        let n = left(u); let p = [add(t, n, -1.2), [d[0], d[1] - 1.4], [d[0], d[1] + 1.4], add(t, n, 1.2)]; let mut open = vec![(3, LID)]; if manned { open.push((1, LID)); } self.room(&p, &open, z, LID, 0.2, SILVER); let c = [(t[0] + d[0]) / 2.0, (t[1] + d[1]) / 2.0]; self.strip(c[0], c[1], z + LID, 0.9, 0.3); self.lamp([c[0], c[1], z + LID - 0.1], 2);
        let m = &mut self.h.solid; if !manned { side(m, [d[0] - 0.02, d[1] - 1.1], [d[0] - 0.02, d[1] + 1.1], [z; 2], [z + 2.2; 2], [120, 126, 132], RIBS); side(m, [d[0] + 0.23, d[1] + 1.4], [d[0] + 0.23, d[1] - 1.4], [z - 0.1; 2], [z + 2.4; 2], DARK, RIBS); return; }
        // (the wall's own thickness round the way out)
        let e = d[0] + 0.2; lie(m, &[[d[0], d[1] - 1.4], [e, d[1] - 1.4], [e, d[1] + 1.4], [d[0], d[1] + 1.4]], &[z; 4], true, STEEL, RIBS); lie(m, &[[d[0], d[1] - 1.4], [e, d[1] - 1.4], [e, d[1] + 1.4], [d[0], d[1] + 1.4]], &[z - 0.3; 4], false, SILVER, SATIN);
        for i in 0..7 { let u = d[0] + 0.06 + i as f32 * 0.12; let fold = if i % 2 == 0 { 0.0 } else { 0.035 }; if i < 3 { for e in [-0.97f32, 0.97] { HERE.boxed(m, u, d[1] + e, z - 0.2, 0.12, 0.9 - fold, 2.5 - fold, [34, 35, 38], RUBBER); } } HERE.boxed(m, u, d[1], z + 2.05 + fold, 0.12, 2.84 - fold, 0.66 - 2.0 * fold, [34, 35, 38], RUBBER); } HERE.boxed(m, d[0] + 0.24, d[1], z - 0.3, 0.3, 1.1, 0.3, STEEL, RIBS);
        for (a, b) in [(-1.4f32, 4.7 - crate::plane::DOOR[1]), (4.7 - crate::plane::DOOR[0], 1.4)] { self.bound([d[0] + 0.15, d[1] + a], [d[0] + 0.15, d[1] + b], [z; 2]); } // (between them the aircraft's own door: busway.rs `aboard`)
    }
    /// the square blue tower beside the rotunda, its gate's yellow sign on a post
    fn tower(&mut self, i: usize, l: &Link) {
        let x1 = x(l.tower + 7.0).min(mid(l) - l.r - 0.25); let (x, y) = (x1 - 3.5, y(l.at)); let top = DOWN + 11.5; let m = &mut self.h.solid; HERE.boxed(m, x, y, DOWN, 7.0, 7.0, top - DOWN, WHITE, MOSAIC); HERE.boxed(m, x, y, top, 7.1, 7.1, 0.4, SHELL, SATIN); self.h.walk.blocks.push([x - 3.5, y - 3.5, x + 3.5, y + 3.5, DOWN, DOWN + 3.0]); self.h.walk.blocks.push([mid(l) - 0.7, y - 0.7, mid(l) + 0.7, y + 0.7, DOWN, DOWN + 2.5]); let m = &mut self.h.solid;
        let q = [x - 2.0, y + 2.3]; HERE.boxed(m, q[0], q[1], top + 0.4, 0.2, 0.2, 2.0, DARK, SATIN); HERE.boxed(m, q[0], q[1], top + 2.4, 2.0, 0.3, 1.1, [231, 180, 22], SATIN); for d in [[1.0f32, 0.0f32], [-1.0, 0.0]] { self.sign(Spot { o: [q[0], q[1], 0.0], d }, 0.0, 0.155, top + 2.95, 1.8, 1.0, 340 + i as u32); }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    /// every plan a walker stands on turns left and bends nowhere inwards, and its middle is on it
    #[test]
    fn floors_are_whole() { let h = crate::airside::build(1); assert!(h.walk.ramps.len() > 40); for r in &h.walk.ramps { let n = r.p.len(); for i in 0..n { let (a, b, c) = (r.p[i], r.p[(i + 1) % n], r.p[(i + 2) % n]); assert!((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > -1e-3, "{:?}", r.p); } let c = [0, 1].map(|k| r.p.iter().map(|p| p[k]).sum::<f32>() / n as f32); assert!(r.at(c[0], c[1]).is_some()); } }
    /// what it costs, and what one can walk up (1 in 8 at the steepest)
    #[test]
    fn light_and_not_steep() { let mut b = Build::new(2, [-190.0, -115.0, 215.0, 2.0]); b.bridges(); let n = b.h.solid.idx.len() / 3; println!("six links, seven bridges: {n} triangles"); assert!(n < 9200, "{n}"); for r in &b.h.walk.ramps { assert!(r.g[0].hypot(r.g[1]) < 0.13, "{:?} {:?}", r.g, r.p); } }
}
