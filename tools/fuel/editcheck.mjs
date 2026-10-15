// Scripted check of editing a fuel station in the editor (src/editor/modules/fuel.tsx), on the real GPU, against a dev
// server: Fly-to finds it (one entry a station, in its own group) and selects it; a click on its canopy picks the
// station, a click on its totem the totem; neither shows in Layers; moving the station and the totem writes their
// edit (world edits `fuel`) and the chunks are made again with them; undo takes the edits back. Nothing is saved to
// public/edits/world.json. Screenshots into docs/screens/<out>/ (kept out of git).
//   node tools/fuel/editcheck.mjs [--base=http://localhost:5191/] [--sid=n3974508562] [--out=fuel-check/edit]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const sid = args.sid ?? 'n3974508562';
const out = join(ROOT, 'docs/screens', args.out ?? 'fuel-check/edit');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
const fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });
  const row = await page.evaluate(async (id) => (await import('/src/fuel/stations.gen.ts')).STATIONS.find((s) => s.id === id), sid);
  console.log('station', row.id, row.n, row.b, row.x, row.y);
  // a view of it from the road side, 30 m up
  const tx = row.t ? row.t[0] : row.x + 20, ty = row.t ? row.t[1] : row.y;
  const vx = tx - row.x, vy = ty - row.y, vl = Math.hypot(vx, vy) || 1;
  const cx = row.x + (vx / vl) * 45, cy = row.y + (vy / vl) * 45, head = (Math.atan2(row.x - cx, row.y - cy) * 180) / Math.PI;
  await page.evaluate(([x, y, h]) => window.__accra.look(x, y, 26, h, -24), [cx, cy, head]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(800);
  await page.evaluate(() => window.__accra.idle(30000));
  const shot = async (name) => { await page.waitForTimeout(600); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const store = () => page.evaluate(() => window.__accra.editor.store.getState().selectedIds);
  await shot('1-editor');

  // Fly-to: the station by its name (or its brand and locality), in the Fuel station group
  await page.keyboard.press('Slash');
  await page.keyboard.type('goil filling', { delay: 30 });
  await page.waitForTimeout(900);
  const list = await page.evaluate(() => [...document.querySelectorAll('.search-list li')].slice(0, 8).map((li) => li.textContent));
  console.log('  search:', list);
  check(list.some((t) => /Fuel station/.test(t)), 'Fly-to lists fuel stations in their own group');
  const k = await page.evaluate(() => [...document.querySelectorAll('.search-list li')].findIndex((li) => /Fuel station/.test(li.textContent)));
  await page.locator('.search-list li').nth(Math.max(0, k)).dispatchEvent('pointerdown');
  await page.waitForTimeout(2500);
  const picked = await store();
  console.log('  selected after Fly-to:', picked);
  check(picked.length === 1 && /^fuel:/.test(picked[0]), 'choosing it in Fly-to selects a station');
  await page.evaluate(([x, y, h]) => window.__accra.look(x, y, 26, h, -24), [cx, cy, head]);
  await page.evaluate(() => window.__accra.idle(30000));
  await page.evaluate(() => window.__accra.editor.store.getState().select([]));

  // a click on the canopy, where it shows
  const screenOf = (x, y, up) => page.evaluate(([x, y, up]) => {
    const h = window.__accra.editor.host, c = document.getElementById('c').getBoundingClientRect();
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y) + up, -y).project(h.camera);
    return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height, on: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 };
  }, [x, y, up]);
  const at = await screenOf(row.x, row.y, row.H + 0.4);
  console.log('  canopy on screen at', at);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(500);
  const sel = await store();
  console.log('  selected:', sel);
  check(sel[0] === `fuel:${sid}`, 'a click on the canopy picks the station');
  await shot('2-station-picked');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.hier-row')].map((r) => r.textContent).filter((t) => /fuel|Totem|sign/i.test(t)));
  check(rows.length === 0, `no fuel rows in Layers (${rows.length})`);
  const props = await page.evaluate(() => document.querySelector('.inspector, .props, [class*="inspector"]')?.textContent?.slice(0, 300) ?? '');
  console.log('  properties:', props.replace(/\s+/g, ' ').slice(0, 200));

  // move it 12 m along its length (as the gizmo would: one history step, the entity's new place)
  const tris0 = await page.evaluate(() => window.__accra.stats().layers.buildings.tris);
  await page.evaluate((id) => {
    const s = window.__accra.editor.store.getState(), e = s.entities[`fuel:${id}`];
    s.pushHistory('Move station');
    s.updateEntity(e.id, { position: [e.position[0] + 12, e.position[1], e.position[2]] });
  }, sid);
  await page.waitForTimeout(400);
  const ed1 = await page.evaluate((id) => window.__accra.editor.host.worldEdits.data.fuel?.[id], sid);
  console.log('  edit after the move:', JSON.stringify(ed1));
  check(ed1 && Math.abs(ed1.x - (row.x + 12)) < 0.2 && ed1.t && Math.abs(ed1.t[0] - (row.t[0] + 12)) < 0.2, 'the move writes the station and its totem 12 m east');
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__accra.idle(30000));
  await shot('3-station-moved');

  // the totem clicked and moved on its own
  const t1 = ed1?.t ?? row.t;
  if (t1) {
    const atT = await screenOf(t1[0], t1[1], 4.5);
    await page.mouse.click(atT.x, atT.y);
    await page.waitForTimeout(500);
    const selT = await store();
    console.log('  selected:', selT);
    check(selT[0] === `fuel:${sid}:totem`, 'a click on the totem picks the totem');
    await page.evaluate((id) => {
      const s = window.__accra.editor.store.getState(), e = s.entities[`fuel:${id}:totem`];
      s.pushHistory('Move totem');
      s.updateEntity(e.id, { position: [e.position[0], e.position[1], e.position[2] + 6] });
    }, sid);
    await page.waitForTimeout(400);
    const ed2 = await page.evaluate((id) => window.__accra.editor.host.worldEdits.data.fuel?.[id], sid);
    console.log('  edit after the totem move:', JSON.stringify(ed2));
    check(ed2 && Math.abs(ed2.x - ed1.x) < 0.05 && ed2.t && Math.hypot(ed2.t[0] - t1[0], ed2.t[1] - t1[1]) > 3, 'the totem moves alone');
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__accra.idle(30000));
    await shot('4-totem-moved');
  }
  const tris1 = await page.evaluate(() => window.__accra.stats().layers.buildings.tris);
  console.log('  buildings layer tris before / after:', tris0, tris1);

  // undo both: no edit left
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); });
  await page.waitForTimeout(600);
  const ed3 = await page.evaluate((id) => window.__accra.editor.host.worldEdits.data.fuel?.[id], sid);
  check(!ed3, `undo takes the edits back (${JSON.stringify(ed3)})`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__accra.idle(30000));
  await shot('5-undone');
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
