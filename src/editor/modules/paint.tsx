// Paint Ground: Clay's Paint Texture brush (its radius, strength and falloff, Shift to erase) with the game's ground
// classes for layers: laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete. A painted 10 m cell takes the
// class (its ground textures, grass and grass blades follow) and its colour over the photograph, as strongly as it was
// painted (src/gen/groundPaint.ts, src/render/groundPaint.ts). As with sculpting, the strokes of one class made within
// two seconds of each other are one row in Layers, under "Painted ground": its eye leaves it out, its trash removes
// it, each stroke is one undo step, and a row can be given another class whole. Saved in world.json `paint`.
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { smoothstep } from '@sculptor/math/prng';
import { Section, Select } from '@sculptor/ui/controls';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { addStrokeTool } from '../extensions';
import { useTools } from '../tools';
import { Note, Row, setDataStep } from '../ui/props';
import { CELL, ERASE, PAINT_CLASSES, cellsPerBlock, composePaint, packPaint, unpackPaint } from '../../gen/groundPaint';
import type { GroundPaint } from '../../render/groundPaint';

const GROUP = 'g:paint';
const COALESCE_MS = 2000;
type Tiles = Record<string, Uint8Array>;
const tilesOf = (e: EntityBase): Tiles => (e.data.tiles as Tiles | undefined) ?? {};
const isLayer = (e: EntityBase) => e.kind === 'paint';
const nameOf = (cls: number) => (cls === ERASE ? 'Erase' : PAINT_CLASSES[cls]?.name ?? `Class ${cls}`);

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

/** these blocks' ground as the layers (and the stroke being made, last) paint it */
function recompose(keys: Iterable<string>, extra?: { cls: number; tiles: Tiles }): void {
  if (!ground) {
    // (a row's eye, an undo, before the brush was first picked: the ground is made, then painted)
    const list = [...keys];
    void prepare().then((g) => { if (g) recompose(list); });
    return;
  }
  const ls = layers(), N = n();
  for (const k of keys) {
    const list = ls.map((l) => ({ cls: Number(l.data.cls), tile: tilesOf(l)[k] }));
    if (extra) list.push({ cls: extra.cls, tile: extra.tiles[k] });
    ground.set(k, composePaint(list, N));
  }
}

// ------------------------------------------------------------------ a stroke
interface Stroke { cls: number; tiles: Tiles; keys: Set<string>; last: { x: number; y: number } | null; at: number }
let stroke: Stroke | null = null;
const lastRow = { id: '', cls: -1, at: 0 };

/** one stamp of the brush at local (x, y): Clay's falloff (SplatMap.paint), on the 10 m cells it covers */
function stamp(st: Stroke, x: number, y: number): void {
  const f = host().frame, N = n(), b = useEditor.getState().brush;
  const r = b.radius, amount = Math.min(1, b.strength);
  const touched = new Set<string>();
  for (let cy = Math.floor((y - r - f.detail[1]) / CELL); cy <= Math.floor((y + r - f.detail[1]) / CELL); cy++) {
    for (let cx = Math.floor((x - r - f.detail[0]) / CELL); cx <= Math.floor((x + r - f.detail[0]) / CELL); cx++) {
      const px = f.detail[0] + (cx + 0.5) * CELL, py = f.detail[1] + (cy + 0.5) * CELL, d = Math.hypot(px - x, py - y);
      if (d > r || cx < 0 || cy < 0) continue;
      const ci = Math.floor(cx / N), cj = Math.floor(cy / N);
      if (ci >= f.chunksX || cj >= f.chunksY) continue;
      const w = (1 - smoothstep(b.falloff, 1, d / r)) * amount * 255;
      if (w < 1) continue;
      const key = `${ci},${cj}`, t = (st.tiles[key] ??= new Uint8Array(N * N)), o = (cy - cj * N) * N + (cx - ci * N);
      t[o] = Math.min(255, t[o] + w);
      st.keys.add(key);
      touched.add(key);
    }
  }
  recompose(touched, st);
}

const strokeTool = {
  begin(p: { x: number; z: number }, erase: boolean) {
    if (!ground) { void prepare(true); return; }
    stroke = { cls: erase ? ERASE : useTools.getState().paintClass, tiles: {}, keys: new Set(), last: null, at: 0 };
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
    if (st?.keys.size) commit(st);
  },
  radius: () => useEditor.getState().brush.radius,
};

/** the stroke becomes one undo step: a new row, or more of the last row when it continues it (Clay's coalescing) */
function commit(st: Stroke): void {
  const s = useEditor.getState(), now = performance.now();
  const last = s.entities[lastRow.id];
  if (last && isLayer(last) && lastRow.cls === st.cls && Number(last.data.cls) === st.cls && now - lastRow.at < COALESCE_MS && last.visible) {
    const tiles: Tiles = { ...tilesOf(last) };
    for (const k of st.keys) {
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
          // (a water body's water is filed under its row and painted after every other layer: src/editor/modules/water.tsx)
          const water = /^(.+):wet$/.exec(l.id)?.[1];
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
