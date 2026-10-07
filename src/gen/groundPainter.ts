// M0 stand-in ground: the reference viewer's painted map, rebuilt from the new data in a worker (OffscreenCanvas).
// Land cover (WorldCover) + building coverage give the base, OSM areas, waterways, rail, aeroways and roads go on top.
// Roads take their colour from the OSM surface tag, so asphalt and laterite already differ. M3 (splatting) and
// M4 (road meshes) replace all of this.
import { decodeLines, type Container } from '../data/container';
import type { Bounds } from '../geo/frame';

type Ctx = OffscreenCanvasRenderingContext2D;

// land-cover classes (terrain.py LC_NAMES + sea)
const LC_RGB: Record<number, [number, number, number]> = {
  1: [88, 108, 72], 2: [128, 128, 84], 3: [134, 138, 90], 4: [150, 140, 96], 5: [168, 140, 112], 6: [178, 128, 92],
  8: [46, 86, 96], 9: [96, 110, 80], 10: [70, 95, 70], 11: [120, 120, 100], 12: [28, 70, 88], 0: [170, 130, 95],
};

const AREA_STYLE: [number, string][] = [   // painted in this order
  [23, '#8f8f6c'], [14, '#8f8a5a'], [11, '#9c968c'], [16, '#968f78'], [24, '#a88a6a'], [8, '#7a7a62'],
  [10, '#8e8a82'], [22, '#a39d92'], [20, '#8a7f74'], [9, '#8a8a86'], [19, '#6a7d5a'], [25, '#6f9a55'],
  [5, '#6f8a55'], [4, '#6f7752'], [3, '#4e6a46'], [6, '#4f7a45'], [7, '#d2c29a'], [15, '#a08060'], [2, '#4f6648'],
  [21, '#9a9a96'], [1, '#2b5a66'],
];

// road classes (overview.py ROAD_CLASS) -> default width (m)
const ROAD_W = [24, 20, 16, 13, 11, 9, 9, 8, 7, 7, 8, 7, 6, 4.5, 3.5, 6, 2, 2, 2, 2, 7, 6];
const MAJOR = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
const UNPAVED = new Set([5, 6, 7, 8, 9, 14]);       // compacted, gravel, dirt, sand, unpaved, grass

/** day: ground colour without paved roads; roads: paved road coverage in red, half the size of day (north-first rows) */
export interface GroundImages { day: ImageBitmap; night: ImageBitmap; ring: ImageBitmap; roads: ImageBitmap }

