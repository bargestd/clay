// What of the sea life's layout is still needed outside the kernel that lays it out (wasm/accra-sea/src/life.rs: the areas, the cells, the rocks,
// the fish's groups, the chases): a group of fish on its path and a plant's colour, for the rivers' own (src/render/fountain/riverLife.ts), and
// where a fish is at a time, for the page (its shader's sums on one fish: the editor's Inspect and its click).
import { hash32 } from '../../core/hash';
import type { TerrainSampler } from '../terrainSampler';
import type { WaterAt } from '../../render/assetGeo';
import { FISH, FISH_INST, ROLE_BAIT, ROLE_PREDATOR, ROLE_SHOAL } from '../../render/seaLife/species';

export type Rnd = () => number;
/** a seeded stream of numbers 0..1 */
export function seeded(seed: number): Rnd {
  let state = seed >>> 0 || 1;
  return () => ((state = hash32(state + 0x9e3779b9)) & 0xffffff) / 0x1000000;
}

/** a colour of a kind's, varied a little, as three keeps it (linear), packed in 24 bits */
export function colourOf(hex: number, rnd: Rnd): number {
  const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const k = 0.82 + 0.3 * rnd(), warm = (rnd() - 0.5) * 0.12;
  const r = lin((hex >> 16) & 255) * k * (1 + warm), g = lin((hex >> 8) & 255) * k, b = lin(hex & 255) * k * (1 - warm);
  const q = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 255);
  return q(r) * 65536 + q(g) * 256 + q(b);
}

/** a formation's height against its length (its model's: models.ts outcrop, ledge, boulders; told to the kernel, seaAmbient.ts) */
export const FORMATION_HEIGHT: Record<string, number> = { outcrop: 0.42, ledge: 0.24, boulders: 0.45 };

// ------------------------------------------------------------------ the fish

/** a group of fish: its middle (three.js), the radius it keeps within, a chase or not, its fish by species (FISH_INST
 *  numbers each) */
export interface Group { x: number; y: number; z: number; r: number; chase: boolean; sp: number[]; parts: Float32Array[]; n: number; id: number }

const code = (sp: number, role: number, preds: number) => sp + 16 * role + 64 * preds;

/** the highest bed round a circle of radius `R` round (x, y), or NaN where it leaves the water or is shallower than
 *  `minDepth` (or the water is not `kind`) */
function ringBed(x: number, y: number, R: number, t: TerrainSampler, waterAt: WaterAt, kind: number, minDepth: number, n = 10): number {
  let bedMax = t.heightAt(x, y);
  for (let a = 0; a < n; a++) {
    const px = x + Math.cos((a / n) * Math.PI * 2) * R, py = y + Math.sin((a / n) * Math.PI * 2) * R, pw = waterAt(px, py);
    if (!pw || (kind !== 2 && pw.kind !== kind)) return NaN;
    const b = t.heightAt(px, py);
    if (pw.level - b < minDepth) return NaN;
    bedMax = Math.max(bedMax, b);
  }
  return bedMax;
}

/** a group of `count` fish of species `f` round (x, y north): its path's radius from the species' roaming (smaller where
 *  the water will not have it), its height over the bed from the species' (`depthRange` the water's depth it lives
 *  in; null any); null where it does not fit */
export function buildGroup(f: number, count: number, x: number, y: number, t: TerrainSampler, waterAt: WaterAt, rnd: Rnd, id: number, depthRange: [number, number] | null = null): Group | null {
  const kind = FISH[f], w = waterAt(x, y);
  if (!w || (kind.water !== 2 && kind.water !== w.kind)) return null;
  const bed0 = t.heightAt(x, y), depth = w.level - bed0;
  if (depth < kind.over[0] + 0.6 || (depthRange && (depth < depthRange[0] || depth > depthRange[1]))) return null;
  let R = kind.wander[0] + (kind.wander[1] - kind.wander[0]) * rnd(), bedMax = NaN;
  for (; R >= 1.5; R *= 0.7) {
    bedMax = ringBed(x, y, R * 1.3, t, waterAt, w.kind, kind.over[0] + 0.4);
    if (bedMax === bedMax) break;
  }
  if (!(bedMax === bedMax) || R < 1.5) return null;
  const lo = bedMax + kind.over[0], hi = Math.min(w.level - 0.5, bedMax + kind.over[1]);
  if (hi < lo - 0.05) return null;
  const cy = lo + Math.max(0, hi - lo) * (0.2 + 0.6 * rnd()), bob = Math.min(kind.habit === 'bottom' ? 0.15 : 0.6, Math.max(0.05, (hi - lo) / 2));
  const omega = (kind.speed / R) * (rnd() < 0.5 ? -1 : 1), phase = rnd() * Math.PI * 2;
  const meanLen = (kind.len[0] + kind.len[1]) / 2, ext = count > 1 ? kind.spacing * meanLen * Math.cbrt(count) : 0;
  const out = new Float32Array(count * FISH_INST);
  for (let i = 0; i < count; i++) {
    // (its fish in a loose ellipsoid round the group's point, longest along the way it swims; by the bed, flat)
    let ox = 0, oy = 0, oz = 0;
    if (count > 1) do { ox = rnd() * 2 - 1; oy = rnd() * 2 - 1; oz = rnd() * 2 - 1; } while (ox * ox + oy * oy + oz * oz > 1);
    const len = kind.len[0] + (kind.len[1] - kind.len[0]) * rnd(), flat = kind.habit === 'bottom' ? 0.15 : 0.45;
    out.set([x, cy, -y, R, omega, phase, bob, len, ox * ext * 1.5, oy * Math.min(ext * flat, bob + 0.3), oz * ext * 0.9, rnd() * Math.PI * 2, 0, 0, 0, code(f, ROLE_SHOAL, 0)], i * FISH_INST);
  }
  return { x, y: cy, z: -y, r: R * 1.35 + ext * 1.5 + kind.len[1] * 2, chase: false, sp: [f], parts: [out], n: count, id };
}

