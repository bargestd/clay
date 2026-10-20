// God rays under the water (src/render/gpuocean/composite.ts, the shafts' march; Quality.godRays, the water's own
// `godRays` strength): screenshots and the frame's cost at fixed poses under the sea, above it and in the air, with
// the editor's saved world (Kobina's sea settings) applied. The poses are laid out from the sun's direction at a spot
// off Jamestown where the bed is about 20 m down.
//   node tools/godrays.mjs --shots=docs/screens/looks/godrays/after [--base=http://127.0.0.1:5178/] [--q=high]
//   node tools/godrays.mjs --prof [--rounds=4] [--poses=up,level,down,side,above,air]
//     (each pose: the shafts on against off on one page, interleaved: the sea's `godRays` 1 against 0)
//   node tools/godrays.mjs --prof --live=0 --qset=godRays:0      (one page a value: for the cost where nothing is drawn)
//   node tools/godrays.mjs --prof --repeat=8   (the god rays' passes drawn 9 times a frame: divide the difference by 9)
//   node tools/godrays.mjs --steps=4,6,8 --repeat=8   (march steps, each against off, on one page; at most Quality.godRays)
//   --eval='…' runs in the page before the poses (e.g. a strength: __accra.gpuSea.ocean.params.godRays = 1.5)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return i < 0 ? [a.slice(2), '1'] : [a.slice(2, i), a.slice(i + 1)]; }));
const base = args.base ?? 'http://127.0.0.1:5178/';
const rounds = Number(args.rounds ?? 4);
const q = args.q ?? 'high';
const live = args.live !== '0';
const [W, H] = (args.size ?? '1920x1080').split('x').map(Number);
const want = (args.poses ?? 'up,level,down,side,above,air').split(',');

