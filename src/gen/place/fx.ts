// Effects placed in the editor (src/render/fx.ts), made in the place worker: every emitter's particles as instances of
// one quad, each with its emitter's place, kind and numbers and its own phase, by 500 m block; the vertex shader moves
// them (rise, drift, growth, fade) from the clock, so nothing is done on the CPU a frame. Flames go to the additive draw,
// the rest to the blended one. And the puffs' picture: four soft puffs of noise in one small texture, with how the light
// falls on each from above, made here once.
import type { FxPlace } from '../../data/worldEdits';
import type { TerrainSampler } from '../terrainSampler';

const BLOCK = 500;

/** the kinds: additive or blended, their share of the preset's particles, their life (s), rise (m/s), size (m) */
export const FX_KINDS: Record<string, { add: boolean; share: number; life: number; rise: number; size: number; top: number; label: string }> = {
  smoke: { add: false, share: 1, life: 9, rise: 1.2, size: 2.3, top: 18, label: 'Smoke (fish smoker, cooking fire)' },
  burning: { add: false, share: 1, life: 14, rise: 2.2, size: 3.0, top: 45, label: 'Smoke, thick (burning rubbish, tyres)' },
  fire: { add: true, share: 0.8, life: 1.1, rise: 1.3, size: 1.1, top: 4, label: 'Fire' },
  dust: { add: false, share: 0.7, life: 7, rise: 0.35, size: 3.2, top: 8, label: 'Dust (laterite, a building site)' },
  spray: { add: false, share: 2, life: 1.25, rise: 5.5, size: 0.4, top: 4, label: 'Fountain spray' },
  steam: { add: false, share: 0.6, life: 4, rise: 1.1, size: 1.1, top: 8, label: 'Steam' },
};
export const FX_KIND_IDS = Object.keys(FX_KINDS);

const DEFAULT_COL: Record<string, [number, number, number]> = {
  smoke: [0.6, 0.58, 0.55], burning: [0.2, 0.19, 0.18], fire: [1, 0.5, 0.12], dust: [0.7, 0.5, 0.34], spray: [0.9, 0.94, 1], steam: [0.95, 0.95, 0.95],
};
export const fxColour = (kind: string): string => '#' + (DEFAULT_COL[kind] ?? DEFAULT_COL.smoke).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

/** one draw's instances: a = the emitter (x, its height, z three.js) and its kind's number plus half its glow (0..1:
 *  how much a fire under it lights the smoke at night); b = phase, life, rise, size; c = strength, colour r g b (0..1) */
export interface FxPart { a: Float32Array; b: Float32Array; c: Float32Array; n: number }
export interface FxBlock { bx: number; by: number; blend: FxPart | null; add: FxPart | null; sphere: [number, number, number, number] }

