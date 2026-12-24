// What lives under the water, in the place worker: the editor's Sea life areas (src/editor/modules/seaLife.tsx), each
// laid out once a change from its numbers and seed and kept here, and the ambient layer everywhere else under the water
// (seaAmbient.ts: derived per cell round the camera, nothing kept but a bounded cache). Then, as the camera moves (an
// ask when it has moved or turned, from src/render/seaLife), which plants and rock formations are drawn at which level
// of detail and which groups of fish: those within the draw range AND in the camera's view (a cone a little wider than
// its frustum, so a turn between two asks shows nothing missing), nearest first, the plants by their level's share of
// the cap (thinned evenly, never cut at a distance), the fish's groups whole up to the fish cap. The page gets those
// lists (eight numbers a plant, sixteen a fish) and nothing else; the fish only when the groups chosen changed.
import { hash32 } from '../../core/hash';
import type { SeaKindRec, SeaLifeRec } from '../../data/worldEdits';
import type { TerrainSampler } from '../terrainSampler';
import type { WaterAt } from '../../render/assetGeo';
import { BAIT, FISH, FISH_INST, FORMATION_LODS, LOD_SHARE, PLANTS, PLANT_FADE, PLANT_LODS, PREDATORS, REACH, SEA_INST, THIN_END } from '../../render/seaLife/species';
import { areaOf, bboxOf, inside, type Pt } from './geom';
import { buildChase, buildGroup, pickKind, plantWeights, pushFormation, pushPlant, rockyAt, seeded, type Group } from './seaLayout';
import { seaAmbientAreas, seaAmbientCells, seaAmbientReset, seaAmbientRound, seaAmbientWindow, type FishCell } from './seaAmbient';
import { setSeaKinds } from './seaKinds';

/** an area laid out: its plants (SEA_INST numbers each) and their kinds, its fish's groups, its box (three.js x, z min
 *  and max, the highest plant's top) */
interface Area { key: string; inst: Float32Array; sp: Uint8Array; groups: Group[]; fish: number; box: [number, number, number, number, number]; water: number }
const areas = new Map<string, Area>();
/** at most this many plants an area (its density is thinned to it) */
const AREA_MAX = 60000;
const CELL = 16;

/** the grid over every area's plants: per cell, its plants as [area index, plant index] pairs */
let grid = new Map<number, Int32Array>();
let list: Area[] = [];
const cellKey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
const FORMATIONS = PLANTS.map((p) => !!p.formation);
/** a formation this long or more (m) is drawn to this many times the plants' range: a landmark */
const LANDMARK = 8, ROCK_REACH = 1.35;

