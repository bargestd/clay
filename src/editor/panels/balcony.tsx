// A building's balconies in its Properties (Kobina, 12 Dec 2026: each part customisable): which walls, which storeys,
// per bay or the whole wall, the shape, depth, rail and its height, the slab's edge, what holds it up, a planter, the
// colours and the age. Every field unset is the generator's (src/gen/balconies.ts planBalconies, by the building's
// era and type); the entity's `data.balcony` is the BalconyEdit written to world.json (src/editor/modules/buildings.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, color, note, section, select, slider, type Items } from '../ui/panel/items';
import type { BalconyEdit } from '../../gen/balconies';

const AS = { value: '', label: 'as generated' };
const ON_OFF = [AS, { value: 'on', label: 'Yes' }, { value: 'off', label: 'No' }];
const SIDES = [AS, { value: '1', label: 'Front' }, { value: '13', label: 'Front and sides' }, { value: '15', label: 'All round' },
  { value: '3', label: 'Front and back' }, { value: '12', label: 'Sides' }, { value: '2', label: 'Back' }];
const FLOORS = [AS, { value: 'all', label: 'Every upper storey' }, { value: 'first', label: 'First floor' }, { value: 'top', label: 'Top floor' }];
const LAYOUTS = [AS, { value: 'bays', label: 'Per bay' }, { value: 'full', label: 'Whole wall' }, { value: 'stagger', label: 'Staggered floor to floor' }];
const SHAPES = [AS, { value: 'projecting', label: 'Projecting' }, { value: 'semi', label: 'Semi-recessed (cheek walls, hood)' }, { value: 'recessed', label: 'Recessed loggia' },
  { value: 'wrap', label: 'Wrapped round the corner' }, { value: 'curved', label: 'Curved (bowed)' }, { value: 'juliet', label: 'Juliet' },
  { value: 'verandah', label: 'Verandah on columns' }];
const RAILS = [AS, { value: 'balusters', label: 'Concrete balusters (turned)' }, { value: 'squareBalusters', label: 'Square balusters' },
  { value: 'solid', label: 'Solid parapet, coping' }, { value: 'bars', label: 'Steel bars' }, { value: 'ornamental', label: 'Ornamental burglar-proof' },
  { value: 'glass', label: 'Frameless glass' }, { value: 'glassRail', label: 'Glass, posts and top rail' }, { value: 'hbars', label: 'Horizontal bars' },
  { value: 'perforated', label: 'Perforated or laser-cut panel' }, { value: 'timber', label: 'Timber slats' }, { value: 'louvres', label: 'Steel louvres' },
  { value: 'none', label: 'None' }];
const EDGES = [AS, { value: 'slim', label: 'Slim slab edge' }, { value: 'band', label: 'Edge band' }, { value: 'frame', label: 'Picture frame' }];
const SUPPORTS = [AS, { value: 'none', label: 'None (cantilevered)' }, { value: 'brackets', label: 'Brackets' },
  { value: 'roundColumns', label: 'Round columns' }, { value: 'squareColumns', label: 'Square columns' }];

/** the building's BalconyEdit with `k` set (undefined or '' clears it), as one undo step */
function setBalcony(e: EntityBase, k: keyof BalconyEdit, v: unknown, label: string | null): void {
  const s = useEditor.getState();
  const cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  const b: Record<string, unknown> = { ...((cur.data.balcony as BalconyEdit | null) ?? {}) };
  if (v === undefined || v === '' || v === null) delete b[k]; else b[k] = v;
  s.updateEntity(e.id, { data: { ...cur.data, balcony: Object.keys(b).length ? b : null } });
}

const onOff = (v: boolean | undefined) => (v === undefined ? '' : v ? 'on' : 'off');
const fromOnOff = (v: string) => (v === 'on' ? true : v === 'off' ? false : undefined);

