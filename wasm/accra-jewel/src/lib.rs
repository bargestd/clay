//! Adam's jewellery in wasm (src/human/wardrobe/jewellery; Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it
//! must become rust/wasm"), ported bit for bit from its TypeScript (checked over the street-life playground's bodies
//! and pieces: every frame, placement, chain's rest and pose the same to the bit):
//! - jewel.ts placeFrame (earFrame, limbFrame, section, rayHit; contract.ts socketAt, landmarkAt): frame.rs, through
//!   JewelStatics (the pack's, once) and JewelBody (a bake's rest in base order; placed.ts bodyOf's remap from the
//!   render order is its `from_render`);
//! - jewel.ts placement (euler, fittedScale): place.rs, JewelPlacer (its frame and piece written into its staging, the
//!   matrix read back from there: nothing made a call);
//! - jewel.ts chainSkin and chainRest (contract.ts TriIndex, closestBary): chain.rs, JewelChainSkin, in rest.ts's
//!   worker;
//! - placed.ts's per-pose placing (each piece's bone map from the rest to the pose, times its placement): JewelPoser,
//!   one call a pose, the pose written into its staging and the matrices read through views;
//! - placed.ts statics' ears (face-parts.bin's region bytes): `jewel_ears`.
//!
//! The wrapper is src/human/wardrobe/jewellery/jewelWasm.ts; the TypeScript stays behind ?jewel=ts for the A/B.
mod chain;
mod frame;
mod js;
mod m4;
mod place;

use wasm_bindgen::prelude::*;

/// what the frames are found from that is the body pack's (once a pack): each base vertex's region, the base mesh,
/// its triangles, the ears' vertices; the contract's sockets, the face's landmarks, the regions' indices and the neck's
/// base, by slot (frame.rs SOCKETS, FACES, REGIONS)
#[wasm_bindgen]
pub struct JewelStatics {
    s: frame::Statics,
}

#[wasm_bindgen]
impl JewelStatics {
    #[wasm_bindgen(constructor)]
    pub fn new(labels: &[u8], base: &[f32], tri: &[u32], ears: &[u32]) -> JewelStatics {
        JewelStatics { s: frame::Statics::new(labels, base, tri, ears) }
    }
    /// a socket (SocketDef: its vertices and weights, its triangle, its rest's turn)
    #[allow(clippy::too_many_arguments)]
    pub fn set_socket(&mut self, slot: u32, verts: &[u32], w: &[f64], t0: u32, t1: u32, t2: u32, qx: f64, qy: f64, qz: f64, qw: f64) {
        if let Some(s) = self.s.sockets.get_mut(slot as usize) {
            *s = frame::Socket { on: true, verts: verts.to_vec(), w: w.to_vec(), tri: [t0, t1, t2], rest_quat: [qx, qy, qz, qw] };
        }
    }
    /// a face landmark's base vertex
    pub fn set_face(&mut self, slot: u32, vertex: u32) {
        if let Some(f) = self.s.face.get_mut(slot as usize) {
            *f = vertex;
        }
    }
    /// the regions' indices: neck, hand.L, hand.R, forearm.L, forearm.R (−1: none)
    pub fn set_regions(&mut self, r: &[i32]) {
        self.s.set_regions(r);
    }
    /// the neck's base (landmarks.neckBase): its triangle and barycentrics
    pub fn set_neck_base(&mut self, t0: u32, t1: u32, t2: u32, b0: f64, b1: f64, b2: f64) {
        self.s.neck_base = Some(([t0, t1, t2], [b0, b1, b2]));
    }
}

/// a body at its rest in base order (a bake's), the frames found on it
#[wasm_bindgen]
pub struct JewelBody {
    pos: Vec<f32>,
    nrm: Vec<f32>,
    scratch: Vec<m4::V3>,
    out: Vec<f64>,
    hole: Vec<f64>,
}

