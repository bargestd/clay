// A building's Properties: one of the city's, or one placed in the editor (its module:
// src/editor/modules/buildings.tsx, with src/editor/modules/placedBuildings.tsx for the placed ones).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { loadedBuildings } from '../blockData';
import { setData, setDataStep } from '../ui/props';
import { openPanelTab } from '../ui/panel/Panel';
import { button, buttons, color, group, note, row, section, select, slider, tab, tabs, type Items } from '../ui/panel/items';
import { CATEGORIES, isPlaced, recOf } from '../modules/placedBuildings';
import { placedHeight } from '../../gen/placedBuildings';
import { SHOP_GATES } from '../../data/worldEdits';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { placedSize, shapeSection } from '../modules/buildingShape';
import { balconySection } from './balcony';
import { openingsSections, porchSections } from './openings';
import { aerialsSection } from './aerials';
import { YARD_RESET, yardPlantsSection } from './yardPlants';
import { concreteData, concreteSection } from '../ui/look/concreteItems';
import { SHOP_KINDS as SHOP_GOODS } from '../../render/shopStock';
import { buildingConcrete } from '../../gen/buildingConcrete';

// ------------------------------------------------------------------ one of the city's
const ROOFS = [{ value: '', label: 'as generated' }, { value: 'flat', label: 'Flat' }, { value: 'hip', label: 'Hip' }, { value: 'gable', label: 'Gable' }, { value: 'skillion', label: 'Shed (skillion)' },
  { value: 'secret', label: 'Secret roof (hidden hip)' }, { value: 'secretGable', label: 'Secret roof (hidden gable)' }];
/** a setting the generator decides unless set: on, off */
const ON_OFF = [{ value: '', label: 'as generated' }, { value: 'on', label: 'Yes' }, { value: 'off', label: 'No' }];
/** what a pitched roof is made of (Quality.roofKit; src/gen/typology.ts RK) */
const ROOF_KINDS = [{ value: '', label: 'as generated' }, { value: 'zinc', label: 'Corrugated zinc' }, { value: 'ibr', label: 'Long-span (IBR)' },
  { value: 'step', label: 'Step tile' }, { value: 'seam', label: 'Standing seam' }, { value: 'stone', label: 'Stone-coated tile' },
  { value: 'clay', label: 'Clay tile' }, { value: 'shingle', label: 'Asphalt shingle' }, { value: 'asbestos', label: 'Asbestos-cement' }, { value: 'thatch', label: 'Thatch (straw)' }];
const ROOF_MATS = [{ value: '', label: 'as generated' }, { value: 'sheet', label: 'Metal sheet' }, { value: 'tile', label: 'Tile' }, { value: 'concrete', label: 'Concrete' }];
const WALL_MATS = [{ value: '', label: 'as generated' }, { value: 'render', label: 'Render' }, { value: 'block', label: 'Bare block' }, { value: 'concrete', label: 'Concrete' }, { value: 'glass', label: 'Glass' }, { value: 'metal', label: 'Metal' }];
const SHOP_KINDS = [{ value: '-1', label: 'its own (by its place)' }, ...SHOP_GATES.map((k, i) => ({ value: String(i), label: k }))];
/** M5 typology (src/gen/typology.ts TYP): the mixed and market buildings have shopfronts */
const SHOP_TYPS = new Set([5, 20]);

/** a concrete wall's colour is its concrete's (its kind and tone), not a paint */
const wallColour = (e: EntityBase, label: string, none: string) => (e.data.wallMat === 'concrete'
  ? button('Its concrete\u2026', () => openPanelTab('building', 'concrete'), { title: 'A concrete wall\'s colour is its concrete\'s: the kind and the tone, in the Concrete tab' })
  : color(label, String(e.data.wallColour || none), (v) => setDataStep(e.id, 'wallColour', v, 'Wall colour')));

/** a city building's walls: what they are made of and their colour */
const wallsSection = (e: EntityBase) => section('Walls', [
  select('Material', String(e.data.wallMat ?? ''), WALL_MATS, (v) => setDataStep(e.id, 'wallMat', v, 'Wall material')),
  wallColour(e, 'Colour', '#d8d2c4'),
]);

