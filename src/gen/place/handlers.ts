// The place worker's jobs (src/workers/place.worker.ts) for the editor's water bodies, planted areas, settlements,
// fishing beaches and road edits: each one's numbers in, plain arrays out. What they need of the world is the context:
// the ground (heights with the sculpting, and the ground classes), the editor's road index (read here the first time a
// job needs it), the block grid.
import type { Pt } from './geom';
import type { TerrainSampler } from '../terrainSampler';
import type { Classes, FrameInfo } from '../../workers/place.worker';
import { packRoads, RoadIndex } from '../../editor/roadIndex';
import { waterMask, waterTiles, type MaskBody, type WaterJob } from './water';
import { areaMasks } from './areas';
import { settlementLayout } from './settlement';
import { aquaticLayout } from './aquatic';
import { seaLifeKinds, seaLifeNearest, seaLifeSelect, seaLifeSet, seaLifeShow, type NearReq, type SelectReq } from './seaLife';
import { seaAmbientReset, seaLifeReady } from './seaAmbient';
import { modelArrays, riverModels, seaModels } from '../../render/seaLife/models';
import type { WaterAt } from '../../render/assetGeo';
import { ghostGeometry, type GhostItem } from './ghost';
import { setSelection, type Selection } from './selection';
import type { NodeEdit } from '../../roads/types';
import type { AquaticRec, SeaKindRec, SeaLifeRec, SettlementRec, VegAreaRec } from '../../data/worldEdits';
import { linesGeometry } from './lines';
import { tunnelsGeometry } from './tunnels';
import { fxBlocks, fxPuffs, fxTransfer } from './fx';
import { renderVoiceSamples, soundSourceOrDefault } from '../../editor/vendor/sculptor/modules/sound/soundCatalogue';
import { hashString } from '../../editor/vendor/sculptor/math/prng';
import { cityMarkets, cityNear } from './cityAmb';
import { buoyStep, setRuns, setBeaches, setCalm, setWaveNoise, type WaveState } from './buoy';
import { paintCompose, paintEnd, paintStamp, sculptCompose, sculptEnd, sculptStamp, seabedRects, stampTransfer, tilesTransfer, type PaintLayer, type PaintStamp, type SculptStamp } from './strokes';
import { ceilingAt, decksIn } from './deckCeiling';
import type { FxPlace } from '../../data/worldEdits';
import type { PowerLinePlace } from '../../render/powerLines';
import type { TunnelPlace } from '../../render/tunnels';
import { gateGeometry, gateTransfer } from './gateModels';
import { groundApi, type Lakes } from '../groundKernel';

export interface PlaceCtx {
  terrain: TerrainSampler | null; classes: Classes | null; frame: FrameInfo | null; dataRoot: string; roads?: RoadIndex;
  /** the sea's extent (src/render/water/seaExtent.ts): the sculpted sea bed is land outside it */
  seaRing?: Pt[];
  /** the water at a point (the sea, or an inland body at its level), as what floats finds it (place.worker.ts) */
  waterAt?: WaterAt;
}

/** the ground class byte at a point (low nibble the class, high nibble the building cover), null outside */
export function classAt(ctx: PlaceCtx, x: number, y: number): number | null {
  const c = ctx.classes;
  if (!c) return null;
  const i = Math.floor((x - c.x0) / 10), j = Math.floor((c.y1 - y) / 10);
  return i < 0 || j < 0 || i >= c.w || j >= c.h ? null : c.data[j * c.w + i];
}

/** the water for the sea life round the camera: under inland water, the body the camera is in, at its level (the
 *  page's, which gpuocean's inland water keeps per place: the walk to a body's point finds the first body it meets,
 *  which for a lake joined to its rivers is not always its own); at sea, the place worker's own */
function cameraWater(ctx: PlaceCtx, water: [number, number] | undefined): WaterAt | undefined {
  const t = ctx.terrain, lv = water?.[0] ?? 0;
  if (water?.[1] !== 1 || !t) return ctx.waterAt;
  return (x, y) => {
    const c = classAt(ctx, x, y);
    if (c === null || (c & 15) !== 9) return null;
    const h = t.heightAt(x, y);
    return h < lv - 0.05 ? { level: lv, kind: 1, depth: lv - h } : null;
  };
}

/** the road index, read and packed the first time it is wanted */
let roadsLoading: Promise<RoadIndex> | null = null, roadsRead = 0;
export function roadsOf(ctx: PlaceCtx): Promise<RoadIndex> {
  // (read again after the editor's Reload: past the browser's cache)
  roadsLoading ??= fetch(`${ctx.dataRoot}ways-edit.json${roadsRead++ ? `?reload=${roadsRead}` : ''}`).then((r) => {
    if (!r.ok) throw new Error(`ways-edit.json ${r.status}`);
    return r.json();
  }).then((d) => {
    const ix = new RoadIndex();
    ix.set(packRoads(d));
    ctx.roads = ix;
    return ix;
  });
  return roadsLoading;
}

