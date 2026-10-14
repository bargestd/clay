/**
 * The live dock layout: `dockZones.ts`'s pure model, plus persistence and the
 * sizes the shell reads.
 *
 * Every mutator here is a thin wrapper over a pure function, and each one bails
 * out when that function hands back the object it was given. That is not a
 * micro-optimisation — it is the contract `dockLayout.ts` already keeps and the
 * reason this editor is still usable: a zustand `set` with a fresh object
 * re-renders every panel *and* the WebGL canvas behind them, and a drag that
 * publishes one per pointer move has already taken this app down once.
 *
 * Widths stay in `dockLayout.ts`. The side columns are still two columns with
 * the same limits and the same drag, so that store's 40 tests keep their
 * meaning; nothing was gained by moving them and the migration risk was real.
 */
import { create } from 'zustand';
import { browserPreferenceStore } from './preferences';
import {
  clampBottomHeight,
  clampBottomSplit,
  DEFAULT_BOTTOM_STRIP,
  loadBottomStrip,
  loadDockZones,
  minimiseZone,
  moveTab,
  reconcileZones,
  restoreZone,
  revealTab,
  saveBottomStrip,
  saveDockZones,
  selectTab,
  toggleTab,
  toggleZone,
  zonesFromHomes,
  type BottomStrip,
  type DockZone,
  type DockZones,
} from './dockZones';

/** Resolved once: the availability probe is not worth repeating per action. */
const preferenceStore = browserPreferenceStore();

export interface DockZonesState {
  readonly zones: DockZones;
  readonly bottom: BottomStrip;
  /**
   * Teach the store which tabs exist. Called once, after the module registry is
   * populated — the layout cannot be reconciled before then, because "which tabs
   * exist" is exactly what reconciliation needs.
   */
  install: (tabIds: readonly string[], home: (tabId: string) => DockZone) => void;
  selectTab: (zone: DockZone, tabId: string) => void;
  toggleTab: (zone: DockZone, tabId: string) => void;
  toggleZone: (zone: DockZone) => void;
  minimiseZone: (zone: DockZone) => void;
  restoreZone: (zone: DockZone) => void;
  moveTab: (tabId: string, toZone: DockZone, toIndex?: number) => void;
  /** Bring a panel on screen wherever it lives — what activating a tool does. */
  revealTab: (tabId: string) => void;
  setBottomHeight: (height: number, room?: number) => void;
  setBottomSplit: (split: number, width?: number) => void;
}

/**
 * Empty until `install` runs.
 *
 * Deliberately not "the default layout": building that needs the registry, and
 * a store initialiser that reaches into a registry which may not be populated
 * yet is how you get a layout with no tabs in it and no way to tell why.
 */
const INITIAL_ZONES: DockZones = zonesFromHomes([], () => 'right.top' as DockZone);

export const useDockZones = create<DockZonesState>((set, get) => {
  /** Publish and persist, but only when the pure function actually moved. */
  const commit = (zones: DockZones) => {
    if (zones === get().zones) return;
    saveDockZones(preferenceStore, zones);
    set({ zones });
  };

  return {
    zones: INITIAL_ZONES,
    bottom: loadBottomStrip(preferenceStore),

    install: (tabIds, home) => {
      // A stored layout is authority on *arrangement*; the registry is authority
      // on *existence*. Reconciling one against the other is what stops a
      // preference written by an older build from hiding a new panel forever.
      const stored = loadDockZones(preferenceStore);
      const zones = stored === null
        ? zonesFromHomes(tabIds, home)
        : reconcileZones(stored, tabIds, home);
      set({ zones });
    },

    selectTab: (zone, tabId) => commit(selectTab(get().zones, zone, tabId)),
    toggleTab: (zone, tabId) => commit(toggleTab(get().zones, zone, tabId)),
    toggleZone: (zone) => commit(toggleZone(get().zones, zone)),
    minimiseZone: (zone) => commit(minimiseZone(get().zones, zone)),
    restoreZone: (zone) => commit(restoreZone(get().zones, zone)),
    moveTab: (tabId, toZone, toIndex) => commit(moveTab(get().zones, tabId, toZone, toIndex)),
    revealTab: (tabId) => commit(revealTab(get().zones, tabId)),

    setBottomHeight: (height, room) => {
      const current = get().bottom;
      const next = clampBottomHeight(height, room);
      if (current.height === next) return;
      const bottom = { ...current, height: next };
      saveBottomStrip(preferenceStore, bottom);
      set({ bottom });
    },

    setBottomSplit: (split, width) => {
      const current = get().bottom;
      const next = clampBottomSplit(split, width);
      if (current.split === next) return;
      const bottom = { ...current, split: next };
      saveBottomStrip(preferenceStore, bottom);
      set({ bottom });
    },
  };
});

/** Non-React entry point, for the global hotkeys in `bootstrap.ts`. */
export function toggleDockZone(zone: DockZone): void {
  useDockZones.getState().toggleZone(zone);
}

/** Non-React entry point, for the tool → panel link. */
export function revealDockTab(tabId: string): void {
  useDockZones.getState().revealTab(tabId);
}

export { DEFAULT_BOTTOM_STRIP };
