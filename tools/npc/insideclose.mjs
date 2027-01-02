// A vehicle's inside from as near as a player can put the camera, and the test for holes: the places where the first two went wrong (docs/research/car-interiors/RULES.md).
//   node tools/npc/insideclose.mjs --out=<folder> [--base=http://127.0.0.1:5421] [--cars=a,b] [--q=high] [--only=rim,hub,...] [--who=m|f] [--query='&light=1']
//   --holes: every door shut, the ground painted one colour and then another: says how many dots change where none should, and, with the car taken off, that the test sees the ground at all
// (tools/npc/insideshots.mjs has the page's own views, all round; insidecost.mjs the clock)
import { mkdirSync } from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, holes = process.argv.includes('--holes');
const out = opt('out', ''), base = opt('base', 'http://127.0.0.1:5421'), q = opt('q', 'high'), only = opt('only', '').split(',').filter(Boolean), who = opt('who', ''), cars = opt('cars', 'lp-vw-golf-gti,lp-sprinter-minibus').split(',');
if (!out && !holes) throw new Error('--out=<folder>, or --holes');
if (out) mkdirSync(out, { recursive: true });
const browser = await launchGpuBrowser(), over = setTimeout(() => { console.log('TIMED OUT'); process.exit(1); }, 100000);
let bad = 0;

/** where to stand and what to look at, from the hip point (x forward, z to the driver's side), the wheel's centre and the pedals; the last number the field of view */
const VIEWS = () => {
  const s = window.__in.seat(), [x, y, z] = s.hip, w = s.wheel, f = s.floor ?? y - 0.45;
  return {
    // the steering wheel: its rim, its hub from over it (where the first was torn), from behind, from the side, from the driver's eye
    rim: [[w[0] - 0.22, w[1] + 0.26, w[2] - 0.05], [w[0], w[1] + 0.16, w[2] - 0.05], 40], hub: [[w[0] - 0.24, w[1] + 0.34, w[2] - 0.12], [w[0], w[1], w[2]], 38],
    hubback: [[w[0] + 0.05, w[1] + 0.32, w[2] + 0.02], [w[0] - 0.02, w[1], w[2]], 50], hubside: [[w[0] - 0.05, w[1] + 0.12, w[2] + 0.36], [w[0], w[1], w[2]], 45], wheel: [[w[0] - 0.42, w[1] + 0.26, w[2]], [w[0] + 0.3, w[1] - 0.12, w[2]], 75],
    // the dash and what is lit on it
    gauges: [[w[0] - 0.16, w[1] + 0.27, w[2]], [w[0] + 0.3, w[1] + 0.02, w[2]], 45], band: [[w[0] + 0.02, w[1] + 0.22, w[2] + 0.55], [w[0] + 0.35, w[1] - 0.02, w[2] + 0.6], 50], dashtop: [[x + 0.15, y + 0.62, -z], [x + 0.9, y + 0.28, -z], 60],
    console: [[x + 0.1, y + 0.45, -z * 0.8], [x + 0.35, y - 0.05, 0], 55],
    // the seats: from the front, their shoulders from both sides, the headrest, the bench's end against the car's side
    seat: [[x + 0.45, y + 0.55, -z + 0.12], [x - 0.12, y + 0.42, -z], 45], crown: [[x + 0.16, y + 0.62, -z + 0.18], [x - 0.2, y + 0.45, -z], 50], shoulder: [[x - 0.62, y + 0.72, -0.02], [x - 0.22, y + 0.42, z], 48],
    shoulder2: [[x + 0.12, y + 0.72, 0.02], [x - 0.22, y + 0.42, z], 48], headrest: [[x + 0.14, y + 0.66, -z + 0.18], [x - 0.2, y + 0.6, -z], 45], benchend: [[x - 0.05, y + 0.55, 0], [x - 0.95, y + 0.05, -0.65], 45],
    // the sides, the floor, the foot wells, the lining
    door: [[x + 0.1, y + 0.5, z + 0.05], [x + 0.35, y + 0.12, z - 0.5], 60], quarter: [[x - 0.35, y + 0.6, 0], [x - 0.75, y + 0.15, 0.8], 65], floor: [[x + 0.3, y + 0.45, 0.15], [x + 0.45, y - 0.4, 0.3], 60],
    well: [[x + 0.35, y + 0.35, -z], [x + 0.95, y - 0.35, -z - 0.05], 70], well2: [[x + 0.35, y + 0.1, z * 0.35], [x + 0.95, y - 0.35, z], 75], ceiling: [[x - 0.2, y + 0.4, 0.2], [x - 0.6, y + 1.2, 0.35], 65], ceiling2: [[x - 0.55, y + 0.2, 0], [x - 0.6, y + 1.2, 0.02], 95], ceiling3: [[x + 0.1, y + 0.3, 0], [x + 0.2, y + 1.2, 0.02], 95],
    // somebody at the wheel
    ...(window.__in.driver ? { hands: [[w[0] - 0.25, w[1] + 0.42, w[2] + 0.35], [w[0], w[1], w[2]], 50], sat: [[x + 0.1, y + 0.45, z + 0.95], [x + 0.3, y + 0.1, z], 70], feet: [[x + 0.28, y - 0.12, z + 0.02], [s.pedals?.x ?? x + 0.8, f + 0.05, w[2]], 75] } : {}),
  };
};
/** low in the cabin, where nothing but the inside should be seen */
const LOW = () => { const [x, y, z] = window.__in.seat().hip; return { 'passenger foot well': [[x + 0.3, y + 0.3, -z], [x + 0.9, y - 0.35, -z - 0.15], 75], "driver's foot well": [[x + 0.45, y + 0.15, 0], [x + 0.95, y - 0.35, z], 75],
  'from the floor': [[x + 0.5, y - 0.05, -z + 0.2], [x + 0.8, y - 0.25, -z - 0.4], 75], 'straight down': [[x + 0.1, y + 0.6, 0], [x + 0.2, y - 0.4, -z - 0.3], 80] }; };

