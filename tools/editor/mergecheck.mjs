// Merging and breaking apart the city's street detail in the editor (Kobina, 5 Nov 2026: pieces that follow each other
// are one instance when merged, "new entity, replaces old ones. delete old ones"; lines with gaps joined where the
// breaks are; a line broken apart at selected nodes), checked on the real GPU against a dev server:
//   kerbs     two city kerbs that run on across a block's edge: a click on one, Ctrl or Cmd and a click on the other, the
//             view's menu, Merge: one new drawn kerb picked, the two rows gone, their edits `hidden` alone, the new
//             record holding both lines welded at the edge, and both blocks building their part of it (the worker's
//             view of the edits, src/gen/worldEdits.ts blockEditsOf); undone: as it was
//   surfaces  two city pavements that share the edge where a block's edge cut them: merged the same way into one drawn
//             pavement whose outline is both (its area their sum, the cut gone); undone
//   walls     two city walls running on across a block's edge, merged; undone
//   drains    two city road drains running on across a block's edge, merged into a road drain made of them (kept in a
//             block's drains.added, built as the city's are); undone
//   gaps      two walls of a block with a gap under 1.5 m between their ends: merged, the gap joined; undone
//   facing    two drawn kerbs, one running the other way: Merge refused, saying so
// (Breaking a line apart, joining it and breaking a part away: tools/editor/partscheck.mjs.)
// At the end every edit is undone and the edits are as they were loaded. Nothing is saved (a fresh browser profile).
// Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/mergecheck.mjs [--base=http://localhost:5186/] [--out=editor-merge] [--only=kerbs,surfaces,...]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5186/';
const only = new Set((args.only ?? 'kerbs,surfaces,walls,drains,gaps,facing').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-merge');
await mkdir(out, { recursive: true });
// (Playwright's own Chromium when it is installed, else the Mac's Google Chrome in a fresh profile of its own)
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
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
  const edits = () => page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data));
  const toScreen = (x, y, h) => page.evaluate(([x, y, h]) => {
    const host = window.__accra.editor.host, cam = host.camera;
    cam.updateMatrixWorld();
    const v = [x, h, -y, 1], m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]);
    const c = mul(p, mul(m, v)), r = host.renderer.domElement.getBoundingClientRect();
    return [r.left + ((c[0] / c[3] + 1) / 2) * r.width, r.top + ((1 - c[1] / c[3]) / 2) * r.height];
  }, [x, y, h]);
  const ground = (x, y) => page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [x, y]);
  const lookAt = async (x, y, hd, range, pitch) => {
    const r = (hd * Math.PI) / 180, down = (-pitch * Math.PI) / 180, back = range * Math.cos(down), up = range * Math.sin(down);
    await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
  };
  const undo = async () => { await page.keyboard.press(`${MOD}+KeyZ`); await page.waitForTimeout(900); };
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
  /** the worker's view of the edits for block `key` (src/gen/worldEdits.ts, its own module copy on the page): ids of
   *  the drawn records of `part` it builds */
  const viewOf = (key, part) => page.evaluate(async ([key, part]) => {
    const w = await import('/src/gen/worldEdits.ts'), h = window.__accra.editor.host, f = h.frame;
    w.setEditsFrame(f.detail[0], f.detail[1], f.chunk);
    w.setWorldEdits(JSON.parse(JSON.stringify(h.worldEdits.data.blocks)));
    const [ci, cj] = key.split(',').map(Number), v = w.blockEditsOf(ci, cj);
    const ids = (v?.[part]?.added ?? []).map((a) => a.id);
    w.setWorldEdits({});
    return ids;
  }, [key, part]);
  const blockEdit = (key, part, j) => page.evaluate(([key, part, j]) => window.__accra.editor.host.worldEdits.data.blocks[key]?.[part]?.edits?.[j] ?? null, [key, part, j]);
  const addedIn = (part, id) => page.evaluate(([part, id]) => {
    for (const [k, b] of Object.entries(window.__accra.editor.host.worldEdits.data.blocks)) { const r = b[part]?.added?.find((a) => a.id === id); if (r) return { key: k, r }; }
    return null;
  }, [part, id]);
  const startEdits = await edits();

  // pieces that run on across a block's edge: kerbs, drains (road pack) and walls (wall pack), from the blocks round the camera
  const pairs = await page.evaluate(async () => {
    const { blockRoadBits, blockWalls } = await import('/src/editor/blockData.ts');
    const { blockAt } = await import('/src/editor/modules/blocks.tsx');
    const c = window.__accra.editor.host.camera.position, [i, j] = blockAt(c.x, -c.z).split(',').map(Number);
    const keys = [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([a, b]) => `${i + a},${j + b}`);
    const lines = { kerb: [], drain: [], wall: [] }, surfs = [];
    for (const k of keys) {
      const b = await blockRoadBits(k), w = await blockWalls(k);
      const take = (list, n, at, pts, idx, extra) => { for (let q = 0; q < n; q++) { const p = []; for (let s = at[q]; s < at[q + 1]; s += 2) p.push([pts[s], pts[s + 1]]); list.push({ key: k, j: idx ? idx[q] : q, slot: q, p, ...(extra?.(q) ?? {}) }); } };
      if (b) {
        take(lines.kerb, b.kn, b.kAt, b.kPts, b.kIdx);
        take(lines.drain, b.dn, b.dAt, b.dPts, b.dIdx, (q) => ({ kind: b.dKind[q], w: b.dW[q] }));
        for (let s = 0; s < b.sn; s++) {
          if (b.sKind[s] !== 1 || b.sRing[s + 1] - b.sRing[s] !== 1) continue;
          const r = b.sRing[s], q = [];
          for (let t = b.rAt[r]; t < b.rAt[r + 1]; t += 2) q.push([b.sPts[t], b.sPts[t + 1]]);
          surfs.push({ key: k, j: s, q });
        }
      }
      if (w) take(lines.wall, w.n, w.at, w.pts, null, (q) => ({ h: w.h[q] }));
    }
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const len = (p) => { let l = 0; for (let s = 1; s < p.length; s++) l += d(p[s], p[s - 1]); return l; };
    const runOn = (list, cross, gapMin, gapMax) => {
      let best = null;
      for (const a of list) for (const b of list) {
        if (a === b || (cross ? a.key === b.key : a.key !== b.key)) continue;
        const g = d(a.p[a.p.length - 1], b.p[0]);
        if (g < gapMin || g >= gapMax || len(a.p) < 6 || len(b.p) < 6) continue;
        const score = Math.min(len(a.p), len(b.p));
        if (!best || score > best.score) best = { a, b, gap: g, score };
      }
      return best;
    };
    // pavements of two blocks sharing two points (the ends of the edge the block's edge cut)
    let pave = null;
    for (const a of surfs) for (const b of surfs) {
      if (a.key >= b.key) continue;
      const shared = a.q.filter((p) => b.q.some((r) => d(p, r) < 0.01));
      if (shared.length === 2 && (!pave || a.q.length + b.q.length < pave.a.q.length + pave.b.q.length)) pave = { a, b, shared };
    }
    return { kerb: runOn(lines.kerb, true, 0, 0.15), drain: runOn(lines.drain, true, 0, 0.15), wall: runOn(lines.wall, true, 0, 0.15), wallGap: runOn(lines.wall, false, 0.3, 1.5), pave };
  });
  const area = (q) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], r = q[(i + 1) % q.length]; a += p[0] * r[1] - r[0] * p[1]; } return Math.abs(a / 2); };
  const along = (p, from, m) => {
    // the point m metres along the line p from its start (from = 0) or back from its end (from = 1)
    const q = from ? [...p].reverse() : p;
    let left = m;
    for (let s = 1; s < q.length; s++) { const l = Math.hypot(q[s][0] - q[s - 1][0], q[s][1] - q[s - 1][1]); if (l >= left) { const t = left / l; return [q[s - 1][0] + (q[s][0] - q[s - 1][0]) * t, q[s - 1][1] + (q[s][1] - q[s - 1][1]) * t]; } left -= l; }
    return q[q.length - 1];
  };

  if (only.has('kerbs')) {
    const k = pairs.kerb;
    check(!!k, k ? `two city kerbs running on across a block's edge: ${k.a.key}:${k.a.j} (${k.a.p.length} nodes) into ${k.b.key}:${k.b.j} (${k.b.p.length}), ${(k.gap * 100).toFixed(1)} cm apart` : 'two city kerbs running on across a block edge');
    if (k) {
      const joint = k.a.p[k.a.p.length - 1], pa = along(k.a.p, 1, 2.5), pb = along(k.b.p, 0, 2.5);
      const hd = (Math.atan2(pb[0] - pa[0], pb[1] - pa[1]) * 180) / Math.PI + 90;
      await lookAt(joint[0], joint[1], hd, 14, -45);
      await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
      const sa = await toScreen(pa[0], pa[1], (await ground(...pa)) + 0.15), sb = await toScreen(pb[0], pb[1], (await ground(...pb)) + 0.15);
      await page.mouse.click(...sa); await page.waitForTimeout(700);
      await page.keyboard.down(MOD); await page.mouse.click(...sb); await page.keyboard.up(MOD); await page.waitForTimeout(700);
      const ids = [`kerb:${k.a.key}:${k.a.j}`, `kerb:${k.b.key}:${k.b.j}`];
      const picked = await sel();
      check(picked.length === 2 && ids.every((id) => picked.includes(id)), `a click and a ${MOD}-click pick both (${picked.join(', ')})`);
      await shot('1-kerbs-picked');
      const merged = await menuItem(sb, /Merge 2 kerbs into one/);
      check(merged, 'the view\'s menu has "Merge 2 kerbs into one", and it runs');
      if (merged) {
        const now = await sel(), s0 = now[0] ?? '';
        const rowsGone = await page.evaluate((ids) => ids.every((id) => !window.__accra.editor.store.getState().entities[id]), ids);
        check(now.length === 1 && s0.startsWith('dkerb:') && rowsGone, `one new drawn kerb picked (${now.join()}), the two rows gone (${rowsGone})`);
        const ea = await blockEdit(k.a.key, 'kerbs', k.a.j), eb = await blockEdit(k.b.key, 'kerbs', k.b.j);
        check(JSON.stringify(ea) === '{"hidden":true}' && JSON.stringify(eb) === '{"hidden":true}', `the old kerbs deleted, nothing else kept of them (${JSON.stringify(ea)}, ${JSON.stringify(eb)})`);
        const rec = await addedIn('kerbs', s0.slice(6));
        // (welded at the block's edge: one node there, or none where the kerb runs straight through it)
        const kn = rec?.r.pts.length ?? 0, kw = k.a.p.length + k.b.p.length;
        check(!!rec && (kn === kw - 1 || kn === kw - 2), `one record: ${rec ? `kept in ${rec.key}, ${kn} nodes (${k.a.p.length} + ${k.b.p.length} welded at the edge${kn === kw - 2 ? ', running straight through it' : ''}), paint ${rec.r.paint ?? 0}` : 'none'}`);
        const va = await viewOf(k.a.key, 'kerbs'), vb = await viewOf(k.b.key, 'kerbs');
        check(va.includes(s0.slice(6)) && vb.includes(s0.slice(6)), `both blocks build their part of it (${k.a.key}: ${va.includes(s0.slice(6))}, ${k.b.key}: ${vb.includes(s0.slice(6))})`);
        await page.evaluate(() => window.__accra.idle(60000));
        await page.waitForTimeout(2500);
        await shot('2-kerbs-merged');
        await undo();
        const back = await page.evaluate((ids) => ids.every((id) => !!window.__accra.editor.store.getState().entities[id]), ids);
        const ea2 = await blockEdit(k.a.key, 'kerbs', k.a.j), eb2 = await blockEdit(k.b.key, 'kerbs', k.b.j), rec2 = await addedIn('kerbs', s0.slice(6));
        check(back && ea2 === null && eb2 === null && !rec2, `undone: the two kerbs back, no edit left (${JSON.stringify(ea2)}, ${JSON.stringify(eb2)}, record ${rec2 ? 'still there' : 'gone'})`);
      }
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }

  if (only.has('surfaces')) {
    const p = pairs.pave;
    check(!!p, p ? `two city pavements sharing a cut edge: ${p.a.key}:${p.a.j} (${p.a.q.length} nodes) and ${p.b.key}:${p.b.j} (${p.b.q.length})` : 'two city pavements sharing a cut edge');
    if (p) {
      const [s1, s2] = p.shared, mid = [(s1[0] + s2[0]) / 2, (s1[1] + s2[1]) / 2];
      const cen = (q) => q.reduce((t, v) => [t[0] + v[0] / q.length, t[1] + v[1] / q.length], [0, 0]);
      // (a point inside each, 1 m in from the middle of the shared edge, towards each one's middle)
      const into = (q) => { const c = cen(q), dx = c[0] - mid[0], dy = c[1] - mid[1], l = Math.hypot(dx, dy) || 1; return [mid[0] + (dx / l) * Math.min(1, l / 2), mid[1] + (dy / l) * Math.min(1, l / 2)]; };
      const ia = into(p.a.q), ib = into(p.b.q);
      const ex = s2[0] - s1[0], ey = s2[1] - s1[1], hd = (Math.atan2(ex, ey) * 180) / Math.PI + 90;
      await lookAt(mid[0], mid[1], hd, 12, -55);
      const sa = await toScreen(ia[0], ia[1], (await ground(...ia)) + 0.18), sb = await toScreen(ib[0], ib[1], (await ground(...ib)) + 0.18);
      await page.mouse.click(...sa); await page.waitForTimeout(700);
      await page.keyboard.down(MOD); await page.mouse.click(...sb); await page.keyboard.up(MOD); await page.waitForTimeout(700);
      const ids = [`surf:${p.a.key}:${p.a.j}`, `surf:${p.b.key}:${p.b.j}`], picked = await sel();
      check(picked.length === 2 && ids.every((id) => picked.includes(id)), `both pavements picked (${picked.join(', ')})`);
      await shot('3-pavements-picked');
      const merged = await menuItem(sb, /Merge 2 surfaces into one/);
      check(merged, 'the view\'s menu has "Merge 2 surfaces into one", and it runs');
      if (merged) {
        const now = await sel(), s0 = now[0] ?? '', rec = await addedIn('surfaces', s0.slice(6));
        const want = area(p.a.q) + area(p.b.q), got = rec ? area(rec.r.rings[0]) : 0;
        check(!!rec && rec.r.raised === true && Math.abs(got - want) < 0.05 && rec.r.rings[0].length <= p.a.q.length + p.b.q.length - 2,
          `one drawn pavement: ${rec ? `raised ${rec.r.raised}, laid in ${rec.r.mat}, ${rec.r.rings[0].length} nodes (${p.a.q.length} + ${p.b.q.length} less the cut's), ${got.toFixed(2)} m² (the two: ${want.toFixed(2)})` : 'none'}`);
        const ea = await blockEdit(p.a.key, 'surfaces', p.a.j), eb = await blockEdit(p.b.key, 'surfaces', p.b.j);
        check(JSON.stringify(ea) === '{"hidden":true}' && JSON.stringify(eb) === '{"hidden":true}', `the old pavements deleted, nothing else kept (${JSON.stringify(ea)}, ${JSON.stringify(eb)})`);
        const va = await viewOf(p.a.key, 'surfaces'), vb = await viewOf(p.b.key, 'surfaces');
        check(va.includes(s0.slice(6)) && vb.includes(s0.slice(6)), `both blocks build their part of it (${va.includes(s0.slice(6))}, ${vb.includes(s0.slice(6))})`);
        await page.evaluate(() => window.__accra.idle(60000));
        await page.waitForTimeout(2500);
        await shot('4-pavements-merged');
        await undo();
        check((await blockEdit(p.a.key, 'surfaces', p.a.j)) === null && (await blockEdit(p.b.key, 'surfaces', p.b.j)) === null && !(await addedIn('surfaces', s0.slice(6))), 'undone: as they were');
      }
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }

  // walls and drains: picked as a click's hit makes their rows (picking itself: tools/editor/pickcheck.mjs), merged
  // through the planner the menu and Layers use
  const mergeRows = (ids) => page.evaluate(async (ids) => {
    const { planMerge } = await import('/src/editor/vendor/sculptor/state/mergeEntities.ts');
    const s = window.__accra.editor.store.getState(), plan = planMerge(ids, s.entities);
    if (!plan.ok) return { ok: false, reason: plan.reason };
    s.mergeEntities(ids);
    return { ok: true, summary: plan.summary, sel: window.__accra.editor.store.getState().selectedIds.slice() };
  }, ids);
  for (const [step, pair, part, prefix, made] of [['walls', pairs.wall, 'walls', 'wall', 'dwall:'], ['drains', pairs.drain, 'drains', 'cdrain', 'rdrain:'], ['gaps', pairs.wallGap, 'walls', 'wall', 'dwall:']]) {
    if (!only.has(step)) continue;
    check(!!pair, pair ? `${step}: ${pair.a.key}:${pair.a.j} (${pair.a.p.length} nodes) and ${pair.b.key}:${pair.b.j} (${pair.b.p.length}), ${pair.gap.toFixed(2)} m between their ends` : `${step}: a pair to merge`);
    if (!pair) continue;
    const kind = prefix === 'wall' ? 'wall' : 'drain', sub = (q) => (kind === 'wall' ? { key: q.key, i: q.j } : { key: q.key, j: q.j });
    const ids = await pickRows([{ entityId: `${prefix}:${pair.a.key}:${pair.a.j}`, kind, subject: sub(pair.a) }, { entityId: `${prefix}:${pair.b.key}:${pair.b.j}`, kind, subject: sub(pair.b) }]);
    const r = await mergeRows(ids);
    check(r.ok, `merged: ${r.ok ? r.summary : r.reason}`);
    if (!r.ok) continue;
    const s0 = r.sel[0] ?? '', rec = await addedIn(part, s0.slice(made.length));
    const nodes = step === 'gaps' ? pair.a.p.length + pair.b.p.length : pair.a.p.length + pair.b.p.length - 1;
    check(s0.startsWith(made) && !!rec && (rec.r.pts.length === nodes || (step !== 'gaps' && rec.r.pts.length === nodes - 1)) && (step !== 'gaps' || /1 gap joined/.test(r.summary)),
      `one new ${made.slice(0, -1)} row (${s0}), its record in ${rec?.key}: ${rec?.r.pts.length} nodes (want ${nodes})${kind === 'drain' && rec ? `, kind ${rec.r.kind}, ${rec.r.w} m wide (the first: ${pair.a.kind}, ${pair.a.w.toFixed(2)})` : ''}`);
    const ea = await blockEdit(pair.a.key, part, pair.a.j), eb = await blockEdit(pair.b.key, part, pair.b.j);
    check(JSON.stringify(ea) === '{"hidden":true}' && JSON.stringify(eb) === '{"hidden":true}', `the old ones deleted, nothing else kept (${JSON.stringify(ea)}, ${JSON.stringify(eb)})`);
    if (step !== 'gaps') {
      const va = await viewOf(pair.a.key, part), vb = await viewOf(pair.b.key, part), id = s0.slice(made.length);
      check(va.includes(id) && vb.includes(id), `both blocks build their part (${va.includes(id)}, ${vb.includes(id)})`);
    }
    if (step === 'drains') {
      const m = pair.a.p[pair.a.p.length - 1];
      await lookAt(m[0], m[1], 30, 9, -50);
      await page.waitForTimeout(2000);
      await shot('5-drains-merged');
    }
    await undo();
    check((await blockEdit(pair.a.key, part, pair.a.j)) === null && (await blockEdit(pair.b.key, part, pair.b.j)) === null && !(await addedIn(part, s0.slice(made.length))), `${step} undone: as they were`);
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
  }

  if (only.has('facing')) {
    // two drawn kerbs end to end, the second drawn backwards (its road on the other side): refused, saying why
    const k = pairs.kerb ?? pairs.wall;
    const at = k.a.p[0];
    const ids = await page.evaluate(async ([x, y]) => {
      const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store;
      const make = (pts) => {
        s.getState().setTool('kerb.draw');
        for (const [px, py] of pts) d.drawClick('kerb.draw', px, py);
        const before = new Set(Object.keys(s.getState().entities));
        d.drawFinish('kerb.draw');
        return Object.keys(s.getState().entities).find((id) => !before.has(id));
      };
      const a = make([[x + 20, y + 20], [x + 30, y + 20]]), b = make([[x + 40, y + 20], [x + 30.05, y + 20]]);
      s.getState().setTool('select');
      return [a, b];
    }, at);
    const plan = await page.evaluate(async (ids) => (await import('/src/editor/vendor/sculptor/state/mergeEntities.ts')).planMerge(ids, window.__accra.editor.store.getState().entities), ids);
    check(!plan.ok && /runs the other way/.test(plan.reason), `two drawn kerbs, one running the other way: refused (${plan.ok ? plan.summary : plan.reason})`);
    await undo(); await undo();
  }

  const endEdits = await edits();
  check(endEdits === startEdits, `every edit undone: the edits are as they were loaded (${endEdits.length} and ${startEdits.length} characters)`);
} finally {
  if (errors.length) console.log(`page errors (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 8).join('\n  '));
  console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
  await browser.close();
}
