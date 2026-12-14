//! The street playground's walkers (apps/sandbox/street-life.ts; Kobina, 14 Dec 2026: "also people walk through other
//! people"): where each goes a frame, so no two people ever stand in each other. The rules, their constants and the
//! lessons behind them are written once, in the TypeScript twin's header (apps/sandbox/crowdWalk.ts); this is the same
//! operations in the same order, proved against it bit for bit on recorded crowds (tools/human/walk_sim.mjs). So no
//! f64::sin, cos or atan2 here (wasm has none: they are library code, and not the browser's): fdlibm's kernels, written
//! out as in the twin; and every min, max and sign is a comparison.
//!
//! The page fills a frame's rows (the people's order, ROW numbers each: [WALKER, slot, travel, held] or [OTHER, x, z,
//! 0]) through a view at `rows_ptr`, calls `step` once, and reads OUT numbers a slot at `out_ptr`. Nothing allocates
//! after `new`.
use wasm_bindgen::prelude::*;

const INNER: f64 = 1.5;
const OUTER: f64 = 2.5;
const LOOK: f64 = 4.0;
const RETURN: f64 = 4.0;
const SIDE_BIAS: f64 = 0.3;
const KEEP: f64 = 2.0;
const TURN_RATE: f64 = 6.0;
const TURN_MAX: f64 = 4.0;
const LOOK_BACK: f64 = 0.6;
const BODY: f64 = 0.3;
const MIN: f64 = 2.0 * BODY;
const MIN2: f64 = MIN * MIN;
const COMFORT: f64 = 30.0;
const SPAWN_ROOM: f64 = 1.5;
const TAU_V: f64 = 0.8;
const S_MIN: f64 = 0.45;
const S_STOP: f64 = 0.25;
const F_HARD: f64 = 0.15;
const S_GO: f64 = 0.6;
const GO_AFTER: f64 = 0.4;
const DECEL: f64 = 2.0;
const ACCEL: f64 = 1.0;
const SIDE_SPEED: f64 = 0.8;
const SIDE_ACCEL: f64 = 4.0;
const LAT_FRAC: f64 = 0.9;
const YIELD_AFTER: f64 = 1.0;
const YIELD_MAX: f64 = 2.0;
const YIELD_ANY: f64 = 3.0;
const YIELD_CLEAR: f64 = 1.5;
const YIELD_ROOM: f64 = 0.3;
const DIR_COS: [f64; NDIR] = [1.0, 0.9902680687415704, 0.9902680687415704, 0.9612616959383189, 0.9612616959383189,
  0.9063077870366499, 0.9063077870366499, 0.8191520442889918, 0.8191520442889918, 0.6819983600624985,
  0.6819983600624985, 0.5000000000000001, 0.5000000000000001, 0.25881904510252074, 0.25881904510252074, 0.0, 0.0,
  -0.5, -0.5, -0.8660254037844387, -0.8660254037844387];
const DIR_SIN: [f64; NDIR] = [0.0, 0.13917310096006544, -0.13917310096006544, 0.27563735581699916, -0.27563735581699916,
  0.42261826174069944, -0.42261826174069944, 0.573576436351046, -0.573576436351046, 0.7313537016191705,
  -0.7313537016191705, 0.8660254037844386, -0.8660254037844386, 0.9659258262890683, -0.9659258262890683, 1.0, -1.0,
  0.8660254037844387, -0.8660254037844387, 0.5, -0.5];
const NDIR: usize = 21;
const NFWD: usize = 17;
const YIELD_DIR: usize = 9;
const WALKING: f64 = 0.0;
const STANDING: f64 = 1.0;
const YIELDING: f64 = 2.0;
const CLIP_KEEP: f64 = 0.0;
const CLIP_STAND: f64 = 1.0;
const CLIP_GO: f64 = 2.0;
const ROW: usize = 4;
const WALKER: f64 = 0.0;
const OTHER: f64 = 1.0;
const OUT: usize = 8;

