// npm run shots:rig -- [--sex=male,female] [--views=front,side,back] [--skins=street] [--at=0.4] [--base=<url>]
// PLAN.md Phase 3's acceptance pictures: every clip on an Adam body on the street's 18 bones, beside today's
// person on the same clip, from the front, the side and the back (apps/sandbox/rig.html, window.__rig.sheet). With no
// --base, the sandbox's dev server is started here (Vite from Clay's node_modules, Adam's own config and cache)
// and stopped after. Writes docs/adam/phase-3/clips-<sex>-<view>.jpg (the street's own skinning) or
// clips-<sex>-<view>-<skin>.jpg (the full rig: full, corrected, dq; src/human/protocol.ts Skin) and a live-page picture
// rig-page.png.
import { mkdirSync, writeFileSync } from 'node:fs';
import { clay, here } from '../clay.mjs';
import { launchGpuBrowser } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const sexes = opt('sex', 'male,female').split(',');
const VIEWS = { front: 0, side: Math.PI / 2, back: Math.PI, three: 0.75 };
const views = opt('views', 'front,side,back').split(',');
const skins = opt('skins', 'street').split(',');
const SKIN_NAME = { street: "the street's 18 bones", full: 'the full rig', corrected: 'the full rig with its correctives', dq: 'the full rig, dual quaternions' };
const at = Number(opt('at', '0.4'));
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
  server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4294, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = 'http://127.0.0.1:4294/';
}
const out = here('docs/adam/phase-3');
mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(`${base}rig.html`);
  await page.evaluate(() => window.__rig.ready).catch((e) => { throw new Error(`the rig page: ${e}\n${errors.join('\n')}`); });
  const notes = await page.evaluate(() => window.__rig.notes);
  console.log('rig page:', JSON.stringify(notes));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/rig-page.png` });
  for (const skin of skins) {
    for (const sex of sexes) {
      for (const view of views) {
        const title = `Adam Phase 3: the ${notes.clips} clips on ${SKIN_NAME[skin]}, ${sex === 'male' ? 'man' : 'woman'}, ${view}; each pair today's person | Adam, ${Math.round(at * 100)} % into the clip`;
        const url = await page.evaluate((o) => window.__rig.sheet(o), { sex, turn: VIEWS[view], skin, at, title });
        const file = `${out}/clips-${sex}-${view}${skin === 'street' ? '' : `-${skin}`}.jpg`;
        writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
        console.log(file.replace(here() + '/', ''));
      }
    }
  }
  console.log('the full rig in the worker:', JSON.stringify(await page.evaluate(() => window.__rig.notes.pose)));
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
} finally {
  await browser.close();
  if (server) await server.close();
}
