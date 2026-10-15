// A fuel station from its row (src/fuel/stations.gen.ts, overrides) and its brand's livery (src/fuel/brands.ts): the
// canopy (a slab on the station's frame, rounded in plan when the brand's is, its fascia in the brand's bands with the
// logos on it; or GOIL's curved cover), the columns, the pump islands with their dispensers (and GOIL's portal
// frames), the price totem by the road and the entry and exit signs. No ground of its own: the forecourt is the
// terrain's. Built into the authored buildings' streams of the chunk the canopy's centre is in
// (src/gen/hero/chunk.ts): the structure in `op` (seen as far as the city loads), the dispensers, guards, hoops and
// the small signs in `dt` (near the camera only). Every size comes from the row or the livery, so a station is
// customised by its row and a brand by its livery.
import { aspectOf, DRAWINGS, type LogoId } from '../../fuel/atlas';
import type { Blade, Hex, Livery, StationRow } from '../../fuel/types';
import { liveryOf } from '../../fuel/brands';
import type { TerrainSampler } from '../terrainSampler';
import { FIN, rgbHex, type Stream } from '../hero/out';

type Fin = 'acp' | 'metal' | 'render' | 'concrete';
const PBR: Record<Fin, [number, number]> = { acp: [0.32, 0.55], metal: [0.38, 0.85], render: [0.85, 0], concrete: [0.9, 0] };

function paint(st: Stream, hex: Hex, fin: Fin, ao = 1): void {
  const c = rgbHex(hex);
  st.c[0] = c[0]; st.c[1] = c[1]; st.c[2] = c[2]; st.c[3] = FIN[fin];
  const r = PBR[fin];
  st.e[0] = Math.round(r[0] * 255); st.e[1] = Math.round(r[1] * 255); st.e[2] = Math.round(ao * 255); st.e[3] = 0;
}
/** a logo face: the drawing's atlas cell across the face's uv, over `bg` where the drawing is clear */
function logoPaint(st: Stream, cell: number, bg: Hex): void {
  const c = rgbHex(bg);
  st.c[0] = c[0]; st.c[1] = c[1]; st.c[2] = c[2]; st.c[3] = 16 + cell;
  st.e[0] = 90; st.e[1] = 0; st.e[2] = 255; st.e[3] = 0;
}
/** a drawing's cell and its rectangle there as uv (v up): [cell, u0, v0, u1, v1] */
function drawing(id: LogoId): [number, number, number, number, number] {
  const [cell, x0, y0, x1, y1] = DRAWINGS[id];
  return [cell, x0 / 256, 1 - y1 / 256, x1 / 256, 1 - y0 / 256];
}

type P3 = [number, number, number];
/** Quad a b c d (world axes), wound to face `out`; uv over the first and third corner. */
function quad(st: Stream, a: P3, b: P3, c: P3, d: P3, out: P3, u0 = 0, v0 = 0, u1 = 1, v1 = 1): void {
  const ex = c[0] - a[0], ey = c[1] - a[1], ez = c[2] - a[2], fx = d[0] - b[0], fy = d[1] - b[1], fz = d[2] - b[2];
  const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
  if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) st.quad(...a, ...b, ...c, ...d, u0, v0, u1, v1);
  else st.quad(...b, ...a, ...d, ...c, u1, v0, u0, v1);
}

/** The station's frame: local metres (x east, y north) about an origin, u along bearing `h`, v across (to its right). */
class Frame {
  ux: number; uy: number; vx: number; vy: number;
  constructor(public ox: number, public oy: number, h: number) {
    const t = (h * Math.PI) / 180;
    this.ux = Math.sin(t); this.uy = Math.cos(t);
    this.vx = this.uy; this.vy = -this.ux;
  }
  /** world point (three.js axes: X east, Y up, Z south) */
  p(u: number, v: number, y: number): P3 { return [this.ox + this.ux * u + this.vx * v, y, -(this.oy + this.uy * u + this.vy * v)]; }
  /** world direction of a frame direction (and up) */
  dir(du: number, dv: number, dy = 0): P3 { return [this.ux * du + this.vx * dv, dy, -(this.uy * du + this.vy * dv)]; }
  local(u: number, v: number): [number, number] { return [this.ox + this.ux * u + this.vx * v, this.oy + this.uy * u + this.vy * v]; }
}

/** a point or direction in a frame: [u, v, y] */
type L3 = [number, number, number];
const at = (f: Frame, p: L3): P3 => f.p(p[0], p[1], p[2]);
const towards = (f: Frame, d: L3): P3 => f.dir(d[0], d[1], d[2]);
/** c + r (cos a n + sin a b) */
const onCircle = (c: L3, n: L3, b: L3, r: number, a: number): L3 => {
  const cs = Math.cos(a) * r, sn = Math.sin(a) * r;
  return [c[0] + cs * n[0] + sn * b[0], c[1] + cs * n[1] + sn * b[1], c[2] + cs * n[2] + sn * b[2]];
};
const O: L3 = [0, 0, 0];

