// The grass's settings as panel items, over any record: the editor's Grass Properties (grass.tsx) and the grass playground
// (src/playground/grass.tsx) show the same ones, so what can be set in the one can be in the other (Kobina, 20 Dec 2026:
// "where are the other grass settings in the playground").
import type { Quality } from '../../core/quality';
import { GRASS_KINDS, GROWS_NAMES, MOW_PATTERNS, PLANT_KINDS, bladesFor, densityAt, type GrassRec, type GrowsOn } from '../../grass/settings';
import { button, buttons, note, section, select, slider, toggle, type Items } from '../ui/panel/items';

/** the record changed by `f` (with `label`: a step of its own to undo) */
export type GrassChange = (f: (r: GrassRec) => GrassRec, label?: string) => void;

/** a cap the preset puts on a setting, for its tooltip */
const capped = (v: number, cap: number, unit: string) => ` This preset draws ${cap}${unit} at most${v > cap ? ' (less than set)' : ''}.`;

const GROWS_HINT: Record<keyof GrowsOn, string> = {
  grass: 'Open grass: fields, lawns, verges, pitches',
  sparse: 'Grass on dirt: farmland, scrub, worn ground',
  forest: 'The woods\' floor, leaf litter: tufts and patches of undergrowth under the trees (Achimota Forest\'s among them), drawn to 32 m, no new growth',
  wetland: 'Marsh, the lagoons\' mud and the mangroves: marsh grass and reeds where there is any',
};

const setter = (change: GrassChange) => (f: (x: GrassRec, v: number) => void) => (v: number) => change((x) => { f(x, v); return x; });

/** about how many blades stand on all-grass ground in view of a camera at eye level (1.7 m, 1080p, the view's width a
 *  quarter of the turn), and how many plants round it */
export function grassCounts(r: GrassRec, q: Quality): { blades: number; plants: number } {
  const b = bladesFor(r, q), px = (2 * Math.tan((31 * Math.PI) / 180)) / 1080;
  let blades = 0;
  for (let d = 0.25; d < b.reach; d += 0.5) blades += densityAt(b, d, 1.7, px) * 2 * Math.PI * d * 0.5 * 0.26;
  if (r.young.on) blades += Math.min(r.young.density, q.grassBlades) * Math.PI * 4 * 4 * 0.26;
  const reach = Math.min(q.grassPlants, b.reach);
  return { blades: Math.round(blades), plants: r.plants.on && q.grassPlants > 0 ? Math.round(r.plants.density * Math.PI * reach * reach * 0.26) : 0 };
}

/** what is the same for every patch, All grass's alone to set: the blades' reach and fullness far off */
export function grassReach(r: GrassRec, q: Quality, change: GrassChange): Items {
  const set = setter(change);
  return [
    slider('Reach', r.reach, [2, 800, 5], set((x, v) => { x.reach = v; }), { suffix: ' m', history: 'Grass reach',
      hint: `How far off blades stand, and how high over the ground they are still drawn; beyond, the ground's grass shader carries on. The same for every patch.${capped(r.reach, q.grassBladeR, ' m')}` }),
    slider('Far fullness', r.cover, [0.5, 12, 0.5], set((x, v) => { x.cover = v; }), { suffix: ' layers', history: 'Grass fullness far off',
      hint: `How many layers of blades may cover the ground far off or seen low: higher is fuller there, and dearer. The same for every patch.${capped(r.cover, q.grassCover, ' layers')}` }),
  ];
}
/** which kinds of ground grow blades, and how much (All grass's) */
export function grassGrowsOn(r: GrassRec, change: GrassChange): Items[number] {
  const set = setter(change);
  return section('Grows on', (Object.keys(GROWS_NAMES) as (keyof GrowsOn)[]).map((k) => slider(GROWS_NAMES[k], Math.round(r.grows[k] * 100), [0, 100, 5],
    set((x, v) => { x.grows[k] = v / 100; }), { suffix: '%', history: `Grass on ${GROWS_NAMES[k].toLowerCase()}`, hint: `${GROWS_HINT[k]}. How much of it grows blades and plants` })),
  { hint: 'How much of each kind of ground grows blades and plants (the ground keeps its own colour beyond them)' });
}

