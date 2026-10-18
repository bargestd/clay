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
import { inside } from '../gen/place/geom';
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

/** The surface of the inland water at a point of it: the level of its body (terrain meta water, a point inside each),
 *  found by a walk through the connected water cells from there (as the water worker's inland water does it:
 *  src/render/water/water.worker.ts); NaN for water no body was made for. The beds have a depth (pipeline terrain.py
 *  inland_depth), so the ground there is not the surface. Kept per cell. */
const inlandLevels = new Map<number, number>();
let bodyCells: Map<number, number> | null = null, seen: Uint8Array | null = null;
function inlandLevel(x: number, y: number): number {
  const c = ctx.classes, t = terrain;
  if (!c || !t) return NaN;
  const w = c.w, at = (px: number, py: number) => Math.floor((c.y1 - py) / 10) * w + Math.floor((px - c.x0) / 10);
  const start = at(x, y);
  const known = inlandLevels.get(start);
  if (known !== undefined) return known;
  if (!bodyCells) {
    bodyCells = new Map();
    for (const b of t.t.water ?? []) if (b.level !== undefined) {
      // (the body's point, or a water cell within 40 m of it)
      const k0 = at(b.x, b.y);
      for (let r = 0; r <= 4; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const k = k0 + dj * w + di;
        if (k >= 0 && k < c.data.length && (c.data[k] & 15) === 9 && !bodyCells.has(k)) bodyCells.set(k, b.level - 0.3);
      }
    }
  }
  seen ??= new Uint8Array(c.data.length);
  const q = [start], walked: number[] = [start];
  seen[start] = 1;
  let level = NaN;
  while (q.length && walked.length < 400000) {
    const k = q.pop()!, lv = bodyCells.get(k);
    if (lv !== undefined) { level = lv; break; }
    const i = k % w;
    for (const n of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) {
      if (n >= 0 && n < c.data.length && !seen[n] && (c.data[n] & 15) === 9) { seen[n] = 1; walked.push(n); q.push(n); }
    }
  }
  for (const k of walked) seen[k] = 0;
  inlandLevels.set(start, level);
  return level;
}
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
      case 'classes': ctx.classes = (m as Extract<PlaceRequest, { type: 'classes' }>).classes; inlandLevels.clear(); bodyCells = null; seen = null; return reply(m.id, true);
      case 'heights': {
        // (the editor's sea bed: these rows of each heightmap, src/render/water/seaBed.ts)
        if (!terrain) return reply(m.id, false);
        const h = m as unknown as { detail: [number, Uint16Array]; ring: [number, Uint16Array] }, t = terrain.t;
        t.detail.data.set(h.detail[1], h.detail[0] * t.detail.w);
        t.ring.data.set(h.ring[1], h.ring[0] * t.ring.w);
        terrain.reread([h.detail[0], h.detail[0] + h.detail[1].length / t.detail.w], [h.ring[0], h.ring[0] + h.ring[1].length / t.ring.w]);
        return reply(m.id, true);
      }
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
        // (the water at a point: the sea where the ground is below its level inside the sea's extent, inland water
        // where the classes say water, at its body's level)
        const waterAt: WaterAt = (x, y) => {
          const h = terrain!.heightAt(x, y), c = classAt(ctx, x, y), wet = c !== null && (c & 15) === 9;
          // (an inland body's water first: its bed may be below sea level; then the sea; then water no body was made
          // for, whose ground is its surface)
          const level = wet ? inlandLevel(x, y) : NaN;
          if (!Number.isNaN(level)) return { level, kind: 1, depth: Math.max(0.3, level - h) };
          if (h < -0.15 && (!ctx.seaRing || inside(x, y, ctx.seaRing))) return { level: 0, kind: 0, depth: -h };
          return wet ? { level: h, kind: 1, depth: 2 } : null;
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
