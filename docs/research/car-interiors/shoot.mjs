// Vehicles' insides as the game draws them today, for the research page: the near level in the editor's own stage
// (src/editor/vehiclePreview.ts, the game's programs and pack), the camera put inside and at each opened panel.
//   node docs/research/car-interiors/shoot.mjs [--base=http://127.0.0.1:5271/] [--out=<dir>] [--cars=a,b] [--views=dash,door]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../../../tools/lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : '1']; }));
const base = args.base ?? 'http://127.0.0.1:5271/', out = args.out ?? join(ROOT, 'docs/screens/look/interiors');
const W = 960, H = 600;
await mkdir(out, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console:', m.text().slice(0, 300)); });
  await page.goto(`${base}credits.html`);
  await page.evaluate(async ([w, h]) => {
    const vp = await import('/src/editor/vehiclePreview.ts');
    const c = document.createElement('canvas'); c.width = w; c.height = h; document.body.replaceChildren(c);
    const st = new vp.VehicleStage(c, '/data/v1/npc/');
    await st.ready();
    st.packedView = true;
    Object.assign(window, { st, vp, list: await vp.vehicleList('/data/v1/npc/'), meta: await (await fetch('/data/v1/npc/vehicles.json')).json() });
  }, [W, H]);
  const names = args.cars ? args.cars.split(',') : ['sedan', 'hatch', 'suv', 'pickup', 'trotro', 'truck', 'bus'];
  for (const name of names) {
    const views = (args.views ?? 'dash,rear,door,roof,boot,bonnet').split(',');
    const got = await page.evaluate(async ([name, views, w, h]) => {
      const { st, vp, list, meta } = window, car = list.find((x) => x.name === name), rec = meta.models.find((x) => x.name === name);
      if (!car || !rec) return null;
      await st.load(car.slot, 0);
      if (!st.pick(car.slot, 0)) return null;
      st.renderer.setClearColor(0xb9c0c6, 1);
      const [fx, bx, , , belt, roof, hw] = rec.cabin.box, [sx, sy, sz] = rec.cabin.seat, L = rec.len / 2, out = {};
      // (the car's frame: X forward, Y up, Z its right; place, looked at, field of view, what is open: src/npc/layout.ts
      // PANEL_AT's order, doors 0-3, windows 4-7, bonnet 8-9, boot 10-11, bumpers 12-15)
      const V = {
        dash: [[sx - 0.62, sy + 0.62, 0.02], [sx + 0.9, sy + 0.18, 0], 78, []],
        rear: [[fx - 0.25, Math.min(roof - 0.12, sy + 0.72), 0], [Math.max(bx, fx - 4), sy, 0], 84, []],
        roof: [[sx - 0.35, sy + 0.2, 0], [sx + 0.35, roof + 0.25, 0], 95, []],
        door: [[sx - 1.15, sy + 0.85, sz - 1.35], [sx + 0.45, sy + 0.05, sz - 0.25], 58, [0]],
        boot: [[-L - 1.35, sy + 0.95, 0.45], [-L + 0.45, sy, 0], 52, [10, 11]],
        bonnet: [[L + 0.95, sy + 1.05, -0.55], [L - 0.75, sy + 0.05, 0], 52, [8, 9]],
      };
      const look = { ...vp.defaultCarLook(), glass: true };
      for (const v of views) {
        const [at, to, fov, open] = V[v];
        st.explore = { open: Array.from({ length: 16 }, (_, k) => +open.includes(k)), only: [] };
        st.draw(look, w, h);
        st.pane.visible = false;
        const cam = st.camera, M = st.turned.matrixWorld, p = cam.position.clone();
        cam.clearViewOffset?.();
        cam.position.copy(p.set(...at).applyMatrix4(M)); cam.up.set(0, 1, v === 'roof' ? 0.001 : 0);
        cam.lookAt(p.set(...to).applyMatrix4(M));
        const f0 = cam.fov; cam.fov = fov; cam.near = 0.02; cam.far = 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        st.renderer.render(st.scene, cam);
        out[v] = st.canvas.toDataURL('image/jpeg', 0.88);
        cam.fov = f0; cam.up.set(0, 1, 0);
      }
      return out;
    }, [name, views, W, H]);
    if (!got) { console.log(name, 'not in the pack'); continue; }
    for (const [v, d] of Object.entries(got)) await writeFile(join(out, `${name}-${v}.jpg`), Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'));
    console.log(name, Object.keys(got).join(' '));
  }
} finally { await browser.close(); }