const THATCH_NOTE = 'Thatch stands steep, with a deep shaggy eave: a flat or hidden roof given it becomes a hip, and Shape makes it a gable or a shed (a roof picked Flat, Secret or Concrete takes none). Its age greys the straw, and wears it in patches; its colour is the age\'s unless one is picked.';

/** its roof: the shape, what it is made of, its colour and age */
const roofSection = (e: EntityBase) => section('Roof', [
  select('Shape', String(e.data.roof ?? ''), ROOFS, (v) => setDataStep(e.id, 'roof', v, 'Roof shape')),
  select('Material', String(e.data.roofMat ?? ''), ROOF_MATS, (v) => setDataStep(e.id, 'roofMat', v, 'Roof material')),
  // (Low and Medium draw no kinds but thatch)
  select('Surface', String(e.data.roofKind ?? ''), host().q.roofKit > 0 ? ROOF_KINDS : ROOF_KINDS.filter((k) => !k.value || k.value === 'thatch' || k.value === e.data.roofKind), (v) => setDataStep(e.id, 'roofKind', v, 'Roof surface')),
  (host().q.roofKit > 0 || e.data.roofKind === 'thatch') && slider(`Age${Number(e.data.roofAge) >= 0 ? ' •' : ''}`, Number(e.data.roofAge) >= 0 ? Number(e.data.roofAge) : 0.3, [0, 1, 0.05], (v) => setData(e.id, 'roofAge', v), { history: 'Roof age', key: 'roofAge' }),
  (host().q.roofKit > 0 || e.data.roofKind === 'thatch') && Number(e.data.roofAge) >= 0 && button('Age as generated', () => setDataStep(e.id, 'roofAge', -1, 'Roof age')),
  color('Colour', String(e.data.roofColour || (e.data.roofKind === 'thatch' ? '#8b7457' : '#8a8a86')), (v) => setDataStep(e.id, 'roofColour', v, 'Roof colour')),
  e.data.roofKind === 'thatch' ? note(THATCH_NOTE, { tone: 'tip' })
    : host().q.roofKit > 0 && note('Surface and age are drawn on pitched roofs: rust, fading paint, algae and dust come with age. The colour is the paint or the metal new.', { tone: 'tip' }),
].filter(Boolean) as Items);

