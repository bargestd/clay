// The sea life everywhere under the water, not only in the editor's areas (Kobina, 20 Oct 2026: "random sea weed and
// under water rock formations", sharks chasing shoals "in random places"), in the place worker. Nothing is stored: each
// cell's rock, plants and fish are derived from seeded rules as the camera comes near, the same every time.
// The bed is laid out as habitats, the Gulf of Guinea's: wide stretches of bare rippled sand; seagrass (inland, tape
// grass) in meadows with soft edges (a field some tens of metres across); and rocky reefs, patches of outcrops, ledges
// and boulders where the reef field runs high (a lone pile of boulders now and then on the sand), the plants crowding
// onto their tops and round their feet (sea fans, whips, sponges, sargassum) and thinning to nothing a few metres off.
// Rock formations by 32 m cells of their own (cheap, a few each: drawn further than the plants, as landmarks); plants by
// 32 m cells, which read their neighbours' rock; fish by 128 m cells (their groups roam; the reef fish by the rock).
// The window of cells round the camera is made nearest first within a time budget an ask, and ahead of it along its way
// (where it will be in a few seconds: the prefetch, so a moving camera finds its cells made); cells far behind both are
// dropped, with a margin so a camera going back and forth does not make them again and again, and the caches are bounded.
// Cost a frame on the page: none (the page asks as the camera moves).
import { hash32 } from '../../core/hash';
import type { TerrainSampler } from '../terrainSampler';
import type { WaterAt } from '../../render/assetGeo';
import { AMB_CELL, AMB_DENSITY, AMB_FISH_CELL, BAIT, FISH, FISH_INDEX, PLANTS, PLANT_INDEX, PREDATORS, SEA_INST } from '../../render/seaLife/species';
import { formationTops, type TopField } from '../../render/seaLife/models';
import { buildChase, buildGroup, pickKind, pushFormation, pushPlant, seeded, smooth, vnoise, type Group } from './seaLayout';
import { bboxOf, inside, type Pt } from './geom';

/** a cell of plants: their numbers (SEA_INST each, the worker's form) and kinds */
export interface PlantCell { key: number; inst: Float32Array; sp: Uint8Array; n: number; used: number }
/** a cell's rock formations: their numbers and kinds, and their feet (FOOT numbers each: x, y north, the foot's radius,
 *  which kind (FORMS' order), its base's height, its size, turn and stretch) */
export interface FormCell { key: number; inst: Float32Array; sp: Uint8Array; n: number; feet: Float32Array; used: number }
/** a cell of fish groups */
export interface FishCell { key: number; groups: Group[]; used: number }

const SEED = 0x5ea1f00d;
const cells = new Map<number, PlantCell>();
const forms = new Map<number, FormCell>();
const fcells = new Map<number, FishCell>();
/** the most cells kept (plants, rock, fish) beyond those in the window */
const KEEP = 420, FORM_KEEP = 1600, FKEEP = 64;
const FOOT = 8;
const FORMS = ['outcrop', 'ledge', 'boulders'] as const;
const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);
let stamp = 0;
/** cells made in this ask, and the time that took (ms) */
let made = 0, makeMs = 0;
/** the numbers the cells were made with (a change makes them again) */
let madeAt = '';
/** each formation's top (models.ts), made the first time a plant may grow on one */
let tops: Record<string, TopField> | null = null;

/** the share of each kind where it suits the bed (PLANTS' order), and the scratch for their weights */
const SHARE = PLANTS.map((p) => p.ambient);
const W = new Float32Array(PLANTS.length);
/** the kinds that grow on rock (on the formations' tops and round their feet), and on sand (in the meadows) */
const ON_ROCK = PLANTS.map((p) => !p.formation && p.rock >= 0.7);
const ON_SAND = PLANTS.map((p) => !p.formation && p.rock <= 0.1);

/** forget every cell (the ground or the water changed: the editor's sculpting, sea bed, classes) */
export function seaAmbientReset(): void { cells.clear(); forms.clear(); fcells.clear(); }

