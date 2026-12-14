// The street playground's walkers (street-life.ts): where each goes a frame, so no two people ever stand in each other.
// The page runs it in Rust (wasm/accra-crowd/src/walk.rs, CrowdWalk); this is its TypeScript twin, the same
// operations in the same order, kept for ?walk=ts and as the reference the Rust is proved against bit for bit
// (tools/human/walk_sim.mjs). So no Math.sin, cos, atan2 or hypot here: the trig is fdlibm's kernels written out
// below, the same in both, and every min, max and sign is a comparison (Math.min and f64::min part on -0 and NaN).
//
// A walker goes round the plaza on its circle (r, its angle a, dir which way round), stepped `off` aside from it
// (+ outward), at the clip's own travel `d` a frame (the feet stay planted). Each frame, in the people's order, each
// walker (Moussaïd, Helbing and Theraulaz 2011, "How simple rules determine pedestrian behavior and crowd disasters"):
// 1. looks along DIRS, seventeen ways from straight on round its circle to 90° aside, and for each finds how far it
//    could walk at its full pace before it touched anyone (each going on at its own rate), or met its limits (INNER
//    from the plaza's middle, OUTER off its circle), at most LOOK, and how close it would pass each one;
// 2. takes the way that leaves it nearest where it is going (on round its circle, back onto it over RETURN), H² + f² -
//    2Hf cos(the way's angle to its goal), with COMFORT more for each one it would pass closer than `clear`, a little
//    more on the way's far side (SIDE_BIAS: when level, two meeting take opposite sides) and on any way far from the
//    one it takes now (KEEP: it does not swap sides);
// 3. walks that way at the pace the free way allows, f / TAU_V of its full pace (the clip's speed, so its stride slows
//    and the feet stay planted; never under S_MIN), its pace changed by DECEL and ACCEL a second; with less than S_STOP
//    at its slowest, or less than F_HARD of free way at any pace, it stops and stands (the TS plays an idle), and goes
//    again once the way has allowed S_GO for GO_AFTER s;
// 4. if it has stood YIELD_AFTER s blocked by one that comes before it (a stander, one held, or a walker made before it:
//    the fixed rule, so two never wait on each other for ever; anyone, after YIELD_ANY), it gives way: it walks aside,
//    slowly, to the side with more room (away from that one when even; its way's own side when level), the way on that
//    side with the most room (backing away, turned round, if the room is behind it), for YIELD_MAX s or until its way on
//    is clear; with no room either side it waits on, and if its side shuts it stands again;
// 5. moves: aside at its rate (changed by SIDE_ACCEL a second at most, at most LAT_FRAC of its pace: never sliding
//    sideways on the spot), on round its circle by what is left of the clip's travel, so its feet go as far as the
//    clip does; but never into anyone: no one may end the frame closer than MIN (two bodies of BODY) to it, nor
//    closer than they were if they already were (one made on top of another walks out). If the move would, it tries
//    half the way on, then only aside, then only on, then stays.
//
// 8 Dec 2026 (the zig-zag): it chose a side afresh each frame, and with two in its way, or one straight ahead, it chose
// the other side every other frame and zig-zagged 60° a frame, the shake Kobina saw. And it measured "ahead" and
// "beside" along a straight line from where it was: on a circle of 10 m one 4 m ahead on the same circle read as 0.8 m
// inward, so two meeting each stepped outward, into each other (fc/sim.mjs: 80 close passes a thousand pair-frames,
// now 11). So: a way far from the one it takes costs KEEP more (it holds its side), its rate aside changes by SIDE_ACCEL
// at most, a give-way's side is chosen once, and everything is measured round the circle (along it at its radius, and
// out from it), never in a straight line.
// 14 Dec 2026 (Kobina: "also people walk through other people"): with every lane blocked it took the nearest edge and
// walked on at full pace, never slowing, stopping or waiting, and it looked only ahead round its own circle, so in a
// crowd of 40 to 60 they passed through each other (offline, 10 minutes: 0.5 to 1.9 pair-frames a thousand under
// 0.6 m, the closest 0 to 2 cm). Lanes with slowing and stopping added first stopped walkers 5 to 9 times a minute at
// the pairs, a lane past them on their far side (tools/human/walk_sim.mjs); hence the ways of 1. and 2. Its free way
// is to touching, and `clear` only a cost: a free way to `clear` stopped them just outside it, and one shrunk as they
// came closer let them creep into the gap of a pair, unable to walk out.

