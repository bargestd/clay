// The panes of the Sea's parts (their rows: src/editor/modules/seaParts.tsx): what is here now, read while the pane is
// open, then the part's settings. The settings are where they were: the look's on the Sea's own row (world.json
// `settings.sea`), the sea life everywhere on the drawn areas' group (`sealifeAmbient`); a part's pane shows the ones
// that are its own and sets them there, so nothing is kept twice. A kind has its own numbers on its own row.
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { inspect, useInspecting } from '../inspect';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, group, note, row, section, slider, toggle, type Item, type Items } from '../ui/panel/items';
import { fieldItem, type Field } from '../modules/settings';
import { bitsOf, bringBack, goneFrom, whatOf } from '../modules/seaParts';
import { GROUP as AREAS } from '../modules/seaLife';
import { isKind, kindDepth, kindNumbers, SEA, SEA_PART, SEA_PARTS, seaShow, type SeaPart } from '../../render/water/seaParts';
import { FISH, PLANTS } from '../../render/seaLife/species';
import KIT from '../../../tools/fish/kinds.json';
import type { SeaLife } from '../../render/seaLife';
import { seaFields, seaGroupNote } from './sea';
import { drawnItems } from './seaObjects';

// ------------------------------------------------------------------ what is here

export interface Here { drawn: string; n: number; kinds: [string, number][]; tris: number; draws: number; bytes: number }
let life: SeaLife | null = null;

/** what the part takes now, from what drew the last frame */
export function hereNow(id: string): Here {
  const h = host(), g = h.gpuSea(), c = g?.ocean.counts(), o: Here = { drawn: '', n: 0, kinds: [], tris: 0, draws: 0, bytes: 0 };
  if (h.q.seaLife > 0 && !life) void h.seaLife().then((d) => { life = d; });
  const under = (p: string) => { for (let q: string | null = p; q; q = SEA_PART.get(q)?.parent ?? null) if (q === id) return true; return false; };
  // (what a hidden part still holds is told: memory is let go a second after the whole surface is hidden)
  const add = (x: { tris: number; draws: number; bytes: number }, on = true) => { if (on) { o.tris += x.tris; o.draws += x.draws; } o.bytes += x.bytes; };
  if (c) {
    if (under('sea:water')) add(c.water, seaShow.water);
    if (under('sea:foam')) add(c.foam, seaShow.foam);
    if (under('sea:reflections')) add(c.reflections, seaShow.reflections);
  } else {
    const m = h.ocean()?.mesh ?? h.seaPlane();
    if (under('sea:water') && seaShow.water && m.visible) { const i = m.geometry.index; add({ tris: i ? i.count / 3 : 0, draws: 1, bytes: i ? i.array.byteLength : 0 }); }
  }
  const b = bitsOf(id), specks = under('sea:specks');
  if (life && (b.plants || b.fish || specks)) {
    const l = life.partCounts(b.plants, b.fish, specks);
    add(l); o.n = l.n; o.kinds = l.kinds;
  }
  if (life && id === 'sea:hunts') o.n = life.hunts;
  const inWater = (g?.ocean.camDepth ?? -1) > 0, only = SEA_PART.get(id);
  if (id !== SEA && !shownNow(only)) o.drawn = 'No: it is hidden';
  else if (under('sea:haze') || under('sea:shafts') || specks || only?.plant !== undefined || only?.fish !== undefined || id === 'sea:animals' || id === 'sea:plants' || id === 'sea:items' || id === 'sea:hunts') {
    const lives = !under('sea:haze') && !under('sea:shafts') && !specks;
    if (id !== SEA) o.drawn = (lives ? h.q.seaLife <= 0 || (h.q.seaLifeCap <= 0 && !b.fish) : !g) ? 'Not on this quality (High and Ultra)' : lives && !o.n && inWater ? (life ? 'None near the camera' : '…') : inWater || (!seaShow.water && o.n > 0) ? 'Yes' : 'When the camera is in the water';
  } else if (!g && (id === 'sea:reflections' || (id === 'sea:foam' && !h.ocean()))) o.drawn = 'Not on its own on this quality (High and Ultra)';
  else if (id !== 'sea:bed') o.drawn = (g ? g.ocean.visible : true) ? 'Yes' : 'No sea in view';
  return o;
}
function shownNow(p: SeaPart | undefined): boolean {
  const all = useEditor.getState().entities;
  for (let q: string | null = p?.id ?? SEA; q; q = q === SEA ? null : SEA_PART.get(q)?.parent ?? null) if (all[q]?.visible === false) return false;
  return true;
}

