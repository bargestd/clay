//! Bespoke D6 (ADR-0032): a hang's weights. Cloth that hangs from the waist (a skirt, a dress's skirt; the category's
//! `hang`) is never weighted as the skin under it is below the hips, or its hem would part between the legs and follow
//! each into a stride. Below the hip line each vertex is weighted to the pelvis and to both thighs:
//!
//! - **the thighs' share** grows from none at the hip line to all of it, and stays all of it below the knee (no weight
//!   below the knee, so a shin never pulls the hem). At the back it grows as the square root of the way down to the knee
//!   (a seat's cloth by the groin goes partly with a raised thigh); at the front (the lap) it is all of it FRONT_REACH
//!   of the way down, smoothly: a partial share there is blended by the skinning onto the chord between the unturned
//!   and the turned place, and sitting or squatting that put the lap's cloth inside the raised thighs and under them.
//!   Front and back are told by the vertex's depth from the hips' (smoothly over FRONT_DEPTH);
//! - **between the thighs** by the vertex's side of the midline: smoothly across the hips' width, so a stride's stretch
//!   is spread round the front and the back, not left at the middle;
//! - **a slit's panels** (a front or a back slit) each follow their own leg under its top, the smooth blend given up
//!   over SLIT_FADE of the hip-to-knee drop under it; a side slit's panels already follow their own leg;
//! - **above the hip line** the body's own weights (the transfer's), blended into the rule over BAND of the drop each
//!   way of it.
//!
//! The rule needs the landmarks hip.L, hip.R, knee.L, knee.R and crotch, and the rig's root and upperleg01.L/R.

use super::{Dense, RigWeights};
use crate::wardrobe::geom::vec::V3;

/// a slit: where (0 none, 1 left, 2 right, 3 front, 4 back) and its top's height (m, on the reference)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Slit {
    pub at: u8,
    pub top: f32,
}

/// the band about the hip line the body's weights are blended into the rule over, each way, as a share of the drop from
/// the hip line to the knee
pub const BAND: f32 = 0.12;
/// a front or back slit's panels part from the smooth blend over this share of the drop under its top
pub const SLIT_FADE: f32 = 0.1;
/// the depth (m) over which a front or back slit's half of the ring gives way to the other half
pub const SLIT_DEPTH: f32 = 0.06;
/// the front's thigh share is all of it this share of the hip-to-knee drop down
pub const FRONT_REACH: f32 = 0.35;
/// the depth (m) over which the back's rule gives way to the front's, about the hips' depth
pub const FRONT_DEPTH: f32 = 0.1;

fn smoothstep(t: f32) -> f32 {
    let t = t.clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// the full bone named, its column in `d` (added, at no weight, if the transfer gave it none)
fn column(d: &mut Dense, rig: &RigWeights, name: &str) -> Result<usize, String> {
    let b = rig.bones.iter().position(|x| x == name).ok_or_else(|| format!("hang: the rig has no {name}"))? as u16;
    if let Some(c) = d.bones.iter().position(|&x| x == b) {
        return Ok(c);
    }
    let nb = d.bones.len();
    let mut m = Vec::with_capacity(d.n * (nb + 1));
    for v in 0..d.n {
        m.extend_from_slice(&d.m[v * nb..v * nb + nb]);
        m.push(0.0);
    }
    d.m = m;
    d.bones.push(b);
    Ok(nb)
}

/// each vertex's share of the rule (0 above the band about the hip line: the body's own weights, its support; 1 under
/// it), for the rule and for the drape's pins
pub fn shares(rest: &[f32], landmarks: &[(String, V3)]) -> Result<Vec<f32>, String> {
    let lm = |n: &str| landmarks.iter().find(|(k, _)| k == n).map(|x| x.1).ok_or_else(|| format!("hang: no {n} landmark"));
    let (hl, hr, kl, kr) = (lm("hip.L")?, lm("hip.R")?, lm("knee.L")?, lm("knee.R")?);
    let y_hip = 0.5 * (hl[1] + hr[1]);
    let band = BAND * (y_hip - 0.5 * (kl[1] + kr[1])).max(1e-3);
    Ok((0..rest.len() / 3).map(|v| smoothstep((y_hip + band - rest[3 * v + 1]) / (2.0 * band))).collect())
}

/// the rule applied to `d` (one row a vertex of `rest`, the full rig's bones); how many vertices it changed
pub fn apply(rest: &[f32], rig: &RigWeights, landmarks: &[(String, V3)], d: &mut Dense, slit: Slit) -> Result<u32, String> {
    let lm = |n: &str| landmarks.iter().find(|(k, _)| k == n).map(|x| x.1).ok_or_else(|| format!("hang: no {n} landmark"));
    let (hl, hr, kl, kr, crotch) = (lm("hip.L")?, lm("hip.R")?, lm("knee.L")?, lm("knee.R")?, lm("crotch")?);
    let y_hip = 0.5 * (hl[1] + hr[1]);
    let drop = (y_hip - 0.5 * (kl[1] + kr[1])).max(1e-3);
    let share = shares(rest, landmarks)?;
    let half = (0.5 * (hl[0] - hr[0]).abs()).max(1e-3);
    // (the body's left is the side its hip.L is on)
    let left = if hl[0] >= hr[0] { 1.0 } else { -1.0 };
    let zc = 0.5 * (hl[2] + hr[2]);
    let cp = column(d, rig, "root")?;
    let cl = column(d, rig, "upperleg01.L")?;
    let cr = column(d, rig, "upperleg01.R")?;
    let nb = d.bones.len();
    let mut changed = 0;
    for v in 0..d.n {
        let p = [rest[3 * v], rest[3 * v + 1], rest[3 * v + 2]];
        let u = share[v];
        if u <= 0.0 {
            continue;
        }
        let down = ((y_hip - p[1]) / drop).clamp(0.0, 1.0);
        let front = smoothstep(0.5 + (p[2] - zc) / FRONT_DEPTH);
        let thigh = front * smoothstep(down / FRONT_REACH) + (1.0 - front) * down.sqrt();
        let x = left * (p[0] - crotch[0]);
        let mut sl = smoothstep((x + half) / (2.0 * half));
        if slit.at == 3 || slit.at == 4 {
            let sg = if slit.at == 3 { 1.0 } else { -1.0 };
            let k = smoothstep((slit.top - p[1]) / (SLIT_FADE * drop)) * smoothstep(0.5 + sg * (p[2] - zc) / SLIT_DEPTH);
            let step = if x >= 0.0 { 1.0 } else { 0.0 };
            sl += (step - sl) * k;
        }
        let row = &mut d.m[v * nb..v * nb + nb];
        for w in row.iter_mut() {
            *w *= 1.0 - u;
        }
        row[cp] += u * (1.0 - thigh);
        row[cl] += u * thigh * sl;
        row[cr] += u * thigh * (1.0 - sl);
        changed += 1;
    }
    Ok(changed)
}
