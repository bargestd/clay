//! A pose finished in its person's body worker, in Rust: src/human/finish.ts's PoseFinisher, bit for bit (Kobina,
//! 13 Dec 2026: "rust/wasm from TS is very important to me. Migrate all we can"). Adam's own maths, ported as they are
//! and nothing changed or approximated: the placed shoes' press (src/human/wardrobe/shoes/shoe.ts: shoeMaps, pressFeet,
//! footHide and all they call), the base layer's shape (src/human/baseLayer.ts: BaseLayerShape, shapeOver) and the
//! skin's bounds (finish.ts bounds).
//!
//! One `PoseFinish` a person: its set-ups given once (the shoes' press and the layer's shape, as flat arrays: the TS
//! wrapper src/human/finishWasm.ts flattens them), then a `finish` a pose, which presses the skin in place in its own
//! buffer and fills its own outputs (the shoes' hide mask, the layer's shape, the bounds), read through views on wasm
//! memory. Every buffer is made at set-up: nothing is allocated per pose.
//!
//! Bit for bit with the TypeScript (checked over the street-life playground's recorded poses), its traps kept:
//! - JavaScript's numbers are doubles: every sum and product here is f64, in the TypeScript's order, and rounded to
//!   f32 exactly where the TypeScript stores into a Float32Array (`as f32`: round to nearest even, as a store does);
//! - Math.hypot is V8's (src/builtins/math.tq MathHypot: scaled by the largest, a compensated sum), not
//!   sqrt(x² + y² + z²), which differs from it in a third of cases; Math.min and Math.max carry a NaN and put −0
//!   below +0; Math.round rounds a half up (V8's Float64Round); `x ** 2` is `x * x` in V8 (fdlibm's pow);
//! - a read past an array, or at a NaN index, is undefined there and NaN here (`rd32`, `rd64`): it compares false and
//!   spreads through a sum as undefined does;
//! - Map and Set orders: the layer's neighbours in the order each was first met (the sums run in it); the drape's
//!   columns in the order first met, then a stable sort (V8's TimSort is stable, so any stable order is the same one);
//!   `deeper` applied in the order first set;
//! - comparisons written as the TypeScript writes them (`!(a < b)` is not `a >= b` when a NaN is there, and the hide
//!   maps hold ±Infinity where the shoe has no surface).
//! No transcendental function runs per pose: the shoe's turns (rotX/Y/Z: cos, sin) are the fit's, made on the page.

use std::collections::HashMap;

use wasm_bindgen::prelude::*;

/// the hide maps' cells a side (shoe.ts HIDE_N), and a map's cells
const HIDE_N: f64 = 64.0;
const NN: f64 = 4096.0;
/// the measures' stations along a shoe (shoe.ts STATIONS)
const STATIONS: f64 = 40.0;
/// the street bones (src/npc/pose.ts B)
const B_SHIN_L: f64 = 12.0;
const B_FOOT_L: f64 = 13.0;
const B_SHIN_R: f64 = 15.0;
const B_FOOT_R: f64 = 16.0;
/// how far under a point over a heel's collar its wall is looked for (m), and the part of the way in it is drawn
/// (shoe.ts OVER_COLLAR)
const OVER_COLLAR: [(f64, f64); 3] = [(0.003, 1.0), (0.006, 0.7), (0.01, 0.4)];
/// a steep heel's skin drawn at its throat (shoe.ts THROAT_RING)
const THROAT_UNDER: f64 = 0.006;
const THROAT_FROM: f64 = 0.28;
const THROAT_TO: f64 = 0.6;

// ---- JavaScript's number semantics

/// Math.min of two
#[inline(always)]
fn jmin(a: f64, b: f64) -> f64 {
    if a < b {
        a
    } else if b < a {
        b
    } else if a == b {
        if a == 0.0 && (a.is_sign_negative() || b.is_sign_negative()) {
            -0.0
        } else {
            a
        }
    } else {
        f64::NAN
    }
}
/// Math.max of two
#[inline(always)]
fn jmax(a: f64, b: f64) -> f64 {
    if a > b {
        a
    } else if b > a {
        b
    } else if a == b {
        if a == 0.0 && !(a.is_sign_negative() && b.is_sign_negative()) {
            0.0
        } else {
            a
        }
    } else {
        f64::NAN
    }
}
/// Math.round (V8's Float64Round: up from a half)
#[inline(always)]
fn jround(x: f64) -> f64 {
    let c = x.ceil();
    if c - 0.5 <= x {
        c
    } else {
        c - 1.0
    }
}
/// a number's truth (`!x` false): not 0, −0 or NaN
#[inline(always)]
pub(crate) fn truthy(x: f64) -> bool {
    x != 0.0 && !x.is_nan()
}
/// V8's Math.hypot (src/builtins/math.tq MathHypot), its arguments' absolute values given (`nan`: one of them NaN)
#[inline(always)]
fn hypot_of(abs: &[f64], nan: bool) -> f64 {
    let mut max = 0.0;
    for &a in abs {
        if a > max {
            max = a;
        }
    }
    if max == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if max == 0.0 {
        return 0.0;
    }
    // (Kahan summation, each normalised to the largest)
    let mut sum = 0.0;
    let mut compensation = 0.0;
    for &a in abs {
        let n = a / max;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * max
}
#[inline(always)]
fn hypot2(a: f64, b: f64) -> f64 {
    let nan = a.is_nan() || b.is_nan();
    // (a NaN's place holds 0 there, the array zeroed)
    let z = |x: f64| if x.is_nan() { 0.0 } else { x.abs() };
    hypot_of(&[z(a), z(b)], nan)
}
#[inline(always)]
pub(crate) fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    let nan = a.is_nan() || b.is_nan() || c.is_nan();
    let z = |x: f64| if x.is_nan() { 0.0 } else { x.abs() };
    hypot_of(&[z(a), z(b), z(c)], nan)
}
/// `Math.hypot(...) || 1`
#[inline(always)]
fn len_or1(a: f64, b: f64, c: f64) -> f64 {
    let l = hypot3(a, b, c);
    if truthy(l) {
        l
    } else {
        1.0
    }
}
/// a typed array's element at a number (undefined, NaN here, past its end or at a NaN). The indices here are whole
/// numbers or NaN by construction (floors, rounds, counts)
#[inline(always)]
fn rd32(a: &[f32], i: f64) -> f64 {
    if i >= 0.0 && i < a.len() as f64 {
        a[i as usize] as f64
    } else {
        f64::NAN
    }
}
#[inline(always)]
fn rd64(a: &[f64], i: f64) -> f64 {
    if i >= 0.0 && i < a.len() as f64 {
        a[i as usize]
    } else {
        f64::NAN
    }
}
/// a Map's key for a number: SameValueZero (−0 is +0, every NaN one key)
#[inline(always)]
fn fkey(x: f64) -> u64 {
    if x == 0.0 {
        0
    } else if x.is_nan() {
        0x7ff8_0000_0000_0000
    } else {
        x.to_bits()
    }
}

// ---- matrices (by columns, f64: shoe.ts's M4)
type M4 = [f64; 16];
const I4: M4 = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];

fn mul(a: &M4, b: &M4) -> M4 {
    let mut o = [0.0; 16];
    for c in 0..4 {
        for r in 0..4 {
            let mut s = 0.0;
            for k in 0..4 {
                s += a[k * 4 + r] * b[c * 4 + k];
            }
            o[c * 4 + r] = s;
        }
    }
    o
}
#[inline(always)]
fn apply(m: &M4, x: f64, y: f64, z: f64) -> [f64; 3] {
    [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    ]
}
fn invert(m: &M4) -> M4 {
    let (a, b, c, d, e, f, g, h, i) = (m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]);
    let aa = e * i - f * h;
    let bc = -(d * i - f * g);
    let cc = d * h - e * g;
    let det = a * aa + b * bc + c * cc;
    let k = 1.0 / det;
    let mut o = [0.0; 16];
    o[0] = aa * k;
    o[4] = -(b * i - c * h) * k;
    o[8] = (b * f - c * e) * k;
    o[1] = bc * k;
    o[5] = (a * i - c * g) * k;
    o[9] = -(a * f - c * d) * k;
    o[2] = cc * k;
    o[6] = -(a * h - b * g) * k;
    o[10] = (a * e - b * d) * k;
    let t = [m[12], m[13], m[14]];
    o[12] = -(o[0] * t[0] + o[4] * t[1] + o[8] * t[2]);
    o[13] = -(o[1] * t[0] + o[5] * t[1] + o[9] * t[2]);
    o[14] = -(o[2] * t[0] + o[6] * t[1] + o[10] * t[2]);
    o[15] = 1.0;
    o
}
/// a 3 × 4 matrix by rows at `o` (shoe.ts fromRows)
fn from_rows(r: &[f32], o: f64) -> M4 {
    let mut m = I4;
    for i in 0..3 {
        for j in 0..4 {
            m[j * 4 + i] = rd32(r, o + (i * 4) as f64 + j as f64);
        }
    }
    m
}
fn blend(a: &M4, b: &M4, t: f64) -> M4 {
    let mut o = [0.0; 16];
    for i in 0..16 {
        o[i] = a[i] + t * (b[i] - a[i]);
    }
    o
}
#[inline(always)]
fn read3(p: &[f32], v: usize) -> [f64; 3] {
    [p[3 * v] as f64, p[3 * v + 1] as f64, p[3 * v + 2] as f64]
}
#[inline(always)]
fn write3(p: &mut [f32], v: usize, q: [f64; 3]) {
    p[3 * v] = q[0] as f32;
    p[3 * v + 1] = q[1] as f32;
    p[3 * v + 2] = q[2] as f32;
}

