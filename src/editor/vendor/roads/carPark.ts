/**
 * Car parks: a convex fill primitive with a real bay and aisle layout.
 *
 * The layout is generated, not drawn. An author gives an outline, a bay size and
 * an angle; this file works out how many double-loaded rows fit, where each
 * stall goes, and which stalls fall outside the outline. That makes the whole
 * thing a pure function of a polygon and four numbers, which is what lets it be
 * unit-tested and what lets a settlements generator ask "how many spaces does
 * this block have" without rendering anything.
 *
 * ## Layout model
 *
 * Aisles run along local **+X**; rows stack along local **+Z**. One *module* is
 * two rows of stalls back to back plus the aisle that serves them:
 *
 * ```
 *   ┌──────────────────────────────┐  ← row (stalls point −Z)
 *   │            aisle             │
 *   └──────────────────────────────┘  ← row (stalls point +Z)
 * ```
 *
 * Angled bays shear the stall along its axis: pitch along the aisle is
 * `bayWidth / sin θ` and the row's depth is `bayDepth · sin θ`, the standard
 * parking-geometry relations. 90° is the degenerate (and default) case.
 *
 * ## Limits
 *
 * - **Convex outlines only.** The grid-clip fill and the inside test both assume
 *   convexity. An L-shaped car park is two car parks.
 * - Aisles are parallel and axis-aligned in local space; the primitive is
 *   rotated as a whole rather than fitting a circulation loop to the outline.
 * - No kerbs, islands, ramps or multi-storey decks.
 */
import type { Vec2 } from './geometry2d';
import { polygonArea2, toCounterClockwise } from './geometry2d';

export const BAY_ANGLES = [90, 60, 45] as const;

export type BayAngle = (typeof BAY_ANGLES)[number];

export interface CarParkSpec {
  /** Convex outline in the entity's local XZ frame. */
  readonly polygon: readonly Vec2[];
  /** Stall width measured perpendicular to the stall axis. */
  readonly bayWidth: number;
  /** Stall length along its axis. */
  readonly bayDepth: number;
  readonly aisleWidth: number;
  readonly bayAngle: BayAngle;
}

export const DEFAULT_CAR_PARK: Readonly<Omit<CarParkSpec, 'polygon'>> = {
  bayWidth: 2.6,
  bayDepth: 5.2,
  aisleWidth: 6.5,
  bayAngle: 90,
};

/** A rectangular outline centred on the origin — the default fill shape. */
export const rectPolygon = (halfX: number, halfZ: number): Vec2[] => [
  { x: -halfX, z: -halfZ },
  { x: halfX, z: -halfZ },
  { x: halfX, z: halfZ },
  { x: -halfX, z: halfZ },
];

export interface CarParkBay {
  /** Parallelogram, counter-clockwise. */
  readonly corners: readonly [Vec2, Vec2, Vec2, Vec2];
  /** Row index, 0 at the low-Z end. */
  readonly row: number;
}

export interface CarParkLayout {
  readonly bays: readonly CarParkBay[];
  /** Stall divider lines: `[from, to]` pairs in local space. */
  readonly dividers: readonly (readonly [Vec2, Vec2])[];
  /** Centreline of each aisle, `[from, to]` in local space. */
  readonly aisles: readonly (readonly [Vec2, Vec2])[];
  readonly bayCount: number;
}

const EPSILON = 1e-6;

/** Point-in-convex-polygon, boundary inclusive. Assumes counter-clockwise input. */
export const pointInConvex = (polygon: readonly Vec2[], x: number, z: number): boolean => {
  for (let index = 0; index < polygon.length; index += 1) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    if ((b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) < -EPSILON) return false;
  }
  return true;
};

const bounds = (polygon: readonly Vec2[]) => {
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
  return { minX, maxX, minZ, maxZ };
};

