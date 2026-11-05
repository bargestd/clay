// Does the terrain the GPU draws show through the roads? (tools/roads/flushcheck.mjs checks the CPU's side: the roads
// against the ground as the CPU works it out; this checks what is drawn.) At each pose, three pictures of the same
// still frame: as it is; with the terrain's meshes hidden; with the terrain and the road meshes hidden. Road pixels are
// where the second and third differ; terrain over the road is a road pixel where the first and second differ. Street
// life is hidden so the pictures hold the same things, and what moves by itself (clouds, water) is found by taking the
// first picture twice and left out. The pictures are decoded and compared in the page.
//   node tools/roads/flushgpu.mjs [--base=http://127.0.0.1:5233/] [--q=low] [--poses=kerb,hills] [--out=DIR]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
/** x, y, agl, heading, pitch: street level, a little up, and from above */
const POSES = {
  kerb: [2123.3, -6134.7, 1.8, 22, -4], kerbUp: [2123.3, -6134.7, 12, 22, -25],
  makola: [1452, -6845, 12, 200, -22], junction: [5491, -2573, 24, 20, -30], junctionLow: [5478, -2600, 1.7, 25, -4],
  sigB: [-3244.1, -395.8, 2.2, 54, -6], sigC: [3523.4, -4334.9, 2.2, 106, -6],
  hills: [-2930, 3833, 20, 320, -20], hillsLow: [-2930, 3833, 1.7, 320, -4],
  tabora: [-4728.5, 472.3, 12, 3, -25], taboraLow: [-4728.5, 472.3, 1.7, 3, -4],
  street: [1089.5, -4326.9, 1.7, 77, -3],
};
const base = args.base ?? 'http://127.0.0.1:5233/';
const want = (args.poses ?? Object.keys(POSES).join(',')).split(',');
const out = args.out ?? '';
if (out) mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'low'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  const show = (terrain, roads) => page.evaluate(([terrain, roads]) => {
    let root = window.__accra.life?.group;
    while (root?.parent) root = root.parent;
    root?.traverse((o) => {
      if (/^terrain(-|$)/.test(o.name)) o.visible = terrain;
      else if (/^(roads|decals|detail)_\d/.test(o.name)) o.visible = roads;
    });
    if (window.__accra.life?.group) window.__accra.life.group.visible = false;
  }, [terrain, roads]);
  const grab = async () => { await page.waitForTimeout(400); return (await page.screenshot()).toString('base64'); };
  const compare = (a, a2, b, c, keep) => page.evaluate(async ([a, a2, b, c, keep]) => {
    const px = async (s) => {
      const bm = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
      const cv = new OffscreenCanvas(bm.width, bm.height), g = cv.getContext('2d');
      g.drawImage(bm, 0, 0);
      return g.getImageData(0, 0, bm.width, bm.height);
    };
    const [A, A2, B, C] = await Promise.all([px(a), px(a2), px(b), px(c)]);
    const d = (x, y, o) => Math.abs(x.data[o] - y.data[o]) + Math.abs(x.data[o + 1] - y.data[o + 1]) + Math.abs(x.data[o + 2] - y.data[o + 2]);
    let road = 0, over = 0;
    const M = keep ? new ImageData(A.width, A.height) : null;
    for (let o = 0; o < A.data.length; o += 4) {
      const isRoad = d(B, C, o) > 24 && d(A, A2, o) <= 12, isOver = isRoad && d(A, B, o) > 36;
      if (isRoad) road++;
      if (isOver) over++;
      if (M) {
        M.data[o] = isOver ? 255 : A.data[o] >> 2; M.data[o + 1] = isOver ? 0 : A.data[o + 1] >> 2;
        M.data[o + 2] = isOver ? 255 : A.data[o + 2] >> 2; M.data[o + 3] = 255;
      }
    }
    let png = null;
    if (M && over) {
      const cv = new OffscreenCanvas(A.width, A.height);
      cv.getContext('2d').putImageData(M, 0, 0);
      const bytes = new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      png = btoa(s);
    }
    return { road, over, png };
  }, [a, a2, b, c, keep]);
  for (const id of want) {
    const p = POSES[id];
    if (!p) { console.error('no pose', id); continue; }
    await show(true, true);
    await page.evaluate((q) => window.__accra.look(...q), p);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(1500);
    await show(true, true);
    const a = await grab(), a2 = await grab();
    await show(false, true);
    const b = await grab();
    await show(false, false);
    const c = await grab();
    await show(true, true);
    const r = await compare(a, a2, b, c, !!out);
    console.log(`${id.padEnd(12)} road pixels ${r.road}, terrain over them ${r.over} (${r.road ? ((r.over / r.road) * 100).toFixed(2) : 0}%)`);
    if (out && r.png) writeFileSync(`${out}/${id}-over.png`, Buffer.from(r.png, 'base64'));
  }
} finally {
  await browser.close();
}
