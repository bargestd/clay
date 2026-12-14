// node tools/human/switch_bench.mjs [--people=40] [--variants=switchpose=1;switchpose=0] [--pages=2] [--seconds=40]
//                                   [--port=4421] [--base=<url>] [--query=k=v&...] [--uncapped] [--tag=switch]
// A person's switch of its body's level, as Kobina saw it (14 Dec 2026: "switching takes a while and while it's about
// the happen the char at the current LOD stop the movement anim and glides"): the street-life playground's crowd on the
// ladder, the camera swept from 2.5 m to 70 m off the plaza's middle and back (evenly in the log of the distance, so as
// long in each level's band), so its people cross every level's line both ways. Each page, after its people are made:
//  - each person in view and drawn, walking: the time between its poses drawn (Human.posesShown), each such stretch
//    over which it was carried 2 cm or more kept, and whether a switch of its body was on its way in it. A person
//    standing still in its last pose while carried shows as a long stretch (a switch's whole time, before the fix);
//  - each switch of a body's level shown, its parts timed (Human.switchLog: the fit, the layer, the programs, its first
//    pose, the page's own time showing it);
//  - the frame intervals.
// The variants (query fragments split by ';') are pages of the same build, in the order given and then reversed, `pages`
// times each (A B B A). Out: docs/perf/<date>-switch<people>-<tag>.json, and a summary a variant.
import { mkdirSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';
import { browserNote, launchGpuBrowser, today } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '40')), pages = Number(opt('pages', '2')), seconds = Number(opt('seconds', '40'));
const variants = opt('variants', 'switchpose=1;switchpose=0').split(';');
const tag = opt('tag', 'switch'), extra = opt('query', '') ? `&${opt('query', '')}` : '';
const uncapped = argv.includes('--uncapped');
let base = opt('base', '');
let server = null;
if (!base) {
  const port = Number(opt('port', '4421'));
  const { createServer } = await import(here('node_modules/vite/dist/node/index.js'));
  process.env.HMR = '0';
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = `http://127.0.0.1:${port}/`;
}

const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const r1 = (x) => Math.round(x * 10) / 10;
/** the body's levels, finest first (hair/lod.ts BodyLevel) */
const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
const stats = (xs) => ({ n: xs.length, p50: r1(q(xs, 0.5)), p90: r1(q(xs, 0.9)), p99: r1(q(xs, 0.99)), max: r1(xs.length ? Math.max(...xs) : 0) });

// (A B B A ...: each variant's pages in the order given, then reversed)
const order = [];
for (let k = 0; k < pages; k++) order.push(...(k % 2 ? [...variants].reverse() : variants));

