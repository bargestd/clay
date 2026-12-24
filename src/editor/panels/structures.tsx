// A road structure's, a named area's and a picked street's Properties (their module: src/editor/modules/roads.tsx), as
// config (src/editor/ui/panel): a band titled with its name, its sections inside.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, group, note, row, section, select, slider, sub, tab, tabs, text, type Items } from '../ui/panel/items';
import { concreteData, concreteSection, type ConcreteOf } from '../ui/look/concreteItems';
import type { AreaEdit, FootbridgeSet, FootbridgeSite, FootbridgeStyle, FootbridgeWay, KitDeckEdit, StructureEdit } from '../../roads/types';
import { DESIGNS, footbridgeConcrete, footbridgeParams, onMap } from '../../roads/footbridge';
import { SURFACES, WAY_CLASS, surfaceOfMat } from '../../roads/ways';
import { pickedDeck, sidOf, structureEntity } from '../modules/roads';

// ------------------------------------------------------------------ road structures
const DESIGN_OPTIONS = Object.entries(DESIGNS).map(([value, d]) => ({ value, label: `${d.label} (${d.where})` }));
const RAIL_OPTIONS = [{ value: 'bars', label: 'Upright bars' }, { value: 'lines', label: 'Rails along' }, { value: 'mesh', label: 'Tall welded mesh' }];
const PIER_OPTIONS = [{ value: 'hammer', label: 'Concrete hammerhead' }, { value: 'round', label: 'Round concrete column' }, { value: 'vase', label: 'Pair of concrete vases' },
  { value: 'tower', label: 'Braced steel tower' }, { value: 'legs', label: 'Splayed steel legs' }, { value: 'box', label: 'Steel box columns' }];
const ENDS = [0, 1] as const;

/** a footbridge's concrete: its record's look over the one drawn from its id */
export const footbridgeLook = (e: EntityBase): ConcreteOf => concreteData(e, footbridgeConcrete(sidOf(e)), 'Footbridge');

/** a footbridge's pane, in tabs: what it is and its size; how people get up to it; its piers, rails and paint; its
 *  concrete. What is not set by hand (a dot by what is) is its design's own, or its site's on the map */
