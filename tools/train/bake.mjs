// Unit 002's models as they ship: made by wasm/accra-train, brought down by Kobina's remesher (remesh.mjs), written as two packs (wasm/accra-train/src/pack.rs reads them).
//   node tools/train/bake.mjs [--step=1] [--out=public/models/train/pesa]     -> <out>.bin (cars, bogies, desk and cab, shadow shells), <out>-saloon.bin
// Again after any change to the models' Rust (and `node tools/build-wasm.mjs train`), or the page draws the old ones. --step: every allowance times this, for the
// sheet of steps. `?pack=0` on the page draws the source itself.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { K, lighter, take } from './remesh.mjs';
const R = new URL('../../', import.meta.url), arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `=${d}`).split('=')[1];
/** how far off a face may be (mm), by level (near, next, then, last), before the step; and how much of 255 the stored light may be off at that */
export const ERR = { car: [1, 6, 20, 60], bogie: [1.5, 10, 40, 60], desk: [0.6, 6], saloon: [0.8, 8], shell: [16] }, LIGHT = 7;
const JOBS = [...[0, 1].flatMap((red) => [0, 1, 2, 3].map((l) => ['car', red, l])), ...[0, 1].flatMap((j) => [0, 1, 2, 3].map((l) => ['bogie', j, l])), ...[0, 1].map((l) => ['desk', 0, l]), ...[0, 1].map((red) => ['shell', red, 0]), ...[0, 1].flatMap((red) => [0, 1].map((l) => ['saloon', red, l]))];
let maker = null; const saloon = () => (maker ??= new K.SaloonMaker(new Uint8Array(readFileSync(new URL('public/textures/seats.bin', R)))));
const source = ([kind, red, l]) => (kind === 'car' ? K.pesa_car(!!red, l) : kind === 'bogie' ? [K.pesa_bogie(!!red, l)] : kind === 'desk' ? K.pesa_desk(l) : kind === 'shell' ? [K.pesa_shell(!!red)] : saloon().shell(!!red, l)).map(take);
if (!isMainThread) parentPort.on('message', (k) => { const job = JOBS[k], [kind, , l] = job; parentPort.postMessage({ k, m: source(job).map((m) => (m.i.length ? lighter(m, (ERR[kind][l] * workerData) / 1000, { light: kind === 'desk' || kind === 'saloon' ? LIGHT * Math.min(2, workerData) : 0 }) : { ...m, was: 0, kept: 0, bad: 0, held: 0 })) }); });
else {
  const step = +arg('step', 1), out = new URL(arg('out', 'public/models/train/pesa'), R).pathname, got = [], t0 = Date.now(); let next = 0;
  await Promise.all([0, 1, 2, 3].map(() => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: step }), go = () => { if (next < JOBS.length) w.postMessage(next++); else { w.terminate(); ok(); } }; w.on('message', ({ k, m }) => { got[k] = m; go(); }); w.on('error', no); go(); })));
  const pad = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b), u32 = (...v) => Buffer.from(Uint32Array.from(v).buffer), raw = (a) => pad(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  const pack = (ms, plain) => Buffer.concat([u32(ms.length), ...ms.flatMap((m) => {
    const nv = m.p.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; m.p.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); }); if (!nv) { lo.fill(0); hi.fill(0); }
    const s = lo.map((v, k) => Math.max(1e-6, (hi[k] - v) / 65535)), n = new Int8Array(nv * 3); for (let v = 0; v < nv; v++) for (let k = 0; k < 3; k++) n[v * 3 + k] = m.n[v * 4 + k];
    return [u32(nv, m.i.length), raw(Float32Array.from([...lo, ...s])), raw(Uint16Array.from(m.p, (v, k) => Math.round((v - lo[k % 3]) / s[k % 3]))), raw(n), raw(m.a), raw(nv < 65536 ? Uint16Array.from(m.i) : m.i)];
  }), u32(plain.length), ...plain.flatMap((b) => [u32(b.length), raw(b)])]);
  const is = (k) => JOBS.map((j, q) => [j, got[q]]).filter(([j]) => (j[0] === 'saloon') === k), S = saloon(); mkdirSync(dirname(out), { recursive: true });
  const a = pack(is(false).flatMap(([, m]) => m), []), b = pack(is(true).flatMap(([, m]) => m), [S.seat_light(0), S.seat_light(1), S.tops(), S.mask()]); writeFileSync(`${out}.bin`, a); writeFileSync(`${out}-saloon.bin`, b);
  let was = 0, now = 0; JOBS.forEach(([kind, red, l], k) => { const w = got[k].reduce((s, m) => s + m.was, 0), n = got[k].reduce((s, m) => s + m.i.length / 3, 0), bad = got[k].reduce((s, m) => s + m.bad, 0); was += w; now += n; console.log(`${kind} ${red} level ${l}: ${w} -> ${n} (${Math.round((100 * n) / w)}%) within ${ERR[kind][l] * step} mm${bad ? `, ${bad} pieces left` : ''}`); });
  console.log(`${was} -> ${now} triangles; ${(a.length / 1e6).toFixed(2)} + ${(b.length / 1e6).toFixed(2)} MB; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
