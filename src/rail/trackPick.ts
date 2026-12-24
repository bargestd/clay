// The railway track's samples, rows and pieces, and the choice of the pieces round the camera: everything the modelled
// track (src/rail/track.ts) does on the CPU, run in its own worker (src/workers/track.worker.ts) so the main thread only
// uploads what this hands it (Kobina, 12 Oct 2026, on the vegetation: "all vegetation should be off the main thread";
// memory: main-thread-is-for-webgl-only). No three.js here.
//
// The file (pipeline/accra_pipeline/rail_track.py, version 2): per line its samples every `step` m along it as
// centimetres from the one before, its formation heights where it is lifted (bridges, banks), its kinds by stretch, the
// stretches the roads stage leaves it out of (level crossings) and its looks.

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
/** the batches: [new 0..2, old 0..2], three arrays each (iLine, iOrg, iLook), CAP x 4 floats */
export const BATCHES = 6;

/** messages to the worker */
export type TrackIn =
  | { type: 'init'; url: string; terrain: import('../gen/terrainSampler').TerrainData; near: number; mid: number; far: number;
      /** the level crossings (Quality.railCrossings): the track comes down to the road at the sunk ones (src/rail/crossings.ts dropAt) */
      crossings?: string }
  /** a road chunk's ground laid flat under its roads (src/gen/terrainSampler.ts RoadBed), as it now is (null: gone) */
  | { type: 'bed'; ci: number; cj: number; tile: Float32Array | null }
  /** the camera (map x east, y north, z up; agl over its ground) and the arrays of the pick before, for reuse */
  | { type: 'cam'; x: number; y: number; z: number; agl: number; back: Float32Array[] };
/** messages from the worker */
export type TrackOut =
  | { type: 'ready'; rows: number }
  /** the pieces in range (`bufs`: BATCHES x [line, org, look]; `counts` a batch), round (ox, oy); and the rows their
   *  pieces need that were not filled before (`rows`, ROW x 4 floats each in `data`) */
  | { type: 'pick'; ox: number; oy: number; counts: number[]; bufs: Float32Array[]; rows: number[]; data: Float32Array | null }
  /** rows filled again (a road chunk's ground changed under them) */
  | { type: 'rows'; rows: number[]; data: Float32Array }
  | { type: 'error'; message: string };

const cellKey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);

export class TrackPick {
  readonly f: TrackFile;
  /** per row: its line, first sample on the line, samples, origin, box (x0 y0 x1 y1), filled yet */
  readonly rowLine: Int32Array; readonly rowFirst: Int32Array; readonly rowN: Int32Array;
  readonly rowOx: Float64Array; readonly rowOy: Float64Array; readonly rowBox: Float64Array; readonly rowDone: Uint8Array;
  /** per line: its samples in the map (x, y), its formation heights (NaN on the ground), its distance into a stretch
   *  left out (m, negative outside one), its first row, its step */
  private readonly lx: Float64Array[] = []; private readonly ly: Float64Array[] = []; private readonly lz: Float32Array[] = [];
  private readonly lw: Float32Array[] = [];
  private readonly lrow: Int32Array; private readonly lstep: Float64Array;
  /** per piece: line, index on its line, kind (0 new, 1 old steel and timber mixed, 2 ...), centre (x, y) */
  private readonly pLine: Int32Array; private readonly pK: Int32Array; private readonly pKind: Uint8Array;
  private readonly pX: Float64Array; private readonly pY: Float64Array;
  /** pieces by cell (CSR): cell key -> [start, end) in cellPieces */
  private readonly cells = new Map<number, [number, number]>();
  private readonly cellPieces: Int32Array;

