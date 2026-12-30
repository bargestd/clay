//! Ghana's unit 002, a Pesa Link II of two cars on three bogies (docs/research/train; the photographs of docs/research/railways).
//! 43.73 m over its couplers, 2.88 m wide, 4.28 m high. A car's own axes: x to its cab from the joint between the cars, y to its left, z up from the
//! rails' top. The windows, doors and stripes are Pesa's side elevation and the photographs'; the roof's things and the bogies are from the photographs
//! by eye, and the saloon here is a stand-in to be seen through the glass until it is made; the cab is cab.rs's.
use crate::skin::{Shape, Skin, Surface};
use crate::solid::{add, cross, dot, mul, sub, unit, Solid, V3};
use std::f32::consts::{FRAC_PI_2, PI, TAU};

/// the paints and materials (src/rail/pesa.ts gives each its colour)
pub mod id {
    pub const WHITE: u8 = 0; pub const END: u8 = 1; pub const GOLD: u8 = 2; pub const SKIRT: u8 = 3; pub const BAND: u8 = 4; pub const BEIGE: u8 = 5;
    pub const FLAG_RED: u8 = 6; pub const FLAG_GOLD: u8 = 7; pub const FLAG_GREEN: u8 = 8; pub const BLACK: u8 = 9; pub const YELLOW: u8 = 10; pub const FRAME: u8 = 11;
    pub const IRON: u8 = 12; pub const TREAD: u8 = 13; pub const CAST: u8 = 14; pub const RUBBER: u8 = 15; pub const KIT: u8 = 16; pub const GRILLE: u8 = 17;
    pub const LAMP: u8 = 18; pub const TAIL: u8 = 19; pub const CHROME: u8 = 20; pub const DISPLAY: u8 = 21; pub const STICKER: u8 = 22; pub const FLOOR: u8 = 23;
    pub const WALL: u8 = 24; pub const SEAT: u8 = 25; pub const LEATHER: u8 = 26; pub const TUBELIGHT: u8 = 27; pub const DESK: u8 = 28; pub const SEAM: u8 = 29;
    pub const GLASS: u8 = 30; pub const SCREEN: u8 = 31; pub const COVER: u8 = 32; /** a door's button, its ring lit once it is released; the lamp over a doorway */ pub const BUTTON: u8 = 33; pub const WARN: u8 = 34; pub const VOID: u8 = 255;
}
use id::*;

pub const X_END: f32 = 0.25; const XS: f32 = 15.5;
pub const BOGIE: f32 = 16.82; pub const AXLE: f32 = 1.05; pub const AXLE_J: f32 = 1.3; pub const R: f32 = 0.39;
/// the skin from the skirt's foot up over the roof to its crown: how far forward the nose reaches there, the height, half the width
/// (fitted to the 2024 photograph: its camera found from the windows and the door, whose places are known, then the nose's middle line, plan and crown
/// to the outline in it, to 1 to 4 pixels of 1000, about 1 to 4 cm; every shape on the nose is read off the photograph on this surface; 29 Dec 2026)
const ROWS: [[f32; 3]; 18] = [[20.68, 0.30, 1.34], [20.73, 0.5, 1.39], [20.74, 0.75, 1.43], [20.76, 1.0, 1.44], [20.86, 1.25, 1.44], [21.01, 1.5, 1.44], [21.14, 1.8, 1.44],
    [21.10, 2.1, 1.44], [20.91, 2.4, 1.44], [20.67, 2.7, 1.44], [20.46, 3.0, 1.44], [20.18, 3.27, 1.43], [19.80, 3.52, 1.37], [19.36, 3.75, 1.22], [18.92, 3.92, 0.95], [18.44, 4.01, 0.62], [18.03, 4.05, 0.3], [17.88, 4.06, 0.0]];
/// how square the nose is in plan, by height; the cab's crown stands this much over the roof behind it (4.28 m, its published height)
const PLAN: [[f32; 2]; 5] = [[0.3, 26.0], [1.0, 20.0], [1.6, 16.0], [2.4, 36.0], [4.1, 24.0]];
const HUMP: f32 = 0.22;

fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// a smooth line through a table of (x, value), level past its ends
fn line(t: &[[f32; 2]], x: f32) -> f32 {
    if x <= t[0][0] { return t[0][1]; }
    for k in 1..t.len() { if x <= t[k][0] {
        let g = |i: usize| { if i == 0 || i == t.len() - 1 { return 0.0; } let (a, b) = ((t[i][1] - t[i - 1][1]) / (t[i][0] - t[i - 1][0]), (t[i + 1][1] - t[i][1]) / (t[i + 1][0] - t[i][0])); if a * b <= 0.0 { 0.0 } else { 2.0 * a * b / (a + b) } };
        let (h, s) = (t[k][0] - t[k - 1][0], (x - t[k - 1][0]) / (t[k][0] - t[k - 1][0]));
        let (m0, m1) = (g(k - 1) * h, g(k) * h);
        return (2.0 * s - 3.0) * s * s * (t[k - 1][1] - t[k][1]) + t[k - 1][1] + ((s - 2.0) * s + 1.0) * s * m0 + (s - 1.0) * s * s * m1;
    } }
    t[t.len() - 1][1]
}

/// the skin's left half: u 0 to 1 along the straight body, 1 to 2 round the nose to its middle; v from the skirt's foot (0) to the crown (1)
pub struct Body;
impl Body {
    pub fn row(v: f32) -> [f32; 3] {
        let n = ROWS.len() as i32;
        let f = v.clamp(0.0, 1.0) * (n - 1) as f32; let i = (f as i32).min(n - 2); let t = f - i as f32;
        // (past the foot the line runs on straight; past the crown it is the other side of the roof)
        let g = |k: i32| -> [f32; 3] { if k < 0 { [0, 1, 2].map(|c| 2.0 * ROWS[0][c] - ROWS[1][c]) } else if k == n { let r = ROWS[n as usize - 2]; [r[0], r[1], -r[2]] } else { ROWS[k as usize] } };
        let w = [(1.0 - t).powi(3) / 6.0, (3.0 * t * t * t - 6.0 * t * t + 4.0) / 6.0, (-3.0 * t * t * t + 3.0 * t * t + 3.0 * t + 1.0) / 6.0, t * t * t / 6.0];
        let mut o = [0.0; 3];
        for k in 0..4 { let r = g(i + k as i32 - 1); for c in 0..3 { o[c] += w[k] * r[c]; } }
        if v >= 1.0 { o[2] = 0.0; }
        o
    }
    /// (asked for at every corner of every shape: from a table)
    pub fn v_of(z: f32) -> f32 {
        static T: std::sync::OnceLock<Vec<f32>> = std::sync::OnceLock::new();
        const N: usize = 2048; let (z0, z1) = (Body::row(0.0)[1], Body::row(1.0)[1]);
        let t = T.get_or_init(|| (0..=N).map(|k| { let z = z0 + (z1 - z0) * k as f32 / N as f32; let (mut a, mut b) = (0.0, 1.0); for _ in 0..24 { let m = 0.5 * (a + b); if Body::row(m)[1] < z { a = m } else { b = m } } 0.5 * (a + b) }).collect());
        let f = ((z - z0) / (z1 - z0) * N as f32).clamp(0.0, N as f32 - 0.001); let i = f as usize; t[i] + (t[i + 1] - t[i]) * (f - i as f32)
    }
    /// (u, v) of the side at x and z
    pub fn side(x: f32, z: f32) -> [f32; 2] {
        let v = Self::v_of(z);
        if x <= XS { return [(x - X_END) / (XS - X_END), v]; }
        let (mut a, mut b) = (1.0, 2.0); for _ in 0..24 { let m = 0.5 * (a + b); if Self::plain(m, v)[0] < x { a = m } else { b = m } } [0.5 * (a + b), v]
    }
    /// (u, v) of the nose at y (left) and z
    pub fn nose(y: f32, z: f32) -> [f32; 2] { let v = Self::v_of(z); let r = Self::row(v); let c = (y / r[2]).clamp(0.0, 1.0); [1.0 + (1.0 - c * c).powf(1.0 / line(&PLAN, r[1])).asin() / FRAC_PI_2, v] }
    pub fn plain(u: f32, v: f32) -> V3 {
        let r = Self::row(v);
        if u <= 1.0 { return [X_END + (XS - X_END) * u, r[2], r[1]]; }
        // (a superellipse, stepped so that its corners lie close both along the side and round the turn)
        let w = (FRAC_PI_2 * (u - 1.0).min(1.0)).sin();
        [XS + (r[0] - XS) * w, if u >= 2.0 { 0.0 } else { r[2] * (1.0 - w.powf(line(&PLAN, r[1]))).max(0.0).sqrt() }, r[1]]
    }
}
/// how far round from the nose's middle a place is, about metres along the skin
pub fn round(p: V3) -> f32 { let v = Body::v_of(p[2]); p[1].abs() + 0.8 * (Body::row(v)[0] - p[0]).max(0.0) }
impl Surface for Body {
    fn at(&self, u: f32, v: f32) -> V3 {
        let mut p = Self::plain(u, v);
        if p[0] > 16.2 && p[2] > 3.2 { p[2] += HUMP * smooth(16.2, 17.3, p[0]) * smooth(3.2, 4.0, p[2]); }
        if p[0] < 19.3 || p[2] > 1.56 { return p; }
        // the buffer blocks either side of the coupler
        let a = p[1].abs() + 0.8 * (Self::row(v)[0] - p[0]);
        let h = 0.31 * smooth(0.55, 0.66, a) * (1.0 - smooth(1.45, 2.05, a)) * smooth(0.70, 0.80, p[2]) * (1.0 - smooth(1.26, 1.50, p[2]));
        let d = unit([p[0] - 19.6, p[1], 0.0]);
        add(p, mul(d, h))
    }
    fn normal(&self, u: f32, v: f32) -> V3 {
        let (e, g) = (2e-3, 2e-3);
        let (u0, u1, v0, v1) = ((u - e).max(0.0), (u + e).min(2.0), (v - g).max(0.0), (v + g).min(1.0));
        let mut n = cross(sub(self.at(u, v1), self.at(u, v0)), sub(self.at(u1, v), self.at(u0, v)));
        if v > 0.9995 || u > 1.9995 { n[1] = 0.0; }
        unit(n)
    }
}

