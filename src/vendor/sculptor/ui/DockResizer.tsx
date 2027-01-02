/**
 * The drag handle on a dock's inner edge — the edge facing the viewport.
 *
 * It is quiet until you reach for it: a few pixels of gutter that only grows a
 * grip on hover, focus or drag.
 *
 * ## Why the drag does not go through React
 *
 * A pointer can deliver well over a hundred moves a second, and the thing being
 * resized is a WebGL canvas that re-measures, re-aspects and re-renders on every
 * size change. Routing that through `setState` would re-render the whole editor
 * per move; this app has already been killed once by React render churn (see
 * `devPerformanceBuffer.ts`). So the drag writes the width straight to the CSS
 * custom property on `.workspace` — one `setProperty`, coalesced to one per
 * animation frame — and touches the store exactly once, on pointer-up. React
 * re-renders when the drag ends, and writes the same number it already sees.
 *
 * ## Why pointer capture
 *
 * `setPointerCapture` routes every subsequent move, up and cancel for that
 * pointer to this element, so the handlers can be plain JSX props. There is no
 * `window` listener to leak, the drag survives the pointer crossing the canvas
 * or leaving the window, and a lost capture ends the drag rather than wedging it.
 */
import { useCallback, useEffect, useRef } from 'react';
import { feelSize } from '../../../platform/haptics';
import {
  clampDockWidth,
  DEFAULT_DOCK_WIDTHS,
  dockWidthFromDrag,
  dockWidthVariable,
  DOCK_SIDES,
  DOCK_WIDTH_RANGE,
  MIN_VIEWPORT_WIDTH,
  type DockSide,
} from '@sculptor/state/dockLayout';
/**
 * What the handle announces. It used to come from `DockToggle`'s per-side table
 * ("Layers", "Tools & Inspector"), which stopped being true the moment either
 * column could hold any panel — the handle resizes a *column*, not a fixed set
 * of tools, and the panel in it has its own name in its group header.
 */
const dockLabel = (side: DockSide): string => (side === DOCK_SIDES.LEFT ? 'the left dock' : 'the right dock');

/** How far one arrow key nudges the edge, and how far it goes with shift held. */
const KEY_STEP = 16;
const KEY_STEP_COARSE = 64;

const DOCK_SELECTOR: Readonly<Record<DockSide, string>> = {
  [DOCK_SIDES.LEFT]: '.left-dock',
  [DOCK_SIDES.RIGHT]: '.right-dock',
};

interface DragOrigin {
  /** The element carrying `--dock-w-*`; written to directly during the drag. */
  readonly workspace: HTMLElement;
  /** The dock's width when the drag started, measured, not remembered. */
  readonly startWidth: number;
  /** The most this dock may take: its own width plus the viewport's slack. */
  readonly room: number;
}

interface DragState extends DragOrigin {
  readonly pointerId: number;
  readonly startClientX: number;
  /** (Accra Flight: felt at its narrowest, its widest and the width it came with.) */
  readonly held: (width: number) => number;
  /** Latest clamped width, waiting for its animation frame. */
  width: number;
  /** Pending `requestAnimationFrame` id, or 0. */
  frame: number;
}

/**
 * Measure the world the drag happens in.
 *
 * Measured rather than read off the store because the store holds what was
 * *asked* for: a narrow window shrinks the flex row below that, and a drag that
 * started from the requested width would jump on the first move.
 */
function measureOrigin(handle: Element, side: DockSide, fallbackWidth: number): DragOrigin | null {
  const workspace = handle.closest('.workspace');
  if (!(workspace instanceof HTMLElement)) return null;
  const dock = workspace.querySelector(DOCK_SELECTOR[side]);
  const host = workspace.querySelector('.viewport-host');
  const startWidth = dock instanceof HTMLElement ? dock.getBoundingClientRect().width : fallbackWidth;
  const hostWidth = host instanceof HTMLElement ? host.getBoundingClientRect().width : 0;
  return { workspace, startWidth, room: startWidth + hostWidth - MIN_VIEWPORT_WIDTH };
}