/** Box in a frame: u0..u1 along, v0..v1 across, y0..y1 up; `faces` bits: 1 -u, 2 +u, 4 -v, 8 +v, 16 top, 32 bottom. */
function box(st: Stream, f: Frame, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, faces = 63): void {
  const P = (u: number, v: number, y: number) => f.p(u, v, y);
  const du = u1 - u0, dv = v1 - v0, dy = y1 - y0;
  if (faces & 1) quad(st, P(u0, v1, y0), P(u0, v0, y0), P(u0, v0, y1), P(u0, v1, y1), f.dir(-1, 0), 0, 0, dv, dy);
  if (faces & 2) quad(st, P(u1, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u1, v0, y1), f.dir(1, 0), 0, 0, dv, dy);
  if (faces & 4) quad(st, P(u0, v0, y0), P(u1, v0, y0), P(u1, v0, y1), P(u0, v0, y1), f.dir(0, -1), 0, 0, du, dy);
  if (faces & 8) quad(st, P(u1, v1, y0), P(u0, v1, y0), P(u0, v1, y1), P(u1, v1, y1), f.dir(0, 1), 0, 0, du, dy);
  if (faces & 16) quad(st, P(u0, v0, y1), P(u1, v0, y1), P(u1, v1, y1), P(u0, v1, y1), [0, 1, 0], 0, 0, du, dv);
  if (faces & 32) quad(st, P(u0, v1, y0), P(u1, v1, y0), P(u1, v0, y0), P(u0, v0, y0), [0, -1, 0], 0, 0, du, dv);
}

/** A round tube along the centre line `c` (frame points), its section spanned by the unit `n` and `b` at each point,
 *  `k` sides, one of them facing `n` square on. */
function tube(st: Stream, f: Frame, c: L3[], n: L3[], b: L3[], r: number, k: number): void {
  const step = (2 * Math.PI) / k, w = step * r;
  for (let i = 0; i + 1 < c.length; i++) {
    const len = Math.hypot(c[i + 1][0] - c[i][0], c[i + 1][1] - c[i][1], c[i + 1][2] - c[i][2]);
    for (let j = 0; j < k; j++) {
      const a0 = (j - 0.5) * step, a1 = a0 + step;
      quad(st, at(f, onCircle(c[i], n[i], b[i], r, a0)), at(f, onCircle(c[i + 1], n[i + 1], b[i + 1], r, a0)),
        at(f, onCircle(c[i + 1], n[i + 1], b[i + 1], r, a1)), at(f, onCircle(c[i], n[i], b[i], r, a1)),
        towards(f, onCircle(O, n[i], b[i], 1, j * step)), 0, 0, len, w);
    }
  }
}

/** A round pipe of radius `r` along the frame points `pts`, its sections carried along without twisting (each the
 *  last one's turned onto the plane across the pipe there), `k` sides. */
function pipe(st: Stream, f: Frame, pts: L3[], r: number, k = 6): void {
  const n = pts.length;
  const tan = (i: number): L3 => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const d: L3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
    return [d[0] / l, d[1] / l, d[2] / l];
  };
  const cross = (a: L3, b: L3): L3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ns: L3[] = [], bs: L3[] = [];
  let prev: L3 = cross(tan(0), [0, 0, 1]);
  if (Math.hypot(prev[0], prev[1], prev[2]) < 1e-3) prev = [1, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = tan(i), dot = prev[0] * t[0] + prev[1] * t[1] + prev[2] * t[2];
    const m: L3 = [prev[0] - dot * t[0], prev[1] - dot * t[1], prev[2] - dot * t[2]], l = Math.hypot(m[0], m[1], m[2]) || 1;
    const nn: L3 = [m[0] / l, m[1] / l, m[2] / l];
    ns.push(nn); bs.push(cross(t, nn));
    prev = nn;
  }
  tube(st, f, pts, ns, bs, r, k);
}

/** A prism over the convex outline `poly` (frame u, v), from y0 to y1: its sides, and its top (a fan from the middle). */
function prism(st: Stream, f: Frame, poly: [number, number][], y0: number, y1: number, sides = true, top = true): void {
  const n = poly.length;
  let cu = 0, cv = 0;
  for (const [u, v] of poly) { cu += u / n; cv += v / n; }
  for (let i = 0; i < n; i++) {
    const [ua, va] = poly[i], [ub, vb] = poly[(i + 1) % n];
    const mu = (ua + ub) / 2 - cu, mv = (va + vb) / 2 - cv;
    // outward: the edge's normal on the side away from the middle
    let nu = vb - va, nv = -(ub - ua);
    if (nu * mu + nv * mv < 0) { nu = -nu; nv = -nv; }
    if (sides) quad(st, f.p(ua, va, y0), f.p(ub, vb, y0), f.p(ub, vb, y1), f.p(ua, va, y1), f.dir(nu, nv), 0, 0, Math.hypot(ub - ua, vb - va), y1 - y0);
    if (top) quad(st, f.p(cu, cv, y1), f.p(ua, va, y1), f.p(ub, vb, y1), f.p(ub, vb, y1), [0, 1, 0], 0, 0, 1, 1);
  }
}

/** An island's outline (its frame: u along it): a rectangle li x wi, its corners cut `c` at 45 degrees (GOIL: an
 *  octagon from above); `grow` pushes every side out (a rim round it). */
function islandOutline(li: number, wi: number, c: number, grow = 0): [number, number][] {
  const P = li / 2 + grow, h = wi / 2 + grow, k = c > 0 ? c + grow * (Math.SQRT2 - 1) : 0;
  if (k <= 0) return [[-P, -h], [P, -h], [P, h], [-P, h]];
  return [[-P, -h + k], [-P + k, -h], [P - k, -h], [P, -h + k], [P, h - k], [P - k, h], [-P + k, h], [-P, h - k]];
}

/** A round column standing in a frame at (u, v), `k` sides. */
function column(st: Stream, f: Frame, u: number, v: number, r: number, y0: number, y1: number, k = 12): void {
  tube(st, f, [[u, v, y0], [u, v, y1]], [[1, 0, 0], [1, 0, 0]], [[0, 1, 0], [0, 1, 0]], r, k);
}

