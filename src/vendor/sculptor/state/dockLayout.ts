/**
 * Dock geometry — which side docks are showing (the Layers panel on the left,
 * the tool dock + Inspector on the right) and how wide each one is.
 *
 * Its own store rather than a slice of `state/store.ts` for the same reason
 * `modules/settlements/settlementsStore.ts` is separate: the editor store holds
 * the *scene* (entities, heightfield, history) and every one of its fields is
 * snapshotted by undo or written to a project file. Chrome layout is neither —
 * undoing a sculpt must not reopen a panel the author closed.
 *
 * A collapsed dock is hidden with CSS, not unmounted (see `App.tsx`), so the
 * panels keep their own state — the open tool tab, the Layers tree's expanded
 * rows — across a collapse/restore cycle.
 */
import { create } from 'zustand';
import {
  browserPreferenceStore,
  readPreference,
  writePreference,
  type PreferenceStore,
} from './preferences';

export const DOCK_SIDES = {
  LEFT: 'left',
  RIGHT: 'right',
} as const;

export type DockSide = (typeof DOCK_SIDES)[keyof typeof DOCK_SIDES];

/** Per side: `true` when the dock is expanded. */
export type DockLayout = Readonly<Record<DockSide, boolean>>;

/** Both docks open — the layout the editor has always had. */
export const DEFAULT_DOCK_LAYOUT: DockLayout = { left: true, right: true };

const PREFERENCE_KEY = 'dock-layout';

/**
 * Decode a stored layout, tolerating anything but a non-object.
 *
 * Deliberately forgiving per side: a value written by an older build (or hand-
 * edited in devtools) that is missing a side should cost that side its
 * preference, not leave the editor with no docks and no explanation.
 */
export function decodeDockLayout(raw: unknown): DockLayout | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Partial<Record<DockSide, unknown>>;
  const side = (key: DockSide) =>
    typeof record[key] === 'boolean' ? record[key] : DEFAULT_DOCK_LAYOUT[key];
  return { left: side(DOCK_SIDES.LEFT), right: side(DOCK_SIDES.RIGHT) };
}

/** The persisted layout, or the default when nothing usable is stored. */
export function loadDockLayout(store: PreferenceStore | null): DockLayout {
  return readPreference(store, PREFERENCE_KEY, decodeDockLayout) ?? DEFAULT_DOCK_LAYOUT;
}

export function saveDockLayout(store: PreferenceStore | null, layout: DockLayout): void {
  writePreference(store, PREFERENCE_KEY, layout);
}

/** Pure: the layout with one side flipped. */
export function toggleDockSide(layout: DockLayout, side: DockSide): DockLayout {
  return { ...layout, [side]: !layout[side] };
}

/* ------------------------------------------------------------------ widths */

/** Per side: how wide the dock is, in CSS pixels, while it is expanded. */
export type DockWidths = Readonly<Record<DockSide, number>>;

export interface DockWidthRange {
  readonly min: number;
  readonly max: number;
}

/**
 * How far each dock may be dragged.
 *
 * The minimums are the point where the panel stops being usable rather than an
 * arbitrary round number: the Layers rows are grip + twisty + icon + name +
 * three buttons, and under ~180 px the name is pure ellipsis; the right dock
 * spends 34 px on its icon rail before its panels get a column, and its widest
 * fixed content is the three-up asset grid and the vec3 row (3 × 58 px + gaps),
 * which stops fitting under ~260 px.
 *
 * The maximums are where a side panel has stopped paying for the viewport it is
 * eating. They are a hard ceiling; `clampDockWidth` additionally refuses to let
 * a dock push the viewport below `MIN_VIEWPORT_WIDTH`, which is the limit that
 * actually bites on a laptop screen.
 */
export const DOCK_WIDTH_RANGE: Readonly<Record<DockSide, DockWidthRange>> = {
  [DOCK_SIDES.LEFT]: { min: 180, max: 480 },
  [DOCK_SIDES.RIGHT]: { min: 260, max: 560 },
};

/** The widths the editor has always had, and what a double-click restores. */
export const DEFAULT_DOCK_WIDTHS: DockWidths = { left: 240, right: 300 };