import initCrowd, { CrowdWalk } from '../../src/wasm/crowd/accra_crowd.js';

export const INNER = 1.5, OUTER = 2.5, LOOK = 4, RETURN = 4, SIDE_BIAS = 0.3, KEEP = 2;
/** how fast it turns to face the way it moves (a share a second) and at most (radians a second: round in 0.8 s) */
export const TURN_RATE = 6, TURN_MAX = 4;
/** (looks this far behind it, along its circle, for one beside it it might step into) */
export const LOOK_BACK = 0.6;
/** a body's radius on the ground (m), and the least two may be apart */
export const BODY = 0.3, MIN = 2 * BODY, MIN2 = MIN * MIN;
/** what a way costs a metre² that it passes anyone closer than `clear` (the playground's Clear slider) */
export const COMFORT = 30;
/** how far from everyone a new walker is put (m) */
export const SPAWN_ROOM = 1.5;
/** its pace by the free way (s), its slowest walk (the clip's speed), the pace under which it stands, the free way (m)
 *  under which it stands at any pace, the pace the way must allow before it goes again and for how long (s), how fast
 *  its pace drops and rises (a second), how fast it may step aside (m/s, m/s²) and at what share of its pace */
export const TAU_V = 0.8, S_MIN = 0.45, S_STOP = 0.25, F_HARD = 0.15, S_GO = 0.6, GO_AFTER = 0.4, DECEL = 2, ACCEL = 1;
export const SIDE_SPEED = 0.8, SIDE_ACCEL = 4, LAT_FRAC = 0.9;
/** how long it stands blocked before it gives way (s), the longest it walks aside (s), how long it stands blocked by
 *  one that comes after it before it gives way to that one too (s), the free way on that ends a give-way (m), and the
 *  room aside it needs to give way at all (m) */
export const YIELD_AFTER = 1, YIELD_MAX = 2, YIELD_ANY = 3, YIELD_CLEAR = 1.5, YIELD_ROOM = 0.3;
/** the ways it looks (1.): cos and sin of 0°, ±8°, ±16°, ±25°, ±35°, ±47°, ±60°, ±75°, ±90° (+ outward), the ways
 *  it walks (NFWD), then ±120°, ±150°, back the way it came; those from 47° on are a give-way's (4.) */
export const DIR_COS = [1, 0.9902680687415704, 0.9902680687415704, 0.9612616959383189, 0.9612616959383189,
  0.9063077870366499, 0.9063077870366499, 0.8191520442889918, 0.8191520442889918, 0.6819983600624985,
  0.6819983600624985, 0.5000000000000001, 0.5000000000000001, 0.25881904510252074, 0.25881904510252074, 0, 0,
  -0.5, -0.5, -0.8660254037844387, -0.8660254037844387];
export const DIR_SIN = [0, 0.13917310096006544, -0.13917310096006544, 0.27563735581699916, -0.27563735581699916,
  0.42261826174069944, -0.42261826174069944, 0.573576436351046, -0.573576436351046, 0.7313537016191705,
  -0.7313537016191705, 0.8660254037844386, -0.8660254037844386, 0.9659258262890683, -0.9659258262890683, 1, -1,
  0.8660254037844387, -0.8660254037844387, 0.5, -0.5];
export const NDIR = 21, NFWD = 17, YIELD_DIR = 9;
/** a walker's modes */
export const WALKING = 0, STANDING = 1, YIELDING = 2;
/** what the page is asked to play: nothing new, an idle (it stands), its walk at `speed` (it goes) */
export const CLIP_KEEP = 0, CLIP_STAND = 1, CLIP_GO = 2;
/** a frame's input row: [WALKER, slot, travel, held] or [OTHER, x, z, 0] */
export const ROW = 4, WALKER = 0, OTHER = 1;
/** an output row a slot: x, z, heading, speed (the clip's), clip (CLIP_*), mode, seconds stood, frames its travel was
 *  cut short (5.: its feet slid) */
