// Street lighting at night, painted in a worker (OffscreenCanvas) from the overview's roads and aeroways: warm light
// along lit and major roads, dimmer on the rest, the runway edge lights. Every lit surface multiplies it by its albedo
// (materials.ts streetLit). M8 replaces it with real lamp positions.
// Since the east (15 Oct 2026) it is painted a rectangle at a time: a coarse layer over the whole detail domain once,
// and the strips of a window around the camera as it moves (src/render/nightWindow.ts), each from the lines of the
// 2 km tiles it touches.
import { decodeLines, type Container } from '../data/container';
import type { Bounds } from '../geo/frame';

type Ctx = OffscreenCanvasRenderingContext2D;

// road classes (overview.py ROAD_CLASS) -> default width (m)
const ROAD_W = [24, 20, 16, 13, 11, 9, 9, 8, 7, 7, 8, 7, 6, 4.5, 3.5, 6, 2, 2, 2, 2, 7, 6];
const MAJOR = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
/** a pool's light from where it starts to fall to its edge (the root of an even fall: what is lit squares it,
 *  materials.ts streetLit) */
const POOL = [[0, 1], [0.2, 0.947], [0.4, 0.805], [0.6, 0.593], [0.8, 0.322], [1, 0]] as const;
/** the line index's tile (m) */
const TILE = 2000;

type Lines = { len: Uint32Array; xy: Float64Array; first: Uint32Array };

/** The overview's lit lines, decoded once, with their widths and a tile index. */
export interface NightSource {
  rd: Lines;
  /** per road: its width (m), -1 when it is not lit */
  rw: Float32Array;
  major: Uint8Array;
  ae: Lines;
  /** per aeroway: its width (m), -1 when it is not a runway */
  aw: Float32Array;
  /** each group of roads stroked together (major, width) -> the first road of it in the file: the groups are stroked
   *  in that order everywhere, as the whole domain was painted (where two groups overlap, the later one is on top) */
  order: Map<string, number>;
  /** tile (ix + iy * nx from (x0, y0)) -> the roads (k) and runways (-k - 1) touching it */
  tiles: Map<number, number[]>;
  x0: number;
  y0: number;
  nx: number;
  /** pools of light that are no road's: the beach bars' lamps and floods (public/data/v1/landmarks/pools.json, written by
   *  pipeline/accra_pipeline/beach.py write_lamps): x, y, radius (m), how bright (0..1, linear), kelvin, how much of the
   *  radius is at its full */
  pools: readonly (readonly [number, number, number, number, number, number])[];
}

/** Decode and index the overview's lit lines over `bounds` (the detail domain). */
export function nightSource(ov: Container, bounds: Bounds): NightSource {
  const units = ov.meta.units as Record<string, number>;
  // roads: lit (tagged lit=yes) or major ones
  const rd = decodeLines(ov, 'rd', units.rd);
  const rcls = ov.u8('rd_cls'), rlanes = ov.u8('rd_lanes'), rwid = ov.u16('rd_width'), rflags = ov.u8('rd_flags');
  const rw = new Float32Array(rcls.length).fill(-1), major = new Uint8Array(rcls.length);
  for (let k = 0; k < rcls.length; k++) {
    const c = rcls[k];
    if ((rflags[k] & 8) === 0 && !MAJOR.has(c)) continue;
    const w = rwid[k] ? rwid[k] / 10 : rlanes[k] ? Math.max(ROAD_W[c] ?? 6, rlanes[k] * 3.3 + 1) : ROAD_W[c] ?? 6;
    rw[k] = Math.round(w * 2) / 2;
    major[k] = MAJOR.has(c) ? 1 : 0;
  }
  const order = new Map<string, number>();
  for (let k = 0; k < rw.length; k++) if (rw[k] >= 0 && !order.has(`${major[k]}|${rw[k]}`)) order.set(`${major[k]}|${rw[k]}`, k);
  const ae = decodeLines(ov, 'ae', units.ae), acls = ov.u8('ae_cls'), aew = ov.u16('ae_width');
  const aw = new Float32Array(acls.length).fill(-1);
  for (let k = 0; k < acls.length; k++) if (acls[k] === 0) aw[k] = aew[k] / 10;
  // a tile margin all round, so lines reaching outside the domain are indexed too
  const x0 = bounds[0] - TILE, y0 = bounds[1] - TILE;
  const nx = Math.ceil((bounds[2] - bounds[0]) / TILE) + 2, ny = Math.ceil((bounds[3] - bounds[1]) / TILE) + 2;
  const tiles = new Map<number, number[]>();
  const index = (l: Lines, k: number, id: number, pad: number) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (let n = 0; n < l.len[k]; n++) {
      const x = l.xy[(l.first[k] + n) * 2], y = l.xy[(l.first[k] + n) * 2 + 1];
      if (x < a) a = x;
      if (y < b) b = y;
      if (x > c) c = x;
      if (y > d) d = y;
    }
    const i0 = Math.max(0, Math.floor((a - pad - x0) / TILE)), i1 = Math.min(nx - 1, Math.floor((c + pad - x0) / TILE));
    const j0 = Math.max(0, Math.floor((b - pad - y0) / TILE)), j1 = Math.min(ny - 1, Math.floor((d + pad - y0) / TILE));
    for (let iy = j0; iy <= j1; iy++) {
      for (let ix = i0; ix <= i1; ix++) {
        const key = ix + iy * nx;
        let t = tiles.get(key);
        if (!t) tiles.set(key, (t = []));
        t.push(id);
      }
    }
  };
  // (the pad covers the stroke's half width and its one-pixel minimum at the coarsest scale painted)
  for (let k = 0; k < rw.length; k++) if (rw[k] >= 0) index(rd, k, k, rw[k] + 80);
  for (let k = 0; k < aw.length; k++) if (aw[k] >= 0) index(ae, k, -k - 1, aw[k] + 80);
  return { rd, rw, major, ae, aw, order, tiles, x0, y0, nx, pools: [] };
}

