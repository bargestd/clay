// A bridge's Properties (its module: src/editor/modules/bridgePaths.tsx; Kobina, 12 Nov 2026: "it should have all the
// setting needed for a bridge. piers settings, retaining walls. make it possible to place piers by nodes and customise
// each pier. guard rails"; later: "bring in the road settings since they work together. all road settings groups
// grouped under one panel group, and head, colored for distinction ... some panel group sections should be grouped
// under different logical groupings"; 13 Nov: "why is the kerb and foot way setting for both sides only. why is the
// pavement material only 2. did you check the drawn hand drawn road tool and it's options? i see no side walk controls
// and bus stop settings. look at the roads tool", "I should be able to manage rails like retaining walls", "slight
// changes on the deck level slider changes the bridge shape dramatically ... make it a scrubby slider"; 18 Dec: the same
// settings on every road, in compact tabs). Its tabs, as config (src/editor/ui/panel):
//   Node               the picked nodes: their height (scrub fields on a range that holds still), the retaining wall
//                      under them, their guard rails left and right (the bridge's, or their own: kind, height, posts),
//                      their pier and its cap
//   Road, Surface, Markings, Sides, Furniture
//                      the road on the deck, in every road's tabs (./roadTabs.ts; amber heads). Its look starts from the
//                      road it carries and follows it, but for what is set here. The deck is as wide as the road
//   Bridge             its line, its deck, its ends
//   Rails              its guard rails (the bridge's and the ones of its own)
//   Piers              the pier every node stands on unless it has its own, its cap, its footing
//   Walls              the walls it has (each picks its nodes), walls put where it is low, the look of new walls
//   Concrete           its concrete's kind, age, weathering and damage
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { pickNodes, pickedNodes, picksVersion, subscribePicks, type Pt } from '../draw';
import { host } from '../host';
import { rowPts } from '../lines';
import {
  addStop, addWall, bridgeFacts, carriedRec, isBridgePath, railsOf, recOf, removeRail, removeStop, removeWall, setBridgePts, setNodes, setRail,
  setSettings, setStopLook, setWall, stationsOfRow, stretchesOf, wallsOf, wallsWhereLow, type NodeProps,
} from '../modules/bridgePaths';
import { selectRoad } from '../modules/cityRoads';
import { lookModel, paintSection, surfaceItems } from './roadLook';
import { roadSides } from './roadSides';
import { ROAD_TABS, roadTabs, type RoadTabsOf } from './roadTabs';
import { openPanelTab, panelTab } from '../ui/panel/Panel';
import { ROAD_CLASSES, ROAD_CLASS_IDS, resolveRoadProfile, type RoadClassId } from '../vendor/roads/roadClasses';
import { baseLook, roadOf } from '../../bridges/road';
import {
  CAP_LABELS, CAP_OF_SHAPE, CAP_STYLES, DECK_KINDS, DECK_LABELS, PIER_LABELS, PIER_SHAPES, RAIL_KINDS, RAIL_LABELS, WALL_KINDS, WALL_LABELS,
  deckDepth, extentsOf, isSlope, pierOf, railOf, roadWidth, settingsOf,
  type BridgeSettings, type CapStyle, type CentreLine, type DeckKind, type PierShape, type PierSpec, type RailKind, type WallDef, type WallKind, type WallSpec,
} from '../../bridges/types';
import { steepest } from '../../bridges/path';
import { button, buttons, custom, group, note, row, section, select, slider, sub, tab, toggle, type Item, type Items, type SliderItem } from '../ui/panel/items';
import { concreteSection, type ConcreteOf } from '../ui/look/concreteItems';
import { defaultConcrete } from '../../surface/look';

const CENTRE_OPTIONS: { value: CentreLine; label: string }[] = [{ value: 'auto', label: "As the road's class" }, { value: 'none', label: 'None' }, { value: 'dash', label: 'Dashed' }, { value: 'solid', label: 'Solid' }];
const CLASS_OPTIONS = ROAD_CLASS_IDS.filter((id) => ROAD_CLASSES[id]).map((id) => ({ value: id, label: ROAD_CLASSES[id].label }));
const RAIL_OPTIONS = RAIL_KINDS.map((k) => ({ value: k, label: RAIL_LABELS[k] }));
/** the road's band: amber, set apart from the bridge's own (Kobina: "head, colored for distinction") */
const ROAD_HUE = '#f0a830';
const r2 = (v: number, d = 2) => +v.toFixed(d);
/** a slider drawn as a scrub field: drag it, drag its label to nudge (Shift ten times, Alt a tenth), click to type */
const scrub = (label: string, value: number, range: [number, number, number], onChange: (v: number) => void, o: Omit<SliderItem, 'type' | 'label' | 'value' | 'min' | 'max' | 'step' | 'onChange'> = {}) =>
  slider(label, value, range, onChange, { ...o, scrub: true });

/** a bridge's concrete as its look is kept (its record's settings) */
export const bridgeConcrete = (e: EntityBase): ConcreteOf => ({
  look: settingsOf(recOf(e)).surfaceLook, base: defaultConcrete(recOf(e).id), history: 'Bridge',
  put: (next, label) => setSettings(e, { surfaceLook: next }, label ?? undefined),
});

