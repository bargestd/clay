// The palms (Kobina's 17 Oct 2026 asks; wasm/accra-trees palm.rs since 11 Dec 2026): coconut and royal palms placed
// with the editor's plants on Black Star Square's open ground, straight and bent, and pictured close, from under a crown,
// from the side and from further off (where they step down to the cheaper crowns); with what the vegetation drew at
// each pose.
//   node tools/editor/palmshots.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--out=editor-veg] [--qset=...]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const q = args.q ?? 'high';
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-veg');
await mkdir(out, { recursive: true });
const tag = args.tag ?? q;
// species 6 coconut, 7 royal; size class 20 (scale 1.0); bend in steps of 4 degrees; facing in degrees from east
const PLANTS = [
  { x: 3016, y: -6950, sp: 6, k: 20, bend: 0, yaw: 0 },
  { x: 3028, y: -6950, sp: 6, k: 20, bend: 5, yaw: 90 },
  { x: 3040, y: -6950, sp: 6, k: 21, bend: 11, yaw: 20 },
  { x: 3018, y: -6934, sp: 7, k: 21, bend: 0, yaw: 0 },
  { x: 3032, y: -6934, sp: 7, k: 20, bend: 2, yaw: 200 },
];
// x, y, height above the ground, heading (clockwise from north), pitch
const POSES = {
  eye: [3028, -6978, 1.7, 0, 12],
  up: [3017.5, -6952.5, 1.7, 20, 62],
  bark: [3014.2, -6953.2, 1.6, 30, 18],
  near: [3006, -6958, 4, 50, 6],
  side: [2990, -6944, 9, 90, 2],
  far: [2960, -7010, 12, 45, 3],
  air: [3000, -7010, 60, 30, -30],
};
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=${q}${args.qset ? `&qset=${args.qset}` : ''}#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor && window.__accra.veg, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  // the plants, as Place Plant puts them (into the block's plant edits, the block built again)
  await page.evaluate(async (plants) => {
    const ed = window.__accra.editor, s = ed.store.getState(), m = await import('/src/editor/ext/plants/module.tsx');
    const blocks = await import('/src/editor/modules/blocks.tsx');
    for (const p of plants) {
      const key = blocks.blockAt(p.x, p.y);
      s.addEntity(m.plantEntity(`plant-test-${p.x}-${p.y}`, key, { x: p.x, y: p.y, sp: p.sp, k: p.k, w: 4, h: 1, tone: 0, bend: p.bend, yaw: p.yaw }, { placed: true }), false, 'Place plant');
    }
    window.__accra.look(3028, -6978, 1.7, 0, 12);
    await new Promise((r) => setTimeout(r, 4000));
    await window.__accra.idle(60000);
  }, PLANTS);
  for (const [name, p] of Object.entries(POSES).filter(([n]) => !args.poses || args.poses.split(',').includes(n))) {
    const st = await page.evaluate(async (p) => {
      window.__accra.look(...p);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(30000);
      await new Promise((r) => setTimeout(r, 800));
      const v = window.__accra.stats().veg;
      return v ? `cards ${v.cards}, mid ${Math.round(v.mid)}, far ${Math.round(v.far)}; list tris ${(v.listTris / 1e3).toFixed(0)} k` : '';
    }, p);
    await page.screenshot({ path: join(out, `palms-${tag}-${name}.jpg`), type: 'jpeg', quality: 88 });
    console.log(`${name.padEnd(5)} ${st}`);
  }
  console.log(errors.length ? `console errors: ${errors.length}\n  ${errors.join('\n  ')}` : 'no console errors');
} finally {
  await browser.close();
}
