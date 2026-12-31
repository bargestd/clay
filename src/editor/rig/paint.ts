// The Rig mode's weight brush on the main character (src/editor/ui/HumansLibrary.tsx): which bones move each of his
// vertices, painted on him as he stands (at rest, or in the pose of the Pose mode, so a shoulder or a hip can be
// painted while it is bent). The pointer's ray is met with his triangles as posed (worked out here as the program
// does it: a garment's vertex first moved by its rings, then by its bones); every vertex within the brush's reach of
// that place is given more of the picked bone (Add), less of it (Take away), or the mean of its neighbours' shares
// (Smooth), the other bones' shares scaled so the four still make one. A dab can also be laid on the body's other
// side for the other side's bone (Mirror), and can go through every layer there (skin, each shirt, the trousers' top)
// or only the one hit. What it changed is kept as a patch against his pack's weights (src/npc/heroRig.ts), and his
// light level's weights are made from the full one's: each of its vertices takes what the nearest full-level vertex
// of the same mesh has, where that one was painted. Editor only.
import * as THREE from 'three';
import { heroRingUniform, onRings } from '../../npc/heroRings';
import { heroWeightViews, makePatch, onHeroWeights, weightsSig, type WeightsView } from '../../npc/heroRig';
import type { HeroModel, HeroPart } from '../../npc/hero';
import { N_BONE, type V3 } from '../../npc/pose';
import { mirrorBone } from '../../rig/skeleton';

export type BrushMode = 'add' | 'sub' | 'smooth';
export interface BrushOptions { bone: number; mode: BrushMode; radius: number; strength: number; mirror: boolean; through: boolean }

/** a uniform grid of points (cells `cell` m), for the nearest one */
class Grid {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly pos: Float32Array, ids: Iterable<number>, private readonly cell: number) {
    for (const v of ids) { const k = this.key(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); const c = this.cells.get(k); if (c) c.push(v); else this.cells.set(k, [v]); }
  }
  private key(x: number, y: number, z: number): number {
    const c = this.cell;
    return (Math.floor(x / c) + 512) + (Math.floor(y / c) + 512) * 1024 + (Math.floor(z / c) + 512) * 1048576;
  }
  /** the nearest point to (x, y, z) within `reach` cells; -1: none */
  nearest(x: number, y: number, z: number, reach = 1): number {
    const c = this.cell, p = this.pos;
    let best = -1, bd = Infinity;
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = -reach; k <= reach; k++) {
      const list = this.cells.get(this.key(x + i * c, y + j * c, z + k * c));
      if (!list) continue;
      for (const v of list) { const d = (p[v * 3] - x) ** 2 + (p[v * 3 + 1] - y) ** 2 + (p[v * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = v; } }
    }
    return best;
  }
}

/** his light level, for its weights to be made from the full one's */
interface Light { nv: number; sig: number; si: Uint8Array; sw: Uint8Array; baseSi: Uint8Array; baseSw: Uint8Array; near: Int32Array }

export class WeightBrush {
  private readonly view: WeightsView;
  private readonly pos: Float32Array;
  private readonly nv: number;
  private readonly parts: readonly HeroPart[];
  private readonly partOf: Uint8Array;
  private readonly ri: Uint8Array;
  private readonly rw: Uint8Array;
  /** his vertices as posed, and what they were posed with (made again when the bones or the weights change) */
  private readonly posed: Float32Array;
  private readonly posedWith = new Float32Array(N_BONE * 12);
  private stale = true;
  private nbr: { start: Uint32Array; list: Uint32Array } | null = null;
  private light: Light | null = null;
  private lightAsked: Promise<void> | null = null;
  private readonly off: () => void;
  private readonly offRings: () => void;
  private last: V3 | null = null;
  /** whether the stroke under way has changed anything */
  changed = false;

