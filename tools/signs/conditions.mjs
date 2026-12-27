// The road signs and lane paint under one condition a run, for laying runs side by side (retro on and off, wet and dry, a
// preset against another, an old build against the new): a junction's board from the driver's seat, the lane lines before
// it, straight down on them, and a round sign. Runs against a dev server; nothing is saved.
//   node tools/signs/conditions.mjs --tag=wet [--base=..] [--q=high] [--qset=retro:0] [--night] [--lamps] [--rain=1] [--sun=az,alt (degrees)]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const out = join(ROOT, 'docs/screens/signs-cond');
await mkdir(out, { recursive: true });
const V = [
  { id: 'board', x: 4320.2, y: -2322.4, h: 1.4, hd: 304, p: 3 }, { id: 'green', x: 4184.9, y: -2388.9, h: 1.4, hd: 30, p: 3 },
  { id: 'far', x: 4353.4, y: -2344.8, h: 1.4, hd: 304, p: 1 }, { id: 'giveway', like: 'give-way-1' },
  { id: 'down25', x: 4310, y: -2316, h: 25, hd: 304, p: -89 }, { id: 'down60', x: 4310, y: -2316, h: 60, hd: 304, p: -89 },
];
const poses = (await import('node:fs')).readFileSync(join(ROOT, 'tools/signs/poses.json'), 'utf8');
for (const v of V) if (v.like) { const p = JSON.parse(poses).find((q) => q.id === v.like); Object.assign(v, { x: p.x, y: p.y, h: p.agl, hd: p.heading, p: p.pitch }); }
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${args.base ?? 'http://127.0.0.1:5193/'}?harness=1&q=${args.q ?? 'high'}&qset=sounds:0,engineVoices:0,sfxVoices:0${args.qset ? ',' + args.qset : ''}${args.night ? '&night=1' : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  if (args.rain) await page.evaluate((r) => window.__accra.weather().set({ rain: r, cover: 0.9 }), Number(args.rain));
  if (args.sun) await page.evaluate(([a, b]) => window.__accra.setSun?.(a, b), args.sun.split(',').map(Number));
  for (const v of V) {
    await page.evaluate(([x, y, h, hd, p, on]) => {
      const a = window.__accra; a.look(x, y, h, hd, p);
      if (!on) return;
      const t = Math.PI / 180, dx = Math.sin(hd * t), dy = Math.cos(hd * t), g = a.groundAt(x, y), rec = [];
      for (const s of [-0.65, 0.65]) rec.push(x + dy * s + dx * 0.9, g + 0.75, -(y - dx * s + dy * 0.9), 30, dx, 0, -dy, Math.tan(1 * t), 21500, 20000, 16500, 1 / Math.tan(24 * t), 0.08, 1 / Math.tan(12 * t), 2, 0, 0, 0, 0, 0);
      a.lightsDebug({ lamps: rec });
    }, [v.x, v.y, v.h, v.hd, v.p, !!args.lamps]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(args.rain ? 4000 : 1200);
    await page.screenshot({ path: join(out, `${args.tag ?? 'plain'}-${v.id}.jpg`), type: 'jpeg', quality: 90 });
  }
} finally { await browser.close(); }
