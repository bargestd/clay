// Settlements (Clay's Settlements, laid out the way Accra's neighbourhoods are and built by the game's own generators):
// an outline drawn on the ground (Settlement tool: click round it, Enter closes it) filled with lanes and plots in one
// of the city's patterns: compound houses packed along footpath lanes (Nima, Jamestown), bungalows behind walls
// (Dzorwulu, Tesano), estate villas (East Legon), blocks of flats (state housing), shops with flats over them (a high
// street), or the scattered unfinished houses of a growing edge. Lanes run along the outline's longest side (or a
// direction set in Properties); every plot fronts one; plots on water, on the city's buildings or on a road are left
// empty. Each plot's building is a placed building (Place Building's record, built in the block's mesh like the city's,
// on every preset) and, in the walled patterns, its compound wall with a gate on the lane (Draw Wall's record: High and
// Ultra). They are the settlement's, not rows of their own: changing it lays them out again (deterministic from its
// seed). Saved in world.json `settlements`, its buildings and walls in the blocks marked with its id.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { Btn, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { regenBlock } from '../regen';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { addDrawTool, addOutlineOwner, areaOf, bboxOf, handleDouble, handlePress, inside, type Pt } from '../draw';
import { STYLES, longestSide } from '../../gen/place/settlement';
import { place } from '../../render/placeWorker';
import type { BuildingPlace, SettlementRec, WallLine } from '../../data/worldEdits';

const GROUP = 'g:settlements';
const isSettlement = (e: EntityBase) => e.kind === 'settlement' && e.data.settlement === true;
const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Settlements', kind: 'group', data: { undeletable: true } }); }

