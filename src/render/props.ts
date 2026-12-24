// Street furniture (M4): low-poly procedural models, one InstancedMesh per model, rebuilt when the set of LOD0 road
// chunks changes. Placements come from the pipeline (roads.py furniture: OSM where mapped, rules elsewhere, M4
// reference pass). Model space: Y up, front = -Z (the pipeline heading), so rotation.y = -heading.
// Vertex attributes: colour, aTint (1 = takes the instance colour: container paint, ad panels, umbrellas) and
// aGlow (1 = lamp, emissive at night).
import * as THREE from 'three';
import { hash32 } from '../core/hash';
import { SHOP_COLOURS } from '../core/shopColours';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { broken } from '../game/broken';
import { DECK, STAND, STAND_H, STAND_PAIR, standScale } from '../gen/stands';
import { viewCull } from './viewCull';

/** a leant pole's lean (src/game/broken.ts leanAt), and its turn about the foot: about the level axis across the way
 *  its top went (up x that way, in three's axes: the way is east dx, north dy) */
const LEAN = { x: 0, y: 0, dx: 0, dy: 0, a: 0 };
const LEAN_Q = new THREE.Quaternion(), LEAN_AXIS = new THREE.Vector3();
export function leanOf(l: { dx: number; dy: number; a: number }, out = LEAN_Q): THREE.Quaternion {
  return out.setFromAxisAngle(LEAN_AXIS.set(-l.dy, 0, -l.dx), l.a);
}

/** roads.py F */
export const PROP = {
  streetlight: 0, streetlightDouble: 1, streetlightSolar: 2, utilityPole: 3, utilityPoleLamp: 4, trafficLight: 5,
  stopSign: 6, giveWaySign: 7, speedSign: 8, nameSign: 9, busStopPole: 10, busShelter: 11, billboardLarge: 12,
  billboardMedium: 13, kioskContainer: 14, kioskSmall: 15, umbrellaStall: 16, speedBump: 17, palm: 18, bollard: 19,
  // M5 building detail (src/gen/buildingDetail.ts BPROP, keep in sync)
  tank: 20, bulkhead: 21, acRoof: 22, solarHeater: 23, solarPanel: 24, dish: 25, rebar: 26, acWall: 27, canopy: 28, awning: 29, sign: 30, shopGate: 31,
  // a speed ramp's warning sign (made with the ramp by the road worker, src/gen/roads.ts rampSigns; no pack holds one)
  // and the asphalt hump the editor may choose instead of the paved ramp (speedBump 17)
  rampSign: 32, speedHump: 33,
  // the yard tanks' stands, one tank or two (src/gen/buildingDetail.ts yardTanks; variant: STAND kind | height step << 2
  // | paint << 6)
  tankStand: 34, tankStand2: 35,
  // a carport inside a gate (src/gen/carports.ts, drawn by src/render/carports.ts)
  carport: 36,
  // a TV dish or Yagi on a building (wasm/accra-aerials place.rs, drawn by src/render/aerials.ts; variant: its bits)
  aerial: 40,
  // the waste bins: a bin (wheelie, small wheelie, plastic, drum), a skip, a heap of bags (wasm/accra-gen bins.rs,
  // drawn by src/render/wasteBins.ts; variant: model, paint, age bits)
  bin: 41, skip: 42, litter: 43,
  // a street light's sign (Kobina, 16 Dec 2026), beside its lamp (src/gen/roads.ts furnEdited; drawn by
  // src/render/ads/stands.ts; variant: picture | width dm << 8 | height dm << 16, heading the lamp's arm)
  lampSign: 44,
  // a shop's goods out in front of it (src/gen/buildingDetail.ts): src/render/trade.ts setFronts draws them
  shopFront: 46,
} as const;
/** a ramp's sign as the collision and the physics know it (src/gen/collide.ts): a speed sign with this variant, which no
 *  speed limit has (wasm/accra-phys lib.rs knocks types 6 to 10 down; a type of its own there would stop a car dead) */
export const RAMP_SIGN_VAR = 254;

export const C = {
  galv: 0x9c9e9b, galvDark: 0x6e7174, concrete: 0xaaa69e, timber: 0x6b5643, black: 0x16171a, darkGrey: 0x3b3d40,
  lampLens: 0xfff2d2, red: 0xb5141c, white: 0xe9e7e0, green: 0x1d6b3c, blue: 0x1f4f9a, solar: 0x1b2740, wood: 0x8a6a48,
  trunk: 0x7d6c5a, frond: 0x4f6d2c, frondDark: 0x3d5622, bump: 0x9a8f6a, bumpPaint: 0xc9a227, insulator: 0xd8d4c8,
  amber: 0xf2a614, sigGreen: 0x27c26a, sigRed: 0xe0281e, glass: 0x2a3138, rust: 0x8c5a3c,
};

