//! The city's collision round a place, as tools/solids/world.mjs writes it: every chunk's tiles, meshes and boxes as the
//! game has them, read as triangles about that place.
use crate::items::{Item, Items, Tri};
use serde_json::Value;

pub struct City { at: Vec<Value>, bin: Vec<u8> }

/// metres from the place, heights as they are: the ground (and what is walked on), what stands on it, the yard walls
#[derive(Default)]
pub struct Round { pub ground: Vec<Tri>, pub solid: Vec<Tri>, pub yard: Vec<Tri> }

impl City {
    pub fn read(world: &str) -> City {
        City { at: serde_json::from_slice(&std::fs::read(format!("{world}.json")).unwrap()).unwrap(), bin: std::fs::read(format!("{world}.bin")).unwrap() }
    }

    /// what lies in a box (west, south, east, north, metres from `c`)
    pub fn round(&self, c: [f64; 2], b: [f32; 4]) -> Round {
        let raw = |v: &Value, k: usize| { let (a, n) = (v[k].as_u64().unwrap() as usize * 4, v[k + 1].as_u64().unwrap() as usize * 4); &self.bin[a..a + n] };
        let f = |v: &Value, k: usize| -> Vec<f32> { raw(v, k).chunks_exact(4).map(|b| f32::from_le_bytes(b.try_into().unwrap())).collect() };
        let u = |v: &Value, k: usize| -> Vec<u32> { raw(v, k).chunks_exact(4).map(|b| u32::from_le_bytes(b.try_into().unwrap())).collect() };
        let near = |t: &Tri| (0..2).all(|a| !(0..3).all(|k| t[k * 3 + a] > b[a + 2]) && !(0..3).all(|k| t[k * 3 + a] < b[a]));
        let mut out = Round::default();
        for w in &self.at {
            let (cx, cy) = (w["cx"].as_f64().unwrap() - c[0], w["cy"].as_f64().unwrap() - c[1]);
            // (a chunk's own things may stand out past its edge)
            let gap = |v: f64, lo: f32, hi: f32| (lo as f64 - v).max(v - hi as f64);
            if gap(cx, b[0], b[2]) > 400.0 || gap(cy, b[1], b[3]) > 400.0 { continue; }
            for t in w["tiles"].as_array().unwrap() {
                let n = |i: usize| t[i].as_f64().unwrap();
                let (nx, nz, cell, e0, n0) = (n(0) as usize, n(1) as usize, n(2), n(3), n(4));
                if (cx + e0) as f32 > b[2] || (cy + n0) as f32 <= b[1] || (cx + e0 + (nx - 1) as f64 * cell) as f32 <= b[0] || (cy + n0 - (nz - 1) as f64 * cell) as f32 > b[3] { continue; }
                let h = f(t, 5);
                let p = |i: usize, j: usize| [(cx + e0 + j as f64 * cell) as f32, (cy + n0 - i as f64 * cell) as f32, h[i * nx + j]];
                for i in 0..nz - 1 { for j in 0..nx - 1 {
                    let q = [p(i, j), p(i, j + 1), p(i + 1, j), p(i + 1, j + 1)];
                    for [a, b, d] in [[0, 2, 1], [1, 2, 3]] {
                        let t: Tri = [q[a][0], q[a][1], q[a][2], q[b][0], q[b][1], q[b][2], q[d][0], q[d][1], q[d][2]];
                        if near(&t) { out.ground.push(t); }
                    }
                } }
            }
            for m in w["meshes"].as_array().unwrap() {
                let (v, i) = (f(m, 1), u(m, 3));
                let to = match m[0].as_u64().unwrap() { 0 => &mut out.ground, 1 => &mut out.solid, _ => &mut out.yard };
                for t in i.chunks_exact(3) {
                    let mut q: Tri = [0.0; 9];
                    for k in 0..3 { let o = t[k] as usize * 3; q[k * 3] = (v[o] as f64 + cx) as f32; q[k * 3 + 1] = (v[o + 1] as f64 + cy) as f32; q[k * 3 + 2] = v[o + 2]; }
                    if near(&q) { to.push(q); }
                }
            }
        }
        out
    }
}

/// an item's triangles in a box about `c`, where the game draws them: which, as the item has it, and there
pub fn placed<'a>(its: &'a Items, it: &'a Item, foot: &str, on: &Value, drape: &[f32], c: [f64; 2], b: [f32; 4]) -> Vec<(usize, &'a Tri, Tri)> {
    let spec = it.kind == "spec";
    let z = |k: usize| on[if spec { foot } else { &it.id }][k].as_f64().unwrap_or(0.0) as f32;
    let (dx, dy) = ((it.at[0] - c[0]) as f32, (it.at[1] - c[1]) as f32);
    let grounds = its.grounds(it);
    its.tris(it).zip(it.parts.iter().flat_map(|p| p.1..p.1 + p.2)).enumerate().filter_map(|(k, (t, n))| {
        let mut q = *t;
        for v in 0..3 { q[v * 3] += dx; q[v * 3 + 1] += dy; }
        if !(0..2).all(|a| !(0..3).all(|k| q[k * 3 + a] > b[a + 2]) && !(0..3).all(|k| q[k * 3 + a] < b[a])) { return None; }
        let g = grounds.get(k).copied().unwrap_or(0);
        for v in 0..3 { let h = t[v * 3 + 2]; q[v * 3 + 2] = if spec && h <= -0.3 { z(1) - 0.6 } else if g == 255 { drape[n * 3 + v] + h } else { z(g as usize) + h }; }
        Some((k, t, q))
    }).collect()
}
