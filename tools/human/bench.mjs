// npm run bench -- <tag> [--presets=low,medium,high,ultra] [--poses=kerb,makola,junction-eye]
//                         [--rounds=2] [--no-flight] [--no-build] [--qset=k:v]
//
// Adam's own work only: the sandbox (apps/sandbox, built by vite.config.ts), measured the way Clay measures
// (perf-measure skill). Clay itself is never built, run or benchmarked here (Kobina, 20 Nov 2026). A before/after is
// two runs of this script, gated by `npm run gate -- <after> --against=<before>`.
// A production build served by `vite preview` (in this repo's .cache), Clay's public folder read in place by the
// sandbox's middleware, in headless Chromium with Clay's launch flags (Clay's tools/lib.mjs).
//
// Per preset (Clay's bench viewports):
//   1. Clay's benchmark flight, as Clay's tools/bench.mjs runs it: time to flyable on a cold cache at 25 Mbit/s and
//      40 ms, then window.__accra.bench() uncapped. This is the result the gate reads (npm run gate).
//   2. The street scene: the camera at Clay's people poses (tools/npc/poses.json), the place stocked, then 240 uncapped
//      frames with street life on and off in turn over `rounds` (as Clay's tools/npc/lifeprof.mjs): frame p50 and p99,
//      draws, triangles, main-thread ms, and life's own stats.
// Results: docs/perf/<date>-<tag>-sandbox-<preset>.json (the flight's fields at the top, as Clay's bench writes
// them, so Clay's gate.mjs reads them; the street rows under `street`).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CLAY_ROOT, HERE, clay, here } from '../clay.mjs';
import { POSES, VIEWPORTS, browserNote, launchGpuBrowser, today, waitForApp } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const tag = argv.find((a) => !a.startsWith('--')) ?? 'phase0';
const presets = opt('presets', 'low,medium,high,ultra').split(',');
const targets = ['sandbox'];
const poseIds = opt('poses', 'kerb,makola,junction-eye').split(',');
const rounds = Number(opt('rounds', '2'));
const qset = opt('qset', '');
const flight = !argv.includes('--no-flight');
const poses = poseIds.map((id) => POSES.find((p) => p.id === id) ?? (() => { throw new Error(`no pose ${id} in Clay's tools/npc/poses.json`); })());
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const TARGETS = {
  sandbox: { config: here('tools/vite.human.config.ts'), out: '.cache/bench-sandbox', port: 4291 },
};
const vite = clay('node_modules/.bin/vite');

// 1. builds
if (!argv.includes('--no-build')) for (const t of targets) {
  log(`build ${t}`);
  execFileSync(vite, ['build', '--configLoader', 'native', '--config', TARGETS[t].config, '--logLevel', 'warn'],
    { cwd: HERE, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, OUT_DIR: TARGETS[t].out } });
}

// 2. preview servers (Vite's own, as Clay's bench)
const { preview } = await import(clay('node_modules/vite/dist/node/index.js'));
const servers = {};
for (const t of targets) {
  const s = await preview({
    configFile: TARGETS[t].config, configLoader: 'native', logLevel: 'warn',
    build: { outDir: here(TARGETS[t].out) }, preview: { port: TARGETS[t].port, host: '127.0.0.1', strictPort: true },
  });
  servers[t] = { s, url: `http://127.0.0.1:${TARGETS[t].port}/` };
}

const browser = await launchGpuBrowser({ uncapped: true });
log(`browser: ${browserNote}; ${browser.version()}`);

async function openPage(t, preset) {
  const ctx = await browser.newContext(VIEWPORTS[preset]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  return { ctx, page, errors };
}
const url = (t, preset) => `${servers[t].url}?harness=1&q=${preset}${qset ? `&qset=${qset}` : ''}`;

/** Clay's benchmark flight, as tools/bench.mjs runs it */
async function runFlight(t, preset) {
  const { ctx, page, errors } = await openPage(t, preset);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (25e6 / 8), uploadThroughput: (5e6 / 8) });
  await page.goto(url(t, preset));
  await waitForApp(page);
  const flyableMs = await page.evaluate(() => window.__accra.flyableMs);
  const bytes = await page.evaluate(() => window.__accra.flyableBytes);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const r = await page.evaluate(() => window.__accra.bench());
  const marker = await page.evaluate(() => window.__adam ?? null);
  await ctx.close();
  return { ...r, flyableMs, initialMB: +(bytes / 1e6).toFixed(2), network: '25 Mbit/s, 40 ms RTT, cold cache', sandbox: marker, errors };
}

