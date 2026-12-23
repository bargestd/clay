// A busy market (about 200 stands, a seller at each: Kobina, 20 Dec 2026) laid at Kaneshie in the page alone (nothing saved).
// Needs the dev server on 5173.
//   node tools/trade/stands/busytest.mjs look <folder> [preset] [name,...] [night|pairs]   pictures, and who is drawn at
//                                             what level; pairs: each with the limits on and off, and a half turn made at once
//   node tools/trade/stands/busytest.mjs time [preset] [rounds] [parts]            the nearest-first limits on and off, in turns, on one
//                                                                            build (nothing else running)
import { readFileSync } from 'node:fs';
import os from 'node:os';
const R = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser, waitForApp } = await import(R + 'tools/lib.mjs');
const [mode = 'look', a1, a2, a3] = process.argv.slice(2);
const K = JSON.parse(readFileSync(R + 'src/render/tradeKinds.json')).kinds;
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ x >>> 16) >>> 0) / 4294967296; };
// the open ground round the south-east corner of Kaneshie Market's building: along its front, and along its east side
const COR = [-1776.6, -4909.2], SIDES = [{ u: [-.849, .528], n: [-.528, -.849] }, { u: [.518, .855], n: [.855, -.518] }];
const at = (side, along, out) => { const { u, n } = SIDES[side]; out += side * 3; return [COR[0] + u[0] * along + n[0] * out, COR[1] + u[1] * along + n[1] * out]; };
const ids = ['fruit', 'vegetables', 'grain', 'smoked-fish', 'yam', 'foodstuff', 'pineapple', 'charcoal', 'shoe-ground', 'clothes-rails', 'secondhand-table', 'corn', 'plantain', 'juice', 'ice-drinks', 'fruit-bare', 'vegetables-bare', 'smoked-fish-bare'].map((i) => K.findIndex((k) => k.id === i));
const recs = [];
let n = 0;
for (const side of [0, 1]) for (let lane = 0; lane < 2; lane++) for (const s of [-1, 1]) for (let i = 0; i < 25; i++) {
  const kind = ids[Math.floor(hash(Math.floor(i / 6) * 31 + lane * 977 + s + side * 7) * ids.length)];
  const { n: o } = SIDES[side], [x, y] = at(side, 3 + i * 3.2, 3.6 + lane * 5.2 + s * 1.7);
  // (each faces its lane: the row nearer the building outwards, the other back at it)
  recs.push(kind, x, y, null, Math.atan2(o[0] * s, -o[1] * s), n++ * 7919 % 16777216, 0, 0, 0, 1, .9, .4, 0, 0);
}
// The old way on this build: everybody within the near range full, everybody within the hair's range in full hair, every stand
// within its near range near. Changed in one page, seconds apart: between two pages the machine itself changes more.
const OLD = [900, 0, 900, 0], NEW = { high: [8, 44, 4, 60], ultra: [16, 88, 8, 110] };
// (a build by another session takes the cores: none may be running, and a round it broke into is thrown away)
import { execSync } from 'node:child_process';
const building = () => { try { return execSync('pgrep -x "rustc|cargo|wasm-opt|clang|Blender"', { stdio: ['ignore', 'pipe', 'ignore'] }).length > 0; } catch { return false; } };
const quiet = async () => { while (building()) await new Promise((r) => setTimeout(r, 1000)); };
const browser = await launchGpuBrowser({ uncapped: mode === 'time' });

