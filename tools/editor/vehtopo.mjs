// The car editor's vertices, edges and line tool (src/editor/carTopo.ts; the vehicles' viewer's Edit tab), checked on the
// real GPU against a dev server, as SketchUp's rules have them, each by clicks on the picture where the page finds a
// place for it, with a picture and the triangles' count after each:
//   1 a vertex inside a flat panel erased: its faces heal into one (two triangles fewer, the hole none);
//   2 a vertex on a bend erased: its faces go (a hole, its rim's edges kept);
//   3 that hole closed with the line tool: lines between the rim's vertices, each closing loop of three a face;
//   4 a line from a vertex across a face to the middle of its far edge: the face (and the one beyond) split;
//   5 an edge between two flat faces erased: they join (no edge drawn between them, the same triangles);
//   6 two vertices merged: they meet, the triangles between go.
// Nothing is saved. Then the edits are written to a file for the packer's check (tools/npc/carpack.py the same ops).
//   node tools/editor/vehtopo.mjs --out=<dir> [--base=http://127.0.0.1:5187/] [--car=mercedes-benz-g-class-w263]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5187/';
const out = args.out ?? join(ROOT, 'docs/screens/looks/vehtopo');
const CAR = args.car ?? 'mercedes-benz-g-class-w263';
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
  const settled = () => page.waitForFunction(() => !document.querySelector('.fmod-stage .fmod-wait') && (!!document.querySelector('.veh-drawn') || !!document.querySelector('.veh-count')), null, { timeout: 120000, polling: 200 });
  await settled();
  await page.getByRole('tab', { name: 'Edit' }).click();
  await settled();
  // (the list and the dock shut: the car fills the picture)
  await page.evaluate(async () => (await import('/src/editor/frame/prefs.ts')).useFrame.setState({ listOpen: false }));
  while (await page.locator('.veh-win .fr-rail .fr-tl.on').count()) { await page.locator('.veh-win .fr-rail .fr-tl.on').first().click(); await page.waitForTimeout(120); }
  await page.waitForTimeout(600);
  const stage = await page.locator('.fmod-stage').boundingBox();
  // (closer: the car fills more of the picture, its vertices further apart on it)
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
  await page.mouse.wheel(0, -520);
  await page.waitForTimeout(500);
  let n = 0;
  const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.jpg`), type: 'jpeg', quality: 88 }); };
  // (the edited mesh's triangles, not the picture's: the selection's marks are drawn as triangles too)
  const tris = () => page.evaluate(() => Array.prototype.filter.call(window.__vehicleStage.mesh.id, (t) => t >= 0).length);
  const key = async (k) => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(k); await page.waitForTimeout(250); };
  const click = async (p) => { await page.mouse.move(stage.x + p.x, stage.y + p.y); await page.waitForTimeout(120); await page.mouse.click(stage.x + p.x, stage.y + p.y); await page.waitForTimeout(500); };
  const check = (what, ok, detail) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? `: ${detail}` : ''}`); if (!ok) fails++; };

  // (in the page: a vertex seen, inside the picture, its fan's faces all coplanar or not, its fan of `fan` triangles at
  // least; its place in the picture, and its ring of neighbours in order with theirs)
  const findVertex = (flat, fan) => page.evaluate(async ([flat, fan]) => {
    const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts');
    const V = st.camera.position.constructor, { w, h } = st.last, cands = [];
    for (let v = 0; v < T.nV; v++) {
      const ks = T.vTris[v];
      if (ks.length < fan || ks.length > 8 || T.vEdges[v].some((e) => T.edges[e].tris.length !== 2 || topo.hidden(T, e))) continue;
      const fs = [...new Set(ks.map((k) => T.face[k]))];
      const co = fs.every((f) => topo.coplanar(T, fs[0], f));
      if (co !== flat) continue;
      const p = st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
      if (p.x < 150 || p.y < 120 || p.x > w - 150 || p.y > h - 150) continue;
      // (its neighbours 16 px off at least, so a click takes it alone)
      let crowd = false;
      for (const e of T.vEdges[v]) { const E = T.edges[e], o = E.a === v ? E.b : E.a, q = st.screenOf(new V(T.vp[o * 3], T.vp[o * 3 + 1], T.vp[o * 3 + 2])); if (Math.hypot(q.x - p.x, q.y - p.y) < 16) crowd = true; }
      if (!crowd) cands.push({ v, p, ks });
    }
    // (seen: what is under it is one of its triangles; the nearest the middle first, sixty looked at)
    cands.sort((a, b) => Math.hypot(a.p.x - w / 2, a.p.y - h / 2) - Math.hypot(b.p.x - w / 2, b.p.y - h / 2));
    for (const { v, p, ks } of cands.slice(0, 60)) {
      const under = st.under(Math.round(p.x), Math.round(p.y), 0).ids;
      if (!under.some((t) => ks.some((k) => T.mesh.id[k] === t))) continue;
      const ring = T.vEdges[v].map((e) => (T.edges[e].a === v ? T.edges[e].b : T.edges[e].a)).map((o) => ({ o, p: st.screenOf(new V(T.vp[o * 3], T.vp[o * 3 + 1], T.vp[o * 3 + 2])) }));
      // (the ring in order round the vertex, as the picture has it)
      ring.sort((a, b) => Math.atan2(a.p.y - p.y, a.p.x - p.x) - Math.atan2(b.p.y - p.y, b.p.x - p.x));
      return { v, p: { x: p.x, y: p.y }, fan: ks.length, ring: ring.map((r) => ({ x: r.p.x, y: r.p.y })) };
    }
    return null;
  }, [flat, fan]);

  await shot('edit');
  // 1 a vertex in a flat panel
  const flatV = await findVertex(true, 4);
  check('a flat vertex found', !!flatV, flatV && `fan of ${flatV.fan}`);
  if (flatV) {
    await key('a');
    await click(flatV.p);
    await shot('flat-vertex-selected');
    const t0 = await tris();
    await key('Delete');
    await shot('flat-vertex-erased');
    const t1 = await tris();
    check('1 flat vertex erased: two triangles fewer, healed', t1 === t0 - 2, `${t0} -> ${t1}`);
  }
  // 2 a vertex on a bend: a hole; 3 closed with lines
  const bentV = await findVertex(false, 4);
  check('a vertex on a bend found', !!bentV, bentV && `fan of ${bentV.fan}`);
  if (bentV) {
    await key('a');
    await click(bentV.p);
    const t0 = await tris();
    await key('Delete');
    await shot('bent-vertex-erased');
    const t1 = await tris();
    check('2 vertex on a bend erased: its faces gone (a hole)', t1 === t0 - bentV.fan, `${t0} -> ${t1}`);
    // the ring closed by lines from its first vertex to each other one but the next: a fan of faces
    await key('l');
    const r = bentV.ring;
    let made = 0;
    for (let i = 2; i < r.length; i++) {
      const before = await tris();
      await key('l');
      await click(r[0]);
      await click(r[i]);
      if ((await tris()) > before) made++;
      else await key('Escape');
    }
    await shot('hole-closed-with-lines');
    const t2 = await tris();
    // (the line that closes the last but one loop closes the last too: a face each side, as SketchUp's)
    check('3 the hole closed with the line tool: a face each loop of three', t2 === t1 + r.length - 2, `${made} lines made faces, ${t2 - t1} faces of ${r.length - 2}, ${t1} -> ${t2}`);
  }
  // 4 a line across a face: from a vertex to the middle of the far edge of one of its triangles
  const across = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    let looked = 0;
    for (let k = 0; k < T.vOf.length / 3; k++) {
      if (T.mesh.id[k] < 0) continue;
      const [a, b, c] = [T.vOf[k * 3], T.vOf[k * 3 + 1], T.vOf[k * 3 + 2]], pa = at(a), pb = at(b), pc = at(c);
      const mid = { x: (pb.x + pc.x) / 2, y: (pb.y + pc.y) / 2 };
      if ([pa, pb, pc].some((p) => p.x < 200 || p.y < 150 || p.x > w - 200 || p.y > h - 150)) continue;
      // (big on the picture, its corners apart, seen at its middle and its far edge's middle)
      if (Math.hypot(pb.x - pc.x, pb.y - pc.y) < 60 || Math.hypot(pa.x - mid.x, pa.y - mid.y) < 60) continue;
      const cen = { x: (pa.x + pb.x + pc.x) / 3, y: (pa.y + pb.y + pc.y) / 3 };
      if (++looked > 80) return null;
      if (!st.under(Math.round(cen.x), Math.round(cen.y), 0).ids.includes(T.mesh.id[k])) continue;
      const s1 = st.snap(Math.round(pa.x), Math.round(pa.y), { verts: true, edges: true, mid: true, loose: false });
      const s2 = st.snap(Math.round(mid.x), Math.round(mid.y), { verts: true, edges: true, mid: true, loose: false });
      if (s1?.kind !== 'vertex' || s1.v !== a || s2?.kind !== 'edge' || !s2.mid || T.edgeOf(b, c) !== s2.e) continue;
      return { a: { x: Math.round(pa.x), y: Math.round(pa.y) }, mid: { x: Math.round(mid.x), y: Math.round(mid.y) }, beyond: T.edges[s2.e].tris.length };
    }
    return null;
  });
  check('a face to split found', !!across);
  if (across) {
    const t0 = await tris();
    await key('l');
    await click(across.a);
    await page.mouse.move(stage.x + across.mid.x, stage.y + across.mid.y);
    await page.waitForTimeout(300);
    await shot('line-across-a-face');
    await click(across.mid);
    await key('Escape');
    const t1 = await tris();
    check('4 a line across a face: it and the one beyond split', t1 === t0 + across.beyond, `${t0} -> ${t1}`);
  }
  // 5 an edge between two coplanar faces: they join, the same triangles, the edge hidden
  const flatE = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts'), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    for (let e = 0; e < T.edges.length; e++) {
      const E = T.edges[e];
      if (E.tris.length !== 2 || topo.hidden(T, e) || !topo.coplanar(T, T.face[E.tris[0]], T.face[E.tris[1]])) continue;
      const a = at(E.a), b = at(E.b), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (Math.hypot(a.x - b.x, a.y - b.y) < 60 || m.x < 200 || m.y < 150 || m.x > w - 200 || m.y > h - 150) continue;
      const s = st.snap(Math.round(m.x), Math.round(m.y), { verts: false, edges: true, mid: false, loose: true });
      if (s?.kind !== 'edge' || s.e !== e) continue;
      return { m: { x: Math.round(m.x), y: Math.round(m.y) }, visible: T.edges.filter((_, x) => !topo.hidden(T, x)).length };
    }
    return null;
  });
  check('an edge between coplanar faces found', !!flatE);
  if (flatE) {
    await key('a');
    await page.locator('.veh-path-pick button', { hasText: 'Edges' }).click();
    await click(flatE.m);
    await shot('flat-edge-selected');
    const t0 = await tris();
    await key('Delete');
    await shot('flat-edge-erased');
    const t1 = await tris();
    const vis = await page.evaluate(async () => { const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts'); return T.edges.filter((_, x) => !topo.hidden(T, x)).length; });
    check('5 an edge between coplanar faces erased: they join, the same triangles, one edge fewer seen', t1 === t0 && vis === flatE.visible - 1, `${t0} -> ${t1} triangles, ${flatE.visible} -> ${vis} edges seen`);
  }
  // 6 two vertices merged: an edge's ends (the menu's Merge)
  const edgeM = await page.evaluate(async () => {
    const st = window.__vehicleStage, T = st.topo(), topo = await import('/src/editor/carTopo.ts'), V = st.camera.position.constructor, { w, h } = st.last;
    const at = (v) => st.screenOf(new V(T.vp[v * 3], T.vp[v * 3 + 1], T.vp[v * 3 + 2]));
    for (let e = 0; e < T.edges.length; e++) {
      const E = T.edges[e];
      if (E.tris.length !== 2 || topo.hidden(T, e)) continue;
      const a = at(E.a), b = at(E.b), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (Math.hypot(a.x - b.x, a.y - b.y) < 50 || m.x < 200 || m.y < 150 || m.x > w - 200 || m.y > h - 150) continue;
      const s = st.snap(Math.round(m.x), Math.round(m.y), { verts: false, edges: true, mid: false, loose: true });
      if (s?.kind === 'edge' && s.e === e) return { m: { x: Math.round(m.x), y: Math.round(m.y) } };
    }
    return null;
  });
  if (edgeM) {
    await key('a');
    await page.locator('.veh-path-pick button', { hasText: 'Edges' }).click();
    await click(edgeM.m);
    const t0 = await tris();
    await page.mouse.click(stage.x + edgeM.m.x, stage.y + edgeM.m.y, { button: 'right' });
    await page.waitForTimeout(400);
    await shot('edge-menu');
    await page.locator('.ctx-pane .ctx-item', { hasText: 'Merge at their middle' }).first().click();
    await page.waitForTimeout(600);
    await shot('edge-merged');
    const t1 = await tris();
    check('6 an edge merged to a point: the two triangles on it gone', t1 === t0 - 2, `${t0} -> ${t1}`);
  }
  // 7 a vertex moved with the gizmo: the faces on it follow
  const moveV = await findVertex(true, 4) ?? await findVertex(false, 4);
  if (moveV) {
    await key('a');
    await page.locator('.veh-path-pick button', { hasText: 'Both' }).click();
    await click(moveV.p);
    await key('m');
    await page.waitForTimeout(400);
    const before = await page.evaluate(() => window.__accra.editor.store.getState().entities.cars.data);
    await page.evaluate(() => { const st = window.__vehicleStage; st.dragged(true); st.proxy.position.y += 0.06; st.moved(); st.dragged(false); });
    await page.waitForTimeout(700);
    await shot('vertex-moved');
    const rec = await page.evaluate((id) => window.__accra.editor.store.getState().entities.cars.data[`${id}:g`], CAR);
    const was = before[`${CAR}:g`] ?? [];
    check('7 a vertex moved with the gizmo: a vmove of its corners', rec.length > was.length && rec[was.length] === 6 && rec[was.length + 1] >= 3, `op ${rec[was.length]}, ${rec[was.length + 1]} corners`);
  }
  // the edits, for the packer's check
  const rec = await page.evaluate((id) => window.__accra.editor.store.getState().entities.cars.data[`${id}:g`], CAR);
  const drawn = await page.evaluate(() => { const m = window.__vehicleStage.mesh, out = {}; for (let k = 0; k < m.id.length; k++) { if (m.id[k] < 0) continue; const c = [0, 0, 0]; for (let j = 0; j < 3; j++) { const v = m.idx[k * 3 + j]; for (let q = 0; q < 3; q++) c[q] += m.pos[v * 3 + q] / 3; } out[m.id[k]] = c; } return out; });
  await writeFile(join(out, 'edits.json'), JSON.stringify({ car: CAR, g: rec, drawn }));
  console.log(`edits: ${rec?.length ?? 0} numbers, ${Object.keys(drawn).length} triangles drawn (${join(out, 'edits.json')})`);
} catch (e) {
  console.error('stopped:', e.message.split('\n')[0]);
  fails++;
  const pg = browser.contexts()[0]?.pages()[0];
  if (pg) await pg.screenshot({ path: join(out, 'stopped.jpg'), type: 'jpeg', quality: 85 }).catch(() => {});
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} errors` : 'no errors', fails ? `${fails} checks failed` : 'all checks passed');