// ------------------------------------------------------------------ what the buttons do
/** nodes put in along the open stretches so no pier is further than `span` from the next, as one step */
function fillInPiers(e: EntityBase, span: number): void {
  const q = rowPts(e), props = (e.data.nodes as NodeProps[]) ?? [];
  const out: Pt[] = [];
  let added = 0;
  for (let k = 0; k + 1 < q.length; k++) {
    out.push(q[k]);
    if (props[k]?.wall || props[k]?.fill) continue;
    const a = q[k], b = q[k + 1], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / span - 1e-6);
    for (let j = 1; j < m; j++) { out.push([r2(a[0] + ((b[0] - a[0]) * j) / m), r2(a[1] + ((b[1] - a[1]) * j) / m)]); added++; }
  }
  out.push(q[q.length - 1]);
  if (!added) { useEditor.getState().setStatus(`No open stretch of it is longer than ${span} m between piers`); return; }
  useEditor.getState().pushHistory('Fill in piers');
  setBridgePts(e.id)(out);
  useEditor.getState().setStatus(`${added} node${added === 1 ? '' : 's'} put in, a pier on each: none further than ${span} m from the next`);
}

/** the middle nodes' heights evened out (each towards the line between its neighbours, a few times over), the ends kept */
function easeClimb(e: EntityBase, which?: readonly number[]): void {
  const props = ((e.data.nodes as NodeProps[]) ?? []).map((p) => ({ ...p }));
  const q = rowPts(e), n = props.length;
  const s = [0];
  for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
  const lo = which?.length ? Math.min(...which) : 0, hi = which?.length ? Math.max(...which) : n - 1;
  for (let pass = 0; pass < 8; pass++) {
    for (let i = Math.max(1, lo + 1); i <= Math.min(n - 2, hi - 1); i++) {
      const f = (s[i] - s[i - 1]) / Math.max(1e-6, s[i + 1] - s[i - 1]);
      const line = props[i - 1].z + (props[i + 1].z - props[i - 1].z) * f;
      props[i].z = +(props[i].z + (line - props[i].z) * 0.5).toFixed(3);
    }
  }
  setNodes(e, props.map((_, i) => i), (_, i) => props[i], 'Ease the climb');
}

/** the picked nodes' heights on a straight climb from the first picked to the last */
function evenClimb(e: EntityBase, which: readonly number[]): void {
  const props = (e.data.nodes as NodeProps[]) ?? [], q = rowPts(e);
  const a = Math.min(...which), b = Math.max(...which);
  if (b - a < 2) return;
  let total = 0;
  const s = [0];
  for (let i = a + 1; i <= b; i++) { total += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); s.push(total); }
  const za = props[a].z, zb = props[b].z;
  setNodes(e, Array.from({ length: b - a + 1 }, (_, k) => a + k), (n, i) => ({ ...n, z: +(za + ((zb - za) * s[i - a]) / Math.max(1e-6, total)).toFixed(3) }), 'Even climb');
}

/** nodes laid on the ground */
function toGround(e: EntityBase, which: readonly number[]): void {
  const q = rowPts(e), g = host().terrain;
  setNodes(e, which, (n, i) => ({ ...n, z: +g.heightAt(q[i][0], q[i][1]).toFixed(3) }), 'On the ground');
}

/** the bridge turned to run the other way: its nodes in the opposite order, left and right changing places (its rails,
 *  its road's sides, its walls' sides, its bus stops' sides) */
export function turnRound(e: EntityBase): void {
  const r = recOf(e), N = r.nodes, n = N.length;
  const nodes = N.map((_, i) => {
    const src = N[n - 1 - i], run = N[n - 2 - i];
    const o: NodeProps & { x: number; y: number } = { x: src.x, y: src.y, z: src.z };
    if (src.z0 !== undefined) o.z0 = src.z0;
    if (src.pier) o.pier = src.pier;
    if (run) {
      if (run.wall) o.wall = run.wall;
      if (run.fill !== undefined) o.fill = run.fill;
      if (run.rr) o.rl = run.rr;
      if (run.rl) o.rr = run.rl;
      if (run.noR) o.noL = true;
      if (run.noL) o.noR = true;
    }
    return o;
  });
  const s = useEditor.getState(), cur = s.entities[e.id];
  s.pushHistory('Turn round');
  const st = { ...((cur.data.settings as Record<string, unknown>) ?? {}) };
  [st.railL, st.railR] = [st.railR, st.railL];
  if (st.railL === undefined) delete st.railL;
  if (st.railR === undefined) delete st.railR;
  const sides = cur.data.sides as { l?: unknown; r?: unknown } | undefined;
  const f = cur.data.furniture as { busStops?: { node: number; side: number }[] } | undefined;
  const walls = wallsOf(cur).map((w) => ({ ...w, left: w.right, right: w.left }));
  s.updateEntity(e.id, { data: {
    ...cur.data, settings: st, walls, nodes: nodes.map(({ x: _x, y: _y, ...p }) => p),
    ...(sides ? { sides: { l: sides.r, r: sides.l } } : {}),
    ...(f?.busStops ? { furniture: { ...f, busStops: f.busStops.map((b) => ({ node: n - 1 - b.node, side: -b.side })) } } : {}),
  } });
  setBridgePts(e.id)(nodes.map((p) => [p.x, p.y] as Pt));
}

