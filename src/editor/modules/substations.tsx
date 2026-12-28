// Substations in the world editor: each one is a row under "Substations" (world.json `substations`), drawn, picked and stopped by the
// high-voltage grid (src/render/grid/city.ts; wasm/accra-grid lays it out), with its walls, fences, gates and gravel as the game's own,
// filed under it (src/editor/yardFrame.ts): they move, turn, hide, copy and go with it, and each has its own Properties.
// A click picks the substation; a click on a part of the picked one picks that part (a breaker, a transformer, the building), which is
// then dragged along the ground, or moved, turned and taken out in Properties (src/editor/panels/substation.tsx).
import * as THREE from 'three';
import { create } from 'zustand';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, lockedNow, shown, teardown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { useTools } from '../tools';
import { ownerOfRow, yardIdOf, type Owner } from '../yardFrame';
import { pickPoint } from '../pick';
import { drawnEntity as wallRow } from './walls';
import { placedEntity as gateRow } from './gates';
import { drawnEntity as surfaceRow } from './surfaces';
import { L } from '../../gen/roadKinds';
import type { CityGrid, SubstationPlace } from '../../render/grid/city';
import { YARD_DEFAULT, boundary, type PartOwn, type Pt, type Yard } from '../../render/grid/doc';

const GROUP = 'g:substations';
export const isYard = (e: EntityBase): boolean => e.kind === 'substation';
/** what the tool places, by kind */
const NEW: Record<string, Partial<Yard>> = {
  open: { kv: 161, wall: 'mesh' },
  street: { kv: 33, transformer: 'small', cables: true, wall: 'block' },
  sides: { kv: 33, transformer: 'small', cables: true, layout: 'sides', lines: 8, wall: 'block' },
};

/** the part picked of the substation picked (-1: all of it) */
export const useYards = create<{ part: number; version: number }>(() => ({ part: -1, version: 0 }));

// ------------------------------------------------------------------ rows and records
/** its record as world.json keeps it: only what is not as every one has it */
export function recOf(e: EntityBase, at = worldOf(e)): SubstationPlace {
  const deg = (at.rotationY * 180) / Math.PI, r: Record<string, unknown> = { id: yardIdOf(e), at: [+at.x.toFixed(2), +(-at.z).toFixed(2)] };
  if (e.name !== 'Substation') r.name = e.name;
  const turn = +((((deg + 180) % 360) + 360) % 360 - 180).toFixed(2);
  if (turn) r.turn_deg = turn;
  for (const [k, v] of Object.entries(e.data)) if (k in YARD_DEFAULT && JSON.stringify(v) !== JSON.stringify((YARD_DEFAULT as Record<string, unknown>)[k])) r[k] = v;
  if (!shown(e)) r.hidden = true;
  return r as unknown as SubstationPlace;
}
function rowOf(r: SubstationPlace): EntityBase {
  const { id, name, at, turn_deg, hidden, ...data } = structuredClone(r);
  return entity({ id: `sub:${id}`, name: name || 'Substation', kind: 'substation', parentId: GROUP, position: [at[0], host().terrain.heightAt(...at), -at[1]], rotation: [0, ((turn_deg ?? 0) * Math.PI) / 180, 0], visible: !hidden, data });
}

const yards = new Map<string, SubstationPlace>();
let grid: CityGrid | null = null, asked = false;
/** the grid that draws them (made the first time; null: this quality has none) */
function ready(): Promise<CityGrid | null> {
  asked = true;
  return host().powerLines().then((p) => p.steelGrid()).then((g) => { grid = g; useYards.setState((s) => ({ version: s.version + 1 })); return g; });
}
export const gridNow = (): CityGrid | null => { if (!grid && !asked) void ready(); return grid; };
let waiting = false;
function flush(): void {
  const d = host().worldEdits.data, list = [...yards.values()];
  if (list.length) d.substations = list; else delete d.substations;
  if (waiting) return;
  waiting = true;
  queueMicrotask(() => { waiting = false; void host().powerLines().then((p) => { p.setYards([...yards.values()]); gridNow(); useYards.setState((s) => ({ version: s.version + 1 })); }); });
}

