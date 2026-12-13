//! Triangle and vertex frames, and offsets in them (B2; PROMPT §7.1, §7.3).
//!
//! A triangle's frame (§7.1): e1 = normalize(B − A), n = normalize((B − A) × (C − A)), e2 = n × e1. A point p bound
//! to the triangle at q = αA + βB + γC keeps its offset o = (p − q)·(e1, e2, n); on the changed triangle it goes back
//! to q′ + o.x·e1′ + o.y·e2′ + o.z·n′. A vertex's frame (§7.3's detail is stored in the smoothed surface's frame):
//! n its area-weighted normal, e1 the direction to a fixed neighbour (the next corner of its first triangle, in index
//! order, so it is the same on every body) projected into the tangent plane, e2 = n × e1.

use super::vec::*;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    pub e1: V3,
    pub e2: V3,
    pub n: V3,
}

impl Frame {
    /// §7.1's frame of triangle abc
    pub fn of_triangle(a: V3, b: V3, c: V3) -> Frame {
        let e1 = normalize(sub(b, a));
        let n = normalize(cross(sub(b, a), sub(c, a)));
        Frame { e1, e2: cross(n, e1), n }
    }

    /// p − q in the frame
    #[inline]
    pub fn encode(&self, q: V3, p: V3) -> V3 {
        let d = sub(p, q);
        [dot(d, self.e1), dot(d, self.e2), dot(d, self.n)]
    }

    /// q + o in world space
    #[inline]
    pub fn decode(&self, q: V3, o: V3) -> V3 {
        mad(mad(mad(q, self.e1, o[0]), self.e2, o[1]), self.n, o[2])
    }

    /// a vector (not a point) in the frame, and back
    #[inline]
    pub fn to_local(&self, v: V3) -> V3 {
        [dot(v, self.e1), dot(v, self.e2), dot(v, self.n)]
    }
    #[inline]
    pub fn to_world(&self, o: V3) -> V3 {
        mad(mad(scale(self.e1, o[0]), self.e2, o[1]), self.n, o[2])
    }
}

/// a triangle's area
#[inline]
pub fn area(a: V3, b: V3, c: V3) -> f32 {
    0.5 * len(cross(sub(b, a), sub(c, a)))
}