/** lay an area out (its plants, formations, shoals and chases) */
function layout(d: SeaLifeRec, t: TerrainSampler, waterAt: WaterAt, fishCap: number, areaNo: number): Area {
  const ring = d.ring as Pt[], b = bboxOf(ring, 0), seed = (Number(d.seed) >>> 0) || 1, rnd = seeded(seed);
  // the step between plants for the density asked, thinned to the area's cap
  const area = Math.max(1, areaOf(ring)), want = Math.min(AREA_MAX, (area * Math.max(0, d.density)) / 100);
  const step = want > 0 ? Math.sqrt(area / want) : Infinity;
  const mix = PLANTS.map((_, k) => Math.max(0, Number(d.mix?.[k] ?? 0)));
  const inst: number[] = [], sp: number[] = [], w = new Float32Array(PLANTS.length);
  let top = -Infinity, waterKind = 0;
  // the formations: a share of the area's floor each (a 10 m outcrop to every 2,500 m² at a share of 1)
  const feet: number[] = [];
  PLANTS.forEach((p, k) => {
    if (!p.formation || !(mix[k] > 0)) return;
    const n = Math.round((area / 2500) * mix[k] * (0.7 + 0.6 * rnd()));
    for (let q = 0; q < n; q++) {
      const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]), ww = waterAt(x, y);
      if (!inside(x, y, ring) || !ww || ww.level - t.heightAt(x, y) < p.depth[0]) continue;
      const foot = pushFormation(inst, k, x, y, p.size[0] + (p.size[1] - p.size[0]) * Math.pow(rnd(), 1.4), ww.level, t, rnd);
      if (foot > 0) { sp.push(k); feet.push(x, y, foot * foot); top = Math.max(top, inst[inst.length - 7] + inst[inst.length - 4] * 0.5); waterKind = ww.kind; }
    }
  });
  if (Number.isFinite(step) && mix.some((x, k) => x > 0 && !FORMATIONS[k])) {
    for (let gy = b[1] + step / 2; gy < b[3]; gy += step) for (let gx = b[0] + step / 2; gx < b[2]; gx += step) {
      const x = gx + (rnd() - 0.5) * step * 0.9, y = gy + (rnd() - 0.5) * step * 0.9;
      if (!inside(x, y, ring)) continue;
      let inFoot = false;
      for (let q = 0; q < feet.length && !inFoot; q += 3) { const dx = x - feet[q], dy = y - feet[q + 1]; inFoot = dx * dx + dy * dy < feet[q + 2]; }
      if (inFoot) continue;
      const ww = waterAt(x, y);
      if (!ww) continue;
      const bed = t.heightAt(x, y), depth = ww.level - bed;
      if (depth < 0.2) continue;
      waterKind = ww.kind;
      const sum = plantWeights(x, y, depth, ww.kind, rockyAt(x, y, seed), mix, seed, w);
      // (thin where nothing suits the bed: a bed of patches, not an even lawn)
      if (sum <= 0 || rnd() > Math.min(1, sum * 1.4)) continue;
      const k = pickKind(w, sum, rnd);
      top = Math.max(top, pushPlant(inst, k, x, y, bed, rnd));
      sp.push(k);
    }
  }
  // the shoals: each a group round a point under the water, its path kept under the water and over the bed
  const groups: Group[] = [];
  let fishN = 0, gid = 0;
  const tryPlace = (make: (x: number, y: number) => Group | null) => {
    for (let tries = 0; tries < 40; tries++) {
      const x = b[0] + rnd() * (b[2] - b[0]), y = b[1] + rnd() * (b[3] - b[1]);
      if (!inside(x, y, ring)) continue;
      const g = make(x, y);
      if (g) { groups.push(g); fishN += g.n; return; }
    }
  };
  for (let f = 0; f < FISH.length; f++) {
    const kind = FISH[f];
    for (let n = 0; n < Math.max(0, Math.floor(Number(d.shoals?.[f] ?? 0))); n++) {
      const count = kind.habit === 'solitary' ? 1 : Math.max(1, Math.round(Math.max(1, d.shoalSize) * Math.max(kind.shoal, 0.01) * (0.7 + 0.6 * rnd())));
      if (fishN + count > fishCap) break;
      tryPlace((x, y) => buildGroup(f, count, x, y, t, waterAt, rnd, areaNo * 4096 + gid++));
    }
  }
  // the chases asked for (a predator of the deep enough water's, its bait)
  for (let n = 0; n < Math.max(0, Math.floor(Number(d.chases ?? 0))); n++) {
    const pred = FISH.findIndex((f) => f.id === PREDATORS[Math.floor(rnd() * PREDATORS.length)]), bait = FISH.findIndex((f) => f.id === BAIT[Math.floor(rnd() * BAIT.length)]);
    tryPlace((x, y) => (fishN + 60 > fishCap ? null : buildChase(pred, bait, x, y, t, waterAt, rnd, areaNo * 4096 + gid++, fishCap - fishN)));
  }
  return { key: '', inst: new Float32Array(inst), sp: new Uint8Array(sp), groups, fish: fishN, box: [b[0], -b[3], b[2], -b[1], Number.isFinite(top) ? top : 0], water: waterKind };
}

/** each kind's numbers as the editor's Sea rows have them (seaKinds.ts): what was made with the old ones is forgotten, and
 *  the areas are laid out again when they are next set (`seaLifeSet`, which the page asks for next) */
let kindsRev = 0;
export function seaLifeKinds(plants: Record<number, SeaKindRec>, fish: Record<number, SeaKindRec>): void {
  setSeaKinds(plants, fish);
  kindsRev++;
  seaAmbientReset();
  lastSig = -1;
}

/** the areas now (a changed one laid out again; those gone forgotten), the grid made again; what the page needs back:
 *  each area's box and counts */