export function paintGround(ov: Container, terr: Container, W: number, detail: Bounds): GroundImages {
  const [x0, y0, x1, y1] = detail;
  const H = Math.round((W * (y1 - y0)) / (x1 - x0));
  const s = W / (x1 - x0);
  const grids = terr.meta.grids as Record<string, { shape: [number, number] }>;

  // ---- base from land cover + building coverage
  const [lh, lw] = grids.lc_detail.shape;
  const lc = terr.u8('lc_detail'), cover = terr.u8('cover_detail');
  const base = new OffscreenCanvas(lw, lh);
  const bctx = base.getContext('2d') as Ctx;
  const img = bctx.createImageData(lw, lh);
  for (let k = 0; k < lw * lh; k++) {
    const c = LC_RGB[lc[k]] ?? LC_RGB[0];
    const d = cover[k] / 255;
    let r = c[0], g = c[1], b = c[2];
    if (lc[k] === 5 || lc[k] === 6) {          // laterite, greyer and dustier where it's built up
      r = lerp(178, 156, d); g = lerp(128, 141, d); b = lerp(92, 124, d);
    }
    img.data[k * 4] = r; img.data[k * 4 + 1] = g; img.data[k * 4 + 2] = b; img.data[k * 4 + 3] = 255;
  }
  bctx.putImageData(img, 0, 0);
  const day = new OffscreenCanvas(W, H);
  const ctx = day.getContext('2d') as Ctx;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(base, 0, 0, W, H);
  const night = new OffscreenCanvas(W >> 1, H >> 1);
  const nctx = night.getContext('2d') as Ctx;
  nctx.fillStyle = '#000';
  nctx.fillRect(0, 0, W >> 1, H >> 1);
  for (const c of [ctx, nctx]) { c.lineCap = 'round'; c.lineJoin = 'round'; }

  const units = ov.meta.units as Record<string, number>;
  const px = (x: number) => (x - x0) * s, py = (y: number) => (y1 - y) * s;
  const pathOf = (xy: Float64Array, first: number, n: number, close: boolean, scale = 1, p = new Path2D()): Path2D => {
    for (let k = 0; k < n; k++) {
      const X = px(xy[(first + k) * 2]) * scale, Y = py(xy[(first + k) * 2 + 1]) * scale;
      if (k) p.lineTo(X, Y); else p.moveTo(X, Y);
    }
    if (close) p.closePath();
    return p;
  };

  // ---- areas
  const ar = decodeLines(ov, 'ar', units.ar);
  const cat = ov.u8('ar_cat'), nrings = ov.u16('ar_rings');
  const byCat = new Map<number, Path2D>();
  for (let a = 0, r = 0; a < cat.length; a++) {
    let p = byCat.get(cat[a]);
    if (!p) { p = new Path2D(); byCat.set(cat[a], p); }
    for (let k = 0; k < nrings[a]; k++, r++) pathOf(ar.xy, ar.first[r], ar.len[r], true, 1, p);
  }
  const fillAreas = (water: boolean) => {
    for (const [c, colour] of AREA_STYLE) {
      const p = byCat.get(c);
      if (!p || (c === 1) !== water) continue;
      ctx.fillStyle = colour;
      ctx.fill(p, 'evenodd');
    }
  };
  fillAreas(false);

  // ---- waterways (rivers, canals, streams, drains, ditches)
  const ww = decodeLines(ov, 'ww', units.ww), wcls = ov.u8('ww_cls');
  const WW_W = [14, 10, 5, 4, 2.5, 6];
  for (let c = 0; c < WW_W.length; c++) {
    const p = new Path2D();
    let any = false;
    for (let k = 0; k < wcls.length; k++) if (wcls[k] === c) { pathOf(ww.xy, ww.first[k], ww.len[k], false, 1, p); any = true; }
    if (!any) continue;
    ctx.strokeStyle = c <= 1 ? '#3a6670' : '#46666a';
    ctx.lineWidth = Math.max(1, WW_W[c] * s);
    ctx.stroke(p);
  }

  // water bodies go over the waterway centrelines that run through them (Densu through Weija, Odaw into Korle)
  fillAreas(true);

  // ---- railways
  const rl = decodeLines(ov, 'rl', units.rl);
  if (rl.len.length) {
    const p = new Path2D();
    for (let k = 0; k < rl.len.length; k++) pathOf(rl.xy, rl.first[k], rl.len[k], false, 1, p);
    ctx.strokeStyle = '#5a4a3f'; ctx.lineWidth = Math.max(1, 4 * s); ctx.stroke(p);
  }

  // ---- roads: casing pass then fill pass, minor first so majors sit on top
  const rd = decodeLines(ov, 'rd', units.rd);
  const rcls = ov.u8('rd_cls'), rsurf = ov.u8('rd_surf'), rlanes = ov.u8('rd_lanes'), rwid = ov.u16('rd_width'), rflags = ov.u8('rd_flags');
  const groups = new Map<string, { w: number; unpaved: boolean; cls: number; p: Path2D; pn: Path2D; pm: Path2D; lit: boolean }>();
  for (let k = 0; k < rcls.length; k++) {
    const c = rcls[k];
    let w = rwid[k] ? rwid[k] / 10 : rlanes[k] ? Math.max(ROAD_W[c] ?? 6, rlanes[k] * 3.3 + 1) : ROAD_W[c] ?? 6;
    w = Math.round(w * 2) / 2;
    const unpaved = UNPAVED.has(rsurf[k]) || (rsurf[k] === 0 && c === 14);
    const lit = (rflags[k] & 8) !== 0 || MAJOR.has(c);
    const key = `${c}|${w}|${unpaved ? 1 : 0}|${lit ? 1 : 0}`;
    let gp = groups.get(key);
    if (!gp) { gp = { w, unpaved, cls: c, p: new Path2D(), pn: new Path2D(), pm: new Path2D(), lit }; groups.set(key, gp); }
    pathOf(rd.xy, rd.first[k], rd.len[k], false, 1, gp.p);
    if (!unpaved && c < 16) pathOf(rd.xy, rd.first[k], rd.len[k], false, 0.5, gp.pm);
    if (lit) pathOf(rd.xy, rd.first[k], rd.len[k], false, 0.5, gp.pn);
  }
  const ordered = [...groups.values()].sort((a, b) => b.cls - a.cls);
  // Paved roads go to a coverage mask instead of the colour: the terrain shader paints them only beyond the road-mesh
  // radius (M4), so the 5 m texels never bleed dark halos around the real road meshes. Unpaved roads and footways
  // stay in the colour (laterite on laterite ground barely shows).
  // Half resolution and handed over as a bitmap: a CPU readback here stalled 4-7 s behind the renderer's GPU work.
  const mask = new OffscreenCanvas(W >> 1, H >> 1);
  const mctx = mask.getContext('2d') as Ctx;
  mctx.fillStyle = '#000'; mctx.fillRect(0, 0, W >> 1, H >> 1);
  mctx.lineCap = 'round'; mctx.lineJoin = 'round'; mctx.strokeStyle = '#fff';
  for (const pass of [0, 1]) {
    for (const gp of ordered) {
      const paved = !gp.unpaved && gp.cls < 16;
      if (paved) {
        if (pass === 1) { mctx.lineWidth = Math.max(1, gp.w * s * 0.5); mctx.stroke(gp.pm); }
        continue;
      }
      if (gp.cls >= 16 && pass === 0) continue;                   // footways: no casing
      ctx.strokeStyle = pass === 0 ? '#8f6a4c' : gp.unpaved ? '#a5714d' : '#9b9184';
      ctx.lineWidth = Math.max(pass ? 1.2 : 1.6, (gp.w + (pass ? 0 : 3)) * s);
      ctx.stroke(gp.p);
    }
  }
  // night: warm street lighting along lit / major roads, dimmer on the rest
  for (const gp of ordered) {
    if (!gp.lit) continue;
    nctx.strokeStyle = MAJOR.has(gp.cls) ? 'rgba(255,176,96,0.95)' : 'rgba(255,170,90,0.45)';
    nctx.lineWidth = Math.max(1, gp.w * s * 0.5);
    nctx.stroke(gp.pn);
  }

  // ---- aeroways (runway, taxiways)
  const ae = decodeLines(ov, 'ae', units.ae), acls = ov.u8('ae_cls'), aw = ov.u16('ae_width');
  for (let k = 0; k < acls.length; k++) {
    const p = pathOf(ae.xy, ae.first[k], ae.len[k], false);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = acls[k] === 0 ? '#4a4a48' : '#5f5e5a';
    ctx.lineWidth = Math.max(1, (aw[k] / 10) * s);
    ctx.stroke(p);
    if (acls[k] === 0) {
      nctx.strokeStyle = 'rgba(255,255,255,0.5)';
      nctx.lineWidth = Math.max(1, (aw[k] / 10) * s * 0.35);
      nctx.stroke(pathOf(ae.xy, ae.first[k], ae.len[k], false, 0.5));
    }
  }

  // ---- ring: land cover only
  const [rh, rw] = grids.lc_ring.shape;
  const lr = terr.u8('lc_ring');
  const ring = new OffscreenCanvas(rw, rh);
  const rctx = ring.getContext('2d') as Ctx;
  const rimg = rctx.createImageData(rw, rh);
  for (let k = 0; k < rw * rh; k++) {
    const c = LC_RGB[lr[k]] ?? LC_RGB[0];
    rimg.data[k * 4] = c[0]; rimg.data[k * 4 + 1] = c[1]; rimg.data[k * 4 + 2] = c[2]; rimg.data[k * 4 + 3] = 255;
  }
  rctx.putImageData(rimg, 0, 0);
  const rhs = hillshade(terr, 'h_ring');
  if (rhs) {
    rctx.globalCompositeOperation = 'soft-light';
    rctx.drawImage(rhs, 0, 0, rw, rh);
    rctx.globalCompositeOperation = 'source-over';
  }

  // relief: a soft-light hillshade from the heightmap (lit from the scene's sun, 2.5x exaggerated in the shading only,
  // never in the geometry), so the gentle slopes of the city read from the air
  const hs = hillshade(terr, 'h_detail');
  if (hs) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(hs, 0, 0, W, H);
    ctx.restore();
  }

  return { day: day.transferToImageBitmap(), night: night.transferToImageBitmap(), ring: ring.transferToImageBitmap(),
    roads: mask.transferToImageBitmap() };
}

