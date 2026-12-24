// A building's doors and windows in its Properties (Kobina, 12 Dec 2026: each part customisable): its era (which sets
// the defaults), the front door's kind, colour, age, wall and place along it, its grille gate and fanlight; the
// windows' kind, glass, frame colour, sills and hoods; the burglar bars' pattern, storeys and colour. Every field unset
// is the generator's (src/gen/openings.ts planOpenings, by the building's type, district and era); the entity's
// `data.era`, `data.door`, `data.windows` and `data.bars` are the BuildingEdit's fields in world.json
// (src/editor/modules/buildings.tsx). Drawn by the facade shader (Quality.openings, High and Ultra).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, color, note, section, select, slider, type Items } from '../ui/panel/items';
import type { BuildingEdit } from '../../data/worldEdits';
import { BAR_FINISHES, DOOR_FINISHES, FRAME_FINISHES } from '../../gen/openings';

const AS = { value: '', label: 'as generated' };
const ON_OFF = [AS, { value: 'on', label: 'Yes' }, { value: 'off', label: 'No' }];
const ERAS = [AS, { value: '0', label: 'Colonial bungalow (to the 1950s)' }, { value: '1', label: 'Post-independence modern (1960s to 80s)' },
  { value: '2', label: 'Storey house (1990s to 2000s)' }, { value: '3', label: 'Contemporary (2010s on)' }];
const DOORS = [AS, { value: 'timberDouble', label: 'Timber, double panelled' }, { value: 'timberSingle', label: 'Timber, single panelled' },
  { value: 'steelSingle', label: 'Pressed steel, single' }, { value: 'steelOneHalf', label: 'Pressed steel, one and a half' },
  { value: 'steelDouble', label: 'Pressed steel, double' }, { value: 'glass', label: 'Aluminium and glass' }, { value: 'flush', label: 'Flush, painted' },
  { value: 'none', label: 'None' }];
const WALLS = [AS, { value: 'front', label: 'Front (the street)' }, { value: 'back', label: 'Back' }, { value: 'left', label: 'Left side' }, { value: 'right', label: 'Right side' }];
const WINDOWS = [AS, { value: 'slider', label: 'Aluminium sliders' }, { value: 'louvre', label: 'Glass louvres (naco)' }, { value: 'casement', label: 'Casements' },
  { value: 'picture', label: 'Fixed picture glass' }, { value: 'shutters', label: 'Timber shutters' }];
const GLASS = [AS, { value: 'clear', label: 'Clear' }, { value: 'bronze', label: 'Bronze tint' }, { value: 'grey', label: 'Grey tint' },
  { value: 'blue', label: 'Blue reflective' }, { value: 'green', label: 'Green tint' }, { value: 'silver', label: 'Silver reflective' }, { value: 'obscure', label: 'Obscure (frosted)' }];
const SILLS = [AS, { value: 'none', label: 'None' }, { value: 'render', label: 'Rendered concrete' }, { value: 'tile', label: 'Tile or granite' }];
const HOODS = [AS, { value: 'none', label: 'None' }, { value: 'sunshade', label: 'Concrete sunshade' }, { value: 'surround', label: 'Raised surround' }, { value: 'keystone', label: 'Arch and keystone' }];
const PATTERNS = [AS, { value: 'none', label: 'None' }, { value: 'verticals', label: 'Verticals' }, { value: 'grid', label: 'Grid' }, { value: 'diamond', label: 'Diamond lattice' },
  { value: 'scroll', label: 'Scrolls' }, { value: 'sunburst', label: 'Sunburst' }, { value: 'unionJack', label: 'Union Jack' }, { value: 'band', label: 'Chevron band' }];
const PORCHES = [AS, { value: 'slab', label: 'Slab on slim columns' }, { value: 'columns', label: 'Columned (a storey high)' },
  { value: 'giant', label: 'Columns to the eaves' }, { value: 'verandah', label: 'Verandah, the front\'s length' }, { value: 'canopy', label: 'Thin canopy on steel posts' }];
