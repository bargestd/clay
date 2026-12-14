// The street playground's walkers in the page (apps/sandbox/street-life.html; Kobina, 14 Dec 2026: "also people walk
// through other people"). Through the measurement queue only: it opens a headless Chrome.
//
//   node --no-turbo-fast-api-calls tools/human/walk_look.mjs --look [--runs=old@40,rust@40,rust@60] [--secs=70]
//        [--out=<dir>] [--port=4613]
//     each run a page (?walk=<kind>&people=<n>, two walkers held to an idle as lone standers), stepped for `secs` of its
//     own time (paused while shot): every frame's people, where the page put them, counted for pairs closer than 0.6 m
//     and 0.5 m and the closest; each walker's seconds stood; and, as they happen, strips of five shots 0.35 s apart
//     from beside (and one from above) of two meeting head on, one overtaking another, one passing a lone stander, one
//     passing a pair (two of each), and, for walk=old, two passing through each other. A summary JSON and the PNGs in
//     <out>
//   node --no-turbo-fast-api-calls tools/human/walk_look.mjs --time [--people=60] [--variants=old,rust,ts]
//        [--rounds=3] [--frames=240] [--port=4613]
//     uncapped, the pages in the variants' order and then reversed: the walking's main-thread ms a frame (window.__walkMs:
//     walk() or crowdStep, the rigs' updates not counted), the people's update ms (cpuLog.update), the frame interval
import { mkdirSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const port = Number(opt('port', '4613'));
const { createServer } = await import(here('node_modules/vite/dist/node/index.js'));
process.env.HMR = '0';
const server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const base = `http://127.0.0.1:${port}/`;
const timing = argv.includes('--time');
const browser = await launchGpuBrowser({ uncapped: timing });
const r3 = (x) => Math.round(x * 1000) / 1000;
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };

async function open(kind, n) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
  await page.goto(`${base}street-life.html?panel=0&people=${n}&seed=7&sounds=0&engineVoices=0&sfxVoices=0&walk=${kind}`, { timeout: 900000 });
  await page.waitForFunction((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, n, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(3000);
  return { page, errors };
}

async function look(kind, n, secs, out) {
  const { page, errors } = await open(kind, n);
  const tag = `${kind}-${n}`;
  await page.screenshot({ path: `${out}/${tag}-overview.png` });
  // (two walkers held to an idle where they are: lone standers, as the panel's Hold makes one)
  await page.evaluate(() => {
    const s = window.__street, W = s.people.filter((p) => p.kind === 'walk');
    for (const p of [W[1], W[Math.floor(W.length / 2)]]) if (p) s.street.hold(p, 'idle');
  });
  await page.evaluate((secs) => {
    const s = window.__street, st = s.street;
    const wl = window.__wl = { t: 0, frames: 0, pairs: 0, o6: 0, o5: 0, min2: Infinity, stood: {}, shots: [], pending: null, strip: false, done: false, last: {}, cool: {}, count: {} };
    const want = { meet: 2, overtake: 2, stander: 2, pair: 2, through: 2 };
    let prev = performance.now();
    const tick = (now) => {
      if (wl.done) return;
      requestAnimationFrame(tick);
      const dt = (now - prev) / 1000;
      prev = now;
      if (st.S.paused) return;
      wl.t += dt; wl.frames++;
      const P = s.people, n = P.length, pos = P.map((p) => [p.h.object.position.x, p.h.object.position.z]);
      for (let i = 0; i < n; i++) {
        const p = P[i];
        if (p.kind === 'walk' && !p.held && p.sp === 0) wl.stood[p.slot] = (wl.stood[p.slot] ?? 0) + dt;
      }
      let ev = null;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = pos[i][0] - pos[j][0], dz = pos[i][1] - pos[j][1], d2 = dx * dx + dz * dz;
        wl.pairs++;
        if (d2 < wl.min2) wl.min2 = d2;
        if (d2 < 0.36) wl.o6++;
        if (d2 < 0.25) wl.o5++;
        if (ev || wl.strip || d2 > 9) continue;
        const a = P[i], b = P[j], la = wl.last[i], lb = wl.last[j];
        if (!la || !lb) continue;
        // (closing: their distance shrinking since the last frame)
        const ex = la[0] - lb[0], ez = la[1] - lb[1], closing = d2 < ex * ex + ez * ez - 1e-6;
        const moving = (p) => p.kind === 'walk' && !p.held && p.sp !== 0;
        const lone = (p) => p.kind === 'walk' && p.held;
        let type = null;
        if (kindOf(a, b) === 'through' && d2 < 0.2) type = 'through';
        else if (moving(a) && moving(b) && a.dir !== b.dir && closing && d2 < 9) type = 'meet';
        else if (moving(a) && moving(b) && a.dir === b.dir && closing && d2 < 4) type = 'overtake';
        else if (((moving(a) && lone(b)) || (moving(b) && lone(a))) && closing && d2 < 6.25) type = 'stander';
        else if (((moving(a) && b.kind === 'stand') || (moving(b) && a.kind === 'stand')) && closing && d2 < 6.25) type = 'pair';
        if (!type || (wl.count[type] ?? 0) >= want[type] || (wl.cool[type] ?? -1e9) > wl.t - 6) continue;
        ev = { type, i, j, at: wl.t, mid: [(pos[i][0] + pos[j][0]) / 2, (pos[i][1] + pos[j][1]) / 2], along: [dx, dz] };
      }
      for (let i = 0; i < n; i++) wl.last[i] = pos[i];
      if (ev) { wl.count[ev.type] = (wl.count[ev.type] ?? 0) + 1; wl.cool[ev.type] = wl.t; wl.pending = ev; wl.strip = true; st.set({ paused: true }); }
      if (wl.t >= secs && !wl.strip) wl.done = true;
    };
    // (two walking through each other: walk=old's fault, shot as evidence)
    function kindOf(a, b) { return a.kind === 'walk' && b.kind === 'walk' && !a.held && !b.held ? 'through' : ''; }
    requestAnimationFrame(tick);
  }, secs);
  // (the strips: the camera fixed beside the two at the event, five shots 0.35 s of the page's time apart, one from above)
  const shots = [];
  for (;;) {
    const st = await page.evaluate(() => ({ done: window.__wl.done, pending: window.__wl.pending, t: window.__wl.t }));
    if (st.pending) {
      const ev = st.pending, k = Math.floor(shots.filter((s) => s.type === ev.type).length / 6);
      const L = Math.hypot(ev.along[0], ev.along[1]) || 1, px = -ev.along[1] / L, pz = ev.along[0] / L;
      const put = (h, off) => page.evaluate(([m, px, pz, h, off]) => {
        const s = window.__street;
        s.camera.position.set(m[0] + px * off, h, m[1] + pz * off);
        s.controls.target.set(m[0], 0.9, m[1]);
        s.controls.update();
      }, [ev.mid, px, pz, h, off]);
      await put(1.7, 4.2);
      for (let f = 0; f < 5; f++) {
        await page.waitForTimeout(250);
        const file = `${tag}-${ev.type}${k}-${f}.png`;
        await page.screenshot({ path: `${out}/${file}` });
        shots.push({ type: ev.type, file, at: r3(ev.at) });
        if (f < 4) {
          await page.evaluate(() => { window.__street.street.set({ paused: false }); });
          await page.waitForTimeout(350);
          await page.evaluate(() => { window.__street.street.set({ paused: true }); });
        }
      }
      await put(7, 3);
      await page.waitForTimeout(250);
      const top = `${tag}-${ev.type}${k}-above.png`;
      await page.screenshot({ path: `${out}/${top}` });
      shots.push({ type: ev.type, file: top, at: r3(ev.at) });
      await page.evaluate(() => {
        const s = window.__street;
        s.camera.position.set(0, 1.7, 9); s.controls.target.set(0, 1.1, 0); s.controls.update();
        window.__wl.pending = null; window.__wl.strip = false; s.street.set({ paused: false });
      });
    } else if (st.done) break;
    await page.waitForTimeout(250);
  }
  const res = await page.evaluate(() => {
    const wl = window.__wl, s = window.__street, W = s.people.filter((p) => p.kind === 'walk' && !p.held);
    return {
      people: s.people.length, walkers: W.length, frames: wl.frames, secs: wl.t, pairFrames: wl.pairs, under06: wl.o6, under05: wl.o5, closest: Math.sqrt(wl.min2),
      stoodEach: W.map((p) => wl.stood[p.slot] ?? 0), shotsBy: wl.count,
    };
  });
  await page.close();
  const stood = res.stoodEach;
  return {
    run: tag, ...res, secs: r3(res.secs), closest: r3(res.closest), stoodMean: r3(stood.reduce((a, b) => a + b, 0) / Math.max(1, stood.length)),
    stoodMost: r3(Math.max(0, ...stood)), stoodEach: stood.map(r3), shots, errors: errors.slice(0, 10),
  };
}

