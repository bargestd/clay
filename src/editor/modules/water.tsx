// Water bodies and rivers drawn in the editor (Clay's Water and River tools, made as the game makes its own water). The
// city's water is the pipeline's: its cells are the ground class "water" (10 m cells) and the ground under them is
// flattened to the water's level, so the terrain itself is the water's surface: it paints it (Low, Medium) or lays
// gpuocean's inland water over it (High, Ultra), and the water has the terrain's edge. A water body drawn here is made
// the same way, of two layers the editor already has, filed under its row: its bed (a sculpt layer: the ground inside
// at the water's level, a shore just above it round the edge, then back to the ground as it was) and its water (a
// paint layer of the water class over the cells inside). So it costs the frame nothing that the city's water does not.
// A lake is an outline (Lake tool: click round it, Enter closes it); a river a line with a width, its level falling
// from source to mouth (River tool). Properties set the level (or fill it to its shore's lowest point), a river's
// width and levels; the round handles reshape it. Saved as its layers (world.json `sculpt` and `paint`) and its row.
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { Btn, Section, Select } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { addDrawTool, areaOf, bboxOf, handleDouble, handlePress, inside, lengthOf, lineDist, ringDist, showHandles, type Pt } from '../draw';
import { shapeTiles } from './sculpt';
import { CELL, cellsPerBlock, WATER_CLASS } from '../../gen/groundPaint';

const GROUP = 'g:water';
const isBody = (e: EntityBase) => e.kind === 'water' && e.data.body === true;
const isRiver = (e: EntityBase) => e.data.shape === 'river';
/** the shore round the water: flat just above it, then back to the ground as it was (m) */
const SHORE = 6, BLEND = 10, SHORE_UP = 0.3;
/** paint layers draw in order: the water's come last, so a painted cell under them is water */
const WATER_SEQ = 9e15;

type Tiles8 = Record<string, Uint8Array>;
type Tiles32 = Record<string, Float32Array>;
const ptsOf = (e: EntityBase) => (e.data.pts as Pt[] | undefined) ?? [];

// ------------------------------------------------------------------ drawing
function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Water bodies', kind: 'group', data: { undeletable: true } }); }

/** the lowest ground round an outline (m): a lake filled to there stays in its basin */
function shoreLevel(q: Pt[]): number {
  const t = host().terrain;
  let lo = Infinity;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 0; k < n; k++) lo = Math.min(lo, t.unsculptedAt(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n));
  }
  return +(lo - SHORE_UP).toFixed(2);
}

function addBody(shape: 'lake' | 'river', pts: Pt[]): void {
  const s = useEditor.getState(), t = host().terrain, id = nextId('water');
  const n = Object.values(s.entities).filter((e) => isBody(e) && e.data.shape === shape).length + 1;
  const data: Record<string, unknown> = { body: true, shape, pts };
  if (shape === 'lake') data.level = shoreLevel(pts);
  else {
    const l0 = +(t.unsculptedAt(...pts[0]) - 0.8).toFixed(2), l1 = +(t.unsculptedAt(...pts[pts.length - 1]) - 0.8).toFixed(2);
    Object.assign(data, { width: 16, level: l0, level1: Math.min(l0, l1) });
  }
  const e = entity({ id, name: `${shape === 'lake' ? 'Lake' : 'River'} ${n}`, kind: 'water', parentId: GROUP, position: [pts[0][0], t.heightAt(...pts[0]), -pts[0][1]], data });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], shape === 'lake' ? 'Draw lake' : 'Draw river');
}

addDrawTool({ id: 'place.water', closed: true, noun: 'lake', done: (q) => addBody('lake', q) });
addDrawTool({ id: 'spline.river', closed: false, noun: 'river', done: (q) => addBody('river', q) });