// --------------------------------------------------------------------------------------------- modelling kit
export class Model {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; tint: number[] = []; glow: number[] = [];
  private c = new THREE.Color();

  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, hex: number, tint = 0, glow = 0): void {
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
    this.c.setHex(hex);
    for (const p of [a, b, d]) {
      this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z);
      this.col.push(this.c.r, this.c.g, this.c.b); this.tint.push(tint); this.glow.push(glow);
    }
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3, hex: number, tint = 0, glow = 0): void {
    this.tri(a, b, d, hex, tint, glow); this.tri(a, d, e, hex, tint, glow);
  }
  /** box centred at (x, y, z) (y = centre height), optional rotation about X then Y; `faces` overrides per-face colour */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, hex: number,
    o: { tint?: number; glow?: number; rx?: number; ry?: number; bottom?: boolean; faces?: Partial<Record<'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz', [number, number, number]>> } = {}): void {
    const m = new THREE.Matrix4().makeRotationY(o.ry ?? 0).multiply(new THREE.Matrix4().makeRotationX(o.rx ?? 0));
    const v = (a: number, b: number, d: number) => new THREE.Vector3(a * sx / 2, b * sy / 2, d * sz / 2).applyMatrix4(m).add(new THREE.Vector3(x, y, z));
    const P = [v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)];
    const face = (k: 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz', a: number, b: number, d: number, e: number) => {
      const f = o.faces?.[k];
      this.quad(P[a], P[b], P[d], P[e], f ? f[0] : hex, f ? f[1] : o.tint ?? 0, f ? f[2] : o.glow ?? 0);
    };
    face('nz', 1, 0, 3, 2); face('pz', 4, 5, 6, 7); face('nx', 0, 4, 7, 3); face('px', 5, 1, 2, 6); face('py', 3, 7, 6, 2);
    if (o.bottom !== false) face('ny', 0, 1, 5, 4);
  }
  /** tube between two points (n-gon), optional radius taper; caps on request */
  tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, hex: number, capTop = false): void {
    const axis = new THREE.Vector3().subVectors(b, a).normalize();
    const u = Math.abs(axis.y) < 0.95 ? new THREE.Vector3(0, 1, 0).cross(axis).normalize() : new THREE.Vector3(1, 0, 0).cross(axis).normalize();
    const w = new THREE.Vector3().crossVectors(axis, u);
    const ring = (p: THREE.Vector3, r: number) => Array.from({ length: sides }, (_, k) => {
      const t = (k / sides) * Math.PI * 2;
      return p.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r);
    });
    const A = ring(a, r0), B = ring(b, r1);
    for (let k = 0; k < sides; k++) { const k2 = (k + 1) % sides; this.quad(A[k], A[k2], B[k2], B[k], hex); }
    if (capTop) for (let k = 1; k + 1 < sides; k++) this.tri(B[0], B[k], B[k + 1], hex);
  }
  /** flat regular polygon facing -Z (front), centred at (x, y, z) */
  plate(x: number, y: number, z: number, r: number, sides: number, rot: number, hex: number, back = C.galvDark): void {
    const P = Array.from({ length: sides }, (_, k) => {
      const t = rot + (k / sides) * Math.PI * 2;
      return new THREE.Vector3(x + Math.cos(t) * r, y + Math.sin(t) * r, z);
    });
    const c = new THREE.Vector3(x, y, z);
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      this.tri(c, P[k2], P[k], hex);       // front (-Z)
      this.tri(c, P[k], P[k2], back);      // back (+Z)
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function lampHead(m: Model, x: number, y: number, z: number, len = 0.62): void {
  m.box(x, y, z, 0.3, 0.12, len, C.galvDark, { faces: { ny: [C.lampLens, 0, 1] } });
}

function streetlight(kind: 'single' | 'double' | 'solar'): Model {
  const m = new Model();
  const h = kind === 'solar' ? 7 : kind === 'double' ? 10 : 9;
  m.box(0, 0.2, 0, 0.34, 0.4, 0.34, C.concrete);
  m.tube(V(0, 0.4, 0), V(0, h, 0), 0.095, 0.06, 6, C.galv, true);
  const reach = kind === 'solar' ? 1.2 : 1.8;
  for (const dir of kind === 'double' ? [-1, 1] : [-1]) {
    m.tube(V(0, h - 0.25, 0), V(0, h + 0.1, dir * reach), 0.04, 0.035, 5, C.galv);
    lampHead(m, 0, h + 0.05, dir * (reach + 0.2));
  }
  if (kind === 'solar') {
    m.box(0, h + 0.55, 0, 1.25, 0.05, 0.85, C.solar, { rx: 0.3 });
    m.box(0, 3.1, 0.1, 0.32, 0.45, 0.2, C.galvDark);
  }
  return m;
}

export function utilityPole(timber: boolean, lamp: boolean): Model {
  const m = new Model();
  const col = timber ? C.timber : C.concrete;
  m.tube(V(0, 0, 0), V(0, 9.2, 0), timber ? 0.13 : 0.15, timber ? 0.11 : 0.09, 6, col, true);
  m.box(0, 8.55, 0, 1.6, 0.1, 0.1, timber ? C.timber : C.galvDark);         // cross-arm, across the street direction
  for (const x of [-0.62, 0, 0.62]) m.box(x, 8.68, 0, 0.07, 0.16, 0.07, C.insulator);
  m.box(0, 7.4, 0.18, 0.1, 0.1, 0.25, C.galvDark);                           // low-voltage bracket
  m.box(0.0, 6.1, 0.2, 0.42, 0.55, 0.32, C.galvDark);                        // transformer / meter box on some
  if (lamp) {
    m.tube(V(0, 6.6, 0), V(0, 6.85, -1.0), 0.03, 0.03, 4, C.galv);
    lampHead(m, 0, 6.8, -1.15, 0.4);
  }
  return m;
}

function trafficLight(mast: boolean): Model {
  const m = new Model();
  const head = (x: number, y: number, z: number) => {
    m.box(x, y, z + 0.06, 0.52, 1.15, 0.05, C.black);                        // backplate
    m.box(x, y, z, 0.3, 0.95, 0.26, C.darkGrey);
    [[C.sigRed, 0.3], [C.amber, 0], [C.sigGreen, -0.3]].forEach(([c, dy], i) => {
      m.box(x, y + (dy as number), z - 0.14, 0.2, 0.2, 0.03, c as number, { glow: i === 2 ? 1 : 0.15 });
      m.box(x, y + (dy as number) + 0.12, z - 0.2, 0.24, 0.03, 0.12, C.black);   // visor
    });
  };
  if (!mast) {
    m.tube(V(0, 0, 0), V(0, 3.3, 0), 0.065, 0.06, 6, C.darkGrey, true);
    head(0, 2.75, -0.1);
  } else {
    m.tube(V(0, 0, 0), V(0, 6.2, 0), 0.13, 0.1, 8, C.darkGrey, true);
    m.tube(V(0, 5.9, 0), V(4.6, 5.9, 0), 0.07, 0.05, 6, C.darkGrey, true);   // over the carriageway (+X)
    head(3.2, 5.25, -0.1);
    head(0, 2.75, -0.15);
  }
  return m;
}

function postSign(kind: 'stop' | 'giveway' | 'speed' | 'bus' | 'ramp'): Model {
  const m = new Model();
  m.tube(V(0, 0, 0), V(0, 2.5, 0), 0.03, 0.03, 5, C.galv, true);
  const y = 2.15, z = -0.05;
  if (kind === 'stop') { m.plate(0, y, z, 0.4, 8, Math.PI / 8, C.white); m.plate(0, y, z - 0.004, 0.36, 8, Math.PI / 8, C.red); }
  else if (kind === 'giveway') { m.plate(0, y, z, 0.48, 3, -Math.PI / 2, C.red); m.plate(0, y - 0.03, z - 0.004, 0.33, 3, -Math.PI / 2, C.white); }
  else if (kind === 'speed') { m.plate(0, y, z, 0.32, 14, 0, C.red); m.plate(0, y, z - 0.004, 0.26, 14, 0, C.white); }
  // (a speed ramp's: a warning triangle, point up, over its white SPEED RAMP plate)
  else if (kind === 'ramp') {
    m.plate(0, y + 0.12, z, 0.43, 3, Math.PI / 2, C.red); m.plate(0, y + 0.09, z - 0.004, 0.3, 3, Math.PI / 2, C.white);
    m.box(0, y - 0.32, z, 0.6, 0.22, 0.02, C.white, { faces: { nz: [C.white, 0, 0] } }); m.box(0, y - 0.32, z - 0.012, 0.42, 0.05, 0.004, C.black);
  }
  else { m.box(0, 2.3, z, 0.46, 0.46, 0.02, C.blue, { faces: { nz: [C.white, 0, 0] } }); m.box(0, 2.3, z - 0.012, 0.36, 0.36, 0.005, C.blue); }
  return m;
}

function nameSign(): Model {
  const m = new Model();
  for (const x of [-0.75, 0.75]) m.tube(V(x, 0, 0), V(x, 2.7, 0), 0.03, 0.03, 5, C.galv, true);
  m.box(0, 2.4, -0.03, 1.7, 0.42, 0.03, C.green, { tint: 1, faces: { pz: [C.galvDark, 0, 0] } });
  m.box(0, 2.4, -0.05, 1.55, 0.06, 0.005, C.white);        // the lettering band, read from afar
  return m;
}

function busShelter(): Model {
  const m = new Model();
  for (const [x, z] of [[-1.75, -0.7], [1.75, -0.7], [-1.75, 0.75], [1.75, 0.75]]) m.box(x, 1.2, z, 0.07, 2.4, 0.07, C.galv);
  m.box(0, 2.45, 0, 3.8, 0.08, 1.7, C.galv, { tint: 1 });
  m.box(0, 1.35, 0.77, 3.5, 1.5, 0.04, C.glass, { tint: 1 });
  m.box(0, 0.45, 0.45, 2.6, 0.05, 0.4, C.wood);
  m.box(-1.0, 0.22, 0.45, 0.06, 0.44, 0.3, C.galvDark); m.box(1.0, 0.22, 0.45, 0.06, 0.44, 0.3, C.galvDark);
  return m;
}

function billboard(large: boolean): Model {
  const m = new Model();
  const [w, h, y0] = large ? [12, 4, 8] : [6, 3, 3.2];
  if (large) {
    m.tube(V(0, 0, 0), V(0, y0 + 0.2, 0), 0.38, 0.32, 8, C.galvDark, true);
    m.box(0, y0 - 0.25, 0, w * 0.6, 0.2, 0.9, C.galvDark);                   // service walkway
  } else {
    for (const x of [-w / 3, w / 3]) m.box(x, y0 / 2, 0, 0.18, y0, 0.18, C.galvDark);
  }
  // two-faced panel: both faces take the instance colour (the ad), the frame stays steel
  m.box(0, y0 + h / 2, 0, w, h, 0.35, C.galvDark, { faces: { nz: [0xffffff, 1, 0], pz: [0xdddddd, 1, 0] } });
  m.box(0, y0 + h * 0.62, -0.18, w * 0.8, h * 0.18, 0.01, C.white);        // headline band
  m.box(-w * 0.3, y0 + h * 0.3, -0.18, w * 0.25, h * 0.35, 0.01, 0x202020, { tint: 0 });
  m.box(0, y0 + h * 0.62, 0.18, w * 0.8, h * 0.18, 0.01, C.white);
  return m;
}

function kioskContainer(): Model {
  const m = new Model();
  m.box(0, 1.3, 0, 6.06, 2.59, 2.44, 0xffffff, { tint: 1, faces: { py: [C.galv, 0, 0] } });
  m.box(0.6, 1.45, -1.23, 2.6, 1.1, 0.03, C.black);                        // serving hatch
  m.box(0.6, 2.25, -1.55, 2.9, 0.05, 0.7, C.galv, { rx: -0.25 });          // awning
  m.box(0.6, 1.0, -1.45, 2.6, 0.06, 0.45, C.wood);                         // counter
  m.box(-2.2, 1.0, -1.23, 0.9, 2.0, 0.03, C.darkGrey);                     // door
  for (let k = -2; k <= 2; k++) m.box(k * 1.2, 1.3, 1.23, 0.05, 2.5, 0.03, 0xd8d8d8, { tint: 1 });   // ribs
  return m;
}

function kioskSmall(): Model {
  const m = new Model();
  m.box(0, 1.1, 0, 2.0, 2.2, 1.6, 0xffffff, { tint: 1 });
  m.box(0, 1.35, -0.81, 1.5, 0.7, 0.02, C.black);
  m.box(0, 2.3, -0.1, 2.5, 0.06, 2.1, C.galv, { rx: -0.1 });
  m.box(0, 0.95, -0.95, 1.7, 0.05, 0.3, C.wood);
  return m;
}

function umbrellaStall(): Model {
  const m = new Model();
  m.box(0, 0.38, 0, 1.3, 0.76, 0.8, C.wood, { faces: { py: [0xc9b79a, 0, 0] } });
  m.box(-0.3, 0.88, 0.05, 0.5, 0.2, 0.4, 0xd15a2c);          // produce
  m.box(0.35, 0.86, -0.1, 0.4, 0.16, 0.35, 0x6e9a3a);
  m.tube(V(0.1, 0.0, 0.25), V(0.1, 2.25, 0.25), 0.025, 0.025, 4, C.galv);
  const apex = V(0.1, 2.55, 0.25), r = 1.25, sides = 8;
  for (let k = 0; k < sides; k++) {
    const t0 = (k / sides) * Math.PI * 2, t1 = ((k + 1) / sides) * Math.PI * 2;
    const a = V(0.1 + Math.cos(t0) * r, 2.15, 0.25 + Math.sin(t0) * r), b = V(0.1 + Math.cos(t1) * r, 2.15, 0.25 + Math.sin(t1) * r);
    const shade = k % 2 ? 0xffffff : 0xe6e6e6;
    m.tri(apex, b, a, shade, 1); m.tri(apex, a, b, shade, 1);
  }
  return m;
}

function speedBump(): Model {
  // 1 m long across the road (X; scaled to the road width per instance), 0.9 m deep, 8 cm high
  const m = new Model();
  const prof = [[-0.45, 0], [-0.3, 0.05], [-0.1, 0.08], [0.1, 0.08], [0.3, 0.05], [0.45, 0]];
  for (let k = 0; k + 1 < prof.length; k++) {
    const [z0, y0] = prof[k], [z1, y1] = prof[k + 1];
    const col = k === 2 ? C.bumpPaint : C.bump;
    m.quad(V(-0.5, y0, z0), V(-0.5, y1, z1), V(0.5, y1, z1), V(0.5, y0, z0), col);
  }
  return m;
}

function palm(): Model {
  const m = new Model();
  const H = 7.5;
  const pts = [V(0, 0, 0), V(0.05, 2, 0.02), V(0.18, 4, 0.05), V(0.36, 6, 0.08), V(0.55, H, 0.1)];
  for (let k = 0; k + 1 < pts.length; k++) m.tube(pts[k], pts[k + 1], 0.2 - k * 0.012, 0.2 - (k + 1) * 0.012, 6, C.trunk);
  const top = pts[pts.length - 1];
  const fronds = 11;
  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + (f % 2) * 0.2;
    const dir = V(Math.cos(az), 0, Math.sin(az)), side = V(-dir.z, 0, dir.x);
    const L = 2.6 + (f % 3) * 0.35, lift = f % 2 ? 0.55 : 0.25;
    let prev: THREE.Vector3 | null = null, prevW = 0;
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const p = top.clone().addScaledVector(dir, L * t).add(V(0, lift * Math.sin(t * Math.PI * 0.8) - 1.4 * t * t, 0));
      const w = 0.45 * Math.sin(Math.min(1, t * 1.3) * Math.PI) + 0.04;
      if (prev) {
        const a = prev.clone().addScaledVector(side, prevW), b = prev.clone().addScaledVector(side, -prevW);
        const d = p.clone().addScaledVector(side, -w), e = p.clone().addScaledVector(side, w);
        const col = f % 2 ? C.frond : C.frondDark;
        m.quad(a, b, d, e, col); m.quad(a, e, d, b, col);
      }
      prev = p; prevW = w;
    }
  }
  return m;
}

