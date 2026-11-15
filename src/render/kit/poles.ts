// Street lights and traffic signal poles at the game's quality (Kobina, 21 Oct 2026: "the ones we have look toyish and
// only good for low-medium", with six reference pictures): round poles of painted steel, white for the street lights and
// green for the corner signal posts, the masts over the road bare galvanised steel, in the props kit's surfaces (material.ts: the painted steel scan with its chips and rust),
// made once a session per variant and level and instanced wherever they stand (src/render/streetLights.ts,
// src/traffic/signalPoles.ts). Metres, Y up, front towards -Z, standing on y = 0.
//
// Street light: two styles of bracket, one or two arms with a head each, with or without a solar panel on top.
//   curved: arms that spring from the pole below its top and sweep out and up to a long flat luminaire (his first
//           picture, left, and the third);
//   angled: straight arms raked up 19 degrees to a slim LED head (his first picture, right, and the second).
//   The first arm reaches towards -Z, which the placement turns over the road; a second reaches towards +Z.
// Signal pole: 'over', a pole of bare galvanised steel with an arm reaching +X over the carriageway (its heads face -Z, the traffic, so +X is
//   the drivers' left from the right-hand kerb), long enough for 2 to 4 heads 2.2 m apart (his fifth picture), held by
//   a tie rod, the heads' feet 5.2 m over the road;
//   'corner', a post whose heads stand round it on brackets, facing any way.
// Signal head: a black housing with three lenses under visors and a black backplate edged in white; 'hung' under an arm
//   (its origin on the arm's axis) or on a 'bracket' at a post (its origin on the post's axis). The heads are instances
//   of their own (each shows its own approach's lights), so a pole carries none.
// Lenses carry their kind in the metal byte (LENS): the street program (streetMaterial.ts) lights them.
import * as THREE from 'three';
import { Kit, L, at, type Surf } from './build';

export type LightStyle = 'curved' | 'angled';
export interface LightSpec { style: LightStyle; heads: 1 | 2; solar: boolean }

/** a lens's kind, in its vertices' metal byte: a street lamp's (lit in the instance's colour at night), a signal's */
export const LENS = { lamp: 250, red: 251, amber: 252, green: 253 } as const;

/** the paints, as Kobina asked: white street lights, green signals (Accra's dark green, chipped to the steel) */
export const PAINT = { white: 0xeeece6, green: 0x1d4a2c } as const;
// (the painted sheet's scan, whole paint: the painted steel's chips read as speckles on the dark green)
const paint = (tint: number): Surf => ({ layer: L.sheetPainted, paint: 1, tint, metal: 0.7 });
const GALV: Surf = { layer: L.galvanised, metal: 0.85 };
const CONCRETE: Surf = { layer: L.concrete };
const BODY_LIGHT: Surf = { layer: L.steelPaint, paint: 1, tint: 0xd8d7d2, metal: 0.6 };
const BODY_DARK: Surf = { layer: L.steelPaint, paint: 1, tint: 0x2f3134, metal: 0.6 };
const HOUSING: Surf = { layer: L.plastic, paint: 1, tint: 0x0f1011 };
const EDGE: Surf = { layer: L.plastic, paint: 1, tint: 0xe8e8e4 };
const CELLS: Surf = { layer: L.plastic, paint: 1, tint: 0x16223f, metal: 0.3 };
const lens = (id: number, tint: number): Surf => ({ layer: L.plastic, paint: 0, tint, metal: id / 255 });

const Y = new THREE.Vector3(0, 1, 0);

/** a tapered rod from a to b, radius r0 at a and r1 at b */
function taper(k: Kit, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg: number, s: Surf, caps = false): void {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), new THREE.Vector3(1, 1, 1));
  k.add(new THREE.CylinderGeometry(r1, r0, len, seg, 1, !caps), m, s, { su: 2 * Math.PI * Math.max(r0, r1), sv: len });
}

