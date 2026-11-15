// The compound gates' models, made in the place worker (src/workers/place.worker.ts) for src/render/gates.ts: a look
// (src/render/kit/gateLook.ts) at a width, height and level built by the kit (src/render/kit/gates.ts), its vertices
// merged where they are the same, as plain arrays to transfer. A few to 20 ms a model here, never on the page.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { gateModel, pierLamp } from '../../render/kit/gates';

export interface GateGeo {
  position: Float32Array; normal: Float32Array; color: Uint8Array; aKUv: Float32Array; aKit: Uint8Array; index: Uint32Array;
  /** triangles, and how long it took (ms) */
  tris: number; ms: number;
}

/** `look` a packed look, or -1 a pier's lamp (lod 0 near, else far) */
export function gateGeometry(look: number, w: number, h: number, lod: number): GateGeo {
  const t0 = performance.now();
  const raw = (look < 0 ? pierLamp(lod === 0) : gateModel(look, w, h, lod)).done().single ?? new THREE.BufferGeometry();
  const g = raw.getAttribute('position') ? mergeVertices(raw, 1e-4) : raw;
  const a = (n: string) => g.getAttribute(n)?.array;
  const n = g.getAttribute('position')?.count ?? 0;
  const index = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  const out: GateGeo = {
    position: (a('position') as Float32Array) ?? new Float32Array(0), normal: (a('normal') as Float32Array) ?? new Float32Array(0),
    color: (a('color') as Uint8Array) ?? new Uint8Array(0), aKUv: (a('aKUv') as Float32Array) ?? new Float32Array(0),
    aKit: (a('aKit') as Uint8Array) ?? new Uint8Array(0), index, tris: index.length / 3, ms: 0,
  };
  raw.dispose(); g.dispose();
  out.ms = performance.now() - t0;
  return out;
}

export const gateTransfer = (g: GateGeo): Transferable[] => [g.position.buffer, g.normal.buffer, g.color.buffer, g.aKUv.buffer, g.aKit.buffer, g.index.buffer];