const need = (ctx: PlaceCtx) => { if (!ctx.terrain || !ctx.frame) throw new Error('place worker: no ground yet'); return { terrain: ctx.terrain, frame: ctx.frame }; };

type Handler = (m: Record<string, unknown>, ctx: PlaceCtx) => Promise<{ data: unknown; transfer: Transferable[] }>;

/** the waters laid as plain sheets (freshLevel) */
let lakes: Lakes | null = null;

export const placeHandlers: Record<string, Handler> = {
  /** a compound gate's model at a level, or a pier's lamp (src/render/gates.ts) */
  async gateModel(m) {
    const g = gateGeometry(Number(m.look), Number(m.w), Number(m.h), Number(m.lod));
    return { data: g, transfer: gateTransfer(g) };
  },
  /** how high the lake, lagoon or river at a place stands (NaN: none there, or the sea; src/render/water/plainFresh.ts) */
  async freshLevel(m, ctx) {
    // (by the outlines its sheet is laid from, once they are here: along the ground's 10 m cells a narrow lagoon was dry. Rust: accra-ground lakes.rs)
    if (m.rings) { lakes?.free(); lakes = new (groundApi().Lakes)(m.rings as Float64Array); }
    if (lakes) return { data: lakes.level(Number(m.x), Number(m.y)), transfer: [] };
    const w = ctx.terrain && ctx.classes ? ctx.waterAt?.(Number(m.x), Number(m.y)) : null;
    return { data: w?.kind === 1 ? w.level : NaN, transfer: [] };
  },
  /** the road index's arrays, for the page's picking (a copy: the worker keeps its own) */
  async roads(m, ctx) {
    // (the editor's Reload reads the file again: a bake may have written it)
    if (m.fresh) roadsLoading = null;
    const ix = await roadsOf(ctx);
    return { data: ix.p, transfer: [] };
  },
  /** the ground selection the brushes keep to (./selection.ts), and its outline for the page to draw */
  async selection(m) {
    const segs = setSelection((m.sel ?? null) as Selection | null);
    return { data: segs, transfer: [segs.buffer] };
  },
  /** the road edits' ghosts as vertex arrays */
  async ghost(m, ctx) {
    const { terrain } = need(ctx), ix = await roadsOf(ctx);
    const g = ghostGeometry(m.items as GhostItem[], ix, terrain, (m.nodes ?? []) as NodeEdit[]);
    return { data: g, transfer: [g.pos.buffer, g.g.buffer, g.c.buffer, g.index.buffer] };
  },
  /** a water body's bed (sculpt tiles) and water (water-class cells) */
  async water(m, ctx) {
    const { terrain, frame } = need(ctx);
    const r = waterTiles(m.job as WaterJob, terrain, frame, ctx.classes);
    return { data: r, transfer: [...Object.values(r.bed), ...Object.values(r.wet), ...Object.values(r.dry)].map((t) => t.buffer) };
  },
  /** water bodies' cells, for hiding them (src/render/gpuocean/hidden.ts): one mask a body, in the order asked */
  async waterMasks(m, ctx) {
    if (!ctx.classes) throw new Error('place worker: no ground classes yet');
    const out = (m.bodies as MaskBody[]).map((b) => waterMask(b, ctx.classes!));
    return { data: out, transfer: out.flatMap((r) => [r.keys.buffer, r.starts.buffer, r.cells.buffer]) };
  },
  /** a planted area's masks, by block */
  async vegmask(m, ctx) {
    const { frame } = need(ctx), ix = await roadsOf(ctx).catch(() => null);
    return { data: areaMasks(m.area as VegAreaRec, frame, (x, y) => classAt(ctx, x, y), ix), transfer: [] };
  },
  /** a settlement's buildings and walls */
  async settlement(m, ctx) {
    need(ctx);
    const ix = await roadsOf(ctx).catch(() => null);
    return { data: settlementLayout(m.rec as SettlementRec, (x, y) => classAt(ctx, x, y), ix), transfer: [] };
  },
  /** the power lines' poles and wires, by block */
  async lines(m, ctx) {
    const { terrain } = need(ctx), b = linesGeometry(m.list as PowerLinePlace[], terrain, !!m.near, (m.knocked as Float32Array | null | undefined) ?? null);
    return { data: b, transfer: b.flatMap((x) => [...x.poles.map((p) => p.m.buffer), ...(x.wires ? [x.wires.buffer] : []),
      ...(x.ribbon ? [x.ribbon.pos.buffer, x.ribbon.wire.buffer, x.ribbon.along.buffer, x.ribbon.index.buffer] : [])]) as ArrayBuffer[] };
  },
  /** the tunnels as one merged geometry, and whose each triangle is */
  async tunnels(m) {
    const g = tunnelsGeometry(m.list as TunnelPlace[]);
    return { data: g, transfer: g ? [g.pos.buffer, g.col.buffer, g.index.buffer, g.normal.buffer] : [] };
  },
  /** the effects' particles as instance arrays, by block */
  async fx(m, ctx) {
    const { terrain } = need(ctx), b = fxBlocks(m.list as FxPlace[], Number(m.per), terrain);
    return { data: b, transfer: fxTransfer(b) };
  },
  /** the effects' puffs (a texture of 128 px, once) */
  async fxtex() {
    const t = fxPuffs();
    return { data: t, transfer: [t.buffer] };
  },
  /** a sound preset's loop, rendered as Clay's preview renders it (three seconds at the page's sample rate) */
  async soundbuf(m) {
    const def = soundSourceOrDefault(String(m.id)), rate = Number(m.rate), out = new Float32Array(Math.floor(3 * rate));
    renderVoiceSamples(out, rate, def.voice, hashString(def.id));
    return { data: out, transfer: [out.buffer] };
  },
  /** a sculpt brush's stamp: the ground's changed tiles */
  async sculptstamp(m, ctx) {
    const { terrain, frame } = need(ctx), s = m as unknown as SculptStamp;
    // Raise to Road: the decks round the brush first (read from the road packs, a few packs kept: ./deckCeiling.ts)
    const reach = s.brush.radius * 1.5 + 20;
    const decks = s.tool === 'sculpt.toRoad' ? await decksIn(ctx.dataRoot, frame, [s.x - reach, s.y - reach, s.x + reach, s.y + reach]) : null;
    const r = sculptStamp(s, terrain, frame, decks ? (x, y) => ceilingAt(decks, x, y) : undefined);
    return { data: r, transfer: stampTransfer(r) };
  },
  /** a sculpt stroke's own changes, at its end (and the row it joins with them) */
  async sculptend(m) {
    const t = sculptEnd(String(m.stroke), (m.base as Record<string, Float32Array> | null) ?? null);
    return { data: t, transfer: [...tilesTransfer(t.stroke), ...(t.merged ? tilesTransfer(t.merged) : [])] };
  },
  /** the sculpt layers summed for some blocks (an eye, an undo, a row removed) */
  async sculptcompose(m, ctx) {
    const t = sculptCompose(m.keys as string[], m.layers as Record<string, Float32Array>[], ctx.terrain);
    return { data: t, transfer: tilesTransfer(t) };
  },
  /** the sea bed over sculpted blocks, for gpuocean's texture */
  async seabed(m, ctx) {
    const { terrain, frame } = need(ctx), r = seabedRects(m.keys as string[], terrain, frame, Number(m.cap), ctx.seaRing);
    return { data: r, transfer: r.map((x) => x.data.buffer) };
  },
  /** the sea's extent, for the sculpted sea bed */
  async searing(m, ctx) {
    ctx.seaRing = m.ring as Pt[];
    return { data: true, transfer: [] };
  },
  /** the beaches' beds and what is drawn on the sea (src/render/water/beach.ts beachRow), as the page's ground has them */
  async seabeach(m, ctx) {
    ctx.terrain?.k.beach(m.row as Float64Array);
    setBeaches(m.row as Float64Array);
    return { data: true, transfer: [] };
  },
  /** the rock shelves' meshes (wasm/accra-sea rock.rs), one row of numbers each */
  async searocks(m, ctx) {
    const { terrain } = need(ctx), r = Array.from({ length: Number(m.count) }, (_v, k) => terrain.k.rock(k, Number(m.most)));
    return { data: r, transfer: r.map((x) => x.buffer) };
  },
  /** a paint brush's stamp: the touched blocks' painted ground */
  async paintstamp(m, ctx) {
    const { frame } = need(ctx), t = paintStamp(m as unknown as PaintStamp, frame);
    return { data: t, transfer: tilesTransfer(t) };
  },
  /** a paint stroke's own cells, at its end */
  async paintend(m) {
    const t = paintEnd(String(m.stroke));
    return { data: t, transfer: tilesTransfer(t) };
  },
  /** the paint layers composed for some blocks */
  async paintcompose(m, ctx) {
    const { frame } = need(ctx), t = paintCompose(m.keys as string[], m.layers as PaintLayer[], frame);
    return { data: t, transfer: tilesTransfer(t) };
  },
  /** gpuocean's wave noise (once), for the buoyancy */
  async buoynoise(m) {
    await setWaveNoise(m.noise as { size: number; heights: Float32Array[] });
    return { data: true, transfer: [] };
  },
  /** how sheltered each floater's water is, after the page's batches of a generation were built */
  async buoycalm(m) {
    setCalm(Number(m.gen), m.calm as Float32Array[], m.off as Float32Array[] | undefined);
    return { data: true, transfer: [] };
  },
  /** the boats under way: their runs, and the water along them */
  async boatruns(m) {
    setRuns(m.row as Float64Array, m.water as Float32Array);
    return { data: true, transfer: [] };
  },
  /** what floats, riding the waves now: heave, pitch, roll and their rates, by floating batch */
  async buoy(m) {
    const r = buoyStep(Number(m.gen), Number(m.t), (m.sea as WaveState | null) ?? null, (m.inland as WaveState | null) ?? null, Number(m.run ?? 0));
    return { data: r, transfer: r ? r.flatMap((x) => [x.a.buffer, x.v.buffer, ...(x.w ? [x.w.buffer] : [])]) : [] };
  },
  /** the city's own sound, seen from a point: the nearest sea and main road */
  async citynear(m, ctx) {
    const { terrain } = need(ctx);
    return { data: await cityNear(ctx.dataRoot, terrain, Number(m.x), Number(m.y)), transfer: [] };
  },
  /** the markets, for their crowds */
  async citymarkets(_m, ctx) {
    const t = await cityMarkets(ctx.dataRoot);
    return { data: t, transfer: [t.buffer] };
  },
  /** a fishing beach's canoes, boats, smokers and umbrellas */
  async aquatic(m, ctx) {
    const { terrain } = need(ctx);
    return { data: await aquaticLayout(m.rec as AquaticRec, terrain, (x, y) => classAt(ctx, x, y)), transfer: [] };
  },
  /** the sea life's models (src/render/seaLife/models.ts), once; `plants` false: none */
  async sealifeModels(m) {
    const s = await seaModels(m.plants !== false);
    return { data: s, transfer: modelArrays(s.plants.flat()) };
  },
  /** what the rivers draw of them, and their own plants */
  async riverModels(m) {
    const s = await riverModels(m.plants as string[]);
    return { data: s, transfer: modelArrays(s.plants) };
  },
  /** the Sea life areas now: laid out (those changed), kept here; their boxes and counts back */
  async sealifeSet(m, ctx) {
    const { terrain } = need(ctx);
    await seaLifeReady();
    return { data: seaLifeSet((m.recs as SeaLifeRec[]) ?? [], terrain, ctx.waterAt!, Number(m.fishCap ?? 0)), transfer: [] };
  },
  /** which plants and fish are drawn, at which detail, for the camera there (the areas' and the ambient layer's, which
   *  is made round it as it goes: src/gen/place/seaAmbient.ts) */
  async sealifeSelect(m, ctx) {
    // (under inland water, the ambient layer's water is the body the camera is in, at its level: the page's, which
    // gpuocean's inland water keeps per place; the walk to a body's point finds the first body it meets, which for a
    // lake joined to its rivers is not always its own)
    await seaLifeReady();
    const req = m as unknown as SelectReq, r = seaLifeSelect(req, ctx.terrain, cameraWater(ctx, req.water));
    return { data: r, transfer: [r.rows.buffer] };
  },
  /** each kind of the sea life as the editor's Sea rows have it (how many, size, depths, colour), by its index */
  async sealifeKinds(m) {
    await seaLifeReady();
    seaLifeKinds(m.plants as Record<number, SeaKindRec>, m.fish as Record<number, SeaKindRec>);
    return { data: true, transfer: [] };
  },
  /** the nearest of the kinds asked for (the editor's Inspect) */
  async sealifeNearest(m, ctx) {
    const { terrain } = need(ctx);
    await seaLifeReady();
    const a = seaLifeNearest(m as unknown as NearReq, terrain, ctx.waterAt!);
    return { data: a, transfer: a ? [a.inst.buffer as ArrayBuffer] : [] };
  },
  /** the look-dev seam: a group or a chase pinned where the pictures are taken (tools/editor/sealifeshots.mjs) */
  async sealifeShow(m, ctx) {
    const { terrain } = need(ctx);
    await seaLifeReady();
    return { data: seaLifeShow(m as Parameters<typeof seaLifeShow>[0], terrain, cameraWater(ctx, m.water as [number, number] | undefined)!), transfer: [] };
  },
  /** the water and the bed at points (x, y north pairs), for the sea life's checks */
  async sealifeProbe(m, ctx) {
    const { terrain } = need(ctx), p = m.pts as number[];
    return { data: Array.from({ length: p.length / 2 }, (_, k) => ({ w: ctx.waterAt!(p[k * 2], p[k * 2 + 1]), h: terrain.heightAt(p[k * 2], p[k * 2 + 1]) })), transfer: [] };
  },
  /** the ambient layer's cells made again (the ground or the water changed under them) */
  async sealifeReset() {
    seaAmbientReset();
    return { data: true, transfer: [] };
  },
};
