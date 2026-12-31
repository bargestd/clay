// Paint Plants (Clay's vegetation brush, on the game's plants): drag on the ground and plants are set down in the
// brush's circle, at the brush's density, kept apart from each other; Shift-drag takes plants out (those placed by
// hand, and the pipeline's own in isolated blocks). A stroke is one undo step. Every plant is an entity like one placed
// with a click, and the block's plants are built again with them, a few times a second at most, into the same
// instanced rungs as every other plant: a painted copse adds no draw call.
import { nextId, useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { shown, worldOf } from '../../accra';
import { useTools } from '../../tools';
import { blockAt } from '../../modules/blocks';
import { blockPlants, loadedPlants } from './data';
import { plantEntity } from './module';
import type { StrokeTool } from '../../extensions';
import { choices, MIXED } from './choice';

/** the city's own mix, for the Mixed choice: street, park, umbrella, small, casuarina, shrub, palm */
const MIX = [0.3, 0.2, 0.1, 0.2, 0.05, 0.1, 0.05];
/** plants per 100 m² at full density (one per 25 m²: a copse, not a hedge) */
const FULL = 4;
/** least distance between two painted plants (m), at size class 18; it scales with the size */
const GAP = 3.2;

let erasing = false;
let last: { x: number; z: number } | null = null;
/** the plants set down in this stroke (local x, y), to keep the next ones apart from them */
let laid: [number, number][] = [];
const rand = (() => { let s = 0x9e3779b9; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; })();

function species(): number {
  const t = useTools.getState().plantSpecies;
  if (t >= 0) return t;
  let r = rand();
  for (let i = 0; i < MIX.length; i++) { r -= MIX[i]; if (r <= 0) return i; }
  return 0;
}

/** a project's: the plant in hand, or one of the mix at its own size; `by` is how much larger or smaller than usual */
function ofList(by: number): { sp: number; tree?: string; kind?: number; k: number; tone: number } | null {
  const l = choices(), t = useTools.getState();
  if (!l) return null;
  const mix = t.plantSpecies < 0 ? l.filter((c) => MIXED.includes(c.id)) : [], c = mix.length ? mix[Math.floor(rand() * mix.length)] : l[t.plantSpecies] ?? l[0];
  // (a tree's first four tones are its greens; a shrub's are its own colours)
  return { sp: c.sp, tree: c.tree, kind: c.kind, k: Math.max(0, Math.min(31, (mix.length ? c.k : t.plantSize) + by)), tone: Math.floor(rand() * (c.kind !== undefined ? 8 : 3)) };
}

/** one dab of the brush at (x, y) local metres */
function dab(x: number, y: number): void {
  const s = useEditor.getState();
  const t = useTools.getState();
  const r = s.brush.radius;
  if (erasing) { erase(x, y, r); return; }
  const want = Math.max(1, Math.round((s.brush.strength * FULL * Math.PI * r * r) / 100 * 0.25));
  const gap = GAP * Math.pow(1.1, (t.plantSize - 18) / 2);
  const placed = Object.values(s.entities).filter((e) => e.kind === 'plant' && e.data.placed && shown(e));
  const near = (px: number, py: number) => laid.some(([lx, ly]) => Math.hypot(lx - px, ly - py) < gap)
    || placed.some((e) => { const w = worldOf(e); return Math.hypot(w.x - px, -w.z - py) < gap; });
  const add: Record<string, EntityBase> = {};
  for (let k = 0, tries = 0; k < want && tries < want * 6; tries++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * r;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (near(px, py)) continue;
    const own = ofList(Math.round((rand() - 0.5) * 4));
    const e = plantEntity(nextId('plant'), blockAt(px, py), own ? { x: px, y: py, w: 2 + Math.floor(rand() * 5), h: Math.floor(rand() * 4), ...own } : {
      x: px, y: py, sp: species(), k: Math.max(0, Math.min(31, t.plantSize + Math.round((rand() - 0.5) * 4))),
      w: 2 + Math.floor(rand() * 5), h: Math.floor(rand() * 4), tone: rand() < 0.85 ? Math.floor(rand() * 3) : 3 + Math.floor(rand() * 5),
    }, { placed: true });
    add[e.id] = e;
    laid.push([px, py]);
    k++;
  }
  if (Object.keys(add).length) useEditor.setState((st) => ({ entities: { ...st.entities, ...add } }));
}

/** take out what stands in the circle: placed plants go, the pipeline's own (isolated blocks) are hidden */
function erase(x: number, y: number, r: number): void {
  const s = useEditor.getState();
  const gone = new Set<string>();
  const hide: Record<string, EntityBase> = {};
  for (const e of Object.values(s.entities)) {
    if (e.kind !== 'plant' || !shown(e)) continue;
    const w = worldOf(e);
    if (Math.hypot(w.x - x, -w.z - y) > r) continue;
    if (e.data.placed) gone.add(e.id); else hide[e.id] = { ...e, visible: false };
  }
  // the pipeline's plants of the isolated blocks that are not entities yet: made, already hidden ("erased")
  for (const key of s.isolated) {
    const d = loadedPlants(key);
    if (!d) { void blockPlants(key); continue; }
    for (let i = 0; i < d.n; i++) {
      if (Math.hypot(d.x[i] - x, d.y[i] - y) > r) continue;
      const id = `plant:${key}:${d.qx[i]},${d.qy[i]}`;
      if (s.entities[id]) continue;
      hide[id] = plantEntity(id, key, { x: d.x[i], y: d.y[i], sp: d.sp[i], k: d.k[i], w: d.w[i], h: d.hc[i], tone: d.tone[i] },
        { qx: d.qx[i], qy: d.qy[i], ox: d.x[i], oy: d.y[i], o: [d.sp[i], d.k[i], d.w[i], d.hc[i], d.tone[i]], erased: true }, false);
    }
  }
  if (!gone.size && !Object.keys(hide).length) return;
  useEditor.setState((st) => {
    const entities = { ...st.entities, ...hide };
    for (const id of gone) delete entities[id];
    return { entities, selectedIds: st.selectedIds.filter((id) => !gone.has(id)) };
  });
}

export const paintTool: StrokeTool = {
  begin(p, erase) {
    const s = useEditor.getState();
    s.pushHistory(erase ? 'Take plants out' : 'Paint plants');
    s.select([]);
    erasing = erase;
    laid = [];
    last = { x: p.x, z: p.z };
    dab(p.x, -p.z);
  },
  move(p) {
    // a dab every third of the brush's radius along the stroke
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < useEditor.getState().brush.radius / 3) return;
    last = { x: p.x, z: p.z };
    dab(p.x, -p.z);
  },
  end() { last = null; laid = []; },
  radius: () => useEditor.getState().brush.radius,
};
