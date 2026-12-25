// A Sea life area's Properties, and the Sea life group's (the sea life everywhere else under the water); their module:
// src/editor/modules/seaLife.tsx.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, group, row, section, slider, sub, toggle, type Items } from '../ui/panel/items';
import { areaOf } from '../draw';
import { countsOf, DEFAULT_MIX, DEFAULT_SHOALS, FISH_GROUPS, FISH_NAMES, isSeaLife, isSeaLifeGroup, PLANT_NAMES, ringOf, useSeaLifeCounts } from '../modules/seaLife';
import { host } from '../host';
import { PLANTS } from '../../render/seaLife/species';

/** one number of a list in the row's data (a kind's share, a fish's shoals) */
function setAt(e: EntityBase, k: string, i: number, v: number, def: number[]): void {
  const cur = useEditor.getState().entities[e.id];
  if (!cur) return;
  const l = Array.isArray(cur.data[k]) ? [...(cur.data[k] as number[])] : [...def];
  while (l.length < def.length) l.push(0);
  l[i] = v;
  setData(e.id, k, l);
}

/** an area's pane: what is in it now and a fresh layout, how thick its plants are and of what kinds, its rock
 *  formations, its shoals and chases */
function areaPanel(e: EntityBase): Items {
  useSeaLifeCounts();
  const d = e.data, mix = (d.mix as number[] | undefined) ?? DEFAULT_MIX, shoals = (d.shoals as number[] | undefined) ?? DEFAULT_SHOALS;
  const off = host().q.seaLife <= 0;
  const kinds = (form: boolean) => PLANT_NAMES.flatMap((name, i) => (!!PLANTS[i].formation === form
    ? [slider(name, Number(mix[i] ?? 0), [0, 1, 0.05], (v) => setAt(e, 'mix', i, v, DEFAULT_MIX), { history: name, hint: form ? 'a share of the floor: 1 is a 10 m formation to every 2,500 m²' : 'its share of the plants, against the others; it grows only at its own depths' })]
    : []));
  return [group(e.name, [
    section('Sea life', [
      row('Area', `${(areaOf(ringOf(e)) / 1e4).toFixed(2)} ha`),
      countsOf(e.id) && row('Now', countsOf(e.id)),
      off ? row('Drawn', 'not on this quality') : host().q.seaLifeCap <= 0 && row('Drawn', 'its fish alone on this quality: the plants and rocks on High and Ultra'),
      button('Lay out again', () => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Lay out again')),
    ], { hint: 'Draw it over the water: plants grow on the bed where it is deep enough for each kind and its patches suit it (seagrass on the shallow sand, sargassum and sea lettuce on the rocks near the surface, sea fans, whips and sponges deeper; tape grass in fresh water), and fish swim over it, kept under the water and over the bed. Drag a round handle to reshape it.' }),
    section('Plants', [
      slider('Plants per 100 m²', Number(d.density ?? 150), [0, 600, 5], (v) => setData(e.id, 'density', v), { history: 'Plants' }),
      ...kinds(false),
    ]),
    section('Rock formations', kinds(true), { hint: 'Outcrops and ledges of the coast\'s layered sandstone, piles of boulders, sitting on the bed; plants keep off their feet' }),
    section('Fish', [
      ...FISH_GROUPS.map(([title, idx]) => sub(title, idx.map((i) => slider(`${FISH_NAMES[i]}`, Number(shoals[i] ?? 0), [0, 12, 1], (v) => setAt(e, 'shoals', i, v, DEFAULT_SHOALS),
        { history: 'Shoals', hint: 'groups of it: a shoal, a school, a few by the bed, or one alone (sharks, marlin); fresh water fish only in the lagoons, Weija and the rivers' })))),
      slider('Sardinella in a shoal', Number(d.shoalSize ?? 120), [5, 400, 5], (v) => setData(e.id, 'shoalSize', v), { history: 'Shoal size', hint: 'the others keep their own share of it' }),
      slider('Chases', Number(d.chases ?? 0), [0, 6, 1], (v) => setData(e.id, 'chases', v), { history: 'Chases', hint: 'a great white, a hammerhead, a blue marlin or a school of yellowfin hunting a ball of sardines or mackerel, in water deep enough for it' }),
    ]),
  ], { tone: 'selection', key: 'sealife' })];
}

/** the Sea life group's pane: the sea life everywhere under the water beyond the drawn areas */
function ambientPanel(e: EntityBase): Items {
  const d = e.data, q = host().q, on = !d.ambientOff;
  const none = q.seaLife <= 0 || q.seaAmbient <= 0;
  return [group('Everywhere under the water', [
    section('Sea life', [
      none ? row('Drawn', 'not on this quality') : q.seaLifeCap <= 0 && row('Drawn', 'the fish alone on this quality: the plants and rocks on High and Ultra'),
      toggle('Everywhere under the water', on, (v) => setDataStep(e.id, 'ambientOff', !v, v ? 'Sea life everywhere' : 'Sea life in the areas only'),
        { hint: 'plants, rock formations, shoals, big fish and chases laid out by rules round the camera wherever it goes under the water, the same every time; the drawn areas as well' }),
      on && slider('Density', Number(d.ambientDensity ?? 1), [0, 2, 0.05], (v) => setData(e.id, 'ambientDensity', v), { history: 'Sea life density', hint: 'of the plants, formations and fish, against the quality\'s' }),
      on && slider('Chases', Number(d.ambientChases ?? 1), [0, 3, 1], (v) => setData(e.id, 'ambientChases', v), { history: 'Sea life chases', hint: 'how many predators hunting a bait ball may be drawn at once, against the quality\'s (High 1, Ultra 2)' }),
    ]),
  ], { tone: 'selection', key: 'sealife-ambient' })];
}

/** a Sea life area's pane, or the group's */
export function seaLifePanel(e: EntityBase): Items {
  return isSeaLife(e) ? areaPanel(e) : isSeaLifeGroup(e) ? ambientPanel(e) : [];
}
