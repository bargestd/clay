// The poles of the power lines placed in the editor (src/render/powerLines.ts), one model for each look that stands
// anywhere (its kind, arrangement and wire count: src/data/powerLines.ts layoutOf), made the first time it is asked for
// and kept. Made in the street furniture's vertex format (src/render/props.ts Model: colour, tint, glow) so they are
// drawn with the props' material and program, nothing new compiled. The model stands at its kind's reference height;
// an instance is stretched to its line's height.
//   - wood: a round pole tapering a little, the green-grey of pressure-treated timber, a galvanised cross-arm;
//   - concrete: a square pole tapering to the top, its faces along and across the line, as ECG's prestressed ones
//     (Kobina, 7 Nov 2026: "concrete poles are square prisms shapes with larger bases and smaller tops");
//   - city: the city's utility pole (props.ts utilityPole), as the city's lines have it with three wires; its shaft
//     with other arms for other wires;
//   - pylon: a steel lattice tower: four legs splayed at the foot, braced crosswise in panels, arms of two chords to a
//     tip, insulator strings hanging from them, an earth peak.
// Triangles: a wooden or concrete pole 60 to 200, the city's 130 to 250, a tower 1,200 to 2,600 (few: one every 300 m).
import * as THREE from 'three';
import { C, Model, utilityPole, V } from './props';
import { INSULATOR_UP, layoutOf, POLE_SPECS, type PoleKind, type WireArrange } from '../data/powerLines';

const TREATED = 0x6f7a5a, CONCRETE = 0xb2aea5, STEEL = 0x8f9391, GLASS = 0x7f9a8c;

function shaft(m: Model, kind: PoleKind, timber: boolean): void {
  const H = POLE_SPECS[kind].ref;
  if (kind === 'wood') m.tube(V(0, 0, 0), V(0, H, 0), 0.14, 0.105, 8, TREATED, true);
  else if (kind === 'concrete') squareTaper(m, H, 0.15, 0.08, CONCRETE);
  else if (kind === 'city') m.tube(V(0, 0, 0), V(0, H, 0), timber ? 0.13 : 0.15, timber ? 0.11 : 0.09, 6, timber ? C.timber : C.concrete, true);
}

/** a square pole from half-width b0 at the foot to b1 at the top (m), its faces across (x) and along (z) the line, its
 *  top closed */
export function squareTaper(m: Model, H: number, b0: number, b1: number, hex: number): void {
  const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  for (let i = 0; i < 4; i++) {
    const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4];
    // (wound so the face looks out)
    m.quad(V(ax * b0, 0, az * b0), V(bx * b0, 0, bz * b0), V(bx * b1, H, bz * b1), V(ax * b1, H, az * b1), hex);
  }
  m.quad(V(b1, H, b1), V(b1, H, -b1), V(-b1, H, -b1), V(-b1, H, b1), hex);
}

/** a steel member between two points */
const member = (m: Model, a: THREE.Vector3, b: THREE.Vector3, r = 0.07) => m.tube(a, b, r, r, 3, STEEL);

/** a lattice tower's body: legs from a splayed foot to a waist under the lowest arm, straight on to the peak, panels
 *  braced crosswise on all four faces */
function towerBody(m: Model, H: number, waist: number): void {
  const foot = 4.2, w = 1.05, top = 0.85;
  const halfAt = (y: number) => (y <= waist ? foot + (w - foot) * (y / waist) : w + (top - w) * ((y - waist) / (H - 2 - waist)));
  const levels: number[] = [];
  for (let y = 0; y < waist - 0.1; y += Math.max(2.5, waist / 6)) levels.push(y);
  for (let y = waist; y < H - 2 - 0.1; y += 3.2) levels.push(y);
  levels.push(H - 2);
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
  for (let i = 0; i + 1 < levels.length; i++) {
    const y0 = levels[i], y1 = levels[i + 1], h0 = halfAt(y0), h1 = halfAt(y1);
    for (let c = 0; c < 4; c++) {
      const [sx, sz] = corners[c], [tx, tz] = corners[(c + 1) % 4];
      const a0 = V(sx * h0, y0, sz * h0), a1 = V(sx * h1, y1, sz * h1), b0 = V(tx * h0, y0, tz * h0), b1 = V(tx * h1, y1, tz * h1);
      member(m, a0, a1, i < 2 ? 0.11 : 0.09);                       // the leg
      member(m, a0, b1, 0.05); member(m, b0, a1, 0.05);              // the cross
      member(m, a1, b1, 0.05);                                       // the panel's top
    }
  }
  // the peak the earth wire runs over
  const t = halfAt(H - 2);
  for (const [sx, sz] of corners) member(m, V(sx * t, H - 2, sz * t), V(0, H + 0.3, 0), 0.06);
}