export function seaLifeSet(recs: SeaLifeRec[], t: TerrainSampler, waterAt: WaterAt, fishCap: number) {
  const ids = new Set(recs.map((r) => r.id));
  for (const id of [...areas.keys()]) if (!ids.has(id)) areas.delete(id);
  let left = fishCap, no = 0;
  for (const r of recs) {
    const key = JSON.stringify(r) + `|${left}|${kindsRev}`;
    let a = areas.get(r.id);
    if (!a || a.key !== key) { a = layout(r, t, waterAt, Math.max(0, left), no + 1); a.key = key; areas.set(r.id, a); }
    left -= a.fish;
    no++;
  }
  list = [...areas.values()];
  seaAmbientAreas(recs.map((r) => r.ring as Pt[]));
  const g = new Map<number, number[]>();
  list.forEach((a, ai) => {
    for (let k = 0; k < a.sp.length; k++) {
      const key = cellKey(Math.floor(a.inst[k * SEA_INST] / CELL), Math.floor(a.inst[k * SEA_INST + 2] / CELL));
      let c = g.get(key);
      if (!c) g.set(key, (c = []));
      c.push(ai, k);
    }
  });
  grid = new Map([...g].map(([k, v]) => [k, Int32Array.from(v)]));
  lastSig = -1;
  return { areas: [...areas.entries()].map(([id, a]) => ({ id, box: a.box, plants: a.sp.length, fish: a.fish, water: a.water })) };
}

/** the cells round the camera's, nearest first, for a draw range (made once a range) */
let rings: { range: number; cells: Int32Array } | null = null;
function ringOrder(range: number): Int32Array {
  if (rings?.range === range) return rings.cells;
  const n = Math.ceil(range / CELL) + 1, out: [number, number, number][] = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const d = Math.max(0, Math.hypot(i, j) - 1.42) * CELL;
    if (d <= range) out.push([i, j, d]);
  }
  out.sort((a, b) => a[2] - b[2]);
  rings = { range, cells: Int32Array.from(out.flatMap(([i, j]) => [i, j])) };
  return rings.cells;
}

/** each level's share of the plants kept when it holds more than its cap (sixteenths: a change moves a sixteenth) */
const keepShare = [1, 1, 1];
/** the plants in range and view this ask: their source (an area's or a cell's numbers), index, end and levels; reused */
let cSrc = new Int32Array(4096), cIdx = new Int32Array(4096), cEnd = new Float32Array(4096), cMask = new Uint8Array(4096);
let srcs: Float32Array[] = [], srcSp: Uint8Array[] = [];
/** the fish groups chosen last (a hash of their ids): unchanged, none are sent */
let lastSig = -1;
/** groups pinned by the look-dev seam (`sealifeShow`), always chosen */
const pins: Group[] = [];

export interface SelectReq {
  cam: number[]; fwd: number[]; vel: number[];
  /** the view's cone: the cosine and sine of its half angle (wider than the frustum's half diagonal) */
  cone: [number, number];
  range: number; cap: number; fishCap: number;
  /** the ambient layer's density (0 none) and the chases at most */
  amb: number; chases: number;
  /** the fish wanted whatever (the page made its buffers again) */
  force?: boolean;
  /** the water the camera is in: its surface's height, and 1 inland (0 the sea) */
  water?: [number, number];
  /** the kinds shown (bits, PLANTS' and FISH's order; none given: all), the hunts, and the fish outside them
   *  (src/render/water/seaParts.ts) */
  plants?: number; fish?: number; hunts?: boolean; shoals?: boolean;
}
/** the rock formations among PLANTS' bits */
const FORM_BITS = PLANTS.reduce((m, p, k) => (p.formation ? m | (1 << k) : m), 0);

/** which plants are drawn at which level of detail, and which fish, for a camera (three.js coordinates). Plants: a list
 *  for each kind and level (kind * 3 + level) of those in its band and its fades. Each plant ends where it fades out:
 *  the small kinds sooner (REACH), and from the near level's end the plants thin out, by their own phase (the one drawn
 *  the same at every ask), to THIN_END of them at the end; formations go to the range, their levels by their size. A
 *  level that would hold more than its share of the cap is thinned evenly (by another of the plant's numbers). Fish:
 *  for each species, its fish of the groups chosen (null when the groups are the ones sent last) */
