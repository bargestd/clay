// Shop gates (Kobina, 24 Oct 2026, five pictures: "the one you used across the city seems like the building shader.
// Let's make it better ... make them so they can be applied to the various shops"). What closes a shopfront's opening
// (the facade shader's: 0.04 to 2.45 m high, its bay's width less 0.55 m), modelled:
//   0 perforated roller grille  dark slats punched with oblong holes in a brick pattern, the lit shop seen through them,
//                               its box over the opening, guide rails each side (his first picture)
//   1 roller shutter            plain ribbed slats, light grey, box and rails (his fifth)
//   2 glass doors               frameless glass, a pair of doors with long steel pull handles, fixed panes either side
//                               on a wide front, patch fittings at the corners (his second)
//   3 steel bar grille          Ghana's burglar-proof lattice in a frame, two leaves, a lock box (his third)
//   4 ribbed steel doors        a pair of steel doors clad in upright ribs, a hasp with padlocks (his fourth)
// Each shut or open (a grille or a shutter rolled up into its box, a pair of leaves swung out square to the wall; the
// glass doors look the same either way). A model is made for a 2.7 m opening and stretched to the bay's (src/render/
// shopGates.ts). Metres, Y up, the wall's face at z = 0, out of the shop towards -Z, the opening's middle at x = 0, the
// ground at y = 0. Surfaces in the shop's paint carry PAINTED in the metal byte; the grille's punched slats PERF, the
// glass GLASS (the shop gates' material draws the holes and the glass).
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './build';

export const SHOP_W = 2.7;
/** the opening: its foot and head over the ground (the facade shader's) */
export const OPEN_Y0 = 0.04, OPEN_Y1 = 2.45;
export const KINDS = 5;
/** metal bytes the material reads: the instance's paint, the punched slats (painted too), the glass */
export const PAINTED = 245, PERF = 247, GLASS = 248;

