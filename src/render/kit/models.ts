// The Accra props kit: the things a street, a market, a compound and a fishing beach in Accra are full of, modelled for
// the editor's asset library at the quality of the game (Kobina, 15 Oct 2026: "improve the quality and textures of the
// assets to make them worthy of a city the kind that Accra is"). Built from the kit's primitives (build.ts) in its
// textures (material.ts: CC0 scans, and this project's signs: invented names, no real brand). A model id may carry a
// variant after '#' (a sign's design, a colour) that is part of its geometry; a placement's own colour repaints its
// painted parts. Sizes are real ones: a 20 ft container is 6.06 x 2.59 x 2.44 m.
import * as THREE from 'three';
import { Kit, L, at, signSurf, type Surf } from './build';

export interface KitDef { id: string; name: string; category: string; icon: string; tags?: string }

// the sign designs (props.json `signs`)
const SIGN = {
  godIsKing: 0, blessedHands: 1, nyameAdom: 2, sweetMother: 3, momo: 4, vulcanizer: 5, waakye: 6, chemical: 7, phones: 8, coconut: 9,
  volta: 10, akwaaba: 11, labadi: 12, sunrise: 13, malt: 14, kente: 15, chapel: 16, school: 17,
  canoe0: 18, canoe1: 19, canoe2: 20, canoe3: 21,
} as const;

const C = {
  containerBlue: 0x1f5e8c, containerRed: 0x9b2a22, containerGreen: 0x2e6b3a, containerYellow: 0xd9a514, kioskBlue: 0x2b5fa8,
  kioskGreen: 0x2f7d4a, white: 0xf2f0ea, black: 0x18181a, tankBlack: 0x1a1a1c, red: 0xc62828, blue: 0x1e5aa8, green: 0x2e7d32,
  yellow: 0xf2b705, orange: 0xe8711c, frame: 0x3a3d40, skipGreen: 0x2d6a3e, cream: 0xefe6d2, hull: 0x2a4f7a,
};

// ------------------------------------------------------------------ pieces
/** concrete blocks under a thing standing raised (sandcrete blocks, 0.45 x 0.225 x 0.15) */
function blocks(k: Kit, pts: [number, number][], h = 0.2): void {
  for (const [x, z] of pts) k.box(x, 0, z, 0.45, h, 0.15, { layer: L.concrete });
}

/** a sign board: a frame of timber and the design on its face (facing -z by default), its middle at (x, y, z) */
function signBoard(k: Kit, x: number, y: number, z: number, w: number, h: number, design: number, ry = 0, glow = 0.15): void {
  const { s, v0 } = signSurf(design, glow);
  k.boxM(at(x, y, z, 0, ry), w + 0.08, h + 0.08, 0.05, { layer: L.timber });
  const f = new THREE.Vector3(0, 0, -0.03).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  k.quad(w, h, at(x + f.x, y, z + f.z, 0, ry + Math.PI), s, [0, v0, 1, v0 + 0.5]);
}

/** goods on a shelf: a row of small boxes and tins in bright colours */
function goods(k: Kit, x0: number, x1: number, y: number, z: number, seed: number): void {
  const cols = [C.red, C.yellow, C.blue, C.green, C.white, C.orange];
  let x = x0, i = seed;
  while (x < x1 - 0.12) {
    const w = 0.08 + ((i * 37) % 7) * 0.02, h = 0.12 + ((i * 53) % 5) * 0.04;
    if (i % 3) k.box(x + w / 2, y, z, w, h, 0.14, { layer: L.plastic, paint: 1, tint: cols[i % cols.length] });
    else k.cyl(x + w / 2, y, z, w / 2, w / 2, h, 6, { layer: L.steel, metal: 0.6 });
    x += w + 0.02; i++;
  }
}

// ------------------------------------------------------------------ street trade
/** a 20 ft shipping container made a shop: a hatch cut in its long side and propped up as an awning, a counter, shelves
 *  of goods, its sign on the roof edge, on sandcrete blocks */
function containerShop(design: number, tint: number): Kit {
  const k = new Kit();
  const W = 6.06, H = 2.59, D = 2.44, y0 = 0.2;
  const paint: Surf = { layer: L.sheetPainted, paint: 1, tint };
  const frame: Surf = { layer: L.steelRusty, paint: 1, tint };
  blocks(k, [[-2.8, -1.0], [-2.8, 1.0], [0, -1.0], [0, 1.0], [2.8, -1.0], [2.8, 1.0]], y0);
  // corner posts, rails, roof
  for (const [x, z] of [[-W / 2 + 0.08, -D / 2 + 0.08], [W / 2 - 0.08, -D / 2 + 0.08], [-W / 2 + 0.08, D / 2 - 0.08], [W / 2 - 0.08, D / 2 - 0.08]]) k.box(x, y0, z, 0.16, H, 0.16, frame);
  for (const z of [-D / 2 + 0.08, D / 2 - 0.08]) { k.box(0, y0, z, W, 0.14, 0.16, frame); k.box(0, y0 + H - 0.14, z, W, 0.14, 0.16, frame); }
  k.box(0, y0 + H - 0.04, 0, W - 0.1, 0.04, D - 0.1, { layer: L.steelRusty, paint: 1, tint });
  k.box(0, y0, 0, W - 0.1, 0.1, D - 0.1, { layer: L.plywood });
  // walls: the back and the ends whole, the front with its hatch cut
  k.box(0, y0 + 0.14, D / 2 - 0.05, W - 0.3, H - 0.28, 0.04, paint);
  k.box(-W / 2 + 0.05, y0 + 0.14, 0, 0.04, H - 0.28, D - 0.3, paint);
  // the end with the doors: two leaves and their locking bars
  for (const s of [-1, 1]) {
    k.box(W / 2 - 0.05, y0 + 0.14, (s * (D - 0.3)) / 4, 0.04, H - 0.28, (D - 0.32) / 2, paint);
    for (const z of [0.25, 0.75]) k.bar({ x: W / 2 + 0.01, y: y0 + 0.3, z: s * z * ((D - 0.3) / 2) }, { x: W / 2 + 0.01, y: y0 + H - 0.3, z: s * z * ((D - 0.3) / 2) }, 0.02, 6, { layer: L.steel, metal: 0.8 });
  }
  const hx0 = -2.2, hx1 = 1.8, hy0 = y0 + 1.05, hy1 = y0 + 2.2, fz = -D / 2 + 0.05;
  k.box((hx0 - W / 2 + 0.15) / 2, y0 + 0.14, fz, hx0 + W / 2 - 0.15, H - 0.28, 0.04, paint);
  k.box((hx1 + W / 2 - 0.15) / 2, y0 + 0.14, fz, W / 2 - 0.15 - hx1, H - 0.28, 0.04, paint);
  k.box((hx0 + hx1) / 2, y0 + 0.14, fz, hx1 - hx0, hy0 - y0 - 0.14, 0.04, paint);
  k.box((hx0 + hx1) / 2, hy1, fz, hx1 - hx0, y0 + H - 0.14 - hy1, 0.04, paint);
  // the flap: hinged at the hatch's top edge, swung out and up 20 degrees, on two struts
  const fl = hy1 - hy0, ph = 0.35;
  k.boxM(at((hx0 + hx1) / 2, hy1 + Math.sin(ph) * fl * 0.5, fz - Math.cos(ph) * fl * 0.5, ph), hx1 - hx0, 0.035, fl, paint);
  for (const x of [hx0 + 0.15, hx1 - 0.15]) k.bar({ x, y: hy0, z: fz - 0.02 }, { x, y: hy1 + Math.sin(ph) * fl * 0.97, z: fz - Math.cos(ph) * fl * 0.97 }, 0.015, 5, { layer: L.steel, metal: 0.8 });
  // counter, the dark inside, shelves of goods
  k.box((hx0 + hx1) / 2, hy0 - 0.03, fz - 0.2, hx1 - hx0 + 0.2, 0.04, 0.45, { layer: L.plywood });
  k.box((hx0 + hx1) / 2, y0 + 0.1, 0.9, hx1 - hx0, H - 0.3, 0.05, { layer: L.plywood, paint: 0 });
  for (const yy of [hy0 + 0.05, hy0 + 0.45, hy0 + 0.85]) {
    k.box((hx0 + hx1) / 2, yy - 0.03, 0.75, hx1 - hx0, 0.03, 0.3, { layer: L.plywood });
    goods(k, hx0 + 0.1, hx1 - 0.1, yy, 0.75, Math.round(yy * 10) + design);
  }
  // its sign along the roof
  signBoard(k, -0.2, y0 + H + 0.5, fz - 0.02, 4.4, 1.1, design);
  for (const x of [-2.2, 1.8]) k.box(x, y0 + H, fz + 0.04, 0.06, 0.25, 0.06, { layer: L.steel, metal: 0.7 });
  return k;
}

