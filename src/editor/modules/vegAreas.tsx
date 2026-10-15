// Planted areas (Clay's vegetation layer, made in the game's vegetation): an outline drawn on the ground (Plant Area tool:
// click round it, Enter closes it) filled with trees and shrubs at a density, in a mix of the city's species and a
// range of sizes, kept off water, buildings and roads; optionally the pipeline's own plants inside taken out first (a
// park laid out new). The plants are not stored: each block the area covers keeps where it may plant (a mask of 5 m
// cells, worked out here from the ground classes and the editor's road index) and the planting's numbers, and the
// generation workers scatter them with the block's other plants (src/gen/worldEditsPlants.ts), drawn by the vegetation
// like any other plant (no draw added, thinned on lighter presets as the city's are). Saved in world.json `vegAreas`
// (the rows) and `blocks[...].plants.areas` (what the workers read). An area in a block the pipeline left without plants
// shows after a reload (the vegetation's sites are fixed at start).
import type { EntityBase } from '@sculptor/core/types';
import type { MenuHitCandidate, MenuProbe } from '@sculptor/core/contextMenu';
import { MENU_HIT } from '@sculptor/core/contextMenu';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { Btn, Section, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule } from '../accra';
import { host } from '../host';
import { regenBlock } from '../regen';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { addDrawTool, addOutlineOwner, areaOf, bboxOf, handleDouble, handlePress, inside, type Pt } from '../draw';
import { roadIndex } from './cityRoads';
import { SPECIES_NAMES } from '../ext/plants/module';
import { VEG_MASK_N, type VegArea, type VegAreaRec } from '../../data/worldEdits';

const GROUP = 'g:vegareas';
const isArea = (e: EntityBase) => e.kind === 'vegetation' && e.data.area === true;
/** the city's own mix (street, park, umbrella, small, casuarina, shrub, palm), the Paint Plants brush's */
const CITY_MIX = [0.3, 0.2, 0.1, 0.2, 0.05, 0.1, 0.05];
const PRESETS: { name: string; mix: number[]; density: number; k: [number, number] }[] = [
  { name: 'City mix', mix: CITY_MIX, density: 120, k: [16, 22] },
  { name: 'Palm grove', mix: [0, 0, 0, 0, 0, 0.1, 0.9], density: 90, k: [18, 24] },
  { name: 'Woodland', mix: [0.1, 0.45, 0.2, 0.15, 0.05, 0.05, 0], density: 220, k: [18, 26] },
  { name: 'Mango orchard', mix: [0, 0, 0, 1, 0, 0, 0], density: 110, k: [17, 21] },
  { name: 'Shrubs', mix: [0, 0, 0, 0, 0, 1, 0], density: 400, k: [12, 16] },
  { name: 'Casuarina windbreak', mix: [0, 0, 0, 0, 1, 0, 0], density: 300, k: [20, 25] },
];
const ringOf = (e: EntityBase) => (e.data.ring as Pt[] | undefined) ?? [];

function groupEntity(): EntityBase { return entity({ id: GROUP, name: 'Planted areas', kind: 'group', data: { undeletable: true } }); }

function addArea(ring: Pt[]): void {
  const s = useEditor.getState(), id = nextId('veg'), p = PRESETS[0];
  const n = Object.values(s.entities).filter(isArea).length + 1;
  const e = entity({ id, name: `Planted area ${n}`, kind: 'vegetation', parentId: GROUP, position: [ring[0][0], host().terrain.heightAt(...ring[0]), -ring[0][1]],
    data: { area: true, ring, mix: [...p.mix], density: p.density, k: [...p.k], seed: Math.floor(Math.random() * 1e6), clear: false } });
  s.addEntities(s.entities[GROUP] ? [e] : [groupEntity(), e], [id], 'Plant area');
}
addDrawTool({ id: 'place.vegetation', closed: true, noun: 'planted area', done: addArea });
addOutlineOwner((e) => (isArea(e) ? ringOf(e) : null));