// ------------------------------------------------------------------ its layers
/** the body's bed and water, made again from its outline and levels (no history step of their own: they follow the row) */
function regenerate(e: EntityBase): void {
  const s = useEditor.getState(), d = e.data, q = ptsOf(e), river = isRiver(e);
  if (q.length < (river ? 2 : 3)) return;
  const bedId = `${e.id}:bed`, wetId = `${e.id}:wet`, bed = s.entities[bedId], wet = s.entities[wetId];
  const W = Number(d.width ?? 16), L0 = Number(d.level ?? 0), L1 = Number(d.level1 ?? L0), len = river ? lengthOf(q) : 1;
  const at = (x: number, y: number): { dd: number; lev: number } => {
    if (!river) return { dd: ringDist(x, y, q), lev: L0 };
    const r = lineDist(x, y, q);
    return { dd: r.d - W / 2, lev: L0 + (L1 - L0) * Math.min(1, r.s / len) };
  };
  const box = bboxOf(q, (river ? W / 2 : 0) + SHORE + BLEND + 4);
  // the bed: the water's level inside, a shore just above it, then the ground as it was
  const tiles = shapeTiles(box, (x, y, cur) => {
    const { dd, lev } = at(x, y);
    if (dd <= 0) return lev;
    if (dd <= SHORE) return lev + SHORE_UP;
    if (dd <= SHORE + BLEND) { const f = (dd - SHORE) / BLEND, k = f * f * (3 - 2 * f); return lev + SHORE_UP + (cur - lev - SHORE_UP) * k; }
    return null;
  }, bed && shown(bed) ? (bed.data.tiles as Tiles32) : undefined);
  // the water: the 10 m cells whose middles are in it (a river's out to 3 m past its edge, so a narrow one stays whole)
  const f = host().frame, n = cellsPerBlock(f.chunk), cells: Tiles8 = {};
  for (let cj = Math.floor((box[1] - f.detail[1]) / f.chunk); cj <= Math.floor((box[3] - f.detail[1]) / f.chunk); cj++) {
    for (let ci = Math.floor((box[0] - f.detail[0]) / f.chunk); ci <= Math.floor((box[2] - f.detail[0]) / f.chunk); ci++) {
      if (ci < 0 || cj < 0 || ci >= f.chunksX || cj >= f.chunksY) continue;
      let t: Uint8Array | null = null;
      for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) {
        const x = f.detail[0] + ci * f.chunk + (i + 0.5) * CELL, y = f.detail[1] + cj * f.chunk + (r + 0.5) * CELL;
        if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
        const w = river ? lineDist(x, y, q).d < W / 2 + 3 : inside(x, y, q);
        if (w) (t ??= new Uint8Array(n * n))[r * n + i] = 255;
      }
      if (t) cells[`${ci},${cj}`] = t;
    }
  }
  const vis = shown(e);
  const bedRow = entity({ id: bedId, name: `${e.name}: bed`, kind: 'terrain', parentId: e.id, visible: vis, data: { sculpt: true, tool: 'sculpt.flatten', tiles, strokes: 1, waterOf: e.id } });
  const wetRow = entity({ id: wetId, name: `${e.name}: water`, kind: 'paint', parentId: e.id, visible: vis, data: { cls: WATER_CLASS, tiles: cells, strokes: 1, seq: WATER_SEQ + (wet ? Number(wet.data.seq) - WATER_SEQ : Date.now() % 1e9), waterOf: e.id } });
  useEditor.setState((st) => ({ entities: { ...st.entities, [bedId]: bedRow, [wetId]: wetRow } }));
}

const sameShape = (a: EntityBase, b: EntityBase) => a.data.pts === b.data.pts && a.data.level === b.data.level && a.data.level1 === b.data.level1 && a.data.width === b.data.width;

// ------------------------------------------------------------------ picking and handles
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState(), dist = probe.ray.origin.distanceTo(g);
  for (const e of Object.values(s.entities)) {
    if (!isBody(e) || !shown(e)) continue;
    const q = ptsOf(e);
    const inIt = isRiver(e) ? lineDist(x, y, q).d < Number(e.data.width ?? 16) / 2 : inside(x, y, q);
    if (inIt) return { entityId: e.id, kind: 'water', subject: { water: e.id }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.3 };
  }
  return null;
}

const editing = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && isBody(e) && s.selectedIds.length === 1 ? e : null;
};

