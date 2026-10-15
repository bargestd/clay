// Sculpting the ground with Clay's brushes: Raise, Lower, Flatten, Smooth, Noise and Erosion are flight-sim's own
// kernels, strength modifiers and readout (src/editor/vendor/sculptor/modules/terrain, math: copied unchanged), run on
// the 3.9 m lattice the game's terrain takes (src/gen/sculpt.ts). Clay's kernels work on one heightfield of the whole
// world; Accra's would be 42 million points, so each stamp gives them a small heightfield round the brush (the ground
// as it is there, sculpting included) and writes back what they changed.
//
// As in Clay (sculptStrokes.ts), the strokes of one brush made within two seconds of each other are one row in Layers,
// under "Sculpted ground": its eye leaves it out of the ground, its trash removes it, and each stroke is one undo step.
// The ground follows the brush while it moves (the terrain's texture and the main thread's heights); the buildings,
// roads and plants standing on it, built in the workers, are made again when the stroke ends. Saved in world.json
// `sculpt`, and loaded into the terrain before anything stands on it.
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Heightfield } from '@sculptor/math/heightfield';
import { applyErosion, applySculpt, type SculptTool } from '@sculptor/modules/terrain/sculpt';
import { getSculptModifiers, installSculptModifierTracking, resolveSculptStroke } from '@sculptor/modules/terrain/sculptModifiers';
import { Section } from '@sculptor/ui/controls';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { addStrokeTool } from '../extensions';
import { regenBlock } from '../regen';
import { Note, Row } from '../ui/props';
import { SCULPT_N, SCULPT_P, packTile, unpackTile, type SculptData } from '../../gen/sculpt';
import type { LayerKind } from '../../workers/protocol';
import { assetsGroundChanged } from './placedAssets';
import { linesGroundChanged } from './powerLines';

export const SCULPT_TOOLS: SculptTool[] = ['sculpt.raise', 'sculpt.lower', 'sculpt.flatten', 'sculpt.smooth', 'sculpt.noise', 'sculpt.erosion'];
const GROUP = 'g:sculpt';
/** strokes of one brush this close together are one row (Clay's SCULPT_COALESCE_MS) */
const COALESCE_MS = 2000;
/** what a stroke makes again in the blocks it touched: everything that stands on the ground */
const STANDING = ['buildings', 'bdetail', 'hdetail', 'roads', 'detail', 'walls', 'veg'] as string[] as LayerKind[];
const NAMES: Record<string, string> = {
  'sculpt.raise': 'Raise', 'sculpt.lower': 'Lower', 'sculpt.flatten': 'Flatten', 'sculpt.smooth': 'Smooth', 'sculpt.noise': 'Noise', 'sculpt.erosion': 'Erosion',
};

type Tiles = Record<string, Float32Array>;
const tilesOf = (e: EntityBase): Tiles => (e.data.tiles as Tiles | undefined) ?? {};
const isLayer = (e: EntityBase) => e.kind === 'terrain' && e.data.sculpt === true;

/** the block grid and the lattice */
function grid(): Omit<SculptData, 'tiles'> {
  const f = host().frame;
  return { x0: f.detail[0], y0: f.detail[1], chunk: f.chunk, gx: f.chunksX, gy: f.chunksY };
}

/** the ground the visible layers make together: the terrain data's own tiles (main.ts shares them with the sampler) */
function composite(): Tiles {
  host().sculptAtlas();
  return host().terrain.t.sculpt!.tiles;
}

/** a composite tile as it now is: on the CPU, the GPU and (with `workers`) in the generation workers */
function publish(keys: Iterable<string>, rect?: Map<string, [number, number, number, number]>, workers = false): void {
  const h = host(), atlas = h.sculptAtlas(), comp = composite(), field = h.terrain.sculpt!;
  const out: Record<string, Float32Array | null> = {};
  for (const k of keys) {
    const t = comp[k] ?? null;
    field.set(k, t);
    atlas?.set(k, t, rect?.get(k));
    out[k] = t;
  }
  // (the culling boxes grow with the highest raise and deepest cut)
  h.sculptAtlas();
  if (workers && Object.keys(out).length) h.pool.setSculpt({ type: 'sculpt', grid: grid(), tiles: out });
}

