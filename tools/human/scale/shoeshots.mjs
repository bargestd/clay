// Adam shoeshots: the shoes as the street draws them, on people walking in the street-life playground (the ladder on,
// so each shoe is at its wearer's level's: ladder.ts Rung.shoe). For each of the first
// N people: both feet close from the front, the back, the left, the right and above (the ladder's L0/L1, the shoe's
// L0), then the whole person from 7 m and 14 m (the ladder's middle levels: the shoe's L1 and L2), the feet cropped
// and enlarged as they are drawn. The right shoe is the left mirrored at draw time: these are what show it.
// node shoeshots.mjs [--people=8] [--seed=7] [--port=4297] [--dpr=2] [--views=far25,far45,far80]
// Out: .cache/human-scale/shoeshots/<i>-<model>-<view>-L<rung>.png (kept out of git)
import { mkdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '8')), seed = opt('seed', '7'), port = Number(opt('port', '4297')), dpr = Number(opt('dpr', '2'));
const out = ROOT + '.cache/human-scale/shoeshots/';
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: false });
const VIEWS = [
  // [name, camera (the person's own space: +z ahead, +x their left, +y up), look at, wait ms]
  ['front', [0, 0.32, 1.0], [0, 0.06, 0.12], 2500],
  ['back', [0, 0.32, -1.0], [0, 0.06, -0.05], 2500],
  ['left', [0.95, 0.25, 0.08], [0, 0.06, 0.05], 2500],
  ['right', [-0.95, 0.25, 0.08], [0, 0.06, 0.05], 2500],
  ['above', [0.15, 1.1, 0.55], [0, 0.03, 0.08], 2500],
  ['far7', [1.2, 1.4, 7], [0, 0.8, 0], 3500],
  ['far14', [2, 1.6, 14], [0, 0.8, 0], 3500],
  // (farther: the ladder's levels 2 to 4, where the shoe's L1 and L2 are drawn; the camera at eye height)
  ['far25', [3, 1.7, 25], [0, 0.8, 0], 3500],
  ['far45', [5, 1.7, 45], [0, 0.8, 0], 3500],
  ['far80', [8, 1.7, 80], [0, 0.8, 0], 3500],
];
const only = opt('views', '');
const views = only ? VIEWS.filter(([n]) => only.split(',').includes(n)) : VIEWS;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=${seed}&sounds=0`);
  const t0 = Date.now();
  for (;;) {
    const s = await page.evaluate(() => { const s = window.__street; return s ? { ready: s.state.ready, n: s.people.length } : null; }).catch(() => null);
    if (s && s.ready && s.n >= people) break;
    if (Date.now() - t0 > 600000) throw new Error('not ready in 10 min');
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(4000);
  const list = [];
  for (let i = 0; i < people; i++) {
    const who = await page.evaluate((i) => { const p = window.__street.people[i]; const m = p?.h.shoes?.placing?.manifest; return { model: m?.model ?? 'barefoot' }; }, i);
    for (const [name, at, look, wait] of views) {
      await page.evaluate(({ i, at, look }) => { const f = window.__street.follow; f.i = i; f.at.set(...at); f.look.set(...look); }, { i, at, look });
      await page.waitForTimeout(wait);
      const rung = await page.evaluate((i) => window.__street.people[i].h.ladderLevel, i);
      // (far: the person's feet, where they are drawn, cropped round the middle of the frame's lower half)
      let clip;
      if (name.startsWith('far')) {
        const box = await page.evaluate((i) => {
          const s = window.__street, p = s.people[i], T = s.THREE, o = p.h.object, cam = s.camera, c = s.renderer.domElement.getBoundingClientRect();
          o.updateMatrixWorld();
          const v = new T.Vector3(0, 0.05, 0.05).applyMatrix4(o.matrixWorld).project(cam);
          return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height };
        }, i);
        // (the crop shrinks with the distance: the feet at the same share of it)
        const k = name === 'far7' ? 1 : name === 'far14' ? 0.6 : name === 'far25' ? 0.4 : 0.3;
        clip = { x: Math.max(0, box.x - 40 * k), y: Math.max(0, box.y - 30 * k), width: Math.round(80 * k), height: Math.round(50 * k) };
      }
      const file = `${out}${i}-${who.model}-${name}-L${rung}.png`;
      await page.screenshot({ path: file, ...(clip ? { clip } : {}) });
      list.push({ i, model: who.model, view: name, rung, file });
    }
  }
  writeFileSync(`${out}list.json`, JSON.stringify({ errors, list }, null, 1));
  console.log(`${list.length} shots, ${errors.length} page errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}; ${out}`);
} finally {
  await browser.close();
  await server.close();
}
