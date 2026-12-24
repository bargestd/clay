// The body contract (PROMPT §10; the Wardrobe prompt §5 extends it): what clothing, shoes and accessories fit against,
// on the universal topology, for any body. Pure (no three, no Clay): the stage, the tools and the Wardrobe's importer
// all read it. Its packed half is public/data/v1/npc/human/contract.json and contract.bin (tools/human/contract.mjs).
//
// - **Measurements**: measures.json's lengths and rings (§4.4), in metres, versioned with the pack; a bake's numbers
//   are the wasm's report (DnaReport).
// - **Region labels**: one a base vertex (BODY_REGIONS: the Wardrobe's list), from the rig's skin weights.
// - **Landmarks**: named surface points, each a base triangle and its barycentrics, so they are on any body.
// - **Sockets**: attachment frames for the head, the eyes, the ears, the neck, the wrists, the fingers, the hands, the
//   hips, the back and the feet. Each is regressed as the rig's joints are (MakeHuman's way: a joint is a weighted mean
//   of a group of vertices), so a socket is wherever the body's own vertices put it, and turned with a triangle of the
//   skin under it; each names the rig bone whose skinning carries it in a pose.
// - **Garment binding**: a garment authored on the base body is bound per vertex to its closest triangle (barycentrics
//   and an offset in the triangle's frame: across, along and off the skin); on any body it is rebuilt there, then
//   pushed out of the skin where it sinks in (the Wardrobe's 7.1 and 7.4; its multi-anchor fit and the Rust kernel
//   build on this).
// - **Hide masks**: a garment names the regions it covers (or base triangles): the body triangles under it are not
//   drawn, which saves their pixels and stops the skin poking through.
// - **Shoes**: a heel height, the ball's sole and a toe box; the solver gives the ankle's pitch, the root's lift and how
//   far the toes are locked (the Wardrobe's 7.10), and a closed shoe hides the toes.
// - **The base layer** (PROMPT §2, the minors safeguard): under 18 a character always wears it, in the editor and at
//   run time, and nothing can remove it. Until the Wardrobe's garments come it is the body's own surface where
//   contract.bin's field covers it (a vest and shorts), drawn just off the skin.

export const CONTRACT_VERSION = 1;

/** the body's regions (the Wardrobe prompt §5), a base vertex's label is its index here */
export const BODY_REGIONS = [
  'scalp', 'face', 'neck', 'torso', 'upperArm.L', 'upperArm.R', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R',
  'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'toes.L', 'toes.R',
] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];

/** the landmarks (the Wardrobe prompt §5) */
export const LANDMARKS = [
  'crown', 'forehead', 'temple.L', 'temple.R', 'earTop.L', 'earTop.R', 'earLobe.L', 'earLobe.R', 'noseBridge', 'eye.L', 'eye.R',
  'neckBase', 'shoulderTip.L', 'shoulderTip.R', 'armpit.L', 'armpit.R', 'elbow.L', 'elbow.R', 'wrist.L', 'wrist.R',
  'waistFront', 'waistBack', 'waist.L', 'waist.R', 'hip.L', 'hip.R', 'crotch', 'knee.L', 'knee.R', 'ankle.L', 'ankle.R',
  'heel.L', 'heel.R', 'ball.L', 'ball.R', 'toeTip.L', 'toeTip.R',
] as const;
export type LandmarkName = (typeof LANDMARKS)[number];

/** the sockets (PROMPT §10): the ring sockets are each finger's first joint (1 the thumb .. 5 the little finger) */
export const SOCKETS = [
  'head', 'eye.L', 'eye.R', 'ear.L', 'ear.R', 'neck', 'wrist.L', 'wrist.R',
  'ring1.L', 'ring2.L', 'ring3.L', 'ring4.L', 'ring5.L', 'ring1.R', 'ring2.R', 'ring3.R', 'ring4.R', 'ring5.R',
  'hand.L', 'hand.R', 'hips', 'back', 'foot.L', 'foot.R',
] as const;
export type SocketName = (typeof SOCKETS)[number];

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

/** a point on the skin: a base triangle (its corners, base vertices) and its barycentrics */
export interface SurfacePoint { tri: Vec3; bary: Vec3 }

/** a socket: regressed (a weighted mean of base vertices, the weights summing to 1), turned with a triangle of the
 *  skin, carried in a pose by `bone`; `rest` its place and turn on the base body (A-pose, the rig's frame: X the
 *  person's left, Y up, Z forward; the bone's frame there: Y head to tail) */
