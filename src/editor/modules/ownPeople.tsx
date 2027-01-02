// People in a project (the People pack: src/player/packs/people.ts draws them, all of them Adam's). Somebody placed is a row under People, moved and
// turned with the gizmo; a path people walk is a path under Walking paths, drawn a click a node, and people walk it as soon as it is there. The paths are
// seen here, as lines, and not in the game. Characters made in Adam's window are this project's own (`settings.humans`), to place like the others.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { FatLine } from '../fatLine';
import { onFrame } from '../frame';
import { piecer } from '../prefab/piecers';
import { isPiece } from '../../prefab/lay';
import { host } from '../host';
import { centred, distToLine, rowLocal, rowPts } from '../lines';
import { definePath } from '../pathKind';
import { pickPoint } from '../pick';
import { charactersIn, PEOPLE, personKind, type PlacedPerson, type PoseId, type WalkPath } from '../../data/people';
import type { PeoplePack } from '../../player/packs/people';

const GROUP = 'g:own-people', PATHS = 'g:own-walks';
export const isPerson = (e: EntityBase): boolean => e.kind === 'person' && e.id !== GROUP;
export const isWalk = (e: EntityBase): boolean => e.kind === 'peoplepath' && e.id !== PATHS;

/** what draws and walks them */
let pack: PeoplePack | null = null;
/** Adam's window and its row, fetched before a project that has the pack on is opened, and for no other */
let adam: typeof import('../human/clay') | null = null;
export const adamFirst = async (): Promise<void> => { adam = await import('../human/clay'); };
export const openAdam = (): void => adam?.openAdam();
export const peopleBy = (p: PeoplePack): void => { pack = p; };
/** why nobody is drawn, where that is so */
export const peopleNote = (): string => pack?.note ?? '';
/** a turn's changes written once, together */
const once = (f: () => void): (() => void) => { let due = false; return () => { if (due) return; due = true; queueMicrotask(() => { due = false; f(); }); }; };
const deg = (r: number): number => +((((-r * 180) / Math.PI) % 360 + 360) % 360).toFixed(1);

// ---- who can be placed: the four kinds, and the project's own characters
export interface Who { kind: string; character?: string; name: string }
export function whoever(): Who[] {
  const own = Object.entries(charactersIn(host().worldEdits.data)).map(([id, t]): Who => { let name = 'Character'; try { name = (JSON.parse(t) as { name?: string }).name || name; } catch { /* (its name only) */ } return { kind: PEOPLE[0].id, character: id, name }; });
  return [...PEOPLE.map((p) => ({ kind: p.id, name: p.name })), ...own];
}
export const whoKey = (w: { kind: unknown; character?: unknown }): string => (w.character ? `own:${String(w.character)}` : String(w.kind));
let armed = PEOPLE[0].id;
export const armPerson = (key: string): void => { armed = key; };
export const armedPerson = (): string => armed;

const seedOf = (): number => 1 + Math.floor(Math.random() * 9999);
const personEntity = (c: PlacedPerson): EntityBase => entity({
  id: `person:${c.id}`, name: c.name ?? personKind(c.kind).name, kind: 'person', parentId: GROUP, position: [c.x, host().terrain.heightAt(c.x, c.y) + (c.up ?? 0), -c.y], rotation: [0, -((c.rot ?? 0) * Math.PI) / 180, 0],
  visible: !c.hidden, data: { who: c.kind, character: c.character ?? '', seed: c.seed, pose: c.pose ?? 'stand', up: c.up ?? 0 },
});
export function personOf(e: EntityBase): PlacedPerson {
  const w = worldOf(e), k = String(e.data.who), x = +w.x.toFixed(2), y = +(-w.z).toFixed(2), up = +Number(e.data.up ?? 0).toFixed(2);
  return { id: e.id.slice(7), ...(e.name !== personKind(k).name && { name: e.name }), kind: k, seed: Number(e.data.seed), ...(e.data.character ? { character: String(e.data.character) } : {}), x, y, ...(up && { up }), rot: deg(w.rotationY),
    ...(e.data.pose !== 'stand' && { pose: e.data.pose as PoseId }), ...(!shown(e) && { hidden: true }) };
}
const list = (): PlacedPerson[] => host().worldEdits.laying.full('people', Object.values(useEditor.getState().entities).filter(isPerson).map(personOf));
piecer('people', { is: isPerson, rec: personOf, row: (r: PlacedPerson) => personEntity(r), key: (id) => `person:${id}`, relay: () => { pack?.changed(); } });
const write = once(() => { const l = list(); if (JSON.stringify(l) === JSON.stringify(host().worldEdits.data.people ?? [])) return; host().worldEdits.set('people', l.length ? l : undefined); pack?.changed(); });

