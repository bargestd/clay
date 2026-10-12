// What a landmark model's arrival costs: the longest frame and the main-thread time when its file lands, against a
// running dev server, uncapped (no vsync). For each model the camera stands where the model is just inside the
// building radius, with everything else streamed in and the page idle, while the model's GLB is held back on the
// network; then the file is released and the frame intervals are recorded until the model is in the scene. So the
// frames measured hold the model's arrival and nothing else. Each round first steps the camera out beyond 1.2 radii
// (the model unloads) and back.
//   node tools/hero/arriveprof.mjs --base=http://localhost:5181/ --ids=jubilee-house,accra-academy
//   options: --rounds=5 --q=high|low|medium|ultra --agl=300 --extra=light=0 (more URL parameters) --json
//            --trace=3      that many more rounds under Chromium's tracing, for the main thread's tasks: the longest
//                           one outside the frame loop, the longest frame callback, and the time the arrival added
//            --profile=2    that many more rounds under the CPU profiler, for main-thread time by part of the work
//            --why=1        that many more rounds traced with the sampling profiler in the trace: for the three longest
//                           frames after the release, when they came and the functions the main thread spent them in
//            --budget=1     that many more rounds reading the streamer's upload count every frame (it costs a little, so
//                           these rounds are not timed): the MB sent to the GPU in each frame of the arrival
//            --vsync        with the frame rate capped to the display's, as a player has it (see the note below)
//            --burst=x,y    instead of --ids: every model in range of local (x, y) held back and released at once
// From 225 m up the street detail layers are off, so stepping in and out reloads no kerbs or props.
// Uncapped, the page runs about half a second of frames ahead of the browser's GPU process, and a wait on that
// process (Chromium waits when 16 MB of vertex data have been sent faster than it has taken them) lasts that long:
// a 0.5 s frame uncapped is a few frames with --vsync. Take long frames both ways before believing their length.
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp, ROOT } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://localhost:5181/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 5);
const profRounds = Number(args.profile ?? 0);
const traceRounds = Number(args.trace ?? 0);
const budgetRounds = Number(args.budget ?? 0);
const whyRounds = Number(args.why ?? 0);
const agl = Number(args.agl ?? 300);
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const f1 = (v) => v.toFixed(1);

const src = await readFile(ROOT + 'src/hero/landmarks.gen.ts', 'utf8');
const at = src.indexOf('= [', src.indexOf('export const LANDMARKS'));
const LANDMARKS = JSON.parse(src.slice(at + 2, src.lastIndexOf(']') + 1));
const rectDist = (b, x, y) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));

