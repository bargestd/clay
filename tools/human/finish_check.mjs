// node tools/human/finish_check.mjs [--levels=near,close] [--steps=24] [--base=<url>]
// The crowd's poses finished in each person's body worker (src/human/finish.ts: the placed shoes' press, the base
// layer's shape, the bounds) drawn as the page's own finishing draws them. The street-life playground's people of seed
// 7 are made, and four picked: a child (the minors' base layer), an adult in placed shoes, an adult with the pants
// shown, one more; then each is made again in a page of its own with the playground held, finishing in the worker
// (finish=1) and on the page (finish=0), stepped the same 60ths of a second through a walk, and shot from the front,
// the side and the feet. The two shots of each must be the same, pixel for pixel (a few for the GPU's own noise).
// Out: .cache/finish-check/<level>-<person>-<view>-<a|b>.png, and the differences printed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const levels = opt('levels', 'near,close').split(','), steps = Number(opt('steps', '24'));
// (--only=0,2: those of the people picked)
const only = opt('only', '') ? opt('only', '').split(',').map(Number) : null;
let base = opt('base', ''), server = null;
if (!base) {
  const { createServer } = await import(here('node_modules/vite/dist/node/index.js'));
  process.env.HMR = '0';
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4299, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4299/';
}
const out = here('.cache/finish-check');
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser({ uncapped: true });
const VIEWS = { front: [[0, 1.2, 2.6], [0, 0.95, 0]], side: [[2.4, 1.1, 0.4], [0, 0.9, 0]], feet: [[0.5, 0.45, 0.9], [0, 0.08, 0.05]] };
let worst = 0;
try {
  // (the people of seed 7, as the playground makes them: their DNAs as made canonical)
  const pick = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await pick.goto(`${base}street-life.html?panel=0&people=19&level=near&seed=7`);
  await pick.waitForFunction(() => window.__street?.state.ready && window.__street.people.length >= 19, null, { timeout: 900000, polling: 500 });
  const all = await pick.evaluate(() => window.__street.people.map((p) => {
    const d = p.h.dna, ws = (d.wardrobe ?? []).map((w) => w.id);
    return { dna: d, age: d.body.age, items: ws, shoes: ws.some((id) => window.__street.street.kit.garment(id)?.placed) };
  }));
  await pick.close();
  // (no child among them: one made from the first's DNA at 9, the minors' base layer under the same outfit)
  const child = all.find((x) => x.age < 18) ?? { ...all[0], dna: { ...all[0].dna, name: 'child', body: { ...all[0].dna.body, age: 9 } }, age: 9 };
  const shod = all.find((x) => x.age >= 18 && x.shoes);
  const rest = all.filter((x) => x !== child && x !== shod);
  const chosen = [child, shod, ...rest.slice(0, 2)].filter(Boolean);
  console.log(`people: ${chosen.map((c) => `${c.dna.name ?? '?'} (${c.age}${c.shoes ? ', placed shoes' : ''}: ${c.items.join(' ')})`).join('; ')}`);
  for (const level of levels) for (const [i, who] of chosen.entries()) {
    if (only && !only.includes(i)) continue;
    const shots = {};
    for (const finish of [true, false]) {
      const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.goto(`${base}street-life.html?panel=0&people=0&seed=7`);
      await page.waitForFunction(() => window.__street?.state.ready, null, { timeout: 120000, polling: 250 });
      // (the read-out's numbers differ run to run: hidden)
      await page.evaluate(() => { document.getElementById('pg-note').style.display = 'none'; });
      // (held: nothing moves but by a step; the person made with the walk, stepped the same 60ths in both pages,
      // each step's pose waited for)
      await page.evaluate(async ({ dna, level, finish }) => {
        const s = window.__street;
        s.street.set({ paused: true });
        const h = await s.spawnOne(dna, level, 'walk', { finish, cloth: 'skinned' });
        s.follow.i = 0;
        window.__h = h;
      }, { dna: who.dna, level, finish });
      for (let k = 0; k < steps; k++) {
        await page.evaluate(() => window.__street.street.step());
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(600);
      for (const [view, [at, look]] of Object.entries(VIEWS)) {
        await page.evaluate(({ at, look }) => { const f = window.__street.follow; f.at.set(...at); f.look.set(...look); }, { at, look });
        await page.waitForTimeout(250);
        const f = `${out}/${level}-${i}-${view}-${finish ? 'a' : 'b'}.png`;
        await page.screenshot({ path: f });
        shots[`${view}-${finish}`] = f;
      }
      if (errors.length) console.warn(`  ${level} ${i} finish=${finish}: ${errors.slice(0, 2).join(' | ')}`);
      await page.close();
    }
    // (pixel by pixel, in a page: how many differ, and by how much at the most)
    const cmp = await browser.newPage();
    for (const view of Object.keys(VIEWS)) {
      const [a, b] = [shots[`${view}-true`], shots[`${view}-false`]];
      const { readFileSync } = await import('node:fs');
      const r = await cmp.evaluate(async ([a, b]) => {
        const img = async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
        const [p, q] = [await img(a), await img(b)];
        let n = 0, most = 0;
        for (let k = 0; k < p.length; k += 4) { const d = Math.max(Math.abs(p[k] - q[k]), Math.abs(p[k + 1] - q[k + 1]), Math.abs(p[k + 2] - q[k + 2])); if (d > 2) n++; most = Math.max(most, d); }
        return { n, most, of: p.length / 4 };
      }, [readFileSync(a).toString('base64'), readFileSync(b).toString('base64')]);
      worst = Math.max(worst, r.n);
      console.log(`${level} person ${i} ${view}: ${r.n} of ${r.of} pixels differ (most by ${r.most})`);
    }
    await cmp.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
writeFileSync(`${out}/result.txt`, `worst ${worst} pixels\n`);
console.log(worst === 0 ? 'the same, pixel for pixel' : `differences: up to ${worst} pixels in a shot (see ${out})`);
