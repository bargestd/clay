// The Ghana police crest as a low relief's outline, for the uniform belt's buckle medallion (parts.ts, the `belt` part):
// the uniform model's own crest picture (its references/ref1.png: the star over the ring with GHANA POLICE and the eagle,
// on a clear ground) traced where it is solid, its outlines simplified and its face cut into triangles, written as
// src/human/wardrobe/bespoke/crest.ts.
//
// The model (accessories.py) raised the crest as a height field of the picture's pixels, 220 across: as many triangles
// as the trousers' whole cloth. Here the picture's outline alone, a flat-topped relief with upright sides; the letters
// and the eagle's feathers are too small to read on a 5.6 cm buckle at the editor's nearest.
//
//   node tools/human/wardrobe/uniforms/crest.mjs "/Volumes/Arx 1T/police-shadas/references/ref1.png"
import { readFileSync, writeFileSync } from 'node:fs';
import earcut from 'earcut';
import { readPng } from '../../bespoke/fabric.mjs';

/** the crest's width across its picture (the model's relief plate: 30 mm, its height the picture's) */
const WIDTH = 0.03;
/** the grid the outline is traced on, across the width (0.3 mm a cell) */
const GRID = 100;
/** the outline kept within this of the traced one (m): a star's point and the ring's round, not the letters */
const TOL = 0.00016;
/** a solid piece or a hole smaller than this left out (m²): the specks between the letters */
const LEAST = 0.6e-6;

const file = process.argv[2];
if (!file) throw new Error('crest: the crest picture (the model\'s references/ref1.png)');
const { w, h, ch, px } = readPng(readFileSync(file));
if (ch !== 4) throw new Error('crest: a picture with a clear ground (RGBA)');
const cell = w / GRID, GW = GRID, GH = Math.ceil(h / cell), m = WIDTH / GRID;

// (each grid node the picture's cover round it, a cell's box of its alpha; the border clear, so every outline closes)
const f = new Float32Array((GW + 1) * (GH + 1));
for (let gy = 1; gy < GH; gy++) for (let gx = 1; gx < GW; gx++) {
  const x0 = Math.max(0, Math.floor((gx - 0.5) * cell)), x1 = Math.min(w, Math.ceil((gx + 0.5) * cell));
  const y0 = Math.max(0, Math.floor((gy - 0.5) * cell)), y1 = Math.min(h, Math.ceil((gy + 0.5) * cell));
  let s = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += px[(y * w + x) * 4 + 3]; n++; }
  f[gy * (GW + 1) + gx] = n ? s / n / 255 : 0;
}
const F = (x, y) => f[y * (GW + 1) + x];

// (marching squares at half cover: each crossing a point on a grid edge, keyed by that edge; each cell's segments join
// two of them; a saddle split by its middle's cover)
const pts = new Map(), adj = new Map();
const key = (x, y, horiz) => `${x},${y},${horiz ? 'h' : 'v'}`;
const at = (x, y, horiz) => {
  const k = key(x, y, horiz);
  if (!pts.has(k)) {
    const a = F(x, y), b = horiz ? F(x + 1, y) : F(x, y + 1), t = (0.5 - a) / (b - a);
    pts.set(k, horiz ? [x + t, y] : [x, y + t]);
  }
  return k;
};
const link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push(q); } };
for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
  const c = [F(x, y), F(x + 1, y), F(x + 1, y + 1), F(x, y + 1)].map((v) => v > 0.5);
  const idx = (c[0] ? 1 : 0) | (c[1] ? 2 : 0) | (c[2] ? 4 : 0) | (c[3] ? 8 : 0);
  if (idx === 0 || idx === 15) continue;
  // (the cell's edges: top (x,y)-(x+1,y), right, bottom, left)
  const E = [() => at(x, y, true), () => at(x + 1, y, false), () => at(x, y + 1, true), () => at(x, y, false)];
  const cross = [0, 1, 2, 3].filter((e) => c[e] !== c[(e + 1) % 4]);
  if (cross.length === 2) link(E[cross[0]](), E[cross[1]]());
  else {
    // (a saddle: the corners in joined across the middle when it is in)
    const mid = (F(x, y) + F(x + 1, y) + F(x + 1, y + 1) + F(x, y + 1)) / 4 > 0.5;
    if (c[0] === mid) { link(E[0](), E[1]()); link(E[2](), E[3]()); } else { link(E[3](), E[0]()); link(E[1](), E[2]()); }
  }
}

