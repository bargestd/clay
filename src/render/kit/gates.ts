// Compound gates (Kobina, 24 Oct 2026: "the gates you made are crap (they look like walls) ... like we have wall
// variations, let's make gate variations too"). Accra's steel compound gates, painted, between two rendered piers:
//   0 sheet panels      a framed double gate of steel sheet, a mid rail, raised beading round each panel
//   1 bars over sheet   sheet up to the mid rail, square bars above it ending in spear points over the top rail
//   2 spear bars        bars from the bottom rail up through the top rail, spear points
//   3 ribbed sheet      a frame clad in ribbed (box-profile) sheet, the ribs upright
//   4 sheet with a door sheet panels, a door for people let into one leaf, its own frame, handle and lock
//   5 grille            Ghana's burglar-proof lattice of flats: uprights with short rungs staggered between them
//   6 arched top        sheet below, bars above under a top rail that rises to the middle
//   7 sliding           one leaf the whole width on wheels, sheet below and bars above, braced across
// A leaf model is made for three widths (GATE_CLASSES: a gate for people, a double gate, a wide one) and stretched to
// the gate's own (src/render/gates.ts), at its own height (made 2.2 m tall). The piers are the walls job's, in their
// wall's render (src/gen/walls.ts); a globe lamp on top of some is a model of its own here. Metres, Y up, the gate's
// face towards -Z, its middle at x = 0, standing on y = 0; the painted parts carry PAINTED in the metal byte (the
// instance's paint).
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './build';

/** the metal byte of the surfaces in the gate's (or the pier's) own colour */
export const PAINTED = 245;
/** the height a leaf is made at (m), and the widths (between the piers) its models are made at */
export const GATE_LEAF_H = 2.2;
export const GATE_CLASSES = [1.1, 2.6, 3.8] as const;
export const gateClass = (span: number): number => (span < 1.7 ? 0 : span < 3.2 ? 1 : 2);
/** a pier's width (the walls job builds them, src/gen/walls.ts), and how far its cap's top stands over the gate's
 *  height */
export const PIER_W = 0.4, PIER_TOP = 0.32;
export const STYLES = 8;
/** the styles whose leaves are mostly see-through (their far model is a frame with a few bars) */
export const BARRED = new Set([1, 2, 5, 6]);