const browser = await launchGpuBrowser({ uncapped: !args.vsync });
const out = {};
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: VIEW.low, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /context lost|context restored/i.test(m.text())) console.log(`  console ${m.type()}:`, m.text().slice(0, 200)); });
  // the models under test wait at this gate; every other request goes straight through
  let held = new Set(), gate = Promise.resolve(), open = () => {};
  await page.route('**/landmarks/*.glb', async (route) => {
    const id = route.request().url().split('/').pop().replace(/(-low)?\.glb.*$/, '');
    if (held.has(id)) await gate;
    await route.continue().catch(() => {});
  });
  await page.goto(`${base}?harness=1&q=${preset}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });

  /** the camera to (x, y), then everything streamed in; `waiting` models are held back, and stay queued */
  const look = async (x, y, heading, waiting = 0, pitch = -6) => {
    await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [x, y, agl, heading, pitch]);
    if (!waiting) { await page.evaluate(() => window.__accra.idle(90000)); return; }
    // (the page's own idle() counts the landmark layer, so it would wait for the held models)
    for (let ok = 0, i = 0; ok < 8 && i < 900; i++) {
      await page.waitForTimeout(100);
      const quiet = await page.evaluate((n) => {
        const s = window.__accra.stats();
        let others = 0;
        for (const k in s.layers) if (k !== 'landmark') others += s.layers[k].queued;
        return others === 0 && s.uploadsPending === 0 && (s.layers.landmark?.queued ?? 0) <= n;
      }, waiting);
      ok = quiet ? ok + 1 : 0;
    }
  };
  const landmarksMB = () => page.evaluate(() => (window.__accra.stats().memory.landmarks ?? 0) / 1048576);
  await page.evaluate(() => {
    const r = window.__rec = { t: new Float64Array(60000), n: 0, on: false };
    r.up = new Float32Array(60000);
    r.rd = new Int32Array(60000);
    r.start = (uploads) => {
      r.n = 0; r.on = true;
      const f = () => {
        if (!r.on) return;
        if (r.n < r.t.length) {
          // (this runs before the game's frame: it reads what the frame before sent)
          if (uploads) { const s = window.__accra.stats(); r.up[r.n] = s.uploadedMBFrame; r.rd[r.n] = s.layers.landmark?.ready ?? 0; }
          r.t[r.n++] = performance.now();
        }
        requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    };
    r.uploads = () => [Array.from(r.up.subarray(0, r.n)), Array.from(r.rd.subarray(0, r.n))];
    r.stop = () => { r.on = false; return Array.from(r.t.subarray(0, r.n)); };
  });

  /** One arrival: out to `B`, the files held, in to `A`, settle, record, release. */
  const arrival = async (ids, A, B, mode) => {
    const profile = mode === 'profile', trace = mode === 'trace' || mode === 'why', budget = mode === 'budget';
    held = new Set();
    await look(B[0], B[1], A[2]);
    await page.waitForTimeout(600);
    held = new Set(ids);
    gate = new Promise((res) => { open = res; });
    await look(A[0], A[1], A[2], ids.length);
    await page.waitForTimeout(2500);              // the other models in range, the sky and the shadows settle
    const mb0 = await landmarksMB();
    if (profile) await cdp.send('Profiler.start');
    if (trace) await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing',
      ...(mode === 'why' ? ['disabled-by-default-v8.cpu_profiler', 'v8'] : []), ...(mode === 'why' && args.gpu ? ['gpu', 'gpu.angle', 'disabled-by-default-gpu.angle'] : [])] });
    await page.evaluate((b) => { performance.mark('arrive-start'); window.__rec.start(b); }, budget);
    await page.waitForTimeout(1200);
    const tRel = await page.evaluate(() => { performance.mark('arrive-release'); return performance.now(); });
    open();
    let mb = mb0, same = 0, tIn = 0;
    for (let i = 0; i < 150 && same < 6; i++) {
      await page.waitForTimeout(100);
      const [now, t] = await page.evaluate(() => [(window.__accra.stats().memory.landmarks ?? 0) / 1048576, performance.now()]);
      if (now > mb0 && now === mb) same++; else { same = 0; if (now !== mb) tIn = t; }
      mb = now;
    }
    await page.waitForTimeout(300);
    const ts = await page.evaluate(() => { performance.mark('arrive-end'); return window.__rec.stop(); });
    const prof = profile ? (await cdp.send('Profiler.stop')).profile : null;
    const traced = trace ? JSON.parse((await browser.stopTracing()).toString()) : null;
    const tasks = traced ? mainTasks(traced) : null;
    if (mode === 'why') for (const line of [...longFrames(traced), ...(args.gpu ? gpuEvents(traced) : [])]) console.log(line);
    let sent = null, around = '';
    if (budget) {
      const [up, rd] = await page.evaluate(() => window.__rec.uploads());
      sent = up.filter((mb, i) => mb > 0 && ts[i] > tRel);
      // the frames round the arrival: each one's length, with what the frame before it sent and whether a model came in
      const first = up.findIndex((mb, i) => mb > 0 && ts[i] > tRel);
      if (first > 0) {
        for (let i = Math.max(1, first - 3); i < Math.min(ts.length - 1, first + Number(args.frames ?? 9)); i++) {
          around += ` ${(ts[i + 1] - ts[i]).toFixed(1)}${up[i + 1] > 0 ? `[${up[i + 1].toFixed(2)} MB]` : ''}${rd[i + 1] > rd[i] ? '[shown]' : ''}`;
        }
      }
    }
    const pre = [], post = [];
    for (let i = 1; i < ts.length; i++) (ts[i] <= tRel ? pre : post).push({ dt: ts[i] - ts[i - 1], t: ts[i] - tRel });
    const p50 = median(pre.map((f) => f.dt));
    const long = post.filter((f) => f.dt > 2 * p50);
    return {
      p50, preMax: Math.max(...pre.map((f) => f.dt)), worst: Math.max(...post.map((f) => f.dt)),
      over8: post.filter((f) => f.dt > 8.34).length, over16: post.filter((f) => f.dt > 16.7).length, over33: post.filter((f) => f.dt > 33.3).length,
      // time lost to the arrival: what the long frames ran over the usual frame
      lost: long.reduce((a, f) => a + f.dt - p50, 0),
      long: long.sort((a, b) => b.dt - a.dt).slice(0, 6).map((f) => `${f1(f.dt)}@${Math.round(f.t)}`).join(' '),
      arriveMs: tIn - tRel, mb: mb - mb0, cpu: prof ? cpuByPart(prof) : tasks, sent, around,
    };
  };

  const run = async (label, ids, A, B) => {
    const rs = [], cpus = [];
    const traces = [];
    for (let r = 0; r < rounds + traceRounds + profRounds + budgetRounds + whyRounds; r++) {
      const mode = r < rounds ? 'frames' : r < rounds + traceRounds ? 'trace' : r < rounds + traceRounds + profRounds ? 'profile'
        : r < rounds + traceRounds + profRounds + budgetRounds ? 'budget' : 'why';
      const a = await arrival(ids, A, B, mode);
      if (a.mb <= 0) { console.log(`  ${label}: nothing arrived (round ${r})`); continue; }
      if (mode === 'why') continue;
      if (mode === 'budget') {
        console.log(`  ${label} uploads through the streamer, MB a frame: ${a.sent.map((v) => v.toFixed(2)).join(' ') || 'none'} (${a.sent.length} frames, most ${Math.max(0, ...a.sent).toFixed(2)})`
          + `\n    frames round the arrival, ms:${a.around}`);
        continue;
      }
      (mode === 'profile' ? cpus : mode === 'trace' ? traces : rs).push(a);
      console.log(`  ${label} ${mode === 'frames' ? `round ${r}` : mode === 'trace' ? 'traced' : 'profiled'}: frame ${a.p50.toFixed(2)} ms (longest before ${f1(a.preMax)}), longest on arrival ${f1(a.worst)} ms, `
        + `lost ${f1(a.lost)} ms, in after ${Math.round(a.arriveMs)} ms, +${a.mb.toFixed(2)} MB; long frames (ms@ms after release): ${a.long || 'none'}`
        + (a.cpu ? `\n    main thread: ${Object.entries(a.cpu).map(([k, v]) => `${k} ${f1(v)}`).join(', ')} ms` : ''));
    }
    if (!rs.length && !traces.length && !cpus.length) return;
    const m = (k) => median(rs.map((x) => x[k]));
    const med = (list) => (list.length ? Object.fromEntries(Object.keys(list[0].cpu).map((k) => [k, median(list.map((c) => c.cpu[k]))])) : null);
    const res = { rounds: rs.length, frame: m('p50'), worst: m('worst'), worstMax: Math.max(...rs.map((x) => x.worst)), lost: m('lost'),
      over8: m('over8'), over16: m('over16'), over33: m('over33'), arriveMs: m('arriveMs'), mb: m('mb'),
      tasks: med(traces), cpu: med(cpus) };
    out[label] = res;
    console.log(`${label}: longest frame on arrival ${f1(res.worst)} ms (median of ${rs.length}; worst round ${f1(res.worstMax)}), frame before ${res.frame.toFixed(2)} ms, `
      + `lost ${f1(res.lost)} ms, frames over 8.3 / 16.7 / 33.3 ms: ${res.over8} / ${res.over16} / ${res.over33}, in after ${Math.round(res.arriveMs)} ms, ${res.mb.toFixed(2)} MB`
      + (res.tasks ? `\n  main thread (median of ${traces.length} traced): ${Object.entries(res.tasks).map(([k, v]) => `${k} ${f1(v)}`).join(', ')} ms` : '')
      + (res.cpu ? `\n  main thread by part (median of ${cpus.length} profiled): ${Object.entries(res.cpu).map(([k, v]) => `${k} ${f1(v)}`).join(', ')} ms` : ''));
  };

  // the building radius at this height (it grows with the height above ground)
  await look(0, 0, 270);
  const R = await page.evaluate(() => window.__accra.stats().loadRadius);
  console.log(`${preset}, ${agl} m up, building radius ${Math.round(R)} m`);
  if (args.burst) {
    const [x, y] = args.burst.split(',').map(Number);
    const ids = LANDMARKS.filter((l) => rectDist(l.bounds, x, y) < R * 0.98).map((l) => l.id);
    console.log(`burst at ${x}, ${y}: ${ids.length} models (${ids.join(', ')})`);
    await run('burst', ids, [x, y, 270], [x + 2.6 * R, y, 270]);
  } else {
    for (const id of (args.ids ?? 'jubilee-house,accra-academy').split(',')) {
      const l = LANDMARKS.find((e) => e.id === id);
      if (!l) { console.log(`no landmark ${id}`); continue; }
      // east of the model, looking west at it: the model 0.93 radii away, then 1.3
      const cy = (l.bounds[1] + l.bounds[3]) / 2;
      await run(id, [id], [l.bounds[2] + 0.93 * R, cy, 270], [l.bounds[2] + 1.3 * R, cy, 270]);
    }
  }
  if (args.json) console.log(JSON.stringify({ preset, agl, R, out }));
} finally {
  await browser.close();
}

/** Main-thread self time (ms) by part of the landmark's work, from a CPU profile of the arrival. */
function cpuByPart(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const part = new Map();
  const classify = (id) => {
    if (part.has(id)) return part.get(id);
    let cls = null, upload = false, gc = false, lm = false, gltf = false, worker = false;
    for (let q = id; q !== undefined; q = parent.get(q)) {
      const f = byId.get(q).callFrame;
      if (f.functionName === '(garbage collector)') gc = true;
      if (/^(createBuffer|updateBuffer|bufferData|bufferSubData)$/.test(f.functionName)) upload = true;
      if (f.url.includes('/render/landmarks')) lm = true;
      if (f.url.includes('GLTFLoader')) gltf = true;
      if (f.url.includes('/workers/pool') || f.url.includes('/stream/streaming')) worker = true;
    }
    if (gc) cls = 'gc';
    else if (upload) cls = 'upload';
    else if (lm) cls = 'landmarks.ts';
    else if (gltf) cls = 'GLTFLoader';
    else if (worker) cls = 'streaming';
    part.set(id, cls);
    return cls;
  };
  const ms = { GLTFLoader: 0, 'landmarks.ts': 0, upload: 0, gc: 0, streaming: 0 };
  const self = new Map();
  profile.samples.forEach((id, i) => {
    const c = classify(id), dt = (profile.timeDeltas[i] ?? 0) / 1000;
    if (c) ms[c] += dt;
    self.set(id, (self.get(id) ?? 0) + dt);
  });
  if (args.top) {
    // --top=N: the N functions with the most self time over the recording, with their callers
    const name = (id) => { const f = byId.get(id).callFrame; return `${f.functionName || '(anonymous)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; };
    const rows = [...self].filter(([id]) => !/^\((idle|program)\)$/.test(byId.get(id).callFrame.functionName)).sort((a, b) => b[1] - a[1]).slice(0, Number(args.top));
    for (const [id, t] of rows) {
      const chain = [];
      for (let q = parent.get(id), k = 0; q !== undefined && k < 5; q = parent.get(q), k++) chain.push(name(q));
      console.log(`      ${t.toFixed(1).padStart(7)} ms  ${name(id)}  <- ${chain.join(' <- ')}`);
    }
  }
  return ms;
}

