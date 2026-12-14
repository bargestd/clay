// node tools/human/street_bench.mjs [--tag=before] [--people=19] [--levels=close,near] [--views=1280x720,640x360]
//                                   [--rounds=3] [--frames=240] [--base=<url>] [--query=k=v&...]
//                                   [--variants=finish=1;finish=0] [--camera=x,y,z,tx,ty,tz] [--settle=4000] [--port=4298]
// The street-life playground (apps/sandbox/street-life.html) priced as Kobina sees it struggle (7 Dec 2026: "at 19
// people the machine was struggling"): its people at a level, in headless Chromium with Clay's GPU flags, uncapped
// (perf-measure: the Browser pane's frame times are capped to the screen, and hidden it draws nothing). Each case is a
// page of its own (a person's level is fixed when it is made), loaded in the order given and then again in reverse, so
// the machine's drift falls on both sides; in each page, after every person is made and a settling wait, `rounds`
// rounds of `frames` frames: the frame interval (p50, p99, worst), the main thread's ms (the people's update, the
// render), the workers' ms a person (body pose, clothes), draws, triangles, the JS heap and the workers made. A case
// with people=0 is the empty plaza (the floor under everything).
// Out: docs/perf/<date>-street<people>-<tag>.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';
import { browserNote, launchGpuBrowser, today } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const tag = opt('tag', 'before'), people = Number(opt('people', '19'));
const levels = opt('levels', 'close,near').split(','), views = opt('views', '1280x720').split(',');
const rounds = Number(opt('rounds', '3')), nFrames = Number(opt('frames', '240'));
// (--profile: a CPU profile of the main thread over one more round of each case, its heaviest functions printed and the
// profile written beside the result, for DevTools)
const profile = argv.includes('--profile');
const extra = opt('query', '') ? `&${opt('query', '')}` : '';
// (--variants: the same build switched one way and the other, query fragments split by ';', each case run for each,
// the pages of every variant interleaved in the order and its reverse: perf-measure's A/B on one build)
const variants = opt('variants', '') ? opt('variants', '').split(';') : [''];
// (--camera: the free camera put there looking at the second point once everyone is made, e.g. turned half away from the
// plaza, for what the culling saves; the people in view counted)
const cam = opt('camera', '') ? opt('camera', '').split(',').map(Number) : null;
// (--settle: ms waited after everyone is made and the camera put, before the rounds: the eight levels' switches after
// a camera move take a few seconds to land)
const settle = Number(opt('settle', '4000'));
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(here('node_modules/vite/dist/node/index.js'));
  process.env.HMR = '0';
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: Number(opt('port', '4298')), host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = `http://127.0.0.1:${opt('port', '4298')}/`;
}

/** the cases, in order and then in reverse: the empty plaza, then each level at each view */
const cases = [{ people: 0, level: levels[0], view: views[0], variant: '' }, ...levels.flatMap((level) => views.flatMap((view) => variants.map((variant) => ({ people, level, view, variant }))))];
const order = [...cases, ...[...cases].reverse()];
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const r2 = (x) => Math.round(x * 100) / 100;

