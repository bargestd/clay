/**
 * The Roads dock panel.
 *
 * Lives in this module rather than in the shared tool-options bar, which is the
 * point of the plugin contract: a subsystem contributes its own UI and the core
 * composes it. The pre-existing tool-options row still works — it reads
 * `ROAD_TYPES`, which is now a view over the class table — but everything a
 * class needs (lane count, one-way, shoulder, junction and car-park controls) is
 * here.
 */
import { useState } from 'react';
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import {
  Btn,
  CreateGroup,
  Divider,
  InfoCard,
  Section,
  SelectionGroup,
  Select,
  Toggle,
} from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { ROAD_CLASSES, ROAD_CLASS_IDS, defaultSurfaceWidth, resolveRoadProfile } from '../../../roads/roadClasses';
import type { RoadClassId } from '../../../roads/roadClasses';
import { BAY_ANGLES, carParkSpecFromData } from '../../../roads/carPark';
import type { BayAngle } from '../../../roads/carPark';
import {
  addBusStop,
  addCarPark,
  addRoundabout,
  addSignalScheme,
  addSplineRoad,
  applyStreetPreset,
  assignMarkingSpan,
  clearMarkingSpans,
  clearRoadFurniture,
  patchRoadFurniture,
  patchSignalScheme,
  removeBusStop,
  removeMarkingSpan,
  setDefaultMarkingStyle,
  setRoadSurface,
  snapCarParkToNearestRoad,
} from './roadEditing';
import { roadPrimitiveOf, roundaboutRadius } from './roadEntity';
import type { RoadPrimitive } from './roadEntity';
import { readRoadFurniture } from '../../../roads/three/furnitureConfig';
import { PAVING_BONDS } from '../../../roads/three/paving';
import { SIDE_MODES } from '../../../roads/three/pavedAreas';
import type { SideMode } from '../../../roads/three/pavedAreas';
import { PLANT_SPECIES, PLANT_SPECIES_LABELS } from '../../../roads/three/planting';
import type { PlantSpecies } from '../../../roads/three/planting';
import { readSignalScheme, signalTiming } from '../../../roads/three/trafficSignals';
import { useRoadReport } from './roadStats';
import { ROAD_SURFACES, ROAD_SURFACE_IDS, roadSurfaceOf } from '../../../roads/surfaces';
import type { RoadSurfaceId } from '../../../roads/surfaces';
import { MARKING_STYLES, MARKING_STYLE_LABELS } from '../../../roads/three/markingStyles';
import type { MarkingStyle } from '../../../roads/three/markingStyles';
import { readDefaultMarkingStyle, readMarkingSpans } from '../../../roads/three/markingSpans';
import { selectionRange, useNodeSelection } from './nodeSelection';
// Accra Flight: a road's sides (kerb, footway, drain, plants, in their order) are set in groups of their own below the
// selected road (src/editor/modules/roadSides.tsx), in place of this panel's kerb, footway and planting controls
import { RoadSidesGroups } from '../../../../modules/roadSides';
const ACCRA_SIDES = true;

const CLASS_OPTIONS = ROAD_CLASS_IDS.map((id) => ({ value: id, label: ROAD_CLASSES[id].label }));
const SURFACE_OPTIONS = ROAD_SURFACE_IDS.map((id) => ({ value: id, label: ROAD_SURFACES[id].label }));
const STYLE_OPTIONS = MARKING_STYLES.map((id) => ({ value: id, label: MARKING_STYLE_LABELS[id] }));
const SIDE_LABELS: Readonly<Record<SideMode, string>> = {
  none: 'None',
  left: 'Left',
  right: 'Right',
  both: 'Both',
};
const SIDE_OPTIONS = SIDE_MODES.map((id) => ({ value: id, label: SIDE_LABELS[id] }));
const BOND_OPTIONS = PAVING_BONDS.map((id) => ({
  value: id,
  label: id === 'running' ? 'Running bond' : 'Stack bond',
}));
const SPECIES_OPTIONS = PLANT_SPECIES.map((id) => ({ value: id, label: PLANT_SPECIES_LABELS[id] }));
/** The selection band already names the entity, so its sections name the shape. */
const PRIMITIVE_TITLES: Readonly<Record<RoadPrimitive, string>> = {
  road: 'Road',
  roundabout: 'Roundabout',
  carpark: 'Car park',
  signals: 'Traffic signals',
};

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

function RoadEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const updateEntity = useEditor((state) => state.updateEntity);
  const pushHistory = useEditor((state) => state.pushHistory);
  const profile = resolveRoadProfile(entity.data);
  const spec = ROAD_CLASSES[profile.classId];

  /**
   * A write with no history of its own — what a slider's `onChange` calls.
   *
   * The entry a drag belongs to is opened once by `HistorySlider`, before the
   * first move. See `ui/HistorySlider.tsx`.
   */
  const write = (data: Record<string, unknown>) =>
    updateEntity(entity.id, { data: { ...entity.data, ...data } });

  /** A discrete change — a Select, a Toggle — which is already one step. */
  const patch = (label: string, data: Record<string, unknown>) => {
    pushHistory(label);
    write(data);
  };

  return (
    <>
      <Select
        label="Class"
        value={profile.classId}
        options={CLASS_OPTIONS}
        onChange={(value) => {
          const next = ROAD_CLASSES[value as RoadClassId];
          // Reset the derived numbers with the class: keeping a motorway's lane
          // count on a track would silently override the new class's semantics.
          patch('Road class', {
            class: next.id,
            type: next.id,
            lanes: next.defaultLanes,
            width: defaultSurfaceWidth(next),
            laneWidth: undefined,
            shoulderWidth: undefined,
          });
        }}
      />
      <HistorySlider
        label="Lanes"
        value={profile.lanes}
        min={spec.minLanes}
        max={spec.maxLanes}
        step={1}
        onChange={(value) => write({ lanes: Math.round(value) })}
      />
      <HistorySlider
        label="Lane width"
        value={round(profile.laneWidth)}
        min={2}
        max={6}
        step={0.05}
        onChange={(value) => write({ laneWidth: value })}
      />
      <HistorySlider
        label="Shoulder"
        value={round(profile.shoulderWidth)}
        min={0}
        max={4}
        step={0.1}
        onChange={(value) => write({ shoulderWidth: value })}
      />
      <Select
        label="Surface"
        value={profile.surface}
        options={SURFACE_OPTIONS}
        onChange={(value) => setRoadSurface(entity.id, value as RoadSurfaceId)}
      />
      <Toggle
        label="One way"
        value={profile.oneWay}
        onChange={(value) => patch('One way', { oneWay: value })}
      />
      <Toggle
        label="Closed loop"
        value={entity.data.closed === true}
        onChange={(value) => patch('Closed loop', { closed: value })}
      />
      <p className="hint">
        {profile.lanes} × {round(profile.laneWidth)} m
        {profile.medianWidth > 0 ? ` + ${round(profile.medianWidth)} m median` : ''}
        {profile.shoulderWidth > 0 ? ` + 2 × ${round(profile.shoulderWidth)} m shoulder` : ''}
        {' = '}
        {round(profile.surfaceHalfWidth * 2)} m paved
      </p>
    </>
  );
}

/**
 * Per-section marking styles.
 *
 * The selection this reads is made in the *viewport* (click a node handle,
 * shift-click or shift-drag a second) rather than with two number fields here:
 * the author is looking at the road, and asking them to count control points in
 * a panel is asking them to look at the wrong thing. If a whole range is
 * selected, {@link selectionRange} takes its two extreme ends — which is the
 * rule the section model is specified in.
 */
function SectionMarkings({ entity }: Readonly<{ entity: EntityBase }>) {
  const selection = useNodeSelection();
  const [style, setStyle] = useState<MarkingStyle>('hatched');
  const spans = readMarkingSpans(entity.data);
  const range = selection.roadId === entity.id ? selectionRange(selection) : null;

  return (
    <>
      <Select
        label="Default markings"
        value={readDefaultMarkingStyle(entity.data)}
        options={STYLE_OPTIONS}
        onChange={(value) => setDefaultMarkingStyle(entity.id, value as MarkingStyle)}
      />
      <Select
        label="Section style"
        value={style}
        options={STYLE_OPTIONS}
        onChange={(value) => setStyle(value as MarkingStyle)}
      />
      <Btn
        onClick={() => {
          if (range) assignMarkingSpan(entity.id, range[0], range[1], style);
        }}
        title="Applies the section style between the two outermost selected nodes"
      >
        {range ? `▮ Apply to nodes ${range[0]}–${range[1]}` : '▮ Select two nodes first'}
      </Btn>
      <InfoCard tone="tip">
        Click a node handle, then shift-click (or shift-drag) another to pick a section.
        Ctrl/⌘-click adds one node at a time.
      </InfoCard>
      {spans.map((span, index) => (
        <Btn
          key={`${span.fromNode}-${span.toNode}-${span.style}`}
          onClick={() => removeMarkingSpan(entity.id, index)}
          title="Remove this section"
        >
          ✕ {span.fromNode}–{span.toNode} · {MARKING_STYLE_LABELS[span.style]}
        </Btn>
      ))}
      {spans.length > 1 && <Btn onClick={() => clearMarkingSpans(entity.id)}>✕ Clear all sections</Btn>}
    </>
  );
}

