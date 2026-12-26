//! The street's vehicles' lamps (src/npc/headlights.ts; its loops until 26 Dec 2026, the same numbers to the bit:
//! tools/occlusion/lampcheck.mjs): where each model's are, how they light, and once a frame the chosen vehicles' written
//! where their shader draws them, straight among this module's moving lights (`Lights::dyn_buf`) and into the night light
//! pass's block (the beams in the air: src/render/lighting/nightLights.ts).
//!
//! Which vehicles is chosen in the simulation as it writes a snapshot (wasm/accra-sim lamps.rs); the page puts their floats
//! into `sel` once a snapshot (`chosen`) and makes one call a frame (`light`, or `pass_only` where there are no local lights).
//! At most `MOST` vehicles, nothing allocated after `new`. The maths is in f64, as the page's numbers are, and rounded where
//! it is stored.

use crate::{Lights, DYN_CAP, F_HEADLAMP, F_TAIL, REC};
use wasm_bindgen::prelude::*;

/// model slots (src/npc/layout.ts N_MODEL)
const MODELS: usize = 48;
/// floats a chosen vehicle, and the most of them (src/npc/layout.ts LAMP_F, LAMPS_MOST; wasm/accra-sim lamps.rs): its places
/// at the last snapshot and now (x, y, z, yaw each), the climb with the steering, the model slot, the light's weight and the
/// beam's, braking (1) or not, how far off
const SEL: usize = 14;
const MOST: usize = 24;
/// floats an entry of the night light pass's block (src/render/lighting/nightLights.ts LAMP_STRIDE)
const ENTRY: usize = 16;
/// numbers a model of `places`: which lamps were found (1 the head lamps, 2 the tail lamps), then five of each
const FOUND: usize = 11;
/// floats a model of the simulation's sizes (src/npc/layout.ts MODEL_STRIDE): length, width first
const SIZES: usize = 5;

/// candela at a lamp's peak per unit of the look's intensity: 200 (the default) is 20,000 cd, a low beam's peak (halogen
/// 15,000 to 20,000 cd, LED more; 7,000 and then 14,000 left the road ahead of a car near black next to a 3,500 cd street
/// lamp's pool, and the beams' haze in the air carried it, 10 Dec 2026)
const CD_PER: f64 = 100.0;
/// a tail lamp's light (both lamps of a car as one: red, a few candela, seen on the road and what stands close behind) and a
/// brake lamp's (the same lamps lit up, as a car behind sees them)
const TAIL_CD: f64 = 3.0;
const BRAKE_CD: f64 = 18.0;
const TAIL_RANGE: f32 = 5.0;
const BRAKE_RANGE: f32 = 8.0;
/// tail and brake lamps' colour (red LED / filtered bulb)
const TAIL_RGB: [f64; 3] = [4.3, 0.06, 0.03];
/// the beam's in-scatter for haze 1 (0.05 until 10 Dec 2026, when the lamps lit the road themselves: the haze had carried
/// the light on the road, as a white see-through wedge)
const BEAM_K: f64 = 0.025;

/// A pair of lamps in the model's frame: their midpoint's place ahead (behind: under nought), height and side, half their
/// separation (0: one lamp), the lens's radius (m)
#[derive(Clone, Copy, Default)]
struct Pair {
    x: f32,
    y: f32,
    z: f32,
    half: f32,
    lens: f32,
}

/// How a model's head lamps light, from its look: the tangents of the cone's half width, half height and aim, the reach, the
/// colour times intensity (the pass's units), the haze; and a lamp's colour times candela, for the local lights
#[derive(Clone, Copy, Default)]
struct Look {
    across: f32,
    down: f32,
    aim: f32,
    reach: f32,
    rgb: [f32; 3],
    haze: f32,
    cd: [f32; 3],
}