// ---- the shoe's measures and hide maps (shoe.ts)

/// ShoeMeasures, what the press reads of it: `back` and `front` None where null
struct Measures {
    size: [f64; 3],
    insole: Vec<f64>,
    inner_width: Vec<f64>,
    inner_mid: Vec<f64>,
    inner_top: Vec<f64>,
    back: Option<f64>,
    front: Option<f64>,
}

/// insoleAt(m, z) ?? 0 (every caller per pose reads it so)
#[inline(always)]
fn insole0(m: &Measures, z: f64) -> f64 {
    let l = m.size[2];
    let u = (z / l) * STATIONS - 0.5;
    let i0 = jmax(0.0, jmin(STATIONS - 1.0, u.floor()));
    let i1 = jmin(STATIONS - 1.0, i0 + 1.0);
    let t = jmax(0.0, jmin(1.0, u - i0));
    let a = rd64(&m.insole, i0);
    let b = rd64(&m.insole, i1);
    if a < 0.0 && b < 0.0 {
        return 0.0;
    }
    if a < 0.0 {
        return b;
    }
    if b < 0.0 {
        return a;
    }
    a + (b - a) * t
}
#[inline(always)]
fn station_of(m: &Measures, z: f64) -> f64 {
    jmax(0.0, jmin(STATIONS - 1.0, jround((z / m.size[2]) * STATIONS - 0.5)))
}
#[inline(always)]
fn box45(m: &Measures, z: f64) -> bool {
    match m.front {
        Some(f) => f > 0.8 * m.size[2] && z > 0.55 * m.size[2],
        None => false,
    }
}
fn over_instep(m: &Measures) -> bool {
    let front = match (m.back, m.front) {
        (Some(_), Some(f)) => f,
        _ => return false,
    };
    let first = m.inner_top.iter().position(|&y| y >= 0.0).map_or(-1.0, |p| p as f64);
    let last = station_of(m, jmin(front, 0.9 * m.size[2])) - 1.0;
    if first < 0.0 || first > station_of(m, 0.55 * m.size[2]) {
        return false;
    }
    let mut i = first;
    while i <= last {
        if rd64(&m.inner_top, i) < 0.0 {
            return false;
        }
        i += 1.0;
    }
    true
}
fn steep(m: &Measures) -> bool {
    m.back.is_some() && m.front.is_some() && insole0(m, 0.15 * m.size[2]) - insole0(m, 0.75 * m.size[2]) > 0.4 * m.size[2]
}

/// a side's hide maps and their box: lo x y z, hi x y z
struct Hide<'a> {
    h: &'a [f32],
    b: &'a [f64; 6],
}
#[inline(always)]
fn cell(u: f64, lo: f64, hi: f64) -> f64 {
    let i = (((u - lo) / (hi - lo)) * HIDE_N).floor();
    if i < 0.0 || i >= HIDE_N {
        -1.0
    } else {
        i
    }
}
impl Hide<'_> {
    #[inline(always)]
    fn at(&self, i: f64) -> f64 {
        rd32(self.h, i)
    }
    #[inline(always)]
    fn cx(&self, u: f64) -> f64 {
        cell(u, self.b[0], self.b[3])
    }
    #[inline(always)]
    fn cy(&self, u: f64) -> f64 {
        cell(u, self.b[1], self.b[4])
    }
    #[inline(always)]
    fn cz(&self, u: f64) -> f64 {
        cell(u, self.b[2], self.b[5])
    }
}

/// shoe.ts inside
fn inside(s: &Hide, q: &[f64; 3], tol: f64, tol_up: f64) -> bool {
    let ix = s.cx(q[0]);
    let iz = s.cz(q[2]);
    if ix < 0.0 || iz < 0.0 {
        return false;
    }
    let down = s.at(ix * HIDE_N + iz);
    let up = s.at(NN + ix * HIDE_N + iz);
    if !(down < q[1] + tol) || !(up > q[1] - tol_up) {
        return false;
    }
    let y = jmin(q[1], up - 1e-4);
    let iy = s.cy(y);
    if iy < 0.0 {
        return false;
    }
    if !(s.at(2.0 * NN + iy * HIDE_N + iz) > q[0] - tol) || !(s.at(3.0 * NN + iy * HIDE_N + iz) < q[0] + tol) {
        return false;
    }
    if !(s.at(4.0 * NN + ix * HIDE_N + iy) > q[2] - tol) || !(s.at(5.0 * NN + ix * HIDE_N + iy) < q[2] + tol) {
        return false;
    }
    true
}
/// shoe.ts covered
fn covered(s: &Hide, m: &Measures, q: &[f64; 3]) -> bool {
    let ix = s.cx(q[0]);
    let iz = s.cz(q[2]);
    ix >= 0.0 && iz >= 0.0 && s.at(NN + ix * HIDE_N + iz) - insole0(m, q[2]) > 0.012
}
/// shoe.ts press
#[allow(clippy::too_many_arguments)]
fn press(s: &Hide, m: &Measures, q: &mut [f64; 3], margin: f64, reach: f64, far: f64, one: bool) -> bool {
    let ix = s.cx(q[0]);
    let iz = s.cz(q[2]);
    if ix < 0.0 || iz < 0.0 {
        return false;
    }
    let mut moved = false;
    let up = s.at(NN + ix * HIDE_N + iz);
    let ins = insole0(m, q[2]);
    let b45 = box45(m, q[2]);
    if up - ins > 0.012 && q[1] > up - margin && q[1] < up + (if b45 { far } else { reach }) {
        q[1] = up - margin;
        moved = true;
    }
    press_sides(s, m, q, margin, reach, far, one) || moved
}
/// shoe.ts pressSides
#[allow(clippy::too_many_arguments)]
fn press_sides(s: &Hide, m: &Measures, q: &mut [f64; 3], margin: f64, reach: f64, far: f64, one: bool) -> bool {
    let iz = s.cz(q[2]);
    if iz < 0.0 {
        return false;
    }
    let mut moved = false;
    let b45 = box45(m, q[2]);
    let iy = s.cy(q[1]);
    if iy < 0.0 {
        return moved;
    }
    let px = s.at(2.0 * NN + iy * HIDE_N + iz);
    let nx = s.at(3.0 * NN + iy * HIDE_N + iz);
    if px > nx {
        let at = station_of(m, q[2]);
        let wide = rd64(&m.inner_width, at);
        let c = rd64(&m.inner_mid, at);
        let lone = one && q[2] > 0.2 * m.size[2];
        let mid = if lone && px < c {
            f64::INFINITY
        } else if lone && nx > c {
            f64::NEG_INFINITY
        } else {
            (px + nx) / 2.0
        };
        let own = |d: f64| if b45 && wide > 0.0 && d > 0.3 * wide { far } else { reach };
        if q[0] > mid && q[0] > px - margin && q[0] < px + own(px - c) {
            q[0] = px - margin;
            moved = true;
        } else if q[0] < mid && q[0] < nx + margin && q[0] > nx - own(c - nx) {
            q[0] = nx + margin;
            moved = true;
        }
    }
    let jx = s.cx(q[0]);
    if jx < 0.0 {
        return moved;
    }
    let pz = s.at(4.0 * NN + jx * HIDE_N + iy);
    let nz = s.at(5.0 * NN + jx * HIDE_N + iy);
    if let Some(front) = m.front {
        if q[2] > front && q[2] > pz - margin && q[2] < pz + reach {
            q[2] = pz - margin;
            moved = true;
        }
    }
    if m.back.is_some() && q[2] < 0.3 * m.size[2] && q[2] < nz + margin && q[2] > nz - reach {
        q[2] = nz + margin;
        moved = true;
    }
    moved
}
/// shoe.ts pressRound
fn press_round(s: &Hide, m: &Measures, q: &mut [f64; 3], margin: f64, reach: f64) -> bool {
    let iy = s.cy(q[1]);
    let z0 = 0.25 * m.size[2];
    if iy < 0.0 {
        return false;
    }
    let dx = rd64(&m.inner_mid, station_of(m, z0)) - q[0];
    let dz = z0 - q[2];
    let l = hypot2(dx, dz);
    let mut t = reach / 24.0;
    while t <= jmin(reach, l) {
        let x = q[0] + (dx / l) * t;
        let z = q[2] + (dz / l) * t;
        let ix = s.cx(x);
        let iz = s.cz(z);
        if !(ix < 0.0 || iz < 0.0) {
            let px = s.at(2.0 * NN + iy * HIDE_N + iz);
            let nx = s.at(3.0 * NN + iy * HIDE_N + iz);
            let nz = s.at(5.0 * NN + ix * HIDE_N + iy);
            if !(!(px > nx) || x > px - margin || x < nx + margin || !(z > nz + margin)) {
                q[0] = x;
                q[2] = z;
                return true;
            }
        }
        t += reach / 24.0;
    }
    false
}

