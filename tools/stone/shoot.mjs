// Shots and frame times of the stone test page (tools/stone/stone.html) in headless Chromium on the real GPU.
//   node tools/stone/shoot.mjs shots  '<query>' pose,pose,...      -> docs/screens/look/stone/<tag>-<pose>.jpg
//   node tools/stone/shoot.mjs bench  '<q1>|<q2>|...' pose,pose,... [--rounds=3] [--frames=240] [--size=2560x1440]
// The bench is uncapped (no vsync) and interleaved: every variant at a pose, then again, round after round; the median
// of each variant's medians is reported. Needs the look server on :5271.
import { launchGpuBrowser } from '../lib.mjs';

const [mode, queries, poseList, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => a.replace(/^--/, '').split('=')));
const base = opt.base ?? 'http://127.0.0.1:5271/tools/stone/stone.html';
const size = opt.size ?? '1600x900';
const [W, H] = size.split('x').map(Number);
const poses = (poseList ?? 'bank').split(',');
const variants = queries.split('|');

const browser = await launchGpuBrowser({ uncapped: mode === 'bench' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

async function open(q) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 4000)); });
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 2000)));
  await page.goto(`${base}?${q}&size=${size}&hud=0`);
  await page.waitForFunction(() => window.__st !== undefined, null, { timeout: 60000 });
  await page.evaluate(() => window.__st.ready);
  if (errs.length) console.log(`[${q}]`, errs.join('\n'));
  return page;
}

if (mode === 'shots') {
  const tag = opt.tag ?? queries.replace(/[^a-z0-9]+/gi, '_');
  const page = await open(queries);
  for (const p of poses) {
    await page.evaluate((p) => window.__st.setPose(p), p);
    await page.evaluate(() => window.__st.frames(4));
    await page.evaluate((n) => window.__st.shot(n), `stone/${tag}-${p}`);
    console.log(`docs/screens/look/stone/${tag}-${p}.jpg`);
  }
} else {
  // (one page at a time: pages left open keep drawing and share the GPU)
  const rounds = Number(opt.rounds ?? 3), frames = Number(opt.frames ?? 240);
  const res = {};
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < variants.length; i++) {
      const page = await open(variants[i]);
      for (const p of poses) {
        await page.evaluate((p) => window.__st.setPose(p), p);
        await page.evaluate(() => window.__st.frames(60));
        const m = await page.evaluate((n) => window.__st.frames(n), frames);
        ((res[p] ??= {})[variants[i]] ??= []).push(m.median);
      }
      await page.close();
    }
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const p of poses) {
    console.log(`\n${p} (${size}, median of ${rounds} x ${frames} frames, uncapped)`);
    const b = med(res[p][variants[0]]);
    for (const v of variants) {
      const m = med(res[p][v]);
      console.log(`  ${m.toFixed(3)} ms  ${(m - b >= 0 ? '+' : '') + (m - b).toFixed(3)}  [${res[p][v].map((x) => x.toFixed(2)).join(' ')}]  ${v}`);
    }
  }
}
await browser.close();