  constructor(private readonly hero: HeroModel, private readonly root: string) {
    const g = hero.geom, si = g.getAttribute('aSI').array as Uint8Array;
    const view = [...heroWeightViews()].find((v) => v.si === si);
    if (!view) throw new Error('his weights are not kept for painting');
    this.view = view;
    this.pos = g.getAttribute('position').array as Float32Array;
    this.nv = view.nv;
    this.parts = hero.parts.length ? hero.parts : [{ name: '', v0: 0, nv: this.nv, t0: 0, nt: 0, c0: 0, nct: 0 }];
    this.partOf = new Uint8Array(this.nv);
    this.parts.forEach((p, i) => this.partOf.fill(i, p.v0, p.v0 + p.nv));
    this.ri = g.getAttribute('aRI').array as Uint8Array;
    this.rw = g.getAttribute('aRW').array as Uint8Array;
    this.posed = new Float32Array(this.nv * 3);
    this.off = onHeroWeights(() => { this.stale = true; });
    this.offRings = onRings(() => { this.stale = true; });
  }

  dispose(): void { this.off(); this.offRings(); }

  /** his light level fetched (once), so each stroke can make its weights too */
  ready(): Promise<void> {
    return (this.lightAsked ??= (async () => {
      const meta = await (await fetch(`${this.root}hero.json`)).json() as { levels: { nv: number; file: string; pos: number; si: number; sw: number; parts?: HeroPart[] }[] };
      const L = meta.levels[1];
      if (!L || this.hero.level !== 0) return;
      const buf = await (await fetch(this.root + L.file)).arrayBuffer();
      const pos = new Float32Array(buf, L.pos, L.nv * 3), baseSi = new Uint8Array(buf, L.si, L.nv * 4), baseSw = new Uint8Array(buf, L.sw, L.nv * 4);
      // each of its vertices' nearest full-level vertex of the same mesh
      const near = new Int32Array(L.nv).fill(-1);
      for (const p of L.parts ?? []) {
        const full = this.parts.find((x) => x.name === p.name);
        if (!full) continue;
        const ids = Array.from({ length: full.nv }, (_, i) => full.v0 + i);
        const grid = new Grid(this.pos, ids, 0.02);
        for (let v = p.v0; v < p.v0 + p.nv; v++) {
          let u = grid.nearest(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], 1);
          if (u < 0) u = grid.nearest(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], 3);
          near[v] = u;
        }
      }
      this.light = { nv: L.nv, sig: weightsSig(L.nv, pos), si: baseSi.slice(), sw: baseSw.slice(), baseSi: baseSi.slice(), baseSw: baseSw.slice(), near };
    })());
  }

  /** his vertices as posed by `bones` (3 x 4 by rows each): a garment's first moved by its rings, as the program does */
  private pose(bones: Float32Array): void {
    let same = !this.stale;
    for (let i = 0; same && i < N_BONE * 12; i++) if (bones[i] !== this.posedWith[i]) same = false;
    if (same) return;
    this.posedWith.set(bones.subarray(0, N_BONE * 12));
    this.stale = false;
    const { pos, posed, ri, rw } = this, si = this.view.si, sw = this.view.sw, R = heroRingUniform.value;
    for (let v = 0; v < this.nv; v++) {
      let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      if (rw[v * 4]) {
        let rx = 0, ry = 0, rz = 0;
        for (let j = 0; j < 4; j++) {
          const w = rw[v * 4 + j] / 255;
          if (!w) continue;
          const r = ri[v * 4 + j] * 12;
          rx += w * (R[r] * x + R[r + 1] * y + R[r + 2] * z + R[r + 3]);
          ry += w * (R[r + 4] * x + R[r + 5] * y + R[r + 6] * z + R[r + 7]);
          rz += w * (R[r + 8] * x + R[r + 9] * y + R[r + 10] * z + R[r + 11]);
        }
        x = rx; y = ry; z = rz;
      }
      let px = 0, py = 0, pz = 0;
      for (let j = 0; j < 4; j++) {
        const w = sw[v * 4 + j] / 255;
        if (!w) continue;
        const o = Math.min(N_BONE - 1, si[v * 4 + j]) * 12;
        px += w * (bones[o] * x + bones[o + 1] * y + bones[o + 2] * z + bones[o + 3]);
        py += w * (bones[o + 4] * x + bones[o + 5] * y + bones[o + 6] * z + bones[o + 7]);
        pz += w * (bones[o + 8] * x + bones[o + 9] * y + bones[o + 10] * z + bones[o + 11]);
      }
      posed[v * 3] = px; posed[v * 3 + 1] = py; posed[v * 3 + 2] = pz;
    }
  }

  /** where a ray (the body's space) first meets what is drawn of him: the place, and the mesh it is on */
  hit(ray: THREE.Ray, bones: Float32Array, drawn: { index: ArrayLike<number>; count: number }): { at: V3; part: number; normal: V3 } | null {
    this.pose(bones);
    const P = this.posed, ix = drawn.index, o = ray.origin, d = ray.direction;
    let best = Infinity, bt = -1, bn: V3 = [0, 1, 0];
    for (let t = 0; t + 2 < drawn.count; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      // (the side facing the eye only)
      if (det < 1e-12) continue;
      const tx = o.x - P[a], ty = o.y - P[a + 1], tz = o.z - P[a + 2];
      const u = tx * px + ty * py + tz * pz;
      if (u < 0 || u > det) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const w = d.x * qx + d.y * qy + d.z * qz;
      if (w < 0 || u + w > det) continue;
      const k = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (k > 1e-4 && k < best) { best = k; bt = t; bn = [e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x]; }
    }
    if (bt < 0) return null;
    const l = Math.hypot(bn[0], bn[1], bn[2]) || 1;
    return { at: [o.x + d.x * best, o.y + d.y * best, o.z + d.z * best], part: this.partOf[ix[bt]], normal: [bn[0] / l, bn[1] / l, bn[2] / l] };
  }

  /** a stroke begun */
  begin(): void { this.last = null; this.changed = false; }

  /** a dab at `at` on mesh `part` (as `hit` gave them), if the brush has come a quarter of its reach since the last */
  dab(at: V3, part: number, o: BrushOptions): boolean {
    if (this.last && Math.hypot(at[0] - this.last[0], at[1] - this.last[1], at[2] - this.last[2]) < o.radius * 0.25) return false;
    this.last = at;
    const P = this.posed, r2 = o.radius * o.radius;
    // every vertex in reach and how much of the dab it takes (most at the middle, none at the edge)
    const amount = new Map<number, number>();
    for (let v = 0; v < this.nv; v++) {
      if (!o.through && this.partOf[v] !== part) continue;
      const dx = P[v * 3] - at[0], dy = P[v * 3 + 1] - at[1], dz = P[v * 3 + 2] - at[2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2) continue;
      const f = 1 - d2 / r2;
      amount.set(v, o.strength * f * f);
    }
    if (!amount.size) return false;
    if (o.mode === 'smooth') this.smooth(amount);
    else {
      const other = mirrorBone(o.bone);
      if (o.mirror) {
        const back = this.across(amount);
        if (other === o.bone) { for (const [v, a] of back) amount.set(v, Math.max(amount.get(v) ?? 0, a)); } else for (const [v, a] of back) this.give(v, other, o.mode === 'add' ? a : -a);
      }
      for (const [v, a] of amount) this.give(v, o.bone, o.mode === 'add' ? a : -a);
    }
    this.view.touch();
    this.stale = true;
    this.changed = true;
    return true;
  }

  /** vertex `v` given `a` more of `bone` (less where negative), its other bones' shares scaled so all make one */
  private give(v: number, bone: number, a: number): void {
    const si = this.view.si, sw = this.view.sw, o = v * 4, w = [sw[o] / 255, sw[o + 1] / 255, sw[o + 2] / 255, sw[o + 3] / 255];
    let slot = -1;
    for (let j = 0; j < 4; j++) if (w[j] > 0 && si[o + j] === bone) slot = j;
    if (slot < 0) {
      if (a <= 0) return;
      // (a free place, or the place of the bone it has least of)
      let least = 0;
      for (let j = 1; j < 4; j++) if (w[j] < w[least]) least = j;
      slot = least;
      w[slot] = 0;
      si[o + slot] = bone;
    }
    let rest = 0;
    for (let j = 0; j < 4; j++) if (j !== slot) rest += w[j];
    // (nothing else to take up what is taken away: it stays)
    if (rest < 1e-6 && a < 0) return;
    const now = Math.max(0, Math.min(1, w[slot] + a)), k = rest > 1e-6 ? (1 - now) / rest : 0;
    for (let j = 0; j < 4; j++) w[j] = j === slot ? (rest > 1e-6 ? now : 1) : w[j] * k;
    this.write(v, w);
  }

  /** four shares written as bytes that make 255 (the largest takes what rounding leaves) */
  private write(v: number, w: number[]): void {
    const sw = this.view.sw, o = v * 4;
    let sum = 0, big = 0;
    const b = w.map((x) => Math.max(0, Math.round(x * 255)));
    for (let j = 0; j < 4; j++) { sum += b[j]; if (b[j] > b[big]) big = j; }
    b[big] = Math.max(0, b[big] + 255 - sum);
    for (let j = 0; j < 4; j++) sw[o + j] = b[j];
  }

  /** each vertex in `amount` brought that far towards the mean of its neighbours' shares */
  private smooth(amount: Map<number, number>): void {
    const { start, list } = this.neighbours(), si = this.view.si, sw = this.view.sw;
    const out: [number, Float32Array][] = [];
    for (const [v, a] of amount) {
      const mean = new Float32Array(N_BONE + 30);
      let n = 0;
      for (let i = start[v]; i < start[v + 1]; i++) {
        const u = list[i];
        for (let j = 0; j < 4; j++) mean[si[u * 4 + j]] += sw[u * 4 + j] / 255;
        n++;
      }
      if (!n) continue;
      const w = new Float32Array(mean.length), k = Math.min(1, a * 2);
      for (let j = 0; j < 4; j++) w[si[v * 4 + j]] += sw[v * 4 + j] / 255;
      for (let b = 0; b < w.length; b++) w[b] = w[b] * (1 - k) + (mean[b] / n) * k;
      out.push([v, w]);
    }
    // (all read before any is written: a dab's result does not depend on the order of its vertices)
    for (const [v, w] of out) {
      const top = [...w.keys()].filter((b) => w[b] > 0).sort((a, b) => w[b] - w[a]).slice(0, 4);
      let sum = 0;
      for (const b of top) sum += w[b];
      if (sum <= 0) continue;
      const four = [0, 0, 0, 0];
      top.forEach((b, j) => { si[v * 4 + j] = b; four[j] = w[b] / sum; });
      this.write(v, four);
    }
  }

  /** a dab's vertices' partners on the body's other side, each with its partner's share of the dab: every vertex of
   *  the same mesh that stands, at rest, within 2 cm of where one of the dab's would stand mirrored (his two sides are
   *  not made of the same vertices: a vertex takes the nearest's) */
  private across(amount: Map<number, number>): Map<number, number> {
    const pos = this.pos, cell = 0.02, grid = new Map<number, number[]>(), out = new Map<number, number>();
    const key = (x: number, y: number, z: number) => (Math.floor(x / cell) + 512) + (Math.floor(y / cell) + 512) * 1024 + (Math.floor(z / cell) + 512) * 1048576;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const v of amount.keys()) {
      const x = -pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], k = key(x, y, z), c = grid.get(k);
      if (c) c.push(v); else grid.set(k, [v]);
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
    }
    for (let u = 0; u < this.nv; u++) {
      const x = pos[u * 3], y = pos[u * 3 + 1], z = pos[u * 3 + 2];
      if (x < x0 - cell || x > x1 + cell || y < y0 - cell || y > y1 + cell || z < z0 - cell || z > z1 + cell) continue;
      let best = -1, bd = cell * cell;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const list = grid.get(key(x + i * cell, y + j * cell, z + k * cell));
        if (!list) continue;
        for (const v of list) {
          if (this.partOf[v] !== this.partOf[u]) continue;
          const d = (-pos[v * 3] - x) ** 2 + (pos[v * 3 + 1] - y) ** 2 + (pos[v * 3 + 2] - z) ** 2;
          if (d < bd) { bd = d; best = v; }
        }
      }
      if (best >= 0) out.set(u, amount.get(best)!);
    }
    return out;
  }

  /** each vertex's neighbours along his triangles' edges, vertices that stand in one place (a seam's two sides) taken
   *  as one; made once */
  private neighbours(): { start: Uint32Array; list: Uint32Array } {
    if (this.nbr) return this.nbr;
    const g = this.hero.geom, pos = this.pos, nv = this.nv;
    // (one name for all the vertices at a place)
    const name = new Uint32Array(nv), seen = new Map<string, number>();
    for (let v = 0; v < nv; v++) {
      const k = `${this.partOf[v]}:${Math.round(pos[v * 3] * 1e4)},${Math.round(pos[v * 3 + 1] * 1e4)},${Math.round(pos[v * 3 + 2] * 1e4)}`;
      const f = seen.get(k);
      if (f === undefined) { seen.set(k, v); name[v] = v; } else name[v] = f;
    }
    const sets = new Map<number, Set<number>>();
    const link = (a: number, b: number) => { let s = sets.get(a); if (!s) sets.set(a, (s = new Set())); s.add(b); };
    // (every triangle of every mesh, worn now or not: the always drawn and what his clothes hide, src/npc/hero.ts)
    const kept = g.userData.hidden as { idx?: ArrayLike<number>; cidx?: ArrayLike<number> } | undefined;
    const tris: ArrayLike<number>[] = [kept?.idx ?? g.index!.array, kept?.cidx ?? []];
    for (const list of tris) for (let t = 0; t + 2 < list.length; t += 3) {
      const a = name[list[t]], b = name[list[t + 1]], c = name[list[t + 2]];
      link(a, b); link(b, a); link(b, c); link(c, b); link(a, c); link(c, a);
    }
    const start = new Uint32Array(nv + 1);
    for (let v = 0; v < nv; v++) start[v + 1] = start[v] + (sets.get(name[v])?.size ?? 0);
    const list = new Uint32Array(start[nv]);
    for (let v = 0; v < nv; v++) { let o = start[v]; for (const u of sets.get(name[v]) ?? []) list[o++] = u; }
    return (this.nbr = { start, list });
  }

  /** the patches that make his pack's weights what they are now: his full level's, and his light level's made from
   *  it (missing where it could not be read) */
  patches(): { w0: string; w1?: string } {
    const v = this.view, w0 = makePatch(v.nv, v.sig, v.baseSi, v.baseSw, v.si, v.sw), L = this.light;
    if (!L) return { w0 };
    L.si.set(L.baseSi);
    L.sw.set(L.baseSw);
    for (let u = 0; u < L.nv; u++) {
      const n = L.near[u];
      if (n < 0) continue;
      const o = n * 4;
      let diff = false;
      for (let j = 0; j < 4; j++) if (v.si[o + j] !== v.baseSi[o + j] || v.sw[o + j] !== v.baseSw[o + j]) { diff = true; break; }
      if (!diff) continue;
      L.si.set(v.si.subarray(o, o + 4), u * 4);
      L.sw.set(v.sw.subarray(o, o + 4), u * 4);
    }
    return { w0, w1: makePatch(L.nv, L.sig, L.baseSi, L.baseSw, L.si, L.sw) };
  }

  /** bone `bone`'s shares back as packed: every vertex that has it now, or had it (-1: every vertex) */
  asMade(bone: number): boolean {
    const v = this.view;
    let any = false;
    for (let u = 0; u < v.nv; u++) {
      const o = u * 4;
      let has = bone < 0, diff = false;
      for (let j = 0; j < 4; j++) {
        if ((v.sw[o + j] > 0 && v.si[o + j] === bone) || (v.baseSw[o + j] > 0 && v.baseSi[o + j] === bone)) has = true;
        if (v.si[o + j] !== v.baseSi[o + j] || v.sw[o + j] !== v.baseSw[o + j]) diff = true;
      }
      if (!has || !diff) continue;
      v.si.set(v.baseSi.subarray(o, o + 4), o);
      v.sw.set(v.baseSw.subarray(o, o + 4), o);
      any = true;
    }
    if (any) { v.touch(); this.stale = true; }
    return any;
  }

  /** how many of his vertices differ from his pack's */
  painted(): number {
    const v = this.view;
    let n = 0;
    for (let u = 0; u < v.nv; u++) {
      const o = u * 4;
      for (let j = 0; j < 4; j++) if (v.si[o + j] !== v.baseSi[o + j] || v.sw[o + j] !== v.baseSw[o + j]) { n++; break; }
    }
    return n;
  }
}

/** how many vertices each bone moves, and how much of the body in all (the sum of its shares), from four bones and
 *  shares a vertex */
export function boneShares(si: Uint8Array, sw: Uint8Array, nv: number): { count: Uint32Array; sum: Float32Array } {
  const count = new Uint32Array(64), sum = new Float32Array(64);
  for (let v = 0; v < nv; v++) for (let j = 0; j < 4; j++) {
    const w = sw[v * 4 + j];
    if (!w) continue;
    const b = Math.min(63, si[v * 4 + j]);
    count[b]++;
    sum[b] += w / 255;
  }
  return { count, sum };
}
