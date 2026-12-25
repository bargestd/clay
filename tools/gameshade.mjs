// The look check of the game's own things' shadows (src/game/shade.ts, Quality.gameShadows): the player and his car on
// the beach's page (playground/shore.html) and on the test ground's (playground/foot.html), from every side, on a preset.
// One page at a time, under the sea and shore sessions' lock (docs/research/sea-shore/CONTRACT.md), closed when done.
//   node tools/gameshade.mjs --q=high --page=shore [--sets=stand,walk,jump,car,low,horse] [--pre=a_] [--qset=...] [--base=http://localhost:5403]
// Shots: docs/screens/look/gameshade/<pre><page>_<q>_<name>.jpg (git-ignored).
import { mkdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5403'), q = opt('q', 'high'), which = opt('page', 'shore'), pre = opt('pre', ''), qset = opt('qset', '');
const sets = opt('sets', which === 'shore' ? 'stand,flick,walk,jump,car,low,horse' : 'stand,flick,walk,kerb,ramp,shade,two,jump,car,low,night').split(',');
const LOCK = '/tmp/accra-sea-shore.lock', OUT = new URL('../docs/screens/look/gameshade/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

let held = false, browser = null;
const free = () => { if (held) { held = false; rmSync(`${LOCK}/owner`, { force: true }); rmdirSync(LOCK); } };
process.on('exit', free);
const t0all = Date.now();
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
for (let t0 = Date.now(); !held;) {
  try { mkdirSync(LOCK); held = true; writeFileSync(`${LOCK}/owner`, `game shadows, a side session of the shore's: ${q} ${which}, about a minute and a half\n`); } catch {
    if (Date.now() - t0 > 1000 * Number(opt('wait', 540))) { console.log('the page is still taken'); process.exit(2); }
    await new Promise((r) => setTimeout(r, 200));
  }
}
try {
  browser = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  // (--stencil=0: the page as it was before it had one, to tell what that alone changes in its picture)
  if (opt('stencil', '1') === '0') await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return g.call(this, t, o && t === 'webgl2' ? { ...o, stencil: false } : o); }; });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /THREE\.WebGL/.test(m.text())) console.log('console:', m.text().slice(0, 900)); else if (/hero|main character/i.test(m.text())) console.log('said:', m.text().slice(0, 300)); });
  await page.exposeFunction('saved', (name, url) => { writeFileSync(`${OUT}${pre}${which}_${q}_${name}.jpg`, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); });
  // (the test ground's own page draws the player as one of the street's people and has none to draw: its answer is changed
  // on its way, in this check alone, so the main character walks there)
  await page.route('**/src/playground/subjects.ts*', async (route) => { const a = await route.fetch(); await route.fulfill({ response: a, body: (await a.text()).replace(/id:\s*["']foot["'],/, (m) => `${m} hero: true,`) }); });
  const set = [qset, 'sounds:0,engineVoices:0,sfxVoices:0'].filter(Boolean).join(',');
  await page.goto(which === 'shore' ? `${base}/playground/shore.html?q=${q}&hold=1&ui=0&wash=${opt('wash', '2')}&life=1&qset=${set}` : `${base}/playground/foot.html?q=${q}&qset=${set}`);
  await page.waitForFunction((w) => !!window[w], which === 'shore' ? '__shore' : '__pg', { timeout: 90000, polling: 250 });
  const told = await page.evaluate(async ({ which, sets }) => {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms)), rad = Math.PI / 180;
    // what differs between the pages: P(): the player (east, north, height, heading), cam(east, north, height, heading, pitch), play, shot, put
    const log = [];
    let P, cam, play, shot, put, view, key, game, scene, sun, spot, night, renderer;
    // (a frame with the camera the check's own, while the keys still drive him)
    const own = async (f) => { const v = game.viewMode; game.viewMode = 'editor'; try { await f(); } finally { game.viewMode = v; } };
    if (which === 'shore') {
      const S = window.__shore; await S.ready; await S.life.ready;
      S.life.show(false); game = S.life.game; scene = S.scene; renderer = S.renderer;
      const g = (x, y) => S.life.player()?.[2] ?? 0;
      P = () => S.life.player(); play = (s) => S.play(s); put = (w, x, y, h) => S.life.put(w, x, y, h); key = S.key; sun = S.sun;
      cam = (x, y, z, h, p) => { S.look(x, y, 5, h, p); S.camera.position.y = z; S.camera.updateMatrixWorld(); void g; };
      shot = async (n, aim) => { await S.draw(2); await own(async () => { aim?.(); await S.draw(1); }); await window.saved(n, S.renderer.domElement.toDataURL('image/jpeg', 0.92)); };
      spot = S.at(-14, 20); night = () => {};
    } else {
      const G = window.__pg; game = G.game; scene = G.scene; renderer = G.renderer;
      // (the page follows the player once its own start has run: that first, then the camera is this check's)
      await nap(2500); G.view.follow(false);
      for (let i = 0; i < 40 && !scene.getObjectByName('game_hero')?.visible; i++) await nap(500);
      { const c = game.snapshot, d = game.draw, h = d?.hero; log.push(`hero ${h ? `made, skeleton ${h.model.skeleton}, visible ${h.mesh.visible}` : `not made (game.hero ${!!game.hero})`}; people ${c[16]}, player ${c[32]}: ${Array.from({ length: c[16] }, (_, i) => Array.from(c.slice(576 + i * 308 + 4, 576 + i * 308 + 9)).join('/')).join(' ')}; skeletons ${game.people?.skeletons}, look ${JSON.stringify(game.look)?.slice(0, 80)}, levels ${d?.kit.ppl?.lods.map((l) => l.map((x) => +!!x).join('')).slice(0, 12)}`); }
      P = () => { const st = game.snapshot; for (let i = 0; i < st[16]; i++) { const o = 576 + i * 308; if (st[o + 8] === st[32]) return [st[o] + st[1], st[2] - st[o + 2], st[o + 1], (((180 - st[o + 3] / rad) % 360) + 360) % 360]; } return null; };
      play = (s) => nap(s * 1000); put = (w, x, y, h) => game.pg.scene(w, { x, z: -y, heading: h, model: 'sedan' });
      key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
      cam = (x, y, z, h, p) => G.view.lookFrom(x, z, -y, h, p);
      shot = async (n, aim) => { await own(async () => { aim?.(); G.frame(); }); await window.saved(n, renderer.domElement.toDataURL('image/jpeg', 0.92)); };
      sun = (el, b) => G.sunDir.set(Math.sin(b * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(b * rad) * Math.cos(el * rad));
      spot = [0, 0]; night = (k) => { G.life.kit.shade.night.value = k; };
      document.getElementById('pg-panel').style.display = 'none'; dispatchEvent(new Event('resize'));
    }
    // the camera on the player from bearing `b` of their own heading, `d` m off, `h` m up, aimed `up` m over their feet
    const from = (b, d, h, up = 0.8) => { const p = P(); if (!p) return; const a = (p[3] + b) * rad; cam(p[0] + Math.sin(a) * d, p[1] + Math.cos(a) * d, p[2] + h, (p[3] + b + 180) % 360, Math.atan2(up - h, d) / rad); };
    const ring = async (n, d, h, bs, up) => { for (const b of bs) await shot(`${n}${b}`, () => from(b, d, h, up)); };
    const stand = async (x, y, h = 75) => { await put('player', x, y, h); await play(1.6); from(180, 4, 1.7); await play(0.3); };
    await stand(spot[0], spot[1]); await play(1);
    const near = () => { const o = {}; for (const w of game.draw?.shade?.on ?? []) o[w] = (o[w] ?? 0) + 1; return JSON.stringify(o); };
    const shades = () => { const o = []; scene.traverse((m) => { if (m.name.startsWith('game_') && m.visible) o.push(`${m.name}:${m.geometry.index ? Math.min(m.geometry.index.count, m.geometry.drawRange.count) / 3 : '?'}`); }); return o.join(' '); };
    { const c = game.snapshot; log.push(`ground: ${Array.from(c.slice(4704 + 16 * 9, 4704 + 17 * 9)).map((x) => x.toFixed(2))} of ${c.length}; asked ${Array.from(game.input.axes.slice(18, 23)).map((x) => x.toFixed(2))}`); }
    log.push(`drawn: ${shades()} ${near()}`);
    for (const s of sets) {
      if (s === 'stand') { sun(50, 200); await stand(spot[0], spot[1]); await ring('stand_', 3.4, 1.6, [0, 60, 120, 180, 240, 300]); await shot('stand_top', () => from(180, 0.6, 7, 0)); await shot('stand_air', () => from(140, 8, 7, 0)); await shot('stand_feet', () => from(60, 1.3, 0.7, 0.05)); await shot('stand_far', () => from(200, 18, 2.4, 0.6)); }
      // (the camera a centimetre further on each time, low and at two distances: what flickers differs from shot to shot)
      if (s === 'flick') { sun(35, 200); await stand(spot[0], spot[1]); for (const d of [9, 26]) for (let i = 0; i < 4; i++) await shot(`flick${d}_${i}`, () => from(60 + i * 0.02, d + i * 0.01, 1.4, 0.2)); }
      if (s === 'walk') {
        sun(50, 200); await stand(spot[0], spot[1]); game.setView('game'); key('KeyW', true); await play(0.9);
        for (let i = 0; i < 4; i++) { await shot(`walk_${i}`, () => from([90, 90, 180, 40][i], 3.4, 1.6)); await play(0.12); }
        key('ShiftLeft', true); await play(0.7);
        for (let i = 0; i < 3; i++) { await shot(`run_${i}`, () => from(90, 4, 1.6)); await play(0.1); }
        key('ShiftLeft', false); key('KeyW', false); await play(0.4); game.setView('editor');
      }
      if (s === 'jump') {
        sun(50, 200); await stand(spot[0], spot[1]); game.setView('game'); const y0 = P()[2];
        key('KeyW', true); await play(0.8); key('Space', true); await play(0.08); key('Space', false);
        for (let i = 0; i < 6; i++) { await shot(`jump_${i}`, () => from(100, 4.5, 1.8)); log.push(`jump ${i}: ${(P()[2] - y0).toFixed(2)} m up`); await play(0.05); }
        key('KeyW', false); await play(0.8); game.setView('editor');
      }
      if (s === 'car') {
        sun(50, 200); await put('drive', spot[0] + 6, spot[1] + 2, 75); await play(2.2);
        log.push(`car: ${shades()}`);
        await ring('car_', 7.5, 2, [30, 90, 150, 210, 270, 330]); await shot('car_top', () => from(180, 0.8, 14, 0)); await shot('car_low', () => from(100, 5, 0.6, 0.4)); await shot('car_air', () => from(150, 14, 12, 0));
        game.setView('game'); key('KeyW', true); await play(1.6);
        for (let i = 0; i < 3; i++) { await shot(`drive_${i}`, () => from([110, 180, 60][i], 8, 2.4)); await play(0.15); }
        key('KeyW', false); key('KeyS', true); await play(1); key('KeyS', false); game.setView('editor');
      }
      if (s === 'low') {
        sun(12, 240); await stand(spot[0], spot[1]); await ring('low_', 5, 1.8, [30, 120, 210, 300], 0.6); await shot('low_top', () => from(180, 3, 10, 0));
        await put('drive', spot[0] + 6, spot[1] + 2, 75); await play(2.2); await ring('lowcar_', 9, 2.6, [60, 150, 240, 330], 0.5); await shot('lowcar_top', () => from(180, 3, 17, 0));
        sun(80, 200); await stand(spot[0], spot[1]); await ring('noon_', 3.4, 1.6, [60, 240], 0.6);
      }
      if (s === 'horse' && which === 'shore') {
        // (the horse trots round at the water's edge: his shadow lies across its way, and is shot as it goes through it)
        const S = window.__shore, p = S.at(5, -1.5); await stand(p[0], p[1]); sun(30, 175); await play(2.6);
        for (let i = 0; i < 14; i++) { await shot(`horse_${i}`, () => from(i % 2 ? 10 : 170, 5, 5, 0)); await play(0.25); }
      }
      // (beside the parked motorbike, his shadow over its: no part darker than another)
      if (s === 'two' && which !== 'shore') {
        const c = game.snapshot, v = Array.from({ length: c[16] ? 16 : 0 }, (_, i) => i).map((i) => scene.getObjectByName(`game_veh${i}`)).find((m) => m?.visible);
        if (v) { const e = v.matrix.elements; sun(30, 180); await stand(e[12], -e[14] - 1.1, 90); await ring('two_', 4.5, 2.2, [0, 90, 180, 270], 0.3); await shot('two_top', () => from(180, 0.6, 6, 0)); }
      }
      // (the 15 cm kerb, x -46 to -34, its pavement north of y 5: the shadow up on to it and down off it)
      if (s === 'kerb') { sun(40, 180); await stand(-40, 4.3, 90); await ring('kerbup_', 3.4, 1.8, [0, 90, 180, 270], 0.3); sun(40, 0); await stand(-40, 5.7, 90); await ring('kerbdown_', 3.4, 1.8, [0, 90, 180, 270], 0.3); }
      // (a 25 degree ramp, x 29 to 35, rising south from y -9: the shadow up it, down it and across)
      if (s === 'ramp') { for (const [n, b] of [['up', 0], ['down', 180], ['across', 90]]) { sun(45, b); await stand(32, -12, 90); await ring(`ramp${n}_`, 3.6, 1.8, [0, 90, 270], 0.4); } }
      // (behind the 45 degree ramp's sheer end, y -15, 3 m high: all in its shade, then his head in the sun)
      if (s === 'shade') { sun(45, 0); await stand(50, -16.4, 90); await ring('inshade_', 4.5, 2.2, [40, 90, 150], 0.3); await stand(50, -17.4, 90); await ring('halfshade_', 4.5, 2.2, [40, 90, 150], 0.3); }
      // (clear, half and full cloud: src/npc/materials.ts castSun, found under the address this page loaded it by)
      if (s === 'cloud') {
        const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/src\/npc\/materials\.ts/.test(n)), { castSun } = await import(url);
        sun(50, 200); await stand(spot[0], spot[1]);
        // (held for these shots: the shore's page sets it from its weather each frame)
        let held = 1; Object.defineProperty(castSun, 'value', { get: () => held, set: () => {}, configurable: true, enumerable: true });
        for (const v of [1, 0.5, 0]) { held = v; await play(0.1); await shot(`cloud_${v * 100}`, () => from(60, 4.5, 2, 0.5)); log.push(`cloud ${v}: ${near()}`); }
        Object.defineProperty(castSun, 'value', { value: 1, writable: true, configurable: true, enumerable: true });
      }
      if (s === 'night') { sun(50, 200); await stand(spot[0], spot[1]); night(1); await play(0.3); await ring('night_', 3.4, 1.6, [60, 240]); log.push(`night: ${shades()}`); night(0); }
    }
    log.push(`at the end: ${shades()}`);
    const i = renderer.info; log.push(`programs ${i.programs.length}, GL error ${renderer.getContext().getError()}, player ${P()?.map((x) => x.toFixed(2))}`);
    return log;
  }, { which, sets });
  console.log(told.join('\n'), `\n${Math.round((Date.now() - t0all) / 1000)} s`);
} finally { await browser?.close(); free(); }
