// Procedural footbridges: one lightweight model per real design, placed at every OSM site and adjusted per site
// (src/roads/footbridges.gen.ts, toolbox edits). Built in the bridge's own axes (src/roads/mesh.ts): u along the main
// span, v to its left, h above the walking surface's reference height `z0` (the root object's height).
//
//  arch    Shiashie and Spanner (Street View 2016-2024): a steel bowstring arch over the whole carriageway, one trussed
//          arch (two chords and a zig-zag web) each side of the deck, crossed diagonal hangers, deep steel edge girders,
//          a steel railing with mesh, pale grey paint; approach decks on X-braced steel trestles; steel stairs.
//  girder  the N1 footbridges (Street View Aug 2024): precast concrete girders over each carriageway on square concrete
//          piers with flared caps in the medians and at the edges, steel posts with a tall welded-mesh fence, straight
//          concrete stairs with a landing, running down along the road.
import { Builder, fencePanel, type MeshData, type Rgb } from './mesh';
import type { FootbridgeSite, FootbridgeStyle, StructureEdit } from './types';

export interface StructureMeshes { solid: MeshData | null; paint: MeshData | null; fence: MeshData | null; z0: number; tris: number }

/** texture layers of the road material (src/gen/roads.ts L) */
const LAYER = { asphalt: 0, concrete: 3, concreteOld: 4, concreteClean: 8 };
const COL = {
  steelPale: [204, 208, 208] as Rgb, steelGrey: [150, 155, 158] as Rgb, steelDark: [92, 96, 100] as Rgb,
  concreteBeige: [236, 228, 212] as Rgb, concrete: [200, 198, 192] as Rgb, deck: [190, 186, 178] as Rgb,
  footing: [176, 172, 164] as Rgb, tread: [184, 180, 172] as Rgb,
};

export interface FootbridgeParams {
  style: FootbridgeStyle;
  /** walking surface above the road under the main span (m) */
  deckH: number;
  /** stretch along the span, height, width */
  scale: [number, number, number];
}

export function footbridgeParams(site: FootbridgeSite, e?: StructureEdit): FootbridgeParams {
  return { style: e?.style ?? site.style, deckH: e?.deckH ?? 6.7, scale: e?.scale ?? [1, 1, 1] };
}

/**
 * Build a footbridge. `ground(u, v)` is the terrain height under a point in the bridge's axes (the caller maps it to the
 * world with the placement). Returns the meshes relative to z0 (the walking surface height).
 */
