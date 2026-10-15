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
import { roadIndex } from './cityRoads';
import { CATEGORIES } from './placedBuildings';
import { hash32 } from '../../core/hash';
import type { BuildingPlace, SettlementRec, WallLine } from '../../data/worldEdits';

const GROUP = 'g:settlements';
const isSettlement = (e: EntityBase) => e.kind === 'settlement' && e.data.settlement === true;
const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

interface Style {
  name: string; plot: [number, number]; lane: number; built: number; floors: [number, number]; walls: boolean;
  /** the kinds of building (Place Building's categories), by weight */
  kinds: [string, number][];
  /** how much plots vary in width and turn (informal: much) */
  jitter: number; turn: number;
  /** the building in its plot: set back from the lane (m), its share of the plot's width and depth */
  setback: number; fillW: number; fillD: number;
}
export const STYLES: Record<string, Style> = {
  compound: { name: 'Compound houses (Nima, Jamestown)', plot: [17, 15], lane: 4, built: 0.94, floors: [1, 2], walls: false,
    kinds: [['compound', 6], ['bungalow', 1], ['unfinished', 1]], jitter: 0.25, turn: 0.06, setback: 0.8, fillW: 0.9, fillD: 0.86 },
  bungalow: { name: 'Bungalows behind walls (Dzorwulu, Tesano)', plot: [28, 30], lane: 8, built: 0.9, floors: [1, 1], walls: true,
    kinds: [['bungalow', 5], ['villa', 1]], jitter: 0.08, turn: 0, setback: 7, fillW: 0.5, fillD: 0.42 },
  villa: { name: 'Estate villas (East Legon)', plot: [36, 40], lane: 10, built: 0.85, floors: [2, 2], walls: true,
    kinds: [['villa', 1]], jitter: 0.05, turn: 0, setback: 9, fillW: 0.48, fillD: 0.36 },
  flats: { name: 'Blocks of flats (state housing)', plot: [40, 26], lane: 12, built: 1, floors: [3, 4], walls: false,
    kinds: [['flats', 1]], jitter: 0.03, turn: 0, setback: 5, fillW: 0.62, fillD: 0.48 },
  shops: { name: 'Shops with flats over them (a high street)', plot: [16, 18], lane: 14, built: 0.95, floors: [2, 4], walls: false,
    kinds: [['mixed', 5], ['unfinished', 1]], jitter: 0.12, turn: 0, setback: 0.5, fillW: 0.94, fillD: 0.7 },
  edge: { name: 'A growing edge (scattered, unfinished)', plot: [30, 30], lane: 6, built: 0.45, floors: [1, 2], walls: true,
    kinds: [['unfinished', 3], ['bungalow', 2], ['compound', 1]], jitter: 0.2, turn: 0.04, setback: 5, fillW: 0.5, fillD: 0.45 },
};

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Settlements', kind: 'group', data: { undeletable: true } }); }

/** the outline's longest side's direction (radians from east) */
function longestSide(ring: Pt[]): number {
  let best = 0, len = -1;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > len) { len = l; best = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  return best;
}

