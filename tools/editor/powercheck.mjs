// The keys, the toolbox's tooltips and the power lines (Kobina, 6 Nov 2026), checked on the real GPU against a dev
// server, the way he works:
//   keys     K is the Dropped Kerb tool (and no longer opens the Blocks window; G does); on a wall's picked nodes Ctrl or
//            Cmd K breaks it apart at an inner node, and with a part's two ends picked breaks that part away
//   tips     hovering a toolbox button shows its tooltip with its key (Raise: P); a group's fly-out shows each tool's key
//            (Roads: Dropped Kerb K), and its rows' tooltips
//   city     one of the city's utility poles clicked: its whole run picked as one Power Line row; a click on a cable
//            picks the same; Delete takes its poles out (their furniture edits `hidden`); undone, back; its look changed
//            (concrete, a tower): drawn as an edited line, the city's poles out; undone to as it was: the city's back
//   looks    one line of each kind and arrangement drawn side by side, for the picture
//   paths    (7 Nov 2026: "power lines having the path node behaviour so I can add poles at nodes and lines become
//            paths") a line drawn with three clicks gets a node (a pole) every 40 m at most, saved with no interval;
//            Cmd+K on an inner node breaks it apart (no wires across, the two ends on one pole until one is dragged
//            away); a part's ends picked, Cmd+K breaks it away as a line of its own; the two merged back into one; Fill
//            in poles at 20 m; a double-click on the line adds a pole; all undone
//   near     (High: Quality.powerNear) timber and concrete lines close up: the kit's poles stand near the camera, their
//            far ones out of sight, the cables as ribbons; close-ups for the picture
// Each step is undone; at the end the edits are as they were loaded. Nothing is saved (a fresh browser profile).
// Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/powercheck.mjs [--base=http://localhost:5186/] [--out=editor-power] [--only=keys,tips,city,looks,paths,near]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5186/';
const only = new Set((args.only ?? 'keys,tips,city,looks,paths,near').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-power');
await mkdir(out, { recursive: true });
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
  const state = (f, a) => page.evaluate(f, a);
  const tool = () => state(() => window.__accra.editor.store.getState().activeTool);
  const sel = () => state(() => window.__accra.editor.store.getState().selectedIds.slice());
  const status = () => state(() => window.__accra.editor.store.getState().status ?? '');
  const edits = () => state(() => JSON.stringify(window.__accra.editor.host.worldEdits.data));
  const picked = () => page.evaluate(async () => (await import('/src/editor/draw.ts')).pickedNodes());
  const shown = () => page.evaluate(async () => {
    const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store.getState(), e = s.entities[s.selectedIds[0] ?? ''];
    const o = e ? d.outlineOf(e) : null;
    return o ? { id: e.id, q: o.q.map((p) => [...p]), gaps: [...o.gaps], lift: o.lift ?? 0 } : null;
  });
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
  const settle = async (ms = 2500) => { await page.evaluate(() => window.__accra.idle(60000)); await page.waitForTimeout(ms); };
  const undo = async (n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(`${MOD}+KeyZ`); await page.waitForTimeout(700); } };
  const click = async (xy, mod) => { if (mod) await page.keyboard.down(mod); await page.mouse.click(xy[0], xy[1]); if (mod) await page.keyboard.up(mod); await page.waitForTimeout(600); };
  const start = await edits();

  if (only.has('keys')) {
    await page.keyboard.press('KeyK'); await page.waitForTimeout(300);
    const blocksOpen = () => state(() => !!document.querySelector('[role="region"][aria-label="City blocks"]'));
    check((await tool()) === 'place.drop' && !(await blocksOpen()), `K: the Dropped Kerb tool (${await tool()}), the Blocks window shut`);
    await page.keyboard.press('KeyG'); await page.waitForTimeout(600);
    const g = await blocksOpen();
    await page.keyboard.press('KeyG'); await page.waitForTimeout(400);
    check(g && !(await blocksOpen()), 'G opens the Blocks window and shuts it');
    await page.keyboard.press('KeyV'); await page.waitForTimeout(300);
    // a straight wall of five nodes, 10 m apart, in the open
    const c = await state(() => { const p = window.__accra.editor.host.camera.position; return [p.x, -p.z]; });
    const pts = [0, 1, 2, 3, 4].map((i) => [c[0] + 300 + i * 10, c[1] + 300]);
    const id = await page.evaluate(async (pts) => {
      const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store;
      s.getState().setTool('wall.draw');
      for (const [x, y] of pts) d.drawClick('wall.draw', x, y);
      const before = new Set(Object.keys(s.getState().entities));
      d.drawFinish('wall.draw');
      s.getState().setTool('select');
      return Object.keys(s.getState().entities).find((k) => !before.has(k)) ?? '';
    }, pts);
    check(id.startsWith('dwall:'), `a wall drawn (${id})`);
    const sel1 = async () => { await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id); await page.waitForTimeout(400); return shown(); };
    await sel1();
    await lookAt(pts[2][0], pts[2][1], 0, 45, -70);
    // nothing picked that can break: says so
    await click(await onScreen(pts[0]));
    await page.keyboard.press(`${MOD}+KeyK`); await page.waitForTimeout(500);
    check(/Nothing to break/.test(await status()) && (await shown()).gaps.length === 0, `${MOD}+K on an end: nothing broken ("${(await status()).slice(0, 60)}…")`);
    // an inner node: broken apart
    await click(await onScreen(pts[2]));
    await page.keyboard.press(`${MOD}+KeyK`); await page.waitForTimeout(600);
    const l1 = await shown();
    check(l1?.gaps.length === 1 && l1.q.length === 6 && l1.id === id, `${MOD}+K on node 2: broken apart (${l1?.q.length} nodes, gaps ${l1?.gaps})`);
    await shot('1-wall-broken-apart');
    // the second part's two ends: broken away
    if (l1?.gaps.length === 1) {
      const k = l1.gaps[0];
      await click(await onScreen(l1.q[k + 1]));
      await click(await onScreen(l1.q[l1.q.length - 1]), MOD);
      const pk = await picked();
      await page.keyboard.press(`${MOD}+KeyK`); await page.waitForTimeout(700);
      const s2 = await sel(), l2 = await shown();
      check(JSON.stringify(pk) === `[${k + 1},${l1.q.length - 1}]` && s2.length === 1 && s2[0] !== id && l2?.q.length === 3,
        `the part's ends picked (${pk}), ${MOD}+K: broken away, a wall of its own selected (${s2[0]}, ${l2?.q.length} nodes)`);
      const rest = await sel1();
      check(rest?.q.length === 3 && rest.gaps.length === 0, `the wall keeps the first part (${rest?.q.length} nodes)`);
      await undo(1);
    }
    await undo(2);
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
  }

  if (only.has('tips')) {
    await page.mouse.move(800, 600);
    await page.waitForTimeout(500);
    const tip = () => state(() => document.querySelector('[role="tooltip"]')?.textContent ?? '');
    const at = (n) => page.locator(`.fr-pal .fr-tl[data-tip="${n}"]`);
    await at('Turn').hover();
    await page.waitForTimeout(800);
    const t1 = await tip();
    check(/Turn/.test(t1), `Turn hovered: "${t1}"`);
    await shot('2a-tooltip-raise');
    // along the toolbox: the next at once
    await at('Stretch').hover();
    await page.waitForTimeout(120);
    const t2 = await tip();
    check(/Stretch/.test(t2), `Stretch next to it, at once: "${t2}"`);
    // the Roads group's fly-out: Dropped Kerb's K
    // (its face is the tool picked last in it: Dropped Kerb, after K)
    await page.locator('.fr-fam .fr-tl[data-family="roads"]').click();
    await page.waitForTimeout(400);
    const rows = await state(() => [...document.querySelectorAll('.fr-tray button')].map((b) => b.textContent));
    check(rows.some((r) => /Dropped Kerb\s*K$/.test(r ?? '')), `the Roads fly-out shows Dropped Kerb's key (${rows.filter((r) => /Kerb/.test(r ?? '')).join(' | ')})`);
    await shot('2b-flyout-keys');
    // (the click took that tool too: the first Escape shuts the fly-out, the second puts the tool down)
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    check((await state(() => window.__accra.editor.store.getState().activeTool)) === 'select', 'Escape twice: the fly-out shut, then its tool put down');
    // the transform tools and Zoom
    const move = at('Move');
    await page.mouse.move(800, 600); await page.waitForTimeout(600);
    await move.hover(); await page.waitForTimeout(800);
    check(/Move\s*M/.test(await tip()), `Move: "${await tip()}"`);
    await page.mouse.move(800, 600);
  }

  if (only.has('city')) {
    // a run of the city's poles near the camera: a span both of whose poles stand in one block
    const run = await page.evaluate(async () => {
      const bd = await import('/src/editor/blockData.ts'), h = window.__accra.editor.host, p = h.camera.position, f = h.frame;
      const ci0 = Math.floor((p.x - f.detail[0]) / f.chunk), cj0 = Math.floor((-p.z - f.detail[1]) / f.chunk);
      for (let r = 0; r < 5; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const key = `${ci0 + di},${cj0 + dj}`, b = await bd.blockRoadBits(key);
        if (!b) continue;
        const at = (x, y) => { for (let j = 0; j < b.fn; j++) if ((b.fType[j] === 3 || b.fType[j] === 4) && Math.hypot(b.fX[j] - x, b.fY[j] - y) < 0.15) return j; return -1; };
        for (let c = 0; c < b.cn; c++) {
          const a = at(b.cQ[c * 4], b.cQ[c * 4 + 1]), d = at(b.cQ[c * 4 + 2], b.cQ[c * 4 + 3]);
          if (a >= 0 && d >= 0 && !h.worldEdits.data.blocks[key]?.furniture?.[a]?.hidden) return { key, a, d, A: [b.fX[a], b.fY[a]], B: [b.fX[d], b.fY[d]] };
        }
      }
      return null;
    });
    check(!!run, `a run of the city's poles found (${run ? `block ${run.key}, poles ${run.a} and ${run.d}` : 'none'})`);
    if (run) {
      const mx = (run.A[0] + run.B[0]) / 2, my = (run.A[1] + run.B[1]) / 2, dir = Math.atan2(run.B[0] - run.A[0], run.B[1] - run.A[1]) * 180 / Math.PI;
      await lookAt(mx, my, dir + 90, 34, -18);
      await shot('3a-city-line');
      await click(await onScreen(run.A, 6));
      const s1 = await sel(), l1 = await shown();
      check(s1.length === 1 && s1[0].startsWith('cpl:') && (l1?.q.length ?? 0) >= 2, `a pole clicked: its run picked as one line (${s1[0]}, ${l1?.q.length} poles)`);
      await shot('3b-city-line-picked');
      // a cable picked: the same line
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
      await page.waitForTimeout(300);
      const g = (await ground(mx, my));
      // (the low-voltage wire's middle, as the street detail strings it: 7.4 m up, under the pole's line, sagging 0.032 m a
      // metre of span)
      await click(await toScreen(mx, my, g + 7.4 - 0.032 * Math.hypot(run.B[0] - run.A[0], run.B[1] - run.A[1])));
      const s2 = await sel();
      check(s2.length === 1 && s2[0] === s1[0], `a cable clicked: the same line (${s2[0]})`);
      check((await edits()) === start, 'picked, nothing written');
      // Delete
      const refs = await state((id) => window.__accra.editor.store.getState().entities[id]?.data.city?.poles ?? [], s1[0]);
      await page.keyboard.press('Delete'); await page.waitForTimeout(800);
      const hid = await state((refs) => refs.filter(([k, j]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.furniture?.[j]?.hidden).length, refs);
      check(refs.length > 1 && hid === refs.length, `Delete: its ${refs.length} poles out (${hid} hidden)`);
      await settle();
      await shot('3c-city-line-deleted');
      await undo(1);
      const back = await state((refs) => refs.filter(([k, j]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.furniture?.[j]).length, refs);
      check(back === 0 && (await edits()) === start, `undone: its poles back (${back} edits left), the edits as loaded`);
      // its look changed: concrete poles, horizontal; then a tower
      const restyle = (patch, label) => page.evaluate(([id, patch, label]) => {
        const s = window.__accra.editor.store.getState(), cur = s.entities[id];
        s.pushHistory(label);
        s.updateEntity(id, { data: { ...cur.data, ...patch } });
      }, [s1[0], patch, label]);
      await restyle({ pole: 'concrete', arrange: 'horizontal', wires: 3, height: 11 }, 'Pole');
      await page.waitForTimeout(600);
      const rid = `city-${s1[0].slice(4).replace(/[,:]/g, '-')}`;
      const drawn = await state((rid) => (window.__accra.editor.host.worldEdits.data.powerLines ?? []).filter((r) => r.id === rid).map((r) => `${r.id} ${r.pole} ${r.pts.length}`), rid);
      const hid2 = await state((refs) => refs.filter(([k, j]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.furniture?.[j]?.hidden).length, refs);
      check(drawn.length === 1 && hid2 === refs.length, `made concrete: drawn as an edited line (${drawn[0]}), the city's ${hid2} poles out`);
      await settle(3000);
      await shot('3d-city-line-concrete');
      await restyle({ arrange: 'vertical', wires: 5, pole: 'wood', height: 9 }, 'Pole');
      await settle(2000);
      await shot('3e-city-line-timber-vertical');
      await undo(2);
      await page.waitForTimeout(800);
      check((await edits()) === start, 'undone to as it was: the city\'s poles back, nothing written');
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    }
  }

  if (only.has('looks')) {
    // one line of each look, side by side, 30 m apart, running north-south (--looks=x,y: where; else Black Star Square's
    // open ground)
    const c = args.looks ? args.looks.split(',').map(Number) : await state(() => { const p = window.__accra.editor.host.frame.toLocal(5.5466, -0.1915); return [p.x, p.y]; });
    c[0] -= 300 + 75; c[1] -= 300;
    const LOOKS = [
      { pole: 'wood', arrange: 'vertical', wires: 4, height: 9, interval: 40 },
      { pole: 'concrete', arrange: 'horizontal', wires: 3, height: 11, interval: 55 },
      { pole: 'city', arrange: 'both', wires: 3, height: 9.2, interval: 38, lamps: [0, 2] },
      { pole: 'concrete', arrange: 'both', wires: 7, height: 12, interval: 55 },
      { pole: 'concrete', arrange: 'tower', wires: 6, height: 13, interval: 70 },
      { pole: 'pylon', arrange: 'tower', wires: 6, height: 36, interval: 330 },
    ];
    const ids = await page.evaluate(async ([c, LOOKS]) => {
      const m = await import('/src/editor/modules/powerLines.tsx'), s = window.__accra.editor.store, out = [];
      LOOKS.forEach((L, i) => {
        const e = m.createPowerLine([c[0] + 300 + i * 30, 0, -(c[1] + 300)]);
        const len = L.pole === 'pylon' ? 330 : 50;
        // (a pole on each node: nodes every interval at most)
        e.data = { ...e.data, ...L, local: m.filledIn({ q: [[0, -len], [0, len]], gaps: [] }, L.interval).path.q };
        s.getState().addEntity(e, false, 'Draw power line');
        out.push(e.id);
      });
      return out;
    }, [c, LOOKS]);
    check(ids.length === LOOKS.length, `${ids.length} lines drawn, one of each look`);
    await settle(3000);
    await page.waitForFunction((n) => (window.__accra.editor.host.scene.getObjectByName('power_lines')?.children.length ?? 0) >= n, LOOKS.length, { timeout: 30000 }).catch(() => {});
    const keys = await state(() => [...window.__accra.editor.host.scene.getObjectByName('power_lines')?.children ?? []].filter((o) => o.isInstancedMesh).map((o) => o.count));
    check(keys.length >= LOOKS.length, `their poles drawn (${keys.length} instanced draws: ${keys.join(', ')} poles)`);
    // from the south-west, looking along them; then each from the side, its pole on a node and the wires off it
    await lookAt(c[0] + 300 + 70, c[1] + 300 - 20, 25, 95, -10);
    await shot('4a-looks');
    /** the camera `back` m from (x, y) along heading hd, `up` m over the ground, pitched up or down */
    const eye = async (x, y, hd, back, up, pitch) => {
      const r = (hd * Math.PI) / 180;
      await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1200);
    };
    // each line's southern pole, its head, from 14 m off to the south-west
    for (const [i, name] of [[0, 'wood-vertical'], [1, 'concrete-horizontal'], [2, 'city-both-lamps'], [3, 'concrete-both-7'], [4, 'concrete-tower-6']]) {
      await eye(c[0] + 300 + i * 30, c[1] + 300 - 50, 40, 6.5, LOOKS[i].height - 1.2, 6);
      await shot(`4b-${i}-${name}`);
    }
    await eye(c[0] + 300 + 150, c[1] + 300, 70, 45, 24, 10);
    await shot('4c-pylons');
    await undo(LOOKS.length);
  }

  /** the line's record as saved, the drawer's poles of it, and the placed cables' spans (4 wires, 8 stretches each) */
  const recOf = (id) => state((id) => (window.__accra.editor.host.worldEdits.data.powerLines ?? []).find((r) => `pwr:${r.id}` === id) ?? null, id);
  const drawn = (rid) => page.evaluate(async (rid) => {
    const d = await window.__accra.editor.host.powerLines();
    let poles = 0;
    for (const { ids } of d.owners.values()) for (const i of ids) if (i === rid) poles++;
    return { poles, near: d.nearShown };
  }, rid);
  const ground3 = async (x, y) => [x, await ground(x, y), y];
  if (only.has('paths')) {
    const c = await state(() => { const p = window.__accra.editor.host.frame.toLocal(5.5466, -0.1915); return [p.x, p.y]; });
    const x0 = c[0] - 75, y0 = c[1] - 140, P = [[x0, y0], [x0 + 130, y0], [x0 + 130, y0 + 60]];
    const id = await page.evaluate(async (P) => {
      const d = await import('/src/editor/draw.ts'), s = window.__accra.editor.store;
      s.getState().setTool('place.powerline');
      for (const [x, y] of P) d.drawClick('place.powerline', x, y);
      const before = new Set(Object.keys(s.getState().entities));
      d.drawFinish('place.powerline');
      s.getState().setTool('select');
      return Object.keys(s.getState().entities).find((k) => !before.has(k)) ?? '';
    }, P);
    await settle(2000);
    let r = await recOf(id);
    check(id.startsWith('pwr:') && r?.pts.length === 7 && r.interval === undefined && (await drawn(r.id)).poles === 7,
      `drawn with 3 clicks: ${r?.pts.length} nodes, ${(await drawn(r?.id)).poles} poles (one a node, put in to 40 m), saved without an interval`);
    await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
    await lookAt(x0 + 65, y0 + 25, 0, 150, -55);
    await shot('5a-line-drawn');
    // Cmd+K on node 2: broken apart; the two ends on one pole, no wires across
    let l = await shown();
    await click(await onScreen(l.q[2], l.lift));
    await page.keyboard.press(`${MOD}+KeyK`); await page.waitForTimeout(800);
    await settle(1500);
    r = await recOf(id);
    check(r?.gaps?.length === 1 && r.pts.length === 8 && (await drawn(r.id)).poles === 7, `${MOD}+K on node 2: broken apart (${r?.pts.length} nodes, gaps ${r?.gaps}), ${(await drawn(r?.id)).poles} poles: the two ends on one`);
    // the second part's first end dragged 6 m north: a pole of its own
    l = await shown();
    const k = l.gaps[0], from = await onScreen(l.q[k + 1], l.lift), to = await onScreen([l.q[k + 1][0], l.q[k + 1][1] + 6], l.lift);
    await page.mouse.move(from[0], from[1]); await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8);
    await page.mouse.up(); await page.waitForTimeout(600);
    await settle(1500);
    r = await recOf(id);
    check((await drawn(r.id)).poles === 8, `one end dragged away: ${(await drawn(r.id)).poles} poles, the gap unwired`);
    await shot('5b-broken-apart');
    // the second part's two ends picked, Cmd+K: broken away, a line of its own
    l = await shown();
    await click(await onScreen(l.q[k + 1], l.lift));
    await click(await onScreen(l.q[l.q.length - 1], l.lift), MOD);
    await page.keyboard.press(`${MOD}+KeyK`); await page.waitForTimeout(900);
    const s2 = await sel(), away = s2[0] ?? '';
    await settle(1500);
    const ra = await recOf(away), rk = await recOf(id);
    check(away.startsWith('pwr:') && away !== id && ra?.pole === 'wood' && rk?.pts.length === 3 && !rk.gaps,
      `broken away: ${away} (${ra?.pts.length} poles, ${ra?.pole}), the line keeps ${rk?.pts.length}`);
    // merged back: one line, the ends 6 m apart joined by a run
    const merged = await page.evaluate(async (ids) => {
      const { planMerge } = await import('/src/editor/vendor/sculptor/state/mergeEntities.ts');
      const s = window.__accra.editor.store.getState();
      s.select(ids);
      const plan = planMerge(ids, s.entities);
      if (!plan.ok) return { ok: false, reason: plan.reason };
      s.mergeEntities(ids);
      return { ok: true, summary: plan.summary, sel: window.__accra.editor.store.getState().selectedIds.slice() };
    }, [id, away]);
    await settle(1500);
    const rm = merged.ok ? await recOf(merged.sel[0]) : null;
    check(merged.ok && rm?.pts.length === 8 && !rm.gaps && !(await recOf(id)) && !(await recOf(away)), `merged: "${merged.summary ?? merged.reason}", one line of ${rm?.pts.length} poles, the two gone`);
    // Fill in poles at 20 m, from Properties
    if (merged.ok) {
      const mid = merged.sel[0];
      await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.select([id]); s.updateEntity(id, { data: { ...s.entities[id].data, interval: 20 } }); }, mid);
      await page.waitForTimeout(600);
      const btn = page.getByRole('button', { name: 'Fill in poles' }).first();
      const has = await btn.count();
      if (has) await btn.click();
      await page.waitForTimeout(800);
      await settle(1500);
      const rf = await recOf(mid);
      check(has > 0 && rf?.pts.length > 8 && (await drawn(rf.id)).poles === rf.pts.length, `Fill in poles at 20 m: ${rm?.pts.length} -> ${rf?.pts.length} poles ("${(await status()).slice(0, 50)}")`);
      // a double-click on the line between two poles adds one there
      const l2 = await shown(), a = l2.q[0], b = l2.q[1];
      await lookAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, 40, -60);
      const midXY = await onScreen([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l2.lift);
      await page.mouse.dblclick(midXY[0], midXY[1]); await page.waitForTimeout(900);
      await settle(1500);
      const rd = await recOf(mid);
      check(rd?.pts.length === rf.pts.length + 1 && (await drawn(rd.id)).poles === rd.pts.length, `a double-click on the line: a pole added (${rf?.pts.length} -> ${rd?.pts.length})`);
      await lookAt(x0 + 65, y0 + 25, 0, 150, -55);
      await shot('5c-merged-filled');
    }
    await undo(merged.ok ? 7 : 4);
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    await page.waitForTimeout(800);
    check(!(await recOf(id)) || (await edits()) === start, 'undone: the line gone, the edits as loaded');
  }

  if (only.has('near')) {
    // timber and concrete lines of each arrangement, 22 m apart, running north-south, three poles each, a lamp on the
    // middle one; looked at close up
    const c = await state(() => { const p = window.__accra.editor.host.frame.toLocal(5.5466, -0.1915); return [p.x, p.y]; });
    c[0] += 60; c[1] += 0;
    const LOOKS = [
      { pole: 'wood', arrange: 'vertical', wires: 4, height: 9 },
      { pole: 'wood', arrange: 'horizontal', wires: 3, height: 9 },
      { pole: 'concrete', arrange: 'horizontal', wires: 3, height: 11 },
      { pole: 'concrete', arrange: 'both', wires: 7, height: 12 },
      { pole: 'wood', arrange: 'both', wires: 5, height: 10 },
      { pole: 'concrete', arrange: 'vertical', wires: 4, height: 10 },
    ];
    const ids = await page.evaluate(async ([c, LOOKS]) => {
      const m = await import('/src/editor/modules/powerLines.tsx'), s = window.__accra.editor.store, out = [];
      LOOKS.forEach((L, i) => {
        const e = m.createPowerLine([c[0] + i * 22, 0, -c[1]]);
        e.data = { ...e.data, ...L, local: [[0, -38], [0, 0], [0, 38]], lamps: [1] };
        s.getState().addEntity(e, false, 'Draw power line');
        out.push(e.id);
      });
      return out;
    }, [c, LOOKS]);
    await settle(3000);
    const eye = async (x, y, hd, back, up, pitch) => {
      const r = (hd * Math.PI) / 180;
      await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1500);
    };
    await eye(c[0] + 55, c[1] - 60, 15, 10, 8, 4);
    const d0 = await drawn('');
    console.log('  drawer:', JSON.stringify(await page.evaluate(async () => { const d = await window.__accra.editor.host.powerLines(); return { near: d.near && d.near.range, fars: d.fars.length, nearX: d.nearX, batches: d.batches.length, q: window.__accra.quality?.powerNear ?? null }; })));
    const nearMeshes = await page.evaluate(async () => { const d = await window.__accra.editor.host.powerLines(); return [...d.nears.values()].filter((n) => n.n).map((n) => `${n.key} x${n.n}`); });
    const ribbons = await state(() => (window.__accra.editor.host.scene.getObjectByName('power_lines')?.children ?? []).filter((o) => o.name.startsWith('cables_near') && o.visible).length);
    check(d0.near > 0 && nearMeshes.length > 0 && ribbons > 0, `close up: ${d0.near} poles stand as their near models (${nearMeshes.join(', ')}), ${ribbons} ribbon draw(s)`);
    await shot('6a-near-row');
    // each line's middle pole's head, from 5 m off to the south-west, a little under it; then its foot
    for (let i = 0; i < LOOKS.length; i++) {
      const L = LOOKS[i];
      await eye(c[0] + i * 22, c[1], 35, 5, L.height - 1.0, 8);
      await shot(`6b-${i}-${L.pole}-${L.arrange}-${L.wires}`);
    }
    await eye(c[0], c[1], 200, 3, 1.6, -12);
    await shot('6c-timber-foot');
    await eye(c[0] + 44, c[1], 200, 3, 1.6, -5);
    await shot('6d-concrete-foot');
    // the timber line's street mains at mid-span from 1.4 m (they hang west of the line: its left), and a lamp (over the
    // line's left: west)
    await eye(c[0] - 0.24, c[1] + 19, 60, 1.4, 6.5, 6);
    await shot('6e-cable-close');
    await eye(c[0] - 0.24, c[1] + 19, 20, 4, 6.2, 10);
    await shot('6e2-cables-along');
    await eye(c[0] + 110 - 1.0, c[1], 70, 3.5, 5.6, 14);
    await shot('6f-lamp');
    await eye(c[0] + 55, c[1] - 30, 20, 30, 3, 8);
    await shot('6g-street-view');
    await undo(LOOKS.length);
  }

  await page.waitForTimeout(1500);
  const end = await edits();
  check(end === start, `the edits as loaded (${end.length} vs ${start.length} chars)`);
  if (end !== start) {
    const a = JSON.parse(start), b = JSON.parse(end);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) console.log('  differs:', k);
  }
} finally {
  if (errors.length) console.log('page errors:', errors.slice(0, 12));
  await browser.close();
}
console.log(fail.length ? `${fail.length} FAILED` : 'all passed');
process.exitCode = fail.length ? 1 : 0;