#[wasm_bindgen]
impl JewelBody {
    /// a body already in base order
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], nrm: &[f32]) -> JewelBody {
        JewelBody { pos: pos.to_vec(), nrm: nrm.to_vec(), scratch: Vec::new(), out: vec![0.0; place::FRAME_LEN], hole: Vec::new() }
    }
    /// placed.ts bodyOf: the rest in the render order (`rest`, `rn`) put in base order (`src` each render vertex's base
    /// vertex; each base vertex its first render vertex's), `n` base vertices
    pub fn from_render(rest: &[f32], rn: &[f32], src: &[u32], n: u32) -> JewelBody {
        let n = n as usize;
        let mut pos = vec![0f32; 3 * n];
        let mut nrm = vec![0f32; 3 * n];
        let mut seen = vec![false; n];
        let m = (rest.len() / 3).min(src.len());
        for v in 0..m {
            let b = src[v] as usize;
            if b >= n || seen[b] {
                continue;
            }
            seen[b] = true;
            pos[3 * b..3 * b + 3].copy_from_slice(&rest[3 * v..3 * v + 3]);
            if 3 * v + 3 <= rn.len() {
                nrm[3 * b..3 * b + 3].copy_from_slice(&rn[3 * v..3 * v + 3]);
            }
        }
        JewelBody { pos, nrm, scratch: Vec::new(), out: vec![0.0; place::FRAME_LEN], hole: Vec::new() }
    }
    /// the positions in base order (a copy)
    pub fn pos(&self) -> Vec<f32> {
        self.pos.clone()
    }
    /// the normals in base order (a copy)
    pub fn nrm(&self) -> Vec<f32> {
        self.nrm.clone()
    }
    /// placeFrame at a place (`spot` frame.rs SPOT_*, `finger` 0 thumb .. 4 little): 0, its frame in `frame_out` (o,
    /// x, y, z, has radius, radius, has surface, surface); else why not (frame.rs E_* | the slot)
    pub fn frame(&mut self, st: &JewelStatics, spot: u32, right: bool, finger: u32) -> i32 {
        let scratch = std::mem::take(&mut self.scratch);
        let mut b = frame::Body::new(&st.s, &self.pos, &self.nrm, scratch);
        let r = b.place_frame(spot, right, finger as usize);
        self.scratch = b.into_scratch();
        match r {
            Ok(f) => {
                let o = &mut self.out;
                o[..3].copy_from_slice(&f.o);
                o[3..6].copy_from_slice(&f.x);
                o[6..9].copy_from_slice(&f.y);
                o[9..12].copy_from_slice(&f.z);
                o[12] = if f.radius.is_some() { 1.0 } else { 0.0 };
                o[13] = f.radius.unwrap_or(0.0);
                o[14] = if f.surface.is_some() { 1.0 } else { 0.0 };
                o[15] = f.surface.unwrap_or(0.0);
                self.hole.clear();
                if let Some(h) = &f.hole {
                    self.hole.extend_from_slice(h);
                }
                0
            }
            Err(e) => e,
        }
    }
    /// the last frame found (FRAME_LEN numbers)
    pub fn frame_out(&self) -> Vec<f64> {
        self.out.clone()
    }
    /// the last frame's hole, a finger's (HOLE_PLANES × HOLE_WAYS; none: empty)
    pub fn hole_out(&self) -> Vec<f64> {
        self.hole.clone()
    }
}

/// jewel.ts placement, through a staging of its own (one a thread): a place's frame (FRAME_LEN numbers, as JewelBody
/// gives it) written at 0, the piece's (place.rs PARAMS_LEN) after it, `place` writes the 4 × 4 matrix by columns
/// after those, then a ring's grow each way round (jewel.ts ringGrow, HOLE_WAYS; 0 for any other piece). A ring's
/// frame's hole goes in a staging of its own (`hole_ptr`: 1 if there is one, then HOLE_PLANES × HOLE_WAYS)
#[wasm_bindgen]
pub struct JewelPlacer {
    buf: Vec<f64>,
    hole: Vec<f64>,
}

#[wasm_bindgen]
impl JewelPlacer {
    #[wasm_bindgen(constructor)]
    pub fn new() -> JewelPlacer {
        JewelPlacer {
            buf: vec![0.0; place::FRAME_LEN + place::PARAMS_LEN + 16 + frame::HOLE_WAYS],
            hole: vec![0.0; 1 + frame::HOLE_PLANES * frame::HOLE_WAYS],
        }
    }
    /// where the staging is (FRAME_LEN + PARAMS_LEN + 16 + HOLE_WAYS f64s)
    pub fn ptr(&mut self) -> usize {
        self.buf.as_mut_ptr() as usize
    }
    /// where the hole's staging is (1 + HOLE_PLANES × HOLE_WAYS f64s)
    pub fn hole_ptr(&mut self) -> usize {
        self.hole.as_mut_ptr() as usize
    }
    pub fn place(&mut self) {
        let (fl, pl) = (place::FRAME_LEN, place::PARAMS_LEN);
        let f = place::F::read(&self.buf[..fl]);
        let m = place::placement(&f, &self.buf[fl..fl + pl]);
        self.buf[fl + pl..fl + pl + 16].copy_from_slice(&m);
        let hole = if self.hole[0] != 0.0 { Some(&self.hole[1..]) } else { None };
        let g = place::grow(&f, &self.buf[fl..fl + pl], hole);
        self.buf[fl + pl + 16..fl + pl + 16 + frame::HOLE_WAYS].copy_from_slice(&g);
    }
}

