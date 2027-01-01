// The buildings open at the ground and the fuel stations, near the camera on Low and Medium (Quality.openNear; the mesh is
// src/gen/opens.ts's, made in Rust in a worker).
//
// There each building is a closed block in its chunk's one mesh (src/stream/layers.ts buildingLayer), its open ones first in
// the index. A chunk near enough has a second mesh: those blocks again, and the same buildings open, the one dithered into
// the other by how far the camera is from the building (src/render/materials.ts, OPEN_NEAR). While that mesh is in the scene
// the chunk's own is drawn without them (a draw range: nothing is uploaded again), whichever of the two came first.
//
// Cost (perf-gate): per chunk that has any and is within Quality.openNear: a draw call, and its forms' triangles while they
// show (a form that is all closed, or a block that is all open, is put outside the view by its vertices: no pixels). Nothing
// a frame on the main thread. With Quality.openNear 0 the layer is not made.
import * as THREE from 'three';
import type { Quality } from '../core/quality';
import type { Forecourts } from '../fuel/forecourt';
import type { Manifest } from '../data/manifest';
import { openSites } from '../gen/openSites';
import type { Frame } from '../geo/frame';
import { warmPrograms } from '../render/warm';
import { chunkGeometry, meshBytes, named, staged } from './layers';
import type { Cell, LayerSpec } from './streaming';

/** the camera's height that counts for nothing: a building's own (m; materials.ts OPEN_NEAR has the same) */
export const OPEN_ABOVE = 40;

const bases = new Map<number, THREE.Mesh>(), nears = new Map<number, THREE.Mesh>();
function pair(key: number): void {
  const b = bases.get(key);
  b?.geometry.setDrawRange(nears.has(key) ? (b.userData.head as number) : 0, Infinity);
}
function swap(of: Map<number, THREE.Mesh>, key: number, mesh: THREE.Mesh, on: boolean): void {
  if (on) of.set(key, mesh);
  // (one built again is in before the old goes, or after: only its own is taken out)
  else if (of.get(key) === mesh) of.delete(key);
  else return;
  pair(key);
}
/** a chunk's own mesh came or went; `userData.head`: how many of its indices are its open buildings' blocks (0: none) */
export function openBase(key: number, objects: readonly THREE.Object3D[], on: boolean): void {
  for (const o of objects) if (o.userData.head) swap(bases, key, o as THREE.Mesh, on);
}

/** `forecourts`: where the pumps of the fuel stations in it go, with what stands by them */
export function openLayer(material: THREE.Material, q: Quality, frame: Frame, manifest: Manifest, scene: THREE.Scene, forecourts: Forecourts | null = null): LayerSpec {
  const files = new Map(manifest.packs.map((p) => [p.i * 4096 + p.j, p.file])), per = frame.chunksPerPack, sites: Cell[] = [];
  for (const [ci, cj, x0, y0, x1, y1] of openSites().values()) {
    const pi = Math.floor(ci / per), pj = Math.floor(cj / per), file = files.get(pi * 4096 + pj);
    if (file) sites.push({ ci: sites.length, cj: ci * 4096 + cj, key: ci * 4096 + cj, x0, y0, x1, y1, file, roadFile: null, wallFile: null, affinity: pj * 64 + pi, dist: Infinity });
  }
  // its program first used while the city loads: a triangle of no size in the real ones' layout
  const none = chunkGeometry({ ci: 0, cj: 0, buildings: 0, positions: new Float32Array(9), uvs: new Float32Array(6), colors: new Uint8Array(12), around: new Int16Array(12), indices: new Uint16Array(3), bounds: new Float32Array(6), genMs: 0 }, []);
  const warmed = warmPrograms(scene, [named(new THREE.Mesh(none, material), 'chunk_open_warm')]);
  const R = q.openNear;
  return {
    kind: 'opens', memKind: 'buildings', bias: 0.6, sites,
    radius: (agl) => Math.sqrt(Math.max(0, R * R - Math.max(0, agl - OPEN_ABOVE) ** 2)),
    bytes: (r) => meshBytes(r.mesh),
    gen: (r) => (r.mesh ? { ms: r.mesh.genMs, items: r.mesh.buildings } : null),
    update: () => { warmed(); },
    ...staged((_c, r) => {
      const m = r.mesh, bufs: THREE.BufferAttribute[] = [];
      if (!m) return null;
      const mesh = named(new THREE.Mesh(chunkGeometry(m, bufs), material), `chunk_open_${_c.cj >> 12}_${_c.cj & 4095}`);
      return { objects: [mesh], bufs, bytes: meshBytes(m), tris: m.indices.length / 3, items: 0 };
    }, (c, r, b) => { swap(nears, c.cj, b.objects[0] as THREE.Mesh, true); if (r.mesh?.things) forecourts?.set(c.key, r.mesh.things); }),
    detach(c, a) { swap(nears, c.cj, a.objects[0] as THREE.Mesh, false); forecourts?.set(c.key, null); },
  };
}