const browser = await launchGpuBrowser({ uncapped });
const runs = [];
try {
  for (const variant of order) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /switch|fit|outfit|layer/.test(m.text()))) errors.push(m.text()); });
    const url = `${base}street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0&engineVoices=0&sfxVoices=0${extra}${variant ? `&${variant}` : ''}`;
    const t0 = Date.now();
    // (a loaded machine can take minutes to load the page)
    await page.goto(url, { timeout: 900000 });
    await page.waitForFunction((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people, { timeout: 900000, polling: 500 });
    const readyS = (Date.now() - t0) / 1000;
    await page.waitForTimeout(5000);
    const got = await page.evaluate((sec) => new Promise((ok) => {
      const s = window.__street, cam = s.camera, ctl = s.controls;
      for (const p of s.people) p.h.switchLog.length = 0;
      const near = 2.5, far = 70, period = 20, track = new Map(), gaps = [], frames = [];
      let start = -1, last = -1;
      const f = (now) => {
        if (start < 0) start = now;
        const t = (now - start) / 1000;
        // (the camera on the +z axis looking at the plaza's middle, evenly in the log of its distance, out and back)
        const ph = (t % period) / period, tri = ph < 0.5 ? 2 * ph : 2 - 2 * ph, d = near * Math.pow(far / near, tri);
        cam.position.set(0, 1.7, d);
        ctl.target.set(0, 1.1, 0);
        ctl.update();
        if (last >= 0) frames.push(now - last);
        last = now;
        for (const p of s.people) {
          const h = p.h, o = h.object, m = o.matrixWorld.elements;
          if (!o.visible || !h.inView || h.ladderLevel < 0 || h.ladderLevel >= 5) { track.delete(h); continue; }
          // (a switch on its way: the body's level shown is not the one asked)
          const sw = h.form !== h.formAsked, n = h.posesShown, x = m[12], z = m[14];
          let tr = track.get(h);
          if (!tr) { track.set(h, { n, at: now, x, z, moved: 0, sw }); continue; }
          tr.moved += Math.hypot(x - tr.x, z - tr.z);
          tr.x = x; tr.z = z;
          if (sw) tr.sw = true;
          if (n !== tr.n) {
            if (tr.moved >= 0.02) gaps.push([now - tr.at, tr.sw ? 1 : 0, h.ladderLevel, h.step?.poseHz ?? 0]);
            tr.n = n; tr.at = now; tr.moved = 0; tr.sw = sw;
          }
        }
        if (t < sec) { requestAnimationFrame(f); return; }
        // (stretches still open at the end: kept as they stand)
        for (const [h, tr] of track) if (tr.moved >= 0.02) gaps.push([now - tr.at, tr.sw ? 1 : 0, h.ladderLevel, h.step?.poseHz ?? 0, 1]);
        const switches = s.people.flatMap((p) => p.h.switchLog.map((x) => ({ ...x })));
        ok({ gaps, frames, switches });
      };
      requestAnimationFrame(f);
    }), seconds);
    const fr = got.frames.slice(Math.min(got.frames.length, 120));
    const all = got.gaps.map((g) => g[0]), inSw = got.gaps.filter((g) => g[1]).map((g) => g[0]), outSw = got.gaps.filter((g) => !g[1]).map((g) => g[0]);
    // (over its level's own pose interval and two frames: a stretch standing still that the level's rate does not explain)
    const over = got.gaps.filter((g) => g[0] > (g[3] > 0 ? 1000 / g[3] : 0) + 2 * (q(fr, 0.5) || 16.7) + 100);
    const sum = (xs) => xs.reduce((a, b) => a + b, 0);
    const parts = ['wait', 'fit', 'fitWorker', 'form', 'warm', 'next', 'away', 'nextSeen', 'pose', 'apply', 'total'];
    const sw = Object.fromEntries(parts.map((k) => [k, stats(got.switches.map((x) => x[k]).filter((v) => typeof v === 'number'))]));
    // (what the programs' warm waited on, where the page records it (warmPrograms.ts WarmInfo): its time behind the
    // other people's warms, how many were ahead, its compiles, programs, first uses and frames)
    const wi = got.switches.map((x) => x.warmInfo).filter(Boolean);
    const warmOn = Object.fromEntries(['queuedMs', 'ahead', 'steps', 'programs', 'uses', 'pumps'].map((k) => [k, stats(wi.map((w) => w[k]))]));
    const run = {
      variant, readyS: r1(readyS), errors: errors.slice(0, 8),
      frame: { p50: r1(q(fr, 0.5)), p99: r1(q(fr, 0.99)), worst: r1(fr.length ? Math.max(...fr) : 0), n: fr.length },
      still: { all: stats(all), inSwitch: stats(inSw), noSwitch: stats(outSw), over: over.length, overInSwitch: over.filter((g) => g[1]).length, overMs: r1(sum(over.map((g) => g[0]))), longest: [...got.gaps].sort((a, b) => b[0] - a[0]).slice(0, 8).map((g) => ({ ms: r1(g[0]), inSwitch: !!g[1], level: g[2], poseHz: g[3], open: !!g[4] })) },
      switches: { n: got.switches.length, parts: sw, warmOn, finer: stats(got.switches.filter((x) => LEVELS.indexOf(x.to) < LEVELS.indexOf(x.from)).map((x) => x.total)), coarser: stats(got.switches.filter((x) => LEVELS.indexOf(x.to) > LEVELS.indexOf(x.from)).map((x) => x.total)) },
      raw: { switches: got.switches },
    };
    runs.push(run);
    console.log(`${variant || '(none)'}: ready ${run.readyS} s; frame p50 ${run.frame.p50} ms, p99 ${run.frame.p99}, worst ${run.frame.worst}; between poses while carried: ${run.still.all.n} stretches, p99 ${run.still.all.p99} ms, max ${run.still.all.max}; in a switch ${run.still.inSwitch.n}, p50 ${run.still.inSwitch.p50}, p99 ${run.still.inSwitch.p99}, max ${run.still.inSwitch.max}; over the level's rate ${run.still.over} (${run.still.overInSwitch} in a switch, ${run.still.overMs} ms in all); switches ${run.switches.n}: total p50 ${sw.total.p50} p90 ${sw.total.p90} max ${sw.total.max}; fit ${sw.fit.p50}/${sw.fit.p90} (its worker ${sw.fitWorker.p50}/${sw.fitWorker.p90}), form ${sw.form.p50}/${sw.form.p90}, warm ${sw.warm.p50}/${sw.warm.p90}, next ${sw.next.p50}/${sw.next.p90}${sw.nextSeen.n ? ` (in view ${sw.nextSeen.p50}/${sw.nextSeen.p90} max ${sw.nextSeen.max}; out of view max ${sw.away.max})` : ''}, pose ${sw.pose.p50}/${sw.pose.p90}, apply ${sw.apply.p50}/${sw.apply.p90} max ${sw.apply.max}${wi.length ? `; the warm (p50/p90): behind others ${warmOn.queuedMs.p50}/${warmOn.queuedMs.p90} ms with ${warmOn.ahead.p50}/${warmOn.ahead.p90} ahead, compiles ${warmOn.steps.p50}/${warmOn.steps.p90}, programs ${warmOn.programs.p50}/${warmOn.programs.p90}, first uses ${warmOn.uses.p50}/${warmOn.uses.p90}, frames ${warmOn.pumps.p50}/${warmOn.pumps.p90}` : ''}; errors ${errors.length}${errors.length ? `: ${errors.slice(0, 2).join(' | ')}` : ''}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
const out = here(`docs/perf/${today()}-switch${people}-${tag}.json`);
mkdirSync(here('docs/perf'), { recursive: true });
writeFileSync(out, JSON.stringify({ tool: 'tools/human/switch_bench.mjs', browser: browserNote, people, seconds, uncapped, variants, order, levels: LEVELS, runs }, null, 1));
console.log(`written ${out}`);
