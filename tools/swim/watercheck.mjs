// node tools/swim/watercheck.mjs <low|medium|high|ultra> [--waves=1.2] [--sec=8]
// The water the physics has (wasm/accra-phys water.rs) against the water drawn, on playground/shore.html: at places from the sand to 340 m out, for
// some seconds of the page running as it does. Each frame the page's own level is written down with the physics' time it was drawn for; the physics
// is asked in between, at a time of its own; and what it says is laid between the two frames about that time. In centimetres.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'vite';
import { ROOT } from '../lib.mjs';
const { chromium } = createRequire(new URL('../../package.json', import.meta.url).pathname)('playwright');
const Q = process.argv[2] ?? 'high', arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.shore.config.ts'), cacheDir: 'node_modules/.vite-swim-shore', logLevel: 'error', optimizeDeps: { entries: ['playground/shore.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const stop = setTimeout(async () => { console.log('out of time'); await b.close(); process.exit(1); }, 100000);
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 500)); });
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/shore.html?q=${Q}&life=1&hold=1&ui=0&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`);
  await page.evaluate(() => window.__shore.ready);
  const r = await page.evaluate(async ([waves, sec, wind]) => {
    const S = window.__shore, game = S.life.game, real = S.real;
    if (waves) real.waves(waves);
    // (the page's own sum leaves the wind's small waves out: so does the telling here, unless they are asked for; those are the floats' own sum)
    // (nor has it the half texel the shaders read the waves by, host.ts tellWaves: taken out of the telling here, so that like is laid beside like)
    if (real.sea) { const o = real.sea.ocean, f = o.tellWaves.bind(o), half = 0.5 / o.waveNoise().size; o.tellWaves = (h, a) => { f(h, a); for (let k = 0; k < h[a]; k++) { h[a + 23 + k * 6 + 4] += half; h[a + 23 + k * 6 + 5] += half; } }; }
    if (!wind && real.sea) { const o = real.sea.ocean, f = o.tellSurf.bind(o); o.tellSurf = (h, a, w) => { f(h, a, w); h[w + 3] = 0; }; }
    // (frames till she stands on the beach, then her at the water's edge)
    await Promise.race([Promise.all([S.life.ready, S.play(12)]), S.play(20)]);
    const [px, py] = S.at(0, -2); S.life.put('player', px, py, 180); S.look(...S.at(-10, 6), 3, 200, -10);
    await S.play(4);
    const places = [], off = [];
    for (const out of [-12, -8, -5, -2, 1, 4, 6, 8, 12, 18, 25, 40, 60, 90, 140, 200, 300]) for (const a of [-55, -20, 5, 30, 50]) { const p = S.at(a, -out); places.push(p[0], -p[1]); off.push(out); }
    const n = off.length, rows = [], says = [], ys = [];
    // (the block's own reader, as wasm/accra-sea read.rs, written out again here: a check of the way there, not of itself)
    const wash = (B, x, z) => {
      if (!B || B[0] < 1) return null;
      const c = B[2], st = B[3], N = B[4], C0 = B[5], N0 = B[6]; let best = 0, bd = 1e9;
      for (let j = 0; j < c; j++) { const o = C0 + j * st, d = (B[o] - x) ** 2 + (B[o + 1] - z) ** 2; if (d < bd) { bd = d; best = j; } }
      const q = C0 + best * st, along = (x - B[q]) * B[q + 3] - (z - B[q + 1]) * B[q + 2]; let other = best, t = 0;
      for (const k of [best - 1, best + 1]) { if (k < 0 || k >= c) continue; const o = C0 + k * st, w = (B[o] - B[q]) * B[q + 3] - (B[o + 1] - B[q + 1]) * B[q + 2]; if (w * along > 0) { other = k; t = Math.min(1, along / w); } }
      const p = C0 + other * st, mix = (i) => B[q + i] + (B[p + i] - B[q + i]) * t, s = (x - mix(0)) * mix(2) + (z - mix(1)) * mix(3);
      const FOOT = -0.25 / 0.06; if (s < FOOT || s > mix(4)) return { s, d: 0, y: B[7] + s * 0.06 };
      const f = Math.max(0, Math.min(N - 1, ((s - FOOT) / (B[8] - FOOT)) * (N - 1))), i = Math.min(N - 2, Math.floor(f)), a = f - i;
      const at = (j) => B[N0 + (j * N + i) * 2] * (1 - a) + B[N0 + (j * N + i + 1) * 2] * a;
      return { s, d: at(best) + (at(other) - at(best)) * t, y: B[7] + s * 0.06 };
    };
    const from = performance.now(); let asked = false, was = from;
    while (performance.now() - from < sec * 1000) {
      await new Promise((r) => setTimeout(r, 4)); const t = performance.now(); if (t - was < 15) continue;
      S.frame(Math.min(0.1, (t - was) / 1000)); was = t;
      const B = real.block(true), row = new Float64Array(1 + n * 3); row[0] = game.drawnAt;
      for (let k = 0; k < n; k++) { const w = wash(B, places[k * 2], places[k * 2 + 1]); row[1 + k * 2] = real.level(places[k * 2], places[k * 2 + 1]); row[2 + k * 2] = w && w.s > -4.17 ? (w.d > 0 ? w.d : 0) : w && w.s > -8.17 && !real.low ? Infinity : NaN; ys[k] = w?.y ?? 0; }
      row.set(ys, 1 + n * 2); rows.push(row);
      if (!asked) { asked = true; void game.waterAt(places).then((v) => { says.push(v); asked = false; }); }
    }
    await new Promise((r) => setTimeout(r, 300));
    const by = {}, odd = []; let late = 0, used = 0;
    for (const v of says) {
      const t = v[0]; let k = rows.findIndex((r) => r[0] >= t); if (k < 1) continue;
      const a = rows[k - 1], c = rows[k], f = (t - a[0]) / Math.max(1e-6, c[0] - a[0]); used++;
      for (let i = 0; i < n; i++) {
        const o = 1 + i * 8, g = (by[off[i]] ??= { sea: [], film: [], none: 0, lv: [] }), lvl = v[o], plane = (f < 0.5 ? a : c)[1 + n * 2 + i], film = a[2 + i * 2] + (c[2 + i * 2] - a[2 + i * 2]) * f, open = a[1 + i * 2] + (c[1 + i * 2] - a[1 + i * 2]) * f;
        // (dry for the physics: how much water is drawn there; the wash: its sheet with what of a wave runs in over it, as the ribbon lays it)
        // (the four metres where the one goes over into the other: the page has no number of its own there; the poles show it)
        if (Math.abs(a[2 + i * 2]) === Infinity || Math.abs(c[2 + i * 2]) === Infinity) { if (lvl === lvl) g.lv.push(lvl); continue; }
        if (!(lvl === lvl)) { g.none++; const over = plane + film - S.ground.heightAt(places[i * 2], -places[i * 2 + 1]); if (over > 0.01 && film > 0 && !real.low) { g.dry = Math.max(g.dry ?? 0, over); g.film.push(over); if (over > 0.05 && odd.length < 24) odd.push([k, off[i], i % 5, 'dry', over, film, a[2 + i * 2], c[2 + i * 2], plane].map((q) => q.toFixed?.(3) ?? q)); } continue; }
        if (film === film) {
          const e = lvl - plane - Math.max(film + v[o + 7], 0.35 * film);
          if (film > 0 && real.low) g.sea.push(lvl - open);
          else if (film > 0) { g.film.push(e); if (Math.abs(e) > 0.05 && odd.length < 24) odd.push([k, off[i], i % 5, e, lvl, v[o + 1], film, a[2 + i * 2], c[2 + i * 2], plane, v[o + 7], v[o + 6]].map((q) => +q.toFixed(3))); }
        } else g.sea.push(lvl - open);
        g.lv.push(lvl);
      }
    }
    const pl = S.life.player(), snap = game.snapshot;
    return { odd, by, used, rows: rows.length, fps: rows.length / sec, wants: snap[38], mode: snap[3], player: pl, dt: rows.length > 2 ? [rows[1][0], rows.at(-1)[0]] : null };
  }, [+arg('waves', 0), +arg('sec', 8), +arg('wind', 0)]);
  const q = (a, f) => { const s = a.map(Math.abs).sort((x, y) => x - y); return s.length ? (s[Math.min(s.length - 1, Math.floor(s.length * f))] * 100).toFixed(1) : '-'; };
  console.log(`${Q}: ${r.used} answers against ${r.rows} frames (${r.fps.toFixed(0)} a second), wants ${r.wants}, mode ${r.mode}, player ${r.player?.map((x) => x.toFixed(1))}, physics ${r.dt?.map((x) => x.toFixed(2))}`);
  if (arg('odd', '')) console.log('row, out, along, off by, level, bed, film, film before, after, plane, surf, broken\n' + r.odd.map((x) => x.join('  ')).join('\n'));
  // (in short: all of the sea, all of the wash)
  const all = (n) => Object.values(r.by).flatMap((g) => g[n]);
  let [lo, hi] = [9, -9]; for (const y of all('lv')) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  console.log(`  the sea, ${all('sea').length} answers: usual ${q(all('sea'), 0.5)} cm, 95% within ${q(all('sea'), 0.95)}, 99% ${q(all('sea'), 0.99)}, worst ${q(all('sea'), 1)}; the wash, ${all('film').length}: ${q(all('film'), 0.5)}, ${q(all('film'), 0.95)}, ${q(all('film'), 0.99)}, ${q(all('film'), 1)}; level ${lo.toFixed(2)} .. ${hi.toFixed(2)} m`);
  if (arg('all', '')) for (const [k, g] of Object.entries(r.by).sort((a, b) => a[0] - b[0])) console.log(`  ${k.padStart(4)} m out  sea: usual ${q(g.sea, 0.5)} cm, 95% ${q(g.sea, 0.95)}, worst ${q(g.sea, 1)} (${g.sea.length})   film: ${q(g.film, 0.5)}, ${q(g.film, 0.95)}, ${q(g.film, 1)} (${g.film.length})   dry ${g.none} (at most ${((g.dry ?? 0) * 100).toFixed(1)} cm drawn)   level ${g.lv.length ? (Math.min(...g.lv)).toFixed(2) + ' .. ' + (Math.max(...g.lv)).toFixed(2) : '-'}`);
} catch (e) { console.log('failed', e.message.slice(0, 600)); } finally { clearTimeout(stop); await b.close().catch(() => {}); await vite.close(); }
