//! Adam's placed shoes on the page, in wasm (Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become
//! rust/wasm"): src/human/wardrobe/shoes/shoe.ts's and placed.ts's own maths, ported as they are and nothing changed
//! or approximated, the same answers to the bit (checked over the street-life playground's recorded people and poses,
//! against the TypeScript, which stays behind ?shoes=ts):
//! - `ShoeKit`, a wearer's: the body's feet and legs found and measured once a bake (placed.ts bodyOf: the regions,
//!   onRestMove, footMaps, mapPoints, footFrame, heelBallAxis), the fit stood once a fit (placed.ts stand: stancer,
//!   easeAcross, placement, footMaps, squeezeMoves, ankleHeights, shinMaps, the shaft's weights and deepInShaft), a
//!   boot's own weights a level (placed.ts weigh), and each pose's maps (shoe.ts shoeMaps: the shoes' bones), written
//!   into buffers it keeps and read through views;
//! - `ShoeModel`, a shoe's (one for all its wearers): its hide maps, measures and level-0 sides;
//! - `ShoePair`: a level's pair geometry (placed.ts pairOf: the triangles a material's together, the skin
//!   attributes, three's computeBoundingSphere); `mirror_geo` (shoe.ts mirrorGeo);
//! - `PoseFinish`, the page's press of a pose that did not come pressed (shoe.ts shoeMaps + pressFeet + footHide): not
//!   ported here again but wasm/accra-human/src/finish.rs itself, compiled into this module as it is (the body
//!   workers' own Rust press; accra-human's 1.4 MB module is not loaded on the page for it), driven by
//!   src/human/finishWasm.ts's PoseFinisherWasm as the workers drive it.
//! The TypeScript left is glue: three.js objects, the rig's street matrices (src/human/rig, its own port), JSON fits.

mod fit;
mod foot;
mod js;
mod m4;

/// the body workers' press, as it is (accra-human's, not this crate's: its source is read from there, never copied)
#[allow(dead_code, clippy::all)]
#[path = "../../accra-human/src/finish.rs"]
mod finish;

use fit::{deep_in_shaft, ease_across, placement, shaft_weight, shoe_scale, squeeze_moves, Fit, Hide, Measures, SHAFT_LEAST};
use foot::{foot_frame, in_frame, map_points, Frame, Stancer, BALL_AT};
use js::{at32, max, min};
use m4::{apply, from_rows, invert, mul, M4, I4};
use wasm_bindgen::prelude::*;

/// the street bones (src/npc/pose.ts B)
const B_HEAD: usize = 4;
const B_SHIN_L: usize = 12;
const B_FOOT_L: usize = 13;
const B_SHIN_R: usize = 15;
const B_FOOT_R: usize = 16;

/// shoe.ts boneMap: a street bone's map from the body's rest to the pose
#[inline]
fn bone_map(street: &[f32], from_rest: &[f32], b: usize) -> M4 {
    mul(&from_rows(street, 12 * b), &from_rows(from_rest, 12 * b))
}

/// A shoe's, one for all its wearers (placed.ts SharedShoe): its hide maps and their boxes, the measures the fit
/// reads, its sides' level-0 vertices (each side's as drawn: the right the left mirrored where it is so)
#[wasm_bindgen]
pub struct ShoeModel {
    hide: [Hide; 2],
    m: Measures,
    pos: [Vec<f32>; 2],
}

#[wasm_bindgen]
impl ShoeModel {
    /// `boxes` the hide maps' boxes (lo xyz, hi xyz; left then right); `size` the measures' size; `back` and `front`
    /// with `has` bit 1 back, bit 2 front (not null)
    #[allow(clippy::too_many_arguments)]
    #[wasm_bindgen(constructor)]
    pub fn new(hide_l: &[f32], hide_r: &[f32], boxes: &[f64], size: &[f64], inner_width: &[f64], inner_mid: &[f64], back: f64, front: f64, has: u32, pos_l: &[f32], pos_r: &[f32]) -> Result<ShoeModel, String> {
        if boxes.len() != 12 || size.len() != 3 {
            return Err("a shoe: a box or a size of the wrong length".into());
        }
        let bx = |o: usize, maps: &[f32]| Hide { maps: maps.to_vec(), lo: [boxes[o], boxes[o + 1], boxes[o + 2]], hi: [boxes[o + 3], boxes[o + 4], boxes[o + 5]] };
        Ok(ShoeModel {
            hide: [bx(0, hide_l), bx(6, hide_r)],
            m: Measures {
                size: [size[0], size[1], size[2]],
                inner_width: inner_width.to_vec(),
                inner_mid: inner_mid.to_vec(),
                back: if has & 1 != 0 { Some(back) } else { None },
                front: if has & 2 != 0 { Some(front) } else { None },
            },
            pos: [pos_l.to_vec(), pos_r.to_vec()],
        })
    }
}

