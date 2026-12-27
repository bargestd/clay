// The city's road surfaces and dropped kerbs edited in the editor (Kobina, 25 Oct 2026: src/editor/modules/surfaces.tsx,
// drops.tsx), checked on the real GPU against a dev server by clicks as he would make them, round Danquah Circle in Osu:
// a pavement picked with a click on it, a corner of it rounded from the context menu (the kerb by it going round too),
// its material and paving changed, taken out with Delete and brought back with undo; a dirt ground picked where the
// city has laterite; a surface and a pavement drawn with their tools; a dropped kerb put on a kerb with its tool.
// Screenshots of each. Nothing is saved.
//   node tools/streetedit/surfacecheck.mjs [--base=http://127.0.0.1:5193/] [--out=<dir>] [--only=pave,dirt,draw,drop]
import { mkdir } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = args.out ? (isAbsolute(args.out) ? args.out : join(ROOT, args.out)) : join(ROOT, 'docs/screens/street-surfaces');
const only = args.only ? args.only.split(',') : null;
const want = (k) => !only || only.includes(k);
await mkdir(out, { recursive: true });
const J = [args.x ? Number(args.x) : 4209.8, args.y ? Number(args.y) : -5449.5];
/** a laterite road (Labadi): its block has dirt grounds */
const D = [5200, -4797.1];
const browser = await launchGpuBrowser();
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
const inside = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const area = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], n = r[(i + 1) % r.length]; a += p[0] * n[1] - n[0] * p[1]; } return a / 2; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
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
  const screen = (x, y, dz = 0) => page.evaluate(async ([x, y, dz]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y) + dz, -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, [x, y, dz]);
  const selected = () => page.evaluate(() => { const s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? '']; return e ? { id: e.id, kind: e.kind, name: e.name, data: e.data } : null; });
  const tool = (t) => page.evaluate((t) => window.__accra.editor.store.getState().setTool(t), t);
  const del = (id) => page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), id);
  const undo = () => page.evaluate(() => window.__accra.editor.store.getState().undo());
  const setData = (id, k, v, label) => page.evaluate(([id, k, v, label]) => { const st = window.__accra.editor.store.getState(), e = st.entities[id]; st.pushHistory(label); st.updateEntity(id, { data: { ...e.data, [k]: v } }); }, [id, k, v, label]);
  const edits = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__accra.editor.host.worldEdits.data)));
  const keyOf = (x, y) => page.evaluate(([x, y]) => { const f = window.__accra.editor.host.frame; return `${Math.floor((x - f.detail[0]) / f.chunk)},${Math.floor((y - f.detail[1]) / f.chunk)}`; }, [x, y]);
  const bits = (key) => page.evaluate(async (key) => {
    const { blockRoadBits } = await import('/src/editor/blockData.ts');
    const b = await blockRoadBits(key);
    if (!b) return null;
    const surf = [];
    for (let j = 0; j < b.sn; j++) {
      const rings = [];
      for (let r = b.sRing[j]; r < b.sRing[j + 1]; r++) { const q = []; for (let i = b.rAt[r]; i < b.rAt[r + 1]; i += 2) q.push([b.sPts[i], b.sPts[i + 1]]); rings.push(q); }
      surf.push({ j, kind: b.sKind[j], mat: b.sMat[j], rings });
    }
    return { surf, kn: b.kn, kIdx: [...b.kIdx], kPts: [...b.kPts], kAt: [...b.kAt] };
  }, key);
  const shot = (name) => page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });
  const click = async (x, y, dz) => { const [sx, sy] = await screen(x, y, dz); await page.mouse.click(sx, sy); await page.waitForTimeout(700); };
  const idle = async () => { await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(1200); };

  const key0 = await keyOf(J[0], J[1]), b0 = await bits(key0);
  const pavements = b0?.surf.filter((s) => s.kind === 1) ?? [];
  check(pavements.length > 0, `block ${key0}: ${b0?.surf.length} surfaces read, ${pavements.length} pavements`);

  // ---- a pavement: picked, a corner rounded (its kerb with it), made of concrete, paved anew, deleted, undone
  if (want('pave') && pavements.length) {
    // a convex corner of a pavement near the junction with a kerb corner by it (within 0.6 m)
    const kv = [];
    for (let k = 0; k < b0.kn; k++) for (let i = b0.kAt[k] + 2; i + 2 < b0.kAt[k + 1]; i += 2) kv.push([b0.kPts[i], b0.kPts[i + 1]]);
    let best = null;
    for (const s of pavements) {
      const r = s.rings[0], ccw = area(r) > 0;
      r.forEach((v, k) => {
        const a = r[(k - 1 + r.length) % r.length], c = r[(k + 1) % r.length];
        const turn = (v[0] - a[0]) * (c[1] - v[1]) - (v[1] - a[1]) * (c[0] - v[0]);
        if ((turn > 0) !== ccw || Math.hypot(v[0] - a[0], v[1] - a[1]) < 2 || Math.hypot(c[0] - v[0], c[1] - v[1]) < 2) return;
        const kd = Math.min(...kv.map((p) => Math.hypot(p[0] - v[0], p[1] - v[1])));
        const d = Math.hypot(v[0] - J[0], v[1] - J[1]);
        if (kd < 0.6 && d < 150 && (!best || d < best.d)) {
          // a point inside it, along the corner's bisector
          let bx = (a[0] - v[0]) / Math.hypot(a[0] - v[0], a[1] - v[1]) + (c[0] - v[0]) / Math.hypot(c[0] - v[0], c[1] - v[1]);
          let by = (a[1] - v[1]) / Math.hypot(a[0] - v[0], a[1] - v[1]) + (c[1] - v[1]) / Math.hypot(c[0] - v[0], c[1] - v[1]);
          const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
          const ix = v[0] + bx * 0.9, iy = v[1] + by * 0.9;
          if (inside(ix, iy, r)) best = { j: s.j, k, v, ix, iy, bx, by, d, kd };
        }
      });
    }
    if (best) {
      console.log(`  pavement ${best.j}, corner ${best.k} at ${best.v.map((n) => n.toFixed(1))}, a kerb corner ${best.kd.toFixed(2)} m from it`);
      await look(best.v[0] + best.bx * 7 - best.by * 3, best.v[1] + best.by * 7 + best.bx * 3, 7, best.v[0], best.v[1], 0);
      await tool('select');
      await click(best.ix, best.iy, 0.18);
      const s = await selected();
      check(s?.kind === 'surface' && s.data.sk === 1, `a click on a pavement picked it (${s?.id}, ${s?.name})`);
      await shot('1-pavement-picked');
      if (s?.kind === 'surface') {
        // the corner's node, right-clicked: Round this corner, 3 m
        const [nx, ny] = await screen(best.v[0], best.v[1], 0);
        await page.mouse.click(nx, ny, { button: 'right' });
        await page.waitForTimeout(600);
        const item = page.getByText('Round this corner', { exact: true });
        if (await item.count()) {
          await item.first().hover();
          await page.waitForTimeout(400);
          await item.first().click().catch(() => {});
          await page.waitForTimeout(400);
          const r3 = page.getByText('3 m radius');
          if (await r3.count()) { await r3.first().click(); await page.waitForTimeout(1000); }
          const e = await edits(), se = e.blocks[key0]?.surfaces?.edits?.[best.j];
          check(!!se?.rings && se.rings[0].length > pavements.find((p) => p.j === best.j).rings[0].length, `the corner rounded: its outline written (${se?.rings?.[0]?.length} corners)`);
          const kerbsMoved = Object.keys(e.blocks[key0]?.kerbs?.edits ?? {}).length;
          check(kerbsMoved >= 1, `the kerb by it rounded with it (${kerbsMoved} kerb edit)`);
          await page.keyboard.press('Escape');
          await idle();
          await shot('2-corner-rounded');
          await look(best.v[0] + best.bx * 2.5 - best.by * 4, best.v[1] + best.by * 2.5 + best.bx * 4, 1.7, best.v[0], best.v[1], 0);
          await shot('2b-corner-rounded-eye');
        } else check(false, 'the context menu on a corner offers Round this corner');
        await setData(s.id, 'mat', 3, 'Surface material');
        await page.waitForTimeout(700);
        check((await edits()).blocks[key0]?.surfaces?.edits?.[best.j]?.mat === 3, 'made of concrete: its edit says so');
        await setData(s.id, 'mat', 5, 'Surface material');
        await setData(s.id, 'pave', { pattern: 4, scheme: 7, tone: 0.5 }, 'Paving pattern');
        await page.waitForTimeout(700);
        const pv = (await edits()).blocks[key0]?.surfaces?.edits?.[best.j]?.pave;
        check(pv?.pattern === 4 && pv?.scheme === 7, `paved anew: basketweave, yellow and grey (${JSON.stringify(pv)})`);
        await idle();
        await shot('3-paving-basketweave');
        await setData(s.id, 'pave', { pattern: 5, scheme: 9, tone: 0.5 }, 'Paving pattern');
        await idle();
        await shot('3b-paving-slabs');
        await del(s.id);
        await page.waitForTimeout(700);
        check((await edits()).blocks[key0]?.surfaces?.edits?.[best.j]?.hidden === true, 'Delete: the pavement taken out');
        await idle();
        await shot('4-pavement-deleted');
        for (let i = 0; i < 6; i++) await undo();
        await page.waitForTimeout(800);
        const back = (await edits()).blocks[key0]?.surfaces?.edits?.[best.j];
        check(!back, `undo: back as the city has it (${JSON.stringify(back ?? null)?.slice(0, 80)})`);
      }
    } else check(false, 'a pavement corner with a kerb by it near the junction');
  }

  // ---- a dirt ground: picked where the city has laterite and no road of the index is under the click
  if (want('dirt')) {
    const kd = await keyOf(D[0], D[1]), bd = await bits(kd);
    const dirt = bd?.surf.filter((s) => s.kind === 0 && (s.mat === 6 || s.mat === 7)) ?? [];
    check(dirt.length > 0, `block ${kd}: ${dirt.length} laterite or gravel surfaces`);
    if (dirt.length) {
      // a point inside one, near the laterite road; what the module's own pick offers there (the road may win a click)
      let pt = null;
      for (const s of dirt) for (let t = 0; t < 400 && !pt; t++) {
        const a = (t * 2.399), rr = 2 + t * 0.4, x = D[0] + Math.cos(a) * rr, y = D[1] + Math.sin(a) * rr;
        if (inside(x, y, s.rings[0]) && !s.rings.slice(1).some((h) => inside(x, y, h))) pt = { x, y, j: s.j };
      }
      if (pt) {
        await look(pt.x - 6, pt.y - 6, 6, pt.x, pt.y, 0);
        await tool('select');
        await click(pt.x, pt.y, 0.05);
        const s = await selected();
        console.log(`  a click on the dirt at ${pt.x.toFixed(1)},${pt.y.toFixed(1)} picked ${s?.id} (${s?.kind}, ${s?.name})`);
        // (Alt-click: the surface under the road)
        let alt = s;
        if (s?.kind !== 'surface') {
          const [sx, sy] = await screen(pt.x, pt.y, 0.05);
          await page.keyboard.down('Alt'); await page.mouse.click(sx, sy); await page.keyboard.up('Alt');
          await page.waitForTimeout(700);
          alt = await selected();
          console.log(`  an Alt-click there picked ${alt?.id} (${alt?.kind}, ${alt?.name})`);
        }
        const offer = alt?.kind === 'surface' ? { id: alt.id } : null;
        check(s?.kind === 'surface' || (offer && offer.id.startsWith('surf:')), `the dirt ground is pickable (${s?.kind === 'surface' ? 'picked' : `with Alt: ${offer?.id}; a click picks the road on it`})`);
        if (alt?.kind === 'surface') {
          await setData(alt.id, 'mat', 13, 'Surface material');
          await idle();
          await shot('5-dirt-rough');
          await undo();
        }
      } else check(false, 'a point in a dirt ground near the laterite road');
    }
  }

  // ---- a surface and a pavement drawn with their tools
  // (the city file has edits of its own: what is new since here)
  const of = (e, f) => Object.values(e.blocks).flatMap((b) => f(b) ?? []), start = await edits();
  const fresh = (e, f) => { const was = new Set(of(start, f).map((a) => a.id)); return of(e, f).filter((a) => !was.has(a.id)); };
  if (want('draw')) {
    // (on the carriageway near the junction: a point well inside an asphalt surface)
    let c = [J[0] + 30, J[1] + 26];
    for (const sf of b0?.surf.filter((q) => q.kind === 0 && q.mat <= 2) ?? []) {
      for (let t = 0; t < 300; t++) {
        const a = t * 2.399, rr = 4 + t * 0.3, x = J[0] + Math.cos(a) * rr, y = J[1] + Math.sin(a) * rr;
        const ok = [[-5, -4], [11, -4], [11, 4], [-5, 4]].every(([dx, dy]) => inside(x + dx, y + dy, sf.rings[0]));
        if (ok) { c = [x, y]; t = 300; }
      }
      if (c[0] !== J[0] + 30) break;
    }
    await look(c[0] - 14, c[1] - 14, 14, c[0], c[1], 0);
    const draw = (t, pts) => page.evaluate(async ([t, pts]) => {
      const d = await import('/src/editor/draw.ts');
      window.__accra.editor.store.getState().setTool(t);
      for (const [x, y] of pts) d.drawClick(t, x, y);
      d.drawFinish(t);
    }, [t, pts]);
    await draw('surface.draw', [[c[0] - 4, c[1] - 3], [c[0] + 4, c[1] - 3], [c[0] + 4, c[1] + 3], [c[0] - 4, c[1] + 3]]);
    await page.waitForTimeout(800);
    let s = await selected();
    check(s?.kind === 'surface' && s.data.drawn, `Draw Surface made a surface (${s?.id})`);
    if (s) { await setData(s.id, 'mat', 13, 'Surface material'); await page.waitForTimeout(500); }
    await draw('pavement.draw', [[c[0] + 6, c[1] - 3], [c[0] + 10, c[1] - 3], [c[0] + 10, c[1] + 3], [c[0] + 6, c[1] + 3]]);
    await page.waitForTimeout(800);
    s = await selected();
    check(s?.kind === 'surface' && s.data.raised, `Draw Pavement made a pavement (${s?.id})`);
    const e = await edits(), added = fresh(e, (b) => b.surfaces?.added);
    check(added.length === 2 && added.some((a) => a.raised) && added.some((a) => a.mat === 13), `both written: ${added.map((a) => `${a.raised ? 'pavement' : 'surface'} of layer ${a.mat}`).join(', ')}`);
    await tool('select');
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    await idle();
    await shot('6-drawn-surface-pavement');
    await look(c[0] - 5, c[1] - 9, 2.2, c[0] + 2, c[1], 0);
    await shot('6b-drawn-eye');
    await undo(); await undo(); await undo();
  }

  // ---- a dropped kerb put on a kerb with its tool
  if (want('drop') && b0) {
    // (a kerb with a pavement behind it: its back, half a metre in, inside a pavement)
    let best = null;
    for (let k = 0; k < b0.kn; k++) for (let i = b0.kAt[k]; i + 3 < b0.kAt[k + 1]; i += 2) {
      const ax = b0.kPts[i], ay = b0.kPts[i + 1], bx = b0.kPts[i + 2], by = b0.kPts[i + 3], l = Math.hypot(bx - ax, by - ay), d = Math.hypot((ax + bx) / 2 - J[0], (ay + by) / 2 - J[1]);
      if (l < 8 || d > 150 || (best && d >= best.d)) continue;
      const mx = (ax + bx) / 2, my = (ay + by) / 2, rx = (by - ay) / l, ry = -(bx - ax) / l;
      if (!pavements.some((p) => inside(mx + rx * 0.6, my + ry * 0.6, p.rings[0]) && inside(mx + rx * 1.5, my + ry * 1.5, p.rings[0]))) continue;
      best = { x: mx, y: my, ax, ay, bx, by, d };
    }
    if (best) {
      const tx = (best.bx - best.ax), ty = (best.by - best.ay), tl = Math.hypot(tx, ty), nx = -ty / tl, ny = tx / tl;
      await look(best.x + nx * 6 + tx / tl * 3, best.y + ny * 6 + ty / tl * 3, 2.2, best.x, best.y, 0);
      await tool('place.drop');
      await click(best.x, best.y, 0.17);
      await tool('select');
      const e = await edits(), drops = fresh(e, (b) => b.drops);
      check(drops.length === 1 && Math.hypot(drops[0].x - best.x, drops[0].y - best.y) < 1, `Dropped Kerb put one on the kerb (${JSON.stringify(drops[0])})`);
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
      await idle();
      await page.waitForTimeout(1500);
      await shot('7-dropped-kerb');
      await look(best.x + nx * 3.5 + tx / tl * 4, best.y + ny * 3.5 + ty / tl * 4, 1.6, best.x, best.y, 0);
      await shot('7b-dropped-kerb-eye');
      const s = drops[0] && (await page.evaluate((id) => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'drop').map((e) => e.id).find((k) => k.endsWith(id)), drops[0].id));
      if (s) {
        await setData(s, 'level', true, 'Dropped kerb');
        await page.evaluate(() => window.__accra.editor.store.getState().select([]));
        await idle();
        await page.waitForTimeout(1200);
        await shot('7c-dropped-kerb-level');
      }
    } else check(false, 'a kerb near the junction');
  }
} finally {
  await browser.close();
}
console.log(fail ? `${fail} FAILED` : 'all checks pass');
process.exitCode = fail ? 1 : 0;
