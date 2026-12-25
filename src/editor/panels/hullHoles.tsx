// A hull hole's Properties, and the Boat section of a placed canoe's (their modules: src/editor/modules/hullHoles.tsx,
// placedAssets.tsx). A hole lets the sea in by its size and how far under it lies; what the boat then does comes from how she is:
// her load, her age, her engine, how many holes and where (wasm/accra-shore boats.rs), never from chance.
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { BLOWS, BOAT, BOAT_RANGE, HOLES_MOST, HOLE_RANGE, howSay, boatDiff, boatOf, engineOf, isBoat, loadRange, usualOf, type BoatSet, type HullHoleRec } from '../../shore/boats';
import { host } from '../host';
import { addHole, changeHole, holeRec, holesIn, isHole } from '../modules/hullHoles';
import { armTool } from '../toolAvailability';
import { button, buttons, check, group, note, row, section, slider, type Item, type Items } from '../ui/panel/items';
import { setDataStep } from '../ui/props';

/** how she is this moment, twice a second */
function useHow(id: string | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!id) return;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [id]);
  return id ? host().floods()?.how(id) ?? null : null;
}
const litres = (v: number): string => (v >= 10 ? v.toFixed(0) : v >= 0.05 ? v.toFixed(1) : v > 0 ? 'less than 0.1' : '0');

/** what is a boat's own, in her asset's Properties; false: not a boat, or none of it at this quality */
export function useBoatSection(e: EntityBase): Item | false {
  const boat = isBoat(String(e.data.assetId ?? '')) && host().q.floodBodies > 0, id = e.id.replace(/^asset:/, ''), how = useHow(boat ? id : null);
  if (!boat) return false;
  const asset = String(e.data.assetId), motor = engineOf(asset), b = boatOf(e.data.boat as BoatSet | undefined, usualOf(asset)), holes = holesIn(e.id), room = holes.length < HOLES_MOST;
  const put = (f: (x: typeof BOAT) => void, label?: string) => {
    const n = { ...b };
    f(n);
    const d = boatDiff(n, usualOf(asset)), s = useEditor.getState();
    if (label) setDataStep(e.id, 'boat', d, label);
    else s.updateEntity(e.id, { data: { ...s.entities[e.id].data, boat: d } });
  };
  return section('Boat', [
    row('How she is', howSay(holes.map(holeRec), how)),
    !!how && how.water > 0.005 && row('Water in her', `${how.water < 1 ? `${(how.water * 1000).toFixed(0)} litres` : `${how.water.toFixed(1)} m³`}, ${Math.round(how.full * 100)}% full`),
    !!how && how.flow > 0.02 && row('Coming in', `${litres(how.flow)} litres a second`),
    !!how && how.down > 0.02 && row('Lower than she was', `${how.down.toFixed(2)} m`),
    slider('Load', b.load, loadRange(asset), (v) => put((x) => { x.load = v; }), { suffix: ' kg', history: 'Boat\'s load', hint: 'Nets, crew, catch: a heavy boat goes down where a light one wallows' }),
    slider('Age', Math.round(b.age * 100), [0, 100, 5], (v) => put((x) => { x.age = v / 100; }), { suffix: '%', history: 'Boat\'s age', hint: 'Old wood is soaked and floats less' }),
    !!motor && check('Engine on', b.engine, (v) => put((x) => { x.engine = v; }, v ? 'Engine on' : 'Engine off'), { hint: motor === 'diesel' ? 'The diesel under her deck, 650 kg; off, she is without it' : 'Its weight at the stern; off, she is without it' }),
    slider('Water already in her', b.water, [BOAT_RANGE.water[0], 4, 0.05], (v) => put((x) => { x.water = v; }), { suffix: ' m³', history: 'Water in the boat' }),
    check('Somebody baling', b.bail, (v) => put((x) => { x.bail = v; }, 'Baling'), { hint: 'A bucket: 12 litres a second' }),
    row('Holes', holes.length ? holes.map((h) => h.name).join(', ') : 'None'),
    buttons(
      room && button('Click a hole in her', () => { armTool('place.hullhole', 'Hull Hole'); }, { title: 'Click her side, wherever it is to be' }),
      room && button('A hole under the water', () => { const h = addHole(e.id); if (h) useEditor.getState().addEntity(h); }, { title: 'One in her side, a third from the bow' }),
      holes.some((h) => !holeRec(h).plug) && button('Board them all up', () => { useEditor.getState().pushHistory('Board the holes up'); for (const h of holes) changeHole(h.id, (r) => { r.plug = true; }); })),
    note('What she does comes from this alone: lightly loaded and sound she fills and wallows, heavy or soaked she goes down.', { inline: true }),
  ], { key: 'boat' });
}

