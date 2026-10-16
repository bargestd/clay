/**
 * The bottom strip's two drag handles: its height, and the split between the two
 * bottom zones when both are showing.
 *
 * Both follow `DockResizer`'s architecture exactly, and for the same reasons —
 * pointer capture so there is no `window` listener to leak and the drag survives
 * the pointer crossing the canvas; one `setProperty` per animation frame onto a
 * CSS custom property; the store touched once, on pointer-up. The thing being
 * resized is still a WebGL canvas that re-measures and re-renders on every size
 * change, and routing that through `setState` would re-render the editor per
 * pointer move.
 *
 * The arithmetic lives in `state/dockZones.ts` (`stripHeightFromDrag`,
 * `bottomSplitFromDrag`) rather than inline here, which is the one thing the old
 * `InspectorResizer` got wrong: it computed its height from a `getBoundingClientRect`
 * mid-handler, so the only interesting line in the file was neither pure nor
 * testable.
 */
import { useCallback, useEffect, useRef } from 'react';
import {
  BOTTOM_HEIGHT_RANGE,
  bottomSplitFromDrag,
  bottomSplitVariable,
  clampBottomHeight,
  clampBottomSplit,
  MIN_VIEWPORT_HEIGHT,
  stripHeightFromDrag,
  stripHeightVariable,
} from '@sculptor/state/dockZones';

const KEY_STEP = 16;
const KEY_STEP_COARSE = 64;

interface DragState {
  readonly workspace: HTMLElement;
  readonly pointerId: number;
  readonly start: number;
  readonly startClient: number;
  readonly room: number;
  value: number;
  frame: number;
}

/** The workspace element a handle lives in, and the strip it is resizing. */
function parts(handle: Element): { workspace: HTMLElement; strip: HTMLElement; upper: HTMLElement } | null {
  const workspace = handle.closest('.workspace');
  const strip = workspace?.querySelector('.dock-strip');
  // (Accra Flight: the viewport, which is what gives the strip its height; the workspace is one grid, styles.css, with
  // no element for the row above the strip)
  const upper = workspace?.querySelector('.viewport-host');
  if (!(workspace instanceof HTMLElement) || !(strip instanceof HTMLElement) || !(upper instanceof HTMLElement)) {
    return null;
  }
  return { workspace, strip, upper };
}

export interface StripHeightResizerProps {
  readonly height: number;
  readonly onCommit: (height: number, room: number) => void;
}

/** The handle along the strip's top edge. Drag up to grow it. */
export function StripHeightResizer({ height, onCommit }: Readonly<StripHeightResizerProps>) {
  const drag = useRef<DragState | null>(null);

  const flush = useCallback(() => {
    const state = drag.current;
    if (state === null) return;
    state.frame = 0;
    state.workspace.style.setProperty(stripHeightVariable(), `${state.value}px`);
  }, []);

  const endDrag = useCallback(
    (commit: boolean) => {
      const state = drag.current;
      if (state === null) return;
      drag.current = null;
      if (state.frame !== 0) cancelAnimationFrame(state.frame);
      state.workspace.style.setProperty(stripHeightVariable(), `${state.value}px`);
      delete state.workspace.dataset.dockResizing;
      if (commit) onCommit(state.value, state.room);
    },
    [onCommit],
  );

  useEffect(() => () => endDrag(false), [endDrag]);

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize bottom panels"
      aria-valuenow={height}
      aria-valuemin={BOTTOM_HEIGHT_RANGE.min}
      aria-valuemax={BOTTOM_HEIGHT_RANGE.max}
      tabIndex={0}
      className="dock-resizer dock-resizer-strip"
      title="Drag to resize the bottom panels"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current !== null) return;
        const found = parts(event.currentTarget);
        if (found === null) return;
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // No capture available; the drag still works while the pointer stays
          // on the handle, which beats refusing to start.
        }
        // Room is the strip's own height plus whatever the upper row can give
        // up — the vertical twin of DockResizer's viewport slack.
        const start = found.strip.getBoundingClientRect().height;
        const room = start + found.upper.getBoundingClientRect().height - MIN_VIEWPORT_HEIGHT;
        found.workspace.dataset.dockResizing = 'true';
        drag.current = {
          workspace: found.workspace,
          pointerId: event.pointerId,
          start,
          startClient: event.clientY,
          room,
          value: clampBottomHeight(start, room),
          frame: 0,
        };
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (state === null || state.pointerId !== event.pointerId) return;
        const next = clampBottomHeight(
          stripHeightFromDrag(state.start, state.startClient, event.clientY),
          state.room,
        );
        if (next === state.value) return;
        state.value = next;
        if (state.frame === 0) state.frame = requestAnimationFrame(flush);
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onKeyDown={(event) => {
        const grow = event.key === 'ArrowUp';
        const shrink = event.key === 'ArrowDown';
        if (!grow && !shrink) return;
        event.preventDefault();
        const found = parts(event.currentTarget);
        if (found === null) return;
        const start = found.strip.getBoundingClientRect().height;
        const room = start + found.upper.getBoundingClientRect().height - MIN_VIEWPORT_HEIGHT;
        const step = event.shiftKey ? KEY_STEP_COARSE : KEY_STEP;
        onCommit(start + (grow ? step : -step), room);
      }}
    >
      <span className="dock-resizer-grip" aria-hidden="true" />
    </div>
  );
}

