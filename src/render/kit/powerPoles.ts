// Power line poles close up, on High and Ultra (Quality.powerNear; Kobina, 7 Nov 2026: "the quality of the poles
// (concrete and green wood) and lines are good for low and medium and far view on high and ultra. let's upgrade them to
// be high quality when up near and up close for high and ultra", with his photographs of Accra's green treated poles,
// an ECG concrete pole and stranded aluminium conductor). In the props kit's surfaces (build.ts: scanned textures, one
// program with the street lights', streetMaterial.ts), made once a session per look and height, instanced on the poles
// near the camera (src/render/powerLines.ts); further off the street furniture's models (src/render/powerPoles.ts) stand.
// Metres, Y up, standing on y = 0, as the far models: +X across the line to its left, Z along it.
//   timber:   a round pole of pressure-treated wood, green-grey, its grain and checks running its length (the canoes'
//             timber scan, stained: kit/material.ts), not quite round and not quite straight as a log is, its
//             top sawn flat; a galvanised channel cross-arm bolted to its side and braced, brown porcelain pin
//             insulators on steel pins (his third and fourth photographs);
//   concrete: a square pole tapering from 30 cm at the foot to 16 cm at the top, its edges chamfered, a row of bolt
//             holes down the faces along the line (his note: "concrete poles are square prisms shapes with larger bases
//             and smaller tops"; his second photograph), a galvanised angle cross-arm on braces, brown line post
//             insulators of six sheds;
//   both:     the street mains one above another on brown porcelain shackles, each in its D-iron, on a strap down the
//             pole (his fifth photograph);
//   a lamp:   a galvanised pipe bracket curving out and up from a plate on the pole to a street light's head, its lens
//             lit at night by the street program.
// Each wire rests where src/data/powerLines.ts layoutOf says (INSULATOR_UP over the arm's middle), so the place worker's
// wires and the cables close up meet these insulators. Triangles: a pole 1,500 to 4,500, a lamp about 400.
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './build';
import { luminaire } from './poles';
import { layoutOf, POLE_SPECS, type WireArrange } from '../../data/powerLines';

/** the kinds of pole that have a model close up */
export type NearKind = 'wood' | 'concrete';
export const hasNear = (kind: string): kind is NearKind => kind === 'wood' || kind === 'concrete';

// (the canoes' timber scan, stained the treatment's green: its grain, knots and checks show through, rough and matte;
// Kobina, 7 Nov 2026: the painted board's was glossy)
const TREATED: Surf = { layer: L.timber, paint: 1, tint: 0x8ea47c };
const SAWN: Surf = { layer: L.timber, tint: 0xd6d0b4 };
const CONCRETE: Surf = { layer: L.concrete, tint: 0xd2cec6 };
const HOLE: Surf = { layer: L.concrete, tint: 0x262422 };
const GALV: Surf = { layer: L.steel, metal: 0.7, tint: 0xdedcd6 };
const PORCELAIN: Surf = { layer: L.plastic, paint: 1, tint: 0x6e321e };
const TAG: Surf = { layer: L.steel, metal: 0.6, tint: 0xeeeeea };

/** the pole's half-width (m) at height y: the timber's radius, the concrete's half side */
const half = (kind: NearKind, y: number, H: number): number =>
  kind === 'wood' ? 0.15 + (0.105 - 0.15) * Math.max(0, y / H) : 0.15 + (0.08 - 0.15) * Math.max(0, y / H);

/** a timber pole: 16 sides, 10 rows, its radius and line wandering a little; the grain along it */
function timber(k: Kit, H: number): void {
  const y0 = -0.4, len = H - y0;
  const g = new THREE.CylinderGeometry(0.105, half('wood', y0, H), len, 16, 10, true);
  const pos = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i) + len / 2 + y0, phi = Math.atan2(x, z), r = Math.hypot(x, z);
    const wob = 1 + 0.03 * Math.sin(3 * phi + y * 0.45) + 0.018 * Math.sin(5 * phi - y * 1.1);
    pos.setXYZ(i, x * wob + 0.03 * Math.sin((y / H) * Math.PI), y, z * wob);
    // (the planks' grain runs along its u: along the pole; 2 m a tile)
    uv.setXY(i, y / 2, (uv.getX(i) * 2 * Math.PI * r) / 2);
  }
  // the top sawn flat, the end grain paler (Kobina, 7 Nov 2026: "it should be flat, saving triangles"): a fan over the
  // shaft's own top ring (its first 16 vertices, as wobbled), 14 triangles
  const cap: number[] = [];
  for (let j = 1; j + 1 < 16; j++) for (const v of [0, j, j + 1]) cap.push(pos.getX(v), pos.getY(v), pos.getZ(v));
  const top = new THREE.BufferGeometry();
  top.setAttribute('position', new THREE.Float32BufferAttribute(cap, 3));
  k.add(g, new THREE.Matrix4(), TREATED, 'raw');
  k.add(top, new THREE.Matrix4(), SAWN);
  // the pole's number on a small aluminium tag, as ECG's carry
  k.boxM(at(-0.152, 2.6, 0), 0.004, 0.11, 0.07, TAG);
}

