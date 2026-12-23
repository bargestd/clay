// The beach bars' music (src/sound/barMusic.ts) tried by itself in a blank, muted page with two tones of its own: silent and
// asking for nothing without tracks; playing near a bar in the evening, louder near than far, gone beyond its reach; the next
// song after the last; another bar taking over; quiet by day where the hour says so; stopped by hush(). The dev server runs.
//   node tools/sound/musiccheck.mjs [--base=http://127.0.0.1:5391]
import { execFileSync } from 'node:child_process';
import { launchGpuBrowser } from '../lib.mjs';

const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://127.0.0.1:5391';
const tone = (hz) => execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=f=${hz}:d=6`, '-b:a', '128k', '-f', 'mp3', 'pipe:1'], { maxBuffer: 1 << 24 });
const songs = { 'a.mp3': tone(220), 'b.mp3': tone(330) };
const browser = await launchGpuBrowser();
let bad = 0;
const say = (ok, what, v = '') => { if (!ok) bad++; console.log(ok ? 'ok   ' : 'WRONG', what, v); };
try {
  const page = await browser.newPage();
  await page.routeWebSocket(/.*/, () => {});
  page.on('pageerror', (e) => say(false, 'page error', e.message));
  let tracks = false; const asked = [];
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body>' }));
  await page.route('**/data/v1/sound/**', (r) => {
    const u = r.request().url(); asked.push(u.split('/sound/')[1]);
    if (u.endsWith('bars.json')) return r.fulfill({ json: { bars: [{ id: 'one', name: '', x: 0, y: 0, z: 1 }, { id: 'two', name: '', x: 400, y: 0, z: 1 }] } });
    if (u.endsWith('index.json')) return tracks ? r.fulfill({ json: { tracks: [{ file: 'a.mp3', title: 'A', artist: '', seconds: 6 }, { file: 'b.mp3', title: 'B', artist: '', seconds: 6 }] } }) : r.fulfill({ status: 404 });
    return r.fulfill({ contentType: 'audio/mpeg', body: songs[u.split('/').pop().split('#')[0]] });
  });
  await page.goto(`${base}/blank.html`);
  await page.mouse.click(50, 50);
  await page.evaluate(async () => {
    const m = await import('/src/sound/barMusic.ts');
    const ctx = new AudioContext(), an = ctx.createAnalyser(), l = { x: 0, y: 1, z: 0, rx: 1, rz: 0 };
    an.fftSize = 2048; an.connect(ctx.destination); await ctx.resume();
    const wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), buf = new Float32Array(2048);
    Object.assign(window, { m, make: () => new m.BarMusic(ctx, an), run: async (b, x, hour, s) => {
      l.x = x; for (let t = 0; t < s; t += 0.2) { b.update(l, hour); await wait(0.2); }
      let e = 0; for (let k = 0; k < 8; k++) { an.getFloatTimeDomainData(buf); for (const v of buf) e += v * v; await wait(0.03); }
      return { now: b.now, rms: +Math.sqrt(e / 8 / 2048).toFixed(4) };
    } });
  });
  let r = await page.evaluate(async () => { window.b0 = window.make(); return window.run(window.b0, 5, 20, 1); });
  say(!r.now && r.rms === 0 && asked.join() === 'music/index.json', 'no tracks: silent, one request', JSON.stringify(asked));
  tracks = true;
  const near = await page.evaluate(async () => { window.b = window.make(); return window.run(window.b, 5, 20, 3); });
  say(near.now?.bar === 'one' && near.rms > 0.01, 'evening, 5 m off: plays', JSON.stringify(near));
  const far = await page.evaluate(() => window.run(window.b, 80, 20, 1.6));
  say(far.now?.bar === 'one' && far.rms > 0 && far.rms < near.rms * 0.5, 'at 80 m: quieter', JSON.stringify(far));
  const songsHeard = await page.evaluate(async () => { const s = new Set(); for (let k = 0; k < 9; k++) s.add((await window.run(window.b, 5, 20, 0.8)).now?.track); return [...s]; });
  say(songsHeard.includes('A') && songsHeard.includes('B'), 'one song after the other', songsHeard.join(' '));
  r = await page.evaluate(() => window.run(window.b, 396, 20, 3.4));
  say(r.now?.bar === 'two' && r.rms > 0.01, 'the other bar takes over', JSON.stringify(r));
  r = await page.evaluate(() => window.run(window.b, 200, 20, 3));
  say(!r.now && r.rms < 0.001, 'beyond reach of both: stopped', JSON.stringify(r));
  const hours = await page.evaluate(() => Array.from({ length: 24 }, (_, h) => window.m.playsAt('one', h + 0.5)));
  say(hours.slice(17).every(Boolean) && hours.slice(0, 3).every(Boolean) && !hours.slice(3, 10).some(Boolean), 'its hours', hours.map((v) => (v ? '#' : '.')).join(''));
  r = await page.evaluate(async () => { await window.run(window.b, 5, 20, 2.5); window.b.hush(); await new Promise((q) => setTimeout(q, 600)); return window.b.now; });
  say(r === null, 'hush(): stopped');
} finally { await browser.close(); }
console.log(bad ? `${bad} wrong` : 'all right');
process.exit(bad ? 1 : 0);
