// The telecom masts in the editor's asset library (Kobina, 19 Dec 2026: src/render/masts.ts). A card places one as any
// asset is placed (world.json `assets`, src/editor/modules/placedAssets.tsx), but it is not built as a model of its own:
// its placement becomes a record for the masts' renderer, so it is the same mesh, levels, material and ageing, one more
// instance and no draw of its own. Each has a box in its own frame for the editor's pick and selection box (its foot at
// y 0).
import * as THREE from 'three';
import { assetStore, type AssetDef } from '../editor/vendor/sculptor/modules/assets/assetRegistry';
import type { AssetPlace } from '../data/worldEdits';
import type { TerrainSampler } from '../gen/terrainSampler';

/** a box in the model's frame: its middle (x across, y up, z ahead: the front is -z) and size */
type Box = [number, number, number, number, number, number];
interface GameProp {
  id: string; name: string; icon: string; tags: string;
  /** its kind's number */
  variant: number;
  box: Box;
}

const GAME_PROPS: GameProp[] = [];
// the telecom masts (Kobina, 19 Dec 2026: src/render/masts.ts): `variant` the kind (tools/masts/mastmesh MASTS, in its
// order): id, name, height, radius (m), guy wires, compound (a rooftop one has none)
const MAST_KINDS: [string, string, number, number, boolean, boolean][] = [
  ['tower53', 'Lattice tower, splayed legs (53 m)', 53.1, 5, false, true], ['lattice43', 'Lattice tower (43 m)', 42.8, 4.3, false, true],
  ['lattice34', 'Lattice tower, railed foot (34 m)', 34.2, 3.3, true, true], ['lattice33', 'Lattice mast, guyed (33 m)', 32.9, 3.3, true, true],
  ['ladder28', 'Ladder mast, guyed (28 m)', 28.4, 2.5, true, true], ['monopole20', 'Monopole with a platform (27 m)', 27.5, 3, false, true],
  ['monopole27', 'Monopole, three sectors (27 m)', 26.9, 4.2, true, true], ['bands20', 'Lattice mast, red and white (20 m)', 19.7, 1.9, true, true],
  ['lattice19', 'Lattice mast, red panels (20 m)', 19.6, 3.2, true, true], ['guyed21', 'Guyed pole (21 m)', 21.5, 1.1, true, true],
  ['lattice20', 'Lattice mast, slim (20 m)', 20, 1.4, false, true], ['roof14', 'Rooftop lattice (14 m)', 14.1, 1.1, false, false],
  ['tripod12', 'Rooftop tripod (12 m)', 11.8, 2.3, false, false], ['pole10', 'Rooftop pole (10 m)', 10, 1.2, false, false],
  ['tripod6', 'Rooftop tripod, small (6 m)', 6.3, 1.7, false, false], ['sled6', 'Rooftop antennas on a sled (6 m)', 5.7, 1.4, false, false],
];
/** half the side of each one's compound (m; mastmesh `yard`) */
const MAST_YARD = [4.87, 3.4, 3.97, 2.71, 2.7, 2.7, 2.92, 2.7, 3.45, 2.7, 2.7, 0, 0, 0, 0, 0];
MAST_KINDS.forEach(([id, name, h, r], k) => GAME_PROPS.push({ id: `accra/telecom/${id}`, name, icon: '📡', tags: 'telecom mast antenna antennae tower cell phone network mtn telecel radio dish pole',
  variant: k, box: [0, h / 2, 0, 2 * r, h, 2 * r] }));
/** half the side of a telecom mast's compound (m, at its own size; 0: it has none, or it is no mast): what its fence
 *  stands round (src/editor/mastFence.ts) */
export const mastYard = (asset: string): number => { const g = BY_ID.get(asset); return g ? MAST_YARD[g.variant] : 0; };
/** how aged a mast is that has none of its own */
export const MAST_AGE = 0.3;
const BY_ID = new Map(GAME_PROPS.map((g) => [g.id, g]));
/** a telecom mast's height (m) and whether its kind has guy wires and a compound, or null */
export const mastOf = (asset: string): { h: number; guys: boolean; yard: boolean } | null => {
  const g = BY_ID.get(asset), k = g ? MAST_KINDS[g.variant] : null;
  return k && { h: k[2], guys: k[4], yard: k[5] };
};

assetStore.addMany(GAME_PROPS.map((g): AssetDef => ({
  // (procedural: no file; the editor's Paint section shows for it)
  id: g.id, name: g.name, category: 'Accra telecom masts', icon: g.icon, kind: 'procedural', proto: g.id,
  tags: g.tags.split(' '),
})));