export interface SocketDef { bone: string; verts: number[]; w: number[]; tri: Vec3; rest: { pos: Vec3; quat: Quat } }

export interface ContractJson {
  version: number;
  tool: string;
  base: { file: string; check: number };
  /** the label order (BODY_REGIONS) */
  regions: BodyRegion[];
  landmarks: Record<LandmarkName, SurfacePoint>;
  sockets: Record<SocketName, SocketDef>;
  /** the built-in base layer: drawn where contract.bin's field is over `iso`, `offset` m off the skin */
  baseLayer: { iso: number; offset: number; covers: BodyRegion[] };
  measurements: { file: string; lengths: string[]; rings: string[] };
  files: Record<string, { bytes: number; sha256: string }>;
}

/** the packed contract, read */
export interface BodyContract {
  json: ContractJson;
  /** a label a base vertex (BODY_REGIONS' index) */
  labels: Uint8Array;
  /** the base layer's field a base vertex, 0..1 (covered over json.baseLayer.iso) */
  baseLayer: Float32Array;
}

/** contract.bin (HCON v1): magic, u16 version, u16 regions, u32 vertices, u32 the base's check; u8 label[n]; u8
 *  baseLayer[n] (0..255) */
export function readContractBin(buf: ArrayBuffer, json: ContractJson): BodyContract {
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HCON') throw new Error('contract.bin: not HCON');
  const n = dv.getUint32(8, true);
  if (dv.getUint32(12, true) !== json.base.check) throw new Error('contract.bin: made for another base mesh');
  const labels = new Uint8Array(buf.slice(16, 16 + n));
  const baseLayer = Float32Array.from(new Uint8Array(buf, 16 + n, n), (x) => x / 255);
  return { json, labels, baseLayer };
}
export function writeContractBin(labels: Uint8Array, baseLayer: Float32Array, check: number): Uint8Array {
  const n = labels.length, out = new Uint8Array(16 + 2 * n), dv = new DataView(out.buffer);
  out.set([72, 67, 79, 78], 0);
  dv.setUint16(4, CONTRACT_VERSION, true);
  dv.setUint16(6, BODY_REGIONS.length, true);
  dv.setUint32(8, n, true);
  dv.setUint32(12, check >>> 0, true);
  out.set(labels, 16);
  for (let v = 0; v < n; v++) out[16 + n + v] = Math.round(Math.min(1, Math.max(0, baseLayer[v])) * 255);
  return out;
}

/** the contract from the pack (null when the pack has none) */
export async function loadContract(packUrl: string): Promise<BodyContract | null> {
  const at = new URL(packUrl || '/', typeof location === 'undefined' ? 'file:///' : location.href);
  const r = await fetch(new URL('contract.json', at));
  if (!r.ok) return null;
  const json = (await r.json()) as ContractJson;
  if (json.version !== CONTRACT_VERSION) throw new Error(`contract.json: version ${json.version}, this reads ${CONTRACT_VERSION}`);
  const b = await fetch(new URL('contract.bin', at));
  if (!b.ok) throw new Error(`contract.bin: HTTP ${b.status}`);
  return readContractBin(await b.arrayBuffer(), json);
}

// ---- the rig's skin weights (tools/human/rig.py, HWGT v1)

/** each base vertex's bones (rig.json's order) and weights (0..1), heaviest first */
export function readWeights(buf: ArrayBuffer, vertices: number): { off: Uint32Array; bone: Uint8Array; w: Float32Array } {
  const dv = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'HWGT') throw new Error('rig-weights.bin: not HWGT');
  const n = dv.getUint32(8, true);
  if (n !== vertices) throw new Error(`rig-weights.bin: ${n} vertices, the base has ${vertices}`);
  const off = new Uint32Array(buf.slice(16, 16 + 4 * (n + 1)));
  const m = off[n];
  const bo = 16 + 4 * (n + 1), wo = bo + m + (m & 1);
  const bone = new Uint8Array(buf.slice(bo, bo + m));
  const w16 = new Uint16Array(buf.slice(wo, wo + 2 * m));
  return { off, bone, w: Float32Array.from(w16, (x) => x / 65535) };
}

