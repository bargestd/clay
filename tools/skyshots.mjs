// Sky look-dev screenshots: sky-facing poses on one page load, once per named variant (a JS snippet run in the page
// before the poses are shot; `sky` is the VolumetricSky, `L` the Lighting object), against the sky session's dev
// server (:5179), on the real GPU.
//   node tools/skyshots.mjs --out=sky-wip --poses=sky-sun,sky-anti
//   node tools/skyshots.mjs '{"g25":"sky.looks.day.gain=2.5;sky.apply()","g35":"sky.looks.day.gain=3.5;sky.apply()"}' --sheet
//   options: --base=URL --posefile=tools/skyposes.json --q=high --params='sky=0' --size=1600x900 --night --sun=az,el
//            --wait=ms (after each pose settles; the clouds' temporal history needs a few frames)
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from './lib.mjs';

const variantArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const base = args.base ?? 'http://127.0.0.1:5179/';
const out = args.out ?? 'sky-wip';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, args.posefile ?? 'tools/skyposes.json'), 'utf8'));
const want = args.poses ? args.poses.split(',') : poses.map((p) => p.id);
const variants = Object.entries(JSON.parse(variantArg ?? '{"sky":""}'));
const outDir = join(ROOT, 'docs/screens', out);
await mkdir(outDir, { recursive: true });

const files = new Map(want.map((id) => [id, []]));
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&m5=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}${args.params ? '&' + args.params : ''}`);
  await waitForApp(page);
  if (args.sun) await page.evaluate(([az, el]) => window.__accra.lighting?.setSunAngles(az, el), args.sun.split(',').map(Number));
  for (const [tag, js] of variants) {
    if (js) await page.evaluate(`(() => { const L = window.__accra.lighting, sky = L && L.vsky; ${js} })()`);
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      if (!p) { console.error('no pose', id); continue; }
      const h = (p.heading * Math.PI) / 180;
      const x = p.x - Math.sin(h) * (p.back ?? 0), y = p.y - Math.cos(h) * (p.back ?? 0);
      const t0 = Date.now();
      await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
      const ok = await page.evaluate(() => window.__accra.idle(120000));
      await page.waitForTimeout(Number(args.wait ?? 1500));
      const file = join(outDir, `${id}-${tag}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      files.get(id).push([tag, file]);
      const s = await page.evaluate(() => window.__accra.stats());
      const c = await page.evaluate(() => { const v = window.__accra.lighting?.vsky; return v ? [...v.horizon.toArray(), ...v.upper.toArray()].map((n) => +n.toFixed(3)) : null; });
      console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${((Date.now() - t0) / 1000).toFixed(1)}s  ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris, `
        + `sky ${JSON.stringify(s.light?.sky ?? null)}${c ? ` horizon ${c.slice(0, 3)} upper ${c.slice(3)}` : ''}`);
    }
  }
  await page.close();
} finally {
  await browser.close();
}
if (args.sheet) {
  for (const [id, list] of files) {
    if (!list.length) continue;
    execFileSync('uv', ['run', '--no-project', '--with', 'pillow', 'python', join(ROOT, 'tools/sheet.py'), join(outDir, `${id}-sheet.jpg`),
      String(Math.min(list.length, 2)), ...list.map(([t, f]) => `${id} ${t}=${f}`)], { stdio: 'inherit' });
  }
}
