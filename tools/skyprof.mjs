// Sky cost at fixed poses: median uncapped frame interval (no vsync) over 240 frames, with the M0 dome and with the
// volumetric sky at each march quality, interleaved in one page (A B C A B C ...) so drift averages out.
// Uncapped frame time is the trustworthy GPU cost on this machine; the WebGL timer over-reports.
//   node tools/skyprof.mjs --poses=sky-anti,sky-street
//   node tools/skyprof.mjs '{"dome":"sky.failed=true","48/4":"sky.failed=false;sky.setTier(\"medium\",{steps:48,lightTaps:4})"}'
//   one pass alone, above the noise: repeat it 16 times a frame and divide the difference from the plain run, e.g.
//     "x16 march": "if(!sky.__o){sky.__o=sky.render.bind(sky);sky.render=(a,b)=>{const r=sky.__o(a,b),S=sky.system;
//                   for(let i=0;i<(sky.__n||0);i++)S._blitTo(S.rtCloudMarch,S.matClouds);return r;};}sky.__n=16"
//   (a tier change recompiles the march shader: allow for it in --settle)
//   options: --base=URL (default :5179) --q=high --qset=k:v (ocean:0 keeps the Water session's sea out of the
//            baseline) --posefile=tools/skyposes.json --size=1920x1080 --rounds=3 --settle=ms
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const Q = (k) => `sky.failed=false;sky.setTier("${k}")`;
const variants = JSON.parse(argv.find((a) => !a.startsWith('--')) ?? JSON.stringify({ dome: 'sky.failed=true', low: Q('low'), medium: Q('medium'), high: Q('high') }));
const base = opt('base', 'http://127.0.0.1:5179/');
const poses = JSON.parse(await readFile(join(ROOT, opt('posefile', 'tools/skyposes.json')), 'utf8'));
const want = opt('poses', 'sky-anti,sky-street').split(',');
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const qset = opt('qset', '');

const ROUNDS = Number(opt('rounds', 3));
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
    return { p50: dt[120], p90: dt[216], calls: s.calls, tris: s.tris, cpu: s.cpuMs.frame, rcpu: s.cpuMs.render };
  });
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&m5=1&q=${opt('q', 'high')}${qset ? `&qset=${qset}` : ''}`);
  await waitForApp(page);
  for (const id of want) {
    const p = poses.find((x) => x.id === id);
    const h = (p.heading * Math.PI) / 180;
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x - Math.sin(h) * (p.back ?? 0), p.y - Math.cos(h) * (p.back ?? 0), p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(90000));
    rows[id] = {};
    const add = (name, r) => (rows[id][name] ??= []).push(r);
    // every variant once to compile its programs (and let the probe recapture), then the interleaved rounds
    const set = async (js) => { await page.evaluate(`(() => { const L = window.__accra.lighting, sky = L.vsky; ${js} })()`); await page.waitForTimeout(Number(opt('settle', 1200))); };
    for (const js of Object.values(variants)) await set(js);
    for (let k = 0; k < ROUNDS; k++) for (const [name, js] of Object.entries(variants)) { await set(js); add(name, await measure(page)); }
  }
  await page.close();
} finally {
  await browser.close();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const [id, byName] of Object.entries(rows)) {
  console.log(`\n${id}`);
  for (const [name, rs] of Object.entries(byName)) {
    console.log(`  ${name.padEnd(14)} p50 ${med(rs.map((r) => r.p50)).toFixed(2).padStart(6)} ms  (rounds ${rs.map((r) => r.p50.toFixed(1)).join(' ')})  `
      + `p90 ${med(rs.map((r) => r.p90)).toFixed(2).padStart(6)} ms  cpu ${med(rs.map((r) => r.cpu)).toFixed(2)} (render ${med(rs.map((r) => r.rcpu)).toFixed(2)}) ms  `
      + `${String(rs[0].calls).padStart(5)} draws  ${(rs[0].tris / 1e6).toFixed(2)} M tris`);
  }
}