/// what `stand` writes into `stand_ptr` (f64): the eased fit's kind (0 as kept, 1 moved across, 2 and widened), its
/// at[0] and stretch[0], the scale, the ankles, whether a shaft is bent, whether an easing's sort met a NaN, then the
/// matrices by columns: M left, right, K, B, the shaft's B (16 each)
const STAND_LEN: usize = 8 + 16 * 8;
/// what `body` writes into `body_ptr` (f64): K0 left and right (16 each), then each frame: origin, fwd, lat, length,
/// floor, ball (14 each)
const BODY_LEN: usize = 32 + 2 * 14;

/// A wearer's shoes (placed.ts PlacedShoes): its body measured, its fit stood, its poses' maps
#[wasm_bindgen]
pub struct ShoeKit {
    // the body (bodyOf)
    rest: Vec<f32>,
    feet: [Vec<u32>; 2],
    legs: [Vec<u32>; 2],
    r48: Vec<f32>,
    from_rest: Vec<f32>,
    /// onRestMove's: the head's rest map's move
    e: [f64; 3],
    k0: [M4; 2],
    frames: [Frame; 2],
    /// fromRows(fromRest) of foot L, foot R, shin L, shin R (a pose's maps read them)
    fr: [M4; 4],
    body_out: Vec<f64>,
    // the fit stood (stand)
    b: [M4; 2],
    shaft_b: Option<[M4; 2]>,
    m: [M4; 2],
    ankle: [f64; 2],
    w: [Vec<f32>; 2],
    deep: [Vec<u8>; 2],
    moves: [Vec<f32>; 2],
    stand_out: Vec<f64>,
    // scratch, kept
    street: Vec<f32>,
    pts: Vec<f32>,
    pts2: Vec<f32>,
    behind: Vec<f64>,
    ease_out: Vec<f64>,
    ease_in: Vec<f64>,
    // a level's weights (weigh)
    weights: Vec<f32>,
    // a pose (maps): the rows written in (foot L, foot R, shin L, shin R: 12 floats each), the maps out
    rows: Vec<f32>,
    maps_out: Vec<f64>,
}

impl Default for ShoeKit {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl ShoeKit {
    #[wasm_bindgen(constructor)]
    pub fn new() -> ShoeKit {
        ShoeKit {
            rest: Vec::new(),
            feet: [Vec::new(), Vec::new()],
            legs: [Vec::new(), Vec::new()],
            r48: Vec::new(),
            from_rest: Vec::new(),
            e: [0.0; 3],
            k0: [I4; 2],
            frames: [Frame::ZERO; 2],
            fr: [I4; 4],
            body_out: vec![0.0; BODY_LEN],
            b: [I4; 2],
            shaft_b: None,
            m: [I4; 2],
            ankle: [0.0; 2],
            w: [Vec::new(), Vec::new()],
            deep: [Vec::new(), Vec::new()],
            moves: [Vec::new(), Vec::new()],
            stand_out: vec![0.0; STAND_LEN],
            street: Vec::new(),
            pts: Vec::new(),
            pts2: Vec::new(),
            behind: Vec::new(),
            ease_out: Vec::new(),
            ease_in: Vec::new(),
            weights: Vec::new(),
            rows: vec![0.0; 48],
            maps_out: vec![0.0; 96],
        }
    }