function footbridgePanel(e: EntityBase, site: FootbridgeSite, head: Items): Items {
  const d = e.data, sid = sidOf(e);
  const f = (d.footbridge ?? {}) as FootbridgeSet;
  const p = footbridgeParams(site, sid, { id: sid, style: d.style as FootbridgeStyle, deckH: (d.deckH as number | null) ?? undefined, footbridge: f } as StructureEdit);
  const design = DESIGNS[p.style];
  const dot = (k: keyof FootbridgeSet) => (f[k] === undefined ? '' : ' •');
  const next = (patch: Partial<FootbridgeSet>) => {
    const n = { ...f, ...patch };
    for (const k of Object.keys(n) as (keyof FootbridgeSet)[]) if (n[k] === undefined) delete n[k];
    return Object.keys(n).length ? n : null;
  };
  const drag = (k: keyof FootbridgeSet) => (v: number) => setData(e.id, 'footbridge', next({ [k]: v }));
  const step = (patch: Partial<FootbridgeSet>, label: string) => setDataStep(e.id, 'footbridge', next(patch), label);
  const way = (kind: 'stairs' | 'ramp', k: 0 | 1) => {
    const map = onMap(site, k, kind);
    const options = [map && { value: 'map', label: 'As on the map' }, { value: 'left', label: 'To the left' }, { value: 'right', label: 'To the right' }, { value: 'both', label: 'Both ways' },
      kind === 'stairs' && { value: 'out', label: 'Straight on' }, { value: 'none', label: 'None' }].filter(Boolean) as { value: string; label: string }[];
    return select(`${kind === 'stairs' ? 'Stairs' : 'Ramp'}${f[kind]?.[k] ? ' •' : ''}`, p[kind][k], options, (v) => {
      const both: [FootbridgeWay | null, FootbridgeWay | null] = [f[kind]?.[0] ?? null, f[kind]?.[1] ?? null];
      both[k] = v as FootbridgeWay;
      step({ [kind]: both }, kind === 'stairs' ? 'Footbridge stairs' : 'Footbridge ramp');
    }, { hint: kind === 'stairs' ? 'left and right are seen from the first end, looking over the road; a side a ramp leaves from sends its stairs the other way' : 'for wheelchairs: folded beside the road, a level rest every 10 m' });
  };
  const laid = p.ramp.some((r) => r === 'left' || r === 'right' || r === 'both');
  const own = { tone: 'selection' } as const;
  return [tabs('footbridge', [
    tab('general', 'General', [group(e.name, [
      section('Footbridge', head),
      section('Size', [
        slider(`Deck above the road (m)${d.deckH == null ? '' : ' •'}`, p.deckH, [4, 14, 0.1], (v) => setData(e.id, 'deckH', v), { key: 'deckH' }),
        slider(`Walkway width (m)${dot('width')}`, p.width, [1.8, 6, 0.1], drag('width'), { key: 'width', history: 'Walkway width' }),
        slider('Span ×', e.scale[0], [0.3, 4, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [v, e.scale[1], e.scale[2]] }), { history: 'Stretch' }),
        slider('Width ×', e.scale[2], [0.5, 3, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [e.scale[0], e.scale[1], v] }), { history: 'Stretch' }),
        note('Move (M) slides it, Turn (R) swings it about its middle, Stretch (S) lengthens the span or widens the walkway. The road decks under it give way where it stands.', { tone: 'tip' }),
      ]),
    ], { ...own, key: 'structure' })], { title: 'What it is, its design and its size' }),
    tab('access', 'Stairs & ramps', [group('Stairs and ramps', [
      ...ENDS.map((k) => section(k === 0 ? 'First end' : 'Other end', [way('stairs', k), way('ramp', k)], { key: `end:${k}` })),
      section('Sizes', [
        slider(`Stairs width (m)${dot('stairW')}`, p.stairW, [1.4, 5, 0.1], drag('stairW'), { key: 'stairW', history: 'Stairs width', hint: 'over 3.4 m they get a handrail down the middle' }),
        slider(`Ramp width (m)${dot('rampW')}`, p.rampW, [1.6, 4, 0.1], drag('rampW'), { key: 'rampW', history: 'Ramp width' }),
        laid && slider(`Ramp folds into${dot('legs')}`, p.legs, [1, 6, 1], drag('legs'), { key: 'legs', history: 'Ramp lengths', hint: 'how many lengths there and back; a ramp on the map keeps its own line' }),
        laid && slider(`Ramp slope (%)${dot('slope')}`, p.slope, [5, 12.5, 0.5], drag('slope'), { key: 'slope', history: 'Ramp slope', hint: '8 is the most a wheelchair ramp should have' }),
      ]),
      (f.stairs || f.ramp || f.stairW || f.rampW || f.legs || f.slope) && button('As its design and the map have them', () => step({ stairs: undefined, ramp: undefined, stairW: undefined, rampW: undefined, legs: undefined, slope: undefined }, 'Footbridge stairs and ramps')),
    ], { ...own, key: 'access' })], { title: 'How people get up to it: stairs and wheelchair ramps at each end' }),
    tab('structure', 'Piers & rails', [group('Piers and rails', [
      section('Structure', [
        select(`Piers${dot('pier')}`, p.pier, PIER_OPTIONS, (v) => step({ pier: v as FootbridgeSet['pier'] }, 'Footbridge piers')),
        select(`Rails${dot('rail')}`, p.rail, RAIL_OPTIONS, (v) => step({ rail: v as FootbridgeSet['rail'] }, 'Footbridge rails')),
        color(`${design.steel ? 'Steel paint' : 'Rail paint'}${dot('paint')}`, p.paint, (v) => step({ paint: v }, 'Footbridge paint')),
        (f.pier || f.rail || f.paint) && button('As its design has them', () => step({ pier: undefined, rail: undefined, paint: undefined }, 'Footbridge piers and rails')),
      ]),
    ], { ...own, key: 'steel' })], { title: 'What holds it up, its railings and its paint' }),
    tab('concrete', 'Concrete', [group('Concrete', [concreteSection(footbridgeLook(e), {
      title: 'Kind, age and weathering',
      hint: design.steel ? 'Its stairs, its ramps\' feet, its bases and piers; the walkway is laid in it too' : 'All of it but the rails',
    })], { ...own, key: 'concrete' })], { title: 'Its concrete: the kind, its age, weathering, algae and damage' }),
  ])];
}

