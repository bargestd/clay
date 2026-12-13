// A hat's inside as the hair reads it (PROMPT §7.12, §15 Q3: hide inside, keep below). The Wardrobe measures a fitted
// crown (wasm categories/hat.rs, wardrobe_hat_volume) and hands the hair this flat record: the head's centre between
// the ear tops, the crown's rim as a plane and as a distance at each longitude, and the inner shell's distance along a
// latitude-longitude grid. The rule, a point at a time (a strand's or a card's vertex, in the body's rest frame):
//   - above the rim's plane: under the hat (inside the crown, or pushed in through it): hidden;
//   - below it within PRESS: pressed in towards the centre to the rim's distance at its longitude, fully at the rim and
//     not at all at the band's foot, so hair comes out from under the hat's edge rather than through it;
//   - lower: as grown.
// Phase J wires this into the hair's runtime (runtime.ts, after fit.ts places the cards); the Wardrobe's check (G5)
// runs it on sampled points.

/** the band under the rim the hair is pressed in (m): categories/hat.rs PRESS */
export const PRESS = 0.03;

export interface HatVolume {
  centre: [number, number, number];
  rimCentre: [number, number, number];
  /** the rim plane's normal, into the crown (up) */
  rimNormal: [number, number, number];
  rows: number;
  cols: number;
  /** rows × cols distances from the centre along the grid's directions (−1 where the crown has none) */
  radius: Float32Array;
  /** cols distances of the rim from the centre, at each longitude */
  rim: Float32Array;
}

/** the wasm's flat record: centre, rim centre, rim normal, rows, cols, the radii, the rim's distances */
export function readHatVolume(flat: ArrayLike<number>): HatVolume {
  const f = Array.from(flat);
  const rows = f[9], cols = f[10];
  if (!(rows > 0 && cols > 0) || f.length !== 11 + rows * cols + cols) throw new Error(`hat volume: ${f.length} floats for ${rows} × ${cols}`);
  return {
    centre: [f[0], f[1], f[2]],
    rimCentre: [f[3], f[4], f[5]],
    rimNormal: [f[6], f[7], f[8]],
    rows,
    cols,
    radius: Float32Array.from(f.slice(11, 11 + rows * cols)),
    rim: Float32Array.from(f.slice(11 + rows * cols)),
  };
}