impl Default for JewelPlacer {
    fn default() -> Self {
        Self::new()
    }
}

/// placed.ts statics' ears: the base vertices whose byte in face-parts.bin's regions is `k`
#[wasm_bindgen]
pub fn jewel_ears(bytes: &[u8], k: i32) -> Vec<u32> {
    let mut out = Vec::new();
    for (v, &b) in bytes.iter().enumerate() {
        if b as i32 == k {
            out.push(v as u32);
        }
    }
    out
}

/// the skin a chain rests on (jewel.ts chainSkin), and its rests found (chainRest)
#[wasm_bindgen]
pub struct JewelChainSkin {
    s: chain::ChainSkin,
}

#[wasm_bindgen]
impl JewelChainSkin {
    /// `keep` the regions kept (scalp, face, neck, torso, upperArm.L, upperArm.R: their indices), `oy` the neck's
    /// height
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], tri: &[u32], labels: &[u8], keep: &[i32], oy: f64) -> JewelChainSkin {
        JewelChainSkin { s: chain::ChainSkin::new(pos, tri, labels, keep, oy) }
    }
    /// the skin with the clothes over it (jewel.ts dressedSkin, then chainSkin on it): `nrm` the skin's normals,
    /// `dress` the regions dressed (neck, torso, upperArm.L, upperArm.R: their indices), the garments' positions and
    /// triangles packed one after another with each one's count of floats and of indices and its stand-off where drawn,
    /// `room` the room left over the outermost (jewel.ts DRESS_ROOM)
    #[allow(clippy::too_many_arguments)]
    pub fn dressed(pos: &[f32], nrm: &[f32], tri: &[u32], labels: &[u8], keep: &[i32], oy: f64, dress: &[i32], cloth_pos: &[f32], cloth_tri: &[u32], cloth_verts: &[u32], cloth_tris: &[u32], cloth_push: &[f64], room: f64) -> JewelChainSkin {
        let p = chain::dress(pos, nrm, labels, dress, oy, cloth_pos, cloth_tri, cloth_verts, cloth_tris, cloth_push, room);
        JewelChainSkin { s: chain::ChainSkin::new(&p, tri, labels, keep, oy) }
    }
    /// the skin's positions it rests on (dressed: as moved out over the clothes; the proof's)
    pub fn pos(&self) -> Vec<f32> {
        self.s.positions().to_vec()
    }
    /// chainRest: `pts` the chain's points, `frame` the neck's frame (FRAME_LEN), `params` its placement's piece
    /// (PARAMS_LEN), `tol` how far its links may go into the skin; its move (3), tilt and size
    pub fn rest(&mut self, pts: &[f32], frame: &[f64], params: &[f64], tol: f64) -> Vec<f64> {
        if frame.len() < place::FRAME_LEN || params.len() < place::PARAMS_LEN {
            return vec![0.0, 0.0, 0.0, 0.0, 1.0];
        }
        let (at, tilt, size) = self.s.chain_rest(pts, &place::F::read(frame), params, tol);
        vec![at[0], at[1], at[2], tilt, size]
    }
    /// the chain draped over the skin at its rest (chain.rs chain_drape): `params` its placement's piece with the
    /// rest's move, tilt and size in the extra's places; each of its DRAPE_PARTS parts' move in the chain's own frame
    /// (3 each), then each part's distance moved (m)
    pub fn drape(&mut self, pts: &[f32], frame: &[f64], params: &[f64], tol: f64) -> Vec<f64> {
        if frame.len() < place::FRAME_LEN || params.len() < place::PARAMS_LEN {
            return vec![0.0; 4 * chain::DRAPE_PARTS];
        }
        self.s.chain_drape(pts, &place::F::read(frame), &params[..place::PARAMS_LEN], tol)
    }
    /// TriIndex.closest(p, bary, rings) on this skin: the triangle (its first-corner index, −1 none) and the
    /// barycentrics (the proof's: closest checked against the TypeScript's on its own)
    pub fn closest(&mut self, x: f64, y: f64, z: f64, rings: i32) -> Vec<f64> {
        let mut w = [0.0; 3];
        let t = self.s.closest_probe(&[x, y, z], &mut w, rings as i64);
        vec![t as f64, w[0], w[1], w[2]]
    }
}

