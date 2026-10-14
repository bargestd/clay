/**
 * Per-section marking styles: a road's paint is a **list of spans**, not one
 * value.
 *
 * The author selects two nodes on a road and sets a style for what lies between
 * them. That is stored as `{ fromNode, toNode, style }` against the entity, with
 * `data.markingStyle` filling everything no span claims. Three coordinate
 * systems meet in this file and keeping them straight is the whole job:
 *
 * ```
 *   node index      what the author clicks       0 … controlPoints-1
 *        │          (a control point)
 *        ▼  controlPointStations()  — roadPath.ts owns this conversion
 *   parent arc s    the authored road            0 … road length
 *        │  edgeStyleWindows(baseS, length)
 *        ▼
 *   edge-local s    one graph edge, after a      0 … drawn length
 *                   junction split and trim
 * ```
 *
 * The last step is why spans survive the network: a road that Ts into another is
 * cut into two edges, each re-based to `s = 0` (see `trimFrames`), and each edge
 * is then trimmed again for its junction pad. A span the author drew across that
 * junction has to come out as two windows, one per edge, each clipped exactly —
 * including when it ends **mid-edge**, which is the normal case, since a node
 * boundary has no reason to coincide with a junction.
 *
 * ## Resolution rules
 *
 * Resolution happens at *segment* granularity (the gap between consecutive
 * nodes), which makes every awkward case fall out arithmetically instead of
 * needing interval surgery:
 *
 * - **reversed endpoints** are sorted, so `(5, 2)` is the same span as `(2, 5)`;
 * - **overlapping spans** resolve last-wins, matching what "I just painted this
 *   section" means to the author;
 * - a **zero-length** span (`from === to`, or both ends off the same node after
 *   clamping) covers no segment and is dropped rather than painting a hairline;
 * - anything not covered gets the road's default style, on **both** sides.
 *
 * Pure data: no store, no Three.js.
 */
import type { MarkingStyle } from './markingStyles';
import { isMarkingStyle } from './markingStyles';

export interface MarkingSpan {
  /** Control-point index where the section starts. */
  readonly fromNode: number;
  readonly toNode: number;
  readonly style: MarkingStyle;
}

export const DEFAULT_MARKING_STYLE: MarkingStyle = 'default';

/** The road-wide style that fills everything no span claims. */
export const readDefaultMarkingStyle = (data: Readonly<Record<string, unknown>>): MarkingStyle =>
  isMarkingStyle(data.markingStyle) ? data.markingStyle : DEFAULT_MARKING_STYLE;

/**
 * Read authored spans off an entity payload, dropping anything malformed.
 *
 * Tolerant by design: this data round-trips through a saved world document, and
 * a project written by an older build (or hand-edited) must open rather than
 * throw. Validation of *ranges* is {@link normalizeSpans}'s job — this only
 * establishes the shape.
 */
export const readMarkingSpans = (data: Readonly<Record<string, unknown>>): MarkingSpan[] => {
  if (!Array.isArray(data.markingSpans)) return [];
  const out: MarkingSpan[] = [];
  for (const raw of data.markingSpans as unknown[]) {
    if (typeof raw !== 'object' || raw === null) continue;
    const record = raw as Record<string, unknown>;
    const from = record.fromNode;
    const to = record.toNode;
    if (typeof from !== 'number' || typeof to !== 'number') continue;
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    if (!isMarkingStyle(record.style)) continue;
    out.push({ fromNode: from, toNode: to, style: record.style });
  }
  return out;
};

/**
 * Clamp spans into `[0, nodeCount - 1]`, order their endpoints, and drop the
 * ones that end up covering nothing. Input order is preserved, because
 * {@link resolveSpanCoverage} resolves overlaps by it.
 */
