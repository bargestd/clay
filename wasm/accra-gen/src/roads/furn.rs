//! The street furniture's records and the cables between the utility poles (src/gen/roads.ts buildRoadDetail; Rust since 20
//! Dec 2026, bit for bit): each piece on its ground, street lights and bus stop poles turned to their road, as the editor
//! changed them, the speed ramps laid with their signs, and the wires from each pole's insulators.
use super::drops::Drops;
use super::line::{hash32, hash_at, rand01, square, u32_of};
use super::mesh::{Batch, Decal};
use super::poly::{hi, lo, Areas};
use super::ramps::{self, is_ramp, At, Looks};
use super::surf::ROAD_Y;
use super::detail::SIDEWALK_UP;
use crate::walls::hyp;
use accra_ground::drape::On;
use std::f64::consts::PI;

// roads.py F: the types named here (0 to 2: street lights)
const DOUBLE: f64 = 1.0;
const SOLAR: f64 = 2.0;
const POLE: u8 = 3;
const POLE_LAMP: u8 = 4;
const BUS_STOP: u8 = 10;
const RAMP_SIGN: f32 = 32.0;
const LAMP_SIGN: f32 = 44.0;
const SIDEWALK_Y: f64 = ROAD_Y + SIDEWALK_UP;
const ASPHALT: u8 = 0;

/// the cells the cables are sorted by for their ribbons (RoadDetail.cableCells): so many a side of the chunk, this wide (m)
const CELL: f64 = 125.0;
const CELLS: usize = 4;

/// a wire of a pole: across its arm, over its foot, how far it sags a metre of span; highest first, then left to right
pub type Wire = [f64; 3];

#[derive(Default)]
pub struct Furn {
    /// the wires of the city's three pole looks (src/data/powerLines.ts cityWiresAt)
    pub wires: [Vec<Wire>; 3],
    /// six a piece: type, x, y, ground, heading (clockwise from north), variant
    pub props: Vec<f32>,
    pub cables: Vec<f32>,
    /// eight a cell that holds any: its first segment, how many, its box (three.js axes)
    pub cells: Vec<f32>,
}

/// where a chunk's furniture is laid: its centre, the pack's quantum, its seed, its dropped kerbs, its carriageways (each
/// area's number its layer)
pub struct Site<'a> { pub o: [f64; 2], pub q: f64, pub seed: u32, pub drop: Option<&'a Drops>, pub ways: &'a Areas, pub looks: &'a Looks }

/// the staged numbers, one after another
struct Read<'a> { a: &'a [f64], k: usize }
impl<'a> Read<'a> {
    fn n(&mut self) -> f64 { self.k += 1; self.a[self.k - 1] }
    fn take(&mut self, n: usize) -> &'a [f64] { self.k += n; &self.a[self.k - n..self.k] }
}

/// a street light that does not work (src/render/streetLights.ts LAMP_DEAD in the variant)
const LAMP_DEAD: u32 = 16;
/// the share of a road's street lights that work where nothing says otherwise (Kobina, 27 Dec 2026: three in four)
const WORKING: f64 = 0.75;

/// a carriageway's centre line: the way's seed, whether it is one-way, the share of its street lights that work, its points
struct Way<'a> { seed: f64, one: bool, works: f64, p: &'a [f64] }
/// the nearest of them within 25 m of a point: how far (squared), where on it, its way there, its number
struct Nearest { d2: f64, q: [f64; 2], t: [f64; 2], way: usize }
fn nearest(ways: &[Way], x: f64, y: f64) -> Option<Nearest> {
    let (mut best, mut out) = (625.0, None);
    for (way, w) in ways.iter().enumerate() {
        for i in 1..w.p.len() / 2 {
            let (x0, y0) = (w.p[2 * i - 2], w.p[2 * i - 1]);
            let (dx, dy) = (w.p[2 * i] - x0, w.p[2 * i + 1] - y0);
            let l2 = dx * dx + dy * dy;
            if l2 < 1e-6 { continue; }
            let u = hi(0.0, lo(1.0, ((x - x0) * dx + (y - y0) * dy) / l2));
            let (px, py) = (x0 + dx * u, y0 + dy * u);
            let d2 = (px - x) * (px - x) + (py - y) * (py - y);
            if d2 < best { let l = l2.sqrt(); best = d2; out = Some(Nearest { d2, q: [px, py], t: [dx / l, dy / l], way }); }
        }
    }
    out
}

