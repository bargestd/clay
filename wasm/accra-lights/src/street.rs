//! What stands in the street as lights: the street lamps of a chunk, a beach bar's bulbs, the traffic signals' lenses, each
//! worked into records (lib.rs REC) once, when its chunk, bar or junctions change; never in a frame. (Until 27 Dec 2026 in
//! TypeScript: src/render/lights/lamps.ts, bars.ts, records.ts and src/traffic/signalPoles.ts, which say what the figures are of.)
//! Sums in f64, as they were there, so the records came over the same.
use crate::{F_NIGHT, F_NO_GLOW, F_SIDE_GLOW, F_SIGNAL, REC};
use wasm_bindgen::prelude::*;

/// src/render/props.ts PROP
const DOUBLE: f32 = 1.0;
const SOLAR: f32 = 2.0;
const POLE_LAMP: f32 = 4.0;
/// src/render/streetLights.ts LAMP_*
const ANGLED: u32 = 2;
const WHITE: u32 = 4;
const V_SOLAR: u32 = 8;
const DEAD: u32 = 16;

/// a lamp's light: candela at the peak (a 100-150 W sodium head, an LED head of the same light), range (m: 26, a pool of 24 m
/// round the foot of a 10 m pole; 34 m overlapped three or four lamps on every pixel of a lit road, the most of the lights'
/// cost, for light the painted night light already carries there)
const CD_SODIUM: f64 = 3500.0;
const CD_LED: f64 = 4000.0;
const RANGE: f64 = 26.0;
/// a utility pole's lamp (a smaller head, 70 W sodium, 7 m up): candela, range
const CD_POLE: f64 = 1800.0;
const RANGE_POLE: f64 = 20.0;
/// the cone: full to INNER degrees from straight down, gone by OUTER; tipped out over the road by TILT
const INNER: f64 = 50.0;
const OUTER: f64 = 76.0;
const TILT: f64 = 12.0;
/// how far under its lens's centre a lamp's light is (m): under the whole lens, which is tipped (at the lens its own upper face, a
/// few millimetres away, took the lamp's whole light and glowed through the head, a ball of glare seen from above, 10 Dec 2026)
const LENS_GAP: f64 = 0.08;
/// a high-pressure sodium lamp: not a black body (its light is a broad band round 589 nm); linear, luminance 1
const SODIUM: [f64; 3] = [1.85, 0.86, 0.19];
/// a flood's cone (src/gen/landmarkLamps.ts FLOOD)
const FLOOD: (f64, f64) = (30.0, 74.0);
/// a signal lens's light (a 300 mm LED lens, a few hundred candela on its axis, seen on the pole, the road and the cars at the
/// line): candela, range (m), its cone, the lenses' heights in the head (red, amber, green), how far in front of the housing
const LENS: (f64, f64, f64, f64) = (300.0, 10.0, 18.0, 65.0);
const LENS_Y: [f64; 3] = [0.31, 0.0, -0.31];
const LENS_Z: f64 = -0.16;
/// red 625 nm, amber 595 nm, green 505 nm (the blue-green of LED signals); luminance 1
const SIGNAL_RGB: [[f64; 3]; 3] = [[4.2, 0.12, 0.02], [2.1, 0.78, 0.02], [0.05, 1.12, 0.95]];
/// floats a signal head (signalPoles.ts HS): matrix, mount (0 hung), timing (cycle, green's start, green's length)
const HS: usize = 20;

/// a colour temperature (K) as linear rgb of luminance 1, as measured (Tanner Helland's fit of the Planckian locus, in sRGB, then
/// linearised). The placed lights' own (placed.rs `kelvin`) is as the eye sees it at night
pub fn kelvin(k: f64) -> [f64; 3] {
    let t = k.clamp(1000.0, 40000.0) / 100.0;
    let r = if t <= 66.0 { 255.0 } else { 329.698727446 * (t - 60.0).powf(-0.1332047592) };
    let g = if t <= 66.0 { 99.4708025861 * t.ln() - 161.1195681661 } else { 288.1221695283 * (t - 60.0).powf(-0.0755148492) };
    let b = if t >= 66.0 { 255.0 } else if t <= 19.0 { 0.0 } else { 138.5177312231 * (t - 10.0).ln() - 305.0447927307 };
    let lin = |v: f64| { let c = v.clamp(0.0, 255.0) / 255.0; if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) } };
    let c = [lin(r), lin(g), lin(b)];
    let y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    [c[0] / y, c[1] / y, c[2] / y]
}