// ---- the render topology (wasm bake.rs Topology::new: (vertex, uv) pairs numbered by first use as the faces are
//      walked, a quad's corners in order, then put in base.bin's render order (flag 1, tools/human/render_order.mjs:
//      the street's levels each one run); its triangles are the base's, in the base's order, the 0-2 diagonal)

/** each base vertex's first render vertex (`of`), each render vertex's base vertex (`src`), from base.bin (HBAS) */
export function renderTopology(buf: ArrayBuffer): { of: Uint32Array; src: Uint32Array } {
  const dv = new DataView(buf);
  const n = dv.getUint32(8, true), f = dv.getUint32(12, true), m = dv.getUint32(16, true);
  const fv = new Uint16Array(buf.slice(24 + 12 * n, 24 + 12 * n + 8 * f));
  const ft = new Uint16Array(buf.slice(24 + 12 * n + 8 * f, 24 + 12 * n + 16 * f));
  const seen = new Map<number, number>();
  let src: number[] = [];
  let next = 0;
  for (let k = 0; k < f; k++) {
    const corners = fv[k * 4 + 3] === 0xffff ? 3 : 4;
    for (let i = 0; i < corners; i++) {
      const v = fv[k * 4 + i], t = ft[k * 4 + i], key = v * 65536 + t;
      if (seen.has(key)) continue;
      seen.set(key, next);
      src.push(v);
      next++;
    }
  }
  // (the render order, as bake.rs put_in_order: the body's part of it, if it is for this body's render vertices)
  const order = renderOrder(buf, 24 + 12 * n + 16 * f + 8 * m + f);
  if (order && order.body === src.length) src = Array.from(order.was.subarray(0, order.body), (w) => src[w]);
  const of = new Uint32Array(n).fill(0xffffffff);
  for (let r = 0; r < src.length; r++) if (of[src[r]] === 0xffffffff) of[src[r]] = r;
  return { of, src: Uint32Array.from(src) };
}

/** base.bin's render order (flag 1; null: none): per render vertex the one it is in the numbering by first use, the
 *  body's `body` first, then the face's parts'. `end` the groups' end (the order starts at the next 4 bytes) */
function renderOrder(buf: ArrayBuffer, end: number): { was: Uint16Array; body: number } | null {
  const dv = new DataView(buf);
  if (!(dv.getUint16(6, true) & 1)) return null;
  const o = end + ((4 - (end % 4)) % 4);
  if (buf.byteLength < o + 8) throw new Error('base.bin: the render order is short');
  const r = dv.getUint32(o, true), body = dv.getUint32(o + 4, true);
  if (body > r || buf.byteLength < o + 8 + 2 * r) throw new Error('base.bin: the render order is short');
  return { was: new Uint16Array(buf.slice(o + 8, o + 8 + 2 * r)), body };
}

/** render positions to base order (each base vertex's first render vertex) */
export function basePositions(render: ArrayLike<number>, of: Uint32Array, out = new Float32Array(of.length * 3)): Float32Array {
  for (let v = 0; v < of.length; v++) { const r = of[v] * 3; out[v * 3] = render[r]; out[v * 3 + 1] = render[r + 1]; out[v * 3 + 2] = render[r + 2]; }
  return out;
}

// ---- small maths

function frameOf(P: ArrayLike<number>, i: number, j: number, k: number, F: Float64Array): void {
  let ex = P[j * 3] - P[i * 3], ey = P[j * 3 + 1] - P[i * 3 + 1], ez = P[j * 3 + 2] - P[i * 3 + 2];
  const l = Math.hypot(ex, ey, ez) || 1;
  ex /= l; ey /= l; ez /= l;
  const ux = P[j * 3] - P[i * 3], uy = P[j * 3 + 1] - P[i * 3 + 1], uz = P[j * 3 + 2] - P[i * 3 + 2];
  const vx = P[k * 3] - P[i * 3], vy = P[k * 3 + 1] - P[i * 3 + 1], vz = P[k * 3 + 2] - P[i * 3 + 2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  // rows: e1 (the first edge), e2 = n x e1, n
  F[0] = ex; F[1] = ey; F[2] = ez;
  F[3] = ny * ez - nz * ey; F[4] = nz * ex - nx * ez; F[5] = nx * ey - ny * ex;
  F[6] = nx; F[7] = ny; F[8] = nz;
}

/** a rotation matrix (rows) as a quaternion (x, y, z, w) */
export function quatOf(R: ArrayLike<number>): Quat {
  const tr = R[0] + R[4] + R[8];
  let x: number, y: number, z: number, w: number;
  if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; w = 0.25 * s; x = (R[7] - R[5]) / s; y = (R[2] - R[6]) / s; z = (R[3] - R[1]) / s; }
  else if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; w = (R[7] - R[5]) / s; x = 0.25 * s; y = (R[1] + R[3]) / s; z = (R[2] + R[6]) / s; }
  else if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; w = (R[2] - R[6]) / s; x = (R[1] + R[3]) / s; y = 0.25 * s; z = (R[5] + R[7]) / s; }
  else { const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; w = (R[3] - R[1]) / s; x = (R[2] + R[6]) / s; y = (R[5] + R[7]) / s; z = 0.25 * s; }
  const l = Math.hypot(x, y, z, w) || 1;
  return [x / l, y / l, z / l, w / l];
}
export function quatMul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

