//! Adam's ladder's pick on the page (src/human/ladder.ts Ladder.pick, its TypeScript bit for bit, `?ladder=ts` for the
//! A/B): each person's height on the screen from its place and the camera's, then the tallest first into the finest
//! level its height and the preset's caps allow, a holder of a seat its height asks for kept in it against the caps
//! until one CAP.keep times taller has been so for CAP.takeS (Kobina, 14 Dec 2026: a woman standing still, the camera
//! still, went from L0 to L1 and back as each walker passed nearer).
//!
//! One call a frame. The page writes each person's numbers into `io` (its place, stature, level, flags), calls `pick`,
//! reads each one's height on the screen back from `io` and the changes from `changes` (person, level and lower part),
//! which it hands to each Human (setLevel) in the order listed: the pick's own. The people's state between frames
//! (when its level last changed, how long it has pressed, whether it holds a seat) lives here, by the person's index.
//! Nothing allocates in `pick`: `reserve` sizes every buffer for the people the page has.
use wasm_bindgen::prelude::*;

/// the levels (ladder.ts LADDER): five drawn, the last not
const LEVELS: usize = 6;
const HIDDEN: usize = LEVELS - 1;
/// a step to a finer level takes this much more height than its line, a step to a coarser this much less (ladder.ts)
const UP: f64 = 1.12;
const DOWN: f64 = 0.9;
/// after a change a person keeps its level this long (s), but for a step coarser past the line's room (ladder.ts)
const HOLD_S: f64 = 0.4;
/// the holder's room in the pick before 14 Dec 2026 (CAP.takeS 0: ladder.ts KEEP)
const KEEP: f64 = UP;
/// a person's numbers in `io`: x, y, z (its matrix's place), stature (m), level (-1: not the ladder's), flags (in view
/// 1, by its shadow alone 2, in its level's lower part 4); then its height on the screen, written by `pick`
pub const IO: usize = 7;
const IN_VIEW: u32 = 1;
const BY_SHADOW: u32 = 2;
const LOW: u32 = 4;

#[wasm_bindgen]
pub struct LadderPick {
  /// each level's line (px) and its lower part's (0: none), and its body (-1: not drawn)
  lines: [f64; LEVELS],
  lows: [f64; LEVELS],
  bodies: [i32; LEVELS],
  /// the ladder's clock (s)
  t: f64,
  io: Vec<f64>,
  /// when its level last changed; how long it has been kept from a finer level by a holder it is `keep` times taller
  /// than; placed by the last pick (its level a seat it holds); holding a seat its height asks for, this pick
  since: Vec<f64>,
  press: Vec<f64>,
  seated: Vec<u8>,
  own: Vec<u8>,
  shade: Vec<u8>,
  key: Vec<f64>,
  order: Vec<u32>,
  /// the pick's changes: person, then level * 2 + in its lower part
  changes: Vec<i32>,
  counts: [i32; LEVELS],
  held: [i32; LEVELS],
  held_px: [f64; LEVELS],
}

#[wasm_bindgen]
impl LadderPick {
  /// the ladder's levels: each one's line (px), its lower part's line (0: none) and its body (-1: not drawn)
  #[wasm_bindgen(constructor)]
  pub fn new(lines: &[f64], lows: &[f64], bodies: &[i32]) -> LadderPick {
    let mut p = LadderPick {
      lines: [0.0; LEVELS],
      lows: [0.0; LEVELS],
      bodies: [-1; LEVELS],
      t: 0.0,
      io: Vec::new(),
      since: Vec::new(),
      press: Vec::new(),
      seated: Vec::new(),
      own: Vec::new(),
      shade: Vec::new(),
      key: Vec::new(),
      order: Vec::new(),
      changes: Vec::new(),
      counts: [0; LEVELS],
      held: [0; LEVELS],
      held_px: [0.0; LEVELS],
    };
    for l in 0..LEVELS {
      p.lines[l] = lines.get(l).copied().unwrap_or(0.0);
      p.lows[l] = lows.get(l).copied().unwrap_or(0.0);
      p.bodies[l] = bodies.get(l).copied().unwrap_or(-1);
    }
    p
  }