// ---- the placed shoes' press on a pose (shoe.ts ShoePress, shoeMaps, pressFeet, footHide)

struct Shaft {
    b: [M4; 2],
    w: [Vec<f32>; 2],
    deep: [Vec<u8>; 2],
}
struct Shoes {
    feet: [Vec<u32>; 2],
    legs: [Vec<u32>; 2],
    tri: Vec<u32>,
    /// the full rig's feet and lower shins (−1: not in it): foot L, foot R, shin L, shin R
    full: [f64; 4],
    from_rest: Vec<f32>,
    b: [M4; 2],
    shaft: Option<Shaft>,
    moves: [Vec<f32>; 2],
    scale: f64,
    hide: [Vec<f32>; 2],
    boxes: [[f64; 6]; 2],
    m: Measures,
    /// overInstep(m) and steep(m), the same every pose
    instep: bool,
    heel: bool,
    // (footHide's own, kept: each pose's flags, cleared after for the legs' vertices alone)
    flag: Vec<u8>,
    shown: Vec<u8>,
    at: Vec<i32>,
    ring: Vec<u8>,
    mask: Vec<u32>,
    deeper: Vec<[f64; 3]>,
    in_deeper: Vec<u8>,
    deeper_order: Vec<u32>,
}

impl Shoes {
    /// shoe.ts shoeMaps: each foot's map to the pose, each shoe's placement on it (W), its shaft's on the shin (V)
    fn maps(&self, street: &[f32], bones: &[f32]) -> ([M4; 2], [M4; 2], Option<[M4; 2]>) {
        let f = [self.full[0], self.full[1]];
        let s = [self.full[2], self.full[3]];
        let fr = &self.from_rest;
        let full_map = |i: f64, b: f64| mul(&from_rows(bones, 12.0 * i), &from_rows(fr, 12.0 * b));
        let bone_map = |b: f64| mul(&from_rows(street, 12.0 * b), &from_rows(fr, 12.0 * b));
        let ff = if f[0] >= 0.0 && f[1] >= 0.0 { [full_map(f[0], B_FOOT_L), full_map(f[1], B_FOOT_R)] } else { [bone_map(B_FOOT_L), bone_map(B_FOOT_R)] };
        let w = [mul(&ff[0], &self.b[0]), mul(&ff[1], &self.b[1])];
        let v = self.shaft.as_ref().map(|sh| {
            let g = if s[0] >= 0.0 && s[1] >= 0.0 { [full_map(s[0], B_SHIN_L), full_map(s[1], B_SHIN_R)] } else { [bone_map(B_SHIN_L), bone_map(B_SHIN_R)] };
            [mul(&g[0], &sh.b[0]), mul(&g[1], &sh.b[1])]
        });
        (ff, w, v)
    }

    /// shoe.ts pressFeet: the feet squeezed, then footHide
    fn press_feet(&mut self, pos: &mut [f32], f: &[M4; 2], w: &[M4; 2], v: Option<&[M4; 2]>) {
        for k in 0..2 {
            let r = &f[k];
            let mv = &self.moves[k];
            let vs = &self.feet[k];
            for (i, &vv) in vs.iter().enumerate() {
                let v = vv as usize;
                let d0 = rd32(mv, (3 * i) as f64);
                let d1 = rd32(mv, (3 * i + 1) as f64);
                let d2 = rd32(mv, (3 * i + 2) as f64);
                if !truthy(d0) && !truthy(d1) && !truthy(d2) {
                    continue;
                }
                pos[3 * v] = (pos[3 * v] as f64 + (r[0] * d0 + r[4] * d1 + r[8] * d2)) as f32;
                pos[3 * v + 1] = (pos[3 * v + 1] as f64 + (r[1] * d0 + r[5] * d1 + r[9] * d2)) as f32;
                pos[3 * v + 2] = (pos[3 * v + 2] as f64 + (r[2] * d0 + r[6] * d1 + r[10] * d2)) as f32;
            }
        }
        self.foot_hide(pos, w, v);
    }

