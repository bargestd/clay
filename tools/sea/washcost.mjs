// node tools/sea/washcost.mjs <built module's folder> [another …] [--fps=60] [--dry: with the wash at rest]: what a frame of the sea's kernel (wasm/accra-sea) costs the main thread, a camera
// standing on a straight beach with the surf on; several builds of it (copies of src/wasm/sea) by turns, the median of each. The wash is nearly all of it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const dry = process.argv.includes('--dry');
const at = process.argv.slice(2).filter((a) => !a.startsWith('--')), fps = Number(process.argv.find((a) => a.startsWith('--fps='))?.slice(6)) || 60;
const persp = (() => { const f = 1 / Math.tan(0.45), n = 0.1, r = 1e5; return [f / 1.78, 0, 0, 0, 0, f, 0, 0, 0, 0, -(r + n) / (r - n), -1, 0, 0, (-2 * r * n) / (r - n), 0]; })();
const one = async (dir) => {
  const m = await import(pathToFileURL(resolve(dir, 'accra_sea.js')).href), w = m.initSync({ module: readFileSync(resolve(dir, 'accra_sea_bg.wasm')) });
  const sea = new m.Sea(new m.SeaNoise(4), 512, 0.8, 96);
  sea.surf_on(1);
  const [W, H, res] = [400, 18, 10], rows = new Int32Array(H * 4), t = new Float32Array(W * H * 4);
  for (let j = 0; j < H; j++) { rows.set([0, W, j * W * 4, 0], j * 4); for (let i = 0; i < W; i++) t[(j * W + i) * 4] = 90 - (j + 0.5) * 10; }
  sea.set_coast(-2000, 80, res, W, H, rows, W * H);
  sea.coast_texels(t);
  sea.surf_beach(new Float64Array(0));
  sea.lod_indices();
  let warm = false;
  const input = () => new Float64Array(w.memory.buffer, sea.in_ptr(), 112);
  const frame = (dt) => {
    const i = input();
    i.set([dt, dt, 1 - Math.exp(-dt), 40, 0, 2, -8, 0, 0, 400, 170, 0.8, 0, 0, -6, 5]);
    if (dry && warm) i[9] = 0;
    i.set(persp, 16); i[16 + 13] = -2 * persp[5]; i[16 + 14] += 0; i[101] = -6; i[103] = 1; i[110] = 1000; i[111] = 12;
    sea.frame();
  };
  for (let k = 0; k < 600; k++) frame(1 / 60);
  warm = true;
  return { dir, frame, sea, w, times: [] };
};
const all = [];
for (const d of at) all.push(await one(d));
for (let round = 0; round < 15; round++) for (const a of all) { const t = performance.now(); for (let k = 0; k < 120; k++) a.frame(1 / fps); a.times.push((performance.now() - t) / 120); }
for (const a of all) { a.times.sort((p, q) => p - q); const o = new Float64Array(a.w.memory.buffer, a.sea.out_ptr(), 32); console.log(`${a.dir}: ${(a.times[7] * 1000).toFixed(0)} us a frame (film ${o[0]}, pieces ${o[30]})`); }