const browser = await launchGpuBrowser({ uncapped: true });
const runs = [];
try {
  for (const c of order) {
    const [w, h] = c.view.split('x').map(Number);
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    // (every worker the page makes, counted: the inventory's "a worker or more a person")
    await page.addInitScript(() => {
      const W = window.Worker;
      window.__workersMade = 0;
      window.Worker = class extends W { constructor(...a) { super(...a); window.__workersMade++; } };
    });
    const url = `${base}street-life.html?panel=0&people=${c.people}&level=${c.level}&seed=7&sounds=0${extra}${c.variant ? `&${c.variant}` : ''}`;
    const t0 = Date.now();
    // (a loaded machine can take minutes to load the page: playwright's 30 s ended a round of four pages, 14 Dec 2026)
    await page.goto(url, { timeout: 900000 });
    await page.waitForFunction((n) => {
      const s = window.__street;
      return s && s.state.ready && s.people.length >= n;
    }, c.people, { timeout: 900000, polling: 500 }).catch(async (e) => {
      // (9 Dec 2026: a page not ready in 15 min said only "TimeoutError"; now what it was making, what failed, the errors)
      const s = await page.evaluate(() => { const s = window.__street; return s ? { ...s.state, people: s.people.length, waiting: s.people.filter((p) => p.h.waitingToShow).length } : null; }).catch(() => null);
      console.log(`not ready: ${c.people} at ${c.level}, ${((Date.now() - t0) / 1000).toFixed(0)} s:`, JSON.stringify(s), errors.slice(0, 5));
      throw e;
    });
    const readyS = (Date.now() - t0) / 1000;
    if (cam) await page.evaluate((c) => { const s = window.__street; s.camera.position.set(c[0], c[1], c[2]); s.controls.target.set(c[3], c[4], c[5]); s.controls.update(); }, cam);
    // (settle: the first poses, programs compiled, the workers' first replies)
    await page.waitForTimeout(settle);
    const rs = [];
    // (the browser's own count of the main thread's busy time, every task: the frame's callback and every worker's
    // reply handled between frames, which the page's own clock does not see)
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const metric = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    for (let r = 0; r < rounds; r++) {
      const m0 = await metric(), w0 = Date.now();
      const got = await page.evaluate(async ([n, ladderAt]) => {
        const s = window.__street;
        // (Adam's rig workers, when the page has them (src/human/rigPool.ts): their busy time over the round)
        const rp = s.kit?.rigPool ?? null, p0 = rp?.stats() ?? null;
        // (each frame, the ladder's picks against each person's height on the screen: the people whose bodies are on
        // the screen put below the level their height asks for alone (the caps), and the people seen only by their
        // shadow at the finer levels (L0 to L2); per level, the heights of the people on the screen at it. 14 Dec 2026,
        // Kobina's L3 man filling the view)
        // (the ladder's module at the address the page loaded it from (the server's root is apps/sandbox: src is served
        // by its path on disk): the page's own, with its LINES)
        const L = await import(ladderAt).catch(() => null);
        const lad = { frames: 0, onScreen: 0, below: 0, below2: 0, shadowOnly: 0, shadowFine: 0, px: [[], [], [], [], [], []] };
        // (and each one's changes of level over the round, any and into or out of L0 (its live cloth changing hands):
        // Kobina's woman going L0 to L1 and back, 14 Dec 2026)
        const was = new Map(), turns = { all: 0, l0: 0, t0: performance.now() };
        const look = () => {
          lad.frames++;
          for (const p of s.people) {
            const h = p.h, l = h.ladderLevel, w = was.get(p);
            if (w !== undefined && w !== l) { turns.all++; if (w === 0 || l === 0) turns.l0++; }
            was.set(p, l);
            if (!L || !h.inView || l < 0 || !(h.screenPx > 0)) continue;
            if (h.byShadow) { lad.shadowOnly++; if (l <= 2) lad.shadowFine++; continue; }
            const own = L.levelForPx(h.screenPx, L.HIDDEN_LEVEL);
            lad.onScreen++;
            if (l > own) lad.below++;
            if (l > own + 1) lad.below2++;
            lad.px[l].push(h.screenPx);
          }
        };
        await new Promise((ok) => { let k = 0; const f = () => { look(); if (++k >= n) ok(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
        const pq = (xs, p) => { const t = [...xs].sort((a, b) => a - b); return t.length ? Math.round(t[Math.min(t.length - 1, Math.floor(t.length * p))]) : null; };
        // (`lines`: the scale the page's own ladder module has, so the heights' levels here are its)
        const ladder = { lines: L?.LINES?.scale ?? null, turns: { all: turns.all, l0: turns.l0, s: (performance.now() - turns.t0) / 1000 }, onScreen: lad.onScreen / lad.frames, below: lad.below / lad.frames, below2: lad.below2 / lad.frames, shadowOnly: lad.shadowOnly / lad.frames, shadowFine: lad.shadowFine / lad.frames,
          atLevel: lad.px.map((xs) => ({ n: xs.length / lad.frames, p50: pq(xs, 0.5), p90: pq(xs, 0.9), max: xs.length ? Math.round(Math.max(...xs)) : null })) };
        const p1 = rp?.stats() ?? null;
        const take = (a) => a.slice(-Math.min(n, a.length));
        const m = performance.memory;
        return {
          frames: take(s.frames), update: take(s.cpuLog.update), render: take(s.cpuLog.render),
          stats: { ...s.street.stats }, seen: s.people.reduce((a, p) => a + (p.h.inView ? 1 : 0), 0), heapMB: m ? m.usedJSHeapSize / 1048576 : null,
          geometries: s.renderer.info.memory.geometries, textures: s.renderer.info.memory.textures, programs: s.renderer.info.programs?.length ?? null,
          rigPool: p0 && p1 ? { workers: p1.workers, busyMsFrame: (p1.busyMs - p0.busyMs) / n, jobs: p1.frames - p0.frames, stepsFrame: (p1.steps - p0.steps) / n, longestMs: p1.longestMs } : null,
          ladder,
        };
      }, [nFrames, `/@fs${here('src/human/ladder.ts')}`]);
      const m1 = await metric(), wall = (Date.now() - w0) / 1000;
      const busy = (k) => r2(((m1[k] - m0[k]) / wall) * 100);
      rs.push({
        taskBusyPct: busy('TaskDuration'), scriptBusyPct: busy('ScriptDuration'),
        taskMsFrame: r2(((m1.TaskDuration - m0.TaskDuration) * 1000) / nFrames), scriptMsFrame: r2(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / nFrames),
        p50: r2(q(got.frames, 0.5)), p99: r2(q(got.frames, 0.99)), worst: r2(Math.max(...got.frames)),
        updateMs: r2(q(got.update, 0.5)), renderMs: r2(q(got.render, 0.5)), mainMs: r2(q(got.update.map((u, i) => u + got.render[i]), 0.5)),
        rigMs: r2(got.stats.rig), bodyMsEach: r2(got.stats.body), clothesMsEach: r2(got.stats.clothes),
        draws: got.stats.calls, tris: got.stats.tris, seen: got.seen, heapMB: got.heapMB && r2(got.heapMB),
        geometries: got.geometries, textures: got.textures, programs: got.programs, levels: got.stats.levels ?? null,
        rigPool: got.rigPool && { ...got.rigPool, busyMsFrame: r2(got.rigPool.busyMsFrame), stepsFrame: r2(got.rigPool.stepsFrame), longestMs: r2(got.rigPool.longestMs) },
        ladder: { ...got.ladder, onScreen: r2(got.ladder.onScreen), below: r2(got.ladder.below), below2: r2(got.ladder.below2), shadowOnly: r2(got.ladder.shadowOnly), shadowFine: r2(got.ladder.shadowFine), atLevel: got.ladder.atLevel.map((x) => ({ ...x, n: r2(x.n) })) },
      });
    }
    let top = null;
    if (profile) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      await cdp.send('Profiler.start');
      await page.waitForTimeout(4000);
      const { profile: prof } = await cdp.send('Profiler.stop');
      const name = `${c.people}-${c.level}-${c.view}-${runs.length}`;
      mkdirSync(here('.cache/street-prof'), { recursive: true });
      writeFileSync(here(`.cache/street-prof/${name}.cpuprofile`), JSON.stringify(prof));
      // (self time by function: samples × the interval between them)
      const dt = (prof.endTime - prof.startTime) / Math.max(1, prof.samples.length) / 1000, self = new Map();
      const byId = new Map(prof.nodes.map((n) => [n.id, n]));
      for (const id of prof.samples) {
        const n = byId.get(id), f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber + 1}`;
        self.set(k, (self.get(k) ?? 0) + dt);
      }
      const total = (prof.endTime - prof.startTime) / 1000;
      top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, ms]) => ({ fn: k, pct: r2((ms / total) * 100) }));
      console.log(`  main thread profile (${name}), self time as % of wall:`);
      for (const t of top) console.log(`    ${String(t.pct).padStart(6)}%  ${t.fn}`);
    }
    await cdp.detach();
    const workers = await page.evaluate(() => window.__workersMade);
    const shown = await page.evaluate(() => window.__street.people.length);
    if (errors.length) console.warn(`  page errors (${errors.length}): ${errors.slice(0, 3).join(' | ')}`);
    const med = (k) => r2(q(rs.map((x) => x[k]), 0.5));
    const run = { ...c, peopleShown: shown, readyS, workers, top, rounds: rs, taskMsFrame: med('taskMsFrame'), taskBusyPct: med('taskBusyPct'), p50: med('p50'), p99: med('p99'), worst: Math.max(...rs.map((x) => x.worst)), mainMs: med('mainMs'), updateMs: med('updateMs'), renderMs: med('renderMs'), errors: errors.length };
    runs.push(run);
    const l = rs[rs.length - 1];
    console.log(`${c.people ? `${shown} people at ${c.level}` : 'empty plaza'} ${c.view}${c.variant ? ` [${c.variant}]` : ''}: frame p50 ${run.p50} ms, p99 ${run.p99}, worst ${run.worst}; main thread ${run.mainMs} ms in the frame (update ${run.updateMs}, render ${run.renderMs}), ${run.taskMsFrame} ms a frame in all its tasks (busy ${run.taskBusyPct}%); workers a person: body ${l.bodyMsEach} ms, clothes ${l.clothesMsEach} ms; ${l.seen} in view; ${l.draws} draws, ${(l.tris / 1e6).toFixed(2)} M tris, heap ${l.heapMB} MB, ${workers} workers, ${l.textures} textures, ${l.programs} programs (ready in ${readyS} s)${l.rigPool ? `; rig workers ${l.rigPool.workers}: ${l.rigPool.busyMsFrame} ms busy a frame, ${l.rigPool.stepsFrame} steps a frame, longest job ${l.rigPool.longestMs} ms` : ''}${l.ladder.onScreen ? `; ladder: ${l.ladder.onScreen} on the screen a frame, ${l.ladder.below} below their height's level (${l.ladder.below2} two or more), ${l.ladder.shadowOnly} seen by the shadow alone (${l.ladder.shadowFine} of them at L0-L2), tallest a level ${l.ladder.atLevel.slice(0, 5).map((x, i) => `L${i} ${x.max ?? '-'}`).join(' ')} px; changes a minute ${turnsOf([run]).all}, into or out of L0 ${turnsOf([run]).l0}` : ''}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
/** the pages' changes of level a minute over all their rounds: any, and into or out of L0 */
function turnsOf(pages) {
  let all = 0, l0 = 0, sec = 0;
  for (const r of pages) for (const x of r.rounds) if (x.ladder?.turns) { all += x.ladder.turns.all; l0 += x.ladder.turns.l0; sec += x.ladder.turns.s; }
  return { all: sec ? r2((60 * all) / sec) : 0, l0: sec ? r2((60 * l0) / sec) : 0, s: r2(sec) };
}
// (each case's two pages, in order and reversed, side by side; their medians and how far apart they were)
const summary = cases.map((c) => {
  const two = runs.filter((r) => r.people === c.people && r.level === c.level && r.view === c.view && r.variant === c.variant);
  const m = (k) => r2(two.reduce((a, r) => a + r[k], 0) / two.length);
  return { ...c, turns: turnsOf(two), below: r2(two.reduce((a, r) => a + r.rounds.reduce((b, x) => b + (x.ladder?.below ?? 0), 0) / r.rounds.length, 0) / two.length), p50: m('p50'), p99: m('p99'), worst: Math.max(...two.map((r) => r.worst)), mainMs: m('mainMs'), taskMsFrame: m('taskMsFrame'), taskBusyPct: m('taskBusyPct'), updateMs: m('updateMs'), renderMs: m('renderMs'), driftMs: r2(Math.abs(two[0].p50 - (two[1]?.p50 ?? two[0].p50))), last: two[two.length - 1].rounds.at(-1), workers: two[0].workers };
});
const out = here('docs/perf');
mkdirSync(out, { recursive: true });
const file = `${out}/${today()}-street${people}-${tag}.json`;
writeFileSync(file, `${JSON.stringify({
  tool: 'tools/human/street_bench.mjs', date: new Date().toISOString(), tag, browser: browserNote,
  how: `headless Chromium, ANGLE Metal, uncapped (no vsync, no frame limit), deviceScaleFactor 1; each case a page loaded in order and again in reverse; ${rounds} rounds x ${nFrames} frames after all people are made and 4 s; medians`,
  query: extra, variants, camera: cam, summary, runs,
}, null, 1)}\n`);
console.log('\nsummary (the two pages of each case averaged):');
for (const s of summary) console.log(`  ${s.people ? `${s.people} at ${s.level}` : 'empty'} ${s.view}${s.variant ? ` [${s.variant}]` : ''}: p50 ${s.p50} ms, p99 ${s.p99}, worst ${s.worst}; main ${s.mainMs} in the frame (update ${s.updateMs}, render ${s.renderMs}), ${s.taskMsFrame} in all tasks (busy ${s.taskBusyPct}%); drift between the two pages ${s.driftMs} ms${s.people ? `; below their height's level ${s.below}, level changes a minute ${s.turns.all} (into or out of L0 ${s.turns.l0})` : ''}`);
console.log(`→ ${file}`);
