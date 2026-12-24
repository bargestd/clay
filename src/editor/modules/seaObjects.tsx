// The sea's things drawn by hand (docs/research/sea-shore/06-editable.md; Kobina, 22 Dec 2026: "this is a game engine where
// things are supposed to be creatable/editable/deletable"): surf, rip currents, boat runs and water looks under the Sea's
// Surface; sandbars, beach beds, rock shelves and harbour water under its Sea bed; and the wave styles a surf may take its
// numbers from. What each has is one table (src/sea/objects.ts); all are paths (src/editor/pathKind.ts); saved in world.json
// `surf`, `rips`, `boatRuns`, `waterLooks`, `seabars`, `seabeds`, `rockShelves`, `harbourWater`, `waveStyles`. A change goes to
// the sea in one go however many rows it touched (src/sea/shape.ts), and shows while it is dragged.
import * as THREE from 'three';
import type { EntityBase, EntityKind, ToolId } from '@sculptor/core/types';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { inside } from '../../gen/place/geom';
import { goesRound, SEA_KIND, SEA_KINDS, seaObj, waveStyle, type SeaKindDef, type SeaObj, type SeaObjKind, type SeaThings, type WaveStyle } from '../../sea/objects';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { host } from '../host';
import { centred, rowLocal, rowPts } from '../lines';
import { definePath, type PathKind } from '../pathKind';
import { distToRuns, gapsIn } from '../paths';

export const STYLES_GROUP = 'g:wavestyles';
export const isSeaObject = (e: EntityBase): boolean => SEA_KIND.has(e.kind);
export const isWaveStyle = (e: EntityBase): boolean => e.kind === 'wavestyle';
const ents = () => useEditor.getState().entities;
const on = (): boolean => host().q.surf > 0 && !!host().seaShape?.();

// ------------------------------------------------------------------ rows and records
type Look = Pick<SeaObj, 'set' | 'style' | 'colour'>;
const lookOf = (r: SeaObj): Look => ({ set: r.set, ...(r.style ? { style: r.style } : {}), ...(r.colour ? { colour: r.colour } : {}) });
function objRow(d: SeaKindDef, r: SeaObj): EntityBase {
  const { cx, cy, local } = centred(r.pts);
  return entity({ id: r.id, name: r.name, kind: d.kind as EntityKind, parentId: d.part, visible: !r.hidden, position: [cx, 0, -cy],
    data: { local, look: lookOf(r), ...(r.gaps?.length ? { gaps: [...r.gaps] } : {}), ...(r.by ? { by: [...r.by] } : {}) } });
}
let moving: { id: string; pts: Pt[] } | null = null;
/** a thing's record from its row (its own eye alone: with the Sea bed's eye shut the bars still shape the ground) */
export function seaRec(e: EntityBase): SeaObj {
  const pts = moving?.id === e.id ? moving.pts : rowPts(e);
  return seaObj(SEA_KIND.get(e.kind)!, { ...(e.data.look as Look), id: e.id, name: e.name, pts, gaps: gapsIn(e.data, pts.length), by: e.data.by as number[] | undefined, hidden: e.visible === false });
}
const styleRow = (s: WaveStyle): EntityBase => entity({ id: `wavestyle:${s.id}`, name: s.name, kind: 'wavestyle' as EntityKind, parentId: STYLES_GROUP, data: { sid: s.id, set: s.set } });
export const styleRec = (e: EntityBase): WaveStyle => waveStyle({ id: e.data.sid as string, name: e.name, set: e.data.set as Record<string, number> });
export const stylesNow = (): WaveStyle[] => seededRows(isWaveStyle).map(styleRec);
export const styleRowOf = (id: string): EntityBase | undefined => Object.values(ents()).find((e) => isWaveStyle(e) && e.data.sid === id);
export const rowsOf = (k: SeaObjKind): EntityBase[] => seededRows((e) => e.kind === k);

