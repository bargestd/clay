//! Adam's far crowd in a handful of draws (src/human/farBatch.ts; Kobina, 14 Dec 2026, the scale plan's item 3: the
//! far crowd drawn in a constant handful of draws whatever its number).
//!
//! The page keeps the buffers three.js draws from; this keeps the room in them and the frame's lists:
//! - each batch's (a kind's: the stand-ins' bodies, their base layers, the garments, the shoes) vertex and index room,
//!   handed out at a person's entry and taken back at its leaving (first fit, freed blocks joined);
//! - its draws ("rows": a range of its indices, a person's, a material's values on the page's table row of the same
//!   number), live ones listed densely so a frame walks only them;
//! - the people's places (a world matrix each, and whether it is seen), written by the page each frame;
//! - each frame, one call: every batch's draws of the people seen (WEBGL_multi_draw's starts in bytes, counts, and the
//!   row each is, the vertex stage's `gl_DrawID` to row), and each row's world matrix in three's batching texture's
//!   layout (a row's own place: its person's);
//! - at an entry, a geometry's indices moved to where its vertices went (`rebase`);
//! - a map's levels for the batches' texture arrays (`mips`): its 128 px picture resampled square if it was not, and
//!   halved to 1 px, an sRGB one's averaged as light (as the GPU makes an sRGB texture's).
//!
//! Nothing here allocates after `kind` but an entry's `rebase` and `mips` (the page's events, not its frames).
use wasm_bindgen::prelude::*;

/// the street playground's walkers (apps/sandbox/street-life.ts): CrowdWalk
mod paths;
mod walk;

/// a free list over a buffer's room: blocks (start, length) by start, joined when they touch
struct Room {
  free: Vec<(u32, u32)>,
  cap: u32,
}
impl Room {
  fn new(cap: u32) -> Room { Room { free: vec![(0, cap)], cap } }
  /// the first block that fits `n`, its start (None: no room)
  fn take(&mut self, n: u32) -> Option<u32> {
    if n == 0 { return Some(0); }
    let i = self.free.iter().position(|&(_, len)| len >= n)?;
    let (s, len) = self.free[i];
    if len == n { self.free.remove(i); } else { self.free[i] = (s + n, len - n); }
    Some(s)
  }
  fn give(&mut self, s: u32, n: u32) {
    if n == 0 { return; }
    let i = self.free.partition_point(|&(b, _)| b < s);
    self.free.insert(i, (s, n));
    // (joined with the next, then the one before)
    if i + 1 < self.free.len() && self.free[i].0 + self.free[i].1 == self.free[i + 1].0 {
      self.free[i].1 += self.free[i + 1].1;
      self.free.remove(i + 1);
    }
    if i > 0 && self.free[i - 1].0 + self.free[i - 1].1 == self.free[i].0 {
      self.free[i - 1].1 += self.free[i].1;
      self.free.remove(i);
    }
  }
  fn used(&self) -> u32 { self.cap - self.free.iter().map(|&(_, n)| n).sum::<u32>() }
}