const hex = (s: string | undefined, d: [number, number, number]): [number, number, number] => {
  if (!s || !/^#[0-9a-f]{6}$/i.test(s)) return d;
  const v = parseInt(s.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

/** the emitters' particles by block; `per` particles an emitter at strength 1 (the preset's) */
export function fxBlocks(list: readonly FxPlace[], per: number, terrain: TerrainSampler): FxBlock[] {
  interface Acc { parts: Record<'blend' | 'add', number[][]>; lo: number[]; hi: number[] }
  const blocks = new Map<string, Acc>();
  // (smoke with a fire under it, within 5 m, glows from below at night; burning rubbish always has its fire; a
  // fishing beach's smokers have their embers)
  const fires = list.filter((f) => !f.hidden && f.kind === 'fire');
  const glowOf = (f: FxPlace) => (f.kind === 'burning' ? 1 : f.kind !== 'smoke' ? 0
    : fires.some((g) => Math.hypot(g.x - f.x, g.y - f.y) < 5) ? 1 : f.zone ? 0.45 : 0);
  for (const f of list) {
    if (f.hidden) continue;
    const k = FX_KINDS[f.kind] ?? FX_KINDS.smoke, ki = Math.max(0, FX_KIND_IDS.indexOf(f.kind)), s = f.size ?? 1, st = f.strength ?? 1;
    const n = Math.max(3, Math.round(per * k.share * Math.min(2, Math.max(0.25, st)) * Math.min(1.5, Math.sqrt(s))));
    const [r, g, b] = hex(f.colour, DEFAULT_COL[f.kind] ?? DEFAULT_COL.smoke);
    const y = (f.abs ?? terrain.heightAt(f.x, f.y)) + (f.lift ?? 0);
    const key = `${Math.floor(f.x / BLOCK)},${Math.floor(f.y / BLOCK)}`;
    let acc = blocks.get(key);
    if (!acc) blocks.set(key, (acc = { parts: { blend: [[], [], []], add: [[], [], []] }, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }));
    const t = acc.parts[k.add ? 'add' : 'blend'], kw = ki + glowOf(f) * 0.5;
    // (a column's reach: its top, and as far as the wind may carry it)
    const top = k.top * Math.max(0.5, s), reach = top * 0.8 + k.size * s * 3;
    const lo = [f.x - reach, y - 2, -f.y - reach], hi = [f.x + reach, y + top, -f.y + reach];
    for (let i = 0; i < 3; i++) { acc.lo[i] = Math.min(acc.lo[i], lo[i]); acc.hi[i] = Math.max(acc.hi[i], hi[i]); }
    for (let i = 0; i < n; i++) {
      t[0].push(f.x, y, -f.y, kw);
      t[1].push((i + 0.5) / n, k.life * Math.sqrt(Math.max(0.3, s)), k.rise * Math.sqrt(Math.max(0.3, s)), k.size * s);
      t[2].push(st, r, g, b);
    }
  }
  const pack = (t: number[][]): FxPart | null => (t[0].length ? { a: new Float32Array(t[0]), b: new Float32Array(t[1]), c: new Float32Array(t[2]), n: t[0].length / 4 } : null);
  const out: FxBlock[] = [];
  for (const [key, acc] of blocks) {
    const [bx, by] = key.split(',').map(Number);
    const c = [0, 1, 2].map((i) => (acc.lo[i] + acc.hi[i]) / 2);
    const rad = Math.hypot(acc.hi[0] - acc.lo[0], acc.hi[1] - acc.lo[1], acc.hi[2] - acc.lo[2]) / 2;
    out.push({ bx, by, blend: pack(acc.parts.blend), add: pack(acc.parts.add), sphere: [c[0], c[1], c[2], rad] });
  }
  return out;
}

/** what to hand over of the blocks (their arrays) */
export const fxTransfer = (b: FxBlock[]): ArrayBuffer[] =>
  b.flatMap((x) => [x.blend, x.add].flatMap((p) => (p ? [p.a.buffer, p.b.buffer, p.c.buffer] : []))) as ArrayBuffer[];

/** the puffs: 2 x 2 puffs of 64 px in a 128 px square, RG: R how thick, G how lit (thinner above: lit from the sky) */
export function fxPuffs(): Uint8Array {
  const N = 64, S = 128, out = new Uint8Array(S * S * 2);
  const hash = (i: number, j: number, s: number) => { const h = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); };
  const vnoise = (x: number, y: number, s: number) => {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const thick = (u: number, v: number, s: number) => {
    // a lumpy ball: an outline pushed out and in by noise, and noise inside it
    const r = Math.hypot(u, v), ang = Math.atan2(v, u);
    const edge = 0.72 + 0.22 * (vnoise(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5, s) - 0.5) * 2;
    if (r >= 1) return 0;
    const fall = Math.max(0, 1 - r / Math.max(0.3, edge));
    let n = 0, amp = 0.5, f = 2.2;
    for (let o = 0; o < 4; o++) { n += amp * vnoise(u * f + 11 * s, v * f - 7 * s, s + o); amp *= 0.5; f *= 2.1; }
    return Math.min(1, Math.pow(fall, 0.9) * (0.45 + 1.1 * n));
  };
  for (let q = 0; q < 4; q++) {
    const ox = (q & 1) * N, oy = (q >> 1) * N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = ((i + 0.5) / N) * 2 - 1, v = ((j + 0.5) / N) * 2 - 1;
      const d = thick(u, v, q + 1), up = thick(u - 0.08, v + 0.16, q + 1);
      const lit = Math.max(0, Math.min(1, 0.62 + 1.6 * (d - up) + 0.25 * v));
      const k = ((oy + j) * S + ox + i) * 2;
      out[k] = Math.round(d * 255);
      out[k + 1] = Math.round(lit * 255);
    }
  }
  return out;
}
