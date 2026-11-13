// What is in a river besides its water (Kobina, 12 Nov 2026: "bed furniture like rocks, under water plants, even ones
// that grow out above the water or on top like water lily, fishes"): laid out in the river's worker (riverWorker.ts)
// from each river's settings (src/data/rivers.ts), seeded by its id, so a river looks the same every build.
//   - rocks: before the build, along the river (its nodes' widths and depths), some standing out of the water; they
//     are the fountain's rocks, so the water foams and wakes round them (vendor/river/build.ts);
//   - after the build, from its carved bed, its water's level and its flow: tape grass on the bed under the water
//     (Sea Life's), reeds or papyrus along the water's edge (riverModels.ts), water lilies on slack shallow water, and
//     fish in groups where it is deep enough (Sea Life's tilapia, silver catfish, mudfish, its swimming).
// The plants are put in cells of CELL metres, a draw a kind a cell (src/render/fountain/riverLifeDraw.ts), so what is
// out of view or range is not drawn. Pure: no three.js, no DOM.
import type { BuildOut } from './vendor/river/build';
import type { Rock, RiverWorld } from './vendor/river/model';
import { spine, widthAt } from './vendor/river/spine';
import { FISH, FISH_INDEX, PLANTS, PLANT_INDEX } from '../seaLife/species';
import { buildGroup, colourOf, seeded, type Rnd } from '../../gen/place/seaLayout';
import type { GameRiverSettings } from '../../data/rivers';
import type { TerrainSampler } from '../../gen/terrainSampler';

/** a cell of plants (m) */
export const CELL = 128;
/** the plant kinds drawn: Sea Life's tape grass, then the rivers' own (riverModels.ts RIVER_PLANTS' order) */
export const LIFE_PLANTS = ['tapegrass', 'reeds', 'papyrus', 'lily', 'lilyFlower'] as const;
/** the fish kinds a river may have (Sea Life's FISH) */
export const LIFE_FISH = ['tilapia', 'catfish', 'mudfish'] as const;

export interface LifeCell { kind: number; x: number; z: number; inst: Float32Array }
export interface RiverLife { cells: LifeCell[]; fish: { sp: number; inst: Float32Array }[]; plants: number; groups: number }
/** the preset's: how far plants are drawn (m) and the most plants and fish in all */
export interface LifeQuality { range: number; cap: number; fishCap: number }

const settingsOf = (s: unknown) => s as GameRiverSettings;
const hashId = (id: string) => { let h = 0x811c9dc5; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; };
/** the number of things at an expected `e` (its whole part, one more at its fraction's chance) */
const count = (e: number, rnd: Rnd) => Math.floor(e) + (rnd() < e - Math.floor(e) ? 1 : 0);

/** a river's rocks, laid along it before it is built (the world's rocks: the water reacts to them) */
export function riverRocks(w: RiverWorld): Rock[] {
  const out: Rock[] = [...w.rocks];
  for (const r of w.rivers) {
    const s = settingsOf(r.settings);
    if (!(s.rocks > 0) || s.showRocks === false || r.nodes.length < 2) continue;
    const rnd = seeded(hashId(r.id) ^ 0x51ed), sp = spine(r.nodes), n = count((s.rocks * sp.length) / 100, rnd);
    for (let i = 0; i < n; i++) {
      const p = sp.pts[Math.floor(rnd() * sp.pts.length)];
      const wl = widthAt(r.nodes, sp, 'l', p.s, p.k, p.u), wr = widthAt(r.nodes, sp, 'r', p.s, p.k, p.u);
      const across = -wr * 0.85 + rnd() * (wl + wr) * 0.85;
      const a = r.nodes[p.k], b = r.nodes[Math.min(r.nodes.length - 1, p.k + 1)], depth = a.depth + (b.depth - a.depth) * p.u;
      const rad = s.rockSize * (0.5 + 0.9 * Math.pow(rnd(), 1.5)), out1 = rnd() < s.rockOut;
      // (its top over the bed: out of the water, or a hand to a forearm under it)
      const h = out1 ? depth + 0.1 + rad * (0.3 + 0.5 * rnd()) : Math.max(0.15, depth * (0.35 + 0.45 * rnd()));
      out.push({ id: `${r.id}-k${i}`, x: p.x + p.tz * across, z: p.z - p.tx * across, r: rad, h });
    }
  }
  return out;
}

