//! The shops' fronts. Kobina, 28 Dec 2026: "I want the glass aluminium frames (profiles) to be made to look like real ones, doors that open, both manually and
//! automatically. all shop fronts look alike." The frames are aluminium as it is extruded: a tube 44 mm by 100, its edges rounded, a joint line where the glazing
//! bead clips in, a black gasket against the pane; heavier along the floor, joints cut where bars meet. Each shop has a kind of front, a frame, a way in, a sign and
//! a head of its own (src/mall/shops.json `front`), after what stands in the real mall (docs/research/accra-mall/reports/real-place.md, section 5).
//! Each front is made near (all of it) and far (its bars as plain boxes, its letters flat). The doors' leaves are apart: they move (doors.rs).
use super::home;
use super::doors::Leaf;
use super::letters::{self, Face, Letters};
use super::{finish::*, unit, sub, Mesh, Unit, P};

/// a front's make: kind, frame, door, where along, sign, head (the numbers are src/mall/index.ts FRONT's)
#[derive(Clone, Copy, Default, PartialEq, Debug)]
pub struct Look { pub kind: u8, pub frame: u8, pub door: u8, pub at: u8, pub sign: u8, pub head: u8, /** how high the front goes before the band over it, where that is less than the mall's own (a branch under a lower ceiling); 0: the mall's */ pub over: f32 }
pub const FULL: u8 = 0; pub const BAND: u8 = 1; pub const GRID: u8 = 2; pub const FRAMELESS: u8 = 3; pub const OPENED: u8 = 4; pub const TIMBER: u8 = 5; pub const PORTAL: u8 = 6; pub const HATCH: u8 = 7; pub const HOARD: u8 = 8;
/// the exchange bureau's place in shops.json (39A): a cash machine stands behind its window, and it has nothing new in and no sale
pub const BUREAU: usize = 33;
pub const PAIR: u8 = 0; pub const SINGLE: u8 = 1; pub const SLIDE: u8 = 2; pub const HELD: u8 = 3; pub const NONE: u8 = 4;
const LIT: u8 = 0; const HALO: u8 = 1; const BOX: u8 = 2; const OVAL: u8 = 3; const FLAT: u8 = 4; const NEON: u8 = 5; pub const UNSIGNED: u8 = 6;
const PLASTER: u8 = 0; const PANEL: u8 = 1; const SLAT: u8 = 2; const BRICK: u8 = 3; const STONE: u8 = 4; const PLANK: u8 = 5;

/// the glass's top where it runs the whole height, where a head comes down over it, a door's top, a pier's width, the mall's own band over the fronts
pub const TALL: f32 = 3.24; pub const LOW: f32 = 2.72; pub const DOOR: f32 = 2.36; const PIER: f32 = 0.3; const OVER: f32 = 3.62;
const BLACK: [u8; 3] = [16, 16, 17]; const GASKET: [u8; 3] = [14, 14, 15]; const STEEL: [u8; 3] = [186, 187, 188];

#[derive(Default)]
pub struct Front { pub near: Mesh, pub far: Mesh, pub glass: Mesh, pub pane: Mesh, pub glow: Mesh, /** outside models that stay where they are: lib.rs `fixed` */ pub fixed: Vec<Fixed> }
/// an outside model that is no shop's goods: which (home.rs), its place
pub type Fixed = (usize, [f32; 16]);
/// a model that faces three's -z, its foot at `p`, turned to face `way`, stretched by `k` across, up and deep
pub use accra_rooms::shape::faces;
/// a bar's stuff: its colour, its finish, whether it takes glass on its left and on its right, whether it is drawn plain
#[derive(Clone, Copy)]
pub struct Bar { pub half: f32, pub front: f32, pub back: f32, pub c: [u8; 3], pub f: u8, pub l: bool, pub r: bool, pub bead: bool }
fn mix(a: P, u: P, x: f32, v: P, y: f32) -> P { [a[0] + u[0] * x + v[0] * y, a[1] + u[1] * x + v[1] * y, a[2] + u[2] * x + v[2] * y] }
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
/// four corners with a normal at each side of it, wound to face them
fn sheet(m: &mut Mesh, q: [P; 4], n0: P, n1: P, c: [u8; 3], f: u8) {
    let g = super::cross(sub(q[1], q[0]), sub(q[3], q[0])); let flip = dot(g, n0) + dot(g, n1) < 0.0;
    let i = [m.vert(q[0], n0, c, f), m.vert(q[1], n1, c, f), m.vert(q[2], n1, c, f), m.vert(q[3], n0, c, f)];
    m.idx.extend(if flip { [i[0], i[2], i[1], i[0], i[3], i[2]] } else { [i[0], i[1], i[2], i[0], i[2], i[3]] });
}
/// a length of profile from a to b: `u` across its face, `v` out of the shop
pub fn bar(m: &mut Mesh, a: P, b: P, u: P, v: P, s: &Bar) {
    const R: f32 = 0.0025;
    let line = |m: &mut Mesh, p: [f32; 2], q: [f32; 2], np: [f32; 2], nq: [f32; 2], c: [u8; 3], f: u8| { let n = |k: [f32; 2]| unit([u[0] * k[0] + v[0] * k[1], u[1] * k[0] + v[1] * k[1], u[2] * k[0] + v[2] * k[1]]);
        sheet(m, [mix(a, u, p[0], v, p[1]), mix(a, u, q[0], v, q[1]), mix(b, u, q[0], v, q[1]), mix(b, u, p[0], v, p[1])], n(np), n(nq), c, f); };
    let (w, fr, bk) = (s.half, s.front, -s.back);
    line(m, [-w + R, fr], [w - R, fr], [0., 1.], [0., 1.], s.c, s.f); line(m, [-w + R, bk], [w - R, bk], [0., -1.], [0., -1.], s.c, s.f);
    for (k, glazed) in [(-1.0f32, s.l), (1.0, s.r)] {
        let n = [k, 0.0];
        line(m, [k * (w - R), fr], [k * w, fr - R], [0., 1.], n, s.c, s.f); line(m, [k * (w - R), bk], [k * w, bk + R], [0., -1.], n, s.c, s.f);
        if !(glazed && s.bead) { line(m, [k * w, fr - R], [k * w, bk + R], n, n, s.c, s.f); continue; }
        for (e, o) in [(1.0f32, fr - R), (-1.0, bk + R)] {
            // (in from the face: the tube, the joint, the bead, the gasket on the glass)
            line(m, [k * w, o], [k * w, e * 0.0255], n, n, s.c, s.f); line(m, [k * w, e * 0.0255], [k * w, e * 0.0235], n, n, s.c, SEAM);
            line(m, [k * w, e * 0.0235], [k * (w + 0.003), e * 0.0215], [k * 0.7, e * 0.7], [k * 0.7, e * 0.7], s.c, s.f); line(m, [k * (w + 0.003), e * 0.0215], [k * (w + 0.003), e * 0.009], n, n, s.c, s.f);
            line(m, [k * (w + 0.003), e * 0.009], [k * (w + 0.009), e * 0.0075], [0., e], [0., e], s.c, SEAM); line(m, [k * (w + 0.009), e * 0.0075], [k * (w + 0.009), e * 0.004], n, n, s.c, SEAM);
        }
    }
}
/// its two ends
pub fn ends(m: &mut Mesh, a: P, b: P, u: P, v: P, s: &Bar) { for (p, k) in [(a, -1.0f32), (b, 1.0)] { let n = unit(sub(b, a)).map(|t| t * k); let (w, f, r) = (s.half, s.front, -s.back); sheet(m, [mix(p, u, -w, v, r), mix(p, u, w, v, r), mix(p, u, w, v, f), mix(p, u, -w, v, f)], n, n, s.c, s.f); } }
/// a round bar along points
pub fn tube(m: &mut Mesh, p: &[P], r: f32, n: usize, c: [u8; 3], f: u8) {
    let mut rings: Vec<Vec<(P, P)>> = Vec::new();
    for i in 0..p.len() {
        let t = unit(sub(p[(i + 1).min(p.len() - 1)], p[i.max(1) - 1])); let h = if t[2].abs() > 0.9 { [1., 0., 0.] } else { [0., 0., 1.] };
        let u = unit(super::cross(t, h)); let v = super::cross(t, u);
        rings.push((0..n).map(|k| { let a = k as f32 / n as f32 * std::f32::consts::TAU; let (s, c) = a.sin_cos(); let d = [0, 1, 2].map(|j| u[j] * c + v[j] * s); (mix(p[i], d, r, d, 0.0), d) }).collect());
    }
    for w in rings.windows(2) { for k in 0..n { let j = (k + 1) % n; sheet(m, [w[0][k].0, w[0][j].0, w[1][j].0, w[1][k].0], w[0][k].1, w[0][j].1, c, f); } }
    for (g, k) in [(0, 0), (p.len() - 1, p.len().max(2) - 2)] { let d = unit(sub(p[g], p[k.max(if g == 0 { 1 } else { 0 })])); for j in 1..n - 1 { let q = [rings[g][0].0, rings[g][j].0, rings[g][j + 1].0]; let o = super::cross(sub(q[1], q[0]), sub(q[2], q[0])); let i = q.map(|q| m.vert(q, d, c, f)); m.idx.extend(if dot(o, d) > 0.0 { i } else { [i[0], i[2], i[1]] }); } }
}