/** a concrete pole: a square frustum, its four edges chamfered, the top closed, bolt holes through it along the line */
function concrete(k: Kit, H: number): void {
  const y0 = -0.4, ch = 0.014;
  const ring = (y: number) => {
    const b = half('concrete', y, H), c = (ch * b) / 0.15;
    return ([[b, -b + c], [b, b - c], [b - c, b], [-b + c, b], [-b, b - c], [-b, -b + c], [-b + c, -b], [b - c, -b]] as const).map(([x, z]) => new THREE.Vector3(x, y, z));
  };
  const lo = ring(y0), hi = ring(H), p: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let j = 0; j < 8; j++) {
    const j2 = (j + 1) % 8;
    // (wound to face out: round the ring clockwise seen from above, the foot first)
    tri(lo[j], hi[j2], lo[j2]); tri(lo[j], hi[j], hi[j2]);
  }
  for (let j = 1; j + 1 < 8; j++) tri(hi[0], hi[j + 1], hi[j]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  k.add(g, new THREE.Matrix4(), CONCRETE);
  // the bolt holes, a quarter metre apart from 1 m up, through the faces along the line (a dark square either side)
  for (let y = 1.0; y < H - 0.25; y += 0.25) k.boxM(at(0, y, 0), 0.026, 0.026, 2 * half('concrete', y, H) + 0.004, HOLE);
}

/** a porcelain pin insulator on its steel pin, its foot at y (the wire in its top groove 0.14 m up) */
function pin(k: Kit, x: number, y: number, z: number): void {
  k.cyl(x, y - 0.01, z, 0.012, 0.012, 0.03, 6, GALV);
  k.lathe(x, y + 0.012, z, [[0.016, 0], [0.03, 0.004], [0.058, 0.028], [0.06, 0.034], [0.03, 0.042], [0.07, 0.07], [0.072, 0.076],
    [0.04, 0.086], [0.035, 0.11], [0.028, 0.116], [0.028, 0.126], [0.036, 0.131], [0.028, 0.146], [0.001, 0.148]], 14, PORCELAIN);
}

/** a line post insulator of six sheds (concrete lines), its foot at y, its clamp 0.29 m up */
function post(k: Kit, x: number, y: number, z: number): void {
  k.cyl(x, y - 0.005, z, 0.04, 0.034, 0.03, 10, GALV);
  const prof: [number, number][] = [[0.026, 0]];
  for (let i = 0; i < 6; i++) {
    const s = 0.012 + i * 0.038, r = i % 2 ? 0.05 : 0.062;
    prof.push([0.026, s], [r, s + 0.008], [r - 0.004, s + 0.014], [0.026, s + 0.024]);
  }
  prof.push([0.026, 0.25], [0.001, 0.252]);
  k.lathe(x, y + 0.025, z, prof, 10, PORCELAIN);
  // the clamp the wire lies in
  k.boxM(at(x, y + 0.29, z), 0.07, 0.03, 0.06, GALV);
}

/** a shackle insulator in its D-iron, beside the pole at x (the pole's face at `face`), its middle at y */
function shackle(k: Kit, face: number, x: number, y: number): void {
  for (const dy of [-0.048, 0.048]) k.boxM(at((face + x + 0.05) / 2, y + dy, 0), x + 0.05 - face, 0.006, 0.04, GALV);
  k.cyl(x, y - 0.055, 0, 0.007, 0.007, 0.11, 6, GALV);
  k.lathe(x, y - 0.04, 0, [[0.012, 0], [0.036, 0], [0.038, 0.008], [0.03, 0.02], [0.026, 0.04], [0.03, 0.06], [0.038, 0.072], [0.036, 0.08], [0.012, 0.08]], 12, PORCELAIN);
}

