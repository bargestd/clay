// The Road Sign tool (src/editor/modules/signs.tsx), checked by clicks on the real GPU against a dev server: a click
// on the kerb of the road nearest a point puts one up facing the traffic on that side; its Properties; made a direction board with two
// rows there, which reach world.json and the sign; deleted, and undone. Screenshots of the editor and the street.
// Nothing is saved.
//   node tools/signs/editcheck.mjs [--base=http://127.0.0.1:5193/] [--out=signs-edit]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'signs-edit');
await mkdir(out, { recursive: true });
const AT = [4216, -5480];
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
  // the kerb of the road nearest AT, on AT's side, and the way the traffic on that side comes from
  const road = await page.evaluate(async ([x, y]) => {
    const { roadIndex } = await import('/src/editor/roadEdit.ts'), { pointAt, sAt } = await import('/src/editor/roadIndex.ts');
    await roadIndex.load();
    const n = roadIndex.nearest(x, y, 40), w = n.w, s = sAt(w, n.t), [px, py] = pointAt(w, s);
    const [ax, ay] = pointAt(w, Math.max(0, s - 1)), [bx, by] = pointAt(w, Math.min(w.length, s + 1));
    const l = Math.hypot(bx - ax, by - ay) || 1, tx = (bx - ax) / l, ty = (by - ay) / l, left = tx * (y - py) - ty * (x - px) > 0, nx = left ? -ty : ty, ny = left ? tx : -tx;
    const f = left && !w.oneway ? 1 : -1;
    return { name: w.name, width: w.width, oneway: w.oneway, x: px + nx * (w.width / 2 + 1.2), y: py + ny * (w.width / 2 + 1.2), nx, ny, hd: ((Math.atan2(tx * f, ty * f) * 180) / Math.PI + 360) % 360 };
  }, AT);
  console.log('  road:', JSON.stringify(road));
  const KERB = [road.x, road.y];
  await page.evaluate(([x, y]) => window.__accra.look(x, y - 25, 18, 0, -35), KERB);
  await page.evaluate(() => window.__accra.idle(90000));
  const [sx, sy] = await page.evaluate(async ([x, y]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y), -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, KERB);
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.sign'));
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(1500);
  const ent = await page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).find((e) => e.kind === 'sign' && e.id !== 'g:signs'));
  check(!!ent, 'a click with the Road Sign tool put one up');
  const rec0 = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.signs?.[0]);
  console.log('  as placed:', JSON.stringify(rec0));
  check(rec0 && Math.abs((((rec0.hd - road.hd) % 360) + 540) % 360 - 180) < 12, `it faces the traffic on its side (${rec0?.hd} against ${road.hd.toFixed(1)})`);
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([id]); }, ent.id);
  await page.waitForTimeout(800);
  check(/road sign/i.test(await page.evaluate(() => document.body.innerText)), 'Properties shows it');
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('t');
    s.updateEntity(id, { data: { ...e.data, kind: 'board', rows: [{ arrow: 'left', words: 'Osu / Labone' }, { arrow: 'up', words: 'Accra / Ridge' }, { arrow: 'right', words: '' }] } }); }, ent.id);
  await page.waitForTimeout(1200);
  const rec = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.signs?.[0]);
  console.log('  world.json signs:', JSON.stringify(rec));
  check(rec?.kind === 'board' && rec?.rows?.[0]?.words === 'Osu / Labone', 'made a board: it reached world.json');
  await page.screenshot({ path: join(out, '1-selected.jpg'), type: 'jpeg', quality: 85 });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  // a driver coming at it: 30 m off the way it faces, in the lane beside it
  const h = (rec.hd * Math.PI) / 180, lane = 1.2 + 1.8;
  await page.evaluate(([x, y, hd]) => window.__accra.look(x, y, 1.5, hd, 2), [rec.x + Math.sin(h) * 30 - road.nx * lane, rec.y + Math.cos(h) * 30 - road.ny * lane, (rec.hd + 180) % 360]);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, '2-street.jpg'), type: 'jpeg', quality: 88 });
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  await page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), ent.id);
  await page.waitForTimeout(800);
  check(!(await page.evaluate(() => window.__accra.editor.host.worldEdits.data.signs?.length)), 'deleted: gone from world.json');
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await page.waitForTimeout(800);
  check((await page.evaluate(() => window.__accra.editor.host.worldEdits.data.signs?.length)) === 1, 'undone: back');
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors', fail ? `, ${fail} FAILED` : ', all passed');