    /// shoe.ts footHide, pressed, its feet the legs (pressFeet's call), into `mask`
    fn foot_hide(&mut self, posed: &mut [f32], mm: &[M4; 2], vv: Option<&[M4; 2]>) {
        let triangles = self.tri.len() / 3;
        let m = &self.m;
        let size2 = m.size[2];
        let (instep, heel, scale) = (self.instep, self.heel, self.scale);
        let bend = match (vv, &self.shaft) {
            (Some(v), Some(sh)) => Some((v, sh)),
            _ => None,
        };
        let tri = &self.tri;
        let flag = &mut self.flag;
        let shown = &mut self.shown;
        let at = &mut self.at;
        let ring = &mut self.ring;
        let deeper = &mut self.deeper;
        let in_deeper = &mut self.in_deeper;
        let order = &mut self.deeper_order;
        for k in 0..2 {
            let inv0 = invert(&mm[k]);
            let vs = &self.legs[k];
            let s = Hide { h: &self.hide[k], b: &self.boxes[k] };
            let inv1 = match bend {
                Some((v, _)) => invert(&v[k]),
                None => inv0,
            };
            // (a vertex's placement and its inverse: on the foot, on the shin, or between by its weight)
            let of = |i: usize| -> (M4, M4) {
                let w = match bend {
                    Some((_, sh)) => rd32(&sh.w[k], i as f64),
                    None => 0.0,
                };
                if w <= 0.0 {
                    (mm[k], inv0)
                } else if w >= 1.0 {
                    (bend.unwrap().0[k], inv1)
                } else {
                    let mk = blend(&mm[k], &bend.unwrap().0[k], w);
                    let inv = invert(&mk);
                    (mk, inv)
                }
            };
            let deep_at = |i: usize| -> bool {
                match bend {
                    Some((_, sh)) => sh.deep[k].get(i).is_some_and(|&d| d != 0),
                    None => false,
                }
            };
            for (i, &vu) in vs.iter().enumerate() {
                let (mk, inv) = of(i);
                let v = vu as usize;
                let p = read3(posed, v);
                let mut q = apply(&inv, p[0], p[1], p[2]);
                if press(&s, m, &mut q, (if heel { 0.002 } else { 0.0015 }) / scale, 0.008 / scale, 0.015 / scale, heel) {
                    write3(posed, v, apply(&mk, q[0], q[1], q[2]));
                } else if heel && q[2] < 0.6 * size2 {
                    // (a heel's collar: the skin just over its edge and out of the wall below it, drawn in a part of the way)
                    for (down, part) in OVER_COLLAR {
                        let mut pp = [q[0], q[1] - down / scale, q[2]];
                        if !press_sides(&s, m, &mut pp, 0.0015 / scale, 0.008 / scale, 0.008 / scale, true)
                            && !(q[2] < 0.2 * size2 && press_round(&s, m, &mut pp, 0.0015 / scale, 0.012 / scale))
                        {
                            continue;
                        }
                        q[0] += part * (pp[0] - q[0]);
                        if q[2] < 0.2 * size2 {
                            q[2] += part * (pp[2] - q[2]);
                        }
                        write3(posed, v, apply(&mk, q[0], q[1], q[2]));
                        break;
                    }
                }
                if deep_at(i) || inside(&s, &q, 0.003 / scale, (if heel { 0.004 } else { 0.006 }) / scale) {
                    flag[v] = 1;
                }
                at[v] = i as i32;
            }
            if !(instep || heel) {
                continue;
            }
            // (the throat: a triangle from the skin seen over it to the skin hidden in the shoe, its hidden corner taken
            // deeper until the triangle's side passes inside the edge)
            let own = |x: usize, atx: &[i32]| -> bool {
                let a = atx[x];
                a >= 0 && (a as usize) < vs.len() && vs[a as usize] as usize == x
            };
            order.clear();
            for t in 0..triangles {
                let n = flag[tri[3 * t] as usize] + flag[tri[3 * t + 1] as usize] + flag[tri[3 * t + 2] as usize];
                if n == 1 || n == 2 {
                    for e in 0..6 {
                        let o = tri[3 * t + (e % 3)] as usize;
                        let h = tri[3 * t + ((e + if e < 3 { 1 } else { 2 }) % 3)] as usize;
                        if flag[o] != 0 || flag[h] == 0 || at[h] < 0 || at[o] < 0 || !own(h, &at[..]) || !own(o, &at[..]) || deep_at(at[h] as usize) {
                            continue;
                        }
                        let (_, inv) = of(at[h] as usize);
                        let pa = read3(posed, o);
                        let pb = read3(posed, h);
                        let a = apply(&inv, pa[0], pa[1], pa[2]);
                        let b = apply(&inv, pb[0], pb[1], pb[2]);
                        for f in [0.3, 0.5, 0.7, 0.85] {
                            let mut q = [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])];
                            let was = q;
                            let behind = q[2] < (if heel { 0.8 } else { 0.35 }) * size2;
                            let most = (if heel && q[2] > 0.6 * size2 {
                                0.004
                            } else if heel && q[2] < 0.2 * size2 {
                                0.01
                            } else {
                                0.012
                            }) / scale;
                            let skip = if behind {
                                !heel || {
                                    let mut c = q;
                                    !press_sides(&s, m, &mut c, 0.0, 0.008 / scale, 0.008 / scale, true)
                                } || !press_sides(&s, m, &mut q, 0.003 / scale, 0.008 / scale, 0.008 / scale, true)
                            } else {
                                !instep || !covered(&s, m, &q) || !press(&s, m, &mut q, 0.0015 / scale, 0.008 / scale, 0.008 / scale, false)
                            };
                            if skip {
                                continue;
                            }
                            if in_deeper[h] == 0 {
                                in_deeper[h] = 1;
                                deeper[h] = [0.0; 3];
                                order.push(h as u32);
                            }
                            let d = &mut deeper[h];
                            let cs: &[usize] = if behind {
                                if q[2] < 0.2 * size2 {
                                    &[0, 2]
                                } else {
                                    &[0]
                                }
                            } else {
                                &[0, 1]
                            };
                            for &c in cs {
                                let by = jmax(-most, jmin(most, (q[c] - was[c]) / f));
                                if by.abs() > d[c].abs() {
                                    d[c] = by;
                                }
                            }
                            if behind && q[2] > 0.2 * size2 && q[2] < 0.6 * size2 {
                                shown[h] = 1;
                            }
                        }
                    }
                }
            }
            for &vu in order.iter() {
                let v = vu as usize;
                let d = deeper[v];
                in_deeper[v] = 0;
                let (mk, inv) = of(at[v] as usize);
                let p = read3(posed, v);
                let q = apply(&inv, p[0], p[1], p[2]);
                write3(posed, v, apply(&mk, q[0] + d[0], q[1] + d[1], q[2] + d[2]));
            }
            if heel {
                for t in 0..triangles {
                    let c = [tri[3 * t] as usize, tri[3 * t + 1] as usize, tri[3 * t + 2] as usize];
                    if flag[c[0]] == 0 || flag[c[1]] == 0 || flag[c[2]] == 0 {
                        continue;
                    }
                    if c.iter().any(|&v| shown[v] != 0 || !own(v, &at[..])) {
                        continue;
                    }
                    let mut p = [[0.0; 3]; 3];
                    for j in 0..3 {
                        let (_, inv) = of(at[c[j]] as usize);
                        let x = read3(posed, c[j]);
                        p[j] = apply(&inv, x[0], x[1], x[2]);
                    }
                    let z = (p[0][2] + p[1][2] + p[2][2]) / 3.0 / size2;
                    if z < THROAT_FROM || z > THROAT_TO {
                        continue;
                    }
                    for w in [[0.5, 0.5, 0.0], [0.0, 0.5, 0.5], [0.5, 0.0, 0.5], [1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0]] {
                        let pt = [
                            w[0] * p[0][0] + w[1] * p[1][0] + w[2] * p[2][0],
                            w[0] * p[0][1] + w[1] * p[1][1] + w[2] * p[2][1],
                            w[0] * p[0][2] + w[1] * p[1][2] + w[2] * p[2][2],
                        ];
                        if inside(&s, &pt, 0.003 / scale, -THROAT_UNDER / scale) {
                            continue;
                        }
                        ring[t] = 1;
                        break;
                    }
                }
            }
        }
        // (the mask: a bit a triangle wholly inside, but at a heel's throat's edge and round a corner taken deeper)
        let mask = &mut self.mask;
        mask.fill(0);
        for t in 0..triangles {
            let (a, b, c) = (tri[3 * t] as usize, tri[3 * t + 1] as usize, tri[3 * t + 2] as usize);
            let in3 = |v: usize| flag[v] != 0 && shown[v] == 0;
            if in3(a) && in3(b) && in3(c) && ring[t] == 0 {
                mask[t >> 5] |= 1u32 << (t & 31);
            }
            ring[t] = 0;
        }
        // (cleared for the next pose: only the legs' vertices were touched)
        for vs in &self.legs {
            for &v in vs {
                flag[v as usize] = 0;
                shown[v as usize] = 0;
                at[v as usize] = -1;
            }
        }
    }
}

// ---- the layer's shape (baseLayer.ts BaseLayerShape)

/// a fixed-size open-addressed table from a number's key (fkey) to a slot, emptied by a generation: no allocation once
/// made, the cost of a Map's lookups in the TypeScript
struct Table {
    keys: Vec<u64>,
    vals: Vec<u32>,
    stamp: Vec<u32>,
    gen: u32,
    mask: usize,
}
impl Table {
    fn new(n: usize) -> Table {
        let cap = (2 * n + 16).next_power_of_two();
        Table { keys: vec![0; cap], vals: vec![0; cap], stamp: vec![0; cap], gen: 1, mask: cap - 1 }
    }
    fn clear(&mut self) {
        self.gen = self.gen.wrapping_add(1);
        if self.gen == 0 {
            self.stamp.fill(0);
            self.gen = 1;
        }
    }
    #[inline(always)]
    fn home(&self, k: u64) -> usize {
        ((k ^ (k >> 29)).wrapping_mul(0x9e37_79b9_7f4a_7c15) >> 40) as usize & self.mask
    }
    #[inline(always)]
    fn get(&self, k: u64) -> Option<u32> {
        let mut i = self.home(k);
        loop {
            if self.stamp[i] != self.gen {
                return None;
            }
            if self.keys[i] == k {
                return Some(self.vals[i]);
            }
            i = (i + 1) & self.mask;
        }
    }
    /// the key's slot, or `v` made its slot (true: new)
    #[inline(always)]
    fn get_or(&mut self, k: u64, v: u32) -> (u32, bool) {
        let mut i = self.home(k);
        loop {
            if self.stamp[i] != self.gen {
                self.stamp[i] = self.gen;
                self.keys[i] = k;
                self.vals[i] = v;
                return (v, true);
            }
            if self.keys[i] == k {
                return (self.vals[i], false);
            }
            i = (i + 1) & self.mask;
        }
    }
}

struct Layer {
    // (the set-up: LayerShapeSetup's offset, outer and outside, and the shape made from it once)
    vertices: usize,
    offset: f64,
    outer: Vec<u32>,
    outside: bool,
    rep: Vec<u32>,
    local: Vec<i32>,
    tri: Vec<u32>,
    off: Vec<u32>,
    nbr: Vec<u32>,
    field: Vec<f32>,
    free: Vec<f32>,
    cross: Vec<u32>,
    cross_at: Vec<f32>,
    inside: Vec<u8>,
    // (apply's own arrays, made once: the TypeScript's new Float32Arrays of a pose)
    p: Vec<f32>,
    n: Vec<f32>,
    s: Vec<f32>,
    h: Vec<f32>,
    next: Vec<f32>,
    q: Vec<f32>,
    t: Vec<f32>,
    tau: Vec<f32>,
    height: Vec<f32>,
    m: Vec<f32>,
    o: Vec<f32>,
    num: Vec<f32>,
    den: Vec<f32>,
    lens: Vec<f64>,
    // (edgeDistance's: the edge's points, their grid as lists by cell, the distances)
    x: Vec<f32>,
    dist: Vec<f32>,
    grid: Table,
    head: Vec<i32>,
    link: Vec<i32>,
    // (the drape's columns: each vertex's column slot, the lists by slot in the order first met, the order sorted)
    cells: Table,
    col: Vec<u32>,
    count: Vec<u32>,
    start: Vec<u32>,
    list: Vec<u32>,
    keys: Vec<u64>,
    // (the outputs: render vertices, 3 each)
    out_pos: Vec<f32>,
    out_nrm: Vec<f32>,
    out_opos: Vec<f32>,
    out_onrm: Vec<f32>,
}