/** the road's data changed (the drawn road's keys on the bridge: `label` an undo step, null a slider's drag) */
function setRoad(e: EntityBase, patch: Record<string, unknown>, label: string | null): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  if (label) s.pushHistory(label);
  s.updateEntity(e.id, { data: { ...cur.data, ...patch } });
}

// ------------------------------------------------------------------ the bands
/** a pier's settings: its shape and columns, its cap, its footing (and a node's own: turned, moved across) */
function pierItems(p: PierSpec, set: (patch: Partial<PierSpec>, label?: string) => void, own: boolean): Items {
  const many = p.shape === 'twin' || p.shape === 'portal', capped = p.shape !== 'vee' && p.capStyle !== 'none';
  return [
    sub('Column', [
      select('Shape', p.shape, PIER_SHAPES.map((k) => ({ value: k, label: PIER_LABELS[k] })), (v) => set({ shape: v as PierShape, capStyle: CAP_OF_SHAPE[v as PierShape] }, 'Pier shape')),
      scrub('Width along', r2(p.width), [0.4, 4, 0.05], (v) => set({ width: v }), { history: 'Pier size', suffix: ' m', hint: 'the column\'s size along the deck' }),
      scrub('Thickness across', r2(p.thick), [0.4, 4, 0.05], (v) => set({ thick: v }), { history: 'Pier size', suffix: ' m', hint: 'the column\'s size across the deck' }),
      many && slider('Columns', p.columns, [2, 4, 1], (v) => set({ columns: v }), { history: 'Pier columns' }),
      p.shape !== 'column' && scrub('Reach across', r2(p.reach), [0.2, 1, 0.01], (v) => set({ reach: v }), { history: 'Pier reach', hint: 'how far across the deck the cap, the outer columns or the wall reach, as a part of the deck\'s width' }),
    ]),
    p.shape !== 'vee' && sub('Cap', [
      select('Style', p.capStyle, CAP_STYLES.map((k) => ({ value: k, label: CAP_LABELS[k] })), (v) => set({ capStyle: v as CapStyle }, 'Pier cap')),
      capped && scrub('Height', r2(p.cap), [0.3, 3.5, 0.05], (v) => set({ cap: v }), { history: 'Pier cap', suffix: ' m', hint: 'the cap\'s depth, from its underside to the girder' }),
      capped && scrub('Width along', r2(p.capW), [0, 5, 0.05], (v) => set({ capW: v }), { history: 'Pier cap', suffix: ' m', hint: '0: the column\'s, and 0.3 m more' }),
      capped && p.shape === 'column' && scrub('Reach across', r2(p.reach), [0.2, 1, 0.01], (v) => set({ reach: v }), { history: 'Pier reach', hint: 'how far across the deck the cap reaches, as a part of its width' }),
      capped && p.capStyle === 'flared' && !many && scrub('Upright lip', r2(p.capLip), [0.1, 1.5, 0.05], (v) => set({ capLip: v }), { history: 'Pier cap', suffix: ' m', hint: 'the straight part at the cap\'s top; the rest flares out of the column' }),
      capped && toggle('Bearings', p.bearings, (v) => set({ bearings: v }, 'Pier bearings'), { hint: 'plinths on the cap the girder sits on' }),
    ]),
    sub('Footing', [
      toggle('Footing pad', p.footing, (v) => set({ footing: v }, 'Pier footing'), { hint: 'a pad on the lowest ground under the pier (an open drain\'s floor where it stands in one)' }),
      own && scrub('Turn', r2(p.turn, 0), [-60, 60, 1], (v) => set({ turn: v }), { history: 'Pier turn', suffix: '°', hint: 'turned from square to the deck, to stand along a road under it' }),
      own && scrub('Move across', r2(p.offset), [-8, 8, 0.05], (v) => set({ offset: v }), { history: 'Pier moved', suffix: ' m', hint: 'to the left (+) or right (-) of the road\'s middle, as the bridge runs' }),
    ]),
  ];
}

/** a retaining wall's settings: each side's wall or slope, how steep a slope is, a wall's lean and coping, the riprap's
 *  stones */