/** the composite tiles the layers make for these blocks; what changed is published, and rebuilt in the workers */
function recompose(keys: Set<string>): void {
  if (!keys.size) return;
  const all = useEditor.getState().entities, comp = composite();
  const layers = Object.values(all).filter((e) => isLayer(e) && shown(e));
  const changed: string[] = [];
  for (const k of keys) {
    let acc: Float32Array | null = null;
    for (const l of layers) {
      const t = tilesOf(l)[k];
      if (!t) continue;
      acc ??= new Float32Array(SCULPT_P * SCULPT_P);
      for (let i = 0; i < acc.length; i++) acc[i] += t[i];
    }
    const cur = comp[k];
    if (!acc && !cur) continue;
    if (acc && cur && acc.every((v, i) => Math.abs(v - cur[i]) < 1e-4)) continue;
    if (acc) comp[k] = acc; else delete comp[k];
    changed.push(k);
  }
  if (!changed.length) return;
  publish(changed, undefined, true);
  rebuildOn(changed);
}

/** what stands on these blocks' ground is made again over it: the workers have the new tiles first */
function rebuildOn(keys: Iterable<string>): void {
  for (const k of keys) regenBlock(k, STANDING);
  host().drawnRoads.rebuild();
  assetsGroundChanged();
  linesGroundChanged();
}

// ------------------------------------------------------------------ a stroke
interface Stroke { tool: SculptTool; tiles: Tiles; keys: Set<string>; last: { x: number; y: number } | null; at: number }
let stroke: Stroke | null = null;
const lastRow = { id: '', tool: '', at: 0 };

/** every tile a lattice point (i, j) is in: its own block's, and its neighbours' where it lies on their edge */
function owners(i: number, j: number, gx: number, gy: number, out: [string, number][]): number {
  let n = 0;
  const ci = Math.floor(i / SCULPT_N), cj = Math.floor(j / SCULPT_N);
  for (const a of [ci, ci - 1]) for (const b of [cj, cj - 1]) {
    const li = i - a * SCULPT_N, lj = j - b * SCULPT_N;
    if (a < 0 || b < 0 || a >= gx || b >= gy || li < 0 || lj < 0 || li > SCULPT_N || lj > SCULPT_N) continue;
    out[n++] = [`${a},${b}`, lj * SCULPT_P + li];
  }
  return n;
}
const own: [string, number][] = [['', 0], ['', 0], ['', 0], ['', 0]];

/** one stamp of the brush at local (x, y) */
function stamp(tool: SculptTool, x: number, y: number): void {
  const h = host(), g = grid(), c = g.chunk / SCULPT_N, s = useEditor.getState();
  const r = resolveSculptStroke(tool, s.brush, getSculptModifiers());
  const R = Math.ceil(r.brush.radius / c) + 2, N = 2 * R + 1;
  const gi = Math.round((x - g.x0) / c), gj = Math.round((y - g.y0) / c);
  const hf = new Heightfield(N, (N - 1) * c);
  const comp = composite(), before = new Float32Array(N * N);
  // the ground as it is round the brush, sculpting included (rows of the heightfield run north)
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const i = gi - R + ix, j = gj - R + iz;
    const px = g.x0 + i * c, py = g.y0 + j * c;
    let d = 0;
    if (owners(i, j, g.gx, g.gy, own) > 0) { const t = comp[own[0][0]]; if (t) d = t[own[0][1]]; }
    before[iz * N + ix] = hf.data[iz * N + ix] = h.terrain.unsculptedAt(px, py) + d;
  }
  // Clay's kernel, about the heightfield's middle (the brush's own lattice point)
  const wx = x - (g.x0 + gi * c), wz = y - (g.y0 + gj * c);
  if (r.tool === 'sculpt.erosion') applyErosion(hf, wx, wz, r.brush); else applySculpt(hf, r.tool, wx, wz, r.brush, r.sign);
  // what it changed, into the stroke and the ground
  const st = stroke!, rects = new Map<string, [number, number, number, number]>();
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    const dv = hf.data[iz * N + ix] - before[iz * N + ix];
    if (Math.abs(dv) < 1e-5) continue;
    const n = owners(gi - R + ix, gj - R + iz, g.gx, g.gy, own);
    for (let k = 0; k < n; k++) {
      const [key, o] = own[k];
      (st.tiles[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] += dv;
      (comp[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] += dv;
      st.keys.add(key);
      const li = o % SCULPT_P, lj = Math.floor(o / SCULPT_P), rc = rects.get(key);
      if (!rc) rects.set(key, [li, lj, li, lj]);
      else { rc[0] = Math.min(rc[0], li); rc[1] = Math.min(rc[1], lj); rc[2] = Math.max(rc[2], li); rc[3] = Math.max(rc[3], lj); }
    }
  }
  // the ground follows the brush now; the workers when the stroke ends
  publish(rects.keys(), rects);
}