export const normalizeSpans = (
  spans: readonly MarkingSpan[],
  nodeCount: number,
): MarkingSpan[] => {
  if (nodeCount < 2) return [];
  const last = nodeCount - 1;
  const out: MarkingSpan[] = [];
  for (const span of spans) {
    const a = Math.max(0, Math.min(last, Math.round(span.fromNode)));
    const b = Math.max(0, Math.min(last, Math.round(span.toNode)));
    const from = Math.min(a, b);
    const to = Math.max(a, b);
    if (from === to) continue;
    out.push({ fromNode: from, toNode: to, style: span.style });
  }
  return out;
};

/**
 * Flatten authored spans into a gapless, non-overlapping run list covering every
 * segment of the road, in node order.
 *
 * Adjacent runs of the same style are merged, so a road with no spans is one run
 * and a span painted over the default at both ends is three — which is exactly
 * how many windows the mesh builder then has to clip.
 */
export const resolveSpanCoverage = (
  spans: readonly MarkingSpan[],
  defaultStyle: MarkingStyle,
  nodeCount: number,
): MarkingSpan[] => {
  const segments = nodeCount - 1;
  if (segments < 1) return [];
  const styles: MarkingStyle[] = new Array(segments).fill(defaultStyle);
  // Later spans overwrite earlier ones; that is the "last paint wins" rule.
  for (const span of normalizeSpans(spans, nodeCount)) {
    for (let segment = span.fromNode; segment < span.toNode; segment += 1) styles[segment] = span.style;
  }
  const out: MarkingSpan[] = [];
  let runStart = 0;
  for (let segment = 1; segment <= segments; segment += 1) {
    if (segment < segments && styles[segment] === styles[runStart]) continue;
    out.push({ fromNode: runStart, toNode: segment, style: styles[runStart] });
    runStart = segment;
  }
  return out;
};

/** A styled stretch in arc length rather than node indices. */
export interface StyleWindow {
  readonly fromS: number;
  readonly toS: number;
  readonly style: MarkingStyle;
}

/** Windows shorter than this are not worth a draw; they are also below the
 *  drape step, so they would emit a degenerate strip. */
const MIN_WINDOW = 1e-3;

/**
 * Resolved runs → arc-length windows on the **authored** road, using the station
 * of each control point (`controlPointStations`).
 *
 * `stations` is the sole source of the node→length mapping, so a closed road
 * (whose station list carries an extra wrap entry) needs no special case here.
 */
export const roadStyleWindows = (
  spans: readonly MarkingSpan[],
  defaultStyle: MarkingStyle,
  stations: readonly number[],
): StyleWindow[] => {
  if (stations.length < 2) return [];
  const out: StyleWindow[] = [];
  for (const run of resolveSpanCoverage(spans, defaultStyle, stations.length)) {
    const fromS = stations[run.fromNode];
    const toS = stations[run.toNode];
    if (toS - fromS <= MIN_WINDOW) continue;
    out.push({ fromS, toS, style: run.style });
  }
  return out;
};

/**
 * Clip parent-road windows onto one edge and re-base them to the edge's own
 * `s = 0`.
 *
 * `baseS` is where the drawn frames start in the parent road's arc length — the
 * edge's split offset plus whatever its junction pad trimmed off the head — and
 * `length` is how much of it is actually drawn. A window that starts before the
 * edge or runs past its end is truncated, not dropped: that is the mid-edge
 * boundary case, and it has to be exact or the paint changes style at the wrong
 * place.
 *
 * An empty `windows` (a road with nothing authored) yields one default-style
 * window covering the edge, so callers never need a null branch.
 */
export const edgeStyleWindows = (
  windows: readonly StyleWindow[],
  baseS: number,
  length: number,
  defaultStyle: MarkingStyle = DEFAULT_MARKING_STYLE,
): StyleWindow[] => {
  if (!(length > MIN_WINDOW)) return [];
  if (windows.length === 0) return [{ fromS: 0, toS: length, style: defaultStyle }];
  const out: StyleWindow[] = [];
  for (const window of windows) {
    const fromS = Math.max(0, window.fromS - baseS);
    const toS = Math.min(length, window.toS - baseS);
    if (toS - fromS <= MIN_WINDOW) continue;
    out.push({ fromS, toS, style: window.style });
  }
  return out;
};
