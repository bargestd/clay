// The railway in the world editor (Kobina, 30 Dec 2026: "put it into the game and world editor"; 29 Dec: "just the rail line tracks for now. adding vehicle crossings and
// other infra"): its lines, the crossings on them and what stands beside them (stations, platforms, stops, signals, boards...) are rows under "Railway", each with its own
// Properties (src/editor/panels/rail.tsx). The document is the game's own (src/rail/book.ts, world.json `rail`): a row is written into it by the same calls an agent makes,
// what it refuses is said in the status line and the row put back as it was; Undo is the editor's, as for every row.
// A line drawn here is a path like any other (src/editor/pathKind.ts); the city's two, with trains on them, keep the course the map gives them. A crossing or a thing always
// stands by a line: put down or moved, it goes to the nearest place on it.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { FIELDS, THINGS, type Crossing, type Pt, type RailLine, type Row, type Sort, type Thing, type Wrote } from '../../rail/book';
import type { CityRail } from '../../rail/city';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { centred, rowLocal, rowPts } from '../lines';
import { definePath } from '../pathKind';
import { pickPoint } from '../pick';
import { regenRail } from '../regen';
import { useTools } from '../tools';

const GROUP = 'g:rail', UNDER: Record<Sort, string> = { lines: 'g:rail-lines', crossings: 'g:rail-crossings', things: 'g:rail-things' };
const SORTS: Sort[] = ['lines', 'crossings', 'things'], ONE = { lines: 'railline', crossings: 'railcrossing', things: 'railthing' } as const;
export const isRail = (e: EntityBase): boolean => e.kind === 'railline' || e.kind === 'railcrossing' || e.kind === 'railthing';
export const sortOfRow = (e: EntityBase): Sort => SORTS.find((s) => ONE[s] === e.kind)!;
export const isCity = (e: EntityBase): boolean => e.data.city === true;
export const railId = (e: EntityBase): string => (e.id.startsWith('rail:') ? e.id.slice(5) : e.id);
const rowId = (id: string): string => (id in useEditor.getState().entities ? id : `rail:${id}`);

let rail: CityRail | null = null;
export const railNow = (): CityRail | null => rail;
const say = (t: string): void => useEditor.getState().setStatus(t);

// ------------------------------------------------------------------ rows and records
/** a record's row; `had`: the row it has, whose id it keeps */
function rowOf(sort: Sort, r: Row, had?: EntityBase): EntityBase {
  const { id, name, hidden, city, ...rest } = structuredClone(r) as Row & { city?: unknown; pts?: Pt[]; at?: Pt }, data: Record<string, unknown> = { ...rest, ...(city !== undefined && { city: true }) };
  let x: number, y: number;
  if (sort === 'lines') { const c = centred(rest.pts!); x = c.cx; y = c.cy; delete data.pts; data.local = c.local; } else { [x, y] = rest.at!; delete data.at; }
  return entity({ id: had?.id ?? `rail:${id}`, name: name || cap(ONE[sort].slice(4)), kind: ONE[sort], parentId: UNDER[sort], position: [x, host().terrain.heightAt(x, y), -y], visible: !hidden, data });
}
const cap = (t: string): string => t[0].toUpperCase() + t.slice(1);
/** what a row says of its record, field by field */
function recOf(e: EntityBase): Record<string, unknown> {
  const sort = sortOfRow(e), w = worldOf(e), out: Record<string, unknown> = {};
  for (const k of Object.keys(FIELDS[sort])) if (k in e.data) out[k] = e.data[k];
  out.name = e.name; out.hidden = !shown(e);
  if (sort === 'lines') out.pts = rowPts(e); else out.at = [+w.x.toFixed(2), +(-w.z).toFixed(2)];
  return out;
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** what is different between a row and its record */
function changes(e: EntityBase, r: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(recOf(e))) if (!same(v, (r as unknown as Record<string, unknown>)[k])) out[k] = v;
  // (the city's own course is the map's: its row only stands for it; and a hidden group's name is no change of each)
  if (isCity(e)) { delete out.pts; if (sortOfRow(e) === 'lines') delete out.hidden; }
  return out;
}