struct Spec { at: [f64; 3], range: f64, dir: Option<[f64; 3]>, cone: (f64, f64), rgb: [f64; 3], cd: f64, radius: f64, under: f64, flags: u32 }

fn put(out: &mut Vec<f32>, s: &Spec) {
    let d = s.dir.unwrap_or([0.0; 3]);
    let (outer, inner) = if s.dir.is_some() { (s.cone.1.to_radians().cos(), s.cone.0.min(s.cone.1 - 0.5).to_radians().cos()) } else { (-2.0, 1.0) };
    let r: [f64; REC] = [s.at[0], s.at[1], s.at[2], s.range, d[0], d[1], d[2], outer, s.rgb[0] * s.cd, s.rgb[1] * s.cd, s.rgb[2] * s.cd, inner, s.radius, 0.0,
        s.flags as f64, 0.0, s.under, 0.0, 0.0, 0.0];
    out.extend(r.iter().map(|v| *v as f32));
}

/// where a lamp's heads are, in its model's space (front -Z): height, reach along the arm (the lens's middle). The kit's models on
/// High and Ultra (src/render/kit/poles.ts: the curved head's lens 0.46 m past the arm's end, the angled one's 0.43 m along its
/// 19-degree arm, drooping 11 degrees); the props' own boxes on Medium (src/render/props.ts streetlight). A utility pole's lamp reaches a
/// quarter turn from the pole's heading (powerLines.ts setCity), along its model's +X, here a reach along -Z, the same turn
fn head(t: f32, v: u32, kit: bool) -> (f64, f64) {
    if t == POLE_LAMP { return if kit { (6.9, 1.85) } else { (6.74, 1.15) }; }
    if kit { return if v & ANGLED != 0 { (9.417, 2.205) } else { (9.847, 2.446) }; }
    if t == SOLAR { (6.99, 1.4) } else if t == DOUBLE { (9.99, 2.0) } else { (8.99, 2.0) }
}

/// The lights of a chunk's street furniture (type, x, y, z, heading, variant a prop): each lamp head a spot at its lens, down and a
/// little out over the road. None from one that does not work, nor one knocked down (`knocked`: src/game/broken.ts, six floats each,
/// east, north, .., 1 for one down)
#[wasm_bindgen]
pub fn street_lamps(props: &[f32], kit: bool, knocked: &[f32]) -> Vec<f32> {
    let (st, ct) = TILT.to_radians().sin_cos();
    let led = kelvin(4000.0);
    let mut out = Vec::new();
    for p in props.chunks_exact(6) {
        let (t, v) = (p[0], p[5] as u32);
        let pole = t == POLE_LAMP;
        if !pole && (t > SOLAR || v & DEAD != 0) { continue; }
        let (x, y, z) = (p[1] as f64, p[2] as f64, p[3] as f64);
        if knocked.chunks_exact(6).any(|k| k[5] > 0.5 && (k[0] as f64 - x).powi(2) + (k[1] as f64 - y).powi(2) < 0.36) { continue; }
        let (s, c) = (p[4] as f64).sin_cos();
        let white = !pole && (v & (WHITE | V_SOLAR) != 0 || t == SOLAR);
        let (h, reach) = head(t, v, kit);
        for side in [-1.0, 1.0] {
            if side > 0.0 && t != DOUBLE { continue; }
            // model (0, h, r) turned by -heading about up, at (x, z, -y) in three's axes
            let r = reach * side;
            put(&mut out, &Spec { at: [x - r * s, z + h - LENS_GAP, -y + r * c], range: if pole { RANGE_POLE } else { RANGE }, dir: Some([-side * st * s, -ct, side * st * c]), cone: (INNER, OUTER),
                rgb: if white { led } else { SODIUM }, cd: if pole { CD_POLE } else if white { CD_LED } else { CD_SODIUM }, radius: 0.15, under: 0.0, flags: F_NIGHT | F_SIDE_GLOW });
        }
    }
    out
}

