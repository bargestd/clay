// The grass's Properties (the Grass group's row, All grass and the patches; their module: src/editor/modules/grass.tsx):
// the blades (how thick, how far, how full far off, how tall, how bumpy), the new growth between them, the wind and the
// season, the varieties, the plants and flowers in the grass; All grass's also what grows on which ground. Kobina, 9 Nov
// 2026: "use it [his scrub slider] first in the grass properties dock panel. also clean up the grass properties dock
// panel, it has noise": every number with its unit, the description and the preset's cap in its tooltip, no rows of
// their own; the blades round the camera in the Object group; the varieties and the plant kinds shut until opened. Which
// numbers are scrub fields is the editor's rule (a range of few steps: src/editor/ui/ScrubField.tsx); density, reach and
// the plants' density are Clay's sliders.
// A patch's pane (and Road grass's) is the same settings less the reach and fullness far off (the blades' levels of
// detail, the same for all the grass) and what grows where; a patch's are its own, and a change goes to every patch picked
// with it (Ctrl or Cmd: the editor's rule). A patch has its fullness besides: how full its outline is of grass.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { button, buttons, group, note, row, section, slider, toggle, type Items } from '../ui/panel/items';
import { OBJECT } from '../ui/panel/ObjectGroup';
import { GRASS_ALL, areaText, effectiveRec, isGrass, isGrassGroup, isGrassPatch, isGrassRoad, patchArea } from '../modules/grass';
import { host } from '../host';
import { GRASS_KINDS, GROWS_NAMES, PATCH_KINDS, PLANT_KINDS, bladesFor, defaultGrass, densityAt, type GrassRec, type GrowsOn } from '../../grass/settings';

/** the rows a change to `id` goes to: it, and the other patches picked with it */
function targets(id: string): string[] {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isGrassPatch(e) || !s.selectedIds.includes(id)) return [id];
  return s.selectedIds.filter((x) => { const o = s.entities[x]; return !!o && isGrassPatch(o); });
}

/** the rows' data changed by `f` (a patch's marked edited: its outline is its grass from then on): a field's move (its
 *  gesture is one undo step) or, with `label`, a step of its own */
function changeData(id: string, f: (d: Record<string, unknown>, e: EntityBase) => Record<string, unknown>, label?: string): void {
  const ids = targets(id);
  if (label) useEditor.getState().pushHistory(label);
  for (const x of ids) {
    const s = useEditor.getState(), e = s.entities[x];
    if (e) s.updateEntity(x, { data: { ...e.data, ...f(e.data, e), ...(isGrassPatch(e) ? { edited: true } : {}) } });
  }
}
/** the rows' settings changed by `f` */
function change(id: string, f: (r: GrassRec) => GrassRec, label?: string): void {
  changeData(id, (_d, e) => ({ rec: f(structuredClone(effectiveRec(e))) }), label);
}

/** about how many blades stand on all-grass ground in view of a camera at eye level (1.7 m, 1080p, the view's width a
 *  quarter of the turn), and how many plants round it */
function counts(r: GrassRec): { blades: number; plants: number } {
  const q = host().q, b = bladesFor(r, q), px = (2 * Math.tan((31 * Math.PI) / 180)) / 1080;
  let blades = 0;
  for (let d = 0.25; d < b.reach; d += 0.5) blades += densityAt(b, d, 1.7, px) * 2 * Math.PI * d * 0.5 * 0.26;
  if (r.young.on) blades += Math.min(r.young.density, q.grassBlades) * Math.PI * 4 * 4 * 0.26;
  const reach = Math.min(q.grassPlants, b.reach);
  return { blades: Math.round(blades), plants: r.plants.on && q.grassPlants > 0 ? Math.round(r.plants.density * Math.PI * reach * reach * 0.26) : 0 };
}
const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1e4 ? `${Math.round(n / 1000)} thousand` : n.toLocaleString());

/** a cap the preset puts on a setting, for its tooltip */
const capped = (v: number, cap: number, unit: string) => ` This preset draws ${cap}${unit} at most${v > cap ? ' (less than set)' : ''}.`;

