/**
 * What can live in a dock zone, and where each one starts out.
 *
 * Before this, "what is in the docks" was three separate hard-wirings: the left
 * dock *was* the Layers tree, the Inspector *was* a second panel bolted under
 * the right dock, and only the module panels were ever really tabs. None of
 * those can survive a model where any panel may be dragged into any of four
 * zones, so all three become the same thing — a tab with an id, a name, a glyph
 * and a component — and the dock stops knowing which is which.
 *
 * The two built-ins are declared here rather than registered as modules on
 * purpose. A module owns an entity kind, contributes scene content and tools,
 * and serialises itself; Layers and the Inspector own nothing and render the
 * scene graph the modules produce. Making them modules to get them into a tab
 * list would be inventing two subsystems that do not exist.
 */
import type { ComponentType } from 'react';
import { registry } from '@sculptor/core/moduleRegistry';
import { DOCK_ZONES, type DockZone } from '@sculptor/state/dockZones';
import { hasIcon } from './icons';
import Hierarchy from './Hierarchy';
import Inspector from './Inspector';
// Accra Flight (Kobina, 12 Dec 2026): every tab can pop out into a window of its own (src/editor/ui/dockFloat.tsx), and
// the game's graphs are a tab (src/editor/ui/GraphEditor.tsx), in the bottom right
import { docked } from '../../../ui/dockFloat';
import { GraphsTab } from '../../../ui/GraphEditor';
// and what the selection is made of is one, beside its Properties (Kobina, 18 Dec 2026: src/editor/panels/materials.tsx)
import { MaterialsTab } from '../../../panels/materials';

export interface DockTab {
  readonly id: string;
  /** Shown in the group header and as the rail button's tooltip. */
  readonly title: string;
  /** A name in the `icons.tsx` registry. */
  readonly icon: string;
  readonly Component: ComponentType;
}

/** Tabs that are not modules. Ordered as they should appear in a fresh rail. */
const BUILT_IN_TABS: readonly DockTab[] = [
  // Accra Flight (Kobina, 6 Nov 2026): Entities, "they're not stacked composite layers like photoshop" (the id stays
  // 'layers', so a saved dock layout still finds it)
  { id: 'layers', title: 'Entities', icon: 'group', Component: Hierarchy },
  { id: 'inspector', title: 'Properties', icon: 'select', Component: Inspector },
  { id: 'materials', title: 'Materials', icon: 'materials', Component: MaterialsTab },
  { id: 'graphs', title: 'Graphs', icon: 'graphs', Component: GraphsTab },
];

/**
 * The media and annotation panels. They share the bottom-left group because
 * they share a shape: each is a library to pick from plus settings for one
 * picked thing, which wants width far more than it wants height.
 */
const BOTTOM_LEFT_TABS: ReadonlySet<string> = new Set(['sound', 'fx', 'text', 'assets', 'blocks']);

/**
 * The zone a tab appears in the first time it is ever seen.
 *
 * "First time ever seen" is doing real work: a stored layout always wins, and
 * this is only consulted for a tab that is not in it — a fresh install, or a
 * module added since the author's preferences were written. So changing a home
 * here does not shuffle anybody's existing layout.
 *
 * Layers goes top-left because that is where it has always been. The Inspector
 * goes bottom-right because it is the panel that most wants the width: it
 * describes one selected thing, and in a 280 px column its fields are a column
 * of stubs. Everything else — the module panels — goes top-right, which is the
 * dock they already shared.
 */
export function defaultZoneFor(tabId: string): DockZone {
  if (tabId === 'layers') return DOCK_ZONES.LEFT_TOP;
  // Accra Flight: the properties pane is the right dock (Kobina, 14 Oct 2026), where Clay keeps its module panels
  if (tabId === 'inspector') return DOCK_ZONES.RIGHT_TOP;
  if (BOTTOM_LEFT_TABS.has(tabId)) return DOCK_ZONES.LEFT_BOTTOM;
  // Accra Flight: the game's graphs in the bottom right (Kobina, 12 Dec 2026)
  if (tabId === 'graphs') return DOCK_ZONES.RIGHT_BOTTOM;
  return DOCK_ZONES.RIGHT_TOP;
}

/**
 * Every tab the editor can show, built-ins first.
 *
 * Read from the live registry rather than a list, so a module that ships a panel
 * gets a tab for free — the same derivation `toolDockTab.ts` relies on, and for
 * the same reason: a hand-written table here is a table that rots.
 */
export function buildDockTabs(): readonly DockTab[] {
  const modules = registry.panels().map((module) => ({
    id: module.id,
    title: module.title,
    /**
     * The module's own id first, its kind only as a fallback.
     *
     * It used to be the other way round, and a tab is not an entity: resolving
     * through `kind` meant Buildings showed the single-`Building` glyph its
     * *tool* places rather than the cluster its tab is about, and — worse —
     * Clouds and Weather showed the same glyph, because `CloudsModule` declares
     * `kind: 'weather'` and there is only one of those. A tab is the panel, so
     * it is named by the panel.
     */
    icon: hasIcon(module.id) ? module.id : (module.kind ?? module.id),
    Component: module.PanelComponent!,
  }));
  // Accra Flight: each tab's content drawn once into an element of its own, which the dock or its window holds
  // (src/editor/ui/dockFloat.tsx), so a tab popped out or docked back keeps its state
  return [...BUILT_IN_TABS, ...modules].map((t) => ({ ...t, Component: docked(t.id, t.title, t.icon, t.Component) }));
}

/** Index the tab list by id, for the lookups the shell does per render. */
export function tabsById(tabs: readonly DockTab[]): ReadonlyMap<string, DockTab> {
  return new Map(tabs.map((tab) => [tab.id, tab]));
}

let cached: ReadonlyMap<string, DockTab> | null = null;

/**
 * The tab index, built once.
 *
 * Safe to call from render because the registry is fully populated before any
 * dock renders — `App` runs `registerAllModules()` and only then flips `ready`.
 * Memoised at module scope rather than per component so the rails and the four
 * groups share one map instead of rebuilding it five times a render.
 */
export function dockTabIndex(): ReadonlyMap<string, DockTab> {
  cached ??= tabsById(buildDockTabs());
  return cached;
}
