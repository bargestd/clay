// A project's own roads laid (the Cars pack): where each runs, its corners, what is between them and who stops are worked out in Rust
// (wasm/clay-roads `plan`, the same that the traffic drives by); here they are made into the city's layout with the pieces the city's editor
// roads are made with: kerbs, footways and steps (../sideMeshes.ts), paving (../cityMesh.ts), manholes, ruts and patches (../carriageway.ts),
// Clay's painted lines. Nothing of the city is asked for: no ground, network or edits of its own. Worker code.
//
// Cost: once a change. A straight is two stations however long, a bend one every 5 degrees; three meshes however many roads.
import type { DrawnRoadsResult } from '../../workers/drawnRoads';
import { L, paverParams } from '../../gen/roadKinds';
import { FurnitureBudget } from '../../vendor/roads/furnitureLimits';
import type { GroundDrape } from '../../vendor/roads/groundDrape';
import type { RoadMarking } from '../../vendor/roads/roadClasses';
import type { BandStation } from '../../vendor/roads/three/curbs';
import { readRoadFurniture } from '../../vendor/roads/three/furnitureConfig';
import { MeshBuilder, emitMarking, emitTransverseBar } from '../../vendor/roads/three/meshBuilder';
import { pathLength, trimFrames, type PathFrame } from '../../vendor/roads/three/roadPath';
import { carriagewayDecals, ownerList, type Drawn } from '../carriageway';
import { CityDecals, CitySolid, WHITE, angleOfNormal, dustCode, emitStrip, markingDecals, paintOf, wearParams } from '../cityMesh';
import { MATERIAL_LAYER, isAsphalt, isSealed, type RoadLook } from '../look';
import { side1, sideDecals, type CitySides, type SidesResult } from '../sideMeshes';
import { sideBands, type RoadSides, type SideBand, type SideSpec } from '../sides';
import { cornerOf, ownLines, ownLook, ownSides, type OwnRoad, type RoadLines } from './road';

/** a line without the points a hair from the next: what is worked out from one to the next (how tight it turns) is not theirs */
const spaced = (f: readonly PathFrame[]): PathFrame[] => f.filter((q, i) => i === 0 || i === f.length - 1 || (q.s - f[0].s > 0.25 && f[f.length - 1].s - q.s > 0.25));

/** how far the paint lies over the road (m): what stands on the road is not seen to sink in it */
const PAINT = 0.005;
const WHITE_PAINT = '#e8e8e4', YELLOW_PAINT = '#e6d24a';
const SOLID = null, CENTRE_DASH = { on: 3, off: 6 }, LANE_DASH = { on: 3, off: 9 };

interface Laid { r: OwnRoad; look: RoadLook; sides: RoadSides; lines: RoadLines; lanes: number; oneWay: boolean }
type Side = 0 | 1;

/** the roads as the planner reads them (wasm/clay-roads lib.rs HEAD) */
function asked(list: readonly Laid[]): Float64Array {
  const out: number[] = [], wide = (s: SideSpec): number => { const b = sideBands(s); return b.length ? b[b.length - 1].to : 0; };
  for (const { r, sides } of list) out.push(r.lf, r.lb, r.cls, r.hw, cornerOf(r), wide(sides.l), wide(sides.r), r.pts.length, ...r.pts.flat());
  return Float64Array.from(out);
}

/** the lines along a road, but for its edges' */
function painted({ r, lines, lanes, oneWay }: Laid): RoadMarking[] {
  const out: RoadMarking[] = [], w = (2 * r.hw) / lanes;
  for (let k = 1; k < lanes; k++) {
    const offset = -r.hw + k * w;
    if (oneWay || k !== r.lb) { out.push({ offset, width: 0.15, color: WHITE_PAINT, role: 'lane', dash: LANE_DASH }); continue; }
    const line = (at: number, dash: RoadMarking['dash']): void => { out.push({ offset: at, width: 0.15, color: YELLOW_PAINT, role: 'centre', dash }); };
    if (lines.centre === 'double') { line(offset - 0.15, SOLID); line(offset + 0.15, SOLID); }
    else if (lines.centre !== 'none') line(offset, lines.centre === 'solid' ? SOLID : CENTRE_DASH);
  }
  return out;
}

const station = (f: PathFrame, y: number): BandStation => ({ s: f.s, x: f.x, z: f.z, nx: f.nx, nz: f.nz, kerbLateral: 0, datumY: y, innerY: y, outerY: y, pavedWidth: 0 });

