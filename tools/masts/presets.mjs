// The telecom masts on each preset, as pictures: docs/screens/look/tel-<preset>/ (git-ignored), through the look server.
//   node tools/masts/presets.mjs [--base=http://127.0.0.1:5271/] [--q=low,medium,ultra]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/');
const browser = await launchGpuBrowser();
try {
  for (const q of opt('q', 'low,medium,ultra').split(',')) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/mast|shader|program/i.test(m.text()) && m.type() !== 'log') errors.push(m.text().slice(0, 200)); });
    await page.goto(`${base}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
    await waitForApp(page);
    await page.waitForFunction(() => !!window.__accra.masts?.metas?.length, null, { timeout: 120000 });
    const r = await page.evaluate(async (q) => {
      const L = await import('/tools/look/ring.ts'), M = window.__accra.masts;
      const A = (await (await fetch('/edits/world.json')).json()).assets, by = (id) => A.find((a) => a.id === id);
      const H = Object.fromEntries(M.metas.map((m) => [m.name, m.h])), v = [];
      for (const id of ['tel-28', 'tel-11']) {
        const r = by(id), g = L.ground(r.x, r.y), h = H[r.asset.split('/')[2]];
        for (const [n, d, up, z] of [['foot', 11, 1.7, 2.5], ['near', 24, 1.7, h * 0.35], ['mid', 90, 14, h * 0.55], ['card', 1000, 25, h * 0.6]]) {
          const x = r.x + d * Math.cos(5.2), y = r.y + d * Math.sin(5.2);
          v.push(L.toward(`${id}_${n}`, x, y, L.ground(x, y) + up, r.x, r.y, g + z, n === 'card' ? 8 : 75));
        }
      }
      // (the surfaces close to, and the views a repeat would show in: straight down from 25, 60, 150 m, 30 m at a slant)
      for (const id of ['tel-28', 'tel-11']) {
        const r = by(id), g = L.ground(r.x, r.y), c = (d, a) => [r.x + d * Math.cos(a), r.y + d * Math.sin(a)];
        for (const [n, d, a, up, z, f] of [['close', 5.5, 5.2, 1.7, 1.2, 60], ['close2', 5.5, 2.1, 1.7, 2.2, 60], ['steel', 7, 5.2, 1.7, 5, 30], ['obl30', 26, 4, 15, 0.3, 45]]) { const [x, y] = c(d, a); v.push(L.toward(`${id}_${n}`, x, y, g + up, r.x, r.y, g + z, f)); }
        for (const h of [25, 60, 150]) v.push(L.toward(`${id}_down${h}`, r.x + 4, r.y - 4, g + h, r.x + 3.4, r.y - 3.4, g, h > 100 ? 25 : 50));
      }
      const r = by('tel-43'), g = L.ground(r.x, r.y) + r.dz;
      v.push(L.toward('tel-43_roof', r.x + 7, r.y - 5, g + 2, r.x, r.y, g + 4, 80));
      const n = (await L.shoot({ name: `tel-${q}`, x: 0, y: 0, z: 0, r: 60 }, v)).length, s = window.__accra.stats();
      return { n, shown: [...M.shown], MB: +((s.memory.masts ?? 0) / 1048576).toFixed(1), pads: !!M.pads };
    }, q);
    console.log(q, JSON.stringify(r), 'errors:', [...new Set(errors)].join(' | ') || 'none');
    await page.close();
  }
} finally { await browser.close(); }
