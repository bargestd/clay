// A river's Properties (its module: src/editor/modules/rivers.tsx), the fountain project's river panel brought over
// (Kobina, 12 Nov 2026: "bring in the settings from fountain's river, well grouped and using the Scrubby slider where fr
// uses 2 inputs"; "add general depth and node level depth overrides"; "add shore settings"): every number is a scrub
// field. Sections in the order the fountain's folders were, its river's own first:
//   River (its width and depth where no node sets its own, flow, rapids; switch its flow), Nodes (what the picked
//   nodes set of their own: width either side, depth, flow, falls, bed, a pinned level; each back to the river's),
//   Shore, Bed, Surface, Ripples, Foam, Falls, Plunge pools, Sea.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { lakesNow } from '../../render/water/lakes';
import { host } from '../host';
import { button, buttons, group, note, row, section, select, slider, sub, toggle, type Items, type SliderItem } from '../ui/panel/items';
import { flipRiver, isRiver, recOf, riverPicked, riverPicksVersion, subscribeRiverPicks } from '../modules/rivers';
import { RIVER_DEFAULTS, RIVER_PARTS, settingsOf, type GameRiverSettings, type RiverNodeRec } from '../../data/rivers';
import { BED_LABELS, TINT_LABELS } from '../../render/fountain/vendor/river/model';
import { MIN_SPEED } from '../../render/fountain/vendor/river/build';

/** the parts a project's rivers have not: their models are the city's (src/player/packs/water.ts) */
const LIFE = new Set<string>(['showWeed', 'showReeds', 'showLilies', 'showFish']);
const MIN_SPEED_LABEL = `${MIN_SPEED} m/s`;
/** a dirty river's layers when it was made clean (this session), to come back to when it is made dirty again */
const trashWas = new Map<string, number>();

type Key = keyof GameRiverSettings;
const opts = (m: Record<string, string>) => Object.entries(m).map(([label, value]) => ({ value, label }));

/** a river's setting changed (its settings keep only what differs from the defaults) */
function setSetting(id: string, k: Key, v: unknown, step?: string): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  if (step) s.pushHistory(step);
  const st = { ...((cur.data.settings as Partial<GameRiverSettings> | undefined) ?? {}) } as Record<string, unknown>;
  if (v === (RIVER_DEFAULTS as unknown as Record<string, unknown>)[k]) delete st[k]; else st[k] = v;
  s.updateEntity(id, { data: { ...cur.data, settings: st } });
}

/** the picked nodes' own setting `k` set (undefined: back to the river's) */
function setNodes(id: string, picked: number[], k: keyof RiverNodeRec, v: unknown, step?: string): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  if (step) s.pushHistory(step);
  const nodes = ((cur.data.nodes as Record<string, unknown>[] | undefined) ?? []).slice();
  for (const i of picked) {
    const n = { ...(nodes[i] ?? {}) };
    if (v === undefined) delete n[k]; else n[k] = v;
    nodes[i] = n;
  }
  s.updateEntity(id, { data: { ...cur.data, nodes } });
}