const mb = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);
/** whose model a fish is drawn with, and how near that is to the fish it stands for (tools/fish/kinds.json) */
const modelOf = (fish: number): string => { const k = (KIT.kinds as Record<string, { near: string } | undefined>)[FISH[fish].id]; return k ? `the Fish Kit’s: ${k.near.split(/[:;(]/)[0].trim()}` : 'made here'; };
/** the first section of a part's pane; read twice a second, only while the pane is drawn */
export function useHere(id: string): Item {
  const [, again] = useState(0);
  useEffect(() => { const t = setInterval(() => again((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const seen = useInspecting(), o = hereNow(id), p = SEA_PART.get(id), one = isKind(p), hunts = id === 'sea:hunts', counted = o.kinds.length > 0 || one || hunts || id === 'sea:specks';
  const passOnly = id === 'sea:haze' || id === 'sea:shafts' || id === 'sea:underwater';
  return section('What is here', [
    whatOf(id) && note(whatOf(id), { inline: true }),
    o.drawn && row('Drawn now', o.drawn),
    p?.fish !== undefined && row('Model', modelOf(p.fish)),
    counted && row(one ? 'Near the camera' : 'How many', o.n.toLocaleString()),
    ...(one ? [] : o.kinds.map(([k, n]) => row(k, n.toLocaleString(), { key: `n:${k}` }))),
    id === 'sea:bed' ? row('Triangles', 'the ground’s own: it is the same surface') : !passOnly && !hunts && row('Triangles', Math.round(o.tris).toLocaleString()),
    hunts ? row('Draws', 'with the animals’') : passOnly ? row('Draws', 'in the picture’s last pass, while the camera is in the water') : id !== 'sea:bed' && id !== 'sea:reflections' && row('Draws', String(o.draws)),
    id === 'sea:reflections' && row('Draws', 'with the water’s'),
    !passOnly && !hunts && id !== 'sea:bed' && row('Memory', mb(o.bytes)),
    button(seen?.id === id ? 'Inspecting' : 'Inspect', () => void inspect(id), { title: 'Look at it alone, the camera brought to it (or double-click its row)' }),
  ], { key: 'here' });
}

// ------------------------------------------------------------------ the settings each part has

/** the Sea's fields a part shows, by their sections; `open` those shown open */
const LOOK: Record<string, { groups: string[]; open?: string[] }> = {
  'sea:surface': { groups: ['The coast’s own waves', 'Waves', 'Ripples', 'Seen from above', 'Close up', 'Shallows', 'Foam', 'Foam up close', 'Reflections'] },
  'sea:water': { groups: ['Waves', 'Ripples', 'Seen from above', 'Close up', 'Shallows', 'Plain sea', 'Debug'], open: ['Waves', 'Close up', 'Shallows', 'Plain sea'] },
  'sea:foam': { groups: ['Foam', 'Foam up close'], open: ['Foam', 'Foam up close'] },
  'sea:reflections': { groups: ['Reflections'], open: ['Reflections'] },
  'sea:underwater': { groups: ['Under the water', 'Seen from under', 'Above and under'], open: ['Under the water', 'Seen from under'] },
  'sea:bed': { groups: ['Shape'], open: ['Shape'] },
};
/** which of the numbers under the water are the haze's, the shafts' and the specks' (the rest: only Underwater's) */
const UNDER: Record<string, RegExp> = { 'sea:haze': /fog|murk|colou?r|tint|scatter|turbid|extinc|ambient|haze/i, 'sea:shafts': /god|shaft|ray|beam|caustic/i, 'sea:specks': /plankton|speck|particle|turbid|murk/i };

function lookOf(id: string): Items {
  const sea = useEditor.getState().entities[SEA];
  if (!sea) return [];
  const has = (f: Field) => f.get() !== undefined;
  const sectionOf = (g: string, fields: Field[], open: boolean): Item | false => fields.length > 0
    && section(g, fields.map((f) => fieldItem(f, sea)), { open, key: g, hint: seaGroupNote(g) || undefined });
  const l = LOOK[id];
  if (l) return l.groups.map((g) => sectionOf(g, seaFields().filter((f) => f.group === g && has(f)), !!l.open?.includes(g)));
  const only = UNDER[id];
  if (!only) return [];
  const mine = seaFields().filter((f) => ['Seen from under', 'Above and under'].includes(f.group) && has(f) && (only.test(f.k) || only.test(f.label)));
  return [sectionOf('Look', mine, true), mine.length === 0 && note('Its look is with the rest of the view from inside: Underwater.', { inline: true })];
}

/** how much lives everywhere under the water, on the drawn areas' group (it was the Sea life group's) */
function everywhere(which: 'life' | 'hunts'): Items {
  const e = useEditor.getState().entities[AREAS], q = host().q;
  if (!e) return [];
  const on = !e.data.ambientOff, none = q.seaLife <= 0 || q.seaAmbient <= 0;
  const chases = slider('Hunts at once', Number(e.data.ambientChases ?? 1), [0, 3, 1], (v) => setData(e.id, 'ambientChases', v),
    { history: 'Hunts at once', hint: 'How many may be drawn at once, against the quality’s (High 1, Ultra 2).' });
  if (which === 'hunts') return [section('Hunts', [none && row('Drawn', 'not on this quality'), on && chases, !on && note('Off with the sea life everywhere: Sea animals.', { inline: true })])];
  return [section('Everywhere in the water', [
    none ? row('Drawn', 'not on this quality') : q.seaLifeCap <= 0 && row('Drawn', 'the fish alone on this quality: the plants and rocks on High and Ultra'),
    toggle('Animals, plants and rocks everywhere', on, (v) => setDataStep(e.id, 'ambientOff', !v, v ? 'Sea life everywhere' : 'Sea life in the drawn areas only'),
      { hint: 'Laid out by rules round the camera wherever it goes under the water, the same every time. Off: only in the drawn areas.' }),
    on && slider('Density', Number(e.data.ambientDensity ?? 1), [0, 2, 0.05], (v) => setData(e.id, 'ambientDensity', v), { history: 'Sea life density', hint: 'Of all of it together; each kind has its own How many.' }),
    button('Drawn areas', () => useEditor.getState().select([AREAS]), { title: 'Stretches of bed drawn by hand, each with its own plants and fish' }),
  ])];
}

/** a kind's own numbers */
function kindItems(e: EntityBase, p: SeaPart): Items {
  const v = kindNumbers(p, e.data as Parameters<typeof kindNumbers>[1]), full = kindDepth(p), deep = Math.max(full[1], v.depth[1]);
  const plant = p.plant !== undefined ? PLANTS[p.plant] : null;
  const mark = (k: string, label: string) => (e.data[k] !== undefined ? `${label} •` : label);
  const reset = () => {
    const d = { ...e.data };
    for (const k of ['many', 'size', 'depth', 'colour']) delete d[k];
    useEditor.getState().updateEntities([e.id], { data: d }, `Reset ${p.name}`);
  };
  return [section('This kind', [
    slider(mark('many', 'How many'), Math.round(v.many * 100), [0, 300, 5], (x) => setData(e.id, 'many', x / 100), { key: 'many', suffix: '%', history: `${p.name}: how many`, hint: 'Against what grows or swims there by itself (100%).' }),
    slider(mark('size', 'Size'), Math.round(v.size * 100), [40, 250, 5], (x) => setData(e.id, 'size', x / 100), { key: 'size', suffix: '%', history: `${p.name}: size`, hint: 'Against its own size (100%).' }),
    slider(mark('depth', 'Lives from (m deep)'), v.depth[0], [0, deep, deep > 60 ? 1 : 0.5], (x) => setData(e.id, 'depth', [Math.min(x, v.depth[1]), v.depth[1]]), { key: 'from', history: `${p.name}: depth` }),
    slider(mark('depth', 'Lives to (m deep)'), v.depth[1], [0, deep, deep > 60 ? 1 : 0.5], (x) => setData(e.id, 'depth', [v.depth[0], Math.max(x, v.depth[0])]), { key: 'to', history: `${p.name}: depth` }),
    plant && color(mark('colour', 'Colour'), v.colour ?? `#${plant.colours[0].toString(16).padStart(6, '0')}`, (x) => setDataStep(e.id, 'colour', x, `${p.name}: colour`), { key: 'colour' }),
    buttons(button('As it was', reset, { title: 'Its own numbers back' }), button('Delete this kind', () => useEditor.getState().removeEntities([e.id]), { title: 'None of it anywhere; it can be brought back from its group' })),
  ], { key: 'kind' })];
}

/** the kinds deleted from a part, to bring back */
export function goneItems(id: string): Items {
  const gone = goneFrom(id);
  if (!gone.length) return [];
  return [section('Deleted', [
    ...gone.map((p) => button(`Bring back ${p.name}`, () => bringBack([p]), { key: `back:${p.id}` })),
    gone.length > 1 && button(`Bring back all ${gone.length}`, () => bringBack(gone)),
  ], { key: 'gone' })];
}

/** a part's pane */
export function seaPartPanel(e: EntityBase): Items {
  const p = SEA_PART.get(e.id), here = useHere(e.id);
  if (!p) return [];
  const inside = SEA_PARTS.filter((q) => q.parent === p.id), living = p.id === 'sea:animals' || p.id === 'sea:plants' || p.id === 'sea:items';
  return [group(p.name, [
    here,
    ...drawnItems(p.id),
    isKind(p) && kindItems(e, p)[0],
    ...(p.id === 'sea:hunts' ? everywhere('hunts') : living ? everywhere('life') : lookOf(p.id)),
    p.id === 'sea:surface' && section('Its parts', [buttons(...inside.map((q) => button(q.name, () => useEditor.getState().select([q.id]))))]),
    ...goneItems(p.id),
  ], { tone: 'selection', key: `part:${p.id}` })];
}
