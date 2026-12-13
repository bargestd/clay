// node tools/human/wardrobe/live_still.mjs <capture dir> [--secs=4] [--jobs=N] [--only=a,b] [--poses=rest,arms,stride]
//                                         [--json=<file>] [--points=N] [--ablate] [--detail=N] [--patch=<module>]
// The live cloth in still air (ADR-0043; Kobina, 29 Nov: "NOTHING should run when it's not needed"): each garment
// captured by live_capture.mjs stepped by the solver (src/human/wardrobe/runtime/live.ts) at 60 Hz with no wind, held
// in each pose, as the editor's worker steps it. Once the cloth has fallen and swung (from `--from` s, 2 by default)
// nothing moves it, so every point still moving is the solver arguing with itself. For each garment and pose: when it
// sleeps by its own tests (LIVE.sleepAfter, the hard stop, left out), the points still moving more than LIVE.still a
// frame after `--from`, the most any moved, and the worst points with what holds them (its skin vertex's changes, its
// edges, what carries it), to find each argument's cause. --ablate: each arguing run again with each of the solver's
// parts (its bending, its tethers, the skin, its stretch, the air) left out from `--from`, the one that stills it named.
// --walk: the walk clip captured by live_capture.mjs --walk instead: each garment's jitter (its cloth's move against its
// skinned garment's, back and forth: the second difference a frame), its points inside the skin, its most stretched
// edge, then its last pose held 4 s in still air (when it sleeps, the most a point moves after 3 s).
// Exit 1 when a garment never sleeps by its own tests or a point moves more than 1 mm a frame after `--from`.
import { isMainThread, parentPort, workerData, Worker } from 'node:worker_threads';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';

const unpack = (v) => {
  if (v && typeof v === 'object' && v.__ta) { const b = Buffer.from(v.b64, 'base64'); const C = globalThis[v.__ta]; return new C(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  if (Array.isArray(v)) return v.map(unpack);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]));
  return v;
};

