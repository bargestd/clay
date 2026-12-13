//! G4: eyewear (§7.11), placed by the landmarks, not wrapped. The head's frame on a body: x from the right ear's top to
//! the left's, z forward to the nose bridge (square to x), y up. Authored on the reference head, a pair is carried to
//! another so:
//!
//! - **the front**: turned by the frames' difference, scaled by s = clamp(|E_L − E_R| / w, headScale) (w the reference's
//!   ear-top width), with its bridge anchor at the target's nose bridge plus the authored offset (rotated and scaled),
//!   then pushed forward along the face until it is `CLEAR` (2 mm) off the skin;
//! - **each temple**, a rigid group hinged at H_L or H_R (the hinge carried with the front): its tip aimed at the
//!   target ear top plus the authored offset from it (rotated, not scaled), by the least turn about the hinge, and its
//!   length scaled along the arm so the tip reaches it (§7.11's |E − H| + the tip's offset);
//! - **the weights**: every vertex 100 % the head bone (the registry's skin allow);
//! - **the nose follow** (optional): a small translation of the front and the hinges, the nose bridge's expression
//!   delta, with the temples re-aimed so the tips stay at the ears.

use super::super::geom::vec::*;
use super::{landmark, Landmarks};

/// the front's least clearance off the face (m)
pub const CLEAR: f32 = 0.002;

/// a temple's most swing out about the head's up axis (degrees), to clear the head
pub const MAX_SWING: f32 = 25.0;

/// the head's frame from its landmarks: origin between the ear tops; columns x (to the left ear), y (up), z (forward)
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct HeadFrame {
    pub origin: V3,
    pub x: V3,
    pub y: V3,
    pub z: V3,
    /// the ear tops' distance
    pub width: f32,
}

pub fn head_frame(lm: &[(String, V3)]) -> Option<HeadFrame> {
    let (el, er, n) = (landmark(lm, "earTop.L")?, landmark(lm, "earTop.R")?, landmark(lm, "noseBridge")?);
    let origin = scale(add(el, er), 0.5);
    let width = len(sub(el, er));
    let x = normalize(sub(el, er));
    let f = sub(n, origin);
    let z = normalize(mad(f, x, -dot(f, x)));
    let y = cross(z, x);
    Some(HeadFrame { origin, x, y, z, width })
}

impl HeadFrame {
    /// a world direction in this frame's coordinates
    fn local(&self, d: V3) -> V3 {
        [dot(d, self.x), dot(d, self.y), dot(d, self.z)]
    }
    fn world(&self, l: V3) -> V3 {
        add(add(scale(self.x, l[0]), scale(self.y, l[1])), scale(self.z, l[2]))
    }
    /// a direction carried from frame `a` to this one
    fn carry(&self, a: &HeadFrame, d: V3) -> V3 {
        self.world(a.local(d))
    }
}

/// the least rotation taking unit u to unit v, applied to w
fn turn(u: V3, v: V3, w: V3) -> V3 {
    let c = dot(u, v);
    let ax = cross(u, v);
    let s = len(ax);
    if s < 1e-9 {
        return if c > 0.0 { w } else { mad(scale(w, -1.0), u, 2.0 * dot(w, u)) };
    }
    let k = scale(ax, 1.0 / s);
    // Rodrigues
    add(add(scale(w, c), scale(cross(k, w), s)), scale(k, dot(k, w) * (1.0 - c)))
}

/// a pair as authored: the rest positions on the reference head, each vertex's part (0 front, 1 the left temple, 2 the
/// right; anything else goes with the front), the bridge anchor, the hinges and the temple tips (vertex ids), and the
/// reference's landmarks
#[derive(Clone, Debug)]
pub struct Eyewear {
    pub rest: Vec<f32>,
    pub part: Vec<u8>,
    pub bridge: u32,
    pub hinge: [u32; 2],
    pub tip: [u32; 2],
    pub reference: Landmarks,
}

/// what the solve did
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct EyewearStats {
    /// the front's scale and whether the clamp held it
    pub scale: f32,
    pub clamped: bool,
    /// how far the front was pushed forward off the face (m)
    pub push: f32,
    /// each temple's length scale, and its tip's distance from its target (m)
    pub temple_scale: [f32; 2],
    pub tip_error: [f32; 2],
    /// each temple's swing out to clear the head (degrees; 0 for none)
    pub swing: [f32; 2],
}

