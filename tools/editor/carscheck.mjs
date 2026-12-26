// The Assets panel's Cars section (src/editor/ui/CarsLibrary.tsx, src/editor/carLibrary.ts), checked on the real GPU
// against a dev server, on Black Star Square: the section opened (cars.json read then, not before), its cards; View on
// a car (placed where the view looks, the camera flown to it), its Properties' Car section and its level switched; Levels
// on another (three side by side); a card's drop into the view; what one car adds to the frame's draws and triangles at
// each level. Screenshots into docs/screens/<out>/ (git-ignored); nothing is saved.
//   node tools/editor/carscheck.mjs [--base=http://127.0.0.1:5186/] [--out=looks/assets-cars] [--q=high] [--car=lp-toyota-gt86] [--car2=lp-bmw-m3-e46] [--broken=toyota-corolla-2020]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const out = join(ROOT, 'docs/screens', args.out ?? 'looks/assets-cars');
const CAR = args.car ?? 'lp-toyota-gt86';
const CAR2 = args.car2 ?? 'lp-bmw-m3-e46';
const BROKEN = args.broken ?? 'toyota-corolla-2020';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  const carsAsked = [];
  page.on('request', (r) => { if (r.url().includes('/cars/')) carsAsked.push(r.url().replace(/^.*\/cars\//, 'cars/')); });
  await page.goto(`${base}?q=${args.q ?? 'high'}#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.waitForTimeout(1500);
  const shot = async (name, clip) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 86, ...(clip ? { clip } : {}) }); console.log('shot', name); };
  const stats = () => page.evaluate(() => { const s = window.__accra.stats(); return { calls: s.calls, tris: s.tris }; });
  const settle = async (n) => {
    await page.waitForFunction((k) => { const g = window.__accra.editor.host.scene.getObjectByName('placed_assets'); return !!g && g.children.length >= k; }, n, { timeout: 90000, polling: 300 });
    await page.waitForFunction(() => !window.__accra.editor.host.cam.flying, null, { timeout: 20000, polling: 200 });
    await page.evaluate(() => window.__accra.idle(30000));
    await page.waitForTimeout(800);
  };

  // the Assets panel (the Place Asset tool shows it), the Cars section shut: nothing of the cars read
  await page.evaluate(async () => (await import('/src/editor/frame/commands.ts')).run('assets'));
  await page.waitForTimeout(1200);
  const before = carsAsked.length;
  const title = page.locator('.section-title', { hasText: /^\W*Cars$/ });
  await title.first().scrollIntoViewIfNeeded();
  console.log('shut: cars files asked', before);
  await title.first().click();
  await page.waitForSelector('.car-card', { timeout: 20000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.car-thumb img')].slice(0, 4).every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 20000 });
  const cards = await page.evaluate(() => ({
    groups: [...document.querySelectorAll('.car-role')].map((h) => h.textContent),
    cards: [...document.querySelectorAll('.car-card')].map((c) => [c.querySelector('.car-title')?.textContent, c.querySelector('.car-lic')?.textContent, c.querySelector('.car-credit a, .car-by')?.textContent ?? '', c.querySelector('.car-src')?.getAttribute('href') ?? '']),
  }));
  console.log('opened: asked', JSON.stringify(carsAsked.slice(before, before + 3)), `(${carsAsked.length - before} files)`);
  console.log('groups', JSON.stringify(cards.groups));
  for (const c of cards.cards) console.log('  ', JSON.stringify(c));
  const dock = await page.evaluate(() => { const el = document.querySelector('.car-card')?.closest('.dock-group-body') ?? document.querySelector('.car-card')?.closest('.panel-body'); const r = el?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; });
  await page.locator('.car-role').first().scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('.car-role')?.scrollIntoView({ block: 'start' }));
  await shot('1-editor');
  if (dock) await shot('1-panel', dock);
  await page.evaluate(() => document.querySelector('.car-group:last-of-type')?.scrollIntoView({ block: 'end' }));
  if (dock) await shot('1-panel-end', dock);

  // View on one car: where the view looks, the camera flown to it
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
  await page.waitForTimeout(300);
  const s0 = await stats();
  // (its card's View button, clicked)
  // (the Assets window steps aside once a car is set down: opened again for the next card)
  const again = async () => { await page.evaluate(async () => (await import('/src/editor/frame/commands.ts')).run('assets')); await page.waitForTimeout(900); if (!(await page.locator('.car-card').count())) await page.locator('.section-title', { hasText: /^\W*Cars$/ }).first().click(); await page.waitForSelector('.car-card'); };
  const cardOf = async (id) => page.locator('.car-card').filter({ has: page.locator(`img[src$="/${id}.jpg"]`) }).first();
  await (await cardOf(CAR)).getByRole('button', { name: 'View' }).click();
  await settle(1);
  const placed = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]], c = window.__accra.editor.host.camera.position; return e && { name: e.name, asset: e.data.assetId, fit: e.data.fit, pos: e.position.map((v) => +v.toFixed(2)), cam: [c.x, c.y, c.z].map((v) => +v.toFixed(1)) }; });
  console.log('view: placed', JSON.stringify(placed));
  const sizes = await page.evaluate(async () => { const d = await window.__accra.editor.host.placedAssets(); return Object.fromEntries([...d.made.entries()].map(([id, t]) => [id, { box: [t.box.max.x - t.box.min.x, t.box.max.y - t.box.min.y, t.box.max.z - t.box.min.z].map((v) => +v.toFixed(2)), fit: t.fit, parts: t.parts.length }])); });
  console.log('view: models made', JSON.stringify(sizes));
  await shot('2-view');
  // its Properties (the dock shows the selection's pane once the tool is Select)
  const props = await page.evaluate(() => [...document.querySelectorAll('.section-title')].map((t) => t.textContent).filter(Boolean));
  console.log('props sections', JSON.stringify(props));
  await page.evaluate(() => { const t = [...document.querySelectorAll('.section-title')].find((x) => /Car$/.test(x.textContent ?? '')); t?.scrollIntoView({ block: 'start' }); });
  const pane = await page.evaluate(() => { const t = [...document.querySelectorAll('.section-title')].find((x) => /Car$/.test(x.textContent ?? '')); const el = t?.closest('.dock-group-body'); const r = el?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null; });
  if (pane) await shot('3-properties', pane);

  // what one car adds, at each level (the camera where View put it)
  const per = [];
  for (const lv of [0, 1, 2]) {
    await page.evaluate(async (lv) => {
      const m = await import('/src/editor/carLibrary.ts'), s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]];
      m.setCarLevel(e, lv);
    }, lv);
    await page.waitForFunction((lv) => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return String(e?.data.assetId).endsWith(lv ? `/lod${lv}` : '') ; }, lv);
    await page.waitForTimeout(400);
    await settle(1);
    await page.waitForTimeout(1500);
    const on = await stats();
    await page.evaluate(async () => { (await window.__accra.editor.host.placedAssets()).group.visible = false; });
    await page.waitForTimeout(600);
    const off = await stats();
    await page.evaluate(async () => { (await window.__accra.editor.host.placedAssets()).group.visible = true; });
    per.push({ level: lv, draws: on.calls - off.calls, tris: on.tris - off.tris });
    if (lv) await shot(`4-lod${lv}`);
  }
  console.log('per level (the frame with the car less without):', JSON.stringify(per), '| before any car', JSON.stringify(s0));
  const name = await page.evaluate(() => { const s = window.__accra.editor.store.getState(); return s.entities[s.selectedIds[0]]?.name; });
  console.log('name after the level switches', name);

  // Levels on another car: three side by side
  await again();
  await (await cardOf(CAR2)).getByRole('button', { name: 'Levels' }).click();
  await settle(4);
  await page.waitForTimeout(1500);
  const grp = await page.evaluate(() => { const s = window.__accra.editor.store.getState(), g = s.entities[s.selectedIds[0]]; return { name: g?.name, kids: Object.values(s.entities).filter((e) => e.parentId === g?.id).map((e) => [e.name, e.data.assetId]) }; });
  console.log('levels:', JSON.stringify(grp));
  await shot('5-levels');

  // a card dropped into the view (Clay's App calls placeAsset with the drag's text)
  await again();
  const vr = await page.evaluate(() => { const r = document.querySelector('.viewport-host').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  // (with the mouse, a step at a time: the window steps aside once the card is on its way)
  const card = await cardOf('lp-mini-jcw');
  await card.scrollIntoViewIfNeeded();
  const cb = await card.locator('.car-title').boundingBox(), vb = await page.locator('.viewport-host').boundingBox();
  await page.mouse.move(cb.x + 20, cb.y + 8); await page.mouse.down();
  await page.mouse.move(cb.x + 40, cb.y + 20, { steps: 4 }); await page.waitForTimeout(200);
  await page.mouse.move(vb.x + vr.w * 0.3, vb.y + vr.h * 0.7, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(800);
  const dropped = await page.evaluate(() => {
    const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]];
    return e && { name: e.name, asset: e.data.assetId, fit: e.data.fit, pos: e.position.map((v) => +v.toFixed(1)) };
  });
  console.log('drop:', JSON.stringify(dropped));
  const saved = await page.evaluate(() => { for (const m of []) void m; const d = window.__accra.editor.host.worldEdits.data; return (d.assets ?? []).filter((a) => a.asset.startsWith('car/')).map((a) => ({ asset: a.asset, name: a.name, fit: a.fit })); });
  console.log('the world edits would keep:', JSON.stringify(saved));
  const made = await page.evaluate(async () => { const d = await window.__accra.editor.host.placedAssets(); return [...d.made.entries()].map(([id, t]) => `${id} ${[t.box.max.x - t.box.min.x, t.box.max.y - t.box.min.y, t.box.max.z - t.box.min.z].map((v) => v.toFixed(2)).join(' x ')} m, ${t.parts.length} parts`); });
  console.log('models made (length x height x width):\n  ' + made.join('\n  '));
  // a model that does not load: the status bar says so
  await page.evaluate((id) => import('/src/editor/carLibrary.ts').then((m) => m.placeCar(id, 0, [0, 0, 0])), BROKEN);
  await page.waitForTimeout(6000);
  console.log('broken:', await page.evaluate(() => window.__accra.editor.store.getState().status));
  // the undo takes them back
  await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.undo(); s.undo(); s.undo(); });
  console.log('cars files asked in all', carsAsked.length, JSON.stringify([...new Set(carsAsked)].filter((u) => u.endsWith('.glb'))));
} finally {
  await browser.close();
  console.log(errors.length ? `${errors.length} errors` : 'no errors');
}