if (isMainThread) {
  const argv = process.argv.slice(2);
  const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const dir = argv.find((a) => !a.startsWith('--'));
  if (!dir) { console.error('usage: live_still.mjs <capture dir> [--secs=4] [--jobs=N] [--only=a,b]'); process.exit(2); }
  const secs = +opt('secs', 4), from = +opt('from', 2), only = opt('only', '').split(',').filter(Boolean), points = +opt('points', 4);
  const poses = opt('poses', 'rest,arms,stride').split(',');
  const walk = argv.includes('--walk');
  const files = readdirSync(dir).filter((f) => (walk ? /^\d+\.walk\.json$/ : /^\d+\.json$/).test(f)).sort((a, b) => parseInt(a) - parseInt(b));
  const jobs = [];
  if (walk) for (const f of files) {
    const head = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (!only.length || only.some((o) => head.id.includes(o))) jobs.push({ file: join(dir, f), id: head.id, pose: 'walk', walk: true });
  }
  if (!walk) 
  for (const f of files) {
    const head = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    if (only.length && !only.some((o) => head.id.includes(o))) continue;
    for (const p of poses) if (p === 'rest' || head.guides[p]) jobs.push({ file: join(dir, f), id: head.id, pose: p });
  }
  const n = Math.max(1, Math.min(+opt('jobs', availableParallelism() - 1), jobs.length));
  const results = [];
  let next = 0, done = 0;
  const t0 = Date.now();
  await Promise.all(Array.from({ length: n }, () => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { dir, secs, from, points, ablate: argv.includes('--ablate'), patch: opt('patch', '') ? resolvePath(opt('patch', '')) : '' } });
    const feed = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); resolve(); } };
    w.on('message', (r) => { results.push(r); done++; process.stdout.write(`\r${done}/${jobs.length}  `); feed(); });
    w.on('error', reject);
    feed();
  })));
  process.stdout.write(`\r${jobs.length} runs in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
  if (walk) {
    results.sort((a, b) => a.id.localeCompare(b.id));
    for (const r of results) console.log(`${r.id.replace('bespoke/adult/', '').padEnd(36)} jitter p99 ${r.jitterP99.toFixed(2).padStart(5)} max ${r.jitterMax.toFixed(1).padStart(5)} mm, over 5 mm ${String(r.buzz).padStart(4)}  inside>5mm ${String(r.inside).padStart(5)} deepest ${r.deepMm.toFixed(1).padStart(5)} mm  stretch ${r.stretch.toFixed(2)}  then sleeps ${r.asleep < 0 ? 'never' : `${r.asleep.toFixed(2)} s`}, worst after 3 s ${r.worstMm.toFixed(2)} mm`);
    const json = opt('json', '');
    if (json) writeFileSync(json, JSON.stringify({ runs: results }, null, 1));
    process.exit(0);
  }
  const missing = results.filter((r) => r.missing);
  for (const r of missing) console.log(`${r.id} ${r.pose}: captured wrong (${r.missing}), left out`);
  results.splice(0, results.length, ...results.filter((r) => !r.missing));
  results.sort((a, b) => b.worstMm - a.worstMm || (b.asleep < 0) - (a.asleep < 0));
  const bad = results.filter((r) => r.asleep < 0 || r.worstMm > 1);
  const fmt = (r) => `${r.id.replace('bespoke/adult/', '').padEnd(36)} ${r.pose.padEnd(6)} sleeps ${r.asleep < 0 ? 'never' : `${r.asleep.toFixed(2)} s`.padStart(6)}  worst ${r.worstMm.toFixed(2).padStart(6)} mm  moving ${String(r.restless).padStart(4)} pts  frames>1mm ${String(r.jumpFrames).padStart(3)}  back-and-forth ${r.oscMm.toFixed(3).padStart(6)} mm/frame ${String(r.osc).padStart(4)} pts`;
  console.log(results.map(fmt).join('\n'));
  console.log(`\n${results.length} runs; ${bad.length} argue (never sleep by their own tests or move over 1 mm after ${from} s); sleeping by ${Math.max(0, ...results.filter((r) => r.asleep >= 0).map((r) => r.asleep)).toFixed(2)} s at the latest`);
  for (const r of bad.slice(0, +opt('detail', 12))) {
    console.log(`\n${r.id} ${r.pose}:`);
    if (r.without) console.log(`  without: ${Object.entries(r.without).map(([k, w]) => `${k} ${w.oscMm} mm/${w.osc}`).join(', ')}`);
    for (const p of r.worst) console.log(`  v${p.v} ${p.mm} mm, ${p.frames} frames, back and forth ${p.back} mm a frame; at ${p.at.join(', ')}; skin vertex changed ${p.flips}×${p.skins.length ? ` (${p.skins.join(' ')})` : ''}; edges ${p.edges}; carried ${p.carry}; has ${p.has}; w ${p.w} (median ${r.medianW})`);
  }
  const json = opt('json', '');
  if (json) writeFileSync(json, JSON.stringify({ secs, from, runs: results }, null, 1));
  process.exit(bad.length ? 1 : 0);
} else {
  await import('../ts_hooks.mjs');
  // (LIVE_TS: another copy of the solver, an older one to compare with)
  const { LiveOutfit, LIVE } = await import(process.env.LIVE_TS ? resolvePath(process.env.LIVE_TS) : '../../../src/human/wardrobe/runtime/live.ts');
  const { dir, secs, from, points } = workerData;
  // (--patch=<module>: its patch(garment, LIVE) applied to each garment made, a change tried before it is the solver's)
  const patch = workerData.patch ? (await import(workerData.patch)).patch : null;
  // (a walk's capture has its own bodies, walk-body.json)
  const bodies = existsSync(join(dir, 'body.json')) ? unpack(JSON.parse(readFileSync(join(dir, 'body.json'), 'utf8'))) : null;
  const cache = new Map();
  let walkBody = null;
  parentPort.on('message', (job) => {
    if (job.walk) { parentPort.postMessage(walkRun(job)); return; }
    const out = run(job, null);
    // (an argument: which of the solver's parts, left out from `from`, stills it)
    if (workerData.ablate && (out.asleep < 0 || out.worstMm > 1)) {
      out.without = {};
      for (const part of ['bend', 'tether', 'collide', 'stretch', 'air']) { const r = run(job, part); out.without[part] = { oscMm: r.oscMm, osc: r.osc }; }
    }
    parentPort.postMessage(out);
  });
  globalThis.__walkRun = (job) => {
    walkBody ??= unpack(JSON.parse(readFileSync(join(dir, 'walk-body.json'), 'utf8')));
    const f = unpack(JSON.parse(readFileSync(job.file, 'utf8')));
    const target = f.order.findIndex((x) => x === job.id || x.startsWith(`worn/${job.id}/`));
    const keep = LIVE.sleepAfter;
    LIVE.sleepAfter = Infinity;
    const o = new LiveOutfit(f.specs, walkBody.setup);
    const g = o.garments[target];
    if (patch && g) patch(g, LIVE);
    const out = { id: job.id, pose: 'walk', jitterP99: 0, jitterMax: 0, buzz: 0, inside: 0, deepMm: 0, stretch: 0, asleep: -1, worstMm: 0 };
    if (!g) { LIVE.sleepAfter = keep; return out; }
    const B = walkBody.frames, n = g.n, N = B.length, air = (t) => ({ wind: [0, 0, 0], gust: 0, time: t });
    o.setBody(B[0].pos, B[0].nrm); o.setGuides(f.guides[0]); o.reset();
    const pts = Array.from(g.free).filter((v) => g.lead[v] < 0);
    const r1 = new Float64Array(3 * n), r2 = new Float64Array(3 * n), d2s = [];
    const stitch = new Uint8Array(g.ea.length);
    for (let e = 0; e < g.ea.length; e++) stitch[e] = g.el0[e] <= LIVE.stitch + 1e-9 ? 1 : 0;
    let t = 0;
    for (let fr = 1; fr < N; fr++) {
      o.setBody(B[fr].pos, B[fr].nrm); o.setGuides(f.guides[fr]);
      const dt = 1 / 30;
      for (let k = 0; k < 2; k++) { t += dt / 2; o.step(dt / 2, air(t), [target], k / 2, (k + 1) / 2); }
      const body = o.body;
      for (const v of pts) {
        const i = 3 * v, rx = g.x[i] - g.g1[i], ry = g.x[i + 1] - g.g1[i + 1], rz = g.x[i + 2] - g.g1[i + 2];
        if (fr >= 3) { const d = Math.hypot(rx - 2 * r1[i] + r2[i], ry - 2 * r1[i + 1] + r2[i + 1], rz - 2 * r1[i + 2] + r2[i + 2]); d2s.push(d); if (d > 0.005) out.buzz++; }
        r2[i] = r1[i]; r2[i + 1] = r1[i + 1]; r2[i + 2] = r1[i + 2]; r1[i] = rx; r1[i + 1] = ry; r1[i + 2] = rz;
        const b = body.search(g.x[i], g.x[i + 1], g.x[i + 2], 1);
        if (b >= 0) {
          const sd = (g.x[i] - body.pos[3 * b]) * body.nrm[3 * b] + (g.x[i + 1] - body.pos[3 * b + 1]) * body.nrm[3 * b + 1] + (g.x[i + 2] - body.pos[3 * b + 2]) * body.nrm[3 * b + 2];
          if (sd < -0.005) { out.inside++; out.deepMm = Math.max(out.deepMm, -sd * 1000); }
        }
      }
      for (let e = 0; e < g.ea.length; e++) {
        if (stitch[e]) continue;
        const a = 3 * g.ea[e], b = 3 * g.eb[e], l = Math.hypot(g.x[a] - g.x[b], g.x[a + 1] - g.x[b + 1], g.x[a + 2] - g.x[b + 2]);
        out.stretch = Math.max(out.stretch, l / g.el0[e]);
      }
    }
    d2s.sort((a, b) => a - b);
    out.jitterP99 = (d2s[Math.floor(0.99 * d2s.length)] ?? 0) * 1000; out.jitterMax = (d2s[d2s.length - 1] ?? 0) * 1000;
    // (then held in still air)
    const t0 = t;
    for (let k = 0; k < 240; k++) {
      const before = g.x.slice();
      t += 1 / 60;
      o.step(1 / 60, air(t), [target]);
      if (out.asleep < 0 && o.asleepOf([target])) out.asleep = t - t0;
      if (t - t0 >= 3) for (const v of pts) { const i = 3 * v; out.worstMm = Math.max(out.worstMm, 1000 * Math.hypot(g.x[i] - before[i], g.x[i + 1] - before[i + 1], g.x[i + 2] - before[i + 2])); }
    }
    LIVE.sleepAfter = keep;
    return out;
  };
  function run(job, off) {
    let f = cache.get(job.file);
    if (!f) { cache.clear(); f = unpack(JSON.parse(readFileSync(job.file, 'utf8'))); cache.set(job.file, f); }
    // (a garment made on the wearer is fitted as worn/<id>/<n>: driver.ts wornAs)
    const target = f.order.findIndex((x) => x === job.id || x.startsWith(`worn/${job.id}/`));
    // (not in its fit: the capture took the outfit before, live_capture.mjs waits for it now. Left out, named)
    if (target < 0) return { id: job.id, pose: job.pose, asleep: -1, worstMm: 0, restless: 0, jumpFrames: 0, worst: [], medianW: 0, missing: `not in its fit, ${f.order.join(', ')}` };
    // (its pose's guides another garment's than its rest shape: the capture caught them apart)
    const gs = job.pose === 'rest' ? null : f.guides[job.pose];
    if (gs && f.specs.some((s, i) => s && gs[i] && gs[i].length !== s.positions.length)) return { id: job.id, pose: job.pose, asleep: -1, worstMm: 0, restless: 0, jumpFrames: 0, worst: [], medianW: 0, missing: `${job.pose}'s guides are another garment's than its rest` };
    const keep = LIVE.sleepAfter;
    LIVE.sleepAfter = Infinity;
    const o = new LiveOutfit(f.specs, bodies.setup);
    if (job.pose !== 'rest') { const b = bodies.poses[job.pose]; o.setBody(b.pos, b.nrm); o.setGuides(f.guides[job.pose]); o.reset(); }
    const g = o.garments[target];
    if (patch && g) patch(g, LIVE);
    const out = { id: job.id, pose: job.pose, asleep: -1, worstMm: 0, restless: 0, jumpFrames: 0, worst: [], medianW: 0 };
    // (not simulated: skinned, it never moves)
    if (!g) { LIVE.sleepAfter = keep; return { ...out, asleep: 0, skinned: true }; }
    const dt = 1 / 60, frames = Math.round(secs / dt), n = g.n;
    const moves = new Float64Array(n), counts = new Uint32Array(n), flips = new Uint32Array(n), skins = Array.from({ length: n }, () => new Set()), hasSeen = Array.from({ length: n }, () => new Set());
    // (back and forth: the path each point went after `from` less how far it got, a frame)
    const path = new Float64Array(n), at0 = new Float64Array(3 * n);
    let t = 0, counted = 0;
    for (let k = 0; k < frames; k++) {
      t += dt;
      if (off && t >= from && g[off] !== noop) g[off] = noop;
      const before = g.x.slice(), near = g.near.slice();
      o.step(dt, { wind: [0, 0, 0], gust: 0, time: t }, [target]);
      if (out.asleep < 0 && o.asleepOf([target])) out.asleep = t;
      if (t < from) continue;
      if (!counted++) at0.set(g.x);
      let jump = false;
      for (let v = 0; v < n; v++) {
        if (g.lead[v] >= 0) continue;
        const i = 3 * v, d = Math.hypot(g.x[i] - before[i], g.x[i + 1] - before[i + 1], g.x[i + 2] - before[i + 2]);
        if (near[v] !== g.near[v]) { flips[v]++; skins[v].add(near[v]); skins[v].add(g.near[v]); }
        hasSeen[v].add(g.has[v]);
        path[v] += d;
        if (d > LIVE.still) { counts[v]++; if (d > moves[v]) moves[v] = d; if (d > 0.001) jump = true; }
      }
      if (jump) out.jumpFrames++;
    }
    let osc = 0, oscMost = 0;
    const back = new Float64Array(n);
    for (let v = 0; v < n; v++) {
      if (g.lead[v] >= 0) continue;
      const i = 3 * v, net = Math.hypot(g.x[i] - at0[i], g.x[i + 1] - at0[i + 1], g.x[i + 2] - at0[i + 2]);
      back[v] = Math.max(0, path[v] - net) / Math.max(1, counted - 1);
      if (back[v] > LIVE.still / 4) osc++;
      if (back[v] > oscMost) oscMost = back[v];
    }
    out.osc = osc; out.oscMm = +(oscMost * 1000).toFixed(3);
    const edges = new Uint32Array(n);
    for (let e = 0; e < g.ea.length; e++) { edges[g.ea[e]]++; edges[g.eb[e]]++; }
    const ws = Array.from(g.free, (v) => g.w[v]).sort((a, b) => a - b);
    out.medianW = Math.round(ws[ws.length >> 1] ?? 0);
    const moving = [];
    for (let v = 0; v < n; v++) if (counts[v]) moving.push(v);
    out.restless = moving.length;
    out.worstMm = moving.length ? Math.max(...moving.map((v) => moves[v])) * 1000 : 0;
    moving.sort((a, b) => moves[b] - moves[a]);
    out.worst = moving.slice(0, points).map((v) => ({ v, mm: +(moves[v] * 1000).toFixed(2), frames: counts[v], at: [...g.x.slice(3 * v, 3 * v + 3)].map((x) => +x.toFixed(3)), back: +(back[v] * 1000).toFixed(3), flips: flips[v], skins: [...skins[v]].slice(0, 4), edges: edges[v], carry: +g.carry[v].toFixed(2), has: [...hasSeen[v]].join('/'), w: Math.round(g.w[v]) }));
    LIVE.sleepAfter = keep;
    return out;
  }
}
function noop() {}

/** the walk clip at 30 frames a second (each frame stepped in two parts, as the editor's worker steps it), then its
 *  last pose held 4 s in still air */
function walkRun(job) {
  return globalThis.__walkRun(job);
}