// ------------------------------------------------------------------ shapes, by how far outside them a place is
pub fn rect(x: f32, z: f32, r: [f32; 4], c: f32) -> f32 {
    let (qx, qz) = ((x - 0.5 * (r[0] + r[1])).abs() - 0.5 * (r[1] - r[0]) + c, (z - 0.5 * (r[2] + r[3])).abs() - 0.5 * (r[3] - r[2]) + c);
    (qx.max(0.0).powi(2) + qz.max(0.0).powi(2)).sqrt() + qx.max(qz).min(0.0) - c
}
pub fn poly(x: f32, z: f32, q: &[[f32; 2]]) -> f32 {
    let (mut d, mut s) = (f32::MAX, 1.0);
    for k in 0..q.len() { let (a, b) = (q[k], q[(k + 1) % q.len()]);
        let (ex, ez, wx, wz) = (b[0] - a[0], b[1] - a[1], x - a[0], z - a[1]);
        let t = ((wx * ex + wz * ez) / (ex * ex + ez * ez)).clamp(0.0, 1.0);
        d = d.min((wx - ex * t).powi(2) + (wz - ez * t).powi(2));
        if (a[1] <= z) != (b[1] <= z) && (x - a[0] < (z - a[1]) * ex / ez) { s = -s; }
    }
    s * d.sqrt()
}
/// an outline through its points, rounded (closed)
pub fn curve(q: &[[f32; 2]], n: usize) -> Vec<[f32; 2]> {
    let m = q.len(); let mut o = vec![];
    for i in 0..m { let g = |k: usize| q[(i + m + k - 1) % m]; let (a, b, c, d) = (g(0), g(1), g(2), g(3));
        for j in 0..n { let t = j as f32 / n as f32; o.push([0, 1].map(|k| 0.5 * (2.0 * b[k] + (c[k] - a[k]) * t + (2.0 * a[k] - 5.0 * b[k] + 4.0 * c[k] - d[k]) * t * t + (3.0 * b[k] - a[k] - 3.0 * c[k] + d[k]) * t * t * t))); } }
    o
}
const STRIPE: [[f32; 2]; 10] = [[0.0, 3.32], [16.4, 3.32], [17.7, 3.36], [18.44, 3.27], [19.09, 3.06], [19.64, 2.84], [20.13, 2.59], [20.45, 2.36], [20.8, 2.08], [21.2, 1.76]];
/// the same line round the nose, where the skin runs across: by the metres from its middle (`round`)
const SWEEP: [[f32; 2]; 11] = [[0.0, 1.75], [0.4, 1.76], [0.77, 1.80], [1.13, 1.89], [1.42, 2.03], [1.64, 2.25], [1.92, 2.59], [2.18, 2.84], [2.49, 3.06], [2.82, 3.27], [3.3, 3.37]];
const FOOT: [[f32; 2]; 8] = [[0.0, 1.02], [17.4, 1.02], [18.9, 1.02], [19.29, 0.985], [20.05, 0.84], [20.37, 0.75], [20.55, 0.69], [21.2, 0.68]];
pub const DOOR: [f32; 4] = [8.68, 10.08, 0.60, 3.02];
/// the cab's outer door (it swings in: part 12, doors.rs)
pub const CAB_DOOR: [f32; 4] = [18.11, 18.64, 1.44, 3.10];
pub const LAMPS: [[f32; 3]; 3] = [[0.84, 1.655, 0.052], [1.09, 1.675, 0.088], [1.44, 1.76, 0.115]];

/// the windscreen's shield on the nose (y, z) and the cab's side window (x, z)
pub fn shield() -> Vec<[f32; 2]> { curve(&[[0.0, 2.07], [0.28, 2.08], [0.57, 2.14], [0.78, 2.33], [0.92, 2.67], [1.02, 3.0], [1.07, 3.4], [1.0, 3.75], [0.78, 3.86], [0.42, 3.92], [0.0, 3.94], [-0.42, 3.92], [-0.78, 3.86], [-1.0, 3.75], [-1.07, 3.4], [-1.02, 3.0], [-0.92, 2.67], [-0.78, 2.33], [-0.57, 2.14], [-0.28, 2.08]], 4) }
pub fn cab_window() -> Vec<[f32; 2]> { curve(&[[18.89, 2.33], [18.95, 2.24], [19.34, 2.19], [19.50, 2.28], [19.66, 2.49], [19.75, 2.64], [19.62, 2.69], [19.28, 2.84], [18.93, 2.99], [18.89, 2.95]], 4) }

pub struct Side { pub panes: Vec<[f32; 4]>, bands: Vec<[f32; 4]> }
pub fn sides(red: bool, left: bool) -> Side {
    let mut panes = vec![[16.34, 16.81, 2.05, 2.95], [14.70, 15.80, 2.05, 2.95], [12.90, 14.01, 2.05, 2.95], [11.08, 12.19, 2.05, 2.95], [7.05, 8.18, 1.62, 2.72]];
    let mut bands = vec![[10.96, 16.93, 1.93, 3.07]];
    let blank = red && !left;                    // (the toilet: a blank panel in the band, two narrow panes past it)
    if blank { panes.extend([[3.44, 3.86, 1.62, 2.72], [2.90, 3.32, 1.62, 2.72], [0.95, 2.08, 1.86, 2.86]]); bands.extend([[2.78, 8.30, 1.50, 2.84], [0.83, 2.20, 1.74, 2.98]]); }
    else { panes.extend([[5.21, 6.34, 1.62, 2.72], [3.39, 4.52, 1.62, 2.72], [1.62, 2.75, 1.86, 2.86], [0.62, 1.11, 1.86, 2.86]]); bands.extend([[3.27, 8.30, 1.50, 2.84], [0.50, 2.87, 1.74, 2.98]]); }
    Side { panes, bands }
}