/** the editor's Sea life areas shown (their outlines and boxes, x, y north): the ambient plants and rock keep out of
 *  them, which are grown as their own numbers say */
let areaRings: { b: [number, number, number, number]; ring: Pt[] }[] = [];
export function seaAmbientAreas(rings: Pt[][]): void {
  areaRings = rings.map((ring) => ({ b: bboxOf(ring, 0), ring }));
  cells.clear();
  forms.clear();
}
const inArea = (x: number, y: number) => {
  for (const a of areaRings) if (x >= a.b[0] && x <= a.b[2] && y >= a.b[1] && y <= a.b[3] && inside(x, y, a.ring)) return true;
  return false;
};

/** the reef field at a point (0 sand .. 1 the heart of a reef): where the coast's rock runs out under the sea, in
 *  patches some tens of metres across, ragged */
const reefAt = (x: number, y: number) => vnoise(x / 120, y / 120, SEED ^ 0x77) * 0.65 + vnoise(x / 38, y / 38, SEED ^ 0x99) * 0.35;
/** the seagrass (or tape grass) meadows (0 bare sand .. 1 a meadow), their edges soft over a few metres */
const meadowAt = (x: number, y: number) => smooth(0.52, 0.64, vnoise(x / 48, y / 48, SEED ^ 0x3a) * 0.72 + vnoise(x / 13, y / 13, SEED ^ 0x3b) * 0.28);

/** a cell's rock formations: in a reef's patch one to five (sometimes a big outcrop, a landmark), on the sand now and
 *  then a lone pile of boulders; each sitting on the bed, kept under the surface */
function formCell(i: number, j: number, density: number, t: TerrainSampler, waterAt: WaterAt): FormCell {
  const k0 = key(i, j), have = forms.get(k0);
  if (have) return have;
  const x0 = i * AMB_CELL, y0 = j * AMB_CELL, rnd = seeded(hash32((Math.imul(i, 0x2c1b3c6d) ^ Math.imul(j, 0x297a2d39) ^ SEED ^ 0x40c) >>> 0));
  const out: number[] = [], sp: number[] = [], feet: number[] = [];
  const reef = reefAt(x0 + 16, y0 + 16), inReef = reef > 0.52;
  const n = inReef ? Math.floor(smooth(0.52, 0.8, reef) * 4.5 * Math.min(1.5, density) + 0.6 + rnd() * 0.8) : rnd() < 0.05 * density ? 1 : 0;
  for (let f = 0; f < n; f++) {
    const x = x0 + rnd() * AMB_CELL, y = y0 + rnd() * AMB_CELL, w = waterAt(x, y), pick = rnd(), big = rnd(), sz = rnd();
    if (!w || (areaRings.length && inArea(x, y))) continue;
    const depth = w.level - t.heightAt(x, y);
    const kind = w.kind === 1 || !inReef ? 'boulders' : depth > 5 && pick < 0.35 ? 'ledge' : depth > 2.5 && pick < 0.8 ? 'outcrop' : 'boulders';
    const k = PLANT_INDEX[kind], p = PLANTS[k];
    if (depth < p.depth[0]) continue;
    // (a big outcrop in the heart of a reef, now and then: seen from afar)
    const size = kind === 'outcrop' && reef > 0.66 && big < 0.25 ? 9 + 6 * sz : p.size[0] + (p.size[1] - p.size[0]) * Math.pow(sz, 1.6);
    // (not standing in another of this cell's: they may touch, as a reef's rocks do)
    let clash = false;
    for (let q = 0; q < feet.length && !clash; q += FOOT) clash = Math.hypot(x - feet[q], y - feet[q + 1]) < (feet[q + 2] + size * 0.45) * 0.75;
    if (clash) continue;
    const foot = pushFormation(out, k, x, y, size, w.level, t, rnd);
    if (foot <= 0) continue;
    const o = out.length - SEA_INST;
    sp.push(k);
    feet.push(x, y, foot, FORMS.indexOf(kind), out[o + 1], out[o + 4], out[o + 3], out[o + 5]);
  }
  const c: FormCell = { key: k0, inst: new Float32Array(out), sp: new Uint8Array(sp), n: sp.length, feet: new Float32Array(feet), used: -1 };
  forms.set(k0, c);
  return c;
}