function bollard(): Model {
  const m = new Model();
  m.tube(V(0, 0, 0), V(0, 0.9, 0), 0.08, 0.08, 6, C.darkGrey, true);
  m.tube(V(0, 0.7, 0), V(0, 0.8, 0), 0.085, 0.085, 6, C.white);
  return m;
}

// --------------------------------------------------------------------------------------------- M5 building detail
/** a tank's colour far off by its look (sRGB): his worn black's and worn white's means, a new tank's black */
export const TANK_FAR = [0x2e3033, 0xaeb0ad, 0x141516];
/** a 1000 L plastic tank as it stands on a roof slab, straight on the concrete (Kobina, 11 Dec 2026: tanks on roofs
 *  have no stand; only tanks off the roofs stand on a platform): 1.14 m across, 1.23 m to the lid, his tank's size
 *  (src/render/roofTanks.ts draws his model near; this far, and everywhere without it). White, all of it tinted by
 *  the instance's colour: the look's (TANK_FAR). */
export function tankModel(): Model {
  const m = new Model();
  m.tube(V(0, 0, 0), V(0, 1.06, 0), 0.57, 0.56, 10, 0xffffff);
  m.tube(V(0, 1.06, 0), V(0, 1.16, 0), 0.56, 0.42, 10, 0xffffff);               // shoulder
  m.tube(V(0, 1.16, 0), V(0, 1.23, 0), 0.26, 0.24, 10, 0xe4e4e4, true);         // lid
  m.tint.fill(1);
  return m;
}

