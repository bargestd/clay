//! A rock shelf's mesh (world.json `rockShelves`; bed.rs Rock): a sheet over its outline on a grid laid along its longer way,
//! its heights the rock's own (what the ground's kernel gives to stand on), its edge broken into the sand round it. Made once
//! when it is drawn or changed; the renderer keeps one mesh a shelf (src/render/water/rockShelf.ts).
use crate::bed::{inside, smooth, Rock};

/// a shelf's mesh: x, y (up), z three.js about its middle, its normal, how deep a pool stands there; triangles
pub struct Mesh { pub mid: [f64; 2], pub pos: Vec<f32>, pub nrm: Vec<f32>, pub pool: Vec<f32>, pub idx: Vec<u32> }

/// how far past its outline the sheet goes down into the sand, m
const SKIRT: f64 = 2.5;

/// `most`: the most vertices it may have. `ground(x, y)`: the ground under it
pub fn mesh(r: &Rock, most: usize, ground: impl Fn(f64, f64) -> f64) -> Mesh {
    let ring = &r.area.ring;
    let mid = r.area.mid;
    let (mut x0, mut y0, mut x1, mut y1) = (f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY);
    for p in ring { x0 = x0.min(p[0]); y0 = y0.min(p[1]); x1 = x1.max(p[0]); y1 = y1.max(p[1]); }
    x0 -= SKIRT; y0 -= SKIRT; x1 += SKIRT; y1 += SKIRT;
    let step = ((x1 - x0) * (y1 - y0) / most.max(64) as f64).sqrt().max(0.3);
    let (w, h) = (((x1 - x0) / step).ceil() as usize + 1, ((y1 - y0) / step).ceil() as usize + 1);
    // what is seen at every place: the rock, a pool's water in it, its edge going down under the ground there (which is asked for
    // only at the edge)
    let at = |x: f64, y: f64| -> (f64, f64, bool) {
        let d = r.area.edge(x, y);
        let s = if inside(x, y, ring) { d } else { -d };
        if s < -SKIRT { return (0.0, 0.0, false); }
        let (top, pool) = r.at(x, y);
        // (broken off, not cut along a line: the edge wanders by the rock's own ups and downs)
        let k = smooth(-1.2, 0.9, s + 1.6 * (top - r.top));
        if k >= 1.0 { return (top + pool, pool, true); }
        let g = ground(x, y);
        (g - 0.35 + (top.max(g - 0.6) - g + 0.35) * k, 0.0, true)
    };
    let mut id = vec![u32::MAX; w * h];
    let mut m = Mesh { mid, pos: Vec::new(), nrm: Vec::new(), pool: Vec::new(), idx: Vec::new() };
    for j in 0..h {
        for i in 0..w {
            let (x, y) = (x0 + i as f64 * step, y0 + j as f64 * step);
            let (z, pool, on) = at(x, y);
            if !on { continue; }
            id[j * w + i] = (m.pos.len() / 3) as u32;
            // (its slope by the rock itself, finer than the grid: cracks light up that the triangles are too coarse for)
            let e = 0.12;
            // (past the skirt's end there is nothing: level)
            let up = |a: (f64, f64, bool)| if a.2 { (a.0 - z) / e } else { 0.0 };
            let (gx, gy) = (up(at(x + e, y)), up(at(x, y + e)));
            let l = 1.0 / (gx * gx + gy * gy + 1.0).sqrt();
            m.pos.extend([(x - mid[0]) as f32, z as f32, (mid[1] - y) as f32]);
            m.nrm.extend([(-gx * l) as f32, l as f32, (gy * l) as f32]);
            m.pool.push(pool as f32);
        }
    }
    for j in 0..h - 1 {
        for i in 0..w - 1 {
            let q = [id[j * w + i], id[j * w + i + 1], id[(j + 1) * w + i], id[(j + 1) * w + i + 1]];
            // (y north is -z: anticlockwise seen from above)
            for t in [[q[0], q[1], q[3]], [q[0], q[3], q[2]]] { if t.iter().all(|v| *v != u32::MAX) { m.idx.extend(t); } }
        }
    }
    m
}

/// as one row of numbers: how many vertices and triangles, its middle, then places, normals, pools, triangles
pub fn pack(m: &Mesh) -> Vec<f32> {
    let mut v = Vec::with_capacity(4 + m.pos.len() * 2 + m.pool.len() + m.idx.len());
    v.extend([m.pool.len() as f32, (m.idx.len() / 3) as f32, m.mid[0] as f32, m.mid[1] as f32]);
    v.extend(&m.pos);
    v.extend(&m.nrm);
    v.extend(&m.pool);
    v.extend(m.idx.iter().map(|i| *i as f32));
    v
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bed::Area;
    #[test]
    fn surf_rock_mesh() {
        let v = [0.0, 0.0, 1.0, 0.0, 40.0, 0.0, 1.0, 0.0, 44.0, 22.0, 1.0, 0.0, 6.0, 26.0, 1.0, 0.0];
        let r = Rock { area: Area::of(&v, 2.5), top: 0.2, rough: 0.45, cracks: 0.6, pools: 0.5, seed: 11 };
        let m = mesh(&r, 8000, |_, _| -0.8);
        println!("rock mesh: {} vertices, {} triangles, {} in pools", m.pos.len() / 3, m.idx.len() / 3, m.pool.iter().filter(|p| **p > 0.05).count());
        assert!(m.pos.len() / 3 > 3000 && m.pos.len() / 3 < 9000 && m.idx.iter().all(|i| (*i as usize) < m.pos.len() / 3));
        // (every triangle faces up, its edge lies under the ground)
        for t in m.idx.chunks_exact(3) {
            let p = |k: usize| { let o = t[k] as usize * 3; [m.pos[o], m.pos[o + 1], m.pos[o + 2]] };
            let (a, b, c) = (p(0), p(1), p(2));
            let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
            assert!(ny > 0.0);
        }
        assert!(m.pos.chunks_exact(3).map(|p| p[1]).fold(9.0, f32::min) < -1.1);
        assert!(m.pos.iter().chain(&m.nrm).all(|v| v.is_finite()));
    }
}