/** a timber kiosk: a frame of posts, painted boards, a shutter propped open over the counter, a roof sheet with an
 *  overhang, its sign above, on a low slab */
function kiosk(design: number, tint: number): Kit {
  const k = new Kit();
  const W = 2.4, D = 1.8, H = 2.3, y0 = 0.15;
  const boards: Surf = { layer: L.woodPainted, paint: 1, tint };
  k.box(0, 0, 0, W + 0.4, y0, D + 0.4, { layer: L.concrete });
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) k.box(x, y0, z, 0.08, H, 0.08, { layer: L.timber });
  k.box(0, y0, D / 2, W, H, 0.03, boards);
  for (const s of [-1, 1]) k.box((s * W) / 2, y0, 0, 0.03, H, D, boards);
  k.box(0, y0, -D / 2, W, 0.95, 0.03, boards);
  k.box(0, y0 + 2.0, -D / 2, W, H - 2.0, 0.03, boards);
  // shutter, hinged at the top, propped out
  const ph = 0.3;
  k.boxM(at(0, y0 + 2.0 + Math.sin(ph) * 0.5, -D / 2 - Math.cos(ph) * 0.5, ph), W - 0.1, 0.03, 1.0, boards);
  for (const x of [-W / 2 + 0.15, W / 2 - 0.15]) k.bar({ x, y: y0 + 0.95, z: -D / 2 - 0.02 }, { x, y: y0 + 2.0 + Math.sin(ph) * 0.97, z: -D / 2 - Math.cos(ph) * 0.97 }, 0.02, 5, { layer: L.timber });
  k.box(0, y0 + 0.95, -D / 2 - 0.15, W + 0.1, 0.05, 0.4, { layer: L.plywood });
  goods(k, -W / 2 + 0.2, W / 2 - 0.2, y0 + 1.0, -D / 2 + 0.15, design);
  k.box(0, y0 + 1.4, D / 2 - 0.25, W - 0.2, 0.03, 0.35, { layer: L.plywood });
  goods(k, -W / 2 + 0.2, W / 2 - 0.2, y0 + 1.43, D / 2 - 0.25, design + 3);
  // a roof sheet sloping to the back, overhanging
  k.boxM(at(0, y0 + H + 0.12, 0.05, 0.08), W + 0.7, 0.025, D + 0.9, { layer: L.galvanised, metal: 0.6 });
  signBoard(k, 0, y0 + H + 0.55, -D / 2 - 0.3, 2.6, 0.75, design);
  return k;
}

/** a big market umbrella: eight panels of two colours, its ribs, a pole, and a tyre filled with concrete for a base */
function umbrella(c0: number, c1: number, k = new Kit()): Kit {
  const R = 1.35, top = 2.35, n = 8;
  k.add(new THREE.TorusGeometry(0.28, 0.1, 8, 18), at(0, 0.1, 0, Math.PI / 2), { layer: L.rubber });
  k.cyl(0, 0.02, 0, 0.27, 0.27, 0.14, 14, { layer: L.concrete });
  k.cyl(0, 0, 0, 0.025, 0.025, top + 0.2, 8, { layer: L.steel, metal: 0.8 });
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    // a panel: a shallow cone slice from the crown to the rim
    const g = new THREE.BufferGeometry();
    const rim = top - 0.45, steps = 4, pos: number[] = [], uv: number[] = [];
    for (let s = 0; s < steps; s++) {
      const r0 = (s / steps) * R, r1 = ((s + 1) / steps) * R, y0 = top - (s / steps) ** 1.4 * (top - rim), y1 = top - ((s + 1) / steps) ** 1.4 * (top - rim);
      const p = (r: number, a: number, y: number) => [Math.cos(a) * r, y, Math.sin(a) * r];
      pos.push(...p(r0, a0, y0), ...p(r1, a0, y1), ...p(r1, a1, y1), ...p(r0, a0, y0), ...p(r1, a1, y1), ...p(r0, a1, y0));
      uv.push(0, s / steps, 0, (s + 1) / steps, 1, (s + 1) / steps, 0, s / steps, 1, (s + 1) / steps, 1, s / steps);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    k.add(g, new THREE.Matrix4(), { layer: L.fabric, paint: 1, tint: i % 2 ? c1 : c0, double: true }, { su: R, sv: R });
    // the valance's scallop under the rim, and the rib
    const am = (a0 + a1) / 2;
    k.bar({ x: 0, y: top - 0.05, z: 0 }, { x: Math.cos(a0) * R * 0.98, y: rim - 0.02, z: Math.sin(a0) * R * 0.98 }, 0.008, 4, { layer: L.steel, metal: 0.8 });
    k.quad(2 * R * Math.sin(Math.PI / n), 0.14, at(Math.cos(am) * R * Math.cos(Math.PI / n), rim - 0.07, Math.sin(am) * R * Math.cos(Math.PI / n), 0, -am + Math.PI / 2),
      { layer: L.fabric, paint: 1, tint: i % 2 ? c1 : c0, double: true });
  }
  k.cyl(0, top - 0.05, 0, 0.05, 0.02, 0.15, 8, { layer: L.plastic, paint: 1, tint: c0 });
  return k;
}

/** a white plastic stool */
function stool(k: Kit, x: number, z: number, tint: number): void {
  k.lathe(x, 0, z, [[0.17, 0], [0.16, 0.02], [0.13, 0.4], [0.15, 0.42], [0.15, 0.45], [0.0, 0.45]], 14, { layer: L.plastic, paint: 1, tint });
}