// (flat sheet in smooth paint, the kit's moulded plastic wholly painted: the painted steel's scan is chipped all over,
// white scratches across a whole leaf; the frames and bars, and the ribbed cladding, in the painted sheet's scan, its
// chips specks)
const SHEET: Surf = { layer: L.plastic, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
/** the ribbed gate's cladding: the painted sheet's scan, its ribs upright */
const RIBBED: Surf = { layer: L.sheetPainted, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const STEEL: Surf = { layer: L.sheetPainted, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const GALV: Surf = { layer: L.galvanised, metal: 0.85 };
const BLACK: Surf = { layer: L.steelPaint, paint: 1, tint: 0x1a1a1c, metal: 0.6 };
const LAMP: Surf = { layer: L.plastic, paint: 0, tint: 0xfff3d8, glow: 1 };

/** a square bar between two points (a four-sided prism: 8 triangles, no ends), `t` across */
function sq(k: Kit, ax: number, ay: number, bx: number, by: number, t: number, s: Surf, z = 0): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.005) return;
  const m = new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, z),
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(bx - ax, by - ay, 0).normalize())
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4)), new THREE.Vector3(1, 1, 1));
  k.add(new THREE.CylinderGeometry(t * 0.7071, t * 0.7071, len, 4, 1, true), m, s, { su: t * 4, sv: len });
}
/** a flat bar (`w` across the gate's face, `d` deep) between two points */
function flat(k: Kit, ax: number, ay: number, bx: number, by: number, w: number, d: number, s: Surf, z = 0): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len < 0.005) return;
  k.boxM(at((ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(by - ay, bx - ax) - Math.PI / 2), w, len, d, s);
}
/** a spear point on a bar's top at (x, y) */
function spear(k: Kit, x: number, y: number, s: Surf, near: boolean): void {
  if (near) k.add(new THREE.ConeGeometry(0.03, 0.09, 4, 1, true), at(x, y + 0.045, 0, 0, Math.PI / 4), s);
}
/** a leaf's frame: square tube round x0..x1, y0..y1 */
function frame(k: Kit, x0: number, x1: number, y0: number, y1: number, t: number, s: Surf): void {
  sq(k, x0 + t / 2, y0, x0 + t / 2, y1, t, s); sq(k, x1 - t / 2, y0, x1 - t / 2, y1, t, s);
  sq(k, x0, y0 + t / 2, x1, y0 + t / 2, t, s); sq(k, x0, y1 - t / 2, x1, y1 - t / 2, t, s);
}
/** a sheet filling x0..x1, y0..y1 (both faces) */
function sheet(k: Kit, x0: number, x1: number, y0: number, y1: number, s: Surf = SHEET): void {
  if (x1 - x0 > 0.01 && y1 - y0 > 0.01) k.box((x0 + x1) / 2, y0, 0, x1 - x0, y1 - y0, 0.014, s);
}
/** raised beading round a panel, inset `i` (both faces) */
function beading(k: Kit, x0: number, x1: number, y0: number, y1: number, i: number): void {
  for (const z of [-0.012, 0.012]) {
    flat(k, x0 + i, y0 + i, x1 - i, y0 + i, 0.022, 0.012, STEEL, z); flat(k, x0 + i, y1 - i, x1 - i, y1 - i, 0.022, 0.012, STEEL, z);
    flat(k, x0 + i, y0 + i, x0 + i, y1 - i, 0.022, 0.012, STEEL, z); flat(k, x1 - i, y0 + i, x1 - i, y1 - i, 0.022, 0.012, STEEL, z);
  }
}
/** upright bars across x0..x1 every `every` m, from y0 to the top given by `top(x)`, with spear points over it */
function bars(k: Kit, x0: number, x1: number, y0: number, top: (x: number) => number, every: number, near: boolean, points = true): void {
  const n = Math.max(1, Math.round((x1 - x0) / every));
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * (x1 - x0), t = top(x);
    sq(k, x, y0, x, t, near ? 0.018 : 0.03, STEEL);
    if (points) spear(k, x, t, STEEL, near);
  }
}
/** a hinge's knuckles on the leaf's outer edge (x) */
function hinges(k: Kit, x: number, near: boolean): void {
  if (near) for (const y of [0.35, 1.85]) k.cyl(x, y, 0, 0.022, 0.022, 0.14, 6, GALV);
}
/** the lock on the leaf's inner edge at x (towards +x of it when `right`) */
function lock(k: Kit, x: number, near: boolean): void {
  if (!near) return;
  k.box(x, 0.98, 0, 0.12, 0.2, 0.09, BLACK);
  for (const z of [-0.06, 0.06]) k.box(x, 1.02, z, 0.11, 0.022, 0.03, GALV);
}

/**
 * A gate's leaves, `W` m between its piers (stretched to the gate's own), in `style`; `near`: the full model, else the
 * far one (frame and sheet, or a frame and a few bars for the see-through styles).
 */
