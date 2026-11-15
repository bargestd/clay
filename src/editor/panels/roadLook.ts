// A drawn road's look in its Properties and the Roads tab (src/editor/panels/roads.tsx; Kobina, 22 Oct 2026: the
// drawn roads in the city's materials, "expanding on the roads properties panel to make these roads come to life"):
// what the carriageway is made of and how it has aged, its paint, its details, its median's island; and a car park's
// surface. The model is src/roads/look.ts (`data.look`); the worker meshes it (src/roads/cityMesh.ts). Choosing a
// material also sets Clay's surface (its slab joints on concrete), so the two never disagree.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { resolveRoadProfile } from '../vendor/roads/roadClasses';
import { readRoadFurniture } from '../vendor/roads/three/furnitureConfig';
import { host } from '../host';
import { button, note, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import {
  CLAY_SURFACE, MATERIAL_LABELS, MEDIAN_FILLS, MEDIAN_LABELS, PATTERN_LABELS, PAVER_PATTERNS, PAVER_SCHEMES, ROAD_MATERIALS, SCHEME_LABELS, isSealed, lookOf,
  type MedianFill, type PaverLook, type PaverPattern, type PaverScheme, type RoadLook, type RoadMaterial,
} from '../../roads/look';

const MATERIAL_OPTIONS = ROAD_MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABELS[m] }));
const SHOULDER_OPTIONS = [{ value: 'same', label: 'As the road' }, ...MATERIAL_OPTIONS];
const PATTERN_OPTIONS = PAVER_PATTERNS.map((p) => ({ value: p, label: PATTERN_LABELS[p] }));
const SCHEME_OPTIONS = PAVER_SCHEMES.map((p) => ({ value: p, label: SCHEME_LABELS[p] }));
const MEDIAN_OPTIONS = MEDIAN_FILLS.map((m) => ({ value: m, label: MEDIAN_LABELS[m] }));
const LINE_OPTIONS = [{ value: 'class', label: "As the road's class" }, { value: 'white', label: 'All white' }];

/** a change to the road's look (`label`: an undo step; null: a slider's drag, which opens its own) */
function writeLook(e: EntityBase, patch: Partial<RoadLook>, label: string | null): void {
  const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
  const look = { ...((cur.data.look as Record<string, unknown> | undefined) ?? {}), ...patch };
  // (a material sets Clay's surface with it: concrete's slab joints come from Clay)
  const surface = patch.material ? { surface: CLAY_SURFACE[patch.material] } : {};
  if (label) s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, ...surface, look } });
}

/** a block paving's pattern, colours and tone (a paved road, a footway, a median) */
export function paverItems(p: PaverLook, set: (p: Partial<PaverLook>, label: string | null) => void, what: string): Items {
  return [
    select('Pattern', p.pattern, PATTERN_OPTIONS, (v) => set({ pattern: v as PaverPattern }, `${what} pattern`)),
    select('Colours', p.scheme, SCHEME_OPTIONS, (v) => set({ scheme: v as PaverScheme }, `${what} colours`)),
    slider('Tone', p.tone, [0, 1, 0.05], (v) => set({ tone: v }, null), { history: `${what} tone` }),
  ];
}

