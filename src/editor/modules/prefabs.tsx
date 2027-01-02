// Prefabs (docs/research/prefabs; the work: ../prefab/prefabs.ts): "Prefabs" holds the masters and every copy's row. A copy moves, turns and
// takes its size as one thing; its pieces are in the world with no rows until it is opened. In the Assets window they are a category of their
// own, and the picked things become one from the right-click or the list's menu. Saved in world.json `prefabs` and `copies`.
import * as THREE from 'three';
import { MENU_HIT, MENU_ITEM, registerMenuProvider, type MenuHitCandidate, type MenuItem, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { entity, registerAccra, setMore, shown, worldOf, type AccraModule } from '../accra';
import { host } from '../host';
import { addAssetSection } from '../extensions';
import { addLayerItems } from '../layerMenu';
import { pickPoint } from '../pick';
import { armTool } from '../toolAvailability';
import { useTools } from '../tools';
import type { AssetPlace } from '../../data/worldEdits';
import type { BrowseItem } from '../frame/browse';
import { isPiece, prefabCore, type CopyRec, type ListId, type Rec } from '../../prefab/lay';
import { PIECERS } from '../prefab/piecers';
import { canMake, closeCopy, copiesOf, copyOf, copyRow, detach, GROUP, isCopy, makePrefab, makeVariant, mastersOf, openCopy, settle, soon, usePrefabs, usedBy, wirePrefabs } from '../prefab/prefabs';
import { pieceItems, prefabPanel } from '../panels/prefab';
import { pieceBox } from './placedAssets';

const box = new THREE.Box3(), V = new THREE.Vector3();
/** round every piece of a copy, as they are drawn */
function around(c: CopyRec, out: THREE.Box3): boolean {
  out.makeEmpty();
  const t = host().terrain;
  for (const [list, l] of host().worldEdits.laying.piecesOf(c.id)) for (const r of l) {
    if (list === 'copies') continue;
    if (list === 'assets') { if (pieceBox(r as unknown as AssetPlace, box)) out.union(box); else out.expandByPoint(V.set(Number(r.x), t.heightAt(Number(r.x), Number(r.y)) + Number(r.dz ?? 0), -Number(r.y))); continue; }
    if (r.at_m) { const [x, y, z] = r.at_m as number[]; out.expandByPoint(V.set(x, z, -y)); continue; }
    for (const [x, y] of (r.ring as [number, number][] | undefined) ?? [[Number(r.x), Number(r.y)]]) { const g = t.heightAt(x, y); out.expandByPoint(V.set(x, g, -y)); if (list === 'people' || list === 'cars') { box.setFromCenterAndSize(V.set(x, g + 0.9, -y), new THREE.Vector3(list === 'cars' ? 4 : 0.6, 1.8, list === 'cars' ? 4 : 0.6)); out.union(box); } }
  }
  if (out.isEmpty()) return false;
  if (out.max.y - out.min.y < 0.3) out.max.y += 0.3;
  return true;
}
/** a copy with nothing of its models under the pointer: its box, behind everything that answers closer */
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  let best: MenuHitCandidate | null = null;
  const at = new THREE.Vector3(), b = new THREE.Box3();
  for (const e of copiesOf()) {
    if (!shown(e) || usePrefabs.getState().open === e.id) continue;
    const c = copyOf(e), l = host().worldEdits.laying.piecesOf(c.id);
    if (l.has('assets') && !l.has('people') && !l.has('cars')) continue;
    if (!around(c, b) || !probe.ray.intersectBox(b, at)) continue;
    const distance = probe.ray.origin.distanceTo(at);
    if (!best || distance < (best.distance ?? Infinity)) best = { entityId: e.id, kind: 'prefab', subject: null, specificity: MENU_HIT.BODY - 4, distance };
  }
  if (!best) return null;
  const p = pickPoint(probe.pointer.x, probe.pointer.y);
  return p && probe.ray.origin.distanceTo(p) < (best.distance ?? 0) - 1 ? null : best;
}

const act = (id: string, label: string, icon: string, run: () => void, disabled?: string): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, icon, run, disabled });
function copyItems(e: EntityBase): MenuItem[] {
  const open = usePrefabs.getState().open === e.id, name = mastersOf()[String(e.data.prefab)]?.name ?? 'the prefab';
  return [open ? act('pf-close', 'Close it', 'eyeOff', closeCopy) : act('pf-open', 'Open this copy', 'fr.open', () => openCopy(e.id, false)),
    act('pf-edit', `Edit ${name}`, 'prefab', () => openCopy(e.id, true)),
    ...(isPiece(e.id) ? [] : [act('pf-variant', 'Make a variant of it', 'plus', () => { makeVariant(e); }), act('pf-detach', 'Detach from the prefab', 'mn.ungroup', () => detach(picked(e)))])];
}
/** the whole selection where the row is in it, else the row */
const picked = (e: EntityBase): string[] => { const s = useEditor.getState().selectedIds; return s.includes(e.id) ? s : [e.id]; };
function itemsFor(e: EntityBase): MenuItem[] {
  if (isCopy(e)) return copyItems(e);
  const ids = picked(e), k = isPiece(e.id) ? 0 : canMake(ids);
  return k ? [act('pf-make', k > 1 ? `Make a prefab of these ${k}` : 'Make a prefab of it', 'prefab', () => { makePrefab(ids); })] : [];
}
addLayerItems((e) => itemsFor(e));
registerMenuProvider({ id: 'prefabs-menu', order: 9e4, provider: (ctx) => {
  const e = ctx.hit?.entityId ? useEditor.getState().entities[ctx.hit.entityId] : undefined, l = e ? itemsFor(e) : [];
  return l.length ? [{ id: 'prefabs', items: l }] : null;
} });

