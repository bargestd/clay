// The shoes' look check (13 Dec 2026): each shoe as made (.cache/shoes-asmade, kept by lighten.mjs) beside its
// lightened levels, the left from eight sides and the mirrored right from four (apps/sandbox/shoe-look.ts), one
// picture a shoe in the scratch folder given (never in git).
//   node tools/human/wardrobe/shoes/lookcheck.mjs OUT_DIR [model …] [--px=N]   (--px: each view at the size the street
//   draws it, the shoe N pixels long, enlarged: <model>-pxN.png)
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
const ROOT = new URL('../../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const args = process.argv.slice(2), px = Number(args.find((a) => a.startsWith('--px='))?.slice(5) ?? 0);
const [out, ...only] = args.filter((a) => !a.startsWith('--')), extra = args.filter((a) => a === '--nomap' || a === '--tan' || a === '--facen').map((a) => a.slice(2));
if (!out) throw new Error('usage: lookcheck.mjs OUT_DIR [model …]');
mkdirSync(out, { recursive: true });
const MADE = ROOT + '.cache/shoes-asmade/';
const models = only.length ? only : readdirSync(MADE).filter((m) => existsSync(`${MADE}${m}/shoe.json`));
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const port = 4311;
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser();
try {
  for (const model of models) {
    const page = await browser.newPage({ viewport: { width: 1600, height: 3250 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/__asmade/**', (r) => {
      const f = MADE + decodeURIComponent(new URL(r.request().url()).pathname.replace('/__asmade/', ''));
      return existsSync(f) ? r.fulfill({ body: readFileSync(f), headers: { 'Content-Type': f.endsWith('.json') ? 'application/json' : 'application/octet-stream', 'Cross-Origin-Resource-Policy': 'same-origin' } }) : r.fulfill({ status: 404 });
    });
    await page.goto(`http://127.0.0.1:${port}/shoe-look.html?shoe=${model}${px ? `&px=${px}` : ''}${extra.map((e) => `&${e}`).join('')}`);
    await page.waitForFunction(() => window.__shoe, null, { timeout: 120000 });
    const info = await page.evaluate(() => window.__shoe);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${model}${px ? `-px${px}` : ''}${extra.map((e) => `-${e}`).join('')}.png`, fullPage: true });
    console.log(JSON.stringify({ ...info, errors: errors.slice(0, 3) }));
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
