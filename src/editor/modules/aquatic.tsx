// Aquatic zones (Clay's Aquatic, made Accra's: a fishing beach and the water off it, as at Jamestown, Chorkor, Teshie
// and Nungua). An outline drawn over the beach and the sea (Fishing Beach tool: click round it, Enter closes it) is
// filled with the props kit's things: painted canoes, from a paddler's dugout to the purse-seiners, drawn up on the sand
// with their bows to the sea, canoes and wooden boats at anchor off the beach riding the swell, fish smokers behind them and umbrellas between. Sand and sea are told apart by the ground (below the sea's
// level, or the water class). They are placed assets (src/render/placedAssets.ts: instanced, one draw a model a block)
// the zone owns, not rows of their own, laid out again from its numbers and seed when it changes. Saved in world.json
// `aquatic`, its placements in `assets` marked with its id.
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
import { setZoneAssets } from './placedAssets';
import { setZoneFx } from './fx';
import { setZoneSounds } from './sound';
import { soundSourceOrDefault } from '@sculptor/modules/sound/soundCatalogue';
import { place } from '../../render/placeWorker';
import type { AquaticRec, AssetPlace, FxPlace, SoundPlace } from '../../data/worldEdits';

const GROUP = 'g:aquatic';
export const isZone = (e: EntityBase) => e.kind === 'aquatic' && e.data.zone === true;
export const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Fishing beaches', kind: 'group', data: { undeletable: true } }); }

function addZone(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('aquatic');
  const n = Object.values(s.entities).filter(isZone).length + 1;
  const e = entity({ id, name: `Fishing beach ${n}`, kind: 'aquatic', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { zone: true, ring, beached: 12, afloat: 6, boats: 1, fleet: 'mixed', smokers: 4, umbrellas: 3, seed: Math.floor(Math.random() * 1e6) } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Fishing beach');
}
/** a new one round `ring` laid as `look` is (Merge: the first picked), under its group */
const likeOf = (look: EntityBase, ring: Pt[]): EntityBase => entity({ id: nextId('aquatic'), name: look.name, kind: look.kind, parentId: look.parentId,
  position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]], data: { ...look.data, ring } });
// one path kind (src/editor/pathKind.ts): its outline in world metres (data.ring), drawn with its tool, merged into one
export const beachPath = definePath({
  kind: 'aquatic', noun: ['fishing beach', 'fishing beaches'], is: isZone, closed: true, pts: ringOf,
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  label: () => 'Reshape fishing beach',
  make: (q, _g, look) => likeOf(look!, q),
  draw: { tool: 'place.aquatic', noun: 'fishing beach', done: addZone },
  off: { move: 'its outline is kept in world metres (data.ring): Move and Turn would leave it behind (a follow-up)', copy: 'Duplicate would lay a second on top of it (Draw another, or Merge)' },
});

/** what is on each beach now, and (a hook) a beach's pane drawn again when it changes */
export const counts = new Map<string, string>();
const subs = new Set<() => void>();
let version = 0;
export const useCounts = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);

/** a zone's record from its row */
function recOf(e: EntityBase): AquaticRec {
  return { id: e.id, name: e.name, ring: ringOf(e), beached: Number(e.data.beached), afloat: Number(e.data.afloat), smokers: Number(e.data.smokers),
    umbrellas: Number(e.data.umbrellas), seed: Number(e.data.seed), ...(Number(e.data.boats) ? { boats: Number(e.data.boats) } : {}),
    ...(e.data.fleet && e.data.fleet !== 'mixed' ? { fleet: e.data.fleet as AquaticRec['fleet'] } : {}), ...(!e.visible ? { hidden: true } : {}) };
}

