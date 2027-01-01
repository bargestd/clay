//! The fuel pump and what stands about a forecourt (docs/research/fuel-stations/README.md). The pump is a real one's shape and size (Gilbarco's LS-300: 1.20 m wide, 0.61 m through, 2.10 m
//! high): a cabinet, two columns with the hoses and the nozzles in their boots, the computer's head between them with daylight over it, a cap. In the company's colours (accra-fuel brand.rs).
//! The model's -z and +z are its two faces. Every size here is in metres.
use crate::{mesh::{layer::*, *}, parts::{bucket, coil, BARE, BLACK, STEEL_DARK}};
use accra_fuel::{brand::BRANDS, sheet::{self, Drawing}};
use std::f32::consts::PI;

/// how much of it is made: all; what shows from across the forecourt; its boxes
#[derive(Clone, Copy, PartialEq, PartialOrd, Debug)]
pub enum Level { Near, Mid, Far }
/// the small things, as accra-fuel station.rs `Thing` counts them
pub const FIRE: u32 = 1; pub const BIN: u32 = 2; pub const OIL: u32 = 3; pub const CONE: u32 = 4; pub const AIR: u32 = 5;

const W: f32 = 1.20; const D: f32 = 0.61; const H: f32 = 2.10;
/// the cabinet's head, a column's width and depth, the computer's head: its half width, foot, top, half its depth at the foot and the top
const CAB: f32 = 0.96; const COL: [f32; 2] = [0.27, 0.40]; const HEAD: [f32; 5] = [0.285, 1.04, 1.70, 0.25, 0.20];
/// the grades' covers, left to right as one stands before it: super, diesel
const GRADE: [u32; 2] = [0xc4231f, 0x23272b];