/// a car: (what is solid, what is glass). `level` 0 close by to 3 far off; at 2 and 3 its glass is painted on
pub fn car(red: bool, level: u32) -> (Solid, Solid) {
    let l = level.min(3) as usize;
    let (tol, edge) = ([0.004, 0.016, 0.05, 0.06][l], [0.004, 0.032, 0.07, 0.10][l]);
    let near = l < 2;
    let (mut s, mut g) = (Solid::new([22, 12, 6, 4][l]), Solid::new(12));
    let ring = curve(&[[0.0, 1.9], [0.28, 1.91], [0.68, 2.03], [0.99, 2.27], [1.25, 2.64], [1.34, 3.1], [1.3, 3.49], [0.93, 4.13], [0.7, 4.8], [-0.7, 4.8], [-0.93, 4.13], [-1.3, 3.49], [-1.34, 3.1], [-1.25, 2.64], [-0.99, 2.27], [-0.68, 2.03], [-0.28, 1.91]], 4);
    let shield = shield();
    let lamp = curve(&[[0.42, 1.68], [0.50, 1.61], [0.65, 1.55], [0.87, 1.53], [1.19, 1.53], [1.48, 1.58], [1.67, 1.64], [1.73, 1.74], [1.67, 1.88], [1.55, 1.98], [1.38, 1.94], [1.08, 1.82], [0.75, 1.735]], 4);
    let cabwin = cab_window();
    let arch = [[15.05, -1.0], [15.05, 0.86], [15.17, 0.97], [18.85, 0.97], [19.12, 0.92], [19.50, 0.66], [20.32, 0.40], [20.38, 0.3], [20.38, -1.0]];
    let maw = curve(&[[0.0, 1.52], [0.45, 1.51], [0.64, 1.46], [0.72, 1.2], [0.65, 0.88], [0.50, 0.83], [0.0, 0.83], [-0.50, 0.83], [-0.65, 0.88], [-0.72, 1.2], [-0.64, 1.46], [-0.45, 1.51]], 3);
    let joint = [[-9.0, -1.0], [-9.0, 0.93], [1.80, 0.93], [1.95, 0.80], [1.95, -1.0]];
    // (the nose's shapes are drawn on its front, the sides' on the side: each is far from what is on the other)
    let f_ring = |p: V3| if p[0] < 14.0 { 17.55 - p[0] } else { poly(p[1], p[2], &ring).max(17.32 - p[0]) };
    let f_shield = |p: V3| if p[0] < 14.0 { 17.6 - p[0] } else { poly(p[1], p[2], &shield).max(17.6 - p[0]) };
    let f_lamp = |p: V3| if p[0] < 19.0 { 1.0 + 19.0 - p[0] } else { poly(round(p), p[2], &lamp) };
    let f_foot = |p: V3| p[2] - line(&FOOT, p[0]);
    // (the stripe's two edges each on their own: along the straight body both are straight lines, and cost nothing there)
    // (round the nose it is followed by the way round, for x hardly changes there)
    let f_edge = |p: V3, k: f32| {
        let off = |t: &[[f32; 2]], x: f32, tilt: f32| { let (a, b) = (line(t, x - 0.05), line(t, x + 0.05)); let m = (b - a) * 10.0; (p[2] - 0.5 * (a + b)) / (m * m + (1.0 - m * tilt).powi(2)).sqrt() };
        let w = smooth(18.5, 19.4, p[0]);
        let (a, b) = (if w < 1.0 { off(&STRIPE, p[0], 0.0) } else { 0.0 }, if w > 0.0 { let v = Body::v_of(p[2]); let lean = 0.8 * (Body::row((v + 0.01).min(1.0))[0] - Body::row((v - 0.01).max(0.0))[0]) / (Body::row((v + 0.01).min(1.0))[1] - Body::row((v - 0.01).max(0.0))[1]); off(&SWEEP, round(p), lean) } else { 0.0 });
        k * (a + (b - a) * w) - if p[0] > 9.38 { 0.030 + 0.022 * smooth(1.75, 2.35, p[2]) } else { 0.03 } };
    let f_low = |p: V3| f_edge(p, -1.0); let f_high = |p: V3| f_edge(p, 1.0);
    let f_gap = |p: V3| if p[0] > 20.5 { 0.38 - p[1] } else { -9.0 };
    let f_void = |p: V3| { let f = if p[0] > 19.0 { 0.35 } else { 0.42 }; (p[2] - f).min(poly(p[0], p[2], &arch)).min(poly(p[0], p[2], &joint)) };
    let f_mouth = |p: V3| if p[0] < 20.0 { 21.0 - p[0] } else { poly(p[1], p[2], &maw) };
    let f_door = |p: V3| rect(p[0], p[2], DOOR, 0.05);
    let slots = |p: V3| rect(p[0], p[2], [8.90, 9.18, 1.45, 2.78], 0.12).min(rect(p[0], p[2], [9.58, 9.86, 1.45, 2.78], 0.12));
    let f_cab = |p: V3| if p[0] < 16.0 { 18.9 - p[0] } else { poly(p[0], p[2], &cabwin) };
    let f_cabdoor = |p: V3| rect(p[0], p[2], [18.21, 18.56, 2.53, 3.04], 0.10);
    let f_leaf = |p: V3| rect(p[0], p[2], CAB_DOOR, 0.07);
    let f_vent = |p: V3| rect(p[0], p[2], [6.75, 7.60, 2.96, 3.13], 0.01).min(rect(p[0], p[2], [12.2, 13.75, 0.52, 0.92], 0.02)).min(rect(p[0], p[2], [14.42, 14.54, 0.55, 0.88], 0.02)).min(rect(p[0], p[2], [11.72, 11.84, 0.55, 0.88], 0.02));
    let us: Vec<f32> = (0..=8).map(|k| k as f32 / 8.0).chain((1..=[10, 8, 8, 8][l]).map(|k| 1.0 + k as f32 / [10, 8, 8, 8][l] as f32)).collect();
    // (the lines along the car lie closer where the roof curves, so that no split is wanted there down its whole length)
    let n = ROWS.len() - 1; let vs: Vec<f32> = (0..n).flat_map(|r| { let m = if r >= 10 { [4, 3, 2, 1][l] } else if r < 3 { [3, 2, 1, 1][l] } else { 1 }; (0..m).map(move |k| (r as f32 + k as f32 / m as f32) / n as f32) }).chain([1.0]).collect();
    
    let body = Body;
    if near { let (a, b) = ([19.66, 3.46], [19.31, 3.72]); g.picture([[a[0], -0.76, a[1]], [a[0], 0.76, a[1]], [b[0], 0.76, b[1]], [b[0], -0.76, b[1]]], DISPLAY, [0, 0, 255, 64]);
        s.cuboid_at([1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [18.95, 0.0, 3.60], [-0.25, -0.80, -0.10], [0.26, 0.80, 0.08], 0.02, BLACK); }

    for left in [true, false] {
        let sd = sides(red, left);
        let f_pane = |p: V3| sd.panes.iter().fold(f32::MAX, |m, r| m.min(rect(p[0], p[2], *r, 0.09)));
        let f_band = |p: V3| sd.bands.iter().fold(f32::MAX, |m, r| m.min(rect(p[0], p[2], *r, 0.04)));
        let mut k = Skin::grid(&body, &us, &vs, WHITE);
        {
            let f_frame = |p: V3| f_pane(p) - 0.04;
            let mut sh: Vec<Shape> = vec![Box::new(f_shield), Box::new(f_low), Box::new(f_high), Box::new(f_foot), Box::new(f_void), Box::new(f_door), Box::new(f_pane), Box::new(f_cab)];
            if l < 3 { sh.extend([Box::new(f_ring) as Shape, Box::new(f_lamp), Box::new(f_band), Box::new(f_mouth)]); }
            if near { sh.extend([Box::new(|p: V3| if p[2] < 3.6 { 1.0 } else { rect(p[0], p[1], [17.75, 18.50, -0.52, 0.52], 0.06) }) as Shape, Box::new(|p: V3| if f_shield(p) > 0.05 { 1.0 } else { (p[2] - 3.39).abs() - 0.018 })]);
                sh.extend([Box::new(slots) as Shape, Box::new(f_cabdoor), Box::new(f_leaf), Box::new(f_frame), Box::new(f_vent)]);
                sh.extend(LAMPS.iter().map(|c| Box::new(move |p: V3| if p[0] < 19.0 { 9.0 } else { ((round(p) - c[0]).powi(2) + (p[2] - c[1]).powi(2)).sqrt() - c[2] - 0.012 }) as Shape)); }
            k.refine(&sh, tol, edge);
        }
        k.cut(&f_void, &[WHITE], VOID);
        k.cut(&f_foot, &[WHITE], SKIRT);
        if l < 3 { k.cut(&f_ring, &[WHITE], BEIGE); }
        k.cut(&|p| if p[2] < 3.6 { 1.0 } else { rect(p[0], p[1], [17.75, 18.50, -0.52, 0.52], 0.06) }, &[WHITE, BEIGE], BLACK);
        // the shield: its flag below, its screen above, the head's display under dark glass at the top
        k.cut(&f_shield, &[WHITE, BEIGE], FLAG_GREEN);
        k.cut(&|p| 2.30 - p[2], &[FLAG_GREEN], FLAG_GOLD); k.cut(&|p| 2.51 - p[2], &[FLAG_GOLD], FLAG_RED);
        k.cut(&|p| 2.68 - p[2], &[FLAG_RED], BLACK);
        k.cut(&|p| (f_shield(p) + 0.05).max(2.71 - p[2]).max(0.018 - (p[2] - 3.39).abs()), &[BLACK], SCREEN);
        k.cut(&f_low, &[WHITE], VOID - 1); k.cut(&|p| -f_high(p), &[VOID - 1], WHITE); k.cut(&|p| -f_gap(p), &[VOID - 1], WHITE); k.cut(&|_| -1.0, &[VOID - 1], END); k.cut(&|p| p[0] - 9.38, &[END], GOLD);
        if l < 3 { k.cut(&f_band, &[WHITE], BAND); k.cut(&f_lamp, &[WHITE, BEIGE], COVER); k.cut(&f_mouth, &[WHITE, SKIRT], VOID); }
        k.cut(&f_door, &[WHITE, SKIRT, GOLD, END], YELLOW);
        if near {
            k.cut(&|p| f_pane(p) - 0.04, &[WHITE, BAND], FRAME); k.cut(&|p| f_cab(p) - 0.035, &[WHITE, END], FRAME); k.cut(&|p| f_cabdoor(p) - 0.03, &[WHITE], FRAME);
            k.cut(&f_vent, &[WHITE, SKIRT], GRILLE);
        }
        k.cut(&f_pane, &[WHITE, BAND, FRAME], GLASS); k.cut(&f_cab, &[WHITE, FRAME, END], GLASS); if near { k.cut(&f_cabdoor, &[WHITE, FRAME], GLASS); for id in [WHITE, END, GOLD, SKIRT, FRAME, GLASS] { k.cut_part(&f_leaf, &[id], id, Some(12)); } }
        let gl = |c: u8| (GLASS..=COVER).contains(&c);
        if !near { k.lay(&mut s, &|t| t.id != VOID, 0.0, left); if l < 3 { mouth(&mut s, &k, left); } continue; }
        // the door's two leaves, 8 mm in, each with a slot of glass; the hole behind them stays when they go
        k.cut_part(&|p| 9.38 - p[0], &[YELLOW], YELLOW, Some(1)); k.cut_part(&|p| p[0] - 9.38, &[YELLOW], YELLOW, Some(2));
        k.cut(&|p| slots(p) - 0.035, &[YELLOW], RUBBER); k.cut(&slots, &[RUBBER], GLASS);
        if l == 0 { k.cut(&|p| -0.012 - f_door(p), &[YELLOW], RUBBER); k.cut(&|p| (p[0] - 9.38).abs() - 0.009, &[YELLOW], RUBBER); }
        k.lay(&mut s, &|t| t.part == 0 && t.id != VOID && !gl(t.id), 0.0, left);
        k.lay(&mut s, &|t| t.part > 0 && t.part < 12 && !gl(t.id), -0.008, left); k.lay(&mut s, &|t| t.part == 12 && !gl(t.id), -0.003, left);
        k.lay(&mut g, &|t| gl(t.id) && t.id != COVER && t.part == 0, -0.012, left); k.lay(&mut g, &|t| gl(t.id) && t.part > 0, -0.016, left); k.lay(&mut g, &|t| t.id == COVER, -0.002, left);
        let wall = |t: &crate::skin::Tri| t.part == 0 && !gl(t.id) && t.id != VOID;
        s.part = 0;
        let r = k.rim(&wall, Some(&|t| t.part == 0 && gl(t.id) && t.id != COVER)); k.lip(&mut s, &r, 0.0, -0.05, RUBBER, left);
        let r = k.rim(&wall, Some(&|t| t.part > 0 && t.part < 12)); k.lip(&mut s, &r, 0.0, -0.09, BLACK, left); let r = k.rim(&wall, Some(&|t| t.part == 12)); k.lip(&mut s, &r, 0.0, -0.09, RUBBER, left);
        { let r = k.rim(&|t| t.part == 12, Some(&|t| t.part == 0)); k.lip(&mut s, &r, -0.003, -0.053, RUBBER, left); }
        let r = k.rim(&|t| t.part > 0 && !gl(t.id), Some(&|t| t.part > 0 && gl(t.id))); k.lip(&mut s, &r, -0.008, -0.05, RUBBER, left);
        for (a, b) in [(1u8, 2u8), (2, 1)] { let r = k.rim(&|t| t.part == a, Some(&|t| t.part == b || t.part == 0)); k.lip(&mut s, &r, -0.008, -0.045, RUBBER, left); }
        let r = k.rim(&wall, Some(&|t| t.id == VOID)); let r: Vec<_> = r.into_iter().filter(|e| k.p[e.0 as usize][0] < 20.3).collect(); k.lip(&mut s, &r, 0.0, -0.06, IRON, left);
        // the lamps: a black tray behind the cover, three bowls with a glass each
        let r = k.rim(&wall, Some(&|t| t.id == COVER)); k.lip(&mut s, &r, 0.0, -0.09, BLACK, left);
        let mut tray = Skin { s: &body, uv: k.uv.clone(), p: k.p.clone(), t: k.t.iter().filter(|t| t.id == COVER).map(|t| crate::skin::Tri { id: BLACK, ..*t }).collect() };
        for c in LAMPS { tray.cut(&|p| ((round(p) - c[0]).powi(2) + (p[2] - c[1]).powi(2)).sqrt() - c[2] - 0.012, &[BLACK], VOID); }
        tray.lay(&mut s, &|t| t.id == BLACK, -0.05, left);
        for (n, c) in LAMPS.iter().enumerate() {
            let (mut lo, mut hi) = (0.0f32, 1.4f32); for _ in 0..20 { let m = 0.5 * (lo + hi); let q = Body::nose(m, c[1]); if round(Body::plain(q[0], q[1])) < c[0] { lo = m } else { hi = m } }
            let q = Body::nose(lo, c[1]); let (p, mut nn) = (body.at(q[0], q[1]), body.normal(q[0], q[1]));
            nn = unit([nn[0] + 0.7, nn[1], nn[2] * 0.3]);
            let m = |v: V3| if left { v } else { [v[0], -v[1], v[2]] };
            let (o, d) = (m(add(p, mul(nn, -0.045))), m(nn)); let w = c[2];
            s.lathe(add(o, mul(d, -0.09)), d, &[[0.0, 0.02], [0.02, w * 0.6], [0.05, w * 0.88], [0.09, w], [0.098, w + 0.012], [0.09, w + 0.018]], CHROME);
            s.lathe(add(o, mul(d, -0.085)), d, &[[0.03, w * 0.42], [0.045, w * 0.3], [0.05, 0.0]], if n == 0 { TAIL } else { LAMP });
        }
        mouth(&mut s, &k, left);
        dress(&mut s, &mut g, &body, left, &sd, l);
    }
    // the end by the joint, closed; the ring of the bellows on the green car alone
    let end: Vec<V3> = { let mut a: Vec<V3> = (0..=16).map(|k| body.at(0.0, Body::v_of(0.93) + (1.0 - Body::v_of(0.93)) * k as f32 / 16.0)).collect(); let b: Vec<V3> = a.iter().rev().skip(1).map(|p| [p[0], -p[1], p[2]]).collect(); a.extend(b); a };
    // (near, the way through between the cars is open: the end is a plate round it)
    if near { let mut end = end.clone(); for y in [-1.0f32, -0.7, -0.511, 0.0, 0.511, 0.7, 1.0] { end.push([X_END, y, 0.93]); } let b = s.count(); for p in &end { let (dy, dz) = (p[1], p[2] - 2.0); let k = (0.496 / dy.abs().max(1e-4)).min(1.04 / dz.abs().max(1e-4)); s.v(*p, [-1.0, 0.0, 0.0], KIT, [0, 0]); s.v([X_END, dy * k, 2.0 + dz * k], [-1.0, 0.0, 0.0], KIT, [0, 0]); }
        let n = end.len() as u32; for k in 0..n { let (a, c) = (b + k * 2, b + (k + 1) % n * 2); s.tri(a, a + 1, c + 1); s.tri(a, c + 1, c); } }
    else { let c = s.v([X_END, 0.0, 2.1], [-1.0, 0.0, 0.0], KIT, [0, 0]); let b = s.count(); for p in &end { s.v(*p, [-1.0, 0.0, 0.0], KIT, [0, 0]); } for k in 0..end.len() as u32 { s.tri(c, b + (k + 1) % end.len() as u32, b + k); } }
    if !red { let n = [14, 10, 4, 1][l]; let m = end.len();
        for k in 0..n { let x = |k: usize| (-X_END + 2.0 * X_END * k as f32 / n as f32, if k & 1 == 0 { 0.90 } else { 0.965 }); let (a, c) = (x(k), x(k + 1));
            for j in 0..m { let w = |x: (f32, f32), j: usize| { let p = end[j % m]; [x.0, p[1] * x.1, 2.1 + (p[2] - 2.1) * x.1] }; s.face(&[w(a, j), w(a, j + 1), w(c, j + 1), w(c, j)].map(|p| p), RUBBER); } } }
    { let n = s.p.len(); roof(&mut s, l); for z in s.p[n..].iter_mut().skip(2).step_by(3) { *z += 0.08; } }
    under(&mut s, l);
    // (the wall behind the cab, for the shell that casts: no sun comes through the saloon onto the desk)
    if l == 2 { s.face(&[[18.0, -1.3, 1.1], [18.0, 1.3, 1.1], [18.0, 1.3, 3.4], [18.0, 0.9, 3.8], [18.0, -0.9, 3.8], [18.0, -1.3, 3.4]], WALL); }
    if near { let n = s.p.len(); coupler(&mut s); for q in s.p[n..].chunks_mut(3) { q[0] -= 0.10; q[2] += 0.15; } }
    (s, g)
}

/// the coupler's opening: a dark box behind the rim
fn mouth(s: &mut Solid, k: &Skin, left: bool) {
    let r = k.rim(&|t| t.id == WHITE || t.id == SKIRT, Some(&|t| t.id == VOID));
    let r: Vec<_> = r.into_iter().filter(|e| k.p[e.0 as usize][0] > 20.3 && k.p[e.0 as usize][1] < 0.95 && k.p[e.0 as usize][2] > 0.65).collect();
    for (i, j, _) in r { let m = |v: V3| if left { v } else { [v[0], -v[1], v[2]] }; let (a, b) = (k.p[i as usize], k.p[j as usize]);
        let q = [a, [20.1, a[1], a[2]], [20.1, b[1], b[2]], b].map(m); let c = [20.6, 0.0, 1.1]; let n = cross(sub(q[1], q[0]), sub(q[2], q[0]));
        if dot(n, sub(c, q[0])) > 0.0 { s.face(&q, BLACK) } else { s.face(&[q[3], q[2], q[1], q[0]], BLACK) } }
    if left { s.face(&[[20.1, -0.95, 0.6], [20.1, 0.95, 0.6], [20.1, 0.95, 1.6], [20.1, -0.95, 1.6]], BLACK); }
}

/// what lies on a side: joints between panels, handrails, stickers, the wiper, the bracket at the bogie
fn dress(s: &mut Solid, g: &mut Solid, b: &Body, left: bool, sd: &Side, l: usize) {
    let m = |v: V3| if left { v } else { [v[0], -v[1], v[2]] };
    let put = |uv: [f32; 2], off: f32| add(b.at(uv[0], uv[1]), mul(b.normal(uv[0], uv[1]), off));
    // (a joint between panels is a picture of a line on a band 6 cm wide: the shader draws it as wide as it is, or as faint as so thin a line looks from
    // afar; the wider bars are solid)
    let strip = |s: &mut Solid, q: &[[f32; 2]], w: f32, id: u8| {
        let (uv, w) = if id == SEAM { ((w / 0.06 * 255.0) as u8, 0.06) } else { (0, w) };
        for k in 1..q.len() {
            let (pa, pb) = (put(q[k - 1], 0.0025), put(q[k], 0.0025)); let (na, nb) = (b.normal(q[k - 1][0], q[k - 1][1]), b.normal(q[k][0], q[k][1]));
            let t = unit(sub(pb, pa)); let (ca, cb) = (mul(unit(cross(na, t)), w * 0.5), mul(unit(cross(nb, t)), w * 0.5));
            let q = [add(pa, ca), sub(pa, ca), sub(pb, cb), add(pb, cb)].map(m); let (na, nb) = (m(na), m(nb));
            let c = [s.v(q[0], na, id, [0, uv]), s.v(q[1], na, id, [255, uv]), s.v(q[2], nb, id, [255, uv]), s.v(q[3], nb, id, [0, uv])];
            if dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), na) > 0.0 { s.tri(c[0], c[1], c[2]); s.tri(c[0], c[2], c[3]); } else { s.tri(c[0], c[2], c[1]); s.tri(c[0], c[3], c[2]); }
        }
    };
    let up = |x: f32, z0: f32, v1: f32| -> Vec<[f32; 2]> { let (a, n) = (Body::v_of(z0), 36); (0..=n).map(|k| { let v = a + (v1 - a) * k as f32 / n as f32; let z = Body::row(v)[1]; Body::side(x, z) }).collect() };
    let run = |pts: &[[f32; 2]]| -> Vec<[f32; 2]> { let mut o = vec![]; for w in pts.windows(2) { let n = (((w[1][0] - w[0][0]).hypot(w[1][1] - w[0][1])) / if w[0][0].max(w[1][0]) < 17.0 && w[0][1].max(w[1][1]) < 3.2 && w[0][1].min(w[1][1]) > 0.95 { 9.0 } else { 0.10 }).ceil().max(1.0) as usize; for k in 0..n { let t = k as f32 / n as f32; o.push(Body::side(w[0][0] + (w[1][0] - w[0][0]) * t, w[0][1] + (w[1][1] - w[0][1]) * t)); } } let e = pts[pts.len() - 1]; o.push(Body::side(e[0], e[1])); o };
    let boxed = |r: [f32; 4], c: f32| -> Vec<[f32; 2]> { let mut q = vec![]; for (cx, cz, a0) in [(r[1] - c, r[3] - c, 0.0), (r[0] + c, r[3] - c, 0.5), (r[0] + c, r[2] + c, 1.0), (r[1] - c, r[2] + c, 1.5)] { for j in 0..=3 { let a = PI * (a0 + j as f32 / 6.0); q.push([cx + c * a.cos(), cz + c * a.sin()]); } } q.push(q[0]); q };
    // the joint between the cab and the body, right over the roof (its top end is where the crown is there)
    strip(g, &up(17.32, 0.98, 0.997), 0.014, SEAM);
    { let c = CAB_DOOR; if l < 2 { g.part = 12; } strip(g, &run(&boxed([c[0] + 0.004, c[1] - 0.004, c[2] + 0.004, c[3] - 0.004], 0.07)), 0.013, SEAM); g.part = 0; }
    if l == 0 {
        for r in [[17.44, 17.92, 1.02, 2.20], [10.35, 10.55, 1.25, 1.62], [19.65, 19.86, 0.95, 1.17]] { strip(g, &run(&boxed(r, 0.02)), 0.006, SEAM); }
        strip(g, &run(&[[20.70, 2.01], [20.55, 2.13], [20.33, 1.85], [20.48, 1.73], [20.70, 2.01]]), 0.006, SEAM);
        // the block's own panel, the skirt's foot
        strip(g, &run(&[[20.55, 1.53], [20.36, 1.55], [20.20, 1.50], [20.10, 1.40], [20.06, 1.25], [20.04, 1.0]]), 0.009, SEAM);
        { let q: Vec<[f32; 2]> = (0..=14).map(|k| Body::nose(1.05 * k as f32 / 14.0, 0.47)).collect(); strip(g, &q, 0.006, SEAM); }
        for (z0, z1) in [(1.97, 2.09), (1.58, 1.74)] { for k in 0..4 { let z = z0 + (z1 - z0) * k as f32 / 3.0; strip(g, &run(&[[17.52, z], [17.84, z]]), 0.012, SEAM); } }
        for x in [15.1, 11.95, 10.4, 7.6, 5.0, 2.2] { let z = line(&FOOT, x); strip(g, &run(&[[x, 0.43], [x, z]]), 0.007, SEAM); }
        strip(s, &run(&[[8.4, 3.08], [10.36, 3.08]]), 0.02, FRAME);
        // the panes' upper lights open: a bar across each
        for r in &sd.panes { let z = r[2] + (r[3] - r[2]) * 0.68; strip(s, &run(&[[r[0], z], [r[1], z]]), 0.034, FRAME); }
        for z in [0.98, 1.10, 1.22] { let q: Vec<[f32; 2]> = (0..=6).map(|k| Body::nose(0.68 + 0.06 * k as f32, z)).collect(); strip(g, &q, 0.008, SEAM); }
    }
    // slats over the engine's grille
    if l < 2 { for k in 0..24 { let x = 12.255 + 0.0625 * k as f32; let q = run(&[[x, 0.54], [x, 0.90]]); strip(s, &q, 0.036, SKIRT); } for k in 0..3 { strip(s, &run(&[[6.77, 3.0 + 0.045 * k as f32], [7.58, 3.0 + 0.045 * k as f32]]), 0.012, FRAME); } }
    // handrails by the cab's door
    for x in [18.03, 18.72] { let (z0, z1) = (1.21, 2.63); let (a, z) = (put(Body::side(x, z0), 0.0), put(Body::side(x, z1), 0.0)); let o = |p: V3, d: f32| m([p[0], p[1] + d, p[2]]);
        s.tube(&[o(a, 0.0), o(a, 0.055), o(z, 0.055), o(z, 0.0)], 0.016, KIT); s.lathe(o(a, 0.0), m([0.0, 1.0, 0.0]), &[[0.0, 0.03], [0.012, 0.03], [0.012, 0.0]], RUBBER); s.lathe(o(z, 0.0), m([0.0, 1.0, 0.0]), &[[0.0, 0.03], [0.012, 0.03], [0.012, 0.0]], RUBBER); }
    s.part = 12; { let p = put(Body::side(18.20, 1.50), 0.0); s.cuboid(m([p[0], p[1], p[2]]).map(|v| v - 0.02), m([p[0] + 0.06, p[1], p[2] + 0.12]).map(|v| v + 0.02), 0.01, BLACK); }
    // its lever and lock; the button in the front leaf of the passengers' door, the lamp over it
    if l < 2 { let out = m([0.0, 1.0, 0.0]); let at = |x: f32, z: f32, o: f32| m(put(Body::side(x, z), o));
        s.lathe(at(18.565, 1.86, -0.003), out, &[[0.0, 0.028], [0.010, 0.026], [0.012, 0.012], [0.045, 0.011], [0.045, 0.0]], KIT); s.tube(&[at(18.565, 1.86, 0.040), at(18.52, 1.858, 0.043), at(18.43, 1.855, 0.040)], 0.0095, KIT); s.lathe(at(18.565, 1.76, -0.003), out, &[[0.0, 0.015], [0.006, 0.014], [0.006, 0.0]], KIT);
        s.part = 2; s.lathe(at(9.285, 1.74, -0.009), out, &[[0.0, 0.040], [0.009, 0.038], [0.011, 0.031]], KIT); s.lathe(at(9.285, 1.74, -0.009), out, &[[0.010, 0.031], [0.013, 0.030], [0.013, 0.022]], BUTTON); s.lathe(at(9.285, 1.74, -0.009), out, &[[0.013, 0.022], [0.010, 0.0]], FLAG_GREEN);
        s.part = 0; let (a, b) = (at(9.31, 3.052, 0.0), at(9.45, 3.052, 0.0)); s.cuboid([a[0], a[1].min(b[1]) - 0.006, 3.040], [b[0], a[1].max(b[1]) + 0.012, 3.064], 0.004, WARN); }
    s.part = 0;
    // the step under the door, the bracket that carries the body on its bogie
    let w = 1.41; let y = |v: f32| if left { v } else { -v };
    s.cuboid([8.72, y(w - 0.02).min(y(w + 0.07)), 0.52], [10.04, y(w - 0.02).max(y(w + 0.07)), 0.565], 0.01, KIT);
    let br = [[16.92, 1.02], [16.92, 0.93], [17.08, 0.84], [17.16, 0.60], [17.20, 0.40], [17.32, 0.40], [17.39, 0.62], [17.42, 1.02]]; s.plate(&br, y(1.40), y(1.46), WHITE);
    if l == 0 { for k in 0..8 { let (x, z) = (17.34 - 0.1 * (k % 4) as f32, 0.90 + 0.07 * (k / 4) as f32); if x > 17.09 || z > 0.95 { s.rod([x, y(1.455), z], [x, y(1.468), z], 0.014, IRON); } } }
    let jb = [[0.30, 0.98], [0.34, 0.62], [0.46, 0.44], [0.60, 0.44], [0.66, 0.62], [0.74, 0.98]]; s.plate(&jb, y(1.34), y(1.42), WHITE);
    // stickers: the numbers of the picture's cells are src/rail/pesaMarks.ts's
    let stick = |s: &mut Solid, x: f32, z: f32, w: f32, h: f32, c: [u8; 4], id: u8| {
        // (read from outside: on the left side the cab is to the reader's left)
        let (x0, x1) = if left { (x + w * 0.5, x - w * 0.5) } else { (x - w * 0.5, x + w * 0.5) }; let z0 = z - h * 0.5;
        let n = if x > 17.0 && w > 0.2 { 5 } else { 1 };
        for k in 0..n { let (a, e) = (k as f32 / n as f32, (k + 1) as f32 / n as f32); let u = |t: f32| (c[0] as f32 + (c[2] as f32 - c[0] as f32) * t).round() as u8; let (xa, xe) = (x0 + (x1 - x0) * a, x0 + (x1 - x0) * e);
            s.picture([[xa, z0], [xe, z0], [xe, z0 + h], [xa, z0 + h]].map(|q| m(put(Body::side(q[0], q[1]), 0.003))), id, [u(a), c[1], u(e), c[3]]); }
    };
    stick(g, 19.63, 1.375, 0.50, 0.25, [0, 66, 64, 95], STICKER);                    // pesa
    stick(g, 18.74, 2.93, 0.09, 0.14, [64, 66, 80, 95], STICKER);             // 2
    for x in [10.36, 8.42] { stick(g, x, 2.25, 0.10, 0.16, [64, 66, 80, 95], STICKER); }
    stick(g, 17.70, 1.30, 0.16, 0.16, [96, 65, 128, 95], STICKER);                   // danger
    stick(g, 6.0, 1.22, 1.5, 0.19, [0, 98, 255, 126], STICKER);                      // the number and the brakes
    if left {
        // on the nose: the number, the star and the bars; the display's words
        let front = |s: &mut Solid, y0: f32, y1: f32, z0: f32, z1: f32, c: [u8; 4], id: u8, n: usize| for r in 0..4 { for k in 0..n {
            let (z0, z1) = (z0 + (z1 - z0) * r as f32 / 4.0, z0 + (z1 - z0) * (r + 1) as f32 / 4.0); let w = |t: usize| (c[3] as f32 + (c[1] as f32 - c[3] as f32) * t as f32 / 4.0).round() as u8; let (v0, v1) = (w(r), w(r + 1));
            // (seen from ahead its right hand is the car's left... y runs to the reader's right)
            let f = |t: f32| y0 + (y1 - y0) * t; let (a, e) = (f(k as f32 / n as f32), f((k + 1) as f32 / n as f32));
            let u = |t: f32| (c[0] as f32 + (c[2] as f32 - c[0] as f32) * t).round() as u8;
            let q = [[a, z0], [e, z0], [e, z1], [a, z1]].map(|q| { let uv = Body::nose(q[0].abs(), q[1]); let p = put(uv, 0.003); [p[0], p[1] * q[0].signum(), p[2]] });
            s.picture(q, id, [u(k as f32 / n as f32), v1, u((k + 1) as f32 / n as f32), v0]);
        } };
        front(g, -0.29, 0.29, 1.918, 2.066, [128, 67, 192, 95], STICKER, 4);
        front(g, -0.125, 0.125, 2.305, 2.505, [192, 65, 224, 97], STICKER, 2);
        for d in [-1.0f32, 1.0] { front(g, d * 0.52 - 0.15, d * 0.52 + 0.15, 2.325, 2.485, if d > 0.0 { [225, 66, 254, 96] } else { [254, 66, 225, 96] }, STICKER, 2); }
        // the wipers: each two arms and a blade
        let on = |y: f32, z: f32, o: f32| { let uv = Body::nose(y.abs(), z); let p = put(uv, o); [p[0], p[1] * if y < 0.0 { -1.0 } else { 1.0 }, p[2]] };
        // (parts 10 and 11: the page swings them over the glass, src/rail/pesa.ts)
        for (w, (y0, z0, y1, z1, b0, b1)) in [(0.62f32, 2.69f32, 0.55f32, 3.06f32, [0.55f32, 2.74f32], [0.50f32, 3.31f32]), (0.08, 2.69, 0.36, 2.98, [0.08, 2.76], [0.44, 3.14])].into_iter().enumerate() { s.part = 10 + w as u8;
            s.lathe(on(y0, z0, 0.0), b.normal(Body::nose(y0.abs(), z0)[0], Body::v_of(z0)).map(|v| v), &[[0.0, 0.035], [0.04, 0.03], [0.05, 0.0]], RUBBER);
            let along = |a: [f32; 2], c: [f32; 2], o: f32| (0..=8).map(|k| { let t = k as f32 / 8.0; on(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, o) }).collect::<Vec<_>>();
            s.tube(&along([y0, z0], [y1, z1], 0.05), 0.010, RUBBER); s.tube(&along(b0, b1, 0.030), 0.012, RUBBER); s.tube(&along([y0 - 0.05, z0 + 0.02], [y1 - 0.04, z1 - 0.03], 0.05), 0.007, RUBBER);
        } s.part = 0;
    }
}