export interface StripSplitResizerProps {
  readonly split: number;
  readonly onCommit: (split: number, width: number) => void;
}

/** The handle between the two bottom zones. Only rendered when both are showing. */
export function StripSplitResizer({ split, onCommit }: Readonly<StripSplitResizerProps>) {
  const drag = useRef<DragState | null>(null);

  const flush = useCallback(() => {
    const state = drag.current;
    if (state === null) return;
    state.frame = 0;
    state.workspace.style.setProperty(bottomSplitVariable(), `${state.value}`);
  }, []);

  const endDrag = useCallback(
    (commit: boolean) => {
      const state = drag.current;
      if (state === null) return;
      drag.current = null;
      if (state.frame !== 0) cancelAnimationFrame(state.frame);
      state.workspace.style.setProperty(bottomSplitVariable(), `${state.value}`);
      delete state.workspace.dataset.dockResizing;
      if (commit) onCommit(state.value, state.room);
    },
    [onCommit],
  );

  useEffect(() => () => endDrag(false), [endDrag]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the split between the bottom panels"
      // A fraction has no natural units, so it is announced as a percentage —
      // which is also the only reading of it that means anything spoken aloud.
      aria-valuenow={Math.round(split * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      tabIndex={0}
      className="dock-resizer dock-resizer-split"
      title="Drag to rebalance the bottom panels"
      onPointerDown={(event) => {
        if (event.button !== 0 || drag.current !== null) return;
        const found = parts(event.currentTarget);
        if (found === null) return;
        event.preventDefault();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // As above.
        }
        // `room` carries the strip's width here rather than a pixel allowance:
        // both the drag maths and the clamp need it to turn pointer travel into
        // a fraction, and it is the only measurement either of them takes.
        const width = found.strip.getBoundingClientRect().width;
        found.workspace.dataset.dockResizing = 'true';
        drag.current = {
          workspace: found.workspace,
          pointerId: event.pointerId,
          start: split,
          startClient: event.clientX,
          room: width,
          value: clampBottomSplit(split, width),
          frame: 0,
        };
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (state === null || state.pointerId !== event.pointerId) return;
        const next = clampBottomSplit(
          bottomSplitFromDrag(state.start, state.startClient, event.clientX, state.room),
          state.room,
        );
        if (next === state.value) return;
        state.value = next;
        if (state.frame === 0) state.frame = requestAnimationFrame(flush);
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onPointerCancel={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onLostPointerCapture={(event) => {
        if (drag.current?.pointerId !== event.pointerId) return;
        endDrag(true);
      }}
      onKeyDown={(event) => {
        const grow = event.key === 'ArrowRight';
        const shrink = event.key === 'ArrowLeft';
        if (!grow && !shrink) return;
        event.preventDefault();
        const found = parts(event.currentTarget);
        if (found === null) return;
        const width = found.strip.getBoundingClientRect().width;
        const step = (event.shiftKey ? KEY_STEP_COARSE : KEY_STEP) / Math.max(1, width);
        onCommit(split + (grow ? step : -step), width);
      }}
    >
      <span className="dock-resizer-grip" aria-hidden="true" />
    </div>
  );
}