/// a batch: its buffers' room, its rows, the frame's draws
struct Kind {
  verts: Room,
  index: Room,
  /// a row's person, first index, index count; whether it is live and where in `live`
  person: Vec<u32>,
  first: Vec<u32>,
  count: Vec<u32>,
  at: Vec<u32>,
  live: Vec<u32>,
  rows_free: Vec<u32>,
  /// the frame's draws: starts in bytes (u32 indices), counts, rows; each row's matrix (16 a row, three's layout)
  starts: Vec<i32>,
  counts: Vec<i32>,
  ids: Vec<u32>,
  mats: Vec<f32>,
  draws: u32,
  /// the highest row handed out, plus one (the page uploads the matrices up to it)
  rows_hi: u32,
}
const NONE: u32 = u32::MAX;
impl Kind {
  fn new(verts: u32, index: u32, rows: u32) -> Kind {
    let r = rows as usize;
    Kind {
      verts: Room::new(verts), index: Room::new(index),
      person: vec![NONE; r], first: vec![0; r], count: vec![0; r], at: vec![NONE; r], live: Vec::with_capacity(r),
      rows_free: (0..rows).rev().collect(),
      starts: vec![0; r], counts: vec![0; r], ids: vec![0; ids_len(r)], mats: vec![0.0; mats_len(r)], draws: 0, rows_hi: 0,
    }
  }
}
/// three's BatchedMesh's textures for `r` instances, whose data the page points at these buffers: the draws' rows a
/// square of `ceil(sqrt(r))` texels (_initIndirectTexture), the matrices a square of 4 texels a matrix, its side a
/// multiple of 4 (_initMatricesTexture)
fn ids_len(r: usize) -> usize { let s = (r as f64).sqrt().ceil() as usize; s * s }
fn mats_len(r: usize) -> usize { let s = (((r as f64 * 4.0).sqrt() / 4.0).ceil() as usize * 4).max(4); s * s * 4 }

#[wasm_bindgen]
pub struct FarCrowd {
  kinds: Vec<Kind>,
  /// the people's world matrices (16 a slot, three's column order) and whether each is seen, the page's each frame
  places: Vec<f32>,
  seen: Vec<u8>,
  people_free: Vec<u32>,
  scratch: Vec<u32>,
  levels: Vec<u8>,
}

#[wasm_bindgen]
impl FarCrowd {
  /// room for `people` people and `kinds` batches (each given its room by `kind`)
  #[wasm_bindgen(constructor)]
  pub fn new(people: u32, kinds: u32) -> FarCrowd {
    FarCrowd {
      kinds: (0..kinds).map(|_| Kind::new(0, 0, 0)).collect(),
      places: vec![0.0; 16 * people as usize],
      seen: vec![0; people as usize],
      people_free: (0..people).rev().collect(),
      scratch: Vec::new(),
      levels: Vec::new(),
    }
  }
  /// a batch's room: vertices, indices, draws
  pub fn kind(&mut self, k: u32, verts: u32, index: u32, rows: u32) { self.kinds[k as usize] = Kind::new(verts, index, rows); }

  /// a person's slot (-1: full)
  pub fn add_person(&mut self) -> i32 { self.people_free.pop().map_or(-1, |p| p as i32) }
  pub fn drop_person(&mut self, p: u32) {
    self.seen[p as usize] = 0;
    self.people_free.push(p);
  }
  pub fn places_ptr(&self) -> *const f32 { self.places.as_ptr() }
  pub fn seen_ptr(&self) -> *const u8 { self.seen.as_ptr() }

  /// `n` vertices' room in batch `k`, its first (-1: none)
  pub fn take_verts(&mut self, k: u32, n: u32) -> i32 { self.kinds[k as usize].verts.take(n).map_or(-1, |s| s as i32) }
  pub fn give_verts(&mut self, k: u32, s: u32, n: u32) { self.kinds[k as usize].verts.give(s, n); }
  pub fn take_index(&mut self, k: u32, n: u32) -> i32 { self.kinds[k as usize].index.take(n).map_or(-1, |s| s as i32) }
  pub fn give_index(&mut self, k: u32, s: u32, n: u32) { self.kinds[k as usize].index.give(s, n); }
  /// what batch `k` has handed out: vertices, indices, rows
  pub fn used_verts(&self, k: u32) -> u32 { self.kinds[k as usize].verts.used() }
  pub fn used_index(&self, k: u32) -> u32 { self.kinds[k as usize].index.used() }
  pub fn used_rows(&self, k: u32) -> u32 { self.kinds[k as usize].live.len() as u32 }