/** a table-top seller: a timber table, a basin heaped with tomatoes, onions and peppers, a stool, an umbrella over it */
function tableStall(): Kit {
  const k = new Kit();
  k.box(0, 0.78, 0, 1.6, 0.04, 0.8, { layer: L.plywood });
  for (const [x, z] of [[-0.75, -0.35], [0.75, -0.35], [-0.75, 0.35], [0.75, 0.35]]) k.box(x, 0, z, 0.05, 0.78, 0.05, { layer: L.timber });
  k.box(0, 0.25, 0, 1.5, 0.03, 0.03, { layer: L.timber });
  const produce: [number, number, number][] = [[-0.45, 0, C.red], [0.05, 0, 0xb5651d], [0.5, 0, 0x3f8f2a]];
  produce.forEach(([x, , col], j) => {
    k.lathe(x, 0.82, 0, [[0.18, 0], [0.2, 0.01], [0.26, 0.11], [0.27, 0.12], [0.0, 0.12]], 16, { layer: L.plastic, paint: 1, tint: j === 1 ? C.blue : C.white });
    // a heap: small spheres, packed
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.05 + (i % 5) * 0.035, y = 0.93 + (i < 5 ? 0.06 : 0) + (i < 2 ? 0.05 : 0);
      k.add(new THREE.IcosahedronGeometry(0.05, 0), at(x + Math.cos(a) * r, y, Math.sin(a) * r, i, i * 2, 0), { layer: L.plastic, paint: 1, tint: col });
    }
  });
  stool(k, 0.2, 0.75, C.white);
  k.within(at(-0.3, 0, 0.55), () => umbrella(C.red, C.white, k));
  return k;
}

/** a market shed (Makola, Kaneshie): posts, a roof of old and new sheets, two counters of goods under it */
function marketShed(): Kit {
  const k = new Kit();
  const W = 4.2, D = 3.0, H = 2.6;
  for (const [x, z] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, -D / 2], [0, D / 2]]) k.box(x, 0, z, 0.1, H + (z > 0 ? 0.25 : 0), 0.1, { layer: L.timber });
  for (const z of [-D / 2, D / 2]) k.box(0, H + (z > 0 ? 0.2 : -0.05), z, W + 0.1, 0.1, 0.08, { layer: L.timber });
  const slope = Math.atan2(0.25, D);
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 - 0.2 + i * (W + 0.4) / 5 + (W + 0.4) / 10;
    k.boxM(at(x, H + 0.2, 0, slope), (W + 0.4) / 5 + 0.06, 0.02, D + 0.7, i === 1 || i === 3 ? { layer: L.rust, metal: 0.3 } : { layer: L.galvanised, metal: 0.6 });
  }
  for (const z of [-0.6, 0.6]) {
    k.box(0, 0.85, z, W - 0.4, 0.04, 0.7, { layer: L.plywood });
    for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) k.box(x, 0, z, 0.06, 0.85, 0.6, { layer: L.timber });
    goods(k, -W / 2 + 0.3, W / 2 - 0.3, 0.89, z, Math.round(z * 10) + 7);
  }
  return k;
}

// ------------------------------------------------------------------ events, furniture
/** a monobloc chair (the plastic chair of every Accra event): seat, a back of slats, legs splayed, arms */
function monoblocInto(k: Kit, x: number, z: number, ry: number, tint: number): void {
  const s: Surf = { layer: L.plastic, paint: 1, tint };
  const m = (px: number, py: number, pz: number, rx = 0, rz = 0) => at(x, 0, z, 0, ry).multiply(at(px, py, pz, rx, 0, rz));
  k.boxM(m(0, 0.44, 0.02), 0.44, 0.03, 0.42, s);
  k.boxM(m(0, 0.42, -0.19, 0.0), 0.44, 0.06, 0.03, s);
  for (const [px, pz] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.2], [0.2, 0.2]]) {
    k.boxM(m(px * 1.08, 0.22, pz * 1.08, (pz > 0 ? 1 : -1) * 0.08, (px > 0 ? -1 : 1) * 0.08), 0.045, 0.45, 0.045, s);
  }
  // the back: two posts and four slats, leaning back
  for (const px of [-0.2, 0.2]) k.boxM(m(px, 0.68, 0.22, -0.18), 0.05, 0.5, 0.035, s);
  for (let i = 0; i < 3; i++) k.boxM(m(0, 0.57 + i * 0.13, 0.207 + i * 0.023, -0.18), 0.36, 0.065, 0.025, s);
  for (const px of [-0.23, 0.23]) k.boxM(m(px, 0.63, 0.02), 0.04, 0.03, 0.4, s);
}

function monobloc(tint: number): Kit { const k = new Kit(); monoblocInto(k, 0, 0, 0, tint); return k; }

function plasticTable(tint: number): Kit {
  const k = new Kit();
  const s: Surf = { layer: L.plastic, paint: 1, tint };
  k.box(0, 0.7, 0, 0.8, 0.03, 0.8, s);
  k.box(0, 0.64, -0.38, 0.8, 0.06, 0.03, s); k.box(0, 0.64, 0.38, 0.8, 0.06, 0.03, s);
  k.box(-0.38, 0.64, 0, 0.03, 0.06, 0.8, s); k.box(0.38, 0.64, 0, 0.03, 0.06, 0.8, s);
  for (const [x, z] of [[-0.33, -0.33], [0.33, -0.33], [-0.33, 0.33], [0.33, 0.33]]) k.box(x, 0, z, 0.05, 0.66, 0.05, s);
  return k;
}

/** an event canopy (weddings, funerals, outdoorings): a steel frame, a peaked roof and a scalloped valance in two
 *  colours, chairs set out under it */
function canopy(c0: number, c1: number, chairs: number): Kit {
  const k = new Kit();
  const W = 6, H = 2.5, peak = 1.0;
  const st: Surf = { layer: L.steel, metal: 0.8 };
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) k.cyl((x * W) / 2, 0, (z * W) / 2, 0.025, 0.025, H, 6, st);
  for (const s of [-1, 1]) {
    k.bar({ x: -W / 2, y: H, z: (s * W) / 2 }, { x: W / 2, y: H, z: (s * W) / 2 }, 0.022, 6, st);
    k.bar({ x: (s * W) / 2, y: H, z: -W / 2 }, { x: (s * W) / 2, y: H, z: W / 2 }, 0.022, 6, st);
  }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.bar({ x: (x * W) / 2, y: H, z: (z * W) / 2 }, { x: 0, y: H + peak, z: 0 }, 0.02, 6, st);
  // the roof: four triangles, two colours in turn
  const roof = (a: THREE.Vector3, b: THREE.Vector3, tint: number) => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, 0, H + peak + 0.02, 0], 3));
    g.computeVertexNormals();
    k.add(g, new THREE.Matrix4(), { layer: L.fabric, paint: 1, tint, double: true });
  };
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new THREE.Vector3((x * W) / 2, H + 0.02, (z * W) / 2));
  for (let i = 0; i < 4; i++) roof(cs[i], cs[(i + 1) % 4], i % 2 ? c1 : c0);
  // the valance: scallops all round, in turn
  const sc = 12;
  for (let side = 0; side < 4; side++) {
    const a = cs[side], b = cs[(side + 1) % 4];
    for (let i = 0; i < sc; i++) {
      const p0 = a.clone().lerp(b, i / sc), p1 = a.clone().lerp(b, (i + 1) / sc), mid = p0.clone().lerp(p1, 0.5);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(
        [p0.x, H + 0.02, p0.z, p1.x, H + 0.02, p1.z, mid.x, H - 0.32, mid.z, p0.x, H + 0.02, p0.z, mid.x, H - 0.32, mid.z, p0.x, H - 0.2, p0.z,
          p1.x, H + 0.02, p1.z, p1.x, H - 0.2, p1.z, mid.x, H - 0.32, mid.z], 3));
      g.computeVertexNormals();
      k.add(g, new THREE.Matrix4(), { layer: L.fabric, paint: 1, tint: i % 2 ? c0 : c1, double: true });
    }
  }
  // chairs in rows facing -z
  const per = Math.ceil(Math.sqrt(chairs));
  for (let i = 0; i < chairs; i++) {
    const r = Math.floor(i / per), c = i % per;
    monoblocInto(k, -W / 2 + 0.8 + (c * (W - 1.6)) / Math.max(1, per - 1), -W / 2 + 1.2 + r * 0.85, Math.PI, i % 2 ? c0 : C.white);
  }
  return k;
}

