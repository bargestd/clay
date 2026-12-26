// The car editor's line fixes, shapes and Push/Pull (src/editor/carShapes.ts; the vehicles' viewer's Edit tab; Kobina,
// 24 Oct 2026), checked on the real GPU against a dev server, each by the page finding a place for it, with a picture and
// the triangles' count after each:
//   1 an edge erased with the pointer still on it: no error as the picture is drawn again (SnapMarks read the old edge);
//   2 a line pressed on a vertex, dragged and let go on another two edges from it round a bend: the camera stays, the
//     triangle closed (and the one on the other side);
//   3 a rectangle on a flat panel: cut into it (a delete and an add); pulled out 40 mm by a drag: a move and walls;
//      pushed in by a typed -15;
//   4 a circle on a bend (no flat face holds it): standing on its own (a shape of 22 triangles);
//   5 a polygon, the modifier held (upright), pulled: its floor kept (back), walls, a move;
//   6 undone back to where it started;
//   7 two edges that meet, selected, closed from the menu (Close): the triangle's face; two edges of a face there: Close
//     offered but not to be had.
// Nothing is saved. The edits made are written to a file, and the packer's apply_ops is checked against the editor's
// triangles (tools/npc/carpack.py the same ops, compared by id).
//   node tools/editor/vehshapes.mjs --out=<dir> [--base=http://127.0.0.1:5187/] [--car=mercedes-benz-g-class-w263]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5187/';
const out = args.out ?? join(ROOT, 'docs/screens/looks/vehshapes');
const CAR = args.car ?? 'mercedes-benz-g-class-w263';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [];
let fails = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=high#@5.546900,-0.192300,40,0,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.evaluate(() => window.__accra.editor.setOpen(true));
  await page.waitForTimeout(1500);
  const slot = await page.evaluate(async (id) => (await (await import('/src/editor/vehiclePreview.ts')).vehicleList(`${window.__accra.editor.host.dataRoot}npc/`)).find((x) => x.name === id)?.slot, CAR);
  await page.evaluate(async (s) => (await import('/src/editor/ui/VehiclesLibrary.tsx')).openVehicles(s), slot);
  await page.waitForSelector('.fmod-stage canvas');
  const settled = () => page.waitForFunction(() => !document.querySelector('.fmod-stage .fmod-wait') && (!!document.querySelector('.veh-drawn') || !!document.querySelector('.veh-count') || !!document.querySelector('.veh-editing')), null, { timeout: 120000, polling: 200 });
  await settled();
  await page.getByRole('tab', { name: 'Edit' }).click();
  await settled();
  await page.waitForTimeout(800);
  // (the list and the dock shut: the car fills the picture)
  await page.evaluate(async () => (await import('/src/editor/frame/prefs.ts')).useFrame.setState({ listOpen: false }));
  while (await page.locator('.veh-win .fr-rail .fr-tl.on').count()) { await page.locator('.veh-win .fr-rail .fr-tl.on').first().click(); await page.waitForTimeout(120); }
  await page.waitForTimeout(600);
  const stage = await page.locator('.fmod-stage').boundingBox();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.mouse.wheel(0, -420);
  await page.waitForTimeout(500);
  let n = 0;
  const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 86 }); };
  const tris = () => page.evaluate(() => Array.prototype.filter.call(window.__vehicleStage.mesh.id, (t) => t >= 0).length);
  const geo = () => page.evaluate((id) => window.__accra.editor.store.getState().entities.cars.data[`${id}:g`] ?? [], CAR);
  // (the operations added since `was`: their codes)
  const opsSince = async (was) => page.evaluate(async ([id, was]) => {
    const m = await import('/src/editor/carMesh.ts'), g = window.__accra.editor.store.getState().entities.cars.data[`${id}:g`] ?? [], nSrc = g[1] ?? was[1] ?? 0;
    return m.opsFrom(g, nSrc).slice(m.opsFrom(was, nSrc).length).map((x) => ({ op: x.op, n: x.tris?.length ?? x.shape?.length ?? x.ids.length }));
  }, [CAR, was]);
  const key = async (k) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(k); await page.waitForTimeout(250); };
  const to = (p) => [stage.x + p.x, stage.y + p.y];
  const click = async (p) => { await page.mouse.move(...to(p)); await page.waitForTimeout(150); await page.mouse.click(...to(p)); await page.waitForTimeout(450); };
  const dragFrom = async (a, b, steps = 12) => {
    await page.mouse.move(...to(a)); await page.waitForTimeout(150);
    await page.mouse.down(); await page.waitForTimeout(120);
    for (let i = 1; i <= steps; i++) { await page.mouse.move(stage.x + a.x + ((b.x - a.x) * i) / steps, stage.y + a.y + ((b.y - a.y) * i) / steps); await page.waitForTimeout(30); }
    await page.waitForTimeout(250);
  };
  const release = async () => { await page.mouse.up(); await page.waitForTimeout(500); };
  const check = (what, ok, detail) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `: ${detail}` : ''}`); if (!ok) fails++; };
  const camera = () => page.evaluate(() => ({ turn: window.__vehicleStage.turn, tilt: window.__vehicleStage.tilt }));
  const start = await geo();
  await shot('edit');

  // 1 an edge erased with the pointer on it
  const edgeM = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), V = st.camera.position.constructor, { w, h } = st.last, topo = await import('/src/editor/carTopo.ts');
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    for (let e = 0; e < T.edges.length; e++) {
      const E = T.edges[e];
      if (E.tris.length !== 2 || topo.hidden(T, e)) continue;
      const a = at(E.a), b = at(E.b), m = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) };
      if (Math.hypot(a.x - b.x, a.y - b.y) < 50 || m.x < 200 || m.y < 150 || m.x > w - 200 || m.y > h - 150) continue;
      const s = st.snap(m.x, m.y, { verts: false, edges: true, mid: false, loose: true });
      if (s?.kind === 'edge' && s.e === e) return m;
    }
    return null;
  });
  check('an edge to erase found', !!edgeM);
  if (edgeM) {
    await key('a');
    await click(edgeM);
    const e0 = errors.length, t0 = await tris();
    await key('Delete');
    for (const dx of [0, 2, 4]) { await page.mouse.move(stage.x + edgeM.x + dx, stage.y + edgeM.y); await page.waitForTimeout(120); }
    await shot('edge-erased-pointer-on-it');
    check('1 an edge erased with the pointer on it: no error', errors.length === e0 && !(await page.locator('.fmod-stage').isHidden()), `${t0} -> ${await tris()} triangles, ${errors.length - e0} errors`);
    await key(`${MOD}+z`);
  }

  // 2 a line pressed, dragged and let go: two vertices two apart round a vertex on a bend
  const bend = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts'), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    const nb = (v) => T.vEdges[v].filter((e) => !topo.hidden(T, e)).map((e) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a));
    for (let r = 0; r < T.nV; r++) {
      const ring = nb(r);
      if (ring.length < 4 || ring.length > 8 || T.vEdges[r].some((e) => T.edges[e].tris.length !== 2)) continue;
      const pr = at(r);
      if (pr.x < 200 || pr.y < 150 || pr.x > w - 200 || pr.y > h - 150) continue;
      for (const p of ring) for (const q of ring) {
        if (p >= q || T.edgeOf(p, q) >= 0) continue;
        const pp = at(p), pq = at(q);
        if (Math.hypot(pp.x - pq.x, pp.y - pq.y) < 50 || Math.hypot(pp.x - pr.x, pp.y - pr.y) < 25 || Math.hypot(pq.x - pr.x, pq.y - pr.y) < 25) continue;
        const sp = st.snap(Math.round(pp.x), Math.round(pp.y), { verts: true, edges: true, mid: true, loose: false });
        const sq = st.snap(Math.round(pq.x), Math.round(pq.y), { verts: true, edges: true, mid: true, loose: false });
        if (sp?.kind !== 'vertex' || sp.v !== p || sq?.kind !== 'vertex' || sq.v !== q) continue;
        // (the faces round r not all on one plane: a triangle p q r would not lie over them)
        const fs = [...new Set(T.vTris[r].map((k) => T.face[k]))];
        if (fs.every((f) => topo.coplanar(T, fs[0], f))) continue;
        return { p: { x: Math.round(pp.x), y: Math.round(pp.y) }, q: { x: Math.round(pq.x), y: Math.round(pq.y) } };
      }
    }
    return null;
  });
  check('two vertices round a bend found', !!bend);
  if (bend) {
    await key('l');
    const c0 = await camera(), t0 = await tris();
    await dragFrom(bend.p, bend.q);
    await shot('line-dragged');
    await release();
    const c1 = await camera(), t1 = await tris();
    await shot('line-dragged-triangle-closed');
    check('2a a line pressed, dragged and let go: the camera stays', c0.turn === c1.turn && c0.tilt === c1.tilt, `turn ${c0.turn.toFixed(3)} -> ${c1.turn.toFixed(3)}`);
    check('2b the line between two ends of edges that meet closes the triangle', t1 > t0, `${t0} -> ${t1}`);
    await key('Escape');
    await key(`${MOD}+z`);
    check('2c undone', (await tris()) === t0);
  }

  // 3 a rectangle on a flat panel, pulled, pushed
  const flat = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), sh = await import('/src/editor/carShapes.ts'), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    const cands = [];
    for (let k = 0; k < T.vOf.length / 3; k += 1) {
      if (T.mesh.id[k] < 0 || (T.mesh.pm[T.mesh.idx[k * 3] * 2] & 31) === 3) continue;
      const ps = [0, 1, 2].map((c) => at(T.vOf[k * 3 + c]));
      if (ps.some((p) => p.x < 220 || p.y < 160 || p.x > w - 220 || p.y > h - 160)) continue;
      const area = Math.abs((ps[1].x - ps[0].x) * (ps[2].y - ps[0].y) - (ps[2].x - ps[0].x) * (ps[1].y - ps[0].y)) / 2;
      if (area > 3000) cands.push({ k, ps, area });
    }
    // (the biggest on the picture first, seen at its middle)
    cands.sort((a, b) => b.area - a.area);
    for (const best of cands.slice(0, 40)) {
      const c = { x: Math.round((best.ps[0].x + best.ps[1].x + best.ps[2].x) / 3), y: Math.round((best.ps[0].y + best.ps[1].y + best.ps[2].y) / 3) };
      if (st.under(c.x, c.y, 0).ids.includes(T.mesh.id[best.k])) return { c, area: Math.round(best.area), region: sh.flatRegion(T, best.k).length };
    }
    return null;
  });
  check('a flat panel found', !!flat, flat && `${flat.area} px², a face of ${flat.region} triangles`);
  if (flat) {
    const d = Math.max(8, Math.round(Math.sqrt(flat.area) / 7));
    await key('Shift+R');
    let was = await geo();
    const t0 = await tris();
    await click({ x: flat.c.x - d, y: flat.c.y - d });
    await page.mouse.move(stage.x + flat.c.x + d, stage.y + flat.c.y + d * 0.6, { steps: 6 });
    await page.waitForTimeout(300);
    await shot('rectangle-drawn');
    await click({ x: flat.c.x + d, y: flat.c.y + d * 0.6 });
    const made = await opsSince(was), t1 = await tris();
    await shot('rectangle-made');
    check('3a a rectangle on a flat panel: cut into it (a delete and an add)', made.length === 2 && made[0].op === 2 && made[1].op === 5, `${JSON.stringify(made)}, ${t0} -> ${t1}`);
    // pulled out by a drag up the picture
    await key('p');
    was = await geo();
    await page.mouse.move(stage.x + flat.c.x, stage.y + flat.c.y - d * 0.2);
    await page.waitForTimeout(300);
    await shot('push-face-found');
    await dragFrom({ x: flat.c.x, y: flat.c.y - d * 0.2 }, { x: flat.c.x + 40, y: flat.c.y - d * 0.2 - 30 });
    await shot('push-dragging');
    await release();
    const pulled = await opsSince(was);
    await shot('rectangle-pulled');
    check('3b pulled by a drag: walls (a shape of 8) and a move', pulled.length === 2 && pulled[0].op === 11 && pulled[0].n === 8 && pulled[1].op === 1, JSON.stringify(pulled));
    // pushed in by a typed distance
    was = await geo();
    await click({ x: flat.c.x, y: flat.c.y - d * 0.2 });
    for (const k of ['-', '1', '5']) await page.keyboard.press(k);
    await page.waitForTimeout(200);
    await shot('push-typed');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const pushed = await opsSince(was);
    await shot('pushed-in-typed');
    const by = pushed.length ? await page.evaluate(([id, was]) => { const g = window.__accra.editor.store.getState().entities.cars.data[`${id}:g`]; return g.slice(-12); }, [CAR, was]) : null;
    check('3c pushed in by a typed -15', pushed.length === 2 && pushed[1].op === 1, `${JSON.stringify(pushed)}, move ${by ? by.filter((_, i) => i % 4 === 3).map((x) => x.toFixed(4)).join(' ') : '-'}`);
  }

  // 4 a circle where no flat face holds it: standing on its own
  const curve = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), sh = await import('/src/editor/carShapes.ts'), { w, h } = st.last;
    for (let y = 200; y < h - 200; y += 24) for (let x = 260; x < w - 260; x += 24) {
      const s = st.surfaceAt(x, y);
      if (!s || (T.mesh.pm[T.mesh.idx[s.k * 3] * 2] & 31) === 3) continue;
      const r = sh.flatRegion(T, s.k);
      if (r.length > 3) continue;
      const s2 = st.surfaceAt(x + 30, y), s3 = st.surfaceAt(x - 30, y + 30);
      if (!s2 || !s3 || (T.mesh.pm[T.mesh.idx[s2.k * 3] * 2] & 31) === 3) continue;
      return { x, y };
    }
    return null;
  });
  check('a curved place found', !!curve);
  if (curve) {
    // (the Shapes family of the toolbox: a click lists its tools; Circle chosen from the list)
    const btn = page.locator('.veh-win .fr-pal .fr-fam > button');
    await btn.click();
    await page.waitForTimeout(250);
    const items = await page.locator('.veh-win .fr-tray [role=menuitem]').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label')));
    await shot('shapes-group-open');
    await page.locator('.veh-win .fr-tray [role=menuitem][aria-label="Circle"]').click();
    await page.waitForTimeout(250);
    const inHand = await btn.evaluate((b) => b.classList.contains('on'));
    check('the Shapes family lists them, Circle chosen', items.join('|') === 'Rectangle|Circle|Polygon' && inHand && (await page.locator('.veh-win .fr-tray').count()) === 0, `${items.join(', ')}; in hand: ${inHand}`);
    const was = await geo();
    await dragFrom(curve, { x: curve.x + 30, y: curve.y + 4 });
    await shot('circle-dragged');
    await release();
    const made = await opsSince(was);
    await shot('circle-made');
    check('4 a circle on a curve: standing on its own, 22 triangles', made.length === 1 && made[0].op === 11 && made[0].n === 22, JSON.stringify(made));
    // 5 a polygon beside it, upright, pulled: its floor kept
    await key('n');
    const was2 = await geo();
    const c = { x: curve.x + 90 < stage.width - 200 ? curve.x + 90 : curve.x - 90, y: curve.y };
    await page.mouse.move(...to(c));
    await page.keyboard.down(MOD);
    await dragFrom(c, { x: c.x + 26, y: c.y + 9 });
    await shot('polygon-upright');
    await release();
    await page.keyboard.up(MOD);
    const poly = await opsSince(was2);
    check('5a a polygon (6 sides): 4 triangles', poly.length >= 1 && (poly[0].op === 11 ? poly[0].n === 4 : poly[0].op === 2), JSON.stringify(poly));
    if (poly.length) {
      await key('p');
      const was3 = await geo();
      await page.mouse.move(...to(c));
      await page.waitForTimeout(300);
      await dragFrom(c, { x: c.x, y: c.y - 40 });
      await release();
      const pulled = await opsSince(was3);
      await shot('polygon-pulled');
      const free = poly[0].op === 11;
      check(`5b the polygon pulled: ${free ? 'its floor kept (back), ' : ''}12 walls, a move`, pulled.length === (free ? 3 : 2) && (!free || pulled[0].op === 10) && pulled.at(-2).op === 11 && pulled.at(-2).n === 12 && pulled.at(-1).op === 1, JSON.stringify(pulled));
    }
  }

  // 7 Close: a vertex on a bend erased (a hole), two of its rim's edges that meet selected, closed from the menu
  const rim = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts'), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    for (let r = 0; r < T.nV; r++) {
      const es = T.vEdges[r];
      if (es.length < 3 || es.length > 9 || es.some((e) => T.edges[e].tris.length !== 2 || topo.hidden(T, e))) continue;
      const fs = [...new Set(T.vTris[r].map((k) => T.face[k]))];
      if (fs.every((f) => topo.coplanar(T, fs[0], f))) continue;
      const pr = at(r);
      if (pr.x < 260 || pr.y < 200 || pr.x > w - 260 || pr.y > h - 200) continue;
      if (!st.under(Math.round(pr.x), Math.round(pr.y), 0).ids.some((t) => T.vTris[r].some((k) => T.mesh.id[k] === t))) continue;
      const ring = es.map((e) => (T.edges[e].a === r ? T.edges[e].b : T.edges[e].a));
      if (ring.some((o) => { const q = at(o); return Math.hypot(q.x - pr.x, q.y - pr.y) < 16; })) continue;
      return { r: { x: Math.round(pr.x), y: Math.round(pr.y) }, ring: ring.map((o) => ({ o, p: at(o) })) };
    }
    return null;
  });
  check('a vertex on a bend to make a hole found', !!rim);
  if (rim) {
    await key('a');
    await click(rim.r);
    const t0 = await tris();
    await key('Delete');
    // (two rim edges that meet, at their middles where a click takes each)
    const pair = await page.evaluate(async () => {
      const st = window.__vehicleStage, T = st.topo(), V = st.camera.position.constructor;
      const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
      const rimE = T.edges.map((E, e) => e).filter((e) => T.edges[e].tris.length === 1 || T.edges[e].loose.length);
      const mid = (e) => { const a = at(T.edges[e].a), b = at(T.edges[e].b); return { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), L: Math.hypot(a.x - b.x, a.y - b.y) }; };
      const takes = (e) => { const m = mid(e); const s = st.snap(m.x, m.y, { verts: false, edges: true, mid: false, loose: true }); return m.L > 16 && s?.kind === 'edge' && s.e === e; };
      for (const e1 of rimE) for (const e2 of rimE) {
        if (e1 >= e2) continue;
        const A = T.edges[e1], B = T.edges[e2];
        const r = A.a === B.a || A.a === B.b ? A.a : A.b === B.a || A.b === B.b ? A.b : -1;
        if (r < 0 || !takes(e1) || !takes(e2)) continue;
        return [mid(e1), mid(e2)];
      }
      return null;
    });
    check('two rim edges that meet found', !!pair);
    if (pair) {
      await key('a');
      await page.locator('.veh-path-pick button', { hasText: 'Edges' }).click();
      await click(pair[0]);
      await page.keyboard.down(MOD); await click(pair[1]); await page.keyboard.up(MOD);
      const t1 = await tris();
      await page.mouse.click(stage.x + pair[1].x, stage.y + pair[1].y, { button: 'right' });
      await page.waitForTimeout(400);
      await shot('close-menu');
      const item = page.locator('.ctx-pane .ctx-item', { hasText: 'Close' }).first();
      const offered = await item.count() > 0, off = offered && (await item.getAttribute('class')).includes('ctx-item-off');
      if (offered && !off) await item.click(); else await key('Escape');
      await page.waitForTimeout(600);
      await shot('closed');
      const t2 = await tris();
      check('7a two edges that meet closed from the menu: a face', offered && !off && t2 === t1 + 1, `hole ${t0} -> ${t1}, closed -> ${t2}`);
      // the same two again: closed already, offered but not to be had
      await page.mouse.click(stage.x + pair[1].x, stage.y + pair[1].y, { button: 'right' });
      await page.waitForTimeout(400);
      const again = page.locator('.ctx-pane .ctx-item', { hasText: 'Close' }).first();
      const off2 = (await again.count()) > 0 && (await again.getAttribute('class')).includes('ctx-item-off');
      await key('Escape');
      check('7b closed already: Close offered, not to be had', off2);
      await key('Escape');
    }
  }

  // the edits, for the packer's check
  const rec = await geo();
  const drawn = await page.evaluate(() => { const m = window.__vehicleStage.mesh, o = {}; for (let k = 0; k < m.id.length; k++) { if (m.id[k] < 0) continue; const c = [0, 0, 0]; for (let j = 0; j < 3; j++) { const v = m.idx[k * 3 + j]; for (let q = 0; q < 3; q++) c[q] += m.pos[v * 3 + q] / 3; } o[m.id[k]] = c; } return o; });
  await writeFile(join(out, 'edits.json'), JSON.stringify({ car: CAR, g: rec, drawn }));
  console.log(`edits: ${rec.length} numbers, ${Object.keys(drawn).length} triangles drawn`);
  // 6 undone to where it began
  for (let i = 0; i < 12 && JSON.stringify(await geo()) !== JSON.stringify(start); i++) await key(`${MOD}+z`);
  check('6 undone to where it began', JSON.stringify(await geo()) === JSON.stringify(start));
  await shot('undone');
} catch (e) {
  console.error('stopped:', e.message.split('\n')[0]);
  fails++;
  const pg = browser.contexts()[0]?.pages()[0];
  if (pg) await pg.screenshot({ path: join(out, 'stopped.jpg'), type: 'jpeg', quality: 85 }).catch(() => {});
} finally {
  await browser.close();
}
// the packer: the same operations on the source, the triangles compared by id
try {
  const r = execFileSync('uv', ['run', 'python', '-c', `
