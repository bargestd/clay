//! The model in hand set where the game sets it (src/editor/model/world.ts, whose TypeScript loops these were): its
//! vertices, and its materials' texture coordinates as src/gen/landmark.ts `finish` makes them, so a finish looks the
//! same while it is edited as once it is saved.
//!
//! A slot's kind: FLAT, metres along a wall and up it, or east and north on the rest; OWN, the model's own coordinates
//! where it has them (murals, pitching, crushed rock, the beach bars' scans); SLOPE, level and up whatever slope it lies
//! on (zinc, bamboo); THATCH, the same counted in courses, or the model's own where a face has them.
//!
//! A face has none in an object whose other faces do when its three corners have the same (the reader and the editor's
//! tools leave zeros there): `thatch_uv` gives those theirs before the file is written, or the game would draw one
//! smeared straw over them.
use wasm_bindgen::prelude::*;

const OWN: u8 = 1;
const SLOPE: u8 = 2;
const THATCH: u8 = 3;
/// what a thatch course shows of its slope (m): src/surface/thatchSize.ts TH_COURSE
const COURSE: f64 = 0.32;

#[inline]
fn or1(v: f64) -> f64 { if v == 0.0 || v.is_nan() { 1.0 } else { v } }

/// which vertices no triangle with coordinates of its own uses
fn bare(nv: usize, uv: &[u16], idx: &[u32]) -> Vec<bool> {
  let mut out = vec![true; nv];
  for t in idx.chunks_exact(3) {
    let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
    if a >= nv || b >= nv || c >= nv { continue; }
    let at = |v: usize| (uv[v * 2], uv[v * 2 + 1]);
    if at(a) != at(b) || at(a) != at(c) { out[a] = false; out[b] = false; out[c] = false; }
  }
  out
}

/// a vertex's coordinates by its slot's kind: (x, y, z) where it stands, `oy` its ground
#[inline]
fn coords(kind: u8, x: f64, y: f64, z: f64, n: &[i8], oy: f64) -> (f64, f64) {
  let (a, b, c) = (n[0] as f64, n[1] as f64, n[2] as f64);
  let nl = or1((a * a + b * b + c * c).sqrt());
  let (nx, ny, nz) = (a / nl, b / nl, c / nl);
  let hl = or1((nx * nx + nz * nz).sqrt());
  let slope = kind >= SLOPE;
  if !(ny.abs() < 0.7 || (slope && hl > 0.03)) { return (x, -z); }
  let up = if slope { (y - oy) / hl } else { y - oy };
  (x * (-nz / hl) + z * (nx / hl), if kind == THATCH { up / COURSE } else { up })
}

#[wasm_bindgen]
pub struct Placed { pos: Vec<f32>, uv: Vec<f32> }
#[wasm_bindgen]
impl Placed {
  pub fn take_pos(&mut self) -> Vec<f32> { std::mem::take(&mut self.pos) }
  pub fn take_uv(&mut self) -> Vec<f32> { std::mem::take(&mut self.uv) }
}

/// an object placed: moved by (ax, oy, az), or by `lift` a vertex in oy's stead (one laid over the terrain). `kinds`: a
/// slot's kind each
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn place(pos: &[f32], nrm: &[i8], pm: &[u8], idx: &[u32], uv: Option<Vec<u16>>, uv_box: Option<Vec<f64>>, kinds: &[u8], ax: f64, az: f64, oy: f64, lift: Option<Vec<f64>>) -> Placed {
  let nv = pos.len() / 3;
  let own = match (&uv, &uv_box) { (Some(u), Some(b)) if u.len() >= nv * 2 && b.len() == 4 => Some((u, b)), _ => None };
  let none = match own { Some((u, _)) if kinds.contains(&THATCH) => bare(nv, u, idx), _ => Vec::new() };
  let (mut p, mut t) = (vec![0f32; nv * 3], vec![0f32; nv * 2]);
  for v in 0..nv {
    let (x, z) = (pos[v * 3] as f64 + ax, pos[v * 3 + 2] as f64 + az);
    let y = pos[v * 3 + 1] as f64 + lift.as_ref().map_or(oy, |l| l[v]);
    p[v * 3] = x as f32; p[v * 3 + 1] = y as f32; p[v * 3 + 2] = z as f32;
    let kind = kinds.get(pm[v * 2] as usize).copied().unwrap_or(0);
    let (a, b) = match own {
      Some((u, bx)) if kind == OWN || (kind == THATCH && !none[v]) => (
        bx[0] + (u[v * 2] as f64 / 65535.0) * (bx[2] - bx[0]),
        1.0 - (bx[1] + (u[v * 2 + 1] as f64 / 65535.0) * (bx[3] - bx[1])),
      ),
      _ => coords(kind, x, y, z, &nrm[v * 3..v * 3 + 3], oy),
    };
    t[v * 2] = a as f32; t[v * 2 + 1] = b as f32;
  }
  Placed { pos: p, uv: t }
}

#[wasm_bindgen]
pub struct ThatchUv { uv: Vec<u16>, bx: Vec<f64> }
#[wasm_bindgen]
impl ThatchUv {
  pub fn take_uv(&mut self) -> Vec<u16> { std::mem::take(&mut self.uv) }
  pub fn take_box(&mut self) -> Vec<f64> { std::mem::take(&mut self.bx) }
}

/// an object's coordinates with its thatched faces that have none given theirs (glTF's v runs down: 1 less the
/// shader's); undefined where there are none to give
#[wasm_bindgen]
pub fn thatch_uv(pos: &[f32], nrm: &[i8], pm: &[u8], idx: &[u32], uv: &[u16], uv_box: &[f64], kinds: &[u8]) -> Option<ThatchUv> {
  let nv = pos.len() / 3;
  if uv.len() < nv * 2 || uv_box.len() != 4 { return None; }
  let mut used = vec![false; nv];
  for &v in idx { if (v as usize) < nv { used[v as usize] = true; } }
  let none = bare(nv, uv, idx);
  let mut bx = [uv_box[0], uv_box[1], uv_box[2], uv_box[3]];
  let mut any = false;
  let mut all = vec![0f64; nv * 2];
  for v in 0..nv {
    let give = used[v] && none[v] && kinds.get(pm[v * 2] as usize) == Some(&THATCH);
    let (a, b) = if give {
      let (a, b) = coords(THATCH, pos[v * 3] as f64, pos[v * 3 + 1] as f64, pos[v * 3 + 2] as f64, &nrm[v * 3..v * 3 + 3], 0.0);
      any = true;
      (a, 1.0 - b)
    } else {
      (uv_box[0] + (uv[v * 2] as f64 / 65535.0) * (uv_box[2] - uv_box[0]), uv_box[1] + (uv[v * 2 + 1] as f64 / 65535.0) * (uv_box[3] - uv_box[1]))
    };
    all[v * 2] = a; all[v * 2 + 1] = b;
    bx[0] = bx[0].min(a); bx[1] = bx[1].min(b); bx[2] = bx[2].max(a); bx[3] = bx[3].max(b);
  }
  if !any { return None; }
  let k = [65535.0 / (bx[2] - bx[0]).max(1e-9), 65535.0 / (bx[3] - bx[1]).max(1e-9)];
  let out = all.iter().enumerate().map(|(i, x)| ((x - bx[i & 1]) * k[i & 1]).round().clamp(0.0, 65535.0) as u16).collect();
  Some(ThatchUv { uv: out, bx: bx.to_vec() })
}
