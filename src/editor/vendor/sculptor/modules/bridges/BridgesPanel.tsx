/**
 * The Bridges dock panel.
 *
 * Three jobs, in the order an author works: pick a structure and what it
 * carries; grade-separate the crossings the road network already has; drop a
 * whole interchange. Everything it shows about a bridge is *derived* — the deck
 * width, the span count, the pier heights and the grade are all read back out of
 * the resolved profile rather than being sliders, because they are consequences
 * of the class and the road, not independent settings.
 */
import { useMemo, useState } from 'react';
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
  Slider,
} from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { resolveRoadProfile } from '../../../roads/roadClasses';
import {
  BRIDGE_STRUCTURES,
  BRIDGE_STRUCTURE_IDS,
  applyBridgeStructure,
  bridgeClassOf,
  materialsFor,
  resolveBridgeProfile,
} from './bridgeClasses';
import type { BridgeMaterialId, BridgeStructureId } from './bridgeClasses';
import { bridgePrimitiveOf, DEFAULT_CLEARANCE } from './bridgeEntity';
import {
  addInterchange,
  flipOverpass,
  gradeSeparateCrossing,
  roadOptions,
  setCarriedRoad,
} from './bridgeEditing';
import { INTERCHANGE_FORMS, INTERCHANGE_LABELS } from './interchanges';
import type { InterchangeForm } from './interchanges';
import { useBridgeReport } from './bridgeStats';

const STRUCTURE_OPTIONS = BRIDGE_STRUCTURE_IDS.map((id) => ({
  value: id,
  label: BRIDGE_STRUCTURES[id].label,
}));

const round = (value: number, digits = 1): number => Number(value.toFixed(digits));

function BridgeEditor({ entity }: Readonly<{ entity: EntityBase }>) {
  const updateEntity = useEditor((state) => state.updateEntity);
  const pushHistory = useEditor((state) => state.pushHistory);
  const carriedRoad = useEditor((state) => {
    const id = entity.data.roadId;
    return typeof id === 'string' ? (state.entities[id] ?? null) : null;
  });
  const roads = useMemo(() => roadOptions(), []);
  const { structure } = bridgeClassOf(entity.data);
  const carried = carriedRoad ? resolveRoadProfile(carriedRoad.data) : null;
  const profile = resolveBridgeProfile(entity.data, carried);
  const primitive = bridgePrimitiveOf(entity);

  /**
   * A write with no history of its own — what a slider's `onChange` calls.
   *
   * The entry a drag belongs to is opened once by `HistorySlider`, before the
   * first move. See `ui/HistorySlider.tsx`.
   */
  const write = (data: Record<string, unknown>) =>
    updateEntity(entity.id, { data: { ...entity.data, ...data } });

  /** A discrete change — a Select — which is already one step. */
  const patch = (label: string, data: Record<string, unknown>) => {
    pushHistory(label);
    write(data);
  };

  return (
    <>
      <Select
        label="Structure"
        value={structure.id}
        options={STRUCTURE_OPTIONS}
        onChange={(value) => {
          pushHistory('Bridge structure');
          updateEntity(entity.id, { data: applyBridgeStructure(entity.data, value as BridgeStructureId) });
        }}
      />
      <Select
        label="Material"
        value={profile.material.id}
        options={materialsFor(structure.id).map((material) => ({ value: material.id, label: material.label }))}
        onChange={(value) => patch('Bridge material', { material: value as BridgeMaterialId })}
      />
      <Select
        label="Carries"
        value={typeof entity.data.roadId === 'string' ? entity.data.roadId : ''}
        options={[{ value: '', label: '— nothing —' }, ...roads]}
        onChange={(value) => setCarriedRoad(entity.id, value === '' ? null : value)}
      />
      {primitive === 'overpass' ? (
        <>
          <HistorySlider
            label="Clearance"
            history="Overpass clearance"
            value={round(typeof entity.data.clearance === 'number' ? entity.data.clearance : DEFAULT_CLEARANCE)}
            min={3}
            max={12}
            step={0.1}
            onChange={(value) => write({ clearance: value })}
          />
          <HistorySlider
            label="Max grade %"
            history="Overpass grade"
            value={round((typeof entity.data.maxGrade === 'number' ? entity.data.maxGrade : 0.06) * 100)}
            min={2}
            max={12}
            step={0.5}
            onChange={(value) => write({ maxGrade: value / 100 })}
          />
          <Btn onClick={() => flipOverpass(entity.id)}>⇅ Swap which road goes over</Btn>
          <InfoCard>
            Length is derived: the clearance and the grade limit decide how long the approach has to be.
          </InfoCard>
        </>
      ) : (
        <HistorySlider
          label="Length"
          history="Bridge length"
          value={round(typeof entity.data.length === 'number' ? entity.data.length : 60)}
          min={20}
          max={600}
          step={2}
          onChange={(value) => write({ length: value })}
        />
      )}
      {carried === null && (
        <HistorySlider
          label="Deck width"
          value={round(typeof entity.data.width === 'number' ? entity.data.width : 10)}
          min={4}
          max={40}
          step={0.5}
          onChange={(value) => write({ width: value })}
        />
      )}
      <InfoCard>
        {carried
          ? `Deck ${round(profile.deck.width)} m — ${carried.lanes} × ${round(carried.laneWidth)} m ${carried.label} + edge beams`
          : `Deck ${round(profile.deck.width)} m — carrying nothing, so the width is authored`}
        {'. Spans ~'}
        {round(profile.preferredSpan)} m ({profile.material.label} on {structure.label.toLowerCase()}).
      </InfoCard>
    </>
  );
}

