// The hero at home in the running game: a new game begun as the Play button does, then walked with the keys from where he wakes to every room on both floors, out by his front door to the road, and
// down the way to the end of the dock, his doors opening before him and his own floors and stairs under him. Nothing is written. Under two minutes; `--part=rooms|out` for one half.
//   node tools/home/walk.mjs [--q=low] [--part=rooms|out] [--shots=<folder>] [--world=<world.json to try>] [--base=http://127.0.0.1:5423/index.html]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d, part = arg('part', ''), shots = arg('shots', ''), world = arg('world', ''); if (shots) mkdirSync(shots, { recursive: true });
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (m.type() === 'error') console.log('     console:', m.text().slice(0, 200)); });
  for (const u of ['**/__world*', '**/__edits*']) await p.route(u, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); if (world) await p.route('**/edits/world.json*', (r) => r.fulfill({ path: world, contentType: 'application/json' }));
  // (a page opened as a player's: no place in its address, so the game begins at home)
  await p.goto(`${arg('base', 'http://127.0.0.1:5423/index.html')}?q=${arg('q', 'low')}&game=1&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p).catch(() => {});
  await p.waitForFunction(() => { const A = window.__accra, o = new Float32Array(4), h = A?.home?.()?.house; return h && A.game?.where(o) === 1 && h.room(...h.local(o[0], -o[1], o[3])) === 'His bedroom'; }, null, { timeout: 90000, polling: 250 }).then(() => check(true, 'a new game begins in his bedroom'), () => check(false, 'a new game begins in his bedroom'));
  await p.waitForTimeout(1500); const me = () => p.evaluate(() => { const A = window.__accra, o = new Float32Array(4), m = A.game.where(o), h = A.home().house, l = h.local(o[0], -o[1], o[3]); return { m, l: l.map((v) => +v.toFixed(2)), room: h.room(...l) }; }); const woke = await me(); check(Math.abs(woke.l[2] - 3.3) < 0.15, `he stands on his floor (${woke.l})`); if (shots) await p.screenshot({ path: `${shots}/wakes.jpg`, type: 'jpeg', quality: 88 });
  await p.evaluate(() => {
    const A = window.__accra, o = new Float32Array(4), house = A.home().house, w = house.work, dock = A.home().dock;
    // (the way: over the house's own floor, a quarter of a metre a step, doors as if open; kept clear of what stands there by its step)
    window.route = (from, want) => { const S = 0.25, key = (q) => `${Math.round(q[0] / S)},${Math.round(q[1] / S)},${Math.round(q[2] / 1.2)}`, seen = new Map([[key(from), null]]), list = [from]; for (let i = 0; i < list.length && i < 60000; i++) { const q = list[i]; if (want(q)) { const way = []; for (let k = q; k; k = seen.get(key(k))) way.push(k); return way.reverse(); }
      for (const [dx, dy] of [[S, 0], [-S, 0], [0, S], [0, -S], [S, S], [S, -S], [-S, S], [-S, -S]]) { const e = Array.from(w.step(q[0], q[1], q[2], dx, dy, 0.27, false)); if (Math.hypot(e[0] - q[0] - dx, e[1] - q[1] - dy) > 0.03) continue; const k = key(e); if (!seen.has(k)) { seen.set(k, q); list.push(e); } } } return null; };
    /** keeps him on the way: he walks to where the view looks, so the view is turned */
    window.follow = (way, secs) => new Promise((done) => { let i = 0, best = performance.now(), last = performance.now(); const t0 = last, cam = A.game.o.camera, t = setInterval(() => { A.game.where(o); const now = performance.now(), l = house.local(o[0], -o[1], o[3]);
      while (i < way.length - 1 && Math.hypot(way[i][0] - l[0], way[i][1] - l[1]) < 0.45) { i++; best = now; } const at = way[i], end = i === way.length - 1 && Math.hypot(at[0] - l[0], at[1] - l[1]) < 0.4; if (end || now - t0 > secs * 1000 || now - best > 7000) { clearInterval(t); done({ ok: end, at: l.map((v) => +v.toFixed(2)), step: i, of: way.length, next: at }); return; }
      const g = house.world(...at), e = cam.matrixWorld.elements, face = Math.atan2(-e[8], e[10]), want = Math.atan2(g[0] - o[0], g[1] + o[1]); let d = want - face; d = Math.atan2(Math.sin(d), Math.cos(d)); A.game.input.lookX += Math.max(-0.35, Math.min(0.35, d * 0.5)); last = now; }, 40); });
  });
  const go = async (name, want, secs = 30) => { const from = (await me()).l, way = await p.evaluate(([f, src]) => window.route(f, new Function('q', `return ${src}`)), [from, want]); if (!way) { check(false, `${name}: no way there from ${from}`); return false; } await p.keyboard.down('KeyW'); const r = await p.evaluate(([w, s]) => window.follow(w, s), [way, secs]); await p.keyboard.up('KeyW'); const m = await me();
    check(r.ok, `${name}: ${r.ok ? `walked ${(way.length * 0.28).toFixed(0)} m, stands at ${m.l}` : `stuck at ${r.at}, ${r.step} of ${r.of}, going to ${r.next.map((v) => v.toFixed(2))}`}`); if (shots) await p.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 88 });
    if (!r.ok) { const q = way[way.length - 1]; await p.evaluate(([x, y, z]) => { const A = window.__accra, g = A.home().house.world(x, y, z); A.game.kit.place({ x: g[0], y: g[2] + 0.05, z: -g[1], heading: 0 }); }, q); await p.waitForTimeout(1200); } return r.ok; };
  const { default: list } = await import('../../src/home/house.json', { with: { type: 'json' } });
  const inRoom = ([, x0, y0, x1, y1, f]) => { const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2]; return `Math.abs(q[0] - ${cx}) < ${(x1 - x0) * 0.36} && Math.abs(q[1] - ${cy}) < ${(y1 - y0) * 0.36} && Math.abs(q[2] - ${f}) < 0.3`; };
  if (part !== 'out') for (const n of ['Dressing room', 'His bathroom', 'Landing', 'Den', 'Bedroom two', 'Bedroom three', 'Family bathroom', 'Hall', 'Cloakroom', 'Living room', 'Kitchen', 'Passage', 'Guest bedroom', 'Guest bathroom', 'Laundry']) await go(n, inRoom(list.rooms.find((r) => r[0] === n)));
  if (part !== 'rooms') {
    await go('Hall, down the stairs', inRoom(list.rooms.find((r) => r[0] === 'Hall'))); await go('The drive, by the front door', 'q[0] > 18 && q[0] < 20 && q[1] > 1 && q[1] < 4 && q[2] < 0');
    const line = async (name, pts, secs) => { await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); const r = await p.evaluate(([w, s]) => window.follow(w, s), [pts, secs]); await p.keyboard.up('ShiftLeft'); await p.keyboard.up('KeyW'); const m = await me(); check(r.ok, `${name}: ${r.ok ? 'there' : `stuck, ${r.step} of ${r.of}`} at ${m.l}`); if (shots) await p.screenshot({ path: `${shots}/${name.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 88 }); return m; };
    await line('The road', [[24, 2, 0], [33.5, 1.2, 0]], 15); await line('Back round to the way to the sea', [[24, 1, 0], [21.5, -1.9, 0], [21.5, -6, 0], [14.5, -14.5, 0], [0, -15, 0]].map((q) => q), 25);
    await line('Down the way to the stairs', [[0.2, -26, 0], [1.6, -36, 0], [1.2, -50, 0], [-0.4, -64, 0], [-2, -80, 0], [-2.2, -95, 0], [-0.9, -110, 0], [-0.5, -120, 0]], 45); const end = await line('Down them, over the sand and out to the end of the dock', [[-0.5, -124, 0], [-0.5, -136, 0], [-0.5, -150, 0], [-0.5, -175, 0], [-0.5, -196, 0]], 45);
    check(end.l[2] + 5.45 > 1.2 && end.m === 1, `he stands on the dock, ${(end.l[2] + 5.45).toFixed(2)} m over the sea`);
  }
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
