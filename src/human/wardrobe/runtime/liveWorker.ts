// The live cloth's worker (ADR-0043): an outfit's cloth (live.ts) kept off the page's thread and stepped a frame at a
// time as the page asks. The page sends the outfit at rest with the body it was fitted to, then the body and the
// skinned garments as they are posed, and a step each frame it draws; each step's reply is the render positions and
// normals of the garments this worker steps (`own`; the others null). The garments don't meet as they move, so the page
// shares an outfit's among a few of these, each making the whole outfit (its layers' clearances) and stepping its
// share. Messages run in the order sent.
//
// The cloth is stepped by its Rust port (wasm/accra-live through liveWasm.ts: live.ts's numbers to the bit; Kobina,
// 13 Dec 2026, "rust/wasm from TS is very important to me"), which also works out each garment's wrinkle field on
// the frame for the page (wrinkleField.ts's numbers, by clothrender.rs's code), so the page no longer does; a setup
// with `ts` steps live.ts itself, for the A/B (the playground's ?live=ts). Messages that come before the kernel is
// loaded wait for it, still in order.
import { LiveOutfit, type LiveAir, type LiveBodyMesh, type LiveCloth } from './live';
import { LiveGarmentWasm, LiveOutfitWasm, loadLive, type LiveSpecWasm } from './liveWasm';

export type LiveRequest =
  /** an outfit's cloth made anew (`serial` names it: a step for an older one is answered with nothing); `own` the
   *  garments this worker steps */
  | { type: 'setup'; serial: number; specs: (LiveSpecWasm | null)[]; body: LiveBodyMesh; own: number[]; ts?: boolean }
  /** the body posed (its topology the setup's), and each garment's skinned place now (null: unchanged); `snap`: the
   *  cloth put there still (the first pose after a setup: the cloth made at rest would be dragged to it) */
  | { type: 'pose'; body: { pos: Float32Array; nrm: Float32Array } | null; guides: (Float32Array | null)[]; snap?: boolean }
  /** back to the skinned garment, still */
  | { type: 'reset' }
  /** each garment's stiffness and weight now (null: as it is), the cloth moving on */
  | { type: 'tune'; cloth: (LiveCloth | null)[] }
  | { type: 'step'; serial: number; dt: number; air: LiveAir }
  /** the outfit let go: this worker kept as a spare for the next (Adam, 13 Dec 2026: liveCloth.ts spare) */
  | { type: 'drop' };

export type LiveReply =
  /** `carried`: each garment's carried points as render vertices (null: not simulated) */
  | { type: 'ready'; serial: number; ms: number; free: number; carried: (Uint32Array | null)[] }
  /** `ms`: its time a 60th of a second simulated; a garment's `wrinkle` its wrinkle field on the frame (3 a render
   *  vertex) and `wrinkleUvScale` its rest's, when its spec gave its UVs (the Rust's; not with `ts`) */
  | { type: 'frame'; serial: number; garments: ({ positions: Float32Array; normals: Float32Array; wrinkle?: Float32Array; wrinkleUvScale?: number } | null)[]; asleep: boolean; ms: number }
  | { type: 'error'; serial: number; message: string };

/** a frame's longest step: a slow frame is stepped in parts (the substeps are a 60th of a second's) */
const LONGEST = 1 / 50;

let outfit: LiveOutfit | LiveOutfitWasm | null = null;
let serial = 0;
let own: number[] = [];
let sizes: number[] = [];
const post = (r: LiveReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

// (the kernel loaded once a worker; what comes before waits, in order. Failing to load it, the cloth is stepped by
// live.ts: the same numbers, and said once)
let loaded = false;
let noKernel = false;
const held: LiveRequest[] = [];
loadLive().catch((e) => { noKernel = true; console.error('liveWorker: the Rust cloth did not load, live.ts steps it', e); })
  .finally(() => { loaded = true; for (const m of held.splice(0)) handle(m); });
self.onmessage = (ev: MessageEvent<LiveRequest>) => { if (loaded) handle(ev.data); else held.push(ev.data); };

function drop(): void {
  if (outfit instanceof LiveOutfitWasm) outfit.dispose();
  outfit = null;
}

function handle(m: LiveRequest): void {
  try {
    if (m.type === 'setup') {
      const t0 = performance.now();
      serial = m.serial;
      own = m.own;
      drop();
      outfit = m.ts || noKernel ? new LiveOutfit(m.specs, m.body) : new LiveOutfitWasm(m.specs, m.body);
      sizes = m.specs.map((s) => (s ? s.positions.length : 0));
      post({ type: 'ready', serial, ms: performance.now() - t0, free: own.reduce((a, i) => a + (outfit!.garments[i]?.freeCount ?? 0), 0), carried: outfit.garments.map((g) => g?.carriedRender() ?? null) });
    } else if (m.type === 'pose') {
      if (!outfit) return;
      if (m.body) outfit.setBody(m.body.pos, m.body.nrm);
      outfit.setGuides(m.guides);
      if (m.snap) outfit.reset();
    } else if (m.type === 'drop') { drop(); own = []; sizes = []; }
    else if (m.type === 'reset') outfit?.reset();
    else if (m.type === 'tune') outfit?.tune(m.cloth);
    else if (m.type === 'step') {
      if (!outfit || m.serial !== serial) { post({ type: 'frame', serial: m.serial, garments: [], asleep: true, ms: 0 }); return; }
      const t0 = performance.now(), parts = Math.min(3, Math.max(1, Math.ceil(m.dt / LONGEST - 1e-6)));
      // (each part a share of the move to the last pose)
      for (let k = 0; k < parts; k++) outfit.step(m.dt / parts, { ...m.air, time: m.air.time - (m.dt * (parts - 1 - k)) / parts }, own, k / parts, (k + 1) / parts);
      const out: Extract<LiveReply, { type: 'frame' }>['garments'] = outfit.garments.map(() => null), t: Transferable[] = [];
      for (const i of own) {
        const g = outfit.garments[i];
        if (!g) continue;
        const positions = new Float32Array(sizes[i]), normals = new Float32Array(sizes[i]);
        g.render(positions, normals);
        t.push(positions.buffer, normals.buffer);
        // (its wrinkle field on this frame, when its spec gave its UVs: the page's wrinkleOf takes it)
        const wrinkle = g instanceof LiveGarmentWasm ? new Float32Array(sizes[i]) : null, uvScale = wrinkle ? (g as LiveGarmentWasm).wrinkle(wrinkle) : null;
        if (wrinkle && uvScale !== null) { out[i] = { positions, normals, wrinkle, wrinkleUvScale: uvScale }; t.push(wrinkle.buffer); }
        else out[i] = { positions, normals };
      }
      post({ type: 'frame', serial, garments: out, asleep: outfit.asleepOf(own), ms: (performance.now() - t0) / Math.max(1, m.dt * 60) }, t);
    }
  } catch (e) {
    post({ type: 'error', serial: m.type === 'setup' || m.type === 'step' ? m.serial : serial, message: e instanceof Error ? e.message : String(e) });
  }
}
