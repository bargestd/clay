//! Telecom masts (Kobina, 19 Dec 2026): the page's half. A mast is a record (placed in the editor or by the city's list of
//! real sites, world.json `assets`); here each is made once into its instance as it arrives, and on a refresh
//! (src/render/masts.ts: the camera moved, the view changed, the records changed) which are drawn at which level is
//! chosen, into a list per mast kind and level, and one list of all for the far pictures, which the page copies into its
//! instance buffers through views of this memory. Also the red lamp on each mast's top as the light system's record, and
//! what of it is solid to the game's physics.
//!
//! A record (REC floats): kind (tools/masts/mastmesh MASTS), x, y, foot's height, turn about the vertical (three's,
//! counterclockwise from above), scale, paint (0 as the model, 1 aviation red and white, 2 one colour), its colour
//! (0xRRGGBB), age (0 new to 1 rusted), what stands with it (1 guy wires, 2 the fenced compound, 4 the red lamp), two
//! spare.
//!
//! An instance: its matrix (16, three's axes, the mesh's integer units to metres in it) and two vec4s: paint, colour, age,
//! seed; what stands with it, kind, and two spare.
use wasm_bindgen::prelude::*;

pub const REC: usize = 12;
pub const INST: usize = 8;
/// floats a kind's constants (from masts.bin's json, the page): q (a mesh unit, m), height, radius about its axis, its
/// foot's half width, its compound's half width, its guys' reach, its lamp's x, y, z
pub const ARCH: usize = 9;
/// floats a kept mast: axis x, foot y, axis z, height, radius, kind, then the matrix and the instance
const HEAD: usize = 6;
const KEPT: usize = HEAD + 16 + INST;
/// the light system's record (src/render/lights/records.ts writeLight) and its flags: lit at night only, no glow of
/// its own (the mast's far picture draws the lamp itself, at any distance)
pub const LIGHT_REC: usize = 20;
const F_NIGHT_NO_GLOW: f32 = 17.0;
/// floats a solid piece (wasm/accra-phys statics.rs PRIM_REC), its place in the city's metres
pub const PRIM: usize = 14;
/// what it is to the game: as the large billboard's mast (src/render/props.ts): it stops a car and never falls
const P_FIXED: f32 = 12.0;
const GUYS: u32 = 1;
const YARD: u32 = 2;
const LAMP: u32 = 4;
/// the lists reach this much further than the shader's fades: the camera moves this far between two refreshes (m)
const SLACK: f32 = 12.0;

#[wasm_bindgen]
pub struct Masts {
    arch: Vec<f32>,
    kinds: usize,
    recs: Vec<f32>,
    kept: Vec<f32>,
    /// near lists (a kind each), mid lists, then the one far list
    mats: Vec<Vec<f32>>,
    insts: Vec<Vec<f32>>,
    counts: Vec<u32>,
}

#[wasm_bindgen]
impl Masts {
    #[wasm_bindgen(constructor)]
    pub fn new(arch: &[f32]) -> Masts {
        let kinds = arch.len() / ARCH;
        let lists = 2 * kinds + 1;
        Masts { arch: arch.to_vec(), kinds, recs: Vec::new(), kept: Vec::new(), mats: vec![Vec::new(); lists], insts: vec![Vec::new(); lists], counts: vec![0; lists] }
    }

