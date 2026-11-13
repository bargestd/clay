// Foam is bubbles. One tiling plate of them, made once at load: round bubbles of every size from a couple of texels to
// a sixteenth of the tile, packed as a raft packs (the large ones first, the small filling between them, none
// overlapping). The water's shader lays it down at two sizes (bubbles a finger wide and a froth of pinheads) and
// decides bubble by bubble which are afloat: each has its own number (lower the larger it is), and is there while the
// foam is fuller than it.
// So thin foam is scattered whole bubbles, thick foam a packed raft, and as it thins they go out one at a time.
// Texels: RG the tilt of the bubble's dome there (x, z; 0.5 flat: what lights it, and where its glint sits), B its
// film (how white: a large bubble is clear in the middle and bright at its rim, a small one a pale bead), A the
// bubble's number (spread a little past its rim, so filtering never mixes two bubbles' numbers on a rim).
import * as THREE from 'three';

export function bubbleTexture(): THREE.DataTexture {
  const N = 512, M = N - 1, CELL = 16, GN = N / CELL;
  let seed = 0x2545f491;
  const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // ---- pack them: dart throwing, largest first, a grid of who is where (a bubble is listed in every cell it reaches)
  const cx: number[] = [], cy: number[] = [], cr: number[] = [];
  const grid: number[][] = Array.from({ length: GN * GN }, () => []);
  const GAP = 1.3;
  const cellsOf = (x: number, y: number, r: number, fn: (c: number[]) => boolean | void): boolean => {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((y - r) / CELL), j1 = Math.floor((y + r) / CELL);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (fn(grid[((j % GN) + GN) % GN * GN + ((i % GN) + GN) % GN])) return true;
    return false;
  };
  const wrap = (d: number) => d - N * Math.round(d / N);
  // (radius from, to, how many, tries each)
  const classes: [number, number, number, number][] = [[24, 32, 4, 200], [14, 22, 22, 200], [8, 13, 110, 120], [4.5, 8, 520, 80], [2.6, 4.5, 2400, 40], [1.5, 2.6, 7000, 16]];
  for (const [r0, r1, count, tries] of classes) {
    for (let n = 0; n < count; n++) {
      for (let t = 0; t < tries; t++) {
        const r = r0 + (r1 - r0) * rnd() * rnd(), x = rnd() * N, y = rnd() * N;
        const hit = cellsOf(x, y, r + GAP, (c) => { for (const k of c) { const dx = wrap(x - cx[k]), dy = wrap(y - cy[k]), rr = r + cr[k] + GAP; if (dx * dx + dy * dy < rr * rr) return true; } return false; });
        if (hit) continue;
        const id = cx.length;
        cx.push(x); cy.push(y); cr.push(r);
        cellsOf(x, y, r + GAP, (c) => { c.push(id); });
        break;
      }
    }
  }
  // ---- draw them
  const out = new Uint8Array(N * N * 4), near = new Float32Array(N * N).fill(1e3);
  for (let k = 0; k < N * N; k++) { out[k * 4] = out[k * 4 + 1] = 128; out[k * 4 + 3] = 255; }
  for (let k = 0; k < cx.length; k++) {
    const x = cx[k], y = cy[k], r = cr[k], reach = Math.ceil(r + 3);
    // (its number: the larger come first, so thin foam is scattered bubbles you can see, not a dust of pinheads;
    // the smallest come last, filling between the others as the raft packs)
    const late = Math.min(1, Math.max(0, 1 - (r - 1.5) / 7)), num = Math.round((0.02 + 0.58 * late + (0.6 - 0.22 * late) * rnd()) * 255);
    // (how a bubble of this size looks: large, a clear dome with a bright rim; small, a bead)
    const dome = Math.min(1, Math.max(0, (r - 3) / 5));
    for (let j = Math.floor(y) - reach; j <= Math.floor(y) + reach + 1; j++) for (let i = Math.floor(x) - reach; i <= Math.floor(x) + reach + 1; i++) {
      const dx = i + 0.5 - x, dy = j + 0.5 - y, d = Math.hypot(dx, dy), o = (j & M) * N + (i & M);
      if (d - r < near[o] && d < r + 3) { near[o] = d - r; out[o * 4 + 3] = num; }
      if (d > r + 0.5) continue;
      const rho = Math.min(1, d / r), cov = Math.min(1, r + 0.5 - d);
      const rim = Math.exp(-(((rho - 0.86) / 0.11) ** 2)), ring = 0.07 + 0.93 * rim, bead = 0.55 + 0.45 * rho * rho;
      const film = cov * (bead + (ring - bead) * dome);
      // (the dome's tilt: flat on top, steep at the rim; a bead is rounder than it is wide, so steeper sooner)
      const tilt = Math.min(1, rho * (1 + 0.35 * (1 - dome)));
      out[o * 4] = Math.round(128 + 127 * (dx / Math.max(d, 1e-3)) * tilt * cov);
      out[o * 4 + 1] = Math.round(128 + 127 * (dy / Math.max(d, 1e-3)) * tilt * cov);
      out[o * 4 + 2] = Math.round(Math.min(1, film) * 255);
    }
  }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.name = 'river-bubbles';
  return t;
}