// ------------------------------------------------------------------ into the document, and back
const areas: [number, number, number, number][] = [];
/** the ground a record lies on or keeps clear, to be made again */
function dirty(r: Row | null): void {
  if (!r) return;
  const put = (x0: number, y0: number, x1: number, y1: number, m: number): void => { areas.push([Math.min(x0, x1) - m, Math.min(y0, y1) - m, Math.max(x0, x1) + m, Math.max(y0, y1) + m]); };
  if ('pts' in r) { if (!r.city) for (let i = 0; i + 1 < r.pts.length; i++) put(...r.pts[i], ...r.pts[i + 1], 15); return; }
  put(...r.at, ...r.at, 'guard' in r ? Math.max(25, r.road_m + 5) : r.what === 'station' ? Math.max(75, r.long_m / 2 + 8) : r.what === 'platform' ? r.long_m / 2 + 8 : 4);
}
let due = false;
/** the rows set to what the document has, where it has put something elsewhere (onto its line) or refused it; not a step of its own in the history */
function settle(): void {
  if (due) return; due = true;
  queueMicrotask(() => {
    due = false; const R = rail; if (!R) return; const put: Record<string, EntityBase> = {}, gone: string[] = [], all = useEditor.getState().entities;
    for (const e of Object.values(all)) {
      if (!isRail(e)) continue; const r = R.book.get(railId(e)); if (!r) { gone.push(e.id); continue; }
      const d = changes(e, r), sort = sortOfRow(e); if ('hidden' in d && !e.visible === r.hidden) delete d.hidden; // (hidden with its group)
      if (Object.keys(d).length) { const n = rowOf(sort, r, e); put[e.id] = { ...e, name: n.name, position: n.position, rotation: n.rotation, visible: n.visible, data: n.data }; }
    }
    if (!gone.length && !Object.keys(put).length) return;
    useEditor.setState((s) => { const entities = { ...s.entities, ...put }; for (const id of gone) delete entities[id]; return { entities, ...(gone.length && { selectedIds: s.selectedIds.filter((i) => !gone.includes(i)) }) }; });
  });
}
function answer(w: Wrote): Wrote { if (w.refused.length) say(w.refused.join(' · ')); else if (w.adjusted.length) say(w.adjusted.join(' · ')); settle(); return w; }
/** a bend's radius goes with its node when nodes come or go beside it */
function bends(was: RailLine, pts: Pt[]): Record<number, number> {
  if (was.pts.length === pts.length) return was.radius;
  return Object.fromEntries(Object.entries(was.radius).flatMap(([k, v]) => { const p = was.pts[+k], n = p ? pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) : -1; return n < 0 ? [] : [[n, v]]; }));
}
function write(e: EntityBase): void {
  const R = rail; if (!R) return; const id = railId(e), sort = sortOfRow(e), was = R.book.get(id); R.book.held = true;
  if (!was) {
    if (isCity(e)) return; const { name, hidden, ...o } = recOf(e); if (sort !== 'lines') { const l = o.line as string; if (!R.book.get(l)) delete o.line; }
    const w = answer(R.book.place(sort, [{ id, name, ...o, ...(hidden ? { hidden } : {}) }])); if (w.ok) dirty(R.book.get(id)); return;
  }
  const d = changes(e, was); if (!Object.keys(d).length) return;
  if (d.pts) d.radius = same(e.data.radius, (was as RailLine).radius) ? bends(was as RailLine, d.pts as Pt[]) : e.data.radius;
  // (moved by hand beside another line: it goes over to that one, nearest first)
  if (d.at && !d.line && !isCity(e)) { const n = nearest(d.at as Pt, 60); if (n && n.id !== (was as Thing).line) d.line = n.id; }
  dirty(was); const w = answer(R.book.set([{ id, ...d }])); if (w.ok) dirty(R.book.get(id));
}
/** the line nearest to a place, and how far off it is (negative: on its left) */
export function nearest(p: Pt, within: number): { id: string; off: number; old: boolean } | null {
  let best = within, out: { id: string; off: number; old: boolean } | null = null; const R = rail; if (!R) return null;
  for (const l of R.book.lines) { if (l.hidden) continue; const n = R.laid.near(l.id, p); if (n && Math.abs(n[1]) < best) { best = Math.abs(n[1]); out = { id: l.id, off: n[1], old: l.kind !== 'new' }; } }
  return out;
}