// ---- landmarks and sockets on a body

/** a landmark's place on a body (`pos`: base order, 3 a vertex) */
export function landmarkAt(p: SurfacePoint, pos: ArrayLike<number>, out: Vec3 = [0, 0, 0]): Vec3 {
  for (let a = 0; a < 3; a++) out[a] = p.bary[0] * pos[p.tri[0] * 3 + a] + p.bary[1] * pos[p.tri[1] * 3 + a] + p.bary[2] * pos[p.tri[2] * 3 + a];
  return out;
}

/** a socket on a body: its place (the regressed mean of its vertices) and its turn (the rest turn, turned as its
 *  triangle turned from the base body to this one); `base` and `pos` in base order */
export function socketAt(s: SocketDef, base: ArrayLike<number>, pos: ArrayLike<number>): { pos: Vec3; quat: Quat } {
  const p: Vec3 = [0, 0, 0];
  for (let i = 0; i < s.verts.length; i++) for (let a = 0; a < 3; a++) p[a] += s.w[i] * pos[s.verts[i] * 3 + a];
  const F0 = new Float64Array(9), F1 = new Float64Array(9), R = new Float64Array(9);
  frameOf(base, s.tri[0], s.tri[1], s.tri[2], F0);
  frameOf(pos, s.tri[0], s.tri[1], s.tri[2], F1);
  // R = F1^T F0: a direction in the base triangle's frame, put in this one's
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) R[a * 3 + b] = F1[a] * F0[b] + F1[3 + a] * F0[3 + b] + F1[6 + a] * F0[6 + b];
  return { pos: p, quat: quatMul(quatOf(R), s.rest.quat) };
}

// ---- the garment binding (the Wardrobe's 7.1 one anchor, and 7.4's push)

/** closest point of triangle abc to p, as barycentrics (Ericson, Real-Time Collision Detection 5.1.5) */
export function closestBary(p: ArrayLike<number>, a: ArrayLike<number>, b: ArrayLike<number>, c: ArrayLike<number>, out: number[]): void {
  const ab0 = b[0] - a[0], ab1 = b[1] - a[1], ab2 = b[2] - a[2], ac0 = c[0] - a[0], ac1 = c[1] - a[1], ac2 = c[2] - a[2];
  const ap0 = p[0] - a[0], ap1 = p[1] - a[1], ap2 = p[2] - a[2];
  const d1 = ab0 * ap0 + ab1 * ap1 + ab2 * ap2, d2 = ac0 * ap0 + ac1 * ap1 + ac2 * ap2;
  if (d1 <= 0 && d2 <= 0) { out[0] = 1; out[1] = 0; out[2] = 0; return; }
  const bp0 = p[0] - b[0], bp1 = p[1] - b[1], bp2 = p[2] - b[2];
  const d3 = ab0 * bp0 + ab1 * bp1 + ab2 * bp2, d4 = ac0 * bp0 + ac1 * bp1 + ac2 * bp2;
  if (d3 >= 0 && d4 <= d3) { out[0] = 0; out[1] = 1; out[2] = 0; return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); out[0] = 1 - v; out[1] = v; out[2] = 0; return; }
  const cp0 = p[0] - c[0], cp1 = p[1] - c[1], cp2 = p[2] - c[2];
  const d5 = ab0 * cp0 + ab1 * cp1 + ab2 * cp2, d6 = ac0 * cp0 + ac1 * cp1 + ac2 * cp2;
  if (d6 >= 0 && d5 <= d6) { out[0] = 0; out[1] = 0; out[2] = 1; return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = 1 - w; out[1] = 0; out[2] = w; return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); out[0] = 0; out[1] = 1 - w; out[2] = w; return; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  out[0] = 1 - v - w; out[1] = v; out[2] = w;
}

