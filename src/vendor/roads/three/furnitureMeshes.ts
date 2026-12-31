/**
 * Street furniture, assembled: kerbs, footways, medians, bus stops, signals and
 * planting for the whole network.
 *
 * This is the only file in the furniture group that knows about the network, the
 * drape and Three.js at once. Everything it calls is pure — band plans, block
 * layouts, bay tapers, signal phasing, plant spacing — and everything it
 * produces is either a append into one of the two shared {@link MeshBuilder}s or
 * an instanced batch.
 *
 * ## Two rules the whole file is built around
 *
 * **Nothing stores a world position.** Every item is `(edge, arc length,
 * lateral)` right up to the moment it is written into a buffer. Drag a control
 * point and `buildRoadMeshes` re-derives the network, this runs again, and the
 * tree that was 12 m along the street is still 12 m along the street. There is
 * no cache to invalidate because there is nothing to cache.
 *
 * **Heights come from the drape.** `drape.sample` is the drawn triangulation
 * (`groundDrape.ts`); `heightfield.sampleWorld` is the analytic field and is
 * never touched here. A tree grounded on the analytic field floats — that exact
 * defect has been shipped in this repo three times.
 *
 * ## Draw-call budget
 *
 * Kerbs, paving, medians, bay hardstanding and hedges all append into the
 * network's existing two buffers, so they cost **zero** extra draw calls. The
 * discrete props (trees, shrubs, signal heads, lenses, shelters, bus flags) are
 * one `InstancedMesh` per archetype, so a town of four hundred trees is one
 * call. Worst case for a fully furnished network is nine.
 */
import * as THREE from 'three';
import type { GroundDrape } from '../groundDrape';
import { ROAD_MARKING_LIFT, ROAD_SURFACE_LIFT } from '../groundDrape';
import type { MeshBuilder } from './meshBuilder';
import { emitMarking, emitTransverseBar, linearRgb } from './meshBuilder';
import type { PathFrame } from './roadPath';
import { frameAt, pathLength, trimFrames } from './roadPath';
import type { RoadEdge, RoadNetwork } from './network';
import type { JunctionPlan } from './junctions';
import type { BandStation } from './curbs';
import { DEFAULT_CURB, emitProfileStrip, hedgeProfile, pavedTopHeight } from './curbs';
import {
  bandStations,
  emitBayFill,
  emitPavedBand,
  pavedBandPlans,
} from './pavedAreas';
import type { RoadFurnitureConfig } from './furnitureConfig';
import { isBareRoad, pavedSidesOf } from './furnitureConfig';
import type { BusBay } from '../busStops';
import { busBaysOnRoad, clipBayToEdge } from '../busStops';
import type { KeepOut, PlantPlacement } from './planting';
import { hedgeRuns, plantPlacements } from './planting';
import type { SignalScheme } from './trafficSignals';
import {
  DEFAULT_SIGNAL_SCHEME,
  aspectAt,
  pedestrianWalkAt,
  planPedestrianHeads,
  planTrafficSignals,
} from './trafficSignals';
import type { PropKind } from './propGeometry';
import {
  PEDESTRIAN_HEAD_Y,
  PEDESTRIAN_LENS_PITCH,
  SIGNAL_HEAD_Y,
  SIGNAL_LENS_PITCH,
  SIGNAL_LENS_Z,
  propTriangles,
} from './propGeometry';
import type { LimitNote } from '../furnitureLimits';
import { FurnitureBudget, stepsAcross } from '../furnitureLimits';

/** One archetype's instances, ready to become an `InstancedMesh`. */
export interface PropBatch {
  readonly kind: PropKind;
  /** Column-major 4×4s, 16 floats per instance. */
  readonly matrices: Float32Array;
  /** Per-instance tint, or `null` when the archetype's own colours are enough. */
  readonly colors: Float32Array | null;
  readonly count: number;
  readonly triangles: number;
}

export interface FurnitureStats {
  readonly curbedEdges: number;
  readonly pavedBands: number;
  readonly busStops: number;
  readonly signalisedJunctions: number;
  readonly signalHeads: number;
  readonly plants: number;
  readonly hedgeRuns: number;
  readonly propInstances: number;
  readonly propTriangles: number;
  /** Instanced meshes uploaded — one per archetype in use. */
  readonly propDrawCalls: number;
}

