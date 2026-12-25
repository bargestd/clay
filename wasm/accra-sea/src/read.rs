//! Where the water is: the one reader of the sea block (docs/research/sea-shore/CONTRACT.md, "What passes between them"),
//! for the sand, the prints, the splashes and the bodies. No dependencies, nothing kept, nothing allocated.
//!
//! The block is 32-bit floats: a header of 16, then C columns of 8 in order along the shore, then C x N nodes of 2.

/// the header's floats
pub const VERSION: usize = 0;
pub const TIME: usize = 1;
pub const COLUMNS: usize = 2;
pub const STRIDE: usize = 3;
pub const NODES: usize = 4;
pub const AT_COLUMNS: usize = 5;
pub const AT_NODES: usize = 6;
pub const TIDE: usize = 7;
pub const RUN_UP: usize = 8;
/// how much the coast field rises a metre up the beach near the eye (0: not told, a metre): what the ground is told by that field takes the places along
/// the columns by it (Low and Medium: plain.rs)
pub const STEEP: usize = 9;
pub const HEADER: usize = 16;
/// the slope of the beach the wash runs on (vendor/chain.js SLOPE: the game's beach above the waterline)
pub const SLOPE: f32 = 0.06;
/// the foot of the wash, metres up the beach from the still shoreline: where the waves hand over to it, in 0.25 m of water
pub const FOOT: f32 = -0.25 / SLOPE;

/// the water at a place
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Water {
    /// the surface's height, m
    pub level: f32,
    /// the depth of water over the sand, m (0: none here)
    pub depth: f32,
    /// its speed, m/s, positive up the beach
    pub speed: f32,
    /// metres up the beach from the still shoreline (negative under the sea)
    pub s: f32,
    /// the wash's edge here now, and the furthest it reached lately, on the same measure
    pub tip: f32,
    pub high: f32,
    /// the surface's height at the wash's foot (`FOOT`), where the waves hand over to it, how deep it is there, and the way up the beach (x, z)
    pub foot: f32,
    pub start: f32,
    pub up: [f32; 2],
}

/// the water at world (x, z), from the nearest column of the shore and the one beside it. None where there is no block, or
/// the place is further along the coast than its columns go.
pub fn water_at(b: &[f32], x: f32, z: f32) -> Option<Water> {
    if b.len() < HEADER || b[VERSION] < 1.0 {
        return None;
    }
    let (c, stride, n) = (b[COLUMNS] as usize, b[STRIDE] as usize, b[NODES] as usize);
    let (cols, nodes) = (b[AT_COLUMNS] as usize, b[AT_NODES] as usize);
    if c < 2 || n < 2 || stride < 8 || b.len() < nodes + c * n * 2 || b.len() < cols + c * stride {
        return None;
    }
    let col = |j: usize| &b[cols + j * stride..cols + j * stride + 8];
    let far = |j: usize| {
        let q = col(j);
        (q[0] - x) * (q[0] - x) + (q[1] - z) * (q[1] - z)
    };
    // (every eighth column, then those about the best: the shore bends gently over so short a stretch)
    let (mut best, mut bd) = (0usize, f32::INFINITY);
    let mut j = 0;
    while j < c {
        let d = far(j);
        if d < bd { bd = d; best = j; }
        j += 8;
    }
    let (lo, hi) = (best.saturating_sub(7), (best + 7).min(c - 1));
    for j in lo..=hi {
        let d = far(j);
        if d < bd { bd = d; best = j; }
    }
    // (how far along the shore from that column: towards which neighbour, and what share of the way)
    let q = col(best);
    let along = (x - q[0]) * q[3] - (z - q[1]) * q[2];
    let side = |k: usize| {
        let p = col(k);
        (p[0] - q[0]) * q[3] - (p[1] - q[1]) * q[2]
    };
    let mut other = best;
    let mut t = 0.0f32;
    for k in [best.wrapping_sub(1), best + 1] {
        if k >= c { continue; }
        let w = side(k);
        if w * along > 0.0 { other = k; t = (along / w).min(1.0); }
    }
    if other == best && along.abs() > 2.0 {
        return None; // (past the end of the stretch the block holds)
    }
    let p = col(other);
    let mix = |a: f32, b: f32| a + (b - a) * t;
    let (x0, z0, nx, nz) = (mix(q[0], p[0]), mix(q[1], p[1]), mix(q[2], p[2]), mix(q[3], p[3]));
    let s = (x - x0) * nx + (z - z0) * nz;
    let (tip, high, tide) = (mix(q[4], p[4]), mix(q[6], p[6]), b[TIDE]);
    let up = [nx, nz];
    let start = mix(b[nodes + best * n * 2], b[nodes + other * n * 2]).max(0.0);
    let foot = tide + FOOT * SLOPE + start;
    if s <= FOOT {
        // (seaward of the wash: the sea's level until the wave tables are in the block)
        return Some(Water { level: tide, depth: -s * SLOPE, speed: 0.0, s, tip, high, foot, start, up });
    }
    if s > tip {
        return Some(Water { level: tide + s * SLOPE, depth: 0.0, speed: 0.0, s, tip, high, foot, start, up });
    }
    let f = ((s - FOOT) / (b[RUN_UP] - FOOT) * (n - 1) as f32).clamp(0.0, (n - 1) as f32);
    let i = (f as usize).min(n - 2);
    let a = f - i as f32;
    let at = |j: usize, k: usize| {
        let o = nodes + (j * n + i) * 2 + k;
        b[o] * (1.0 - a) + b[o + 2] * a
    };
    let depth = mix(at(best, 0), at(other, 0)).max(0.0);
    Some(Water { level: tide + s * SLOPE + depth, depth, speed: mix(at(best, 1), at(other, 1)), s, tip, high, foot, start, up })
}
