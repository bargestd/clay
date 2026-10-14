// The editor's map of the city (its Blocks panel), painted in the editor's worker from what the game has already
// downloaded: the ground classes at 10 m (water, grass, sand, rock, and how much of each cell is built over) and the
// overview's main roads, railways and runways. One image for the whole detail domain, north up, made once a session.
import { decodeLines, type Container } from '../data/container';
import type { Bounds } from '../geo/frame';

type Ctx = OffscreenCanvasRenderingContext2D;

// ground classes (pipeline ground.py): laterite, earth, grass, leaves, sparse, sand, mud, rock, concrete, water
const LAND: [number, number, number][] = [
  [128, 98, 76], [120, 102, 84], [86, 112, 70], [70, 98, 60], [112, 112, 80],
  [196, 180, 140], [100, 90, 70], [116, 110, 102], [136, 134, 130], [44, 80, 112],
];
const BUILT: [number, number, number] = [214, 206, 192];
// road classes (overview.py ROAD_CLASS): motorway and trunk with their links, primary and secondary, tertiary
const ROADS: { cls: number[]; colour: string; w: number }[] = [
  { cls: [4, 9], colour: 'rgba(255,255,255,0.55)', w: 1 },
  { cls: [2, 3, 7, 8], colour: '#f3dc9a', w: 1.4 },
  { cls: [0, 1, 5, 6], colour: '#f0a541', w: 2 },
];

/** the map, `W` pixels wide over `detail` (north-first rows) */
export function paintMap(ground: Container, ov: Container, W: number, detail: Bounds): ImageBitmap {
  const [x0, y0, x1, y1] = detail;
  const H = Math.round((W * (y1 - y0)) / (x1 - x0));
  const s = W / (x1 - x0);
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d') as Ctx;

  // the ground: a cell's class, lightened by how much of it is built over (two by two cells a pixel, at 25 m)
  const info = (ground.meta.grids as Record<string, { shape: [number, number] }>).ground;
  const [gh, gw] = info.shape, g = ground.u8('ground');
  const img = new ImageData(W, H), px = img.data;
  const fx = gw / W, fy = gh / H;
  for (let r = 0; r < H; r++) {
    const gr = Math.min(gh - 2, Math.floor((r + 0.5) * fy));
    for (let c = 0; c < W; c++) {
      const gc = Math.min(gw - 2, Math.floor((c + 0.5) * fx)), k = gr * gw + gc;
      const a = g[k], cov = ((a >> 4) + (g[k + 1] >> 4) + (g[k + gw] >> 4) + (g[k + gw + 1] >> 4)) / 60;
      const base = LAND[a & 15] ?? LAND[0], t = (a & 15) === 9 ? 0 : Math.min(1, cov * 1.4);
      const o = (r * W + c) * 4;
      px[o] = base[0] + (BUILT[0] - base[0]) * t;
      px[o + 1] = base[1] + (BUILT[1] - base[1]) * t;
      px[o + 2] = base[2] + (BUILT[2] - base[2]) * t;
      px[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const units = ov.meta.units as Record<string, number>;
  const X = (x: number) => (x - x0) * s, Y = (y: number) => (y1 - y) * s;
  const pathOf = (xy: Float64Array, first: number, n: number, p: Path2D): Path2D => {
    for (let k = 0; k < n; k++) {
      const px2 = X(xy[(first + k) * 2]), py2 = Y(xy[(first + k) * 2 + 1]);
      if (k) p.lineTo(px2, py2); else p.moveTo(px2, py2);
    }
    return p;
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // railways, then the main roads, smallest first so the motorways lie on top
  const rl = decodeLines(ov, 'rl', units.rl), rail = new Path2D();
  for (let k = 0; k < rl.len.length; k++) pathOf(rl.xy, rl.first[k], rl.len[k], rail);
  ctx.strokeStyle = 'rgba(40,40,44,0.8)';
  ctx.lineWidth = 1;
  ctx.stroke(rail);
  const rd = decodeLines(ov, 'rd', units.rd), rcls = ov.u8('rd_cls');
  for (const r of ROADS) {
    const want = new Set(r.cls), p = new Path2D();
    for (let k = 0; k < rcls.length; k++) if (want.has(rcls[k])) pathOf(rd.xy, rd.first[k], rd.len[k], p);
    ctx.strokeStyle = r.colour;
    ctx.lineWidth = r.w;
    ctx.stroke(p);
  }

  // runways and taxiways at their width
  const ae = decodeLines(ov, 'ae', units.ae), acls = ov.u8('ae_cls'), aw = ov.u16('ae_width');
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#3a3a3e';
  for (let k = 0; k < acls.length; k++) {
    ctx.lineWidth = Math.max(1, (aw[k] / 10) * s * (acls[k] === 0 ? 1 : 0.6));
    ctx.stroke(pathOf(ae.xy, ae.first[k], ae.len[k], new Path2D()));
  }
  return canvas.transferToImageBitmap();
}
