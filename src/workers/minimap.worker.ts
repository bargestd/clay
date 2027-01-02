// The minimap's worker (its page side: src/ui/minimap.ts, and src/ui/bigMap.ts for the full-screen map). It owns the
// minimap's canvas, handed over as an OffscreenCanvas, and the full-screen map's once that first opens, and draws them
// on its own animation frames: the page's main thread writes where the view is into shared memory once a frame and
// does nothing else for them. The map is painted here as tiles of 256 pixels at eight scales (0.5 to 64 m a pixel)
// from what the game has already downloaded, the ground classes (ground.bin) and the overview's roads, waterways,
// railways and runways (overview.bin); wasm/accra-map holds them and does the work per cell and per point, this file
// makes the canvas calls. The tiles are kept in a bounded cache, the least recently drawn going first; one not
// painted yet is stood in for by a coarser one while a few are painted a frame, within a budget. Nothing is redrawn
// while the view stands still.
// The route to the waypoint: the roads (traffic.bin's lane graph) are read into wasm the first time a waypoint is set;
// a route is found there (A*, wasm/accra-map/src/route.rs), followed here a frame (where the player is along it, a few
// segments searched), found again when they leave it or change between driving and walking, and ended when they
// arrive.
import init, { MapData, Roads, Signs } from '../wasm/map/accra_map.js';
import { fetchContainer } from '../data/container';
import { LOW_FUEL, MM, TILE, WARN, bigTileCap, isWide, tileCap, type Glass, type MinimapAnswer, type MinimapInit, type MinimapRequest, type MinimapStats } from '../ui/minimapWire';
import type { MinimapScheme } from '../ui/minimapSchemes';
import { SIGN } from '../services/map';
import { Meter, drawGlass, instrumentFont } from './instruments';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope & { requestAnimationFrame?: (f: (t: number) => void) => number };
const raf: (f: (t: number) => void) => void = scope.requestAnimationFrame
  ? (f) => scope.requestAnimationFrame!(f)
  : (f) => setTimeout(() => f(performance.now()), 16);
const post = (m: MinimapAnswer, t: Transferable[] = []) => scope.postMessage(m, t);

// ---------------------------------------------------------------- the look
// the colours are the scheme's (src/ui/minimapColours.json: the day's or the night's, sent by the page)
/** a line group's shape (wasm/accra-map G_*, in drawing order): its width (m; rivers and runways have their own), the
 *  fewest pixels it is drawn at, and the last level it shows on (-1: not drawn) */
interface Style { m: number; min: number; last: number; cap: CanvasLineCap; own?: boolean; dash?: number[] }
const STYLES: Style[] = [
  { m: 3, min: 0.6, last: 3, cap: 'round' },                   // streams, drains, ditches
  { m: 12, min: 1.2, last: 7, cap: 'round', own: true },       // rivers, canals
  { m: 45, min: 1.5, last: 7, cap: 'butt', own: true },        // runways, taxiways
  { m: 2.5, min: 0.6, last: -1, cap: 'round' },                // footways, paths, steps: in the centre mostly the
                                                                // pavements
  { m: 4.5, min: 0.6, last: 2, cap: 'round' },                 // service roads, tracks
  { m: 7, min: 0.8, last: 4, cap: 'round' },                   // residential, unclassified
  { m: 3, min: 1, last: 5, cap: 'butt', dash: [4, 3] },        // railways
  { m: 10, min: 1.1, last: 5, cap: 'round' },                  // tertiary
  { m: 11, min: 1.5, last: 7, cap: 'round' },                  // primary, secondary
  { m: 15, min: 2, last: 7, cap: 'round' },                    // motorway, trunk
];
const NG = STYLES.length;
const LEVELS = 8;
/** each level's groups (a bit a group) */
const MASK = Array.from({ length: LEVELS }, (_, l) => STYLES.reduce((m, s, g) => (l <= s.last ? m | (1 << g) : m), 0));
/** the widest line (m: a runway), for how far past a tile's edge its lines are taken */
const WIDEST = 60;
const NO_DASH: number[] = [];
/** the dotted links off the roads (CSS pixels: dash, gap) */
const CONNECT_DASH = [2, 3];
/** the route: its width and its edge's, when the scheme gives it one (CSS pixels); round the player's arrow it fades
 *  out, clear within FADE_IN of it and whole from FADE_OUT */
const ROUTE_W = 8, ROUTE_EDGE = 11, FADE_IN = 11, FADE_OUT = 30;

// ---------------------------------------------------------------- state
let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let pose: Float32Array | null = null;
let hz = 0;
let dataRoot = '';
let map: MapData | null = null;
let mem: WebAssembly.Memory | null = null;
/** the colours drawn with, and what lies off the map as CSS; the route's and its edge's at no opacity (the fade round
 *  the arrow; edge null: none) */
let scheme: MinimapScheme | null = null;
let voidCss = '#000', routeClear = 'rgba(0,0,0,0)', edgeClear: string | null = null;
/** CSS colours read back as the canvas has them (#rrggbb or rgba(...)) */
let parse: OffscreenCanvasRenderingContext2D | null = null;
/** the ground's bounds (local m) and its cells kept */
let X0 = 0, Y0 = 0, Y1 = 0, res = 10;
/** the canvas (device pixels) and its pixels a CSS pixel */
let W = 0, H = 0, ratio = 1, cap = 24;
let running = false, dirty = true;
/** the scale drawn: m a CSS pixel (smoothed, in log) and the tiles' level */
let logMpp = Math.log(4), level = 3;
/** the pose last drawn, and when */
let dx = NaN, dy = NaN, dh = NaN, dph = NaN, dm = NaN, lastT = 0, drawnAt = 0;
const stats: MinimapStats = { draws: 0, drawMs: 0, meters: 0, meterMs: 0, glasses: 0, glassMs: 0, paints: 0, paintMs: 0, paintMax: 0, tiles: 0, cap: 0, level: 0, mpp: 0, routePts: 0, routeSeg: 0, routeOff: 0 };

/** the tiles painted, by key (level, column, row), least recently drawn first */
const tiles = new Map<number, ImageBitmap>();
const keyOf = (l: number, i: number, j: number): number => (l * 8192 + (i + 4096)) * 8192 + (j + 4096);
/** a tile is painted on this, then handed over as a bitmap; the cells under a fine tile go on the small one first */
let tcan: OffscreenCanvas, tctx: OffscreenCanvasRenderingContext2D, gcan: OffscreenCanvas, gctx: OffscreenCanvasRenderingContext2D;
/** the tiles in view not painted yet, this frame: keys and squared distances from the centre */
const wantK: number[] = [], wantD: number[] = [];

/** the full-screen map: its canvas, size (device pixels) and pixels a CSS pixel, open or not; where it looks (local m,
 *  m a CSS pixel) and the level its tiles are; what it last drew */
