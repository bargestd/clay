//! The mesh every bottle is drawn on (src/render/tradeBottles.ts): a grid a part, how far round and how far along the
//! outline. The outline itself is read out of a table by the vertex shader, so one mesh a level serves every drink.
use wasm_bindgen::prelude::*;

/// which part, rings along it, sides round it, in the order they are drawn (what hides the rest first): the cap, the wall,
/// the inside of an open one, the drink's face
fn grids(rings: u32, segs: u32, caps: u32) -> [(u32, u32, u32); 4] {
    let few = rings < 14;
    let share = |of: f64, least: u32| ((rings as f64 / of + 0.5).floor() as u32).max(least);
    [
        (1, if few { 3 } else { share(6.0, 5) }, caps),
        (0, rings, segs),
        (2, if few { 2 } else { share(5.0, 4) }, segs),
        (3, if few { 1 } else { 4 }, segs),
    ]
}

/// the inside of an open one begins with its rim, which turns right over within this much of the way (`bPlace` in tradeBottles.ts)
const RIM: f64 = 0.15;

/// how far along its part ring `r` of `rs` lies. Two of the inside's at least are the rim's own: with all of them spaced alike, few
/// had the whole turn between two rings, its slope went from out to in through nothing, and every glass had a black arc for a rim
fn along(part: u32, r: u32, rs: u32) -> f32 {
    if part != 2 {
        return (r as f64 / rs as f64) as f32;
    }
    let rim = if rs < 4 { 1 } else { rs.div_ceil(4).max(2) };
    (if r <= rim { RIM * r as f64 / rim as f64 } else { RIM + (1.0 - RIM) * (r - rim) as f64 / (rs - rim) as f64 }) as f32
}

/// its vertices: how far round, how far along, which part (a cap's with the wall's sides in thousandths, for a can's lid: it lies
/// inside the seam, and on corners of its own it came out through it wherever the wall has fewer)
#[wasm_bindgen]
pub fn bottle_points(rings: u32, segs: u32, caps: u32) -> Vec<f32> {
    let g = grids(rings, segs, caps);
    let mut out = Vec::with_capacity(g.iter().map(|&(_, r, s)| ((r + 1) * (s + 1) * 3) as usize).sum());
    for (part, rs, ss) in g {
        let which = if part == 1 { 1.0 + segs as f32 / 1000.0 } else { part as f32 };
        for r in 0..=rs {
            let at = along(part, r, rs);
            for s in 0..=ss {
                out.extend_from_slice(&[(s as f64 / ss as f64) as f32, at, which]);
            }
        }
    }
    out
}

/// its triangles
#[wasm_bindgen]
pub fn bottle_faces(rings: u32, segs: u32, caps: u32) -> Vec<u16> {
    let g = grids(rings, segs, caps);
    let mut out = Vec::with_capacity(g.iter().map(|&(_, r, s)| (r * s * 6) as usize).sum());
    let mut base = 0;
    for (_, rs, ss) in g {
        for r in 0..rs {
            for s in 0..ss {
                let a = base + r * (ss + 1) + s;
                out.extend([a, a + ss + 1, a + 1, a + 1, a + ss + 1, a + ss + 2].map(|i| i as u16));
            }
        }
        base += (rs + 1) * (ss + 1);
    }
    out
}

/// a mug's handle (part 4): how far round it, how far up it; the vertex shader bends it by its row's bow
#[wasm_bindgen]
pub fn handle_points(along: u32, round: u32) -> Vec<f32> {
    let mut out = Vec::with_capacity(((along + 1) * (round + 1) * 3) as usize);
    for r in 0..=along {
        for s in 0..=round {
            out.extend_from_slice(&[(s as f64 / round as f64) as f32, (r as f64 / along as f64) as f32, 4.0]);
        }
    }
    out
}

/// its triangles
#[wasm_bindgen]
pub fn handle_faces(along: u32, round: u32) -> Vec<u16> {
    let mut out = Vec::with_capacity((along * round * 6) as usize);
    for r in 0..along {
        for s in 0..round {
            let a = r * (round + 1) + s;
            out.extend([a, a + round + 1, a + 1, a + 1, a + round + 1, a + round + 2].map(|i| i as u16));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_face_has_its_corners() {
        for (r, s, c) in [(127, 96, 126), (80, 56, 126), (14, 14, 21), (9, 8, 7)] {
            let (p, f) = (bottle_points(r, s, c).len() as u32 / 3, bottle_faces(r, s, c));
            assert!(p < 65_536);
            assert_eq!(f.iter().map(|&i| i as u32).max(), Some(p - 1));
        }
        // (a cap knows how many sides the wall has)
        let caps: Vec<f32> = bottle_points(24, 20, 42).chunks_exact(3).map(|v| v[2]).filter(|z| *z > 0.5 && *z < 1.5).collect();
        assert!(caps.len() == 6 * 43 && caps.iter().all(|z| ((z - 1.0) * 1000.0 + 0.5) as u32 == 20));
        // (and a glass has rings of its own on its rim, however few it has: the middle of it and its end)
        for (r, s, c) in [(80, 56, 126), (40, 32, 63), (24, 20, 42), (20, 16, 21)] {
            let inside: Vec<f32> = bottle_points(r, s, c).chunks_exact(3).filter(|v| v[2] == 2.0 && v[0] == 0.0).map(|v| v[1]).collect();
            assert!(inside[0] == 0.0 && *inside.last().unwrap() == 1.0 && inside.windows(2).all(|w| w[0] < w[1]));
            assert!(inside.contains(&0.15) && inside.iter().filter(|v| **v > 0.0 && **v < 0.15).count() >= 1);
        }
        assert_eq!(handle_faces(36, 14).iter().map(|&i| i as usize).max(), Some(handle_points(36, 14).len() / 3 - 1));
    }
}
