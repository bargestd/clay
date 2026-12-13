//! G2: a garment's left and right (§9's side masks), and the waistband's band.
//!
//! A bottom's legs (and a pair of shoes) are told apart by connected piece: the cloth wholly below the crotch less
//! `BELOW` falls into pieces, and each piece on one side of the middle takes the side its centroid is on (body left is
//! +x). Above that line, and in a piece that crosses the middle (the legs still joined under the line, as a seat cut low
//! is), a vertex below the crotch and more than `MIDLINE` off the middle takes its own side (the midline rule); the rest
//! are the middle (0), which the side masks leave to the category's own rules.
//!
//! The skin transfer takes both as limits (`limits`): a side's vertex only the bones its side's zones allow (a vertex
//! of the left leg bound to the right thigh's cage is moved to the left thigh first: `regions`), and a vertex within
//! the waistband's width of its opening, over the cloth, only the waistband's bones.

use super::super::body::{region_index, REGIONS};
use super::super::format::CategorySpec;
use super::super::geom::laplacian::Adjacency;
use super::super::geom::vec::*;
use super::super::skin::RigWeights;

/// the line under the crotch below which the cloth's pieces are sided (m)
pub const BELOW: f32 = 0.01;
/// how far off the middle a vertex above that line must be to take its own side (m)
pub const MIDLINE: f32 = 0.02;
/// a piece whose centroid is this near the middle is the middle (m)
const MIDDLE: f32 = 0.005;

/// each vertex's side: +1 left, −1 right, 0 the middle
pub fn sides(pos: &[f32], tris: &[[u32; 3]], crotch: V3) -> Vec<i8> {
    let n = pos.len() / 3;
    let line = crotch[1] - BELOW;
    let below = |v: u32| pos[3 * v as usize + 1] < line;
    let mut up: Vec<u32> = (0..n as u32).collect();
    fn find(up: &mut [u32], mut x: u32) -> u32 {
        while up[x as usize] != x {
            up[x as usize] = up[up[x as usize] as usize];
            x = up[x as usize];
        }
        x
    }
    let mut inside = vec![false; n];
    for t in tris {
        if t.iter().all(|&v| below(v)) {
            for k in 0..3 {
                inside[t[k] as usize] = true;
                let (a, b) = (find(&mut up, t[k]), find(&mut up, t[(k + 1) % 3]));
                if a != b {
                    up[a.max(b) as usize] = a.min(b);
                }
            }
        }
    }
    // each piece's centroid and its extent across
    let mut sum = vec![(0.0f64, 0u32, f32::INFINITY, f32::NEG_INFINITY); n];
    for v in 0..n {
        if inside[v] {
            let r = find(&mut up, v as u32) as usize;
            let x = pos[3 * v] - crotch[0];
            sum[r].0 += x as f64;
            sum[r].1 += 1;
            sum[r].2 = sum[r].2.min(x);
            sum[r].3 = sum[r].3.max(x);
        }
    }
    let sign = |x: f32, eps: f32| if x > eps { 1 } else if x < -eps { -1 } else { 0 };
    (0..n)
        .map(|v| {
            let r = find(&mut up, v as u32) as usize;
            // a piece across the middle (the legs joined under the crotch's line: a gusset, a skirt's lining) is not one
            // side: its vertices take the midline rule
            let across = inside[v] && sum[r].2 < -MIDDLE && sum[r].3 > MIDDLE;
            if inside[v] && !across {
                sign((sum[r].0 / sum[r].1 as f64) as f32, MIDDLE)
            } else if pos[3 * v + 1] < crotch[1] {
                sign(pos[3 * v] - crotch[0], MIDLINE)
            } else {
                0
            }
        })
        .collect()
}

/// the vertices within `width` of `from` over the cloth's edges (Dijkstra), in vertex order
pub fn band(pos: &[f32], adj: &Adjacency, from: &[u32], width: f32) -> Vec<bool> {
    distances(pos, adj, from, width).into_iter().map(|d| d <= width).collect()
}