export interface FurnitureBuildResult {
  readonly props: readonly PropBatch[];
  readonly stats: FurnitureStats;
  readonly notes: readonly LimitNote[];
}

export const EMPTY_FURNITURE: FurnitureBuildResult = {
  props: [],
  stats: {
    curbedEdges: 0,
    pavedBands: 0,
    busStops: 0,
    signalisedJunctions: 0,
    signalHeads: 0,
    plants: 0,
    hedgeRuns: 0,
    propInstances: 0,
    propTriangles: 0,
    propDrawCalls: 0,
  },
  notes: [],
};

/** The drawn extent of one edge, as the carriageway builder resolved it. */
export interface DrawnEdge {
  readonly frames: readonly PathFrame[];
  /** Where `frames` start in the **authored road's** arc length. */
  readonly baseS: number;
}

export interface FurnitureBuildInput {
  /**
   * Per-road furniture config, keyed by road id.
   *
   * Resolved by the caller rather than read off an entity here, for the reason
   * `network.ts` takes `RoadInput`: this module is shared, and a world document
   * carries furniture settings with no entity anywhere in sight.
   */
  readonly furniture: ReadonlyMap<string, RoadFurnitureConfig>;
  /** The scheme every signalled junction uses, or `null` for none. */
  readonly signalScheme: SignalScheme | null;
  readonly network: RoadNetwork;
  readonly plans: readonly JunctionPlan[];
  readonly drawn: ReadonlyMap<string, DrawnEdge>;
  readonly drape: GroundDrape;
  readonly surfaces: MeshBuilder;
  readonly markings: MeshBuilder;
}

const BAY_LINE_WIDTH = 0.15;
const BAY_LINE_COLOR = '#e8e8e4';
const CROSSING_COLOR = '#e8e8e4';
/** Depth of one crossing limit bar, along the road. */
const CROSSING_BAR = 0.25;
/** Distance between the two limit bars — the crossing itself. */
const CROSSING_WIDTH = 2.4;
/** Gap between the stop bar and the near crossing limit. */
const CROSSING_SETBACK = 0.5;
const HEDGE_WIDTH = 0.75;
const HEDGE_HEIGHT = 1.1;
const HEDGE_COLOR = '#3d6b31';
/** How far onto the footway a shelter's front edge is set. */
const SHELTER_INSET = 0.25;
const LENS_COLORS: Readonly<Record<'red' | 'amber' | 'green', string>> = {
  red: '#ff3325',
  amber: '#ffb01f',
  green: '#2fe06a',
};

/** Rotate a local offset about +Y by `yaw`, matching `Object3D.rotation.y`. */
const yawOffset = (yaw: number, x: number, z: number): { x: number; z: number } => {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return { x: x * cos + z * sin, z: -x * sin + z * cos };
};

/** A yaw that points the archetype's local +Z along `(dx, dz)`. */
const yawTowards = (dx: number, dz: number): number => Math.atan2(dx, dz);

/** Accumulates instances per archetype, so a batch is created only if used. */
class PropCollector {
  private readonly matrices = new Map<PropKind, number[]>();
  private readonly colors = new Map<PropKind, number[]>();
  private readonly scratch = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  add(
    kind: PropKind,
    x: number,
    y: number,
    z: number,
    yaw: number,
    scale: number,
    color?: string,
  ): void {
    this.position.set(x, y, z);
    this.euler.set(0, yaw, 0);
    this.quaternion.setFromEuler(this.euler);
    this.scale.set(scale, scale, scale);
    this.scratch.compose(this.position, this.quaternion, this.scale);
    const list = this.matrices.get(kind) ?? [];
    for (const value of this.scratch.elements) list.push(value);
    this.matrices.set(kind, list);
    if (color !== undefined) {
      const rgb = linearRgb(color);
      const tints = this.colors.get(kind) ?? [];
      tints.push(rgb[0], rgb[1], rgb[2]);
      this.colors.set(kind, tints);
    }
  }

  batches(): PropBatch[] {
    const out: PropBatch[] = [];
    for (const [kind, values] of this.matrices) {
      const count = values.length / 16;
      if (count === 0) continue;
      const tints = this.colors.get(kind);
      out.push({
        kind,
        matrices: new Float32Array(values),
        colors: tints && tints.length === count * 3 ? new Float32Array(tints) : null,
        count,
        triangles: propTriangles(kind) * count,
      });
    }
    return out;
  }
}