const MADE: [string, () => { r: number; long: number }, string][] = [
  ['Bullet', () => BLOWS.bullet(), 'One centimetre across'], ['Axe', () => BLOWS.blow(), 'A few blows on an old plank'],
  ['Rock', () => BLOWS.rock(60), 'Dragged over one: long, along the planks'], ['Crash', () => BLOWS.crash(150), 'Run into: a big ragged one'],
];
export function hullHolePanel(e: EntityBase): Items {
  const s = useEditor.getState(), how = useHow(isHole(e) ? (e.parentId ?? '').replace(/^asset:/, '') : null);
  if (!isHole(e)) return [];
  const all = s.selectedIds.includes(e.id) ? s.selectedIds.filter((x) => s.entities[x] && isHole(s.entities[x])) : [e.id], r = holeRec(e), boat = s.entities[e.parentId ?? ''];
  const change = (f: (q: HullHoleRec) => void, what?: string) => { if (what) s.pushHistory(what); for (const id of all) changeHole(id, f); };
  const num = (label: string, v: number, range: [number, number, number], f: (q: HullHoleRec, v: number) => void, suffix: string, hint?: string) => slider(label, v, range, (x) => change((q) => f(q, x)), { suffix, hint, history: `Hull hole's ${label.toLowerCase()}` });
  return [group(e.name, [
    all.length > 1 && note(`Changes go to the ${all.length} holes picked.`, { inline: true }),
    section('Hole', [
      row('In', boat?.name ?? 'no boat'),
      !!how && row('The boat', howSay(holesIn(e.parentId ?? '').map(holeRec), how)),
      num('Across', +(r.r * 200).toFixed(1), [HOLE_RANGE.r[0] * 200, HOLE_RANGE.r[1] * 200, 0.2], (q, v) => { q.r = v / 200; }, ' cm'),
      num('Along the planks', r.long, [HOLE_RANGE.long[0], HOLE_RANGE.long[1], 0.1], (q, v) => { q.long = v; }, '×', 'How many times longer than high'),
      num('From the bow', Math.round(r.along * 100), [2, 98, 1], (q, v) => { q.along = v / 100; }, '%'),
      num('Round her', Math.round(r.round), [0, 180, 1], (q, v) => { q.round = v; }, '°', '0 the top of one side, 90 the keel, 180 the top of the other'),
      check('Boarded up', r.plug, (v) => change((q) => { q.plug = v; }, v ? 'Board the hole up' : 'Open the hole'), { hint: 'Boards nailed over it: no more comes in' }),
      buttons(...MADE.map(([n, f, title]) => button(n, () => change((q) => { const b = f(); q.r = b.r; q.long = b.long; }, `A ${n.toLowerCase()}'s hole`), { title })),
        button('Torn otherwise', () => change((q) => { q.seed = (q.seed * 7 + 3) % 997; }, 'Torn otherwise'), { title: 'Another ragged edge' })),
      note('Drag it along the hull, or place it by the numbers.', { inline: true }),
    ]),
  ], { tone: 'selection', key: 'hullhole' })];
}
