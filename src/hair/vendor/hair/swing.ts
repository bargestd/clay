import type { HairStyle, Vec3 } from './style';

/**
 * How hair gives way to gravity.
 *
 * A hairstyle is grown with gravity pulling straight down the head (−y). When the head
 * turns, "down" turns the other way in the head's own space, and hair follows it as far as
 * its weight wins over its stiffness: long relaxed hair, braids and locs hang towards the
 * new down, while short hair, coils and hair held with product keep the shape they were
 * given. The renderer turns every point of the hair about a pivot of its own (in the vertex
 * shader, so it costs the CPU nothing); what is worked out here, once, when the hair is
 * grown, is each point's pivot and how far it turns.
 *
 * The model is a hair as a bending rod. A rod of length L, clamped at its root, turns under
 * its own weight by (L³ − (L − s)³) / 6ℓ³ at a distance s along it, for small turns: ℓ is
 * its hold length, the length at which weight starts to win over stiffness (about 4 cm for
 * a straight hair, a few times that for coils and for hair held with product). That turn is
 * taken as the share φ(s) of gravity's own turn the rod follows, saturating at 1 (a rope
 * hangs straight down, and no further).
 *
 * Turning each stretch of the strand by its own φ moves a point at s by the sum of what
 * every stretch before it does. To first order in the turn that is a rotation of one
 * vector, the arm M(s) = ∫ φ T ds' (T: the strand's direction). So each point is given an
 * arm A and a turn w with wA = M: turning A by w times gravity's turn then moves the point
 * as its strand bends, and a strand that hangs free (φ = 1 from some point on) swings
 * rigidly about that point.
 *
 * The head holds hair up. Hair that lies on top of the head does not swing when the head
 * tips a little: only the lengths that hang free of it do, from where they leave it. Tip
 * the head far enough and that support is gone: lying on its side, hair slides off the
 * top; upside down, all of it hangs from its roots. So every point has two swings, one
 * with the head's support (`held`) and one without, and the renderer goes from the one to
 * the other as "down" turns away from where the head holds hair up (supportLost).
 *
 * A strand is drawn with some width (a card, the sides of a rope, the three strands of a
 * braid). All of that rides on the strand's line: the line swings as above and is kept out
 * of the head as one point, and what sits round it turns with the strand's own direction
 * there. So a rope stays a rope where it lies against the neck, instead of each of its
 * sides finding its own way round.
 *
 * The head also turns on the shoulders, about the neck (head/neck.ts): looking over a
 * shoulder leaves gravity where it was, but takes the head round while the shoulders stay.
 * Hair goes with the head, except what rests on the shoulders: a strand that comes to rest
 * on them stays there from that point on (what hangs below it hangs from there), and
 * between where it leaves the head and where it comes to rest it goes over from the one to
 * the other. That is worked out here per strand (shoulderShare); the renderer turns each
 * point back round the neck by its share, keeps it out of the head and the shoulders, and
 * lets loose hair trail the turn and swing round after it.
 */

/** Arms are stored as 16-bit numbers over this range (m). */
export const ARM_RANGE = 1;
/** So is where a vertex sits from the line of its strand, over this range (m). */
export const RIDE_RANGE = 0.08;

/** A point's answer to gravity: the arm it swings on (m, from its pivot to the point) and the share of gravity's turn it takes. */
export interface Swing {
  arm: Vec3;
  /** Share of gravity's turn the arm takes, 0..1. */
  turn: number;
  /** Share of gravity's turn the strand's own direction takes here, 0..1 (what a card's width is turned by). */
  local: number;
}

/** No answer at all: the point stays where it was grown. */
export const NO_SWING: Swing = { arm: [0, 0, 0], turn: 0, local: 0 };

/** Turns below this are left out (the point is rigid). */
const LEAST = 0.004;

/** The share of gravity's turn a rod of length `length` and hold length `hold` follows at `s` along it. */
export function rodTurn(s: number, length: number, hold: number): number {
  if (!(hold > 0) || !(length > 0)) return 0;
  const rest = Math.max(0, length - s);
  const c = (length * length * length - rest * rest * rest) / (6 * hold * hold * hold);
  return c / (1 + c);
}

/**
 * The share of gravity's turn the surface of a mass of hair takes, standing `height` off its
 * root: the chord of a rod that bends over its whole length turns three quarters as far as
 * its tip. (The body of an afro, its coat and the coils on it all use this, so they stay together.)
 */
export function massTurn(height: number, hold: number): number {
  return 0.75 * rodTurn(height, height, hold);
}

/** The swing of every point of a strand. */
export interface SwingProfile {
  /** xyz per point: the arm. */
  arm: Float32Array;
  turn: Float32Array;
  local: Float32Array;
}

/**
 * The swing of a strand, point by point. `points`: xyz per point, root first. `hold`: its
 * hold length (m). `from`: the first point that is free to move (a braid is fixed to the
 * scalp up to where it leaves the head); the strand is clamped there. `support`: per point,
 * how far the head holds the strand up there, 0..1 (see guideSupport): a stretch that is
 * held up does not turn, and adds no weight to pull the rest over.
 */
