// Every path in the editor from one definition (src/editor/pathKind.ts; Kobina, 5 Dec 2026: "create a single definition
// like a parent class with all those features from which descendants inherit"), checked on the real GPU against a dev
// server, the way he works: right-click menus in the view, Ctrl or Cmd-clicks, double-clicks, Properties.
//   table     every path kind and what it has, from __pathKinds(), written to docs/editor-paths.json (the doc's table)
//   markings  two drawn dashed lines end to end: a click, a Ctrl or Cmd-click, the view's menu, "Merge 2 markings into
//             one": one marking along both; undone. Two hatched areas that overlap: merged into one area. A hatched
//             area with a line: refused, saying why
//   hedges    a drawn hedge: "Break apart here" on a node's menu (still one hedge, in two parts, its record keeping the
//             gap); a double-click on the hedge itself (not its line) adds a node; two hedges end to end merged; undone
//   areas     two planted areas that overlap, two settlements, two drawn lakes: merged into one each (the first's look)
//   panel     Properties' Path section: a drawn kerb's "Turn round (carriageway on the other side)", a hedge's tip
//             naming Break apart, a marking's length row
//   snap      Draw Marking: a point clicked 0.4 m from a marking's end lands on it
// Each step is undone; at the end the edits are as they were loaded. Nothing is saved (a fresh browser profile).
// Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/pathscheck.mjs [--base=http://localhost:5302/] [--out=editor-paths] [--only=table,markings,...]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5302/';
const only = new Set((args.only ?? 'table,markings,hedges,areas,panel,snap').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-paths');
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message + ' @ ' + (e.stack ?? '').split('\n').slice(1, 4).join(' / ')));
  await page.goto(`${base}?q=high&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5560,-0.1820,500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const sel = () => page.evaluate(() => window.__accra.editor.store.getState().selectedIds.slice());
  const edits = () => page.evaluate(() => JSON.stringify(window.__accra.editor.host.worldEdits.data));
  const ent = (id) => page.evaluate((id) => { const e = window.__accra.editor.store.getState().entities[id]; return e ? JSON.parse(JSON.stringify(e)) : null; }, id);
  const toScreen = (x, y, h) => page.evaluate(([x, y, h]) => {
    const host = window.__accra.editor.host, cam = host.camera;
    cam.updateMatrixWorld();
    const v = [x, h, -y, 1], m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]);
    const c = mul(p, mul(m, v)), r = host.renderer.domElement.getBoundingClientRect();
    return [r.left + ((c[0] / c[3] + 1) / 2) * r.width, r.top + ((1 - c[1] / c[3]) / 2) * r.height];
  }, [x, y, h]);
  const ground = (x, y) => page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [x, y]);
  const onScreen = async (p, up = 0) => toScreen(p[0], p[1], (await ground(p[0], p[1])) + up);
  const lookAt = async (x, y, hd, range, pitch) => {
    const r = (hd * Math.PI) / 180, down = (-pitch * Math.PI) / 180, back = range * Math.cos(down), up = range * Math.sin(down);
    await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
  };
  const undo = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(`${MOD}+KeyZ`); await page.waitForTimeout(700); } };
  const click = async (xy, mod) => { if (mod) await page.keyboard.down(mod); await page.mouse.click(xy[0], xy[1]); if (mod) await page.keyboard.up(mod); await page.waitForTimeout(600); };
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
  /** rows of a module's own made through its path kind's `make` (or its Draw tool's `done`), added in one history step */
  const make = (mod, name, lines, viaDraw = false) => page.evaluate(async ([mod, name, lines, viaDraw]) => {
    const m = await import(mod), k = m[name], s = window.__accra.editor.store;
    const before = new Set(Object.keys(s.getState().entities));
    for (const q of lines) {
      if (viaDraw) (Array.isArray(k.spec.draw) ? k.spec.draw[0] : k.spec.draw).done(q.map((p) => [...p]));
      else s.getState().addEntity(k.spec.make(q.map((p) => [...p]), []), false, 'Test row');
    }
    return Object.keys(s.getState().entities).filter((id) => !before.has(id));
  }, [mod, name, lines, viaDraw]);
  const plan = (ids) => page.evaluate(async (ids) => {
    const { planMerge } = await import('/src/editor/vendor/sculptor/state/mergeEntities.ts');
    const p = planMerge(ids, window.__accra.editor.store.getState().entities);
    return p.ok ? { ok: true, summary: p.summary } : { ok: false, reason: p.reason };
  }, ids);
  const drop = (ids) => page.evaluate((ids) => { const s = window.__accra.editor.store.getState(); s.select([]); s.removeEntities(ids.filter((id) => s.entities[id])); }, ids);
  const startEdits = await edits();

  // a junction in block 44,7 (the markings session's spot): open road round (2120, -6085)
  const X = 2120, Y = -6085;

  if (only.has('table')) {
    const t = await page.evaluate(() => window.__pathKinds());
    await writeFile(join(ROOT, 'docs/editor-paths.json'), JSON.stringify(t, null, 1) + '\n');
    const kinds = t.map((r) => r.kind);
    check(t.length >= 17, `${t.length} path kinds defined: ${kinds.join(', ')}`);
    const ticks = t.map((r) => `${r.kind}: ${Object.entries(r.features).filter(([, v]) => v !== true).map(([f]) => f).join(' ') || 'all'}`);
    console.log('  off:', ticks.join(' | '));
  }

  if (only.has('markings')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const a = [[X - 10, Y + 4], [X - 2, Y + 4]], b = [[X - 1.95, Y + 4], [X + 8, Y + 5]];
    const ids = await make('/src/editor/modules/markings.tsx', 'markPath', [a, b]);
    await lookAt(X - 1, Y + 4, 0, 18, -70);
    check(ids.length === 2, `two drawn markings end to end (${ids.join(', ')})`);
    const sa = await onScreen([X - 6, Y + 4], 0.02), sb = await onScreen([X + 3, Y + 4.5], 0.02);
    await click(sa); await click(sb, MOD);
    const picked = await sel();
    check(picked.length === 2 && ids.every((id) => picked.includes(id)), `a click and a ${MOD}-click pick both (${picked.join(', ')})`);
    await shot('1-markings-picked');
    const merged = await menuItem(sb, /Merge 2 markings into one/);
    check(merged, 'the view\'s menu has "Merge 2 markings into one", and it runs');
    if (merged) {
      const now = await sel(), m = now.length === 1 ? await ent(now[0]) : null;
      const gone = await page.evaluate((ids) => ids.every((id) => !window.__accra.editor.store.getState().entities[id]), ids);
      const n = m ? (m.data.local ?? m.data.pts ?? []).length : 0;
      check(!!m && m.kind === 'marking' && gone && n >= 3, `one marking along both (${now.join()}, ${n} nodes), the two gone (${gone})`);
      await shot('2-markings-merged');
      await undo();
      const back = await page.evaluate((ids) => ids.every((id) => !!window.__accra.editor.store.getState().entities[id]), ids);
      check(back, 'undone: the two markings back');
    }
    await drop(ids);
    // hatched areas: drawn as areas (the tool's style set to hatch), overlapping
    const hatch = await page.evaluate(async ([X, Y]) => {
      const m = await import('/src/editor/modules/markings.tsx'), s = window.__accra.editor.store, t = m.markPath.spec.draw;
      const draws = Array.isArray(t) ? t : [t];
      const wasNoun = draws[0].noun;
      // (Draw Marking's style is its bar's: the hatch, while these two are drawn)
      const setStyle = m.setMarkingStyle ?? null;
      const before = new Set(Object.keys(s.getState().entities));
      const sq = (x, y) => [[x, y], [x + 6, y], [x + 6, y + 6], [x, y + 6]];
      const rows = [sq(X - 20, Y - 12), sq(X - 16, Y - 10)].map((q) => {
        const e = m.markPath.spec.make(q, []);
        return { ...e, data: { ...e.data, closed: true, style: 'hatch' } };
      });
      for (const e of rows) s.getState().addEntity(e, false, 'Test hatch');
      return { ids: Object.keys(s.getState().entities).filter((id) => !before.has(id)), wasNoun: typeof wasNoun, setStyle: !!setStyle };
    }, [X, Y]);
    const hp = await plan(hatch.ids);
    check(hp.ok, `two overlapping hatched areas: ${hp.ok ? hp.summary : hp.reason}`);
    if (hp.ok) {
      await page.evaluate((ids) => window.__accra.editor.store.getState().mergeEntities(ids), hatch.ids);
      await page.waitForTimeout(600);
      const now = await sel(), m = now.length === 1 ? await ent(now[0]) : null;
      check(!!m && m.data.closed === true, `merged into one hatched area (${now.join()}, closed ${m?.data.closed}, ${(m?.data.local ?? []).length} corners)`);
      await undo();
    }
    // a line with a hatched area: refused
    const line = await make('/src/editor/modules/markings.tsx', 'markPath', [[[X - 30, Y - 12], [X - 22, Y - 12]]]);
    const mixed = await plan([hatch.ids[0], line[0]]);
    check(!mixed.ok && /lines or all outlines/.test(mixed.reason), `a line with a hatched area refused: ${mixed.reason ?? mixed.summary}`);
    await drop([...hatch.ids, ...line]);
  }

  if (only.has('hedges')) {
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const q = [[X + 20, Y + 20], [X + 30, Y + 20], [X + 40, Y + 21], [X + 50, Y + 20]];
    const [hid] = await make('/src/editor/modules/hedges.tsx', 'hedgePath', [q]);
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), hid);
    await lookAt(X + 35, Y + 20, 0, 34, -65);
    await shot('3-hedge');
    const broke = await menuItem(await onScreen(q[2]), /Break apart here/);
    const h1 = await ent(hid);
    check(broke && h1 && Array.isArray(h1.data.gaps) && h1.data.gaps.length === 1, `"Break apart here" on a hedge's node: still one hedge (${hid}), in ${(h1?.data.gaps?.length ?? 0) + 1} parts (gaps ${JSON.stringify(h1?.data.gaps)})`);
    const rec = await page.evaluate((id) => (window.__accra.editor.host.worldEdits.data.hedges ?? []).find((r) => r.id === id) ?? null, hid);
    check(!rec || JSON.stringify(rec.gaps) === JSON.stringify(h1?.data.gaps), `its record keeps the gap (${rec ? JSON.stringify(rec.gaps) : 'written at Save'})`);
    await page.waitForTimeout(1500);
    await shot('4-hedge-in-two-parts');
    await undo();
    // a double-click on the hedge itself, a quarter along its first run, at half its height: a node added there
    const n0 = (await ent(hid)).data.local.length, h = Number((await ent(hid)).data.h ?? 1.2);
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), hid);
    const at = [X + 25, Y + 20], s = await onScreen(at, h * 0.5);
    await page.mouse.dblclick(s[0], s[1]);
    await page.waitForTimeout(900);
    const n1 = (await ent(hid)).data.local.length;
    check(n1 === n0 + 1, `a double-click on the hedge itself adds a node (${n0} -> ${n1})`);
    if (n1 !== n0) await undo();
    // two hedges end to end, merged
    const [h2] = await make('/src/editor/modules/hedges.tsx', 'hedgePath', [[[X + 50.1, Y + 20], [X + 60, Y + 24]]]);
    const hp = await plan([hid, h2]);
    check(hp.ok, `two hedges end to end: ${hp.ok ? hp.summary : hp.reason}`);
    if (hp.ok) {
      await page.evaluate((ids) => window.__accra.editor.store.getState().mergeEntities(ids), [hid, h2]);
      await page.waitForTimeout(800);
      const now = await sel(), m = now.length === 1 ? await ent(now[0]) : null;
      check(!!m && m.kind === 'hedge' && m.data.local.length >= 5, `merged into one hedge (${now.join()}, ${m?.data.local.length} nodes, plant ${m?.data.plant})`);
      await shot('5-hedges-merged');
      await undo();
    }
    await drop([hid, h2]);
  }

  if (only.has('areas')) {
    const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
    for (const [mod, name, noun, size] of [
      ['/src/editor/modules/vegAreas.tsx', 'areaPath', 'planted areas', 30],
      ['/src/editor/modules/settlements.tsx', 'settlementPath', 'settlements', 40],
      ['/src/editor/modules/water.tsx', 'waterPath', 'water bodies', 20],
      ['/src/editor/modules/roads.tsx', 'areaPath', 'named areas', 30],
    ]) {
      const ids = await make(mod, name, [sq(X - 60, Y - 60, size), sq(X - 60 + size * 0.6, Y - 60 + size * 0.3, size)], true);
      const rows = ids.filter((id) => !id.startsWith('g:'));
      const p = await plan(rows);
      check(rows.length === 2 && p.ok, `two ${noun} that overlap (${rows.join(', ')}): ${p.ok ? p.summary : p.reason}`);
      if (p.ok) {
        await page.evaluate((ids) => window.__accra.editor.store.getState().mergeEntities(ids), rows);
        await page.waitForTimeout(600);
        const now = await sel(), m = now.length === 1 ? await ent(now[0]) : null;
        const ring = m ? (m.data.ring ?? m.data.pts ?? []) : [];
        check(!!m && ring.length >= 6, `merged into one (${now.join()}, ${ring.length} corners, named ${m?.name})`);
        await undo();
      }
      await drop(rows);
    }
  }

  if (only.has('panel')) {
    const text = async (id) => {
      await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
      await page.waitForTimeout(800);
      return page.evaluate(() => document.body.innerText);
    };
    const [k] = await make('/src/editor/modules/kerbs.tsx', 'kerbPath', [[[X + 5, Y - 30], [X + 15, Y - 30]]]);
    const tk = await text(k);
    check(/Turn round \(carriageway on the other side\)/.test(tk) && /Line\s*10\.0 m · 2 nodes/.test(tk), 'a drawn kerb\'s Path: "Line 10.0 m · 2 nodes", "Turn round (carriageway on the other side)"');
    await shot('6-kerb-path-section');
    const [hd] = await make('/src/editor/modules/hedges.tsx', 'hedgePath', [[[X + 5, Y - 40], [X + 15, Y - 40], [X + 25, Y - 41]]]);
    const th = await text(hd);
    // (the tip is behind the Path header's icon: read from the section's items)
    const tip = await page.evaluate(async (id) => {
      const m = await import('/src/editor/modules/hedges.tsx'), e = window.__accra.editor.store.getState().entities[id];
      return JSON.stringify(m.hedgePath.panel(e));
    }, hd);
    check(/Break apart/.test(tip) && /Merge \(right-click\)/.test(tip) && /Duplicate/.test(th), 'a hedge\'s Path tip names Break apart and Merge; Duplicate is there');
    await shot('7-hedge-path-section');
    const [mk] = await make('/src/editor/modules/markings.tsx', 'markPath', [[[X + 5, Y - 50], [X + 13, Y - 50]]]);
    const tm = await text(mk);
    check(/Line\s*8\.0 m · 2 nodes/.test(tm), 'a marking\'s Path: "Line 8.0 m · 2 nodes"');
    await drop([k, hd, mk]);
  }

  if (only.has('snap')) {
    const [mk] = await make('/src/editor/modules/markings.tsx', 'markPath', [[[X + 30, Y - 50], [X + 40, Y - 50]]]);
    const got = await page.evaluate(async ([X, Y]) => {
      const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store.getState();
      s.setTool('marking.draw');
      await new Promise((r) => setTimeout(r, 200));
      d.drawClick('marking.draw', X + 40.3, Y - 49.75);
      d.drawClick('marking.draw', X + 48, Y - 46);
      const before = new Set(Object.keys(window.__accra.editor.store.getState().entities));
      d.drawFinish('marking.draw');
      const id = Object.keys(window.__accra.editor.store.getState().entities).find((k) => !before.has(k));
      const e = id ? window.__accra.editor.store.getState().entities[id] : null;
      const m = await import('/src/editor/modules/markings.tsx');
      const first = e ? m.markPath.spec.pts(e)[0] : null;
      window.__accra.editor.store.getState().setTool('select');
      return { id, first };
    }, [X, Y]);
    check(!!got.first && Math.hypot(got.first[0] - (X + 40), got.first[1] - (Y - 50)) < 0.02, `Draw Marking: a point 0.4 m from a marking's end lands on it (${JSON.stringify(got.first)})`);
    await drop([mk, got.id].filter(Boolean));
  }

  const endEdits = await edits();
  check(endEdits === startEdits, `the edits are as they were loaded (${startEdits.length} and ${endEdits.length} characters)`);
} catch (err) {
  console.error(err);
  fail.push(String(err));
} finally {
  await browser.close();
}
if (errors.length) console.log('page errors:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  '));
console.log(fail.length ? `\n${fail.length} failed` : '\nall passed');
process.exit(fail.length ? 1 : 0);