  /// room for `n` people (the state of those it had kept; a new one's zero), as ladder.ts grows its arrays: to twice
  /// the people, at least 16, when it has fewer than `n`
  pub fn reserve(&mut self, n: usize) {
    if self.since.len() >= n && self.io.len() >= n * IO {
      return;
    }
    let m = (2 * n).max(16).max(self.since.len());
    self.since.resize(m, 0.0);
    self.press.resize(m, 0.0);
    self.seated.resize(m, 0);
    self.own.resize(m, 0);
    self.shade.resize(m, 0);
    self.key.resize(m, 0.0);
    self.io.resize(m * IO, 0.0);
    self.order.reserve(m.saturating_sub(self.order.len()));
    self.changes.reserve((2 * m).saturating_sub(self.changes.len()));
  }

  /// the people it has room for (`io` holds as many blocks; `changes` twice as many numbers)
  pub fn capacity(&self) -> usize { self.since.len() }

  /// the ladder's clock, and a person's state, taken from the TypeScript's pick (the first frame this one picks)
  pub fn set_clock(&mut self, t: f64) { self.t = t; }
  pub fn set_person(&mut self, i: usize, since: f64, press: f64, seated: u8) {
    if i < self.since.len() {
      self.since[i] = since;
      self.press[i] = press;
      self.seated[i] = seated;
    }
  }

  pub fn io_ptr(&self) -> *const f64 { self.io.as_ptr() }
  pub fn changes_ptr(&self) -> *const i32 { self.changes.as_ptr() }
  pub fn counts_ptr(&self) -> *const i32 { self.counts.as_ptr() }
  /// the state, for the proof against the TypeScript (ladderproof.mjs)
  pub fn since_ptr(&self) -> *const f64 { self.since.as_ptr() }
  pub fn press_ptr(&self) -> *const f64 { self.press.as_ptr() }
  pub fn seated_ptr(&self) -> *const u8 { self.seated.as_ptr() }
  pub fn clock(&self) -> f64 { self.t }

