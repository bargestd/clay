/**
 * One-slot publish/subscribe for the last bridge build.
 *
 * Same shape and same reasoning as `roads/roadStats.ts`: the scene owns the
 * build (it owns the drape and the geometry), the panel wants to read the
 * result, and routing a render-loop-adjacent object through the editor's Zustand
 * store would put it into undo history and re-render every panel on every
 * rebuild.
 */
import { useSyncExternalStore } from 'react';
import type { BridgeBuildStats } from './bridgeMeshes';
import type { CrossingSite } from './gradeSeparation';

export interface BridgeReport {
  readonly stats: BridgeBuildStats;
  /** At-grade crossings that could be separated, refreshed with the build. */
  readonly crossings: readonly CrossingSite[];
}

let current: BridgeReport | null = null;
const listeners = new Set<() => void>();

export const publishBridgeReport = (report: BridgeReport): void => {
  current = report;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): BridgeReport | null => current;

export const useBridgeReport = (): BridgeReport | null =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
