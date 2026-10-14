/**
 * Reading a bridge entity: what it is, where its deck runs, and what it carries.
 *
 * Two primitives ride on the `bridge` entity kind, discriminated by
 * `data.primitive` — the same pattern roads uses for road / roundabout /
 * car park, and for the same reason: `EntityKind` lives in the editor core, and
 * a subsystem should not widen a core union to add a shape. Hierarchy, gizmos,
 * undo, save/load and selection keep working untouched.
 *
 *  - `bridge`   — a span the author placed and sized. Its deck is level (or on a
 *                 constant grade) at the height the transform gizmo puts it.
 *  - `overpass` — a grade separation. Its deck is a hump: it starts on the
 *                 ground, clears whatever it crosses by `clearance`, and comes
 *                 back down. Its length is *derived* from the clearance and the
 *                 maximum grade, never authored, because the alternative is a
 *                 14% ramp nobody asked for.
 *
 * A bridge that names `data.roadId` **carries** that road: its deck width, lane
 * markings and surface colours all come from the road's resolved profile, and
 * its deck follows that road's centreline rather than a straight line through
 * the entity. That is the coupling the whole module is built around — see
 * `bridgeClasses.bridgeDeckSection`.
 */
import type { EntityBase } from '@sculptor/core/types';
import type { GroundDrape } from '../../../roads/groundDrape';
import type { RoadProfile } from '../../../roads/roadClasses';
import { resolveRoadProfile } from '../../../roads/roadClasses';
import type { PathFrame } from '../../../roads/three/roadPath';
import { closestPointOnPath, frameAt, framesFromPolyline, pathLength, resampleCenterline, trimFrames } from '../../../roads/three/roadPath';
import { entityWorldPoints, roadPrimitiveOf } from '../roads/roadEntity';
import type { BridgeProfile } from './bridgeClasses';
import { deckDepthFor, resolveBridgeProfile } from './bridgeClasses';
import type { DeckAlignment } from './verticalAlignment';
import { approachRunFor, planAlignment } from './verticalAlignment';
import type { KeepClear, SpanLayout } from './spanLayout';
import { CORRIDOR_MARGIN, planSpans } from './spanLayout';
import { MAX_DECK_LENGTH, MAX_DECK_STATIONS, cappedCount } from './limits';

export const BRIDGE_PRIMITIVES = ['bridge', 'overpass'] as const;

export type BridgePrimitive = (typeof BRIDGE_PRIMITIVES)[number];

export const bridgePrimitiveOf = (entity: EntityBase): BridgePrimitive =>
  entity.data.primitive === 'overpass' ? 'overpass' : 'bridge';

export const DEFAULT_BRIDGE_LENGTH = 60;
export const DEFAULT_CLEARANCE = 5.5;
/** Motorway-standard maximum grade. An overpass steeper than this is a ramp. */
export const DEFAULT_MAX_GRADE = 0.06;

const number = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** World centreline of a road entity, sampled at the drape step. */
export const roadFrames = (entity: EntityBase, step: number): PathFrame[] => {
  if (entity.kind !== 'road' || roadPrimitiveOf(entity) !== 'road') return [];
  const points = entityWorldPoints(entity);
  if (points.length < 2) return [];
  return resampleCenterline(points, entity.data.closed === true, step);
};

export interface BridgeSite {
  readonly entity: EntityBase;
  readonly primitive: BridgePrimitive;
  readonly profile: BridgeProfile;
  /** Deck centreline in world XZ. Carries no Y — the alignment supplies that. */
  readonly frames: readonly PathFrame[];
  readonly length: number;
  readonly alignment: DeckAlignment;
  readonly spans: SpanLayout;
  /** The road entity this deck carries, if any. */
  readonly carriedRoadId: string | null;
  readonly carried: RoadProfile | null;
}

export interface BridgeContext {
  readonly entities: readonly EntityBase[];
  readonly drape: GroundDrape;
}

/** Straight deck through the entity's own transform — the standalone case. */
const straightFrames = (entity: EntityBase, length: number, step: number): PathFrame[] => {
  const rotation = entity.rotation[1];
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  // Capped for the same reason `roads/roadPath.ts` caps its own divisions: this
  // is `length / step`, and a corrupt length or a sub-metre step turns one
  // entity into hundreds of millions of vertices with no other symptom.
  const count = Math.max(2, cappedCount(length / Math.max(0.5, step), MAX_DECK_STATIONS, 'deck stations'));
  const points = [];
  for (let index = 0; index <= count; index += 1) {
    const along = -length / 2 + (length * index) / count;
    points.push({
      x: entity.position[0] + cos * along,
      // The legacy renderer used `-sin` here (a left-handed yaw); keeping it
      // means an existing bridge does not rotate
      z: entity.position[2] - sin * along,
    });
  }
  return framesFromPolyline(points);
};