const PAINT: Surf = { layer: L.plastic, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const PAINT_SHEET: Surf = { layer: L.sheetPainted, paint: 1, tint: 0xffffff, metal: PAINTED / 255 };
const PUNCHED: Surf = { layer: L.plastic, paint: 1, tint: 0xffffff, metal: PERF / 255 };
const GLASS_S: Surf = { layer: L.plastic, paint: 0, tint: 0x9aa4a8, metal: GLASS / 255 };
const STEEL: Surf = { layer: L.steel, metal: 0.9 };
const GALV: Surf = { layer: L.galvanised, metal: 0.85 };
const DARK: Surf = { layer: L.steelPaint, paint: 1, tint: 0x202224, metal: 0.6 };
const BRASS: Surf = { layer: L.steel, tint: 0xc9a25a, metal: 0.95 };

/** a flat bar (`w` across, `d` deep) between two points in the plane z */
function flat(k: Kit, ax: number, ay: number, bx: number, by: number, w: number, d: number, s: Surf, z: number): void {
  const len = Math.hypot(bx - ax, by - ay);
  if (len > 0.005) k.boxM(at((ax + bx) / 2, (ay + by) / 2, z, 0, 0, Math.atan2(by - ay, bx - ax) - Math.PI / 2), w, len, d, s);
}

/** a roller's box over the opening and its guide rails; `foot`: where its bottom bar hangs (the curtain's foot) */
function roller(k: Kit, W: number, near: boolean, foot: number): void {
  const top = OPEN_Y1 + 0.02;
  k.box(0, OPEN_Y1 - 0.25, -0.15, W + 0.16, 0.27, 0.3, PAINT);
  for (const s of [-1, 1]) k.box(s * (W / 2 + 0.03), OPEN_Y0 - 0.04, -0.045, 0.06, top - 0.3 - OPEN_Y0 + 0.04, 0.08, PAINT);
  // the bottom bar, with a handle each side and the lock in the middle
  k.box(0, foot, -0.06, W, 0.065, 0.045, DARK);
  if (near) {
    for (const s of [-0.3, 0.3]) k.box(s * W, foot + 0.07, -0.09, 0.12, 0.03, 0.03, DARK);
    k.box(0, foot + 0.01, -0.09, 0.08, 0.05, 0.02, STEEL);
  }
}

/** a lattice leaf (Ghana's burglar-proof): a frame of square tube x0..x1, y0..y1, uprights every 0.14 m, short rungs
 *  staggered row by row, in the plane z */
function lattice(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, near: boolean): void {
  const t = 0.04;
  for (const [ax, ay, bx, by] of [[x0, y0, x0, y1], [x1, y0, x1, y1], [x0, y0, x1, y0], [x0, y1, x1, y1]]) flat(k, ax, ay, bx, by, t, t, GALV, z);
  if (!near) { k.box((x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, 0.006, GALV); return; }
  const n = Math.max(3, Math.round((x1 - x0) / 0.14)), xs: number[] = [];
  for (let i = 0; i <= n; i++) xs.push(x0 + (i / n) * (x1 - x0));
  for (let i = 1; i < n; i++) flat(k, xs[i], y0, xs[i], y1, 0.03, 0.008, GALV, z);
  const rows = Math.round((y1 - y0) / 0.24);
  for (let r = 1; r < rows; r++) {
    const y = y0 + (r / rows) * (y1 - y0);
    for (let i = r % 2; i < n; i += 2) flat(k, xs[i], y, xs[i + 1], y, 0.03, 0.008, GALV, z);
  }
}

/** a ribbed steel leaf x0..x1 in the plane z: a frame, the sheet, upright ribs */
function ribbed(k: Kit, x0: number, x1: number, y0: number, y1: number, z: number, near: boolean): void {
  k.box((x0 + x1) / 2, y0, z, x1 - x0, y1 - y0, 0.02, PAINT_SHEET);
  if (!near) return;
  for (const [ax, ay, bx, by] of [[x0, y0, x0, y1], [x1, y0, x1, y1], [x0, y0, x1, y0], [x0, y1, x1, y1]]) flat(k, ax, ay, bx, by, 0.05, 0.035, PAINT, z);
  const n = Math.max(3, Math.round((x1 - x0) / 0.12));
  for (let i = 1; i < n; i++) k.box(x0 + (i / n) * (x1 - x0), y0 + 0.05, z - 0.016, 0.04, y1 - y0 - 0.1, 0.014, PAINT_SHEET);
}

/** the leaves of a pair (each half the opening): shut in the opening's plane, or swung out square to the wall on their
 *  hinges at the jambs; `leaf` draws one between x0 and x1 in the plane z */
function pair(k: Kit, W: number, open: boolean, leaf: (x0: number, x1: number, z: number) => void): void {
  const z = -0.04;
  if (!open) { leaf(-W / 2, -0.01, z); leaf(0.01, W / 2, z); return; }
  for (const s of [-1, 1]) {
    // (turned about its hinge, at the jamb: its free edge out from the wall)
    k.within(at(s * W / 2, 0, z, 0, -s * Math.PI / 2), () => leaf(s > 0 ? -W / 2 + 0.02 : 0.02, s > 0 ? -0.02 : W / 2 - 0.02, 0));
  }
}

/** a shop gate of `kind`, shut or open; `near`: the full model, else the far one */
export function shopGate(kind: number, open: boolean, near: boolean): Kit {
  const k = new Kit(), W = SHOP_W, y0 = OPEN_Y0, y1 = OPEN_Y1;
  switch (kind) {
    case 0: case 1: {
      // the curtain from its box to the ground, or rolled up into it
      const head = y1 - 0.25;
      roller(k, W, near, open ? head - 0.07 : y0);
      if (!open) {
        k.box(0, y0 + 0.06, -0.05, W, head - y0 - 0.06, 0.012, kind === 0 ? PUNCHED : PAINT);
        // a roller shutter's slats stand out a little, every 75 mm
        if (kind === 1 && near) for (let y = y0 + 0.1; y < head - 0.02; y += 0.075) k.box(0, y, -0.058, W, 0.014, 0.008, PAINT);
      }
      break;
    }
    case 2: {
      // frameless glass: doors a metre each in the middle, fixed panes either side on a wide front
      const doorW = Math.min(1.0, W / 2), side = (W - 2 * doorW) / 2;
      const panes: [number, number, boolean][] = [[-doorW, 0, true], [0, doorW, true]];
      if (side > 0.25) panes.push([-W / 2, -doorW, false], [doorW, W / 2, false]);
      k.box(0, y1 - 0.06, -0.03, W + 0.04, 0.06, 0.06, STEEL);
      k.box(0, 0, -0.03, W + 0.04, y0, 0.08, STEEL);
      for (const [x0, x1, door] of panes) {
        k.box((x0 + x1) / 2, y0, -0.025, x1 - x0 - 0.012, y1 - 0.06 - y0, 0.012, GLASS_S);
        if (!near) continue;
        // patch fittings at the doors' corners, the handles: long steel bars on stand-offs near the meeting edges
        if (door) {
          const xe = x0 < 0 ? x1 - 0.13 : x0 + 0.13;
          for (const y of [y0 + 0.05, y1 - 0.13]) k.box(x0 < 0 ? x0 + 0.08 : x1 - 0.08, y, -0.04, 0.16, 0.07, 0.035, STEEL);
          k.add(new THREE.CylinderGeometry(0.016, 0.016, 1.3, 10), at(xe, 1.2, -0.11), STEEL);
          for (const y of [0.62, 1.78]) k.add(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 6), at(xe, y, -0.07, Math.PI / 2), STEEL);
        }
      }
      break;
    }
    case 3: {
      k.box(0, y0, -0.02, W + 0.06, 0.03, 0.05, GALV);
      pair(k, W, open, (x0, x1, z) => lattice(k, x0, x1, y0 + 0.03, y1 - 0.03, z, near));
      if (!open && near) { k.box(0.17, 0.92, -0.07, 0.3, 0.36, 0.05, GALV); k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), at(0.17, 1.1, -0.1, Math.PI / 2), BRASS); }
      break;
    }
    default: {
      pair(k, W, open, (x0, x1, z) => ribbed(k, x0, x1, y0 + 0.02, y1 - 0.03, z, near));
      if (!open && near) {
        // the hasp across the meeting edges, two padlocks on it
        k.box(0, 1.05, -0.075, 0.34, 0.06, 0.02, DARK);
        for (const [x, y] of [[-0.06, 1.0], [0.07, 0.86]]) {
          k.box(x, y - 0.06, -0.09, 0.07, 0.06, 0.03, BRASS);
          k.add(new THREE.TorusGeometry(0.025, 0.006, 4, 8, Math.PI), at(x, y, -0.09), STEEL);
        }
      }
    }
  }
  return k;
}