/** the stands' paint (the steel ones: red oxide primer, black, grey, green, a rusted brown) and the piers' (cement
 *  render, white and cream paint) */
export const STAND_PAINT = [0x6b3122, 0x26272a, 0x5b5f62, 0x2f4733, 0x5c3c2a];
export const PIER_PAINT = [0xa39e94, 0xd5d1c7, 0xcbbd99];

/** An angle-iron member from a to b: its two flanges, `size` wide, along u and w from the member's line (its heel), each
 *  a quad drawn from both sides (8 triangles: what a box costs, and it reads as angle iron close up). */
function angle(m: Model, a: THREE.Vector3, b: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3, size: number, hex: number): void {
  for (const d of [u, w]) {
    const a2 = a.clone().addScaledVector(d, size), b2 = b.clone().addScaledVector(d, size);
    m.quad(a, b, b2, a2, hex, 1); m.quad(a, a2, b2, b, hex, 1);
  }
}

/** A flat bar from a to b, `size` wide, lying in the plane whose normal is n (a brace welded flat on a stand's side):
 *  one strip drawn from both sides. */
function flatBar(m: Model, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, size: number, hex: number): void {
  const w = new THREE.Vector3().subVectors(b, a).cross(n).normalize().multiplyScalar(size / 2);
  const a0 = a.clone().sub(w), a1 = a.clone().add(w), b0 = b.clone().sub(w), b1 = b.clone().add(w);
  m.quad(a0, b0, b1, a1, hex, 1); m.quad(a0, a1, b1, b0, hex, 1);
}

/** A stand, built in code once a kind and size (local Z its length). Origin at the ground in its middle; the legs and
 *  piers run 0.5 m into it, so a stand on a slope stands in the ground on its low side and never floats. Steel parts
 *  are white tinted by the instance (its paint); timber and concrete are their own colours. */
export function standModel(kind: number, double: boolean): Model {
  const m = new Model();
  const [W, L] = double ? DECK.double : DECK.single;
  const hx = W / 2, hz = L / 2, H = STAND_H[kind];
  const X = V(1, 0, 0), Z = V(0, 0, 1), Y = V(0, 1, 0), nX = V(-1, 0, 0), nZ = V(0, 0, -1), nY = V(0, -1, 0);
  const white = 0xffffff, timber = 0x6e5d4b, concrete = 0xa29c91;
  // the legs' places: the corners, and on a double stand the middle of each long side
  const zs = double ? [-hz, 0, hz] : [-hz, hz];
  if (kind === STAND.steel || kind === STAND.tower) {
    const s = kind === STAND.tower ? 0.065 : 0.05;                  // 65 or 50 mm angle
    const top = H - 0.025;                                           // the top frame's heel, under the boards
    for (const sx of [-1, 1]) for (const z of zs) {
      // a leg: its heel on the stand's outline, its flanges along the two sides (a middle leg's both along its side)
      const sz = z === 0 ? 1 : Math.sign(z);
      angle(m, V(sx * hx, -0.5, z), V(sx * hx, top, z), sx > 0 ? nX : X, z === 0 ? Z : sz > 0 ? nZ : Z, s, white);
    }
    // the rings of rails: at the foot, and (a tower) every 1.6 m, and the top frame the boards rest on
    const rings = kind === STAND.tower ? [0.3, 1.9, 3.5, top] : [0.3, top];
    for (const y of rings) {
      // (a rail's flanges: one flat inward, the other up from a ring's heel, down from the top frame's, the boards on
      // its flat one; just inside the legs' flanges, as welded, so the two never share a plane)
      const vert = y === top ? nY : Y, ix = hx - 0.006, iz = hz - 0.006;
      for (const sx of [-1, 1]) angle(m, V(sx * ix, y, -iz), V(sx * ix, y, iz), sx > 0 ? nX : X, vert, s, white);
      for (const sz of [-1, 1]) angle(m, V(-ix, y, sz * iz), V(ix, y, sz * iz), sz > 0 ? nZ : Z, vert, s, white);
      if (double && y === top) angle(m, V(-ix, y, 0.025), V(ix, y, 0.025), nZ, nY, s, white);
    }
    // braces: one diagonal across each bay of each side (crossed on a tower), flat bars 40 mm (one flange)
    for (let r = 0; r + 1 < rings.length; r++) {
      const y0 = rings[r] + 0.03, y1 = rings[r + 1] - 0.03, tower = kind === STAND.tower, ox = hx + 0.003, oz = hz + 0.003;
      for (const sx of [-1, 1]) {
        for (let k = 0; k + 1 < zs.length; k++) {
          const flip = (k + r) % 2 === 1;
          const a = V(sx * ox, y0, flip ? zs[k + 1] : zs[k]), b = V(sx * ox, y1, flip ? zs[k] : zs[k + 1]);
          flatBar(m, a, b, X, 0.04, white);
          if (tower) flatBar(m, V(sx * ox, y0, flip ? zs[k] : zs[k + 1]), V(sx * ox, y1, flip ? zs[k + 1] : zs[k]), X, 0.04, white);
        }
      }
      for (const sz of [-1, 1]) {
        const flip = r % 2 === 1;
        flatBar(m, V(flip ? hx : -hx, y0, sz * oz), V(flip ? -hx : hx, y1, sz * oz), Z, 0.04, white);
        if (tower) flatBar(m, V(flip ? -hx : hx, y0, sz * oz), V(flip ? hx : -hx, y1, sz * oz), Z, 0.04, white);
      }
    }
    // the deck: boards across the frame with gaps (a 1.14 m tank needs no more), their ends on the side rails
    const nb = Math.round(L / 0.2), bw = L / nb;
    for (let k = 0; k < nb; k++) m.box(0, H - 0.0125, -hz + (k + 0.5) * bw, W + 0.04, 0.025, bw - 0.025, timber, { bottom: true });
    // a tower's ladder up its first long side: two stiles and rungs every 0.3 m
    if (kind === STAND.tower) {
      const lx = -hx - 0.3, z0 = -0.2, z1 = 0.2;
      for (const z of [z0, z1]) m.box(lx, H / 2 - 0.25, z, 0.03, H + 0.5, 0.05, white, { tint: 1 });
      for (let y = 0.3; y < H - 0.1; y += 0.3) m.box(lx, y, 0, 0.022, 0.022, z1 - z0, white, { tint: 1 });
      for (const z of [z0, z1]) m.box(lx / 2 - hx / 2, H - 0.2, z, 0.3, 0.03, 0.03, white, { tint: 1 });   // its stays
    }
  } else if (kind === STAND.block) {
    // piers two blocks square (sandcrete, 0.45 m), rendered and painted; a cast slab on them with a little overhang
    const p = 0.4, slab = 0.15;
    for (const sx of [-1, 1]) for (const z of zs) {
      const pz = z === 0 ? 0 : z - Math.sign(z) * (p / 2 - 0.02);
      m.box(sx * (hx - p / 2 + 0.02), (H - slab - 0.5) / 2, pz, p, H - slab + 0.5, p, white, { tint: 1 });
    }
    m.box(0, H - slab / 2, 0, W + 0.1, slab, L + 0.1, concrete, { bottom: true, faces: { ny: [0x8d8880, 0, 0] } });
  } else {
    // a pad cast on the ground, a hand wider than the tanks, its sides into the ground
    const side: [number, number, number] = [0x857f75, 0, 0];             // (its sides darker: soil splashed up on them)
    m.box(0, (H - 0.4) / 2, 0, W + 0.15, H + 0.4, L + 0.15, concrete, { faces: { px: side, nx: side, pz: side, nz: side } });
  }
  // each tank's outlet: a 32 mm grey PVC pipe out from under it to the house's side of the stand (local -X: the
  // pipeline puts the house that way, yards.py) and down into the ground, where it runs on buried to the house
  const pvc = 0x8a8c8b, py = kind === STAND.plinth ? H + 0.03 : H - (kind === STAND.block ? 0.19 : 0.13), px = -hx - 0.06;
  for (const z of double ? [-STAND_PAIR, STAND_PAIR] : [0]) {
    m.tube(V(-0.3, py, z), V(px, py, z), 0.02, 0.02, 6, pvc);
    m.tube(V(px, py + 0.02, z), V(px, -0.3, z), 0.02, 0.02, 6, pvc);
  }
  return m;
}

