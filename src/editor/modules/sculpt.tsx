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
import type { SculptTool } from '@sculptor/modules/terrain/sculpt';
import { getSculptModifiers, installSculptModifierTracking, resolveSculptStroke } from '@sculptor/modules/terrain/sculptModifiers';
import { Section } from '@sculptor/ui/controls';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { addStrokeTool } from '../extensions';
import { useTools } from '../tools';
import { regenBlock } from '../regen';
import { Note, Row } from '../ui/props';
import { SCULPT_N, SCULPT_P, latticeOwners, packTile, unpackTile, type SculptData } from '../../gen/sculpt';
import { place, placeSculpt } from '../../render/placeWorker';
import type { StampResult } from '../../gen/place/strokes';
import type { LayerKind } from '../../workers/protocol';
import { assetsGroundChanged } from './placedAssets';
import { linesGroundChanged } from './powerLines';
import { fxGroundChanged } from './fx';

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

/** a composite tile as it now is: on the CPU, the GPU and (with `workers`) in the generation workers (and the place
 *  worker, unless it made the tile itself: `placeHas`) */
function publish(keys: Iterable<string>, rect?: Map<string, [number, number, number, number]>, workers = false, placeHas = false): void {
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
  // (the place worker keeps the same ground: a water body's bed is made against it; as the generation workers, at a
  // stroke's end, not each dab)
  if (workers && !placeHas && Object.keys(out).length) placeSculpt(out);
}

/** the composite tiles the layers make for these blocks, summed in the place worker (src/gen/place/strokes.ts); what
 *  changed is published, and rebuilt in the workers. In order: a stroke's stamps, compositions and ends queue on one
 *  chain, so each sees the ground the one before it left */
let chain: Promise<unknown> = Promise.resolve();
const queue = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f); chain = p.catch(() => {}); return p; };
function recompose(keys: Set<string>): void {
  if (!keys.size) return;
  const ks = [...keys], all = useEditor.getState().entities;
  const layers = Object.values(all).filter((e) => isLayer(e) && shown(e)).map((l) => {
    const t = tilesOf(l), o: Tiles = {};
    for (const k of ks) if (t[k]) o[k] = t[k];
    return o;
  });
  void queue(() => place<Record<string, Float32Array | null>>({ type: 'sculptcompose', keys: ks, layers })).then((out) => {
    const comp = composite(), changed = Object.keys(out);
    if (!changed.length) return;
    for (const k of changed) { const t = out[k]; if (t) comp[k] = t; else delete comp[k]; }
    publish(changed, undefined, true, true);
    rebuildOn(changed);
  }).catch((e: unknown) => console.warn('sculpt', e));
}

/** what stands on these blocks' ground is made again over it: the workers have the new tiles first */
function rebuildOn(keys: Iterable<string>): void {
  for (const k of keys) regenBlock(k, STANDING);
  host().drawnRoads.rebuild();
  assetsGroundChanged();
  linesGroundChanged();
  fxGroundChanged();
  seabedChanged(keys);
}

/** gpuocean's sea bed takes the sculpting too (so the waves shoal and the water shows the bed over a sculpted reef):
 *  its texels over these blocks, made in the place worker; nothing when gpuocean is not the sea */
export function seabedChanged(keys: Iterable<string>): void {
  const g = host().gpuSea();
  const list = [...keys];
  if (!g || !list.length) return;
  // (0.5 m: the water worker's BED_LAND_CAP, the bed's height capped on land)
  void place<{ i0: number; j0: number; w: number; h: number; data: Uint16Array }[]>({ type: 'seabed', keys: list, cap: 0.5 })
    .then((rects) => { for (const r of rects) g.ocean.setBed(r.i0, r.j0, r.w, r.h, r.data); })
    .catch((e: unknown) => console.warn('sea bed', e));
}

