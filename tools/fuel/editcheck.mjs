// Scripted check of editing a fuel station in the editor (src/editor/modules/fuel.tsx, src/editor/panels/fuel.tsx), on the real GPU, against a dev server: Fly-to finds it under its
// company's name; a click on its canopy, its road sign and its shop picks each; the whole moves with all its parts, a part moves alone; every kind of change in its Properties is written
// to the world edit `fuel` and drawn; parts are added and taken away; undo takes all of it back. NOTHING IS SAVED: anything but GET is stopped here.
//   node tools/fuel/editcheck.mjs [--base=http://127.0.0.1:5421/] [--sid=n6367768641] [--out=fuel-check/edit]       about a minute; pictures in docs/screens/<out>/ (out of git)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://127.0.0.1:5421/', sid = args.sid ?? 'n6367768641', out = join(ROOT, 'docs/screens', args.out ?? 'fuel-check/edit');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser(), errors = [], fail = [], stopped = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  await page.route('**/*', (r) => { if (r.request().method() === 'GET') return r.fallback(); stopped.push(r.request().url()); return r.abort(); });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  await page.goto(`${base}?q=high&life=0&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 120000, polling: 250 }); await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.editor !== undefined, null, { timeout: 60000, polling: 250 });
  const row = await page.evaluate(async (id) => { const { stationAsIs } = await import('/src/fuel/index.ts'); return stationAsIs((await import('/src/fuel/stations.gen.ts')).STATIONS.find((s) => s.id === id), undefined); }, sid);
  console.log('station', row.id, row.b, row.n ?? '', 'shop', row.s?.[0], 'ground', !!row.g, 'kerbs', row.k?.length ?? 0);
  const vx = row.t[0] - row.x, vy = row.t[1] - row.y, vl = Math.hypot(vx, vy) || 1, ux = -vy / vl, uy = vx / vl; let sx = ux, sy = uy, cx = 0, cy = 0, head = 0;
  const from = (side) => { sx = ux * side; sy = uy * side; cx = row.x + (vx / vl) * 20 + sx * 52; cy = row.y + (vy / vl) * 20 + sy * 52; head = (Math.atan2(row.x - cx, row.y - cy) * 180) / Math.PI; }; from(1);
  const view = async () => { await page.evaluate(([x, y, h]) => window.__accra.look(x, y, 24, h, -24), [cx, cy, head]); await page.evaluate(() => window.__accra.idle(40000)); };
  await view(); await page.keyboard.press('KeyT'); await page.waitForTimeout(800); await page.evaluate(() => window.__accra.idle(30000));
  /** the city is in the picture: a view gone black passed every other check here once (1 Jan 2027) */
  const lit = async (name, pic) => {
    const m = await page.evaluate(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${b}`)).blob(), 450, 200, 750, 650, { resizeWidth: 32, resizeHeight: 28, resizeQuality: 'medium' }), c = new OffscreenCanvas(32, 28).getContext('2d'); c.drawImage(i, 0, 0); const d = c.getImageData(0, 0, 32, 28).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; return s / (d.length / 4) / 3; }, pic.toString('base64'));
    if (m < 40) check(false, `the city is drawn in ${name}.jpg (brightness ${m.toFixed(0)} of 255)`);
  };
  const shot = async (name) => { await page.waitForTimeout(500); await page.evaluate(() => window.__accra.idle(30000)); const pic = await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); await lit(name, pic); };
  const picked = () => page.evaluate(() => window.__accra.editor.store.getState().selectedIds), edit = () => page.evaluate((id) => window.__accra.editor.host.worldEdits.data.fuel?.[id], sid);
  const all = (id) => page.evaluate((i) => { const e = window.__accra.editor.store.getState().entities[i]; return e ? { at: e.position, data: JSON.parse(JSON.stringify(e.data)) } : null; }, id);
  const pick = (id) => page.evaluate((i) => window.__accra.editor.store.getState().select(i ? [i] : []), id);
  const S = `fuel:${sid}`;

  // ---- found by its company, and only by that
  await page.keyboard.press('Slash'); await page.keyboard.type('snail', { delay: 25 }); await page.waitForTimeout(700);
  const list = () => page.evaluate(() => [...document.querySelectorAll('.fr-fly li[role=option]')].map((li) => li.textContent));
  const found = await list(); check(found.some((t) => /Fuel station/.test(t) && /Snail/.test(t)), `Fly-to finds the company (${found[0]})`);
  const k = found.findIndex((t) => /Fuel station/.test(t)); await page.locator('.fr-fly li[role=option]').nth(Math.max(0, k)).dispatchEvent('pointerdown'); await page.waitForTimeout(1500);
  check(/^fuel:/.test((await picked())[0] ?? ''), 'choosing it there selects a station');
  const real = []; for (const w of ['goil', 'shell ', 'total energies', 'star oil', 'puma', 'petrosol', 'zen ', 'allied oil', 'frimps', 'gulf', 'top oil', 'lucky oil']) {
    await page.keyboard.press('Slash'); await page.keyboard.type(w); await page.waitForTimeout(220); // (a street called so is a street: Puma Avenue; Gulf House is a house)
    const q = (await list()).filter((t) => !/Street[\d.]+ k?m$|^Gulf House/.test(t) && new RegExp(`\\b${w.trim().replace(/ /g, '\\s*')}\\b`, 'i').test(t)); if (q.length) real.push(`${w.trim()}: ${q.slice(0, 2).join(' / ')}`);
    await page.keyboard.press('Escape'); }
  check(!real.length, `no real company's name in Fly-to${real.length ? `: ${real.join('; ')}` : ''}`);
  await view(); await pick(null);

  // ---- clicks
  const screenOf = (x, y, up) => page.evaluate(([x, y, up]) => { const h = window.__accra.editor.host, c = document.getElementById('c').getBoundingClientRect(), v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y) + up, -y).project(h.camera); return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height }; }, [x, y, up]);
  const click = async (x, y, up) => { const p = await screenOf(x, y, up); await page.mouse.click(p.x, p.y); await page.waitForTimeout(350); return (await picked())[0]; };
  // (a neighbour's roof may stand between: then from the other side)
  if (await click(row.x, row.y, row.H + 0.9) !== S) { from(-1); await view(); }
  check(await click(row.x, row.y, row.H + 0.9) === S, 'a click on the canopy picks the station'); await shot('1-station');
  const words = (list2) => page.evaluate((w) => { const t = document.body.innerText; return w.filter((x) => !t.includes(x)); }, list2);
  const gone = await words(['Company', 'Worn', 'Form', 'Islands along it', 'Pumps an island', 'Steel guards at the islands', 'Add entry sign', 'Add lowered kerb']); check(!gone.length, `its Properties have every setting${gone.length ? `, but ${gone.join(', ')}` : ''}`);
  if (row.s) { check(await click(row.s[1], row.s[2], 3.9) === `${S}:shop`, 'a click on the shop picks the shop'); await shot('2-shop'); }
  const onSign = await click(row.t[0], row.t[1], 4.6); check(onSign === `${S}:totem`, `a click on the road sign picks the sign (${onSign ?? 'nothing'})`); await shot('2-sign');

  // ---- the whole moved: every part with it
  const change = async (id, f, label) => { await page.evaluate(([i, src, l]) => { const s = window.__accra.editor.store.getState(), e = s.entities[i]; s.pushHistory(l); s.updateEntity(i, new Function('e', `return ${src}`)(e)); }, [id, f, label]); await page.waitForTimeout(260); return edit(); };
  const data = (id, o, label) => change(id, `({ data: { ...e.data, ...${JSON.stringify(o)} } })`, label);
  let e = await change(S, '({ position: [e.position[0] + 5, e.position[1], e.position[2]] })', 'Move station'); let steps = 1;
  const rowNow = () => page.evaluate(async (i) => (await import('/src/editor/modules/fuel.tsx')).rowOf(i), sid);
  const near = (a, b) => Math.abs(a - b) < 0.2;
  check(near(e.x, row.x + 5) && near(e.t[0], row.t[0] + 5) && (!row.s || near(e.s[1], row.s[1] + 5)) && (!row.g || near(e.g.ring[0][0], row.g.ring[0][0] + 5)) && (!row.k?.length || near(e.k[0][0], row.k[0][0] + 5)), 'the station moves with its sign, shop, ground and kerbs');
  e = await change(`${S}:totem`, '({ position: [e.position[0], e.position[1], e.position[2] + 4] })', 'Move sign'); steps++;
  check(near(e.x, row.x + 5) && Math.hypot(e.t[0] - row.t[0] - 5, e.t[1] - row.t[1]) > 3, 'its sign moves alone');

  // ---- each setting: written as told
  const sets = [[S, { b: 'boilmax' }, (q) => q.b === 'boilmax'], [S, { wear: 0.9 }, (q) => q.w === 0.9], [S, { arch: true }, (q) => q.f === 'arch'], [S, { arch: false }, (q) => q.f !== 'arch'], [S, { L: 24 }, (q) => q.L === 24], [S, { D: 12 }, (q) => q.D === 12], [S, { H: 5.6 }, (q) => q.H === 5.6],
    [S, { per: 3 }, (q) => q.i?.[1] === 3], [S, { rows: 2 }, (q) => q.i?.[0] === 2], [S, { pumps: 1 }, (q) => q.p === 1], [S, { across: true }, (q) => q.a === true], [S, { across: false }, (q) => !q.a], [S, { no: ['guards', 'hung'] }, (q) => q.no?.length === 2], [`${S}:totem`, { high: 9 }, (q) => q.t?.[3] === 9],
    ...(row.s ? [[`${S}:shop`, { what: 'glass' }, (q) => q.s?.[0] === 'glass'], [`${S}:shop`, { what: 'open' }, (q) => q.s ? q.s[0] === 'open' : true], [`${S}:shop`, { w: 10.5 }, (q) => q.s?.[4] === 10.5]] : []), ...(row.g ? [[`${S}:ground`, { mat: 5 }, (q) => q.g?.m === 5]] : [])];
  const bad = []; for (const [id, o, ok] of sets) { await data(id, o, 'Set'); const q = await rowNow(); steps++; if (!q || !ok(q)) bad.push(`${JSON.stringify(o)} -> ${JSON.stringify(q)?.slice(0, 160)}`); }
  check(!bad.length, `${sets.length} settings each written${bad.length ? `, but ${bad.join(' | ')}` : ''}`); await pick(null); await shot('3-changed');

  // ---- parts added and taken away by the buttons of the pane
  const button = async (name) => { const b2 = page.getByRole('button', { name, exact: true }); if (!(await b2.count())) { check(false, `a button "${name}"`); return; } await b2.first().click(); await page.waitForTimeout(350); steps++; };
  const signs = (await edit()).e?.length ?? row.e?.length ?? 0, kerbs = (await edit()).k?.length ?? row.k?.length ?? 0;
  await pick(S); await button('Add entry sign'); await pick(S); await button('Add lowered kerb'); e = await edit(); check((e.e?.length ?? 0) === signs + 1 && (e.k?.length ?? 0) === kerbs + 1, 'an entry sign and a lowered kerb are added');
  if (row.s) { await pick(`${S}:shop`); await button('Remove'); e = await edit(); check(e.s === null && !(await all(`${S}:shop`)), 'the shop is taken away'); await shot('4-no-shop'); await pick(S); await button('Add shop'); check((await edit()).s?.length === 6, 'and a new one put there'); }
  await shot('5-parts');

  // ---- undone to nothing
  for (let i = 0; i < steps; i++) await page.evaluate(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(500); let left = await edit();
  for (let i = 0; i < 6 && left; i++) { await page.evaluate(() => window.__accra.editor.store.getState().undo()); await page.waitForTimeout(200); left = await edit(); }
  check(!left, `undo takes all ${steps} steps back${left ? `: ${JSON.stringify(left).slice(0, 200)}` : ''}`); await view(); await shot('6-undone');
} finally { await browser.close(); }
const mine = errors.filter((e) => !/favicon|ERR_ABORTED|ERR_FAILED/.test(e));
check(!mine.length, `no errors on the page${mine.length ? `: ${[...new Set(mine)].slice(0, 4).join(' | ')}` : ''}`);
console.log(stopped.length ? `(stopped before they left: ${[...new Set(stopped)].slice(0, 3).join(', ')})` : '(nothing tried to write)'); console.log(fail.length ? `${fail.length} FAILED` : 'all well'); process.exitCode = fail.length ? 1 : 0;
