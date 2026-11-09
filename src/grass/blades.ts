// A tile of grass blades for the blade rings (src/render/grass.ts), made in the grass worker (src/workers/grass.worker.ts).
// A blade's vertices carry only which side of it they are on and which of its heights (the shader makes the shape: a
// leaf narrowing to its tip, or a seed stalk with its head), and the blade's place in the tile, the share of the density
// it stands at and a seed. Three shapes, by distance: near, seven vertices (three pairs and the tip, five triangles);
// then one triangle; far, a tuft of three blades on one foot (five vertices, three triangles: the base pair shared).
//   The triangles are listed in the order of the blades' shares, lowest first, so a ring drawing fewer blades draws the
// first part of the list (setDrawRange): thinning a tile is drawing less of it, with nothing made again.

export type BladeShape = 'fine' | 'tri' | 'tuft';

export interface BladeTile {
  pos: Float32Array;
  blade: Float32Array;
  index: Uint16Array;
  /** blades (tufts) in it, and the indices each takes */
  count: number;
  per: number;
}

/** side (-1 left, 1 right, 0 middle), height slot (0 the foot .. 3 the tip), a tuft's blade (1..3; 0 the foot) */
const SHAPES: Record<BladeShape, { v: number[]; t: number[] }> = {
  fine: { v: [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, -1, 2, 0, 1, 2, 0, 0, 3, 0], t: [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6] },
  tri: { v: [-1, 0, 0, 1, 0, 0, 0, 3, 0], t: [0, 1, 2] },
  tuft: { v: [-1, 0, 0, 1, 0, 0, 0, 3, 1, 0, 3, 2, 0, 3, 3], t: [0, 1, 2, 0, 1, 3, 0, 1, 4] },
};

/** `n` x `n` blades (tufts) jittered over a `size` m square */
export function bladeTile(n: number, size: number, shape: BladeShape, seed: number): BladeTile {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const { v: shp, t: tris } = SHAPES[shape];
  const V = shp.length / 3, blades = n * n;
  if (blades * V > 65535) throw new Error(`grass tile of ${blades} blades: too many for 16-bit indices`);
  const pos = new Float32Array(blades * V * 3), blade = new Float32Array(blades * V * 4);
  const rs = new Float32Array(blades);
  for (let b = 0; b < blades; b++) {
    const i = b % n, j = Math.floor(b / n);
    const x = ((i + 0.1 + 0.8 * rnd()) / n) * size, z = ((j + 0.1 + 0.8 * rnd()) / n) * size, r = rnd(), sd = rnd();
    rs[b] = r;
    for (let v = 0; v < V; v++) {
      const k = b * V + v;
      pos[k * 3] = shp[v * 3]; pos[k * 3 + 1] = shp[v * 3 + 1]; pos[k * 3 + 2] = shp[v * 3 + 2];
      blade[k * 4] = x; blade[k * 4 + 1] = z; blade[k * 4 + 2] = r; blade[k * 4 + 3] = sd;
    }
  }
  // the triangles by the blades' shares, lowest first
  const order = Array.from({ length: blades }, (_, b) => b).sort((a, b) => rs[a] - rs[b]);
  const index = new Uint16Array(blades * tris.length);
  order.forEach((b, o) => { for (let t = 0; t < tris.length; t++) index[o * tris.length + t] = b * V + tris[t]; });
  return { pos, blade, index, count: blades, per: tris.length };
}
