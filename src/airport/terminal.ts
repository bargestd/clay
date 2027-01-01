// The terminal from outside, for a page one flies away from it on: our own landmark (public/data/v1/landmarks/kotoka-t3.glb, blender/landmarks/kotoka_t3.py) laid on the plan of its inside (wasm/accra-airport), and
// the jets' stands before it. In the city the model is there by itself; the page needs it once, when the first jet is flown.
// Cost: two draws (its walls, its glass), made once (about 1.2 MB fetched); nothing in a frame.
import * as THREE from 'three';
import { buildLandmark } from '../gen/landmark';
import type { TerrainSampler } from '../gen/terrainSampler';
import { createHeroMaterials } from '../render/heroMaterial';
import type { SharedUniforms } from '../render/materials';
import { geometry } from '../render/landmarks';
import { memory } from '../stream/memory';
import type { Quality } from '../core/quality';

/** the pier's corner on the model's site and the way the pier runs (the site's outline way/598559575, its corners 5 and 20); the inside's own numbers for the same corner (bridges.rs: x = s - 188, y = FACE - d) */
const CORNER = [-32.78, -180.69], ALONG = [0.3866521816, 0.9222256180], INSIDE = [-188, -55.28];
/** the model's departures level is 6.5 m over its site's 0, the inside's is 0 */
const LEVEL = -6.5, APRON = -7.5;
export async function terminal(shared: SharedUniforms, q: Quality): Promise<THREE.Group> {
  const glb = await fetch(`${import.meta.env.BASE_URL}data/v1/landmarks/kotoka-t3.glb`).then((r) => { if (!r.ok) throw new Error(`the terminal: ${r.status}`); return r.arrayBuffer(); });
  // (its links and canopies hang on the ground under them: the apron and the forecourt, both 1 m below the site's 0 here)
  const land = { heightAt: (x: number, y: number) => (x === 0 && y === 0 ? 0 : APRON - LEVEL) } as unknown as TerrainSampler, m = buildLandmark(glb, [0, 0], [0, 0], land), mats = createHeroMaterials(shared, 1e5, false, q.facadeRelief, q.grassCanopy, q.groundDetail), g = new THREE.Group();
  for (const [part, mat, glass] of [[m.opaque, mats.landmark, false], [m.glass, mats.landmarkGlass, true], [m.clear, mats.landmarkClear, false]] as const) { if (!part) continue; const o = new THREE.Mesh(geometry(part, glass, []), mat); o.name = `terminal_${glass ? 'glass' : 'walls'}`; o.castShadow = !glass; o.receiveShadow = true; g.add(o); memory.add('planes', part.positions.byteLength * 3); }
  const [c, s] = ALONG, [x, y] = CORNER; g.rotation.y = -Math.atan2(s, c); g.position.set(INSIDE[0] - (x * c + y * s), LEVEL, -(INSIDE[1] - (-x * s + y * c))); g.updateMatrixWorld(true); return g;
}