/// each vertex's distance from `from` over the cloth's edges (Dijkstra), as far as `width` (∞ past it)
pub fn distances(pos: &[f32], adj: &Adjacency, from: &[u32], width: f32) -> Vec<f32> {
    let n = pos.len() / 3;
    let mut d = vec![f32::INFINITY; n];
    let mut heap = std::collections::BinaryHeap::new();
    #[derive(PartialEq)]
    struct Item(f32, u32);
    impl Eq for Item {}
    impl PartialOrd for Item {
        fn partial_cmp(&self, o: &Self) -> Option<std::cmp::Ordering> {
            Some(self.cmp(o))
        }
    }
    impl Ord for Item {
        fn cmp(&self, o: &Self) -> std::cmp::Ordering {
            o.0.total_cmp(&self.0).then(o.1.cmp(&self.1))
        }
    }
    for &v in from {
        if (v as usize) < n && d[v as usize] > 0.0 {
            d[v as usize] = 0.0;
            heap.push(Item(0.0, v));
        }
    }
    while let Some(Item(dv, v)) = heap.pop() {
        if dv > d[v as usize] || dv > width {
            continue;
        }
        let p = get(pos, v as usize);
        for &u in adj.neighbours(v as usize) {
            let du = dv + len(sub(get(pos, u as usize), p));
            if du < d[u as usize] && du <= width {
                d[u as usize] = du;
                heap.push(Item(du, u));
            }
        }
    }
    d
}

/// a region's side (+1 `.L`, −1 `.R`, 0 neither)
fn side_of(region: u8) -> i8 {
    let r = REGIONS[region as usize];
    if r.ends_with(".L") {
        1
    } else if r.ends_with(".R") {
        -1
    } else {
        0
    }
}

/// the binding's regions with each sided vertex on its own side: a left vertex bound to a right region takes the
/// left one (the count moved)
pub fn regions(region: &[u8], side: &[i8]) -> (Vec<u8>, u32) {
    let mut moved = 0;
    let out = region
        .iter()
        .zip(side)
        .map(|(&r, &s)| {
            let rs = side_of(r);
            if s != 0 && rs != 0 && rs != s {
                let name = REGIONS[r as usize];
                let other = format!("{}{}", &name[..name.len() - 1], if s > 0 { 'L' } else { 'R' });
                moved += 1;
                region_index(&other).unwrap_or(r)
            } else {
                r
            }
        })
        .collect();
    (out, moved)
}

/// what the limits did
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct LimitStats {
    pub left: u32,
    pub right: u32,
    pub moved: u32,
    pub waistband: u32,
}

/// the skin transfer's per-vertex limits (a bit a street bone; u64::MAX none) for a category's side masks and its
/// waistband. `side` from `sides` (or empty), `opening` the waistband's loop (or empty); the regions, sided
pub fn limits(spec: &CategorySpec, rig: &RigWeights, pos: &[f32], adj: &Adjacency, region: &[u8], side: &[i8], opening: &[u32]) -> (Vec<u64>, Vec<u8>, LimitStats) {
    let n = pos.len() / 3;
    let mut st = LimitStats::default();
    let mut lim = vec![u64::MAX; n];
    let mut reg = region.to_vec();
    if spec.sides && side.len() == n {
        let (r, moved) = regions(region, side);
        reg = r;
        st.moved = moved;
        // a side's bones: every zone of a region on that side
        let of = |s: i8| -> u64 {
            spec.zones.iter().filter(|z| z.regions.iter().any(|r| region_index(r).is_some_and(|i| side_of(i) == s))).fold(0u64, |m, z| m | rig.bits(&z.allow))
        };
        let (l, r) = (of(1), of(-1));
        for v in 0..n {
            match side[v] {
                1 if l != 0 => {
                    lim[v] = l;
                    st.left += 1;
                }
                -1 if r != 0 => {
                    lim[v] = r;
                    st.right += 1;
                }
                _ => {}
            }
        }
    }
    if let Some(w) = &spec.waistband {
        if !opening.is_empty() {
            let bits = rig.bits(&w.allow);
            for (v, inb) in band(pos, adj, opening, w.width).into_iter().enumerate() {
                if inb {
                    lim[v] &= bits;
                    st.waistband += 1;
                }
            }
        }
    }
    (lim, reg, st)
}