function addSettlement(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('settlement'), st = STYLES.compound;
  const n = Object.values(s.entities).filter(isSettlement).length + 1;
  const e = entity({ id, name: `Settlement ${n}`, kind: 'settlement', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { settlement: true, ring, style: 'compound', plot: [...st.plot], lane: st.lane, built: st.built, floors: [...st.floors], walls: st.walls, seed: Math.floor(Math.random() * 1e6), angle: null } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Lay out settlement');
}
addDrawTool({ id: 'place.settlement', closed: true, noun: 'settlement', done: addSettlement });
addOutlineOwner((e) => (isSettlement(e) ? ringOf(e) : null));

// ------------------------------------------------------------------ the layout
const blockOf = (x: number, y: number): string | null => {
  const f = host().frame, ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};

/** whether the ground at a point is free to build on: not water, not a cell a quarter covered by the city's buildings,
 *  not a road */
function free(x: number, y: number): boolean {
  const g = host().groundClassAt(x, y);
  if (g !== null && ((g & 15) === 9 || g >> 4 >= 4)) return false;
  return !(roadIndex.loaded && roadIndex.nearest(x, y, 0.5));
}

/** the settlement's buildings and walls, laid out from its numbers */
export function layout(e: EntityBase): { buildings: BuildingPlace[]; walls: WallLine[] } {
  const d = e.data, ring = ringOf(e), st = STYLES[String(d.style)] ?? STYLES.compound;
  const [W, D] = d.plot as [number, number], L = Number(d.lane), built = Number(d.built), [f0, f1] = d.floors as [number, number];
  const seed = Number(d.seed), th = d.angle === null || d.angle === undefined ? longestSide(ring) : Number(d.angle);
  const ux = Math.cos(th), uy = Math.sin(th), vx = -uy, vy = ux;
  const toW = (u: number, v: number): Pt => [u * ux + v * vx, u * uy + v * vy];
  // the outline in the lanes' frame
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, y] of ring) { const u = x * ux + y * uy, v = x * vx + y * vy; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const P = L + 2 * D, buildings: BuildingPlace[] = [], walls: WallLine[] = [];
  const weights = st.kinds.reduce((a, [, w]) => a + w, 0);
  let n = 0;
  for (let row = 0, vb = v0; vb + L + D <= v1 + D; row++, vb += P) {
    for (const side of [0, 1] as const) {
      // plots of the row's two sides: side 0 fronts the lane below it, side 1 the lane above it (the next row's)
      const pv0 = vb + L + side * D, pv1 = pv0 + D;
      for (let col = 0, ub = u0; ub < u1; col++) {
        const h = hash32((Math.imul(row + 1, 73856093) ^ Math.imul(col * 2 + side + 1, 19349663) ^ Math.imul(seed + 1, 83492791)) >>> 0);
        const w = W * (1 + st.jitter * (((h & 255) / 255) * 2 - 1));
        const pu0 = ub, pu1 = ub + w;
        ub += w;
        const corners = [toW(pu0, pv0), toW(pu1, pv0), toW(pu1, pv1), toW(pu0, pv1)];
        if (!corners.every(([x, y]) => inside(x, y, ring))) continue;
        const [cx, cy] = toW((pu0 + pu1) / 2, (pv0 + pv1) / 2);
        if (!free(cx, cy) || !corners.every(([x, y]) => free(x + (cx - x) * 0.2, y + (cy - y) * 0.2))) continue;
        const h2 = hash32(h ^ 0x9e3779b9);
        if ((h2 & 1023) / 1024 >= built) continue;
        // the building: set back from its lane, its share of the plot
        let r = ((h2 >>> 10) & 1023) / 1024 * weights, kind = st.kinds[0][0];
        for (const [k, wgt] of st.kinds) { r -= wgt; if (r < 0) { kind = k; break; } }
        const c = CATEGORIES[kind] ?? CATEGORIES.compound;
        const bw = Math.max(5, w * st.fillW), bd = Math.max(5, D * st.fillD);
        const front = side === 0 ? pv0 : pv1, back = side === 0 ? 1 : -1;
        const bv = front + back * (st.setback + bd / 2);
        const [bx, by] = toW((pu0 + pu1) / 2, bv);
        const id = `${e.id}~${n++}`;
        const floors = f0 + ((h2 >>> 20) % (Math.max(f0, f1) - f0 + 1));
        const b: BuildingPlace = { id, category: kind, x: +bx.toFixed(2), y: +by.toFixed(2), w: +bw.toFixed(2), d: +bd.toFixed(2),
          turn: +(th + (side ? Math.PI : 0) + st.turn * ((((h2 >>> 24) & 255) / 255) * 2 - 1)).toFixed(4), floors, typ: c.typ, settlement: e.id };
        if (c.roof) b.roof = c.roof;
        if (c.roofMat) b.roofMat = c.roofMat;
        if (c.ctx !== undefined) b.ctx = c.ctx;
        buildings.push(b);
        // its compound wall: round the plot, a gate on the lane
        if (d.walls) {
          const ins = 0.15, a0 = pu0 + ins, a1 = pu1 - ins, b0 = pv0 + ins, b1 = pv1 - ins, mid = (a0 + a1) / 2, gate = 1.6;
          const fv = side === 0 ? b0 : b1, bv2 = side === 0 ? b1 : b0;
          const pts: Pt[] = [toW(mid + gate, fv), toW(a1, fv), toW(a1, bv2), toW(a0, bv2), toW(a0, fv), toW(mid - gate, fv)];
          walls.push({ id: `${e.id}~w${n}`, pts: pts.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)] as Pt), h: 2.2, mat: (h2 >>> 8) & 1 ? 1 : 0, settlement: e.id });
        }
      }
    }
  }
  return { buildings, walls };
}

/** the settlement's buildings and walls into the blocks (out of where they were), and the blocks built again */
async function write(e: EntityBase | null, id: string): Promise<number> {
  if (e && !roadIndex.loaded) await roadIndex.load().catch(() => {});
  const blocks = host().worldEdits.data.blocks, touched = new Set<string>();
  for (const [k, b] of Object.entries(blocks)) {
    if (b.placed?.some((p) => p.settlement === id)) { b.placed = b.placed.filter((p) => p.settlement !== id); if (!b.placed.length) delete b.placed; touched.add(k); }
    const wa = b.walls?.added;
    if (wa?.some((w) => w.settlement === id)) { b.walls!.added = wa.filter((w) => w.settlement !== id); if (!b.walls!.added.length) delete b.walls!.added; if (!Object.keys(b.walls!).length) delete b.walls; touched.add(k); }
    if (!Object.keys(b).length) delete blocks[k];
  }
  let count = 0;
  if (e && shown(e)) {
    const { buildings, walls } = layout(e);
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
        timers.set(e.id, setTimeout(() => { const cur = useEditor.getState().entities[e.id]; void write(cur ?? null, e.id); }, fresh ? 0 : 250));
      }
    },
    removed(e) { if (isSettlement(e)) void write(null, e.id); },
    save() {
      const list: SettlementRec[] = Object.values(useEditor.getState().entities).filter(isSettlement).map((e) => {
        const d = e.data;
        return { id: e.id, name: e.name, ring: ringOf(e), style: String(d.style), plot: d.plot as [number, number], lane: Number(d.lane), built: Number(d.built),
          floors: d.floors as [number, number], walls: !!d.walls, seed: Number(d.seed), angle: d.angle === null || d.angle === undefined ? null : Number(d.angle), ...(!e.visible ? { hidden: true } : {}) };
      });
      const w = host().worldEdits.data;
      if (list.length) w.settlements = list; else delete w.settlements;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isSettlement(e) || parent?.id === GROUP,
    gizmo: () => null,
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