async function open(q, set) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => console.log('  page error:', e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:5173/?harness=1${process.argv[6] === 'night' ? '&night=1' : ''}&q=${q}&qset=${['sounds:0', 'engineVoices:0', 'sfxVoices:0', set].filter(Boolean).join(',')}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.trade?.total > 2, null, { timeout: 120000 });
  return page;
}
const go = async (page, p) => {
  await page.evaluate((v) => window.__accra.look(...v), p);
  if (!await page.evaluate(() => window.__accra.idle(90000))) console.log('  not idle');
};
const settle = (page) => page.evaluate(async () => {
  const A = window.__accra;
  let was = '', same = 0;
  const t0 = performance.now();
  while (same < 4 && performance.now() - t0 < 25000) {
    await new Promise((r) => setTimeout(r, 500));
    const now = JSON.stringify([A.stats().life?.people ?? 0, A.trade.shown]);
    same = now === was ? same + 1 : 0;
    was = now;
  }
});
const lay = async (page) => {
  await page.evaluate((r) => window.__accra.trade.setPlaced(new Float32Array(r.map((v) => (v === null ? NaN : v))), new Float32Array(r.length / 14)), recs);
  await go(page, [COR[0] + 900, COR[1], 1.7, 90, -4]);
  await go(page, V.lane);
  await settle(page);
};
const who = (page) => page.evaluate(() => {
  const A = window.__accra, o = {};
  for (const g of A.life.groups) {
    const h = /^life_hairs_(l?)\d+$/.exec(g.mesh.name), p = /^life_ped(\d)_\d+$/.exec(g.mesh.name);
    if ((!h && !p) || !g.geom.instanceCount) continue;
    const k = h ? (h[1] ? 'hair light' : 'hair full') : 'people ' + ['near', 'middle', 'far', 'full'][p[1]];
    const t = (g.geom.drawRange.count === Infinity ? (g.geom.index?.count ?? 0) : g.geom.drawRange.count) / 3;
    (o[k] ??= [0, 0, 0]);
    o[k][0] += g.geom.instanceCount; o[k][1] += g.geom.instanceCount * t; o[k][2]++;
  }
  for (const k in o) o[k] = `${o[k][0]} in ${o[k][2]} draws, ${(o[k][1] / 1e6).toFixed(2)} M`;
  return { ...o, stands: A.trade.shown, life: A.stats().life };
});

