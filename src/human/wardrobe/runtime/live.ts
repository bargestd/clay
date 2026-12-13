// Live cloth (ADR-0043): every worn garment simulated as cloth while the editor shows it, the same way for all of them.
// Pure: no three, no wasm (the cloth worker runs it: liveWorker.ts).
//
// Kobina, 25 Nov: "except for wrinkling, I expect you to create physics that work on all clothing the same way (hanging
// on the shoulders obeying wind)", after aatishb.com/drape (Verlet cloth, distance constraints, wind pushed along each
// triangle's normal, collision that projects points out of the obstacle with friction). This is that cloth on a body:
//
// - The garment's welded cloth is the particles; its triangles give each a mass (a third of their area times the
//   fabric's areal density). Gravity pulls each down at 9.81 m/s².
// - The body holds it up the way a body holds clothes: the cloth is pinned where the garment is carried, and everything
//   else hangs. Carried means the support opening's band (a top's or a dress's neckline, a bottom's waistband: the
//   manifest's 'neck', else its 'waist') where it sits on the body, and wherever the cloth rests on skin that faces up
//   (the shoulders' tops). One rule for every garment, from its own fit: nothing a garment is named or cut for.
// - Its stretch is held (each edge at its fitted length, one Gauss-Seidel pass a substep); it bends with the fabric's
//   stiffness (XPBD on the signed dihedral angle of each pair of triangles toward the angle fitted, the compliance from
//   the fabric's bending length as cloth.ts's: B = c³ρg). Tethers keep each point within its length along the cloth of
//   the nearest carried point (long-range attachments), and within an envelope of the skinned garment (wider the
//   further it is from what carries it), so a fast move can't throw it off. Struts hold its length where it lies near
//   the skin: each point no farther than fitted from the points 4 and 12 cm back along its way to what carries it.
// - The body is collided as it moves: each point's nearest body vertex (walked over the body's edges from last
//   frame's, a grid search for new ones and a slice of all each frame), its tangent plane carried from where the last
//   step left the body to where this pose has it, substep by substep, and kept between the point and the skin at the
//   point's clearance, with friction against the skin's own move (static, then kinetic). The hands meet no cloth and
//   the arms only a sleeve's (the body's regions); a garment under another is kept under it (its ceiling).
// - Snug cloth goes with the body: each point is carried a share of the skinned garment's move (all but 15 % at the
//   skin, none 8 cm off it, all of it where a slow frame jumped the limb), with no speed from it; the cloth simulates
//   what is left. An edge may stretch where the skinned garment stretches it, up to 35 % where it is snug.
// - Air: each triangle feels the air's pressure along its normal, ½ρ_air C |v·n| (v·n), and a little skin drag along
//   it, v the wind's velocity less the triangle's own (still air damps a swing the way it does). The wind gusts (sums of
//   slow sines, travelling with the wind) and wanders in direction, and each triangle feels a little turbulence of its
//   own, so the cloth ripples, not just leans.
// - Substeps of 1/360 s (6 a frame at 60 Hz), the carried points moved along the skinned garment between frames; a
//   slower frame stepped in parts, each a share of the move to the pose.
// - It comes to rest: a second after the last pose, change or breath of wind, its swing is damped harder over the next
//   second, and once nothing moves it sleeps (stepped no more until something moves it). In still air it sleeps two and
//   a half seconds after the last pose or change whatever still trembles, and the same pose sent again doesn't wake it:
//   with the wind off or at 0, the clothes are still.
// - Rigid groups (buttons, zip pulls) and pieces of cloth carried by nothing follow the nearest carried cloth's move,
//   tied to nothing simulated.
//   Shoes, hats, glasses and the base layer are not simulated (the caller leaves them out).

/** the cloth's settings a frame (the panel's: wind on, its speed) */
export interface LiveAir {
  /** the wind's velocity, m/s (zero: still air) */
  wind: [number, number, number];
  /** 0..1: how much it gusts and wanders */
  gust: number;
  /** seconds, the wind's own clock (gusts travel with it) */
  time: number;
  /** m/s², the fictitious acceleration of a travelling body (Anim's walk), added to gravity */
  accel?: [number, number, number];
}

export interface LiveSpec {
  /** render positions as fitted (the cloth at rest on the body), 3 a render vertex */
  positions: Float32Array;
  /** the render triangles */
  index: Uint32Array;
  /** a render vertex's rigid group (0 the cloth) */
  rigid: Uint8Array;
  /** the support opening's loop (render vertex ids): a top's neck, a bottom's waist; empty when it has none */
  support: Uint32Array;
  /** 0 soft (a fine jersey) .. 1 stiff (a heavy denim): its bending length (cloth.ts bendingLength), and its weight
   *  when `weight` is not given */
  stiffness: number;
  /** its areal density, kg/m² (the fabric's weight: a jersey's 0.16, a denim's 0.38); from the stiffness when not given */
  weight?: number;
  /** what carries it by rule (all when not given): its support opening's band where it sits on the body, its cloth
   *  resting on skin that faces up (a top's shoulders), and its cloth resting on a worn shoe (`shod`) */
  carry?: { opening?: boolean; rest?: boolean; shoes?: boolean };
  /** render vertices resting on a worn shoe or boot as fitted (the caller's: the shoes are not simulated): a trouser
   *  hem on a boot's shaft, carried by it where it is snug on the leg (LIVE.shod) */
  shod?: Uint32Array;
  /** render vertices of a stiff strip sewn flat on the cloth (a hi-vis top's retro-reflective tape): the cloth under it
   *  bends as the two together (LIVE.tapeBend), not in a fold between the strip's points */
  taped?: Uint32Array;
  /** render vertices of a piece worn on the leg itself (a sock): carried by it, and the cloth under it held (by the
   *  shoes' rule: `carry.shoes`) */
  worn?: Uint32Array;
  /** render vertices pinned by hand: carried with the skinned garment wherever they are */
  pins?: Uint32Array;
  /** render vertices unpinned by hand: never carried by the rules (a pin by hand wins) */
  unpins?: Uint32Array;
}

/** a garment's cloth as it moves: its stiffness, and its weight (kg/m²) when given (LiveSpec's) */
export interface LiveCloth { stiffness: number; weight?: number }
/** a cloth's areal density (kg/m²) and bending length (m) */
function clothOf(c: LiveCloth): { rho: number; bend: number } {
  const st = Math.min(1, Math.max(0, c.stiffness));
  const rho = c.weight !== undefined && c.weight > 0 ? c.weight : LIVE.rhoSoft + (LIVE.rhoStiff - LIVE.rhoSoft) * st;
  return { rho, bend: LIVE.bendSoft * (LIVE.bendStiff / LIVE.bendSoft) ** st };
}

/** the body: its vertices, normals and skin triangles; `part`, each vertex's region (the contract's BODY_REGIONS index,
 *  255 none) when known: the hands meet no cloth, the arms only a sleeve's */
export interface LiveBodyMesh { pos: Float32Array; nrm: Float32Array; tri: ArrayLike<number>; part?: Uint8Array | null }

/** BODY_REGIONS (contract.ts): the forearms', the hands' */
const FOREARM = [6, 7], HAND = [8, 9], UPPER_ARM = [4, 5];

export const LIVE = {
  /** substeps a frame (6 a 60th of a second: 1/360 s; the air every other one) */
  substeps: 6,
  /** stretch passes a substep (one let a tee stretch 18 % at its 95th percentile; three, about 5) */
  passes: 3,
  /** a point lighter than this share of the cloth's median follows (0: none do; the mass floor holds them instead) */
  light: 0,
  /** no free point weighs less than this share of the median (a rim's fold, a sliver of an artist's mesh: ten times
   *  lighter than the cloth beside it on edges a few mm long, a jeans hem's fold jumped 5 cm a frame) */
  floorMass: 0.5,
  g: 9.81,
  /** air: density, pressure coefficient along the normal, drag along the cloth */
  rhoAir: 1.2, cn: 1.1, ct: 0.04,
  /** a fabric's areal density at stiffness 0 and 1, kg/m² */
  rhoSoft: 0.14, rhoStiff: 0.36,
  /** bending length at stiffness 0 and 1, m (cloth.ts BEND_SOFT, BEND_STIFF) */
  bendSoft: 0.008, bendStiff: 0.06,
  /** a sewn-on tape's own bending length (m) and weight (kg/m²), its bending added to the cloth's under it: a
   *  fabric-backed glass-bead tape, taken at the stiff end of the range (a heavy denim's length; not measured). Without
   *  it the railway vest's cloth folded between the tape's points and came through it, lime over the silver (11 Dec) */
  tapeBend: 0.06, tapeWeight: 0.25,
  /** velocity kept a second (a little damping besides the air) */
  keep: 0.6,
  /** settling: nothing has moved it (no pose, no wind) for `settleAfter` s, then its velocity kept a second goes down to
   *  `settleKeep` over `settleOver` s, so it comes to rest and sleeps; past that, none is kept (step). The cloth's own
   *  small swings in still air (a hem's, between a fold it was fitted with and gravity) went on for good at 0.6 */
  settleAfter: 1, settleOver: 1, settleKeep: 0.02,
  /** a frame it moved less than this (m, its most moved point, a follower aside) is still; it sleeps after half a second of them. A point
   *  resting on the skin trembles a tenth of a millimetre a frame for good (a tee's at the shoulder blade): at 0.05 mm
   *  nothing ever slept */
  still: 2.5e-4,
  /** settled for good (nothing has moved it for settleAfter + settleOver s), a frame is still too when no more than
   *  `restless` of its points moved more than `still` and none more than `stillMost` (m). A hoodie made in Make, its hood
   *  joined at the neck in strips of cloth a millimetre wide, kept a few points there trembling 0.4 to 3 mm a frame for
   *  good, between its bending and its stretch, and never slept */
  restless: 0.02, stillMost: 0.005,
  /** still air and nothing has moved it (no pose, no wind, no tune) for this long, s: it sleeps, whatever still
   *  trembles. With the wind off, nothing should move the cloth once it has settled: the tests above let a few points
   *  thrown about between two planes (a crotch's, an armpit's) keep it awake for good, and the clothes wavered as if a
   *  mild wind blew (Kobina, 27-29 Nov) */
  sleepAfter: 2.5,
  /** a pose that moves neither the body nor a garment more than this (m) is the same pose: it doesn't wake the cloth */
  samePose: 1e-5,
  /** friction on the skin */
  muS: 0.7, muK: 0.45,
  /** carried: the support opening's band (m along the cloth), and how near the skin (beyond the garment's own nearest)
   *  it must sit; resting on skin that faces up (normal's y at least `up`), within `rest` of the skin */
  band: 0.025, bandNear: 0.015, up: 0.55, rest: 0.008,
  /** carried by a shoe (LiveSpec.shod): within this of the skin as fitted, m (a trouser leg over a boot's shaft; a
   *  maxi's hem round the shoes, off the leg, still swings) */
  shod: 0.05,
  /** an interfaced band at the support opening (a shirt's collar stand, a jeans' waistband, a rib neckband): a piece
   *  sewn there, apart from the larger cloth, no farther than this along the cloth from it (m), carried whole */
  collar: 0.07,
  /** a point's least clearance off the skin: the garment's nearest (its 5th percentile) plus `layer`; never below `min` */
  layer: 0.006, min: 0.002,
  /** struts: from each free point to the point `strutAt` (m, each) back along its shortest way to what carries it, no
   *  farther apart than their chord as fitted (or on the skinned garment now, where that is longer) by `strutSlack`.
   *  Three stretch passes carry a pull 2 or 3 cm a substep: a shirt's 60 cm from the collar to the hem hung 3.5 %
   *  long under its own weight, its hem 1 to 2 cm low in still air (Kobina, 1 Dec 2026: the shirts "hang long"); with
   *  them, 2 to 4 mm. Only where the cloth between turns less than `strutTurn` (rad: its chord then its length laid
   *  flat, within a percent, so it never holds a fold or a curve from opening: a hood folded on the back, with them,
   *  shook) and lies within `loose` of the skin as fitted (a maxi's skirt, held by them, shook where the knee met it
   *  in a stride) */
  strutAt: [0.04, 0.12], strutSlack: 0.002, strutTurn: Math.PI / 4,
  /** tethers' slack; the envelope about the skinned garment: `env` of the length along the cloth to what carries it, at
   *  most `envMax` */
  slack: 0.015, env: 0.5, envMax: 0.3,
  /** the ground's clearance under the soles, m */
  floorGap: 0.003,
  /** the speed cap, m/s; the air's acceleration's, m/s² */
  speed: 8, airCap: 400,
  /** a shell's inside: under its outside within this, m (Bespoke's 2.5 mm thickness, an artist's doubled hem) */
  inside: 0.015,
  /** a point more than this behind its body plane is at the wrong plane (a foot's, under a hem), m */
  behind: 0.025,
  /** another garment under a point within `over` (m) keeps it `gap` off that garment */
  over: 0.02, gap: 0.002,
  /** pieces apart sewn where their edges meet within this, m */
  stitch: 0.004,
  /** a point farther than this from the body's nearest vertex is not near the body this frame */
  reach: 0.08,
  /** a point keeps its nearest skin vertex (its plane) until another is this much nearer, m; one on a skin turned from
   *  it (their normals' dot under `facing`: the arm's inside and the torso's side at the armpit, the two thighs at the
   *  crotch) this plus the point's clearance nearer. At 0 (facing skins alone) the trousers' crotch, between the inner
   *  thighs 2 cm apart, their normals 86° apart, was put 14 mm off one thigh, 12 mm from the other, then 14 mm off that
   *  one, 4.7 mm a jump five times a second in a pose for good in still air (Kobina, 29 Nov: the clothes "waver" with
   *  the wind off) */
  stay: 0.002, facing: 0.5,
  /** a point this far from the skinned garment's place for it (m) is astray: its plane the skinned garment's side's
   *  when its own skin faces away from that (the limb come through it) */
  astray: 0.04,
  /** a point carried at least this share of `follow` (snug as fitted) has the skinned garment for its guide when the
   *  limb comes through it (astray, collide); off the skin the skinned garment is no guide (a maxi's hem) */
  guided: 0.5,
  /** a piece smaller than this across rides on the cloth by it (a belt loop, a button, a tab), m */
  small: 0.07,
  /** a piece with `onShare` of its points within `onto` of a larger piece lies on it and rides on it (a pocket) */
  onto: 0.015, onShare: 0.5,
  /** the share of the skinned garment's move each free point is carried by before it is simulated (the rest is the
   *  cloth's own: its lag and swing), near the skin; none `loose` off it (as fitted), between the two `snug` and `loose`.
   *  0 simulates it all in the world: a walk's shin passed through the jeans' leg and tore it (an edge 36 times its
   *  skinned length). Off the skin the skinned garment is no guide: a maxi's hem, skinned to the legs, lifted 30 cm
   *  behind a stride, and the cloth carried with it tore between them as a trouser's would */
  follow: 0.85, snug: 0.03, loose: 0.08,
  /** how far past its length an edge may be stretched where the skinned garment stretches it (snug cloth: a stride
   *  stretches a jeans' seat 15 %); none off the skin, where the skinned garment tears (a maxi's back between the legs
   *  2.6 times its length in the walk's first pose) */
  give: 0.35,
  /** a point the skinned garment moves more than `jumpFrom` a 60th of a second is carried more, all of it at `jumpTo`
   *  (m): a frame the page was slow to draw (a hidden tab, a busy machine) moved a walk's leg 25 cm in a 20th of a
   *  second, and the jeans' hem left behind hung off the calf. Per 60th of the frame's time (the move to the pose
   *  spread over a slow frame's parts): counted per frame, a 30-frame page carried a maxi's hem with its skinned
   *  garment, torn between the legs, twice as often, and the knee came through the front */
  jumpFrom: 0.04, jumpTo: 0.12,
  /** the body met between the stretch passes too */
  between: true,
  /** a hinge's most correction a substep, rad: one far off its angle was thrown past it, its triangles turned inside out
   *  and back each frame, and a hoodie's neck never slept; at half a radian a maxi's hem lagged in a stride, the shin
   *  2.4 cm through it */
  bendStep: 1,
};

