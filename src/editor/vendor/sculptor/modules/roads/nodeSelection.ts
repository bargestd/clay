/**
 * Which of a road's nodes the author currently has selected.
 *
 * A per-section marking style needs *two* nodes, so the roads tool needs a
 * selection model richer than the single "active handle" that break/split uses.
 * This is that model plus a one-slot external store, following `roadStats.ts`:
 * the viewport writes it (clicks on handles), the panel reads it, and it stays
 * out of the editor's Zustand store because it is transient UI state — putting
 * it there would push a click into undo history and re-render every panel.
 *
 * Gestures, and why they are these gestures:
 *
 * | input                    | result                                          |
 * |--------------------------|-------------------------------------------------|
 * | click a node             | that node alone becomes the selection and anchor|
 * | shift-click / shift-drag | the whole range from the anchor to that node    |
 * | ctrl/⌘-click             | add or remove one node, keeping the rest        |
 *
 * Shift is the range gesture in the viewport too, because a plain drag on a
 * handle already means "move this control point" — overloading it would make it
 * impossible to drag a node once ranges existed.
 *
 * The reducer is pure and the store holds an immutable snapshot, so
 * `useSyncExternalStore` gets a stable reference between changes (the same
 * caching requirement that zustand 5 enforces on selectors).
 */
import { useSyncExternalStore } from 'react';

export interface NodeSelection {
  /** The road these indices belong to; a selection is meaningless without it. */
  readonly roadId: string | null;
  /** Where a shift-range measures from. */
  readonly anchor: number | null;
  /** Ascending, unique. */
  readonly indices: readonly number[];
}

export interface NodeClickModifiers {
  readonly shift?: boolean;
  /** Ctrl or ⌘ — add/remove a single node. */
  readonly toggle?: boolean;
}

export const EMPTY_NODE_SELECTION: NodeSelection = { roadId: null, anchor: null, indices: [] };

const range = (a: number, b: number): number[] => {
  const out: number[] = [];
  for (let index = Math.min(a, b); index <= Math.max(a, b); index += 1) out.push(index);
  return out;
};

const single = (roadId: string, index: number): NodeSelection => ({
  roadId,
  anchor: index,
  indices: [index],
});

/** Apply a click on node `index` of `roadId`. */
export const selectNode = (
  current: NodeSelection,
  roadId: string,
  index: number,
  modifiers: NodeClickModifiers = {},
): NodeSelection => {
  if (index < 0) return current;
  // Clicking a different road starts over: a range spanning two roads has no
  // meaning, and silently keeping the old indices would apply a style to nodes
  // the author cannot see.
  if (current.roadId !== roadId) return single(roadId, index);
  if (modifiers.shift && current.anchor !== null) {
    return { roadId, anchor: current.anchor, indices: range(current.anchor, index) };
  }
  if (modifiers.toggle) {
    const has = current.indices.includes(index);
    const indices = has
      ? current.indices.filter((value) => value !== index)
      : [...current.indices, index].sort((a, b) => a - b);
    return { roadId, anchor: indices.length > 0 ? index : null, indices };
  }
  return single(roadId, index);
};

/**
 * Extend a shift-drag to node `index` — the anchor stays put, so dragging back
 * over the anchor shrinks the range instead of leaving a stale one.
 */
export const extendSelection = (
  current: NodeSelection,
  roadId: string,
  index: number,
): NodeSelection => {
  if (current.roadId !== roadId || current.anchor === null) return single(roadId, index);
  return { roadId, anchor: current.anchor, indices: range(current.anchor, index) };
};

/**
 * The two extreme ends of the selection — "if a whole range is selected, use the
 * two extreme ends". `null` when fewer than two distinct nodes are selected,
 * because a span needs a start and an end that differ.
 */
export const selectionRange = (selection: NodeSelection): readonly [number, number] | null => {
  if (selection.indices.length < 2) return null;
  const from = Math.min(...selection.indices);
  const to = Math.max(...selection.indices);
  return from === to ? null : [from, to];
};

/** Drop the selection if it no longer belongs to `roadId` (or to any road). */
export const selectionFor = (selection: NodeSelection, roadId: string | null): NodeSelection =>
  selection.roadId !== null && selection.roadId === roadId ? selection : EMPTY_NODE_SELECTION;

// ---------------------------------------------------------------------------
// One-slot external store
// ---------------------------------------------------------------------------

let current: NodeSelection = EMPTY_NODE_SELECTION;
const listeners = new Set<() => void>();

export const getNodeSelection = (): NodeSelection => current;

export const setNodeSelection = (next: NodeSelection): void => {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
};

export const clearNodeSelection = (): void => setNodeSelection(EMPTY_NODE_SELECTION);

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useNodeSelection = (): NodeSelection =>
  useSyncExternalStore(subscribe, getNodeSelection, getNodeSelection);