let big: OffscreenCanvas | null = null;
let bctx: OffscreenCanvasRenderingContext2D | null = null;
let BW = 0, BH = 0, bRatio = 1, bigOpen = false, bigDirty = true;
let bx = 0, by = 0, bMpp = 3, bLevel = 3;
let bpx = NaN, bpy = NaN, bph = NaN;

/** the meter (instruments.ts): its canvas and size (device pixels), its redraws a second at most, when last; the vehicle's own screens: what is on them, pixels a pixel of the
 *  sheet, and where they are drawn */
const meter = new Meter();
let mcan: OffscreenCanvas | null = null, mctx: OffscreenCanvasRenderingContext2D | null = null, MW = 0, MH = 0, mHz = 30, mAt = 0, mDirty = true;
let glass: Glass | null = null, gScale = 1, gHz = 15, gAt = 0, gcv: OffscreenCanvas | null = null, gcx: OffscreenCanvasRenderingContext2D | null = null;
/** what the screens last showed: they rest while nothing on them has changed */
const gWas = new Float32Array(8);

/** the route: the roads (once asked for), the waypoint, the route's points (local m, x and y) and how far along it
 *  each is (m); the segment the player is on, how far along they are, how far off it, and since when (ms) */
let roads: Roads | null = null, roadsAsked = false;
let dest: { x: number; y: number } | null = null;
let rpts = new Float32Array(0), rcum = new Float32Array(0), rn = 0;
let rseg = 0, ralong = 0, roff = 0, offSince = -1, rpx = 0, rpy = 0;
/** how the route was found (1 driving, 0 on foot, -1 none yet), when (ms) and from where (local m), and what was last
 *  told of what is left */
let rDrive = -1, routedAt = -1e9, routedX = NaN, routedY = NaN, toldAt = 0, toldLeft = -1;
/** off the route by more than this (m) for ROUTE_LATE ms, it is found again (no more than once in ROUTE_EVERY ms, and
 *  only once they are ROUTE_MOVED m from where it was last found); this near the waypoint (m), they have arrived */
const OFF_DRIVE = 30, OFF_FOOT = 20, ROUTE_LATE = 900, ROUTE_EVERY = 1500, ROUTE_MOVED = 10, ARRIVE_DRIVE = 30, ARRIVE_FOOT = 12;
/** a place this far from any road (m) has no route */
const REACH = 3000;

// ---------------------------------------------------------------- loading
async function load(m: MinimapInit): Promise<void> {
  const t0 = performance.now();
  const [wasm, g, ov] = await Promise.all([init(), fetchContainer(m.dataRoot + m.ground), fetchContainer(m.dataRoot + m.overview)]);
  mem = wasm.memory;
  const info = (g.container.meta.grids as Record<string, { bounds: [number, number, number, number]; shape: [number, number]; res: number }>).ground;
  const [gh, gw] = info.shape;
  [X0, Y0, , Y1] = info.bounds;
  const md = new MapData(...info.bounds);
  // the ground straight into wasm's memory, whole as it comes or a band of rows at a time made coarser
  const f = md.ground_begin(gw, gh, info.res, m.groundRes), cells = g.container.u8('ground');
  const into = new Uint8Array(mem.buffer, md.ground_ptr(), f > 1 ? gw * f : gw * gh);
  if (f > 1) {
    for (let r = 0; r < Math.floor(gh / f); r++) { into.set(cells.subarray(r * f * gw, (r + 1) * f * gw)); md.ground_band(r); }
  } else into.set(cells);
  md.ground_end();
  res = md.ground_res();
  const c = ov.container, units = c.meta.units as Record<string, number>, none8 = new Uint8Array(0), none16 = new Uint16Array(0);
  const lines = (kind: number, k: string, cls: boolean, width: boolean) => md.add_lines(kind, units[k], c.u32(`${k}_len`), c.i32(`${k}_start`),
    c.u8(`${k}_dlo`), c.u8(`${k}_dhi`), cls ? c.u8(`${k}_cls`) : none8, width ? c.u16(`${k}_width`) : none16);
  lines(0, 'rd', true, true);
  lines(1, 'ww', true, false);
  lines(2, 'rl', false, false);
  lines(3, 'ae', true, true);
  md.build_index();
  map = md;
  signsIn();
  if (scheme) colour(scheme);
  tcan = new OffscreenCanvas(TILE, TILE);
  tctx = tcan.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;
  gcan = new OffscreenCanvas(260, 260);
  gctx = gcan.getContext('2d') as OffscreenCanvasRenderingContext2D;
  tctx.lineJoin = 'round';
  dirty = true;
  post({ type: 'ready', ms: performance.now() - t0, bytes: g.bytes + ov.bytes, held: md.held_bytes(), wasm: mem.buffer.byteLength, lines: md.lines(), res });
}

/** the city's pumps and workshops into wasm, once both are here */
function signsIn(): void { if (!signsAt) return; signs?.free(); signs = new Signs(signsAt); signsAt = null; dirty = bigDirty = gDirty = true; }

/** the roads for routes, the first time a waypoint is set: traffic.bin unpacked as it comes and fed to wasm a piece at
 *  a time until its roads are whole (the parked cars, wander points and the rest after them are never unpacked) */
async function loadRoads(): Promise<void> {
  const t0 = performance.now();
  if (!map) await new Promise<void>((r) => { const k = setInterval(() => { if (map) { clearInterval(k); r(); } }, 50); });
  const res = await fetch(dataRoot + 'traffic.bin');
  if (!res.ok) throw new Error(`traffic.bin: HTTP ${res.status}`);
  const packed = new Uint8Array(await res.arrayBuffer());
  // (a host that set Content-Encoding has unpacked it already)
  const body = packed[0] === 0x1f && packed[1] === 0x8b
    ? new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')) : new Blob([packed]).stream();
  const reader = body.getReader();
  const r = new Roads();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) throw new Error('traffic.bin ended before its roads');
    const k = r.feed(value);
    if (k < 0) throw new Error('traffic.bin is not a lane graph this build reads');
    if (k > 0) { void reader.cancel(); break; }
  }
  roads = r;
  post({ type: 'roads', ms: performance.now() - t0, held: r.held_bytes(), wasm: mem!.buffer.byteLength });
  if (dest) reroute(performance.now());
}

/** a scheme in: the ground's colour table, and every tile painted again (they go; the ones in view are painted
 *  again over the next frames, nearest first, within the frame's budget) */
function colour(s: MinimapScheme): void {
  scheme = s;
  voidCss = `rgb(${s.void.join(',')})`;
  routeClear = clear(s.route) ?? routeClear;
  edgeClear = s.routeEdge === 'none' || s.routeEdge === 'transparent' ? null : clear(s.routeEdge);
  if (!map) return;
  map.set_palette(new Uint8Array(s.land), new Uint8Array(s.built), new Uint8Array(s.void), 0.15, 0.6);
  for (const b of tiles.values()) b.close();
  tiles.clear();
  dirty = true;
  bigDirty = true;
  gDirty = true;
}