const POSTS = [AS, { value: 'tuscan', label: 'Round, Tuscan' }, { value: 'round', label: 'Round, plain' }, { value: 'square', label: 'Square' }, { value: 'steel', label: 'Slim steel posts' }];
const PORCH_RAILS = [AS, { value: 'none', label: 'None' }, { value: 'solid', label: 'Low wall' }, { value: 'balusters', label: 'Bottle balusters' },
  { value: 'squareBalusters', label: 'Square balusters' }, { value: 'bars', label: 'Steel bars' }, { value: 'ornamental', label: 'Ornamental steel' },
  { value: 'glassRail', label: 'Glass on posts' }, { value: 'timber', label: 'Timber slats' }];
const SCREENS = [AS, { value: 'none', label: 'None' }, { value: 'left', label: 'Left side' }, { value: 'right', label: 'Right side' }, { value: 'both', label: 'Both sides' }];
const PORCH_COLOURS: Record<string, string> = { white: '#f1efe8', cream: '#e6dcc0', grey: '#b9b8b3', sand: '#d8c7a4', terracotta: '#a5553f', black: '#1c1c1e' };
const FLOOR_COLOURS: Record<string, string> = { terrazzo: '#b9b4a8', redTiles: '#8e4a3a', greyTiles: '#7d7f80', beigeTiles: '#cfc6b4', cement: '#9a9890' };
const CARPORTS = [AS, { value: 'cantilever', label: 'Cantilever, curved sheet' }, { value: 'arched', label: 'Arched polycarbonate on four posts' },
  { value: 'flat', label: 'Flat, cantilevered from the back' }, { value: 'tensile', label: 'Fabric shade on tube posts' }];
const CARPORT_SIZES = [AS, { value: 'single', label: 'Single (3.2 m)' }, { value: 'double', label: 'Double (5.8 m)' }];
const CARPORT_COLOURS: Record<string, string> = { aluminium: '#b4b3ad', champagne: '#a39a88', brown: '#5e4433', charcoal: '#46494c',
  maroon: '#6e2a22', bronze: '#7c5a34', amber: '#a8763a', smoked: '#50555a', 'blue tint': '#3f78b0', 'fabric blue': '#1f5cc0',
  teal: '#14807a', green: '#2f7d3a', white: '#dedbd0' };
const BAR_FLOORS = [AS, { value: '1', label: 'Ground floor' }, { value: '2', label: 'Every storey' }];

type Part = 'door' | 'windows' | 'bars' | 'porch' | 'carport';
type Fields<P extends Part> = NonNullable<BuildingEdit[P]>;

/** the building's `part` with `k` set (undefined or '' clears it; the part goes when empty), as one undo step unless
 *  `label` is null (a slider's drag: its own history) */
function setPart<P extends Part>(e: EntityBase, part: P, k: keyof Fields<P>, v: unknown, label: string | null): void {
  const s = useEditor.getState();
  const cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const b: Record<string, unknown> = { ...((cur.data[part] as Fields<P> | null) ?? {}) };
  if (v === undefined || v === '' || v === null) delete b[k as string]; else b[k as string] = v;
  s.updateEntity(e.id, { data: { ...cur.data, [part]: Object.keys(b).length ? b : null } });
}
function setEra(e: EntityBase, v: string): void {
  const s = useEditor.getState();
  const cur = s.entities[e.id];
  if (!cur) return;
  s.pushHistory('Era');
  s.updateEntity(e.id, { data: { ...cur.data, era: v === '' ? -1 : Number(v) } });
}

const onOff = (v: boolean | undefined) => (v === undefined ? '' : v ? 'on' : 'off');
const fromOnOff = (v: string) => (v === 'on' ? true : v === 'off' ? false : undefined);
/** a palette as a select's options: as generated, then each finish by name */
const finishes = (p: Record<string, string>) => [AS, ...Object.keys(p).map((k) => ({ value: p[k], label: k.replace(/([A-Z])/g, ' $1').toLowerCase() }))];