let due = false;
/** the rows as they are, to the sea: once for all the rows a change touched */
export function laySea(): void {
  if (due) return;
  due = true;
  queueMicrotask(() => {
    due = false;
    if (!ents()[STYLES_GROUP]) return;
    const things = Object.fromEntries(SEA_KINDS.map((d) => [d.kind, rowsOf(d.kind).map(seaRec)])) as SeaThings;
    host().seaShape?.()?.change({ things, styles: stylesNow() });
  });
}

// ------------------------------------------------------------------ made, changed, copied
const freeName = (base: string, test: (e: EntityBase) => boolean): string => {
  const names = new Set(Object.values(ents()).filter(test).map((e) => e.name));
  let n = 1;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
};
/** a thing's settings changed by `f` on its record (its points and breaks are the path's) */
export function changeSea(id: string, f: (r: SeaObj) => void): void {
  const s = useEditor.getState(), e = s.entities[id], d = e && SEA_KIND.get(e.kind);
  if (!e || !d) return;
  const r = structuredClone(seaRec(e));
  f(r);
  const c = seaObj(d, r), data: Record<string, unknown> = { ...e.data, look: lookOf(c) };
  if (c.by) data.by = c.by; else delete data.by;
  s.updateEntity(id, { data });
}
export function changeStyle(id: string, f: (r: WaveStyle) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isWaveStyle(e)) return;
  const r = structuredClone(styleRec(e));
  f(r);
  s.updateEntity(id, { data: { ...e.data, set: waveStyle(r).set } });
}
/** a style kept from a surf's numbers, which then takes its numbers from it (one undo step) */
export function styleFrom(e: EntityBase): void {
  const s = useEditor.getState(), r = seaRec(e), id = nextId('wavestyle'), from = stylesNow().find((q) => q.id === r.style);
  s.addEntities([styleRow({ id, name: freeName(e.name, isWaveStyle), set: from?.set ?? r.set })], s.selectedIds, 'Keep as a wave style');
  changeSea(e.id, (q) => { q.style = id; });
}
export function newStyle(from?: WaveStyle): void {
  const s = useEditor.getState(), id = nextId('wavestyle'), row = styleRow(waveStyle({ id, name: freeName(from?.name ?? 'Waves', isWaveStyle), set: from?.set }));
  s.addEntities([row], [row.id], from ? 'Copy wave style' : 'New wave style');
}
/** a style deleted: the surf that had it keeps its numbers (one undo step) */
export function removeStyle(e: EntityBase): void {
  const s = useEditor.getState(), r = styleRec(e), used = rowsOf('surf').filter((q) => seaRec(q).style === r.id);
  s.pushHistory('Delete wave style');
  useEditor.setState((st) => {
    const all = { ...st.entities };
    for (const q of used) { const { style: _s, ...look } = q.data.look as Look; all[q.id] = { ...q, data: { ...q.data, look: { ...look, set: r.set } } }; }
    delete all[e.id];
    return { entities: all, order: st.order.filter((id) => id !== e.id), selectedIds: st.selectedIds.filter((id) => id !== e.id) };
  });
}
/** a style Duplicate copied: its own id */
function ownCopy(e: EntityBase): void {
  queueMicrotask(() => {
    const cur = ents()[e.id];
    if (!cur || Object.values(ents()).filter((o) => isWaveStyle(o) && o.data.sid === cur.data.sid).length < 2) return;
    useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, sid: e.id } } } }));
  });
}