export interface DockResizerProps {
  side: DockSide;
  /** The committed width, for the accessible value and as a measurement fallback. */
  width: number;
  /** Called once per gesture, never per pointer move. */
  onCommit: (side: DockSide, width: number, room: number) => void;
  /** Double-click: back to the shipped width. */
  onReset: (side: DockSide) => void;
}

export function DockResizer({ side, width, onCommit, onReset }: Readonly<DockResizerProps>) {
  const drag = useRef<DragState | null>(null);
  const range = DOCK_WIDTH_RANGE[side];
  const label = dockLabel(side);

  /** Push the pending width to the DOM. The only write the drag makes. */
  const flush = useCallback(() => {
    const state = drag.current;
    if (state === null) return;
    state.frame = 0;
    state.workspace.style.setProperty(dockWidthVariable(side), `${state.width}px`);
  }, [side]);

  const endDrag = useCallback(
    (commit: boolean) => {
      const state = drag.current;
      if (state === null) return;
      drag.current = null;
      if (state.frame !== 0) cancelAnimationFrame(state.frame);
      // Always write the final value, even when it equals what the store already
      // holds: in that case React has no prop change to re-render for, and the
      // DOM would otherwise keep whatever the last frame of the drag left behind.
      state.workspace.style.setProperty(dockWidthVariable(side), `${state.width}px`);
      delete state.workspace.dataset.dockResizing;
      if (commit) onCommit(side, state.width, state.room);
    },
    [onCommit, side],
  );

  // A drag interrupted by an unmount (a collapse hotkey mid-gesture) must not
  // leave a frame queued against a dead component or the workspace flagged.
  useEffect(() => () => endDrag(false), [endDrag]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0 || drag.current !== null) return;
      const origin = measureOrigin(event.currentTarget, side, width);
      if (origin === null) return;
      event.preventDefault();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // No capture (a synthetic pointer, or a browser that refuses it): the
        // drag still works for as long as the pointer stays over the handle,
        // which beats the alternative of it not starting at all.
      }
      origin.workspace.dataset.dockResizing = 'true';
      const at = clampDockWidth(side, origin.startWidth, origin.room);
      drag.current = {
        ...origin,
        held: feelSize(at, clampDockWidth(side, -1e6, origin.room), clampDockWidth(side, 1e6, origin.room), DEFAULT_DOCK_WIDTHS[side]),
        pointerId: event.pointerId,
        startClientX: event.clientX,
        width: at,
        frame: 0,
      };
    },
    [side, width],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = drag.current;
      if (state === null || state.pointerId !== event.pointerId) return;
      const next = clampDockWidth(
        side,
        dockWidthFromDrag(side, state.startWidth, state.startClientX, event.clientX),
        state.room,
      );
      if (next === state.width) return;
      state.width = state.held(next);
      // Coalesced: a 240 Hz pointer still resizes the canvas at most once a frame.
      if (state.frame === 0) state.frame = requestAnimationFrame(flush);
    },
    [flush, side],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (drag.current?.pointerId !== event.pointerId) return;
      endDrag(true);
    },
    [endDrag],
  );

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const grow = event.key === (side === DOCK_SIDES.LEFT ? 'ArrowRight' : 'ArrowLeft');
      const shrink = event.key === (side === DOCK_SIDES.LEFT ? 'ArrowLeft' : 'ArrowRight');
      if (!grow && !shrink) return;
      event.preventDefault();
      const origin = measureOrigin(event.currentTarget, side, width);
      if (origin === null) return;
      const step = event.shiftKey ? KEY_STEP_COARSE : KEY_STEP;
      onCommit(side, origin.startWidth + (grow ? step : -step), origin.room);
    },
    [onCommit, side, width],
  );

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label}`}
      aria-valuenow={width}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      tabIndex={0}
      className={`dock-resizer dock-resizer-${side}`}
      title={`Drag to resize ${label} · double-click to reset`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onKeyDown={onKeyDown}
      onDoubleClick={() => onReset(side)}
    >
      <span className="dock-resizer-grip" aria-hidden="true" />
    </div>
  );
}