const dot = (o: object, k: string) => ((o as Record<string, unknown>)[k] !== undefined ? ' •' : '');

/** the Doors and windows sections of a city building's Properties */
export function openingsSections(e: EntityBase): Items {
  const era = Number(e.data.era ?? -1);
  const dr = (e.data.door as Fields<'door'> | null) ?? {}, wn = (e.data.windows as Fields<'windows'> | null) ?? {}, br = (e.data.bars as Fields<'bars'> | null) ?? {};
  const off = host().q.openings > 0 ? null : note('This quality paints the plain doors and windows; the kinds show on High and Ultra.');
  return [
    section('Doors and windows', [
      select(`Era${era >= 0 ? ' •' : ''}`, era >= 0 ? String(era) : '', ERAS, (v) => setEra(e, v)),
      note('The era sets what is generated for each part below (the research\'s shares by era); a part set here keeps its setting.', { tone: 'tip' }),
      off,
    ].filter(Boolean) as Items),
    section('Front door', [
      select(`Kind${dot(dr, 'kind')}`, dr.kind ?? '', DOORS, (v) => setPart(e, 'door', 'kind', v, 'Door kind')),
      select(`Colour${dot(dr, 'colour')}`, dr.colour ?? '', finishes(DOOR_FINISHES), (v) => setPart(e, 'door', 'colour', v, 'Door colour')),
      color('Own colour', dr.colour ?? '#4a2c1c', (v) => setPart(e, 'door', 'colour', v, 'Door colour')),
      slider(`Age${dot(dr, 'age')}`, dr.age ?? 0.3, [0, 1, 0.05], (v) => setPart(e, 'door', 'age', v, null), { history: 'Door age', key: 'doorAge' }),
      select(`Wall${dot(dr, 'wall')}`, dr.wall ?? '', WALLS, (v) => setPart(e, 'door', 'wall', v, 'Door wall')),
      slider(`Along the wall${dot(dr, 'at')}`, dr.at ?? 0.5, [0, 1, 0.01], (v) => setPart(e, 'door', 'at', v, null), { history: 'Door place', key: 'doorAt' }),
      select(`Grille gate${dot(dr, 'grille')}`, onOff(dr.grille), ON_OFF, (v) => setPart(e, 'door', 'grille', fromOnOff(v), 'Door grille')),
      select(`Fanlight${dot(dr, 'fanlight')}`, onOff(dr.fanlight), ON_OFF, (v) => setPart(e, 'door', 'fanlight', fromOnOff(v), 'Fanlight')),
      (dr.age !== undefined || dr.at !== undefined) && button('Age and place as generated', () => { setPart(e, 'door', 'age', undefined, 'Door as generated'); setPart(e, 'door', 'at', undefined, null); }),
      note('Along the wall moves it bay by bay; the wall is chosen by its side, so a reshaped outline keeps it.', { tone: 'tip' }),
    ].filter(Boolean) as Items),
    section('Windows', [
      select(`Kind${dot(wn, 'kind')}`, wn.kind ?? '', WINDOWS, (v) => setPart(e, 'windows', 'kind', v, 'Window kind')),
      select(`Glass${dot(wn, 'glass')}`, wn.glass ?? '', GLASS, (v) => setPart(e, 'windows', 'glass', v, 'Window glass')),
      select(`Frame${dot(wn, 'frame')}`, wn.frame ?? '', finishes(FRAME_FINISHES), (v) => setPart(e, 'windows', 'frame', v, 'Window frame')),
      color('Own frame colour', wn.frame ?? '#c8c8c4', (v) => setPart(e, 'windows', 'frame', v, 'Window frame')),
      select(`Sills${dot(wn, 'sill')}`, wn.sill ?? '', SILLS, (v) => setPart(e, 'windows', 'sill', v, 'Window sills')),
      select(`Over the window${dot(wn, 'hood')}`, wn.hood ?? '', HOODS, (v) => setPart(e, 'windows', 'hood', v, 'Window hoods')),
    ]),
    section('Burglar bars', [
      select(`Pattern${dot(br, 'pattern')}`, br.pattern ?? '', PATTERNS, (v) => setPart(e, 'bars', 'pattern', v, 'Bars pattern')),
      select(`Storeys${dot(br, 'floors')}`, br.floors === undefined ? '' : String(br.floors), BAR_FLOORS, (v) => setPart(e, 'bars', 'floors', v ? Number(v) : undefined, 'Bars storeys')),
      select(`Colour${dot(br, 'colour')}`, br.colour ?? '', finishes(BAR_FINISHES), (v) => setPart(e, 'bars', 'colour', v, 'Bars colour')),
      color('Own colour', br.colour ?? '#1a1a1a', (v) => setPart(e, 'bars', 'colour', v, 'Bars colour')),
    ]),
  ];
}

