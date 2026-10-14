/**
 * The one geometry accumulator every road primitive writes into.
 *
 * ## Why a shared accumulator
 *
 * A town's worth of roads is a lot of ribbon. Emitting one `THREE.Mesh` per road
 * would put a draw call on every carriageway, every junction pad and every car
 * park — hundreds of them, for geometry that shares a material. Instead every
 * primitive appends into one of two buffers (surfaces, markings) and the module
 * uploads **two** meshes for the entire network, using a `color` vertex
 * attribute to carry per-class tarmac and per-role paint. Adding a road costs
 * vertices, never a draw call.
 *
 * Picking still works per-road: {@link MeshBuilder} records, for every triangle,
 * which owner emitted it, so a raycast's `faceIndex` resolves back to an entity
 * id without splitting the buffer into groups.
 */
import * as THREE from 'three';
import type { PathFrame } from './roadPath';
import { frameAt, pathLength } from './roadPath';
import type { RoadMarking, SurfaceBand } from '../roadClasses';
import type { GroundHeightSampler } from '../groundDrape';
import type { Vec2 } from '../geometry2d';
import { clipConvex } from '../geometry2d';

// Re-exported because every `emit*` signature below takes it: a caller of this
// module should not need to know the polygon type lives next door.
export type { Vec2 } from '../geometry2d';

/** Cache of parsed CSS colours — parsing is the expensive part of a rebuild. */
const colorCache = new Map<string, [number, number, number]>();

export const linearRgb = (css: string): [number, number, number] => {
  const cached = colorCache.get(css);
  if (cached) return cached;
  const color = new THREE.Color(css);
  const rgb: [number, number, number] = [color.r, color.g, color.b];
  colorCache.set(css, rgb);
  return rgb;
};

/**
 * Growable position/colour/index arrays plus a per-triangle owner table.
 *
 * Plain `number[]` rather than pre-sized typed arrays: a rebuild happens on an
 * edit, not per frame, and the final `Float32Array` copy is one pass. Nothing
 * here allocates during rendering.
 */
export class MeshBuilder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly indices: number[] = [];
  /** Per-vertex roughness multiplier; see {@link setRoughness}. */
  readonly roughness: number[] = [];
  /** Owner entity id per triangle, parallel to `indices / 3`. */
  readonly triangleOwners: string[] = [];
  private owner = '';
  private currentRoughness = 1;

  /** Triangles appended until the next call belong to `id`. */
  setOwner(id: string): void {
    this.owner = id;
  }

  /**
   * Multiplier applied to the shared material's base roughness for every vertex
   * appended until the next call. `1` — the default — leaves the material
   * untouched, so nothing that ignores this method changes behaviour.
   *
   * A multiplier rather than a second material because the whole network is one
   * draw call: concrete has to read differently under light without splitting
   * the buffer. `RoadsScene` patches the standard material to consume it.
   */
  setRoughness(multiplier: number): void {
    this.currentRoughness = multiplier;
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  pushVertex(x: number, y: number, z: number, rgb: readonly [number, number, number]): number {
    const index = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.colors.push(rgb[0], rgb[1], rgb[2]);
    this.roughness.push(this.currentRoughness);
    return index;
  }

  pushTriangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
    this.triangleOwners.push(this.owner);
  }

  /**
   * Two triangles over a quad given in winding order a→b→c→d.
   *
   * Winding is load-bearing, not a detail: these surfaces are drawn front-face
   * only, and `computeVertexNormals` derives the normal from it. A ring wound
   * the wrong way round in the XZ plane produces a road that faces the ground —
   * lit from below and invisible from above. Every call site here hands vertices
   * in the order that puts the normal on +Y (which, looking down the +Y axis, is
   * *clockwise* in (x, z)).
   */
  pushQuad(a: number, b: number, c: number, d: number): void {
    this.pushTriangle(a, b, c);
    this.pushTriangle(a, c, d);
  }

  /**
   * Fan a convex ring of vertex indices from its first vertex, skipping
   * degenerate triangles. Clipping a grid cell against a polygon routinely
   * produces a duplicated or collinear corner; fanning it emits a zero-area
   * triangle whose normal is undefined, which `computeVertexNormals` then
   * averages into its neighbours as a black seam.
   */
  pushFan(ring: readonly number[]): void {
    for (let index = 1; index + 1 < ring.length; index += 1) {
      if (this.triangleArea2(ring[0], ring[index], ring[index + 1]) > 1e-9) {
        this.pushTriangle(ring[0], ring[index], ring[index + 1]);
      }
    }
  }

  /** Twice the XZ-projected area of a triangle, unsigned. */
  private triangleArea2(a: number, b: number, c: number): number {
    const abx = this.positions[b * 3] - this.positions[a * 3];
    const abz = this.positions[b * 3 + 2] - this.positions[a * 3 + 2];
    const acx = this.positions[c * 3] - this.positions[a * 3];
    const acz = this.positions[c * 3 + 2] - this.positions[a * 3 + 2];
    return Math.abs(abx * acz - abz * acx);
  }

  toGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('aRoughness', new THREE.Float32BufferAttribute(this.roughness, 1));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/**
 * A lateral band of a road, draped station by station.
 *
 * Each band is its own quad strip with its own boundary vertices. That
 * duplicates two vertices per station per boundary and buys a crisp shoulder /
 * median edge instead of a gradient — and since it all lands in one buffer, it
 * costs no draw call.
 */