/** what lives in the rivers, from the built world */
export function riverLife(w: RiverWorld, b: BuildOut, q: LifeQuality): RiverLife {
  const g = b.grid;
  // (the carved bed and the water's level on the build's grid; NaN off it)
  const at = (a: Float32Array, x: number, z: number): number => {
    const fi = (x - g.x0) / g.step, fj = (z - g.z0) / g.step, i = Math.round(fi), j = Math.round(fj);
    return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? NaN : a[j * g.nx + i];
  };
  const bedAt = (x: number, z: number) => at(g.h, x, z), levelAt = (x: number, z: number) => { const v = at(g.water, x, z); return v > -1e3 ? v : NaN; };
  const flowAt = (x: number, z: number) => Math.hypot(at(g.fx, x, z) || 0, at(g.fz, x, z) || 0);
  const cells = new Map<number, number[]>();
  let total = 0;
  const yawFrac = (y: number) => ((((y / (Math.PI * 2)) % 1) + 1) % 1) * 0.999;
  /** a plant drawn (species.ts SEA_INST, as Sea Life draws its own): place, end of its range, size and turn, stretch,
   *  level 0 and its phase, its colour */
  const plant = (kind: number, x: number, y: number, z: number, size: number, stretch: number, colour: number, rnd: Rnd) => {
    if (total >= q.cap) return;
    const key = (Math.floor(x / CELL) + 32768) * 65536 + Math.floor(z / CELL) + 32768, k = key * 8 + kind;
    let c = cells.get(k);
    if (!c) cells.set(k, (c = []));
    c.push(x, y, z, q.range, Math.floor(size * 1000) + yawFrac(rnd() * Math.PI * 2), stretch, Math.min(0.999, rnd()), colour);
    total++;
  };
  const tape = PLANTS[PLANT_INDEX.tapegrass];
  const fish: number[][] = LIFE_FISH.map(() => []);
  let groups = 0, fishN = 0;
  const ground = { heightAt: (x: number, y: number) => bedAt(x, -y) } as unknown as TerrainSampler;
  const waterAt = (x: number, y: number): { level: number; kind: 0 | 1; depth: number } | null => { const l = levelAt(x, -y); return l === l ? { level: l, kind: 1, depth: l - bedAt(x, -y) } : null; };
  for (const r of w.rivers) {
    const s = settingsOf(r.settings);
    if (r.nodes.length < 2) continue;
    const rnd = seeded(hashId(r.id)), sp = spine(r.nodes);
    // a metre at a time along it, its cross-section
    const every = Math.max(1, Math.round(1 / 0.2));
    for (let i = 0; i < sp.pts.length; i += every) {
      const p = sp.pts[i];
      const wl = widthAt(r.nodes, sp, 'l', p.s, p.k, p.u), wr = widthAt(r.nodes, sp, 'r', p.s, p.k, p.u), W = wl + wr;
      const across = (u: number) => [p.x + p.tz * u, p.z - p.tx * u] as const;
      // tape grass on the bed under the water (not where it runs fast, nor too deep to have light)
      if (s.weed > 0 && s.showWeed !== false) for (let k = count((s.weed / 100) * W, rnd); k > 0; k--) {
        const [x, z] = across(-wr + rnd() * W), lvl = levelAt(x, z), bed = bedAt(x, z), d = lvl - bed;
        if (!(d > 0.15 && d < 6) || flowAt(x, z) > 1.6) continue;
        const size = Math.min(d * 1.1, (tape.size[0] + (tape.size[1] - tape.size[0]) * Math.pow(rnd(), 1.3)) * s.weedSize);
        plant(0, x, bed - 0.04, z, size, 0.85 + 0.3 * rnd(), colourOf(tape.colours[Math.floor(rnd() * tape.colours.length)], rnd), rnd);
      }
      // reeds or papyrus along both edges, straddling the water's edge (on the bank and in the shallows)
      if (s.reeds > 0 && s.showReeds !== false) for (const side of [1, -1]) for (let k = count(s.reeds / 100, rnd); k > 0; k--) {
        const edge = side > 0 ? wl : -wr, [x, z] = across(edge - side * (rnd() * 1.6 - 0.5)), lvl = levelAt(x, z), bed = bedAt(x, z);
        if (bed !== bed || (lvl === lvl && lvl - bed > 0.7)) continue;
        const pap = s.reedKind === 'papyrus' || (s.reedKind === 'mixed' && rnd() < 0.4);
        plant(pap ? 2 : 1, x, bed - 0.05, z, s.reedSize * (pap ? 1.2 : 1) * (0.7 + 0.5 * rnd()), 0.9 + 0.25 * rnd(), colourOf(pap ? 0xe6f0d8 : 0xf0f0e0, rnd), rnd);
      }
      // water lilies on slack, shallow water: by the banks and in its quiet reaches
      if (s.lilies > 0 && s.showLilies !== false) for (let k = count((s.lilies / 100) * W, rnd); k > 0; k--) {
        const u = -wr + rnd() * W, [x, z] = across(u), lvl = levelAt(x, z), bed = bedAt(x, z), d = lvl - bed, f = flowAt(x, z);
        const byBank = Math.min(Math.abs(u - wl), Math.abs(u + wr)) / Math.max(1, W / 2);
        if (!(d > 0.25 && d < 3) || f > 0.6 || rnd() > 1.2 - byBank - f) continue;
        const flower = rnd() < s.lilyFlowers;
        plant(flower ? 4 : 3, x, lvl + 0.025, z, 0.8 + 0.6 * rnd(), 1, colourOf(0xf4f8ee, rnd), rnd);
      }
    }
    // fish in groups where it is deep enough
    if (s.fish > 0 && s.showFish !== false) {
      const kinds = s.fishKind === 'mixed' ? [0, 1, 2] : [Math.max(0, LIFE_FISH.indexOf(s.fishKind as (typeof LIFE_FISH)[number]))];
      for (let k = count((s.fish * sp.length) / 100, rnd); k > 0 && fishN < q.fishCap; k--) {
        const p = sp.pts[Math.floor(rnd() * sp.pts.length)], li = kinds[Math.floor(rnd() * kinds.length)], f = FISH_INDEX[LIFE_FISH[li]], kind = FISH[f];
        const n = Math.min(q.fishCap - fishN, kind.group[0] + Math.floor(rnd() * (kind.group[1] - kind.group[0] + 1)));
        const gr = buildGroup(f, n, p.x, -p.z, ground, waterAt, rnd, groups);
        if (!gr) continue;
        for (const part of gr.parts) fish[li].push(...part);
        fishN += gr.n; groups++;
      }
    }
  }
  const out: LifeCell[] = [];
  for (const [k, v] of cells) {
    const key = Math.floor(k / 8), kind = k - key * 8;
    out.push({ kind, x: (Math.floor(key / 65536) - 32768 + 0.5) * CELL, z: ((key % 65536) - 32768 + 0.5) * CELL, inst: Float32Array.from(v) });
  }
  return { cells: out, fish: fish.map((a, i) => ({ sp: FISH_INDEX[LIFE_FISH[i]], inst: Float32Array.from(a) })).filter((f) => f.inst.length), plants: total, groups };
}
