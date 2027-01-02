//! The street's vehicles' models as the graphics card takes them (src/npc/carLevels.ts; loops of src/npc/assets.ts and
//! src/npc/headlights.ts until 26 Dec 2026, the same bytes: tools/npc/carload.mjs): a packed level's vertices taken apart
//! into the arrays its program reads, its triangles with the windows or the cabin taken out, and where its lamps are.
//!
//! One `Level`, used again for every geometry: `start`; for each packed part `room` (where its bytes go: the page or the
//! worker copies them there out of the file) and `add`; then `done`. The answers are read through the pointers, once each,
//! into the buffers that are handed on. Its room grows to the largest level (a megabyte or two) and stays.
//!
//! A packed vertex (tools/npc/pack_models.py, carpack.py) is 20 bytes: its place (3 x f32), its normal (3 x i8), its part,
//! its colour and occlusion (4 x u8); the near levels' 24: and its place on the atlas (2 x u16). Corners are u16 or u32.
use wasm_bindgen::prelude::*;

mod loose;
mod wear;
/// what comes off a vehicle, out of its own model (loose.rs): its corners are in `narrow` or in `broad`, the other empty
#[wasm_bindgen]
pub fn loose_part(pos: &[f32], pm: &[u8], col: &[u8], narrow: &[u16], broad: &[u32], what: u32) -> Vec<u32> {
    if broad.is_empty() { loose::part(pos, pm, col, narrow.iter().map(|&v| v as u32), what) } else { loose::part(pos, pm, col, broad.iter().copied(), what) }
}
/// the square of patterns dirt, mud, rust and soot are laid by (wear.rs), `n` by `n`, four bytes each
#[wasm_bindgen]
pub fn wear_tile(n: u32) -> Vec<u8> {
    wear::tile(n as usize)
}

/// the part of a vertex (the low five bits of its byte): glass, head lamps, tail lamps, and the cabin's trim, seats, dash and
/// wheel (tools/npc/cars.py, cabin.py)
const PART: u8 = 31;
const GLASS: u8 = 3;
const HEAD: u8 = 7;
const TAIL: u8 = 8;
const CABIN: std::ops::RangeInclusive<u8> = 10..=12;

/// what `done` does (src/npc/carLevels.ts): the triangles in two; the windows as their own draw and the cabin kept (else the
/// windows stay in the body and the cabin, which closed glass would hide, is left out); an okada, whose few panes (lamp covers)
/// stay where they are; also the corners without the cabin (a measuring switch); corners of four bytes, whatever they need
pub const SPLIT: u32 = 1;
pub const PANE: u32 = 2;
pub const OKADA: u32 = 4;
pub const PLAIN: u32 = 8;
pub const WIDE: u32 = 16;

