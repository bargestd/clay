// What street life costs a frame, at named poses (tools/npc/poses.json), on one build and one page: at each pose the
// frame interval is measured with it off and with it on, in turn, over rounds (uncapped, no vsync, 240 frames each
// after the place has been stocked), and the medians are reported with draw calls, triangles and the main thread's
// time. Off means off: nothing drawn, no step asked of the simulation (StreetLife.setEnabled). Derived from
// tools/poseprof.mjs, which measures a place; this measures a switch.
//   node tools/npc/lifeprof.mjs --base=http://127.0.0.1:5183/ --poses=kerb-up,air [--q=high] [--rounds=3] [--night] [--extra=...]
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const preset = args.q ?? 'high';
const rounds = Number(args.rounds ?? 3);
const all = JSON.parse(await readFile(args.posefile ?? 'tools/npc/poses.json', 'utf8'));
const want = (args.poses ?? '').split(',').filter(Boolean);
const poses = want.map((id) => all.find((p) => p.id === id)).filter(Boolean);
if (!poses.length) { console.error('no poses: --poses=a,b from the pose file'); process.exit(1); }
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage(preset === 'low'
    ? { viewport: VIEW.low, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
    : { viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${preset}${args.night ? '&night=1' : ''}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  const frames = () => page.evaluate(async () => {
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => {
        const now = performance.now();
        dt.push(now - last); last = now;
        if (++n < 240) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { frame: dt[dt.length >> 1], p99: dt[Math.floor(dt.length * 0.99)], calls: s.calls, tris: s.tris, cpu: s.cpuMs?.frame ?? -1, gpuMB: s.gpuMemMB, life: s.life };
  });
  const out = [];
  for (const p of poses) {
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    await page.waitForTimeout(5000);                 // the simulation stocks the place
    const on = [], off = [];
    for (let r = 0; r < rounds; r++) {
      await page.evaluate(() => window.__accra.life.setEnabled(false));
      await page.waitForTimeout(400);
      off.push(await frames());
      await page.evaluate(() => window.__accra.life.setEnabled(true));
      await page.waitForTimeout(1500);
      on.push(await frames());
    }
    const med = (rows, k) => median(rows.map((x) => x[k]));
    const row = { pose: p.id, off: +med(off, 'frame').toFixed(2), on: +med(on, 'frame').toFixed(2), p99off: +med(off, 'p99').toFixed(2), p99on: +med(on, 'p99').toFixed(2),
      callsOff: med(off, 'calls'), callsOn: med(on, 'calls'), trisOff: med(off, 'tris'), trisOn: med(on, 'tris'), cpuOff: +med(off, 'cpu').toFixed(2), cpuOn: +med(on, 'cpu').toFixed(2),
      spread: +(Math.max(...off.map((x) => x.frame)) - Math.min(...off.map((x) => x.frame))).toFixed(2), life: on[on.length - 1].life };
    out.push(row);
    console.log(`${p.id.padEnd(14)} off ${row.off.toFixed(2)} ms  on ${row.on.toFixed(2)} ms  (${(row.on - row.off >= 0 ? '+' : '') + (row.on - row.off).toFixed(2)})  p99 ${row.p99off} -> ${row.p99on}  draws ${row.callsOff} -> ${row.callsOn}  tris ${(row.trisOff / 1e6).toFixed(2)} -> ${(row.trisOn / 1e6).toFixed(2)} M  cpu ${row.cpuOff} -> ${row.cpuOn} ms  off spread ${row.spread}  [${row.life.vehicles} vehicles, ${row.life.people} people, ${row.life.birds} birds, ${row.life.drawn} drawn in ${row.life.draws} draws; worker ${row.life.stepMs} ms a step; main thread ${row.life.frameMs} ms a frame + ${row.life.snapMs} ms a snapshot; ${row.life.gpuMB} MB]`);
  }
  if (args.json) console.log(JSON.stringify({ preset, gpu: await page.evaluate(() => window.__accra.gpu), rows: out }));
} finally {
  await browser.close();
}
