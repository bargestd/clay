// A drawn road's pane as config (src/editor/ui/panel), out of Clay's Roads dock tab (its RoadsPanel.tsx, which now
// draws this): the options bar has what adds a road, Debug the network, and a road's Properties its settings in every road's compact tabs
// (./roadTabs.ts: Road, Surface, Markings, Sides, Furniture; 18 Dec 2026) and the network read-out; a road's Properties
// are the same for the road selected (Kobina, 18 Oct 2026: "externalise the road
// dock tab one and make it available to the road properties panel"). What each control does is Clay's (its
// roadEditing.ts and the road's data), as the tab had it; the road's look (its material, wear, paint and details in the
// city's materials: src/editor/panels/roadLook.ts) is Accra's, and takes the place of Clay's Surface.
import { useState } from 'react';
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { ROAD_CLASSES, ROAD_CLASS_IDS, defaultSurfaceWidth, resolveRoadProfile, type RoadClassId } from '../../vendor/roads/roadClasses';
import { BAY_ANGLES, carParkSpecFromData, type BayAngle } from '../../vendor/roads/carPark';
import {
  addBusStop, addCarPark, addRoundabout, addSignalScheme, addSplineRoad, assignMarkingSpan, clearMarkingSpans, clearRoadFurniture,
  patchRoadFurniture, patchSignalScheme, removeBusStop, removeMarkingSpan, setDefaultMarkingStyle, snapCarParkToNearestRoad,
  addSpeedRamp, patchSpeedRamp, removeSpeedRamp,
} from '../../vendor/sculptor/modules/roads/roadEditing';
import { rampLookItems } from './speedRamp';
import { roadPrimitiveOf, roundaboutRadius, type RoadPrimitive } from '../../vendor/sculptor/modules/roads/roadEntity';
import { readRoadFurniture } from '../../vendor/roads/three/furnitureConfig';
import { PAVING_BONDS } from '../../vendor/roads/three/paving';
import { readSignalScheme, signalTiming } from '../../vendor/roads/three/trafficSignals';
import { useRoadReport } from '../../vendor/sculptor/modules/roads/roadStats';
import { MARKING_STYLES, MARKING_STYLE_LABELS, type MarkingStyle } from '../../vendor/roads/three/markingStyles';
import { readDefaultMarkingStyle, readMarkingSpans } from '../../vendor/roads/three/markingSpans';
import { selectionRange, useNodeSelection } from '../../vendor/sculptor/modules/roads/nodeSelection';
import type { CrossingSite } from '@sculptor/modules/bridges/gradeSeparation';
import { crossingItems, useCrossings } from './bridges';
import { roadSides } from './roadSides';
import { carParkLookItems, lookModel, paintSection, surfaceItems } from './roadLook';
import { roadTabs } from './roadTabs';
import { host } from '../host';
import { Panel } from '../ui/panel/Panel';
import { button, divider, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';

const CLASS_OPTIONS = ROAD_CLASS_IDS.map((id) => ({ value: id, label: ROAD_CLASSES[id].label }));
const STYLE_OPTIONS = MARKING_STYLES.map((id) => ({ value: id, label: MARKING_STYLE_LABELS[id] }));
const BOND_OPTIONS = PAVING_BONDS.map((id) => ({ value: id, label: id === 'running' ? 'Running bond' : 'Stack bond' }));
/** the selection band already names the road, so its first section names the shape */
const PRIMITIVE_TITLES: Readonly<Record<RoadPrimitive, string>> = { road: 'Road', roundabout: 'Roundabout', carpark: 'Car park', signals: 'Traffic signals' };
const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

/** what the road's pane reads besides the road: the nodes picked on it in the view, the network's read-out, and the
 *  two choices it holds of its own (the section style to apply, the side for a bus stop) */
export interface RoadPanelState {
  selection: ReturnType<typeof useNodeSelection>;
  report: ReturnType<typeof useRoadReport>;
  /** the picked road's crossings with others at one level */
  crossings: CrossingSite[];
  style: MarkingStyle;
  setStyle(s: MarkingStyle): void;
  stopSide: 1 | -1;
  setStopSide(s: 1 | -1): void;
}
/** (a hook: call it once, unconditionally, where the pane draws) */
export function useRoadPanelState(): RoadPanelState {
  const selection = useNodeSelection(), report = useRoadReport(),
    road = useEditor((s) => (s.selectedIds.length === 1 && s.entities[s.selectedIds[0]]?.kind === 'road' ? s.selectedIds[0] : null)),
    crossings = useCrossings(road, report);
  const [style, setStyle] = useState<MarkingStyle>('hatched'), [stopSide, setStopSide] = useState<1 | -1>(1);
  return { selection, report, crossings, style, setStyle, stopSide, setStopSide };
}

// ------------------------------------------------------------------ the road selected
/** a change with no history of its own (a slider's: its drag opened one) */
const write = (e: EntityBase, data: Record<string, unknown>) => {
  const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
  s.updateEntity(e.id, { data: { ...cur.data, ...data } });
};
/** a discrete change (a choice, a switch): one step */
const patch = (e: EntityBase, label: string, data: Record<string, unknown>) => { useEditor.getState().pushHistory(label); write(e, data); };

function roadItems(e: EntityBase): Items {
  const profile = resolveRoadProfile(e.data), spec = ROAD_CLASSES[profile.classId];
  return [
    select('Class', profile.classId, CLASS_OPTIONS, (value) => {
      const next = ROAD_CLASSES[value as RoadClassId];
      // (the derived numbers go with the class: a motorway's lane count on a track would override its meaning)
      patch(e, 'Road class', { class: next.id, type: next.id, lanes: next.defaultLanes, width: defaultSurfaceWidth(next), laneWidth: undefined, shoulderWidth: undefined });
    }),
    slider('Lanes', profile.lanes, [spec.minLanes, spec.maxLanes, 1], (v) => write(e, { lanes: Math.round(v) })),
    slider('Lane width', round(profile.laneWidth), [2, 6, 0.05], (v) => write(e, { laneWidth: v })),
    slider('Shoulder', round(profile.shoulderWidth), [0, 4, 0.1], (v) => write(e, { shoulderWidth: v })),
    toggle('One way', profile.oneWay, (v) => patch(e, 'One way', { oneWay: v })),
    toggle('Closed loop', e.data.closed === true, (v) => patch(e, 'Closed loop', { closed: v })),
    note(`${profile.lanes} × ${round(profile.laneWidth)} m${profile.medianWidth > 0 ? ` + ${round(profile.medianWidth)} m median` : ''}${profile.shoulderWidth > 0 ? ` + 2 × ${round(profile.shoulderWidth)} m shoulder` : ''} = ${round(profile.surfaceHalfWidth * 2)} m paved`, { inline: true }),
  ];
}

function roundaboutItems(e: EntityBase): Items {
  return [
    slider('Radius', round(roundaboutRadius(e), 1), [8, 48, 0.5], (v) => {
      const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
      s.updateEntity(e.id, { data: { ...cur.data, radius: v }, scale: [1, 1, 1] });
    }, { history: 'Roundabout radius' }),
    note('Roads whose ends reach the ring attach automatically and get a give-way line.'),
  ];
}

function carParkItems(e: EntityBase, st: RoadPanelState): Items {
  const spec = carParkSpecFromData(e.data), bays = st.report?.graph.carParks.find((p) => p.id === e.id)?.bays ?? 0;
  const halfX = Math.max(...spec.polygon.map((p) => Math.abs(p.x))), halfZ = Math.max(...spec.polygon.map((p) => Math.abs(p.z)));
  const resize = (hx: number, hz: number) => write(e, { polygon: [[-hx, 0, -hz], [hx, 0, -hz], [hx, 0, hz], [-hx, 0, hz]] });
  return [
    // (Width and Depth move the same polygon: one history label)
    slider('Width', round(halfX * 2, 1), [10, 160, 1], (v) => resize(v / 2, halfZ), { history: 'Car park size' }),
    slider('Depth', round(halfZ * 2, 1), [10, 160, 1], (v) => resize(halfX, v / 2), { history: 'Car park size' }),
    slider('Bay width', spec.bayWidth, [2.2, 3.6, 0.05], (v) => write(e, { bayWidth: v })),
    slider('Bay depth', spec.bayDepth, [4, 7, 0.1], (v) => write(e, { bayDepth: v })),
    slider('Aisle', spec.aisleWidth, [4, 12, 0.1], (v) => write(e, { aisleWidth: v }), { history: 'Aisle width' }),
    ...carParkLookItems(e),
    select('Bay angle', String(spec.bayAngle), BAY_ANGLES.map((a) => ({ value: String(a), label: `${a}°` })), (v) => patch(e, 'Bay angle', { bayAngle: Number(v) as BayAngle })),
    button('⇥ Snap to nearest road', () => snapCarParkToNearestRoad(e.id)),
    row('Bays', String(bays)),
  ];
}

function signalItems(e: EntityBase, st: RoadPanelState): Items {
  const scheme = readSignalScheme(e.data), example = signalTiming(2, scheme), f = st.report?.stats.furniture;
  const set = (data: Parameters<typeof patchSignalScheme>[1], label?: null) => patchSignalScheme(e.id, data, label);
  return [
    toggle('Enabled', scheme.enabled, (v) => set({ enabled: v })),
    slider('Min. junction arms', scheme.minDegree, [3, 6, 1], (v) => set({ minDegree: Math.round(v) }, null)),
    slider('Min. road class', scheme.minPriority, [0, 4, 1], (v) => set({ minPriority: Math.round(v) }, null)),
    { type: 'sub', title: 'Timing', items: [
      slider('Green', round(scheme.greenSeconds, 1), [5, 90, 1], (v) => set({ greenSeconds: v }, null)),
      slider('Amber', round(scheme.amberSeconds, 1), [1, 8, 0.5], (v) => set({ amberSeconds: v }, null)),
      slider('All-red', round(scheme.allRedSeconds, 1), [0, 8, 0.5], (v) => set({ allRedSeconds: v }, null)),
      toggle('Pedestrian stage', scheme.pedestrian, (v) => set({ pedestrian: v })),
      scheme.pedestrian && slider('Walk', round(scheme.pedestrianSeconds, 1), [4, 40, 1], (v) => set({ pedestrianSeconds: v }, null)),
      toggle('Drive on right', scheme.driveOnRight, (v) => set({ driveOnRight: v })),
      slider('Preview at', round(scheme.previewSeconds, 1), [0, Math.max(1, Math.ceil(example.cycleSeconds)), 0.5], (v) => set({ previewSeconds: v }, null)),
    ] },
    note(`${f?.signalisedJunctions ?? 0} junctions signalised · ${f?.signalHeads ?? 0} heads · a 2-phase junction cycles in ${round(example.cycleSeconds, 1)} s`, { inline: true }),
  ];
}

/** a raised median's switch (the Surface tab's Median) */
function medianItems(e: EntityBase): Items {
  const furniture = readRoadFurniture(e.data), profile = resolveRoadProfile(e.data);
  return [
    toggle('Raised median', furniture.median, (v) => patchRoadFurniture(e.id, 'Raised median', { median: v })),
    furniture.median && profile.medianWidth <= 0 && note('This class has no median: switch to Motorway, or widen the class.', { tone: 'warn' }),
  ];
}

/** the footways' paving blocks, both sides' (the Sides tab's, under both sides at once) */
function pavingItems(e: EntityBase): Items {
  const { paving } = readRoadFurniture(e.data);
  return [
    // (two sliders, one thing to undo: one history label)
    slider('Block length', round(paving.blockLength, 2), [0.2, 1.5, 0.05], (v) => patchRoadFurniture(e.id, null, { paving: { blockLength: v } }), { history: 'Paving block' }),
    slider('Block width', round(paving.blockWidth, 2), [0.15, 1.2, 0.05], (v) => patchRoadFurniture(e.id, null, { paving: { blockWidth: v } }), { history: 'Paving block' }),
    select('Bond', paving.bond, BOND_OPTIONS, (v) => patchRoadFurniture(e.id, 'Paving bond', { paving: { bond: v } })),
  ];
}

/** a road's bus stops and speed ramps (its kerbs, footways, paving and planting are its sides': ./roadSides.tsx) */
function furnitureItems(e: EntityBase, st: RoadPanelState): Items {
  const furniture = readRoadFurniture(e.data);
  const node = st.selection.roadId === e.id ? st.selection.anchor : null;
  const sections: Items = [
    { type: 'sub', title: 'Bus stops', items: [
      select('Stop side', String(st.stopSide), [{ value: '1', label: 'Right' }, { value: '-1', label: 'Left' }], (v) => st.setStopSide(v === '-1' ? -1 : 1)),
      button(node !== null ? `⏹ Bus stop at node ${node}` : '⏹ Select a node first', () => { if (node !== null) addBusStop(e.id, node, st.stopSide); },
        { title: 'Cuts a layby into the kerb at the selected control point' }),
      ...furniture.busStops.map((stop, i) => button(`✕ Stop · node ${stop.node} · ${stop.side < 0 ? 'left' : 'right'}`, () => removeBusStop(e.id, i),
        { title: 'Remove this stop', key: `stop:${stop.node}:${stop.side}` })),
      ...(furniture.busStops.length > 0 ? [
        slider('Bay depth', round(furniture.busStop.bayDepth, 1), [1.5, 6, 0.1], (v) => patchRoadFurniture(e.id, null, { busStop: { bayDepth: v } })),
        slider('Bay length', round(furniture.busStop.bayLength, 1), [6, 40, 0.5], (v) => patchRoadFurniture(e.id, null, { busStop: { bayLength: v } })),
        slider('Bay taper', round(furniture.busStop.taper, 1), [2, 25, 0.5], (v) => patchRoadFurniture(e.id, null, { busStop: { taper: v } })),
        toggle('Shelter', furniture.busStop.shelter, (v) => patchRoadFurniture(e.id, 'Bus shelter', { busStop: { shelter: v } })),
      ] : []),
    ] },
    { type: 'sub', title: 'Speed ramps', items: [
      button(node !== null ? `▬ Speed ramp at node ${node}` : '▬ Select a node first', () => { if (node !== null) addSpeedRamp(e.id, node); },
        { title: 'Ghana\'s speed ramp across the road at the selected control point: a paved table kerb to kerb, concrete ramps up to it, a warning sign each way' }),
    ] },
    // (each ramp's own look: its height, top width, steepness, width across)
    ...furniture.speedRamps.map((r) => ({ type: 'sub' as const, title: `Speed ramp · node ${r.node}`, key: `ramp:${r.node}`, items: [
      ...rampLookItems(r, false, (patch, label) => patchSpeedRamp(e.id, r.node, patch, label), `ramp${r.node}`),
      button('✕ Remove this ramp', () => removeSpeedRamp(e.id, r.node), { title: 'Remove this ramp and its signs', key: `ramp:${r.node}:x` }),
    ] })),
  ];
  // (a section each, as every road's Furniture tab has them)
  return [
    ...sections.map((it) => (it && it.type === 'sub' ? section(it.title, it.items, { key: it.key ?? it.title }) : it)),
    section('All of it', [button('✕ Remove all furniture', () => clearRoadFurniture(e.id))], { open: false }),
  ];
}

/** per-section marking styles: the section is the two outermost nodes picked in the view */
function markingItems(e: EntityBase, st: RoadPanelState): Items {
  const spans = readMarkingSpans(e.data), range = st.selection.roadId === e.id ? selectionRange(st.selection) : null;
  return [
    select('Default markings', readDefaultMarkingStyle(e.data), STYLE_OPTIONS, (v) => setDefaultMarkingStyle(e.id, v as MarkingStyle)),
    select('Section style', st.style, STYLE_OPTIONS, (v) => st.setStyle(v as MarkingStyle)),
    button(range ? `▮ Apply to nodes ${range[0]}–${range[1]}` : '▮ Select two nodes first', () => { if (range) assignMarkingSpan(e.id, range[0], range[1], st.style); },
      { title: 'Applies the section style between the two outermost selected nodes' }),
    note('Click a node handle, then shift-click (or shift-drag) another to pick a section. Ctrl/⌘-click adds one node at a time.', { tone: 'tip' }),
    ...spans.map((span, i) => button(`✕ ${span.fromNode}–${span.toNode} · ${MARKING_STYLE_LABELS[span.style]}`, () => removeMarkingSpan(e.id, i),
      { title: 'Remove this section', key: `span:${span.fromNode}:${span.toNode}:${span.style}` })),
    spans.length > 1 && button('✕ Clear all sections', () => clearMarkingSpans(e.id)),
  ];
}

/** the selected road's settings: for a road every road's tabs (./roadTabs.ts); for a roundabout, a car park or traffic
 *  signals their band. The road's Properties, and the Roads tab's selection */
export function roadSelectionItems(e: EntityBase, st: RoadPanelState): Items {
  const primitive = roadPrimitiveOf(e);
  if (primitive === 'road') {
    const profile = resolveRoadProfile(e.data), f = readRoadFurniture(e.data);
    const look = lookModel(e, {
      shoulder: profile.shoulderWidth > 0, median: f.median && profile.medianWidth > 0, medianFirst: medianItems(e),
      first: [!host().q.drawnLook && note("This preset draws the drawn roads in Clay's colours: the look below shows where the city's materials are on.", { tone: 'warn' })],
    });
    const sides = roadSides(e);
    return roadTabs({
      name: e.name,
      road: [section('Road', roadItems(e), { key: 'road' }), ...crossingItems(st.crossings, e.id)],
      surface: surfaceItems(look),
      markings: [section('Lines', markingItems(e, st), { key: 'lines' }), paintSection(look)],
      sides: { ...sides, both: [...sides.both, section('Paving blocks', pavingItems(e), { key: 'paving' })] },
      furniture: furnitureItems(e, st),
    });
  }
  return [group(e.name, [
    section(PRIMITIVE_TITLES[primitive], primitive === 'roundabout' ? roundaboutItems(e) : primitive === 'carpark' ? carParkItems(e, st) : signalItems(e, st)),
  ], { tone: 'selection', key: 'selected' })];
}

// ------------------------------------------------------------------ what the Roads tab held
/** the Road tool's options (Kobina, 26 Dec 2026: the Roads dock tab is gone): a road of a class, a roundabout, a car park
 *  or the traffic signals, put down in the middle of the view */
export function RoadCreate() {
  const [cls, setCls] = useState<RoadClassId>('residential');
  return (
    <span className="fr-make">
      <select aria-label="Class of road" title="Class of road" value={cls} onChange={(e) => setCls(e.target.value as RoadClassId)}>
        {CLASS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <button type="button" onClick={() => addSplineRoad(cls)}>Add road</button>
      <button type="button" onClick={() => addRoundabout()}>Add roundabout</button>
      <button type="button" onClick={() => addCarPark()}>Add car park</button>
      <button type="button" title="Puts signals at every junction that qualifies" onClick={() => addSignalScheme()}>Add traffic signals</button>
    </span>
  );
}

/** every road at once, not the selected one */
function networkItems(report: RoadPanelState['report']): Items {
  if (!report) return [note('No roads drawn yet.', { inline: true })];
  const s = report.stats, f = s.furniture;
  return [
    row('Network', `${s.edges} edges · ${s.nodes} nodes · ${s.junctions} junctions · ${s.carParks} car parks (${s.bays} bays)`),
    row('Drawn', `${s.drawCalls} draw calls · ${s.triangles.toLocaleString()} triangles · ${(s.surfaceVertices + s.markingVertices).toLocaleString()} vertices · rebuilt in ${s.buildMs.toFixed(1)} ms`),
    row('Furniture', `${f.curbedEdges} kerb runs · ${f.pavedBands} paved bands · ${f.busStops} bus stops · ${f.signalHeads} signal heads · ${f.plants} plants (${f.propInstances} instances in ${f.propDrawCalls} batches)`),
    ...report.skipped.map((x) => note(`skipped ${x.entityId}: ${x.reason}`, { inline: true, key: `skip:${x.entityId}` })),
    ...report.notes.map((n) => note(`capped ${n.what}: ${n.requested.toLocaleString()} requested, ${n.allowed.toLocaleString()} drawn`, { inline: true, key: `cap:${n.what}` })),
    button('⧉ Copy road graph JSON', () => { void navigator.clipboard?.writeText(JSON.stringify(report.graph)); }),
  ];
}

/** the drawn roads' network, in Debug */
export function RoadNetwork() { return <Panel items={networkItems(useRoadReport())} />; }

/** a drawn road's Properties: the same bands as the tab's for the road selected (a hook: it reads the picked nodes) */
export function roadsPanel(e: EntityBase): Items {
  return roadSelectionItems(e, useRoadPanelState());
}