/// A chosen vehicle as its vertex shader places it now (src/npc/materials.ts vehicleMaterial): the yaw turns +Z onto the way
/// of travel and the models face +X; nose up on a climb; then turnY(p) = (c x + s z, y, -s x + c z)
struct Here {
    p: [f64; 3],
    c: f64,
    s: f64,
    slope: f64,
    /// ahead, along the slope (unit)
    f: [f64; 3],
}

impl Here {
    #[inline]
    fn of(v: &[f32], alpha: f64, ox: f64, oy: f64) -> Here {
        let g = |i: usize| v[i] as f64;
        let at = |i: usize| g(i) + (g(i + 4) - g(i)) * alpha;
        let yaw = at(3) - std::f64::consts::PI / 2.0;
        let (c, s) = (yaw.cos(), yaw.sin());
        let slope = g(8).floor() / 4000.0 - 0.5;
        let inv = 1.0 / (1.0 + slope * slope).sqrt();
        Here { p: [at(0) + ox, at(1), at(2) - oy], c, s, slope, f: [c * inv, slope * inv, -s * inv] }
    }
    /// where a pair's midpoint is in the world
    #[inline]
    fn world(&self, l: &Pair) -> [f64; 3] {
        let (x, z) = (l.x as f64, l.z as f64);
        [
            self.p[0] + self.c * x + self.s * z,
            self.p[1] + (l.y as f64 + x * self.slope),
            self.p[2] - self.s * x + self.c * z,
        ]
    }
}

#[wasm_bindgen]
pub struct Lamps {
    /// beyond this (m) a vehicle's two head lamps are one light between them with both lamps' light (Quality.lightsMergeAt)
    merge_at: f64,
    /// entries the pass's block has room for (0: no pass)
    room: usize,
    heads: [Pair; MODELS],
    tails: [Pair; MODELS],
    looks: [Look; MODELS],
    sel: Vec<f32>,
    n: usize,
    ox: f64,
    oy: f64,
    block: Vec<f32>,
    /// the pass's entries written by the last frame's call, and how many of the chosen have a beam
    pub passed: u32,
    pub beams: u32,
}

#[wasm_bindgen]
impl Lamps {
    /// `room`: entries of the night light pass's block (0: no pass)
    #[wasm_bindgen(constructor)]
    pub fn new(room: u32, merge_at: f64) -> Lamps {
        let room = room as usize;
        Lamps {
            merge_at, room, heads: [Pair::default(); MODELS], tails: [Pair::default(); MODELS], looks: [Look::default(); MODELS],
            sel: vec![0.0; MOST * SEL], n: 0, ox: 0.0, oy: 0.0, block: vec![0.0; room * ENTRY], passed: 0, beams: 0,
        }
    }

    /// Where every model's lamps are: `found`, FOUND numbers a model, as its geometry has them (wasm/accra-cars `lamps`), and a
    /// guess from its size (`sizes`, `heights`) for one with none
    pub fn places(&mut self, found: &[f32], sizes: &[f32], heights: &[f32]) {
        for (m, ((f, s), &h)) in found.chunks_exact(FOUND).zip(sizes.chunks_exact(SIZES)).zip(heights).take(MODELS).enumerate() {
            let pair = |o: usize| Pair { x: f[o], y: f[o + 1], z: f[o + 2], half: f[o + 3], lens: f[o + 4] };
            let (len, wid, hgt, had) = (s[0] as f64, s[1] as f64, h as f64, f[0] as u32);
            self.heads[m] = if had & 1 != 0 { pair(1) } else {
                Pair { x: (len * 0.5) as f32, y: (hgt / 3.0) as f32, z: 0.0, half: (0.35 * wid) as f32, lens: 0.1 }
            };
            self.tails[m] = if had & 2 != 0 { pair(6) } else {
                Pair { x: (-len * 0.5) as f32, y: (hgt * 0.45) as f32, z: 0.0, half: (0.38 * wid) as f32, lens: 0.08 }
            };
        }
    }

