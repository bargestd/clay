/**
 * What a carriageway is *made of*, as opposed to what class of road it is.
 *
 * Class and surface are deliberately orthogonal. A class fixes the geometry
 * (lane width, lane count, shoulders, which lines get painted); a surface fixes
 * the material (albedo, how glossy it reads, and whether it is cast in slabs).
 * Any residential street can be concrete and any motorway can be asphalt, so
 * folding the two into one enum would have squared the table for no gain.
 *
 * Three things distinguish concrete from a colour swap, and all three are here:
 *
 *  1. **Albedo** — a pale grey that overrides the class's tarmac colour.
 *  2. **Transverse joints** — jointed plain concrete pavement is cast in slabs
 *     and contracts at sawn joints roughly every 4.5 m (the 15 ft that highway
 *     practice settled on: long enough to be economic, short enough that the
 *     slab cracks at the joint instead of mid-panel). Those joints are the thing
 *     that actually reads as "concrete" at a distance, so they are emitted as
 *     real geometry, not faked with a texture the editor does not have.
 *  3. **Specular** — concrete is a harder, slightly glossier surface than a
 *     bituminous one. The whole network shares one material for draw-call
 *     reasons, so the difference travels as a per-vertex roughness *multiplier*
 *     (see `MeshBuilder.setRoughness`) rather than as a second material.
 *
 * Unsealed surfaces (`gravel`, `dirt`) invert points 1 and 2: they override the
 * albedo, cast no slabs at all, and push roughness *up* rather than down. They
 * exist so a world can carry the unpaved roads a rural or wilderness map needs
 * without inventing a road class per material.
 *
 * Pure data and arithmetic: no Three.js, no store.
 */
import type { Vec2 } from './geometry2d';

export const ROAD_SURFACE_IDS = ['asphalt', 'concrete', 'gravel', 'dirt'] as const;

export type RoadSurfaceId = (typeof ROAD_SURFACE_IDS)[number];

export interface RoadSurfaceSpec {
  readonly id: RoadSurfaceId;
  readonly label: string;
  /** `null` = keep the road class's own tarmac colour. */
  readonly surfaceColor: string | null;
  readonly shoulderColor: string | null;
  /** Car parks have no class to fall back on, so they need an explicit colour. */
  readonly carParkColor: string;
  /**
   * Multiplier on the shared surface material's base roughness. 1 leaves the
   * material exactly as it was before surfaces existed.
   */
  readonly roughness: number;
  /** Transverse contraction-joint spacing, metres. `0` = a continuous surface. */
  readonly slabLength: number;
  readonly jointColor: string;
  readonly jointWidth: number;
}

export const ROAD_SURFACES: Readonly<Record<RoadSurfaceId, RoadSurfaceSpec>> = {
  asphalt: {
    id: 'asphalt',
    label: 'Asphalt',
    surfaceColor: null,
    shoulderColor: null,
    carParkColor: '#33333a',
    roughness: 1,
    slabLength: 0,
    jointColor: '#000000',
    jointWidth: 0,
  },
  concrete: {
    id: 'concrete',
    label: 'Concrete',
    surfaceColor: '#9b9b95',
    shoulderColor: '#8b8b83',
    carParkColor: '#a3a39c',
    // 0.7 × the material's 0.95 base ≈ 0.66: a tighter highlight than tarmac,
    // still nothing like a polished surface.
    roughness: 0.7,
    slabLength: 4.5,
    jointColor: '#6a6a64',
    jointWidth: 0.07,
  },
  // The two unsealed surfaces. Both are *materials*, not classes: an unsealed
  // road is still whatever class it was, so `track` + `gravel` is a forest
  // service road and `lane` + `dirt` is a farm track that happens to be two
  // lanes wide. Folding "dirt" into the class table instead would have forced
  // every width/lane decision to be re-made per material, which is exactly the
  // squaring this file's header refuses.
  //
  // Neither is cast in slabs, so `slabLength` is 0 and no joint geometry is
  // emitted — the joint fields are inert and present only to satisfy the shape.
  gravel: {
    id: 'gravel',
    label: 'Gravel',
    // Crushed rock reads greyer and lighter than earth, and lighter than
    // tarmac: it is the surface that shows up from the air on a dull day.
    surfaceColor: '#8a8579',
    shoulderColor: '#948f82',
    carParkColor: '#86816f',
    // Marginally rougher than tarmac. The material's 0.95 base is already
    // near-matte, so an unsealed surface can only nudge it — 1.02 × 0.95 ≈ 0.97,
    // just enough to kill the last of the highlight without clipping past 1.
    roughness: 1.02,
    slabLength: 0,
    jointColor: '#000000',
    jointWidth: 0,
  },
  dirt: {
    id: 'dirt',
    label: 'Dirt',
    // Warm earth, close enough to the `track` class's own tarmac colour that a
    // track drawn before surfaces existed does not jump when it is set to dirt.
    surfaceColor: '#7a6242',
    // A drier, dustier verge — the edge of an unsealed road is where the fines
    // end up, so it reads lighter than the wheel track, not darker.
    shoulderColor: '#8a7452',
    carParkColor: '#77603f',
    // The roughest surface in the table: loose earth has no specular lobe worth
    // the name. 1.05 × 0.95 ≈ 0.998, which is as matte as the shared material
    // can go without exceeding the legal range.
    roughness: 1.05,
    slabLength: 0,
    jointColor: '#000000',
    jointWidth: 0,
  },
};