  /// a draw of person `p` in batch `k`: `count` indices from `first`; its row (-1: none left)
  pub fn add_row(&mut self, k: u32, p: u32, first: u32, count: u32) -> i32 {
    let kd = &mut self.kinds[k as usize];
    let Some(r) = kd.rows_free.pop() else { return -1 };
    let i = r as usize;
    kd.person[i] = p;
    kd.first[i] = first;
    kd.count[i] = count;
    kd.at[i] = kd.live.len() as u32;
    kd.live.push(r);
    kd.rows_hi = kd.rows_hi.max(r + 1);
    r as i32
  }
  pub fn drop_row(&mut self, k: u32, r: u32) {
    let kd = &mut self.kinds[k as usize];
    let i = r as usize;
    let at = kd.at[i];
    if at == NONE { return; }
    // (swapped with the last live row)
    let last = *kd.live.last().unwrap();
    kd.live[at as usize] = last;
    kd.at[last as usize] = at;
    kd.live.pop();
    kd.at[i] = NONE;
    kd.person[i] = NONE;
    kd.rows_free.push(r);
    while kd.rows_hi > 0 && kd.at[kd.rows_hi as usize - 1] == NONE { kd.rows_hi -= 1; }
  }

  /// the frame: every batch's draws of the people seen, each row's matrix its person's; the draws in all
  pub fn frame(&mut self) -> u32 {
    let mut all = 0;
    let places = &self.places;
    let seen = &self.seen;
    for kd in self.kinds.iter_mut() {
      let mut n = 0usize;
      for &r in kd.live.iter() {
        let i = r as usize;
        let p = kd.person[i] as usize;
        if seen[p] == 0 { continue; }
        kd.starts[n] = (kd.first[i] * 4) as i32;
        kd.counts[n] = kd.count[i] as i32;
        kd.ids[n] = r;
        kd.mats[16 * i..16 * i + 16].copy_from_slice(&places[16 * p..16 * p + 16]);
        n += 1;
      }
      kd.draws = n as u32;
      all += n as u32;
    }
    all
  }
  pub fn draws(&self, k: u32) -> u32 { self.kinds[k as usize].draws }
  pub fn rows_hi(&self, k: u32) -> u32 { self.kinds[k as usize].rows_hi }
  pub fn starts_ptr(&self, k: u32) -> *const i32 { self.kinds[k as usize].starts.as_ptr() }
  pub fn counts_ptr(&self, k: u32) -> *const i32 { self.kinds[k as usize].counts.as_ptr() }
  pub fn ids_ptr(&self, k: u32) -> *const u32 { self.kinds[k as usize].ids.as_ptr() }
  pub fn mats_ptr(&self, k: u32) -> *const f32 { self.kinds[k as usize].mats.as_ptr() }
  /// the lengths of the draws' rows and the matrices (three's textures' data)
  pub fn ids_len(&self, k: u32) -> u32 { self.kinds[k as usize].ids.len() as u32 }
  pub fn mats_len(&self, k: u32) -> u32 { self.kinds[k as usize].mats.len() as u32 }

  /// a geometry's indices moved by `base` (its vertices' first in the batch), read at `scratch_ptr`
  pub fn rebase32(&mut self, src: &[u32], base: u32) -> u32 {
    self.scratch.clear();
    self.scratch.extend(src.iter().map(|&i| i + base));
    self.scratch.len() as u32
  }
  pub fn rebase16(&mut self, src: &[u16], base: u32) -> u32 {
    self.scratch.clear();
    self.scratch.extend(src.iter().map(|&i| i as u32 + base));
    self.scratch.len() as u32
  }
  pub fn scratch_ptr(&self) -> *const u32 { self.scratch.as_ptr() }

