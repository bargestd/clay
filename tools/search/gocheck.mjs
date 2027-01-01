// "Take me there" and Enter on the full-screen map, in the game itself on the real GPU with real clicks and keys: the button stands by what was picked, and both take you straight there:
// the view while nobody plays; while playing the player, on foot to the very point or to the road by a building, in a vehicle with the vehicle as it was, out of it at sea. NOTHING IS
// SAVED: anything but GET is stopped here.
//   node tools/search/gocheck.mjs [--only=view,foot,drive,jet,train] [--base=http://127.0.0.1:5271/] [--q=medium] [--out=map-go]       some 20 s a part; pictures in docs/screens/<out>/ (out of git)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://127.0.0.1:5271/', only = (args.only ?? 'view,foot,drive,jet,train').split(','), out = join(ROOT, 'docs/screens', args.out ?? 'map-go'); await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser(), errors = [], fail = [], t0 = Date.now(); const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
const late = setTimeout(() => { console.log('FAIL not done in 4 minutes'); process.exit(1); }, 240000); late.unref();
const MIDDLE = [640, 400];
async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&game=1&hud=1&bm=makola&q=${args.q ?? 'medium'}&qset=sounds:0,engineVoices:0,sfxVoices:0,gameTraffic:0`); await waitForApp(page);
  await page.waitForFunction(() => window.__accra?.game && window.__accra.minimap?.big && window.__accra.minimap?.info && (window.__signs ??= import('/src/services/map.ts').then((m) => { window.__map = m; })) && window.__map?.signsOf().length > 300, null, { timeout: 90000, polling: 250 });
  await page.evaluate(() => {
    const A = window.__accra, G = A.game, c = () => G.snapshot, o = new Float32Array(4); window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    /** the player: east, north, up, how far over the ground, on foot (1), at a wheel (2), in the water (3); what they drive and its condition */
    window.me = () => { const how = G.where(o), s = c(), m = { how, mode: s[3], x: o[0], y: -o[1], up: o[3], over: o[3] - A.groundAt(o[0], -o[1]) };
      for (let i = 0; i < s[15]; i++) { const r = 64 + i * 32; if (!(s[r + 8] & 4)) continue; const [x, y, z, w] = s.subarray(r + 3, r + 7), h = 5104 + s[r + 22] * 24;
        Object.assign(m, { x: s[r] + s[1], y: s[2] - s[r + 2], up: s[r + 1], over: s[r + 1] - A.groundAt(s[r] + s[1], s[2] - s[r + 2]), model: s[r + 7], v: s[12], level: 1 - 2 * (x * x + z * z), cond: [...s.subarray(h, h + 15)].map((n) => +n.toFixed(3)) }); } return m; };
    window.eye = () => { const p = G.o.camera.position; return { x: p.x, y: -p.z, up: p.y - A.groundAt(p.x, -p.z) }; };
  });
  return page;
}
/** the map over a place, a click in its middle (so on that very place), and what stands there then */
const pick = async (page, x, y, mpp = 4) => {
  if (!await page.evaluate(() => window.__accra.minimap.big.open)) { await page.keyboard.press('KeyM'); await page.waitForTimeout(100); if (!await page.evaluate(() => window.__accra.minimap.big.open)) check(false, 'M opens the map'); }
  await page.evaluate(([x, y, mpp]) => { const b = window.__accra.minimap.big; if (!b.open) b.show(); b.x = x; b.y = y; b.mpp = mpp; b.view(); }, [x, y, mpp]); await page.mouse.move(600, 300); await page.mouse.move(...MIDDLE); await page.mouse.click(...MIDDLE); await page.waitForTimeout(150);
  return page.evaluate(() => { const b = document.querySelector('#bigmap .bm-go'), r = b.getBoundingClientRect(), w = window.__accra.waypoint.get(); return { shown: !b.hidden && r.width > 0, x: r.left + r.width / 2, y: r.top + r.height / 2, text: b.textContent, name: w?.name ?? '', w }; });
};
const shut = (page) => page.waitForFunction(() => !window.__accra.minimap.big.open, null, { timeout: 25000, polling: 50 });
/** gone there, by the button or by Enter: how long it took */
const go = async (page, by) => { const t = Date.now(); if (by === 'Enter') await page.keyboard.press('Enter'); else { const r = await page.evaluate(() => { const r = document.querySelector('#bigmap .bm-go').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.click(...r); } await shut(page); return ((Date.now() - t) / 1000).toFixed(1); };
const shot = (page, n) => page.screenshot({ path: join(out, `${n}.png`) }), far = (a, x, y) => Math.hypot(a.x - x, a.y - y), say = (m) => `${m.x.toFixed(0)}, ${m.y.toFixed(0)}, ${m.over.toFixed(1)} m over the ground`;
const MALL = [5178.9, 1337.8];
const parts = {
  async view(page) {
    await page.evaluate(async () => { window.__accra.game.stop(); await window.wait(300); });
    await page.evaluate(() => window.__accra.minimap.big.show()); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    check(await page.evaluate(() => window.__accra.minimap.big.open && document.querySelector('#bigmap .bm-go').hidden), 'nothing picked: no button, and Enter does nothing');
    let b = await pick(page, 3000, -1500, 8); check(b.shown && /Take me there/.test(b.text) && Math.abs(b.x - MIDDLE[0]) < 3 && b.y > MIDDLE[1] && b.y < MIDDLE[1] + 70, `a point picked: "${b.text}" under it`); await shot(page, 'view-picked');
    await page.mouse.move(900, 300); await page.mouse.down(); await page.mouse.move(1000, 360, { steps: 4 }); await page.mouse.up(); const c = await page.evaluate(() => { const r = document.querySelector('#bigmap .bm-go').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    check(Math.abs(c[0] - b.x - 100) < 2 && Math.abs(c[1] - b.y - 60) < 2, 'and it goes along when the map is dragged');
    b = await pick(page, 3000, -1500, 8); if (!b.shown) b = await pick(page, 3000, -1500, 8); const s = await go(page, 'button'), e = await page.evaluate(() => window.eye());
    check(far(e, 3000, -1500) < 400 && e.up > 40, `the button takes the view there in ${s} s (${far(e, 3000, -1500).toFixed(0)} m from it, ${e.up.toFixed(0)} m up)`); check(await page.evaluate(() => !window.__accra.waypoint.get()), 'and the waypoint is done with'); await page.waitForTimeout(2500); await shot(page, 'view-there');
    b = await pick(page, ...MALL); check(b.name === 'Chale City Mall', `a sign picked (${b.name})`); await shot(page, 'view-sign'); const s2 = await go(page, 'Enter'), f = await page.evaluate(() => window.eye()); check(far(f, ...MALL) < 260, `Enter takes the view there in ${s2} s (${far(f, ...MALL).toFixed(0)} m from it)`); await page.waitForTimeout(2500); await shot(page, 'view-mall');
  },
  async foot(page) {
    await page.evaluate(async () => { window.__accra.game.start(); window.__accra.game.setView('game'); for (let i = 0; i < 150 && !window.me().how; i++) await window.wait(200); });
    const st = await page.evaluate(() => { const l = window.__map.signsOf(); let s = { x: 0, y: 0, d: 1e9 }; for (let i = 0; i < l.length; i += 3) { const d = Math.hypot(l[i] + 4760, l[i + 1] - 1265); if (l[i + 2] === window.__map.SIGN.fuel && d < s.d) s = { x: l[i], y: l[i + 1], d }; } return s; });
    for (const [n, x, y, by, want] of [['station', st.x, st.y, 'Enter', 'road'], ['mall', ...MALL, 'button', 'door'], ['airport', 5233.8, -894.2, 'Enter', 'door'], ['canopy', 5183.2, -845.1, 'button', 'road'], ['mall-roof', MALL[0] + 30, MALL[1] + 20, 'Enter', 'road'], ['square', 3025, -6945, 'button', 'point'], ['sea', 8975, -5900, 'Enter', 'sea'], ['far', -38000, 20000, 'button', 'back']]) {
      const was = await page.evaluate(() => window.me()), b = await pick(page, x, y, n === 'mall-roof' ? 1 : 4), at = [b.w.x, b.w.y], s = await go(page, by); await page.waitForTimeout(1500); const m = await page.evaluate(() => window.me()), d = far(m, ...at); await shot(page, `foot-${n}`);
      if (want === 'back') check(far(m, was.x, was.y) < 30 && m.how === was.how, `past the city's edge: back where they were after ${s} s (${far(m, was.x, was.y).toFixed(0)} m from it)`);
      else if (want === 'sea') check(m.how === 3 && d < 15, `the sea, by ${by}: in the water there after ${s} s (${d.toFixed(1)} m from it, mode ${m.mode})`);
      else if (want === 'door') { const q = n === 'mall' ? [5130.3, 1379.2] : [5150.8, -832]; check(m.how === 1 && Math.abs(m.over) < 1.3 && far(m, ...q) < 4, `${b.name}, by ${by}: before its front door after ${s} s (${far(m, ...q).toFixed(1)} m from there, ${say(m)})`); }
      else check(m.how === 1 && Math.abs(m.over) < 1.3 && d < (want === 'point' ? 3 : 160), `${b.name || n}, by ${by}: on foot after ${s} s, ${d.toFixed(1)} m from it (${say(m)})`);
    }
  },
  async drive(page) {
    for (const model of ['lp-mercedes-amg-c63-coupe', 'moto']) {
      await page.evaluate(async (m) => { const G = window.__accra.game; G.start(); G.setView('game'); await G.kit.trip({ x: -190, z: 2250, heading: 0 }, false); G.pg.scene('drive', { model: m, x: -190, z: 2250, heading: 0 }); for (let i = 0; i < 40 && window.me().cond === undefined; i++) await window.wait(200); await window.wait(1500); }, model);
      const was = await page.evaluate(() => window.me()); check(was.cond !== undefined, `at the wheel of ${model} (${say(was)})`);
      for (const [n, x, y, by] of [['mall', ...MALL, 'Enter'], ['town', 3000, -1500, 'button']]) {
        // (moving, as one is when the map is opened at the wheel)
        await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); const v = await page.evaluate(() => window.me().v); await page.keyboard.up('KeyW');
        const b = await pick(page, x, y), s = await go(page, by); await page.waitForTimeout(1500); const m = await page.evaluate(() => window.me()); await shot(page, `drive-${model}-${n}`);
        check(m.mode === was.mode && m.model === was.model && Math.abs(m.over) < 1.3 && m.level > 0.9 && far(m, b.w.x, b.w.y) < 600, `${n}, by ${by}, from ${(Math.abs(v) * 3.6).toFixed(0)} km/h: still in it after ${s} s, ${far(m, b.w.x, b.w.y).toFixed(0)} m from it (${say(m)}, standing ${m.level?.toFixed(2)})`);
        const off = m.cond ? m.cond.map((c, i) => [i, was.cond[i], c]).filter(([i, a, c]) => i !== 10 && i !== 11 && Math.abs(a - c) > (i === 2 ? 0.02 : 0.001)) : ['gone']; check(!off.length, `and nothing of it has changed${off.length ? ` (${JSON.stringify(off)})` : ''}`);
      }
      await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); const v = await page.evaluate(() => window.me().v); await page.keyboard.up('KeyW'); check(Math.abs(v) > 1.5, `and it drives on (${(Math.abs(v) * 3.6).toFixed(0)} km/h)`);
    }
    const b = await pick(page, 8975, -5900, 4); await go(page, 'Enter'); await page.waitForTimeout(1500); const m = await page.evaluate(() => window.me()); await shot(page, 'drive-sea'); check(m.how === 3, `the sea, from a motorbike: in the water without it (mode ${m.mode})`);
  },
  async jet(page) {
    // (rolling on the runway: it goes back to its stand)
    const home = await page.evaluate(async () => { const A = window.__accra, G = A.game; G.start(); G.setView('game'); for (let i = 0; i < 100 && !A.jets; i++) await window.wait(200); const J = A.jets; await G.kit.trip({ x: J.mid[0], z: -J.mid[1], heading: 0 }, false); for (let i = 0; i < 100 && J.stats().state !== 'here'; i++) await window.wait(200);
      const at = J.stats().at[0]; await J.board(0); await window.wait(600); await J.line(); return at; });
    await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); const f = await page.evaluate(() => ({ aboard: window.__accra.jets.aboard, at: window.__accra.jets.stats().at[0], still: window.__accra.jets.flight.still })); check(f.aboard && !f.still, `in a jet, rolling (stand ${home})`); await shot(page, 'jet-rolling');
    const b = await pick(page, ...MALL), s = await go(page, 'Enter'); await page.keyboard.up('KeyW'); await page.waitForTimeout(1500); const m = await page.evaluate(() => ({ ...window.me(), aboard: window.__accra.jets.aboard, at: window.__accra.jets.stats().at[0] })); await shot(page, 'jet-mall');
    check(!m.aboard && m.how === 1 && Math.abs(m.over) < 1.3 && far(m, ...MALL) < 160, `out of it and at the mall after ${s} s (${say(m)})`); check(Math.hypot(m.at[0] - home[0], m.at[1] - home[1]) < 1, `and it is back at its stand (${m.at})`);
  },
  async train(page) {
    for (const how of ['riding', 'driving']) {
      const on = await page.evaluate(async (how) => { const A = window.__accra, G = A.game; G.start(); G.setView('game'); for (let i = 0; i < 100 && !(A.rail?.trains.length && A.railPlay); i++) await window.wait(200); const at = A.rail.ahead(0, G.o.camera.position, () => 0); await G.kit.trip({ x: at.x, z: -at.y, heading: 0 }, false); for (let i = 0; i < 100 && !A.rail.pesa?.ready; i++) await window.wait(200); if (how === 'driving') await A.rail.take(0); A.rail.aboard = 0; await window.wait(2500); return A.rail.aboard === 0 && !!A.rail.hands === (how === 'driving'); }, how);
      check(on, `${how} a train`); await shot(page, `train-${how}`); const b = await pick(page, ...MALL); const up = await page.evaluate(() => window.__accra.minimap.big.y); await page.keyboard.press('ArrowUp'); check(await page.evaluate((y) => window.__accra.minimap.big.y > y, up), 'the arrows move the map, not the train'); const s = await go(page, how === 'riding' ? 'button' : 'Enter'); await page.waitForTimeout(1500); const m = await page.evaluate(() => ({ ...window.me(), aboard: window.__accra.rail.aboard, hands: !!window.__accra.rail.hands })); await shot(page, `train-${how}-mall`);
      check(m.aboard < 0 && !m.hands && m.how === 1 && Math.abs(m.over) < 1.3 && far(m, ...MALL) < 160, `off it and at the mall after ${s} s (${say(m)})`);
    }
  },
};
try { for (const n of only) { const page = await open(); console.log(`-- ${n}, up after ${((Date.now() - t0) / 1000).toFixed(0)} s`); await parts[n](page); await page.close(); } } catch (e) { fail.push(String(e)); console.log('FAIL', e); } finally { await browser.close(); }
if (errors.length) { fail.push('errors'); console.log('page errors:\n' + [...new Set(errors)].slice(0, 8).join('\n')); }
console.log(fail.length ? `${fail.length} wrong` : 'all well'); process.exit(fail.length ? 1 : 0);
