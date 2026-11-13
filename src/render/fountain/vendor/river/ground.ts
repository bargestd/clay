// The ground the rivers are cut into: a plateau, a cliff curving round in a horseshoe, the valley below it, hills
// beyond, and a low bluff east of the valley. No channels: each river carves its own (build.ts). Pure functions, used
// by the worker (and by the page for the camera and the editor's clicks, on the carved copy the worker sends back).

const hash = (x: number, y: number): number => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export const fbm = (x: number, y: number, o = 4): number => { let s = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { s += a * vnoise(x * f, y * f); a *= 0.5; f *= 2.03; } return s; };
export const sstep = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export { hash };

export const LAND = {
  /** the cliff's foot behind the fall, the plateau's level, the valley's */
  lipZ: -8, top: 16, valley: 1.4,
  /** the region the ground is fine in (and the rivers may be drawn in): x and z ranges */
  core: { x0: -110, x1: 110, z0: -140, z1: 150 },
};

/** where the cliff's foot is at x: straight behind the fall, curving forward either side */
export const cliffZ = (x: number): number => LAND.lipZ + 0.011 * x * x + 0.6 * (fbm(x * 0.15, 3.1, 3) - 0.5);

/** ACCRA: the game's ground instead of the gorge (the worker is given it with each build: src/render/fountain/rivers.ts):
 *  heights on a grid round the rivers (world x, z), the core the rivers are built in, the coarse margin round it, and a
 *  number that changes with the ground (the build's cache of the ground before any river is keyed by it) */
export interface HostGround { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; core: { x0: number; x1: number; z0: number; z1: number }; margin: number; version: number;
  /** the build's ground grid no finer than this (m): a long river's core is coarsened to keep its grid's size */
  minStep?: number;
  /** the dry ground's colours (linear rgb): its grass and its bare earth (the gorge's, absent) */
  grass?: [number, number, number];
  earth?: [number, number, number] }
let host: HostGround | null = null;
export function setHostGround(g: HostGround | null): void { host = g; if (g) LAND.core = { ...g.core }; }
export const hostGround = (): HostGround | null => host;
function hostAt(g: HostGround, x: number, z: number): number {
  const fi = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.step)), fj = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.step));
  const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j, k = j * g.nx + i;
  return (g.h[k] * (1 - u) + g.h[k + 1] * u) * (1 - v) + (g.h[k + g.nx] * (1 - u) + g.h[k + g.nx + 1] * u) * v;
}

/** the ground's height before any river */
export function groundAt(x: number, z: number): number {
  if (host) return hostAt(host, x, z);
  const L = LAND;
  const dp = Math.hypot(x, z + 2);
  // the valley: gently up away from the cliff, hills further off, and a low bluff to the east of its middle
  let valley = L.valley + 0.012 * dp + 4.5 * sstep(25, 85, dp) * fbm(x * 0.03, z * 0.03) + 0.45 * (fbm(x * 0.2, z * 0.2) - 0.5);
  valley += 2.4 * sstep(3.2, 5.2, x + 0.6 * (fbm(z * 0.2, 5, 2) - 0.5)) * sstep(12, 18, z) * sstep(46, 38, z);
  // the plateau above the cliff
  const plateau = L.top + 1.4 + 2.5 * fbm(x * 0.04 + 7, z * 0.04) + 0.5 * (fbm(x * 0.3, z * 0.3) - 0.5);
  // the cliff: from the plateau to the valley over less than a metre, ragged
  const cz = cliffZ(x);
  const t = sstep(cz - 0.05, cz + 0.85, z + 0.35 * (fbm(x * 0.6, z * 0.6 + 4) - 0.5));
  return plateau * (1 - t) + valley * t;
}

/** a coordinate list fine within [a, b] (step `fine`) and coarser outside it out to [lo, hi]; the fine part is
 *  uniform, so a point there finds its cell by arithmetic */
export function axis(lo: number, a: number, b: number, hi: number, fine: number, coarse: number): { v: Float32Array; i0: number; i1: number } {
  const out: number[] = [];
  for (let v = lo; v < a - 1e-6; v += coarse) out.push(v);
  const i0 = out.length;
  const n = Math.round((b - a) / fine);
  for (let k = 0; k <= n; k++) out.push(a + k * fine);
  const i1 = out.length - 1;
  for (let v = a + (n + 1) * fine + (coarse - fine); v <= hi + 1e-6; v += coarse) out.push(v);
  return { v: Float32Array.from(out), i0, i1 };
}
