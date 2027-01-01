// A project's own roads drawn (the Cars pack: src/player/packs/cars.ts; playground/roads.html): the city's road materials (src/render/
// roadMaterial.ts), its texture arrays and its editor roads' drawing (../drawn.ts), as src/main.ts sets them up, with nothing of the city's in
// them. Fetched with the first road and never without one.
//
// Scales with: the pixels of road in view. Three draws however many roads (Quality.drawnRoads 0: none); laid again once a change, in a worker.
import type * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { startCrackNet } from '../../render/crackNet';
import { setAntiTile } from '../../render/antiTile';
import { setFade } from '../../render/fade';
import type { SharedUniforms } from '../../render/materials';
import { createDecalMaterial, createRoadMaterial, createRoadUniforms, loadRoadTextures, updateRoadOrigin } from '../../render/roadMaterial';
import { NOISE_TEX_BYTES, WEAR_TEX_BYTES } from '../../render/wearNoise';
import { memory } from '../../stream/memory';
import type { PathAdded } from '../../traffic/pathEdits';
import type { LayAnswer, LayAsk } from '../../workers/ownRoads.worker';
import { DrawnRoads } from '../drawn';
import type { OwnRoad } from './road';

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera; shared: SharedUniforms; q: Quality; /** the floor's height (m) */ level: number }

export function ownRoads({ renderer, scene, camera, shared, q, level }: In) {
  // (before the first material's program is made)
  setFade(q.fade, q.splatFar); setAntiTile(q.antiTile);
  const u = createRoadUniforms(q.roadWear, q.groundDetail, q.crackNet), wear = q.roadWear > 0;
  u.uReliefFar.value = q.dirtReliefFar;
  if (wear) memory.add('roadWear', WEAR_TEX_BYTES); else if (q.groundDetail > 0) memory.add('groundDetail', NOISE_TEX_BYTES);
  const solid = (): THREE.MeshStandardMaterial => createRoadMaterial(u, shared, q.roadWear, 0, q.dirtRelief, 0, q.groundDetail, [0, 0, 3], 0, true), flat = solid();
  // (it lies on the floor, flush: nearer by a hair of depth, as the city's roads over the ground)
  flat.polygonOffset = true; flat.polygonOffsetFactor = -1; flat.polygonOffsetUnits = -4;
  const worker = new Worker(new URL('../../workers/ownRoads.worker.ts', import.meta.url), { type: 'module', name: 'roads' });
  // (one at a time: DrawnRoads asks for the next when it has the last)
  const drawnRoads = (roads: OwnRoad[]): Promise<LayAnswer> => new Promise((ok, no) => {
    worker.onmessage = (e: MessageEvent<LayAnswer>) => ok(e.data);
    worker.onerror = (e) => no(new Error(e.message));
    worker.postMessage({ roads, wear, level } satisfies LayAsk);
  });
  const drawn = new DrawnRoads<OwnRoad>(scene, renderer, camera, { drawnRoads }, q.drawnRoads, { flat, raised: solid(), decal: createDecalMaterial(u, shared, q.roadWear, q.groundDetail, q.gullyDepth, q.retro), wear });
  // (flat colours until they are in, as in the city; the cracks are grown once they are)
  const textures = q.roadTex === 'none' ? Promise.resolve() : loadRoadTextures(renderer, u, q.roadTex === 'uastc' ? 'uastc' : 'etc1s', q.texAniso, false).then((r) => {
    memory.add('roadTextures', r.gpuBytes);
    return q.crackNet > 0 ? startCrackNet(renderer, u, q).then(() => undefined) : undefined;
  }).catch((e: unknown) => console.error('road textures', e));
  const now = { tris: 0, ms: 0 };
  drawn.onBuilt = (r, ms) => { now.tris = r.tris; now.ms = ms; };
  return {
    drawn, textures,
    /** the triangles drawn and what laying them took (worker ms) */
    now,
    /** the last roads set are drawn, in their pictures (checks and shots wait for it) */
    async settled(): Promise<void> { await textures; while (!drawn.idle) await new Promise((ok) => setTimeout(ok, 20)); },
    set(roads: readonly PathAdded[]): void { drawn.set(roads.map((r): OwnRoad => ({ ...r, kind: 'road' }))); },
    frame(time: number): void { u.uTime.value = time; updateRoadOrigin(u, camera); },
  };
}
export type OwnRoads = ReturnType<typeof ownRoads>;