/** World XZ of a lateral offset on an edge, at arc length `s`. */
const pointOn = (frames: readonly PathFrame[], s: number, lateral: number) => {
  const frame = frameAt(frames, s);
  return {
    x: frame.x + frame.nx * lateral,
    z: frame.z + frame.nz * lateral,
    tx: frame.tx,
    tz: frame.tz,
    nx: frame.nx,
    nz: frame.nz,
  };
};

/**
 * Cross-sections for a free-standing sweep (a hedge), on its own line rather
 * than behind a kerb. Bounded through the same station pool as everything else.
 */
const sweepStations = (
  frames: readonly PathFrame[],
  fromS: number,
  toS: number,
  lateral: number,
  drape: GroundDrape,
  budget: FurnitureBudget,
  what: string,
): BandStation[] => {
  const span = toS - fromS;
  if (!(span > 0)) return [];
  const count = stepsAcross(span, Math.max(1, drape.step), 'stations', what, budget);
  const out: BandStation[] = [];
  for (let index = 0; index <= count; index += 1) {
    const s = fromS + (span * index) / Math.max(1, count);
    const frame = frameAt(frames, s);
    const x = frame.x + frame.nx * lateral;
    const z = frame.z + frame.nz * lateral;
    out.push({
      s,
      x: frame.x,
      z: frame.z,
      nx: frame.nx,
      nz: frame.nz,
      kerbLateral: lateral,
      datumY: drape.sample(x, z),
      innerY: 0,
      outerY: 0,
      pavedWidth: 0,
    });
  }
  return out;
};

/**
 * Build every road's furniture.
 *
 * Ordered so that the pure planners run before anything is written: bays are
 * resolved for the whole road first, because a bay authored on a node may land
 * on either of the two edges a T split the road into.
 */
