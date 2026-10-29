// Node editing of the city's walls and roads in the editor (Kobina, 16 Oct 2026), checked on the real GPU against a
// dev server, with the pointer as he would use it:
//   walls  block 43,9 isolated, a wall picked by a click: its corner handles show; one dragged along the ground moves
//          that corner (the wall's edit gets its line, the block's walls are made again); the whole wall moved as the
//          gizmo does; a double-click on the wall adds a corner, on a corner takes it out; undone, no edit is left
//   roads  a road with a junction in its middle picked by a click: its line and a handle on every node show; a node
//          dragged moves (a node edit, its ghost drawn); the junction's node dragged moves it for every road there; two
//          nodes picked (click, Shift-click) make a stretch whose lanes and lights are changed in Properties; a
//          double-click on the road adds a node, on it takes it out; a bus stop at a node; undone, no edit is left
//          (--index=<file>: the editor road index served in place of public/data/v1/ways-edit.json, e.g. one with node ids;
//          --dump=<file>: the city edits as the editor would save them, written there before the undo, with the stretch
//          also given sides, palms and a centre line, and a junction's signals taken away: for tools/roads/sandbox.py)
// Nothing is saved to public/edits. Screenshots into docs/screens/<out>/ (kept out of git).
//   node tools/editor/nodecheck.mjs [--base=http://localhost:5191/] [--steps=walls,roads] [--index=<file>] [--out=editor-nodes]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5191/';
const steps = new Set((args.steps ?? 'walls').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-nodes');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  if (args.index) {
    const body = await readFile(args.index);
    await page.context().route('**/data/v1/ways-edit.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body }));
  }
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}?q=high#@5.5458,-0.1932,60,50,-30`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  /** a ground point (local metres) `up` metres above the ground, on screen */
  const screenOf = (x, y, up) => page.evaluate(([x, y, up]) => {
    const h = window.__accra.editor.host, c = h.canvas.getBoundingClientRect();
    const v = h.camera.position.clone().set(x, h.terrain.heightAt(x, y) + up, -y).project(h.camera);
    return { x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height, on: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 };
  }, [x, y, up]);
  const handles = () => page.evaluate(() => { const o = window.__accra.editor.host.overlay.getObjectByName('editor_outline_handles'); return o?.visible ? o.geometry.attributes.position.count : 0; });

  if (steps.has('walls')) {
    const key = '43,9';
    await page.evaluate((k) => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); s.setBlocks([k]); s.isolate([k]); }, key);
    await page.waitForTimeout(3000);
    await page.evaluate(() => window.__accra.idle(30000));
    // the longest wall with three corners or more, the camera low over it
    const w = await page.evaluate(async (k) => {
      const d = await (await import('/src/editor/blockData.ts')).blockWalls(k);
      if (!d) return null;
      let bi = -1, bl = 0;
      for (let i = 0; i < d.n; i++) {
        if (d.at[i + 1] - d.at[i] < 6) continue;
        let l = 0;
        for (let k = d.at[i]; k + 3 < d.at[i + 1]; k += 2) l += Math.hypot(d.pts[k + 2] - d.pts[k], d.pts[k + 3] - d.pts[k + 1]);
        if (l > bl && l < 120) { bl = l; bi = i; }
      }
      const pts = [];
      for (let k = d.at[bi]; k < d.at[bi + 1]; k += 2) pts.push([d.pts[k], d.pts[k + 1]]);
      return { n: d.n, i: bi, pts, h: d.h[bi], len: bl };
    }, key);
    console.log(`walls: block ${key} has ${w?.n} walls; wall ${w?.i}: ${w?.pts.length} corners, ${w?.len.toFixed(0)} m, ${w?.h} m high`);
    if (w && w.i >= 0) {
      const mx = w.pts.reduce((a, p) => a + p[0], 0) / w.pts.length, my = w.pts.reduce((a, p) => a + p[1], 0) / w.pts.length;
      await page.evaluate(async ([x, y, r]) => { const h = window.__accra.editor.host; h.cam.flyTo(h.cam.viewOf(x, y, Math.max(25, r * 1.1), 60, 55)); await new Promise((res) => setTimeout(res, 2500)); await window.__accra.idle(30000); }, [mx, my, w.len / 2]);
      // a click on the wall's middle (a segment's middle the pick lands on)
      let at = null;
      for (let k = 0; k + 1 < w.pts.length && !at; k++) {
        const x = (w.pts[k][0] + w.pts[k + 1][0]) / 2, y = (w.pts[k][1] + w.pts[k + 1][1]) / 2, s = await screenOf(x, y, w.h * 0.5);
        if (!s.on) continue;
        const ok = await page.evaluate(([sx, sy, x, y]) => { const p = window.__accra.editor.host.pick(sx, sy); return !!p && Math.hypot(p.x - x, -p.z - y) < 0.5; }, [s.x, s.y, x, y]);
        if (ok) at = s;
      }
      check(!!at, 'a point of the wall is in sight');
      if (at) await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(700);
      const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
      check(id === `wall:${key}:${w.i}`, `a click picks the wall (${id})`);
      const nh = await handles();
      check(nh === w.pts.length, `its ${w.pts.length} corners have handles (${nh})`);
      const outline = await page.evaluate(() => window.__accra.editor.host.overlay.getObjectByName('editor_outline_path')?.visible ?? false);
      check(outline, 'its line is drawn');
      const c0 = await screenOf(w.pts[0][0], w.pts[0][1], 0.8);
      await page.mouse.move(c0.x, c0.y);
      await page.waitForTimeout(100);
      check(/data:image\/svg/.test(await page.evaluate(() => window.__accra.editor.host.canvas.style.cursor)), 'over a corner the node cursor');
      await shot('1-wall-picked');

      // corner 1 dragged 80 px to the right along the ground
      const c1 = await screenOf(w.pts[1][0], w.pts[1][1], 0.8);
      await page.mouse.move(c1.x, c1.y);
      await page.mouse.down();
      for (let k = 1; k <= 8; k++) { await page.mouse.move(c1.x + k * 10, c1.y); await page.waitForTimeout(30); }
      await page.mouse.up();
      await page.waitForTimeout(600);
      const ed1 = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
      const d1 = ed1?.pts ? Math.hypot(ed1.pts[1][0] - w.pts[1][0], ed1.pts[1][1] - w.pts[1][1]) : 0;
      const still = ed1?.pts ? Math.max(...ed1.pts.map((p, k) => (k === 1 ? 0 : Math.hypot(p[0] - w.pts[k][0], p[1] - w.pts[k][1])))) : 99;
      check(!!ed1?.pts && d1 > 1 && still < 0.05, `dragging corner 1 moves it ${d1.toFixed(1)} m, the others stay (${still.toFixed(3)} m)`);
      check(await page.evaluate((id) => window.__accra.editor.store.getState().selectedIds[0] === id, id), 'the wall stays selected');
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__accra.idle(30000));
      await shot('2-corner-dragged');

      // the whole wall moved 4 m east and turned, as the gizmo does
      await page.evaluate((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('Move wall'); s.updateEntity(id, { position: [e.position[0] + 4, e.position[1], e.position[2]] }); }, id);
      await page.waitForTimeout(400);
      const ed2 = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
      const shift = ed2?.pts ? ed2.pts.map((p, k) => p[0] - ed1.pts[k][0]) : [];
      check(shift.length && shift.every((s) => Math.abs(s - 4) < 0.05), `moving the wall moves every corner 4 m east (${shift.map((s) => s.toFixed(2)).join(' ')})`);
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__accra.idle(30000));
      await shot('3-wall-moved');

      // a double-click on the wall between corners 0 and 1 adds one; a double-click on it takes it out
      const n0 = ed2.pts.length;
      const mid = [(ed2.pts[0][0] + ed2.pts[1][0]) / 2, (ed2.pts[0][1] + ed2.pts[1][1]) / 2];
      const sm = await screenOf(mid[0], mid[1], w.h * 0.5);
      await page.mouse.dblclick(sm.x, sm.y);
      await page.waitForTimeout(600);
      const ed3 = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
      check(ed3?.pts?.length === n0 + 1, `a double-click on the wall adds a corner (${n0} -> ${ed3?.pts?.length})`);
      const added = ed3.pts[1], sa = await screenOf(added[0], added[1], 0.8);
      await page.mouse.dblclick(sa.x, sa.y);
      await page.waitForTimeout(600);
      const ed4 = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
      check(ed4?.pts?.length === n0, `a double-click on a corner takes it out (${ed3?.pts?.length} -> ${ed4?.pts?.length})`);
      const tris = await page.evaluate(() => window.__accra.stats().layers?.walls?.tris ?? null);
      console.log('  walls layer triangles', tris);

      // undone to the start: no edit
      for (let k = 0; k < 12; k++) {
        const left = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
        if (!left) break;
        await page.evaluate(() => window.__accra.editor.store.getState().undo());
        await page.waitForTimeout(200);
      }
      const ed5 = await page.evaluate(([k, i]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.walls?.edits?.[i] ?? null, [key, w.i]);
      check(!ed5, `undo takes the edits back (${JSON.stringify(ed5)})`);
      await page.waitForTimeout(1500);
      await shot('4-undone');
    }
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.isolate([]); });
  }

  if (steps.has('water')) {
    // a water body of the city picked: its path and its nodes, the nodes drawn over the path; the node cursor over one;
    // a node picked turns green
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); s.isolate([]); });
    const body = await page.evaluate(() => {
      const s = window.__accra.editor.store.getState(), c = window.__accra.editor.host.camera.position;
      let best = null;
      for (const e of Object.values(s.entities)) {
        const q = e.kind === 'water' && e.data.body === true && e.data.shape !== 'river' ? e.data.pts : null;
        if (!q || q.length < 6 || q.length > 80) continue;
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const r = Math.max(x1 - x0, y1 - y0), d = Math.hypot((x0 + x1) / 2 - c.x, (y0 + y1) / 2 + c.z);
        if (r < 40 || r > 400) continue;
        if (!best || d < best.d) best = { id: e.id, name: e.name, pts: q, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r, d };
      }
      return best;
    });
    check(!!body, `a water body to pick (${body ? `${body.name}, ${body.pts.length} nodes, ${body.r.toFixed(0)} m across` : 'none'})`);
    if (body) {
      await page.evaluate(async ([x, y, r]) => { const h = window.__accra.editor.host; h.cam.flyTo(h.cam.viewOf(x, y, 20, Math.max(60, r * 0.9), Math.max(40, r * 0.6))); await new Promise((res) => setTimeout(res, 2500)); await window.__accra.idle(30000); }, [body.cx, body.cy, body.r]);
      await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), body.id);
      await page.waitForTimeout(700);
      const order = await page.evaluate(() => {
        const ov = window.__accra.editor.host.overlay, p = ov.getObjectByName('editor_outline_path'), n = ov.getObjectByName('editor_outline_handles');
        return { path: !!p?.visible, nodes: n?.visible ? n.geometry.attributes.position.count : 0, pathGroup: p?.renderOrder ?? null, pathLines: p ? p.children.map((c) => c.renderOrder) : [], nodeOrder: n?.renderOrder ?? null };
      });
      check(order.path && order.nodes === body.pts.length && order.pathGroup === 0 && order.nodeOrder > Math.max(...order.pathLines),
        `its path and ${order.nodes} nodes, the nodes drawn after the path (group ${order.pathGroup}, path ${order.pathLines.join('/')}, nodes ${order.nodeOrder})`);
      await shot('9-water-picked');
      const n0 = await screenOf(body.pts[0][0], body.pts[0][1], 0.8);
      await page.mouse.move(n0.x, n0.y);
      await page.waitForTimeout(100);
      check(/data:image\/svg/.test(await page.evaluate(() => window.__accra.editor.host.canvas.style.cursor)), 'over a node the node cursor');
      await page.mouse.click(n0.x, n0.y);
      await page.waitForTimeout(400);
      const picked = await page.evaluate(async () => (await import('/src/editor/draw.ts')).pickedNodes());
      check(picked.length === 1 && picked[0] === 0, `a click picks the node (${JSON.stringify(picked)})`);
      await page.mouse.move(n0.x + 200, n0.y + 120);
      await shot('10-water-node-picked');
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }

  if (steps.has('roads')) {
    // (what the edits file already holds: the undos below come back to it, not to nothing)
    const edits0 = await page.evaluate(() => { const c = window.__accra.editor.host.cityEdits.data; return JSON.stringify({ roads: c.roads, nodes: c.nodes ?? [], signals: c.signals ?? [] }); });
    await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.setTool('select'); s.isolate([]); });
    // the index, and a road in it to work on: a residential or tertiary road of 6 to 30 nodes, 80 to 400 m long, with
    // a junction in its middle and plain nodes either side of it, near where the check started
    const road = await page.evaluate(async () => {
      const re = await import('/src/editor/roadEdit.ts');
      const cr = await import('/src/editor/modules/cityRoads.tsx');
      await cr.indexReady();
      const ix = re.roadIndex, p = ix.p, h = window.__accra.editor.host, c = h.camera.position;
      const seen = new Set();
      let best = null;
      for (let k = 0; k < p.id.length; k++) {
        const id = p.id[k];
        if (seen.has(id) || ![4, 10, 11].includes(p.cls[k])) continue;
        seen.add(id);
        const ns = ix.wayNodes(id);
        if (ns.length < 6 || ns.length > 30 || ns.some((n) => !Number.isFinite(n.id))) continue;
        let len = 0;
        for (let i = 1; i < ns.length; i++) len += Math.hypot(ns[i].x - ns[i - 1].x, ns[i].y - ns[i - 1].y);
        if (len < 80 || len > 400) continue;
        const mid = ns.slice(2, -2), j = mid.findIndex((n) => ix.waysOf(n.id).length >= 2);
        if (j < 0) continue;
        const ji = j + 2;
        const plain = ns.findIndex((n, i) => i > 0 && i < ns.length - 1 && i !== ji && ix.waysOf(n.id).length === 1);
        if (plain < 0) continue;
        const d = Math.hypot(ns[ji].x - c.x, ns[ji].y + c.z);
        if (!best || d < best.d) best = { d, way: id, n: ns.map((n) => [n.id, n.x, n.y]), ji, plain, len, name: ix.byId.get(id)[0].name, cls: p.cls[k], hasNodes: ix.hasNodes };
      }
      return best;
    });
    check(!!road && road.hasNodes, `a road to work on, and an index with node ids (${road ? `way ${road.way} ${road.name ?? ''} cls ${road.cls}, ${road.n.length} nodes, ${road.len.toFixed(0)} m, ${road.d.toFixed(0)} m off` : 'none'})`);
    if (road) {
      const J = road.n[road.ji], P = road.n[road.plain];
      await page.evaluate(async ([x, y]) => { const h = window.__accra.editor.host; h.cam.flyTo(h.cam.viewOf(x, y, 20, 110, 70)); await new Promise((r) => setTimeout(r, 2500)); await window.__accra.idle(30000); }, [J[1], J[2]]);
      // a click on the road, between two of its nodes away from the junction
      const k = road.plain === 0 ? 1 : road.plain;
      const A = road.n[k - 1], B = road.n[k];
      const at = await screenOf((A[1] + B[1]) / 2, (A[2] + B[2]) / 2, 0);
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(800);
      const id = await page.evaluate(() => window.__accra.editor.store.getState().selectedIds[0]);
      check(id === `rway:${road.way}`, `a click on the road picks it (${id})`);
      const counts = await page.evaluate(() => {
        const ov = window.__accra.editor.host.overlay, n = ov.getObjectByName('editor_road_nodes'), l = ov.getObjectByName('editor_road_picked');
        return { nodes: n?.visible ? n.geometry.attributes.position.count : 0, line: !!l?.visible };
      });
      check(counts.nodes === road.n.length && counts.line, `its line and a handle on each of its ${road.n.length} nodes (${counts.nodes}, line ${counts.line})`);
      await shot('5-road-picked');
      // the pointer over a node shows the grab hand, off it the tool's cursor
      const hv = await screenOf(P[1], P[2], 0.6);
      await page.mouse.move(hv.x, hv.y);
      await page.waitForTimeout(100);
      const curOn = await page.evaluate(() => window.__accra.editor.host.canvas.style.cursor);
      await page.mouse.move(hv.x + 120, hv.y + 90);
      await page.waitForTimeout(100);
      const curOff = await page.evaluate(() => window.__accra.editor.host.canvas.style.cursor);
      check(/data:image\/svg/.test(curOn) && curOff === '', `over a node the node cursor (${curOn.slice(0, 30)}...), off it the tool's ('${curOff}')`);

      const drag = async (x, y, dx, dy) => {
        const s0 = await screenOf(x, y, 0.6);
        await page.mouse.move(s0.x, s0.y);
        await page.mouse.down();
        for (let i = 1; i <= 8; i++) { await page.mouse.move(s0.x + (dx * i) / 8, s0.y + (dy * i) / 8); await page.waitForTimeout(30); }
        await page.mouse.up();
        await page.waitForTimeout(500);
      };
      const nodesNow = () => page.evaluate(() => window.__accra.editor.host.cityEdits.data.nodes ?? []);
      // a plain node dragged
      await drag(P[1], P[2], 50, 30);
      let ne = await nodesNow();
      const mp = ne.find((n) => n.id === P[0]);
      check(!!mp && Math.hypot(mp.x - P[1], mp.y - P[2]) > 1, `dragging a node moves it (${mp ? Math.hypot(mp.x - P[1], mp.y - P[2]).toFixed(1) : 0} m)`);
      // the junction dragged: every road through it follows (its ghost)
      await drag(J[1], J[2], -40, 40);
      ne = await nodesNow();
      const mj = ne.find((n) => n.id === J[0]);
      const others = await page.evaluate(async (nid) => (await import('/src/editor/roadEdit.ts')).roadIndex.waysOf(nid), J[0]);
      check(!!mj && others.length >= 2, `dragging the junction moves it for the ${others.length} roads there`);
      await page.waitForTimeout(800);
      const ghost = await page.evaluate(() => { const g = window.__accra.editor.host.scene.getObjectByName('editor_road_ghosts'); return g?.visible ? g.geometry.index.count : 0; });
      check(ghost > 0, `the moved roads' ghosts are drawn (${ghost / 3} triangles)`);
      await shot('6-nodes-moved');

      // the road's nodes as they are now (two have moved)
      const now = await page.evaluate(async (w) => (await import('/src/editor/roadEdit.ts')).nowNodes(w).map((n) => [n.id, n.x, n.y]), road.way);
      // a stretch: click the node two before the junction, Shift-click the one two after it (both in sight)
      const jn = now.findIndex((n) => n[0] === J[0]);
      const s1 = now[Math.max(1, jn - 2)], s2 = now[Math.min(now.length - 2, jn + 2)];
      const span = now.indexOf(s2) - now.indexOf(s1) + 1;
      const c1 = await screenOf(s1[1], s1[2], 0.6), c2 = await screenOf(s2[1], s2[2], 0.6);
      await page.mouse.click(c1.x, c1.y);
      await page.waitForTimeout(300);
      await page.keyboard.down('Shift');
      await page.mouse.click(c2.x, c2.y);
      await page.keyboard.up('Shift');
      await page.waitForTimeout(500);
      const sel = await page.evaluate(async () => (await import('/src/editor/roadEdit.ts')).nodeSelection());
      check(sel.ids.length === span, `click and Shift-click pick the nodes from one to the other (${sel.ids.length} of ${span})`);
      // lanes and lights for the stretch, through the panel's controls
      const lanesBefore = await page.evaluate(() => window.__accra.editor.host.cityEdits.data.roads.length);
      await page.evaluate(async () => {
        const re = await import('/src/editor/roadEdit.ts');
        const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0]];
        re.patchScope(re.scopeFor(e), (b) => ({ ...b, lanes: 4, width: 13 }), 'Road lanes');
      });
      const lightSel = page.locator('.field', { hasText: 'Lights' }).locator('select').first();
      if (await lightSel.count()) await lightSel.selectOption('solar');
      await page.waitForTimeout(600);
      const roads = await page.evaluate(() => window.__accra.editor.host.cityEdits.data.roads);
      const st = roads.find((r) => r.way === road.way && r.n0 !== undefined);
      check(lanesBefore === 0 && !!st && st.n0 === s1[0] && st.n1 === s2[0] && st.lanes === 4 && st.lights?.kind === 'solar',
        `the stretch's edit: nodes ${st?.n0}..${st?.n1}, lanes ${st?.lanes}, lights ${st?.lights?.kind} ${st?.lights?.side} ${st?.lights?.spacing}`);
      await page.waitForTimeout(800);
      await shot('7-stretch-edited');

      // a node added by a double-click on the road, then taken out by a double-click on it
      const a2 = now[jn - 1], b2 = now[jn - 2];
      const nBefore = (await nodesNow()).length;
      const md = await screenOf((a2[1] + b2[1]) / 2, (a2[2] + b2[2]) / 2, 0);
      await page.mouse.dblclick(md.x, md.y);
      await page.waitForTimeout(600);
      ne = await nodesNow();
      const added = ne.find((n) => n.way === road.way);
      check(ne.length === nBefore + 1 && !!added, `a double-click on the road adds a node (${added ? `after ${added.after}` : 'none'})`);
      if (added) {
        const sa = await screenOf(added.x, added.y, 0.6);
        await page.mouse.dblclick(sa.x, sa.y);
        await page.waitForTimeout(600);
        ne = await nodesNow();
        check(!ne.some((n) => n.id === added.id), 'a double-click on the added node takes it out');
      }
      // a bus stop at a node
      const cp = await screenOf(s1[1], s1[2], 0.6);
      await page.mouse.click(cp.x, cp.y);
      await page.waitForTimeout(400);
      const one = await page.evaluate(async () => (await import('/src/editor/roadEdit.ts')).nodeSelection().ids.length);
      const stopBtn = page.getByRole('button', { name: /Bus stop at the node picked/ });
      if (one === 1 && await stopBtn.count()) await stopBtn.click();
      await page.waitForTimeout(500);
      const whole = await page.evaluate((w) => window.__accra.editor.host.cityEdits.data.roads.find((r) => r.way === w && r.n0 === undefined), road.way);
      check(!!whole?.stops?.length, `a bus stop at the node picked (${JSON.stringify(whole?.stops ?? null)})`);
      await page.waitForTimeout(800);
      await shot('8-bus-stop');

      if (args.dump) {
        // more of the panel's work on the stretch, and the junction's signals off, then the file as Save writes it
        await page.evaluate(async (jid) => {
          const re = await import('/src/editor/roadEdit.ts'), s = window.__accra.editor.store.getState();
          const st = Object.values(s.entities).find((e) => re.isEdit(e) && e.data.r.n0 !== undefined);
          if (st) re.patchScope(re.scopeFor(st), (b) => ({ ...b, oneway: true, sides: { l: { kerb: 2, walk: 2.4, walkMat: 'concrete', drain: 'slab' }, r: { walk: 0, guard: true } },
            marks: { centre: 'none', edges: true }, trees: { side: 'both', spacing: 10, size: 1.1 }, trade: false }), 'Stretch');
          s.pushHistory('Signals');
          re.setSignalRow(jid, false);
        }, J[0]);
        await page.waitForTimeout(400);
        const json = await page.evaluate(() => window.__accra.editor.host.cityEdits.json());
        await writeFile(args.dump, json);
        console.log('  the edits written to', args.dump, `(${json.length} bytes)`);
      }
      // all undone
      const editsNow = () => page.evaluate(() => { const c = window.__accra.editor.host.cityEdits.data; return JSON.stringify({ roads: c.roads, nodes: c.nodes ?? [], signals: c.signals ?? [] }); });
      for (let i = 0; i < 30; i++) {
        if (await editsNow() === edits0) break;
        await page.evaluate(() => window.__accra.editor.store.getState().undo());
        await page.waitForTimeout(150);
      }
      const left = await page.evaluate(() => { const c = window.__accra.editor.host.cityEdits.data; return { roads: c.roads.length, nodes: c.nodes?.length ?? 0, signals: c.signals?.length ?? 0 }; });
      check(await editsNow() === edits0, `undo takes every edit back to what the file held (${JSON.stringify(left)}, as at the start: ${JSON.parse(edits0).nodes.length} nodes, ${JSON.parse(edits0).roads.length} roads)`);
    }
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
  }
} finally {
  await browser.close();
}
const relevant = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
console.log(relevant.length ? `page errors:\n  ${relevant.slice(0, 8).join('\n  ')}` : 'no page errors');
console.log(fail.length ? `${fail.length} failed` : 'all passed');
process.exit(fail.length || relevant.length ? 1 : 0);
