// The place worker: what the editor places in the world (and the game draws) is worked out here, not on the page,
// whose thread is for WebGL. It holds the ground (the terrain's heights, with the editor's sculpting kept in step, and
// the ground classes) and, once asked, the editor's road index, and answers: the placed assets' models (src/render/
// assetGeo.ts) and batches with their matrices; the road index's arrays for the page's picking and the road edits'
// ghosts; a water body's bed and water; a planted area's masks; a settlement's and a fishing beach's layouts; the power
// lines' and the tunnels' geometry. The page wraps what comes back in buffers and uploads it: answers are plain arrays,
// transferred.
import { initGround } from '../gen/groundKernel';
import { TerrainSampler, type TerrainData } from '../gen/terrainSampler';
import { SculptField } from '../gen/sculpt';
import { batchesOf, makeTemplate, transferOf, type ModelDef, type TemplateData } from '../render/assetGeo';
import type { AssetPlace } from '../data/worldEdits';
import { classAt, placeHandlers, type PlaceCtx } from '../gen/place/handlers';
import { setBeaches, setFloaters } from '../gen/place/buoy';
import { inside } from '../gen/place/geom';
import type { WaterAt } from '../render/assetGeo';
import { coastDistance } from '../render/gpuocean/coastField';
import { seaAmbientReset } from '../gen/place/seaAmbient';
import { decksForget } from '../gen/place/deckCeiling';

export interface Classes { data: Uint8Array; w: number; h: number; x0: number; y1: number }
export interface FrameInfo { detail: [number, number, number, number]; chunk: number; chunksX: number; chunksY: number }

export type PlaceRequest =
  | { id: number; type: 'init'; terrain: TerrainData; classes: Classes | null; frame: FrameInfo; dataRoot: string }
  | { id: number; type: 'classes'; classes: Classes }
  | { id: number; type: 'sculpt'; tiles: Record<string, Float32Array | null> }
  | { id: number; type: 'template'; asset: string; def: ModelDef | null; /** a canoe without its flags (the flag asset's) */ noFlags?: boolean; /** textures/craft.bin (src/render/craft.ts) */ craft?: string }
  | { id: number; type: 'batches'; list: AssetPlace[] }
  | { id: number; type: string; [k: string]: unknown };

const scope = self as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent<PlaceRequest>) => void) | null };

let terrain: TerrainSampler | null = null;
const ctx: PlaceCtx = { terrain: null, classes: null, frame: null, dataRoot: '' };

/** The surface of the inland water at a point of it: the level of its body (terrain meta water, a point inside each),
 *  found by a walk through the connected water cells from there (as the water worker's inland water does it:
 *  src/render/water/water.worker.ts); NaN for water no body was made for. The beds have a depth (pipeline terrain.py
 *  inland_depth), so the ground there is not the surface. Kept per cell.
 *  The open coast's strip (within COAST_STRIP of the sea's waterline) is not inland water, as the water worker leaves
 *  it out: the classes call the surf water, and through it the sea off Jamestown joined Korle Lagoon, so a canoe on the
 *  sea floated at the lagoon's level (0.89 m) instead of the sea's. */
