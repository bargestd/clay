// The minimap's worker (its page side: src/ui/minimap.ts). It owns the minimap's canvas, handed over as an
// OffscreenCanvas, and draws it on its own animation frames: the page's main thread writes where the view is into
// shared memory once a frame and does nothing else for it. The map is painted here as tiles of 256 pixels at eight
// scales (0.5 to 64 m a pixel) from what the game has already downloaded, the ground classes (ground.bin) and the
// overview's roads, waterways, railways and runways (overview.bin); wasm/accra-map holds them and does the work per
// cell and per point, this file makes the canvas calls. The tiles are kept in a bounded cache, the least recently drawn
// going first; one not painted yet is stood in for by a coarser one while a few are painted a frame, within a budget.
// Nothing is redrawn while the view stands still.
import init, { MapData } from '../wasm/map/accra_map.js';
import { fetchContainer } from '../data/container';
import { MM, TILE, tileCap, type MinimapAnswer, type MinimapInit, type MinimapRequest, type MinimapStats } from '../ui/minimapWire';
import type { MinimapScheme } from '../ui/minimapSchemes';
import type { WorkerScope } from './protocol';

const scope = self as unknown as WorkerScope & { requestAnimationFrame?: (f: (t: number) => void) => number };
const raf: (f: (t: number) => void) => void = scope.requestAnimationFrame
  ? (f) => scope.requestAnimationFrame!(f)
  : (f) => setTimeout(() => f(performance.now()), 16);
const post = (m: MinimapAnswer) => scope.postMessage(m);

// ---------------------------------------------------------------- the look
// the colours are the scheme's (src/ui/minimapSchemes.ts: the day's or the night's, sent by the page)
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

// ---------------------------------------------------------------- state
let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let pose: Float32Array | null = null;
let hz = 0;
let map: MapData | null = null;
let mem: WebAssembly.Memory | null = null;
/** the colours drawn with, and what lies off the map as CSS */
let scheme: MinimapScheme | null = null;
let voidCss = '#000';
/** the ground's bounds (local m) and its cells kept */
let X0 = 0, Y0 = 0, Y1 = 0, res = 10;
/** the canvas (device pixels) and its pixels a CSS pixel */
let W = 0, H = 0, ratio = 1, cap = 24;
let running = false, dirty = true;
/** the scale drawn: m a CSS pixel (smoothed, in log) and the tiles' level */
let logMpp = Math.log(4), level = 3;
/** the pose last drawn, and when */
let dx = NaN, dy = NaN, dh = NaN, dph = NaN, dm = NaN, lastT = 0, drawnAt = 0;
const stats: MinimapStats = { draws: 0, drawMs: 0, paints: 0, paintMs: 0, paintMax: 0, tiles: 0, cap: 0, level: 0, mpp: 0 };

/** the tiles painted, by key (level, column, row), least recently drawn first */
const tiles = new Map<number, ImageBitmap>();
const keyOf = (l: number, i: number, j: number): number => (l * 8192 + (i + 4096)) * 8192 + (j + 4096);
/** a tile is painted on this, then handed over as a bitmap; the cells under a fine tile go on the small one first */
let tcan: OffscreenCanvas, tctx: OffscreenCanvasRenderingContext2D, gcan: OffscreenCanvas, gctx: OffscreenCanvasRenderingContext2D;
/** the tiles in view not painted yet, this frame: keys and squared distances from the centre */
const wantK: number[] = [], wantD: number[] = [];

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
  if (scheme) colour(scheme);
  tcan = new OffscreenCanvas(TILE, TILE);
  tctx = tcan.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;
  gcan = new OffscreenCanvas(260, 260);
  gctx = gcan.getContext('2d') as OffscreenCanvasRenderingContext2D;
  tctx.lineJoin = 'round';
  dirty = true;
  post({ type: 'ready', ms: performance.now() - t0, bytes: g.bytes + ov.bytes, held: md.held_bytes(), wasm: mem.buffer.byteLength, lines: md.lines(), res });
}

/** a scheme in: the ground's colour table, and every tile painted again (they go; the ones in view are painted
 *  again over the next frames, nearest first, within the frame's budget) */
