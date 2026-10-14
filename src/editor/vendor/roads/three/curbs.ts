/**
 * Kerbs: a real cross-section, extruded along the road and draped like
 * everything else.
 *
 * A kerb drawn as a flat grey stripe next to the tarmac reads as paint. What
 * makes it read as a kerb is the **face** — the vertical step traffic would clip
 * — and the **gutter**, the dished channel in the carriageway that the face
 * rises out of. Both are in the profile below, so the whole thing is one
 * extruded section rather than a decal:
 *
 * ```
 *                      topWidth
 *                     ├────────┤
 *      carriageway              ┌────────┐  ← kerb top (reveal above the road)
 *   ──────────────╲            │        └──── paved area (backDrop lower)
 *                  ╲___________│
 *                  ├───────────┤ face
 *                   gutterWidth
 * ```
 *
 * ## Where the section stands
 *
 * Height comes from the **drape** — `groundDrape.ts`'s sampler over the drawn
 * triangulation — never from the analytic field. One datum is taken per
 * station, **at the kerb line**, and the whole section is built as offsets from
 * it. That is deliberate and it is the one approximation here, stated the same
 * way `groundDrape.ts` states its own:
 *
 * > A real kerb is a poured line, not a terrain-following ribbon. Sampling the
 * > ground independently at the gutter and at the back of the kerb would let a
 * > 0.5 m-wide section pick up two heights and shear — the kerb top would ripple
 * > over every fold the drape lattice has. So the section is rigid across its
 * > width and follows the ground *along* the road, which is what a kerb does.
 *
 * The paved area behind it is wider than a kerb and cannot be rigid in the same
 * way; `pavedAreas.ts` handles that separately.
 *
 * Pure geometry: the profile is plain arithmetic and the emitter only appends to
 * a {@link MeshBuilder}. No store, no React.
 */
import type { MeshBuilder } from './meshBuilder';
import { linearRgb } from './meshBuilder';

export interface CurbSpec {
  /** Dished channel carved out of the carriageway, in front of the face. */
  readonly gutterWidth: number;
  /** How far the channel dips below the carriageway at the kerb toe. */
  readonly gutterDrop: number;
  /** Kerb upstand: face height above the carriageway. */
  readonly reveal: number;
  /** Flat top of the kerb unit. */
  readonly topWidth: number;
  /** How far the paved area sits below the kerb top. */
  readonly backDrop: number;
  readonly color: string;
}

/**
 * A standard half-battered kerb: 125 mm upstand on a 150 mm unit.
 *
 * These are the real dimensions (the editor's world units are metres
 * everywhere), and they matter visually: a 0.3 m "kerb" would read as a wall
 * from the air, a 0.05 m one would not read at all.
 */
export const DEFAULT_CURB: CurbSpec = {
  gutterWidth: 0.35,
  gutterDrop: 0.025,
  reveal: 0.13,
  topWidth: 0.15,
  backDrop: 0.02,
  color: '#a9a69f',
};

/**
 * One point of the cross-section.
 *
 * `out` is lateral distance measured **outward** from the kerb line — negative
 * is into the carriageway — and `up` is height above the carriageway surface at
 * that kerb line. Direction-free: a kerb on either flank of the road, or on a
 * median facing inward, is the same five points with a different sign applied
 * by the caller.
 */
export interface CurbProfilePoint {
  readonly out: number;
  readonly up: number;
}

/**
 * The five points, gutter first.
 *
 * Points 2 and 3 share an `out` — that pair *is* the vertical face, and it is
 * the reason the section cannot be simplified to a ramp.
 */
export const curbProfile = (spec: CurbSpec = DEFAULT_CURB): CurbProfilePoint[] => [
  { out: -spec.gutterWidth, up: 0 },
  { out: 0, up: -spec.gutterDrop },
  { out: 0, up: spec.reveal },
  { out: spec.topWidth, up: spec.reveal },
  { out: spec.topWidth, up: spec.reveal - spec.backDrop },
];

/** Height of the paved area behind the kerb, relative to the carriageway. */
export const pavedTopHeight = (spec: CurbSpec = DEFAULT_CURB): number =>
  spec.reveal - spec.backDrop;

/**
 * One resolved cross-section of a kerbed, paved band.
 *
 * Everything the emitters need, already in world terms — which is what keeps
 * them free of both the network and the drape. `kerbLateral` is a *signed*
 * offset from the road centreline, so a bus bay simply moves it outward at the
 * stations it covers and every consumer follows without knowing why.
 */
export interface BandStation {
  readonly s: number;
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  /** Signed lateral offset of the kerb line from the road centreline. */
  readonly kerbLateral: number;
  /** Carriageway height at the kerb line, lift already applied. */
  readonly datumY: number;
  /** Height of the paved surface at the band's inner (kerb) edge. */
  readonly innerY: number;
  /** Height of the paved surface at the band's outer edge. */
  readonly outerY: number;
  /** Paved width behind the kerb at this station; 0 for a bare kerb. */
  readonly pavedWidth: number;
}