/** a rounded rectangle (w x h, corner radius r), counter-clockwise, about the origin */
function rounded(w: number, h: number, r: number, steps = 3): [number, number][] {
  const out: [number, number][] = [];
  const c: [number, number, number][] = [[w / 2 - r, -h / 2 + r, -Math.PI / 2], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI]];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= steps; i++) {
    const a = a0 + (i / steps) * (Math.PI / 2);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** the pole's foot: a concrete plinth to the ground below, a base plate with its bolts, a shroud over the joint */
function foot(k: Kit, r: number, s: Surf, near: boolean): void {
  k.cyl(0, -0.4, 0, r * 2.6, r * 2.4, 0.46, near ? 12 : 6, CONCRETE);
  if (!near) return;
  k.cyl(0, 0.06, 0, r * 1.9, r * 1.9, 0.025, 12, GALV);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    k.cyl(Math.cos(a) * r * 1.55, 0.085, Math.sin(a) * r * 1.55, 0.016, 0.016, 0.04, 6, GALV);
  }
  k.cyl(0, 0.085, 0, r * 1.22, r * 1.12, 0.3, 16, s);
}

/** the street lamp's head at the end of an arm, its lens underneath; `m` puts its neck on the arm's end, its length
 *  running along -Z */
export function luminaire(k: Kit, style: LightStyle, m: THREE.Matrix4, near: boolean): void {
  k.within(m, () => {
    if (style === 'curved') {
      // a long paddle, narrow at the neck: his first picture's (left) and third's grey heads
      const outline: [number, number][] = [[-0.06, 0], [-0.13, 0.12], [-0.17, 0.34], [-0.165, 0.58], [-0.12, 0.76], [-0.05, 0.82],
        [0.05, 0.82], [0.12, 0.76], [0.165, 0.58], [0.17, 0.34], [0.13, 0.12], [0.06, 0]];
      k.extrude(outline, 0.1, at(0, -0.06, 0, -Math.PI / 2), BODY_LIGHT, near ? 0.018 : 0);
      if (near) k.extrude(outline.map(([x, y]) => [x * 0.62, 0.2 + y * 0.66]), 0.035, at(0, 0.035, 0, -Math.PI / 2), BODY_LIGHT, 0.012);
      // (the lens below the body's bevel, which reaches 0.018 under it)
      k.extrude(outline.map(([x, y]) => [x * 0.8, 0.12 + y * 0.82]), 0.012, at(0, -0.092, 0, -Math.PI / 2), lens(LENS.lamp, 0xf1ebd6));
    } else {
      // a slim flat LED head on a neck clamped over the arm: his first picture's (right) and second's
      if (near) k.add(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), at(0, 0, -0.06, Math.PI / 2), BODY_DARK);
      k.extrude(rounded(0.3, 0.6, 0.05, near ? 3 : 1).map(([x, y]) => [x, y + 0.42]), 0.075, at(0, -0.045, 0, -Math.PI / 2), BODY_DARK, near ? 0.012 : 0);
      if (near) for (let i = 0; i < 5; i++) k.box(0, 0.03, -0.24 - i * 0.075, 0.24, 0.018, 0.012, BODY_DARK);           // fins
      k.extrude(rounded(0.25, 0.48, 0.035, near ? 2 : 1).map(([x, y]) => [x, y + 0.43]), 0.01, at(0, -0.068, 0, -Math.PI / 2), lens(LENS.lamp, 0xf4f4f0));
    }
  });
}

