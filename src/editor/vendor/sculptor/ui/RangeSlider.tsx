/**
 * Custom slider input. A fill-bar (level-meter) style rather than a thumb knob:
 *   - `continuous` variant: smooth fill. `segmented` variant: notched cells.
 *   - horizontal (default) or vertical orientation.
 *   - optional min/max labels flanking the track.
 *   - long-pressing the track (without dragging) opens a larger modal with a big
 *     slider, +/- fine-step buttons and a number input (clamped to min/max).
 * Used everywhere via the thin <Slider> (panels) and <MiniSlider> (options bar).
 */
import { useEffect, useRef, useState } from 'react';
import { createEditBoundary } from './editBoundary';

export interface RangeSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  orientation?: 'horizontal' | 'vertical';
  variant?: 'continuous' | 'segmented';
  segments?: number;
  showMinMax?: boolean;
  showValue?: boolean;
  label?: string;
  size?: 'sm' | 'md';
  format?: (v: number) => string;
  /**
   * Called once at the start of each logical edit, before the first `onChange`.
   *
   * This is the undo hook. A drag fires `onChange` on every pointer move, so a
   * panel that calls `pushHistory` from `onChange` writes one history entry per
   * FRAME — and a snapshot here copies the whole heightfield, against a thirty
   * entry limit, so a single slider drag would evict the entire undo stack and
   * replace it with sixty steps of one gesture. Panels that called it from
   * nowhere instead, which was the landmass section, had no undo at all.
   *
   * Firing lazily — on the first change of a gesture rather than on the press —
   * is the same rule the coastline handles already follow: pressing is not an
   * edit, so a click that moves nothing costs no undo step.
   */
  onEditStart?: () => void;
  /**
   * Called when the gesture that `onEditStart` opened finishes.
   *
   * The other half of the boundary, and it is about COST rather than undo. A
   * panel whose `onChange` does expensive work — the landmass sliders re-run
   * the landmask over the whole terrain grid — can do the cheap part per move
   * and the expensive part once, here. That asymmetry is exactly what the
   * coastline drag in `LandmassOutlines.tsx` already documents as "the one
   * re-mask for the whole gesture".
   */
  onEditEnd?: () => void;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function snap(v: number, min: number, max: number, step: number) {
  const c = clamp(v, min, max);
  if (!step) return c;
  return clamp(Math.round((c - min) / step) * step + min, min, max);
}

const defaultFormat = (step: number) => (v: number) => (step < 1 ? v.toFixed(2) : String(Math.round(v)));