/** one of the city's buildings: what the data says of it, its storeys, its roof and its walls */
function buildingPanel(e: EntityBase): Items {
  const d = e.data;
  const floors = (d.floors as number | null) ?? Math.max(1, Number(d.levels) || Math.round((Number(d.h) - 0.5) / 3.1) || 1);
  const reset = () => {
    const s = useEditor.getState();
    s.pushHistory(`Reset ${e.name}`);
    const bdata = loadedBuildings(String(d.block));
    const i = Number(d.i);
    s.updateEntity(e.id, {
      visible: true, rotation: [0, 0, 0],
      position: bdata ? [bdata.cx[i], e.position[1], -bdata.cy[i]] : e.position,
      data: { ...d, floors: null, floorH: null, roof: '', roofMat: '', roofColour: '', roofKind: '', roofAge: -1, parapet: -1, coping: '', tankDeck: '', wallColour: '', wallMat: '', shopGate: -1, shopOpen: -1, shopSells: -1, shopStock: -1, shape: null, balcony: null, era: -1, door: null, windows: null, bars: null, porch: null, carport: null, aerials: -1, yagi: '', dishYaw: -999, dishTilt: -1, surfaceLook: null, ...YARD_RESET },
    });
  };
  const own = { tone: 'selection' } as const;
  // (in compact tabs since 18 Dec 2026: every setting as it was, each under the part of the building it is of)
  return [tabs('building', [
    tab('general', 'General', [group(e.name, [
        section('Building', [
          row('Id', String(d.bid)),
          row('In the data', `${Number(d.h).toFixed(1)} m${Number(d.levels) ? `, ${String(d.levels)} levels` : ''}`),
          buttons(
            button(e.visible ? 'Hide' : 'Show', () => { const s = useEditor.getState(); s.pushHistory(e.visible ? 'Hide building' : 'Show building'); s.updateEntity(e.id, { visible: !e.visible }); }),
            button('Reset to the data', reset),
          ),
          note('Move (M) and Turn (R) place it; the block is generated again with each change, into its one merged mesh.', { tone: 'tip' }),
          !host().q.m5 && note('This preset draws the plain shells: they take its height, roof, colours and place; the materials show on High and Ultra.'),
        ]),
        // its outline (src/editor/modules/buildingShape.tsx)
        shapeSection(e),
        // (keyed: the dot a set value adds to the label must not make a new slider mid-drag)
        section('Storeys', [
          slider(`Floors${d.floors ? ' •' : ''}`, floors, [1, 40, 1], (v) => setData(e.id, 'floors', v), { history: 'Floors', key: 'floors' }),
          slider(`Storey height (m)${d.floorH ? ' •' : ''}`, Number(d.floorH ?? 3.1), [2.6, 5, 0.05], (v) => setData(e.id, 'floorH', v), { history: 'Storey height', key: 'floorH' }),
        ]),
    ], { ...own, key: 'building' })], { title: 'What it is, its outline and its storeys' }),
    tab('roof', 'Roof', [group('Roof', [
        roofSection(e),
        // (a flat or secret roof's parapet; read by the generator only on those roofs)
        section('Parapet', [
          slider(`Height (m)${Number(d.parapet) >= 0 ? ' •' : ''}`, Number(d.parapet) >= 0 ? Number(d.parapet) : String(d.roof).startsWith('secret') ? 1.2 : 0.9, [0, 1.8, 0.05], (v) => setData(e.id, 'parapet', v), { history: 'Parapet height', key: 'parapet' }),
          Number(d.parapet) >= 0 && button('Height as generated', () => setDataStep(e.id, 'parapet', -1, 'Parapet height')),
          select('Coping', String(d.coping ?? ''), ON_OFF, (v) => setDataStep(e.id, 'coping', v, 'Coping')),
          select('Open deck for tanks', String(d.tankDeck ?? ''), ON_OFF, (v) => setDataStep(e.id, 'tankDeck', v, 'Open deck for tanks')),
          note('On flat and secret roofs. A secret roof is a low sheet roof hidden behind the parapet, a box gutter round it; the open deck is a back corner of the slab left uncovered for the water tanks. The coping and the outlets through the parapet are drawn near the camera, with the roof parts.', { tone: 'tip' }),
          host().q.secretRoofs > 0 ? null : note('This quality builds no secret roofs: they show as flat roofs.'),
        ].filter(Boolean) as Items),
    ], { ...own, key: 'roof' })], { title: 'The roof and its parapet' }),
    tab('walls', 'Walls', [group('Walls', [
        wallsSection(e),
    ], { ...own, key: 'walls' })], { title: 'What its walls are made of' }),
    tab('concrete', 'Concrete', [group('Concrete', [concreteBit(e)], { ...own, key: 'concrete' })], { title: 'Its concrete: the kind, its age, weathering, algae and damage' }),
    // its doors, windows and bars (src/editor/panels/openings.tsx)
    tab('openings', 'Doors & windows', [group('Doors and windows', openingsSections(e), { ...own, key: 'openings' })]),
    // its balconies, porch and carport, its TV dishes and Yagi, its yard's plants
    tab('outside', 'Outside', [group('Outside', [balconySection(e), ...porchSections(e), aerialsSection(e), yardPlantsSection(e)], { ...own, key: 'outside' })],
      { title: 'Balconies, porch, carport, aerials and yard plants' }),
    // (its shopfronts' gates: the mixed and market buildings', on High and Ultra)
    SHOP_TYPS.has(Number(d.typ)) && tab('shops', 'Shops', [group('Shops', [
        section('Shops', [
          select('Shop gates', String(d.shopGate ?? -1), SHOP_KINDS, (v) => setDataStep(e.id, 'shopGate', Number(v), 'Shop gates')),
          slider(`Open${Number(d.shopOpen) >= 0 ? ' •' : ''}`, Number(d.shopOpen) >= 0 ? Number(d.shopOpen) : 0.45, [0, 1, 0.05], (v) => setData(e.id, 'shopOpen', v), { history: 'Shops open', key: 'shopOpen' }),
          Number(d.shopOpen) >= 0 && button('Open as they are', () => setDataStep(e.id, 'shopOpen', -1, 'Shops open')),
          note('The gates in its shopfronts: shut, or open (a grille or a shutter rolled up into its box, a pair of doors swung back). The share open is of its bays.', { tone: 'tip' }),
          select('They sell', String(d.shopSells ?? -1), [{ value: '-1', label: 'Each its own' }, ...SHOP_GOODS.map((k, i) => ({ value: String(i), label: k[0].toUpperCase() + k.slice(1) }))], (v) => setDataStep(e.id, 'shopSells', Number(v), 'What its shops sell')),
          slider(`Shelves full${Number(d.shopStock) >= 0 ? ' •' : ''}`, Number(d.shopStock) >= 0 ? Number(d.shopStock) : 0.8, [0, 1, 0.05], (v) => setData(e.id, 'shopStock', v), { history: 'Shelves', key: 'shopStock' }),
          Number(d.shopStock) >= 0 && button('Shelves as they are', () => setDataStep(e.id, 'shopStock', -1, 'Shelves')),
          host().q.shopRoom > 0 ? null : note('This quality draws the shops\' insides plain; their goods are on High and Ultra.'),
          host().q.shopGates > 0 ? null : note('This quality draws the shops\' painted shutters; the gate models are on High and Ultra.'),
        ].filter(Boolean) as Items),
    ], { ...own, key: 'shops' })]),
  ])];
}