// ------------------------------------------------------------------ a stroke
interface Stroke { id: string; tool: SculptTool; tiles: Tiles; keys: Set<string>; last: { x: number; y: number } | null; at: number }
let stroke: Stroke | null = null;
let strokes = 0;
const lastRow = { id: '', tool: '', at: 0 };

/** one stamp of the brush at local (x, y): Clay's kernel run in the place worker over its ground (src/gen/place/
 *  strokes.ts); the tiles it changed come back whole, are swapped into the ground here and uploaded (no loop here) */
function stamp(st: Stroke, x: number, y: number): void {
  const r = resolveSculptStroke(st.tool, useEditor.getState().brush, getSculptModifiers());
  void queue(() => place<StampResult>({
    type: 'sculptstamp', stroke: st.id, tool: r.tool, brush: { ...r.brush }, sign: r.sign, only: r.only, x, y, smooth: useTools.getState().sculptSmooth,
  })).then((res) => {
    // the ground follows the brush now (the tiles swapped in, their changed rows copied into the atlas, packed by the
    // worker); the generation workers when the stroke ends
    const h = host(), atlas = h.sculptAtlas(), comp = composite(), field = h.terrain.sculpt!;
    for (const k in res.tiles) {
      const t = res.tiles[k];
      comp[k] = t;
      field.set(k, t, res.extents[k]);
      if (atlas && !atlas.setPacked(k, res.packed[k])) atlas.set(k, t);
      st.keys.add(k);
    }
    // (the culling boxes grow with the highest raise and deepest cut)
    h.sculptAtlas();
  }).catch((e: unknown) => console.warn('sculpt', e));
}

function strokeTool(tool: SculptTool) {
  return {
    begin(p: { x: number; z: number }) {
      stroke = { id: `s${++strokes}`, tool, tiles: {}, keys: new Set(), last: null, at: 0 };
      this.move(p);
    },
    move(p: { x: number; z: number }) {
      if (!stroke) return;
      const x = p.x, y = -p.z, now = performance.now(), rad = useEditor.getState().brush.radius;
      // a stamp every fifth of the brush along the drag, and at most 40 a second
      if (stroke.last && (Math.hypot(x - stroke.last.x, y - stroke.last.y) < rad * 0.2 || now - stroke.at < 25)) return;
      stroke.last = { x, y };
      stroke.at = now;
      stamp(stroke, x, y);
    },
    end() {
      const st = stroke;
      stroke = null;
      if (!st) return;
      // (after its last stamp: the stroke's own changes from the worker, added there to the row it joins, then the row)
      void queue(() => {
        const join = joining(st), base: Tiles = {};
        if (join) { const t = tilesOf(join); for (const k of st.keys) if (t[k]) base[k] = t[k]; }
        return place<{ stroke: Tiles; merged: Tiles | null }>({ type: 'sculptend', stroke: st.id, base: join ? base : null }).then((r) => ({ r, join }));
      }).then(({ r, join }) => {
        st.tiles = r.stroke;
        if (Object.keys(r.stroke).length) commit(st, join, r.merged);
      }).catch((e: unknown) => console.warn('sculpt', e));
    },
    radius: () => useEditor.getState().brush.radius,
  };
}

/** the row a stroke continues (Clay's coalescing: the same brush within two seconds), or null */
function joining(st: Stroke): EntityBase | null {
  const last = useEditor.getState().entities[lastRow.id];
  return last && isLayer(last) && lastRow.tool === st.tool && performance.now() - lastRow.at < COALESCE_MS && last.visible ? last : null;
}

/** the stroke becomes one undo step: a new row, or more of the last row when it continues it (its tiles with the
 *  stroke's added, made in the worker: `merged`) */
function commit(st: Stroke, join: EntityBase | null, merged: Tiles | null): void {
  const s = useEditor.getState(), now = performance.now();
  const last = join ? s.entities[join.id] : null;
  if (last && merged) {
    const tiles: Tiles = { ...tilesOf(last), ...merged };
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

const owners = latticeOwners;
const own: [string, number][] = [['', 0], ['', 0], ['', 0], ['', 0]];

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
