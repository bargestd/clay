// A water feature's Properties (its module: src/editor/modules/waterFeatures.tsx): what it is (its kind), its shape
// (a tiered fountain's or a pond's pool: round or rectangular, its edge; a tiered one's bowls; a deck's pad and grid of
// jets; a wall's style, height and trough), its water (how hard the pumps run, how fast its program loops) and its
// lights at night. A jet or a floating fountain (kinds of their own, Kobina 13 Nov 2026) has its own: where it stands,
// how many it is (one unless set), how high it throws, its lean and Direction (where it points, a compass angle), what it
// does over the loop. A laminar jet (a path: where it springs, then where each arc lands) has all of those (Kobina, 13
// Nov 2026: "put back all the settings and add the direction"), its Lean and Direction moving its nodes, and its arcs,
// its picked nodes' own height, direction and lean.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { pickedNodes, picksVersion, subscribePicks } from '../draw';
import { host } from '../host';
import { rowPts } from '../lines';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, group, note, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import { aimLaminar, flipPath, isFeature, pointJet, poolsNow, recOf, switchJetKind } from '../modules/waterFeatures';
import {
  DECK_PATTERNS, EDGE_PRESETS, FEATURE_DEFAULTS, FEATURE_KINDS, JET_LAYOUTS, JET_SHOWS, WALL_STYLES, bearingOf, bearingOfRot, isFloating, isJetKind, jetPlaces, kindLabel, laminarArcs, pathArcs,
  withDefaults,
  type FeatureKind, type JetPlace, type LaminarNode, type PoolAt, type Stand, type WaterFeatureRec,
} from '../../data/waterFeatures';

const opts = (l: { id: string; label: string }[]) => l.map((o) => ({ value: o.id, label: o.label }));
type Num = (k: string, label: string, v: number, range: [number, number, number?], o?: { suffix?: string; hint?: string }) => ReturnType<typeof slider>;

/** where a jet's stand, in words: "in Tiered's water", "12 in Tiered's water, 4 on its edge", "on the ground" */
function standsIn(places: JetPlace[], pools: PoolAt[]): string {
  const name = (p: number) => (p < 0 ? '' : pools[p].rec.name ?? kindLabel(pools[p].rec.kind));
  const groups = new Map<string, { n: number; text: string }>();
  for (const pl of places) {
    const key = `${pl.pool}:${pl.on}`, P = name(pl.pool);
    const text = pl.on === 'pool' ? `in ${P}'s water` : pl.on === 'bowl' ? `in ${P}'s bowl` : pl.on === 'coping' ? `on ${P}'s edge` : pl.pool >= 0 ? `on the ground, arcing into ${P}` : 'on the ground';
    const g = groups.get(key);
    if (g) g.n++; else groups.set(key, { n: 1, text });
  }
  const list = [...groups.values()];
  if (list.length === 1) return `${places.length === 1 ? 'It stands' : `All ${places.length} stand`} ${list[0].text}.`;
  return `${list.map((g) => `${g.n} ${g.text}`).join(', ')}.`;
}

const AIMS_RING = [{ value: 'in', label: 'To the middle' }, { value: 'out', label: 'Away from the middle' }, { value: 'round', label: 'Round the ring' }];
const AIMS_ONE = [{ value: 'front', label: 'The way it faces' }, { value: 'back', label: 'Away from the way it faces' }];
const COMPASS = '0° north, 90° east, 180° south, 270° west';
/** a jet's data patched (one history step) */
function patch(id: string, p: Partial<WaterFeatureRec>, step: string): void {
  const s = useEditor.getState(), c = s.entities[id];
  if (!c) return;
  s.pushHistory(step);
  s.updateEntity(id, { data: { ...c.data, ...p } });
}
const now = (id: string): EntityBase | null => useEditor.getState().entities[id] ?? null;
/** a compass bearing as a scrub field (deg) */
const bearing = (label: string, v: number, set: (b: number) => void, hint: string) =>
  slider(label, Math.round(v * 10) / 10, [0, 360, 0.5], (b) => set(((b % 360) + 360) % 360), { history: label, scrub: true, suffix: '°', hint });
