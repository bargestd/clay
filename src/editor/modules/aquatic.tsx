// Aquatic zones (Clay's Aquatic, made Accra's: a fishing beach and the water off it, as at Jamestown, Chorkor, Teshie
// and Nungua). An outline drawn over the beach and the sea (Fishing Beach tool: click round it, Enter closes it) is
// filled with the props kit's things: painted canoes drawn up on the sand with their bows to the sea, canoes afloat
// off the beach riding the swell (the kit's floating program: a heave and roll in the vertex shader, nothing on the
// CPU), fish smokers behind them and umbrellas between. Sand and sea are told apart by the ground (below the sea's
// level, or the water class). They are placed assets (src/render/placedAssets.ts: instanced, one draw a model a block)
// the zone owns, not rows of their own, laid out again from its numbers and seed when it changes. Saved in world.json
// `aquatic`, its placements in `assets` marked with its id.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { Btn, Section } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { addDrawTool, addOutlineOwner, areaOf, bboxOf, handleDouble, handlePress, inside, type Pt } from '../draw';
import { setZoneAssets } from './placedAssets';
import { setZoneFx } from './fx';
import { setZoneSounds } from './sound';
import { soundSourceOrDefault } from '@sculptor/modules/sound/soundCatalogue';
import { place } from '../../render/placeWorker';
import type { AquaticRec, AssetPlace, FxPlace, SoundPlace } from '../../data/worldEdits';

const GROUP = 'g:aquatic';
const isZone = (e: EntityBase) => e.kind === 'aquatic' && e.data.zone === true;
const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Fishing beaches', kind: 'group', data: { undeletable: true } }); }

function addZone(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('aquatic');
  const n = Object.values(s.entities).filter(isZone).length + 1;
  const e = entity({ id, name: `Fishing beach ${n}`, kind: 'aquatic', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { zone: true, ring, beached: 12, afloat: 6, smokers: 4, umbrellas: 3, seed: Math.floor(Math.random() * 1e6) } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Fishing beach');
}
addDrawTool({ id: 'place.aquatic', closed: true, noun: 'fishing beach', done: addZone });
addOutlineOwner({
  pts: (e) => (isZone(e) ? ringOf(e) : null),
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  closed: () => true,
  label: () => 'Reshape fishing beach',
});

const counts = new Map<string, string>();
const subs = new Set<() => void>();
let version = 0;
const useCounts = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => version);

/** a zone's record from its row */
function recOf(e: EntityBase): AquaticRec {
  return { id: e.id, name: e.name, ring: ringOf(e), beached: Number(e.data.beached), afloat: Number(e.data.afloat), smokers: Number(e.data.smokers),
    umbrellas: Number(e.data.umbrellas), seed: Number(e.data.seed), ...(!e.visible ? { hidden: true } : {}) };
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
    counts.set(id, `${c((p) => p.asset.startsWith('accra/canoe') && !p.float)} canoes drawn up, ${c((p) => !!p.float)} afloat, ${c((p) => p.asset === 'accra/fish-smoker')} smokers, ${c((p) => p.asset.startsWith('accra/umbrella'))} umbrellas`);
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

// ------------------------------------------------------------------ picking, properties
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isZone(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'aquatic', subject: { zone: e.id }, specificity: MENU_HIT.BODY - 3, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}
const editingIt = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && isZone(e) && s.selectedIds.length === 1 ? e : null;
};

function ZoneProps({ entity: e }: { entity: EntityBase }) {
  useCounts();
  const d = e.data;
  return (
    <>
      <Section title="Fishing beach">
        <Row label="Area">{(areaOf(ringOf(e)) / 1e4).toFixed(2)} ha</Row>
        {counts.get(e.id) ? <Row label="Now">{counts.get(e.id)}</Row> : null}
        <HistorySlider label="Canoes drawn up" history="Canoes" value={Number(d.beached)} min={0} max={60} step={1} onChange={(v) => setData(e.id, 'beached', v)} />
        <HistorySlider label="Canoes afloat" history="Canoes" value={Number(d.afloat)} min={0} max={40} step={1} onChange={(v) => setData(e.id, 'afloat', v)} />
        <HistorySlider label="Fish smokers" history="Smokers" value={Number(d.smokers)} min={0} max={30} step={1} onChange={(v) => setData(e.id, 'smokers', v)} />
        <HistorySlider label="Umbrellas" history="Umbrellas" value={Number(d.umbrellas)} min={0} max={30} step={1} onChange={(v) => setData(e.id, 'umbrellas', v)} />
        <Btn onClick={() => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Lay out again')}>Lay out again</Btn>
      </Section>
      <Note>Draw it over the beach and the water: canoes are drawn up on the sand with their bows to the sea, others ride the swell off it, the smokers stand back from the water. They are the beach's: a change lays them out again. Drag a round handle to reshape it.</Note>
    </>
  );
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
        data: { zone: true, ring: r.ring, beached: r.beached, afloat: r.afloat, smokers: r.smokers, umbrellas: r.umbrellas, seed: r.seed } }))];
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
      const list: AquaticRec[] = Object.values(useEditor.getState().entities).filter(isZone).map(recOf);
      const w = host().worldEdits.data;
      if (list.length) w.aquatic = list; else delete w.aquatic;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isZone(e) || parent?.id === GROUP,
    gizmo: () => null,
    // (its outline and nodes are drawn: no box round it as well)
    ownOutline: (e) => isZone(e),
    pressAt(probe) {
      const e = editingIt();
      return e ? handlePress(probe, ringOf(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape fishing beach') : null;
    },
    doubleClickAt(probe) {
      const e = editingIt();
      return e ? handleDouble(probe, ringOf(e), true, (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape fishing beach') : false;
    },
    bounds(e, out) {
      if (!isZone(e)) return false;
      const b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], -3, -b[3]);
      out.max.set(b[2], 15, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isZone(e) ? <ZoneProps entity={e} /> : null),
  };
}
const timers = new Map<string, ReturnType<typeof setTimeout>>();
