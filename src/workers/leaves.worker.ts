// The fallen leaves' own worker: everything about them is worked out here, in wasm/accra-leaves (the leaf playground's
// crate, its `game` form): what lies under the plants that have leaves, what comes down, which of them the camera sees at
// which level, the sheets' heights, the leaves' pictures. The page (src/render/leaves.ts) sends a buffer with the camera
// and gets the same buffer back with lists ready for the GPU; nothing is allocated a frame on either side.
import type { LeafReply, LeafRequest } from '../render/leafWire';
import { BEDF, CARS_AT, F_HEAD, OUT } from '../render/leafWire';

interface Wasm {
  memory: WebAssembly.Memory;
  floats(n: number): number; ints(n: number): number; snap(n: number): number; halves(): number;
  start(cap: number, reach: number, air: number, far: number, slots: number, x0: number, z0: number, loose: number): void;
  beds(k: number, n: number, cx: number, cz: number): void;
  mesh(id: number, np: number, ni: number, ox: number, oy: number, oz: number): void; unmesh(id: number): void;
  corners(n: number): void; ground_changed(x0: number, z0: number, x1: number, z1: number): void; wet(w: number): void;
  street(n: number, a: number, s: number, ox: number, oz: number, ex: number, ez: number): number;
  step(dt: number, x: number, y: number, z: number, fpx: number, cars: number): void; game_cars(at: number, n: number, now: number): void;
  reply(room: number): number; reply_len(): number;
  list(which: number, r: number): number; len(which: number, r: number): number; info(): number; bounds(k: number): number;
  leaf_in(k: number): number; paint(sp: number): void; picture(sp: number, which: number): number; levels(sp: number, which: number): number; levels_len(): number; painted(): void;
}
const ready = fetch(new URL('../wasm/leaffall/accra_leaves.wasm', import.meta.url)).then((r) => r.arrayBuffer()).then((b) => WebAssembly.instantiate(b, {})).then((m) => m.instance.exports as unknown as Wasm);
/** Quality.leafTex: the pictures' finest levels the page leaves out, so they are not sent */
let skip = 0;
const post = (r: LeafReply, t: Transferable[] = []) => (self as unknown as Worker).postMessage(r, t);

function frame(w: Wasm, buf: ArrayBuffer): void {
  const f = new Float32Array(buf), u = new Uint32Array(buf), d = new Float64Array(buf, 0, 4);
  const [x, y, z, now] = d, dt = f[8], fpx = f[9], nv = u[10], ng = u[11];
  const t0 = performance.now();
  // (the street's vehicles are found near the eye in Rust, the game's own follow them)
  if (nv) new Float32Array(w.memory.buffer, w.snap(nv), nv * 12).set(f.subarray(CARS_AT + 16 * 8, CARS_AT + 16 * 8 + nv * 12));
  const room = w.floats(22 + 80 * 8);
  let n = nv ? w.street(nv, f[12], f[13], f[14], f[15], x, z) : 0;
  const s = new Float32Array(w.memory.buffer, room, 22 + 80 * 8);
  s.set(f.subarray(16, 16 + 22));
  if (ng) { s.set(f.subarray(CARS_AT, CARS_AT + ng * 8), 22 + n * 8); w.game_cars(22 + n * 8, ng, now); }
  n += ng;
  w.step(dt, x, y, z, fpx, n);
  const inf = new Float64Array(w.memory.buffer, w.info(), 12);
  d[0] = inf[0]; d[1] = inf[1];
  for (let i = 0; i < 12; i++) f[OUT.info + i] = inf[i];
  // the lists and the sheets' heights owed, put together in Rust (game.rs reply): eleven counts, then all of it, one copy
  const p = w.reply(u.length - F_HEAD), all = new Uint32Array(w.memory.buffer, p, w.reply_len());
  u.set(all.subarray(0, 11), OUT.rest);
  u.set(all.subarray(11), F_HEAD);
  f[OUT.ms] = performance.now() - t0;
  post({ type: 'frame', buf }, [buf]);
}

self.onmessage = (ev: MessageEvent<LeafRequest>) => {
  const m = ev.data;
  // (in order: a frame waits for the beds and meshes sent before it)
  void ready.then((w) => {
    switch (m.type) {
      case 'start':
        w.start(m.cap, m.reach, m.air, m.far, m.slots, m.x0, m.z0, m.loose ? 1 : 0); skip = m.tex;
        break;
      case 'halves': { const p = w.halves(), h = new Float32Array(w.memory.buffer, p, 128); h.set(m.half.subarray(0, 64)); h.set(m.halfW.subarray(0, 64), 64); break; }
      case 'beds': {
        const n = m.beds ? m.beds.length / BEDF : 0;
        if (m.beds) { const p = w.floats(m.beds.length); new Float32Array(w.memory.buffer, p, m.beds.length).set(m.beds); }
        w.beds(m.key, n, m.cx, m.cz);
        if (n) post({ type: 'bounds', key: m.key, box: new Float64Array(w.memory.buffer, w.bounds(m.key), 4).slice() });
        break;
      }
      case 'mesh': {
        const np = m.pos.length, ni = m.index?.length ?? 0, e = m.m;
        const a = w.floats(9 + np), b = w.ints(ni);
        const f = new Float32Array(w.memory.buffer, a, 9 + np);
        f[0] = e[0]; f[1] = e[1]; f[2] = e[2]; f[3] = e[4]; f[4] = e[5]; f[5] = e[6]; f[6] = e[8]; f[7] = e[9]; f[8] = e[10];
        f.set(m.pos, 9);
        if (m.index) new Uint32Array(w.memory.buffer, b, ni).set(m.index);
        w.mesh(m.id, np, ni, e[12], e[13], e[14]);
        break;
      }
      case 'unmesh': w.unmesh(m.id); break;
      case 'corners': new Float32Array(w.memory.buffer, w.floats(m.v.length), m.v.length).set(m.v); w.corners(m.v.length / 3); break;
      case 'ground': w.ground_changed(m.x0, m.z0, m.x1, m.z1); break;
      case 'wet': w.wet(m.wet); break;
      case 'paint': {
        const t0 = performance.now(), sp = w.leaf_in(m.k);
        w.paint(sp);
        const copy = (p: number, n: number) => new Uint8Array(w.memory.buffer, p, n).slice();
        // (their first level only where the page draws it: leaves.ts painted)
        const col = skip ? new Uint8Array(0) : copy(w.picture(sp, 0), 128 * 256 * 40), nrm = skip ? new Uint8Array(0) : copy(w.picture(sp, 1), 128 * 256 * 40), lit = skip ? new Uint8Array(0) : copy(w.picture(sp, 2), 512 * 512 * 12);
        const mips = [0, 1, 2].map((q) => { const p = w.levels(sp, q); return copy(p, w.levels_len()); });
        if (m.last) w.painted();
        post({ type: 'paint', k: m.k, gen: m.gen, pics: [col, nrm, lit], mips, ms: performance.now() - t0 }, [col, nrm, lit, ...mips].map((x) => x.buffer));
        break;
      }
      case 'frame': frame(w, m.buf); break;
    }
  }).catch((e: unknown) => post({ type: 'error', message: e instanceof Error ? e.message : String(e) }));
};
