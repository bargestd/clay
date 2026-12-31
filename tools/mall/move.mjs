// What moves in the mall's playground: a chair walked into, one carried and thrown, a plate broken, all put back; what the ear is told in the shops. Silent (the
// browser is headless and muted). Under a minute.   node tools/mall/move.mjs [--q=high] [--shots=<folder>] [--base=]
import { launchGpuBrowser } from '../lib.mjs';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), b = await launchGpuBrowser(); let failed = 0;
const check = (ok, what) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => check(false, `page error ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/mall\.(json|mp3)/.test(m.location().url)) check(false, m.text().slice(0, 200)); });
  await p.route('**/__world**', (r) => r.abort());
  await p.goto(`${arg('base') ?? 'http://localhost:5411'}/playground/mall.html?q=${arg('q') ?? 'high'}&dpr=1&ui=0`); await p.waitForFunction(() => window.__mall?.loose?.ready, null, { timeout: 60000 });
  const shot = async (n) => { if (arg('shots')) await p.screenshot({ path: `${arg('shots')}/${n}.jpg`, type: 'jpeg', quality: 88 }); };
  // (heard from the start: which of the mall's own recordings each knock is told as, null when it is left to the game's)
  await p.mouse.click(5, 5); await p.evaluate(() => document.exitPointerLock?.()); await p.waitForFunction(() => __mall.sound()?.ready, null, { timeout: 30000 });
  await p.evaluate(() => { const s = __mall.sound(), k = s.knock.bind(s); window.knocks = []; s.knock = (set, loud, hard, x, y, z) => { const i = __mall.mall.core.knock_as(set === 3, hard, x, y, z), mine = k(set, loud, hard, x, y, z); knocks.push(mine ? s.knocks[i] : `(${set})`); return mine; }; });
  const knocked = () => p.evaluate(() => { const o = [...new Set(knocks)]; knocks.length = 0; return o; });
  await p.evaluate(() => {
    const M = __mall, t = M.state, f = M.mall.fitout;
    // every copy of a piece: its lot, its place there, where it stands (map axes)
    window.all = (k) => { const o = []; for (let l = 0; l < 400; l++) { const m = f.copies(l, 0, k); if (!m) continue; for (let i = 0; i < m.count; i++) { const a = m.instanceMatrix.array, j = i * 16; o.push({ l, i, k, x: a[j + 12], y: -a[j + 14], z: a[j + 13] }); } } return o; };
    window.at = (c) => { const a = f.copies(c.l, 0, c.k).instanceMatrix.array, j = c.i * 16; return { x: a[j + 12], y: -a[j + 14], z: a[j + 13], up: a[j + 5], size: Math.hypot(a[j], a[j + 1], a[j + 2]) }; };
    // stand `d` m from a thing on a side that is clear, looking at it
    window.face = (c, d, lift = 0.3) => { let best = null; const near = all(6).concat(all(c.k === 6 ? 92 : c.k)).filter((o) => (o.l !== c.l || o.i !== c.i) && Math.hypot(o.x - c.x, o.y - c.y) < 3 && Math.abs(o.z - c.z) < 1); for (let a = 0; a < 24; a++) { const s = (a / 24) * Math.PI * 2, x = c.x + Math.sin(s) * d, y = c.y + Math.cos(s) * d, r = M.mall.core.step(x, y, t.z, 0, 0, 0.3), g = M.mall.core.step(x, y, t.z, -Math.sin(s) * 0.6, -Math.cos(s) * 0.6, 0.3); const free = Math.hypot(g[0] - x, g[1] - y) - Math.hypot(r[0] - x, r[1] - y) * 3 - (near.some((o) => Math.hypot(o.x - x, o.y - y) < 0.75) ? 1 : 0); if (!best || free > best.free) best = { free, x, y }; }
      Object.assign(t, { x: best.x, y: best.y, yaw: Math.atan2(c.x - best.x, c.y - best.y) * 180 / Math.PI, pitch: Math.atan2(c.z + lift - (t.z + 1.65), d) * 180 / Math.PI }); return best.free; };
  });
  const wait = (ms) => p.waitForTimeout(ms), ms = () => p.evaluate(() => ({ ...__mall.loose.stats, count: [...__mall.mall.core.loose_count()] }));
  // ---- walked into
  const c = await p.evaluate(() => { const t = __mall.state, all6 = all(6); let best; for (const c of all6) { t.z = c.z; const f = face(c, 1.5); if (!best || f > best.f) best = { ...c, f }; if (f > 0.55) break; } t.z = best.z; face(best, 1.5); return best; });
  await wait(900); const s0 = await ms(); check(s0.given > 0 && s0.given <= 96, `${s0.given} things of ${s0.count[0]} are the physics' round a chair of the food court`); check(s0.wrote === 0, `nothing stirred while nobody touched it (${s0.wrote} written)`); await shot('1_before');
  await p.focus('#pg-view'); await p.keyboard.down('KeyW'); await wait(900); await p.keyboard.up('KeyW'); await wait(1800);
  const c1 = await p.evaluate((c) => at(c), c), far = Math.hypot(c1.x - c.x, c1.y - c.y); check(far > 0.15 && far < 5 && c1.z > c.z - 0.05, `the chair went ${far.toFixed(2)} m, ${(c1.z - c.z).toFixed(3)} m up, upright ${c1.up.toFixed(2)}`); await shot('2_pushed');
  // ---- taken up and thrown
  await p.evaluate(() => { __mall.enter(40); __mall.loose.tidy(0, 0); }); await wait(300); const back = await p.evaluate((c) => at(c), c); check(Math.hypot(back.x - c.x, back.y - c.y) < 1e-4, 'put back where it was');
  await p.evaluate((c) => { __mall.state.z = c.z; face(c, 1.3, 0.45); }, c); await wait(700); const took = await p.evaluate(() => __mall.loose.hold(__mall.camera)); check(took, 'a look takes it up');
  await p.evaluate(() => { __mall.state.pitch = 0; }); await wait(1200); const up = await p.evaluate((c) => at(c), c); check(up.z > c.z + 0.3, `carried at ${(up.z - c.z).toFixed(2)} m`); await shot('3_carried');
  await p.evaluate(() => { __mall.loose.letGo(__mall.camera, 8); }); await wait(2500); const thrown = await p.evaluate((c) => at(c), c); check(Math.hypot(thrown.x - c.x, thrown.y - c.y) > 0.8 && thrown.z > c.z - 0.1, `thrown ${Math.hypot(thrown.x - c.x, thrown.y - c.y).toFixed(2)} m, lies ${(thrown.z - c.z).toFixed(2)} m over the floor`); { const k = await knocked(); check(k.includes('chair') || k.includes('drag'), `the chair is heard: ${k.join(' ')}`); } await shot('4_thrown');
  // ---- what breaks, what does not: each kind held up and thrown down
  for (const [name, k, breaks] of [['a fired pot', 206, true], ['a casserole', null, false], ['a trolley', 85, false]]) {
    const n = k ?? (await p.evaluate(() => { const t = __mall.mall.core.constructor.loose_table(); for (let o = 0; o < t.length; o += 6) if (Math.abs(t[o + 4] - 1.8) < 0.01 && t[o + 3] === 1) return t[o]; }));
    const v = await p.evaluate((k) => { const l = all(k); let best; for (const c of l.slice(0, 60)) { const s = __mall.mall.core.shop_at(c.x, c.y, c.z); __mall.state.z = __mall.shops[s] ? __mall.mall.core.arrive(s)[2] : 0; const f = face(c, 1.15, 0.1); if (!best || f > best.f) best = { ...c, f, sz: __mall.state.z }; } if (best) { __mall.state.z = best.sz; face(best, 1.15, 0.1); } return best; }, n);
    if (!v) { check(false, `${name}: none in the mall (piece ${n})`); continue; }
    await wait(900); const row = await p.evaluate((k) => all(k), n), b0 = (await ms()).broke, on = await p.evaluate(() => __mall.loose.hold(__mall.camera)); await shot(`5_${name.slice(2)}_held`);
    await p.evaluate(() => { __mall.state.pitch = 5; }); await wait(500); await p.evaluate(() => { __mall.state.pitch = -35; __mall.loose.letGo(__mall.camera, 9); }); await wait(1500); const s = await ms(); await shot(`6_${name.slice(2)}_after`);
    check(on && (s.broke > b0) === breaks, `${name} ${on ? 'taken up' : 'NOT taken up'}, ${s.broke > b0 ? 'broke' : 'whole'}`); { const k = await knocked(), want = { 'a fired pot': 'clay', 'a casserole': 'pot', 'a trolley': 'trolley' }[name]; check(k.includes(want), `${name} is heard: ${k.join(' ')}`); }
    // (one taken out of a nested row leaves the rest standing)
    if (n === 85) { const now = await p.evaluate((k) => all(k), n), went = row.filter((o, i) => Math.hypot(now[i].x - o.x, now[i].y - o.y) > 0.1).length; check(went > 0 && went <= 4, `${went} of ${row.length} trolleys moved`); }
  }
  await p.evaluate(() => { __mall.enter(40); __mall.loose.tidy(0, 0); }); await wait(400); check((await ms()).count[2] === 0, 'all put back'); const s = await ms(); console.log(`     the engine ${s.ms.toFixed(2)} ms a step in its worker; ${s.wrote} matrices written`);
  // ---- heard: the loudest going sound in each place (levels: people, court, air, cold, tills, fry, popcorn)
  await p.mouse.click(5, 5); await wait(500); const hears = async (find) => { await p.evaluate((f) => { const i = __mall.shops.findIndex((s) => new RegExp(f, 'i').test(s.name)); __mall.enter(i); __mall.state.hour = 18; }, find); await wait(700); return p.evaluate(() => __mall.sound() && [...__mall.sound().heard.loops].map((v) => +v.toFixed(2))); };
  for (const f of ['TrolleyMax', 'Bank', 'Cinema|Screen|Film']) console.log(`     ${f}:`, JSON.stringify(await hears(f)));
  const h = await hears('TrolleyMax'); check(h && h[3] + h[4] > 0.05, 'fridges or tills are heard in the supermarket'); await p.focus('#pg-view'); const o0 = await p.evaluate(() => __mall.sound().heard.once); await p.keyboard.down('KeyW'); await wait(1500); await p.keyboard.up('KeyW'); check((await p.evaluate(() => __mall.sound().heard.once)) > o0, 'steps are told');
} catch (e) { check(false, e.message.slice(0, 300)); } finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