/** the Kind select of a jet: any jet kind (a laminar jet a path, the rest placed: src/editor/modules/waterFeatures.tsx
 *  switchJetKind) */
const kindSelect = (id: string, kind: FeatureKind) => select('Kind', kind, FEATURE_KINDS.filter((k) => isJetKind(k.id)).map((k) => ({ value: k.id, label: k.label })), (v) => {
  const cur = now(id);
  if (cur && v !== kind) switchJetKind(cur, v as FeatureKind);
}, { hint: FEATURE_KINDS.find((k) => k.id === kind)?.hint });
/** How many: one, a ring, a row; its count and size */
function howMany(id: string, r: ReturnType<typeof withDefaults>, num: Num, laminar: boolean): Items {
  const many = r.layout !== 'one';
  return [section('How many', [
    select('How many', r.layout, opts(JET_LAYOUTS), (v) => patch(id, {
      layout: v as WaterFeatureRec['layout'], count: v === 'one' ? 1 : Math.max(2, r.count > 1 ? r.count : v === 'ring' ? 8 : 5),
      span: v === 'one' ? 0 : r.span || (v === 'ring' ? 2 : 4),
    }, 'How many jets'), { hint: laminar ? 'one is its path: a ring or a row is as many copies of it as set here' : 'one is one: a ring or a row is as many as set here' }),
    many && num('count', 'Count', r.count, [2, 64, 1]),
    many && num('span', r.layout === 'ring' ? 'Ring radius' : 'Row length', r.span, [0.1, 40, 0.01], {
      suffix: 'm', hint: r.layout === 'ring' ? (laminar ? 'round its first node' : 'round its place') : laminar ? 'across the way it points, through its path' : 'across the way it faces, through its place',
    }),
    !many ? note(laminar ? 'One is its path. Draw another for one more, or make this a ring or a row of copies of it here.' : 'Each one placed is one. Place another for one more, or make this a ring or a row of them here.', { tone: 'tip' }) : null,
  ])];
}

/** a placed jet's or a floating fountain's items */
function jetItems(e: EntityBase, rec: WaterFeatureRec, num: Num): Items {
  const r = withDefaults(rec), id = e.id, kind = r.kind;
  const pools = poolsNow(), places = jetPlaces(rec, pools, (x, y) => host().terrain.heightAt(x, y));
  const dry = places.filter((p) => p.on === 'ground').length, ring = r.layout === 'ring';
  const leans = kind === 'bubbler' || kind === 'geyser';
  const aim = ring ? (r.aim === 'front' || r.aim === 'back' ? 'in' : r.aim) : r.aim === 'back' ? 'back' : 'front';
  return [
    section('Kind', [
      kindSelect(id, kind),
      note(standsIn(places, pools), { tone: 'info' }),
      isFloating(kind) && dry ? note(`A floating fountain floats: ${dry === places.length ? (places.length === 1 ? 'it is' : 'they are') : `${dry} of them are`} on dry ground. Move it onto a pool's water.`, { tone: 'warn' }) : null,
    ]),
    ...howMany(id, r, num, false),
    section('Jet', [
      num('jetH', kind === 'tulip' ? 'Bell radius' : 'Height', r.jetH, kind === 'tulip' ? [0.1, 2, 0.01] : [0.1, 25, 0.05], { suffix: 'm', hint: kind === 'tulip' ? 'how wide its bell of water opens' : 'how high it throws at full flow' }),
      leans && num('lean', 'Lean', r.lean, [0, 70, 0.5], { suffix: '°', hint: 'from upright' }),
      leans && r.lean > 0 && select('Leaning', aim, ring ? AIMS_RING : AIMS_ONE, (v) => patch(id, { aim: v as WaterFeatureRec['aim'] }, 'Jet leans')),
      leans && (ring
        ? num('turn', 'Direction', r.turn, [-180, 180, 0.5], { suffix: '°', hint: 'where each points: turned this far round (clockwise) from where its Leaning points it' })
        : bearing('Direction', bearingOfRot(r.rot ?? 0), (b) => { const cur = now(id); if (cur) pointJet(cur, b); }, `where it points (${COMPASS}): it leans that way, or away as its Leaning says`)),
      select('Show', r.show, opts(JET_SHOWS), (v) => patch(id, { show: v as WaterFeatureRec['show'] }, 'Jet show'), { hint: 'what its pump does over the program\'s loop' }),
    ]),
    section('Water', [
      num('flow', 'Pumps', r.flow, [0.2, 1.6, 0.01], { hint: 'how hard its pump runs: 1 as designed, less a trickle' }),
      num('tempo', 'Program speed', r.tempo, [0.2, 4, 0.01], { hint: 'how fast its show loops (1 as designed)' }),
    ]),
    section('Lights', [
      toggle('Lit at night', r.lights !== false, (v) => setDataStep(id, 'lights', v, 'Lights')),
      color('Colour', r.lightColour, (v) => setData(id, 'lightColour', v)),
    ]),
  ];
}