fn roof(s: &mut Solid, l: usize) {
    let c = |s: &mut Solid, x0: f32, x1: f32, w: f32, z0: f32, z1: f32, id: u8| s.cuboid([x0, -w, z0], [x1, w, z1], 0.035, id);
    // the cowl behind the cab, the radiators and their fans, the air conditioner with its two banks of louvres, the exhausts
    c(s, 14.35, 15.20, 0.80, 3.80, 4.10, WHITE); c(s, 15.35, 16.15, 0.80, 3.80, 4.10, WHITE);
    c(s, 10.9, 13.9, 0.82, 3.80, 4.15, WHITE);
    if l < 3 { c(s, 6.4, 7.5, 0.5, 3.86, 4.10, KIT); c(s, 2.0, 3.1, 0.42, 3.86, 4.08, KIT); }
    if l > 1 { return; }
    for x in [14.78, 15.75] { s.lathe([x, 0.0, 4.10], [0.0, 0.0, 1.0], &[[0.0, 0.33], [0.05, 0.33], [0.05, 0.29], [0.0, 0.29]], KIT); s.lathe([x, 0.0, 4.105], [0.0, 0.0, 1.0], &[[0.0, 0.29], [0.004, 0.0]], GRILLE);
        if l == 0 { for k in 0..4 { let a = PI * k as f32 / 4.0; let d = [0.3 * a.cos(), 0.3 * a.sin()]; s.tube(&[[x - d[0], -d[1], 4.135], [x + d[0], d[1], 4.135]], 0.006, KIT); } } }
    for (x0, x1) in [(11.05, 12.25), (12.55, 13.75)] { s.cuboid([x0, -0.7, 4.145], [x1, 0.7, 4.154], 0.0, GRILLE);
        if l == 0 { for k in 0..11 { let y = -0.65 + 0.13 * k as f32; s.cuboid_at([1.0, 0.0, 0.0], unit([0.0, 1.0, 0.7]), unit([0.0, -0.7, 1.0]), [0.0, y, 4.165], [x0 + 0.02, -0.035, -0.004], [x1 - 0.02, 0.035, 0.004], 0.0, KIT); } } }
    for y in [-0.55, 0.55] { s.tube(&[[16.42, y, 3.80], [16.42, y, 4.03], [16.36, y, 4.10], [16.24, y, 4.12]], 0.055, CAST); }
    // domes, cable runs, aerials and a rail each side
    for (x, y) in [(9.7, 0.35), (8.6, -0.35), (5.3, 0.3), (4.3, -0.3), (1.2, 0.35)] { s.lathe([x, y, 3.9], [0.0, 0.0, 1.0], &[[0.0, 0.13], [0.09, 0.13], [0.15, 0.10], [0.18, 0.0]], KIT); }
    for y in [-0.78f32, 0.78] { s.tube(&[[1.0, y, 3.92], [10.6, y, 3.92]], 0.018, KIT); if l == 0 { for k in 0..9 { let x = 1.2 + 1.15 * k as f32; s.cuboid([x, y - 0.03, 3.84], [x + 0.05, y + 0.03, 3.915], 0.0, KIT); } } }
    s.plate(&[[10.2, 3.93], [10.42, 3.93], [10.30, 4.2], [10.24, 4.2]], -0.012, 0.012, WHITE);
}