  /// a map's levels for a layer `size` px square: its pixels (`w` x `h`, RGBA, rows from the top as decoded)
  /// resampled to `size` (bilinear, as light for sRGB) unless already that, then halved to 1 px (each texel the mean
  /// of the four under it, as light for sRGB); every level one after the other, read at `levels_ptr`. Its length
  /// (`flip`: its rows from the bottom, as three sends a picture with flipY)
  pub fn mips(&mut self, src: &[u8], w: u32, h: u32, size: u32, srgb: bool, flip: bool) -> u32 {
    let (lin, enc) = tables();
    let s = size as usize;
    let mut total = 0usize;
    let mut k = s;
    loop { total += k * k * 4; if k == 1 { break; } k /= 2; }
    self.levels.clear();
    self.levels.resize(total, 0);
    let dec = |v: u8| -> f32 { if srgb { lin[v as usize] } else { v as f32 / 255.0 } };
    let encode = |x: f32| -> u8 {
      if srgb { enc_srgb(enc, x) } else { (x * 255.0 + 0.5).clamp(0.0, 255.0) as u8 }
    };
    // level 0: the picture as it is, or resampled (texel centres matched, edges wrapped: the maps repeat)
    let (w, h) = (w as usize, h as usize);
    let row = |y: usize| if flip { h - 1 - y } else { y };
    if w == s && h == s {
      for y in 0..s { let r = row(y); self.levels[y * s * 4..(y + 1) * s * 4].copy_from_slice(&src[r * s * 4..(r + 1) * s * 4]); }
    } else {
      for y in 0..s {
        let fy = (y as f32 + 0.5) * h as f32 / s as f32 - 0.5;
        let y0 = fy.floor();
        let ty = fy - y0;
        let ya = (y0 as i64).rem_euclid(h as i64) as usize;
        let yb = (y0 as i64 + 1).rem_euclid(h as i64) as usize;
        for x in 0..s {
          let fx = (x as f32 + 0.5) * w as f32 / s as f32 - 0.5;
          let x0 = fx.floor();
          let tx = fx - x0;
          let xa = (x0 as i64).rem_euclid(w as i64) as usize;
          let xb = (x0 as i64 + 1).rem_euclid(w as i64) as usize;
          for c in 0..4 {
            let at = |xx: usize, yy: usize| src[(row(yy) * w + xx) * 4 + c];
            let (a, b, cc, d) = (at(xa, ya), at(xb, ya), at(xa, yb), at(xb, yb));
            let v = if c == 3 {
              let f = |v: u8| v as f32 / 255.0;
              (f(a) * (1.0 - tx) + f(b) * tx) * (1.0 - ty) + (f(cc) * (1.0 - tx) + f(d) * tx) * ty
            } else {
              (dec(a) * (1.0 - tx) + dec(b) * tx) * (1.0 - ty) + (dec(cc) * (1.0 - tx) + dec(d) * tx) * ty
            };
            self.levels[(y * s + x) * 4 + c] = if c == 3 { (v * 255.0 + 0.5).clamp(0.0, 255.0) as u8 } else { encode(v) };
          }
        }
      }
    }
    // the levels below, each from the one above
    let (mut from, mut k) = (0usize, s);
    while k > 1 {
      let n = k / 2;
      let to = from + k * k * 4;
      for y in 0..n {
        for x in 0..n {
          for c in 0..4 {
            let at = |xx: usize, yy: usize| self.levels[from + (yy * k + xx) * 4 + c];
            let (a, b, cc, d) = (at(2 * x, 2 * y), at(2 * x + 1, 2 * y), at(2 * x, 2 * y + 1), at(2 * x + 1, 2 * y + 1));
            let v = if c == 3 {
              ((a as u32 + b as u32 + cc as u32 + d as u32 + 2) / 4) as u8
            } else if srgb {
              enc_srgb(enc, (dec(a) + dec(b) + dec(cc) + dec(d)) * 0.25)
            } else {
              ((a as u32 + b as u32 + cc as u32 + d as u32 + 2) / 4) as u8
            };
            self.levels[to + (y * n + x) * 4 + c] = v;
          }
        }
      }
      from = to;
      k = n;
    }
    total as u32
  }
  pub fn levels_ptr(&self) -> *const u8 { self.levels.as_ptr() }
}

