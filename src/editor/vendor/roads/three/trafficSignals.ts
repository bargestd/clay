/**
 * Traffic control: which junctions are signalised, what the phases are, how
 * long they run, and where the heads stand.
 *
 * ## Derived, not placed
 *
 * Nothing here is authored by dropping a signal on the ground. `network.ts`
 * already knows which nodes are junctions and what degree they are, and
 * `junctions.ts` already knows each arm's heading, half-width and trim
 * distance. A signal installation is a *function of that*: a node of degree ≥ n
 * carrying a road of at least class priority p gets one, its phases come from
 * the arms' headings, and each head stands at the near-side kerb of its own
 * approach, at that approach's own stop line.
 *
 * The consequence is the one the brief cares about: drag a control point and
 * the junction moves, the arms re-trim, and the heads move with them, because
 * no world position was ever stored. What the author edits is the *scheme* —
 * timings, thresholds, whether pedestrians get a stage — not the placement.
 *
 * ## Phasing
 *
 * Opposing arms run together; everything else gets its own stage. That is the
 * standard two-stage crossroads, a two-stage T (through pair, then the stem),
 * and three stages for a three-way Y where nothing opposes anything. Pairing is
 * greedy from the highest-priority arm outward, with deterministic tie-breaks,
 * so the same junction always phases the same way.
 *
 * ## What is not modelled
 *
 * No filter arrows, no demand-actuation, no linked corridors, no right-turn
 * stages: the cycle is fixed-time and every stage is a straight through
 * movement. Stated here rather than discovered later, in the style of
 * `junctions.ts`.
 *
 * Pure data and arithmetic: no store, no Three.js.
 */
import { angleDelta } from './network';
import type { JunctionPlan } from './junctions';
import type { FurnitureBudget } from '../furnitureLimits';

export interface SignalScheme {
  readonly enabled: boolean;
  /** Minimum node degree to signalise. 3 = Ts and crossroads. */
  readonly minDegree: number;
  /** Minimum class priority of the busiest arm; keeps signals off farm tracks. */
  readonly minPriority: number;
  readonly greenSeconds: number;
  readonly amberSeconds: number;
  /** Intergreen: everything red between two stages. */
  readonly allRedSeconds: number;
  readonly pedestrian: boolean;
  /** Length of the exclusive pedestrian stage. */
  readonly pedestrianSeconds: number;
  /** Right-hand traffic puts the primary head on the driver's right. */
  readonly driveOnRight: boolean;
  /** Point in the cycle the viewport shows, so the author can scrub the plan. */
  readonly previewSeconds: number;
}

export const DEFAULT_SIGNAL_SCHEME: SignalScheme = {
  enabled: true,
  minDegree: 3,
  minPriority: 2,
  greenSeconds: 24,
  amberSeconds: 3,
  allRedSeconds: 2,
  pedestrian: true,
  pedestrianSeconds: 12,
  driveOnRight: true,
  previewSeconds: 0,
};

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** Tolerant read off a scheme entity's payload. */
export const readSignalScheme = (data: Readonly<Record<string, unknown>>): SignalScheme => ({
  enabled: data.enabled !== false,
  minDegree: Math.max(3, Math.round(finite(data.minDegree, DEFAULT_SIGNAL_SCHEME.minDegree))),
  minPriority: Math.max(0, Math.round(finite(data.minPriority, DEFAULT_SIGNAL_SCHEME.minPriority))),
  greenSeconds: Math.max(4, finite(data.greenSeconds, DEFAULT_SIGNAL_SCHEME.greenSeconds)),
  amberSeconds: Math.max(1, finite(data.amberSeconds, DEFAULT_SIGNAL_SCHEME.amberSeconds)),
  allRedSeconds: Math.max(0, finite(data.allRedSeconds, DEFAULT_SIGNAL_SCHEME.allRedSeconds)),
  pedestrian: data.pedestrian !== false,
  pedestrianSeconds: Math.max(4, finite(data.pedestrianSeconds, DEFAULT_SIGNAL_SCHEME.pedestrianSeconds)),
  driveOnRight: data.driveOnRight !== false,
  previewSeconds: Math.max(0, finite(data.previewSeconds, 0)),
});

/** Arms closer than this to opposite run in the same stage. */
const OPPOSITE_TOLERANCE = 0.6;

export interface PhaseArm {
  readonly edgeId: string;
  readonly heading: number;
  readonly priority: number;
}

/**
 * Group arms into stages: opposing pairs first, then singletons.
 *
 * Deterministic by construction — the seed order is (priority desc, heading
 * asc, edge id asc) and the partner is the *most* opposite candidate — so a
 * rebuild cannot reshuffle which arm is in which stage.
 */
