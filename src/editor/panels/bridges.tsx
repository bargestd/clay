// A bridge's Properties, and the Bridges dock tab (its module: src/editor/modules/bridges.tsx). The pane as config
// (src/editor/ui/panel), out of Clay's Bridges dock tab (its BridgesPanel.tsx, which now draws this), as the roads' is
// (./roads.tsx): the Bridges tab is the selected bridge's band (its structure, its deck), the creation band (grade
// separation of the crossings the roads have, a whole interchange) and the build's read-out; a bridge's Properties are
// the same band for the bridge selected. What each control does is Clay's (its bridgeEditing.ts and the bridge's data),
// as the tab had it. The deck's width and spans are read out, not set: they follow from the structure and the road it
// carries.
import { useMemo, useState } from 'react';
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { Slider } from '@sculptor/ui/controls';
import {
  BRIDGE_STRUCTURES, BRIDGE_STRUCTURE_IDS, applyBridgeStructure, bridgeClassOf, materialsFor, resolveBridgeProfile,
  type BridgeMaterialId, type BridgeStructureId,
} from '@sculptor/modules/bridges/bridgeClasses';
import { bridgePrimitiveOf, DEFAULT_CLEARANCE } from '@sculptor/modules/bridges/bridgeEntity';
import { addInterchange, flipOverpass, gradeSeparateCrossing, roadOptions, setCarriedRoad } from '@sculptor/modules/bridges/bridgeEditing';
import { INTERCHANGE_FORMS, INTERCHANGE_LABELS, type InterchangeForm } from '@sculptor/modules/bridges/interchanges';
import { useBridgeReport, type BridgeReport } from '@sculptor/modules/bridges/bridgeStats';
import { resolveRoadProfile, type RoadProfile } from '../vendor/roads/roadClasses';
// (the module imports this file through Clay's BridgesPanel.tsx: what is read from it is read inside functions only)
import { isBridge } from '../modules/bridges';
import { Panel } from '../ui/panel/Panel';
import { button, custom, divider, group, note, section, select, slider, type Items, type Option } from '../ui/panel/items';

const STRUCTURE_OPTIONS = BRIDGE_STRUCTURE_IDS.map((id) => ({ value: id, label: BRIDGE_STRUCTURES[id].label }));
const FORM_OPTIONS = INTERCHANGE_FORMS.map((id) => ({ value: id, label: INTERCHANGE_LABELS[id] }));
const round = (value: number, digits = 1): number => Number(value.toFixed(digits));
/** a number the bridge holds, or its default */
const num = (value: unknown, fallback: number): number => (typeof value === 'number' ? value : fallback);

/** what the bridge's pane reads besides the bridge: the road it carries (drawn again when that road changes) and the
 *  roads it could carry */
export interface BridgePanelState {
  carried: RoadProfile | null;
  roads: Option[];
}
/** (a hook: call it once, unconditionally, where the pane draws; `e` the bridge selected, if one is) */
export function useBridgePanelState(e: EntityBase | null): BridgePanelState {
  const carriedRoad = useEditor((s) => {
    const id = e?.data.roadId;
    return typeof id === 'string' ? (s.entities[id] ?? null) : null;
  });
  // (the roads to carry are read when a bridge is selected, as Clay's editor read them when it was made)
  const id = e?.id ?? null;
  const roads = useMemo(() => (id ? roadOptions() : []), [id]);
  return { carried: carriedRoad ? resolveRoadProfile(carriedRoad.data) : null, roads };
}

// ------------------------------------------------------------------ the bridge selected
/** a change with no history of its own (a slider's: its drag opened one) */
const write = (e: EntityBase, data: Record<string, unknown>) => {
  const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
  s.updateEntity(e.id, { data: { ...cur.data, ...data } });
};
/** a discrete change (a choice): one step */
const patch = (e: EntityBase, label: string, data: Record<string, unknown>) => { useEditor.getState().pushHistory(label); write(e, data); };

