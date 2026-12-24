// The beach's sand as things of the editor (Kobina, 22 Dec 2026: "I want sand varieties", "this is a game engine where
// things are supposed to be creatable/editable/deletable"; docs/research/sea-shore/06-editable.md).
//
// A sand patch is an outline drawn on the beach (Sand Patch tool) laid with a sand kind over the beach's own sand, with
// settings of its own: how much it covers, how damp, trodden, rippled and sparkling it is, how sharp its edge is at each
// node. A sand kind is a row of the kinds' table: its scan, colour, relief, ripples, sparkle and softness; the nine the
// beach is laid with by itself can be changed and put back, any can be copied, and the copies renamed and deleted (their
// patches go to the kind they were copied from). Saved in world.json `sandPatches` (the top one first, as Entities lists
// them) and `sandKinds` (the made ones, and the nine where they were changed). Drawn by the ground's own shader
// (src/render/shore/sandGlsl.ts) from a map drawn in Rust in the shore's worker (sandMap.ts): no mesh, no draw call.
// With Quality.sandKinds at 0 there are no rows here, and what the world file has is left as it is.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { inside } from '../../gen/place/geom';
import { carryEdges } from '../../grass/settings';
import { SAND_KINDS, SAND_KIND_MOST, SAND_PATCH_MOST, builtIn, copyKind, freshPatch, kindsOf, kindsToSave, patchOf, patchesLaid, type SandKindRec, type SandPatchRec } from '../../shore/settings';
import { beachOf } from '../../shore/lines';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import type { Pt } from '../draw';
import { SAND_GROUP, beachPart, layBeach, ownBeach } from '../beachRows';
import { host } from '../host';
import { centred, localOf, ringOf, ringWith } from '../localRing';
import { beachInspection } from '../shoreInspect';
import { definePath } from '../pathKind';

export const SAND_KINDS_GROUP = 'g:sandkinds';
export const isSandPatch = (e: EntityBase): boolean => e.kind === 'sandpatch';
export const isSandKind = (e: EntityBase): boolean => e.kind === 'sandkind';
const ents = () => useEditor.getState().entities;

// ------------------------------------------------------------------ rows and records
/** a patch's settings but its outline, edge and name, which its row keeps in their own places */
type PatchLook = Omit<SandPatchRec, 'id' | 'name' | 'ring' | 'edge' | 'hidden'>;
const lookOf = (p: SandPatchRec): PatchLook => ({ kind: p.kind, cover: p.cover, damp: p.damp, trodden: p.trodden, ripples: p.ripples, sparkle: p.sparkle, sink: p.sink, prints: p.prints });
/** how sharp the edge is at each node (0 natural .. 1 sharp); none: natural all round */
export const edgesOf = (e: EntityBase): number[] | undefined => e.data.edge as number[] | undefined;

function patchRow(p: SandPatchRec): EntityBase {
  const { cx, cy, local } = centred(p.ring);
  return entity({ id: p.id, name: p.name, kind: 'sandpatch', parentId: SAND_GROUP, visible: !p.hidden, position: [cx, host().terrain.heightAt(cx, cy), -cy], data: { local, edge: p.edge, look: lookOf(p) } });
}
/** a patch's record, its kind as it is now (one deleted: the one it was copied from) */
export function patchRec(e: EntityBase, ring: Pt[] = ringOf(e)): SandPatchRec {
  const look = e.data.look as PatchLook;
  return patchOf({ ...look, id: e.id, name: e.name, ring, edge: edgesOf(e), kind: kindNow(look.kind), hidden: !shown(e) });
}

const kindRow = (k: SandKindRec): EntityBase => {
  const { id, name, hidden, ...set } = k;
  return entity({ id: `sandkind:${id}`, name, kind: 'sandkind', parentId: SAND_KINDS_GROUP, visible: !hidden, data: { kid: id, set, ...(builtIn(id) ? { undeletable: true } : {}) } });
};
/** a kind's record from its row */
export const kindRec = (e: EntityBase): SandKindRec => ({ ...(e.data.set as Omit<SandKindRec, 'id' | 'name'>), id: e.data.kid as string, name: e.name, ...(shown(e) ? {} : { hidden: true }) });
/** which kind each made one was copied from: a deleted kind's patches find theirs by it, and by nothing written to
 *  them, so an undo brings the kind and its patches back as they were */
const cameFrom = new Map<string, string>();
/** the kinds now, the nine first, in the order the shader has them */
export function kindsNow(): SandKindRec[] {
  const rows = seededRows(isSandKind).map(kindRec), nine = new Map(rows.map((k) => [k.id, k]));
  return [...SAND_KINDS.map((k) => nine.get(k.id) ?? k), ...rows.filter((k) => !builtIn(k.id))].slice(0, SAND_KIND_MOST);
}
function kindNow(id: string): string {
  const have = new Set(Object.values(ents()).filter(isSandKind).map((e) => e.data.kid as string));
  let k = id;
  for (let n = 0; n < SAND_KIND_MOST && !have.has(k) && !builtIn(k); n++) k = cameFrom.get(k) ?? 'loose';
  return k;
}
/** the row of a kind */
export const kindRowOf = (id: string): EntityBase | undefined => Object.values(ents()).find((e) => isSandKind(e) && e.data.kid === id);