export const OUT = 8;


// ---- fdlibm's sin, cos and atan (FreeBSD msun k_sin.c, k_cos.c, s_atan.c), the same in walk.rs
const PI = 3.141592653589793, TAU = 6.283185307179586;
const PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11, INV_PIO2 = 6.36619772367581382433e-01;
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
const ATANHI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATANLO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT0 = 3.33333333333329318027e-01, AT1 = -1.99999999998764832476e-01, AT2 = 1.42857142725034663711e-01,
  AT3 = -1.11111104054623557880e-01, AT4 = 9.09088713343650656196e-02, AT5 = -7.69187620504482999495e-02,
  AT6 = 6.66107313738753120669e-02, AT7 = -5.83357013379057348645e-02, AT8 = 4.97687799461593236017e-02,
  AT9 = -3.65315727442169155270e-02, AT10 = 1.62858201153657823623e-02;

function kSin(x: number): number {
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x + v * (S1 + z * r);
}
function kCos(x: number): number {
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6))))), hz = 0.5 * z, w = 1.0 - hz;
  return w + (((1.0 - w) - hz) + z * r);
}
/** sin and cos of x (|x| a few π at most: one Cody-Waite step), into SC */
const SC = { s: 0, c: 0 };
export function sincos(x: number): void {
  const n = Math.floor(x * INV_PIO2 + 0.5), y = (x - n * PIO2_1) - n * PIO2_1T, s = kSin(y), c = kCos(y), q = n & 3;
  if (q === 0) { SC.s = s; SC.c = c; } else if (q === 1) { SC.s = c; SC.c = -s; } else if (q === 2) { SC.s = -s; SC.c = -c; } else { SC.s = -c; SC.c = s; }
}
function atan(x0: number): number {
  const neg = x0 < 0;
  let x = neg ? -x0 : x0, id: number;
  if (x < 0.4375) { if (x < 3.725290298461914e-09) return x0; id = -1; }
  else if (x < 1.1875) {
    if (x < 0.6875) { id = 0; x = (2.0 * x - 1.0) / (2.0 + x); } else { id = 1; x = (x - 1.0) / (x + 1.0); }
  } else if (x < 2.4375) { id = 2; x = (x - 1.5) / (1.0 + 1.5 * x); } else { id = 3; x = -1.0 / x; }
  const z = x * x, w = z * z;
  const s1 = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))));
  const s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))));
  if (id < 0) return neg ? -(x - x * (s1 + s2)) : x - x * (s1 + s2);
  const r = ATANHI[id] - ((x * (s1 + s2) - ATANLO[id]) - x);
  return neg ? -r : r;
}
/** atan2(y, x), in (-π, π] */
export function atan2(y: number, x: number): number {
  if (x === 0) return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
  if (y === 0) return x > 0 ? 0 : PI;
  const t = atan((y < 0 ? -y : y) / (x < 0 ? -x : x));
  return x > 0 ? (y > 0 ? t : -t) : (y > 0 ? PI - t : t - PI);
}
/** an angle brought into [-π, π] (from within one turn of it) */
export function wrap(x: number): number { return x > PI ? x - TAU : x < -PI ? x + TAU : x; }

/** the time (s) until two bodies touch (MIN apart), from `x`, `y` (the other's place, along and aside), their relative
 *  rates `wx`, `wy` (m/s, closing: `b` = their dot product, below 0) and `a` = wx² + wy²; Infinity if they miss, 0 if
 *  they already touch */
function ttc(x: number, y: number, b: number, a: number): number {
  const c = x * x + y * y - MIN2;
  if (c <= 0) return 0;
  const disc = b * b - a * c;
  if (disc <= 0) return Infinity;
  return (-b - Math.sqrt(disc)) / a;
}