export const buildRoadFurniture = (input: FurnitureBuildInput): FurnitureBuildResult => {
  const { furniture: configs, signalScheme: scheme, network, plans, drawn, drape, surfaces, markings } = input;
  const budget = new FurnitureBudget();
  const props = new PropCollector();
  const curb = DEFAULT_CURB;
  const top = pavedTopHeight(curb);
  const markingLift = ROAD_SURFACE_LIFT + ROAD_MARKING_LIFT;

  const edgesByEntity = new Map<string, RoadEdge[]>();
  for (const edge of network.edges) {
    const list = edgesByEntity.get(edge.entityId);
    if (list) list.push(edge);
    else edgesByEntity.set(edge.entityId, [edge]);
  }

  let curbedEdges = 0;
  let pavedBands = 0;
  let busStopCount = 0;
  let plantCount = 0;
  let hedgeCount = 0;
  /** Bays per edge, kept for the planting keep-outs and the shelters. */
  const baysByEdge = new Map<string, BusBay[]>();

  for (const [entityId, config] of configs) {
    if (isBareRoad(config)) continue;
    const source = network.sourceById?.get(entityId);
    const roadBays = source
      ? busBaysOnRoad(config.busStops, source.controlStations, config.busStop, budget, `bus stops on ${entityId}`)
      : [];
    for (const edge of edgesByEntity.get(entityId) ?? []) {
      const drawnEdge = drawn.get(edge.id);
      if (!drawnEdge || drawnEdge.frames.length < 2) continue;
      const frames = drawnEdge.frames;
      const length = pathLength(frames);
      const bays = roadBays
        .map((bay) => clipBayToEdge(bay, drawnEdge.baseS, length))
        .filter((bay): bay is BusBay => bay !== null);
      baysByEdge.set(edge.id, bays);
      busStopCount += bays.length;

      surfaces.setOwner(entityId);
      markings.setOwner(entityId);
      // Kerbs and flags are cast stone and painted steel, not tarmac; the
      // roughness attribute is per-vertex, so this only affects what follows.
      surfaces.setRoughness(1);

      const bandPlans = pavedBandPlans(edge.profile, config, curb);
      for (const plan of bandPlans) {
        const what = `${plan.kind} on ${edge.id} (${plan.side < 0 ? 'left' : 'right'})`;
        const stations = bandStations({
          frames,
          plan,
          bays,
          bayDepth: config.busStop.bayDepth,
          curb,
          ground: drape.sample,
          step: drape.step,
          budget,
          what,
        });
        if (stations.length < 2) continue;
        emitPavedBand({ surfaces, stations, plan, curb, paving: config.paving, budget, what });
        if (plan.curb) curbedEdges += 1;
        if (plan.width > 0) pavedBands += 1;
        if (plan.kind !== 'sidewalk') continue;
        for (const bay of bays) {
          if (bay.side !== plan.side) continue;
          emitBayFill(
            surfaces,
            stations,
            plan,
            bay,
            edge.profile.surfaceHalfWidth,
            curb,
            edge.profile.surfaceColor,
          );
        }
      }

      // --- bus stops: the bay's own paint, then its structures ---------------
      for (const bay of bays) {
        const window = trimFrames(frames, bay.startS, bay.endS);
        if (window.length >= 2) {
          emitMarking(
            markings,
            window,
            {
              offset: bay.side * edge.profile.surfaceHalfWidth,
              width: BAY_LINE_WIDTH,
              color: BAY_LINE_COLOR,
              role: 'edge',
              dash: null,
            },
            drape.sample,
            markingLift,
            drape.step,
          );
        }
        const outward = bay.side;
        const kerbLateral = bay.side * (edge.profile.surfaceHalfWidth + config.busStop.bayDepth);
        if (config.busStop.shelter && config.sidewalkWidth >= 1.6) {
          const at = pointOn(frames, bay.centreS, kerbLateral + outward * (curb.topWidth + SHELTER_INSET));
          const yaw = yawTowards(at.nx * outward, at.nz * outward);
          props.add('shelter', at.x, drape.sample(at.x, at.z) + ROAD_SURFACE_LIFT + top, at.z, yaw, 1);
        }
        if (config.busStop.flag) {
          const at = pointOn(frames, bay.fullToS - 1, kerbLateral + outward * (curb.topWidth + 0.4));
          props.add('busFlag', at.x, drape.sample(at.x, at.z) + ROAD_SURFACE_LIFT + top, at.z, 0, 1);
        }
      }

      // --- planting ----------------------------------------------------------
      const walkSides = new Set(pavedSidesOf(config));
      const lateralFor = (side: -1 | 1): number => {
        const paved = walkSides.has(side) ? curb.topWidth + config.sidewalkWidth : 0;
        return side * (edge.profile.surfaceHalfWidth + paved + config.planting.offset);
      };
      const keepOut: KeepOut[] = bays.map((bay) => ({
        fromS: bay.startS - 2,
        toS: bay.endS + 2,
        side: bay.side,
      }));
      const plantingOptions = {
        edgeId: edge.id,
        length,
        config: config.planting,
        lateralFor,
        keepOut,
        budget,
      };
      for (const plant of plantPlacements(plantingOptions)) {
        placePlant(props, frames, plant, drape);
        plantCount += 1;
      }
      for (const run of hedgeRuns(plantingOptions)) {
        const stations = sweepStations(
          frames,
          run.fromS,
          run.toS,
          run.lateral,
          drape,
          budget,
          `hedge on ${edge.id}`,
        );
        if (stations.length < 2) continue;
        emitProfileStrip(
          surfaces,
          stations,
          run.side,
          hedgeProfile(HEDGE_WIDTH, HEDGE_HEIGHT),
          linearRgb(HEDGE_COLOR),
        );
        hedgeCount += 1;
      }
    }
  }

  // --- traffic control ------------------------------------------------------
  const effective = scheme ?? DEFAULT_SIGNAL_SCHEME;
  let signalisedJunctions = 0;
  let signalHeads = 0;
  if (scheme !== null && effective.enabled) {
    const signalPlans = planTrafficSignals(
      plans,
      effective,
      (edgeId) => network.edgeById.get(edgeId)?.length,
      budget,
    );
    for (const plan of signalPlans) {
      signalisedJunctions += 1;
      markings.setOwner(plan.nodeId);
      for (const approach of plan.approaches) {
        const edge = network.edgeById.get(approach.edgeId);
        if (!edge) continue;
        const at = pointOn(edge.frames, approach.poleS, approach.lateral);
        const yaw = yawTowards(approach.facing * at.tx, approach.facing * at.tz);
        const base = drape.sample(at.x, at.z) + ROAD_SURFACE_LIFT;
        props.add('signal', at.x, base, at.z, yaw, 1);
        signalHeads += 1;
        const aspect = aspectAt(plan.timing, approach.phase, effective.previewSeconds);
        const lensY = aspect === 'red'
          ? SIGNAL_HEAD_Y + SIGNAL_LENS_PITCH
          : aspect === 'amber'
            ? SIGNAL_HEAD_Y
            : SIGNAL_HEAD_Y - SIGNAL_LENS_PITCH;
        const offset = yawOffset(yaw, 0, SIGNAL_LENS_Z + 0.012);
        props.add(
          'lens',
          at.x + offset.x,
          base + lensY,
          at.z + offset.z,
          yaw,
          1,
          LENS_COLORS[aspect],
        );
        emitCrossing(markings, edge, approach.stopS, approach.atStart, drape, markingLift);
      }
      if (!effective.pedestrian) continue;
      const walking = pedestrianWalkAt(plan.timing, effective.previewSeconds);
      const heads = planPedestrianHeads(
        plan,
        (edgeId) => {
          const entityId = network.edgeById.get(edgeId)?.entityId;
          const config = entityId ? configs.get(entityId) : undefined;
          return config ? pavedSidesOf(config) : [];
        },
        budget,
      );
      for (const head of heads) {
        const edge = network.edgeById.get(head.edgeId);
        if (!edge) continue;
        const at = pointOn(edge.frames, head.s, head.lateral);
        // A pedestrian head looks back across the carriageway it guards.
        const yaw = yawTowards(-head.side * at.nx, -head.side * at.nz);
        const base = drape.sample(at.x, at.z) + ROAD_SURFACE_LIFT;
        props.add('pedSignal', at.x, base, at.z, yaw, 1);
        signalHeads += 1;
        const lensY = PEDESTRIAN_HEAD_Y + (walking ? -1 : 1) * (PEDESTRIAN_LENS_PITCH / 2);
        const offset = yawOffset(yaw, 0, 0.132);
        props.add(
          'lens',
          at.x + offset.x,
          base + lensY,
          at.z + offset.z,
          yaw,
          0.8,
          walking ? LENS_COLORS.green : LENS_COLORS.red,
        );
      }
    }
  }

  const batches = props.batches();
  let propInstances = 0;
  let propTriangleTotal = 0;
  for (const batch of batches) {
    propInstances += batch.count;
    propTriangleTotal += batch.triangles;
  }

  return {
    props: batches,
    stats: {
      curbedEdges,
      pavedBands,
      busStops: busStopCount,
      signalisedJunctions,
      signalHeads,
      plants: plantCount,
      hedgeRuns: hedgeCount,
      propInstances,
      propTriangles: propTriangleTotal,
      propDrawCalls: batches.length,
    },
    notes: budget.notes,
  };
};