export const signalPhases = (arms: readonly PhaseArm[]): number[][] => {
  const order = arms
    .map((arm, index) => ({ arm, index }))
    .sort((a, b) =>
      b.arm.priority - a.arm.priority
      || a.arm.heading - b.arm.heading
      || (a.arm.edgeId < b.arm.edgeId ? -1 : a.arm.edgeId > b.arm.edgeId ? 1 : 0));
  const taken = new Array<boolean>(arms.length).fill(false);
  const phases: number[][] = [];
  // Bounded by construction: every iteration consumes at least the seed arm.
  for (const seed of order) {
    if (taken[seed.index]) continue;
    taken[seed.index] = true;
    let partner = -1;
    let bestOpposition = Math.PI - OPPOSITE_TOLERANCE;
    for (const candidate of order) {
      if (taken[candidate.index]) continue;
      const opposition = Math.abs(angleDelta(seed.arm.heading, candidate.arm.heading));
      if (opposition > bestOpposition) {
        bestOpposition = opposition;
        partner = candidate.index;
      }
    }
    if (partner >= 0) {
      taken[partner] = true;
      phases.push([seed.index, partner]);
    } else {
      phases.push([seed.index]);
    }
  }
  return phases;
};

export type SignalAspect = 'red' | 'amber' | 'green';

export interface SignalStage {
  readonly kind: 'vehicle' | 'pedestrian';
  /** Index into the phase list; `-1` for the pedestrian stage. */
  readonly phase: number;
  readonly startS: number;
  /** End of green — amber runs from here. */
  readonly greenEndS: number;
  /** End of amber — the intergreen runs from here to `endS`. */
  readonly amberEndS: number;
  readonly endS: number;
}

export interface SignalTiming {
  readonly stages: readonly SignalStage[];
  readonly cycleSeconds: number;
}

/**
 * Lay the stages out around one cycle.
 *
 * Stages are back to back and every one ends with an intergreen, so the cycle
 * length is `Σ(green + amber + allRed)` and there is never a moment when two
 * conflicting movements are both green. The pedestrian stage is exclusive: it
 * is its own stage, not an overlap, which is the only phasing that is safe
 * without modelling turning conflicts.
 */
export const signalTiming = (phaseCount: number, scheme: SignalScheme): SignalTiming => {
  const stages: SignalStage[] = [];
  let cursor = 0;
  const push = (kind: 'vehicle' | 'pedestrian', phase: number, green: number) => {
    const greenEndS = cursor + green;
    const amberEndS = greenEndS + scheme.amberSeconds;
    const endS = amberEndS + scheme.allRedSeconds;
    stages.push({ kind, phase, startS: cursor, greenEndS, amberEndS, endS });
    cursor = endS;
  };
  const phases = Math.max(0, Math.floor(phaseCount));
  for (let phase = 0; phase < phases; phase += 1) push('vehicle', phase, scheme.greenSeconds);
  if (scheme.pedestrian && phases > 0) push('pedestrian', -1, scheme.pedestrianSeconds);
  return { stages, cycleSeconds: cursor };
};

/** Wrap a time into `[0, cycle)`; `0` for a degenerate cycle. */
const cyclePosition = (time: number, cycleSeconds: number): number => {
  if (!(cycleSeconds > 0) || !Number.isFinite(time)) return 0;
  const wrapped = time % cycleSeconds;
  return wrapped < 0 ? wrapped + cycleSeconds : wrapped;
};

/** What one vehicle phase is showing at `time` seconds into the plan. */
export const aspectAt = (timing: SignalTiming, phase: number, time: number): SignalAspect => {
  const at = cyclePosition(time, timing.cycleSeconds);
  for (const stage of timing.stages) {
    if (stage.kind !== 'vehicle' || stage.phase !== phase) continue;
    if (at < stage.startS || at >= stage.endS) continue;
    if (at < stage.greenEndS) return 'green';
    if (at < stage.amberEndS) return 'amber';
    return 'red';
  }
  return 'red';
};

/** Pedestrians walk only during their own stage's green. */
export const pedestrianWalkAt = (timing: SignalTiming, time: number): boolean => {
  const at = cyclePosition(time, timing.cycleSeconds);
  for (const stage of timing.stages) {
    if (stage.kind !== 'pedestrian') continue;
    if (at >= stage.startS && at < stage.greenEndS) return true;
  }
  return false;
};

// ---------------------------------------------------------------------------
// Placement
// ---------------------------------------------------------------------------

/** Distance from the stop line back to the pole, along the approach. */
const HEAD_SETBACK = 1.6;
/** Lateral clearance from the paved edge to the pole centre. */
const POLE_CLEARANCE = 0.9;
/** Matches `junctions.ts`, where the stop bar itself is drawn. */
const STOP_LINE_SETBACK = 0.8;