// the ring of views: x, y, height, heading (0 north), pitch
const V = {
  lane: [...at(0, 45, 3.6), 1.7, 122, -4], laneBack: [...at(0, 45, 3.6), 1.7, 302, -4], lane2: [...at(1, 40, 8.8), 1.7, 31, -4],
  lane2Back: [...at(1, 40, 8.8), 1.7, 211, -4], end: [...at(0, 88, 3.6), 1.7, 122, -2], close: [...at(0, 30, 3.6), 1.6, 95, -8],
  side: [...at(0, 40, 22), 1.7, 32, -2], far: [...at(0, 40, 48), 2, 32, -2], corner: [COR[0] + 14, COR[1] - 16, 1.7, 318, -2],
  above: [...at(0, 60, 40), 22, 80, -26], above2: [...at(1, 60, 40), 22, 250, -26], drone: [...at(0, 25, 20), 8, 0, -20],
  top25: [...at(0, 40, 6), 25, 0, -89], top60: [...at(0, 20, 6), 60, 0, -89], top: [COR[0], COR[1], 130, 0, -89],
};
try {
  if (mode === 'look') {
    const page = await open(a2 ?? 'high', '');
    await lay(page);
    for (const name of a3 ? a3.split(',') : Object.keys(V)) {
      await go(page, V[name]);
      await settle(page);
      await page.screenshot({ path: `${a1 ?? '.'}/busy-${name}.png` });
      console.log(name, JSON.stringify(await who(page)));
      if (process.argv[6] !== 'pairs') continue;
      const limits = (l) => page.evaluate(async (l) => { window.__accra.life.setNearLimits(l[0], l[1], l[2]); window.__accra.trade.setNearCap(l[3]); await new Promise((r) => setTimeout(r, 700)); }, l);
      await limits(OLD);
      await page.screenshot({ path: `${a1 ?? '.'}/busy-${name}-old.png` });
      await limits(NEW[a2] ?? [0, 0, 0, 0]);
    }
    if (process.argv[6] === 'pairs') {
      // turned half round at once: who is at what level one frame on, and after a tenth of a second
      await go(page, V.laneBack);
      await settle(page);
      const at = () => page.evaluate(() => { const o = [0, 0, 0, 0]; for (const g of window.__accra.life.groups) { const m = /^life_ped(\d)_\d+$/.exec(g.mesh.name); if (m) o[m[1]] += g.geom.instanceCount; } return o; });
      console.log('before the turn (near, middle, far, full)', await at());
      await page.evaluate(async (v) => { window.__accra.look(...v); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }, V.lane);
      console.log('two frames after', await at());
      for (const ms of [60, 60, 120]) { await new Promise((r) => setTimeout(r, ms)); console.log(`${ms} ms on`, await at()); }
    }
  } else {
    const q = a1 ?? 'high', rounds = Number(a2 ?? 8);
    for (let i = 0; i < 60 && os.loadavg()[0] > 4; i++) await new Promise((r) => setTimeout(r, 5000));
    console.log('load at the start', os.loadavg()[0].toFixed(1));
    const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], f = (x) => x.toFixed(2);
    const read = (p, how) => p.evaluate(async ([on, L4, people = on, hair = people]) => {
      const A = window.__accra, L = A.life;
      A.trade.setShown(on); L.hide('ped', !people); L.hide('hair', !hair);
      if (L4) { L.setNearLimits(L4[0], L4[1], L4[2]); A.trade.setNearCap(L4[3]); }
      const raf = () => new Promise((r) => requestAnimationFrame(r));
      const t0 = performance.now();
      while (performance.now() - t0 < 700) await raf();
      const dt = [];
      let l = performance.now();
      for (let i = 0; i < 150; i++) { await raf(); const t = performance.now(); dt.push(t - l); l = t; }
      dt.sort((a, b) => a - b);
      const s = A.stats();
      return { m: dt[75], w: dt[148], calls: s.calls, tris: s.tris };
    }, how);
    const now = NEW[q] ?? [0, 0, 0, 0];
    // (Low and Medium have no near level: nothing to cap)
    const WAYS = { empty: [false, now], stands: [true, now, false], ...(NEW[q] ? { old: [true, OLD], fewer: [true, [...now.slice(0, 3), now[3] >> 1]] } : {}), new: [true, now] };
    if (process.argv[5] === 'parts' && NEW[q]) {
      for (const w of ['empty', 'old', 'fewer']) delete WAYS[w];
      Object.assign(WAYS, { 'no hair': [true, now, true, false], 'light hair': [true, [now[0], now[1], 0, now[3]]], 'no full': [true, [0, now[0] + now[1], now[2], now[3]]], 'half full': [true, [now[0] >> 1, now[1], now[2] >> 1, now[3]]] });
    }
    const p = await open(q, '');
    await lay(p);
    for (const [pose, v] of [['in the lane', V.lane], ['from the road', V.side]]) {
      await go(p, v);
      await settle(p);
      for (const w of Object.keys(WAYS).reverse().filter((w) => w === 'new' || w === 'old')) { await read(p, WAYS[w]); console.log(pose, w, JSON.stringify(await who(p)).slice(0, 330)); }
      const all = Object.fromEntries(Object.keys(WAYS).map((w) => [w, []]));
      let broken = 0;
      while (all.new.length < rounds && broken < rounds * 2) {
        await quiet();
        const order = all.new.length & 1 ? Object.keys(WAYS).reverse() : Object.keys(WAYS), got = {};
        let bad = false;
        for (const w of order) { got[w] = await read(p, WAYS[w]); bad ||= building(); }
        if (bad) { broken++; continue; }
        for (const w of order) all[w].push(got[w]);
      }
      const diff = (a, b) => all[a].map((x, i) => x.m - all[b][i].m);
      for (const w in all) console.log(`${pose} | ${w.padEnd(5)} ${f(med(all[w].map((x) => x.m)))} ms (${all[w].map((x) => f(x.m)).join(' ')}) p99 ${f(med(all[w].map((x) => x.w)))} draws ${med(all[w].map((x) => x.calls))} tris ${f(med(all[w].map((x) => x.tris)) / 1e6)} M`);
      for (const [a, b] of [...Object.keys(WAYS).filter((w) => / /.test(w)).map((w) => ['new', w]), ['old', 'empty'], ['new', 'empty'], ['stands', 'empty'], ['new', 'stands'], ['old', 'new'], ['new', 'fewer']].filter((q) => all[q[0]] && all[q[1]])) console.log(`${pose} | ${a} less ${b}: ${f(med(diff(a, b)))} ms (${diff(a, b).map(f).join(' ')})`);
      if (broken) console.log(`${pose} | ${broken} rounds thrown away (a build ran)`);
    }
    console.log('load at the end', os.loadavg()[0].toFixed(1));
  }
} finally { await browser.close(); }
