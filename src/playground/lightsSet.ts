// The lights playground's place (Kobina, 27 Dec 2026: "a night compound: porch, kiosk, wall, street lamp, one person, wet and dry
// ground"): a house with a porch behind a block wall, a kiosk by the road, three street lamps, and things of every kind of
// surface to light. Plain solids with worked surfaces: no texture is loaded and nothing tiles (the marks are noise fixed to
// the world). Map axes in (east, north, up), three's out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { LampRoad, LightModel, LitEntity } from '../render/lights/doc';
import { LIGHT_DEFAULT, KINDS } from '../render/lights/doc';

const NOISE = /* glsl */ `
varying vec3 vWp;
uniform float uWet;
float hs(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p) { return ns(p) * 0.5 + ns(p * 2.13 + 7.1) * 0.27 + ns(p * 4.7 + 3.3) * 0.15 + ns(p * 9.9) * 0.08; }
vec3 bumped(vec3 n, vec3 v, float h, float k) {
  vec3 sx = dFdx(v), sy = dFdy(v), r1 = cross(sy, n), r2 = cross(n, sx);
  float d = dot(sx, r1);
  return normalize(abs(d) * n - k * sign(d) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;
type Surf = 'paint' | 'tiles' | 'plain' | 'dirt' | 'asphalt' | 'block' | 'plaster' | 'metal';
/** each surface's colour (c), roughness (r), height (h, m) and how much water stands on it (w) */
const SURF: Record<Surf, string> = {
  plain: '',
  // a painted wall as rolled: its colour all but even, a very fine skin
  paint: 'float a = fb(vWp * 1.3); c *= 0.95 + 0.1 * a; h = fb(vWp * 60.0) * 0.00025 * nearK; r = clamp(r + 0.1 * (a - 0.5), 0.05, 1.0);',
  // floor tiles, 40 cm, each its own shade, thin dark joints
  tiles: `vec2 q = vWp.xz / 0.4, e = (abs(fract(q) - 0.5) - 0.5) * 0.4; float j = max(e.x, e.y), jw = fwidth(j) + 0.0004, jt = smoothstep(-0.0025 - jw, -0.0025 + jw, j) * clamp(0.004 / jw, 0.0, 1.0);
    float t = hs(vec3(floor(q), 5.0)), g = ns(vWp * 90.0) * nearK + 0.5 * (1.0 - nearK); c *= (0.92 + 0.1 * t + 0.16 * (g - 0.5)) * mix(1.0, 0.45, jt); r = mix(r + 0.06 * fb(vWp * 4.0), 0.9, jt); h = -jt * 0.0012;`,
  dirt: 'float a = fb(vWp * 0.7), b = fb(vWp * 9.0), g = ns(vWp * 70.0) * nearK; c *= 0.72 + 0.4 * a + 0.22 * (b - 0.5) + 0.16 * (g - 0.5); r = 0.95; h = b * 0.012 + g * 0.003; w = smoothstep(0.54, 0.565, fb(vWp * 0.42 + 11.0)) * uWet;',
  asphalt: 'float a = fb(vWp * 0.5), g = ns(vWp * 95.0) * nearK, b = fb(vWp * 6.0); c *= 0.8 + 0.4 * a + 0.35 * (g - 0.4) * nearK; r = 0.86; h = g * 0.003 + b * 0.002; w = smoothstep(0.5, 0.53, fb(vWp * vec3(0.35, 1.0, 0.7) + 4.0)) * uWet;',
  block: `vec3 q = vWp; float u = abs(wn.x) > 0.5 ? q.z : q.x, row = floor(q.y / 0.225); u += mod(row, 2.0) * 0.225;
    vec2 e = abs(fract(vec2(u / 0.45, q.y / 0.225)) - 0.5) * vec2(0.45, 0.225); float j = max(e.x - 0.215, e.y - 0.1025), jw = fwidth(j) + 0.002, jt = smoothstep(-jw, jw, j) * clamp(0.02 / jw, 0.0, 1.0);
    float t = hs(vec3(floor(u / 0.45), row, 3.0)), b = fb(q * 12.0); c *= (0.84 + 0.2 * t + 0.3 * (b - 0.5)) * mix(1.0, 0.82, jt) * (0.75 + 0.25 * smoothstep(0.0, 0.5, q.y + 0.25 * fb(q * 2.0))); r = 0.92; h = b * 0.004 - jt * 0.006;`,
  plaster: 'float a = fb(vWp * 0.8), b = fb(vWp * vec3(5.0, 1.2, 5.0)); c *= 0.86 + 0.22 * a; c = mix(c * vec3(0.62, 0.5, 0.4), c, smoothstep(0.02, 0.55, vWp.y - 0.2 * b)); r = 0.8; h = fb(vWp * 9.0) * 0.0006;',
  metal: 'float a = fb(vWp * 3.0); c = mix(c, vec3(0.16, 0.07, 0.035), smoothstep(0.62, 0.72, a) * 0.8); r = mix(r, 0.85, smoothstep(0.6, 0.72, a)); h = fb(vWp * 6.0) * 0.002;',
};
export const wet = { value: 1 };
export function surface(kind: Surf, color: number, roughness = 0.8, metalness = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (kind === 'plain') return m;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = wet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWn = mat3(modelMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWn;${NOISE}`)
      .replace('#include <map_fragment>', `float sR = roughness, sH = 0.0, sW = 0.0;
        { vec3 c = diffuseColor.rgb, wn = normalize(vWn); float r = roughness, h = 0.0, w = 0.0, nearK = 1.0 - smoothstep(6.0, 22.0, length(vViewPosition));
          ${SURF[kind]}
          w *= smoothstep(0.8, 0.98, wn.y);
          diffuseColor.rgb = c * (1.0 - 0.5 * w); sR = mix(r, 0.1, smoothstep(0.35, 0.65, w)); sH = h * (1.0 - min(1.0, w * 4.0)); sW = w; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sR;')
      .replace('#include <normal_fragment_maps>', 'normal = bumped(normal, -vViewPosition, sH, 1.0 - smoothstep(8.0, 30.0, length(vViewPosition)));');
  };
  m.customProgramCacheKey = () => `lights-set-${kind}`;
  return m;
}

type P3 = [number, number, number];
/** a box from its middle on the ground (east, north, its foot) and its size (east, north, up) */
export const box = (x: number, y: number, z: number, w: number, d: number, h: number, turn = 0): THREE.BufferGeometry =>
  new THREE.BoxGeometry(w, h, d).rotateY((-turn * Math.PI) / 180).translate(x, z + h / 2, -y);
export const pole = (a: P3, b: P3, r0: number, r1 = r0, n = 14): THREE.BufferGeometry => {
  const A = new THREE.Vector3(a[0], a[2], -a[1]), B = new THREE.Vector3(b[0], b[2], -b[1]), d = B.clone().sub(A), l = d.length();
  return new THREE.CylinderGeometry(r1, r0, l, n).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l))).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
};

export interface Compound {
  group: THREE.Group;
  /** what a lamp can be fixed to: its light stops there */
  fixed: THREE.Object3D[];
  /** the ground a pole stands on */
  ground: THREE.Object3D[];
  /** where the person stands, and the way they face (degrees from north) */
  person: { at: P3; faces: number };
}

export function compound(): Compound {
  const group = new THREE.Group(), fixed: THREE.Object3D[] = [];
  const add = (m: THREE.Material, parts: THREE.BufferGeometry[], o: { fix?: boolean; cast?: boolean } = {}): THREE.Mesh => {
    const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }))!, mesh = new THREE.Mesh(g, m);
    mesh.castShadow = o.cast !== false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    group.add(mesh);
    if (o.fix) fixed.push(mesh);
    return mesh;
  };
  const flat = (x0: number, x1: number, y0: number, y1: number, z: number) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, z, -(y0 + y1) / 2);
  add(surface('dirt', 0x8a5a3c), [flat(-60, 60, -8, 60, 0), flat(-60, 60, -60, -14.6, 0)], { fix: true, cast: false });
  add(surface('asphalt', 0x55534f), [flat(-60, 60, -14.6, -8, 0.001)], { fix: true, cast: false });
  add(surface('plain', 0xb9b4a8, 0.75), Array.from({ length: 24 }, (_, i) => flat(-46 + i * 4, -44 + i * 4, -11.36, -11.24, 0.006)), { cast: false });
  add(surface('block', 0x9a958b), [box(0, -8.12, -0.1, 120, 0.2, 0.22), box(0, -14.5, -0.1, 120, 0.2, 0.22)], { fix: true });

  // the block wall and its gate's piers; one end is plastered and painted
  const W = 0.15, y = -5.5;
  add(surface('block', 0xa39d92), [box(-4, y, 0, 14, W, 2.2), box(9.25, y, 0, 3.5, W, 2.2), box(-11, 1.75, 0, W, 14.5, 2.2), box(11, 1.75, 0, W, 14.5, 2.2), box(0, 9, 0, 22, W, 2.2)], { fix: true });
  add(surface('plaster', 0xcfc3a4), [box(3.2, y, 0, 0.42, 0.42, 2.5), box(7.3, y, 0, 0.42, 0.42, 2.5), box(3.2, y, 2.5, 0.56, 0.56, 0.1), box(7.3, y, 2.5, 0.56, 0.56, 0.1)], { fix: true });
  const gate: THREE.BufferGeometry[] = [];
  for (const [hx, a] of [[3.45, 62], [7.05, 118]] as const) {
    const s = Math.sin((a * Math.PI) / 180), c = Math.cos((a * Math.PI) / 180), at = (u: number): [number, number] => [hx + u * c, y + u * s];
    for (let i = 0; i <= 12; i++) { const [px, py] = at(0.05 + i * 0.137); gate.push(pole([px, py, 0.12], [px, py, 2], 0.012, 0.012, 8)); }
    for (const z of [0.12, 1, 2]) { const p = at(0), q = at(1.72); gate.push(pole([...p, z], [...q, z], 0.022, 0.022, 8)); }
  }
  add(surface('metal', 0x23262a, 0.45, 0.8), gate);

  // the house: its walls, porch, columns, door and window
  add(surface('plaster', 0xd8b98a), [box(-7.0, 3.1, 0, 2.2, 0.2, 3.2), box(-3.95, 3.1, 0, 1.7, 0.2, 3.2), box(-0.55, 3.1, 0, 3.1, 0.2, 3.2), box(-5.35, 3.1, 0, 1.1, 0.2, 1.0), box(-5.35, 3.1, 2.1, 1.1, 0.2, 1.1), box(-2.6, 3.1, 2.1, 1.0, 0.2, 1.1),
    box(-8, 5.8, 0, 0.2, 5.4, 3.2), box(0.9, 5.8, 0, 0.2, 5.4, 3.2), box(-3.55, 8.4, 0, 9.1, 0.2, 3.2)], { fix: true });
  add(surface('plaster', 0xe5e0d2), [box(-3.55, 1.9, 2.9, 9.4, 2.6, 0.14), box(-3.55, 5.8, 3.2, 9.9, 6.0, 0.16)], { fix: true });
  add(surface('plaster', 0xe5e0d2), [-7.7, -3.55, 0.6].flatMap((x) => [box(x, 0.85, 0.15, 0.24, 0.24, 2.75)]), {});
  add(surface('plaster', 0x8f3f35, 0.4), [box(-3.55, 1.95, 0, 9.3, 2.5, 0.15)], { fix: true });
  add(surface('metal', 0x5b3420, 0.5), [box(-2.6, 3.12, 0.15, 0.96, 0.06, 1.95)]);
  add(surface('plain', 0x0b1016, 0.08), [box(-5.35, 3.12, 1.0, 1.06, 0.02, 1.08)]);
  add(surface('metal', 0xd9d9d4, 0.4, 0.5), [0, 1, 2, 3, 4, 5].flatMap((i) => [pole([-5.85 + i * 0.2, 3.02, 1.0], [-5.85 + i * 0.2, 3.02, 2.1], 0.008, 0.008, 6)]));

  // the kiosk, open to the road, its shelves full
  const k: P3 = [-8.4, -6.75, 0], paint = surface('metal', 0x1f5f9e, 0.42, 0.2);
  add(paint, [box(k[0], k[1] + 0.68, 0.1, 2.4, 0.05, 2.25), box(k[0] - 1.18, k[1], 0.1, 0.05, 1.4, 2.25), box(k[0] + 1.18, k[1], 0.1, 0.05, 1.4, 2.25), box(k[0], k[1], 0, 2.4, 1.4, 0.1), box(k[0], k[1] - 0.1, 2.35, 2.6, 1.75, 0.06), box(k[0], k[1] - 0.68, 0.1, 2.4, 0.05, 0.85)], { fix: true });
  add(surface('plain', 0x8d6a45, 0.6), [box(k[0], k[1] - 0.62, 0.95, 2.4, 0.4, 0.04), box(k[0], k[1] + 0.5, 1.25, 2.3, 0.3, 0.03), box(k[0], k[1] + 0.5, 1.65, 2.3, 0.3, 0.03), box(k[0], k[1] + 0.5, 0.85, 2.3, 0.3, 0.03)]);
  const goods = [0xc8202a, 0xe9b81c, 0x2b8a3e, 0xe8e4da, 0x1f4fb2, 0xd9641e], lots: THREE.BufferGeometry[][] = goods.map(() => []);
  for (const [r, z] of [0.88, 1.28, 1.68].entries()) for (let i = 0; i < 15; i++) {
    const h = 0.1 + ((i * 7 + r * 5) % 5) * 0.035;
    lots[(i * 5 + r * 2) % goods.length].push(i % 3 ? box(k[0] - 1.05 + i * 0.15, k[1] + 0.48, z, 0.11, 0.12, h) : pole([k[0] - 1.05 + i * 0.15, k[1] + 0.48, z], [k[0] - 1.05 + i * 0.15, k[1] + 0.48, z + h], 0.045));
  }
  goods.forEach((c, i) => add(surface('plain', c, 0.35), lots[i]));

  // the street lamps' posts and arms (their lights are their model's: MODELS)
  for (const x of POSTS) add(surface('metal', 0x8b9094, 0.5, 0.7), [pole([x, -7.55, 0], [x, -7.55, 8.8], 0.085, 0.055), pole([x, -7.55, 8.75], [x, -9.0, 9.05], 0.035), box(x, -9.25, 9.06, 0.24, 0.6, 0.07), box(x, -7.55, 0, 0.34, 0.34, 0.03)]);

  // things to light: a table with a lantern on it, a bench, a water drum, basins, a chair
  add(surface('plain', 0x7a5532, 0.7), [box(0.6, -6.7, 0.66, 1.1, 0.6, 0.04), ...[[-0.48, -0.24], [0.48, -0.24], [-0.48, 0.24], [0.48, 0.24]].map(([a, b]) => box(0.6 + a, -6.7 + b, 0, 0.05, 0.05, 0.66)),
    box(-6.3, 2.5, 0.52, 1.5, 0.34, 0.05), box(-6.9, 2.5, 0.15, 0.06, 0.3, 0.37), box(-5.7, 2.5, 0.15, 0.06, 0.3, 0.37)]);
  add(surface('plain', 0x1c57b8, 0.3), [pole([1.9, 1.1, 0], [1.9, 1.1, 0.92], 0.29, 0.29, 32), pole([1.9, 1.1, 0.3], [1.9, 1.1, 0.33], 0.3, 0.3, 32), pole([1.9, 1.1, 0.6], [1.9, 1.1, 0.63], 0.3, 0.3, 32)]);
  add(surface('plain', 0xb8bcc0, 0.22, 1), [pole([2.7, 0.7, 0], [2.7, 0.7, 0.2], 0.2, 0.3, 32), pole([0.75, -6.68, 0.7], [0.75, -6.68, 0.78], 0.1, 0.15, 24)]);
  add(surface('plain', 0xe9e6df, 0.35), [box(-0.9, -2.6, 0.4, 0.44, 0.44, 0.035, 20), box(-0.83, -2.4, 0.42, 0.44, 0.03, 0.45, 20), ...[[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]].map(([a, b]) => box(-0.9 + a, -2.6 + b, 0, 0.035, 0.035, 0.4))]);
  add(surface('plain', 0x2f2a26, 0.5, 0.6), [pole([0.3, -6.7, 0.7], [0.3, -6.7, 0.74], 0.055, 0.05), pole([0.3, -6.7, 0.9], [0.3, -6.7, 0.93], 0.03, 0.05)], { cast: false });
  // the lamp shed, north of the house: a bay for each lamp that hangs or sits on a ceiling, then a wall for those that go on one, a table for the torches
  const w = (BAYS.length * BAY) / 2, [y0, y1] = SHED;
  add(surface('plaster', 0xe5e0d2), [box(0, (y0 + y1) / 2, SHED_UP, w * 2 + 0.3, y1 - y0 + 0.6, 0.16)], { fix: true });
  add(surface('plaster', 0xcfc3a4), [box(0, y1, 0, w * 2, 0.15, SHED_UP), ...Array.from({ length: BAYS.length + 1 }, (_, i) => box(-w + i * BAY, (y0 + y1) / 2 + 0.4, 0, 0.12, y1 - y0 - 0.8, SHED_UP))], { fix: true });
  add(surface('plaster', 0x8f8a80, 0.6), [box(0, (y0 + y1) / 2, 0, w * 2, y1 - y0, 0.05)], { fix: true });
  add(surface('plaster', 0xd8b98a), [box(0, WALL_Y, 0, 16, 0.2, 3), box(9.4, WALL_Y, 0, 0.42, 0.42, 1.9)], { fix: true });
  add(surface('plain', 0x7a5532, 0.7), [box(-12, WALL_Y, 0.72, 1.5, 0.8, 0.05), ...[[-0.68, -0.33], [0.68, -0.33], [-0.68, 0.33], [0.68, 0.33]].map(([a, b]) => box(-12 + a, WALL_Y + b, 0, 0.06, 0.06, 0.72))], { fix: true });
  return { group, fixed, ground: fixed.slice(0, 2), person: { at: [-1.9, -1.4, 0], faces: 262 } };
}

/** the street lamps, along the road */
export const POSTS = [-24, -1.5, 21];
const of = (kind: string, id: string, o: Partial<LightModel['lights'][number]>): LightModel['lights'][number] => ({ ...structuredClone(LIGHT_DEFAULT), ...structuredClone(KINDS[kind].set), kind, name: KINDS[kind].label, id, ...o });
export const MODELS: Record<string, LightModel> = {
  lamp_post: { label: 'Street lamp', lights: [of('led_street', 'head', { at_m: [0, -1.7, 9.03], down_deg: 78, bearing_deg: 180, body: true })] },
  kiosk: { label: 'Kiosk', lights: [of('kiosk_tube', 'tube', { at_m: [0, 0.1, 2.3] })] },
  gate_pier: { label: 'Gate pier', lights: [of('warm_bulb', 'bulb', { at_m: [0, 0, 2.72], bulb_radius_m: 0.07, lit: 'night' })] },
};
export const ENTITIES: LitEntity[] = [
  ...POSTS.map((x, i) => ({ id: `post-${i + 1}`, model: 'lamp_post', at_m: [x, -7.55, 0] as P3, turn_deg: 0, road: 'front_road', changes: {} })),
  { id: 'kiosk-1', model: 'kiosk', at_m: [-8.4, -6.75, 0], turn_deg: 0, changes: {} },
  { id: 'pier-1', model: 'gate_pier', at_m: [3.2, -5.5, 0], turn_deg: 0, changes: {} },
  { id: 'pier-2', model: 'gate_pier', at_m: [7.3, -5.5, 0], turn_deg: 0, changes: {} },
];
export const ROADS: Record<string, LampRoad> = { front_road: { label: 'The road in front', working_share: 0.75 } };
/** the lights placed by hand to start with */
export const START = [
  { kind: 'porch_tube', at_m: [-4.4, 2.88, 2.6] as P3, bearing_deg: 180, down_deg: 0 },
  { kind: 'lantern', at_m: [0.3, -6.7, 0.82] as P3 },
  { kind: 'security_flood', at_m: [-10.85, -2.5, 2.05] as P3, bearing_deg: 90, down_deg: 38, lumens: 2500, name: 'Side wall flood' },
];

/** the lamp shed (`?set=lamps`): one of each lamp there is, as it is put on a ceiling, a wall, a table and the ground */
const BAYS = ['led_bulb', 'compact_fluorescent', 'kiosk_tube', 'porch_tube', 'double_tube', 'flat_round', 'flat_square', 'recessed_round', 'recessed_square', 'ceiling_dome', 'globe_pendant', 'woven_pendant', 'enamel_pendant', 'chandelier'];
const BAY = 2.6, SHED: readonly [number, number] = [14, 17], SHED_UP = 2.8, WALL_Y = 23;
/** the place on a surface, its way out, and the kind put there (the bays' lamps reach their own room: a light passes a thin wall, and a pixel takes
 *  only so many, Quality.lightsPerPixel) */
export const SHOWN: { kind: string; on: P3; out: P3; set?: Record<string, unknown> }[] = [
  ...BAYS.map((kind, i) => ({ kind, on: [(i - (BAYS.length - 1) / 2) * BAY, 15.4, SHED_UP] as P3, out: [0, 0, -1] as P3, set: { reach_m: 3.4 } })),
  ...['bulkhead', 'porch_tube', 'compact_fluorescent', 'security_flood', 'globe_pendant', 'flat_round'].map((kind, i) => ({ kind, on: [-6.6 + i * 2.6, WALL_Y + 0.1, 2.3] as P3, out: [0, 1, 0] as P3, set: { reach_m: 3 } })),
  { kind: 'pier_globe', on: [9.4, WALL_Y, 1.9], out: [0, 0, 1] },
  { kind: 'slim_torch', on: [-12.35, WALL_Y - 0.1, 0.77], out: [0, 0, 1], set: { bearing_deg: 100 } }, { kind: 'metal_torch', on: [-12.2, WALL_Y + 0.15, 0.77], out: [0, 0, 1], set: { bearing_deg: 80 } },
  ...['work_light', 'site_flood', 'pole_flood', 'twin_flood', 'stadium_flood', 'pitch_mast'].map((kind, i) => ({ kind, on: [-20 + i * 8, 34, 0] as P3, out: [0, 0, 1] as P3, set: { bearing_deg: 0 } })),
];
export const BAY_X = (i: number): number => (i - (BAYS.length - 1) / 2) * BAY;
export const BAY_KINDS = BAYS;
