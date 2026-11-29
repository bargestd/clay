/**
 * Bakes the character head from a glTF binary into the runtime assets:
 *
 *   public/assets/head.bin      the rendered head: the mesh, smoothed with two levels of Loop
 *                               subdivision, its holes closed and eyeballs set in the sockets
 *   public/assets/scalp.bin     a coarser patch of the same surface covering where hair can grow,
 *                               drawn by the fur shells
 *   public/assets/head_sdf.bin  the head's signed distance on a 3 mm grid, which hair collides with
 *
 * The head is fitted (uniform scale and translation) to the reference cranium the hairstyles
 * were designed on, so styles, the hairline and the crown land in the same places. The mesh
 * must be upright (+Y up) and face +Z after its node transforms, as glTF specifies.
 *
 *   npx tsx scripts/bake-head.ts [head.glb]     (default: assets-src/male_head.glb)
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { encodeHeadAsset } from '../src/head/headAsset';
import { craniumSdf } from '../src/head/headSdf';
import { scalpPoint } from '../src/head/scalp';
import { encodeSdfGrid, SdfGrid } from '../src/head/sdfGrid';
import { readGlb } from './lib/glb';
import {
  append, bakeSdfGrid, boundaryLoops, capHoles, crop, loopCentre, loopLimit, loopSubdivide,
  sdfAmbientOcclusion, sphere, transform, vertexNormals, weld, type TriMesh,
} from './lib/mesh';

const source = process.argv[2] ? pathToFileURL(resolve(process.argv[2])) : new URL('../assets-src/male_head.glb', import.meta.url);
const out = (name: string) => new URL(`../public/assets/${name}`, import.meta.url);
const t0 = performance.now();

// 1. Weld (UV seams split vertices) and close the holes: eyes, mouth, nostrils, neck.
//    Each cap is a fan to a centre pushed into the head, so the eye sockets and mouth
//    read as recesses; the largest hole (the cut of the neck) is closed flat.
const raw = weld(readGlb(source));
const rawNormals = vertexNormals(raw);
const loops = boundaryLoops(raw);
const largest = loops.reduce((a, b) => (b.length > a.length ? b : a), loops[0] ?? []);
const closed = capHoles(raw, (loop) => {
  const c = loopCentre(raw, loop);
  if (loop === largest) return c;
  let radius = 0;
  const n = [0, 0, 0];
  for (const v of loop) {
    radius += Math.hypot(raw.positions[v * 3] - c[0], raw.positions[v * 3 + 1] - c[1], raw.positions[v * 3 + 2] - c[2]) / loop.length;
    for (let a = 0; a < 3; a++) n[a] += rawNormals[v * 3 + a];
  }
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  return [c[0] - (n[0] / l) * radius, c[1] - (n[1] / l) * radius, c[2] - (n[2] / l) * radius];
});

// 2. Smooth: two levels of Loop subdivision, then onto the limit surface. The scalp patch
//    is the first level on the same limit surface, so shells sit exactly on the skin.
const level1 = loopSubdivide(closed);
const smooth = loopLimit(loopSubdivide(level1));
const coarse = loopLimit(level1);

// 3. Fit to the reference cranium: first on the top of the head, then on the scalp.
function nelderMead(f: (q: number[]) => number, x0: number[], step: number[], iterations = 600): number[] {
  const n = x0.length;
  let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[i] : 0)))];
  let values = simplex.map(f);
  for (let it = 0; it < iterations; it++) {
    const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map((a) => a[1]);
    simplex = order.map((i) => simplex[i]);
    values = order.map((i) => values[i]);
    const centre = x0.map((_, j) => simplex.slice(0, n).reduce((s, p) => s + p[j], 0) / n);
    const at = (t: number) => centre.map((c, j) => c + t * (c - simplex[n][j]));
    const xr = at(1), fr = f(xr);
    if (fr < values[0]) {
      const xe = at(2), fe = f(xe);
      [simplex[n], values[n]] = fe < fr ? [xe, fe] : [xr, fr];
    } else if (fr < values[n - 1]) {
      [simplex[n], values[n]] = [xr, fr];
    } else {
      const xc = at(-0.5), fc = f(xc);
      if (fc < values[n]) [simplex[n], values[n]] = [xc, fc];
      else for (let i = 1; i <= n; i++) {
        simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
        values[i] = f(simplex[i]);
      }
    }
  }
  return simplex[0];
}

const P = smooth.positions;
const count = P.length / 3;
const bounds = (m: TriMesh) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], m.positions[i]);
    max[i % 3] = Math.max(max[i % 3], m.positions[i]);
  }
  return { min, max };
};
const rawBounds = bounds(smooth);
const centreX = (rawBounds.min[0] + rawBounds.max[0]) / 2;
// The top of the head: everything within 30% of the model's depth from the top.
let selected: number[] = [];
const depth = rawBounds.max[2] - rawBounds.min[2];
for (let v = 0; v < count; v++) if (P[v * 3 + 1] > rawBounds.max[1] - 0.3 * depth) selected.push(v);
const error = ([s, ty, tz]: number[]) => {
  let e = 0;
  for (let i = 0; i < selected.length; i += Math.max(1, selected.length >> 11)) {
    const v = selected[i];
    const d = craniumSdf(s * (P[v * 3] - centreX), s * P[v * 3 + 1] + ty, s * P[v * 3 + 2] + tz);
    e += d * d;
  }
  return e;
};
// Initial guess: the reference cranium is 0.196 m deep; put the top of the head at y = 0.102.
const s0 = 0.196 / depth;
let fit = nelderMead(error, [s0, 0.102 - s0 * rawBounds.max[1], -s0 * (rawBounds.min[2] + rawBounds.max[2]) / 2], [s0 * 0.1, 0.01, 0.01]);
for (let pass = 0; pass < 2; pass++) {
  const [s, ty, tz] = fit;
  selected = [];
  for (let v = 0; v < count; v++) {
    // Scalp well above the hairline, and above the ears (whose placement is tuned per head).
    const y = s * P[v * 3 + 1] + ty;
    if (y > 0.005 && scalpPoint(s * (P[v * 3] - centreX), y, s * P[v * 3 + 2] + tz).aboveHairline > 0.01) selected.push(v);
  }
  fit = nelderMead(error, fit, [fit[0] * 0.03, 0.004, 0.004]);
}
const [scale, ty, tz] = fit;
const place = (x: number, y: number, z: number): [number, number, number] => [scale * (x - centreX), scale * y + ty, scale * z + tz];
const head = transform(smooth, place);
const patch = transform(coarse, place);
const closedFit = transform(closed, place);
let rms = 0;
for (const v of selected) rms += craniumSdf(head.positions[v * 3], head.positions[v * 3 + 1], head.positions[v * 3 + 2]) ** 2;
console.log(`fit: scale ${scale.toFixed(5)}, offset (${(-scale * centreX).toFixed(4)}, ${ty.toFixed(4)}, ${tz.toFixed(4)}), ` +
  `${selected.length} scalp vertices within ${(Math.sqrt(rms / selected.length) * 1000).toFixed(1)} mm RMS of the reference cranium`);

// 4. Signed distance grid of the closed head (hair collision).
const hb = bounds(head);
const gridMin: [number, number, number] = [hb.min[0] - 0.035, Math.max(hb.min[1], -0.24), hb.min[2] - 0.06];
const gridMax: [number, number, number] = [hb.max[0] + 0.035, hb.max[1] + 0.07, hb.max[2] + 0.02];
const baked = bakeSdfGrid(head, gridMin, gridMax, 0.003);
const grid = new SdfGrid(baked.min, baked.cell, baked.dims, baked.values);
const sdfBytes = encodeSdfGrid(grid);
writeFileSync(out('head_sdf.bin'), new Uint8Array(sdfBytes));
console.log(`head_sdf.bin: ${baked.dims.join('×')} at ${baked.cell * 1000} mm, ${(sdfBytes.byteLength / 1024).toFixed(0)} KiB`);

// 5. Eyeballs, set into the eye openings of the original mesh.
let render = head;
// The holes' vertices keep their indices in the closed mesh (caps only append centres).
for (const loop of loops) {
  const c = loopCentre(closedFit, loop);
  if (loop === largest || Math.abs(c[0]) < 0.02 || c[1] < -0.04 || c[2] < 0) continue;
  // An eye is ~12 mm in radius; slide it back until the rim of the opening sits on it.
  const rim = loop.reduce((s, v) => s + Math.hypot(closedFit.positions[v * 3] - c[0], closedFit.positions[v * 3 + 1] - c[1]), 0) / loop.length;
  const r = Math.max(0.0118, rim * 1.1);
  let best = 0, bestErr = Infinity;
  for (let back = 0; back < 0.03; back += 0.0001) {
    let e = 0;
    for (const v of loop) {
      const d = Math.hypot(closedFit.positions[v * 3] - c[0], closedFit.positions[v * 3 + 1] - c[1], closedFit.positions[v * 3 + 2] - (c[2] - back));
      e += (d - r) ** 2;
    }
    if (e < bestErr) [best, bestErr] = [back, e];
  }
  render = append(render, sphere([c[0], c[1], c[2] - best + 0.0006], r));
}

function write(name: string, mesh: TriMesh, normals: Float32Array, ao: Float32Array) {
  const vc = mesh.positions.length / 3;
  const indices = vc < 65536 ? new Uint16Array(mesh.indices) : mesh.indices;
  const buf = encodeHeadAsset({ positions: mesh.positions, normals, ao, indices });
  writeFileSync(out(name), new Uint8Array(buf));
  console.log(`${name}: ${vc} vertices, ${mesh.indices.length / 3} triangles, ${(buf.byteLength / 1024).toFixed(0)} KiB`);
}

const renderNormals = vertexNormals(render);
const sample = (x: number, y: number, z: number) => grid.sample(x, y, z);
write('head.bin', render, renderNormals, sdfAmbientOcclusion(sample, render.positions, renderNormals));

// 6. Scalp patch: wherever hair could grow, with a margin below the hairline.
const patchNormals = vertexNormals(patch);
const scalp = crop(patch, (v) => {
  const p = patch.positions;
  return scalpPoint(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]).aboveHairline > -0.012 && p[v * 3 + 1] > -0.12;
});
const scalpNormals = new Float32Array(scalp.source.length * 3);
scalp.source.forEach((v, i) => scalpNormals.set(patchNormals.subarray(v * 3, v * 3 + 3), i * 3));
write('scalp.bin', scalp.mesh, scalpNormals, new Float32Array(scalp.source.length).fill(1));
console.log(`baked in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