/** a garment is asleep after more than this many still frames (half a second) */
const QUIET = 30;

/** the most any coordinate moved between two arrays of the same length (m) */
function mostMove(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let most = 0;
  for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > most) most = d; }
  return most;
}

// ---- the body

/** the posed body as a collider: its vertices' tangent planes, the nearest found by walking its edges from a hint */
export class BodyCollider {
  pos: Float32Array;
  nrm: Float32Array;
  readonly n: number;
  /** each vertex's region (null: unknown, every vertex meets every point) */
  readonly part: Uint8Array | null;
  private readonly start: Int32Array;
  private readonly adj: Int32Array;
  // the grid: buckets of vertices by cell (a hash), rebuilt as the body moves
  private static readonly CELL = 0.03;
  private static readonly MASK = (1 << 16) - 1;
  private readonly bStart = new Int32Array((1 << 16) + 1);
  private readonly bItem: Int32Array;

  constructor(m: LiveBodyMesh) {
    this.pos = m.pos; this.nrm = m.nrm;
    this.n = m.pos.length / 3;
    this.was = Float32Array.from(m.pos);
    this.part = m.part && m.part.length >= this.n ? m.part : null;
    const n = this.n, deg = new Int32Array(n + 1), T = m.tri;
    const seen = new Set<number>();
    const pairs: number[] = [];
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = T[t + k], b = T[t + ((k + 1) % 3)];
      if (a === b) continue;
      const key = a < b ? a * n + b : b * n + a;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push(a, b);
      deg[a + 1]++; deg[b + 1]++;
    }
    for (let v = 0; v < n; v++) deg[v + 1] += deg[v];
    const adj = new Int32Array(deg[n]), fill = deg.slice(0, n);
    for (let i = 0; i < pairs.length; i += 2) { adj[fill[pairs[i]]++] = pairs[i + 1]; adj[fill[pairs[i + 1]]++] = pairs[i]; }
    this.start = deg; this.adj = adj;
    // (only the skin's vertices: a vertex no skin triangle names, an eye's or a tooth's, is never a plane)
    this.bItem = new Int32Array(n);
    this.used = new Uint8Array(n);
    for (let i = 0; i < pairs.length; i++) this.used[pairs[i]] = 1;
    this.rebuild();
    this.floorWas = this.floor;
  }
  private readonly used: Uint8Array;

  /** the ground: the soles' height (the lowest skin vertex) */
  floor = 0;
  /** the body where the last step left it (a frame's planes move from there to `pos` over its substeps: a stride's shin
   *  moves 4 cm a frame, and planes put at its end left a hem behind them, taken for the wrong ones, and the shin
   *  passed through it); the ground then */
  readonly was: Float32Array;
  floorWas = 0;

  /** the body moved (its topology the same) */
  update(pos: Float32Array, nrm: Float32Array): void { this.pos = pos; this.nrm = nrm; this.rebuild(); }

  /** the step reached the body's place (or the cloth was put there still): the next moves from here */
  arrived(): void { this.was.set(this.pos); this.floorWas = this.floor; }

  private static cell(x: number): number { return Math.floor(x / BodyCollider.CELL); }
  private static hash(i: number, j: number, k: number): number { return ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & BodyCollider.MASK; }

  private rebuild(): void {
    const P = this.pos, n = this.n, S = this.bStart, H = BodyCollider.hash, C = BodyCollider.cell;
    S.fill(0);
    const key = new Int32Array(n);
    let floor = Infinity;
    for (let v = 0; v < n; v++) {
      if (!this.used[v]) { key[v] = -1; continue; }
      if (P[3 * v + 1] < floor) floor = P[3 * v + 1];
      key[v] = H(C(P[3 * v]), C(P[3 * v + 1]), C(P[3 * v + 2]));
      S[key[v] + 1]++;
    }
    this.floor = Number.isFinite(floor) ? floor : 0;
    for (let b = 0; b < S.length - 1; b++) S[b + 1] += S[b];
    const fill = S.slice(0, S.length - 1);
    for (let v = 0; v < n; v++) if (key[v] >= 0) this.bItem[fill[key[v]]++] = v;
  }

  private d2(v: number, x: number, y: number, z: number): number {
    const P = this.pos, dx = P[3 * v] - x, dy = P[3 * v + 1] - y, dz = P[3 * v + 2] - z;
    return dx * dx + dy * dy + dz * dz;
  }

  /** the nearest skin vertex within `r` cells of the point (−1: none so near. The buckets are a hash: a far vertex
   *  in one is never taken, else a skirt's point 10 cm off the legs was given a plane on the head) */
  search(x: number, y: number, z: number, r = 1): number {
    const C = BodyCollider.cell, H = BodyCollider.hash, S = this.bStart, I = this.bItem;
    const ci = C(x), cj = C(y), ck = C(z);
    let best = -1, bd = (r * BodyCollider.CELL) ** 2;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) {
      const b = H(ci + i, cj + j, ck + k);
      for (let q = S[b]; q < S[b + 1]; q++) {
        const v = I[q], d = this.d2(v, x, y, z);
        if (d < bd) { bd = d; best = v; }
      }
    }
    return best;
  }

  /** the nearest skin vertex, walked over the body's edges from `from` (a local nearest) */
  walk(x: number, y: number, z: number, from: number): number {
    let v = from, d = this.d2(v, x, y, z);
    for (let it = 0; it < 96; it++) {
      let best = v, bd = d;
      for (let i = this.start[v]; i < this.start[v + 1]; i++) {
        const u = this.adj[i];
        if (!this.used[u]) continue;
        const du = this.d2(u, x, y, z);
        if (du < bd) { bd = du; best = u; }
      }
      if (best === v) break;
      v = best; d = bd;
    }
    return v;
  }
}

// ---- a garment

/** a quantile of `a` (q 0..1) */
function quantile(a: ArrayLike<number>, q: number): number {
  const s = Float64Array.from(a).sort();
  return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] : 0;
}

/** points into cells of `size`, for the near ones about a place */
class Cells {
  private readonly m = new Map<string, number[]>();
  constructor(private readonly size: number) {}
  private key(i: number, j: number, k: number) { return `${i},${j},${k}`; }
  add(v: number, x: number, y: number, z: number): void {
    const k = this.key(Math.floor(x / this.size), Math.floor(y / this.size), Math.floor(z / this.size));
    (this.m.get(k) ?? this.m.set(k, []).get(k)!).push(v);
  }
  /** `v` in every cell its box (lo..hi, 3 each) meets */
  addBox(v: number, lo: ArrayLike<number>, hi: ArrayLike<number>): void {
    const s = this.size;
    for (let i = Math.floor(lo[0] / s); i <= Math.floor(hi[0] / s); i++) for (let j = Math.floor(lo[1] / s); j <= Math.floor(hi[1] / s); j++) for (let k = Math.floor(lo[2] / s); k <= Math.floor(hi[2] / s); k++) {
      const key = this.key(i, j, k);
      (this.m.get(key) ?? this.m.set(key, []).get(key)!).push(v);
    }
  }
  /** each point in the cells within `r` of the place's */
  near(x: number, y: number, z: number, r: number, fn: (v: number) => void): void {
    const ci = Math.floor(x / this.size), cj = Math.floor(y / this.size), ck = Math.floor(z / this.size);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const v of this.m.get(this.key(ci + i, cj + j, ck + k)) ?? []) fn(v);
  }
}

export class LiveGarment {
  /** cloth particles */
  readonly n: number;
  /** each render vertex's particle, and each particle's first render vertex */
  readonly of: Uint32Array;
  readonly first: Uint32Array;
  /** the cloth's triangles (particles) */
  readonly tri: Uint32Array;
  /** the rigid groups' triangles as packed (render vertices), and each render vertex's rigid group */
  private readonly rigidTri: Uint32Array;
  private readonly rigidOf: Uint8Array;
  /** state: place, place a substep ago, velocity */
  readonly x: Float64Array;
  private readonly prev: Float64Array;
  private readonly v: Float64Array;
  /** the skinned garment (where the fit puts it): at the frame's start, its end, and the substep's */
  private readonly g0: Float64Array;
  private readonly g1: Float64Array;
  private readonly gs: Float64Array;
  /** inverse mass (0: carried, or following) */
  readonly w: Float64Array;
  /** carried: moved with the skinned garment */
  readonly pinned: Uint8Array;
  /** the free points (simulated), in order */
  private readonly free: Int32Array;
  /** a follower's leader (−1 none): a rigid group's points, the inside of a garment made with a thickness, and cloth
   *  nothing carries */
  readonly lead: Int32Array;
  private readonly followers: Int32Array;
  /** each follower's triangle (its points) and its place on it (barycentric) */
  private readonly bindT: Int32Array;
  private readonly bindB: Float64Array;
  private readonly fr = new Float64Array(24);
  /** why a point follows or is held (a check's): 1 a shell's inside, 2 in no kept triangle, 3 light, 4 nothing carries
   *  it, 5 a rigid group, 6 held: nothing near to follow, 7 a small piece, 8 a piece lying on another, 9 most of its
   *  neighbours follow */
  readonly why: Uint8Array;
  // stretch (each edge with a free end): its length as fitted, and now (as fitted, or as the skinned garment has it
  // where that is longer: a stride stretches the jeans' seat 15 % over the leg swung forward, and cloth held to its
  // length there pulled the hem back 8 cm, wrapped round the shin and torn open)
  private readonly ea: Int32Array;
  private readonly eb: Int32Array;
  private readonly el0: Float64Array;
  private readonly el: Float64Array;
  // bending: hinges (the edge's ends, then the far corners), the angle fitted, the compliance
  private readonly hi: Int32Array;
  private readonly h0: Float64Array;
  private readonly hc: Float64Array;
  /** 1 where a hinge is under a sewn-on tape (its compliance from the cloth's bending and the tape's together) */
  private readonly hTape: Uint8Array;
  /** its areal density (kg/m²) and bending length (m) as made or last tuned: what its masses and bending were made from */
  private rho = 0;
  private bendLength = 0;
  private readonly lam: Float64Array;
  // tethers: each free point's carried anchor and its length along the cloth (and now: no shorter than the skinned
  // garment has it from its anchor); the envelope's radius
  readonly anchor: Int32Array;
  readonly tlen: Float64Array;
  private readonly tnow: Float64Array;
  readonly env: Float64Array;
  // struts (LIVE.strutAt): their ends (the nearer what carries it first), their length as fitted and now
  readonly sta: Int32Array;
  readonly stb: Int32Array;
  private readonly stl0: Float64Array;
  private readonly stl: Float64Array;
  /** each point's share of the skinned garment's move it is carried by (LIVE.follow, by its distance off the skin), and
   *  this step's (more where the skinned garment jumps) */
  private readonly carry: Float64Array;
  private readonly carryNow: Float64Array;
  /** on an arm at rest (a sleeve): the arms meet it, and only it; the hands meet nothing (an arm swung by the hip
   *  carried a blouse's hem off with the hand, and its elbow flung the waist from side to side of it 10 cm a frame) */
  private readonly arm: Uint8Array;
  /** the least distance off the skin, the most (a point under another garment: no farther than fitted, so it never comes
   *  through the cloth kept clear of it, a blouse tucked in a skirt); each point's distance off it as fitted */
  readonly clear: Float64Array;
  readonly ceil: Float64Array;
  readonly restD: Float64Array;
  /** each point's skin normal at rest (its nearest skin vertex's), 3 a point */
  readonly restN: Float64Array;
  // the body: each point's nearest skin vertex (−1 not yet), its plane this frame (the point at the frame's start, the
  // normal at its end, the point's move over it), near it (1) or on it (2)
  private readonly near: Int32Array;
  private readonly plane: Float64Array;
  readonly has: Uint8Array;
  private robin = 0;
  // the cloth simulated (its triangles with no follower), its normals now and on the skinned garment: a follower is
  // carried by its leader turned as the leader's surface has turned from the skinned garment's
  private readonly keptTri: Int32Array;
  private readonly nNow: Float64Array;
  private readonly nGuide: Float64Array;
  /** the kept triangles at a point a follower rides on (its normal's), those points; each follower's place in its
   *  triangle's frame on the skinned garment (made when the guide changes, not each substep) */
  private readonly ridTri: Int32Array;
  private readonly ridden: Int32Array;
  private readonly local: Float64Array;
  // the air: the cloth's triangles that have a free point; the wind at each this frame; each point's acceleration
  private readonly airTri: Int32Array;
  private readonly windAt: Float64Array;
  private readonly accel: Float64Array;
  private readonly start: Float64Array;
  /** frames since anything moved much, and the last frame's largest move (m) */
  quiet = 0;
  moved = 0;
  /** seconds since anything moved it (a pose, the wind, a tune: settleAfter) */
  calm = 0;