fn under(s: &mut Solid, l: usize) {
    // the underframe: low between the bogies, high over them; the engine, its gearbox, tanks and boxes between the skirts
    s.cuboid([2.0, -1.33, 0.44], [10.9, 1.33, 0.60], 0.0, IRON); s.cuboid([0.3, -1.36, 0.93], [3.0, 1.36, 0.99], 0.0, IRON); s.cuboid([10.9, -1.36, 0.98], [19.0, 1.36, 1.10], 0.0, IRON);
    s.cuboid([10.8, -1.25, 0.38], [14.9, 1.25, 1.0], 0.04, IRON); s.cuboid([19.45, -0.72, 0.46], [20.3, 0.72, 0.70], 0.03, IRON);
    if l > 1 { return; }
    s.lathe([14.95, -0.9, 0.72], [0.0, 1.0, 0.0], &[[0.0, 0.0], [0.0, 0.14], [0.05, 0.17], [1.75, 0.17], [1.8, 0.14], [1.8, 0.0]], IRON);
    s.rod([4.2, -0.95, 0.36], [6.4, -0.95, 0.36], 0.13, IRON); s.rod([4.2, 0.95, 0.36], [6.4, 0.95, 0.36], 0.13, IRON);
    if l == 0 { for y in [-1.2f32, 1.2] { s.tube(&[[18.3, y, 0.97], [18.5, y * 1.03, 0.80], [18.9, y * 1.02, 0.78], [19.1, y, 0.9]], 0.02, RUBBER); s.cuboid([18.45, y - 0.09, 0.62], [18.85, y + 0.09, 0.97], 0.02, IRON);
        // the guard before the first wheels
        s.cuboid([19.3, y * 0.62 - 0.05, 0.12], [19.36, y * 0.62 + 0.05, 0.6], 0.01, IRON); } }
}

