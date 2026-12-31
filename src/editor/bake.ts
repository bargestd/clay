// The road edits' bake, from the editor: which edits the packs already hold (public/data/v1/ways-baked.json, written
// by the roads stage), and on the dev server the bake itself (tools/vite.world.ts, /__bake: the roads stage and its road
// packs swapped live, then what follows from them, in the background). Asked about while the editor is open and a bake
// runs, every 3 s; nothing otherwise. The packs a bake swaps are told to onSwap's listeners (src/editor/reloadCanvas.tsx
// reloadPacks loads them again where they are), so an edit shows, and its ghost goes, without a reload.
import { useSyncExternalStore } from 'react';
import { DATA_ROOT } from '../data/manifest';
import type { NodeEdit, RoadEdit } from '../roads/types';
import type { BlockEdits } from '../data/worldEdits';
import { nodeEditKey, nodeKey } from '../roads/nodeEdits';
import { bakedEdit } from '../roads/cityLook';
import { platform } from '../platform';

/** a block's parts a bake carried, as world.json had them (null: none) */
export type CarriedParts = { [F in 'kerbs' | 'drains' | 'surfaces' | 'furniture' | 'walls' | 'gates' | 'drops']?: BlockEdits[F] | null };

/** packs a bake swapped live: road packs (with the road index and the baked list), or wall packs; with the edits keyed
 *  by index in them carried to their numbering (src/editor/carry.ts): each carried block's parts before and after, and
 *  how many edits were left for a look by hand */
export interface BakeSwap {
  seq: number; kind: 'roads' | 'walls'; packs: [number, number][]; at: number;
  edits?: { blocks: Record<string, { before: CarriedParts; after: CarriedParts }>; byHand: number };
}

export interface BakeState {
  running: boolean; stage: string; steps: string[]; step: number; startedAt: number; finishedAt: number;
  ok: boolean | null; error: string; tail: string[]; again: boolean; estimate: number;
  /** 'roads' until the round's road packs are live, then 'follow' (kits, plots, walls, lane graph); '' when idle */
  phase: '' | 'roads' | 'follow';
  /** when the roads should be live (ms since 1970; 0 once they are) */
  roadsBy: number;
  /** the server's last few swaps, counted since it started (at `boot`) */
  swaps: BakeSwap[]; seq: number; boot: number;
  /** what still has to follow the roads that are live */
  owed: string[];
}

/** a value as JSON with its keys in order, so two edits that say the same are the same string */
export const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);

/** an edit as the roads stage reads it (everything but its id, its note and its look, which is read at run time:
 *  src/roads/cityLook.ts bakedEdit): what decides whether the packs hold it (tools/vite.world.ts edKey); '' when nothing
 *  of it is baked */
export const bakeKey = (r: RoadEdit | Record<string, unknown>) => {
  const b = bakedEdit(r as Record<string, unknown>);
  if (!b) return '';
  const { id: _i, note: _n, ...rest } = b;
  return stable(rest);
};

let baked: Set<string> | null = null;
/** the node edits and the junctions' signals the packs hold */
let bakedNodes: Set<string> = new Set(), bakedSignals: Set<string> = new Set();
/** what each is about (an edit's id, a node's, a junction's), to tell the ones taken out since */
let bakedIds = { roads: new Set<string>(), nodes: new Set<string>(), signals: new Set<number>() };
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
    const d = (await fetch(`${DATA_ROOT}ways-baked.json`, { cache: 'no-store' }).then((r) => r.json())) as { roads?: RoadEdit[]; nodes?: NodeEdit[]; signals?: { node: number; off?: boolean }[];
      bridges?: Record<string, string> };
    bakedBridgeKeys = d.bridges ?? {};
    baked = new Set((d.roads ?? []).map(bakeKey));
    bakedNodes = new Set((d.nodes ?? []).map(nodeKey));
    bakedSignals = new Set((d.signals ?? []).map((g) => stable(g)));
    bakedIds = { roads: new Set((d.roads ?? []).filter((r) => bakeKey(r)).map((r) => r.id)), nodes: new Set((d.nodes ?? []).map(nodeEditKey)), signals: new Set((d.signals ?? []).map((g) => g.node)) };
  } catch { baked = new Set(); }
  bakedVersion++;
  tell();
  return baked;
}