function wallItems(w: WallSpec, set: (patch: Partial<WallSpec>, label?: string) => void): Items {
  const kinds = WALL_KINDS.map((k) => ({ value: k, label: WALL_LABELS[k] }));
  const slope = isSlope(w.left) || isSlope(w.right), wall = !isSlope(w.left) || !isSlope(w.right), rip = w.left === 'riprap' || w.right === 'riprap';
  return [
    select('Left side', w.left, kinds, (v) => set({ left: v as WallKind }, 'Wall side')),
    select('Right side', w.right, kinds, (v) => set({ right: v as WallKind }, 'Wall side')),
    buttons(
      button('Both as the left', () => set({ right: w.left }, 'Wall side'), { title: 'the right side the same as the left' }),
      button('Both as the right', () => set({ left: w.right }, 'Wall side'), { title: 'the left side the same as the right' }),
    ),
    slope && scrub('Slope (1 in)', r2(w.slope), [0.5, 4, 0.05], (v) => set({ slope: v }), { history: 'Slope gradient', hint: 'a slope\'s run for each metre it falls: 1.5 is one in one and a half (34°), 1 is 45°, 2 is 27°' }),
    wall && scrub('Lean back', r2(w.batter, 1), [0, 20, 0.5], (v) => set({ batter: v }), { history: 'Wall batter', suffix: '°', hint: 'a wall\'s lean back from upright, its foot out from under its top' }),
    wall && toggle('Coping', w.coping, (v) => set({ coping: v }, 'Wall coping'), { hint: 'a band of concrete along a wall\'s top, standing a little proud of it' }),
    rip && scrub('Stones stand out', r2(w.depth, 3), [0, 0.25, 0.005], (v) => set({ depth: v }), { history: 'Riprap depth', suffix: ' m', hint: 'how far the riprap\'s stones stand out of the grout' }),
    rip && scrub('Stone size', r2(w.stone), [0.2, 1, 0.01], (v) => set({ stone: v }), { history: 'Riprap stones', suffix: ' m', hint: 'the riprap\'s stones, metres across' }),
  ];
}

/** the road on the deck: every road's tabs (./roadTabs.ts), their bands amber; it starts from the road it carries */
function roadOfBridge(e: EntityBase, st: BridgeSettings, which: number[], stopSide: 1 | -1, setStopSide: (v: 1 | -1) => void): Omit<RoadTabsOf, 'node' | 'more'> {
  const S = (patch: Partial<BridgeSettings>, label?: string) => setSettings(e, patch, label);
  const data = { ...e.data, class: e.data.class ?? 'residential' }, profile = resolveRoadProfile(data), spec = ROAD_CLASSES[profile.classId];
  const r = carriedRec(recOf(e)), rd = roadOf(r), ex = extentsOf(r), W = roadWidth(r);
  const ways = (e.data.ways as number[] | undefined) ?? [];
  const node = which.length === 1 ? which[0] : null;
  const look = lookModel(e, {
    base: baseLook(r), shoulder: profile.shoulderWidth > 0, median: rd.median,
    medianFirst: [profile.medianWidth > 0 && toggle('Raised median', rd.median, (v) => setRoad(e, { furniture: { ...((e.data.furniture as object) ?? {}), median: v } }, 'Raised median'), { hint: 'an island down the middle, kerbed' })],
    first: [note(ways.length ? 'What is not set here is as the road it carries has it, and follows it: set that road once and its bridges go with it.' : 'What is not set here is as the city\'s roads have it.', { tone: 'tip' })],
  });
  return {
    name: `${e.name}: its road`, hue: ROAD_HUE,
    road: [section('Road', [
      select('Class', profile.classId, CLASS_OPTIONS, (v) => {
        const next = ROAD_CLASSES[v as RoadClassId];
        // (the class's own lanes and widths with it, as the Road tool does)
        setRoad(e, { class: next.id, lanes: next.defaultLanes, laneWidth: undefined, shoulderWidth: undefined }, 'Road class');
      }),
      slider('Lanes', profile.lanes, [spec.minLanes, spec.maxLanes, 1], (v) => setRoad(e, { lanes: Math.round(v) }, null), { history: 'Bridge lanes' }),
      scrub('Lane width', r2(profile.laneWidth), [1.5, 6, 0.05], (v) => setRoad(e, { laneWidth: v }, null), { history: 'Lane width', suffix: ' m' }),
      scrub('Shoulder', r2(profile.shoulderWidth), [0, 4, 0.05], (v) => setRoad(e, { shoulderWidth: v }, null), { history: 'Shoulder', suffix: ' m' }),
      toggle('One way', profile.oneWay, (v) => setRoad(e, { oneWay: v }, 'One way')),
      note(`The deck is as wide as its road: ${profile.lanes} × ${r2(profile.laneWidth)} m${profile.medianWidth > 0 ? ` + ${r2(profile.medianWidth)} m median` : ''}${profile.shoulderWidth > 0 ? ` + 2 × ${r2(profile.shoulderWidth)} m shoulder` : ''}, ${r2(ex.eL - ex.hw - rd.shoulder, 1)} m of side on the left and ${r2(ex.eR - ex.hw - rd.shoulder, 1)} m on the right: ${r2(W, 1)} m, the rails outside it.`, { inline: true }),
      ways.length > 0 && buttons(button('The road off the bridge', () => selectRoad(ways[0]), { title: `the city road it carries (OSM way ${ways[0]}): its own Properties, where it runs on the ground` })),
    ], { key: 'road' })],
    surface: surfaceItems(look),
    markings: [section('Lines', [
      select('Centre line', st.marks.centre, CENTRE_OPTIONS, (v) => S({ marks: { ...st.marks, centre: v as CentreLine } }, 'Centre line'), { hint: `as the class paints it: ${spec.centre}` }),
      toggle('Lane lines', st.marks.lanes, (v) => S({ marks: { ...st.marks, lanes: v } }, 'Lane lines')),
      toggle('Edge lines', st.marks.edges, (v) => S({ marks: { ...st.marks, edges: v } }, 'Edge lines')),
      !spec.marked && note(`A ${spec.label.toLowerCase()} has no markings.`, { inline: true }),
    ], { key: 'lines' }), paintSection(look)],
    sides: roadSides(e, false),
    furniture: [section('Bus stops', [
      sub('At the node picked', [
        select('Stop side', String(stopSide), [{ value: '1', label: 'Right' }, { value: '-1', label: 'Left' }], (v) => setStopSide(v === '-1' ? -1 : 1)),
        button(node !== null ? `⏹ Bus stop at node ${node + 1}` : '⏹ Pick a node first', () => { if (node !== null) addStop(e, node, stopSide); },
          { title: 'a bay into the footway (as deep as it leaves 0.6 m of footway), a shelter on the footway behind it' }),
      ]),
      ...rd.stops.map((b, i) => button(`✕ Stop · node ${b.node + 1} · ${b.side < 0 ? 'left' : 'right'}`, () => removeStop(e, i), { title: 'Remove this stop', key: `stop:${b.node}:${b.side}` })),
      rd.stops.length > 0 && sub('Bays', [
        scrub('Bay depth', r2(rd.stop.bayDepth, 1), [1, 6, 0.1], (v) => setStopLook(e, { bayDepth: v }, null), { history: 'Bay depth', suffix: ' m' }),
        scrub('Bay length', r2(rd.stop.bayLength, 1), [4, 40, 0.5], (v) => setStopLook(e, { bayLength: v }, null), { history: 'Bay length', suffix: ' m' }),
        scrub('Bay taper', r2(rd.stop.taper, 1), [1, 25, 0.5], (v) => setStopLook(e, { taper: v }, null), { history: 'Bay taper', suffix: ' m' }),
        toggle('Shelter', rd.stop.shelter, (v) => setStopLook(e, { shelter: v }, 'Bus shelter')),
      ]),
      rd.stops.some((b) => !(b.side === 1 ? (e.data.sides as { r?: { on?: { footway?: boolean } } })?.r?.on?.footway : (e.data.sides as { l?: { on?: { footway?: boolean } } })?.l?.on?.footway))
        && note('A stop needs a footway on its side for its bay and shelter: give that side a footway in the Sides tab.', { tone: 'warn' }),
    ], { key: 'stops' }),
    section('Street lights', [
      scrub('Apart', r2(st.lights, 0), [0, 80, 1], (v) => S({ lights: v }), { history: 'Lamps', suffix: ' m', hint: '0: none' }),
      st.lights > 0 && select('Side', st.lightSide, [{ value: 'alternate', label: 'Each side in turn' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }],
        (v) => S({ lightSide: v as BridgeSettings['lightSide'] }, 'Lamp side')),
    ], { key: 'lights' })],
  };
}