// ------------------------------------------------------------------ utilities
/** a black ribbed Polytank on a steel stand */
function polytank(litres: number, standH: number, tint: number): Kit {
  const k = new Kit();
  const R = litres >= 2000 ? 0.75 : 0.55, Hh = litres >= 2000 ? 1.65 : 1.25;
  const st: Surf = { layer: L.steelRusty, paint: 1, tint: 0x2a2c2e, metal: 0.4 };
  if (standH > 0) {
    const s = R * 0.95;
    for (const [x, z] of [[-s, -s], [s, -s], [-s, s], [s, s]]) k.box(x, 0, z, 0.06, standH, 0.06, st);
    for (const y of [0.3, standH - 0.06]) {
      k.box(0, y, -s, 2 * s, 0.05, 0.05, st); k.box(0, y, s, 2 * s, 0.05, 0.05, st);
      k.box(-s, y, 0, 0.05, 0.05, 2 * s, st); k.box(s, y, 0, 0.05, 0.05, 2 * s, st);
    }
    for (const sd of [-1, 1]) k.bar({ x: -s, y: 0.35, z: sd * s }, { x: s, y: standH - 0.1, z: sd * s }, 0.018, 5, st);
    k.box(0, standH, 0, 2 * s + 0.1, 0.04, 2 * s + 0.1, { layer: L.plywood });
  }
  // the tank: ribbed sides, a domed top, its lid; an outlet pipe down
  const y0 = standH > 0 ? standH + 0.04 : 0, prof: [number, number][] = [[0.0, 0], [R - 0.05, 0], [R, 0.06]];
  const ribs = 6;
  for (let i = 0; i <= ribs * 2; i++) {
    const t = i / (ribs * 2), y = 0.06 + t * (Hh - 0.35);
    prof.push([R + (i % 2 ? 0.03 : 0), y]);
  }
  prof.push([R - 0.05, Hh - 0.22], [R * 0.75, Hh - 0.08], [0.24, Hh], [0.24, Hh + 0.06], [0.0, Hh + 0.07]);
  k.lathe(0, y0, 0, prof, 20, { layer: L.plastic, paint: 1, tint });
  k.cyl(0, y0 + Hh, 0, 0.23, 0.23, 0.08, 18, { layer: L.plastic, paint: 1, tint });
  k.bar({ x: R * 0.7, y: y0 + 0.08, z: 0 }, { x: R + 0.15, y: y0 + 0.08, z: 0 }, 0.025, 6, { layer: L.plastic, paint: 1, tint: 0x9a9a9a });
  k.bar({ x: R + 0.15, y: y0 + 0.08, z: 0 }, { x: R + 0.15, y: 0.05, z: 0 }, 0.025, 6, { layer: L.plastic, paint: 1, tint: 0x9a9a9a });
  return k;
}

/** a diesel generator set: a painted canopy with louvres, its exhaust, the fuel cap, on skids */
function generator(tint: number): Kit {
  const k = new Kit();
  const W = 1.9, D = 0.95, H = 1.15;
  const body: Surf = { layer: L.steelPaint, paint: 1, tint, metal: 0.3 };
  k.box(0, 0, -D / 2 + 0.06, W, 0.12, 0.1, { layer: L.steelRusty, paint: 1, tint: 0x222222 });
  k.box(0, 0, D / 2 - 0.06, W, 0.12, 0.1, { layer: L.steelRusty, paint: 1, tint: 0x222222 });
  k.box(0, 0.12, 0, W, H, D, body);
  for (let i = 0; i < 8; i++) for (const sd of [-1, 1]) k.box(-W / 2 + 0.25 + i * 0.07, 0.55, sd * (D / 2 + 0.01), 0.04, 0.45, 0.02, { layer: L.steel, paint: 0, metal: 0.5 });
  k.box(0.55, 0.45, -D / 2 - 0.01, 0.35, 0.4, 0.02, { layer: L.plastic, paint: 1, tint: 0x222428 });
  k.cyl(-0.6, 0.12 + H, 0.15, 0.05, 0.05, 0.35, 10, { layer: L.rust, metal: 0.3 });
  k.cyl(0.5, 0.12 + H, 0.2, 0.06, 0.06, 0.03, 10, { layer: L.steel, metal: 0.7 });
  for (const sd of [-1, 1]) k.box(sd * (W / 2 - 0.2), 0.12 + H, 0, 0.08, 0.06, 0.25, { layer: L.steel, metal: 0.8 });
  return k;
}

/** a waste skip (the city's green skips) or a 240 l wheelie bin */
function skip(tint: number): Kit {
  const k = new Kit();
  const s: Surf = { layer: L.steelRusty, paint: 1, tint, metal: 0.3 };
  // tapered sides: an extruded trapezoid
  k.extrude([[-1.9, 0], [1.9, 0], [2.3, 1.4], [-2.3, 1.4]], 1.8, at(0, 0.1, -0.9), s);
  for (const x of [-1.2, 0, 1.2]) k.box(x, 0, 0, 0.12, 0.12, 1.9, { layer: L.steelRusty, paint: 1, tint: 0x222222 });
  for (const sd of [-1, 1]) k.bar({ x: sd * 2.15, y: 1.1, z: -0.5 }, { x: sd * 2.15, y: 1.1, z: 0.5 }, 0.05, 6, { layer: L.steel, metal: 0.8 });
  // rubbish heaped over the rim
  for (let i = 0; i < 9; i++) k.add(new THREE.IcosahedronGeometry(0.35 + (i % 3) * 0.12, 0), at(-1.6 + i * 0.4, 1.45 + (i % 2) * 0.12, (i % 3 - 1) * 0.3), { layer: L.plastic, paint: 1, tint: [0x3a3a3a, 0x2a5aa0, 0xc8c8c0, 0x6a4a2a][i % 4] });
  return k;
}