  /// the frame's pick over the first `n` people in `io`: `k` the screen's pixels a metre a metre off (its height over
  /// twice the tangent of half the field of view), the camera at (cx, cy, cz), `dt` s on; `scale` LINES.scale,
  /// `shadow_last` LADDER_RANK.shadowLast, `keep`, `take_s` and `below` CAP's (take_s 0: the pick before 14 Dec 2026),
  /// `switches` the body's switches a frame, `c0` … `c4` the caps (Infinity: none). The number of changes
  #[allow(clippy::too_many_arguments)]
  pub fn pick(&mut self, n: usize, k: f64, cx: f64, cy: f64, cz: f64, dt: f64, scale: f64, shadow_last: bool, keep: f64, take_s: f64, below: f64,
    switches: u32, c0: f64, c1: f64, c2: f64, c3: f64, c4: f64) -> u32 {
    self.reserve(n);
    let caps = [c0, c1, c2, c3, c4, f64::INFINITY];
    self.t += dt;
    let sticky = take_s > 0.0;
    self.order.clear();
    self.changes.clear();
    self.held = [0; LEVELS];
    self.held_px = [f64::INFINITY; LEVELS];
    for i in 0..n {
      let o = i * IO;
      let st = self.io[o + 3];
      let x = self.io[o] - cx;
      let y = self.io[o + 1] + 0.5 * st - cy;
      let z = self.io[o + 2] - cz;
      let s = (x * x + y * y + z * z).sqrt();
      // (Math.max(0.05, s): NaN stays NaN)
      let d = if s.is_nan() || s > 0.05 { s } else { 0.05 };
      let px = (st * k) / d;
      self.io[o + 6] = px;
      let now = self.io[o + 4] as i32;
      let flags = self.io[o + 5] as u32;
      let shade = (flags & BY_SHADOW != 0) as u8;
      let in_view = flags & IN_VIEW != 0;
      self.shade[i] = shade;
      self.own[i] = 0;
      if sticky {
        if self.seated[i] != 0 && in_view && !(shadow_last && shade != 0) && now >= 0 && (now as usize) < HIDDEN
          && self.level_for(px, now, scale) as i32 <= now {
          self.own[i] = 1;
          self.held[now as usize] += 1;
          if px < self.held_px[now as usize] {
            self.held_px[now as usize] = px;
          }
        }
        self.key[i] = px;
      } else {
        self.key[i] = px * if now < HIDDEN as i32 && now <= self.level_for(px, now, scale) as i32 { KEEP } else { 1.0 };
      }
      self.seated[i] = 0;
      if in_view && now >= 0 {
        self.order.push(i as u32);
      }
    }
    // (the tallest on the screen first, those seen by their shadow alone after the rest: a stable sort, as V8's)
    {
      let (shade, key) = (&self.shade, &self.key);
      self.order.sort_by(|&a, &b| {
        let (a, b) = (a as usize, b as usize);
        let s = if shadow_last { shade[a] as i32 - shade[b] as i32 } else { 0 };
        if s != 0 {
          return s.cmp(&0);
        }
        let d = key[b] - key[a];
        if d > 0.0 {
          core::cmp::Ordering::Greater
        } else if d < 0.0 {
          core::cmp::Ordering::Less
        } else {
          core::cmp::Ordering::Equal
        }
      });
    }
    self.counts = [0; LEVELS];
    let mut switched = 0u32;
    for j in 0..self.order.len() {
      let i = self.order[j] as usize;
      let o = i * IO;
      let px = self.io[o + 6];
      let now = self.io[o + 4] as i32;
      let nowu = now as usize;
      let low_now = (self.io[o + 5] as u32) & LOW != 0;
      let mut want = self.level_for(px, now, scale);
      if (want as i32) < now && self.t - self.since[i] < HOLD_S {
        want = nowu;
      }
      let own = self.own[i] != 0;
      if own {
        self.held[nowu] -= 1;
      }
      // (the finest level from the one it asks for with a seat for it: its own, or one no holder still to come needs;
      // or, past take_s of being `keep` times taller than the least of those holders, one of theirs; or, a level past
      // the one it asks for, the least holder's at once if it is `below` times taller: no one tall sits two levels
      // under its height for a holder's sake)
      let may = self.press[i] + dt >= take_s;
      let mut l = want;
      let mut press_at = usize::MAX;
      while l < HIDDEN {
        let free = caps[l] - self.counts[l] as f64;
        if free > 0.0 {
          if free > self.held[l] as f64 || (own && l == nowu) {
            break;
          }
          if px > keep * self.held_px[l] {
            if press_at == usize::MAX {
              press_at = l;
            }
            if may {
              break;
            }
          }
          if l > want && px > below * self.held_px[l] {
            break;
          }
        }
        l += 1;
      }
      // (a switch of the body's level past this frame's: kept at its level, unless it has no seat there)
      if l != nowu && self.bodies[l] >= 0 && self.bodies[nowu] >= 0 && self.bodies[l] != self.bodies[nowu] {
        let free = caps[nowu] - self.counts[nowu] as f64;
        if switched >= switches && free > 0.0 && (free > self.held[nowu] as f64 || own) {
          l = nowu;
        } else {
          switched += 1;
        }
      }
      self.press[i] = if press_at != usize::MAX && l != press_at { self.press[i] + dt } else { 0.0 };
      self.counts[l] += 1;
      self.seated[i] = 1;
      // (within the level, its lower part by the height: from below for one in it or coming from a coarser level, the
      // same hold after a change; one taken a level down by the caps is in its lower part)
      let mut low = if l > want { self.lows[l] > 0.0 } else { self.low_for(px, l, (l as i32) < now || (l == nowu && low_now), scale) };
      if l == nowu && low_now && !low && self.t - self.since[i] < HOLD_S {
        low = true;
      }
      if l != nowu || low != low_now {
        self.since[i] = self.t;
        self.changes.push(i as i32);
        self.changes.push(((l as i32) << 1) | low as i32);
      }
    }
    (self.changes.len() / 2) as u32
  }
}

impl LadderPick {
  /// the level its height asks for alone, from the level it is at (ladder.ts levelForPx)
  #[inline]
  fn level_for(&self, px: f64, now: i32, scale: f64) -> usize {
    for l in 0..HIDDEN {
      let line = (self.lines[l] / scale) * if (l as i32) < now { UP } else { DOWN };
      if px >= line {
        return l;
      }
    }
    HIDDEN
  }
  /// whether one `px` tall is in level `level`'s lower part, from where it is (ladder.ts lowFor)
  #[inline]
  fn low_for(&self, px: f64, level: usize, low: bool, scale: f64) -> bool {
    let under = self.lows[level];
    under > 0.0 && px < (under / scale) * if low { UP } else { DOWN }
  }
}