export function swingProfile(points: ArrayLike<number>, hold: number, from = 0, support?: ArrayLike<number>): SwingProfile {
  const n = Math.floor(points.length / 3);
  const arm = new Float32Array(n * 3), turn = new Float32Array(n), local = new Float32Array(n);
  if (n < 2 || !(hold > 0) || !Number.isFinite(hold)) return { arm, turn, local };
  const first = Math.min(n - 1, Math.max(0, from));
  // How free each stretch is to move, and the length of strand that is.
  const free = (i: number) => (support ? 1 - Math.min(1, Math.max(0, 0.5 * (support[i - 1] + support[i]))) : 1);
  const seg = (i: number) => Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 1] - points[i * 3 - 2], points[i * 3 + 2] - points[i * 3 - 1]);
  let length = 0;
  for (let i = first + 1; i < n; i++) length += seg(i) * free(i);
  if (!(length > 1e-6)) return { arm, turn, local };
  let s = 0, phi = 0, most = 0;
  let mx = 0, my = 0, mz = 0;
  for (let i = first + 1; i < n; i++) {
    const dx = points[i * 3] - points[i * 3 - 3], dy = points[i * 3 + 1] - points[i * 3 - 2], dz = points[i * 3 + 2] - points[i * 3 - 1];
    const k = free(i), d = Math.hypot(dx, dy, dz) * k;
    const next = rodTurn(s + d, length, hold) * (support ? 1 - Math.min(1, Math.max(0, support[i])) : 1);
    // (Simpson's rule over the stretch: the turn is smooth along it.)
    const half = rodTurn(s + d * 0.5, length, hold) * k;
    const f = (phi + 4 * half + next) / 6;
    mx += dx * f;
    my += dy * f;
    mz += dz * f;
    s += d;
    phi = next;
    local[i] = phi;
    // The arm takes the most the strand has turned so far (it only grows along the strand, so
    // arms change smoothly from point to point), and is as long as that makes the motion right.
    most = Math.max(most, phi);
    if (most < LEAST) continue;
    turn[i] = most;
    arm[i * 3] = mx / most;
    arm[i * 3 + 1] = my / most;
    arm[i * 3 + 2] = mz / most;
  }
  return { arm, turn, local };
}

/**
 * How far the head holds hair up, from where the hair is: `height` its distance from the
 * skin (m), `up` the upward share of the head's outward direction there (its y). Hair that
 * lies on top of the head rests on it (and on the hair under it); hair beside the head, under
 * it, or well clear of it hangs free.
 */