/**
 * Kerbs, footways, medians, block paving, planting and bus stops.
 *
 * Every control writes into `data.furniture`; nothing here stores a position.
 * A bus stop is placed on the **node the author has selected in the viewport**,
 * reusing the same selection the section-markings editor reads — the author is
 * looking at the road, not counting control points in a panel.
 */
function StreetFurnitureEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const furniture = readRoadFurniture(entity.data);
  const profile = resolveRoadProfile(entity.data);
  const selection = useNodeSelection();
  const node = selection.roadId === entity.id ? selection.anchor : null;
  const [stopSide, setStopSide] = useState<'-1' | '1'>('1');

  return (
    <>
      {/* Accra Flight: kerbs and footways are the sides' groups' (ACCRA_SIDES) */}
      {!ACCRA_SIDES && <>
      <Btn onClick={() => applyStreetPreset(entity.id)} title="Kerbs and 2.4 m footways on both sides">
        ▤ Kerb &amp; footway both sides
      </Btn>
      <Select
        label="Kerbs"
        value={furniture.curbs}
        options={SIDE_OPTIONS}
        onChange={(value) => patchRoadFurniture(entity.id, 'Kerbs', { curbs: value })}
      />
      <Select
        label="Footways"
        value={furniture.sidewalks}
        options={SIDE_OPTIONS}
        onChange={(value) => patchRoadFurniture(entity.id, 'Footways', { sidewalks: value })}
      />
      <HistorySlider
        label="Footway width"
        value={round(furniture.sidewalkWidth, 1)}
        min={0}
        max={8}
        step={0.1}
        onChange={(value) => patchRoadFurniture(entity.id, null, { sidewalkWidth: value })}
      />
      </>}
      <Toggle
        label="Raised median"
        value={furniture.median}
        onChange={(value) => patchRoadFurniture(entity.id, 'Raised median', { median: value })}
      />
      {furniture.median && profile.medianWidth <= 0 && (
        <InfoCard tone="warn">This class has no median — switch to Motorway, or widen the class.</InfoCard>
      )}
      {/* Two sliders, one thing to undo, so they share a history label. */}
      <HistorySlider
        label="Block length"
        history="Paving block"
        value={round(furniture.paving.blockLength, 2)}
        min={0.2}
        max={1.5}
        step={0.05}
        onChange={(value) => patchRoadFurniture(entity.id, null, { paving: { blockLength: value } })}
      />
      <HistorySlider
        label="Block width"
        history="Paving block"
        value={round(furniture.paving.blockWidth, 2)}
        min={0.15}
        max={1.2}
        step={0.05}
        onChange={(value) => patchRoadFurniture(entity.id, null, { paving: { blockWidth: value } })}
      />
      <Select
        label="Bond"
        value={furniture.paving.bond}
        options={BOND_OPTIONS}
        onChange={(value) => patchRoadFurniture(entity.id, 'Paving bond', { paving: { bond: value } })}
      />
      <Btn onClick={() => clearRoadFurniture(entity.id)}>✕ Remove all furniture</Btn>

      {/* Accra Flight: planting is the sides' groups' (ACCRA_SIDES) */}
      {!ACCRA_SIDES && <>
      <Select
        label="Planting"
        value={furniture.planting.species}
        options={SPECIES_OPTIONS}
        onChange={(value) =>
          patchRoadFurniture(entity.id, 'Planting', { planting: { species: value as PlantSpecies } })}
      />
      {furniture.planting.species !== 'none' && (
        <>
          <Select
            label="Planting sides"
            value={furniture.planting.sides}
            options={SIDE_OPTIONS}
            onChange={(value) => patchRoadFurniture(entity.id, 'Planting sides', { planting: { sides: value } })}
          />
          <HistorySlider
            label="Spacing"
            history="Planting spacing"
            value={round(furniture.planting.spacing, 1)}
            min={3}
            max={40}
            step={0.5}
            onChange={(value) => patchRoadFurniture(entity.id, null, { planting: { spacing: value } })}
          />
          <HistorySlider
            label="Offset from paving"
            history="Planting offset"
            value={round(furniture.planting.offset, 1)}
            min={0}
            max={10}
            step={0.1}
            onChange={(value) => patchRoadFurniture(entity.id, null, { planting: { offset: value } })}
          />
          <HistorySlider
            label="Size"
            history="Planting size"
            value={round(furniture.planting.scale, 2)}
            min={0.3}
            max={2.5}
            step={0.05}
            onChange={(value) => patchRoadFurniture(entity.id, null, { planting: { scale: value } })}
          />
          <HistorySlider
            label="Variation"
            history="Planting variation"
            value={round(furniture.planting.jitter, 2)}
            min={0}
            max={1}
            step={0.05}
            onChange={(value) => patchRoadFurniture(entity.id, null, { planting: { jitter: value } })}
          />
        </>
      )}
      </>}

      <Select
        label="Stop side"
        value={stopSide}
        options={[{ value: '1', label: 'Right' }, { value: '-1', label: 'Left' }]}
        onChange={(value) => setStopSide(value === '-1' ? '-1' : '1')}
      />
      <Btn
        onClick={() => {
          if (node !== null) addBusStop(entity.id, node, stopSide === '-1' ? -1 : 1);
        }}
        title="Cuts a layby into the kerb at the selected control point"
      >
        {node !== null ? `⏹ Bus stop at node ${node}` : '⏹ Select a node first'}
      </Btn>
      {furniture.busStops.map((stop, index) => (
        <Btn
          key={`${stop.node}-${stop.side}`}
          onClick={() => removeBusStop(entity.id, index)}
          title="Remove this stop"
        >
          ✕ Stop · node {stop.node} · {stop.side < 0 ? 'left' : 'right'}
        </Btn>
      ))}
      {furniture.busStops.length > 0 && (
        <>
          <HistorySlider
            label="Bay depth"
            value={round(furniture.busStop.bayDepth, 1)}
            min={1.5}
            max={6}
            step={0.1}
            onChange={(value) => patchRoadFurniture(entity.id, null, { busStop: { bayDepth: value } })}
          />
          <HistorySlider
            label="Bay length"
            value={round(furniture.busStop.bayLength, 1)}
            min={6}
            max={40}
            step={0.5}
            onChange={(value) => patchRoadFurniture(entity.id, null, { busStop: { bayLength: value } })}
          />
          <HistorySlider
            label="Bay taper"
            value={round(furniture.busStop.taper, 1)}
            min={2}
            max={25}
            step={0.5}
            onChange={(value) => patchRoadFurniture(entity.id, null, { busStop: { taper: value } })}
          />
          <Toggle
            label="Shelter"
            value={furniture.busStop.shelter}
            onChange={(value) => patchRoadFurniture(entity.id, 'Bus shelter', { busStop: { shelter: value } })}
          />
        </>
      )}
    </>
  );
}