  constructor(s: LiveSpec, body: BodyCollider) {
    // weld the render vertices into the cloth (its UV seams and materials split it; one rest place is one point)
    const P = s.positions, nr = P.length / 3;
    const at = new Map<string, number>(), of = new Uint32Array(nr), first: number[] = [];
    for (let r = 0; r < nr; r++) {
      const k = `${Math.round(P[3 * r] * 1e6)},${Math.round(P[3 * r + 1] * 1e6)},${Math.round(P[3 * r + 2] * 1e6)}`;
      let c = at.get(k);
      if (c === undefined) { c = first.length; at.set(k, c); first.push(r); }
      of[r] = c;
    }
    const n = first.length;
    this.n = n; this.of = of; this.first = Uint32Array.from(first);
    const X = new Float64Array(3 * n);
    for (let c = 0; c < n; c++) { const r = first[c]; X[3 * c] = P[3 * r]; X[3 * c + 1] = P[3 * r + 1]; X[3 * c + 2] = P[3 * r + 2]; }
    const dist = (a: number, b: number) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
    const group = new Uint8Array(n);
    for (let c = 0; c < n; c++) group[c] = s.rigid[first[c]] ?? 0;
    const triAll: number[] = [];
    for (let t = 0; t < s.index.length; t += 3) {
      const a = of[s.index[t]], b = of[s.index[t + 1]], c = of[s.index[t + 2]];
      if (a !== b && b !== c && a !== c) triAll.push(a, b, c);
    }
    this.tri = Uint32Array.from(triAll);
    // (a rigid group's own triangles, its corners as packed: a buckle's crest has a face's and its sides' corners apart,
    // a bar frame each face's; welded with the cloth their normals had been smoothed across every edge, and the crest's
    // face drawn in streaks along its triangles (Kobina, 28 Nov: the belt))
    const rt: number[] = [];
    for (let t = 0; t < s.index.length; t += 3) if (s.rigid[s.index[t]] && s.rigid[s.index[t + 1]] && s.rigid[s.index[t + 2]]) rt.push(s.index[t], s.index[t + 1], s.index[t + 2]);
    this.rigidTri = Uint32Array.from(rt); this.rigidOf = s.rigid;
    const nt = triAll.length / 3;
    const isCloth = (t: number) => !group[triAll[3 * t]] && !group[triAll[3 * t + 1]] && !group[triAll[3 * t + 2]];
    // areas, the cloth's normals at rest
    const area = new Float64Array(nt), N0 = new Float64Array(3 * n);
    for (let t = 0; t < nt; t++) {
      const a = 3 * triAll[3 * t], b = 3 * triAll[3 * t + 1], c = 3 * triAll[3 * t + 2];
      const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      area[t] = 0.5 * Math.hypot(nx, ny, nz);
      for (const o of [a, b, c]) { N0[o] += nx; N0[o + 1] += ny; N0[o + 2] += nz; }
    }
    // edges and hinges (the cloth's), each edge's triangles' area
    const index = new Map<number, number>(), ea: number[] = [], eb: number[] = [], opp: number[] = [], eA: number[] = [];
    for (let t = 0; t < nt; t++) {
      if (!isCloth(t)) continue;
      for (let k = 0; k < 3; k++) {
        const a = triAll[3 * t + k], b = triAll[3 * t + ((k + 1) % 3)], c = triAll[3 * t + ((k + 2) % 3)];
        const key = a < b ? a * n + b : b * n + a;
        let e = index.get(key);
        if (e === undefined) { e = ea.length; index.set(key, e); ea.push(a); eb.push(b); opp.push(c, -1); eA.push(0); }
        else if (opp[2 * e + 1] === -1) opp[2 * e + 1] = c;
        else opp[2 * e + 1] = -2; // (three triangles at one edge: no hinge)
        eA[e] += area[t];
      }
    }
    // the pieces (the cloth's edges' components), sewn where they meet: a panel modelled apart from its neighbour (an
    // artist's hoodie is 30 closed pieces, each with a thickness, 52 open edges in all), a point to the nearest point of
    // another piece within `stitch`
    const parent = Int32Array.from({ length: n }, (_, i) => i);
    const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (let e = 0; e < ea.length; e++) { const ra = find(ea[e]), rb = find(eb[e]); if (ra !== rb) parent[ra] = rb; }
    // (each point's piece as modelled, before any is sewn: a shell's inside and outside are one)
    const piece = Int32Array.from({ length: n }, (_, i) => find(i));
    const rim = new Uint8Array(n);
    for (let e = 0; e < ea.length; e++) if (opp[2 * e + 1] === -1) { rim[ea[e]] = 1; rim[eb[e]] = 1; }
    const seams = new Cells(LIVE.stitch);
    for (let v = 0; v < n; v++) if (!group[v]) seams.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
    const nEdges = ea.length;
    for (let v = 0; v < n; v++) {
      if (group[v]) continue;
      let best = -1, bd = LIVE.stitch;
      seams.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], 1, (u) => { if (u > v && find(u) !== find(v)) { const d = dist(u, v); if (d < bd) { bd = d; best = u; } } });
      if (best >= 0) { ea.push(v); eb.push(best); opp.push(-3, -3); eA.push(0); }
    }
    for (let e = nEdges; e < ea.length; e++) { const ra = find(ea[e]), rb = find(eb[e]); if (ra !== rb) parent[ra] = rb; }

    // the body under each point at rest: its distance off the skin, the skin's normal
    const d = new Float64Array(n).fill(Infinity), nb = new Float64Array(3 * n);
    this.near = new Int32Array(n).fill(-1);
    const bp = body.pos, bn = body.nrm;
    const onBody = (v: number, b: number) => {
      const x = X[3 * v], y = X[3 * v + 1], z = X[3 * v + 2];
      b = body.walk(x, y, z, b);
      this.near[v] = b;
      d[v] = (x - bp[3 * b]) * bn[3 * b] + (y - bp[3 * b + 1]) * bn[3 * b + 1] + (z - bp[3 * b + 2]) * bn[3 * b + 2];
      nb[3 * v] = bn[3 * b]; nb[3 * v + 1] = bn[3 * b + 1]; nb[3 * v + 2] = bn[3 * b + 2];
    };
    const queue: number[] = [];
    for (let v = 0; v < n; v++) {
      const b = body.search(X[3 * v], X[3 * v + 1], X[3 * v + 2], 2);
      if (b >= 0) { onBody(v, b); queue.push(v); }
    }
    // (a point further off, a flared skirt's: walked from its neighbour's nearest, out along the cloth)
    {
      const nbs: number[][] = Array.from({ length: n }, () => []);
      for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) nbs[triAll[3 * t + k]].push(triAll[3 * t + (k + 1) % 3], triAll[3 * t + (k + 2) % 3]);
      let q = 0;
      const out = () => {
        for (; q < queue.length; q++) {
          const v = queue[q];
          for (const u of nbs[v]) if (this.near[u] < 0) { onBody(u, this.near[v]); queue.push(u); }
        }
      };
      out();
      // (and a piece of its own off the body over a thick layer, on to the nearest point within `onto` that has one:
      // the walk goes along a piece's own edges, and a vest's tape over a tucked shirt and a waistband, 6 to 8 cm off
      // the skin, past the search's reach, was given no body, never rode on the cloth under it, and fell to the thighs.
      // Points that found the body are as they were)
      while (queue.length < n) {
        const reached = new Cells(LIVE.onto), before = queue.length;
        for (const v of queue) reached.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
        for (let v = 0; v < n; v++) {
          if (this.near[v] >= 0) continue;
          let best = -1, bd = LIVE.onto;
          reached.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], 1, (u) => { const e = dist(u, v); if (e < bd) { bd = e; best = u; } });
          if (best >= 0) { onBody(v, this.near[best]); queue.push(v); }
        }
        if (queue.length === before) break;
        out();
      }
    }
    // a garment made with a thickness (a closed shell: its inside a few mm under its outside, a rim round each opening):
    // its inside, facing the body, follows the outside over it (one cloth, simulated once)
    const lead = new Int32Array(n).fill(-1), why = new Uint8Array(n);
    this.why = why;
    const adj: Set<number>[] = Array.from({ length: n }, () => new Set());
    for (let e = 0; e < nEdges; e++) { adj[ea[e]].add(eb[e]); adj[eb[e]].add(ea[e]); }
    // (a small piece, a belt loop, a button, a tab: rides on the cloth by it; a 44-point box of 1.5 mm edges simulated
    // on its own shook 2 cm a frame)
    {
      const lo = new Map<number, number[]>();
      for (let v = 0; v < n; v++) {
        const k = piece[v], b = lo.get(k) ?? [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], X[3 * v + j]); b[3 + j] = Math.max(b[3 + j], X[3 * v + j]); }
        lo.set(k, b);
      }
      for (let v = 0; v < n; v++) {
        const b = lo.get(piece[v])!;
        if (!group[v] && Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < LIVE.small) { lead[v] = n; why[v] = 7; }
      }
    }
    // (a piece lying on another, a pocket, a fly, a yoke: sewn on all round, it rides on the cloth it lies on; held by
    // the two or three points near enough to stitch, a jeans' pocket swung on its own. Most of it near a larger piece,
    // the larger pieces first, and none rides on one that rides; panels sewn edge to edge meet only at their seams.
    // Near its surface, not its points: a jeans' seat has points 4 cm apart, and the back pockets' points, 3 mm over
    // it, were mostly over 1.5 cm from any; simulated on their own, they stood 8 cm off the seat in still air)
    {
      const count = new Map<number, number>();
      for (let v = 0; v < n; v++) count.set(piece[v], (count.get(piece[v]) ?? 0) + 1);
      const pieces = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
      const of = new Map<number, number[]>();
      for (let v = 0; v < n; v++) if (!group[v] && Number.isFinite(d[v])) (of.get(piece[v]) ?? of.set(piece[v], []).get(piece[v])!).push(v);
      // (each cloth triangle in every cell its box, `onto` wider, meets: a point's own cell has each it may lie on)
      const cells = new Cells(2 * LIVE.onto), rides = new Set<number>(), q = new Float64Array(4), on2 = LIVE.onto * LIVE.onto;
      const lo = [0, 0, 0], hi = [0, 0, 0];
      for (let t = 0; t < nt; t++) {
        if (!isCloth(t) || !Number.isFinite(d[triAll[3 * t]])) continue;
        const a = 3 * triAll[3 * t], b = 3 * triAll[3 * t + 1], c = 3 * triAll[3 * t + 2];
        for (let j = 0; j < 3; j++) { lo[j] = Math.min(X[a + j], X[b + j], X[c + j]) - LIVE.onto; hi[j] = Math.max(X[a + j], X[b + j], X[c + j]) + LIVE.onto; }
        cells.addBox(t, lo, hi);
      }
      for (const k of pieces.slice(1)) {
        const vs = of.get(k);
        if (!vs || lead[vs[0]] >= 0) continue;
        let on = 0;
        for (const v of vs) {
          const o = 3 * v;
          let hit = false;
          cells.near(X[o], X[o + 1], X[o + 2], 0, (t) => {
            const u = triAll[3 * t];
            if (hit || piece[u] === k || rides.has(piece[u]) || count.get(piece[u])! < vs.length) return;
            closest(X, o, 3 * u, 3 * triAll[3 * t + 1], 3 * triAll[3 * t + 2], q);
            if (q[3] <= on2) hit = true;
          });
          if (hit) on++;
        }
        if (on < LIVE.onShare * vs.length) continue;
        rides.add(k);
        for (const v of vs) { lead[v] = n; why[v] = 8; }
      }
    }
    const cloths = new Cells(LIVE.inside);
    for (let v = 0; v < n; v++) if (!group[v]) cloths.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
    for (let v = 0; v < n; v++) {
      if (group[v] || lead[v] >= 0 || !Number.isFinite(d[v])) continue;
      const o = 3 * v;
      // (facing the body: an inside)
      if (N0[o] * nb[o] + N0[o + 1] * nb[o + 1] + N0[o + 2] * nb[o + 2] >= 0) continue;
      let best = -1, bd = LIVE.inside;
      // (over it: cloth further off the skin, facing out)
      cloths.near(X[o], X[o + 1], X[o + 2], 1, (u) => {
        if (u === v || adj[v].has(u) || piece[u] !== piece[v] || lead[u] >= 0 || !(d[u] > d[v] + 0.0005)) return;
        const dx = X[3 * u] - X[o], dy = X[3 * u + 1] - X[o + 1], dz = X[3 * u + 2] - X[o + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (l < bd && dx * nb[o] + dy * nb[o + 1] + dz * nb[o + 2] >= 0.6 * l && N0[3 * u] * nb[o] + N0[3 * u + 1] * nb[o + 1] + N0[3 * u + 2] * nb[o + 2] > 0) { bd = l; best = u; }
      });
      // (else the shell's other face along its own normal, facing the other way: where the skin under it faces across,
      // not out. Cloth bridging the gap between the calves has an inner calf for its nearest skin: a tight dress
      // lengthened to mid-calf had its outside 2.5 mm straight behind its inside there, at 0.5 of the skin's normal,
      // short of 0.6, and the inside between the calves hung free, held only round the hem's rim, and fell under the hem
      // as a tab 7 cm long; the full-length bodycon's, in front of the shins, kicked forward as a flap)
      if (best < 0) {
        const m = Math.hypot(N0[o], N0[o + 1], N0[o + 2]);
        cloths.near(X[o], X[o + 1], X[o + 2], 1, (u) => {
          if (u === v || adj[v].has(u) || piece[u] !== piece[v] || lead[u] >= 0) return;
          const dx = X[3 * u] - X[o], dy = X[3 * u + 1] - X[o + 1], dz = X[3 * u + 2] - X[o + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (l < bd && -(dx * N0[o] + dy * N0[o + 1] + dz * N0[o + 2]) >= 0.6 * l * m && N0[3 * u] * N0[o] + N0[3 * u + 1] * N0[o + 1] + N0[3 * u + 2] * N0[o + 2] < 0) { bd = l; best = u; }
        });
      }
      if (best >= 0) { lead[v] = best; why[v] = 1; }
    }
    // (a leader that follows: its own leader, out to the outside; none takes a leader that follows already, so no loop)
    for (let v = 0; v < n; v++) { let u = lead[v]; while (u >= 0 && u < n && lead[u] >= 0) u = lead[u]; lead[v] = u; }
    // (a scrap of an inside the search missed, more than half its neighbours following, follows too: peeled from its edge
    // in, a round at a time. Tied to nothing simulated but its own, a midi's hem facing kept four points free, hung by
    // one edge, drifting a millimetre a frame for good)
    {
      const nbs: Set<number>[] = Array.from({ length: n }, () => new Set());
      for (let t = 0; t < nt; t++) if (isCloth(t)) for (let k = 0; k < 3; k++) { const a = triAll[3 * t + k]; nbs[a].add(triAll[3 * t + (k + 1) % 3]); nbs[a].add(triAll[3 * t + (k + 2) % 3]); }
      for (let round = 0; round < 8; round++) {
        const peel: number[] = [];
        for (let v = 0; v < n; v++) {
          if (group[v] || lead[v] >= 0 || !nbs[v].size) continue;
          let f = 0;
          for (const u of nbs[v]) if (lead[u] >= 0) f++;
          if (2 * f > nbs[v].size) peel.push(v);
        }
        if (!peel.length) break;
        for (const v of peel) { lead[v] = n; why[v] = 9; }
      }
    }
    // the cloth simulated is its triangles with no follower; a point in none of them (a shell's rim, its fold tied only
    // to the inside) follows the nearest point that is in one
    const kept = new Uint8Array(n);
    for (let t = 0; t < nt; t++) {
      if (!isCloth(t)) continue;
      const a = triAll[3 * t], b = triAll[3 * t + 1], cc = triAll[3 * t + 2];
      if (lead[a] < 0 && lead[b] < 0 && lead[cc] < 0) kept[a] = kept[b] = kept[cc] = 1;
    }
    {
      const into = new Cells(0.02);
      for (let v = 0; v < n; v++) if (kept[v]) into.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
      for (let v = 0; v < n; v++) {
        if (group[v] || kept[v] || lead[v] >= 0) continue;
        let best = -1, bd = Infinity;
        for (let r = 1; r <= 4 && best < 0; r++) into.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], r, (u) => { const du = dist(u, v); if (du < bd) { bd = du; best = u; } });
        lead[v] = best;
        if (best >= 0) why[v] = 2;
      }
    }
    // a point far lighter than the cloth about it (a rim's fold, a sliver: a third of a few thin triangles) follows the
    // nearest that isn't: tied to points ten times its weight by edges a few mm long, it was thrown about (a jeans
    // hem's fold jumped 5 cm a frame)
    if (LIVE.light > 0) {
      const own = new Float64Array(n);
      for (let t = 0; t < nt; t++) {
        if (!isCloth(t)) continue;
        const a = triAll[3 * t], b = triAll[3 * t + 1], cc = triAll[3 * t + 2];
        if (lead[a] < 0 && lead[b] < 0 && lead[cc] < 0) { own[a] += area[t] / 3; own[b] += area[t] / 3; own[cc] += area[t] / 3; }
      }
      const ms: number[] = [];
      for (let v = 0; v < n; v++) if (!group[v] && lead[v] < 0 && own[v] > 0) ms.push(own[v]);
      const light = LIVE.light * quantile(ms, 0.5);
      const heavy = new Cells(0.02);
      for (let v = 0; v < n; v++) if (!group[v] && lead[v] < 0 && own[v] >= light) heavy.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
      for (let v = 0; v < n; v++) {
        if (group[v] || lead[v] >= 0 || own[v] >= light) continue;
        let best = -1, bd = Infinity;
        for (let r = 1; r <= 4 && best < 0; r++) heavy.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], r, (u) => { const du = dist(u, v); if (du < bd) { bd = du; best = u; } });
        if (best >= 0) { lead[v] = best; why[v] = 3; }
      }
    }
    // (worn on the leg itself, a sock: carried by it, not by the cloth it lies on. Riding on the field trousers' hem, its
    // foot swung out of the boot with the hem in a stride)
    const worn = new Uint8Array(n);
    if (s.worn && s.carry?.shoes !== false) for (const r of s.worn) if (!group[of[r]]) { worn[of[r]] = 1; lead[of[r]] = -1; }
    const outer = (v: number) => !group[v] && lead[v] < 0;
    const near0: number[] = [];
    for (let v = 0; v < n; v++) if (outer(v) && !worn[v] && Number.isFinite(d[v]) && d[v] > -0.01) near0.push(d[v]);
    const dLow = Math.max(0, quantile(near0, 0.05));
    // the graph along the cloth (its edges and stitches), for lengths out from a set
    const ne = ea.length;
    const nbrStart = new Int32Array(n + 1);
    for (let e = 0; e < ne; e++) { nbrStart[ea[e] + 1]++; nbrStart[eb[e] + 1]++; }
    for (let v = 0; v < n; v++) nbrStart[v + 1] += nbrStart[v];
    const nbr = new Int32Array(nbrStart[n]), nlen = new Float64Array(nbrStart[n]), nf = nbrStart.slice(0, n);
    for (let e = 0; e < ne; e++) {
      const a = ea[e], b = eb[e], l = dist(a, b);
      nlen[nf[a]] = l; nbr[nf[a]++] = b; nlen[nf[b]] = l; nbr[nf[b]++] = a;
    }
    const along = (from: Iterable<number>, limit = Infinity) => {
      const D = new Float64Array(n).fill(Infinity), src = new Int32Array(n).fill(-1), back = new Int32Array(n).fill(-1), heap = new Heap(n);
      for (const v of from) { D[v] = 0; src[v] = v; heap.push(0, v); }
      while (heap.size) {
        const [dv, v] = heap.pop();
        if (dv > D[v] || dv > limit) continue;
        for (let i = nbrStart[v]; i < nbrStart[v + 1]; i++) {
          const u = nbr[i], nd = dv + nlen[i];
          if (nd < D[u]) { D[u] = nd; src[u] = src[v]; back[u] = v; heap.push(nd, u); }
        }
      }
      return { D, src, back };
    };
    // carried: the support opening's band where it sits on the body, and wherever it rests on skin that faces up
    const pinned = new Uint8Array(n), sup = new Set<number>();
    // (a point that follows, a rigid group's, an inside's, as the nearest outer cloth: an opening on a piece that rides,
    // a jeans' waistband on the top of its legs, is carried by the cloth under it; a pin by hand on a button, by the
    // cloth it is sewn to)
    const outs = new Cells(LIVE.onto);
    for (let v = 0; v < n; v++) if (outer(v)) outs.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]);
    const outerOf = (v: number): number => {
      if (outer(v)) return v;
      let best = -1, bd = Infinity;
      outs.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], 2, (u) => { const du = dist(u, v); if (du < bd) { bd = du; best = u; } });
      return best;
    };
    for (const r of s.support) { const v = outerOf(of[r]); if (v >= 0) sup.add(v); }
    if (sup.size && s.carry?.opening !== false) {
      const { D } = along(sup, LIVE.band);
      // (from the band's own nearest, where that is farther out than the garment's: a waist over a tucked shirt lies off
      // the skin all round, and measured from the trousers' own nearest one point in 1,257 was held, the waist slid and
      // one hem came down 2 cm (the police field trousers on a man, 2 Dec))
      const band = (v: number): boolean => outer(v) && D[v] <= LIVE.band && d[v] > -0.01;
      const off: number[] = [];
      for (let v = 0; v < n; v++) if (band(v) && Number.isFinite(d[v])) off.push(d[v]);
      const near = Math.max(dLow, quantile(off, 0.05)) + LIVE.bandNear;
      for (let v = 0; v < n; v++) if (band(v) && d[v] <= near) pinned[v] = 1;
      // (an interfaced band there, carried whole: a piece other than the largest that meets the support (within
      // `stitch` twice) and lies all within `collar` of it, a shirt's collar stand, a jeans' waistband. A stand held only
      // where it is near the skin sagged 2.3 cm under the chin in still air, and the collar's leaves riding on it
      // crumpled into shards. By distance, not by its stitches: the support's nearest other piece may be one riding on
      // it, a placket)
      const cnt = new Map<number, number>();
      for (let v = 0; v < n; v++) cnt.set(piece[v], (cnt.get(piece[v]) ?? 0) + 1);
      let biggest = -1, most = 0;
      for (const [k, c] of cnt) if (c > most) { most = c; biggest = k; }
      const S = [...sup], meets = new Map<number, number>(), reach = new Map<number, number>();
      for (let v = 0; v < n; v++) {
        if (!outer(v) || piece[v] === biggest) continue;
        let m = Infinity;
        for (const u of S) m = Math.min(m, dist(u, v));
        meets.set(piece[v], Math.min(meets.get(piece[v]) ?? Infinity, m));
        reach.set(piece[v], Math.max(reach.get(piece[v]) ?? 0, m));
      }
      for (let v = 0; v < n; v++) if (outer(v) && (meets.get(piece[v]) ?? Infinity) <= 2 * LIVE.stitch && (reach.get(piece[v]) ?? Infinity) <= LIVE.collar) pinned[v] = 1;
    }
    if (s.carry?.rest !== false) for (let v = 0; v < n; v++) if (outer(v) && d[v] > -0.01 && d[v] <= dLow + LIVE.rest && nb[3 * v + 1] >= LIVE.up) pinned[v] = 1;
    // (resting on a worn shoe, snug on the leg: carried by the shoe, as the support by the body. The shoes are neither
    // simulated nor met, and the police field trousers' hem, fitted over the boots' shafts, rode up the shin in a
    // stride and stood off it in a cone, the shin bare above the boot (Kobina, 28 Nov: "fix the hem"))
    if (s.shod && s.carry?.shoes !== false) for (const r of s.shod) { const v = outerOf(of[r]); if (v >= 0 && d[v] > -0.01 && d[v] <= LIVE.shod) pinned[v] = 1; }
    // (a sock worn over the hem holds it to the leg: every point of the cloth under its cuff)
    if (s.worn && s.carry?.shoes !== false) {
      for (let v = 0; v < n; v++) {
        if (worn[v]) pinned[v] = 1;
        else if (outer(v) && d[v] > -0.01 && d[v] <= LIVE.shod) {
          let on = false;
          outs.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], 1, (u) => { if (worn[u] && dist(u, v) <= LIVE.onto) on = true; });
          if (on) pinned[v] = 1;
        }
      }
    }
    // (by hand: the unpinned freed, the pinned carried)
    if (s.unpins) for (const r of s.unpins) { const v = outerOf(of[r]); if (v >= 0) pinned[v] = 0; }
    if (s.pins) for (const r of s.pins) { const v = outerOf(of[r]); if (v >= 0) pinned[v] = 1; }
    // (nothing carried: the support opening whole, else the points nearest the skin)
    if (!pinned.some((p) => p)) {
      if (sup.size) for (const v of sup) { if (outer(v)) pinned[v] = 1; }
      else for (let v = 0; v < n; v++) if (outer(v) && d[v] <= dLow + 0.002) pinned[v] = 1;
    }
    this.pinned = pinned;
    // (the graph along the kept cloth: a piece of it joined to nothing carried hangs from nothing, and follows)
    {
      const par = Int32Array.from({ length: n }, (_, i) => i);
      const fd = (i: number): number => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
      for (let e = 0; e < ne; e++) if (outer(ea[e]) && outer(eb[e])) { const ra = fd(ea[e]), rb = fd(eb[e]); if (ra !== rb) par[ra] = rb; }
      const held = new Uint8Array(n);
      for (let v = 0; v < n; v++) if (pinned[v] && outer(v)) held[fd(v)] = 1;
      for (let v = 0; v < n; v++) if (outer(v) && !held[fd(v)]) { lead[v] = n; why[v] = 4; } // (marked: given a leader below)
    }
    // tethers and the envelope: the length along the cloth to the nearest carried point
    const carried: number[] = [];
    for (let v = 0; v < n; v++) if (pinned[v]) carried.push(v);
    const { D, src, back } = along(carried);
    this.anchor = src; this.tlen = D; this.tnow = Float64Array.from(D);
    this.env = new Float64Array(n);
    for (let v = 0; v < n; v++) this.env[v] = Math.min(LIVE.envMax, LIVE.env * D[v]);
    // followers: a shell's inside, the rigid groups and the cloth nothing carries ride on the nearest triangle of the
    // cloth simulated, where it is on it and how far off it along its normal, as the skinned garment has them (tied
    // to one point and turned with it, neighbours tied to points apart drew apart: an artist's hoodie came to shreds)
    for (let v = 0; v < n; v++) {
      if (group[v] && lead[v] < 0) { lead[v] = n; why[v] = 5; }
      else if (outer(v) && !Number.isFinite(D[v])) { lead[v] = n; why[v] = 4; }
    }
    const keptT: number[] = [];
    for (let t = 0; t < nt; t++) {
      if (!isCloth(t)) continue;
      const a = triAll[3 * t], b = triAll[3 * t + 1], cc = triAll[3 * t + 2];
      if (lead[a] < 0 && lead[b] < 0 && lead[cc] < 0) keptT.push(a, b, cc);
    }
    const onTri = new Cells(0.03);
    for (let j = 0; j < keptT.length / 3; j++) {
      const a = 3 * keptT[3 * j], b = 3 * keptT[3 * j + 1], cc = 3 * keptT[3 * j + 2];
      onTri.add(j, (X[a] + X[b] + X[cc]) / 3, (X[a + 1] + X[b + 1] + X[cc + 1]) / 3, (X[a + 2] + X[b + 2] + X[cc + 2]) / 3);
    }
    const bindT: number[] = [], bindB: number[] = [], followers: number[] = [], bound = new Int32Array(n).fill(-1), q = new Float64Array(4);
    for (let v = 0; v < n; v++) {
      if (lead[v] < 0) continue;
      // (its own piece's cloth if any is near: a shell's inside rode on a pocket over it, sewn on by six points)
      let best = -1, bd = Infinity, b0 = 0, b1 = 0, b2 = 0;
      for (const own of [true, false]) {
        for (let r = 1, past = 0; r <= (own ? 2 : 8) && past < 2; r++) {
          onTri.near(X[3 * v], X[3 * v + 1], X[3 * v + 2], r, (j) => {
            if (own && piece[keptT[3 * j]] !== piece[v]) return;
            closest(X, 3 * v, 3 * keptT[3 * j], 3 * keptT[3 * j + 1], 3 * keptT[3 * j + 2], q);
            if (q[3] < bd) { bd = q[3]; best = j; b0 = q[0]; b1 = q[1]; b2 = q[2]; }
          });
          if (best >= 0) past++;
        }
        if (best >= 0) break;
      }
      if (best < 0) { lead[v] = -1; pinned[v] = 1; why[v] = 6; continue; }
      lead[v] = keptT[3 * best]; bound[v] = followers.length; followers.push(v);
      bindT.push(keptT[3 * best], keptT[3 * best + 1], keptT[3 * best + 2]); bindB.push(b0, b1, b2);
    }
    this.lead = lead;
    this.bindT = Int32Array.from(bindT); this.bindB = Float64Array.from(bindB);
    // inverse masses: a third of each cloth triangle's area times the fabric's density, on the free points
    const { rho, bend: c } = clothOf(s);
    this.rho = rho; this.bendLength = c;
    const mass = new Float64Array(n);
    for (let t = 0; t < nt; t++) {
      if (!isCloth(t)) continue;
      for (let k = 0; k < 3; k++) {
        const v = triAll[3 * t + k], m = (area[t] * rho) / 3, f = bound[v];
        if (f < 0) mass[v] += m;
        else for (let j = 0; j < 3; j++) mass[bindT[3 * f + j]] += m * bindB[3 * f + j];
      }
    }
    this.w = new Float64Array(n);
    {
      const ms: number[] = [];
      for (let v = 0; v < n; v++) if (lead[v] < 0 && !pinned[v] && mass[v] > 0) ms.push(mass[v]);
      const least = LIVE.floorMass * quantile(ms, 0.5);
      for (let v = 0; v < n; v++) if (lead[v] < 0 && mass[v] > 0) mass[v] = Math.max(mass[v], least);
    }
    const free: number[] = [];
    for (let v = 0; v < n; v++) {
      if (lead[v] >= 0) continue;
      if (pinned[v] || mass[v] <= 0) continue;
      this.w[v] = 1 / mass[v];
      free.push(v);
    }
    this.free = Int32Array.from(free); this.followers = Int32Array.from(followers);
    const w = this.w;
    // the constraints that move something: stretch at the fitted lengths, bending toward the angles fitted (its
    // compliance from the bending length, B = c³ρg, a hinge's k = B·3|e|²/A as cloth.ts's)
    const B = c ** 3 * rho * LIVE.g;
    const sa: number[] = [], sb: number[] = [], sl: number[] = [], hinges: number[] = [], comp: number[] = [];
    // (none at a follower, an edge or a hinge: it rides on the cloth, placed on it as the cloth moves, and a constraint
    // from it to that cloth chased itself. A hoodie's hood, its inside riding on its outside, turned its hinges by the
    // neck whole turns a second in still air, its cloth 3 cm a frame; tied to it by a share of each edge's correction,
    // the neck shook 2 mm a frame, never still. Every free point hangs from what carries it by free cloth: a piece
    // joined to it only through followers follows)
    // (the cloth's triangles a sewn-on tape's points are bound to: a hinge between two of them is under the tape, and
    // bends as the cloth and the tape together, B the sum of the two. The hinges at its edges too, or a tape twice as
    // stiff, kept a head-on breeze off it altogether, but stiffened the cloth by the armhole enough that a point under
    // the arm, flipping between the arm's skin and the torso's, threw it 35 to 42 mm a frame with the arms up)
    const taped = new Set<number>(), Bt = LIVE.tapeBend ** 3 * LIVE.tapeWeight * LIVE.g, hTape: number[] = [];
    const triKey = (p: number, q: number, r: number) => {
      const lo = Math.min(p, q, r), hi = Math.max(p, q, r), mid = p + q + r - lo - hi;
      return (lo * n + mid) * n + hi;
    };
    if (s.taped?.length) {
      const tape = new Uint8Array(n);
      for (const r of s.taped) tape[of[r]] = 1;
      for (let f = 0; f < followers.length; f++) if (tape[followers[f]]) taped.add(triKey(bindT[3 * f], bindT[3 * f + 1], bindT[3 * f + 2]));
    }
    for (let e = 0; e < ne; e++) {
      const a = ea[e], b = eb[e];
      if (!w[a] && !w[b]) continue;
      if (lead[a] >= 0 || lead[b] >= 0) continue;
      const l = dist(a, b);
      sa.push(a); sb.push(b); sl.push(l);
      if (opp[2 * e] < 0 || opp[2 * e + 1] < 0) continue;
      const h3 = opp[2 * e], h4 = opp[2 * e + 1];
      if (lead[h3] >= 0 || lead[h4] >= 0) continue;
      hinges.push(a, b, h3, h4);
      const under = taped.size > 0 && taped.has(triKey(a, b, h3)) && taped.has(triKey(a, b, h4));
      hTape.push(under ? 1 : 0);
      comp.push(Math.max(1e-12, eA[e]) / ((under ? B + Bt : B) * 3 * l * l));
    }
    this.ea = Int32Array.from(sa); this.eb = Int32Array.from(sb); this.el0 = Float64Array.from(sl); this.el = Float64Array.from(sl);
    this.hi = Int32Array.from(hinges); this.hc = Float64Array.from(comp); this.hTape = Uint8Array.from(hTape);
    this.h0 = new Float64Array(this.hc.length); this.lam = new Float64Array(this.hc.length);
    for (let j = 0; j < this.hc.length; j++) this.h0[j] = dihedral(X, this.hi[4 * j], this.hi[4 * j + 1], this.hi[4 * j + 2], this.hi[4 * j + 3]);
    // struts: each free point near the skin to the points LIVE.strutAt back along its way to what carries it, where the
    // cloth between turns less than strutTurn (its normals as fitted)
    {
      const ua: number[] = [], ub: number[] = [], ul: number[] = [], seen = new Set<number>(), ct = Math.cos(LIVE.strutTurn);
      const nl = (v: number) => Math.hypot(N0[3 * v], N0[3 * v + 1], N0[3 * v + 2]) || 1;
      const flat = (v: number, u: number): boolean => {
        const o = 3 * v, lv = nl(v);
        for (let q = back[v]; ; q = back[q]) {
          const k = 3 * q;
          if ((N0[o] * N0[k] + N0[o + 1] * N0[k + 1] + N0[o + 2] * N0[k + 2]) / (lv * nl(q)) < ct) return false;
          if (q === u) return true;
        }
      };
      for (const v of free) {
        if (!Number.isFinite(D[v]) || !(d[v] < LIVE.loose)) continue;
        for (const at of LIVE.strutAt) {
          let u = v;
          while (back[u] >= 0 && D[v] - D[u] < at) u = back[u];
          if (u === v || back[v] === u || lead[u] >= 0 || D[v] - D[u] < 0.5 * at || !(d[u] < LIVE.loose || pinned[u])) continue;
          const key = u * n + v;
          if (seen.has(key) || !flat(v, u)) continue;
          seen.add(key); ua.push(u); ub.push(v); ul.push(dist(u, v) * (1 + LIVE.strutSlack));
        }
      }
      this.sta = Int32Array.from(ua); this.stb = Int32Array.from(ub); this.stl0 = Float64Array.from(ul); this.stl = Float64Array.from(ul);
    }
    // the air on the triangles with a free point (the inside's triangles follow)
    const air: number[] = [];
    for (let t = 0; t < nt; t++) {
      const a = triAll[3 * t], b = triAll[3 * t + 1], cc = triAll[3 * t + 2];
      if (isCloth(t) && (w[a] || w[b] || w[cc])) air.push(a, b, cc);
    }
    this.airTri = Int32Array.from(air);
    this.keptTri = Int32Array.from(keptT);
    this.nNow = new Float64Array(3 * n); this.nGuide = new Float64Array(3 * n);
    {
      const on = new Uint8Array(n);
      for (const v of bindT) on[v] = 1;
      const rt: number[] = [], rd: number[] = [];
      for (let j = 0; j < keptT.length; j += 3) if (on[keptT[j]] || on[keptT[j + 1]] || on[keptT[j + 2]]) rt.push(keptT[j], keptT[j + 1], keptT[j + 2]);
      for (let v = 0; v < n; v++) if (on[v]) rd.push(v);
      this.ridTri = Int32Array.from(rt); this.ridden = Int32Array.from(rd);
    }
    this.local = new Float64Array(3 * followers.length);
    this.windAt = new Float64Array(air.length);
    // the clearance: no nearer the skin than fitted, nor than the garment's own layer
    this.clear = new Float64Array(n);
    this.ceil = new Float64Array(n).fill(Infinity);
    for (let v = 0; v < n; v++) this.clear[v] = Math.max(LIVE.min, Math.min(Number.isFinite(d[v]) ? d[v] : dLow, dLow + LIVE.layer));
    // (cloth lying on another piece of it, a pocket on its panel: as far over that piece's clearance as it lies over it;
    // pushed to the same place as the panel, the stitches between them fought the push and the pocket shook)
    {
      const cells = new Cells(LIVE.inside), order: number[] = [];
      for (let v = 0; v < n; v++) if (lead[v] < 0 && Number.isFinite(d[v])) { cells.add(v, X[3 * v], X[3 * v + 1], X[3 * v + 2]); order.push(v); }
      order.sort((a, b) => d[a] - d[b]);
      for (const v of order) {
        const o = 3 * v;
        let lift = 0;
        cells.near(X[o], X[o + 1], X[o + 2], 1, (u) => {
          if (piece[u] === piece[v] || !(d[u] < d[v] - 0.0005)) return;
          const dx = X[o] - X[3 * u], dy = X[o + 1] - X[3 * u + 1], dz = X[o + 2] - X[3 * u + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (l > LIVE.inside || dx * nb[o] + dy * nb[o + 1] + dz * nb[o + 2] < 0.6 * l) return;
          lift = Math.max(lift, this.clear[u] + d[v] - d[u]);
        });
        if (lift > this.clear[v]) this.clear[v] = Math.min(d[v], lift);
      }
    }
    this.restD = d;
    this.restN = nb;
    this.carry = new Float64Array(n);
    this.carryNow = new Float64Array(n);
    for (let v = 0; v < n; v++) {
      const q = Number.isFinite(d[v]) ? (LIVE.loose - d[v]) / (LIVE.loose - LIVE.snug) : 0;
      this.carry[v] = LIVE.follow * Math.min(1, Math.max(0, q));
    }
    this.arm = new Uint8Array(n);
    if (body.part) for (let v = 0; v < n; v++) { const b = this.near[v], pt = b >= 0 ? body.part[b] : 255; this.arm[v] = UPPER_ARM.includes(pt) || FOREARM.includes(pt) || HAND.includes(pt) ? 1 : 0; }
    this.x = Float64Array.from(X); this.prev = Float64Array.from(X); this.v = new Float64Array(3 * n);
    this.g0 = Float64Array.from(X); this.g1 = Float64Array.from(X); this.gs = Float64Array.from(X);
    this.frameGuide();
    this.plane = new Float64Array(9 * n); this.has = new Uint8Array(n);
    this.accel = new Float64Array(3 * n); this.start = new Float64Array(3 * n);
  }

  /** the points simulated, and the share carried (a check's) */
  get freeCount(): number { return this.free.length; }

  /** its stiffness and weight changed while it moves (the Garment tab's Physics): its masses and its bending scaled by
   *  the change, nothing made again (the bending's compliance goes as 1 / c³ρ, the inverse masses as 1 / ρ) */
  tune(c: LiveCloth): void {
    const { rho, bend } = clothOf(c);
    if (Math.abs(rho - this.rho) < 1e-9 && Math.abs(bend - this.bendLength) < 1e-12) return;
    const kw = this.rho / rho, kb = (this.bendLength ** 3 * this.rho) / (bend ** 3 * rho);
    for (let v = 0; v < this.n; v++) this.w[v] *= kw;
    // (a hinge under a tape: the tape's own bending unchanged, B + Bt)
    const B0 = this.bendLength ** 3 * this.rho * LIVE.g, B1 = bend ** 3 * rho * LIVE.g, Bt = LIVE.tapeBend ** 3 * LIVE.tapeWeight * LIVE.g, kt = (B0 + Bt) / (B1 + Bt);
    for (let j = 0; j < this.hc.length; j++) this.hc[j] *= this.hTape[j] ? kt : kb;
    this.rho = rho; this.bendLength = bend;
    this.quiet = 0;
    this.calm = 0;
  }
  /** the carried points as render vertices (each one's first), for the editor to show its pins */
  carriedRender(): Uint32Array {
    const out: number[] = [];
    for (let v = 0; v < this.n; v++) if (this.pinned[v] && this.lead[v] < 0) out.push(this.first[v]);
    return Uint32Array.from(out);
  }
  carriedShare(): number { let k = 0; for (let v = 0; v < this.n; v++) k += this.pinned[v] && this.lead[v] < 0 ? 1 : 0; return k / this.n; }

  /** where the fit puts the garment now (its render positions, posed or at rest): the carried points go there over the
   *  next frame, the envelope follows it */
  setGuide(render: ArrayLike<number>): void {
    const g1 = this.g1;
    let most = 0;
    for (let c = 0; c < this.n; c++) {
      const r = this.first[c], o = 3 * c, x = render[3 * r], y = render[3 * r + 1], z = render[3 * r + 2];
      most = Math.max(most, Math.abs(x - g1[o]), Math.abs(y - g1[o + 1]), Math.abs(z - g1[o + 2]));
      g1[o] = x; g1[o + 1] = y; g1[o + 2] = z;
    }
    this.lengthsNow();
    // (the same place again: the cloth left asleep, LIVE.samePose)
    if (most <= LIVE.samePose) return;
    this.quiet = 0;
    this.calm = 0;
  }

  /** each edge's length and tether's now: as fitted, or the skinned garment's where it is longer, by as much as the
   *  cloth is snug there (`give` of it at most); each strut's, the skinned garment's wherever that is longer (the pose's
   *  own stretch is the edges' to hold) */
  private lengthsNow(): void {
    const g = this.g1, A = this.ea, B = this.eb, L0 = this.el0, L = this.el, cr = this.carry, k = LIVE.give / Math.max(1e-9, LIVE.follow);
    for (let e = 0; e < A.length; e++) {
      const s = Math.min(cr[A[e]], cr[B[e]]) * k;
      if (s <= 0) { L[e] = L0[e]; continue; }
      const a = 3 * A[e], b = 3 * B[e], l = Math.sqrt((g[a] - g[b]) ** 2 + (g[a + 1] - g[b + 1]) ** 2 + (g[a + 2] - g[b + 2]) ** 2);
      L[e] = Math.min(Math.max(l, L0[e]), L0[e] * (1 + s));
    }
    const F = this.free, T0 = this.tlen, T = this.tnow, an = this.anchor;
    for (let i = 0; i < F.length; i++) {
      const v = F[i], a = an[v], s = cr[v] * k;
      if (a < 0 || s <= 0) { T[v] = T0[v]; continue; }
      const o = 3 * v, q = 3 * a, l = Math.sqrt((g[o] - g[q]) ** 2 + (g[o + 1] - g[q + 1]) ** 2 + (g[o + 2] - g[q + 2]) ** 2);
      T[v] = Math.min(Math.max(l, T0[v]), T0[v] * (1 + s));
    }
    const SA = this.sta, SB = this.stb, S0 = this.stl0, S = this.stl, sk = 1 + LIVE.strutSlack;
    for (let j = 0; j < SA.length; j++) {
      const a = 3 * SA[j], b = 3 * SB[j], l = Math.sqrt((g[a] - g[b]) ** 2 + (g[a + 1] - g[b + 1]) ** 2 + (g[a + 2] - g[b + 2]) ** 2) * sk;
      S[j] = l > S0[j] ? l : S0[j];
    }
  }

  /** back to the skinned garment, still */
  reset(): void { this.x.set(this.g1); this.prev.set(this.g1); this.g0.set(this.g1); this.gs.set(this.g1); this.v.fill(0); this.quiet = 0; this.calm = 0; }

  /** a frame of `dt` seconds in `air`, colliding with `body`; `t0`..`t1` the share of the move from the last pose to
   *  this one it covers (a slow frame stepped in parts: each part a share of the move, where the whole move in its
   *  first part had the shin through a jeans' hem at 30 frames a second) */
  step(dt: number, air: LiveAir, body: BodyCollider, t0 = 0, t1 = 1): void {
    const n = this.n, x = this.x, prev = this.prev, vel = this.v, w = this.w, F = this.free, nf = F.length;
    const ns = LIVE.substeps, h = dt / ns, span = t1 - t0;
    this.start.set(x);
    this.windField(air);
    const g0 = this.g0, g1 = this.g1, gs = this.gs, acc = this.accel, pinned = this.pinned;
    // (settling: still air, nothing posed or tuned for a while, the velocity kept a second goes down: LIVE.settleAfter)
    const moving = air.wind.some((u) => u !== 0) || !!air.accel?.some((u) => u !== 0);
    this.calm = moving ? 0 : this.calm + dt;
    const settle = Math.min(1, Math.max(0, (this.calm - LIVE.settleAfter) / LIVE.settleOver));
    // (settled for good in still air: no speed kept from one substep to the next, so where two of its rules disagree
    // (its stretch and its bending at a hem, a seam) what one pushes the other pushes back the same substep, and nothing
    // is left over to carry it on: the police trousers' ankle went round 1 mm a frame for good, four frames a round)
    const keep = settle >= 1 ? 0 : (LIVE.keep ** (1 - settle) * LIVE.settleKeep ** settle) ** h, cr = this.carryNow;
    {
      // (the move to the pose a 60th of a second: the frame's time is this part's over its share)
      const c0 = this.carry, j0 = LIVE.jumpFrom, jw = Math.max(1e-6, LIVE.jumpTo - LIVE.jumpFrom), per = span / Math.max(1e-6, 60 * dt);
      for (let i = 0; i < nf; i++) {
        const v = F[i], o = 3 * v, m = per * Math.sqrt((g1[o] - g0[o]) ** 2 + (g1[o + 1] - g0[o + 1]) ** 2 + (g1[o + 2] - g0[o + 2]) ** 2);
        cr[v] = m > j0 ? Math.max(c0[v], Math.min(1, (m - j0) / jw)) : c0[v];
      }
    }
    this.planes(body);
    const ax = air.accel?.[0] ?? 0, ay = (air.accel?.[1] ?? 0) - LIVE.g, az = air.accel?.[2] ?? 0;
    for (let s = 1; s <= ns; s++) {
      const t = t0 + (span * s) / ns;
      for (let v = 0; v < n; v++) {
        if (!pinned[v]) continue;
        const o = 3 * v;
        gs[o] = g0[o] + (g1[o] - g0[o]) * t; gs[o + 1] = g0[o + 1] + (g1[o + 1] - g0[o + 1]) * t; gs[o + 2] = g0[o + 2] + (g1[o + 2] - g0[o + 2]) * t;
        x[o] = gs[o]; x[o + 1] = gs[o + 1]; x[o + 2] = gs[o + 2];
      }
      // (the envelope's middle: the skinned garment's place for the free points too; each free point carried `follow`
      // of the skinned garment's move there, with no speed from it: the cloth simulates what is left, so a stride
      // swings a hem without the leg passing through it)
      for (let i = 0; i < nf; i++) {
        const o = 3 * F[i];
        const nx = g0[o] + (g1[o] - g0[o]) * t, ny = g0[o + 1] + (g1[o + 1] - g0[o + 1]) * t, nz = g0[o + 2] + (g1[o + 2] - g0[o + 2]) * t;
        const fl = cr[F[i]];
        x[o] += fl * (nx - gs[o]); x[o + 1] += fl * (ny - gs[o + 1]); x[o + 2] += fl * (nz - gs[o + 2]);
        gs[o] = nx; gs[o + 1] = ny; gs[o + 2] = nz;
      }
      if (s % 2 === 1) this.air();
      for (let i = 0; i < nf; i++) {
        const o = 3 * F[i];
        prev[o] = x[o]; prev[o + 1] = x[o + 1]; prev[o + 2] = x[o + 2];
        vel[o] += h * (ax + acc[o]); vel[o + 1] += h * (ay + acc[o + 1]); vel[o + 2] += h * (az + acc[o + 2]);
        x[o] += h * vel[o]; x[o + 1] += h * vel[o + 1]; x[o + 2] += h * vel[o + 2];
      }
      const floorAt = body.floorWas + (body.floor - body.floorWas) * t + LIVE.floorGap;
      // (the body met between the passes too, with no friction: a ring of cloth pushed apart by what passes through it,
      // a hem on a foot, is drawn up to where it fits, not held open)
      // (forward, back, forward, the same every substep. Begun the other way each substep, where its stretch and its
      // bending disagree the two orders met them halfway in two places, and the cloth went from one to the other and
      // back for good: a maxi's hem 2 to 4 mm a frame in still air, never asleep)
      for (let k = 0; k < LIVE.passes; k++) { this.stretch(k % 2 === 1); if (LIVE.between && k < LIVE.passes - 1) this.collide(floorAt, t, span / ns, false); }
      // (each substep: bent every other one, a correction made over two substeps was taken as one substep's speed, twice
      // what it should be, and a hoodie's hood never came to rest)
      this.bend(h);
      this.tether();
      this.collide(floorAt, t, span / ns, true);
      for (let i = 0; i < nf; i++) {
        const v = F[i], o = 3 * v;
        const k = (this.has[v] === 2 ? 0.99 * keep : keep) / h;
        let vx = (x[o] - prev[o]) * k, vy = (x[o + 1] - prev[o + 1]) * k, vz = (x[o + 2] - prev[o + 2]) * k;
        const sp = vx * vx + vy * vy + vz * vz;
        if (sp > LIVE.speed * LIVE.speed) { const q = LIVE.speed / Math.sqrt(sp); vx *= q; vy *= q; vz *= q; }
        vel[o] = vx; vel[o + 1] = vy; vel[o + 2] = vz;
      }
    }
    if (t1 >= 1) g0.set(g1);
    this.place();
    // (the simulated points' move: the followers are placed on them, still when they are. A follower 5 mm off a free
    // triangle a hoodie's neck turned over and back went 10 mm one way and back every half second, never asleep)
    let most = 0, over = 0, counted = 0;
    const s0 = this.start, st2 = LIVE.still * LIVE.still, lead = this.lead;
    for (let v = 0; v < n; v++) {
      if (lead[v] >= 0) continue;
      const i = 3 * v, dd2 = (x[i] - s0[i]) ** 2 + (x[i + 1] - s0[i + 1]) ** 2 + (x[i + 2] - s0[i + 2]) ** 2;
      counted++;
      if (dd2 > most) most = dd2;
      if (dd2 > st2) over++;
    }
    this.moved = Math.sqrt(most);
    // (settled for good, a few points trembling don't keep it awake: LIVE.restless)
    const settled = this.calm >= LIVE.settleAfter + LIVE.settleOver && over <= LIVE.restless * counted && this.moved < LIVE.stillMost;
    this.quiet = this.moved < LIVE.still || settled ? this.quiet + 1 : 0;
    // (still air, nothing moving it for a while: asleep, whatever trembles: LIVE.sleepAfter)
    if (this.calm >= LIVE.sleepAfter) this.quiet = Math.max(this.quiet, QUIET + 1);
  }

  /** the followers, each on its triangle where the fit has it on its triangle, in its frame (the normal smoothed over
   *  the triangle's points, one edge across): a shell's inside kept under its outside through a fold. Once a frame:
   *  nothing simulated is tied to them */
  private place(): void {
    const x = this.x, Fo = this.followers, BT = this.bindT, BB = this.bindB, N1 = this.nNow, fr = this.fr, L = this.local;
    normalsAt(x, this.ridTri, this.ridden, N1);
    for (let i = 0; i < Fo.length; i++) {
      const o = 3 * Fo[i], l0 = L[3 * i], l1 = L[3 * i + 1], l2 = L[3 * i + 2];
      frameOn(x, N1, 3 * BT[3 * i], 3 * BT[3 * i + 1], 3 * BT[3 * i + 2], BB[3 * i], BB[3 * i + 1], BB[3 * i + 2], fr, 0);
      for (let k = 0; k < 3; k++) x[o + k] = fr[k] + l0 * fr[3 + k] + l1 * fr[6 + k] + l2 * fr[9 + k];
    }
  }

  /** each follower's place in its triangle's frame as fitted (once: taken again from each pose's skinned garment, a
   *  maxi's hem facing, its triangle torn between the legs, was set 11 cm off its outside) */
  private frameGuide(): void {
    const g1 = this.g1, Fo = this.followers, BT = this.bindT, BB = this.bindB, NG = this.nGuide, fr = this.fr, L = this.local;
    normalsAt(g1, this.ridTri, this.ridden, NG);
    for (let i = 0; i < Fo.length; i++) {
      const o = 3 * Fo[i];
      frameOn(g1, NG, 3 * BT[3 * i], 3 * BT[3 * i + 1], 3 * BT[3 * i + 2], BB[3 * i], BB[3 * i + 1], BB[3 * i + 2], fr, 0);
      const ox = g1[o] - fr[0], oy = g1[o + 1] - fr[1], oz = g1[o + 2] - fr[2];
      L[3 * i] = ox * fr[3] + oy * fr[4] + oz * fr[5]; L[3 * i + 1] = ox * fr[6] + oy * fr[7] + oz * fr[8]; L[3 * i + 2] = ox * fr[9] + oy * fr[10] + oz * fr[11];
    }
  }

  /** the body's plane under each free point this frame (its nearest skin vertex at the frame's end to the point carried
   *  there with the skinned garment: walked from last frame's; a slice of the points searched afresh each frame, so a
   *  walk caught in a hollow is put right), moving with the body from where the last step left it */
  private planes(body: BodyCollider): void {
    const F = this.free, nf = F.length, x = this.x, near = this.near, pl = this.plane, bp = body.pos, bn = body.nrm, bw = body.was, R2 = LIVE.reach * LIVE.reach;
    const g0 = this.g0, g1 = this.g1, part = body.part;
    const slice = Math.max(1, Math.ceil(nf / 12)), from = this.robin;
    this.robin = (this.robin + slice) % Math.max(1, nf);
    for (let i = 0; i < nf; i++) {
      const v = F[i], o3 = 3 * v;
      this.has[v] = 0;
      const px = x[o3] + g1[o3] - g0[o3], py = x[o3 + 1] + g1[o3 + 1] - g0[o3 + 1], pz = x[o3 + 2] + g1[o3 + 2] - g0[o3 + 2];
      const was = near[v];
      let b = was;
      if (b < 0 || (i - from + nf) % nf < slice) {
        const s = body.search(px, py, pz, 1);
        if (s >= 0 && (b < 0 || dd(bp, s, px, py, pz) < dd(bp, b, px, py, pz))) b = s;
      }
      if (b < 0) continue;
      b = body.walk(px, py, pz, b);
      // (the last one kept unless this is `stay` nearer: a point resting where two vertices' planes disagree, by an
      // armhole, was pushed by each to where the other was nearest, 1.4 mm one way then back each frame, never still).
      // Across a crease, to a skin facing this one, its clearance more: a sleeve's underside between the arm and the
      // torso, the two skins 15 mm apart, was put 13 mm off the torso, inside the arm, then 13 mm off the arm, inside
      // the torso, 25 mm a frame every third frame for good (Kobina, 28 Nov: the police shirt's sleeves "waver
      // violently"). Kept on one, it sits in the other by no more than its clearance, in the crease
      if (was >= 0 && b !== was) {
        const facing = bn[3 * was] * bn[3 * b] + bn[3 * was + 1] * bn[3 * b + 1] + bn[3 * was + 2] * bn[3 * b + 2] < LIVE.facing;
        if (Math.sqrt(dd(bp, was, px, py, pz)) - Math.sqrt(dd(bp, b, px, py, pz)) < LIVE.stay + (facing ? this.clear[v] : 0)) b = was;
      }
      // (astray from the skinned garment, on a skin facing away from the one under it there: the limb has come through
      // the cloth, and its far side's plane met it as in front. A run's shin went through the police trousers' front
      // and the cloth stayed behind the calf, the shin bare in every pose after (Kobina, 28 Nov: "fix the hem"). The
      // skinned garment's side taken: the point is behind it, and put back (collide))
      const gx = g1[o3], gy = g1[o3 + 1], gz = g1[o3 + 2];
      let astray = false;
      if (this.carry[v] >= LIVE.guided * LIVE.follow && (px - gx) ** 2 + (py - gy) ** 2 + (pz - gz) ** 2 > LIVE.astray * LIVE.astray) {
        const bg = body.walk(gx, gy, gz, b);
        if (bg >= 0 && bn[3 * b] * bn[3 * bg] + bn[3 * b + 1] * bn[3 * bg + 1] + bn[3 * b + 2] * bn[3 * bg + 2] < 0) { b = bg; astray = true; }
      }
      near[v] = b;
      if (!astray && dd(bp, b, px, py, pz) > R2) continue;
      if (part) { const pt = part[b]; if (pt === HAND[0] || pt === HAND[1] || (!this.arm[v] && (pt === FOREARM[0] || pt === FOREARM[1] || pt === UPPER_ARM[0] || pt === UPPER_ARM[1]))) continue; }
      const o = 9 * v;
      pl[o] = bw[3 * b]; pl[o + 1] = bw[3 * b + 1]; pl[o + 2] = bw[3 * b + 2];
      pl[o + 3] = bn[3 * b]; pl[o + 4] = bn[3 * b + 1]; pl[o + 5] = bn[3 * b + 2];
      pl[o + 6] = bp[3 * b] - bw[3 * b]; pl[o + 7] = bp[3 * b + 1] - bw[3 * b + 1]; pl[o + 8] = bp[3 * b + 2] - bw[3 * b + 2];
      this.has[v] = 1;
    }
  }

  /** the wind at each triangle this frame: gusts travelling with it, its direction wandering, a little turbulence */
  private windField(a: LiveAir): void {
    const T = this.airTri, W = this.windAt, x = this.x, time = a.time, U = Math.hypot(a.wind[0], a.wind[1], a.wind[2]);
    if (U < 1e-6) { W.fill(0); return; }
    const g = Math.min(1, Math.max(0, a.gust));
    const yaw = g * (0.35 * Math.sin(0.37 * time) + 0.15 * Math.sin(1.13 * time + 1.3)), lift = g * 0.12 * Math.sin(0.71 * time + 0.4);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ux = a.wind[0] / U, uz = a.wind[2] / U;
    const dx = cy * ux - sy * uz, dz = sy * ux + cy * uz, dy = a.wind[1] / U + lift;
    for (let t = 0; t < T.length; t += 3) {
      const A3 = 3 * T[t], B3 = 3 * T[t + 1], C3 = 3 * T[t + 2];
      const cx = (x[A3] + x[B3] + x[C3]) / 3, cyy = (x[A3 + 1] + x[B3 + 1] + x[C3 + 1]) / 3, cz = (x[A3 + 2] + x[B3 + 2] + x[C3 + 2]) / 3;
      const tt = time - (cx * dx + cz * dz) / Math.max(0.5, U);
      const gust = 1 + g * (0.45 * Math.sin(0.9 * tt) + 0.3 * Math.sin(2.3 * tt + 1.7) + 0.15 * Math.sin(5.3 * tt + 0.4));
      const turb = g * 0.35 * Math.sin(9 * cx + 7.1 * tt) * Math.sin(11 * cyy - 5.3 * tt + 0.7 * cz);
      const sp = U * Math.max(0.1, gust + turb);
      W[t] = dx * sp; W[t + 1] = dy * sp + U * g * 0.15 * Math.sin(13 * cz + 6.1 * tt); W[t + 2] = dz * sp;
    }
  }

  /** the air on each triangle (its pressure along the normal, its drag along the cloth: the wind less the triangle's own
   *  velocity), as each free point's acceleration */
  private air(): void {
    const acc = this.accel, x = this.x, vel = this.v, T = this.airTri, W = this.windAt, w = this.w, F = this.free;
    for (let i = 0; i < F.length; i++) { const o = 3 * F[i]; acc[o] = acc[o + 1] = acc[o + 2] = 0; }
    const kn = 0.5 * LIVE.rhoAir * LIVE.cn, kt = 0.5 * LIVE.rhoAir * LIVE.ct;
    for (let t = 0; t < T.length; t += 3) {
      const a0 = T[t], b0 = T[t + 1], c0 = T[t + 2], A3 = 3 * a0, B3 = 3 * b0, C3 = 3 * c0;
      const ux = x[B3] - x[A3], uy = x[B3 + 1] - x[A3 + 1], uz = x[B3 + 2] - x[A3 + 2];
      const vx = x[C3] - x[A3], vy = x[C3 + 1] - x[A3 + 1], vz = x[C3 + 2] - x[A3 + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-14) continue;
      const A = 0.5 * nl;
      nx /= nl; ny /= nl; nz /= nl;
      const rx = W[t] - (vel[A3] + vel[B3] + vel[C3]) / 3, ry = W[t + 1] - (vel[A3 + 1] + vel[B3 + 1] + vel[C3 + 1]) / 3, rz = W[t + 2] - (vel[A3 + 2] + vel[B3 + 2] + vel[C3 + 2]) / 3;
      const vn = rx * nx + ry * ny + rz * nz, fn = kn * A * vn * Math.abs(vn);
      const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz, ft = kt * A * Math.sqrt(tx * tx + ty * ty + tz * tz);
      const fx = (fn * nx + ft * tx) / 3, fy = (fn * ny + ft * ty) / 3, fz = (fn * nz + ft * tz) / 3;
      let iw = w[a0];
      if (iw) { acc[A3] += fx * iw; acc[A3 + 1] += fy * iw; acc[A3 + 2] += fz * iw; }
      iw = w[b0];
      if (iw) { acc[B3] += fx * iw; acc[B3 + 1] += fy * iw; acc[B3 + 2] += fz * iw; }
      iw = w[c0];
      if (iw) { acc[C3] += fx * iw; acc[C3 + 1] += fy * iw; acc[C3 + 2] += fz * iw; }
    }
    // (an acceleration the step can't follow is capped: a light point at an edge in a hard gust)
    const cap = LIVE.airCap;
    for (let i = 0; i < F.length; i++) {
      const o = 3 * F[i], l2 = acc[o] * acc[o] + acc[o + 1] * acc[o + 1] + acc[o + 2] * acc[o + 2];
      if (l2 > cap * cap) { const q = cap / Math.sqrt(l2); acc[o] *= q; acc[o + 1] *= q; acc[o + 2] *= q; }
    }
  }

  /** each edge at its fitted length (a push gives a little more than a pull: cloth buckles), then each strut no longer
   *  than its length; forwards or backwards */
  private stretch(back: boolean): void {
    const x = this.x, w = this.w, A = this.ea, B = this.eb, L = this.el, ne = A.length;
    for (let i = 0; i < ne; i++) {
      const e = back ? ne - 1 - i : i;
      const ia = A[e], ib = B[e], wa = w[ia], wb = w[ib], ws = wa + wb;
      if (!ws) continue;
      const a = 3 * ia, b = 3 * ib;
      const dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dl < 1e-12) continue;
      const C = dl - L[e], k = (C < 0 ? 0.6 * C : C) / ws / dl;
      x[a] -= dx * wa * k; x[a + 1] -= dy * wa * k; x[a + 2] -= dz * wa * k;
      x[b] += dx * wb * k; x[b + 1] += dy * wb * k; x[b + 2] += dz * wb * k;
    }
    const SA = this.sta, SB = this.stb, S = this.stl, ns = SA.length;
    for (let i = 0; i < ns; i++) {
      const j = back ? ns - 1 - i : i;
      const ia = SA[j], ib = SB[j], wa = w[ia], wb = w[ib], ws = wa + wb;
      if (!ws) continue;
      const a = 3 * ia, b = 3 * ib;
      const dx = x[a] - x[b], dy = x[a + 1] - x[b + 1], dz = x[a + 2] - x[b + 2], dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dl <= S[j]) continue;
      const k = (dl - S[j]) / ws / dl;
      x[a] -= dx * wa * k; x[a + 1] -= dy * wa * k; x[a + 2] -= dz * wa * k;
      x[b] += dx * wb * k; x[b + 1] += dy * wb * k; x[b + 2] += dz * wb * k;
    }
  }

  /** XPBD on each hinge's signed dihedral angle toward the angle fitted (cloth.ts's bending, its rest the fit's) */
  private bend(h: number): void {
    const x = this.x, w = this.w, HI = this.hi, HC = this.hc, H0 = this.h0, lam = this.lam, nh = HC.length, ih2 = 1 / (h * h);
    lam.fill(0);
    for (let j = 0; j < nh; j++) {
      const i1 = HI[4 * j], i2 = HI[4 * j + 1], i3 = HI[4 * j + 2], i4 = HI[4 * j + 3];
      const w1 = w[i1], w2 = w[i2], w3 = w[i3], w4 = w[i4];
      const p1 = 3 * i1, p2 = 3 * i2, p3 = 3 * i3, p4 = 3 * i4;
      const ex = x[p2] - x[p1], ey = x[p2 + 1] - x[p1 + 1], ez = x[p2 + 2] - x[p1 + 2], el = Math.sqrt(ex * ex + ey * ey + ez * ez);
      const ax = x[p1] - x[p3], ay = x[p1 + 1] - x[p3 + 1], az = x[p1 + 2] - x[p3 + 2], bx = x[p2] - x[p3], by = x[p2 + 1] - x[p3 + 1], bz = x[p2 + 2] - x[p3 + 2];
      const N1x = ay * bz - az * by, N1y = az * bx - ax * bz, N1z = ax * by - ay * bx;
      const cx = x[p2] - x[p4], cy = x[p2 + 1] - x[p4 + 1], cz = x[p2 + 2] - x[p4 + 2], dx = x[p1] - x[p4], dy = x[p1 + 1] - x[p4 + 1], dz = x[p1 + 2] - x[p4 + 2];
      const N2x = cy * dz - cz * dy, N2y = cz * dx - cx * dz, N2z = cx * dy - cy * dx;
      const q1 = N1x * N1x + N1y * N1y + N1z * N1z, q2 = N2x * N2x + N2y * N2y + N2z * N2z;
      if (el < 1e-12 || q1 < 1e-24 || q2 < 1e-24) continue;
      const r1 = 1 / Math.sqrt(q1), r2 = 1 / Math.sqrt(q2);
      const n1x = N1x * r1, n1y = N1y * r1, n1z = N1z * r1, n2x = N2x * r2, n2y = N2y * r2, n2z = N2z * r2;
      const sn = ((n1y * n2z - n1z * n2y) * ex + (n1z * n2x - n1x * n2z) * ey + (n1x * n2y - n1y * n2x) * ez) / el;
      let C = Math.atan2(sn, n1x * n2x + n1y * n2y + n1z * n2z) - H0[j];
      if (C > Math.PI) C -= 2 * Math.PI; else if (C < -Math.PI) C += 2 * Math.PI;
      if (C > LIVE.bendStep) C = LIVE.bendStep; else if (C < -LIVE.bendStep) C = -LIVE.bendStep;
      const ie = 1 / el;
      const ta = ((x[p3] - x[p2]) * ex + (x[p3 + 1] - x[p2 + 1]) * ey + (x[p3 + 2] - x[p2 + 2]) * ez) * ie;
      const tb = ((x[p4] - x[p2]) * ex + (x[p4 + 1] - x[p2 + 1]) * ey + (x[p4 + 2] - x[p2 + 2]) * ez) * ie;
      const tc = ((x[p3] - x[p1]) * ex + (x[p3 + 1] - x[p1 + 1]) * ey + (x[p3 + 2] - x[p1 + 2]) * ez) * ie;
      const td = ((x[p4] - x[p1]) * ex + (x[p4 + 1] - x[p1 + 1]) * ey + (x[p4 + 2] - x[p1 + 2]) * ez) * ie;
      const m1x = N1x / q1, m1y = N1y / q1, m1z = N1z / q1, m2x = N2x / q2, m2y = N2y / q2, m2z = N2z / q2;
      const g1x = -ta * m1x - tb * m2x, g1y = -ta * m1y - tb * m2y, g1z = -ta * m1z - tb * m2z;
      const g2x = tc * m1x + td * m2x, g2y = tc * m1y + td * m2y, g2z = tc * m1z + td * m2z;
      const g3x = -el * m1x, g3y = -el * m1y, g3z = -el * m1z, g4x = -el * m2x, g4y = -el * m2y, g4z = -el * m2z;
      const alpha = HC[j] * ih2;
      const den = alpha + w1 * (g1x * g1x + g1y * g1y + g1z * g1z) + w2 * (g2x * g2x + g2y * g2y + g2z * g2z) + w3 * (g3x * g3x + g3y * g3y + g3z * g3z) + w4 * (g4x * g4x + g4y * g4y + g4z * g4z);
      if (den < 1e-20) continue;
      const dl = (-C - alpha * lam[j]) / den;
      lam[j] += dl;
      if (w1) { const k = w1 * dl; x[p1] += k * g1x; x[p1 + 1] += k * g1y; x[p1 + 2] += k * g1z; }
      if (w2) { const k = w2 * dl; x[p2] += k * g2x; x[p2 + 1] += k * g2y; x[p2 + 2] += k * g2z; }
      if (w3) { const k = w3 * dl; x[p3] += k * g3x; x[p3 + 1] += k * g3y; x[p3 + 2] += k * g3z; }
      if (w4) { const k = w4 * dl; x[p4] += k * g4x; x[p4 + 1] += k * g4y; x[p4 + 2] += k * g4z; }
    }
  }

  /** each free point within its length along the cloth of what carries it, and within its envelope of the skinned
   *  garment; the moves carried by the previous place too (no speed from them) */
  private tether(): void {
    const F = this.free, x = this.x, prev = this.prev, gs = this.gs, slack = 1 + LIVE.slack;
    for (let i = 0; i < F.length; i++) {
      const v = F[i], o = 3 * v, a = this.anchor[v];
      if (a >= 0) {
        const q3 = 3 * a, dx = x[o] - x[q3], dy = x[o + 1] - x[q3 + 1], dz = x[o + 2] - x[q3 + 2], d2 = dx * dx + dy * dy + dz * dz;
        const lm = this.tnow[v] * slack;
        if (d2 > lm * lm) {
          const q = lm / Math.sqrt(d2), tx = x[q3] + dx * q, ty = x[q3 + 1] + dy * q, tz = x[q3 + 2] + dz * q;
          prev[o] += tx - x[o]; prev[o + 1] += ty - x[o + 1]; prev[o + 2] += tz - x[o + 2];
          x[o] = tx; x[o + 1] = ty; x[o + 2] = tz;
        }
      }
      const r = this.env[v], dx = x[o] - gs[o], dy = x[o + 1] - gs[o + 1], dz = x[o + 2] - gs[o + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r * r) {
        const q = r / Math.sqrt(d2), tx = gs[o] + dx * q, ty = gs[o + 1] + dy * q, tz = gs[o + 2] + dz * q;
        prev[o] += tx - x[o]; prev[o + 1] += ty - x[o + 1]; prev[o + 2] += tz - x[o + 2];
        x[o] = tx; x[o + 1] = ty; x[o + 2] = tz;
      }
    }
  }

  /** the body: out to the clearance along its plane, the slide over the skin since the substep's start held by friction
   *  (the skin's own move this substep taken out, and the point's carried with the skinned garment put back: friction
   *  against the world held a jeans' hem on a swinging shin 15 % short of each move, 11 cm behind it after a stride).
   *  A point more than `behind` behind its plane is taken to be at the wrong one (a foot's sole under a hem: pushed
   *  through the foot it jumped 6 cm a frame) and left. `t`: the substep's end in the frame; `part`: its share of it */
  private collide(floor: number, t: number, part: number, friction: boolean): void {
    const F = this.free, x = this.x, prev = this.prev, pl = this.plane, behind = -LIVE.behind, g0 = this.g0, g1 = this.g1, gs = this.gs, cr = this.carryNow;
    for (let i = 0; i < F.length; i++) {
      const v = F[i], o = 3 * v;
      // (its move this substep less what it was carried: its own)
      const fl = cr[v] * part, cx = fl * (g1[o] - g0[o]), cy = fl * (g1[o + 1] - g0[o + 1]), cz = fl * (g1[o + 2] - g0[o + 2]);
      // the ground (a long hem on the floor), with the skin's friction
      if (x[o + 1] < floor) {
        const depth = floor - x[o + 1], sx = x[o] - prev[o] + cx, sz = x[o + 2] - prev[o + 2] + cz, sl = Math.sqrt(sx * sx + sz * sz);
        x[o + 1] = floor;
        if (friction && sl > 0) { const k = sl < LIVE.muS * depth ? 1 : Math.min(1, (LIVE.muK * depth) / sl); x[o] -= sx * k; x[o + 2] -= sz * k; }
      }
      if (!this.has[v]) continue;
      const q = 9 * v, nx = pl[q + 3], ny = pl[q + 4], nz = pl[q + 5];
      const e = (x[o] - pl[q] - t * pl[q + 6]) * nx + (x[o + 1] - pl[q + 1] - t * pl[q + 7]) * ny + (x[o + 2] - pl[q + 2] - t * pl[q + 8]) * nz;
      const clear = this.clear[v], top = this.ceil[v];
      // (more than `behind` behind its plane where the skinned garment is in front of it: not a wrong plane, but the
      // skin come through it, and left there it stayed in the limb for good. A run's shin and calf went through the
      // police trousers' legs and stood out of them in every pose after, the wave's too, in patches up to 8 cm (Kobina,
      // 28 Nov: "fix the hem"). Put back where the skinned garment has it, still, as a slow frame's jump puts it)
      if (e < behind && this.carry[v] >= LIVE.guided * LIVE.follow) {
        const ge = (gs[o] - pl[q] - t * pl[q + 6]) * nx + (gs[o + 1] - pl[q + 1] - t * pl[q + 7]) * ny + (gs[o + 2] - pl[q + 2] - t * pl[q + 8]) * nz;
        if (ge >= 0) {
          x[o] = prev[o] = gs[o]; x[o + 1] = prev[o + 1] = gs[o + 1]; x[o + 2] = prev[o + 2] = gs[o + 2];
          if (friction) this.has[v] = 2;
          continue;
        }
      }
      // (out to the clearance; or, under another garment, back in to where it was fitted, held there as on the skin: a
      // blouse tucked in a skirt slid up the hip 14 cm in a stride with nothing to hold it)
      if ((e >= clear && e <= top) || e < behind) { if (friction) this.has[v] = 1; continue; }
      const push = e < clear ? clear - e : top - e, depth = Math.abs(push);
      let tx = x[o] + nx * push, ty = x[o + 1] + ny * push, tz = x[o + 2] + nz * push;
      if (!friction) { x[o] = tx; x[o + 1] = ty; x[o + 2] = tz; continue; }
      const mx = tx - prev[o] + cx - part * pl[q + 6], my = ty - prev[o + 1] + cy - part * pl[q + 7], mz = tz - prev[o + 2] + cz - part * pl[q + 8];
      const mn = mx * nx + my * ny + mz * nz;
      const sx = mx - nx * mn, sy = my - ny * mn, sz = mz - nz * mn, sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
      if (sl > 0) { const k = sl < LIVE.muS * depth ? 1 : Math.min(1, (LIVE.muK * depth) / sl); tx -= sx * k; ty -= sy * k; tz -= sz * k; }
      x[o] = tx; x[o + 1] = ty; x[o + 2] = tz;
      this.has[v] = 2;
    }
  }

  /** the cloth now as render positions and normals */
  render(pos: Float32Array, nrm: Float32Array): void {
    const n = this.n, x = this.x, T = this.tri, N = new Float64Array(3 * n);
    for (let t = 0; t < T.length; t += 3) {
      const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
      const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
    }
    const of = this.of;
    for (let r = 0; r < of.length; r++) {
      const o = 3 * of[r], l = Math.sqrt(N[o] * N[o] + N[o + 1] * N[o + 1] + N[o + 2] * N[o + 2]) || 1;
      pos[3 * r] = x[o]; pos[3 * r + 1] = x[o + 1]; pos[3 * r + 2] = x[o + 2];
      nrm[3 * r] = N[o] / l; nrm[3 * r + 1] = N[o + 1] / l; nrm[3 * r + 2] = N[o + 2] / l;
    }
    // (the rigid groups' normals over their own triangles, their render vertices unwelded: their edges as packed)
    const RT = this.rigidTri;
    if (!RT.length) return;
    const M = new Float64Array(3 * of.length);
    for (let t = 0; t < RT.length; t += 3) {
      const a = 3 * RT[t], b = 3 * RT[t + 1], c = 3 * RT[t + 2];
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      M[a] += nx; M[a + 1] += ny; M[a + 2] += nz; M[b] += nx; M[b + 1] += ny; M[b + 2] += nz; M[c] += nx; M[c + 1] += ny; M[c + 2] += nz;
    }
    const rg = this.rigidOf;
    for (let r = 0; r < of.length; r++) {
      if (!rg[r]) continue;
      const o = 3 * r, l = Math.sqrt(M[o] * M[o] + M[o + 1] * M[o + 1] + M[o + 2] * M[o + 2]);
      if (l > 0) { nrm[o] = M[o] / l; nrm[o + 1] = M[o + 1] / l; nrm[o + 2] = M[o + 2] / l; }
    }
  }
}

