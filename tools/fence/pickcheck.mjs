// The editor's wall and fence picks in Rust (wasm/accra-turf walls.rs) against the TypeScript they replaced (19 Dec 2026,
// kept here word for word): random lines with gaps, the city's own drawn walls, and a mast's fence as its size changes.
//   node tools/fence/pickcheck.mjs
import { readFileSync } from 'node:fs';
import * as T from '../../src/wasm/turf/accra_turf.js';

T.initSync({ module: readFileSync(new URL('../../src/wasm/turf/accra_turf_bg.wasm', import.meta.url)) });
function distToRuns(x, y, flat, gaps) {
  let d = Infinity;
  for (let i = 0, k = 0; i + 3 < flat.length; i += 2, k++) {
    if (gaps?.includes(k)) continue;
    const ax = flat[i], ay = flat[i + 1], ex = flat[i + 2] - ax, ey = flat[i + 3] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}
/** (o and d as three.js has them: x, up, -north) */
function fenceRay(o, d, q, gaps, h, heightAt) {
  let near = Infinity;
  for (let i = 0; i + 1 < q.length; i++) {
    if (gaps.includes(i)) continue;
    const [ax, ay] = q[i], ex = q[i + 1][0] - ax, ey = q[i + 1][1] - ay, det = ex * -d.z - ey * d.x;
    if (Math.abs(det) < 1e-9) continue;
    const rx = o.x - ax, ry = -o.z - ay, at = (ey * rx - ex * ry) / det, u = (-d.z * rx - d.x * ry) / det;
    if (at < 0 || at >= near || u < 0 || u > 1) continue;
    const y = o.y + d.y * at - heightAt(ax + ex * u, ay + ey * u);
    if (y > -0.1 && y < h + 0.05) near = at;
  }
  return near;
}
const ring = (h) => [[-h, -h], [-h, h], [h, h], [h, -h], [-h, -h]];
function refit(q, x, y, turn, h0, h1) {
  const was = ring(h0), c = Math.cos(turn), s = Math.sin(turn);
  if (q.length !== was.length || q.some(([u, v], i) => Math.hypot(x + u * c - v * s - was[i][0], y + u * s + v * c - was[i][1]) > 0.04)) return [];
  return ring(h1).flatMap(([a, b]) => { const dx = a - x, dy = b - y; return [+(dx * c + dy * s).toFixed(3), +(-dx * s + dy * c).toFixed(3)]; });
}

let seed = 11, bad = 0, n = 0, hit = 0, gone = 0;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const same = (a, b, what) => { n++; if (!Object.is(a, b) && a !== b && bad++ < 10) console.log(`  ${what}: ${a} / ${b}`); };
const heightAt = (x, y) => 20 + 3 * Math.sin(x / 37) + 2 * Math.cos(y / 23);
const pack = (w) => { const pts = [], at = [0], broken = []; for (const r of w) { for (const k of r.gaps) broken.push(pts.length / 2 + k); pts.push(...r.q.flat()); at.push(pts.length); } return [Float64Array.from(pts), Uint32Array.from(at), Uint32Array.from(broken)]; };
const made = Array.from({ length: 300 }, () => { let x = 200 * rnd(), y = 200 * rnd(); const q = Array.from({ length: 1 + Math.floor(6 * rnd()) }, () => [+(x += 30 * (rnd() - 0.5)).toFixed(2), +(y += 30 * (rnd() - 0.5)).toFixed(2)]); return { q, h: 1 + 2 * rnd(), gaps: q.length > 2 && rnd() < 0.3 ? [1] : [] }; });
const blocks = Object.values(JSON.parse(readFileSync(new URL('../../public/edits/world.json', import.meta.url), 'utf8')).blocks);
const own = blocks.flatMap((b) => b.walls?.added ?? []).map((w) => ({ q: w.pts, h: w.h, gaps: w.gaps ?? [] }));
for (const [name, set] of [['made-up', made], ['drawn in the city', own]]) {
  const p = pack(set);
  for (let k = 0; k < 4000; k++) {
    const w = set[Math.floor(rnd() * set.length)], c = w.q[Math.floor(rnd() * w.q.length)], x = c[0] + 8 * (rnd() - 0.5), y = c[1] + 8 * (rnd() - 0.5);
    T.line_dists(x, y, ...p).forEach((d, i) => same(distToRuns(x, y, set[i].q.flat(), set[i].gaps), d, `${name} distance`));
    const a = 7 * rnd(), r = 3 + 40 * rnd(), o = { x: x + r * Math.cos(a), z: -(y + r * Math.sin(a)), y: heightAt(x, y) + 1 + 12 * rnd() }, l = [x - o.x, heightAt(x, y) + 1 - o.y, -y - o.z], m = Math.hypot(...l), d = { x: l[0] / m, y: l[1] / m, z: l[2] / m };
    // (the first fence hit, and how far along the ray, as each side takes it)
    let was = null; set.forEach((f, i) => { const at = fenceRay(o, d, f.q, f.gaps, f.h, heightAt); if (at < 2000 && (!was || at < was[1])) was = [i, at]; });
    const h = T.line_rays(Float64Array.of(o.x, -o.z, o.y), Float64Array.of(d.x, -d.z, d.y), ...p, 2000); let now = null;
    for (let i = 0; i < h.length && !now; i += 4) { const up = o.y + d.y * h[i] - heightAt(h[i + 2], h[i + 3]); if (up > -0.1 && up < set[h[i + 1]].h + 0.05) now = [h[i + 1], h[i]]; }
    if (was) hit++;
    same(was?.[0], now?.[0], `${name} ray, which`); same(was?.[1], now?.[1], `${name} ray, where`);
  }
}
for (let k = 0; k < 20000; k++) {
  const h0 = 2 + 4 * rnd(), h1 = 2 + 4 * rnd(), x = 6 * (rnd() - 0.5), y = 6 * (rnd() - 0.5), t = 7 * rnd(), c = Math.cos(t), s = Math.sin(t), e = rnd() < 0.2 ? 0.1 : 0.02;
  const q = ring(h0).map(([a, b]) => [+((a - x) * c + (b - y) * s + e * (rnd() - 0.5)).toFixed(3), +(-(a - x) * s + (b - y) * c + e * (rnd() - 0.5)).toFixed(3)]);
  const a = refit(q, x, y, t, h0, h1), b = T.mast_refit(Float64Array.from(q.flat()), x, y, t, h0, h1);
  if (!a.length) gone++;
  same(a.length, b.length, 'refit, stands'); a.forEach((v, i) => same(v, b[i], 'refit'));
}
console.log(`${n} values (${hit} rays hit a fence, ${gone} refits left alone): ${bad ? `${bad} differ` : 'every one the same'}`);
const p = pack(own), med = (f) => { const t = []; for (let i = 0; i < 60; i++) { const t0 = performance.now(); for (let k = 0; k < 200; k++) f(); if (i >= 20) t.push((performance.now() - t0) / 200); } return t.sort((a, b) => a - b)[20]; };
console.log(`a click over the ${own.length} drawn walls: TypeScript ${(1000 * med(() => own.map((w) => distToRuns(50, 50, w.q.flat(), w.gaps)))).toFixed(0)} µs, Rust ${(1000 * med(() => T.line_dists(50, 50, ...pack(own)))).toFixed(0)} µs (its points packed), ${(1000 * med(() => T.line_dists(50, 50, ...p))).toFixed(0)} µs alone`);
if (bad) process.exitCode = 1;