/** a line in lengths that each keep to a way (to 25 degrees), and the way of each: block paving is laid straight, and cut where it turns */
function courses(f: readonly PathFrame[]): { f: readonly PathFrame[]; way: number }[] {
  const out: { f: readonly PathFrame[]; way: number }[] = [];
  for (let a = 0, i = 1; i < f.length; i++) {
    if (i < f.length - 1 && f[a].tx * f[i + 1].tx + f[a].tz * f[i + 1].tz > 0.906) continue;
    // (the way most of it goes)
    let most = -1, k = a;
    for (let j = a; j < i; j++) if (f[j + 1].s - f[j].s > most) { most = f[j + 1].s - f[j].s; k = j; }
    const x = f[k + 1].x - f[k].x, z = f[k + 1].z - f[k].z;
    out.push({ f: f.slice(a, i + 1).map((q) => ({ ...q, s: q.s - f[a].s })), way: wayOf(-z, x) });
    a = i;
  }
  return out;
}
const wayOf = (nx: number, nz: number): number => paverParams(angleOfNormal(nx, nz), 0, 0, 0)[0];

/** the tightest a line turns to its right (m) */
function tightest(f: readonly PathFrame[]): number {
  let r = Infinity;
  for (let i = 1; i < f.length; i++) { const turn = f[i - 1].tx * f[i].tz - f[i - 1].tz * f[i].tx; if (turn > 1e-4) r = Math.min(r, (f[i].s - f[i - 1].s) / turn); }
  return r;
}

