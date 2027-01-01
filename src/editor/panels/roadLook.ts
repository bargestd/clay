// A road's look in its Properties: the Surface tab and the Markings tab's paint of every road (src/editor/panels/
// roadTabs.ts), the city's, the drawn and the bridges' (Kobina, 18 Dec 2026: the same settings everywhere). It was made
// for the drawn roads (src/editor/panels/roads.tsx; Kobina, 22 Oct 2026: the
// drawn roads in the city's materials, "expanding on the roads properties panel to make these roads come to life"):
// what the carriageway is made of and how it has aged, its paint, its details, its median's island; and a car park's
// surface. The model is src/roads/look.ts (`data.look`); the worker meshes it (src/roads/cityMesh.ts). Choosing a
// material also sets Clay's surface (its slab joints on concrete), so the two never disagree.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, note, section, select, slider, sub, toggle, type Item, type Items } from '../ui/panel/items';
import {
  CLAY_SURFACE, MATERIAL_LABELS, MEDIAN_FILLS, MEDIAN_LABELS, PATTERN_LABELS, PAVER_PATTERNS, PAVER_SCHEMES, ROAD_MATERIALS, SCHEME_LABELS, isSealed, lookOf,
  type MedianFill, type PaverLook, type PaverPattern, type PaverScheme, type RoadLook, type RoadMaterial,
} from '../../roads/look';

const MATERIAL_OPTIONS = ROAD_MATERIALS.map((m) => ({ value: m, label: MATERIAL_LABELS[m] }));
const SHOULDER_OPTIONS = [{ value: 'same', label: 'As the road' }, ...MATERIAL_OPTIONS];
const PATTERN_OPTIONS = PAVER_PATTERNS.map((p) => ({ value: p, label: PATTERN_LABELS[p] }));
const SCHEME_OPTIONS = PAVER_SCHEMES.map((p) => ({ value: p, label: SCHEME_LABELS[p] }));
const MEDIAN_OPTIONS = MEDIAN_FILLS.map((m) => ({ value: m, label: MEDIAN_LABELS[m] }));
const PLAIN_LINES = [{ value: 'white', label: 'All white' }, { value: 'class', label: 'Yellow in the middle' }];
const LINE_OPTIONS = [{ value: 'class', label: "As the road's class" }, { value: 'white', label: 'All white' }];

/** a change to the road's look (`label`: an undo step; null: a slider's drag, which opens its own) */
function writeLook(e: EntityBase, patch: Partial<RoadLook>, label: string | null, clay = true): void {
  const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
  const look = { ...((cur.data.look as Record<string, unknown> | undefined) ?? {}), ...patch };
  // (a material sets Clay's surface with it: concrete's slab joints come from Clay)
  const surface = clay && patch.material ? { surface: CLAY_SURFACE[patch.material] } : {};
  if (label) s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, ...surface, look } });
}

/** nothing set on the road: its look is the one it starts from */
function resetLook(e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
  const { look: _l, surface: _s, ...data } = cur.data;
  s.pushHistory('Road look reset');
  s.updateEntity(e.id, { data });
}

/** a block paving's pattern, colours and tone (a paved road, a footway, a median) */
export function paverItems(p: PaverLook, set: (p: Partial<PaverLook>, label: string | null) => void, what: string): Items {
  return [
    select('Pattern', p.pattern, PATTERN_OPTIONS, (v) => set({ pattern: v as PaverPattern }, `${what} pattern`)),
    select('Colours', p.scheme, SCHEME_OPTIONS, (v) => set({ scheme: v as PaverScheme }, `${what} colours`)),
    slider('Tone', p.tone, [0, 1, 0.05], (v) => set({ tone: v }, null), { history: `${what} tone` }),
  ];
}

/** a road whose look is set: one of the city's, one drawn, a bridge's */
export interface LookModel {
  /** the look whole, as it is drawn now */
  look: RoadLook;
  /** what of it is set on this road itself (the rest is the city's, or the road's a bridge carries) */
  own: Partial<RoadLook>;
  set(p: Partial<RoadLook>, label: string | null): void;
  /** back to what it starts from */
  reset?: { label: string; title: string; run(): void };
  /** it has shoulders; a median between its carriageways */
  shoulder: boolean;
  median: boolean;
  /** the city's: what its shoulders and its median are is in its data, shown as built until they are set */
  built?: boolean;
  /** a project's own road: nothing said of the city's, and `worn` whether this preset draws the wear (none: the host's is asked) */
  plain?: { worn: boolean };
  /** items before the material's, and in the median's section */
  first?: Items;
  medianFirst?: Items;
}

const AS_BUILT = { value: '', label: 'As built' };