function strokeTool(tool: SculptTool) {
  return {
    begin(p: { x: number; z: number }) {
      stroke = { tool, tiles: {}, keys: new Set(), last: null, at: 0 };
      this.move(p);
    },
    move(p: { x: number; z: number }) {
      if (!stroke) return;
      const x = p.x, y = -p.z, now = performance.now(), rad = useEditor.getState().brush.radius;
      // a stamp every fifth of the brush along the drag, and at most 40 a second
      if (stroke.last && (Math.hypot(x - stroke.last.x, y - stroke.last.y) < rad * 0.2 || now - stroke.at < 25)) return;
      stroke.last = { x, y };
      stroke.at = now;
      stamp(stroke.tool, x, y);
    },
    end() {
      const st = stroke;
      stroke = null;
      if (!st || !st.keys.size) return;
      commit(st);
    },
    radius: () => useEditor.getState().brush.radius,
  };
}

/** the stroke becomes one undo step: a new row, or more of the last row when it continues it (Clay's coalescing) */
function commit(st: Stroke): void {
  const s = useEditor.getState(), now = performance.now();
  const last = s.entities[lastRow.id];
  if (last && isLayer(last) && lastRow.tool === st.tool && now - lastRow.at < COALESCE_MS && last.visible) {
    const tiles: Tiles = { ...tilesOf(last) };
    for (const k of st.keys) {
      const t = new Float32Array(tiles[k] ?? SCULPT_P * SCULPT_P), add = st.tiles[k];
      for (let i = 0; i < t.length; i++) t[i] += add[i];
      tiles[k] = t;
    }
    s.pushHistory(`Sculpt: ${NAMES[st.tool]}`);
    s.updateEntity(last.id, { data: { ...last.data, tiles, strokes: Number(last.data.strokes ?? 1) + 1 } });
  } else {
    const n = Object.values(s.entities).filter((e) => isLayer(e) && e.data.tool === st.tool).length + 1;
    const id = nextId('sculpt');
    s.addEntity(entity({ id, name: `${NAMES[st.tool]} ${n}`, kind: 'terrain', parentId: GROUP, data: { sculpt: true, tool: st.tool, tiles: st.tiles, strokes: 1 } }), false, `Sculpt: ${NAMES[st.tool]}`);
    lastRow.id = id;
  }
  lastRow.tool = st.tool;
  lastRow.at = now;
  // (the ground already shows the stroke, so the row's recomposing finds nothing new: the workers get it here)
  const comp = composite(), out: Record<string, Float32Array | null> = {};
  for (const k of st.keys) out[k] = comp[k] ?? null;
  host().pool.setSculpt({ type: 'sculpt', grid: grid(), tiles: out });
  rebuildOn(st.keys);
}

/** a row of its own that lowers the ground to `target` (local metres in, the height wanted out, or null where it is left
 *  as it is) over the box [x0, y0, x1, y1]; one undo step (Clay's tunnel carve) */