// ------------------------------------------------------------------ the path kinds
/** the numbers at the nodes carried through a reshape: each new node has the line's number where it now is */
function carry(old: readonly Pt[], by: readonly number[] | undefined, q: readonly Pt[], start: number): number[] | undefined {
  if (!by || by.length !== old.length) return undefined;
  if (q.length === old.length) return [...by];
  return q.map(([x, y]) => {
    let best = Infinity, v = start;
    for (let i = 0; i + 1 < old.length; i++) {
      const [ax, ay] = old[i], ex = old[i + 1][0] - ax, ey = old[i + 1][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-9))), d = Math.hypot(ax + ex * t - x, ay + ey * t - y);
      if (d < best) { best = d; v = by[i] + (by[i + 1] - by[i]) * t; }
    }
    return +v.toFixed(3);
  });
}
/** how near a thing's line a click is on it (m) */
export function wideOf(e: EntityBase): number {
  const r = seaRec(e).set;
  return e.kind === 'seabar' ? r.wide / 2 : e.kind === 'rip' ? r.width / 2 : 5;
}
/** a boat run gone round as a ring: only then has it a way round (out and back is the same from either end) */
const isRing = (e: EntityBase): boolean => e.kind === 'boatrun' && goesRound(rowPts(e));
/** how far to either side of its line a boat run's boats go (m; 0: along the line itself) */
const laneOf = (e: EntityBase): number => (e.kind === 'boatrun' && !isRing(e) ? seaRec(e).set.room : 0);
/** the height a boat run's line and nodes are drawn, picked and dragged at: the water's, where it is clicked and its boats go (23 Dec 2026:
 *  drawn on the bed, some 3 m under it, a node seen from the beach leapt 28 m as soon as it was dragged by 8 pixels) */
const onWater = () => (x: number, y: number): number => Math.max(host().terrain.heightAt(x, y), 0);
export const seaPaths = new Map<SeaObjKind, PathKind>(SEA_KINDS.map((d) => [d.kind, definePath({
  kind: d.kind, noun: d.noun, is: (e) => e.kind === d.kind, closed: d.closed, pts: rowPts,
  ...(d.kind === 'rip' ? { directed: true, turned: 'the water running the other way' } : {}),
  ...(d.kind === 'boatrun' ? { directed: isRing, turned: 'the boats going round the other way', flip: { when: isRing, label: () => 'Turn round (they go round the other way)' }, heightAt: onWater,
    // (by its line as drawn, not by what the pointer meets: in the game that is the bed under the water, some metres farther out)
    off: { parts: 'its boats go all along it: there is no way over a gap', bodyAdd: 'it is a line on the water, nothing either side of it: a double-click on the line adds a node' } } : {}),
  set(e, q, gaps) {
    const cur = ents()[e.id];
    if (!cur) return;
    const by = carry(rowPts(cur), cur.data.by as number[] | undefined, q, d.node?.def ?? 1), data: Record<string, unknown> = { ...cur.data, local: rowLocal(cur, q) };
    if (by) data.by = by; else delete data.by;
    if (gaps) { if (gaps.length) data.gaps = gaps; else delete data.gaps; }
    useEditor.getState().updateEntity(e.id, { data });
  },
  ...(d.closed ? {} : { gaps: (e: EntityBase) => gapsIn(e.data, rowPts(e).length), bodyReach: wideOf, snapReach: 8 }),
  make(q, gaps, look) {
    // (drawn new: as the last one of them picked or drawn was; its numbers at the nodes its own)
    const as = look ?? rowsOf(d.kind)[0], was = as?.data.look as Look | undefined;
    const by = look ? carry(rowPts(look), look.data.by as number[] | undefined, q, d.node?.def ?? 1) : undefined;
    return objRow(d, seaObj(d, { ...(was ? structuredClone(was) : {}), id: nextId(d.kind), name: look?.name ?? freeName(d.title, (e) => e.kind === d.kind), pts: q, gaps, by }));
  },
  draw: { tool: d.tool as ToolId },
  ...(d.closed ? { merge: { bridge: 10 } } : { merge: { bridge: 40 } }),
  duplicable: () => true,
})]));