/** a garment's triangles at rest as places on its cloth (each one's middle, and each edge's): where each is, its distance
 *  off the skin and the skin's normal there, and the points it lies between (3 a place, −1 none) */
function samplesOf(g: LiveGarment, body: BodyCollider): { p: Float64Array; d: Float64Array; nrm: Float64Array; of: Int32Array } {
  const T = g.tri, X = g.x, D = g.restD, bp = body.pos, bn = body.nrm, n = g.n;
  const p: number[] = [], d: number[] = [], nrm: number[] = [], of: number[] = [];
  const at = (x: number, y: number, z: number, a: number, b: number, c: number) => {
    let s = body.search(x, y, z, 2);
    if (s < 0) return;
    s = body.walk(x, y, z, s);
    p.push(x, y, z); nrm.push(bn[3 * s], bn[3 * s + 1], bn[3 * s + 2]); of.push(a, b, c);
    d.push((x - bp[3 * s]) * bn[3 * s] + (y - bp[3 * s + 1]) * bn[3 * s + 1] + (z - bp[3 * s + 2]) * bn[3 * s + 2]);
  };
  const edges = new Set<number>();
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t], b = T[t + 1], c = T[t + 2];
    if (!Number.isFinite(D[a]) || !Number.isFinite(D[b]) || !Number.isFinite(D[c])) continue;
    at((X[3 * a] + X[3 * b] + X[3 * c]) / 3, (X[3 * a + 1] + X[3 * b + 1] + X[3 * c + 1]) / 3, (X[3 * a + 2] + X[3 * b + 2] + X[3 * c + 2]) / 3, a, b, c);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? u * n + v : v * n + u;
      if (edges.has(key)) continue;
      edges.add(key);
      at((X[3 * u] + X[3 * v]) / 2, (X[3 * u + 1] + X[3 * v + 1]) / 2, (X[3 * u + 2] + X[3 * v + 2]) / 2, u, v, -1);
    }
  }
  return { p: Float64Array.from(p), d: Float64Array.from(d), nrm: Float64Array.from(nrm), of: Int32Array.from(of) };
}

