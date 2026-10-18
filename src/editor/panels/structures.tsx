// A road structure's, a named area's and a picked street's Properties (their module: src/editor/modules/roads.tsx), as
// config (src/editor/ui/panel): a band titled with its name, its sections inside.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, select, slider, sub, text, type Items } from '../ui/panel/items';
import type { AreaEdit, KitDeckEdit } from '../../roads/types';
import { SURFACES, WAY_CLASS, surfaceOfMat } from '../../roads/ways';
import { pickedDeck, sidOf, structureEntity } from '../modules/roads';

// ------------------------------------------------------------------ road structures
const DESIGN_OPTIONS = [{ value: 'arch', label: 'Steel arch (Shiashie, Spanner)' }, { value: 'girder', label: 'Concrete girder (N1)' }];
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
    return [group(e.name, [
      section('Footbridge', [
        row('Site', `${p.site.id}${d.base ? ` (copy of ${String(d.base)})` : ''}`),
        name,
        select('Design', String(d.style ?? p.site.style), DESIGN_OPTIONS, (v) => setDataStep(e.id, 'style', v, 'Design')),
        buttons(button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])), button('Reset to its site', reset), remove),
      ]),
      section('Size', [
        slider('Deck above the road (m)', Number(d.deckH ?? 6.7), [4, 14, 0.1], (v) => setData(e.id, 'deckH', v)),
        slider('Span ×', e.scale[0], [0.3, 4, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [v, e.scale[1], e.scale[2]] }), { history: 'Stretch' }),
        slider('Width ×', e.scale[2], [0.5, 3, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [e.scale[0], e.scale[1], v] }), { history: 'Stretch' }),
        note('Move (M) slides it, Turn (R) swings it about its middle, Stretch (S) lengthens the span or widens the walkway. The road decks under it give way where it stands.'),
      ]),
    ], { tone: 'selection', key: 'structure' })];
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
