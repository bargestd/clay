// A project's own roads laid off the page (src/roads/own/lay.ts): made with the first road, gone with the page.
import init, { plan } from '../wasm/roads/clay_roads.js';
import { layRoads } from '../roads/own/lay';
import type { OwnRoad } from '../roads/own/road';
import type { DrawnRoadsResult } from './drawnRoads';
import type { WorkerScope } from './protocol';

export interface LayAsk { roads: OwnRoad[]; wear: boolean; level: number }
export interface LayAnswer { result: DrawnRoadsResult | null; ms: number; message?: string }

const scope = self as unknown as WorkerScope, ready = init();
scope.onmessage = async (e: MessageEvent<LayAsk>) => {
  const transfer: Transferable[] = [];
  let a: LayAnswer;
  try { await ready; const t0 = performance.now(); a = { result: layRoads(e.data.roads, plan, e.data, transfer), ms: performance.now() - t0 }; }
  catch (x) { a = { result: null, ms: 0, message: x instanceof Error ? x.stack ?? x.message : String(x) }; }
  scope.postMessage(a, transfer);
};