/** the bridge's line, deck and ends; and its guard rails */
function bridgeItems(e: EntityBase, st: BridgeSettings): { bridge: Items; rails: Items } {
  const f = bridgeFacts(e), S = (patch: Partial<BridgeSettings>, label?: string) => setSettings(e, patch, label);
  const props = (e.data.nodes as NodeProps[]) ?? [], rails = railsOf(e);
  const span = (id: string) => {
    const ks = props.map((n, k) => (n.rl === id || n.rr === id ? k : -1)).filter((k) => k >= 0);
    return ks.length ? [Math.min(...ks), Math.max(...ks) + 1] : null;
  };
  return { bridge: [group(e.name, [
    section('Line', [
      toggle('Smooth curve', st.smooth, (v) => S({ smooth: v }, 'Bridge curve'), { hint: 'a smooth curve through the nodes, or straight from node to node' }),
      note(`${Math.round(f.length)} m, ${f.nodes} nodes · steepest ${(f.steepest * 100).toFixed(1)} %${f.steepest > 0.08 ? ' (steep for cars: ease the climb)' : ''} · up to ${f.high.toFixed(1)} m over the ground`, { inline: true }),
      note('Drag a node to move it; Ctrl/⌘-drag to raise or lower it (the picked nodes with it). Double-click the line to add a node, a node to take it out. Pick 2 or more nodes for a retaining wall or a guard rail of their own.', { tone: 'tip' }),
      buttons(
        button('Fill in piers', () => fillInPiers(e, 28), { title: 'nodes put in along the open stretches, a pier on each, none more than 28 m apart' }),
        button('Ease the climb', () => easeClimb(e), { title: 'the middle nodes\' heights evened out; the ends stay' }),
      ),
      buttons(
        button('Ends to the ground', () => toGround(e, [0, (e.data.local as Pt[]).length - 1]), { title: 'both ends laid on the ground where they stand' }),
        button('Turn round', () => turnRound(e), { title: 'runs the other way: its left is its right' }),
      ),
    ]),
    section('Deck', [
      select('Girder', st.deck.kind, DECK_KINDS.map((k) => ({ value: k, label: DECK_LABELS[k] })), (v) => S({ deck: { ...st.deck, kind: v as DeckKind } }, 'Deck girder')),
      scrub('Depth', r2(st.deck.depth), [0, 4, 0.05], (v) => S({ deck: { ...st.deck, depth: v } }), { history: 'Deck depth', suffix: ' m', hint: '0: from the road\'s width' }),
      note(`Under the road: ${deckDepth(st, roadWidth(recOf(e))).toFixed(2)} m of girder.`, { inline: true }),
    ]),
    section('Ends', [
      toggle('Abutments', st.abutments, (v) => S({ abutments: v }, 'Abutments'), { hint: 'where an end is up in the air: a face down to the ground and wing walls' }),
    ]),
  ], { tone: 'selection', key: 'bridge' })],
  rails: [group('Guard rails', [
    section('Its rails', [
      sub('The bridge\'s', [
        select('Left', st.railL, RAIL_OPTIONS, (v) => S({ railL: v as RailKind }, 'Guard rail')),
        select('Right', st.railR, RAIL_OPTIONS, (v) => S({ railR: v as RailKind }, 'Guard rail')),
        scrub('Height', r2(st.railScale), [0.5, 2, 0.05], (v) => S({ railScale: v }), { history: 'Guard rail height', hint: 'times the kind\'s own' }),
        scrub('Posts every', r2(st.railPosts, 1), [1, 8, 0.5], (v) => S({ railPosts: v }), { history: 'Rail posts', suffix: ' m', hint: 'a W-beam\'s or a railing\'s posts' }),
      ]),
      rails.length > 0 && sub('Its own', rails.map((rl) => {
        const sp = span(rl.id), sides = [props.some((p) => p.rl === rl.id) && 'left', props.some((p) => p.rr === rl.id) && 'right'].filter(Boolean).join(' and ');
        return sp && {
          ...buttons(
            button(`Rail ${rl.id.replace(/^\D+/, '')} · ${sides} · nodes ${sp[0] + 1}–${sp[1] + 1} · ${RAIL_LABELS[rl.kind]}`, () => pickNodes(Array.from({ length: sp[1] - sp[0] + 1 }, (_, k) => sp[0] + k)),
              { title: 'pick its nodes: its settings in the Node tab' }),
            button('✕', () => removeRail(e, rl.id), { title: 'take this rail away: its stretches have the bridge\'s' }),
          ),
          key: rl.id,
        };
      })),
      note('Pick nodes for a rail of their own (the Node tab, Guard rails). Where another deck meets this one, side by side or end on, the rails between them go.'),
    ]),
  ], { tone: 'selection', key: 'rails' })] };
}