/** the body's triangles hashed on a lattice, for the closest point (`keep`: a triangle's first-corner index in `tri`
 *  kept or not) */
export class TriIndex {
  private readonly cells = new Map<number, number[]>();
  constructor(readonly pos: ArrayLike<number>, readonly tri: ArrayLike<number>, readonly cell = 0.02, keep?: (t: number) => boolean) {
    const P = pos;
    for (let t = 0; t < tri.length; t += 3) {
      if (keep && !keep(t)) continue;
      const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(P[a + k], P[b + k], P[c + k]) / cell));
      const hi = [0, 1, 2].map((k) => Math.floor(Math.max(P[a + k], P[b + k], P[c + k]) / cell));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
        const key = TriIndex.key(i, j, k);
        let l = this.cells.get(key);
        if (!l) this.cells.set(key, (l = []));
        l.push(t);
      }
    }
  }
  private static key(i: number, j: number, k: number): number { return ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512); }
  /** the closest triangle to p (its first-corner index; -1 none within `rings` cells) and the barycentrics there */
  closest(p: ArrayLike<number>, bary: number[], rings = 8): number {
    const P = this.pos, T = this.tri, c = this.cell;
    const ci = Math.floor(p[0] / c), cj = Math.floor(p[1] / c), ck = Math.floor(p[2] / c);
    const a = [0, 0, 0], b = [0, 0, 0], d = [0, 0, 0], w = [0, 0, 0];
    let best = Infinity, bestT = -1;
    for (let ring = 0, stop = rings; ring <= stop; ring++) {
      for (let i = ci - ring; i <= ci + ring; i++) for (let j = cj - ring; j <= cj + ring; j++) for (let k = ck - ring; k <= ck + ring; k++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) < ring) continue;
        const l = this.cells.get(TriIndex.key(i, j, k));
        if (!l) continue;
        for (const t of l) {
          const ia = T[t] * 3, ib = T[t + 1] * 3, ic = T[t + 2] * 3;
          a[0] = P[ia]; a[1] = P[ia + 1]; a[2] = P[ia + 2];
          b[0] = P[ib]; b[1] = P[ib + 1]; b[2] = P[ib + 2];
          d[0] = P[ic]; d[1] = P[ic + 1]; d[2] = P[ic + 2];
          closestBary(p, a, b, d, w);
          const x = w[0] * a[0] + w[1] * b[0] + w[2] * d[0] - p[0], y = w[0] * a[1] + w[1] * b[1] + w[2] * d[1] - p[1], z = w[0] * a[2] + w[1] * b[2] + w[2] * d[2] - p[2];
          const dd = x * x + y * y + z * z;
          if (dd < best) { best = dd; bestT = t; bary[0] = w[0]; bary[1] = w[1]; bary[2] = w[2]; }
        }
      }
      // (one more ring after the first hit: a nearer triangle a cell over is not missed)
      if (bestT >= 0 && stop === rings) stop = Math.min(rings, ring + 1);
    }
    return bestT;
  }
}

/** a garment's vertices bound to the body: a triangle (its corners), barycentrics, and the offset from that point in
 *  the triangle's frame (across, along, off the skin; m) */
export interface SurfaceBinding { count: number; tri: Uint32Array; bary: Float32Array; offset: Float32Array }

