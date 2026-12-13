// npm run shots -- [--presets=low,medium,high,ultra] [--poses=kerb,makola,junction-eye,people-zoom] [--base=<url>]
// Pictures of the sandbox's street scene at Clay's people poses (tools/npc/poses.json), per preset, following Clay's
// tools/npc/peopleshots.mjs: headless Chromium with Clay's flags, the page stocked before each shot. They go to
// docs/screens/sandbox/<preset>-<pose>.jpg (git-ignored, as in Clay). With no --base, the sandbox build from the bench
// (.cache/bench-sandbox) is served by Vite's preview; build it with `npm run bench -- x --no-flight --rounds=0` or pass
// the dev server (--base=http://127.0.0.1:5290/). These are for looking at, not for the look-check's full ring, which is
// Clay's look server's job once Adam draws something of its own.
import { mkdirSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { POSES, VIEWPORTS, launchGpuBrowser, waitForApp } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const presets = opt('presets', 'low,medium,high,ultra').split(',');
const poses = opt('poses', 'kerb,makola,junction-eye,people-zoom').split(',').map((id) => POSES.find((p) => p.id === id)).filter(Boolean);
let base = opt('base', '');
let server = null;
if (!base) {
  const { preview } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await preview({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', build: { outDir: here('.cache/bench-sandbox') }, preview: { port: 4293, host: '127.0.0.1', strictPort: true } });
  base = 'http://127.0.0.1:4293/';
}
const out = here('docs/screens/sandbox');
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser({ uncapped: false });
try {
  for (const preset of presets) {
    const ctx = await browser.newContext(VIEWPORTS[preset]);
    const page = await ctx.newPage();
    await page.goto(`${base}?harness=1&q=${preset}`);
    await waitForApp(page);
    await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
    for (const p of poses) {
      await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(5000);
      const file = `${out}/${preset}-${p.id}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
      console.log(file.replace(here() + '/', ''));
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  if (server) await server.close();
}