/** the top of the formation whose foot is `f` (FOOT numbers at `o`) over (x, y north): its height, or NaN off it or
 *  where it is too steep for a plant to hold */
function topOf(f: Float32Array, o: number, x: number, y: number): number {
  const T = tops![FORMS[f[o + 3]]], s = f[o + 5], st = f[o + 7], yaw = f[o + 6], c = Math.cos(yaw), sn = Math.sin(yaw);
  // (into the model's frame: its turn undone (index.ts: x' = c x + s z, z' = -s x + c z), its size taken off)
  const dx = x - f[o], dz = -(y - f[o + 1]), sxz = s / Math.sqrt(st);
  const ux = (c * dx - sn * dz) / sxz, uz = (sn * dx + c * dz) / sxz;
  const gx = (ux - T.x0) / T.step, gz = (uz - T.x0) / T.step, i = Math.floor(gx), j = Math.floor(gz);
  if (i < 1 || j < 1 || i >= T.n - 2 || j >= T.n - 2) return NaN;
  const h = T.h, n = T.n, a = h[j * n + i], b = h[j * n + i + 1], cc = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
  if (a < -1e8 || b < -1e8 || cc < -1e8 || d < -1e8) return NaN;
  // (too steep: the slope across a cell more than about 50 degrees)
  const fx = gx - i, fz = gz - j, slope = Math.max(Math.abs(b - a), Math.abs(cc - a), Math.abs(d - b), Math.abs(d - cc)) / T.step;
  if (slope * st * Math.sqrt(st) > 1.2) return NaN;
  const hu = (a * (1 - fx) + b * fx) * (1 - fz) + (cc * (1 - fx) + d * fx) * fz;
  return f[o + 4] + hu * s * st;
}

/** a plant cell made: its plants on a jittered grid at the density's step, each spot weighed for every kind by the bed's
 *  habitat there: on a formation's top (the rock's plants), round its foot (the rock's plants, crowding, thinning to
 *  nothing some metres off), in a meadow (seagrass, tape grass), or on bare sand (almost nothing) */
