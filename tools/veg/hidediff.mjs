// The hiding of plants behind what stands in front of them (Quality.vegHide), checked by what it changes on screen: at each pose, with the scene's clock
// stopped (src/core/freeze.ts: no wind, no traffic, no water moving), a frame with the hiding off, one with it on, and one
// off again. Whatever differs between the two "off" frames is the noise floor (streaming, dithering that is not fixed);
// whatever differs between "off" and "on" beyond it is a plant the hiding took away that could be seen. The frames and
// a picture of the differences go to --out; the counts are printed.
//   node tools/veg/hidediff.mjs --out=/abs/dir [--poses=achimota-eye,...] [--q=high] [--size=1600x900] [--qset=a:b]
// Starts its own dev server (tools/vite.veg.config.ts) unless --base= names one (VEG_PORT picks its port).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
import { startVegServer } from './server.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)];
}));
if (!args.out) throw new Error('--out=/abs/dir');
const server = args.base ? null : await startVegServer();
const base = args.base ?? server.url;
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const all = JSON.parse(await readFile(join(ROOT, 'tools/veg/poses.json'), 'utf8'));
if (args.pose) args.pose.split(';').forEach((t, i) => { const [x, y, agl, heading, pitch] = t.split(',').map(Number); all.push({ id: `p${i}`, x, y, agl, heading, pitch }); });
const want = (args.poses ?? 'achimota-eye,legon-eye,airport-res-eye').split(',');
await mkdir(args.out, { recursive: true });
const qset = ['sounds:0,engineVoices:0,sfxVoices:0', args.qset].filter(Boolean).join(',');

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console:', m.text().slice(0, 400)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}&veg=1&qset=${qset}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForTimeout(Number(args.warm ?? 15000));
  for (const id of want) {
    const p = all.find((q) => q.id === id);
    if (!p) { console.error(`no pose ${id}`); continue; }
    await page.evaluate(async () => { (await import('/src/core/freeze.ts')).setFrozen(false); });
    await page.evaluate(([x, y, a, h, pt]) => window.__accra.look(x, y, a, h, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(4000);
    await page.evaluate(async () => { (await import('/src/core/freeze.ts')).setFrozen(true); });
    // a state, then frames until the selector has answered for it and the GPU has drawn it
    const shot = async (on, name) => {
      const st = await page.evaluate(async (on) => {
        const A = window.__accra, v = A.veg, n0 = A.stats().veg.selects;
        v.setHide(on);
        const frames = (n) => new Promise((res) => { let k = 0; const f = () => (++k < n ? requestAnimationFrame(f) : res()); requestAnimationFrame(f); });
        for (let t = 0; t < 200 && A.stats().veg.selects < n0 + 2; t++) await frames(2);
        await frames(20);
        const s = A.stats().veg;
        // (the view's depths as the impostors read them: its size, how far an impostor may reach, the cells hidden at all)
        const U = v.farMat?.uniforms, P = U?.uHideP.value, d = v.hideTex?.image.data;
        let cells = 0, near = 1e9;
        if (P && P.z > 0 && d) for (let j = 0; j < P.w; j++) for (let i = 0; i < P.z; i++) { const x = d[j * 192 + i]; if (x < 1e8) { cells++; near = Math.min(near, x); } }
        return { selects: s.selects - n0, cards: s.cards, mid: s.mid, far: s.far, tris: s.listTris, hidden: s.hidden,
          grid: P ? [P.z, P.w, U.uHideK.value] : null, cells, near: +near.toFixed(1) };
      }, on);
      await page.screenshot({ path: join(args.out, `${id}-${name}.png`) });
      return st;
    };
    const a = await shot(false, 'off');
    const b = await shot(true, 'on');
    const c = await shot(false, 'off2');
    console.log(`${id.padEnd(16)} off ${a.cards}/${a.mid}/${a.far} ${(a.tris / 1e3).toFixed(0)} k  on ${b.cards}/${b.mid}/${b.far} ${(b.tris / 1e3).toFixed(0)} k  hid ${b.hidden} plants  `
      + `view ${b.grid ? b.grid.join('x') : '-'} cells hidden ${b.cells} (nearest ${b.near} m)  (selects ${a.selects} ${b.selects} ${c.selects})`);
    await writeFile(join(args.out, `${id}.json`), JSON.stringify({ off: a, on: b, off2: c }));
  }
} finally {
  await browser.close();
  server?.stop();
}
