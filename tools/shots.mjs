// Screenshot harness: every bookmark at a 600 m overview and a 60-120 m low pass -> docs/screens/<milestone>/.
//   npm run shots -- M0               (production build, High preset, 1600x900 JPEG q85)
//   npm run shots -- M0 --baseline    (also shoot reference/accra-3d.html at the same poses -> docs/screens/baseline/)
//   npm run shots -- M0 --no-build --only=makola,legon
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, build, launchGpuBrowser, startPreview, startStatic, today, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const milestone = args.find((a) => !a.startsWith('--')) ?? 'M0';
const baseline = args.includes('--baseline');
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const night = args.includes('--night');
const W = 1600, H = 900;

const bookmarks = JSON.parse(await readFile(join(ROOT, 'public/data/v1/bookmarks.json'), 'utf8'))
  .filter((b) => !only || only.includes(b.id));
if (!args.includes('--no-build')) build();
const preview = await startPreview();
const browser = await launchGpuBrowser();
const outDir = join(ROOT, 'docs/screens', milestone + (night ? '-night' : ''));
await mkdir(outDir, { recursive: true });

try {
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text()); });
page.on('pageerror', (e) => console.error('  page error:', e.message));
await page.goto(`${preview.url}?harness=1&q=high${night ? '&night=1' : ''}${args.includes('--m5') ? '&m5=1' : ''}`);
await waitForApp(page);
console.log(`GPU: ${await page.evaluate(() => window.__accra.gpu)}`);
const poses = [];
let n = 0;
for (const b of bookmarks) {
  for (const view of ['overview', 'low']) {
    n++;
    const t0 = Date.now();
    await page.evaluate(([id, v]) => window.__accra.goto(id, v), [b.id, view]);
    const ok = await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(300);
    const file = join(outDir, `${String(n).padStart(2, '0')}-${b.id}-${view}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
    const s = await page.evaluate(() => window.__accra.stats());
    poses.push({ id: b.id, view, n, pose: await page.evaluate(([id, v]) => window.__accra.viewParams(id, v), [b.id, view]),
      newStats: { idleS: (Date.now() - t0) / 1000, buildings: s.buildings, calls: s.calls, trisM: +(s.tris / 1e6).toFixed(2), fps: Math.round(s.fps) } });
    console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${(Date.now() - t0) / 1000}s  ` +
      `${s.buildings} bldgs, ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris, ${s.fps.toFixed(0)} fps`);
  }
}
await page.close();

if (baseline) {
  // the reference viewer at the same camera poses (its #@lat,lon,agl,heading,pitch hash)
  const ref = await startStatic(join(ROOT, 'reference'), 4174);
  const bdir = join(ROOT, 'docs/screens/baseline');
  await mkdir(bdir, { recursive: true });
  for (const p of poses) {
    const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const { lat, lon, agl, heading, pitch } = p.pose;
    const t0 = Date.now();
    await pg.goto(`${ref.url}accra-3d.html#@${lat.toFixed(6)},${lon.toFixed(6)},${Math.max(3, agl).toFixed(0)},${heading.toFixed(1)},${pitch.toFixed(1)}`);
    await pg.waitForFunction(() => document.getElementById('loading')?.style.display === 'none', null, { timeout: 120000 });
    p.oldLoadS = (Date.now() - t0) / 1000;
    await pg.waitForTimeout(4000);      // its main-thread streaming keeps filling the view after the loader hides
    const hud = await pg.textContent('#hud .stats');
    p.oldFps = Number((hud.match(/(\d+) fps/) ?? [])[1] ?? NaN);
    const file = join(bdir, `${String(p.n).padStart(2, '0')}-${p.id}-${p.view}.jpg`);
    await pg.screenshot({ path: file, type: 'jpeg', quality: 85 });
    console.log(`${file.replace(ROOT, '')}`);
    await pg.close();
  }
  ref.stop();
  await writeFile(join(ROOT, 'docs/perf', `${today()}-${milestone}-viewer-comparison.json`),
    JSON.stringify(poses.map((p) => ({ id: p.id, view: p.view, newApp: p.newStats, oldViewer: { loadS: p.oldLoadS, fps: p.oldFps } })), null, 1) + '\n');
}
} finally {
  await browser.close();
  preview.stop();
}