function addSettlement(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('settlement'), st = STYLES.compound;
  const n = Object.values(s.entities).filter(isSettlement).length + 1;
  const e = entity({ id, name: `Settlement ${n}`, kind: 'settlement', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { settlement: true, ring, style: 'compound', plot: [...st.plot], lane: st.lane, built: st.built, floors: [...st.floors], walls: st.walls, seed: Math.floor(Math.random() * 1e6), angle: null } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Lay out settlement');
}
addDrawTool({ id: 'place.settlement', closed: true, noun: 'settlement', done: addSettlement });
addOutlineOwner({
  pts: (e) => (isSettlement(e) ? ringOf(e) : null),
  set: (e, q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }),
  closed: () => true,
  label: () => 'Reshape settlement',
});

// ------------------------------------------------------------------ the layout
const blockOf = (x: number, y: number): string | null => {
  const f = host().frame, ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

/** a settlement's record from its row */
function recOf(e: EntityBase): SettlementRec {
  const d = e.data;
  return { id: e.id, name: e.name, ring: ringOf(e), style: String(d.style), plot: d.plot as [number, number], lane: Number(d.lane), built: Number(d.built),
    floors: d.floors as [number, number], walls: !!d.walls, seed: Number(d.seed), angle: d.angle === null || d.angle === undefined ? null : Number(d.angle), ...(!e.visible ? { hidden: true } : {}) };
}

/** the settlement's buildings and walls into the blocks (out of where they were), and the blocks built again; its
 *  layout is made in the place worker (src/gen/place/settlement.ts), a newer ask replacing one on its way */
const asked = new Map<string, number>();
async function write(e: EntityBase | null, id: string): Promise<number> {
  const mine = (asked.get(id) ?? 0) + 1;
  asked.set(id, mine);
  let laid: { buildings: BuildingPlace[]; walls: WallLine[] } | null = null;
  if (e && shown(e)) {
    laid = await place<{ buildings: BuildingPlace[]; walls: WallLine[] }>({ type: 'settlement', rec: recOf(e) });
    if (asked.get(id) !== mine) return 0;
  }
  const blocks = host().worldEdits.data.blocks, touched = new Set<string>();
  for (const [k, b] of Object.entries(blocks)) {
    if (b.placed?.some((p) => p.settlement === id)) { b.placed = b.placed.filter((p) => p.settlement !== id); if (!b.placed.length) delete b.placed; touched.add(k); }
    const wa = b.walls?.added;
    if (wa?.some((w) => w.settlement === id)) { b.walls!.added = wa.filter((w) => w.settlement !== id); if (!b.walls!.added.length) delete b.walls!.added; if (!Object.keys(b.walls!).length) delete b.walls; touched.add(k); }
    if (!Object.keys(b).length) delete blocks[k];
  }
  let count = 0;
  if (laid) {
    const { buildings, walls } = laid;
    for (const b of buildings) { const k = blockOf(b.x, b.y); if (!k) continue; ((blocks[k] ??= {}).placed ??= []).push(b); touched.add(k); }
    for (const w of walls) { const k = blockOf(...w.pts[0]); if (!k) continue; const bl = (blocks[k] ??= {}); ((bl.walls ??= {}).added ??= []).push(w); touched.add(k); for (const p of w.pts) { const k2 = blockOf(...p); if (k2) touched.add(k2); } }
    count = buildings.length;
    lastCount.set(id, { buildings: buildings.length, walls: walls.length });
  }
  laidVersion++;
  for (const f of laidOut) f();
  for (const k of touched) regenBlock(k, ['buildings', 'bdetail', 'walls']);
  return count;
}
const lastCount = new Map<string, { buildings: number; walls: number }>();
/** (the Properties readout listens for a layout's end) */
const laidOut = new Set<() => void>();
let laidVersion = 0;
const useLaidOut = () => useSyncExternalStore((f) => { laidOut.add(f); return () => laidOut.delete(f); }, () => laidVersion);

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isSettlement(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'settlement', subject: { settlement: e.id }, specificity: MENU_HIT.BODY - 3, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}
const editingIt = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && isSettlement(e) && s.selectedIds.length === 1 ? e : null;
};

// ------------------------------------------------------------------ properties
function SettlementProps({ entity: e }: { entity: EntityBase }) {
  useLaidOut();
  const d = e.data, plot = d.plot as [number, number], fl = d.floors as [number, number], c = lastCount.get(e.id);
  const setStyle = (k: string) => {
    const st = STYLES[k], s = useEditor.getState();
    s.pushHistory('Settlement style');
    s.updateEntity(e.id, { data: { ...s.entities[e.id].data, style: k, plot: [...st.plot], lane: st.lane, built: st.built, floors: [...st.floors], walls: st.walls } });
  };
  return (
    <>
      <Section title="Settlement">
        <Row label="Area">{(areaOf(ringOf(e)) / 1e4).toFixed(2)} ha{c ? `, ${c.buildings} buildings, ${c.walls} walls` : ''}</Row>
        <Select label="Pattern" value={String(d.style)} options={Object.entries(STYLES).map(([k, s]) => ({ value: k, label: s.name }))} onChange={setStyle} />
        <HistorySlider label="Plot width (m)" history="Plot size" value={plot[0]} min={8} max={60} step={0.5} onChange={(v) => setData(e.id, 'plot', [v, plot[1]])} />
        <HistorySlider label="Plot depth (m)" history="Plot size" value={plot[1]} min={8} max={60} step={0.5} onChange={(v) => setData(e.id, 'plot', [plot[0], v])} />
        <HistorySlider label="Lanes (m)" history="Lane width" value={Number(d.lane)} min={2} max={24} step={0.5} onChange={(v) => setData(e.id, 'lane', v)} />
        <HistorySlider label="Plots built" history="Plots built" value={Number(d.built)} min={0.1} max={1} step={0.01} onChange={(v) => setData(e.id, 'built', v)} />
        <HistorySlider label="Floors, fewest" history="Floors" value={fl[0]} min={1} max={12} step={1} onChange={(v) => setData(e.id, 'floors', [v, Math.max(v, fl[1])])} />
        <HistorySlider label="Floors, most" history="Floors" value={fl[1]} min={1} max={12} step={1} onChange={(v) => setData(e.id, 'floors', [Math.min(v, fl[0]), v])} />
        <Toggle label="Compound walls (High, Ultra)" value={!!d.walls} onChange={(v) => setDataStep(e.id, 'walls', v, 'Settlement walls')} />
        <HistorySlider label="Lanes' direction (°)" history="Lane direction" value={d.angle === null || d.angle === undefined ? Math.round((longestSide(ringOf(e)) * 180) / Math.PI) : Math.round((Number(d.angle) * 180) / Math.PI)} min={-180} max={180} step={1}
          onChange={(v) => setData(e.id, 'angle', (v * Math.PI) / 180)} />
        <div className="btn-row">
          <Btn onClick={() => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Lay out again')}>Lay out again</Btn>
          {d.angle !== null && d.angle !== undefined ? <Btn onClick={() => setDataStep(e.id, 'angle', null, 'Lane direction')}>Lanes along its longest side</Btn> : null}
        </div>
      </Section>
      <Note>Each plot fronts a lane; plots on water, on the city's buildings or on a road are left empty. The buildings are built like the city's (in the block's mesh: no draw added), the walls on High and Ultra. They are the settlement's: a change lays them out again. Drag a round handle to reshape the outline.</Note>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function settlementsModule(): AccraModule {
  return {
    id: 'settlements',
    title: 'Settlements',
    kind: 'settlement',
    seed() {
      const saved = host().worldEdits.data.settlements ?? [];
      return [groupEntity(), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'settlement', parentId: GROUP, visible: !r.hidden,
        position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]],
        data: { settlement: true, ring: r.ring, style: r.style, plot: r.plot, lane: r.lane, built: r.built, floors: r.floors, walls: r.walls, seed: r.seed, angle: r.angle } }))];
    },
    apply(e, prev) {
      if (!isSettlement(e)) return;
      const fresh = !prev && !host().worldEdits.data.settlements?.some((r) => r.id === e.id);
      if (fresh || (prev && (prev.data !== e.data || prev.visible !== e.visible))) {
        // (a slider drag lays it out a few times a second at most)
        clearTimeout(timers.get(e.id));
        timers.set(e.id, setTimeout(() => { const cur = useEditor.getState().entities[e.id]; void write(cur ?? null, e.id).catch((err: unknown) => console.warn('settlement', err)); }, fresh ? 0 : 250));
      }
    },
    removed(e) { if (isSettlement(e)) void write(null, e.id).catch((err: unknown) => console.warn('settlement', err)); },
    save() {
      const list: SettlementRec[] = Object.values(useEditor.getState().entities).filter(isSettlement).map(recOf);
      const w = host().worldEdits.data;
      if (list.length) w.settlements = list; else delete w.settlements;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isSettlement(e) || parent?.id === GROUP,
    gizmo: () => null,
    // (its outline and nodes are drawn: no box round it as well)
    ownOutline: (e) => isSettlement(e),
    pressAt(probe) {
      const e = editingIt();
      return e ? handlePress(probe, ringOf(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape settlement') : null;
    },
    doubleClickAt(probe) {
      const e = editingIt();
      return e ? handleDouble(probe, ringOf(e), true, (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape settlement') : false;
    },
    bounds(e, out) {
      if (!isSettlement(e)) return false;
      const t = host().terrain, b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 3, -b[3]);
      out.max.set(b[2], out.min.y + 20, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isSettlement(e) ? <SettlementProps entity={e} /> : null),
  };
}
const timers = new Map<string, ReturnType<typeof setTimeout>>();