/// the head of the coupler: its plate with cone and cup, the electric head over it, hoses
fn coupler(s: &mut Solid) {
    s.rod([20.1, 0.0, 0.93], [21.62, 0.0, 0.93], 0.075, IRON); s.lathe([21.2, 0.0, 0.93], [1.0, 0.0, 0.0], &[[0.0, 0.075], [0.0, 0.13], [0.16, 0.13], [0.16, 0.075]], CAST);
    s.cuboid([21.58, -0.20, 0.75], [21.85, 0.20, 1.07], 0.02, KIT);
    s.lathe([21.85, -0.10, 0.92], [1.0, 0.0, 0.0], &[[0.0, 0.10], [0.012, 0.10], [0.012, 0.09], [0.04, 0.078], [0.07, 0.055], [0.07, 0.0]], KIT); s.cuboid([21.90, -0.13, 0.89], [21.955, -0.07, 0.95], 0.01, CAST);
    for y in [-0.17f32, 0.17] { for z in [0.79f32, 1.03] { s.rod([21.85, y, z], [21.862, y, z], 0.016, CAST); } } s.rod([21.85, 0.10, 0.92], [21.90, 0.10, 0.92], 0.02, CAST);
    s.lathe([21.852, 0.10, 0.92], [1.0, 0.0, 0.0], &[[0.0, 0.095], [0.0, 0.0]], BLACK); s.lathe([21.85, 0.10, 0.92], [1.0, 0.0, 0.0], &[[0.0, 0.10], [0.012, 0.10], [0.012, 0.088], [-0.02, 0.085]], CAST);
    s.cuboid([21.56, -0.27, 1.09], [21.8, 0.27, 1.20], 0.025, BLACK); s.tube(&[[21.80, 0.12, 0.73], [21.82, -0.16, 0.72], [21.82, -0.20, 0.69], [21.82, -0.20, 0.58]], 0.015, IRON);
    for y in [-0.26f32, 0.26] { s.cuboid([21.56, y - 0.02, 0.84], [21.70, y + 0.02, 1.10], 0.008, IRON); s.tube(&[[21.6, y, 0.98], [21.42, y * 1.3, 0.86], [21.2, y * 1.45, 0.82], [20.6, y * 1.7, 0.98], [20.1, y * 1.9, 1.15]], 0.026, RUBBER); s.tube(&[[21.6, y, 1.1], [21.35, y * 1.1, 1.06], [20.9, y * 1.2, 1.16], [20.1, y * 1.5, 1.25]], 0.016, RUBBER); }
    s.tube(&[[21.62, 0.23, 0.86], [21.66, 0.32, 0.72], [21.5, 0.36, 0.7]], 0.011, FLAG_RED); s.lathe([20.7, 0.0, 0.93], [1.0, 0.0, 0.0], &[[0.0, 0.075], [0.0, 0.15], [0.10, 0.16], [0.30, 0.16], [0.36, 0.11], [0.36, 0.075]], IRON); s.cuboid([20.35, -0.62, 0.60], [20.6, 0.62, 0.72], 0.01, IRON); for y in [-0.55f32, -0.35, 0.35, 0.55] { s.rod([20.15, y, 1.20], [20.50, y, 1.20], 0.03, CAST); s.lathe([20.50, y, 1.20], [1.0, 0.0, 0.0], &[[0.0, 0.03], [0.0, 0.05], [0.05, 0.05], [0.05, 0.0]], if y < 0.0 { YELLOW } else { FLAG_RED }); }
    s.cuboid([21.4, 0.05, 1.08], [21.44, 0.09, 1.16], 0.0, YELLOW);
}