/**
 * The traffic control scheme.
 *
 * There is nothing here about *where* a signal goes: junctions are found from
 * the network's own node degrees, and the heads land at each approach's own
 * stop line. What the author edits is the plan — thresholds, stage lengths, and
 * where in the cycle the viewport is showing.
 */
function SignalSchemeEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const scheme = readSignalScheme(entity.data);
  const report = useRoadReport();
  // Two phases is the common case (a crossroads); the readout is a worked
  // example of the timings above rather than a claim about a specific junction.
  const example = signalTiming(2, scheme);

  return (
    <>
      <Toggle
        label="Enabled"
        value={scheme.enabled}
        onChange={(value) => patchSignalScheme(entity.id, { enabled: value })}
      />
      <HistorySlider
        label="Min. junction arms"
        value={scheme.minDegree}
        min={3}
        max={6}
        step={1}
        onChange={(value) => patchSignalScheme(entity.id, { minDegree: Math.round(value) }, null)}
      />
      <HistorySlider
        label="Min. road class"
        value={scheme.minPriority}
        min={0}
        max={4}
        step={1}
        onChange={(value) => patchSignalScheme(entity.id, { minPriority: Math.round(value) }, null)}
      />
      <HistorySlider
        label="Green"
        value={round(scheme.greenSeconds, 1)}
        min={5}
        max={90}
        step={1}
        onChange={(value) => patchSignalScheme(entity.id, { greenSeconds: value }, null)}
      />
      <HistorySlider
        label="Amber"
        value={round(scheme.amberSeconds, 1)}
        min={1}
        max={8}
        step={0.5}
        onChange={(value) => patchSignalScheme(entity.id, { amberSeconds: value }, null)}
      />
      <HistorySlider
        label="All-red"
        value={round(scheme.allRedSeconds, 1)}
        min={0}
        max={8}
        step={0.5}
        onChange={(value) => patchSignalScheme(entity.id, { allRedSeconds: value }, null)}
      />
      <Toggle
        label="Pedestrian stage"
        value={scheme.pedestrian}
        onChange={(value) => patchSignalScheme(entity.id, { pedestrian: value })}
      />
      {scheme.pedestrian && (
        <HistorySlider
          label="Walk"
          value={round(scheme.pedestrianSeconds, 1)}
          min={4}
          max={40}
          step={1}
          onChange={(value) => patchSignalScheme(entity.id, { pedestrianSeconds: value }, null)}
        />
      )}
      <Toggle
        label="Drive on right"
        value={scheme.driveOnRight}
        onChange={(value) => patchSignalScheme(entity.id, { driveOnRight: value })}
      />
      <HistorySlider
        label="Preview at"
        value={round(scheme.previewSeconds, 1)}
        min={0}
        max={Math.max(1, Math.ceil(example.cycleSeconds))}
        step={0.5}
        onChange={(value) => patchSignalScheme(entity.id, { previewSeconds: value }, null)}
      />
      <p className="hint">
        {report?.stats.furniture.signalisedJunctions ?? 0} junctions signalised ·{' '}
        {report?.stats.furniture.signalHeads ?? 0} heads · a 2-phase junction cycles in{' '}
        {round(example.cycleSeconds, 1)} s
      </p>
    </>
  );
}

function RoundaboutEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const updateEntity = useEditor((state) => state.updateEntity);
  return (
    <>
      <HistorySlider
        label="Radius"
        history="Roundabout radius"
        value={round(roundaboutRadius(entity), 1)}
        min={8}
        max={48}
        step={0.5}
        onChange={(value) =>
          updateEntity(entity.id, { data: { ...entity.data, radius: value }, scale: [1, 1, 1] })}
      />
      <InfoCard>Roads whose ends reach the ring attach automatically and get a give-way line.</InfoCard>
    </>
  );
}

function CarParkEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const updateEntity = useEditor((state) => state.updateEntity);
  const pushHistory = useEditor((state) => state.pushHistory);
  const report = useRoadReport();
  const spec = carParkSpecFromData(entity.data);
  const bays = report?.graph.carParks.find((park) => park.id === entity.id)?.bays ?? 0;

  /** A slider's per-move write; the drag's one entry is already open. */
  const write = (data: Record<string, unknown>) =>
    updateEntity(entity.id, { data: { ...entity.data, ...data } });

  /** A discrete change — the Bay angle Select — which is already one step. */
  const patch = (label: string, data: Record<string, unknown>) => {
    pushHistory(label);
    write(data);
  };

  const halfX = Math.max(...spec.polygon.map((point) => Math.abs(point.x)));
  const halfZ = Math.max(...spec.polygon.map((point) => Math.abs(point.z)));
  const resize = (nextHalfX: number, nextHalfZ: number) =>
    write({
      polygon: [
        [-nextHalfX, 0, -nextHalfZ],
        [nextHalfX, 0, -nextHalfZ],
        [nextHalfX, 0, nextHalfZ],
        [-nextHalfX, 0, nextHalfZ],
      ],
    });

  return (
    <>
      {/* Width and Depth move the same polygon, so they share a history label. */}
      <HistorySlider label="Width" history="Car park size" value={round(halfX * 2, 1)} min={10} max={160} step={1} onChange={(v) => resize(v / 2, halfZ)} />
      <HistorySlider label="Depth" history="Car park size" value={round(halfZ * 2, 1)} min={10} max={160} step={1} onChange={(v) => resize(halfX, v / 2)} />
      <HistorySlider label="Bay width" value={spec.bayWidth} min={2.2} max={3.6} step={0.05} onChange={(v) => write({ bayWidth: v })} />
      <HistorySlider label="Bay depth" value={spec.bayDepth} min={4} max={7} step={0.1} onChange={(v) => write({ bayDepth: v })} />
      <HistorySlider label="Aisle" history="Aisle width" value={spec.aisleWidth} min={4} max={12} step={0.1} onChange={(v) => write({ aisleWidth: v })} />
      <Select
        label="Surface"
        value={roadSurfaceOf(entity.data).id}
        options={SURFACE_OPTIONS}
        onChange={(value) => setRoadSurface(entity.id, value as RoadSurfaceId)}
      />
      <Select
        label="Bay angle"
        value={String(spec.bayAngle)}
        options={BAY_ANGLES.map((angle) => ({ value: String(angle), label: `${angle}°` }))}
        onChange={(value) => patch('Bay angle', { bayAngle: Number(value) as BayAngle })}
      />
      <Btn onClick={() => snapCarParkToNearestRoad(entity.id)}>⇥ Snap to nearest road</Btn>
      <p className="hint">{bays} bays</p>
    </>
  );
}

