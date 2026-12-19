// The telecom masts under a low sun, as pictures: docs/screens/look/tel-lowsun/ (git-ignored), through the look server.
//   node tools/masts/lowsun.mjs [--base=http://127.0.0.1:5271/]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5271/';
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${base}?harness=1&q=high&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await waitForApp(page);
  await page.waitForFunction(() => !!window.__accra.masts?.metas?.length, null, { timeout: 120000 });
  console.log(JSON.stringify(await page.evaluate(async () => {
    const A = window.__accra, L = await import('/tools/look/ring.ts'), T = (await (await fetch('/edits/world.json')).json()).assets;
    const lit = A.lighting; if (!lit?.setSunAngles) return { none: Object.keys(A).filter((k) => /light|sun|sky/i.test(k)) };
    lit.setSunAngles(90, 8);   // (degrees: east, 8 up)
    const H = Object.fromEntries(A.masts.metas.map((m) => [m.name, m.h])), v = [];
    for (const id of ['tel-28', 'tel-11']) {
      const r = T.find((a) => a.id === id), g = L.ground(r.x, r.y), h = H[r.asset.split('/')[2]];
      for (const [n, d, a, up, z, f] of [['foot', 11, 5.2, 1.7, 2.5, 75], ['foot2', 11, 2.1, 1.7, 2.5, 75], ['mid', 90, 5.2, 30, h * 0.5, 60], ['mid2', 90, 2.1, 30, h * 0.5, 60], ['far', 900, 5.2, 40, h * 0.5, 9], ['far2', 900, 2.1, 40, h * 0.5, 9]]) {
        const x = r.x + d * Math.cos(a), y = r.y + d * Math.sin(a);
        v.push(L.toward(`${id}_${n}`, x, y, L.ground(x, y) + up, r.x, r.y, g + z, f));
      }
    }
    return { shots: (await L.shoot({ name: 'tel-lowsun', x: 0, y: 0, z: 0, r: 60 }, v)).length, sun: lit.sun?.position?.toArray?.() };
  })));
} finally { await browser.close(); }