const inlandLevels = new Map<number, number>();
let bodyCells: Map<number, number> | null = null, seen: Uint8Array | null = null;
const COAST_STRIP = 55, SEA_DEEP = -4.5;
function inlandLevel(x: number, y: number): number {
  const c = ctx.classes, t = terrain;
  if (!c || !t) return NaN;
  const w = c.w, at = (px: number, py: number) => Math.floor((c.y1 - py) / 10) * w + Math.floor((px - c.x0) / 10);
  // (a cell in the coast's strip, by its centre: the sea's)
  const cg = t.t.coast, surf = (k: number) => {
    if (!cg) return false;
    const i = k % w, j = (k - i) / w;
    return Math.abs(coastDistance(cg, c.x0 + (i + 0.5) * 10, -(c.y1 - (j + 0.5) * 10))) < COAST_STRIP;
  };
  // (a cell deeper than any inland bed, by its centre: the open sea's. Inland beds are their level less at most 9 m
  // (pipeline terrain.py INLAND_DEPTH), none of them below this)
  const deep = (k: number) => {
    const i = k % w, j = (k - i) / w;
    return t.heightAt(c.x0 + (i + 0.5) * 10, c.y1 - (j + 0.5) * 10) < SEA_DEEP;
  };
  const start = at(x, y);
  const known = inlandLevels.get(start);
  if (known !== undefined) return known;
  if (surf(start) || deep(start)) { inlandLevels.set(start, NaN); return NaN; }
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
  // (a cell some walk went through that found no body is no body's (2), so a walk from or into it is short; the walk
  // keeps out of the open sea (`deep`). Before, every new 10 m cell of sea classed as water walked the sea again, up to
  // 400,000 cells, and the sea life's cells took 0.1 to 0.7 s an ask. A level found is kept for the start alone, as
  // before: the first body a walk meets is not every walked cell's)
  if (seen[start] === 2) return NaN;
  const q = [start], walked: number[] = [start];
  seen[start] = 1;
  let level = NaN, ended = false;
  while (walked.length < 400000 && !ended) {
    if (!q.length) { ended = true; break; }
    const k = q.pop()!, lv = bodyCells.get(k);
    if (lv !== undefined) { level = lv; ended = true; break; }
    const i = k % w;
    for (const n of [i > 0 ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) {
      if (n < 0 || n >= c.data.length) continue;
      const sn = seen[n];
      // (into water some walk found no body from: none from here either)
      if (sn === 2) { ended = true; break; }
      if (!sn && (c.data[n] & 15) === 9 && !surf(n) && !deep(n)) { seen[n] = 1; walked.push(n); q.push(n); }
    }
  }
  // (a walk that ended finding no body shares that with every cell it went through; any other only with its start)
  const mark = ended && level !== level ? 2 : 0;
  for (const k of walked) seen[k] = mark;
  inlandLevels.set(start, level);
  return level;
}
/** the water at a point: the sea where the ground is below its level inside the sea's extent, inland water where the
 *  classes say water, at its body's level (what floats, and the sea life, find it so) */
const waterAt: WaterAt = (x, y) => {
  const h = terrain!.heightAt(x, y), c = classAt(ctx, x, y), wet = c !== null && (c & 15) === 9;
  // (an inland body's water first: its bed may be below sea level; then the sea; then water no body was made for, whose
  // ground is its surface)
  const level = wet ? inlandLevel(x, y) : NaN;
  if (!Number.isNaN(level)) return { level, kind: 1, depth: Math.max(0.3, level - h) };
  if (h < -0.15 && (!ctx.seaRing || inside(x, y, ctx.seaRing))) return { level: 0, kind: 0, depth: -h };
  return wet ? { level: h, kind: 1, depth: 2 } : null;
};
ctx.waterAt = waterAt;

/** the models made, by id: their boxes and fit (what the batches need) */
const models = new Map<string, { box: number[]; fit: number; kit: boolean; draft?: number }>();

const reply = (id: number, data: unknown, transfer: Transferable[] = []) => scope.postMessage({ id, ok: true, data }, transfer);

/** the ground's kernel loading with the first message (src/gen/groundKernel.ts): the ones after it wait, in order */
let ready: Promise<void> = Promise.resolve();
scope.onmessage = async (e: MessageEvent<PlaceRequest>) => {
  const m = e.data;
  try {
    await (m.type === 'init' ? (ready = initGround()) : ready);
    switch (m.type) {
      case 'init': {
        const r = m as Extract<PlaceRequest, { type: 'init' }>;
        terrain = new TerrainSampler(r.terrain, true);
        if (r.terrain.beach) setBeaches(r.terrain.beach);      // (the surf under what floats: src/gen/place/buoy.ts)
        Object.assign(ctx, { terrain, classes: r.classes, frame: r.frame, dataRoot: r.dataRoot });
        decksForget();
        return reply(m.id, true);
      }
      case 'classes': ctx.classes = (m as Extract<PlaceRequest, { type: 'classes' }>).classes; inlandLevels.clear(); bodyCells = null; seen = null; seaAmbientReset(); return reply(m.id, true);
      case 'heights': {
        // (the editor's sea bed: these rows of each heightmap, src/render/water/seaBed.ts)
        if (!terrain) return reply(m.id, false);
        const h = m as unknown as { detail: [number, Uint16Array]; ring: [number, Uint16Array] }, t = terrain.t;
        t.detail.data.set(h.detail[1], h.detail[0] * t.detail.w);
        t.ring.data.set(h.ring[1], h.ring[0] * t.ring.w);
        terrain.reread([h.detail[0], h.detail[0] + h.detail[1].length / t.detail.w], [h.ring[0], h.ring[0] + h.ring[1].length / t.ring.w]);
        // (the sea life laid out on the old bed: made again as the camera asks)
        seaAmbientReset();
        return reply(m.id, true);
      }
      case 'sculpt': {
        if (!terrain || !ctx.frame) return reply(m.id, false);
        const f = ctx.frame;
        terrain.sculpt ??= new SculptField({ x0: f.detail[0], y0: f.detail[1], chunk: f.chunk, gx: f.chunksX, gy: f.chunksY });
        for (const [k, t] of Object.entries((m as Extract<PlaceRequest, { type: 'sculpt' }>).tiles)) terrain.sculpt.set(k, t);
        seaAmbientReset();
        return reply(m.id, true);
      }
      case 'template': {
        const r = m as Extract<PlaceRequest, { type: 'template' }>;
        const t: TemplateData | null = await makeTemplate(r.asset, r.def, { flags: !r.noFlags, craft: r.craft });
        if (t) models.set(r.asset, { box: t.box, fit: t.fit, kit: t.parts.some((p) => p.slot === 'kit' || p.slot === 'kitD'), draft: t.draft });
        return reply(m.id, t, t ? transferOf(t) : []);
      }
      case 'batches': {
        if (!terrain) throw new Error('place worker: no ground yet');
        const b = batchesOf((m as Extract<PlaceRequest, { type: 'batches' }>).list, models, terrain, waterAt, new Set((m as Record<string, unknown>).holed as string[] | undefined));
        // (the floating batches' hulls, for their buoyancy: buoy.ts; the page's batches are this generation)
        const gen = Number((m as Record<string, unknown>).gen ?? 0);
        setFloaters(gen, b.filter((x) => x.float && x.fl).map((x) => x.fl!.slice()));
        return reply(m.id, b, b.flatMap((x) => [x.m.buffer, ...(x.c ? [x.c.buffer] : []), ...(x.fl ? [x.fl.buffer] : []), ...(x.rest ? [x.rest.buffer] : [])]) as ArrayBuffer[]);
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