/** The page's main-thread tasks from a trace of the arrival (ms): the longest task outside the frame loop after the
 *  release, the longest frame callback after it, and the usual and the longest frame callback before it. (With the GPU
 *  busy the frame callback blocks in its GL calls, so it runs as long as the frame does.) */
function mainTasks(trace) {
  const ev = trace.traceEvents ?? trace;
  const mark = (name) => ev.find((e) => e.name === name && e.cat?.includes('blink.user_timing'));
  const m0 = mark('arrive-start'), m1 = mark('arrive-release'), m2 = mark('arrive-end');
  if (!m0 || !m1 || !m2) return { block: NaN, frameCb: NaN, frameCbBefore: NaN, frameCbBeforeMax: NaN };
  const main = (e) => e.pid === m1.pid && e.tid === m1.tid && e.ph === 'X';
  const tasks = ev.filter((e) => main(e) && e.name === 'RunTask' && e.ts >= m0.ts && e.ts <= m2.ts);
  const rafs = ev.filter((e) => main(e) && e.name === 'FireAnimationFrame' && e.ts >= m0.ts && e.ts <= m2.ts).sort((a, b) => a.ts - b.ts);
  let k = 0;
  tasks.sort((a, b) => a.ts - b.ts);
  for (const t of tasks) {
    while (k < rafs.length && rafs[k].ts < t.ts) k++;
    t.frame = k < rafs.length && rafs[k].ts <= t.ts + t.dur;
  }
  const pre = tasks.filter((t) => t.ts < m1.ts), post = tasks.filter((t) => t.ts >= m1.ts);
  return {
    block: Math.max(0, ...post.filter((t) => !t.frame).map((t) => t.dur)) / 1000,
    frameCb: Math.max(0, ...post.filter((t) => t.frame).map((t) => t.dur)) / 1000,
    frameCbBefore: median(pre.filter((t) => t.frame).map((t) => t.dur)) / 1000,
    frameCbBeforeMax: Math.max(0, ...pre.filter((t) => t.frame).map((t) => t.dur)) / 1000,
  };
}

