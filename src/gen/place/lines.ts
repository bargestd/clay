// Power lines placed in the editor (src/render/powerLines.ts), made in the place worker: by 500 m block, the poles'
// matrices (one instanced draw for each look of pole there: its kind, arrangement and wire count, src/data/
// powerLines.ts poleKey) with which line each is, the street lamps on them (one draw), and the wires (each of the
// pole's layout, between each pole and the next, sagging as the city's cables do; a tower's earth wire over its peak)
// as line segments, each with its bounding sphere. On High and Ultra (Quality.powerNear) the wires again as ribbons, for
// the cables close up (src/render/powerLines.ts: a strip turned to the camera in the vertex shader, as wide as the
// conductor, shaded round and stranded).
import * as THREE from 'three';
import type { TerrainSampler } from '../terrainSampler';
import type { PowerLinePlace } from '../../render/powerLines';
import { layoutOf, lookOf, poleKey, POLE_SPECS } from '../../data/powerLines';

/** the city's pole's height */
export const POLE_H = 9.2;
const BLOCK = 500;

/** where a line's poles stand (local m), in order */
export function polesOf(l: PowerLinePlace): [number, number][] {
  return polesAlong(l).map((p) => [p.x, p.y]);
}

const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** two nodes either side of a gap this near (m) stand on one pole: one part ends where the next begins (a Break apart
 *  leaves its two ends 0.4 m apart), the wires of both on it; along a run, nodes this near (m) are one pole */
export const ONE_POLE = 0.5, SAME_POLE = 0.1;

/** a pole: where it stands (local m), which way the line runs there (radians from east, anticlockwise), the node it
 *  stands on (-1: one put between nodes, a line saved before 7 Nov 2026) and a second node it stands on (two ends
 *  either side of a gap, -1: none), and whether wires run to it from the pole before */
export interface PoleAt { x: number; y: number; a: number; node: number; also: number; wired: boolean }

/**
 * Where a line's poles stand. A line drawn in the editor (`pts`, Kobina, 16 Oct 2026: power lines drawn and edited as
 * walls and rivers are) has a pole on every node, turned halfway between the runs either side (an end of a part: along
 * its run), the wires strung from each to the next but over a gap (`gaps`, Kobina, 7 Nov 2026: "power lines having the
 * path node behaviour so I can add poles at nodes and lines become paths"). A line saved before that keeps its
 * `interval`: between its nodes as many poles more as keep them no further apart. One put down before 16 Oct 2026 is a
 * straight run of `poles` along `turn`.
 */
export function polesAlong(l: PowerLinePlace): PoleAt[] { return polesAt(l); }
function polesAt(l: PowerLinePlace): PoleAt[] {
  const q = l.pts, out: PoleAt[] = [];
  // (a pole of the city's standing alone, picked in the editor: a line of one pole)
  if (q?.length === 1) return [{ x: q[0][0], y: q[0][1], a: l.turn, node: 0, also: -1, wired: false }];
  if (!q || q.length < 2) {
    const n = Math.max(2, Math.round(l.poles)), c = Math.cos(l.turn), s = Math.sin(l.turn), iv = l.interval ?? 40;
    for (let i = 0; i < n; i++) {
      const t = -((n - 1) * iv) / 2 + i * iv;
      out.push({ x: l.x + c * t, y: l.y + s * t, a: l.turn, node: -1, also: -1, wired: i > 0 });
    }
    return out;
  }
  const gaps = l.gaps ?? [], iv = l.interval ? Math.max(5, l.interval) : Infinity;
  const runs = (k: number) => k >= 0 && k < q.length - 1 && !gaps.includes(k);
  const dirOf = (k: number) => Math.atan2(q[k + 1][1] - q[k][1], q[k + 1][0] - q[k][0]);
  const far = (k: number) => Math.hypot(q[k + 1][0] - q[k][0], q[k + 1][1] - q[k][1]) >= SAME_POLE;
  for (let s = 0; s < q.length; s++) {
    // the runs either side that are there and have a length
    const before = runs(s - 1) && far(s - 1) ? dirOf(s - 1) : null, after = runs(s) && far(s) ? dirOf(s) : null;
    const a = before === null ? (after ?? l.turn) : after === null ? before : before + wrapA(after - before) / 2;
    const prev = out[out.length - 1];
    if (prev && s > 0) {
      const d = Math.hypot(q[s][0] - q[s - 1][0], q[s][1] - q[s - 1][1]);
      // (on the pole before: across a gap, the next part's start on the last part's end, halfway between the two; along a
      // run, a node on the node before)
      if (prev.node === s - 1 && ((!runs(s - 1) && d < ONE_POLE) || (runs(s - 1) && d < SAME_POLE))) {
        if (!runs(s - 1)) { prev.x = (prev.x + q[s][0]) / 2; prev.y = (prev.y + q[s][1]) / 2; }
        if (after !== null) prev.a = prev.wired || before !== null ? prev.a + wrapA(after - prev.a) / 2 : after;
        prev.also = s;
        continue;
      }
    }
    out.push({ x: q[s][0], y: q[s][1], a, node: s, also: -1, wired: runs(s - 1) && s > 0 });
    // (a line saved with an interval: the poles it had between its nodes)
    if (after !== null && iv < Infinity) {
      const len = Math.hypot(q[s + 1][0] - q[s][0], q[s + 1][1] - q[s][1]), n = Math.max(1, Math.ceil(len / iv - 1e-6));
      for (let k = 1; k < n; k++) out.push({ x: q[s][0] + ((q[s + 1][0] - q[s][0]) * k) / n, y: q[s][1] + ((q[s + 1][1] - q[s][1]) * k) / n, a: after, node: -1, also: -1, wired: true });
    }
  }
  return out;
}