/** A logo face on the plane facing (du, dv) at depth `d` in front of a frame point, w x h, the drawing fitted. */
function logo(st: Stream, f: Frame, cu: number, cv: number, du: number, dv: number, y0: number, h: number, w: number, id: LogoId, bg: Hex): void {
  // the face's own axis, left to right as seen from in front of it: the facing direction turned a quarter clockwise
  const su = dv, sv = -du;
  const a = f.p(cu - su * w / 2, cv - sv * w / 2, y0), b = f.p(cu + su * w / 2, cv + sv * w / 2, y0);
  const c = f.p(cu + su * w / 2, cv + sv * w / 2, y0 + h), d = f.p(cu - su * w / 2, cv - sv * w / 2, y0 + h);
  const [cell, u0, v0, u1, v1] = drawing(id);
  logoPaint(st, cell, bg);
  quad(st, a, b, c, d, f.dir(du, dv), u0, v0, u1, v1);
}

/** the rounded rectangle of a canopy plan, counter-clockwise from (-L/2, -D/2 + r), corners of `n` segments */
function plan(L: number, D: number, r: number, n = 5): [number, number][] {
  r = Math.min(r, L / 2 - 0.01, D / 2 - 0.01);
  if (r <= 0.05) return [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]];
  const out: [number, number][] = [];
  const cs: [number, number, number][] = [[L / 2 - r, -D / 2 + r, -90], [L / 2 - r, D / 2 - r, 0], [-L / 2 + r, D / 2 - r, 90], [-L / 2 + r, -D / 2 + r, 180]];
  for (const [cu, cv, a0] of cs) {
    for (let k = 0; k <= n; k++) {
      const a = ((a0 + (90 * k) / n) * Math.PI) / 180;
      out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]);
    }
  }
  return out;
}

/** One station into the chunk's streams. */
export function buildStation(s: StationRow, terrain: TerrainSampler, op: Stream, dt: Stream): void {
  const lv: Livery = liveryOf(s.b, s.id);
  const f = new Frame(s.x, s.y, s.h);
  const L = s.L, D = s.D;
  // the canopy stands at the ground under its centre
  const g = terrain.heightAt(s.x, s.y);
  if (L > 0 && D > 0) {
    if (lv.canopy.arch) archCanopy(op, f, lv, L, D, g + s.H);
    else canopy(op, f, lv, L, D, g + s.H);
    islands(op, dt, f, lv, s, terrain);
  }
  if (s.t) {
    if (lv.totem.kind === 'blade' && lv.totem.blade) blade(op, lv.totem.blade, s.t, terrain);
    else totem(op, lv, s.t, terrain);
  }
  if (s.e && lv.signs) for (const [x, y, h, k] of s.e) blade(dt, k ? lv.signs.exit : lv.signs.entry, [x, y, h], terrain);
}

function canopy(op: Stream, f: Frame, lv: Livery, L: number, D: number, y0: number): void {
  const cn = lv.canopy, F = cn.fascia, y1 = y0 + F;
  const ring = plan(L, D, cn.corner);
  const n = ring.length;
  // fascia: each band all round
  let top = y1;
  for (const b of cn.bands) {
    const hb = b.k * F, bot = top - hb;
    paint(op, b.c, b.fin ?? 'acp');
    for (let k = 0; k < n; k++) {
      const [ua, va] = ring[k], [ub, vb] = ring[(k + 1) % n];
      const ou = vb - va, ov = -(ub - ua);     // outward (the ring runs counter-clockwise in u, v)
      quad(op, f.p(ua, va, bot), f.p(ub, vb, bot), f.p(ub, vb, top), f.p(ua, va, top), f.dir(ou, ov), 0, 0, Math.hypot(ub - ua, vb - va), hb);
    }
    top = bot;
  }
  // roof deck and soffit: fans from the centre (the plan is convex)
  paint(op, cn.roof, 'metal');
  for (let k = 0; k < n; k++) {
    const [ua, va] = ring[k], [ub, vb] = ring[(k + 1) % n];
    quad(op, f.p(0, 0, y1), f.p(ua, va, y1), f.p(ub, vb, y1), f.p(ub, vb, y1), [0, 1, 0], 0, 0, 1, 1);
  }
  paint(op, cn.soffit, 'acp');
  for (let k = 0; k < n; k++) {
    const [ua, va] = ring[k], [ub, vb] = ring[(k + 1) % n];
    quad(op, f.p(0, 0, y0 + 0.02), f.p(ua, va, y0 + 0.02), f.p(ub, vb, y0 + 0.02), f.p(ub, vb, y0 + 0.02), [0, -1, 0], 0, 0, 1, 1);
  }
  // logos on the long sides (front and back), and on the short ones with sides 'all'
  const lg = cn.logo;
  if (!lg) return;
  const w = lg.h * aspectOf(lg.id);
  const yl = y0 + (F - Math.min(lg.h, F)) / 2;
  const sides: [number, number, number][] = [[0, -1, D / 2], [0, 1, D / 2]];   // (du, dv, distance) of the face planes
  if (lg.sides === 'all') sides.push([-1, 0, L / 2], [1, 0, L / 2]);
  for (const [du, dv, dist] of sides) {
    const span = du === 0 ? L - 2 * cn.corner : D - 2 * cn.corner;
    const two = span > 2 * w + 1.6;
    const at: number[] = lg.at === 'centre' || !two ? [0] : lg.at === 'ends' ? [-(span / 2 - w / 2 - 0.6), span / 2 - w / 2 - 0.6]
      : [-(span / 2 - w / 2), span / 2 - w / 2];
    for (const a of at) {
      const cu = du === 0 ? a : du * dist, cv = du === 0 ? dv * dist : a;
      if (lg.panel) {
        // a panel standing proud of the fascia (and above it by `raise`), the logo on its face
        const ph = Math.max(F, lg.h) + (lg.raise ?? 0), pw = w + 0.2, pd = 0.25;
        paint(op, lg.panel, 'acp');
        const pu = cu, pv = cv;
        if (du === 0) box(op, f, pu - pw / 2, pu + pw / 2, dv < 0 ? -dist - pd : dist, dv < 0 ? -dist : dist + pd, y0, y0 + ph, 63);
        else box(op, f, du < 0 ? -dist - pd : dist, du < 0 ? -dist : dist + pd, pv - pw / 2, pv + pw / 2, y0, y0 + ph, 63);
        const off = dist + pd + 0.02;
        logo(op, f, du === 0 ? cu : du * off, du === 0 ? dv * off : cv, du, dv, y0 + (ph - lg.h) / 2, lg.h, w, lg.id, lg.panel);
      } else {
        const off = dist + 0.03;
        logo(op, f, du === 0 ? cu : du * off, du === 0 ? dv * off : cv, du, dv, yl, Math.min(lg.h, F), w * Math.min(1, F / lg.h), lg.id, cn.bands[0].c);
      }
    }
  }
}