/** Grey hillshade (128 = flat) of a terrain grid for a soft-light pass; the sun matches src/render/sky.ts. */
function hillshade(terr: Container, name: string): OffscreenCanvas | null {
  const grids = terr.meta.grids as Record<string, { shape: [number, number]; res: number }>;
  const g = grids[name];
  if (!g) return null;
  const [h, w] = g.shape, res = g.res;
  const step = terr.meta.hStep as number;
  const z = terr.u16(name);
  const ex = 2.5;
  // sun from the south-west, 39 degrees up (sky.ts uSunDir)
  const sx = -0.45, sy = -0.64, sz = 0.62, sl = Math.hypot(sx, sy, sz);
  const lx = sx / sl, ly = sy / sl, lz = sz / sl;
  const flat = lz;
  const out = new OffscreenCanvas(w, h);
  const octx = out.getContext('2d') as Ctx;
  const img = octx.createImageData(w, h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const il = Math.max(0, i - 1), ir = Math.min(w - 1, i + 1), jn = Math.max(0, j - 1), js = Math.min(h - 1, j + 1);
      // rows are north-first: y grows towards row 0
      const dzdx = ((z[j * w + ir] - z[j * w + il]) * step * ex) / ((ir - il) * res);
      const dzdy = ((z[jn * w + i] - z[js * w + i]) * step * ex) / ((js - jn) * res);
      const nl = Math.hypot(dzdx, dzdy, 1);
      const d = (-dzdx * lx - dzdy * ly + lz) / nl;
      const v = Math.max(0, Math.min(255, 128 + (d - flat) * 300));
      const o = (j * w + i) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
