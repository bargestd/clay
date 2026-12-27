// Picking the city's street detail in the editor with the pointer (Kobina, 5 Nov 2026: "selecting entities (curbs,
// walls, pavement, lawns, drains) in the city is so hard. you can click so many times before it works or you have to go
// and select one that is far away first", and "adding a node between 2 close nodes almost always deletes one, even
// though the mouse is pointed nowhere close to one of them"). Checked on the real GPU against a dev server:
//   switch  over a street in Osu, a city kerb with its pavement behind it (and the drain beside it, when there is one),
//           read from the block's road pack as the editor reads it: one click each on the kerb, the pavement 1.5 m
//           behind it, the road 2.5 m in front, the drain, the kerb again, round three times. Each click must pick what
//           it is on, whatever was picked before it
//   slow    the page held up for 0.8 s in the middle of a click: the click still picks (it was lost: 27 Dec 2026)
//   nodes   a kerb drawn on the road with two nodes 1 m (and 0.6 m) apart; from 6, 10 and 16 m, looking along it and
//           across it, a double-click on the screen between the two must add a node there (never take one out); a
//           double-click on a node still takes it out, a press on one still picks it
//   outline the pavement picked, a double-click on its edge (where the kerb is) adds a node to the pavement and the
//           pavement stays picked, though the double-click's first click is on the kerb
// Nothing is saved (a fresh browser profile; every edit undone). Screenshots into docs/screens/<out>/ (out of git).
//   node tools/editor/pickcheck.mjs [--base=http://localhost:5186/] [--out=editor-pick] [--only=switch,slow,nodes,outline]
//     [--at=lat,lon] (where to look for the kerb: Osu by default; 5.5466,-0.1893 has drains beside its kerbs)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://localhost:5186/';
const only = new Set((args.only ?? 'switch,slow,nodes,outline').split(','));
const out = join(ROOT, 'docs/screens', args.out ?? 'editor-pick');
await mkdir(out, { recursive: true });
// (Playwright's own Chromium when it is installed, else the Mac's Google Chrome in a fresh profile of its own)
const browser = await launchGpuBrowser().catch(() => chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }));
const errors = [], fail = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const UNDO = process.platform === 'darwin' ? 'Meta+KeyZ' : 'Control+KeyZ';
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push(e.message));
  // over Osu, looking down at a slant
  await page.goto(`${base}?q=high#@${args.at ?? '5.5560,-0.1820'},500,20,-50`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  const shot = async (name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 }); console.log('  shot', name); };
  const sel = () => page.evaluate(() => window.__accra.editor.store.getState().selectedIds.slice());
  /** a world point (local metres x, y, height) on the screen, in client pixels */
  const toScreen = (x, y, h) => page.evaluate(([x, y, h]) => {
    const host = window.__accra.editor.host, cam = host.camera;
    cam.updateMatrixWorld();
    const v = [x, h, -y, 1], m = cam.matrixWorldInverse.elements, p = cam.projectionMatrix.elements;
    const mul = (e, a) => [0, 1, 2, 3].map((r) => e[r] * a[0] + e[4 + r] * a[1] + e[8 + r] * a[2] + e[12 + r] * a[3]);
    const c = mul(p, mul(m, v)), r = host.renderer.domElement.getBoundingClientRect();
    return [r.left + ((c[0] / c[3] + 1) / 2) * r.width, r.top + ((1 - c[1] / c[3]) / 2) * r.height];
  }, [x, y, h]);
  const ground = (x, y) => page.evaluate(([x, y]) => window.__accra.editor.host.terrain.heightAt(x, y), [x, y]);
  /** looking at (x, y) from `range` m away along heading `hd` (degrees from north), `pitch` down */
  const lookAt = async (x, y, hd, range, pitch) => {
    const r = (hd * Math.PI) / 180, down = (-pitch * Math.PI) / 180, back = range * Math.cos(down), up = range * Math.sin(down);
    await page.evaluate(([x, y, up, hd, pitch]) => window.__accra.look(x, y, up, hd, pitch), [x - Math.sin(r) * back, y - Math.cos(r) * back, up, hd, pitch]);
    await page.evaluate(() => window.__accra.idle(60000));
    await page.waitForTimeout(1200);
  };
  /** the selected outline's handles now (src/editor/draw.ts) */
  const handles = () => page.evaluate(() => { const o = window.__accra.editor.host.overlay.getObjectByName('editor_outline_handles'); return o?.visible ? o.geometry.attributes.position.count : 0; });

  // a city kerb near the camera with a pavement behind it: its longest straight piece, the side the pavement is on, and
  // a drain beside it if there is one
  const site = await page.evaluate(async () => {
    const { blockRoadBits } = await import('/src/editor/blockData.ts');
    const { blockAt } = await import('/src/editor/modules/blocks.tsx');
    const inRing = (x, y, pts, a, b) => { let c = false; for (let i = a, j = b - 2; i < b; j = i, i += 2) { const yi = pts[i + 1], yj = pts[j + 1]; if ((yi > y) !== (yj > y) && x < ((pts[j] - pts[i]) * (y - yi)) / (yj - yi) + pts[i]) c = !c; } return c; };
    const lineD = (x, y, pts, a, b) => { let d = Infinity; for (let i = a; i + 3 < b; i += 2) { const ax = pts[i], ay = pts[i + 1], ex = pts[i + 2] - ax, ey = pts[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)); d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y)); } return d; };
    const c = window.__accra.editor.host.camera.position, [i, j] = blockAt(c.x, -c.z).split(',').map(Number);
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const key = `${i + di},${j + dj}`, b = await blockRoadBits(key);
      if (!b) continue;
      const pavementAt = (x, y) => { for (let s = 0; s < b.sn; s++) { if (b.sKind[s] !== 1) continue; if (x < b.sBox[s * 4] || x > b.sBox[s * 4 + 2] || y < b.sBox[s * 4 + 1] || y > b.sBox[s * 4 + 3]) continue; const r = b.sRing[s]; if (inRing(x, y, b.sPts, b.rAt[r], b.rAt[r + 1])) return s; } return -1; };
      let best = null;
      for (let k = 0; k < b.kn; k++) for (let p = b.kAt[k]; p + 3 < b.kAt[k + 1]; p += 2) {
        const ax = b.kPts[p], ay = b.kPts[p + 1], ex = b.kPts[p + 2] - ax, ey = b.kPts[p + 3] - ay, len = Math.hypot(ex, ey);
        if (len < 12 || (best && (best.drain ? 1 : 0) * 1000 + best.len > len + 1000)) continue;
        const mx = ax + ex / 2, my = ay + ey / 2, nx = -ey / len, ny = ex / len;
        // (the pavement 1.5 m to one side, the road 2.5 m to the other: no pavement there)
        for (const side of [1, -1]) {
          const s = pavementAt(mx + side * nx * 1.5, my + side * ny * 1.5);
          if (s < 0 || pavementAt(mx - side * nx * 2.5, my - side * ny * 2.5) >= 0) continue;
          let drain = null;
          for (let q = 0; q < b.dn; q++) {
            if (b.dKind[q] !== 0) continue;
            const d = lineD(mx, my, b.dPts, b.dAt[q], b.dAt[q + 1]);
            if (d < 2.5 && (!drain || d < drain.d)) drain = { j: b.dIdx[q], d, w: b.dW[q] };
          }
          if (best && (best.drain ? 1000 : 0) + best.len > (drain ? 1000 : 0) + len) continue;
          best = { key, kj: b.kIdx[k], sj: s, len, mx, my, nx: side * nx, ny: side * ny, tx: ex / len, ty: ey / len, drain };
        }
      }
      if (best) {
        // the drain's middle: the point on its line nearest the kerb's middle
        if (best.drain) {
          let bd = Infinity;
          for (let q = 0; q < b.dn; q++) if (b.dIdx[q] === best.drain.j) for (let p = b.dAt[q]; p + 3 < b.dAt[q + 1]; p += 2) {
            const ax = b.dPts[p], ay = b.dPts[p + 1], ex = b.dPts[p + 2] - ax, ey = b.dPts[p + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
            const t = Math.max(0, Math.min(1, ((best.mx - ax) * ex + (best.my - ay) * ey) / l2)), x = ax + ex * t, y = ay + ey * t, d = Math.hypot(x - best.mx, y - best.my);
            if (d < bd) { bd = d; best.drain.x = x; best.drain.y = y; }
          }
        }
        // a city wall near it: the middle of its longest piece within 40 m
        const { blockWalls } = await import('/src/editor/blockData.ts');
        const w = await blockWalls(key);
        const walls = [];
        if (w) for (let q = 0; q < w.n; q++) for (let p = w.at[q]; p + 3 < w.at[q + 1]; p += 2) {
          const x = (w.pts[p] + w.pts[p + 2]) / 2, y = (w.pts[p + 1] + w.pts[p + 3]) / 2, len = Math.hypot(w.pts[p + 2] - w.pts[p], w.pts[p + 3] - w.pts[p + 1]);
          if (len < 4 || Math.hypot(x - best.mx, y - best.my) > 60) continue;
          walls.push({ i: q, x, y, len, h: w.h[q], nx: -(w.pts[p + 3] - w.pts[p + 1]) / len, ny: (w.pts[p + 2] - w.pts[p]) / len });
        }
        best.walls = walls.sort((a, b) => b.len - a.len).slice(0, 12);
        return best;
      }
    }
    return null;
  });
  check(!!site, site ? `a kerb with its pavement: block ${site.key}, kerb ${site.kj}, pavement ${site.sj}, a ${site.len.toFixed(0)} m straight${site.drain ? `, drain ${site.drain.j} ${site.drain.d.toFixed(2)} m off` : ', no open drain beside it'}` : 'a kerb with its pavement near the camera');

  if (site && only.has('switch')) {
    // from 14 m, looking across the kerb at the pavement (the road nearer the camera), 40 degrees down
    const hd = (Math.atan2(site.nx, site.ny) * 180) / Math.PI;
    await lookAt(site.mx, site.my, hd, 14, -40);
    await page.evaluate(() => window.__accra.editor.store.getState().setTool('select'));
    const g = await ground(site.mx, site.my);
    const targets = [
      ['kerb', `kerb:${site.key}:${site.kj}`, [site.mx, site.my, g + 0.15]],
      ['pavement', `surf:${site.key}:${site.sj}`, [site.mx + site.nx * 1.5, site.my + site.ny * 1.5, (await ground(site.mx + site.nx * 1.5, site.my + site.ny * 1.5)) + 0.15]],
      ['road', 'rway:', [site.mx - site.nx * 2.5, site.my - site.ny * 2.5, await ground(site.mx - site.nx * 2.5, site.my - site.ny * 2.5)]],
    ];
    if (site.drain) targets.push(['drain', `cdrain:${site.key}:${site.drain.j}`, [site.drain.x, site.drain.y, (await ground(site.drain.x, site.drain.y)) - 0.2]]);
    await shot('1-street');
    let good = 0, all = 0;
    const misses = [];
    for (let round = 0; round < 3; round++) {
      for (const [name, want, at] of targets) {
        const [px, py] = await toScreen(...at);
        await page.mouse.click(px, py);
        await page.waitForTimeout(700);
        const s = await sel();
        const ok = s.length === 1 && (want.endsWith(':') ? s[0].startsWith(want) : s[0] === want);
        all++; if (ok) good++; else misses.push(`${name} (round ${round + 1}) picked ${s.join() || 'nothing'}`);
        if (round === 0) await shot(`2-${name}`);
      }
    }
    check(good === all, `each click picks what it is on: ${good} of ${all}${misses.length ? ` (missed: ${misses.join('; ')})` : ''}`);
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    // a city wall near it, no block isolated: a click on its face at half its height, from a place it is seen from (the
    // depth under the pointer within 0.5 m of its line: not a roof in front of it)
    let w = null, gw = 0, pose = null;
    for (const c of site.walls) {
      const gc = await ground(c.x, c.y);
      for (const sd of [1, -1]) for (const range of [8, 14]) {
        await lookAt(c.x, c.y, (Math.atan2(-c.nx * sd, -c.ny * sd) * 180) / Math.PI, range, -20);
        const [px, py] = await toScreen(c.x, c.y, gc + c.h / 2);
        // (on its face: within 0.3 m of its line, along it, between its foot and its top; twice, a second apart)
        const onFace = () => page.evaluate(([px, py, c, gc]) => {
          const p = window.__accra.editor.host.pick(px, py);
          if (!p) return false;
          const x = p.x, y = -p.z, t = (x - c.x) * c.ny - (y - c.y) * c.nx, n = (x - c.x) * c.nx + (y - c.y) * c.ny;
          return Math.abs(t) < c.len / 2 - 1 && Math.abs(n) < 0.3 && p.y > gc + 0.2 && p.y < gc + c.h - 0.2;
        }, [px, py, c, gc]);
        if (await onFace() && (await page.waitForTimeout(1000), await onFace())) { w = c; gw = gc; pose = [c.x, c.y, (Math.atan2(-c.nx * sd, -c.ny * sd) * 180) / Math.PI, range, -20]; break; }
      }
      if (w) break;
    }
    if (w) {
      const want = `wall:${site.key}:${w.i}`;
      for (const isolated of [false, true]) {
        // (from the place it was seen from; isolating frames the block, and the camera is put back)
        if (isolated) { await page.evaluate((k) => { const s = window.__accra.editor.store.getState(); s.setBlocks([k]); s.isolate([k]); }, site.key); await page.waitForTimeout(1500); }
        await lookAt(...pose);
        let got = 0;
        const picks = [];
        for (let k = 0; k < 3; k++) {
          await page.evaluate(() => window.__accra.editor.store.getState().select([]));
          const [px, py] = await toScreen(w.x, w.y, gw + w.h / 2);
          const camAt = () => page.evaluate(() => { const c = window.__accra.editor.host.camera; return [c.position.x, c.position.y, c.position.z, c.rotation.x, c.rotation.y].map((v) => +v.toFixed(3)); });
          if (args.debug && k === 0) console.log('  before', JSON.stringify(await camAt()), [px, py].map((v) => v.toFixed(1)).join());
          await page.mouse.click(px, py);
          if (args.debug && k === 0) console.log('  after ', JSON.stringify(await camAt()));
          await page.waitForTimeout(700);
          const s = await sel();
          picks.push(s.join() || 'nothing');
          if (s[0] === want) got++;
          // (what the pointer was on, when it missed)
          else if (k === 0) console.log('  missed:', JSON.stringify(await page.evaluate(async ([px, py, key, c]) => {
            const h = window.__accra.editor.host, p = h.pick(px, py), { loadedWalls } = await import('/src/editor/blockData.ts');
            if (!p) return { pick: null };
            const x = p.x, y = -p.z;
            return { pick: [x.toFixed(2), y.toFixed(2), p.y.toFixed(2)], ground: h.terrain.heightAt(x, y).toFixed(2), wallTop: (h.terrain.heightAt(x, y) + c.h).toFixed(2),
              off: ((x - c.x) * c.nx + (y - c.y) * c.ny).toFixed(2), loaded: !!loadedWalls(key), status: window.__accra.editor.store.getState().status };
          }, [px, py, site.key, w])));
        }
        await shot(`2-wall${isolated ? '-isolated' : ''}`);
        check(got === 3, `a click on a city wall (${w.len.toFixed(0)} m, ${w.h.toFixed(1)} m high, ${isolated ? 'its block isolated' : 'no block isolated'}) picks it: ${got} of 3 (${[...new Set(picks)].join(', ')})`);
      }
      await page.evaluate(() => { const s = window.__accra.editor.store.getState(); s.select([]); s.showWholeCity(); });
      await page.waitForTimeout(1000);
    } else console.log(`  (none of ${site.walls.length} city walls within 60 m of the kerb is seen from 8 or 14 m)`);

    // an open city drain near it (as tools/editor/draincheck.mjs finds one): picked, then what is 2.5 m to either side of
    // it, then the drain again, round three times; each side click must leave the drain (it picks what is there)
    const d = await page.evaluate(async ([key, mx, my]) => {
      const { blockRoadBits } = await import('/src/editor/blockData.ts');
      const [i, j] = key.split(',').map(Number);
      let best = null;
      for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const k = `${i + di},${j + dj}`, b = await blockRoadBits(k);
        if (!b) continue;
        for (let q = 0; q < b.dn; q++) {
          if (b.dKind[q] !== 0 || b.dW[q] < 0.6) continue;
          for (let p = b.dAt[q]; p + 3 < b.dAt[q + 1]; p += 2) {
            const ex = b.dPts[p + 2] - b.dPts[p], ey = b.dPts[p + 3] - b.dPts[p + 1], len = Math.hypot(ex, ey), x = b.dPts[p] + ex / 2, y = b.dPts[p + 1] + ey / 2;
            if (len < 8) continue;
            const far = Math.hypot(x - mx, y - my);
            if (!best || far < best.far) best = { key: k, j: b.dIdx[q], w: b.dW[q], x, y, far, nx: -ey / len, ny: ex / len, hd: (Math.atan2(ex, ey) * 180) / Math.PI };
          }
        }
      }
      return best;
    }, [site.key, site.mx, site.my]);
    if (d) {
      const r = (d.hd * Math.PI) / 180;
      await page.evaluate(([x, y, hd]) => window.__accra.look(x, y, 6, hd, -45), [d.x - Math.sin(r) * 4, d.y - Math.cos(r) * 4, d.hd]);
      await page.evaluate(() => window.__accra.idle(60000));
      await page.waitForTimeout(1500);
      const want = `cdrain:${d.key}:${d.j}`, at = async (x, y, dz) => toScreen(x, y, (await ground(x, y)) + dz);
      const drainAt = await at(d.x, d.y, -0.3), sides = [await at(d.x + d.nx * 2.5, d.y + d.ny * 2.5, 0.1), await at(d.x - d.nx * 2.5, d.y - d.ny * 2.5, 0.1)];
      let good = 0, all = 0;
      const log = [];
      for (let round = 0; round < 3; round++) for (const [name, xy] of [['drain', drainAt], ['left of it', sides[0]], ['drain', drainAt], ['right of it', sides[1]]]) {
        await page.mouse.click(...xy);
        await page.waitForTimeout(700);
        const s = (await sel()).join() || 'nothing', ok = name === 'drain' ? s === want : s !== want;
        all++; if (ok) good++;
        if (round === 0) log.push(`${name}: ${s}`);
        if (round === 0 && name !== 'drain') await shot(`2-drain-${name.split(' ')[0]}`);
      }
      check(good === all, `a city drain (${d.w.toFixed(2)} m wide, ${d.far.toFixed(0)} m from the kerb) and what is beside it, each click its own: ${good} of ${all} (${log.join('; ')})`);
      await page.evaluate(() => window.__accra.editor.store.getState().select([]));
    } else console.log('  (no open city drain near the kerb)');
  }

  if (site && only.has('slow')) {
    await lookAt(site.mx, site.my, (Math.atan2(site.nx, site.ny) * 180) / Math.PI, 8, -40);
    const [px, py] = await toScreen(site.mx + site.nx * 1.5, site.my + site.ny * 1.5, (await ground(site.mx + site.nx * 1.5, site.my + site.ny * 1.5)) + 0.15), got = [];
    for (let k = 0; k < 3; k++) {
      await page.evaluate(() => {
        window.__accra.editor.store.getState().select([]);
        addEventListener('pointerdown', () => setTimeout(() => { const t = performance.now(); while (performance.now() - t < 800); }, 0), { capture: true, once: true });
      });
      await page.mouse.move(px, py); await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up();
      await page.waitForTimeout(1300);
      got.push((await sel()).join() || 'nothing');
    }
    check(got.every((g) => g === `surf:${site.key}:${site.sj}`), `a click the page is held up in for 0.8 s still picks: ${got.join(', ')}`);
    await page.evaluate(() => window.__accra.editor.store.getState().select([]));
  }

  if (site && only.has('nodes')) {
    // a kerb drawn on the road 3 m out from the city's: two long stretches with two nodes `gap` m apart between them
    const draw = async (gap) => {
      const cx = site.mx - site.nx * 3, cy = site.my - site.ny * 3, t = [site.tx, site.ty];
      const pts = [[-8, 0], [-gap / 2, 0], [gap / 2, 0], [8, 0]].map(([u]) => [cx + t[0] * u, cy + t[1] * u]);
      const id = await page.evaluate(async (pts) => {
        const d = await import('/src/editor/draw.ts');
        const s = window.__accra.editor.store.getState();
        s.setTool('kerb.draw');
        for (const [x, y] of pts) d.drawClick('kerb.draw', x, y);
        const before = new Set(Object.keys(window.__accra.editor.store.getState().entities));
        d.drawFinish('kerb.draw');
        const st = window.__accra.editor.store.getState();
        st.setTool('select');
        const id = Object.keys(st.entities).find((k) => !before.has(k) && st.entities[k].kind === 'kerb');
        st.select([id]);
        return id;
      }, pts);
      await page.waitForTimeout(600);
      return { id, pts };
    };
    for (const gap of [1, 0.6]) {
      const { id, pts } = await draw(gap);
      check(!!id && (await handles()) === 4, `a kerb drawn with nodes ${gap} m apart (${id}, ${await handles()} nodes)`);
      if (!id) continue;
      const mid = [(pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2];
      const gm = await ground(...mid);
      const hdAlong = (Math.atan2(site.tx, site.ty) * 180) / Math.PI, hdAcross = (Math.atan2(-site.nx, -site.ny) * 180) / Math.PI;
      const results = [];
      for (const [how, hd] of [['along', hdAlong], ['across', hdAcross]]) for (const range of [6, 10, 16]) {
        await lookAt(mid[0], mid[1], hd, range, -40);
        await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
        await page.waitForTimeout(400);
        const [a, b] = [await toScreen(pts[1][0], pts[1][1], await ground(...pts[1])), await toScreen(pts[2][0], pts[2][1], await ground(...pts[2]))];
        const [px, py] = await toScreen(mid[0], mid[1], gm);
        const n0 = await handles();
        await page.mouse.dblclick(px, py);
        await page.waitForTimeout(700);
        const n1 = await handles(), s = await sel(), apart = Math.hypot(a[0] - b[0], a[1] - b[1]);
        // (where the two discs as drawn, 14 px across, overlap under the pointer, it is on them: one goes)
        const onDiscs = apart / 2 < 7, okay = s[0] === id && (onDiscs ? n1 === n0 - 1 : n1 === n0 + 1);
        results.push(`${how} ${range} m (${apart.toFixed(0)} px apart${onDiscs ? ', the discs overlap there' : ''}): ${n0} -> ${n1}${s[0] === id ? '' : `, picked ${s.join() || 'nothing'}`}${okay ? '' : '  <- wrong'}`);
        if (!okay) fail.push(`gap ${gap} m ${how} ${range} m: ${n0} -> ${n1}`);
        if (gap === 1 && range === 10) await shot(`3-nodes-${how}`);
        if (n1 !== n0) { await page.keyboard.press(UNDO); await page.waitForTimeout(500); }
      }
      console.log(`${results.every((r) => !r.endsWith('<- wrong')) ? 'ok  ' : 'FAIL'} a double-click between nodes ${gap} m apart adds one there (off their discs):\n      ${results.join('\n      ')}`);
      // a double-click on a node takes it out; a press on one picks it
      await lookAt(mid[0], mid[1], hdAcross, 10, -40);
      await page.evaluate((id) => window.__accra.editor.store.getState().select([id]), id);
      await page.waitForTimeout(400);
      const [nx, ny] = await toScreen(pts[1][0], pts[1][1], await ground(...pts[1]));
      await page.mouse.click(nx, ny);
      await page.waitForTimeout(500);
      const picked = await page.evaluate(async () => (await import('/src/editor/draw.ts')).pickedNodes());
      check(picked.length === 1 && picked[0] === 1, `a click on a node picks it (${JSON.stringify(picked)})`);
      await page.waitForTimeout(600);
      const n0 = await handles();
      await page.mouse.dblclick(nx, ny);
      await page.waitForTimeout(700);
      const n1 = await handles();
      check(n1 === n0 - 1, `a double-click on a node takes it out (${n0} -> ${n1})`);
      if (n1 !== n0) { await page.keyboard.press(UNDO); await page.waitForTimeout(500); }
      // the drawn kerb taken away again (its Draw kerb undone)
      await page.keyboard.press(UNDO);
      await page.waitForTimeout(600);
      check(!(await page.evaluate((id) => !!window.__accra.editor.store.getState().entities[id], id)), 'the drawn kerb undone');
    }
  }

  if (site && only.has('outline')) {
    // the pavement picked, then a double-click on its edge where the kerb is, a few metres along from the kerb's middle
    const hd = (Math.atan2(site.nx, site.ny) * 180) / Math.PI;
    await lookAt(site.mx, site.my, hd, 12, -40);
    const id = `surf:${site.key}:${site.sj}`;
    // (picked by a click on it, as he would)
    const [ppx, ppy] = await toScreen(site.mx + site.nx * 1.5, site.my + site.ny * 1.5, (await ground(site.mx + site.nx * 1.5, site.my + site.ny * 1.5)) + 0.15);
    await page.mouse.click(ppx, ppy);
    await page.waitForTimeout(800);
    let s = await sel();
    check(s[0] === id, `the pavement picked by a click on it (${s.join() || 'nothing'})`);
    if (s[0] === id) {
      // the point on the pavement's outline nearest a spot 2 m along the kerb from its middle
      const along = [site.mx + site.tx * 2, site.my + site.ty * 2];
      const n0 = await handles();
      const edge = await page.evaluate(([id, x, y]) => {
        const o = window.__accra.editor.host.overlay.getObjectByName('editor_outline_handles'), a = o.geometry.attributes.position.array;
        const n = a.length / 3;
        let best = null;
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n, ax = a[i * 3], ay = -a[i * 3 + 2], ex = a[k * 3] - ax, ey = -a[k * 3 + 2] - ay, l2 = ex * ex + ey * ey || 1e-9;
          const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), px = ax + ex * t, py = ay + ey * t, d = Math.hypot(px - x, py - y);
          if (!best || d < best.d) best = { d, x: px, y: py, la: Math.hypot(x - ax, y - ay), lb: Math.hypot(x - ax - ex, y - ay - ey) };
        }
        return best;
      }, [id, ...along]);
      console.log(`  the pavement's edge ${edge.d.toFixed(2)} m from the spot on the kerb, its nodes ${edge.la.toFixed(1)} and ${edge.lb.toFixed(1)} m off`);
      const [ex, ey] = await toScreen(edge.x, edge.y, await ground(edge.x, edge.y));
      await page.mouse.dblclick(ex, ey);
      await page.waitForTimeout(900);
      s = await sel();
      const n1 = await handles();
      check(s[0] === id && n1 === n0 + 1, `a double-click on the pavement's edge adds a node to it and keeps it picked (${n0} -> ${n1}, picked ${s.join() || 'nothing'})`);
      await shot('4-pavement-node');
      if (n1 !== n0 || s[0] !== id) { await page.keyboard.press(UNDO); await page.waitForTimeout(600); }
      // nothing of the pavement left edited
      const left = await page.evaluate(([k, j]) => window.__accra.editor.host.worldEdits.data.blocks[k]?.surfaces?.edits?.[j] ?? null, [site.key, site.sj]);
      check(left === null || !left.rings, `the pavement's node undone (its edit: ${JSON.stringify(left)?.slice(0, 120)})`);
    }
  }
} finally {
  if (errors.length) console.log(`page errors (${errors.length}):\n  ` + [...new Set(errors)].slice(0, 8).join('\n  '));
  console.log(fail.length ? `\n${fail.length} FAILED` : '\nall passed');
  await browser.close();
}