/** The settings' sections; `all`: All grass's (its reach and fullness far off, what grows where). Every setting is
 *  always there, one that counts for nothing just now with a line saying why (Kobina, 20 Dec 2026, of the playground,
 *  which opened on a mown pitch and left out the height, the bumps, the new growth and the plants: "you said you've done
 *  it but did nothing") */
export function grassSettings(r: GrassRec, q: Quality, change: GrassChange, all: boolean): Items {
  const plants = q.grassPlants > 0, set = setter(change);
  // (mown grass is level, with nothing else coming up in it)
  const wait = r.mow.on && note('Mown is on, so these wait: they count when Mown is off.', { inline: true });
  return [
    section('Blades', [
      slider('Density', r.density, [0, 3000, 10], set((x, v) => { x.density = v; }), { suffix: ' /m²', history: 'Grass density',
        hint: r.mow.on ? 'Mown, the turf is as thick as the quality preset draws it from 700 up; lower thins it'
          : `Blades a square metre where the ground is all grass, the same near and far.${capped(r.density, q.grassBlades, ' /m²')}` }),
      ...(all ? grassReach(r, q, change) : []),
    ]),
    section('Height and tufts', [
      r.mow.on && note('Mown: the cut sets the height, so Height waits. Bumpiness counts: 0% cuts every blade to one height.', { inline: true }),
      slider('Height', r.height, [0.05, 3, 0.05], set((x, v) => { x.height = v; }), { suffix: '×', history: 'Grass height',
        hint: 'Times each variety\'s own height (lawns stay mown)' }),
      slider('Bumpiness', Math.round(r.bumpiness * 100), [0, 100, 5], set((x, v) => { x.bumpiness = v / 100; }), { suffix: '%', history: 'Grass bumpiness',
        hint: '0%: every blade the same height; 100%: tufts and tussocks, tall and short side by side. From 30% up the spread is the same and the tufts grow' }),
    ]),
    all && grassGrowsOn(r, change),
    section('Withering', [
      slider('Dried', Math.round(r.wither.amount * 100), [0, 100, 5], set((x, v) => { x.wither.amount = v / 100; }), { suffix: '%', history: 'Grass dried',
        hint: '0%: none; 100%: all of it dried to straw, the ground under it too. Its colour alone: Wilted lays it down' }),
      slider('Wilted', Math.round(r.wither.wilt * 100), [0, 100, 5], set((x, v) => { x.wither.wilt = v / 100; }), { suffix: '%', history: 'Grass wilted',
        hint: '0%: none; 100%: all of it wilted: shorter, laid over, thinner and stiff in the wind, whatever its colour. Where both are set, the lesser lies within the greater' }),
      slider('Patchiness', Math.round(r.wither.patchy * 100), [0, 100, 5], set((x, v) => { x.wither.patchy = v / 100; }), { suffix: '%', history: 'Grass withering patchiness',
        hint: '0%: all of it alike; 100%: dried or wilted patches with green standing grass between, the share of the ground Dried and Wilted say' }),
      slider('Patch size', r.wither.size, [1, 60, 1], set((x, v) => { x.wither.size = v; }), { suffix: ' m', history: 'Withered patch size', hint: 'About how far across the patches are' }),
    ]),
    section('New growth', [
      wait,
      toggle('Short new blades', r.young.on, (v) => change((x) => { x.young.on = v; return x; }, v ? 'New growth on' : 'New growth off'),
        { hint: 'Blades a few centimetres tall, fresh and light, between the grown ones round your feet' }),
      slider('Density', r.young.density, [0, 1500, 10], set((x, v) => { x.young.density = v; }), { suffix: ' /m²', history: 'New growth density' }),
    ]),
    section('Wind and season', [
      slider('Wind', r.wind, [0, 3, 0.05], set((x, v) => { x.wind = v; }), { suffix: '×', history: 'Grass wind',
        hint: 'How hard the wind moves the blades and plants, and how strongly the gusts show' }),
      toggle('Own season', r.season !== null, (v) => change((x) => { x.season = v ? 0.4 : null; return x; }, v ? 'Grass season' : 'Grass season: the game\'s'),
        { hint: 'Off: the game\'s (?season=wet or dry in the address)' }),
      slider('Dryness', Math.round((r.season ?? 0.4) * 100), [0, 100, 5], set((x, v) => { x.season = v / 100; }), { suffix: '%', history: 'Grass season',
        hint: 'Moved, the grass has a season of its own. 0%: the rains, lush and green; 100%: the harmattan, dry, straw tips, more spear-grass plumes' }),
    ]),
    section('Varieties', GRASS_KINDS.map((k, i) => slider(k.name, Math.round((r.kinds[i] ?? 0) * 100), [0, 100, 5],
      set((x, v) => { x.kinds[i] = v / 100; }), { suffix: '%', history: `${k.name} share`, hint: `${k.hint}. Its share against the others` })),
    { open: false, hint: 'The grasses of open ground, verges and lawns, each in patches a few metres across' }),
    section('Plants and flowers', [
      wait,
      !plants && note('Drawn on High and Ultra.', { inline: true }),
      toggle('Plants in the grass', r.plants.on, (v) => change((x) => { x.plants.on = v; return x; }, v ? 'Plants in the grass' : 'No plants in the grass'),
        { hint: 'Weeds, small shrubs and wild flowers in patches, never on roads, paving or floors' }),
      slider('Density', Math.round(r.plants.density * 100), [0, 200, 1], set((x, v) => { x.plants.density = v / 100; }), { suffix: ' /100 m²', history: 'Plants in the grass' }),
      toggle('Flowers', r.plants.flowers, (v) => change((x) => { x.plants.flowers = v; return x; }, v ? 'Flowers on' : 'Flowers off'), { hint: 'Off: leaves only' }),
    ]),
    section('Plant kinds', PLANT_KINDS.map((k, i) => slider(k.name, Math.round((r.plants.mix[i] ?? 0) * 100), [0, 200, 5],
      set((x, v) => { x.plants.mix[i] = v / 100; }), { suffix: '%', history: `${k.name} share`, hint: k.hint })), { open: false }),
  ];
}

