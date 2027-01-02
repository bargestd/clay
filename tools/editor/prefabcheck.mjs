// Prefabs in the editor (src/editor/prefab, docs/research/prefabs), on the blank editor: some things made one, copies of it placed, one changed for
// itself and the prefab changed for all, settings, variants, one within another, undo, detach, and what the file keeps. Nothing is saved.
//   node tools/editor/prefabcheck.mjs [--base=http://127.0.0.1:5173/] [--shots=<folder>] [--many=500]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchGpuBrowser } from '../lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), base = args.base ?? 'http://127.0.0.1:5173/', MANY = Number(args.many ?? 500);
if (args.shots) mkdirSync(args.shots, { recursive: true });
let bad = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; };
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('pageerror', (e) => check(false, `no error on the page: ${e.message.slice(0, 300)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) console.log('     console:', m.text().slice(0, 300)); });
  await page.route('**/__world*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  // (--nopanels: the Panels window left out, while somebody is at work on it)
  if ('nopanels' in args) await page.route('**/src/editor/engine/Panels.tsx*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const openPanels = () => {}; export const PanelsDoc = () => null;' }));
  // (a file saved by somebody else does not load the page again half way)
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => performance.setResourceTimingBufferSize(9999));
  await page.goto(`${base}playground/editor.html`); await page.waitForFunction(() => window.__accra?.editor?.open, null, { timeout: 25000, polling: 200 });
  const shot = async (n) => { if (args.shots) { await page.waitForTimeout(500); await page.screenshot({ path: join(args.shots, `${n}.png`) }); } };
  // (the page's own modules: after an edit the dev server names them with the time, and by the plain name one would get a second copy)
  await page.evaluate(() => { performance.setResourceTimingBufferSize(9999); const all = performance.getEntriesByType('resource').map((e) => e.name); window.mine = (p) => all.findLast((n) => new URL(n).pathname === p) ?? p; });
  await page.evaluate(async () => {
    const P = await import(mine('/src/editor/prefab/prefabs.ts')), A = await import(mine('/src/editor/modules/placedAssets.tsx')), L = await import(mine('/src/prefab/lay.ts')), { useEditor } = await import(mine('/src/vendor/sculptor/state/store.ts'));
    await L.prefabCore();
    const h = window.__accra.editor.host, S = () => useEditor.getState(), E = () => S().entities, near = (a, b, d = 0.02) => Math.abs(a - b) < d;
    const all = (list) => h.worldEdits.data[list] ?? [], file = () => JSON.parse(h.worldEdits.json()), tick = () => new Promise((r) => setTimeout(r, 30));
    const place = (asset, x, y, dz = 0) => { S().addEntities([A.assetEntity({ id: `t${Math.random().toString(36).slice(2, 8)}`, asset, x, y, dz, turn: 0, scale: [1, 1, 1] })], [], 'Add'); return Object.keys(E()).filter((k) => k.startsWith('asset:')).pop(); };
    window.T = { P, A, L, S, E, near, all, file, tick, place, useEditor, of: (copy, list = 'assets') => all(list).filter((r) => r.id.startsWith(`${copy.replace(/^copy:/, '')}~`)) };
  });
  const run = async (what, f, arg) => { const r = await page.evaluate(f, arg).catch((e) => `threw: ${e.message.slice(0, 400)}`); check(r === true, r === true ? what : `${what} (${JSON.stringify(r)})`); };

  await run('three things become one prefab and its first copy, where they stood', async () => {
    const { P, S, E, near, tick, file, of, place } = T; const a = place('accra/plastic-table', 0, 10), b = place('accra/monobloc', 1, 10), c = place('accra/umbrella#0', 0, 11);
    await tick(); T.was = T.all('assets').map((r) => [r.asset, r.x, r.y]); T.id = P.makePrefab([a, b, c], 'Stall'); await tick();
    const copy = T.copy = S().selectedIds[0], l = of(copy), f = file();
    if (!T.id || l.length !== 3) return { id: T.id, l }; if (!T.was.every(([m, x, y]) => l.some((r) => r.asset === m && near(r.x, x) && near(r.y, y)))) return { was: T.was, l };
    if (f.assets?.length || f.copies?.length !== 1 || f.prefabs[T.id].pieces.length !== 3) return f; return !E()[a] && !!E()[copy];
  });
  await shot('1-made');
  await run('a second copy, turned: its pieces stand round it, and the file grows by one short line', async () => {
    const { P, S, near, tick, file, of } = T, had = JSON.stringify(file()).length; T.two = P.placeCopy(T.id, [10, 10, -10], Math.PI / 2); await tick();
    const l = of(T.two), grew = JSON.stringify(file()).length - had; return l.length === 3 && grew < 200 && near(Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y), 1) && near(l.find((r) => r.asset === 'accra/monobloc').x, l.find((r) => r.asset === 'accra/plastic-table').x) ? true : { l, grew };
  });
  await run('one copy opened: its pieces are rows, and the other has none', async () => {
    const { P, E, tick } = T; P.openCopy(T.two, false); await tick(); const k = Object.keys(E()).filter((i) => i.includes('~')); T.rows = k; return k.length === 3 && k.every((i) => E()[i].parentId === T.two) ? true : k;
  });
  await run('a piece moved there is that copy\'s own change, and the other copy stays', async () => {
    const { S, E, tick, of, file } = T, id = T.rows.find((i) => E()[i].data.assetId === 'accra/monobloc'), p = E()[id].position, other = JSON.stringify(of(T.copy));
    S().pushHistory('Move'); S().updateEntity(id, { position: [p[0] + 2, p[1], p[2]] }); await tick(); T.chair = id;
    const c = file().copies.find((x) => `copy:${x.id}` === T.two), ch = Object.values(c.changes ?? {}); return ch.length === 1 && 'x' in ch[0] !== 'y' in ch[0] && JSON.stringify(of(T.copy)) === other ? true : c;
  });
  await run('undone it is as the prefab has it, and redone it is its own again', async () => {
    const { S, file, tick } = T, of2 = () => file().copies.find((x) => `copy:${x.id}` === T.two).changes; S().undo(); await tick(); const a = of2(); S().redo(); await tick(); return a === undefined && !!of2() ? true : { a, b: of2() };
  });
  await shot('2-open');
  await run('a piece deleted in an open copy is out of that copy alone, and undo has it back', async () => {
    const { S, E, file, tick, of } = T, id = T.rows.find((i) => E()[i].data.assetId === 'accra/umbrella#0'); S().removeEntities([id]); await tick();
    const a = of(T.two).length, b = of(T.copy).length, r = file().copies.find((x) => `copy:${x.id}` === T.two).removed; S().undo(); await tick(); return a === 2 && b === 3 && r?.length === 1 && of(T.two).length === 3 && !!E()[id] ? true : { a, b, r, now: of(T.two).length, row: !!E()[id] };
  });
  await run('a piece duplicated in an open copy is that copy\'s own piece', async () => {
    const { S, E, file, tick, of } = T, id = T.rows.find((i) => E()[i].data.assetId === 'accra/plastic-table'); S().duplicateEntities([id]); await tick();
    const c = file().copies.find((x) => `copy:${x.id}` === T.two), n = of(T.two).length; S().undo(); await tick(); return n === 4 && c.added?.length === 1 && of(T.two).length === 3 && !file().assets ? true : { n, c, now: of(T.two).length };
  });
  await run('the prefab changed: every copy follows, and the copy\'s own change stays', async () => {
    const { P, S, E, tick, of, file } = T; P.openCopy(T.two, true); await tick(); const id = T.rows.find((i) => E()[i].data.assetId === 'accra/plastic-table'), was = of(T.copy).find((r) => r.asset === 'accra/plastic-table').scale[1];
    S().pushHistory('Scale'); S().updateEntity(id, { scale: [1, 2, 1] }); await tick(); const now = of(T.copy).find((r) => r.asset === 'accra/plastic-table').scale[1], c = file().copies.find((x) => `copy:${x.id}` === T.two);
    return was === 1 && now === 2 && Object.keys(c.changes ?? {}).length === 1 ? true : { was, now, c };
  });
  await run('and undone for all of them in one step', async () => { const { S, of, tick } = T; S().undo(); await tick(); const a = of(T.copy).find((r) => r.asset === 'accra/plastic-table').scale[1]; S().redo(); await tick(); return a === 1 && of(T.copy).find((r) => r.asset === 'accra/plastic-table').scale[1] === 2 ? true : a; });
  await run('a field given a name is set on each copy without opening it', async () => {
    const { P, tick, of, file, L } = T, m = P.mastersOf()[T.id], piece = m.pieces.find((p) => p.rec.asset === 'accra/monobloc'); P.addSetting(T.id, 'Chair lift', piece.id, 'dz', piece.rec.dz ?? 0); await tick(); P.closeCopy(); await tick();
    P.setSetting(T.copy, P.mastersOf()[T.id].settings[0].key, 1.5, 'Chair lift'); await tick(); const a = of(T.copy).find((r) => r.asset === 'accra/monobloc').dz, b = of(T.two).find((r) => r.asset === 'accra/monobloc').dz; return a === 1.5 && (b ?? 0) === 0 ? true : { a, b };
  });
  await page.evaluate(() => T.S().select([T.copy])); await shot('3-settings');
  await run('a copy\'s changes put back, and undone', async () => { const { P, S, file, tick } = T, ch = () => file().copies.find((x) => `copy:${x.id}` === T.two).changes; P.putBack(T.two); await tick(); const a = ch(); S().undo(); await tick(); return a === undefined && !!ch() ? true : { a }; });
  await run('or given to the prefab: every copy has them', async () => {
    const { P, file, tick, of } = T; P.giveToPrefab(T.two); await tick(); const rel = (c) => { const l = of(c), t = l.find((r) => r.asset === 'accra/plastic-table'), m = l.find((r) => r.asset === 'accra/monobloc'); return Math.hypot(t.x - m.x, t.y - m.y); };
    return !file().copies.find((x) => `copy:${x.id}` === T.two).changes && Math.abs(rel(T.copy) - rel(T.two)) < 0.02 && rel(T.copy) > 1.5 ? true : [rel(T.copy), rel(T.two), file().copies];
  });
  await run('a prefab within another: its change is in both, and it cannot be put in itself', async () => {
    const { P, S, E, tick, of, place, L, file } = T, lamp = place('accra/generator', 30, 10), inner = P.placeCopy(T.id, [32, 10, -10]); await tick(); T.row = P.makePrefab([lamp, inner], 'Yard'); await tick(); T.yard = S().selectedIds[0];
    const n = of(T.yard).length, loops = window.__accra.editor.host.worldEdits.laying.loops(T.id, T.row), y2 = P.placeCopy(T.row, [50, 10, -10], 1); await tick(); return n === 4 && loops && of(y2).length === 4 && file().prefabs[T.row].pieces.length === 2 ? true : { n, loops, f: file().prefabs[T.row] };
  });
  await run('that one opened: the inner copy and its pieces are rows, and the inner one moved takes its pieces along', async () => {
    const { P, S, E, tick, of, file } = T; P.openCopy(T.yard, false); await tick(); const inner = Object.keys(E()).find((i) => i.startsWith('copy:') && i.includes('~')), kids = Object.values(E()).filter((e) => e.parentId === inner).length, before = of(T.yard).filter((r) => r.id.split('~').length === 3).map((r) => r.x);
    S().pushHistory('Move'); S().updateEntity(inner, { position: [E()[inner].position[0] + 5, E()[inner].position[1], E()[inner].position[2]] }); await tick(); const after = of(T.yard).filter((r) => r.id.split('~').length === 3).map((r) => r.x), c = file().copies.find((x) => `copy:${x.id}` === T.yard);
    P.closeCopy(); await tick(); return kids === 3 && after.every((x, i) => Math.abs(x - before[i] - 5) < 0.03) && Object.keys(c.changes).length === 1 ? true : { kids, before, after, c };
  });
  await run('a variant follows its base', async () => {
    const { P, S, E, tick, of } = T; T.v = P.makeVariant(E()[T.two]); await tick(); P.openCopy(T.copy, true); await tick(); const id = Object.keys(E()).find((i) => i.includes('~') && E()[i].data.assetId === 'accra/umbrella#0'); S().pushHistory('Scale'); S().updateEntity(id, { scale: [1.5, 1.5, 1.5] }); await tick(); P.closeCopy(); await tick();
    const l = of(T.two); return l.find((r) => r.asset === 'accra/umbrella#0')?.scale[0] === 1.5 ? true : { l, v: P.mastersOf()[T.v] };
  });
  await run('a copy detached is plain things where they stood', async () => {
    const { P, S, E, tick, of, all, file } = T, was = of(T.copy).map((r) => [r.asset, r.x, r.y]); P.detach([T.copy]); await tick(); const f = file(); return f.assets?.length === 3 && was.every(([m, x, y]) => f.assets.some((r) => r.asset === m && Math.abs(r.x - x) < 0.02 && Math.abs(r.y - y) < 0.02)) && !E()[T.copy] ? true : { was, f: f.assets };
  });
  await run('the file read again lays the same world out', async () => {
    const { L, file, all } = T, w = file(); await L.unpacked(w); const s = (l) => JSON.stringify([...l].map((r) => [r.id, r.asset, r.x, r.y, r.dz, r.scale]).sort()); return s(w.assets) === s(all('assets')) ? true : [w.assets.length, all('assets').length];
  });
  await shot('4-within');
  await run('a shake of one\'s own: made, set, picked by name, given to an event, kept in the file, and the plain one still there', async () => {
    const M = await import(mine('/src/editor/modules/shakes.tsx')), { shaking } = await import(mine('/src/camera/shake.ts')), { S, E, file, tick } = T, cam = window.__accra.editor.host.camera;
    const wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), turned = async (s) => { const q = cam.quaternion.clone(); let most = 0; for (let t = 0; t < s; t += 0.016) { await new Promise((r) => requestAnimationFrame(r)); most = Math.max(most, cam.quaternion.angleTo(q)); } return most; };
    const a = M.addShake(undefined, 'Quake'), b = M.addShake(undefined, 'Quake'); await tick(); const k = structuredClone(E().shakes.data.kinds), names = Object.values(k).map((x) => x.name); k[a].lasts = 3; k[a].side = 6; k[b].lasts = 0.2; S().updateEntity('shakes', { data: { ...E().shakes.data, kinds: k, on: { blast: 'none' } } }); await tick();
    const start = cam.quaternion.clone(); shaking.kick(1, 'Quake'); await wait(0.2); const big = await turned(0.6); await wait(3); const back = cam.quaternion.angleTo(start), l0 = shaking.level; shaking.add(1, 0, 15, 'blast'); const none = shaking.level; shaking.kick(1); await wait(0.05); const plain = shaking.level; await wait(1.2); const over = shaking.level;
    return names.join() === 'Quake,Quake 2' && file().shakes.kinds[a].lasts === 3 && file().shakes.on.blast === 'none' && big > 0.02 && back < 1e-4 && l0 === 0 && none === 0 && plain > 0.5 && over === 0 ? true : { names, big, back, l0, none, plain, over, f: file().shakes };
  });
  await page.evaluate(() => T.S().select(['shakes'])); await shot('6-shakes');
  const t = await page.evaluate(async (n) => {
    const { P, S, tick, all, file, useEditor } = T, rows = []; for (let i = 0; i < n; i++) rows.push(P.copyRow({ id: `m${i}`, prefab: T.id, x: (i % 25) * 6 - 75, y: 40 + Math.floor(i / 25) * 6, dz: 0, g: 10, turn: i, size: 1 }));
    await tick(); let t0 = performance.now(); S().addEntities(rows, [], 'Many'); await new Promise((r) => queueMicrotask(r)); P.settle(); const add = performance.now() - t0; await tick();
    const a = S().entities['copy:m0']; t0 = performance.now(); S().updateEntity('copy:m0', { position: [a.position[0] + 1, a.position[1], a.position[2]] }); P.settle(); const one = performance.now() - t0; await tick();
    P.openCopy('copy:m0', true); await tick(); const id = Object.keys(S().entities).find((i) => i.includes('~')), e = S().entities[id]; t0 = performance.now(); S().updateEntity(id, { position: [e.position[0] + 0.5, e.position[1], e.position[2]] }); P.settle(); const every = performance.now() - t0; P.closeCopy(); await tick();
    return { add, one, every, pieces: all('assets').length, bytes: JSON.stringify(file()).length, full: JSON.stringify(window.__accra.editor.host.worldEdits.data).length };
  }, MANY);
  console.log(`     ${MANY} copies: placed in ${t.add.toFixed(1)} ms, one moved ${t.one.toFixed(1)} ms, the prefab changed for all ${t.every.toFixed(1)} ms; ${t.pieces} pieces; the file ${(t.bytes / 1024).toFixed(0)} KB, laid out ${(t.full / 1024).toFixed(0)} KB`);
  await shot('5-many');
} finally { await browser.close(); }
console.log(bad ? `${bad} failed` : 'all held'); process.exit(bad ? 1 : 0);