// ------------------------------------------------------------------ the modules
const OVER: readonly SeaObjKind[] = ['harbour', 'seabed', 'waterlook', 'surf', 'seabar', 'rockshelf', 'rip', 'boatrun'];
function hitTest(kind: SeaObjKind) {
  const d = SEA_KIND.get(kind)!, over = OVER.indexOf(kind) / 10;
  return (probe: MenuProbe): MenuHitCandidate | null => {
    // (on the water where there is any over the ground there: that is what is seen)
    const { origin: o, direction: r } = probe.ray, top = r.y < 0 && o.y > 0 ? -o.y / r.y : -1, g = groundPointUnder(probe.ray);
    const at = top > 0 && (!g || o.distanceTo(g) > top) ? { x: o.x + r.x * top, y: -(o.z + r.z * top), far: top } : g ? { x: g.x, y: -g.z, far: o.distanceTo(g) } : null;
    if (!at) return null;
    let best: { e: EntityBase; d: number } | null = null;
    for (const e of rowsOf(kind)) {
      if (!shown(e)) continue;
      const q = rowPts(e);
      // (an outline by its edge or, a rock or a rip, by what it is; the water inside the others is still the sea's to pick)
      const l = d.closed ? (kind === 'rockshelf' && inside(at.x, at.y, q) ? 0 : distToRuns(at.x, at.y, [...q, q[0]].flat())) : distToRuns(at.x, at.y, q.flat(), gapsIn(e.data, q.length));
      // (a boat run by its line, or by the way its boats go out and back either side of it; not by the water between)
      const side = laneOf(e), m = side ? Math.min(l, Math.abs(l - side)) : l;
      if (m < (d.closed ? Math.max(1, at.far * 0.012) : Math.max(wideOf(e), at.far * 0.012)) && (!best || m < best.d)) best = { e, d: m };
    }
    return best ? { entityId: best.e.id, kind, subject: null, specificity: MENU_HIT.BODY - 2 + over, distance: at.far } : null;
  };
}
const v = new THREE.Vector3();
function objectModule(d: SeaKindDef): AccraModule {
  const path = seaPaths.get(d.kind)!, is = (e: EntityBase) => e.kind === d.kind;
  return {
    id: d.kind, title: d.title, kind: d.kind as EntityKind,
    seed: () => (on() ? host().seaShape!()!.now.things[d.kind].map((r) => objRow(d, r)) : []),
    apply(e, prev) {
      if (prev && prev !== e && prev.data === e.data && prev.visible === e.visible && prev.position === e.position && prev.rotation === e.rotation) return;
      if (moving?.id === e.id) moving = null;
      laySea();
    },
    removed: laySea,
    reordered: laySea,
    // (while the gizmo drags it, the sea goes with it)
    preview(e, o) {
      if (!is(e)) return;
      const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y);
      moving = { id: e.id, pts: (e.data.local as Pt[]).map(([a, b]): Pt => [o.position.x + a * c - b * s, -o.position.z + a * s + b * c]) };
      laySea();
    },
    save() {
      if (!ents()[STYLES_GROUP]) return;
      const w = host().worldEdits.data, l = rowsOf(d.kind).map(seaRec);
      if (l.length) w[d.key] = l; else delete w[d.key];
    },
    canReparent: (e, parent) => (is(e) ? parent?.id === d.part : true),
    ...path.hooks,
    bounds(e, out) {
      if (!is(e)) return false;
      out.makeEmpty();
      for (const [x, y] of rowPts(e)) out.expandByPoint(v.set(x, 0, -y));
      out.expandByScalar(d.closed ? 1 : wideOf(e) + laneOf(e));
      return true;
    },
    contextMenu: { hitTest: hitTest(d.kind), provider: () => null },
  };
}
export const seaObjectModules = (): AccraModule[] => [
  ...SEA_KINDS.map(objectModule),
  {
    id: 'wavestyles', title: 'Wave styles', kind: 'wavestyle' as EntityKind,
    seed: () => (on() ? [entity({ id: STYLES_GROUP, name: 'Wave styles', kind: 'group', parentId: 'sea:surface', data: { undeletable: true, startShut: true } }), ...host().seaShape!()!.now.styles.map(styleRow)] : []),
    apply(e, prev) {
      if (prev && prev !== e && prev.data === e.data) return;
      if (isWaveStyle(e) && !prev && !e.id.startsWith('wavestyle:')) ownCopy(e);
      laySea();
    },
    removed: laySea,
    save() {
      if (!ents()[STYLES_GROUP]) return;
      const w = host().worldEdits.data, l = stylesNow();
      if (l.length) w.waveStyles = l; else delete w.waveStyles;
    },
    canReparent: (e, parent) => (isWaveStyle(e) ? parent?.id === STYLES_GROUP : true),
    duplicable: isWaveStyle,
  },
  { id: STYLES_GROUP, title: 'Wave styles', duplicable: () => false },
];