/** bind points (3 a point) authored on the base body (`pos`, `tri`: the base's, in base order) */
export function bindToBody(points: ArrayLike<number>, pos: ArrayLike<number>, tri: ArrayLike<number>, index = new TriIndex(pos, tri)): SurfaceBinding {
  const n = points.length / 3;
  const out: SurfaceBinding = { count: n, tri: new Uint32Array(n * 3), bary: new Float32Array(n * 3), offset: new Float32Array(n * 3) };
  const p = [0, 0, 0], w = [0, 0, 0], F = new Float64Array(9);
  for (let v = 0; v < n; v++) {
    p[0] = points[v * 3]; p[1] = points[v * 3 + 1]; p[2] = points[v * 3 + 2];
    const t = Math.max(0, index.closest(p, w, 32));
    const i = tri[t], j = tri[t + 1], k = tri[t + 2];
    out.tri.set([i, j, k], v * 3);
    out.bary.set(w, v * 3);
    frameOf(pos, i, j, k, F);
    const qx = p[0] - (w[0] * pos[i * 3] + w[1] * pos[j * 3] + w[2] * pos[k * 3]);
    const qy = p[1] - (w[0] * pos[i * 3 + 1] + w[1] * pos[j * 3 + 1] + w[2] * pos[k * 3 + 1]);
    const qz = p[2] - (w[0] * pos[i * 3 + 2] + w[1] * pos[j * 3 + 2] + w[2] * pos[k * 3 + 2]);
    for (let r = 0; r < 3; r++) out.offset[v * 3 + r] = F[r * 3] * qx + F[r * 3 + 1] * qy + F[r * 3 + 2] * qz;
  }
  return out;
}

/** the bound points on a body (`pos` base order): each rebuilt on its triangle there; with `push`, each pushed out to
 *  at least `epsilon` off the skin (`index`: the body's own triangles on this body, for the push's closest point) */
export function placeOnBody(b: SurfaceBinding, pos: ArrayLike<number>, out: Float32Array, push?: { epsilon: number; index: TriIndex }): void {
  const F = new Float64Array(9), w = [0, 0, 0], p = [0, 0, 0];
  for (let v = 0; v < b.count; v++) {
    const i = b.tri[v * 3], j = b.tri[v * 3 + 1], k = b.tri[v * 3 + 2];
    frameOf(pos, i, j, k, F);
    const u = b.bary[v * 3], s = b.bary[v * 3 + 1], t = b.bary[v * 3 + 2], o = b.offset;
    for (let a = 0; a < 3; a++) {
      out[v * 3 + a] = u * pos[i * 3 + a] + s * pos[j * 3 + a] + t * pos[k * 3 + a]
        + o[v * 3] * F[a] + o[v * 3 + 1] * F[3 + a] + o[v * 3 + 2] * F[6 + a];
    }
  }
  if (!push) return;
  // (out along the closest triangle's normal, again while another triangle is then the closer: at most four times)
  const T = push.index.tri;
  for (let v = 0; v < b.count; v++) {
    for (let pass = 0; pass < 4; pass++) {
      p[0] = out[v * 3]; p[1] = out[v * 3 + 1]; p[2] = out[v * 3 + 2];
      const t = push.index.closest(p, w, 4);
      if (t < 0) break;
      const i = T[t], j = T[t + 1], k = T[t + 2];
      frameOf(pos, i, j, k, F);
      const q = [0, 1, 2].map((a) => w[0] * pos[i * 3 + a] + w[1] * pos[j * 3 + a] + w[2] * pos[k * 3 + a]);
      const d = (p[0] - q[0]) * F[6] + (p[1] - q[1]) * F[7] + (p[2] - q[2]) * F[8];
      if (d >= push.epsilon * 0.999) break;
      for (let a = 0; a < 3; a++) out[v * 3 + a] += (push.epsilon - d) * F[6 + a];
    }
  }
}

// ---- hide masks

/** what a garment covers: whole regions, or base triangles (a bit each, in the base's triangle order) */
export interface HideMask { regions?: BodyRegion[]; faces?: Uint8Array }

/** the base triangles hidden under the masks (1 a triangle): a region's triangle when all three corners are in
 *  covered regions; `tri` the base's triangles */
export function hiddenFaces(c: BodyContract, tri: ArrayLike<number>, masks: HideMask[]): Uint8Array {
  const nt = tri.length / 3, out = new Uint8Array(nt);
  const covered = new Uint8Array(BODY_REGIONS.length);
  for (const m of masks) for (const r of m.regions ?? []) covered[BODY_REGIONS.indexOf(r)] = 1;
  const L = c.labels;
  for (let t = 0; t < nt; t++) {
    if (covered[L[tri[t * 3]]] && covered[L[tri[t * 3 + 1]]] && covered[L[tri[t * 3 + 2]]]) out[t] = 1;
    for (const m of masks) if (m.faces && (m.faces[t >> 3] >> (t & 7)) & 1) out[t] = 1;
  }
  return out;
}