/** the walkers' kernel (CrowdWalk's API): slots made and dropped, then a frame's rows filled and stepped */
export interface WalkKernel {
  /** a walker on a circle of radius `r` at angle `a`, going `dir` round (+1 or -1), at most `v` m/s (its clip's
   *  travel at the clip's full speed), moved on round its circle from `a` until SPAWN_ROOM clear of everyone the last frame
   *  had; its slot, or -1 if none is free */
  add(r: number, a: number, dir: number, v: number): number;
  remove(slot: number): void;
  /** a walker's pace at its clip's full speed (m/s), as its travel showed it */
  setV(slot: number, v: number): void;
  /** the frame's rows (ROW numbers each, the people's order), filled by the page */
  rows(): Float64Array;
  /** the frame's `n` rows stepped */
  step(n: number, dt: number, clear: number, steer: boolean): void;
  /** OUT numbers a slot */
  out(): Float64Array;
}

/** the TypeScript twin of wasm/accra-crowd/src/walk.rs's CrowdWalk */
export class CrowdWalkTs implements WalkKernel {
  private readonly cap: number;
  private readonly r: Float64Array; private readonly a: Float64Array; private readonly dir: Float64Array;
  private readonly off: Float64Array; private readonly latV: Float64Array; private readonly heading: Float64Array;
  private readonly v: Float64Array; private readonly s: Float64Array; private readonly mode: Float64Array;
  private readonly goT: Float64Array; private readonly waitT: Float64Array; private readonly yieldT: Float64Array;
  private readonly ySide: Float64Array; private readonly x: Float64Array;
  private readonly z: Float64Array; private readonly om: Float64Array; private readonly cx: Float64Array;
  private readonly cy: Float64Array; private readonly live: Uint8Array;
  private readonly inp: Float64Array; private readonly res: Float64Array;
  private readonly free: number[] = [];
  private nLast = 0;
  /** walk's scratch: those near (along, aside, their rates along and aside, their row), each way's free length */
  private readonly nb: number[] = [];
  private readonly free1 = new Float64Array(NDIR);

  constructor(cap: number) {
    this.cap = cap;
    const f = () => new Float64Array(cap);
    this.r = f(); this.a = f(); this.dir = f(); this.off = f(); this.latV = f(); this.heading = f(); this.v = f(); this.s = f();
    this.mode = f(); this.goT = f(); this.waitT = f(); this.yieldT = f(); this.ySide = f(); this.x = f();
    this.z = f(); this.om = f(); this.cx = f(); this.cy = f();
    this.live = new Uint8Array(cap);
    this.inp = new Float64Array(cap * ROW);
    this.res = new Float64Array(cap * OUT);
    for (let i = cap - 1; i >= 0; i--) this.free.push(i);
  }

  rows(): Float64Array { return this.inp; }
  out(): Float64Array { return this.res; }

  add(r: number, a0: number, dir: number, v: number): number {
    const i = this.free.length ? this.free.pop()! : -1;
    if (i < 0) return -1;
    // (moved on round its circle, a quarter metre at a time, until SPAWN_ROOM clear of everyone; else, once round, the
    // spot with the most room)
    let a = wrap(a0), bestA = a, bestRoom = -1;
    for (let k = 0; k < 256 && k * 0.25 < TAU * r; k++) {
      sincos(a);
      const room = this.roomAt(SC.c * r, SC.s * r);
      if (room > bestRoom) { bestRoom = room; bestA = a; }
      if (room >= SPAWN_ROOM * SPAWN_ROOM) break;
      a = wrap(a + (0.25 / r) * dir);
    }
    a = bestA;
    sincos(a);
    this.r[i] = r; this.a[i] = a; this.dir[i] = dir; this.off[i] = 0; this.latV[i] = 0; this.v[i] = v; this.s[i] = 1;
    this.heading[i] = atan2(-SC.s * dir, SC.c * dir);
    this.mode[i] = WALKING; this.goT[i] = 0; this.waitT[i] = 0; this.yieldT[i] = 0; this.ySide[i] = 0;
    this.om[i] = 0; this.cx[i] = 1; this.cy[i] = 0;
    this.x[i] = SC.c * r; this.z[i] = SC.s * r;
    this.live[i] = 1;
    const o = i * OUT;
    this.res[o] = this.x[i]; this.res[o + 1] = this.z[i]; this.res[o + 2] = this.heading[i]; this.res[o + 3] = 1;
    this.res[o + 4] = CLIP_KEEP; this.res[o + 5] = WALKING; this.res[o + 6] = 0; this.res[o + 7] = 0;
    return i;
  }

