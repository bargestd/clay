// A chunk's balconies (src/gen/balconies.ts plans them, wasm/accra-gen balcony.rs lays out their parts), for the
// building detail job in the generation worker: the same buildings the shells are built from (planEdited: the editor's
// settings, the outline as it now stands), the same plan as the shell's job makes for their doors.
//
// Cost: a building's plan is a few dozen operations and its openings' plan (for the era); the layout is Rust, one call
// a chunk. Its output is REC floats a part (64 bytes) in seven lists plus an index of IDX floats a balcony.
import { BalconyLayout } from '../wasm/pkg/accra_gen.js';
import type { ChunkSlice, DecodedPack, WallData } from '../data/pack';
import type { TerrainSampler } from './terrainSampler';
import type { ChunkBuildingEdits } from './worldEdits';
import { newPlan, planEdited } from './buildingsM5';
import { newOpenings, planOpenings } from './openings';
import { CLS, ST } from './typology';
import { planBalconies, type BalconyInput, type BalconyParts } from './balconies';
import { planPorch, porchesOn } from './porches';
import { porchRoomChunk } from './porchRoom';

const LISTS = 7;
let layout: BalconyLayout | null = null;
const ring = new Float64Array(2 * 1024);
const openTmp = newOpenings();
const input: BalconyInput = { typ: 0, ctx: 0, seed: 0, glass: false, ring, n: 0, front: 255, party: 0, floors: 1, g: 0, yEave: 0, wallC: [1, 1, 1] };

/** the chunk's balconies, or null with none; `skip` buildings drawn by others or hidden. The kernel must be loaded. */
export function buildBalconyChunk(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler,
  skip: Set<number> | undefined, ed: ChunkBuildingEdits | null | undefined, walls: WallData | null = null, size = 500): BalconyParts | null {
  const t0 = performance.now();
  if (s.count === 0 || !p.typ) return null;
  layout ??= new BalconyLayout();
  const [ox, oy] = centre;
  const bp = newPlan();
  const specs: number[] = [];
  const heightAt = (x: number, y: number) => terrain.heightAt(x, y);
  // (the compound walls and outlines a porch must keep inside: src/gen/porchRoom.ts)
  if (porchesOn) porchRoomChunk(walls, s, centre, size, ed?.geo ?? p);
  for (let i = 0; i < s.count; i++) {
    const b = s.first + i;
    if (skip?.has(b)) continue;
    const ovs = ed?.overrides.get(b);
    planEdited(bp, p, b, ox, oy, terrain, ovs, ed);
    const g = ed?.geo ?? p, q = g.quant, r0 = g.ringFirst[b], v0 = g.ringVert[r0], n = Math.min(g.ringLen[r0], 1024);
    if (n < 3) continue;
    for (let j = 0; j < n; j++) { ring[2 * j] = ox + g.verts[(v0 + j) * 2] * q; ring[2 * j + 1] = oy + g.verts[(v0 + j) * 2 + 1] * q; }
    const floors = ovs && ovs.floors > 0 ? ovs.floors : p.levels[b];
    const front = bp.typed && g.front ? g.front[b] : 255, party = bp.typed && g.party ? g.party[b] : 0;
    const glass = bp.wallCls === CLS.glass, raw = ed?.raw.get(b);
    // (the openings' plan for the era, as the shell's job makes it: src/gen/buildingsM5.ts planRecord)
    planOpenings(openTmp, bp.typ, bp.ctx, bp.seed, ring, n, front, party, floors, bp.roof.style === ST.flat || bp.roof.style >= ST.secret, glass, raw);
    input.typ = bp.typ; input.ctx = bp.ctx; input.seed = bp.seed; input.glass = glass; input.n = n; input.front = front; input.party = party;
    input.floors = floors; input.g = bp.g; input.yEave = bp.yEave; input.wallC = bp.wallC;
    const bal0 = specs.length;
    planBalconies(specs, openTmp, input, raw?.balcony);
    // (its porch at the door, Quality.porches: src/gen/porches.ts; under a balcony over the door when there is one)
    planPorch(specs, bal0, openTmp, input, heightAt, raw?.porch, b);
  }
  if (!specs.length) return null;
  const count = layout.run(new Float32Array(specs));
  const lists: Float32Array[] = [];
  for (let k = 0; k < LISTS; k++) lists.push(layout.list(k));
  return { lists, index: layout.index(), count, genMs: performance.now() - t0 };
}