function makeCell(i: number, j: number, density: number, t: TerrainSampler, waterAt: WaterAt): PlantCell {
  const x0 = i * AMB_CELL, y0 = j * AMB_CELL, rnd = seeded(hash32((Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ SEED) >>> 0));
  const out: number[] = [], sp: number[] = [];
  // (dry or not: five points; all the sea alike lets the plants skip their own water test)
  let wet = 0, sea = 0, level = 0, kind = 0;
  for (const [fx, fy] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) {
    const w = waterAt(x0 + fx * AMB_CELL, y0 + fy * AMB_CELL);
    if (!w) continue;
    wet++;
    if (w.kind === 0) sea++;
    level = w.level; kind = w.kind;
  }
  if (!wet) return { key: key(i, j), inst: new Float32Array(0), sp: new Uint8Array(0), n: 0, used: -1 };
  const allSea = sea === 5;
  // the rock round it: this cell's formations and its neighbours' (a foot near the edge reaches across)
  const feet: Float32Array[] = [];
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const f = formCell(i + di, j + dj, density, t, waterAt);
    if (f.n) feet.push(f.feet);
  }
  if (feet.length) tops ??= formationTops();
  const step = Math.sqrt(100 / Math.max(1e-3, AMB_DENSITY * density));
  for (let gy = y0 + step / 2; gy < y0 + AMB_CELL; gy += step) for (let gx = x0 + step / 2; gx < x0 + AMB_CELL; gx += step) {
    const x = gx + (rnd() - 0.5) * step * 0.9, y = gy + (rnd() - 0.5) * step * 0.9, r1 = rnd();
    if (areaRings.length && inArea(x, y)) continue;
    // the rock: on a formation's top (its height there), inside one's foot (no plant), or how near one's foot
    let top = NaN, near = 0, under = false;
    for (const f of feet) for (let o = 0; o < f.length; o += FOOT) {
      const d = Math.hypot(x - f[o], y - f[o + 1]), foot = f[o + 2];
      if (d < foot * 1.5) {
        const h = topOf(f, o, x, y);
        if (h === h && !(h <= top)) top = h;
        if (d < foot * 0.85) under = true;
      }
      near = Math.max(near, 1 - smooth(0, 4.5, d - foot * 0.95));
    }
    const onRock = top === top;
    if (!onRock && under) continue;
    let bed: number, lvl = level, wk = kind;
    if (allSea) { bed = t.heightAt(x, y); if (bed > -0.2 && !onRock) continue; lvl = 0; wk = 0; }
    else { const w = waterAt(x, y); if (!w) continue; bed = t.heightAt(x, y); lvl = w.level; wk = w.kind; }
    // (what grows on the rock's top stands on it, sunk a little into its craggy surface)
    const base = onRock ? Math.max(bed, top) : bed, depth = lvl - base;
    if (depth < 0.2) continue;
    const meadow = wk === 1 ? meadowAt(x * 1.3, y * 1.3) : meadowAt(x, y);
    let sum = 0;
    for (let k = 0; k < PLANTS.length; k++) {
      const p = PLANTS[k], dp = p.depth;
      W[k] = 0;
      if (p.formation || !(SHARE[k] > 0) || (p.water !== 2 && p.water !== wk) || depth <= dp[0] || depth >= dp[3]) continue;
      // (its habitat: the rock's kinds on and round the rock, a trickle on the sand (drift); the sand's in the meadows,
      // away from the rock; the others a little of both)
      const hab = onRock ? (ON_ROCK[k] ? 2.2 : 0) : ON_ROCK[k] ? Math.max(near * near, 0.012) : ON_SAND[k] ? meadow * (1 - near) : 0.5 * near + 0.08 * meadow;
      if (hab <= 0) continue;
      const inDepth = smooth(dp[0], dp[1], depth) * (1 - smooth(dp[2], dp[3], depth));
      const patch = vnoise(x / (4 + k * 1.3), y / (4 + k * 1.3), SEED ^ (0x1000 + k * 0x3b));
      W[k] = SHARE[k] * inDepth * hab * (0.35 + 1.3 * patch * patch);
      sum += W[k];
    }
    // (thinner down the deep bed, where little light reaches)
    if (sum <= 0 || r1 > Math.min(1, sum * 1.5) * (1 - 0.7 * smooth(25, 70, depth))) continue;
    const k = pickKind(W, sum, rnd);
    pushPlant(out, k, x, y, onRock ? base - 0.03 : bed, rnd);
    sp.push(k);
    // (a meadow's heart is a carpet: its grass in tufts closer together and fuller)
    if (ON_SAND[k] && meadow > 0.6) {
      const extra = meadow > 0.85 ? 2 : 1;
      for (let e = 0; e < extra; e++) {
        const ex = x + (rnd() - 0.5) * step * 0.8, ey = y + (rnd() - 0.5) * step * 0.8, eb = t.heightAt(ex, ey);
        if (lvl - eb < 0.3) continue;
        const p = PLANTS[k];
        pushPlant(out, k, ex, ey, eb, rnd, p.size[0] + (p.size[1] - p.size[0]) * (0.5 + 0.5 * rnd()));
        sp.push(k);
      }
    }
  }
  return { key: key(i, j), inst: new Float32Array(out), sp: new Uint8Array(sp), n: sp.length, used: -1 };
}

/** how likely a group of each species is in a 128 m cell where it can live (FISH's order) */
const GROUP_P: Record<string, number> = { sardinella: 0.9, pandora: 0.6, trigger: 0.45, tilapia: 0.9, maderensis: 0.7, mackerel: 0.5, tuna: 0.25, snapper: 0.6, catfish: 0.8, mudfish: 0.7, white: 0.07, hammerhead: 0.1, marlin: 0.06 };
/** the reef's fish: their groups by a formation when the cell has one */
const BY_ROCK = new Set(['pandora', 'trigger', 'snapper']);
/** how likely a chase is in a 128 m cell of the sea deep enough for one */
const CHASE_P = 0.3;

