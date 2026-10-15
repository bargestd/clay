// Power lines placed in the editor (src/render/powerLines.ts), made in the place worker: by 500 m block, the poles'
// matrices (concrete and timber apart: one instanced draw each) with which line each is, and the wires (three
// conductors and the low-voltage line between each pole and the next, sagging as the city's cables do) as line
// segments, each with its bounding sphere.
import * as THREE from 'three';
import type { TerrainSampler } from '../terrainSampler';
import type { PowerLinePlace } from '../../render/powerLines';

/** the city's pole: its height, and its wires (offset across the line, height on the pole, sag a metre of span) */
export const POLE_H = 9.2;
const WIRES = [[0.62, 8.62, 0.022], [-0.62, 8.62, 0.025], [0, 7.4, 0.032]] as const;
const BLOCK = 500;

/** where a line's poles stand (local m), in order */
export function polesOf(l: PowerLinePlace): [number, number][] {
  const n = Math.max(2, Math.round(l.poles)), c = Math.cos(l.turn), s = Math.sin(l.turn), out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const t = -((n - 1) * l.interval) / 2 + i * l.interval;
    out.push([l.x + c * t, l.y + s * t]);
  }
  return out;
}

export interface LinesBlock {
  bx: number; by: number;
  poles: { timber: boolean; m: Float32Array; ids: string[]; sphere: number[] }[];
  wires: Float32Array | null; wsphere: number[];
}

const sphereOf = (pts: Float32Array, pad: number): number[] => {
  const b = new THREE.Box3();
  for (let i = 0; i < pts.length; i += 3) b.expandByPoint(new THREE.Vector3(pts[i], pts[i + 1], pts[i + 2]));
  const s = b.getBoundingSphere(new THREE.Sphere());
  return [s.center.x, s.center.y, s.center.z, s.radius + pad];
};

export function linesGeometry(list: readonly PowerLinePlace[], terrain: TerrainSampler): LinesBlock[] {
  const byBlock = new Map<string, PowerLinePlace[]>();
  for (const l of list) {
    if (l.hidden) continue;
    const k = `${Math.floor(l.x / BLOCK)},${Math.floor(l.y / BLOCK)}`;
    let a = byBlock.get(k);
    if (!a) byBlock.set(k, (a = []));
    a.push(l);
  }
  const out: LinesBlock[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, lines] of byBlock) {
    const [bx, by] = k.split(',').map(Number), blk: LinesBlock = { bx, by, poles: [], wires: null, wsphere: [0, 0, 0, 0] };
    for (const timber of [false, true]) {
      const ls = lines.filter((l) => !!l.timber === timber);
      const n = ls.reduce((a, l) => a + Math.max(2, Math.round(l.poles)), 0);
      if (!n) continue;
      const mats = new Float32Array(n * 16), at = new Float32Array(n * 3), ids: string[] = [];
      let i = 0;
      for (const l of ls) {
        // the cross-arm across the line
        q.setFromAxisAngle(up, l.turn + Math.PI / 2);
        s.set(1, l.height / POLE_H, 1);
        for (const [x, y] of polesOf(l)) {
          const h = terrain.heightAt(x, y);
          m.compose(p.set(x, h, -y), q, s).toArray(mats, i * 16);
          at.set([x, h + l.height / 2, -y], i * 3);
          ids.push(l.id);
          i++;
        }
      }
      blk.poles.push({ timber, m: mats, ids, sphere: sphereOf(at, 12) });
    }
    const pos: number[] = [];
    for (const l of lines) {
      const ps = polesOf(l), sc = l.height / POLE_H, nx = -Math.sin(l.turn), ny = Math.cos(l.turn);
      for (let k2 = 0; k2 + 1 < ps.length; k2++) {
        const [x0, y0] = ps[k2], [x1, y1] = ps[k2 + 1], len = Math.hypot(x1 - x0, y1 - y0);
        const h0 = terrain.heightAt(x0, y0), h1 = terrain.heightAt(x1, y1);
        for (const [off, top, sagF] of WIRES) {
          const sag = sagF * len;
          let px = 0, py = 0, pz = 0;
          for (let sg = 0; sg <= 8; sg++) {
            const f = sg / 8, x = x0 + (x1 - x0) * f + nx * off, y = y0 + (y1 - y0) * f + ny * off;
            const z = h0 + (h1 - h0) * f + top * sc - sag * 4 * f * (1 - f);
            if (sg) pos.push(px, pz, -py, x, z, -y);
            px = x; py = y; pz = z;
          }
        }
      }
    }
    if (pos.length) { blk.wires = new Float32Array(pos); blk.wsphere = sphereOf(blk.wires, 1); }
    out.push(blk);
  }
  return out;
}
