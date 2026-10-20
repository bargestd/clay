// The procedural buildings' surfaces close up (Quality.facadeGlass, facadeRelief: src/render/materials.ts FACADE_GLSL):
// screenshots at fixed street poses under a few quality variants, one page a variant, into docs/screens/looks/buildings
// (git-ignored). Look at them side by side before saying anything changed.
//   node tools/looks/facadeshots.mjs [--base=http://127.0.0.1:5187/] [--q=high] [--poses=nima,osu] [--tag=before]
//     [--variants='{"off":"facadeGlass:0,facadeRelief:0","on":""}'] [--size=1600x900] [--night]
//     [--approach=3,8]   (from each pose, walk up to the wall at the middle of the view: one shot that many metres off it)
//   Poses: the names below, or x_y_agl_heading_pitch
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5187/');
const tag = opt('tag', 'shot');
const night = argv.includes('--night');
const [W, H] = opt('size', '1600x900').split('x').map(Number);
const variants = JSON.parse(opt('variants', '{"now":""}'));

/** x, y (local m, pipeline frame), height above ground, heading (deg from north), pitch (deg) */
export const POSES = {
  // street level in districts of procedural shells
  nima: { x: 3020.0 - 1.8 * Math.cos(2.11), y: -1573.5 + 1.8 * Math.sin(2.11), agl: 1.7, heading: 121, pitch: -2 },
  madina: { x: 5211.6, y: 8163.9, agl: 1.7, heading: 60, pitch: 0 },
  legon: { x: 7315.6 - 1.5, y: 2984.2, agl: 1.7, heading: 0, pitch: 2 },
  osu: { x: 4519.6, y: -6148.7, agl: 1.7, heading: 64, pitch: -1 },
  liberation: { x: 4405.0, y: -1712.4, agl: 1.7, heading: 192, pitch: 2 },
  // from a drone over roofs
  'nima-roofs': { x: 3020.0, y: -1600, agl: 22, heading: 121, pitch: -30 },
};

const want = opt('poses', Object.keys(POSES).join(',')).split(',');
const approach = opt('approach', '').split(',').filter(Boolean).map(Number);
const outDir = join(ROOT, 'docs/screens/looks/buildings');
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  for (const [vname, qset] of Object.entries(variants)) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.error('  page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
    await page.goto(`${base}?harness=1&q=${opt('q', 'high')}${qset ? '&qset=' + qset : ''}${night ? '&night=1' : ''}`);
    await waitForApp(page);
    for (const id of want) {
      const p = POSES[id] ?? (() => { const [x, y, agl, heading, pitch] = id.split('_').map(Number); return { x, y, agl, heading, pitch }; })();
      await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
      let ok = await page.evaluate(() => window.__accra.idle(90000));
      const shots = approach.length ? approach : [null];
      const hit = approach.length ? await page.evaluate(([w, h]) => window.__accra.pick(w / 2, h / 2), [W, H]) : null;
      for (const d of shots) {
        let sfx = '';
        if (d !== null) {
          if (!hit) { console.log(`  ${id}: nothing under the middle of the view`); break; }
          const r = (p.heading * Math.PI) / 180;
          await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [hit.x - Math.sin(r) * d, hit.y - Math.cos(r) * d, p.agl, p.heading, p.pitch]);
          ok = await page.evaluate(() => window.__accra.idle(90000));
          sfx = `-at${d}m`;
        }
        await page.waitForTimeout(600);
        const file = join(outDir, `${tag}-${id.replace(/[^a-z0-9.-]/gi, '_')}${sfx}-${vname}${night ? '-night' : ''}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
        const s = await page.evaluate(() => window.__accra.stats());
        console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris${hit ? `  (wall at ${hit.x.toFixed(1)}, ${hit.y.toFixed(1)}, ${(hit.h - hit.ground).toFixed(1)} m up)` : ''}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
