// The grass's Properties (the Grass group's row and its All grass row; their module: src/editor/modules/grass.tsx):
// the blades (how thick, how far, how full far off, how tall, how bumpy), the new growth between them, the wind and the
// season, the varieties, the plants and flowers in the grass. Kobina, 9 Nov 2026: "use it [his scrub slider] first in the grass
// properties dock panel. also clean up the grass properties dock panel, it has noise": every number with its unit, the
// description and the preset's cap in its tooltip, no rows of their own; the blades round the camera in the Object
// group; the varieties and the plant kinds shut until opened. Which numbers are scrub fields is the editor's rule (a
// range of few steps: src/editor/ui/ScrubField.tsx); density, reach and the plants' density are Clay's sliders.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, slider, toggle, type Items } from '../ui/panel/items';
import { OBJECT } from '../ui/panel/ObjectGroup';
import { GRASS_ALL, isGrass, isGrassGroup, recOf } from '../modules/grass';
import { host } from '../host';
import { GRASS_KINDS, PLANT_KINDS, bladesFor, defaultGrass, densityAt, type GrassRec } from '../../grass/settings';

/** the row's settings changed by `f`: a field's move (its gesture is one undo step) or, with `label`, a step of its own */
function change(id: string, f: (r: GrassRec) => GrassRec, label?: string): void {
  const e = useEditor.getState().entities[id];
  if (!e) return;
  const next = f(structuredClone(recOf(e)));
  if (label) setDataStep(id, 'rec', next, label); else setData(id, 'rec', next);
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

function grassPanel(e: EntityBase): Items {
  const r = recOf(e), q = host().q, id = e.id;
  const blades = q.grassBlades > 0, plants = q.grassPlants > 0;
  const n = counts(r);
  const set = (f: (x: GrassRec, v: number) => void) => (v: number) => change(id, (x) => { f(x, v); return x; });
  return [
    group(e.name, [
      !blades && note('Blades are drawn on High and Ultra; on this quality the ground\'s grass shader shows the grass.', { inline: true }),
      section('Blades', [
        slider('Density', r.density, [0, 3000, 10], set((x, v) => { x.density = v; }), { suffix: ' /m²', history: 'Grass density',
          hint: `Blades a square metre where the ground is all grass, the same near and far.${capped(r.density, q.grassBlades, ' /m²')}` }),
        slider('Reach', r.reach, [2, 800, 5], set((x, v) => { x.reach = v; }), { suffix: ' m', history: 'Grass reach',
          hint: `How far off blades stand, and how high over the ground they are still drawn; beyond, the ground's grass shader carries on.${capped(r.reach, q.grassBladeR, ' m')}` }),
        slider('Far fullness', r.cover, [0.5, 12, 0.5], set((x, v) => { x.cover = v; }), { suffix: ' layers', history: 'Grass fullness far off',
          hint: `How many layers of blades may cover the ground far off or seen low: higher is fuller there, and dearer.${capped(r.cover, q.grassCover, ' layers')}` }),
        slider('Height', r.height, [0.2, 3, 0.05], set((x, v) => { x.height = v; }), { suffix: '×', history: 'Grass height',
          hint: 'Times each variety\'s own height (lawns stay mown)' }),
        slider('Bumpiness', Math.round(r.bumpiness * 100), [0, 100, 5], set((x, v) => { x.bumpiness = v / 100; }), { suffix: '%', history: 'Grass bumpiness',
          hint: '0%: an even, mown look; 100%: tufts and tussocks, tall and short side by side' }),
      ]),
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
      buttons(button('Reset to defaults', () => change(id, () => defaultGrass(), 'Grass: defaults'), { title: 'Every grass setting back to the defaults' })),
    ], { tone: 'selection', key: 'grass' }),
    group('Object', [
      blades && row('In view at eye level', `about ${fmt(n.blades)} blades${n.plants ? `, ${fmt(n.plants)} plants` : ''}`),
    ], { key: OBJECT }),
  ];
}

/** the All grass row's pane, or the Grass group's (the same: its one row's) */
export function grassPanelOf(e: EntityBase): Items {
  if (isGrass(e)) return grassPanel(e);
  if (isGrassGroup(e)) {
    const all = useEditor.getState().entities[GRASS_ALL];
    return all ? grassPanel(all) : [];
  }
  return [];
}