  constructor(f: TrackFile, private readonly ground: (x: number, y: number) => number) {
    this.f = f;
    const L = f.lines.length;
    this.lrow = new Int32Array(L); this.lstep = new Float64Array(L);
    const rows: [number, number, number][] = [];
    const pl: number[] = [], pk: number[] = [], pkd: number[] = [], px: number[] = [], py: number[] = [];
    for (let li = 0; li < L; li++) {
      const l = f.lines[li], n = l.n;
      const x = new Float64Array(n), y = new Float64Array(n), z = new Float32Array(n).fill(NaN), kind = new Uint8Array(n);
      // (centimetres from the sample before)
      let xd = Math.round(l.x0 * 100), yd = Math.round(l.y0 * 100);
      for (let i = 0; i < n; i++) {
        if (i > 0) { xd += l.dx[i - 1]; yd += l.dy[i - 1]; }
        x[i] = xd / 100; y[i] = yd / 100;
      }
      // where the road worker draws no railway (a level crossing): how far each sample is into such a stretch (m,
      // negative outside it), so the shader finds its ends between the samples
      const w = new Float32Array(n).fill(-50);
      for (const [a, b] of l.x) for (let i = 0; i < n; i++) {
        const si = (i * l.len) / (n - 1);
        w[i] = Math.max(w[i], Math.max(-50, Math.min(si - a, b - si)));
      }
      this.lw.push(w);
      for (const [i0, cm] of l.up) for (let k = 0; k < cm.length; k++) z[i0 + k] = cm[k] / 100;
      for (let a = 0; a < l.k.length; a++) kind.fill(l.k[a][1], l.k[a][0], a + 1 < l.k.length ? l.k[a + 1][0] : n);
      this.lx.push(x); this.ly.push(y); this.lz.push(z);
      this.lrow[li] = rows.length;
      this.lstep[li] = l.len / (n - 1);
      for (let a = 0; a < n - 1; a += SEG) rows.push([li, a, Math.min(n, a - PRE + ROW) - Math.max(0, a - PRE)]);
      // the pieces: by the line's gauge, along it from its start
      const { P } = l.g >= 1400 ? NEW : OLD;
      const step = this.lstep[li];
      for (let k = 0; k * P < l.len; k++) {
        // (none for a piece the road worker leaves out all along: beyond its area, across a wide road)
        if (l.x.some(([a, b]) => a <= k * P - 1 && b >= (k + 1) * P + 1)) continue;
        const fi = Math.min(n - 1, ((k + 0.5) * P) / step), i = Math.floor(fi);
        pl.push(li); pk.push(k); pkd.push(l.g >= 1400 ? 0 : Math.max(1, kind[i]));
        px.push(x[i]); py.push(y[i]);
      }
    }
    const R = rows.length;
    this.rowLine = new Int32Array(R); this.rowFirst = new Int32Array(R); this.rowN = new Int32Array(R);
    this.rowOx = new Float64Array(R); this.rowOy = new Float64Array(R); this.rowBox = new Float64Array(R * 4); this.rowDone = new Uint8Array(R);
    for (let r = 0; r < R; r++) {
      const [li, a, cnt] = rows[r], first = Math.max(0, a - PRE);
      this.rowLine[r] = li; this.rowFirst[r] = first; this.rowN[r] = cnt;
      this.rowOx[r] = this.lx[li][first]; this.rowOy[r] = this.ly[li][first];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = first; i < first + cnt; i++) {
        const x = this.lx[li][i], y = this.ly[li][i];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      this.rowBox.set([x0, y0, x1, y1], r * 4);
    }
    this.pLine = Int32Array.from(pl); this.pK = Int32Array.from(pk); this.pKind = Uint8Array.from(pkd);
    this.pX = Float64Array.from(px); this.pY = Float64Array.from(py);
    // the cells
    const by = new Map<number, number[]>();
    for (let p = 0; p < this.pX.length; p++) {
      const key = cellKey(Math.floor(this.pX[p] / CELL), Math.floor(this.pY[p] / CELL));
      let a = by.get(key);
      if (!a) by.set(key, a = []);
      a.push(p);
    }
    this.cellPieces = new Int32Array(this.pX.length);
    let o = 0;
    for (const [key, a] of by) { this.cells.set(key, [o, o + a.length]); for (const p of a) this.cellPieces[o++] = p; }
  }

  get rows(): number { return this.rowLine.length; }

