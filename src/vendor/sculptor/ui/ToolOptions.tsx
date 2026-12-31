/**
 * Context bar under the toolbar: shows quick controls for whatever tool is
 * currently active (brush size/strength, paint layer, road spacing, place &
 * edit options for the toolbox tools, …), the way Photoshop's options bar works.
 *
 * Each entity kind has a reusable "editor" (its place-tool options); these are
 * also shown when the Select tool has that entity selected, so selecting a layer
 * surfaces its real options rather than only the transform fields.
 */
// Accra Flight (src/editor): copied from flight-sim's src/sculptor/ui/ToolOptions.tsx and cut to the game's tools:
// the transform readouts for whatever the gizmo can move, and a bar each for the blocks, the place tools, the area
// and the road surface; Clay's own road bars (Road, Paint Road) came back with its roads (14 Oct 2026), Add Spline
// Road putting the road where you look. Clay's sculpt, paint, river, rock and power-line bars are gone with those tools.
import { NextLine, ToolChip } from '../../../editor/frame/OptionsBar';
import { Axes, BarRow, MainFields, Ranged } from '../../../editor/frame/BarFields';
import { KindButton } from '../../../editor/frame/KindPick'; // ACCRA: a tool's kinds, each with its icon
import { Icon } from './icons';
import { iconFor } from './LayerRow';
import { RoadCreate } from '../../../editor/panels/roads';
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import RangeSlider from './RangeSlider';
import { Hint } from './Hint';
import { CURVE_TRACK_STEPS, curvedToValue, snapToStep, valueToCurve } from './sliderCurve';
import { useTools } from '../../../editor/tools';
import { FX_KINDS, FX_KIND_IDS } from '../../../gen/place/fx';
import { SOUND_CATALOGUE } from '@sculptor/modules/sound/soundCatalogue';
import { getZoomApi } from '@sculptor/viewport/zoomShortcut';
import { MAX_ZOOM_SPEED, MIN_ZOOM_SPEED } from '@sculptor/viewport/zoomGesture';
import { gizmoFor } from '../../../editor/accra';
import { toolBarFor } from '../../../editor/extensions';
import { SelectionTail } from '../../../editor/selection';
import { SEA_KINDS } from '../../../sea/objects'; // ACCRA: the sea's things
import { SURFACES } from '../../../roads/ways';
import {
  addRoadPoint,
  removeRoadPoint,
  breakRoadAtActive,
  simplifyRoad,
  smoothRoad,
  ROAD_CLASSES,
  ROAD_CLASS_IDS,
  applyRoadClass,
  defaultSurfaceWidth,
  roadClassOf,
  roadPrimitiveOf,
} from '@sculptor/modules/roads/RoadsModule';
import type { RoadClassId } from '@sculptor/modules/roads/RoadsModule';
import { addRoadHere } from '../../../editor/modules/drawnRoads';
import { CATEGORIES } from '../../../editor/modules/placedBuildings';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { LOOK, LOOK_CLASSES, PAINT_CLASSES } from '../../../gen/groundPaint';
import { newBridge, addBridgeAt, applyBridgeStructure, bridgeClassOf, groundUnder, type BridgeStructureId } from '../../../editor/modules/bridges';
import { TUNNEL_TYPE_KEYS, carveTunnel, createTunnel } from '../../../editor/modules/tunnels';
import { drawCancel, drawFinish, drawUndo } from '../../../editor/draw';
import { FEATURE_KINDS, KIND_GROUPS, WALL_STYLES, type WallStyle } from '../../../data/waterFeatures';
import { DRAIN_DEFAULTS, DRAIN_KINDS, DRAIN_LABELS, HEDGE_PLANTS, HEDGE_SHAPES, WALL_MATS, WALL_MAT_HEIGHT, type DrainKind } from '../../../data/worldEdits';
import SculptModifierReadout, { altVerb } from '@sculptor/modules/terrain/SculptHud';
import { SCULPT_RADIUS_CURVE, SCULPT_RADIUS_MAX, type SculptTool } from '@sculptor/modules/terrain/sculpt';

/** ACCRA: the sea's Draw tools: what each draws, how, and whether it is an outline (src/sea/objects.ts) */
const SEA_TOOLS: Record<string, [string, string, boolean] | undefined> = Object.fromEntries(SEA_KINDS.map((d) => [d.tool, [d.noun[0], d.draw, d.closed]]));