// ---- fdlibm's sin, cos and atan (FreeBSD msun k_sin.c, k_cos.c, s_atan.c), as in crowdWalk.ts
const PI: f64 = 3.141592653589793;
const TAU: f64 = 6.283185307179586;
const PIO2_1: f64 = 1.57079632673412561417e+00;
const PIO2_1T: f64 = 6.07710050650619224932e-11;
const INV_PIO2: f64 = 6.36619772367581382433e-01;
const S1: f64 = -1.66666666666666324348e-01;
const S2: f64 = 8.33333333332248946124e-03;
const S3: f64 = -1.98412698298579493134e-04;
const S4: f64 = 2.75573137070700676789e-06;
const S5: f64 = -2.50507602534068634195e-08;
const S6: f64 = 1.58969099521155010221e-10;
const C1: f64 = 4.16666666666666019037e-02;
const C2: f64 = -1.38888888888741095749e-03;
const C3: f64 = 2.48015872894767294178e-05;
const C4: f64 = -2.75573143513906633035e-07;
const C5: f64 = 2.08757232129817482790e-09;
const C6: f64 = -1.13596475577881948265e-11;
const ATANHI: [f64; 4] = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATANLO: [f64; 4] = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT0: f64 = 3.33333333333329318027e-01;
const AT1: f64 = -1.99999999998764832476e-01;
const AT2: f64 = 1.42857142725034663711e-01;
const AT3: f64 = -1.11111104054623557880e-01;
const AT4: f64 = 9.09088713343650656196e-02;
const AT5: f64 = -7.69187620504482999495e-02;
const AT6: f64 = 6.66107313738753120669e-02;
const AT7: f64 = -5.83357013379057348645e-02;
const AT8: f64 = 4.97687799461593236017e-02;
const AT9: f64 = -3.65315727442169155270e-02;
const AT10: f64 = 1.62858201153657823623e-02;

#[inline]
fn k_sin(x: f64) -> f64 {
  let z = x * x;
  let v = z * x;
  let r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  x + v * (S1 + z * r)
}
#[inline]
fn k_cos(x: f64) -> f64 {
  let z = x * x;
  let r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  let hz = 0.5 * z;
  let w = 1.0 - hz;
  w + (((1.0 - w) - hz) + z * r)
}
/// sin and cos of x (|x| a few π at most: one Cody-Waite step)
#[inline]
fn sincos(x: f64) -> (f64, f64) {
  let n = (x * INV_PIO2 + 0.5).floor();
  let y = (x - n * PIO2_1) - n * PIO2_1T;
  let s = k_sin(y);
  let c = k_cos(y);
  match (n as i32) & 3 {
    0 => (s, c),
    1 => (c, -s),
    2 => (-s, -c),
    _ => (-c, s),
  }
}
fn atan(x0: f64) -> f64 {
  let neg = x0 < 0.0;
  let mut x = if neg { -x0 } else { x0 };
  let id: i32;
  if x < 0.4375 {
    if x < 3.725290298461914e-09 { return x0; }
    id = -1;
  } else if x < 1.1875 {
    if x < 0.6875 { id = 0; x = (2.0 * x - 1.0) / (2.0 + x); } else { id = 1; x = (x - 1.0) / (x + 1.0); }
  } else if x < 2.4375 { id = 2; x = (x - 1.5) / (1.0 + 1.5 * x); } else { id = 3; x = -1.0 / x; }
  let z = x * x;
  let w = z * z;
  let s1 = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))));
  let s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))));
  if id < 0 { return if neg { -(x - x * (s1 + s2)) } else { x - x * (s1 + s2) }; }
  let r = ATANHI[id as usize] - ((x * (s1 + s2) - ATANLO[id as usize]) - x);
  if neg { -r } else { r }
}
/// atan2(y, x), in (-π, π]
fn atan2(y: f64, x: f64) -> f64 {
  if x == 0.0 { return if y > 0.0 { PI / 2.0 } else if y < 0.0 { -PI / 2.0 } else { 0.0 }; }
  if y == 0.0 { return if x > 0.0 { 0.0 } else { PI }; }
  let t = atan((if y < 0.0 { -y } else { y }) / (if x < 0.0 { -x } else { x }));
  if x > 0.0 { if y > 0.0 { t } else { -t } } else if y > 0.0 { PI - t } else { t - PI }
}
/// an angle brought into [-π, π] (from within one turn of it)
#[inline]
fn wrap(x: f64) -> f64 { if x > PI { x - TAU } else if x < -PI { x + TAU } else { x } }