// ------------------------------------------------------------------ into the ground
let moving: { id: string; ring: Pt[] } | null = null;
beachPart(() => { const kinds = kindsNow(); return { kinds, patches: patchesLaid(seededRows(isSandPatch).map((e) => patchRec(e, moving?.id === e.id ? moving.ring : undefined)), kinds) }; });
/** the kinds and the patches as the rows have them, into the ground */
const flush = layBeach;

// ------------------------------------------------------------------ made, copied, deleted
const freeName = (base: string, test: (e: EntityBase) => boolean): string => {
  const names = new Set(Object.values(ents()).filter(test).map((e) => e.name));
  let n = 1;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
};
function addPatch(ring: Pt[]): void {
  const s = useEditor.getState();
  if (Object.values(s.entities).filter(isSandPatch).length >= SAND_PATCH_MOST) { s.setStatus(`The beach takes ${SAND_PATCH_MOST} sand patches at most: merge some, or delete one.`); return; }
  const e = patchRow({ ...freshPatch(nextId('sand'), ring), name: freeName('Sand', isSandPatch) });
  s.addEntities([e], [e.id], 'Draw sand patch');
}
/** a copy of a kind, a row of its own, picked (one undo step); with a patch, the patch takes it */
export function copyKindRow(id: string, forPatch?: string): void {
  const s = useEditor.getState(), k = copyKind(kindsNow(), id, nextId('sandkind'));
  if (!k) { s.setStatus(`There are ${SAND_KIND_MOST} sand kinds, the most there can be: delete one first.`); return; }
  s.addEntities([kindRow({ ...k, hidden: undefined })], forPatch ? s.selectedIds : [`sandkind:${k.id}`], 'Copy sand kind');
  const e = forPatch ? ents()[forPatch] : undefined;
  if (e) s.updateEntity(e.id, { data: { ...e.data, look: { ...(e.data.look as PatchLook), kind: k.id } } });
}
/** a kind Duplicate copied: its own id, the kind it came from */
function ownCopy(e: EntityBase): void {
  queueMicrotask(() => {
    const cur = ents()[e.id];
    if (!cur || Object.values(ents()).filter((o) => isSandKind(o) && o.data.kid === cur.data.kid).length < 2) return;
    useEditor.setState((st) => ({ entities: { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, kid: e.id, set: { ...(cur.data.set as object), from: cur.data.kid as string } } } } }));
  });
}
/** how sharp the edge is at these nodes and the rest of a patch's settings changed by `f` on its record */
export function changePatch(id: string, f: (p: SandPatchRec) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isSandPatch(e)) return;
  const p = structuredClone(patchRec(e));
  f(p);
  s.updateEntity(id, { data: { ...e.data, edge: p.edge, look: lookOf(patchOf(p)) } });
}
export function changeKind(id: string, f: (k: SandKindRec) => void): void {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isSandKind(e)) return;
  const k = structuredClone(kindRec(e));
  f(k);
  const { id: _i, name, hidden: _h, ...set } = kindsOf([k]).find((x) => x.id === k.id) ?? k;
  s.updateEntity(id, { name: k.name || name, data: { ...e.data, set } });
}

// ------------------------------------------------------------------ a patch's outline: one path kind
export const sandPath = definePath({
  kind: 'sandpatch', noun: ['sand patch', 'sand patches'], is: isSandPatch, closed: true, pts: ringOf,
  set(e, q) {
    const cur = ents()[e.id];
    // (each node keeps how sharp its edge is through the reshape)
    if (cur) useEditor.getState().updateEntity(e.id, { data: { ...cur.data, local: localOf(cur, q), edge: carryEdges(ringOf(cur), edgesOf(cur), q) } });
  },
  label: () => 'Reshape sand patch',
  draw: { tool: 'sand.draw', noun: 'sand patch', done: addPatch },
  merge: {
    bridge: 5,
    make(home, rings) {
      // (the first picked's settings, and its edge where the outline is still its)
      const ring = (rings as Pt[][])[0], was = patchRec(home);
      return patchRow({ ...was, id: nextId('sand'), ring, edge: carryEdges(was.ring, was.edge, ring), hidden: false });
    },
  },
  gizmo: { translate: true, rotate: true, scale: true, planar: true },
});

