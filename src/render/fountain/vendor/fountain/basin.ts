// The stone: a basin's coping, outer wall, inner wall and floor; the pedestal and the tier bowls on it; the nozzles'
// fittings and the lamps in the floor. Made once a fountain; the parts under water take the underwater material
// (caustics), the rest granite. Static: drawn in the shadow map only when the sun moves.
import * as THREE from 'three';
import type { FountainSpec } from './spec';

export interface BasinMeshes {
  /** stone above the water (granite) */
  stone: THREE.BufferGeometry[];
  /** surfaces that go under the water (mosaic and caustics) */
  wet: THREE.BufferGeometry[];
  /** the bowls and pedestal (granite, their lower parts under the pool's water) */
  bowls: THREE.BufferGeometry[];
  /** nozzle fittings (brass) */
  fittings: THREE.BufferGeometry | null;
}

/** the round basin's ring of stone as a lathe: outer wall up, coping (with a small drip edge), inner wall down */
function roundRim(r: number, w: number, top: number, floor: number, plinth = 0): THREE.BufferGeometry {
  const pts = [
    // ACCRA: its outer wall down to the lowest ground under it (plinth)
    new THREE.Vector2(r + w + 0.02, -plinth),
    new THREE.Vector2(r + w + 0.02, top - 0.06),
    new THREE.Vector2(r + w + 0.05, top - 0.05),
    new THREE.Vector2(r + w + 0.05, top - 0.01),
    new THREE.Vector2(r + w + 0.035, top),
    new THREE.Vector2(r + 0.015, top),
    new THREE.Vector2(r, top - 0.015),
  ];
  const g = new THREE.LatheGeometry(pts, 128);
  void floor;
  return g;
}

/** the inner wall (from just under the coping to the floor) and the floor itself, mosaic: uv in metres */
function roundWet(r: number, top: number, floor: number): THREE.BufferGeometry[] {
  const wall = new THREE.CylinderGeometry(r, r, top - 0.015 - floor, 128, 1, true);
  wall.translate(0, (top - 0.015 + floor) / 2, 0);
  // inside faces: flip the winding
  const idx = wall.index!;
  for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
  const nrm = wall.getAttribute('normal');
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
  const uv = wall.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * r, uv.getY(i) * (top - floor));
  const fl = new THREE.CircleGeometry(r, 128);
  fl.rotateX(-Math.PI / 2);
  fl.translate(0, floor, 0);
  const fuv = fl.getAttribute('uv');
  const fp = fl.getAttribute('position');
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fp.getX(i), fp.getZ(i));
  return [wall, fl];
}

/** a long basin's stone: the four outer faces, the coping's top (a frame), and a 15 mm lip inside it down to where
 *  the tiles start, the same as the round one's. No face of the stone lies on a tiled one (no fighting over depth) */
function rectRim(hx: number, hz: number, w: number, top: number, wallBack = false, plinth = 0): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const ox = hx + w, oz = hz + w, lip = 0.015;
  const face = (len: number, h: number, y0: number, x: number, z: number, rot: number) => {
    const p = new THREE.PlaneGeometry(len, h);
    const uv = p.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / 2, (uv.getY(i) * h) / 2);
    p.rotateY(rot);
    p.translate(x, y0 + h / 2, z);
    out.push(p);
  };
  // outside, facing out (ACCRA: down to the lowest ground under it, plinth)
  face(ox * 2, top + plinth, -plinth, 0, oz, 0);
  face(ox * 2, top + plinth, -plinth, 0, -oz, Math.PI);
  face(oz * 2, top + plinth, -plinth, ox, 0, Math.PI / 2);
  face(oz * 2, top + plinth, -plinth, -ox, 0, -Math.PI / 2);
  // the lip inside, facing in (none against a wall: its face is the pool's back)
  if (!wallBack) face(hx * 2, lip, top - lip, 0, -hz, 0);
  face(hx * 2, lip, top - lip, 0, hz, Math.PI);
  face(hz * 2, lip, top - lip, -hx, 0, Math.PI / 2);
  face(hz * 2, lip, top - lip, hx, 0, -Math.PI / 2);
  // the coping's top
  const frame = new THREE.Shape();
  frame.moveTo(-ox, -oz); frame.lineTo(ox, -oz); frame.lineTo(ox, oz); frame.lineTo(-ox, oz); frame.lineTo(-ox, -oz);
  const inner = new THREE.Path();
  inner.moveTo(-hx, -hz); inner.lineTo(hx, -hz); inner.lineTo(hx, hz); inner.lineTo(-hx, hz); inner.lineTo(-hx, -hz);
  frame.holes.push(inner);
  const t = new THREE.ShapeGeometry(frame);
  t.rotateX(-Math.PI / 2);
  t.translate(0, top, 0);
  const tuv = t.getAttribute('uv'), tp = t.getAttribute('position');
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tp.getX(i) / 2, tp.getZ(i) / 2);
  out.push(t);
  return out;
}

