// node tools/fish/game.mjs <out folder> [--q=high] [--shots=<list>] [--set=<qset>] [--w=1600 --h=900] [--time=280]: the fish in the FULL game with the city, silent,
// in a browser without a window, each shot as the player sees it (the game's own frame loop, its water, its haze).
//   at:<x>/<y>/<up>/<heading>/<pitch>[:seconds]         the eye there (metres east and north; up over the sea: under 0 in the water)
//   show:<kind>[:further][:x[/depth]]                   beside a fish of a kind pinned before the eye off Labadi, its clock held
//   over:<kind>[:bed's depth][:eye's height]            a shoal under the eye, over the water
//   leap:<kind>[:seconds after it came out][:metres off]
//   catch:<number>[:metres off][:height]                one of the catch put on Labadi's sand for the picture (nothing is saved)
//   stall:<asset>[:x/height/z the eye, before it, metres][:x/height/z what it looks at]     a market stand (or a catch) alone on Labadi's sand for the picture (nothing is saved)
//   lake:<weija|korle>[:<water's depth>][:<eye's depth>][:<kind>]     in a lake's shallows, looking along its shore, or beside one of a kind pinned there
//   pane:<row's id>                                     the editor open with that row picked (sea:animals, sea:fish… , g:sealife, or `area`: a Sea life area drawn off Labadi, not saved)
//   rod:<does>[:seconds in][:eye][:kind]                the player on Labadi's wet sand with the rod, played by a careful hand (does: idle wind fly wait take play show;
//                                                       eye: game, side, fish, float)
//   heard:<kind>[:seconds]                             the eye by a leap of it, the clock running: what the sea life says to the ear (src/sound/page.ts), and whether it plays
//   eval:<name>=<js>                                    run in the page (`A`: __accra, `L`: the sea life), then a picture
// Run in a turn of the one test page: tools/look/turn.sh run fish node …
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
import { giveLock, takeLock } from './kit.mjs';

