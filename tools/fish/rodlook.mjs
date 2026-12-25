// node tools/fish/rodlook.mjs <out folder> [--q=high] [--at=beach] [--kind=mullet] [--kg=<n>] [--long=<m>] [--shots=<list>] [--w=1280 --h=720]: fishing with the rod
// as the game draws it, on the shore's own page (playground/shore.html, held), in a browser without a window. The player is put there
// (src/playground/shoreFish.ts), and its careful hand casts, strikes and reels.
//   a shot:  <when>[+seconds]@<eye>    when: idle wind cast fly wait nibble take play land show (the first time from now that it does that, so many seconds in);
//            eye: game (the game's own), side, left, front, back, hands, reel, face, float, fish, fishfar, under, high
// --kind: what comes for the bait, whatever swims there; it comes in 1.5 s. Run in a turn of the one test page: tools/look/turn.sh run fish node …
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
import { giveLock, takeLock } from './kit.mjs';

const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = args.find((a) => !a.startsWith('--'));
const Q = arg('q', 'high'), W = +arg('w', 1280), H = +arg('h', 720), AT = arg('at', 'beach'), KIND = arg('kind', ''), KG = +arg('kg', 0), LONG = +arg('long', 0);
const SHOTS = arg('shots', 'idle+1@side,wind+0.8@side,fly+0.3@game,wait+1@side,play+2@game,play+3@side,show+1@front').split(',');
mkdirSync(OUT, { recursive: true });
await takeLock();
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('time', 170) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.shore.config.ts'), cacheDir: 'node_modules/.vite-fish', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { entries: ['playground/shore.html'] } });
await vite.listen();
const browser = await launchGpuBrowser();
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|program|fish|rod|GL_|hook/i.test(m.text()))) { if (++failed < 8) console.log('page:', m.text().slice(0, 1800)); } });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/shore.html?q=${Q}&wash=2&ui=0&hold=1&qset=${encodeURIComponent('sounds:0,engineVoices:0,sfxVoices:0')}`);
  await page.evaluate(() => window.__shore.ready);
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const said = await page.evaluate(async ([at, kind, kg, long]) => {
    const S = window.__shore, sh = await import('/src/game/shared.ts'), sp = await import('/src/render/seaLife/species.ts'), V = S.camera.position.constructor;
    let there = null; const go = S.angle.go(at).then((r) => { there = r; }, (e) => { there = String(e); });
    while (there === null) await S.play(0.25);
    await go;
    const g = S.life.game, A = g.angling, O = sh.ROD_OFF, R = sh.R, up = g.update.bind(g), send = A.send;
    const T = (window.__rod = { eye: 'game', log: [], sh });
    A.send = (m) => { if (m.type === 'rodFish') { if (kind) { const k = sp.FISH.findIndex((f) => f.id === kind), l = long || (sp.FISH[k].len[0] + sp.FISH[k].len[1]) / 2; m = { ...m, kind: k, long: l, kg: kg || (sp.FISH[k].heavy ?? 10) * l ** 3 }; } if (m.kind >= 0) { T.log.push(`comes: ${sp.FISH[m.kind].id} ${m.long.toFixed(2)} m ${m.kg.toFixed(2)} kg in ${m.wait.toFixed(1)} s`); m.wait = 1.5; } else T.log.push('nothing there'); } send(m); };
    const tell = A.tell; A.tell = (t, s) => { T.log.push(t); tell(t, s); };
    const eye = new V(), look = new V(), f = new V(), s = new V();
    // (where they are once a second, and why the rod goes away when nobody put it away: is she turned over, are they in the water)
    let since = 0, last = -1; const track = [];
    const where = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)} up ${p[2].toFixed(2)} heading ${p[3].toFixed(0)}, the ground ${S.ground.heightAt(p[0], p[1]).toFixed(2)}`;
    g.update = (dt) => {
      up(dt);
      { const c = g.snapshot, p = S.life.player(); if (c && p) { since += dt; if (since > 1) { since = 0; track.push(where(p)); if (track.length > 8) track.shift(); } const d = c[sh.ROD_OFF + sh.R.does]; if (d === 0 && last > 0) T.log.push(`the rod is put away: ${where(p)}; before: ${track.join(' | ')}`); last = d; } }
      const c = g.snapshot, p = S.life.player(); if (!c || !p || T.eye === 'game') return;
      const ox = c[sh.S.ox], oz = -c[sh.S.oy], at3 = (i) => new V(c[O + i] + ox, c[O + i + 1], c[O + i + 2] + oz), hd = (p[3] * Math.PI) / 180;
      f.set(Math.sin(hd), 0, -Math.cos(hd)); s.set(-f.z, 0, f.x);
      const body = new V(p[0], p[2], -p[1]), hand = at3(R.at), end = at3(R.end), off = (b, a, r, u) => eye.copy(b).addScaledVector(f, a).addScaledVector(s, r).setY(b.y + u);
      if (T.eye === 'side') { off(body, 1.2, 4.6, 1.5); look.copy(body).addScaledVector(f, 1.1).setY(body.y + 1.35); }
      if (T.eye === 'left') { off(body, 1.2, -4.6, 1.5); look.copy(body).addScaledVector(f, 1.1).setY(body.y + 1.35); }
      if (T.eye === 'front') { off(body, 3.2, 1.3, 1.45); look.copy(body).setY(body.y + 1.15); }
      if (T.eye === 'back') { off(body, -2.6, 0.9, 2.0); look.copy(body).addScaledVector(f, 3).setY(body.y + 1.2); }
      if (T.eye === 'hands') { off(hand, 0.55, 0.75, 0.25); look.copy(hand); }
      if (T.eye === 'reel') { off(hand, 0.25, -0.75, 0.1); look.copy(hand); }
      if (T.eye === 'face') { off(body, 1.1, 0.5, 1.6); look.copy(body).setY(body.y + 1.5); }
      if (T.eye === 'high') { off(body, -5, 5, 7); look.copy(body).lerp(end, 0.4); }
      if (T.eye === 'float') { off(end, -1.4, 0.7, 0.5); look.copy(end); }
      if (T.eye === 'fish') { off(end, -0.6, 1.0, 0.45); look.copy(end); }
      if (T.eye === 'fishfar') { off(end, -2.2, 2.6, 1.4); look.copy(end); }
      if (T.eye === 'under') { off(end, -0.5, 1.2, -0.35); look.copy(end).y -= 0.1; }
      const cam = S.camera; cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    };
    { const p = S.life.player(), w = await Promise.race([g.waterAt([p[0], -p[1]]), new Promise((r) => setTimeout(() => r(null), 2000))]); return JSON.stringify({ there, player: p, ground: S.ground.heightAt(p[0], p[1]), water: w && [...w], rod: S.angle.now() }); }
  }, [AT, KIND, KG, LONG]);
  console.log(said);
  for (const shot of SHOTS) {
    const r = await page.evaluate(async ([shot]) => {
      const S = window.__shore, T = window.__rod, [when, eye] = shot.split('@'), [name, more] = when.split('+'), want = T.sh.ROD[name];
      T.eye = 'game';
      const end = performance.now() + 45000;
      while (S.angle.now()?.does !== want && performance.now() < end) await S.play(0.05);
      if (S.angle.now()?.does !== want) return { say: `it never came to ${name}: ${JSON.stringify(S.angle.now())}`, log: T.log.splice(0) };
      const lead = Math.max(0, +(more ?? 0));
      if (lead > 0.6) await S.play(lead - 0.3);
      T.eye = eye; await S.play(Math.min(0.3, Math.max(0.05, lead)));
      S.frame(1 / 60);
      const c = document.getElementById('pg-view'), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0);
      return { say: JSON.stringify(S.angle.now()), log: T.log.splice(0), url: o.toDataURL('image/png') };
    }, [shot]);
    for (const l of r.log) console.log('   ', l);
    console.log(shot.padEnd(18), r.say);
    if (r.url) writeFileSync(join(OUT, `${AT}_${shot.replace(/[@+.]/g, '_')}.png`), Buffer.from(r.url.slice(22), 'base64'));
  }
} catch (e) { console.log('failed', e.message.slice(0, 1500)); failed++; } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close(); giveLock();
}
process.exit(failed ? 1 : 0);