// ------------------------------------------------------------------ into the blocks
/** where the area may plant in a block: inside, off water, buildings (a cell a quarter covered) and roads */
function maskFor(ring: Pt[], ci: number, cj: number): Uint8Array | null {
  const h = host(), f = h.frame, c = f.chunk / VEG_MASK_N, x0 = f.detail[0] + ci * f.chunk, y0 = f.detail[1] + cj * f.chunk;
  const bits = new Uint8Array((VEG_MASK_N * VEG_MASK_N) >> 3);
  let any = false;
  for (let j = 0; j < VEG_MASK_N; j++) for (let i = 0; i < VEG_MASK_N; i++) {
    const x = x0 + (i + 0.5) * c, y = y0 + (j + 0.5) * c;
    if (!inside(x, y, ring)) continue;
    const g = h.groundClassAt(x, y);
    if (g !== null && ((g & 15) === 9 || g >> 4 >= 4)) continue;
    if (roadIndex.loaded && roadIndex.nearest(x, y, 1.5)) continue;
    const o = j * VEG_MASK_N + i;
    bits[o >> 3] |= 1 << (o & 7);
    any = true;
  }
  return any ? bits : null;
}

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

/** the blocks an area's outline covers */
function blocksOf(ring: Pt[]): string[] {
  const f = host().frame, b = bboxOf(ring, 0), out: string[] = [];
  for (let cj = Math.floor((b[1] - f.detail[1]) / f.chunk); cj <= Math.floor((b[3] - f.detail[1]) / f.chunk); cj++) {
    for (let ci = Math.floor((b[0] - f.detail[0]) / f.chunk); ci <= Math.floor((b[2] - f.detail[0]) / f.chunk); ci++) {
      if (ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY) out.push(`${ci},${cj}`);
    }
  }
  return out;
}

/** the area into the blocks' edits (out of those it left), and their plants made again */
async function write(e: EntityBase | null, id: string): Promise<void> {
  if (e && !roadIndex.loaded) await roadIndex.load().catch(() => {});
  const blocks = host().worldEdits.data.blocks, touched = new Set<string>();
  for (const [k, b] of Object.entries(blocks)) {
    const l = b.plants?.areas;
    if (!l?.some((a) => a.id === id)) continue;
    b.plants!.areas = l.filter((a) => a.id !== id);
    if (!b.plants!.areas.length) delete b.plants!.areas;
    if (!Object.keys(b.plants!).length) delete b.plants;
    if (!Object.keys(b).length) delete blocks[k];
    touched.add(k);
  }
  if (e && shown(e)) {
    const d = e.data, ring = ringOf(e);
    for (const k of blocksOf(ring)) {
      const [ci, cj] = k.split(',').map(Number), m = maskFor(ring, ci, cj);
      if (!m) continue;
      const a: VegArea = { id, mask: b64(m), mix: (d.mix as number[]).map((v) => +v.toFixed(3)), density: Number(d.density), k: d.k as [number, number], seed: Number(d.seed), ...(d.clear ? { clear: true } : {}) };
      const b = (blocks[k] ??= {}), p = (b.plants ??= {});
      (p.areas ??= []).push(a);
      touched.add(k);
    }
  }
  for (const k of touched) regenBlock(k, ['veg']);
}

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  const g = groundPointUnder(probe.ray);
  if (!g) return null;
  const x = g.x, y = -g.z, s = useEditor.getState();
  for (const e of Object.values(s.entities)) {
    if (isArea(e) && shown(e) && inside(x, y, ringOf(e))) return { entityId: e.id, kind: 'vegetation', subject: { area: e.id }, specificity: MENU_HIT.BODY - 2, distance: probe.ray.origin.distanceTo(g) + 0.5 };
  }
  return null;
}
const editingArea = (): EntityBase | null => {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  return s.editing && e && isArea(e) && s.selectedIds.length === 1 ? e : null;
};

