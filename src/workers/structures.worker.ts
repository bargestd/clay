// Structures worker: builds the placed road structures (procedural footbridges and interchange kits) off the main
// thread, against its own terrain sampler, and sends back typed arrays (transferred). src/roads/structures.ts asks.
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { initGround } from '../gen/groundKernel';
import { initStructs } from '../gen/structs';
import { footbridgeParams } from '../roads/footbridge';
import { buildFootbridge } from '../roads/footbridgeBuild';
import { FOOTBRIDGE_SITES } from '../roads/footbridges.gen';
import { buildInterchange } from '../roads/interchange';
import { INTERCHANGE_SITES } from '../roads/interchanges.gen';
import type { StructureEdit } from '../roads/types';
import { TopsGrid, initTops, type Tops } from '../gen/tops';

export interface StructInit { type: 'init'; terrain: TerrainData;
  /** each structure's flat surfaces' tops for the near plane (Quality.nearTops; src/gen/tops.ts) */ nearTops?: boolean;
  /** a footbridge's concrete in the concrete program's vertices, with its look (Quality.concrete) */ concrete?: boolean }
export interface StructBuild { type: 'build'; req: number; id: string; site: string; kind: 'footbridge' | 'interchange'; x: number; y: number; heading: number; edit?: StructureEdit }
export type StructRequest = StructInit | StructBuild;
export interface StructResult { type: 'built'; req: number; id: string; kind: 'footbridge' | 'interchange'; meshes: unknown; ms: number;
  /** the tops of its flat surfaces (Quality.nearTops) */ tops?: Tops | null }

const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };
let terrain: TerrainSampler | null = null;
let nearTops = false, concrete = false;
const fsites = new Map(FOOTBRIDGE_SITES.map((s) => [s.id, s]));
const isites = new Map(INTERCHANGE_SITES.map((s) => [s.id, s]));

function buffers(o: unknown, out: Transferable[] = []): Transferable[] {
  if (ArrayBuffer.isView(o)) out.push(o.buffer as ArrayBuffer);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) buffers(v, out);
  return out;
}

/** the ground's kernel and the ground in it (src/gen/groundKernel.ts): the first build waits for them */
let ground0: Promise<void> | null = null;
scope.onmessage = async (e: MessageEvent) => {
  const m = e.data as StructRequest;
  if (m.type === 'init') { ground0 = initGround().then(() => { terrain = new TerrainSampler(m.terrain, true); }); nearTops = m.nearTops === true; concrete = m.concrete === true; void initStructs(); if (nearTops) void initTops(); return; }
  await ground0;
  if (!terrain) return;
  const t0 = performance.now();
  const t: TerrainSampler = terrain;
  const ch = Math.cos(m.heading), sh = Math.sin(m.heading);
  const ground = (u: number, v: number) => t.heightAt(m.x + u * ch - v * sh, m.y + u * sh + v * ch);
  let meshes: unknown = null;
  if (m.kind === 'footbridge') {
    const site = fsites.get(m.site);
    if (site && await initStructs()) meshes = buildFootbridge(site, footbridgeParams(site, m.id, m.edit), ground, concrete);
  } else {
    const site = isites.get(m.site);
    if (site) meshes = buildInterchange(site, m.edit, t.k, m.x, m.y, m.heading);
  }
  const tops = nearTops && meshes && await initTops() ? structureTops(meshes as Built, m.x, m.y, m.heading, t) : null;
  const res: StructResult = { type: 'built', req: m.req, id: m.id, kind: m.kind, meshes, ms: performance.now() - t0, tops };
  scope.postMessage(res, [...buffers(meshes), ...(tops ? [tops.data.buffer] : [])]);
};

type Part = { positions: Float32Array; indices: ArrayLike<number> } | null | undefined;
type Built = { z0: number; solid?: Part; paint?: Part; conc?: Part };

/** The tops of a structure's flat surfaces (src/gen/tops.ts): its solid, its concrete and its steel, in its root's axes (turned by
 *  the heading, standing at x, z0, -y: src/roads/structures.ts arrived) */
function structureTops(b: Built, x: number, y: number, heading: number, t: TerrainSampler): Tops | null {
  const t0 = performance.now(), g = new TopsGrid(x, y, x, y);
  for (const p of [b.solid, b.conc, b.paint]) if (p) g.meshTurned(p.positions, p.indices, x, b.z0, -y, heading);
  return g.finish(t, t0);
}

