// The Flag tool (src/editor/modules/flags.tsx), checked by clicks on the real GPU against a dev server: a click on Black
// Star Square puts one down; its Properties; its design, pole and size changed there reach world.json and the flag; it
// is deleted, and undone. A screenshot of the editor with it selected and one from the square. Nothing is saved.
//   node tools/flags/editcheck.mjs [--base=http://127.0.0.1:5193/] [--out=flags-edit]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'flags-edit');
await mkdir(out, { recursive: true });
const AT = [3000, -6900];
const browser = await launchGpuBrowser();
const errors = [];
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(2000);
  await page.evaluate(([x, y]) => window.__accra.look(x, y - 30, 20, 0, -30), AT);
  await page.evaluate(() => window.__accra.idle(90000));
  const before = await page.evaluate(() => window.__accra.flags.count);
  const [sx, sy] = await page.evaluate(async ([x, y]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y), -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, AT);
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.flag'));
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(1500);
  const ent = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'flag' && e.id !== 'g:flags'));
  check(!!ent, 'a click with the Flag tool placed one');
  check((await page.evaluate(() => window.__accra.flags.count)) === before + 1, 'the flag asset flies it');
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([id]); }, ent.id);
  await page.waitForTimeout(800);
  const pane = await page.evaluate(() => document.body.innerText);
  check(/design/i.test(pane) && /diameter at the foot/i.test(pane) && /on a plinth/i.test(pane), 'Properties shows its design, pole and size');
  await page.screenshot({ path: join(out, '1-placed.jpg'), type: 'jpeg', quality: 85 });
  // its design, pole and size, as Properties sets them
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('t');
    s.updateEntity(id, { data: { ...e.data, design: 'canoe-stripes', height: 14, diameter: 0.25, finish: 0, plinth: true, fly: 3, hoist: 2 } }); }, ent.id);
  await page.waitForTimeout(1200);
  const rec = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.flags?.[0]);
  console.log('  world.json flags:', JSON.stringify(rec));
  check(rec?.design === 'canoe-stripes' && rec?.height === 14 && rec?.plinth === true && rec?.fly === 3, 'the change reached world.json');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  await page.evaluate(([x, y]) => window.__accra.look(x - 14, y - 6, 8, 70, 14), AT);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, '2-flying.jpg'), type: 'jpeg', quality: 88 });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  await page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), ent.id);
  await page.waitForTimeout(800);
  check((await page.evaluate(() => window.__accra.flags.count)) === before, 'deleted: gone');
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await page.waitForTimeout(800);
  check((await page.evaluate(() => window.__accra.flags.count)) === before + 1, 'undone: back');
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors', fail ? `, ${fail} FAILED` : ', all passed');