    /// every mast, all of them each time (a few score: the editor changed one)
    pub fn set(&mut self, recs: &[f32]) {
        self.recs.clear();
        self.kept.clear();
        let mut of = vec![0usize; self.kinds];
        for r in recs.chunks_exact(REC) {
            let k = r[0] as usize;
            if r[0] < 0.0 || k >= self.kinds {
                continue;
            }
            let a = &self.arch[k * ARCH..(k + 1) * ARCH];
            let (x, y, z) = (r[1], r[3], -r[2]);
            let (s, c) = r[4].sin_cos();
            let u = a[0] * r[5];
            let what = r[9] as u32;
            let reach = a[2].max(if what & GUYS != 0 { a[5] } else { 0.0 }).max(if what & YARD != 0 { a[4] * 1.42 } else { 0.0 });
            self.kept.extend_from_slice(&[x, y, z, a[1] * r[5], reach * r[5], r[0]]);
            self.kept.extend_from_slice(&[c * u, 0.0, -s * u, 0.0, 0.0, u, 0.0, 0.0, s * u, 0.0, c * u, 0.0, x, y, z, 1.0]);
            // (its own share of rust and wear: from where it stands, so it is the same every time)
            let seed = ((x * 12.9898 + z * 78.233).sin() * 43758.547).rem_euclid(1.0);
            self.kept.extend_from_slice(&[r[6], r[7], r[8], seed, r[9], r[0], 0.0, 0.0]);
            self.recs.extend_from_slice(r);
            of[k] += 1;
        }
        // (the lists sized here, so a refresh never allocates)
        let all = self.kept.len() / KEPT;
        for l in 0..self.mats.len() {
            let n = if l == 2 * self.kinds { all } else { of[l % self.kinds] };
            self.mats[l].clear();
            self.mats[l].resize(n * 16, 0.0);
            self.insts[l].clear();
            self.insts[l].resize(n * INST, 0.0);
            self.counts[l] = 0;
        }
    }

