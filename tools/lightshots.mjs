// Lighting look-dev screenshots (PLAN §4 later task 1): the authored-street poses with the lighting upgrade off and on,
// against a running dev server (the lighting session's own on :5176 by default), on the real GPU.
//   node tools/lightshots.mjs --out=light-wip --poses=ac-air,ref-oas-w              (light=0 and light=1 for each pose)
//   options: --base=URL --variants=0,1 (light values; a variant may carry extra URL params: "1&qset=ao:0")
//            --posefile=tools/hero/poses.json --q=high --size=1600x900 --night --sun=az,el --wait=ms
//            --eval='JS run in the page before each pose (window.__accra.lighting is the Lighting object)'
//            --sheet (one labelled sheet per pose, variants side by side, via tools/sheet.py)
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const base = args.base ?? 'http://127.0.0.1:5176/';
const out = args.out ?? 'light-wip';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, args.posefile ?? 'tools/hero/poses.json'), 'utf8'));
const want = args.poses ? args.poses.split(',') : poses.map((p) => p.id);
const variants = (args.variants ?? '0,1').split(',');
const outDir = join(ROOT, 'docs/screens', out);
await mkdir(outDir, { recursive: true });

const files = new Map(want.map((id) => [id, []]));
const browser = await launchGpuBrowser();
try {
  for (const v of variants) {
    const tag = 'L' + v.replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '');
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.error(`  [${tag}] console ${m.type()}:`, m.text().slice(0, 300)); });
    page.on('pageerror', (e) => console.error(`  [${tag}] page error:`, e.message));
    const q = `?harness=1&m5=1&q=${args.q ?? 'high'}&light=${v}${args.night ? '&night=1' : ''}`;
    await page.goto(base + q);
    await waitForApp(page);
    if (args.sun) await page.evaluate(([az, el]) => window.__accra.lighting?.setSunAngles(az, el), args.sun.split(',').map(Number));
    for (const id of want) {
      const p = poses.find((x) => x.id === id);
      if (!p) { console.error('no pose', id); continue; }
      const h = (p.heading * Math.PI) / 180;
      const x = p.x - Math.sin(h) * (p.back ?? 0), y = p.y - Math.cos(h) * (p.back ?? 0);
      const t0 = Date.now();
      await page.evaluate(([x, y, agl, hd, pt]) => window.__accra.look(x, y, agl, hd, pt), [x, y, p.agl, p.heading, p.pitch]);
      if (args.eval) await page.evaluate(args.eval);
      const ok = await page.evaluate(() => window.__accra.idle(120000));
      await page.waitForTimeout(Number(args.wait ?? 800));
      const file = join(outDir, `${id}-${tag}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      files.get(id).push([tag, file]);
      const s = await page.evaluate(() => window.__accra.stats());
      console.log(`${file.replace(ROOT, '')}  ${ok ? '' : '(idle timeout) '}${((Date.now() - t0) / 1000).toFixed(1)}s  ${s.calls} draws, ${(s.tris / 1e6).toFixed(2)} M tris, `
        + `gpu ${Number(s.gpuMs ?? 0).toFixed(2)} ms${s.light ? '  ' + JSON.stringify(s.light) : ''}`);
    }
    await page.close();
  }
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
