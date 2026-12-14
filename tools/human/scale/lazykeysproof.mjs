// The body's correctives made lazily, proved bit for bit (Adam at scale, 14 Dec 2026; src/human/lazyKeys.ts). Recorded
// body-worker requests (a JSONL of every message the street-life page posted to its body workers, each with its worker:
// the finish port's recorder) are replayed in Node through src/human/worker.ts as it is, twice a recorded worker, each
// in its own thread: once with the correctives made by every prepare (prepare_pose, `?lazykeys=0`) and once with the
// rig alone and the correctives made by the first corrected pose (prepare_rig, the default). Every reply the worker
// posts is reduced to a digest of all it carries but its timings (`ms`, `prepareMs`, `levelsMs`), each typed array by
// its bytes, and the two ways' digests compared reply by reply. On a build with the `simdproof` feature (api_simd.rs's
// shapes_bits), the corrective shapes themselves are compared too, read at the first corrected pose after each
// prepare: every shape's indices and offsets, bit for bit. Nothing is timed (Kobina, 14 Dec 2026: timing runs go through
// the main Adam session's measuring queue).
//   node --no-turbo-fast-api-calls tools/human/scale/lazykeysproof.mjs --rec=<rec.jsonl> [--pkg=<dir>]
//        [--workers=0,1,2,3] [--stride=1] [--limit=n] [--par=2] [--mix=n] [--out=<file.json>] [--break]
// --pkg: wasm-bindgen's output folder of the build under proof (the checkout's src/wasm/human when none). --break: the
// lazy way's first corrected pose after each prepare moved 0.1 mm at the hips, to show the proof sees a difference.
// --mix=n: before every nth recorded pose, the same person's `streetRest` and a `bones` at the pose's DNA and street,
// as the ladder has asked them since the recordings were made (13 Dec): the first prepares the body anew, the second
// reads the rig alone, so a corrected pose after must make the shapes again.
import { isMainThread, Worker, workerData, parentPort } from 'node:worker_threads';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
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
  const stride = Number(opt('stride', '1')), limit = Number(opt('limit', 'Infinity')), par = Number(opt('par', '2')), brk = argv.includes('--break');
  const mix = Number(opt('mix', '0'));
  const jobs = ws.flatMap((w) => ['eager', 'lazy'].map((way) => ({ w, way })));
  const done = new Map();
  const run = ({ w, way }) => new Promise((ok, no) => {
    const t = new Worker(fileURLToPath(import.meta.url), { workerData: { w, way, rec, pkg, stride, limit, brk, mix }, resourceLimits: { maxOldGenerationSizeMb: 8192 } });
    t.on('message', (m) => { if (m.progress) console.log(JSON.stringify(m.progress)); if (m.done) { done.set(`${w}:${way}`, m.done); ok(); } });
    t.on('error', no);
    t.on('exit', (c) => { if (c) no(new Error(`worker ${w} (${way}) exited ${c}`)); });
  });
  // (`par` threads at once: each holds a Human and its pack)
  const queue = jobs.slice();
  await Promise.all(Array.from({ length: Math.min(par, jobs.length) }, async () => { for (let j; (j = queue.shift()); ) await run(j); }));
  const sum = { rec, pkg: pkg || 'src/wasm/human', replies: 0, differ: 0, byType: {}, shapeSets: 0, shapeDiffer: 0, shapesCompared: false, corrected: 0, firstDiffs: [], errors: [] };
  for (const w of ws) {
    const a = done.get(`${w}:eager`), b = done.get(`${w}:lazy`);
    sum.errors.push(...a.errors.map((e) => `w${w} eager: ${e}`), ...b.errors.map((e) => `w${w} lazy: ${e}`));
    if (a.replies.length !== b.replies.length) sum.errors.push(`w${w}: ${a.replies.length} replies eager, ${b.replies.length} lazy`);
    let differ = 0;
    for (let i = 0; i < Math.min(a.replies.length, b.replies.length); i++) {
      const [ta, da] = a.replies[i], [, db] = b.replies[i];
      sum.replies++;
      sum.byType[ta] = (sum.byType[ta] ?? 0) + 1;
      if (da !== db) {
        differ++;
        if (sum.firstDiffs.length < 10) {
          const fa = a.fields[i] ?? {}, fb = b.fields[i] ?? {};
          sum.firstDiffs.push({ w, reply: i, type: ta, fields: Object.keys({ ...fa, ...fb }).filter((k) => fa[k] !== fb[k]) });
        }
      }
    }
    sum.differ += differ;
    sum.corrected += b.corrected;
    sum.shapesCompared ||= a.shapesCompared && b.shapesCompared;
    if (a.shapes.length !== b.shapes.length) sum.errors.push(`w${w}: ${a.shapes.length} shape sets eager, ${b.shapes.length} lazy`);
    for (let i = 0; i < Math.min(a.shapes.length, b.shapes.length); i++) {
      sum.shapeSets++;
      if (a.shapes[i] !== b.shapes[i]) { sum.shapeDiffer++; if (sum.firstDiffs.length < 10) sum.firstDiffs.push({ w, shapeSet: i }); }
    }
    console.log(`worker ${w}: ${a.replies.length} replies, ${differ} differ; ${a.shapes.length} shape sets; requests ${JSON.stringify(a.requests)}`);
  }
  if (opt('out', '')) writeFileSync(opt('out', ''), JSON.stringify(sum, null, 1));
  console.log(JSON.stringify(sum, null, 1));
  process.exit(sum.errors.length ? 2 : sum.differ || sum.shapeDiffer ? 1 : 0);
}