/** (Accra Flight: exported for the extensions' own tool bars, src/editor/selection.tsx) */
export function MiniSlider({
  label,
  value,
  min,
  max,
  step = 1,
  curve = 1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /**
   * Track shaping exponent. `1` (the default) is linear, so every existing
   * caller is untouched; `> 1` gives the low end more of the track — see
   * `ui/sliderCurve.ts` for why the sculpt brush needs it.
   */
  curve?: number;
  onChange: (v: number) => void;
}) {
  /**
   * Total by construction. Call sites reach into `entity.data` with an `as number` cast that
   * the type system cannot check, and several payloads legitimately omit the field — a bridge
   * only carries `data.width` when it has no road to take its deck width from. An undefined
   * value used to reach `value.toFixed()` and throw *during render*, which unwound the whole
   * options bar: selecting a road or bridge blanked the panel and left the toolbar dead, so
   * "add spline road" appeared to stop working. One missing field must never do that.
   *
   * It still complains in dev, because silently substituting a number would hide the real
   * bug — the payload not carrying what the caller claimed.
   */
  const usable = Number.isFinite(value) ? value : min;
  if (import.meta.env.DEV && !Number.isFinite(value)) {
    console.warn(`MiniSlider "${label}": expected a number, got ${String(value)} — falling back to ${min}.`);
  }
  // ACCRA: a straight range of few steps is Kobina's scrub field (src/editor/ui/ScrubField.tsx, `fitsScrub`; 9 Nov 2026)
  // (26 Dec 2026: every straight one, its label before it; a curved one keeps the track that knows its curve)
  if (curve === 1) {
    return <label className="to-field"><span>{label}</span><Ranged label={label} value={usable} min={min} max={max} step={step} onChange={onChange} /></label>;
  }
  return (
    <label className="to-field">
      <span>{label}</span>
      <div className="to-curve"><RangeSlider
          value={Math.round(valueToCurve(usable, min, max, curve) * CURVE_TRACK_STEPS)}
          min={0}
          max={CURVE_TRACK_STEPS}
          step={1}
          onChange={(raw) =>
            onChange(snapToStep(curvedToValue(raw / CURVE_TRACK_STEPS, min, max, curve), min, max, step))
          }
          size="sm"
          showValue={false}
        />
      <b>{step < 1 ? usable.toFixed(2) : usable}</b></div>
    </label>
  );
}

function MiniSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="to-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