impl Layer {
    /// BaseLayerShape's constructor (its iso 0.5, the default), and the arrays its apply uses made once
    #[allow(clippy::too_many_arguments)]
    fn new(src: &[u32], layer: &[u32], vertices: usize, field_r: &[f32], exposed: &[u8], offset: f64, outer: &[u32], outside: bool) -> Layer {
        let iso = 0.5f64;
        let mut of_base: HashMap<u32, u32> = HashMap::new();
        let mut rep: Vec<u32> = Vec::new();
        let mut local = vec![-1i32; vertices];
        for &r in layer {
            let b = src[r as usize];
            let l = *of_base.entry(b).or_insert_with(|| {
                rep.push(r);
                (rep.len() - 1) as u32
            });
            local[r as usize] = l as i32;
        }
        let n = rep.len();
        let field: Vec<f32> = rep.iter().map(|&r| field_r[r as usize]).collect();
        let tri: Vec<u32> = layer.iter().map(|&r| local[r as usize] as u32).collect();
        // (each vertex's neighbours in the order first met: a Set's)
        let mut sets: Vec<Vec<u32>> = vec![Vec::new(); n];
        let add = |s: &mut Vec<u32>, x: u32| {
            if !s.contains(&x) {
                s.push(x);
            }
        };
        for t in (0..tri.len()).step_by(3) {
            for a in 0..3 {
                let i = tri[t + a];
                let j = tri[t + (a + 1) % 3];
                add(&mut sets[i as usize], j);
                add(&mut sets[j as usize], i);
            }
        }
        let mut off = vec![0u32; n + 1];
        for i in 0..n {
            off[i + 1] = off[i] + sets[i].len() as u32;
        }
        let mut nbr = Vec::with_capacity(off[n] as usize);
        for s in &sets {
            nbr.extend_from_slice(s);
        }
        let mut out = vec![0u8; n];
        for r in 0..vertices {
            if local[r] >= 0 && exposed.get(r).is_some_and(|&e| e != 0) {
                out[local[r] as usize] = 1;
            }
        }
        let mut free = vec![1.0f32; n];
        for v in 0..n {
            if out[v] != 0 {
                free[v] = 0.0;
                continue;
            }
            for k in off[v]..off[v + 1] {
                if out[nbr[k as usize] as usize] != 0 {
                    free[v] = 0.0;
                    break;
                }
            }
        }
        let mut cross = Vec::new();
        let mut cross_at = Vec::new();
        for t in (0..tri.len()).step_by(3) {
            for e in 0..3 {
                let a = tri[t + e];
                let b = tri[t + (e + 1) % 3];
                if a > b {
                    continue;
                }
                let fa = field[a as usize] as f64 - iso;
                let fb = field[b as usize] as f64 - iso;
                if fa * fb >= 0.0 {
                    continue;
                }
                cross.push(a);
                cross.push(b);
                cross_at.push((fa / (fa - fb)) as f32);
            }
        }
        let inside: Vec<u8> = field.iter().map(|&f| if f as f64 >= iso { 1 } else { 0 }).collect();
        let mc = cross_at.len();
        let o = if outside { vec![0.0f32; 3 * n] } else { Vec::new() };
        Layer {
            vertices,
            offset,
            outer: outer.to_vec(),
            outside,
            rep,
            local,
            tri,
            off,
            nbr,
            field,
            free,
            cross,
            cross_at,
            inside,
            p: vec![0.0; 3 * n],
            n: vec![0.0; 3 * n],
            s: vec![0.0; 3 * n],
            h: vec![0.0; n],
            next: vec![0.0; n],
            q: vec![0.0; 3 * n],
            t: vec![0.0; 3 * n],
            tau: vec![0.0; n],
            height: vec![0.0; n],
            m: vec![0.0; 3 * n],
            o,
            num: vec![0.0; n],
            den: vec![0.0; n],
            lens: vec![0.0; n],
            x: vec![0.0; 3 * mc],
            dist: vec![0.0; n],
            grid: Table::new(mc),
            head: vec![-1; mc],
            link: vec![-1; mc],
            cells: Table::new(n),
            col: vec![0; n],
            count: vec![0; n],
            start: vec![0; n + 1],
            list: vec![0; n],
            keys: vec![0; n],
            out_pos: vec![0.0; 3 * vertices],
            out_nrm: vec![0.0; 3 * vertices],
            out_opos: if outside { vec![0.0; 3 * vertices] } else { Vec::new() },
            out_onrm: if outside { vec![0.0; 3 * vertices] } else { Vec::new() },
        }
    }

    /// BaseLayerShape.edgeDistance into `dist`: each local vertex inside the drawn edge, how far inside it, up to
    /// `reach`; 0 outside
    fn edge_distance(&mut self, reach: f64) {
        let n = self.rep.len();
        let mc = self.cross_at.len();
        let (pp, x, dist) = (&self.p, &mut self.x, &mut self.dist);
        self.grid.clear();
        let mut slots = 0u32;
        for i in 0..mc {
            let a = 3 * self.cross[2 * i] as usize;
            let b = 3 * self.cross[2 * i + 1] as usize;
            let u = self.cross_at[i] as f64;
            for k in 0..3 {
                x[3 * i + k] = (pp[a + k] as f64 + (pp[b + k] as f64 - pp[a + k] as f64) * u) as f32;
            }
            let (x0, x1, x2) = (x[3 * i] as f64, x[3 * i + 1] as f64, x[3 * i + 2] as f64);
            let id = (((x0 / reach).floor() + 512.0) * 1024.0 + ((x1 / reach).floor() + 512.0)) * 1024.0 + ((x2 / reach).floor() + 512.0);
            let (slot, new) = self.grid.get_or(fkey(id), slots);
            if new {
                self.head[slot as usize] = -1;
                slots += 1;
            }
            self.link[i] = self.head[slot as usize];
            self.head[slot as usize] = i as i32;
        }
        for v in 0..n {
            if self.inside[v] == 0 {
                dist[v] = 0.0;
                continue;
            }
            let (px, py, pz) = (pp[3 * v] as f64, pp[3 * v + 1] as f64, pp[3 * v + 2] as f64);
            let cx = (px / reach).floor();
            let cy = (py / reach).floor();
            let cz = (pz / reach).floor();
            let mut d2 = reach * reach;
            for i in -1..=1 {
                for j in -1..=1 {
                    for k in -1..=1 {
                        let id = ((cx + i as f64 + 512.0) * 1024.0 + (cy + j as f64 + 512.0)) * 1024.0 + (cz + k as f64 + 512.0);
                        // (the minimum of the cell's distances: the same in any order, a NaN among them NaN)
                        if let Some(slot) = self.grid.get(fkey(id)) {
                            let mut p = self.head[slot as usize];
                            while p >= 0 {
                                let q = p as usize;
                                let dx = x[3 * q] as f64 - px;
                                let dy = x[3 * q + 1] as f64 - py;
                                let dz = x[3 * q + 2] as f64 - pz;
                                d2 = jmin(d2, dx * dx + dy * dy + dz * dz);
                                p = self.link[q];
                            }
                        }
                    }
                }
            }
            dist[v] = d2.sqrt() as f32;
        }
    }

    /// `Q`, `T` swapped each pass, as the TypeScript's `[Q, T] = [T, Q]`; the hem's vertices pinned (BaseLayerShape
    /// apply's limit)
    fn limit(&mut self, iterations: usize) {
        let n = self.rep.len();
        for _ in 0..iterations {
            {
                let (q, t, nn, tau, f) = (&self.q, &mut self.t, &self.n, &self.tau, &self.field);
                for v in 0..n {
                    let k0 = self.off[v] as usize;
                    let k1 = self.off[v + 1] as usize;
                    t[3 * v] = q[3 * v];
                    t[3 * v + 1] = q[3 * v + 1];
                    t[3 * v + 2] = q[3 * v + 2];
                    if (f[v] as f64) < 0.55 || k1 == k0 {
                        continue;
                    }
                    let (mut x, mut y, mut z) = (0.0f64, 0.0f64, 0.0f64);
                    for k in k0..k1 {
                        let u = 3 * self.nbr[k] as usize;
                        x += q[u] as f64;
                        y += q[u + 1] as f64;
                        z += q[u + 2] as f64;
                    }
                    let m = 1.0 / (k1 - k0) as f64;
                    let ln = (x * m - q[3 * v] as f64) * nn[3 * v] as f64 + (y * m - q[3 * v + 1] as f64) * nn[3 * v + 1] as f64 + (z * m - q[3 * v + 2] as f64) * nn[3 * v + 2] as f64;
                    let tv = tau[v] as f64;
                    let ex = if ln < -tv {
                        ln + tv
                    } else if ln > tv {
                        ln - tv
                    } else {
                        0.0
                    };
                    if truthy(ex) {
                        for a in 0..3 {
                            t[3 * v + a] = (t[3 * v + a] as f64 + 0.5 * ex * nn[3 * v + a] as f64) as f32;
                        }
                    }
                }
            }
            std::mem::swap(&mut self.q, &mut self.t);
        }
    }