/// the time (s) until two bodies touch (MIN apart): the twin's `ttc`
#[inline]
fn ttc(x: f64, y: f64, b: f64, a: f64) -> f64 {
  let c = x * x + y * y - MIN2;
  if c <= 0.0 { return 0.0; }
  let disc = b * b - a * c;
  if disc <= 0.0 { return f64::INFINITY; }
  (-b - disc.sqrt()) / a
}

/// a row's place and rates (the twin's Q)
#[derive(Clone, Copy)]
struct Q {
  x: f64,
  z: f64,
  held: bool,
  om: f64,
  lat_v: f64,
  slot: i64,
}

#[wasm_bindgen]
pub struct CrowdWalk {
  cap: usize,
  r: Vec<f64>,
  a: Vec<f64>,
  dir: Vec<f64>,
  off: Vec<f64>,
  lat_v: Vec<f64>,
  heading: Vec<f64>,
  v: Vec<f64>,
  s: Vec<f64>,
  mode: Vec<f64>,
  go_t: Vec<f64>,
  wait_t: Vec<f64>,
  yield_t: Vec<f64>,
  y_side: Vec<f64>,
  x: Vec<f64>,
  z: Vec<f64>,
  om: Vec<f64>,
  cx: Vec<f64>,
  cy: Vec<f64>,
  live: Vec<u8>,
  inp: Vec<f64>,
  res: Vec<f64>,
  free: Vec<u32>,
  n_last: usize,
  nb: Vec<f64>,
  free1: [f64; NDIR],
}

#[wasm_bindgen]
impl CrowdWalk {
  /// room for `cap` walkers (and `cap` rows a frame)
  #[wasm_bindgen(constructor)]
  pub fn new(cap: u32) -> CrowdWalk {
    let cap = cap as usize;
    let f = || vec![0.0f64; cap];
    let mut free = Vec::with_capacity(cap);
    for i in (0..cap).rev() { free.push(i as u32); }
    CrowdWalk {
      cap,
      r: f(), a: f(), dir: f(), off: f(), lat_v: f(), heading: f(), v: f(), s: f(), mode: f(), go_t: f(), wait_t: f(),
      yield_t: f(), y_side: f(), x: f(), z: f(), om: f(), cx: f(), cy: f(),
      live: vec![0u8; cap],
      inp: vec![0.0; cap * ROW],
      res: vec![0.0; cap * OUT],
      free,
      n_last: 0,
      nb: Vec::with_capacity(cap * 5),
      free1: [0.0; NDIR],
    }
  }

  pub fn rows_ptr(&mut self) -> *mut f64 { self.inp.as_mut_ptr() }
  pub fn out_ptr(&self) -> *const f64 { self.res.as_ptr() }
  pub fn cap(&self) -> u32 { self.cap as u32 }