/** a street light; `near`: the full model (the far one is the outline: a few hundred triangles less) */
export function streetLight(spec: LightSpec, near: boolean): Kit {
  const k = new Kit(), WHITE = paint(PAINT.white);
  const sides = near ? 16 : 6, armSides = near ? 10 : 4;
  foot(k, 0.11, WHITE, near);
  if (spec.style === 'curved') {
    // (the arms spring from just under the top, as on his first picture)
    const top = spec.solar ? 10.3 : 9.5, y0 = 9.0;
    k.cyl(0, 0.08, 0, 0.11, 0.07, top - 0.08, sides, WHITE, false);
    k.cyl(0, top, 0, 0.07, 0.035, 0.12, sides, WHITE);                                                // the cap
    if (near) k.cyl(0, y0 - 0.12, 0, 0.088, 0.088, 0.24, sides, WHITE);                                 // the arms' collar
    for (const dz of spec.heads === 2 ? [-1, 1] : [-1]) {
      const pts = [[0, y0, 0], [0, y0 + 0.42, 0.22], [0, y0 + 0.8, 0.75], [0, y0 + 0.97, 1.45], [0, y0 + 0.98, 2.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z * dz));
      if (near) k.tube(pts, 0.045, armSides, WHITE, 14);
      else for (let i = 0; i + 1 < pts.length; i += 2) taper(k, pts[i], pts[Math.min(pts.length - 1, i + 2)], 0.045, 0.045, armSides, WHITE);
      // the head, its neck over the arm's end, tipped up 5 degrees as fitted
      luminaire(k, 'curved', at(0, y0 + 0.98, dz * 2.0, dz * 0.09, dz > 0 ? Math.PI : 0), near);
    }
  } else {
    const top = 9.35, y0 = 8.95, rake = (19 * Math.PI) / 180, len = 1.9;
    k.cyl(0, 0.08, 0, 0.105, 0.068, top - 0.08, sides, WHITE, false);
    k.cyl(0, top, 0, 0.068, 0.068, 0.04, sides, WHITE);
    if (near) k.box(0, y0 - 0.25, 0, 0.17, 0.42, 0.17, WHITE);                                           // the arms' socket
    for (const dz of spec.heads === 2 ? [-1, 1] : [-1]) {
      const a = new THREE.Vector3(0, y0, 0), b = new THREE.Vector3(0, y0 + Math.sin(rake) * len, dz * Math.cos(rake) * len);
      taper(k, a, b, 0.042, 0.036, armSides, WHITE);
      if (near) {
        // a gusset under the arm, as on his pictures' brackets
        taper(k, new THREE.Vector3(0, y0 - 0.5, 0), new THREE.Vector3(0, y0 + Math.sin(rake) * 0.62, dz * Math.cos(rake) * 0.62), 0.022, 0.022, 6, WHITE);
      }
      luminaire(k, 'angled', at(b.x, b.y, b.z, dz * rake * 0.6, dz > 0 ? Math.PI : 0), near);
    }
  }
  if (spec.solar) {
    // a panel over the top on a short mast, tipped 15 degrees to the sky
    const y = spec.style === 'curved' ? 10.45 : 9.45;
    k.cyl(0, y - 0.1, 0, 0.04, 0.04, 0.4, near ? 8 : 4, GALV);
    k.boxM(at(0, y + 0.38, 0, 0.26), 1.32, 0.04, 0.82, GALV);
    k.boxM(at(0, y + 0.405, 0, 0.26), 1.26, 0.012, 0.76, CELLS);
    if (near) k.box(0.0, 3.0, 0.12, 0.3, 0.42, 0.16, WHITE);                                             // the battery box
  }
  if (near) k.box(0, 0.75, 0.098, 0.1, 0.42, 0.012, WHITE);                                             // the access door, on the back
  return k;
}

// ------------------------------------------------------------------ signals
/** an over-road pole: its arm's height, and where its k-th head hangs (x along the arm, one over each lane) */
export const OVER = { armY: 6.6, headX: (k: number) => 2.5 + 2.2 * k, armLen: (sets: number) => 2.5 + 2.2 * (sets - 1) + 0.7 } as const;
/** a corner post: its height, and the height of its heads' middles */
export const CORNER = { top: 3.7, headY: 2.75 } as const;

/** a signal pole: 'over' with an arm for `sets` heads (2 to 4), bare galvanised steel (Kobina, 21 Oct 2026: "the over
 *  traffic lights should be made of galvanised steel look"), or a 'corner' post, painted green */
export function signalPole(kind: 'over' | 'corner', sets: number): Kit {
  const k = new Kit(), GREEN = paint(PAINT.green);
  if (kind === 'corner') {
    foot(k, 0.075, GREEN, true);
    k.cyl(0, 0.08, 0, 0.075, 0.065, CORNER.top - 0.08, 14, GREEN, false);
    k.cyl(0, CORNER.top, 0, 0.068, 0.02, 0.07, 14, GREEN);
    k.box(0, 0.7, 0.068, 0.07, 0.3, 0.012, GREEN);
    return k;
  }
  const n = Math.max(2, Math.min(4, sets)), len = OVER.armLen(n), top = OVER.armY + 1.1, ZINC = GALV;
  foot(k, 0.16, ZINC, true);
  k.cyl(0, 0.08, 0, 0.16, 0.11, top - 0.08, 16, ZINC, false);
  k.cyl(0, top, 0, 0.11, 0.04, 0.1, 16, ZINC);
  // the arm, its clamp plate on the pole, its end cap, and a tie rod from the pole's top to the arm
  k.box(0.12, OVER.armY - 0.24, 0, 0.06, 0.48, 0.3, ZINC);
  taper(k, new THREE.Vector3(0.14, OVER.armY, 0), new THREE.Vector3(len, OVER.armY, 0), 0.085, 0.055, 12, ZINC);
  k.add(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 12), at(len, OVER.armY, 0, 0, 0, Math.PI / 2), ZINC);
  taper(k, new THREE.Vector3(0.1, top - 0.15, 0), new THREE.Vector3(len * 0.55, OVER.armY + 0.06, 0), 0.02, 0.02, 6, ZINC);
  k.box(0, 0.75, 0.15, 0.12, 0.45, 0.012, ZINC);
  return k;
}