export interface SignalApproach {
  readonly edgeId: string;
  readonly atStart: boolean;
  readonly phase: number;
  /** Arc length along the edge — measured from the edge's own start. */
  readonly stopS: number;
  /** Arc length the pole stands at, upstream of the stop line. */
  readonly poleS: number;
  /** Signed lateral of the near-side pole. */
  readonly lateral: number;
  /** `+1` = the head looks along the frame tangent; `-1` = against it. */
  readonly facing: 1 | -1;
  readonly halfWidth: number;
}

export interface JunctionSignalPlan {
  readonly nodeId: string;
  readonly x: number;
  readonly z: number;
  readonly approaches: readonly SignalApproach[];
  readonly timing: SignalTiming;
}

/** Does this junction get signals under `scheme`? */
export const isSignalised = (plan: JunctionPlan, scheme: SignalScheme): boolean => {
  if (!scheme.enabled) return false;
  if (plan.kind === 'roundabout') return false;
  if (plan.arms.length < scheme.minDegree) return false;
  return plan.arms.some((arm) => arm.profile.priority >= scheme.minPriority);
};

/**
 * Signal plans for every qualifying junction.
 *
 * `edgeLength` is looked up rather than passed in a parallel array so that a
 * caller cannot desynchronise the two. Approaches whose stop line would fall
 * off the end of a very short edge are dropped: a head floating past the far
 * junction is worse than a missing one.
 */
export const planTrafficSignals = (
  plans: readonly JunctionPlan[],
  scheme: SignalScheme,
  edgeLength: (edgeId: string) => number | undefined,
  budget: FurnitureBudget,
): JunctionSignalPlan[] => {
  const out: JunctionSignalPlan[] = [];
  for (const plan of plans) {
    if (!isSignalised(plan, scheme)) continue;
    const phases = signalPhases(
      plan.arms.map((arm) => ({
        edgeId: arm.edgeId,
        heading: arm.heading,
        priority: arm.profile.priority,
      })),
    );
    const phaseOfArm = new Map<number, number>();
    phases.forEach((group, phase) => group.forEach((armIndex) => phaseOfArm.set(armIndex, phase)));

    const allowed = budget.take('heads', plan.arms.length, `signal heads at ${plan.nodeId}`);
    const approaches: SignalApproach[] = [];
    for (let index = 0; index < plan.arms.length && approaches.length < allowed; index += 1) {
      const arm = plan.arms[index];
      const length = edgeLength(arm.edgeId);
      if (length === undefined) continue;
      const fromNode = arm.trim + STOP_LINE_SETBACK;
      const poleFromNode = fromNode + HEAD_SETBACK;
      if (poleFromNode >= length) continue;
      // `atStart` means the edge's frames point away from this node, so the
      // approach runs against the tangent and the driver's right is -lateral.
      const nearSide: -1 | 1 = arm.atStart
        ? (scheme.driveOnRight ? -1 : 1)
        : (scheme.driveOnRight ? 1 : -1);
      approaches.push({
        edgeId: arm.edgeId,
        atStart: arm.atStart,
        phase: phaseOfArm.get(index) ?? 0,
        stopS: arm.atStart ? fromNode : length - fromNode,
        poleS: arm.atStart ? poleFromNode : length - poleFromNode,
        lateral: nearSide * (arm.profile.surfaceHalfWidth + POLE_CLEARANCE),
        facing: arm.atStart ? 1 : -1,
        halfWidth: arm.profile.surfaceHalfWidth,
      });
    }
    if (approaches.length === 0) continue;
    out.push({
      nodeId: plan.nodeId,
      x: plan.x,
      z: plan.z,
      approaches,
      timing: signalTiming(phases.length, scheme),
    });
  }
  return out;
};

export interface PedestrianHead {
  readonly edgeId: string;
  readonly s: number;
  readonly lateral: number;
  /** Which flank of the road it stands on; it looks toward `-side`. */
  readonly side: -1 | 1;
}

/**
 * Pedestrian heads for one junction, on whichever flanks actually have a paved
 * area to stand on.
 *
 * `pavedSides` is supplied by the caller because whether a footway exists is a
 * property of the *road's* furniture, not of the signal scheme — and a
 * pedestrian head planted in a grass verge is a defect, not a feature.
 */
export const planPedestrianHeads = (
  plan: JunctionSignalPlan,
  pavedSides: (edgeId: string) => readonly (-1 | 1)[],
  budget: FurnitureBudget,
): PedestrianHead[] => {
  const out: PedestrianHead[] = [];
  for (const approach of plan.approaches) {
    const sides = pavedSides(approach.edgeId);
    const allowed = budget.take('heads', sides.length, `pedestrian heads on ${approach.edgeId}`);
    for (let index = 0; index < allowed; index += 1) {
      const side = sides[index];
      out.push({
        edgeId: approach.edgeId,
        s: approach.stopS,
        lateral: side * (approach.halfWidth + POLE_CLEARANCE),
        side,
      });
    }
  }
  return out;
};