export function seaLifeSelect(r: SelectReq, t: TerrainSampler | null, waterAt: WaterAt | undefined) {
  const t0 = performance.now();
  const [cx, cy, cz] = r.cam, [fx, fy, fz] = r.fwd, [cosA, sinA] = r.cone, range = r.range;
  const lim = LOD_SHARE.map((s) => Math.floor(r.cap * s));
  const b1 = PLANT_LODS[0] * range, b2 = PLANT_LODS[1] * range, fade = PLANT_FADE * range;
  srcs = []; srcSp = [];
  const pm = r.plants ?? -1, fm = r.fish ?? -1, hunts = r.hunts !== false, shoals = r.shoals !== false;
  let n = 0;
  /** a source's plant k: of a kind shown (and standing on one: `on`), in range, in view, in which bands; kept as a
   *  candidate */
  const consider = (src: number, inst: Float32Array, sp: Uint8Array, k: number, on: Uint8Array | null) => {
    if (!((pm >>> sp[k]) & 1) || (on && on[k] && !((pm >>> (on[k] - 1)) & 1))) return;
    const p = k * SEA_INST, dx = inst[p] - cx, dy = inst[p + 1] - cy, dz = inst[p + 2] - cz, s = sp[k], size = inst[p + 4], form = FORMATIONS[s];
    // (a big formation is a landmark: drawn beyond the plants' range)
    const reach = form ? (size >= LANDMARK ? range * ROCK_REACH : range + size * 0.5) : REACH[s] * range, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= reach * reach) return;
    // (in the view's cone, the plant's own size round it: the distance from its middle to the cone's side)
    const along = dx * fx + dy * fy + dz * fz, perp = Math.sqrt(Math.max(0, d2 - along * along)), rad = (form ? size * 0.6 : size) + 1;
    if (perp * cosA - along * sinA > rad) return;
    const d = Math.sqrt(d2), ph = inst[p + 6];
    // (where it ends: a plant of a low phase goes on to the kind's reach, one of a high phase stops soon after the near
    // level's end; formations to the end)
    const end = form ? reach : Math.min(reach, b1 + 2 * fade + (reach - b1) * Math.min(1, (1 - ph) / (1 - THIN_END)));
    if (d >= end) return;
    const e1 = form ? Math.max(b1, size * FORMATION_LODS[0]) : b1, e2 = form ? Math.max(b2, size * FORMATION_LODS[1]) : b2;
    const mask = (d < e1 ? 1 : 0) | (d >= e1 - fade && d < e2 ? 2 : 0) | (d >= e2 - fade ? 4 : 0);
    if (!mask) return;
    if (n >= cSrc.length) {
      const grow = <T extends Int32Array | Float32Array | Uint8Array>(a: T, C: { new(n: number): T }) => { const b = new C(a.length * 2); b.set(a); return b; };
      cSrc = grow(cSrc, Int32Array); cIdx = grow(cIdx, Int32Array); cEnd = grow(cEnd, Float32Array); cMask = grow(cMask, Uint8Array);
    }
    cSrc[n] = src; cIdx[n] = k; cEnd[n] = end; cMask[n] = mask; n++;
  };
  // the areas' plants, by their grid's cells round the camera
  if (list.length && pm) {
    list.forEach((a) => { srcs.push(a.inst); srcSp.push(a.sp); });
    const order = ringOrder(range * 1.05), ci = Math.floor(cx / CELL), cj = Math.floor(cz / CELL);
    for (let o = 0; o < order.length; o += 2) {
      const c = grid.get(cellKey(ci + order[o], cj + order[o + 1]));
      if (!c) continue;
      for (let q = 0; q < c.length; q += 2) consider(c[q], list[c[q]].inst, list[c[q]].sp, c[q + 1], null);
    }
  }
  // the ambient layer's cells in the window (made as the budget allows), and their fish
  const fishCells: FishCell[] = [];
  let pending = false;
  if (r.amb > 0 && t && waterAt) {
    const cell = (c: { n: number; inst: Float32Array; sp: Uint8Array; on?: Uint8Array }) => {
      if (!c.n) return;
      const src = srcs.length;
      srcs.push(c.inst); srcSp.push(c.sp);
      for (let k = 0; k < c.n; k++) consider(src, c.inst, c.sp, k, c.on ?? null);
    };
    pending = seaAmbientWindow(cx, cz, r.vel[0], r.vel[2], range, range * ROCK_REACH, r.amb, r.chases, 6, t, waterAt, r.fishCap,
      pm & FORM_BITS ? cell : null, pm & ~FORM_BITS & ((1 << PLANTS.length) - 1) ? cell : null, fm & ((1 << FISH.length) - 1) ? (c) => fishCells.push(c) : null);
  }
  // each level's share kept when over its cap
  const count = [0, 0, 0], perKL = new Int32Array(PLANTS.length * 3);
  for (let q = 0; q < n; q++) for (let lod = 0; lod < 3; lod++) if (cMask[q] & (1 << lod)) { count[lod]++; perKL[srcSp[cSrc[q]][cIdx[q]] * 3 + lod]++; }
  for (let lod = 0; lod < 3; lod++) keepShare[lod] = Math.max(1 / 16, count[lod] > lim[lod] ? Math.floor((lim[lod] / count[lod]) * 16) / 16 : 1);
  const out = Array.from(perKL, (c) => new Float32Array(c * SEA_INST)), fill = new Int32Array(PLANTS.length * 3);
  for (let q = 0; q < n; q++) {
    const inst = srcs[cSrc[q]], k = cIdx[q], p = k * SEA_INST, s = srcSp[cSrc[q]][k], ph = inst[p + 6], thin = (ph * 7.31) % 1;
    for (let lod = 0; lod < 3; lod++) {
      if (!(cMask[q] & (1 << lod)) || thin >= keepShare[lod]) continue;
      const kl = s * 3 + lod, o = fill[kl]++ * SEA_INST, a = out[kl];
      // (its height and turn in one number, its level with its phase: species.ts SEA_INST)
      a[o] = inst[p]; a[o + 1] = inst[p + 1]; a[o + 2] = inst[p + 2]; a[o + 3] = cEnd[q];
      a[o + 4] = Math.floor(inst[p + 4] * 1000) + ((((inst[p + 3] / (Math.PI * 2)) % 1) + 1) % 1) * 0.999;
      a[o + 5] = inst[p + 5]; a[o + 6] = lod + ph; a[o + 7] = inst[p + 7];
    }
  }
  const plants = out.map((a, kl) => (fill[kl] * SEA_INST === a.length ? a : a.slice(0, fill[kl] * SEA_INST)));
  // the fish: the groups in range and view, nearest first, whole, up to the cap (the chases to theirs)
  const cand: [Group, number][] = [];
  /** how many of a group's fish are of kinds shown */
  const seen = (g: Group) => { let q = 0; for (let i = 0; i < g.sp.length; i++) if ((fm >>> g.sp[i]) & 1) q += g.parts[i].length / FISH_INST; return q; };
  const look = (g: Group) => {
    if ((g.chase ? !hunts : !shoals) || !seen(g)) return;
    const dx = g.x - cx, dy = g.y - cy, dz = g.z - cz, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
    if (d - g.r > range) return;
    const along = dx * fx + dy * fy + dz * fz, perp = Math.sqrt(Math.max(0, d2 - along * along));
    if (perp * cosA - along * sinA > g.r + 2) return;
    cand.push([g, Math.max(0, d - g.r)]);
  };
  for (const g of pins) look(g);
  for (const a of list) for (const g of a.groups) look(g);
  for (const c of fishCells) for (const g of c.groups) look(g);
  cand.sort((a, b) => a[1] - b[1]);
  let fishN = 0, chases = 0, sig = 0x811c9dc5;
  const chosen: Group[] = [];
  for (const [g] of cand) {
    const gn = seen(g);
    if (fishN + gn > r.fishCap || (g.chase && !pins.includes(g) && chases >= r.chases)) continue;
    chosen.push(g);
    fishN += gn;
    if (g.chase) chases++;
    sig = hash32((sig ^ g.id) >>> 0);
  }
  let fish: Float32Array[] | null = null;
  if (sig !== lastSig || r.force) {
    lastSig = sig;
    const per = FISH.map(() => 0);
    for (const g of chosen) g.parts.forEach((part, i) => { if ((fm >>> g.sp[i]) & 1) per[g.sp[i]] += part.length; });
    fish = per.map((len) => new Float32Array(len));
    const at = FISH.map(() => 0);
    for (const g of chosen) g.parts.forEach((part, i) => { const f = g.sp[i]; if (!((fm >>> f) & 1)) return; fish![f].set(part, at[f]); at[f] += part.length; });
  }
  return { plants, fish, pending, ms: performance.now() - t0, drawn: fishN, groups: chosen.length, chases, cells: seaAmbientCells() };
}