/**
 * GOIL's canopy: the cover curving up across the canopy, a flat fascia `fascia` deep along each long side; over each
 * end a band of the same depth following the curve (a parabola rising `rise` at the middle), `depth` through, ending
 * at the corners in round tips that stand out past the fascia; a barrel roof on the bands' top, the flat soffit under
 * it, and under each band a lens panel set back by the band's depth. The logos sit on the long fascia near its ends.
 */
function archCanopy(op: Stream, f: Frame, lv: Livery, L: number, D: number, y0: number): void {
  const cn = lv.canopy, ar = cn.arch!, F = cn.fascia, M = 12, bd = ar.depth;
  const hu = L / 2, hv = D / 2;
  // the bands' underside across the canopy
  const vs: number[] = [], ys: number[] = [];
  for (let m = 0; m <= M; m++) {
    const v = -hv + (D * m) / M;
    vs.push(v); ys.push(y0 + ar.rise * (1 - (v / hv) ** 2));
  }
  paint(op, ar.c, 'acp');
  // the long fascia, flat
  for (const sv of [-1, 1]) {
    quad(op, f.p(-hu, sv * hv, y0), f.p(hu, sv * hv, y0), f.p(hu, sv * hv, y0 + F), f.p(-hu, sv * hv, y0 + F), f.dir(0, sv), 0, 0, L, F);
  }
  for (const su of [-1, 1]) {
    const uo = su * hu, ui = su * (hu - bd);
    // the end band: its face and its underside
    for (let m = 0; m < M; m++) {
      const dv = vs[m + 1] - vs[m];
      quad(op, f.p(uo, vs[m], ys[m]), f.p(uo, vs[m + 1], ys[m + 1]), f.p(uo, vs[m + 1], ys[m + 1] + F), f.p(uo, vs[m], ys[m] + F), f.dir(su, 0), 0, 0, dv, F);
      quad(op, f.p(ui, vs[m], ys[m]), f.p(ui, vs[m + 1], ys[m + 1]), f.p(uo, vs[m + 1], ys[m + 1]), f.p(uo, vs[m], ys[m]), [0, -1, 0], 0, 0, dv, bd);
    }
    // the tips: half discs of the band's depth standing out past the fascia at the corners, through the band
    const K = 6, r = F / 2, cy = y0 + r;
    for (const sv of [-1, 1]) {
      const pt = (k: number): [number, number] => {
        const a = -Math.PI / 2 + (Math.PI * k) / K;
        return [sv * (hv + r * Math.cos(a)), cy + r * Math.sin(a)];
      };
      for (let k = 0; k < K; k++) {
        const [va, ya] = pt(k), [vb, yb] = pt(k + 1), am = -Math.PI / 2 + (Math.PI * (k + 0.5)) / K;
        quad(op, f.p(ui, va, ya), f.p(uo, va, ya), f.p(uo, vb, yb), f.p(ui, vb, yb), f.dir(0, sv * Math.cos(am), Math.sin(am)), 0, 0, bd, (r * Math.PI) / K);
        for (const [uu, s2] of [[uo, su], [ui, -su]] as const) {
          quad(op, f.p(uu, sv * hv, cy), f.p(uu, va, ya), f.p(uu, vb, yb), f.p(uu, vb, yb), f.dir(s2, 0), 0, 0, r, r);
        }
      }
    }
  }
  // the lens panels under the bands
  paint(op, ar.lens, 'acp');
  for (const su of [-1, 1]) {
    const ui = su * (hu - bd);
    for (let m = 0; m < M; m++) {
      if (ys[m] - y0 < 0.02 && ys[m + 1] - y0 < 0.02) continue;
      quad(op, f.p(ui, vs[m], y0), f.p(ui, vs[m + 1], y0), f.p(ui, vs[m + 1], ys[m + 1]), f.p(ui, vs[m], ys[m]), f.dir(su, 0), 0, 0, vs[m + 1] - vs[m], Math.max(ys[m], ys[m + 1]) - y0);
    }
  }
  // the barrel roof on the bands' top, and the soffit
  paint(op, cn.roof, 'metal');
  for (let m = 0; m < M; m++) {
    const dv = vs[m + 1] - vs[m], dy = ys[m + 1] - ys[m], l = Math.hypot(dv, dy);
    quad(op, f.p(-hu, vs[m], ys[m] + F), f.p(hu, vs[m], ys[m] + F), f.p(hu, vs[m + 1], ys[m + 1] + F), f.p(-hu, vs[m + 1], ys[m + 1] + F),
      f.dir(0, -dy / l, dv / l), 0, 0, L, l);
  }
  paint(op, cn.soffit, 'acp');
  quad(op, f.p(-hu + bd, -hv, y0 + 0.02), f.p(hu - bd, -hv, y0 + 0.02), f.p(hu - bd, hv, y0 + 0.02), f.p(-hu + bd, hv, y0 + 0.02), [0, -1, 0], 0, 0, L, D);
  // the logos on the long fascia near its ends
  const lg = cn.logo;
  if (!lg) return;
  const h = Math.min(lg.h, F - 0.1), w = h * aspectOf(lg.id);
  const us = lg.at === 'centre' || L < 2 * w + 4 ? [0] : [-(hu - 0.8 - w / 2), hu - 0.8 - w / 2];
  for (const sv of [-1, 1]) for (const uc of us) logo(op, f, uc, sv * (hv + 0.02), 0, sv, y0 + (F - h) / 2, h, w, lg.id, ar.c);
}