  /// a walker on a circle of radius `r` at angle `a0`, going `dir` round, at most `v` m/s; its slot, or -1
  pub fn add(&mut self, r: f64, a0: f64, dir: f64, v: f64) -> i32 {
    let i = match self.free.pop() { Some(i) => i as usize, None => return -1 };
    let mut a = wrap(a0);
    let mut best_a = a;
    let mut best_room = -1.0;
    let mut k = 0;
    while k < 256 && (k as f64) * 0.25 < TAU * r {
      let (sn, cs) = sincos(a);
      let room = self.room_at(cs * r, sn * r);
      if room > best_room { best_room = room; best_a = a; }
      if room >= SPAWN_ROOM * SPAWN_ROOM { break; }
      a = wrap(a + (0.25 / r) * dir);
      k += 1;
    }
    a = best_a;
    let (sn, cs) = sincos(a);
    self.r[i] = r; self.a[i] = a; self.dir[i] = dir; self.off[i] = 0.0; self.lat_v[i] = 0.0; self.v[i] = v; self.s[i] = 1.0;
    self.heading[i] = atan2(-sn * dir, cs * dir);
    self.mode[i] = WALKING; self.go_t[i] = 0.0; self.wait_t[i] = 0.0; self.yield_t[i] = 0.0; self.y_side[i] = 0.0;
    self.om[i] = 0.0; self.cx[i] = 1.0; self.cy[i] = 0.0;
    self.x[i] = cs * r; self.z[i] = sn * r;
    self.live[i] = 1;
    let o = i * OUT;
    self.res[o] = self.x[i]; self.res[o + 1] = self.z[i]; self.res[o + 2] = self.heading[i]; self.res[o + 3] = 1.0;
    self.res[o + 4] = CLIP_KEEP; self.res[o + 5] = WALKING; self.res[o + 6] = 0.0; self.res[o + 7] = 0.0;
    i as i32
  }

  /// a walker's pace at its clip's full speed (m/s), as its travel showed it
  pub fn set_v(&mut self, i: u32, v: f64) {
    let i = i as usize;
    if i < self.cap && self.live[i] != 0 { self.v[i] = v; }
  }

  pub fn remove(&mut self, i: u32) {
    let i = i as usize;
    if i >= self.cap || self.live[i] == 0 { return; }
    self.live[i] = 0;
    self.free.push(i as u32);
  }

  /// the frame's `n` rows stepped
  pub fn step(&mut self, n: u32, dt: f64, clear: f64, steer: bool) {
    let n = (n as usize).min(self.cap);
    self.n_last = n;
    for k in 0..n {
      let o = k * ROW;
      if self.inp[o] != WALKER { continue; }
      let i = self.inp[o + 1] as usize;
      if self.inp[o + 3] != 0.0 { self.hold(i); } else { let d = self.inp[o + 2]; self.walk(k, i, d, dt, clear, steer, n); }
    }
  }
}

impl CrowdWalk {
  fn room_at(&self, x: f64, z: f64) -> f64 {
    let mut m = f64::INFINITY;
    for j in 0..self.cap {
      if self.live[j] == 0 { continue; }
      let dx = self.x[j] - x;
      let dz = self.z[j] - z;
      let d2 = dx * dx + dz * dz;
      if d2 < m { m = d2; }
    }
    for k in 0..self.n_last {
      let o = k * ROW;
      if self.inp[o] != OTHER { continue; }
      let dx = self.inp[o + 1] - x;
      let dz = self.inp[o + 2] - z;
      let d2 = dx * dx + dz * dz;
      if d2 < m { m = d2; }
    }
    m
  }

  fn hold(&mut self, i: usize) {
    self.mode[i] = WALKING; self.s[i] = 1.0; self.lat_v[i] = 0.0; self.om[i] = 0.0; self.go_t[i] = 0.0; self.wait_t[i] = 0.0;
    let o = i * OUT;
    self.res[o + 3] = 1.0; self.res[o + 4] = CLIP_KEEP; self.res[o + 5] = WALKING;
  }