// ------------------------------------------------------------------ what is about it
/** the walls, gates and ground a new one (or one whose own were deleted) gets */
function about(r: SubstationPlace, wall: Yard['wall'], ground: boolean, m: Owner, g: CityGrid): EntityBase[] {
  const { rect, floor: [u0, v0, u1, v1] } = g.reach(r), a = ((r.turn_deg ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const at = (u: number, v: number): Pt => [+(r.at[0] + c * u - s * v).toFixed(2), +(r.at[1] + s * u + c * v).toFixed(2)];
  const b = boundary({ ...structuredClone(YARD_DEFAULT), ...r, wall, bounds: null } as Yard, rect);
  return [
    ...b.walls.map((w) => wallRow({ ...w, id: nextId('wall'), yard: r.id, name: wall === 'mesh' ? 'Substation fence' : 'Substation wall' }, m)),
    ...b.gates.map((w) => gateRow({ ...w, id: nextId('gate'), yard: r.id, name: 'Substation gate' }, m)),
    ...(ground ? [surfaceRow({ id: nextId('surface'), rings: [[at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]], mat: L.gravel, yard: r.id, name: 'Gravel' }, m)] : []),
  ];
}
export const aboutOf = (id: string): EntityBase[] => Object.values(useEditor.getState().entities).filter((e) => e.parentId === id && (e.kind === 'wall' || e.kind === 'gate' || e.kind === 'surface'));
/** new walls, a gate and gravel round it as it now is, in place of those it has */
export function wallAgain(e: EntityBase, wall: Yard['wall'], ground = true): void {
  const g = gridNow();
  if (!g) { useEditor.getState().setStatus('The grid is still loading: once more in a moment'); return; }
  const s = useEditor.getState(), made = about(recOf(e), wall, ground, ownerOfRow(e), g), old = aboutOf(e.id);
  s.pushHistory('Substation walls');
  useEditor.setState((st) => {
    const entities = { ...st.entities };
    for (const o of old) delete entities[o.id];
    for (const n of made) entities[n.id] = n;
    return { entities };
  });
}

/** a new one where the ground was clicked */
export function placeSubstation(pos: readonly number[]): void {
  const s = useEditor.getState(), kind = useTools.getState().yardKind, { wall = 'mesh', ...data } = structuredClone(NEW[kind] ?? NEW.open);
  const g = gridNow();
  // (the first one made: put down as soon as the grid is there)
  if (!g) { s.setStatus('The high-voltage grid is loading: it goes down in a moment'); void ready().then((made) => (made ? placeSubstation(pos) : s.setStatus('The high-voltage grid is off at this quality'))); return; }
  const e = rowOf({ id: nextId('substation'), at: [+pos[0].toFixed(2), +(-pos[2]).toFixed(2)], ...data } as SubstationPlace), at = e.position;
  const m: Owner = { row: e.id, x: at[0], y: at[1], z: at[2], turn: 0, hidden: false };
  s.addEntities([e, ...about(recOf(e, { x: at[0], y: at[1], z: at[2], rotationY: 0 }), wall, true, m, g)], [e.id], 'Add substation');
}

// ------------------------------------------------------------------ changes from Properties
let lastKey = '', lastAt = 0;
/** fields of its record; the same ones again within a second (a slider's drag) are one undo step */
export function editYard(id: string, patch: Partial<Yard>, label: string): void {
  const s = useEditor.getState(), e = s.entities[id], key = `${id}|${Object.keys(patch)}|${useYards.getState().part}`, t = performance.now();
  if (!e) return;
  if (key !== lastKey || t - lastAt > 1000) s.pushHistory(label);
  lastKey = key; lastAt = t;
  s.updateEntity(id, { data: { ...e.data, ...patch } });
}
/** what a part has of its own (a thing put in by hand has its place in `added`); null: nothing of it any more */
export function ownPart(e: EntityBase, part: number): PartOwn {
  const y = e.data as Partial<Yard>;
  if (part % 32 !== 21) return y.own?.[part] ?? {};
  return y.added?.[(part >> 5) - Object.keys(y.own ?? {}).length] ?? {};
}
export function setPart(id: string, part: number, o: { [K in keyof PartOwn]: PartOwn[K] | null }, label = 'Substation part'): void {
  const e = useEditor.getState().entities[id];
  if (!e || part < 0) return;
  const y = e.data as Partial<Yard>, own = { ...(y.own ?? {}) } as Record<number, PartOwn>, had = Object.keys(own).length;
  if (part % 32 === 21) {
    const k = (part >> 5) - had, added = structuredClone(y.added ?? []);
    if (!added[k]) return;
    if (o.hidden) { added.splice(k, 1); useYards.setState({ part: -1 }); } else Object.assign(added[k], o);
    editYard(id, { added }, label);
    return;
  }
  const c = { ...own[part], ...o } as Record<string, unknown>;
  for (const k of Object.keys(c)) if (c[k] === null || c[k] === 0) delete c[k];
  if (Object.keys(c).length) own[part] = c as PartOwn; else delete own[part];
  editYard(id, { own }, label);
  if (o.hidden) useYards.setState({ part: -1 });
}
export function addThing(id: string, gear: number): void {
  const e = useEditor.getState().entities[id];
  if (!e) return;
  const y = e.data as Partial<Yard>, added = [...(y.added ?? []), { gear, right: -5, forward: 14, turn_deg: 0 }];
  editYard(id, { added }, 'Add to substation');
  useYards.setState({ part: (Object.keys(y.own ?? {}).length + added.length - 1) * 32 + 21 });
}

// ------------------------------------------------------------------ picking
let hit: { id: string; part: number; t: number } | null = null, wired = false;
const rowFor = (id: string): string | null => { const all = useEditor.getState().entities; return all[`sub:${id}`] ? `sub:${id}` : all[id] ? id : null; };
function yardHit(probe: MenuProbe): MenuHitCandidate | null {
  const h = yards.size ? grid?.yardAt(probe.ray) : null, id = h && rowFor(h.id);
  if (!h || !id) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  // (something stands before it)
  if (p && probe.ray.origin.distanceTo(p) < h.distance - 1) return null;
  hit = { id, part: h.part, t: performance.now() };
  return { entityId: id, kind: 'substation', subject: null, specificity: MENU_HIT.BODY + 2, distance: h.distance };
}
const PLANE = new THREE.Plane(), AT = new THREE.Vector3();

export function substationsModule(): AccraModule {
  return {
    id: 'substations',
    title: 'Substations',
    kind: 'substation',
    seed() {
      yards.clear();
      if (!wired) {
        wired = true;
        // (the picked one clicked again: the part under the pointer)
        useEditor.subscribe((s, p) => {
          if (s.selectedIds !== p.selectedIds) {
            const one = s.selectedIds.length === 1 ? s.selectedIds[0] : '', again = one && p.selectedIds.length === 1 && p.selectedIds[0] === one && hit?.id === one && performance.now() - hit.t < 5000;
            // (used up by this click: the row chosen in Entities later is the whole of it)
            const part = again ? hit!.part : -1;
            hit = null;
            if (part !== useYards.getState().part) useYards.setState({ part });
          }
          if (s.activeTool === 'place.substation' && p.activeTool !== s.activeTool) gridNow();
        });
      }
      const saved = host().worldEdits.data.substations ?? [];
      for (const r of saved) yards.set(r.id, r);
      if (saved.length) gridNow();
      return [entity({ id: GROUP, name: 'Substations', kind: 'group', data: { undeletable: true } }), ...saved.map(rowOf)];
    },
    apply(e) {
      if (!isYard(e)) return;
      const r = recOf(e), was = yards.get(r.id);
      if (was && JSON.stringify(was) === JSON.stringify(r)) return;
      yards.set(r.id, r);
      flush();
    },
    removed(e) {
      if (!isYard(e) || teardown.on) return;
      yards.delete(yardIdOf(e));
      flush();
    },
    gizmo: (e) => (isYard(e) && !lockedNow(e) && useYards.getState().part < 0 ? { translate: true, rotate: true, planar: true, turn: true } : null),
    preview(e, o) {
      if (!isYard(e) || !grid) return;
      grid.setYards([...yards.values()].map((r) => (r.id === yardIdOf(e) ? recOf(e, { x: o.position.x, y: o.position.y, z: o.position.z, rotationY: o.rotation.y }) : r)));
    },
    // (a part of the picked one dragged goes along the ground)
    pressAt(probe) {
      const s = useEditor.getState(), { part } = useYards.getState(), id = s.selectedIds.length === 1 ? s.selectedIds[0] : '', e = s.entities[id];
      if (part < 0 || !e || !isYard(e) || lockedNow(e)) return null;
      const h = grid?.yardAt(probe.ray);
      if (!h || rowFor(h.id) !== id || h.part !== part) return null;
      const w = worldOf(e), from = probe.ray.at(h.distance, new THREE.Vector3()), had = ownPart(e, part), r0 = had.right ?? 0, f0 = had.forward ?? 0, c = Math.cos(w.rotationY), n = Math.sin(w.rotationY);
      PLANE.set(new THREE.Vector3(0, 1, 0), -from.y);
      let moved = false;
      return {
        move(ray) {
          if (!ray.intersectPlane(PLANE, AT)) return;
          const dx = AT.x - from.x, dy = -(AT.z - from.z);
          if (!moved && Math.hypot(dx, dy) < 0.15) return;
          if (!moved) lastKey = '';
          moved = true; lastAt = performance.now();
          setPart(id, part, { right: +(r0 + dx * c + dy * n).toFixed(2), forward: +(f0 - dx * n + dy * c).toFixed(2) }, 'Move substation part');
        },
        end() { lastKey = ''; },
      };
    },
    bounds(e, out) {
      if (!isYard(e)) return false;
      const b = gridNow()?.boxOf(yardIdOf(e), useYards.getState().part), w = worldOf(e);
      if (b?.length) out.set(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
      else out.setFromCenterAndSize(new THREE.Vector3(w.x, w.y + 4, w.z), new THREE.Vector3(30, 8, 30));
      return true;
    },
    save() { const list = [...yards.values()], d = host().worldEdits.data; if (list.length) d.substations = list; else delete d.substations; },
    duplicable: isYard,
    contextMenu: { hitTest: yardHit, provider: () => null },
  };
}