/** the zone's placements, laid out in the place worker (src/gen/place/aquatic.ts; a newer ask replaces one on its way) */
const asked = new Map<string, number>();
async function write(e: EntityBase | null, id: string): Promise<void> {
  const mine = (asked.get(id) ?? 0) + 1;
  asked.set(id, mine);
  const list = e && shown(e) ? await place<AssetPlace[]>({ type: 'aquatic', rec: recOf(e) }) : null;
  if (asked.get(id) !== mine) return;
  setZoneAssets(id, list);
  // (its smokers smoke: two in three of them, fish on the trays)
  const smoke: FxPlace[] = (list ?? []).filter((p) => p.asset === 'accra/fish-smoker').filter((_, i) => i % 3 !== 2)
    .map((p, i) => ({ id: `${id}:smoke${i}`, kind: 'smoke', x: p.x, y: p.y, lift: 0.9, strength: 0.6, zone: id }));
  setZoneFx(id, smoke.length ? smoke : null);
  // (and its sound: the surf, and the people at work on the beach, from its middle)
  setZoneSounds(id, list && e ? beachSounds(id, ringOf(e)) : null);
  if (list) {
    const c = (k: (p: AssetPlace) => boolean) => list.filter(k).length;
    counts.set(id, `${c((p) => p.asset.startsWith('accra/canoe') && !p.float)} canoes drawn up, ${c((p) => !!p.float && p.asset !== 'accra/fishing-boat')} afloat, ${c((p) => p.asset === 'accra/fishing-boat')} boats, ${c((p) => p.asset === 'accra/fish-smoker')} smokers, ${c((p) => p.asset.startsWith('accra/umbrella'))} umbrellas`);
  }
  version++;
  for (const f of subs) f();
}

/** a beach's surf (heard from 400 m off) and its crowd, Clay's presets at its middle */
function beachSounds(id: string, ring: Pt[]): SoundPlace[] {
  const c = ring.reduce((a, p) => [a[0] + p[0] / ring.length, a[1] + p[1] / ring.length], [0, 0]);
  const r = Math.max(...ring.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  const at = (src: string, k: string, o: Partial<SoundPlace>): SoundPlace => {
    const d = soundSourceOrDefault(src).defaults;
    return { id: `${id}:${k}`, x: +c[0].toFixed(1), y: +c[1].toFixed(1), sourceId: src, ...d, timeWindow: { ...d.timeWindow }, zone: id, ...o };
  };
  return [
    at('ocean', 'surf', { innerRadius: Math.round(Math.max(40, r)), outerRadius: Math.round(Math.max(40, r) + 360) }),
    at('crowd', 'crowd', { volume: 0.3, innerRadius: Math.round(Math.max(15, r * 0.6)), outerRadius: Math.round(r + 110), timeWindow: { enabled: true, start: 5.5 / 24, end: 19 / 24 } }),
  ];
}

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isZone(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'aquatic', subject: { zone: e.id }, specificity: MENU_HIT.BODY - 3, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}

// ------------------------------------------------------------------ the module
export function aquaticModule(): AccraModule {
  return {
    id: 'aquatic',
    title: 'Fishing beaches',
    kind: 'aquatic',
    seed() {
      const saved = host().worldEdits.data.aquatic ?? [];
      return [groupEntity(), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'aquatic', parentId: GROUP, visible: !r.hidden,
        position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]],
        data: { zone: true, ring: r.ring, beached: r.beached, afloat: r.afloat, smokers: r.smokers, umbrellas: r.umbrellas, seed: r.seed, boats: r.boats ?? 0, fleet: r.fleet ?? 'mixed' } }))];
    },
    apply(e, prev) {
      if (!isZone(e)) return;
      const fresh = !prev && !host().worldEdits.data.aquatic?.some((r) => r.id === e.id);
      if (fresh || (prev && (prev.data !== e.data || prev.visible !== e.visible))) {
        clearTimeout(timers.get(e.id));
        timers.set(e.id, setTimeout(() => void write(useEditor.getState().entities[e.id] ?? null, e.id).catch((err: unknown) => console.warn('fishing beach', err)), fresh ? 0 : 200));
      }
    },
    removed(e) { if (isZone(e)) void write(null, e.id).catch((err: unknown) => console.warn('fishing beach', err)); },
    save() {
      const list: AquaticRec[] = seededRows(isZone).map(recOf);
      const w = host().worldEdits.data;
      if (list.length) w.aquatic = list; else delete w.aquatic;
    },
    canReparent: (e, parent) => !isZone(e) || parent?.id === GROUP,
    ...beachPath.hooks,
    bounds(e, out) {
      if (!isZone(e)) return false;
      const b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], -3, -b[3]);
      out.max.set(b[2], 15, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
  };
}
const timers = new Map<string, ReturnType<typeof setTimeout>>();
