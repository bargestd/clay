// Level crossings (docs/research/railways README D5, 02-level-crossings.md). Kobina, 10 Dec 2026: "where it meet's
// roads or other things, the infrastructure there (concrete ramp for cars, traffic signals etc) isn't built".
//
// Where a road on the ground crosses a railway, the road rises to the rails' heads on a table across it: a panel
// between and beside the rails at the heads' height, a groove inside each rail for the wheels' flanges (a check rail
// beyond it where the panel is paving), and a ramp up to it from each side, square to the track (a skewed road meets
// one wheel at a time, as a real skewed crossing does). The track lies on its ballast, its heads 0.51 m over the
// ground (src/rail/track.ts), and the road on the ground (src/gen/roadKinds.ts ROAD_Y): the table makes up the
// difference. (In town the photos show the road flat over track buried in the ground; the buried look, when the track
// is lowered there, takes the table down with it.)
//
// This file reads the crossings (pipeline/accra_pipeline/rail_track.py CROSS_OUT: the track's line across each, the
// road's extent along it and its direction, the finish, the kind), the table's shape across the track, and the table's
// height over the road at a point (liftAt: the street simulation's wheels and feet, src/workers/sim.worker.ts). The
// table drawn (wasm/accra-gen/src/roads/xing.rs, in the street detail's mesh, which is the game's collision too) and the
// ground the street stands on are the one shape. No three.js here: the road and the simulation workers import it.
//
// Cost: the file is read once by each of those two workers (34 kB, 90 crossings); a table is a few hundred triangles in
// its chunk's street detail (no draw of its own); liftAt is a cell lookup, then a few multiplications for a point near a
// crossing and nothing elsewhere.

import { groundApi, type RailCrossings } from '../gen/groundKernel';
/** a crossing's finish between and beside the rails (rail_track.py finish_and_kind) */
export const FIN = { blocks: 0, timber: 1, tar: 2, earth: 3 } as const;
/** a crossing's kind: who stops the road for a train */
export const XKIND = { flagman: 0, barrier: 1, informal: 2 } as const;

export interface CrossingFile {
  version: number;
  crossings: { g: number; x0: number; y0: number; dx: number[]; dy: number[]; a: number; b: number; s: number; line: number;
    r: [number, number]; fin: number; kind: number; sink?: number; route?: [number, number] | null; cls: string; surf: string | null; node: number; way: number; name: string; step: number }[];
}

/** The railway of the world editor as it is laid (src/rail/laid.ts `made`), kept in world.json with its document so that no worker works a line out at the start:
 *  the drawn lines as the track's file has them, their ballast by chunk (chunk i, j, gauge in cm, points from the chunk's middle), the crossings put down
 *  (`crossings`), what is changed of the city's own (by number in its file; null: taken out), and where the city's ballast is opened for a new one */
export interface RailMade { lines: import('./trackPick').TrackFile['lines']; runs: [number, number, number, number[]][]; crossings: CrossingFile['crossings']; changed: Record<string, Partial<CrossingFile['crossings'][number]> | null>; cuts: number[];
  /** where the trains stop on each of the city's routes (m along; null: as the routes' file has it) */ stops?: (number[] | null)[];
  /** the trains on the lines drawn, after the routes' own in every count of them: each its line, gauge (mm), length (m), speed (m/s) and stops */ trains?: { line: string; g: number; len: number; v: number; stops: number[] }[];
  /** its stations and platforms: where the city's plants, walls, kiosks and boards keep off, as a fuel station's forecourt is told (src/fuel/index.ts fuelCutRows: its middle, an axis,
   *  half its sides along it and across, three noughts) */ clear?: number[];
  /** the roads laid with its new crossings, as the editor's drawn surfaces and markings */ roads?: { surfaces: import('../data/worldEdits').SurfArea[]; markings: import('../data/worldEdits').MarkingLine[] } }
/** the city's crossings with the editor's */
export function withMade(f: CrossingFile | null, r: RailMade | null | undefined): CrossingFile | null {
  if (!r) return f;
  const city = (f?.crossings ?? []).flatMap((c, i) => { const o = r.changed[i]; return o === null ? [] : [o ? { ...c, ...o } : c]; }), crossings = [...city, ...r.crossings];
  return crossings.length ? { version: 1, crossings } : null;
}

/** The crossings, worked out in the ground's module (wasm/accra-ground/src/crossings.rs, `w`: the table's measures and the
 *  maths are there); here what the page's side reads of each */
