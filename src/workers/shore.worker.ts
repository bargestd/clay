// The shore's worker, all of it in Rust (wasm/accra-shore): the sand patches' map, drawn when the camera has moved on or a
// patch changed, never a frame's work; and what touches the ground (Quality.shorePrints), told over a port of its own by
// each worker that moves feet, hooves, paws or tyres (src/shore/touch.ts), and the prints they leave, handed to the page
// as they are made and again where the sand's window comes back over them (src/render/shore/sandWindow.ts). Asked through src/shore/client.ts.
import init, { Touches, TurfMap, Wrack, outlines } from '../wasm/shore/accra_shore.js';
import type { Deeps, PrintSheet, ShoreReply, ShoreRequest, SplashSheet } from '../shore/client';
import { TOUCH_BYTES } from '../shore/touch';
import { setClock, shoreNow } from '../shore/clock';

/** the marks kept: about 15 minutes of a person walking alone, a minute of a crowd round the camera */
const MARKS = 4096;
let memory: WebAssembly.Memory | null = null, touches: Touches | null = null, wrack: Wrack | null = null;
const ready = init().then((w) => { memory = w.memory; return new TurfMap(); });
/** one writer's lists: each copied in as it lies, and its buffer handed back */
const listen = (port: MessagePort): void => {
  port.onmessage = (e: MessageEvent<ArrayBuffer>) => void ready.then(() => {
    const t = (touches ??= new Touches(MARKS)), n = Math.min(new Uint32Array(e.data, 16, 1)[0] + 1, e.data.byteLength / TOUCH_BYTES), at = t.room(n);
    new Uint8Array(memory!.buffer, at, n * TOUCH_BYTES).set(new Uint8Array(e.data, 0, n * TOUCH_BYTES));
    t.take(shoreNow());
    port.postMessage(e.data, [e.data]);
    if (keep) { const k = t.fresh(); if (k) sheet(-1, 0, k, t.origin()); }
    if (splashes) splash(t);
  });
};
/** floats a print (prints.rs INST) */
const INST = 12;
let keep = false, splashes = false;
const spare: ArrayBuffer[] = [];
/** what Rust has just written of the prints, to the page */
const sheet = (layer: number, gen: number, n: number, o: ArrayLike<number>): void => {
  const len = n * INST, k = spare.findIndex((b) => b.byteLength >= len * 4), data = k >= 0 ? spare.splice(k, 1)[0] : new ArrayBuffer(Math.max(64, n) * INST * 4);
  if (n) new Float32Array(data).set(new Float32Array(memory!.buffer, touches!.sheet(), len));
  (self as unknown as Worker).postMessage({ type: 'sheet', layer, gen, n, still: layer < 0 ? 0 : touches!.theirs(), ox: o[0], oz: o[1], data } satisfies PrintSheet, [data]);
};
/** the water thrown up since the last time (splash.rs), to the page */
const splash = (t: Touches): void => {
  const n = t.splashed(), len = (n[0] + n[1] + n[2] + n[3] + n[4]) * INST;
  if (!len) return;
  const data = new Float32Array(memory!.buffer, t.splash_sheet(), len).slice().buffer, o = t.origin();
  (self as unknown as Worker).postMessage({ type: 'splash', n: [n[0], n[1], n[2], n[3], n[4]], zero: performance.timeOrigin, ox: o[0], oz: o[1], data } satisfies SplashSheet, [data]);
};
const post = (r: ShoreReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);
self.onmessage = (e: MessageEvent<ShoreRequest>) => {
  const m = e.data;
  void ready.then((map) => {
    if (m.type === 'sandset') { outlines(map, m.pts, m.start, m.sharp, m.slots, m.half); return; }
    if (m.type === 'wracks') { (wrack ??= new Wrack()).set(m.pts, m.start, m.lines, m.weights); return; }
    if (m.type === 'strewn') { const n = wrack?.near(m.x, m.z, m.reach, m.most) ?? 0, data = n ? new Float32Array(memory!.buffer, wrack!.sheet(), n).slice() : null; post({ id: m.id, data }, data ? [data.buffer] : []); return; }
    if (m.type === 'tracks') { post({ id: m.id, data: null, now: (touches ??= new Touches(MARKS)).tracks(m.pts, m.start, m.sets) }); return; }
    if (m.type === 'toucher') { listen(m.port); return; }
    if (m.type === 'prints') { (touches ??= new Touches(MARKS)).prints(m.most, m.life, m.squares, m.shapes); keep = true; return; }
    if (m.type === 'strips') { sheet(m.layer, m.gen, touches!.within(m.ox, m.oz, m.strips, shoreNow()), [m.ox, m.oz]); return; }
    if (m.type === 'sea') {
      const t = (touches ??= new Touches(MARKS)), at = t.sea_room(m.n);
      new Float32Array(memory!.buffer, at, m.n).set(new Float32Array(m.data));
      if (m.deeps) { const d = m.deeps, data = t.deeps(d.x, d.z, d.cell, d.side); (self as unknown as Worker).postMessage({ type: 'deeps', ...d, data } satisfies Deeps, [data.buffer]); }
      (self as unknown as Worker).postMessage({ type: 'washed', n: t.washed(shoreNow()), data: m.data }, [m.data]);
      return;
    }
    if (m.type === 'clock') { setClock(m.clock); return; }
    if (m.type === 'splashing') { (touches ??= new Touches(MARKS)).splashing(m.most, m.crowns, m.fine, m.stirs); splashes = true; return; }
    if (m.type === 'points') { (touches ??= new Touches(MARKS)).splash_points(m.list, shoreNow()); return; }
    if (m.type === 'spout') { touches?.spout(m.x, m.z, m.near, shoreNow()); if (touches) splash(touches); return; }
    if (m.type === 'dropped') { if (touches?.dropped(m.x, m.z, m.mass, m.speed, m.wide, shoreNow())) splash(touches); return; }
    if (m.type === 'spare') { if (spare.length < 4) spare.push(m.data); return; }
    if (m.type === 'forget') { if (m.ring) touches?.forget_in(m.ring); else touches?.forget(); return; }
    if (m.type === 'touched') { const data = touches?.since(m.from) ?? new Uint32Array(8); post({ id: m.id, data, told: touches?.told(), now: shoreNow() }, [data.buffer]); return; }
    const data = map.draw(m.x0, m.z0, m.s, m.n, m.band);
    post({ id: m.id, data }, [data.buffer]);
  }).catch((err: unknown) => post({ id: 'id' in m ? m.id : 0, data: null, error: err instanceof Error ? err.message : String(err) }));
};
