//! Loggias: holes cut in a building's outer wall, each with a recess behind it (Kobina, 12 Dec 2026: balconies of every
//! shape, the recessed loggia among them). The balconies' planner (src/gen/balconies.ts planBalconies) asks for a cut
//! per recessed balcony and storey; lib.rs BuildingMesher::set_cuts hands them to the roofer, and roof.rs
//! wall_segments calls `wall_with_cuts` for an outer-ring edge that has any.
//!
//! The wall is drawn as the cells of a grid round the holes (its u along the wall and v above the ground as the whole
//! quad had, so the facade shader's bays and windows land where they did). Behind each hole: the back wall, on the
//! same edge and u (the shader paints the balcony door there), and the sides, ceiling and floor, which carry no
//! openings (open edge 255) and the party-wall class (no windows).

use crate::roof::Mesh;

/// one hole: on outer-ring edge `edge`, from `u0` to `u1` along it (m from its first vertex), `y0` to `y1` (absolute
/// height, three.js y), the recess `depth` m deep
#[derive(Clone, Copy, Debug)]
pub struct Cut {
    pub edge: u8,
    pub u0: f64,
    pub u1: f64,
    pub y0: f64,
    pub y1: f64,
    pub depth: f64,
}

/// floats a cut in BuildingMesher::set_cuts: building index (in `add`'s input), edge, u0, u1, y0, y1, depth
pub const CUT_STRIDE: usize = 7;

/// the cuts of building `i` from `data` (CUT_STRIDE floats each, sorted by building) into `out`
pub fn cuts_of(data: &[f32], i: usize, out: &mut Vec<Cut>) {
    out.clear();
    for c in data.chunks_exact(CUT_STRIDE) {
        if c[0] as usize != i {
            continue;
        }
        out.push(Cut { edge: c[1] as u8, u0: c[2] as f64, u1: c[3] as f64, y0: c[4] as f64, y1: c[5] as f64, depth: c[6] as f64 });
    }
}

/// a wall quad from plan points `a` to `b` (outward to the right of a -> b), bottom `y0`, tops `ya`, `yb`; u from
/// `ua` to `ub`
#[allow(clippy::too_many_arguments)]
fn quad(m: &mut Mesh, a: [f64; 2], b: [f64; 2], y0: f64, ya: f64, yb: f64, ua: f64, ub: f64, yg: f64, rgb: [u8; 3], sty: [u8; 4], attr: [u8; 4]) {
    let v0 = m.vert_w([a[0], y0, -a[1]], [ua, y0 - yg], rgb, sty, attr);
    m.vert_w([a[0], ya, -a[1]], [ua, ya - yg], rgb, sty, attr);
    m.vert_w([b[0], y0, -b[1]], [ub, y0 - yg], rgb, sty, attr);
    m.vert_w([b[0], yb, -b[1]], [ub, yb - yg], rgb, sty, attr);
    m.idx.extend_from_slice(&[v0, v0 + 2, v0 + 3, v0, v0 + 3, v0 + 1]);
}

/// a level quad at height `y` over plan points `p` (in order round it), facing up or down
#[allow(clippy::too_many_arguments)]
fn level(m: &mut Mesh, p: [[f64; 2]; 4], y: f64, up: bool, yg: f64, rgb: [u8; 3], sty: [u8; 4], attr: [u8; 4]) {
    let v0 = m.vert_w([p[0][0], y, -p[0][1]], [p[0][0], y - yg], rgb, sty, attr);
    for q in &p[1..] {
        m.vert_w([q[0], y, -q[1]], [q[0], y - yg], rgb, sty, attr);
    }
    // (three.js: x, y up, z = -north; the triangle's normal's y by the plan's turn: counter-clockwise in plan faces up)
    let turn = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
    if (turn > 0.0) == up {
        m.idx.extend_from_slice(&[v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3]);
    } else {
        m.idx.extend_from_slice(&[v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2]);
    }
}

