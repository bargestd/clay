// Bare ground left in a road by a reshaped kerb (src/gen/roads.ts kerbFills), found on a fine grid. Kobina, 3 Dec 2026:
// "places where I reshaped the curbs ... revealed dirt below instead of the tarred road continuing". A kerb moved away
// from its carriageway leaves a strip of ground between them; a kerb nose pulled back leaves the island's tip standing in
// the junction. Neither is bounded by anything the generator knows as a shape, and kerbs are dragged, extended, reversed
// and redrawn, so the old and new lines cannot be paired. On a 0.2 m grid round the edited kerbs: the surfaces and every
// kerb as it now stands are laid in, and each piece of bare ground the kerbs and surfaces close off is a pocket. A pocket
// that meets the carriageway with no kerb between, touches where an edited kerb used to stand, and is closed off (not
// the open land behind the kerbs) is road. Runs in the road worker, once per chunk build, only where kerbs were edited.

export interface PocketSurf { rings: Float64Array[]; road: boolean; layer: number }
export interface Pocket { rings: Float64Array[]; layer: number }

const CELL = 0.2;
/** a grid of this many cells or more is not looked at (a box of some 400 x 400 m) */
const MAX_CELLS = 4_000_000;
/** the most a pocket may be: larger bare ground is a plot, not something a kerb left */
const MAX_AREA = 400;
const FREE = 0, ROAD = 1, OTHER = 2, KERB = 3, OUT = 4;

/**
 * The pockets in the box (x0, y0)-(x1, y1), clipped to `inside` (what is beyond it is unknown, so open). `kerbs`: every
 * kerb line as it stands (the stones stand `kerbW` to the right of each); `olds`: where the edited kerbs stood.
 */