/** an outfit's live cloth: its garments (null: one left as fitted), the body they meet, each over the ones under it */
export class LiveOutfit {
  readonly body: BodyCollider;
  readonly garments: (LiveGarment | null)[];

  constructor(specs: (LiveSpec | null)[], body: LiveBodyMesh) {
    this.body = new BodyCollider(body);
    this.garments = specs.map((s) => (s ? new LiveGarment(s, this.body) : null));
    // the layers: where another garment lies under a point (nearer the skin there, as fitted), the point keeps clear of
    // it as well as of the skin (a tee's hem over the jeans' waistband: kept off the skin alone it sank through it)
    const gs = this.garments.filter((g): g is LiveGarment => !!g);
    // (its triangles as well as its points: their middles and their edges', at rest. A coarse level's triangles were
    // 5 cm across a teen's shoulder, a sweatshirt's cloth sparse beside its rib bands; each point held off the tee under
    // it, the flat triangles between them came 5 mm through the tee's rounder shoulder, 27 Nov)
    const samples = new Map(gs.map((g) => [g, samplesOf(g, this.body)] as const));
    for (const a of gs) for (const b of gs) {
      if (a === b) continue;
      // (all of it, what rides on its cloth too: a jeans' waistband and pockets came through a tee's hem; its outermost
      // there, not its nearest point, which may be its shell's inside)
      const under = new Cells(LIVE.over), r2 = LIVE.over * LIVE.over;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let u = 0; u < b.n; u++) {
        if (!Number.isFinite(b.restD[u])) continue;
        under.add(u, b.x[3 * u], b.x[3 * u + 1], b.x[3 * u + 2]);
        for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], b.x[3 * u + j] - LIVE.over); hi[j] = Math.max(hi[j], b.x[3 * u + j] + LIVE.over); }
      }
      /** the farthest off the skin of the other garment's points under a place nearer the skin than `top` (-Infinity:
       *  none). Looked for down the skin's normal to the skin, `over` a step, not round the place alone: a teen's tee hung
       *  2.5 cm off a jeans' fly as fitted, out of its reach, and the cloth sank onto the fly and through its button */
      const highest = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, top: number) => {
        let most = -Infinity;
        const steps = Number.isFinite(top) && top > 0 ? Math.floor(top / LIVE.over) : 0;
        // (none when the way down is nowhere near it: most of a tee is above the jeans)
        const far = steps * LIVE.over, fx = px - nx * far, fy = py - ny * far, fz = pz - nz * far;
        if (Math.max(px, fx) < lo[0] || Math.min(px, fx) > hi[0] || Math.max(py, fy) < lo[1] || Math.min(py, fy) > hi[1] || Math.max(pz, fz) < lo[2] || Math.min(pz, fz) > hi[2]) return most;
        for (let s = 0; s <= steps; s++) {
          const qx = px - nx * s * LIVE.over, qy = py - ny * s * LIVE.over, qz = pz - nz * s * LIVE.over;
          under.near(qx, qy, qz, 1, (u) => {
            if (!(b.restD[u] < top) || b.restD[u] <= most) return;
            if ((b.x[3 * u] - qx) ** 2 + (b.x[3 * u + 1] - qy) ** 2 + (b.x[3 * u + 2] - qz) ** 2 <= r2) most = b.restD[u];
          });
        }
        return most;
      };
      // each point may come in to `gap` off it, and its triangles beside it no nearer than that either: it comes in no
      // more than the least room there is at it and at them
      const room = new Float64Array(a.n).fill(Infinity);
      for (let v = 0; v < a.n; v++) {
        if (!a.w[v]) continue;
        const most = highest(a.x[3 * v], a.x[3 * v + 1], a.x[3 * v + 2], a.restN[3 * v], a.restN[3 * v + 1], a.restN[3 * v + 2], a.restD[v] - 0.001);
        if (most > -Infinity) room[v] = a.restD[v] - most - LIVE.gap;
      }
      const S = samples.get(a)!;
      for (let k = 0; k < S.d.length; k++) {
        const o = 3 * k, most = highest(S.p[o], S.p[o + 1], S.p[o + 2], S.nrm[o], S.nrm[o + 1], S.nrm[o + 2], S.d[k] - 0.001);
        if (most === -Infinity) continue;
        const r = S.d[k] - most - LIVE.gap;
        for (let j = 0; j < 3; j++) { const v = S.of[o + j]; if (v >= 0 && r < room[v]) room[v] = r; }
      }
      for (let v = 0; v < a.n; v++) if (a.w[v] && room[v] < Infinity) a.clear[v] = Math.max(a.clear[v], a.restD[v] - Math.max(0, room[v]));
      // (and what lies under it no farther out than fitted: under its points or its triangles)
      const over = new Cells(LIVE.over);
      for (let v = 0; v < a.n; v++) if (Number.isFinite(a.restD[v])) over.add(v, a.x[3 * v], a.x[3 * v + 1], a.x[3 * v + 2]);
      for (let k = 0; k < S.d.length; k++) over.add(a.n + k, S.p[3 * k], S.p[3 * k + 1], S.p[3 * k + 2]);
      for (let u = 0; u < b.n; u++) {
        if (!b.w[u] || !Number.isFinite(b.restD[u])) continue;
        const px = b.x[3 * u], py = b.x[3 * u + 1], pz = b.x[3 * u + 2], low = b.restD[u] + 0.001;
        let covered = false;
        over.near(px, py, pz, 1, (v) => {
          if (covered) return;
          const X = v < a.n ? a.x : S.p, i = v < a.n ? v : v - a.n, dv = v < a.n ? a.restD[v] : S.d[i];
          if (dv > low && (X[3 * i] - px) ** 2 + (X[3 * i + 1] - py) ** 2 + (X[3 * i + 2] - pz) ** 2 <= r2) covered = true;
        });
        if (covered) b.ceil[u] = Math.min(b.ceil[u], Math.max(b.restD[u], b.clear[u]));
      }
    }
  }

  /** the body posed (its topology the same) */
  setBody(pos: Float32Array, nrm: Float32Array): void {
    // (the same pose sent again, a panel's refresh: the cloth left asleep, LIVE.samePose)
    const was = this.body.pos, same = was.length === pos.length && mostMove(was, pos) <= LIVE.samePose;
    this.body.update(pos, nrm);
    if (!same) for (const g of this.garments) if (g) { g.quiet = 0; g.calm = 0; }
  }

  /** each garment's skinned place now (render positions; null: unchanged) */
  setGuides(guides: (ArrayLike<number> | null)[]): void { this.garments.forEach((g, i) => { const q = guides[i]; if (g && q) g.setGuide(q); }); }

  reset(): void { for (const g of this.garments) g?.reset(); this.body.arrived(); }
  /** each garment's cloth tuned (null: as it is) */
  tune(cloth: (LiveCloth | null)[]): void { this.garments.forEach((g, i) => { const c = cloth[i]; if (g && c) g.tune(c); }); }

  /** a frame; `only`: the garments stepped (a worker's share: they don't meet as they move, so each can be stepped
   *  apart; the layers are kept by the clearances set up here); `t0`..`t1` the share of the move to the last pose it
   *  covers (LiveGarment.step) */
  step(dt: number, air: LiveAir, only?: readonly number[], t0 = 0, t1 = 1): void {
    if (only) for (const i of only) this.garments[i]?.step(dt, air, this.body, t0, t1);
    else for (const g of this.garments) g?.step(dt, air, this.body, t0, t1);
    if (t1 >= 1) this.body.arrived();
  }

  /** nothing (of `only`) has moved for a while (and nothing will: no wind) */
  asleepOf(only?: readonly number[]): boolean { return (only ?? this.garments.map((_, i) => i)).every((i) => { const g = this.garments[i]; return !g || g.quiet > QUIET; }); }
  get asleep(): boolean { return this.asleepOf(); }
}

