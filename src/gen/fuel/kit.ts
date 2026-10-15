// A fuel station from its row (src/fuel/stations.gen.ts, overrides) and its brand's livery (src/fuel/brands.ts): the
// canopy (a slab on the station's frame, rounded in plan when the brand's is, its fascia in the brand's bands with the
// logos on it), the columns, the pump islands and their dispensers, the forecourt slab and the price totem by the road.
// Built into the authored buildings' streams of the chunk the canopy's centre is in (src/gen/hero/chunk.ts): the
// structure in `op` (seen as far as the city loads), the dispensers and hoops in `dt` (near the camera only).
// Every size comes from the row or the livery, so a station is customised by its row and a brand by its livery.
import { ASPECT } from '../../fuel/brands';
import type { Hex, Livery, StationRow } from '../../fuel/types';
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
/** a logo face: the atlas tile's drawing across the face's uv, over `bg` where the drawing is clear */
function logoPaint(st: Stream, tile: number, bg: Hex): void {
  const c = rgbHex(bg);
  st.c[0] = c[0]; st.c[1] = c[1]; st.c[2] = c[2]; st.c[3] = 16 + tile;
  st.e[0] = 90; st.e[1] = 0; st.e[2] = 255; st.e[3] = 0;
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
  /** world direction of a frame direction */
  dir(du: number, dv: number): P3 { return [this.ux * du + this.vx * dv, 0, -(this.uy * du + this.vy * dv)]; }
  local(u: number, v: number): [number, number] { return [this.ox + this.ux * u + this.vx * v, this.oy + this.uy * u + this.vy * v]; }
}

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

/** A logo face on the plane facing (du, dv) at depth `d` in front of a frame point, w x h, its tile's drawing fitted. */
function logo(st: Stream, f: Frame, cu: number, cv: number, du: number, dv: number, y0: number, h: number, w: number, tile: number, bg: Hex): void {
  // the face's own axis, left to right as seen from in front of it: the facing direction turned a quarter clockwise
  const su = dv, sv = -du;
  const a = f.p(cu - su * w / 2, cv - sv * w / 2, y0), b = f.p(cu + su * w / 2, cv + sv * w / 2, y0);
  const c = f.p(cu + su * w / 2, cv + sv * w / 2, y0 + h), d = f.p(cu - su * w / 2, cv - sv * w / 2, y0 + h);
  logoPaint(st, tile, bg);
  const [u0, v0, u1, v1] = drawing(tile);
  quad(st, a, b, c, d, f.dir(du, dv), u0, v0, u1, v1);
}

/** where a tile's drawing is within its square (tools/fuel/logos.mjs: centred at its aspect, 8 px in from the edges) */
function drawing(tile: number): [number, number, number, number] {
  const a = ASPECT[tile], k = 240 / 256 / 2;
  return a >= 1 ? [0.5 - k, 0.5 - k / a, 0.5 + k, 0.5 + k / a] : [0.5 - k * a, 0.5 - k, 0.5 + k * a, 0.5 + k];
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

/** One station into the chunk's streams. `g` sampler: the terrain's height (local x, y). */
export function buildStation(s: StationRow, terrain: TerrainSampler, op: Stream, dt: Stream): void {
  const lv: Livery = liveryOf(s.b, s.id);
  const f = new Frame(s.x, s.y, s.h);
  const L = s.L, D = s.D;
  // the canopy stands at the ground under its centre; the forecourt slab follows the ground in 3 m cells, a little
  // above it (the terrain mesh is coarser than its samples)
  const g = terrain.heightAt(s.x, s.y);
  if (L > 0 && D > 0) {
    const m = 1.8, U = L / 2 + m, V = D / 2 + m;
    const nu = Math.max(1, Math.ceil((2 * U) / 3)), nv = Math.max(1, Math.ceil((2 * V) / 3));
    const hy: number[] = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = -U + (2 * U * i) / nu, v = -V + (2 * V * j) / nv;
      hy.push(terrain.heightAt(...f.local(u, v)) + 0.1);
    }
    paint(op, '#bdb9b0', 'concrete');
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const u0 = -U + (2 * U * i) / nu, u1 = -U + (2 * U * (i + 1)) / nu, v0 = -V + (2 * V * j) / nv, v1 = -V + (2 * V * (j + 1)) / nv;
      const k = j * (nu + 1) + i;
      quad(op, f.p(u0, v0, hy[k]), f.p(u1, v0, hy[k + 1]), f.p(u1, v1, hy[k + nu + 2]), f.p(u0, v1, hy[k + nu + 1]), [0, 1, 0], u0, v0, u1, v1);
    }
    canopy(op, f, lv, L, D, g + s.H);
    islands(op, dt, f, lv, s, terrain);
  }
  if (s.t) totem(op, lv, s.t, terrain);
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
  const w = lg.h * ASPECT[lg.tile];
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
        logo(op, f, du === 0 ? cu : du * off, du === 0 ? dv * off : cv, du, dv, y0 + (ph - lg.h) / 2, lg.h, w, lg.tile, lg.panel);
      } else {
        const off = dist + 0.03;
        logo(op, f, du === 0 ? cu : du * off, du === 0 ? dv * off : cv, du, dv, yl, Math.min(lg.h, F), w * Math.min(1, F / lg.h), lg.tile, cn.bands[0].c);
      }
    }
  }
}

