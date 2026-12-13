// Sculpting an object of a model (Kobina, 19 Nov 2026: "I also want sculpting tools"): brushes that move the object's
// vertices under a round reach, as other modelling tools have them. A stroke works on the object's welded vertices
// (src/editor/carTopo.ts), so faces that meet stay met; it is shown as it goes (src/editor/model/stage.ts sculptShow) and
// lands as one step: each corner moved put on a vertex of its own, with its normal made again (carMesh.ts OP.VPUT).
//   draw     the surface pushed out along the brush's normal (Alt: in)
//   grab     what is under the brush at the press carried with the pointer
//   smooth   each vertex towards the middle of its neighbours (Shift, with any brush)
//   flatten  towards the plane through what is under the brush
//   inflate  each vertex out along its own normal (Alt: in)
//   pinch    towards the brush's middle (Alt: away)
//   clay     built up to a level above the surface, filling hollows first; layer: raised by one even step, however
//            often the brush passes; crease: a sharp valley (Alt: a ridge); fill: hollows brought up to the flat;
//            scrape: bumps taken down to it; snake: what is under the brush dragged along, the brush going with it;
//            nudge: slid along the stroke; twist: turned about the brush's middle (Alt: the other way)
// Each fades from the brush's middle (soft, sharp, or not at all), and may work mirrored across the object's middle.
// A brush has nothing to move on a wall of two triangles: "More detail" splits the triangles first (session.ts).
import * as THREE from 'three';
import { OP, type CarMesh, type GeoOp } from '../carMesh';
import { cornerOf, type Topo } from '../carTopo';
import { drawOf, meshOf, topoOf, type Brush, type Obj } from './doc';

/** each brush's key, with Shift */
const BRUSH_KEYS: Record<Brush, string> = {'raise': 'h', 'lower': 'j', 'draw': 'd', 'clay': 'c', 'layer': 'l', 'inflate': 'i', 'crease': 'e', 'pinch': 'p', 'smooth': 'm', 'flatten': 'f', 'fill': 'u', 'scrape': 'x', 'grab': 'g', 'snake': 'k', 'nudge': 'n', 'twist': 't'};
export const BRUSHES: readonly { id: Brush; name: string; hint: string; icon: string; key: string }[] = ([
  { id: 'raise', name: 'Raise', hint: 'The surface lifted straight up, as the main editor\'s Raise lifts ground (Alt: lowered)', icon: 'model.b-raise' },
  { id: 'lower', name: 'Lower', hint: 'The surface pressed straight down, as the main editor\'s Lower (Alt: raised)', icon: 'model.b-lower' },
  { id: 'draw', name: 'Draw', hint: 'The surface pushed out under the brush (Alt: in)', icon: 'model.b-draw' },
  { id: 'clay', name: 'Clay', hint: 'Built up to a level above the surface, hollows filled first (Alt: cut down)', icon: 'model.b-clay' },
  { id: 'layer', name: 'Layer', hint: 'Raised by one even step, however often the brush passes (Alt: lowered)', icon: 'model.b-layer' },
  { id: 'inflate', name: 'Inflate', hint: 'Each vertex out along its own normal (Alt: in)', icon: 'model.b-inflate' },
  { id: 'crease', name: 'Crease', hint: 'A sharp valley drawn in (Alt: a ridge)', icon: 'model.b-crease' },
  { id: 'pinch', name: 'Pinch', hint: 'Vertices drawn towards the brush\'s middle (Alt: away)', icon: 'model.b-pinch' },
  { id: 'smooth', name: 'Smooth', hint: 'Bumps evened out (Shift does this with any brush)', icon: 'model.b-smooth' },
  { id: 'flatten', name: 'Flatten', hint: 'Towards the flat through what is under the brush', icon: 'model.b-flatten' },
  { id: 'fill', name: 'Fill', hint: 'Hollows brought up to the flat under the brush', icon: 'model.b-fill' },
  { id: 'scrape', name: 'Scrape', hint: 'Bumps taken down to the flat under the brush', icon: 'model.b-scrape' },
  { id: 'grab', name: 'Grab', hint: 'What is under the brush at the press carried with the pointer', icon: 'model.b-grab' },
  { id: 'snake', name: 'Snake hook', hint: 'What is under the brush dragged along, the brush going with it: horns, spouts', icon: 'model.b-snake' },
  { id: 'nudge', name: 'Nudge', hint: 'The surface slid along the stroke', icon: 'model.b-nudge' },
  { id: 'twist', name: 'Twist', hint: 'Turned about the brush\'s middle (Alt: the other way)', icon: 'model.b-twist' },
] as const).map((b) => ({ ...b, key: BRUSH_KEYS[b.id] }));

