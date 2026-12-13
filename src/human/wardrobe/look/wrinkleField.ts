// A garment's squeeze, worked out for its wrinkles (wrinkles.ts says what they are): the maths alone, without three, so
// the clothes' worker works it out with each pose (runtime/worker.ts) and the page only when it poses the cloth itself
// (the live cloth, the editor's window). Moved here from wrinkles.ts as it was (9 Dec 2026).

/** a garment's triangles as fitted, for its wrinkles: each one's frame in its own plane (the inverse of its rest
 *  edges there), the map from that plane to its UVs, and its area; and its UVs' metres a unit */
export interface WrinkleRest { im: Float32Array; uvOf: Float32Array; area: Float32Array; uvScale: number }

export function wrinkleRest(pos: ArrayLike<number>, uv: ArrayLike<number>, index: ArrayLike<number>): WrinkleRest {
  const nt = index.length / 3, im = new Float32Array(4 * nt), uvOf = new Float32Array(4 * nt), area = new Float32Array(nt);
  const ratios: number[] = [];
  for (let t = 0; t < nt; t++) {
    const a = index[3 * t], b = index[3 * t + 1], c = index[3 * t + 2];
    const e1x = pos[3 * b] - pos[3 * a], e1y = pos[3 * b + 1] - pos[3 * a + 1], e1z = pos[3 * b + 2] - pos[3 * a + 2];
    const e2x = pos[3 * c] - pos[3 * a], e2y = pos[3 * c + 1] - pos[3 * a + 1], e2z = pos[3 * c + 2] - pos[3 * a + 2];
    const l1 = Math.hypot(e1x, e1y, e1z);
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, nl = Math.hypot(nx, ny, nz);
    if (l1 < 1e-7 || nl < 1e-12) continue;
    // (the plane's frame: along the first edge, and across it in the plane)
    const ax = e1x / l1, ay = e1y / l1, az = e1z / l1;
    const bx = (ny * az - nz * ay) / nl, by = (nz * ax - nx * az) / nl, bz = (nx * ay - ny * ax) / nl;
    const r2x = e2x * ax + e2y * ay + e2z * az, r2y = e2x * bx + e2y * by + e2z * bz;
    const det = l1 * r2y;
    if (Math.abs(det) < 1e-12) continue;
    // Dm = [[l1, r2x], [0, r2y]], its inverse
    const i00 = r2y / det, i01 = -r2x / det, i10 = 0, i11 = l1 / det;
    im[4 * t] = i00; im[4 * t + 1] = i01; im[4 * t + 2] = i10; im[4 * t + 3] = i11;
    const u1 = uv[2 * b] - uv[2 * a], v1 = uv[2 * b + 1] - uv[2 * a + 1], u2 = uv[2 * c] - uv[2 * a], v2 = uv[2 * c + 1] - uv[2 * a + 1];
    // G = Duv · Dm⁻¹ (the plane's directions as the UVs have them)
    uvOf[4 * t] = u1 * i00 + u2 * i10; uvOf[4 * t + 1] = u1 * i01 + u2 * i11;
    uvOf[4 * t + 2] = v1 * i00 + v2 * i10; uvOf[4 * t + 3] = v1 * i01 + v2 * i11;
    area[t] = nl / 2;
    const auv = Math.abs(u1 * v2 - u2 * v1) / 2;
    if (auv > 1e-14) ratios.push(Math.sqrt(area[t] / auv));
  }
  ratios.sort((x, y) => x - y);
  return { im, uvOf, area, uvScale: ratios.length ? ratios[ratios.length >> 1] : 1 };
}

/** each render vertex's squeeze on `pos` against the rest: (its direction as cos 2θ, sin 2θ in the UVs, times the
 *  squeeze; the squeeze, 0 to 1), into `out` (3 a vertex); the largest squeeze back */
export function wrinkleField(r: WrinkleRest, pos: ArrayLike<number>, index: ArrayLike<number>, out: Float32Array, wsum: Float32Array): number {
  out.fill(0); wsum.fill(0);
  const nt = index.length / 3, { im, uvOf, area } = r;
  let most = 0;
  for (let t = 0; t < nt; t++) {
    const A = area[t];
    if (!A) continue;
    const a = index[3 * t], b = index[3 * t + 1], c = index[3 * t + 2];
    const q1x = pos[3 * b] - pos[3 * a], q1y = pos[3 * b + 1] - pos[3 * a + 1], q1z = pos[3 * b + 2] - pos[3 * a + 2];
    const q2x = pos[3 * c] - pos[3 * a], q2y = pos[3 * c + 1] - pos[3 * a + 1], q2z = pos[3 * c + 2] - pos[3 * a + 2];
    const i00 = im[4 * t], i01 = im[4 * t + 1], i10 = im[4 * t + 2], i11 = im[4 * t + 3];
    // F = [q1 q2] · Dm⁻¹, its columns; C = FᵀF
    const f1x = q1x * i00 + q2x * i10, f1y = q1y * i00 + q2y * i10, f1z = q1z * i00 + q2z * i10;
    const f2x = q1x * i01 + q2x * i11, f2y = q1y * i01 + q2y * i11, f2z = q1z * i01 + q2z * i11;
    const c11 = f1x * f1x + f1y * f1y + f1z * f1z, c12 = f1x * f2x + f1y * f2y + f1z * f2z, c22 = f2x * f2x + f2y * f2y + f2z * f2z;
    const h = (c11 - c22) / 2, disc = Math.sqrt(h * h + c12 * c12), lo = (c11 + c22) / 2 - disc;
    const sq = 1 - Math.sqrt(Math.max(0, lo));
    let dx = 0, dy = 0, s = 0;
    if (sq > 0.002) {
      // (the least stretch's direction in the plane, then in the UVs)
      let vx: number, vy: number;
      if (Math.abs(c12) > 1e-9) { vx = c12; vy = lo - c11; } else if (c11 <= c22) { vx = 1; vy = 0; } else { vx = 0; vy = 1; }
      const ux = uvOf[4 * t] * vx + uvOf[4 * t + 1] * vy, uy = uvOf[4 * t + 2] * vx + uvOf[4 * t + 3] * vy, ul = ux * ux + uy * uy;
      s = Math.min(1, sq);
      if (ul > 1e-20) { dx = ((ux * ux - uy * uy) / ul) * s; dy = ((2 * ux * uy) / ul) * s; }
      if (s > most) most = s;
    }
    for (const v of [a, b, c]) { out[3 * v] += dx * A; out[3 * v + 1] += dy * A; out[3 * v + 2] += s * A; wsum[v] += A; }
  }
  for (let v = 0; v < wsum.length; v++) {
    const w = wsum[v];
    if (w > 0) { out[3 * v] /= w; out[3 * v + 1] /= w; out[3 * v + 2] /= w; }
  }
  return most;
}