const BUILT_AS_OPTIONS = [{ value: 'span', label: 'Span on piers' }, { value: 'wall', label: 'Between walls' }];

/** a structure's pane: a footbridge's (what it is, its size) or an interchange's (what it is, then each of its decks);
 *  its band keyed, as its title is the name being typed */
function structurePanel(e: EntityBase): Items {
  const h = host();
  const sid = sidOf(e);
  const p = h.structures.placed.get(sid);
  const d = e.data;
  if (!p) return [note('This structure is not in the city any more.', { inline: true })];
  const reset = () => {
    const s = useEditor.getState();
    s.pushHistory(`Reset ${e.name}`);
    h.structures.change(sid, { reset: true });
    const fresh = h.structures.placed.get(sid);
    if (fresh) s.updateEntity(e.id, { ...structureEntity(fresh, e.id), parentId: e.parentId });
  };
  const name = text('Name', String(d.named ?? p.name), (v) => { setData(e.id, 'named', v.trim() || null); useEditor.getState().updateEntity(e.id, { name: v.trim() || p.site.name }); },
    { history: 'Rename' });
  const remove = button(d.base ? 'Delete' : 'Hide', () => useEditor.getState().removeEntities([e.id]));
  if (p.kind === 'footbridge') {
    return footbridgePanel(e, p.site, [
      row('Site', `${p.site.id}${d.base ? ` (copy of ${String(d.base)})` : ''}`),
      name,
      select('Design', String(d.style ?? p.site.style), DESIGN_OPTIONS, (v) => setDataStep(e.id, 'style', v, 'Design')),
      buttons(button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])), button('Reset to its site', reset), remove),
    ]);
  }
  const decks = (d.decks ?? {}) as Record<string, KitDeckEdit>;
  const setDeck = (k: string, patch: KitDeckEdit, label: string) =>
    setDataStep(e.id, 'decks', { ...decks, [k]: { ...(decks[k] ?? {}), ...patch } }, label);
  const order = [...p.site.decks].sort((a, b) => (a.id === pickedDeck ? -1 : b.id === pickedDeck ? 1 : 0));
  return [group(e.name, [
    section('Interchange', [
      row('Decks', String(p.site.decks.length)),
      name,
      slider("Levels × (every deck's height)", Number(d.levels ?? 1), [0.3, 2.5, 0.05], (v) => setData(e.id, 'levels', v)),
      buttons(button('Reset to its site', reset), remove),
      note('Move (M) and Turn (R) fit the whole kit.'),
    ]),
    // a deck an inner section each, the one clicked in the view first
    section('Decks', [
      ...order.map((k) => {
        const de = decks[k.id] ?? {};
        return sub(`${k.name ?? k.id}${k.id === pickedDeck ? ' (picked)' : ''}`, [
          row('Deck', `${k.w} m, ${k.lanes} lane${k.lanes === 1 ? '' : 's'}${k.oneway ? ', one way' : ''}${de.hidden ? ' · hidden' : ''}`),
          slider('Raise / lower (m)', de.dh ?? 0, [-12, 12, 0.25], (v) => setData(e.id, 'decks', { ...decks, [k.id]: { ...de, dh: v } })),
          select('Built as', (de.span ?? k.span) ? 'span' : 'wall', BUILT_AS_OPTIONS, (v) => setDeck(k.id, { span: v === 'span' }, 'Deck type')),
          button(de.hidden ? 'Show deck' : 'Hide deck', () => setDeck(k.id, { hidden: !de.hidden }, de.hidden ? 'Show deck' : 'Hide deck')),
        ], { key: `deck:${k.id}` });
      }),
      note('Click a deck in the view to bring it to the top of this list.'),
    ], { open: !!pickedDeck }),
  ], { tone: 'selection', key: 'structure' })];
}

