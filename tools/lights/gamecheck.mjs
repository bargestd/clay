// The placed lights in the game and its editor, on the real GPU, against a dev server: an agent's calls, the rows, the badges and handles with the
// mouse, a copy against its model, a road's working share, undo, Save (caught, nothing is written) and the same lights after a reload from
// what was saved. Pictures into the folder given.
//   node tools/lights/gamecheck.mjs <outdir> [--base=http://localhost:5411] [--q=high] [--at=x,y,agl,heading,pitch]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';

const [out, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));
const q = opt.q ?? 'high', base = opt.base ?? 'http://localhost:5411', at = (opt.at ?? '4797,2040,2,10,-3').split(',').map(Number);
mkdirSync(out, { recursive: true });
let fail = 0, saved = null;
const check = (ok, what, got) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || got === undefined ? '' : ` ${JSON.stringify(got).slice(0, 600)}`}`); if (!ok) fail++; };
const t0 = Date.now(), browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => {
    const m = r.request().method(), u = r.request().url();
    if (saved && /edits\/world\.json/.test(u)) return r.fulfill({ contentType: 'application/json', body: saved });
    if (m === 'GET' || m === 'HEAD') return r.continue();
    if (/__world/.test(u)) { saved = r.request().postData(); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    return r.abort();
  });
  page.on('pageerror', (e) => { console.error('  page error:', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' ')); fail++; });
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource|WebSocket/.test(m.text())) { console.error('  console error:', m.text().slice(0, 700)); fail++; } });
  const open = async () => {
    await page.goto(`${base}/index.html?q=${q}&night=1&qset=sounds:0,engineVoices:0,sfxVoices:0`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 120000, polling: 250 });
    await page.evaluate((v) => { __accra.look(...v); __accra.setNight(true); return __accra.idle(60000); }, at);
  };
  const shot = (n) => page.screenshot({ path: join(out, `${q}-${n}.jpg`), type: 'jpeg', quality: 90 }), wait = (ms) => page.waitForTimeout(ms);
  await open();
  console.log(`  open ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await shot('0-before');
  // ---- an agent
  const a = await page.evaluate((v) => {
    __accra.setNight(true); const L = __accra.lights, g = (x, y) => __accra.groundAt(x, y), o = {}, x = v[0], y = v[1] + 9;
    o.kinds = L.kinds().length;
    o.placed = L.place([{ id: 'c-bulb', kind: 'warm_bulb', at_m: [x - 3, y, g(x - 3, y) + 2.2] }, { id: 'c-tube', kind: 'porch_tube', at_m: [x + 1, y, g(x + 1, y) + 2.4], shadow: false },
      { id: 'c-flood', kind: Object.keys(L.kinds().reduce((a, k) => ({ ...a, [k.kind]: 1 }), {})).find((k) => /flood/.test(k)), at_m: [x + 6, y, g(x + 6, y) + 4], bearing_deg: 300, down_deg: 40 }]);
    o.lux = L.measure({ at_m: [x - 3, y, g(x - 3, y)] });
    o.bad = L.place([{ kind: 'nope', at_m: [0, 0, 0] }]);
    return o;
  }, at);
  check(a.placed.ok && a.placed.ids.length === 3, 'an agent places three', a.placed);
  check(!a.bad.ok && a.bad.refused.length === 1, 'an unknown kind is refused', a.bad);
  await wait(1200);
  await page.evaluate(() => __accra.setNight(true)); await wait(800);
  const lux = await page.evaluate((v) => __accra.lights.measure({ at_m: [v[0] - 3, v[1] + 9, __accra.groundAt(v[0] - 3, v[1] + 9)] }), at);
  check(q === 'low' ? true : lux.lux > 1, `the ground under the bulb reads ${lux.lux} lux`, lux);
  await shot('1-agent');
  const st = await page.evaluate(() => ({ stats: __accra.editor.host.localLights?.stats, hour: __accra.editor.host.hour() }));
  console.log('  ', JSON.stringify(st).slice(0, 300));
  // ---- the editor
  await page.evaluate(() => __accra.editor.setOpen(true));
  await wait(1500);
  await page.evaluate(() => __accra.setNight(true)); await wait(1500);
  const S = (f, arg) => page.evaluate(([f, arg]) => { const s = __accra.editor.useEditor ?? __accra.editor.store; return new Function('s', 'arg', `return (${f})(s, arg)`)(s, arg); }, [f.toString(), arg]);
  const has = await page.evaluate(() => Object.keys(__accra.editor));
  console.log('   editor api:', has.join());
  const rows = await S((s) => Object.keys(s.getState().entities).filter((i) => i.startsWith('lgt:')));
  check(rows.length === 3, 'a row each', rows);
  await S((s) => s.getState().select(['lgt:c-flood'])); await wait(400);
  const grips = () => page.evaluate(() => [...document.querySelectorAll('.li-over [data-grip]')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-grip'), x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  const badges = () => page.evaluate(() => [...document.querySelectorAll('.li-over [data-light]')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-light'), x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  check((await badges()).length === 3, 'a badge each', await badges());
  await shot('2-flood');
  for (const g of await grips()) {
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('data-grip') ?? document.elementFromPoint(x, y)?.className?.toString(), [g.x, g.y]);
    if (top !== g.id) { console.log(`     ${g.id}: ${top ? `under ${top}` : 'off the view'}, not tried`); continue; }
    const get = () => page.evaluate(() => { const { fixed, ...l } = __accra.lights.get('c-flood'); return JSON.stringify(Object.entries(l).sort()); }), was = await get(), n0 = await S((s) => s.getState().past.length);
    await page.mouse.move(g.x, g.y); await page.mouse.down(); await page.mouse.move(g.x + 14, g.y + 9, { steps: 4 }); await page.mouse.move(g.x + 26, g.y + 16, { steps: 4 }); await page.mouse.up(); await wait(150);
    const now = await get(), n1 = await S((s) => s.getState().past.length);
    await S((s) => s.getState().undo()); await wait(120);
    check(now !== was && (await get()) === was, `${g.id} dragged and undone (${n1 - n0} step)`, [was, now, await get()]);
  }
  // its badge: a click, ⌘ adds
  const b = await badges(), c = b.find((x) => x.id === 'c-bulb'), d = b.find((x) => x.id === 'c-tube');
  await page.mouse.click(c.x, c.y); await wait(150);
  await page.keyboard.down('Meta'); await page.mouse.click(d.x, d.y); await page.keyboard.up('Meta'); await wait(150);
  check((await S((s) => s.getState().selectedIds)).join() === 'lgt:c-bulb,lgt:c-tube', 'a badge picks, ⌘ adds', await S((s) => s.getState().selectedIds));
  await shot('3-two');
  // ---- its lamp: drawn, its settings in the pane, a pole that follows the gizmo and stays on the roof it was put on
  const lamps = () => page.evaluate(() => { const d = __accra.editor.host.localLights?.lamps?.drawn; return d ? d.parts : -1; });
  check((await lamps()) >= 3, 'the lamps are drawn', await lamps());
  await S((s) => s.getState().select(['lgt:c-tube'])); await wait(400);
  check(await page.getByText('Lamp and what holds it').first().isVisible(), 'the pane has the lamp');
  await page.getByText('Lamp and what holds it').first().scrollIntoViewIfNeeded(); await shot('3-lamp');
  const pole = await page.evaluate(async (v) => {
    const { useEditor } = __accra.editor.useEditor ? __accra.editor : { useEditor: __accra.editor.store }, L = __accra.lights, g = (l) => __accra.groundAt(l.at_m[0], l.at_m[1]), tick = () => new Promise((r) => { setTimeout(r, 120); }), o = {};
    const foot = () => { const l = L.get('c-pole'); return +(l.at_m[2] - l.mount_m - g(l)).toFixed(2); }, x = v[0] - 6, y = v[1] + 12, z = __accra.groundAt(x, y);
    L.place([{ id: 'c-pole', kind: 'globe_pendant', mount: 'pole', at_m: [x, y, z + 3] }]); await tick(); o.placed = foot(); o.m0 = L.get('c-pole').mount_m;
    const move = (dx, dz) => { const s = useEditor.getState(), e = s.entities['lgt:c-pole'], p = e.position; s.pushHistory('Move'); useEditor.setState({ entities: { ...s.entities, [e.id]: { ...e, position: [p[0] + dx, p[1] + dz, p[2] + dx] } } }); };
    move(9, 1); await tick(); o.moved = foot(); o.m1 = L.get('c-pole').mount_m; o.row = useEditor.getState().entities['lgt:c-pole'].data.mount_m;
    useEditor.getState().undo(); await tick(); o.undone = L.get('c-pole').mount_m;
    // (as on a roof six metres up)
    L.set([{ id: 'c-pole', at_m: [x, y, z + 9], mount_m: 3 }]); await tick(); o.roof = foot(); L.set([{ id: 'c-pole', at_m: [x + 2, y, z + 9.5] }]); await tick(); o.roofMoved = foot() + __accra.groundAt(x + 2, y) - z;
    L.remove(['c-pole']); await tick(); return o;
  }, at);
  check(Math.abs(pole.placed) < 0.2 && Math.abs(pole.moved - pole.placed) < 0.03 && pole.m1 !== pole.m0 && pole.row === pole.m1 && pole.undone === pole.m0, "a pole's foot stays on the ground as it is moved, and undo brings it back", pole);
  check(Math.abs(pole.roof - pole.roofMoved) < 0.05, 'on a roof it stays on the roof', pole);
  // the tool, on the ground
  await S((s) => { s.getState().select([]); s.getState().setTool('place.light'); });
  await page.mouse.move(900, 640); await wait(200); await page.mouse.click(900, 640); await wait(900);
  const made = await page.evaluate(() => __accra.lights.list().filter((l) => !l.id.startsWith('c-')));
  check(made.length === 1, `the Light tool places one: ${made[0]?.name} at ${made[0]?.at_m}`, made);
  await shot('4-placed');
  await S((s) => { s.getState().setTool('select'); s.getState().undo(); }); await wait(200);
  check((await page.evaluate(() => __accra.lights.list().length)) === 3, 'undone');
  // ---- a model's lights
  const m = await page.evaluate(() => {
    const L = __accra.lights, as = __accra.editor.host.worldEdits.data.assets, id = 'accra/ads/lightbox', o = {};
    o.add = L.addToModel(id, 'Lightbox', [{ id: 'lamp', kind: 'warm_bulb', at_m: [0, -1.2, 3] }]);
    o.copies = L.list().filter((l) => String(l.id).endsWith('lamp')).map((l) => l.id); o.of = as.filter((x) => (x.model ?? x.asset) === id).length;
    o.set = L.set([{ id: o.copies[0], kelvin: 2200 }]); o.two = o.copies.slice(0, 2).map((i) => L.get(i).kelvin);
    o.saved = as.find((x) => `${x.id}/lamp` === o.copies[0]).lights;
    const s = __accra.editor.useEditor ?? __accra.editor.store; o.row = s?.getState().entities[`asset:${o.copies[0].split('/')[0]}`]?.data.lights;
    return o;
  });
  check(m.add.ok && m.copies.length > 1, `a model's light on its copies (${m.copies.length} drawn of ${m.of})`, m);
  check(m.set.ok && m.two[0] === 2200 && m.two[1] !== 2200 && m.saved?.lamp?.kelvin === 2200 && m.row?.lamp?.kelvin === 2200, "one copy's own colour, kept on the copy and its row", m);
  await S((s, id) => s.getState().select([`asset:${id}`]), m.copies[0].split('/')[0]); await wait(500);
  await page.locator('.li-list button').first().click().catch(() => check(false, 'the copy lists its lights')); await wait(400);
  await shot('5-copy');
  await S((s) => { s.getState().undo(); }); await wait(200);
  check((await page.evaluate((i) => __accra.lights.get(i)?.kelvin, m.copies[0])) !== 2200, 'undo: the copy as its model');
  await S((s) => s.getState().redo()); await wait(200);
  check((await page.evaluate((i) => __accra.lights.get(i)?.kelvin, m.copies[0])) === 2200, 'redo');
  // (made the model's, and undone: every copy as it was. Until 27 Dec 2026 the undo left the model changed)
  const undo = await page.evaluate(async (id) => {
    const L = __accra.lights, S = __accra.editor.useEditor ?? __accra.editor.store, other = L.list().find((l) => l.id.endsWith('/lamp') && l.id !== id).id, now = () => [L.get(id).kelvin, L.get(other).kelvin], tick = () => new Promise((r) => { setTimeout(r, 150); }), o = { was: now() };
    __accra.editor.host.lights.book.apply([id]); await tick(); o.applied = now(); S.getState().undo(); await tick(); o.undone = now(); return o;
  }, m.copies[0]);
  check(undo.applied[1] === 2200 && undo.undone.join() === undo.was.join(), "one copy's made the model's, and undone on every copy", undo);
  // ---- Save, and the page opened again from what was saved
  const before = await page.evaluate(() => JSON.stringify(__accra.lights.list().map(({ fixed, ...l }) => Object.entries(l).sort()).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))));
  await page.keyboard.press('Meta+s'); await wait(2500);
  const doc = saved && JSON.parse(saved);
  check(doc?.lights?.lights?.length === 3 && Object.keys(doc.lights.models).length === 1, `saved: ${doc && JSON.stringify(doc.lights).length} bytes`, doc?.lights);
  if (doc) {
    await open(); await wait(1000);
    const after = await page.evaluate(() => JSON.stringify(__accra.lights.list().map(({ fixed, ...l }) => Object.entries(l).sort()).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))));
    check(after === before, 'the same after a reload', [before.slice(0, 200), after.slice(0, 200)]);
    await shot('6-reloaded');
  }
} catch (e) { console.error(e); fail++; } finally { await browser.close(); }
console.log(fail ? `${fail} wrong` : 'all ok', `${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(fail ? 1 : 0);