/** a laminar jet's picked nodes' own setting set (undefined: back to the jet's) */
function setNodes(id: string, which: readonly number[], h: number | undefined, step?: string): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  if (step) s.pushHistory(step);
  const n = ((cur.data.local as unknown[] | undefined) ?? []).length, was = (cur.data.nodes as LaminarNode[] | undefined) ?? [];
  const nodes: LaminarNode[] = Array.from({ length: n }, (_, i) => ({ ...(was[i] ?? {}) }));
  for (const i of which) if (i < n) { if (h === undefined) delete nodes[i].h; else nodes[i].h = h; }
  s.updateEntity(id, { data: { ...cur.data, nodes: nodes.some((x) => x.h !== undefined) ? nodes : undefined } });
}

/** a laminar jet's items: all a jet's (its kind, how many, height, lean, leaning, direction, show, pumps, lights) and
 *  its path's: its arcs, its picked nodes' own height, direction and lean, Turn round. Its Lean and Direction are its
 *  path's: setting them moves its landing nodes, dragging those changes them */
function laminarItems(e: EntityBase, rec: WaterFeatureRec, num: Num, picked: number[]): Items {
  const r = withDefaults(rec), id = e.id, pools = poolsNow(), q = rowPts(e), n = q.length, ring = r.layout === 'ring', many = r.layout !== 'one';
  const hAt = (x: number, y: number) => host().terrain.heightAt(x, y);
  const drawn = pathArcs(rec, q, pools, hAt), all = laminarArcs(rec, pools, hAt);
  const name = (p: number) => (pools[p]?.rec.name ?? kindLabel(pools[p]?.rec.kind ?? ''));
  const where = (on: Stand, p: number) => (on === 'pool' ? `${name(p)}'s water` : on === 'bowl' ? `${name(p)}'s bowl` : on === 'coping' ? `${name(p)}'s edge` : 'the ground');
  let lines: string[];
  if (!many) {
    lines = drawn.slice(0, 8).map((a) => `${drawn.length > 1 ? `Arc ${a.i + 1}: from` : 'It springs from'} ${where(a.fromOn, a.fromPool)} ${drawn.length > 1 ? 'to' : 'and lands in'} ${where(a.toOn, a.toPool)}, ${Math.hypot(a.to[0] - a.from[0], a.to[2] - a.from[2]).toFixed(1)} m${drawn.length > 1 ? '' : ' away'}.`);
    if (drawn.length > 8) lines.push(`… and ${drawn.length - 8} more.`);
  } else {
    const g = new Map<string, number>();
    for (const a of all) { const k = `from ${where(a.fromOn, a.fromPool)} to ${where(a.toOn, a.toPool)}`; g.set(k, (g.get(k) ?? 0) + 1); }
    lines = [`${r.count} of them in a ${ring ? 'ring' : 'row'}, ${drawn.length} arc${drawn.length > 1 ? 's' : ''} each: ${[...g].map(([k, c]) => `${c} ${k}`).join(', ')}.`];
  }
  const short = all.filter((a) => a.short);
  const shortText = !short.length ? '' : many ? `${short.length} of its arcs are too long for their height: the water comes down short of where it should land.`
    : `${short.length > 1 ? `Arcs ${short.map((a) => a.i + 1).join(', ')} are` : drawn.length > 1 ? `Arc ${short[0].i + 1} is` : 'It is'} too long for ${short.length > 1 ? 'their' : 'its'} height: the water comes down short of the node.`;
  const aim = r.aim === 'out' || r.aim === 'round' ? r.aim : 'in';
  const wayOf = (i: number) => bearingOf(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]);
  const every = drawn.map((a) => a.i);
  // (the picked nodes an arc springs from: all but the last)
  const springs = picked.filter((i) => i < n - 1), own = springs.map((i) => rec.nodes?.[i]?.h).find((h) => h !== undefined);
  const nodeItems: Items = picked.length ? [
    section(picked.length > 1 ? `${picked.length} nodes` : `Node ${picked[0] + 1}`, springs.length ? [
      slider(own !== undefined ? 'Height' : 'Height (the jet\'s)', own ?? r.jetH, [0.1, 25, 0.05], (v) => setNodes(id, springs, v), { history: 'Height here', scrub: true, suffix: 'm', hint: 'how high the arc that springs from here throws: its top over the higher of its two ends' }),
      own !== undefined && buttons(button('Back to the jet\'s height', () => setNodes(id, springs, undefined, 'Height here'))),
      bearing('Direction', wayOf(springs[0]), (b) => { const cur = now(id); if (cur) aimLaminar(cur, springs, { bearing: b }); }, `where the arc from here points (${COMPASS}): the nodes after it turn round this one`),
      slider('Lean', drawn[springs[0]]?.lean ?? 0, [2, 80, 0.5], (v) => { const cur = now(id); if (cur) aimLaminar(cur, springs, { lean: v }); }, { history: 'Lean here', scrub: true, suffix: '°', hint: 'the arc from here, from upright: where it lands moves out or in, the nodes after it with it' }),
      note('Ctrl/⌘ picks more nodes, Shift a run along it, Delete takes them out. Drag a node to move where it springs or lands.', { tone: 'tip' }),
    ] : [note(`Node ${n} is where the last arc lands: nothing springs from it.`, { tone: 'tip' })]),
  ] : [];
  return [
    ...nodeItems,
    section('Kind', [
      kindSelect(id, r.kind),
      note(lines.join(' '), { tone: 'tip' }),
      shortText ? note(`${shortText} Raise it or bring its nodes closer.`, { tone: 'warn' }) : null,
    ]),
    ...howMany(id, r, num, true),
    section('Jet', [
      num('jetH', 'Height', r.jetH, [0.1, 25, 0.05], { suffix: 'm', hint: 'how high it throws: each arc\'s top over the higher of its two ends (a picked node can set its own). Where it lands stays: its lean changes' }),
      slider('Lean', drawn[0]?.lean ?? 0, [2, 80, 0.5], (v) => { const cur = now(id); if (cur) aimLaminar(cur, every, { lean: v }); }, { history: 'Lean', scrub: true, suffix: '°', hint: 'from upright, every arc\'s: where each lands moves out or in (its nodes with it)' }),
      ring && select('Leaning', aim, AIMS_RING, (v) => patch(id, { aim: v as WaterFeatureRec['aim'] }, 'Jet leans')),
      ring
        ? num('turn', 'Direction', r.turn, [-180, 180, 0.5], { suffix: '°', hint: 'where each points: turned this far round (clockwise) from where its Leaning points it' })
        : bearing('Direction', n > 1 ? wayOf(0) : 0, (b) => { const cur = now(id); if (cur) aimLaminar(cur, [0], { bearing: b }); }, `where it points (${COMPASS}): its path turns round its first node`),
      select('Show', r.show, opts(JET_SHOWS), (v) => setDataStep(id, 'show', v, 'Jet show'), { hint: 'what its pump does over the program\'s loop: a wave or a chase runs through them and along their arcs' }),
      buttons(button('Turn round', () => { const cur = now(id); if (cur) flipPath(cur); }, { title: 'spring from its last node instead, each arc the other way' })),
      note('Its first node is where it springs, each next node where an arc lands and the next springs. Drag the nodes to aim it; double-click its path to put in a node.', { tone: 'tip' }),
    ]),
    section('Water', [
      num('flow', 'Pumps', r.flow, [0.2, 1.6, 0.01], { hint: 'how hard its pump runs: at 1 each arc lands on its node, less falls short of it, more goes past' }),
      num('tempo', 'Program speed', r.tempo, [0.2, 4, 0.01], { hint: 'how fast its show loops (1 as designed)' }),
    ]),
    section('Lights', [
      toggle('Lit at night', r.lights !== false, (v) => setDataStep(id, 'lights', v, 'Lights')),
      color('Colour', r.lightColour, (v) => setData(id, 'lightColour', v)),
    ]),
  ];
}