export const isRoadSurfaceId = (value: unknown): value is RoadSurfaceId =>
  typeof value === 'string' && (ROAD_SURFACE_IDS as readonly string[]).includes(value);

/** The surface an entity payload names; asphalt (today's behaviour) by default. */
export const roadSurfaceOf = (data: Readonly<Record<string, unknown>>): RoadSurfaceSpec =>
  ROAD_SURFACES[isRoadSurfaceId(data.surface) ? data.surface : 'asphalt'];

/**
 * Arc lengths of the transverse joints on a run of `length` metres.
 *
 * Both ends are excluded: an edge's ends are a junction pad or another road's
 * kerb, and a joint drawn there reads as a stray stop line rather than a slab
 * boundary.
 */
export const slabJointStations = (length: number, slabLength: number): number[] => {
  if (!(slabLength > 0) || !(length > 0)) return [];
  const out: number[] = [];
  for (let s = slabLength; s < length - 1e-6; s += slabLength) out.push(s);
  return out;
};

export interface SlabBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Joint bars for a slab *field* — a car park, which is cast as a grid rather
 * than a ribbon, so it needs joints on both axes.
 *
 * Returned as thin rectangles covering the whole bounding box; the caller clips
 * each one against the real (convex) outline, which is what keeps a non-
 * rectangular park's joints inside its own paint.
 */
export const slabGridBars = (
  bounds: SlabBounds,
  slabLength: number,
  jointWidth: number,
): Vec2[][] => {
  if (!(slabLength > 0) || !(jointWidth > 0)) return [];
  const bars: Vec2[][] = [];
  const half = jointWidth / 2;
  for (const x of interiorJoints(bounds.minX, bounds.maxX, slabLength)) {
    bars.push([
      { x: x - half, z: bounds.minZ },
      { x: x + half, z: bounds.minZ },
      { x: x + half, z: bounds.maxZ },
      { x: x - half, z: bounds.maxZ },
    ]);
  }
  for (const z of interiorJoints(bounds.minZ, bounds.maxZ, slabLength)) {
    bars.push([
      { x: bounds.minX, z: z - half },
      { x: bounds.maxX, z: z - half },
      { x: bounds.maxX, z: z + half },
      { x: bounds.minX, z: z + half },
    ]);
  }
  return bars;
};

/**
 * Interior joint positions across `[min, max]`.
 *
 * The run is divided into a whole number of near-nominal slabs rather than
 * stepped from one edge: an edge-anchored grid leaves a sliver slab at the far
 * side that no one pours, and shifts every joint whenever the field is resized.
 * A field narrower than one and a half slabs is a single slab, with no joint.
 */
const interiorJoints = (min: number, max: number, slabLength: number): number[] => {
  const span = max - min;
  const count = Math.max(1, Math.round(span / slabLength));
  const pitch = span / count;
  const out: number[] = [];
  for (let index = 1; index < count; index += 1) out.push(min + index * pitch);
  return out;
};
