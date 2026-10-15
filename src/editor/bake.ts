// The road edits' bake, from the editor: which edits the packs already hold (public/data/v1/ways-baked.json, written
// by the roads stage), and on the dev server the bake itself (tools/vite.world.ts, /__bake: the roads stage and what
// follows from it, in the background, then the road packs swapped). Asked about while the editor is open and a bake
// runs, every 3 s; nothing otherwise.
import { useSyncExternalStore } from 'react';
import { DATA_ROOT } from '../data/manifest';
import type { RoadEdit } from '../roads/types';

export interface BakeState {
  running: boolean; stage: string; steps: string[]; step: number; startedAt: number; finishedAt: number;
  ok: boolean | null; error: string; tail: string[]; again: boolean; estimate: number;
}

/** an edit as the roads stage reads it: what decides whether the packs hold it (tools/vite.world.ts edKey) */
export const bakeKey = (r: RoadEdit | Record<string, unknown>) =>
  JSON.stringify(['way', 't0', 't1', 'width', 'lanes', 'surface', 'hidden', 'line'].map((k) => (r as Record<string, unknown>)[k] ?? null));

let baked: Set<string> | null = null;
/** counts the reads of the baked list (what listeners compare) */
export let bakedVersion = 0;
let state: BakeState | null = null;
/** the bake this page started or found running ended (a reload shows its edits) */
let finished = false;
const subs = new Set<() => void>();
const tell = () => { snap = { baked, state, finished }; for (const f of subs) f(); };
let snap: { baked: Set<string> | null; state: BakeState | null; finished: boolean } = { baked, state, finished };

/** the edits the packs hold, read once (and again after a bake) */
export async function loadBaked(): Promise<Set<string>> {
  if (baked) return baked;
  try {
    const d = (await fetch(`${DATA_ROOT}ways-baked.json`, { cache: 'no-store' }).then((r) => r.json())) as { roads?: RoadEdit[] };
    baked = new Set((d.roads ?? []).map(bakeKey));
  } catch { baked = new Set(); }
  bakedVersion++;
  tell();
  return baked;
}

/** the dev server's bake as last heard */
export const currentBake = (): BakeState | null => state;

/** whether the packs hold this edit already */
export const isBaked = (e: RoadEdit) => !!baked?.has(bakeKey(e));

/** the dev server's bake (null on a static build) */
export async function bakeStatus(): Promise<BakeState | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const r = await fetch('/__bake', { cache: 'no-store' });
    state = r.ok ? ((await r.json()) as BakeState) : null;
  } catch { state = null; }
  tell();
  if (state?.running) poll();
  return state;
}

/** start the bake (or queue one after the running one) */
export async function startBake(): Promise<BakeState | null> {
  if (!import.meta.env.DEV) return null;
  try {
    const r = await fetch('/__bake', { method: 'POST' });
    state = r.ok ? ((await r.json()) as BakeState) : null;
  } catch { state = null; }
  finished = false;
  tell();
  poll();
  return state;
}

let timer = 0;
function poll(): void {
  if (timer) return;
  timer = window.setTimeout(async () => {
    timer = 0;
    const was = state?.running;
    await bakeStatus();
    if (was && state && !state.running) {
      finished = true;
      baked = null;
      await loadBaked();
    }
  }, 3000);
}

/** the bake's state for React */
export function useBake(): { baked: Set<string> | null; state: BakeState | null; finished: boolean } {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap);
}

export function onBake(f: () => void): () => void { subs.add(f); return () => subs.delete(f); }

/** "4 min" */
export function minutesLeft(s: BakeState): string {
  const left = Math.max(0, s.estimate - (Date.now() - s.startedAt) / 1000);
  return left > 90 ? `about ${Math.round(left / 60)} min left` : left > 0 ? 'about a minute left' : 'nearly done';
}
