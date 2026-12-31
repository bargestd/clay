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
import { hasIcon } from './icons';
import { SceneList } from '../../../editor/frame/SceneList';
import Inspector from './Inspector';
// Accra Flight (Kobina, 12 Dec 2026): every tab can pop out into a window of its own (src/editor/ui/dockFloat.tsx), and
// the game's graphs are a tab (src/editor/ui/GraphEditor.tsx), in the bottom right
import { docked } from '../../../editor/ui/dockFloat';
import { game } from '../../../editor/game';
import { GraphsTab } from '../../../editor/ui/GraphEditor';
// and what the selection is made of is one, beside its Properties (Kobina, 18 Dec 2026: src/editor/panels/materials.tsx)
import { MaterialsTab } from '../../../editor/panels/materials';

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
  { id: 'layers', title: 'List', icon: 'group', Component: SceneList },
  { id: 'inspector', title: 'Properties', icon: 'fr.props', Component: Inspector },
  { id: 'materials', title: 'Materials', icon: 'materials', Component: MaterialsTab },
  { id: 'graphs', title: 'Graphs', icon: 'graphs', Component: GraphsTab },
];

/** Accra Flight (Kobina, 26 Dec 2026): what is not a tab of the dock. Assets and Sounds open as a window or along the
 *  bottom (src/editor/frame/Wide.tsx) */
export const NOT_DOCKED: ReadonlySet<string> = new Set(['assets', 'sound']);
/** the dock's tabs: every one but those, and the list only while Settings keeps it there and not in the left pane */
export const dockIds = (list: 'left' | 'dock'): string[] => [...dockTabIndex().keys()].filter((id) => !NOT_DOCKED.has(id) && (id !== 'layers' || list === 'dock'));

/**
 * Every tab the editor can show, built-ins first.
 *
 * Read from the live registry rather than a list, so a module that ships a panel
 * gets a tab for free — the same derivation `toolDockTab.ts` relies on, and for
 * the same reason: a hand-written table here is a table that rots.
 */
// (ACCRA: the graphs where there is a game to play, the materials where there are roads and buildings to be made of them)
const builtIn = (): readonly DockTab[] => BUILT_IN_TABS.filter((t) => (t.id !== 'graphs' || game().plays) && (t.id !== 'materials' || game().city));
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
  return [...builtIn(), ...modules].map((t) => ({ ...t, Component: docked(t.id, t.title, t.icon, t.Component) }));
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
/** Accra Flight: a tab that comes and goes while the editor is open (a plugin's panel, src/editor/plugins). The dock is told by `install` */
export function setDockTab(id: string, tab: Omit<DockTab, 'id'> | null): void {
  const all = dockTabIndex() as Map<string, DockTab>;
  if (tab) all.set(id, { ...tab, id, Component: docked(id, tab.title, tab.icon, tab.Component) }); else all.delete(id);
}