/// sRGB to light for a byte, and light to sRGB in 4096 steps (the encode then searched to the nearest byte)
fn tables() -> (&'static [f32; 256], &'static [u8; 4097]) {
  static mut LIN: [f32; 256] = [0.0; 256];
  static mut ENC: [u8; 4097] = [0; 4097];
  static mut MADE: bool = false;
  // (one thread a module: the page's)
  unsafe {
    if !MADE {
      for i in 0..256 {
        let c = i as f32 / 255.0;
        LIN[i] = if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) };
      }
      for i in 0..4097 {
        let x = i as f32 / 4096.0;
        let s = if x <= 0.0031308 { x * 12.92 } else { 1.055 * x.powf(1.0 / 2.4) - 0.055 };
        ENC[i] = (s * 255.0 + 0.5).clamp(0.0, 255.0) as u8;
      }
      MADE = true;
    }
    (&*core::ptr::addr_of!(LIN), &*core::ptr::addr_of!(ENC))
  }
}
/// light to the nearest sRGB byte: the table's guess, then the byte whose light is nearest of it and its neighbours
#[inline]
fn enc_srgb(enc: &[u8; 4097], x: f32) -> u8 {
  let (lin, _) = tables();
  let g = enc[((x.clamp(0.0, 1.0) * 4096.0) + 0.5) as usize] as i32;
  let mut best = g;
  let mut bd = f32::MAX;
  for c in (g - 1).max(0)..=(g + 1).min(255) {
    let d = (lin[c as usize] - x).abs();
    if d < bd { bd = d; best = c; }
  }
  best as u8
}

/// the far stand-in's base layer's rest (farBody.ts FarStandIn): the variant's rest and Adam's offset from the
/// person's skin, which the scale leaves as it is: `rest[i] + offset[i] / scale`, in doubles and rounded once as
/// JavaScript's numbers are, so the same floats as the TypeScript's to the bit
#[wasm_bindgen]
pub fn layer_rest(rest: &[f32], offset: &[f32], scale: f64) -> Vec<f32> {
  let n = rest.len().min(offset.len());
  let (rest, offset) = (&rest[..n], &offset[..n]);
  rest.iter().zip(offset).map(|(&r, &o)| (r as f64 + o as f64 / scale) as f32).collect()
}

#[cfg(test)]
mod tests {
  use super::*;
  #[test]
  fn room() {
    let mut r = Room::new(100);
    let a = r.take(10).unwrap();
    let b = r.take(20).unwrap();
    let c = r.take(30).unwrap();
    assert_eq!((a, b, c), (0, 10, 30));
    r.give(b, 20);
    assert_eq!(r.take(15), Some(10));
    r.give(a, 10);
    r.give(10, 15);
    r.give(c, 30);
    assert_eq!(r.used(), 0);
    assert_eq!(r.free, vec![(0, 100)]);
  }
  #[test]
  fn rows() {
    let mut f = FarCrowd::new(4, 1);
    f.kind(0, 100, 100, 8);
    let p = f.add_person() as u32;
    let r0 = f.add_row(0, p, 0, 6) as u32;
    let r1 = f.add_row(0, p, 6, 3) as u32;
    f.seen[p as usize] = 1;
    f.places[16 * p as usize + 12] = 5.0;
    assert_eq!(f.frame(), 2);
    f.drop_row(0, r0);
    assert_eq!(f.frame(), 1);
    assert_eq!(f.kinds[0].ids[0], r1);
    assert_eq!(f.kinds[0].starts[0], 24);
    assert_eq!(f.kinds[0].mats[16 * r1 as usize + 12], 5.0);
  }
  #[test]
  fn mips_srgb() {
    let mut f = FarCrowd::new(1, 1);
    // a 2 x 2 of black and white: its mean as light is 0.5, sRGB 188
    let src = [0u8, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255];
    let n = f.mips(&src, 2, 2, 2, true, false) as usize;
    assert_eq!(n, 16 + 4);
    assert_eq!(f.levels[16], 188);
    let n = f.mips(&src, 2, 2, 2, false, true) as usize;
    assert_eq!(f.levels[16], 128);
    assert_eq!(n, 20);
  }
}
