// Terrain meshes for M0 (M3 replaces them with the clipmap / chunked A/B and splatted materials).
// Detail: one vertex every `stride` heightmap samples over the detail domain, with a skirt hiding the seam to the ring.
// Ring:   125 m grid over +-40 km with a hole exactly matching the detail domain.
import type { Bounds } from '../geo/frame';
import type { TerrainMeshData } from '../workers/protocol';
import type { TerrainSampler } from './terrainSampler';

const SKIRT = 25;

export function buildDetailMesh(s: TerrainSampler, stride: number): TerrainMeshData {
  const g = s.t.detail;
  const [x0, y0, x1, y1] = g.bounds;
  const step = g.res * stride;
  const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step);
  const W = nx + 1, H = ny + 1;
  const border = 2 * (nx + ny);
  const nv = W * H + border * 2;
  const positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3), uvs = new Float32Array(nv * 2);
  const hs = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    const y = Math.max(y0, y1 - j * step);
    for (let i = 0; i < W; i++) {
      const x = Math.min(x1, x0 + i * step);
      hs[j * W + i] = s.sample(g, x, y);
    }
  }
  for (let j = 0; j < H; j++) {
    const y = Math.max(y0, y1 - j * step);
    for (let i = 0; i < W; i++) {
      const x = Math.min(x1, x0 + i * step);
      const v = j * W + i;
      positions[v * 3] = x; positions[v * 3 + 1] = hs[v]; positions[v * 3 + 2] = -y;
      uvs[v * 2] = (x - x0) / (x1 - x0); uvs[v * 2 + 1] = (y1 - y) / (y1 - y0);
      // normal from central differences: n = (-dh/dx, 1, dh/dy) in three.js axes (Z = -y)
      const hl = hs[j * W + Math.max(i - 1, 0)], hr = hs[j * W + Math.min(i + 1, W - 1)];
      const hn = hs[Math.max(j - 1, 0) * W + i], hsd = hs[Math.min(j + 1, H - 1) * W + i];
      const dx = (hr - hl) / (step * (Math.min(i + 1, W - 1) - Math.max(i - 1, 0)));
      const dy = (hn - hsd) / (step * (Math.min(j + 1, H - 1) - Math.max(j - 1, 0)));
      const l = Math.hypot(dx, 1, dy);
      normals[v * 3] = -dx / l; normals[v * 3 + 1] = 1 / l; normals[v * 3 + 2] = dy / l;
    }
  }
  const indices = new Uint32Array(nx * ny * 6 + border * 12);
  let ii = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const tl = j * W + i, tr = tl + 1, bl = tl + W, br = bl + 1;
      indices[ii++] = tl; indices[ii++] = bl; indices[ii++] = tr;
      indices[ii++] = tr; indices[ii++] = bl; indices[ii++] = br;
    }
  }
  // skirt: walk the border, duplicate each vertex SKIRT metres lower, two-sided quads
  const loop: number[] = [];
  for (let i = 0; i < nx; i++) loop.push(i);
  for (let j = 0; j < ny; j++) loop.push(j * W + nx);
  for (let i = nx; i > 0; i--) loop.push(ny * W + i);
  for (let j = ny; j > 0; j--) loop.push(j * W);
  let v = W * H;
  const top: number[] = [], bot: number[] = [];
  for (const k of loop) {
    for (let c = 0; c < 3; c++) positions[v * 3 + c] = positions[k * 3 + c];
    positions[v * 3 + 1] -= SKIRT;
    normals[v * 3 + 1] = 1; uvs[v * 2] = uvs[k * 2]; uvs[v * 2 + 1] = uvs[k * 2 + 1];
    top.push(k); bot.push(v); v++;
  }
  for (let k = 0; k < loop.length; k++) {
    const a = top[k], b = top[(k + 1) % loop.length], c = bot[k], d = bot[(k + 1) % loop.length];
    indices[ii++] = a; indices[ii++] = c; indices[ii++] = b; indices[ii++] = b; indices[ii++] = c; indices[ii++] = d;
    indices[ii++] = a; indices[ii++] = b; indices[ii++] = c; indices[ii++] = b; indices[ii++] = d; indices[ii++] = c;
  }
  return { positions: positions.subarray(0, v * 3).slice(), normals: normals.subarray(0, v * 3).slice(),
    uvs: uvs.subarray(0, v * 2).slice(), indices: indices.subarray(0, ii).slice() };
}

export function buildRingMesh(s: TerrainSampler, stride: number): TerrainMeshData {
  const g = s.t.ring;
  const [x0, y0, x1, y1] = g.bounds;
  const d: Bounds = s.t.detail.bounds;
  const step = g.res * stride;
  const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step);
  const W = nx + 1, H = ny + 1;
  const positions = new Float32Array(W * H * 3), normals = new Float32Array(W * H * 3), uvs = new Float32Array(W * H * 2);
  const hs = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) hs[j * W + i] = s.heightAt(x0 + i * step, y1 - j * step);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const x = x0 + i * step, y = y1 - j * step, v = j * W + i;
      positions[v * 3] = x; positions[v * 3 + 1] = hs[v]; positions[v * 3 + 2] = -y;
      uvs[v * 2] = (x - x0) / (x1 - x0); uvs[v * 2 + 1] = (y1 - y) / (y1 - y0);
      const hl = hs[j * W + Math.max(i - 1, 0)], hr = hs[j * W + Math.min(i + 1, W - 1)];
      const hn = hs[Math.max(j - 1, 0) * W + i], hsd = hs[Math.min(j + 1, H - 1) * W + i];
      const dx = (hr - hl) / (2 * step), dy = (hn - hsd) / (2 * step);
      const l = Math.hypot(dx, 1, dy);
      normals[v * 3] = -dx / l; normals[v * 3 + 1] = 1 / l; normals[v * 3 + 2] = dy / l;
    }
  }
  const indices = new Uint32Array(nx * ny * 6);
  let ii = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const cx0 = x0 + i * step, cx1 = cx0 + step, cy1 = y1 - j * step, cy0 = cy1 - step;
      if (cx0 >= d[0] && cx1 <= d[2] && cy0 >= d[1] && cy1 <= d[3]) continue;   // hole for the detail mesh
      const tl = j * W + i, tr = tl + 1, bl = tl + W, br = bl + 1;
      indices[ii++] = tl; indices[ii++] = bl; indices[ii++] = tr;
      indices[ii++] = tr; indices[ii++] = bl; indices[ii++] = br;
    }
  }
  return { positions, normals, uvs, indices: indices.slice(0, ii) };
}
