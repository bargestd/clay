/**
 * The dock model: four tab groups, and every rule about what may be in them.
 *
 * The editor used to have two docks, each hard-wired to one thing — Layers on
 * the left, the tool panels plus the Inspector on the right. This replaces that
 * with IntelliJ's arrangement: each side is split into a **top** and a **bottom**
 * zone, giving four tab groups, and *any* panel may live in *any* of them. The
 * author moves them by dragging a tab from one rail cluster to another.
 *
 * ## Where a zone's content appears
 *
 * A `top` zone renders as a column beside the viewport, on its own side. A
 * `bottom` zone renders in the full-width strip along the bottom of the
 * workspace — the way IntelliJ opens the Terminal — and when both bottom zones
 * are open they share that strip, split left/right. That asymmetry is the whole
 * point of the model and is why a zone is `side × end` rather than a flat list:
 * the side says which rail cluster owns the tab, the end says which of the two
 * very differently-shaped containers its panel has to render into.
 *
 * ## Why this file has no React and no DOM in it
 *
 * Same reason as `viewport/zoomGesture.ts`. Every operation below — activating,
 * minimising, moving a tab between zones, reconciling a stored layout against
 * the modules actually registered — is a pure function from one `DockZones` to
 * the next, so the interesting behaviour is unit-testable in Node, where the
 * suites run and where there is no layout to measure.
 *
 * ## Why it is not part of `state/store.ts`
 *
 * Inherited from `dockLayout.ts`, and still true: the editor store holds the
 * *scene*, and every field in it is snapshotted by undo or written to a project
 * file. Chrome layout is neither. Undoing a sculpt must not move a panel.
 */
import { DOCK_SIDES, type DockSide } from './dockLayout';
import { readPreference, writePreference, type PreferenceStore } from './preferences';

/** Which of a side's two groups. */
export const ZONE_ENDS = {
  TOP: 'top',
  BOTTOM: 'bottom',
} as const;

export type ZoneEnd = (typeof ZONE_ENDS)[keyof typeof ZONE_ENDS];

export const DOCK_ZONES = {
  LEFT_TOP: 'left.top',
  LEFT_BOTTOM: 'left.bottom',
  RIGHT_TOP: 'right.top',
  RIGHT_BOTTOM: 'right.bottom',
} as const;

export type DockZone = (typeof DOCK_ZONES)[keyof typeof DOCK_ZONES];

/** Every zone, in rail order: a side's top cluster, then its bottom cluster. */
export const ALL_ZONES: readonly DockZone[] = [
  DOCK_ZONES.LEFT_TOP,
  DOCK_ZONES.LEFT_BOTTOM,
  DOCK_ZONES.RIGHT_TOP,
  DOCK_ZONES.RIGHT_BOTTOM,
];

/** `left.top` -> `left`. The rail cluster the tab's icon sits in. */
export function zoneSide(zone: DockZone): DockSide {
  return zone.startsWith('left') ? DOCK_SIDES.LEFT : DOCK_SIDES.RIGHT;
}

/** `left.top` -> `top`. Which container shape the panel has to render into. */
export function zoneEnd(zone: DockZone): ZoneEnd {
  return zone.endsWith(ZONE_ENDS.TOP) ? ZONE_ENDS.TOP : ZONE_ENDS.BOTTOM;
}

/** The inverse of the two above. */
export function zoneOf(side: DockSide, end: ZoneEnd): DockZone {
  return `${side}.${end}` as DockZone;
}

export function isDockZone(value: unknown): value is DockZone {
  return typeof value === 'string' && (ALL_ZONES as readonly string[]).includes(value);
}

/**
 * One tab group.
 *
 * `activeId` is which tab is *selected*; `minimised` is whether that selection
 * is currently on screen. Two fields rather than one nullable `activeId`,
 * because the group has to be able to answer "what comes back when you restore
 * me?" — a dock that reopens on a different panel from the one it was shut on
 * is the same broken promise as a dock that reopens at a different width, and
 * `dockLayout.ts` already went to some trouble to keep widths across a collapse.
 * Folding both into one field loses exactly that.
 *
 * A minimised group keeps its tabs and their order, and its rail cluster still
 * shows every icon. It is deliberately not the same as the group being empty.
 */