export function gateLeaves(style: number, W: number, near: boolean): Kit {
  const k = new Kit(), H = GATE_LEAF_H, t = near ? 0.05 : 0.06, y0 = 0.05;
  const single = W < 1.7 || style === 7, gap = 0.012;
  const leaves: [number, number][] = single ? [[-W / 2, W / 2]] : [[-W / 2, -gap], [gap, W / 2]];
  if (!near) {
    for (const [x0, x1] of leaves) {
      frame(k, x0, x1, y0, H - (BARRED.has(style) ? 0.1 : 0), t, STEEL);
      if (BARRED.has(style)) {
        sheet(k, x0, x1, y0, style === 2 || style === 5 ? y0 + 0.1 : 1.1);
        bars(k, x0 + t, x1 - t, y0, () => H, 0.3, false, false);
      } else sheet(k, x0, x1, y0, H);
    }
    return k;
  }
  // (an arched top rises from 1.9 m at the piers to the leaf's full height in the middle)
  const arch = (x: number) => 1.88 + (H - 1.88) * (1 - (x / (W / 2)) * (x / (W / 2)));
  leaves.forEach(([x0, x1], li) => {
    const outer = li === 0 ? x0 : x1, inner = li === 0 ? x1 : x0;
    switch (style) {
      case 0: {
        frame(k, x0, x1, y0, H, t, STEEL);
        sq(k, x0, 1.0, x1, 1.0, 0.04, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + t / 2, H - t / 2);
        beading(k, x0 + t, x1 - t, y0 + t, 0.98, 0.07);
        beading(k, x0 + t, x1 - t, 1.02, H - t, 0.07);
        break;
      }
      case 1: {
        const top = H - 0.12;
        frame(k, x0, x1, y0, top, t, STEEL);
        sq(k, x0, 1.1, x1, 1.1, 0.045, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + t / 2, 1.1);
        beading(k, x0 + t, x1 - t, y0 + t, 1.08, 0.06);
        bars(k, x0 + t, x1 - t, 1.1, () => H - 0.09, 0.115, true);
        sq(k, x0, 1.62, x1, 1.62, 0.025, STEEL);
        break;
      }
      case 2: {
        const top = H - 0.2;
        sq(k, x0 + t / 2, y0, x0 + t / 2, top, t, STEEL); sq(k, x1 - t / 2, y0, x1 - t / 2, top, t, STEEL);
        sq(k, x0, 0.15, x1, 0.15, 0.045, STEEL); sq(k, x0, top - 0.02, x1, top - 0.02, 0.045, STEEL); sq(k, x0, 0.32, x1, 0.32, 0.03, STEEL);
        bars(k, x0 + t, x1 - t, y0 + 0.02, () => H - 0.09, 0.12, true);
        break;
      }
      case 3: {
        frame(k, x0, x1, y0, H, t, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + t / 2, H - t / 2, RIBBED);
        // box-profile ribs, upright, every 0.15 m, standing proud on both faces
        const n = Math.max(2, Math.round((x1 - x0 - 2 * t) / 0.15));
        for (let i = 0; i < n; i++) {
          const x = x0 + t + ((i + 0.5) / n) * (x1 - x0 - 2 * t);
          for (const z of [-0.016, 0.016]) k.box(x, y0 + t, z, 0.045, H - y0 - 2 * t, 0.02, RIBBED);
        }
        break;
      }
      case 4: {
        frame(k, x0, x1, y0, H, t, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + t / 2, H - t / 2);
        const door = li === (leaves.length > 1 ? 1 : 0) && x1 - x0 > 1.05;
        if (door) {
          // the door for people: 0.85 m by 1.85, against the leaf's inner edge, its own frame, handle and lock
          const dx0 = li === 0 ? x1 - 0.95 : x0 + 0.1, dx1 = dx0 + 0.85;
          for (const z of [-0.014, 0.014]) {
            flat(k, dx0, y0 + 0.08, dx0, 1.93, 0.03, 0.012, STEEL, z); flat(k, dx1, y0 + 0.08, dx1, 1.93, 0.03, 0.012, STEEL, z);
            flat(k, dx0, 1.93, dx1, 1.93, 0.03, 0.012, STEEL, z);
          }
          beading(k, dx0 + 0.03, dx1 - 0.03, y0 + 0.1, 0.98, 0.06);
          beading(k, dx0 + 0.03, dx1 - 0.03, 1.02, 1.9, 0.06);
          const hx = li === 0 ? dx0 + 0.08 : dx1 - 0.08;
          for (const z of [-0.04, 0.04]) k.box(hx, 1.0, z, 0.03, 0.14, 0.03, GALV);
          beading(k, x0 + t, x1 - t, 1.98, H - t, 0.04);
        } else {
          sq(k, x0, 1.0, x1, 1.0, 0.04, STEEL);
          beading(k, x0 + t, x1 - t, y0 + t, 0.98, 0.07);
          beading(k, x0 + t, x1 - t, 1.02, H - t, 0.07);
        }
        break;
      }
      case 5: {
        frame(k, x0, x1, y0, H, t, STEEL);
        // Ghana's burglar-proof lattice: flats upright every 0.14 m, short rungs between them staggered row by row
        const n = Math.max(3, Math.round((x1 - x0 - 2 * t) / 0.14)), xs: number[] = [];
        for (let i = 0; i <= n; i++) xs.push(x0 + t + (i / n) * (x1 - x0 - 2 * t));
        for (let i = 1; i < n; i++) flat(k, xs[i], y0 + t, xs[i], H - t, 0.032, 0.01, STEEL);
        const rows = Math.round((H - 2 * t - y0) / 0.24);
        for (let r = 1; r < rows; r++) {
          const y = y0 + t + (r / rows) * (H - 2 * t - y0);
          for (let i = r % 2; i < n; i += 2) flat(k, xs[i], y, xs[i + 1], y, 0.032, 0.01, STEEL);
        }
        // the lock's plate on the leaf that closes
        if (li === leaves.length - 1 && leaves.length > 1) k.box(inner + 0.17 * Math.sign(x1 - inner || 1), 0.82, 0, 0.3, 0.4, 0.02, SHEET);
        break;
      }
      case 6: {
        sq(k, outer + Math.sign(inner - outer) * t / 2, y0, outer + Math.sign(inner - outer) * t / 2, arch(outer), t, STEEL);
        sq(k, inner - Math.sign(inner - outer) * t / 2, y0, inner - Math.sign(inner - outer) * t / 2, arch(inner), t, STEEL);
        sq(k, x0, y0 + t / 2, x1, y0 + t / 2, t, STEEL);
        sq(k, x0, 1.3, x1, 1.3, 0.045, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + t / 2, 1.3);
        beading(k, x0 + t, x1 - t, y0 + t, 1.28, 0.07);
        // the arched rail in pieces, the bars up to it
        const segs = 6;
        for (let i = 0; i < segs; i++) {
          const xa = x0 + (i / segs) * (x1 - x0), xb = x0 + ((i + 1) / segs) * (x1 - x0);
          sq(k, xa, arch(xa) - 0.03, xb, arch(xb) - 0.03, 0.045, STEEL);
        }
        bars(k, x0 + t, x1 - t, 1.3, (x) => arch(x) - 0.05, 0.12, true, false);
        k.lathe(outer, arch(outer), 0, [[0.0001, 0], [0.04, 0.02], [0.045, 0.05], [0.03, 0.085], [0.0001, 0.1]], 8, STEEL);
        break;
      }
      default: {
        // sliding: one leaf on two wheels, sheet below, bars above, braced across the sheet
        frame(k, x0, x1, y0 + 0.08, H, t, STEEL);
        sq(k, x0, 1.15, x1, 1.15, 0.045, STEEL);
        sheet(k, x0 + t / 2, x1 - t / 2, y0 + 0.08 + t / 2, 1.15);
        for (const z of [-0.014, 0.014]) { flat(k, x0 + t, y0 + 0.13, x1 - t, 1.12, 0.04, 0.012, STEEL, z); flat(k, x0 + t, 1.12, x1 - t, y0 + 0.13, 0.04, 0.012, STEEL, z); }
        bars(k, x0 + t, x1 - t, 1.15, () => H - t / 2, 0.13, true, false);
        for (const x of [x0 + 0.35, x1 - 0.35]) k.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), at(x, y0 + 0.02, 0, Math.PI / 2), GALV);
        flat(k, x0 - 0.3, 0.01, x1 + 0.3, 0.01, 0.03, 0.03, GALV);
      }
    }
    if (style !== 7) hinges(k, outer, near);
    if (style !== 7 && li === leaves.length - 1 && style !== 5) lock(k, inner + (single ? -0.12 : 0.08), near);
    // a drop bolt into the ground on the leaf that stays shut
    if (near && !single && li === 0) sq(k, inner - 0.12, -0.04, inner - 0.12, 0.45, 0.014, GALV, -0.03);
  });
  return k;
}

/** a globe lamp on a pier's cap (the piers themselves are the walls', in their render: src/gen/walls.ts), its foot on
 *  y = 0: a short black post, the globe lit at night */
export function pierLamp(near: boolean): Kit {
  const k = new Kit();
  k.cyl(0, 0, 0, 0.06, 0.045, 0.16, near ? 8 : 4, BLACK);
  k.lathe(0, 0.14, 0, [[0.0001, 0], [0.09, 0.04], [0.13, 0.15], [0.11, 0.27], [0.0001, 0.31]], near ? 10 : 5, LAMP);
  return k;
}
