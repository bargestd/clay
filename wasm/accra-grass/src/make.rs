//! What the grass is made of (20 Dec 2026, CLAUDE.md "Everything that can be Rust/wasm is Rust/wasm"): the tiles of
//! blades and the blades' noise texture, ported from src/grass/blades.ts and noise.ts, the same numbers bit for bit
//! (tools/grass/portcheck.mjs, which keeps the TypeScript).
use wasm_bindgen::prelude::*;

/// the TypeScript's seeded numbers (mulberry32)
pub struct Rng(u32);
impl Rng {
    pub fn new(seed: u32) -> Rng { Rng(seed) }
    #[inline]
    pub fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x6d2b79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (t ^ (t >> 14)) as f64 / 4294967296.0
    }
    #[inline]
    pub fn r(&mut self, a: f64, z: f64) -> f64 { a + (z - a) * self.next() }
}

// side (-1 left, 1 right, 0 middle), height slot (0 the foot .. 3 the tip), a tuft's blade (1..3; 0 the foot)
const FINE: (&[f32], &[u16]) = (&[-1., 0., 0., 1., 0., 0., -1., 1., 0., 1., 1., 0., -1., 2., 0., 1., 2., 0., 0., 3., 0.], &[0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
const TRI: (&[f32], &[u16]) = (&[-1., 0., 0., 1., 0., 0., 0., 3., 0.], &[0, 1, 2]);
const TUFT: (&[f32], &[u16]) = (&[-1., 0., 0., 1., 0., 0., 0., 3., 1., 0., 3., 2., 0., 3., 3.], &[0, 1, 2, 0, 1, 3, 0, 1, 4]);
// a mown blade: its top a cut, two corners wide, not a tip (20 Dec 2026, Kobina: "if grass is mowed the top of the blades
// look cut"); near, with a middle pair so that it curves
const CUT: (&[f32], &[u16]) = (&[-1., 0., 0., 1., 0., 0., -1., 2., 0., 1., 2., 0.], &[0, 1, 2, 2, 1, 3]);
const CUT_FINE: (&[f32], &[u16]) = (&[-1., 0., 0., 1., 0., 0., -1., 1., 0., 1., 1., 0., -1., 2., 0., 1., 2., 0.], &[0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5]);

/// A tile: `n` x `n` blades (tufts) jittered over a `size` m square, the triangles by the blades' shares, lowest first.
/// shape: 0 fine, 1 a triangle, 2 a tuft, 3 a mown blade, 4 a mown blade near. Each array is taken once.
#[wasm_bindgen]
pub struct Tile { pos: Vec<f32>, blade: Vec<f32>, index: Vec<u16>, pub per: u32 }
#[wasm_bindgen]
impl Tile {
    #[wasm_bindgen(constructor)]
    pub fn new(n: u32, size: f64, shape: u32, seed: u32) -> Tile {
        let (shp, tris) = match shape { 0 => FINE, 1 => TRI, 2 => TUFT, 3 => CUT, _ => CUT_FINE };
        let (v, blades, nf) = (shp.len() / 3, (n * n) as usize, n as f64);
        let mut g = Rng::new(seed);
        let mut pos = Vec::with_capacity(blades * shp.len());
        let mut blade = Vec::with_capacity(blades * v * 4);
        let mut keys = Vec::with_capacity(blades);
        for b in 0..blades {
            let (i, j) = ((b as u32 % n) as f64, (b as u32 / n) as f64);
            let x = (((i + 0.1 + 0.8 * g.next()) / nf) * size) as f32;
            let z = (((j + 0.1 + 0.8 * g.next()) / nf) * size) as f32;
            let r = g.next() as f32;
            let s = g.next() as f32;
            // (a share is 0 or more: its bits are in its order; equal ones as they came)
            keys.push((r.to_bits() as u64) << 32 | b as u64);
            pos.extend_from_slice(shp);
            for _ in 0..v { blade.extend_from_slice(&[x, z, r, s]); }
        }
        keys.sort_unstable();
        let mut index = Vec::with_capacity(blades * tris.len());
        for k in keys { let b = (k as u32 as usize * v) as u16; index.extend(tris.iter().map(|t| b + t)); }
        Tile { pos, blade, index, per: tris.len() as u32 }
    }
    pub fn pos(&mut self) -> Vec<f32> { std::mem::take(&mut self.pos) }
    pub fn blade(&mut self) -> Vec<f32> { std::mem::take(&mut self.blade) }
    pub fn index(&mut self) -> Vec<u16> { std::mem::take(&mut self.index) }
}

const N: usize = 256;
pub(crate) fn hash(i: u32, j: u32, seed: u32) -> f64 {
    let mut h = i.wrapping_mul(374761393).wrapping_add(j.wrapping_mul(668265263)).wrapping_add(seed.wrapping_mul(2147483647));
    h = (h ^ (h >> 13)).wrapping_mul(1274126177);
    (h ^ (h >> 16)) as f64 / 4294967296.0
}
fn channel(out: &mut [u8], c: usize, cells: usize, seed: u32) {
    // (each cell's corner hashed once, each column's share worked out once)
    let mut corner = vec![0f64; cells * cells];
    for j in 0..cells { for i in 0..cells { corner[j * cells + i] = hash(i as u32, j as u32, seed); } }
    let at: Vec<(usize, f64)> = (0..N).map(|x| {
        let f = (x as f64 / N as f64) * cells as f64;
        let (i, u) = (f.floor(), f - f.floor());
        (i as usize, u * u * u * (u * (u * 6.0 - 15.0) + 10.0))
    }).collect();
    for y in 0..N {
        let (j, sv) = at[y];
        let (r0, r1) = (j % cells * cells, (j + 1) % cells * cells);
        for x in 0..N {
            let (i, su) = at[x];
            let (i0, i1) = (i % cells, (i + 1) % cells);
            let (a, b, cc, d) = (corner[r0 + i0], corner[r0 + i1], corner[r1 + i0], corner[r1 + i1]);
            let v = a + (b - a) * su + (cc - a) * sv + (a - b - cc + d) * su * sv;
            out[(y * N + x) * 4 + c] = (v * 255.0 + 0.5).floor() as u8;
        }
    }
}
/// the blades' noise (256 x 256 RGBA, repeating every 64 m: what each channel is, src/grass/noise.ts)
#[wasm_bindgen]
pub fn noise_texture() -> Vec<u8> {
    let mut out = vec![0u8; N * N * 4];
    channel(&mut out, 0, 8, 11);
    channel(&mut out, 1, 8, 23);
    channel(&mut out, 2, 64, 37);
    channel(&mut out, 3, 20, 53);
    out
}

/// The blades' variety cell's dice at a place (world x, -z): what the blades' noise texture's red and green (eight cells
/// a 64 m repeat, read at the texel's middle) warp, as grass.ts's variety does without a blade's own jitter. Mission
/// grass's heads stand where it is at least the patch's share of the varieties before Mission grass (PATCH_CUM).
pub fn variety(x: f32, y: f32) -> f32 {
    let val = |px: f64, py: f64, seed: u32| -> f64 {
        let (fx, fy) = (px.floor(), py.floor());
        let q = |u: f64| u * u * u * (u * (u * 6.0 - 15.0) + 10.0);
        let (ux, uy) = (q(px - fx), q(py - fy));
        let (i0, j0) = (fx.rem_euclid(8.0) as u32, fy.rem_euclid(8.0) as u32);
        let (i1, j1) = ((fx + 1.0).rem_euclid(8.0) as u32, (fy + 1.0).rem_euclid(8.0) as u32);
        let (a, b, c, d) = (hash(i0, j0, seed), hash(i1, j0, seed), hash(i0, j1, seed), hash(i1, j1, seed));
        a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
    };
    let (px, py) = ((x as f64 - 0.125) / 8.0, (y as f64 - 0.125) / 8.0);
    let (r, g) = (val(px, py, 11), val(px, py, 23));
    let kx = (x as f64 / 6.0 + (r - 0.5) * 2.4).floor() as f32;
    let ky = (y as f64 / 6.0 + (g - 0.5) * 2.4).floor() as f32;
    crate::hash2(kx + 3.7, ky + 1.3)
}

#[cfg(test)]
mod variety_tests {
    use super::*;
    /// variety() against the blades' own read: the noise texture, filtered, at the place (as the vertex shader samples
    /// it: texel middles, repeating every 64 m); the cells they land in agree but for the odd point on a cell's edge
    #[test]
    fn variety_is_the_blades() {
        let t = noise_texture();
        let tex = |c: usize, u: f64, v: f64| -> f64 {
            let (x, y) = (u * N as f64 - 0.5, v * N as f64 - 0.5);
            let (fx, fy) = (x.floor(), y.floor());
            let (ax, ay) = (x - fx, y - fy);
            let at = |i: f64, j: f64| t[((j.rem_euclid(N as f64) as usize) * N + i.rem_euclid(N as f64) as usize) * 4 + c] as f64 / 255.0;
            let (a, b, cc, d) = (at(fx, fy), at(fx + 1.0, fy), at(fx, fy + 1.0), at(fx + 1.0, fy + 1.0));
            a + (b - a) * ax + (cc - a) * ay + (a - b - cc + d) * ax * ay
        };
        let (mut same, mut n) = (0, 0);
        for k in 0..20000u32 {
            let x = (hash(k, 1, 5) * 2000.0 - 1000.0) as f32;
            let y = (hash(k, 2, 5) * 2000.0 - 1000.0) as f32;
            let (r, g) = (tex(0, x as f64 / 64.0, y as f64 / 64.0), tex(1, x as f64 / 64.0, y as f64 / 64.0));
            let kx = (x as f64 / 6.0 + (r - 0.5) * 2.4).floor() as f32;
            let ky = (y as f64 / 6.0 + (g - 0.5) * 2.4).floor() as f32;
            n += 1;
            if crate::hash2(kx + 3.7, ky + 1.3) == variety(x, y) { same += 1; }
        }
        assert!(same as f64 / n as f64 > 0.99, "{same} of {n}");
    }
}
