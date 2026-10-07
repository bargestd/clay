// TypeScript twin of wasm/accra-gen Extruder::extrude (M0 A/B): same steps, same order, so the comparison measures
// the runtime rather than the algorithm. Walls with metre-space UVs + earcut roofs with courtyards; no colours.
import earcut from 'earcut';
import type { TerrainSampler } from './terrainSampler';

export interface KernelOut { positions: Float32Array; uvs: Float32Array; indices: Uint32Array; vertexCount: number; indexCount: number }

export function extrudeTs(rings: Uint8Array, ringLen: Uint16Array, verts: Int32Array, heightsDm: Uint16Array, ox: number, oy: number,
  quant: number, terrain: TerrainSampler): KernelOut {
  let nv = 0, ni = 0;
  for (let r = 0, b = 0; b < rings.length; b++) {
    let tot = 0;
    for (let k = 0; k < rings[b]; k++, r++) { nv += 2 * (ringLen[r] + 1); ni += 6 * ringLen[r]; tot += ringLen[r]; }
    nv += tot; ni += 3 * (tot + 2 * rings[b]);
  }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let pv = 0, ii = 0;
  const ring: number[] = [];
  const flat: number[] = [];
  const holes: number[] = [];
  let r = 0, v = 0;
  for (let b = 0; b < rings.length; b++) {
    const nr = rings[b];
    const h = Math.max(heightsDm[b] / 10, 2.5);
    const n0 = ringLen[r];
    ring.length = 0;
    let sx = 0, sy = 0;
    for (let k = 0; k < n0; k++) {
      const x = ox + verts[(v + k) * 2] * quant, y = oy + verts[(v + k) * 2 + 1] * quant;
      ring.push(x, y); sx += x; sy += y;
    }
    let a2 = 0;
    for (let k = 0; k < n0; k++) { const k2 = (k + 1) % n0; a2 += ring[2 * k] * ring[2 * k2 + 1] - ring[2 * k2] * ring[2 * k + 1]; }
    if (a2 < 0) reverse(ring, n0);
    const cx = sx / n0, cy = sy / n0;
    const g = terrain.heightAt(cx, cy);
    let gmin = g;
    for (let k = 0; k < n0; k++) gmin = Math.min(gmin, terrain.heightAt(ring[2 * k], ring[2 * k + 1]));
    const yt = g + h, yb = gmin - 0.6;
    let vv = v;
    for (let rr = 0; rr < nr; rr++) {
      const n = ringLen[r + rr];
      let src = ring;
      if (rr > 0) {
        src = [];
        for (let k = 0; k < n; k++) src.push(ox + verts[(vv + k) * 2] * quant, oy + verts[(vv + k) * 2 + 1] * quant);
        let a = 0;
        for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; a += src[2 * k] * src[2 * k2 + 1] - src[2 * k2] * src[2 * k + 1]; }
        if (a > 0) reverse(src, n);
      }
      const w0 = pv;
      let u = 0;
      for (let k = 0; k <= n; k++) {
        const kk = k % n;
        if (k > 0) { const pk = k - 1; u += Math.hypot(src[2 * kk] - src[2 * pk], src[2 * kk + 1] - src[2 * pk + 1]); }
        const x = src[2 * kk], y = src[2 * kk + 1];
        pos[pv * 3] = x; pos[pv * 3 + 1] = yb; pos[pv * 3 + 2] = -y; uv[pv * 2] = u; uv[pv * 2 + 1] = yb - g; pv++;
        pos[pv * 3] = x; pos[pv * 3 + 1] = yt; pos[pv * 3 + 2] = -y; uv[pv * 2] = u; uv[pv * 2 + 1] = yt - g; pv++;
      }
      for (let k = 0; k < n; k++) {
        const b0 = w0 + 2 * k;
        idx[ii++] = b0; idx[ii++] = b0 + 2; idx[ii++] = b0 + 3; idx[ii++] = b0; idx[ii++] = b0 + 3; idx[ii++] = b0 + 1;
      }
      vv += n;
    }
    flat.length = 0; holes.length = 0;
    const base = pv;
    for (let k = 0; k < n0; k++) {
      const x = ring[2 * k], y = ring[2 * k + 1];
      flat.push(x, y);
      pos[pv * 3] = x; pos[pv * 3 + 1] = yt; pos[pv * 3 + 2] = -y; uv[pv * 2] = 0; uv[pv * 2 + 1] = yt - g; pv++;
    }
    let hv = v + n0;
    for (let rr = 1; rr < nr; rr++) {
      holes.push(flat.length / 2);
      const n = ringLen[r + rr];
      for (let k = 0; k < n; k++) {
        const x = ox + verts[(hv + k) * 2] * quant, y = oy + verts[(hv + k) * 2 + 1] * quant;
        flat.push(x, y);
        pos[pv * 3] = x; pos[pv * 3 + 1] = yt; pos[pv * 3 + 2] = -y; uv[pv * 2] = 0; uv[pv * 2 + 1] = yt - g; pv++;
      }
      hv += n;
    }
    const tris = earcut(flat, holes.length ? holes : undefined);
    for (let t = 0; t < tris.length; t += 3) {
      const a = base + tris[t], bb = base + tris[t + 1], c = base + tris[t + 2];
      const ax = pos[a * 3], az = pos[a * 3 + 2];
      const cyv = (pos[bb * 3 + 2] - az) * (pos[c * 3] - ax) - (pos[bb * 3] - ax) * (pos[c * 3 + 2] - az);
      if (cyv >= 0) { idx[ii++] = a; idx[ii++] = bb; idx[ii++] = c; } else { idx[ii++] = a; idx[ii++] = c; idx[ii++] = bb; }
    }
    for (let rr = 0; rr < nr; rr++) v += ringLen[r + rr];
    r += nr;
  }
  return { positions: pos, uvs: uv, indices: idx, vertexCount: pv, indexCount: ii };
}

function reverse(a: number[], n: number): void {
  for (let k = 0; k < n >> 1; k++) {
    const o = n - 1 - k;
    const tx = a[2 * k], ty = a[2 * k + 1];
    a[2 * k] = a[2 * o]; a[2 * k + 1] = a[2 * o + 1]; a[2 * o] = tx; a[2 * o + 1] = ty;
  }
}