// the real GPU, WebGPU on, no frame cap (as tools/waterprof.mjs)
const browser = await chromium.launch({ headless: true, channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--enable-features=WebGPU', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const measure = (page) => page.evaluate(async () => {
  await new Promise((r) => setTimeout(r, 600));
  const dt = [];
  let last = performance.now();
  await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  dt.sort((a, b) => a - b);
  // (the main thread's share: the whole frame callback and three's render submission, ms, smoothed by the page)
  const c = window.__accra.stats().cpuMs;
  window.__godCpu = [c.frame, c.render];
  return dt[dt.length >> 1];
});
const cpu = (page) => page.evaluate(() => window.__godCpu.map((v) => v.toFixed(2)).join('/'));
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const fmt = (a) => `${med(a).toFixed(2)} ms (${a.map((v) => v.toFixed(2)).join('/')})`;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 300)); });
  await page.goto(`${base}?q=${q}${args.qset ? `&qset=${args.qset}` : ''}#@5.5330,-0.2100,40,180,-25`);
  await page.waitForFunction(() => window.__accra?.editor && window.__accra.gpuSea, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.idle(90000));
  if (args.eval) await page.evaluate(args.eval);
  // (profiling: the god rays' two passes drawn `repeat` more times a frame; the difference on / off is then that
  // many frames' worth of their cost)
  if (args.repeat) await page.evaluate((n) => { window.__accra.gpuSea.pass.repeat = n; }, Number(args.repeat));
  // a spot off Jamestown where the bed is ~20 m down, and the sun's direction there
  const at = await page.evaluate(() => {
    const h = window.__accra.editor.host, c = h.camera.position, x = c.x;
    let z = c.z;
    while (h.terrain.heightAt(x, -z) > -20 && z < c.z + 4000) z += 5;
    const s = (window.__accra.lighting?.sun ?? h.sky.sun).position.clone().normalize();
    // (in the water the sun is refracted towards the vertical: Snell, n = 1.333)
    const hx = s.x / 1.333, hz = s.z / 1.333, wy = Math.sqrt(Math.max(1 - hx * hx - hz * hz, 1e-4));
    return { x, z, bed: h.terrain.heightAt(x, -z), sun: [s.x, s.y, s.z], sunW: [hx, wy, hz], night: h.night() };
  });
  const az = Math.atan2(at.sun[0], at.sun[2]);                       // the sun's bearing (three's x, z)
  const elW = Math.atan2(at.sunW[1], Math.hypot(at.sunW[0], at.sunW[2]));
  console.log(`spot x ${at.x.toFixed(0)} z ${at.z.toFixed(0)}, bed ${at.bed.toFixed(1)} m; sun ${at.sun.map((v) => v.toFixed(2)).join(', ')} (in the water ${(elW * 180 / Math.PI).toFixed(0)} deg up)${at.night ? ', night' : ''}; ${q}${args.qset ? ' ' + args.qset : ''}`);
  // a pose: [camera height (m, the sea's surface is 0), bearing off the sun's (rad), pitch (rad)]
  const POSES = {
    up: [-4, 0, Math.min(elW, 0.95) - 0.2],             // under the water looking up towards the sun (the worst)
    level: [-7, 0, 0.08],                               // level, towards the sun
    down: [-4, Math.PI, -0.6],                          // down and away from the sun
    side: [-9, Math.PI / 2, -0.05],                     // across the sun's direction
    waterline: [-0.1, 0.3, 0.02],                       // at the surface: the waterline across the view
    above: [6, 0.4, -0.18],                             // above the water, towards the sun
    air: [300, 0.9, -0.35],                             // in the air over the coast
  };
  const pose = (p) => page.evaluate(async ([x, z, y, yaw, pitch]) => {
    const h = window.__accra.editor.host;
    h.camera.position.set(x, y, z); h.cam.yaw = yaw; h.cam.pitch = pitch; h.cam.applyRotation();
    await new Promise((r) => setTimeout(r, 2500));
    // (what streams in at the pose first: the air pose loads the city's chunks)
    await window.__accra.idle(30000);
    return { depth: window.__accra.gpuSea?.ocean.camDepth ?? NaN, y: h.camera.position.y, programs: h.renderer.info.programs?.length ?? 0, god: window.__accra.gpuSea?.pass.material.uniforms.uGod?.value.x ?? 0 };
  }, [at.x, at.z, p[0], az + p[1] + Math.PI, p[2]]);
  const strength = (v) => page.evaluate((s) => { const p = window.__accra.gpuSea.ocean.params; if (s === null) return p.godRays; p.godRays = s; return s; }, v);
  const own = await strength(null);
  console.log(`programs at load, before any pose: ${await page.evaluate(() => window.__accra.editor.host.renderer.info.programs?.length ?? 0)}`);
  if (args.shots) {
    mkdirSync(args.shots, { recursive: true });
    for (const id of want) {
      const r = await pose(POSES[id]);
      await page.screenshot({ path: `${args.shots}/${id}.jpg`, type: 'jpeg', quality: 88 });
      console.log(`${id}: camera ${r.y.toFixed(1)} m, ${r.depth.toFixed(1)} m under the waves, shafts ${r.god ? 'drawn' : 'not drawn'}, ${r.programs} programs -> ${args.shots}/${id}.jpg`);
    }
  }
  if (args.steps) {
    // the march's steps, each against the shafts off, interleaved on one page (the shader's own most: Quality.godRays)
    const steps = args.steps.split(',').map(Number);
    // (a step count n, or -1: the composite's upsampling alone, its two passes left out; -2: the field alone left out)
    const set = (n) => page.evaluate((k) => {
      const g = window.__accra.gpuSea;
      g.pass.material.uniforms.uGod.value.y = Math.max(k, 1); g.ocean.params.godRays = k !== 0 ? 1 : 0;
      g.pass.godSkip.field = k === -1; g.pass.godSkip.march = k === -1 || k === -2;
    }, n);
    for (const id of want) {
      const r = await pose(POSES[id]);
      const ms = Object.fromEntries([0, ...steps].map((n) => [n, []]));
      for (let k = 0; k < rounds; k++) for (const n of [0, ...steps]) { await set(n); ms[n].push(await measure(page)); }
      await set(Math.max(...steps));
      // (and the difference within each round, the two taken a second apart: the median of those holds when other work on
      // the machine comes and goes between rounds)
      const pair = (n) => med(ms[n].map((v, k) => v - ms[0][k]));
      console.log(`${id.padEnd(6)} (${r.depth.toFixed(1)} m under): off ${fmt(ms[0])}` + steps.map((n) => ` | ${n} steps ${fmt(ms[n])} (+${(med(ms[n]) - med(ms[0])).toFixed(2)}; paired +${pair(n).toFixed(2)})`).join(''));
    }
  }
  if (args.prof) {
    // (the frame as it is: with --steps too, those were measured with the repeats, this is not)
    if (args.steps) await page.evaluate(() => { window.__accra.gpuSea.pass.repeat = 0; });
    for (const id of want) {
      const r = await pose(POSES[id]);
      if (!live || own === undefined) {
        const a = [];
        for (let k = 0; k < rounds; k++) a.push(await measure(page));
        console.log(`${id.padEnd(6)} (${r.depth.toFixed(1)} m under, shafts ${r.god ? 'drawn' : 'not drawn'}, ${r.programs} programs): ${fmt(a)}`);
        continue;
      }
      const on = [], off = [];
      let cOn = '', cOff = '';
      for (let k = 0; k < rounds; k++) {
        await strength(own || 1); on.push(await measure(page)); cOn = await cpu(page);
        await strength(0); off.push(await measure(page)); cOff = await cpu(page);
      }
      await strength(own);
      const pd = med(on.map((v, k) => v - off[k]));
      console.log(`${id.padEnd(6)} (${r.depth.toFixed(1)} m under, ${r.programs} programs): on ${fmt(on)} | off ${fmt(off)} | ${med(on) >= med(off) ? '+' : ''}${(med(on) - med(off)).toFixed(2)}; paired ${pd >= 0 ? '+' : ''}${pd.toFixed(2)}; main thread frame/render on ${cOn}, off ${cOff}`);
    }
  }
} finally {
  await browser.close();
}
