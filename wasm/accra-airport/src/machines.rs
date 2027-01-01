//! What an airport works with, each made once from pictures and sheets of the real kinds: the X-ray for hand baggage (a tunnel 0.62 by 0.42 m, its belt at 0.7 m), its roller tables, trays and the desk its
//! pictures are read at; the arch one walks through (0.72 m between its panels, 2.25 m tall); the machine one checks in at; the gate that reads a passport. Front along +y.
//! Flat sides, two triangles each and none where nobody sees (Kobina, 1 Jan 2027): rollers, a curtain's strips and lamps in a row are drawn by the finish (hallShader.ts 52 to 54), the screens are boards.
use crate::hall::*;
use accra_rooms::{finish::*, shape::*, Mesh, P};

/// rollers across a table; strips hung side by side; lamps in a row, a dark gap between
pub const ROLLS: u8 = 52; pub const STRIPS: u8 = 53; pub const DOTS: u8 = 54; /** keys, 19 mm apart */ pub const KEYS: u8 = 55;
const HULL: C = [205, 209, 212]; const BLUE: C = [22, 62, 132]; const DUSK: C = [44, 47, 53]; const ALU: C = [186, 190, 194]; const RIM: C = [15, 15, 17]; const GREEN: C = [60, 226, 104]; const ICE: C = [70, 190, 255];
/// the sides of a box one sees: left and right of it, its back, its front, its foot, its top
const L: u8 = 1; const R: u8 = 2; const B: u8 = 4; const F: u8 = 8; const D: u8 = 16; const U: u8 = 32; const ROUND: u8 = L | R | B | F; const OPEN: u8 = ROUND | U; const ALL: u8 = OPEN | D; const FACE: u8 = L | R | F | U | D;
/// a box from its two rectangles, below and above, each `[x0, x1, y0, y1, z]`: only the sides asked for
fn hexa(m: &mut Mesh, s: Spot, a: [f32; 5], b: [f32; 5], sides: u8, c: C, f: u8) {
    let p = |q: [f32; 5], i: usize, j: usize| s.at(q[i], q[2 + j], q[4]); for (k, q) in [(L, [p(a, 0, 1), p(a, 0, 0), p(b, 0, 0), p(b, 0, 1)]), (R, [p(a, 1, 0), p(a, 1, 1), p(b, 1, 1), p(b, 1, 0)]), (B, [p(a, 0, 0), p(a, 1, 0), p(b, 1, 0), p(b, 0, 0)]), (F, [p(a, 1, 1), p(a, 0, 1), p(b, 0, 1), p(b, 1, 1)]), (D, [p(a, 0, 1), p(a, 1, 1), p(a, 1, 0), p(a, 0, 0)]), (U, [p(b, 0, 0), p(b, 1, 0), p(b, 1, 1), p(b, 0, 1)])] { if sides & k != 0 { m.quad(q, c, f); } }
}
/// the same, upright: x and y from and to, z from and to
fn bx(m: &mut Mesh, s: Spot, x: [f32; 2], y: [f32; 2], z: [f32; 2], sides: u8, c: C, f: u8) { hexa(m, s, [x[0], x[1], y[0], y[1], z[0]], [x[0], x[1], y[0], y[1], z[1]], sides, c, f); }
/// a plate whose front leans back by `t`: `c` the middle of its front
#[allow(clippy::too_many_arguments)]
fn plate(m: &mut Mesh, s: Spot, c: P, w: f32, h: f32, deep: f32, t: f32, sides: u8, col: C, f: u8) {
    let (sn, cs) = t.sin_cos(); let p = |x: f32, u: f32, b: f32| s.at(c[0] + x * w / 2.0, c[1] - u * h / 2.0 * sn - b * cs, c[2] + u * h / 2.0 * cs - b * sn); let d = deep;
    for (k, q) in [(F, [p(1.0, -1.0, 0.0), p(-1.0, -1.0, 0.0), p(-1.0, 1.0, 0.0), p(1.0, 1.0, 0.0)]), (B, [p(-1.0, -1.0, d), p(1.0, -1.0, d), p(1.0, 1.0, d), p(-1.0, 1.0, d)]), (R, [p(1.0, -1.0, d), p(1.0, -1.0, 0.0), p(1.0, 1.0, 0.0), p(1.0, 1.0, d)]), (L, [p(-1.0, -1.0, 0.0), p(-1.0, -1.0, d), p(-1.0, 1.0, d), p(-1.0, 1.0, 0.0)]), (U, [p(1.0, 1.0, 0.0), p(-1.0, 1.0, 0.0), p(-1.0, 1.0, d), p(1.0, 1.0, d)]), (D, [p(-1.0, -1.0, 0.0), p(1.0, -1.0, 0.0), p(1.0, -1.0, d), p(-1.0, -1.0, d)])] { if sides & k != 0 { m.quad(q, col, f); } }
}
/// where a passport machine's screen is: how high its middle, how far out, how far it leans, how wide and tall
pub const TOUCH: [f32; 5] = [1.2886, 0.0155, 0.42, 0.42, 0.336];

