// What the traffic's near vehicles cost where many stand together: at the busiest spot near a pose (the vehicle with
// the most others within 20 m), the camera `back` metres off at eye height, street life frozen (src/core/freeze.ts) so
// every variant has the same cars, on one page, interleaved rounds, uncapped, 240 frames each. Variants swap the
// converted cars' near groups live (src/npc/life.ts groups, batch 8 .. N_MODEL - 1; N_MODEL is 40 since 28 Oct 2026):
//   now    as loaded (load with --extra=&carlod=full for the source, as vehicles0c.bin has it)
//   g      as shipped for the game (vehicles0g.bin: tools/npc/carlod.mjs), made by the game's own functions
//   built  their role's built model (2,400 triangles)
//   none   not drawn
//   pon, poff, pall, ptread0  as loaded, with the near programs with the panels' code, without it, with every panel
//              open on both faces (Quality.lifePanels 1, 0, 2), and with it and no tread on the tyres (Quality.lifeTread
//              false): load with --extra=&panelab=1; src/npc/life.ts panelAb
//   r<k>e<mm>  reduced in the page by meshoptimizer to k thousand triangles or an error of mm millimetres
//   nearonly   the outer level's groups (Quality.lifeCarOuter: load with --extra=&qset=lifeCarOuter:12) drawn with
//              the near level's geometry, as with the field at 0
// --shots=<prefix> photographs --shotvars at --dists metres from the spot (4,9,20).
//   node tools/npc/jamprof.mjs --pose=5478,-2600,2.2,25,-3 --back=14 --extra=&carlod=full --variants=now,g,built
// (25 Oct 2026: docs/worklog/playmode-session.md)
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://127.0.0.1:5173/');
const rounds = +opt('rounds', 3);
const pose = opt('pose', '2123.3,-6134.7,1.8,22,-4').split(',').map(Number);
const back = +opt('back', 9), up = +opt('up', 1.7), pitch = +opt('pitch', -6);
const browser = await launchGpuBrowser({ uncapped: opt('vsync', '0') !== '1' });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  page.on('console', (m) => { if (m.text().startsWith('reduced')) console.log('  ' + m.text()); });
  await page.goto(`${url}?harness=1&q=${opt('q', 'high')}${opt('extra', '')}`);
  await waitForApp(page);
  await page.evaluate((p) => window.__accra.look(...p), pose);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 120000, polling: 250 });
  await page.waitForTimeout(10000);
  const who = await page.evaluate(() => {
    const f = window.__accra.life.u.uLife.value.image.data;
    const start = f[10], n = f[11], ox = f[2], oy = f[3];
    const all = [];
    for (let i = 0; i < n; i++) { const k = (start + i * 3) * 4; all.push({ e: f[k + 4] + ox, n: oy - f[k + 6], h: f[k + 7], kd: Math.floor(f[k + 9] / 8) }); }
    for (const a of all) a.near = all.reduce((s, b) => s + (Math.hypot(a.e - b.e, a.n - b.n) < 20 ? 1 : 0), 0);
    all.sort((a, b) => b.near - a.near);
    return all[0] ?? null;
  });
  if (!who) throw new Error('no vehicles');
  const side = 0.7;
  const ce = who.e + back * Math.sin(who.h + side), cn = who.n - back * Math.cos(who.h + side);
  const heading = (Math.atan2(who.e - ce, who.n - cn) * 180) / Math.PI;
  await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [ce, cn, up, heading, pitch]);
  await page.waitForTimeout(3000);
  // freeze: the same cars from here on
  await page.evaluate(async () => { const m = await import('/src/core/freeze.ts'); m.setFrozen(true); });
  await page.waitForTimeout(1500);
  const info = await page.evaluate(async () => {
    const { N_MODEL: N } = await import('/src/npc/layout.ts');
    const L = window.__accra.life, veh = L.kit.veh, f = L.u.uLife.value.image.data;
    const out = [];
    for (let m = 8; m < N; m++) { const c = f[16 + m * 2 + 1]; if (c > 0) out.push(`${veh.names[m]} x${c} (${((veh.near[m]?.index?.count ?? 0) / 3 / 1000).toFixed(0)}k tris)`); }
    let b = 0; for (let m = 0; m < 8; m++) b += f[16 + m * 2 + 1];
    const outer = [];
    for (let m = 8; m < N; m++) { const c = f[16 + (N + m) * 2 + 1]; if (c > 0) outer.push(`${veh.names[m]} x${c} (${((veh.outer?.[m]?.index?.count ?? 0) / 3 / 1000).toFixed(0)}k tris)`); }
    return { conv: out, built: b, outer };
  });
  console.log(`spot ${who.e.toFixed(0)},${who.n.toFixed(0)}: ${who.near} vehicles within 20 m; camera ${back} m off, ${up} m up`);
  console.log(`  near level now: ${info.conv.join(', ') || 'no converted car'}; built models near: ${info.built}`);
  if (info.outer.length) console.log(`  outer level now: ${info.outer.join(', ')}`);
  const variant = (v, shot) => page.evaluate(async (v) => {
    const { N_MODEL: N } = await import('/src/npc/layout.ts');
    const L = window.__accra.life, veh = L.kit.veh;
    L.__orig ??= new Map();
    // (the near programs with the panels' code and without: load with --extra=&panelab=1; src/npc/life.ts panelAb)
    if (v === 'pon' || v === 'poff' || v === 'pall' || v === 'ptread0') { if (!L.panelAb) throw new Error('no panelAb: load with --extra=&panelab=1'); L.panelAb(v === 'poff' ? 0 : v === 'pon' ? 1 : v === 'pall' ? 2 : 3); }
    for (const g of L.groups) {
      const m = g.batch;
      if (v === 'nearonly' || g.__onear) {
        // (the outer groups, N .. 2N - 1: their own geometry, or the near level's)
        if (m < N || m >= 2 * N) continue;
        const isGlass = g.mesh.renderOrder === 21, mm = m - N;
        g.__oown ??= g.geom;
        const src = isGlass ? veh.glass[mm] : veh.near[mm];
        g.__onear ??= (() => { const a = new g.__oown.constructor(); for (const k in src.attributes) if (k !== 'aStart') a.setAttribute(k, src.attributes[k]); a.setAttribute('aStart', g.__oown.getAttribute('aStart')); a.setIndex(src.index); a.boundingSphere = g.__oown.boundingSphere; return a; })();
        const use = v === 'nearonly' ? g.__onear : g.__oown;
        use.instanceCount = g.geom.instanceCount;
        g.geom = use; g.mesh.geometry = use;
        continue;
      }
      if (m < 8 || m >= N) continue;
      const isGlass = g.mesh.name?.includes('glass') || g.mesh.renderOrder === 21;
      if (!L.__orig.has(g)) L.__orig.set(g, g.geom);
      const orig = L.__orig.get(g);
      if (v === 'now' || v === 'pon' || v === 'poff' || v === 'pall' || v === 'ptread0') { g.geom = orig; g.mesh.geometry = orig; g.off = false; }
      else if (v === 'none') { g.geom = orig; g.mesh.geometry = orig; g.off = true; }
      else if (v === 'g') {
        // the near level as shipped (vehicles0g.bin), made by the game's own functions
        if (!L.__g) {
          const A = await import('/src/npc/assets.ts'), C = await import('/src/npc/carLevels.ts'), kernel = await C.carKernel();
          const meta = await (await fetch('data/v1/npc/vehicles.json')).json();
          const buf = await (await fetch('data/v1/npc/' + meta.near_g)).arrayBuffer();
          L.__g = new Map();
          for (let mm = 8; mm < N; mm++) {
            const rec = meta.models.find((x) => x.name === veh.names[mm]);
            if (!rec?.g) continue;
            const l = A.levelGeometry(C.carArrays(kernel, buf, [{ L: rec.g, slot: mm }], meta.vertex0, C.HOW.split | C.HOW.pane | (rec.role === 'moto' ? C.HOW.okada : 0)), rec.len);
            L.__g.set(mm, { body: l.geom, glass: l.glass });
          }
        }
        const src = L.__g.get(m);
        const pick = src ? (isGlass ? src.glass : src.body) : null;
        if (!pick) { g.geom = orig; g.mesh.geometry = orig; g.off = false; continue; }
        g.__galias ??= (() => { const a = new orig.constructor(); for (const k in pick.attributes) if (k !== 'aStart') a.setAttribute(k, pick.attributes[k]); a.setAttribute('aStart', orig.getAttribute('aStart')); a.setIndex(pick.index); a.boundingSphere = orig.boundingSphere; return a; })();
        g.__galias.instanceCount = orig.instanceCount;
        g.geom = g.__galias; g.mesh.geometry = g.__galias; g.off = false;
      }
      else if (v.startsWith('r')) {
        const mm = v.match(/^r(\d+)e(\d+)$/), budget = +(mm ? mm[1] : v.slice(1)) * 1000, errM = mm ? +mm[2] / 1000 : 0;
        L.__red ??= new Map();
        const key = `${v}:${g.mesh.name}`;
        if (!L.__red.has(key)) {
          const { MeshoptSimplifier: M } = await import('/node_modules/meshoptimizer/index.js');
          await M.ready;
          const P = orig.getAttribute('position'), idx = Uint32Array.from(orig.index.array);
          const tris = idx.length / 3;
          let out = idx;
          if (tris > budget) {
            const N = orig.getAttribute('normal'), C = orig.getAttribute('aCol');
            const n = P.count, attr = new Float32Array(n * 6);
            for (let i = 0; i < n; i++) { attr[i*6] = N.getX(i); attr[i*6+1] = N.getY(i); attr[i*6+2] = N.getZ(i); attr[i*6+3] = C.getX(i); attr[i*6+4] = C.getY(i); attr[i*6+5] = C.getZ(i); }
            const pos = P.array instanceof Float32Array && P.itemSize === 3 ? P.array : Float32Array.from({ length: n * 3 }, (_, k) => P.getComponent(Math.floor(k / 3), k % 3));
            // (the part byte: a vertex on a seam between parts is kept where it is)
            const lock = new Uint8Array(n), M2 = orig.getAttribute('aPM');
            for (let t = 0; t < idx.length; t += 3) { const a = M2.getX(idx[t]), b = M2.getX(idx[t+1]), c = M2.getX(idx[t+2]); if (a !== b || b !== c) lock[idx[t]] = lock[idx[t+1]] = lock[idx[t+2]] = 1; }
            const t0 = performance.now();
            [out] = M.simplifyWithAttributes(idx, pos, 3, attr, 6, [0.25, 0.25, 0.25, 0.5, 0.5, 0.5], lock, budget * 3, errM || 0.05, errM ? ['ErrorAbsolute'] : ['Prune']);
            console.log(`reduced ${v} ${g.mesh.name}: ${tris} -> ${out.length / 3} tris in ${(performance.now() - t0).toFixed(0)} ms`);
          }
          const a = new orig.constructor();
          for (const k in orig.attributes) a.setAttribute(k, orig.attributes[k]);
          a.setIndex(new orig.index.constructor(out, 1));
          a.boundingSphere = orig.boundingSphere;
          L.__red.set(key, a);
        }
        const a = L.__red.get(key);
        a.instanceCount = orig.instanceCount;
        g.geom = a; g.mesh.geometry = a; g.off = false;
      }
      else if (v === 'built') {
        if (isGlass) { g.geom = orig; g.mesh.geometry = orig; g.off = true; continue; }
        const role = veh.role[m], src = veh.near[role];
        if (!src) { g.off = true; continue; }
        g.__alias ??= (() => { const a = new orig.constructor(); for (const k in src.attributes) if (k !== 'aStart') a.setAttribute(k, src.attributes[k]); a.setAttribute('aStart', orig.getAttribute('aStart')); a.setIndex(src.index); a.boundingSphere = src.boundingSphere; return a; })();
        g.__alias.instanceCount = orig.instanceCount;
        g.geom = g.__alias; g.mesh.geometry = g.__alias; g.off = false;
      }
    }
    await new Promise((r) => setTimeout(r, 700));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => { let n = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    dt.shift(); dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { p50: dt[dt.length >> 1], p90: dt[Math.floor(dt.length * 0.9)], tris: s.tris, calls: s.calls };
  }, v);
  const res = {};
  for (let r = 0; r < rounds; r++) for (const v of opt('variants', 'now,built,none').split(',')) (res[v] ??= []).push(await variant(v));
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [v, rs] of Object.entries(res)) console.log(`  ${v.padEnd(6)} p50 ${med(rs.map((r) => r.p50)).toFixed(2)} ms [${rs.map((r) => r.p50.toFixed(1)).join(' ')}]  p90 ${med(rs.map((r) => r.p90)).toFixed(2)}  ${(rs[0].tris / 1e6).toFixed(2)} M tris  ${rs[0].calls} draws`);
  const shots = opt('shots', '');
  if (shots) for (const d of opt('dists', '4,9,20').split(',').map(Number)) {
    const e = who.e + d * Math.sin(who.h + side), n = who.n - d * Math.cos(who.h + side), hd = (Math.atan2(who.e - e, who.n - n) * 180) / Math.PI;
    await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [e, n, up, hd, pitch]);
    for (const v of opt('shotvars', 'now,r20').split(',')) { await variant(v); await page.waitForTimeout(400); await page.screenshot({ path: `${shots}-${d}m-${v}.png` }); }
  }
} finally { await browser.close(); }