// ------------------------------------------------------------------ put down
/** a click with the Railway tool: a crossing on the line, or a thing beside it on the side clicked */
export function placeRail(pos: readonly number[]): void {
  const s = useEditor.getState(), what = useTools.getState().railKind, p: Pt = [+pos[0].toFixed(2), +(-pos[2]).toFixed(2)], R = rail;
  if (!R) { s.setStatus('The railway is still loading: once more in a moment'); return; }
  const n = nearest(p, 60); if (!n) { s.setStatus('Click by a railway line: nothing is within 60 m'); return; }
  // (made in the document first, which brings it onto its line and gives it its name; its row is then the record's)
  const sort: Sort = what === 'crossing' ? 'crossings' : 'things', id = nextId('rail'); R.book.held = true;
  const own = sort === 'crossings' ? { road_m: 0, ...(n.old ? { surface: 'boards', guard: 'hand barriers' } : {}) }
    : { what, side: n.off < 0 ? 'left' : 'right', ...(what === 'station' ? { long_m: 120 } : what === 'platform' && n.old ? { old: true, top_m: 0.35, wide_m: 3, long_m: 40, off_m: 1.5 } : {}) };
  const w = R.book.place(sort, [{ id, line: n.id, at: p, ...own }]); if (!w.ok) { s.setStatus(w.refused.join(' · ')); return; }
  const r = R.book.get(id)!; dirty(r); s.addEntities([rowOf(sort, r)].map((e) => ({ ...e, id })), [id], sort === 'crossings' ? 'Add crossing' : `Add ${THINGS[what].label.toLowerCase()}`);
}

// a line drawn here is a path (src/editor/pathKind.ts)
export const railPath = definePath({
  kind: 'railline', noun: ['railway line', 'railway lines'],
  is: (e) => e.kind === 'railline' && !isCity(e),
  pts: rowPts,
  set(e, q) { useEditor.getState().updateEntity(e.id, { data: { ...e.data, local: rowLocal(e, q) } }); },
  closed: false, directed: true, turned: 'what stands beside it on its other side',
  make(q, _gaps, look) {
    const kind = useTools.getState().railTrack as RailLine['kind'], n = Object.values(useEditor.getState().entities).filter((e) => e.kind === 'railline').length;
    const r = look ? { ...(recOf(look) as unknown as RailLine), radius: {}, gaps: [] } : { name: `Line ${n + 1}`, kind, radius: {}, top_kmh: kind === 'new' ? 100 : 40, gaps: [], buffer_start: true, buffer_end: true };
    const id = nextId('rail'); return { ...rowOf('lines', { ...r, id, pts: q, hidden: false } as unknown as RailLine), id };
  },
  draw: { tool: 'rail.draw', on: () => !!rail },
  off: { parts: 'one line of rails: a stretch is taken up in Properties, by metres along it', round: 'a railway\'s bends have a radius each, in Properties' },
  duplicable: () => true,
});

// ------------------------------------------------------------------ picking and boxes
/** where a crossing or a thing stands: its middle, half its size along the line and across it, its height and its turn */
function standing(r: Crossing | Thing): { x: number; y: number; a: number; hu: number; hv: number; h: number } | null {
  const L = rail!.laid, n = L.near(r.line, r.at); if (!n) return null; const [x, y, a] = L.at(r.line, n[0]);
  if ('guard' in r) return { x, y, a, hu: r.wide_m / 2 + 1.5, hv: 9, h: 5 };
  const k = r.side === 'right' ? 1 : -1, to = (m: number): [number, number] => [x + k * m * Math.sin(a), y - k * m * Math.cos(a)];
  if (r.what === 'station') { const [px, py] = to(r.off_m + 20.5); return { x: px, y: py, a, hu: 25, hv: 20.5, h: 8 }; }
  if (r.what === 'platform') { const [px, py] = to(r.off_m + r.wide_m / 2); return { x: px, y: py, a, hu: r.long_m / 2, hv: r.wide_m / 2, h: r.roof_m > 0 ? 4 : 1.2 }; }
  const [px, py] = to(r.off_m); return { x: px, y: py, a, hu: 1.2, hv: 1.2, h: 4.5 };
}
function railHit(probe: MenuProbe): MenuHitCandidate | null {
  const R = rail, p = R && pickPoint(probe.pointer.x, probe.pointer.y); if (!R || !p) return null;
  const x = p.x, y = -p.z, up = p.y - host().terrain.heightAt(x, y); let best: { r: Row; d: number } | null = null;
  for (const r of [...R.book.crossings, ...R.book.things]) {
    if (r.hidden || Math.abs(r.at[0] - x) > 220 || Math.abs(r.at[1] - y) > 220) continue; const s = standing(r); if (!s) continue;
    const dx = x - s.x, dy = y - s.y, u = Math.abs(dx * Math.cos(s.a) + dy * Math.sin(s.a)), v = Math.abs(dx * Math.sin(s.a) - dy * Math.cos(s.a)); if (u > s.hu || v > s.hv || up > s.h + 1.5) continue;
    const d = s.hu * s.hv; if (!best || d < best.d) best = { r, d };
  }
  // (the rails and their ballast: not a train on them)
  if (!best && up < 1.3) { const n = nearest([x, y], 2.6); if (n) best = { r: R.book.get(n.id)!, d: 0 }; }
  const id = best && rowId(best.r.id); if (!best || !id || !useEditor.getState().entities[id]) return null;
  return { entityId: id, kind: ONE[R.book.sortOf(best.r.id)!], subject: null, specificity: MENU_HIT.BODY + 1, distance: probe.ray.origin.distanceTo(p) };
}
const V = new THREE.Vector3();

