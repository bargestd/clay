// Picking several things and a path in parts (Kobina, 6 Nov 2026), checked on the real GPU against a dev server, the
// way he works: clicks, Ctrl or Cmd-clicks, Shift-clicks and the right-click menus in the view.
//   select   two city kerbs: a Shift-click picks the second alone (Shift never adds); Ctrl or Cmd-click adds it, and
//            both paths are drawn (src/editor/interaction.ts `many`); Ctrl or Cmd-click again takes it out; a click on
//            nothing with Ctrl or Cmd keeps the selection
//   nodes    on one kerb: a click picks a node, Ctrl or Cmd-click adds another, Shift-click picks the run from it
//   break    "Break apart here" on a city kerb's node: still one kerb (a drawn one in the city's place, the city's
//            deleted, its edit `hidden` alone), its line in two parts, the node now two ends a little apart; the
//            worker's clipping builds it as two pieces, none over the gap
//   join     the two ends picked (a click and a Ctrl or Cmd-click), a right-click in the gap, "Join": one run again, the
//            node where it was (a wall's joined with the J key, a drain's from a node's menu)
//   stretch  "Delete this stretch" on an inner run: a gap there, still one kerb
//   away     broken apart at two picked nodes (three parts), the middle part's ends picked, "Break away this part": a
//            kerb of its own (selected), the first keeps the other two parts
//   walls, drains   a city wall's and a city road drain's node broken apart, then joined
//   ends     a copy of Kobina's compound wall (wall_mw4dityi_7, block 44,6, as saved at 02:50 6 Nov 2026; drawn 150 m north
//            of it, so its points do not snap to his), its two ends 1.2 m apart:
//            "can't see join in the context menu when I select 2 disconnected but contiguous node[s]" and "pressing J did
//            nothing". Its two ends picked, right-click, Join: a loop (its start repeated at its end); one end alone,
//            right-click: "Join the wall's two ends (a loop)"; the two picked and J; Break apart at the loop's corner
//            opens it again
//   blocks   the Blocks tool: Ctrl or Cmd dragged picks a rectangle of blocks; Shift dragged picks none
//   history  a row made by a click is kept by the undo history (src/editor/shown.ts): a kerb drawn, a city wall clicked,
//            Cmd+Z: the wall not deleted; undone, a wall clicked, redone: not deleted; a block isolated after a kerb
//            drawn, Cmd+Z: none of its buildings deleted; the block let go of, Cmd+Z: its rows not back without it
// Each step is undone; at the end the edits are as they were loaded. Nothing is saved (a fresh browser profile).
// Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/partscheck.mjs [--base=http://localhost:5186/] [--out=editor-parts] [--only=select,nodes,...]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5186/';
const only = new Set((args.only ?? 'select,nodes,break,join,stretch,away,walls,drains,ends,blocks,history').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-parts');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high#@${args.at ?? '5.5560,-0.1820'},500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const sel = () => page.evaluate(() => window.__accra.editor.store.getState().selectedIds.slice());
  const status = () => page.evaluate(() => window.__accra.editor.store.getState().status ?? '');
  const edits = () => page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data));
  const picked = () => page.evaluate(async () => (await import('/src/editor/draw.ts')).pickedNodes());
  const toScreen = (x, y, h) => page.evaluate(([x, y, h]) => {
    const host = window.__accra.editor.host, cam = host.camera;
    cam.updateMatrixWorld();
    const v = [x, h, -y, 1], m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]);
    const c = mul(p, mul(m, v)), r = host.renderer.domElement.getBoundingClientRect();
    return [r.left + ((c[0] / c[3] + 1) / 2) * r.width, r.top + ((1 - c[1] / c[3]) / 2) * r.height];
  }, [x, y, h]);
  const ground = (x, y) => page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [x, y]);
  const onScreen = async (p) => toScreen(p[0], p[1], await ground(p[0], p[1]));
  const lookAt = async (x, y, hd, range, pitch) => {
    const r = (hd * Math.PI) / 180, down = (-pitch * Math.PI) / 180, back = range * Math.cos(down), up = range * Math.sin(down);
    await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
  };
  const undo = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(`${MOD}+KeyZ`); await page.waitForTimeout(700); } };
  const click = async (xy, mod) => { if (mod) await page.keyboard.down(mod); await page.mouse.click(xy[0], xy[1]); if (mod) await page.keyboard.up(mod); await page.waitForTimeout(600); };
  /** the view's menu at a point, and its item named like `name` clicked (false: no such item, or it is greyed) */
  const menuItem = async (xy, name) => {
    await page.mouse.click(xy[0], xy[1], { button: 'right' });
    await page.waitForTimeout(500);
    const item = page.getByRole('menuitem', { name }).first();
    if (!(await item.count())) { const all = await page.getByRole('menuitem').allInnerTexts(); console.log('  menu:', all.join(' | ')); await page.keyboard.press('Escape'); return false; }
    if (await item.isDisabled().catch(() => false) || (await item.getAttribute('aria-disabled')) === 'true') { console.log('  greyed:', await item.innerText(), await item.getAttribute('title')); await page.keyboard.press('Escape'); return false; }
    await item.click();
    await page.waitForTimeout(1200);
    return true;
  };
  /** rows made from city things without the pointer (their module's materialise, as a click's hit makes them), picked */
  const pickRows = (hits) => page.evaluate(async (hits) => {
    const { moduleFor } = await import('/src/editor/accra.ts');
    const s = window.__accra.editor.store.getState();
    for (const h of hits) if (!s.entities[h.entityId]) moduleFor(h.kind)?.materialise?.(h);
    window.__accra.editor.store.getState().select(hits.map((h) => h.entityId));
    return window.__accra.editor.store.getState().selectedIds.slice();
  }, hits);
  const blockEdit = (key, part, j) => page.evaluate(([key, part, j]) => window.__accra.editor.host.worldEdits.data.blocks[key]?.[part]?.edits?.[j] ?? null, [key, part, j]);
  const addedIn = (part, id) => page.evaluate(([part, id]) => {
    for (const [k, b] of Object.entries(window.__accra.editor.host.worldEdits.data.blocks)) { const r = b[part]?.added?.find((a) => a.id === id); if (r) return { key: k, r }; }
    return null;
  }, [part, id]);
  /** the line shown now (draw.ts's outline of the selected row): its points and gaps */
  const shown = () => page.evaluate(async () => {
    const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? ''];
    const o = e ? d.outlineOf(e) : null;
    return o ? { id: e.id, q: o.q.map((p) => [...p]), gaps: [...o.gaps] } : null;
  });
  const manyLine = () => page.evaluate(() => {
    const g = window.__accra.editor.host.overlay.getObjectByName('editor_selection_many');
    return { visible: !!g?.visible, segs: g?.children[0]?.geometry.instanceCount ?? 0 };
  });
  const startEdits = await edits();

  // lines round the camera: a kerb, a wall and a road drain with a few nodes far enough apart to click, and two kerbs
  const found = await page.evaluate(async () => {
    const { blockRoadBits, blockWalls } = await import('/src/editor/blockData.ts');
    const { blockAt } = await import('/src/editor/modules/blocks.tsx');
    const c = window.__accra.editor.host.camera.position, [i, j] = blockAt(c.x, -c.z).split(',').map(Number);
    const keys = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => `${i + a},${j + b}`);
    const lines = { kerb: [], drain: [], wall: [] };
    for (const k of keys) {
      const b = await blockRoadBits(k), w = await blockWalls(k);
      const take = (list, n, at, pts, idx) => { for (let q = 0; q < n; q++) { const p = []; for (let s = at[q]; s < at[q + 1]; s += 2) p.push([pts[s], pts[s + 1]]); list.push({ key: k, j: idx ? idx[q] : q, p }); } };
      if (b) { take(lines.kerb, b.kn, b.kAt, b.kPts, b.kIdx); take(lines.drain, b.dn, b.dAt, b.dPts, b.dIdx); }
      if (w) take(lines.wall, w.n, w.at, w.pts, null);
    }
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    // (n nodes in a row from node 1, every step between 3 and 25 m: room to click each)
    const roomy = (p, n) => { if (p.length < n + 2) return false; for (let s = 1; s < n + 1; s++) { const l = d(p[s], p[s + 1]); if (l < 3 || l > 25) return false; } return d(p[0], p[1]) >= 3; };
    const pick = (list, n) => list.filter((l) => roomy(l.p, n)).sort((a, b) => a.p.length - b.p.length)[0] ?? null;
    // two kerbs near each other (their nearest nodes within 30 m), each with a middle to click
    // (two near each other, each with a run of 8 m or more: clicked at its middle, clear of roofs and trees more often)
    const longest = (p) => { let best = 0; for (let s = 1; s < p.length; s++) if (d(p[s], p[s - 1]) > d(p[best + 1] ?? p[0], p[best])) best = s - 1; return best; };
    const pair = (list) => {
      let two = null;
      for (const a of list) for (const b of list) {
        if (a === b || a.p.length < 2 || b.p.length < 2) continue;
        const sa = longest(a.p), sb = longest(b.p);
        if (d(a.p[sa], a.p[sa + 1]) < 8 || d(b.p[sb], b.p[sb + 1]) < 8) continue;
        const ma = [(a.p[sa][0] + a.p[sa + 1][0]) / 2, (a.p[sa][1] + a.p[sa + 1][1]) / 2], mb = [(b.p[sb][0] + b.p[sb + 1][0]) / 2, (b.p[sb][1] + b.p[sb + 1][1]) / 2], g = d(ma, mb);
        if (g > 6 && g < 30 && (!two || g < two.g)) two = { a, b, g, ma, mb };
      }
      return two;
    };
    return { kerb: pick(lines.kerb, 4), wall: pick(lines.wall, 2), drain: pick(lines.drain, 2), two: pair(lines.kerb), twoWalls: pair(lines.wall) };
  });
  const K = found.kerb;
  check(!!K, K ? `a city kerb to work on: ${K.key}:${K.j}, ${K.p.length} nodes` : 'a city kerb with room between its nodes');
  const kid = K ? `kerb:${K.key}:${K.j}` : '';
  /** the kerb's row now: the city's, or the drawn one that took its place when it was broken apart */
  let kerbRow = kid;
  const view = async (L, n, range = 14) => {
    const a = L.p[n], b = L.p[n + 1], hd = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI + 90;
    await lookAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, hd, Math.max(range, d2(a, b) * 1.4), -62);
  };

  if (only.has('select') && found.two) {
    const { a, b } = found.two, ia = `kerb:${a.key}:${a.j}`, ib = `kerb:${b.key}:${b.j}`, pa = found.two.ma, pb = found.two.mb;
    const m = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
    await lookAt(m[0], m[1], 30, Math.max(22, d2(pa, pb) * 1.5), -60);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const sa = await toScreen(pa[0], pa[1], (await ground(...pa)) + 0.15), sb = await toScreen(pb[0], pb[1], (await ground(...pb)) + 0.15);
    await click(sa);
    check(JSON.stringify(await sel()) === JSON.stringify([ia]), `a click picks ${ia} (${(await sel()).join()}; status: ${await status()})`);
    await click(sb, 'Shift');
    check(JSON.stringify(await sel()) === JSON.stringify([ib]), `a Shift-click picks the second alone, adding nothing (${(await sel()).join()})`);
    await click(sa);
    await click(sb, MOD);
    const both = await sel(), ml = await manyLine();
    check(both.length === 2 && both.includes(ia) && both.includes(ib), `a ${MOD}-click adds it: both picked (${both.join(', ')})`);
    check(ml.visible && ml.segs > 2, `both kerbs' paths drawn (${ml.segs} segments)`);
    await shot('1-two-kerbs-picked');
    await click(sb, MOD);
    check(JSON.stringify(await sel()) === JSON.stringify([ia]), `${MOD}-click again takes it out (${(await sel()).join()}), one path left (many drawn: ${(await manyLine()).visible})`);
    const sky = [800, 120];
    await click(sky, MOD);
    check(JSON.stringify(await sel()) === JSON.stringify([ia]), `${MOD}-click on nothing keeps the selection (${(await sel()).join()})`);
    await click(sky);
    check((await sel()).length === 0, 'a plain click on nothing lets go');
    // two walls (Kobina: "I can't seem to pick 2 walls from the editor canvas"): one picked, its path and nodes shown,
    // a Ctrl or Cmd-click on the other
    const w = found.twoWalls;
    check(!!w, w ? `two city walls: ${w.a.key}:${w.a.j} and ${w.b.key}:${w.b.j}` : 'two city walls near each other');
    if (w) {
      const wa = `wall:${w.a.key}:${w.a.j}`, wb = `wall:${w.b.key}:${w.b.j}`;
      const qb = w.mb;
      // (the first picked as a click on it makes its row; its path and nodes shown: the press the Ctrl or Cmd-click
      // makes over them is where the second was lost)
      await pickRows([{ entityId: wa, kind: 'wall', subject: { key: w.a.key, i: w.a.j } }]);
      await lookAt(qb[0], qb[1], 30, 24, -60);
      const one = await sel(), shownA = await shown();
      const tb = await toScreen(qb[0], qb[1], (await ground(...qb)) + 1);
      await click(tb, MOD);
      const two = await sel(), ml = await manyLine();
      check(one.join() === wa && shownA?.id === wa && two.length === 2 && two.includes(wa) && two.includes(wb) && ml.visible,
        `one wall picked, its nodes shown (${one.join()}), a ${MOD}-click on another wall: both picked (${two.join(', ')}), both paths drawn (${ml.segs} segments)`);
      await shot('1b-two-walls-picked');
      await click(sky);
    }
  }

  if (K && (only.has('nodes') || only.has('break') || only.has('join') || only.has('away') || only.has('stretch'))) {
    await pickRows([{ entityId: kid, kind: 'kerb', subject: { key: K.key, j: K.j } }]);
    await view(K, 1, 14);
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), kid);
    await page.waitForTimeout(600);
  }

  if (K && only.has('nodes')) {
    await view(K, 1, Math.max(14, d2(K.p[1], K.p[4]) * 1.3));
    const s = await Promise.all([1, 2, 3, 4].map((n) => onScreen(K.p[n])));
    await click(s[1]);
    check(JSON.stringify(await picked()) === '[2]', `a click on node 2 picks it (${(await picked()).join()})`);
    await click(s[3], MOD);
    check(JSON.stringify(await picked()) === '[2,4]', `${MOD}-click on node 4 adds it (${(await picked()).join()})`);
    await click(s[0], 'Shift');
    check(JSON.stringify(await picked()) === '[1,2,3,4]', `Shift-click on node 1 picks the run from node 4 (${(await picked()).join()})`);
    await shot('2-nodes-picked');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }

  if (K && only.has('break')) {
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), kid);
    await view(K, 1, 10);
    const n = 2, node = K.p[n];
    const ok = await menuItem(await onScreen(node), /Break apart here/);
    check(ok, 'a node\'s menu has "Break apart here", and it runs');
    if (ok) {
      const now = await sel(), row = now[0] ?? '', line = await shown(), rec = await addedIn('kerbs', row.slice(6)), edit = await blockEdit(K.key, 'kerbs', K.j);
      kerbRow = row || kid;
      check(now.length === 1 && row.startsWith('dkerb:') && !!rec, `still one kerb, selected: a drawn kerb in the city's place (${now.join()})`);
      check(JSON.stringify(edit) === '{"hidden":true}', `the city's kerb deleted, nothing else kept of it (${JSON.stringify(edit)})`);
      const A = line?.q[n], B = line?.q[n + 1];
      check(!!line && line.q.length === K.p.length + 1 && JSON.stringify(line.gaps) === `[${n}]` && JSON.stringify(rec?.r.gaps) === `[${n}]`,
        `its line in two parts: ${line?.q.length} nodes (${K.p.length} + 1), gaps ${JSON.stringify(line?.gaps)}, saved ${JSON.stringify(rec?.r.gaps)}`);
      check(!!A && !!B && d2(A, B) > 0.2 && d2(A, B) < 0.45 && d2(A, node) < 0.21 && d2(B, node) < 0.21,
        `node ${n + 1} is two ends ${A && B ? (d2(A, B) * 100).toFixed(0) : '?'} cm apart, each ${A ? (d2(A, node) * 100).toFixed(0) : '?'} cm from where it was`);
      // the worker's clipping (src/gen/clip.ts): pieces for each part, none over the gap
      const pieces = await page.evaluate(async ([pts, gaps]) => {
        const { clipLine } = await import('/src/gen/clip.ts');
        return clipLine(pts, [-1e6, -1e6, 1e6, 1e6], gaps).map((p) => ({ n: p.pts.length, start: p.start, end: p.end, along0: p.along0 }));
      }, [rec.r.pts, rec.r.gaps]);
      check(pieces.length === 2 && pieces[0].n === n + 1 && pieces[1].n === K.p.length - n && pieces.every((p) => p.start && p.end),
        `built in two pieces, capped at the gap: ${pieces.map((p) => `${p.n} nodes from ${p.along0.toFixed(1)} m`).join(', ')}`);
      console.log('  status:', await status());
      await view(K, 1, 6);
      await shot('3-broken-apart');
    }
  }

  if (K && only.has('join')) {
    const line = await shown(), n = 2;
    if (line?.gaps.length === 1) {
      await lookAt((line.q[n][0] + line.q[n + 1][0]) / 2, (line.q[n][1] + line.q[n + 1][1]) / 2, 30, 5, -70);
      const sa = await onScreen(line.q[n]), sb = await onScreen(line.q[n + 1]);
      await click(sa);
      await click(sb, MOD);
      check(JSON.stringify(await picked()) === `[${n},${n + 1}]`, `the two ends picked (${(await picked()).join()}; ${Math.round(d2(sa, sb))} px apart)`);
      // (a right-click in the gap itself, between the two ends: Kobina, 6 Nov 2026, "can't see join in the context menu")
      const gm = [(sa[0] + sb[0]) / 2, (sa[1] + sb[1]) / 2];
      const ok = await menuItem(gm, /^Join/);
      check(ok, 'a right-click in the gap between them has "Join", and it runs');
      if (ok) {
        const after = await shown();
        check(!!after && after.gaps.length === 0 && after.q.length === K.p.length && d2(after.q[n], K.p[n]) < 0.02,
          `one run again: ${after?.q.length} nodes, gaps ${JSON.stringify(after?.gaps)}, the node ${after ? (d2(after.q[n], K.p[n]) * 1000).toFixed(0) : '?'} mm from where it was`);
        await shot('4-joined');
      }
    } else check(false, 'join: the kerb broken apart first (run with break)');
  }

  if (K && only.has('stretch')) {
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), kerbRow);
    await page.waitForTimeout(400);
    const line = await shown();
    // (an inner run: a gap there, both sides kept; on a part's only run the part would go, its nodes left alone)
    const k = 2, a = line.q[k], b = line.q[k + 1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    await lookAt(m[0], m[1], 30, Math.max(10, d2(a, b) * 1.5), -62);
    const at = await onScreen(m);
    // (close to the kerb, along it, before and after: the stones gone over the stretch once its block is built again)
    const hd = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
    const close = async (name) => {
      await lookAt(m[0], m[1], hd, d2(a, b) * 0.9 + 3, -28);
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
      await page.waitForTimeout(3500);
      await shot(name);
      await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), line.id);
    };
    await close('5a-stretch-before');
    await lookAt(m[0], m[1], 30, Math.max(10, d2(a, b) * 1.5), -62);
    const ok = await menuItem(at, /Delete this stretch/);
    const after = await shown();
    check(ok && !!after && after.id === line.id && JSON.stringify(after.gaps) === `[${k}]` && after.q.length === line.q.length,
      `"Delete this stretch" on run ${k + 1}: still one kerb (${after?.id}), ${after?.q.length} nodes, gaps ${JSON.stringify(after?.gaps)}`);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(2500);
    await shot('5-stretch-deleted');
    await close('5b-stretch-after');
    if (ok) await undo(1);
  }

  if (K && only.has('away')) {
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), kerbRow);
    await page.waitForTimeout(400);
    const before = await shown();
    await view(K, 1, Math.max(12, d2(K.p[1], K.p[4]) * 1.3));
    await click(await onScreen(before.q[1]));
    await click(await onScreen(before.q[3]), MOD);
    const ok = await menuItem(await onScreen(before.q[3]), /Break apart at 2 selected nodes/);
    const mid = await shown();
    check(ok && mid?.gaps.length === 2, `broken apart at nodes 2 and 4: ${mid?.gaps.length + 1} parts (gaps ${JSON.stringify(mid?.gaps)})`);
    if (ok && mid?.gaps.length === 2) {
      // the middle part: from the node after the first gap to the node of the second
      const a = mid.gaps[0] + 1, b = mid.gaps[1];
      await click(await onScreen(mid.q[a]));
      await click(await onScreen(mid.q[b]), MOD);
      const ok2 = await menuItem(await onScreen(mid.q[b]), /Break away this part/);
      check(ok2, `the middle part's ends picked (${(await picked()).join()}), "Break away this part" runs`);
      if (ok2) {
        const now = await sel(), it = await shown(), rest = await page.evaluate((id) => window.__accra.editor.store.getState().entities[id]?.data.gaps ?? [], mid.id);
        check(now.length === 1 && now[0] !== mid.id && now[0].startsWith('dkerb:') && it?.q.length === b - a + 1 && it.gaps.length === 0,
          `a kerb of its own, selected (${now.join()}): ${it?.q.length} nodes; the first kerb keeps the other two parts (gaps ${JSON.stringify(rest)})`);
        await view(K, 2, 16);
        await shot('6-broken-away');
      }
    }
  }

  // the kerb's steps undone here (break, join, break apart at two, break away), each step leaving the edits as loaded
  if (K) for (let i = 0; i < 8 && (await edits()) !== startEdits; i++) await undo(1);

  // a city wall and a city road drain: broken apart at a node, then joined
  for (const [step, L, kind, prefix, made, part] of [['walls', found.wall, 'wall', 'wall', 'dwall:', 'walls'], ['drains', found.drain, 'drain', 'cdrain', 'rdrain:', 'drains']]) {
    if (!only.has(step)) continue;
    check(!!L, L ? `${step}: ${L.key}:${L.j}, ${L.p.length} nodes` : `${step}: one with room between its nodes`);
    if (!L) continue;
    const id = `${prefix}:${L.key}:${L.j}`;
    await pickRows([{ entityId: id, kind, subject: kind === 'wall' ? { key: L.key, i: L.j } : { key: L.key, j: L.j } }]);
    await view(L, 1, 10);
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
    await page.waitForTimeout(600);
    const ok = await menuItem(await onScreen(L.p[2]), /Break apart here/);
    const row = (await sel())[0] ?? '', line = await shown(), rec = await addedIn(part, row.slice(made.length)), edit = await blockEdit(L.key, part, L.j);
    check(ok && row.startsWith(made) && JSON.stringify(line?.gaps) === '[2]' && JSON.stringify(rec?.r.gaps) === '[2]' && JSON.stringify(edit) === '{"hidden":true}',
      `${step}: "Break apart here": ${row}, gaps ${JSON.stringify(line?.gaps)} (saved ${JSON.stringify(rec?.r.gaps)}), the city's ${JSON.stringify(edit)}`);
    if (line?.gaps.length === 1) {
      await lookAt(line.q[2][0], line.q[2][1], 30, 5, -70);
      await click(await onScreen(line.q[2]));
      await click(await onScreen(line.q[3]), MOD);
      // (walls: the J key; drains: the node's menu)
      let j = false;
      if (step === 'walls') { await page.keyboard.press('KeyJ'); await page.waitForTimeout(800); j = (await shown())?.gaps.length === 0; }
      else j = await menuItem(await onScreen(line.q[3]), /^Join/);
      const after = await shown();
      check(j && after?.gaps.length === 0 && after.q.length === L.p.length && d2(after.q[2], L.p[2]) < 0.02, `${step}: joined again (${step === 'walls' ? 'J' : 'the node\'s menu'}), ${after?.q.length} nodes, the node ${after ? (d2(after.q[2], L.p[2]) * 1000).toFixed(0) : '?'} mm from where it was`);
      await undo(2);
    } else await undo(1);
    check((await blockEdit(L.key, part, L.j)) === null && !(await addedIn(part, row.slice(made.length))), `${step}: undone, as it was`);
  }

  if (only.has('ends')) {
    // (his wall's nodes as he saved them before joining it, 150 m north)
    const HIS = [[2410.91, -6526.05], [2444.46, -6526.23], [2446.95, -6578.05], [2406.1, -6579.15], [2385.19, -6526.72], [2409.68, -6526.14]].map(([x, y]) => [x, y + 150]);
    const id = await page.evaluate(async (pts) => {
      const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store;
      s.getState().setTool('wall.draw');
      for (const [x, y] of pts) d.drawClick('wall.draw', x, y);
      const before = new Set(Object.keys(s.getState().entities));
      d.drawFinish('wall.draw');
      s.getState().setTool('select');
      return Object.keys(s.getState().entities).find((k) => !before.has(k)) ?? '';
    }, HIS);
    const have = id.startsWith('dwall:');
    check(have, `a copy of his wall drawn (${id})`);
    if (have) {
      const sel1 = async () => { await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id); await page.waitForTimeout(500); return shown(); };
      const line = await sel1(), n = line.q.length, A = line.q[0], B = line.q[n - 1];
      check(n === 6 && line.gaps.length === 0 && d2(A, B) > 1 && d2(A, B) < 1.5, `one run of ${n} nodes, its ends ${d2(A, B).toFixed(2)} m apart`);
      const hd = (Math.atan2(B[0] - A[0], B[1] - A[1]) * 180) / Math.PI + 90;
      await lookAt((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, hd, 7, -65);
      const pick2 = async () => { await sel1(); await click(await onScreen(A)); await click(await onScreen(B), MOD); return picked(); };
      const isLoop = (l) => !!l && l.q.length === n + 1 && d2(l.q[0], l.q[n]) < 0.01 && l.gaps.length === 0;
      // 1. both ends picked, the menu on one
      const pk = await pick2();
      await shot('7a-wall-ends-picked');
      const ok1 = await menuItem(await onScreen(B), /^Join/);
      const l1 = await shown();
      check(JSON.stringify(pk) === `[0,${n - 1}]` && ok1 && isLoop(l1), `its two ends picked (${pk.join()}), right-click: Join, a loop (${l1?.q.length} nodes, last on first: ${l1 ? d2(l1.q[0], l1.q[l1.q.length - 1]).toFixed(3) : '?'} m)`);
      console.log('  status:', await status());
      await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(2500);
      await shot('7b-wall-closed');
      // Break apart at the loop's corner opens it again
      if (ok1) {
        await sel1();
        const ok2 = await menuItem(await onScreen(l1.q[0]), /Break apart here/);
        const l2 = await shown();
        check(ok2 && !!l2 && l2.q.length === n + 1 && d2(l2.q[0], l2.q[n]) > 0.3, `Break apart at its corner opens it (${l2 ? d2(l2.q[0], l2.q[n]).toFixed(2) : '?'} m)`);
        if (ok2) await undo(1);
        await undo(1);
      }
      // 2. one end alone: the menu offers its two ends joined
      await sel1();
      const ok3 = await menuItem(await onScreen(A), /two ends \(a loop\)/);
      check(ok3 && isLoop(await shown()), 'one end right-clicked alone: "Join the wall\'s two ends (a loop)" runs, a loop');
      if (ok3) await undo(1);
      // 3. both picked, J
      await pick2();
      await page.keyboard.press('KeyJ'); await page.waitForTimeout(800);
      const l3 = await shown();
      check(isLoop(l3), `both picked, J: a loop (${l3?.q.length} nodes)`);
      if (isLoop(l3)) await undo(1);
      const back = await sel1();
      check(back?.q.length === n && back.gaps.length === 0, `undone: ${back?.q.length} nodes, as drawn`);
      await undo(1);
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }

  if (only.has('blocks')) {
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setBlocks([]); s.setTool('blocks'); });
    await lookAt(...(K ? K.p[0] : [0, 0]), 30, 2500, -60);
    const drag = async (mod, from, to) => {
      if (mod) await page.keyboard.down(mod);
      await page.mouse.move(...from); await page.mouse.down();
      for (let i = 1; i <= 8; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
      await page.mouse.up();
      if (mod) await page.keyboard.up(mod);
      await page.waitForTimeout(600);
    };
    await drag('Shift', [600, 400], [1000, 650]);
    const shiftN = await page.evaluate(() => window.__accra.editor.store.getState().blocks.length);
    await drag(MOD, [600, 400], [1000, 650]);
    const modN = await page.evaluate(() => window.__accra.editor.store.getState().blocks.length);
    check(shiftN === 0 && modN > 1, `Blocks: a Shift-drag picks none (${shiftN}); a ${MOD}-drag picks a rectangle (${modN} blocks)`);
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.setBlocks([]); s.setTool('select'); });
  }

  if (only.has('history')) {
    // (before: the wall's edit became {"hidden":true}, and every building of the block too)
    const r = await page.evaluate(async () => {
      const { blockWalls } = await import('/src/editor/blockData.ts');
      const { moduleFor } = await import('/src/editor/accra.ts');
      const { blockAt } = await import('/src/editor/modules/blocks.tsx');
      const d = await import('/src/editor/draw.ts');
      const st = window.__accra.editor.store, h = window.__accra.editor.host, c = h.camera.position;
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      const key = blockAt(c.x, -c.z), wd = await blockWalls(key);
      const wallEdit = (i) => JSON.stringify(h.worldEdits.data.blocks[key]?.walls?.edits?.[i] ?? null);
      const drawKerb = () => { st.getState().setTool('kerb.draw'); d.drawClick('kerb.draw', c.x + 5, -c.z + 5); d.drawClick('kerb.draw', c.x + 15, -c.z + 5); d.drawFinish('kerb.draw'); st.getState().setTool('select'); };
      const click = (i) => { moduleFor('wall').materialise({ entityId: `wall:${key}:${i}`, kind: 'wall', subject: { key, i } }); st.getState().select([`wall:${key}:${i}`]); };
      const out = {};
      // undo after a click
      drawKerb(); click(0); st.getState().undo(); await wait(300);
      out.undo = { edit: wallEdit(0), row: !!st.getState().entities[`wall:${key}:0`] };
      // redo after a click
      click(1); st.getState().redo(); await wait(300);
      out.redo = { edit: wallEdit(1), row: !!st.getState().entities[`wall:${key}:1`] };
      st.getState().undo(); await wait(300);
      // undo after isolating the block
      const hidden = () => Object.values(h.worldEdits.data.blocks[key]?.buildings ?? {}).filter((b) => b && typeof b === 'object' && b.hidden).length;
      const h0 = hidden();
      drawKerb(); st.getState().isolate([key]); await wait(800);
      // (its Buildings opened in Entities, as a click on the group's arrow does)
      st.getState().expandWorldPart(`block:${key}:buildings`);
      for (let i = 0; i < 40 && !Object.values(st.getState().entities).some((e) => e.kind === 'building' && e.data.block === key); i++) await wait(250);
      const rows = Object.values(st.getState().entities).filter((e) => e.kind === 'building' && e.data.block === key).length;
      st.getState().undo(); await wait(500);
      out.isolated = { rows, hiddenBefore: h0, hiddenAfter: hidden(), rowsAfter: Object.values(st.getState().entities).filter((e) => e.kind === 'building' && e.data.block === key).length };
      // let go of the block, then undo a step older than it: its rows do not come back without it
      st.getState().redo(); await wait(300);
      st.getState().isolate([]); await wait(800);
      st.getState().undo(); await wait(500);
      out.after = { rows: Object.values(st.getState().entities).filter((e) => e.kind === 'building' && e.data.block === key).length, block: !!st.getState().entities[`block:${key}`] };
      out.walls = wd?.n ?? 0;
      return out;
    });
    check(r.undo.edit === 'null' && r.undo.row, `a kerb drawn, a city wall clicked, undo: the wall kept (edit ${r.undo.edit}, row ${r.undo.row})`);
    check(r.redo.edit === 'null' && r.redo.row, `undone, a wall clicked, redo: the wall kept (edit ${r.redo.edit}, row ${r.redo.row})`);
    check(r.isolated.rows > 0 && r.isolated.hiddenAfter === r.isolated.hiddenBefore && r.isolated.rowsAfter === r.isolated.rows,
      `a kerb drawn, the block isolated (${r.isolated.rows} building rows), undo: no building deleted (${r.isolated.hiddenBefore} -> ${r.isolated.hiddenAfter} hidden), the rows kept (${r.isolated.rowsAfter})`);
    check(r.after.rows === 0 && !r.after.block, `the block let go of, undo: its rows not back without it (${r.after.rows} rows, block row ${r.after.block})`);
  }

  const endEdits = await edits();
  check(endEdits === startEdits, `every edit undone: the edits are as they were loaded (${endEdits.length} and ${startEdits.length} characters)`);
  if (endEdits !== startEdits) {
    // (where they differ)
    const diff = (a, b, at, out) => {
      if (out.length > 8) return;
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${at}.${k}`, out); return; }
      out.push(`${at}: ${JSON.stringify(a)?.slice(0, 200)} -> ${JSON.stringify(b)?.slice(0, 200)}`);
    };
    const out = [];
    diff(JSON.parse(startEdits), JSON.parse(endEdits), '', out);
    console.log('  left behind:\n   ' + out.join('\n   '));
  }
} finally {
  if (errors.length) console.log(`page errors (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 8).join('\n  '));
  console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
  await browser.close();
}
