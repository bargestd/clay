// What stops the FULL game while it loads and in the seconds after, in a browser without a window: every shader program with the thing it draws, when it was made,
// when it was first drawn into each kind of target, and every time the page stood still, with what was in it.
//   tools/look/turn.sh run <name> node tools/look/loadgame.mjs [--q=high] [--cold] [--update] [--each] [--night] [--secs=20] [--at=labadi|start|x,y,agl,heading,pitch] [--all] [--profile] [--trace] [--blink=<folder>] [--screen=<file>] [--limit=150]
//   --cold   a mark in every shader that no cache knows, another each run: a first visit. Without it macOS hands back the pipelines it made before: a visit after that.
//            A program made is not finished: its pipeline is made at the first draw, once for each kind of target (docs/research/water-play/PLAN.md, "First sight of the sea")
//   --update the first visit with a new build: the loading screen stays until all is drawn, whatever the caches hold
//   --each   the graphics process asked for an answer after every first draw: how long each one takes by itself (the run is slower for it)
//   --secs   how long to watch after the loading screen has gone; --all lists every program, not only those first drawn after it
//   --profile what the page's own thread did in each stop, by function; --trace what the graphics process did in it, by its longest pieces of work
//   --blink  every frame of the first --secs kept small, and the parts of the picture that go and are back within 0.7 s told, the worst as pictures in the
//            folder: before, without, after. (What moves by itself is told too: people, waves)
//   --screen a picture of the loading screen where it stays up for a first visit
// How long the page stood is no frame timing: a stop is tenths of a second or more, on a page with some WebGL calls wrapped.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => args.includes(`--${k}`);
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run <name> <command...>'); process.exit(75); }
const Q = arg('q', 'high'), SECS = +arg('secs', 20), AT = arg('at', 'labadi');
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('limit', 150) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-load-game', logLevel: 'error', optimizeDeps: { entries: ['index.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
let bad = 0;
/** in the page before anything else */
function watch([mark, each]) {
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), info = new WeakMap(), log = (window.__seen = { programs: [], gaps: [], asked: 0 });
  let cur = null, now = null;
  const main = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, ss = P.shaderSource;
  P.shaderSource = function (s, text) {
    src.set(s, text);
    if (mark && /^\s*#version 300 es/.test(text)) text = text.replace(main, (m) => (this.getShaderParameter(s, this.SHADER_TYPE) === this.FRAGMENT_SHADER ? `${m} if (gl_FragCoord.x < -${mark}.0) return;` : `${m} if (gl_VertexID < -${mark}) { gl_Position = vec4(${mark}.0); return; }`));
    return ss.call(this, s, text);
  };
  const link = P.linkProgram;
  P.linkProgram = function (p) {
    const all = this.getAttachedShaders(p).map((s) => src.get(s) ?? ''), i = { id: log.programs.length, made: performance.now(), name: '', type: /#define SHADER_NAME (\S+)/.exec(all.join('\n'))?.[1] ?? /#define SHADER_TYPE (\S+)/.exec(all.join('\n'))?.[1] ?? '', size: all.join('').length, into: {}, first: 0 };
    info.set(p, i); log.programs.push(i);
    return link.call(this, p);
  };
  const up = P.useProgram; P.useProgram = function (p) { cur = p ? info.get(p) : null; return up.call(this, p); };
  for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
    const was = P[fn];
    P[fn] = function (...a) {
      const i = cur, k = now?.kind ?? '?';
      if (!i || i.into[k]) return was.apply(this, a);
      const t = performance.now();
      if (each) this.getError();
      const t1 = performance.now(), r = was.apply(this, a);
      if (each) { this.getError(); log.asked += performance.now() - t; }
      i.into[k] = { t, ms: performance.now() - t1 };
      if (!i.first) { i.first = t; i.name = now ? now.name : ''; }
      return r;
    };
  }
  // what is being drawn, and into what: the renderer's own call, wrapped as soon as the page has one
  const name = (o) => { const own = []; for (let x = o; x && own.length < 3; x = x.parent) if (x.name) own.push(x.name); return own.join(' in ') || o.type; };
  window.__wrap = (r) => {
    const was = r.renderBufferDirect, kinds = new WeakMap(), screen = 'screen';
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      const t = r.getRenderTarget();
      let k = screen;
      if (t && !(k = kinds.get(t))) { const x = t.textures[0]; k = `${t.isWebGLCubeRenderTarget ? 'cube' : ''}${t.isWebGLArrayRenderTarget ? 'array' : ''}${x ? `${x.format}/${x.type}/${x.colorSpace || '-'}` : ''}x${t.textures.length}${t.depthBuffer || t.depthTexture ? 'd' : ''}${t.stencilBuffer ? 's' : ''}${t.samples ? `m${t.samples}` : ''}${/shadow/i.test(x?.name ?? '') ? ' shadow' : ''}`; kinds.set(t, k); }
      now = { kind: `${k}${material.colorWrite === false ? ' depth' : ''}`, get name() { return `${name(object)} [${material.name || material.type}${object.isInstancedMesh ? ' inst' : ''}${material.transparent ? ' blend' : ''}]`; } };
      const out = was.call(r, camera, scene, geometry, material, object, group);
      now = null;
      return out;
    };
  };
  let last = 0;
  const tick = () => { const t = performance.now(); if (last && t - last > 100) log.gaps.push([last, t]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // (an ordinary visit is one of a build this machine has had whole: src/main.ts `known`)
  if (!has('cold') && !has('update')) await page.addInitScript((q) => { try { localStorage.setItem(`accra.ready.${q}`, 'main.ts'); } catch { /* not this page */ } }, Q);
  await page.addInitScript(watch, [has('cold') ? 100000 + (Date.now() % 800000) : 0, has('each')]);
  // (three's renderer hands itself to whoever asks: its constructor tells the devtools' hook)
  await page.addInitScript(() => { const h = (window.__THREE_DEVTOOLS__ = new EventTarget()); h.addEventListener('observe', (e) => { if (e.detail?.isWebGLRenderer && !e.detail.__seen) { e.detail.__seen = true; const r = (window.__r = e.detail); queueMicrotask(() => window.__wrap(r)); } }); });
  let broken; const dead = new Promise((_, no) => { broken = no; }); dead.catch(() => {});
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); broken(e); });
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|program|GL_/i.test(m.text()))) { if (++bad < 6) console.log('page:', m.text().slice(0, 400)); } });
  const spot = AT === 'labadi' ? '#@5.5570,-0.1410,40,165,-20' : AT.includes(',') ? `#@${AT}` : '';
  const cdp = has('profile') ? await page.context().newCDPSession(page) : null;
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}&game=1&ui=0&loading=whole&qset=sounds:0,engineVoices:0,sfxVoices:0${spot}`, { timeout: 60000 });
  // (a page that fails before the game is there will not get further: say so at once)
  await Promise.race([dead, page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 100 })]);
  let from = 0;
  if (has('trace')) await browser.startTracing(page, { categories: ['gpu', 'gpu.angle', 'gpu.dawn', 'gpu.service', 'viz', 'toplevel', 'ipc', 'blink.user_timing', '__metadata', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.angle', 'disabled-by-default-gpu.dawn'] });
  if (has('trace')) await page.evaluate(() => performance.mark('accra-zero', { startTime: performance.now() }));
  const zero = has('trace') ? await page.evaluate(() => performance.getEntriesByName('accra-zero')[0].startTime) : 0;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); from = await page.evaluate(() => performance.now()); }
  if (has('night')) await page.evaluate(() => { __accra.setNight(true); });
  if (arg('screen', '')) { await page.evaluate(() => __accra.ready); await page.waitForTimeout(4000); if (!(await page.evaluate(() => __accra.openMs))) await page.screenshot({ path: arg('screen', '') }); }
  await page.evaluate(async () => { await __accra.ready; if ('openMs' in __accra) while (!__accra.openMs) await new Promise((r) => setTimeout(r, 50)); });
  if (arg('blink', '')) {
    const dir = arg('blink', ''), found = await page.evaluate(async (secs) => {
      const W = 384, H = 240, B = 8, c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }), F = [], t0 = performance.now();
      // (asked for in a frame, this runs after the game's own turn of the next: the picture is still in its canvas)
      await new Promise((done) => { const tick = () => { x.drawImage(__r.domElement, 0, 0, W, H); F.push({ t: performance.now(), d: x.getImageData(0, 0, W, H).data }); if (performance.now() - t0 < secs * 1000 && F.length < 900) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
      const bw = W / B, bh = H / B, mean = F.map(({ d }) => { const m = new Float32Array(bw * bh * 3); for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const o = (y * W + i) * 4, k = ((y >> 3) * bw + (i >> 3)) * 3; m[k] += d[o] / 64; m[k + 1] += d[o + 1] / 64; m[k + 2] += d[o + 2] / 64; } return m; });
      const far = (a, b, k) => Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]), hits = [];
      for (let i = 1; i < F.length; i++) {
        let n = 0; const back = new Map();
        for (let k = 0; k < mean[0].length; k += 3) if (far(mean[i], mean[i - 1], k) > 60) for (let j = i + 1; j < F.length && F[j].t - F[i].t < 700; j++) if (far(mean[j], mean[i - 1], k) < 18) { n++; back.set(j, (back.get(j) ?? 0) + 1); break; }
        if (n >= 5) hits.push({ i, n, j: [...back].sort((a, b) => b[1] - a[1])[0][0] });
      }
      const png = async (i) => { x.putImageData(new ImageData(F[i].d, W, H), 0, 0); const b = new Uint8Array(await (await c.convertToBlob()).arrayBuffer()); let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); };
      const top = [...hits].sort((a, b) => b.n - a.n).slice(0, 5);
      for (const h of top) h.png = [await png(h.i - 1), await png(h.i), await png(h.j)];
      const even = []; for (let k = 0; k < 12; k++) even.push(await png(Math.min(F.length - 1, Math.floor((k * F.length) / 12))));
      return { frames: F.length, all: bw * bh, hits: hits.map((h) => ({ ...h, t: F[h.i].t, back: F[h.j].t })), even };
    }, SECS);
    mkdirSync(dir, { recursive: true });
    found.even.forEach((b, k) => writeFileSync(join(dir, `${Q}-${String(k).padStart(2, '0')}.png`), Buffer.from(b, 'base64')));
    const open = await page.evaluate(() => __accra.openMs);
    console.log(`\n${found.frames} frames looked through; ${found.hits.length} where 5 or more of ${found.all} squares went and came back:`);
    for (const h of found.hits) { console.log(`  at ${((h.t - open) / 1000).toFixed(2)}: ${h.n} squares, back after ${(h.back - h.t).toFixed(0)} ms${h.png ? ` (${Q}-blink-${h.i})` : ''}`); h.png?.forEach((b, k) => writeFileSync(join(dir, `${Q}-blink-${h.i}-${'abc'[k]}.png`), Buffer.from(b, 'base64'))); }
  } else await page.waitForTimeout(SECS * 1000);
  const r = await page.evaluate(() => ({ ...__seen, flyable: __accra.openMs ?? __accra.flyableMs, city: __accra.flyableMs, waits: __accra.firstDraws && [__accra.firstDraws.drawn, Math.round(__accra.firstDraws.waited)], then: [__accra.stats().timings.firstDraws, __accra.stats().timings.firstDrawsWaited, __accra.stats().timings.firstDrawsLong, __accra.stats().timings.firstDrawsLongWaited], late: Object.entries(__accra.stats().timings).filter(([k]) => k.startsWith('late ')), end: performance.now() }));
  const at = (t) => ((t - r.flyable) / 1000).toFixed(2), P = r.programs, late = P.filter((p) => p.first > r.flyable), firsts = P.flatMap((p) => Object.entries(p.into).map(([k, v]) => ({ p, k, ...v }))).sort((a, b) => a.t - b.t);
  console.log(`\n${Q}${has('cold') ? ' cold' : ''} at ${AT}: loading ${(r.flyable / 1000).toFixed(1)} s (the city there at ${(r.city / 1000).toFixed(1)}), watched ${((r.end - r.flyable) / 1000).toFixed(1)} s more; ${P.length} programs made, ${P.filter((p) => p.first).length} drawn; ${late.length} first drawn after the loading screen, ${late.filter((p) => p.made > r.flyable).length} of them made after it too${has('each') ? `; ${(r.asked / 1000).toFixed(1)} s in first draws` : ''}`);
  console.log(`stops over 0.1 s after it: ${r.gaps.filter((g) => g[1] > r.flyable + 50).length}, ${(r.gaps.filter((g) => g[1] > r.flyable + 50).reduce((a, g) => a + g[1] - Math.max(g[0], r.flyable), 0) / 1000).toFixed(1)} s in all`);
  if (r.waits) console.log(`first uses: ${r.waits[0]}, the page waited ${r.waits[1]} ms for them (${r.then[0]} and ${r.then[1]} ms when the city was there, ${r.then[2]} of them over 30 ms, ${r.then[3]} ms)`);
  if (r.late.length) console.log(`what follows loading was in at: ${r.late.sort((a, b) => a[1] - b[1]).map(([k, t]) => `${k.slice(5)} ${at(t)}`).join(', ')}`);
  for (const [a, b] of r.gaps) {
    if (b < r.flyable + 50) continue;
    const f = firsts.filter((x) => x.t >= a - 20 && x.t <= b), m = P.filter((x) => x.made >= a - 20 && x.made <= b);
    console.log(`\n${(b - a).toFixed(0)} ms from ${at(a)}: ${m.length} made, ${f.length} first draws`);
    for (const x of f) console.log(`   ${has('each') ? `${x.ms.toFixed(0).padStart(5)} ms ` : ''}#${x.p.id} ${x.p.name} -> ${x.k}${x.p.first === x.t ? `, made ${((x.t - x.p.made) / 1000).toFixed(2)} s before` : ', again'}`);
  }
  if (has('each')) { console.log('\nthe longest first draws of all:'); for (const x of [...firsts].sort((a, b) => b.ms - a.ms).slice(0, 40)) console.log(`   ${x.ms.toFixed(0).padStart(5)} ms at ${at(x.t)} #${x.p.id} ${x.p.name} (${(x.p.size / 1000).toFixed(0)} kB) -> ${x.k}`); }
  if (has('all')) for (const p of P) console.log(`#${p.id} ${p.name || p.type} made ${at(p.made)}, ${Object.entries(p.into).map(([k, v]) => `${k} ${at(v.t)}`).join('; ') || 'never drawn'}`);
  if (cdp) {
    const p = (await cdp.send('Profiler.stop')).profile, by = new Map(p.nodes.map((x) => [x.id, x])), up = new Map();
    for (const x of p.nodes) for (const c of x.children ?? []) up.set(c, x.id);
    console.log('\nwhat the page did in each stop:');
    for (const [a, b] of r.gaps) {
      if (b < r.flyable + 50) continue;
      const own = new Map();
      let t = from;
      p.samples.forEach((id, k) => { t += p.timeDeltas[k] / 1000; if (t >= a && t <= b) own.set(id, (own.get(id) ?? 0) + p.timeDeltas[k] / 1000); });
      if (own.size) console.log(`  ${(b - a).toFixed(0)} ms from ${at(a)}:`, [...own].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id, ms]) => { const way = []; for (let i = id; i !== undefined && way.length < 9; i = up.get(i)) { const f = by.get(i).callFrame; way.push(`${f.functionName || '-'}@${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`); } return `${ms.toFixed(0)} ms ${way.join(' < ')}`; }).join('\n      '));
    }
  }
  if (has('trace')) {
    const ev = JSON.parse((await browser.stopTracing()).toString()).traceEvents, mark = ev.find((e) => e.name === 'accra-zero');
    const gpu = ev.find((e) => e.name === 'process_name' && /GPU/.test(e.args?.name ?? ''))?.pid, names = new Map(ev.filter((e) => e.name === 'thread_name' && e.pid === gpu).map((e) => [e.tid, e.args.name]));
    // (slices that begin and end apart are joined; then each one's own time, less what is inside it)
    const open = new Map(), all = [];
    for (const e of ev.filter((e) => e.pid === gpu && 'XBE'.includes(e.ph)).sort((a, b) => a.ts - b.ts)) {
      if (e.ph === 'X') all.push({ tid: e.tid, name: e.name, ts: e.ts, dur: e.dur ?? 0, args: e.args });
      else { const l = open.get(e.tid) ?? open.set(e.tid, []).get(e.tid); if (e.ph === 'B') l.push(e); else { const b = l.pop(); if (b) all.push({ tid: e.tid, name: b.name, ts: b.ts, dur: e.ts - b.ts, args: b.args }); } }
    }
    const ms = (ts) => zero + (ts - (mark?.ts ?? 0)) / 1000;
    console.log(`\nwhat the graphics process did in each stop (${all.length} pieces of work, threads: ${[...new Set(names.values())].slice(0, 8).join(', ')}):`);
    for (const [a, b] of r.gaps) {
      if (b < r.flyable + 50) continue;
      const by = new Map();
      for (const e of all) { const s0 = Math.max(a, ms(e.ts)), s1 = Math.min(b, ms(e.ts + e.dur)); if (s1 - s0 < 4) continue; const k = `${names.get(e.tid) ?? e.tid}: ${e.name}${e.args?.label || e.args?.src_func ? ` (${e.args.label ?? e.args.src_func})` : ''}`; const v = by.get(k) ?? [0, 0]; v[0] += s1 - s0; v[1]++; by.set(k, v); }
      console.log(`  ${(b - a).toFixed(0)} ms from ${at(a)}:\n      ${[...by].sort((x, y) => y[1][0] - x[1][0]).slice(0, 14).map(([k, [t, n]]) => `${t.toFixed(0)} ms in ${n} ${k}`).join('\n      ')}`);
    }
  }
  console.log(`\n(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close();
}
process.exit(bad ? 1 : 0);