pub fn parts(b: &mut Build) { for (n, m) in all() { b.part(n, m); } }
fn all() -> [(&'static str, Mesh); 7] { [("scanner", scanner()), ("rollers", rollers()), ("tray", tray()), ("console", console()), ("arch", arch()), ("machine", kiosk()), ("egate", egate())] }

/// the X-ray: a blue cabinet, a pale hood at each end with its lead curtain, the belt run out past both
fn scanner() -> Mesh {
    let mut g = Mesh::default(); let m = &mut g; let (mid, hood, end) = (0.50f32, 0.92f32, 1.34f32); let (w, z0, z1) = (0.325f32, 0.67f32, 1.13f32);
    bx(m, HERE, [-0.445, 0.445], [-mid, mid], [0.14, 1.42], ALL, BLUE, SATIN); for e in [-1.0f32, 1.0] { let s = Spot { o: [0.0; 3], d: [0.0, e] }; let side = |m: &mut Mesh, a: [f32; 2], z: [f32; 2], c: C, f: u8| m.quad([s.at(a[1], 0.447, z[0]), s.at(a[0], 0.447, z[0]), s.at(a[0], 0.447, z[1]), s.at(a[1], 0.447, z[1])], c, f);
        side(m, [-0.47, 0.47], [0.42, 0.426], [10, 24, 52], SATIN); side(m, [-0.47, 0.47], [1.02, 1.026], [10, 24, 52], SATIN); side(m, [-0.20, 0.20], [0.20, 0.36], [10, 22, 46], RIBS); side(m, [-0.16, 0.16], [1.12, 1.18], [232, 236, 238], SATIN); }
    for d in [[1.0f32, 0.0f32], [-1.0, 0.0]] { let s = Spot { o: [0.0; 3], d };
        bx(m, s, [-0.405, 0.405], [mid, hood], [0.18, 1.27], L | R | U | D, HULL, SATIN); let face = |m: &mut Mesh, x: [f32; 2], y: f32, z: [f32; 2], c: C, f: u8| m.quad([s.at(x[1], y, z[0]), s.at(x[0], y, z[0]), s.at(x[0], y, z[1]), s.at(x[1], y, z[1])], c, f);
        for (x, z) in [([-0.405, -w], [0.18, 1.27]), ([w, 0.405], [0.18, 1.27]), ([-w, w], [0.18, z0]), ([-w, w], [z1, 1.27])] { face(m, x, hood, z, HULL, SATIN); } face(m, [-0.26, 0.26], hood + 0.002, [1.165, 1.205], DUSK, SATIN);
        // (the mouth's sides and top; the curtain)
        let back = hood - 0.10; for (a, b) in [((-w, z0), (-w, z1)), ((-w, z1), (w, z1)), ((w, z1), (w, z0))] { m.quad([s.at(b.0, hood, b.1), s.at(b.0, back, b.1), s.at(a.0, back, a.1), s.at(a.0, hood, a.1)], [30, 31, 34], SATIN); } face(m, [-w, w], back, [0.702, z1], [58, 54, 46], STRIPS);
        // (the belt beyond the mouth, its frame, two legs)
        bx(m, s, [-w, w], [back, end], [0.62, 0.70], F | U | D, [30, 31, 33], RUBBER); for e in [-1.0f32, 1.0] { let x = e * 0.355; bx(m, s, [x - 0.028, x + 0.028], [hood, end + 0.02], [0.60, 0.715], FACE, ALU, ANODISED); bx(m, s, [x - 0.025, x + 0.025], [end - 0.17, end - 0.12], [0.0, 0.60], ROUND, ALU, ANODISED);
            // (the red button on its yellow plate; the lamp that says it is on; a foot)
            bx(m, s, [e * 0.33 - 0.035, e * 0.33 + 0.035], [hood - 0.13, hood - 0.06], [1.27, 1.292], OPEN, [236, 186, 20], SATIN); bx(m, s, [e * 0.33 - 0.018, e * 0.33 + 0.018], [hood - 0.113, hood - 0.077], [1.292, 1.318], OPEN, [190, 22, 20], GLOSS);
            bx(m, s, [e * 0.33 - 0.03, e * 0.33 + 0.03], [hood - 0.30, hood - 0.21], [1.27, 1.31], OPEN, if e > 0.0 { GREEN } else { [255, 120, 20] }, GLOWS); bx(m, s, [e * 0.33 - 0.035, e * 0.33 + 0.035], [mid + 0.1, mid + 0.17], [0.0, 0.18], ROUND, BLACK, SATIN); bx(m, s, [e * 0.33 - 0.035, e * 0.33 + 0.035], [mid - 0.15, mid - 0.08], [0.0, 0.14], ROUND, BLACK, SATIN); } }
    g
}
/// a length of roller table, 1.5 m: rails, black rollers, legs
fn rollers() -> Mesh {
    let mut m = Mesh::default(); for e in [-1.0f32, 1.0] { let x = e * 0.345; bx(&mut m, HERE, [x - 0.018, x + 0.018], [-0.75, 0.75], [0.60, 0.735], ALL, ALU, ANODISED); for y in [-0.62f32, 0.62] { bx(&mut m, HERE, [x - 0.018, x + 0.018], [y - 0.022, y + 0.022], [0.0, 0.60], ROUND, ALU, ANODISED); } }
    for y in [-0.62f32, 0.62] { bx(&mut m, HERE, [-0.327, 0.327], [y - 0.016, y + 0.016], [0.22, 0.255], B | F | U, ALU, ANODISED); } bx(&mut m, HERE, [-0.327, 0.327], [-0.75, 0.75], [0.64, 0.70], U | D | B | F, [92, 95, 99], ROLLS); m
}
/// a tray, 0.61 by 0.42: its sides leaning out, a floor one sees into
fn tray() -> Mesh {
    let mut m = Mesh::default(); let c: C = [104, 110, 118]; let (a, b) = ([-0.176f32, 0.176, -0.271, 0.271, 0.0], [-0.21f32, 0.21, -0.305, 0.305, 0.11]); hexa(&mut m, HERE, a, b, ROUND, c, SATIN);
    let a = [-0.170f32, 0.170, -0.265, 0.265, 0.006]; let from = m.idx.len(); hexa(&mut m, HERE, a, b, ROUND, c, SATIN); m.idx[from..].chunks_exact_mut(3).for_each(|t| t.swap(0, 1)); let n = m.nrm.len(); m.nrm[n / 2..].iter_mut().for_each(|k| *k = -*k); hexa(&mut m, HERE, a, [-0.170, 0.170, -0.265, 0.265, 0.006], U, [92, 98, 106], SATIN); m
}
/// the desk the pictures are read at: a slim table, two screens on a bar (boards), the keys
fn console() -> Mesh {
    let mut g = Mesh::default(); let m = &mut g; bx(m, HERE, [-0.625, 0.625], [-0.31, 0.31], [0.735, 0.768], ALL, [214, 217, 218], SATIN); for e in [-0.57f32, 0.57] { bx(m, HERE, [e - 0.025, e + 0.025], [-0.26, 0.24], [0.0, 0.735], ROUND, DUSK, SATIN); } bx(m, HERE, [-0.545, 0.545], [-0.26, -0.24], [0.34, 0.735], B | F | D, DUSK, SATIN);
    for e in [-0.3f32, 0.3] { plate(m, HERE, [e, -0.168, 1.14], 0.575, 0.345, 0.035, 0.06, ALL, RIM, SATIN); bx(m, HERE, [e - 0.03, e + 0.03], [-0.24, -0.21], [0.768, 1.06], ROUND, DUSK, SATIN); }
    plate(m, HERE, [0.0, 0.245, 0.785], 0.46, 0.16, 0.02, 1.4, F | L | R | U | D, RIM, SATIN); plate(m, HERE, [0.0, 0.245, 0.7865], 0.42, 0.11, 0.0, 1.4, F, [178, 182, 186], KEYS); g
}
/// the arch: two upright panels on black feet, a beam with its panel of readings, a row of lamps up each edge
fn arch() -> Mesh {
    let mut g = Mesh::default(); let m = &mut g; let grey: C = [196, 200, 204]; for e in [-1.0f32, 1.0] { let x = e * 0.392; bx(m, HERE, [x - 0.032, x + 0.032], [-0.27, 0.27], [0.10, 2.25], OPEN, grey, SATIN); bx(m, HERE, [x - 0.042, x + 0.042], [-0.33, 0.33], [0.0, 0.10], OPEN, BLACK, SATIN);
        for d in [[1.0f32, 0.0f32], [-1.0, 0.0]] { let s = Spot { o: [0.0; 3], d }; plate(m, s, [x, 0.2712, 1.26], 0.018, 1.28, 0.0, 0.0, F, GREEN, DOTS); } }
    bx(m, HERE, [-0.36, 0.36], [-0.08, 0.08], [2.06, 2.23], ALL & !(L | R), grey, SATIN);
    for (d, c, f) in [([1.0f32, 0.0f32], [120, 220, 150], SCREEN), ([-1.0, 0.0], [34, 40, 40], GLOSS)] { let s = Spot { o: [0.0; 3], d }; plate(m, s, [0.0, 0.118, 2.145], 0.66, 0.155, 0.04, 0.0, FACE, [216, 219, 221], SATIN); plate(m, s, [0.13, 0.1195, 2.145], 0.30, 0.105, 0.0, 0.0, F, [34, 36, 40], SATIN); plate(m, s, [0.18, 0.121, 2.15], 0.13, 0.05, 0.0, 0.0, F, c, f); plate(m, s, [0.05, 0.121, 2.15], 0.09, 0.02, 0.0, 0.0, F, [150, 154, 160], SATIN); plate(m, s, [-0.22, 0.1195, 2.145], 0.09, 0.022, 0.0, 0.0, F, NAVY, SATIN); }
    g
}
/// the machine one checks in at, Kotoka's own (the picture of its first day, Dec 2023: docs/research/airport/reports/real-place.md): a lime cabinet on a lime plate, a deep blue hoop up its front that
/// leans back and stands open over the head, a silver door with the airport's mark, a ledge the passport is laid on, a silver head round the screen
fn kiosk() -> Mesh {
    let mut g = Mesh::default(); let m = &mut g; let lime: C = [146, 222, 92]; let blue: C = [26, 52, 148]; let silver: C = [200, 203, 205]; let (front, bend, lean) = (0.20f32, 0.90f32, TOUCH[2]); let (sn, cs) = lean.sin_cos();
    // (a place on the front's sheet: across, up along it, in behind it)
    let on = |u: f32, v: f32, deep: f32| -> P { if v <= bend { [u, front - deep, v] } else { [u, front - (v - bend) * sn - deep * cs, bend + (v - bend) * cs - deep * sn] } }; let q = |u: f32, y: f32, z: f32| -> P { [u, y, z] };
    let face = |m: &mut Mesh, u: [f32; 2], v: [f32; 2], deep: f32, c: C, f: u8| m.quad([on(u[1], v[0], deep), on(u[0], v[0], deep), on(u[0], v[1], deep), on(u[1], v[1], deep)].map(|p| [p[0], p[1], p[2]]), c, f);
    bx(m, HERE, [-0.36, 0.36], [-0.37, 0.33], [0.0, 0.018], OPEN, lime, SATIN);
    // the cabinet: its two sides, its back with a vent and a door's line, its sloping top
    let (d, e) = (on(0.0, 1.14, 0.10), [0.0f32, -0.30, 1.02]); let side = [[0.0f32, -0.30, 0.018], [0.0, 0.10, 0.018], [0.0, 0.10, 0.85], [0.0, d[1], d[2]], e];
    for s in [1.0f32, -1.0] { for i in 1..4 { let (a, b, c) = (side[0], side[i], side[i + 1]); let p = |v: P| q(s * 0.27, v[1], v[2]); if s > 0.0 { m.tri(p(a), p(b), p(c), lime, SATIN); } else { m.tri(p(a), p(c), p(b), lime, SATIN); } } }
    m.quad([q(-0.27, -0.30, 0.018), q(0.27, -0.30, 0.018), q(0.27, -0.30, 1.02), q(-0.27, -0.30, 1.02)], lime, SATIN); m.quad([q(-0.27, -0.30, 1.02), q(0.27, -0.30, 1.02), q(0.27, d[1], d[2]), q(-0.27, d[1], d[2])], lime, SATIN);
    let back = |m: &mut Mesh, x: [f32; 2], z: [f32; 2], y: f32, c: C, f: u8| m.quad([q(x[0], y, z[0]), q(x[1], y, z[0]), q(x[1], y, z[1]), q(x[0], y, z[1])], c, f); back(m, [-0.225, 0.225], [0.10, 0.93], -0.3010, [82, 130, 50], SATIN); back(m, [-0.221, 0.221], [0.104, 0.926], -0.3020, lime, SATIN); back(m, [-0.15, 0.15], [0.16, 0.28], -0.3030, DUSK, RIBS);
    // the hoop: one band bent out of a sheet, its corners cut, open at the head
    let loop_of = |w: f32, lo: f32, hi: f32, r: f32| -> Vec<[f32; 2]> { let mut o = vec![]; for (cx, cz, from) in [(w - r, lo + r, -90.0f32), (w - r, hi - r, 0.0), (-w + r, hi - r, 90.0), (-w + r, lo + r, 180.0)] { if from == 0.0 { o.push([w, bend]); } if from == 180.0 { o.push([-w, bend]); } for k in 0..4 { let (s, c) = (from + k as f32 * 30.0).to_radians().sin_cos(); o.push([cx + r * c, cz + r * s]); } } o };
    let (out, inn) = (loop_of(0.31, 0.045, 1.70, 0.10), loop_of(0.266, 0.089, 1.656, 0.062)); let deep = 0.105; for i in 0..out.len() { let j = (i + 1) % out.len(); let (a, b, c, e) = (out[j], out[i], inn[j], inn[i]); let p = |v: [f32; 2], d: f32| on(v[0], v[1], d);
        m.quad([p(a, 0.0), p(b, 0.0), p(e, 0.0), p(c, 0.0)], blue, SATIN); m.quad([p(a, deep), p(b, deep), p(b, 0.0), p(a, 0.0)], blue, SATIN); m.quad([p(c, 0.0), p(e, 0.0), p(e, deep), p(c, deep)], blue, SATIN); m.quad([p(b, deep), p(a, deep), p(c, deep), p(e, deep)], blue, SATIN); }
    // the front within it: dark where its panels part, the door (the airport's mark is a board on it), the panel with the card's slot, the black mouth the passes come out of
    face(m, [-0.266, 0.266], [0.089, 0.90], 0.016, [26, 27, 30], SATIN); face(m, [-0.262, 0.262], [0.093, 0.758], 0.010, silver, SATIN); face(m, [-0.262, 0.262], [0.764, 0.898], 0.010, silver, SATIN);
    bx(m, HERE, [-0.215, 0.015], [0.19, 0.222], [0.672, 0.700], ALL, [24, 25, 28], SATIN); bx(m, HERE, [-0.215, 0.015], [0.19, 0.205], [0.700, 0.738], ALL, [24, 25, 28], SATIN); hexa(m, HERE, [-0.185, -0.085, 0.20, 0.262, 0.703], [-0.185, -0.085, 0.20, 0.262, 0.7045], U | D | F, [246, 246, 242], SATIN);
    bx(m, HERE, [0.075, 0.195], [0.19, 0.212], [0.800, 0.862], ALL, [30, 31, 35], SATIN); plate(m, HERE, [0.135, 0.2126, 0.838], 0.088, 0.006, 0.0, 0.0, F, [4, 4, 5], GLOSS); plate(m, HERE, [0.135, 0.2126, 0.816], 0.088, 0.008, 0.0, 0.0, F, GREEN, GLOWS);
    // the ledge: what reads a passport, its glass in a black rim with a line of light; the space over it, lime behind
    let (lo, up) = (on(0.0, 1.06, 0.012), on(0.0, 1.06, 0.085)); let (hi, rear) = (up[2], -0.07f32); bx(m, HERE, [-0.266, 0.266], [rear, 0.19], [0.90, 0.90], U, silver, SATIN); bx(m, HERE, [-0.205, 0.025], [-0.035, 0.155], [0.90, 0.916], OPEN, [22, 23, 26], SATIN); bx(m, HERE, [-0.180, 0.0], [-0.012, 0.118], [0.9165, 0.9165], U, [7, 8, 10], GLOSS); bx(m, HERE, [-0.180, 0.0], [0.126, 0.130], [0.9168, 0.9168], U, ICE, GLOWS);
    m.quad([q(0.266, rear, 0.90), q(-0.266, rear, 0.90), q(-0.266, rear, hi), q(0.266, rear, hi)], lime, SATIN); m.quad([q(-0.266, up[1], hi), q(0.266, up[1], hi), q(0.266, rear, hi), q(-0.266, rear, hi)], lime, SATIN);
    for s in [1.0f32, -1.0] { let p = [[rear, 0.90], [0.19, 0.90], [lo[1], lo[2]], [up[1], hi], [rear, hi]]; for i in 1..4 { let (a, b, c) = (p[0], p[i], p[i + 1]); let v = |p: [f32; 2]| q(s * 0.2655, p[0], p[1]); if s < 0.0 { m.tri(v(a), v(b), v(c), lime, SATIN); } else { m.tri(v(a), v(c), v(b), lime, SATIN); } } }
    // the head: a silver housing, black glass round the screen (a board), its eye
    plate(m, HERE, on(0.0, 1.325, 0.012), 0.531, 0.53, 0.073, lean, ALL, silver, SATIN); plate(m, HERE, on(0.0, 1.33, 0.0112), TOUCH[3] + 0.034, TOUCH[4] + 0.034, 0.0, lean, F, [9, 9, 11], GLOSS); plate(m, HERE, on(0.0, 1.565, 0.0112), 0.016, 0.016, 0.0, lean, F, [24, 30, 46], GLOSS); { let p = on(0.0, 1.36, 0.0858); plate(m, Spot { o: [0.0; 3], d: [-1.0, 0.0] }, [0.0, -p[1], p[2]], 0.34, 0.20, 0.0, -lean, F, DUSK, RIBS); } g
}
/// the airport's mark on its door: how high its middle, how far out, how wide and tall
pub const MARK: [f32; 4] = [0.385, 0.1915, 0.50, 0.50];
/// the gate that reads a passport: two long straight cabinets of steel under dark glass, the reader and its pillar with a screen (a board), the lights that say come or stop
fn egate() -> Mesh {
    let mut g = Mesh::default(); let m = &mut g; for e in [-1.0f32, 1.0] { let x = e * 0.42; bx(m, HERE, [x - 0.085, x + 0.085], [-0.76, 0.76], [0.0, 0.07], ROUND, DUSK, SATIN); bx(m, HERE, [x - 0.10, x + 0.10], [-0.80, 0.80], [0.07, 0.975], ROUND | D, ALU, SATIN); bx(m, HERE, [x - 0.105, x + 0.105], [-0.805, 0.805], [0.975, 1.0], ALL, RIM, GLOSS);
        let s = Spot { o: [x, 0.0, 0.0], d: [0.0, e] }; plate(m, s, [0.0, 0.1012, 0.90], 1.56, 0.012, 0.0, 0.0, F, [70, 220, 236], GLOWS); let s = Spot { o: [x, 0.0, 0.0], d: [0.0, -e] }; plate(m, s, [0.0, 0.1012, 0.52], 0.004, 0.86, 0.0, 0.0, F, [110, 114, 118], SATIN); }
    for (x, d, c) in [(0.42f32, [1.0f32, 0.0f32], GREEN), (0.42, [-1.0, 0.0], [235, 40, 34])] { let s = Spot { o: [x, 0.0, 0.0], d }; plate(m, s, [0.0, 0.8012, 0.80], 0.13, 0.17, 0.0, 0.0, F, RIM, GLOSS); let p = |x: f32, z: f32| s.at(x, 0.8024, 0.80 + z); if c == GREEN { m.tri(p(0.04, -0.03), p(-0.04, -0.03), p(0.0, 0.045), c, GLOWS); } else { plate(m, s, [0.0, 0.8024, 0.80], 0.08, 0.022, 0.0, 0.0, F, c, GLOWS); } }
    let lay = |m: &mut Mesh, w: f32, d: f32, z: f32, c: C, f: u8| bx(m, HERE, [0.42 - w, 0.42 + w], [0.60 - d, 0.60 + d], [z, z], U, c, f); lay(m, 0.075, 0.095, 1.0012, ICE, GLOWS); lay(m, 0.066, 0.086, 1.0024, [12, 14, 18], GLOSS);
    bx(m, HERE, [0.385, 0.455], [0.325, 0.375], [1.0, 1.40], ROUND, DUSK, SATIN); plate(m, HERE, [0.42, 0.40, 1.50], 0.235, 0.39, 0.035, 0.12, ALL, RIM, SATIN); plate(m, HERE, [0.42, 0.3795, 1.677], 0.016, 0.016, 0.0, 0.12, F, [60, 84, 130], GLOSS);
    for e in [-1.0f32, 1.0] { let x = e * 0.305; bx(m, HERE, [x - 0.012, x + 0.012], [0.09, 0.114], [0.0, 1.46], OPEN, ALU, ANODISED); } g
}
impl Build {
    /// a gate that reads a passport, its screen, and its two leaves of glass, standing open
    pub fn egate(&mut self, s: Spot, x: f32) {
        self.put("egate", s, x, 0.0, 0.0); self.leaned(s, x + 0.42, 0.4008, 1.50, 0.195, 0.33, 0.12, 298); for e in [-1.0f32, 1.0] { let (a, b) = (x + e * 0.305, x + e * 0.285); self.h.glass.quad([s.at(a, 0.09, 0.14), s.at(b, -0.20, 0.14), s.at(b, -0.20, 1.44), s.at(a, 0.09, 1.44)], GLASS, 0); self.block(s, x + e * 0.42, 0.0, 0.2, 1.6, 1.1); }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    /// flat sides of two triangles: none of them may cost more than this
    #[test]
    fn they_are_light() { for (name, m) in all() { let t = m.idx.len() / 3; println!("{name} {t}"); assert!(t <= 360, "{name}: {t} triangles"); assert!(m.pos.iter().all(|v| v.is_finite()), "{name}"); } }
    /// each face looks out the way its corners turn
    #[test]
    fn they_face_out() { for (name, m) in all() { for t in m.idx.chunks_exact(3) { let p = |k: u32| [0, 1, 2].map(|i| m.pos[k as usize * 3 + i]); let (a, b, c) = (p(t[0]), p(t[1]), p(t[2])); let u = [0, 1, 2].map(|i| b[i] - a[i]); let v = [0, 1, 2].map(|i| c[i] - a[i]); let g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; let w = m.nrm.len() / (m.pos.len() / 3); let d: f32 = (0..3).map(|i| g[i] * m.nrm[t[0] as usize * w + i] as f32).sum(); assert!(d > 0.0, "{name} at {a:?}"); } } }
}