/** its porch and its carport: the sections of the pane's Outside tab (src/editor/panels/building.tsx) */
export function porchSections(e: EntityBase): Items {
  const pc = (e.data.porch as Fields<'porch'> | null) ?? {}, cp = (e.data.carport as Fields<'carport'> | null) ?? {};
  return [
    section('Porch', [
      select(`Porch${dot(pc, 'on')}`, onOff(pc.on), ON_OFF, (v) => setPart(e, 'porch', 'on', fromOnOff(v), 'Porch')),
      select(`Kind${dot(pc, 'kind')}`, pc.kind ?? '', PORCHES, (v) => setPart(e, 'porch', 'kind', v, 'Porch kind')),
      slider(`Width${dot(pc, 'width')}`, pc.width ?? 4, [1.6, 14, 0.1], (v) => setPart(e, 'porch', 'width', v, null), { history: 'Porch width', key: 'porchW', suffix: 'm' }),
      slider(`Depth${dot(pc, 'depth')}`, pc.depth ?? 2.6, [0.8, 5, 0.1], (v) => setPart(e, 'porch', 'depth', v, null), { history: 'Porch depth', key: 'porchD', suffix: 'm' }),
      select(`Columns${dot(pc, 'posts')}`, pc.posts ?? '', POSTS, (v) => setPart(e, 'porch', 'posts', v, 'Porch columns')),
      slider(`Columns across${dot(pc, 'count')}`, pc.count ?? 2, [0, 8, 1], (v) => setPart(e, 'porch', 'count', v, null), { history: 'Porch columns', key: 'porchN' }),
      select(`Rail${dot(pc, 'rail')}`, pc.rail ?? '', PORCH_RAILS, (v) => setPart(e, 'porch', 'rail', v, 'Porch rail')),
      select(`Screen${dot(pc, 'screen')}`, pc.screen ?? '', SCREENS, (v) => setPart(e, 'porch', 'screen', v, 'Porch screen')),
      select(`Rail on its roof${dot(pc, 'roofRail')}`, onOff(pc.roofRail), ON_OFF, (v) => setPart(e, 'porch', 'roofRail', fromOnOff(v), 'Porch roof rail')),
      select(`Steps the whole width${dot(pc, 'wideSteps')}`, onOff(pc.wideSteps), ON_OFF, (v) => setPart(e, 'porch', 'wideSteps', fromOnOff(v), 'Porch steps')),
      select(`Slab colour${dot(pc, 'colour')}`, pc.colour ?? '', finishes(PORCH_COLOURS), (v) => setPart(e, 'porch', 'colour', v, 'Porch colour')),
      color('Own slab colour', pc.colour ?? '#f1efe8', (v) => setPart(e, 'porch', 'colour', v, 'Porch colour')),
      select(`Column colour${dot(pc, 'postColour')}`, pc.postColour ?? '', finishes(PORCH_COLOURS), (v) => setPart(e, 'porch', 'postColour', v, 'Column colour')),
      color('Own column colour', pc.postColour ?? '#f1efe8', (v) => setPart(e, 'porch', 'postColour', v, 'Column colour')),
      select(`Floor${dot(pc, 'floorColour')}`, pc.floorColour ?? '', finishes(FLOOR_COLOURS), (v) => setPart(e, 'porch', 'floorColour', v, 'Porch floor')),
      color('Own rail colour', pc.railColour ?? '#f1efe8', (v) => setPart(e, 'porch', 'railColour', v, 'Porch rail colour')),
      slider(`Age${dot(pc, 'age')}`, pc.age ?? 0.3, [0, 1, 0.05], (v) => setPart(e, 'porch', 'age', v, null), { history: 'Porch age', key: 'porchAge' }),
      Object.keys(pc).length > 0 && button('Porch as generated', () => { const s = useEditor.getState(), cur = s.entities[e.id]; if (!cur) return; s.pushHistory('Porch as generated'); s.updateEntity(e.id, { data: { ...cur.data, porch: null } }); }),
      note('At the front door, wherever the door is. Its steps go down to the ground in front; under a first-floor balcony over the door, the balcony is its roof.', { tone: 'tip' }),
      host().q.porches > 0 && host().q.balconies > 0 ? null : note('Porches show on High and Ultra.'),
    ].filter(Boolean) as Items),
    section('Carport', [
      select(`Carport${dot(cp, 'on')}`, onOff(cp.on), ON_OFF, (v) => setPart(e, 'carport', 'on', fromOnOff(v), 'Carport')),
      select(`Kind${dot(cp, 'kind')}`, cp.kind ?? '', CARPORTS, (v) => setPart(e, 'carport', 'kind', v, 'Carport kind')),
      select(`Size${dot(cp, 'size')}`, cp.size ?? '', CARPORT_SIZES, (v) => setPart(e, 'carport', 'size', v, 'Carport size')),
      slider(`Depth${dot(cp, 'depth')}`, cp.depth ?? 5.5, [4.6, 5.65, 0.05], (v) => setPart(e, 'carport', 'depth', v, null), { history: 'Carport depth', key: 'carportD', suffix: 'm' }),
      select(`Roof colour${dot(cp, 'colour')}`, cp.colour ?? '', finishes(CARPORT_COLOURS), (v) => setPart(e, 'carport', 'colour', v, 'Carport colour')),
      color('Own roof colour', cp.colour ?? '#7c5a34', (v) => setPart(e, 'carport', 'colour', v, 'Carport colour')),
      slider(`Age${dot(cp, 'age')}`, cp.age ?? 0.3, [0, 1, 0.05], (v) => setPart(e, 'carport', 'age', v, null), { history: 'Carport age', key: 'carportAge' }),
      Object.keys(cp).length > 0 && button('Carport as generated', () => { const s = useEditor.getState(), cur = s.entities[e.id]; if (!cur) return; s.pushHistory('Carport as generated'); s.updateEntity(e.id, { data: { ...cur.data, carport: null } }); }),
      note('Along one of the house\'s side walls, its open end to the front, clear of the door, the walls, the road, the yard tanks and the trees. Houses of one or two floors with a vehicle gate. Where a double does not fit it is single; where neither fits there is none. The kinds are the Accra carport firms\': steel cantilevers, arched polycarbonate, flat frames and fabric shades.', { tone: 'tip' }),
      host().q.carports > 0 ? null : note('Carports are off on every preset until Kobina has seen them (Quality.carports).'),
    ].filter(Boolean) as Items),
  ];
}

/** the entity's openings data from a BuildingEdit (buildingEntity) and back (editOf) */
export function openingsData(ed: BuildingEdit): Record<string, unknown> {
  return { era: ed.era ?? -1, door: ed.door ?? null, windows: ed.windows ?? null, bars: ed.bars ?? null, porch: ed.porch ?? null, carport: ed.carport ?? null };
}
export function openingsEdit(x: Record<string, unknown>, out: BuildingEdit): void {
  if (Number(x.era) >= 0) out.era = Number(x.era);
  for (const k of ['door', 'windows', 'bars', 'porch', 'carport'] as const) if (x[k] && typeof x[k] === 'object' && Object.keys(x[k] as object).length) (out as Record<string, unknown>)[k] = x[k];
}