function piersItems(e: EntityBase, st: BridgeSettings): Items {
  const S = (patch: Partial<BridgeSettings>, label?: string) => setSettings(e, patch, label);
  return [group('Piers', [
    section('Where', [
      note('A pier stands at each node under an open stretch where the girder clears the ground by the height below; a node may have its own (pick it), or none.'),
      scrub('Lowest', r2(st.pierMin, 1), [0.5, 8, 0.1], (v) => S({ pierMin: v }), { history: 'Pier lowest', suffix: ' m', hint: 'no pier where the girder is lower than this over the ground' }),
    ]),
    section('The bridge\'s pier', pierItems(st.pier, (patch, label) => S({ pier: { ...st.pier, ...patch } }, label), false)),
  ], { tone: 'selection', key: 'piers' })];
}

function wallsItems(e: EntityBase, st: BridgeSettings, low: number, setLow: (v: number) => void): Items {
  const S = (patch: Partial<BridgeSettings>, label?: string) => setSettings(e, patch, label);
  const props = (e.data.nodes as NodeProps[]) ?? [], walls = wallsOf(e);
  const span = (w: WallDef) => {
    const ks = props.map((n, k) => (n.wall === w.id ? k : -1)).filter((k) => k >= 0);
    return ks.length ? [Math.min(...ks), Math.max(...ks) + 1] : null;
  };
  const legacy = props.some((n, k) => k < props.length - 1 && n.fill && !n.wall);
  return [group('Retaining walls', [
    section('Its walls', [
      walls.length === 0 && !legacy && note('No retaining walls: every stretch is open, on piers. Pick 2 or more nodes and Add retaining wall, or put walls where it is low.', { inline: true }),
      legacy && note('Some stretches are on fill in the bridges\' look (an older record): pick their nodes to give them a wall of their own.', { inline: true }),
      ...walls.map((w) => {
        const sp = span(w);
        return sp && {
          ...buttons(
            button(`Wall ${w.id.replace(/^\D+/, '')} · nodes ${sp[0] + 1}–${sp[1] + 1} · ${WALL_LABELS[w.left].replace(/^\w+: /, '')}${w.right !== w.left ? ` / ${WALL_LABELS[w.right].replace(/^\w+: /, '')}` : ''}`,
              () => pickNodes(Array.from({ length: sp[1] - sp[0] + 1 }, (_, k) => sp[0] + k)), { title: 'pick its nodes: its settings in the Node tab' }),
            button('✕', () => removeWall(e, w.id), { title: 'take this wall away: its stretches open, on piers' }),
          ),
          key: w.id,
        };
      }),
    ]),
    section('Where it is low', [
      scrub('Lower than', r2(low, 1), [0.5, 8, 0.1], setLow, { suffix: ' m', hint: 'stretches with the deck lower than this over the ground', history: false as unknown as string }),
      button('Walls where it is low', () => {
        const n = wallsWhereLow(e, low);
        useEditor.getState().setStatus(n ? `${n} retaining wall${n === 1 ? '' : 's'} put under the stretches lower than ${low} m` : `No open stretch is lower than ${low} m`);
      }, { title: 'a retaining wall under each run of open stretches lower than this, in the look below' }),
    ], { open: false }),
    section('New walls look', [
      note('What a wall put in from here on is: its sides, slopes and stones (each wall then has its own).'),
      ...wallItems(st.wall, (patch, label) => S({ wall: { ...st.wall, ...patch } }, label)),
    ], { open: false }),
  ], { tone: 'selection', key: 'walls' })];
}

