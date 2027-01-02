// The hero before his mirrors in the running game, and his doors heard: he is put before each of two, seen from behind and through his own eyes, by day or night; then he walks through a door and
// what is played is written down (nothing comes out of the speakers). What a mirror costs is how long a picture takes with it and without. Nothing is written.
//   node tools/home/mirror.mjs <out dir> [--q=high] [--night] [--part=doors] [--base=http://127.0.0.1:5423/index.html]
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const out = process.argv[2], arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d; mkdirSync(out, { recursive: true });
const b = await launchGpuBrowser(); let failed = 0; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 300)}`)); p.on('console', (m) => { if (m.type() === 'error') console.log('     console:', m.text().slice(0, 300)); });
  await p.addInitScript(() => { const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { return to instanceof AudioDestinationNode ? to : c.call(this, to, ...r); }; });
  for (const u of ['**/__world*', '**/__edits*']) await p.route(u, (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${arg('base', 'http://127.0.0.1:5423/index.html')}?q=${arg('q', 'high')}&game=1&qset=sounds:0,engineVoices:0`); await waitForApp(p).catch(() => {});
  await p.waitForFunction(() => { const A = window.__accra, o = new Float32Array(4), h = A?.home?.()?.house; return h && A.game?.where(o) === 1 && h.levels.length > 30 && h.room(...h.local(o[0], -o[1], o[3])); }, null, { timeout: 90000, polling: 250 }); const t0 = Date.now(); await p.waitForFunction(() => !document.getElementById('loading') || getComputedStyle(document.getElementById('loading')).display === 'none' || +getComputedStyle(document.getElementById('loading')).opacity < 0.05 || window.__accra.openMs, null, { timeout: 70000, polling: 250 }); if (process.argv.includes('--night')) await p.evaluate(() => window.__accra.setNight(true)); await p.waitForTimeout(1500); console.log('     open', Date.now() - t0);
  await p.evaluate(async () => { const S = (await import('/src/rail/stationSounds.ts')).doorSounds(), play = S.play; window.heard = []; S.play = function (w, far, side) { window.heard.push([w, +far.toFixed(1), +side.toFixed(2), this.clips.size]); play.call(this, w, far, side); }; });
  const put = (x, y, z, tx, ty) => p.evaluate(([x, y, z, tx, ty]) => { const A = window.__accra, H = A.home().house, g = H.world(x, y, z), t = H.world(tx, ty, z); A.game.kit.place({ x: g[0], y: g[2] + 0.05, z: -g[1], heading: Math.atan2(t[0] - g[0], t[1] - g[1]) }); }, [x, y, z, tx, ty]);
  const face = (tx, ty, tz) => p.evaluate(async ([tx, ty, tz]) => { const A = window.__accra, H = A.home().house, cam = A.game.o.camera; for (let i = 0; i < 40; i++) { const g = H.world(tx, ty, tz), e = cam.matrixWorld.elements, want = Math.atan2(g[0] - e[12], -(g[1] + e[14]) * -1), now = Math.atan2(-e[8], e[10]); let d = want - now; d = Math.atan2(Math.sin(d), Math.cos(d)); A.game.input.lookX += Math.max(-0.3, Math.min(0.3, d * 0.5)); await new Promise((f) => setTimeout(f, 30)); } }, [tx, ty, tz]);
  const told = () => p.evaluate(() => { const A = window.__accra, M = A.home().house.mirror; return { shown: M.shown, drawn: M.drawn, hero: A.game.draw?.hero?.mesh.visible ?? null }; });
  if (arg('part', '') !== 'doors') for (const [name, at, to, n] of [['hall', [5.4, 1.5, 0], [5.6, -0.3, 1.6], 4], ['bath', [6.7, 3.4, 3.3], [5.5, 3.6, 4.85], 3]]) {
    await put(...at, to[0], to[1]); await p.waitForTimeout(900); await face(...to); await p.waitForTimeout(500); const t = await told(); check(t.shown === n, `${name}: its mirror is the one drawn (${JSON.stringify(t)})`); await p.screenshot({ path: `${out}/${name}-behind.jpg`, type: 'jpeg', quality: 88 });
    }
  // (away from them nothing is drawn for one)
  await put(-1, -2, 0, 3, -4); await p.waitForTimeout(700); const a = await told(); await p.waitForTimeout(400); const c = await told(); check(c.drawn === a.drawn && c.shown === -1, 'away from them none is drawn');
  const { default: list } = await import('../../src/home/house.json', { with: { type: 'json' } });
  for (const kind of [0, 1, 2]) { const d = list.doors.find((q) => q[0] === kind), m = [d[1] + d[4] * d[6] / 2, d[2] + d[5] * d[6] / 2, d[3]]; await p.evaluate(() => { window.heard.length = 0; }); await put(m[0] - d[5] * 1.5, m[1] + d[4] * 1.5, m[2], m[0], m[1]); await p.waitForTimeout(700); await face(m[0], m[1], m[2] + 1.5); await p.keyboard.down('KeyW'); await p.waitForTimeout(2400); await p.keyboard.up('KeyW'); if (kind === 2) await put(0, 2, 0, 3, 2); await p.waitForTimeout(3800);
    const l = await p.evaluate(() => window.heard), want = kind === 2 ? ['slide_open', 'slide_shut'] : ['push', 'latch']; check(want.every((w) => l.some((q) => q[0] === w && q[3] > 0)), `${['a room’s door', 'the front door', 'a glass door'][kind]} is heard (${JSON.stringify(l.slice(0, 4))})`); }
} finally { await b.close(); }
console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0);
