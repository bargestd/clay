// Street lighting at night, painted in a worker (OffscreenCanvas) from the overview's roads and aeroways: warm light
// along lit and major roads, dimmer on the rest, the runway edge lights. Every lit surface multiplies it by its albedo
// (materials.ts streetLit). M8 replaces it with real lamp positions.
import { decodeLines, type Container } from '../data/container';
import type { Bounds } from '../geo/frame';

type Ctx = OffscreenCanvasRenderingContext2D;

// road classes (overview.py ROAD_CLASS) -> default width (m)
const ROAD_W = [24, 20, 16, 13, 11, 9, 9, 8, 7, 7, 8, 7, 6, 4.5, 3.5, 6, 2, 2, 2, 2, 7, 6];
const MAJOR = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

/** street-light illuminance over the detail domain, north-first rows, `W` pixels wide */
export function paintNight(ov: Container, W: number, detail: Bounds): ImageBitmap {
  const [x0, y0, x1, y1] = detail;
  const H = Math.round((W * (y1 - y0)) / (x1 - x0));
  const s = W / (x1 - x0);
  const night = new OffscreenCanvas(W, H);
  const ctx = night.getContext('2d') as Ctx;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const units = ov.meta.units as Record<string, number>;
  const px = (x: number) => (x - x0) * s, py = (y: number) => (y1 - y) * s;
  const pathOf = (xy: Float64Array, first: number, n: number, p = new Path2D()): Path2D => {
    for (let k = 0; k < n; k++) {
      const X = px(xy[(first + k) * 2]), Y = py(xy[(first + k) * 2 + 1]);
      if (k) p.lineTo(X, Y); else p.moveTo(X, Y);
    }
    return p;
  };

  // roads: lit (tagged lit=yes) or major ones, grouped by class and width so each group is one stroke
  const rd = decodeLines(ov, 'rd', units.rd);
  const rcls = ov.u8('rd_cls'), rlanes = ov.u8('rd_lanes'), rwid = ov.u16('rd_width'), rflags = ov.u8('rd_flags');
  const groups = new Map<string, { w: number; major: boolean; p: Path2D }>();
  for (let k = 0; k < rcls.length; k++) {
    const c = rcls[k];
    if ((rflags[k] & 8) === 0 && !MAJOR.has(c)) continue;
    let w = rwid[k] ? rwid[k] / 10 : rlanes[k] ? Math.max(ROAD_W[c] ?? 6, rlanes[k] * 3.3 + 1) : ROAD_W[c] ?? 6;
    w = Math.round(w * 2) / 2;
    const key = `${MAJOR.has(c) ? 1 : 0}|${w}`;
    let gp = groups.get(key);
    if (!gp) { gp = { w, major: MAJOR.has(c), p: new Path2D() }; groups.set(key, gp); }
    pathOf(rd.xy, rd.first[k], rd.len[k], gp.p);
  }
  for (const gp of groups.values()) {
    ctx.strokeStyle = gp.major ? 'rgba(255,176,96,0.95)' : 'rgba(255,170,90,0.45)';
    ctx.lineWidth = Math.max(1, gp.w * s);
    ctx.stroke(gp.p);
  }

  // runway edge lights
  const ae = decodeLines(ov, 'ae', units.ae), acls = ov.u8('ae_cls'), aw = ov.u16('ae_width');
  ctx.lineCap = 'butt';
  for (let k = 0; k < acls.length; k++) {
    if (acls[k] !== 0) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1, (aw[k] / 10) * s * 0.7);
    ctx.stroke(pathOf(ae.xy, ae.first[k], ae.len[k]));
  }
  return night.transferToImageBitmap();
}