/** how much of a brush a vertex takes, `d2` (squared) from its middle of reach `r2` (squared) */
export type Falloff = 'soft' | 'sharp' | 'flat';
const fall = (d2: number, r2: number, how: Falloff): number => { const t = 1 - d2 / r2; return t <= 0 ? 0 : how === 'flat' ? 1 : how === 'sharp' ? t * t * t * t : t * t; };

export class Stroke {
  readonly T: Topo;
  readonly m: CarMesh;
  /** the vertices' places as the stroke has them, and as it found them */
  readonly vp: Float64Array;
  readonly vp0: Float64Array;
  /** the vertices' own normals as the stroke found them (by their triangles' areas) */
  private readonly vn: Float32Array;
  /** which vertices the brush may move (the selection's, where there is one) */
  private readonly free: Uint8Array;
  private readonly moved: Uint8Array;
  /** vertices moved since the picture last took them */
  fresh: number[] = [];
  private readonly isFresh: Uint8Array;
  private grab: { vs: number[]; w: number[]; flip: number }[] = [];
  falloff: Falloff = 'soft';
  private readonly fn0: Float32Array;
  count = 0;

  constructor(readonly o: Obj, sel: readonly number[]) {
    const T = this.T = topoOf(o), m = this.m = meshOf(o), nt = m.idx.length / 3;
    this.vp = Float64Array.from(T.vp);
    this.vp0 = T.vp;
    this.vn = new Float32Array(T.nV * 3);
    this.fn0 = new Float32Array(nt * 3);
    this.moved = new Uint8Array(T.nV);
    this.isFresh = new Uint8Array(T.nV);
    this.free = new Uint8Array(T.nV);
    const n = [0, 0, 0];
    for (let k = 0; k < nt; k++) {
      if (m.id[k] < 0) continue;
      this.faceN(k, this.vp0, n);
      this.fn0[k * 3] = n[0]; this.fn0[k * 3 + 1] = n[1]; this.fn0[k * 3 + 2] = n[2];
      for (let c = 0; c < 3; c++) { const v = T.vOf[k * 3 + c] * 3; this.vn[v] += n[0]; this.vn[v + 1] += n[1]; this.vn[v + 2] += n[2]; }
    }
    for (let v = 0; v < T.nV; v++) { const l = Math.hypot(this.vn[v * 3], this.vn[v * 3 + 1], this.vn[v * 3 + 2]) || 1; this.vn[v * 3] /= l; this.vn[v * 3 + 1] /= l; this.vn[v * 3 + 2] /= l; }
    if (sel.length) { const d = drawOf(o); for (const t of sel) { const k = d[t] ?? -1; if (k >= 0) for (let c = 0; c < 3; c++) this.free[T.vOf[k * 3 + c]] = 1; } }
    else for (let v = 0; v < T.nV; v++) this.free[v] = T.vTris[v].length ? 1 : 0;
  }

  /** (a triangle's normal times twice its area, from places `P`) */
  private faceN(k: number, P: ArrayLike<number>, out: number[]): void {
    const T = this.T, a = T.vOf[k * 3] * 3, b = T.vOf[k * 3 + 1] * 3, c = T.vOf[k * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    out[0] = uy * wz - uz * wy; out[1] = uz * wx - ux * wz; out[2] = ux * wy - uy * wx;
  }

  /** vertex `v` put at (x, y, z) (the Blender keys' moves and the clean-up tools: src/editor/model/blender.ts) */
  put(v: number, x: number, y: number, z: number): void {
    const P = this.vp;
    if (P[v * 3] === x && P[v * 3 + 1] === y && P[v * 3 + 2] === z) return;
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
    this.touch(v);
  }
  /** vertex `v`'s normal as the stroke found it */
  normal(v: number, out: THREE.Vector3): THREE.Vector3 { return out.set(this.vn[v * 3], this.vn[v * 3 + 1], this.vn[v * 3 + 2]); }

  private touch(v: number): void {
    if (!this.moved[v]) { this.moved[v] = 1; this.count++; }
    if (!this.isFresh[v]) { this.isFresh[v] = 1; this.fresh.push(v); }
  }

  /** the vertices within `r` of `at`, with how much of the brush each takes */
  private under(at: THREE.Vector3, r: number): { vs: number[]; w: number[] } {
    const P = this.vp, r2 = r * r, vs: number[] = [], w: number[] = [];
    for (let v = 0, n = this.T.nV; v < n; v++) {
      if (!this.free[v]) continue;
      const dx = P[v * 3] - at.x, dy = P[v * 3 + 1] - at.y, dz = P[v * 3 + 2] - at.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2) { vs.push(v); w.push(fall(d2, r2, this.falloff)); }
    }
    return { vs, w };
  }

