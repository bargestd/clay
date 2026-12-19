// Structures worker: builds the placed road structures (procedural footbridges and interchange kits) off the main
// thread, against its own terrain sampler, and sends back typed arrays (transferred). src/roads/structures.ts asks.
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { initGround } from '../gen/groundKernel';
import { buildFootbridge, footbridgeParams } from '../roads/footbridge';
import { FOOTBRIDGE_SITES } from '../roads/footbridges.gen';
import { buildInterchange } from '../roads/interchange';
import { INTERCHANGE_SITES } from '../roads/interchanges.gen';
import type { StructureEdit } from '../roads/types';

export interface StructInit { type: 'init'; terrain: TerrainData }
export interface StructBuild { type: 'build'; req: number; id: string; site: string; kind: 'footbridge' | 'interchange'; x: number; y: number; heading: number; edit?: StructureEdit }
export type StructRequest = StructInit | StructBuild;
export interface StructResult { type: 'built'; req: number; id: string; kind: 'footbridge' | 'interchange'; meshes: unknown; ms: number }

const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };
let terrain: TerrainSampler | null = null;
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
  if (m.type === 'init') { ground0 = initGround().then(() => { terrain = new TerrainSampler(m.terrain, true); }); return; }
  await ground0;
  if (!terrain) return;
  const t0 = performance.now();
  const t: TerrainSampler = terrain;
  const ch = Math.cos(m.heading), sh = Math.sin(m.heading);
  const ground = (u: number, v: number) => t.heightAt(m.x + u * ch - v * sh, m.y + u * sh + v * ch);
  const natural = (u: number, v: number) => t.naturalAt(m.x + u * ch - v * sh, m.y + u * sh + v * ch);
  let meshes: unknown = null;
  if (m.kind === 'footbridge') {
    const site = fsites.get(m.site);
    if (site) meshes = buildFootbridge(site, footbridgeParams(site, m.edit), ground);
  } else {
    const site = isites.get(m.site);
    if (site) {
      const [su, , sv] = m.edit?.scale ?? [1, 1, 1];
      // piers keep clear of the ground roads under the kit (in the kit's unscaled axes)
      const inRoad = (u: number, v: number) => {
        const uu = u / su, vv = v / sv;
        for (const [u0, v0, u1, v1, hw] of site.under) {
          const du = u1 - u0, dv = v1 - v0, l2 = du * du + dv * dv || 1e-9;
          const tt = Math.max(0, Math.min(1, ((uu - u0) * du + (vv - v0) * dv) / l2));
          if (Math.hypot(u0 + du * tt - uu, v0 + dv * tt - vv) < hw + 0.6) return true;
        }
        return false;
      };
      // (where it was laid: its decks at the pipeline's own heights, as the lanes on them)
      const inPlace = Math.hypot(m.x - site.x, m.y - site.y) < 0.05 && Math.abs(m.heading) < 1e-4 && su === 1 && sv === 1;
      meshes = buildInterchange(site, m.edit, ground, inRoad, natural, inPlace);
    }
  }
  const res: StructResult = { type: 'built', req: m.req, id: m.id, kind: m.kind, meshes, ms: performance.now() - t0 };
  scope.postMessage(res, buffers(meshes));
};