/// a bogie on its middle: under a cab (driven, 2.1 m between its axles) or under the joint (2.6 m, my estimate: the 847's is 2.9)
pub fn bogie(joint: bool, level: u32) -> Solid {
    let l = level.min(3) as usize; let a = if joint { AXLE_J } else { AXLE };
    let mut s = Solid::new([22, 12, 6, 4][l]);
    const G: f32 = 0.7175;
    for (k, x) in [a, -a].into_iter().enumerate() {
        s.part = if joint { 5 } else { 3 } + k as u8;
        for d in [-1.0f32, 1.0] {
            let o = [x, d * (G - 0.032), R]; let ax = [0.0, d, 0.0];
            if l > 1 { s.lathe(o, ax, &[[0.0, 0.0], [0.0, R + 0.028], [0.135, R - 0.004], [0.135, 0.0]], CAST); continue; }
            // flange, tread, rim, a web dished to the hub
            s.lathe(o, ax, &[[0.0, R - 0.05], [0.0, R + 0.02], [0.012, R + 0.028], [0.022, R + 0.022], [0.034, R + 0.002]], CAST); s.lathe(o, ax, &[[0.034, R + 0.002], [0.133, R - 0.004]], TREAD);
            s.lathe(o, ax, &[[0.133, R - 0.004], [0.133, R - 0.055], [0.10, R - 0.065], [0.075, 0.20], [0.10, 0.12], [0.15, 0.11], [0.15, 0.0]], CAST); s.lathe(o, ax, &[[0.0, 0.0], [-0.02, 0.11], [0.03, 0.13], [0.04, R - 0.065], [0.0, R - 0.05]], CAST);
            // the brake's disc bolted to the web
            s.lathe(add(o, [0.0, d * 0.082, 0.0]), ax, &[[0.0, 0.31], [0.03, 0.31], [0.03, 0.185], [0.0, 0.185]], TREAD); s.bolts(add(o, [0.0, d * 0.112, 0.0]), d * 0.012, 0.205, 9, 0.012, IRON);
        }
        s.rod([x, -G, R], [x, G, R], 0.085, IRON);
        s.part = 0;
        if l < 2 { if !joint { s.lathe([x, -0.22, R], [0.0, 1.0, 0.0], &[[0.0, 0.0], [0.0, 0.2], [0.06, 0.25], [0.36, 0.25], [0.42, 0.18], [0.42, 0.0]], IRON); }
            for d in [-1.0f32, 1.0] { // the brake's caliper, the axle's box and its cover
                s.cuboid([x - 0.12 - 0.36 * x.signum(), d * 0.86 - 0.07, R - 0.1], [x + 0.12 - 0.36 * x.signum(), d * 0.86 + 0.07, R + 0.12], 0.02, IRON);
                s.lathe([x, d * 0.88, R], [0.0, d, 0.0], &[[0.0, 0.15], [0.22, 0.15], [0.25, 0.12], [0.25, 0.085], [0.30, 0.08], [0.30, 0.0]], IRON); s.bolts([x, d * 1.13, R], d * 0.015, 0.10, 6, 0.012, KIT);
                s.lathe([x, d * 1.182, R], [0.0, d, 0.0], &[[0.0, 0.05], [0.006, 0.05], [0.006, 0.0]], KIT);
            } }
    }
    for d in [-1.0f32, 1.0] {
        let (y0, y1) = (d * 0.95, d * 1.09);
        let half: Vec<[f32; 2]> = if joint { vec![[0.62, 0.30], [0.80, 0.42], [a - 0.38, 0.66], [a - 0.1, 0.66], [a + 0.1, 0.70], [a + 0.48, 0.70], [a + 0.52, 0.78], [a + 0.46, 0.83], [a - 0.15, 0.83], [0.70, 0.62]] }
            else { vec![[0.42, 0.30], [0.56, 0.38], [0.66, 0.62], [0.86, 0.70], [a + 0.36, 0.68], [a + 0.44, 0.74], [a + 0.42, 0.84], [a - 0.05, 0.90], [0.62, 0.72]] };
        let mut q = half.clone(); q.extend(half.iter().rev().map(|p| [-p[0], p[1]]));
        s.plate(&q, y0, y1, IRON);
        if l > 1 { continue; }
        for x in [a, -a] { let e = x.signum();
            if joint { s.spring([x + e * 0.34, d * 1.02, 0.36], 0.34, 0.095, 0.018, 4.0, IRON); s.cuboid([x + e * 0.34 - 0.13, d * 1.02 - 0.12, 0.31], [x + e * 0.34 + 0.13, d * 1.02 + 0.12, 0.36], 0.02, IRON);
                s.plate(&[[x - 0.16, 0.30], [x + 0.16, 0.30], [x + 0.16, 0.46], [x - 0.16, 0.46]].map(|p| p), d * 0.90, d * 1.08, IRON); s.cuboid([x.min(x + e * 0.42), d * 0.98 - 0.05, 0.28], [x.max(x + e * 0.42), d * 0.98 + 0.05, 0.36], 0.02, IRON); }
            else { s.spring([x, d * 1.02, 0.535], 0.165, 0.10, 0.018, 2.5, RUBBER); s.cuboid([x - 0.14, d * 1.02 - 0.13, 0.50], [x + 0.14, d * 1.02 + 0.13, 0.54], 0.015, IRON); let q = [[x, d * 1.0, R], [x - e * 0.24, d * 1.0, 0.36], [x - e * 0.5, d * 1.02, 0.42]]; s.tube(&q, 0.055, IRON); }
            // a damper standing by the box: rod above, body below
            let dx = x + e * if joint { 0.52 } else { 0.30 }; s.rod([dx, d * 1.15, 0.30], [dx, d * 1.15, 0.58], 0.036, IRON); s.rod([dx, d * 1.15, 0.58], [dx, d * 1.15, 0.80], 0.022, KIT); s.rod([dx, d * 1.09, 0.32], [dx, d * 1.19, 0.32], 0.03, CAST); s.rod([dx, d * 1.06, 0.79], [dx, d * 1.19, 0.79], 0.03, CAST);
        }
        // the air spring the body rides on
        let n = if joint { 2 } else { 1 };
        for k in 0..n { let x = if joint { if k == 0 { 0.42 } else { -0.42 } } else { 0.0 }; let w = if joint { 0.27 } else { 0.31 }; let z = if joint { 0.62 } else { 0.73 };
            let mut pr = vec![[0.0, w * 0.72]]; for (c, h) in [(0.075f32, 0.07f32), (0.19, 0.06)] { for j in 0..=6 { let t = PI * j as f32 / 6.0; pr.push([c - h * t.cos(), w * 0.84 + w * 0.16 * t.sin()]); } } pr.push([0.27, w * 0.7]); pr.push([0.27, 0.0]);
            s.lathe([x, d * 1.0, z], [0.0, 0.0, 1.0], &pr, RUBBER); }
        // the magnetic brake over the rail
        if !joint { s.cuboid([-0.52, d * 0.76 - 0.055, 0.075], [0.52, d * 0.76 + 0.055, 0.19], 0.012, KIT); s.cuboid([-0.50, d * 0.76 - 0.04, 0.05], [0.50, d * 0.76 + 0.04, 0.075], 0.0, CAST); for x in [-0.36f32, 0.36] { s.cuboid([x - 0.04, d * 0.80 - 0.04, 0.19], [x + 0.04, d * 0.95 + 0.04, 0.32], 0.01, IRON); } }
        // the long dampers from the frame to each car; the short one across
        if joint { for e in [-1.0f32, 1.0] { s.rod([e * 0.62, d * 1.16, 0.50], [e * 1.05, d * 1.17, 0.60], 0.042, KIT); s.rod([e * 1.05, d * 1.17, 0.60], [e * 1.62, d * 1.17, 0.73], 0.03, KIT); s.cuboid([e * 1.62 - 0.05, d * 1.05 - 0.02, 0.68], [e * 1.62 + 0.05, d * 1.17 + 0.05, 0.79], 0.01, IRON); } }
        else { s.rod([0.16, d * 1.18, 0.52], [0.62, d * 1.19, 0.57], 0.045, KIT); s.rod([0.62, d * 1.19, 0.57], [1.05, d * 1.19, 0.62], 0.03, KIT); s.cuboid([0.08, d * 1.10 - 0.06, 0.45], [0.18, d * 1.16 + 0.07, 0.60], 0.012, IRON); }
        if l == 0 { for x in [-a, a] { let e = x.signum(); s.tube(&[[x + e * 0.02, d * 1.17, R], [x + e * 0.1, d * 1.24, 0.5], [x + e * 0.02, d * 1.2, 0.72], [x - e * 0.25, d * 1.12, 0.80]], 0.011, RUBBER); } }
        // sand's pipe ahead of the first wheels
        if !joint && l == 0 { s.tube(&[[1.62, d * 0.95, 0.72], [1.60, d * 0.85, 0.35], [1.50, d * 0.76, 0.10]], 0.018, IRON); }
    }
    s.cuboid([-0.28, -0.98, 0.36], [0.28, 0.98, 0.62], 0.04, IRON);
    if l < 2 { for x in [-(a + 0.40), a + 0.40] { s.rod([x, -0.95, 0.76], [x, 0.95, 0.76], 0.045, IRON); } if !joint { s.cuboid([0.3, -0.3, 0.28], [0.85, 0.3, 0.6], 0.05, IRON); s.rod([0.0, 0.1, 0.5], [1.8, 0.1, 0.62], 0.05, CAST); } }
    let _ = TAU;
    s
}