const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = args.find((a) => !a.startsWith('--'));
const Q = arg('q', 'high'), SHOTS = arg('shots', 'over:mullet').split(',');
mkdirSync(OUT, { recursive: true });
await takeLock();
const stop = setTimeout(() => { console.log('out of time'); giveLock(); process.exit(1); }, +arg('time', 280) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-fish-game', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { entries: ['index.html'] } });
await vite.listen();
const browser = await launchGpuBrowser({ uncapped: false });
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: +arg('w', 1600), height: +arg('h', 900) } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' && /shader|program|fish|sealife|GL_/i.test(m.text())) { failed++; if (failed < 8) console.log('page:', m.text().slice(0, 900)); } });
  const t0 = Date.now(), set = [SHOTS.some((k) => k.startsWith('heard')) ? 'engineVoices:0' : 'sounds:0,engineVoices:0,sfxVoices:0', arg('set', '')].filter(Boolean).join(',');
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?q=${Q}&qset=${encodeURIComponent(set)}#@5.5570,-0.1410,40,165,-20`, { timeout: 60000 });
  // (a dependency found late is bundled again and what asked for the old one is refused: loaded once more then)
  let late = false;
  page.on('response', (r) => { if (r.status() === 504) late = true; });
  const up = () => page.waitForFunction(() => window.__accra?.editor?.host, null, { timeout: 60000, polling: 250 }).then(() => true, () => false);
  if (!(await up())) { console.log(late ? 'loaded again: a dependency came late' : 'loaded again'); await page.reload({ timeout: 60000 }); if (!(await up())) throw new Error('the game never came up'); }
  await page.evaluate(() => window.__accra.idle(60000));
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const shot of SHOTS) {
    // (browsers let sound on only after a key)
    if (shot.startsWith('heard')) { await page.keyboard.press('F8'); await page.waitForTimeout(1500); }
    const say = await page.evaluate(async (shot) => {
      const A = window.__accra, H = A.editor.host, T = H.terrain, C = H.camera, L = (window.__fish ??= await H.seaLife()), [how, ...a] = shot.split(':'), pause = (s) => new Promise((r) => setTimeout(r, s * 1000));
      const face = (cam, at) => { const d = at.map((v, k) => v - cam[k]); C.position.set(...cam); H.cam.yaw = Math.atan2(-d[0], -d[2]); H.cam.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); H.cam.applyRotation(); };
      const out = (deep, x = 9200) => { let y = -5320; while (T.heightAt(x, y) > -deep && y > -30000) y -= deep > 8 ? 50 : 5; return y; };
      const aim = (x, y, up, h, p) => { const r = (h * Math.PI) / 180, t = (p * Math.PI) / 180; face([x, up, -y], [x + Math.sin(r) * Math.cos(t), up + Math.sin(t), -(y + Math.cos(r) * Math.cos(t))]); };
      L.clock(null);
      const info = () => { const n = L.counts?.() ?? {}; return JSON.stringify({ ...n, last: L.last }).slice(0, 220); };
      if (how === 'at') { aim(...a[0].split('/').map(Number)); await A.idle(20000); await pause(+(a[1] ?? 2)); return info(); }
      if (how === 'eval') { await new Function('A', 'L', 'H', `return (async () => { ${a.join(':').replace(/^[^=]*=/, '')} })()`)(A, L, H); await pause(1.5); return ''; }
      if (how === 'show') {
        const deep = { hammerhead: 26, white: 26, marlin: 45, tuna: 30, skipjack: 30, dolphinfish: 30 }[a[0]] ?? 13, y = out(deep);
        aim(9200, y, -4, 165, 0); await A.idle(20000); await pause(1);
        const c = C.position, p = await L.show(a[0], [c.x + 5, -c.z + 5]);
        if (!p) return 'nowhere for it';
        const k = +(a[1] ?? 1), cam = p.cam.map((v, i) => p.look[i] + (v - p.look[i]) * k);
        face(cam, p.look); await pause(1.6); face(cam, p.look); await pause(0.2);
        return `bed ${T.heightAt(cam[0], -cam[2]).toFixed(1)}; ${info()}`;
      }
      if (how === 'over') {
        const up = +(a[2] ?? 3), y = out(+(a[1] ?? 2));
        aim(9200, y, up, 165, -45); await A.idle(20000); await pause(1);
        const p = await L.show(a[0], [9200, y]);
        if (!p) return 'nowhere for it';
        const cam = [p.look[0], up, p.look[2] - up * 0.8];
        face(cam, p.look); await pause(1.6); face(cam, p.look); await pause(0.2);
        return `bed ${T.heightAt(p.look[0], -p.look[2]).toFixed(1)}, the fish at ${p.look[1].toFixed(1)}; ${info()}`;
      }
      if (how === 'leap') {
        const y = out(a[0] === 'dolphinfish' ? 30 : 5);
        aim(9200, y, 3, 165, -20); await A.idle(20000); await pause(1);
        const c = C.position, l = await L.leapOf(a[0], [c.x + 6, -c.z + 6]);
        if (!l) return 'none that leaps here';
        const since = +(a[1] ?? 0.25), off = +(a[2] ?? 5 * l.long + 1), h = Math.hypot(l.way[0], l.way[2]) || 1, f = [l.way[0] / h, l.way[2] / h], at = [l.at[0] + f[0] * 0.5, l.at[1] + 0.25, l.at[2] + f[1] * 0.5];
        const cam = [at[0] - f[1] * off, at[1] + 0.22 * off + 0.4, at[2] + f[0] * off];
        face(cam, at); L.clock(performance.now() / 1000 + l.wait + since); await pause(1.2);
        return `out ${l.high.toFixed(2)} m, ${l.long.toFixed(2)} m long`;
      }
      if (how === 'heard') {
        const { pageSound } = await import('/src/sound/page.ts'), was = pageSound.splash, log = [], y = out(a[0] === 'dolphinfish' ? 30 : 5);
        aim(9200, y, 3, 165, -20); await A.idle(20000); await pause(1);
        const c = C.position, l = await L.leapOf(a[0], [c.x + 6, -c.z + 6]);
        if (!l) return 'none that leaps here';
        face([l.at[0] - 4, l.at[1] + 1.6, l.at[2] - 3], l.at);
        const t0 = performance.now(); pageSound.splash = (eye, x, h, z, k, big) => { log.push(`${((performance.now() - t0) / 1000).toFixed(1)} s: ${k.toFixed(2)} loud, ${big.toFixed(2)} big, ${Math.hypot(x - eye.position.x, h - eye.position.y, z - eye.position.z).toFixed(1)} m`); was.call(pageSound, eye, x, h, z, k, big); };
        await pause(Math.max(+(a[1] ?? 12), Math.min(40, l.wait + 3))); pageSound.splash = was;
        return `sound ${pageSound.on ? 'on' : 'OFF'}; its leap in ${l.wait.toFixed(1)} s; ${log.length} heard: ${log.slice(0, 8).join('; ')}`;
      }
      if (how === 'catch') {
        const x = 9030, y = -5290, z = T.heightAt(x, y), off = +(a[1] ?? 1.6), up = +(a[2] ?? 1.2);
        aim(x, y - 6, z + 2, 0, -20);
        const boat = a[0] === '4' ? [{ id: 'fish-boat', asset: 'accra/canoe#20', x, y, dz: 0, turn: 1.75, scale: [1, 1, 1] }] : [];
        const P = await H.placedAssets();
        await P.set([...P.placed.filter((p) => !String(p.id).startsWith('fish-')), ...boat, { id: 'fish-catch', asset: `accra/catch#${a[0]}`, x, y, dz: 0, turn: a[0] === '4' ? 1.75 : 0.4, scale: [1, 1, 1] }]);
        const m = [x, z + 0.2, -y], cam = [x, z + up, -y + off];
        await A.idle(20000); face(cam, m); await pause(2.5); face(cam, m); await pause(0.2);
        return `on the ground at ${z.toFixed(2)}`;
      }
      if (how === 'stall') {
        const x = 9030, y = -5290, z = T.heightAt(x, y), [ex, ey, ez] = (a[1] ?? '0/1.6/2.4').split('/').map(Number), [lx, ly, lz] = (a[2] ?? '0/0.7/0').split('/').map(Number), P = await H.placedAssets();
        if (window.__stall !== a[0]) {
          window.__stall = a[0]; aim(x, y - 6, z + 2, 0, -20);
          await P.set([...P.placed.filter((p) => !String(p.id).startsWith('fish-')), { id: 'fish-stall', asset: a[0], x, y, dz: 0, turn: Math.PI, scale: [1, 1, 1] }]);
          await A.idle(20000); await pause(1.2);
        }
        const cam = [x + ex, z + ey, -y + ez], m = [x + lx, z + ly, -y + lz];
        face(cam, m); await pause(0.9); face(cam, m); await pause(0.15);
        return `on the ground at ${z.toFixed(2)}`;
      }
      if (how === 'lake') {
        const B = { weija: [-15168.3, -3035.0, 14.04], korle: [47.0, -8128.5, 1.6] }[a[0]], deep = +(a[1] ?? 2.6), under = +(a[2] ?? 1.2);
        H.cam.groundAt = (x, y) => T.heightAt(x, y) - 2;   // (inland water is the eye's floor otherwise)
        let at = null;
        for (let r = 0; r < 1500 && !at; r += 10) for (let k = 0; k < 16 && !at; k++) { const x = B[0] + Math.cos(k * 0.3927) * r, y = B[1] + Math.sin(k * 0.3927) * r, d = B[2] - T.heightAt(x, y); if (d >= deep && d < deep + 1.4) at = [x, y, k * 0.3927]; }
        if (!at) return 'no such depth there';
        const cam = [at[0], B[2] - under, -at[1]], to = [at[0] - Math.sin(at[2]) * 30, B[2] - under - 1, -(at[1] + Math.cos(at[2]) * 30)];
        face(cam, to); await A.idle(30000); await pause(3); face(cam, to); await pause(0.2);
        if (a[3]) { const p = await L.show(a[3], [at[0] - Math.sin(at[2]) * 2.5, at[1] + Math.cos(at[2]) * 2.5]); if (!p) return 'nowhere for it'; const c2 = p.cam.map((v, i) => p.look[i] + (v - p.look[i]) * 1.3); face(c2, p.look); await pause(1.6); face(c2, p.look); await pause(0.2); }
        return `at ${at.map((v) => v.toFixed(1))}, the bed ${T.heightAt(at[0], at[1]).toFixed(1)}; ${info()}`;
      }
      if (how === 'pane') {
        const E = A.editor, st = () => E.store.getState();
        await E.setOpen(true); await pause(window.__pane ? 0.3 : 5); window.__pane = true;
        let id = a.join(':');
        if (id === 'area') {
          const m = await import('/src/editor/modules/seaLife.tsx'), was = new Set(Object.keys(st().entities)), y = out(6);
          m.addArea([[9170, y], [9230, y], [9230, y - 70], [9170, y - 70]]); await pause(2);
          id = Object.keys(st().entities).find((k) => !was.has(k)) ?? '';
        }
        if (!st().entities[id]) return `no row ${id}; of the sea: ${Object.keys(st().entities).filter((k) => k.startsWith('sea:') || k.includes('sealife')).join(' ')}`;
        st().select([id]); await pause(1.5);
        return `${id}: ${st().entities[id].name}`;
      }
      if (how === 'rod') {
        const G = A.game, sh = await import('/src/game/shared.ts'), sp = await import('/src/render/seaLife/species.ts'), O = sh.ROD_OFF, R = sh.R, ROD = sh.ROD, BTN = sh.BTN;
        const does = () => G.snapshot ? G.snapshot[O + R.does] : -1, until = async (f, s) => { const end = performance.now() + s * 1000; while (!f() && performance.now() < end) await pause(0.03); return f(); };
        if (!window.__rod) {
          let y = -5290; while (T.heightAt(9030, y) > 0.3 && y > -5600) y -= 0.5;   // (by the water: further up the bars' parasols stand between him and the eye)
          aim(9030, y + 8, T.heightAt(9030, y + 8) + 3, 180, -10); await A.idle(20000);
          G.start(); if (!(await until(() => G.snapshot && G.snapshot[16] > 0, 30))) return 'the game did not start';
          const me = window.__rod = { since: performance.now(), was: -1, held: false, kind: '', y };
          const angling = G.angling, send = angling.send;
          angling.send = (m) => { if (m.type === 'rodFish' && me.kind) { const k = sp.FISH.findIndex((f) => f.id === me.kind), l = (sp.FISH[k].len[0] + sp.FISH[k].len[1]) / 2; m = { ...m, kind: k, long: l, kg: (sp.FISH[k].heavy ?? 10) * l ** 3, wait: 1.5 }; } send(m); };
          G.setView('game'); G.pg.scene('player', { x: 9030, z: -y, heading: 180 }); await pause(2);
          G.press(BTN.rod);
          const hold = (v) => { if (v === me.held) return; me.held = v; G.input.held = v ? G.input.held | BTN.cast : G.input.held & ~BTN.cast; if (v) G.press(BTN.cast); };
          setInterval(() => {
            const d = does(), s = G.snapshot; if (d !== me.was) { me.was = d; me.since = performance.now(); }
            const t = (performance.now() - me.since) / 1000, pull = s[O + R.pull];
            hold(d === ROD.idle ? t > 1.2 : d === ROD.wind ? t < 1 : d === ROD.take ? t > 0.25 : d === ROD.play ? (me.held ? pull < 0.8 : pull < 0.5) : d === ROD.show ? t > 5 : false);
          }, 50);
        }
        const me = window.__rod, eye = a[2] ?? 'game'; me.kind = a[3] ?? me.kind;
        G.setView('game');
        if (!(await until(() => does() === ROD[a[0]], a[0] === 'show' || a[0] === 'land' ? 150 : 60)))   // (a strong fish takes a minute and more)
          return `it never came to ${a[0]}: ${does()}`;
        await pause(+(a[1] ?? 0.5));
        if (eye !== 'game') {
          G.setView('editor');
          const c = G.snapshot, S = sh.S, at = (i) => [c[O + i] + c[S.ox], c[O + i + 1], c[O + i + 2] - c[S.oy]], h = at(R.at), e = at(R.end);
          if (eye === 'side') face([h[0] + 4.6, h[1] + 0.3, h[2] + 1.2], [h[0], h[1] - 0.1, h[2] + 1.1]); else face([e[0] + 1.0, e[1] + 0.5, e[2] - 0.7], e);
          await pause(0.15);
        }
        return JSON.stringify({ does: does(), out: G.snapshot[O + R.out], pull: G.snapshot[O + R.pull], kind: G.snapshot[O + R.kind] });
      }
      return 'no such shot';
    }, shot);
    const file = `${shot.replace(/=.*/, '').replace(/[:/]/g, '_')}.jpg`;
    await page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 90 });
    console.log(shot.slice(0, 40).padEnd(42), say);
  }
} catch (e) { console.log('failed', e.message.slice(0, 1200)); failed++; } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close(); giveLock();
}
process.exit(failed ? 1 : 0);