export function buildFootbridge(site: FootbridgeSite, prm: FootbridgeParams, ground: (u: number, v: number) => number): StructureMeshes {
  const [su, sh, sw] = prm.scale;
  const arch = prm.style === 'arch';
  const solid = new Builder(true), paint = new Builder(), fence = new Builder(false, true);
  const W = (arch ? 3.2 : 2.9) * sw;                 // deck width, outside to outside
  const path = site.path.map(([u, v]) => [u * su, v] as [number, number]);
  const main: [number, number] = [site.main[0] * su, site.main[1] * su];
  const roads = site.roads.map(([a, b]) => [a * su, b * su] as [number, number]);

  // the road under the main span sets the walking surface: deckH above its highest point
  let zr = -Infinity;
  for (let k = 0; k <= 12; k++) {
    const u = main[0] + ((main[1] - main[0]) * k) / 12;
    zr = Math.max(zr, ground(u, 0) + 0.05);
  }
  const z0 = zr + prm.deckH * sh;
  const G = (u: number, v: number) => ground(u, v) - z0;      // ground relative to the deck

  const deckD = arch ? 0.95 : 1.15;                           // structural depth under the walking surface
  const railH = arch ? 1.25 : 1.8;

  // ---- walkway decks along the path
  for (let k = 1; k < path.length; k++) {
    const [u0, v0] = path[k - 1], [u1, v1] = path[k];
    const len = Math.hypot(u1 - u0, v1 - v0);
    if (len < 0.05) continue;
    deck(solid, paint, fence, u0, v0, u1, v1, W, deckD, railH, arch, k === 1, k === path.length - 1);
  }

  // ---- the main span's structure and the supports
  const onMain = (u: number) => u >= main[0] - 0.5 && u <= main[1] + 0.5;
  if (arch) bowstring(paint, solid, main, W, deckD, sh);
  const piers: [number, number][] = [];                       // (u, v) of supports under the walkway
  // ends of the main span, and (girder bridges) the gaps between carriageways under it
  piers.push([main[0], 0], [main[1], 0]);
  if (!arch) {
    const segs = roads.filter(([a, b]) => b > main[0] && a < main[1]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < segs.length; i++) {
      const gap0 = segs[i - 1][1], gap1 = segs[i][0];
      if (gap1 - gap0 >= 1.0) piers.push([(gap0 + gap1) / 2, 0]);
    }
  }
  // along the rest of the path, every ~11 m (arch approaches on trestles) or ~16 m (girders), and at the corners
  for (let k = 1; k < path.length; k++) {
    const [u0, v0] = path[k - 1], [u1, v1] = path[k];
    const len = Math.hypot(u1 - u0, v1 - v0);
    const step = arch ? 11 : 16;
    const n = Math.max(1, Math.round(len / step));
    for (let j = 0; j <= n; j++) {
      const f = j / n, u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f;
      if (Math.abs(v) < 0.5 && onMain(u)) continue;
      if (piers.some(([pu, pv]) => Math.hypot(pu - u, pv - v) < 4)) continue;
      piers.push([u, v]);
    }
  }
  for (const [u, v] of piers) {
    const dir = dirAt(path, u, v);
    const g = G(u, v);
    if (g > -deckD - 0.6) continue;                           // the deck is on the ground here
    const isMainEnd = Math.abs(v) < 0.5 && (Math.abs(u - main[0]) < 0.6 || Math.abs(u - main[1]) < 0.6);
    if (arch && !isMainEnd) trestle(paint, solid, u, v, dir, W, g, -deckD);
    else pier(solid, u, v, dir, W, g, -deckD, arch ? COL.concrete : COL.concreteBeige, arch);
  }

  // ---- stairs at the two ends
  for (const st of site.stairs) {
    const end = st.at === 'start' ? path[0] : path[path.length - 1];
    const nb = st.at === 'start' ? path[1] : path[path.length - 2];
    let ou = end[0] - nb[0], ov = end[1] - nb[1];
    const ol = Math.hypot(ou, ov) || 1;
    ou /= ol; ov /= ol;                                        // outward along the end segment
    let du: number, dv: number;
    if (st.dir !== null) { du = Math.cos(st.dir); dv = Math.sin(st.dir); }
    else if (Math.abs(ou) > 0.7) { du = 0; dv = st.at === 'start' ? -1 : 1; }    // down along the road beside the end
    else { du = ou; dv = ov; }
    stair(solid, paint, fence, end[0] + ou * W * 0.5, end[1] + ov * W * 0.5, ou, ov, du, dv, W, G, arch, railH, sw);
  }

  return { solid: solid.out(), paint: paint.out(), fence: fence.out(), z0, tris: solid.tris + paint.tris + fence.tris };
}

/** direction of the path near a point (unit u, v) */
function dirAt(path: [number, number][], u: number, v: number): [number, number] {
  let best = Infinity, d: [number, number] = [1, 0];
  for (let k = 1; k < path.length; k++) {
    const [u0, v0] = path[k - 1], [u1, v1] = path[k];
    const du = u1 - u0, dv = v1 - v0, l2 = du * du + dv * dv;
    if (l2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((u - u0) * du + (v - v0) * dv) / l2));
    const dist = Math.hypot(u0 + du * t - u, v0 + dv * t - v);
    if (dist < best) { best = dist; const l = Math.sqrt(l2); d = [du / l, dv / l]; }
  }
  return d;
}