function islands(op: Stream, dt: Stream, f: Frame, lv: Livery, s: StationRow, terrain: TerrainSampler): void {
  const [rows, per] = s.i ?? [1, 1];
  const L = s.L, D = s.D;
  const top = terrain.heightAt(s.x, s.y) + s.H;
  const il = lv.island, across = !!il.across;
  for (let r = 0; r < rows; r++) {
    const v = -D / 2 + (D * (r + 0.5)) / rows;
    for (let k = 0; k < per; k++) {
      const u = -L / 2 + (L * (k + 0.5)) / per;
      // the island's own frame: u along it, v across it
      const [x, y] = f.local(u, v);
      const fi = new Frame(x, y, s.h + (across ? 90 : 0));
      const room = across ? D / rows : L / per;
      const li = il.len ? Math.max(3.2, Math.min(il.len, room - 2.4)) : Math.max(3.2, Math.min(7.5, room - 2.6)), wi = 1.25;
      const gk = terrain.heightAt(x, y), yt = gk + (il.h ?? 0.2);
      // the island: a raised base standing a little into the ground (the terrain mesh is coarser than its samples), a
      // rectangle or (GOIL) an octagon, its corners cut small; a dark rim round the top's edge
      const ch = il.chamfer ?? 0, outline = islandOutline(li, wi, ch);
      paint(op, il.kerb, 'concrete');
      prism(op, fi, outline, gk - 0.3, yt, true, false);
      paint(op, il.top ?? il.kerb, 'concrete');
      prism(op, fi, outline, gk - 0.3, yt, false, true);
      if (il.rim) {
        paint(dt, il.rim, 'metal');
        prism(dt, fi, islandOutline(li, wi, ch, 0.012), yt - 0.05, yt + 0.008, true, false);
      }
      if (il.edge) {
        paint(dt, il.edge, 'render');
        box(dt, fi, -li / 2 - 0.01, li / 2 + 0.01, -wi / 2 - 0.01, wi / 2 + 0.01, gk - 0.05, gk + 0.08, 15);
      }
      // the column through the island's middle, up to the soffit
      const cw = lv.column.w;
      paint(op, lv.column.c, lv.column.fin);
      if (lv.column.round) column(op, fi, 0, 0, cw / 2, yt, top);
      else box(op, fi, -cw / 2, cw / 2, -cw / 2, cw / 2, yt, top, 15);
      if (lv.column.base) {
        paint(op, lv.column.base, 'acp');
        box(op, fi, -cw / 2 - 0.02, cw / 2 + 0.02, -cw / 2 - 0.02, cw / 2 + 0.02, yt, yt + 0.6, 15);
      }
      // (the frame's feet on the base, short of its cut corners)
      if (il.frame) portal(op, fi, il.frame, li - 2 * ch + 0.2, Math.min(il.frame.h, top - yt - 1.2), yt);
      dispensers(dt, fi, lv, li, yt, il.one);
      if (il.cabinet) {
        paint(dt, il.cabinet, 'acp');
        box(dt, fi, -cw / 2 - 0.62, -cw / 2 - 0.15, -0.22, 0.22, yt, yt + 1.2, 63 - 32);
      }
      // GOIL's guard round each end of the island: one steel pipe bent into a U, its feet on the ground beside the
      // base's long sides (in from its end, by the frame's feet), its legs slanting out past the end at about 45
      // degrees, the bend across the island 0.95 m up beyond the point (Kobina's photographs); or hoops round the
      // ends (Star Oil, Puma)
      if (il.guards) {
        paint(dt, il.guards, 'metal');
        const hg = gk + 0.95, vg = wi / 2 + 0.12, rb = 0.1;
        for (const e of [-1, 1]) {
          const u0 = e * (li / 2 - 0.7), u1 = e * (li / 2 + 0.25);
          pipe(dt, fi, [[u0, -vg, gk - 0.1], [u1 - e * rb, -vg, hg - rb], [u1, -vg + rb, hg], [u1, vg - rb, hg], [u1 - e * rb, vg, hg - rb], [u0, vg, gk - 0.1]], 0.035);
        }
      }
      if (il.hoops) {
        paint(dt, il.hoops, 'metal');
        for (const e of [-1, 1]) {
          const ue = e * (li / 2 + 0.35), t = 0.05;
          box(dt, fi, ue - t, ue + t, -wi / 2, -wi / 2 + 2 * t, gk, gk + 0.9, 63 - 48);
          box(dt, fi, ue - t, ue + t, wi / 2 - 2 * t, wi / 2, gk, gk + 0.9, 63 - 48);
          box(dt, fi, ue - t, ue + t, -wi / 2, wi / 2, gk + 0.9 - 2 * t, gk + 0.9, 63);
        }
      }
    }
  }
}

/**
 * GOIL's portal frame over an island of length `li` (along the island frame's u): a flat top `h` above the base, its
 * plate 0.16 m deep, and at each end a leg of plate curving out and down to the island's end, upright at its foot (the
 * outline after the photographs: the top flat for half the half span, the legs 0.62 m through at the foot). The
 * profile is drawn in the island's long plane and stands `w` wide across it.
 */