export function layRoads(roads: readonly OwnRoad[], plan: (d: Float64Array) => Float64Array, { wear, level }: { wear: boolean; level: number }, transfer: Transferable[]): DrawnRoadsResult {
  const list = roads.map((r): Laid => ({ r, look: ownLook(r), sides: ownSides(r), lines: ownLines(r), lanes: Math.max(1, r.lf + r.lb), oneWay: r.lb === 0 || r.lf === 0 }));
  const byId = new Map(list.map((l) => [l.r.id, l])), looks = (id: string): RoadLook => byId.get(id)!.look;
  const flat = new CitySolid(wear), raised = new CitySolid(wear), decals = new CityDecals();
  const drape: GroundDrape = { sample: () => level, spacing: Infinity, step: Infinity }, ground = drape.sample;
  const city: CitySides = { flat, raised, decals, wear, looks, lift: 0 }, none = readRoadFurniture({}), budget = new FurnitureBudget(), spare = new MeshBuilder();
  const away: SidesResult = { drains: [], trees: [], roads: [] }, paint = new Map<Laid, MeshBuilder>();
  const paintOn = (l: Laid): MeshBuilder => { let m = paint.get(l); if (!m) paint.set(l, (m = new MeshBuilder())); return m; };

  // ---- what the planner says, read in turn
  const d = plan(asked(list));
  let o = 4;
  const line = (): PathFrame[] => { const n = d[o++], f: PathFrame[] = []; for (let i = 0; i < n; i++, o += 5) f.push({ x: d[o], z: -d[o + 1], tx: d[o + 2], tz: -d[o + 3], nx: d[o + 3], nz: d[o + 2], s: d[o + 4] }); return f; };

  /** a side laid along a line, out from `half`; paved one way (`way`), or as it turns */
  const lay = (id: string, l: Laid, f: readonly PathFrame[], half: number, side: -1 | 1, spec: SideSpec, bands: readonly SideBand[], baseS: number, way?: number): void => {
    const blocks = spec.footway.pave === 'pavers' && bands.some((b) => b.item === 'footway');
    for (const c of blocks && way === undefined ? courses(f) : [{ f, way }]) {
      const at = [flat.nv, raised.nv];
      side1_(id, l, c.f, half, side, spec, bands, baseS);
      if (c.way !== undefined) { flat.course(at[0], c.way); raised.course(at[1], c.way); }
      baseS += pathLength(c.f);
    }
  };
  const side1_ = (id: string, l: Laid, f: readonly PathFrame[], half: number, side: -1 | 1, spec: SideSpec, bands: readonly SideBand[], baseS: number): void => {
    const edge = { id, entityId: l.r.id, profile: { surfaceHalfWidth: half, surfaceColor: '' } }, len = pathLength(f);
    flat.owner = raised.owner = l.r.id;
    sideDecals(edge, f, len, [], side, spec, bands, none, drape, city, baseS);
    if (bands.length) side1(edge, f, len, [], side, side < 0 ? 'l' : 'r', spec, bands, none, drape, spare, budget, away, city, baseS);
  };
  /** a footway's end closed, where it stops: `way` 1 at the end of its line, -1 at its start */
  const close = (f: PathFrame, half: number, side: -1 | 1, bands: readonly SideBand[], way: -1 | 1): void => {
    for (const b of bands) {
      if (b.item !== 'footway' || b.rise < 0.02) continue;
      const at = (q: number, y: number): number => raised.v(f.x + f.nx * side * (half + q), level + y, f.z + f.nz * side * (half + q), L.concreteClean, [200, 196, 190]);
      raised.quadFacing(at(b.from, -0.05), at(b.to, -0.05), at(b.to, b.rise), at(b.from, b.rise), f.tx * way, f.tz * way);
    }
  };

  /** how far in from a side its edge line runs: clear of the grates in front of a kerb (sideMeshes.ts sideDecals) */
  const inset = (l: Laid, key: 'l' | 'r'): number => (sideBands(l.sides[key])[0]?.item === 'curb' && isSealed(l.look.material) && l.look.grates ? 0.66 : 0.2);

  // ---- the roads between their junctions
  const edges: Drawn[] = [];
  for (let k = 0; k < d[0]; k++) {
    const l = list[d[o]], s0 = d[o + 1], trim = [d[o + 2], d[o + 3]], bare = [d[o + 4], d[o + 5]], dead = [d[o + 6], d[o + 7]];
    o += 8;
    const whole = line(), len = pathLength(whole), { r, look } = l, hw = r.hw, id = `${r.id}:${k}`;
    const f = trimFrames(whole, trim[0], len - trim[1]), baseS = s0 + trim[0];
    if (f.length < 2) continue;
    flat.owner = r.id;
    if (wear && isAsphalt(look.material)) {
      // (with its place on the road: lanes, wheel paths and edges are worn by it)
      const col = wearParams(look, l.lanes, l.oneWay), layer = MATERIAL_LAYER[look.material], dust = dustCode(look);
      let a = -1, b = -1;
      for (const q of f) {
        const [c, e] = [-hw, hw].map((t) => flat.v(q.x + q.nx * t, level, q.z + q.nz * t, layer, col, baseS + q.s, t, hw, dust));
        if (a >= 0) flat.quadUp(a, b, e, c);
        a = c; b = e;
      }
    } else for (const c of look.material === 'pavers' ? courses(f) : [{ f, way: 0 }]) {
      const at = flat.nv;
      emitStrip(flat, c.f.map((q) => station(q, level)), 1, -hw, hw, 1, () => level, paintOf(look.material, look, wear));
      if (look.material === 'pavers') flat.course(at, c.way);
    }
    for (const [key, side] of [['l', -1], ['r', 1]] as const) {
      const spec = l.sides[key], bands = sideBands(spec);
      lay(id, l, f, hw, side, spec, bands, baseS);
      if (dead[0]) close(f[0], hw, side, bands, -1);
      if (dead[1]) close(f[f.length - 1], hw, side, bands, 1);
    }
    edges.push({ edge: { id, entityId: r.id, profile: { laneWidth: (2 * hw) / l.lanes, lanes: l.lanes, carriagewayHalfWidth: hw } }, frames: f, baseS });
    const m = paintOn(l), on = trimFrames(whole, bare[0], len - bare[1]);
    for (const q of painted(l)) {
      // (whole dashes, as much of the gap at the one end as at the other)
      const L = pathLength(on), { on: dash, off } = q.dash ?? { on: 0, off: 0 }, spare = q.dash ? (L - dash) % (dash + off) : 0;
      if (q.dash && L < dash) continue;
      emitMarking(m, spare > 0.1 ? trimFrames(on, spare / 2, L - spare / 2) : on, q, ground, PAINT, 4);
    }
    if (l.lines.edges) for (const [key, t] of [['l', -1], ['r', 1]] as const) emitMarking(m, f, { offset: t * (hw - inset(l, key)), width: 0.12, color: WHITE_PAINT, role: 'edge', dash: SOLID }, ground, PAINT, 4);
  }

  // ---- the corners: the kerb goes round from one road's side to the next's
  for (let k = 0; k < d[1]; k++) {
    const A = list[d[o]], sa = d[o + 1] as Side, B = list[d[o + 2]], sb = d[o + 3] as Side;
    o += 4;
    const f = spaced(line()), [pa, pb] = [A.sides[sa ? 'r' : 'l'], B.sides[sb ? 'r' : 'l']], [ba, bb] = [sideBands(pa), sideBands(pb)], len = pathLength(f);
    if (f.length < 2 || len < 0.05) continue;
    // (the kerb and footway of whoever's they are; the two roads' each to the middle, but a footway only the one has goes all the way round and ends there)
    const walks = (b: readonly SideBand[]): boolean => b.some((q) => q.item === 'footway'), all = walks(ba) === walks(bb) ? !ba.length !== !bb.length : true;
    const mine = walks(ba) || (!walks(bb) && ba.length > 0), a = all && !mine ? [B, pb, bb] as const : [A, pa, ba] as const, b = all && mine ? a : [B, pb, bb] as const;
    // (a footway no wider than the corner has room for, going from the one's width to the other's on the way round)
    const reach = (q: readonly SideBand[]): number => (q.length ? q[q.length - 1].to : 0), room = tightest(f) - 0.05;
    const from = Math.min(room, reach(a[2])), to = Math.min(room, reach(b[2])), most = Math.max(from, to);
    const wide = (t: number): number => from + (to - from) * t * t * (3 - 2 * t);
    const fit = (b: readonly SideBand[], w: number): SideBand[] => b.filter((q) => q.from < w).map((q, n) => (n === b.length - 1 || q.to > w ? { ...q, to: w } : q));
    const piece = (l: Laid, spec: SideSpec, b: readonly SideBand[], q: readonly PathFrame[], n: string, end: PathFrame): void => {
      const at = [flat.nv, raised.nv], kerb = b[0]?.item === 'footway' ? 0 : (b[0]?.to ?? 0);
      lay(`${l.r.id}:corner${k}${n}`, l, q, 0, 1, spec, fit(b, most), n === 'b' ? len / 2 : 0, wayOf(end.nx, end.nz));
      if (from !== to) [flat, raised].forEach((m, i) => m.pull(at[i], f, (out, s) => (out <= kerb ? out : kerb + ((out - kerb) * (wide(s / len) - kerb)) / Math.max(0.01, most - kerb))));
    };
    const one = trimFrames(f, 0, len / 2), two = trimFrames(f, len / 2, len), alike = (q: SideSpec): string => JSON.stringify({ ...q, footway: { ...q.footway, w: 0 } });
    piece(...a, one, 'a', f[0]); piece(...b, two, 'b', f[f.length - 1]);
    if (all) { if (mine) close(f[f.length - 1], 0, 1, fit(ba, to), 1); else close(f[0], 0, 1, fit(bb, from), -1); }
    else if (alike(pa) !== alike(pb)) { close(two[0], 0, 1, fit(ba, wide(0.5)), 1); close(two[0], 0, 1, fit(bb, wide(0.5)), -1); }
    // (the edge line of a road that goes by keeps going)
    if (A === B && A.lines.edges) emitMarking(paintOn(A), f, { offset: -inset(A, sa ? 'r' : 'l'), width: 0.12, color: WHITE_PAINT, role: 'edge', dash: SOLID }, ground, PAINT, 4);
  }

  // ---- what is between them
  for (let k = 0; k < d[2]; k++) {
    const l = list[d[o]], nv = d[o + 1], ni = d[o + 2], p = paintOf(l.look.material, l.look, wear), col = p.col(0), v: number[] = [];
    o += 3;
    flat.owner = l.r.id;
    const at = o;
    for (let i = 0; i < nv; i++, o += 2) v.push(p.flagged ? flat.v(d[o], level, -d[o + 1], p.layer, col, 0, 0, 0, p.flag ?? 1) : flat.v(d[o], level, -d[o + 1], p.layer, col));
    for (let i = 0; i < ni; i += 3, o += 3) {
      const [a, b, c] = [d[o], d[o + 1], d[o + 2]], X = (q: number): number => d[at + 2 * q], Y = (q: number): number => d[at + 2 * q + 1];
      // (facing up, whichever way round it came)
      if ((X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a)) > 0) flat.tri(v[a], v[b], v[c]); else flat.tri(v[a], v[c], v[b]);
    }
  }

  // ---- who stops
  for (let k = 0; k < d[3]; k++, o += 7) {
    const f: PathFrame = { x: d[o + 1], z: -d[o + 2], tx: d[o + 3], tz: -d[o + 4], nx: d[o + 4], nz: d[o + 3], s: 0 };
    emitTransverseBar(paintOn(list[d[o]]), f, d[o + 5], d[o + 6], 0.4, WHITE_PAINT, ground, PAINT);
  }

  for (const [l, m] of paint) { const g = m.toGeometry(); markingDecals(decals, g, { at: () => l.r.id }, looks); g.dispose(); }
  carriagewayDecals(edges, drape, looks, decals, wear, -0.01);
  const tris = flat.triangles + raised.triangles + decals.count, whose = ownerList(flat.owners, transfer);
  return { surfaces: null, markings: null, city: { flat: flat.out(transfer), raised: raised.out(transfer), decals: decals.out(transfer) }, ...whose, props: [], report: null, tris, sides: away,
    rampSigns: new Float32Array(0), bridges: null };
}