const dd = (P: Float32Array, b: number, x: number, y: number, z: number) => (P[3 * b] - x) ** 2 + (P[3 * b + 1] - y) ** 2 + (P[3 * b + 2] - z) ** 2;

/** area-weighted unit normals of `x` at points `P` over triangles `T` (the triangles at them) */
function normalsAt(x: Float64Array, T: Int32Array, P: Int32Array, out: Float64Array): void {
  for (let i = 0; i < P.length; i++) { const o = 3 * P[i]; out[o] = out[o + 1] = out[o + 2] = 0; }
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
    const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz; out[b] += nx; out[b + 1] += ny; out[b + 2] += nz; out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < P.length; i++) {
    const o = 3 * P[i], l = Math.sqrt(out[o] * out[o] + out[o + 1] * out[o + 1] + out[o + 2] * out[o + 2]);
    if (l > 0) { out[o] /= l; out[o + 1] /= l; out[o + 2] /= l; }
  }
}

/** area-weighted unit normals of `x` over triangles `T` (zero where a point is in none) */
function normalsOf(x: Float64Array, T: Int32Array, out: Float64Array): void {
  out.fill(0);
  for (let t = 0; t < T.length; t += 3) {
    const a = 3 * T[t], b = 3 * T[t + 1], c = 3 * T[t + 2];
    const ux = x[b] - x[a], uy = x[b + 1] - x[a + 1], uz = x[b + 2] - x[a + 2], vx = x[c] - x[a], vy = x[c + 1] - x[a + 1], vz = x[c + 2] - x[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz; out[b] += nx; out[b + 1] += ny; out[b + 2] += nz; out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] * out[i] + out[i + 1] * out[i + 1] + out[i + 2] * out[i + 2]);
    if (l > 0) { out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  }
}