/** a CSS colour at no opacity (null if the canvas does not read it as one) */
function clear(css: string): string | null {
  parse ??= new OffscreenCanvas(1, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
  parse.fillStyle = '#010203';
  parse.fillStyle = css;
  const v = String(parse.fillStyle);
  if (v === '#010203' && css.toLowerCase() !== '#010203') return null;
  if (v.startsWith('#')) return `rgba(${parseInt(v.slice(1, 3), 16)},${parseInt(v.slice(3, 5), 16)},${parseInt(v.slice(5, 7), 16)},0)`;
  return v.replace(/,\s*[\d.]+\)$/, ',0)');
}

// ---------------------------------------------------------------- a tile
function paint(l: number, i: number, j: number): ImageBitmap {
  const md = map!, mm = mem!, mpp = 0.5 * 2 ** l, T = TILE * mpp, x = X0 + i * T, top = Y0 + (j + 1) * T;
  // the ground: a pixel's cells averaged; finer than a cell, the cells under the tile (and one round it) drawn up smooth
  if (mpp >= res) {
    const p = md.paint_ground(x, top, mpp, TILE, TILE);
    tctx.putImageData(new ImageData(new Uint8ClampedArray(mm.buffer, p, TILE * TILE * 4), TILE, TILE), 0, 0);
  } else {
    const c0 = Math.floor((x - X0) / res) - 1, r0 = Math.floor((Y1 - top) / res) - 1, n = Math.ceil(T / res) + 3;
    const gx = X0 + c0 * res, gy = Y1 - r0 * res, s = res / mpp;
    const p = md.paint_ground(gx, gy, res, n, n);
    gctx.putImageData(new ImageData(new Uint8ClampedArray(mm.buffer, p, n * n * 4), n, n), 0, 0);
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(gcan, 0, 0, n, n, (gx - x) / mpp, (top - gy) / mpp, n * s, n * s);
  }
  // the lines, a stroke a group (rivers and runways a stroke a width: theirs are their own)
  const nr = md.select(x, top, mpp, TILE, MASK[l], Math.max(3, (0.5 * WIDEST) / mpp + 1), 0.6);
  if (nr) {
    const pts = new Float32Array(mm.buffer, md.pts_ptr(), md.pts_len());
    const runs = new Uint32Array(mm.buffer, md.runs_ptr(), nr * 2), rw = new Float32Array(mm.buffer, md.run_w_ptr(), nr);
    const ends = new Uint32Array(mm.buffer, md.group_end_ptr(), NG);
    let r = 0;
    for (let g = 0; g < NG; g++) {
      const st = STYLES[g], end = ends[g];
      if (r >= end) continue;
      const own = st.own === true;
      tctx.strokeStyle = scheme!.lines[g];
      tctx.lineCap = st.cap;
      tctx.setLineDash(st.dash ?? NO_DASH);
      let w = -1;
      tctx.beginPath();
      for (; r < end; r++) {
        const px = Math.round(Math.max(st.min, (own && rw[r] > 0 ? rw[r] : st.m) / mpp) * 2) / 2;
        if (px !== w) {
          if (w > 0) { tctx.lineWidth = w; tctx.stroke(); tctx.beginPath(); }
          w = px;
        }
        const o = runs[r * 2] * 2, n = runs[r * 2 + 1];
        tctx.moveTo(pts[o], pts[o + 1]);
        for (let k = 1; k < n; k++) tctx.lineTo(pts[o + k * 2], pts[o + k * 2 + 1]);
      }
      tctx.lineWidth = w;
      tctx.stroke();
    }
  }
  return tcan.transferToImageBitmap();
}

/** the tiles of level l in columns i0..i1 and rows j0..j1 not painted yet, nearest (x, y) first, until `budget` ms
 *  have gone since t0 (one at least); true if some are still to paint */
function fill(l: number, i0: number, i1: number, j0: number, j1: number, x: number, y: number, t0: number, budget: number): boolean {
  const T = TILE * 0.5 * 2 ** l;
  wantK.length = 0; wantD.length = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const key = keyOf(l, i, j);
    if (tiles.has(key)) continue;
    const ex = X0 + (i + 0.5) * T - x, ey = Y0 + (j + 0.5) * T - y;
    wantK.push(key); wantD.push(ex * ex + ey * ey);
  }
  for (let n = 0; n < wantK.length; n++) {
    if (n > 0 && performance.now() - t0 > budget) return true;
    let b = n;
    for (let m = n + 1; m < wantK.length; m++) if (wantD[m] < wantD[b]) b = m;
    const key = wantK[b];
    wantK[b] = wantK[n]; wantD[b] = wantD[n];
    const j = (key % 8192) - 4096, i = (Math.floor(key / 8192) % 8192) - 4096;
    const p0 = performance.now();
    tiles.set(key, paint(l, i, j));
    const ms = performance.now() - p0;
    stats.paints++;
    stats.paintMs += (ms - stats.paintMs) * 0.1;
    stats.paintMax = Math.max(stats.paintMax, ms);
  }
  return false;
}

/** the tiles of level l in columns i0..i1 and rows j0..j1 onto c, whose transform puts (x, y) at its origin in metres
 *  (north up); a coarser tile's part where one is not painted yet */
function lay(c: OffscreenCanvasRenderingContext2D, l: number, i0: number, i1: number, j0: number, j1: number, x: number, y: number): void {
  const lm = 0.5 * 2 ** l, T = TILE * lm, over = lm * 0.5;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const key = keyOf(l, i, j), left = X0 + i * T - x, top = y - (Y0 + (j + 1) * T);
    const bmp = tiles.get(key);
    if (bmp) {
      tiles.delete(key);
      tiles.set(key, bmp);
      c.drawImage(bmp, left, top, T + over, T + over);
      continue;
    }
    for (let up = 1; up <= 3 && l + up < LEVELS; up++) {
      const f = 2 ** up, pi = Math.floor(i / f), pj = Math.floor(j / f), pk = keyOf(l + up, pi, pj), pb = tiles.get(pk);
      if (!pb) continue;
      const sub = TILE / f;
      c.drawImage(pb, (i - pi * f) * sub, (f - 1 - (j - pj * f)) * sub, sub, sub, left, top, T + over, T + over);
      break;
    }
  }
}

/** the least recently drawn tiles past the bound go (never one drawn this frame: the bound is more than a view) */
function evict(): void {
  while (tiles.size > cap) {
    const old = tiles.keys().next().value as number;
    tiles.get(old)!.close();
    tiles.delete(old);
  }
}

// ---------------------------------------------------------------- the route
/** find the route from where the player is to the waypoint (driving by the one-way streets; if they allow none,
 *  either way) */