    /// checking: model `m`'s head lamps and tail lamps, five numbers each
    pub fn placed(&self, m: u32) -> Vec<f32> {
        [&self.heads, &self.tails].iter().filter_map(|t| t.get(m as usize)).flat_map(|p| [p.x, p.y, p.z, p.half, p.lens]).collect()
    }

    /// How model `m`'s head lamps light (src/npc/headlights.ts HeadlightLook: the same names and units)
    #[allow(clippy::too_many_arguments)]
    pub fn look(&mut self, m: u32, length: f64, spread: f64, spread_v: f64, aim: f64, intensity: f64, warmth: f64, haze: f64) {
        let Some(l) = self.looks.get_mut(m as usize) else { return };
        let rad = std::f64::consts::PI / 180.0;
        // warm halogen (about 3,200 K) to a cool LED (about 6,000 K), linear
        let (w, k) = (warmth.clamp(0.0, 1.0), intensity.max(0.0));
        let (r, g, b) = (0.9 + 0.1 * w, 0.95 - 0.13 * w, 1.0 - 0.4 * w);
        // (the same colour of luminance 1, times candela, for the local lights)
        let cd = k * CD_PER / (0.2126 * r + 0.7152 * g + 0.0722 * b);
        *l = Look {
            across: (spread.clamp(3.0, 60.0) * rad).tan() as f32,
            down: (spread_v.clamp(1.0, 40.0) * rad).tan() as f32,
            aim: (aim.clamp(-10.0, 20.0) * rad).tan() as f32,
            reach: length.clamp(4.0, 120.0) as f32,
            rgb: [(k * r) as f32, (k * g) as f32, (k * b) as f32],
            // (haze 1: about as much as a humid night by the sea shows, in the pass's units)
            haze: (haze.max(0.0) * BEAM_K) as f32,
            cd: [(r * cd) as f32, (g * cd) as f32, (b * cd) as f32],
        };
    }

    /// where a new snapshot's chosen vehicles go (SEL floats each)
    pub fn sel_ptr(&mut self) -> *mut f32 {
        self.sel.as_mut_ptr()
    }
    /// They are in: `n` of them, the snapshot's origin (east, north); `beams` false: none shows its beam
    pub fn chosen(&mut self, n: u32, ox: f64, oy: f64, beams: bool) {
        self.n = (n as usize).min(MOST);
        (self.ox, self.oy) = (ox, oy);
        self.beams = 0;
        for v in self.sel.chunks_exact_mut(SEL).take(self.n) {
            if !beams {
                v[11] = 0.0;
            }
            self.beams += (v[11] > 0.0) as u32;
        }
    }

    /// Once a frame at night: every chosen vehicle's lamps where they are now (`alpha`: how far between its two places),
    /// among `lights`' moving lights from the `at`th on, two head lamps (one on a motorbike, one for both far off) and the
    /// tail lamps as one; and into the pass's block the ones whose beam shows. How many lights were written.
    /// `reach`: the head lamps' reach as a share of their look's length (Quality.lightsBeamReach)
    pub fn light(&mut self, lights: &mut Lights, at: u32, alpha: f64, haze: f64, reach: f64) -> u32 {
        self.frame(Some((&mut lights.dyn_buf, reach)), at as usize, alpha, haze)
    }
    /// The same with no local lights: every chosen vehicle in the pass's block, which lights the surfaces too
    pub fn pass_only(&mut self, alpha: f64, haze: f64) {
        self.frame(None, 0, alpha, haze);
    }
    /// the pass's block (ENTRY floats an entry, `passed` of them)
    pub fn block_ptr(&self) -> *const f32 {
        self.block.as_ptr()
    }
}