/** A stand far off (past the yard tanks' near range, src/render/roofTanks.ts): what is still more than a pixel there,
 *  its legs or piers and its deck, about 50 triangles against the near one's 300 to 700. A unit model (deck 1 x 1, 1
 *  high, legs 0.5 into the ground), scaled by the instance to its deck and height. `block`: piers under a slab, else
 *  steel legs under boards (a tower too: its braces are under a pixel there). */
export function farStandModel(block: boolean): Model {
  const m = new Model();
  const white = 0xffffff;
  if (block) {
    const p = 0.28;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * (0.5 - p / 2), 0.2, sz * (0.5 - p / 2), p, 1.4, p, white, { tint: 1, bottom: false });
    m.box(0, 0.95, 0, 1.07, 0.1, 1.04, 0xa29c91, { faces: { ny: [0x8d8880, 0, 0] } });
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * 0.48, 0.24, sz * 0.48, 0.04, 1.48, 0.03, white, { tint: 1, bottom: false });
    m.box(0, 0.98, 0, 1.03, 0.04, 1.0, 0x6e5d4b);
  }
  return m;
}

/** a stand's paint by its variant (bits 6 to 8): the steel ones' or the piers' (an instance colour, into `c`) */
export function standColour(variant: number, c: THREE.Color): THREE.Color {
  return c.setHex((variant & 3) === STAND.block ? PIER_PAINT[(variant >> 6) % PIER_PAINT.length] : STAND_PAINT[(variant >> 6) % STAND_PAINT.length]);
}

function stairBulkhead(): Model {
  const m = new Model();
  m.box(0, 1.35, 0, 2.6, 2.7, 3.0, 0xbdb8ab);
  m.box(0, 2.78, 0, 2.9, 0.12, 3.3, 0xa6a196);                                 // slab with an overhang
  m.box(0, 1.0, -1.51, 0.95, 2.0, 0.04, 0x2a2420);                             // door
  m.box(0.9, 1.9, -1.51, 0.5, 0.4, 0.03, 0x1b2430);                            // louvre
  return m;
}

function acRoof(): Model {
  const m = new Model();
  m.box(0, 0.2, 0, 0.95, 0.4, 0.75, 0xd9d6cf);
  m.box(0, 0.42, 0, 0.98, 0.04, 0.78, 0x9a9890);
  m.plate(0, 0.22, -0.385, 0.27, 10, 0, 0x2a2c2e, 0x2a2c2e);                     // fan grille on the front
  return m;
}

function solarHeater(): Model {
  const m = new Model();
  m.box(0, 0.18, 0.2, 1.7, 0.05, 0.12, C.galvDark);
  m.box(0, 0.4, 0.05, 1.5, 0.05, 0.9, C.solar, { rx: -0.5 });                    // collector
  m.tube(V(-0.72, 0.84, 0.35), V(0.72, 0.84, 0.35), 0.2, 0.2, 8, 0xdad8d2, true); // storage tank
  m.box(-0.5, 0.45, 0.4, 0.05, 0.6, 0.05, C.galvDark); m.box(0.5, 0.45, 0.4, 0.05, 0.6, 0.05, C.galvDark);
  return m;
}

function solarPanel(): Model {
  const m = new Model();
  for (const x of [-0.85, 0.85]) m.box(x, 0.55, 0, 1.65, 0.05, 1.0, C.solar, { rx: -0.6 });
  m.box(0, 0.2, 0.35, 3.5, 0.05, 0.05, C.galvDark);
  m.box(-1.5, 0.15, 0.35, 0.05, 0.3, 0.05, C.galvDark); m.box(1.5, 0.15, 0.35, 0.05, 0.3, 0.05, C.galvDark);
  return m;
}

function dish(): Model {
  const m = new Model();
  m.tube(V(0, 0, 0), V(0, 0.9, 0), 0.025, 0.025, 5, C.galv);
  m.tube(V(0, 0.9, 0), V(0, 1.05, -0.2), 0.02, 0.02, 4, C.galv);
  m.plate(0, 1.1, -0.3, 0.38, 14, 0, 0xe4e2dc, 0xb9b7b0);
  m.box(0, 1.1, -0.1, 0.05, 0.05, 0.5, C.galv);
  return m;
}

function rebarStump(): Model {
  const m = new Model();
  m.box(0, 0.28, 0, 0.3, 0.56, 0.3, 0x7d7a72);                                  // the column stub
  const rods: [number, number, number][] = [[-0.09, -0.09, 1.4], [0.09, -0.09, 1.15], [-0.09, 0.09, 1.6], [0.09, 0.09, 1.3], [0, 0, 1.0]];
  for (const [x, z, h] of rods) m.tube(V(x, 0.5, z), V(x + (x ? 0.03 : -0.02), 0.5 + h, z), 0.009, 0.007, 4, 0x6c3b24);
  return m;
}

function acWall(): Model {
  const m = new Model();
  m.box(0, 0, -0.13, 0.86, 0.29, 0.26, 0xe9e7e1);
  m.box(0, -0.08, -0.265, 0.8, 0.06, 0.01, 0xb8b6b0);                            // louvre
  m.box(0, 0.08, -0.265, 0.8, 0.012, 0.01, 0xc9c7c1);
  m.box(0.26, 0.0, 0.0, 0.05, 0.05, 0.06, C.galvDark);                           // bracket
  return m;
}

function doorCanopy(): Model {
  const m = new Model();
  m.box(0, 0, -0.45, 1.7, 0.07, 0.9, 0xb2ada1, { rx: 0.12 });
  m.box(-0.8, -0.2, -0.05, 0.05, 0.4, 0.05, C.galvDark); m.box(0.8, -0.2, -0.05, 0.05, 0.4, 0.05, C.galvDark);
  return m;
}

/** 1 m wide (scaled by the variant), sloping down and out from the wall; six stripes alternate the instance colour and white, on the top, the front valance
 *  and (plain) the underside. The wall is at z = 0, the front is -Z. */