// ------------------------------------------------------------------ named areas
const AREA_KINDS: { value: AreaEdit['kind']; label: string }[] = [
  { value: 'building', label: 'Building' }, { value: 'road', label: 'Stretch of road' }, { value: 'place', label: 'Place' },
];

/** a named area's pane (keyed: its band's title is the name being typed) */
function areaPanel(e: EntityBase): Items {
  const ring = e.data.ring as [number, number][];
  return [group(e.name, [section('Named area', [
    text('Name', e.name, (v) => useEditor.getState().updateEntity(e.id, { name: v }), { history: 'Rename' }),
    select('Kind', String(e.data.areaKind ?? 'place'), AREA_KINDS, (v) => setDataStep(e.id, 'areaKind', v, 'Area kind')),
    row('Corners', String(ring.length)),
    note('A label, a Fly-to entry and the "where" line while you are inside it. Delete removes it.'),
  ])], { tone: 'selection', key: 'area' })];
}

// ------------------------------------------------------------------ road surfaces; a road picked with the select tool
const SRC = ['OSM tag', 'classifier', 'road class', 'set by hand'];
const STREET_CLASS = ['Trunk road', 'Primary road', 'Secondary road', 'Tertiary road', 'Residential street', 'Service road', 'Path'];
const SURFACE_OPTIONS = [{ value: '', label: 'Auto (OSM and the classifier)' }, ...SURFACES.map((x) => ({ value: x.k, label: x.label }))];

/** a road picked when the editor's road index is missing: a named road's stretch (what it is), or a minor road (its
 *  surface, to set) */
function wayPanel(e: EntityBase): Items {
  const d = e.data;
  if (d.named) {
    return [group(e.name, [section('Road', [
      row('Name', e.name),
      row('Kind', `${STREET_CLASS[Number(d.cls)] ?? 'Road'}, this stretch ${String(d.length)} m`),
      note("The city's main roads are built from OpenStreetMap by the pipeline's roads stage (lanes, markings, kerbs and surface are set there). A minor road picked here has its surface to set; a drawn road (Road tools) can be laid along this one."),
    ])], { tone: 'selection', key: 'street' })];
  }
  const set = String(d.surface ?? '');
  const now = set || surfaceOfMat(d.mat as number);
  return [group(e.name, [section('Road surface', [
    row('Street', `${WAY_CLASS[d.cls as number] ?? 'road'}, ${String(d.length)} m (way ${String(d.way)})`),
    row('Now', SURFACES.find((x) => x.k === now)?.label ?? now),
    row('From', set ? 'set by hand' : `${SRC[d.src as number] ?? ''}${d.src === 1 && (d.p as number) >= 0 ? `, ${String(d.p)}% paved` : ''}`),
    select('Surface', set, SURFACE_OPTIONS, (v) => setDataStep(e.id, 'surface', v, 'Road surface')),
    note(<>Shown at once as a ribbon over the road; <code>npm run data -- roads pack</code> bakes it with kerbs, drains and markings.</>),
  ])], { tone: 'selection', key: 'street' })];
}

// ------------------------------------------------------------------ the module's pane
/** the module's pane: a road structure's, a named area's, or a street's (a road picked) */
export function structuresPanel(e: EntityBase): Items {
  return e.kind === 'structure' ? structurePanel(e) : e.kind === 'area' ? areaPanel(e) : wayPanel(e);
}
