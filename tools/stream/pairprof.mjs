// What one setting costs each frame, when the machine is not quiet: two browsers, one a variant, each with the game
// at the same pose, measured in turn in short pairs (A, B, A, B ...) with the other one frozen (SIGSTOP) while one is
// read. Other sessions' browsers load this GPU and move every number by milliseconds from minute to minute; a pair is
// taken within a few seconds, so the drift is in both halves, and the difference is the median over the pairs.
// Uncapped (no vsync), 240 frames a reading, against a running dev server.
//   node tools/stream/pairprof.mjs --base=http://localhost:5182/ --a=qset=heroPack:1 --b=qset=heroPack:0
//   options: --pairs=6 --q=high --extra=life=0 (URL parameters for both) --poses=bench,ac-air (default all) --json
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';
import { waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://localhost:5182/';
const preset = args.q ?? 'high';
const pairs = Number(args.pairs ?? 6);
const VIEW = { low: { width: 412, height: 915 }, medium: { width: 1600, height: 900 }, high: { width: 1920, height: 1080 }, ultra: { width: 2560, height: 1440 } };
/** [x, y, agl, heading, pitch]: the three standard poses, then Airport City (the densest authored buildings) from far to the street */
const POSES = {
  bench: [1452, -7145, 150, 0, -18],
  street: [1089.5, -4326.9, 1.7, 77, -3],
  air: [2500, -2000, 600, 25, -25],
  'ac-far': [3657, -3484, 150, 20, -12],
  'ac-air': [4300, -1750, 220, 30, -18],
  'ac-mid': [4350, -1350, 70, 75, -4],
  'ac-close': [4600, -1100, 30, 110, 0],
  'ac-street': [4560, -1260, 14, 80, 10],
  'ac-street2': [4700, -620, 12, 200, 12],
};
const names = (args.poses ?? Object.keys(POSES).join(',')).split(',').filter((n) => POSES[n]);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const f2 = (v) => v.toFixed(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A browser of its own, findable by a marker on its command line, so the whole of it can be frozen and woken. */
async function open(tag, query) {
  const marker = `--accra-pair=${tag}-${process.pid}`;
  const browser = await chromium.launch({ headless: true, channel: 'chromium',
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--disable-gpu-watchdog', marker] });
  const main = Number(execSync(`pgrep -f -- "${marker}" | head -1`).toString().trim());
  const page = await browser.newPage({ viewport: VIEW[preset] ?? VIEW.high });
  page.on('pageerror', (e) => console.log(`  ${tag} page error:`, e.message));
  await page.goto(`${base}?harness=1&q=${preset}&${query}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  const pids = () => {
    let kids = '';
    try { kids = execSync(`pgrep -P ${main}`).toString(); } catch { /* none */ }
    return [...kids.split('\n').filter(Boolean).map(Number), main];
  };
  const signal = (s) => { for (const p of pids()) { try { process.kill(p, s); } catch { /* gone */ } } };
  return {
    tag, browser, page,
    stop: () => signal('SIGSTOP'),
    cont: () => signal('SIGCONT'),
    look: async (p) => {
      await page.evaluate((p) => window.__accra.look(...p), p);
      await page.waitForTimeout(300);
      await page.evaluate(() => window.__accra.idle(120000));
    },
    read: () => page.evaluate(async () => {
      await new Promise((res) => setTimeout(res, 700));      // the frames after waking are not the pose's
      const dt = [];
      let last = performance.now();
      await new Promise((res) => {
        let n = 0;
        const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 241) requestAnimationFrame(f); else res(); };
        requestAnimationFrame(f);
      });
      dt.shift();
      dt.sort((a, b) => a - b);
      const s = window.__accra.stats();
      return { frame: dt[dt.length >> 1], calls: s.calls, tris: s.tris, gpuMB: s.gpuMemMB, cpu: s.cpuMs?.frame ?? -1,
        cityMB: ((s.memory.buildings ?? 0) + (s.memory.hdetail ?? 0)) / 1048576 };
    }),
  };
}

const A = await open('A', args.a ?? 'qset=heroPack:1');
A.stop();
const B = await open('B', args.b ?? 'qset=heroPack:0');
B.stop();
const out = {};
try {
  console.log(`${preset}, ${VIEW[preset].width}x${VIEW[preset].height}, uncapped, ${pairs} pairs x 240 frames a pose${args.extra ? `, ${args.extra}` : ''}`);
  console.log(`A: ${args.a ?? 'qset=heroPack:1'}    B: ${args.b ?? 'qset=heroPack:0'}`);
  for (const n of names) {
    A.cont(); await A.look(POSES[n]); A.stop();
    B.cont(); await B.look(POSES[n]); B.stop();
    const a = [], b = [], d = [];
    for (let k = 0; k < pairs; k++) {
      // (the order swaps each pair, so neither is always the one read first after the other's work)
      const order = k % 2 ? [B, A] : [A, B];
      const got = {};
      for (const w of order) { w.cont(); await sleep(150); got[w.tag] = await w.read(); w.stop(); }
      a.push(got.A); b.push(got.B); d.push(got.A.frame - got.B.frame);
    }
    const ma = median(a.map((x) => x.frame)), mb = median(b.map((x) => x.frame)), md = median(d);
    out[n] = { a: ma, b: mb, diff: md, diffs: d, callsA: median(a.map((x) => x.calls)), callsB: median(b.map((x) => x.calls)),
      trisA: median(a.map((x) => x.tris)), trisB: median(b.map((x) => x.tris)), cityA: a[0].cityMB, cityB: b[0].cityMB, cpuA: median(a.map((x) => x.cpu)), cpuB: median(b.map((x) => x.cpu)) };
    console.log(`${n.padEnd(11)} A ${f2(ma).padStart(6)} ms  B ${f2(mb).padStart(6)} ms  A - B ${(md >= 0 ? '+' : '') + f2(md)} ms (pairs: ${d.map((v) => (v >= 0 ? '+' : '') + v.toFixed(1)).join(' ')})`
      + `  main thread ${f2(out[n].cpuA)} | ${f2(out[n].cpuB)} ms, draws ${out[n].callsA} | ${out[n].callsB}, tris ${f2(out[n].trisA / 1e6)} | ${f2(out[n].trisB / 1e6)} M, buildings ${out[n].cityA.toFixed(0)} | ${out[n].cityB.toFixed(0)} MB`);
  }
  if (args.json) console.log(JSON.stringify({ preset, a: args.a, b: args.b, out }));
} finally {
  A.cont(); B.cont();
  await A.browser.close();
  await B.browser.close();
}
