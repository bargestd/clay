// Lights in the world editor (docs/research/placeable-lights; playground/lights.html first, Kobina, 27 Dec 2026): each light placed on its own
// is a row under "Lights", and what a model carries is edited from the copy picked (its Properties: src/editor/panels/lights.tsx), for that copy
// or for every one. The rows are the book's (src/render/lights/gameLights.ts, world.json `lights`): a row changed is written to the
// book, and what is written to the book by a handle, a pane or an agent comes back to the rows (`back`), so the editor's undo holds all.
// The Light tool fixes a light to the wall or ceiling clicked, or stands it over the ground. In the view: a badge at each light within 150 m,
// and of the picked one its beam, reach, size, the plane its light stops at and its handles (src/editor/lights/view.ts); the Move gizmo
// moves it and turns it about the vertical. Nothing of it in play.
import * as THREE from 'three';
import { create } from 'zustand';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { decomposeFrames, parentWorldFrame } from '@sculptor/state/sceneGraph';
import { viewRect } from '../../ui/viewport';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { onFrame } from '../frame';
import { host } from '../host';
import { LightOver } from '../lights/over';
import { E, badgeAt, px, spotFor, T, type LightView } from '../lights/view';
import { pickPoint } from '../pick';
import { roadLampShare } from '../lampShare';
import { piecer, rowHit } from '../prefab/piecers';
import { isPiece } from '../../prefab/lay';
import type { WorldLights } from '../../data/worldEdits';
import { KINDS, LIGHT_DEFAULT, LightBook, type LightDoc, type LightModel, type Vec3, type Wrote } from '../../render/lights/doc';
import { LANDMARK } from '../../render/lights/gameLights';

// (the group's id is the module's: only so is a change of the group, and an undo of it, handed to `apply`: ../sync.ts)
const GROUP = 'lights', NEAR = 150;
export const isLight = (e: EntityBase): boolean => e.kind === 'light' && e.id !== GROUP;
const idOf = (e: EntityBase): string => (e.id.startsWith('lgt:') ? e.id.slice(4) : e.id);
const deg = (v: number): number => (((v * 180) / Math.PI) % 360 + 360) % 360;

/** what the panes keep: the kind the tool places, the light of the picked copy that is open, and whether a change to it is for every copy */
export const useLights = create<{ kind: string; open: string; every: boolean; version: number }>(() => ({ kind: 'warm_bulb', open: '', every: false, version: 0 }));

// ------------------------------------------------------------------ rows and lights
export function docOf(e: EntityBase): LightDoc {
  const w = worldOf(e);
  return { ...structuredClone(LIGHT_DEFAULT), ...(structuredClone(e.data) as Partial<LightDoc>), id: idOf(e), name: e.name, hidden: !shown(e),
    at_m: [+w.x.toFixed(3), +(-w.z).toFixed(3), +w.y.toFixed(3)], bearing_deg: +deg(-w.rotationY).toFixed(2) };
}
const same = (a: LightDoc, b: LightDoc): boolean => {
  const turn = Math.abs(((a.bearing_deg - b.bearing_deg + 540) % 360) - 180);
  return a.at_m.every((v, i) => Math.abs(v - b.at_m[i]) < 0.0025) && turn < 0.02
    && Object.keys({ ...a, ...b }).every((k) => k === 'at_m' || k === 'bearing_deg' || JSON.stringify(a[k as keyof LightDoc]) === JSON.stringify(b[k as keyof LightDoc]));
};
function rowOf(l: LightDoc, was?: EntityBase, all: Record<string, EntityBase> = {}): EntityBase {
  const { id, name, at_m: [x, y, z], bearing_deg, hidden, ...data } = structuredClone(l), parentId = was?.parentId ?? GROUP, r = -(bearing_deg * Math.PI) / 180;
  const f = was ? decomposeFrames(parentWorldFrame(was.parentId, all), { x, y: z, z: -y, rotationY: r }) : { x, y: z, z: -y, rotationY: r };
  const row = entity({ id: was?.id ?? `lgt:${id}`, name, kind: 'light', parentId, position: [f.x, f.y, f.z], rotation: [0, f.rotationY, 0], visible: !hidden, data });
  return was ? { ...was, ...row } : row;
}
const book = () => host().lights.book;
/** the row of a copy whose model carries lights, and the copy of a row */
const copyRow = (id: string): string => (id.startsWith(LANDMARK) ? `lm:${id.slice(LANDMARK.length)}` : `asset:${id}`);
export const copyOf = (e: EntityBase): string => (e.kind === 'landmark' ? LANDMARK + String(e.data.lid) : e.id.startsWith('asset:') ? e.id.slice(6) : e.id);
const rowFor = (copy: string, all: Record<string, EntityBase>): EntityBase | undefined => all[copyRow(copy)] ?? all[copy];

