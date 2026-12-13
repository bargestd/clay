//! The GPU's palettes of a pose (src/human/gpuSkin.ts StreetPalette.set and FullPalette.set, ported; Kobina, 13 Dec
//! 2026: "if anthing can be come rust/wasm it must become rust/wasm"): a pose's matrices (12 floats a bone, 3 × 4 by
//! rows) laid out as three.js's bone texture reads them (16 a bone, 4 × 4 by columns, the last row 0 0 0 1), and for
//! the full rig's palette the same rows kept by slot for the skin's uniform array. Copies of f32s: the same bits as
//! the TypeScript's writes. The page copies the pose in (one copy), calls once, copies the layouts out (one copy
//! each), into the arrays three.js uploads.
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Palette {
    inp: Vec<f32>,
    rows: Vec<f32>,
    mats: Vec<f32>,
    /// the bone of each slot (the full palette's; the street's: 0, 1, … in order)
    bone: Vec<u16>,
}

#[inline]
fn column(m: &[f32], o: usize, b: &mut [f32]) {
    let b = &mut b[..16];
    let m = &m[o..o + 12];
    b[0] = m[0];
    b[1] = m[4];
    b[2] = m[8];
    b[3] = 0.0;
    b[4] = m[1];
    b[5] = m[5];
    b[6] = m[9];
    b[7] = 0.0;
    b[8] = m[2];
    b[9] = m[6];
    b[10] = m[10];
    b[11] = 0.0;
    b[12] = m[3];
    b[13] = m[7];
    b[14] = m[11];
    b[15] = 1.0;
}

#[wasm_bindgen]
impl Palette {
    /// `bone`: each slot's bone (its matrix's place in the input, 12 floats each); `inputs`: the input's floats
    #[wasm_bindgen(constructor)]
    pub fn new(bone: &[u16], inputs: usize) -> Palette {
        let n = bone.len();
        Palette { inp: vec![0.0; inputs], rows: vec![0.0; 12 * n], mats: vec![0.0; 16 * n], bone: bone.to_vec() }
    }
    pub fn inp_ptr(&self) -> *const f32 {
        self.inp.as_ptr()
    }
    pub fn inp_len(&self) -> usize {
        self.inp.len()
    }
    pub fn rows_ptr(&self) -> *const f32 {
        self.rows.as_ptr()
    }
    pub fn mats_ptr(&self) -> *const f32 {
        self.mats.as_ptr()
    }
    pub fn slots(&self) -> usize {
        self.bone.len()
    }
    /// StreetPalette.set: each slot's matrix (the street's: the first bones in order) into the bone texture's layout
    pub fn street(&mut self) {
        let (inp, mats) = (&self.inp, &mut self.mats);
        for (s, b) in mats.chunks_exact_mut(16).enumerate() {
            column(inp, 12 * s, b);
        }
    }
    /// FullPalette.set: each slot's bone's matrix into the rows (as they are) and the bone texture's layout
    pub fn full(&mut self) {
        let (inp, rows, mats) = (&self.inp, &mut self.rows, &mut self.mats);
        for (&bone, (r, b)) in self.bone.iter().zip(rows.chunks_exact_mut(12).zip(mats.chunks_exact_mut(16))) {
            let o = 12 * bone as usize;
            r.copy_from_slice(&inp[o..o + 12]);
            column(inp, o, b);
        }
    }
}