function reroute(t: number): void {
  if (!dest || !pose) return;
  if (!roads) {
    if (!roadsAsked) {
      roadsAsked = true;
      loadRoads().catch((err: unknown) => { roadsAsked = false; post({ type: 'error', message: `roads: ${String(err)}` }); });
    }
    return;
  }
  const mode = pose[MM.drive], drive = mode > 0, x = pose[MM.x], y = pose[MM.y], t0 = performance.now();
  let n = roads.route(x, y, dest.x, dest.y, mode, REACH, 1);
  let visited = roads.visited();
  if (!n && drive) { n = roads.route(x, y, dest.x, dest.y, 0, REACH, 1); visited += roads.visited(); }
  const ms = performance.now() - t0;
  rn = n;
  if (rpts.length < n * 2) { rpts = new Float32Array(n * 2 + 256); rcum = new Float32Array(n + 128); }
  if (n) {
    rpts.set(new Float32Array(mem!.buffer, roads.pts_ptr(), n * 2));
    rcum[0] = 0;
    for (let k = 1; k < n; k++) rcum[k] = rcum[k - 1] + Math.hypot(rpts[k * 2] - rpts[k * 2 - 2], rpts[k * 2 + 1] - rpts[k * 2 - 1]);
  }
  rseg = 0; offSince = -1;
  project(x, y);
  rDrive = drive ? 1 : 0;
  routedAt = t; routedX = x; routedY = y;
  const length = n ? rcum[n - 1] : 0;
  toldAt = t; toldLeft = length;
  post({ type: 'route', ok: n > 0, length, left: length, ms, visited });
  dirty = true; bigDirty = true;
}

/** a frame: where the player is along the route (the segments round the last one), whether they have left it, changed
 *  between driving and walking, or arrived; what is left told now and then */
function follow(t: number): void {
  if (!dest || !pose) return;
  const x = pose[MM.x], y = pose[MM.y], drive = pose[MM.drive] > 0;
  // arrived (in the air, only once low over it)
  if (Math.hypot(x - dest.x, y - dest.y) < (drive ? ARRIVE_DRIVE : ARRIVE_FOOT) && pose[MM.agl] < 60) {
    dest = null; rn = 0;
    post({ type: 'arrived' });
    dirty = true; bigDirty = true;
    return;
  }
  if (!roads || (rDrive >= 0 && (drive ? 1 : 0) !== rDrive && t - routedAt > ROUTE_EVERY)) { reroute(t); return; }
  const moved = Math.hypot(x - routedX, y - routedY) > ROUTE_MOVED;
  if (rn < 2) { if (rDrive < 0 || (t - routedAt > ROUTE_EVERY * 4 && moved)) reroute(t); return; }
  project(x, y);
  // off it for long enough, and moved since it was found (the ground under them: from the air, once over it)
  if (roff > (drive ? OFF_DRIVE : OFF_FOOT) + Math.max(0, pose[MM.agl]) * 0.5) {
    if (offSince < 0) offSince = t;
    if (t - offSince > ROUTE_LATE && t - routedAt > ROUTE_EVERY && moved) { reroute(t); return; }
  } else offSince = -1;
  const left = rcum[rn - 1] - ralong + Math.hypot(rpts[rn * 2 - 2] - dest.x, rpts[rn * 2 - 1] - dest.y);
  if (t - toldAt > 500 && Math.abs(left - toldLeft) > 5) {
    toldAt = t; toldLeft = left;
    post({ type: 'route', ok: true, length: rcum[rn - 1], left, ms: 0, visited: 0 });
  }
}

/** where (x, y) is along the route: the nearest of the segments round the last one (two back, forty on), the point
 *  on it, how far along the route that is and how far off (m) */
function project(x: number, y: number): void {
  if (rn < 2) { rpx = x; rpy = y; ralong = 0; roff = 0; return; }
  let best = Infinity, bk = rseg, bu = 0;
  for (let k = Math.max(0, rseg - 2), k1 = Math.min(rn - 2, rseg + 40); k <= k1; k++) {
    const ax = rpts[k * 2], ay = rpts[k * 2 + 1], ex = rpts[k * 2 + 2] - ax, ey = rpts[k * 2 + 3] - ay;
    const l2 = ex * ex + ey * ey, u = l2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
    const d = Math.hypot(x - ax - ex * u, y - ay - ey * u);
    if (d < best) { best = d; bk = k; bu = u; }
  }
  rseg = bk;
  rpx = rpts[bk * 2] + (rpts[bk * 2 + 2] - rpts[bk * 2]) * bu;
  rpy = rpts[bk * 2 + 1] + (rpts[bk * 2 + 3] - rpts[bk * 2 + 1]) * bu;
  ralong = rcum[bk] + (rcum[bk + 1] - rcum[bk]) * bu;
  roff = best;
}

/** the route onto c, whose transform puts (x, y) at its origin in metres (north up, y down) and draws k device pixels
 *  a metre: the whole of it, from where it was found to the waypoint, a thick line (and its edge, if the scheme has
 *  one) faded out round the player's arrow at device pixel (px, py); dotted where the player or the waypoint is off
 *  the roads. b device pixels a CSS pixel, f the line's size against the minimap's. The path is laid in metres, then
 *  stroked in device pixels, so the widths and the fade are the screen's */
function drawRoute(c: OffscreenCanvasRenderingContext2D, x: number, y: number, k: number, b: number, px: number, py: number, f: number): void {
  if (!dest || rn < 2) return;
  const sc = scheme!;
  c.beginPath();
  c.moveTo(rpts[0] - x, y - rpts[1]);
  for (let n = 1; n < rn; n++) c.lineTo(rpts[n * 2] - x, y - rpts[n * 2 + 1]);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.setLineDash(NO_DASH);
  if (edgeClear) {
    c.strokeStyle = faded(c, sc.routeEdge, edgeClear, px, py, b * f);
    c.lineWidth = ROUTE_EDGE * b * f;
    c.stroke();
  }
  c.strokeStyle = faded(c, sc.route, routeClear, px, py, b * f);
  c.lineWidth = ROUTE_W * b * f;
  c.stroke();
  c.restore();
  // off the roads at either end (the waypoint off the road, the player away from the route): dotted, thin, faded the
  // same round the arrow
  const ex = rpts[rn * 2 - 2], ey = rpts[rn * 2 - 1], toPin = Math.hypot(dest.x - ex, dest.y - ey) * k > 4 * b, toRoute = roff * k > 6 * b;
  if (!toPin && !toRoute) return;
  c.beginPath();
  if (toPin) { c.moveTo(ex - x, y - ey); c.lineTo(dest.x - x, y - dest.y); }
  if (toRoute) { c.moveTo(pose![MM.x] - x, y - pose![MM.y]); c.lineTo(rpx - x, y - rpy); }
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.lineCap = 'round';
  c.setLineDash([CONNECT_DASH[0] * b * f, CONNECT_DASH[1] * b * f]);
  c.lineWidth = 2.5 * b * f;
  c.strokeStyle = faded(c, sc.route, routeClear, px, py, b * f);
  c.stroke();
  c.restore();
}