/** the triangles the built-in base layer hides: wholly under it (every corner well inside its field) */
export function baseLayerFaces(c: BodyContract, tri: ArrayLike<number>, inside = 0.7): Uint8Array {
  const nt = tri.length / 3, out = new Uint8Array(nt), f = c.baseLayer;
  for (let t = 0; t < nt; t++) if (f[tri[t * 3]] > inside && f[tri[t * 3 + 1]] > inside && f[tri[t * 3 + 2]] > inside) out[t] = 1;
  return out;
}

// ---- shoes (the Wardrobe's 7.10)

export interface ShoeSpec {
  /** the sole's height under the heel, above the ground (m) */
  heelHeight: number;
  /** the sole's thickness under the ball of the foot (m) */
  ballThickness: number;
  toeBox: 'round' | 'square' | 'pointed' | 'open';
  /** 0 the toes bend freely .. 1 a stiff sole locks them */
  toeStiffness: number;
}
export interface ShoePose {
  /** the ankle's plantar flexion about the ball of the foot (radians) */
  anklePitch: number;
  /** the root's (and the pelvis's) lift (m): the legs' IK keeps the knees natural */
  rootLift: number;
  /** how far the toe joint is held (0 free .. 1 locked) */
  toeLock: number;
  /** what the shoe hides */
  hide: HideMask;
}
/** the shoe's pose on a foot whose heel and ball are `heelToBall` apart (m; the landmarks') */
export function shoePose(s: ShoeSpec, heelToBall: number): ShoePose {
  const d = Math.max(0, s.heelHeight - s.ballThickness);
  const L = Math.max(0.05, heelToBall);
  return {
    anklePitch: Math.asin(Math.min(0.95, d / L)),
    rootLift: Math.max(0, s.ballThickness),
    toeLock: Math.min(1, Math.max(0, s.toeStiffness)),
    hide: { regions: s.toeBox === 'open' ? [] : ['toes.L', 'toes.R'] },
  };
}

// ---- the base layer (PROMPT §2: the minors safeguard)

/** under this age the base layer is always worn */
export const ADULT_AGE = 18;
export const BASE_LAYER_SLOT = 'base';
/** the built-in base layer (the body's own surface: contract.bin's field) */
export const BASE_LAYER_GARMENT = 'Adam/base-layer';

/** whether the base layer is required: under 18, and at an age that is not a number (it fails closed, as the
 *  Wardrobe's wardrobe::base_layer_required does) */
export function baseLayerRequired(age: number): boolean { return !(age >= ADULT_AGE); }

/** a ring's edit (Clay's src/npc/heroRings.ts RingEdit: height, across, forward in metres; tilt, turn, tilt in
 *  degrees; size, width, depth and a whole's length as factors) */
export type GarmentRingEdit = [number, number, number, number, number, number, number, number, number, number?];

/** a garment's one-time drape (OutfitItem.drape) */
export interface GarmentDrape { fall: number; room?: number; soft?: number }
/** a worn outfit: garments by slot (the Wardrobe's Outfit, src/human/wardrobe/format/outfit.ts). It is what a
 *  character saves (the Wardrobe's I2): ids, tints by slot name, the tuck, and ring edits by ring name (Q8: every
 *  character's outfit keeps its rings) */