function rectWet(hx: number, hz: number, top: number, floor: number, wallBack = false): THREE.BufferGeometry[] {
  // (up to the stone's lip, 15 mm under the coping)
  const h = top - 0.015 - floor;
  const out: THREE.BufferGeometry[] = [];
  const wall = (len: number, x: number, z: number, rot: number) => {
    const p = new THREE.PlaneGeometry(len, h);
    const uv = p.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * h);
    p.rotateY(rot);
    p.translate(x, floor + h / 2, z);
    out.push(p);
  };
  if (!wallBack) wall(hx * 2, 0, -hz, 0);
  wall(hx * 2, 0, hz, Math.PI);
  wall(hz * 2, -hx, 0, Math.PI / 2);
  wall(hz * 2, hx, 0, -Math.PI / 2);
  const fl = new THREE.PlaneGeometry(hx * 2, hz * 2);
  fl.rotateX(-Math.PI / 2);
  fl.translate(0, floor, 0);
  const fuv = fl.getAttribute('uv');
  const fp = fl.getAttribute('position');
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fp.getX(i), fp.getZ(i));
  out.push(fl);
  return out;
}

/** a tier bowl as a lathe: a moulded lip, the dish's outer curve under it, the water's dish inside */
function bowl(r: number, y: number, depth: number, stem: number): THREE.BufferGeometry {
  const lip = 0.08, top = y + 0.035;
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(stem * 0.8, y - depth - 0.25));
  // the outside of the dish, a curve from the stem out to under the lip
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, rr = stem * 0.8 + (r + lip - stem * 0.8) * Math.sin((t * Math.PI) / 2);
    pts.push(new THREE.Vector2(rr, y - depth - 0.25 + (depth + 0.2) * (1 - Math.cos((t * Math.PI) / 2))));
  }
  pts.push(new THREE.Vector2(r + lip + 0.015, top - 0.02));
  pts.push(new THREE.Vector2(r + lip, top));
  pts.push(new THREE.Vector2(r + 0.01, top));
  pts.push(new THREE.Vector2(r, top - 0.03));
  // the inside, down to the dish's floor under the water
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector2(r * (1 - t * t * 0.95), top - 0.03 - depth * Math.sin((t * Math.PI) / 2)));
  }
  pts.push(new THREE.Vector2(0.001, top - 0.03 - depth));
  return new THREE.LatheGeometry(pts, 96);
}

/** the pedestal: a turned column from the floor up through the bowls, with a collar under each */
function pedestal(r: number, floor: number, top: number, bowls: { y: number; depth: number }[]): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, floor), new THREE.Vector2(r * 1.35, floor), new THREE.Vector2(r * 1.35, floor + 0.12), new THREE.Vector2(r, floor + 0.2)];
  for (const b of bowls) {
    const y = b.y - b.depth - 0.25;
    pts.push(new THREE.Vector2(r * 0.85, y - 0.3), new THREE.Vector2(r * 1.15, y - 0.12), new THREE.Vector2(r * 0.8, y + 0.02));
    r *= 0.72;
  }
  pts.push(new THREE.Vector2(r * 0.8, top), new THREE.Vector2(0.001, top));
  return new THREE.LatheGeometry(pts, 48);
}

export function basinGeometry(f: FountainSpec): BasinMeshes {
  const b = f.basin;
  const stone: THREE.BufferGeometry[] = [], wet: THREE.BufferGeometry[] = [], bowls: THREE.BufferGeometry[] = [];
  if (b.shape === 'round') {
    stone.push(roundRim(b.radius!, b.rimWidth, b.rimHeight, b.floorY, b.plinth));
    wet.push(...roundWet(b.radius!, b.rimHeight, b.floorY));
  } else {
    stone.push(...rectRim(b.halfX!, b.halfZ!, b.rimWidth, b.rimHeight, b.wallBack, b.plinth));
    wet.push(...rectWet(b.halfX!, b.halfZ!, b.rimHeight, b.floorY, b.wallBack));
  }
  if (f.bowls.length) {
    const stem = f.pedestal ?? 0.35;
    const topY = f.bowls[f.bowls.length - 1].y + 0.12;
    bowls.push(pedestal(stem, b.floorY, topY, f.bowls));
    let s = stem;
    for (const bw of f.bowls) { bowls.push(bowl(bw.radius, bw.y, bw.depth, s)); s *= 0.72; }
  }
  // the fittings: a short brass ring at each nozzle that stands in the pool or on a bowl (curtains have none)
  const parts: THREE.BufferGeometry[] = [];
  for (const n of f.nozzles) {
    // (curtains leave a bowl's rim and weirs a lip: neither has a fitting)
    if (n.kind === 'curtain' || n.kind === 'weir') continue;
    const r = n.kind === 'bell' ? n.radius * 0.35 : Math.max(0.025, n.radius * 1.8);
    const c = new THREE.CylinderGeometry(r, r * 1.25, 0.12, 12);
    const tilt = ((n.tilt ?? 0) * Math.PI) / 180, az = ((n.azimuth ?? 0) * Math.PI) / 180;
    c.translate(0, -0.06, 0);
    c.rotateZ(-tilt);
    c.rotateY(-az);
    c.translate(n.pos[0], n.pos[1], n.pos[2]);
    parts.push(c);
  }
  let fittings: THREE.BufferGeometry | null = null;
  if (parts.length) {
    fittings = mergeGeometries(parts);
  }
  return { stone, wet, bowls, fittings };
}

/** a plain merge (positions, normals, uvs) of non-indexed and indexed geometries */
export function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0;
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), t = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      if (n) nrm.push(n.getX(i), n.getY(i), n.getZ(i)); else nrm.push(0, 1, 0);
      if (t) uv.push(t.getX(i), t.getY(i)); else uv.push(0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    else for (let i = 0; i < p.count; i++) idx.push(i + base);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}