export class Crossings {
  readonly n: number;
  readonly w: RailCrossings;
  /** the road's extent along the track's line at its middle (m from the line's first point) */
  readonly a: Float64Array; readonly b: Float64Array;
  /** the skew: the road's edge moves `k` m along the track for each metre across it, to the left */
  readonly k: Float64Array;
  /** across the track (m from its middle): the ramps' feet */
  readonly D: Float64Array;
  /** the crossing's middle */
  readonly cx: Float64Array; readonly cy: Float64Array;
  /** who stops the road for a train (XKIND) */
  readonly kind: Uint8Array;
  /** each crossing's box (x0 y0 x1 y1), its table's reach included */
  readonly box: Float64Array;
  /** the trains' route over it (routes.json's index, -1 where no train runs: rail_track.py route_at) and where on it
   *  (m, as src/rail/timetable.ts counts), and how long before a train the road is shut there (s: 45 to 60, its own) */
  readonly route: Int16Array; readonly rs: Float64Array; readonly warn: Float32Array;
  /** half the road's extent along the track (m, its sidewalks included), `rs` its middle: the train is on the road
   *  until its tail is this far past `rs` */
  readonly half: Float32Array;

  constructor(f: CrossingFile) {
    const xs = f.crossings, n = this.n = xs.length, rows: number[] = [];
    for (const x of xs) {
      rows.push(x.dx.length + 1, x.x0, x.y0, x.g, x.step, x.a, x.b, x.r[0], x.r[1], x.fin, x.sink === 1 ? 1 : 0);
      for (let j = 0; j < x.dx.length; j++) rows.push(x.dx[j], x.dy[j]);
    }
    this.w = new (groundApi().RailCrossings)(Float64Array.from(rows), n);
    const r = this.w.rows(), of = (k: number) => Float64Array.from({ length: n }, (_, i) => r[8 * i + k]);
    this.a = of(0); this.b = of(1); this.k = of(2); this.D = of(3); this.cx = of(4); this.cy = of(5);
    this.half = Float32Array.from(of(6)); this.warn = Float32Array.from(of(7));
    this.box = this.w.boxes();
    this.kind = Uint8Array.from(xs, (x) => x.kind);
    this.route = Int16Array.from(xs, (x) => x.route?.[0] ?? -1);
    this.rs = Float64Array.from(xs, (x) => x.route?.[1] ?? 0);
  }

  /** the crossings in `url`, or null (none, or no file: a city built before them) */
  static async load(url: string, made?: RailMade | null): Promise<Crossings | null> {
    const f = withMade(await Crossings.file(url), made);
    return f && new Crossings(f);
  }
  /** its file alone (the ground's kernel may still be loading) */
  static async file(url: string): Promise<CrossingFile | null> {
    try {
      const r = await fetch(url);
      if (!r.ok) return null;
      const f = (await r.json()) as CrossingFile;
      return f.crossings?.length ? f : null;
    } catch {
      return null;
    }
  }

  /** the line's direction (a unit vector, east and north) at `s` m along crossing i's line, into `out` */
  dir(i: number, s: number, out: Float64Array | number[]): void { const v = this.w.dir(i, s); out[0] = v[0]; out[1] = v[1]; }

  /** the point `s` m along crossing i's line and `d` m to the left of it (east, north), into `out`: square to the line
   *  where it is, the normals blended between its points so that the strips beside a curving line stay whole */
  point(i: number, s: number, d: number, out: Float64Array | number[]): void { const v = this.w.point(i, s, d); out[0] = v[0]; out[1] = v[1]; }

  /** crossing i's strip of track, where the raised sidewalks stop and a walker stands on the panel (the street sim's
   *  Graph::kerb_keep): from and to along its line (m, the road's extent and 3 m more past its skewed edges) and its half
   *  width across, into `out`: the ramps' feet and as far again as the kerbs are cut back from them, so a sidewalk ends
   *  where its kerb does (L4, 10 Dec: it ran on 1 to 2 m past the kerb's end, its dark side face to the road) */
  strip(i: number, out: number[] | Float64Array): void { const v = this.w.strip(i); out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; }

  /** how far the track comes down at (x, y) to the sunk crossings near it (0 elsewhere): the whole drop under the table
   *  (its skewed corners too), easing back up over 20 m along the track. The modelled track's samples, the ballast, Low's
   *  merged sleepers and rails and the trains all take it off the ground they lie on */
  dropAt(x: number, y: number): number { return this.w.drop_at(x, y); }

  /** the table's height over the road at (x, y): the highest of the tables there (0 off every table). The street's
   *  wheels and feet stand on it; the grooves are left out (a wheel spans them) */
  liftAt(x: number, y: number): number { return this.w.lift_at(x, y); }

  /** whether (x, y) is on a crossing's track: within its reach (D) and `pad` m more of the track's middle, anywhere
   *  along its line (60 m or so, past the table: a median between two roads' tables is on it). The walls stop there (a
   *  median's guard rail: gen.worker.ts wallCutsAt), as the roads' guardrails and kerbs do */
  onTrack(x: number, y: number, pad: number): boolean { return this.w.on_track(x, y, pad); }
}
