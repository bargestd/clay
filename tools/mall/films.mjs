// The five films of Golden Fowl Cinemas (src/mall/cinema.ts), taken in the game itself and cut together: public/data/v1/mall/films/*.mp4, src/mall/films.json (each one's
// colours, for its light in the hall), and a still of each for its poster (pipeline/cache/mall/films).      node tools/mall/films.mjs [--only=dumsor,...] [--cut]
//   --cut: only the cutting again, from the shots already taken. Each film's shots are taken in a page of its own.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
const run = promisify(execFile), arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), W = 960, H = 402, FPS = 24, own = path.resolve('pipeline/cache/mall/films'), out = path.resolve('public/data/v1/mall/films');
fs.mkdirSync(own, { recursive: true }); fs.mkdirSync(out, { recursive: true });
/** a shot: from (east, north, over the ground, heading, pitch) to the same, how long (s), the hour. A card: its lines and how long */
const OSU = [4212.4, -5435.1], CIRCLE = [443, -4424];
export const FILMS = [
  { id: 'jollof-wars', title: 'Jollof Wars', grade: 'eq=contrast=1.08:brightness=.05:gamma=1.15:saturation=1.3,colorbalance=rs=.1:gs=.02:bs=-.08:rm=.1:bm=-.1:rh=.06:bh=-.1', face: '400 104px AlfaSlabOne', ink: '#ffc21a', parts: [
    { card: ['A long time ago,', 'at a wedding not far away...'], s: 2.6, small: true }, { from: [2946, -6729, 62, 160, -14], to: [2992, -6852, 30, 160, -8], s: 4, hour: 16.6 }, { card: ['One pot.'], s: 1.4 }, { from: [3230, -6262, 80, 215, -16], to: [3150, -6376, 62, 215, -20], s: 3.6, hour: 16.6 }, { card: ['Two countries.'], s: 1.4 }, { from: [...CIRCLE, 70, 20, -30], to: [460, -4300, 50, 60, -26], s: 4, hour: 16.6 }, { card: ['JOLLOF WARS', 'The Rice Strikes Back'], s: 3.4, big: true }] },
  { id: 'dumsor', title: 'Dumsor', grade: 'eq=contrast=1.15:brightness=-.02:saturation=.8,colorbalance=bs=.1', face: '400 128px BebasNeue', ink: '#e8eef8', night: true, parts: [
    { from: [697.7, -5253.1, 260, 340, -14], to: [760, -5080, 230, 350, -12], s: 4, hour: 21 }, { card: ['This Christmas'], s: 1.6, small: true }, { from: [1089.5, -4326.9, 1.8, 77, -2], to: [1112, -4321.7, 1.8, 77, -1], s: 3.6, hour: 21 }, { card: ['the lights go off'], s: 1.6, small: true }, { from: [2500, -2000, 160, 190, -10], to: [2500, -2200, 150, 200, -9], s: 3.6, hour: 21 }, { card: ['and on'], s: 1, small: true }, { card: ['and off'], s: 1.2, small: true }, { card: ['DUMSOR', 'Bring your own torch'], s: 3.6, big: true }] },
  { id: 'fast-fufu', title: 'Fast & Fufu', grade: 'eq=contrast=1.2:saturation=1.3,colorbalance=rm=.06:bh=.06', face: 'italic 800 116px PlusJakartaSans', ink: '#ff5a1f', parts: [
    { from: [1089.5, -4326.9, 1.2, 77, 0], to: [1206, -4300, 1.2, 77, 0], s: 3, hour: 9 }, { card: ['He pounds.'], s: 1.2 }, { from: [4405, -1712.4, 1, 192, 0], to: [4380, -1830, 1, 192, 1], s: 3, hour: 9 }, { card: ['She drives.'], s: 1.2 }, { from: [4430, 4395, 36, 20, -24], to: [4470, 4500, 26, 10, -22], s: 3.4, hour: 9.5 }, { card: ['Nobody washes', 'the mortar.'], s: 1.8 }, { from: [2861.5, -4987, 1.1, 208, 0], to: [2805, -5093, 1.1, 208, 0], s: 3, hour: 10 }, { card: ['FAST & FUFU', 'Pound for pound'], s: 3.2, big: true }] },
  { id: 'last-trotro', title: 'The Last Tro-tro', grade: 'eq=contrast=1.05:saturation=.55,colorbalance=gs=.03:rs=-.02', face: '400 100px NotoSerif', ink: '#d8dccb', parts: [
    { from: [5211.6, 8163.9, 1.7, 90, -2], to: [5219, 8163.9, 1.7, 90, -1], s: 4.4, hour: 6.4 }, { card: ['He was told: "It is coming."'], s: 2.4, small: true }, { from: [4519.6, -6148.7, 1.7, 64, 0], to: [4524, -6146.6, 1.7, 64, 1], s: 4.2, hour: 6.5 }, { card: ['That was in 1997.'], s: 2.2, small: true }, { from: [2500, -2000, 220, 10, -6], to: [2500, -1900, 250, 10, -8], s: 4.4, hour: 6.3 }, { card: ['The Last Tro-tro', 'Still waiting. In cinemas.'], s: 3.8, big: true }] },
  { id: 'love-kaneshie', title: 'Love at Kaneshie', grade: 'eq=contrast=1.02:brightness=.05:gamma=1.2:saturation=1.25,colorbalance=rh=.12:rm=.1:bm=.02:bh=-.04', face: '400 120px CaveatBrush', ink: '#ffd3dc', parts: [
    { from: [1091, -8425, 44, 250, -10], to: [1000, -8458, 26, 250, -5], s: 4, hour: 17.2 }, { card: ['She sold tomatoes.'], s: 1.8, small: true }, { from: [8827, -5242, 26, 140, -7], to: [8900, -5330, 16, 128, -4], s: 4, hour: 17.2 }, { card: ['He wanted three.'], s: 1.8, small: true }, { from: [697.7, -5253.1, 90, 180, -10], to: [700, -5420, 80, 176, -8], s: 4, hour: 18 }, { card: ['Love at Kaneshie', 'Final price'], s: 3.6, big: true }] },
];
const only = arg('only')?.split(','), films = FILMS.filter((f) => !only || only.includes(f.id));
if (!process.argv.includes('--cut')) {
  // (the game on a server of its own, with the browser's WebGPU for the sea)
  const vite = await createServer({ root: ROOT, configFile: path.join(ROOT, 'tools/vite.look.config.ts'), cacheDir: 'node_modules/.vite-load-game', logLevel: 'error', optimizeDeps: { entries: ['index.html'] }, server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } }); await vite.listen();
  const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--mute-audio'] }), base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  try {
    const p = await b.newPage({ viewport: { width: W, height: H } }); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
    await p.route('**/__world', (r) => r.abort());
    await p.goto(`${base}/?harness=1&ui=0&q=${arg('q') ?? 'high'}&dpr=1&qset=sounds:0,engineVoices:0,sfxVoices:0`); await p.waitForFunction(() => window.__accra, null, { timeout: 180000, polling: 250 }); await p.evaluate(() => window.__accra.ready); console.log('the game is up');
    for (const f of films) for (const [i, s] of f.parts.entries()) if (s.from) {
      const t0 = Date.now();
      const data = await p.evaluate(async ({ s }) => {
        const a = window.__accra, canvas = [...document.querySelectorAll('canvas')].sort((x, y) => y.width * y.height - x.width * x.height)[0], put = (k) => { const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65, v = s.from.map((q, j) => q + (s.to[j] - q) * e); a.look(v[0], v[1], v[2], v[3], v[4]); };
        (await import('/src/render/dayTime.ts')).setDayTime(s.hour / 24); put(0.5); await a.idle(15000); put(0); await a.idle(12000); await new Promise((r) => setTimeout(r, 700));
        const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 24e6 }), bits = []; rec.ondataavailable = (e) => bits.push(e.data);
        rec.start(); const t = performance.now(); let n = 0; await new Promise((r) => { const go = () => { const k = (performance.now() - t) / 1000 / (s.s + 0.3); if (k >= 1) return r(); put(k); n++; requestAnimationFrame(go); }; go(); });
        const done = new Promise((r) => { rec.onstop = r; }); rec.stop(); await done; const u = await new Promise((r) => { const q = new FileReader(); q.onload = () => r(q.result); q.readAsDataURL(new Blob(bits)); }); return { n, u: u.slice(u.indexOf(',') + 1) };
      }, { s });
      fs.writeFileSync(path.join(own, `${f.id}-${i}.webm`), Buffer.from(data.u, 'base64')); console.log(f.id, i, data.n, 'frames', ((Date.now() - t0) / 1000).toFixed(1), 's');
    }
  } finally { await b.close(); await vite.close(); }
}
// ---- the cards, painted in the mall's own faces
const b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: W, height: H } }); await p.route('http://cards/**', (r) => { const n = decodeURIComponent(r.request().url().slice(13)); return n ? r.fulfill({ path: path.resolve('pipeline/cache/fonts', n), headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ contentType: 'text/html', body: '<canvas></canvas>' }); }); await p.goto('http://cards/');
  const fonts = Object.fromEntries(fs.readdirSync('pipeline/cache/fonts').filter((n) => /\.ttf$/.test(n)).map((n) => [n.split(/[-.\[]/)[0], n]));
  await p.evaluate(async (fonts) => { for (const n of ['AlfaSlabOne', 'BebasNeue', 'PlusJakartaSans', 'NotoSerif', 'CaveatBrush']) if (fonts[n]) document.fonts.add(await new FontFace(n, `url("/${encodeURIComponent(fonts[n])}")`, { weight: '200 900' }).load()); }, fonts);
  for (const f of films) for (const [i, s] of f.parts.entries()) if (s.card) {
    const u = await p.evaluate(({ f, s, W, H }) => {
      const c = document.querySelector('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = f.ink;
      const px = Number(/(\d+)px/.exec(f.face)[1]), size = s.big ? px : s.small ? 46 : 72, n = s.card.length;
      s.card.forEach((t, j) => { const z = s.big && j ? 30 : size; let q = z; const face = (v) => (s.big && j ? `500 ${v}px PlusJakartaSans` : f.face.replace(/\d+px/, `${v}px`)); g.font = face(q); const w = g.measureText(t).width; if (w > W * 0.86) { q *= (W * 0.86) / w; g.font = face(q); } g.globalAlpha = s.big && j ? 0.8 : 1; g.fillText(t, W / 2, H / 2 + (s.big ? (j ? px * 0.72 : -14) : (j - (n - 1) / 2) * size * 1.15)); });
      return c.toDataURL('image/png');
    }, { f, s, W, H });
    fs.writeFileSync(path.join(own, `${f.id}-${i}.png`), Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
  }
} finally { await b.close(); }
// ---- cut, graded, its colours read off
const reels = await Promise.all(films.map(async (f) => {
  const at = (i, e) => path.join(own, `${f.id}-${i}.${e}`), seconds = f.parts.reduce((n, s) => n + s.s, 0);
  const inputs = f.parts.flatMap((s, i) => (s.card ? ['-loop', '1', '-framerate', String(FPS), '-t', String(s.s), '-i', at(i, 'png')] : ['-i', at(i, 'webm')]));
  const chain = f.parts.map((s, i) => `[${i}:v]fps=${FPS},scale=${W}:${H}:flags=lanczos,setsar=1,trim=0:${s.s},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=1,trim=0:${s.s},${s.card ? '' : `${f.grade},vignette=PI/8,`}fade=t=in:d=${s.card ? 0.18 : 0.12},fade=t=out:st=${(s.s - 0.18).toFixed(2)}:d=0.18,format=yuv420p[v${i}]`).join(';');
  const file = path.join(out, `${f.id}.mp4`);
  await run('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', `${chain};${f.parts.map((_, i) => `[v${i}]`).join('')}concat=n=${f.parts.length}:v=1,noise=alls=5:allf=t[o]`, '-map', '[o]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-g', String(FPS * 2), '-movflags', '+faststart', '-an', file], { maxBuffer: 1e8 });
  const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', file, '-vf', 'fps=10,scale=1:1:flags=area,format=rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1e8 });
  const shot = f.parts.findIndex((s) => s.from), when = f.parts.slice(0, shot).reduce((n, s) => n + s.s, 0) + 1.5; await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(when), '-i', file, '-frames:v', '1', '-q:v', '2', path.join(own, `${f.id}.jpg`)]);
  console.log(f.title, seconds.toFixed(1), 's', (fs.statSync(file).size / 1e6).toFixed(2), 'MB'); return { file: `${f.id}.mp4`, title: f.title, seconds: +seconds.toFixed(2), light: stdout.toString('base64') };
}));
const was = JSON.parse(fs.readFileSync('src/mall/films.json', 'utf8')), all = FILMS.map((f) => reels.find((r) => r.file === `${f.id}.mp4`) ?? was.find((r) => r.file === `${f.id}.mp4`)).filter(Boolean); fs.writeFileSync('src/mall/films.json', `${JSON.stringify(all)}\n`);