function wheelieBin(tint: number): Kit {
  const k = new Kit();
  const s: Surf = { layer: L.plastic, paint: 1, tint };
  k.extrude([[-0.29, 0], [0.29, 0], [0.33, 1.0], [-0.33, 1.0]], 0.7, at(0, 0.06, -0.35), s);
  k.boxM(at(0, 1.08, 0.02, -0.06), 0.72, 0.05, 0.8, s);
  for (const sd of [-1, 1]) k.add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12), at(sd * 0.27, 0.1, 0.33, 0, 0, Math.PI / 2), { layer: L.rubber });
  return k;
}

// ------------------------------------------------------------------ signs
/** a roadside billboard: a 12 x 4 m face on a frame, a catwalk with its rail, four lamps, on two steel legs */
function billboard(design: number): Kit {
  const k = new Kit();
  const W = 12, H = 4, y0 = 5;
  const st: Surf = { layer: L.steelRusty, paint: 1, tint: 0x3d4046, metal: 0.5 };
  for (const x of [-3.5, 3.5]) { k.box(x, 0, 0.3, 0.45, y0 + H, 0.45, st); k.box(x, 0, 0.3, 1.2, 0.4, 1.2, { layer: L.concrete }); }
  k.box(0, y0 - 0.15, 0.25, W, 0.15, 0.9, st);
  for (let i = 0; i <= 12; i++) k.box(-W / 2 + i, y0, 0.05, 0.08, H, 0.08, st);
  k.box(0, y0, 0.1, W, H, 0.06, st);
  const { s, v0 } = signSurf(design, 0.0);
  k.quad(W, H, at(0, y0 + H / 2, -0.01, 0, Math.PI), s, [0, v0, 1, v0 + 0.5]);
  // catwalk and its rail, lamps on arms
  for (let i = 0; i <= 6; i++) k.box(-W / 2 + i * 2, y0 - 0.15, -0.55, 0.04, 1.0, 0.04, st);
  k.bar({ x: -W / 2, y: y0 + 0.85, z: -0.55 }, { x: W / 2, y: y0 + 0.85, z: -0.55 }, 0.025, 5, st);
  for (const x of [-4.5, -1.5, 1.5, 4.5]) {
    k.bar({ x, y: y0 - 0.1, z: -0.5 }, { x, y: y0 - 0.1, z: -1.5 }, 0.03, 5, st);
    k.box(x, y0 - 0.22, -1.55, 0.5, 0.12, 0.25, { layer: L.steel, metal: 0.6 });
    k.box(x, y0 - 0.235, -1.55, 0.42, 0.02, 0.2, { layer: L.plastic, paint: 1, tint: 0xfff4d0, glow: 1 });
  }
  return k;
}

/** a signboard on two posts at a gate: a church, a school, a shop down the lane */
function signPost(design: number, tint: number): Kit {
  const k = new Kit();
  for (const x of [-1.45, 1.45]) {
    k.box(x, 0, 0, 0.1, 2.7, 0.1, { layer: L.steelPaint, paint: 1, tint, metal: 0.3 });
    k.box(x, 0, 0, 0.3, 0.15, 0.3, { layer: L.concrete });
  }
  signBoard(k, 0, 2.0, 0, 3.0, 1.4, design);
  return k;
}

// ------------------------------------------------------------------ the coast
/** the canoes' hull colours, by design */
const CANOE_TINTS = [0x1f6fb5, 0xc23b22, 0x2e8b4a, 0xe8b820];

const CANOE_LN = 14, CANOE_B = 1.05;
/** a canoe's section at t along it (0 bow, 1 stern), a round it from the +z gunwale (0..pi): (z, y) in its model */
function canoeSection(t: number, a: number): [number, number] {
  const D = 0.95;
  const half = CANOE_B * Math.max(0.07, Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, t))), 0.55));
  const depth = D * (1 + 0.55 * Math.pow(2 * t - 1, 4)), sheer = 0.45 * Math.pow(2 * t - 1, 6);
  return [Math.cos(a) * half, sheer + depth * (1 - Math.sin(a) * 0.95) + 0.05 - depth * 0.05];
}

/** a whole canoe's flags, bow, stern and amidships: where each pole stands in its model (on the gunwales' line, on the
 *  middle), its height, and its flag's size; drawn by the flag asset (src/render/flags) where Quality.flags is on, and
 *  then left out of the model (kitModel's `flags`) */
export const CANOE_FLAGS = [0.04, 0.96, 0.5].map((t) => ({ x: (t - 0.5) * CANOE_LN, y: canoeSection(t, 0)[1], z: 0, h: 1.6, fly: 0.7, hoist: 0.45 }));

/** where a broken canoe broke: the piece kept runs from its end (the bow's, t = 0, or the stern's, t = 1) to the break,
 *  which crosses the hull at t = `at(a)` (a: round the section from the +z gunwale, 0..pi) */
interface Break { bow: boolean; at: (a: number) => number }

/** a Fante fishing canoe (Jamestown, Chorkor, Teshie): a dugout hull with planked sides raised at bow and stern, its
 *  painted band and motto down both sides, thwarts, an outboard on its bracket, flags at the ends, a heap of nets.
 *  Broken (`brk`): the piece of it up to the break, a wreck (its paint faded by the sun, the break's raw wood and
 *  splinters showing, no outboard, flags or nets) */
