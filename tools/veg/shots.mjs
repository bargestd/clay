// Vegetation screenshots and counts at fixed poses, on the real GPU. Starts its own dev server (tools/vite.veg.config.ts,
// :5184, as tools/m5shots.mjs does) and stops it, unless --base= names a running one.
//   node tools/veg/shots.mjs --out=/abs/or/docs-screens-relative --poses=legon-eye,achimota-air
//   --pose=x,y,agl,heading,pitch;...   poses of the moment instead (p0, p1, ...)
//   options: --q=high|low|medium|ultra --qset=a:b,c:d --extra=veg=0 --size=1600x900 --night --wait=ms (after idle)
// Poses are local metres (x east, y north), height above ground, heading (clockwise from north) and pitch, in
// tools/veg/poses.json. Each shot prints what the vegetation drew there (plants by rung, triangles, the selector's time).
import { mkdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
const server = args.base ? null : await startVegServer();
const base = args.base ?? server.url;
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const all = JSON.parse(await readFile(join(ROOT, 'tools/veg/poses.json'), 'utf8'));
// (--pose=x,y,agl,heading,pitch;... : poses of the moment, named p0, p1 ...)
if (args.pose) args.pose.split(';').forEach((t, i) => { const [x, y, agl, heading, pitch] = t.split(',').map(Number); all.push({ id: `p${i}`, x, y, agl, heading, pitch }); });
const want = args.poses ? args.poses.split(',') : args.pose ? all.filter((p) => /^p\d+$/.test(p.id)).map((p) => p.id) : all.map((p) => p.id);
const out = args.out ?? 'veg';
const outDir = isAbsolute(out) ? out : join(ROOT, 'docs/screens', out);
await mkdir(outDir, { recursive: true });

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || (args.log && m.type() === 'warning')) console.error('  console:', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}&veg=${args.veg ?? '1'}${args.night ? '&night=1' : ''}${args.qset ? '&qset=' + args.qset : ''}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  for (const id of want) {
    const p = all.find((q) => q.id === id);
    if (!p) { console.error(`no pose ${id}`); continue; }
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(Number(args.wait ?? 600));
    const s = await page.evaluate(() => { const s = window.__accra.stats(); return { veg: s.veg, calls: s.calls, tris: s.tris, fps: s.fps, mem: s.memory, layer: s.layers.veg }; });
    await page.screenshot({ path: join(outDir, `${id}${args.tag ? '-' + args.tag : ''}.jpg`), type: 'jpeg', quality: 88 });
    const v = s.veg;
    console.log(`${id.padEnd(16)} draws ${s.calls}, tris ${(s.tris / 1e6).toFixed(2)} M`
      + (v ? ` | plants ${v.plants} in ${v.chunks} chunks; cards ${v.cards}, mid ${v.mid}, far ${v.far}, shadow ${v.shadow}; list tris ${(v.listTris / 1e3).toFixed(0)} k; `
        + `select ${v.selectMs} ms (max ${v.selectMsMax}, ${v.selects} runs, ${v.visited} visited); thresholds ${JSON.stringify(v.thresholds)}` : ' | no vegetation')
      + (s.layer ? ` | veg layer ${s.layer.ready} chunks, ${s.layer.geometryMB.toFixed(2)} MB, gen ${s.layer.genMsAvg.toFixed(2)} ms` : ''));
  }
} finally {
  await browser.close();
  server?.stop();
}