function awning(): Model {
  const m = new Model();
  const n = 6;
  for (let k = 0; k < n; k++) {
    const x0 = -0.5 + k / n, x1 = -0.5 + (k + 1) / n;
    const col = k % 2 ? 0xf0efe9 : 0xffffff, tint = k % 2 ? 0 : 1;
    const a = V(x0, 0, 0), b = V(x1, 0, 0), c = V(x1, -0.5, -1.15), d = V(x0, -0.5, -1.15);
    m.quad(a, b, c, d, col, tint);                                                 // top, facing up and out
    m.quad(a, d, c, b, 0xb9b6ae);                                                  // underside
    m.quad(d, c, V(x1, -0.72, -1.15), V(x0, -0.72, -1.15), col, tint);            // valance, facing out
  }
  return m;
}

/** a sign board 1 m wide (scaled by the variant, in dm): the instance colour with a light lettering band */
function shopSign(): Model {
  const m = new Model();
  m.box(0, 0, -0.07, 1.0, 0.62, 0.14, 0xffffff, { tint: 1, faces: { pz: [C.galvDark, 0, 0] } });
  m.box(0, 0.02, -0.145, 0.86, 0.14, 0.005, 0xf4f1ea);
  m.box(-0.18, -0.16, -0.145, 0.4, 0.07, 0.005, 0xf4f1ea);
  return m;
}

// instance colours
const PAL = {
  container: [0xf2c200, 0xd61f26, 0xc8102e, 0x1f5fa8, 0x2e8b3d, 0xe8e8e2, 0xe8731c, 0x1a8a8a],
  kiosk: [0x2c62a0, 0x3f8f4a, 0xe0b52e, 0xb83a2e, 0xdedbd2, 0x5fa8d3, 0xd9792b, 0xc7578f],
  umbrella: [0xc8302c, 0x2d5fb0, 0xe5c02a, 0x3a8c46, 0xe6e6e6, 0xe07a26, 0x7f2fb0, 0x24a3a3],
  ads: [0xd8262e, 0xf4c20d, 0x0f6cb6, 0x1a9e4a, 0xf07d1a, 0x6b2d8f, 0xe5e5e5, 0x111111, 0x00a3d8, 0xb5121b],
  shop: SHOP_COLOURS as readonly number[],
};

interface ModelDef { key: number; geom: THREE.BufferGeometry }

/** (type, variant) -> model key */
function modelKey(type: number, variant: number): number {
  if (type === PROP.utilityPole || type === PROP.utilityPoleLamp) return type * 4 + (variant & 1);
  if (type === PROP.trafficLight) return type * 4 + (variant & 1);
  if (type === PROP.tankStand || type === PROP.tankStand2) return type * 4 + (variant & 3);
  return type * 4;
}

/** the part of the city a prop is drawn with (the editor's Layers rows: src/stream/cityLayers.ts): the utility poles go
 *  with the power lines, the traffic lights with the signals, the palms with the trees, the M5 building detail with
 *  the buildings, the rest is the street's */
export type PropPart = 'street' | 'poles' | 'signals' | 'trees' | 'building';
export function propPart(type: number): PropPart {
  if (type === PROP.utilityPole || type === PROP.utilityPoleLamp) return 'poles';
  if (type === PROP.trafficLight) return 'signals';
  if (type === PROP.palm) return 'trees';
  return type >= PROP.tank ? 'building' : 'street';
}

export class Props {
  private readonly meshes = new Map<number, THREE.InstancedMesh>();
  private readonly chunks = new Map<number, Float32Array>();
  private dirty = false;
  readonly material: THREE.MeshStandardMaterial;
  /** the props the chunks hold (drawn or not) */
  count = 0;
  /** of those, the ones in the instance buffers now: the view's choice (Quality.viewCull) */
  drawn = 0;
  /** every held prop ready to draw (records()): its mesh key, matrix, colour, sphere in three's axes (x, y, z, r) */
  private recKey = new Int32Array(0);
  private recM = new Float32Array(0);
  private recC = new Float32Array(0);
  private recS = new Float32Array(0);
  private recN = 0;
  /** held props per mesh key */
  private totals = new Map<number, number>();
  private readonly fillCount = new Map<number, number>();
  /** the view's version the buffers were chosen for */
  private cullVersion = -1;
  /** the parts hidden from the view (setShown): their meshes are not drawn (and made so when they grow) */
  private readonly hidden = new Set<PropPart>();
  /** High and Ultra (Quality.streetPoles): the street lights are the kit's models (src/render/streetLights.ts), handed
   *  each chunk's furniture, and not drawn here */
  lights: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** the street lamps as lights (Quality.lights > 0: src/render/lights/lamps.ts), on every preset that has them */
  lamps: { set(chunkKey: number, props: Float32Array | null): void } | null = null;
  /** High and Ultra (Quality.roadSigns): the signs (stop, give way, speed, name, bus stop pole) likewise (src/render/signs) */
  signs: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** the speed ramps' warning signs shown (Quality.rampSigns): by the road signs where they are on, else as plain models */
  rampSigns = true;
  /** High and Ultra (Quality.busShelters): the bus shelters likewise (src/render/shelters.ts) */
  shelters: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** High and Ultra (Quality.shopGates): the shop gates of the building detail (src/render/shopGates.ts) */
  shopGates: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** the selling points: the goods out in front of the shops (src/render/trade.ts) */
  trade: { setFronts(chunkKey: number, props: Float32Array | null): void } | null = null;
  /** High and Ultra (Quality.roofTanks): the roofs' and yards' water tanks, his tank model near, and the yard tanks'
   *  stands, their full models near and their far ones beyond (src/render/roofTanks.ts) */
  tanks: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** High and Ultra (Quality.acUnits): the air conditioners' outdoor units, his models near and lighter levels beyond
   *  (src/render/acUnits.ts) */
  ac: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** High and Ultra (Quality.carports): the carports inside the gates (src/render/carports.ts) */
  carports: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** High and Ultra (Quality.aerials): the TV dishes and Yagis on the buildings (src/render/aerials.ts) */
  aerials: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** High and Ultra (Quality.wasteBins): the waste bins, skips and heaps of bags (src/render/wasteBins.ts) */
  bins: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** Quality.adStands: the rule billboards as his stands with his pictures, and the street lights' signs
   *  (src/render/ads/stands.ts); the props' plain billboards otherwise */
  ads: { set(chunkKey: number, props: Float32Array | null): void; setShown(on: boolean): void } | null = null;
  /** the utility poles: drawn by the power lines' renderer since 7 Nov 2026 (src/render/powerLines.ts setCity: green
   *  timber or concrete, close up their kit models), on every preset that draws power lines, and not drawn here */
  private poleLines: { setCity(chunkKey: number, props: Float32Array | null): void; setCityShown(on: boolean): void; cityCount: number } | null = null;

  /** hand the utility poles to the power lines' renderer: the chunks held now, and every one after */
  attachPoles(p: { setCity(chunkKey: number, props: Float32Array | null): void; setCityShown(on: boolean): void; cityCount: number }): void {
    this.poleLines = p;
    for (const [k, arr] of this.chunks) p.setCity(k, arr);
    p.setCityShown(!this.hidden.has('poles'));
    this.dirty = true;
  }