export interface LinesBlock {
  bx: number; by: number;
  /** the poles of each look (`key`: src/data/powerLines.ts poleKey) */
  poles: { key: string; m: Float32Array; ids: string[]; sphere: number[] }[];
  /** the street lamps on them */
  lamps: { m: Float32Array; ids: string[]; sphere: number[] } | null;
  wires: Float32Array | null; wsphere: number[];
  /** whose the wires are: a line's id and its first segment and the one after its last (a segment is 6 floats) */
  wireIds: { id: string; from: number; to: number }[];
  /** the wires as ribbons (asked for: the cables close up): a vertex either side of each point along a wire, `pos` the
   *  point (world m), `wire` its direction along the wire and its radius (m, negative on the one side), `along` how far
   *  along its span (m), `index` two triangles a stretch */
  ribbon: { pos: Float32Array; wire: Float32Array; along: Float32Array; index: Uint16Array | Uint32Array } | null;
}

const sphereOf = (pts: Float32Array, pad: number): number[] => {
  const b = new THREE.Box3();
  for (let i = 0; i < pts.length; i += 3) b.expandByPoint(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
  const s = b.getBoundingSphere(new THREE.Sphere());
  return [s.center.x, s.center.y, s.center.z, s.radius + pad];
};

/**
 * The lines' poles, lamps and wires in blocks. `knocked` is what the game did to poles (src/game/broken.ts knocked:
 * records of six, east, north, the way a leant one's top went, east and north, the angle, 1 down): a pole down is left
 * out (the game draws it falling and lying), its lamp with it, and its wires hang from the pole before or after it to
 * the ground at its foot (both its neighbours down: along the ground); a pole leant over stands turned about its foot,
 * its lamp with it, and its wires' ends go where its top went, the wire with them less and less towards its other end
 * (Kobina, 7 Nov 2026: "they either tilt in place or fall; with their cable moved to match new position").
 */
export function linesGeometry(list: readonly PowerLinePlace[], terrain: TerrainSampler, near = false, knocked: Float32Array | null = null): LinesBlock[] {
  const kn = knocked ?? new Float32Array(0), K = { dx: 0, dy: 0, a: 0 };
  /** what the game did to the pole at (x, y): 0 nothing, 1 down, 2 leant over (its lean into K) */
  const knockAt = (x: number, y: number): 0 | 1 | 2 => {
    let r: 0 | 1 | 2 = 0;
    for (let o = 0; o + 5 < kn.length; o += 6) {
      if ((kn[o] - x) ** 2 + (kn[o + 1] - y) ** 2 >= 0.36) continue;
      if (kn[o + 5]) return 1;
      K.dx = kn[o + 2]; K.dy = kn[o + 3]; K.a = kn[o + 4]; r = 2;
    }
    return r;
  };
  const lq = new THREE.Quaternion(), lax = new THREE.Vector3(), lv = new THREE.Vector3();
  /** the lean in K as a turn about a foot (about the level axis across the way the top went: up x it, three's axes) */
  const leanQ = (): THREE.Quaternion => lq.setFromAxisAngle(lax.set(-K.dy, 0, -K.dx), K.a);
  /** where a point (three's axes) goes with the pole whose foot is (fx, fh, fy local) leant as K says, less the point */
  const leanMove = (px: number, pz: number, py: number, fx: number, fh: number, fy: number, out: number[]): void => {
    lv.set(px - fx, pz - fh, -py + fy).applyQuaternion(leanQ());
    out[0] = fx + lv.x - px; out[1] = fh + lv.y - pz; out[2] = -fy + lv.z + py;
  };
  // (each line's poles worked out once)
  const polesMemo = new Map<PowerLinePlace, PoleAt[]>();
  const polesAlong = (l: PowerLinePlace): PoleAt[] => { let p = polesMemo.get(l); if (!p) polesMemo.set(l, (p = polesAt(l))); return p; };
  const byBlock = new Map<string, PowerLinePlace[]>();
  for (const l of list) {
    if (l.hidden) continue;
    const k = `${Math.floor(l.x / BLOCK)},${Math.floor(l.y / BLOCK)}`;
    let a = byBlock.get(k);
    if (!a) byBlock.set(k, (a = []));
    a.push(l);
  }
  const out: LinesBlock[] = [];
  const D0 = [0, 0, 0], D1 = [0, 0, 0];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, lines] of byBlock) {
    const [bx, by] = k.split(',').map(Number), blk: LinesBlock = { bx, by, poles: [], lamps: null, wires: null, wsphere: [0, 0, 0, 0], ribbon: null, wireIds: [] };
    // the lines by the look of their poles
    const byLook = new Map<string, PowerLinePlace[]>();
    for (const l of lines) {
      const o = lookOf(l), key = poleKey(o.kind, o.arrange, o.wires, o.timber);
      let a = byLook.get(key);
      if (!a) byLook.set(key, (a = []));
      a.push(l);
    }
    for (const [key, ls] of byLook) {
      const n = ls.reduce((a, l) => a + polesAlong(l).filter((pa) => !kn.length || knockAt(pa.x, pa.y) !== 1).length, 0);
      if (!n) continue;
      const mats = new Float32Array(n * 16), at = new Float32Array(n * 3), ids: string[] = [];
      let i = 0;
      for (const l of ls) {
        // the cross-arm across the line (at a corner, across the middle of its turn), the pole stretched to the line's height
        s.set(1, l.height / POLE_SPECS[lookOf(l).kind].ref, 1);
        for (const { x, y, a } of polesAlong(l)) {
          const hit = kn.length ? knockAt(x, y) : 0;
          if (hit === 1) continue;
          q.setFromAxisAngle(up, a + Math.PI / 2);
          if (hit === 2) q.premultiply(leanQ());
          const h = terrain.heightAt(x, y);
          m.compose(p.set(x, h, -y), q, s).toArray(mats, i * 16);
          at.set([x, h + l.height / 2, -y], i * 3);
          ids.push(l.id);
          i++;
        }
      }
      blk.poles.push({ key, m: mats, ids, sphere: sphereOf(at, lookOf(ls[0]).kind === 'pylon' ? 30 : 12) });
    }
    // the street lamps: on the poles standing on the nodes a line has lamps at (a tower has none), over the side it says
    const lampAt: number[] = [], lampIds: string[] = [];
    for (const l of lines) {
      if (!l.lamps?.length || lookOf(l).kind === 'pylon' || !l.pts) continue;
      const on = new Set(l.lamps);
      for (const { x, y, a, node, also } of polesAlong(l)) {
        if (!(on.has(node) || on.has(also)) || (kn.length && knockAt(x, y) === 1)) continue;
        lampAt.push(x, y, a + (l.lampSide === -1 ? -Math.PI / 2 : Math.PI / 2));
        lampIds.push(l.id);
      }
    }
    if (lampIds.length) {
      const n = lampIds.length, mats = new Float32Array(n * 16), at = new Float32Array(n * 3);
      s.set(1, 1, 1);
      for (let i = 0; i < n; i++) {
        const x = lampAt[i * 3], y = lampAt[i * 3 + 1], h = terrain.heightAt(x, y);
        q.setFromAxisAngle(up, lampAt[i * 3 + 2]);
        if (kn.length && knockAt(x, y) === 2) q.premultiply(leanQ());
        m.compose(p.set(x, h, -y), q, s).toArray(mats, i * 16);
        at.set([x, h + 6.7, -y], i * 3);
      }
      blk.lamps = { m: mats, ids: lampIds, sphere: sphereOf(at, 2) };
    }
    const pos: number[] = [], rp: number[] = [], rw: number[] = [], ra: number[] = [], ri: number[] = [];
    for (const l of lines) {
      const ps = polesAlong(l), look = lookOf(l), sc = l.height / POLE_SPECS[look.kind].ref, wires = layoutOf(look.kind, look.arrange, look.wires).wires;
      const from = pos.length / 6;
      for (let k2 = 0; k2 + 1 < ps.length; k2++) {
        // (each end on its own pole's cross-arm: a corner pole's is turned; none over a gap)
        if (!ps[k2 + 1].wired) continue;
        const { x: x0, y: y0, a: a0 } = ps[k2], { x: x1, y: y1, a: a1 } = ps[k2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
        const n0x = -Math.sin(a0), n0y = Math.cos(a0), n1x = -Math.sin(a1), n1y = Math.cos(a1);
        const h0 = terrain.heightAt(x0, y0), h1 = terrain.heightAt(x1, y1), segs = len > 100 ? 16 : 8;
        // (what the game did to the poles at either end)
        const k0 = kn.length ? knockAt(x0, y0) : 0, L0 = { ...K }, k1 = kn.length ? knockAt(x1, y1) : 0, L1 = { ...K };
        for (const { off, h: top, up = 0, sag: sagF, r } of wires) {
          const sag = sagF * len, base = rp.length / 3;
          // (a leant end's move, from the end as it was)
          if (k0 === 2) { Object.assign(K, L0); leanMove(x0 + n0x * off, h0 + top * sc + up, y0 + n0y * off, x0, h0, y0, D0); } else D0.fill(0);
          if (k1 === 2) { Object.assign(K, L1); leanMove(x1 + n1x * off, h1 + top * sc + up, y1 + n1y * off, x1, h1, y1, D1); } else D1.fill(0);
          const top0 = h0 + top * sc + up + D0[1], top1 = h1 + top * sc + up + D1[1];
          let px = 0, py = 0, pz = 0;
          for (let sg = 0; sg <= segs; sg++) {
            const f = sg / segs;
            const x = x0 + (x1 - x0) * f + (n0x + (n1x - n0x) * f) * off + D0[0] * (1 - f) + D1[0] * f;
            const y = y0 + (y1 - y0) * f + (n0y + (n1y - n0y) * f) * off - D0[2] * (1 - f) - D1[2] * f;
            let z = h0 + (h1 - h0) * f + top * sc + up - sag * 4 * f * (1 - f) + D0[1] * (1 - f) + D1[1] * f;
            // (a pole down: the wire hangs slack from the end still up to the ground at its foot, low most of the way;
            // both down, along the ground: as src/game/cables.ts hangs the city's)
            if (k0 === 1 || k1 === 1) {
              const g = terrain.heightAt(x, y) + 0.04, u = k0 === 1 && k1 !== 1 ? 1 - f : f, hi = k0 === 1 ? top1 : top0;
              z = k0 === 1 && k1 === 1 ? g : Math.max(g, g + (hi - g) * (1 - u) * (1 - u));
            }
            if (sg) pos.push(px, pz, -py, x, z, -y);
            px = x; py = y; pz = z;
            if (!near) continue;
            // (the wire's direction there: the curve's derivative, in the scene's axes)
            const tx = x1 - x0 + (n1x - n0x) * off, ty = y1 - y0 + (n1y - n0y) * off, tz = h1 - h0 - sag * 4 * (1 - 2 * f);
            for (const side of [-1, 1]) { rp.push(x, z, -y); rw.push(tx, tz, -ty, side * r); ra.push(f * len); }
            if (sg) { const a = base + (sg - 1) * 2; ri.push(a, a + 1, a + 3, a, a + 3, a + 2); }
          }
        }
      }
      if (pos.length / 6 > from) blk.wireIds.push({ id: l.id, from, to: pos.length / 6 });
    }
    if (pos.length) { blk.wires = new Float32Array(pos); blk.wsphere = sphereOf(blk.wires, 1); }
    if (ri.length) blk.ribbon = { pos: new Float32Array(rp), wire: new Float32Array(rw), along: new Float32Array(ra), index: rp.length / 3 > 65535 ? new Uint32Array(ri) : new Uint16Array(ri) };
    out.push(blk);
  }
  return out;
}
