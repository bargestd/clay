// The reflectors seen through an unlit lamp's lens (Kobina, 23 Oct 2026: "the reflector cells should be max 2 (value
// settable); one large one and one small one. and togglable (off just shows the glass/prespex)"). Per model and lamp
// (head, tail, turn signal, fog lamp; at the front and the rear each): where the lamp is in its lens's plane, measured
// from its triangles (`lampExtents` here for the editor's viewer, tools/npc/pack_models.py lamp_extents the same for
// vehicles.json `lamps`), and the editor's settings for each kind (src/npc/carEdits.ts `<id>:r`), laid out as one or two
// bowls (`bowlsOf`) that src/npc/vehicleLook.ts writes into its table for LAMP_FRAG. Nothing a frame: a row of the table
// when a car's lamps or settings change.

/** the lamps' parts (src/editor/vehiclePreview.ts PARTS), in the order their settings and table texels are kept */
export const LAMP_PARTS = [7, 8, 4, 13] as const;
export const LAMP_NAMES = ['Head lamps', 'Tail lamps', 'Turn signals', 'Fog lamps'] as const;

/** a kind's settings: [on (1 / 0), how many bowls (1, 2), the large one's size (its share of the lamp's height, or of
 *  its width where that is less), the small one's (a share of the large one's), the large one outermost (1) or
 *  innermost (0; on a lamp taller than wide: on top, at the bottom)] */
export const REFLECTOR_DEFAULTS: readonly (readonly number[])[] = [
  [1, 2, 0.85, 0.6, 1],
  [1, 2, 0.8, 0.6, 1],
  [1, 1, 0.8, 0.6, 1],
  [1, 1, 0.85, 0.6, 1],
];

/** numbers a lamp's extent: [axis it faces along (0 none, 1 x, 2 y, 3 z), u from, u to, v from, v to] (m), in its lens's
 *  plane: facing x, u is |z| and v is y; facing z, u is x (outwards: x times the end's sign) and v is y; facing y, u is x
 *  so and v is |z|. Eight a model: head, tail, turn signal, fog lamp, each at the front then the rear */
export const EXT = 5;
export const LAMP_GROUPS = 8;

/** a kind's settings as edited (`set`, 20 numbers for the four kinds, -1 or missing: as by default) */
export function reflectorSettings(set: ArrayLike<number> | undefined, kind: number): number[] {
  const d = REFLECTOR_DEFAULTS[kind];
  return d.map((v, k) => { const x = set?.[kind * 5 + k]; return typeof x === 'number' && x >= 0 ? x : v; });
}

/** a lamp's bowls: [centre u, v, radius, axis, centre u, v, radius, 0] (radius 0: none) from its extent and its kind's
 *  settings; all zero where it is off, has no extent or is too small to hold one */
export function bowlsOf(ext: ArrayLike<number>, at: number, s: readonly number[], out: Float32Array, o: number): void {
  out.fill(0, o, o + 8);
  const axis = ext[at], u0 = ext[at + 1], u1 = ext[at + 2], v0 = ext[at + 3], v1 = ext[at + 4];
  const w = u1 - u0, h = v1 - v0;
  if (!(axis > 0) || s[0] < 0.5 || !(w > 0.01) || !(h > 0.01)) return;
  const alongU = w >= h, L = alongU ? w : h, S = alongU ? h : w;
  const two = s[1] > 1.5, large = Math.min(Math.max(s[2], 0.1), 1), small = Math.min(Math.max(s[3], 0.1), 1);
  let rA = 0.5 * large * Math.min(S, two ? 0.62 * L : L), rB = two ? rA * small : 0;
  if (two) { const fit = (0.96 * L) / (2 * rA + 2 * rB); if (fit < 1) { rA *= fit; rB *= fit; } }
  const lo = alongU ? u0 : v0, hi = alongU ? u1 : v1, mid = alongU ? (v0 + v1) / 2 : (u0 + u1) / 2;
  let a = (lo + hi) / 2, b = 0;
  if (two) {
    const gap = (L - 2 * rA - 2 * rB) / 3;
    if (s[4] > 0.5) { a = hi - gap - rA; b = a - rA - gap - rB; } else { a = lo + gap + rA; b = a + rA + gap + rB; }
  }
  const put = (k: number, c: number, r: number) => { out[o + k] = alongU ? c : mid; out[o + k + 1] = alongU ? mid : c; out[o + k + 2] = r; };
  put(0, a, rA);
  out[o + 3] = axis;
  if (two) put(4, b, rB);
}

/** each lamp's extent (LAMP_GROUPS x EXT numbers) from a mesh: its places (x, y, z a vertex), its part a vertex
 *  (`pm[v * stride]`, the low five bits) and its triangles. The axis is forwards (backwards at the rear), where a lamp's
 *  light goes and its reflectors face, wherever a fifth of its area faces that way (a lamp swept back over a wing
 *  faces up more than forwards), else the one its triangles face most along (by area, left and right as one); its
 *  extent is that of the largest patch of the triangles facing along it, in the
 *  lens's plane (pieces up to two cells, about 1 to 2 cm, apart are one patch; a stray piece given the lamp's part, an
 *  emblem in the grille, is left out) */