export interface OutfitItem {
  slot: string;
  garment: string;
  tint?: Record<string, [number, number, number]>;
  tucked?: boolean;
  rings?: Record<string, GarmentRingEdit>;
  /** its colours past the material's own (the Wardrobe's colour zones, view.ts zonesOf): how many, and each zone's past
   *  the first (the main is the tint's) */
  colours?: GarmentColours;
  /** its prints (the Wardrobe's art, paint.ts): one a placement, its front, its back and each sleeve. An outfit saved
   *  before (one print, an object) is read as a list of it */
  art?: GarmentArt[];
  /** its cloth's stiffness on this wearer, 0 soft (a fine jersey) to 1 stiff (a canvas): how the editor's live cloth
   *  bends (ADR-0043), its fabric's (else its recipe's, its kind's) when not given. A Bespoke top is also made again on
   *  the body with it (ADR-0042, as its recipe's `stiffness`: the Wardrobe's driver); the game wears the packed garment,
   *  at its recipe's */
  stiffness?: number;
  /** its cloth's weight on this wearer, g/m² (a voile's 60 to a heavy canvas's 600): how the editor's live cloth hangs
   *  and swings and how the wind takes it (ADR-0043); when not given, as Make saved it with the garment, else its fabric's. The
   *  editor's alone */
  weight?: number;
  /** its wrinkles, 0 none to 2 (when not given, as Make saved it with the garment, else 1): the folds painted at its joints and the creases where its cloth is
   *  pushed together as it is posed or moves. The editor's look alone */
  wrinkles?: number;
  /** what carries its cloth by rule in the editor's live cloth (when not given, as Make saved it with the garment, else
   *  both): its opening's band (a top's neckline, a bottom's waistband) where it sits on the body, and its cloth
   *  resting on skin that faces up (the shoulders) */
  carry?: { opening?: boolean; rest?: boolean };
  /** its one-time drape on this wearer (the Fit's; wasm settle.rs): how far it falls from what carries it, 0 as fitted
   *  to 1 all the way; its room off the body, metres (under 0 closer); and how soft it hangs, 0 a canvas to 1 a fine
   *  jersey (its cloth's when not given). Made once with the fit and skinned from then on, in the editor and in the
   *  game alike: the numbers are kept, the same cloth comes of them */
  drape?: GarmentDrape;
  /** its pins by hand, in order: spots on its cloth (its UVs, and a radius in metres) carried with the body, or freed
   *  (`off`: nothing there carried by rule). Not given: the pins Make saved with the garment (none: [] ). The editor's
   *  alone */
  pins?: GarmentPin[];
  /** its fabric on this wearer, in place of its material's: an entry of the editor's fabric library by the picker's key
   *  (a library name, or a second entry such as `pique`), and `fabricScale` its weave finer (under 1) or coarser. The
   *  editor's look alone: the game draws no fabric maps */
  fabric?: string;
  fabricScale?: number;
  /** its fabric's own colours changed (a fabric in its own colours: its palette's, in order, each as chosen; the
   *  editor's fabric library's `palette`), on this wearer. The editor's look alone */
  fabricColours?: [number, number, number][];
}

/** a pin by hand on a garment's cloth: where on its pattern (its UVs: a made garment's in metres), its radius (m) and
 *  whether it frees the cloth there instead */
export interface GarmentPin { u: number; v: number; r: number; off?: boolean }

/** the colour zones: `count` 1 to 4 (the main; the trims at its openings; its sleeves or legs; a band across it), each
 *  zone past the main its colour (sRGB 0..1) */
export interface GarmentColours { count: number; trim?: [number, number, number]; limbs?: [number, number, number]; band?: [number, number, number] }

/** where a print goes: the garment's front or back, a sleeve (`sleeveL` the wearer's left: its upper arm, from the
 *  armpit's height), or a shoulder (`shoulderL`: a patch's, from the shoulder's seam down the arm, as a uniform's flag) */
export type ArtSide = 'front' | 'back' | 'sleeveL' | 'sleeveR' | 'shoulderL' | 'shoulderR';
export const ART_SIDES: ArtSide[] = ['front', 'back', 'sleeveL', 'sleeveR', 'shoulderL', 'shoulderR'];

/** a print, projected onto the garment as fitted at its placement (it moves with the cloth): one of the Wardrobe's
 *  prints by id or an image the user gave (a data URL, made small), its centre `x` across and `y` up from the
 *  placement's middle (m; a sleeve's up is toward the shoulder, a shoulder's middle is its seam: its prints below 0),
 *  its `size` (m, the longer side), its `turn` (degrees),
 *  its `opacity` (0..1); `tint` recolours a print drawn in one colour */
export interface GarmentArt { image: string; side: ArtSide; x: number; y: number; size: number; turn: number; opacity: number; tint?: [number, number, number] }
export interface Outfit { items: OutfitItem[] }

/** the outfit as worn: under 18 the built-in base layer is there whatever was asked. It is never taken off or put
 *  aside for another garment (no garment's cover can be vouched for here): whatever else is worn, the base slot's
 *  included, is worn over it */
export function withBaseLayer(o: Outfit, age: number): Outfit {
  if (!baseLayerRequired(age) || o.items[0]?.slot === BASE_LAYER_SLOT && o.items[0].garment === BASE_LAYER_GARMENT) return o;
  return { items: [{ slot: BASE_LAYER_SLOT, garment: BASE_LAYER_GARMENT }, ...o.items.filter((i) => i.garment !== BASE_LAYER_GARMENT)] };
}