export function riverPanel(e: EntityBase): Items {
  // (the picked nodes: the pane follows them)
  useSyncExternalStore(subscribeRiverPicks, riverPicksVersion);
  if (!isRiver(e)) return [];
  const r = recOf(e), s = settingsOf(r), id = e.id, project = !!lakesNow();
  const num = (k: Key, label: string, range: [number, number, number?], o: Partial<Pick<SliderItem, 'suffix' | 'hint' | 'precision'>> = {}) =>
    slider(label, Number(s[k]), range, (v) => setSetting(id, k, v), { history: label, scrub: true, ...o });
  const picked = riverPicked().filter((i) => i < r.nodes.length);
  const nodes = picked.map((i) => r.nodes[i]);
  /** a node setting: the first picked node's own, or the river's */
  const own = <T,>(k: keyof RiverNodeRec, river: T): { v: T; set: boolean } => {
    const n = nodes.find((x) => x[k] !== undefined);
    return n ? { v: n[k] as T, set: true } : { v: river, set: false };
  };
  const half = s.width / 2;
  const wl = own('wl', half), wr = own('wr', half), dp = own('depth', s.depth), sp = own('speed', 1), lv = own('level', 0), sl = own('sl', s.taper), sr = own('sr', s.taper);
  const nodeSlider = (k: keyof RiverNodeRec, label: string, o: { v: number; set: boolean }, range: [number, number, number?], suffix?: string, hint?: string) =>
    slider(o.set ? label : `${label} (the river's)`, o.v, range, (v) => setNodes(id, picked, k, v), { history: label, scrub: true, suffix, hint });
  const nodeItems: Items = picked.length ? [
    note(`${picked.length > 1 ? `${picked.length} nodes picked` : `Node ${picked[0] + 1}`}: what one sets here is its own; the rest is the river's. Ctrl/⌘ picks more, Shift a run along it, Delete takes them out.`, { tone: 'info' }),
    sub('Width', [
      nodeSlider('wl', 'Left bank', wl, [0.3, 60, 0.05], 'm', 'from the centre to the left bank, looking downstream'),
      nodeSlider('wr', 'Right bank', wr, [0.3, 60, 0.05], 'm', 'from the centre to the right bank, looking downstream'),
      (wl.set || wr.set) && buttons(button('Back to the river\'s width', () => { setNodes(id, picked, 'wl', undefined, 'Node width'); setNodes(id, picked, 'wr', undefined); })),
    ]),
    sub('Shore', [
      nodeSlider('sl', 'Left shore', sl, [0.2, 40, 0.05], 'm', 'from the left bank\'s edge to the ground as it was (the sand handle out past the orange one)'),
      nodeSlider('sr', 'Right shore', sr, [0.2, 40, 0.05], 'm', 'from the right bank\'s edge to the ground as it was'),
      (sl.set || sr.set) && buttons(button('Back to the river\'s shore', () => { setNodes(id, picked, 'sl', undefined, 'Node shore'); setNodes(id, picked, 'sr', undefined); })),
    ]),
    sub('Depth', [
      nodeSlider('depth', 'Depth', dp, [0.05, 15, 0.05], 'm', 'at the centre, below the water'),
      dp.set && buttons(button('Back to the river\'s depth', () => setNodes(id, picked, 'depth', undefined, 'Node depth'))),
    ]),
    sub('Flow', [
      nodeSlider('speed', 'Flow here', sp, [0.1, 10, 0.05], '×', 'against the river\'s flow speed'),
      select('Falls here', String(nodes[0]?.fall ?? 'auto'), [{ value: 'auto', label: 'Where the ground drops away' }, { value: 'on', label: 'Always' }, { value: 'off', label: 'Never' }],
        (v) => setNodes(id, picked, 'fall', v === 'auto' ? undefined : v, 'Falls here')),
    ]),
    sub('Bed here', [
      select('Made of', String(nodes[0]?.bed ?? ''), [{ value: '', label: 'The river\'s' }, ...opts(BED_LABELS)], (v) => setNodes(id, picked, 'bed', v || undefined, 'Bed here')),
    ]),
    sub('Level', [
      toggle('Level pinned', lv.set, (v) => setNodes(id, picked, 'level', v ? +host().terrain.heightAt(nodes[0].x, nodes[0].y).toFixed(2) : undefined, 'Level pinned'),
        { hint: 'the water\'s level held here; else as the river\'s Water level sets it' }),
      lv.set && nodeSlider('level', 'Level', lv, [-10, 400, 0.01], 'm', 'over the sea'),
    ]),
  ] : [note('Pick a node (pale blue) to set its own width, shore, depth, flow, falls, bed and level. A double-click on its water puts one in; drag a bank\'s handle (orange) to set its width there, the sand one past it for its shore.', { tone: 'tip' })];
  // the water's level: the ground at the river's ends, less how far under it the water stands
  const groundAt = (n: RiverNodeRec | undefined) => (n ? host().terrain.heightAt(n.x, n.y) : 0);
  const first = r.nodes[0], last = r.nodes[r.nodes.length - 1];
  const setMode = (v: string) => {
    if (v === 'set' && (s.levelStart === undefined || s.levelEnd === undefined)) {
      const a = +(groundAt(first) - s.levelBelow).toFixed(2), b = +Math.min(a, groundAt(last) - s.levelBelow).toFixed(2);
      setSetting(id, 'levelMode', v, 'Water level'); setSetting(id, 'levelStart', a); setSetting(id, 'levelEnd', b);
    } else setSetting(id, 'levelMode', v, 'Water level');
  };
  const levelItems: Items = [
    select('Level', s.levelMode, [
      { value: 'ground', label: 'Follows the ground' }, { value: 'even', label: 'Evened out along the ground' }, { value: 'set', label: 'Set at its ends' },
    ], setMode, { hint: 'Follows the ground: never uphill, so after a dip it stays as low as the dip. Evened out: as near the ground as it can be without running uphill; rises cut through, dips banked up. Set: you give its level at each end' }),
    s.levelMode !== 'set' && num('levelBelow', 'Under the ground', [-2, 6, 0.01], { suffix: 'm', hint: 'how far under the ground at its centre the water stands (less than 0: over it, banked up)' }),
    s.levelMode === 'set' && slider('At its start', s.levelStart ?? 0, [-10, 400, 0.01], (v) => setSetting(id, 'levelStart', v), { history: 'Level at its start', scrub: true, suffix: 'm', hint: `over the sea; the ground there is ${groundAt(first).toFixed(2)} m` }),
    s.levelMode === 'set' && slider('At its end', s.levelEnd ?? 0, [-10, 400, 0.01], (v) => setSetting(id, 'levelEnd', v), { history: 'Level at its end', scrub: true, suffix: 'm', hint: `over the sea; the ground there is ${groundAt(last).toFixed(2)} m. Never above its start: it does not run uphill` }),
    s.levelMode === 'set' && buttons(
      button('Start at the ground', () => setSetting(id, 'levelStart', +(groundAt(first) - 0.28).toFixed(2), 'Level at its start'), { title: 'its start\'s level 28 cm under the ground there' }),
      button('End at the ground', () => setSetting(id, 'levelEnd', +(groundAt(last) - 0.28).toFixed(2), 'Level at its end'), { title: 'its end\'s level 28 cm under the ground there' }),
    ),
    s.levelMode === 'set' && s.levelEnd !== undefined && s.levelStart !== undefined && s.levelEnd > s.levelStart && note('Its end is over its start: it runs level from its start. Switch its flow to run it the other way.', { tone: 'warn' }),
    note('A node can pin its own level (Nodes ▸ Level). Where the water stands over the ground its bed and banks are built up.', { tone: 'info' }),
  ];
  const items: Items = [
    section('River', [
      sub('Size', [
        num('width', 'Width', [0.6, 120, 0.05], { suffix: 'm', hint: 'bank to bank, where a node sets none of its own' }),
        num('depth', 'Depth', [0.05, 15, 0.05], { suffix: 'm', hint: 'at the centre below the water, where a node sets none of its own' }),
      ]),
      sub('Water level', levelItems),
      sub('Flow', [
        num('flow', 'Flow speed', [0.02, 15, 0.01], { suffix: 'm/s', hint: `its speed where it is its usual width and level; faster where narrow or steep (${MIN_SPEED_LABEL} all but still)` }),
        num('rapids', 'Rapids on slopes', [0, 6, 0.01], { hint: 'how readily steep ground turns it white' }),
        buttons(button('Switch flow direction', () => { const cur = useEditor.getState().entities[id]; const why = cur ? flipRiver(cur) : null; if (why) useEditor.getState().setStatus(why); }, { title: 'run the other way: its nodes reversed, its banks swapped' })),
      ]),
    ]),
    section('Nodes', nodeItems),
    section('Parts', [
      ...RIVER_PARTS.filter((pt) => !project || !LIFE.has(pt.key)).map((pt) => toggle(pt.label, s[pt.key] !== false, (v) => setSetting(id, pt.key, v, `${v ? 'Show' : 'Hide'} ${pt.label.toLowerCase()}`), { hint: pt.hint || undefined })),
      note('A part hidden is not drawn (its water, its falls) or not made (the rest: the river is built again). Saved with the river.', { tone: 'info' }),
    ], { hint: 'show or hide each part of the river' }),
    section('In the river', [
      sub('Rocks', [
        num('rocks', 'How many', [0, 60, 0.5], { suffix: '/100 m', hint: 'rocks a 100 m of the river; the water foams and wakes round them' }),
        num('rockSize', 'Size', [0.2, 3, 0.05], { suffix: 'm' }),
        num('rockOut', 'Standing out of the water', [0, 1, 0.01], { hint: 'the share of them whose tops are out of the water' }),
      ]),
      ...(project ? [] : [
      sub('Plants under the water', [
        num('weed', 'Tape grass', [0, 300, 1], { suffix: '/100 m²', hint: 'on the bed where it is not too fast or too deep for light' }),
        num('weedSize', 'Size', [0.3, 3, 0.01], { suffix: '×' }),
      ]),
      sub('Plants out of the water', [
        num('reeds', 'Along each edge', [0, 300, 1], { suffix: '/100 m', hint: 'clumps along the water\'s edge, on the bank and in the shallows' }),
        select('Which', s.reedKind, [{ value: 'reeds', label: 'Reeds' }, { value: 'papyrus', label: 'Papyrus' }, { value: 'mixed', label: 'Reeds and papyrus' }], (v) => setSetting(id, 'reedKind', v, 'Plants out of the water')),
        num('reedSize', 'Height', [0.5, 5, 0.05], { suffix: 'm' }),
      ]),
      sub('Floating plants', [
        num('lilies', 'Water lilies', [0, 100, 0.5], { suffix: '/100 m²', hint: 'on slack, shallow water, most by the banks' }),
        num('lilyFlowers', 'In flower', [0, 1, 0.01]),
      ]),
      sub('Fish', [
        num('fish', 'Groups', [0, 20, 0.1], { suffix: '/100 m', hint: 'where the water is deep enough for them' }),
        select('Which', s.fishKind, [{ value: 'tilapia', label: 'Blackchin tilapia' }, { value: 'catfish', label: 'Silver catfish' }, { value: 'mudfish', label: 'Mudfish' }, { value: 'mixed', label: 'All three' }], (v) => setSetting(id, 'fishKind', v, 'Fish')),
      ]),
      host().q.riverLife > 0 ? null : note('This quality draws no plants or fish in rivers (they are on High and Ultra); rocks are drawn.', { tone: 'warn' }),
      ]),
    ], { open: false }),
    // (the fountain project's "dirty river (trash afloat)" folder, Kobina's, 16 Nov 2026: trash in four layers, each
    // built on the one before; the river is built again)
    project ? null : section('Dirty river', [
      toggle('Dirty river', s.trash > 0, (v) => {
        if (!v && s.trash > 0) trashWas.set(id, s.trash);
        setSetting(id, 'trash', v ? (trashWas.get(id) ?? 4) : 0, v ? 'Dirty river' : 'Clean river');
      }, { hint: 'trash afloat on it: bottles, bags, wrappers, cups, cans, foam, planks, sticks, paper, flip-flops, balls, tyres' }),
      s.trash > 0 ? num('trash', 'Layers', [0, 4, 0.01], { hint: '1 scattered, 2 patches, 3 heaps drifting, 4 heaps caught: each on the one before; between two whole numbers the next comes in' }) : null,
      s.trash > 0 ? sub('How much of each', [
        num('trashScatter', '1 Scattered evenly', [0, 4, 0.01], { suffix: '×', hint: 'over the whole river, each piece drifting on its own' }),
        num('trashPatches', '2 Patches', [0, 4, 0.01], { suffix: '×', hint: 'places where there is more, drifting together' }),
        num('trashHeaps', '3 Heaps drifting', [0, 4, 0.01], { suffix: '×', hint: 'rafts of trash piled up, drifting down whole' }),
        num('trashCaught', '4 Heaps caught', [0, 4, 0.01], { suffix: '×', hint: 'staying put: against the rocks standing in it, along slack banks, at its end' }),
      ]) : null,
      s.trash > 0 ? num('trashSize', 'Size', [0.3, 3, 0.01], { suffix: '×', hint: 'of the pieces' }) : null,
      host().q.riverTrash > 0 ? null : note('This quality draws no trash on rivers (it is on High and Ultra).', { tone: 'warn' }),
    ], { open: s.trash > 0, hint: 'trash afloat on it' }),
    section('Shore', [
      sub('Banks', [
        num('taper', 'Shore length', [0.2, 40, 0.05], { suffix: 'm', hint: 'from the water\'s edge to the ground as it was, where a node sets none of its own (the sand handles)' }),
        num('profile', 'Bed: V to flat', [0, 1, 0.01], { hint: '0 a V across, 1 flat-bottomed' }),
        num('shoreRise', 'Bank over the water', [0, 1, 0.01], { suffix: 'm', hint: 'how high the bank stands over the water at its edge' }),
        num('shoreBeach', 'Beach up the bank', [0, 6, 0.05], { suffix: 'm', hint: 'how far the bed\'s sand and stones run up the bank' }),
      ]),
      sub('Water\'s edge', [
        num('shoreWet', 'Wet line', [0, 0.6, 0.005], { suffix: 'm', hint: 'how high the dark wet band reaches over the water' }),
        num('shoreLap', 'Lapping', [0, 4, 0.01], { suffix: '×', hint: 'how far the small waves run up the bank and back' }),
        num('shoreFoam', 'Foam along it', [0, 4, 0.01], { suffix: '×' }),
      ]),
    ]),
    section('Bed', [
      select('Made of', s.bed, opts(BED_LABELS), (v) => setSetting(id, 'bed', v, 'Bed')),
      num('bedFade', 'Change between nodes', [0.03, 1, 0.01], { hint: 'how much of the way between two nodes one kind takes to give way to the next' }),
      num('bedScale', 'Stone size', [0.3, 3, 0.01], { suffix: '×' }),
      num('bedRelief', 'Lumpiness', [0, 3, 0.01], { suffix: '×' }),
    ], { open: false }),
    section('Surface', [
      select('Colour', s.tint, opts(TINT_LABELS), (v) => setSetting(id, 'tint', v, 'Colour')),
      num('clarity', 'Clarity', [0.1, 15, 0.05], { suffix: 'm', hint: 'how far you see into it' }),
      num('milk', 'Milkiness', [0, 4, 0.01], { hint: 'what is held in it: it hides the bed and sends light back' }),
      num('smoothness', 'Smoothness', [0, 1, 0.01]),
      num('glitter', 'Glitter', [0, 6, 0.01]),
      num('sparkle', 'Spark size', [0.3, 5, 0.01], { suffix: '×' }),
      num('refraction', 'Refraction', [0, 6, 0.01]),
      num('reflection', 'Reflection', [0, 2, 0.01]),
      num('leaves', 'Leaves afloat', [0, 4, 0.01]),
      num('caustics', 'Light on the bed', [0, 6, 0.01]),
    ], { open: false }),
    section('Ripples', [
      num('rippleSize', 'Ripple size', [0.2, 6, 0.01], { suffix: '×' }),
      num('ripples', 'Flat to choppy', [0, 6, 0.01]),
      num('rippleSwell', 'Undulations', [0, 10, 0.01], { suffix: '×' }),
      num('rippleFlow', 'Riding the flow', [0, 10, 0.01], { suffix: '×' }),
      num('rippleFine', 'Fine wavelets', [0, 10, 0.01], { suffix: '×' }),
      num('riffles', 'Even to patchy', [0, 4, 0.01]),
      num('rippleRings', 'Rings at a fall\'s foot', [0, 10, 0.01], { suffix: '×' }),
      num('roughWaves', 'Rough water: waves', [0, 10, 0.01], { suffix: '×' }),
    ], { open: false }),
    section('Foam', [
      num('foam', 'How much', [0, 5, 0.01]),
      num('foamSize', 'Bubble size', [0.3, 5, 0.01], { suffix: '×' }),
      num('foamFroth', 'Froth between bubbles', [0, 4, 0.01]),
      num('foamLife', 'How long it lasts', [0.3, 6, 0.01], { suffix: '×' }),
    ], { open: false }),
    section('Falls', [
      sub('Sheet', [
        num('fallThickness', 'Thickness', [0, 3, 0.01], { suffix: 'm' }),
        num('fallSmoothness', 'Smoothness', [0, 1, 0.01], { hint: '0 white water, 1 a glass sheet' }),
        num('fallLip', 'Lip: cut to rock', [0, 1, 0.01]),
        num('fallMist', 'Mist', [0, 5, 0.01]),
      ]),
      sub('Glass and white', [
        num('fallGlass', 'Glass base', [0, 1, 0.01]),
        num('fallClear', 'Glass opacity', [0, 1.5, 0.01]),
        num('fallStreaks', 'Glass streaks', [0, 2, 0.01]),
        num('fallWhite', 'White amount', [0, 2, 0.01]),
        num('fallWhiteOpacity', 'White opacity', [0, 2, 0.01]),
      ]),
      sub('Throw', [
        num('fallThrow', 'Throw out', [0.1, 3, 0.01], { suffix: '×' }),
        num('fallThrowFlow', 'Throw vs flow', [0, 1, 0.01]),
      ]),
    ], { open: false }),
    section('Plunge pools', [
      num('plungeHeight', 'Water thrown up', [0, 8, 0.01], { suffix: '×' }),
      num('plungeChop', 'Crests: round to folded', [0, 8, 0.01]),
      num('plungeSink', 'Sinks where it lands', [0, 8, 0.01], { suffix: '×' }),
      num('plungeTurbulence', 'Stirring', [0, 8, 0.01], { suffix: '×' }),
      num('plungeFoam', 'Foam and air made', [0, 8, 0.01], { suffix: '×' }),
    ], { open: false }),
    section('Sea', [
      select('Joins the sea', s.sea, [{ value: 'auto', label: 'Where its mouth is at the sea' }, { value: 'on', label: 'Always' }, { value: 'off', label: 'Never' }], (v) => setSetting(id, 'sea', v, 'Joins the sea')),
      num('seaReach', 'Plume reach', [0, 2000, 1], { suffix: 'm', hint: 'how far its water runs out over the sea before it is mixed in' }),
      num('seaSpread', 'Plume spread', [0.5, 12, 0.05], { suffix: '×', hint: 'how wide it fans out, against its mouth' }),
      num('seaMix', 'Mixing', [0, 1, 0.01], { hint: 'how soon it is mixed into the sea: 0 slowly, 1 at once' }),
      num('seaTint', 'Plume colour', [0, 1, 0.01], { hint: 'how much of its own colour the plume keeps' }),
    ], { open: false }),
    row('Nodes', String(r.nodes.length)),
    host().q.fountains > 0 ? null : note('This quality draws no rivers of this kind: they are on High and Ultra.', { tone: 'warn' }),
  ];
  return [group(e.name, items, { tone: 'selection', key: 'river' })];
}