try {
  await Promise.all(cars.map(async (car) => {
    const p = await browser.newPage({ viewport: { width: 1200, height: 800 } }), name = car.replace(/^lp-/, '');
    p.on('pageerror', (e) => { bad++; console.log(car, 'page error', e.message); });
    p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log(car, m.text().match(/ERROR: .*/)?.[0] ?? m.text().slice(0, 300)); } });
    await p.goto(`${base}/playground/interiors.html?ui=0&hold=1&dpr=1&q=${q}&car=${car}${opt('query', '')}`); await p.waitForFunction(() => window.__in, null, { timeout: 40000 }); await p.evaluate(() => window.__in.ready);
    await p.evaluate(() => { window.__in.open({ doors: [0, 0, 0, 0], boot: 0, bonnet: 0 }); window.__in.draw(3); });
    if (who) { await p.evaluate((w) => window.__in.set({ who: w }), who); await p.evaluate(async () => { for (let i = 0; i < 60; i++) { window.__in.draw(1); await new Promise((r) => setTimeout(r, 30)); } }); }
    const to = (v) => p.evaluate(async (v) => { window.__in.look(...v); window.__in.draw(3); await new Promise((r) => setTimeout(r, 60)); window.__in.draw(2); }, v);
    if (holes) {
      // (the ground is painted red, then green, lit by itself: a dot that changes with it is seen through a hole. A colour alone would not do: a seat may be red)
      const flat = await p.evaluate(() => { const G = window.__ground = []; window.__in.scene.traverse((o) => { if (o.isMesh && ['PlaneGeometry', 'CircleGeometry'].includes(o.geometry.type) && o.material.emissive) { const m = o.material; m.map = null; m.needsUpdate = true; G.push(m); } }); return G.length; });
      const through = () => p.evaluate(() => {
        const c = document.querySelector('canvas'), d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const x = d.getContext('2d', { willReadFrequently: true });
        const [a, b] = [[1, 0, 0], [0, 1, 0]].map((k) => { for (const m of window.__ground) { m.color.setRGB(...k); m.emissive.setRGB(...k); m.emissiveIntensity = 3; } window.__in.draw(2); x.drawImage(c, 0, 0); return x.getImageData(0, 0, d.width, d.height).data; });
        let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 60) n++; return n; });
      for (const [n, v] of Object.entries(await p.evaluate(LOW))) {
        await to(v); const seen = await through(); if (out) await p.screenshot({ path: `${out}/${name}-hole-${n.replace(/\W+/g, '-')}.jpg`, type: 'jpeg', quality: 90 });
        await p.evaluate(() => { window.__in.car.group.visible = false; }); const open = await through(); await p.evaluate(() => { window.__in.car.group.visible = true; });
        if (open < 1000) bad++;
        console.log(`${name} ${n}: ${seen} dots through (with the car taken off ${open}${open < 1000 ? ': THE TEST SEES NOTHING' : ''}), ${flat} grounds`);
      }
    } else for (const [n, v] of Object.entries(await p.evaluate(VIEWS))) { if (only.length && !only.includes(n)) continue; await to(v); await p.screenshot({ path: `${out}/${name}-${n}.jpg`, type: 'jpeg', quality: 92 }); }
    const i = await p.evaluate(() => window.__in.info); if (i.glError) bad++;
    console.log(name, `GL error ${i.glError}, ${i.calls} calls, ${i.triangles} triangles`); await p.close();
  }));
} finally { clearTimeout(over); await browser.close(); }
process.exit(bad ? 1 : 0);