/** what was written to the book, on the rows (no undo step of its own: the writer opened one) */
function back(): void {
  const s = useEditor.getState(), b = book(), next = { ...s.entities };
  if (!next[GROUP]) return;
  let any = false;
  const have = new Map<string, EntityBase>();
  for (const e of Object.values(s.entities)) if (isLight(e)) have.set(idOf(e), e);
  for (const l of b.lights) {
    const e = have.get(l.id);
    have.delete(l.id);
    // (a piece of a prefab's copy has a row only while that is open)
    if (!e && isPiece(l.id)) continue;
    // (hidden by its group in Layers: its own eye stays as it is)
    if (e && same(docOf(e), l)) continue;
    const row = rowOf(l, e, s.entities);
    next[row.id] = e && l.hidden && !shown(e) ? { ...row, visible: e.visible } : row;
    any = true;
  }
  for (const e of have.values()) { delete next[e.id]; any = true; }
  for (const c of b.entities) {
    const e = rowFor(c.id, next), had = JSON.stringify(e?.data.lights ?? {}), now = JSON.stringify(c.changes);
    if (!e || had === now) continue;
    const { lights: _, ...data } = e.data;
    next[e.id] = { ...e, data: now === '{}' ? data : { ...data, lights: structuredClone(c.changes) } };
    any = true;
  }
  if (JSON.stringify(next[GROUP].data.models ?? {}) !== JSON.stringify(b.models)) { next[GROUP] = { ...next[GROUP], data: { ...next[GROUP].data, models: structuredClone(b.models) } }; any = true; }
  if (any) useEditor.setState((st) => ({ entities: next, ...(st.selectedIds.every((id) => next[id]) ? {} : { selectedIds: st.selectedIds.filter((id) => next[id]) }) }));
  tell();
}
const tell = (): void => { stale = true; useLights.setState((v) => ({ version: v.version + 1 })); };

/** the copies' lights, in the book in place of those that were there */
function relay(): void {
  const L = host().lights, mine = host().worldEdits.laying.of('lights') as unknown as LightDoc[];
  L.quiet(() => { L.book.lights = [...L.book.lights.filter((l) => !isPiece(l.id)), ...mine.map((l) => ({ ...structuredClone(LIGHT_DEFAULT), ...structuredClone(l) }))]; });
  tell();
}
piecer('lights', { is: isLight, rec: docOf, row: (r: LightDoc) => rowOf({ ...structuredClone(LIGHT_DEFAULT), ...r }), key: (id) => `lgt:${id}`, relay,
  drag: (l) => { const L = host().lights; L.quiet(() => { for (const r of l) L.book.put({ ...structuredClone(LIGHT_DEFAULT), ...r } as unknown as LightDoc); }); stale = true; } });

// ------------------------------------------------------------------ what is picked, and writing to it
/** the lights picked: the rows', or the one open of the copy picked */
export function pickedLights(): string[] {
  const s = useEditor.getState(), rows = s.selectedIds.map((id) => s.entities[id]).filter((e): e is EntityBase => !!e), on = rows.filter(isLight).map(idOf);
  if (on.length) return on;
  const { open } = useLights.getState(), c = rows.length === 1 && (rows[0].kind === 'asset' || rows[0].kind === 'landmark') ? copyOf(rows[0]) : '';
  return c && open.startsWith(`${c}/`) && book().get(open) ? [open] : [];
}
export function say(w: Wrote): Wrote { const t = [...w.refused, ...w.adjusted]; if (t.length) useEditor.getState().setStatus(t.join(' · ')); return w; }
let lastKey = '', lastAt = 0, holding = false;
/** a change to them: the same fields again within a second, or in one drag, are one undo step */
export function editLights(patch: Partial<LightDoc>, ids = pickedLights()): void {
  const key = `${ids}|${Object.keys(patch)}`, t = performance.now(), b = book();
  b.held = key === lastKey && (holding || t - lastAt < 1000);
  lastKey = key; lastAt = t;
  say(b.set(ids.map((id) => ({ id, ...patch })), { on: useLights.getState().every ? 'model' : 'copy' }));
  b.held = false;
}