// ---- a recorded body worker, replayed one way (one thread) ----
const { w, way, rec, pkg, stride = 1, limit = Infinity, brk = false, mix = 0 } = workerData;
globalThis.__lazyKeys = way === 'lazy';
await import(ROOT + 'tools/human/ts_hooks.mjs');
registerHooks({
  resolve(specifier, context, next) {
    const r = next(specifier, context);
    // (the page's ?lazykeys, which a worker asks for on a BroadcastChannel, given here by the way under proof)
    if (/\/src\/human\/lazyKeys\.ts$/.test(r.url)) return { url: 'data:text/javascript,export const lazyKeysOn = () => globalThis.__lazyKeys;', format: 'module', shortCircuit: true };
    // (the checkout's src/wasm/human/accra_human.js resolved to the build under proof)
    const m = pkg && /\/src\/wasm\/human\/accra_human\.js(\?.*)?$/.exec(r.url);
    return m ? { ...r, url: pathToFileURL(`${pkg}/accra_human.js`).href + (m[1] ?? '') } : r;
  },
});
const netFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.protocol !== 'file:') return netFetch(input, init);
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
if (typeof R.Human.prototype.prepare_rig !== 'function') throw new Error('this build has no prepare_rig');
const st = { w, way, replies: [], fields: {}, shapes: [], shapesCompared: false, corrected: 0, requests: {}, errors: [] };
const H = R.Human.prototype, pose0 = H.pose, rig0 = H.prepare_rig, prep0 = H.prepare_pose;
const SKIP = new Set(['ms', 'prepareMs', 'levelsMs', 'id']);
let fresh = false;
H.prepare_rig = function () { fresh = true; return rig0.call(this); };
H.prepare_pose = function () { fresh = true; return prep0.call(this); };
H.pose = function (street, mode) {
  if (mode === 2) st.corrected++;
  // (--break: the lazy way's first corrected pose after each prepare moved 0.1 mm along x at the hips)
  const s = brk && way === 'lazy' && mode === 2 && fresh ? street.slice() : street;
  if (s !== street) s[3] += 1e-4;
  const h = pose0.call(this, s, mode);
  if (mode === 2 && fresh) {
    fresh = false;
    if (typeof this.shapes_bits === 'function') {
      st.shapesCompared = true;
      const b = this.shapes_bits();
      st.shapes.push(createHash('sha1').update(Buffer.from(b.buffer, b.byteOffset, b.byteLength)).digest('hex'));
    }
  }
  return h;
};
await import(pathToFileURL(ROOT + 'src/human/worker.ts').href);
// (a reply's digest: every field but its timings, typed arrays by their bytes; and each top-level field's own, for the
// first differences' names)
const feed = (hash, x, path, fields) => {
  if (ArrayBuffer.isView(x)) { hash.update(`${path}:${x.constructor.name}:${x.byteLength};`); hash.update(Buffer.from(x.buffer, x.byteOffset, x.byteLength)); return; }
  if (Array.isArray(x)) { hash.update(`${path}:[${x.length};`); x.forEach((v, i) => feed(hash, v, `${path}.${i}`, null)); return; }
  if (x && typeof x === 'object') {
    for (const k of Object.keys(x).sort()) {
      if (SKIP.has(k.split('.').pop())) continue;
      if (fields) { const f = createHash('sha1'); feed(f, x[k], k, null); fields[k] = f.digest('hex').slice(0, 12); }
      feed(hash, x[k], `${path}.${k}`, null);
    }
    return;
  }
  hash.update(`${path}=${typeof x === 'number' ? (Object.is(x, -0) ? '-0' : String(x)) : JSON.stringify(x)};`);
};
const digest = (r) => {
  const hash = createHash('sha1'), fields = {};
  const flat = r.type === 'pose' && r.posed ? { ...r, ...Object.fromEntries(Object.entries(r.posed).map(([k, v]) => [`posed.${k}`, v])), posed: undefined } : r;
  feed(hash, flat, '', fields);
  return [hash.digest('hex'), fields];
};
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
let n = 0, poseSeen = 0, poses = 0;
for await (const line of createInterface({ input: createReadStream(rec), crlfDelay: Infinity })) {
  if (!line.startsWith(prefix)) continue;
  if (line.startsWith(`${prefix}"m":{"type":"pose"`)) { if (++poseSeen % stride !== 0 || poses >= limit) continue; poses++; }
  const m = dec(JSON.parse(line).m);
  if (m.type === 'load') m.url = pathToFileURL(ROOT + 'public' + new URL(m.url).pathname).href;
  // (--mix: the prepares asked since the recordings, slipped in before the pose, for its person)
  const more = mix > 0 && m.type === 'pose' && poses % mix === 0
    ? [{ id: -1, slot: m.slot, type: 'streetRest', dna: m.dna }, { id: -2, slot: m.slot, type: 'bones', dna: m.dna, street: m.street, ...(m.extra ? { extra: m.extra } : {}) }]
    : [];
  for (const x of [...more, m]) {
    st.requests[x.type] = (st.requests[x.type] ?? 0) + 1;
    await reply(x);
  }
  if (++n % 2000 === 0) parentPort.postMessage({ progress: { w, way, n, poses, corrected: st.corrected } });
}
parentPort.postMessage({ done: st });

async function reply(m) {
  const r = await ask(m);
  if (r?.type === 'error') st.errors.push(`${m.type}: ${r.message}`.slice(0, 300));
  const [d, f] = digest(r ?? { none: true });
  // (the fields kept only for the first replies that could differ: enough to name what differs, not all of them)
  if (st.replies.length < 50000 && ['pose', 'rig', 'streetRest', 'bones'].includes(r?.type)) st.fields[st.replies.length] = f;
  st.replies.push([r?.type ?? 'none', d]);
}