/// Outer-ring edge `e` from `p0` to `p1` (`len` m) with its holes: the wall round them, then each recess. `yb` the
/// wall's foot, `t0`, `t1` its tops at p0 and p1, `yg` the ground datum (v = y - yg). `cur_open` stays as the caller
/// set it for the wall (the edge) and is put back so after.
#[allow(clippy::too_many_arguments)]
pub fn wall_with_cuts(m: &mut Mesh, cuts: &[Cut], e: usize, p0: [f64; 2], p1: [f64; 2], len: f64, yb: f64, t0: f64, t1: f64, yg: f64,
    rgb: [u8; 3], sty: [u8; 4], attr: [u8; 4]) {
    let dir = [(p1[0] - p0[0]) / len.max(1e-9), (p1[1] - p0[1]) / len.max(1e-9)];
    // (the ring is counter-clockwise: inward is to the left of the edge)
    let inw = [-dir[1], dir[0]];
    let at = |u: f64, d: f64| [p0[0] + dir[0] * u + inw[0] * d, p0[1] + dir[1] * u + inw[1] * d];
    let top = |u: f64| t0 + (t1 - t0) * (u / len.max(1e-9));
    let tmin = t0.min(t1);

    // the holes on this edge, clamped inside the wall (corners and the top kept); too small to matter, dropped
    let mut hs: [Cut; 16] = [Cut { edge: 0, u0: 0.0, u1: 0.0, y0: 0.0, y1: 0.0, depth: 0.0 }; 16];
    let mut nh = 0;
    for c in cuts {
        if c.edge as usize != e || nh == hs.len() {
            continue;
        }
        let (u0, u1) = (c.u0.max(0.1), c.u1.min(len - 0.1));
        let (y0, y1) = (c.y0.max(yb + 0.05), c.y1.min(tmin - 0.15));
        if u1 - u0 < 0.4 || y1 - y0 < 0.6 || c.depth < 0.1 {
            continue;
        }
        hs[nh] = Cut { edge: c.edge, u0, u1, y0, y1, depth: c.depth };
        nh += 1;
    }
    let hs = &hs[..nh];
    if hs.is_empty() {
        quad(m, p0, p1, yb, t0, t1, 0.0, len, yg, rgb, sty, attr);
        return;
    }

    // ---- the wall: a grid on the holes' sides, every cell outside them (the top row up to the wall's own top)
    let mut us: Vec<f64> = vec![0.0, len];
    let mut ys: Vec<f64> = vec![yb];
    for h in hs {
        us.extend_from_slice(&[h.u0, h.u1]);
        ys.extend_from_slice(&[h.y0, h.y1]);
    }
    accra_ground::small::sort_f64(&mut us);
    us.dedup_by(|a, b| (*a - *b).abs() < 1e-4);
    accra_ground::small::sort_f64(&mut ys);
    ys.dedup_by(|a, b| (*a - *b).abs() < 1e-4);
    let nr = ys.len();
    for i in 0..us.len() - 1 {
        let (ua, ub) = (us[i], us[i + 1]);
        let um = 0.5 * (ua + ub);
        for j in 0..nr {
            let ya = ys[j];
            let last = j + 1 == nr;
            let yb2 = if last { top(um) } else { ys[j + 1] };
            let ym = 0.5 * (ya + yb2);
            if hs.iter().any(|h| um > h.u0 && um < h.u1 && ym > h.y0 && ym < h.y1) {
                continue;
            }
            let (ta, tb) = if last { (top(ua), top(ub)) } else { (yb2, yb2) };
            quad(m, at(ua, 0.0), at(ub, 0.0), ya, ta, tb, ua, ub, yg, rgb, sty, attr);
        }
    }

    // ---- each recess
    let open = m.cur_open[0];
    for h in hs {
        let d = h.depth;
        // the back wall: the same edge, class and u as the wall (the shader's bays, the balcony door)
        quad(m, at(h.u0, d), at(h.u1, d), h.y0, h.y1, h.y1, h.u0, h.u1, yg, rgb, sty, attr);
        // the sides, ceiling and floor: no openings, the party wall's class
        m.cur_open[0] = 255;
        let plain = [attr[0], 2, attr[2], attr[3]];
        quad(m, at(h.u0, 0.0), at(h.u0, d), h.y0, h.y1, h.y1, 0.0, d, yg, rgb, sty, plain);
        quad(m, at(h.u1, d), at(h.u1, 0.0), h.y0, h.y1, h.y1, 0.0, d, yg, rgb, sty, plain);
        let ring = [at(h.u0, 0.0), at(h.u1, 0.0), at(h.u1, d), at(h.u0, d)];
        level(m, ring, h.y1, false, yg, rgb, sty, plain);
        level(m, ring, h.y0, true, yg, rgb, sty, plain);
        m.cur_open[0] = open;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_hole_leaves_the_wall_round_it_and_a_recess() {
        let mut m = Mesh::default();
        let cuts = [Cut { edge: 0, u0: 2.0, u1: 4.0, y0: 3.0, y1: 5.75, depth: 1.2 }];
        wall_with_cuts(&mut m, &cuts, 0, [0.0, 0.0], [6.0, 0.0], 6.0, 0.0, 9.0, 9.0, 0.0, [200; 3], [0; 4], [24, 0, 0, 0]);
        // 3 x 3 cells less the hole = 8 wall quads, then back, two sides, ceiling, floor
        assert_eq!(m.idx.len(), (8 + 5) * 6);
        // the wall's area is the whole less the hole
        let mut area = 0.0;
        for t in m.idx[..8 * 6].chunks(3) {
            let p = |k: u32| [m.pos[k as usize * 3] as f64, m.pos[k as usize * 3 + 1] as f64];
            let (a, b, c) = (p(t[0]), p(t[1]), p(t[2]));
            area += ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])).abs() * 0.5;
        }
        assert!((area - (54.0 - 5.5)).abs() < 1e-3, "{area}");
        // the floor faces up
        let f = &m.idx[12 * 6..12 * 6 + 3];
        let v = |k: u32| [m.pos[k as usize * 3] as f64, m.pos[k as usize * 3 + 1] as f64, m.pos[k as usize * 3 + 2] as f64];
        let (a, b, c) = (v(f[0]), v(f[1]), v(f[2]));
        let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        assert!(ny > 0.0, "floor normal y {ny}");
    }
}