/**
 * Half the clear span an overpass must keep free of piers, and the angle it
 * crosses at.
 *
 * The crossing road's own half-width, divided by the sine of the crossing angle
 * — the standard skew-crossing reach, the same formula roads uses to trim a
 * junction arm. A shallow crossing needs a much longer clear span than a square
 * one, and a pier dropped in the middle of the road below is the single most
 * obvious way to get a grade separation wrong.
 *
 * The floor is a **constant**, deliberately. It used to be
 * `max(6, data.separationRadius)`, which conflated two unrelated numbers: the
 * separation radius is how far from the bridge a *node* still counts as this
 * crossing (a graph-matching tolerance, defaulting to 24 m), whereas this is how
 * much carriageway the deck has to clear. Feeding the former into the latter
 * demanded a 48 m clear span over every road, which in turn pushed the derived
 * approach length past the length of the road being crossed and dropped every
 * pier on the deck — one wrong term, three visible symptoms.
 */
const MIN_CLEAR_SPAN_HALF = 6;
/** Kerb-to-pier margin either side of the carriageway below. */
const PIER_SETBACK = 2.5;

const crossingCorridor = (
  deck: readonly PathFrame[],
  crossS: number,
  lower: EntityBase | undefined,
  step: number,
): { half: number; angle: number } => {
  const square = { half: MIN_CLEAR_SPAN_HALF, angle: Math.PI / 2 };
  if (!lower) return square;
  const lowerFrames = roadFrames(lower, step);
  if (lowerFrames.length < 2) return square;
  const deckFrame = frameAt(deck, crossS);
  const hit = closestPointOnPath(lowerFrames, deckFrame.x, deckFrame.z);
  if (hit === null) return square;
  const lowerFrame = frameAt(lowerFrames, hit.s);
  const dot = deckFrame.tx * lowerFrame.tx + deckFrame.tz * lowerFrame.tz;
  const angle = Math.acos(Math.min(1, Math.max(-1, Math.abs(dot))));
  const sine = Math.max(0.35, Math.sin(angle));
  const profile = resolveRoadProfile(lower.data);
  return { half: Math.max(MIN_CLEAR_SPAN_HALF, profile.surfaceHalfWidth / sine + PIER_SETBACK), angle };
};

/**
 * Girder depth of an overpass deck.
 *
 * The binding span is the **clear** one over the road below: piers are pushed to
 * the edges of the keep-clear corridor, so the span they leave is
 * `2 · (clearHalf + CORRIDOR_MARGIN)`. Deriving it here, once, is what lets the
 * length, the crest and the geometry all use the same number — see
 * {@link SpanOptions.deckDepth}.
 */
export const overpassDeckDepth = (structure: BridgeProfile['structure'], clearHalf: number): number =>
  deckDepthFor(structure, (clearHalf + CORRIDOR_MARGIN) * 2);

/**
 * How far an overpass deck has to climb: the clearance under the soffit, plus
 * the girder depth above it.
 *
 * Exported because the *sizing* pass and the *crest* pass must not disagree.
 * They did: the length was solved from `deckDepthFor(structure, clearSpan)`
 * while the crest was built from `deckDepthFor(structure, deckLength / 2)` —
 * half a deck length is not a span, and on a long approach it saturated the
 * structure's `maxDeckDepth`, silently raising the deck by metres over the
 * height the length had been solved for. One function, called everywhere.
 */
export const overpassRise = (
  structure: BridgeProfile['structure'],
  clearance: number,
  clearHalf: number,
): number => clearance + overpassDeckDepth(structure, clearHalf);

/**
 * Half the deck length an overpass needs: the clear span, plus the approach the
 * grade limit implies for {@link overpassRise}.
 *
 * This is the whole "length is derived, not authored" rule, and
 * `interchanges.ts` sizes its mainline and cross road from it so a generated
 * interchange has room for the ramps it generates.
 */
export const overpassHalfLength = (
  structure: BridgeProfile['structure'],
  clearance: number,
  clearHalf: number,
  maxGrade: number,
): number => clearHalf + approachRunFor(overpassRise(structure, clearance, clearHalf), maxGrade);

const riseFor = (profile: BridgeProfile, clearance: number, clearHalf: number): number =>
  overpassRise(profile.structure, clearance, clearHalf);

