// A dumpster placed by hand and its switches (src/editor/panels/waste.tsx), checked by clicks on the real GPU against a dev
// server: the Place Asset tool puts a skip down, its Properties show Trash and pests, each switch clicked there reaches
// the record Save would write and the lists the game draws, undo takes it back, a copy keeps it. Nothing is saved.
//   node tools/editor/wastecheck.mjs [--base=http://127.0.0.1:5371/]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5371/';
const out = join(ROOT, 'docs/screens/looks/wasteswitch/editor');
await mkdir(out, { recursive: true });
const AT = [2868.8, -1356];
const browser = await launchGpuBrowser();
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('pageerror', (e) => { console.error('  page error:', e.message); fail++; });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.evaluate(([x, y]) => window.__accra.look(x, y - 9, 6, 0, -32), AT);
  await page.evaluate(() => window.__accra.idle(90000));
  const lists = () => page.evaluate(() => { const k = window.__accra.wasteBins.kept; return [15, 17, 19, 20].map((i) => k.count(i)); });
  const none = await lists();
  const until = async (want, what) => {
    const ok = await page.waitForFunction((w) => { const k = window.__accra.wasteBins.kept; return [15, 17, 19, 20].every((i, j) => k.count(i) === w[j]); }, want.map((n, i) => n + none[i]), { timeout: 15000, polling: 100 }).then(() => true, () => false);
    check(ok, `${what}: fill, flies, litter, roaches ${JSON.stringify(want)}${ok ? '' : ` (is ${JSON.stringify(await lists())}, before ${JSON.stringify(none)})`}`);
  };
  const [sx, sy] = await page.evaluate(async ([x, y]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y), -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, AT);
  const had = await page.evaluate(() => Object.keys(window.__accra.editor.store.getState().entities));
  await page.evaluate(() => { window.__accra.editor.tools.getState().set({ assetId: 'accra/waste/skip' }); window.__accra.editor.store.getState().setTool('place.asset'); });
  console.log('  click at', Math.round(sx), Math.round(sy), await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y), s = window.__accra.editor.store.getState(); return `${e?.tagName}#${e?.id}.${e?.className} tool ${s.activeTool} editing ${s.editing}`; }, [sx, sy]));
  await page.screenshot({ path: join(out, '0-before.jpg'), type: 'jpeg', quality: 85 });
  await page.mouse.click(sx, sy);
  const id = await page.waitForFunction((had) => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'asset' && !had.includes(e.id))?.id, had, { timeout: 15000 }).then((h) => h.jsonValue(), () => null);
  check(!!id, 'a click with the Place Asset tool put a dumpster down');
  if (!id) { await page.screenshot({ path: join(out, '0-failed.jpg'), type: 'jpeg', quality: 85 }); throw new Error('nothing placed'); }
  await until([1, 1, 1, 1], 'as placed');
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([id]); }, id);
  // (the pane; the node view shows the same section)
  const pane = page.getByRole('region', { name: 'Properties' });
  await pane.getByText('Trash around it', { exact: true }).waitFor({ timeout: 15000 });
  await page.screenshot({ path: join(out, '1-placed.jpg'), type: 'jpeg', quality: 90 });
  const rec = () => page.evaluate((id) => window.__accra.editor.host.worldEdits.data.assets?.find((a) => `asset:${a.id}` === id || a.id === id)?.waste ?? null, id);
  const flip = async (label) => { const t = pane.getByText(label, { exact: true }); await t.scrollIntoViewIfNeeded(); await t.click(); };
  const steps = [['Trash in it', [0, 1, 1, 1], { trash: false }], ['Trash around it', [0, 1, 0, 1], { trash: false, litter: false }],
    ['Flies', [0, 0, 0, 1], { trash: false, litter: false, flies: false }], ['Roaches', [0, 0, 0, 0], { trash: false, litter: false, flies: false, roaches: false }]];
  for (const [label, want, w] of steps) {
    await flip(label);
    await until(want, `"${label}" off`);
    const r = await rec();
    check(JSON.stringify(Object.entries(r ?? {}).sort()) === JSON.stringify(Object.entries(w).sort()), `  kept in world.json's record: ${JSON.stringify(r)}`);
  }
  await page.screenshot({ path: join(out, '2-all-off.jpg'), type: 'jpeg', quality: 90 });
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await until([0, 0, 0, 1], 'undo: the roaches back');
  await page.evaluate((id) => window.__accra.editor.store.getState().duplicateEntities([id]), id);
  await until([0, 0, 0, 2], 'a copy has the same switches');
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
  for (const l of ['Trash in it', 'Trash around it', 'Flies']) await flip(l);
  await until([1, 1, 1, 1], 'all on again');
  check((await rec()) === null, '  nothing kept for what is as it comes');
  // the side: the select under Trash around it
  const sel = pane.locator('select').filter({ has: page.locator('option[value="behind"]') });
  const z = () => page.evaluate(() => { const b = window.__accra.wasteBins, k = b.kept, n = k.count(19); return [...new Float32Array(b.mem.buffer, k.mats_ptr(19), n * 16)].filter((_, i) => i % 16 === 10).map((v) => +v.toFixed(3)); });
  const was = await z();
  if (await sel.count()) await sel.first().selectOption('behind'); else console.log('  (no native select: set by its record)');
  const turned = await page.waitForFunction((w) => { const b = window.__accra.wasteBins, k = b.kept, n = k.count(19); const now = [...new Float32Array(b.mem.buffer, k.mats_ptr(19), n * 16)].filter((_, i) => i % 16 === 10); return now.some((v, i) => Math.abs(v + w[i]) < 0.01 && Math.abs(v) > 0.01); }, was, { timeout: 15000, polling: 100 }).then(() => true, () => false);
  check(turned && (await rec())?.behind === true, `"Behind" turns the litter round: ${JSON.stringify(was)} -> ${JSON.stringify(await z())}, record ${JSON.stringify(await rec())}`);
  await page.screenshot({ path: join(out, '3-behind.jpg'), type: 'jpeg', quality: 90 });
  // opened again from what Save would write
  const snap = await page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data.assets?.filter((a) => a.asset === 'accra/waste/skip').map((a) => a.waste)));
  console.log('  what Save would write:', snap);
} finally { await browser.close(); }
console.log(fail ? `${fail} FAILED` : 'all ok');
process.exit(fail ? 1 : 0);