/// A street light's facing and look (Kobina, 21 Oct 2026: "most of the street lights I've checked are also facing the wrong
/// side (pointing in alignment to the road instead of across)"). The pipeline faces a lamp OSM maps (variant 1) north
/// whatever its road, and a double on a median along its road; here the first is turned to its road (its arm over the nearest
/// carriageway's centre line) and the second across it (an arm over each carriageway). A lamp of the stage's own already
/// faces its road. Its look follows its road's seed, so a road's lamps match: the bracket (curved, more often on a double;
/// angled, more often on a single) and the colour (LED white on an angled or solar one, else sodium orange):
/// src/render/streetLights.ts LAMP_ANGLED, LAMP_WHITE in the variant
fn lamp(ways: &[Way], p: &mut [f32]) {
    let (kind, x, y, v) = (p[0] as f64, p[1] as f64, p[2] as f64, p[5] as u32);
    let near = nearest(ways, x, y);
    if let Some(n) = &near {
        let h = p[4] as f64;
        let (fx, fy) = (h.sin(), h.cos());
        let d = n.d2.sqrt();
        let [tx, ty] = n.t;
        let (to_x, to_y) = if d > 0.3 { ((n.q[0] - x) / d, (n.q[1] - y) / d) } else { (-ty, tx) };
        if if kind == DOUBLE { (fx * tx + fy * ty).abs() > 0.7 } else { v & 1 == 1 } { p[4] = to_x.atan2(to_y) as f32; }
    }
    let seed = match &near { Some(n) => u32_of(ways[n.way].seed), None => square(x, y, 150.0) };
    let r = rand01(seed, 71);
    let angled = if kind == DOUBLE { r < 0.35 } else { r < 0.6 };
    // (which of its road's do not work: by the place as packed, so the same ones every time, and more of them as the share falls)
    let works = near.as_ref().map_or(WORKING, |n| ways[n.way].works);
    let dead = rand01(hash_at(x, y, 10.0), 72) >= works;
    p[5] = (v & 1 | (angled as u32) << 1 | ((angled || kind == SOLAR) as u32) << 2 | if dead { LAMP_DEAD } else { 0 }) as f32;
}

/// A bus stop pole's facing (Kobina, 22 Oct 2026: the signs "pointing in the wrong directions like the old street lights"):
/// the pipeline turns its sign to face the road, so drivers see it edge on; here it faces the traffic that comes along its
/// side of the nearest carriageway (on the right of it: vehicles keep right), or the one way a one-way road's traffic comes
fn bus_stop(ways: &[Way], p: &mut [f32]) {
    let (x, y) = (p[1] as f64, p[2] as f64);
    let Some(n) = nearest(ways, x, y) else { return };
    let [tx, ty] = n.t;
    // (the pole left of the way's line: the traffic on that side comes against it, from ahead, so it faces ahead)
    let left = tx * (y - n.q[1]) - ty * (x - n.q[0]) > 0.0;
    let f = if left && !ways[n.way].one { 1.0 } else { -1.0 };
    p[4] = (tx * f).atan2(ty * f) as f32;
}