/** the street scene: frames at each pose with life on and off, as tools/npc/lifeprof.mjs */
async function runStreet(t, preset) {
  const { ctx, page, errors } = await openPage(t, preset);
  await page.goto(url(t, preset));
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  const frames = () => page.evaluate(async () => {
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, cpu: s.cpuMs?.frame ?? -1, gpuMB: s.gpuMemMB, life: s.life };
  });
  const rows = [];
  for (const p of poses) {
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(5000);
    const on = [], off = [];
    for (let r = 0; r < 3; r++) {
      await page.evaluate(() => window.__accra.life.setEnabled(false)); await page.waitForTimeout(400); off.push(await frames());
      await page.evaluate(() => window.__accra.life.setEnabled(true)); await page.waitForTimeout(1500); on.push(await frames());
    }
    const med = (xs, k) => median(xs.map((x) => x[k]));
    const life = on[on.length - 1].life;
    rows.push({
      pose: p.id, on: +med(on, 'frame').toFixed(3), off: +med(off, 'frame').toFixed(3), p99on: +med(on, 'p99').toFixed(3), p99off: +med(off, 'p99').toFixed(3),
      callsOn: med(on, 'calls'), callsOff: med(off, 'calls'), trisOn: med(on, 'tris'), trisOff: med(off, 'tris'),
      cpuOn: +med(on, 'cpu').toFixed(3), cpuOff: +med(off, 'cpu').toFixed(3), gpuMB: +med(on, 'gpuMB').toFixed(1),
      life: { people: life.people, drawn: life.drawn, draws: life.draws, gpuMB: life.gpuMB, downloadMB: life.downloadMB, stepMs: life.stepMs, frameMs: life.frameMs, snapMs: life.snapMs },
    });
  }
  await ctx.close();
  return { rows, errors };
}

mkdirSync(here('docs/perf'), { recursive: true });
const results = {};
try {
  for (const preset of presets) {
    results[preset] = {};
    for (const t of targets) results[preset][t] = { street: [] };
    if (flight) for (const t of targets) {
      log(`${preset} ${t}: flight`);
      results[preset][t].flight = await runFlight(t, preset);
      const f = results[preset][t].flight;
      log(`  p50 ${f.p50Ms} p99 ${f.p99Ms} worst ${f.worstMs} draws max ${f.drawCallsMax} tris max ${f.trianglesMaxM} M, flyable ${(f.flyableMs / 1000).toFixed(1)} s, errors ${f.errors.length}`);
    }
    for (let r = 0; r < rounds; r++) {
      for (const t of r % 2 ? [...targets].reverse() : targets) {
        log(`${preset} ${t}: street round ${r + 1}`);
        const s = await runStreet(t, preset);
        results[preset][t].street.push(s);
        for (const row of s.rows) log(`  ${row.pose.padEnd(13)} on ${row.on} off ${row.off} ms, draws ${row.callsOff}->${row.callsOn}, tris ${(row.trisOff / 1e6).toFixed(2)}->${(row.trisOn / 1e6).toFixed(2)} M, people ${row.life.people} drawn ${row.life.drawn} in ${row.life.draws} draws`);
      }
    }
    // write each target's result
    for (const t of targets) {
      const R = results[preset][t];
      const file = here('docs/perf', `${today()}-${tag}-${t}-${preset}.json`);
      const out = {
        milestone: `${tag}-${t}`, date: today(), qset, uncapped: true, target: t, browser: browserNote, clayRoot: CLAY_ROOT,
        ...(R.flight ?? { preset }),
        street: { poses: poseIds, rounds: R.street.map((s) => s.rows), errors: R.street.flatMap((s) => s.errors) },
      };
      writeFileSync(file, JSON.stringify(out, null, 1) + '\n');
    }
  }
} finally {
  await browser.close();
  for (const { s } of Object.values(servers)) await s.close();
}
