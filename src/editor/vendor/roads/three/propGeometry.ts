/**
 * The instanced prop archetypes: one merged, vertex-coloured geometry per kind
 * of object that stands beside a road.
 *
 * ## Why merged, and why cached
 *
 * A signal installation is a pole, a housing and three lenses; a shelter is
 * four posts, a roof and two panels. Rendered as separate meshes that is seven
 * draw calls **per instance**. Merged into one geometry with a `color`
 * attribute it is one draw call for *every* signal in the town, because the
 * whole batch is a single `InstancedMesh`.
 *
 * The geometries are module-level singletons. They are pure functions of
 * nothing — a street tree is the same street tree in every scene — so rebuilding
 * them on each network rebuild would allocate and upload identical buffers over
 * and over. They are deliberately **not disposed**: an `InstancedMesh` does not
 * own its geometry, and a few kilobytes of shared vertex data living for the
 * session is the right trade against re-uploading per edit.
 *
 * Everything is authored with its **origin at the base**, standing on +Y, so a
 * placement matrix is `translate(ground point) · rotateY · scale` and nothing
 * needs to know a prop's height to put it on the ground.
 */
import * as THREE from 'three';

/** Paint a geometry's vertices a flat colour so a merge can carry many. */
const tint = (geometry: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
};

/**
 * Concatenate tinted parts into one non-indexed geometry.
 *
 * Hand-rolled rather than pulled from `BufferGeometryUtils` because the parts
 * here are a handful of primitives with a known, identical attribute set —
 * `mergeGeometries` would add a dependency and a validation pass for a loop
 * that is eight lines.
 */