// (the segments followed round into loops)
const seen = new Set(), loops = [];
for (const k of adj.keys()) {
  if (seen.has(k)) continue;
  const loop = [k];
  seen.add(k);
  let prev = null, cur = k;
  for (;;) {
    const next = adj.get(cur).find((q) => q !== prev && !seen.has(q));
    if (!next) break;
    seen.add(next); loop.push(next); prev = cur; cur = next;
  }
  // (in metres from the picture's middle, y up)
  loops.push(loop.map((q) => { const [gx, gy] = pts.get(q); return [(gx * cell - w / 2) * (WIDTH / w), (h / 2 - gy * cell) * (WIDTH / w)]; }));
}

const area = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** Douglas-Peucker on a closed loop: split at its two farthest points */
function simplify(L) {
  const dp = (P) => {
    if (P.length < 3) return P;
    const [a, b] = [P[0], P[P.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-12;
    let best = -1, bd = 0;
    for (let i = 1; i < P.length - 1; i++) { const d = Math.abs((P[i][0] - a[0]) * dy - (P[i][1] - a[1]) * dx) / l; if (d > bd) { bd = d; best = i; } }
    return bd <= TOL ? [a, b] : [...dp(P.slice(0, best + 1)).slice(0, -1), ...dp(P.slice(best))];
  };
  let far = 0, fd = 0;
  for (let i = 1; i < L.length; i++) { const d = Math.hypot(L[i][0] - L[0][0], L[i][1] - L[0][1]); if (d > fd) { fd = d; far = i; } }
  const A = dp(L.slice(0, far + 1)), B = dp([...L.slice(far), L[0]]);
  return [...A.slice(0, -1), ...B.slice(0, -1)];
}
const inside = (p, L) => {
  let c = false;
  for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > p[1]) !== (L[j][1] > p[1]) && p[0] < ((L[j][0] - L[i][0]) * (p[1] - L[i][1])) / (L[j][1] - L[i][1]) + L[i][0]) c = !c;
  return c;
};
const kept = loops.filter((L) => Math.abs(area(L)) >= LEAST).map(simplify).filter((L) => L.length >= 3);
// (each loop's depth, the loops round it: even the crest's solid, odd a hole in it; each wound with the solid on its
// left, the solid's outlines anticlockwise and the holes' clockwise)
const depth = kept.map((L) => kept.filter((O) => O !== L && inside(L[0], O)).length);
kept.forEach((L, i) => { if ((area(L) > 0) !== (depth[i] % 2 === 0)) L.reverse(); });

const P = [], tri = [], rings = [];
kept.forEach((L, i) => {
  if (depth[i] % 2) return;
  const holes = kept.filter((H, j) => depth[j] === depth[i] + 1 && inside(H[0], L));
  const flat = [], holeAt = [], base = P.length;
  for (const R of [L, ...holes]) {
    if (R !== L) holeAt.push(flat.length / 2);
    rings.push(R.map((_, k) => P.length + k));
    for (const p of R) { flat.push(p[0], p[1]); P.push(p); }
  }
  const t = earcut(flat, holeAt, 2);
  // (anticlockwise, facing out of the medallion)
  for (let k = 0; k < t.length; k += 3) {
    const [a, b, c] = [t[k], t[k + 1], t[k + 2]].map((v) => base + v);
    const cr = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    tri.push(...(cr >= 0 ? [a, b, c] : [a, c, b]));
  }
});

const r6 = (x) => Math.round(x * 1e6) / 1e6;
const wallTris = rings.reduce((s, R) => s + 2 * R.length, 0);
writeFileSync('src/human/wardrobe/bespoke/crest.ts', `// Made by tools/human/wardrobe/uniforms/crest.mjs from the Ghana police uniform model's crest picture: do not edit.

/** the Ghana police crest (the star over the ring and the eagle) as a relief's outline, for the uniform belt's buckle:
 *  \`pts\` its corners (x across, y up, in metres from the picture's middle; ${(WIDTH * 1000).toFixed(0)} mm across,
 *  ${(WIDTH * h / w * 1000).toFixed(1)} mm high), \`tri\` its face (anticlockwise from the front), \`rings\` its outlines
 *  (each with the solid on its left: the sides stand on them) */
export const CREST: { pts: [number, number][]; tri: number[]; rings: number[][] } = {
  pts: ${JSON.stringify(P.map((p) => [r6(p[0]), r6(p[1])]))},
  tri: ${JSON.stringify(tri)},
  rings: ${JSON.stringify(rings)},
};
`);
console.log(`crest: ${kept.length} outlines (${kept.filter((_, i) => depth[i] % 2).length} holes), ${P.length} corners, ${tri.length / 3} face triangles, ${wallTris} side triangles`);