function canoe(design: number, hullTint: number, brk?: Break, k = new Kit(), flags = true): Kit {
  const Ln = CANOE_LN, B = CANOE_B, n = 28, m = 9;
  // (a wreck's paint, bleached towards the grey of old timber)
  const tint = brk ? new THREE.Color(hullTint).lerp(new THREE.Color(0xb3ab9c), 0.45).getHex() : hullTint;
  // the hull: stations along x, a U section (a, from one gunwale round the keel to the other, 0..pi); outside, and
  // inside in timber
  const sec = canoeSection;
  const ring = (t: number) => Array.from({ length: m }, (_, j) => sec(t, (Math.PI * j) / (m - 1)));
  /** the stretch of t a grid's row at section angle a keeps (all of [t0, t1], or up to the break) */
  const span = (a: number, t0: number, t1: number): [number, number] =>
    !brk ? [t0, t1] : brk.bow ? [t0, Math.min(t1, brk.at(a))] : [Math.max(t0, brk.at(a)), t1];
  /** whether a point at t on the section angle a is on the piece kept */
  const kept = (t: number, a: number) => !brk || (brk.bow ? t <= brk.at(a) : t >= brk.at(a));
  // (texture u runs with t over the grid's whole [t0, t1], so a break cuts the paint and the motto, not squeezes them)
  const grid = (a0: number, a1: number, rows: number, push: number, inside: boolean, t0 = 0, t1 = 1, steps = n) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= rows; j++) {
        const a = a0 + ((a1 - a0) * j) / rows, [lo, hi] = span(a, t0, t1), t = lo + ((hi - lo) * i) / steps, x = (t - 0.5) * Ln;
        const [z, y] = sec(t, a);
        pos.push(x, y + (inside ? 0.04 : 0), z * push);
        uv.push((t - t0) / (t1 - t0), j / rows);
      }
    }
    const w = rows + 1;
    for (let i = 0; i < steps; i++) for (let j = 0; j < rows; j++) {
      const a = i * w + j, b = a + w;
      // (rows run from the +z gunwale down round the keel: x by the row's way is inward, so the outside winds the other way)
      if (inside) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  // (a piece has its stations along its own length, as dense as the whole hull's, and twice the rows round its section:
  // the break's line is drawn by them)
  const hullSteps = brk ? Math.ceil(n * 0.62) : n, hullRows = brk ? 2 * (m - 1) : m - 1;
  k.add(grid(0, Math.PI, hullRows, 1, false, 0, 1, hullSteps), new THREE.Matrix4(), { layer: L.woodPainted, paint: 1, tint }, { su: Ln, sv: 2.4 });
  k.add(grid(0, Math.PI, hullRows, 0.94, true, 0, 1, hullSteps), new THREE.Matrix4(), { layer: L.timber, tint: 0xb89a7a }, { su: Ln, sv: 2.4 });
  // the painted band and motto down each side, from the gunwale two thirds of the way to the keel: the design twice
  // along the hull, read from bow to stern on one side and stern to bow on the other (right way up on both)
  const { s, v0 } = signSurf(design, 0);
  // (on the +z side the gunwale is the grid's first row and the text runs with x; on the -z side, the last row, and it
  // runs against x: a viewer on either side reads it left to right)
  for (const [a0, a1, far] of [[0.02, 0.36 * Math.PI, false], [0.64 * Math.PI, Math.PI - 0.02, true]] as [number, number, boolean][]) {
    const g = grid(a0, a1, 4, 1.012, false, 0.1, 0.9, brk ? 20 : 32), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * 2, v = uv.getY(i);
      uv.setXY(i, far ? 2 - u : u, v0 + (far ? 1 - v : v) * 0.5);
    }
    k.add(g, new THREE.Matrix4(), { ...s, double: true }, 'raw');
  }
  // the stem and stern posts closing the ends (a piece keeps its own end's)
  for (const t of [0, 1]) {
    if (!kept(t, Math.PI / 2)) continue;
    const [, yTop] = sec(t, 0), [, yKeel] = sec(t, Math.PI / 2), x = (t - 0.5) * Ln;
    k.boxM(at(x + (t ? -0.04 : 0.04), (yTop + yKeel) / 2, 0), 0.16, yTop - yKeel + 0.1, 2 * B * 0.07 + 0.04, { layer: L.woodPainted, paint: 1, tint });
  }
  // gunwale rails, thwarts (up to the break)
  for (const sd of [-1, 1]) {
    const a = sd > 0 ? 0 : Math.PI;
    const pts = Array.from({ length: 15 }, (_, i) => 0.03 + (0.94 * i) / 14).filter((t) => kept(t, a));
    if (brk) pts.splice(brk.bow ? pts.length : 0, 0, brk.at(a) + (brk.bow ? -0.004 : 0.004));
    if (pts.length < 2) continue;
    k.tube(pts.map((t) => { const r = ring(t); return new THREE.Vector3((t - 0.5) * Ln, r[0][1] + 0.02, sd * r[0][0]); }), 0.04, 4, { layer: L.timber }, brk ? 10 : 18);
  }
  for (const t of [0.25, 0.4, 0.55, 0.7]) {
    if (!kept(t + 0.01, 0) || !kept(t + 0.01, Math.PI) || !kept(t - 0.01, 0) || !kept(t - 0.01, Math.PI)) continue;
    const r = ring(t);
    k.box((t - 0.5) * Ln, r[0][1] - 0.15, 0, 0.18, 0.05, 2 * r[0][0] * 0.95, { layer: L.timber });
  }
  if (brk) {
    // the break: the planks' raw ends between the outside and the inside, round the section, and splinters off them
    // (on the hull's own rows, so its edges meet the outside's and the inside's)
    const raw: Surf = { layer: L.timber, tint: 0xe2cfaa, double: true }, rows = hullRows, pos: number[] = [], idx: number[] = [], uv: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const a = (Math.PI * j) / rows, t = brk.at(a), [z, y] = sec(t, a), x = (t - 0.5) * Ln;
      pos.push(x, y, z, x, y + 0.04, z * 0.94);
      uv.push(j / rows, 0, j / rows, 1);
      if (j < rows) idx.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(g, new THREE.Matrix4(), raw, { su: 3, sv: 0.05 });
    const out = brk.bow ? 1 : -1;
    for (const [a, len, tilt] of [[0.18, 0.42, 0.25], [0.55, 0.3, -0.35], [1.2, 0.36, 0.15], [1.95, 0.28, -0.2], [2.6, 0.45, 0.3], [2.95, 0.25, -0.1]] as [number, number, number][]) {
      const t = brk.at(a), [z, y] = sec(t, a), x = (t - 0.5) * Ln;
      // (a splinter: a sliver of the plank, sticking out of the break and bent off its line)
      k.boxM(at(x + out * len * 0.42, y + 0.02, z * 0.97, 0, tilt * out, tilt * 0.6), len, 0.025, 0.06 + 0.04 * (a % 1), { layer: L.timber, tint: 0xd9c49e });
    }
    return k;
  }
  // the outboard on its bracket at the stern (port side aft), a fuel tank
  const st = ring(0.88)[0];
  k.box(0.38 * Ln, st[1] - 0.2, -st[0] - 0.1, 0.25, 0.25, 0.3, { layer: L.timber });
  k.box(0.38 * Ln, st[1] - 0.05, -st[0] - 0.2, 0.32, 0.45, 0.42, { layer: L.plastic, paint: 1, tint: 0x1d1d1f });
  k.box(0.38 * Ln, st[1] - 0.9, -st[0] - 0.2, 0.1, 0.85, 0.12, { layer: L.steel, metal: 0.6 });
  k.box(0.3 * Ln, ring(0.8)[3][1] + 0.02, 0, 0.45, 0.3, 0.3, { layer: L.plastic, paint: 1, tint: C.red });
  // flags on poles at bow and stern (the flag asset's where it is on: CANOE_FLAGS)
  if (flags) for (const [t, col] of [[0.04, C.yellow], [0.96, C.red], [0.5, C.green]] as [number, number][]) {
    const r = ring(t), x = (t - 0.5) * Ln, y = r[0][1];
    k.bar({ x, y, z: 0 }, { x, y: y + 1.6, z: 0 }, 0.02, 4, { layer: L.timber });
    k.quad(0.7, 0.45, at(x - 0.36, y + 1.35, 0, 0, 0, 0), { layer: L.fabric, paint: 1, tint: col, double: true });
  }
  // a heap of nets amidships
  for (let i = 0; i < 6; i++) k.add(new THREE.IcosahedronGeometry(0.35, 0), at(-1.5 + i * 0.45, ring(0.45)[4][1] + 0.25, (i % 2 - 0.5) * 0.25, 0, i, 0, 1.3, 0.5, 1), { layer: L.fabric, paint: 1, tint: [0x2f6b4a, 0x2a4a7a, 0x1d5a5a][i % 3] });
  return k;
}

/** a break across the hull, a little ragged: the planks gave at different places round it (t by section angle) */
const ragged = (t0: number, slant: number) => (a: number) =>
  t0 + slant * Math.cos(a) + 0.009 * Math.sin(a * 7.3 + 1.1) + 0.006 * Math.sin(a * 13.1);

/** half a canoe, broken across in the middle (a wreck on the beach or the sea bed), its middle at the origin: the bow
 *  half or the stern half */