export function carveLayer(name: string, box: [number, number, number, number], target: (x: number, y: number) => number | null): boolean {
  const h = host(), g = grid(), c = g.chunk / SCULPT_N, comp = composite();
  const tiles: Tiles = {}, keys = new Set<string>();
  for (let j = Math.floor((box[1] - g.y0) / c); j <= Math.ceil((box[3] - g.y0) / c); j++) {
    for (let i = Math.floor((box[0] - g.x0) / c); i <= Math.ceil((box[2] - g.x0) / c); i++) {
      const px = g.x0 + i * c, py = g.y0 + j * c, t = target(px, py);
      if (t === null) continue;
      const n = owners(i, j, g.gx, g.gy, own);
      if (!n) continue;
      const cur = h.terrain.unsculptedAt(px, py) + (comp[own[0][0]]?.[own[0][1]] ?? 0);
      if (t >= cur) continue;
      for (let k = 0; k < n; k++) {
        const [key, o] = own[k];
        (tiles[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] = t - cur;
        keys.add(key);
      }
    }
  }
  if (!keys.size) return false;
  useEditor.getState().addEntity(entity({ id: nextId('sculpt'), name, kind: 'terrain', parentId: GROUP, data: { sculpt: true, tool: 'sculpt.lower', tiles, strokes: 1 } }), false, name);
  return true;
}

/** the tiles of a layer that makes the ground over a box what `target` says: the height it should have at a lattice
 *  point, given the height there without this layer (null: leave it). A water body's bed (src/editor/modules/water.tsx).
 *  `mine`: the layer's own tiles while it is in the ground, left out of "without" */
export function shapeTiles(box: [number, number, number, number], target: (x: number, y: number, cur: number) => number | null, mine?: Tiles): Tiles {
  const h = host(), g = grid(), c = g.chunk / SCULPT_N, comp = composite();
  const tiles: Tiles = {};
  for (let j = Math.floor((box[1] - g.y0) / c); j <= Math.ceil((box[3] - g.y0) / c); j++) {
    for (let i = Math.floor((box[0] - g.x0) / c); i <= Math.ceil((box[2] - g.x0) / c); i++) {
      const n = owners(i, j, g.gx, g.gy, own);
      if (!n) continue;
      const px = g.x0 + i * c, py = g.y0 + j * c, [k0, o0] = own[0];
      const cur = h.terrain.unsculptedAt(px, py) + (comp[k0]?.[o0] ?? 0) - (mine?.[k0]?.[o0] ?? 0);
      const t = target(px, py, cur);
      if (t === null || Math.abs(t - cur) < 0.005) continue;
      for (let k = 0; k < n; k++) {
        const [key, o] = own[k];
        (tiles[key] ??= new Float32Array(SCULPT_P * SCULPT_P))[o] = t - cur;
      }
    }
  }
  return tiles;
}

// ------------------------------------------------------------------ the module
function LayerProps({ entity: e }: { entity: EntityBase }) {
  const t = tilesOf(e), keys = Object.keys(t);
  let peak = 0;
  for (const k of keys) for (const v of t[k]) if (Math.abs(v) > Math.abs(peak)) peak = v;
  return (
    <>
      <Section title="Sculpt layer">
        <Row label="Brush">{NAMES[String(e.data.tool)] ?? String(e.data.tool)}</Row>
        <Row label="Strokes">{String(e.data.strokes ?? 1)}</Row>
        <Row label="Blocks">{keys.length ? keys.join(' · ') : 'none'}</Row>
        <Row label="Peak">{peak.toFixed(2)} m</Row>
      </Section>
      <Note>Its eye leaves it out of the ground (and the buildings and roads on it are made again); Delete removes it. Strokes of one brush within two seconds of each other join one layer.</Note>
    </>
  );
}

export function sculptModule(): AccraModule {
  return {
    id: 'sculpt',
    title: 'Sculpt',
    kind: 'terrain',
    seed() {
      installSculptModifierTracking(window);
      for (const t of SCULPT_TOOLS) addStrokeTool(t, strokeTool(t));
      const saved = host().worldEdits.data.sculpt?.layers ?? [];
      return [
        entity({ id: GROUP, name: 'Sculpted ground', kind: 'group', data: { undeletable: true } }),
        ...saved.map((l) => {
          const tiles: Tiles = {};
          for (const k in l.tiles) tiles[k] = unpackTile(l.tiles[k]);
          // (a water body's bed is filed under its row: src/editor/modules/water.tsx)
          const water = /^(.+):bed$/.exec(l.id)?.[1];
          return entity({ id: l.id, name: l.name, kind: 'terrain', parentId: water ?? GROUP, visible: l.visible, data: { sculpt: true, tool: l.tool, tiles, strokes: 1, ...(water ? { waterOf: water } : {}) } });
        }),
      ];
    },
    apply(e, prev) {
      if (!isLayer(e)) return;
      if (!prev) {
        // (a layer the editor opened with is in the ground already; one added by a stroke or a redo may not be)
        recompose(new Set(Object.keys(tilesOf(e))));
        return;
      }
      if (prev === e || tilesOf(prev) !== tilesOf(e) || prev.visible !== e.visible) {
        recompose(new Set([...Object.keys(tilesOf(prev)), ...Object.keys(tilesOf(e))]));
      }
    },
    removed(e) {
      if (isLayer(e)) recompose(new Set(Object.keys(tilesOf(e))));
    },
    duplicable: () => false,
    save() {
      const layers = Object.values(useEditor.getState().entities).filter(isLayer).map((e) => {
        const tiles: Record<string, string> = {};
        for (const [k, t] of Object.entries(tilesOf(e))) tiles[k] = packTile(t);
        return { id: e.id, name: e.name, tool: String(e.data.tool), visible: e.visible, tiles };
      });
      const d = host().worldEdits.data;
      if (layers.length) d.sculpt = { layers }; else delete d.sculpt;
    },
    PropertiesComponent: LayerProps,
  };
}
