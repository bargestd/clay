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
// and the road surface. Clay's sculpt, paint, road, river, rock and power-line bars are gone with those tools.
import { useEditor, useSelectedEntities } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import RangeSlider from './RangeSlider';
import { Hint } from './Hint';
import { CURVE_TRACK_STEPS, curvedToValue, snapToStep, valueToCurve } from './sliderCurve';
import { useTools } from '../../../tools';
import { gizmoFor } from '../../../accra';
import { finishArea, undoAreaPoint } from '../../../modules/roads';
import { toolBarFor } from '../../../extensions';
import { SURFACES } from '../../../../roads/ways';

function MiniSlider({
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
  return (
    <label className="to-field">
      <span>{label}</span>
      {curve === 1 ? (
        <RangeSlider value={usable} min={min} max={max} step={step} onChange={onChange} size="sm" showValue={false} />
      ) : (
        <RangeSlider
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
      )}
      <b>{step < 1 ? usable.toFixed(2) : usable}</b>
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

function ToVec3({
  value,
  step = 0.5,
  onChange,
}: {
  value: [number, number, number];
  step?: number;
  onChange: (v: [number, number, number]) => void;
}) {
  return (
    <div className="to-vec3">
      {(['X', 'Y', 'Z'] as const).map((ax, i) => (
        <label key={ax} className="to-vec3-field">
          <span>{ax}</span>
          <input
            type="number"
            step={step}
            value={Number(value[i].toFixed(3))}
            onChange={(e) => {
              const next = [...value] as [number, number, number];
              next[i] = parseFloat(e.target.value) || 0;
              onChange(next);
            }}
          />
        </label>
      ))}
    </div>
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
  const pushHistory = useEditor((s) => s.pushHistory);
  const blocks = useEditor((s) => s.blocks);
  const isolated = useEditor((s) => s.isolated);
  const isolate = useEditor((s) => s.isolate);
  const setBlocks = useEditor((s) => s.setBlocks);
  const selected = useSelectedEntities();
  const t = useTools();

  /* ---- transform columns (shared) ---- */
  const posCol = (e: EntityBase) => <Col title="Position"><ToVec3 value={e.position} onChange={(v) => { pushHistory('Move'); updateEntity(e.id, { position: v }); }} /></Col>;
  const rotCol = (e: EntityBase) => <Col title="Rotation"><ToVec3 value={e.rotation} step={0.05} onChange={(v) => { pushHistory('Turn'); updateEntity(e.id, { rotation: v }); }} /></Col>;
  const sclCol = (e: EntityBase) => <Col title="Scale"><ToVec3 value={e.scale} step={0.1} onChange={(v) => { pushHistory('Stretch'); updateEntity(e.id, { scale: v }); }} /></Col>;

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
      ? 'drag to look round · W A S D fly · E / Q up and down · Shift boost' : cameraMode === 'pan' ? 'drag to pan · scroll to zoom' : 'drag to orbit · scroll to zoom');
  } else if (Bar) {
    // (an extension's tool: its own bar, src/editor/extensions.ts)
    content = <Bar />;
  } else if (tool === 'zoom') {
    content = armedWith('zoom', 'drag up or right to zoom in, down or left to zoom out, towards where you pressed · scroll zooms too');
  } else if (tool === 'select' || tool === 'move' || tool === 'rotate' || tool === 'scale') {
    const e = selected[0];
    if (!e) {
      content = tool === 'select'
        ? armedWith('select', 'click a structure, an area, a hand-built model, or (in an isolated block) a building or a plant; the sky, the ground, the water and street life are in Layers')
        : needsSelection(tool === 'scale' ? 'stretch' : tool === 'rotate' ? 'turn' : tool);
    } else {
      const g = gizmoFor(e);
      content = (
        <>
          <span className="to-name">{e.name}</span>
          {g?.translate && (tool === 'select' || tool === 'move') && posCol(e)}
          {g?.rotate && (tool === 'select' || tool === 'rotate') && rotCol(e)}
          {g?.scale && (tool === 'select' || tool === 'scale') && sclCol(e)}
          {!g && <Hint>its properties are on the right; it does not move</Hint>}
        </>
      );
    }
  } else if (tool === 'blocks') {
    content = (
      <>
        <span className="to-name">blocks</span>
        <span className="to-readout">{blocks.length} picked{isolated.length ? ` · ${isolated.length} isolated` : ''}</span>
        <Col>
          <div className="to-btn-row">
            <MiniBtn onClick={() => isolate(blocks)} active={isolated.length > 0 && isolated.join() === blocks.join()}>⌖ Isolate</MiniBtn>
            <MiniBtn onClick={() => isolate([])}>Show all</MiniBtn>
            <MiniBtn onClick={() => setBlocks([])}>Clear</MiniBtn>
          </div>
        </Col>
        <Hint>click a block of the 500 m grid · Shift-click adds or removes one · Shift-drag picks a rectangle · I isolates the picked blocks: their buildings and plants become editable one by one</Hint>
      </>
    );
  } else if (tool === 'place.structure') {
    content = (
      <>
        <span className="to-name">footbridge</span>
        <MiniSelect label="Design" value={t.bridgeStyle} options={[{ value: 'arch', label: 'Arch' }, { value: 'girder', label: 'Girder' }]} onChange={(v) => t.set({ bridgeStyle: v as 'arch' | 'girder' })} />
        <Hint>click a road to put a footbridge across it, then move, turn and stretch it with the gizmo</Hint>
      </>
    );
  } else if (tool === 'area.draw') {
    content = (
      <>
        <span className="to-name">name an area</span>
        <span className="to-readout">{t.areaDraft.length} corner{t.areaDraft.length === 1 ? '' : 's'}</span>
        <Col>
          <div className="to-btn-row">
            <MiniBtn onClick={undoAreaPoint}>Undo corner</MiniBtn>
            <MiniBtn onClick={finishArea}>Done</MiniBtn>
          </div>
        </Col>
        <Hint>click the corners on the ground · Enter or double-click closes it · then name it on the right: a building, a stretch of road or a place, which becomes a label, a Fly-to entry and the "where" line</Hint>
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

  return <div className="tool-options">{content}</div>;
}