export function lampExtents(pos: ArrayLike<number>, pm: ArrayLike<number>, stride: number, idx: ArrayLike<number>): Float32Array {
  const out = new Float32Array(LAMP_GROUPS * EXT), face = new Float64Array(LAMP_GROUPS * 3);
  const group = new Int8Array(idx.length / 3).fill(-1), nrm = new Float32Array(idx.length);
  for (let t = 0; t < idx.length / 3; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const kind = LAMP_PARTS.indexOf((pm[a * stride] & 31) as 7);
    if (kind < 0) continue;
    const e1x = pos[b * 3] - pos[a * 3], e1y = pos[b * 3 + 1] - pos[a * 3 + 1], e1z = pos[b * 3 + 2] - pos[a * 3 + 2];
    const e2x = pos[c * 3] - pos[a * 3], e2y = pos[c * 3 + 1] - pos[a * 3 + 1], e2z = pos[c * 3 + 2] - pos[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, n2 = Math.hypot(nx, ny, nz);
    if (n2 < 1e-12) continue;
    const g = kind * 2 + (pos[a * 3] + pos[b * 3] + pos[c * 3] < 0 ? 1 : 0);
    group[t] = g;
    face[g * 3] += Math.abs(nx); face[g * 3 + 1] += Math.abs(ny); face[g * 3 + 2] += Math.abs(nz);
    nrm[t * 3] = nx / n2; nrm[t * 3 + 1] = ny / n2; nrm[t * 3 + 2] = nz / n2;
  }
  const axes = new Int8Array(LAMP_GROUPS), flat: number[][] = Array.from({ length: LAMP_GROUPS }, () => []);
  for (let g = 0; g < LAMP_GROUPS; g++) {
    const fx = face[g * 3], fy = face[g * 3 + 1], fz = face[g * 3 + 2];
    if (fx + fy + fz > 0) axes[g] = fx >= 0.2 * (fx + fy + fz) ? 1 : fz >= fy ? 3 : 2;
  }
  for (let t = 0; t < group.length; t++) {
    const g = group[t];
    if (g < 0 || Math.abs(nrm[t * 3 + axes[g] - 1]) < 0.2) continue;
    const end = g % 2 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k], x = pos[v * 3], y = pos[v * 3 + 1], z = Math.abs(pos[v * 3 + 2]);
      flat[g].push(axes[g] === 1 ? z : x * end, axes[g] === 2 ? z : y);
    }
  }
  for (let g = 0; g < LAMP_GROUPS; g++) {
    if (!flat[g].length) continue;
    const b = largestPatch(flat[g]);
    out.set([axes[g], b[0], b[1], b[2], b[3]], g * EXT);
  }
  return out;
}

/** the extent [u from, u to, v from, v to] of the largest patch of triangles (six numbers each: u, v a corner) in a
 *  plane: drawn into a grid of at most 128 cells a side (cells 5 mm at least), its patches cells up to two apart */
function largestPatch(tri: readonly number[]): [number, number, number, number] {
  let U0 = Infinity, U1 = -Infinity, V0 = Infinity, V1 = -Infinity;
  for (let k = 0; k < tri.length; k += 2) {
    U0 = Math.min(U0, tri[k]); U1 = Math.max(U1, tri[k]); V0 = Math.min(V0, tri[k + 1]); V1 = Math.max(V1, tri[k + 1]);
  }
  const c = Math.max(0.005, Math.max(U1 - U0, V1 - V0) / 128), nu = Math.floor((U1 - U0) / c) + 1, nv = Math.floor((V1 - V0) / c) + 1;
  const occ = new Uint8Array(nu * nv), cell = (x: number, y: number) => { occ[Math.min(nv - 1, Math.max(0, y)) * nu + Math.min(nu - 1, Math.max(0, x))] = 1; };
  for (let k = 0; k < tri.length; k += 6) {
    const ax = (tri[k] - U0) / c, ay = (tri[k + 1] - V0) / c, bx = (tri[k + 2] - U0) / c, by = (tri[k + 3] - V0) / c, cx = (tri[k + 4] - U0) / c, cy = (tri[k + 5] - V0) / c;
    cell(Math.floor((ax + bx + cx) / 3), Math.floor((ay + by + cy) / 3));
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.floor(Math.max(ay, by, cy)); y++) {
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.floor(Math.max(ax, bx, cx)); x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = (bx - px) * (cy - py) - (by - py) * (cx - px), w1 = (cx - px) * (ay - py) - (cy - py) * (ax - px), w2 = (ax - px) * (by - py) - (ay - py) * (bx - px);
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) cell(x, y);
      }
    }
  }
  const seen = new Uint8Array(nu * nv), stack: number[] = [];
  let best = -1, box: [number, number, number, number] = [0, nu - 1, 0, nv - 1];
  for (let s0 = 0; s0 < occ.length; s0++) {
    if (!occ[s0] || seen[s0]) continue;
    let n = 0, x0 = nu, x1 = -1, y0 = nv, y1 = -1;
    seen[s0] = 1; stack.push(s0);
    while (stack.length) {
      const q = stack.pop()!, x = q % nu, y = (q - x) / nu;
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy, r = Y * nu + X;
        if (X >= 0 && X < nu && Y >= 0 && Y < nv && occ[r] && !seen[r]) { seen[r] = 1; stack.push(r); }
      }
    }
    if (n > best) { best = n; box = [x0, x1, y0, y1]; }
  }
  return [Math.max(U0, U0 + box[0] * c), Math.min(U1, U0 + (box[1] + 1) * c), Math.max(V0, V0 + box[2] * c), Math.min(V1, V0 + (box[3] + 1) * c)];
}