    /// placed.ts bodyOf: the body's rest (render vertices, 3 each) and its regions (`part`, a region a vertex), the
    /// regions' ids (foot.L, toes.L, shin.L, foot.R, toes.R, shin.R: BODY_REGIONS' places), the street rig's rest
    /// (`r48`) and maps from the rest (`from_rest`), its street matrices at the rest pose (`rest_street`: onRestMove's)
    /// and stood at the editor's rest (`street0`: stanceStreet's at pitch 0, lift 0, before onRestMove), each foot's
    /// toes' joints (`toes`, 3 a foot)
    #[allow(clippy::too_many_arguments)]
    pub fn body(&mut self, rest: &[f32], part: &[u8], ids: &[i32], r48: &[f32], from_rest: &[f32], rest_street: &[f32], street0: &[f32], toes: &[f32]) -> Result<(), String> {
        if ids.len() != 6 || toes.len() < 6 {
            return Err("the shoes' body: six regions and two feet's toes".into());
        }
        let n = rest.len() / 3;
        let is = |p: u8, of: &[i32]| of.contains(&(p as i32));
        for k in 0..2 {
            self.feet[k].clear();
            self.legs[k].clear();
        }
        // (of(names): each region's vertices in order, the feet's within the legs')
        for v in 0..n {
            let Some(&p) = part.get(v) else { continue };
            for k in 0..2 {
                let (foot, toes, shin) = (ids[3 * k], ids[3 * k + 1], ids[3 * k + 2]);
                if is(p, &[foot, toes]) {
                    self.feet[k].push(v as u32);
                }
                if is(p, &[foot, toes, shin]) {
                    self.legs[k].push(v as u32);
                }
            }
        }
        self.rest.clear();
        self.rest.extend_from_slice(rest);
        self.r48.clear();
        self.r48.extend_from_slice(r48);
        self.from_rest.clear();
        self.from_rest.extend_from_slice(from_rest);
        let e = bone_map(rest_street, from_rest, B_HEAD);
        self.e = [e[12], e[13], e[14]];
        self.fr = [from_rows(from_rest, 12 * B_FOOT_L), from_rows(from_rest, 12 * B_FOOT_R), from_rows(from_rest, 12 * B_SHIN_L), from_rows(from_rest, 12 * B_SHIN_R)];
        // (K0: the feet's maps at the editor's rest, stanceStreet(r48, fromRest, 0, 0))
        on_rest_move(street0, self.e, &mut self.street);
        self.k0 = [bone_map(&self.street, from_rest, B_FOOT_L), bone_map(&self.street, from_rest, B_FOOT_R)];
        for k in 0..2 {
            let ball = apply(&self.k0[k], [toes[3 * k] as f64, toes[3 * k + 1] as f64, toes[3 * k + 2] as f64]);
            map_points(&self.rest, &self.feet[k], &self.k0[k], &mut self.pts);
            self.frames[k] = foot_frame(&self.pts, k == 1, Some(ball));
        }
        let o = &mut self.body_out;
        o[..16].copy_from_slice(&self.k0[0]);
        o[16..32].copy_from_slice(&self.k0[1]);
        for k in 0..2 {
            let f = &self.frames[k];
            let at = 32 + 14 * k;
            o[at..at + 3].copy_from_slice(&f.origin);
            o[at + 3..at + 6].copy_from_slice(&f.fwd);
            o[at + 6..at + 9].copy_from_slice(&f.lat);
            o[at + 9] = f.length;
            o[at + 10] = f.floor;
            o[at + 11..at + 14].copy_from_slice(&f.ball.unwrap_or([f64::NAN; 3]));
        }
        Ok(())
    }
    pub fn body_ptr(&self) -> *const f64 {
        self.body_out.as_ptr()
    }
    pub fn feet_ptr(&self, k: usize) -> *const u32 {
        self.feet[k & 1].as_ptr()
    }
    pub fn feet_len(&self, k: usize) -> usize {
        self.feet[k & 1].len()
    }
    pub fn legs_ptr(&self, k: usize) -> *const u32 {
        self.legs[k & 1].as_ptr()
    }
    pub fn legs_len(&self, k: usize) -> usize {
        self.legs[k & 1].len()
    }