  /** one touch of brush `kind` at `at` (the object's frame), facing `n`, reaching `r` metres, `amount` of its full
   *  effect (the strength times how far the pointer came); `invert`: the other way */
  dab(kind: Brush, at: THREE.Vector3, n: THREE.Vector3, r: number, amount: number, invert: boolean, dir?: THREE.Vector3): void {
    const { vs, w } = this.under(at, r), P = this.vp, T = this.T, sign = invert ? -1 : 1;
    if (!vs.length) return;
    if (kind === 'raise' || kind === 'lower') {
      const d = r * 0.6 * amount * sign * (kind === 'lower' ? -1 : 1);
      vs.forEach((v, i) => { P[v * 3 + 1] += d * w[i]; this.touch(v); });
    } else if (kind === 'draw') {
      const d = r * 0.6 * amount * sign;
      vs.forEach((v, i) => { P[v * 3] += n.x * d * w[i]; P[v * 3 + 1] += n.y * d * w[i]; P[v * 3 + 2] += n.z * d * w[i]; this.touch(v); });
    } else if (kind === 'inflate') {
      const d = r * 0.6 * amount * sign, N = this.vn;
      vs.forEach((v, i) => { P[v * 3] += N[v * 3] * d * w[i]; P[v * 3 + 1] += N[v * 3 + 1] * d * w[i]; P[v * 3 + 2] += N[v * 3 + 2] * d * w[i]; this.touch(v); });
    } else if (kind === 'pinch') {
      const k = Math.min(0.95, 0.9 * amount) * sign;
      vs.forEach((v, i) => { for (let q = 0; q < 3; q++) P[v * 3 + q] += (at.getComponent(q) - P[v * 3 + q]) * k * w[i]; this.touch(v); });
    } else if (kind === 'crease') {
      const k = Math.min(0.95, 0.8 * amount), d = -r * 0.45 * amount * sign;
      vs.forEach((v, i) => {
        const h = (P[v * 3] - at.x) * n.x + (P[v * 3 + 1] - at.y) * n.y + (P[v * 3 + 2] - at.z) * n.z;
        // (towards the brush's middle along the surface, and in: the valley's floor)
        for (let q = 0; q < 3; q++) P[v * 3 + q] += (at.getComponent(q) + n.getComponent(q) * h - P[v * 3 + q]) * k * w[i] + n.getComponent(q) * d * w[i] * w[i];
        this.touch(v);
      });
    } else if (kind === 'layer') {
      // (one step: no vertex further along the brush's way from where the stroke found it than the step)
      const cap = r * 0.4 * Math.max(0.1, Math.min(2, amount * 2)), P0 = this.vp0;
      vs.forEach((v, i) => {
        const cur = ((P[v * 3] - P0[v * 3]) * n.x + (P[v * 3 + 1] - P0[v * 3 + 1]) * n.y + (P[v * 3 + 2] - P0[v * 3 + 2]) * n.z) * sign, add = Math.max(0, Math.min(cap * w[i] - cur, cap * 0.5 * w[i])) * sign;
        if (!add) return;
        P[v * 3] += n.x * add; P[v * 3 + 1] += n.y * add; P[v * 3 + 2] += n.z * add; this.touch(v);
      });
    } else if (kind === 'nudge' || kind === 'snake') {
      if (!dir) return;
      const k = kind === 'snake' ? 1 : Math.min(1, amount) * sign;
      vs.forEach((v, i) => { P[v * 3] += dir.x * k * w[i]; P[v * 3 + 1] += dir.y * k * w[i]; P[v * 3 + 2] += dir.z * k * w[i]; this.touch(v); });
    } else if (kind === 'twist') {
      const q = new THREE.Quaternion(), p = new THREE.Vector3();
      vs.forEach((v, i) => {
        q.setFromAxisAngle(n, 0.9 * amount * sign * w[i]);
        p.set(P[v * 3] - at.x, P[v * 3 + 1] - at.y, P[v * 3 + 2] - at.z).applyQuaternion(q);
        P[v * 3] = at.x + p.x; P[v * 3 + 1] = at.y + p.y; P[v * 3 + 2] = at.z + p.z; this.touch(v);
      });
    } else if (kind === 'flatten' || kind === 'fill' || kind === 'scrape' || kind === 'clay') {
      // (the plane through their middle, facing the brush's way)
      let cx = 0, cy = 0, cz = 0, sw = 0;
      vs.forEach((v, i) => { cx += P[v * 3] * w[i]; cy += P[v * 3 + 1] * w[i]; cz += P[v * 3 + 2] * w[i]; sw += w[i]; });
      if (sw <= 0) return;
      cx /= sw; cy /= sw; cz /= sw;
      const k = Math.min(1, 1.6 * amount), lift = kind === 'clay' ? r * 0.3 * Math.min(2, amount) * sign : 0;
      vs.forEach((v, i) => {
        const h = (P[v * 3] - cx) * n.x + (P[v * 3 + 1] - cy) * n.y + (P[v * 3 + 2] - cz) * n.z - lift;
        // (Fill moves only what is below the flat, Scrape only what is above it, Clay only what is short of its level)
        if ((kind === 'fill' && h > 0) || (kind === 'scrape' && h < 0) || (kind === 'clay' && h * sign > 0)) return;
        const d = -h * k * w[i];
        P[v * 3] += n.x * d; P[v * 3 + 1] += n.y * d; P[v * 3 + 2] += n.z * d; this.touch(v);
      });
    } else if (kind === 'smooth') {
      const k = Math.min(1, 1.6 * amount), to = new Float64Array(vs.length * 3);
      vs.forEach((v, i) => {
        let x = 0, y = 0, z = 0, c = 0;
        for (const e of T.vEdges[v]) { const u = T.edges[e].a === v ? T.edges[e].b : T.edges[e].a; x += P[u * 3]; y += P[u * 3 + 1]; z += P[u * 3 + 2]; c++; }
        if (!c) { to[i * 3] = P[v * 3]; to[i * 3 + 1] = P[v * 3 + 1]; to[i * 3 + 2] = P[v * 3 + 2]; return; }
        to[i * 3] = x / c; to[i * 3 + 1] = y / c; to[i * 3 + 2] = z / c;
      });
      vs.forEach((v, i) => { for (let q = 0; q < 3; q++) P[v * 3 + q] += (to[i * 3 + q] - P[v * 3 + q]) * k * w[i]; this.touch(v); });
    }
  }

