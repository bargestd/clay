// What a streamed chunk's arrival costs, and what is in it: against a running dev server, uncapped (no vsync).
// Nothing in the game is changed to measure: the page's workers and its GL context are wrapped before the game starts.
//   - every result a generation worker sends is seen on its way in: its layer, its cell and the bytes of each buffer;
//   - one result can be held back there and let go later, so the frames after hold that chunk's arrival and nothing else;
//   - every gl.bufferData / bufferSubData is counted, so "MB sent to the GPU this frame" is what really went, index
//     buffers and all, whatever the streamer believes it sent.
//
//   node tools/stream/uploadprof.mjs --base=http://localhost:5182/ census --at=3657,-3484 [--agl=150] [--over=5]
//        the camera to a place, everything streamed in: the results over --over MB, by layer and by buffer, and the
//        largest of each layer
//   node tools/stream/uploadprof.mjs --base=... flight [--over=5]
//        the benchmark flight (131 s): every result over --over MB with where the camera was, and each frame over
//        33 ms with the MB sent in it. Frame times here are a dev build's: for the gates use `npm run bench`
//   node tools/stream/uploadprof.mjs --base=... arrive --cell=buildings:58,31 --at=3657,-3484 [--rounds=5] [--budget=1]
//        that chunk held back with the camera at --at and the rest of the city in and idle, then released: the longest
//        frame on arrival, the frames over 8.3 / 16.7 / 33.3 ms, and (--budget rounds, not timed) the MB sent to the
//        GPU in each frame. Each round first drops the chunk (the camera steps out beyond the radius and back)
//   node tools/stream/uploadprof.mjs --base=... frame --variants=qset=heroPack:1,qset=heroPack:0 [--rounds=3]
//        what a setting costs each frame: the median frame interval over 240 frames at fixed poses round Airport City
//        (the densest authored buildings) and the three standard ones, a page load a variant a round, in turn
//        (A B A B ...), with draws, triangles and the GPU memory estimate. `--extra` goes to every variant
//   node tools/stream/uploadprof.mjs --base=... load [--at=3657,-3484] [--rounds=3]
//        how long the city takes to come in: time to flyable on a fresh page, then the camera jumped 12 km away and
//        back to --at, timed from the jump until nothing is left to generate or upload, with the MB sent and the
//        longest frame on the way
//   options: --q=high|low|medium|ultra --heading=20 --pitch=-12 --extra=light=0 (more URL parameters) --json
//            --vsync   the frame rate capped as a player has it. Uncapped, the page runs about half a second of frames
//                      ahead of the browser's GPU process, and a wait for that process (its 16 MB transfer buffer full)
//                      lasts that long; capped it lasts a few frames. Quote a stall with the way it was measured
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const mode = argv.find((a) => !a.startsWith('--')) ?? 'census';
const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://localhost:5182/';
const preset = args.q ?? 'high';
const agl = Number(args.agl ?? 150);
const heading = Number(args.heading ?? 20);
const pitch = Number(args.pitch ?? -12);
const over = Number(args.over ?? 5);
const rounds = Number(args.rounds ?? 5);
const budgetRounds = Number(args.budget ?? 0);
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2);
const MB = 1048576;