export function balconySection(e: EntityBase): Items[number] {
  const b = (e.data.balcony as BalconyEdit | null) ?? {};
  const dot = (k: keyof BalconyEdit) => (b[k] !== undefined ? ' •' : '');
  const set = (k: keyof BalconyEdit, label: string) => (v: unknown) => setBalcony(e, k, v, label);
  return section('Balconies', [
    select(`Balconies${dot('on')}`, onOff(b.on), ON_OFF, (v) => setBalcony(e, 'on', fromOnOff(v), 'Balconies')),
    select(`Walls${dot('sides')}`, b.sides === undefined ? '' : String(b.sides), SIDES, (v) => setBalcony(e, 'sides', v ? Number(v) : undefined, 'Balcony walls')),
    select(`Round the corner${dot('wrap')}`, onOff(b.wrap), ON_OFF, (v) => setBalcony(e, 'wrap', fromOnOff(v), 'Balcony wrap')),
    select(`Storeys${dot('floors')}`, b.floors ?? '', FLOORS, set('floors', 'Balcony storeys')),
    select(`Layout${dot('layout')}`, b.layout ?? '', LAYOUTS, set('layout', 'Balcony layout')),
    slider(`Per wall${dot('count')}`, b.count ?? 1, [1, 3, 1], (v) => setBalcony(e, 'count', v, null), { history: 'Balconies per wall', key: 'balcCount' }),
    select(`Shape${dot('shape')}`, b.shape ?? '', SHAPES, set('shape', 'Balcony shape')),
    select(`Rounded corner${dot('rounded')}`, onOff(b.rounded), ON_OFF, (v) => setBalcony(e, 'rounded', fromOnOff(v), 'Balcony corner')),
    slider(`Depth (m)${dot('depth')}`, b.depth ?? 1.2, [0.2, 3.5, 0.05], (v) => setBalcony(e, 'depth', v, null), { history: 'Balcony depth', key: 'balcDepth' }),
    select(`Rail${dot('rail')}`, b.rail ?? '', RAILS, set('rail', 'Balcony rail')),
    slider(`Rail height (m)${dot('railH')}`, b.railH ?? 1.0, [0.5, 1.4, 0.05], (v) => setBalcony(e, 'railH', v, null), { history: 'Rail height', key: 'balcRailH' }),
    select(`Slab edge${dot('edge')}`, b.edge ?? '', EDGES, set('edge', 'Balcony edge')),
    select(`Held up by${dot('support')}`, b.support ?? '', SUPPORTS, set('support', 'Balcony supports')),
    select(`Planter${dot('planter')}`, onOff(b.planter), ON_OFF, (v) => setBalcony(e, 'planter', fromOnOff(v), 'Balcony planter')),
    color(`Slab${dot('slab')}`, b.slab ?? '#e8e7e3', set('slab', 'Balcony slab colour')),
    color(`Rail colour${dot('railColour')}`, b.railColour ?? '#ece9e1', set('railColour', 'Balcony rail colour')),
    color(`Trim, planter${dot('accent')}`, b.accent ?? '#c3c7cb', set('accent', 'Balcony trim colour')),
    slider(`Age${dot('age')}`, b.age ?? 0.3, [0, 1, 0.05], (v) => setBalcony(e, 'age', v, null), { history: 'Balcony age', key: 'balcAge' }),
    Object.keys(b).length > 0 && button('Balconies as generated', () => { const s = useEditor.getState(); s.pushHistory('Balconies as generated'); s.updateEntity(e.id, { data: { ...e.data, balcony: null } }); }),
    note('Each setting left "as generated" is the generator\'s, by the building\'s era and type. A balcony is on its storeys above the ground; the door behind it is the facade\'s (glazed sliding doors in the bays it covers). A recessed loggia is drawn semi-recessed for now.', { tone: 'tip' }),
    host().q.balconies > 0 ? null : note('This quality draws no balconies: they are on High and Ultra.'),
  ].filter(Boolean) as Items);
}
