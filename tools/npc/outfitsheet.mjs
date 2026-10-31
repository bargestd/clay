// A picture of tools/npc/outfitsheet.html (the street's outfits, drawn by the game's own people program):
//   node tools/npc/outfitsheet.mjs <out.jpg> [groups.json] [--base=http://127.0.0.1:5214] [--cols=6]
// The groups (tools/npc/outfits.json by default) are [{ title, cells: [{ label, sub, body, look, clip, t, turn, zoom,
// aim, w, h }] }]: `body` a people variant's name (people.json), `look` src/editor/peoplePreview.ts PersonLook.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const [out, file = join(ROOT, 'tools/npc/outfits.json')] = pos;
const base = opt('base', 'http://127.0.0.1:5214'), cols = Number(opt('cols', 6));
const groups = JSON.parse(await readFile(file, 'utf8'));
const browser = await launchGpuBrowser();
try {
  const w = Math.max(...groups.map((g) => (g.cols ?? cols) * ((g.cells[0]?.w ?? 300) + 6))) + 12;
  const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console:', m.text().slice(0, 400)); });
  await page.goto(`${base}/tools/npc/outfitsheet.html`);
  await page.waitForFunction(() => typeof window.sheet === 'function', null, { timeout: 120000 });
  const n = await page.evaluate(([g, c]) => window.sheet(g, c), [groups, cols]);
  await page.screenshot({ path: out, type: 'jpeg', quality: 90, fullPage: true });
  console.log(`${n} outfits: ${out}`);
} finally { await browser.close(); }