    /// BaseLayerShape.apply (fill 16, flow 60, round 0.12, slope 0.35, edge 0.03, seat 0.004, rest 0.0007, its
    /// defaults) then shapeOver's outer corners. Whether the drape's sort met a NaN (its order then may not be V8's)
    fn apply(&mut self, pos: &[f32], nrm: &[f32]) -> bool {
        let (fill, flow, round, slope, edge, seat, rest) = (16usize, 60usize, 0.12f64, 0.35f64, 0.03f64, 0.004f64, 0.0007f64);
        let offset = self.offset;
        let n = self.rep.len();
        for l in 0..n {
            let r = self.rep[l] as usize;
            for a in 0..3 {
                self.p[3 * l + a] = pos[3 * r + a];
                self.n[3 * l + a] = nrm[3 * r + a];
            }
        }
        // (every move along the skin's normal smoothed over some rings)
        for _ in 0..8 {
            let (s, nn) = (&mut self.s, &self.n);
            for v in 0..n {
                for a in 0..3 {
                    s[3 * v + a] = nn[3 * v + a];
                }
                for k in self.off[v]..self.off[v + 1] {
                    let u = 3 * self.nbr[k as usize] as usize;
                    for a in 0..3 {
                        s[3 * v + a] = (s[3 * v + a] as f64 + nn[u + a] as f64) as f32;
                    }
                }
                let l = len_or1(s[3 * v] as f64, s[3 * v + 1] as f64, s[3 * v + 2] as f64);
                for a in 0..3 {
                    s[3 * v + a] = (s[3 * v + a] as f64 / l) as f32;
                }
            }
            self.n.copy_from_slice(&self.s);
        }
        // 1. the hollows
        self.h.fill(0.0);
        for _ in 0..fill {
            {
                let (h, next, p, nn) = (&self.h, &mut self.next, &self.p, &self.n);
                for v in 0..n {
                    let mut s = 0.0f64;
                    let k0 = self.off[v] as usize;
                    let k1 = self.off[v + 1] as usize;
                    for k in k0..k1 {
                        let u = self.nbr[k] as usize;
                        s += h[u] as f64
                            + (p[3 * u] as f64 - p[3 * v] as f64) * nn[3 * v] as f64
                            + (p[3 * u + 1] as f64 - p[3 * v + 1] as f64) * nn[3 * v + 1] as f64
                            + (p[3 * u + 2] as f64 - p[3 * v + 2] as f64) * nn[3 * v + 2] as f64;
                    }
                    next[v] = if k1 > k0 { jmin(0.012, jmax(0.0, s / (k1 - k0) as f64)) as f32 } else { 0.0 };
                }
            }
            std::mem::swap(&mut self.h, &mut self.next);
        }
        for v in 0..n {
            for a in 0..3 {
                self.q[3 * v + a] = (self.p[3 * v + a] as f64 + self.n[3 * v + a] as f64 * self.h[v] as f64) as f32;
            }
        }
        // 2. the curvature limited (the hem's vertices pinned)
        for v in 0..n {
            let mut e = 0.0f64;
            let p = &self.p;
            for k in self.off[v]..self.off[v + 1] {
                let u = 3 * self.nbr[k as usize] as usize;
                let d0 = p[u] as f64 - p[3 * v] as f64;
                let d1 = p[u + 1] as f64 - p[3 * v + 1] as f64;
                let d2 = p[u + 2] as f64 - p[3 * v + 2] as f64;
                e += d0 * d0 + d1 * d1 + d2 * d2;
            }
            self.tau[v] = (e / jmax(1.0, (self.off[v + 1] - self.off[v]) as f64) / (2.0 * round)) as f32;
        }
        self.limit(flow);
        // 2b. the drape (front-facing vertices bucketed by x, 1 cm cells: a Map's, its columns in the order first met)
        let mut nan = false;
        {
            self.cells.clear();
            let mut slots = 0u32;
            let mut m = 0usize;
            for v in 0..n {
                if (self.n[3 * v + 2] as f64) < 0.35 || (self.field[v] as f64) < 0.55 {
                    continue;
                }
                let c = (self.p[3 * v] as f64 / 0.01).floor();
                let (slot, new) = self.cells.get_or(fkey(c), slots);
                if new {
                    self.count[slot as usize] = 0;
                    slots += 1;
                }
                self.col[v] = slot;
                self.count[slot as usize] += 1;
                m += 1;
            }
            self.start[0] = 0;
            for s in 0..slots as usize {
                self.start[s + 1] = self.start[s] + self.count[s];
                self.count[s] = self.start[s];
            }
            for v in 0..n {
                if (self.n[3 * v + 2] as f64) < 0.35 || (self.field[v] as f64) < 0.55 {
                    continue;
                }
                let s = self.col[v] as usize;
                self.list[self.count[s] as usize] = v as u32;
                self.count[s] += 1;
            }
            // (top down: sorted by Q's y, highest first, stable: by y, then by the place in the Map's order)
            for i in 0..m {
                let y = self.q[3 * self.list[i] as usize + 1];
                if y.is_nan() {
                    nan = true;
                }
                let b = (y + 0.0).to_bits();
                let up = if b & 0x8000_0000 != 0 { !b } else { b | 0x8000_0000 };
                self.keys[i] = ((!up as u64) << 32) | i as u64;
            }
            self.keys[..m].sort_unstable();
            for i in 0..m {
                let v = self.list[(self.keys[i] & 0xffff_ffff) as usize] as usize;
                let c = (self.p[3 * v] as f64 / 0.01).floor();
                let q = &mut self.q;
                let mut zt = q[3 * v + 2] as f64;
                for dc in -1i32..=1 {
                    if let Some(slot) = self.cells.get(fkey(c + dc as f64)) {
                        let s = slot as usize;
                        for &u in &self.list[self.start[s] as usize..self.start[s + 1] as usize] {
                            let u = u as usize;
                            let dy = q[3 * u + 1] as f64 - q[3 * v + 1] as f64;
                            if dy <= 0.0 || dy > 0.12 || (q[3 * u] as f64 - q[3 * v] as f64).abs() > 0.012 {
                                continue;
                            }
                            zt = jmax(zt, q[3 * u + 2] as f64 - slope * dy);
                        }
                    }
                }
                let lift = jmin(0.02, (zt - q[3 * v + 2] as f64) / self.n[3 * v + 2] as f64);
                if lift > 0.0 {
                    for a in 0..3 {
                        q[3 * v + a] = (q[3 * v + a] as f64 + lift * self.n[3 * v + a] as f64) as f32;
                    }
                }
            }
        }
        self.limit(flow >> 2);
        // 3. the height off the skin, 4. the offset, down to `rest` over the last `seat` to the edge
        self.edge_distance(edge);
        for v in 0..n {
            let (p, nn) = (&self.p, &self.n);
            let mut d = (self.q[3 * v] as f64 - p[3 * v] as f64) * nn[3 * v] as f64
                + (self.q[3 * v + 1] as f64 - p[3 * v + 1] as f64) * nn[3 * v + 1] as f64
                + (self.q[3 * v + 2] as f64 - p[3 * v + 2] as f64) * nn[3 * v + 2] as f64;
            let near = self.dist[v] as f64;
            let s = 1.0 - near / edge;
            let w = 1.0 - s * s;
            let sat = if self.inside[v] != 0 { jmin(1.0, near / seat) } else { 1.0 };
            if self.outside {
                for a in 0..3 {
                    self.o[3 * v + a] = (p[3 * v + a] as f64 + nn[3 * v + a] as f64 * (offset + jmax(0.0, d) * w)) as f32;
                }
            }
            d = if truthy(self.free[v] as f64) { jmax(-0.008, d) } else { jmax(0.0, d) };
            self.height[v] = (rest + (offset - rest) * sat + d * w) as f32;
            let hv = self.height[v] as f64;
            for a in 0..3 {
                self.q[3 * v + a] = (p[3 * v + a] as f64 + nn[3 * v + a] as f64 * hv) as f32;
            }
        }
        // the shape's normals (area-weighted), smoothed twice over the neighbours
        self.m.fill(0.0);
        {
            let (q, mm) = (&self.q, &mut self.m);
            for t in (0..self.tri.len()).step_by(3) {
                let i = 3 * self.tri[t] as usize;
                let j = 3 * self.tri[t + 1] as usize;
                let k = 3 * self.tri[t + 2] as usize;
                let ux = q[j] as f64 - q[i] as f64;
                let uy = q[j + 1] as f64 - q[i + 1] as f64;
                let uz = q[j + 2] as f64 - q[i + 2] as f64;
                let vx = q[k] as f64 - q[i] as f64;
                let vy = q[k + 1] as f64 - q[i + 1] as f64;
                let vz = q[k + 2] as f64 - q[i + 2] as f64;
                let cx = uy * vz - uz * vy;
                let cy = uz * vx - ux * vz;
                let cz = ux * vy - uy * vx;
                for c in [i, j, k] {
                    mm[c] = (mm[c] as f64 + cx) as f32;
                    mm[c + 1] = (mm[c + 1] as f64 + cy) as f32;
                    mm[c + 2] = (mm[c + 2] as f64 + cz) as f32;
                }
            }
        }
        for _ in 0..2 {
            let (s, mm, lens) = (&mut self.s, &self.m, &mut self.lens);
            // (each vertex's length, the same number the TypeScript works out again for each neighbour)
            for v in 0..n {
                lens[v] = len_or1(mm[3 * v] as f64, mm[3 * v + 1] as f64, mm[3 * v + 2] as f64);
            }
            for v in 0..n {
                let l = lens[v];
                for a in 0..3 {
                    s[3 * v + a] = (2.0 * mm[3 * v + a] as f64 / l) as f32;
                }
                for k in self.off[v]..self.off[v + 1] {
                    let u = self.nbr[k as usize] as usize;
                    let lu = lens[u];
                    for a in 0..3 {
                        s[3 * v + a] = (s[3 * v + a] as f64 + mm[3 * u + a] as f64 / lu) as f32;
                    }
                }
            }
            std::mem::swap(&mut self.m, &mut self.s);
        }
        // (a corner just outside the edge: the height that brings the edge's points on its edges nearest `rest` off
        // the skin, least squares)
        self.num.fill(0.0);
        self.den.fill(0.0);
        for i in 0..self.cross_at.len() {
            let p = self.cross[2 * i] as usize;
            let q = self.cross[2 * i + 1] as usize;
            let u = self.cross_at[i] as f64;
            let (o, c, k) = if self.inside[p] != 0 { (q, u, (1.0 - u) * self.height[p] as f64) } else { (p, 1.0 - u, u * self.height[q] as f64) };
            self.num[o] = (self.num[o] as f64 + c * (k - rest)) as f32;
            self.den[o] = (self.den[o] as f64 + c * c) as f32;
        }
        for v in 0..n {
            if self.den[v] > 0.0 {
                let by = jmax(-0.03, -(self.num[v] as f64) / self.den[v] as f64);
                for a in 0..3 {
                    self.q[3 * v + a] = (self.p[3 * v + a] as f64 + self.n[3 * v + a] as f64 * by) as f32;
                }
            }
        }
        for r in 0..self.local.len() {
            let v = self.local[r];
            if v < 0 {
                continue;
            }
            let v = v as usize;
            let mm = &self.m;
            let l = len_or1(mm[3 * v] as f64, mm[3 * v + 1] as f64, mm[3 * v + 2] as f64);
            for a in 0..3 {
                self.out_pos[3 * r + a] = self.q[3 * v + a];
                self.out_nrm[3 * r + a] = (mm[3 * v + a] as f64 / l) as f32;
            }
            if self.outside {
                for a in 0..3 {
                    self.out_opos[3 * r + a] = self.o[3 * v + a];
                    self.out_onrm[3 * r + a] = (mm[3 * v + a] as f64 / l) as f32;
                }
            }
        }
        // shapeOver: the corners a street level reaches past the shape, on the skin by the offset
        if self.outside {
            for &v in &self.outer {
                let v = v as usize;
                for a in 0..3 {
                    self.out_opos[3 * v + a] = (pos[3 * v + a] as f64 + nrm[3 * v + a] as f64 * offset) as f32;
                    self.out_onrm[3 * v + a] = nrm[3 * v + a];
                }
            }
        }
        nan
    }
}