  /** the room (m², squared) at (x, z): to the nearest walker, or other the last frame had */
  private roomAt(x: number, z: number): number {
    let m = Infinity;
    for (let j = 0; j < this.cap; j++) {
      if (!this.live[j]) continue;
      const dx = this.x[j] - x, dz = this.z[j] - z, d2 = dx * dx + dz * dz;
      if (d2 < m) m = d2;
    }
    for (let k = 0; k < this.nLast; k++) {
      const o = k * ROW;
      if (this.inp[o] !== OTHER) continue;
      const dx = this.inp[o + 1] - x, dz = this.inp[o + 2] - z, d2 = dx * dx + dz * dz;
      if (d2 < m) m = d2;
    }
    return m;
  }

  setV(i: number, v: number): void { if (this.live[i]) this.v[i] = v; }

  remove(i: number): void {
    if (!this.live[i]) return;
    this.live[i] = 0;
    this.free.push(i);
  }

  step(n: number, dt: number, clear: number, steer: boolean): void {
    this.nLast = n;
    for (let k = 0; k < n; k++) {
      const o = k * ROW;
      if (this.inp[o] !== WALKER) continue;
      const i = this.inp[o + 1];
      if (this.inp[o + 3] !== 0) this.hold(i);
      else this.walk(k, i, this.inp[o + 2], dt, clear, steer, n);
    }
  }

  /** a walker held to the panel's clip: where it is, its walk at its full pace when let go */
  private hold(i: number): void {
    this.mode[i] = WALKING; this.s[i] = 1; this.latV[i] = 0; this.om[i] = 0; this.goT[i] = 0; this.waitT[i] = 0;
    const o = i * OUT;
    this.res[o + 3] = 1; this.res[o + 4] = CLIP_KEEP; this.res[o + 5] = WALKING;
  }

  /** row `k`'s place and rates: into Q */
  private readonly Q = { x: 0, z: 0, moving: false, held: false, om: 0, latV: 0, slot: -1 };
  private row(k: number): void {
    const o = k * ROW, Q = this.Q;
    if (this.inp[o] === WALKER) {
      const j = this.inp[o + 1];
      Q.x = this.x[j]; Q.z = this.z[j]; Q.slot = j;
      Q.held = this.inp[o + 3] !== 0;
      Q.moving = !Q.held && this.mode[j] !== STANDING;
      Q.om = Q.moving ? this.om[j] : 0; Q.latV = Q.moving ? this.latV[j] : 0;
    } else {
      Q.x = this.inp[o + 1]; Q.z = this.inp[o + 2]; Q.slot = -1; Q.moving = false; Q.held = false; Q.om = 0; Q.latV = 0;
    }
  }

  /** whether a walker at (x, z) is MIN clear of everyone but row `self`, or no closer than it was at (px, pz) */
  private fits(self: number, n: number, x: number, z: number, px: number, pz: number): boolean {
    for (let k = 0; k < n; k++) {
      if (k === self) continue;
      this.row(k);
      const dx = this.Q.x - x, dz = this.Q.z - z, d2 = dx * dx + dz * dz;
      if (d2 >= MIN2) continue;
      const ex = this.Q.x - px, ez = this.Q.z - pz;
      if (d2 < ex * ex + ez * ez) return false;
    }
    return true;
  }

  /** how far across its way row `k` is, from walk's scratch */
  private nearLat(k: number): number {
    const nb = this.nb;
    for (let j = 0; j < nb.length; j += 5) if (nb[j + 4] === k) return nb[j + 1];
    return 0;
  }