/** Along-aisle pitch and perpendicular depth of one stall at `angle` degrees. */
export const bayMetrics = (spec: Pick<CarParkSpec, 'bayWidth' | 'bayDepth' | 'bayAngle'>) => {
  const radians = (spec.bayAngle * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  return {
    /** Distance between adjacent stall dividers, measured along the aisle. */
    pitch: spec.bayWidth / sin,
    /** How far the row reaches back from the aisle. */
    rowDepth: spec.bayDepth * sin,
    /** Unit vector from the aisle edge toward the back of a stall. */
    axis: { x: cos, z: sin },
  };
};

/**
 * Fit rows and stalls into the outline.
 *
 * Rows are laid out from the low-Z edge upward in modules of
 * `2 · rowDepth + aisleWidth`; a trailing partial module still gets its first
 * row if there is depth for one. Every stall is kept only if all four of its
 * corners are inside the outline, which is what makes a non-rectangular convex
 * park lose its corner stalls instead of overhanging.
 */
export const carParkLayout = (spec: CarParkSpec): CarParkLayout => {
  const polygon = toCounterClockwise(spec.polygon);
  if (polygon.length < 3 || Math.abs(polygonArea2(polygon)) < 1) {
    return { bays: [], dividers: [], aisles: [], bayCount: 0 };
  }
  const { minX, maxX, minZ, maxZ } = bounds(polygon);
  const { pitch, rowDepth, axis } = bayMetrics(spec);
  if (!(pitch > 0) || !(rowDepth > 0)) return { bays: [], dividers: [], aisles: [], bayCount: 0 };

  const bays: CarParkBay[] = [];
  const dividers: (readonly [Vec2, Vec2])[] = [];
  const aisles: (readonly [Vec2, Vec2])[] = [];
  const moduleDepth = rowDepth * 2 + spec.aisleWidth;
  const stallsPerRow = Math.floor((maxX - minX) / pitch);
  if (stallsPerRow < 1) return { bays: [], dividers: [], aisles: [], bayCount: 0 };
  // Centre the stall run in the outline so the leftover slack is split.
  const runStart = minX + ((maxX - minX) - stallsPerRow * pitch) / 2;

  let row = 0;
  for (let base = minZ; base + rowDepth <= maxZ + EPSILON; base += moduleDepth) {
    // Lower row: stalls reach up from `base`. Upper row: stalls reach down from
    // the far side of the aisle. Both face the aisle between them.
    const rowPlans: { origin: number; direction: 1 | -1 }[] = [{ origin: base, direction: 1 }];
    const aisleStart = base + rowDepth;
    const upperOrigin = aisleStart + spec.aisleWidth + rowDepth;
    if (upperOrigin <= maxZ + EPSILON) {
      rowPlans.push({ origin: upperOrigin, direction: -1 });
      aisles.push([
        { x: minX, z: aisleStart + spec.aisleWidth / 2 },
        { x: maxX, z: aisleStart + spec.aisleWidth / 2 },
      ]);
    }

    for (const plan of rowPlans) {
      let emitted = 0;
      let previousDivider: readonly [Vec2, Vec2] | null = null;
      for (let stall = 0; stall < stallsPerRow; stall += 1) {
        const x0 = runStart + stall * pitch;
        const x1 = x0 + pitch;
        const dx = axis.x * spec.bayDepth * plan.direction;
        const dz = axis.z * spec.bayDepth * plan.direction;
        const corners: [Vec2, Vec2, Vec2, Vec2] = [
          { x: x0, z: plan.origin },
          { x: x1, z: plan.origin },
          { x: x1 + dx, z: plan.origin + dz },
          { x: x0 + dx, z: plan.origin + dz },
        ];
        if (!corners.every((corner) => pointInConvex(polygon, corner.x, corner.z))) {
          previousDivider = null;
          continue;
        }
        bays.push({ corners, row });
        const leading: readonly [Vec2, Vec2] = [corners[0], corners[3]];
        // Adjacent stalls share a divider; only emit the leading edge once.
        if (previousDivider === null) dividers.push(leading);
        dividers.push([corners[1], corners[2]]);
        previousDivider = leading;
        emitted += 1;
      }
      if (emitted > 0) row += 1;
    }
  }

  return { bays, dividers, aisles, bayCount: bays.length };
};

/** Read a car-park spec off an entity payload, with defaults for anything absent. */
export const carParkSpecFromData = (data: Readonly<Record<string, unknown>>): CarParkSpec => {
  const raw = Array.isArray(data.polygon) ? (data.polygon as number[][]) : null;
  const polygon = raw && raw.length >= 3
    ? raw.map((point) => ({ x: point[0], z: point[2] ?? point[1] }))
    : rectPolygon(20, 15);
  const number = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
  const angle = BAY_ANGLES.includes(data.bayAngle as BayAngle)
    ? (data.bayAngle as BayAngle)
    : DEFAULT_CAR_PARK.bayAngle;
  return {
    polygon,
    bayWidth: number(data.bayWidth, DEFAULT_CAR_PARK.bayWidth),
    bayDepth: number(data.bayDepth, DEFAULT_CAR_PARK.bayDepth),
    aisleWidth: number(data.aisleWidth, DEFAULT_CAR_PARK.aisleWidth),
    bayAngle: angle,
  };
};

// ---------------------------------------------------------------------------
// Snapping to a road
// ---------------------------------------------------------------------------

export interface CarParkSnapTarget {
  readonly edgeId: string;
  /** Closest point on the road centreline. */
  readonly x: number;
  readonly z: number;
  /** Unit normal pointing from the road toward the car park. */
  readonly nx: number;
  readonly nz: number;
  /** Half the road's paved width. */
  readonly halfWidth: number;
}

export interface CarParkPlacement {
  readonly position: [number, number, number];
  readonly rotationY: number;
  readonly edgeId: string;
  /** Apron quad in world XZ joining the road edge to the car park edge. */
  readonly apron: readonly Vec2[];
}

/** Gap between the road's paved edge and the car park's near edge. */
const APRON_DEPTH = 2.5;

/**
 * Rotate and translate a car park so it fronts a road.
 *
 * Local +Z is turned to point away from the carriageway, so the first row of
 * bays is the one nearest the entrance, and the outline's near edge is set the
 * apron's depth back from the paved edge. The apron itself is returned rather
 * than baked in, so the caller can drape it with everything else.
 */
export const placeCarParkOnRoad = (
  spec: CarParkSpec,
  target: CarParkSnapTarget,
): CarParkPlacement => {
  const polygon = toCounterClockwise(spec.polygon);
  const { minX, maxX, minZ } = bounds(polygon);
  // Local +Z maps to world (sin θ, cos θ) under a Three Euler-Y rotation.
  const rotationY = Math.atan2(target.nx, target.nz);
  const distance = target.halfWidth + APRON_DEPTH - minZ;
  const x = target.x + target.nx * distance;
  const z = target.z + target.nz * distance;

  // Tangent of the road at the snap point, from its normal.
  const tx = target.nz;
  const tz = -target.nx;
  const halfSpan = Math.min((maxX - minX) / 2, 8);
  const nearX = target.x + target.nx * target.halfWidth;
  const nearZ = target.z + target.nz * target.halfWidth;
  const farX = target.x + target.nx * (target.halfWidth + APRON_DEPTH);
  const farZ = target.z + target.nz * (target.halfWidth + APRON_DEPTH);
  return {
    position: [x, 0, z],
    rotationY,
    edgeId: target.edgeId,
    apron: [
      { x: nearX - tx * halfSpan, z: nearZ - tz * halfSpan },
      { x: nearX + tx * halfSpan, z: nearZ + tz * halfSpan },
      { x: farX + tx * halfSpan, z: farZ + tz * halfSpan },
      { x: farX - tx * halfSpan, z: farZ - tz * halfSpan },
    ],
  };
};