/** a signal head: 'hung' under an arm (origin on the arm's axis) or on a 'bracket' at a post (origin on its axis);
 *  `near`: the full model (the far one: the housing, its backplate, three lenses and the mount, 150 triangles) */
export function signalHead(mount: 'hung' | 'bracket', near = true): Kit {
  const k = new Kit();
  const cy = mount === 'hung' ? -0.82 : 0, cz = mount === 'hung' ? 0 : -0.3;
  if (!near) {
    k.within(at(0, cy, cz), () => {
      k.boxM(at(0, 0, 0), 0.34, 1.0, 0.24, HOUSING);
      k.boxM(at(0, 0, -0.04), 0.6, 1.2, 0.014, HOUSING);
      for (const [id, tint, y] of [[LENS.red, 0x5a0d0a, 0.31], [LENS.amber, 0x5a3c06, 0], [LENS.green, 0x0b4a2a, -0.31]] as const) {
        k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 8), at(0, y, -0.125, Math.PI / 2), lens(id, tint));
      }
    });
    if (mount === 'hung') k.cyl(0, -0.3, 0, 0.03, 0.03, 0.3, 4, GALV);
    else k.boxM(at(0, 0, -0.1), 0.06, 0.8, 0.14, GALV);
    return k;
  }
  k.within(at(0, cy, cz), () => {
    k.extrude(rounded(0.34, 1.0, 0.06), 0.24, at(0, 0, -0.12), HOUSING, 0.012);
    // the backplate, black, with its white edge behind it
    k.boxM(at(0, 0, -0.05), 0.56, 1.16, 0.014, HOUSING);
    k.boxM(at(0, 0, -0.04), 0.6, 1.2, 0.01, EDGE);
    ([[LENS.red, 0x5a0d0a, 0.31], [LENS.amber, 0x5a3c06, 0], [LENS.green, 0x0b4a2a, -0.31]] as const).forEach(([id, tint, y]) => {
      // (in front of the housing's bevel, which reaches 0.132 out)
      k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 14), at(0, y, -0.142, Math.PI / 2), lens(id, tint));
      k.extrude(Array.from({ length: 14 }, (_, i): [number, number] => {
        const a = i < 7 ? (i / 6) * Math.PI : ((13 - i) / 6) * Math.PI;
        const r = i < 7 ? 0.122 : 0.108;
        return [Math.cos(a) * r, Math.sin(a) * r];
      }), 0.2, at(0, y, -0.33), HOUSING);                                                                  // its visor
      k.add(new THREE.TorusGeometry(0.106, 0.008, 3, 14), at(0, y, -0.141), HOUSING);
    });
  });
  if (mount === 'hung') {
    k.cyl(0, -0.3, 0, 0.028, 0.028, 0.3, 8, GALV);
    k.box(0, -0.33, 0, 0.16, 0.05, 0.1, GALV);
    k.add(new THREE.TorusGeometry(0.095, 0.018, 6, 14), at(0, 0, 0, 0, Math.PI / 2), GALV);               // the clamp round the arm
  } else {
    for (const y of [-0.36, 0.36]) {
      k.add(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14, 1, true), at(0, y, 0), GALV);              // the band round the post
      taper(k, new THREE.Vector3(0, y, -0.07), new THREE.Vector3(0, y, -0.19), 0.022, 0.022, 8, GALV);
      k.box(0, y - 0.04, -0.19, 0.12, 0.08, 0.02, GALV);
    }
  }
  return k;
}