/// A piece as the editor changed it (src/data/worldEdits.ts FurnEdit; NaN: as it was): moved (on the ground there, as high
/// over it as it stood), turned, and a street light's bracket, arms, lamps and panel (as src/render/streetLights.ts reads
/// them: the type for one arm, two or the solar one, LAMP_ANGLED 2, LAMP_WHITE 4, LAMP_SOLAR 8 in the variant).
/// `e`: east, north, heading, angled, how many heads, white, solar, (its sign), whether it works
fn edited(on: &On, p: &mut [f32], e: &[f64], side: bool) {
    let kind = p[0] as f64;
    if !e[0].is_nan() {
        p[1] = e[0] as f32;
        p[2] = e[1] as f32;
        p[3] = (on.h(e[0], e[1]) + if side { SIDEWALK_Y } else { 0.0 }) as f32;
    }
    if !e[2].is_nan() { p[4] = e[2] as f32; }
    if kind <= SOLAR && e[3..7].iter().any(|v| !v.is_nan()) {
        let v = p[5] as u32;
        let set = |v: f64, own: bool| if v.is_nan() { own } else { v != 0.0 };
        let angled = set(e[3], v & 2 != 0);
        let heads = if e[4].is_nan() { if kind == DOUBLE { 2.0 } else { 1.0 } } else { e[4] };
        let solar = set(e[6], kind == SOLAR);
        let white = set(e[5], if e[3].is_nan() { v & 4 != 0 } else { angled || solar });
        p[0] = if heads == 2.0 { DOUBLE } else if solar { SOLAR } else { 0.0 } as f32;
        p[5] = (v & 1 | (angled as u32) << 1 | (white as u32) << 2 | (solar as u32) << 3 | v & LAMP_DEAD) as f32;
    }
    if kind <= SOLAR && !e[8].is_nan() { p[5] = (p[5] as u32 & !LAMP_DEAD | if e[8] == 0.0 { LAMP_DEAD } else { 0 }) as f32; }
}

/// a wire's end: where it rests, its sag, its place across the span
type End = [f32; 5];