// ------------------------------------------------------------------ the module
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  // (the one on top: the first in Entities)
  for (const e of seededRows(isSandPatch)) {
    if (shown(e) && inside(g.x, -g.z, ringOf(e))) return { entityId: e.id, kind: 'sandpatch', subject: { patch: e.id }, specificity: MENU_HIT.BODY - 2, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}
const v = new THREE.Vector3();
export function sandModule(): AccraModule {
  return {
    id: 'sand',
    title: 'Sand',
    kind: 'sandpatch',
    kinds: ['sandkind'],
    seed() {
      if (host().q.sandKinds <= 0) return [];
      const w = host().worldEdits.data, kinds = kindsOf(w.sandKinds);
      for (const k of kinds) if (k.from) cameFrom.set(k.id, k.from);
      return [
        entity({ id: SAND_GROUP, name: 'Beach sand', kind: 'group', data: { undeletable: true, beach: beachOf(w.sandBeach) } }),
        entity({ id: SAND_KINDS_GROUP, name: 'Sand kinds', kind: 'group', parentId: SAND_GROUP, data: { undeletable: true, startShut: true } }),
        ...kinds.map(kindRow),
        ...(w.sandPatches ?? []).filter((p) => Array.isArray(p.ring) && p.ring.length >= 3).map((p) => patchRow(patchOf(p))),
      ];
    },
    apply(e, prev) {
      // (the row as it was, handed twice: a group's eye turned over it, src/editor/sync.ts)
      if (prev && prev !== e && prev.data === e.data && prev.visible === e.visible && prev.position === e.position && prev.rotation === e.rotation && prev.scale === e.scale) return;
      if (isSandKind(e)) {
        const from = (e.data.set as SandKindRec).from;
        if (from) cameFrom.set(e.data.kid as string, from);
        if (!prev && !e.id.startsWith('sandkind:')) ownCopy(e);
      }
      if (moving?.id === e.id) moving = null;
      flush();
    },
    removed: flush,
    // (the one higher in Layers lies on top)
    reordered: flush,
    // (while the gizmo drags it, the sand goes with it)
    preview(e, o) {
      if (!isSandPatch(e)) return;
      moving = { id: e.id, ring: ringWith(e.data.local as Pt[], o.position.x, -o.position.z, o.rotation.y, o.scale.x, o.scale.z) };
      flush();
    },
    save() {
      if (!ents()[SAND_GROUP]) return;
      const w = host().worldEdits.data, kinds = kindsToSave(kindsNow()), list = seededRows(isSandPatch).map((e) => patchRec(e));
      if (kinds.length) w.sandKinds = kinds; else delete w.sandKinds;
      if (list.length) w.sandPatches = list; else delete w.sandPatches;
      const own = ownBeach();
      if (own.weed !== 1 || own.shells !== 1) w.sandBeach = own; else delete w.sandBeach;
    },
    canReparent: (e, parent) => (isSandPatch(e) ? parent?.id === SAND_GROUP : isSandKind(e) ? parent?.id === SAND_KINDS_GROUP : true),
    ...sandPath.hooks,
    duplicable: (e) => sandPath.hooks.duplicable(e) || (isSandKind(e) && !builtIn(e.data.kid as string)),
    bounds(e, out) {
      if (!isSandPatch(e)) return false;
      const t = host().terrain;
      out.makeEmpty();
      for (const [x, y] of ringOf(e)) out.expandByPoint(v.set(x, t.heightAt(x, y), -y));
      out.expandByScalar(1);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
    inspect: (e) => (isSandPatch(e) || isSandKind(e) ? alone : null),
  };
}
/** a patch seen whole; a kind by the nearest patch of it */
const alone = beachInspection((e) => isSandPatch(e), (e) => {
  const c = host().camera.position, t = host().terrain, mid = (p: EntityBase) => { const r = ringOf(p), n = r.length; return r.reduce((o, [x, y]) => { o.x += x / n; o.z -= y / n; return o; }, new THREE.Vector3()); };
  const all = isSandKind(e) ? seededRows(isSandPatch).filter((p) => shown(p) && patchRec(p).kind === e.data.kid) : [e];
  if (!all.length) return 'No patch of this kind is laid yet: draw one with the Sand tool.';
  const p = all.sort((a, b) => mid(a).distanceToSquared(c) - mid(b).distanceToSquared(c))[0], at = mid(p), wide = Math.max(...ringOf(p).map(([x, y]) => Math.hypot(x - at.x, -y - at.z)));
  at.y = t.heightAt(at.x, -at.z);
  const far = Math.min(60, Math.max(3, wide * 1.5));
  return { at, far, up: far * 0.55, solo: p.id, note: isSandKind(e) ? `${p.name}, the nearest patch of it` : `${kindsNow().find((k) => k.id === patchRec(p).kind)?.name ?? 'Sand'}, about ${Math.round(wide * 2)} m across` };
});
/** the two groups' own rows (their Properties: src/editor/panels/sand.tsx) */
export const sandGroupModules = (): AccraModule[] => [[SAND_GROUP, 'Beach sand'], [SAND_KINDS_GROUP, 'Sand kinds']].map(([id, title]) => ({ id, title, duplicable: () => false, apply: layBeach }));
