// Sea life: a stretch of sea bed (or a lagoon's, a lake's) grown with what lives under the water (Kobina, 18 Oct 2026:
// "under water plants (made in the same philosophy of the other plants (high quality, LODs)) and fishes"). An outline
// drawn over the water (Sea Life tool in the Water group: click round it, Enter closes it) is laid out in the place
// worker from its numbers and seed (src/gen/place/seaLife.ts): plants on the bed where the water is deep enough for
// each kind and its patches suit it (seagrass on the shallow sand, sargassum and sea lettuce on the rocks near the
// surface, sea fans, sea whips and sponges deeper, reef rocks), and shoals of fish over it (sardinella, red pandora,
// grey triggerfish at sea; blackchin tilapia in the lagoons). Drawn by src/render/seaLife at three levels of detail.
// Saved in world.json `sealife`.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { entity, seededRows, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { bboxOf, inside, type Pt } from '../draw';
import { definePath } from '../pathKind';
import type { SeaLifeAmbientRec, SeaLifeRec } from '../../data/worldEdits';
import { FISH, PLANTS } from '../../render/seaLife/species';
import type { SeaLife } from '../../render/seaLife';

export const GROUP = 'g:sealife';
export const isSeaLife = (e: EntityBase) => e.kind === 'sealife' && e.data.sealife === true;
export const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

/** a new area's plants (each kind's share, PLANTS' order: the formations a share of its floor each) and shoals (FISH's
 *  order) */
export const DEFAULT_MIX = [1, 0.7, 0.5, 0.45, 0.4, 0.45, 0.35, 0.8, 0.3, 0.2, 0.3, 0.3];
export const DEFAULT_SHOALS = [2, 2, 1, 0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 2];

/** the drawn areas' group, under the Sea (Kobina, 22 Dec 2026: the Sea life group became the Sea's parts): its row still
 *  carries the ambient layer's settings (world.json `sealifeAmbient`: everywhere else under the water,
 *  src/gen/place/seaAmbient.ts), which the Sea animals', plants' and items' panes set (src/editor/panels/seaPart.tsx) */
function groupEntity(amb?: SeaLifeAmbientRec): EntityBase {
  return entity({ id: GROUP, name: 'Drawn sea life areas', kind: 'group', parentId: 'sea', data: { undeletable: true, icon: 'sealife', ambientOff: !!amb?.off, ambientDensity: amb?.density ?? 1, ambientChases: amb?.chases ?? 1 } });
}
export const isSeaLifeGroup = (e: EntityBase) => e.id === GROUP;
/** the ambient layer's settings from the group's row */
export function ambientOf(e: EntityBase | undefined): SeaLifeAmbientRec {
  const d = e?.data ?? {};
  return { ...(d.ambientOff ? { off: true as const } : {}), density: Number(d.ambientDensity ?? 1), chases: Number(d.ambientChases ?? 1) };
}

/** a new area round `ring` (the tool's outline closed; the check tools call it too) */
export function addArea(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('sealife');
  const n = Object.values(s.entities).filter(isSeaLife).length + 1;
  const e = entity({ id, name: `Sea life ${n}`, kind: 'sealife', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { sealife: true, ring, density: 150, mix: [...DEFAULT_MIX], shoals: [...DEFAULT_SHOALS], shoalSize: 120, seed: Math.floor(Math.random() * 1e6) } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Sea life');
}
/** a new one round `ring` laid as `look` is (Merge: the first picked), under its group */
const likeOf = (look: EntityBase, ring: Pt[]): EntityBase => entity({ id: nextId('sealife'), name: look.name, kind: look.kind, parentId: look.parentId,
  position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]], data: { ...look.data, ring } });
// one path kind (src/editor/pathKind.ts): its outline in world metres (data.ring), drawn with its tool, merged into one
export const seaLifePath = definePath({
  kind: 'sealife', noun: ['sea life area', 'sea life areas'], is: isSeaLife, closed: true, pts: ringOf,
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  label: () => 'Reshape sea life',
  make: (q, _g, look) => likeOf(look!, q),
  draw: { tool: 'place.sealife', noun: 'sea life area', done: addArea },
  off: { move: 'its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up)', copy: 'Duplicate would lay a second on top of it (Draw another, or Merge)' },
});

