/**
 * Marking **styles**: how a stretch of carriageway is painted, layered on top of
 * the lane-derived lines rather than replacing them.
 *
 * `roadClasses.markingLayout` answers "what lines does this many lanes of this
 * class need"; a style answers "and how is this particular stretch treated" —
 * broken or solid, or given over to a painted no-go area. The two compose:
 *
 * | style     | lane dividers        | centre                    | adds            |
 * |-----------|----------------------|---------------------------|-----------------|
 * | `default` | as the class says    | as the class says         | —               |
 * | `solid`   | solid                | solid                     | —               |
 * | `hatched` | unchanged            | replaced by the wedge kerb| diagonal stripes|
 * | `chevron` | unchanged            | replaced by the wedge kerb| chevrons        |
 *
 * Composition is the point: a six-lane road set to `solid` gets five solid
 * lines, not a two-lane texture, and a hatched section of the same road keeps
 * its four outer lane dividers and its edge lines while the middle becomes a
 * painted island. Every offset below is derived from the profile, so nothing
 * here can disagree with the lane count.
 *
 * ## Where a wedge sits and how wide it is
 *
 * The hatched/chevron area is centred on the carriageway centreline — which is
 * the direction split, because the carriageway is built symmetric about the
 * authored route — and is as wide as the median plus one lane, capped so it can
 * never swallow the running lanes on a narrow road. That makes it grow with the
 * road instead of being a fixed 3 m stripe that looks right on one class only.
 *
 * Pure geometry in (lateral offset, arc length) space plus one emitter; no
 * store, no React.
 */
import type { PathFrame } from './roadPath';
import { frameAt, pathLength } from './roadPath';
import { ROAD_CLASSES, markingLayout } from '../roadClasses';
import type { RoadMarking, RoadProfile } from '../roadClasses';
import { MeshBuilder, linearRgb } from './meshBuilder';
import type { GroundHeightSampler } from '../groundDrape';

export const MARKING_STYLES = ['default', 'solid', 'hatched', 'chevron'] as const;

export type MarkingStyle = (typeof MARKING_STYLES)[number];

export const MARKING_STYLE_LABELS: Readonly<Record<MarkingStyle, string>> = {
  default: 'Lane default',
  solid: 'Solid lines',
  hatched: 'Diagonal hatch',
  chevron: 'Chevrons',
};

export const isMarkingStyle = (value: unknown): value is MarkingStyle =>
  typeof value === 'string' && (MARKING_STYLES as readonly string[]).includes(value);

/** Bounding line either side of a painted area. */
const WEDGE_EDGE_WIDTH = 0.15;
/** Painted stripe thickness, measured perpendicular to the stripe. */
const HATCH_STRIPE_WIDTH = 0.35;
const CHEVRON_STRIPE_WIDTH = 0.45;
/** Along-road spacing between successive glyphs. */
const HATCH_PITCH = 2.4;
const CHEVRON_PITCH = 5;

/**
 * Half-width of the painted wedge for `hatched` / `chevron`.
 *
 * `medianWidth / 2` puts the wedge over the median when there is one (a hatched
 * divider is exactly what replaces a median at a merge), and the lane term makes
 * it a lane wide on a road that has no median. The `laneSpan * 0.5` cap is what
 * stops a single-lane road painting itself out of existence.
 */
export const wedgeHalfWidth = (profile: RoadProfile): number =>
  profile.medianWidth / 2 + Math.min(profile.laneWidth, profile.laneSpan * 0.5) / 2;

/**
 * The lines a stretch carries, given its style.
 *
 * Note what is *not* rebuilt: offsets, widths and colours all come from
 * {@link markingLayout}, so a style can never move a line off its lane
 * boundary — it can only change how that line is drawn, or hand the centre of
 * the road over to a painted area.
 */
export const styledMarkingLayout = (profile: RoadProfile, style: MarkingStyle): RoadMarking[] => {
  const base = markingLayout(profile);
  if (style === 'default') return base;
  if (style === 'solid') {
    // Edge and median lines are already continuous; only the broken ones change,
    // and mapping (rather than rebuilding) keeps every offset exactly where the
    // lane layout put it.
    return base.map((marking) => (marking.dash === null ? marking : { ...marking, dash: null }));
  }
  const spec = ROAD_CLASSES[profile.classId];
  const kept = base.filter((marking) => marking.role !== 'centre' && marking.role !== 'median');
  if (!profile.marked) return kept;
  const half = wedgeHalfWidth(profile);
  // The wedge's own kerb lines stand in for the centre line it displaces.
  kept.push(
    { offset: -half, width: WEDGE_EDGE_WIDTH, color: spec.centreColor, role: 'centre', dash: null },
    { offset: half, width: WEDGE_EDGE_WIDTH, color: spec.centreColor, role: 'centre', dash: null },
  );
  return kept;
};

/**
 * A repeated painted glyph filling a lateral band — the interior of a hatched or
 * chevron area. Offsets are lateral, exactly like {@link RoadMarking}.
 */
export interface PaintedArea {
  readonly kind: 'hatch' | 'chevron';
  readonly from: number;
  readonly to: number;
  readonly color: string;
  /** Stripe thickness, perpendicular to the stripe itself. */
  readonly stripeWidth: number;
  /** Along-road distance between glyphs. */
  readonly pitch: number;
}