export const isGameProp = (asset: string): boolean => BY_ID.has(asset);
/** its paint as a record has it: 0xRRGGBB, or 0 for none */
const paintOf = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? parseInt(c.slice(1), 16) : 0);

/** where the renderers take the placed ones */
export interface GamePropSinks { masts?: { set(recs: Float32Array): void } | null }

/** a placement's foot height: its own (`abs`) or the ground's, and its lift */
const footOf = (p: AssetPlace, terrain: TerrainSampler) => (p.abs ?? terrain.heightAt(p.x, p.y) + padRise(p, terrain)) + p.dz;
/** a telecom mast's concrete stands on the highest ground under it (it goes 2.2 m down, so into a slope's low side) */
function padRise(p: AssetPlace, terrain: TerrainSampler): number {
  const g = p.dz === 0 ? BY_ID.get(p.asset) : undefined;
  if (!g) return 0;
  const h = (p.mast?.yard === false ? MAST_KINDS[g.variant][3] * 0.5 : MAST_YARD[g.variant]) * sizeOf(p), c = Math.cos(p.turn), s = Math.sin(p.turn), at = terrain.heightAt(p.x, p.y);
  let top = at;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) top = Math.max(top, terrain.heightAt(p.x + ((i * c - j * s) * h) / 2, p.y + ((i * s + j * c) * h) / 2));
  return top - at;
}
const sizeOf = (p: AssetPlace) => (p.scale[0] > 0 ? p.scale[0] : 1);

/** the placed ones to their renderer, all of them each time (a few, never per frame) */
export function sendGameProps(list: readonly AssetPlace[], sinks: GamePropSinks, terrain: TerrainSampler): void {
  const masts: number[] = [];
  for (const p of list) {
    const g = BY_ID.get(p.asset);
    if (!g || p.hidden) continue;
    // (MAST_REC floats, wasm/accra-masts: its turn three's own)
    const m = p.mast, paint = m?.paint === 'bands' ? 1 : m?.paint === 'colour' ? 2 : 0;
    masts.push(g.variant, p.x, p.y, footOf(p, terrain), p.turn, sizeOf(p), paint, paint === 2 ? paintOf(p.colour ?? '#9aa0a4') : 0, m?.age ?? MAST_AGE,
      (m?.guys === false ? 0 : 1) | (m?.yard === false ? 0 : 2) | (m?.lamp === false ? 0 : 4), 0, 0);
  }
  sinks.masts?.set(new Float32Array(masts));
}

const M = new THREE.Matrix4(), MI = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const R = new THREE.Ray(), B3 = new THREE.Box3(), HIT = new THREE.Vector3();

function frame(p: AssetPlace, terrain: TerrainSampler, out: THREE.Matrix4): THREE.Matrix4 {
  const k = sizeOf(p);
  return out.compose(V.set(p.x, footOf(p, terrain), -p.y), Q.setFromAxisAngle(UP, p.turn), S.set(k, k, k));
}
function boxIn(b: Box, out: THREE.Box3): THREE.Box3 {
  out.min.set(b[0] - b[3] / 2, b[1] - b[4] / 2, b[2] - b[5] / 2);
  out.max.set(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2);
  return out;
}

/** the placed one a ray meets first, if any: its id and distance along the ray */
export function gamePropAt(ray: THREE.Ray, list: readonly AssetPlace[], terrain: TerrainSampler): { id: string; distance: number; point: THREE.Vector3 } | null {
  let best: { id: string; distance: number; point: THREE.Vector3 } | null = null;
  for (const p of list) {
    const g = BY_ID.get(p.asset);
    if (!g || p.hidden) continue;
    // (the ray into its frame by the inverse, its hit back out by the frame itself: two matrices)
    const m = frame(p, terrain, M);
    R.copy(ray).applyMatrix4(MI.copy(m).invert());
    if (!R.intersectBox(boxIn(g.box, B3), HIT)) continue;
    const w = HIT.applyMatrix4(m), d = w.distanceTo(ray.origin);
    if (!best || d < best.distance) best = { id: p.id, distance: d, point: w.clone() };
  }
  return best;
}

/** a placed one's box (three's coordinates) */
export function gamePropBox(p: AssetPlace, terrain: TerrainSampler, out: THREE.Box3): boolean {
  const g = BY_ID.get(p.asset);
  if (!g) return false;
  out.copy(boxIn(g.box, B3)).applyMatrix4(frame(p, terrain, M));
  return true;
}