impl Eyewear {
    /// on a target head: `lm` its landmarks; `clear(p)` the signed distance of a point off the face (positive outside),
    /// or None to skip the push; `nose` the nose bridge's expression delta (zero for none); `limits` the front's scale
    /// clamp. The positions and the stats
    pub fn solve(&self, lm: &[(String, V3)], clear: Option<&dyn Fn(V3) -> f32>, nose: V3, limits: [f32; 2]) -> Result<(Vec<f32>, EyewearStats), String> {
        let fr = head_frame(&self.reference).ok_or("eyewear: the reference has no ear tops or nose bridge")?;
        let ft = head_frame(lm).ok_or("eyewear: the head has no ear tops or nose bridge")?;
        let (nr, nt) = (landmark(&self.reference, "noseBridge").unwrap_or(fr.origin), landmark(lm, "noseBridge").unwrap_or(ft.origin));
        let raw = ft.width / fr.width.max(1e-4);
        let s = raw.clamp(limits[0], limits[1]);
        let mut st = EyewearStats { scale: s, clamped: (s - raw).abs() > 1e-6, ..Default::default() };
        let n = self.rest.len() / 3;
        let front_at = |p: V3, push: f32| add(add(nt, scale(ft.carry(&fr, sub(p, nr)), s)), add(scale(ft.z, push), nose));
        // the push: the front's least clearance raised to CLEAR (up to six rounds: the face curves under it; three left the
        // Sagerfrog pair 1.75 mm off)
        let mut push = 0.0f32;
        if let Some(f) = clear {
            for _ in 0..6 {
                let worst = (0..n).filter(|&v| self.part[v] != 1 && self.part[v] != 2).map(|v| f(front_at(get(&self.rest, v), push))).fold(f32::INFINITY, f32::min);
                if worst >= CLEAR - 1e-5 {
                    break;
                }
                push += CLEAR - worst;
            }
        }
        st.push = push;
        let mut out = vec![0.0f32; 3 * n];
        for v in 0..n {
            if self.part[v] != 1 && self.part[v] != 2 {
                set(&mut out, v, front_at(get(&self.rest, v), push));
            }
        }
        for (k, (side, name)) in [(1u8, "earTop.L"), (2u8, "earTop.R")].into_iter().enumerate() {
            let (hr, tr) = (get(&self.rest, self.hinge[k] as usize), get(&self.rest, self.tip[k] as usize));
            let (er, et) = (landmark(&self.reference, name).ok_or("eyewear: no ear top")?, landmark(lm, name).ok_or("eyewear: no ear top")?);
            let h = front_at(hr, push);
            let target = add(et, ft.carry(&fr, sub(tr, er)));
            let arm = ft.carry(&fr, sub(tr, hr));
            let (la, lt) = (len(arm), len(sub(target, h)));
            let a = scale(arm, 1.0 / la.max(1e-6));
            let b = normalize(sub(target, h));
            let ks = lt / la.max(1e-6);
            st.temple_scale[k] = ks;
            for v in 0..n {
                if self.part[v] != side {
                    continue;
                }
                let l = ft.carry(&fr, sub(get(&self.rest, v), hr));
                let l = mad(l, a, (ks - 1.0) * dot(l, a));
                set(&mut out, v, add(h, turn(a, b, l)));
            }
            // the swing: a temple aimed through the head (a pair narrower than the head behind its hinges, the
            // sunglasses pack's 10 mm in) turned out about the head's up axis through its hinge, a degree at a time,
            // until it clears the head by CLEAR; its tip leaves the ear top by as much
            if let Some(f) = clear {
                let ids: Vec<usize> = (0..n).filter(|&v| self.part[v] == side).collect();
                let at: Vec<V3> = ids.iter().map(|&v| get(&out, v)).collect();
                // (x is to the left ear: the left temple out along +x, a turn about +y by a negative angle)
                let out_sign = if side == 1 { -1.0f32 } else { 1.0 };
                let swung = |deg: f32, p: V3| {
                    let t = (out_sign * deg).to_radians();
                    let w = sub(p, h);
                    let ax = ft.y;
                    add(h, add(add(scale(w, t.cos()), scale(cross(ax, w), t.sin())), scale(ax, dot(ax, w) * (1.0 - t.cos()))))
                };
                let worst = |deg: f32| at.iter().map(|&p| f(swung(deg, p))).fold(f32::INFINITY, f32::min);
                let mut deg = 0.0f32;
                while deg < MAX_SWING && worst(deg) < CLEAR - 1e-5 {
                    deg += 1.0;
                }
                if deg > 0.0 {
                    for (i, &v) in ids.iter().enumerate() {
                        set(&mut out, v, swung(deg, at[i]));
                    }
                }
                st.swing[k] = deg;
            }
            st.tip_error[k] = len(sub(get(&out, self.tip[k] as usize), target));
        }
        Ok((out, st))
    }
}
