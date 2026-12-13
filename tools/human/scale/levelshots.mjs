// Adam levelshots: people in the street-life playground walked out through the ladder's levels and back (the camera
// following each one away to the far level, then in again), each person shot whole at every stop, cropped round them
// as they are drawn: the body, the clothes and the shoes at each level, after a switch both ways (the clothes' fits
// made ahead for the levels either side alone since 13 Dec 2026: spawn.ts warmAround). Page errors and the people's
// warnings (an outfit or a layer that could not be had at a level) are listed.
// node levelshots.mjs [--people=4] [--seed=7] [--port=4298] [--dpr=2]
// Out: .cache/human-scale/levelshots/<i>-<step>-<metres>m-L<level>[-].png, list.json (kept out of git)
import { mkdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '4')), seed = opt('seed', '7'), port = Number(opt('port', '4298')), dpr = Number(opt('dpr', '2'));
const out = ROOT + '.cache/human-scale/levelshots/';
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: false });
// (metres from the person, out and back: L0/L1 close, L2, L3 and its lower part, L4 and its lower part; the page's
// pixels are twice the shot's CSS pixels at dpr 2)
const STOPS = [2.5, 5, 9, 16, 30, 60, 90, 150, 260, 150, 60, 30, 16, 9, 5, 2.5];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: dpr });
  const errors = [], warnings = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warnings.push(m.text().slice(0, 300)); });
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
    for (let k = 0; k < STOPS.length; k++) {
      const d = STOPS[k];
      await page.evaluate(({ i, d }) => { const f = window.__street.follow; f.i = i; f.at.set(0.25 * d, 1.5, d); f.look.set(0, 0.9, 0); }, { i, d });
      // (the switch's hold, its fit and the first pose at it)
      await page.waitForTimeout(3500);
      const at = await page.evaluate((i) => {
        const s = window.__street, p = s.people[i], T = s.THREE, o = p.h.object, cam = s.camera, c = s.renderer.domElement.getBoundingClientRect();
        o.updateMatrixWorld();
        const pt = (y) => { const v = new T.Vector3(0, y, 0).applyMatrix4(o.matrixWorld).project(cam); return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height }; };
        return { foot: pt(-0.02), head: pt(1.85), level: p.h.ladderLevel, low: !!p.h.ladderLow };
      }, i);
      const h = Math.max(24, at.foot.y - at.head.y), w = Math.max(16, 0.6 * h);
      const clip = { x: Math.max(0, at.foot.x - w / 2), y: Math.max(0, at.head.y - 0.08 * h), width: Math.round(w), height: Math.round(1.16 * h) };
      const file = `${out}${i}-${String(k).padStart(2, '0')}-${d}m-L${at.level}${at.low ? '-' : ''}.png`;
      await page.screenshot({ path: file, clip });
      list.push({ i, step: k, metres: d, level: at.level, low: at.low, px: Math.round(h), file });
    }
  }
  writeFileSync(`${out}list.json`, JSON.stringify({ errors, warnings, list }, null, 1));
  console.log(`${list.length} shots, ${errors.length} page errors, ${warnings.length} warnings${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}; ${out}`);
  for (const w of [...new Set(warnings)].slice(0, 12)) console.log('  warn:', w);
} finally {
  await browser.close();
  await server.close();
}
