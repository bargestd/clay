//! G5: hats (§7.12). The crown wraps the scalp and the forehead (Phase C's fit, the manifest's template). The brim is a
//! rigid group scaled by the head: by the crown's rim as fitted over as authored (the head's circumference where the
//! hat sits), clamped to `headScale` ([0.92, 1.08]); a second fit puts it on with that shape (`brim_scale`).
//!
//! The crown's inside, for the hair (§15 Q3: hide inside, keep below), is a `HatVolume`: from the head's centre
//! between the ear tops, the inner shell's distance along each direction of a latitude-longitude grid (the first
//! crossing of a crown triangle; −1 where none), the rim's plane, and at each longitude the rim's distance. A hair
//! card's point above the rim plane is under the hat (hidden, inside the crown or pushed in through it); one just under
//! the rim, within `PRESS`, is pressed in to the rim's distance, fading out by the band's foot, so hair comes out from
//! under the hat rather than through its edge (src/human/hair/hat.ts).

use super::super::geom::bvh::Bvh;
use super::super::geom::vec::*;
use super::landmark;
use super::openings::ring;

/// the grid: rows over the polar angle from up (0 to π), columns over the longitude
pub const ROWS: usize = 16;
pub const COLS: usize = 32;
/// the band under the rim the hair is pressed in (m)
pub const PRESS: f32 = 0.03;

/// the brim's scale: the rim's perimeter fitted over authored, clamped
pub fn brim_scale(rest_perimeter: f32, fitted_perimeter: f32, limits: [f32; 2]) -> f32 {
    if rest_perimeter <= 0.0 {
        return 1.0;
    }
    (fitted_perimeter / rest_perimeter).clamp(limits[0], limits[1])
}

/// the crown's inside as the hair reads it
#[derive(Clone, Debug, PartialEq)]
pub struct HatVolume {
    pub centre: V3,
    pub rim_centre: V3,
    /// the rim plane's normal, into the crown (up)
    pub rim_normal: V3,
    /// ROWS × COLS distances from the centre (−1 none)
    pub radius: Vec<f32>,
    /// COLS distances of the rim from the centre, at each longitude (in the rim plane's directions)
    pub rim: Vec<f32>,
}

/// a grid direction: row i (polar angle from +y), column j (longitude from +z towards +x)
pub fn direction(i: f32, j: f32) -> V3 {
    let th = std::f32::consts::PI * (i + 0.5) / ROWS as f32;
    let ph = 2.0 * std::f32::consts::PI * j / COLS as f32;
    [th.sin() * ph.sin(), th.cos(), th.sin() * ph.cos()]
}

/// the volume of a fitted crown: `pos` the hat's positions, `crown` its triangles that are the crown (the brim and the
/// badges left out), `rim` the crown's rim loop, `lm` the body's landmarks
pub fn volume(pos: &[f32], crown: &[[u32; 3]], rim: &[u32], lm: &[(String, V3)]) -> Result<HatVolume, String> {
    let (el, er) = (landmark(lm, "earTop.L").ok_or("hat: no ear tops")?, landmark(lm, "earTop.R").ok_or("hat: no ear tops")?);
    let centre = scale(add(el, er), 0.5);
    let r = ring(pos, rim);
    let mut n = r.normal;
    if n[1] < 0.0 {
        n = scale(n, -1.0);
    }
    let bvh = Bvh::new(pos, crown);
    let mut radius = vec![-1.0f32; ROWS * COLS];
    for i in 0..ROWS {
        for j in 0..COLS {
            let d = direction(i as f32, j as f32);
            if let Some(h) = bvh.ray(centre, d, 1.0, |_, t| t > 0.0) {
                radius[i * COLS + j] = h.t;
            }
        }
    }
    // the rim's distance at each longitude: the loop's point nearest that longitude, in the rim plane
    let mut rim_d = vec![0.0f32; COLS];
    for (j, out) in rim_d.iter_mut().enumerate() {
        let ph = 2.0 * std::f32::consts::PI * j as f32 / COLS as f32;
        let want = [ph.sin(), 0.0, ph.cos()];
        let mut best = (f32::NEG_INFINITY, 0.0f32);
        for &v in rim {
            let q = sub(get(pos, v as usize), centre);
            let flat = normalize([q[0], 0.0, q[2]]);
            let c = dot(flat, want);
            if c > best.0 {
                best = (c, len(q));
            }
        }
        *out = best.1;
    }
    Ok(HatVolume { centre, rim_centre: r.centre, rim_normal: n, radius, rim: rim_d })
}

impl HatVolume {
    /// the volume flat: centre, rim centre, rim normal (9), ROWS, COLS, the radii, the rim's distances
    pub fn flat(&self) -> Vec<f32> {
        let mut o = Vec::with_capacity(11 + self.radius.len() + self.rim.len());
        o.extend_from_slice(&self.centre);
        o.extend_from_slice(&self.rim_centre);
        o.extend_from_slice(&self.rim_normal);
        o.push(ROWS as f32);
        o.push(COLS as f32);
        o.extend_from_slice(&self.radius);
        o.extend_from_slice(&self.rim);
        o
    }
}