/** a building's concrete: what of it is concrete, and the look of it (src/gen/buildingConcrete.ts) */
function concreteBit(e: EntityBase): Items[number] {
  const walls = e.data.wallMat === 'concrete';
  return concreteSection(concreteData(e, buildingConcrete(isPlaced(e) ? recOf(e).id : String(e.data.bid)), 'Building'), {
    title: walls ? 'Walls and roof slab' : 'Roof slab',
    hint: 'One look for all of its concrete: the walls where their material is Concrete, and a flat roof\'s slab',
    before: [!walls && button('Make its walls concrete', () => setDataStep(e.id, 'wallMat', 'concrete', 'Concrete walls'), { title: 'Its walls\' material to Concrete (the Walls tab)' }),
      !walls && note('Its walls are not concrete. A flat roof\'s slab takes the look as soon as something here is set.', { tone: 'tip' })],
  });
}

// ------------------------------------------------------------------ one placed in the editor
// (unset, a placed building's roof and walls are its kind's, not the generator's: the lists say so)
const PLACED_ROOFS = [{ value: '', label: 'as its kind' }, { value: 'flat', label: 'Flat' }, { value: 'hip', label: 'Hip' }, { value: 'gable', label: 'Gable' }, { value: 'skillion', label: 'Shed (skillion)' },
  { value: 'secret', label: 'Secret roof (hidden hip)' }, { value: 'secretGable', label: 'Secret roof (hidden gable)' }];
const PLACED_ROOF_MATS = [{ value: '', label: 'as its kind' }, { value: 'sheet', label: 'Metal sheet' }, { value: 'tile', label: 'Tile' }, { value: 'concrete', label: 'Concrete' }, { value: 'thatch', label: 'Thatch (straw)' }];
const PLACED_WALL_MATS = [{ value: '', label: 'as its kind' }, { value: 'render', label: 'Render' }, { value: 'block', label: 'Bare block' }, { value: 'concrete', label: 'Concrete' }, { value: 'glass', label: 'Glass' }, { value: 'metal', label: 'Metal' }];

/** a placed building's roof and walls */
const placedRoofSection = (e: EntityBase) => section('Roof', [
  select('Roof', String(e.data.roof ?? ''), PLACED_ROOFS, (v) => setDataStep(e.id, 'roof', v, 'Roof')),
  select('Roof material', String(e.data.roofMat ?? ''), PLACED_ROOF_MATS, (v) => setDataStep(e.id, 'roofMat', v, 'Roof material')),
  color('Roof colour', String(e.data.roofColour || (e.data.roofMat === 'thatch' ? '#8b7457' : '#8a5a3c')), (v) => setDataStep(e.id, 'roofColour', v, 'Roof colour')),
  ...(e.data.roofMat === 'thatch' ? [
    slider(`Age${Number(e.data.roofAge) >= 0 ? ' \u2022' : ''}`, Number(e.data.roofAge) >= 0 ? Number(e.data.roofAge) : 0.3, [0, 1, 0.05], (v) => setData(e.id, 'roofAge', v), { history: 'Roof age', key: 'roofAge' }),
    Number(e.data.roofAge) >= 0 && button('Its own age', () => setDataStep(e.id, 'roofAge', -1, 'Roof age')),
    note(THATCH_NOTE, { tone: 'tip' }),
  ] : []),
].filter(Boolean) as Items);
const placedWallsSection = (e: EntityBase) => section('Walls', [
  select('Walls', String(e.data.wallMat ?? ''), PLACED_WALL_MATS, (v) => setDataStep(e.id, 'wallMat', v, 'Walls')),
  wallColour(e, 'Wall colour', '#d8cfc0'),
]);

