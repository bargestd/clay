// How evenly the ragdoll page draws a walker, headless: every frame, the drawn pelvis and the camera following it; then
// how unevenly the body moves frame to frame (J: mean |v_i - v_i-1| / mean |v|, about 0.02 for a walk drawn evenly at 60
// frames a second; frames 60 % faster or slower than the mean), how much it shakes against the camera (what is left of
// it after a 13-frame smoothing, mm), and the drawing clock (frames with only one snapshot to draw from, the drawn
// world time's rate, how far behind the newest step it draws, how many steps each frame brought).
//   node engine/physics/tools/judder.mjs [port=5201] [secs=5] [tier=1|0]   (the page's dev server running)
import { launchGpuBrowser } from '../../../tools/lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(k + '='))?.split('=')[1] ?? d;
const port = arg('port', '5201'), secs = Number(arg('secs', 5)), tier = Number(arg('tier', 1));
const browser = await launchGpuBrowser();
const tab = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
tab.on('pageerror', (e) => console.log('page error:', String(e)));
await tab.goto(`http://127.0.0.1:${port}/engine/physics/playground/ragdoll.html#walking`);
await tab.waitForFunction(() => window.__pg !== undefined, null, { timeout: 60000 });
await tab.evaluate((tier) => { window.__pg.set('Walking', 'route', 2); window.__pg.set('Walking', 'tier', tier); return window.__pg.choose('Walking'); }, tier);
await tab.waitForTimeout(4000);
const rec = await tab.evaluate((secs) => new Promise((done) => {
  const pg = window.__pg, st = pg.stage, d = st.dummies;
  const id = pg.creatures()[0];
  let item = -1;
  for (const [k, dr] of d.drawn) if (dr.desc.owner === id && dr.desc.part === 0 && dr.desc.kind === 3) item = k;
  const out = [];
  const t0 = performance.now();
  st.onFrame(() => {
    const now = performance.now();
    if (now - t0 > secs * 1000) { if (out.length) { done({ item, out: out.splice(0) }); } return; }
    const dr = d.drawn.get(item);
    const inst = dr.insts[0];
    const a = d.meshes[inst.kind].instanceMatrix.array;
    const c = st.camera.position;
    const cl = st.client, ta = cl.a[0], tb = cl.b[0];
    out.push([now, a[inst.index * 16 + 12], a[inst.index * 16 + 13], a[inst.index * 16 + 14], c.x, c.y, c.z, cl.a === cl.b ? -1 : ta + cl.k * (tb - ta), cl.cur[0]]);
  });
}), secs);
await browser.close();

const f = rec.out;
const dts = [];
for (let i = 1; i < f.length; i++) dts.push(f[i][0] - f[i - 1][0]);
dts.sort((a, b) => a - b);
console.log(`item ${rec.item}, ${f.length} frames, frame ms p50 ${dts[dts.length >> 1].toFixed(1)} p95 ${dts[Math.floor(dts.length * 0.95)].toFixed(1)}`);
// the body's own motion, frame to frame (horizontal)
const v = [];
for (let i = 1; i < f.length; i++) {
  const dt = (f[i][0] - f[i - 1][0]) / 1000;
  v.push([(f[i][1] - f[i - 1][1]) / dt, (f[i][3] - f[i - 1][3]) / dt]);
}
let dv = 0, vm = 0, stalls = 0, jumps = 0;
const sp = v.map((x) => Math.hypot(x[0], x[1]));
const mean = sp.reduce((a, b) => a + b, 0) / sp.length;
for (let i = 1; i < v.length; i++) {
  dv += Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]);
  vm += sp[i];
  if (sp[i] < 0.4 * mean) stalls++;
  if (sp[i] > 1.6 * mean) jumps++;
}
console.log(`body: speed ${mean.toFixed(2)} m/s, J ${(dv / vm).toFixed(3)}, frames < 40% of the mean speed ${stalls}, > 160% ${jumps}`);
// against the camera: the residual of a quadratic smoothing over 13 frames (Savitzky-Golay), mm
const c = (i) => (3 * (125 - 5 * i * i)) / 2145;
const rel = f.map((r) => [r[1] - r[4], r[2] - r[5], r[3] - r[6]]);
const res = [];
for (let i = 6; i < rel.length - 6; i++) {
  const s = [0, 0, 0];
  for (let k = -6; k <= 6; k++) for (let a = 0; a < 3; a++) s[a] += c(k) * rel[i + k][a];
  res.push(Math.hypot(rel[i][0] - s[0], rel[i][1] - s[1], rel[i][2] - s[2]) * 1000);
}
res.sort((a, b) => a - b);
const rms = Math.sqrt(res.reduce((a, b) => a + b * b, 0) / res.length);
console.log(`against the camera: shake rms ${rms.toFixed(2)} mm, p95 ${res[Math.floor(res.length * 0.95)].toFixed(2)} mm, max ${res[res.length - 1].toFixed(2)} mm`);

// the drawing clock: how evenly the drawn world time moves against the frames' time, and how often it had no pair
if (f[0].length > 7) {
  let alone = 0; const rate = [];
  for (let i = 1; i < f.length; i++) {
    if (f[i][7] < 0) { alone++; continue; }
    if (f[i - 1][7] < 0) continue;
    rate.push((f[i][7] - f[i - 1][7]) / ((f[i][0] - f[i - 1][0]) / 1000));
  }
  rate.sort((a, b) => a - b);
  const lagMs = f.map((r) => (r[8] - r[7]) * 1000).filter((x) => x < 1000).sort((a, b) => a - b);
  console.log(`clock: frames drawn from one snapshot alone ${alone}; world s per frame s p5 ${rate[Math.floor(rate.length * 0.05)].toFixed(3)} p50 ${rate[rate.length >> 1].toFixed(3)} p95 ${rate[Math.floor(rate.length * 0.95)].toFixed(3)}; behind the newest p5 ${lagMs[Math.floor(lagMs.length * 0.05)].toFixed(1)} p50 ${lagMs[lagMs.length >> 1].toFixed(1)} p95 ${lagMs[Math.floor(lagMs.length * 0.95)].toFixed(1)} ms`);
}
if (f[0].length > 8) {
  const n = f.length - 1;
  console.log(`world: ${((f[n][8] - f[0][8]) / ((f[n][0] - f[0][0]) / 1000)).toFixed(3)} world s per real s over the record`);
  // newest per frame: how many steps each frame brought
  const per = {};
  for (let i = 1; i < f.length; i++) { const k = Math.round((f[i][8] - f[i - 1][8]) * 120); per[k] = (per[k] ?? 0) + 1; }
  console.log('steps new each frame:', JSON.stringify(per));
}
