//! Penetration in a pose (D5, §14's 2 % over the range of motion), told apart from the body touching itself. In a pose
//! the body's own limbs meet and its skin folds: a hanging arm lies against the torso, a squat folds the belly onto
//! the thighs at the groin, a bent elbow puts the forearm against the upper arm. Under linear blending the skins there
//! even pass into each other, so cloth between them has no room to be in, and is inside one skin or another whatever
//! its weights. Phase C reports cloth inside an unlinked limb as `contact`; a pose needs the same where the body
//! touches itself (ADR-0020):
//!
//! - **The sign** is the skin's of the vertex's own region and the linked ones together, a closed surface where they
//!   meet (a region's skin alone is an open patch, and behind its border, under a hanging arm, it reads inside). A
//!   vertex within 0.1 mm of the skin is on it.
//! - **Inside its own region's skin:** penetration (OWN).
//! - **Inside a linked region's skin** (a sleeve in the torso, shorts in the thigh at the groin): contact (NO_ROOM)
//!   where the two regions meet under the vertex, its own region's closest skin point lying within 2ε of the other
//!   region's skin (the arm against the side, the thigh folded onto the belly); else penetration (LINKED_CLEAR).
//! - **Buried.** The skin the cloth covers is its stage-1 point (its closest skin point on the authoring body, a base
//!   triangle and barycentrics) carried by the body into the pose. When that skin is itself inside the body (1 mm out
//!   from it is inside: a squat's thigh passes into the belly at the groin, under linear blending), the cloth over it
//!   can't be outside: contact.
//! - **Inside an unlinked region's skin:** contact (Phase C's).
//!
//! The rule was chosen by measurement over 5 bodies, every test garment and 9 poses (the worklog): a test of the room
//! along the skin's normal above the cloth's own skin point read 0.8 % at the street rest, where this reads 0.3 %.

use super::super::fit::bind::LINKED;
use super::super::fit::report::PENETRATION_REACH;
use super::super::fit::surface::Surface;
use super::super::geom::vec::*;
use super::Near;

pub const CLEAR: u8 = 0;
pub const OWN: u8 = 1;
pub const LINKED_CLEAR: u8 = 2;
pub const NO_ROOM: u8 = 3;
pub const UNLINKED: u8 = 4;

/// a vertex within 0.1 mm of the skin is on it (Phase C's tolerance, fit::resolve)
pub const TOL: f32 = 1e-4;

/// whether the skin point `near` (stage 1's, carried by the body into its pose) is buried in the skin of `mask`: the
/// point 1 mm out along its normal is inside (a squat's thigh passed into the belly at the groin, an arm pressed into
/// the torso)
pub fn buried(skin: &Surface, near: &Near, mask: u32) -> bool {
    let Some(tri) = skin.sdf.bvh.tris.get(near.tri as usize) else { return false };
    let pos = &skin.sdf.bvh.pos;
    let s = bary(get(pos, tri[0] as usize), get(pos, tri[1] as usize), get(pos, tri[2] as usize), near.bary);
    let n = normalize(skin.sdf.face_normal(near.tri));
    skin.signed(mad(s, n, BURIED), BURIED + PENETRATION_REACH, mask).is_some_and(|x| x.0 < -TOL)
}

/// how far out from the skin `buried` looks
pub const BURIED: f32 = 1e-3;

/// each vertex of `pos` against `skin` (the body as posed): CLEAR, OWN or LINKED_CLEAR (penetration), NO_ROOM or
/// UNLINKED (contact). `region`: each vertex's region; `near`: stage 1's points; `eps`: the template's ε
pub fn classify(pos: &[f32], region: &[u8], near: &[Near], skin: &Surface, eps: f32, out: &mut Vec<u8>) {
    out.clear();
    let reach = PENETRATION_REACH;
    for (v, &r) in region.iter().enumerate() {
        let p = get(pos, v);
        let mask = LINKED[r as usize];
        match skin.signed(p, reach, mask) {
            Some((d, q)) if d < -TOL => {
                let other = skin.region[q.tri as usize];
                let c = if other == r {
                    OWN
                } else {
                    // its own region's skin under it: within 2ε of the other region's skin, the two meet there
                    match skin.signed(p, reach, 1 << r) {
                        Some((_, qo)) if skin.signed(qo.point, 2.0 * eps + reach, 1 << other).is_some_and(|x| x.0 < 2.0 * eps) => NO_ROOM,
                        _ => LINKED_CLEAR,
                    }
                };
                out.push(if c != NO_ROOM && buried(skin, &near[v], mask) { NO_ROOM } else { c });
            }
            _ => out.push(if skin.signed(p, reach, u32::MAX).is_some_and(|x| x.0 < -TOL) { UNLINKED } else { CLEAR }),
        }
    }
}
