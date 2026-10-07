// World frame (docs/ARCHITECTURE.md §4). Local metres: x = east, y = north. three.js: X = x, Y = up, Z = -y.
import { TransverseMercator } from './tm';

export type Bounds = [number, number, number, number]; // xmin, ymin, xmax, ymax

export interface FrameJson {
  proj4: string;
  lat0: number;
  lon0: number;
  chunk: number;
  pack: number;
  detail: Bounds;
  ring: Bounds;
  chunkGrid: [number, number];
  packGrid: [number, number];
  quant: number;
}

export class Frame {
  readonly chunk: number;
  readonly pack: number;
  readonly detail: Bounds;
  readonly ring: Bounds;
  readonly chunksX: number;
  readonly chunksY: number;
  readonly chunksPerPack: number;
  readonly quant: number;
  private readonly tm: TransverseMercator;

  constructor(j: FrameJson) {
    this.chunk = j.chunk;
    this.pack = j.pack;
    this.detail = j.detail;
    this.ring = j.ring;
    this.chunksX = j.chunkGrid[0];
    this.chunksY = j.chunkGrid[1];
    this.chunksPerPack = Math.round(j.pack / j.chunk);
    this.quant = j.quant;
    this.tm = new TransverseMercator(j.lat0, j.lon0);
  }

  toLocal(lat: number, lon: number): { x: number; y: number } {
    return this.tm.forward(lat, lon);
  }

  toLatLon(x: number, y: number): { lat: number; lon: number } {
    return this.tm.inverse(x, y);
  }

  chunkCentre(ci: number, cj: number): [number, number] {
    return [this.detail[0] + (ci + 0.5) * this.chunk, this.detail[1] + (cj + 0.5) * this.chunk];
  }

  chunkBounds(ci: number, cj: number): Bounds {
    const x0 = this.detail[0] + ci * this.chunk, y0 = this.detail[1] + cj * this.chunk;
    return [x0, y0, x0 + this.chunk, y0 + this.chunk];
  }

  packOf(ci: number, cj: number): [number, number] {
    return [Math.floor(ci / this.chunksPerPack), Math.floor(cj / this.chunksPerPack)];
  }

  inDetail(x: number, y: number): boolean {
    const d = this.detail;
    return x >= d[0] && x < d[2] && y >= d[1] && y < d[3];
  }
}
