// How far off a cabin still shows: one car from the near side at rising distances, with its cabin behind clear glass and with
// today's closed dark glass, at the game's field of view on a 1080-line screen; the crops for the page's slider, and how
// many of the car's pixels differ.
//   node docs/research/car-interiors/far.mjs --out=<dir> [--car=lp-police-saloon]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGpuBrowser } from '../../../tools/lib.mjs';
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=')]; }));
const base = args.base ?? 'http://127.0.0.1:5271/', out = args.out, name = args.car ?? 'lp-police-saloon', FOV = Number(args.fov ?? 62);
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}credits.html`);
  const got = await page.evaluate(async ([name, FOV]) => {
    const vp = await import('/src/editor/vehiclePreview.ts');
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; document.body.replaceChildren(c);
    const st = new vp.VehicleStage(c, '/data/v1/npc/');
    await st.ready(); st.packedView = true;
    const car = (await vp.vehicleList('/data/v1/npc/')).find((x) => x.name === name);
    await st.load(car.slot, 0);
    if (!st.pick(car.slot, 0)) return null;
    st.renderer.setClearColor(0xb9c0c6, 1);
    const res = [];
    for (const d of [3, 5, 8, 12, 18, 25, 35, 42, 65]) {
      const shots = [], px = [];
      for (const glass of [true, false]) {
        st.explore = { open: Array(16).fill(0), only: [] };
        st.draw({ ...vp.defaultCarLook(), glass }, 1920, 1080);
        const cam = st.camera, M = st.turned.matrixWorld, p = cam.position.clone(), a = 0.75;
        cam.clearViewOffset?.();
        cam.position.copy(p.set(Math.cos(a) * d, 1.65, -Math.sin(a) * d).applyMatrix4(M)); cam.up.set(0, 1, 0);
        cam.lookAt(p.set(0.2, 1.0, 0).applyMatrix4(M));
        const f0 = cam.fov; cam.fov = FOV; cam.near = 0.05; cam.far = 200; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        st.renderer.render(st.scene, cam); cam.fov = f0;
        // (a square about the car, 4.4 m wide where it stands, at the screen's own pixels)
        const half = Math.min(540, Math.max(16, Math.round((2.4 / (d * Math.tan(FOV * Math.PI / 360))) * 540)));
        const k = document.createElement('canvas'); k.width = half * 2; k.height = Math.round(half * 1.25);
        const g = k.getContext('2d', { willReadFrequently: true });
        g.drawImage(st.canvas, 960 - half, 540 - Math.round(half * 0.72), k.width, k.height, 0, 0, k.width, k.height);
        px.push(g.getImageData(0, 0, k.width, k.height).data);
        shots.push(k.toDataURL('image/png'));
      }
      let diff = 0, sum = 0;
      for (let i = 0; i < px[0].length; i += 4) { const e = Math.max(Math.abs(px[0][i] - px[1][i]), Math.abs(px[0][i + 1] - px[1][i + 1]), Math.abs(px[0][i + 2] - px[1][i + 2])); if (e > 12) { diff++; sum += e; } }
      res.push({ d, shots, diff, mean: diff ? sum / diff : 0, all: px[0].length / 4 });
    }
    return res;
  }, [name, FOV]);
  for (const r of got ?? []) {
    for (const [i, s] of r.shots.entries()) await writeFile(join(out, `${name}-${r.d}-${i ? 'dark' : 'cabin'}.png`), Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'));
    console.log(`${r.d} m: ${r.diff} pixels differ by more than 12 of 255 (mean ${r.mean.toFixed(0)}), crop ${r.all}`);
  }
} finally { await browser.close(); }