/** where a fish is at time `t` (s) and which way it heads, as its vertex shader puts it (index.ts fishMaterial), for
 *  the look-dev pictures and the checks: `a` its FISH_INST numbers */
export function fishPose(a: ArrayLike<number>, t: number): { p: [number, number, number]; fwd: [number, number, number] } {
  const path = (ang: number, R: number, bob: number, ph: number): [number, number, number] =>
    [a[0] + R * (Math.cos(ang) + 0.25 * Math.cos(2 * ang + ph)), a[1] + bob * Math.sin(1.3 * ang + ph * 2), a[2] + R * (0.75 * Math.sin(ang) + 0.25 * Math.sin(2 * ang + 1.7))];
  const pathD = (ang: number, R: number, bob: number, ph: number): [number, number, number] =>
    [R * (-Math.sin(ang) - 0.5 * Math.sin(2 * ang + ph)), bob * 1.3 * Math.cos(1.3 * ang + ph * 2), R * (0.75 * Math.cos(ang) + 0.5 * Math.cos(2 * ang + 1.7))];
  const R = Math.max(a[3], 1), om = a[4], ph = a[5], role = Math.floor(a[15] / 16) % 4;
  const nrm = (v: [number, number, number]): [number, number, number] => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  if (role === ROLE_PREDATOR) {
    const ang = om * t + ph, C = path(ang, R, 0.25, ph), j = a[8], A = a[12], w = a[13], phi = a[14], vA = a[6];
    const th = w * t + phi + j * 1.9, rot = phi * 1.7 + j * 0.8, r = A * Math.cos(2 * th), dr = -2 * A * Math.sin(2 * th);
    const p: [number, number, number] = [C[0] + r * Math.cos(th + rot), C[1] - vA * Math.cos(2 * th) ** 2 + a[9], C[2] + r * Math.sin(th + rot)];
    const d: [number, number, number] = [dr * Math.cos(th + rot) - r * Math.sin(th + rot), 2 * vA * Math.sin(4 * th), dr * Math.sin(th + rot) + r * Math.cos(th + rot)];
    return { p, fwd: nrm([d[0] * w, d[1] * w, d[2] * w]) };
  }
  if (role === ROLE_BAIT) {
    const ang = om * t + ph, C = path(ang, R, 0.25, ph), rh = a[8], th = a[10] + (1.1 / Math.max(rh, 0.35)) * t;
    return { p: [C[0] + Math.cos(th) * rh, C[1] + a[9], C[2] + Math.sin(th) * rh], fwd: [-Math.sin(th), 0, Math.cos(th)] };
  }
  const ang = om * t + ph + (a[8] / R) * Math.sign(om), P0 = path(ang, R, a[6], ph), V = pathD(ang, R, a[6], ph).map((v) => v * om) as [number, number, number];
  const h = Math.hypot(V[0], V[2]) + 0.001, fwd = nrm([V[0] + 0.001, Math.max(-0.5 * h, Math.min(0.5 * h, V[1])), V[2]]);
  const side = nrm([-fwd[2], 0, fwd[0]]), up: [number, number, number] = [side[1] * fwd[2] - side[2] * fwd[1], side[2] * fwd[0] - side[0] * fwd[2], side[0] * fwd[1] - side[1] * fwd[0]];
  const w1 = Math.sin(t * 0.71 + a[11]), w2 = Math.sin(t * 0.53 + a[11] * 1.7);
  return { p: [P0[0] + side[0] * (a[10] + 0.35 * w1) + up[0] * (a[9] + 0.15 * w2), P0[1] + side[1] * (a[10] + 0.35 * w1) + up[1] * (a[9] + 0.15 * w2), P0[2] + side[2] * (a[10] + 0.35 * w1) + up[2] * (a[9] + 0.15 * w2)], fwd };
}