/** a placed building's width or depth, its reshaped outline stretched with it (in the slider's history step) */
function setPlacedSize(id: string, axis: 'w' | 'd', v: number): void {
  const st = useEditor.getState(), cur = st.entities[id];
  if (cur) st.updateEntity(id, { data: { ...cur.data, ...placedSize(cur, axis, v) } });
}

/** a placed building's pane (src/editor/ui/panel): its kind and size, its roof and walls, the hand-built model it may
 *  stand in for */
function placedPanel(e: EntityBase): Items {
  const d = e.data, r = recOf(e);
  const models = [{ value: '', label: 'none: the generator builds it' }, ...LANDMARKS.map((l) => ({ value: `landmark:${l.id}`, label: l.name.split(':')[0] }))];
  const own = { tone: 'selection' } as const;
  return [tabs('building', [
    tab('general', 'General', [group(e.name, [
        section('Placed building', [
          select('Kind', String(d.category), Object.entries(CATEGORIES).map(([k, c]) => ({ value: k, label: c.label + (c.clay ? ' (Clay)' : '') })),
            (v) => { const c = CATEGORIES[v]; useEditor.getState().pushHistory('Kind'); useEditor.getState().updateEntity(e.id, { name: c.label, data: { ...d, category: v, typ: c.typ, ctx: c.ctx ?? null } }); }),
          row('Footprint', `${r.w.toFixed(1)} × ${r.d.toFixed(1)} m · ${r.floors} floor${r.floors === 1 ? '' : 's'} · ${placedHeight(r).toFixed(1)} m`),
          button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
          note('Move (M), Turn (R) and Stretch (S) place it: stretching sideways changes its footprint, upwards its floors.', { tone: 'tip' }),
        ]),
        section('Size', [
          // (a reshaped one's outline stretched with them: src/editor/modules/buildingShape.tsx)
          slider('Width (m)', Number(d.w), [2, 120, 0.5], (v) => setPlacedSize(e.id, 'w', v), { history: 'Width' }),
          slider('Depth (m)', Number(d.d), [2, 120, 0.5], (v) => setPlacedSize(e.id, 'd', v), { history: 'Depth' }),
          slider('Floors', Number(d.floors), [1, 60, 1], (v) => setData(e.id, 'floors', v), { history: 'Floors' }),
        ]),
        // its outline (src/editor/modules/buildingShape.tsx)
        shapeSection(e),
        section('Stands in for', [
          select('Hand-built model', String(d.model ?? ''), models, (v) => setDataStep(e.id, 'model', v, 'Stands in for')),
          note('Linked to a hand-built model, the model stands, turns and moves with it, and its own shell is not built.'),
        ]),
    ], { ...own, key: 'placed' })], { title: 'What it is, its size and its outline' }),
    tab('roof', 'Roof', [group('Roof', [placedRoofSection(e)], { ...own, key: 'roof' })]),
    tab('walls', 'Walls', [group('Walls', [placedWallsSection(e)], { ...own, key: 'walls' })]),
    tab('concrete', 'Concrete', [group('Concrete', [concreteBit(e)], { ...own, key: 'concrete' })], { title: 'Its concrete: the kind, its age, weathering, algae and damage' }),
  ])];
}

/** a placed building's pane, or one of the city's */
export function buildingsPanel(e: EntityBase): Items {
  return isPlaced(e) ? placedPanel(e) : buildingPanel(e);
}

/** the Materials tab's own (src/editor/panels/materials.tsx): the same sections, its walls, roof and concrete together */
export const buildingMaterials = (e: EntityBase): Items => [
  group('Walls', [isPlaced(e) ? placedWallsSection(e) : wallsSection(e)], { key: 'walls' }),
  group('Roof', [isPlaced(e) ? placedRoofSection(e) : roofSection(e)], { key: 'roof' }),
  group('Concrete', [concreteBit(e)], { key: 'concrete' }),
];
