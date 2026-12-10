// What the local lights cost (the light system session, 9-10 Dec 2026): uncapped frame intervals at street poses by
// night (and one by day, where the lights should cost next to nothing), per variant, in interleaved rounds in one page.
// A variant is an object handed to the page's `__accra.lightsDebug(v)` (src/render/lights: { on, cap, ... }). The
// settings stick from one variant to the next, so each variant names every setting another one changes (`{}` after
// `{"on":false}` is still off). Reference pose at the start and the end: if they differ by more than 0.3 ms the run is noise.
//   node tools/lights/lightsprof.mjs [--base=http://127.0.0.1:5176/] [--q=high] [--size=1920x1080] [--rounds=3]
//   [--poses=jn-a,ring-back,lamp-b,jn-a-day] [--variants='{"on":{"on":true},"off":{"on":false}}'] [--qset=k:v,...]
//   [--llrep=N] (each pixel's light loop run N times: a kind of light's cost N times over the noise; compare variants
//   of one run with each other, never with a run without it)
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const opt = (k, d) => args[k] ?? d;
const base = opt('base', 'http://127.0.0.1:5176/');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const ROUNDS = Number(opt('rounds', 3));
const variants = JSON.parse(opt('variants', '{"now":{}}'));
/** id: x, y, height above ground, heading, pitch, night */
const POSES = {
  'jn-a': [2110.4, -6142.3, 1.7, 37.4, 4, 1],          // a signalled junction, 28 m back from the stop line
  'ring-back': [1089.9, -4328.8, 1.7, 257, -6, 1],     // Ring Road Central, oncoming traffic and lamps on the median
  'ring-eye': [1089.9, -4328.8, 1.7, 77, -6, 1],
  'lamp-b': [3457.6, -1645.5, 1.7, 126.9, 8, 1],       // under a street lamp, Olusegun Obasanjo High Street
  'jn-a-air': [2090.9, -6167.8, 35, 37.4, -25, 1],
  'jn-a-day': [2110.4, -6142.3, 1.7, 37.4, 4, 0],      // by day: the lights' cost should be next to nothing
};
const want = opt('poses', 'jn-a,ring-back,lamp-b,jn-a-day').split(',');
const REF = want[0];

async function measure(page) {
  return page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 400));
    const dt = [];
    let last = performance.now();
    await new Promise((res) => {
      let n = 0;
      const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++n < 240) requestAnimationFrame(f); else res(); };
      requestAnimationFrame(f);
    });
    dt.sort((a, b) => a - b);
    const s = window.__accra.stats();
    return { p50: dt[120], p90: dt[216], calls: s.calls, cpu: s.cpuMs?.frame ?? 0, lights: s.lights ?? null };
  });
}

async function apply(page, v) {
  await page.evaluate((v) => window.__accra.lightsDebug?.(v), v);
  await page.waitForTimeout(500);
}

async function goTo(page, id) {
  const [x, y, agl, hd, pitch, night] = POSES[id];
  await page.evaluate((n) => window.__accra.setNight(n === 1), night);
  await page.evaluate(([x, y, a, h, p]) => window.__accra.look(x, y, a, h, p), [x, y, agl, hd, pitch]);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(3000);
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};
const add = (id, name, r) => ((rows[id] ??= {})[name] ??= []).push(r);
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  // (a shader that does not compile leaves its meshes undrawn and the frame cheaper: a run with one is void)
  let shaderErrors = 0;
  page.on('console', (m) => { if (m.type() === 'error' && /Shader Error|not compiled/.test(m.text()) && shaderErrors++ < 3) console.log('  SHADER ERROR (run void):', m.text().slice(0, 160)); });
  const qset = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', ...(args.qset ? args.qset.split(',') : [])].join(',');
  await page.goto(`${base}?harness=1&q=${opt('q', 'high')}&night=1&qset=${qset}${args.llrep ? '&llrep=' + args.llrep : ''}`);
  await waitForApp(page);
  const names = Object.keys(variants);
  await goTo(page, REF);
  for (const v of Object.values(variants)) { await apply(page, v); await measure(page); }
  await apply(page, variants[names[0]]);
  const ref0 = await measure(page);
  for (const id of want) {
    await goTo(page, id);
    for (let k = 0; k < ROUNDS; k++) for (const n of names) { await apply(page, variants[n]); add(id, n, await measure(page)); }
  }
  await goTo(page, REF);
  await apply(page, variants[names[0]]);
  const ref1 = await measure(page);
  console.log(`${W}x${H}, q=${opt('q', 'high')}, ${ROUNDS} rounds x 240 frames, uncapped${args.llrep ? `, light loop x${args.llrep}` : ''} (${ROOT})`);
  console.log(`reference ${REF} (${names[0]}): start ${ref0.p50.toFixed(2)} ms, end ${ref1.p50.toFixed(2)} ms (${(ref1.p50 - ref0.p50 >= 0 ? '+' : '') + (ref1.p50 - ref0.p50).toFixed(2)})`);
  for (const id of want) {
    const r = rows[id];
    const cells = names.map((n) => {
      const a = r[n];
      return `${n} p50 ${med(a.map((x) => x.p50)).toFixed(2)} p90 ${med(a.map((x) => x.p90)).toFixed(2)} draws ${med(a.map((x) => x.calls))} cpu ${med(a.map((x) => x.cpu)).toFixed(2)}${a[0].lights ? ` lights ${JSON.stringify(a[a.length - 1].lights)}` : ''}`;
    });
    console.log(`${id.padEnd(10)} ${cells.join(' | ')}`);
    // (each variant against the first in the same round, the median of those: steadier than two medians when the
    // machine's load moves during the run)
    const pairs = names.slice(1).map((n) => {
      const d = r[n].map((x, k) => x.p50 - r[names[0]][k].p50);
      const m = med(d);
      return `${n} ${m >= 0 ? '+' : ''}${m.toFixed(2)} (${d.map((v) => v.toFixed(2)).join(' ')})`;
    });
    console.log(`${''.padEnd(10)} paired against ${names[0]}: ${pairs.join(' | ')}`);
  }
} finally {
  await browser.close();
}
