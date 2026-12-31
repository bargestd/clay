// The city's kerbs, street furniture, traffic lights, junction boards and gates edited in the editor (Kobina, 24 Oct
// 2026: src/editor/modules/kerbs.tsx, furniture.tsx, gates.tsx), checked on the real GPU against a dev server by clicks
// as he would make them, round a junction in Osu: each picked with a click on what is drawn, taken out with Delete (its
// edit written, and the junction off when its lights are all gone), brought back with undo; a street light moved; a
// kerb's stretch deleted from the context menu; a kerb drawn and a gate placed in a wall with their tools. Screenshots
// of each selection. Nothing is saved.
//   node tools/streetedit/editcheck.mjs [--base=http://127.0.0.1:5193/] [--out=<dir>] [--only=kerb,lamp,head,board,gate,place]
import { mkdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/street-edit');
const only = args.only ? args.only.split(',') : null;
const want = (k) => !only || only.includes(k);
await mkdir(out, { recursive: true });
/** round Danquah Circle, Osu (a signalled junction with kerbs, street lights, boards and compounds about it) */
const J = [args.x ? Number(args.x) : 4209.8, args.y ? Number(args.y) : -5449.5];
const browser = await launchGpuBrowser();
const errors = [];
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  /** the camera `h` m over the ground at (x, y), looking at the point `tz` m over the ground at (tx, ty) */
  const look = async (x, y, h, tx, ty, tz) => {
    const hd = (Math.atan2(tx - x, ty - y) * 180) / Math.PI, [g, gt] = await page.evaluate(([a, b, c, d]) => [window.__accra.groundAt(a, b), window.__accra.groundAt(c, d)], [x, y, tx, ty]);
    const p = (Math.atan2(gt + tz - (g + h), Math.hypot(tx - x, ty - y)) * 180) / Math.PI;
    await page.evaluate(([a, b, c, d, e]) => window.__accra.look(a, b, c, d, e), [x, y, h, hd, p]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(1200);
  };
  await look(J[0], J[1] - 34, 30, J[0], J[1], 0);
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(2500);
  await look(J[0], J[1] - 34, 30, J[0], J[1], 0);
  await page.waitForFunction(() => window.__accra.life?.ready, null, { timeout: 120000, polling: 500 }).catch(() => console.log('(street life not ready)'));
  /** a point (local x, y, height over the ground there) on the screen */
  const screen = (x, y, dz = 0) => page.evaluate(async ([x, y, dz]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y) + dz, -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, [x, y, dz]);
  const selected = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; return e ? { id: e.id, kind: e.kind, name: e.name, data: e.data } : null; });
  const tool = (t) => page.evaluate((t) => window.__accra.editor.store.getState().setTool(t), t);
  const del = (id) => page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), id);
  const undo = () => page.evaluate(() => window.__accra.editor.store.getState().undo());
  const edits = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__accra.editor.host.worldEdits.data)));
  const keyOf = (x, y) => page.evaluate(([x, y]) => { const f = window.__accra.editor.host.frame; return `${Math.floor((x - f.detail[0]) / f.chunk)},${Math.floor((y - f.detail[1]) / f.chunk)}`; }, [x, y]);
  const bits = (key) => page.evaluate(async (key) => {
    const { blockRoadBits } = await import('/src/editor/blockData.ts');
    const b = await blockRoadBits(key);
    return b ? { kn: b.kn, kIdx: [...b.kIdx], kPts: [...b.kPts], kAt: [...b.kAt], fn: b.fn, fType: [...b.fType], fX: [...b.fX], fY: [...b.fY] } : null;
  }, key);
  const shot = (name) => page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });
  const click = async (x, y, dz) => { const [sx, sy] = await screen(x, y, dz); await page.mouse.click(sx, sy); await page.waitForTimeout(700); };
  // (the city file has edits of its own: what is new since the page opened)
  const start = await edits(), ids = (e, what) => Object.values(e.blocks).flatMap((b) => b[what]?.added ?? []), fresh = (e, what) => { const was = new Set(ids(start, what).map((a) => a.id)); return ids(e, what).filter((a) => !was.has(a.id)); };
  const heads = (e) => JSON.stringify(Object.entries(e.heads ?? {}).sort());
  const key0 = await keyOf(J[0], J[1]);
  const b0 = await bits(key0);
  check(!!b0 && b0.kn > 0 && b0.fn > 0, `block ${key0}: ${b0?.kn} kerbs, ${b0?.fn} pieces of furniture read`);

  // ---- a kerb: picked, deleted, undone; a stretch deleted from the context menu
  if (want('kerb') && b0) {
    // (a kerb at least 20 m long near the junction: the middle of its longest segment)
    let best = null;
    for (let k = 0; k < b0.kn; k++) for (let i = b0.kAt[k]; i + 3 < b0.kAt[k + 1]; i += 2) {
      const ax = b0.kPts[i], ay = b0.kPts[i + 1], bx = b0.kPts[i + 2], by = b0.kPts[i + 3], l = Math.hypot(bx - ax, by - ay), d = Math.hypot((ax + bx) / 2 - J[0], (ay + by) / 2 - J[1]);
      if (l > 12 && d < 120 && (!best || d < best.d)) best = { j: b0.kIdx[k], x: (ax + bx) / 2, y: (ay + by) / 2, ax, ay, bx, by, d };
    }
    if (best) {
      const nx = -(best.by - best.ay), ny = best.bx - best.ax, nl = Math.hypot(nx, ny);
      await look(best.x + (nx / nl) * 9, best.y + (ny / nl) * 9, 9, best.x, best.y, 0);
      await tool('select');
      await click(best.x, best.y, 0.17);
      const s = await selected();
      check(s?.kind === 'kerb', `a click on a kerb picked it (${s?.id})`);
      await shot('1-kerb-picked');
      if (s?.kind === 'kerb') {
        await del(s.id);
        await page.waitForTimeout(800);
        const e = await edits();
        check(e.blocks[key0]?.kerbs?.edits?.[best.j]?.hidden === true, 'Delete: the kerb taken out (its edit written)');
        await page.evaluate(() => window.__accra.idle(60000));
        await shot('2-kerb-deleted');
        await undo();
        await page.waitForTimeout(800);
        const e2 = await edits();
        check(!e2.blocks[key0]?.kerbs?.edits?.[best.j], 'undo: back as it was');
        // a node added on each side of its middle, then the stretch between them deleted from the context menu
        // (picked with a click, as he would)
        await click(best.x, best.y, 0.17);
        const before = (await selected()).data.local.length;
        if (args.debug) await page.evaluate(async () => {
          const { accraModules } = await import('/src/editor/accra.ts');
          for (const m of accraModules()) if (m.doubleClickAt) { const f = m.doubleClickAt.bind(m); m.doubleClickAt = (p) => { const r = f(p); if (m.id === 'kerbs' || r) console.error('DBG dbl ' + m.id + ' ' + r + ' at ' + p.pointer.x.toFixed(0) + ',' + p.pointer.y.toFixed(0)); return r; }; }
        });
        for (const f of [0.4, 0.6]) {
          const [sx, sy] = await screen(best.ax + (best.bx - best.ax) * f, best.ay + (best.by - best.ay) * f, 0.05);
          if (args.debug) console.log(`  double-click at ${sx.toFixed(0)},${sy.toFixed(0)}`);
          await page.mouse.dblclick(sx, sy);
          await page.waitForTimeout(900);
          const now = await selected();
          console.log(`  after a double-click at ${f}: ${now?.id} with ${now?.data?.local?.length} nodes`);
        }
        const mid = (await selected()).data.local.length;
        check(mid === before + 2, `two nodes added by double-clicks (${before} -> ${mid})`);
        const [sx, sy] = await screen(best.x, best.y, 0.05);
        await page.mouse.click(sx, sy, { button: 'right' });
        await page.waitForTimeout(600);
        const item = page.getByText('Delete this stretch', { exact: true });
        if (await item.count()) {
          await item.first().click();
          await page.waitForTimeout(900);
          const e3 = await edits(), drawn = fresh(e3, 'kerbs'), cut = drawn[0];
          // (the city's kerb out, and one drawn in its place with every node and a gap where the stretch was: src/editor/paths.ts)
          check(drawn.length === 1 && cut.pts.length === mid && cut.gaps?.length === 1 && e3.blocks[key0]?.kerbs?.edits?.[best.j]?.hidden === true, `the stretch deleted: one kerb of ${cut?.pts?.length} nodes in its place, gaps ${JSON.stringify(cut?.gaps)}, the city's ${JSON.stringify(e3.blocks[key0]?.kerbs?.edits?.[best.j])}`);
          await page.evaluate(() => window.__accra.idle(60000));
          await shot('3-kerb-stretch');
          await undo();
          await page.waitForTimeout(500);
          const e4 = await edits();
          check(!fresh(e4, 'kerbs').length && e4.blocks[key0]?.kerbs?.edits?.[best.j]?.pts?.length === mid, 'undo: the kerb whole again');
        } else check(false, 'the context menu offers Delete this stretch');
        await page.keyboard.press('Escape');
      }
    } else check(false, 'a kerb near the junction');
  }

  // ---- a street light: picked, moved, deleted, undone
  if (want('lamp') && b0) {
    let j = -1, bd = Infinity;
    for (let k = 0; k < b0.fn; k++) if (b0.fType[k] <= 2) { const d = Math.hypot(b0.fX[k] - J[0], b0.fY[k] - J[1]); if (d < bd) { bd = d; j = k; } }
    if (j >= 0) {
      // (from out over the road its arm reaches: a camera beside it may stand inside a house, which the picker sees)
      const x = b0.fX[j], y = b0.fY[j];
      const head = await page.evaluate(([x, y]) => window.__accra.editor.host.streetBits.props.drawnAt(x, y, 0.5, (t) => t <= 2)?.head ?? 0, [x, y]);
      const fx = Math.sin(head), fy = Math.cos(head);
      await look(x + fx * 10 + fy * 4, y + fy * 10 - fx * 4, 3, x, y, 5);
      await tool('select');
      await click(x, y, 5);
      const s = await selected();
      check(s?.kind === 'furniture' && s.data.src === 'road' && s.data.type <= 2, `a click on a street light picked it (${s?.id}, ${s?.name})`);
      await shot('4-lamp-picked');
      if (s?.kind === 'furniture') {
        await page.evaluate((id) => { const st = window.__accra.editor.store.getState(), e = st.entities[id]; st.pushHistory('Move'); st.updateEntity(id, { position: [e.position[0] + 2, e.position[1], e.position[2]] }); }, s.id);
        await page.waitForTimeout(800);
        const e = await edits(), fe = e.blocks[key0]?.furniture?.[j];
        check(fe && Math.abs(fe.x - (x + 2)) < 0.05, `moved 2 m east: its edit says where (${JSON.stringify(fe)})`);
        await page.evaluate(() => window.__accra.idle(60000));
        await page.waitForTimeout(800);
        await shot('5-lamp-moved');
        await del(s.id);
        await page.waitForTimeout(600);
        check((await edits()).blocks[key0]?.furniture?.[j]?.hidden === true, 'Delete: the street light taken out');
        await undo(); await undo();
        await page.waitForTimeout(600);
        check(!(await edits()).blocks[key0]?.furniture?.[j], 'undo twice: back as it was');
      }
    } else check(false, 'a street light near the junction');
  }

  // ---- a traffic light of the city: picked, deleted (the junction off), undone
  if (want('head')) {
    const site = await page.evaluate(([x, y]) => {
      const s = window.__accra.traffic.signals.sites;
      let best = null, bd = Infinity;
      s.forEach((t, i) => { if (t.placed || t.dead || !t.heads.length) return; const d = Math.hypot(t.x - x, t.y - y); if (d < bd) { bd = d; best = { i, id: t.id, x: t.x, y: t.y, h: t.heads.map((h) => [h.x, h.y, h.mast]) }; } });
      return best;
    }, J);
    if (site) {
      const [hx, hy, mast] = site.h[0];
      await look(hx - 10, hy - 10, 3, hx, hy, mast ? 5 : 2.5);
      await tool('select');
      await click(hx, hy, mast ? 4 : 2);
      const s = await selected();
      check(s?.kind === 'furniture' && s.data.src === 'head', `a click on a traffic light picked it (${s?.id}, ${s?.name})`);
      await shot('6-head-picked');
      if (s?.kind === 'furniture') {
        await del(s.id);
        await page.waitForTimeout(800);
        const e = await edits();
        check(Object.keys(e.heads ?? {}).length > Object.keys(start.heads ?? {}).length, `Delete: its heads taken out (${Object.keys(start.heads ?? {}).length} -> ${Object.keys(e.heads ?? {}).length} edits)`);
        await undo();
        await page.waitForTimeout(600);
        check(heads(await edits()) === heads(start), 'undo: back');
        // every pole of the junction taken out: the junction signals nothing
        const ids = await page.evaluate((si) => {
          const h = window.__accra.editor.host, he = h.streetBits.heads(), o = he.original(si);
          return o.map((_, k) => k);
        }, site.i);
        await page.evaluate(([sid, ids]) => {
          const h = window.__accra.editor.host;
          for (const k of ids) h.worldEdits.put('heads', `${sid}:${k}`, { hidden: true });
          h.streetBits.heads().apply(h.worldEdits.data.heads);
        }, [site.id, ids]);
        await page.waitForTimeout(1500);
        const off = await page.evaluate((si) => !!window.__accra.traffic.signals.sites[si].off, site.i);
        check(off, 'all its lights out: the junction off');
        await page.evaluate((was) => { const h = window.__accra.editor.host; h.worldEdits.set('heads', Object.keys(was).length ? was : undefined); h.streetBits.heads().apply(was); }, start.heads ?? {});
        await page.waitForTimeout(800);
        check(!(await page.evaluate((si) => !!window.__accra.traffic.signals.sites[si].off, site.i)), 'lights back: the junction signals again');
      }
    } else check(false, 'a signalled junction near');
  }

  // ---- a junction board
  if (want('board')) {
    const board = await page.evaluate(async ([x, y]) => {
      const h = window.__accra.editor.host, { junctionSigns } = await import('/src/render/signs/roadside.ts');
      const list = junctionSigns(h.streetBits.signals().sites, h.places, (a, b) => h.terrain.heightAt(a, b));
      let best = null, bd = Infinity;
      for (const r of list) { const d = Math.hypot(r.x - x, r.y - y); if (d < bd) { bd = d; best = { key: r.key, x: r.x, y: r.y, shape: r.shape }; } }
      return best;
    }, J);
    if (board) {
      await look(board.x - 8, board.y - 8, 2, board.x, board.y, 2.5);
      await tool('select');
      await click(board.x, board.y, board.shape === 2 ? 2.1 : 2.6);
      const s = await selected();
      check(s?.kind === 'furniture' && s.data.src === 'board', `a click on a junction board picked it (${s?.id}, ${s?.name})`);
      await shot('7-board-picked');
      if (s?.kind === 'furniture') {
        await del(s.id);
        await page.waitForTimeout(600);
        check((await edits()).boards?.[board.key]?.hidden === true, 'Delete: the board taken out');
        await undo();
        await page.waitForTimeout(500);
      }
    } else check(false, 'a junction board near');
  }

  // ---- a gate of the city: picked, deleted (its gap walled up), undone
  if (want('gate')) {
    const gate = await page.evaluate(([x, y]) => {
      let best = null, bd = Infinity;
      window.__accra.gates?.each((ck, r) => { for (let i = 0; i < r.length; i += 12) { if (r[i + 10] < 0) continue; const d = Math.hypot(r[i] - x, r[i + 1] - y); if (d < bd) { bd = d; best = { x: r[i], y: r[i + 1], face: r[i + 3], id: r[i + 10], ck }; } } });
      return best;
    }, J);
    if (gate) {
      const fx = Math.sin(gate.face), fy = Math.cos(gate.face);
      await look(gate.x + fx * 7 + fy * 2, gate.y + fy * 7 - fx * 2, 1.7, gate.x, gate.y, 1.1);
      await tool('select');
      await click(gate.x, gate.y, 1.1);
      const s = await selected();
      check(s?.kind === 'gate', `a click on a gate picked it (${s?.id}, ${s?.name})`);
      await shot('8-gate-picked');
      if (s?.kind === 'gate') {
        const key = s.data.block;
        await del(s.id);
        await page.waitForTimeout(900);
        check((await edits()).blocks[key]?.gates?.edits?.[gate.id]?.hidden === true, 'Delete: the gate taken out');
        await page.evaluate(() => window.__accra.idle(60000));
        await page.waitForTimeout(1500);
        await shot('9-gate-deleted');
        await undo();
        await page.waitForTimeout(800);
      }
    } else check(false, 'a city gate near');
  }

  // ---- the tools: a gate placed in a wall, a kerb drawn
  if (want('place') && b0) {
    const wall = await page.evaluate(async (key) => {
      const { blockWalls } = await import('/src/editor/blockData.ts');
      const d = await blockWalls(key);
      if (!d) return null;
      for (let i = 0; i < d.n; i++) for (let k = d.at[i]; k + 3 < d.at[i + 1]; k += 2) {
        const l = Math.hypot(d.pts[k + 2] - d.pts[k], d.pts[k + 3] - d.pts[k + 1]);
        if (l > 10) return { x: (d.pts[k] + d.pts[k + 2]) / 2, y: (d.pts[k + 1] + d.pts[k + 3]) / 2 };
      }
      return null;
    }, key0);
    if (wall) {
      await look(wall.x - 8, wall.y - 8, 6, wall.x, wall.y, 0);
      await tool('place.gate');
      await click(wall.x, wall.y, 1);
      const s = await selected();
      check(s?.kind === 'gate' && s.data.placed, `the Gate tool placed one (${s?.id})`);
      const e = await edits(), added = fresh(e, 'gates');
      check(added.length === 1, `world.json has it (${JSON.stringify(added[0])})`);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1500);
      await shot('10-gate-placed');
      await undo();
      await page.waitForTimeout(500);
    } else check(false, 'a wall near');
    await tool('kerb.draw');
    const [ax, ay] = [J[0] + 30, J[1] - 30];
    await look(ax - 6, ay - 18, 14, ax, ay, 0);
    await click(ax, ay, 0);
    await click(ax + 8, ay + 1, 0);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(800);
    const e = await edits(), added = fresh(e, 'kerbs');
    check(added.length === 1 && added[0].pts.length === 2, `Draw Kerb laid one (${JSON.stringify(added[0])})`);
    await page.evaluate(() => window.__accra.idle(60000));
    await shot('11-kerb-drawn');
  }
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors', fail ? `, ${fail} FAILED` : ', all passed');