  /** Grab: what is within `r` of `at` taken hold of */
  hold(at: THREE.Vector3, r: number, flip = -1): void { this.grab.push({ ...this.under(at, r), flip }); }
  /** Grab: what was taken hold of, `by` from where the stroke found it (`strength` of it at the brush's middle) */
  carry(by: THREE.Vector3, strength: number): void {
    const P = this.vp, P0 = this.vp0, done = new Set<number>();
    // (a mirrored hold carries its vertices the mirrored way; a vertex in both goes with the first)
    for (const g of this.grab) {
      const b = [by.x, by.y, by.z];
      if (g.flip >= 0) b[g.flip] = -b[g.flip];
      g.vs.forEach((v, i) => { if (done.has(v)) return; done.add(v); const k = g.w[i] * strength; P[v * 3] = P0[v * 3] + b[0] * k; P[v * 3 + 1] = P0[v * 3 + 1] + b[1] * k; P[v * 3 + 2] = P0[v * 3 + 2] + b[2] * k; this.touch(v); });
    }
  }

  /** Align: vertices `vs` brought to one level along axis `axis` (their lowest, middle or highest, or the level given),
   *  or (`flat`) onto the flat through their middle facing the way they face. What they were brought to */
  level(vs: readonly number[], axis: 0 | 1 | 2, to: 'min' | 'mid' | 'max' | 'flat' | number): number {
    const P = this.vp;
    if (!vs.length) return 0;
    if (to === 'flat') {
      const c = [0, 0, 0], n = [0, 0, 0];
      for (const v of vs) for (let q = 0; q < 3; q++) { c[q] += P[v * 3 + q]; n[q] += this.vn[v * 3 + q]; }
      const l = Math.hypot(n[0], n[1], n[2]);
      if (l < 1e-9) return 0;
      for (let q = 0; q < 3; q++) { c[q] /= vs.length; n[q] /= l; }
      for (const v of vs) { const h = (P[v * 3] - c[0]) * n[0] + (P[v * 3 + 1] - c[1]) * n[1] + (P[v * 3 + 2] - c[2]) * n[2]; if (Math.abs(h) < 1e-7) continue; for (let q = 0; q < 3; q++) P[v * 3 + q] -= n[q] * h; this.touch(v); }
      return 0;
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of vs) { const x = P[v * 3 + axis]; if (x < lo) lo = x; if (x > hi) hi = x; }
    const at = to === 'min' ? lo : to === 'max' ? hi : to === 'mid' ? (lo + hi) / 2 : to;
    for (const v of vs) if (Math.abs(P[v * 3 + axis] - at) > 1e-7) { P[v * 3 + axis] = at; this.touch(v); }
    return at;
  }