function portal(op: Stream, fi: Frame, fr: { c: Hex; cap: Hex; w: number }, li: number, h: number, y0: number): void {
  const vo = li / 2 - 0.15, vt = 0.5 * vo, vi = Math.max(vo - 0.62, vt * 0.5 + 0.3), vti = Math.min(vt - 0.42, vi - 0.2), t = 0.16;
  const N = 8;
  const bez = (p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], s: number): [number, number] => {
    const a = (1 - s) ** 3, b = 3 * s * (1 - s) ** 2, c = 3 * s * s * (1 - s), d = s ** 3;
    return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
  };
  // half outlines, from the middle of the top out to the foot: [along, up]
  const outer: [number, number][] = [[0, h]], inner: [number, number][] = [[0, h - t]];
  for (let k = 0; k <= N; k++) {
    outer.push(bez([vt, h], [vt + 0.53 * (vo - vt), h], [vo - 0.05, 0.57 * h], [vo, 0], k / N));
    inner.push(bez([vti, h - t], [vti + 0.5 * (vi - vti), h - t], [vi - 0.03, 0.53 * (h - t)], [vi, 0], k / N));
  }
  const hw = fr.w / 2;
  for (const e of [-1, 1]) {
    for (let k = 0; k + 1 < outer.length; k++) {
      const [oa, oya] = outer[k], [ob, oyb] = outer[k + 1], [ia, iya] = inner[k], [ib, iyb] = inner[k + 1];
      paint(op, fr.c, 'acp');
      // the two faces of the plate (the profile)
      for (const sv of [-1, 1]) {
        quad(op, fi.p(e * oa, sv * hw, y0 + oya), fi.p(e * ob, sv * hw, y0 + oyb), fi.p(e * ib, sv * hw, y0 + iyb), fi.p(e * ia, sv * hw, y0 + iya),
          fi.dir(0, sv), 0, 0, Math.abs(ob - oa), Math.max(oya, iya) - Math.min(oyb, iyb));
      }
      // its outer edge (the top's in its own colour) and its inner one
      const on: [number, number] = [oyb - oya, -(ob - oa)];          // (along, up) turned outward
      const ol = Math.hypot(on[0], on[1]) || 1;
      if (k === 0) paint(op, fr.cap, 'acp');
      quad(op, fi.p(e * oa, -hw, y0 + oya), fi.p(e * ob, -hw, y0 + oyb), fi.p(e * ob, hw, y0 + oyb), fi.p(e * oa, hw, y0 + oya),
        fi.dir(-e * on[0] / ol, 0, -on[1] / ol), 0, 0, fr.w, Math.hypot(ob - oa, oyb - oya));
      if (k === 0) paint(op, fr.c, 'acp');
      const inn: [number, number] = [iyb - iya, -(ib - ia)];
      const nl = Math.hypot(inn[0], inn[1]) || 1;
      quad(op, fi.p(e * ia, -hw, y0 + iya), fi.p(e * ib, -hw, y0 + iyb), fi.p(e * ib, hw, y0 + iyb), fi.p(e * ia, hw, y0 + iya),
        fi.dir(e * inn[0] / nl, 0, inn[1] / nl), 0, 0, fr.w, Math.hypot(ib - ia, iyb - iya));
    }
  }
}

/** The dispensers on an island (its frame: u along it): one beside the column, or one either side of it. */
function dispensers(dt: Stream, fi: Frame, lv: Livery, li: number, yt: number, one?: boolean): void {
  const dsp = lv.dispenser, cw = lv.column.w;
  const at = one ? [cw / 2 + 0.6] : [-1, 1].map((e) => e * Math.min(li / 2 - 0.9, 1.9));
  for (const du of at) {
    if (one) {
      // a tall white cabinet with a broader head, the displays and nozzles on both faces, the brand low down
      paint(dt, dsp.body, 'acp');
      box(dt, fi, du - 0.46, du + 0.46, -0.25, 0.25, yt, yt + 1.68, 15);
      paint(dt, dsp.top, 'acp');
      box(dt, fi, du - 0.5, du + 0.5, -0.28, 0.28, yt + 1.68, yt + 2.0, 63 - 32);
    } else {
      paint(dt, dsp.base, 'metal');
      box(dt, fi, du - 0.5, du + 0.5, -0.28, 0.28, yt, yt + 0.25, 63 - 32);
      paint(dt, dsp.body, 'acp');
      box(dt, fi, du - 0.45, du + 0.45, -0.25, 0.25, yt + 0.25, yt + 1.55, 15);
      paint(dt, dsp.top, 'acp');
      box(dt, fi, du - 0.47, du + 0.47, -0.27, 0.27, yt + 1.55, yt + 1.95, 63 - 32);
    }
    // the displays, dark glass on both faces
    paint(dt, '#1d2226', 'metal');
    const y0 = one ? 1.0 : 1.0, y1 = one ? 1.38 : 1.35;
    for (const sv of [-1, 1]) box(dt, fi, du - 0.3, du + 0.3, sv < 0 ? -0.27 : 0.25, sv < 0 ? -0.25 : 0.27, yt + y0, yt + y1, sv < 0 ? 4 : 8);
    if (one) {
      // the nozzle holsters, dark, either side of the display
      paint(dt, '#26282b', 'acp');
      for (const sv of [-1, 1]) for (const e of [-1, 1]) {
        box(dt, fi, du + e * 0.36 - 0.06, du + e * 0.36 + 0.06, sv < 0 ? -0.33 : 0.25, sv < 0 ? -0.25 : 0.33, yt + 0.68, yt + 0.92, 63 - 32);
      }
    }
    if (dsp.logo) {
      const lh = 0.34, lw = lh * aspectOf(dsp.logo);
      for (const sv of [-1, 1]) logo(dt, fi, du, sv * 0.265, 0, sv, yt + 0.22, lh, lw, dsp.logo, dsp.body);
    }
  }
}