/**
 * Resolve one bridge entity into everything the mesh builder needs.
 *
 * Pure with respect to the store: it takes the entity list and a ground drape,
 * so it can be driven from a test with a synthetic heightfield.
 */
export const resolveBridgeSite = (entity: EntityBase, context: BridgeContext): BridgeSite | null => {
  const { drape } = context;
  const step = drape.step;
  const primitive = bridgePrimitiveOf(entity);
  const roadId = typeof entity.data.roadId === 'string' ? entity.data.roadId : null;
  const road = roadId ? context.entities.find((candidate) => candidate.id === roadId) : undefined;
  const carried = road && road.kind === 'road' ? resolveRoadProfile(road.data) : null;
  const profile = resolveBridgeProfile(entity.data, carried);
  const clearance = Math.max(2, number(entity.data.clearance, DEFAULT_CLEARANCE));
  const maxGrade = Math.max(0.01, number(entity.data.maxGrade, DEFAULT_MAX_GRADE));

  const source = road ? roadFrames(road, step) : [];
  let frames: PathFrame[];
  let mode: 'level' | 'hump' = primitive === 'overpass' ? 'hump' : 'level';
  /** Station of the crossing *within the trimmed deck*. `null` for a level deck. */
  let crossS: number | null = null;
  /** Half the clear span the deck must keep free of piers, at that crossing. */
  let clearHalf = MIN_CLEAR_SPAN_HALF;

  if (source.length >= 2) {
    const anchor = closestPointOnPath(source, entity.position[0], entity.position[2]);
    const centre = anchor ? anchor.s : pathLength(source) / 2;
    let half: number;
    if (primitive === 'overpass') {
      const lower = context.entities.find((candidate) => candidate.id === entity.data.lowerEntityId);
      const corridor = crossingCorridor(source, centre, lower, step);
      clearHalf = corridor.half;
      // The bridge is exactly as long as the clearance and the grade demand:
      // the clear span over the road below, plus an approach either side.
      half = corridor.half + approachRunFor(riseFor(profile, clearance, corridor.half), maxGrade);
    } else {
      half = Math.max(8, number(entity.data.length, DEFAULT_BRIDGE_LENGTH) / 2);
    }
    const total = pathLength(source);
    const fromS = Math.max(0, centre - Math.min(half, MAX_DECK_LENGTH / 2));
    const toS = Math.min(total, centre + Math.min(half, MAX_DECK_LENGTH / 2));
    frames = trimFrames(source, fromS, toS);
    if (frames.length < 2) frames = source.slice();
    // `trimFrames` re-bases the window to `s = 0`, so the crossing is at
    // `centre - fromS`, **not** at the deck's midpoint. They coincide only when
    // the window fitted inside the road; when the road ran out at one end — the
    // common case, because the derived length is generous — assuming midspan
    // put the crest, the clear span and the ground sample that sizes the crest
    // all at the wrong station, humping the deck over open ground while the
    // road below passed under the approach embankment.
    else if (primitive === 'overpass') crossS = Math.min(pathLength(frames), Math.max(0, centre - fromS));
  } else {
    // Nothing carried: the deck is the entity's own straight span, and a
    // straight span has no crossing to hump over.
    mode = 'level';
    frames = straightFrames(
      entity,
      Math.min(MAX_DECK_LENGTH, Math.max(8, number(entity.data.length, DEFAULT_BRIDGE_LENGTH))),
      step,
    );
  }

  if (frames.length < 2) return null;
  const length = pathLength(frames);
  const groundAt = (s: number): number => {
    const frame = frameAt(frames, s);
    return drape.sample(frame.x, frame.z);
  };

  const crestS = crossS ?? length / 2;
  // One girder depth for the whole overpass: the crest sits `clearance` above
  // the road *plus* this, and the geometry is built with the same value, so the
  // clearance the author asked for is the clearance the soffit actually leaves.
  const deckDepth = mode === 'hump' ? overpassDeckDepth(profile.structure, clearHalf) : undefined;
  const crestY = mode === 'hump' ? groundAt(crestS) + clearance + deckDepth! : entity.position[1];

  const alignment = planAlignment({ mode, length, groundAt, crestY, crestS });

  const keepClear: KeepClear[] = [];
  if (mode === 'hump') {
    keepClear.push({ from: crestS - clearHalf, to: crestS + clearHalf });
  }

  const spans = planSpans({
    length,
    profile,
    deckHeightAt: alignment.heightAt,
    groundAt,
    keepClear,
    deckDepth,
  });

  return {
    entity,
    primitive,
    profile,
    frames,
    length,
    alignment,
    spans,
    carriedRoadId: road ? road.id : null,
    carried,
  };
};
