// A placed bridge's Properties (its module: src/editor/modules/bridges.tsx), as config (src/editor/ui/panel). There is no
// Bridges dock tab (Kobina, 26 Dec 2026): the toolbox makes them, Entities lists them, a drawn road's Properties has its
// crossings. What each control does is Clay's (its bridgeEditing.ts and the bridge's data). The
// deck's width and spans are read out, not set: they follow from the structure and the road it carries.
import { useMemo } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import {
  applyBridgeStructure, bridgeClassOf, materialsFor, resolveBridgeProfile,
  type BridgeMaterialId, type BridgeStructureId,
} from '@sculptor/modules/bridges/bridgeClasses';
import { bridgePrimitiveOf, DEFAULT_CLEARANCE } from '@sculptor/modules/bridges/bridgeEntity';
import { flipOverpass, gradeSeparateCrossing, scanCrossings, roadOptions, setCarriedRoad } from '@sculptor/modules/bridges/bridgeEditing';
import type { CrossingSite } from '@sculptor/modules/bridges/gradeSeparation';
import { resolveRoadProfile, type RoadProfile } from '../../vendor/roads/roadClasses';
// (the module imports this file: what is read from it is read inside functions only)
import { isBridge } from '../modules/bridges';
import { Panel } from '../ui/panel/Panel';
import { group, note, row, section, select, slider, button, type Items, type Option } from '../ui/panel/items';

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
      select('Structure', structure.id, [], (v) => {
        const s = useEditor.getState(), cur = s.entities[e.id] ?? e;
        s.pushHistory('Bridge structure');
        s.updateEntity(e.id, { data: applyBridgeStructure(cur.data, v as BridgeStructureId) });
      }, { kinds: 'place.bridge' }),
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

// ------------------------------------------------------------------ a road's crossings
/** the crossings of a drawn road with others at one level. (Clay's bridge report was to carry them, but nothing in the
 *  game ever sent one, so the Bridges tab's list stayed empty: they are looked for here, when a road is picked and after
 *  each build of the roads, which `built` stands for.) */
export function useCrossings(road: string | null, built: unknown): CrossingSite[] {
  return useMemo(() => (road ? scanCrossings().filter((c) => c.upperEntityId === road || c.lowerEntityId === road) : []), [road, built]);
}

/** each a button that lifts one road over the other (a road's Properties: ./roads.tsx) */
export function crossingItems(crossings: readonly CrossingSite[], road: string): Items {
  if (!crossings.length) return [];
  return [section('Crossings', crossings.slice(0, 8).map((c) => button(c.upperEntityId === road ? `Lift it over ${c.lowerName}` : `Lift ${c.upperName} over it`,
    () => gradeSeparateCrossing(c), { key: `crossing:${c.nodeId}`, title: `They cross at ${Math.round((c.angle * 180) / Math.PI)}°. The junction goes, both roads run through, and the upper one gets a deck` })), { key: 'crossings' })];
}

/** a bridge's Properties: the band for the bridge selected (a hook: it reads the road it carries) */
function bridgePanel(e: EntityBase): Items {
  return bridgeSelectionItems(e, useBridgePanelState(e));
}

/** the Bridges module's Properties */
export function bridgesPanel(e: EntityBase): Items {
  return isBridge(e) ? bridgePanel(e) : [];
}
