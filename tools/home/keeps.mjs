// A game saved in the hero's house and loaded: he stands again where he was, on the floor he was on, at once and on a page opened afresh. Then heavy rain: none of it falls in his rooms, and it does
// fall in his garden. Nothing of the city is written.
//   node tools/home/keeps.mjs <out dir> [--q=medium] [--base=http://127.0.0.1:5423/index.html]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const out = process.argv[2], arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 300)}`));
  for (const u of ['**/__world*', '**/__edits*']) await p.route(u, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  const open = async () => { await p.goto(`${arg('base', 'http://127.0.0.1:5423/index.html')}?q=${arg('q', 'medium')}&game=1&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p).catch(() => {}); await p.waitForFunction(() => { const A = window.__accra, o = new Float32Array(4), h = A?.home?.()?.house; return h && h.ready && A.game?.where(o) === 1 && h.room(...h.local(o[0], -o[1], o[3])); }, null, { timeout: 90000, polling: 250 }); await p.waitForTimeout(1500); };
  const put = (x, y, z) => p.evaluate(([x, y, z]) => { const g = window.__accra.home().house.world(x, y, z); window.__accra.game.kit.place({ x: g[0], y: g[2] + 0.05, z: -g[1], heading: 0 }); }, [x, y, z]);
  const me = () => p.evaluate(() => { const A = window.__accra, o = new Float32Array(4); A.game.where(o); const h = A.home().house, l = h.local(o[0], -o[1], o[3]); return { l: l.map((v) => +v.toFixed(2)), room: h.room(...l) }; });
  await open();
  for (const [slot, at] of [['up', [-1, -4.4, 3.3]], ['down', [2.6, 1.5, 0]]]) {
    await put(...at); await p.waitForTimeout(1200); const was = await me(), e = await p.evaluate((s) => window.__accra.game.kit.save(s), slot); await put(24, 4, -0.4); await p.waitForTimeout(1000); const away = await me(); await p.evaluate((s) => window.__accra.game.kit.load(s), slot); await p.waitForTimeout(2500); const now = await me();
    check(!e && away.room === null && Math.hypot(now.l[0] - was.l[0], now.l[1] - was.l[1]) < 0.3 && Math.abs(now.l[2] - was.l[2]) < 0.15, `saved in ${was.room} at ${was.l}, sent out to ${away.l}, loaded: ${now.room} at ${now.l}${e ? ` (${e})` : ''}`); }
  await open(); await p.evaluate(() => window.__accra.game.kit.load('up')); await p.waitForTimeout(2500); const again = await me(); check(again.room === 'Den' && Math.abs(again.l[2] - 3.3) < 0.15, `loaded on a page opened afresh: ${again.room} at ${again.l}`);
  await p.evaluate(() => window.__accra.weather().set({ rain: 1 })); for (const [n, at] of [['his-room', [5.2, -4.2, 3.3]], ['hall', [2.6, 1.5, 0]], ['terrace', [0, -8.6, 0]], ['garden', [4, -14, -0.4]]]) { await put(...at); await p.waitForTimeout(n === 'his-room' ? 3000 : 1500); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88 }); }
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