export function waterFeaturePanel(e: EntityBase): Items {
  // (a laminar jet's picked nodes: the pane follows them)
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds);
  if (!isFeature(e)) return [];
  const rec = recOf(e), r = withDefaults(rec), id = e.id;
  const num: Num = (k, label, v, range, o = {}) => slider(label, v, range, (x) => setData(id, k, x), { history: label, scrub: true, ...o });
  const kind = r.kind;
  const off = host().q.fountains > 0 ? null : note('This quality draws no water features: they are on High and Ultra.', { tone: 'warn' });
  if (kind === 'laminar') {
    const picked = sel.length === 1 && sel[0] === e.id ? pickedNodes() : [];
    return [group(e.name, [...laminarItems(e, rec, num, picked), off], { tone: 'selection', key: 'waterfeature' })];
  }
  if (isJetKind(kind)) return [group(e.name, [...jetItems(e, rec, num), off], { tone: 'selection', key: 'waterfeature' })];
  const pooled = kind === 'tiered' || kind === 'pond', rect = r.shape === 'rect';
  const shape: Items = pooled ? [
    sub('Pool', [
      select('Shape', r.shape, [{ value: 'round', label: 'Round' }, { value: 'rect', label: 'Rectangular' }], (v) => setDataStep(id, 'shape', v, 'Pool shape')),
      rect ? num('poolW', 'Across', r.poolW, [1.2, 80, 0.05], { suffix: 'm', hint: 'the water inside the coping, side to side' })
        : num('radius', 'Radius', r.radius, [1, 60, 0.05], { suffix: 'm', hint: 'the water\'s radius inside the coping' }),
      rect && num('poolD', 'Along', r.poolD, [1.2, 80, 0.05], { suffix: 'm', hint: 'the water inside the coping, front to back' }),
      num('depth', 'Depth', r.depth, [0.08, 4, 0.01], { suffix: 'm', hint: 'of the water, over the tiles' }),
    ]),
    sub('Edge', [
      buttons(...EDGE_PRESETS.map((p) => button(p.label, () => { const s = useEditor.getState(), c = s.entities[id]; if (!c) return; s.pushHistory(`${p.label} edge`); s.updateEntity(id, { data: { ...c.data, ...p.set } }); }, { title: p.hint }))),
      num('copingH', 'Coping height', r.copingH, [0, 1.5, 0.01], { suffix: 'm', hint: 'its top over the ground (0: flush). It stands on the highest ground under its edge; its stone reaches down to the lowest' }),
      num('copingW', 'Coping width', r.copingW, [0.08, 1.5, 0.01], { suffix: 'm' }),
      num('waterDrop', 'Water under it', r.waterDrop, [0.02, 1.5, 0.01], { suffix: 'm', hint: 'the water\'s level under the coping\'s top' }),
      color('Stone', r.stone, (v) => setData(id, 'stone', v)),
      color('Tiles', r.tiles, (v) => setData(id, 'tiles', v)),
    ]),
    kind === 'tiered' && sub('Bowls', [
      num('tiers', 'Tiers', r.tiers, [0, 3, 1], { hint: 'bowls on the pedestal, the widest first, each overflowing in a curtain; they scale with the pool' }),
    ]),
  ] : kind === 'deck' ? [
    sub('Pad', [
      num('w', 'Across', r.w, [1, 40, 0.1], { suffix: 'm' }),
      num('d', 'Along', r.d, [1, 40, 0.1], { suffix: 'm' }),
    ]),
    sub('Jets', [
      num('cols', 'Columns', r.cols, [1, 10, 1]),
      num('rows', 'Rows', r.rows, [1, 8, 1]),
      num('height', 'Height', r.height, [0.3, 6, 0.05], { suffix: 'm' }),
      select('Pattern', r.pattern, opts(DECK_PATTERNS), (v) => setDataStep(id, 'pattern', v, 'Jet pattern')),
    ]),
  ] : [
    sub('Wall', [
      select('Style', r.style, opts(WALL_STYLES), (v) => setDataStep(id, 'style', v, 'Wall style')),
      num('wallH', 'Height', r.wallH, [1, 12, 0.05], { suffix: 'm' }),
      num('trough', 'Trough width', r.trough, [0.4, 4, 0.05], { suffix: 'm', hint: 'the pool at its foot, in front of it' }),
      buttons(button('Flip', () => { const cur = useEditor.getState().entities[id]; if (cur) flipPath(cur); }, { title: 'turn it round: the trough on the other side of its foot' })),
      note('Each straight run of its path is a wall. Drag its nodes to reshape it; double-click its path to add one.', { tone: 'tip' }),
    ]),
  ];
  return [group(e.name, [
    section('Kind', [
      select('Kind', kind, FEATURE_KINDS.filter((k) => k.group === 'feature' && k.id !== 'wall' && kind !== 'wall').map((k) => ({ value: k.id, label: k.label })).concat(kind === 'wall' ? [{ value: 'wall', label: 'Wall' }] : []),
        (v) => {
          const s = useEditor.getState(), cur = s.entities[id];
          if (!cur) return;
          s.pushHistory('Water feature kind');
          // (between a tiered fountain and a pond the pool stays as it is)
          const both = pooled && (v === 'tiered' || v === 'pond');
          s.updateEntity(id, { data: both ? { ...cur.data, kind: v } : { ...cur.data, ...structuredClone(FEATURE_DEFAULTS[v as FeatureKind]), kind: v } });
        }),
      kind === 'wall' ? note('A wall is drawn along its foot; a placed kind cannot become one.', { tone: 'info' }) : null,
    ]),
    section('Shape', shape),
    section('Water', [
      num('flow', 'Pumps', r.flow, [0.2, 1.6, 0.01], { hint: 'how hard the pumps run: 1 as designed, less a trickle' }),
      num('tempo', 'Program speed', r.tempo, [0.2, 4, 0.01], { hint: 'how fast its show of jets loops (1 as designed)' }),
    ]),
    section('Lights', [
      toggle('Lit at night', r.lights !== false, (v) => setDataStep(id, 'lights', v, 'Lights')),
      color('Colour', r.lightColour, (v) => setData(id, 'lightColour', v)),
    ]),
    off,
  ], { tone: 'selection', key: 'waterfeature' })];
}
