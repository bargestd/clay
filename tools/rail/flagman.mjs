// The railway's flagman in the game (src/rail/flagmen.ts): shots round him at a crossing on the look server, in headless
// Chromium on the real GPU, muted, every other system as the preset has it. The trains' clock is moved
// (__accra.railClock) so a train comes: at his post, walking out, flagging the road shut, the train passing, walking back.
//   node tools/rail/flagman.mjs shots <tag> [--crossing=5] [--preset=high] [--qset=k:v,...] [--night] [--only=post,flag,...]
//     -> docs/screens/look/flagman-<tag>/<phase>_<view>.jpg
//   node tools/rail/flagman.mjs spawn '<qset1>|<qset2>' [--rounds=2]   his first coming: the long frames from the camera's
//     arrival until 8 s after he shows
//   node tools/rail/flagman.mjs bench '<qset1>|<qset2>' [--crossing=5] [--preset=high] [--rounds=3] [--frames=240]
//     the frame interval uncapped at fixed views of him (flagging), one page per variant, rounds interleaved
//   (him on: flagmen:2 added to any variant that does not set flagmen, --men=N for another count; the presets have 0)
import { launchGpuBrowser } from '../lib.mjs';

const [mode, a1, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const C = Number(opt.crossing ?? 5);
const base = opt.base ?? 'http://127.0.0.1:5271/';
const [W, H] = (opt.size ?? '1920x1080').split('x').map(Number);
const MUTE = 'sounds:0,engineVoices:0,sfxVoices:0';
const out = (p) => `flagman-${a1}/${p}.jpg`;

const timed = mode === 'bench' || mode === 'spawn';
const browser = await launchGpuBrowser({ uncapped: timed });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

async function open(qset) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 2000)); });
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 2000)));
  page.on('response', (r) => { if (r.status() >= 400) errs.push(`${r.status()} ${r.url()}`); });
  // (the flagmen are off on every preset until Adam's spawn fits the frame (Quality.flagmen): on here unless the
  // variant says otherwise)
  const q = [MUTE, /flagmen:/.test(qset ?? '') ? '' : `flagmen:${opt.men ?? 2}`, qset].filter(Boolean).join(',');
  const url = timed ? `${base}?harness=1&q=${opt.preset ?? 'high'}` : `${base}tools/look/run.html?ui=0&q=${opt.preset ?? 'high'}`;
  await page.goto(`${url}&qset=${q}${opt.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 240000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  // (with flagmen off there are no sites: the plan comes from a page with them on, planFirst)
  if (!/flagmen:0/.test(qset ?? '')) await page.waitForFunction(() => !!window.__accra.flagmanSites, null, { timeout: 120000, polling: 250 });
  return { page, errs };
}
/** the plan from a page with flagmen on (the first such variant), once, before rounds that may have them off */
async function planFirst(variants) {
  const { page } = await open(variants.find((v) => !/flagmen:0/.test(v)) ?? '');
  const P = await plan(page);
  await page.close();
  return P;
}

/** the crossing's site, and its next train: when it shuts (s on the trains' clock), when the train is at it, when it opens */
async function plan(page) {
  return page.evaluate(async (c) => {
    const site = window.__accra.flagmanSites().find((s) => s.crossing === c);
    const tt = await import('/src/rail/timetable.ts'), { DATA_ROOT } = await import('/src/data/manifest.ts');
    const { Crossings } = await import('/src/rail/crossings.ts');
    const xc = await Crossings.load(`${DATA_ROOT}rail/crossings.json`);
    const sh = tt.shuttles(await (await fetch(`${DATA_ROOT}rail/routes.json`)).json());
    const route = new Int16Array([xc.route[c]]), rs = new Float64Array([xc.rs[c]]), half = new Float32Array([xc.half[c]]), warn = new Float32Array([xc.warn[c]]), shut = new Uint8Array(1);
    const now = window.__accra.railClock();
    let on = -1, off = -1, pass = -1, best = Infinity;
    for (let t = now + 120; t < now + 6 * 3600; t += 0.5) {
      tt.shutAt(sh, route, rs, half, warn, t, shut);
      if (on < 0) { if (shut[0]) on = t; continue; }
      const d = Math.abs(tt.placeAt(sh[route[0]], t) - rs[0]);
      if (d < best) { best = d; pass = t; }
      if (!shut[0]) { off = t; break; }
    }
    return { site, now, on, pass, off, warn: warn[0] };
  }, C);
}

const man = (page) => page.evaluate((c) => window.__accra.flagmen().men.find((m) => m.crossing === c) ?? null, C);
async function waitFor(page, ok, ms = 60000) {
  const t0 = Date.now();
  for (;;) {
    const m = await man(page);
    if (m && ok(m)) return m;
    if (Date.now() - t0 > ms) return m;
    await page.waitForTimeout(250);
  }
}
const rad = (d) => (d * Math.PI) / 180, deg = (r) => (r * 180) / Math.PI;
/** a camera at (x, y, agl over his ground) looking at (tx, ty, th) over his ground */
function toward(x, y, agl, tx, ty, th) {
  const dx = tx - x, dy = ty - y;
  return [x, y, agl, (deg(Math.atan2(dx, dy)) + 360) % 360, deg(Math.atan2(th - agl, Math.hypot(dx, dy)))];
}
/** the views round him where he stands, facing `face` (compass deg) */
function ring(m) {
  const v = {}, f = m.face;
  const at = (b, d) => [m.x + Math.sin(rad(b)) * d, m.y + Math.cos(rad(b)) * d];
  for (let k = 0; k < 8; k++) { const b = f + k * 45, [x, y] = at(b, 4.5); v[`eye${k * 45}`] = toward(x, y, 1.6, m.x, m.y, 1.15); }
  { const [x, y] = at(f, 2.0); v.face = toward(x, y, 1.6, m.x, m.y, 1.5); }
  { const [x, y] = at(f + 50, 1.7), [hx, hy] = at(f + 90, 0.55); v.hand = toward(x, y, 1.55, hx, hy, 1.4); }
  { const [x, y] = at(f + 140, 1.8), [hx, hy] = at(f + 90, 0.55); v.hand_back = toward(x, y, 1.6, hx, hy, 1.4); }
  { const [x, y] = at(f, 1.6); v.feet = toward(x, y, 1.0, m.x, m.y, 0.05); }
  { const [x, y] = at(f + 90, 1.6); v.feet_side = toward(x, y, 0.9, m.x, m.y, 0.05); }
  for (let k = 0; k < 4; k++) { const b = f + k * 90, [x, y] = at(b, 25); v[`far${k * 90}`] = toward(x, y, 1.7, m.x, m.y, 1.0); }
  { const [x, y] = at(f, 15); v.driver = toward(x, y, 1.3, m.x, m.y, 1.2); }
  { const [x, y] = at(f + 180, 15); v.driver_far = toward(x, y, 1.3, m.x, m.y, 1.2); }
  v.top = [m.x, m.y, 12, 0, -89.9];
  { const [x, y] = at(f + 30, 12); v.oblique = toward(x, y, 9, m.x, m.y, 0.5); }
  { const [x, y] = at(f + 210, 12); v.oblique2 = toward(x, y, 9, m.x, m.y, 0.5); }
  return v;
}

/** a view; with `t`, the trains' clock put there once the view has settled, 0.4 s before the frame is taken */
async function shoot(page, name, v, t) {
  await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), v);
  await page.evaluate(() => window.__accra.idle(30000));
  await page.waitForTimeout(1200);
  if (t !== undefined) { await page.evaluate((c) => window.__accra.railClock(c), t); await page.waitForTimeout(400); }
  const ok = await page.evaluate(async (n) => {
    const u = await new Promise((res) => requestAnimationFrame(() => res((document.getElementById('c') ?? document.querySelector('canvas')).toDataURL('image/jpeg', 0.9))));
    return (await fetch(`/__shot/${n}`, { method: 'POST', body: u })).ok;
  }, out(name));
  console.log(ok ? `docs/screens/look/${out(name)}` : `failed ${name}`);
}

if (mode === 'shots') {
  const only = opt.only ? opt.only.split(',') : null, want = (p) => !only || only.includes(p);
  const { page, errs } = await open(opt.qset ?? '');
  const P = await plan(page);
  console.log(JSON.stringify(P));
  const [px, py] = P.site.post;
  // (at his post, well before the train)
  await page.evaluate((t) => window.__accra.railClock(t), P.on - 90);
  await page.evaluate(([x, y]) => window.__accra.look(x - 8, y - 8, 1.7, 45, -5), [px, py]);
  let m = await waitFor(page, (x) => x.mode === 'post' && x.inView, 120000);
  console.log('post', JSON.stringify(m));
  if (want('post') && m) for (const [k, v] of Object.entries(ring(m))) await shoot(page, `post_${k}`, v);
  // (walking out: the clock to just before the crossing shuts; shots from beside his path)
  await page.evaluate((t) => window.__accra.railClock(t), P.on - 1.5);
  const [rx, ry] = P.site.road, mx = (px + rx) / 2, my = (py + ry) / 2;
  const side = toward(mx + (ry - py) * 0.9, my - (rx - px) * 0.9, 1.6, mx, my, 1.0);
  await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), side);
  if (want('walk')) {
    for (let k = 0; k < 3; k++) {
      await page.waitForTimeout(1500);
      const ok = await page.evaluate(async (n) => {
        const u = await new Promise((res) => requestAnimationFrame(() => res((document.getElementById('c') ?? document.querySelector('canvas')).toDataURL('image/jpeg', 0.9))));
        return (await fetch(`/__shot/${n}`, { method: 'POST', body: u })).ok;
      }, out(`walk_${k}`));
      console.log(ok ? `docs/screens/look/${out(`walk_${k}`)}` : 'failed walk', JSON.stringify(await man(page)));
    }
  }
  m = await waitFor(page, (x) => x.mode === 'flag' && x.raise >= 1, 60000);
  console.log('flag', JSON.stringify(m));
  if (want('flag') && m) for (const [k, v] of Object.entries(ring(m))) await shoot(page, `flag_${k}`, v);
  // (the train at the crossing: from his front and from the driver's eye)
  if (want('train') && m) {
    // (the clock put back before each, so every view is the same moment; then half a second before the crossing
    // opens: the train's tail just off the road's far edge, he still in the road)
    const r = ring(m);
    for (const k of ['driver', 'oblique', 'eye90', 'far0']) await shoot(page, `train_${k}`, r[k], P.pass - 2);
    console.log('train', JSON.stringify(await man(page)));
    for (const k of ['oblique', 'driver']) {
      await shoot(page, `clear_${k}`, r[k], P.off - 0.5);
      console.log('clear', k, JSON.stringify(await man(page)));
    }
  }
  // (walking back once it has gone, and at his post again)
  if (want('back')) {
    await page.evaluate((t) => window.__accra.railClock(t), P.off + 0.5);
    await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), side);
    await page.waitForTimeout(2500);
    const ok = await page.evaluate(async (n) => {
      const u = await new Promise((res) => requestAnimationFrame(() => res((document.getElementById('c') ?? document.querySelector('canvas')).toDataURL('image/jpeg', 0.9))));
      return (await fetch(`/__shot/${n}`, { method: 'POST', body: u })).ok;
    }, out('back_0'));
    console.log(ok ? `docs/screens/look/${out('back_0')}` : 'failed back', JSON.stringify(await man(page)));
    m = await waitFor(page, (x) => x.mode === 'post', 60000);
    console.log('back at post', JSON.stringify(m));
    if (m) for (const k of ['eye0', 'eye90', 'eye180']) await shoot(page, `back_${k}`, ring(m)[k]);
  }
  if (errs.length) console.log('errors:\n' + [...new Set(errs)].join('\n'));
} else if (mode === 'spawn') {
  // (his first coming: the camera 400 m off, then at his crossing; every frame's interval from the jump until 8 s after
  // he is made (or 25 s with none), uncapped; the longest, and how many programs the renderer made meanwhile)
  const variants = a1.split('|'), rounds = Number(opt.rounds ?? 2);
  const P0 = await planFirst(variants);
  for (let r = 0; r < rounds; r++) {
    for (const v of variants) {
      const { page, errs } = await open(v);
      const P = P0;   // (railClock(t) sets the trains' clock outright: the plan's times hold on any page)
      await page.evaluate((t) => window.__accra.railClock(t), P.on - 120);
      const [px, py] = P.site.post;
      await page.evaluate(([x, y]) => window.__accra.look(x - 400, y, 1.7, 90, -3), [px, py]);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(3000);
      const res = await page.evaluate(async ([x, y, on]) => {
        const p0 = window.__accra.stats().programs;
        const t = [];
        let last = performance.now(), stop = false, madeAt = -1;
        const f = () => { const now = performance.now(); t.push(now - last); last = now; if (!stop) requestAnimationFrame(f); };
        requestAnimationFrame(f);
        window.__accra.look(x - 8, y - 8, 1.7, 45, -5);
        const t0 = performance.now();
        for (;;) {
          await new Promise((r) => setTimeout(r, 100));
          const fm = window.__accra.flagmen?.();
          if (madeAt < 0 && fm?.men?.some((m) => m.inView)) madeAt = performance.now() - t0;
          const el = performance.now() - t0;
          if ((madeAt >= 0 && el > madeAt + 8000) || (!on && el > 25000) || el > 60000) break;
        }
        stop = true;
        const s = [...t].sort((a, b) => b - a);
        return { frames: t.length, madeAt: Math.round(madeAt), longest: s.slice(0, 8).map((x) => +x.toFixed(1)), over33: t.filter((x) => x > 33.3).length, over16: t.filter((x) => x > 16.7).length, programs: window.__accra.stats().programs - p0, med: +s[s.length >> 1].toFixed(2) };
      }, [px, py, !/flagmen:0/.test(v)]);
      console.log(`[${v || '(preset)'}] round ${r}: ${JSON.stringify(res)}`);
      if (errs.length) console.log('errors: ' + [...new Set(errs)].join(' | '));
      await page.close();
    }
  }
} else if (mode === 'bench') {
  // (one page per variant at a time; at his post and flagging, close and at 25 m; 240 frames after the page is idle)
  const variants = a1.split('|'), rounds = Number(opt.rounds ?? 3), frames = Number(opt.frames ?? 240);
  const res = {}, extra = {};
  let views = null;
  const P = await planFirst(variants);
  for (let r = 0; r < rounds; r++) {
    for (const v of variants) {
      const { page, errs } = await open(v);
      if (errs.length) console.log(`[${v}] errors:\n` + [...new Set(errs)].join('\n'));
      if (!views) {
        // (his views from the site's own numbers, so they are the same with no flagman made)
        const [rx, ry] = P.site.road, f = (deg(P.site.faceRoad) + 180 + 360) % 360;
        const face = (deg(Math.atan2(Math.sin(P.site.faceRoad), -Math.cos(P.site.faceRoad))) + 360) % 360;
        const m = { x: rx, y: ry, face };
        const rr = ring(m);
        views = { close: rr.face, driver: rr.driver, far: rr.far90, street: [1089.5, -4326.9, 1.7, 77, -3] };
        void f;
      }
      await page.evaluate((t) => window.__accra.railClock(t), P.on + 10);
      for (const [id, pose] of Object.entries(views)) {
        await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), pose);
        await page.evaluate(() => window.__accra.idle(90000));
        // (with flagmen on, frames only once he is made and flagging at his crossing: his kit loads after the city)
        if (!/flagmen:0/.test(v) && id !== 'street') {
          const fm = await waitFor(page, (x) => x.mode === 'flag' && x.raise >= 1, 90000);
          if (!fm) console.log(`[${v}] ${id}: no flagman made`);
        }
        await page.waitForTimeout(2500);
        const m = await page.evaluate(async (n) => {
          const t = [];
          let last = performance.now();
          await new Promise((res) => {
            const f = () => { const now = performance.now(); t.push(now - last); last = now; if (t.length >= n) res(); else requestAnimationFrame(f); };
            requestAnimationFrame(f);
          });
          t.sort((x, y) => x - y);
          const st = window.__accra.stats();
          return { m: t[t.length >> 1], p99: t[Math.floor(t.length * 0.99)], calls: st.calls, tris: st.tris, mem: st.gpuMemMB, cpu: st.cpuMs?.frame, heap: st.heapMB, fm: window.__accra.flagmen?.() ?? null };
        }, frames);
        ((res[id] ??= {})[v] ??= []).push(m.m);
        ((extra[id] ??= {})[v] ??= []).push(m);
      }
      await page.close();
    }
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const id of Object.keys(res)) {
    console.log(`\n${id} (${W}x${H} ${opt.preset ?? 'high'}, median of ${rounds} x ${frames} frames, uncapped)`);
    const b = med(res[id][variants[0]]);
    for (const v of variants) {
      const m = med(res[id][v]), e = extra[id][v][extra[id][v].length - 1];
      console.log(`  ${m.toFixed(2)} ms  ${(m - b >= 0 ? '+' : '') + (m - b).toFixed(2)}  [${res[id][v].map((x) => x.toFixed(2)).join(' ')}]  p99 ${e.p99?.toFixed(2)}  ${v || '(preset)'}` +
        `   draws ${e.calls} tris ${(e.tris / 1e6).toFixed(2)}M gpu ${e.mem?.toFixed(0)} MB main ${e.cpu?.toFixed(2)} ms heap ${e.heap?.toFixed?.(0)}` +
        (e.fm ? `  flagmen ${e.fm.made} ${e.fm.ms} ms ${e.fm.men.map((x) => `${x.mode}/L${x.level}`).join(' ')}` : ''));
    }
  }
}
await browser.close();