  /** a row's samples (x, y from its origin; the formation where the track is up, else the ground as the terrain draws
   *  it; the distance into a stretch left out) into `d` from float `o` */
  fill(r: number, d: Float32Array, o: number): void {
    const li = this.rowLine[r], first = this.rowFirst[r], n = this.rowN[r];
    const x = this.lx[li], y = this.ly[li], z = this.lz[li], w = this.lw[li], ox = this.rowOx[r], oy = this.rowOy[r];
    d.fill(0, o, o + ROW * 4);
    for (let j = 0; j < n; j++) {
      const i = first + j, h = z[i], k = o + j * 4;
      d[k] = x[i] - ox; d[k + 1] = y[i] - oy; d[k + 2] = h === h ? h : this.ground(x[i], y[i]); d[k + 3] = w[i];
    }
    this.rowDone[r] = 1;
  }

  /**
   * The pieces within `far` of the camera (cx, cy, cz; agl over its ground) into the batches' arrays (`out`: BATCHES x
   * [line, org, look], CAP x 4 floats each; `counts` a batch), positions from (ox, oy); the rows they need that are not
   * filled yet are added to `need`. Levels by the piece's distance: 0 within `near`, 1 within `mid`, 2 within `far`.
   */
  pick(cx: number, cy: number, cz: number, agl: number, ox: number, oy: number, near: number, mid: number, far: number,
    out: Float32Array[], counts: number[], need: number[]): void {
    counts.fill(0);
    const far2 = far * far, near2 = near * near, mid2 = mid * mid;
    const c0x = Math.floor((cx - far) / CELL), c1x = Math.floor((cx + far) / CELL), c0y = Math.floor((cy - far) / CELL), c1y = Math.floor((cy + far) / CELL);
    for (let i = c0x; i <= c1x; i++) for (let j = c0y; j <= c1y; j++) {
      const c = this.cells.get(cellKey(i, j));
      if (!c) continue;
      for (let q = c[0]; q < c[1]; q++) {
        const p = this.cellPieces[q];
        const dx = this.pX[p] - cx, dy = this.pY[p] - cy;
        const li = this.pLine[p];
        // (the height above the piece: over the formation where it is up, else the camera's over its own ground)
        const hz = this.upAt(li, p), dz = hz === hz ? Math.max(0, cz - hz) : agl;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > far2) continue;
        const lod = d2 < near2 ? 0 : d2 < mid2 ? 1 : 2;
        const kind = this.pKind[p];
        const b = (kind === 0 ? 0 : 3) + lod;
        if (counts[b] >= CAP) continue;
        // the row holding the piece's start
        const l = this.f.lines[li], step = this.lstep[li], { P } = kind === 0 ? NEW : OLD;
        const s0 = this.pK[p] * P, i0 = Math.floor(s0 / step);
        const r = this.lrow[li] + Math.min(Math.floor(i0 / SEG), Math.ceil((l.n - 1) / SEG) - 1);
        if (!this.rowDone[r] && !need.includes(r)) need.push(r);
        const first = this.rowFirst[r], k = counts[b] * 4;
        const line = out[b * 3], org = out[b * 3 + 1], look = out[b * 3 + 2];
        line[k] = r * ROW; line[k + 1] = s0 - first * step; line[k + 2] = this.rowN[r]; line[k + 3] = step;
        org[k] = this.rowOx[r] - ox; org[k + 1] = this.rowOy[r] - oy; org[k + 2] = l.len - first * step; org[k + 3] = li * 65536 + (this.pK[p] & 0xffff);
        look[k] = kind; look[k + 1] = Math.round(l.band * 255); look[k + 2] = l.steel; look[k + 3] = l.gone;
        counts[b]++;
      }
    }
  }

  /** the filled rows a box (x0 y0 x1 y1, grown by `pad`) touches */
  filledIn(x0: number, y0: number, x1: number, y1: number, pad: number, out: number[]): void {
    const b = this.rowBox;
    for (let r = 0; r < this.rowDone.length; r++) {
      if (!this.rowDone[r]) continue;
      if (b[r * 4] > x1 + pad || b[r * 4 + 2] < x0 - pad || b[r * 4 + 1] > y1 + pad || b[r * 4 + 3] < y0 - pad) continue;
      out.push(r);
    }
  }

  /** a piece's formation where it is up on a bridge or a bank (NaN on the ground) */
  private upAt(li: number, p: number): number {
    const z = this.lz[li], step = this.lstep[li], { P } = this.pKind[p] === 0 ? NEW : OLD;
    return z[Math.min(z.length - 1, Math.floor(((this.pK[p] + 0.5) * P) / step))];
  }
}