/// wasm/accra-cabin fair.rs `oct`, back
fn unoct(b: [u8; 3]) -> [f32; 3] {
    let w = b[0] as u32 | (b[1] as u32) << 8 | (b[2] as u32) << 16;
    let g = |v: u32| v as f32 / 4095.0 * 2.0 - 1.0;
    let (x, z) = (g(w & 4095), g(w >> 12));
    let y = 1.0 - x.abs() - z.abs();
    let t = (-y).max(0.0);
    let n = [x - t * if x >= 0.0 { 1.0 } else { -1.0 }, y, z - t * if z >= 0.0 { 1.0 } else { -1.0 }];
    let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt();
    n.map(|v| v / l)
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Level {
    raw: Vec<u8>,
    /// the part whose bytes are in `raw`: vertices, bytes each, corners, four bytes each or two
    part: (usize, usize, usize, bool),
    pos: Vec<f32>,
    nrm: Vec<i8>,
    /// the same to a fortieth of a degree, four numbers a vertex (the last nothing): only where a part's came that fine (`add`)
    fine: Vec<i16>,
    col: Vec<u8>,
    /// each vertex's part byte and its model slot
    pm: Vec<u8>,
    uv: Vec<u16>,
    /// the corners: the body's, the windows', the ones without the cabin
    lists: [Vec<u32>; 3],
    narrow: [Vec<u16>; 3],
    wide: bool,
    lamps: [f32; 11],
}

#[wasm_bindgen]
impl Level {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Level {
        Level::default()
    }

    /// a new geometry: nothing in it yet
    pub fn start(&mut self) {
        self.pos.clear();
        self.nrm.clear();
        self.fine.clear();
        self.col.clear();
        self.pm.clear();
        self.uv.clear();
        self.lists.iter_mut().for_each(Vec::clear);
    }

    /// Room for a packed part's bytes: `nv` vertices of `size` bytes, then `ni` corners of four bytes (`wide`) or two
    pub fn room(&mut self, nv: u32, size: u32, ni: u32, wide: bool) -> *mut u8 {
        let p = (nv as usize, (size as usize).max(20), ni as usize, wide);
        self.part = p;
        self.raw.resize(p.0 * p.1 + p.2 * if wide { 4 } else { 2 }, 0);
        self.raw.as_mut_ptr()
    }

    /// The bytes are in: the part added after those before it, its vertices of model `slot`
    /// `oct`: its three bytes of normal are an octahedron's twelve bits twice (wasm/accra-cabin fair.rs: a near body's, made even), not x, y and z in a byte each
    pub fn add(&mut self, slot: u8, oct: bool) {
        let (nv, size, _, wide) = self.part;
        let (verts, corners) = self.raw.split_at(nv * size);
        let v0 = (self.pm.len() / 2) as u32;
        self.pos.reserve(nv * 3);
        self.nrm.reserve(nv * 3);
        self.col.reserve(nv * 4);
        self.pm.reserve(nv * 2);
        let f = |b: &[u8]| f32::from_le_bytes([b[0], b[1], b[2], b[3]]);
        let h = |b: &[u8]| u16::from_le_bytes([b[0], b[1]]);
        for v in verts.chunks_exact(size) {
            self.pos.extend_from_slice(&[f(&v[0..4]), f(&v[4..8]), f(&v[8..12])]);
            if oct {
                let n = unoct([v[12], v[13], v[14]]);
                self.nrm.extend_from_slice(&n.map(|x| (x * 127.0).round() as i8));
                self.fine.extend_from_slice(&[(n[0] * 32767.0) as i16, (n[1] * 32767.0) as i16, (n[2] * 32767.0) as i16, 0]);
            } else {
                self.nrm.extend_from_slice(&[v[12] as i8, v[13] as i8, v[14] as i8]);
            }
            self.pm.extend_from_slice(&[v[15], slot]);
            self.col.extend_from_slice(&v[16..20]);
        }
        if size >= 24 {
            self.uv.reserve(nv * 2);
            for v in verts.chunks_exact(size) {
                self.uv.extend_from_slice(&[h(&v[20..22]), h(&v[22..24])]);
            }
        }
        let list = &mut self.lists[0];
        if wide {
            list.extend(corners.chunks_exact(4).map(|c| v0 + u32::from_le_bytes([c[0], c[1], c[2], c[3]])));
        } else {
            list.extend(corners.chunks_exact(2).map(|c| v0 + h(c) as u32));
        }
    }

    /// A geometry the page holds already (the car editor's, edited): its vertices' part bytes and slots, its corners
    pub fn given(&mut self, pm: &[u8], corners: &[u32]) {
        self.start();
        self.pm.extend_from_slice(pm);
        self.lists[0].extend_from_slice(corners);
    }

    /// All its parts are in: its corners as `how` says (SPLIT, PANE, OKADA, PLAIN, WIDE), and its lamps
    pub fn done(&mut self, how: u32) {
        let n = self.pm.len() / 2;
        self.wide = how & WIDE != 0 || n >= 65536;
        if how & SPLIT != 0 {
            self.split(how & PANE != 0, how & OKADA != 0, how & PLAIN != 0);
        }
        self.lamps = [0.0; 11];
        if self.pos.len() == n * 3 {
            for (k, at, part, side) in [(1.0, 1, HEAD, 1.0f32), (2.0, 6, TAIL, -1.0)] {
                if let Some(l) = lamps(&self.pos, &self.pm, part, side) {
                    self.lamps[0] += k;
                    self.lamps[at..at + 5].copy_from_slice(&l);
                }
            }
        }
        if !self.wide {
            for (to, from) in self.narrow.iter_mut().zip(&self.lists) {
                to.clear();
                to.extend(from.iter().map(|&c| c as u16));
            }
        }
    }

    pub fn vertices(&self) -> u32 {
        (self.pm.len() / 2) as u32
    }
    /// its corners are of four bytes (else two)
    pub fn wide(&self) -> bool {
        self.wide
    }
    /// how many corners list `k` has: 0 the body's, 1 the windows' (none: they are in the body), 2 those without the cabin
    pub fn corners(&self, k: u32) -> u32 {
        self.lists[k as usize].len() as u32
    }
    pub fn corners_ptr(&self, k: u32) -> *const u8 {
        if self.wide { self.lists[k as usize].as_ptr() as *const u8 } else { self.narrow[k as usize].as_ptr() as *const u8 }
    }
    pub fn pos_ptr(&self) -> *const f32 {
        self.pos.as_ptr()
    }
    pub fn fine_ptr(&self) -> *const i16 {
        self.fine.as_ptr()
    }
    /// whether all of it came fine (a geometry of several parts is fine or not as one)
    pub fn fine(&self) -> bool {
        !self.fine.is_empty() && self.fine.len() / 4 == self.pm.len() / 2
    }
    pub fn nrm_ptr(&self) -> *const i8 {
        self.nrm.as_ptr()
    }
    pub fn col_ptr(&self) -> *const u8 {
        self.col.as_ptr()
    }
    pub fn pm_ptr(&self) -> *const u8 {
        self.pm.as_ptr()
    }
    pub fn uv_ptr(&self) -> *const u16 {
        self.uv.as_ptr()
    }
    /// eleven numbers: which lamps it has (1 head lamps, 2 tail lamps), then five of each: the place of a pair's middle ahead
    /// of the model's (behind: under nought), its height and side, half the lamps' separation (0: one lamp), the lens's radius
    pub fn lamps_ptr(&self) -> *const f32 {
        self.lamps.as_ptr()
    }
}

impl Level {
    fn split(&mut self, pane: bool, okada: bool, plain: bool) {
        let all = std::mem::take(&mut self.lists[0]);
        let part = |c: u32| self.pm[c as usize * 2] & PART;
        let [keep, glass, bare] = &mut self.lists;
        glass.clear();
        bare.clear();
        // (a triangle's part is its first corner's)
        for t in all.chunks_exact(3) {
            let p = part(t[0]);
            if pane && !okada && p == GLASS {
                glass.extend_from_slice(t);
            } else if pane || !CABIN.contains(&p) {
                keep.extend_from_slice(t);
            }
        }
        if keep.len() == all.len() {
            *keep = all;
        } else if pane && plain {
            bare.extend(all.chunks_exact(3).filter(|t| !CABIN.contains(&part(t[0]))).flatten());
        }
    }
}

/// The middles and the lens of a level's lamps of `part`, ahead of its middle (`side` 1) or behind it (-1), left (z under
/// nought) and right; None: it has none there. In f64 and in the page's order, so the numbers are the TypeScript's
fn lamps(pos: &[f32], pm: &[u8], part: u8, side: f32) -> Option<[f32; 5]> {
    let mine = || {
        pos.chunks_exact(3).zip(pm.chunks_exact(2)).filter(move |(v, p)| p[0] & PART == part && v[0] * side > 0.0)
            .map(|(v, _)| (usize::from(!(v[2] < 0.0)), [v[0] as f64, v[1] as f64, v[2] as f64]))
    };
    let (mut c, mut n) = ([[0.0f64; 3]; 2], [0.0f64; 2]);
    for (k, v) in mine() {
        (0..3).for_each(|i| c[k][i] += v[i]);
        n[k] += 1.0;
    }
    if n == [0.0; 2] {
        return None;
    }
    for k in 0..2 {
        if n[k] > 0.0 {
            c[k].iter_mut().for_each(|x| *x /= n[k]);
        }
    }
    // the lens: how far its vertices reach from their side's middle
    let r = mine().fold(0.0f64, |r, (k, v)| r.max(long([v[0] - c[k][0], v[1] - c[k][1], v[2] - c[k][2]])));
    let (left, right) = (n[0] > 0.0, n[1] > 0.0);
    let mid = |i: usize| if left && right { (c[0][i] + c[1][i]) / 2.0 } else { c[usize::from(!left)][i] };
    // (one lamp in the middle, a motorbike's, or a pair; a side missing is the other's mirror)
    let zl = if left { c[0][2] } else { -c[1][2] };
    let zr = if right { c[1][2] } else { -c[0][2] };
    let single = zl.abs() < 0.15 && zr.abs() < 0.15;
    let z = if single { mid(2) } else if left && right { (zl + zr) / 2.0 } else { 0.0 };
    let half = if single { 0.0 } else { (zl.abs() + zr.abs()) / 2.0 };
    Some([mid(0) as f32, mid(1) as f32, z as f32, half as f32, r.clamp(0.05, 0.4) as f32])
}

/// how long a vector is, as JavaScript's Math.hypot adds it up (over its greatest, what each sum loses taken off the next)
fn long(v: [f64; 3]) -> f64 {
    let m = v.iter().fold(0.0f64, |m, c| m.max(c.abs()));
    if m == 0.0 {
        return 0.0;
    }
    let (mut sum, mut lost) = (0.0f64, 0.0f64);
    for c in v {
        let n = c.abs() / m;
        let (add, was) = (n * n - lost, sum);
        sum = was + add;
        lost = (sum - was) - add;
    }
    sum.sqrt() * m
}

#[cfg(test)]
mod tests {
    use super::*;

    /// packed vertices of `size` bytes, one a (place, part)
    fn pack(v: &[([f32; 3], u8)], size: usize, corners: &[u16]) -> Vec<u8> {
        let mut b = Vec::new();
        for (i, (p, part)) in v.iter().enumerate() {
            p.iter().for_each(|x| b.extend(x.to_le_bytes()));
            b.extend([127, 0x81, 0, *part, i as u8, 2, 3, 4]);
            if size == 24 {
                b.extend(700u16.to_le_bytes());
                b.extend((i as u16).to_le_bytes());
            }
        }
        corners.iter().for_each(|c| b.extend(c.to_le_bytes()));
        b
    }
    fn read(l: &mut Level, v: &[([f32; 3], u8)], size: usize, corners: &[u16], slot: u8) {
        let b = pack(v, size, corners);
        l.room(v.len() as u32, size as u32, corners.len() as u32, false);
        l.raw.copy_from_slice(&b);
        l.add(slot, false);
    }

    #[test]
    fn two_parts_make_one() {
        let mut l = Level::new();
        l.start();
        read(&mut l, &[([1.0, 2.0, 3.0], 5), ([4.0, 5.0, 6.0], 5), ([0.0; 3], 5)], 20, &[0, 1, 2], 9);
        read(&mut l, &[([7.0, 8.0, 9.0], 40), ([0.0; 3], 0), ([0.0; 3], 0)], 20, &[2, 1, 0], 11);
        l.done(0);
        assert_eq!((l.vertices(), l.corners(0), l.corners(1), l.wide()), (6, 6, 0, false));
        assert_eq!(l.pos[9..12], [7.0, 8.0, 9.0]);
        assert_eq!(l.pm[..2], [5, 9]);
        assert_eq!(l.pm[6..8], [40, 11]);
        assert_eq!(l.nrm[..3], [127, -127, 0]);
        assert_eq!(l.narrow[0], [0, 1, 2, 5, 4, 3]);
        assert!(l.uv.is_empty());
        // (again, one near level: nothing is left of the last)
        l.start();
        read(&mut l, &[([1.0, 2.0, 3.0], 5), ([4.0, 5.0, 6.0], 5), ([0.0; 3], 5)], 24, &[0, 1, 2], 9);
        l.done(WIDE);
        assert_eq!((l.vertices(), l.corners(0), l.wide()), (3, 3, true));
        assert_eq!(l.uv, [700, 0, 700, 1, 700, 2]);
        assert_eq!(l.lists[0], [0, 1, 2]);
    }

    #[test]
    fn windows_apart_or_the_cabin_out() {
        // a triangle of paint, one of glass, one of a seat
        let v = [([0.0; 3], 1), ([0.0; 3], 1), ([0.0; 3], 1), ([0.0; 3], 3 + 64), ([0.0; 3], 3), ([0.0; 3], 3), ([0.0; 3], 11), ([0.0; 3], 11), ([0.0; 3], 11)];
        let all = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        let how = |h: u32| {
            let mut l = Level::new();
            l.start();
            read(&mut l, &v, 24, &all, 2);
            l.done(h);
            l.lists
        };
        assert_eq!(how(SPLIT | PANE), [vec![0, 1, 2, 6, 7, 8], vec![3, 4, 5], vec![]]);
        assert_eq!(how(SPLIT | PANE | PLAIN)[2], [0, 1, 2, 3, 4, 5]);
        assert_eq!(how(SPLIT), [vec![0, 1, 2, 3, 4, 5], vec![], vec![]]);
        assert_eq!(how(SPLIT | PANE | OKADA)[0].len(), 9);
        assert_eq!(how(0)[0].len(), 9);
        // the editor's own arrays give the same
        let mut l = Level::new();
        l.given(&v.iter().flat_map(|(_, p)| [*p, 2]).collect::<Vec<u8>>(), &all.map(u32::from));
        l.done(SPLIT | PANE | WIDE);
        assert_eq!((l.lists[0].len(), l.lists[1].len(), l.lamps[0]), (6, 3, 0.0));
    }

    #[test]
    fn a_pair_of_lamps_a_single_one_and_a_mirrored_one() {
        let side = |z: f32| [([2.0, 0.6, z - 0.1], HEAD), ([2.0, 0.6, z + 0.1], HEAD), ([2.0, 0.8, z], HEAD)];
        let of = |v: &[([f32; 3], u8)]| {
            let mut l = Level::new();
            l.start();
            read(&mut l, v, 20, &[], 0);
            l.done(0);
            l.lamps
        };
        let near = |a: &[f32], b: &[f32]| assert!(a.iter().zip(b).all(|(x, y)| (x - y).abs() < 1e-3), "{a:?} {b:?}");
        let pair = of(&[side(-0.7), side(0.7)].concat());
        near(&pair[..6], &[1.0, 2.0, 0.66667, 0.0, 0.7, 0.13333]);
        near(&of(&side(0.7))[..5], &[1.0, 2.0, 0.66667, 0.0, 0.7]);
        // (the one in the middle: the middle of its two halves' middles)
        near(&of(&side(0.0))[..5], &[1.0, 2.0, 0.65, -0.025, 0.0]);
        // (nothing of the kind, and head lamps' vertices behind the middle)
        assert_eq!(of(&[([2.0, 0.6, 0.0], 1), ([-2.0, 0.6, 0.0], HEAD)])[0], 0.0);
        assert_eq!(of(&[([-2.0, 0.6, 0.0], TAIL)])[0], 2.0);
    }
}
