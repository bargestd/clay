// What the weather costs the frame, uncapped, in play (the editor closed): a street pose and an air pose, the heaviest
// rain with the city wet against a clear sky, interleaved rounds, median of 240 frames each.
//   node tools/editor/weatherprof.mjs [--base=http://127.0.0.1:5186/] [--q=high] [--rounds=4]
import { launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5186/';
const rounds = Number(args.rounds ?? 4);
const POSES = { street: [5.5498, -0.2105, 6, 60, -4], air: [5.552, -0.205, 300, 25, -30] };
const browser = await launchGpuBrowser({ uncapped: true });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 700));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  return dt[dt.length >> 1];
});
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
try {
  for (const [name, [lat, lon, agl, hd, pt]] of Object.entries(POSES)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(`${base}?q=${args.q ?? 'high'}`);
    await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
    await page.evaluate(async ([la, lo, a, h, p]) => {
      const e = window.__accra.editor.host, q = e.frame.toLocal(la, lo), o = Array.isArray(q) ? { x: q[0], y: q[1] } : q;
      window.__accra.look(o.x, o.y, a, h, p);
      await new Promise((r) => setTimeout(r, 2500));
      await window.__accra.idle(60000);
    }, [lat, lon, agl, hd, pt]);
    const set = (on) => page.evaluate((v) => { const h = window.__accra.editor.host; h.weather().set({ rain: v ? 1 : 0, lightning: false }); h.shared.uWet.value = v ? 1 : 0; }, on);
    const wet = [], dry = [];
    for (let r = 0; r < rounds; r++) {
      await set(true); wet.push(await measure(page));
      await set(false); dry.push(await measure(page));
    }
    const s = await page.evaluate(() => window.__accra.stats());
    await page.close();
    console.log(name.padEnd(6), `rain + wet ${med(wet).toFixed(2)} ms (${wet.map((v) => v.toFixed(2)).join('/')}) | clear ${med(dry).toFixed(2)} ms (${dry.map((v) => v.toFixed(2)).join('/')}) | draws ${s.calls}`);
  }
} finally {
  await browser.close();
}