/** a painted rectangle as RGBA bytes, north-first rows (sent to the main thread as bytes: an ImageBitmap from a worker's
 *  canvas went up into the array texture by a read-back in the GPU process, 0.2-0.9 s a strip; bytes take the fast path) */
export interface NightPixels { data: Uint8Array; w: number; h: number }

/**
 * Street-light illuminance over `rect` (local metres) into a W x H canvas, north-first rows (the rectangle may be
 * stretched: the coarse layer is the whole domain on a square). `minPx`: the narrowest stroke in pixels (1, as the
 * whole-domain texture had: in the coarse layer, 22-38 m a pixel on High, it keeps distant roads as bright from the air
 * as they were; 0 paints a road narrower than a pixel in proportion, too faint there). A pixel comes out the same
 * whichever rectangle of the same scale it is painted in.
 */
export function paintNight(src: NightSource, W: number, H: number, rect: Bounds, minPx: number): NightPixels {
  const [x0, y0, x1, y1] = rect;
  const sx = W / (x1 - x0), sy = H / (y1 - y0), s = Math.sqrt(sx * sy);
  const night = new OffscreenCanvas(W, H);
  const ctx = night.getContext('2d', { willReadFrequently: true }) as Ctx;       // (read back as bytes: painted in memory)
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const px = (x: number) => (x - x0) * sx, py = (y: number) => (y1 - y) * sy;
  const pathOf = (l: Lines, k: number, p: Path2D): Path2D => {
    for (let n = 0; n < l.len[k]; n++) {
      const X = px(l.xy[(l.first[k] + n) * 2]), Y = py(l.xy[(l.first[k] + n) * 2 + 1]);
      if (n) p.lineTo(X, Y); else p.moveTo(X, Y);
    }
    return p;
  };
  // the lines of the tiles the rectangle touches, in their order in the file (so the strokes overlap as they always did)
  const seen = new Set<number>();
  for (let iy = Math.max(0, Math.floor((y0 - src.y0) / TILE)); iy <= Math.floor((y1 - src.y0) / TILE); iy++) {
    for (let ix = Math.max(0, Math.floor((x0 - src.x0) / TILE)); ix <= Math.min(src.nx - 1, Math.floor((x1 - src.x0) / TILE)); ix++) {
      for (const id of src.tiles.get(ix + iy * src.nx) ?? []) seen.add(id);
    }
  }
  const roads: number[] = [], runways: number[] = [];
  for (const id of seen) (id < 0 ? runways : roads).push(id < 0 ? -id - 1 : id);
  roads.sort((a, b) => a - b);
  runways.sort((a, b) => a - b);
  // roads grouped by class and width so each group is one stroke
  const groups = new Map<string, { w: number; major: boolean; p: Path2D }>();
  for (const k of roads) {
    const key = `${src.major[k]}|${src.rw[k]}`;
    let gp = groups.get(key);
    if (!gp) { gp = { w: src.rw[k], major: src.major[k] === 1, p: new Path2D() }; groups.set(key, gp); }
    pathOf(src.rd, k, gp.p);
  }
  for (const gp of [...groups.entries()].sort((a, b) => src.order.get(a[0])! - src.order.get(b[0])!).map((e) => e[1])) {
    ctx.strokeStyle = gp.major ? 'rgba(255,176,96,0.95)' : 'rgba(255,170,90,0.45)';
    ctx.lineWidth = Math.max(minPx, gp.w * s);
    ctx.stroke(gp.p);
  }
  // runway edge lights
  ctx.lineCap = 'butt';
  for (const k of runways) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(minPx, src.aw[k] * s * 0.7);
    ctx.stroke(pathOf(src.ae, k, new Path2D()));
  }
  // the pools: the brighter of two where they meet, and over a road; no narrower than a pixel and a quarter, as bright
  // there as they are up close (as the roads are). Their two colours say what they are: the shader keeps more of them by
  // the camera than of a road's light, which has its own lamps there (materials.ts streetLight: blue over red)
  ctx.globalCompositeOperation = 'lighten';
  for (const [x, y, r, w, kelvin, full] of src.pools) {
    const X = px(x), Y = py(y), q = Math.max(1.25 * minPx, r * s);
    if (X + q < 0 || X - q > W || Y + q < 0 || Y - q > H) continue;
    const g = ctx.createRadialGradient(X, Y, q * full, X, Y, q), warm = kelvin < 4000 ? [255, 185, 129] : [255, 223, 198];
    for (const [at, k] of POOL) g.addColorStop(at, `rgb(${warm.map((c) => Math.round(c * (w * k) ** (1 / 2.2))).join(',')})`);
    ctx.fillStyle = g;
    ctx.fillRect(X - q, Y - q, q * 2, q * 2);
  }
  return { data: new Uint8Array(ctx.getImageData(0, 0, W, H).data.buffer), w: W, h: H };
}