impl Furn {
    /// Staged: the carriageways' centre lines (how many; each how many numbers, the way's seed, 1 one-way, its working share, its points); the
    /// furniture (how many; each its number in the pack, type, east and north as packed, heading 0..255, variant, 1 where
    /// the editor changed it, and then `edited`'s seven, the sign on a street light (src/render/ads/stands.ts, or NaN) and whether it works);
    /// the speed ramps of the chunk and its neighbours (how many, x and y each); the utility poles the editor took out (how
    /// many, as packed); the cables (how many, both ends as packed). The ramps into `m` and their paint into `dec`
    pub fn lay(&mut self, on: &On, s: &Site, a: &[f64], m: &mut Batch, dec: &mut Decal) {
        let mut r = Read { a, k: 0 };
        let ways: Vec<Way> = (0..r.n() as usize).map(|_| { let n = r.n() as usize; Way { seed: r.n(), one: r.n() != 0.0, works: r.n(), p: r.take(n) } }).collect();
        let props = &mut self.props;
        props.clear();
        // the utility poles by their place as packed: their record
        let mut poles: Vec<((i32, i32), usize)> = Vec::new();
        let (mut laid, mut signs) = (Vec::new(), Vec::new());
        for _ in 0..r.n() as usize {
            let f = r.take(7);
            let e = if f[6] != 0.0 { r.take(9) } else { &[f64::NAN; 9] };
            let (k, kind, v) = (f[0] as u32, f[1] as u8, f[5] as u32);
            let (x, y) = (s.o[0] + f[2] * s.q, s.o[1] + f[3] * s.q);
            let ramp = is_ramp(kind);
            // (a speed ramp keeps its road's width (dm) in the whole variant; for the rest bit 7 is on a raised sidewalk)
            let side = !ramp && v & 128 != 0;
            let up = if side { SIDEWALK_Y - s.drop.map_or(0.0, |d| d.pave(x, y) * (SIDEWALK_Y - ROAD_Y - 0.01)) } else { 0.0 };
            let i = props.len();
            props.extend_from_slice(&[kind as f32, x as f32, y as f32, (on.h(x, y) + up) as f32, ((f[4] / 256.0) * PI * 2.0) as f32, if ramp { v } else { v & 127 } as f32]);
            let p = &mut props[i..];
            if kind == POLE || kind == POLE_LAMP { poles.push(((f[2] as i32, f[3] as i32), i)); }
            if kind <= 2 { lamp(&ways, p); } else if kind == BUS_STOP { bus_stop(&ways, p); }
            if f[6] != 0.0 {
                edited(on, p, e, side);
                if !e[7].is_nan() && p[0] as f64 <= SOLAR { signs.push((i, e[7])); }
            }
            if !ramp { continue; }
            laid.push(i);
            let (x, y) = (p[1] as f64, p[2] as f64);
            let (at, look, width) = (At::turned(x, y, p[4] as f64), s.looks.find(x, y), hi(3.0, v as f64 / 10.0));
            if kind == ramps::TABLE {
                let t = ramps::shape(&look, hi(1.0, width / 2.0 - 0.05));
                ramps::table(&|x, y| on.h(x, y) + ROAD_Y, at, -t.across, t.across, &t, k.wrapping_add(s.seed), false, m);
            } else {
                // (a hump is made of its road's stuff)
                let layer = s.ways.a.iter().find(|w| w.holds(x, y)).map_or(ASPHALT, |w| w.id as u8);
                ramps::hump(on, at, width, &look, k, s.seed, layer, m, dec);
            }
        }
        // every speed ramp comes with its signs (Kobina, 5 Dec 2026: "all speed ramps should come with signage"): a
        // red-bordered triangle with the ramp drawn in it over a SPEED RAMP plate (src/render/signs/faces.ts 'ramp'), one for
        // each way the traffic comes
        let n = r.n() as usize;
        let near: Vec<f64> = r.take(2 * n).chunks_exact(2).filter(|q| laid.iter().any(|&i| (props[i + 1] as f64 - q[0]).abs() < 60.0 && (props[i + 2] as f64 - q[1]).abs() < 60.0)).flatten().copied().collect();
        for i in laid {
            let [kind, x, y, _, h, w] = [0, 1, 2, 3, 4, 5].map(|k| props[i + k] as f64);
            ramps::signs(At::turned(x, y, h), hi(1.5, w / 20.0), &near, |x, y, h| {
                props.extend_from_slice(&[RAMP_SIGN, x as f32, y as f32, on.h(x, y) as f32, h as f32, (kind == ramps::HUMP as f64) as u8 as f32]);
            });
        }
        // a street light's sign (Kobina, 16 Dec 2026): at its pole, the way its arm reaches
        for (i, v) in signs { let q = [LAMP_SIGN, props[i + 1], props[i + 2], props[i + 3], props[i + 4], v as f32]; props.extend_from_slice(&q); }

        // Overhead cables between utility poles, with catenary sag, as line segments: since 7 Nov 2026 from each pole's
        // insulators as the city's pole there has them (the mains one above another down a timber pole, or three on an arm;
        // src/render/powerLines.ts draws the poles), across the pole's arm as it stands, each wire to the one in the same
        // place on the next pole. (a run of the city's poles taken out or redrawn in the editor has its poles hidden: a span
        // with a hidden pole at either end goes with them; the span and the pole are packed alike, so they meet exactly)
        let n = r.n() as usize;
        let gone: Vec<(i32, i32)> = r.take(2 * n).chunks_exact(2).map(|q| (q[0] as i32, q[1] as i32)).collect();
        accra_ground::small::sort(&mut poles, |a, b| a.0 < b.0);
        // (of two at one place, the later)
        let pole = |k: (i32, i32)| poles[..poles.partition_point(|p| p.0 <= k)].last().filter(|p| p.0 == k).map(|p| p.1);
        let mut cells: [Vec<f32>; CELLS * CELLS] = Default::default();
        for _ in 0..r.n() as usize {
            let q = r.take(4);
            let keys = [(q[0] as i32, q[1] as i32), (q[2] as i32, q[3] as i32)];
            if !gone.is_empty() && keys.iter().any(|k| gone.contains(k)) { continue; }
            let (x0, y0, x1, y1) = (s.o[0] + q[0] * s.q, s.o[1] + q[1] * s.q, s.o[0] + q[2] * s.q, s.o[1] + q[3] * s.q);
            let len = hyp(x1 - x0, y1 - y0);
            if !(2.0..=80.0).contains(&len) { continue; }
            let n = [-(y1 - y0) / len, (x1 - x0) / len];
            let cell = |v: f64| lo(CELLS as f64 - 1.0, hi(0.0, (v / CELL + CELLS as f64 / 2.0).floor())) as usize;
            let out = &mut cells[cell((y0 + y1) / 2.0 - s.o[1]) * CELLS + cell((x0 + x1) / 2.0 - s.o[0])];
            let a = self.end(on, pole(keys[0]), x0, y0, n);
            let b = self.end(on, pole(keys[1]), x1, y1, n);
            for (a, b) in a.iter().zip(&b) {
                let ([ax, ay, az, sa, _], [bx, by, bz, sb, _]) = (a.map(|v| v as f64), b.map(|v| v as f64));
                let sag = ((sa + sb) / 2.0) * len;
                let mut p = [0f32; 3];
                for g in 0..=8 {
                    let f = g as f64 / 8.0;
                    let q = [(ax + (bx - ax) * f) as f32, (az + (bz - az) * f - sag * 4.0 * f * (1.0 - f)) as f32, -(ay + (by - ay) * f) as f32];
                    if g > 0 { out.extend_from_slice(&p); out.extend_from_slice(&q); }
                    p = q;
                }
            }
        }
        self.cables.clear();
        self.cells.clear();
        for c in cells.iter().filter(|c| !c.is_empty()) {
            let mut b = [f32::INFINITY, f32::INFINITY, f32::INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY, f32::NEG_INFINITY];
            for q in c.chunks_exact(3) { for k in 0..3 { if q[k] < b[k] { b[k] = q[k]; } if q[k] > b[k + 3] { b[k + 3] = q[k]; } } }
            self.cells.extend_from_slice(&[(self.cables.len() / 6) as f32, (c.len() / 6) as f32]);
            self.cells.extend_from_slice(&b);
            self.cables.extend_from_slice(c);
        }
    }