function MiniBtn({ children, onClick, active }: { children: React.ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button className={`to-btn ${active ? 'to-btn-on' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}

function MiniToggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="to-field to-toggle">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function Col({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="to-col">
      {title && <span className="to-col-title">{title}</span>}
      <div className="to-col-body">{children}</div>
    </div>
  );
}

export default function ToolOptions() {
  const tool = useEditor((s) => s.activeTool);
  const navMode = useEditor((s) => s.navMode);
  const cameraMode = useEditor((s) => s.cameraMode);
  const updateEntity = useEditor((s) => s.updateEntity);
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const isolate = useEditor((s) => s.isolate);
  const setBlocks = useEditor((s) => s.setBlocks);
  const showWholeCity = useEditor((s) => s.showWholeCity);
  const selected = useSelectedEntities();
  const addEntity = useEditor((s) => s.addEntity);
  const t = useTools();
  const roadPaint = useEditor((s) => s.roadPaint);
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush);
  const setRoadPaint = useEditor((s) => s.setRoadPaint);
  const zoomSpeed = useEditor((s) => s.zoomSpeed);
  const setZoomSpeed = useEditor((s) => s.setZoomSpeed);

  /* ---- transform columns (shared) ---- */
  const posCol = (e: EntityBase) => <Col title="Position"><Axes undo="Move" step={0.1} digits={1} value={e.position} onChange={(v) => { updateEntity(e.id, { position: v }); }} /></Col>;
  const rotCol = (e: EntityBase) => <Col title="Rotation"><Axes undo="Turn" step={0.01} digits={2} value={e.rotation} onChange={(v) => { updateEntity(e.id, { rotation: v }); }} /></Col>;
  const sclCol = (e: EntityBase) => <Col title="Scale"><Axes undo="Stretch" step={0.01} digits={2} value={e.scale} onChange={(v) => { updateEntity(e.id, { scale: v }); }} /></Col>;

  /* ---- per-kind editors (reused by place tools and the Select tool) ---- */
  /**
   * The `road` kind carries four primitives (a spline road, a roundabout, a car
   * park and a traffic-control scheme) and only the first has a width or a
   * control-point list. Rendering the spline controls for the others fed
   * `undefined` into `MiniSlider`, which crashed the whole options bar on
   * `value.toFixed` — so the others are sent to the Roads dock panel, which is
   * where their real controls live.
   */
  const editRoadPrimitive = (road: EntityBase) => (
    <Col title={road.name}>
      {/* The primitive's kind stays on the face — it is what the author is
          looking at — and only the "go elsewhere" instruction folds away. */}
      <span className="to-readout">{roadPrimitiveOf(road)}</span>
      <Hint>Open the Roads panel to edit a {roadPrimitiveOf(road)}.</Hint>
    </Col>
  );

  const editSplineRoad = (road: EntityBase) => (
    <>
      <Col title={road.name}>
        {/* `value` is the *resolved* class: a legacy road stores
            `type: 'asphalt'`, which is not one of the options, so the raw field
            would leave the select showing nothing. `onChange` goes through
            `applyRoadClass` because writing `type` alone does not re-class
            anything — `roadClassOf` prefers `class`. */}
        <MiniSelect
          label="Type"
          value={roadClassOf(road.data).id}
          options={ROAD_CLASS_IDS.map((v) => ({ value: v, label: ROAD_CLASSES[v].label }))}
          onChange={(v) => updateEntity(road.id, { data: applyRoadClass(road.data, v as RoadClassId) })}
        />
        {/* min 2, not 3: a track's own default total width is 2.5 m.
            A road authored through the class model carries no `data.width` — width is
            derived from the class's lane count — so fall back to the class's own default
            total rather than showing an empty slider. */}
        <MiniSlider
          label="Width"
          value={(road.data.width as number) ?? defaultSurfaceWidth(roadClassOf(road.data))}
          min={2}
          max={24}
          step={0.5}
          onChange={(v) => updateEntity(road.id, { data: { ...road.data, width: v } })}
        />
      </Col>
      <Col title="Shape">
        <MiniToggle label="Closed loop" value={(road.data.closed as boolean) ?? false} onChange={(v) => updateEntity(road.id, { data: { ...road.data, closed: v } })} />
        <div className="to-btn-row">
          <MiniBtn onClick={() => addRoadPoint(road.id)}>＋ Pt</MiniBtn>
          <MiniBtn onClick={() => removeRoadPoint(road.id)}>－ Pt</MiniBtn>
          <MiniBtn onClick={() => breakRoadAtActive()}>✂ Split</MiniBtn>
        </div>
        <div className="to-btn-row">
          <MiniBtn onClick={() => smoothRoad(road.id)}>〰 Smooth</MiniBtn>
          <MiniBtn onClick={() => simplifyRoad(road.id)}>⌁ Simplify</MiniBtn>
        </div>
      </Col>
      <Hint>Drag handles to reshape · double-click the road to add an anchor, an anchor to delete it</Hint>
    </>
  );

  const editRoad = (road: EntityBase) =>
    (roadPrimitiveOf(road) === 'road' ? editSplineRoad(road) : editRoadPrimitive(road));

  const editBridge = (b: EntityBase) => (
    <Col title={b.name}>
      {/* `structure` and the legacy `type` must move together — see
          `bridgeClasses.applyBridgeStructure`, which also coerces the material
          into one the new structure supports. */}
      <KindButton tool="place.bridge" value={bridgeClassOf(b.data).structure.id} onChange={(v) => updateEntity(b.id, { data: applyBridgeStructure(b.data, v as BridgeStructureId) })} />
      <MiniSlider label="Length" value={(b.data.length as number) ?? 60} min={20} max={600} step={2} onChange={(v) => updateEntity(b.id, { data: { ...b.data, length: v } })} />
      {/* `data.width` is only the *fallback* deck width, used when the bridge carries no
          road (see bridgeDeckSection) — so it is legitimately absent and must be defaulted
          here rather than cast and hoped for. */}
      <MiniSlider label="Width" value={(b.data.width as number) ?? 10} min={4} max={28} step={0.5} onChange={(v) => updateEntity(b.id, { data: { ...b.data, width: v } })} />
      {/* Accra Flight: the deck's height above the ground under the bridge's middle (Clay's Deck Y is its world Y) */}
      <MiniSlider label="Deck height" value={b.position[1] - groundUnder(b)} min={-10} max={80} step={0.5} onChange={(v) => updateEntity(b.id, { position: [b.position[0], groundUnder(b) + v, b.position[2]] })} />
      <MiniSlider label="Rotation" value={b.rotation[1]} min={0} max={Math.PI * 2} step={0.05} onChange={(v) => updateEntity(b.id, { rotation: [0, v, 0] })} />
    </Col>
  );

  const editTunnel = (tn: EntityBase) => (
    <>
      <Col title={tn.name}>
        <MiniSelect label="Type" value={tn.data.type as string} options={TUNNEL_TYPE_KEYS.map((v) => ({ value: v, label: v }))} onChange={(v) => updateEntity(tn.id, { data: { ...tn.data, type: v } })} />
        <MiniSlider label="Length" value={tn.data.length as number} min={20} max={300} step={2} onChange={(v) => updateEntity(tn.id, { data: { ...tn.data, length: v } })} />
        <MiniSlider label="Width" value={tn.data.width as number} min={6} max={28} step={0.5} onChange={(v) => updateEntity(tn.id, { data: { ...tn.data, width: v } })} />
        <MiniSlider label="Height" value={tn.data.height as number} min={6} max={24} step={0.5} onChange={(v) => updateEntity(tn.id, { data: { ...tn.data, height: v } })} />
        {/* Accra Flight: the floor's height over the ground under the tunnel's middle (Clay's Floor Y is a world height) */}
        <MiniSlider label="Floor height" value={tn.position[1] - (tn.data.height as number) / 2 - groundUnder(tn)} min={-30} max={30} step={0.5} onChange={(v) => updateEntity(tn.id, { position: [tn.position[0], groundUnder(tn) + v + (tn.data.height as number) / 2, tn.position[2]] })} />
        <MiniSlider label="Rotation" value={tn.rotation[1]} min={0} max={Math.PI * 2} step={0.05} onChange={(v) => updateEntity(tn.id, { rotation: [0, v, 0] })} />
      </Col>
      <MiniBtn onClick={() => { if (!carveTunnel(tn)) useEditor.getState().setStatus('Nothing to carve: the ground is below the floor there'); }}>⛏ Carve Approach</MiniBtn>
    </>
  );

  const nameOf = (e: EntityBase) => <span className="to-name" title={e.name}><Icon name={iconFor(e)} size={14} />{selected.length > 1 ? `${selected.length} picked` : e.name}</span>;

  let content: React.ReactNode = null;
  /**
   * A tool with nothing selected yet. The name has to stay on the face of the
   * bar — with the prose folded away, a branch that rendered only a ⓘ would
   * leave the author no way to tell which tool is armed.
   */
  const armedWith = (name: string, hint: React.ReactNode) => (
    <>
      <span className="to-name">{name}</span>
      <Hint>{hint}</Hint>
    </>
  );
  const needsSelection = (name: string) =>
    armedWith(name, 'click something in the view to select it · drag the gizmo to transform');

  const Bar = toolBarFor(tool);
  if (navMode) {
    content = armedWith(`${cameraMode} camera`, cameraMode === 'fly'
      ? 'drag to look round · W A X D fly · Space / Q up and down · Shift boost' : cameraMode === 'pan' ? 'drag to pan · scroll to zoom' : 'drag to orbit · scroll to zoom');
  } else if (Bar) {
    // (an extension's tool: its own bar, src/editor/extensions.ts)
    content = <Bar />;
  } else if (tool === 'zoom') {
    // Accra Flight: Clay's zoom bar (its speed and its Frame buttons), towards where you pressed
    content = (
      <>
        <span className="to-name">zoom</span>
        <MiniSlider label="Speed" value={zoomSpeed} min={MIN_ZOOM_SPEED} max={MAX_ZOOM_SPEED} step={0.05} onChange={setZoomSpeed} />
        <Col title="Frame">
          <div className="to-btn-row">
            <MiniBtn onClick={() => { if (!getZoomApi()?.fitSelection()) getZoomApi()?.fitWorld(); }}>⤢ Selection</MiniBtn>
            <MiniBtn onClick={() => getZoomApi()?.fitWorld()}>⌂ World</MiniBtn>
          </div>
        </Col>
        <Hint>drag right/up to zoom in, left/down to zoom out, towards where you pressed · click to step in · ⌥click to step out · scroll zooms too</Hint>
      </>
    );
  } else if (tool === 'select' || tool === 'move' || tool === 'rotate' || tool === 'scale') {
    const e = selected[0];
    if (!e) {
      content = tool === 'select'
        ? armedWith('select', 'click a structure, an area, a hand-built model, or (in an isolated block) a building or a plant; the sky, the ground, the water and street life are in Entities')
        : needsSelection(tool === 'scale' ? 'stretch' : tool === 'rotate' ? 'turn' : tool);
    } else {
      const g = gizmoFor(e);
      content = e.kind === 'road' && tool === 'select' ? <>{nameOf(e)}{editRoad(e)}</> : (
        <>
          {nameOf(e)}
          {g?.translate && (tool === 'select' || tool === 'move') && posCol(e)}
          {g?.rotate && (tool === 'select' || tool === 'rotate') && rotCol(e)}
          {g?.scale && (tool === 'select' || tool === 'scale') && sclCol(e)}
          {tool === 'select' && selected.length === 1 && <MainFields e={e} />}
          {!g && <Hint>its properties are on the right; it does not move</Hint>}
        </>
      );
    }
  } else if (tool.startsWith('sculpt')) {
    // Accra Flight: Raise to Road's name in words (its id is sculpt.toRoad)
    const name = tool === 'sculpt.toRoad' ? 'raise to road' : tool.split('.')[1];
    const inverse = altVerb(tool as SculptTool);
    content = (
      <>
        <span className="to-name">{name} brush</span>
        {/* Accra Flight: down to half a metre (Clay's 2); below the ground's 3.9 m lattice a brush moves the one point nearest the pointer */}
        <MiniSlider label="Radius" value={brush.radius} min={0.5} max={SCULPT_RADIUS_MAX} step={0.5} curve={SCULPT_RADIUS_CURVE} onChange={(v) => setBrush({ radius: v })} />
        <MiniSlider label="Strength" value={brush.strength} min={0.01} max={3} step={0.01} onChange={(v) => setBrush({ strength: v })} />
        {/* Accra Flight: the falloff is the brush's feather, and named so: 0 a sharp edge, 1 fading from the middle
            (modules/terrain/sculpt.ts featherWeight; Kobina, 17 Oct 2026) */}
        <MiniSlider label="Feather" value={brush.falloff} min={0} max={1} step={0.01} onChange={(v) => setBrush({ falloff: v })} />
        {/* Accra Flight: how smooth the stroke is (its change blurred over the ground's 3.9 m lattice: no steps, no spikes) */}
        <MiniSlider label="Smoothness" value={t.sculptSmooth} min={0} max={1} step={0.05} onChange={(v) => t.set({ sculptSmooth: v })} />
        <SculptModifierReadout tool={tool as SculptTool} />
        <Hint>
          {/* Accra Flight: Flatten's level is where the stroke began (src/gen/place/strokes.ts); Shift and Alt its
              direction (sculptModifiers.ts flattenOnly) */}
          {tool === 'sculpt.flatten'
            ? 'Flatten levels the ground to the height where the stroke began: start on the level you want · hold Shift to flatten upward only (the low ground comes up to the level, nothing is lowered) · hold Alt to flatten downward only (the high ground comes down to it, nothing is raised) · Ctrl/⌘ ×½'
            // Accra Flight: Raise to Road (src/gen/place/deckCeiling.ts; Kobina, 29 Oct 2026)
            : tool === 'sculpt.toRoad'
              ? 'Raise to Road raises the ground under a bridge, a ramp or a flyover until it meets the road above (the deck\'s underside), and leaves the ground with no road over it as it is · Shift ×2 · Ctrl/⌘ ×½'
              : `Shift ×2 · Ctrl/⌘ ×½ · both ×1${inverse === null ? ' · Alt has no inverse for this brush' : ` · Alt → ${inverse}`}`}
          {' '}· radius in metres, strength in metres a stamp · feather: how much of the radius the brush fades over, 0 a
          sharp edge, 1 from the middle; smoothness softens the edge too, so 0 and 0 make the sharpest · the strokes of
          one brush join one entity in Scene entities
        </Hint>
      </>
    );
  } else if (tool === 'place.building') {
    content = (
      <>
        <span className="to-name">building</span>
        <KindButton tool="place.building" value={t.buildingCategory} notes={Object.fromEntries(Object.entries(CATEGORIES).map(([k, c]) => [k, `${c.w}×${c.d} m · ${c.floors} fl`]))} onChange={(v) => t.set({ buildingCategory: v })} />
        <Hint>click the ground to place one (or pick a kind in Assets, Buildings) · then move, turn and stretch it with the gizmo · it is built like the city's own buildings, into the block's mesh</Hint>
      </>
    );
  } else if (tool === 'paint.texture') {
    content = (
      <>
        <span className="to-name">paint ground</span>
        <div className="to-layers">
          {PAINT_CLASSES.map((l, i) => (
            <button key={l.name} className={`to-layer ${t.paintClass === i ? 'to-layer-on' : ''}`} style={{ borderColor: l.colour }} onClick={() => t.set({ paintClass: i })}>
              <span className="to-swatch" style={{ background: l.colour }} />
              {l.name}
            </button>
          ))}
        </div>
        {/* Accra Flight: the ground's look, painted over any ground and road (src/gen/groundPaint.ts LOOK_CLASSES) */}
        <div className="to-layers">
          {LOOK_CLASSES.map((l, i) => (
            <button key={l.name} title={l.hint} className={`to-layer ${t.paintClass === LOOK + i ? 'to-layer-on' : ''}`} style={{ borderColor: l.colour }} onClick={() => t.set({ paintClass: LOOK + i })}>
              <span className="to-swatch" style={{ background: l.colour }} />
              {l.name}
            </button>
          ))}
        </div>
        {/* Accra Flight: down to half a metre; below a 10 m cell it paints the one cell under the pointer */}
        <MiniSlider label="Radius" value={brush.radius} min={0.5} max={SCULPT_RADIUS_MAX} step={0.5} curve={SCULPT_RADIUS_CURVE} onChange={(v) => setBrush({ radius: v })} />
        <MiniSlider label="Strength" value={Math.min(1, brush.strength)} min={0.01} max={1} step={0.01} onChange={(v) => setBrush({ strength: v })} />
        <Hint>Shift to erase · on the 10 m ground cells: a cell takes the class (its textures and grass) and its colour over the photograph · Wet, Leaves, Dust and Bumps paint the ground's look over any ground and road, more with each stroke (Wet: damp, then mud, then water in the hollows), and Shift takes back the one picked · strokes of one class join one entity in Entities</Hint>
      </>
    );
  } else if (tool === 'place.bridge') {
    const b = selected.find((e) => e.kind === 'bridge');
    content = (
      <>
        <span className="to-name">bridge</span>
        {b ? editBridge(b) : <KindButton tool="place.bridge" value={t.clayBridge} onChange={(v) => t.set({ clayBridge: v as typeof t.clayBridge })} />}
        <Col title="Create"><MiniBtn onClick={() => addEntity(newBridge(addBridgeAt()))}>＋ Add Bridge</MiniBtn></Col>
        {!b && <Hint>click the terrain to place a bridge (or ＋ Add) · pillars drop to terrain · the drawn road it carries is in its Properties</Hint>}
      </>
    );
  } else if (tool === 'place.aquatic') {
    content = (
      <>
        <span className="to-name">fishing beach</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round the beach and the water off it · Enter or a double-click closes it · canoes drawn up and afloat, smokers and umbrellas: how many in Properties</Hint>
      </>
    );
  } else if (tool === 'place.waterfeature') {
    // Accra Flight: the water feature kinds (src/editor/modules/waterFeatures.tsx): placed with a click, a wall drawn
    const fk = FEATURE_KINDS.find((k) => k.id === t.featureKind) ?? FEATURE_KINDS[0];
    content = (
      <>
        <span className="to-name">water feature</span>
        {/* (water features, jets and floating fountains: each a kind of its own, one a click) */}
        {KIND_GROUPS.map((g) => (
          <Col key={g.id} title={g.label}>{FEATURE_KINDS.filter((k) => k.group === g.id).map((k) => <MiniBtn key={k.id} active={k.id === t.featureKind} onClick={() => { if (k.id !== t.featureKind) drawCancel(); t.set({ featureKind: k.id }); }}>{k.label}</MiniBtn>)}</Col>
        ))}
        {fk.drawn && (
          <>
            {fk.id === 'wall' && <MiniSelect label="Style" value={t.featureWall} options={WALL_STYLES.map((w) => ({ value: w.id, label: w.label }))} onChange={(v) => t.set({ featureWall: v as WallStyle })} />}
            <Col title={fk.id === 'wall' ? 'Foot' : 'Nodes'}><MiniBtn onClick={() => drawFinish(tool)}>✓ End it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
          </>
        )}
        <Hint>{fk.hint} · {fk.group === 'feature' ? 'its shape, water and lights' : fk.id === 'laminar' ? 'how many, height, lean, direction (a node its own), its show' : 'how many, how high, its lean and direction, its show'} in Properties</Hint>
      </>
    );
  } else if (tool === 'place.sealife') {
    content = (
      <>
        <span className="to-name">sea life</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round it over the water · Enter or a double-click closes it · its plants and shoals in Properties</Hint>
      </>
    );
  } else if (tool === 'sand.draw') {
    content = (
      <>
        <span className="to-name">sand patch</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round it on the beach · Enter or a double-click closes it · its kind of sand and its edge in Properties</Hint>
      </>
    );
  } else if (SEA_TOOLS[tool]) {
    const [name, draw, closed] = SEA_TOOLS[tool]!;
    content = (
      <>
        <span className="to-name">{name}</span>
        <Col title={closed ? 'Outline' : 'Line'}><MiniBtn onClick={() => drawFinish(tool)}>{closed ? '✓ Close it' : '✓ End it'}</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>{draw} · Enter or a double-click {closed ? 'closes' : 'ends'} it · its settings in Properties</Hint>
      </>
    );
  } else if (tool === 'wrack.draw' || tool === 'track.draw') {
    content = (
      <>
        <span className="to-name">{tool === 'track.draw' ? 'track' : 'wrack line'}</span>
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>{tool === 'track.draw' ? 'click along the way they went' : 'click along the beach'} · Enter or a double-click ends it · {tool === 'track.draw' ? 'whose feet, hooves or tyres' : 'its weed, shells and rubbish'} in Properties</Hint>
      </>
    );
  } else if (tool === 'place.trigger') {
    content = (
      <>
        <span className="to-name">trigger area</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round it · Enter or a double-click closes it · who it notices and how high it is in Properties</Hint>
      </>
    );
  } else if (tool === 'place.settlement') {
    content = (
      <>
        <span className="to-name">settlement</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round it · Enter or a double-click closes it · compound houses along footpath lanes to begin with: the pattern, plots, lanes and floors in Properties</Hint>
      </>
    );
  } else if (tool === 'place.vegetation') {
    content = (
      <>
        <span className="to-name">planted area</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click round it · Enter or a double-click closes it · the city's mix at 120 plants a hectare: its species, density and sizes in Properties</Hint>
      </>
    );
  } else if (tool === 'place.water' || tool === 'spline.river') {
    const lake = tool === 'place.water';
    content = (
      <>
        <span className="to-name">{lake ? 'lake' : 'river'}</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ {lake ? 'Close it' : 'End it'}</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>{lake ? 'click round its shore · Enter or a double-click closes it · its level fills it to the lowest point of its shore' : 'click along its course from its source · Enter or a double-click ends it · selected: drag a bank (orange) for its width, the sand handle past it for its shore · its water level, width, depth, shore, surface, falls and where it meets the sea in Properties'}</Hint>
      </>
    );
  } else if (tool === 'wall.draw') {
    content = (
      <>
        <span className="to-name">wall</span>
        <MiniSlider label="Height" value={t.wallHeight} min={0.5} max={6} step={0.05} onChange={(v) => t.set({ wallHeight: v })} />
        {/* Accra Flight: a type with a height of its own (the balustrade's 1 m) sets it when chosen; back from it, 2.2 m */}
        <MiniSelect label="Type" value={String(t.wallMat)} options={WALL_MATS.map((m, i) => ({ value: String(i), label: m }))}
          onChange={(v) => { const m = Number(v), was = WALL_MAT_HEIGHT[t.wallMat]; t.set({ wallMat: m, wallHeight: WALL_MAT_HEIGHT[m] ?? (was !== undefined ? 2.2 : t.wallHeight) }); }} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End wall</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground · a point snaps to a wall's corner within 1.5 m · Enter or a double-click ends the wall, Esc drops it · walls show on High and Ultra</Hint>
      </>
    );
  } else if (tool === 'bridge.draw') {
    // Accra Flight: a bridge as a path of nodes (src/editor/modules/bridgePaths.tsx; Kobina, 12 Nov 2026)
    content = (
      <>
        <span className="to-name">bridge</span>
        <KindButton tool="bridge.draw" value={t.bridgeDeck} onChange={(v) => t.set({ bridgeDeck: v as typeof t.bridgeDeck })} />
        <MiniSlider label="Width" value={t.bridgeW} min={3} max={30} step={0.1} onChange={(v) => t.set({ bridgeW: v })} />
        <MiniSlider label="Lanes" value={t.bridgeLanes} min={1} max={8} step={1} onChange={(v) => t.set({ bridgeLanes: v })} />
        <MiniSlider label="Clearance" value={t.bridgeClear} min={2} max={20} step={0.1} onChange={(v) => t.set({ bridgeClear: v })} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End bridge</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground from one end to the other · Enter or a double-click ends it, Esc drops it · an end on a road or another bridge takes its height, the middle clears the ground by the clearance and climbs at 6 % at most · a pier stands at each node</Hint>
      </>
    );
  } else if (tool === 'drain.draw') {
    // Accra Flight: drains (src/editor/modules/drains.tsx); a kind brings its own width and depth
    content = (
      <>
        <span className="to-name">drain</span>
        <MiniSelect label="Kind" value={t.drainKind} options={DRAIN_KINDS.map((k) => ({ value: k, label: DRAIN_LABELS[k] }))}
          onChange={(v) => { const k = v as DrainKind; t.set({ drainKind: k, drainW: DRAIN_DEFAULTS[k].w, drainD: DRAIN_DEFAULTS[k].d }); }} />
        <MiniSlider label="Width" value={t.drainW} min={0.3} max={t.drainKind === 'storm' ? 40 : 6} step={0.05} onChange={(v) => t.set({ drainW: v })} />
        <MiniSlider label="Depth" value={t.drainD} min={0.2} max={t.drainKind === 'storm' ? 8 : 3} step={0.05} onChange={(v) => t.set({ drainD: v })} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End drain</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground · Enter or a double-click ends the drain, Esc drops it, Backspace takes a point back · its walls, a storm drain's slopes, a V drain's stones, the water and rubbish in Properties · a road's own drains: its Properties</Hint>
      </>
    );
  } else if (tool === 'carpark.draw') {
    // Accra Flight: a car park drawn by its corners (src/editor/modules/carParks.ts), Clay's car park
    content = (
      <>
        <span className="to-name">car park</span>
        <MiniSelect label="Bays" value={String(t.parkAngle)} options={[{ value: '90', label: '90°' }, { value: '60', label: '60°' }, { value: '45', label: '45°' }]}
          onChange={(v) => t.set({ parkAngle: Number(v) as 90 | 60 | 45 })} />
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Corner</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click its corners on the ground · Enter or a double-click closes it, Esc drops it, Backspace takes a corner back · its bays and aisles are laid out inside, along its longest side (a convex outline: a corner that bends it in is left out) · bay size and Snap to nearest road in the Roads panel</Hint>
      </>
    );
  } else if (tool === 'hedge.draw') {
    // Accra Flight: hedges (src/editor/modules/hedges.tsx)
    content = (
      <>
        <span className="to-name">hedge</span>
        <MiniSelect label="Plant" value={String(t.hedgePlant)} options={HEDGE_PLANTS.map((p, i) => ({ value: String(i), label: p.label }))} onChange={(v) => t.set({ hedgePlant: Number(v) })} />
        <MiniSelect label="Shape" value={String(t.hedgeShape)} options={HEDGE_SHAPES.map((x, i) => ({ value: String(i), label: x }))} onChange={(v) => t.set({ hedgeShape: Number(v) })} />
        <MiniSlider label="Height" value={t.hedgeH} min={0.3} max={4} step={0.05} onChange={(v) => t.set({ hedgeH: v })} />
        <MiniSlider label="Width" value={t.hedgeW} min={0.3} max={3} step={0.05} onChange={(v) => t.set({ hedgeW: v })} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End hedge</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground · Enter or a double-click ends the hedge, Esc drops it, Backspace takes a point back · how neatly it is clipped and how much it flowers in Properties</Hint>
      </>
    );
  } else if (tool === 'place.tunnel') {
    const tn = selected.find((e) => e.kind === 'tunnel');
    content = (
      <>
        <span className="to-name">tunnel</span>
        <Col title="Create"><MiniBtn onClick={() => { const p = addBridgeAt(); addEntity(createTunnel([p[0], p[1] - 8, p[2]])); }}>＋ Add Tunnel</MiniBtn></Col>
        {tn ? editTunnel(tn) : <Hint>click the terrain to place a tunnel (or ＋ Add), position it through a hill, then carve · the cut is a layer under Sculpted ground</Hint>}
      </>
    );
  } else if (tool === 'place.fx') {
    content = (
      <>
        <span className="to-name">effect</span>
        <MiniSelect label="Kind" value={t.fxKind} options={FX_KIND_IDS.map((k) => ({ value: k, label: FX_KINDS[k].label }))} onChange={(v) => t.set({ fxKind: v })} />
        <Hint>click the ground to put one down · its kind (smoke, thick smoke, fire, dust, spray, steam), strength, size and height above the ground in Properties · a fishing beach's smokers smoke on their own</Hint>
      </>
    );
  } else if (tool === 'place.sound') {
    content = (
      <>
        <span className="to-name">sound</span>
        <MiniSelect label="Sound" value={t.soundId} options={SOUND_CATALOGUE.map((d) => ({ value: d.id, label: d.name }))} onChange={(v) => t.set({ soundId: v })} />
        <Hint>click the ground to put it down · heard in play, louder the nearer, from its side · its reach, level and hours in Properties, with a preview</Hint>
      </>
    );
  } else if (tool === 'place.powerline') {
    content = (
      <>
        <span className="to-name">power line</span>
        <KindButton tool="place.powerline" value={t.lineKind} onChange={(v) => t.set({ lineKind: v })} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground · Enter or a double-click ends it, Esc drops it, Backspace takes a point back · a pole or a tower on each point, and more between them where they are too far apart · then its nodes reshape it, the gizmo moves and turns it, Properties sets its spacing, height and pole</Hint>
      </>
    );
  } else if (tool === 'place.rail') {
    // Accra Flight: the railway (src/editor/modules/rail.tsx)
    content = (
      <>
        <span className="to-name">railway</span>
        <KindButton tool="place.rail" value={t.railKind} onChange={(v) => t.set({ railKind: v })} />
        <Hint>click by a railway line, on the side it is to stand: it goes to the nearest place on the line · the gizmo moves it along the line, Properties has the rest</Hint>
      </>
    );
  } else if (tool === 'rail.draw') {
    content = (
      <>
        <span className="to-name">railway line</span>
        <MiniSelect label="Track" value={t.railTrack} options={[{ value: 'new', label: 'New, standard gauge' }, { value: 'old', label: 'Old, narrow' }, { value: 'buried', label: 'Old, sunk in earth' }]} onChange={(v) => t.set({ railTrack: v })} />
        <Col title="Line"><MiniBtn onClick={() => drawFinish(tool)}>✓ End it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click along the ground, a node at each bend · Enter or a double-click ends it, Esc drops it, Backspace takes a point back · each bend's radius, its buffers and its top speed in Properties</Hint>
      </>
    );
  } else if (tool === 'place.substation') {
    content = (
      <>
        <span className="to-name">substation</span>
        <KindButton tool="place.substation" value={t.yardKind} onChange={(v) => t.set({ yardKind: v })} />
        <Hint>click the ground: its middle goes there, with its walls, gate and gravel · the gizmo moves and turns it whole · a click on a part of the picked one picks that part: drag it, or Properties</Hint>
      </>
    );
  } else if (tool === 'place.asset') {
    content = (
      <>
        <span className="to-name">asset</span>
        <MiniSelect label="Asset" value={t.assetId} options={assetStore.list().map((a) => ({ value: a.id, label: `${a.category} · ${a.name}` }))} onChange={(v) => t.set({ assetId: v })} />
        <Hint>click the ground to place it (or arm a card in the Assets panel, or drag one into the view) · a group card places a whole arrangement · then move, turn and stretch it with the gizmo</Hint>
      </>
    );
  } else if (tool === 'road.edit') {
    const road = selected.find((e) => e.kind === 'road');
    content = (
      <>
        <span className="to-name">road</span>
        <RoadCreate />
        {road ? editRoad(road) : <Hint>click a road to edit it · Paint Road is in the toolbox, under Roads</Hint>}
      </>
    );
  } else if (tool === 'spline.road') {
    content = (
      <>
        <span className="to-name">paint road</span>
        <MiniSlider label="Spacing" value={roadPaint.spacing} min={2} max={30} onChange={(v) => setRoadPaint({ spacing: v })} />
        <MiniSlider label="Smoothing" value={roadPaint.smoothing} min={0} max={1} step={0.05} onChange={(v) => setRoadPaint({ smoothing: v })} />
        <MiniToggle label="Spline" value={roadPaint.spline} onChange={(v) => setRoadPaint({ spline: v })} />
        <Hint>
          {roadPaint.spline ? 'spline follows your exact mouse path' : 'simplified into clean control points'} · hold Ctrl/⌘ for a straight road
        </Hint>
      </>
    );
  } else if (tool === 'blocks') {
    content = (
      <>
        <span className="to-name">blocks</span>
        <span className="to-readout">{blocks.length} picked{isolated.length ? ` · ${isolated.length} isolated` : ''}</span>
        <Col>
          <div className="to-btn-row">
            <MiniBtn onClick={() => isolate(blocks)} active={isolated.length > 0 && isolated.join() === blocks.join()}>⌖ Isolate</MiniBtn>
            <MiniBtn onClick={showWholeCity}>Show all</MiniBtn>
            <MiniBtn onClick={() => setBlocks([])}>Clear</MiniBtn>
          </div>
        </Col>
        <Hint>click a block of the 500 m grid · Ctrl/⌘-click adds or removes one · Shift-click picks the range from the last block clicked · Ctrl/⌘-drag adds a rectangle · I isolates the picked blocks: their buildings and plants become editable one by one · G opens the city's map</Hint>
      </>
    );
  } else if (tool === 'place.structure') {
    content = (
      <>
        <span className="to-name">footbridge</span>
        <KindButton tool="place.structure" value={t.bridgeStyle} onChange={(v) => t.set({ bridgeStyle: v as typeof t.bridgeStyle })} />
        <Hint>click a road to put a footbridge across it, then move, turn and stretch it with the gizmo</Hint>
      </>
    );
  } else if (tool === 'area.draw') {
    content = (
      <>
        <span className="to-name">name an area</span>
        <Col title="Outline"><MiniBtn onClick={() => drawFinish(tool)}>✓ Close it</MiniBtn><MiniBtn onClick={() => drawUndo(tool)}>↶ Point</MiniBtn><MiniBtn onClick={drawCancel}>✕ Drop</MiniBtn></Col>
        <Hint>click the corners on the ground · Enter or double-click closes it, Esc drops it, Backspace takes a corner back · then name it on the right: a building, a stretch of road or a place, which becomes a label, a Fly-to entry and the "where" line</Hint>
      </>
    );
  } else if (tool === 'road.surface') {
    content = (
      <>
        <span className="to-name">road surface</span>
        <MiniSelect
          label="Brush"
          value={t.surfaceBrush ?? ''}
          options={[{ value: '', label: 'none (select)' }, ...SURFACES.map((s) => ({ value: s.k, label: s.label })), { value: 'auto', label: 'auto (OSM and the classifier)' }]}
          onChange={(v) => t.set({ surfaceBrush: (v || null) as typeof t.surfaceBrush })}
        />
        <Hint>click a street to see its surface and where it came from; with a brush every click paints the street. It shows at once and the next roads + pack run bakes it</Hint>
      </>
    );
  } else {
    content = needsSelection(tool);
  }

  // Accra Flight: while the ground is selected, every tool's options end with Deselect (src/editor/selection.tsx)
  // (26 Dec 2026: the bar begins with the tool in hand and ends with what to do next: src/editor/frame/OptionsBar.tsx; a
  // `.to-name` is shown only where it names what is picked)
  const picked = !navMode && selected.length > 0 && (tool === 'select' || tool === 'move' || tool === 'rotate' || tool === 'scale');
  return <div className={`tool-options fr-opts ${picked ? 'to-picked' : ''}`}><ToolChip /><BarRow>{content}</BarRow><SelectionTail />{!picked && <NextLine />}</div>;
}
