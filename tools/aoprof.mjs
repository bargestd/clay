// Ambient occlusion cost at fixed street poses: median uncapped frame interval over 240 frames, with N8AO switched
// between configurations live in one page (A B C A B C ... per pose, so drift lands in all of them), plus a reference
// pose measured at the start and the end of the page (if the two differ by more than 0.3 ms the run is not usable).
// A variant is { off } or N8AO settings: half (halfRes), mode (setQualityMode), samples (aoSamples), dsamples, dradius,
// iter (denoise), up (depthAwareUpsampling), ss (screenSpaceRadius), radius (fixed m; the per-frame height rule is
// suspended for it), cap (px: the radius held to the world size of that many pixels, by patching the program). `wall` is a pose made at run time: the camera walks up to the facade ahead until `--walld` m away.
//   node tools/aoprof.mjs                                  (off, High's ao:1 config, Ultra's ao:2 config)
//   node tools/aoprof.mjs '{"full64":{"half":false,"mode":"High"},"full16":{"half":false,"mode":"Medium"}}' --poses=wall,sh-ultra
//   options: --base=URL (default :5176) --q=ultra --qset=k:v --size=2560x1440 --rounds=3 --walld=0.6 --wall=x,y,agl,heading
//            --shots=DIR (a PNG per variant and pose, after the measuring)
import { mkdir } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const variants = JSON.parse(argv.find((a) => !a.startsWith('--'))
  ?? '{"off":{"off":true},"half16":{"half":true,"mode":"Medium"},"full64":{"half":false,"mode":"High"}}');
const base = opt('base', 'http://127.0.0.1:5176/');
const [W, H] = opt('size', '2560x1440').split('x').map(Number);
const qset = opt('qset', '');
const ROUNDS = Number(opt('rounds', 3));
const shots = opt('shots', '');

const POSES = {
  'ring-eye': [1089.9, -4328.8, 1.7, 77, -6],      // Ring Road Central, along the road
  'jn-a': [2110.4, -6142.3, 1.7, 37.4, 4],         // a signalled junction, 28 m back from the stop line
  'ac-lib': [4520.3, -1161.0, 1.7, 15, 8],         // Airport City, Liberation Road, authored buildings
  'maus': [1878.5, -7219.4, 1.7, 135, 8],          // the mausoleum walk
  'kwash': [-3318.2, -422.0, 2.5, 157, 10],        // N1 at Kwashieman
  'sh-ultra': [-1918.6, -8625, 1.6, 0, 0],         // inside a bus shelter (the street-lights session's pose)
  wall: (opt('wall', '4700.0,-1068.7,1.7,55') + ',0').split(',').map(Number),
  bench: [1452, -7145, 150, 0, -18],               // tools/profile.mjs's: the bench flight's height, AO at full strength
  air: [2500, -2000, 600, 25, -25],                // and from where the AO is off
};
const want = opt('poses', 'ring-eye,jn-a,ac-lib,maus,kwash,sh-ultra,wall').split(',');
const REF = 'ring-eye';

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
    return { p50: dt[120], p90: dt[216], calls: s.calls, cpu: s.cpuMs.frame };
  });
}

// N8AO settings live: a change of sample count rebuilds its program, so every switch is followed by a settle
async function apply(page, v) {
  await page.evaluate((v) => {
    const L = window.__accra.lighting, ao = L.post.ao, c = ao.configuration;
    if (v.off) { L.debug({ ao: false }); return; }
    L.debug({ ao: true });
    if (v.half !== undefined && c.halfRes !== v.half) c.halfRes = v.half;
    if (v.mode) ao.setQualityMode(v.mode);
    if (v.samples !== undefined && c.aoSamples !== v.samples) c.aoSamples = v.samples;
    if (v.dsamples !== undefined && c.denoiseSamples !== v.dsamples) c.denoiseSamples = v.dsamples;
    if (v.dradius !== undefined) c.denoiseRadius = v.dradius;
    c.denoiseIterations = v.iter ?? 2;
    c.depthAwareUpsampling = v.up ?? true;
    c.screenSpaceRadius = v.ss ?? false;
    if (v.radius !== undefined) { L.aoOn = false; ao.enabled = true; c.aoRadius = v.radius; c.intensity = L.aoIntensity; } else L.aoOn = true;
    // cap: an experiment in the page only, the sampling radius held to the world size of `cap` pixels at each pixel's
    // depth (N8AO has no such option: its program is patched, and put back for the variants without it)
    const m = ao.effectShaderQuad.material;
    m.userData.orig ??= m.fragmentShader;
    const next = v.cap ? m.userData.orig.replace(/\) : radius;/,
      `) : min(radius, distance(worldPos, getWorldPos(depth, vUv + vec2(${v.cap.toFixed(1)}, 0.0) / resolution)));`) : m.userData.orig;
    if (m.fragmentShader !== next) { m.fragmentShader = next; m.needsUpdate = true; }
  }, v);
  await page.waitForTimeout(700);
}

