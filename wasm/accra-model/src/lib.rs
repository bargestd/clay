//! The model editor's files (src/editor/model/glb.ts, its TypeScript bit for bit, `?glb=ts` for the A/B): what loops
//! over a model's nodes, vertices, triangles and bytes.
//!
//! Reading (glb.ts readModel): the page parses the GLB's JSON (the engine's JSON.parse), checks every accessor and
//! walks the nodes; here are the nodes' world matrices (`worlds`, three.js Matrix4.compose and multiplyMatrices, as
//! src/gen/landmark.ts) and each object's arrays (`GlbFile::object`: its vertices set in the model's frame by the
//! node's world and normal matrices, each value stored as a float32 the way buildLandmark stores it; normals in bytes,
//! colours, material slots, texture coordinates through their box, the triangles).
//!
//! Writing (glb.ts writeOverlay): `Overlay::add` takes an object's arrays as the editor has them and writes its
//! primitives (one a material slot, vertices welded, set back in the node's own axes by the inverse of its world
//! matrix), index lists and instances' values shared with any written before with the same bytes, into the binary
//! chunk, and keeps each accessor's numbers for the page, which writes the JSON (JSON.stringify: its numbers must be
//! the engine's own) and hands it back to `Overlay::file` for the file.
//!
//! Every value is worked in f64 in the TypeScript's order and stored as it stores it (wasm has no fused multiply-add,
//! and Rust does not reorder floating point), and Math.round is the engine's (`js_round`).
mod place;
use std::collections::HashMap;
use std::hash::BuildHasherDefault;
use std::collections::hash_map::DefaultHasher;
use wasm_bindgen::prelude::*;

// ------------------------------------------------------------------------------------------------- matrices

/// Matrix4.compose: t, r (xyzw), s
fn compose(te: &mut [f64; 16], v: &[f64]) {
  let (tx, ty, tz) = (v[0], v[1], v[2]);
  let (x, y, z, w) = (v[3], v[4], v[5], v[6]);
  let (sx, sy, sz) = (v[7], v[8], v[9]);
  let (x2, y2, z2) = (x + x, y + y, z + z);
  let (xx, xy, xz) = (x * x2, x * y2, x * z2);
  let (yy, yz, zz) = (y * y2, y * z2, z * z2);
  let (wx, wy, wz) = (w * x2, w * y2, w * z2);
  te[0] = (1.0 - (yy + zz)) * sx; te[1] = (xy + wz) * sx; te[2] = (xz - wy) * sx; te[3] = 0.0;
  te[4] = (xy - wz) * sy; te[5] = (1.0 - (xx + zz)) * sy; te[6] = (yz + wx) * sy; te[7] = 0.0;
  te[8] = (xz + wy) * sz; te[9] = (yz - wx) * sz; te[10] = (1.0 - (xx + yy)) * sz; te[11] = 0.0;
  te[12] = tx; te[13] = ty; te[14] = tz; te[15] = 1.0;
}

/// Matrix4.multiplyMatrices: te = a x b
fn multiply(te: &mut [f64], ae: &[f64], be: &[f64]) {
  let (a11, a12, a13, a14) = (ae[0], ae[4], ae[8], ae[12]);
  let (a21, a22, a23, a24) = (ae[1], ae[5], ae[9], ae[13]);
  let (a31, a32, a33, a34) = (ae[2], ae[6], ae[10], ae[14]);
  let (a41, a42, a43, a44) = (ae[3], ae[7], ae[11], ae[15]);
  let (b11, b12, b13, b14) = (be[0], be[4], be[8], be[12]);
  let (b21, b22, b23, b24) = (be[1], be[5], be[9], be[13]);
  let (b31, b32, b33, b34) = (be[2], be[6], be[10], be[14]);
  let (b41, b42, b43, b44) = (be[3], be[7], be[11], be[15]);
  te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
  te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
  te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
  te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
  te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
  te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
  te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
  te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
  te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
  te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
  te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
  te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
  te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
  te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
  te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
  te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
}

