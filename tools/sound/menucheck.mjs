// The menus' sounds (src/sound/menu.ts) in the game itself, on the look server (:5271): real keys and clicks through the pause menu, the settings, a save and the full-screen map; what was said at
// each, and how loud it came out against the world behind the menu. Nothing is saved but in the browser it opens. --out=dir keeps the recording (menus.wav: menus and world, as heard).
//   node tools/sound/menucheck.mjs [--q=medium] [--out=dir] [--base=http://127.0.0.1:5271/]
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = opt('out', ''), q = opt('q', 'medium');
setTimeout(() => { console.log('FAIL out of time'); process.exit(2); }, 150000).unref();
let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); }, db = (v) => (20 * Math.log10(v + 1e-9)).toFixed(0);
const browser = await launchGpuBrowser(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => check(false, `page error: ${e.message.slice(0, 200)}`));
await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
// (what goes out to the loudspeakers is heard here too, by the file that sends it)
await page.addInitScript(() => {
  const T = window.__tap = { on: false, t0: 0, got: {} }, was = AudioNode.prototype.connect;
  const src = URL.createObjectURL(new Blob(['class Tap extends AudioWorkletProcessor { process(i) { const l = i[0][0]; if (l) this.port.postMessage([currentTime, l.slice(), (i[0][1] ?? l).slice()]); return true; } } registerProcessor("menu-tap", Tap);'], { type: 'text/javascript' }));
  AudioNode.prototype.connect = function (to, ...a) {
    if (to instanceof AudioDestinationNode && to.context instanceof AudioContext) {
      const name = (new Error().stack.match(/src\/(?:\w+\/)*(\w+)\.ts/) ?? [])[1] ?? 'other', c = to.context;
      (c.__tap ??= c.audioWorklet.addModule(src)).then(() => { const n = new AudioWorkletNode(c, 'menu-tap', { numberOfOutputs: 0 }); n.port.onmessage = (e) => { if (!T.on) return; const g = (T.got[name] ??= { rate: c.sampleRate, q: [], ahead: 1e9 }); g.ahead = Math.min(g.ahead, (performance.now() - T.t0) / 1000 - e.data[0]); g.q.push(e.data); }; was.call(this, n); });
    }
    return was.call(this, to, ...a);
  };
});
try {
  await page.goto(`${opt('base', 'http://127.0.0.1:5271/')}?harness=1&game=1&hud=1&bm=makola&q=${q}`); await waitForApp(page);
  await page.waitForFunction(() => window.__accra?.game?.running && window.__accra.minimap?.big, null, { timeout: 90000 }); await page.evaluate(() => window.__accra.game.setView('game'));
  await page.mouse.click(640, 300); await page.waitForFunction(() => window.__accra.mixer?.live, null, { timeout: 20000 });
  await page.evaluate(async () => { window.M = await import('/src/sound/menu.ts'); window.S = await import('/src/sound/master.ts'); window.log = []; }); await page.waitForTimeout(2500);
  const said = () => page.evaluate(() => ({ ...window.M.menuSaid }));
  /** something done, and what was said of it: one of `want` last, and no more than `most` */
  const does = async (what, want, f, most = 1) => { const a = await said(); await page.evaluate((w) => window.log.push([performance.now(), w]), what); await f(); await page.waitForTimeout(330); if (want === 'done') await page.waitForFunction(() => window.M.menuSaid.last === 'done', null, { timeout: 5000 }).catch(() => {}); const b = await said(), n = b.n - a.n; check(want ? want.split('|').includes(b.last) && n >= 1 && n <= most : n === 0, `${what}: ${n ? `${b.last}${n > 1 ? ` (${n})` : ''}` : 'nothing'}`); };
  const key = (k) => () => page.keyboard.press(k), at = async (sel) => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, click = (sel) => async () => { const [x, y] = await at(sel); await page.mouse.click(x, y); };
  const focus = (sel) => page.evaluate((s) => window.M.unheard(() => document.querySelector(s).focus()), sel), pane = (n, s) => `.gs-root[data-screen="${n}"] ${s}`;
  await page.evaluate(() => { window.__tap.on = true; window.__tap.t0 = performance.now(); });
  if (await page.evaluate(() => window.__accra.game.kit.holding)) await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await does('Esc opens the pause menu', 'open', () => page.evaluate(() => window.__accra.game.kit.escape()));
  for (let i = 0; i < 3; i++) await does('down a line', 'move', key('ArrowDown'));
  await does('Enter on Settings', 'open', key('Enter'), 2); await page.screenshot({ path: out ? `${out}/settings.png` : `${process.env.TMPDIR}/settings.png` });
  await does('a slider moved', 'slide', async () => { await focus(pane('settings', 'input[type=range]')); for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100); } for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100); } }, 8);
  await does('a switch put on', 'on', async () => { await focus(pane('settings', 'input[type=checkbox]')); await page.keyboard.press('Space'); }); await does('and off', 'off', key('Space'));
  await does('a switch clicked by its words', 'on', click(pane('settings', 'label:has(input[type=checkbox]) .gs-name')), 2); await does('and again', 'off', click(pane('settings', 'label:has(input[type=checkbox]) .gs-name')));
  await does('the mouse over a button', 'move', async () => { await page.mouse.move(20, 20); const [x, y] = await at(`${pane('settings', 'button')} >> text=Back`); await page.mouse.move(x, y - 2, { steps: 2 }); await page.mouse.move(x, y, { steps: 2 }); }, 3);
  await does('Back clicked', 'shut', click(`${pane('settings', 'button')} >> text=Back`));
  await does('Save the game clicked', 'open', click(`${pane('pause', 'button')} >> text=Save the game`), 2);
  await does('a new save', 'done', click(pane('save', '.gs-new')), 3); await page.waitForTimeout(200);
  await does('Esc', 'shut', key('Escape')); await does('a gamepad’s down', 'move', () => page.evaluate(() => window.__accra.game.kit.step(1)));
  await does('Esc out of the menu', 'shut', key('Escape')); await page.waitForTimeout(400);
  const still = () => page.evaluate(() => ({ paused: window.__accra.game.pg.paused, lock: !!document.pointerLockElement, input: window.__accra.game.input.enabled })), had = await still();
  check(!had.paused && had.input, `playing again: the mouse is ${had.lock ? '' : 'not '}the game's`);
  await does('M opens the map', 'open', key('KeyM')); await page.waitForTimeout(500);
  await does('a point picked', 'choose', () => page.mouse.click(760, 330)); await does('right-click clears it', 'off', () => page.mouse.click(700, 330, { button: 'right' })); await does('right-click with nothing there', '', () => page.mouse.click(700, 330, { button: 'right' }));
  const under = await still(); check(await page.evaluate(() => !window.__accra.game.kit.showing('pause')) && under.paused && !under.input, 'the game stands still behind the map, and no pause menu comes up under it');
  await does('M shuts it', 'shut', key('KeyM')); const on = await still(); check(!on.paused && on.input && on.lock === had.lock, 'and goes on as it was');
  const got = await page.evaluate(() => { const T = window.__tap; T.on = false; const r = {}; for (const [k, g] of Object.entries(T.got)) { const n = Math.ceil(((performance.now() - T.t0) / 1000 + 0.2) * g.rate), a = new Float32Array(n * 2); for (const [t, l, h] of g.q) { const o = Math.round((t + g.ahead) * g.rate); for (let j = 0; j < 128; j++) if (o + j >= 0 && o + j < n) { a[(o + j) * 2] = l[j]; a[(o + j) * 2 + 1] = h[j]; } } let s = ''; const u = new Uint8Array(a.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); r[k] = { rate: g.rate, pcm: btoa(s) }; } return r; });
  // ---- how loud
  const pcm = Object.fromEntries(Object.entries(got).map(([k, g]) => { const b = Buffer.from(g.pcm, 'base64'); return [k, { rate: g.rate, x: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }]; }));
  const stats = ({ rate, x }) => { const w = Math.floor(rate * 0.1) * 2, l = []; let peak = 0; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) { s += x[j] * x[j]; peak = Math.max(peak, Math.abs(x[j])); } l.push(Math.sqrt(s / w)); } l.sort((a, b) => a - b); return { peak, mid: l[l.length >> 1] ?? 0, top: l.at(-1) ?? 0, s: x.length / 2 / rate }; };
  const s = Object.fromEntries(Object.entries(pcm).map(([k, v]) => [k, stats(v)])); for (const [k, v] of Object.entries(s)) console.log(`     ${k.padEnd(9)} ${v.s.toFixed(1)} s, usually ${db(v.mid)} dB, loudest tenth ${db(v.top)} dB, peak ${db(v.peak)} dB`);
  // (each by itself: from its moment to the next one's)
  const log = await page.evaluate(() => window.log.map(([t, w]) => [(t - window.__tap.t0) / 1000, w])), m = pcm.menu, each = new Map();
  log.forEach(([t, w], i) => { const a = Math.max(0, Math.floor(t * m.rate) * 2), b = Math.floor(Math.min(log[i + 1]?.[0] ?? 1e9, t + 1) * m.rate) * 2, x = m.x.subarray(a, b), w2 = Math.floor(m.rate * 0.1) * 2; let top = 0, peak = 0; for (let k = 0; k + w2 <= x.length; k += w2 >> 3) { let q = 0; for (let j = k; j < k + w2; j++) q += x[j] * x[j]; top = Math.max(top, Math.sqrt(q / w2)); } for (const v of x) peak = Math.max(peak, Math.abs(v)); each.set(w, [top, peak]); });
  for (const [w, [top, peak]] of each) console.log(`     ${w.padEnd(34)} loudest tenth ${db(top)} dB, peak ${db(peak)} dB`);
  check(s.menu?.peak > 0.004, 'the menus are heard at all'); check((s.menu?.peak ?? 1) < 0.1 && (s.menu?.top ?? 1) < 0.0126, 'and quietly: no peak over -20 dB, no tenth of a second over -38 dB');
  if (out) {
    mkdirSync(out, { recursive: true }); const R = 48000, n = Math.round(Math.max(...Object.values(s).map((v) => v.s)) * R), mix = new Float32Array(n * 2);
    for (const [k, v] of Object.entries(pcm)) if (k === 'menu' || k === 'ambience' || k === 'mixer') for (let i = 0; i < n; i++) { const j = Math.floor((i * v.rate) / R) * 2; if (j + 1 < v.x.length) { mix[i * 2] += v.x[j]; mix[i * 2 + 1] += v.x[j + 1]; } }
    const h = Buffer.alloc(44), d = Buffer.alloc(n * 4); mix.forEach((v, i) => d.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
    h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(R, 24); h.writeUInt32LE(R * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); writeFileSync(`${out}/menus.wav`, Buffer.concat([h, d]));
  }
  // ---- and none at all
  await page.evaluate(() => window.S.setSoundOn(false)); await does('with the sound off', '', async () => { await page.keyboard.press('KeyM'); await page.waitForTimeout(300); await page.keyboard.press('KeyM'); });
} catch (e) { check(false, String(e.stack ?? e).slice(0, 500)); } finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all well'); process.exit(bad ? 1 : 0);