async function goTo(page, id) {
  const [x, y, agl, heading, pitch] = POSES[id];
  await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [x, y, agl, heading, pitch]);
  await page.evaluate(() => window.__accra.idle(90000));
  if (id !== 'wall') return;
  // walk up to the facade at the centre of the view, in two steps (the second corrects for what streamed in)
  for (let k = 0; k < 2; k++) {
    const [cx, cy] = POSES.wall;
    const hit = await page.evaluate(([w, h]) => window.__accra.pick(w / 2, h / 2), [W, H]);
    if (!hit) throw new Error('wall: nothing at the centre of the view');
    const d = Math.hypot(hit.x - cx, hit.y - cy), go = d - Number(opt('walld', 0.6)), h = (heading * Math.PI) / 180;
    POSES.wall = [cx + Math.sin(h) * go, cy + Math.cos(h) * go, agl, heading, pitch];
    console.log(`  wall: facade ${d.toFixed(2)} m ahead, camera to (${POSES.wall[0].toFixed(1)}, ${POSES.wall[1].toFixed(1)})`);
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), POSES.wall);
    await page.evaluate(() => window.__accra.idle(90000));
  }
}

const browser = await launchGpuBrowser({ uncapped: true });
const rows = {};
const add = (id, name, r) => ((rows[id] ??= {})[name] ??= []).push(r);
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&m5=1&q=${opt('q', 'ultra')}${qset ? `&qset=${qset}` : ''}`);
  await waitForApp(page);
  const names = Object.keys(variants);
  // every variant once to compile its programs
  await goTo(page, REF);
  for (const v of Object.values(variants)) { await apply(page, v); await measure(page); }
  await apply(page, variants[names[0]]);
  const ref0 = await measure(page);
  for (const id of want) {
    await goTo(page, id);
    for (let k = 0; k < ROUNDS; k++) for (const n of names) { await apply(page, variants[n]); add(id, n, await measure(page)); }
    if (shots) {
      // the freeze frame (the dev server's module), so traffic, people, clouds and trees stand still between the shots
      await mkdir(shots, { recursive: true });
      const freeze = (on) => page.evaluate(async (on) => (await import('/src/core/freeze.ts')).setFrozen(on), on);
      await freeze(true);
      for (const n of names) { await apply(page, variants[n]); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${id}-${n}.png` }); }
      // the second variant once more: what differs between two frames of the same settings (the sky's temporal march)
      // is the floor under any difference between variants
      if (names[1]) { await apply(page, variants[names[1]]); await page.waitForTimeout(500); await page.screenshot({ path: `${shots}/${id}-${names[1]}again.png` }); }
      await freeze(false);
    }
  }
  await goTo(page, REF);
  await apply(page, variants[names[0]]);
  const ref1 = await measure(page);
  console.log(`reference ${REF} (${names[0]}): start ${ref0.p50.toFixed(2)} ms, end ${ref1.p50.toFixed(2)} ms (${(ref1.p50 - ref0.p50 >= 0 ? '+' : '') + (ref1.p50 - ref0.p50).toFixed(2)})`);
  if (POSES.wall && want.includes('wall')) console.log(`wall pose: --pose=${POSES.wall.map((n) => +n.toFixed(2)).join(',')}`);
  await page.close();
} finally {
  await browser.close();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const [id, byName] of Object.entries(rows)) {
  console.log(`\n${id}`);
  const first = med(byName[Object.keys(byName)[0]].map((r) => r.p50));
  for (const [name, rs] of Object.entries(byName)) {
    const p50 = med(rs.map((r) => r.p50));
    console.log(`  ${name.padEnd(12)} p50 ${p50.toFixed(2).padStart(6)} ms (${(p50 - first >= 0 ? '+' : '') + (p50 - first).toFixed(2)})  min ${Math.min(...rs.map((r) => r.p50)).toFixed(1)}  rounds ${rs.map((r) => r.p50.toFixed(1)).join(' ')}  `
      + `p90 ${med(rs.map((r) => r.p90)).toFixed(2).padStart(6)}  cpu ${med(rs.map((r) => r.cpu)).toFixed(2)} ms  ${rs[0].calls} draws`);
  }
}