/// Each vertex's frame (see the module's note), into `out`. A vertex in no triangle gets the world axes.
pub fn vertex_frames(pos: &[f32], tris: &[[u32; 3]], out: &mut Vec<Frame>) {
    let n = pos.len() / 3;
    let mut normal = vec![[0.0f32; 3]; n];
    let mut toward = vec![u32::MAX; n];
    for tr in tris {
        let (a, b, c) = (get(pos, tr[0] as usize), get(pos, tr[1] as usize), get(pos, tr[2] as usize));
        // area-weighted: the cross product's length is twice the area
        let fnm = cross(sub(b, a), sub(c, a));
        for k in 0..3 {
            let v = tr[k] as usize;
            normal[v] = add(normal[v], fnm);
            if toward[v] == u32::MAX {
                toward[v] = tr[(k + 1) % 3];
            }
        }
    }
    out.clear();
    out.reserve(n);
    for v in 0..n {
        let nv = normalize(normal[v]);
        if toward[v] == u32::MAX || len2(nv) == 0.0 {
            out.push(Frame { e1: [1.0, 0.0, 0.0], e2: [0.0, 1.0, 0.0], n: [0.0, 0.0, 1.0] });
            continue;
        }
        let d = sub(get(pos, toward[v] as usize), get(pos, v));
        let mut e1 = normalize(mad(d, nv, -dot(d, nv)));
        if len2(e1) == 0.0 {
            // the neighbour lies along the normal: any tangent, picked the same way every time
            let a = if nv[0].abs() < 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] };
            e1 = normalize(cross(nv, a));
        }
        out.push(Frame { e1, e2: cross(nv, e1), n: nv });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wardrobe::geom::tests::Rng;

    /// a rotation about a unit axis
    fn rotate(axis: V3, angle: f32, v: V3) -> V3 {
        let (s, c) = angle.sin_cos();
        // Rodrigues
        add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1.0 - c)))
    }

    #[test]
    fn a_frame_is_right_handed_and_orthonormal() {
        let mut rng = Rng(1);
        for _ in 0..200 {
            let (a, b, c) = ([rng.signed(), rng.signed(), rng.signed()], [rng.signed(), rng.signed(), rng.signed()], [rng.signed(), rng.signed(), rng.signed()]);
            let f = Frame::of_triangle(a, b, c);
            for (x, y) in [(f.e1, f.e2), (f.e2, f.n), (f.n, f.e1)] {
                assert!(dot(x, y).abs() < 1e-5);
            }
            for x in [f.e1, f.e2, f.n] {
                assert!((len(x) - 1.0).abs() < 1e-5);
            }
            assert!(len(sub(cross(f.e1, f.e2), f.n)) < 1e-5);
        }
    }

    #[test]
    fn an_offset_rides_a_rigid_motion_exactly() {
        let mut rng = Rng(2);
        for _ in 0..200 {
            let (a, b, c) = ([rng.signed(), rng.signed(), rng.signed()], [rng.signed(), rng.signed(), rng.signed()], [rng.signed(), rng.signed(), rng.signed()]);
            let p = [rng.signed(), rng.signed(), rng.signed()];
            let w = closest_bary(p, a, b, c);
            let q = bary(a, b, c, w);
            let f = Frame::of_triangle(a, b, c);
            let o = f.encode(q, p);
            assert!(len(sub(f.decode(q, o), p)) < 1e-5);
            // move the triangle rigidly: the reconstructed point moves with it
            let axis = normalize([rng.signed(), rng.signed(), rng.signed()]);
            let ang = rng.signed() * 3.0;
            let t = [rng.signed(), rng.signed(), rng.signed()];
            let m = |x: V3| add(rotate(axis, ang, x), t);
            let (a2, b2, c2) = (m(a), m(b), m(c));
            let q2 = bary(a2, b2, c2, w);
            let p2 = Frame::of_triangle(a2, b2, c2).decode(q2, o);
            assert!(len(sub(p2, m(p))) < 2e-5, "{}", len(sub(p2, m(p))));
        }
    }

    #[test]
    fn vertex_frames_follow_the_surface() {
        // a flat grid in z = 0 (counter-clockwise from +z): every normal is +z
        let (w, h) = (5usize, 4usize);
        let pos: Vec<f32> = (0..w * h).flat_map(|i| [(i % w) as f32 * 0.1, (i / w) as f32 * 0.1, 0.0]).collect();
        let mut tris = Vec::new();
        for y in 0..h - 1 {
            for x in 0..w - 1 {
                let v = (y * w + x) as u32;
                tris.push([v, v + 1, v + w as u32 + 1]);
                tris.push([v, v + w as u32 + 1, v + w as u32]);
            }
        }
        let mut f = Vec::new();
        vertex_frames(&pos, &tris, &mut f);
        for fr in &f {
            assert!(len(sub(fr.n, [0.0, 0.0, 1.0])) < 1e-6);
            assert!(fr.e1[2].abs() < 1e-6 && (len(fr.e1) - 1.0).abs() < 1e-6);
        }
        // the same mesh rotated: the frames rotate with it
        let axis = normalize([1.0, 2.0, 0.5]);
        let rot: Vec<f32> = (0..w * h).flat_map(|i| rotate(axis, 0.7, get(&pos, i))).collect();
        let mut g = Vec::new();
        vertex_frames(&rot, &tris, &mut g);
        for (a, b) in f.iter().zip(&g) {
            assert!(len(sub(rotate(axis, 0.7, a.e1), b.e1)) < 1e-5);
            assert!(len(sub(rotate(axis, 0.7, a.n), b.n)) < 1e-5);
        }
    }
}