/** the guard rail on one side of the picked stretches: the bridge's, or their own (its kind, height, posts) */
function railSide(e: EntityBase, st: BridgeSettings, runs: number[], side: 1 | -1): Items {
  const props = (e.data.nodes as NodeProps[]) ?? [], key = side === 1 ? 'rl' : 'rr', name = side === 1 ? 'Left' : 'Right';
  const ids = [...new Set(runs.map((k) => props[k]?.[key] ?? ''))];
  const rail = ids.length === 1 && ids[0] ? railsOf(e).find((r) => r.id === ids[0]) : undefined;
  const now = railOf(recOf(e), st, props[runs[0]] as never, side);
  const mode = ids.length > 1 ? 'mixed' : rail ? rail.kind : 'bridge';
  return [
    select(name, mode, [...(mode === 'mixed' ? [{ value: 'mixed', label: 'Mixed (as each has it)' }] : []), { value: 'bridge', label: `The bridge's (${RAIL_LABELS[side === 1 ? st.railL : st.railR]})` }, ...RAIL_OPTIONS],
      (v) => { if (v !== 'mixed') setRail(e, runs, side, v === 'bridge' ? null : { kind: v as RailKind }, 'Guard rail'); }),
    rail && rail.kind !== 'none' && scrub(`${name} height`, r2(now.height), [0.5, 2, 0.05], (v) => setRail(e, runs, side, { height: v }, null), { history: 'Guard rail height', hint: 'times the kind\'s own' }),
    rail && (rail.kind === 'wbeam' || rail.kind === 'parapet') && scrub(`${name} posts every`, r2(now.posts, 1), [1, 8, 0.5], (v) => setRail(e, runs, side, { posts: v }, null), { history: 'Rail posts', suffix: ' m' }),
  ];
}