const GROWS_HINT: Record<keyof GrowsOn, string> = {
  grass: 'Open grass: fields, lawns, verges, pitches',
  sparse: 'Grass on dirt: farmland, scrub, worn ground',
  forest: 'The woods\' floor, leaf litter: tufts and patches of undergrowth under the trees (Achimota Forest\'s among them), drawn to 32 m, no new growth',
  wetland: 'Marsh, the lagoons\' mud and the mangroves: marsh grass and reeds where there is any',
};

/** the settings' sections; `all`: All grass's (its reach and fullness far off, what grows where) */
function settings(id: string, r: GrassRec, all: boolean): Items {
  const q = host().q, plants = q.grassPlants > 0;
  const set = (f: (x: GrassRec, v: number) => void) => (v: number) => change(id, (x) => { f(x, v); return x; });
  return [
    section('Blades', [
      slider('Density', r.density, [0, 3000, 10], set((x, v) => { x.density = v; }), { suffix: ' /m²', history: 'Grass density',
        hint: `Blades a square metre where the ground is all grass, the same near and far.${capped(r.density, q.grassBlades, ' /m²')}` }),
      all && slider('Reach', r.reach, [2, 800, 5], set((x, v) => { x.reach = v; }), { suffix: ' m', history: 'Grass reach',
        hint: `How far off blades stand, and how high over the ground they are still drawn; beyond, the ground's grass shader carries on. The same for every patch.${capped(r.reach, q.grassBladeR, ' m')}` }),
      all && slider('Far fullness', r.cover, [0.5, 12, 0.5], set((x, v) => { x.cover = v; }), { suffix: ' layers', history: 'Grass fullness far off',
        hint: `How many layers of blades may cover the ground far off or seen low: higher is fuller there, and dearer. The same for every patch.${capped(r.cover, q.grassCover, ' layers')}` }),
      slider('Height', r.height, [0.2, 3, 0.05], set((x, v) => { x.height = v; }), { suffix: '×', history: 'Grass height',
        hint: 'Times each variety\'s own height (lawns stay mown)' }),
      slider('Bumpiness', Math.round(r.bumpiness * 100), [0, 100, 5], set((x, v) => { x.bumpiness = v / 100; }), { suffix: '%', history: 'Grass bumpiness',
        hint: '0%: an even, mown look; 100%: tufts and tussocks, tall and short side by side' }),
    ]),
    all && section('Grows on', (Object.keys(GROWS_NAMES) as (keyof GrowsOn)[]).map((k) => slider(GROWS_NAMES[k], Math.round(r.grows[k] * 100), [0, 100, 5],
      set((x, v) => { x.grows[k] = v / 100; }), { suffix: '%', history: `Grass on ${GROWS_NAMES[k].toLowerCase()}`, hint: `${GROWS_HINT[k]}. How much of it grows blades and plants` })),
    { hint: 'How much of each kind of ground grows blades and plants (the ground keeps its own colour beyond them)' }),
    section('New growth', [
      toggle('Short new blades', r.young.on, (v) => change(id, (x) => { x.young.on = v; return x; }, v ? 'New growth on' : 'New growth off'),
        { hint: 'Blades a few centimetres tall, fresh and light, between the grown ones round your feet' }),
      r.young.on && slider('Density', r.young.density, [0, 1500, 10], set((x, v) => { x.young.density = v; }), { suffix: ' /m²', history: 'New growth density' }),
    ]),
    section('Wind and season', [
      slider('Wind', r.wind, [0, 3, 0.05], set((x, v) => { x.wind = v; }), { suffix: '×', history: 'Grass wind',
        hint: 'How hard the wind moves the blades and plants, and how strongly the gusts show' }),
      toggle('Own season', r.season !== null, (v) => change(id, (x) => { x.season = v ? 0.4 : null; return x; }, v ? 'Grass season' : 'Grass season: the game\'s'),
        { hint: 'Off: the game\'s (?season=wet or dry in the address)' }),
      r.season !== null && slider('Dryness', Math.round(r.season * 100), [0, 100, 5], set((x, v) => { x.season = v / 100; }), { suffix: '%', history: 'Grass season',
        hint: '0%: the rains, lush and green; 100%: the harmattan, dry, straw tips, more spear-grass plumes' }),
    ]),
    section('Varieties', GRASS_KINDS.map((k, i) => slider(k.name, Math.round((r.kinds[i] ?? 0) * 100), [0, 100, 5],
      set((x, v) => { x.kinds[i] = v / 100; }), { suffix: '%', history: `${k.name} share`, hint: `${k.hint}. Its share against the others` })),
    { open: false, hint: 'The grasses of open ground, verges and lawns, each in patches a few metres across' }),
    section('Plants and flowers', [
      !plants && note('Drawn on High and Ultra.', { inline: true }),
      toggle('Plants in the grass', r.plants.on, (v) => change(id, (x) => { x.plants.on = v; return x; }, v ? 'Plants in the grass' : 'No plants in the grass'),
        { hint: 'Weeds, small shrubs and wild flowers in patches, never on roads, paving or floors' }),
      r.plants.on && slider('Density', Math.round(r.plants.density * 100), [0, 200, 1], set((x, v) => { x.plants.density = v / 100; }), { suffix: ' /100 m²', history: 'Plants in the grass' }),
      r.plants.on && toggle('Flowers', r.plants.flowers, (v) => change(id, (x) => { x.plants.flowers = v; return x; }, v ? 'Flowers on' : 'Flowers off'), { hint: 'Off: leaves only' }),
    ]),
    r.plants.on && section('Plant kinds', PLANT_KINDS.map((k, i) => slider(k.name, Math.round((r.plants.mix[i] ?? 0) * 100), [0, 200, 5],
      set((x, v) => { x.plants.mix[i] = v / 100; }), { suffix: '%', history: `${k.name} share`, hint: k.hint })), { open: false }),
  ];
}