const M = new THREE.Matrix4(), inv = new THREE.Matrix4(), local = new THREE.Ray(), b = new THREE.Box3(), hit = new THREE.Vector3(), V = new THREE.Vector3();
const boxOf = (e: EntityBase): THREE.Box3 => { b.min.set(-0.32, 0, -0.32); b.max.set(0.32, e.data.pose === 'sit' ? 1.35 : 1.85, 0.32); return b; };
const placeOf = (e: EntityBase): THREE.Matrix4 => { const w = worldOf(e); return M.makeRotationY(w.rotationY).setPosition(w.x, w.y, w.z); };
function personHit(probe: MenuProbe): MenuHitCandidate | null {
  let best: MenuHitCandidate | null = null;
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isPerson(e) || !shown(e)) continue;
    const m = placeOf(e);
    local.copy(probe.ray).applyMatrix4(inv.copy(m).invert());
    if (!local.intersectBox(boxOf(e), hit)) continue;
    const distance = probe.ray.origin.distanceTo(hit.applyMatrix4(m));
    if (!best || distance < (best.distance ?? Infinity)) best = { entityId: e.id, kind: 'person', subject: null, specificity: MENU_HIT.BODY + 1, distance };
  }
  return best;
}
export function peopleModule(): AccraModule {
  const seed = (): EntityBase[] => [entity({ id: GROUP, name: 'People', kind: 'person', data: { undeletable: true } }), ...((host().worldEdits.data.people ?? []) as PlacedPerson[]).filter((c) => !isPiece(c.id)).map(personEntity)];
  return {
    id: 'ownpeople', title: 'People', kind: 'person', seed, rows: seed,
    apply() { write(); },
    removed(e) { if (isPerson(e) && !teardown.on) write(); },
    laid() { pack?.changed(); },
    gizmo: (e) => (isPerson(e) ? { translate: true, rotate: true, planar: true } : null),
    // (held, they are where they are held; written when let go)
    preview(e, o) { if (isPerson(e)) pack?.changed(list().filter((c) => !c.hidden).map((c) => (`person:${c.id}` === e.id ? { ...c, x: o.position.x, y: -o.position.z, rot: deg(new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ').y) } : c))); },
    bounds(e, out) { if (!isPerson(e)) return false; out.copy(boxOf(e)).applyMatrix4(placeOf(e)); return true; },
    createEntity(pos) {
      const w = whoever().find((x) => whoKey(x) === armed) ?? { kind: PEOPLE[0].id, name: PEOPLE[0].name }, c = host().camera.position, x = +pos[0].toFixed(2), y = +(-pos[2]).toFixed(2);
      // (facing whoever places them)
      return personEntity({ id: nextId('p'), ...(w.character !== undefined && { character: w.character, name: w.name }), kind: w.kind, seed: seedOf(), x, y, rot: Math.round((Math.atan2(c.x - x, -c.z - y) * 180) / Math.PI + 360) % 360 });
    },
    duplicable: isPerson,
    canReparent: (_, parent) => parent?.id === GROUP,
    contextMenu: { hitTest: personHit, provider: () => null },
  };
}

// ---- the paths
const walkEntity = (r: WalkPath): EntityBase => {
  const { cx, cy, local: l } = centred(r.pts);
  return entity({ id: `walk:${r.id}`, name: r.name ?? 'Walking path', kind: 'peoplepath', parentId: PATHS, position: [cx, host().terrain.heightAt(cx, cy), -cy], visible: !r.hidden, data: { closed: !!r.closed, width: r.width, people: r.people, seed: r.seed, local: l } });
};
const walkOf = (e: EntityBase): WalkPath => ({
  id: e.id.slice(5), ...(e.name !== 'Walking path' && { name: e.name }), ...(!shown(e) && { hidden: true }), ...(e.data.closed ? { closed: true } : {}), width: Number(e.data.width), people: Number(e.data.people), seed: Number(e.data.seed),
  pts: rowPts(e).map(([x, y]): Pt => [+x.toFixed(2), +y.toFixed(2)]),
});
const writeWalks = once(() => {
  const w = host().worldEdits, l = Object.values(useEditor.getState().entities).filter(isWalk).map(walkOf);
  if (JSON.stringify(l) === JSON.stringify(w.data.walks ?? [])) return;
  w.set('walks', l.length ? l : undefined);
  pack?.changed();
});
export const walkPath = definePath({
  kind: 'peoplepath', noun: ['walking path', 'walking paths'], is: isWalk, closed: (e) => !!e.data.closed, pts: rowPts,
  set: (e, q) => { const cur = useEditor.getState().entities[e.id]; if (cur) useEditor.getState().updateEntity(e.id, { data: { ...cur.data, local: rowLocal(cur, q) } }); },
  make: (q, _g, look) => walkEntity({ ...(look ? walkOf(look) : { width: 2, people: 8 }), closed: false, seed: seedOf(), id: nextId('w'), name: undefined, pts: q }),
  draw: { tool: 'peoplepath.draw' },
  bodyReach: (e) => Number(e.data.width) / 2,
});

const MOST = 16384;
let line: FatLine | null = null, drawn = false, ticking = false;
/** the paths as they are walked, while editing: the two edges of each, and its middle */
function draw(): void {
  const p: number[] = [], h = host().terrain;
  const seg = (a: Pt, c: Pt): void => { p.push(a[0], h.heightAt(a[0], a[1]) + 0.06, -a[1], c[0], h.heightAt(c[0], c[1]) + 0.06, -c[1]); };
  for (const e of Object.values(useEditor.getState().entities)) {
    if (!isWalk(e) || !shown(e)) continue;
    const q = rowPts(e), w = Number(e.data.width) / 2, n = q.length;
    for (let i = 1; i < n + (e.data.closed ? 1 : 0); i++) {
      const a = q[i - 1], c = q[i % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L;
      for (const s of [-w, w]) seg([a[0] - uy * s, a[1] + ux * s], [c[0] - uy * s, c[1] + ux * s]);
      for (let d = 0; d < L; d += 2) seg([a[0] + ux * d, a[1] + uy * d], [a[0] + ux * Math.min(L, d + 0.7), a[1] + uy * Math.min(L, d + 0.7)]);
    }
  }
  if (!line) { line = new FatLine(MOST, 0x6fd3a8, 2, 'editor_own_walks', { depthTest: true, halo: false }); host().scene.add(line.group); }
  line.segments(p, Math.min(MOST, p.length / 6));
}
function tick(): void {
  const on = useEditor.getState().editing;
  if (on && !drawn) { drawn = true; draw(); }
  if (line && line.visible !== on) line.visible = on;
}
function walkHit(probe: MenuProbe): MenuHitCandidate | null {
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  if (!p) return null;
  let best: EntityBase | null = null, bd = Infinity;
  for (const e of Object.values(useEditor.getState().entities)) if (isWalk(e) && shown(e)) {
    const q = rowPts(e), d = distToLine(p.x, -p.z, e.data.closed ? [...q, q[0]] : q);
    if (d < Number(e.data.width) / 2 && d < bd) { bd = d; best = e; }
  }
  return best && { entityId: best.id, kind: 'peoplepath', subject: null, specificity: MENU_HIT.BODY, distance: probe.ray.origin.distanceTo(V.copy(p)) };
}
export function walksModule(): AccraModule {
  const seed = (): EntityBase[] => [entity({ id: PATHS, name: 'Walking paths', kind: 'peoplepath', data: { undeletable: true } }), ...((host().worldEdits.data.walks ?? []) as WalkPath[]).map(walkEntity)];
  return {
    id: 'ownwalks', title: 'Walking paths', kind: 'peoplepath', rows: seed,
    seed() { drawn = false; if (!ticking) { ticking = true; onFrame(tick); } return seed(); },
    apply() { drawn = false; writeWalks(); },
    removed(e) { if (isWalk(e) && !teardown.on) { drawn = false; writeWalks(); } },
    laid() { drawn = false; pack?.changed(); },
    ...walkPath.hooks,
    bounds(e, out) { if (!isWalk(e)) return false; out.makeEmpty(); for (const [x, y] of rowPts(e)) out.expandByPoint(V.set(x, host().terrain.heightAt(x, y), -y)); out.expandByScalar(Number(e.data.width) / 2); return true; },
    canReparent: (_, parent) => parent?.id === PATHS,
    contextMenu: { hitTest: walkHit, provider: () => null },
  };
}

/** the characters' row, as the city has it, and written as it changes: one that is placed is seen with what was done to them */
export function charactersModule(): AccraModule {
  const m = adam!.humansModule(), put = once(() => { m.save?.(); pack?.changed(); });
  return { ...m, seed: () => m.seed!().map((e) => ({ ...e, name: 'Your characters', parentId: null })), apply: () => put() };
}