/// a frame's colour and finish
fn frame(k: u8, accent: [u8; 3]) -> ([u8; 3], u8) {
    match k { 0 => ([132, 136, 142], ANODISED), 1 => ([232, 232, 229], SATIN), 2 => ([26, 26, 28], SATIN), 3 => ([92, 72, 56], ANODISED), 4 => ([206, 168, 104], ANODISED), 5 => ([150, 104, 64], WOOD), 6 => ([84, 54, 36], WOOD), 7 => ([206, 170, 126], WOOD), _ => (accent, SATIN) }
}
/// how wide the way in is: from, to along the edge
pub fn doorway(l: f32, k: Look) -> (f32, f32) {
    let room = l - 2.0 * pier(l);
    let w = match (k.kind, k.door) { (HOARD, _) => 1.0, (HATCH, _) => 1.0, (OPENED, _) => if l > 40.0 { 9.0 } else if l > 8.0 { 4.4 } else { (room - 0.5).min(3.2) }, (_, SINGLE) => 1.0, (_, SLIDE) => ((room - 0.3) * 0.48).min(2.3), _ => 1.84 }.min(room - 0.1);
    let c = match k.at { 1 => pier(l) + 0.5 + w * 0.5, 2 => l - pier(l) - 0.5 - w * 0.5, _ => l * 0.5 };
    let c = c.clamp(pier(l) + w * 0.5, l - pier(l) - w * 0.5);
    (c - w * 0.5, c + w * 0.5)
}
pub fn pier(l: f32) -> f32 { if l < 2.6 { 0.14 } else if l < 4.5 { 0.2 } else { PIER } }
pub fn over(k: Look) -> f32 { if k.over > 0.0 { k.over.min(OVER) } else { OVER } }
pub fn top(k: Look) -> f32 { let t = match k.kind { FULL | FRAMELESS => if k.head == PLASTER { TALL } else { 2.92 }, _ => LOW }; if k.over > 0.0 { t.min(over(k) - 0.42) } else { t } }

/// one edge's front under way
struct Make<'a> { f: Front, o: [f32; 2], d: P, n: P, z: f32, words: &'a Letters }
impl Make<'_> {
    fn at(&self, t: f32, out: f32, h: f32) -> P { [self.o[0] + self.d[0] * t + self.n[0] * out, self.o[1] + self.d[1] * t + self.n[1] * out, self.z + h] }
    /// a box: along (its middle), out (its middle), up (its foot), and its size
    #[allow(clippy::too_many_arguments)]
    fn solid(&mut self, t: f32, out: f32, h: f32, w: f32, dep: f32, tall: f32, c: [u8; 3], f: u8, far: bool) { let p = self.at(t, out, h); let d = [self.d[0], self.d[1]]; self.f.near.block(p, d, w, dep, tall, c, f); if far { self.f.far.block(p, d, w, dep, tall, c, f); } }
    fn post(&mut self, t: f32, a: f32, b: f32, s: &Bar) { let (p, q) = (self.at(t, 0.0, a), self.at(t, 0.0, b)); bar(&mut self.f.near, p, q, self.d, self.n, s); bar(&mut self.f.far, p, q, self.d, self.n, &Bar { bead: false, ..*s }); }
    /// a bar along, between two posts: `l` is under it, `r` over; a hair of shadow at each end where it is cut to the post
    fn rail(&mut self, h: f32, a: f32, b: f32, s: &Bar) {
        let (p, q) = (self.at(a, 0.0, h), self.at(b, 0.0, h)); bar(&mut self.f.near, p, q, [0., 0., 1.], self.n, s); bar(&mut self.f.far, p, q, [0., 0., 1.], self.n, &Bar { bead: false, ..*s });
        for t in [a + 0.0005, b - 0.0005] { for (o, k) in [(s.front + 0.0003, 1.0f32), (-s.back - 0.0003, -1.0)] { let n = self.n.map(|v| v * k); let q = [self.at(t - 0.0006, o, h - s.half), self.at(t + 0.0006, o, h - s.half), self.at(t + 0.0006, o, h + s.half), self.at(t - 0.0006, o, h + s.half)]; sheet(&mut self.f.near, q, n, n, s.c, SEAM); } }
    }
    fn glass(&mut self, a: f32, b: f32, lo: f32, hi: f32) { let q = [self.at(a, 0.0, lo), self.at(b, 0.0, lo), self.at(b, 0.0, hi), self.at(a, 0.0, hi)]; self.f.glass.quad(q, [255; 3], GLOSS); }
    /// words on the glass, seen from outside
    fn vinyl(&mut self, i: usize, t: f32, h: f32, cap: f32, c: [u8; 3]) { let f = Face { o: self.at(0.0, 0.006, 0.0), d: self.d, up: [0., 0., 1.], out: self.n }; let w = self.words.wide(i, cap); self.words.put(&mut self.f.near, i, &f, t - w * 0.5, h, cap, 0.0, 0.0, c, PAINT, None); }
}