/** the road's look: a section of the road's band */
export function roadLookItems(e: EntityBase): Items {
  const look = lookOf(e.id, e.data), profile = resolveRoadProfile(e.data), f = readRoadFurniture(e.data);
  const set = (p: Partial<RoadLook>, label: string | null) => writeLook(e, p, label);
  const sealed = isSealed(look.material), q = host().q;
  return [
    !q.drawnLook && note("This preset draws the drawn roads in Clay's colours: the look below shows where the city's materials are on.", { tone: 'warn' }),
    select('Material', look.material, MATERIAL_OPTIONS, (v) => set({ material: v as RoadMaterial }, 'Road material')),
    look.material === 'pavers' && sub('Block paving', paverItems(look.pavers, (p, label) => set({ pavers: { ...look.pavers, ...p } }, label), 'Paving')),
    profile.shoulderWidth > 0 && select('Shoulders', look.shoulder, SHOULDER_OPTIONS, (v) => set({ shoulder: v as RoadLook['shoulder'] }, 'Shoulders')),
    slider('Wear', look.wear, [0, 1, 0.05], (v) => set({ wear: v }, null), { history: 'Road wear', hint: 'New (0) to neglected (1): stretches, cracks, patches, potholes' }),
    slider('Traffic', look.traffic, [0, 1, 0.05], (v) => set({ traffic: v }, null), { history: 'Road traffic', hint: 'Wheel paths polished, oil down the lanes' }),
    q.roadWear === 0 && note('Cracks, wheel paths and oil are drawn on High and Ultra; this preset draws the wear as patches and potholes.', { inline: true }),
    sub('Paint', [
      slider('Condition', look.paint, [0, 1, 0.05], (v) => set({ paint: v }, null), { history: 'Road paint', hint: 'Nearly gone (0) to fresh (1)' }),
      select('Line colours', look.lines, LINE_OPTIONS, (v) => set({ lines: v as RoadLook['lines'] }, 'Line colours')),
    ]),
    sub('Details', [
      sealed && toggle('Gully grates', look.grates, (v) => set({ grates: v }, `Gully grates ${v ? 'on' : 'off'}`), { hint: 'In front of the kerbs, every 26 m or so' }),
      sealed && toggle('Manholes', look.manholes, (v) => set({ manholes: v }, `Manholes ${v ? 'on' : 'off'}`)),
      slider('Dust', look.dustAmount, [0, 2, 0.125], (v) => set({ dustAmount: v }, null), { history: 'Road dust', hint: 'Laterite dust over the road and against its edges: 0 none, 1 as the city\'s roads, 2 twice (drawn by the road-wear shader on High and Ultra)' }),
      toggle('Edge dust', look.dust, (v) => set({ dust: v }, `Edge dust ${v ? 'on' : 'off'}`), { hint: 'Dust drifted against the kerbs and edges, and spilled where no kerb meets the road' }),
      !sealed && toggle('Wheel ruts', look.ruts, (v) => set({ ruts: v }, `Wheel ruts ${v ? 'on' : 'off'}`)),
    ]),
    f.median && profile.medianWidth > 0 && select('Median island', look.median, MEDIAN_OPTIONS, (v) => set({ median: v as MedianFill }, 'Median island')),
    sub('Variation', [
      slider('Pattern', look.seed, [0, 255, 1], (v) => set({ seed: Math.round(v) }, null), { history: 'Road variation', hint: 'Another layout of stretches, cracks, patches and grates' }),
      button('↻ Another', () => set({ seed: (look.seed + 1 + Math.floor(Math.random() * 254)) % 256 }, 'Road variation')),
    ]),
  ];
}

/** a car park's surface and wear */
export function carParkLookItems(e: EntityBase): Items {
  const look = lookOf(e.id, e.data);
  const set = (p: Partial<RoadLook>, label: string | null) => writeLook(e, p, label);
  return [
    select('Surface', look.material, MATERIAL_OPTIONS, (v) => set({ material: v as RoadMaterial }, 'Car park surface')),
    look.material === 'pavers' && sub('Block paving', paverItems(look.pavers, (p, label) => set({ pavers: { ...look.pavers, ...p } }, label), 'Paving')),
    slider('Wear', look.wear, [0, 1, 0.05], (v) => set({ wear: v }, null), { history: 'Car park wear' }),
    slider('Paint', look.paint, [0, 1, 0.05], (v) => set({ paint: v }, null), { history: 'Car park paint' }),
  ];
}

/** the road's look as a section (the road's band, after its shape) */
export const roadLookSection = (e: EntityBase): Items => [section('Look', roadLookItems(e))];