/** World XZ of a lateral offset at a station. `+1` outward, `-1` inward. */
export const stationPoint = (
  station: BandStation,
  outward: 1 | -1,
  out: number,
): { x: number; z: number } => {
  const lateral = station.kerbLateral + outward * out;
  return { x: station.x + station.nx * lateral, z: station.z + station.nz * lateral };
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The station at arc length `s`, interpolated between the sampled ones.
 *
 * Paving blocks are laid on their own pitch, which has no reason to line up
 * with the drape's sampling step, so their corners land between stations. Same
 * binary search as `roadPath.frameAt`, over the same arc-length ordering.
 */
export const stationAt = (stations: readonly BandStation[], s: number): BandStation => {
  const count = stations.length;
  if (count === 0) throw new Error('stationAt: empty band');
  if (count === 1 || s <= stations[0].s) return stations[0];
  const last = stations[count - 1];
  if (s >= last.s) return last;
  let lo = 0;
  let hi = count - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (stations[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = stations[lo];
  const b = stations[hi];
  const span = b.s - a.s;
  const t = span > 1e-9 ? (s - a.s) / span : 0;
  return {
    s,
    x: lerp(a.x, b.x, t),
    z: lerp(a.z, b.z, t),
    nx: lerp(a.nx, b.nx, t),
    nz: lerp(a.nz, b.nz, t),
    kerbLateral: lerp(a.kerbLateral, b.kerbLateral, t),
    datumY: lerp(a.datumY, b.datumY, t),
    innerY: lerp(a.innerY, b.innerY, t),
    outerY: lerp(a.outerY, b.outerY, t),
    pavedWidth: lerp(a.pavedWidth, b.pavedWidth, t),
  };
};

/**
 * Height of the paved surface `t` metres out from the kerb.
 *
 * The band is a ruled surface between two rails: the inner one is rigid with
 * the kerb, the outer one is allowed to climb so the footway never sinks into a
 * rising bank. Linear across, so a block's four corners agree with the base
 * strip they sit on. See `pavedAreas.ts` for why the outer rail exists.
 */
export const pavedHeightAt = (station: BandStation, t: number): number => {
  if (!(station.pavedWidth > 1e-6)) return station.innerY;
  const clamped = Math.min(1, Math.max(0, t / station.pavedWidth));
  return lerp(station.innerY, station.outerY, clamped);
};

/** A point on the paved surface, `t` metres out from the back of the kerb. */
export const bandPointAt = (
  station: BandStation,
  outward: 1 | -1,
  topWidth: number,
  t: number,
): { x: number; y: number; z: number } => {
  const { x, z } = stationPoint(station, outward, topWidth + t);
  return { x, y: pavedHeightAt(station, t), z };
};

/**
 * Extrude an arbitrary cross-section along `stations`.
 *
 * One quad per profile segment per station pair. Every vertex is a rigid offset
 * from that station's own datum, so the section stays a clean line across its
 * width while still following the ground along its length.
 *
 * Shared rather than written once per user: a kerb and a hedge are the same
 * sweep with different points, and the winding rule below is the part that is
 * easy to get wrong twice.
 */
export const emitProfileStrip = (
  builder: MeshBuilder,
  stations: readonly BandStation[],
  outward: 1 | -1,
  profile: readonly CurbProfilePoint[],
  rgb: readonly [number, number, number],
): void => {
  if (stations.length < 2 || profile.length < 2) return;
  let previous: number[] | null = null;
  for (const station of stations) {
    const ring: number[] = [];
    for (const point of profile) {
      const { x, z } = stationPoint(station, outward, point.out);
      ring.push(builder.pushVertex(x, station.datumY + point.up, z, rgb));
    }
    if (previous) {
      for (let index = 0; index + 1 < ring.length; index += 1) {
        // Winding follows `outward`: mirroring the section across the road also
        // mirrors its faces, and a quad wound the wrong way faces the ground
        // (see `MeshBuilder.pushQuad`).
        if (outward > 0) {
          builder.pushQuad(previous[index], previous[index + 1], ring[index + 1], ring[index]);
        } else {
          builder.pushQuad(ring[index], ring[index + 1], previous[index + 1], previous[index]);
        }
      }
    }
    previous = ring;
  }
};

/** Extrude the kerb section along `stations`: gutter, face, top, back drop. */
export const emitCurb = (
  builder: MeshBuilder,
  stations: readonly BandStation[],
  outward: 1 | -1,
  spec: CurbSpec = DEFAULT_CURB,
): void => emitProfileStrip(builder, stations, outward, curbProfile(spec), linearRgb(spec.color));

/**
 * A hedge's cross-section: a rounded-off box, centred on its own line.
 *
 * Five points rather than four so the top reads as clipped foliage instead of a
 * wall — the cost is one extra quad per station pair.
 */
export const hedgeProfile = (width: number, height: number): CurbProfilePoint[] => {
  const half = width / 2;
  return [
    { out: -half, up: 0 },
    { out: -half, up: height * 0.75 },
    { out: 0, up: height },
    { out: half, up: height * 0.75 },
    { out: half, up: 0 },
  ];
};