  /** the vertices whose corners want their normals made again: those moved since `take` and their neighbours */
  private ring(vs: readonly number[]): number[] {
    const T = this.T, seen = new Set<number>(vs);
    for (const v of vs) for (const k of T.vTris[v]) for (let c = 0; c < 3; c++) seen.add(T.vOf[k * 3 + c]);
    return [...seen];
  }

  /** the normal of corner `c` of drawn triangle `k` (at vertex `v`) as the stroke has the surface: its triangles' that
   *  were smooth with it, by their areas */
  private cornerN(v: number, k: number, c: number, out: number[], n: number[]): void {
    const m = this.m, T = this.T, mv = m.idx[k * 3 + c] * 3, f = this.fn0;
    const ox = m.nrm[mv], oy = m.nrm[mv + 1], oz = m.nrm[mv + 2], ol = Math.hypot(ox, oy, oz) || 1;
    out[0] = out[1] = out[2] = 0;
    for (const j of T.vTris[v]) {
      const fl = Math.hypot(f[j * 3], f[j * 3 + 1], f[j * 3 + 2]);
      if (j !== k && (fl < 1e-20 || (f[j * 3] * ox + f[j * 3 + 1] * oy + f[j * 3 + 2] * oz) / (fl * ol) < 0.5)) continue;
      this.faceN(j, this.vp, n);
      out[0] += n[0]; out[1] += n[1]; out[2] += n[2];
    }
    const l = Math.hypot(out[0], out[1], out[2]);
    if (l < 1e-20) { out[0] = ox / ol; out[1] = oy / ol; out[2] = oz / ol; } else { out[0] /= l; out[1] /= l; out[2] /= l; }
  }

  /** what moved since the picture last took it, for the picture: each drawn vertex, how far it is from where it was
   *  found, and its normal (`put(vertex of the mesh, dx, dy, dz, nx, ny, nz)`) */
  take(put: (mv: number, dx: number, dy: number, dz: number, nx: number, ny: number, nz: number) => void): void {
    const T = this.T, m = this.m, P = this.vp, P0 = this.vp0, out = [0, 0, 0], n = [0, 0, 0];
    for (const v of this.ring(this.fresh)) for (const k of T.vTris[v]) {
      const c = cornerOf(T, k, v);
      if (c < 0) continue;
      this.cornerN(v, k, c, out, n);
      put(m.idx[k * 3 + c], P[v * 3] - P0[v * 3], P[v * 3 + 1] - P0[v * 3 + 1], P[v * 3 + 2] - P0[v * 3 + 2], Math.round(out[0] * 127), Math.round(out[1] * 127), Math.round(out[2] * 127));
    }
    for (const v of this.fresh) this.isFresh[v] = 0;
    this.fresh = [];
  }

  /** the stroke as the object's step (null: nothing moved) */
  ops(): GeoOp[] | null {
    const T = this.T, m = this.m, P = this.vp, moved: number[] = [];
    for (let v = 0; v < T.nV; v++) if (this.moved[v]) moved.push(v);
    if (!moved.length) return null;
    const corners: number[] = [], vals: number[] = [], out = [0, 0, 0], n = [0, 0, 0];
    for (const v of this.ring(moved)) for (const k of T.vTris[v]) {
      const c = cornerOf(T, k, v);
      if (c < 0 || m.id[k] < 0) continue;
      this.cornerN(v, k, c, out, n);
      corners.push(m.id[k], c);
      vals.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], Math.round(out[0] * 127), Math.round(out[1] * 127), Math.round(out[2] * 127));
    }
    return [{ op: OP.VPUT, ids: [], corners, m: vals }];
  }
}