export function roadPockets(box: [number, number, number, number], inside: readonly [number, number, number, number],
  surfs: PocketSurf[], kerbs: Float64Array[], olds: Float64Array[], kerbW: number): Pocket[] {
  const bx0 = box[0], by0 = box[1];
  const nx = Math.ceil((box[2] - bx0) / CELL), ny = Math.ceil((box[3] - by0) / CELL);
  if (nx < 3 || ny < 3 || nx * ny > MAX_CELLS) return [];
  const g = new Uint8Array(nx * ny), lay = new Int16Array(nx * ny).fill(-1);
  const cx = (i: number) => bx0 + (i + 0.5) * CELL, cy = (j: number) => by0 + (j + 0.5) * CELL;
  // (beyond the chunk: unknown)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = cx(i), y = cy(j);
    if (x < inside[0] || x > inside[2] || y < inside[1] || y > inside[3]) g[j * nx + i] = OUT;
  }
  // the surfaces, row by row (even-odd over each surface's rings)
  const xs: number[] = [];
  for (const s of surfs) {
    let sy0 = Infinity, sy1 = -Infinity;
    for (const r of s.rings) for (let k = 1; k < r.length; k += 2) { sy0 = Math.min(sy0, r[k]); sy1 = Math.max(sy1, r[k]); }
    const j0 = Math.max(0, Math.floor((sy0 - by0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((sy1 - by0) / CELL));
    for (let j = j0; j <= j1; j++) {
      const y = cy(j);
      xs.length = 0;
      for (const r of s.rings) {
        const m = r.length / 2;
        for (let a = 0, b = m - 1; a < m; b = a++) {
          const ya = r[2 * a + 1], yb = r[2 * b + 1];
          if ((ya > y) !== (yb > y)) xs.push(r[2 * a] + ((y - ya) / (yb - ya)) * (r[2 * b] - r[2 * a]));
        }
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil((xs[k] - bx0) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((xs[k + 1] - bx0) / CELL - 0.5));
        for (let i = i0; i <= i1; i++) {
          const o = j * nx + i;
          if (g[o] === OUT) continue;
          if (s.road) { g[o] = ROAD; lay[o] = s.layer; } else if (g[o] !== ROAD) g[o] = OTHER;
        }
      }
    }
  }
  // the kerbs: their stones, from the line to kerbW right of it, a little wider so no diagonal slips through
  const r = kerbW / 2 + 0.08;
  for (const p of kerbs) {
    for (let k = 2; k < p.length; k += 2) {
      const dx = p[k] - p[k - 2], dy = p[k + 1] - p[k - 1], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const ox = (dy / l) * kerbW / 2, oy = (-dx / l) * kerbW / 2;
      const ax = p[k - 2] + ox, ay = p[k - 1] + oy, ex = dx, ey = dy, l2 = l * l;
      const i0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - r - bx0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, ax + ex) + r - bx0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(ay, ay + ey) - r - by0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, ay + ey) + r - by0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const o = j * nx + i;
        if (g[o] === OUT) continue;
        const qx = cx(i) - ax, qy = cy(j) - ay, t = Math.max(0, Math.min(1, (qx * ex + qy * ey) / l2));
        if ((qx - ex * t) ** 2 + (qy - ey * t) ** 2 <= r * r) g[o] = KERB;
      }
    }
  }
  // where edited kerbs stood (within 0.6 m)
  const near = new Uint8Array(nx * ny), rn = 0.6;
  for (const p of olds) {
    for (let k = 2; k < p.length; k += 2) {
      const ax = p[k - 2], ay = p[k - 1], ex = p[k] - ax, ey = p[k + 1] - ay, l2 = ex * ex + ey * ey;
      const i0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - rn - bx0) / CELL)), i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, ax + ex) + rn - bx0) / CELL));
      const j0 = Math.max(0, Math.floor((Math.min(ay, ay + ey) - rn - by0) / CELL)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, ay + ey) + rn - by0) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const qx = cx(i) - ax, qy = cy(j) - ay, t = l2 > 0 ? Math.max(0, Math.min(1, (qx * ex + qy * ey) / l2)) : 0;
        if ((qx - ex * t) ** 2 + (qy - ey * t) ** 2 <= rn * rn) near[j * nx + i] = 1;
      }
    }
  }
  // the bare ground's pieces (4-connected)
  const comp = new Int32Array(nx * ny).fill(-1), stack = new Int32Array(nx * ny), cells = new Int32Array(nx * ny);
  const out: Pocket[] = [];
  let id = 0;
  for (let s0 = 0; s0 < nx * ny; s0++) {
    if (g[s0] !== FREE || comp[s0] >= 0) continue;
    let sp = 0, nc = 0, open = false, wet = 0, old = false;
    const votes = new Map<number, number>();
    stack[sp++] = s0; comp[s0] = id;
    while (sp) {
      const o = stack[--sp];
      cells[nc++] = o;
      const i = o % nx, j = (o - i) / nx;
      if (near[o]) old = true;
      if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) open = true;
      for (let d = 0; d < 4; d++) {
        const ii = i + (d === 0 ? 1 : d === 1 ? -1 : 0), jj = j + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii, v = g[q];
        if (v === OUT) open = true;
        else if (v === ROAD) { wet++; votes.set(lay[q], (votes.get(lay[q]) ?? 0) + 1); }
        else if (v === FREE && comp[q] < 0) { comp[q] = id; stack[sp++] = q; }
      }
    }
    id++;
    if (open || !old || wet * CELL < 1.0 || nc * CELL * CELL > MAX_AREA) continue;
    // the pocket, grown a cell into the carriageway and under the kerb beside it (so it meets both with no seam)
    const m = new Uint8Array(nx * ny);
    for (let k = 0; k < nc; k++) m[cells[k]] = 1;
    for (let k = 0; k < nc; k++) {
      const o = cells[k], i = o % nx, j = (o - i) / nx;
      for (let d = 0; d < 4; d++) {
        const ii = i + (d === 0 ? 1 : d === 1 ? -1 : 0), jj = j + (d === 2 ? 1 : d === 3 ? -1 : 0);
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii;
        if (g[q] === ROAD || g[q] === KERB) m[q] = 1;
      }
    }
    let layer = 0, best = -1;
    for (const [l, v] of votes) if (l >= 0 && v > best) { best = v; layer = l; }
    const rings = trace(m, nx, ny, bx0, by0);
    // outer rings (counter-clockwise) with the holes inside each
    const outer = rings.filter((q) => area(q) > 0), holes = rings.filter((q) => area(q) < 0);
    for (const o of outer) {
      const mine = holes.filter((h) => inRing(h[0], h[1], o));
      out.push({ rings: [o, ...mine], layer });
    }
  }
  return out;
}

function area(r: Float64Array): number {
  let a = 0;
  const n = r.length / 2;
  for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; a += r[2 * k] * r[2 * k2 + 1] - r[2 * k2] * r[2 * k + 1]; }
  return a / 2;
}

