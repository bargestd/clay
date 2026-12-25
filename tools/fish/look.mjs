// node tools/fish/look.mjs <out folder> [--q=high] [--old] [--set=<qset>] [--shots=<list>] [--w=1280 --h=720]: the sea life's fish as the game draws them,
// on the sea's own page (playground/surf.html, held: nothing runs between the pictures), in a browser without a window.
//   a shot:  show:<kind or chase:kind>[:further]   beside a fish of a kind pinned before the camera, its clock held (SeaLife.show)
//            hold:<kind>:<level>[:yaw:pitch:times]    one alone at a level of detail, in the plain light (the editor's Inspect)
//            leap:<kind>[:seconds after it came out][:metres off]   one that leaps, from over the water, so long after it came out
//            over:<kind>[:bed's depth][:eye's height]   a shoal of it where the water is so deep, from over the water
//            catch:<number>[:metres off][:height][:way round, degrees]   one of the catch on the beach (src/render/catch.ts)
//            at:<x>/<y>/<up>/<heading>/<pitch>[:seconds]   the sea there after so long (up < 0: under the surface)
//            rain:<cover>/<rain>   that weather from here on (0 to 1), and the picture of where the eye is
//            eval:<js>   run in the page (`S`: __surf, `L`: the sea life; a comma as %2C), and the picture again
//            night:<1|0>   the game's night from here on, or its day again
//            wake:<0 canoe, 1 jet ski>[:the eye's depth][:seconds after she is over it]   a boat going over the eye, seen from below
// --old: with the sea life as it was committed (its files and its kernel from git), to lay the two side by side.
// Run in a turn of the one test page: tools/look/turn.sh run fish node …
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
import { giveLock, takeLock } from './kit.mjs';

const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = args.find((a) => !a.startsWith('--')), OLD = args.includes('--old');
const Q = arg('q', 'high'), W = +arg('w', 1280), H = +arg('h', 720), SHOTS = arg('shots', 'show:sardinella').split(','), COMMIT = arg('commit', 'b71f6328');
mkdirSync(OUT, { recursive: true });