export const emitBandStrip = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  band: SurfaceBand,
  ground: GroundHeightSampler,
  lift: number,
): void => {
  if (frames.length < 2) return;
  const rgb = linearRgb(band.color);
  let prevLow = -1;
  let prevHigh = -1;
  for (const frame of frames) {
    const lx = frame.x + frame.nx * band.from;
    const lz = frame.z + frame.nz * band.from;
    const hx = frame.x + frame.nx * band.to;
    const hz = frame.z + frame.nz * band.to;
    const low = builder.pushVertex(lx, ground(lx, lz) + lift, lz, rgb);
    const high = builder.pushVertex(hx, ground(hx, hz) + lift, hz, rgb);
    if (prevLow >= 0) builder.pushQuad(prevLow, prevHigh, high, low);
    prevLow = low;
    prevHigh = high;
  }
};

/**
 * A painted line along a path. Solid lines are one strip; dashed lines are one
 * strip per dash, generated **analytically over arc length** and then sampled at
 * the drape step, so a 3 m dash is 3 m long rather than rounded to the nearest
 * station.
 */
export const emitMarking = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  marking: RoadMarking,
  ground: GroundHeightSampler,
  lift: number,
  step: number,
): void => {
  if (frames.length < 2) return;
  const total = pathLength(frames);
  if (marking.dash === null) {
    emitStripe(builder, frames, marking, ground, lift);
    return;
  }
  const period = marking.dash.on + marking.dash.off;
  if (!(period > 0)) return;
  for (let start = 0; start < total - 1e-6; start += period) {
    const end = Math.min(total, start + marking.dash.on);
    if (end - start < 0.05) continue;
    emitStripe(builder, sampleWindow(frames, start, end, step), marking, ground, lift);
  }
};

/** Stations across `[fromS, toS]`, always including both ends. */
const sampleWindow = (
  frames: readonly PathFrame[],
  fromS: number,
  toS: number,
  step: number,
): PathFrame[] => {
  const span = toS - fromS;
  const count = Math.max(1, Math.ceil(span / Math.max(0.1, step)));
  const out: PathFrame[] = [];
  for (let index = 0; index <= count; index += 1) {
    out.push(frameAt(frames, fromS + (span * index) / count));
  }
  return out;
};

const emitStripe = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  marking: RoadMarking,
  ground: GroundHeightSampler,
  lift: number,
): void => {
  if (frames.length < 2) return;
  const rgb = linearRgb(marking.color);
  const half = marking.width / 2;
  const low = marking.offset - half;
  const high = marking.offset + half;
  let prevLow = -1;
  let prevHigh = -1;
  for (const frame of frames) {
    const lx = frame.x + frame.nx * low;
    const lz = frame.z + frame.nz * low;
    const hx = frame.x + frame.nx * high;
    const hz = frame.z + frame.nz * high;
    const a = builder.pushVertex(lx, ground(lx, lz) + lift, lz, rgb);
    const b = builder.pushVertex(hx, ground(hx, hz) + lift, hz, rgb);
    if (prevLow >= 0) builder.pushQuad(prevLow, prevHigh, b, a);
    prevLow = a;
    prevHigh = b;
  }
};

/**
 * A transverse bar across a road — stop lines and give-way lines.
 * `from`/`to` are lateral offsets; `depth` is its length along the road.
 */
export const emitTransverseBar = (
  builder: MeshBuilder,
  frame: PathFrame,
  from: number,
  to: number,
  depth: number,
  color: string,
  ground: GroundHeightSampler,
  lift: number,
): void => {
  const rgb = linearRgb(color);
  const half = depth / 2;
  const corners: [number, number][] = [
    [from, -half],
    [to, -half],
    [to, half],
    [from, half],
  ];
  const ring = corners.map(([lateral, along]) => {
    const x = frame.x + frame.nx * lateral + frame.tx * along;
    const z = frame.z + frame.nz * lateral + frame.tz * along;
    return builder.pushVertex(x, ground(x, z) + lift, z, rgb);
  });
  builder.pushFan(ring);
};


/**
 * A convex polygon, subdivided onto a grid before draping.
 *
 * A junction pad or a car park bay covers tens of metres; triangulating it from
 * its corners alone would chord straight across every fold of the terrain
 * underneath. Interior vertices on a grid no coarser than the drape lattice keep
 * the fill on the ground. Cells are clipped to the polygon
 * (Sutherland–Hodgman), so the outline stays exact.
 */
export const emitDrapedConvexPolygon = (
  builder: MeshBuilder,
  polygon: readonly Vec2[],
  color: string,
  ground: GroundHeightSampler,
  lift: number,
  cell: number,
): void => {
  if (polygon.length < 3) return;
  const rgb = linearRgb(color);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of polygon) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.z < minZ) minZ = point.z;
    if (point.z > maxZ) maxZ = point.z;
  }
  const size = Math.max(0.5, cell);
  const cols = Math.max(1, Math.ceil((maxX - minX) / size));
  const rows = Math.max(1, Math.ceil((maxZ - minZ) / size));
  const stepX = (maxX - minX) / cols;
  const stepZ = (maxZ - minZ) / rows;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const x0 = minX + col * stepX;
      const x1 = x0 + stepX;
      const z0 = minZ + row * stepZ;
      const z1 = z0 + stepZ;
      const clipped = clipConvex(
        [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }],
        polygon,
      );
      if (clipped.length < 3) continue;
      // `clipConvex` returns counter-clockwise in (x, z); reversed, the fan's
      // normal comes out on +Y (see `pushQuad`).
      const ring: number[] = [];
      for (let index = clipped.length - 1; index >= 0; index -= 1) {
        const point = clipped[index];
        ring.push(builder.pushVertex(point.x, ground(point.x, point.z) + lift, point.z, rgb));
      }
      builder.pushFan(ring);
    }
  }
};