export default function RoadsPanel() {
  const selected = useSelectedEntities();
  const report = useRoadReport();
  const [newClass, setNewClass] = useState<RoadClassId>('residential');
  const road = selected.find((entity) => entity.kind === 'road');
  const primitive = road ? roadPrimitiveOf(road) : null;

  return (
    <div className="panel-body">
      <CreateGroup>
        <Section title="Create">
          <Select label="Class" value={newClass} options={CLASS_OPTIONS} onChange={(v) => setNewClass(v as RoadClassId)} />
          <Btn onClick={() => addSplineRoad(newClass)}>＋ Road</Btn>
          <Btn onClick={() => addRoundabout()}>＋ Roundabout</Btn>
          <Btn onClick={() => addCarPark()}>＋ Car park</Btn>
          <Btn onClick={() => addSignalScheme()} title="Signalises every junction that qualifies">
            ＋ Traffic signals
          </Btn>
        </Section>
      </CreateGroup>

      {road && primitive && (
        <>
          <Divider />
          <SelectionGroup title={road.name}>
            <Section title={PRIMITIVE_TITLES[primitive]}>
              {primitive === 'road' && <RoadEditor entity={road} />}
              {primitive === 'roundabout' && <RoundaboutEditor entity={road} />}
              {primitive === 'carpark' && <CarParkEditor entity={road} />}
              {primitive === 'signals' && <SignalSchemeEditor entity={road} />}
            </Section>

            {primitive === 'road' && (
              <Section title="Street furniture">
                <StreetFurnitureEditor entity={road} />
              </Section>
            )}

            {primitive === 'road' && (
              <Section title="Section markings" defaultOpen={false}>
                <SectionMarkings entity={road} />
              </Section>
            )}
          </SelectionGroup>
          {/* Accra Flight: the road's sides, Right & Left, Right and Left */}
          {primitive === 'road' && ACCRA_SIDES && <RoadSidesGroups entity={road} />}
        </>
      )}

      {/* The network report is about every road at once, not the selected one. */}
      <Divider />

      <Section title="Network" defaultOpen={false} wide>
        {report ? (
          <>
            <p className="hint">
              {report.stats.edges} edges · {report.stats.nodes} nodes · {report.stats.junctions} junctions ·{' '}
              {report.stats.carParks} car parks ({report.stats.bays} bays)
            </p>
            <p className="hint">
              {report.stats.drawCalls} draw calls · {report.stats.triangles.toLocaleString()} triangles ·{' '}
              {(report.stats.surfaceVertices + report.stats.markingVertices).toLocaleString()} vertices ·{' '}
              rebuilt in {report.stats.buildMs.toFixed(1)} ms
            </p>
            <p className="hint">
              {report.stats.furniture.curbedEdges} kerb runs · {report.stats.furniture.pavedBands} paved bands ·{' '}
              {report.stats.furniture.busStops} bus stops · {report.stats.furniture.signalHeads} signal heads ·{' '}
              {report.stats.furniture.plants} plants ({report.stats.furniture.propInstances} instances in{' '}
              {report.stats.furniture.propDrawCalls} batches)
            </p>
            {report.skipped.map((entry) => (
              <p className="hint" key={entry.entityId}>
                skipped {entry.entityId}: {entry.reason}
              </p>
            ))}
            {report.notes.map((note) => (
              <p className="hint" key={note.what}>
                capped {note.what}: {note.requested.toLocaleString()} requested,{' '}
                {note.allowed.toLocaleString()} drawn
              </p>
            ))}
            <Btn
              onClick={() => {
                void navigator.clipboard?.writeText(JSON.stringify(report.graph));
              }}
            >
              ⧉ Copy road graph JSON
            </Btn>
          </>
        ) : (
          <InfoCard>No roads yet.</InfoCard>
        )}
      </Section>
    </div>
  );
}