/** the prefabs as the Assets window lists them */
export function usePrefabItems(): BrowseItem[] {
  const masters = useEditor((s) => s.entities[GROUP]?.data.masters) as ReturnType<typeof mastersOf> | undefined, armed = useTools((s) => s.assetId), tool = useEditor((s) => s.activeTool);
  return Object.entries(masters ?? {}).map(([id, m]): BrowseItem => {
    const n = usedBy(id), asset = `prefab/${id}`;
    return { id: `asset:${asset}`, name: m.name, cat: 'Prefabs', icon: 'prefab', words: 'prefab copy reuse', on: tool === 'place.asset' && armed === asset,
      note: `${m.base ? `a variant of ${masters?.[m.base]?.name ?? m.base}` : `${m.pieces.length} pieces`}, ${n ? `${n} in the world` : 'none in the world'}`,
      place: () => { useTools.getState().set({ assetId: asset }); return armTool('place.asset', 'Place Asset'); } };
  });
}
setMore((e) => pieceItems(e));

/** the prefabs' row, tools and place in the Assets window put into the editor that is being registered */
export function addPrefabs(): void { registerAccra(prefabsModule()); addAssetSection({ order: -1, title: 'Prefabs', useItems: usePrefabItems }); }

let drag = '';
export function prefabsModule(): AccraModule {
  const seed = (): EntityBase[] => {
    const d = host().worldEdits.data, g = entity({ id: GROUP, name: 'Prefabs', kind: 'group', data: { undeletable: true, icon: 'prefab', masters: structuredClone(d.prefabs ?? {}) } });
    return [g, ...((d.copies ?? []) as CopyRec[]).map((c) => ({ ...copyRow(structuredClone(c)), name: c.name ?? d.prefabs?.[c.prefab]?.name ?? c.prefab }))];
  };
  return {
    id: GROUP, title: 'Prefabs', kind: 'prefab', panel: prefabPanel,
    seed() { void prefabCore().then(soon); wirePrefabs(); return seed(); }, rows: seed,
    apply(e, prev) {
      if (e.id === GROUP) { if (!prev || prev.data.masters !== e.data.masters) soon(); return; }
      if (!isCopy(e)) return;
      // (one size for all of it, whichever arrow was dragged; and it stands on the ground where it is, or at its lift over it)
      const s = e.scale, k = s[0] === s[1] && s[1] === s[2] ? s[0] : s.reduce((a, v, i) => (Math.abs(v / (prev?.scale[i] ?? 1) - 1) > Math.abs(a / (prev?.scale[0] ?? 1) - 1) ? v : a), s[0]);
      const w = worldOf(e), want = host().terrain.heightAt(w.x, -w.z) + Number(e.data.dz ?? 0);
      if (!isPiece(e.id) && (k !== s[0] || k !== s[1] || k !== s[2] || Math.abs(w.y - want) > 0.01)) queueMicrotask(() => {
        const c = useEditor.getState().entities[e.id];
        if (c) useEditor.getState().updateEntity(e.id, { scale: [k, k, k], position: [c.position[0], c.position[1] + want - w.y, c.position[2]] });
      });
      drag = '';
      soon();
    },
    removed(e) { if (isCopy(e)) soon(); },
    gizmo: (e) => (isCopy(e) ? { translate: true, rotate: true, scale: true, planar: true } : null),
    // (held, its pieces go along: the models' and the lights'; the rest follow when it is let go)
    preview(e, o) {
      if (!isCopy(e) || isPiece(e.id)) return;
      const c = copyOf(e), k = [o.scale.x, o.scale.y, o.scale.z].reduce((a, v) => (Math.abs(v / c.size - 1) > Math.abs(a / c.size - 1) ? v : a), c.size), x = o.position.x, y = -o.position.z;
      const r = { ...c, x, y, g: host().terrain.heightAt(x, y), turn: new THREE.Euler().setFromQuaternion(o.quaternion, 'YXZ').y, size: k }, key = JSON.stringify([x, y, r.turn, k]);
      if (key === drag) return;
      drag = key;
      for (const [list, l] of Object.entries(host().worldEdits.laying.trial(r)) as [ListId, Rec[]][]) PIECERS.get(list)?.drag?.(l);
    },
    bounds: (e, out) => isCopy(e) && around(copyOf(e), out),
    save() { closedForSave(); },
    duplicable: (e) => isCopy(e) && !isPiece(e.id),
    canReparent: (e, parent) => !isCopy(e) || !parent || parent.id === GROUP || parent.kind === 'group' || isCopy(parent),
    contextMenu: { hitTest, provider: () => null },
  };
}
/** (what is open stays open: its changes are on the copy already) */
function closedForSave(): void { settle(); }