export function supportAt(height: number, up: number): number {
  const near = 1 - smooth(0.014, 0.04, height), under = smooth(0.05, 0.5, up);
  return near * under;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * How much of the head's support is gone when "down" has turned by `angle` (radians) from
 * where it was when the hair was grown, 0..1. The head holds hair up from below: tip it a
 * little and the hair on top still rests on it; lay it on its side and that hair slides
 * off; turn it over and all of it hangs from its roots.
 */
export function supportLost(angle: number): number {
  return smooth(0.7, 2.0, Math.abs(angle));
}

/**
 * How far a strand rests on the shoulders at a point, 0..1: `height` its distance from the
 * skin (m), `up` the upward share of the body's outward direction there, `share` how far
 * the skin there belongs to the shoulders, not the head (head/neck.ts: neckShare). Hair
 * rests on what is under it (and on the hair under it): the tops of the shoulders, the
 * slope of the upper back. It slides freely down an upright surface.
 */
export function restAt(height: number, up: number, share: number): number {
  return share * (1 - smooth(0.02, 0.07, height)) * smooth(0.15, 0.6, up);
}

/**
 * How far each point of a strand stays with the shoulders when the head turns on them: 0 it
 * goes with the head, 1 it stays where it lies. `points`: xyz per point, root first.
 * `resting`: per point, how far the strand rests on the shoulders there (restAt). `onHead`:
 * per point, whether it lies on the head (above 0). `from`: the first point free to move.
 *
 * The strand stays on the shoulders from where it first comes to rest on them, as far as it
 * rests there at most. Up to where it last lay on the head before that, it goes with the
 * head; between the two it goes over smoothly along its length (it hangs across the gap).
 */
export function shoulderShare(points: ArrayLike<number>, resting: ArrayLike<number>, onHead: ArrayLike<number>, from = 0): Float32Array {
  const n = Math.floor(points.length / 3);
  const share = new Float32Array(n);
  const first = Math.min(n - 1, Math.max(0, from));
  let most = 0;
  for (let i = first; i < n; i++) most = Math.max(most, resting[i]);
  if (!(most > 0.02)) return share;
  let rest = first;
  while (rest < n - 1 && resting[rest] < 0.6 * most) rest++;
  // Back up the strand from there, to where it last lay on the head, and no less than a
  // hand's breadth (a strand drawn across a shorter gap than that would kink).
  let leave = rest, gap = 0, left = false;
  const back = new Float32Array(n);
  while (leave > first) {
    left ||= onHead[leave] > 0;
    if (left && gap >= LEAST_GAP) break;
    gap += Math.hypot(points[leave * 3] - points[leave * 3 - 3], points[leave * 3 + 1] - points[leave * 3 - 2], points[leave * 3 + 2] - points[leave * 3 - 1]);
    leave--;
    back[leave] = gap;
  }
  for (let i = leave + 1; i < n; i++) share[i] = i >= rest || !(gap > 0) ? most : most * smooth(0, gap, gap - back[i]);
  return share;
}

/** The shortest length of strand that goes over from the head's turn to the shoulders' (m). */
const LEAST_GAP = 0.1;

/** A value at a place along a strand's points (`at` counts points: 2.5 is half way between the third and the fourth). */
export function alongStrand(values: ArrayLike<number> | undefined, at: number): number {
  if (!values || values.length === 0) return 0;
  const f = Math.min(values.length - 1, Math.max(0, at)), i = Math.min(values.length - 2, Math.floor(f));
  return i < 0 ? values[0] : values[i] + (values[i + 1] - values[i]) * (f - i);
}

/** The swing at a place along a profile: `at` counts points (2.5 is half way between the third and the fourth). */
export function swingAt(profile: SwingProfile, at: number): Swing {
  const n = profile.turn.length;
  if (n === 0) return NO_SWING;
  const f = Math.min(n - 1, Math.max(0, at));
  const i = Math.min(n - 2, Math.floor(f)), u = n > 1 ? f - i : 0;
  if (n === 1) return profile.turn[0] > 0 ? { arm: [profile.arm[0], profile.arm[1], profile.arm[2]], turn: profile.turn[0], local: profile.local[0] } : NO_SWING;
  const w0 = profile.turn[i], w1 = profile.turn[i + 1];
  if (w0 <= 0 && w1 <= 0) return NO_SWING;
  // What is carried between points is the arm times its turn (the first-order motion), so a rigid point next to a moving one blends to nothing.
  const turn = w0 + (w1 - w0) * u;
  if (turn < LEAST) return NO_SWING;
  const a = profile.arm, o = i * 3;
  const arm: Vec3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) arm[k] = (a[o + k] * w0 * (1 - u) + a[o + 3 + k] * w1 * u) / turn;
  return { arm, turn, local: profile.local[i] + (profile.local[i + 1] - profile.local[i]) * u };
}

/** A swing as four 16-bit numbers (arm over ARM_RANGE, then the turn), written into `out` at `at`. */
export function packSwing(out: Int16Array, at: number, ax: number, ay: number, az: number, turn: number) {
  const q = (v: number) => Math.max(-32767, Math.min(32767, Math.round((v / ARM_RANGE) * 32767)));
  out[at] = q(ax);
  out[at + 1] = q(ay);
  out[at + 2] = q(az);
  out[at + 3] = Math.max(0, Math.min(32767, Math.round(turn * 32767)));
}

/**
 * How a vertex rides on its strand, as four 16-bit numbers written into `out` at `at`: where
 * it sits from the strand's line (over RIDE_RANGE), then half of how much further the
 * strand's own direction turns there than its arm does (`local` over `turn`, 0..2).
 */
export function packRide(out: Int16Array, at: number, dx: number, dy: number, dz: number, ratio: number) {
  const q = (v: number) => Math.max(-32767, Math.min(32767, Math.round((v / RIDE_RANGE) * 32767)));
  out[at] = q(dx);
  out[at + 1] = q(dy);
  out[at + 2] = q(dz);
  out[at + 3] = Math.max(0, Math.min(32767, Math.round(ratio * 0.5 * 32767)));
}

/** Hold length of a straight hair with nothing in it (m). */
const HOLD_STRAIGHT = 0.045;

/**
 * The hold length of a style's loose hair (m): how long a strand can be before its weight
 * wins over its stiffness. Coils spring and lock into each other, so coily hair holds far
 * longer than straight hair; hair that was styled against gravity (a quiff, a pompadour,
 * hair swept back) is held with product. `effectiveCurl`: the curl left after relaxing.
 */
export function styleHold(style: Pick<HairStyle, 'growth' | 'shape'>, effectiveCurl: number): number {
  const curl = Math.min(1, Math.max(0, effectiveCurl));
  const texture = HOLD_STRAIGHT + 0.1 * Math.pow(curl, 1.5);
  // How far the style lets gravity bend its strands as they grow says how much it is held.
  const g = Math.min(1, Math.max(0, (style.growth.gravity - 0.02) / 0.33));
  const held = 2.6 - 1.6 * g * g * (3 - 2 * g);
  return texture * held * Math.max(0.05, style.shape?.hold ?? 1);
}

/** The hold length of a rope (a loc, a twist, a braid) of a radius (m): thick ropes are stiffer for their weight than thin ones. */
export function ropeHold(radius: number, hold = 1): number {
  return (0.03 + 5 * Math.max(0, radius)) * Math.max(0.05, hold);
}