/** x at height y along a line of points whose heights run one way (up or down); past its ends, the nearer end's x */
function xAt(pts: [number, number][], y: number): number {
  for (let k = 0; k + 1 < pts.length; k++) {
    const [xa, ya] = pts[k], [xb, yb] = pts[k + 1];
    if ((y - ya) * (y - yb) <= 0) return ya === yb ? xa : xa + ((xb - xa) * (y - ya)) / (yb - ya);
  }
  const a = pts[0], b = pts[pts.length - 1];
  return Math.abs(y - a[1]) < Math.abs(y - b[1]) ? a[0] : b[0];
}

/**
 * A blade sign (GOIL's totem, entry and exit signs) at t = [x, y, facing]: its faces look along the road, the frame's
 * u runs across it with the tall edge at +u (to the road). The panel is cut in rows; up to the far edge's top each
 * row holds the field, the swoosh's line and the face beyond, strips between the outline and the swoosh, each split so
 * that it follows the bow; above it, the field between the tall edge and the top. Both faces carry the same (the sign
 * is one object, seen from behind as a mirror), the drawings laid on in strips that follow the bow too.
 */
function blade(st: Stream, b: Blade, t: [number, number, number], terrain: TerrainSampler): void {
  const f = new Frame(t[0], t[1], t[2]);
  const g = terrain.heightAt(t[0], t[1]);
  const yb = g + b.foot, W = b.w, H = b.h, hd = b.d / 2;
  const U = (x: number) => W / 2 - x * W;                       // fraction from the tall edge -> u
  const Z = (x: number) => b.bow * (1 - (2 * x - 1) ** 2);       // the bow: how far the panel stands out at x
  const yc = b.right[0][1];                                      // the far edge's top
  const C = 5;
  /** a strip of the panel between x(a)..x(b) at the row's two heights, on both faces, split to follow the bow */
  const strip = (xa0: number, xb0: number, ya: number, xa1: number, xb1: number, yb2: number, col: Hex) => {
    if (xb0 - xa0 < 1e-4 && xb1 - xa1 < 1e-4) return;
    const m = Math.max(1, Math.ceil(Math.max(xb0 - xa0, xb1 - xa1) * C));
    paint(st, col, 'acp');
    for (let i = 0; i < m; i++) {
      const p0 = xa0 + ((xb0 - xa0) * i) / m, p1 = xa0 + ((xb0 - xa0) * (i + 1)) / m;
      const q0 = xa1 + ((xb1 - xa1) * i) / m, q1 = xa1 + ((xb1 - xa1) * (i + 1)) / m;
      for (const sv of [-1, 1]) {
        const vv = (x: number) => Z(x) + sv * hd;
        quad(st, f.p(U(p0), vv(p0), yb + ya * H), f.p(U(p1), vv(p1), yb + ya * H), f.p(U(q1), vv(q1), yb + yb2 * H), f.p(U(q0), vv(q0), yb + yb2 * H),
          f.dir(0, sv), 0, 0, Math.abs(p1 - p0) * W, (yb2 - ya) * H);
      }
    }
  };
  const levels: number[] = [];
  for (let j = 0; j <= 12; j++) levels.push((yc * j) / 12);
  for (let j = 1; j <= 6; j++) levels.push(yc + ((1 - yc) * j) / 6);
  for (let j = 0; j + 1 < levels.length; j++) {
    const ya = levels[j], yb2 = levels[j + 1];
    const la = xAt(b.left, ya), lb = xAt(b.left, yb2);
    if (yb2 <= yc + 1e-6) {
      const ra = xAt(b.right, ya), rb = xAt(b.right, yb2);
      const sa = Math.min(xAt(b.swoosh, ya), ra), sb = Math.min(xAt(b.swoosh, yb2), rb);
      const ea = Math.min(sa + b.lw, ra), eb = Math.min(sb + b.lw, rb);
      strip(la, sa, ya, lb, sb, yb2, b.field);
      strip(sa, ea, ya, sb, eb, yb2, b.line);
      strip(ea, ra, ya, eb, rb, yb2, b.face);
    } else {
      strip(la, xAt(b.top, ya), ya, lb, xAt(b.top, yb2), yb2, b.field);
    }
  }
  // the edges: up the tall edge and over the top in the field's colour, down the far edge in the trim's
  const outline: [number, number][] = [...b.left, ...b.top.slice(1), ...b.right.slice(1)];
  const nTop = b.left.length + b.top.length - 1;
  for (let k = 0; k + 1 < outline.length; k++) {
    const [xa, ya] = outline[k], [xb, yb2] = outline[k + 1];
    paint(st, k + 1 < nTop ? b.field : b.trim, 'acp');
    // outward in the face's plane: the edge's direction (u, up) turned a quarter (up the tall edge at +u: outward +u)
    const du = U(xb) - U(xa), dy = (yb2 - ya) * H;
    quad(st, f.p(U(xa), Z(xa) - hd, yb + ya * H), f.p(U(xb), Z(xb) - hd, yb + yb2 * H), f.p(U(xb), Z(xb) + hd, yb + yb2 * H), f.p(U(xa), Z(xa) + hd, yb + ya * H),
      f.dir(dy, 0, -du), 0, 0, Math.hypot(du, dy), b.d);
  }
  // the foot: dark, a little proud of the panel, standing into the ground
  paint(st, b.base, 'acp');
  const CF = 4, fd = hd + 0.04, x0 = b.left[0][0] + 0.02, x1 = b.right[b.right.length - 1][0] - 0.02;
  for (let i = 0; i < CF; i++) {
    const xa = x0 + ((x1 - x0) * i) / CF, xb = x0 + ((x1 - x0) * (i + 1)) / CF;
    for (const sv of [-1, 1]) {
      quad(st, f.p(U(xa), Z(xa) + sv * fd, g - 0.25), f.p(U(xb), Z(xb) + sv * fd, g - 0.25), f.p(U(xb), Z(xb) + sv * fd, yb),
        f.p(U(xa), Z(xa) + sv * fd, yb), f.dir(0, sv), 0, 0, ((x1 - x0) * W) / CF, b.foot + 0.25);
    }
  }
  for (const [x, e] of [[x0, 1], [x1, -1]] as const) {
    quad(st, f.p(U(x), Z(x) - fd, g - 0.25), f.p(U(x), Z(x) + fd, g - 0.25), f.p(U(x), Z(x) + fd, yb), f.p(U(x), Z(x) - fd, yb), f.dir(e, 0), 0, 0, 2 * fd, b.foot + 0.25);
  }
  // the drawings, on both faces, in strips that follow the bow
  for (const [id, mx, my, mh] of b.marks) {
    const h = mh * H, w = h * aspectOf(id), uc = U(mx), y0 = yb + my * H - h / 2;
    const [cell, u0, v0, u1, v1] = drawing(id);
    const n = 3;
    for (const sv of [-1, 1]) {
      // left to right as seen from in front of the face: +u on the front (+v), -u on the back
      const su = sv, left = uc - su * w / 2;
      logoPaint(st, cell, b.face);
      for (let i = 0; i < n; i++) {
        const ua = left + (su * w * i) / n, ub = left + (su * w * (i + 1)) / n;
        const va = Z((W / 2 - ua) / W) + sv * (hd + 0.02), vb = Z((W / 2 - ub) / W) + sv * (hd + 0.02);
        quad(st, f.p(ua, va, y0), f.p(ub, vb, y0), f.p(ub, vb, y0 + h), f.p(ua, va, y0 + h), f.dir(0, sv),
          u0 + ((u1 - u0) * i) / n, v0, u0 + ((u1 - u0) * (i + 1)) / n, v1);
      }
    }
  }
}