export interface TabGroup {
  readonly tabs: readonly string[];
  readonly activeId: string | null;
  readonly minimised: boolean;
}

export type DockZones = Readonly<Record<DockZone, TabGroup>>;

const EMPTY_GROUP: TabGroup = { tabs: [], activeId: null, minimised: false };

/** A layout with every zone empty — the base every builder starts from. */
export function emptyZones(): DockZones {
  return {
    [DOCK_ZONES.LEFT_TOP]: EMPTY_GROUP,
    [DOCK_ZONES.LEFT_BOTTOM]: EMPTY_GROUP,
    [DOCK_ZONES.RIGHT_TOP]: EMPTY_GROUP,
    [DOCK_ZONES.RIGHT_BOTTOM]: EMPTY_GROUP,
  };
}

/* --------------------------------------------------------------- queries */

/** The zone holding `tabId`, or `null` if no zone does. */
export function findTabZone(zones: DockZones, tabId: string): DockZone | null {
  return ALL_ZONES.find((zone) => zones[zone].tabs.includes(tabId)) ?? null;
}

/** True when the zone has a panel on screen — a selected tab alone is not enough. */
export function isZoneOpen(zones: DockZones, zone: DockZone): boolean {
  const group = zones[zone];
  return !group.minimised && group.activeId !== null && group.tabs.includes(group.activeId);
}

/** Every tab id in the layout, in zone-then-tab order. */
export function allTabIds(zones: DockZones): readonly string[] {
  return ALL_ZONES.flatMap((zone) => zones[zone].tabs);
}

/**
 * Whether this side needs a column beside the viewport at all.
 *
 * Only its *top* zone can put one there — a side's bottom zone renders into the
 * shared strip along the workspace floor, not into the side column — so this is
 * not "does either of my zones have tabs". Getting it wrong leaves an empty
 * column holding a resize handle against nothing.
 */
export function sideHasColumn(zones: DockZones, side: DockSide): boolean {
  return isZoneOpen(zones, zoneOf(side, ZONE_ENDS.TOP));
}

/**
 * Which bottom zones are showing, in left-then-right order.
 *
 * Length drives the strip's layout entirely: 0 means no strip, 1 means that zone
 * takes the whole width (a lone Terminal-style panel), 2 means the pair splits
 * it and a drag handle appears between them.
 */
export function openBottomZones(zones: DockZones): readonly DockZone[] {
  return [DOCK_ZONES.LEFT_BOTTOM, DOCK_ZONES.RIGHT_BOTTOM].filter((zone) =>
    isZoneOpen(zones, zone),
  );
}

/** True when anything at all is in the bottom strip. */
export function hasBottomStrip(zones: DockZones): boolean {
  return openBottomZones(zones).length > 0;
}

/** One rail cluster, projected for rendering: tab order *is* group order. */
export function railTabs(
  zones: DockZones,
  zone: DockZone,
): readonly { readonly id: string; readonly active: boolean }[] {
  const group = zones[zone];
  const showing = isZoneOpen(zones, zone);
  return group.tabs.map((id) => ({ id, active: showing && id === group.activeId }));
}

/* ------------------------------------------------------------ operations */

/**
 * Select `tabId` within its own zone, and show it.
 *
 * A no-op when the tab is not in that zone, rather than moving it there: making
 * a tab active and *relocating* it are different gestures (a click versus a
 * drag), and one silently doing the other is how a panel ends up somewhere the
 * author never put it.
 */
export function selectTab(zones: DockZones, zone: DockZone, tabId: string): DockZones {
  const group = zones[zone];
  if (!group.tabs.includes(tabId)) return zones;
  if (group.activeId === tabId && !group.minimised) return zones;
  return { ...zones, [zone]: { ...group, activeId: tabId, minimised: false } };
}