export function railModule(): AccraModule {
  const h = railPath.hooks, rows = (R: CityRail): EntityBase[] => SORTS.flatMap((s) => (R.book.list(s) as Row[]).map((r) => rowOf(s, r)));
  return {
    id: 'rail',
    title: 'Railway',
    kind: 'railline',
    kinds: ['railline', 'railcrossing', 'railthing'],
    seed() {
      const groups = [entity({ id: GROUP, name: 'Railway', kind: 'group', data: { undeletable: true } }),
        ...([['lines', 'Lines'], ['crossings', 'Crossings'], ['things', 'Beside the line']] as [Sort, string][]).map(([s, name]) => entity({ id: UNDER[s], name, kind: 'group', parentId: GROUP, data: { undeletable: true } }))];
      const take = (R: CityRail): void => { rail = R; R.edited = (made) => { regenRail(made, areas.splice(0)); }; };
      const now = host().railNow(); if (now) { take(now); return [...groups, ...rows(now)]; }
      // (the railway comes in after the city: its rows with it)
      void host().rail().then((R) => { if (!R) return; take(R); useEditor.setState((s) => ({ entities: { ...s.entities, ...Object.fromEntries(rows(R).filter((e) => !s.entities[e.id]).map((e) => [e.id, e])) } })); });
      return groups;
    },
    apply(e) { if (isRail(e)) write(e); },
    removed(e) {
      if (!isRail(e) || teardown.on || !rail) return; const r = rail.book.get(railId(e)); if (!r) return; rail.book.held = true;
      dirty(r); if ('pts' in r) for (const c of [...rail.book.crossings, ...rail.book.things]) if (c.line === r.id) dirty(c);
      answer(rail.book.remove([r.id]));
      // (the city's own line is not taken out: its row comes back)
      if (r.city !== undefined && 'pts' in r) useEditor.setState((s) => ({ entities: { ...s.entities, [e.id]: e } }));
    },
    ...h,
    gizmo: (e) => (e.kind === 'railline' ? (isCity(e) ? null : h.gizmo(e)) : isRail(e) && !lockedNow(e) && !(isCity(e) && e.kind === 'railcrossing') ? { translate: true, rotate: false, planar: true } : null),
    duplicable: (e) => isRail(e) && !isCity(e),
    bounds(e, out) {
      const R = rail; if (!R || !isRail(e)) return false; const r = R.book.get(railId(e)); if (!r) return false; const T = host().terrain;
      if ('pts' in r) {
        // (the city's own, kilometres long: the piece of it nearest to where you are)
        const c = host().camera.position, q: Pt[] = r.city ? [(() => { const n = R.laid.near(r.id, [c.x, -c.z])!, a = R.laid.at(r.id, n[0]); return [a[0], a[1]] as Pt; })()] : r.pts; out.makeEmpty();
        for (const [x, y] of q) { const z = T.heightAt(x, y); out.expandByPoint(V.set(x, z, -y)).expandByPoint(V.set(x, z + 1, -y)); } out.expandByScalar(r.city ? 12 : 2); return true;
      }
      const s = standing(r); if (!s) return false; const z = T.heightAt(s.x, s.y), ex = Math.abs(Math.cos(s.a)) * s.hu + Math.abs(Math.sin(s.a)) * s.hv, ey = Math.abs(Math.sin(s.a)) * s.hu + Math.abs(Math.cos(s.a)) * s.hv;
      out.min.set(s.x - ex, z - 0.2, -s.y - ey); out.max.set(s.x + ex, z + s.h, -s.y + ey); return true;
    },
    save() { if (!rail) return; const s = rail.save(), d = host().worldEdits.data; if (s) d.rail = s; else delete d.rail; },
    contextMenu: { hitTest: railHit, provider: () => null },
  };
}