function nodeItems(e: EntityBase, st: BridgeSettings, which: number[]): Item {
  const props = (e.data.nodes as NodeProps[]) ?? [], q = rowPts(e), last = q.length - 1, g = host().terrain;
  const k0 = which[0], n0 = props[k0] ?? { z: 0 };
  const ground = g.heightAt(q[k0][0], q[k0][1]), over = n0.z - ground;
  const t = stationsOfRow(e);
  const pierMode = n0.pier ? ('off' in n0.pier ? 'none' : 'own') : 'bridge';
  const own = pierOf(st, n0) ?? st.pier;
  const spans = stretchesOf(which, q.length);
  const many = which.length > 1;
  const zSet = (z: number) => setNodes(useEditor.getState().entities[e.id] ?? e, which, (n, i) => ({ ...n, z: +((props[i]?.z ?? n.z) + (z - n0.z)).toFixed(3) }));
  // the walls under the stretches the picked nodes span
  const wallIds = [...new Set(spans.map((k) => props[k]?.wall).filter((x): x is string => !!x))];
  const walls = wallsOf(e).filter((w) => wallIds.includes(w.id)), w0 = walls[0];
  const open = spans.filter((k) => !props[k]?.wall).length;
  return group(many ? `${which.length} nodes` : `Node ${k0 + 1} of ${q.length}`, [
    section('Height', [
      // (scrub fields on a range set by the ground under the first node: it holds still while it is dragged; Kobina,
      // 13 Nov 2026, "slight changes on the deck level slider changes the bridge shape dramatically")
      scrub('Deck level', r2(n0.z), [r2(ground - 10), r2(ground + 60), 0.01], zSet, { history: 'Bridge height', suffix: ' m', precision: 2, hint: many ? 'the first picked node\'s; the others move with it' : 'the road surface here, above sea level' }),
      scrub('Over the ground', r2(over), [-5, 60, 0.01], (v) => zSet(ground + v), { history: 'Bridge height', suffix: ' m', precision: 2 }),
      many && buttons(button('Even climb', () => evenClimb(e, which), { title: 'the picked nodes on a straight climb from the first to the last' }),
        button('Ease the climb', () => easeClimb(e, which))),
      buttons(button('On the ground', () => toGround(e, which), { title: 'laid on the ground where they stand' })),
      t && note(`Steepest climb on the bridge: ${(steepest(t) * 100).toFixed(1)} %. Ctrl/⌘-drag a node to raise or lower the picked nodes; drag a field's label to nudge it a centimetre a pixel.`),
    ]),
    section('Retaining wall', [
      walls.length > 0 && note(`${walls.length === 1 ? `Wall ${w0.id.replace(/^\D+/, '')}` : `${walls.length} walls`} under ${spans.length - open} of the ${spans.length} stretch${spans.length === 1 ? '' : 'es'} these nodes span${walls.length > 1 ? ': a change goes to each' : ''}.`, { inline: true }),
      ...(w0 ? wallItems({ ...w0 }, (patch, label) => setWall(e, wallIds, patch, label)) : []),
      buttons(
        (open > 0 || walls.length > 1) && button(walls.length ? 'Wall under all of them' : `Add retaining wall${spans.length > 1 ? ` (${spans.length} stretches)` : ''}`, () => addWall(e, which),
          { title: many ? 'a retaining wall (on fill) from the first node picked to the last' : 'a retaining wall under the stretch after this node: pick 2 or more nodes for a longer one' }),
        walls.length > 0 && button(walls.length === 1 ? 'Remove the wall' : 'Remove the walls', () => { for (const id of wallIds) removeWall(useEditor.getState().entities[e.id] ?? e, id); },
          { title: 'its stretches open, on piers' }),
      ),
    ]),
    spans.length > 0 && section('Guard rails', [
      note(`The rails along the ${spans.length} stretch${spans.length === 1 ? '' : 'es'} these nodes span: the bridge's, or their own.`, { inline: true }),
      ...railSide(e, st, spans, 1),
      ...railSide(e, st, spans, -1),
    ]),
    k0 > 0 && k0 < last && section('Pier', [
      select('Pier', pierMode, [{ value: 'bridge', label: 'The bridge\'s' }, { value: 'own', label: 'Its own' }, { value: 'none', label: 'None' }], (v) =>
        setNodes(e, which, (n) => {
          const o = { ...n };
          if (v === 'bridge') delete o.pier;
          else if (v === 'none') o.pier = { off: true };
          else o.pier = n.pier && !('off' in n.pier) ? n.pier : { ...st.pier };
          return o;
        }, 'Pier')),
      ...(pierMode === 'own' ? pierItems(own, (patch, label) => setNodes(e, which, (n) => ({ ...n, pier: { ...(pierOf(st, n) ?? st.pier), ...patch } }), label), true) : []),
      pierMode === 'bridge' && note(`${PIER_LABELS[st.pier.shape]}, as the bridge's: pick "Its own" to shape this one (and its cap).`),
      (props[k0 - 1]?.wall || props[k0]?.wall) && note('A node at a retaining wall has no pier: the wall\'s fill and the abutment carry the deck.', { tone: 'warn' }),
    ], { open: false }),
    row('Picked', `node${many ? 's' : ''} ${which.slice(0, 6).map((k) => k + 1).join(', ')}${which.length > 6 ? '…' : ''} · Ctrl/⌘-click adds, Shift-click a run`),
  ], { tone: 'selection', key: 'nodes' });
}

/** the Node tab opened as nodes are picked, and the tab that was open back when none is (a hook) */
function useNodesTab(picked: boolean): void {
  const before = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!picked) return;
    before.current = panelTab(ROAD_TABS);
    openPanelTab(ROAD_TABS, 'node');
    return () => { if (panelTab(ROAD_TABS) === 'node') openPanelTab(ROAD_TABS, before.current && before.current !== 'node' ? before.current : 'road'); };
  }, [picked]);
}

/** a bridge's Properties, in tabs: its picked nodes' (if any), its road's (every road's: ./roadTabs.ts), and its own */
export function bridgePathPanel(e: EntityBase): Items {
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds);
  const [low, setLow] = useState(2.5);
  const [stopSide, setStopSide] = useState<1 | -1>(1);
  const which = isBridgePath(e) && sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < (e.data.local as Pt[]).length) : [];
  useNodesTab(which.length > 0);
  if (!isBridgePath(e)) return [];
  const st = settingsOf(recOf(e)), own = bridgeItems(e, st);
  return roadTabs({
    ...roadOfBridge(e, st, which, stopSide, setStopSide),
    node: which.length > 0 && nodeItems(e, st, which),
    more: [
      tab('bridge', 'Bridge', own.bridge, { title: 'Its line, deck and ends' }),
      tab('rails', 'Rails', own.rails, { title: 'Its guard rails' }),
      tab('piers', 'Piers', piersItems(e, st), { title: 'Where its piers stand and what they are like' }),
      tab('walls', 'Walls', wallsItems(e, st, low, setLow), { title: 'Its retaining walls' }),
      // (its concrete's kind and how it has aged, in the look panel's Age tab: the one every editor uses, src/editor/ui/look)
      tab('concrete', 'Concrete', [group('Concrete', [concreteSection(bridgeConcrete(e), { title: 'Age and weathering' })], { tone: 'selection', key: 'concrete' })],
        { title: 'Its concrete: the kind, its age, weathering, algae and damage' }),
    ],
  });
}