/** an arm of a tower: a lower chord either side to the tip, an upper one over them */
function towerArm(m: Model, h: number, from: number, to: number, body: number): void {
  const tip = Math.abs(from) > Math.abs(to) ? from : to, side = Math.sign(tip), root = side * body;
  for (const z of [-0.6, 0.6]) {
    member(m, V(root, h, z), V(tip, h, 0), 0.06);
    member(m, V(root, h + 1.6, z * 0.6), V(tip, h + 0.1, 0), 0.05);
  }
  // (a beam through the body, H-frame fashion: its other half)
  if (Math.sign(from) !== Math.sign(to) && from !== 0 && to !== 0) towerArm(m, h, Math.abs(from) > Math.abs(to) ? to : from, 0, body);
}

/** a pole of a kind, as its wires are hung */
export function powerPole(kind: PoleKind, arrange: WireArrange, wires: number, timber: boolean): Model {
  const L = layoutOf(kind, arrange, wires);
  if (!L.arms.length && !L.holds.length && kind === 'city') return utilityPole(timber, false);
  const m = new Model(), H = POLE_SPECS[kind].ref;
  if (kind === 'pylon') {
    const lowest = Math.min(...L.arms.map((a) => a.h), H - 6);
    towerBody(m, H, Math.max(8, lowest - 1.5));
    for (const a of L.arms) towerArm(m, a.h, a.from, a.to, 1.0);
    for (const h of L.holds) {
      // a string of glass discs hanging from the arm's tip, its yoke at the foot
      m.tube(V(h.off, h.h - 0.1, 0), V(h.off, h.h - 2.3, 0), 0.13, 0.13, 6, GLASS);
      m.box(h.off, h.h - 2.38, 0, 0.5, 0.08, 0.12, STEEL);
    }
    return m;
  }
  shaft(m, kind, timber);
  for (const a of L.arms) {
    m.box((a.from + a.to) / 2, a.h, 0, a.to - a.from, 0.1, 0.1, C.galvDark);
    // (a long arm braced to the pole either side)
    if (a.to - a.from > 1.7) for (const s of [-1, 1]) {
      const reach = s < 0 ? Math.max(a.from + 0.3, -0.75) : Math.min(a.to - 0.3, 0.75);
      if (Math.abs(reach) > 0.3) m.tube(V(0, a.h - 0.65, 0.06), V(reach, a.h - 0.05, 0.06), 0.025, 0.025, 4, C.galvDark);
    }
  }
  if (L.rack) m.box(0.14, (L.rack[0] + L.rack[1]) / 2, 0, 0.05, L.rack[0] - L.rack[1], 0.08, C.galvDark);
  // (a pin or post from the arm's top, or the pole's, to where its wire rests: src/data/powerLines.ts INSULATOR_UP)
  const up = kind === 'concrete' ? INSULATOR_UP.post : INSULATOR_UP.pin;
  for (const h of L.holds) {
    const base = h.h >= H - 0.01 ? h.h : h.h + 0.05, top = h.h >= H - 0.01 ? h.h + up - 0.03 : h.h + up;
    if (h.kind === 'pin') m.box(h.off, (base + top) / 2, 0, 0.08, top - base, 0.08, C.insulator);
    else m.box(h.off + 0.02, h.h, 0, 0.09, 0.11, 0.09, C.insulator);
  }
  // (the city's pole keeps its low-voltage bracket and box)
  if (kind === 'city') m.box(0.0, 6.1, 0.2, 0.42, 0.55, 0.32, C.galvDark);
  return m;
}

/** a street lamp on a pole, reaching over the line's left: its own instances, at its own height whatever the pole's */
export function poleLamp(): Model {
  const m = new Model();
  m.tube(V(0.1, 6.6, 0), V(1.0, 6.85, 0), 0.03, 0.03, 4, C.galv);
  m.box(1.15, 6.8, 0, 0.4, 0.12, 0.3, C.galvDark, { faces: { ny: [C.lampLens, 0, 1] } });
  return m;
}