/** The three longest frame callbacks after the release in a trace taken with the sampling profiler: when each came
 *  (ms after the release), how long it ran, and the functions with the most self time inside it. */
function longFrames(trace) {
  const ev = trace.traceEvents ?? trace;
  const mark = (name) => ev.find((e) => e.name === name && e.cat?.includes('blink.user_timing'));
  const m1 = mark('arrive-release'), m2 = mark('arrive-end');
  if (!m1 || !m2) return ['    (no marks in the trace)'];
  const frames = ev.filter((e) => e.pid === m1.pid && e.tid === m1.tid && e.ph === 'X' && e.name === 'FireAnimationFrame' && e.ts >= m1.ts && e.ts <= m2.ts)
    .sort((a, b) => b.dur - a.dur).slice(0, 3);
  // the main thread's samples: nodes arrive in chunks, each sample a node id and a time step
  const nodes = new Map(), samples = [];
  const starts = new Map(ev.filter((e) => e.name === 'Profile' && e.pid === m1.pid).map((e) => [e.id, e.args.data.startTime]));
  const clock = new Map();
  for (const e of ev) {
    if (e.name !== 'ProfileChunk' || e.pid !== m1.pid || !starts.has(e.id)) continue;
    const d = e.args.data;
    for (const n of d.cpuProfile?.nodes ?? []) nodes.set(`${e.id}:${n.id}`, { ...n.callFrame, parent: n.parent === undefined ? null : `${e.id}:${n.parent}` });
    let t = clock.get(e.id) ?? starts.get(e.id);
    (d.cpuProfile?.samples ?? []).forEach((id, i) => { t += d.timeDeltas[i]; samples.push({ t, dt: d.timeDeltas[i], id: `${e.id}:${id}` }); });
    clock.set(e.id, t);
  }
  const name = (k) => { const f = nodes.get(k); return f ? `${f.functionName || '(anonymous)'} ${(f.url ?? '').split('/').pop().split('?')[0]}:${(f.lineNumber ?? 0) + 1}` : '?'; };
  const out = [];
  for (const f of frames) {
    const self = new Map();
    for (const s of samples) if (s.t > f.ts && s.t <= f.ts + f.dur) self.set(s.id, (self.get(s.id) ?? 0) + s.dt / 1000);
    out.push(`    frame of ${(f.dur / 1000).toFixed(1)} ms, ${Math.round((f.ts - m1.ts) / 1000)} ms after the release:`);
    for (const [k, t] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 9)) {
      const up = [];
      for (let q = nodes.get(k)?.parent, i = 0; q && i < 3; q = nodes.get(q)?.parent, i++) up.push(name(q));
      out.push(`      ${t.toFixed(1).padStart(6)} ms  ${name(k)}  <- ${up.join(' <- ')}`);
    }
  }
  return out;
}

/** --gpu with --why: what the browser's GPU process spent the half second after the release on (its events of 2 ms
 *  and more, longest first, with the time each began after the release). */
function gpuEvents(trace) {
  const ev = trace.traceEvents ?? trace;
  const m1 = ev.find((e) => e.name === 'arrive-release' && e.cat?.includes('blink.user_timing'));
  if (!m1) return [];
  const names = new Map(ev.filter((e) => e.ph === 'M' && e.name === 'process_name').map((e) => [e.pid, e.args.name]));
  const rows = ev.filter((e) => e.ph === 'X' && e.pid !== m1.pid && e.dur >= 2000 && e.ts >= m1.ts && e.ts <= m1.ts + 500000 && /GPU/i.test(names.get(e.pid) ?? ''))
    .sort((a, b) => b.dur - a.dur).slice(0, 14);
  return ['    GPU process, events of 2 ms and more in the half second after the release:',
    ...rows.map((e) => `      ${(e.dur / 1000).toFixed(1).padStart(6)} ms  ${e.name} (${e.cat}) at ${Math.round((e.ts - m1.ts) / 1000)} ms`)];
}