/** The painted areas a style adds. Empty for the line-only styles. */
export const paintedAreas = (profile: RoadProfile, style: MarkingStyle): PaintedArea[] => {
  if (!profile.marked) return [];
  if (style !== 'hatched' && style !== 'chevron') return [];
  const half = wedgeHalfWidth(profile);
  if (!(half > 0.2)) return [];
  const color = ROAD_CLASSES[profile.classId].markingColor;
  return [
    {
      kind: style === 'hatched' ? 'hatch' : 'chevron',
      from: -half,
      to: half,
      color,
      stripeWidth: style === 'hatched' ? HATCH_STRIPE_WIDTH : CHEVRON_STRIPE_WIDTH,
      pitch: style === 'hatched' ? HATCH_PITCH : CHEVRON_PITCH,
    },
  ];
};

/** A straight run in (lateral, arc length) space — one arm of a glyph. */
interface Stroke {
  readonly fromLateral: number;
  readonly fromS: number;
  readonly toLateral: number;
  readonly toS: number;
}

/**
 * The strokes of one glyph starting at arc length `s`.
 *
 * Both glyphs are laid out at 45°, so their along-road run is derived from their
 * lateral span and they stay geometrically consistent as the wedge widens with
 * the road. A chevron is two mirrored arms meeting at an apex on the centreline;
 * a hatch is one bar crossing the whole band.
 */
export const glyphStrokes = (area: PaintedArea, s: number): Stroke[] => {
  const span = area.to - area.from;
  if (area.kind === 'hatch') {
    return [{ fromLateral: area.from, fromS: s, toLateral: area.to, toS: s + span }];
  }
  const apex = s + span / 2;
  const mid = (area.from + area.to) / 2;
  return [
    { fromLateral: area.from, fromS: s, toLateral: mid, toS: apex },
    { fromLateral: area.to, fromS: s, toLateral: mid, toS: apex },
  ];
};

/**
 * Paint an area's glyphs along `frames`.
 *
 * A glyph is emitted only when it fits **entirely** inside the run: a hatch bar
 * clipped by the end of a section reads as a chipped triangle, and the section
 * boundary is exactly where the author is looking. The leftover slack is split
 * so the pattern sits centred in its section rather than crowding one end.
 */
export const emitPaintedArea = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  area: PaintedArea,
  ground: GroundHeightSampler,
  lift: number,
  step: number,
): void => {
  if (frames.length < 2) return;
  const total = pathLength(frames);
  const glyphRun = area.kind === 'hatch' ? area.to - area.from : (area.to - area.from) / 2;
  if (!(glyphRun > 0) || !(area.pitch > 0)) return;
  const count = Math.floor((total - glyphRun) / area.pitch) + 1;
  if (count < 1) return;
  const margin = (total - glyphRun - (count - 1) * area.pitch) / 2;
  const rgb = linearRgb(area.color);
  for (let index = 0; index < count; index += 1) {
    for (const stroke of glyphStrokes(area, margin + index * area.pitch)) {
      emitStroke(builder, frames, stroke, area.stripeWidth, rgb, ground, lift, step, total);
    }
  }
};

/**
 * One stroke as a quad strip.
 *
 * Subdivided along its own length rather than emitted as a single quad: a stroke
 * is metres long, and both the road's curvature and the ground under it change
 * over that distance. The two rails are offset **perpendicular to the stroke**
 * in (lateral, arc length) space, so a 45° bar is its stated width rather than
 * its width divided by cos 45°.
 */
const emitStroke = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  stroke: Stroke,
  width: number,
  rgb: readonly [number, number, number],
  ground: GroundHeightSampler,
  lift: number,
  step: number,
  total: number,
): void => {
  const dLateral = stroke.toLateral - stroke.fromLateral;
  const dS = stroke.toS - stroke.fromS;
  const length = Math.hypot(dLateral, dS);
  if (!(length > 1e-6)) return;
  const half = width / 2;
  const perpLateral = (-dS / length) * half;
  const perpS = (dLateral / length) * half;
  const divisions = Math.max(1, Math.ceil(length / Math.max(0.25, step)));
  let prevLow = -1;
  let prevHigh = -1;
  for (let index = 0; index <= divisions; index += 1) {
    const t = index / divisions;
    const lateral = stroke.fromLateral + dLateral * t;
    const s = stroke.fromS + dS * t;
    const low = railVertex(builder, frames, lateral - perpLateral, s - perpS, rgb, ground, lift, total);
    const high = railVertex(builder, frames, lateral + perpLateral, s + perpS, rgb, ground, lift, total);
    if (prevLow >= 0) builder.pushQuad(prevLow, prevHigh, high, low);
    prevLow = low;
    prevHigh = high;
  }
};

const railVertex = (
  builder: MeshBuilder,
  frames: readonly PathFrame[],
  lateral: number,
  s: number,
  rgb: readonly [number, number, number],
  ground: GroundHeightSampler,
  lift: number,
  total: number,
): number => {
  const frame = frameAt(frames, Math.min(total, Math.max(0, s)));
  const x = frame.x + frame.nx * lateral;
  const z = frame.z + frame.nz * lateral;
  return builder.pushVertex(x, ground(x, z) + lift, z, rgb);
};