// ------------------------------------------------------------------ properties
function BodyProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, q = ptsOf(e), river = isRiver(e), t = host().terrain;
  const lo = Math.floor(Math.min(...q.map((p) => t.unsculptedAt(p[0], p[1]))) - 15), hi = Math.ceil(Math.max(...q.map((p) => t.unsculptedAt(p[0], p[1]))) + 5);
  return (
    <>
      <Section title={river ? 'River' : 'Water body'}>
        <Row label={river ? 'Length' : 'Area'}>{river ? `${Math.round(lengthOf(q))} m` : `${(areaOf(q) / 1e4).toFixed(2)} ha`}</Row>
        {river ? (
          <>
            <HistorySlider label="Width (m)" history="River width" value={Number(d.width ?? 16)} min={12} max={120} step={1} onChange={(v) => setData(e.id, 'width', v)} />
            <HistorySlider label="Level at its source (m)" history="River level" value={Number(d.level)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level', v)} />
            <HistorySlider label="Level at its mouth (m)" history="River level" value={Number(d.level1)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level1', Math.min(v, Number(d.level)))} />
          </>
        ) : (
          <>
            <HistorySlider label="Level (m)" history="Water level" value={Number(d.level)} min={lo} max={hi} step={0.1} onChange={(v) => setData(e.id, 'level', v)} />
            <Btn onClick={() => setDataStep(e.id, 'level', shoreLevel(q), 'Water level')}>Fill to its shore</Btn>
          </>
        )}
        <Select label="Kind" value={String(d.look ?? (river ? 'river' : 'lake'))} options={[{ value: 'lake', label: 'Lake, pond, reservoir' }, { value: 'lagoon', label: 'Lagoon' }, { value: 'river', label: 'River, stream, drain' }]}
          onChange={(v) => setDataStep(e.id, 'look', v, 'Water kind')} />
      </Section>
      <Note>The ground inside is laid at the water's level and the ground class there is water, as the city's own water is: the terrain paints it (Low, Medium) or gpuocean's inland water lies on it (High, Ultra). Drag a round handle to reshape it; a double-click on the outline adds one, on a handle removes it. Its bed and water are the rows under it.</Note>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function waterBodiesModule(): AccraModule {
  return {
    id: 'waterbodies',
    title: 'Water bodies',
    kind: 'water',
    seed() {
      // the bodies are rows of the layout (world.json `layers`); their bed and water are the sculpt and paint modules'
      // rows, filed under them
      const saved = host().worldEdits.data.water ?? [];
      return [groupEntity(), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'water', parentId: GROUP, visible: !r.hidden,
        position: [r.pts[0][0], host().terrain.heightAt(...r.pts[0]), -r.pts[0][1]],
        data: { body: true, shape: r.shape, pts: r.pts, level: r.level, level1: r.level1 ?? null, width: r.width ?? null, look: r.look ?? null } }))];
    },
    apply(e, prev) {
      if (!isBody(e)) return;
      const s = useEditor.getState();
      if (!prev || !sameShape(prev, e) || !s.entities[`${e.id}:bed`]) queueMicrotask(() => { const cur = useEditor.getState().entities[e.id]; if (cur) regenerate(cur); });
      else if (prev.visible !== e.visible || prev.name !== e.name) {
        // its layers follow its eye and its name
        for (const k of ['bed', 'water'] as const) {
          const id = `${e.id}:${k === 'water' ? 'wet' : 'bed'}`, c = s.entities[id];
          if (c && (c.visible !== e.visible || c.name !== `${e.name}: ${k}`)) s.updateEntity(id, { visible: e.visible, name: `${e.name}: ${k}` });
        }
      }
      if (editing()?.id === e.id) showHandles(ptsOf(e));
    },
    removed(e) {
      if (!isBody(e)) return;
      // (its layers go with it)
      const s = useEditor.getState(), gone = [`${e.id}:bed`, `${e.id}:wet`].filter((id) => s.entities[id]);
      if (gone.length) queueMicrotask(() => useEditor.setState((st) => { const entities = { ...st.entities }; for (const id of gone) delete entities[id]; return { entities }; }));
      showHandles(null);
    },
    save() {
      const list = Object.values(useEditor.getState().entities).filter(isBody).map((e) => ({
        id: e.id, name: e.name, shape: String(e.data.shape) as 'lake' | 'river', pts: ptsOf(e), level: Number(e.data.level),
        ...(isRiver(e) ? { level1: Number(e.data.level1), width: Number(e.data.width) } : {}),
        ...(e.data.look ? { look: String(e.data.look) } : {}), ...(!e.visible ? { hidden: true } : {}),
      }));
      const d = host().worldEdits.data;
      if (list.length) d.water = list; else delete d.water;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isBody(e) || parent?.id === GROUP,
    gizmo: () => null,
    pressAt(probe) {
      const e = editing();
      return e ? handlePress(probe, ptsOf(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q } }), 'Reshape water') : null;
    },
    doubleClickAt(probe) {
      const e = editing();
      return e ? handleDouble(probe, ptsOf(e), !isRiver(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, pts: q } }), 'Reshape water') : false;
    },
    bounds(e, out) {
      if (!isBody(e)) return false;
      const t = host().terrain, b = bboxOf(ptsOf(e), 10);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 5, -b[3]);
      out.max.set(b[2], out.min.y + 20, -b[1]);
      return true;
    },
    editing(on) { if (!on) showHandles(null); else { const e = editing(); showHandles(e ? ptsOf(e) : null); } },
    contextMenu: { hitTest, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isBody(e) ? <BodyProps entity={e} /> : null),
  };
}

// the selected body's handles
let lastSel = '';
useEditor.subscribe((s) => {
  const id = s.selectedIds[0] ?? '';
  if (id === lastSel) return;
  lastSel = id;
  const e = editing();
  showHandles(e ? ptsOf(e) : null);
});