function CrossingsSection() {
  const report = useBridgeReport();
  const crossings = report?.crossings ?? [];
  if (crossings.length === 0) {
    return <InfoCard>No at-grade crossings. Two roads that cross become one here.</InfoCard>;
  }
  return (
    <>
      {crossings.slice(0, 8).map((crossing) => (
        <Btn key={crossing.nodeId} onClick={() => gradeSeparateCrossing(crossing)}>
          ⤴ {crossing.upperName} over {crossing.lowerName} ({Math.round((crossing.angle * 180) / Math.PI)}°)
        </Btn>
      ))}
      <InfoCard>
        Separating a crossing dissolves its junction: the roads keep running through, and the upper one gets a deck.
      </InfoCard>
    </>
  );
}

function InterchangeSection() {
  const [form, setForm] = useState<InterchangeForm>('diamond');
  const [rotation, setRotation] = useState(0);
  return (
    <>
      <Select
        label="Form"
        value={form}
        options={INTERCHANGE_FORMS.map((id) => ({ value: id, label: INTERCHANGE_LABELS[id] }))}
        onChange={(value) => setForm(value as InterchangeForm)}
      />
      <Slider label="Rotation°" value={rotation} min={0} max={180} step={5} onChange={setRotation} />
      <Btn onClick={() => addInterchange(form, { rotation: (rotation * Math.PI) / 180 })}>
        ＋ Add {INTERCHANGE_LABELS[form].toLowerCase()}
      </Btn>
      <InfoCard>
        Ramps are one-way single-lane roads, so they drape, get edge lines and appear in the exported network like any
        other road. Crossings inside the layout are grade-separated automatically.
      </InfoCard>
    </>
  );
}

export default function BridgesPanel() {
  const selected = useSelectedEntities().filter((entity) => entity.kind === 'bridge');
  const report = useBridgeReport();
  return (
    // A single `panel-body` root, like every other dock panel: this used to be a
    // bare fragment, which left the sections as direct children of the dock and
    // gave the panel's responsive container query nothing to key on.
    <div className="panel-body">
      {selected.length === 1 && (
        <>
          <SelectionGroup title={selected[0].name}>
            <Section title="Deck & structure">
              <BridgeEditor entity={selected[0]} />
            </Section>
          </SelectionGroup>
          <Divider />
        </>
      )}
      <CreateGroup>
        {/* Both of these put structures into the world — one crossing at a time,
            or a whole interchange at once. */}
        <Section title="Grade separation" wide>
          <CrossingsSection />
        </Section>
        <Section title="Interchanges">
          <InterchangeSection />
        </Section>
      </CreateGroup>
      {report && (
        <>
          <Divider />
          <Section title="Build" wide>
            <p className="hint">
              {report.stats.bridges} bridges ({report.stats.overpasses} overpasses, {report.stats.carrying} carrying a
              road) · {report.stats.piers} piers, {report.stats.towers} towers ·{' '}
              {report.stats.surfaceTriangles + report.stats.markingTriangles} triangles in {report.stats.drawCalls} draw
              calls · steepest deck {report.stats.maxGradePercent.toFixed(1)}% · {report.stats.buildMs.toFixed(1)} ms
            </p>
          </Section>
        </>
      )}
    </div>
  );
}