/** a fish cell made: each species' group by its odds where the water suits it (at sea or inland, the depth), the reef's
 *  fish by the rock, and a chase now and then */
function makeFishCell(i: number, j: number, density: number, chases: number, t: TerrainSampler, waterAt: WaterAt, cap: number): FishCell {
  const x0 = i * AMB_FISH_CELL, y0 = j * AMB_FISH_CELL, rnd = seeded(hash32((Math.imul(i, 0x632be5ab) ^ Math.imul(j, 0x85157af5) ^ SEED ^ 0xf15) >>> 0));
  const groups: Group[] = [];
  let n = 0, gid = 0;
  const base = key(i, j) * 32;
  // (the formations in it: the 4 x 4 rock cells it holds)
  const rock: number[] = [], per = AMB_FISH_CELL / AMB_CELL;
  for (let dj = 0; dj < per; dj++) for (let di = 0; di < per; di++) {
    const f = formCell(i * per + di, j * per + dj, density, t, waterAt);
    for (let o = 0; o < f.feet.length; o += FOOT) rock.push(f.feet[o], f.feet[o + 1], f.feet[o + 2]);
  }
  // (a chase first, so the cap leaves it room)
  if (chases > 0 && rnd() < CHASE_P * Math.min(2, chases)) {
    const x = x0 + (0.2 + 0.6 * rnd()) * AMB_FISH_CELL, y = y0 + (0.2 + 0.6 * rnd()) * AMB_FISH_CELL, w = waterAt(x, y);
    const depth = w ? w.level - t.heightAt(x, y) : 0;
    const able = PREDATORS.filter((p) => depth >= FISH[FISH_INDEX[p]].depth[0]);
    const baits = BAIT.filter((b) => depth >= FISH[FISH_INDEX[b]].depth[0] && depth <= FISH[FISH_INDEX[b]].depth[1]);
    if (w && w.kind === 0 && able.length && baits.length) {
      const g = buildChase(FISH_INDEX[able[Math.floor(rnd() * able.length)]], FISH_INDEX[baits[Math.floor(rnd() * baits.length)]], x, y, t, waterAt, rnd, base + gid++, cap);
      if (g) { groups.push(g); n += g.n; }
    }
  }
  for (let f = 0; f < FISH.length; f++) {
    const kind = FISH[f], p = (GROUP_P[kind.id] ?? 0) * Math.min(1.5, density);
    // (the draw is taken for every species, so a cell's other groups stay where they were when one changes)
    const roll = rnd(), size = rnd(), at = rnd(), a = rnd() * Math.PI * 2;
    let gx = x0 + rnd() * AMB_FISH_CELL, gy = y0 + rnd() * AMB_FISH_CELL;
    if (roll >= p) continue;
    // (the reef's fish by a formation, just off its foot)
    if (BY_ROCK.has(kind.id) && rock.length) {
      const o = Math.floor(at * (rock.length / 3)) * 3, d = rock[o + 2] + 1.5 + 2 * size;
      gx = rock[o] + Math.cos(a) * d; gy = rock[o + 1] + Math.sin(a) * d;
    }
    const count = Math.max(1, Math.round(kind.group[0] + (kind.group[1] - kind.group[0]) * size));
    if (n + count > cap) continue;
    const g = buildGroup(f, count, gx, gy, t, waterAt, rnd, base + gid++, kind.depth);
    if (g) { groups.push(g); n += g.n; }
  }
  return { key: key(i, j), groups, used: -1 };
}

/** the cells round the camera's (x, y north) within `R` of it, by distance, then those within `R` of where it is going
 *  (`ax`, `ay`); each made if it is not yet while the budget lasts; `visit` called with every one in range. Back:
 *  whether any of those round the camera is still to make */
