// The mall where it stands in the game: pictures and uncapped frame times at fixed places round it and in it.
//   node tools/mall/city.mjs [--q=high,low] [--shots=<folder>] [--time] [--rounds=3] [--only=front,court] [--ab=mall:0] [--night] [--url=http://127.0.0.1:5271/] [--qset=k:v,..]
// Places are metres from the site's anchor (east, north), eye height over the ground there (or `z` over the site's datum), heading clockwise from north, pitch.
// --ab: the same places again on a page with that field set so, the two pages in turns (one draws at a time), so what the machine does meanwhile is in both.
import { mkdir } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const A = [5178.9, 1337.8], DATUM = 43.294;
export const PLACES = {
  top: [0, 0, 260, 0, -89], north: [40, 210, 45, 200, -14], west: [-150, 60, 40, 118, -16], south: [-10, -210, 45, 5, -14], east: [170, 0, 45, 270, -14],
  front: [-6, 100, 1.7, 152, 4], frontnear: [-1, 90, 1.7, 152, 4], louvre: [-60, 48, 1.7, 123, 4], westdoor: [-92, -20, 1.7, 100, 3], court: [-10, 14, 1.7, 0, 5, 1.15], road: [-60, 160, 1.7, 160, 1], over50: [-12, 15, 50, 0, -89], over100: [-12, 15, 100, 0, -89], over150: [-12, 15, 150, 0, -89], overside: [30, -45, 60, 324, -45],
  // (inside: heights over the datum, the floors being at -1.95, -0.85 and +1.0)
  in_main: [2, 82.6, 1.7, 145, 0, 2.62], in_hall: [25, -9, 1.7, 285, 0, 0.8], in_court: [-24, 8, 1.7, 45, 2, 0.8], in_deep: [30, -30, 1.7, 90, 0, 2.7],
  // (out in the city, for the tools that ask where time goes: tools/perf; the same places as tools/perf/waste.mjs)
  street: [-4089.4, -5664.7, 1.7, 77, -3], makola: [-3726.9, -8482.8, 1.7, 0, -2], low: [-3726.9, -8482.8, 150, 0, -18], air: [-2678.9, -3337.8, 600, 25, -25],
};
if (process.argv[1]?.endsWith('city.mjs')) {
  const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, has = (k) => process.argv.includes(`--${k}`);
  const url = arg('url', 'http://127.0.0.1:5271/'), only = arg('only', '').split(',').filter(Boolean), shots = arg('shots', ''), ab = arg('ab', ''), rounds = +arg('rounds', 3);
  const quiet = 'sounds:0,engineVoices:0,sfxVoices:0', b = await launchGpuBrowser({ uncapped: has('time') });
  const open = async (q, extra) => {
    const p = await b.newPage({ viewport: has('time') ? { width: 1920, height: 1080 } : { width: 1600, height: 900 } });
    await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
    p.on('pageerror', (e) => console.log('  page error:', e.message.slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
    await p.goto(`${url}?harness=1&q=${q}&qset=${[quiet, arg('qset', ''), extra].filter(Boolean).join(',')}${has('night') ? '&night=1' : ''}`); await waitForApp(p); return p;
  };
  const go = async (p, [e, n, agl, h, t, z], name = "") => {
    await p.evaluate(([x, y, a, h, t, z]) => { const A = window.__accra; A.look(x, y, z === null ? a : z - A.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, h, t, z === undefined ? null : DATUM + z]);
    await p.evaluate(() => window.__accra.idle(60000));
    // (near the mall: its inside is in and its programs are linked; then the pose again, the ground's floor being the mall's from then on)
    if (Math.hypot(e, n) < 200 && !(z > 40) && (agl < 30 || name.startsWith("over"))) { await p.waitForFunction(() => { const m = window.__accra.mall?.(); return m === null || !m || m.stats().state === 'ready'; }, null, { timeout: 45000 }).catch(() => console.log('  the mall is not in after 45 s')); await p.waitForTimeout(1500); await p.evaluate(([x, y, a, h, t, z]) => { const A = window.__accra; A.look(x, y, z === null ? a : z - A.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, h, t, z === undefined ? null : DATUM + z]); }
    await p.waitForTimeout(1200);
  };
  const run = (p) => p.evaluate(() => new Promise((ok) => { const d = []; let l = performance.now(); const f = () => { const n = performance.now(); d.push(n - l); l = n; if (d.length < 240) requestAnimationFrame(f); else { d.sort((a, b) => a - b); const s = window.__accra.stats(); ok({ p50: d[120], p99: d[237], calls: s.calls, tris: s.tris, mem: s.memory }); } }; requestAnimationFrame(f); }));
  const park = (p) => p.evaluate(() => window.__accra.look(-9000, -30000, 900, 180, 80));
  try {
    for (const q of arg('q', 'high').split(',')) {
      const pages = [['now', await open(q, '')]]; if (ab) { await pages[0][1].bringToFront(); pages.push([ab, await open(q, ab)]); }
      const out = [];
      for (const [name, at] of Object.entries(PLACES)) {
        if (only.length && !only.includes(name)) continue;
        for (const [k, p] of pages) { await p.bringToFront(); await go(p, at, name); if (shots) { console.log(' ', name, JSON.stringify(await p.evaluate(() => window.__accra.mall?.()?.stats() ?? null))); await mkdir(shots, { recursive: true }); await p.screenshot({ path: `${shots}/${q}-${name}${k === 'now' ? '' : '-' + k.replace(':', '')}.jpg`, type: 'jpeg', quality: 90 }); } }
        if (!has('time')) continue;
        const got = pages.map(() => []);
        for (let r = 0; r < rounds; r++) for (let i = 0; i < pages.length; i++) { await pages[i][1].bringToFront(); await run(pages[i][1]); got[i].push(await run(pages[i][1])); }
        const med = (a, f) => a.map(f).sort((x, y) => x - y)[a.length >> 1];
        out.push({ at: name, ...Object.fromEntries(pages.flatMap(([k], i) => [[`${k} p50`, +med(got[i], (g) => g.p50).toFixed(2)], [`${k} p99`, +med(got[i], (g) => g.p99).toFixed(1)], [`${k} draws`, got[i][0].calls], [`${k} Mtris`, +(got[i][0].tris / 1e6).toFixed(2)]])) });
      }
      console.log(q); if (out.length) console.table(out); for (const [, p] of pages) { await park(p).catch(() => {}); await p.close(); }
    }
  } finally { await b.close(); }
}
