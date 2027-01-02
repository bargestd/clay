// What the hero is asked at his dock, and that each answer is done (src/home/dockPlay.ts, src/game/kit/ask.ts, wasm/accra-phys/src/errand.rs), in the game itself with its own keys.
//   node tools/home/dock.mjs [--only=ask,fish,dive,ski,boat] (and seats) [--q=medium] [--shots=DIR] [--base=http://127.0.0.1:5423/index.html]
//   --ring: with --shots, him from all round as well, once he sits and once he has the boat's rod (the camera let go of for it)
// The parts depend on nothing of each other: run `--only=ask,boat` and `--only=fish,dive,ski` at the same time, no more than two. Nothing is saved: what the page would write is stopped.
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const shots = arg('shots', ''), only = arg('only', 'ask,fish,dive,ski,boat').split(','), base = arg('base', 'http://127.0.0.1:5423/index.html'), q = arg('q', 'medium');
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
const b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  p.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 300)}`));
  for (const u of ['**/__world*', '**/__edits*', '**/__carmarks*']) await p.route(u, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${base}${base.includes('?') ? '&' : '?'}q=${q}&game=1&harness=1&qset=sounds:0,engineVoices:0,sfxVoices:0#@5.5430,-0.1470,60,0,-20`);
  await waitForApp(p).catch(() => {});
  await p.waitForFunction(() => window.__accra?.game?.running, null, { timeout: 60000 });
  await p.evaluate(() => window.__accra.look(5820, -6480, 20, 0, -20));
  await p.waitForFunction(() => window.__accra.home?.()?.dock && window.__accra.home().stats().told, null, { timeout: 60000 });
  // (what the physics says of an errand, kept as it goes by)
  await p.evaluate(() => { const g = window.__accra.game; window.said = []; const wait = setInterval(() => { if (!g.onErrand) return; clearInterval(wait); const f = g.onErrand; g.onErrand = (m) => { window.said.push([m.what, m.act]); f(m); }; }, 50); });

  const wait = (ms) => p.waitForTimeout(ms), shot = async (n) => { if (shots) await p.screenshot({ path: `${shots}/${n}.jpg`, type: 'jpeg', quality: 88 }); };
  /** put down in the dock's own axes, looking along (fx, fy) */
  const put = async (x, y, z, fx, fy) => { await p.evaluate(([x, y, z, fx, fy]) => { const d = window.__accra.home().dock.at, c = Math.cos(d[3]), s = Math.sin(d[3]); window.said.length = 0; window.__accra.game.kit.place({ x: d[0] + x * c - y * s, y: d[2] + z, z: -(d[1] + x * s + y * c), heading: Math.atan2(fx * c - fy * s, -(fx * s + fy * c)) }); }, [x, y, z, fx, fy]); await wait(1500);
    // (until he is there: the first time the ground has to come, which takes High some seconds)
    const end = Date.now() + 20000; while (Date.now() < end) { const m = await me(); if (Math.hypot(m.x - x, m.y - y) < 1.5) break; await wait(100); } await wait(2000); };
  /** where he is in the dock's axes, how high over the sea, and how he goes */
  const me = () => p.evaluate(() => { const o = new Float32Array(4), m = window.__accra.game.where(o), d = window.__accra.home().dock.at, e = o[0] - d[0], n = -o[1] - d[1], c = Math.cos(d[3]), s = Math.sin(d[3]); return { m, x: +(e * c + n * s).toFixed(2), y: +(n * c - e * s).toFixed(2), z: +(o[3] - d[2]).toFixed(2) }; });
  /** the middle of the craft he has taken, on the dock's own axes */
  const her = () => p.evaluate(() => { const b = window.__accra.game.o.craft.drawn?.berths.find((q) => q?.ready), d = window.__accra.home().dock.at; if (!b) return null; const q = b.round.center, e = q.x - d[0], n = -q.z - d[1], c = Math.cos(d[3]), s = Math.sin(d[3]); return [+(e * c + n * s).toFixed(2), +(n * c - e * s).toFixed(2)]; });
  /** he walks to (x, y) by the W key, the camera turned towards it, till `stop` */
  const walk = async (x, y, stop, ms) => { await p.evaluate(([x, y]) => { const A = window.__accra, d = A.home().dock.at, c = Math.cos(d[3]), s = Math.sin(d[3]), E = d[0] + x * c - y * s, N = d[1] + x * s + y * c, o = new Float32Array(4); clearInterval(window.turning); window.turning = setInterval(() => { A.game.where(o); const m = A.game.o.camera.matrixWorld.elements; let t = Math.atan2(E - o[0], N + o[1]) - Math.atan2(-m[8], m[10]); t = Math.atan2(Math.sin(t), Math.cos(t)); A.game.input.lookX += Math.max(-0.3, Math.min(0.3, t * 0.5)); }, 40); }, [x, y]); await wait(900); await p.keyboard.down('KeyW'); const v = await until(stop, ms); await p.keyboard.up('KeyW'); await p.evaluate(() => clearInterval(window.turning)); return v; };
  const asked = () => p.evaluate(() => { const e = document.querySelector('.gs-ask'); return e ? { title: e.querySelector('.gs-text')?.textContent, lines: [...e.querySelectorAll('button')].map((b) => b.textContent) } : null; });
  /** pictures from round him: [name, how far across the dock, how far towards the land, how high, from him] */
  const ring = async (n, views) => { if (!shots || !process.argv.includes('--ring')) return; await p.evaluate(() => { window.__accra.game.setView('editor'); }); await wait(300);
    for (const [v, x, y, z] of views) { await p.evaluate(([x, y, z]) => { const A = window.__accra, d = A.home().dock.at, c = Math.cos(d[3]), s = Math.sin(d[3]), o = new Float32Array(4); A.game.where(o); const e = x * c - y * s, n = x * s + y * c, X = o[0] + e, Y = -o[1] + n, up = z - 0.5; A.look(X, Y, o[3] + 0.5 + up - Math.max(A.groundAt(X, Y), 0), (Math.atan2(-e, -n) * 180) / Math.PI, (-Math.atan2(up, Math.hypot(e, n)) * 180) / Math.PI); }, [x, y, z]); await wait(1100); await shot(`${n}-${v}`); }
    await p.evaluate(() => { window.__accra.game.setView('game'); }); await wait(500); };
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await f(); if (v) return v; await wait(120); } return null; };
  const said = (what) => p.evaluate((w) => window.said.some((s) => s[0] === w), what);
  const choose = async (word) => { const a = await until(asked, 9000), k = a?.lines.findIndex((l) => l.includes(word)) ?? -1; check(k >= 0, `asked, "${word}" among it (${JSON.stringify(a?.lines)})`); if (k < 0) return false; await p.keyboard.press(`Digit${k + 1}`); await wait(250); check(!(await asked()), 'the question goes once answered'); return true; };
  /** he is asked nothing while he does it, and gets there */
  const goes = async (name, done, ms) => { const t = Date.now(); let seen = 0, again = 0; const r = await until(async () => { if (++seen % 5 === 0) { if (await asked()) again++; } return (await said(1)) ? 'gave up' : await done(); }, ms); check(r && r !== 'gave up', `${name}: there in ${((Date.now() - t) / 1000).toFixed(0)} s (${r === 'gave up' ? 'gave up' : JSON.stringify(await me())})`); check(!again, `${name}: not asked again on the way`); return r && r !== 'gave up'; };

  for (const part of only) {
    console.log(`-- ${part}`);
    if (part === 'ask') {
      await put(0, 30, 1, 0, -1); check(!(await asked()), 'on the sand before the dock nothing is asked');
      const a = await walk(0, 10, asked, 15000); await wait(300);
      const w = await me(); check(a && a.lines.length === 5 && w.m === 1, `walking on to it he is asked (${JSON.stringify(a)} at ${JSON.stringify(w)})`); await shot('ask');
      await p.keyboard.press('Digit8'); await wait(1500);
      check(!!(await asked()) && !(await her()), 'a number not on the list does nothing (8 is a boat put down otherwise)');
      const gone = await walk(0, 32, async () => !(await asked()), 15000); check(gone, 'walking off it, the question goes');
      await put(0, 20, 2.7, 0, -1); if (await choose('look around')) { await wait(4000); check(!(await asked()), 'having said so he is left alone'); }
      await put(0, 32, 1, 0, -1); await put(0, 20, 2.7, 0, -1); check(await until(asked, 5000), 'come back to it he is asked again');
      await p.evaluate(() => document.querySelector('.gs-ask button:last-child')?.click()); await wait(200); check(!(await asked()), 'a click answers too');
    }
    if (part === 'fish') {
      await put(0, 32, 1, 0, -1); await put(0, 18, 2.7, 0, -1);
      if (await choose('fish') && await goes('sit and fish', () => said(3), 60000)) {
        await wait(1200); const s = await me(); check(s.x < -0.4 && Math.abs(s.y + 36.2) < 0.4 && Math.abs(s.z - 1.76) < 0.05, `he sits on the edge (${JSON.stringify(s)}, the eye at ${await p.evaluate(() => window.__accra.game.o.camera.position.y.toFixed(2))})`); await shot('sit');
        await p.mouse.click(640, 400); await wait(600); await p.mouse.down(); await wait(1100); await p.mouse.up(); await wait(3500); await shot('cast'); await ring('sit', [['front', -3.5, 0.3, 0.6], ['left', -1.2, -3, 1.2], ['right', -1.2, 3, 1.2], ['below', -3, 1.5, -1.2], ['top', -0.5, 0.2, 5], ['back', 3, 1, 1.6]]);
        check(await p.evaluate(() => window.__accra.game.o.angling?.last?.what > 1), 'the line is thrown');
        check(await p.evaluate(() => window.__accra.game.angles), 'the rod is out'); check(!(await asked()), 'not asked while he fishes');
        await p.keyboard.down('KeyS'); await wait(250); await p.keyboard.up('KeyS'); check(await until(() => said(4), 9000), 'a direction gets him up'); await wait(800); const u = await me(); check(u.m === 1 && u.z > 2.3, `he stands on the boards again (${JSON.stringify(u)})`); await shot('up');
        check(await until(asked, 9000), 'then he is asked again');
      }
    }
    if (part === 'seats') {
      // sat down again and again, from here and there: every time at the same height
      const rows = [];
      for (let i = 0; i < Number(arg('n', '8')); i++) {
        await put(0, 32, 1, 0, -1); await put(0.5 * Math.sin(i * 2), -26 - (i % 5) * 2, 2.7, Math.sin(i), Math.cos(i)); if (!(await choose('fish'))) break;
        const seen = new Set(), end = Date.now() + 25000; while (Date.now() < end && !(await said(3))) { const z = (await me()).z; seen.add(z); await wait(60); }
        await wait(900); const w = await me(); rows.push(w.z); console.log('     ', JSON.stringify(w), 'on the way', [...seen].join(' ')); if (Math.abs(w.z - 1.76) > 0.06) await shot(`seat-${i}`);
      }
      check(rows.length > 0 && Math.max(...rows) - Math.min(...rows) < 0.05, `the same seat each time (${rows.join(', ')})`);
    }
    if (part === 'dive') { await put(0, 32, 1, 0, -1); await put(0, 18, 2.7, 0, -1); if (await choose('Dive') && await goes('dive', async () => (await me()).m === 3, 60000)) { await wait(700); await shot('dive'); await wait(3000); const w = await me(); check(w.m === 3 && w.x < -1.2, `he swims beside it (${JSON.stringify(w)})`); await shot('swims'); check(!(await asked()), 'nothing is asked in the water'); } }
    if (part === 'ski' || part === 'boat') {
      await put(0, 32, 1, 0, -1); await put(0, 18, 2.7, 0, -1); const word = part === 'ski' ? 'jet ski' : 'boat';
      if (await choose(word) && await goes(word, () => said(3), 75000)) { await wait(3500); const w = await me(); check(part === 'ski' ? w.m === 0 : Math.abs(w.x - 5.33) < 2.2, `he is on her (${JSON.stringify(w)})`); await shot(part); if (part === 'boat') { const lay = await her(); const hud = await p.evaluate(() => window.__accra.game.hudEl?.textContent ?? ''); check(/rod/.test(hud), `he is told of the rod (${hud})`); await p.keyboard.press('KeyY'); const out = await until(() => p.evaluate(() => window.__accra.game.angles), 20000); check(out, 'Y takes her rod out'); if (!out) console.log('     ', await p.evaluate(() => { const g = window.__accra.game, a = g.o.angling; return JSON.stringify({ here: a?.here, due: a?.due, making: !!a?.making, last: a?.last, enabled: g.input.enabled, said: window.said }); }), JSON.stringify(await me())); await wait(1500); await shot('boat-rod'); await ring('boat', [['stern', 0.5, 4.5, 1.6], ['land', -4, 1, 2.2], ['sea', 4.5, 0.5, 1.8], ['top', 0.3, 0.3, 7], ['near', -1.6, 2, 1.5]]); // (her own middle, from where she lay when he came aboard: he walks about in her)
        const rows = []; for (let i = 0; i < 24; i++) { rows.push(await her()); await wait(500); } if (arg('say')) console.log('     ', rows.map((r) => r?.join(',')).join(' ')); const off = rows.filter(Boolean).map((r) => Math.hypot(r[0] - rows[0][0], r[1] - rows[0][1])); check(off.length > 20 && Math.max(...off) < 0.8 && Math.hypot(rows[0][0] - lay[0], rows[0][1] - lay[1]) < 0.8, `she stays at her berth (lay at ${lay}, ${rows[0]} with the rod out, up to ${Math.max(...off).toFixed(2)} m from there in 12 s)`); } }
      check(!(await asked()), 'nothing is asked aboard');
    }
  }
  await p.close();
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