// ------------------------------------------------------------------ over the view
let over: LightOver | null = null, near: LightDoc[] = [], stale = true, nearAt = new THREE.Vector3(Infinity, 0, 0), looked = 0;
const view: LightView = {
  get camera() { return host().camera; }, get width() { return viewRect.w; }, get height() { return viewRect.h; },
  edit: (p) => editLights(p),
  hit: () => (over ? pickPoint(viewRect.x + over.x, viewRect.y + over.y) : null),
  // (how far the ground is under it: near enough for where a handle is drawn)
  reachTo: (p, f) => (f.y < -0.05 ? Math.min(40, Math.max(0.5, (p.y - host().terrain.heightAt(p.x, -p.z)) / -f.y)) : 4),
  plane: (l) => book().plane(l),
};
const TOOLS = new Set(['select', 'move', 'rotate', 'scale']);
function frame(): void {
  const s = useEditor.getState();
  if (!s.editing) { over?.frame(false); return; }
  const b = book(), sel = s.selectedIds.length === 1 ? s.entities[s.selectedIds[0]] : undefined, copy = sel && (sel.kind === 'asset' || sel.kind === 'landmark') ? copyOf(sel) : '';
  if (!b.lights.length && !(copy && b.entities.some((e) => e.id === copy))) { over?.frame(false); near = []; stale = true; return; }
  const c = host().camera.position;
  if (stale || lastCopy !== copy || nearAt.distanceToSquared(c) > 100 || performance.now() - looked > 2000) {
    stale = false; lastCopy = copy; nearAt = c.clone(); looked = performance.now();
    const at = E(c);
    near = [...b.lights.filter((l) => Math.hypot(l.at_m[0] - at[0], l.at_m[1] - at[1], l.at_m[2] - at[2]) < NEAR), ...(copy ? (b.models[b.entities.find((e) => e.id === copy)?.model ?? '']?.lights ?? []).flatMap((m) => b.get(`${copy}/${m.id}`) ?? []) : [])];
  }
  // (in the view's own box, under the editor's bars; the box is made again each time the editor opens)
  const box = host().canvas.parentElement ?? document.body;
  if (over && over.el.parentElement !== box) box.appendChild(over.el);
  over ??= new LightOver(box, {
    view, rect: () => viewRect, lights: () => near, picked: pickedLights, off: (l) => l.hidden, move: false,
    live: () => { const t = useEditor.getState(); return TOOLS.has(t.activeTool) && !t.navMode; },
    pick: (id, add) => { if (id.includes('/')) { useLights.setState({ open: id }); stale = true; } else { const row = Object.values(useEditor.getState().entities).find((e) => isLight(e) && idOf(e) === id); const on = row?.id ?? (isPiece(id) ? rowHit(`lgt:${id}`, id) : ''); if (on) useEditor.getState().select([on], add); } },
    hold: (on) => { holding = on; lastKey = ''; },
  });
  // (under a window over the whole view there is nothing to mark)
  over.frame(!document.querySelector('.fr-docw:not(.mdl-world)'));
}
let lastCopy = '';

/** where a click puts a new light: fixed to the wall or the ceiling there, or standing over the ground */
export function newLight(kind: string, pos: readonly number[]): LightDoc {
  const p = new THREE.Vector3(pos[0], pos[1], pos[2]), way = host().camera.position.clone().sub(p).normalize(), s = host().around(p.clone().addScaledVector(way, 0.1), 0.2);
  const n = s && Math.abs(s.point.distanceTo(p)) < 0.4 ? s.normal : new THREE.Vector3(0, 1, 0), k = KINDS[kind];
  return { ...structuredClone(LIGHT_DEFAULT), ...structuredClone(k.set), kind, name: k.label, id: book().fresh(), ...spotFor(kind, { point: p, normal: n }) } as LightDoc;
}

