// Paint Ground: Clay's Paint Texture brush (its radius, strength and falloff, Shift to erase) with the game's ground
// classes for layers: laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete. A painted 10 m cell takes the
// class (its ground textures, grass and grass blades follow) and its colour over the photograph, as strongly as it was
// painted (src/gen/groundPaint.ts, src/render/groundPaint.ts). As with sculpting, the strokes of one class made within
// two seconds of each other are one row in Layers, under "Painted ground": its eye leaves it out, its trash removes
// it, each stroke is one undo step, and a row can be given another class whole. Saved in world.json `paint`.
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { Section, Select } from '@sculptor/ui/controls';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { addStrokeTool } from '../extensions';
import { useTools } from '../tools';
import { Note, Row, setDataStep } from '../ui/props';
import { ERASE, PAINT_CLASSES, cellsPerBlock, packPaint, unpackPaint, DRY } from '../../gen/groundPaint';
import { place } from '../../render/placeWorker';
import type { PaintLayer } from '../../gen/place/strokes';
import type { GroundPaint } from '../../render/groundPaint';

const GROUP = 'g:paint';
const COALESCE_MS = 2000;
type Tiles = Record<string, Uint8Array>;
const tilesOf = (e: EntityBase): Tiles => (e.data.tiles as Tiles | undefined) ?? {};
const isLayer = (e: EntityBase) => e.kind === 'paint';
const nameOf = (cls: number) => (cls === ERASE ? 'Erase' : cls & DRY ? `${PAINT_CLASSES[cls & 15]?.name ?? 'Land'} (dry ground)` : PAINT_CLASSES[cls]?.name ?? `Class ${cls}`);

/** the game's painted ground, once made (the first stroke, or a world that has paint) */
let ground: GroundPaint | null = null;
let making: Promise<GroundPaint | null> | null = null;
/** the painted ground made (the game makes it at load for a world that has paint: this is the same one); `brush`: the
 *  brush is waiting for it, so say so while the classes load */
function prepare(brush = false): Promise<GroundPaint | null> {
  making ??= host().groundPaint().then((g) => {
    ground = g;
    if (!g) {
      making = null;
      if (brush) useEditor.getState().setStatus('The ground classes are still loading: paint in a moment');
    }
    return g;
  });
  return making;
}

const n = () => cellsPerBlock(host().frame.chunk);

/** the visible layers, oldest first (the last to paint a cell wins it) */
function layers(): EntityBase[] {
  return Object.values(useEditor.getState().entities).filter((e) => isLayer(e) && shown(e)).sort((a, b) => Number(a.data.seq) - Number(b.data.seq));
}

/** the visible layers' tiles for these blocks (references: the message to the worker copies them) */
function layerTiles(keys: Iterable<string>): PaintLayer[] {
  const ks = [...keys];
  return layers().map((l) => {
    const t = tilesOf(l), o: Tiles = {};
    for (const k of ks) if (t[k]) o[k] = t[k];
    return { cls: Number(l.data.cls), tiles: o };
  });
}

/** stamps, compositions and ends on one chain, in order (each sees what the one before left) */
let chain: Promise<unknown> = Promise.resolve();
const queue = <T,>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f); chain = p.catch(() => {}); return p; };

/** these blocks' ground as the layers paint it, composed in the place worker (src/gen/place/strokes.ts) */
function recompose(keys: Iterable<string>): void {
  const list = [...keys];
  if (!list.length) return;
  if (!ground) {
    // (a row's eye, an undo, before the brush was first picked: the ground is made, then painted)
    void prepare().then((g) => { if (g) recompose(list); });
    return;
  }
  const ls = layerTiles(list);
  void queue(() => place<Record<string, Uint8Array | null>>({ type: 'paintcompose', keys: list, layers: ls })).then((out) => {
    for (const k in out) ground?.set(k, out[k]);
  }).catch((e: unknown) => console.warn('paint', e));
}

// ------------------------------------------------------------------ a stroke
interface Stroke { id: string; cls: number; tiles: Tiles; keys: Set<string>; last: { x: number; y: number } | null; at: number }
let stroke: Stroke | null = null;
let strokes = 0;
const lastRow = { id: '', cls: -1, at: 0 };

/** one stamp of the brush at local (x, y): Clay's falloff on the 10 m cells it covers, in the place worker, which
 *  hands back the blocks it touched composed (the layers, then the stroke) to upload */
function stamp(st: Stroke, x: number, y: number): void {
  const f = host().frame, b = useEditor.getState().brush, r = b.radius, keys: string[] = [];
  for (let cj = Math.floor((y - r - f.detail[1]) / f.chunk); cj <= Math.floor((y + r - f.detail[1]) / f.chunk); cj++) {
    for (let ci = Math.floor((x - r - f.detail[0]) / f.chunk); ci <= Math.floor((x + r - f.detail[0]) / f.chunk); ci++) keys.push(`${ci},${cj}`);
  }
  const ls = layerTiles(keys);
  void queue(() => place<Record<string, Uint8Array | null>>({
    type: 'paintstamp', stroke: st.id, cls: st.cls, x, y, radius: r, strength: b.strength, falloff: b.falloff, layers: ls,
  })).then((out) => {
    for (const k in out) { ground?.set(k, out[k]); st.keys.add(k); }
  }).catch((e: unknown) => console.warn('paint', e));
}