async function time(kind, n, rounds, frames) {
  const { page, errors } = await open(kind, n);
  const got = [];
  for (let r = 0; r < rounds; r++) {
    got.push(await page.evaluate((frames) => new Promise((done) => {
      let k = 0;
      const tick = () => {
        if (++k < frames) { requestAnimationFrame(tick); return; }
        const s = window.__street, take = (a) => a.slice(-frames);
        done({ walk: take(window.__walkMs), update: take(s.cpuLog.update), frames: take(s.frames) });
      };
      requestAnimationFrame(tick);
    }), frames));
  }
  await page.close();
  const all = (k) => got.flatMap((g) => g[k]);
  const w = all('walk'), u = all('update'), f = all('frames');
  return { kind, people: n, frames: w.length, walkMsP50: r3(q(w, 0.5)), walkMsP99: r3(q(w, 0.99)), walkMsMean: r3(w.reduce((a, b) => a + b, 0) / Math.max(1, w.length)), updateMsP50: r3(q(u, 0.5)), frameP50: r3(q(f, 0.5)), errors: errors.slice(0, 5) };
}

try {
  if (timing) {
    const n = Number(opt('people', '60')), rounds = Number(opt('rounds', '3')), frames = Number(opt('frames', '240'));
    const vs = opt('variants', 'old,rust,ts').split(','), order = [...vs, ...[...vs].reverse()], res = [];
    for (const v of order) { const r = await time(v, n, rounds, frames); res.push(r); console.log(JSON.stringify(r)); }
    const by = (v, k) => { const xs = res.filter((r) => r.kind === v).map((r) => r[k]); return r3(xs.reduce((a, b) => a + b, 0) / xs.length); };
    for (const v of vs) console.log(`${v} at ${n}: walking ${by(v, 'walkMsP50')} ms a frame p50 (p99 ${by(v, 'walkMsP99')}, mean ${by(v, 'walkMsMean')}), people's update ${by(v, 'updateMsP50')} ms p50, frame ${by(v, 'frameP50')} ms p50 (mean of its ${order.filter((x) => x === v).length} pages)`);
  } else {
    const out = opt('out', here('.cache/walk-look'));
    mkdirSync(out, { recursive: true });
    const secs = Number(opt('secs', '70')), res = [];
    for (const run of opt('runs', 'old@40,rust@40,rust@60').split(',')) {
      const [kind, n] = run.split('@');
      const r = await look(kind, Number(n), secs, out);
      res.push(r);
      const { stoodEach, shots, ...rest } = r;
      console.log(JSON.stringify({ ...rest, shots: shots.length }));
    }
    writeFileSync(`${out}/walk-look.json`, JSON.stringify(res, null, 1));
    console.log(`shots and walk-look.json in ${out}`);
  }
} finally {
  await browser.close();
  await server.close();
}