const PLANT_PROPS: Readonly<Record<string, PropKind | undefined>> = {
  streetTree: 'streetTree',
  ornamental: 'ornamental',
  conifer: 'conifer',
  shrub: 'shrub',
};

const placePlant = (
  props: PropCollector,
  frames: readonly PathFrame[],
  plant: PlantPlacement,
  drape: GroundDrape,
): void => {
  const kind = PLANT_PROPS[plant.species];
  if (!kind) return;
  const at = pointOn(frames, plant.s, plant.lateral);
  props.add(kind, at.x, drape.sample(at.x, at.z), at.z, plant.rotationY, plant.scale);
};

/**
 * The two limit bars of a pedestrian crossing on one approach.
 *
 * Set back **behind** the stop bar rather than between it and the junction:
 * `junctions.ts` puts the stop bar 0.8 m off the pad, which is not room for a
 * crossing, and a crossing behind the give-way line is the normal layout at a
 * signalised junction anyway.
 */
const emitCrossing = (
  markings: MeshBuilder,
  edge: RoadEdge,
  stopS: number,
  atStart: boolean,
  drape: GroundDrape,
  lift: number,
): void => {
  const away = atStart ? 1 : -1;
  const near = stopS + away * CROSSING_SETBACK;
  const far = near + away * CROSSING_WIDTH;
  if (Math.min(near, far) < 0 || Math.max(near, far) > edge.length) return;
  const half = edge.profile.carriagewayHalfWidth;
  for (const s of [near, far]) {
    emitTransverseBar(
      markings,
      frameAt(edge.frames, s),
      -half,
      half,
      CROSSING_BAR,
      CROSSING_COLOR,
      drape.sample,
      lift,
    );
  }
};
