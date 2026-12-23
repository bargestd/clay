// The thatch roof picked in the editor's building pane by clicks (src/editor/panels/building.tsx), on the real GPU
// against a dev server: a city house clicked, its Roof tab's Surface made Thatch, its Age set, what Save would write, the
// house built again with it, undo; and the same for a building placed in the editor (Roof material). Nothing is saved:
// every request but a read is refused, and the placed test house is in the page's own copy of world.json.
//   node tools/editor/thatchcheck.mjs <outdir> [--base=http://127.0.0.1:5391] [--q=high]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const q = opt.q ?? 'high';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; return ok; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  await page.route(/edits\/world\.json/, async (r) => {
    const got = await r.fetch(), w = await got.json(), b = ((w.blocks ??= {})['54,25'] ??= {});
    b.placed = [...(b.placed ?? []), { id: 'pb_thatchtest', category: 'house', x: 7311, y: 2981, w: 8, d: 6, turn: 0.3, floors: 1, typ: 2, roof: 'gable' }];
    await r.fulfill({ response: got, json: w });
  });
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) { console.error('  console error:', m.text().slice(0, 500)); fail++; } });
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/?q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  const pane = page.getByRole('region', { name: 'Properties' });
  const settle = async () => { await page.waitForTimeout(700); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(500); };
  const shot = (n) => page.screenshot({ path: join(out, `${n}-${q}.jpg`), type: 'jpeg', quality: 90 });
  const sel = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? { id: e.id, kind: e.kind, name: e.name, data: e.data } : null; });
  const saved = () => page.evaluate(() => window.__accra.editor.host.worldEdits.data.blocks?.['54,25'] ?? null);
  /** the house at (x, y), its roof about `up` m over the ground: looked at, then clicked on its roof */
  const pick = async (x, y, up, from) => {
    await page.evaluate(([x, y, f]) => window.__accra.look(x + f[0], y + f[1], f[2], f[3], f[4]), [x, y, from]);
    await settle();
    const at = await page.evaluate(async ([x, y, up]) => {
      const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
      const v = new h.camera.position.constructor(x, window.__accra.groundAt(x, y) + up, -y).project(h.camera);
      return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
    }, [x, y, up]);
    await page.mouse.click(...at);
    await page.waitForTimeout(700);
    return sel();
  };
  const choose = async (what) => {
    const s = pane.locator('select', { has: page.locator('option[value="thatch"]') }).first();
    if (!check(await s.count() === 1, `${what}: the list has Thatch (straw): ${(await s.locator('option').allTextContents().catch(() => [])).join(', ')}`)) return false;
    await s.scrollIntoViewIfNeeded(); await s.selectOption('thatch'); await settle();
    return true;
  };
  const roofTab = async () => { const t = pane.getByRole('tab', { name: 'Roof' }); if (await t.count()) { await t.first().click(); await page.waitForTimeout(400); } };

  const HIP = [7325.9, 2998.9, 3.0, [0, -10, 14, 0, -48]], PLACED = [7311, 2981, 4.2, [-6, -10, 8, 31, -26]];
  let e = await pick(...HIP);
  await shot('city-before');
  if (check(e?.kind === 'building', `a click picks the city's house: ${e?.kind} ${e?.name}`)) {
    await roofTab();
    if (await choose('Roof > Surface')) {
      await shot('city-thatch');
      // (its scrub field dragged to the right, past its end)
      const b = await pane.locator('.acc-scrub', { hasText: /Age/ }).first().boundingBox();
      if (check(!!b, 'the Age field')) {
        const x0 = b.x + b.width * 0.7, y0 = b.y + b.height / 2;
        await page.mouse.move(x0, y0); await page.mouse.down();
        for (let i = 1; i <= 40; i++) await page.mouse.move(x0 + i * 10, y0);
        await page.mouse.up();
      }
      await settle(); await shot('city-old');
      e = await sel();
      const w = (await saved())?.buildings?.[String(e.data.bid)];
      check(e.data.roofKind === 'thatch' && Number(e.data.roofAge) > 0.6, `the house has it: ${e.data.roofKind}, age ${e.data.roofAge}`);
      check(w?.roofKind === 'thatch' && Number(w?.roofAge) > 0.6, `what Save would write: ${JSON.stringify(w)}`);
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); }); await settle();
      e = await sel();
      check(!e?.data.roofKind, `undone: surface "${e?.data.roofKind ?? ''}"`);
    }
  }
  e = await pick(...PLACED);
  if (check(e?.data?.category === 'house', `a click picks the placed house: ${e?.kind} ${e?.name}`)) {
    await roofTab();
    if (await choose('placed, Roof material')) {
      await shot('placed-thatch');
      const p = (await saved())?.placed?.find((x) => x.id === 'pb_thatchtest');
      check(p?.roofMat === 'thatch', `what Save would write: ${JSON.stringify(p)}`);
    }
  }
} finally { await browser.close(); }
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