/** a brace, a flat bar between two points */
const brace = (k: Kit, a: THREE.Vector3, b: THREE.Vector3) => k.bar(a, b, 0.012, 4, GALV);

/**
 * The pole of a line close up: its kind, its wires' arrangement and count (src/data/powerLines.ts layoutOf), its
 * height (m; the arms and the wires' places stretch with it, the insulators and the steel do not).
 */
export function powerPoleNear(kind: NearKind, arrange: WireArrange, wires: number, height: number): Kit {
  const k = new Kit(), ref = POLE_SPECS[kind].ref, sc = height / ref, H = height, L = layoutOf(kind, arrange, wires);
  if (kind === 'wood') timber(k, H); else concrete(k, H);
  for (const a of L.arms) {
    const y = a.h * sc, face = half(kind, y, H) + 0.004, len = a.to - a.from, mid = (a.from + a.to) / 2;
    if (kind === 'wood') {
      // a channel, its web on the pole's side, its flanges away; the insulators on its top flange
      k.boxM(at(mid, y, -face), len, 0.1, 0.008, GALV);
      for (const dy of [-0.046, 0.046]) k.boxM(at(mid, y + dy, -face - 0.025), len, 0.008, 0.05, GALV);
    } else {
      // an angle: one leg on the pole's face, the other along its top
      k.boxM(at(mid, y, -face), len, 0.075, 0.008, GALV);
      k.boxM(at(mid, y + 0.034, -face - 0.0375), len, 0.008, 0.075, GALV);
    }
    // the bolt through the pole, a washer and nut either side
    k.add(new THREE.CylinderGeometry(0.009, 0.009, 2 * face + 0.08, 6), at(0, y, 0, Math.PI / 2), GALV);
    for (const z of [-face - 0.03, face + 0.012]) k.boxM(at(0, y, z), 0.05, 0.05, 0.008, GALV);
    // braced to the pole below, either side it reaches more than 0.45 m
    for (const s of [-1, 1]) {
      const reach = s < 0 ? -a.from : a.to;
      if (reach < 0.45) continue;
      const out = s * Math.min(0.62, reach - 0.12);
      brace(k, new THREE.Vector3(out, y - 0.045, -face - 0.025), new THREE.Vector3(s * 0.05, y - 0.62, -half(kind, y - 0.62, H) - 0.008));
    }
  }
  if (L.rack) {
    const top = L.rack[0] * sc, bot = L.rack[1] * sc, face = half(kind, (top + bot) / 2, H);
    k.boxM(at(face + 0.003, (top + bot) / 2, 0), 0.006, top - bot + 0.08, 0.05, GALV);
  }
  for (const h of L.holds) {
    const y = h.h * sc;
    if (h.kind === 'shackle') { shackle(k, half(kind, y, H) + 0.006, h.off, y); continue; }
    // (on the pole's top: one wire alone)
    const onTop = h.h >= ref - 0.01, z = onTop ? 0 : kind === 'wood' ? -half(kind, y, H) - 0.029 : -half(kind, y, H) - 0.04;
    const foot = onTop ? H + 0.02 : kind === 'wood' ? y + 0.05 : y + 0.038;
    if (kind === 'wood') pin(k, h.off, foot, z); else post(k, h.off, foot, z);
  }
  return k;
}

/** a street lamp on a pole, reaching over +X: a plate on the pole, a pipe curving out and up, the head pointing on */
export function poleLampNear(): Kit {
  const k = new Kit(), y = 6.4;
  k.boxM(at(0.118, y, 0), 0.012, 0.3, 0.12, GALV);
  for (const dy of [-0.1, 0.1]) k.add(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 6), at(0.13, y + dy, 0, 0, 0, Math.PI / 2), GALV);
  const pts = [[0.12, y], [0.42, y + 0.16], [0.82, y + 0.42], [1.2, y + 0.55], [1.5, y + 0.58]].map(([x, yy]) => new THREE.Vector3(x, yy, 0));
  k.tube(pts, 0.024, 8, GALV, 14);
  // (the kit's head, its length along -Z from its neck, turned to run on along +X and tipped up 5 degrees)
  k.within(at(1.5, y + 0.58, 0, 0, 0, 0.09), () => luminaire(k, 'curved', at(0, 0, 0, 0, -Math.PI / 2, 0, 0.85, 0.85, 0.85), true));
  return k;
}