/** the selected bridge's band: its structure, and its deck (what it carries, its length or an overpass's grade) */
export function bridgeSelectionItems(e: EntityBase, st: BridgePanelState): Items {
  const { structure } = bridgeClassOf(e.data), carried = st.carried, profile = resolveBridgeProfile(e.data, carried);
  const overpass = bridgePrimitiveOf(e) === 'overpass';
  return [group(e.name, [
    section('Structure', [
      select('Structure', structure.id, STRUCTURE_OPTIONS, (v) => {
        const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
        s.pushHistory('Bridge structure');
        s.updateEntity(e.id, { data: applyBridgeStructure(cur.data, v as BridgeStructureId) });
      }),
      select('Material', profile.material.id, materialsFor(structure.id).map((m) => ({ value: m.id, label: m.label })),
        (v) => patch(e, 'Bridge material', { material: v as BridgeMaterialId })),
    ]),
    section('Deck', [
      select('Carries', typeof e.data.roadId === 'string' ? e.data.roadId : '', [{ value: '', label: '— nothing —' }, ...st.roads],
        (v) => setCarriedRoad(e.id, v === '' ? null : v)),
      ...(overpass ? [
        slider('Clearance', round(num(e.data.clearance, DEFAULT_CLEARANCE)), [3, 12, 0.1], (v) => write(e, { clearance: v }), { history: 'Overpass clearance' }),
        slider('Max grade %', round(num(e.data.maxGrade, 0.06) * 100), [2, 12, 0.5], (v) => write(e, { maxGrade: v / 100 }), { history: 'Overpass grade' }),
        button('⇅ Swap which road goes over', () => flipOverpass(e.id)),
        note('Length is derived: the clearance and the grade limit decide how long the approach has to be.'),
      ] : [
        slider('Length', round(num(e.data.length, 60)), [20, 600, 2], (v) => write(e, { length: v }), { history: 'Bridge length' }),
      ]),
      carried === null && slider('Deck width', round(num(e.data.width, 10)), [4, 40, 0.5], (v) => write(e, { width: v })),
      note(`${carried
        ? `Deck ${round(profile.deck.width)} m — ${carried.lanes} × ${round(carried.laneWidth)} m ${carried.label} + edge beams`
        : `Deck ${round(profile.deck.width)} m — carrying nothing, so the width is authored`}. Spans ~${round(profile.preferredSpan)} m (${profile.material.label} on ${structure.label.toLowerCase()}).`),
    ]),
  ], { tone: 'selection', key: 'selected' })];
}

// ------------------------------------------------------------------ the Bridges tab
/** the crossings the roads have, each a button that puts an overpass on it */
function crossingItems(report: BridgeReport | null): Items {
  const crossings = report?.crossings ?? [];
  if (crossings.length === 0) return [note('No at-grade crossings. Two roads that cross become one here.', { inline: true })];
  return [
    ...crossings.slice(0, 8).map((c) => button(`⤴ ${c.upperName} over ${c.lowerName} (${Math.round((c.angle * 180) / Math.PI)}°)`,
      () => gradeSeparateCrossing(c), { key: `crossing:${c.nodeId}` })),
    note('Separating a crossing dissolves its junction: the roads keep running through, and the upper one gets a deck.'),
  ];
}

/** the interchange to add: its form and its turn are the tab's own (no undo step until it is added) */
interface InterchangeChoice {
  form: InterchangeForm;
  setForm(f: InterchangeForm): void;
  rotation: number;
  setRotation(r: number): void;
}

function interchangeItems(ic: InterchangeChoice): Items {
  return [
    select('Form', ic.form, FORM_OPTIONS, (v) => ic.setForm(v as InterchangeForm)),
    // (Clay's plain slider: the turn is a choice for the next one, not an edit)
    custom('rotation', () => <Slider label="Rotation°" value={ic.rotation} min={0} max={180} step={5} onChange={ic.setRotation} />),
    button(`＋ Add ${INTERCHANGE_LABELS[ic.form].toLowerCase()}`, () => addInterchange(ic.form, { rotation: (ic.rotation * Math.PI) / 180 }), { key: 'add' }),
    note('Ramps are one-way single-lane roads, so they drape, get edge lines and appear in the exported network like any other road. Crossings inside the layout are grade-separated automatically.'),
  ];
}

/** both put structures into the world: one crossing at a time, or a whole interchange at once */
function createItems(report: BridgeReport | null, ic: InterchangeChoice): Items {
  return [group('Add to scene', [
    section('Grade separation', crossingItems(report), { wide: true }),
    section('Interchanges', interchangeItems(ic)),
  ], { tone: 'create', key: 'create' })];
}

/** every bridge at once, not the selected one */
function buildItems(report: BridgeReport | null): Items {
  if (!report) return [];
  const s = report.stats;
  return [divider(), section('Build', [
    note(`${s.bridges} bridges (${s.overpasses} overpasses, ${s.carrying} carrying a road) · ${s.piers} piers, ${s.towers} towers · ${s.surfaceTriangles + s.markingTriangles} triangles in ${s.drawCalls} draw calls · steepest deck ${s.maxGradePercent.toFixed(1)}% · ${s.buildMs.toFixed(1)} ms`, { inline: true }),
  ], { wide: true })];
}

/** Clay's Bridges dock tab: the selected bridge's band (one bridge selected), the creation band, the build */
export function BridgesDock() {
  const selected = useSelectedEntities().filter((e) => e.kind === 'bridge'), report = useBridgeReport();
  const bridge = selected.length === 1 ? selected[0] : null, st = useBridgePanelState(bridge);
  const [form, setForm] = useState<InterchangeForm>('diamond'), [rotation, setRotation] = useState(0);
  return <Panel body items={[...(bridge ? bridgeSelectionItems(bridge, st) : []), ...createItems(report, { form, setForm, rotation, setRotation }), ...buildItems(report)]} />;
}

/** a bridge's Properties: the tab's band for the bridge selected (a hook: it reads the road it carries) */
function bridgePanel(e: EntityBase): Items {
  return bridgeSelectionItems(e, useBridgePanelState(e));
}

/** the Bridges module's Properties: a bridge's, the Bridges tab's band for it */
export function bridgesPanel(e: EntityBase): Items {
  return isBridge(e) ? bridgePanel(e) : [];
}