/** a patch's fullness: how much of its outline grows grass */
function fullnessSlider(e: EntityBase): Items[number] {
  return slider('Fullness', Math.round(Number(e.data.fullness ?? 0.8) * 100), [0, 100, 5], (v) => changeData(e.id, () => ({ fullness: v / 100 })),
    { suffix: '%', history: 'Grass patch fullness', hint: 'How much of the ground in its outline grows grass, in tufts and patches as grass does (as picked: how much its ground did); never on roads, paving, floors or buildings' });
}

function grassPanel(e: EntityBase): Items {
  const r = effectiveRec(e), q = host().q, id = e.id, blades = q.grassBlades > 0;
  const patch = isGrassPatch(e), road = isGrassRoad(e), all = !patch && !road;
  const n = counts(all ? r : { ...r, reach: effectiveRec(useEditor.getState().entities[GRASS_ALL] ?? e).reach });
  const picked = patch ? targets(id).length : 1;
  return [
    group(e.name, [
      !blades && note('Blades are drawn on High and Ultra; on this quality the ground\'s grass shader shows the grass.', { inline: true }),
      all && note('The grass in no patch. A click on grass picks its patch.', { inline: true }),
      road && note('The roads\' grass in no patch: medians, islands, verges, the cuttings\' banks. A click on one picks it as a patch.', { inline: true }),
      patch && note(`Its outline is its grass: drag its nodes (double-click the line for another, a node to take it out), or move, turn and scale it with the gizmo.${picked > 1 ? ` Changes go to the ${picked} patches picked.` : ''}`, { inline: true }),
      patch && section('Grass', [fullnessSlider(e)]),
      ...settings(id, r, all),
      buttons(button('Reset to defaults', () => change(id, () => defaultGrass(), 'Grass: defaults'), { title: 'Every grass setting back to the defaults' })),
    ], { tone: 'selection', key: 'grass' }),
    group('Object', [
      patch && row('Ground', PATCH_KINDS[Number(e.data.kind)]?.name ?? 'Grass'),
      patch && row('Area', areaText(patchArea(e))),
      blades && row('In view at eye level', `about ${fmt(n.blades)} blades${n.plants ? `, ${fmt(n.plants)} plants` : ''}`),
    ], { key: OBJECT }),
  ];
}

/** a grass row's pane, or the Grass group's (All grass's) */
export function grassPanelOf(e: EntityBase): Items {
  if (isGrass(e)) return grassPanel(e);
  if (isGrassGroup(e)) {
    const all = useEditor.getState().entities[GRASS_ALL];
    return all ? grassPanel(all) : [];
  }
  return [];
}
