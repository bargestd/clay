// The place worker: what the editor places in the world (and the game draws) is worked out here, not on the page,
// whose thread is for WebGL. It holds the ground (the terrain's heights, with the editor's sculpting kept in step, and
// the ground classes) and, once asked, the editor's road index, and answers: the placed assets' models (src/render/
// assetGeo.ts) and batches with their matrices; the road index's arrays for the page's picking and the road edits'
// ghosts; a water body's bed and water; a planted area's masks; a settlement's and a fishing beach's layouts; the power
// lines' and the tunnels' geometry. The page wraps what comes back in buffers and uploads it: answers are plain arrays,
// transferred.
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { SculptField } from '../gen/sculpt';
import { batchesOf, makeTemplate, transferOf, type ModelDef, type TemplateData } from '../render/assetGeo';
import type { AssetPlace } from '../data/worldEdits';
import { classAt, placeHandlers, type PlaceCtx } from '../gen/place/handlers';
import { setFloaters } from '../gen/place/buoy';
import type { WaterAt } from '../render/assetGeo';

export interface Classes { data: Uint8Array; w: number; h: number; x0: number; y1: number }
export interface FrameInfo { detail: [number, number, number, number]; chunk: number; chunksX: number; chunksY: number }

export type PlaceRequest =
  | { id: number; type: 'init'; terrain: TerrainData; classes: Classes | null; frame: FrameInfo; dataRoot: string }
  | { id: number; type: 'classes'; classes: Classes }
  | { id: number; type: 'sculpt'; tiles: Record<string, Float32Array | null> }
  | { id: number; type: 'template'; asset: string; def: ModelDef | null }
  | { id: number; type: 'batches'; list: AssetPlace[] }
  | { id: number; type: string; [k: string]: unknown };

const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent<PlaceRequest>) => void) | null };

let terrain: TerrainSampler | null = null;
const ctx: PlaceCtx = { terrain: null, classes: null, frame: null, dataRoot: '' };
/** the models made, by id: their boxes and fit (what the batches need) */
const models = new Map<string, { box: number[]; fit: number; kit: boolean }>();

const reply = (id: number, data: unknown, transfer: Transferable[] = []) => scope.postMessage({ id, ok: true, data }, transfer);

scope.onmessage = async (e: MessageEvent<PlaceRequest>) => {
  const m = e.data;
  try {
    switch (m.type) {
      case 'init': {
        const r = m as Extract<PlaceRequest, { type: 'init' }>;
        terrain = new TerrainSampler(r.terrain);
        if (r.terrain.sculpt) terrain.sculpt = new SculptField(r.terrain.sculpt, r.terrain.sculpt.tiles);
        Object.assign(ctx, { terrain, classes: r.classes, frame: r.frame, dataRoot: r.dataRoot });
        return reply(m.id, true);
      }
      case 'classes': ctx.classes = (m as Extract<PlaceRequest, { type: 'classes' }>).classes; return reply(m.id, true);
      case 'sculpt': {
        if (!terrain || !ctx.frame) return reply(m.id, false);
        const f = ctx.frame;
        terrain.sculpt ??= new SculptField({ x0: f.detail[0], y0: f.detail[1], chunk: f.chunk, gx: f.chunksX, gy: f.chunksY });
        for (const [k, t] of Object.entries((m as Extract<PlaceRequest, { type: 'sculpt' }>).tiles)) terrain.sculpt.set(k, t);
        return reply(m.id, true);
      }
      case 'template': {
        const r = m as Extract<PlaceRequest, { type: 'template' }>;
        const t: TemplateData | null = await makeTemplate(r.asset, r.def);
        if (t) models.set(r.asset, { box: t.box, fit: t.fit, kit: t.parts.some((p) => p.slot === 'kit' || p.slot === 'kitD') });
        return reply(m.id, t, t ? transferOf(t) : []);
      }
      case 'batches': {
        if (!terrain) throw new Error('place worker: no ground yet');
        // (the water at a point: the sea where the ground is below its level, inland water where the classes say water
        // and its surface is the ground's, the pipeline having flattened the ground under it)
        const waterAt: WaterAt = (x, y) => {
          const h = terrain!.heightAt(x, y);
          if (h < -0.15) return { level: 0, kind: 0, depth: -h };
          const c = classAt(ctx, x, y);
          return c !== null && (c & 15) === 9 ? { level: h, kind: 1, depth: 2 } : null;
        };
        const b = batchesOf((m as Extract<PlaceRequest, { type: 'batches' }>).list, models, terrain, waterAt);
        // (the floating batches' hulls, for their buoyancy: buoy.ts; the page's batches are this generation)
        const gen = Number((m as Record<string, unknown>).gen ?? 0);
        setFloaters(gen, b.filter((x) => x.float && x.fl).map((x) => x.fl!.slice()));
        return reply(m.id, b, b.flatMap((x) => [x.m.buffer, ...(x.c ? [x.c.buffer] : []), ...(x.fl ? [x.fl.buffer] : [])]) as ArrayBuffer[]);
      }
      default: {
        const h = placeHandlers[m.type];
        if (!h) throw new Error(`place worker: no ${m.type}`);
        const { data, transfer } = await h(m as Record<string, unknown>, ctx);
        return reply(m.id, data, transfer);
      }
    }
  } catch (err) {
    scope.postMessage({ id: m.id, ok: false, error: String((err as Error)?.stack ?? err) });
  }
};