  #[inline]
  fn row(&self, k: usize) -> Q {
    let o = k * ROW;
    if self.inp[o] == WALKER {
      let j = self.inp[o + 1] as usize;
      let held = self.inp[o + 3] != 0.0;
      let moving = !held && self.mode[j] != STANDING;
      Q { x: self.x[j], z: self.z[j], held, om: if moving { self.om[j] } else { 0.0 }, lat_v: if moving { self.lat_v[j] } else { 0.0 }, slot: j as i64 }
    } else {
      Q { x: self.inp[o + 1], z: self.inp[o + 2], held: false, om: 0.0, lat_v: 0.0, slot: -1 }
    }
  }

  fn fits(&self, me: usize, n: usize, x: f64, z: f64, px: f64, pz: f64) -> bool {
    for k in 0..n {
      if k == me { continue; }
      let q = self.row(k);
      let dx = q.x - x;
      let dz = q.z - z;
      let d2 = dx * dx + dz * dz;
      if d2 >= MIN2 { continue; }
      let ex = q.x - px;
      let ez = q.z - pz;
      if d2 < ex * ex + ez * ez { return false; }
    }
    true
  }

  fn near_lat(&self, k: f64) -> f64 {
    let nb = &self.nb;
    let mut j = 0;
    while j < nb.len() {
      if nb[j + 4] == k { return nb[j + 1]; }
      j += 5;
    }
    0.0
  }

