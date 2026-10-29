// The physics worker: one world on a fixed 120 Hz clock of its own (the crate, compiled to wasm), so the page only
// draws. Each tick it runs the steps due (slowed, held or single-stepped as the page asks), then hands the page the
// snapshot (shared memory when the page is cross-origin isolated, a transferred buffer otherwise), the events since
// the last tick, and, when items came or went, their descriptions.
//
// Cost: per tick one call into wasm for the steps and one copy of the snapshot's slots in use; per change of layout a
// pass over the item slots. Nothing is allocated per tick on the shared path.
import init, { Physics } from './wasm/engine_physics.js';
import { CTL, H, ITEM_REC, SLOTS, SNAP_HEAD, genOf, stateOf, unpackItem, type FromWorker, type ItemDesc, type ToWorker } from './protocol';

interface Scope { postMessage(m: FromWorker, t?: Transferable[]): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null }
const scope = self as unknown as Scope;
const post = (m: FromWorker, t: Transferable[] = []) => scope.postMessage(m, t);

const DT_MS = 1000 / 120;
/** steps a tick may take to catch up; beyond that the world runs slow rather than spiral */
const MAX_STEPS = 4;

let phys: Physics | null = null;
let memory: WebAssembly.Memory | null = null;
let ctl: Int32Array | null = null;
let slots: Float32Array[] = [];
const spare: ArrayBuffer[] = [];
let snapCap = 0;

let scale = 1, paused = false, pending = 0, acc = 0, last = 0;
let stepMs = 0, lastStats = 0;
/** each slot's generation as the page last heard it (-1: empty) */
let known = new Int16Array(0);
let layout = -1;

function view(ptr: number, len: number): Float32Array {
  return new Float32Array(memory!.buffer, ptr, len);
}

/** items that came or went since the page last heard: their descriptions, or their slots */
function syncItems(snap: Float32Array): void {
  const n = snap[H.slots];
  if (snap[H.layout] === layout && n <= known.length) return;
  layout = snap[H.layout];
  if (known.length < n) {
    const k = new Int16Array(Math.max(n, known.length * 2, 64)).fill(-1);
    k.set(known);
    known = k;
  }
  const added: ItemDesc[] = [], removed: number[] = [];
  for (let i = 0; i < known.length; i++) {
    const s = i < n ? snap[SNAP_HEAD + i * ITEM_REC] : 0;
    const alive = stateOf(s) !== 0, gen = genOf(s);
    if (alive && known[i] !== gen) {
      const len = phys!.describe(i);
      if (len > 0) added.push(unpackItem(i, view(phys!.out_ptr(), len).slice()));
      if (known[i] >= 0) removed.push(i);
      known[i] = gen;
    } else if (!alive && known[i] >= 0) {
      removed.push(i);
      known[i] = -1;
    }
  }
  if (added.length || removed.length) post({ type: 'items', added, removed });
}

function publish(): void {
  const p = phys!;
  const snap = view(p.snap_ptr(), p.snap_len());
  syncItems(snap);
  if (ctl) {
    const slot = (Atomics.load(ctl, 0) + 1) % SLOTS;
    Atomics.add(ctl, 1 + slot, 1); // odd: being written
    slots[slot].set(snap);
    Atomics.add(ctl, 1 + slot, 1);
    Atomics.store(ctl, 0, slot);
  } else {
    let buf = spare.pop();
    if (!buf || buf.byteLength < snap.length * 4) buf = new ArrayBuffer(snapCap * 4);
    new Float32Array(buf, 0, snap.length).set(snap);
    post({ type: 'snap', buf }, [buf]);
  }
  const n = p.events_len();
  if (n > 0) {
    post({ type: 'events', data: view(p.events_ptr(), n).slice() });
    p.clear_events();
  }
}

function tick(): void {
  if (!phys) return;
  const now = performance.now();
  const wall = Math.min(100, now - last);
  last = now;
  let n = 0;
  if (paused) {
    n = Math.min(pending, MAX_STEPS);
    pending -= n;
  } else {
    acc += wall * scale;
    n = Math.floor(acc / DT_MS);
    if (n > MAX_STEPS) { n = MAX_STEPS; acc = 0; } else acc -= n * DT_MS;
  }
  if (n > 0) {
    const t0 = performance.now();
    phys.step(n);
    stepMs += ((performance.now() - t0) / n - stepMs) * 0.05;
    publish();
  }
  if (now - lastStats > 250) {
    lastStats = now;
    const snap = view(phys.snap_ptr(), SNAP_HEAD);
    post({ type: 'stats', stepMs, steps: snap[H.steps], time: snap[H.time], items: snap[H.slots] });
  }
}

scope.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  try {
    switch (m.type) {
      case 'init': {
        const wasm = await init();
        memory = wasm.memory;
        phys = new Physics(m.maxItems);
        snapCap = phys.snap_cap();
        if (m.sab) {
          ctl = new Int32Array(m.sab, 0, CTL);
          slots = [];
          for (let k = 0; k < SLOTS; k++) slots.push(new Float32Array(m.sab, CTL * 4 + k * snapCap * 4, snapCap));
        }
        last = performance.now();
        setInterval(tick, 4);
        post({ type: 'ready', snapCap });
        break;
      }
      case 'call': {
        if (!phys) throw new Error('not ready');
        if (m.params) view(phys.params_ptr(), m.params.length).set(m.params);
        const fn = (phys as unknown as Record<string, (...a: number[]) => number | boolean | undefined>)[m.fn];
        if (typeof fn !== 'function') throw new Error(`no such call: ${m.fn}`);
        const value = fn.apply(phys, m.args) ?? 0;
        const outLen = m.out === -1 ? Number(value) : (m.out ?? 0);
        const out = outLen > 0 ? view(phys.out_ptr(), outLen).slice() : undefined;
        // (a change made while held shows at once)
        if (paused) publish();
        post({ type: 'reply', id: m.id, value, out });
        break;
      }
      case 'clock':
        scale = m.scale;
        paused = m.paused;
        break;
      case 'step':
        pending += m.n;
        break;
      case 'measure': {
        // (the clock's own figure is wall time: between steps the thread sleeps 8 ms and macOS lets its core clock
        // down or moves it to an efficiency core, so a light step reads 5 to 8 times its work; here the core is kept
        // busy for 30 ms first, then each step is timed back to back)
        if (!phys) throw new Error('not ready');
        const wake = performance.now() + 30;
        while (performance.now() < wake);
        const t = new Float64Array(Math.max(1, m.steps));
        for (let i = 0; i < t.length; i++) {
          const t0 = performance.now();
          phys.step(1);
          t[i] = performance.now() - t0;
        }
        publish();
        const mean = t.reduce((a, b) => a + b, 0) / t.length;
        t.sort();
        post({ type: 'reply', id: m.id, value: mean, out: new Float32Array([mean, t[t.length >> 1], t[Math.floor(t.length * 0.95)], t[t.length - 1]]) });
        break;
      }
      case 'snapBack':
        spare.push(m.buf);
        break;
    }
  } catch (err) {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