const mergeParts = (parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  let total = 0;
  for (const part of flat) total += part.attributes.position.count;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  let offset = 0;
  for (const part of flat) {
    positions.set(part.attributes.position.array as ArrayLike<number>, offset);
    normals.set(part.attributes.normal.array as ArrayLike<number>, offset);
    colors.set(part.attributes.color.array as ArrayLike<number>, offset);
    offset += part.attributes.position.count * 3;
    part.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  merged.computeBoundingSphere();
  return merged;
};

const post = (radius: number, height: number, y: number, color: string, segments = 6) => {
  const geometry = new THREE.CylinderGeometry(radius, radius, height, segments, 1, true);
  geometry.translate(0, y + height / 2, 0);
  return tint(geometry, color);
};

const blob = (radius: number, y: number, color: string, squash = 1) => {
  const geometry = new THREE.IcosahedronGeometry(radius, 0);
  geometry.scale(1, squash, 1);
  geometry.translate(0, y, 0);
  return tint(geometry, color);
};

const slab = (
  width: number,
  height: number,
  depth: number,
  offset: readonly [number, number, number],
  color: string,
) => {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(offset[0], offset[1], offset[2]);
  return tint(geometry, color);
};

const spire = (radius: number, height: number, y: number, color: string, segments = 6) => {
  const geometry = new THREE.ConeGeometry(radius, height, segments);
  geometry.translate(0, y + height / 2, 0);
  return tint(geometry, color);
};

/** One corner post of a shelter, at a local (x, z). */
const corner = (x: number, z: number): THREE.BufferGeometry => {
  const geometry = post(0.06, 2.3, 0, STEEL, 4);
  geometry.translate(x, 0, z);
  return geometry;
};

/** A signal lens, facing +Z so the housing's own facing carries it. */
const lensDisc = (radius: number, y: number, z: number, color: string) => {
  const geometry = new THREE.CircleGeometry(radius, 8);
  geometry.translate(0, y, z);
  return tint(geometry, color);
};

const BARK = '#5b4636';
const LEAF = '#3f6b32';
const LEAF_LIGHT = '#4e7f3a';
const CONIFER = '#2f5230';
const SHRUB = '#4a7038';
const STEEL = '#3c4045';
const HOUSING = '#232629';
const DARK_LENS = '#14171a';
const GLASS = '#7f95a3';
const SIGN = '#c8352c';

/** Height of the vehicle signal housing's centre — where the lens stack sits. */
export const SIGNAL_HEAD_Y = 3.35;
/** Vertical gap between lenses, red at the top. */
export const SIGNAL_LENS_PITCH = 0.28;
/** How far the lens face stands proud of the housing. */
export const SIGNAL_LENS_Z = 0.13;
export const PEDESTRIAN_HEAD_Y = 2.5;
export const PEDESTRIAN_LENS_PITCH = 0.26;

export const PROP_KINDS = [
  'streetTree',
  'ornamental',
  'conifer',
  'shrub',
  'signal',
  'pedSignal',
  'lens',
  'shelter',
  'busFlag',
] as const;

export type PropKind = (typeof PROP_KINDS)[number];

const builders: Readonly<Record<PropKind, () => THREE.BufferGeometry>> = {
  streetTree: () =>
    mergeParts([
      post(0.16, 3.1, 0, BARK),
      blob(1.7, 4.1, LEAF, 0.85),
      blob(1.2, 5.1, LEAF_LIGHT, 0.8),
    ]),
  ornamental: () => mergeParts([post(0.11, 2.1, 0, BARK), blob(1.25, 2.8, LEAF_LIGHT, 0.75)]),
  conifer: () =>
    mergeParts([
      post(0.14, 1, 0, BARK),
      spire(1.35, 2.4, 0.9, CONIFER),
      spire(1, 2.1, 2.5, CONIFER),
      spire(0.6, 1.6, 4.1, CONIFER),
    ]),
  shrub: () => mergeParts([blob(0.62, 0.5, SHRUB, 0.8), blob(0.44, 0.95, LEAF_LIGHT, 0.8)]),
  signal: () =>
    mergeParts([
      post(0.07, SIGNAL_HEAD_Y - 0.5, 0, STEEL),
      slab(0.34, 1.02, 0.22, [0, SIGNAL_HEAD_Y, 0], HOUSING),
      lensDisc(0.1, SIGNAL_HEAD_Y + SIGNAL_LENS_PITCH, SIGNAL_LENS_Z, DARK_LENS),
      lensDisc(0.1, SIGNAL_HEAD_Y, SIGNAL_LENS_Z, DARK_LENS),
      lensDisc(0.1, SIGNAL_HEAD_Y - SIGNAL_LENS_PITCH, SIGNAL_LENS_Z, DARK_LENS),
    ]),
  pedSignal: () =>
    mergeParts([
      post(0.06, PEDESTRIAN_HEAD_Y - 0.4, 0, STEEL),
      slab(0.28, 0.66, 0.2, [0, PEDESTRIAN_HEAD_Y, 0], HOUSING),
      lensDisc(0.085, PEDESTRIAN_HEAD_Y + PEDESTRIAN_LENS_PITCH / 2, 0.12, DARK_LENS),
      lensDisc(0.085, PEDESTRIAN_HEAD_Y - PEDESTRIAN_LENS_PITCH / 2, 0.12, DARK_LENS),
    ]),
  // Instance-coloured: one per lit aspect, placed by composing the head's own
  // matrix with a local offset. See `furnitureMeshes.ts`.
  lens: () => tint(new THREE.CircleGeometry(0.105, 8), '#ffffff'),
  // Origin at the front-centre, standing on the footway: local +X runs along
  // the kerb, local +Z runs away from the road, so a placement only needs the
  // outward direction. The kerb-facing side is deliberately open.
  shelter: () =>
    mergeParts([
      corner(-1.6, 0),
      corner(1.6, 0),
      corner(-1.6, 1.3),
      corner(1.6, 1.3),
      slab(3.7, 0.1, 1.8, [0, 2.36, 0.65], STEEL),
      slab(3.4, 2, 0.06, [0, 1.25, 1.32], GLASS),
      slab(0.06, 2, 1.3, [-1.62, 1.25, 0.65], GLASS),
    ]),
  busFlag: () => mergeParts([post(0.05, 2.6, 0, STEEL), slab(0.52, 0.4, 0.05, [0, 2.7, 0], SIGN)]),
};

const cache = new Map<PropKind, THREE.BufferGeometry>();

/** The shared geometry for a prop kind, built once per session. */
export const propGeometry = (kind: PropKind): THREE.BufferGeometry => {
  const cached = cache.get(kind);
  if (cached) return cached;
  const built = builders[kind]();
  cache.set(kind, built);
  return built;
};

/** Triangles in one instance of `kind` — the module reports a real budget. */
export const propTriangles = (kind: PropKind): number =>
  propGeometry(kind).attributes.position.count / 3;