    /// placed.ts stand's maths: the fit (`fit`: size, stretch xyz, at xyz, turn xyz, the foot's pitch and lift, squeeze,
    /// auto) stood on the body in `shoe`, `street` the street matrices of its stance before onRestMove (stanceStreet's
    /// streetMatrices: the rig's). Writes `stand_ptr` (STAND_LEN) and the moves, the shaft's weights and deep flags
    pub fn stand(&mut self, shoe: &ShoeModel, fit: &[f64], street: &[f32]) -> Result<(), String> {
        if fit.len() != 14 {
            return Err("a fit: fourteen numbers".into());
        }
        let kept = Fit {
            size: fit[0],
            stretch: [fit[1], fit[2], fit[3]],
            at: [fit[4], fit[5], fit[6]],
            turn: [fit[7], fit[8], fit[9]],
            pitch: fit[10],
            lift: fit[11],
            squeeze: fit[12],
            auto: fit[13] != 0.0,
        };
        let ls = shoe.m.size[2];
        on_rest_move(street, self.e, &mut self.street);
        let st = &self.street;
        let fr = &self.from_rest;
        // (a heel's auto fit eased to this body's foot, stood in it as the fit stands it)
        let k = [bone_map(st, fr, B_FOOT_L), bone_map(st, fr, B_FOOT_R)];
        let stood_on = Stancer::new(&self.frames[0], false, &self.k0[0], &k[0]);
        self.behind.clear();
        let lim = BALL_AT * self.frames[0].length;
        for &v in &self.feet[0] {
            let o = 3 * v as usize;
            let p = [at32(&self.rest, o), at32(&self.rest, o + 1), at32(&self.rest, o + 2)];
            if in_frame(&self.frames[0], apply(&self.k0[0], p))[2] <= lim {
                self.behind.extend_from_slice(&stood_on.stand(p));
            }
        }
        let mut nan_sort = false;
        let eased = ease_across(&kept, &shoe.m, &self.frames[0], &self.behind, &shoe.hide[0], &mut self.ease_out, &mut self.ease_in, &mut nan_sort);
        let mut fit = kept;
        fit.at[0] = eased.at0;
        fit.stretch[0] = eased.stretch0;
        let mm = [placement(&self.frames[0], &fit, ls, false), placement(&self.frames[1], &fit, ls, true)];
        let b = [mul(&invert(&k[0]), &mm[0]), mul(&invert(&k[1]), &mm[1])];
        for side in 0..2 {
            map_points(&self.rest, &self.feet[side], &self.k0[side], &mut self.pts);
            squeeze_moves(&self.pts, &self.frames[side], &fit, &mm[side], side == 1, &self.k0[side], &mut self.moves[side]);
        }
        // (the shaft: bent where the shoe stands over the ankle, the skin in it as the shoe beside it)
        let ankle = [ankle_height(st, &self.r48, B_FOOT_L), ankle_height(st, &self.r48, B_FOOT_R)];
        let g = [bone_map(st, fr, B_SHIN_L), bone_map(st, fr, B_SHIN_R)];
        let mut up = [0.0f64; 2];
        for side in 0..2 {
            let pos = &shoe.pos[side];
            let mut y = 0.0;
            for v in 0..pos.len() / 3 {
                let q = apply(&mm[side], [pos[3 * v] as f64, pos[3 * v + 1] as f64, pos[3 * v + 2] as f64]);
                y = max(y, q[1] as f32 as f64);
            }
            up[side] = y;
        }
        let scale = shoe_scale(&fit, &self.frames[0], ls) * min(min(fit.stretch[0], fit.stretch[1]), fit.stretch[2]);
        self.shaft_b = None;
        if up[0] > ankle[0] + SHAFT_LEAST && up[1] > ankle[1] + SHAFT_LEAST {
            for side in 0..2 {
                map_points(&self.rest, &self.legs[side], &k[side], &mut self.pts);
                map_points(&self.rest, &self.legs[side], &g[side], &mut self.pts2);
                let inv = invert(&mm[side]);
                let n = self.pts.len() / 3;
                let (wk, dk) = (&mut self.w[side], &mut self.deep[side]);
                wk.clear();
                wk.resize(n, 0.0);
                dk.clear();
                dk.resize(n, 0);
                let (on_foot, on_shin) = (&self.pts, &self.pts2);
                for i in 0..n {
                    let t = shaft_weight(on_shin[3 * i + 1] as f64, ankle[side]);
                    wk[i] = t as f32;
                    let p = [0, 1, 2].map(|j| on_foot[3 * i + j] as f64 + t * (on_shin[3 * i + j] as f64 - on_foot[3 * i + j] as f64));
                    if deep_in_shaft(&shoe.hide[side], apply(&inv, p), 0.003 / scale, 0.03 / scale) {
                        dk[i] = 1;
                    }
                }
            }
            self.shaft_b = Some([mul(&invert(&g[0]), &mm[0]), mul(&invert(&g[1]), &mm[1])]);
        } else {
            for side in 0..2 {
                self.w[side].clear();
                self.deep[side].clear();
            }
        }
        self.b = b;
        self.m = mm;
        self.ankle = ankle;
        let o = &mut self.stand_out;
        o[0] = eased.kind as f64;
        o[1] = eased.at0;
        o[2] = eased.stretch0;
        o[3] = scale;
        o[4] = ankle[0];
        o[5] = ankle[1];
        o[6] = if self.shaft_b.is_some() { 1.0 } else { 0.0 };
        o[7] = if nan_sort { 1.0 } else { 0.0 };
        let ms: [&M4; 8] = [&mm[0], &mm[1], &k[0], &k[1], &b[0], &b[1], self.shaft_b.as_ref().map_or(&I4, |s| &s[0]), self.shaft_b.as_ref().map_or(&I4, |s| &s[1])];
        for (i, m) in ms.iter().enumerate() {
            o[8 + 16 * i..24 + 16 * i].copy_from_slice(&m[..]);
        }
        Ok(())
    }
    pub fn stand_ptr(&self) -> *const f64 {
        self.stand_out.as_ptr()
    }
    pub fn moves_ptr(&self, k: usize) -> *const f32 {
        self.moves[k & 1].as_ptr()
    }
    pub fn moves_len(&self, k: usize) -> usize {
        self.moves[k & 1].len()
    }
    pub fn shaft_w_ptr(&self, k: usize) -> *const f32 {
        self.w[k & 1].as_ptr()
    }
    pub fn shaft_deep_ptr(&self, k: usize) -> *const u8 {
        self.deep[k & 1].as_ptr()
    }
    pub fn shaft_len(&self, k: usize) -> usize {
        self.w[k & 1].len()
    }

