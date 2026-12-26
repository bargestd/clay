// The world's water features (src/render/fountain) in the FULL game, in a browser without a window: when each of their programs is made and first drawn, into
// what, and every time the page stood still; then their pictures.
//   tools/look/turn.sh run <name> node tools/look/featuregame.mjs [--q=high] [--night] [--cold] [--secs=3] [--shots] [--edits] [--profile] [--before] [--at=0,1] [--limit=150]
//   --cold   a mark in each of their shaders that no cache knows, another each run: macOS keeps the pipelines it has made, so a second run of the same shaders is
//            quick and proves nothing (docs/research/water-play/PLAN.md, "First sight of the sea"). The rest of the game's are left as they are
//   --secs   how long the eye stays at Labadi, kilometres from either, once they are ready (or ten seconds after loading), before it goes to them
//   --edits  the features set again as the editor does at each step of a slider, out of view and in view: does the page stand, are they gone meanwhile
//   --before the fountains' code as it was last committed, for the same run on both
//   --shots  sixteen pictures each: from above, all round at three distances, over the rim, and from below the bowls; docs/screens/look/features/<preset>_*.jpg (git-ignored)
// How long the page stood is no frame timing: a stop is seconds or tenths of one, on a page with every WebGL call wrapped.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => args.includes(`--${k}`);
if (process.env.ACCRA_TURN !== '1') { console.error('no page opened: run it in a turn, tools/look/turn.sh run <name> <command...>'); process.exit(75); }
const Q = arg('q', 'high'), NIGHT = has('night'), PRE = `${has('before') ? 'was_' : ''}${Q}${NIGHT ? 'n' : ''}_`, AT = arg('at', '0,1').split(',').map(Number);
mkdirSync(join(ROOT, 'docs/screens/look/features'), { recursive: true });
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('limit', 150) * 1000);
const old = { name: 'as-committed', enforce: 'pre', load(id) { const f = id.split('?')[0].replace(ROOT.replace(/\/$/, '') + '/', ''); if (has('before') && /^src\/render\/fountain\/(index|vendor\/fountain\/system)\.ts$/.test(f)) { console.log('  as committed:', f); return execFileSync('git', ['show', `HEAD:${f}`], { cwd: ROOT, encoding: 'utf8' }); } return null; } };
const vite = await createServer({ plugins: [old], root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-feature-game', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] });
let bad = 0;
/** in the page before anything else */
function watch(mark) {
  const P = WebGL2RenderingContext.prototype, src = new WeakMap(), ids = new WeakMap(), info = new WeakMap(), fbos = new WeakMap(), log = (window.__seen = { made: [], first: [], gaps: [], t: 0 });
  let cur = null, fbo = 0, view = [0, 0], nf = 0, n = 0;
  const main = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
  // the fountains' own, by what only they have in them
  const NAMES = [['uImp;', 'pool ripples (sim)'], ['uImpBoost', 'drops into the ripples'], ['uSimTexel', 'pool or bowl water'], ['uFilmTop', 'wet wall'], ['uLampCol', 'stone or tiles under water'], ['uMistRes', 'mist'], ['uShutter', 'drops'], ['uNoz', 'column or sheet'], ['uMist;', 'mist laid over'], ['perspectiveDepthToViewZ( z, uNear', 'copy'], ['perspectiveDepthToViewZ(z, uNear', 'copy']];
  const ss = P.shaderSource;
  P.shaderSource = function (s, text) {
    src.set(s, text);
    if (mark && /^\s*#version 300 es/.test(text) && NAMES.some(([k]) => text.includes(k))) {
      if (/pc_fragColor/.test(text)) text = text.replace(main, (m) => `${m} if (gl_FragCoord.x < -${mark}.0) { pc_fragColor = vec4(${mark}.0); return; }`);
      else if (/gl_Position/.test(text)) text = text.replace(main, (m) => `${m} if (gl_VertexID < -${mark}) { gl_Position = vec4(${mark}.0); return; }`);
    }
    return ss.call(this, s, text);
  };
  const link = P.linkProgram;
  P.linkProgram = function (p) {
    const all = this.getAttachedShaders(p).map((s) => src.get(s) ?? '').join('\n'), name = NAMES.find(([k]) => all.includes(k))?.[1] ?? '';
    ids.set(p, n); info.set(p, { id: n, name, into: new Set() });
    log.made.push({ t: performance.now(), id: n++, name });
    return link.call(this, p);
  };
  const up = P.useProgram; P.useProgram = function (p) { cur = p; return up.call(this, p); };
  const bf = P.bindFramebuffer; P.bindFramebuffer = function (t, f) { if (t !== this.READ_FRAMEBUFFER) { if (f && !fbos.has(f)) fbos.set(f, ++nf); fbo = f ? fbos.get(f) : 0; } return bf.call(this, t, f); };
  const vp = P.viewport; P.viewport = function (x, y, w, h) { view = [w, h]; return vp.call(this, x, y, w, h); };
  for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
    const was = P[fn];
    P[fn] = function (...a) {
      const i = cur && info.get(cur);
      if (i && !i.into.has(fbo)) { i.into.add(fbo); log.first.push({ t: performance.now(), id: i.id, name: i.name, fbo, view: view.join('x') }); }
      return was.apply(this, a);
    };
  }
  let last = 0;
  const tick = () => { const t = performance.now(); if (last && t - last > 150) log.gaps.push([last, t]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(watch, has('cold') ? 100000 + (Date.now() % 800000) : 0);
  page.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 400)); });
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|program|GL_/i.test(m.text()))) { if (++bad < 8) console.log('page:', m.text().slice(0, 600)); } });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}&game=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5570,-0.1410,40,165,-20`, { timeout: 60000 });
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 150000, polling: 250 });
  await page.evaluate(async () => { window.G = await import('/tools/shore/ridegame.ts'); await __accra.ready; const a = __accra; a.look(8988, -5309, 6, 168, -8); if (!a.game.running) a.game.start(); });
  if (NIGHT) await page.evaluate(async () => { __accra.setNight(true); await G.wait(4); });
  // (--profile: what the page's own thread did in each stop, by function, with who called it)
  const cdp = has('profile') ? await page.context().newCDPSession(page) : null;
  let from = 0;
  if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); from = await page.evaluate(() => performance.now()); }
  /** set again `n` times, a second and a half apart, as the editor does: how long the call held the page, and the longest wait for a frame after it */
  const again = async (n) => {
    console.log('  set again:', await page.evaluate(async (n) => {
      if (!F) return 'none on this preset';
      const out = [];
      for (let k = 0; k <= n; k++) {
        // (the first is no set at all: what the page does by itself)
        const from = performance.now(), made = __seen.made.length;
        if (k) F.set(F.features);
        const took = performance.now() - from;
        let last = from, worst = 0, at = 0, shown = 0, frames = 0;
        while (performance.now() - from < 1500) { await new Promise((r) => requestAnimationFrame(r)); const t = performance.now(); frames++; if (F.shown && !shown) shown = frames; if (t - last > worst) { worst = t - last; at = last - from; } last = t; }
        out.push(`${k ? '' : 'nothing set: '}call ${took.toFixed(0)}, longest ${worst.toFixed(0)} ms at ${at.toFixed(0)}, shown from frame ${shown}, ${__seen.made.slice(made).filter((m) => m.name).length} made`);
      }
      return out.join(' | ');
    }, n));
  };
  /** what there was since the last time asked */
  const tell = async (what) => {
    const r = await page.evaluate(() => { const s = window.__seen, from = s.t; s.t = performance.now(); return { from, to: s.t, flyable: __accra.flyableMs, made: s.made.filter((m) => m.t >= from), first: s.first.filter((m) => m.t >= from), gaps: s.gaps.filter((g) => g[1] >= from), every: [s.made, s.first] }; });
    const at = (t) => `${((t - r.flyable) / 1000).toFixed(1)}`;
    console.log(`\n${what}: ${at(r.from)} to ${at(r.to)} s (0: the loading screen gone); ${r.made.length} programs made, ${r.first.length} first draws, ${r.gaps.length} stops over 0.15 s`);
    for (const m of r.made.filter((m) => m.name)) console.log(`  made ${at(m.t)} #${m.id} ${m.name}`);
    for (const f of r.first.filter((f) => f.name)) console.log(`  first drawn ${at(f.t)} #${f.id} ${f.name} into ${f.fbo} ${f.view}`);
    for (const [a, b] of r.gaps) {
      const inside = r.every[1].filter((f) => f.t >= a - 40 && f.t <= b), made = r.every[0].filter((f) => f.t >= a - 40 && f.t <= b), own = (l) => l.filter((f) => f.name).length;
      if (b > r.flyable || own(inside) || own(made)) console.log(`  STOOD ${(b - a).toFixed(0)} ms from ${at(a)}: ${made.length} made (${own(made)} the fountains'), ${inside.length} first draws (${own(inside)} the fountains')`);
    }
  };
  await page.evaluate(async () => { const f = await __accra.fountains(), t = performance.now(); while (performance.now() - t < 10000 && !(f?.system.fountains.length && f.shown !== false && performance.now() - t > 2000)) await G.wait(0.2); window.F = f; });
  await page.waitForTimeout(+arg('secs', 3) * 1000);
  await tell('loading, and at Labadi');
  // (an edit in the editor sets them again at every step of a slider: they must be there in the next frame, with no program made)
  if (has('edits')) await again(2);
  // to each: at once, as a player who is put down there, then slowly round
  for (const k of AT) {
    const f = await page.evaluate(async (k) => {
      const d = await import('/src/data/waterFeatures.ts'), r = (await fetch('/edits/world.json').then((x) => x.json())).waterFeatures[k];
      if (!r) return null;
      window.R = await import('/tools/look/ring.ts');
      return { x: r.x, y: r.y, r: r.radius ?? 5, z: R.ground(r.x, r.y), id: r.id, kinds: Object.keys(d).length };
    }, k);
    if (!f) continue;
    await page.evaluate(async (f) => { const v = R.toward('go', f.x, f.y - f.r * 3, f.z + 3, f.x, f.y, f.z + 1.5); __accra.game.setView('free'); __accra.game.o.free[0].set({ x: v.x, y: v.z, z: -v.y, yaw: (-v.hd * Math.PI) / 180, pitch: (v.p * Math.PI) / 180 }); await G.wait(5); }, f);
    await tell(`at feature ${k} (${f.x}, ${f.y})`);
    if (has('edits')) { await again(3); await tell('meanwhile'); }
    if (has('shots')) {
      const l = await page.evaluate(async ([f, pre, k]) => {
        const s = { name: 'features', x: f.x, y: f.y, z: f.z, r: f.r }, h = f.z + 1.2, v = [R.at('top', f.x, f.y, f.z + 5 * f.r, 0, -89.9)];
        for (const [n, d, up, m, off] of [['far', 14, 8, 4, 0], ['mid', 4.5, 3, 4, 45], ['eye', 2, 1.7, 5, 20]]) for (let i = 0; i < m; i++) { const a = ((off + (360 / m) * i) * Math.PI) / 180, x = f.x + Math.sin(a) * d * f.r, y = f.y + Math.cos(a) * d * f.r; v.push(R.toward(`${n}${i}`, x, y, Math.max(R.ground(x, y), f.z) + up, f.x, f.y, h)); }
        v.push(R.toward('rim', f.x + f.r + 0.9, f.y, f.z + 1.75, f.x, f.y, f.z + 0.4), R.toward('low', f.x, f.y - f.r - 0.6, f.z + 0.75, f.x, f.y, f.z + 2.4));
        return R.shoot(s, v.map((w) => ({ ...w, id: `${pre}${k}_${w.id}` })), { settle: 400 });
      }, [f, PRE, k]);
      console.log('  pictures:', l.length, l[0], '...');
    }
  }
  if (cdp) {
    const p = (await cdp.send('Profiler.stop')).profile, by = new Map(p.nodes.map((x) => [x.id, x])), up = new Map(), { gaps, flyable } = await page.evaluate(() => ({ gaps: __seen.gaps, flyable: __accra.flyableMs }));
    for (const x of p.nodes) for (const c of x.children ?? []) up.set(c, x.id);
    console.log('\nwhat the page did in each stop:');
    for (const [a, b] of gaps) {
      const own = new Map();
      let t = from;
      p.samples.forEach((id, k) => { t += p.timeDeltas[k] / 1000; if (t >= a && t <= b) own.set(id, (own.get(id) ?? 0) + p.timeDeltas[k] / 1000); });
      if (own.size) console.log(`  ${(b - a).toFixed(0)} ms from ${((a - flyable) / 1000).toFixed(1)}:`, [...own].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([id, ms]) => { const way = []; for (let i = id; i !== undefined && way.length < 7; i = up.get(i)) { const f = by.get(i).callFrame; way.push(`${f.functionName || '-'}@${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`); } return `${ms.toFixed(0)} ms ${way.join(' < ')}`; }).join('\n      '));
    }
  }
} catch (e) { bad++; console.log('failed', String(e.message ?? e).slice(0, 900)); } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close();
}
process.exit(bad ? 1 : 0);