/** a colour fading to `none` towards device pixel (px, py): clear within FADE_IN of it, whole from FADE_OUT (CSS pixels
 *  times s) */
function faded(c: OffscreenCanvasRenderingContext2D, css: string, none: string, px: number, py: number, s: number): CanvasGradient {
  const g = c.createRadialGradient(px, py, FADE_IN * s, px, py, FADE_OUT * s);
  g.addColorStop(0, none);
  g.addColorStop(1, css);
  return g;
}

/** the waypoint's pin at device pixel (px, py), r its radius */
function drawPin(c: OffscreenCanvasRenderingContext2D, px: number, py: number, r: number, b: number): void {
  const sc = scheme!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.beginPath();
  c.arc(px, py, r, 0, Math.PI * 2);
  c.fillStyle = sc.pin;
  c.fill();
  c.lineWidth = 2 * b;
  c.strokeStyle = sc.pinEdge;
  c.stroke();
  c.beginPath();
  c.arc(px, py, r * 0.32, 0, Math.PI * 2);
  c.fillStyle = sc.pinEdge;
  c.fill();
}

// ---------------------------------------------------------------- the pumps, chargers, workshops, train stations, airport and mall
/** their signs (src/services/map.ts SIGN): a tile of a colour with a white picture on it, in a box of 16 by 16 (the workshop's the panel's own: src/services/panel.ts, 24 by 24). Each is painted once a size and
 *  kept; the map only lays it down */
const SIGNS: { fill: string; path: string; box: number; line?: string }[] = [
  { fill: '#d9541e', box: 16, path: 'M3 14V3.4Q3 2 4.4 2H8.4Q9.8 2 9.8 3.4V14ZM4.6 3.7V6.9H8.2V3.7Z', line: 'M9.8 8.2h.7q1.1 0 1.1 1.1v2.2q0 1.1.95 1.1t.95-1.1V6.1L11.4 4' },
  { fill: '#1a8f9c', box: 16, path: 'M9.6 1.2 3.4 9.1h3.9L6.2 14.8 12.6 6.6H8.6z' },
  { fill: '#2f6fd0', box: 24, path: 'M14.5 6.2a4.2 4.2 0 0 0-5.6 5.2L3.6 16.7a1.9 1.9 0 0 0 2.7 2.7l5.3-5.3a4.2 4.2 0 0 0 5.2-5.6l-2.5 2.5-2.3-.4-.4-2.3z' },
  // a train from the front, an aircraft from above, a shopping bag
  { fill: '#2e8b4f', box: 16, path: 'M5 1.6H11Q13 1.6 13 3.6V10Q13 12 11 12H5Q3 12 3 10V3.6Q3 1.6 5 1.6ZM4.7 3.9V7.3H11.3V3.9ZM4.9 8.7V10.3H6.5V8.7ZM9.5 8.7V10.3H11.1V8.7Z', line: 'M5.2 12.4 4 14.4M10.8 12.4 12 14.4' },
  { fill: '#28406e', box: 16, path: 'M8 .9Q8.9 1.3 8.9 3V6L15 9.7V11.1L8.9 9.3V12.6L10.7 13.9V15L8 14.3 5.3 15V13.9L7.1 12.6V9.3L1 11.1V9.7L7.1 6V3Q7.1 1.3 8 .9Z' },
  { fill: '#b8357d', box: 16, path: 'M2.9 5.6H13.1L13.9 14.3H2.1Z', line: 'M5.5 5.4V4.3Q5.5 1.8 8 1.8T10.5 4.3V5.4' },
];
let signs: Signs | null = null, signsAt: Float32Array | null = null;
const signCut = new Map<number, OffscreenCanvas>();
/** which of the nearest the player needs (a bit a sign): a pump or a charger with the tank low, a workshop with a wheel gone or the engine failing. Those stay on the minimap's rim */
let need = 0;
function needs(p: Float32Array): number {
  if (p[MM.kind] <= 0) return 0; const w = p[MM.warn];
  return (p[MM.fuel] < LOW_FUEL ? (w & WARN.electric ? 1 << SIGN.charge : w & WARN.burns ? 1 << SIGN.fuel : 0) : 0) | (w & (WARN.stop | WARN.tyre) ? 1 << SIGN.shop : 0);
}
/** a sign's picture, `s` device pixels a side with its edge */
function signOf(k: number, s: number): OffscreenCanvas {
  const key = k * 1024 + s; let cut = signCut.get(key); if (cut) return cut;
  if (signCut.size > 40) signCut.clear();
  cut = new OffscreenCanvas(s, s); const c = cut.getContext('2d') as OffscreenCanvasRenderingContext2D, g = SIGNS[k], e = Math.max(1, s * 0.07), i = (s - 2 * e) * 0.8;
  c.beginPath(); c.roundRect(e / 2, e / 2, s - e, s - e, s * 0.27); c.fillStyle = g.fill; c.fill(); c.lineWidth = e; c.strokeStyle = 'rgba(255,255,255,.92)'; c.stroke();
  c.translate((s - i) / 2, (s - i) / 2); c.scale(i / g.box, i / g.box); c.fillStyle = c.strokeStyle = '#fff'; c.fill(new Path2D(g.path), 'evenodd'); if (g.line) { c.lineWidth = 1.5; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(new Path2D(g.line)); } else { c.lineWidth = g.box * 0.04; c.lineJoin = 'round'; c.stroke(new Path2D(g.path)); }
  signCut.set(key, cut); return cut;
}
/** the signs of a view onto c: (cx, cy) the device pixel where the city's (x, y) is, `k` device pixels a metre, turned by `cs`, `sn` (the map's own turn); `w`, `e`, `s`, `n` how far the view reaches from there (device
 *  pixels); `size` a sign's side; `rim` puts a nearest one off the view on its edge (null: it is not shown), of the kinds in `which` (a bit each); `big`: the whole window's, those larger and with how far they are */