/// Matrix3.getNormalMatrix: the inverse transpose of a Matrix4's upper 3 x 3
fn normal_matrix(me: &[f64]) -> [f64; 9] {
  let (n11, n21, n31, n12, n22, n32, n13, n23, n33) = (me[0], me[1], me[2], me[4], me[5], me[6], me[8], me[9], me[10]);
  let t11 = n33 * n22 - n32 * n23;
  let t12 = n32 * n13 - n33 * n12;
  let t13 = n23 * n12 - n22 * n13;
  let det = n11 * t11 + n21 * t12 + n31 * t13;
  let mut n = [0.0; 9];
  if det == 0.0 { return n; }
  let d = 1.0 / det;
  n[0] = t11 * d; n[3] = (n31 * n23 - n33 * n21) * d; n[6] = (n32 * n21 - n31 * n22) * d;
  n[1] = t12 * d; n[4] = (n33 * n11 - n31 * n13) * d; n[7] = (n31 * n12 - n32 * n11) * d;
  n[2] = t13 * d; n[5] = (n21 * n13 - n23 * n11) * d; n[8] = (n22 * n11 - n21 * n12) * d;
  n
}

/// Matrix4.invert; None when it has none
fn invert(me: &[f64]) -> Option<[f64; 16]> {
  let (n11, n21, n31, n41, n12, n22, n32, n42) = (me[0], me[1], me[2], me[3], me[4], me[5], me[6], me[7]);
  let (n13, n23, n33, n43, n14, n24, n34, n44) = (me[8], me[9], me[10], me[11], me[12], me[13], me[14], me[15]);
  let t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44;
  let t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44;
  let t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44;
  let t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
  let det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
  if det == 0.0 || !det.is_finite() { return None; }
  let d = 1.0 / det;
  let mut te = [0.0; 16];
  te[0] = t11 * d;
  te[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * d;
  te[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * d;
  te[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * d;
  te[4] = t12 * d;
  te[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * d;
  te[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * d;
  te[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * d;
  te[8] = t13 * d;
  te[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * d;
  te[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * d;
  te[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * d;
  te[12] = t14 * d;
  te[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * d;
  te[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * d;
  te[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * d;
  Some(te)
}

fn is_identity(m: &[f64]) -> bool {
  (0..16).all(|k| m[k] == if k % 5 == 0 { 1.0 } else { 0.0 })
}

/// Math.round: the nearest integer, a half up (towards +infinity); NaN and the infinities as they are. (x - floor(x) is
/// exact for every float, so the half is seen where the engine sees it)
#[inline]
fn js_round(x: f64) -> f64 {
  let f = x.floor();
  if x - f >= 0.5 { f + 1.0 } else { f }
}

/// glb.ts q127: a unit value as a byte, NaN as 0
#[inline]
fn q127(v: f64) -> i8 {
  let r = js_round(v * 127.0);
  if r > 127.0 { 127 } else if r < -127.0 { -127 } else if r.is_nan() { 0 } else { r as i8 }
}

/// a texture coordinate through its box as a Uint16 (glb.ts: Math.min(65535, Math.max(0, Math.round(x))) || 0)
#[inline]
fn q16(x: f64) -> u16 {
  let r = js_round(x);
  if r.is_nan() { 0 } else if r < 0.0 { 0 } else if r > 65535.0 { 65535 } else { r as u16 }
}

/// a node's matrix (column-major 16) as `worlds` takes a node: translation, rotation xyzw, scale. Empty where it cannot
/// be said that way (a skew, a flat axis, a last row that is not 0 0 0 1). Sketchfab's files place their parts so
#[wasm_bindgen]
pub fn trs_of(m: &[f64]) -> Vec<f64> {
  if m.len() != 16 || m.iter().any(|v| !v.is_finite()) || m[3] != 0.0 || m[7] != 0.0 || m[11] != 0.0 || m[15] != 1.0 { return Vec::new(); }
  let len = |c: usize| (m[c] * m[c] + m[c + 1] * m[c + 1] + m[c + 2] * m[c + 2]).sqrt();
  let (mut x, y, z) = (len(0), len(4), len(8));
  if x == 0.0 || y == 0.0 || z == 0.0 { return Vec::new(); }
  // (mirrored: the mirror goes on x, as three.js Matrix4.decompose puts it)
  let det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
  if det < 0.0 { x = -x; }
  let r = |row: usize, col: usize| m[col * 4 + row] / [x, y, z][col];
  let (a, b, c) = (r(0, 0), r(1, 1), r(2, 2));
  let t = a + b + c;
  let q = if t > 0.0 {
    let s = 0.5 / (t + 1.0).sqrt();
    [(r(2, 1) - r(1, 2)) * s, (r(0, 2) - r(2, 0)) * s, (r(1, 0) - r(0, 1)) * s, 0.25 / s]
  } else if a > b && a > c {
    let s = 2.0 * (1.0 + a - b - c).sqrt();
    [0.25 * s, (r(0, 1) + r(1, 0)) / s, (r(0, 2) + r(2, 0)) / s, (r(2, 1) - r(1, 2)) / s]
  } else if b > c {
    let s = 2.0 * (1.0 + b - a - c).sqrt();
    [(r(0, 1) + r(1, 0)) / s, 0.25 * s, (r(1, 2) + r(2, 1)) / s, (r(0, 2) - r(2, 0)) / s]
  } else {
    let s = 2.0 * (1.0 + c - a - b).sqrt();
    [(r(0, 2) + r(2, 0)) / s, (r(1, 2) + r(2, 1)) / s, 0.25 * s, (r(1, 0) - r(0, 1)) / s]
  };
  let out = vec![m[12], m[13], m[14], q[0], q[1], q[2], q[3], x, y, z];
  // (put together again it has to be the matrix that came: a skew is lost on the way)
  let (mut back, near) = ([0.0; 16], 1e-5 * x.abs().max(y).max(z));
  compose(&mut back, &out);
  if (0..12).any(|k| (back[k] - m[k]).abs() > near) { return Vec::new(); }
  out
}

/// the nodes' world matrices, in the page's walk order: `trs` ten a node (translation, rotation xyzw, scale, the
/// defaults filled in), `parent` each one's index in that order (-1: a root). 16 a node, column-major
#[wasm_bindgen]
pub fn worlds(trs: &[f64], parent: &[i32]) -> Vec<f64> {
  let n = parent.len();
  let mut out = vec![0.0; n * 16];
  let mut local = [0.0; 16];
  const ROOT: [f64; 16] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0];
  for k in 0..n {
    compose(&mut local, &trs[k * 10..k * 10 + 10]);
    let p = parent[k];
    let mut world = [0.0; 16];
    if p < 0 { multiply(&mut world, &ROOT, &local); } else {
      let at = p as usize * 16;
      multiply(&mut world, &out[at..at + 16], &local);
    }
    out[k * 16..k * 16 + 16].copy_from_slice(&world);
  }
  out
}

// ------------------------------------------------------------------------------------------------- reading

/// a model's file, held for its objects' reading (one copy of the file into this module's memory)
#[wasm_bindgen]
pub struct GlbFile {
  bytes: Vec<u8>,
}

/// the numbers a primitive is given by in `GlbFile::object`, each an i32
pub const PRIM: usize = 9;

/// an object as read: its arrays (glb.ts ModelObject.mesh, uvBox), each taken once by the page
#[wasm_bindgen]
pub struct ReadObject {
  /// 0: read; 1: an index past its primitive's vertices
  err: u32,
  pos: Vec<f32>,
  nrm: Vec<i8>,
  col: Vec<u8>,
  pm: Vec<u8>,
  uv: Option<Vec<u16>>,
  idx: Vec<u32>,
  uv_box: Option<Vec<f64>>,
}

#[wasm_bindgen]
impl ReadObject {
  pub fn err(&self) -> u32 { self.err }
  pub fn take_pos(&mut self) -> Vec<f32> { std::mem::take(&mut self.pos) }
  pub fn take_nrm(&mut self) -> Vec<i8> { std::mem::take(&mut self.nrm) }
  pub fn take_col(&mut self) -> Vec<u8> { std::mem::take(&mut self.col) }
  pub fn take_pm(&mut self) -> Vec<u8> { std::mem::take(&mut self.pm) }
  pub fn take_uv(&mut self) -> Option<Vec<u16>> { self.uv.take() }
  pub fn take_idx(&mut self) -> Vec<u32> { std::mem::take(&mut self.idx) }
  pub fn take_uv_box(&mut self) -> Option<Vec<f64>> { self.uv_box.take() }
}

#[inline]
fn f32_at(b: &[u8], at: usize) -> f32 { f32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]]) }

#[wasm_bindgen]
impl GlbFile {
  #[wasm_bindgen(constructor)]
  pub fn new(bytes: Vec<u8>) -> GlbFile { GlbFile { bytes } }

  /// an object's arrays. `world`: its node's world matrix; `instanced`: its mesh kept in its own axes; `prims`, PRIM a
  /// drawn primitive, each checked by the page: POSITION's byte offset in the file and its vertex count, NORMAL's
  /// offset, TEXCOORD_0's (-1: none), the indices' (-1: none), their count and bytes each (1, 2 or 4), the material
  /// slot, the colour as 0xrrggbb
  pub fn object(&self, world: &[f64], instanced: bool, prims: &[i32]) -> ReadObject {
    let b = &self.bytes[..];
    let np = prims.len() / PRIM;
    let p = |k: usize, f: usize| prims[k * PRIM + f];
    // sizes, and the box of the texture coordinates
    let (mut nv, mut ni3) = (0usize, 0usize);
    let mut bx = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    let mut textured = false;
    for k in 0..np {
      let n = p(k, 1) as usize;
      nv += n;
      ni3 += (if p(k, 4) >= 0 { p(k, 5) as usize } else { n }) / 3 * 3;
      let t = p(k, 3);
      if t < 0 { continue; }
      textured = textured || n > 0;
      let t = t as usize;
      for i in 0..n {
        let u = f32_at(b, t + i * 8) as f64;
        let v = f32_at(b, t + i * 8 + 4) as f64;
        if u < bx[0] { bx[0] = u; }
        if u > bx[2] { bx[2] = u; }
        if v < bx[1] { bx[1] = v; }
        if v > bx[3] { bx[3] = v; }
      }
    }
    let uv_box = if textured && bx[0] <= bx[2] && bx[1] <= bx[3] {
      if bx[2] - bx[0] < 1e-6 { bx[2] = bx[0] + 1e-6; }
      if bx[3] - bx[1] < 1e-6 { bx[3] = bx[1] + 1e-6; }
      Some(bx)
    } else { None };
    let mut pos = vec![0f32; nv * 3];
    let mut nrm = vec![0i8; nv * 3];
    let mut col = vec![0u8; nv * 4];
    let mut pm = vec![0u8; nv * 2];
    let mut uv = uv_box.map(|_| vec![0u16; nv * 2]);
    let mut idx = vec![0u32; ni3];
    let e = if instanced { None } else { Some(world) };
    let nm = e.map(normal_matrix).unwrap_or([0.0; 9]);
    let (mut v0, mut i0) = (0usize, 0usize);
    for k in 0..np {
      let (pa, n, na) = (p(k, 0) as usize, p(k, 1) as usize, p(k, 2) as usize);
      let slot = p(k, 7) as u8;
      let rgb = p(k, 8) as u32;
      let (r, g, bl) = ((rgb >> 16) as u8, (rgb >> 8) as u8, rgb as u8);
      for i in 0..n {
        let mut px = f32_at(b, pa + i * 12) as f64;
        let mut py = f32_at(b, pa + i * 12 + 4) as f64;
        let mut pz = f32_at(b, pa + i * 12 + 8) as f64;
        let mut nx = f32_at(b, na + i * 12) as f64;
        let mut ny = f32_at(b, na + i * 12 + 4) as f64;
        let mut nz = f32_at(b, na + i * 12 + 8) as f64;
        if let Some(e) = e {
          // (step for step what buildLandmark does to a part's vertices)
          let w = 1.0 / (e[3] * px + e[7] * py + e[11] * pz + e[15]);
          let tx = ((e[0] * px + e[4] * py + e[8] * pz + e[12]) * w) as f32 as f64;
          let ty = ((e[1] * px + e[5] * py + e[9] * pz + e[13]) * w) as f32 as f64;
          pz = ((e[2] * px + e[6] * py + e[10] * pz + e[14]) * w) as f32 as f64;
          px = tx; py = ty;
          let mx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
          let my = nm[1] * nx + nm[4] * ny + nm[7] * nz;
          let mz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
          let len = (mx * mx + my * my + mz * mz).sqrt();
          let inv = 1.0 / (if len == 0.0 || len.is_nan() { 1.0 } else { len });
          nx = (mx * inv) as f32 as f64; ny = (my * inv) as f32 as f64; nz = (mz * inv) as f32 as f64;
        }
        let o = v0 + i;
        pos[o * 3] = px as f32; pos[o * 3 + 1] = py as f32; pos[o * 3 + 2] = pz as f32;
        nrm[o * 3] = q127(nx); nrm[o * 3 + 1] = q127(ny); nrm[o * 3 + 2] = q127(nz);
        col[o * 4] = r; col[o * 4 + 1] = g; col[o * 4 + 2] = bl; col[o * 4 + 3] = 255;
        pm[o * 2] = slot;
      }
      if let (Some(uv), Some(bx)) = (uv.as_mut(), uv_box.as_ref()) {
        if p(k, 3) >= 0 {
          let t = p(k, 3) as usize;
          let ku = 65535.0 / (bx[2] - bx[0]);
          let kv = 65535.0 / (bx[3] - bx[1]);
          for i in 0..n {
            uv[(v0 + i) * 2] = q16((f32_at(b, t + i * 8) as f64 - bx[0]) * ku);
            uv[(v0 + i) * 2 + 1] = q16((f32_at(b, t + i * 8 + 4) as f64 - bx[1]) * kv);
          }
        }
      }
      let corners;
      if p(k, 4) >= 0 {
        let (ia, cnt, per) = (p(k, 4) as usize, p(k, 5) as usize, p(k, 6) as usize);
        corners = cnt / 3 * 3;
        for c in 0..corners {
          let s = match per {
            1 => b[ia + c] as usize,
            2 => u16::from_le_bytes([b[ia + c * 2], b[ia + c * 2 + 1]]) as usize,
            _ => u32::from_le_bytes([b[ia + c * 4], b[ia + c * 4 + 1], b[ia + c * 4 + 2], b[ia + c * 4 + 3]]) as usize,
          };
          if s >= n {
            return ReadObject { err: 1, pos: Vec::new(), nrm: Vec::new(), col: Vec::new(), pm: Vec::new(), uv: None, idx: Vec::new(), uv_box: None };
          }
          idx[i0 + c] = (v0 + s) as u32;
        }
      } else {
        corners = n / 3 * 3;
        for c in 0..corners { idx[i0 + c] = (v0 + c) as u32; }
      }
      v0 += n; i0 += corners;
    }
    ReadObject { err: 0, pos, nrm, col, pm, uv, idx, uv_box: uv_box.map(|b| b.to_vec()) }
  }
}

// ------------------------------------------------------------------------------------------------- writing

/// an accessor's numbers for the page's JSON (ACC a one in `Overlay::accessors`): its view's byte offset and length,
/// its target (0: none), component type, count, type (1 SCALAR, 2 VEC2, 3 VEC3, 4 VEC4), whether it has a box, then
/// min x y z and max x y z
pub const ACC: usize = 13;

struct Acc { at: usize, len: usize, target: u32, comp: u32, count: usize, ty: u32, bx: Option<[f64; 6]> }

/// the overlay being written
#[wasm_bindgen]
pub struct Overlay {
  bin: Vec<u8>,
  acc: Vec<Acc>,
  /// accessors written by `shared`, by a hash of their bytes
  lists: HashMap<u32, Vec<usize>, BuildHasherDefault<DefaultHasher>>,
}

/// the bytes of a slice of numbers, little-endian (wasm is)
fn bytes_of<T: Copy>(d: &[T]) -> &[u8] {
  // SAFETY: plain numbers, read as bytes
  unsafe { std::slice::from_raw_parts(d.as_ptr() as *const u8, std::mem::size_of_val(d)) }
}

impl Overlay {
  /// an accessor over `data`, on a 4-byte boundary
  fn accessor(&mut self, data: &[u8], comp: u32, per: usize, ty: u32, target: u32, bx: Option<[f64; 6]>) -> usize {
    let at = self.bin.len();
    self.bin.extend_from_slice(data);
    while self.bin.len() % 4 != 0 { self.bin.push(0); }
    let size = if comp == 5123 { 2 } else { 4 };
    self.acc.push(Acc { at, len: data.len(), target, comp, count: data.len() / size / per, ty, bx });
    self.acc.len() - 1
  }
  /// an index list or instances' values: one written before with the same bytes, element size and type is used again
  fn shared(&mut self, data: &[u8], comp: u32, per: usize, ty: u32, target: u32) -> usize {
    let mut h: u32 = (data.len() as u32).wrapping_mul(0x9e37_79b1) ^ comp ^ (ty << 16);
    for c in data.chunks(4) {
      let mut w = 0u32;
      for (i, x) in c.iter().enumerate() { w |= (*x as u32) << (i * 8); }
      h = h.wrapping_mul(31).wrapping_add(w);
    }
    if let Some(alike) = self.lists.get(&h) {
      for &k in alike {
        let a = &self.acc[k];
        if a.len == data.len() && a.comp == comp && a.ty == ty && &self.bin[a.at..a.at + a.len] == data { return k; }
      }
    }
    let k = self.accessor(data, comp, per, ty, target, None);
    self.lists.entry(h).or_default().push(k);
    k
  }
}

#[wasm_bindgen]
impl Overlay {
  #[wasm_bindgen(constructor)]
  pub fn new() -> Overlay { Overlay { bin: Vec::new(), acc: Vec::new(), lists: HashMap::default() } }

  /// an object's primitives (glb.ts writeOverlay, an object): [error (0; 1: its world matrix has no inverse; 2: a
  /// triangle past its vertices), then five a primitive: its material slot and its POSITION, NORMAL, TEXCOORD_0 (-1:
  /// none) and indices accessors]. `own`: its mesh is in its node's axes already (instanced, or an identity world);
  /// `uv_box` only with `uv`
  #[allow(clippy::too_many_arguments)]
  pub fn add(&mut self, pos: &[f32], nrm: &[i8], uv: Option<Vec<u16>>, pm: &[u8], idx: &[u32], world: &[f64], inst: bool, uv_box: Option<Vec<f64>>) -> Vec<i32> {
    let nv = pos.len() / 3;
    let nt = idx.len() / 3;
    let own = inst || is_identity(world);
    let inv = if own { [0.0; 16] } else {
      match invert(world) { Some(m) => m, None => return vec![1] }
    };
    let uv = uv.as_deref();
    let bits: &[u32] = unsafe { std::slice::from_raw_parts(pos.as_ptr() as *const u32, pos.len()) };
    // the triangles of each slot (a triangle's: its first corner's), in the order they come
    let mut first = [0i32; 257];
    for t in 0..nt {
      let v = idx[t * 3] as usize;
      if v >= nv || idx[t * 3 + 1] as usize >= nv || idx[t * 3 + 2] as usize >= nv { return vec![2]; }
      first[pm[v * 2] as usize + 1] += 1;
    }
    for s in 0..256 { first[s + 1] += first[s]; }
    let mut by_slot = vec![0i32; nt];
    let mut fill = [0i32; 256];
    fill.copy_from_slice(&first[..256]);
    for t in 0..nt {
      let s = pm[idx[t * 3] as usize * 2] as usize;
      by_slot[fill[s] as usize] = t as i32;
      fill[s] += 1;
    }
    let mut out = vec![0i32];
    // (a vertex seen in the slot in hand: where it went)
    let mut seen_in = vec![-1i32; nv];
    let mut went_to = vec![0i32; nv];
    for slot in 0..256usize {
      let tris = (first[slot + 1] - first[slot]) as usize;
      if tris == 0 { continue; }
      let corners = tris * 3;
      let mut cap = 16usize;
      while cap < corners * 2 { cap *= 2; }
      let mask = cap - 1;
      let mut table = vec![0i32; cap];                  // an output vertex + 1 by the hash of what it carries
      let mut src = vec![0i32; corners];                // each output vertex's source vertex
      let mut pp = vec![0f32; corners * 3];
      let mut nn = vec![0f32; corners * 3];
      let mut tt = uv_box.as_ref().map(|_| vec![0f32; corners * 2]);
      let mut ii = vec![0u32; corners];
      let (mut n, mut k) = (0usize, 0usize);
      for q in first[slot] as usize..first[slot + 1] as usize {
        let t = by_slot[q] as usize;
        for c in 0..3 {
          let v = idx[t * 3 + c] as usize;
          if seen_in[v] == slot as i32 { ii[k] = went_to[v] as u32; k += 1; continue; }
          let (b0, b1, b2) = (bits[v * 3], bits[v * 3 + 1], bits[v * 3 + 2]);
          let nq = (nrm[v * 3] as u8 as u32) | ((nrm[v * 3 + 1] as u8 as u32) << 8) | ((nrm[v * 3 + 2] as u8 as u32) << 16);
          let uq = uv.map(|u| u[v * 2] as u32 | ((u[v * 2 + 1] as u32) << 16)).unwrap_or(0);
          let mut h = b0.wrapping_mul(0x9e37_79b1) ^ b1.wrapping_mul(0x85eb_ca6b) ^ b2.wrapping_mul(0xc2b2_ae35)
            ^ nq.wrapping_mul(0x27d4_eb2f) ^ uq.wrapping_mul(0x1656_67b1);
          h ^= h >> 15; h = h.wrapping_mul(0x2c1b_3c6d); h ^= h >> 12;
          let mut at = h as usize & mask;
          let mut found = -1i32;
          loop {
            let e = table[at];
            if e == 0 { break; }
            let w = src[e as usize - 1] as usize;
            if bits[w * 3] == b0 && bits[w * 3 + 1] == b1 && bits[w * 3 + 2] == b2
              && nrm[w * 3] == nrm[v * 3] && nrm[w * 3 + 1] == nrm[v * 3 + 1] && nrm[w * 3 + 2] == nrm[v * 3 + 2]
              && uv.map_or(true, |u| u[w * 2] == u[v * 2] && u[w * 2 + 1] == u[v * 2 + 1]) { found = e - 1; break; }
            at = (at + 1) & mask;
          }
          if found < 0 {
            found = n as i32;
            n += 1;
            table[at] = found + 1;
            src[found as usize] = v as i32;
            let f = found as usize;
            // its place and normal in the node's own axes
            let (px, py, pz) = (pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64);
            let (mut nx, mut ny, mut nz) = (nrm[v * 3] as f64, nrm[v * 3 + 1] as f64, nrm[v * 3 + 2] as f64);
            if own { pp[f * 3] = px as f32; pp[f * 3 + 1] = py as f32; pp[f * 3 + 2] = pz as f32; } else {
              pp[f * 3] = (inv[0] * px + inv[4] * py + inv[8] * pz + inv[12]) as f32;
              pp[f * 3 + 1] = (inv[1] * px + inv[5] * py + inv[9] * pz + inv[13]) as f32;
              pp[f * 3 + 2] = (inv[2] * px + inv[6] * py + inv[10] * pz + inv[14]) as f32;
              // (the normal matrix of the inverse is the world's upper 3 x 3, transposed)
              let w = world;
              let mx = w[0] * nx + w[1] * ny + w[2] * nz;
              let my = w[4] * nx + w[5] * ny + w[6] * nz;
              let mz = w[8] * nx + w[9] * ny + w[10] * nz;
              nx = mx; ny = my; nz = mz;
            }
            let len = (nx * nx + ny * ny + nz * nz).sqrt();
            if len > 0.0 { nn[f * 3] = (nx / len) as f32; nn[f * 3 + 1] = (ny / len) as f32; nn[f * 3 + 2] = (nz / len) as f32; }
            else { nn[f * 3 + 1] = 1.0; }                 // (no direction given: up, so the file stays valid)
            if let (Some(tt), Some(u), Some(bx)) = (tt.as_mut(), uv, uv_box.as_ref()) {
              tt[f * 2] = (bx[0] + (u[v * 2] as f64 / 65535.0) * (bx[2] - bx[0])) as f32;
              tt[f * 2 + 1] = (bx[1] + (u[v * 2 + 1] as f64 / 65535.0) * (bx[3] - bx[1])) as f32;
            }
          }
          seen_in[v] = slot as i32; went_to[v] = found;
          ii[k] = found as u32; k += 1;
        }
      }
      let mut bx = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
      for i in 0..n * 3 {
        let (q, x) = (i % 3, pp[i] as f64);
        if x < bx[q] { bx[q] = x; }
        if x > bx[3 + q] { bx[3 + q] = x; }
      }
      let pa = self.accessor(bytes_of(&pp[..n * 3]), 5126, 3, 3, 34962, Some(bx));
      let na = self.accessor(bytes_of(&nn[..n * 3]), 5126, 3, 3, 34962, None);
      let ta = match tt.as_ref() { Some(tt) => self.accessor(bytes_of(&tt[..n * 2]), 5126, 2, 2, 34962, None) as i32, None => -1 };
      let ia = if n < 65536 {
        let short: Vec<u16> = ii.iter().map(|&x| x as u16).collect();
        self.shared(bytes_of(&short), 5123, 1, 1, 34963)
      } else { self.shared(bytes_of(&ii), 5125, 1, 1, 34963) };
      out.extend_from_slice(&[slot as i32, pa as i32, na as i32, ta, ia as i32]);
    }
    out
  }

  /// an instanced object's EXT_mesh_gpu_instancing attributes, after its `add` (the page has checked their lengths):
  /// the TRANSLATION, ROTATION and SCALE accessors (-1: none)
  pub fn instances(&mut self, t: Option<Vec<f32>>, r: Option<Vec<f32>>, s: Option<Vec<f32>>) -> Vec<i32> {
    let mut one = |d: Option<Vec<f32>>, per: usize, ty: u32| match d { Some(d) => self.shared(bytes_of(&d), 5126, per, ty, 0) as i32, None => -1 };
    let a = one(t, 3, 3);
    let b = one(r, 4, 4);
    let c = one(s, 3, 3);
    vec![a, b, c]
  }

  /// the binary chunk's length, all written (a file with nothing in it, deletions alone, still has its binary chunk,
  /// which the readers ask for)
  pub fn bin_size(&mut self) -> u32 {
    if self.bin.is_empty() { self.bin.extend_from_slice(&[0; 4]); }
    self.bin.len() as u32
  }

  /// the accessors' numbers, ACC each
  pub fn accessors(&self) -> Vec<f64> {
    let mut out = Vec::with_capacity(self.acc.len() * ACC);
    for a in &self.acc {
      out.extend_from_slice(&[a.at as f64, a.len as f64, a.target as f64, a.comp as f64, a.count as f64, a.ty as f64]);
      match a.bx { Some(b) => { out.push(1.0); out.extend_from_slice(&b); } None => { out.push(0.0); out.extend_from_slice(&[0.0; 6]); } }
    }
    out
  }

  /// the file: its head, the JSON (padded with spaces) and the binary chunk (after `bin_size`)
  pub fn file(&self, json: &[u8]) -> Vec<u8> {
    let jl = json.len().div_ceil(4) * 4;
    let total = 12 + 8 + jl + 8 + self.bin.len();
    let mut out = Vec::with_capacity(total);
    for w in [0x4654_6c67u32, 2, total as u32, jl as u32, 0x4e4f_534a] { out.extend_from_slice(&w.to_le_bytes()); }
    out.extend_from_slice(json);
    out.resize(20 + jl, 0x20);
    out.extend_from_slice(&(self.bin.len() as u32).to_le_bytes());
    out.extend_from_slice(&0x004e_4942u32.to_le_bytes());
    out.extend_from_slice(&self.bin);
    out
  }
}

impl Default for Overlay { fn default() -> Self { Self::new() } }

#[cfg(test)]
mod tests {
  use super::*;
  #[test]
  fn a_matrix_as_its_parts() {
    // turned about a slanted axis, unequal sizes, mirrored or not
    for mirror in [1.0, -1.0] {
      let n = (0.5f64 * 0.5 + 0.3 * 0.3 + 0.7 * 0.7 + 0.4 * 0.4).sqrt();
      let trs = [4.0, -5.0, 6.0, 0.5 / n, -0.3 / n, 0.7 / n, 0.4 / n, 80.0 * mirror, 2.0, 0.5];
      let mut m = [0.0; 16];
      compose(&mut m, &trs);
      let got = trs_of(&m);
      for (a, b) in got.iter().zip(&trs) { assert!((a - b).abs() < 1e-9, "{got:?}"); }
      assert_eq!(got.len(), 10);
    }
    // the half turns (each branch), as the Sketchfab files have them
    for q in [[1.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0], [0.0, 0.0, 1.0, 0.0]] {
      let mut m = [0.0; 16];
      compose(&mut m, &[0.0, 0.0, 0.0, q[0], q[1], q[2], q[3], 1.0, 1.0, 1.0]);
      assert_eq!(trs_of(&m).len(), 10);
    }
    // skewed, flat
    assert!(trs_of(&[1.0, 0.0, 0.0, 0.0, 0.5, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]).is_empty());
    assert!(trs_of(&[0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0]).is_empty());
  }
}