function canoeHalf(design: number, hullTint: number, bow: boolean): Kit {
  const k = new Kit();
  // (the whole canoe's frame moved so the half's own middle is the model's: the gizmo sits on it)
  k.within(at(bow ? 3.5 : -3.5, 0, 0), () => canoe(design, hullTint, { bow, at: ragged(0.5, 0.01) }, k));
  return k;
}

/** a canoe broken diagonally across, its two pieces lying where they fell: the stern piece pulled off a little and
 *  turned */
function canoeBroken(design: number, hullTint: number): Kit {
  const k = new Kit(), brk = ragged(0.47, 0.11);
  canoe(design, hullTint, { bow: true, at: brk }, k);
  k.within(at(0.75, 0, 0.4, 0, -0.16, 0), () => canoe(design, hullTint, { bow: false, at: brk }, k));
  return k;
}

/** a Chorkor fish smoker: a long oven of cement-rendered block, fire mouths along the front, trays of fish on top */
function fishSmoker(): Kit {
  const k = new Kit();
  const W = 2.4, D = 1.1, H = 0.75;
  const wall: Surf = { layer: L.concrete, tint: 0x8a7868 };
  k.box(0, 0, -D / 2 + 0.1, W, H, 0.2, wall); k.box(0, 0, D / 2 - 0.1, W, H, 0.2, wall);
  k.box(-W / 2 + 0.1, 0, 0, 0.2, H, D, wall); k.box(W / 2 - 0.1, 0, 0, 0.2, H, D, wall);
  k.box(0, 0, 0, W - 0.4, 0.05, D - 0.4, { layer: L.rubber });
  // fire mouths: dark arches in the front
  for (const x of [-0.6, 0.6]) k.box(x, 0, -D / 2 - 0.005, 0.45, 0.35, 0.02, { layer: L.rubber });
  // stacked trays of fish
  for (let j = 0; j < 4; j++) {
    const y = H + j * 0.12;
    k.box(0, y, 0, W - 0.1, 0.03, D - 0.05, { layer: L.timber });
    for (let i = 0; i < 7; i++) for (let r = 0; r < 3; r++) k.add(new THREE.OctahedronGeometry(0.06, 0), at(-W / 2 + 0.3 + i * 0.3, y + 0.05, -D / 2 + 0.25 + r * 0.3, 0, 0.3 * (i % 3), 0, 2.2, 0.6, 0.8), { layer: L.steelPaint, paint: 1, tint: 0x9a6a2a, metal: 0.1 });
  }
  return k;
}

/** a truck pusher's cart: a timber bed with sides, two car tyres on an axle, long handles, a leg at the front */
function handcart(): Kit {
  const k = new Kit();
  k.box(0, 0.62, 0, 2.2, 0.06, 1.0, { layer: L.timber });
  for (const sd of [-1, 1]) k.box(0, 0.68, sd * 0.48, 2.2, 0.22, 0.04, { layer: L.timber });
  k.box(-1.08, 0.68, 0, 0.04, 0.22, 1.0, { layer: L.timber });
  for (const sd of [-1, 1]) {
    k.add(new THREE.TorusGeometry(0.24, 0.09, 10, 18), at(0.2, 0.33, sd * 0.62), { layer: L.rubber });
    k.cyl(0.2, 0.33 - 0.035, sd * 0.62, 0.17, 0.17, 0.07, 14, { layer: L.steelRusty, paint: 0 });
    k.bar({ x: 1.1, y: 0.62, z: sd * 0.42 }, { x: 2.0, y: 0.85, z: sd * 0.42 }, 0.03, 6, { layer: L.timber });
  }
  k.bar({ x: 0.2, y: 0.33, z: -0.62 }, { x: 0.2, y: 0.33, z: 0.62 }, 0.025, 6, { layer: L.steel, metal: 0.8 });
  k.box(-0.9, 0, 0, 0.06, 0.62, 0.06, { layer: L.timber });
  return k;
}

/** a telecom mast: a three-legged lattice 30 m high, panel antennas and dishes at the top, its ladder */
function mast(): Kit {
  const k = new Kit();
  const H = 30, levels = 10;
  const st: Surf = { layer: L.galvanised, metal: 0.7 };
  const legAt = (i: number, y: number) => { const r = 1.6 - (1.2 * y) / H, a = (i * Math.PI * 2) / 3; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); };
  for (let i = 0; i < 3; i++) k.bar(legAt(i, 0), legAt(i, H), 0.06, 6, st);
  for (let l = 0; l < levels; l++) {
    const y0 = (l * H) / levels, y1 = ((l + 1) * H) / levels;
    for (let i = 0; i < 3; i++) {
      k.bar(legAt(i, y1), legAt((i + 1) % 3, y1), 0.025, 4, st);
      k.bar(legAt(i, y0), legAt((i + 1) % 3, y1), 0.02, 4, st);
      k.bar(legAt((i + 1) % 3, y0), legAt(i, y1), 0.02, 4, st);
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3, p = legAt(i, 0);
    k.box(p.x, 0, p.z, 0.8, 0.5, 0.8, { layer: L.concrete });
    // panels at the top, facing out
    for (const y of [H - 2.2, H - 0.6]) k.boxM(at(Math.cos(a + 0.5) * 0.9, y, Math.sin(a + 0.5) * 0.9, 0, -a - 0.5), 0.3, 1.4, 0.12, { layer: L.plastic, paint: 1, tint: 0xe8e8e4 });
    // a microwave dish facing out
    k.add(new THREE.CylinderGeometry(0.35, 0.3, 0.15, 16), at(Math.cos(a + 1.5) * 0.7, H - 4.5, Math.sin(a + 1.5) * 0.7, 0, -(a + 1.5), Math.PI / 2),
      { layer: L.plastic, paint: 1, tint: 0xd8d8d4 });
  }
  k.bar({ x: 0, y: 0, z: 0 }, { x: 0, y: H + 2.5, z: 0 }, 0.04, 6, st);
  k.box(0, H + 2.5, 0, 0.15, 0.15, 0.15, { layer: L.plastic, paint: 1, tint: C.red, glow: 1 });
  return k;
}

// ------------------------------------------------------------------ the library
const SHOP_SIGNS: [number, string, number][] = [
  [SIGN.momo, 'Mobile money', C.containerYellow], [SIGN.godIsKing, 'Provisions', C.containerBlue], [SIGN.phones, 'Phone repairs', C.containerRed],
  [SIGN.nyameAdom, 'Spare parts', C.containerGreen], [SIGN.blessedHands, 'Salon', 0xb04a7a], [SIGN.sweetMother, 'Chop bar', C.containerGreen],
];
const KIOSK_SIGNS: [number, string, number][] = [
  [SIGN.chemical, 'Chemical seller', C.white], [SIGN.waakye, 'Waakye', C.orange], [SIGN.coconut, 'Coconut', C.kioskGreen], [SIGN.vulcanizer, 'Vulcanizer', C.kioskBlue],
];
const BOARDS: [number, string][] = [[SIGN.volta, 'Volta Water'], [SIGN.akwaaba, 'Akwaaba Bank'], [SIGN.labadi, 'Labadi Paints'], [SIGN.sunrise, 'Sunrise FM'], [SIGN.malt, 'Gold Coast Malt'], [SIGN.kente, 'Kente Telecom']];

