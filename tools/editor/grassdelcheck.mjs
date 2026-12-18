// Grass areas: delete and edit, then Save (stubbed: nothing written), checked on a dev server.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5173/';
const out = '/private/tmp/claude-501/s/534135067256/scratchpad/shots';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [];
const posted = [];
const cleared = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.text().includes('grass')) errors.push(m.type() + ' ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // Save goes nowhere: the body kept here
  await page.route('**/__world', async (r) => { if (r.request().method() === 'POST') { posted.push(r.request().postData()); return r.fulfill({ status: 200, body: 'ok' }); } return r.continue(); });
  if (args.undo) await page.route('**/__grass', (r) => { cleared.push(r.request().postData()); return r.fulfill({ status: 200, body: 'grassclear {"cells":0}' }); });
  await page.route('**/__city', async (r) => { if (r.request().method() === 'POST') return r.fulfill({ status: 200, body: 'ok' }); return r.continue(); });
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  const shot = async (name) => { await page.waitForTimeout(800); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); console.log('  shot', name); };
  const look = async (x, y, up, hd, pitch) => { await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x, y, up, hd, pitch]); await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(2500); };

  // an unedited pipeline patch near the saved one at (1052, -3936)
  const info = await page.evaluate(async () => {
    const gp = await import('/src/editor/grassPatches.ts');
    const ix = await gp.patchesLoaded();
    const host = window.__accra.editor.host;
    const d = host.frame.detail;
    const saved = new Set((host.worldEdits.data.grassPatches ?? []).map((p) => p.id));
    // look for a mid-size patch near (1400, -3600)
    let best = -1, bd = 1e9;
    for (let k = 0; k < ix.n; k++) {
      if (ix.kind[k] !== 1 || ix.area[k] < 300 || ix.area[k] > 2000) continue;
      if (saved.has(`grass:${ix.tag}-${k}`)) continue;
      const i = (ix.box[k * 4] + ix.box[k * 4 + 2]) / 2, j = (ix.box[k * 4 + 1] + ix.box[k * 4 + 3]) / 2;
      const x = ix.x0 + (i + 0.5) * ix.cell, y = ix.y1 - (j + 0.5) * ix.cell;
      const dd = Math.hypot(x - 1400, y + 3600);
      if (dd < bd) { bd = dd; best = k; }
    }
    const runs = gp.patchRuns(ix, best), ring = gp.patchRing(runs, ix.x0, ix.y1, ix.cell);
    const cx = ring.reduce((a, p) => a + p[0], 0) / ring.length, cy = ring.reduce((a, p) => a + p[1], 0) / ring.length;
    // a cell of it
    const r0 = runs[0], cell = [ix.x0 + (runs[1] + 0.5) * ix.cell, ix.y1 - (r0 + 0.5) * ix.cell];
    return { k: best, tag: ix.tag, area: ix.area[best], cx, cy, cell, n: ix.n, detail: d };
  });
  console.log('patch', info);
  const id = `grass:${info.tag}-${info.k}`;
  await look(info.cx, info.cy - 60, 50, 0, -40);
  await shot('a-before');
  const state = () => page.evaluate(async ([id, x, y]) => {
    const h = window.__accra.editor.host, s = window.__accra.editor.store.getState();
    const e = s.entities[id];
    const gp = await h.groundPaint();
    const { patchesLoaded, patchAt } = await import('/src/editor/grassPatches.ts');
    const ix = await patchesLoaded(), d = h.frame.detail;
    return { row: !!e, edited: e?.data.edited, base: h.groundClassAt(x, y) & 15, shown: gp ? gp.at(x, y)[0] & 15 : null, worldPatches: (h.worldEdits.data.grassPatches ?? []).length,
      index: ix ? `${ix.tag}: patch ${patchAt(ix, Math.floor((x - d[0]) / 10), Math.floor((d[3] - y) / 10))}` : null, status: s.status };
  }, [id, info.cell[0], info.cell[1]]);
  // pick it as a click does
  await page.evaluate(async ([id, k]) => {
    const { moduleFor } = await import('/src/editor/accra.ts');
    moduleFor('grass').materialise({ entityId: id, kind: 'grass', subject: { grass: id, k }, specificity: 0, distance: 0 });
    window.__accra.editor.store.getState().select([id]);
  }, [id, info.k]);
  console.log('picked', await state());
  if (args.mode === 'edit') {
    // a change in its pane, as the pane makes it (fullness to 0: no grass in it)
    await page.evaluate((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.updateEntity(id, { data: { ...e.data, fullness: 0, edited: true } }); }, id);
    await page.waitForTimeout(2500);
    console.log('edited', await state());
    await shot('b-edited');
  } else {
    // delete as the Delete key does
    await page.keyboard.press('Delete');
    await page.waitForTimeout(1500);
    console.log('deleted', await state());
    await shot('b-deleted');
    if (args.undo) {
      await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+KeyZ`);
      await page.waitForTimeout(2500);
      console.log('undone', await state());
      await shot('b2-undone');
    }
  }
  await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
  // (the clear on the dev server: a few seconds)
  const settled = () => page.waitForFunction(() => /grass data/i.test(window.__accra.editor.store.getState().status), null, { timeout: 120000, polling: 500 }).catch(() => {});
  await settled();
  if (args.aftersave) {
    // the delete undone after the Save that cleared it, and saved again: the grass back, in the data too
    console.log('saved once', await state());
    await page.evaluate(() => window.__accra.editor.store.getState().setStatus(''));
    await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+KeyZ`);
    await page.waitForTimeout(2500);
    console.log('undone after save', await state());
    await shot('c1-undone');
    await page.evaluate(async () => { const { saveAll } = await import('/src/editor/actions.ts'); await saveAll(); });
    await settled();
  }
  const w = JSON.parse(posted.at(-1));
  console.log('saved patches', (w.grassPatches ?? []).map((p) => p.id + (p.hidden ? ' hidden' : '')));
  await page.waitForTimeout(3000);
  console.log('after save', await state());
  await shot('c-saved');
  if (args.reload) {
    // the page again, on what Save wrote
    const body = posted.at(-1);
    await page.route('**/edits/world.json*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body }));
    await page.reload();
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 240000, polling: 250 });
    await page.evaluate(() => window.__accra.idle(90000));
    await look(info.cx, info.cy - 60, 50, 0, -40);
    await page.waitForTimeout(4000);
    console.log('reloaded', await state());
    // a click there: nothing to pick (or a row of its own again?)
    const hitId = await page.evaluate(async ([x, y]) => {
      const host = window.__accra.editor.host;
      const { patchesLoaded, patchAt } = await import('/src/editor/grassPatches.ts');
      const ix = await patchesLoaded(), d = host.frame.detail;
      return ix ? patchAt(ix, Math.floor((x - d[0]) / 10), Math.floor((d[3] - y) / 10)) : 'no index';
    }, info.cell);
    console.log('patch under the cell after reload', hitId);
    await shot('d-reloaded');
  }
} finally {
  if (args.undo) console.log('clears asked', cleared.length);
  console.log('errors', errors.slice(0, 20));
  await browser.close();
}