#[cfg(test)]
mod tests {
    use super::*;
    /// nothing leaves the train's own space, no corner is not a number, no triangle repeats a corner, and each level is lighter than the last
    #[test]
    fn levels() {
        for red in [false, true] { let mut last = usize::MAX; for l in 0..4 {
            let (s, g) = car(red, l); let n = (s.i.len() + g.i.len()) / 3; { let mut by = std::collections::BTreeMap::new(); for t in s.i.chunks(3) { *by.entry(s.a[t[0] as usize * 4]).or_insert(0) += 1; } if l < 2 { println!("  level {l} by paint {by:?}"); } } if l == 0 { let mut h = std::collections::BTreeMap::new(); for t in s.i.chunks(3) { let o = t[0] as usize; if s.a[o * 4] == 0 { *h.entry(((s.p[o * 3] / 2.0) as i32, (s.p[o * 3 + 2] * 2.0) as i32)).or_insert(0) += 1; } } println!("  white {{(x/2, z*2): n}} {h:?}"); } println!("car red={red} level {l}: {n} triangles ({} glass), {} corners", g.i.len() / 3, s.p.len() / 3 + g.p.len() / 3);
            for m in [&s, &g] { check(m, -0.3, 22.1, 1.56, 4.5); }
            assert!(n < last); last = n;
        } }
        for j in [false, true] { let mut last = usize::MAX; for l in 0..4 { let s = bogie(j, l); let n = s.i.len() / 3; println!("bogie joint={j} level {l}: {n} triangles"); check(&s, -2.1, 2.1, 1.35, 1.1); assert!(n < last || l == 3); last = n; } }
    }
    fn check(s: &Solid, x0: f32, x1: f32, y: f32, z: f32) {
        for p in s.p.chunks(3) { assert!(p.iter().all(|v| v.is_finite()), "{p:?}"); assert!(p[0] > x0 && p[0] < x1 && p[1].abs() < y && p[2] < z && p[2] > -0.03, "{p:?}"); }
        for n in s.n.chunks(3) { let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt(); assert!((l - 1.0).abs() < 1e-3, "{n:?}"); }
        for t in s.i.chunks(3) { assert!(t[0] != t[1] && t[1] != t[2] && t[2] != t[0]); }
    }
    /// each triangle faces the way its corners' normals do (a face turned inside out is lit from behind)
    #[test]
    fn faces() {
        let all = [car(false, 0).0, car(false, 0).1, car(true, 1).0, bogie(false, 0), bogie(true, 0)];
        for (k, s) in all.iter().enumerate() { let (mut bad, mut by) = (0, std::collections::BTreeMap::new());
            for t in s.i.chunks(3) { let p = |q: u32| { let o = q as usize * 3; [s.p[o], s.p[o + 1], s.p[o + 2]] }; let n = |q: u32| { let o = q as usize * 3; [s.n[o], s.n[o + 1], s.n[o + 2]] };
                let g = cross(sub(p(t[1]), p(t[0])), sub(p(t[2]), p(t[0]))); if dot(g, g).sqrt() < 1e-7 { continue; }
                if dot(unit(g), add(n(t[0]), add(n(t[1]), n(t[2])))) < 0.0 { bad += 1; if bad % 60 == 1 { println!("  {:?} paint {} n {:?} g {:?}", p(t[0]), s.a[t[0] as usize * 4], n(t[0]), unit(g)); } *by.entry(s.a[t[0] as usize * 4]).or_insert(0) += 1; } }
            println!("solid {k}: {bad} of {} turned, by paint {by:?}", s.i.len() / 3); assert!(bad * 500 < s.i.len() / 3); }
    }
}