/** The interactive track (fill + drag + optional long-press). */
function Track({
  value,
  min,
  max,
  step,
  onChange,
  orientation,
  variant,
  segments,
  big,
  onLongPress,
  onEditEnd,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  orientation: 'horizontal' | 'vertical';
  variant: 'continuous' | 'segmented';
  segments: number;
  big?: boolean;
  onLongPress?: () => void;
  /** Closes the edit the first `onChange` of this drag opened. */
  onEditEnd?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const moved = useRef(false);
  const lpFired = useRef(false);
  const timer = useRef<number | null>(null);
  const start = useRef({ x: 0, y: 0 });
  const ratio = clamp((value - min) / (max - min || 1), 0, 1);

  const clearTimer = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const valueAt = (clientX: number, clientY: number) => {
    const r = ref.current!.getBoundingClientRect();
    const t =
      orientation === 'vertical'
        ? 1 - (clientY - r.top) / r.height
        : (clientX - r.left) / r.width;
    return snap(min + clamp(t, 0, 1) * (max - min), min, max, step);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    try { ref.current?.setPointerCapture(e.pointerId); } catch { /* synthetic / unsupported */ }
    dragging.current = true;
    moved.current = false;
    lpFired.current = false;
    start.current = { x: e.clientX, y: e.clientY };
    if (onLongPress) {
      timer.current = window.setTimeout(() => {
        if (!moved.current) {
          lpFired.current = true;
          onLongPress();
        }
      }, 400);
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    if (!moved.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) < 4) return;
    moved.current = true;
    clearTimer();
    onChange(valueAt(e.clientX, e.clientY));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    clearTimer();
    if (dragging.current && !moved.current && !lpFired.current) onChange(valueAt(e.clientX, e.clientY));
    dragging.current = false;
    // The gesture is over, so the NEXT change starts a new undo step.
    onEditEnd?.();
    try { ref.current?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
  };

  return (
    <div
      ref={ref}
      className={`rs-track rs-${orientation} rs-${variant} ${big ? 'rs-big' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      role="slider"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
    >
      {variant === 'segmented' ? (
        <div className="rs-segments">
          {Array.from({ length: segments }, (_, k) => {
            const on = orientation === 'vertical'
              ? k >= segments - Math.round(ratio * segments)
              : k < Math.round(ratio * segments);
            return <span key={k} className={`rs-seg ${on ? 'on' : ''}`} />;
          })}
        </div>
      ) : (
        <div
          className="rs-fill"
          style={orientation === 'vertical' ? { height: `${ratio * 100}%` } : { width: `${ratio * 100}%` }}
        />
      )}
    </div>
  );
}

export default function RangeSlider({
  value,
  min,
  max,
  step = 1,
  onChange,
  orientation = 'horizontal',
  variant = 'continuous',
  segments = 10,
  showMinMax = false,
  showValue = true,
  label,
  size = 'md',
  format,
  onEditStart,
  onEditEnd,
}: RangeSliderProps) {
  const fmt = format ?? defaultFormat(step);
  const [modal, setModal] = useState(false);
  const [text, setText] = useState(String(value));
  useEffect(() => setText(fmt(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps

  /*
   * One edit, however many `onChange`s it takes.
   *
   * Open on the first change, close when the gesture that produced it ends.
   * Typing "180" into the number field is three changes and one edit; dragging
   * the track is sixty changes and one edit; each +/- click is its own.
   */
  const boundary = useRef(createEditBoundary()).current;
  const beginEdit = () => boundary.begin(onEditStart);
  const endEdit = () => {
    // Only tell the panel a gesture ended if one had actually begun — a press
    // that changed nothing must not trigger the expensive tail.
    const wasOpen = boundary.isOpen;
    boundary.end();
    if (wasOpen) onEditEnd?.();
  };
  /**
   * `onChange`, with the edit boundary attached.
   *
   * A change to the value the slider already holds is not a change, and is
   * dropped before the boundary opens. Without this, tapping a slider on the
   * spot its fill already reaches costs an undo step — and on a thirty-deep
   * stack every stray step evicts a real one off the far end. It also silences
   * the tail of a drag that has run into `min` or `max`, where every further
   * pointer move snaps to the same clamped number.
   */
  const change = (v: number) => {
    if (v === value) return;
    beginEdit();
    onChange(v);
  };
  /** A discrete change that is complete the moment it happens. */
  const changeOnce = (v: number) => {
    change(v);
    endEdit();
  };

  const commit = () => {
    const n = parseFloat(text);
    change(snap(isNaN(n) ? value : n, min, max, step));
    endEdit();
  };

  return (
    <div className={`rs rs-o-${orientation} rs-s-${size}`}>
      {label && <span className="rs-label">{label}{showValue && <b>{fmt(value)}</b>}</span>}
      <div className="rs-row">
        {showMinMax && <span className="rs-bound">{fmt(min)}</span>}
        <Track
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={change}
          orientation={orientation}
          variant={variant}
          segments={segments}
          onLongPress={() => setModal(true)}
          onEditEnd={endEdit}
        />
        {showMinMax && <span className="rs-bound">{fmt(max)}</span>}
        {showValue && !label && <b className="rs-val">{fmt(value)}</b>}
      </div>

      {modal && (
        <div className="rs-modal-backdrop" onPointerDown={() => { commit(); setModal(false); }}>
          <div className="rs-modal" onPointerDown={(e) => e.stopPropagation()}>
            <div className="rs-modal-title">{label ?? 'Adjust value'}</div>
            <div className="rs-modal-row">
              <span className="rs-bound">{fmt(min)}</span>
              <Track
                value={value}
                min={min}
                max={max}
                step={step}
                onChange={change}
                orientation="horizontal"
                variant={variant}
                segments={segments}
                big
                onEditEnd={endEdit}
              />
              <span className="rs-bound">{fmt(max)}</span>
            </div>
            <div className="rs-modal-controls">
              <button className="rs-step" onPointerDown={(e) => e.preventDefault()} onClick={() => changeOnce(snap(value - step, min, max, step))}>−</button>
              <input
                className="rs-number"
                type="number"
                min={min}
                max={max}
                step={step}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  const n = parseFloat(e.target.value);
                  if (!isNaN(n) && n >= min && n <= max) change(snap(n, min, max, step));
                }}
                onBlur={commit}
                onKeyDown={(e) => { if (e.key === 'Enter') { commit(); setModal(false); } }}
                autoFocus
              />
              <button className="rs-step" onPointerDown={(e) => e.preventDefault()} onClick={() => changeOnce(snap(value + step, min, max, step))}>+</button>
              <button className="rs-done" onClick={() => { commit(); setModal(false); }}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
