// accra-human's SIMD paths proved bit for bit (Adam at scale, plan item 4, 14 Dec 2026): recorded body-worker requests
// (a JSONL of every message the street-life page posted to its body workers, each with its worker: the finish port's
// recorder) replayed in Node through src/human/worker.ts as it is, one thread a recorded worker, on a build of the crate
// named by --pkg (wasm-bindgen's output folder: the checkout's src/wasm/human when none). Every Human.pose and
// Human.prepare_pose runs twice, the SIMD paths off and on (set_simd), the order swapped each call, and every float
// they leave is compared bit for bit: a pose's positions, normals and bones and its hash (which covers the tangents);
// a preparation's answer and, on a build with the `simdproof` feature (api_simd.rs), every corrective shape's indices
// and offsets. The same runs time both ways. A build with `simdbreak` too (simd.rs: two sums taken in another order)
// must show differences: that the harness sees one.
//   node --no-turbo-fast-api-calls tools/human/scale/simdproof.mjs --rec=<rec.jsonl> [--pkg=<dir>] [--workers=0,1,2,3]
//        [--stride=1] [--limit=n] [--pose-only] [--out=<file.json>]
// The clothes workers' blend is proved by clothesmem.mjs's replay: --simd=0 --save=off, then --against=off.
import { isMainThread, Worker, workerData, parentPort } from 'node:worker_threads';
import { registerHooks } from 'node:module';
import { createReadStream, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = new URL('../../../', import.meta.url).pathname;

if (isMainThread) {
  const argv = process.argv.slice(2);
  const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const rec = opt('rec', ''), pkg = opt('pkg', ''), ws = opt('workers', '0,1,2,3').split(',').map(Number);
  if (!rec) throw new Error('--rec=<rec.jsonl> is needed');
  const stride = Number(opt('stride', '1')), limit = Number(opt('limit', 'Infinity')), poseOnly = argv.includes('--pose-only');
  const res = await Promise.all(ws.map((w) => new Promise((ok, no) => {
    const t = new Worker(fileURLToPath(import.meta.url), { workerData: { w, rec, pkg, stride, limit, poseOnly }, resourceLimits: { maxOldGenerationSizeMb: 8192 } });
    t.on('message', (m) => { if (m.progress) console.log(JSON.stringify(m.progress)); if (m.done) ok(m.done); });
    t.on('error', no);
    t.on('exit', (c) => { if (c) no(new Error(`worker ${w} exited ${c}`)); });
  })));
  const sum = { pkg: pkg || 'src/wasm/human', poses: 0, prepares: 0, differ: 0, floats: 0, byMode: {}, ms: { pose: [0, 0], prepare: [0, 0] }, msByMode: {}, firstDiffs: [], errors: [], shapesCompared: false };
  for (const s of res) {
    sum.poses += s.poses; sum.prepares += s.prepares; sum.differ += s.differ; sum.floats += s.floats; sum.shapesCompared ||= s.shapesCompared;
    for (const [k, v] of Object.entries(s.byMode)) sum.byMode[k] = (sum.byMode[k] ?? 0) + v;
    for (const [k, v] of Object.entries(s.msByMode)) { sum.msByMode[k] ??= [0, 0]; sum.msByMode[k][0] += v[0]; sum.msByMode[k][1] += v[1]; }
    for (const k of ['pose', 'prepare']) for (const i of [0, 1]) sum.ms[k][i] += s.ms[k][i];
    sum.firstDiffs.push(...s.firstDiffs.map((d) => ({ w: s.w, ...d })));
    sum.errors.push(...s.errors.map((e) => `w${s.w}: ${e}`));
    console.log(`worker ${s.w}: ${s.poses} poses, ${s.prepares} preparations in ${s.seconds.toFixed(0)} s, ${s.differ} differ; requests ${JSON.stringify(s.requests)}`);
  }
  const each = (ms, n, d) => ms.map((x) => +(x / Math.max(1, n)).toFixed(d));
  sum.msEach = { pose: each(sum.ms.pose, sum.poses, 3), prepare: each(sum.ms.prepare, sum.prepares, 2) };
  sum.msEachByMode = Object.fromEntries(Object.entries(sum.msByMode).map(([k, v]) => [k, each(v, sum.byMode[k], 3)]));
  if (opt('out', '')) writeFileSync(opt('out', ''), JSON.stringify(sum, null, 1));
  console.log(JSON.stringify({ poses: sum.poses, prepares: sum.prepares, shapesCompared: sum.shapesCompared, floats: sum.floats, differ: sum.differ, byMode: sum.byMode,
    'ms each [off, on]': { ...sum.msEach, byMode: sum.msEachByMode }, firstDiffs: sum.firstDiffs.slice(0, 4), errors: sum.errors.slice(0, 4) }, null, 1));
  process.exit(sum.errors.length ? 2 : 0);
}

// ---- a recorded body worker, replayed (one thread) ----
const { w, rec, pkg, stride = 1, limit = Infinity, poseOnly = false } = workerData;
await import(ROOT + 'tools/human/ts_hooks.mjs');
if (pkg) registerHooks({
  // (the checkout's src/wasm/human/accra_human.js resolved to the build under proof)
  resolve(specifier, context, next) {
    const r = next(specifier, context);
    const m = /\/src\/wasm\/human\/accra_human\.js(\?.*)?$/.exec(r.url);
    return m ? { ...r, url: pathToFileURL(`${pkg}/accra_human.js`).href + (m[1] ?? '') } : r;
  },
});
const netFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.protocol !== 'file:') return netFetch(input, init);
  // (the worker starts from simdPick.ts's URL, the checkout's module: the build under proof's instead, with its glue)
  const own = pkg && /\/src\/wasm\/human(-scalar)?\/accra_human_bg\.wasm$/.test(url.pathname);
  try {
    const bytes = await readFile(own ? `${pkg}/accra_human_bg.wasm` : fileURLToPath(url));
    return new Response(bytes, { headers: { 'Content-Type': url.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
  } catch { return new Response(null, { status: 404 }); }
};
globalThis.self = globalThis;
let answer = null;
globalThis.postMessage = (m) => { const a = answer; answer = null; a?.(m); };
const R = await import(pathToFileURL(ROOT + 'src/wasm/human/accra_human.js').href);
if (typeof R.set_simd !== 'function') throw new Error('this build has no set_simd: not a SIMD build of accra-human');
const st = { w, poses: 0, prepares: 0, differ: 0, firstDiffs: [], ms: { pose: [0, 0], prepare: [0, 0] }, byMode: {}, msByMode: {}, floats: 0, requests: {}, errors: [], shapesCompared: false };
let mem = null, bonesLen = 0;
const bytesOf = (ptr, n) => new Float32Array(mem.buffer, ptr, n).slice();
const firstAt = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (!Object.is(a[i], b[i])) return [i, a[i], b[i]]; return [a.length === b.length ? -1 : 'length']; };
const sameBits = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const H = R.Human.prototype, pose0 = H.pose, prep0 = H.prepare_pose;
let calls = 0;
H.pose = function (street, mode) {
  const n = this.vertex_count(), out = [];
  for (const on of (calls++ & 1) ? [true, false] : [false, true]) {
    R.set_simd(on);
    const t0 = performance.now();
    const h = pose0.call(this, street, mode);
    const dt = performance.now() - t0;
    st.ms.pose[on ? 1 : 0] += dt;
    (st.msByMode[mode] ??= [0, 0])[on ? 1 : 0] += dt;
    out.push({ on, h, pos: bytesOf(this.posed_position_ptr(), 3 * n), nrm: bytesOf(this.posed_normal_ptr(), 3 * n), bones: bytesOf(this.pose_bones_ptr(), bonesLen) });
  }
  R.set_simd(true);
  st.poses++;
  st.byMode[mode] = (st.byMode[mode] ?? 0) + 1;
  const [a, b] = out[0].on ? [out[1], out[0]] : out;
  st.floats += a.pos.length + a.nrm.length + a.bones.length + 1;
  const bad = [];
  if (a.h !== b.h) bad.push(['hash', a.h, b.h]);
  for (const k of ['pos', 'nrm', 'bones']) if (!sameBits(a[k], b[k])) bad.push([k, firstAt(a[k], b[k])]);
  if (bad.length) { st.differ++; if (st.firstDiffs.length < 10) st.firstDiffs.push({ pose: st.poses, mode, bad }); }
  return b.h;
};
H.prepare_pose = function () {
  if (poseOnly) return prep0.call(this);
  const out = [], bits = typeof this.shapes_bits === 'function';
  st.shapesCompared ||= bits;
  for (const on of (calls++ & 1) ? [true, false] : [false, true]) {
    R.set_simd(on);
    const t0 = performance.now();
    const j = prep0.call(this);
    st.ms.prepare[on ? 1 : 0] += performance.now() - t0;
    out.push({ on, j, bits: bits ? this.shapes_bits() : new Uint32Array(0) });
  }
  R.set_simd(true);
  st.prepares++;
  const [a, b] = out[0].on ? [out[1], out[0]] : out;
  st.floats += a.bits.length;
  if (a.j !== b.j || !sameBits(a.bits, b.bits)) { st.differ++; if (st.firstDiffs.length < 10) st.firstDiffs.push({ prepare: st.prepares, answers: a.j === b.j ? 'same' : [a.j, b.j], at: firstAt(a.bits, b.bits) }); }
  return b.j;
};
await import(pathToFileURL(ROOT + 'src/human/worker.ts').href);
const dec = (x) => {
  if (Array.isArray(x)) return x.map(dec);
  if (x && typeof x === 'object') {
    if (x.__t) { const b = Buffer.from(x.b64, 'base64'); return new globalThis[x.__t](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dec(v)]));
  }
  return x;
};
const ask = (m) => new Promise((res) => { answer = res; globalThis.onmessage({ data: m }); });
const prefix = `{"w":${w},`;
let n = 0, poseSeen = 0;
const T0 = performance.now();
for await (const line of createInterface({ input: createReadStream(rec), crlfDelay: Infinity })) {
  if (!line.startsWith(prefix)) continue;
  if (line.startsWith(`${prefix}"m":{"type":"pose"`)) { if (++poseSeen % stride !== 0 || st.poses >= limit) continue; }
  const m = dec(JSON.parse(line).m);
  if (m.type === 'load') m.url = pathToFileURL(ROOT + 'public' + new URL(m.url).pathname).href;
  st.requests[m.type] = (st.requests[m.type] ?? 0) + 1;
  // (the module's memory: init again hands back the instance worker.ts made)
  if (!mem && m.type !== 'load') { mem = (await R.default()).memory; bonesLen = 12 * 163; }
  const r = await ask(m);
  if (r?.type === 'error') st.errors.push(`${m.type}: ${r.message}`.slice(0, 300));
  if (++n % 2000 === 0) parentPort.postMessage({ progress: { w, n, poses: st.poses, prepares: st.prepares, differ: st.differ, s: ((performance.now() - T0) / 1000).toFixed(0) } });
}
st.seconds = (performance.now() - T0) / 1000;
parentPort.postMessage({ done: st });