const strokeTool = {
  begin(p: { x: number; z: number }, erase: boolean) {
    if (!ground) { void prepare(true); return; }
    stroke = { id: `p${++strokes}`, cls: erase ? ERASE : useTools.getState().paintClass, tiles: {}, keys: new Set(), last: null, at: 0 };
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
    // (after its last stamp: the stroke's own cells from the worker, then its row)
    void queue(() => place<Tiles>({ type: 'paintend', stroke: st.id })).then((tiles) => {
      st.tiles = tiles;
      if (Object.keys(tiles).length) commit(st);
    }).catch((e: unknown) => console.warn('paint', e));
  },
  radius: () => useEditor.getState().brush.radius,
};

/** the stroke becomes one undo step: a new row, or more of the last row when it continues it (Clay's coalescing) */
function commit(st: Stroke): void {
  const s = useEditor.getState(), now = performance.now();
  const last = s.entities[lastRow.id];
  if (last && isLayer(last) && lastRow.cls === st.cls && Number(last.data.cls) === st.cls && now - lastRow.at < COALESCE_MS && last.visible) {
    const tiles: Tiles = { ...tilesOf(last) };
    for (const k of Object.keys(st.tiles)) {
      const t = new Uint8Array(tiles[k] ?? n() * n()), add = st.tiles[k];
      for (let i = 0; i < t.length; i++) t[i] = Math.min(255, t[i] + add[i]);
      tiles[k] = t;
    }
    s.pushHistory(`Paint: ${nameOf(st.cls)}`);
    s.updateEntity(last.id, { data: { ...last.data, tiles, strokes: Number(last.data.strokes ?? 1) + 1 } });
  } else {
    const k = Object.values(s.entities).filter((e) => isLayer(e) && Number(e.data.cls) === st.cls).length + 1;
    const id = nextId('paint');
    s.addEntity(entity({ id, name: `${nameOf(st.cls)} ${k}`, kind: 'paint', parentId: GROUP, data: { cls: st.cls, tiles: st.tiles, strokes: 1, seq: Date.now() } }), false, `Paint: ${nameOf(st.cls)}`);
    lastRow.id = id;
  }
  lastRow.cls = st.cls;
  lastRow.at = now;
}

// ------------------------------------------------------------------ the module
function LayerProps({ entity: e }: { entity: EntityBase }) {
  const t = tilesOf(e), keys = Object.keys(t);
  let cells = 0;
  for (const k of keys) for (const v of t[k]) if (v) cells++;
  const cls = Number(e.data.cls);
  const options = [...PAINT_CLASSES.map((c, i) => ({ value: String(i), label: c.name })), { value: String(ERASE), label: 'Erase (the ground as it was)' }];
  return (
    <>
      <Section title="Paint layer">
        <Select label="Class" value={String(cls)} options={options} onChange={(v) => setDataStep(e.id, 'cls', Number(v), 'Paint class')} />
        <Row label="Strokes">{String(e.data.strokes ?? 1)}</Row>
        <Row label="Ground">{cells} cells of 10 m · {keys.length ? keys.join(' · ') : 'no block'}</Row>
      </Section>
      <Note>A painted cell takes the class (its textures and grass) and its colour over the photograph, as strongly as it was painted. The eye leaves the layer out, Delete removes it; a later layer paints over an earlier one. Water is not painted over.</Note>
    </>
  );
}

export function paintModule(): AccraModule {
  return {
    id: 'paint',
    title: 'Paint Ground',
    kind: 'paint',
    seed() {
      addStrokeTool('paint.texture', strokeTool);
      const saved = host().worldEdits.data.paint?.layers ?? [];
      return [
        entity({ id: GROUP, name: 'Painted ground', kind: 'group', data: { undeletable: true } }),
        ...saved.map((l, i) => {
          const tiles: Tiles = {};
          for (const k in l.tiles) tiles[k] = unpackPaint(l.tiles[k]);
          // (a water body's water and dry ground are filed under its row and painted after every other layer:
          // src/editor/modules/water.tsx)
          const water = /^(.+):(wet|dry)$/.exec(l.id)?.[1];
          return entity({ id: l.id, name: l.name, kind: 'paint', parentId: water ?? GROUP, visible: l.visible, data: { cls: l.cls, tiles, strokes: 1, seq: water ? 9e15 + i : i, ...(water ? { waterOf: water } : {}) } });
        }),
      ];
    },
    apply(e, prev) {
      if (!isLayer(e)) return;
      if (!prev || prev === e || tilesOf(prev) !== tilesOf(e) || prev.visible !== e.visible || prev.data.cls !== e.data.cls) {
        recompose(new Set([...Object.keys(prev ? tilesOf(prev) : {}), ...Object.keys(tilesOf(e))]));
      }
    },
    removed(e) {
      if (isLayer(e)) recompose(Object.keys(tilesOf(e)));
    },
    // (the ground and its classes are ready before the brush is first put down)
    editing(on) { if (on && useEditor.getState().activeTool === 'paint.texture') void prepare(true); },
    duplicable: () => false,
    save() {
      const list = Object.values(useEditor.getState().entities).filter(isLayer).sort((a, b) => Number(a.data.seq) - Number(b.data.seq)).map((e) => {
        const tiles: Record<string, string> = {};
        for (const [k, t] of Object.entries(tilesOf(e))) tiles[k] = packPaint(t);
        return { id: e.id, name: e.name, cls: Number(e.data.cls), visible: e.visible, tiles };
      });
      const d = host().worldEdits.data;
      if (list.length) d.paint = { layers: list }; else delete d.paint;
    },
    PropertiesComponent: LayerProps,
  };
}

// the brush made ready when its tool is picked
let lastTool = '';
useEditor.subscribe((s) => {
  if (s.activeTool === lastTool) return;
  lastTool = s.activeTool;
  if (s.activeTool === 'paint.texture' && s.editing) void prepare(true);
});