  #[allow(clippy::too_many_arguments)]
  fn walk(&mut self, me: usize, i: usize, d: f64, dt: f64, clear: f64, steer: bool, n: usize) {
    let r = self.r[i];
    let a = self.a[i];
    let dir = self.dir[i];
    let off = self.off[i];
    let v = self.v[i];
    let (sa, ca) = sincos(a);
    let rr = r + off;
    let px = ca * rr;
    let pz = sa * rr;
    let lo = INNER - r;
    let hi = OUTER;
    let mode0 = self.mode[i];
    let look_back = if mode0 == WALKING { LOOK_BACK } else { LOOK };
    self.nb.clear();
    for k in 0..n {
      if k == me { continue; }
      let q = self.row(k);
      let lat = (q.x * q.x + q.z * q.z).sqrt() - rr;
      if lat <= -LOOK || lat >= LOOK { continue; }
      let ahead = wrap(atan2(q.z, q.x) - a) * dir * rr;
      if ahead > -look_back && ahead < LOOK {
        self.nb.push(ahead); self.nb.push(lat); self.nb.push(q.om * rr * dir); self.nb.push(q.lat_v); self.nb.push(k as f64);
      }
    }
    let gl = (RETURN * RETURN + off * off).sqrt();
    let gx = RETURN / gl;
    let gy = -off / gl;
    let mut mode = self.mode[i];
    let cx = self.cx[i];
    let cy = self.cy[i];
    let ys = self.y_side[i];
    let mut best = 0usize;
    let mut best_cost = f64::INFINITY;
    let mut best_f = if mode == YIELDING { -1.0 } else { 0.0 };
    let mut f0 = 0.0;
    let mut blk0 = -1.0f64;
    let clear2 = clear * clear;
    let horizon = if v > 0.0 { LOOK / v } else { 0.0 };
    let nd = if !steer { 1 } else if mode == WALKING { NFWD } else { NDIR };
    for c in 0..nd {
      let ux = DIR_COS[c];
      let uy = DIR_SIN[c];
      let yield_way = c >= YIELD_DIR && uy * ys > 0.0;
      if mode == YIELDING && c > 0 && !yield_way { continue; }
      let mut f = LOOK;
      let mut blk = -1.0f64;
      let mut pen = 0.0;
      if uy > 0.0 { let l = (hi - off) / uy; if l < f { f = l; } } else if uy < 0.0 { let l = (off - lo) / -uy; if l < f { f = l; } }
      let mut k = 0;
      while k < self.nb.len() {
        let x = self.nb[k];
        let y = self.nb[k + 1];
        if (if ux < 0.0 { x >= 0.0 } else { x <= 0.0 }) && uy * y <= 0.0 { k += 5; continue; }
        let wx = self.nb[k + 2] - v * ux;
        let wy = self.nb[k + 3] - v * uy;
        let b = x * wx + y * wy;
        if b >= 0.0 { k += 5; continue; }
        let aw = wx * wx + wy * wy;
        let t = ttc(x, y, b, aw);
        if t < f64::INFINITY { let fq = v * t; if fq < f { f = fq; blk = self.nb[k + 4]; } }
        let mut tc = -b / aw;
        if tc > horizon { tc = horizon; }
        let ex = x + wx * tc;
        let ey = y + wy * tc;
        let dm2 = ex * ex + ey * ey;
        if dm2 < clear2 { let e = clear - dm2.sqrt(); pen += e * e; }
        k += 5;
      }
      self.free1[c] = f;
      if c == 0 { f0 = f; blk0 = blk; }
      if mode == YIELDING {
        if yield_way && f > best_f { best = c; best_f = f; }
        continue;
      }
      if c >= NFWD { continue; }
      let mut cost = LOOK * LOOK + f * f - 2.0 * LOOK * f * (ux * gx + uy * gy) + COMFORT * pen;
      if uy * dir < 0.0 { cost += SIDE_BIAS; }
      let ex = ux - cx;
      let ey = uy - cy;
      cost += KEEP * (ex * ex + ey * ey);
      if cost < best_cost { best_cost = cost; best = c; best_f = f; }
    }
    let ux = DIR_COS[best];
    let uy = DIR_SIN[best];
    let mut s_t = if v > 0.0 { best_f / (TAU_V * v) } else { 1.0 };
    if s_t > 1.0 { s_t = 1.0; }
    let mut s = self.s[i];
    let mut clip = CLIP_KEEP;
    if mode == WALKING {
      if (s_t < S_STOP && s <= S_MIN) || best_f < F_HARD { mode = STANDING; s = 0.0; clip = CLIP_STAND; self.go_t[i] = 0.0; self.wait_t[i] = 0.0; }
      else {
        let tgt = if s_t > S_MIN { s_t } else { S_MIN };
        if tgt < s { s -= DECEL * dt; if s < tgt { s = tgt; } } else { s += ACCEL * dt; if s > tgt { s = tgt; } }
      }
    } else if mode == STANDING {
      self.res[i * OUT + 6] += dt;
      if s_t >= S_GO {
        self.go_t[i] += dt;
        if self.go_t[i] >= GO_AFTER { mode = WALKING; s = S_MIN; clip = CLIP_GO; self.wait_t[i] = 0.0; }
      } else {
        self.go_t[i] = 0.0;
        self.wait_t[i] += dt;
        if self.wait_t[i] >= YIELD_AFTER && blk0 >= 0.0 {
          let q = self.row(blk0 as usize);
          if q.slot < 0 || q.held || q.slot < i as i64 || self.wait_t[i] >= YIELD_ANY {
            let mut fp = 0.0;
            let mut fn_ = 0.0;
            for c in YIELD_DIR..nd {
              let f = self.free1[c];
              if DIR_SIN[c] > 0.0 { if f > fp { fp = f; } } else if f > fn_ { fn_ = f; }
            }
            if fp >= YIELD_ROOM || fn_ >= YIELD_ROOM {
              let y = self.near_lat(blk0);
              let away = if y > 0.05 { -1.0 } else if y < -0.05 { 1.0 } else { dir };
              self.y_side[i] = if fp > fn_ + 0.05 { 1.0 } else if fn_ > fp + 0.05 { -1.0 } else { away };
              self.yield_t[i] = 0.0; mode = YIELDING; s = S_MIN; clip = CLIP_GO; self.wait_t[i] = 0.0;
            }
          }
        }
      }
    } else {
      self.yield_t[i] += dt;
      if self.yield_t[i] >= YIELD_MAX || f0 >= YIELD_CLEAR { mode = WALKING; }
      else if best_f < F_HARD { mode = STANDING; s = 0.0; clip = CLIP_STAND; self.go_t[i] = 0.0; self.wait_t[i] = 0.0; }
    }
    // (5. the move)
    let standing = mode == STANDING || clip == CLIP_STAND;
    let s_now = if standing { 0.0 } else { s };
    let mut side = LAT_FRAC * v * s_now;
    if side > SIDE_SPEED { side = SIDE_SPEED; }
    let mut lat_v = self.lat_v[i];
    if standing { lat_v = 0.0; } else {
      let dv = s_now * v * uy - lat_v;
      let lim = SIDE_ACCEL * dt;
      lat_v += if dv < -lim { -lim } else if dv > lim { lim } else { dv };
      if lat_v > side { lat_v = side; } else if lat_v < -side { lat_v = -side; }
    }
    let trav = if standing || !(d > 0.0 && d < 1.0) { 0.0 } else { d };
    let mut lat = lat_v * dt;
    if lat > trav { lat = trav; } else if lat < -trav { lat = -trav; }
    let mut fwd = (if trav * trav - lat * lat > 0.0 { trav * trav - lat * lat } else { 0.0 }).sqrt();
    if ux < 0.0 { fwd = -fwd; }
    let mut na = a;
    let mut noff = off;
    let mut back = 0.0;
    let mut refused = false;
    let fwd0 = fwd;
    let lat0 = lat;
    for c in 0..5 {
      let f = if c == 0 { fwd0 } else if c == 1 { fwd0 * 0.5 } else if c == 2 { 0.0 } else if c == 3 { fwd0 } else { 0.0 };
      let l = if c == 3 || c == 4 { 0.0 } else { lat0 };
      if c > 0 && c < 4 && f == 0.0 && l == 0.0 { continue; }
      let mut o2 = off + l;
      o2 = if o2 < lo { lo } else if o2 > hi { hi } else { o2 };
      let a2 = wrap(a + (f / (r + o2)) * dir);
      let (s2, c2) = sincos(a2);
      let x2 = c2 * (r + o2);
      let z2 = s2 * (r + o2);
      if c == 4 || self.fits(me, n, x2, z2, px, pz) {
        if fwd0 != 0.0 && f != fwd0 { back = 1.0; }
        if c >= 3 { lat_v = 0.0; refused = lat0 != 0.0; }
        fwd = f; lat = o2 - off; na = a2; noff = o2;
        self.x[i] = x2; self.z[i] = z2;
        break;
      }
    }
    if mode == YIELDING && refused { mode = STANDING; s = 0.0; clip = CLIP_STAND; lat_v = 0.0; self.go_t[i] = 0.0; self.wait_t[i] = 0.0; }
    self.a[i] = na; self.off[i] = noff; self.lat_v[i] = lat_v;
    self.om[i] = if dt > 0.0 { (fwd / (r + noff)) * dir / dt } else { 0.0 };
    self.s[i] = s; self.mode[i] = mode; self.cx[i] = ux; self.cy[i] = uy;
    if fwd > 1e-4 || fwd < -1e-4 || lat > 1e-4 || lat < -1e-4 {
      let h = atan2(-sa * dir * fwd + ca * lat, ca * dir * fwd + sa * lat);
      let e = wrap(h - self.heading[i]);
      let k = TURN_RATE * dt;
      let m = TURN_MAX * dt;
      let mut t = e * (if k < 1.0 { k } else { 1.0 });
      if t > m { t = m; } else if t < -m { t = -m; }
      self.heading[i] = wrap(self.heading[i] + t);
    }
    let o = i * OUT;
    self.res[o] = self.x[i]; self.res[o + 1] = self.z[i]; self.res[o + 2] = self.heading[i];
    self.res[o + 3] = if mode == STANDING { 0.0 } else { s };
    self.res[o + 4] = clip; self.res[o + 5] = mode; self.res[o + 7] += back;
  }
}
