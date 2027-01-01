// What the carriageways of drawn roads share, whoever lays them out: the city's editor roads (src/workers/drawnRoads.ts, Clay's network on
// the game's ground) and a project's own (src/roads/own/lay.ts, on its floor). Worker code.
import type { GroundDrape } from '../vendor/roads/groundDrape';
import { ROAD_SURFACE_LIFT } from '../vendor/roads/groundDrape';
import type { RoadProfile } from '../vendor/roads/roadClasses';
import { frameAt, pathLength, type PathFrame } from '../vendor/roads/three/roadPath';
import { DK } from '../gen/roadKinds';
import type { CityDecals } from './cityMesh';
import { isSealed, type RoadLook } from './look';

/** what of a road's piece its carriageway's decals read */
export interface DrawnEdge { readonly id: string; readonly entityId: string; readonly profile: Pick<RoadProfile, 'laneWidth' | 'lanes' | 'carriagewayHalfWidth'> }
/** an edge as its carriageway was drawn: its frames trimmed at the junctions, and where they start along its road */
export interface Drawn<E extends DrawnEdge = DrawnEdge> { edge: E; frames: readonly PathFrame[]; baseS: number }

/** each triangle's owner as an index into a list of ids */
export function ownerList(list: readonly string[], transfer: Transferable[]): { owners: Uint32Array; ownerIds: string[] } {
  const ids = new Map<string, number>(), ownerIds: string[] = [], owners = new Uint32Array(list.length);
  list.forEach((id, i) => {
    let k = ids.get(id);
    if (k === undefined) { k = ownerIds.length; ids.set(id, k); ownerIds.push(id); }
    owners[i] = k;
  });
  transfer.push(owners.buffer);
  return { owners, ownerIds };
}

/** a small deterministic random stream (mulberry32) */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** the carriageways' own decals: manhole covers down the lanes, wheel ruts on laterite and gravel, and without road wear
 *  (Low, Medium) the patches and potholes the wear shader would draw (src/gen/roads.ts: the city's) */
export function carriagewayDecals(edges: readonly Drawn[], drape: GroundDrape, looks: (id: string) => RoadLook,
  d: CityDecals, wear: boolean, lift = ROAD_SURFACE_LIFT): void {
  const ground = drape.sample, y = (x: number, z: number) => ground(x, z) + lift + 0.02;
  for (const { edge, frames, baseS } of edges) {
    const look = looks(edge.entityId), p = edge.profile, len = pathLength(frames), sealed = isSealed(look.material);
    let h = 2166136261;
    for (let i = 0; i < edge.id.length; i++) h = Math.imul(h ^ edge.id.charCodeAt(i), 16777619);
    const rand = rng((h ^ (look.seed * 7919)) >>> 0), lw = p.laneWidth, half = p.carriagewayHalfWidth;
    const laneAt = (k: number) => -half + (k + 0.5) * (2 * half / Math.max(1, p.lanes));
    if (sealed && look.manholes) {
      for (let s = 8 + rand() * 40; s < len - 4; s += 70 * (0.8 + 0.4 * rand())) {
        if (rand() > 0.55) continue;
        const fr = frameAt(frames, s), t = laneAt(Math.floor(rand() * p.lanes)) + (rand() - 0.5) * 0.4 * lw;
        const x = fr.x + fr.nx * t, z = fr.z + fr.nz * t;
        d.blob(x, y(x, z), z, fr.tx, fr.tz, 0.36, 0.36, DK.manhole, 230, look.seed);
      }
    }
    if (!sealed && look.ruts) {
      // two wheel paths a lane, compacted and darker (DK.rut: across -1..1)
      for (let k = 0; k < p.lanes; k++) for (const o of [-0.8, 0.8]) {
        const t = laneAt(k) + o;
        let prev: [number, number] | null = null;
        for (const fr of frames) {
          const ax = fr.x + fr.nx * (t - 0.28), az = fr.z + fr.nz * (t - 0.28), bx = fr.x + fr.nx * (t + 0.28), bz = fr.z + fr.nz * (t + 0.28);
          const a = d.v(ax, y(ax, az), az, baseS + fr.s, -1, DK.rut, 255, look.seed, 0), b = d.v(bx, y(bx, bz), bz, baseS + fr.s, 1, DK.rut, 255, look.seed, 0);
          if (prev) d.quadUp(prev[0], prev[1], b, a);
          prev = [a, b];
        }
      }
    }
    if (!wear && sealed && look.wear > 0.05) {
      for (let n = Math.round((len / 28) * look.wear * (0.6 + 0.8 * rand())); n > 0; n--) {
        const s = 2 + rand() * Math.max(0, len - 4), fr = frameAt(frames, s), t = (rand() * 2 - 1) * Math.max(0, half - 0.8);
        const x = fr.x + fr.nx * t, z = fr.z + fr.nz * t, hole = look.wear > 0.45 && rand() < 0.35;
        if (hole) { const r = 0.25 + 0.35 * rand(); d.blob(x, y(x, z), z, fr.tx, fr.tz, r, r * (0.7 + 0.3 * rand()), DK.pothole, 230, look.seed); }
        else d.blob(x, y(x, z) - 0.004, z, fr.tx, fr.tz, 0.6 + 1.0 * rand(), 0.4 + 0.6 * rand(), DK.patch, 200, Math.floor(rand() * 256));
      }
    }
  }
}