    /// which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the near, mid and
    /// far reach (m, from the camera to the mast's axis). The mid list holds the near ones too: their shadow is the mid
    /// mesh's
    #[allow(clippy::too_many_arguments)]
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, mid: f32, far: f32) {
        let vw = View::of(view);
        self.counts.iter_mut().for_each(|c| *c = 0);
        for r in self.kept.chunks_exact(KEPT) {
            let d = dist(r, cx, cy, cz);
            let half = r[3] * 0.5;
            if d > far + SLACK || !vw.keeps(r[0], r[1] + half, r[2], half.hypot(r[4]) + 1.0, if d < mid { r[3] } else { 0.0 }) {
                continue;
            }
            let k = r[5] as usize;
            for (l, on) in [(k, d < near + SLACK), (self.kinds + k, d < mid + SLACK), (2 * self.kinds, true)] {
                if !on {
                    continue;
                }
                let i = self.counts[l] as usize;
                self.mats[l][i * 16..i * 16 + 16].copy_from_slice(&r[HEAD..HEAD + 16]);
                self.insts[l][i * INST..i * INST + INST].copy_from_slice(&r[HEAD + 16..KEPT]);
                self.counts[l] += 1;
            }
        }
    }

    pub fn count(&self, l: usize) -> u32 {
        self.counts[l]
    }
    pub fn mats_ptr(&self, l: usize) -> *const f32 {
        self.mats[l].as_ptr()
    }
    pub fn insts_ptr(&self, l: usize) -> *const f32 {
        self.insts[l].as_ptr()
    }
    /// masts held
    pub fn total(&self) -> u32 {
        (self.kept.len() / KEPT) as u32
    }

    /// the red lamps as lights: a steady low-intensity obstruction light (32 cd), which only tints the steel round it
    pub fn lights(&self) -> Vec<f32> {
        let mut out = Vec::new();
        for r in self.recs.chunks_exact(REC).filter(|r| r[9] as u32 & LAMP != 0) {
            let a = &self.arch[r[0] as usize * ARCH..];
            let (s, c) = r[4].sin_cos();
            let (lx, ly, lz) = (a[6] * r[5], a[7] * r[5], a[8] * r[5]);
            out.extend_from_slice(&[
                r[1] + c * lx + s * lz, r[3] + ly + 0.3, -r[2] - s * lx + c * lz, 9.0, 0.0, 0.0, 0.0, -2.0, 4.2 * 32.0, 0.12 * 32.0, 0.02 * 32.0, 1.0, 0.15, 0.0,
                F_NIGHT_NO_GLOW, 120.0, 0.0, 0.0, 0.0, 0.0,
            ]);
        }
        out
    }

    /// the compounds' slabs as quads (four corners each, three's axes, `quads`' order) a little over the ground: what keeps
    /// the grass out of them
    pub fn pads(&self) -> Vec<f32> {
        let mut out = Vec::new();
        for r in self.recs.chunks_exact(REC) {
            let e = self.arch[r[0] as usize * ARCH + 4] * r[5];
            if r[9] as u32 & YARD == 0 || e <= 0.0 { continue; }
            let (s, c) = r[4].sin_cos();
            for (x, z) in [(-e, e), (e, e), (e, -e), (-e, -e)] {
                out.extend_from_slice(&[r[1] + c * x + s * z, r[3] + 0.06, -r[2] - s * x + c * z]);
            }
        }
        out
    }

    /// what of them is solid: the mast's foot as a box, its shaft over it as a narrower one, and with its compound the
    /// cabinets along the back (the fence round it is one of the game's own, solid as they are: src/gen/collide.ts)
    pub fn solids(&self) -> Vec<f32> {
        let mut out = Vec::new();
        for r in self.recs.chunks_exact(REC) {
            let a = &self.arch[r[0] as usize * ARCH..];
            let k = r[5];
            let (s, c) = r[4].sin_cos();
            // a box's middle in the mast's frame (x, up, z: three's) and half sizes
            let mut put = |m: [f32; 3], h: [f32; 3]| {
                let (x, z) = (r[1] + (c * m[0] + s * m[2]) * k, -r[2] + (-s * m[0] + c * m[2]) * k);
                // (PRIM_REC's box: half x, half y, half up, turned counterclockwise from east by the mast's turn)
                out.extend_from_slice(&[0.0, x, -z, r[3] + m[1] * k, h[0] * k, h[2] * k, h[1] * k, r[4], P_FIXED, 0.0, -r[4], 0.0, 0.0, 0.0]);
            };
            let (h, foot, yard) = (a[1], a[3].clamp(0.12, 4.0), a[4]);
            let low = h.min(3.0);
            put([0.0, low * 0.5, 0.0], [foot, low * 0.5, foot]);
            if h > low {
                let top = (foot * 0.55).max(0.12);
                put([0.0, (h + low) * 0.5, 0.0], [top, (h - low) * 0.5, top]);
            }
            if r[9] as u32 & YARD != 0 && yard > 0.0 {
                put([-yard + 1.375, 1.0, -yard + 0.85], [0.9, 1.0, 0.42]);
                if yard > 2.6 {
                    put([yard - 1.5, 0.85, -yard + 0.95], [1.07, 0.85, 0.52]);
                }
            }
        }
        out
    }
}

/// the indices of `n` quads of four corners each in order round (the strips' ribbons)
#[wasm_bindgen]
pub fn quads(n: usize) -> Vec<u16> {
    (0..n).flat_map(|k| [0u16, 1, 2, 0, 2, 3].map(|i| (k * 4) as u16 + i)).collect()
}

/// from the camera to a mast's axis, the nearest point of it (the shader's mastDist)
fn dist(r: &[f32], cx: f32, cy: f32, cz: f32) -> f32 {
    let (dx, dy, dz) = (cx - r[0], cy - cy.clamp(r[1], r[1] + r[3]), cz - r[2]);
    (dx * dx + dy * dy + dz * dz).sqrt()
}

/// viewCull.pack's 33 floats (src/render/viewCull.ts; the same as wasm/accra-ads View)
struct View {
    on: bool,
    c: [f32; 3],
    sx: f32,
    sz: f32,
    sun: bool,
    near_keep: f32,
    shadow_max: f32,
    pl: [f32; 24],
}