/** an area's record from its row */
export function recOf(e: EntityBase): SeaLifeRec {
  const d = e.data, nums = (v: unknown, def: number[]) => (Array.isArray(v) ? v.map(Number) : [...def]);
  return { id: e.id, name: e.name, ring: ringOf(e), density: Number(d.density ?? 150), mix: nums(d.mix, DEFAULT_MIX), shoals: nums(d.shoals, DEFAULT_SHOALS),
    shoalSize: Number(d.shoalSize ?? 120), ...(Number(d.chases ?? 0) > 0 ? { chases: Number(d.chases) } : {}), seed: Number(d.seed), ...(!shown(e) ? { hidden: true as const } : {}) };
}

/** what each area holds now (the drawer's last layout), and a pane drawn again when it changes */
const subs = new Set<() => void>();
let version = 0;
export const useSeaLifeCounts = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);
let drawer: SeaLife | null = null;
export function countsOf(id: string): string | null {
  const a = drawer?.areaStats(id);
  return a ? `${a.plants.toLocaleString()} plants, ${a.fish.toLocaleString()} fish${a.water === 1 ? ' (inland water)' : ''}` : null;
}

/** the ambient layer's settings to the game */
function flushAmbient(): void {
  if (host().q.seaLife <= 0 || host().q.seaAmbient <= 0) return;
  const rec = ambientOf(useEditor.getState().entities[GROUP]);
  void host().seaLife().then((d) => d.setAmbient(rec)).catch((err: unknown) => console.warn('sea life', err));
}

/** every area to the game (a change waits a fifth of a second for the next) */
let timer: ReturnType<typeof setTimeout> | undefined;
function flush(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (host().q.seaLife <= 0) return;
    const list = Object.values(useEditor.getState().entities).filter(isSeaLife).map(recOf);
    void host().seaLife().then(async (d) => {
      drawer = d;
      await d.set(list);
      version++;
      for (const f of subs) f();
    }).catch((err: unknown) => console.warn('sea life', err));
  }, 200);
}

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isSeaLife(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'sealife', subject: { area: e.id }, specificity: MENU_HIT.BODY - 4, distance: probe.ray.origin.distanceTo(g) + 0.6 };
  }
  return null;
}

// ------------------------------------------------------------------ the module
export function seaLifeModule(): AccraModule {
  return {
    id: 'sealife',
    title: 'Sea life',
    kind: 'sealife',
    seed() {
      const saved = host().worldEdits.data.sealife ?? [];
      return [groupEntity(host().worldEdits.data.sealifeAmbient), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'sealife', parentId: GROUP, visible: !r.hidden,
        position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]],
        data: { sealife: true, ring: r.ring, density: r.density, mix: r.mix, shoals: r.shoals, shoalSize: r.shoalSize, chases: r.chases ?? 0, seed: r.seed } }))];
    },
    apply(e, prev) {
      if (!isSeaLife(e) && e.id !== GROUP) return;
      // (the group's own settings: the ambient layer's; its eye hides every area)
      if (e.id === GROUP && prev && prev.data !== e.data) flushAmbient();
      if (!prev || prev.data !== e.data || prev.visible !== e.visible) flush();
    },
    removed(e) { if (isSeaLife(e)) flush(); },
    save() {
      const list = seededRows(isSeaLife).map(recOf);
      const w = host().worldEdits.data, amb = ambientOf(useEditor.getState().entities[GROUP]);
      if (list.length) w.sealife = list; else delete w.sealife;
      if (amb.off || amb.density !== 1 || amb.chases !== 1) w.sealifeAmbient = amb; else delete w.sealifeAmbient;
    },
    canReparent: (e, parent) => !isSeaLife(e) || parent?.id === GROUP,
    ...seaLifePath.hooks,
    bounds(e, out) {
      if (!isSeaLife(e)) return false;
      const b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], -25, -b[3]);
      out.max.set(b[2], 2, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
  };
}

/** the Sea life group's own row (its Properties: the ambient layer's settings, src/editor/panels/seaLife.tsx) */
export function seaLifeGroupModule(): AccraModule {
  return {
    id: GROUP,
    title: 'Sea life',
    apply(e, prev) { if (prev && prev.data !== e.data) flushAmbient(); },
    duplicable: () => false,
  };
}

/** the kinds' names, for the pane */
export const PLANT_NAMES = PLANTS.map((p) => p.name);
export const FISH_NAMES = FISH.map((f) => f.name);
/** which fish live where, for the pane's sections: (index, name) */
export const FISH_GROUPS: [string, number[]][] = [
  ['Small fish', FISH.flatMap((f, i) => (f.water !== 1 && f.len[1] < 1 ? [i] : []))],
  ['Big fish', FISH.flatMap((f, i) => (f.len[1] >= 1 ? [i] : []))],
  ['Fresh water', FISH.flatMap((f, i) => (f.water === 1 ? [i] : []))],
];