/** a walkway deck segment: slab and structure under it, railings with mesh panels both sides */
function deck(solid: Builder, paint: Builder, fence: Builder, u0: number, v0: number, u1: number, v1: number, W: number,
  deckD: number, railH: number, arch: boolean, first: boolean, last: boolean): void {
  const len = Math.hypot(u1 - u0, v1 - v0), tu = (u1 - u0) / len, tv = (v1 - v0) / len, nu = -tv, nv = tu;
  // overlap a little at the corners so segments join
  const e = W / 2;
  const a0u = u0 - (first ? 0 : tu * e), a0v = v0 - (first ? 0 : tv * e), a1u = u1 + (last ? 0 : tu * e), a1v = v1 + (last ? 0 : tv * e);
  solid.beam(a0u, a0v, a1u, a1v, W - 0.1, -0.22, 0, arch ? COL.deck : COL.concreteBeige, arch ? LAYER.concreteClean : LAYER.concrete);   // walking slab
  if (arch) {
    // two steel box edge girders and a lighter floor beam line between them
    for (const s of [1, -1]) {
      const ou = nu * s * (W / 2 - 0.2), ov = nv * s * (W / 2 - 0.2);
      paint.beam(a0u + ou, a0v + ov, a1u + ou, a1v + ov, 0.4, -deckD, 0.12, COL.steelPale);
    }
    paint.beam(a0u, a0v, a1u, a1v, W - 0.8, -deckD * 0.75, -0.22, COL.steelGrey);
  } else {
    // precast box girder: soffit narrower than the deck, chamfered fascia
    solid.beam(a0u, a0v, a1u, a1v, W - 0.6, -deckD, -0.22, COL.concreteBeige, LAYER.concrete);
    for (const s of [1, -1]) {
      const ou = nu * s * (W / 2 - 0.12), ov = nv * s * (W / 2 - 0.12);
      solid.beam(a0u + ou, a0v + ov, a1u + ou, a1v + ov, 0.24, -0.5, 0.18, COL.concreteBeige, LAYER.concrete);   // upstand
    }
  }
  // railings: posts every 2 m, a top rail, a mid rail, mesh panels
  for (const s of [1, -1]) {
    const ou = nu * s * (W / 2 - 0.08), ov = nv * s * (W / 2 - 0.08);
    const base = arch ? 0.12 : 0.18;
    const n = Math.max(1, Math.round(len / 2));
    for (let j = 0; j <= n; j++) {
      const f = j / n, u = u0 + (u1 - u0) * f + ou, v = v0 + (v1 - v0) * f + ov;
      paint.column(u, v, 0.045, base, railH, COL.steelGrey, 4);
    }
    paint.beam(u0 + ou, v0 + ov, u1 + ou, v1 + ov, 0.07, railH - 0.06, railH, COL.steelGrey);
    if (!arch) paint.beam(u0 + ou, v0 + ov, u1 + ou, v1 + ov, 0.05, 0.95, 1.0, COL.steelGrey);
    fencePanel(fence, [[u0 + ou, v0 + ov, base], [u1 + ou, v1 + ov, base]], railH - base - 0.07);
  }
}

/** bowstring arch over the main span: two trussed arches, crossed hangers */
function bowstring(paint: Builder, solid: Builder, main: [number, number], W: number, deckD: number, sh: number): void {
  const L = main[1] - main[0], c = (main[0] + main[1]) / 2;
  const rise = Math.min(11, Math.max(5, L * 0.17)) * sh;
  const depth = 0.55;                                        // between the arch's two chords
  const N = 28;
  const z = (u: number, d: number) => {                     // chord height (d = 0 lower, 1 upper) above the walkway
    const x = (u - c) / (L / 2);
    return (rise - (1 - d) * depth) * (1 - x * x) + 0.1 + d * depth * 0.35 * (1 - x * x * 0.2);
  };
  for (const s of [1, -1]) {
    const v = s * (W / 2 + 0.05);
    const lower: number[][] = [], upper: number[][] = [];
    for (let k = 0; k <= N; k++) {
      const u = main[0] + (L * k) / N;
      lower.push([u, v, z(u, 0)]);
      upper.push([u, v, Math.max(z(u, 1), z(u, 0) + 0.05)]);
    }
    paint.tube(upper, 0.21, COL.steelPale, 10);
    paint.tube(lower, 0.16, COL.steelPale, 10);
    // zig-zag web between the chords
    for (let k = 1; k < N - 1; k++) {
      const a = lower[k], b = upper[k + 1];
      if (b[2] - a[2] < 0.15) continue;
      paint.tube([a, b], 0.045, COL.steelPale, 4);
    }
    // crossed diagonal hangers from the lower chord down to the edge girder
    const H = 9;
    for (let k = 1; k < H; k++) {
      const ud = main[0] + (L * k) / H;
      for (const lean of [-1, 1]) {
        const ua = ud + lean * L * 0.16;
        if (ua < main[0] + L * 0.06 || ua > main[1] - L * 0.06) continue;
        paint.tube([[ud, v, 0.12], [ua, v, z(ua, 0) - 0.05]], 0.04, COL.steelPale, 4);
      }
    }
    // the arch springs from a steel shoe on the girder end
    for (const ue of main) paint.beam(ue - 0.6, v, ue + 0.6, v, 0.55, -deckD, 0.45, COL.steelPale);
  }
  // cross beams under the deck at the span ends (bearing diaphragms)
  for (const ue of main) solid.beam(ue, -W / 2 - 0.3, ue, W / 2 + 0.3, 1.0, -deckD - 0.25, -deckD + 0.05, COL.concrete, LAYER.concreteClean);
}