function islands(op: Stream, dt: Stream, f: Frame, lv: Livery, s: StationRow, terrain: TerrainSampler): void {
  const [rows, per] = s.i ?? [1, 1];
  const L = s.L, D = s.D, H = s.H;
  const g = terrain.heightAt(s.x, s.y);
  for (let r = 0; r < rows; r++) {
    const v = -D / 2 + (D * (r + 0.5)) / rows;
    for (let k = 0; k < per; k++) {
      const u = -L / 2 + (L * (k + 0.5)) / per;
      const yk = terrain.heightAt(...f.local(u, v)) + 0.1, yt = yk + 0.2;
      const li = Math.max(3.2, Math.min(7.5, L / per - 2.6)), wi = 1.25;
      // the island: a raised kerb, its edge painted
      paint(op, lv.island.kerb, 'concrete');
      box(op, f, u - li / 2, u + li / 2, v - wi / 2, v + wi / 2, yk, yt, 63 - 32);
      if (lv.island.edge) {
        paint(dt, lv.island.edge, 'render');
        box(dt, f, u - li / 2 - 0.01, u + li / 2 + 0.01, v - wi / 2 - 0.01, v + wi / 2 + 0.01, yk + 0.02, yk + 0.12, 15);
      }
      // the column through the island's middle, up to the soffit
      const cw = lv.column.w;
      paint(op, lv.column.c, lv.column.fin);
      box(op, f, u - cw / 2, u + cw / 2, v - cw / 2, v + cw / 2, yt, g + H, 15);
      if (lv.column.base) {
        paint(op, lv.column.base, 'acp');
        box(op, f, u - cw / 2 - 0.02, u + cw / 2 + 0.02, v - cw / 2 - 0.02, v + cw / 2 + 0.02, yt, yt + 0.6, 15);
      }
      // dispensers either side of the column
      const dsp = lv.dispenser;
      for (const side of [-1, 1]) {
        const du = u + side * Math.min(li / 2 - 0.9, 1.9);
        paint(dt, dsp.base, 'metal');
        box(dt, f, du - 0.5, du + 0.5, v - 0.28, v + 0.28, yt, yt + 0.25, 63 - 32);
        paint(dt, dsp.body, 'acp');
        box(dt, f, du - 0.45, du + 0.45, v - 0.25, v + 0.25, yt + 0.25, yt + 1.55, 15);
        paint(dt, dsp.top, 'acp');
        box(dt, f, du - 0.47, du + 0.47, v - 0.27, v + 0.27, yt + 1.55, yt + 1.95, 63 - 32);
        // the displays, dark glass on both faces
        paint(dt, '#1d2226', 'metal');
        for (const sv of [-1, 1]) box(dt, f, du - 0.3, du + 0.3, sv < 0 ? v - 0.27 : v + 0.25, sv < 0 ? v - 0.25 : v + 0.27, yt + 1.0, yt + 1.35, sv < 0 ? 4 : 8);
      }
      // steel hoops round the island's ends (Star Oil, Puma)
      if (lv.island.hoops) {
        paint(dt, lv.island.hoops, 'metal');
        for (const e of [-1, 1]) {
          const ue = u + e * (li / 2 + 0.35), t = 0.05;
          box(dt, f, ue - t, ue + t, v - wi / 2, v - wi / 2 + 2 * t, yk, yk + 0.9, 63 - 48);
          box(dt, f, ue - t, ue + t, v + wi / 2 - 2 * t, v + wi / 2, yk, yk + 0.9, 63 - 48);
          box(dt, f, ue - t, ue + t, v - wi / 2, v + wi / 2, yk + 0.9 - 2 * t, yk + 0.9, 63);
        }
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
      const asp = ASPECT[tm.edge.tile], fw = d + 0.04 - 0.12, lh = Math.min(fw / asp, top - bodyBot - 1.2), lw = lh * asp;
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
        const asp = ASPECT[p.tile], aw = w - 0.2, ah = p.h - 0.12;
        const lw = Math.min(aw, ah * asp), lh = lw / asp;
        logo(op, f, 0, side * (d / 2 + 0.02), 0, side, y0 + (p.h - lh) / 2, lh, lw, p.tile, p.c);
      }
    }
    y = y0;
  }
}