/** a grid direction: row i (the polar angle from up), column j (the longitude from +z towards +x), as hat.rs */
export function hatDirection(vol: HatVolume, i: number, j: number): [number, number, number] {
  const th = (Math.PI * (i + 0.5)) / vol.rows, ph = (2 * Math.PI * j) / vol.cols;
  return [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
}

/** the longitude of an offset from the centre as a fractional column */
function column(vol: HatVolume, dx: number, dz: number): number {
  const ph = Math.atan2(dx, dz);
  return (((ph / (2 * Math.PI)) * vol.cols) % vol.cols + vol.cols) % vol.cols;
}

/** the rim's distance from the centre at a point's longitude (interpolated between columns) */
export function rimDistance(vol: HatVolume, p: ArrayLike<number>): number {
  const c = column(vol, p[0] - vol.centre[0], p[2] - vol.centre[2]);
  const j = Math.floor(c), t = c - j;
  return vol.rim[j % vol.cols] * (1 - t) + vol.rim[(j + 1) % vol.cols] * t;
}

/** the crown's inner distance from the centre towards a point (the nearest grid cell; −1 where it has none) */
export function crownDistance(vol: HatVolume, p: ArrayLike<number>): number {
  const dx = p[0] - vol.centre[0], dy = p[1] - vol.centre[1], dz = p[2] - vol.centre[2];
  const r = Math.hypot(dx, dy, dz) || 1;
  const i = Math.min(vol.rows - 1, Math.max(0, Math.floor((Math.acos(Math.max(-1, Math.min(1, dy / r))) / Math.PI) * vol.rows)));
  const j = Math.round(column(vol, dx, dz)) % vol.cols;
  return vol.radius[i * vol.cols + j];
}

/** a point's height over the rim's plane (m; positive into the crown) */
export function overRim(vol: HatVolume, p: ArrayLike<number>): number {
  const n = vol.rimNormal, c = vol.rimCentre;
  return (p[0] - c[0]) * n[0] + (p[1] - c[1]) * n[1] + (p[2] - c[2]) * n[2];
}

export const FREE = 0, HIDDEN = 1, PRESSED = 2;
export type HatRule = typeof FREE | typeof HIDDEN | typeof PRESSED;

/** the rule at one point: HIDDEN above the rim; PRESSED in the band under it (the moved point written to `out`);
 *  FREE (`out` the point as it was) */
export function underHat(vol: HatVolume, p: ArrayLike<number>, out: number[] | Float32Array): HatRule {
  out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
  const h = overRim(vol, p);
  if (h > 0) return HIDDEN;
  if (h <= -PRESS) return FREE;
  const dx = p[0] - vol.centre[0], dy = p[1] - vol.centre[1], dz = p[2] - vol.centre[2];
  const r = Math.hypot(dx, dy, dz), rim = rimDistance(vol, p);
  if (r <= rim || r === 0) return FREE;
  const w = 1 + h / PRESS, k = (r + (rim - r) * w) / r;
  out[0] = vol.centre[0] + dx * k; out[1] = vol.centre[1] + dy * k; out[2] = vol.centre[2] + dz * k;
  return PRESSED;
}

/** the rule over many points (3 floats each), in place: the rules, a byte a point */
export function applyHat(vol: HatVolume, pos: Float32Array): Uint8Array {
  const n = pos.length / 3, rule = new Uint8Array(n), q = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    rule[v] = underHat(vol, pos.subarray(3 * v, 3 * v + 3), q);
    pos[3 * v] = q[0]; pos[3 * v + 1] = q[1]; pos[3 * v + 2] = q[2];
  }
  return rule;
}

/** how far inside the crown's inner wall the hair under a hat is drawn (m) */
export const INSIDE = 0.004;

/**
 * The rule on the hair as the editor draws it (Phase J's wiring of G5; ADR-0026), after the hair is placed on the body
 * (runtime.ts fit): a short-hair strand rooted over the rim's plane is under the hat, its root put at the head's centre
 * so the strand lies inside the skull (strands are short hair, a few centimetres: they don't reach out of it); the
 * long hair's cards, a vertex at a time, inside the crown (pulled in to INSIDE within its inner wall where it is over
 * the rim's plane) or pressed in under the rim (underHat). `roots` 4 floats a strand (aBRoot: x, y, z, its render
 * vertex). Counts back.
 */
export function hatOverHair(vol: HatVolume, roots: Float32Array | null, cards: Float32Array | null): { hidden: number; inside: number; pressed: number } {
  let hidden = 0, inside = 0, pressed = 0;
  if (roots) for (let r = 0; r + 3 < roots.length; r += 4) {
    if (overRim(vol, roots.subarray(r, r + 3)) <= 0) continue;
    roots[r] = vol.centre[0]; roots[r + 1] = vol.centre[1]; roots[r + 2] = vol.centre[2];
    hidden++;
  }
  if (cards) {
    const q = [0, 0, 0];
    for (let v = 0; v < cards.length; v += 3) {
      const p = cards.subarray(v, v + 3), rule = underHat(vol, p, q);
      if (rule === PRESSED) { p[0] = q[0]; p[1] = q[1]; p[2] = q[2]; pressed++; continue; }
      if (rule !== HIDDEN) continue;
      const cd = crownDistance(vol, p);
      const dx = p[0] - vol.centre[0], dy = p[1] - vol.centre[1], dz = p[2] - vol.centre[2], r = Math.hypot(dx, dy, dz);
      if (cd <= INSIDE || r <= cd - INSIDE || r === 0) continue;
      const k = (cd - INSIDE) / r;
      p[0] = vol.centre[0] + dx * k; p[1] = vol.centre[1] + dy * k; p[2] = vol.centre[2] + dz * k;
      inside++;
    }
  }
  return { hidden, inside, pressed };
}
