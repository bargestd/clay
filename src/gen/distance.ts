// Distance transforms over grids, for the workers (the water worker's shores and sheltered water, the place worker's
// water bodies and their islands).

/** Euclidean distance (in cells) from every cell to the nearest cell where `feature` is set (Felzenszwalb and
 *  Huttenlocher's two-pass transform of the squared distance); `nearest`, if given, takes that cell's index */
export function distanceTo(feature: Uint8Array, w: number, h: number, nearest?: Int32Array): Float32Array {
  const INF = 1e12, d = new Float32Array(w * h), col = nearest ? new Int32Array(w * h) : null;
  for (let i = 0; i < d.length; i++) d[i] = feature[i] ? 0 : INF;
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (len: number, at: (q: number) => number, rows: boolean) => {
    for (let q = 0; q < len; q++) f[q] = d[at(q)];
    let k = 0;
    v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++;
      v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[at(q)] = (q - v[k]) * (q - v[k]) + f[v[k]];
      // along a row the nearest feature's column; then, down a column, the row whose nearest that is
      if (col) { if (rows) col[at(q)] = v[k]; else nearest![at(q)] = at(v[k]) - (at(0) % w) + col[at(v[k])]; }
    }
  };
  for (let j = 0; j < h; j++) { const r = j * w; line(w, (q) => r + q, true); }
  for (let i = 0; i < w; i++) line(h, (q) => q * w + i, false);
  for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(d[i]);
  return d;
}