/** Minimise: keep the tabs and the selection, drop the panel. */
export function minimiseZone(zones: DockZones, zone: DockZone): DockZones {
  if (zones[zone].minimised) return zones;
  return { ...zones, [zone]: { ...zones[zone], minimised: true } };
}

/** Restore: put back whatever was selected when it was minimised. */
export function restoreZone(zones: DockZones, zone: DockZone): DockZones {
  const group = zones[zone];
  if (!group.minimised) return zones;
  if (group.tabs.length === 0) return zones; // nothing to restore to
  const activeId = group.activeId !== null && group.tabs.includes(group.activeId)
    ? group.activeId
    : group.tabs[0];
  return { ...zones, [zone]: { ...group, activeId, minimised: false } };
}

/** What the group header's minimise button and the dock hotkeys do. */
export function toggleZone(zones: DockZones, zone: DockZone): DockZones {
  return isZoneOpen(zones, zone) ? minimiseZone(zones, zone) : restoreZone(zones, zone);
}

/**
 * What a click on a rail icon does: show the tab, or minimise the group if that
 * tab was already the one on screen. The same toggle IntelliJ's tool-window
 * buttons have, and what makes the rail and the header's minimise button agree.
 */
export function toggleTab(zones: DockZones, zone: DockZone, tabId: string): DockZones {
  const group = zones[zone];
  if (!group.tabs.includes(tabId)) return zones;
  return group.activeId === tabId && !group.minimised
    ? minimiseZone(zones, zone)
    : selectTab(zones, zone, tabId);
}

/**
 * Bring a tab on screen wherever it happens to live.
 *
 * This is what "activating a tool opens the panel that owns it" has to become.
 * The old `ToolDock` held its active tab in component state and could only ever
 * switch tabs *within itself* — which was fine when there was one dock and the
 * panel was certainly in it. Now the tab may be in any of four zones, may be the
 * unselected tab of a group, and may be in a group the author minimised, so all
 * three have to be undone in one go. Silently failing here reproduces the exact
 * bug `toolDockTab.ts` was written to fix: the author picks the road tool and is
 * left looking at someone else's panel.
 */
export function revealTab(zones: DockZones, tabId: string): DockZones {
  const zone = findTabZone(zones, tabId);
  if (zone === null) return zones;
  return selectTab(zones, zone, tabId);
}

/**
 * Move a tab into `toZone` at `toIndex` — the drag between rail clusters.
 *
 * The two fiddly parts, both of which have to be got right or a drag loses a
 * panel:
 *
 * 1. **The source group must not be left pointing at a tab it no longer has.**
 *    Moving the active tab out promotes the neighbour that slid into its place,
 *    so the group stays open showing something rather than blanking; a group
 *    emptied entirely minimises.
 * 2. **Within one zone, the index is computed after the tab is lifted out.**
 *    Otherwise dragging a tab rightwards past one neighbour lands it back where
 *    it started, because the list it is being inserted into is one shorter than
 *    the one the index was measured against.
 *
 * The moved tab becomes active in its destination: a tab that was dragged
 * somewhere and then did not appear reads as a lost tab.
 */