function inRing(x: number, y: number, r: Float64Array): boolean {
  let inside = false;
  const n = r.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = r[2 * i + 1], yj = r[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((r[2 * j] - r[2 * i]) * (y - yi)) / (yj - yi) + r[2 * i]) inside = !inside;
  }
  return inside;
}

/** the outlines of a mask's cells (inside on the left: outer rings counter-clockwise, holes clockwise), simplified */
function trace(m: Uint8Array, nx: number, ny: number, bx0: number, by0: number): Float64Array[] {
  // directed cell edges keyed by their start corner (corner (i, j) = j * (nx + 1) + i); at most two leave a corner
  const W = nx + 1, next = new Int32Array(W * (ny + 1) * 2).fill(-1);
  const add = (a: number, b: number) => { const s = a * 2; if (next[s] < 0) next[s] = b; else next[s + 1] = b; };
  const on = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && m[j * nx + i] === 1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!m[j * nx + i]) continue;
    if (!on(i, j - 1)) add(j * W + i, j * W + i + 1);
    if (!on(i + 1, j)) add(j * W + i + 1, (j + 1) * W + i + 1);
    if (!on(i, j + 1)) add((j + 1) * W + i + 1, (j + 1) * W + i);
    if (!on(i - 1, j)) add((j + 1) * W + i, j * W + i);
  }
  const rings: Float64Array[] = [];
  const pts: number[] = [];
  for (let s0 = 0; s0 < W * (ny + 1); s0++) {
    while (next[s0 * 2] >= 0) {
      pts.length = 0;
      let a = s0, prev = -1;
      for (let guard = 0; guard < 4 * W * (ny + 1); guard++) {
        // at a corner two edges leave (cells meeting only diagonally): turn left, round the cell just passed
        let k = 0;
        if (next[a * 2 + 1] >= 0 && prev >= 0) {
          const pi = prev % W, pj = (prev - pi) / W, ai = a % W, aj = (a - ai) / W;
          const b0 = next[a * 2], bi = b0 % W, bj = (b0 - bi) / W;
          const turn = (ai - pi) * (bj - aj) - (aj - pj) * (bi - ai);
          k = turn > 0 ? 0 : 1;
        }
        const b = next[a * 2 + k];
        if (b < 0) break;
        // (take the edge out of the corner's list)
        if (k === 0) { next[a * 2] = next[a * 2 + 1]; next[a * 2 + 1] = -1; } else next[a * 2 + 1] = -1;
        const ai = a % W, aj = (a - ai) / W;
        pts.push(bx0 + ai * CELL, by0 + aj * CELL);
        prev = a; a = b;
        if (a === s0) break;
      }
      const r = simplify(pts, CELL * 0.6);
      if (r.length >= 6) rings.push(r);
    }
  }
  return rings;
}

/** a closed loop's points kept by Douglas-Peucker within `tol` */
function simplify(p: number[], tol: number): Float64Array {
  const n = p.length / 2;
  if (n < 4) return Float64Array.from(p);
  // split at the point farthest from the first, simplify both halves
  let far = 0, fd = -1;
  for (let k = 1; k < n; k++) { const d = (p[2 * k] - p[0]) ** 2 + (p[2 * k + 1] - p[1]) ** 2; if (d > fd) { fd = d; far = k; } }
  const keep = new Uint8Array(n + 1);
  keep[0] = keep[far] = keep[n] = 1;
  const X = (k: number) => p[2 * (k % n)], Y = (k: number) => p[2 * (k % n) + 1];
  const dp = (a: number, b: number) => {
    const st = [a, b];
    while (st.length) {
      const e = st.pop()!, s = st.pop()!;
      const ax = X(s), ay = Y(s), dx = X(e) - ax, dy = Y(e) - ay, l = Math.hypot(dx, dy);
      let md = -1, mk = -1;
      for (let k = s + 1; k < e; k++) {
        const d = l > 1e-9 ? Math.abs((X(k) - ax) * dy - (Y(k) - ay) * dx) / l : Math.hypot(X(k) - ax, Y(k) - ay);
        if (d > md) { md = d; mk = k; }
      }
      if (md > tol) { keep[mk] = 1; st.push(s, mk, mk, e); }
    }
  };
  dp(0, far); dp(far, n);
  const out: number[] = [];
  for (let k = 0; k < n; k++) if (keep[k]) out.push(p[2 * k], p[2 * k + 1]);
  return Float64Array.from(out);
}
