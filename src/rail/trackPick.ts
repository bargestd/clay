// The railway track's samples, rows and pieces, and the choice of the pieces round the camera: everything the modelled
// track (src/rail/track.ts) does on the CPU, run in its own worker (src/workers/track.worker.ts) so the main thread only
// uploads what this hands it (Kobina, 12 Oct 2026, on the vegetation: "all vegetation should be off the main thread";
// memory: main-thread-is-for-webgl-only). No three.js here.
//
// The file (pipeline/accra_pipeline/rail_track.py, version 2): per line its samples every `step` m along it as
// centimetres from the one before, its formation heights where it is lifted (bridges, banks), its kinds by stretch, the
// stretches the roads stage leaves it out of (level crossings) and its looks.

import { groundApi, groundMemory, type GroundTerrain, type RailCrossings, type TrackPick as Kernel } from '../gen/groundKernel';

export interface TrackFile {
  version: number; step: number;
  lines: { g: number; n: number; len: number; x0: number; y0: number; dx: number[]; dy: number[]; up: [number, number[]][];
    k: [number, number][]; x: [number, number][]; band: number; steel: number; gone: number; ends: [number, number] }[];
}

/** samples a row holds: SEG of its own, PRE before and the rest after (the spline's neighbours, a piece's overhang) */
export const ROW = 256, SEG = 240, PRE = 2;
export const CELL = 64;
/** pieces a batch (a kind at a level) holds */
export const CAP = 2048;
/** a piece of each kind: its length (m) and sleepers */
export const NEW = { P: 9.6, n: 16 }, OLD = { P: 18.288, n: 26 };
/** the batches: [new 0..2, old 0..2, the loose stones on the new, on the old], three arrays each (iLine, iOrg, iLook), CAP x 4 floats */
export const BATCHES = 8;

/** messages to the worker */
export type TrackIn =
  | { type: 'init'; url: string; terrain: import('../gen/terrainSampler').TerrainData; near: number; mid: number; far: number;
      /** loose stones on the ballast within so many metres (Quality.ballast; 0: none, and no feet sent) */
      stones?: number;
      /** the track's file itself, in place of `url` (the playground's) */
      file?: TrackFile;
      /** the level crossings (Quality.railCrossings): the track comes down to the road at the sunk ones (src/rail/crossings.ts dropAt) */
      crossings?: string;
      /** the editor's railway, with the city's */
      made?: import('./crossings').RailMade | null }
  /** another file in place of the one it has, and the crossings on it (a line drawn by hand has changed: src/rail/laid.ts) */
  | { type: 'file'; file: TrackFile; crossings: import('./crossings').CrossingFile | null }
  /** the city's own file kept, with the editor's railway (src/rail/crossings.ts RailMade; null: none) */
  | { type: 'made'; made: import('./crossings').RailMade | null }
  /** a road chunk's ground laid flat under its roads (src/gen/terrainSampler.ts RoadBed), as it now is (null: gone) */
  | { type: 'bed'; ci: number; cj: number; tile: Float32Array | null }
  /** the camera (map x east, y north, z up; agl over its ground) and the arrays of the pick before, for reuse */
  | { type: 'cam'; x: number; y: number; z: number; agl: number; back: Float32Array[] };
/** messages from the worker */
export type TrackOut =
  | { type: 'ready'; rows: number }
  /** the pieces in range (`bufs`: BATCHES x [line, org, look]; `counts` a batch), round (ox, oy); and the rows their
   *  pieces need that were not filled before (`rows`, ROW x 4 floats each in `data`) */
  | { type: 'pick'; ox: number; oy: number; counts: number[]; bufs: Float32Array[]; rows: number[]; data: Float32Array | null; feet: Float32Array | null }
  /** rows filled again (a road chunk's ground changed under them) */
  | { type: 'rows'; rows: number[]; data: Float32Array; feet: Float32Array | null }
  | { type: 'error'; message: string };

/** a row's floats; a batch array's */
const R4 = ROW * 4, C4 = CAP * 4;
/** the choice itself, and every row's heights: Rust, where the ground lies (wasm/accra-ground track.rs, 29 Dec 2026; all of it was here until then).
 *  This hands the file over and copies the answers out into arrays that can be sent */
export class TrackPick {
  readonly rows: number;
  private readonly k: Kernel;
  constructor(f: TrackFile, ground: GroundTerrain, crossings?: RailCrossings) {
    this.k = new (groundApi().TrackPick)(ground, crossings);
    for (const l of f.lines) this.k.add(Float64Array.of(l.g, l.len, l.x0, l.y0, l.band, l.steel, l.gone), Int32Array.from(l.dx), Int32Array.from(l.dy), Int32Array.from(l.up.flatMap(([i, cm]) => [i, cm.length, ...cm])), Float64Array.from(l.k.flat()), Float64Array.from(l.x.flat()));
    this.rows = this.k.made();
  }
  free(): void { this.k.free(); }
  private f32(at: number, n: number): Float32Array { return new Float32Array(groundMemory(), at, n); }
  /** the rows the last call filled, to send */
  private filled(feet: boolean): { rows: number[]; data: Float32Array | null; feet: Float32Array | null } {
    const rows = [...this.k.needed()], n = rows.length * R4;
    return { rows, data: n ? this.f32(this.k.data_ptr(), n).slice() : null, feet: n && feet ? this.f32(this.k.feet_ptr(), n).slice() : null };
  }
  /** the pieces round the camera into `bufs` (BATCHES x [line, org, look], CAP x 4 floats each: only as many as there are are written) */
  pick(c: { x: number; y: number; z: number; agl: number }, ox: number, oy: number, near: number, mid: number, far: number, stones: number, bufs: Float32Array[]): { counts: number[]; rows: number[]; data: Float32Array | null; feet: Float32Array | null } {
    this.k.pick(c.x, c.y, c.z, c.agl, ox, oy, near, mid, far, stones);
    const counts = [...this.k.counts()], at = this.k.out_ptr();
    for (let i = 0; i < BATCHES * 3; i++) { const n = counts[(i / 3) | 0] * 4; if (n) bufs[i].set(this.f32(at + i * C4 * 4, n)); }
    return { counts, ...this.filled(stones > 0) };
  }
  /** the rows already filled that touch a box, filled again */
  again(x0: number, y0: number, x1: number, y1: number, pad: number, feet: boolean): { rows: number[]; data: Float32Array | null; feet: Float32Array | null } { this.k.again(x0, y0, x1, y1, pad, feet); return this.filled(feet); }
}