/** the sea life's files as committed, under names of their own beside today's */
const git = (p, encoding) => execFileSync('git', ['show', `${COMMIT}:${p}`], { cwd: ROOT, encoding, maxBuffer: 1 << 28 });
const WAS = /^src\/(render\/seaLife\/|gen\/place\/sea(Life|Ambient|Layout)\.ts|wasm\/sea\/accra_sea\.js)/;
const old = {
  name: 'fish-old', enforce: 'pre',
  configureServer(s) { s.middlewares.use('/old-sea.wasm', (_q, r) => { r.setHeader('Content-Type', 'application/wasm'); r.end(git('src/wasm/sea/accra_sea_bg.wasm')); }); },
  async resolveId(id, from) {
    if (!from || from.includes('node_modules')) return null;
    const r = await this.resolve(id, from.replace(/\?was$/, ''), { skipSelf: true }), p = r && relative(ROOT, r.id.split('?')[0]);
    if (!r || !WAS.test(p)) return /\?was$/.test(from) ? r : null;
    // (the kernel as it was only for the sea life's own files)
    if (p.startsWith('src/wasm') && !/\?was$/.test(from)) return null;
    return `${join(ROOT, p)}?was`;
  },
  load(id) {
    if (!id.endsWith('?was')) return null;
    const p = relative(ROOT, id.slice(0, -4));
    return git(p, 'utf8').replace("new URL('accra_sea_bg.wasm', import.meta.url)", "new URL('/old-sea.wasm', self.location.origin)");
  },
};
await takeLock();
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, +arg('time', 170) * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.surf.config.ts'), cacheDir: 'node_modules/.vite-fish', logLevel: 'error', plugins: OLD ? [old] : [], server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null }, optimizeDeps: { entries: ['playground/surf.html'] } });
await vite.listen();
const browser = await launchGpuBrowser();
let failed = 0;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('page error', e.message.slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' && /shader|program|fish|sealife|GL_/i.test(m.text())) { failed++; if (failed < 8) console.log('page:', m.text().slice(0, 1800)); } });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/surf.html?q=${Q}&view=underOut&ui=0&hold=1${SHOTS.some((s) => /^(catch|wake)/.test(s)) ? '' : '&boats=0'}&seaParts=%7B%7D&qset=${encodeURIComponent(arg('set', ''))}`, { timeout: 60000 });
  await page.evaluate(() => window.__surf.ready);
  console.log(`ready in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const shot of SHOTS) {
    const r = await page.evaluate(async ([shot, wait]) => {
      const S = window.__surf, L = S.life(), V = S.camera.position.constructor, [how, ...a] = shot.split(':'), pause = (ms) => new Promise((r) => setTimeout(r, ms));
      const run = async (seconds) => { for (const end = performance.now() + seconds * 1000; performance.now() < end;) { S.step(1 / 60); await pause(12); } };
      const face = (cam, look) => { const d = new V(...look).sub(new V(...cam)); S.camera.position.set(...cam); S.cam.yaw = Math.atan2(-d.x, -d.z); S.cam.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); S.cam.applyRotation(); };
      let say = '';
      if (S.__held) { L.hold(null); S.__held = false; S.camera.fov = 62; S.camera.updateProjectionMatrix(); }
      if (!S.__fish) { await run(0.5); await L.kitMade; S.__fish = true; }
      if (how === 'at') { S.look(...a[0].split('/').map(Number)); await run(+(a[1] ?? 2)); }
      if (how === 'eval') { new Function('S', 'L', a.join(':').replace(/%2C/g, ','))(S, L); await run(0.4); }
      if (how === 'night') { S.sky(0.3, 0); S.night(a[0] !== '0'); await run(1); }
      if (how === 'rain') { S.sky(...a[0].split('/').map(Number)); await run(1.5); }
      if (how === 'wake') {
        const [x, y] = [9200, -5480], speed = +a[0] ? 13 : 6, half = speed * 9, past = +(a[2] ?? 1.5);
        await S.floats.runs.pass(+a[0], [x - half, y], [x + half, y], speed, 0.01);
        // (until she is so far past the eye by her own clock; the eye a little aside, looking up her track after her)
        for (let n = 0; n < 2400 && !(S.floats.runs.sentAt()[0] >= x + past * speed); n++) { S.step(1 / 60); await pause(4); }
        // (she keeps to her own line, some metres off the one asked for)
        const line = S.floats.runs.sentAt()[1] ?? -y;
        face([x, -(+(a[1] ?? 2.5)), line + 1.5], [x + 6, 0, line]); await run(0.3);
        say = `bed ${S.ground.heightAt(x, y).toFixed(1)}; she is at ${[...S.floats.runs.sentAt()].map((v) => v.toFixed(1))} `;
      }
      if (how === 'catch') {
        const b = S.boats?.placed.find((p) => p.asset === `accra/catch#${a[0]}`);
        if (!b) return { say: 'not placed' };
        const boat = a[0] === '4' ? -3.35 : 0, bx = b.x + Math.cos(b.turn) * boat, by = b.y + Math.sin(b.turn) * boat;   // (the canoe's lies in her bows)
        const z = S.ground.heightAt(b.x, b.y), off = +(a[1] ?? 1.6), up = +(a[2] ?? 1.2), way = (+(a[3] ?? 0) * Math.PI) / 180;
        const cam = [bx + Math.sin(way) * off, z + up, -by + Math.cos(way) * off], to = [bx, z + (boat ? 0.35 : 0.12), -by];
        face(cam, to); await run(+(a[4] ?? 2)); face(cam, to); say = `on the ground at ${z.toFixed(2)} `;
      }
      if (how === 'show') {
        const deep = { hammerhead: 26, white: 26, marlin: 45, tuna: 30, skipjack: 30, dolphinfish: 30, chase: 30 }[a[0]] ?? 13;
        let y = -5700; while (S.ground.heightAt(9200, y) > -deep && y > -30000) y -= 50;
        S.look(9200, y, -4, 165, 0); say = `bed ${S.ground.heightAt(9200, y).toFixed(1)} at ${y}`; await run(0.8);
        const id = a[0] === 'chase' ? `chase:${a[1]}` : a[0], times = +(a[a[0] === 'chase' ? 2 : 1] ?? 1), c = S.camera.position;
        const p = await L.show(id, [c.x + 5, -c.z + 5]);
        if (!p) return { say: 'nowhere for it' };
        const look = p.look, cam = p.cam.map((v, k) => look[k] + (v - look[k]) * times);
        face(cam, look); await run(1.4); face(cam, look);
      }
      if (how === 'leap') {
        L.clock(null);   // (a `show` before it holds the clock)
        const deep = { dolphinfish: 30 }[a[0]] ?? 5;
        let y = -5400; while (S.ground.heightAt(9200, y) > -deep && y > -30000) y -= 25;
        S.look(9200, y, 3, 165, -20); await run(0.8);
        const c = S.camera.position, l = await L.leapOf(a[0], [c.x + 6, -c.z + 6]);
        if (!l) return { say: 'none that leaps here' };
        const since = +(a[1] ?? 0.25), off = +(a[2] ?? 5 * l.long + 1), h = Math.hypot(l.way[0], l.way[2]) || 1, f = [l.way[0] / h, l.way[2] / h], at = [l.at[0] + f[0] * 0.5, l.at[1] + 0.25, l.at[2] + f[1] * 0.5];
        // (let run up to it, not held there: the swell went on under a held one, and the water told for its leap was a second old)
        const T = L.time + l.wait + since;
        L.skip(l.wait - 1.5);
        const cam = [at[0] - f[1] * off, at[1] + +(a[3] ?? 0.22) * off + 0.4, at[2] + f[0] * off];
        face(cam, at);
        while (L.time < T) { S.step(1 / 60); await pause(4); }
        say = `out ${l.high.toFixed(2)} m, ${l.long.toFixed(2)} m long, bed ${S.ground.heightAt(at[0], -at[2]).toFixed(1)}`;
      }
      if (how === 'over') {
        const deep = +(a[1] ?? 2), up = +(a[2] ?? 3);
        let y = -5330; while (S.ground.heightAt(9200, y) > -deep && y > -30000) y -= 5;
        S.look(9200, y, up, 165, -45); await run(0.8);
        const c = S.camera.position, p = await L.show(a[0], [c.x, -c.z]);
        if (!p) return { say: 'nowhere for it' };
        const look = p.look, cam = [look[0], up, look[2] - up * 0.8];
        face(cam, look); await run(1.4); face(cam, look);
        say = `bed ${S.ground.heightAt(look[0], -look[2]).toFixed(1)}, the fish at ${look[1].toFixed(1)}`;
      }
      if (how === 'hold') {
        const f = L.fish.length && (await import('/src/render/seaLife/species.ts')).FISH.findIndex((q) => q.id === a[0]), n = await L.nearestOf({ plants: 0, fish: 2 ** f, hunts: true, shoals: true });
        if (!n) return { say: 'none anywhere' };
        say = `at ${n.at.map((v) => v.toFixed(1))} `;
        L.hold(n, +(a[1] ?? 0)); S.__held = true; S.camera.fov = 12; S.camera.updateProjectionMatrix();
        const at = new V(), size = L.heldAt(at), yaw = L.sideOf(n) - 0.35 + (+(a[2] ?? 0) * Math.PI) / 180, tilt = (+(a[3] ?? 5) * Math.PI) / 180, d = (+(a[4] ?? 1) * size * 1.33 * 0.62) / Math.tan((S.camera.fov * Math.PI) / 360) / S.camera.aspect;
        const go = () => { L.heldAt(at); face([at.x + Math.sin(yaw) * Math.cos(tilt) * d, at.y + Math.sin(tilt) * d, at.z + Math.cos(yaw) * Math.cos(tilt) * d], [at.x, at.y, at.z]); };
        // (the first one alone needs its program and its picture made: it came out empty)
        go(); S.step(1 / 60); await pause(S.__heldOnce ? 30 : 600); S.__heldOnce = true; go();
      }
      S.step(1 / 60); await pause(20); S.step(0);
      const c = document.getElementById('pg-view'), off = document.createElement('canvas');
      off.width = c.width; off.height = c.height; off.getContext('2d').drawImage(c, 0, 0);
      const k = L.counts?.() ?? {};
      return { say: say + JSON.stringify({ ...k, last: L.last }), url: off.toDataURL('image/png') };
    }, [shot]);
    console.log(shot.padEnd(28), (r.say ?? '').slice(0, 260));
    if (r.url) writeFileSync(join(OUT, `${shot.replace(/[^\w.+-]/g, '_').slice(0, 80)}${OLD ? '-old' : ''}.png`), Buffer.from(r.url.slice(22), 'base64'));
  }
} catch (e) { console.log('failed', e.message.slice(0, 1500)); failed++; } finally {
  clearTimeout(stop);
  for (const p of browser.contexts().flatMap((c) => c.pages())) await p.evaluate(() => location.replace('about:blank')).catch(() => {});
  await browser.close(); await vite.close(); giveLock();
}
process.exit(failed ? 1 : 0);