/// how a frame's bars are cut
struct Kit { post: Bar, rail: Bar, foot: Bar, gap: f32 }
fn kit(k: Look, accent: [u8; 3]) -> Kit {
    let (c, f) = frame(k.frame, accent);
    let b = Bar { half: 0.022, front: 0.05, back: 0.05, c, f, l: true, r: true, bead: f != WOOD };
    match k.kind {
        GRID => Kit { post: Bar { half: 0.016, front: 0.035, back: 0.035, ..b }, rail: Bar { half: 0.012, front: 0.03, back: 0.03, ..b }, foot: Bar { half: 0.05, front: 0.035, back: 0.035, ..b }, gap: 0.92 },
        TIMBER => Kit { post: Bar { half: 0.035, front: 0.06, back: 0.05, ..b }, rail: Bar { half: 0.03, front: 0.055, back: 0.045, ..b }, foot: Bar { half: 0.06, front: 0.065, back: 0.05, ..b }, gap: 1.3 },
        PORTAL => Kit { post: b, rail: b, foot: Bar { half: 0.045, ..b }, gap: 2.6 },
        _ => Kit { post: b, rail: b, foot: Bar { half: 0.055, front: 0.054, ..b }, gap: 1.75 },
    }
}

/// a leaf of a swinging door, x from its hinge, z up; `o` which way is out
fn leaf(w: f32, h: f32, k: Look, accent: [u8; 3], o: f32, words: &Letters) -> (Mesh, Mesh) {
    let (mut m, mut g) = (Mesh::default(), Mesh::default());
    let (x, y, z) = ([1.0f32, 0., 0.], [0.0f32, o, 0.], [0.0f32, 0., 1.]);
    if k.kind == FRAMELESS {
        // a sheet of glass between two brushed rails, a long pull on each side
        let s = Bar { half: 0.05, front: 0.016, back: 0.016, c: STEEL, f: ANODISED, l: false, r: false, bead: false };
        for q in [0.062, h - 0.055] { let (a, b) = ([0.006, 0., q], [w - 0.006, 0., q]); bar(&mut m, a, b, z, y, &s); ends(&mut m, a, b, z, y, &s); }
        g.quad([[0.006, 0., 0.1], [w - 0.006, 0., 0.1], [w - 0.006, 0., h - 0.09], [0.006, 0., h - 0.09]], [255; 3], GLOSS);
        for q in [0.006, w - 0.006] { m.block([q, 0., 0.11], [1., 0.], 0.0012, 0.01, h - 0.21, [128, 176, 158], GLOSS); }
        for e in [1.0f32, -1.0] { let v = e * 0.06; tube(&mut m, &[[w - 0.09, v, 0.62], [w - 0.09, v, 1.86]], 0.016, 10, STEEL, ANODISED); for q in [0.8, 1.68] { tube(&mut m, &[[w - 0.09, 0.0, q], [w - 0.09, v, q]], 0.009, 6, STEEL, ANODISED); } }
        return (m, g);
    }
    let (c, f) = frame(k.frame, accent); let wood = f == WOOD;
    let side = if k.kind == GRID { 0.026 } else if wood { 0.05 } else { 0.036 }; let foot = if k.kind == GRID { 0.06 } else { 0.1 };
    let s = Bar { half: side, front: 0.023, back: 0.023, c, f, l: false, r: true, bead: false };
    let gap = 0.004;
    for (p, l) in [(gap + side, false), (w - gap - side, true)] { let (a, b) = ([p, 0., 0.008], [p, 0., h - 0.005]); let s = Bar { l, r: !l, ..s }; bar(&mut m, a, b, x, y, &s); ends(&mut m, a, b, x, y, &s); }
    let (a, b) = (gap + side * 2.0, w - gap - side * 2.0);
    let mut rails = vec![(0.008 + foot, foot), (h - 0.005 - side, side)];
    if k.kind == GRID { for i in 1..3 { rails.push((h * i as f32 / 3.0 + 0.05, 0.012)); } } else if wood { rails.push((0.78, 0.05)); }
    for (q, half) in &rails { bar(&mut m, [a, 0., *q], [b, 0., *q], z, y, &Bar { half: *half, l: true, r: true, ..s }); }
    // (where the pane sits in its frame: the bead's line and the gasket, both faces)
    let lo = 0.008 + foot * 2.0; let hi = h - 0.005 - side * 2.0;
    for e in [1.0f32, -1.0] { let n = [0., o * e, 0.]; let v = 0.0235 * o * e; for (p0, p1, q0, q1) in [(a - 0.009, a - 0.007, lo - 0.009, hi + 0.009), (b + 0.007, b + 0.009, lo - 0.009, hi + 0.009), (a - 0.007, b + 0.007, lo - 0.009, lo - 0.007), (a - 0.007, b + 0.007, hi + 0.007, hi + 0.009)] { sheet(&mut m, [[p0, v, q0], [p1, v, q0], [p1, v, q1], [p0, v, q1]], n, n, c, SEAM); }
        let v = 0.005 * o * e; if !wood { for (p0, p1, q0, q1) in [(a, a + 0.007, lo, hi), (b - 0.007, b, lo, hi), (a, b, lo, lo + 0.007), (a, b, hi - 0.007, hi)] { sheet(&mut m, [[p0, v, q0], [p1, v, q0], [p1, v, q1], [p0, v, q1]], n, n, c, SEAM); } } }
    if wood { m.block([(a + b) * 0.5, 0., lo - 0.002], [1., 0.], b - a, 0.022, 0.73 - lo + 0.004, c, f); }
    g.quad([[a, 0., if wood { 0.83 } else { lo }], [b, 0., if wood { 0.83 } else { lo }], [b, 0., hi], [a, 0., hi]], [255; 3], GLOSS);
    // the pulls: a bow on each side of the mall's own doors, a straight bar on the others; the lock under it
    let pull = w - gap - side;
    for e in [1.0f32, -1.0] {
        let v = |q: f32| o * e * q;
        if k.kind == FULL || k.kind == BAND || k.kind == HATCH { let p: Vec<P> = (0..=12).map(|i| { let t = i as f32 / 12.0; let r = (t * std::f32::consts::PI).sin(); [pull - 0.085 * r, v(0.024 + 0.05 * r.min(0.55) / 0.55), 0.86 + 0.46 * t] }).collect(); tube(&mut m, &p, 0.0115, 8, STEEL, ANODISED); }
        else { let (hc, hf) = if k.kind == PORTAL || wood { ([196, 158, 96], ANODISED) } else { (BLACK, SATIN) }; tube(&mut m, &[[pull, v(0.068), 0.8], [pull, v(0.068), 1.45]], 0.013, 8, hc, hf); for q in [0.88, 1.37] { tube(&mut m, &[[pull, v(0.022), q], [pull, v(0.068), q]], 0.008, 6, hc, hf); } }
        let y0 = v(0.0235); let n = [0., o * e, 0.]; let mid = [pull, v(0.0285), 0.74];
        tube(&mut m, &[[pull, y0, 0.74], mid], 0.019, 12, STEEL, ANODISED); sheet(&mut m, [[pull - 0.002, v(0.0289), 0.732], [pull + 0.002, v(0.0289), 0.732], [pull + 0.002, v(0.0289), 0.748], [pull - 0.002, v(0.0289), 0.748]], n, n, BLACK, PAINT);
        // push or pull, by the hand
        let along = if o * e > 0.0 { -1.0f32 } else { 1.0 }; let face = Face { o: [0., v(0.0245), 0.], d: [along, 0., 0.], up: [0., 0., 1.], out: n };
        let i = if e > 0.0 { letters::PUSH } else { letters::PULL }; let cap = 0.016; let half = words.wide(i, cap) * 0.5; if side > 0.03 { words.put(&mut m, i, &face, along * pull - half, 1.4, cap, 0.0, 0.0, if c[1] > 120 { [30, 32, 36] } else { [230, 230, 228] }, PAINT, None); }
    }
    // the hinge's knuckles, and the pivot's shoe at the foot
    for q in [0.22, h * 0.5, h - 0.25] { tube(&mut m, &[[0.0, o * 0.026, q - 0.045], [0.0, o * 0.026, q + 0.045]], 0.008, 8, if c[1] < 60 { BLACK } else { STEEL }, ANODISED); }
    (m, g)
}
/// a leaf that slides: x along from its closing edge
fn slider(w: f32, h: f32, k: Look, accent: [u8; 3], o: f32) -> (Mesh, Mesh) {
    let (mut m, mut g) = (Mesh::default(), Mesh::default());
    let (c, f) = if k.kind == FRAMELESS { (STEEL, ANODISED) } else { frame(k.frame, accent) }; let (x, y, z) = ([1.0f32, 0., 0.], [0.0f32, o, 0.], [0.0f32, 0., 1.]);
    let s = Bar { half: 0.02, front: 0.018, back: 0.018, c, f, l: false, r: false, bead: false };
    for p in [0.021, w - 0.02] { let (a, b) = ([p, 0., 0.012], [p, 0., h]); bar(&mut m, a, b, x, y, &s); ends(&mut m, a, b, x, y, &s); }
    for (q, half) in [(0.052, 0.04), (h - 0.02, 0.02)] { bar(&mut m, [0.041, 0., q], [w - 0.04, 0., q], z, y, &Bar { half, ..s }); }
    // (the rubber that meets its fellow, and the line of dots at the eye that says there is glass)
    m.block([-0.002, 0., 0.012], [1., 0.], 0.006, 0.02, h - 0.012, GASKET, PAINT);
    g.quad([[0.041, 0., 0.09], [w - 0.04, 0., 0.09], [w - 0.04, 0., h - 0.04], [0.041, 0., h - 0.04]], [255; 3], GLOSS);
    let n = ((w - 0.16) / 0.075) as i32; for e in [1.0f32, -1.0] { for i in 0..n { let q = 0.11 + i as f32 * 0.075; let d = [0., o * e, 0.]; sheet(&mut m, [[q, o * e * 0.005, 1.38], [q + 0.034, o * e * 0.005, 1.38], [q + 0.034, o * e * 0.005, 1.414], [q, o * e * 0.005, 1.414]], d, d, [236, 238, 238], PAINT); } }
    (m, g)
}

