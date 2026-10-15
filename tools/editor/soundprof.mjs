// What the ambient sound costs the frame, uncapped, in play: twelve sounds round the camera at Black Star Square and
// a storm's rain and wind (the preset's count of voices playing, the audio context woken by a click), against none;
// interleaved rounds, median of 240 frames each.
//   node tools/editor/soundprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 900));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`${base}?q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(async () => {
    const e = window.__accra.editor.host, q = e.frame.toLocal(5.5458, -0.1932), o = Array.isArray(q) ? { x: q[0], y: q[1] } : q;
    window.__accra.look(o.x, o.y, 9, 50, -6);
    await new Promise((r) => setTimeout(r, 2500));
    await window.__accra.idle(60000);
  });
  await page.mouse.click(960, 540);
  const list = await page.evaluate(() => {
    const h = window.__accra.editor.host, c = h.camera.position;
    const ids = ['ocean', 'crowd', 'traffic', 'machinery', 'birdsong', 'river', 'waterfall', 'crickets', 'wind', 'crowd', 'traffic', 'ocean'];
    return ids.map((s, i) => ({ id: 's' + i, sourceId: s, x: c.x + Math.cos(i) * 30, y: -c.z + Math.sin(i) * 30, volume: 0.5, innerRadius: 20, outerRadius: 300, pitch: 1, loop: true, timeWindow: { enabled: false, start: 0, end: 0 } }));
  });
  const set = (on) => page.evaluate(async ([v, l]) => {
    const a = window.__accra.editor.host.ambience;
    a.set(v ? l : []);
    window.__accra.editor.host.weather().set({ rain: v ? 1 : 0, wind: v ? 12 : 0, lightning: false });
    await new Promise((r) => setTimeout(r, 1500));
    return a.playing;
  }, [on, list]);
  const on = [], off = [];
  let n = 0;
  for (let r = 0; r < rounds; r++) {
    n = await set(true); on.push(await measure(page));
    await set(false); off.push(await measure(page));
  }
  await page.evaluate(() => window.__accra.editor.host.weather().set({ rain: 0 }));
  console.log(`${n} voices: on ${med(on).toFixed(2)} ms (${on.map((v) => v.toFixed(2)).join('/')}) | off ${med(off).toFixed(2)} ms (${off.map((v) => v.toFixed(2)).join('/')})`);
} finally {
  await browser.close();
}