/** Runs in the page before the game: wraps the workers and the GL context. */
function hook() {
  const rec = window.__up = {
    results: [],                // { kind, ci, cj, bytes, parts: { 'hero.opaque.positions': n, ... }, t, x, y }
    hold: null, held: [], gate: null,
    gl: 0, glCalls: 0,          // bytes and calls of bufferData / bufferSubData since the last frame mark
    t: new Float64Array(120000), up: new Float32Array(120000), calls: new Int16Array(120000), n: 0, on: false,
  };
  const sizes = (o, path, out, depth) => {
    if (!o || typeof o !== 'object' || depth > 4) return;
    if (ArrayBuffer.isView(o)) { out[path] = (out[path] ?? 0) + o.byteLength; return; }
    if (Array.isArray(o)) { o.forEach((v) => sizes(v, path + '[]', out, depth + 1)); return; }
    for (const k in o) sizes(o[k], path ? path + '.' + k : k, out, depth + 1);
  };
  const Orig = window.Worker;
  window.Worker = class extends Orig {
    constructor(url, opts) {
      super(url, opts);
      if (!opts?.name?.startsWith('gen-')) return;
      let handler = null;
      const deliver = (e) => handler?.call(this, e);
      super.onmessage = (e) => {
        const d = e.data;
        if (d?.type === 'chunk') {
          const parts = {};
          sizes({ mesh: d.mesh, hero: d.hero, landmark: d.landmark, road: d.road, detail: d.detail, veg: d.veg }, '', parts, 0);
          let bytes = 0;
          for (const k in parts) if (!k.endsWith('bounds')) bytes += parts[k];
          const cam = window.__accra?.camera?.position;
          rec.results.push({ kind: d.kind, ci: d.ci, cj: d.cj, bytes, parts, t: performance.now(),
            genMs: (d.mesh?.genMs ?? 0) + (d.hero?.genMs ?? 0) + (d.road?.genMs ?? 0) + (d.detail?.genMs ?? 0) + (d.landmark?.genMs ?? 0),
            x: cam ? Math.round(cam.x) : null, y: cam ? Math.round(-cam.z) : null });
          const h = rec.hold;
          if (h && d.kind === h.kind && d.ci === h.ci && d.cj === h.cj) {
            rec.held.push({ e, deliver });       // (back through the worker it came from: the pool looks the job up there)
            return;
          }
        }
        deliver(e);
      };
      Object.defineProperty(this, 'onmessage', { configurable: true, get: () => handler, set: (f) => { handler = f; } });
    }
  };
  rec.releaseAll = () => { rec.hold = null; const q = rec.held; rec.held = []; for (const h of q) h.deliver(h.e); };
  const P = WebGL2RenderingContext.prototype;
  const data = P.bufferData, sub = P.bufferSubData;
  const len = (a, n) => (typeof a === 'number' ? 0 : n !== undefined && n > 0 ? n * (a.BYTES_PER_ELEMENT ?? 1) : a?.byteLength ?? 0);
  P.bufferData = function (target, src, usage, off, n) { rec.gl += len(src, n); rec.glCalls++; return off === undefined ? data.call(this, target, src, usage) : data.call(this, target, src, usage, off, n ?? 0); };
  P.bufferSubData = function (target, dst, src, off, n) { rec.gl += len(src, n); rec.glCalls++; return off === undefined ? sub.call(this, target, dst, src) : sub.call(this, target, dst, src, off, n ?? 0); };
  rec.start = () => {
    rec.n = 0; rec.on = true; rec.gl = 0; rec.glCalls = 0;
    const f = () => {
      if (!rec.on) return;
      if (rec.n < rec.t.length) { rec.up[rec.n] = rec.gl / 1048576; rec.calls[rec.n] = rec.glCalls; rec.t[rec.n++] = performance.now(); }
      rec.gl = 0; rec.glCalls = 0;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  };
  rec.stop = () => { rec.on = false; return { t: Array.from(rec.t.subarray(0, rec.n)), up: Array.from(rec.up.subarray(0, rec.n)), calls: Array.from(rec.calls.subarray(0, rec.n)) }; };
}

const fmtParts = (parts) => {
  // by stream (hero.opaque, mesh, ...) and by buffer inside it
  const by = {};
  for (const [k, v] of Object.entries(parts)) {
    if (k.endsWith('bounds')) continue;
    const cut = k.lastIndexOf('.');
    const group = k.slice(0, cut), name = k.slice(cut + 1);
    (by[group] ??= []).push([name, v]);
  }
  return Object.entries(by).map(([g, list]) => {
    const tot = list.reduce((a, [, v]) => a + v, 0);
    return `      ${g.padEnd(16)} ${f2(tot / MB).padStart(6)} MB  (${list.sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${f2(v / MB)}`).join(', ')})`;
  }).join('\n');
};

/** poses for `frame`: [x, y, agl, heading, pitch]. The first is read again at the end of each load, as a reference */
const FRAME_POSES = {
  bench: [1452, -7145, 150, 0, -18],
  street: [1089.5, -4326.9, 1.7, 77, -3],
  air: [2500, -2000, 600, 25, -25],
  'ac-far': [3657, -3484, 150, 20, -12],
  'ac-air': [4300, -1750, 220, 30, -18],
  'ac-mid': [4350, -1350, 70, 75, -4],
  'ac-close': [4600, -1100, 30, 110, 0],
  'ac-street': [4560, -1260, 14, 80, 10],
  'ac-street2': [4700, -620, 12, 200, 12],
};

const browser = await launchGpuBrowser({ uncapped: !args.vsync });
if (mode === 'frame') {
  const variants = (args.variants ?? 'qset=heroPack:1,qset=heroPack:0').split(/,(?=[a-z]+=)/);
  const names = Object.keys(FRAME_POSES);
  const got = variants.map(() => Object.fromEntries([...names, 'ref'].map((n) => [n, []])));
  try {
    for (let r = 0; r < rounds; r++) {
      for (let v = 0; v < variants.length; v++) {
        const page = await browser.newPage({ viewport: VIEW[preset] ?? VIEW.high });
        page.on('pageerror', (e) => console.log('  page error:', e.message));
        await page.goto(`${base}?harness=1&q=${preset}&${variants[v]}${args.extra ? `&${args.extra}` : ''}`);
        await waitForApp(page);
        const sample = async (p) => {
          await page.evaluate((p) => window.__accra.look(...p), p);
          await page.waitForTimeout(300);
          await page.evaluate(() => window.__accra.idle(120000));
          return page.evaluate(async () => {
            await new Promise((res) => setTimeout(res, 600));
            const dt = [];
            let last = performance.now();
            await new Promise((res) => {
              let n = 0;
              const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 241) requestAnimationFrame(f); else res(); };
              requestAnimationFrame(f);
            });
            dt.shift();
            dt.sort((a, b) => a - b);
            const s = window.__accra.stats();
            return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, gpuMB: s.gpuMemMB, cpu: s.cpuMs?.frame ?? -1,
              bMB: ((s.memory.buildings ?? 0) + (s.memory.hdetail ?? 0)) / 1048576 };
          });
        };
        const line = [];
        for (const n of names) { const a = await sample(FRAME_POSES[n]); got[v][n].push(a); line.push(`${n} ${f2(a.frame)}`); }
        const ref = await sample(FRAME_POSES[names[0]]);
        got[v].ref.push(ref);
        console.log(`  round ${r} ${variants[v]}: ${line.join(', ')}; ${names[0]} again ${f2(ref.frame)}`);
        await page.close();
      }
    }
    const med = (list, k) => median(list.map((q) => q[k]));
    console.log(`\n${preset}, ${VIEW[preset].width}x${VIEW[preset].height}, median of ${rounds} loads x 240 frames, uncapped${args.extra ? `, ${args.extra}` : ''}`);
    console.log(`${'pose'.padEnd(12)} ${variants.map((v) => v.padStart(22)).join(' ')}   ${'difference'.padStart(10)}   draws, M tris, buildings MB (first | last variant)`);
    for (const n of names) {
      const fr = got.map((g) => med(g[n], 'frame'));
      const a = got[0][n], b = got[got.length - 1][n];
      console.log(`${n.padEnd(12)} ${fr.map((v) => `${f2(v)} ms`.padStart(22)).join(' ')}   ${`${fr[0] - fr[fr.length - 1] >= 0 ? '+' : ''}${f2(fr[0] - fr[fr.length - 1])}`.padStart(10)}   `
        + `${med(a, 'calls')}, ${f2(med(a, 'tris') / 1e6)}, ${f1(med(a, 'bMB'))} | ${med(b, 'calls')}, ${f2(med(b, 'tris') / 1e6)}, ${f1(med(b, 'bMB'))}`);
    }
    for (let v = 0; v < variants.length; v++) {
      const drift = got[v].ref.map((q, i) => q.frame - got[v][names[0]][i].frame);
      console.log(`  ${variants[v]}: ${names[0]} read again at the end of each load: ${drift.map((d) => `${d >= 0 ? '+' : ''}${f2(d)}`).join(', ')} ms`);
    }
    if (args.json) console.log(JSON.stringify({ preset, variants, got }));
  } finally {
    await browser.close();
  }
  process.exit(0);
}
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: VIEW.low, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console error:', m.text().slice(0, 300)); });
  await page.addInitScript(hook);
  await page.goto(`${base}?harness=1&q=${preset}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);

  const look = (x, y, h = heading, p = pitch, a = agl) => page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [x, y, a, h, p]);
  const idle = () => page.evaluate(() => window.__accra.idle(120000));
  /** everything in but the held result: quiet for 0.8 s with one job (or `n`) still out in the held layer */
  const idleBut = async (kind, n = 1) => {
    for (let ok = 0, i = 0; ok < 8 && i < 1200; i++) {
      await page.waitForTimeout(100);
      const quiet = await page.evaluate(([kind, n]) => {
        const s = window.__accra.stats();
        let others = 0;
        for (const k in s.layers) if (k !== kind) others += s.layers[k].queued;
        return others === 0 && s.uploadsPending === 0 && s.layers[kind].queued <= n && window.__up.held.length > 0;
      }, [kind, n]);
      ok = quiet ? ok + 1 : 0;
    }
  };
  const report = (list, title) => {
    console.log(title);
    for (const r of list) {
      console.log(`  ${r.kind} ${r.ci},${r.cj}: ${f2(r.bytes / MB)} MB, generated in ${f1(r.genMs)} ms${r.x !== null ? `, camera at ${r.x}, ${r.y}` : ''}`);
      console.log(fmtParts(r.parts));
    }
  };

  if (mode === 'census') {
    const [x, y] = (args.at ?? '3657,-3484').split(',').map(Number);
    await idle();
    await page.evaluate(() => { window.__up.results.length = 0; });
    await look(x, y);
    await page.waitForTimeout(500);
    await idle();
    const res = await page.evaluate(() => window.__up.results);
    const stats = await page.evaluate(() => window.__accra.stats());
    console.log(`${preset}, camera at ${x}, ${y}, ${agl} m up: ${res.length} results, building radius ${Math.round(stats.loadRadius)} m`);
    const kinds = [...new Set(res.map((r) => r.kind))];
    for (const k of kinds) {
      const l = res.filter((r) => r.kind === k).sort((a, b) => b.bytes - a.bytes);
      const tot = l.reduce((a, r) => a + r.bytes, 0);
      console.log(`  ${k.padEnd(10)} ${String(l.length).padStart(4)} results, ${f1(tot / MB).padStart(7)} MB in all, median ${f2(median(l.map((r) => r.bytes)) / MB)} MB, largest ${f2(l[0].bytes / MB)} MB (${l[0].ci},${l[0].cj}), `
        + `over 3 MB: ${l.filter((r) => r.bytes > 3 * MB).length}, slowest job ${f1(Math.max(...l.map((r) => r.genMs)))} ms`);
    }
    report(res.filter((r) => r.bytes > over * MB).sort((a, b) => b.bytes - a.bytes), `results over ${over} MB:`);
    if (args.json) console.log(JSON.stringify(res.filter((r) => r.bytes > MB)));
  } else if (mode === 'flight') {
    await idle();
    await page.evaluate(() => { window.__up.results.length = 0; });
    // the flight starts once the page is idle at its start; frames are recorded from here and cut to the flight after
    await page.evaluate(() => window.__up.start());
    const r = await page.evaluate(() => window.__accra.bench());
    const t1 = await page.evaluate(() => performance.now());
    const fr = await page.evaluate(() => window.__up.stop());
    const res = await page.evaluate(() => window.__up.results);
    const tStart = t1 - r.durationS * 1000;
    console.log(`${preset} flight (dev build): p50 ${r.p50Ms} ms, p99 ${r.p99Ms} ms, worst ${r.worstMs} ms, ${r.framesOver33ms} frames over 33 ms, ${r.framesOver50ms} over 50 ms`);
    report(res.filter((x) => x.bytes > over * MB && x.t >= tStart), `results over ${over} MB that arrived in the flight:`);
    console.log('frames over 33 ms (after the first 2 s), with the MB sent to the GPU in each:');
    for (let i = 1; i < fr.t.length; i++) {
      const dt = fr.t[i] - fr.t[i - 1];
      if (fr.t[i] < tStart + 2000 || dt <= 33.3) continue;
      console.log(`  t=${f1((fr.t[i] - tStart) / 1000)} s: ${f1(dt)} ms, ${f2(fr.up[i])} MB in ${fr.calls[i]} buffers`);
    }
    const ups = [];
    for (let i = 1; i < fr.t.length; i++) if (fr.t[i] >= tStart + 2000) ups.push(fr.up[i]);
    console.log(`most sent to the GPU in one frame: ${f2(Math.max(...ups))} MB; frames that sent over 4 MB: ${ups.filter((v) => v > 4).length}, over 8 MB: ${ups.filter((v) => v > 8).length}`);
    console.log('long frames by the game\'s own record:');
    for (const l of r.longFrames.slice(0, 6)) console.log(`  t=${l.t} s: ${f1(l.ms)} ms, upMB ${f2(l.upMB)}, attached ${l.attached}, at ${l.x}, ${l.y}`);
  } else if (mode === 'load') {
    const [x, y] = (args.at ?? '3657,-3484').split(',').map(Number);
    const flyable = await page.evaluate(() => window.__accra.flyableMs);
    await idle();
    console.log(`${preset}${args.vsync ? ', frame rate capped' : ', uncapped'}${args.extra ? `, ${args.extra}` : ''}: flyable after ${Math.round(flyable)} ms (dev server, no throttling)`);
    const times = [];
    for (let r = 0; r < rounds; r++) {
      await look(x - 12000, y);
      await idle();
      await page.waitForTimeout(500);
      await page.evaluate(() => { window.__up.results.length = 0; window.__up.start(); });
      const t0 = await page.evaluate(() => performance.now());
      await look(x, y);
      // in: buildings and roads have nothing left (the page's own idle() also waits half a second of quiet frames)
      const tIn = await page.evaluate(() => new Promise((res) => {
        const f = () => { const s = window.__accra.stats(); if (s.queued === 0 && s.uploadsPending === 0 && s.inFlight === 0 && s.layers.roads.queued === 0) res(performance.now()); else requestAnimationFrame(f); };
        setTimeout(() => requestAnimationFrame(f), 300);
      }));
      const fr = await page.evaluate(() => window.__up.stop());
      const res = await page.evaluate(() => window.__up.results.reduce((a, q) => a + q.bytes, 0));
      const dts = [];
      for (let i = 1; i < fr.t.length; i++) if (fr.t[i] > t0 + 50) dts.push(fr.t[i] - fr.t[i - 1]);
      const sent = fr.up.reduce((a, v) => a + v, 0);
      times.push(tIn - t0);
      console.log(`  jump ${r}: in after ${Math.round(tIn - t0)} ms, ${f1(res / MB)} MB of results, ${f1(sent)} MB sent to the GPU (${f1(sent / ((tIn - t0) / 1000))} MB/s), `
        + `longest frame ${f1(Math.max(...dts))} ms, most sent in one frame ${f2(Math.max(...fr.up))} MB`);
    }
    console.log(`  the city in after a jump: ${Math.round(median(times))} ms (median of ${rounds})`);
  } else if (mode === 'arrive') {
    const [kind, cell] = (args.cell ?? '').split(':');
    const [ci, cj] = (cell ?? '').split(',').map(Number);
    const [x, y] = (args.at ?? '3657,-3484').split(',').map(Number);
    if (!kind || !Number.isFinite(cj)) throw new Error('--cell=kind:ci,cj');
    await idle();
    await look(x, y);
    await idle();
    const R = await page.evaluate((k) => window.__accra.stats().layers[k].radius, kind);
    console.log(`${preset}, ${kind} ${ci},${cj}, camera at ${x}, ${y}, ${agl} m up, layer radius ${Math.round(R)} m`);
    const out = { rounds: [] };
    for (let r = 0; r < rounds + budgetRounds; r++) {
      const timed = r < rounds;
      await page.evaluate(() => { window.__up.hold = null; });
      // out to the west, far enough for the chunk to be dropped, and back with it held
      await look(x - 2.2 * R - 1500, y);
      await idle();
      await page.waitForTimeout(400);
      await page.evaluate(([kind, ci, cj]) => { window.__up.hold = { kind, ci, cj }; window.__up.results.length = 0; }, [kind, ci, cj]);
      await look(x, y);
      await idleBut(kind);
      const nHeld = await page.evaluate(() => window.__up.held.length);
      if (!nHeld) { console.log(`  round ${r}: the chunk did not arrive (is it in range from --at?)`); await page.evaluate(() => window.__up.releaseAll()); continue; }
      await page.waitForTimeout(2500);
      const before = await page.evaluate((k) => window.__accra.stats().layers[k].geometryMB, kind);
      await page.evaluate(() => window.__up.start());
      await page.waitForTimeout(1200);
      const tRel = await page.evaluate(() => { const t = performance.now(); window.__up.releaseAll(); return t; });
      let tIn = tRel;
      for (let i = 0, same = 0, last = -1; i < 200 && same < 6; i++) {
        await page.waitForTimeout(100);
        const [q, mb, t] = await page.evaluate((k) => { const s = window.__accra.stats(); return [s.layers[k].queued + s.uploadsPending, s.layers[k].geometryMB, performance.now()]; }, kind);
        if (q === 0 && mb === last) same++; else { same = 0; tIn = t; }
        last = mb;
      }
      await page.waitForTimeout(300);
      const fr = await page.evaluate(() => window.__up.stop());
      const after = await page.evaluate((k) => window.__accra.stats().layers[k].geometryMB, kind);
      const res = (await page.evaluate(() => window.__up.results)).filter((q) => q.kind === kind && q.ci === ci && q.cj === cj);
      const pre = [], post = [];
      for (let i = 1; i < fr.t.length; i++) (fr.t[i] <= tRel ? pre : post).push({ dt: fr.t[i] - fr.t[i - 1], t: fr.t[i] - tRel, up: fr.up[i], calls: fr.calls[i] });
      const p50 = median(pre.map((f) => f.dt));
      const long = post.filter((f) => f.dt > 2 * p50);
      const a = {
        p50, preMax: Math.max(...pre.map((f) => f.dt)), worst: Math.max(...post.map((f) => f.dt)),
        over8: post.filter((f) => f.dt > 8.34).length, over16: post.filter((f) => f.dt > 16.7).length, over33: post.filter((f) => f.dt > 33.3).length,
        lost: long.reduce((s, f) => s + f.dt - p50, 0), arriveMs: tIn - tRel, mb: after - before,
        resultMB: res.reduce((s, q) => s + q.bytes, 0) / MB, genMs: res.reduce((s, q) => s + q.genMs, 0), jobs: res.length,
        sentMax: Math.max(0, ...post.map((f) => f.up)), sentAll: post.reduce((s, f) => s + f.up, 0), sentFrames: post.filter((f) => f.up > 0.01).length,
      };
      const longTxt = long.sort((p, q) => q.dt - p.dt).slice(0, 6).map((f) => `${f1(f.dt)}@${Math.round(f.t)}[${f2(f.up)} MB]`).join(' ');
      if (timed) out.rounds.push(a);
      console.log(`  ${timed ? `round ${r}` : 'budget '}: frame ${f2(a.p50)} ms (longest before ${f1(a.preMax)}), longest on arrival ${f1(a.worst)} ms, lost ${f1(a.lost)} ms, `
        + `in after ${Math.round(a.arriveMs)} ms, ${f2(a.resultMB)} MB in ${a.jobs} result(s) (${f1(a.genMs)} ms of worker), layer +${f2(a.mb)} MB; `
        + `GPU: ${f2(a.sentAll)} MB over ${a.sentFrames} frames, most ${f2(a.sentMax)} MB in one\n    long frames (ms@ms after release[MB sent]): ${longTxt || 'none'}`);
      if (!timed) {
        const sent = post.filter((f) => f.up > 0.01);
        console.log(`    MB a frame: ${sent.map((f) => f2(f.up)).join(' ')}`);
        if (r === rounds) report(res, '    the result:');
      }
    }
    const m = (k) => median(out.rounds.map((q) => q[k]));
    if (out.rounds.length) {
      console.log(`${kind} ${ci},${cj}: longest frame on arrival ${f1(m('worst'))} ms (median of ${out.rounds.length}; worst round ${f1(Math.max(...out.rounds.map((q) => q.worst)))}), `
        + `frame before ${f2(m('p50'))} ms, lost ${f1(m('lost'))} ms, frames over 8.3 / 16.7 / 33.3 ms: ${m('over8')} / ${m('over16')} / ${m('over33')}, `
        + `in after ${Math.round(m('arriveMs'))} ms, ${f2(m('resultMB'))} MB, most in one frame ${f2(m('sentMax'))} MB`);
    }
    if (args.json) console.log(JSON.stringify(out));
  }
} finally {
  await browser.close();
}
