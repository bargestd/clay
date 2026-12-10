// The street paths' side of the street-life simulation (wasm/accra-sim edits.rs): the lane graph near a point as it now
// is, for the editor to draw (src/editor/modules/streetPaths.tsx), and the edits laid over the city's. The simulation's
// worker is src/npc/life.ts's; it attaches here once its lane graph is in. Edits set before that go in with its start
// (life.ts reads `initial`); without street life nothing answers (near gives null) and nothing else is touched.
//
// Cost (perf-gate): nothing a frame. An edit is one message and one apply in the worker (tens of ms there, measured in
// the worklog), sent at most every DEBOUNCE ms while a drag goes on; a look round is one message when the editor asks.
import type { SimRequest } from '../npc/layout';
import { decodeNear, encodePaths, isEmptyPaths, type NearPaths, type PathEdits } from './pathEdits';

let worker: Worker | null = null;
const asks = new Map<number, (out: Float32Array | null, lines?: Float32Array, ms?: number) => void>();
/** the worker's time for the last answer: the lane graph, its heights, the lines (ms) */
let workerParts: number[] = [];
const edits = new Map<number, (out: Float32Array, ms: number, rustMs: number) => void>();
let next = 1;
/** the edits as last set, encoded, and the version the worker has */
let current: Float32Array = new Float32Array(0);
let ver = 0, sentVer = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(ms: number, found: Float32Array, rustMs: number) => void>();
/** an edit's apply waits this long for the next (ms), so a drag sends a few, not one a mouse move */
const DEBOUNCE = 200;

function send(): void {
  timer = null;
  const w = worker;
  if (!w || sentVer === ver) return;
  sentVer = ver;
  const id = next++;
  edits.set(id, (out, ms, rustMs) => { for (const f of listeners) f(ms, out, rustMs); });
  w.postMessage({ type: 'pathsEdit', id, d: current.slice() } satisfies SimRequest);
}

export const simPaths = {
  /** the simulation's worker, once its lane graph is in (with the edits `initial` gave it) */
  attach(w: Worker, sent: boolean): void {
    worker = w;
    if (sent) sentVer = Math.max(sentVer, initialVer);
    if (sentVer !== ver) send();
  },
  get ready(): boolean { return worker !== null; },
  /** the worker's time for the last answer: the lane graph, its heights, the lines (ms) */
  get workerParts(): number[] { return workerParts; },
  /** the main thread's time to read the last answer (ms) */
  get decodeMs(): number { return decodeMs; },
  /** the edits for the simulation's start (src/npc/life.ts), or none */
  initial(): Float32Array | undefined {
    initialVer = ver;
    return current.length ? current.slice() : undefined;
  },
  answer(id: number, out: Float32Array | null, lines?: Float32Array, ms?: number, parts?: number[]): void {
    if (parts) workerParts = parts;
    asks.get(id)?.(out, lines, ms);
    asks.delete(id);
  },
  answerEdit(id: number, out: Float32Array, ms: number, rustMs: number): void {
    edits.get(id)?.(out, ms, rustMs);
    edits.delete(id);
  },
  /** told after each apply: its time in the worker (ms), per record what it found (-1: nothing), and the simulation's
   *  part of the time */
  onApplied(f: (ms: number, found: Float32Array, rustMs: number) => void): () => void {
    listeners.add(f);
    return () => listeners.delete(f);
  },
  /** the lane graph within `r` of (x, y), at most `max` sections, and the layers in `mask` (pathEdits.ts G); null
   *  without the simulation */
  near(x: number, y: number, r: number, max: number, mask = 0): Promise<NearPaths | null> {
    const w = worker;
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const id = next++;
      asks.set(id, (out) => { const t0 = performance.now(), n = out ? decodeNear(out) : null; decodeMs = performance.now() - t0; done(n); });
      w.postMessage({ type: 'pathsNear', id, x, y, r, max, mask } satisfies SimRequest);
    });
  },
  /** the lane graph near, as `near`, and the editor's lines made from it in the worker (wasm/accra-sim pathlines.rs:
   *  the rows picked in `sel`, the layers shown in `layers`); `ms` the worker's time for both. The worker keeps the
   *  answer for `lines`. Null without the simulation */
  look(x: number, y: number, r: number, max: number, mask: number, sel: Float32Array, layers: number): Promise<{ near: NearPaths; lines: Float32Array; ms: number } | null> {
    const w = worker;
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const id = next++;
      asks.set(id, (out, lines, ms) => done(out && lines ? { near: decodeNear(out), lines, ms: ms ?? 0 } : null));
      w.postMessage({ type: 'pathsNear', id, x, y, r, max, mask, lines: { sel, layers } } satisfies SimRequest);
    });
  },
  /** the editor's lines made again from the answer the worker last gave: `mode` 1 every line (a pick changed), 2 the
   *  stop lines alone (their lights now) */
  lines(sel: Float32Array, layers: number, mode: 1 | 2): Promise<{ lines: Float32Array; ms: number } | null> {
    const w = worker;
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const id = next++;
      asks.set(id, (_out, lines, ms) => done(lines ? { lines, ms: ms ?? 0 } : null));
      w.postMessage({ type: 'pathsLines', id, sel, layers, mode } satisfies SimRequest);
    });
  },
  /** the street paths' edits from now on (all of them); `now` skips the wait */
  set(p: PathEdits | undefined, now = false): void {
    const d = isEmptyPaths(p) ? new Float32Array(0) : encodePaths(p);
    if (d.length === current.length && d.every((v, i) => v === current[i] || (v !== v && current[i] !== current[i]))) return;
    current = d;
    ver++;
    if (timer) clearTimeout(timer);
    if (now) send(); else timer = setTimeout(send, DEBOUNCE);
  },
};
let initialVer = -1;
let decodeMs = 0;
