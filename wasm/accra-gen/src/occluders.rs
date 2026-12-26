//! A building chunk's occluders for the occlusion worker (src/gen/occluders.ts says what they are and their layout; Rust since
//! 25 Dec 2026, bit for bit): each building's outer ring as walls from the ground to under its eaves.
use accra_ground::js::jround;
use accra_ground::GroundTerrain;
use wasm_bindgen::prelude::*;

/// footprints smaller than this hide little (m2), and walls lower than this (m)
const MIN_AREA: f64 = 20.0;
const MIN_H: f64 = 2.5;
/// a ring with more vertices is left out (rare: the occluder is a few lines of a big building's outline)
const MAX_N: usize = 255;

/// decimetres as the layout has them
fn dm(v: f64) -> i16 { jround(v) as i64 as i16 }

/// `out`: 1 for each building left out (drawn by someone else, moved, a roof on posts); the rest as solids.rs `buildings` has
/// it, `verts` from the chunk's middle (ox, oy)
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn occluders(g: &GroundTerrain, ox: f64, oy: f64, q: f64, h: &[u16], minh: &[u16], rings: &[u8], len: &[u16], verts: &[i32], out: &[u8]) -> Vec<i16> {
    g.with(|t| {
        let mut o = Vec::new();
        let (mut r, mut v) = (0usize, 0usize);
        for b in 0..h.len() {
            let n = len[r] as usize;
            let ring = verts[v * 2..(v + n) * 2].as_chunks::<2>().0;
            for _ in 0..rings[b] { v += len[r] as usize; r += 1; }
            if out[b] != 0 || !(3..=MAX_N).contains(&n) { continue; }
            let (hgt, low) = ((h[b] as f64 / 10.0).max(2.5), minh[b] as f64 / 10.0);
            let (mut a2, mut sx, mut sy) = (0.0, 0.0, 0.0);
            for (k, c) in ring.iter().enumerate() {
                let d = ring[if k + 1 == n { 0 } else { k + 1 }];
                let (x, y) = (c[0] as f64 * q, c[1] as f64 * q);
                a2 += x * d[1] as f64 * q - d[0] as f64 * q * y;
                sx += x;
                sy += y;
            }
            if f64::abs(a2) / 2.0 < MIN_AREA { continue; }
            let g = t.height_at(ox + sx / n as f64, oy + sy / n as f64);
            // (the lowest the eaves of any roof style stand: M5's pitched yEave, src/gen/buildingsM5.ts planBuilding)
            let (y0, y1) = (if low > 0.0 { g + low } else { g }, g + (hgt - 0.8).max(2.4));
            if y1 - y0 < MIN_H { continue; }
            o.extend([n as i16, dm(y0 * 10.0), dm(y1 * 10.0)]);
            // (anticlockwise)
            let mut put = |c: &[i32; 2]| o.extend([dm(c[0] as f64 * q * 10.0), dm(c[1] as f64 * q * 10.0)]);
            if a2 > 0.0 { ring.iter().for_each(&mut put) } else { ring.iter().rev().for_each(&mut put) }
        }
        o
    })
}