impl Lamps {
    fn frame(&mut self, mut lights: Option<(&mut Vec<f32>, f64)>, at: usize, alpha: f64, haze: f64) -> u32 {
        let (mut lit, mut passed) = (0usize, 0usize);
        for v in self.sel.chunks_exact(SEL).take(self.n) {
            let here = Here::of(v, alpha, self.ox, self.oy);
            let m = (v[9] as usize).min(MODELS - 1);
            let (head, tail, look) = (&self.heads[m], &self.tails[m], &self.looks[m]);
            let (h, f) = (here.world(head), here.f);
            let (w, beam) = (v[10] as f64, v[11]);
            if passed < self.room && (lights.is_none() || beam > 0.0) {
                let o = passed * ENTRY;
                self.block[o..o + ENTRY].copy_from_slice(&[
                    h[0] as f32, h[1] as f32, h[2] as f32, look.reach,
                    f[0] as f32, f[1] as f32, f[2] as f32, head.half,
                    (look.rgb[0] as f64 * w) as f32, (look.rgb[1] as f64 * w) as f32, (look.rgb[2] as f64 * w) as f32,
                    (look.haze as f64 * haze * beam as f64) as f32,
                    look.across, look.down, look.aim, head.lens,
                ]);
                passed += 1;
            }
            let Some((buf, reach)) = lights.as_mut() else { continue };
            if w <= 0.0 {
                continue;
            }
            // ---- the local lights: each head lamp where it is, then the tail lamps as one
            let sep = head.half as f64;
            let two = sep > 0.0 && (v[13] as f64) < self.merge_at;
            let n = if two { 3 } else { 2 };
            if at + lit + n > DYN_CAP {
                continue;
            }
            // (both lamps as one light: twice the light, and their half spacing, where the coronas draw each lamp's glow)
            let both = if sep > 0.0 && !two { 2.0 } else { 1.0 };
            for side in if two { &[-1.0f64, 1.0][..] } else { &[0.0][..] } {
                let (e, o) = (side * sep, (at + lit) * REC);
                buf[o..o + REC].copy_from_slice(&[
                    (h[0] + here.s * e) as f32, h[1] as f32, (h[2] + here.c * e) as f32, (look.reach as f64 * *reach) as f32,
                    f[0] as f32, f[1] as f32, f[2] as f32, look.aim,
                    (look.cd[0] as f64 * w * both) as f32, (look.cd[1] as f64 * w * both) as f32, (look.cd[2] as f64 * w * both) as f32,
                    (1.0 / look.across as f64) as f32,
                    head.lens, (1.0 / look.down as f64) as f32, F_HEADLAMP as f32, 0.0,
                    if both == 2.0 { head.half } else { 0.0 }, 0.0, 0.0, 0.0,
                ]);
                lit += 1;
            }
            let (t, brake, o) = (here.world(tail), v[12] > 0.0, (at + lit) * REC);
            let cd = if brake { BRAKE_CD } else { TAIL_CD } * w.min(1.0);
            // (a spot facing back: full to 40 degrees off its axis, gone by 85; its word 13 their half spacing)
            buf[o..o + REC].copy_from_slice(&[
                t[0] as f32, t[1] as f32, t[2] as f32, if brake { BRAKE_RANGE } else { TAIL_RANGE },
                -f[0] as f32, -f[1] as f32, -f[2] as f32, 0.0872,
                (TAIL_RGB[0] * cd) as f32, (TAIL_RGB[1] * cd) as f32, (TAIL_RGB[2] * cd) as f32, 0.766,
                (tail.lens as f64).max(tail.half as f64 * 0.8) as f32, tail.half, F_TAIL as f32, 0.0,
                0.0, 0.0, 0.0, 0.0,
            ]);
            lit += 1;
        }
        self.passed = passed as u32;
        lit as u32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a car 10 m east and 20 m south of the origin at (100, 200), driving north on the level; model 3
    fn car(l: &mut Lamps, k: usize, beam: f32, away: f32) {
        let pi = std::f32::consts::PI;
        let v = [10.0, 5.0, 20.0, pi, 10.0, 5.0, 16.0, pi, 2000.0, 3.0, 1.0, beam, 0.0, away];
        l.sel[k * SEL..k * SEL + SEL].copy_from_slice(&v);
    }
    fn lamps(room: u32) -> Lamps {
        let mut l = Lamps::new(room, 25.0);
        let (mut found, mut sizes, heights) = (vec![0.0f32; MODELS * FOUND], vec![0.0f32; MODELS * SIZES], vec![1.5f32; MODELS]);
        for m in 0..MODELS { sizes[m * SIZES] = 4.0; sizes[m * SIZES + 1] = 2.0; }
        found[3 * FOUND..4 * FOUND].copy_from_slice(&[1.0, 2.0, 0.6, 0.0, 0.7, 0.1, 0.0, 0.0, 0.0, 0.0, 0.0]);
        l.places(&found, &sizes, &heights);
        for m in 0..MODELS as u32 { l.look(m, 30.0, 24.0, 12.0, 1.0, 200.0, 0.55, 1.0); }
        l
    }

    #[test]
    fn each_lamp_is_where_the_car_is_now() {
        let (mut l, mut k) = (lamps(4), Lights::new());
        car(&mut l, 0, 1.0, 12.0);
        l.chosen(1, 100.0, 200.0, true);
        assert_eq!(l.beams, 1);
        // half way between its places: 18 m south of the origin, whose north is 200: z = 18 - 200
        assert_eq!(l.light(&mut k, 0, 0.5, 1.0, 1.0), 3);
        let r = |i: usize| k.dyn_buf[i * REC..i * REC + REC].to_vec();
        // (north is -z: the lamps 2 m ahead, one either side)
        for (i, x) in [(0, 110.0 - 0.7), (1, 110.0 + 0.7)] {
            let q = r(i);
            assert!((q[0] - x).abs() < 1e-3 || (q[0] - (220.0 - x)).abs() < 1e-3, "{q:?}");
            assert!((q[1] - 5.6).abs() < 1e-3 && (q[2] - (-182.0 - 2.0)).abs() < 1e-3, "{q:?}");
            assert!((q[6] + 1.0).abs() < 1e-3 && q[14] == F_HEADLAMP as f32 && q[16] == 0.0, "{q:?}");
        }
        // the tail lamps, not found in the model: 2 m behind, at the guess's height
        let t = r(2);
        assert!((t[0] - 110.0).abs() < 1e-3 && (t[1] - 5.675).abs() < 1e-3 && (t[2] + 180.0).abs() < 1e-3 && t[14] == F_TAIL as f32, "{t:?}");
        assert_eq!(l.passed, 1);
        assert!((l.block[0] - 110.0).abs() < 1e-3 && l.block[7] == 0.7);
    }

    #[test]
    fn far_off_the_two_are_one() {
        let (mut l, mut k) = (lamps(4), Lights::new());
        car(&mut l, 0, 0.0, 40.0);
        l.chosen(1, 0.0, 0.0, true);
        assert_eq!(l.light(&mut k, 5, 1.0, 1.0, 1.0), 2);
        assert_eq!(k.dyn_buf[5 * REC + 16], 0.7);
        // (no beam, so nothing for the pass; and with no local lights every one goes to it)
        assert_eq!(l.passed, 0);
        l.pass_only(1.0, 1.0);
        assert_eq!(l.passed, 1);
    }

    #[test]
    fn no_more_than_there_is_room_for() {
        let (mut l, mut k) = (lamps(2), Lights::new());
        for i in 0..MOST { car(&mut l, i, 1.0, 5.0); }
        l.chosen(100, 0.0, 0.0, true);
        assert_eq!(l.light(&mut k, 250, 0.0, 1.0, 1.0), 6);
        assert_eq!(l.passed, 2);
        l.chosen(3, 0.0, 0.0, false);
        l.light(&mut k, 0, 0.0, 1.0, 1.0);
        assert_eq!((l.passed, l.beams), (0, 0));
    }
}