function totem(op: Stream, lv: Livery, t: [number, number, number], terrain: TerrainSampler): void {
  const tm = lv.totem;
  // its faces look along the road (to the traffic both ways): the frame's u runs across the sign, v out of its faces
  const f = new Frame(t[0], t[1], t[2]);
  const g = terrain.heightAt(t[0], t[1]);
  const w = tm.w, d = tm.d, top = g + tm.h;
  const panelsH = tm.panels.reduce((a, p) => a + p.h, 0);
  const bodyBot = tm.kind === 'slab' ? g - 0.2 : top - panelsH - 0.15;
  if (tm.kind === 'slab') {
    paint(op, '#8d8a84', 'concrete');
    box(op, f, -w / 2 - 0.25, w / 2 + 0.25, -d / 2 - 0.25, d / 2 + 0.25, g - 0.2, g + 0.3, 63 - 32);
  } else {
    // posts from the ground to the panel
    paint(op, tm.post ?? '#9ea2a6', 'metal');
    const pw = 0.22;
    const xs = tm.posts === 2 ? [-w / 2 + pw / 2 + 0.05, w / 2 - pw / 2 - 0.05] : tm.posts === 1 ? [w / 2 - pw / 2 - 0.1] : [0];
    for (const x of xs) box(op, f, x - pw / 2, x + pw / 2, -pw / 2, pw / 2, g - 0.1, bodyBot + 0.05, 15);
  }
  // the body
  paint(op, tm.body, tm.kind === 'slab' ? 'acp' : 'metal');
  box(op, f, -w / 2, w / 2, -d / 2, d / 2, bodyBot, top, 63);
  // the leading edge strip (one side, top to bottom in its colours)
  if (tm.edge) {
    const n = tm.edge.c.length, ew = tm.edge.w;
    for (let k = 0; k < n; k++) {
      const y1 = top - ((top - bodyBot) * k) / n, y0 = top - ((top - bodyBot) * (k + 1)) / n;
      paint(op, tm.edge.c[k], 'acp');
      box(op, f, w / 2 - 0.02, w / 2 + ew, -d / 2 - 0.02, d / 2 + 0.02, y0, y1 + (k === 0 ? 0.02 : 0), k === 0 ? 63 - 32 : 63 - 48);
    }
    if (tm.edge.tile !== undefined) {
      // down the edge's face towards the road, from near its top
      const asp = aspectOf(tm.edge.tile), fw = d + 0.04 - 0.12, lh = Math.min(fw / asp, top - bodyBot - 1.2), lw = lh * asp;
      logo(op, f, w / 2 + ew + 0.02, 0, 1, 0, top - 0.35 - lh, lh, lw, tm.edge.tile, tm.edge.c[0]);
    }
  }
  // the panels down both faces
  let y = top - 0.05;
  for (const p of tm.panels) {
    const y0 = y - p.h;
    for (const side of [-1, 1]) {
      paint(op, p.c, 'acp');
      const dv = side * (d / 2 + 0.01);
      const a = f.p(-w / 2 + 0.06, dv, y0 + 0.03), b = f.p(w / 2 - 0.06, dv, y0 + 0.03), c = f.p(w / 2 - 0.06, dv, y - 0.03), e = f.p(-w / 2 + 0.06, dv, y - 0.03);
      quad(op, a, b, c, e, f.dir(0, side), 0, 0, w, p.h);
      if (p.tile !== undefined) {
        const asp = aspectOf(p.tile), aw = w - 0.2, ah = p.h - 0.12;
        const lw = Math.min(aw, ah * asp), lh = lw / asp;
        logo(op, f, 0, side * (d / 2 + 0.02), 0, side, y0 + (p.h - lh) / 2, lh, lw, p.tile, p.c);
      }
    }
    y = y0;
  }
}