/** the light a click hit: its badge */
function lightHit(probe: MenuProbe): MenuHitCandidate | null {
  const all = Object.values(useEditor.getState().entities).filter((e) => isLight(e) && shown(e)), v = new THREE.Vector3();
  const on = all.flatMap((e) => { const w = worldOf(e), c = px(v.set(w.x, w.y, w.z), view); return c ? [{ id: e.id, x: c[0], y: c[1] }] : []; });
  const id = badgeAt(on, probe.pointer.x - viewRect.x, probe.pointer.y - viewRect.y);
  if (!id) return null;
  const w = worldOf(useEditor.getState().entities[id]);
  return { entityId: id, kind: 'light', subject: null, specificity: MENU_HIT.BODY + 3, distance: probe.ray.origin.distanceTo(v.set(w.x, w.y, w.z)) };
}

let wired = false;
export function lightsModule(): AccraModule {
  return {
    id: 'lights',
    title: 'Lights',
    kind: 'light',
    seed() {
      const L = host().lights;
      if (!wired) {
        wired = true;
        L.onWrite = back;
        L.onStep = () => useEditor.getState().pushHistory('Light');
        L.onRoad = roadLampShare;
        onFrame(frame);
        useEditor.subscribe((s, p) => { if (s.selectedIds !== p.selectedIds) { lastKey = ''; stale = true; } });
      }
      return [entity({ id: GROUP, name: 'Lights', kind: 'group', data: { undeletable: true, models: structuredClone(L.book.models) } }), ...L.book.lights.filter((l) => !isPiece(l.id)).map((l) => rowOf(l))];
    },
    rows() {
      const s = host().worldEdits.data.lights, b = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => {}, ground: () => 0 });
      if (s) b.load({ version: 1, lights: s.lights, models: s.models, entities: [], roads: {} });
      return [entity({ id: GROUP, name: 'Lights', kind: 'group', data: { undeletable: true, models: structuredClone(b.models) } }), ...b.lights.filter((l) => !isPiece(l.id)).map((l) => rowOf(l))];
    },
    laid(ids) {
      const L = host().lights, at = new Map(ids.map((id, i) => [id, i])), of = (l: LightDoc) => at.get(`lgt:${l.id}`) ?? Infinity;
      if (L.book.lights.some((l, i, a) => i > 0 && of(a[i - 1]) > of(l))) L.quiet(() => { L.book.lights.sort((a, b) => (of(a) === of(b) ? 0 : of(a) - of(b))); });
    },
    // (the book writes itself into the world as it changes: here it is said that it did)
    save() { host().worldEdits.set('lights', host().worldEdits.data.lights as WorldLights | undefined); },
    apply(e, prev) {
      const L = host().lights;
      if (e.id === GROUP) {
        const models = (e.data.models ?? {}) as Record<string, LightModel>;
        if (prev && prev.data.models === e.data.models) return;
        if (JSON.stringify(models) === JSON.stringify(L.book.models)) return;
        L.quiet(() => { L.book.models = structuredClone(models); });
        L.derive();
        tell();
        return;
      }
      if (!isLight(e)) return;
      const own = docOf(e), was = L.book.get(own.id);
      if (was && same(was, own)) return;
      // (moved by the gizmo or its numbers: its pole goes with it. An undo brings the length it had)
      const l = was && prev && prev.data.mount_m === e.data.mount_m ? L.book.carried(own, was) : own;
      L.quiet(() => L.book.put(l));
      if (l.mount_m !== own.mount_m) queueMicrotask(back);
      tell();
    },
    removed(e) {
      if (!isLight(e) || teardown.on) return;
      const L = host().lights, id = idOf(e);
      if (!L.book.lights.some((l) => l.id === id)) return;
      L.quiet(() => L.book.drop(id));
      tell();
    },
    gizmo: (e) => (isLight(e) ? { translate: true, rotate: true, turn: true } : null),
    // (dragged, it lights where it is held)
    preview(e, o) {
      if (!isLight(e)) return;
      const L = host().lights, at: Vec3 = E(o.position).map((v) => +v.toFixed(3)) as Vec3;
      L.quiet(() => L.book.put(L.book.carried({ ...docOf(e), at_m: at, bearing_deg: +deg(-o.rotation.y).toFixed(2) }, docOf(e))));
      stale = true;
    },
    ownOutline: isLight,
    bounds(e, out) {
      if (!isLight(e)) return false;
      const p = T(docOf(e).at_m);
      out.setFromCenterAndSize(p, new THREE.Vector3(2, 2, 2));
      return true;
    },
    createEntity: (pos) => rowOf(newLight(useLights.getState().kind, pos)),
    duplicable: isLight,
    contextMenu: { hitTest: lightHit, provider: () => null },
  };
}