/** the bridges drawn in the editor whose roads the packs have lifted (pipeline bridgepaths.py), as stable JSON by id */
let bakedBridgeKeys: Record<string, string> = {};
/** whether the drawn bridges (not the city's) differ from what the packs were baked with: Save starts a bake */
export function bridgesOwed(drawn: readonly { id: string; hidden?: boolean }[]): boolean {
  const now: Record<string, string> = {};
  for (const b of drawn) if (!b.hidden && !b.id.startsWith('city-')) now[b.id] = stable(b);
  return stable(now) !== stable(bakedBridgeKeys);
}

/** the list of what the packs hold read again (the editor's Reload) */
export function reloadBaked(): Promise<Set<string>> {
  baked = null;
  return loadBaked();
}

/** the dev server's bake as last heard */
export const currentBake = (): BakeState | null => state;

// the swaps heard of: the first answer only says where the count is (what it swapped before is in what this page
// loaded); a server started since counts from naught again
let seen: { boot: number; seq: number } | null = null;
const swapSubs = new Set<(s: BakeSwap) => void>();
export function onSwap(f: (s: BakeSwap) => void): () => void { swapSubs.add(f); return () => swapSubs.delete(f); }
function heard(s: BakeState | null): void {
  if (!s || s.seq === undefined) return;
  const from = !seen ? s.seq : seen.boot === s.boot ? seen.seq : 0;
  seen = { boot: s.boot, seq: s.seq };
  for (const w of s.swaps) if (w.seq > from) for (const f of swapSubs) f(w);
}

/** whether the packs hold this edit already */
export const isBaked = (e: RoadEdit) => { const k = bakeKey(e); return !k || !!baked?.has(k); };
/** whether the packs hold this node's edit, and this junction's signals as set */
export const isNodeBaked = (e: NodeEdit) => bakedNodes.has(nodeKey(e));
export const isSignalBaked = (g: { node: number; off?: boolean }) => bakedSignals.has(stable(g));
/** the edits the packs hold that are no longer there (taken out: the next bake puts the road back as built) */
export function bakedGone(roads: RoadEdit[], nodes: NodeEdit[], signals: { node: number }[]): number {
  const r = new Set(roads.filter((e) => bakeKey(e)).map((e) => e.id)), n = new Set(nodes.map(nodeEditKey)), g = new Set(signals.map((e) => e.node));
  let k = 0;
  for (const id of bakedIds.roads) if (!r.has(id)) k++;
  for (const id of bakedIds.nodes) if (!n.has(id)) k++;
  for (const id of bakedIds.signals) if (!g.has(id)) k++;
  return k;
}

/** the dev server's bake (null on a static build) */
export async function bakeStatus(): Promise<BakeState | null> {
  if (!(await platform()).can.bake) return null;
  let text = '';
  try {
    const r = await fetch('/__bake', { cache: 'no-store' });
    text = r.ok ? await r.text() : '';
  } catch { text = ''; }
  // (asked every 10 s while nothing runs: the same answer tells nobody)
  if (text === lastText && state) { if (state.running) poll(); return state; }
  lastText = text;
  state = text ? (JSON.parse(text) as BakeState) : null;
  heard(state);
  tell();
  if (state?.running) poll();
  return state;
}
let lastText = '';

/** start the bake (or queue one after the running one) */
export async function startBake(): Promise<BakeState | null> {
  if (!(await platform()).can.bake) return null;
  try {
    const r = await fetch('/__bake', { method: 'POST' });
    state = r.ok ? ((await r.json()) as BakeState) : null;
  } catch { state = null; }
  heard(state);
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

/** "about 4 min" (seconds) */
const minutes = (left: number) => left > 90 ? `about ${Math.round(left / 60)} min` : left > 0 ? 'about a minute' : 'moments';

/** "about 4 min left" */
export function minutesLeft(s: BakeState): string {
  const left = Math.max(0, s.estimate - (Date.now() - s.startedAt) / 1000);
  return left > 0 ? `${minutes(left)} left` : 'nearly done';
}

/** "about 3 min" until the roads are live */
export const minutesToRoads = (s: BakeState): string => minutes(Math.max(0, (s.roadsBy - Date.now()) / 1000));

/** what a bake's step does, for the Properties */
export const BAKE_STEP: Record<string, string> = {
  roads: 'the roads stage', roadpacks: 'the road packs', kits: 'the interchange kits', plots: 'the plots and walls', walls: 'the wall packs', traffic: 'the lane graph',
};