  private walk(self: number, i: number, d: number, dt: number, clear: number, steer: boolean, n: number): void {
    const r = this.r[i], a = this.a[i], dir = this.dir[i], off = this.off[i], v = this.v[i];
    sincos(a);
    const ca = SC.c, sa = SC.s, R = r + off, px = ca * R, pz = sa * R, lo = INNER - r, hi = OUTER;
    // (those near, round its circle: how far along it at its radius, how far out from it, their rates along and out)
    const nb = this.nb, mode0 = this.mode[i], lookBack = mode0 === WALKING ? LOOK_BACK : LOOK;
    nb.length = 0;
    for (let k = 0; k < n; k++) {
      if (k === self) continue;
      this.row(k);
      const Q = this.Q, lat = Math.sqrt(Q.x * Q.x + Q.z * Q.z) - R;
      if (lat <= -LOOK || lat >= LOOK) continue;
      const ahead = wrap(atan2(Q.z, Q.x) - a) * dir * R;
      if (ahead > -lookBack && ahead < LOOK) nb.push(ahead, lat, Q.om * R * dir, Q.latV, k);
    }
    // (1. and 2.: each way's free length, and the one that leaves it nearest where it is going)
    const gl = Math.sqrt(RETURN * RETURN + off * off), gx = RETURN / gl, gy = -off / gl;
    let mode = this.mode[i];
    const cx = this.cx[i], cy = this.cy[i], ys = this.ySide[i];
    let best = 0, bestCost = Infinity, bestF = mode === YIELDING ? -1 : 0, f0 = 0, blk0 = -1;
    const clear2 = clear * clear, horizon = v > 0 ? LOOK / v : 0;
    const nd = !steer ? 1 : mode === WALKING ? NFWD : NDIR;
    for (let c = 0; c < nd; c++) {
      const ux = DIR_COS[c], uy = DIR_SIN[c];
      const yieldWay = c >= YIELD_DIR && uy * ys > 0;
      if (mode === YIELDING && c > 0 && !yieldWay) continue;
      let f = LOOK, blk = -1, pen = 0;
      if (uy > 0) { const l = (hi - off) / uy; if (l < f) f = l; } else if (uy < 0) { const l = (off - lo) / -uy; if (l < f) f = l; }
      for (let k = 0; k < nb.length; k += 5) {
        const x = nb[k], y = nb[k + 1];
        // (one behind or beside counts only for a way toward them; one in front or beside, going back)
        if ((ux < 0 ? x >= 0 : x <= 0) && uy * y <= 0) continue;
        const wx = nb[k + 2] - v * ux, wy = nb[k + 3] - v * uy, b = x * wx + y * wy;
        if (b >= 0) continue;
        const aw = wx * wx + wy * wy, t = ttc(x, y, b, aw);
        if (t < Infinity) { const fq = v * t; if (fq < f) { f = fq; blk = nb[k + 4]; } }
        // (how close it would pass them, within what it looks ahead)
        let tc = -b / aw;
        if (tc > horizon) tc = horizon;
        const ex = x + wx * tc, ey = y + wy * tc, dm2 = ex * ex + ey * ey;
        if (dm2 < clear2) { const e = clear - Math.sqrt(dm2); pen += e * e; }
      }
      this.free1[c] = f;
      if (c === 0) { f0 = f; blk0 = blk; }
      if (mode === YIELDING) {
        // (giving way: the way aside on its side with the most room)
        if (yieldWay && f > bestF) { best = c; bestF = f; }
        continue;
      }
      if (c >= NFWD) continue;
      let cost = LOOK * LOOK + f * f - 2 * LOOK * f * (ux * gx + uy * gy) + COMFORT * pen;
      if (uy * dir < 0) cost += SIDE_BIAS;
      const ex = ux - cx, ey = uy - cy;
      cost += KEEP * (ex * ex + ey * ey);
      if (cost < bestCost) { bestCost = cost; best = c; bestF = f; }
    }
    const ux = DIR_COS[best], uy = DIR_SIN[best];
    let sT = v > 0 ? bestF / (TAU_V * v) : 1;
    if (sT > 1) sT = 1;
    // (3. and 4.: its pace, standing, going, giving way)
    let s = this.s[i], clip = CLIP_KEEP;
    if (mode === WALKING) {
      if ((sT < S_STOP && s <= S_MIN) || bestF < F_HARD) { mode = STANDING; s = 0; clip = CLIP_STAND; this.goT[i] = 0; this.waitT[i] = 0; }
      else {
        const tgt = sT > S_MIN ? sT : S_MIN;
        if (tgt < s) { s -= DECEL * dt; if (s < tgt) s = tgt; } else { s += ACCEL * dt; if (s > tgt) s = tgt; }
      }
    } else if (mode === STANDING) {
      this.res[i * OUT + 6] += dt;
      if (sT >= S_GO) {
        this.goT[i] += dt;
        if (this.goT[i] >= GO_AFTER) { mode = WALKING; s = S_MIN; clip = CLIP_GO; this.waitT[i] = 0; }
      } else {
        this.goT[i] = 0;
        this.waitT[i] += dt;
        // (4.: to the side with the more room, away from the one in its way when even; none if neither has room)
        if (this.waitT[i] >= YIELD_AFTER && blk0 >= 0) {
          this.row(blk0);
          if (this.Q.slot < 0 || this.Q.held || this.Q.slot < i || this.waitT[i] >= YIELD_ANY) {
            let fp = 0, fn = 0;
            for (let c = YIELD_DIR; c < nd; c++) {
              const f = this.free1[c];
              if (DIR_SIN[c] > 0) { if (f > fp) fp = f; } else if (f > fn) fn = f;
            }
            if (fp >= YIELD_ROOM || fn >= YIELD_ROOM) {
              const y = this.nearLat(blk0), away = y > 0.05 ? -1 : y < -0.05 ? 1 : dir;
              this.ySide[i] = fp > fn + 0.05 ? 1 : fn > fp + 0.05 ? -1 : away;
              this.yieldT[i] = 0; mode = YIELDING; s = S_MIN; clip = CLIP_GO; this.waitT[i] = 0;
            }
          }
        }
      }
    } else {
      this.yieldT[i] += dt;
      if (this.yieldT[i] >= YIELD_MAX || f0 >= YIELD_CLEAR) mode = WALKING;
      // (its side shut meanwhile: it stands again)
      else if (bestF < F_HARD) { mode = STANDING; s = 0; clip = CLIP_STAND; this.goT[i] = 0; this.waitT[i] = 0; }
    }
    // (5. the move: aside at its rate toward the way it takes, on by what is left of the clip's travel; standing, none)
    const standing = mode === STANDING || clip === CLIP_STAND, sNow = standing ? 0 : s;
    let side = LAT_FRAC * v * sNow;
    if (side > SIDE_SPEED) side = SIDE_SPEED;
    let latV = this.latV[i];
    if (standing) latV = 0;
    else {
      const dv = sNow * v * uy - latV, lim = SIDE_ACCEL * dt;
      latV += dv < -lim ? -lim : dv > lim ? lim : dv;
      if (latV > side) latV = side; else if (latV < -side) latV = -side;
    }
    const trav = standing || !(d > 0 && d < 1) ? 0 : d;
    let lat = latV * dt;
    if (lat > trav) lat = trav; else if (lat < -trav) lat = -trav;
    let fwd = Math.sqrt(trav * trav - lat * lat > 0 ? trav * trav - lat * lat : 0);
    if (ux < 0) fwd = -fwd;
    // (never into anyone: half the way on, only aside, only on, or nowhere)
    let na = a, noff = off, back = 0, refused = false;
    const fwd0 = fwd, lat0 = lat;
    for (let c = 0; c < 5; c++) {
      const f = c === 0 ? fwd0 : c === 1 ? fwd0 * 0.5 : c === 2 ? 0 : c === 3 ? fwd0 : 0, l = c === 3 || c === 4 ? 0 : lat0;
      if (c > 0 && c < 4 && f === 0 && l === 0) continue;
      let o2 = off + l;
      o2 = o2 < lo ? lo : o2 > hi ? hi : o2;
      const a2 = wrap(a + (f / (r + o2)) * dir);
      sincos(a2);
      const x2 = SC.c * (r + o2), z2 = SC.s * (r + o2);
      if (c === 4 || this.fits(self, n, x2, z2, px, pz)) {
        if (fwd0 !== 0 && f !== fwd0) back = 1;
        if (c >= 3) { latV = 0; refused = lat0 !== 0; }
        fwd = f; lat = o2 - off; na = a2; noff = o2;
        this.x[i] = x2; this.z[i] = z2;
        break;
      }
    }
    // (a step aside refused while giving way: it stands again)
    if (mode === YIELDING && refused) { mode = STANDING; s = 0; clip = CLIP_STAND; latV = 0; this.goT[i] = 0; this.waitT[i] = 0; }
    this.a[i] = na; this.off[i] = noff; this.latV[i] = latV;
    this.om[i] = dt > 0 ? (fwd / (r + noff)) * dir / dt : 0;
    this.s[i] = s; this.mode[i] = mode; this.cx[i] = ux; this.cy[i] = uy;
    // (facing the way it moves: along the circle, and aside while it steps)
    if (fwd > 1e-4 || fwd < -1e-4 || lat > 1e-4 || lat < -1e-4) {
      const h = atan2(-sa * dir * fwd + ca * lat, ca * dir * fwd + sa * lat);
      const e = wrap(h - this.heading[i]), k = TURN_RATE * dt, m = TURN_MAX * dt;
      let t = e * (k < 1 ? k : 1);
      if (t > m) t = m; else if (t < -m) t = -m;
      this.heading[i] = wrap(this.heading[i] + t);
    }
    const o = i * OUT;
    this.res[o] = this.x[i]; this.res[o + 1] = this.z[i]; this.res[o + 2] = this.heading[i];
    this.res[o + 3] = mode === STANDING ? 0 : s; this.res[o + 4] = clip; this.res[o + 5] = mode; this.res[o + 7] += back;
  }
}

