// The telecom masts' fences in the editor (src/editor/mastFence.ts, src/editor/modules/walls.tsx): each is a fence of its
// own filed under its mast. Opens the editor, changes things, and reads what the world edits then hold; nothing is saved.
//   node tools/fence/editcheck.mjs [--base=http://127.0.0.1:5271/] [--shots=<folder>]
import { readFileSync, mkdirSync } from 'node:fs';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/'), shots = opt('shots', '');
if (shots) mkdirSync(shots, { recursive: true });
const file = JSON.parse(readFileSync(new URL('public/edits/world.json', typeof ROOT === 'string' ? `file://${ROOT}/` : ROOT), 'utf8'));
const fences = (d) => Object.fromEntries(Object.values(d.blocks).flatMap((b) => b.walls?.added ?? []).filter((a) => a.mast).map((a) => [a.id, a]));
const want = fences(file), MAST = 'tel-28', F = `${MAST}-fence`;
let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${more ? `: ${more}` : ''}`); };
const same = (a, b) => { const s = (o) => JSON.stringify(Object.fromEntries(Object.entries(o ?? {}).sort())); return s(a) === s(b); };

const browser = await launchGpuBrowser();
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // (a Save would write the city's file: refused here whatever happens)
  await page.route('**/__*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.581544,-0.207802,40,45,-11`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(60000));
  if (!(await page.evaluate(() => window.__accra.editor.store.getState().editing))) { await page.keyboard.press('KeyT'); await page.waitForTimeout(1500); }
  await page.evaluate(async () => {
    const st = window.__accra.editor.store, host = () => window.__accra.editor.host, w = (window.W = {});
    w.rest = () => new Promise((r) => setTimeout(r, 700));
    w.all = () => Object.values(host().worldEdits.data.blocks).flatMap((b) => b.walls?.added ?? []).filter((a) => a.mast);
    w.rec = (id) => w.all().find((a) => a.id === id) ?? null;
    w.mast = (id) => (host().worldEdits.data.assets ?? []).find((a) => a.id === id) ?? null;
    w.set = (id, patch, label = 'test') => { st.getState().pushHistory(label); st.getState().updateEntity(id, patch); };
    w.e = (id) => st.getState().entities[id];
    w.undo = () => st.getState().undo();
    w.m = await import('/src/editor/mastFence.ts');
    w.p = await import('/src/editor/modules/placedAssets.tsx');
  });
  const ev = (f, a) => page.evaluate(f, a);

  const boot = await ev(() => Object.fromEntries(W.all().map((a) => [a.id, a])));
  ok('opening the editor changes no fence', Object.keys(want).length === Object.keys(boot).length && Object.keys(want).every((k) => same(want[k], boot[k])),
    `${Object.keys(boot).length} fences${Object.keys(want).filter((k) => !same(want[k], boot[k])).slice(0, 2).map((k) => `\n  file ${JSON.stringify(want[k])}\n  now  ${JSON.stringify(boot[k])}`).join('')}`);
  ok('filed under its mast', (await ev((f) => W.e(`dwall:${f}`)?.parentId, F)) === `asset:${MAST}`);

  // a click on the mesh, where what is behind it is the ground or a house
  const g = async (pose) => { await ev(async (p) => { window.__accra.look(...p); await new Promise((r) => setTimeout(r, 1500)); await window.__accra.idle(20000); }, pose); };
  const P = want[F].pts, at = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  await g([1411.6, -3098.5, 1.7, 300, 0]);
  const spot = await ev(async ([x, y]) => {
    const h = window.__accra.editor.host, vr = (await import('/src/ui/viewport.ts')).viewRect, V3 = h.camera.position.constructor;
    const v = new V3(x, h.terrain.heightAt(x, y) + 1.2, -y).project(h.camera);
    return [vr.x + ((v.x + 1) / 2) * vr.w, vr.y + ((1 - v.y) / 2) * vr.h, v.z];
  }, at(P[1], P[2], 0.62));
  await page.mouse.click(spot[0], spot[1]); await page.waitForTimeout(600);
  const sel = await ev(() => window.__accra.editor.store.getState().selectedIds);
  ok('a click on its mesh picks it', sel.length === 1 && sel[0] === `dwall:${F}`, sel.join());
  const leg = await ev(async () => { const vr = (await import('/src/ui/viewport.ts')).viewRect, h = window.__accra.editor.host, V3 = h.camera.position.constructor; const v = new V3(1404.52, h.terrain.heightAt(1404.52, -3093.72) + 5, 3093.72).project(h.camera); return [vr.x + ((v.x + 1) / 2) * vr.w, vr.y + ((1 - v.y) / 2) * vr.h, vr.y]; });
  if (leg[1] > leg[2] + 5) { await page.mouse.click(leg[0], leg[1]); await page.waitForTimeout(600); const s2 = await ev(() => window.__accra.editor.store.getState().selectedIds); ok('a click over the fence picks the mast', s2.length === 1 && s2[0] === `asset:${MAST}`, s2.join()); } else ok('the mast over the fence is in view', false);
  await ev((f) => window.__accra.editor.store.getState().select([`dwall:${f}`]), F); await page.waitForTimeout(500);
  const pane = await ev(() => document.body.innerText);
  ok('its Properties have the wire, the gate and the rails', /Barbed wire/i.test(pane) && /Gate/i.test(pane) && /Top and middle rails/i.test(pane));
  if (shots) await page.screenshot({ path: `${shots}/fence-properties.png` });

  const moved = (a, b, f) => a.pts.every((p, i) => { const q = f(p); return Math.hypot(q[0] - b.pts[i][0], q[1] - b.pts[i][1]) < 0.015; });
  const now = () => ev((f) => W.rec(f), F), undone = async (n) => { await ev(async () => { W.undo(); await W.rest(); }); ok(`undo of ${n}`, same(await now(), want[F])); };
  await ev(async (m) => { const e = W.e(`asset:${m}`); W.set(e.id, { position: [e.position[0] + 7, e.position[1], e.position[2] - 3] }); await W.rest(); }, MAST);
  let r = await now(); ok('moves with its mast', !!r && moved(want[F], r, ([x, y]) => [x + 7, y + 3])); await undone('the move');
  await ev(async (m) => { const e = W.e(`asset:${m}`); W.set(e.id, { rotation: [0, e.rotation[1] + 0.6, 0] }); await W.rest(); }, MAST);
  const M = file.assets.find((a) => a.id === MAST), c = Math.cos(0.6), s = Math.sin(0.6);
  r = await now(); ok('turns with it', !!r && moved(want[F], r, ([x, y]) => [M.x + (x - M.x) * c - (y - M.y) * s, M.y + (x - M.x) * s + (y - M.y) * c])); await undone('the turn');
  await ev(async (m) => { const e = W.e(`asset:${m}`); W.set(e.id, { scale: [1.3, 1.3, 1.3] }); await W.rest(); }, MAST);
  r = await now(); { const l = (q) => Math.hypot(q.pts[1][0] - q.pts[0][0], q.pts[1][1] - q.pts[0][1]), w = (l(want[F]) - 0.18) * 1.3 + 0.18; ok('grows with it', !!r && Math.abs(l(r) - w) < 0.03 && Math.abs(r.gateAt - 3.5 * w) < 0.05, r && `${l(r).toFixed(2)} m a side, gate at ${r.gateAt}`); } await undone('the size');
  await ev(async (m) => { W.set(`asset:${m}`, { visible: false }); await W.rest(); }, MAST);
  ok('hides with it', (await now())?.hidden === true); await undone('the hiding');
  await ev(async (m) => { W.m.setCompound(W.e(`asset:${m}`), { ...W.e(`asset:${m}`).data.mast }, false); await W.rest(); }, MAST);
  ok('the compound off takes it away', (await now()) === null && (await ev((m) => W.mast(m).mast.yard, MAST)) === false); await undone('the compound off');
  ok('and the mast as it was', same(await ev((m) => W.mast(m).mast, MAST), M.mast));
  await ev(async (m) => { W.m.setCompound(W.e(`asset:${m}`), { ...W.e(`asset:${m}`).data.mast }, false); await W.rest(); W.m.setCompound(W.e(`asset:${m}`), { ...W.e(`asset:${m}`).data.mast }, true); await W.rest(); }, MAST);
  const again = await ev((m) => W.all().filter((a) => a.mast === m), MAST);
  ok('and on again brings the same one', again.length === 1 && moved(want[F], again[0], (p) => p) && same({ ...again[0], id: F, pts: 0 }, { ...want[F], pts: 0 }), JSON.stringify(again[0]));
  await ev(async () => { W.undo(); W.undo(); await W.rest(); });
  ok('undo of both', same(await now(), want[F]));
  const two = await ev(async (m) => { window.__accra.editor.store.getState().duplicateEntities([`asset:${m}`]); await W.rest(); const st = window.__accra.editor.store.getState(), copy = st.selectedIds[0]; const r = W.all().find((a) => a.mast === copy || `asset:${a.mast}` === copy); window.copy = copy; return { copy, r, n: W.all().length }; }, MAST);
  ok('a copy of the mast has a fence of its own', !!two.r && two.n === Object.keys(want).length + 1 && moved(want[F], two.r, ([x, y]) => [x + 4, y - 4]), two.r?.id);
  await ev(async () => { window.__accra.editor.store.getState().removeEntities([window.copy]); await W.rest(); });
  ok('deleting the copy takes its fence only', (await ev(() => W.all().length)) === Object.keys(want).length && same(await now(), want[F]));
  await ev(async () => { W.undo(); W.undo(); await W.rest(); });
  ok('undo of the copy', (await ev(() => W.all().length)) === Object.keys(want).length);
  await ev(async (m) => { window.__accra.editor.store.getState().removeEntities([`asset:${m}`]); await W.rest(); }, MAST);
  ok('deleting the mast takes its fence', (await now()) === null); await undone('the delete');
  const lib = await ev(async () => { const n = W.all().length; W.p.placeLibraryAsset('accra/telecom/monopole27', [1425, window.__accra.groundAt(1425, -3075), 3075]); await W.rest(); const id = window.__accra.editor.store.getState().selectedIds[0]; const r = W.all().find((a) => `asset:${a.mast}` === id); W.undo(); await W.rest(); return { r, back: W.all().length === n }; });
  ok('a mast placed from the library comes with one, gone with one undo', !!lib.r && lib.r.barb === 3 && lib.back);

  // the wire's settings, each looked at (the gate from outside its side, the third post's stretch from open ground)
  const DOOR = (() => { const m = at(P[3], P[0], 0.5), n = [-0.94, 0.345]; return [m[0] + n[0] * 5, m[1] + n[1] * 5, 1.7, 110, 4]; })();
  const looks = { rows2: { barb: 2 }, rows5: { barb: 5, barbGap: 0.12 }, upright: { barb: 4, barbLean: 0 }, inward: { barb: 3, barbLean: -35 }, rusty: { barb: 3, barbRust: 1, barbEvery: 0.06 }, rails: { rails: true, barb: 3 }, double: { gate: 3.2 }, welded: { mat: 13, plinth: 0, barb: 3, gate: 0 }, plinth: { mat: 13, plinth: 0.6, barb: 4 }, none: { barb: 0 } };
  for (const [k, v] of Object.entries(looks)) {
    const got = await ev(async ([f, v]) => { const e = W.e(`dwall:${f}`); W.set(e.id, { data: { ...e.data, ...v } }); await W.rest(); return W.rec(f); }, [F, v]);
    const kept = Object.entries(v).every(([a, b]) => got[a] === b || (got[a] === undefined && b === ({ barb: 0, gate: 0, rails: true, plinth: 0.6, barbLean: 25 })[a]));
    ok(`${k} is kept`, kept, JSON.stringify({ ...got, pts: undefined }));
    if (shots) {
      await ev(() => window.__accra.editor.store.getState().select([]));
      const a = at(P[1], P[2], k === 'double' ? 0 : 0.25);
      await g(k === 'double' ? DOOR : [a[0] + 0.94 * 2.4 + 0.345 * 1.2, a[1] - 0.345 * 2.4 + 0.94 * 1.2, 1.7, 266, 12]);
      await page.screenshot({ path: `${shots}/${k}.png`, clip: await ev(async () => { const r = (await import('/src/ui/viewport.ts')).viewRect; return { x: r.x, y: r.y, width: r.w, height: r.h }; }) });
    }
    await ev(async () => { W.undo(); await W.rest(); });
  }
  ok('every undo back to the file', same(await now(), want[F]));
  const end = await ev(() => Object.fromEntries(W.all().map((a) => [a.id, a])));
  ok('all fences as the file has them at the end', Object.keys(want).every((k) => same(want[k], end[k])) && Object.keys(end).length === Object.keys(want).length);
  ok('no errors on the page', errors.length === 0, errors.slice(0, 4).join(' | '));
} finally { await browser.close(); }
console.log(bad ? `${bad} failed` : 'all passed');
process.exitCode = bad ? 1 : 0;