/** the closest point to p on triangle (a, b, c) (offsets into x): its barycentric weights and its squared distance,
 *  into q (Ericson's regions) */
function closest(x: Float64Array, p: number, a: number, b: number, c: number, q: Float64Array): void {
  const abx = x[b] - x[a], aby = x[b + 1] - x[a + 1], abz = x[b + 2] - x[a + 2], acx = x[c] - x[a], acy = x[c + 1] - x[a + 1], acz = x[c + 2] - x[a + 2];
  const apx = x[p] - x[a], apy = x[p + 1] - x[a + 1], apz = x[p + 2] - x[a + 2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let u = 1, v = 0, w = 0;
  const set = (a1: number, b1: number, c1: number) => { u = a1; v = b1; w = c1; };
  if (d1 <= 0 && d2 <= 0) set(1, 0, 0);
  else {
    const bpx = x[p] - x[b], bpy = x[p + 1] - x[b + 1], bpz = x[p + 2] - x[b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = x[p] - x[c], cpy = x[p + 1] - x[c + 1], cpz = x[p + 2] - x[c + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) set(0, 1, 0);
    else if (d6 >= 0 && d5 <= d6) set(0, 0, 1);
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); set(1 - t, t, 0); }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); set(1 - t, 0, t); }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + (d5 - d6)); set(0, 1 - t, t); }
    else { const den = 1 / (va + vb + vc), vv = vb * den, ww = vc * den; set(1 - vv - ww, vv, ww); }
  }
  const qx = u * x[a] + v * x[b] + w * x[c] - x[p], qy = u * x[a + 1] + v * x[b + 1] + w * x[c + 1] - x[p + 1], qz = u * x[a + 2] + v * x[b + 2] + w * x[c + 2] - x[p + 2];
  q[0] = u; q[1] = v; q[2] = w; q[3] = qx * qx + qy * qy + qz * qz;
}