function windowOf<C extends { used: number }>(map: Map<number, C>, size: number, x: number, y: number, ax: number, ay: number, R: number, budget: number,
  t0: number, make: (i: number, j: number) => C, visit: (c: C, i: number, j: number) => void, keep: number): boolean {
  let pending = false;
  const pass = (cx: number, cy: number, rad: number, ahead: boolean) => {
    const n = Math.ceil(rad / size) + 1, ci = Math.floor(cx / size), cj = Math.floor(cy / size);
    // (nearest first: rings of cells outwards)
    for (let ring = 0; ring <= n; ring++) for (let dj = -ring; dj <= ring; dj++) for (let di = -ring; di <= ring; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue;
      const i = ci + di, j = cj + dj;
      // (the cell's nearest point to the centre)
      const dx = Math.max(i * size - cx, 0, cx - (i + 1) * size), dy = Math.max(j * size - cy, 0, cy - (j + 1) * size);
      if (dx * dx + dy * dy > rad * rad) continue;
      const k = key(i, j);
      let c = map.get(k);
      if (!c) {
        if (performance.now() - t0 > budget && !(ring === 0 && !ahead)) { if (!ahead) pending = true; continue; }
        const tm = performance.now();
        c = make(i, j);
        map.set(k, c);
        made++; makeMs += performance.now() - tm;
      }
      if (c.used !== stamp) { c.used = stamp; if (!ahead) visit(c, i, j); }
    }
  };
  pass(x, y, R, false);
  if (ax !== x || ay !== y) pass(ax, ay, R, true);
  // (drop the cells not used for a while, the oldest first, when there are more than the window and the margin)
  if (map.size > keep) {
    const old = [...map.entries()].filter(([, c]) => stamp - c.used > 8).sort((a, b) => a[1].used - b[1].used);
    for (let q = 0; q < old.length && map.size > keep; q++) map.delete(old[q][0]);
  }
  return pending;
}

/** the ambient layer for an ask: the rock, plant and fish cells in the window round the camera (three.js position,
 *  velocity), made as the budget allows (ms), the prefetch ahead; `rock`, `plants` and `fish` called for each cell in
 *  range (the rock's to `rockRange`: big formations are drawn further than the plants) */
export function seaAmbientWindow(cx: number, cz: number, vx: number, vz: number, range: number, rockRange: number, density: number, chases: number, budget: number,
  t: TerrainSampler, waterAt: WaterAt, fishCap: number, rock: (c: FormCell) => void, plants: (c: PlantCell) => void, fish: (c: FishCell) => void): boolean {
  const at = `${density}|${chases}|${fishCap}`;
  if (at !== madeAt) { seaAmbientReset(); madeAt = at; }
  made = 0; makeMs = 0;
  stamp++;
  const t0 = performance.now(), x = cx, y = -cz;
  // (where it will be in 2.5 s, at most a range and a half ahead)
  const sp = Math.hypot(vx, vz), lead = sp > 0.5 ? Math.min(2.5, (range * 1.5) / sp) : 0, ax = x + vx * lead, ay = y - vz * lead;
  const p0 = windowOf(forms, AMB_CELL, x, y, ax, ay, rockRange + 8, budget * 0.4, t0, (i, j) => formCell(i, j, density, t, waterAt), (c) => rock(c), FORM_KEEP);
  const p1 = windowOf(cells, AMB_CELL, x, y, ax, ay, range + 4, budget, t0, (i, j) => makeCell(i, j, density, t, waterAt), (c) => plants(c), KEEP);
  const p2 = windowOf(fcells, AMB_FISH_CELL, x, y, ax, ay, range + 40, budget * 1.4, t0, (i, j) => makeFishCell(i, j, density, chases, t, waterAt, Math.max(60, fishCap)), (c) => fish(c), FKEEP);
  return p0 || p1 || p2;
}

/** the habitat fields at a point (x, y north), for the look-dev tools: the reef's (0..1) and the meadows' (0..1) */
export function seaHabitat(x: number, y: number): { reef: number; meadow: number } { return { reef: reefAt(x, y), meadow: meadowAt(x, y) }; }

/** how many cells are kept, and made in the last ask and the time that took (ms), for the readout */
export function seaAmbientCells(): [number, number, number, number] { return [cells.size + forms.size, fcells.size, made, +makeMs.toFixed(2)]; }