/** CrowdWalk (wasm/accra-crowd/src/walk.rs) behind the same API: its rows and outputs are views of its memory (made
 *  again only if the memory grew, which it does not after `new`) */
export class CrowdWalkWasm implements WalkKernel {
  private readonly k: CrowdWalk;
  private readonly mem: WebAssembly.Memory;
  private readonly cap: number;
  private inp = new Float64Array(0);
  private res = new Float64Array(0);
  constructor(mem: WebAssembly.Memory, cap: number) { this.mem = mem; this.cap = cap; this.k = new CrowdWalk(cap); }
  private views(): void {
    if (this.inp.length && this.inp.buffer === this.mem.buffer) return;
    this.inp = new Float64Array(this.mem.buffer, this.k.rows_ptr(), this.cap * ROW);
    this.res = new Float64Array(this.mem.buffer, this.k.out_ptr(), this.cap * OUT);
  }
  add(r: number, a: number, dir: number, v: number): number { return this.k.add(r, a, dir, v); }
  remove(slot: number): void { this.k.remove(slot); }
  setV(slot: number, v: number): void { this.k.set_v(slot, v); }
  rows(): Float64Array { this.views(); return this.inp; }
  step(n: number, dt: number, clear: number, steer: boolean): void { this.k.step(n, dt, clear, steer); }
  out(): Float64Array { this.views(); return this.res; }
}

/** the walkers' kernel, Rust or its TypeScript twin, for `cap` walkers (and rows); `wasm` the module's bytes where it
 *  cannot be fetched (Node) */
export async function makeWalkKernel(kind: 'rust' | 'ts', cap: number, wasm?: BufferSource): Promise<WalkKernel> {
  if (kind === 'ts') return new CrowdWalkTs(cap);
  const x = await initCrowd(wasm ? { module_or_path: wasm } : undefined);
  return new CrowdWalkWasm(x.memory, cap);
}