/** concrete pier: a square column with a flared cap and a crosshead (girder), or two round columns (arch span ends) */
function pier(solid: Builder, u: number, v: number, dir: [number, number], W: number, g: number, top: number, col: Rgb, twin: boolean): void {
  const nu = -dir[1], nv = dir[0];
  const capH = 0.55, colTop = top - 0.35 - capH;
  const lay = twin ? LAYER.concreteClean : LAYER.concrete;
  if (twin) {
    for (const s of [1, -1]) solid.column(u + nu * s * W * 0.32, v + nv * s * W * 0.32, 0.36, g - 0.4, top - 0.3, col, 10, LAYER.concreteClean, 0);
  } else {
    solid.column(u, v, 0.42, g - 0.4, colTop, col, 4, lay, Math.atan2(dir[1], dir[0]) + Math.PI / 4);
    // flared cap: a frustum from the column to the crosshead
    const r0 = 0.42, r1 = 0.85;
    const ang0 = Math.atan2(dir[1], dir[0]) + Math.PI / 4;
    const ring = (r: number, h: number) => Array.from({ length: 4 }, (_, k) => {
      const a = ang0 + (k / 4) * Math.PI * 2;
      return [u + Math.cos(a) * r, v + Math.sin(a) * r, h];
    });
    const b = ring(r0, colTop), t = ring(r1, colTop + capH);
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      const ids = [b[k], b[k2], t[k2], t[k]].map((p) => solid.v(p[0], p[1], p[2], col, lay));
      solid.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  // crosshead under the deck, across it
  solid.beam(u - nu * (W / 2 + 0.1), v - nv * (W / 2 + 0.1), u + nu * (W / 2 + 0.1), v + nv * (W / 2 + 0.1), 0.9, top - 0.35, top, col, lay);
  // footing
  solid.column(u, v, twin ? W * 0.55 : 0.85, g - 0.6, g + 0.12, COL.footing, 4, LAYER.concreteOld, Math.atan2(dir[1], dir[0]) + Math.PI / 4);
}

/** steel trestle bent: two square posts with X bracing and a cap beam, on concrete pads */
function trestle(paint: Builder, solid: Builder, u: number, v: number, dir: [number, number], W: number, g: number, top: number): void {
  const nu = -dir[1], nv = dir[0], o = W / 2 - 0.25;
  const pts = [1, -1].map((s) => [u + nu * s * o, v + nv * s * o]);
  for (const [pu, pv] of pts) {
    paint.column(pu, pv, 0.16, g, top, COL.steelPale, 4);
    solid.column(pu, pv, 0.45, g - 0.3, g + 0.15, COL.footing, 4, LAYER.concreteOld);
  }
  const h = top - g;
  const bays = Math.max(1, Math.round(h / 3));
  for (let b = 0; b < bays; b++) {
    const h0 = g + (h * b) / bays + 0.2, h1 = g + (h * (b + 1)) / bays - 0.1;
    paint.tube([[pts[0][0], pts[0][1], h0], [pts[1][0], pts[1][1], h1]], 0.05, COL.steelPale, 4);
    paint.tube([[pts[1][0], pts[1][1], h0], [pts[0][0], pts[0][1], h1]], 0.05, COL.steelPale, 4);
    paint.beam(pts[0][0], pts[0][1], pts[1][0], pts[1][1], 0.12, h1 - 0.12, h1, COL.steelPale);
  }
  paint.beam(u - nu * (W / 2 + 0.1), v - nv * (W / 2 + 0.1), u + nu * (W / 2 + 0.1), v + nv * (W / 2 + 0.1), 0.35, top - 0.3, top, COL.steelPale);
}

/**
 * Stairs from the walkway down to the ground: a top landing at the deck end, then flights of 0.165 m risers and 0.30 m
 * goings in direction (du, dv), with a half landing on long runs; concrete (girder) or steel (arch), railings both sides.
 */
function stair(solid: Builder, paint: Builder, fence: Builder, pu: number, pv: number, ou: number, ov: number, du: number, dv: number,
  W: number, G: (u: number, v: number) => number, arch: boolean, railH: number, sw: number): void {
  const sw2 = Math.max(1.6, 2.1 * sw);                       // stair width
  const nu = -dv, nv = du;                                   // across the flight
  // top landing: a square at the end of the deck, the flight leaves from its far side (straight) or its side (turned)
  const straight = du * ou + dv * ov > 0.7;
  const lu = pu, lv = pv;
  const ls = Math.max(W, sw2) + 0.2;
  solid.beam(lu - ou * ls / 2 + 0 * nu, lv - ov * ls / 2, lu + ou * ls / 2, lv + ov * ls / 2, ls, -0.3, 0, COL.deck, LAYER.concreteClean);
  // flight start: the landing's edge in the flight direction, shifted sideways so a turned flight runs beside the deck
  let su = lu + du * ls / 2, sv = lv + dv * ls / 2;
  if (!straight) { su += ou * (ls / 2 - sw2 / 2); sv += ov * (ls / 2 - sw2 / 2); }
  const riser = 0.165, going = 0.3;
  let h = 0;                                                  // relative to the deck
  let cu = su, cv = sv;
  const g0 = G(su + du * 8, sv + dv * 8);
  const total = -g0;
  if (total < 0.6) return;
  const nSteps = Math.round(total / riser);
  const half = nSteps > 18 ? Math.floor(nSteps / 2) : -1;
  const col = arch ? COL.steelGrey : COL.tread;
  const layer = LAYER.concreteClean;
  const sideL: [number, number, number][] = [], sideR: [number, number, number][] = [];
  const pushSide = (u: number, v: number, hh: number) => {
    sideL.push([u + nu * (sw2 / 2 - 0.05), v + nv * (sw2 / 2 - 0.05), hh]);
    sideR.push([u - nu * (sw2 / 2 - 0.05), v - nv * (sw2 / 2 - 0.05), hh]);
  };
  pushSide(cu, cv, h);
  for (let i = 0; i < nSteps; i++) {
    if (i === half) {
      // half landing, 1.5 m, on a column
      const lu2 = cu + du * 1.5, lv2 = cv + dv * 1.5;
      solid.beam(cu, cv, lu2, lv2, sw2, h - 0.3, h, COL.deck, layer);
      const gl = G((cu + lu2) / 2, (cv + lv2) / 2);
      if (arch) paint.column((cu + lu2) / 2, (cv + lv2) / 2, 0.14, gl, h - 0.3, COL.steelPale, 4);
      else solid.column((cu + lu2) / 2, (cv + lv2) / 2, 0.3, gl - 0.3, h - 0.3, COL.concreteBeige, 4, LAYER.concrete);
      cu = lu2; cv = lv2;
      pushSide(cu, cv, h);
    }
    const nu2 = cu + du * going, nv2 = cv + dv * going;
    // tread block: from the riser below to this tread (a stepped prism with a sloping soffit underneath)
    solid.beam(cu, cv, nu2, nv2, sw2, h - riser - 0.18, h - riser, col, layer, h - riser - 0.18 - riser, h - riser);
    cu = nu2; cv = nv2; h -= riser;
    pushSide(cu, cv, h);
  }
  // stringers / soffit under the flights
  if (arch) {
    for (const s of [1, -1]) paint.beam(su + nu * s * sw2 / 2, sv + nv * s * sw2 / 2, cu + nu * s * sw2 / 2, cv + nv * s * sw2 / 2, 0.12, -0.45, 0, COL.steelPale, 0, h - 0.45, h);
  } else {
    solid.beam(su, sv, cu, cv, sw2 - 0.1, -0.5, -0.2, COL.concreteBeige, LAYER.concrete, h - 0.35, h - 0.05);
  }
  // railings: mesh panels on the sloping sides and a handrail
  for (const side of [sideL, sideR]) {
    const step = Math.max(1, Math.floor(side.length / 8));
    const pts: [number, number, number][] = side.filter((_, k) => k % step === 0 || k === side.length - 1);
    fencePanel(fence, pts.map(([u, v, hh]) => [u, v, hh + 0.05]), railH - 0.15);
    paint.tube(pts.map(([u, v, hh]) => [u, v, hh + railH - 0.05]), 0.035, COL.steelGrey, 4);
    for (const [u, v, hh] of pts) paint.column(u, v, 0.04, hh, hh + railH, COL.steelGrey, 4);
  }
  // a foot slab where the stairs meet the ground
  solid.beam(cu, cv, cu + du * 1.2, cv + dv * 1.2, sw2 + 0.4, h - 0.3, h + 0.02, COL.footing, LAYER.concreteOld);
}