/** a frame on triangle (a, b, c) at barycentric (u0, u1, u2) into f from `at`: its place, then a tangent along the
 *  edge a→b, the binormal and the normal (the points' normals blended; the face's where they cancel) */
function frameOn(x: Float64Array, nrm: Float64Array, a: number, b: number, c: number, u0: number, u1: number, u2: number, f: Float64Array, at: number): void {
  for (let k = 0; k < 3; k++) f[at + k] = u0 * x[a + k] + u1 * x[b + k] + u2 * x[c + k];
  let nx = u0 * nrm[a] + u1 * nrm[b] + u2 * nrm[c], ny = u0 * nrm[a + 1] + u1 * nrm[b + 1] + u2 * nrm[c + 1], nz = u0 * nrm[a + 2] + u1 * nrm[b + 2] + u2 * nrm[c + 2];
  const ex = x[b] - x[a], ey = x[b + 1] - x[a + 1], ez = x[b + 2] - x[a + 2];
  let l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (l < 0.3) {
    const gx = x[c] - x[a], gy = x[c + 1] - x[a + 1], gz = x[c + 2] - x[a + 2];
    nx = ey * gz - ez * gy; ny = ez * gx - ex * gz; nz = ex * gy - ey * gx; l = Math.sqrt(nx * nx + ny * ny + nz * nz);
  }
  if (l < 1e-12) { nx = 0; ny = 0; nz = 1; l = 1; }
  nx /= l; ny /= l; nz /= l;
  const en = ex * nx + ey * ny + ez * nz;
  let tx = ex - en * nx, ty = ey - en * ny, tz = ez - en * nz, tl = Math.sqrt(tx * tx + ty * ty + tz * tz);
  if (tl < 1e-12) { tx = Math.abs(nx) < 0.9 ? 1 : 0; ty = tx ? 0 : 1; tz = 0; const d = tx * nx + ty * ny; tx -= d * nx; ty -= d * ny; tz -= d * nz; tl = Math.sqrt(tx * tx + ty * ty + tz * tz); }
  tx /= tl; ty /= tl; tz /= tl;
  f[at + 3] = tx; f[at + 4] = ty; f[at + 5] = tz;
  f[at + 6] = ny * tz - nz * ty; f[at + 7] = nz * tx - nx * tz; f[at + 8] = nx * ty - ny * tx;
  f[at + 9] = nx; f[at + 10] = ny; f[at + 11] = nz;
}

/** the signed dihedral angle at hinge (1, 2; far corners 3, 4), as bend() measures it */
function dihedral(x: Float64Array, i1: number, i2: number, i3: number, i4: number): number {
  const p1 = 3 * i1, p2 = 3 * i2, p3 = 3 * i3, p4 = 3 * i4;
  const ex = x[p2] - x[p1], ey = x[p2 + 1] - x[p1 + 1], ez = x[p2 + 2] - x[p1 + 2], el = Math.sqrt(ex * ex + ey * ey + ez * ez);
  const ax = x[p1] - x[p3], ay = x[p1 + 1] - x[p3 + 1], az = x[p1 + 2] - x[p3 + 2], bx = x[p2] - x[p3], by = x[p2 + 1] - x[p3 + 1], bz = x[p2 + 2] - x[p3 + 2];
  const N1x = ay * bz - az * by, N1y = az * bx - ax * bz, N1z = ax * by - ay * bx;
  const cx = x[p2] - x[p4], cy = x[p2 + 1] - x[p4 + 1], cz = x[p2 + 2] - x[p4 + 2], dx = x[p1] - x[p4], dy = x[p1 + 1] - x[p4 + 1], dz = x[p1 + 2] - x[p4 + 2];
  const N2x = cy * dz - cz * dy, N2y = cz * dx - cx * dz, N2z = cx * dy - cy * dx;
  const q1 = Math.sqrt(N1x * N1x + N1y * N1y + N1z * N1z), q2 = Math.sqrt(N2x * N2x + N2y * N2y + N2z * N2z);
  if (el < 1e-12 || q1 < 1e-12 || q2 < 1e-12) return 0;
  const n1x = N1x / q1, n1y = N1y / q1, n1z = N1z / q1, n2x = N2x / q2, n2y = N2y / q2, n2z = N2z / q2;
  const sn = ((n1y * n2z - n1z * n2y) * ex + (n1z * n2x - n1x * n2z) * ey + (n1x * n2y - n1y * n2x) * ez) / el;
  return Math.atan2(sn, n1x * n2x + n1y * n2y + n1z * n2z);
}

/** a binary heap of (key, vertex) */
class Heap {
  private k: Float64Array;
  private v: Int32Array;
  size = 0;
  constructor(cap: number) { this.k = new Float64Array(Math.max(16, cap)); this.v = new Int32Array(Math.max(16, cap)); }
  push(key: number, val: number): void {
    if (this.size === this.k.length) {
      const k = new Float64Array(2 * this.size), v = new Int32Array(2 * this.size);
      k.set(this.k); v.set(this.v); this.k = k; this.v = v;
    }
    let i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= key) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = key; this.v[i] = val;
  }
  pop(): [number, number] {
    const top: [number, number] = [this.k[0], this.v[0]];
    const key = this.k[--this.size], val = this.v[this.size];
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      if (l >= this.size) break;
      const m = r < this.size && this.k[r] < this.k[l] ? r : l;
      if (this.k[m] >= key) break;
      this.k[i] = this.k[m]; this.v[i] = this.v[m]; i = m;
    }
    this.k[i] = key; this.v[i] = val;
    return top;
  }
}

/** the garments the cloth leaves as fitted: rigid things and the base layer next to the skin */
export const liveCategory = (category: string) => !(category === 'footwear' || category.startsWith('headwear') || category === 'eyewear' || category.startsWith('base.'));

/** a category's stiffness when the garment gives none (0 a fine jersey, 1 a heavy denim) */
export function liveStiffness(category: string, layer: string): number {
  if (layer === 'outer') return 0.65;
  if (layer === 'mid') return 0.55;
  if (category === 'bottom.trousers') return 0.6;
  if (category === 'bottom.shorts') return 0.5;
  if (category === 'bottom.skirt' || category === 'dress') return 0.3;
  return 0.3;
}
