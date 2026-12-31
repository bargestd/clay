// Lamps on a model in the model editor, close up, in the studio and in the game at night (dev server :5411, nothing is written): each kind given is put
// where the view is clicked.
//   node tools/lights/lampmodel.mjs <outdir> --id=<model> [--where=window|world] [--kinds=a,b] [--px='x,y;x,y'] [--zoom=6] [--q=high]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const [out, ...rest] = process.argv.slice(2), a = Object.fromEntries(rest.map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const where = a.where ?? 'window', kinds = (a.kinds ?? 'warm_bulb').split(','), px = (a.px ?? '760,520').split(';').map((s) => s.split(',').map(Number));
mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 }), errs = [], wait = (ms) => p.waitForTimeout(ms), t0 = Date.now();
p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|WebSocket/.test(m.text())) errs.push(m.text().slice(0, 700)); });
p.on('pageerror', (e) => errs.push(String(e.stack ?? e).slice(0, 700)));
await p.routeWebSocket(/.*/, () => {});
await p.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
try {
  await p.goto(`http://localhost:5411/index.html?q=${a.q ?? 'high'}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await p.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 250 });
  await p.evaluate(async ([id, at]) => {
    const host = __accra.editor.host, c = host.worldEdits.data.assets.find((x) => (x.model ?? x.asset) === id && !x.hidden), { LANDMARKS } = await import('/src/hero/landmarks.gen.ts'), l = LANDMARKS.find((x) => x.id === id);
    const [x, y] = l ? l.anchor : c ? [c.x, c.y] : [4797, 2040];
    if (Number.isFinite(x)) __accra.look(x, y - 12, 4, 0, -10);
    __accra.setNight(true); await __accra.idle(30000); await __accra.editor.setOpen(true);
    if (c) __accra.editor.useEditor?.getState().select([`asset:${c.id}`]);
  }, [a.id]);
  await wait(800);
  await p.evaluate(async ([id, w, glb, shelf]) => {
    if (!id.includes('/')) { __modelEditor.openModel(id, w); return; }
    const c = __accra.editor.host.worldEdits.data.assets.find((x) => (x.model ?? x.asset) === id && !x.hidden);
    // (--glb=<url> --shelf=<category>: a file as a library model of that shelf, brought to the shelf's size)
    if (glb) (await import('/src/editor/vendor/sculptor/modules/assets/assetRegistry.ts')).assetStore.add({ id, name: id, category: shelf, icon: '', kind: 'gltf', tags: [], url: glb });
    (await import('/src/editor/model/assetModel.ts')).openAssetModel(id, w, c?.id);
  }, [a.id, where, a.glb ?? '', a.shelf ?? 'Buildings']);
  await p.waitForFunction((w) => { const s = __modelEditor.useModel.getState(); return (s.doc && s.open.where === w) || /could not/.test(s.loading ?? ''); }, where, { timeout: 40000 });
  await wait(2000);
  if (!(await p.getByRole('button', { name: 'Place it on the model' }).isVisible())) await p.locator('[title="Lights"], [aria-label="Lights"]').last().click({ timeout: 4000 });
  await wait(300);
  for (const [i, k] of kinds.entries()) {
    const label = await p.evaluate((k) => __accra.lights.kinds().find((x) => x.kind === k).label, k), [x, y] = px[i % px.length];
    const n = await p.evaluate(() => __modelEditor.useModel.getState().doc.meta?.lights?.length ?? 0);
    // (Clay's select: its button, then the row)
    const sel = p.locator('select').filter({ has: p.locator(`option[value="${k}"]`) }).first();
    if (await sel.count()) await sel.selectOption(k); else { await p.locator('.li-list ~ *, .pn-row, label').filter({ hasText: /^Add/ }).first().click(); await p.getByRole('option', { name: label, exact: true }).first().click({ timeout: 3000 }); }
    await p.getByRole('button', { name: 'Place it on the model' }).click({ timeout: 4000 });
    await p.mouse.move(x, y); await p.mouse.click(x, y); await wait(450);
    const l = await p.evaluate(() => __modelEditor.useModel.getState().doc.meta?.lights ?? []);
    console.log(k, l.length > n ? JSON.stringify([l.at(-1).at_m, l.at(-1).mount, l.at(-1).mount_m, l.at(-1).bearing_deg, l.at(-1).down_deg]) : 'NOT PLACED');
  }
  if (where === 'world') await p.evaluate(() => __accra.setNight(true));
  await wait(900);
  await p.screenshot({ path: `${out}/${where}.jpg`, type: 'jpeg', quality: 90 });
  if (a.look) { await p.evaluate((v) => __accra.look(...v), a.look.split(',').map(Number)); await wait(1200); }
  // nearer, about the first click
  await p.mouse.move(...px[0]);
  for (let i = 0; i < +(a.zoom ?? 6); i++) { await p.mouse.wheel(0, -240); await wait(60); }
  await wait(900);
  await p.screenshot({ path: `${out}/${where}-near.jpg`, type: 'jpeg', quality: 90 });
  console.log(JSON.stringify(await p.evaluate(() => { const h = __accra.editor.host; return { hour: h.hour(), kept: h.localLights.kept, lamps: h.localLights.lamps?.drawn, time: h.localLights.hour }; })), ((Date.now() - t0) / 1000).toFixed(0), 's');
} catch (e) { console.log('FAILED', e.message.slice(0, 600)); await p.screenshot({ path: `${out}/${where}-failed.jpg`, type: 'jpeg' }); }
console.log(errs.length ? [...new Set(errs)].slice(0, 5).join('\n---\n') : 'no errors');
await b.close();