function colour(s: MinimapScheme): void {
  scheme = s;
  voidCss = `rgb(${s.void.join(',')})`;
  if (!map) return;
  map.set_palette(new Uint8Array(s.land), new Uint8Array(s.built), new Uint8Array(s.void), 0.15, 0.6);
  for (const b of tiles.values()) b.close();
  tiles.clear();
  dirty = true;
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

// ---------------------------------------------------------------- a frame
function frame(t: number): void {
  if (!running) return;
  raf(frame);
  const dt = Math.min(0.1, (t - (lastT || t)) / 1000);
  lastT = t;
  if (!map || !ctx || !pose || !scheme || W <= 0) return;
  const p = pose, force = p[MM.force] > 0;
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

function draw(x: number, y: number, h: number, ph: number, mpp: number): void {
  const c = ctx!, t0 = performance.now(), devM = mpp / ratio, k = 1 / devM;
  // the level whose pixels are nearest the screen's (drawn at 0.7 to 1.4 of their size), held for a margin
  const want = Math.log2(devM / 0.5);
  if (Math.abs(want - level) > 0.65) level = Math.max(0, Math.min(LEVELS - 1, Math.round(want)));
  const lm = 0.5 * 2 ** level, T = TILE * lm;
  // the disc: the player at its centre, its rim inset by the north badge's radius so the badge can sit on it
  const b = ratio, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 8.5 * b, cs = Math.cos(h), sn = Math.sin(h);
  // the tiles under it (its radius on the map, whichever way it is turned)
  const rm = R / k;
  const i0 = Math.floor((x - rm - X0) / T), i1 = Math.floor((x + rm - X0) / T);
  const j0 = Math.floor((y - rm - Y0) / T), j1 = Math.floor((y + rm - Y0) / T);
  // the missing ones painted first, nearest the centre first, within 6 ms (one at least)
  wantK.length = 0; wantD.length = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const key = keyOf(level, i, j);
    if (tiles.has(key)) continue;
    const ex = X0 + (i + 0.5) * T - x, ey = Y0 + (j + 0.5) * T - y;
    wantK.push(key); wantD.push(ex * ex + ey * ey);
  }
  for (let n = 0; n < wantK.length; n++) {
    if (n > 0 && performance.now() - t0 > 6) { dirty = true; break; }
    let b = n;
    for (let m = n + 1; m < wantK.length; m++) if (wantD[m] < wantD[b]) b = m;
    const key = wantK[b];
    wantK[b] = wantK[n]; wantD[b] = wantD[n];
    const j = (key % 8192) - 4096, i = (Math.floor(key / 8192) % 8192) - 4096;
    const p0 = performance.now();
    tiles.set(key, paint(level, i, j));
    const ms = performance.now() - p0;
    stats.paints++;
    stats.paintMs += (ms - stats.paintMs) * 0.1;
    stats.paintMax = Math.max(stats.paintMax, ms);
  }
  // the map, turned so the camera looks up the screen, inside the disc
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.save();
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = voidCss;
  c.fillRect(0, 0, W, H);
  c.translate(cx, cy);
  c.rotate(-h);
  c.scale(k, k);
  const over = lm * 0.5;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const key = keyOf(level, i, j), left = X0 + i * T - x, top = y - (Y0 + (j + 1) * T);
    const bmp = tiles.get(key);
    if (bmp) {
      tiles.delete(key);
      tiles.set(key, bmp);
      c.drawImage(bmp, left, top, T + over, T + over);
      continue;
    }
    // a coarser tile's part in its place
    for (let up = 1; up <= 3 && level + up < LEVELS; up++) {
      const f = 2 ** up, pi = Math.floor(i / f), pj = Math.floor(j / f), pk = keyOf(level + up, pi, pj), pb = tiles.get(pk);
      if (!pb) continue;
      const sub = TILE / f;
      c.drawImage(pb, (i - pi * f) * sub, (f - 1 - (j - pj * f)) * sub, sub, sub, left, top, T + over, T + over);
      break;
    }
  }
  c.restore();
  // the player: an arrow at the centre, turned by how they face against the camera
  const a = ph - h, ca = Math.cos(a) * b, sa = Math.sin(a) * b;
  c.setTransform(ca, sa, -sa, ca, cx, cy);
  c.beginPath();
  c.moveTo(0, -8.5); c.lineTo(6.5, 7); c.lineTo(0, 3.2); c.lineTo(-6.5, 7);
  c.closePath();
  const sc = scheme!;
  c.fillStyle = sc.arrow;
  c.fill();
  c.lineWidth = 2;
  c.lineJoin = 'round';
  c.strokeStyle = sc.arrowEdge;
  c.stroke();
  // the rim
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.beginPath();
  c.arc(cx, cy, R, 0, Math.PI * 2);
  c.lineWidth = 3 * b;
  c.strokeStyle = sc.rim;
  c.stroke();
  // north: a badge on the rim where north lies
  const nx = cx - sn * R, ny = cy - cs * R;
  c.beginPath();
  c.arc(nx, ny, 7.5 * b, 0, Math.PI * 2);
  c.fillStyle = sc.badge;
  c.fill();
  c.fillStyle = sc.badgeText;
  c.font = `700 ${10 * b}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('N', nx, ny + 0.5 * b);
  // (the least recently drawn tiles go past the bound: never one drawn this frame, the bound is two views' worth)
  while (tiles.size > cap) {
    const old = tiles.keys().next().value as number;
    tiles.get(old)!.close();
    tiles.delete(old);
  }
  stats.draws++;
  stats.drawMs += (performance.now() - t0 - stats.drawMs) * 0.1;
  stats.level = level;
  stats.mpp = mpp;
}

function start(): void {
  if (running || W <= 0) return;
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
    colour(m.scheme);
    load(m).catch((err: unknown) => post({ type: 'error', message: String(err) }));
  } else if (m.type === 'size') {
    // (hidden, the frames stop: the editor's own view, a page that is not drawn)
    W = m.w; H = m.h; ratio = m.ratio;
    if (canvas && W > 0) {
      canvas.width = W;
      canvas.height = H;
      cap = tileCap(W, H);
      dirty = true;
      start();
    } else running = false;
  } else if (m.type === 'scheme') {
    colour(m.scheme);
  } else if (m.type === 'stats') {
    stats.tiles = tiles.size;
    stats.cap = cap;
    post({ type: 'stats', stats });
  }
};
