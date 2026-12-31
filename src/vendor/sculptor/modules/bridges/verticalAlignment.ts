/**
 * The deck's **vertical alignment** — the one thing about a bridge that is not
 * draped.
 *
 * Roads obey the project's placement-versus-grounding rule literally: the route
 * is XZ, the height comes from the drawn ground (`roads/groundDrape.ts`). A
 * bridge is the deliberate exception — its whole purpose is to *leave* the
 * ground — so it needs its own height function. The rule still applies at both
 * ends: an abutment stands on the drawn surface, and every pier's foot is
 * sampled from the same drape the roads use. Only the deck between them is free.
 *
 * Two alignments cover every case here:
 *
 *  - **level** — a span across a gap. The deck is a straight grade between two
 *    abutment heights (usually equal), which is what a bridge over a valley,
 *    a river or a ravine actually looks like.
 *  - **hump** — an overpass. The deck starts *on* the ground, rises over
 *    whatever it crosses, and comes back down. This is what makes a
 *    grade-separated crossing read correctly without the roads module having to
 *    know about it: the approach embankment hides the draped road underneath it,
 *    and the road reappears at grade beyond the abutment.
 *
 * The hump uses a smoothstep, not a straight ramp with a rounded top. Two
 * reasons, both visible: the deck leaves the abutment **tangent to the ground**
 * (a linear ramp puts a kink at the abutment that reads as a step), and the
 * grade is continuous throughout, so the piers step evenly instead of jumping.
 * The cost is a peak grade 1.5× the average, which is exactly what
 * {@link approachRunFor} solves for.
 */

/** Hermite smoothstep. Zero slope at both ends, peak slope 1.5 at the middle. */
export const smoothstep = (t: number): number => {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return clamped * clamped * (3 - 2 * clamped);
};

/**
 * Peak-to-average grade ratio of {@link smoothstep}: `d/dt [t²(3−2t)] = 6t(1−t)`
 * maxes at `t = 0.5`, giving `1.5`. Pinned as a named constant because
 * {@link approachRunFor} and the alignment's own grade check must agree.
 */
export const SMOOTHSTEP_PEAK_SLOPE = 1.5;

/**
 * Along-deck run needed to gain `rise` without exceeding `maxGrade`.
 *
 * This is the number an overpass is sized by: pick a clearance, get a length.
 * Sizing the bridge from the length and then discovering the grade is 14% is
 * the wrong way round.
 */
export const approachRunFor = (rise: number, maxGrade: number): number =>
  maxGrade > 0 ? (SMOOTHSTEP_PEAK_SLOPE * Math.abs(rise)) / maxGrade : 0;

export type AlignmentMode = 'level' | 'hump';

export interface AlignmentOptions {
  readonly mode: AlignmentMode;
  readonly length: number;
  /** Drawn-ground height at a station along the deck. */
  readonly groundAt: (s: number) => number;
  /** Deck height at the crest, absolute world Y. */
  readonly crestY: number;
  /** Station of the crest. Defaults to midspan. */
  readonly crestS?: number;
  /** How far the abutment deck sits above the ground it lands on. */
  readonly abutmentRise?: number;
}

export interface DeckAlignment {
  readonly mode: AlignmentMode;
  readonly length: number;
  readonly heightAt: (s: number) => number;
  readonly startY: number;
  readonly crestY: number;
  readonly crestS: number;
  readonly endY: number;
  /** Steepest |dY/ds| anywhere on the deck, measured not assumed. */
  readonly maxGrade: number;
}

/** Deck lift at an abutment: enough to clear its own bearing shelf. */
const DEFAULT_ABUTMENT_RISE = 0.35;
/** Stations used for the measured grade readout. */
const GRADE_SAMPLES = 120;

/**
 * Build the deck's height function.
 *
 * The returned `heightAt` is a closure over three numbers, so calling it per
 * vertex (a long deck is a few thousand) costs nothing — unlike a version that
 * resampled the ground each time.
 */
export const planAlignment = (options: AlignmentOptions): DeckAlignment => {
  const length = Math.max(1e-3, options.length);
  const abutmentRise = options.abutmentRise ?? DEFAULT_ABUTMENT_RISE;
  const crestS = Math.min(length, Math.max(0, options.crestS ?? length / 2));

  let heightAt: (s: number) => number;
  let startY: number;
  let endY: number;
  const crestY = options.crestY;

  if (options.mode === 'level') {
    // A level deck's ends *are* its abutments: it does not come down to the
    // ground, it lands on whatever the ground is at the ends. Taking the higher
    // of (requested crest, ground + rise) keeps the deck out of a bank that
    // happens to be above the requested height.
    startY = Math.max(crestY, options.groundAt(0) + abutmentRise);
    endY = Math.max(crestY, options.groundAt(length) + abutmentRise);
    const slope = (endY - startY) / length;
    heightAt = (s: number) => startY + slope * Math.min(length, Math.max(0, s));
  } else {
    startY = options.groundAt(0) + abutmentRise;
    endY = options.groundAt(length) + abutmentRise;
    const top = Math.max(crestY, Math.max(startY, endY));
    const upRun = Math.max(1e-3, crestS);
    const downRun = Math.max(1e-3, length - crestS);
    heightAt = (s: number) => {
      const station = Math.min(length, Math.max(0, s));
      if (station <= crestS) return startY + (top - startY) * smoothstep(station / upRun);
      return endY + (top - endY) * smoothstep((length - station) / downRun);
    };
  }

  let maxGrade = 0;
  const step = length / GRADE_SAMPLES;
  for (let index = 0; index < GRADE_SAMPLES; index += 1) {
    const grade = Math.abs(heightAt((index + 1) * step) - heightAt(index * step)) / step;
    if (grade > maxGrade) maxGrade = grade;
  }

  return {
    mode: options.mode,
    length,
    heightAt,
    startY,
    crestY: heightAt(crestS),
    crestS,
    endY,
    maxGrade,
  };
};