import json, sys
sys.path.insert(0, '../tools/npc')
import numpy as np, carpack
j = json.load(open(${JSON.stringify(join(out, 'edits.json'))}))
cat = {c['id']: c for c in json.load(open('../public/data/v1/cars/cars.json'))['cars']}
carpack._edits = {j['car']: {'g': j['g']}}
m = carpack.load(cat[j['car']], 0)
cen = m['pos'][m['tri']].mean(1)
d = [float(np.linalg.norm(cen[i] - np.array(j['drawn'][str(int(t))]))) for i, t in enumerate(m['ids']) if str(int(t)) in j['drawn']]
print(json.dumps({'packer': len(m['ids']), 'editor': len(j['drawn']), 'both': len(d), 'worst_mm': round(max(d) * 1000, 3) if d else None}))
`], { cwd: join(ROOT, 'pipeline'), encoding: 'utf8' }).trim().split('\n').at(-1);
  const p = JSON.parse(r);
  const ok = p.packer === p.editor && p.both === p.editor && p.worst_mm !== null && p.worst_mm < 0.05;
  console.log(`${ok ? 'ok  ' : 'FAIL'} the packer does the same: ${r}`);
  if (!ok) fails++;
} catch (e) {
  console.log('FAIL the packer check:', e.message.split('\n').slice(0, 6).join(' | '));
  fails++;
}
console.log(errors.length ? `${errors.length} errors` : 'no errors', fails ? `${fails} checks failed` : 'all checks passed');