export function moveTab(
  zones: DockZones,
  tabId: string,
  toZone: DockZone,
  toIndex: number = Number.MAX_SAFE_INTEGER,
): DockZones {
  const from = findTabZone(zones, tabId);
  if (from === null) return zones;

  const source = zones[from];
  const remaining = source.tabs.filter((id) => id !== tabId);

  // Same zone: lift out, then insert into the shortened list. A reorder is only
  // a reorder — it does not change which tab is showing, the way dragging a
  // browser tab sideways does not switch to it.
  if (from === toZone) {
    const index = clampIndex(toIndex, remaining.length);
    const tabs = [...remaining.slice(0, index), tabId, ...remaining.slice(index)];
    if (sameOrder(tabs, source.tabs)) return zones;
    return { ...zones, [from]: { ...source, tabs } };
  }

  const destination = zones[toZone];
  const index = clampIndex(toIndex, destination.tabs.length);
  const nextSource: TabGroup = {
    ...source,
    tabs: remaining,
    // Promote whatever took its place; fall back to the new last tab; `null`
    // only when nothing is left at all.
    activeId:
      source.activeId !== tabId
        ? source.activeId
        : (remaining[source.tabs.indexOf(tabId)] ?? remaining[remaining.length - 1] ?? null),
  };
  const nextDestination: TabGroup = {
    tabs: [...destination.tabs.slice(0, index), tabId, ...destination.tabs.slice(index)],
    activeId: tabId,
    // The drop shows what was dropped, even into a group that was minimised: a
    // tab dragged somewhere and then not visible reads as a tab that was lost.
    minimised: false,
  };
  return { ...zones, [from]: nextSource, [toZone]: nextDestination };
}