/** the look-dev seam: pin a group of species `sp` (or a chase of `pred` through `bait`) at (x, y north) for the pictures
 *  (tools/editor/sealifeshots.mjs); `clear` takes the pins away. Back: the group's first fish's numbers */
export function seaLifeShow(m: { clear?: boolean; sp?: number; count?: number; pred?: number; bait?: number; at?: number[] }, t: TerrainSampler, waterAt: WaterAt): Float32Array | null {
  if (m.clear) { pins.length = 0; lastSig = -1; return null; }
  const at = m.at ?? [0, 0], rnd = seeded(hash32(Math.floor(at[0]) ^ Math.imul(Math.floor(at[1]), 7919)));
  const g = m.pred !== undefined ? buildChase(m.pred, m.bait ?? 0, at[0], at[1], t, waterAt, rnd, 0x7fff0000 + pins.length, 400)
    : buildGroup(m.sp ?? 0, Math.max(1, m.count ?? 1), at[0], at[1], t, waterAt, rnd, 0x7fff0000 + pins.length);
  if (!g) return null;
  pins.push(g);
  lastSig = -1;
  return g.parts[g.parts.length - 1].slice(0, FISH_INST);
}

// ------------------------------------------------------------------ the nearest of a kind (the editor's Inspect)

export interface NearReq { cam: number[]; plants: number; fish: number; hunts: boolean; shoals: boolean; amb: number; chases: number; fishCap: number }
/** the nearest one found: a plant or rock (its kind, its numbers as the page draws one, in the near level) or a fish (its
 *  kind, its FISH_INST numbers), where its group or itself is (three.js), how big that is (m), and the water over it */