/**
 * The narrowest the 3D viewport is allowed to get.
 *
 * A dock is chrome; it may not squeeze the thing being authored out of
 * existence. Below this the camera's aspect ratio is a letterbox and picking a
 * point on the terrain is guesswork.
 */
export const MIN_VIEWPORT_WIDTH = 320;

/**
 * The one legal width for a side, given a requested one.
 *
 * `room` is how much width the dock could occupy at most — its own width plus
 * whatever the viewport can give up. It is a parameter rather than a DOM read
 * so the clamp stays a pure function; the caller measures.
 *
 * The minimum wins over `room` on purpose: on a window too narrow to satisfy
 * both, a dock that is still readable and a viewport that is smaller than we
 * would like beats two unusable panes.
 */
export function clampDockWidth(
  side: DockSide,
  width: number,
  room: number = Number.POSITIVE_INFINITY,
): number {
  const { min, max } = DOCK_WIDTH_RANGE[side];
  // NaN/Infinity reach here from JSON (`null`), a mid-flight `getBoundingClientRect`
  // on a hidden element, or arithmetic on either. Falling back beats propagating.
  if (!Number.isFinite(width)) return DEFAULT_DOCK_WIDTHS[side];
  const ceiling = Math.max(min, Math.min(max, Number.isFinite(room) ? room : max));
  return Math.round(Math.min(Math.max(width, min), ceiling));
}

/**
 * Where a drag has moved the dock's inner edge to, before clamping.
 *
 * The left dock grows as the pointer travels right and the right dock grows as
 * it travels left — the two inner edges face each other, so the sign flips.
 */
export function dockWidthFromDrag(
  side: DockSide,
  startWidth: number,
  startClientX: number,
  clientX: number,
): number {
  const delta = side === DOCK_SIDES.LEFT ? clientX - startClientX : startClientX - clientX;
  return startWidth + delta;
}

/**
 * The custom property the workspace carries this side's width in.
 *
 * Width is a CSS variable rather than a React-rendered `style` so a resize drag
 * is one `setProperty` per animation frame instead of a re-render of the editor
 * per pointer move — see `ui/DockResizer.tsx`.
 */
export function dockWidthVariable(side: DockSide): string {
  return `--dock-w-${side}`;
}

const WIDTH_PREFERENCE_KEY = 'dock-widths';

/**
 * Decode stored widths, per side, tolerating anything but a non-object.
 *
 * Values are re-clamped on the way in: the limits can tighten between builds,
 * and a stored 900 must not survive as a 900.
 */
export function decodeDockWidths(raw: unknown): DockWidths | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Partial<Record<DockSide, unknown>>;
  const side = (key: DockSide) =>
    typeof record[key] === 'number'
      ? clampDockWidth(key, record[key] as number)
      : DEFAULT_DOCK_WIDTHS[key];
  return { left: side(DOCK_SIDES.LEFT), right: side(DOCK_SIDES.RIGHT) };
}

/** The persisted widths, or the defaults when nothing usable is stored. */
export function loadDockWidths(store: PreferenceStore | null): DockWidths {
  return readPreference(store, WIDTH_PREFERENCE_KEY, decodeDockWidths) ?? DEFAULT_DOCK_WIDTHS;
}

export function saveDockWidths(store: PreferenceStore | null, widths: DockWidths): void {
  writePreference(store, WIDTH_PREFERENCE_KEY, widths);
}

/**
 * The Inspector's own panel state.
 *
 * It shares the right dock with the tool panel, so its height is the tool
 * panel's height too — the pair splits one column. Held here rather than in the
 * editor store for the same reason the docks are: an undo must not reopen a
 * panel the author shut.
 */
export interface InspectorPanel {
  readonly open: boolean;
  readonly height: number;
}

/**
 * Bounds on the Inspector's height, in pixels.
 *
 * 140 is a title plus two collapsed section headers — below that the panel can
 * show nothing, so shrinking further should collapse it instead. 720 leaves the
 * tool panel above it a usable column on a tall display.
 */
export const INSPECTOR_HEIGHT_RANGE: DockWidthRange = { min: 140, max: 720 };

