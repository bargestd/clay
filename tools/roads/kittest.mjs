// Scripted check of interchange editing on the real GPU: select a kit by clicking one of its decks, raise that deck,
// scale the levels, screenshot, then reset. Against a dev server (default :5177).
//   node tools/roads/kittest.mjs [--base=...] [--id=ic-kanda] [--out=roads-kit-edit]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5177/';
const id = args.id ?? 'ic-kanda';
const out = join(ROOT, 'docs/screens', args.out ?? 'roads-kit-edit');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(base + '?q=high');
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  const c = await page.evaluate((sid) => { const p = window.__accra.roads.structures.placed.get(sid); return [p.x, p.y]; }, id);
  await page.evaluate(([x, y]) => window.__accra.look(x - 130, y - 160, 90, 38, -28), c);
  await page.evaluate(() => window.__accra.idle(90000));
  const waitBuilt = async (before) => {
    for (let i = 0; i < 100; i++) {
      const t = await page.evaluate((sid) => window.__accra.roads.structures.placed.get(sid).root?.uuid, id);
      if (t && t !== before) return t;
      await page.waitForTimeout(100);
    }
    throw new Error('no rebuild');
  };
  const shot = async (n) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 85 }); console.log('shot', n); };
  await page.keyboard.press('KeyT');
  // click the kit's middle on screen
  const at = await page.evaluate((sid) => {
    const st = window.__accra.roads.structures, p = st.placed.get(sid), cam = window.__accra.roads.toolbox.d.camera;
    const v = p.root.position.clone(); v.y += 8; v.project(cam);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }, id);
  let deck = null;
  for (const [dx, dy] of [[0, 0], [20, 10], [-20, 10], [0, 30], [40, -10], [-40, 20]]) {
    await page.mouse.click(at.x + dx, at.y + dy);
    await page.waitForTimeout(200);
    const s = await page.evaluate(() => [window.__accra.roads.toolbox.selected, window.__accra.roads.toolbox.selectedDeck]);
    if (s[0] === id && s[1]) { deck = s[1]; break; }
  }
  console.log('picked deck', deck);
  await shot('1-selected');
  if (deck) {
    const r0 = await page.evaluate((sid) => window.__accra.roads.structures.placed.get(sid).root.uuid, id);
    await page.fill('#tbDeckDh', '3');
    await page.dispatchEvent('#tbDeckDh', 'change');
    await waitBuilt(r0);
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('2-deck-raised');
  }
  const r1 = await page.evaluate((sid) => window.__accra.roads.structures.placed.get(sid).root.uuid, id);
  await page.fill('#tbLevels', '1.4');
  await page.dispatchEvent('#tbLevels', 'change');
  await waitBuilt(r1);
  await page.evaluate(() => window.__accra.idle(60000));
  await shot('3-levels');
  const ed = await page.evaluate((sid) => window.__accra.roads.structures.edits.structure(sid), id);
  console.log('edit', JSON.stringify(ed));
  const r2 = await page.evaluate((sid) => window.__accra.roads.structures.placed.get(sid).root.uuid, id);
  await page.evaluate((sid) => { window.__accra.roads.structures.change(sid, { reset: true }); return window.__accra.roads.structures.edits.save(); }, id);
  await waitBuilt(r2);
  await page.evaluate(() => window.__accra.idle(60000));
  await shot('4-reset');
} finally {
  await browser.close();
}