/// a shop's front along one of its edges; its door's leaves go in `leaves`
#[allow(clippy::too_many_arguments)]
pub fn front(u: &Unit, ui: usize, i: usize, words: &Letters, foot: f32, ceil: f32, into: &mut Front, leaves: &mut Vec<Leaf>, solids: &mut Vec<[f32; 4]>) {
    let over = over(u.look); let (a, _, d, o, l) = u.edge(i); let k = u.look; let own = i as i32 == u.door; let accent = u.accent; let ink = u.ink;
    // (the glass stands 60 mm in from the line of the walls)
    let mut m = Make { f: std::mem::take(into), o: [a[0] - o[0] * 0.06, a[1] - o[1] * 0.06], d: [d[0], d[1], 0.], n: [o[0], o[1], 0.], z: u.z, words };
    let (p, hi, t) = (pier(l), top(k), kit(k, accent)); let low = foot - u.z;
    // the mall's piers: cream tile, one dark band across them, a dark foot
    for x in [p * 0.5, l - p * 0.5] {
        m.solid(x, 0.02, low, p, 0.24, 0.13 - low, [70, 66, 62], STONES, true); m.solid(x, 0.015, 0.13, p - 0.006, 0.23, 0.99, [222, 208, 184], STONES, true); m.solid(x, 0.018, 1.12, p - 0.002, 0.236, 0.27, [84, 68, 58], STONES, true); m.solid(x, 0.015, 1.39, p - 0.006, 0.23, over - 1.39, [222, 208, 184], STONES, true);
    }
    // the mall's band over every front, out past the glass, a line of shadow under it
    m.solid(l * 0.5, 0.06, over, l, 0.36, ceil - u.z - over, [236, 234, 228], PAINT, true); m.solid(l * 0.5, 0.225, over - 0.012, l, 0.014, 0.012, [120, 118, 114], PAINT, false);
    let (s0, e0) = (p, l - p); let (s, e) = if own { doorway(l, k) } else { (e0, e0) };
    let head = Bar { front: 0.05, back: 0.05, ..t.rail };
    // ---- what fills it: left of the way in, right of it, over it
    let runs: Vec<(f32, f32)> = if own { vec![(s0, s), (e, e0)] } else { vec![(s0, e0)] };
    let base = match k.kind { TIMBER => 0.62, HATCH => 1.06, _ => 0.0 };
    for (ri, &(x0, x1)) in runs.iter().enumerate() {
        if x1 - x0 < 0.03 { continue; }
        let (q, r) = (m.at(x0, 0.0, 0.0), m.at(x1, 0.0, 0.0)); solids.push([q[0], q[1], r[0], r[1]]);
        let mid = (x0 + x1) * 0.5; let w = x1 - x0;
        if x1 - x0 < 0.16 && k.kind != HOARD { m.solid(mid, 0.0, low, w, 0.1, hi - low, t.post.c, t.post.f, true); continue; }
        match k.kind {
            HOARD => { let n = (w / 1.22).ceil() as usize; for j in 0..n { let g = w / n as f32; m.solid(x0 + g * (j as f32 + 0.5), 0.0, low, g - 0.004, 0.02, hi - low, [196, 160, 112], WOOD, true); } continue; }
            FRAMELESS => {
                for (h, tall) in [(low, 0.075 - low), (hi - 0.06, 0.06)] { m.solid(mid, 0.0, h, w, 0.05, tall, STEEL, ANODISED, true); }
                let n = (w / 2.3).ceil().max(1.0) as usize; m.glass(x0, x1, 0.075, hi - 0.06);
                for j in 0..=n { let x = (x0 + w * j as f32 / n as f32).clamp(x0 + 0.004, x1 - 0.004); m.solid(x, 0.0, 0.075, 0.007, 0.012, hi - 0.135, [138, 186, 168], GLOSS, false); }
            }
            _ => {
                let fh = t.foot.half * 2.0;
                if base > 0.0 {
                    // a low wall under the glass: panels in timber, or the counter a hatch sells over
                    if k.kind == TIMBER { let n = (w / 0.7).round().max(1.0) as usize; m.solid(mid, 0.0, low, w, 0.08, base - low, t.post.c, t.post.f, true); for j in 0..n { let g = w / n as f32; let x = x0 + g * (j as f32 + 0.5); m.solid(x, 0.05, 0.14, g - 0.13, 0.014, base - 0.24, t.post.c, t.post.f, false); m.solid(x, 0.056, 0.17, g - 0.19, 0.012, base - 0.3, t.post.c.map(|v| (v as f32 * 0.82) as u8), t.post.f, false); } m.solid(mid, 0.03, base - 0.03, w, 0.17, 0.035, t.post.c, t.post.f, true); }
                    else { m.solid(mid, -0.12, low, w, 0.3, base - 0.04 - low, accent, TILED, true); m.solid(mid, -0.12, base - 0.04, w, 0.5, 0.04, [46, 44, 44], STONES, true); }
                }
                if k.kind == HATCH {
                    // (open over its counter, under a rolled shutter)
                    for x in [x0 + 0.03, x1 - 0.03] { m.solid(x, 0.0, base, 0.06, 0.09, hi - base, t.post.c, t.post.f, true); }
                    m.solid(mid, -0.05, hi - 0.24, w, 0.24, 0.24, t.post.c, t.post.f, true); shutter(&mut m, x0 + 0.05, x1 - 0.05, hi - 0.24, 0.1); continue;
                }
                let n = (w / t.gap).ceil().max(1.0) as usize; let g = w / n as f32;
                let mut across: Vec<f32> = match k.kind { FULL => vec![DOOR + t.rail.half + 0.004], GRID => vec![0.93, 1.8], TIMBER => vec![DOOR - 0.24], _ => vec![] };
                across.retain(|h| *h < hi - 0.2);
                for j in 0..=n { let x = (x0 + g * j as f32).clamp(x0 + t.post.half, x1 - t.post.half); let s = Bar { l: j > 0, r: j < n, ..t.post }; m.post(x, base.max(low), hi, &s); }
                for j in 0..n {
                    let (y0, y1) = ((x0 + g * j as f32).max(x0 + t.post.half) + t.post.half, (x0 + g * (j + 1) as f32).min(x1 - t.post.half) - t.post.half);
                    m.rail(base + t.foot.half, y0, y1, &Bar { l: false, ..t.foot }); m.rail(hi - t.rail.half, y0, y1, &Bar { r: false, ..head });
                    for h in &across { m.rail(*h, y0, y1, &t.rail); }
                }
                if base == 0.0 { m.solid(mid, 0.0, low, w, 0.09, 0.004 - low, t.foot.c, t.foot.f, true); }
                m.glass(x0, x1, base + fh, hi - 0.04);
                // on the glass: a frosted strip, the hours by the door, a slogan or a sale
                let edge = if ri == 0 { x1 } else { x0 }; let side = if ri == 0 { -1.0f32 } else { 1.0 };
                let on = if matches!(k.frame, 2 | 6) || k.kind == PORTAL { [226, 226, 222] } else { [250, 250, 248] };
                if own && w > 0.9 && ri == 1 { for (j, id) in [letters::HOURS, letters::SUNDAY].iter().enumerate() { let cap = 0.026; let wide = m.words.wide(*id, cap); m.vinyl(*id, edge + side * (0.14 + wide * 0.5), 1.5 - j as f32 * 0.055, cap, on); } let wide = m.words.wide(letters::CARDS, 0.017); m.vinyl(letters::CARDS, edge + side * (0.14 + wide * 0.5), 1.38, 0.017, on); }
                if w > 2.4 && k.kind != GRID && ui < letters::SHOPS && ui != BUREAU { let x = if ri == 0 { x0 + g * 0.5 } else { x1 - g * 0.5 }; let v = (ui * 7 + ri * 3 + i) % 5;
                    if v < 2 { let cap = (g * 0.62 / m.words.wide(letters::SHOPS * 3 + ui, 1.0)).min(0.11); m.vinyl(letters::SHOPS * 3 + ui, x, 1.62, cap, on); }
                    else if v == 2 { let r = [206, 34, 34]; let q = [m.at(x - g * 0.3, 0.005, 1.05), m.at(x + g * 0.3, 0.005, 1.05), m.at(x + g * 0.3, 0.005, 1.95), m.at(x - g * 0.3, 0.005, 1.95)]; m.f.near.quad(q, r, PAINT); m.f.far.quad(q, r, PAINT); let cap = g * 0.46 / m.words.wide(letters::SALE, 1.0); let back = m.o; m.o = [m.o[0] + o[0] * 0.002, m.o[1] + o[1] * 0.002]; m.vinyl(letters::SALE, x, 1.4, cap, [255, 246, 224]); m.vinyl(letters::HALF, x, 1.2, g * 0.46 / m.words.wide(letters::HALF, 1.0), [255, 246, 224]); m.o = back; }
                    else if v == 3 { let cap = g * 0.5 / m.words.wide(letters::NEW, 1.0); m.vinyl(letters::NEW, x, 1.45, cap.min(0.3), on); } }
            }
        }
    }
    // ---- over the way in
    if own && matches!(k.kind, FULL | BAND | GRID | TIMBER | PORTAL | FRAMELESS | HATCH) {
        let c = (s + e) * 0.5;
        if k.door == SLIDE {
            // the machine's box over the way in, its eye in the middle, a rail on the floor; the leaves run behind the panes beside it
            let w = (e - s) * 2.0 + 0.1; let w = w.min((c - s0).min(e0 - c) * 2.0);
            m.solid(c, -0.065, DOOR - 0.0, w, 0.2, 0.15, t.post.c, t.post.f, true); for (q, way) in [(0.0665f32, 1.0f32), (-0.1965, -1.0)] { let p = m.at(c, q, DOOR + 0.034); m.f.fixed.push((home::DOOR_EYE, faces(p, [o[0] * way, o[1] * way], [1.0; 3]))); }
            m.solid(c, 0.036, DOOR + 0.004, w - 0.02, 0.004, 0.001, BLACK, PAINT, false);
            if hi > DOOR + 0.3 { m.glass(s, e, DOOR + 0.15, hi - 0.05); }
        } else if k.kind != FRAMELESS { for x in [s + t.post.half, e - t.post.half] { m.post(x, 0.0, hi, &Bar { l: x > c, r: x < c, bead: false, ..t.post }); } m.rail(DOOR + t.rail.half + 0.004, s + t.post.half * 2.0, e - t.post.half * 2.0, &Bar { l: false, ..t.rail }); if hi > DOOR + 0.2 { m.glass(s, e, DOOR + 0.05, hi - 0.04); } }
        else { m.solid(c, 0.0, DOOR + 0.004, e - s, 0.03, 0.09, STEEL, ANODISED, true); m.glass(s, e, DOOR + 0.09, hi - 0.06); }
        if k.kind != FRAMELESS { m.rail(hi - t.rail.half, s, e, &Bar { r: false, ..head }); } else { m.solid(c, 0.0, hi - 0.06, e - s, 0.05, 0.06, STEEL, ANODISED, true); }
    }
    if own {
        // the threshold, and a mat inside
        m.solid((s + e) * 0.5, 0.02, low, e - s, 0.2, 0.004 - low, [168, 170, 172], METAL, true); if k.kind != OPENED && k.kind != HOARD { m.solid((s + e) * 0.5, -0.85, 0.0, (e - s).min(1.8), 1.1, 0.006, [46, 46, 48], CARPET, false); }
        let n = [o[0], o[1]]; let (base, up) = (m.o, u.z + 0.004); let at = |t: f32, out: f32| -> P { [base[0] + d[0] * t + o[0] * out, base[1] + d[1] * t + o[1] * out, up] };
        let back = [-d[0], -d[1]];
        match (k.kind, k.door) {
            (OPENED, _) => { shutter(&mut m, s0 + 0.04, e0 - 0.04, hi - 0.02, 0.12); }
            (HOARD, _) => { m.solid((s + e) * 0.5, 0.0, low, e - s - 0.008, 0.024, hi - low, [180, 144, 98], WOOD, true); m.solid(e - 0.12, 0.02, 0.98, 0.06, 0.05, 0.09, [90, 90, 92], METAL, false); let (q, r) = (at(s, 0.0), at(e, 0.0)); solids.push([q[0], q[1], r[0], r[1]]); }
            (_, SLIDE) => { let w = (e - s) * 0.5; for (dir, side) in [(d, 1.0f32), (back, -1.0)] { let c = at((s + e) * 0.5, -0.072); leaves.push(Leaf::slide(ui as i32, c, dir, n, w + 0.03, slider(w + 0.03, DOOR - 0.01, k, accent, -side))); } }
            (_, SINGLE) => { let i = if k.kind == FRAMELESS { 0.01 } else { t.post.half * 2.0 }; let w = e - s - 2.0 * i; leaves.push(Leaf::swing(ui as i32, at(s + i, 0.0), d, n, w, leaf(w, DOOR, k, accent, -1.0, words), false)); }
            _ if k.kind == HATCH => { let i = t.post.half * 2.0; let w = e - s - 2.0 * i; leaves.push(Leaf::swing(ui as i32, at(s + i, 0.0), d, n, w, leaf(w, DOOR, k, accent, -1.0, words), false)); }
            _ => { let i = if k.kind == FRAMELESS { 0.01 } else { t.post.half * 2.0 }; let w = (e - s - 2.0 * i) * 0.5; for (x, dir, side) in [(s + i, d, 1.0f32), (e - i, back, -1.0)] { leaves.push(Leaf::swing(ui as i32, at(x, 0.0), dir, n, w, leaf(w, DOOR, k, accent, -side, words), k.door == HELD)); } }
        }
        // (the springs in the floor under the hinges)
        if k.kind != OPENED && k.kind != HOARD && k.door != SLIDE { for x in [s + 0.14, e - 0.14] { m.solid(x, 0.0, 0.0, 0.24, 0.09, 0.006, STEEL, ANODISED, false); } }
    }
    // inside, the wall over the glass, behind the back of every head (the deepest is SLAT's, 0.09), and its underside
    const IN: f32 = -0.095; let o = hi - 0.01;
    for q in [[m.at(l, IN, o), m.at(0.0, IN, o), m.at(0.0, IN, super::ROOM), m.at(l, IN, super::ROOM)], [m.at(l, -0.05, o), m.at(0.0, -0.05, o), m.at(0.0, IN, o), m.at(l, IN, o)]] { m.f.near.quad(q, u.wall, PAINT); m.f.far.quad(q, u.wall, PAINT); }
    // ---- the head: from the glass's top to the mall's band
    let (dark, light) = (accent.map(|v| (v as f32 * 0.72) as u8), 0.299 * accent[0] as f32 + 0.587 * accent[1] as f32 + 0.114 * accent[2] as f32);
    let tall = over - hi; let mid = l * 0.5; let w = l - 2.0 * p;
    let proud = match (k.kind, k.head) { (PORTAL, _) => 0.2, (_, PLASTER) => 0.1, _ => 0.15 };
    match k.head {
        PLASTER => m.solid(mid, proud * 0.5 - 0.06, hi, w, proud + 0.0, tall, [236, 234, 228], PAINT, true),
        PANEL => { m.solid(mid, proud * 0.5 - 0.075, hi, w, proud, tall, dark, SATIN, true); let n = (w / 1.35).round().max(1.0) as usize; let g = w / n as f32; for j in 0..n { m.solid(p + g * (j as f32 + 0.5), proud - 0.07, hi + 0.004, g - 0.01, 0.03, tall - 0.012, accent, SATIN, true); } }
        SLAT => { m.solid(mid, proud * 0.5 - 0.09, hi, w, proud, tall, [44, 34, 28], PAINT, true); let n = (tall / 0.075) as usize; for j in 0..n { m.solid(mid, proud - 0.06, hi + 0.01 + j as f32 * 0.075, w, 0.03, 0.05, [166, 118, 76], WOOD, true); } }
        BRICK => m.solid(mid, proud * 0.5 - 0.06, hi, w, proud, tall, if light > 110.0 { [214, 206, 192] } else { [142, 74, 56] }, TILED, true),
        PLANK => { m.solid(mid, proud * 0.5 - 0.06, hi, w, proud, tall, t.post.c, WOOD, true); for h in [hi + 0.02, over - 0.06] { m.solid(mid, proud - 0.05, h, w + 0.02, 0.05, 0.035, t.post.c, WOOD, true); } }
        _ => m.solid(mid, proud * 0.5 - 0.06, hi, w, proud, tall, if light > 110.0 { [226, 220, 210] } else { [38, 36, 38] }, MARBLED, true),
    }
    if k.kind == PORTAL { let c = if light > 110.0 { [226, 220, 210] } else { [38, 36, 38] }; for x in [p + 0.13, l - p - 0.13] { if (x - s).abs() > 0.3 && (x - e).abs() > 0.3 { m.solid(x, 0.04, low, 0.26, 0.2, hi - low, c, MARBLED, true); } } m.solid(mid, 0.142, hi - 0.012, w - 0.52, 0.01, 0.012, [255, 226, 180], LAMP, true); }
    // ---- the sign
    if l > 2.0 && k.sign != UNSIGNED {
        let (nw, mk) = (words.wide(ui, 1.0), 1.25f32); let gap = 0.42; let total = mk + gap + nw;
        let band = if k.head == PLASTER && k.kind == FULL { 0.52 } else { (over - LOW) * 0.62 }; let band = if hi == TALL { band } else { (over - hi) * 0.66 };
        let cap = (band * 0.56).min(w * 0.8 / total).min(0.42);
        let centre = if hi == TALL { (DOOR + 0.08 + TALL) * 0.5 } else { (hi + over) * 0.5 };
        let onto = k.head == PLASTER && hi == TALL; let z0 = if onto { 0.09 } else { proud - 0.045 }; let x = l * 0.5 - total * cap * 0.5; let y = centre - cap * 0.5;
        let f = Face { o: m.at(0.0, z0, 0.0), d: m.d, up: [0., 0., 1.], out: m.n }; let (nx, my) = (x + (mk + gap) * cap, y - 0.125 * cap);
        let bright = 0.299 * ink[0] as f32 + 0.587 * ink[1] as f32 + 0.114 * ink[2] as f32;
        let ground = match k.head { PLASTER if onto => if bright > 140.0 { 0.15 } else { 0.94 }, PLASTER => 0.9, PANEL => light / 255.0, SLAT | PLANK => 0.3, BRICK | STONE => if light > 110.0 { 0.85 } else { 0.2 }, _ => 0.5 };
        // (the shop's own colour where its lettering would not show on what it stands on)
        let c = if (bright / 255.0 - ground).abs() > 0.28 { ink } else if (light / 255.0 - ground).abs() > 0.28 { accent } else if ground > 0.5 { [30, 30, 32] } else { [250, 246, 236] };
        let second = if (0.299 * u.second[0] as f32 + 0.587 * u.second[1] as f32 + 0.114 * u.second[2] as f32 - ground * 255.0).abs() > 50.0 { u.second } else { c };
        let all = |m: &mut Make, z: f32, deep: f32, c: [u8; 3], c2: [u8; 3], fin: u8, side: Option<([u8; 3], u8)>| { for (id, x, y, h, c) in [(ui, nx, y, cap, c), (letters::SHOPS + ui, x, my, cap * 1.25, c), (letters::SHOPS * 2 + ui, x + off(words, letters::SHOPS + ui, letters::SHOPS * 2 + ui) * cap * 1.25, my, cap * 1.25, c2)] { let z = if id >= letters::SHOPS * 2 { z + 0.002 } else { z }; words.put(&mut m.f.near, id, &f, x, y, h, z, deep, c, fin, side); words.put(&mut m.f.far, id, &f, x, y, h, z, deep, c, fin, None); } };
        let plate = |m: &mut Make, pad: f32, z: f32, deep: f32, c: [u8; 3], fin: u8, edge: [u8; 3], round: f32| rounded(&mut m.f, &f, [x - pad, y - pad * 0.8, x + total * cap + pad, y + cap + pad * 0.8], round, z, deep, c, fin, edge);
        // (loose letters over the fanlight stand on a panel of their own, hung on the glass's rails: against bare glass they cannot be read)
        if onto && matches!(k.sign, LIT | HALO | NEON | FLAT) {
            let c = if bright > 140.0 { [38, 40, 44] } else { [240, 239, 235] }; let (pw, ph) = ((total * cap + 0.5).min(w), cap * 2.1);
            m.solid(l * 0.5, 0.062, centre - ph * 0.5, pw, 0.05, ph, c, SATIN, true); for h in [centre - ph * 0.5 - 0.012, centre + ph * 0.5] { m.solid(l * 0.5, 0.062, h, pw + 0.024, 0.064, 0.012, t.post.c, t.post.f, false); }
        }
        match k.sign {
            LIT => all(&mut m, 0.012, 0.055, c, second, GLOWS, Some((c.map(|v| (v as f32 * 0.45) as u8), SATIN))),
            HALO => { let (c, second) = (c.map(|v| (v as f32 * 0.7) as u8), second.map(|v| (v as f32 * 0.7) as u8)); all(&mut m, 0.03, 0.03, c, second, ANODISED, Some((c, ANODISED))); { halo(&mut m.f.glow, words, ui, &f, nx, y, cap); halo(&mut m.f.glow, words, letters::SHOPS + ui, &f, x, my, cap * 1.25); } }
            BOX => { plate(&mut m, cap * 0.55, 0.0, 0.11, accent, GLOWS, [40, 40, 42], 0.03); let c = if (bright - light).abs() > 60.0 { ink } else if light > 128.0 { [26, 26, 28] } else { [252, 248, 240] }; all(&mut m, 0.1115, 0.0, c, u.second, if bright > light { GLOWS } else { PAINT }, None); }
            OVAL => { plate(&mut m, cap * 0.85, 0.0, 0.07, accent, SATIN, u.second, 9.0); let c = if (bright - light).abs() > 60.0 { ink } else { [30, 30, 32] }; all(&mut m, 0.072, 0.006, c, u.second, PAINT, None); }
            FLAT => all(&mut m, 0.0, 0.016, c, second, SATIN, Some((c, SATIN))),
            _ => { all(&mut m, 0.03, 0.014, c, second, NEONS, Some((c, NEONS))); { halo(&mut m.f.glow, words, ui, &f, nx, y, cap); halo(&mut m.f.glow, words, letters::SHOPS + ui, &f, x, my, cap * 1.25); } }
        }
    }
    *into = m.f;
}
/// how far a mark's second colour starts from its first
fn off(w: &Letters, a: usize, b: usize) -> f32 { match (w.word(a), w.word(b)) { (Some(a), Some(b)) => b.lo[0] - a.lo[0], _ => 0.0 } }
/// a roller shutter's guides and its last slats, hanging `drop` from `h`
fn shutter(m: &mut Make, a: f32, b: f32, h: f32, drop: f32) {
    let grey = [176, 178, 180]; for x in [a, b] { m.solid(x, -0.07, 0.0, 0.05, 0.06, h, grey, METAL, true); }
    let n = (drop / 0.04).ceil() as usize; for j in 0..n { m.solid((a + b) * 0.5, -0.07, h - 0.04 * (j as f32 + 1.0) + 0.002, b - a, if j == n - 1 { 0.035 } else { 0.018 }, 0.037, grey, METAL, j == n - 1); }
}
/// a plate with round corners, standing off a face
#[allow(clippy::too_many_arguments)]
fn rounded(f: &mut Front, on: &Face, r: [f32; 4], rad: f32, z: f32, deep: f32, c: [u8; 3], fin: u8, edge: [u8; 3]) {
    let (w, h) = (r[2] - r[0], r[3] - r[1]); let rad = rad.min(h * 0.5).min(w * 0.5); let n = if rad > 0.1 { 10 } else { 4 }; let mut p = Vec::new();
    for (cx, cy, a) in [(r[2] - rad, r[1] + rad, -90.0f32), (r[2] - rad, r[3] - rad, 0.0), (r[0] + rad, r[3] - rad, 90.0), (r[0] + rad, r[1] + rad, 180.0)] { for i in 0..=n { let t = (a + 90.0 * i as f32 / n as f32).to_radians(); p.push([cx + rad * t.cos(), cy + rad * t.sin()]); } }
    for m in [&mut f.near, &mut f.far] {
        let o = m.vert(on.at((r[0] + r[2]) * 0.5, (r[1] + r[3]) * 0.5, z + deep), on.out, c, fin); let v: Vec<u32> = p.iter().map(|q| m.vert(on.at(q[0], q[1], z + deep), on.out, c, fin)).collect();
        for i in 0..v.len() { let j = (i + 1) % v.len(); m.idx.extend([o, v[i], v[j]]); let (a, b) = (p[i], p[j]); if (a[0] - b[0]).hypot(a[1] - b[1]) > 1e-4 { m.quad([on.at(a[0], a[1], z), on.at(b[0], b[1], z), on.at(b[0], b[1], z + deep), on.at(a[0], a[1], z + deep)], edge, SATIN); } }
    }
}
/// the light a letter throws on the wall behind it: out from its rim, gone in most of a hand
fn halo(m: &mut Mesh, w: &Letters, i: usize, f: &Face, x: f32, y: f32, h: f32) {
    let Some(q) = w.word(i) else { return }; let r = 0.11f32; let at = |p: [f32; 2]| [x + (p[0] - q.lo[0]) * h, y + p[1] * h];
    let mut n: Vec<[f32; 2]> = vec![[0.0; 2]; q.pts.len()];
    for e in &q.rim { let (a, b) = (at(q.pts[e[0] as usize]), at(q.pts[e[1] as usize])); let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6); let k = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; for v in e { n[*v as usize][0] += k[0]; n[*v as usize][1] += k[1]; } }
    for e in &q.rim { let p = e.map(|v| at(q.pts[v as usize])); let g = e.map(|v| { let k = n[v as usize]; let l = k[0].hypot(k[1]).max(0.3); [k[0] / l * r, k[1] / l * r] });
        let v = [m.vert(f.at(p[0][0], p[0][1], 0.004), f.out, [255; 3], 0), m.vert(f.at(p[1][0], p[1][1], 0.004), f.out, [255; 3], 0), m.vert(f.at(p[1][0] + g[1][0], p[1][1] + g[1][1], 0.004), f.out, [0; 3], 0), m.vert(f.at(p[0][0] + g[0][0], p[0][1] + g[0][1], 0.004), f.out, [0; 3], 0)];
        m.idx.extend([v[0], v[2], v[1], v[0], v[3], v[2]]); }
}