/** the Surface tab: what a road is made of and how it has aged */
export function surfaceItems(m: LookModel): Items {
  const { look, set } = m, sealed = isSealed(look.material), worn = m.plain ? m.plain.worn : host().q.roadWear > 0;
  const own = Object.keys(m.own).length;
  const shoulder = m.built ? m.own.shoulder ?? '' : look.shoulder, median = m.built ? m.own.median ?? '' : look.median;
  return [
    section('Material', [
      ...(m.first ?? []),
      select('Material', look.material, MATERIAL_OPTIONS, (v) => set({ material: v as RoadMaterial }, 'Road material')),
      look.material === 'pavers' && sub('Block paving', paverItems(look.pavers, (p, label) => set({ pavers: { ...look.pavers, ...p } }, label), 'Paving')),
      m.shoulder && select('Shoulders', shoulder, m.built ? [AS_BUILT, ...SHOULDER_OPTIONS] : SHOULDER_OPTIONS, (v) => set({ shoulder: (v || undefined) as RoadLook['shoulder'] }, 'Shoulders')),
      m.reset && own > 0 && button(`\u21ba ${m.reset.label}`, m.reset.run, { title: m.reset.title }),
    ], { key: 'material' }),
    section('Age and traffic', [
      slider('Wear', look.wear, [0, 1, 0.05], (v) => set({ wear: v }, null), { history: 'Road wear', hint: 'New (0) to neglected (1): stretches, cracks, patches, potholes' }),
      slider('Traffic', look.traffic, [0, 1, 0.05], (v) => set({ traffic: v }, null), { history: 'Road traffic', hint: 'Wheel paths polished, oil down the lanes' }),
      !worn && note('Cracks, wheel paths and oil are drawn on High and Ultra; this preset draws the wear as patches and potholes.', { inline: true }),
      slider('Pattern', look.seed, [0, 255, 1], (v) => set({ seed: Math.round(v) }, null), { history: 'Road variation', hint: 'Another layout of stretches, cracks, patches and grates' }),
      button('\u21bb Another pattern', () => set({ seed: (look.seed + 1 + Math.floor(Math.random() * 254)) % 256 }, 'Road variation')),
    ], { key: 'age' }),
    section('Dust and details', [
      slider('Dust', look.dustAmount, [0, 2, 0.125], (v) => set({ dustAmount: v }, null), { history: 'Road dust', hint: m.plain ? 'Dust over the road and against its edges, from none to thick (drawn on High and Ultra)' : 'Laterite dust over the road and against its edges: 0 none, 1 as the city\'s roads, 2 twice (drawn by the road-wear shader on High and Ultra)' }),
      toggle('Edge dust', look.dust, (v) => set({ dust: v }, `Edge dust ${v ? 'on' : 'off'}`), { hint: 'Dust drifted against the kerbs and edges, and spilled where no kerb meets the road' }),
      sealed && toggle('Gully grates', look.grates, (v) => set({ grates: v }, `Gully grates ${v ? 'on' : 'off'}`), { hint: 'In front of the kerbs, every 26 m or so' }),
      sealed && toggle('Manholes', look.manholes, (v) => set({ manholes: v }, `Manholes ${v ? 'on' : 'off'}`)),
      !sealed && toggle('Wheel ruts', look.ruts, (v) => set({ ruts: v }, `Wheel ruts ${v ? 'on' : 'off'}`)),
    ], { key: 'details' }),
    (m.median || (m.medianFirst?.some(Boolean) ?? false)) && section('Median', [
      ...(m.medianFirst ?? []),
      m.median && select('Island', median, m.built ? [AS_BUILT, ...MEDIAN_OPTIONS] : MEDIAN_OPTIONS, (v) => set({ median: (v || undefined) as MedianFill }, 'Median island')),
    ], { key: 'median' }),
  ];
}

/** the Markings tab's paint: how worn it is, and its colours */
export function paintSection(m: LookModel): Item {
  return section('Paint', [
    slider('Condition', m.look.paint, [0, 1, 0.05], (v) => m.set({ paint: v }, null), { history: 'Road paint', hint: 'Nearly gone (0) to fresh (1)' }),
    select('Line colours', m.look.lines, m.plain ? PLAIN_LINES : LINE_OPTIONS, (v) => m.set({ lines: v as RoadLook['lines'] }, 'Line colours'), { hint: m.plain ? 'All white, or the line between the two ways in yellow' : 'Ghana paints its roads white; a class may have a yellow centre line' }),
  ], { key: 'paint' });
}

/** a drawn road's look (its entity's `data.look`); a bridge's, over the look it starts from (`base`: src/bridges/road.ts
 *  baseLook) */
export function lookModel(e: EntityBase, o: Pick<LookModel, 'shoulder' | 'median'> & Partial<LookModel> & { base?: RoadLook }): LookModel {
  const { base, ...rest } = o;
  return {
    look: lookOf(e.id, e.data, base), own: (e.data.look as Partial<RoadLook> | undefined) ?? {},
    set: (p, label) => writeLook(e, p, label, !base),
    reset: {
      label: base ? 'As the road it carries' : 'As the city\'s roads',
      title: base ? 'Nothing set on the bridge: its road looks as the road off it does, and follows it' : 'Nothing set on this road: it looks as the city\'s own do',
      run: () => resetLook(e),
    },
    ...rest,
  };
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