export interface NearAns { plant: number; fish: number; inst: Float32Array; at: [number, number, number]; size: number; level: number; bed: number }

/** the nearest place to (x, y north) with water of `kind` between `lo` and `hi` deep: by rings outwards, wider the
 *  further; null: none within 40 km */
function wetSpot(x: number, y: number, kind: number, lo: number, hi: number, t: TerrainSampler, waterAt: WaterAt, from: number): { x: number; y: number; r: number } | null {
  for (let r = from; r < 40000; r += Math.max(12, r * 0.06)) {
    const n = Math.max(1, Math.min(96, Math.ceil((r * 6.283) / Math.max(20, r * 0.08))));
    for (let q = 0; q < n; q++) {
      const a = (q / n) * Math.PI * 2 + r, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, h = t.heightAt(px, py);
      if (kind === 0 && !(-h >= lo && -h <= hi)) continue;
      const w = waterAt(px, py);
      if (w && (kind === 2 || w.kind === kind) && w.level - h >= lo && w.level - h <= hi) return { x: px, y: py, r };
    }
  }
  return null;
}

/** the nearest of the kinds asked for to the camera: among the areas' and the cells round it; else round the nearest
 *  places where the first of them can live; else one made there */
export function seaLifeNearest(r: NearReq, t: TerrainSampler, waterAt: WaterAt): NearAns | null {
  const cx = r.cam[0], cy = -r.cam[2];
  let best = Infinity, ans = null as NearAns | null;
  const water = (x: number, z: number) => ({ level: waterAt(x, -z)?.level ?? 0, bed: t.heightAt(x, -z) });
  const plant = (inst: Float32Array | number[], p: number, k: number) => {
    const d = Math.hypot(inst[p] - r.cam[0], inst[p + 2] - r.cam[2]);
    // (a small seedling is passed over for a grown one a little further)
    const s = inst[p + 4], cost = d + 30 * Math.max(0, 1 - (s - PLANTS[k].size[0]) / Math.max(1e-3, (PLANTS[k].size[1] - PLANTS[k].size[0]) * 0.5));
    if (cost >= best) return;
    best = cost;
    const a = new Float32Array(SEA_INST);
    a.set([inst[p], inst[p + 1], inst[p + 2], 1e6, Math.floor(s * 1000) + ((((inst[p + 3] / (Math.PI * 2)) % 1) + 1) % 1) * 0.999, inst[p + 5], inst[p + 6], inst[p + 7]]);
    ans = { plant: k, fish: -1, inst: a, at: [inst[p], inst[p + 1], inst[p + 2]], size: s, ...water(inst[p], inst[p + 2]) };
  };
  const plants = (c: { sp: Uint8Array; inst: Float32Array }) => { for (let k = 0; k < c.sp.length; k++) if ((r.plants >>> c.sp[k]) & 1) plant(c.inst, k * SEA_INST, c.sp[k]); };
  const group = (g: Group) => {
    if (g.chase ? !r.hunts : !r.shoals) return;
    const i = g.sp.findIndex((f) => (r.fish >>> f) & 1), d = Math.hypot(g.x - r.cam[0], g.z - r.cam[2]);
    if (i < 0 || d >= best) return;
    best = d;
    ans = { plant: -1, fish: g.sp[i], inst: g.parts[i].slice(0, FISH_INST), at: [g.x, g.y, g.z], size: g.parts[i][7], ...water(g.x, g.z) };
  };
  const round = (x: number, y: number, n: number) => seaAmbientRound(x, y, n, r.amb, r.chases, r.fishCap, t, waterAt,
    r.plants & FORM_BITS ? plants : null, r.plants & ~FORM_BITS ? plants : null, r.fish ? (c) => c.groups.forEach(group) : null);
  for (const a of list) { if (r.plants) plants(a); if (r.fish) a.groups.forEach(group); }
  if (r.amb > 0) round(cx, cy, 2);
  if (ans) return ans;
  // where the first of the kinds lives
  const k = PLANTS.findIndex((_, q) => (r.plants >>> q) & 1), f = r.hunts && !r.shoals ? FISH.findIndex((q) => q.id === 'white') : FISH.findIndex((_, q) => (r.fish >>> q) & 1);
  if (k < 0 && f < 0) return null;
  const P = k >= 0 ? PLANTS[k] : null, F = f >= 0 ? FISH[f] : null;
  const lo = P ? P.depth[1] : Math.max(F!.depth[0], F!.over[0] + 1), hi = P ? P.depth[2] : F!.depth[1], kind = P ? P.water : F!.water;
  let at = 0, first: { x: number; y: number } | null = null;
  for (let tries = 0; tries < 10 && !ans; tries++) {
    const s = wetSpot(cx, cy, kind, lo, hi, t, waterAt, at);
    if (!s) break;
    first ??= s;
    if (r.amb > 0) round(s.x, s.y, 1);
    at = s.r + 90;
  }
  if (ans || !first) return ans;
  const rnd = seeded(hash32(Math.floor(first.x) ^ Math.imul(Math.floor(first.y), 7919))), bed = t.heightAt(first.x, first.y), out: number[] = [];
  if (P) {
    const size = (P.size[0] + P.size[1]) / 2;
    if (P.formation) { if (pushFormation(out, k, first.x, first.y, size, waterAt(first.x, first.y)!.level, t, rnd) > 0) plant(out, 0, k); }
    else { pushPlant(out, k, first.x, first.y, bed, rnd, size); plant(out, 0, k); }
  } else {
    const g = r.hunts && !r.shoals ? buildChase(f, FISH.findIndex((q) => q.id === 'sardinella'), first.x, first.y, t, waterAt, rnd, 0x7ffe0000, 400)
      : buildGroup(f, Math.max(1, Math.round((F!.group[0] + F!.group[1]) / 2)), first.x, first.y, t, waterAt, rnd, 0x7ffe0000);
    if (g) group(g);
  }
  return ans;
}
