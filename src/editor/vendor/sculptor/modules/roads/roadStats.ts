/**
 * A one-slot publish/subscribe for the last network build.
 *
 * The scene component builds the network (it owns the ground drape and the
 * geometry); the panel wants to *read* the result — counts, vertex budget, the
 * exportable graph. Routing that through the editor's Zustand store would put a
 * render-loop-adjacent object into undo history and force a re-render of every
 * panel on every rebuild, so it lives here instead: an external store the panel
 * subscribes to with `useSyncExternalStore`.
 */
import { useSyncExternalStore } from 'react';
import type { RoadBuildStats } from '../../../roads/three/roadMeshes';
import type { RoadGraph } from '../../../roads/three/network';
import type { LimitNote } from '../../../roads/furnitureLimits';

export interface RoadNetworkReport {
  readonly stats: RoadBuildStats;
  readonly graph: RoadGraph;
  readonly skipped: readonly { readonly entityId: string; readonly reason: string }[];
  /**
   * Generation caps that bit during the build. Surfaced next to the counts
   * because a clamped footway is otherwise indistinguishable from a short one.
   */
  readonly notes: readonly LimitNote[];
}

let current: RoadNetworkReport | null = null;
const listeners = new Set<() => void>();

export const publishRoadReport = (report: RoadNetworkReport): void => {
  current = report;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): RoadNetworkReport | null => current;

export const useRoadReport = (): RoadNetworkReport | null =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