/**
 * Shut by default, which is what was asked for and also the honest default: the
 * Inspector is consulted for one thing at a time, and open it costs the tool
 * panel above it half the dock.
 */
export const DEFAULT_INSPECTOR: InspectorPanel = { open: false, height: 260 };

export function clampInspectorHeight(height: number): number {
  if (!Number.isFinite(height)) return DEFAULT_INSPECTOR.height;
  return Math.round(
    Math.min(INSPECTOR_HEIGHT_RANGE.max, Math.max(INSPECTOR_HEIGHT_RANGE.min, height)),
  );
}

const INSPECTOR_PREFERENCE_KEY = 'inspector-panel';

/** Re-clamped on the way in, so a height stored under looser limits cannot survive. */
export function decodeInspectorPanel(raw: unknown): InspectorPanel | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Partial<Record<keyof InspectorPanel, unknown>>;
  return {
    open: typeof record.open === 'boolean' ? record.open : DEFAULT_INSPECTOR.open,
    height: typeof record.height === 'number'
      ? clampInspectorHeight(record.height)
      : DEFAULT_INSPECTOR.height,
  };
}

export function loadInspectorPanel(store: PreferenceStore | null): InspectorPanel {
  return readPreference(store, INSPECTOR_PREFERENCE_KEY, decodeInspectorPanel) ?? DEFAULT_INSPECTOR;
}

export function saveInspectorPanel(store: PreferenceStore | null, panel: InspectorPanel): void {
  writePreference(store, INSPECTOR_PREFERENCE_KEY, panel);
}

export interface DockLayoutState {
  readonly layout: DockLayout;
  /**
   * Widths are held apart from `layout` so collapsing a dock cannot forget how
   * wide it was: restoring it is a pure `open` flip, and the width it comes
   * back at is the width it left at.
   */
  readonly widths: DockWidths;
  /** Flip one side and persist the result. */
  toggle: (side: DockSide) => void;
  /** Clamp, store and persist one side's width. Called once per drag, on pointer-up. */
  setWidth: (side: DockSide, width: number, room?: number) => void;
  /** Back to the shipped width — what a double-click on the resize handle does. */
  resetWidth: (side: DockSide) => void;
  readonly inspector: InspectorPanel;
  /** Open or shut the Inspector, remembering the height it was at. */
  toggleInspector: () => void;
  /** Clamp, store and persist the Inspector's height. Once per drag, on pointer-up. */
  setInspectorHeight: (height: number) => void;
}

/** Resolved once: the availability probe is not worth repeating on every toggle. */
const preferenceStore = browserPreferenceStore();

export const useDockLayout = create<DockLayoutState>((set, get) => ({
  layout: loadDockLayout(preferenceStore),
  widths: loadDockWidths(preferenceStore),
  toggle: (side) => {
    const layout = toggleDockSide(get().layout, side);
    saveDockLayout(preferenceStore, layout);
    set({ layout });
  },
  setWidth: (side, width, room) => {
    const current = get().widths;
    const next = clampDockWidth(side, width, room);
    // A drag that ends where it started, or one held against a limit, must not
    // publish a new object: every subscriber would re-render for nothing.
    if (current[side] === next) return;
    const widths = { ...current, [side]: next };
    saveDockWidths(preferenceStore, widths);
    set({ widths });
  },
  resetWidth: (side) => get().setWidth(side, DEFAULT_DOCK_WIDTHS[side]),
  inspector: loadInspectorPanel(preferenceStore),
  toggleInspector: () => {
    // Only `open` flips. The height is left alone so reopening returns the panel
    // to the size the author left it at, the same contract the dock widths keep.
    const inspector = { ...get().inspector, open: !get().inspector.open };
    saveInspectorPanel(preferenceStore, inspector);
    set({ inspector });
  },
  setInspectorHeight: (height) => {
    const current = get().inspector;
    const next = clampInspectorHeight(height);
    if (current.height === next) return;
    const inspector = { ...current, height: next };
    saveInspectorPanel(preferenceStore, inspector);
    set({ inspector });
  },
}));

/** Non-React entry point, for the global hotkeys in `bootstrap.ts`. */
export function toggleDock(side: DockSide): void {
  useDockLayout.getState().toggle(side);
}