/// finish.ts bounds: three's computeBoundingBox and computeBoundingSphere on these positions
fn bounds(p: &[f32], o: &mut [f64; 10]) {
    let (mut x0, mut y0, mut z0) = (f64::INFINITY, f64::INFINITY, f64::INFINITY);
    let (mut x1, mut y1, mut z1) = (f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    for c in p.chunks_exact(3) {
        let (x, y, z) = (c[0] as f64, c[1] as f64, c[2] as f64);
        if x < x0 {
            x0 = x;
        }
        if y < y0 {
            y0 = y;
        }
        if z < z0 {
            z0 = z;
        }
        if x > x1 {
            x1 = x;
        }
        if y > y1 {
            y1 = y;
        }
        if z > z1 {
            z1 = z;
        }
    }
    let (cx, cy, cz) = ((x0 + x1) / 2.0, (y0 + y1) / 2.0, (z0 + z1) / 2.0);
    let mut r2 = 0.0f64;
    for c in p.chunks_exact(3) {
        let dx = c[0] as f64 - cx;
        let dy = c[1] as f64 - cy;
        let dz = c[2] as f64 - cz;
        let d = dx * dx + dy * dy + dz * dz;
        if d > r2 {
            r2 = d;
        }
    }
    *o = [x0, y0, z0, x1, y1, z1, cx, cy, cz, r2.sqrt()];
}

/// What a pose's `finish` did (its answer's bits)
pub const FINISHED_SHOES: u32 = 1;
pub const FINISHED_SHAPE: u32 = 2;
pub const FINISHED_OUTSIDE: u32 = 4;
/// the drape's sort met a NaN in the layer's shape (a NaN skin): V8's sort may order it otherwise
pub const FINISHED_NAN_SORT: u32 = 8;

/// A person's poses finished (finish.ts PoseFinisher): the set-ups given once, then `finish` a pose. Inputs are
/// written through views (`position_ptr`, `normal_ptr`, `street_ptr`, `bones_ptr`) or copied from other wasm memory
/// (`finish_from`, the Human's posed buffers); outputs read through views (`position_ptr` pressed in place,
/// `hide_ptr`, `shape_*_ptr`, `bounds_ptr`). Every buffer is made at set-up.
#[wasm_bindgen]
pub struct PoseFinish {
    vertices: usize,
    position: Vec<f32>,
    normal: Vec<f32>,
    street: Vec<f32>,
    bones: Vec<f32>,
    shoes: Option<Box<Shoes>>,
    layer: Option<Box<Layer>>,
    bounds: [f64; 10],
}

#[wasm_bindgen]
impl PoseFinish {
    /// a person's finisher: `vertices` the posed skin's render vertices, `street` and `bones` its pose's floats (the
    /// street's matrices, 12 a bone; the full rig's, 12 a bone)
    #[wasm_bindgen(constructor)]
    pub fn new(vertices: u32, street: u32, bones: u32) -> PoseFinish {
        let v = vertices as usize;
        PoseFinish {
            vertices: v,
            position: vec![0.0; 3 * v],
            normal: vec![0.0; 3 * v],
            street: vec![0.0; street as usize],
            bones: vec![0.0; bones as usize],
            shoes: None,
            layer: None,
            bounds: [0.0; 10],
        }
    }
    pub fn vertices(&self) -> u32 {
        self.vertices as u32
    }
    /// the pose's skin (3 a vertex): written before `finish`, pressed in place by it
    pub fn position_ptr(&mut self) -> *mut f32 {
        self.position.as_mut_ptr()
    }
    pub fn normal_ptr(&mut self) -> *mut f32 {
        self.normal.as_mut_ptr()
    }
    pub fn street_ptr(&mut self) -> *mut f32 {
        self.street.as_mut_ptr()
    }
    pub fn street_len(&self) -> u32 {
        self.street.len() as u32
    }
    pub fn bones_ptr(&mut self) -> *mut f32 {
        self.bones.as_mut_ptr()
    }
    pub fn bones_len(&self) -> u32 {
        self.bones.len() as u32
    }

    /// the placed shoes' press (shoe.ts ShoePress), flat: each foot's vertices (`feet_*`) and moves, each leg's
    /// vertices, the triangles; `full` the full rig's foot L, foot R, shin L, shin R (−1: not in it); `b` both shoes'
    /// placements on their feet (16 + 16, by columns); `shaft_b` the shafts' on the shins (empty: no shaft) with the
    /// legs' weights and deep flags; the hide maps of each side and their boxes (lo xyz, hi xyz, left then right);
    /// the measures (`size` 3, the stations' arrays, `back` and `front` with `has` bit 1 back, bit 2 front: not null)
    #[allow(clippy::too_many_arguments)]
    pub fn set_shoes(
        &mut self, feet_l: &[u32], feet_r: &[u32], legs_l: &[u32], legs_r: &[u32], tri: &[u32], full: &[f64], from_rest: &[f32], b: &[f64],
        shaft_b: &[f64], shaft_w_l: &[f32], shaft_w_r: &[f32], shaft_deep_l: &[u8], shaft_deep_r: &[u8], moves_l: &[f32], moves_r: &[f32],
        scale: f64, hide_l: &[f32], hide_r: &[f32], boxes: &[f64], size: &[f64], insole: &[f64], inner_width: &[f64], inner_mid: &[f64],
        inner_top: &[f64], back: f64, front: f64, has: u32,
    ) -> Result<(), String> {
        let nv = self.vertices;
        let ok = |a: &[u32]| a.iter().all(|&v| (v as usize) < nv);
        if !ok(feet_l) || !ok(feet_r) || !ok(legs_l) || !ok(legs_r) || !ok(tri) || tri.len() % 3 != 0 {
            return Err("the shoes' press: a vertex past the skin's".into());
        }
        if full.len() != 4 || b.len() != 32 || boxes.len() != 12 || size.len() != 3 || !(shaft_b.is_empty() || shaft_b.len() == 32) {
            return Err("the shoes' press: a matrix or a box of the wrong size".into());
        }
        let m4 = |x: &[f64]| -> M4 {
            let mut m = [0.0; 16];
            m.copy_from_slice(&x[..16]);
            m
        };
        let bx = |x: &[f64]| -> [f64; 6] {
            let mut m = [0.0; 6];
            m.copy_from_slice(&x[..6]);
            m
        };
        let m = Measures {
            size: [size[0], size[1], size[2]],
            insole: insole.to_vec(),
            inner_width: inner_width.to_vec(),
            inner_mid: inner_mid.to_vec(),
            inner_top: inner_top.to_vec(),
            back: if has & 1 != 0 { Some(back) } else { None },
            front: if has & 2 != 0 { Some(front) } else { None },
        };
        let (instep, heel) = (over_instep(&m), steep(&m));
        let triangles = tri.len() / 3;
        self.shoes = Some(Box::new(Shoes {
            feet: [feet_l.to_vec(), feet_r.to_vec()],
            legs: [legs_l.to_vec(), legs_r.to_vec()],
            tri: tri.to_vec(),
            full: [full[0], full[1], full[2], full[3]],
            from_rest: from_rest.to_vec(),
            b: [m4(&b[..16]), m4(&b[16..])],
            shaft: if shaft_b.is_empty() {
                None
            } else {
                Some(Shaft { b: [m4(&shaft_b[..16]), m4(&shaft_b[16..])], w: [shaft_w_l.to_vec(), shaft_w_r.to_vec()], deep: [shaft_deep_l.to_vec(), shaft_deep_r.to_vec()] })
            },
            moves: [moves_l.to_vec(), moves_r.to_vec()],
            scale,
            hide: [hide_l.to_vec(), hide_r.to_vec()],
            boxes: [bx(&boxes[..6]), bx(&boxes[6..])],
            m,
            instep,
            heel,
            flag: vec![0; nv],
            shown: vec![0; nv],
            at: vec![-1; nv],
            ring: vec![0; triangles],
            mask: vec![0; triangles.div_ceil(32)],
            deeper: vec![[0.0; 3]; nv],
            in_deeper: vec![0; nv],
            deeper_order: Vec::with_capacity(legs_l.len().max(legs_r.len())),
        }));
        Ok(())
    }
    pub fn clear_shoes(&mut self) {
        self.shoes = None;
    }
    /// the base layer's shape (baseLayer.ts LayerShapeSetup): made once here (BaseLayerShape's constructor)
    #[allow(clippy::too_many_arguments)]
    pub fn set_layer(&mut self, src: &[u32], layer: &[u32], vertices: u32, field: &[f32], exposed: &[u8], offset: f64, outer: &[u32], outside: bool) -> Result<(), String> {
        let nv = vertices as usize;
        let lim = nv.min(self.vertices).min(src.len()).min(field.len());
        if layer.len() % 3 != 0 || !layer.iter().all(|&r| (r as usize) < lim) || !outer.iter().all(|&v| (v as usize) < nv.min(self.vertices)) {
            return Err("the layer's shape: a vertex past the skin's".into());
        }
        self.layer = Some(Box::new(Layer::new(src, layer, nv, field, exposed, offset, outer, outside)));
        Ok(())
    }
    pub fn clear_layer(&mut self) {
        self.layer = None;
    }

    /// the pose finished (PoseFinisher.finish): the skin written into `position_ptr` and the rest pressed in place,
    /// the hide, the shape and the bounds made. Its bits: FINISHED_SHOES (the hide made), _SHAPE, _OUTSIDE, _NAN_SORT
    pub fn finish(&mut self) -> u32 {
        let mut bits = 0;
        if let Some(s) = self.shoes.as_deref_mut() {
            let (f, w, v) = s.maps(&self.street, &self.bones);
            s.press_feet(&mut self.position, &f, &w, v.as_ref());
            bits |= FINISHED_SHOES;
        }
        if let Some(l) = self.layer.as_deref_mut() {
            if l.apply(&self.position, &self.normal) {
                bits |= FINISHED_NAN_SORT;
            }
            bits |= FINISHED_SHAPE;
            if l.outside {
                bits |= FINISHED_OUTSIDE;
            }
        }
        bounds(&self.position, &mut self.bounds);
        bits
    }
    /// `finish` with the skin and the full rig's bones copied in from elsewhere in this module's memory (the Human's
    /// posed buffers: posed_position_ptr, posed_normal_ptr, pose_bones_ptr), the street written into `street_ptr`.
    /// # Safety
    /// each pointer is to as many floats as this finisher holds (3 a vertex, `bones_len`) in this module's memory
    pub fn finish_from(&mut self, position: *const f32, normal: *const f32, bones: *const f32) -> u32 {
        if position.is_null() || normal.is_null() || bones.is_null() {
            return 0;
        }
        // SAFETY: the caller's pointers each hold this many floats (the Human's buffers for this pack's skin and rig)
        let (np, nb) = (self.position.len(), self.bones.len());
        unsafe {
            self.position.copy_from_slice(std::slice::from_raw_parts(position, np));
            self.normal.copy_from_slice(std::slice::from_raw_parts(normal, np));
            self.bones.copy_from_slice(std::slice::from_raw_parts(bones, nb));
        }
        self.finish()
    }

    /// the shoes' hide mask (a bit a triangle of the press's), `hide_len` words
    pub fn hide_ptr(&self) -> *const u32 {
        self.shoes.as_ref().map_or(std::ptr::null(), |s| s.mask.as_ptr())
    }
    pub fn hide_len(&self) -> u32 {
        self.shoes.as_ref().map_or(0, |s| s.mask.len() as u32)
    }
    /// the layer's shape (3 a render vertex of the layer's set-up, `shape_len` floats each); `shape_out_*` kept
    /// outside the skin (null: not asked)
    pub fn shape_len(&self) -> u32 {
        self.layer.as_ref().map_or(0, |l| 3 * l.vertices as u32)
    }
    pub fn shape_pos_ptr(&self) -> *const f32 {
        self.layer.as_ref().map_or(std::ptr::null(), |l| l.out_pos.as_ptr())
    }
    pub fn shape_nrm_ptr(&self) -> *const f32 {
        self.layer.as_ref().map_or(std::ptr::null(), |l| l.out_nrm.as_ptr())
    }
    pub fn shape_out_pos_ptr(&self) -> *const f32 {
        self.layer.as_ref().filter(|l| l.outside).map_or(std::ptr::null(), |l| l.out_opos.as_ptr())
    }
    pub fn shape_out_nrm_ptr(&self) -> *const f32 {
        self.layer.as_ref().filter(|l| l.outside).map_or(std::ptr::null(), |l| l.out_onrm.as_ptr())
    }
    /// the bounds: box min x y z, max x y z, sphere centre x y z, radius (10 doubles)
    pub fn bounds_ptr(&self) -> *const f64 {
        self.bounds.as_ptr()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn js_semantics() {
        assert!(jmin(0.0, -0.0).is_sign_negative() && jmin(-0.0, 0.0).is_sign_negative());
        assert!(!jmax(0.0, -0.0).is_sign_negative() && !jmax(-0.0, 0.0).is_sign_negative());
        assert!(jmin(f64::NAN, 1.0).is_nan() && jmax(1.0, f64::NAN).is_nan());
        assert_eq!(jround(2.5), 3.0);
        assert_eq!(jround(-2.5), -2.0);
        assert!(jround(-0.4).is_sign_negative());
        assert_eq!(jround(0.49999999999999994), 0.0);
        assert_eq!(hypot3(3.0, 4.0, 0.0), 5.0);
        assert!(hypot3(f64::NAN, f64::INFINITY, 1.0).is_infinite());
        assert!(hypot2(f64::NAN, 1.0).is_nan());
    }
}