function clampIndex(index: number, length: number): number {
  if (!Number.isFinite(index)) return length;
  return Math.max(0, Math.min(length, Math.trunc(index)));
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/* ---------------------------------------------------------- reconciliation */

/**
 * Force a layout to describe exactly the tabs that exist right now.
 *
 * This is the function that stops a stored layout from rotting. A build that
 * registers a new module must not leave its panel unreachable because last
 * week's localStorage has never heard of it, and a build that drops a module
 * must not keep rendering a tab whose component is gone. So on every load:
 * unknown ids are discarded, duplicates collapse to their first appearance, and
 * anything missing is appended to the zone `home` nominates.
 *
 * `activeId` is re-validated too, and the two ways it can be `null` are *not*
 * the same thing. A group whose active tab was the one that disappeared falls
 * back to its first remaining tab, because a group that silently minimised
 * itself between releases looks like a bug in the panel rather than an upgrade.
 * A group the author minimised on purpose stays minimised — reopening a panel
 * somebody deliberately shut is the more annoying of the two failures.
 */
export function reconcileZones(
  zones: DockZones,
  knownTabIds: readonly string[],
  home: (tabId: string) => DockZone,
): DockZones {
  const known = new Set(knownTabIds);
  const placed = new Set<string>();
  const next: Record<DockZone, string[]> = {
    [DOCK_ZONES.LEFT_TOP]: [],
    [DOCK_ZONES.LEFT_BOTTOM]: [],
    [DOCK_ZONES.RIGHT_TOP]: [],
    [DOCK_ZONES.RIGHT_BOTTOM]: [],
  };

  for (const zone of ALL_ZONES) {
    for (const id of zones[zone].tabs) {
      if (!known.has(id) || placed.has(id)) continue;
      placed.add(id);
      next[zone].push(id);
    }
  }
  for (const id of knownTabIds) {
    if (placed.has(id)) continue;
    placed.add(id);
    next[home(id)].push(id);
  }

  const result = {} as Record<DockZone, TabGroup>;
  for (const zone of ALL_ZONES) {
    const tabs = next[zone];
    const wanted = zones[zone].activeId;
    // A selection whose tab vanished falls back to the first survivor rather
    // than to `null`: a group that silently emptied its own header between
    // releases looks like a broken panel, not an upgrade. `minimised` is carried
    // across untouched — that one *is* the author's deliberate choice.
    const activeId = wanted !== null && tabs.includes(wanted) ? wanted : (tabs[0] ?? null);
    result[zone] = { tabs, activeId, minimised: zones[zone].minimised };
  }
  return result;
}

/**
 * Build a layout from scratch: every tab in the zone it calls home, each
 * non-empty group selecting its first tab, and nothing minimised.
 *
 * A caller that wants a zone to *ship* minimised says so with `minimiseZone`,
 * which reads as the deliberate choice it is rather than hiding in a default.
 */
export function zonesFromHomes(
  tabIds: readonly string[],
  home: (tabId: string) => DockZone,
): DockZones {
  return reconcileZones(emptyZones(), tabIds, home);
}

/* ----------------------------------------------------------------- sizes */

/**
 * The bottom strip's height, and how it is shared when both bottom zones are open.
 *
 * `split` is the left zone's fraction of the strip. Only meaningful when both
 * bottom zones are open — with one open it takes the whole strip, which is what
 * makes a lone Terminal-style panel look right.
 */
export interface BottomStrip {
  readonly height: number;
  readonly split: number;
}

/**
 * 140 is a group header plus two rows of content — under that the strip can
 * show nothing and should be minimised instead. The ceiling is a fraction of the
 * workspace rather than a constant, applied by the caller through `room`: a
 * bottom panel that can eat the viewport entirely is a bottom panel that will.
 */
export const BOTTOM_HEIGHT_RANGE = { min: 140, max: 900 } as const;

/** Neither bottom zone may be squeezed below this before the split stops moving. */
export const MIN_BOTTOM_ZONE_WIDTH = 240;

export const DEFAULT_BOTTOM_STRIP: BottomStrip = { height: 260, split: 0.5 };

export function clampBottomHeight(
  height: number,
  room: number = Number.POSITIVE_INFINITY,
): number {
  if (!Number.isFinite(height)) return DEFAULT_BOTTOM_STRIP.height;
  const ceiling = Math.max(
    BOTTOM_HEIGHT_RANGE.min,
    Math.min(BOTTOM_HEIGHT_RANGE.max, Number.isFinite(room) ? room : BOTTOM_HEIGHT_RANGE.max),
  );
  return Math.round(Math.min(Math.max(height, BOTTOM_HEIGHT_RANGE.min), ceiling));
}

/**
 * The split, as a fraction, kept far enough from 0 and 1 that both halves stay
 * usable. `width` is the strip's total width so the guard is a real number of
 * pixels rather than an arbitrary ratio; without it a 3000 px strip would be
 * pinned to the same 20% as a 700 px one.
 */
export function clampBottomSplit(split: number, width: number = 0): number {
  if (!Number.isFinite(split)) return DEFAULT_BOTTOM_STRIP.split;
  const margin = width > MIN_BOTTOM_ZONE_WIDTH * 2 ? MIN_BOTTOM_ZONE_WIDTH / width : 0.2;
  return Math.min(1 - margin, Math.max(margin, split));
}

/**
 * The vertical twin of `MIN_VIEWPORT_WIDTH`, which had none.
 *
 * A bottom strip shipped without one can be dragged until the 3D viewport is a
 * letterbox — the precise failure the width constant exists to prevent. Chrome
 * may not squeeze the thing being authored out of existence in either axis.
 */
export const MIN_VIEWPORT_HEIGHT = 200;

/**
 * Where a drag has moved the strip's top edge to, before clamping.
 *
 * The strip grows as the pointer travels *up*, so the sign is inverted the way
 * the right dock's is in `dockWidthFromDrag`. Extracted rather than computed at
 * the call site because the equivalent line in the old `InspectorResizer` was
 * inline, impure and consequently untested.
 */
export function stripHeightFromDrag(
  startHeight: number,
  startClientY: number,
  clientY: number,
): number {
  return startHeight + (startClientY - clientY);
}

/** Where a drag has moved the split between the two bottom zones to. */
export function bottomSplitFromDrag(
  startSplit: number,
  startClientX: number,
  clientX: number,
  stripWidth: number,
): number {
  if (!Number.isFinite(stripWidth) || stripWidth <= 0) return startSplit;
  return startSplit + (clientX - startClientX) / stripWidth;
}

/**
 * The custom properties the workspace carries the strip's geometry in.
 *
 * Same contract as `dockWidthVariable`, and for the same reason: a resize drag
 * is one `setProperty` per animation frame rather than a re-render of an editor
 * with a WebGL canvas in it.
 */
export function stripHeightVariable(): string {
  return '--dock-h-bottom';
}

export function bottomSplitVariable(): string {
  return '--dock-split-bottom';
}

/* ------------------------------------------------------------- shortcuts */

/**
 * The keyboard bindings for the four zones.
 *
 * `T` and `N` kept the meaning they have always had — the left and right docks —
 * which now means those sides' *top* zones, where Layers and the tool panels
 * still live. Shift reaches the bottom zone of the same side. Two letters cannot
 * address four zones, and inventing two more would collide: the unshifted
 * alphabet here is almost entirely spoken for by the tools (V/M/R/S, B/P/L,
 * O/H/F, Z, D).
 *
 * A pure table with a resolver, rather than more cases in the `switch` inside
 * `installHotkeys`, so the binding scheme is unit-testable — the same shape
 * `viewport/zoomShortcut.ts` established.
 */
export interface DockChord {
  readonly key: string;
  readonly shiftKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
}

const ZONE_KEYS: Readonly<Record<string, DockSide>> = {
  t: DOCK_SIDES.LEFT,
  n: DOCK_SIDES.RIGHT,
};

/** The zone a chord toggles, or `null` if it is not a dock binding at all. */
export function resolveDockShortcut(chord: DockChord): DockZone | null {
  // Ctrl/⌘ chords belong to undo/redo/save/zoom, and Alt to the OS.
  if (chord.ctrlKey || chord.metaKey || chord.altKey) return null;
  const side = ZONE_KEYS[(chord.key ?? '').toLowerCase()];
  if (side === undefined) return null;
  return zoneOf(side, chord.shiftKey ? ZONE_ENDS.BOTTOM : ZONE_ENDS.TOP);
}

/* ----------------------------------------------------------- persistence */

const ZONES_KEY = 'dock-zones';
const BOTTOM_KEY = 'dock-bottom';

/**
 * Decode a stored layout without trusting any of it.
 *
 * Deliberately lenient — a malformed zone becomes an empty one rather than
 * failing the whole read — because `reconcileZones` runs immediately afterwards
 * and will refill it from the tab homes. The only thing worth rejecting outright
 * is a value that is not an object at all.
 */
export function decodeDockZones(raw: unknown): DockZones | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as Partial<Record<DockZone, unknown>>;
  const result = {} as Record<DockZone, TabGroup>;
  for (const zone of ALL_ZONES) {
    const value = record[zone];
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      result[zone] = EMPTY_GROUP;
      continue;
    }
    const group = value as { tabs?: unknown; activeId?: unknown; minimised?: unknown };
    const tabs = Array.isArray(group.tabs)
      ? group.tabs.filter((id): id is string => typeof id === 'string')
      : [];
    const activeId = typeof group.activeId === 'string' && tabs.includes(group.activeId)
      ? group.activeId
      : null;
    result[zone] = {
      tabs,
      activeId,
      minimised: typeof group.minimised === 'boolean' ? group.minimised : false,
    };
  }
  return result;
}

export function decodeBottomStrip(raw: unknown): BottomStrip | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const record = raw as { height?: unknown; split?: unknown };
  return {
    height: typeof record.height === 'number'
      ? clampBottomHeight(record.height)
      : DEFAULT_BOTTOM_STRIP.height,
    split: typeof record.split === 'number'
      ? clampBottomSplit(record.split)
      : DEFAULT_BOTTOM_STRIP.split,
  };
}

export function loadDockZones(store: PreferenceStore | null): DockZones | null {
  return readPreference(store, ZONES_KEY, decodeDockZones);
}

export function saveDockZones(store: PreferenceStore | null, zones: DockZones): void {
  writePreference(store, ZONES_KEY, zones);
}

export function loadBottomStrip(store: PreferenceStore | null): BottomStrip {
  return readPreference(store, BOTTOM_KEY, decodeBottomStrip) ?? DEFAULT_BOTTOM_STRIP;
}

export function saveBottomStrip(store: PreferenceStore | null, strip: BottomStrip): void {
  writePreference(store, BOTTOM_KEY, strip);
}