    /// placed.ts weigh: a level's own weights from the stance (each side's vertices, the left's then the right's): how
    /// much of each the shin carries, 4 a vertex (1 − w, w, 0, 0) in `weights_ptr`
    pub fn weigh(&mut self, pos_l: &[f32], pos_r: &[f32]) -> usize {
        let n = (pos_l.len() + pos_r.len()) / 3;
        self.weights.clear();
        self.weights.resize(4 * n, 0.0);
        let mut off = 0;
        for (j, pos) in [pos_l, pos_r].into_iter().enumerate() {
            let m = &self.m[j];
            for v in 0..pos.len() / 3 {
                let y = m[1] * pos[3 * v] as f64 + m[5] * pos[3 * v + 1] as f64 + m[9] * pos[3 * v + 2] as f64 + m[13];
                let w = shaft_weight(y, self.ankle[j]);
                self.weights[4 * (off + v)] = (1.0 - w) as f32;
                self.weights[4 * (off + v) + 1] = w as f32;
            }
            off += pos.len() / 3;
        }
        n
    }
    pub fn weights_ptr(&self) -> *const f32 {
        self.weights.as_ptr()
    }

    /// a pose's rows (4 × 12 floats): each foot's and each shin's street or full-rig matrix by rows, written by the
    /// caller before `maps` (shoe.ts shoeMaps reads them from the street or the full rig's bones)
    pub fn rows_ptr(&mut self) -> *mut f32 {
        self.rows.as_mut_ptr()
    }
    /// shoe.ts shoeMaps on the rows written (`at_rest`: none, the rest's identity maps): F left, right, W left, right,
    /// V left, right (16 each, by columns) into `maps_ptr`. Whether the shaft's V is there
    pub fn maps(&mut self, at_rest: bool) -> bool {
        let r = &self.rows;
        let f = if at_rest { [I4, I4] } else { [mul(&from_rows(r, 0), &self.fr[0]), mul(&from_rows(r, 12), &self.fr[1])] };
        let w = [mul(&f[0], &self.b[0]), mul(&f[1], &self.b[1])];
        let o = &mut self.maps_out;
        o[..16].copy_from_slice(&f[0]);
        o[16..32].copy_from_slice(&f[1]);
        o[32..48].copy_from_slice(&w[0]);
        o[48..64].copy_from_slice(&w[1]);
        let Some(sb) = self.shaft_b.as_ref() else { return false };
        let g = if at_rest { [I4, I4] } else { [mul(&from_rows(r, 24), &self.fr[2]), mul(&from_rows(r, 36), &self.fr[3])] };
        o[64..80].copy_from_slice(&mul(&g[0], &sb[0]));
        o[80..96].copy_from_slice(&mul(&g[1], &sb[1]));
        true
    }
    pub fn maps_ptr(&self) -> *const f64 {
        self.maps_out.as_ptr()
    }
}

/// shoe.ts onRestMove: the street matrices moved as the editor moves a pose kept outside the pose modes (the head's
/// rest map's move `e` taken off every bone), into `out`
fn on_rest_move(street: &[f32], e: [f64; 3], out: &mut Vec<f32>) {
    out.clear();
    out.extend_from_slice(street);
    let mut o = 0;
    while o + 11 < out.len() {
        out[o + 3] = (out[o + 3] as f64 - e[0]) as f32;
        out[o + 7] = (out[o + 7] as f64 - e[1]) as f32;
        out[o + 11] = (out[o + 11] as f64 - e[2]) as f32;
        o += 12;
    }
}
/// shoe.ts ankleHeights, a foot's: its joint in the street rest carried by its foot
fn ankle_height(street: &[f32], r48: &[f32], b: usize) -> f64 {
    apply(&from_rows(street, 12 * b), [at32(r48, 3 * b), at32(r48, 3 * b + 1), at32(r48, 3 * b + 2)])[1]
}

/// placed.ts pairOf's own arrays: the left's vertices then the right's, the triangles a material's together (the
/// left's, then the right's), each vertex's four bones and weights, and three's bounding sphere round them
#[wasm_bindgen]
pub struct ShoePair {
    index: Vec<u32>,
    at: usize,
    groups: Vec<u32>,
    bone: Vec<u16>,
    weight: Vec<f32>,
    sphere: [f64; 4],
}

#[wasm_bindgen]
impl ShoePair {
    /// `*_groups` each side's groups (material, first, count: 3 a group); `*_pos` each side's positions
    #[wasm_bindgen(constructor)]
    pub fn new(l_index: &[u32], r_index: &[u32], l_groups: &[u32], r_groups: &[u32], l_pos: &[f32], r_pos: &[f32]) -> Result<ShoePair, String> {
        let nl = l_pos.len() / 3;
        let n = nl + r_pos.len() / 3;
        let mut mats: Vec<u32> = Vec::new();
        for g in l_groups.chunks_exact(3).chain(r_groups.chunks_exact(3)) {
            if !mats.contains(&g[0]) {
                mats.push(g[0]);
            }
        }
        let len = l_index.len() + r_index.len();
        let mut index = vec![0u32; len];
        let mut groups = Vec::with_capacity(3 * mats.len());
        let mut at = 0usize;
        // (a typed array's subarray: its ends clamped to it)
        let sub = |a: &[u32], first: u32, count: u32| -> (usize, usize) {
            let (b, e) = (3 * first as usize, 3 * (first as usize + count as usize));
            let (b, e) = (b.min(a.len()), e.min(a.len()));
            (b, e.max(b))
        };
        for &m in &mats {
            let first = at;
            for g in l_groups.chunks_exact(3).filter(|g| g[0] == m) {
                let (b, e) = sub(l_index, g[1], g[2]);
                // (index.set past its end throws, as a RangeError would)
                if at + (e - b) > len {
                    return Err("a shoe's pair: its left's triangles past the pair's".into());
                }
                index[at..at + (e - b)].copy_from_slice(&l_index[b..e]);
                at += 3 * g[2] as usize;
            }
            for g in r_groups.chunks_exact(3).filter(|g| g[0] == m) {
                let (b, e) = sub(r_index, g[1], g[2]);
                // (a write past a typed array's end is dropped; a sum past 2³² wraps, as a Uint32Array's store does)
                for (i, &s) in r_index[b..e].iter().enumerate() {
                    if at + i < len {
                        index[at + i] = (s as u64 + nl as u64) as u32;
                    }
                }
                at += 3 * g[2] as usize;
            }
            if at > first {
                groups.extend_from_slice(&[first as u32, (at - first) as u32, m]);
            }
        }
        let mut bone = vec![0u16; 4 * n];
        let mut weight = vec![0.0f32; 4 * n];
        for v in 0..n {
            let sd = if v < nl { 0 } else { 2 };
            weight[4 * v] = 1.0;
            bone[4 * v] = sd;
            bone[4 * v + 1] = sd + 1;
            bone[4 * v + 2] = sd;
            bone[4 * v + 3] = sd;
        }
        Ok(ShoePair { index, at, groups, bone, weight, sphere: bounding_sphere(l_pos, r_pos) })
    }
    pub fn index_ptr(&self) -> *const u32 {
        self.index.as_ptr()
    }
    pub fn index_len(&self) -> usize {
        self.index.len()
    }
    /// the triangles' corners written (setIndex takes `index_len` of them when all were, else these)
    pub fn at(&self) -> usize {
        self.at
    }
    /// the groups (start, count, material: 3 a group)
    pub fn groups_ptr(&self) -> *const u32 {
        self.groups.as_ptr()
    }
    pub fn groups_len(&self) -> usize {
        self.groups.len()
    }
    pub fn bone_ptr(&self) -> *const u16 {
        self.bone.as_ptr()
    }
    pub fn weight_ptr(&self) -> *const f32 {
        self.weight.as_ptr()
    }
    /// 4 a vertex
    pub fn skin_len(&self) -> usize {
        self.weight.len()
    }
    /// the bounding sphere: centre xyz, radius
    pub fn sphere_ptr(&self) -> *const f64 {
        self.sphere.as_ptr()
    }
}

/// three's BufferGeometry.computeBoundingSphere over the left's positions then the right's (no morphs): the box's
/// centre (Box3.setFromBufferAttribute: Math.min and Math.max a point; getCenter: (min + max) × 0.5, the origin when
/// empty), then the farthest point's squared distance (Vector3.distanceToSquared), its root
fn bounding_sphere(l: &[f32], r: &[f32]) -> [f64; 4] {
    let pts = || l.chunks_exact(3).chain(r.chunks_exact(3)).map(|p| [p[0] as f64, p[1] as f64, p[2] as f64]);
    let (mut lo, mut hi) = ([f64::INFINITY; 3], [f64::NEG_INFINITY; 3]);
    for p in pts() {
        for k in 0..3 {
            lo[k] = min(lo[k], p[k]);
            hi[k] = max(hi[k], p[k]);
        }
    }
    let empty = hi[0] < lo[0] || hi[1] < lo[1] || hi[2] < lo[2];
    let c = if empty { [0.0; 3] } else { [(lo[0] + hi[0]) * 0.5, (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5] };
    let mut r2 = 0.0;
    for p in pts() {
        let (dx, dy, dz) = (c[0] - p[0], c[1] - p[1], c[2] - p[2]);
        r2 = max(r2, dx * dx + dy * dy + dz * dz);
    }
    [c[0], c[1], c[2], r2.sqrt()]
}

/// shoe.ts mirrorGeo, in place on its copies: x → −x (positions and normals), each triangle wound the other way
#[wasm_bindgen]
pub fn mirror_geo(pos: &mut [f32], nrm: &mut [f32], index: &mut [u32]) {
    let mut i = 0;
    while i < pos.len() {
        pos[i] = -pos[i];
        if let Some(x) = nrm.get_mut(i) {
            *x = -*x;
        }
        i += 3;
    }
    for t in index.chunks_exact_mut(3) {
        t.swap(1, 2);
    }
}