function drawSigns(c: OffscreenCanvasRenderingContext2D, x: number, y: number, k: number, cx: number, cy: number, cs: number, sn: number, w: number, e: number, s: number, n: number, size: number, b: number, rim: ((ux: number, uy: number) => number) | null, which: number, dots: boolean, big: boolean): void {
  if (!signs || !pose) return;
  const m = size / k, count = signs.view(x - w / k - m, y - s / k - m, x + e / k + m, y + n / k + m, pose[MM.x], pose[MM.y]), at = new Float32Array(mem!.buffer, signs.ptr(), count * 3);
  const px = cx + (pose[MM.x] - x) * k, py = cy + (y - pose[MM.y]) * k;
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < count; i++) {
    const q = at[i * 3 + 2], near = q >= SIGN.nearest, kind = near ? q - SIGN.nearest : q, mx = (at[i * 3] - x) * k, my = (y - at[i * 3 + 1]) * k; let sx = mx * cs + my * sn, sy = -mx * sn + my * cs, z = size;
    if (dots && kind === SIGN.fuel && !near) { c.beginPath(); c.arc(cx + sx, cy + sy, 2.4 * b, 0, Math.PI * 2); c.fillStyle = SIGNS[kind].fill; c.fill(); continue; }
    if (near && which & (1 << kind)) {
      z = big ? size * 1.25 : size; const d = Math.hypot(sx, sy), lim = rim && d > 0 ? rim(sx / d, sy / d) : Infinity;
      if (d > lim) { sx *= lim / d; sy *= lim / d; z = big ? size : size * 0.9; }
    }
    z = Math.round(z); c.drawImage(signOf(kind, z), Math.round(cx + sx - z / 2), Math.round(cy + sy - z / 2));
    // (how far it is, where that is clear of the player's arrow: from far out the nearest lie under it)
    if (near && big && which & (1 << kind) && Math.hypot(cx + sx - px, cy + sy - py) > 42 * b) {
      const d = Math.hypot(at[i * 3] - pose[MM.x], at[i * 3 + 1] - pose[MM.y]), t = d < 950 ? `${d < 100 ? Math.round(d / 10) * 10 : Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`, tx = cx + sx, ty = cy + sy + z / 2 + 8 * b;
      c.font = `650 ${11.5 * b}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 3.5 * b; c.strokeStyle = 'rgba(12,15,18,.85)'; c.strokeText(t, tx, ty); c.fillStyle = '#fff'; c.fillText(t, tx, ty);
    }
  }
}

/** the player's arrow at device pixel (px, py), turned by a (rad, clockwise from up); b device pixels a CSS pixel */
function drawArrow(c: OffscreenCanvasRenderingContext2D, px: number, py: number, a: number, b: number): void {
  const ca = Math.cos(a) * b, sa = Math.sin(a) * b, sc = scheme!;
  c.setTransform(ca, sa, -sa, ca, px, py);
  c.beginPath();
  c.moveTo(0, -8.5); c.lineTo(6.5, 7); c.lineTo(0, 3.2); c.lineTo(-6.5, 7);
  c.closePath();
  c.fillStyle = sc.arrow;
  c.fill();
  c.lineWidth = 2;
  c.lineJoin = 'round';
  c.strokeStyle = sc.arrowEdge;
  c.stroke();
}

// ---------------------------------------------------------------- a frame
function frame(t: number): void {
  if (!running) return;
  raf(frame);
  const dt = Math.min(0.1, (t - (lastT || t)) / 1000);
  lastT = t;
  if (!map || !pose || !scheme) return;
  follow(t);
  if (bigOpen) { if (bctx && BW > 0) frameBig(); return; }
  if (mctx && MW > 0 && pose[MM.kind] > 0 && t - mAt >= 1000 / mHz - 2) {
    const t0 = performance.now();
    if (meter.draw(mctx, MW, MH, pose, mDirty)) { stats.meters++; stats.meterMs += (performance.now() - t0 - stats.meterMs) * 0.1; }
    mAt = t; mDirty = false;
  }
  if (glass && t - gAt >= 1000 / gHz - 2) { gAt = t; frameGlass(dt); }
  if (!ctx || W <= 0) return;
  const p = pose, force = p[MM.force] > 0, now = needs(p);
  if (now !== need) { need = now; dirty = true; }
  // the scale: closer on foot, further out with speed and height (m a CSS pixel), eased
  const target = Math.min(48, Math.max(1.1, 1.1 + p[MM.speed] * 0.045 + Math.max(0, p[MM.agl]) * 0.02));
  logMpp += (Math.log(target) - logMpp) * (1 - Math.exp(-dt * 2.5));
  if (hz > 0 && t - drawnAt < 1000 / hz - 2 && !force) return;
  const mpp = Math.exp(logMpp), x = p[MM.x], y = p[MM.y], h = p[MM.camHeading], ph = p[MM.heading];
  // nothing moved by a tenth of a pixel, turned or zoomed: nothing to draw
  const devM = mpp / ratio;
  if (!force && !dirty && Math.hypot(x - dx, y - dy) < devM * 0.1 && Math.abs(h - dh) < 0.001 && Math.abs(ph - dph) < 0.002 && Math.abs(mpp / dm - 1) < 0.001) return;
  dx = x; dy = y; dh = h; dph = ph; dm = mpp; drawnAt = t;
  dirty = false;
  draw(x, y, h, ph, mpp);
}

/** the vehicle's own screens: redrawn when a number on them or the place on their map has changed, and handed to the page as a picture */
function frameGlass(dt: number): void {
  const p = pose!, now = [Math.round(Math.abs(p[MM.along]) * 3.6), Math.round(p[MM.revs] * 120), p[MM.gear], Math.round(p[MM.heading] * 200), Math.round(p[MM.x] * 2), Math.round(p[MM.y] * 2), Math.floor(p[MM.hour] * 60), Math.round(p[MM.toGo] / 10)];
  let same = !gDirty && !dirty;
  for (let k = 0; k < now.length; k++) { if (now[k] !== gWas[k]) same = false; gWas[k] = now[k]; }
  if (same) return;
  const t0 = performance.now(), g = glass!;
  gMore = false;
  // (closer than the minimap: a screen in a car shows the next turns)
  gLog += (Math.log(Math.min(6, 0.9 + Math.abs(p[MM.along]) * 0.07)) - gLog) * (1 - Math.exp(-Math.max(dt, 1 / gHz) * 2));
  drawGlass(gcx!, g, gScale, p, (x, y, w, h, r, b) => mapIn(gcx!, x, y, w, h, r, b, Math.exp(gLog), t0));
  gDirty = gMore;
  const picture = gcv!.transferToImageBitmap();
  post({ type: 'glass', picture }, [picture]);
  stats.glasses++; stats.glassMs += (performance.now() - t0 - stats.glassMs) * 0.1;
}
let gDirty = true, gMore = false, gLog = 0;

/** the map in a box of somebody's screen, the way ahead up, the vehicle low in it; `b` device pixels a pixel of its own, `mpp` metres one of those */
function mapIn(c: OffscreenCanvasRenderingContext2D, X: number, Y: number, w: number, h: number, r: number, b: number, mpp: number, t0: number): void {
  const p = pose!, x = p[MM.x], y = p[MM.y], hd = p[MM.heading], devM = mpp / b, k = 1 / devM, cx = X + w / 2, cy = Y + h * 0.7, cs = Math.cos(hd), sn = Math.sin(hd);
  const l = Math.max(0, Math.min(LEVELS - 1, Math.round(Math.log2(devM / 0.5)))), T = TILE * 0.5 * 2 ** l;
  let wx = 0, ex = 0, wy = 0, ny = 0;
  for (let q = 0; q < 4; q++) { const ax = q & 1 ? w / 2 : -w / 2, ay = q & 2 ? h * 0.3 : -h * 0.7, e = ax * cs - ay * sn, n = -ax * sn - ay * cs; wx = Math.max(wx, -e); ex = Math.max(ex, e); wy = Math.max(wy, -n); ny = Math.max(ny, n); }
  const i0 = Math.floor((x - wx / k - X0) / T), i1 = Math.floor((x + ex / k - X0) / T), j0 = Math.floor((y - wy / k - Y0) / T), j1 = Math.floor((y + ny / k - Y0) / T);
  cap = Math.max(cap, Math.ceil(1.25 * (i1 - i0 + 2) * (j1 - j0 + 2)));
  if (fill(l, i0, i1, j0, j1, x, y, t0, 6)) gMore = true;
  c.save();
  c.beginPath(); c.roundRect(X, Y, w, h, r); c.clip();
  c.fillStyle = voidCss; c.fillRect(X, Y, w, h);
  c.translate(cx, cy); c.rotate(-hd); c.scale(k, k);
  lay(c, l, i0, i1, j0, j1, x, y);
  drawRoute(c, x, y, k, b * 0.75, cx, cy, 1);
  drawSigns(c, x, y, k, cx, cy, cs, sn, wx, ex, wy, ny, Math.round(11 * b), b, null, 0, false, false);
  if (dest) { const mx = (dest.x - x) * k, my = (y - dest.y) * k; drawPin(c, cx + mx * cs + my * sn, cy - mx * sn + my * cs, 5 * b, b * 0.75); }
  drawArrow(c, cx, cy, 0, b * 0.95);
  c.restore();
  evict();
}

/** how far from the player the rim is, the way (`ux`, `uy`) on the screen: of a sheet of half sizes `hw`, `hh` with corners round by `r` (a disc: all three the same), its middle
 *  `off` below the player */
function rimAt(ux: number, uy: number, hw: number, hh: number, r: number, off: number): number {
  const tx = ux > 1e-6 ? hw / ux : ux < -1e-6 ? -hw / ux : Infinity, ty = uy > 1e-6 ? (off + hh) / uy : uy < -1e-6 ? (off - hh) / uy : Infinity, t = Math.min(tx, ty);
  const qx = ux * t, qy = uy * t - off, kx = Math.abs(qx) - (hw - r), ky = Math.abs(qy) - (hh - r);
  if (kx <= 0 || ky <= 0) return t;
  // (in a corner: where the way meets its round)
  const ox = Math.sign(qx) * (hw - r), oy = Math.sign(qy) * (hh - r) + off, m = ux * ox + uy * oy, d = m * m - (ox * ox + oy * oy - r * r);
  return d > 0 ? m + Math.sqrt(d) : m;
}

function draw(x: number, y: number, h: number, ph: number, mpp: number): void {
  const c = ctx!, t0 = performance.now(), devM = mpp / ratio, k = 1 / devM;
  // the level whose pixels are nearest the screen's (drawn at 0.7 to 1.4 of their size), held for a margin
  const want = Math.log2(devM / 0.5);
  if (Math.abs(want - level) > 0.65) level = Math.max(0, Math.min(LEVELS - 1, Math.round(want)));
  const T = TILE * 0.5 * 2 ** level;
  // on foot a disc, the player at its centre; in a vehicle a wide sheet with round corners, the player low on it so that more of the way ahead shows (Kobina, 1 Jan
  // 2027). Its rim inset by the north badge's radius so the badge can sit on it
  const b = ratio, wide = isWide(W, H), cx = W / 2, cy = wide ? H * 0.68 : H / 2, hw = (wide ? W : Math.min(W, H)) / 2 - 8.5 * b, hh = Math.min(W, H) / 2 - 8.5 * b, R = wide ? 15 * b : hw;
  const cs = Math.cos(h), sn = Math.sin(h);
  // the tiles under it (the disc's radius on the map whichever way it is turned, the sheet's corners as it is turned); the missing ones painted first, nearest
  // the centre first, within 6 ms (one at least)
  let wx = hw, ex = hw, wy = hw, ny0 = hw;
  if (wide) {
    wx = ex = wy = ny0 = 0;
    for (let q = 0; q < 4; q++) { const ax = q & 1 ? hw : -hw, ay = H / 2 - cy + (q & 2 ? hh : -hh), e = ax * cs - ay * sn, n = -ax * sn - ay * cs; wx = Math.max(wx, -e); ex = Math.max(ex, e); wy = Math.max(wy, -n); ny0 = Math.max(ny0, n); }
  }
  const i0 = Math.floor((x - wx / k - X0) / T), i1 = Math.floor((x + ex / k - X0) / T);
  const j0 = Math.floor((y - wy / k - Y0) / T), j1 = Math.floor((y + ny0 / k - Y0) / T);
  if (fill(level, i0, i1, j0, j1, x, y, t0, 6)) dirty = true;
  // the map, turned so the camera looks up the screen, inside the disc
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.save();
  c.beginPath();
  c.roundRect(W / 2 - hw, H / 2 - hh, hw * 2, hh * 2, R);
  c.clip();
  c.fillStyle = voidCss;
  c.fillRect(0, 0, W, H);
  c.translate(cx, cy);
  c.rotate(-h);
  c.scale(k, k);
  lay(c, level, i0, i1, j0, j1, x, y);
  drawRoute(c, x, y, k, b, cx, cy, 1);
  drawSigns(c, x, y, k, cx, cy, cs, sn, wx, ex, wy, ny0, Math.round(15 * b), b, (ux, uy) => rimAt(ux, uy, hw - 9 * b, hh - 9 * b, Math.max(1, R - 9 * b), H / 2 - cy), need, false, false);
  c.restore();
  // the waypoint: where it is, or on the rim the way it lies (smaller)
  if (dest) {
    const mx = (dest.x - x) * k, my = (y - dest.y) * k, d = Math.hypot(mx, my), sx = mx * cs + my * sn, sy = -mx * sn + my * cs, lim = d > 0 ? rimAt(sx / d, sy / d, hw - 7 * b, hh - 7 * b, Math.max(1, R - 7 * b), H / 2 - cy) : 1, f = d > lim ? lim / d : 1;
    drawPin(c, cx + sx * f, cy + sy * f, (f < 1 ? 4.5 : 6) * b, b);
  }
  // the player: an arrow at the centre, turned by how they face against the camera
  drawArrow(c, cx, cy, ph - h, b);
  const sc = scheme!;
  // the rim
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.beginPath();
  c.roundRect(W / 2 - hw, H / 2 - hh, hw * 2, hh * 2, R);
  c.lineWidth = 3 * b;
  c.strokeStyle = sc.rim;
  c.stroke();
  // north: a badge on the rim where north lies
  const nr = rimAt(-sn, -cs, hw, hh, R, H / 2 - cy), nx = cx - sn * nr, ny = cy - cs * nr;
  c.beginPath();
  c.arc(nx, ny, 7.5 * b, 0, Math.PI * 2);
  c.fillStyle = sc.badge;
  c.fill();
  c.fillStyle = sc.badgeText;
  c.font = `700 ${10 * b}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('N', nx, ny + 0.5 * b);
  evict();
  stats.draws++;
  stats.drawMs += (performance.now() - t0 - stats.drawMs) * 0.1;
  stats.level = level;
  stats.mpp = mpp;
}

/** the full-screen map: north up, where the page says it looks; redrawn when that, the route, the player or a tile
 *  painted changes */
function frameBig(): void {
  const p = pose!, x = p[MM.x], y = p[MM.y], ph = p[MM.heading], devM = bMpp / bRatio;
  if (!bigDirty && Math.hypot(x - bpx, y - bpy) < devM * 0.5 && Math.abs(ph - bph) < 0.01) return;
  bpx = x; bpy = y; bph = ph;
  bigDirty = false;
  const c = bctx!, t0 = performance.now(), k = 1 / devM, b = bRatio;
  const want = Math.log2(devM / 0.5);
  if (Math.abs(want - bLevel) > 0.65) bLevel = Math.max(0, Math.min(LEVELS - 1, Math.round(want)));
  const T = TILE * 0.5 * 2 ** bLevel, hw = (BW / 2) / k, hh = (BH / 2) / k;
  const i0 = Math.floor((bx - hw - X0) / T), i1 = Math.floor((bx + hw - X0) / T);
  const j0 = Math.floor((by - hh - Y0) / T), j1 = Math.floor((by + hh - Y0) / T);
  if (fill(bLevel, i0, i1, j0, j1, bx, by, t0, 8)) bigDirty = true;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = voidCss;
  c.fillRect(0, 0, BW, BH);
  c.setTransform(k, 0, 0, k, BW / 2, BH / 2);
  lay(c, bLevel, i0, i1, j0, j1, bx, by);
  // (the route and the arrow a third larger than on the minimap: the main roads are wider here)
  const ax = BW / 2 + (x - bx) * k, ay = BH / 2 + (by - y) * k;
  drawRoute(c, bx, by, k, b, ax, ay, 1.3);
  // (the pumps, chargers and workshops: pictures, or the pumps as dots from far out; the nearest of each larger, with how far it is, on the window's edge where it lies off it. The bar along the foot is kept clear)
  drawSigns(c, bx, by, k, BW / 2, BH / 2, 1, 0, BW / 2, BW / 2, BH / 2, BH / 2, Math.round(19 * b), b, (ux, uy) => rimAt(ux, uy, BW / 2 - 24 * b, BH / 2 - 56 * b, 1, 0), 7, bMpp >= 14, true);
  if (dest) drawPin(c, BW / 2 + (dest.x - bx) * k, BH / 2 + (by - dest.y) * k, 8 * b, b);
  drawArrow(c, ax, ay, ph, b * 1.3);
  evict();
}

/** whether anything is there to draw on */
const wanted = (): boolean => W > 0 || bigOpen || MW > 0 || glass !== null;

function wake(): void {
  if (running || !wanted()) return;
  running = true;
  lastT = 0;
  raf(frame);
}

scope.onmessage = (e: MessageEvent<MinimapRequest>) => {
  const m = e.data;
  if (m.type === 'init') {
    canvas = m.canvas;
    ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.imageSmoothingQuality = 'medium';
    pose = new Float32Array(m.pose);
    hz = m.hz;
    dataRoot = m.dataRoot;
    colour(m.scheme);
    load(m).catch((err: unknown) => post({ type: 'error', message: String(err) }));
  } else if (m.type === 'size') {
    // (hidden, the frames stop: the editor's own view, a page that is not drawn)
    W = m.w; H = m.h; ratio = m.ratio;
    if (canvas && W > 0) {
      canvas.width = W;
      canvas.height = H;
      cap = Math.max(cap, tileCap(W, H));
      if (!bigOpen) cap = tileCap(W, H);
      dirty = true;
      wake();
    } else if (!wanted()) running = false;
  } else if (m.type === 'meterCanvas') {
    mcan = m.canvas;
    mctx = mcan.getContext('2d') as OffscreenCanvasRenderingContext2D;
    instrumentFont(m.font).then(() => { mDirty = true; gDirty = true; }, (err: unknown) => post({ type: 'error', message: `instruments' font: ${String(err)}` }));
  } else if (m.type === 'meter') {
    MW = m.w; MH = m.h; mHz = m.hz; mDirty = true;
    if (mcan && MW > 0) { mcan.width = MW; mcan.height = MH; wake(); } else if (!wanted()) running = false;
  } else if (m.type === 'glass') {
    glass = m.glass; gScale = m.scale; gHz = m.hz; gDirty = true; gAt = 0;
    if (glass) {
      // (a picture of it is taken away each time, and the canvas kept)
      const w = Math.round(glass.w * gScale), h = Math.round(glass.h * gScale);
      gcv ??= new OffscreenCanvas(w, h);
      if (gcv.width !== w || gcv.height !== h) { gcv.width = w; gcv.height = h; }
      gcx ??= gcv.getContext('2d') as OffscreenCanvasRenderingContext2D;
      gcx.imageSmoothingQuality = 'medium';
      wake();
    } else if (!wanted()) running = false;
  } else if (m.type === 'scheme') {
    colour(m.scheme);
  } else if (m.type === 'route') {
    dest = m.to;
    rn = 0; rDrive = -1;
    if (dest) reroute(performance.now());
    dirty = true; bigDirty = true;
  } else if (m.type === 'signs') {
    signsAt = m.at; if (mem) signsIn();
  } else if (m.type === 'bigCanvas') {
    big = m.canvas;
    bctx = big.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;
  } else if (m.type === 'big') {
    // open: the tiles' bound takes in its view; shut: its canvas emptied and the bound back to the minimap's
    bigOpen = m.w > 0;
    BW = m.w; BH = m.h; bRatio = m.ratio;
    if (big) { big.width = Math.max(1, BW); big.height = Math.max(1, BH); }
    if (bctx) bctx.imageSmoothingQuality = 'medium';
    cap = bigOpen ? tileCap(W, H) + bigTileCap(BW, BH) : tileCap(W, H);
    if (!bigOpen) { evict(); dirty = true; mDirty = true; gDirty = true; if (!wanted()) running = false; }
    bigDirty = true;
    wake();
  } else if (m.type === 'bigView') {
    bx = m.x; by = m.y; bMpp = m.mpp;
    bigDirty = true;
  } else if (m.type === 'stats') {
    stats.tiles = tiles.size;
    stats.cap = cap;
    stats.routePts = rn; stats.routeSeg = rseg; stats.routeOff = roff;
    post({ type: 'stats', stats });
  }
};