impl View {
    fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..33]);
        View { on: v[0] > 0.0, c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }

    fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool {
        self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r)
    }

    /// viewCull.keeps: in the view or near, or its shadow can fall in the view
    fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool {
        if !self.on {
            return true;
        }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) {
            return true;
        }
        if h <= 0.0 || !self.sun {
            return false;
        }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let len = ox.hypot(oz);
        if len > self.shadow_max {
            ox *= self.shadow_max / len;
            oz *= self.shadow_max / len;
        }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + len.min(self.shadow_max) / 2.0 + h / 2.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn masts() -> Masts {
        // (two kinds: a 50 m tower with a compound, an 8 m pole)
        Masts::new(&[0.0016, 50.0, 5.0, 3.5, 5.0, 0.0, 1.0, 50.0, 0.0, 0.0005, 8.0, 1.0, 0.5, 0.0, 3.0, 0.0, 8.0, 0.0])
    }
    fn rec(kind: f32, x: f32, y: f32, what: f32) -> [f32; REC] {
        [kind, x, y, 10.0, 0.0, 1.0, 0.0, 0.0, 0.2, what, 0.0, 0.0]
    }

    #[test]
    fn levels_by_distance_to_the_axis_and_mid_holds_the_near_for_its_shadow() {
        let mut m = masts();
        let r: Vec<f32> = [rec(0.0, 30.0, 0.0, 7.0), rec(0.0, 300.0, 0.0, 7.0), rec(1.0, 3000.0, 0.0, 0.0), rec(1.0, 9000.0, 0.0, 0.0), rec(9.0, 0.0, 0.0, 0.0)].concat();
        m.set(&r);
        assert_eq!(m.total(), 4); // (the unknown kind is left out)
        m.select(&[0.0; 33], 0.0, 12.0, 0.0, 70.0, 420.0, 5000.0);
        assert_eq!((m.count(0), m.count(1), m.count(2), m.count(3), m.count(4)), (1, 0, 2, 0, 3));
        // (up at its top, the camera is as near as at its foot)
        m.select(&[0.0; 33], 0.0, 59.0, 0.0, 70.0, 420.0, 5000.0);
        assert_eq!(m.count(0), 1);
        m.select(&[0.0; 33], 0.0, 259.0, 0.0, 70.0, 420.0, 5000.0);
        assert_eq!(m.count(0), 0);
    }

    #[test]
    fn a_turn_carries_the_lamp_and_the_compound_with_the_mesh() {
        let mut m = masts();
        let mut r = rec(0.0, 100.0, 200.0, 7.0);
        r[4] = std::f32::consts::FRAC_PI_2;
        m.set(&r);
        m.select(&[0.0; 33], 100.0, 12.0, -200.0, 70.0, 420.0, 5000.0);
        let k = &m.mats[0];
        // (the lamp's corner of the mesh, 1 m along its x, by the matrix and by lights(): the same place)
        let p = 1.0 / 0.0016;
        let l = m.lights();
        assert_eq!(l.len(), LIGHT_REC);
        assert!((k[12] + k[0] * p - l[0]).abs() < 1e-3 && (k[14] + k[2] * p - l[2]).abs() < 1e-3, "{l:?}");
        // the foot, the shaft, two cabinets
        assert_eq!(m.solids().len(), 4 * PRIM);
        m.set(&rec(1.0, 0.0, 0.0, 0.0));
        assert!(m.lights().is_empty());
        assert_eq!(m.solids().len(), 2 * PRIM);
    }

    #[test]
    fn a_pad_is_under_its_compound_only() {
        let mut m = masts();
        m.set(&[rec(0.0, 100.0, 50.0, YARD as f32), rec(0.0, 0.0, 0.0, 0.0)].concat());
        let p = m.pads();
        assert_eq!(p.len(), 12);
        let mid = [0, 2].map(|k| (0..4).map(|i| p[i * 3 + k]).sum::<f32>() / 4.0);
        assert!((mid[0] - 100.0).abs() < 1e-3 && (mid[1] + 50.0).abs() < 1e-3);
    }

    #[test]
    fn ribbons_corners_go_round() {
        assert_eq!(quads(2), [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    }
}