export const KIT_DEFS: KitDef[] = [
  ...SHOP_SIGNS.map(([d, n]) => ({ id: `accra/container-shop#${d}`, name: `Container shop: ${n}`, category: 'Accra trade', icon: '🏪', tags: 'container shop kiosk store' })),
  ...KIOSK_SIGNS.map(([d, n]) => ({ id: `accra/kiosk#${d}`, name: `Kiosk: ${n}`, category: 'Accra trade', icon: '🛖', tags: 'kiosk wooden shop' })),
  { id: 'accra/table-stall', name: 'Table-top seller', category: 'Accra trade', icon: '🍅', tags: 'market table tomatoes seller' },
  { id: 'accra/umbrella#0', name: 'Market umbrella (red)', category: 'Accra trade', icon: '⛱', tags: 'umbrella market' },
  { id: 'accra/umbrella#1', name: 'Market umbrella (blue)', category: 'Accra trade', icon: '⛱', tags: 'umbrella market' },
  { id: 'accra/market-shed', name: 'Market shed', category: 'Accra trade', icon: '🏚', tags: 'market shed makola stall' },
  { id: 'accra/canopy#0', name: 'Event canopy (white and red)', category: 'Accra events', icon: '⛺', tags: 'canopy tent funeral wedding event' },
  { id: 'accra/canopy#1', name: 'Event canopy (white and blue)', category: 'Accra events', icon: '⛺', tags: 'canopy tent funeral wedding event' },
  { id: 'accra/canopy#2', name: 'Event canopy, empty', category: 'Accra events', icon: '⛺', tags: 'canopy tent' },
  { id: 'accra/monobloc', name: 'Plastic chair', category: 'Accra events', icon: '🪑', tags: 'chair monobloc plastic' },
  { id: 'accra/plastic-table', name: 'Plastic table', category: 'Accra events', icon: '🟥', tags: 'table plastic' },
  { id: 'accra/polytank#1000', name: 'Polytank on a stand', category: 'Accra utilities', icon: '🛢', tags: 'water tank polytank' },
  { id: 'accra/polytank#2000', name: 'Polytank, large', category: 'Accra utilities', icon: '🛢', tags: 'water tank polytank' },
  { id: 'accra/generator', name: 'Generator', category: 'Accra utilities', icon: '⚡', tags: 'generator diesel dumsor' },
  { id: 'accra/skip', name: 'Waste skip', category: 'Accra utilities', icon: '🗑', tags: 'skip rubbish waste' },
  // (the coded wheelie, accra/wheelie-bin, is no longer a card: the library's bin is the game's own, src/render/gameProps.ts;
  // it is still made below for a placement that names it)
  { id: 'accra/mast', name: 'Telecom mast', category: 'Accra utilities', icon: '📡', tags: 'mast tower antenna telecom' },
  ...BOARDS.map(([d, n]) => ({ id: `accra/billboard#${d}`, name: `Billboard: ${n}`, category: 'Accra signs', icon: '🪧', tags: 'billboard advert sign' })),
  { id: `accra/signpost#${SIGN.chapel}`, name: 'Signboard: chapel', category: 'Accra signs', icon: '⛪', tags: 'sign church chapel' },
  { id: `accra/signpost#${SIGN.school}`, name: 'Signboard: school', category: 'Accra signs', icon: '🏫', tags: 'sign school' },
  ...[0, 1, 2, 3].map((i) => ({ id: `accra/canoe#${SIGN.canoe0 + i}`, name: `Fishing canoe ${i + 1}`, category: 'Accra coast', icon: '🛶', tags: 'canoe boat fishing' })),
  ...[0, 2].map((i) => ({ id: `accra/canoe-bow#${SIGN.canoe0 + i}`, name: `Half canoe, bow end ${i / 2 + 1}`, category: 'Accra coast', icon: '🛶', tags: 'canoe boat wreck broken half old' })),
  ...[1, 3].map((i) => ({ id: `accra/canoe-stern#${SIGN.canoe0 + i}`, name: `Half canoe, stern end ${(i + 1) / 2}`, category: 'Accra coast', icon: '🛶', tags: 'canoe boat wreck broken half old' })),
  { id: `accra/canoe-broken#${SIGN.canoe2}`, name: 'Canoe broken diagonally', category: 'Accra coast', icon: '🛶', tags: 'canoe boat wreck broken diagonal old' },
  { id: 'accra/fish-smoker', name: 'Fish smoker', category: 'Accra coast', icon: '🐟', tags: 'fish smoker oven chorkor' },
  { id: 'accra/handcart', name: "Truck pusher's cart", category: 'Accra trade', icon: '🛒', tags: 'cart truck pusher' },
];

/** a kit model by its library id (null: not one of the kit's); `flags` false: a canoe without its flags (the flag
 *  asset flies them) */
export function kitModel(id: string, o: { flags?: boolean } = {}): Kit | null {
  const [base, v] = id.split('#'), n = Number(v ?? 0);
  switch (base) {
    case 'accra/container-shop': return containerShop(n, SHOP_SIGNS.find((s) => s[0] === n)?.[2] ?? C.containerBlue);
    case 'accra/kiosk': return kiosk(n, KIOSK_SIGNS.find((s) => s[0] === n)?.[2] ?? C.kioskBlue);
    case 'accra/table-stall': return tableStall();
    case 'accra/umbrella': return n ? umbrella(C.blue, C.white) : umbrella(C.red, C.white);
    case 'accra/market-shed': return marketShed();
    case 'accra/canopy': return n === 1 ? canopy(C.blue, C.white, 16) : n === 2 ? canopy(C.white, C.red, 0) : canopy(C.red, C.white, 16);
    case 'accra/monobloc': return monobloc(C.white);
    case 'accra/plastic-table': return plasticTable(C.white);
    case 'accra/polytank': return polytank(n || 1000, n >= 2000 ? 0 : 2.4, C.tankBlack);
    case 'accra/generator': return generator(0xd8a400);
    case 'accra/skip': return skip(C.skipGreen);
    case 'accra/wheelie-bin': return wheelieBin(C.skipGreen);
    case 'accra/mast': return mast();
    case 'accra/billboard': return billboard(n);
    case 'accra/signpost': return signPost(n, C.blue);
    case 'accra/canoe': return canoe(n || SIGN.canoe0, CANOE_TINTS[(n - SIGN.canoe0) & 3], undefined, new Kit(), o.flags !== false);
    case 'accra/canoe-bow': return canoeHalf(n || SIGN.canoe0, CANOE_TINTS[(n - SIGN.canoe0) & 3], true);
    case 'accra/canoe-stern': return canoeHalf(n || SIGN.canoe0, CANOE_TINTS[(n - SIGN.canoe0) & 3], false);
    case 'accra/canoe-broken': return canoeBroken(n || SIGN.canoe0, CANOE_TINTS[(n - SIGN.canoe0) & 3]);
    case 'accra/fish-smoker': return fishSmoker();
    case 'accra/handcart': return handcart();
    default: return null;
  }
}

/** the kit's fit: its models are made in metres */
export const isKit = (id: string) => id.startsWith('accra/');