// ------------------------------------------------------------------ properties
function AreaProps({ entity: e }: { entity: EntityBase }) {
  const d = e.data, mix = d.mix as number[], k = d.k as [number, number], ring = ringOf(e), ha = areaOf(ring) / 1e4;
  return (
    <>
      <Section title="Planted area">
        <Row label="Area">{ha.toFixed(2)} ha, about {Math.round(ha * Number(d.density) * 0.8)} plants</Row>
        <div className="btn-row">{PRESETS.map((p) => <Btn key={p.name} onClick={() => { const st = useEditor.getState(); st.pushHistory('Planting'); st.updateEntity(e.id, { data: { ...st.entities[e.id].data, mix: [...p.mix], density: p.density, k: [...p.k] } }); }}>{p.name}</Btn>)}</div>
        <HistorySlider label="Plants a hectare" history="Planting density" value={Number(d.density)} min={10} max={1200} step={10} onChange={(v) => setData(e.id, 'density', v)} />
        <HistorySlider label="Smallest (size class)" history="Planting size" value={k[0]} min={8} max={31} step={1} onChange={(v) => setData(e.id, 'k', [Math.min(v, k[1]), k[1]])} />
        <HistorySlider label="Largest (size class)" history="Planting size" value={k[1]} min={8} max={31} step={1} onChange={(v) => setData(e.id, 'k', [k[0], Math.max(v, k[0])])} />
        <Toggle label="Take out what grows there first" value={!!d.clear} onChange={(v) => setDataStep(e.id, 'clear', v, 'Planting')} />
        <Btn onClick={() => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Planting')}>Scatter again</Btn>
      </Section>
      <Section title="Species">
        {SPECIES_NAMES.map((n, i) => (
          <HistorySlider key={n} label={n} history="Planting mix" value={mix[i] ?? 0} min={0} max={1} step={0.05}
            onChange={(v) => { const m = [...mix]; m[i] = v; setData(e.id, 'mix', m); }} />
        ))}
      </Section>
      <Note>Scattered by the vegetation as the city's own plants are, kept off water, buildings and roads; on lighter presets thinned as theirs are. Drag a round handle to reshape the outline; a double-click on it adds one, on a handle removes it.</Note>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function vegAreasModule(): AccraModule {
  return {
    id: 'vegareas',
    title: 'Planted areas',
    kind: 'vegetation',
    seed() {
      const saved = host().worldEdits.data.vegAreas ?? [];
      return [groupEntity(), ...saved.map((r) => entity({ id: r.id, name: r.name, kind: 'vegetation', parentId: GROUP, visible: !r.hidden,
        position: [r.ring[0][0], host().terrain.heightAt(...r.ring[0]), -r.ring[0][1]],
        data: { area: true, ring: r.ring, mix: r.mix, density: r.density, k: r.k, seed: r.seed, clear: !!r.clear } }))];
    },
    apply(e, prev) {
      if (!isArea(e)) return;
      const same = prev && prev.data === e.data && prev.visible === e.visible;
      if (!same && prev !== undefined) void write(e, e.id);
      else if (!prev && !host().worldEdits.data.vegAreas?.some((r) => r.id === e.id)) void write(e, e.id);
    },
    removed(e) {
      if (!isArea(e)) return;
      void write(null, e.id);
    },
    save() {
      const list: VegAreaRec[] = Object.values(useEditor.getState().entities).filter(isArea).map((e) => ({
        id: e.id, name: e.name, ring: ringOf(e), mix: e.data.mix as number[], density: Number(e.data.density), k: e.data.k as [number, number],
        seed: Number(e.data.seed), ...(e.data.clear ? { clear: true } : {}), ...(!e.visible ? { hidden: true } : {}),
      }));
      const d = host().worldEdits.data;
      if (list.length) d.vegAreas = list; else delete d.vegAreas;
    },
    duplicable: () => false,
    canReparent: (e, parent) => !isArea(e) || parent?.id === GROUP,
    gizmo: () => null,
    pressAt(probe) {
      const e = editingArea();
      return e ? handlePress(probe, ringOf(e), (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape planted area') : null;
    },
    doubleClickAt(probe) {
      const e = editingArea();
      return e ? handleDouble(probe, ringOf(e), true, (q) => useEditor.getState().updateEntity(e.id, { data: { ...useEditor.getState().entities[e.id].data, ring: q } }), 'Reshape planted area') : false;
    },
    bounds(e, out) {
      if (!isArea(e)) return false;
      const t = host().terrain, b = bboxOf(ringOf(e), 5);
      out.min.set(b[0], t.heightAt((b[0] + b[2]) / 2, (b[1] + b[3]) / 2) - 3, -b[3]);
      out.max.set(b[2], out.min.y + 25, -b[1]);
      return true;
    },
    contextMenu: { hitTest, provider: () => null },
    PropertiesComponent: ({ entity: e }) => (isArea(e) ? <AreaProps entity={e} /> : null),
  };
}