  constructor(private readonly scene: THREE.Scene, shared: SharedUniforms) {
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 });
    this.material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uNight: shared.uNight }, streetLightUniforms(shared));
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aTint;\nattribute float aGlow;\nvarying float vGlow;\nvarying vec3 vPW;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
            vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif`)
        .replace('#include <color_vertex>', /* glsl */ `
          vColor = vec4(color, 1.0);
          #ifdef USE_INSTANCING_COLOR
            vColor.rgb *= mix(vec3(1.0), instanceColor, aTint);
          #endif
          vGlow = aGlow;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying float vGlow;\nvarying vec3 vPW;\n${STREETLIGHT_GLSL}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if (uNight > 0.0) totalEmissiveRadiance += uNight * (vGlow * vColor.rgb * 3.5 + streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5);`);
    };
    this.material.customProgramCacheKey = () => 'props';
    const defs: [number, number, Model][] = [
      [PROP.streetlight, 0, streetlight('single')], [PROP.streetlightDouble, 0, streetlight('double')],
      [PROP.streetlightSolar, 0, streetlight('solar')],
      [PROP.utilityPole, 0, utilityPole(false, false)], [PROP.utilityPole, 1, utilityPole(true, false)],
      [PROP.utilityPoleLamp, 0, utilityPole(false, true)], [PROP.utilityPoleLamp, 1, utilityPole(true, true)],
      [PROP.trafficLight, 0, trafficLight(false)], [PROP.trafficLight, 1, trafficLight(true)],
      [PROP.stopSign, 0, postSign('stop')], [PROP.giveWaySign, 0, postSign('giveway')], [PROP.speedSign, 0, postSign('speed')],
      [PROP.nameSign, 0, nameSign()], [PROP.busStopPole, 0, postSign('bus')], [PROP.busShelter, 0, busShelter()],
      [PROP.rampSign, 0, postSign('ramp')], [PROP.rampSign, 1, postSign('ramp')],
      [PROP.billboardLarge, 0, billboard(true)], [PROP.billboardMedium, 0, billboard(false)],
      [PROP.kioskContainer, 0, kioskContainer()], [PROP.kioskSmall, 0, kioskSmall()], [PROP.umbrellaStall, 0, umbrellaStall()],
      [PROP.speedBump, 0, speedBump()], [PROP.palm, 0, palm()], [PROP.bollard, 0, bollard()],
      [PROP.tank, 0, tankModel()], [PROP.bulkhead, 0, stairBulkhead()], [PROP.acRoof, 0, acRoof()], [PROP.solarHeater, 0, solarHeater()],
      [PROP.solarPanel, 0, solarPanel()], [PROP.dish, 0, dish()], [PROP.rebar, 0, rebarStump()], [PROP.acWall, 0, acWall()],
      [PROP.canopy, 0, doorCanopy()], [PROP.awning, 0, awning()], [PROP.sign, 0, shopSign()],
      ...[0, 1, 2, 3].flatMap((k): [number, number, Model][] => [[PROP.tankStand, k, standModel(k, false)], [PROP.tankStand2, k, standModel(k, true)]]),
    ];
    for (const [type, variant, model] of defs) {
      const def: ModelDef = { key: modelKey(type, variant), geom: model.geometry() };
      this.meshes.set(def.key, this.makeMesh(def.key, def.geom, 64));
    }
    // (what the game knocks loose is left out where it stood: src/game/broken.ts)
    broken.onChange(() => { this.dirty = true; });
  }

  /** a mesh of one model, for the game's loose furniture (src/game/draw.ts): its geometry and material shared */
  debrisMesh(type: number, variant: number, cap: number): THREE.InstancedMesh | null {
    // (a ramp's sign knocked down comes back from the physics as a speed sign of its own variant: src/gen/collide.ts)
    const m = this.meshes.get(type === PROP.speedSign && variant === RAMP_SIGN_VAR ? modelKey(PROP.rampSign, 0) : modelKey(type, variant));
    if (!m) return null;
    const d = new THREE.InstancedMesh(m.geometry, this.material, cap);
    d.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    d.count = 0;
    d.frustumCulled = false;
    d.matrixAutoUpdate = false;
    d.name = 'props';
    return d;
  }

  private makeMesh(key: number, geom: THREE.BufferGeometry, capacity: number): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(geom, this.material, capacity);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    m.count = 0;
    m.frustumCulled = false;      // instances span the whole LOD0 disc
    m.matrixAutoUpdate = false;
    m.name = 'props';
    m.visible = !this.hidden.has(propPart(key >> 2));
    this.scene.add(m);
    return m;
  }

  /** Draw a part's props or not (the editor's Layers eye): its models' meshes shown or hidden, on a click, never a frame. */
  setShown(part: PropPart, on: boolean): void {
    if (on) this.hidden.delete(part); else this.hidden.add(part);
    for (const [k, m] of this.meshes) if (propPart(k >> 2) === part) m.visible = on;
    if (part === 'street') { this.lights?.setShown(on); this.signs?.setShown(on); this.shelters?.setShown(on); this.ads?.setShown(on); }
    if (part === 'building') { this.shopGates?.setShown(on); this.tanks?.setShown(on); this.ac?.setShown(on); this.carports?.setShown(on); this.aerials?.setShown(on); this.bins?.setShown(on); }
    if (part === 'poles') this.poleLines?.setCityShown(on);
  }

  /** the props of a part held (drawn or not: the view chooses which are in the buffers) */
  countOf(part: PropPart): number {
    let n = 0;
    for (const [k, t] of this.totals) if (propPart(k >> 2) === part) n += t;
    if (part === 'poles' && this.poleLines) n += this.poleLines.cityCount;
    return n;
  }

  /** Props of a chunk (from RoadDetail.props), or null to drop them. */
  set(chunkKey: number, props: Float32Array | null): void {
    this.lights?.set(chunkKey, props);
    this.lamps?.set(chunkKey, props);
    this.signs?.set(chunkKey, props);
    this.shelters?.set(chunkKey, props);
    this.shopGates?.set(chunkKey, props);
    this.tanks?.set(chunkKey, props);
    this.ac?.set(chunkKey, props);
    this.aerials?.set(chunkKey, props);
    this.bins?.set(chunkKey, props);
    this.ads?.set(chunkKey, props);
    this.carports?.set(chunkKey, props);
    this.trade?.setFronts(chunkKey, props);
    this.poleLines?.setCity(chunkKey, props);
    if (props && props.length) this.chunks.set(chunkKey, props);
    else if (!this.chunks.delete(chunkKey)) return;
    this.dirty = true;
  }

  /** Rebuild the instance buffers after chunk changes, and choose again which instances are drawn when the view has
   *  changed (Quality.viewCull; call once per frame). A chunk change makes every record ready to draw (matrix, colour,
   *  sphere); the view's choice then copies the kept ones into the buffers, so a turn costs a loop and a copy. */
  update(): void {
    if (this.dirty) this.records();
    else if (this.cullVersion === viewCull.version) return;
    this.cullVersion = viewCull.version;
    const fill = this.fillCount;
    fill.clear();
    const key = this.recKey, M = this.recM, C = this.recC, S = this.recS;
    let drawn = 0;
    for (let r = 0; r < this.recN; r++) {
      // (a prop casts in the first cascades when shadowProps is on: its height, so its shadow's reach is kept too)
      const s4 = r * 4, rad = S[s4 + 3];
      if (!viewCull.keeps(S[s4], S[s4 + 1], S[s4 + 2], rad, rad * 2)) continue;
      const k = key[r], mesh = this.meshes.get(k);
      if (!mesh) continue;
      const n = fill.get(k) ?? 0;
      fill.set(k, n + 1);
      (mesh.instanceMatrix.array as Float32Array).set(M.subarray(r * 16, r * 16 + 16), n * 16);
      if (mesh.instanceColor) (mesh.instanceColor.array as Float32Array).set(C.subarray(r * 3, r * 3 + 3), n * 3);
      drawn++;
    }
    for (const [k, mesh] of this.meshes) {
      const n = fill.get(k) ?? 0;
      mesh.count = n;
      if (!n) continue;
      // (only the part in use goes to the GPU)
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16); mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) { mesh.instanceColor.clearUpdateRanges(); mesh.instanceColor.addUpdateRange(0, n * 3); mesh.instanceColor.needsUpdate = true; }
    }
    this.drawn = drawn;
  }

  /** every prop the chunks hold, ready to draw: its mesh, matrix, colour and sphere (three's axes) */
  private records(): void {
    this.dirty = false;
    const counts = new Map<number, number>();
    const skip = this.lights ? PROP.streetlightSolar : -1, signs = !!this.signs, shelters = !!this.shelters, tanks = !!this.tanks, ac = !!this.ac, ads = !!this.ads;
    // (the signs the road signs draw: stop, give way, speed, name, bus stop pole; the shelters the shelters draw)
    const poles = !!this.poleLines;
    // (a speed ramp and a hump are laid in the roads' own materials, with the street detail: src/gen/roads.ts speedTable,
    // speedHump; a ramp's sign by the road signs, or nowhere with Quality.rampSigns off)
    const ramps = this.rampSigns;
    const drawnElsewhere = (t: number) => t <= skip || t === PROP.speedBump || t === PROP.speedHump || (signs && t >= PROP.stopSign && t <= PROP.busStopPole) || (shelters && t === PROP.busShelter) || t === PROP.shopGate || t === PROP.carport || t === PROP.aerial || (t >= PROP.bin && t <= PROP.litter) || (tanks && (t === PROP.tank || t === PROP.tankStand || t === PROP.tankStand2)) || (ac && (t === PROP.acWall || t === PROP.acRoof))
      || (poles && (t === PROP.utilityPole || t === PROP.utilityPoleLamp)) || (t === PROP.rampSign && (signs || !ramps))
      || (ads && (t === PROP.billboardLarge || t === PROP.billboardMedium)) || t === PROP.lampSign || t === PROP.shopFront;
    let total = 0;
    for (const arr of this.chunks.values()) {
      for (let i = 0; i < arr.length; i += 6) {
        if (drawnElsewhere(arr[i]) || broken.near(arr[i + 1], arr[i + 2])) continue;
        const k = modelKey(arr[i], arr[i + 5]);
        if (!this.meshes.has(k)) continue;
        counts.set(k, (counts.get(k) ?? 0) + 1);
        total++;
      }
    }
    for (const [k, mesh] of this.meshes) {
      const need = counts.get(k) ?? 0;
      if (need > mesh.instanceMatrix.count) {
        this.scene.remove(mesh);
        mesh.dispose();
        this.meshes.set(k, this.makeMesh(k, mesh.geometry, Math.ceil(need * 1.5)));
      }
    }
    this.totals = counts;
    if (this.recKey.length < total) {
      const cap = Math.ceil(total * 1.5);
      this.recKey = new Int32Array(cap); this.recM = new Float32Array(cap * 16); this.recC = new Float32Array(cap * 3); this.recS = new Float32Array(cap * 4);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0), c = new THREE.Vector3();
    let r = 0;
    for (const arr of this.chunks.values()) {
      for (let i = 0; i < arr.length; i += 6) {
        const type = arr[i], x = arr[i + 1], y = arr[i + 2], z = arr[i + 3], head = arr[i + 4], variant = arr[i + 5];
        if (drawnElsewhere(type) || broken.near(x, y)) continue;
        const k = modelKey(type, variant);
        const mesh = this.meshes.get(k);
        if (!mesh) continue;
        const hsh = hash32((Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(y * 10), 19349663)) >>> 0);
        s.set(1, 1, 1);
        if (type === PROP.speedBump) s.x = Math.max(3, variant / 10);
        if (type === PROP.palm) s.setScalar(0.8 + 0.12 * (variant & 3));
        if (type === PROP.awning || type === PROP.sign) s.x = Math.max(0.8, (variant & 63) / 10);
        if (type === PROP.bulkhead && variant === 1) s.set(1.5, 1.15, 1.35);
        // (a tank's size in its variant's bits 2 to 5, its look in 0 and 1: src/render/roofTanks.ts)
        if (type === PROP.tank) s.setScalar(1 + ((variant >> 2) & 15) * 0.01);
        const stand = type === PROP.tankStand || type === PROP.tankStand2;
        if (stand) s.y = standScale(variant);
        q.setFromAxisAngle(up, -head);
        // (a utility pole the game leant over: turned about its foot, its top the way it went: src/game/broken.ts)
        if ((type === PROP.utilityPole || type === PROP.utilityPoleLamp) && broken.leanAt(x, y, LEAN)) q.premultiply(leanOf(LEAN));
        p.set(x, z, -y);
        m4.compose(p, q, s);
        m4.toArray(this.recM, r * 16);
        const pal = type === PROP.kioskContainer ? PAL.container : type === PROP.kioskSmall ? PAL.kiosk
          : type === PROP.umbrellaStall ? PAL.umbrella : type === PROP.billboardLarge || type === PROP.billboardMedium || type === PROP.busShelter ? PAL.ads
          : type === PROP.awning || type === PROP.sign ? PAL.shop : null;
        if (type === PROP.tank) col.setHex(TANK_FAR[Math.min(2, variant & 3)]);
        else if (stand) standColour(variant, col);
        else col.setHex(pal ? pal[(type === PROP.kioskContainer || type === PROP.kioskSmall || type === PROP.umbrellaStall ? variant : type === PROP.awning || type === PROP.sign ? variant >> 6 : hsh) % pal.length] : 0xffffff);
        col.toArray(this.recC, r * 3);
        // the model's sphere where it stands (for the view's choice)
        const g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        c.copy(g.boundingSphere!.center).applyMatrix4(m4);
        this.recS[r * 4] = c.x; this.recS[r * 4 + 1] = c.y; this.recS[r * 4 + 2] = c.z;
        this.recS[r * 4 + 3] = g.boundingSphere!.radius * Math.max(s.x, s.y, s.z);
        this.recKey[r] = k;
        r++;
      }
    }
    this.recN = r;
    this.count = r;
  }

  get drawCalls(): number { let n = 0; for (const m of this.meshes.values()) if (m.count) n++; return n; }

  /** the furniture drawn nearest (x, y) within `r` m whose type `match` takes, as it is drawn (its type, heading and
   *  variant: a street light's facing and look as the generators made them), or null: the editor's, on a pick */
  drawnAt(x: number, y: number, r: number, match: (type: number) => boolean): { type: number; head: number; variant: number } | null {
    let best: { type: number; head: number; variant: number } | null = null, bd = r * r;
    for (const [key, arr] of this.chunks) {
      if (key < 0 || key >= 50_000_000) continue;
      for (let i = 0; i < arr.length; i += 6) {
        const dx = arr[i + 1] - x, dy = arr[i + 2] - y, d2 = dx * dx + dy * dy;
        if (d2 < bd && match(arr[i])) { bd = d2; best = { type: arr[i], head: arr[i + 4], variant: arr[i + 5] }; }
      }
    }
    return best;
  }
}