const fn plastic(t: u32) -> S { painted(PLASTIC, t) }
/// seen from a side, a piece of the sheet of signs (u, v as the texture is read: v down)
fn of_sheet(d: Drawing) -> [f32; 4] {
    let (c, [u0, v0, u1, v1]) = (d.cell as f64, d.uv);
    let (u, v): (Box<dyn Fn(f64) -> f64>, Box<dyn Fn(f64) -> f64>) = if c < 16.0 { (Box::new(move |u| ((c % 4.0) + u) / 4.0), Box::new(move |v| ((c / 4.0).floor() + 1.0 - v) / 8.0)) }
        else { let k = c - 16.0; (Box::new(move |u| ((k % 2.0) + u) / 2.0), Box::new(move |v| 0.5 + ((k / 2.0).floor() + 1.0 - v) / 16.0)) };
    [u(u0) as f32, v(v0) as f32, u(u1) as f32, v(v1) as f32]
}
/// a picture on a face that looks along -z, its middle at x, y, leaning back by `lean` from foot to head
fn stick(m: &mut Mesh, d: Drawing, x: f32, y: f32, z: f32, h: f32, lean: f32, glow: f32) {
    let w = h * d.wide as f32 / 2.0; let h = h / 2.0;
    m.picture([[x + w, y - h, z], [x - w, y - h, z], [x - w, y + h, z + lean], [x + w, y + h, z + lean]], of_sheet(d), S { layer: 0, paint: 0.0, tint: 0xffffff, metal: 0.0, glow });
}
fn bx_at(m: &mut Mesh, a: At, w: f32, h: f32, d: f32, s: S, faces: u8) { m.within(a, |m| m.bx(w, h, d, s, faces)); }
/// both faces of it: `f` makes the one that looks along -z
fn faces(m: &mut Mesh, mut f: impl FnMut(&mut Mesh, usize)) { for k in 0..2 { m.within(at(0.0, 0.0, 0.0, k as f32 * PI), |m| f(m, k)); } }
/// a box with its upright corners cut: eight sides and a top, where the light runs round an edge. `c`: how much is cut
fn cut_box(m: &mut Mesh, a: At, w: f32, h: f32, d: f32, c: f32, s: S, top: bool) {
    let edge = painted(STEEL_PAINT, s.tint);
    let (x, z) = (w / 2.0, d / 2.0); let p = [[x - c, -z], [-x + c, -z], [-x, -z + c], [-x, z - c], [-x + c, z], [x - c, z], [x, z - c], [x, -z + c]];
    m.within(a, |m| {
        for i in 0..8 { let (a, b) = (p[i], p[(i + 1) % 8]); m.quad([[a[0], 0.0, a[1]], [b[0], 0.0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], if i % 2 == 0 { s } else { edge }); }
        if top { m.quad([[p[3][0], h, p[3][1]], [p[6][0], h, p[6][1]], [p[7][0], h, p[7][1]], [p[2][0], h, p[2][1]]], s); m.quad([[p[4][0], h, p[4][1]], [p[5][0], h, p[5][1]], [p[6][0], h, p[6][1]], [p[3][0], h, p[3][1]]], s); m.quad([[p[2][0], h, p[2][1]], [p[7][0], h, p[7][1]], [p[0][0], h, p[0][1]], [p[1][0], h, p[1][1]]], s); }
    });
}

/// where a nozzle hangs: its column's side and which face (as seen from it): x, the height of its hood's mouth
const HANG: f32 = W / 2.0 - COL[0] / 2.0; const BOOT: f32 = 1.20;
/// a nozzle as it hangs on the face that looks along -z, at x: its spout up in the hood, its cover in the grade's colour, the grip and the guard below, the hose out of the grip's foot
fn nozzle(m: &mut Mesh, x: f32, z: f32, cover: u32, near: bool) {
    let (c, k, hood) = (plastic(cover), BLACK, plastic(0x5b6168)); let (w, y0, y1, out) = (0.075f32, BOOT, BOOT + 0.27, 0.095f32);
    // the hood: it leans out to its mouth, dark inside
    m.quad([[x + w, y0, z - out], [x - w, y0, z - out], [x - w, y1, z - 0.03], [x + w, y1, z - 0.03]], hood); m.quad([[x + w, y1, z - 0.03], [x - w, y1, z - 0.03], [x - w, y1, z], [x + w, y1, z]], hood);
    for s in [-1.0f32, 1.0] { let q = [[x + s * w, y0, z], [x + s * w, y0, z - out], [x + s * w, y1, z - 0.03], [x + s * w, y1, z]]; m.quad(if s > 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, hood); }
    m.quad([[x + w, y0 + 0.004, z], [x - w, y0 + 0.004, z], [x - w, y0 + 0.004, z - out], [x + w, y0 + 0.004, z - out]], plastic(0x0b0b0c));
    // its body out of the hood's mouth, the grip under it
    let (a, b, e) = ([x, BOOT + 0.05, z - 0.055], [x, BOOT - 0.10, z - 0.085], [x, BOOT - 0.265, z - 0.06]);
    m.beam(a, b, 0.052, 0.07, c); m.beam(b, e, 0.036, 0.044, k);
    if !near { return; }
    m.beam([x, BOOT - 0.015, z - 0.118], [x, BOOT - 0.085, z - 0.128], 0.058, 0.026, c);
    // the guard round the lever, and the lever
    let g = [[x, BOOT - 0.09, z - 0.105], [x, BOOT - 0.115, z - 0.165], [x, BOOT - 0.215, z - 0.155], [x, BOOT - 0.25, z - 0.08]]; for w in g.windows(2) { m.beam(w[0], w[1], 0.022, 0.011, k); }
    m.beam([x, BOOT - 0.105, z - 0.115], [x, BOOT - 0.215, z - 0.125], 0.016, 0.01, BARE);
    m.rod([x, BOOT - 0.258, z - 0.061], [x, BOOT - 0.305, z - 0.056], 0.019, 6, BARE);
}
/// its hose: out of the column's head, down in a loop beside the cabinet and up into the grip
fn hose(m: &mut Mesh, x: f32, z: f32, side: f32, drop: f32, near: bool) {
    let (top, end) = ([x + side * 0.055, 1.93, z + 0.03], [x, BOOT - 0.30, z - 0.057]); let n = if near { 18 } else { 7 };
    let c = [top, [x + side * 0.13, 1.82, z - 0.12], [x + side * 0.23, 1.35, z - 0.165], [x + side * 0.255, 0.85, z - 0.17], [x + side * 0.20, drop + 0.07, z - 0.175], [x + side * 0.065, drop + 0.06, z - 0.17], [x + side * 0.008, 0.66, z - 0.12], end];
    let p: Vec<V> = (0..=n).map(|i| bend(&c, i as f32 / n as f32)).collect();
    m.tube(&p, 0.0135, if near { 6 } else { 3 }, raw(RUBBER, 0x9c9c9c));
    if near { m.lathe(At { o: add(top, [0.0, 0.0, 0.01]), x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, &[(0.026, -0.05), (0.026, 0.03), (0.016, 0.045)], 6, BARE, true); }
}
/// a smooth way through places (Catmull and Rom's), t 0 to 1
fn bend(c: &[V], t: f32) -> V {
    let f = t * (c.len() - 1) as f32; let i = (f as usize).min(c.len() - 2); let u = f - i as f32; let p = |k: i32| c[(i as i32 + k).clamp(0, c.len() as i32 - 1) as usize]; let (a, b, d, e) = (p(-1), p(0), p(1), p(2));
    std::array::from_fn(|k| 0.5 * (2.0 * b[k] + (d[k] - a[k]) * u + (2.0 * a[k] - 5.0 * b[k] + 4.0 * d[k] - e[k]) * u * u + (3.0 * b[k] - a[k] - 3.0 * d[k] + e[k]) * u * u * u))
}

/// the pump of a company: all but its pictures
pub fn pump(m: &mut Mesh, company: usize, level: Level) {
    let b = &BRANDS[company % 12]; // (its faces are smooth; the paint is knocked off where they meet: `cut_box`)
    let (body, trim) = (plastic(b.pump[0]), plastic(b.pump[1])); let pale = plastic(0xdcdedd);
    if level == Level::Far {
        m.bo(HERE, W - 0.02, CAB, 0.52, body); m.bo(at(0.0, CAB, 0.0, 0.0), HEAD[0] * 2.0, HEAD[2] - CAB, 0.42, plastic(0x24272a)); for s in [-1.0, 1.0] { m.bo(at(s * HANG, CAB, 0.0, 0.0), COL[0], H - 0.12 - CAB, COL[1], pale); }
        bx_at(m, at(0.0, H - 0.12, 0.0, 0.0), W, 0.12, D, trim, 63); return;
    }
    let near = level == Level::Near;
    // the plinth, the cabinet, its dark joint under the columns
    m.bo(HERE, W - 0.05, 0.08, 0.47, STEEL_DARK);
    if near { cut_box(m, at(0.0, 0.08, 0.0, 0.0), W, CAB - 0.08, 0.52, 0.03, body, true); } else { m.bo(at(0.0, 0.08, 0.0, 0.0), W, CAB - 0.08, 0.52, body); }
    // the columns, and the cap over all
    for s in [-1.0f32, 1.0] { if near { cut_box(m, at(s * HANG, CAB, 0.0, 0.0), COL[0], H - 0.13 - CAB, COL[1], 0.025, pale, false); } else { m.bo(at(s * HANG, CAB, 0.0, 0.0), COL[0], H - 0.13 - CAB, COL[1], pale); } }
    cap(m, trim, near);
    // the computer's head: its faces lean back
    let [hw, y0, y1, d0, d1] = HEAD; let case = plastic(0x24272a);
    faces(m, |m, k| {
        m.quad([[hw, y0, -d0], [-hw, y0, -d0], [-hw, y1, -d1], [hw, y1, -d1]], case);
        if k == 0 { for s in [-1.0f32, 1.0] { let q = [[s * hw, y0, d0], [s * hw, y0, -d0], [s * hw, y1, -d1], [s * hw, y1, d1]]; m.quad(if s > 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, case); }
            m.quad([[-hw, y1, d1], [hw, y1, d1], [hw, y1, -d1], [-hw, y1, -d1]], case); m.quad([[-hw, y0, -d0], [hw, y0, -d0], [hw, y0, d0], [-hw, y0, d0]], case); }
        // the cabinet's door: its band of the company's second colour, and near its joints, its lock
        let z = -0.262; m.quad([[W / 2.0 - 0.03, 0.80, z], [-W / 2.0 + 0.03, 0.80, z], [-W / 2.0 + 0.03, 0.88, z], [W / 2.0 - 0.03, 0.88, z]], trim);
        if near {
            let line = |m: &mut Mesh, x0: f32, y0: f32, x1: f32, y1: f32| m.quad([[x1, y0, z - 0.0005], [x0, y0, z - 0.0005], [x0, y1, z - 0.0005], [x1, y1, z - 0.0005]], plastic(0x17181a));
            line(m, -0.56, 0.135, 0.56, 0.140); line(m, -0.56, 0.775, 0.56, 0.780); line(m, -0.56, 0.14, -0.555, 0.775); line(m, 0.555, 0.14, 0.56, 0.775); line(m, -0.0025, 0.14, 0.0025, 0.775);
            for s in [-1.0f32, 1.0] { m.lathe(At { o: [s * 0.045, 0.70, z], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, &[(0.015, 0.0), (0.015, 0.006), (0.0, 0.006)], 8, BARE, true); }
        }
        // the nozzles: one on each column, super on the left as one stands before it, diesel on the right
        for (i, s) in [1.0f32, -1.0].into_iter().enumerate() {
            let (x, z) = (s * HANG, -COL[1] / 2.0);
            // its grade's plate over it
            m.quad([[x + 0.085, 1.62, z - 0.002], [x - 0.085, 1.62, z - 0.002], [x - 0.085, 1.78, z - 0.002], [x + 0.085, 1.78, z - 0.002]], plastic(GRADE[i]));
            nozzle(m, x, z, GRADE[i], near); hose(m, x, z, s, 0.33 + 0.05 * i as f32 + 0.04 * k as f32, near);
        }
    });
    // the grilles in its ends
    for s in [-1.0f32, 1.0] { let n = if near { 9 } else { 1 }; let (x, h) = (s * (W / 2.0 + 0.0015), 0.42); for i in 0..n {
        let y = 0.28 + h * i as f32 / n as f32; let t = h / n as f32 * if near { 0.55 } else { 1.0 }; let q = [[x, y, 0.15], [x, y, -0.15], [x, y + t, -0.15], [x, y + t, 0.15]]; m.quad(if s > 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, plastic(0x1a1c1e)); } }
}
/// the cap: wider than the columns, its two long edges cut under and over
fn cap(m: &mut Mesh, s: S, near: bool) {
    let (x, z, y0, y1) = (W / 2.0 + 0.01, D / 2.0, H - 0.13, H); if !near { bx_at(m, at(0.0, y0, 0.0, 0.0), x * 2.0, y1 - y0, D, s, 63); return; }
    // its outline from the end: under, the edge, over
    let p = [[-z + 0.09, y0], [-z + 0.012, y0 + 0.045], [-z, y0 + 0.075], [-z + 0.03, y1 - 0.012], [-z + 0.07, y1], [z - 0.07, y1], [z - 0.03, y1 - 0.012], [z, y0 + 0.075], [z - 0.012, y0 + 0.045], [z - 0.09, y0]];
    for i in 0..p.len() { let (a, b) = (p[i], p[(i + 1) % p.len()]); m.quad([[x, a[1], a[0]], [-x, a[1], a[0]], [-x, b[1], b[0]], [x, b[1], b[0]]], s); }
    for (e, sg) in [(x, 1.0f32), (-x, -1.0)] { for i in 0..4 { let j = p.len() - 1 - i; let q = [[e, p[j][1], p[j][0]], [e, p[i][1], p[i][0]], [e, p[i + 1][1], p[i + 1][0]], [e, p[j - 1][1], p[j - 1][0]]]; m.quad(if sg > 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, s); } }
}
/// its pictures: the computer's face, the company's name on the cap's edge, its mark on the door. One geometry a company, in the signs' own material
pub fn pump_signs(m: &mut Mesh, company: usize) {
    let c = company % 12; let [_, y0, y1, d0, d1] = HEAD;
    faces(m, |m, _| {
        let (h, y) = (0.53f32, (y0 + y1) / 2.0 + 0.02); let z = |y: f32| -(d0 + (d1 - d0) * (y - y0) / (y1 - y0)) - 0.003;
        stick(m, sheet::PUMP_FACE, 0.0, y, z(y - h / 2.0), h, z(y + h / 2.0) - z(y - h / 2.0), 0.55);
        stick(m, sheet::mark(c), 0.0, 0.46, -0.2635, 0.36, 0.0, 0.0);
    });
}

/// one of the small things
pub fn thing(m: &mut Mesh, kind: u32, company: usize, near: bool) {
    let b = &BRANDS[company % 12];
    match kind {
        // the fire point: a red stand, the extinguisher on its hook, two buckets of sand
        FIRE => {
            let red = painted(STEEL_PAINT, 0xbd1f1c);
            for x in [-0.36f32, 0.36] { m.beam([x, 0.0, 0.0], [x, 1.25, 0.0], 0.035, 0.035, red); if near { m.beam([x, 0.02, -0.16], [x, 0.02, 0.16], 0.035, 0.03, red); } }
            m.beam([-0.36, 1.235, 0.0], [0.36, 1.235, 0.0], 0.035, 0.035, red); m.beam([-0.36, 0.52, 0.0], [0.36, 0.52, 0.0], 0.03, 0.03, red);
            extinguisher(m, -0.17, 0.62, -0.02, near);
            if near { for (x, k) in [(0.05f32, 0.0f32), (0.235, 0.0)] { m.within(at(x + 0.0, 0.60 + k, -0.10, 0.0), |m| { bucket(m, 0.0, 0.10, 0xbd1f1c, false); m.lathe(at(0.0, 0.215, 0.10, 0.0), &[(0.135, 0.0), (0.06, 0.03), (0.0, 0.04)], 10, raw(CONCRETE, 0xd9b377), false); }); } }
            else { m.bo(at(0.15, 0.6, 0.0, 0.0), 0.34, 0.28, 0.22, red); }
        }
        // the bin: a plastic drum with a lid, its bag's edge turned out
        BIN => {
            let s = plastic([0x2c5f3a, 0x3a3f44, 0x28477c][company % 3]); let n = if near { 12 } else { 6 };
            m.lathe(HERE, &[(0.165, 0.0), (0.205, 0.66), (0.222, 0.665), (0.222, 0.71), (0.19, 0.71)], n, s, !near);
            m.lathe(at(0.0, 0.0, 0.0, 0.0), &[(0.19, 0.71), (0.17, 0.5), (0.0, 0.48)], n, plastic(0x131415), true);
            if near { m.lathe(at(0.0, 0.0, 0.0, 0.0), &[(0.224, 0.60), (0.236, 0.72), (0.2, 0.728)], n, plastic(0x191a1c), false); }
        }
        // a rack of engine oil: three shelves between two ladders, bottles side by side in the company's colours
        OIL => {
            let f = painted(STEEL_PAINT, b.pump[1]); let (w, d) = (0.62f32, 0.30f32);
            for x in [-w / 2.0, w / 2.0] { for z in [-d / 2.0, d / 2.0] { m.beam([x, 0.0, z], [x, 1.18, z], 0.02, 0.02, f); } }
            m.bo(at(0.0, 1.18, 0.0, 0.0), w + 0.03, 0.2, 0.03, f);
            for (i, y) in [0.12f32, 0.47, 0.82].into_iter().enumerate() {
                bx_at(m, at(0.0, y, 0.0, 0.0), w, 0.015, d, f, 63);
                let tints = [b.pump[0], b.pump[1], 0xd9a11c, 0x2a2d31, 0xc8cbcc];
                if !near { m.bo(at(0.0, y + 0.015, 0.0, 0.0), w - 0.06, 0.22, d - 0.08, plastic(tints[i])); continue; }
                for k in 0..5 { if rnd((i * 7 + k * 3 + company) as u32 + 400) < 0.14 { continue; }
                    let (x, z, c) = (-w / 2.0 + 0.075 + k as f32 * 0.118, -0.03 + 0.03 * rnd((i * 11 + k) as u32 + 90), plastic(tints[(i + k / 2) % 5])); let t = 0.2 * (rnd((i * 5 + k) as u32 + 7) - 0.5);
                    m.within(at(x, y + 0.015, z, t), |m| { m.bo(HERE, 0.094, 0.19, 0.125, c); m.quad([[0.036, 0.04, -0.064], [-0.036, 0.04, -0.064], [-0.036, 0.14, -0.064], [0.036, 0.14, -0.064]], plastic(0xe9e9e4)); m.bo(at(0.022, 0.19, 0.0, 0.0), 0.034, 0.035, 0.04, plastic(0x1c1d1f)); }); }
            }
        }
        // the cone: its square foot, its two pale bands
        CONE => {
            let o = plastic(0xe4521b); let n = if near { 10 } else { 5 }; m.bo(HERE, 0.36, 0.035, 0.36, plastic(0x2a2a2b));
            for (a, b, s) in [(0.035f32, 0.28f32, o), (0.28, 0.38, plastic(0xe8e8e4)), (0.38, 0.5, o), (0.5, 0.57, plastic(0xe8e8e4)), (0.57, 0.7, o)] { let r = |y: f32| 0.135 - 0.112 * (y - 0.035) / 0.665; m.lathe(at(0.0, 0.0, 0.0, 0.0), &[(r(a), a), (r(b), b)], n, s, false); }
            m.lathe(at(0.0, 0.0, 0.0, 0.0), &[(0.023, 0.7), (0.0, 0.7)], n, o, true);
        }
        // air and water: a post with its board, the coiled hoses on their hooks, a tap over a drain
        _ => {
            let s = painted(STEEL_PAINT, b.pump[1]); m.bo(HERE, 0.5, 0.09, 0.42, raw(CONCRETE, 0xd6d4ce)); m.bo(at(0.0, 0.09, 0.0, 0.0), 0.16, 1.34, 0.14, s); m.bo(at(0.0, 1.43, 0.0, 0.0), 0.66, 0.2, 0.05, painted(STEEL_PAINT, b.pump[0]));
            if near {
                for (x, t) in [(-0.13f32, 0x1c1c1e), (0.13, 0x2f6db0)] { m.rod([x * 0.5, 1.12, -0.07], [x, 1.12, -0.10], 0.01, 5, BARE); m.within(At { o: [x, 0.93, -0.105], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, |m| coil(m, 0.0, 0.0, 0.17, t, 3)); }
                m.lathe(At { o: [0.0, 1.27, -0.07], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, &[(0.055, 0.0), (0.055, 0.03), (0.0, 0.032)], 10, plastic(0xf2f2f0), true);
                m.rod([0.0, 0.52, -0.06], [0.0, 0.52, -0.16], 0.011, 5, metal(STEEL, 0xd7b25c, 0.7)); m.rod([0.0, 0.52, -0.155], [0.0, 0.47, -0.16], 0.011, 5, metal(STEEL, 0xd7b25c, 0.7));
            } else { for x in [-0.13f32, 0.13] { m.bo(at(x, 0.78, -0.1, 0.0), 0.24, 0.32, 0.05, BLACK); } }
        }
    }
}
/// what is written on it: the air and water's board
pub fn thing_signs(m: &mut Mesh) { faces(m, |m, _| stick(m, sheet::AIR, 0.0, 1.53, -0.0265, 0.14, 0.0, 0.1)); }
/// the train's extinguisher (wasm/accra-train cab.rs, the same outline), hung at x, y, z
fn extinguisher(m: &mut Mesh, x: f32, y: f32, z: f32, near: bool) {
    let red = painted(STEEL_PAINT, 0xc0201c); m.lathe(at(x, y, z, 0.0), &[(0.0, 0.0), (0.066, 0.0), (0.075, 0.02), (0.075, 0.33), (0.066, 0.37), (0.043, 0.395), (0.022, 0.405), (0.022, 0.43)], if near { 12 } else { 6 }, red, false); if !near { return; }
    m.bo(at(x, y + 0.425, z, 0.0), 0.06, 0.043, 0.044, BLACK); m.beam([x, y + 0.468, z - 0.02], [x, y + 0.482, z - 0.11], 0.018, 0.012, red); m.beam([x, y + 0.44, z - 0.02], [x, y + 0.43, z - 0.11], 0.016, 0.01, BARE);
    m.tube(&[[x + 0.02, y + 0.445, z], [x + 0.10, y + 0.42, z - 0.02], [x + 0.115, y + 0.25, z - 0.03], [x + 0.09, y + 0.10, z - 0.04]], 0.009, 5, BLACK); m.lathe(at(x, y + 0.12, z, 0.0), &[(0.0765, 0.0), (0.0765, 0.13)], 12, plastic(0xe6e6e0), false);
}

#[cfg(test)]
mod tests {
    use super::*;
    fn size(m: &Mesh) -> [[f32; 3]; 2] { m.pos.chunks(3).fold([[f32::MAX; 3], [f32::MIN; 3]], |a, p| [std::array::from_fn(|k| a[0][k].min(p[k])), std::array::from_fn(|k| a[1][k].max(p[k]))]) }
    #[test]
    fn the_size_of_a_real_one() {
        for c in 0..12 { let t: Vec<usize> = [Level::Near, Level::Mid, Level::Far].map(|l| { let mut m = Mesh::default(); pump(&mut m, c, l); let [a, b] = size(&m); assert!((b[1] - H).abs() < 1e-3 && a[1].abs() < 1e-3 && b[0] - a[0] < 1.55 && b[2] - a[2] < 1.05, "{a:?} {b:?}"); m.tris() }).to_vec();
            if c == 0 { println!("pump: {t:?} triangles"); } assert!(t[0] < 2600 && t[1] < 560 && t[2] < 64, "{t:?}"); }
    }
    #[test]
    fn nothing_is_inside_out() {
        let mut m = Mesh::default(); pump(&mut m, 0, Level::Near); for k in 1..6 { let mut q = Mesh::default(); thing(&mut q, k, 0, true); let mut f = Mesh::default(); thing(&mut f, k, 0, false); println!("thing {k}: {} and {} triangles", q.tris(), f.tris()); assert_eq!(wrong(&q), 0, "{k}"); assert!(q.tris() < 900 && f.tris() < 160); }
        assert_eq!(wrong(&m), 0); let mut s = Mesh::default(); pump_signs(&mut s, 3); assert_eq!(wrong(&s), 0);
        // (the pictures look outwards on both faces)
        for k in (0..s.pos.len() / 3).step_by(4) { assert!(s.pos[k * 3 + 2] * s.nrm[k * 4 + 2] as f32 > 0.0); }
    }
    fn wrong(m: &Mesh) -> usize { let p = |i: u32| { let k = i as usize * 3; [m.pos[k], m.pos[k + 1], m.pos[k + 2]] }; m.idx.chunks(3).filter(|t| { let n = cross(sub(p(t[1]), p(t[0])), sub(p(t[2]), p(t[0]))); let k = t[0] as usize * 4; dot(n, [m.nrm[k] as f32, m.nrm[k + 1] as f32, m.nrm[k + 2] as f32]) < -1e-9 }).count() }
}