    /// A span's end's wires, from its pole's insulators across the pole's arm as it stands (its heading: the arm along the
    /// model's x, turned by -heading as src/render/powerLines.ts turns it), its foot the pole's; a pole not among this
    /// chunk's furniture, across the span (`n`) from the ground there. In order: highest first, then from the span's left,
    /// so a pole turned round still meets each wire on its own insulator
    fn end(&self, on: &On, pole: Option<usize>, x: f64, y: f64, n: [f64; 2]) -> Vec<End> {
        let hd = pole.map_or(f64::NAN, |i| self.props[i + 4] as f64);
        let [ex, ey] = if hd.is_nan() { n } else { [hd.cos(), -hd.sin()] };
        let foot = pole.map_or_else(|| on.h(x, y), |i| self.props[i + 3] as f64);
        let side = ex * n[0] + ey * n[1];
        let mut out: Vec<End> = self.wires[look(x, y)].iter().take(8).map(|w| [x + ex * w[0], y + ey * w[0], foot + w[1], w[2], w[0] * side].map(|v| v as f32)).collect();
        for i in 1..out.len() {
            for j in (1..=i).rev() {
                let (p, q) = (out[j - 1], out[j]);
                let d = p[2] as f64 - q[2] as f64;
                if d > 0.05 || (d.abs() <= 0.05 && p[4] >= q[4]) { break; }
                out.swap(j - 1, j);
            }
        }
        out
    }
}
/// which of the city's pole looks stands at a place (src/data/powerLines.ts cityLookNo: by 400 m square, mostly the first)
fn look(x: f64, y: f64) -> usize {
    let c = |v: f64| u32_of((v / 400.0).floor() + 4096.0);
    match hash32(c(x).wrapping_mul(8191) ^ c(y) ^ 0x51ed27) % 100 { 0..=4 => 2, 5..=9 => 1, _ => 0 }
}