/// the slots a person's pieces are posed in (a place's index in jewel.ts PLACES)
const SLOTS: usize = 32;
/// placed.ts place(): each piece where its bone has it in a pose, `M` its placement, carried by its street bone's map
/// from the rest (shoe.ts boneMap: street ∘ fromRest), or, where the body is skinned on the full rig and the piece has
/// a full rig bone (`set_full`), by that bone's skin matrix after the street bone's map from the rest (shoe.ts fullMap:
/// bones ∘ fromRest; 14 Dec 2026, a ring rode its street finger bone 7 mm, up to 19, off the finger the full rig
/// skins). Its pieces and the rest's maps are kept; a pose is written into its staging (`street_ptr`, and the full
/// rig's bones into `bones_ptr`'s), then `place` (or `place_full`) writes each piece's matrix (16 numbers, by columns)
/// at its slot in `out_ptr`
#[wasm_bindgen]
pub struct JewelPoser {
    from_rest: Vec<f32>,
    street: Vec<f32>,
    /// the full rig's bones of the pose (3 × 4 by rows each, Posed.bones), staged by place_full's caller
    bones: Vec<f32>,
    m: Vec<m4::M4>,
    bone: Vec<u32>,
    /// each slot's full rig bone (its place in Posed.bones), -1 none: carried by its street bone
    full: Vec<i32>,
    on: u32,
    out: Vec<f64>,
}

#[wasm_bindgen]
impl JewelPoser {
    /// `street_len` a pose's numbers (48 bones × 12)
    #[wasm_bindgen(constructor)]
    pub fn new(street_len: u32) -> JewelPoser {
        JewelPoser {
            from_rest: Vec::new(),
            street: vec![0.0; street_len as usize],
            bones: Vec::new(),
            m: vec![m4::m4(); SLOTS],
            bone: vec![0; SLOTS],
            full: vec![-1; SLOTS],
            on: 0,
            out: vec![0.0; 16 * SLOTS],
        }
    }
    /// the body's maps from its rest (the rig's fromRest)
    pub fn set_from_rest(&mut self, from_rest: &[f32]) {
        self.from_rest.clear();
        self.from_rest.extend_from_slice(from_rest);
    }
    /// a piece at a slot: its placement and its street bone
    pub fn set_piece(&mut self, slot: u32, m: &[f64], bone: u32) {
        let s = slot as usize;
        if s >= SLOTS || m.len() < 16 {
            return;
        }
        self.m[s].copy_from_slice(&m[..16]);
        self.bone[s] = bone;
        self.on |= 1 << s;
    }
    /// a slot's full rig bone (its place in the pose's bones; -1: none, carried by its street bone)
    pub fn set_full(&mut self, slot: u32, full: i32) {
        if let Some(f) = self.full.get_mut(slot as usize) {
            *f = full;
        }
    }
    /// where the full rig's bones of a pose are written (`len` f32s: the staging grown to it first; read the pointer
    /// again after, the memory may have moved)
    pub fn bones_ptr(&mut self, len: u32) -> usize {
        if self.bones.len() != len as usize {
            self.bones.resize(len as usize, 0.0);
        }
        self.bones.as_mut_ptr() as usize
    }
    /// a slot emptied
    pub fn off(&mut self, slot: u32) {
        if (slot as usize) < SLOTS {
            self.on &= !(1u32 << slot);
        }
    }
    pub fn clear(&mut self) {
        self.on = 0;
    }
    pub fn street_len(&self) -> u32 {
        self.street.len() as u32
    }
    /// where a pose is written (street_len f32s)
    pub fn street_ptr(&mut self) -> usize {
        self.street.as_mut_ptr() as usize
    }
    /// where the matrices are read (16 f64s a slot)
    pub fn out_ptr(&self) -> usize {
        self.out.as_ptr() as usize
    }
    /// each piece's matrix in the pose staged (mul(boneMap(street, fromRest, bone), M)); the slots written
    pub fn place(&mut self) -> u32 {
        let mut on = self.on;
        while on != 0 {
            let s = on.trailing_zeros() as usize;
            on &= on - 1;
            let w = m4::mul(&m4::bone_map(&self.street, &self.from_rest, self.bone[s] as usize), &self.m[s]);
            self.out[16 * s..16 * s + 16].copy_from_slice(&w);
        }
        self.on
    }
    /// each piece's matrix in the pose staged with the full rig's bones staged too: a piece with a full rig bone by
    /// mul(fullMap(bones, full, fromRest, bone), M), the others as `place`; the slots written
    pub fn place_full(&mut self) -> u32 {
        let mut on = self.on;
        while on != 0 {
            let s = on.trailing_zeros() as usize;
            on &= on - 1;
            let (b, f) = (self.bone[s] as usize, self.full[s]);
            let map = if f >= 0 && 12 * (f as usize + 1) <= self.bones.len() {
                m4::mul(&m4::from_rows(&self.bones, 12 * f as usize), &m4::from_rows(&self.from_rest, 12 * b))
            } else {
                m4::bone_map(&self.street, &self.from_rest, b)
            };
            let w = m4::mul(&map, &self.m[s]);
            self.out[16 * s..16 * s + 16].copy_from_slice(&w);
        }
        self.on
    }
}