/** a patch's mowing: a sports field's or a lawn's even grass, and the pattern the mower leaves */
export function grassMowing(r: GrassRec, change: GrassChange): Items[number] {
  const m = r.mow, set = (f: (x: GrassRec['mow'], v: number) => void) => (v: number) => change((x) => { f(x.mow, v); return x; });
  return section('Mown', [
    toggle('Mown', m.on, (v) => change((x) => { x.mow.on = v; return x; }, v ? 'Grass mown' : 'Grass not mown'),
      { hint: 'Every blade the one height: no tufts, seed heads, new growth or plants, as a sports field or a kept lawn' }),
    slider('Cut at', Math.round(m.height * 1000), [10, 150, 5], set((x, v) => { x.height = v / 1000; }), { suffix: ' mm', history: 'Mown height', hint: 'A football pitch is cut at about 25 to 30 mm, a lawn at 40 to 60' }),
    select('Pattern', String(m.pattern), MOW_PATTERNS.map((p, i) => ({ value: String(i), label: p })), (v) => change((x) => { x.mow.pattern = Number(v); return x; }, 'Mowing pattern'),
      { hint: 'The blades laid over the way the mower went, one swath away, the next back' }),
    slider('Swath', m.width, [0.5, 20, 0.5], set((x, v) => { x.width = v; }), { suffix: ' m', history: 'Mowing swath', hint: 'How wide each stripe is (a football pitch: about 5.5 m)' }),
    slider('Way', m.way, [0, 180, 1], set((x, v) => { x.way = v; }), { suffix: '°', history: 'Mowing way', hint: 'Stripes and squares: the way they run, in degrees clockwise from north' }),
    slider('Strength', Math.round(m.strength * 100), [0, 100, 5], set((x, v) => { x.strength = v / 100; }), { suffix: '%', history: 'Mowing strength', hint: 'How strongly the pattern shows (Plain has none)' }),
    buttons(
      button('Football pitch', () => change((x) => ({ ...x, mow: { on: true, height: 0.03, pattern: 1, width: 5.5, way: m.way, strength: 0.6 } }), 'Football pitch'), { title: 'Cut at 30 mm, in stripes 5.5 m wide; give its nodes a sharp edge too' }),
      button('Kept lawn', () => change((x) => ({ ...x, mow: { on: true, height: 0.045, pattern: 0, width: 1, way: m.way, strength: 0.4 } }), 'Kept lawn'), { title: 'Cut at 45 mm, no pattern' }),
    ),
  ]);
}
