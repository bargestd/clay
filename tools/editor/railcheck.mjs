// The railway in the world editor (src/editor/modules/rail.tsx), used as he uses it, by mouse and keys, on the real GPU:
//   rows     the city's two lines, its crossings and its stops are rows; the city's course cannot be moved, its line not taken out
//   place    a station, a signal and a crossing with a road put down by a click beside the track: on their line, on the side clicked; the ground, plants and roads made again
//   pick     a click on the station picks its row; dragged along (the gizmo's write), it comes back onto its line; Undo puts it back
//   draw     a line drawn with four clicks, a node dragged, a thing on it; deleted, what stands by it goes too; one Undo brings back both
//   city     a crossing of the city's deleted is hidden in the document, undone it is as it was
// At the end all is undone and the document is as it was loaded. Nothing is saved: a write to the world file is refused here. Pictures into docs/screens/<out>/ (out of git).
//   node tools/editor/railcheck.mjs [--base=http://127.0.0.1:5271/] [--out=editor-rail] [--q=high]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; })), base = args.base ?? 'http://127.0.0.1:5271/', out = join(ROOT, 'docs/screens', args.out ?? 'editor-rail');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser(), errors = [], fail = []; let saves = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  await page.route('**/__world**', (r) => { if (r.request().method() === 'GET') return r.continue(); saves++; return r.abort(); });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errors.push(String(e.stack ?? e).slice(0, 500)));
  await page.goto(`${base}?q=${args.q ?? 'high'}&loading=0&qset=sounds:0,engineVoices:0,sfxVoices:0&fresh=1`);
  await page.waitForFunction(() => window.__accra?.editor && window.__accra.rail, null, { timeout: 120000, polling: 250 });
  const S = (f, a) => page.evaluate(f, a), wait = (ms) => page.waitForTimeout(ms), shot = async (n) => { await page.screenshot({ path: join(out, n + '.jpg'), type: 'jpeg', quality: 88 }); };
  const look = async (x, y, up, hd, p) => { await S(([x, y, up, hd, p]) => __accra.look(x, y, up, hd, p), [x, y, up, hd, p]); await S(() => __accra.idle(20000)); await wait(500); };
  const LINE = 'city-tema-afienya', at = (s, off = 0) => S(([l, s, off]) => { const a = __accra.rail.laid.at(l, s); return [a[0] + off * Math.sin(a[2]), a[1] - off * Math.cos(a[2])]; }, [LINE, s, off]);
  const click = async (p, up = 0.3, opt) => { const q = await S(([x, y, up]) => { const h = __accra.editor.host, c = h.camera; c.updateMatrixWorld(); const m = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements, mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]), v = mul(P, mul(m, [x, h.terrain.heightAt(x, y) + up, -y, 1])), r = h.renderer.domElement.getBoundingClientRect(); return [r.left + (v[0] / v[3] + 1) / 2 * r.width, r.top + (1 - v[1] / v[3]) / 2 * r.height]; }, [p[0], p[1], up]); if (opt === 'at') return q; await page.mouse.move(q[0], q[1]); await wait(60); await page.mouse.click(q[0], q[1]); await wait(250); return q; };
  const tool = (t, set) => S(async ([t, set]) => { if (set) (await import('/src/editor/tools.ts')).useTools.setState(set); __accra.editor.store.getState().setTool(t); }, [t, set]);
  const sel = () => S(() => { const s = __accra.editor.store.getState(), e = s.entities[s.selectedIds[0]]; return e ? { id: e.id, name: e.name, kind: e.kind, x: e.position[0], y: -e.position[2], data: e.data, n: s.selectedIds.length } : null; });
  const doc = () => S(() => JSON.stringify({ ...__accra.rail.book.save() })), undo = async (n = 1) => { for (let i = 0; i < n; i++) { await S(() => __accra.editor.store.getState().undo()); await wait(120); } }, status = () => S(() => __accra.editor.store.getState().status);
  await look(24893, 17800, 60, 0, -50); await page.keyboard.press('KeyT'); await wait(2500);
  const first = await doc(), rows = await S(() => { const o = {}; for (const e of Object.values(__accra.editor.store.getState().entities)) if (e.kind.startsWith('rail')) o[e.kind] = (o[e.kind] ?? 0) + 1; return o; });
  check(rows.railline >= 2 && rows.railcrossing >= 50 && rows.railthing >= 10, `rows: ${JSON.stringify(rows)}`);
  // ---- place
  const mid = await at(17500), a0 = (await S(([l]) => __accra.rail.laid.at(l, 17500)[2], [LINE])); await look(mid[0] + 30, mid[1] - 110, 75, 345, -34);
  await tool('place.rail', { railKind: 'station' }); await click(await at(17500, -9)); await wait(1200); let e = await sel(); await wait(2500); await shot('station');
  check(e?.kind === 'railthing' && e.data.what === 'station' && e.data.side === 'left' && e.data.line === LINE, `station put down: ${JSON.stringify(e)?.slice(0, 260)}`);
  const off = await S(([l, x, y]) => __accra.rail.laid.near(l, [x, y]), [LINE, e.x, e.y]); check(Math.abs(off[1]) < 0.05 && Math.abs(off[0] - 17500) < 3, `on its line at ${off.map((v) => v.toFixed(2))}`);
  await S(() => { const t0 = performance.now(); return new Promise((r) => { const f = () => (__accra.rail.stations.first?.ready || performance.now() - t0 > 20000 ? r(0) : setTimeout(f, 200)); f(); }); }); check(await S(() => __accra.rail.stations.first?.ready === true && (__accra.rail.made?.clear?.length ?? 0) > 0), 'the station is built and its plot kept clear'); await S(() => __accra.idle(15000)); await wait(800); await shot('station-built');
  // ---- pick, move
  await tool('select'); await S(() => __accra.editor.store.getState().select([], false)); await click(await at(17500, -24), 7.5); let p = await sel(); check(p?.id === e.id, `a click on its roof picks it (${p?.id ?? 'nothing'}, ${p?.name})`);
  await S((id) => { const s = __accra.editor.store.getState(), q = s.entities[id].position; s.pushHistory('Move'); s.updateEntity(id, { position: [q[0] + 6, q[1], q[2] - 30] }); }, e.id); await wait(300);
  const m = await S(([l, id]) => { const q = __accra.editor.store.getState().entities[id].position; return __accra.rail.laid.near(l, [q[0], -q[2]]); }, [LINE, e.id]); check(Math.abs(m[1]) < 0.05 && Math.abs(m[0] - 17530) < 4, `moved 30 m along, back on its line: ${m.map((v) => v.toFixed(1))}`);
  await undo(); const u = await S(([id]) => __accra.rail.book.get(id)?.at, [e.id]); check(u && Math.hypot(u[0] - e.x, u[1] - e.y) < 0.05, 'Undo puts it back, in the document too');
  // ---- crossing with a road, a signal
  await look(mid[0] + 25, mid[1] - 210, 45, 345, -28); await tool('place.rail', { railKind: 'crossing' }); await click(await at(17380)); await wait(300); const c = await sel(); check(c?.kind === 'railcrossing', `crossing put down (${c?.name}, ${await status()})`);
  await S((id) => { const s = __accra.editor.store.getState(); s.pushHistory('Road'); s.updateEntity(id, { data: { ...s.entities[id].data, road_m: 40 } }); }, c.id); await wait(600); check(await S(() => __accra.rail.made.roads?.surfaces.length === 1 && __accra.rail.made.crossings.length === 1), 'its table and its road are in what the workers read');
  await tool('place.rail', { railKind: 'signal' }); await click(await at(17410, 3)); const g = await sel(); check(g?.data.what === 'signal' && g.data.side === 'right', `signal on the right (${g?.data.side})`); await wait(1500); await S(() => __accra.idle(20000)); await wait(1500); await shot('crossing');
  // ---- draw
  const P = [[mid[0] - 60, mid[1] - 150], [mid[0] - 50, mid[1] - 110], [mid[0] - 80, mid[1] - 60], [mid[0] - 70, mid[1] - 10]]; await look(mid[0] - 65, mid[1] - 175, 80, 0, -48); await tool('rail.draw', { railTrack: 'new' }); for (const q of P) await click(q, 0); await page.keyboard.press('Enter'); await wait(500); const l = await sel(); check(l?.kind === 'railline' && l.data.local.length === 4, `line drawn: ${l?.name}, ${l?.data.local?.length} nodes`);
  await tool('select'); await wait(400); const from = await click(P[1], 0, 'at'), to = await click([P[1][0] + 10, P[1][1]], 0, 'at'); await page.mouse.move(from[0], from[1]); await wait(80); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await wait(25); } await page.mouse.up(); await wait(500);
  const n1 = l && await S((id) => __accra.rail.book.get(id)?.pts[1], l.id); check(n1 && Math.abs(n1[0] - P[1][0] - 10) < 1.5, `node dragged 10 m: ${n1 && (n1[0] - P[1][0]).toFixed(1)}`); await wait(1500); await S(() => __accra.idle(15000)); await wait(1000); await shot('line');
  await tool('place.rail', { railKind: 'platform' }); await click([P[2][0] + 6, P[2][1]], 0); const f = await sel(); check(f?.data.line === l?.id, 'a platform by the new line is on it'); await tool('select'); await S((id) => { const s = __accra.editor.store.getState(); s.select([id], false); s.removeEntities([id]); }, l.id); await wait(300);
  check(await S(([a, b]) => { const s = __accra.editor.store.getState().entities; return !s[a] && !s[b] && !__accra.rail.book.get(b); }, [l.id, f.id]), 'the line deleted takes its platform with it'); await undo(); check(await S(([a, b]) => { const s = __accra.editor.store.getState().entities; return !!s[a] && !!s[b] && __accra.rail.book.get(b)?.line === a; }, [l.id, f.id]), 'one Undo brings back both');
  // ---- the city's own
  const x = 'rail:city-x62', L2 = `rail:${LINE}`, has = await S((x) => !!__accra.editor.store.getState().entities[x], x); check(has, 'the city crossing has a row'); await S((x) => __accra.editor.store.getState().removeEntities([x]), x); await wait(200); check(await S(() => __accra.rail.book.get('city-x62').hidden === true), 'deleted, it is left out'); await undo(); check(await S(() => __accra.rail.book.get('city-x62').hidden === false), 'undone, it is there');
  await S((x) => __accra.editor.store.getState().removeEntities([x]), L2); await wait(200); check(await S((x) => !!__accra.editor.store.getState().entities[x] && !!__accra.rail.book.lines.find((l) => l.city), L2), `the city's line stays (${await status()})`);
  for (let i = 0; i < 40 && (await S(() => __accra.editor.store.getState().past?.length ?? 1)) && (await doc()) !== first; i++) await undo(); check((await doc()) === first, 'all undone, the document is as it was'); if ((await doc()) !== first) console.log(await doc());
  check(saves === 0, `nothing saved (${saves})`);
} catch (e) { fail.push(String(e)); console.log(String(e.stack ?? e).slice(0, 900)); }
console.log(errors.slice(0, 8).join('\n')); console.log(fail.length ? `${fail.length} FAILED` : 'all passed'); await browser.close(); process.exit(fail.length ? 1 : 0);
