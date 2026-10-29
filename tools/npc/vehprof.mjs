// What the vehicles' finish costs a frame (src/npc/vehicleLook.ts, driver.ts; Quality.lifeGloss, lifeGlass,
// lifeDriver), on one build and one page: at each pose (tools/npc/poses.json) the frame interval is measured with it off
// and on in turn, over rounds (uncapped, --frames=150 each, --rounds=10), the median of each round's difference too, and the medians reported with draws, triangles, the frame
// callback's time and GPU memory. `--mode=look`: off is the plain programs with closed glass and no cabin or driver
// (StreetLife.debugLook, which needs ?vehab=1, added here); `--mode=drivers`: the finish on, the drivers off and on.
//   node tools/npc/vehprof.mjs --poses=tudu-low,tudu,junction-eye [--mode=look|drivers] [--q=high] [--rounds=10] [--repeat=8] [--night]
import { readFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 10);
const N = Number(args.frames ?? 150);
const mode = args.mode ?? 'look';
const all = JSON.parse(await readFile(args.posefile ?? 'tools/npc/poses.json', 'utf8'));
const poses = (args.poses ?? 'tudu-low').split(',').map((id) => all.find((p) => p.id === id)).filter(Boolean);
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const load = () => execSync('uptime').toString().trim().replace(/.*load averages?: /, '');

console.log(`load before: ${load()}`);
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(preset === 'low' ? { viewport: VIEW.low, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${preset}&vehab=1${args.night ? '&night=1' : ''}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  // (--repeat=k: the vehicles' near and middle draws, their windows and drivers drawn k times a frame, the difference read
  // over k: a cost under the noise of a shared machine made k times larger)
  const K = Number(args.repeat ?? 1);
  if (K > 1) await page.evaluate((k) => window.__accra.life.debugRepeat(/^life_(veh0_|veh1_|vehglass_|driver)/, k), K);
  const set = (on) => page.evaluate(([m, v]) => { const l = window.__accra.life; if (m === 'look') l.debugLook(v); else l.setDrivers(v); }, [mode, on]);
  const frames = () => page.evaluate(async (N) => {
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < N) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, cpu: s.cpuMs?.frame ?? -1, gpuMB: s.gpuMemMB, life: s.life };
  }, N);
  for (const p of poses) {
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(5000);
    // (each state drawn once before the rounds: its programs and buffers are made then, not in a measured round)
    for (const v of [false, true, false, true]) { await set(v); await page.waitForTimeout(600); }
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await set(false); await page.waitForTimeout(500); off.push(await frames());
      await set(true); await page.waitForTimeout(500); on.push(await frames());
    }
    const med = (rows, k) => median(rows.map((x) => x[k]));
    const spread = (rows) => Math.max(...rows.map((x) => x.frame)) - Math.min(...rows.map((x) => x.frame));
    const l = on[on.length - 1].life;
    // (each round's on less its off, the drift between rounds taken out)
    const diff = median(on.map((x, i) => x.frame - off[i].frame));
    if (K > 1) console.log(`  (drawn ${K} times: the difference over ${K} is ${(diff / K >= 0 ? '+' : '')}${(diff / K).toFixed(3)} ms a frame)`);
    console.log(`${p.id.padEnd(13)} ${mode} off ${med(off, 'frame').toFixed(2)} ms  on ${med(on, 'frame').toFixed(2)} ms  (${(med(on, 'frame') - med(off, 'frame') >= 0 ? '+' : '')}${(med(on, 'frame') - med(off, 'frame')).toFixed(2)}; paired ${diff >= 0 ? '+' : ''}${diff.toFixed(2)})`
      + `  p99 ${med(off, 'p99').toFixed(1)} -> ${med(on, 'p99').toFixed(1)}  draws ${med(off, 'calls')} -> ${med(on, 'calls')}  tris ${(med(off, 'tris') / 1e6).toFixed(3)} -> ${(med(on, 'tris') / 1e6).toFixed(3)} M`
      + `  cpu ${med(off, 'cpu').toFixed(2)} -> ${med(on, 'cpu').toFixed(2)} ms  gpu ${med(on, 'gpuMB')} MB  spread off ${spread(off).toFixed(2)} on ${spread(on).toFixed(2)}`
      + `  [${l.vehicles} vehicles, ${l.drawn} drawn, life ${l.draws} draws, ${l.gpuMB} MB]`);
  }
} finally {
  await browser.close();
}
console.log(`load after: ${load()}`);