/// The fuel stations' canopies: one flood for the lamps of some nine metres of ceiling (wasm/accra-gen fuelfaces.rs station_things, twelve floats a record: x, up, -y, its reach,
/// its candela, how large it is, its kelvin)
#[wasm_bindgen]
pub fn canopy_lamps(recs: &[f32]) -> Vec<f32> {
    let mut out = Vec::with_capacity(recs.len() / 12 * REC);
    for r in recs.chunks_exact(12) { let r: [f64; 7] = std::array::from_fn(|k| r[k] as f64);
        put(&mut out, &Spec { at: [r[0], r[1], r[2]], range: r[3], dir: Some([0.0, -1.0, 0.0]), cone: (40.0, 78.0), rgb: kelvin(r[6]), cd: r[4], radius: r[5], under: 0.0, flags: F_NIGHT | F_NO_GLOW }); }
    out
}

/// A hand-built model's lamps (src/gen/landmarkLamps.ts LampRow, ten floats each; a heading that is no number: a bulb, all round)
/// where the model stands: `at` its anchor (east, north), how far the editor moved it (east, north, up), its turn, its scale (east, up, north)
#[wasm_bindgen]
pub fn bar_lamps(rows: &[f64], at: &[f64]) -> Vec<f32> {
    let (ax, ay, dx, dy, dz, turn, sc) = (at[0], at[1], at[2], at[3], at[4], at[5], &at[6..9]);
    let (s, c) = turn.sin_cos();
    let warm = kelvin(3300.0);
    let mut out = Vec::with_capacity(rows.len() / 10 * REC);
    for r in rows.chunks_exact(10) {
        let (u, v) = ((r[0] - ax) * sc[0], (r[1] - ay) * sc[2]);
        let (h, down) = (r[6].to_radians() - turn, r[7].to_radians());
        let q = down.cos();
        put(&mut out, &Spec { at: [ax + dx + u * c - v * s, r[2] * sc[1] + dz, -(ay + dy + u * s + v * c)], range: r[3], dir: (!r[6].is_nan()).then(|| [h.sin() * q, -down.sin(), -h.cos() * q]),
            cone: FLOOD, rgb: if r[8] > 0.0 { kelvin(r[8]) } else { warm }, cd: r[4], radius: r[5], under: r[9] * sc[1], flags: F_NIGHT | F_NO_GLOW });
    }
    out
}

/// Every signal head's three lenses as lights, each lit while its head shows it (the signals' clock, lib.rs `frame`)
#[wasm_bindgen]
pub fn signal_lenses(heads: &[f32]) -> Vec<f32> {
    let mut out = Vec::with_capacity(heads.len() / HS * 3 * REC);
    for h in heads.chunks_exact(HS) {
        let m = |i: usize| h[i] as f64;
        // (a hung head's middle is under the arm, a bracket's out in front of the post: src/render/kit/poles.ts signalHead)
        let (cy, cz) = if h[16] == 0.0 { (-0.82, 0.0) } else { (0.0, -0.3) };
        // facing its approach (-Z), a little down to the drivers
        let d = [0, 1, 2].map(|i| m(i + 4) * -0.08 - m(i + 8));
        let n = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
        for (k, ly) in LENS_Y.iter().enumerate() {
            let (y, z) = (cy + ly, cz + LENS_Z);
            put(&mut out, &Spec { at: [0, 1, 2].map(|i| m(i + 4) * y + m(i + 8) * z + m(i + 12)), range: LENS.1, dir: Some(d.map(|v| v / n)), cone: (LENS.2, LENS.3), rgb: SIGNAL_RGB[k], cd: LENS.0,
                radius: 0.1, under: 0.0, flags: F_NIGHT | F_SIGNAL });
            let o = out.len() - 4;
            out[o..].copy_from_slice(&[h[17], h[18], h[19], k as f32 + 1.0]);
        }
    }
    out
}
