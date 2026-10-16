// Compound walls and gates of a chunk (generation workers), from the pipeline's plots stage (pipeline/accra_pipeline/plots.py).
// Walls are boxes along the polylines, draped on the terrain, with pilasters on panel walls; gates are a metal leaf between
// two posts. They use the building material and attributes (surface class "fence" has no openings but gets the dado, dust and
// mottling of the facade shader), so a wall is painted like the house it belongs to.
import { osmSeed } from '../core/hash';
import type { WallData } from '../data/pack';
import type { BlockEdits } from '../data/worldEdits';
import type { ChunkMesh } from './buildings';
import type { TerrainSampler } from './terrainSampler';
import { RES_DULL, SHEET_INFORMAL, type RGB } from './palettes';
import { CLS, TYP, specOf, wallColour } from './typology';

/** pipeline plots.py MAT */
const MAT = { panel: 0, render: 1, block: 2, sheet: 3, hoarding: 4 } as const;
const GATE_COLOURS: RGB[] = [[14, 14, 16], [62, 18, 18], [26, 40, 74], [30, 52, 36], [110, 114, 118]];

class F32 {
  a = new Float32Array(8192); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
}
class U8 {
  a = new Uint8Array(8192); n = 0;
  push(...v: number[]): void {
    if (this.n + v.length > this.a.length) { const b = new Uint8Array(this.a.length * 2); b.set(this.a); this.a = b; }
    for (const x of v) this.a[this.n++] = x;
  }
}

function lighten(c: RGB, k: number): RGB {
  return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)];
}

function wallColourOf(mat: number, typ: number, ctx: number, src: number, pal: number): { c: RGB; cls: number } {
  if (src === 1) return mat === MAT.sheet ? { c: [96, 98, 100], cls: CLS.metal } : { c: [170, 163, 150], cls: CLS.fence };
  const spec = specOf(typ);
  switch (mat) {
    case MAT.panel: return { c: lighten(wallColour(spec, ctx, pal), 0.4), cls: CLS.fence };
    case MAT.render: { const c = wallColour(spec, ctx, pal); return { c: [Math.round(c[0] * 0.94), Math.round(c[1] * 0.94), Math.round(c[2] * 0.94)], cls: CLS.fence }; }
    case MAT.block: return { c: RES_DULL[5], cls: CLS.block };
    case MAT.sheet: return { c: SHEET_INFORMAL[pal % SHEET_INFORMAL.length], cls: CLS.metal };
    default: return { c: [46, 78, 44], cls: CLS.metal };           // site hoarding: green sheet
  }
}

/** `cut` leaves out the pieces of wall (and gates) it is true for: the forecourts of the hand-built landmarks (M5).
 *  `edits`: the editor's (src/data/worldEdits.ts): the block's walls hidden, changed or moved (`pts`), and walls drawn there. */
export function buildWallMesh(w: WallData, ci: number, cj: number, centre: [number, number], terrain: TerrainSampler,
  cut?: (x: number, y: number) => boolean, edits?: BlockEdits['walls']): ChunkMesh | null {
  const t0 = performance.now();
  const ch = w.chunks.find((c) => c.ci === ci && c.cj === cj);
  if (!ch && !edits?.added?.length) return null;
  const [ox, oy] = centre;
  const q = w.quant;
  const pos = new F32(), uv = new F32(), col = new U8(), sty = new U8(), wal = new U8();
  const idx: number[] = [];
  let nv = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const vert = (x: number, y: number, z: number, u: number, v: number, c: RGB, cls: number, seed: number, hash: number): number => {
    pos.push(x, y, z); uv.push(u, v); col.push(c[0], c[1], c[2]); sty.push(cls, TYP.hut, 1, seed); wal.push(0, 0, hash, 0);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    return nv++;
  };
  /** quad a-b-c-d, wound so its normal faces `out` (three.js axes) */
  const quad = (a: number, b: number, c: number, d: number, out: [number, number, number]): void => {
    const p = pos.a;
    const e1x = p[b * 3] - p[a * 3], e1y = p[b * 3 + 1] - p[a * 3 + 1], e1z = p[b * 3 + 2] - p[a * 3 + 2];
    const e2x = p[c * 3] - p[a * 3], e2y = p[c * 3 + 1] - p[a * 3 + 1], e2z = p[c * 3 + 2] - p[a * 3 + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    if (nx * out[0] + ny * out[1] + nz * out[2] >= 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
  };
  /** an upright box (x, y in local metres of the chunk's world frame), tangent direction (tx, ty), size along / across, base to top height */
  const box = (cx: number, cy: number, tx: number, ty: number, la: number, wa: number, g: number, h0: number, h1: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const nx = -ty, ny = tx;
    const corner = (sa: number, sb: number, y: number, v: number) => vert(cx + tx * sa * la / 2 + nx * sb * wa / 2, y, -(cy + ty * sa * la / 2 + ny * sb * wa / 2), 0, v, c, cls, seed, hash);
    const yb = g + h0, yt = g + h1;
    const f = (sa: number, sb: number, sa2: number, sb2: number, out: [number, number, number]) =>
      quad(corner(sa, sb, yb, h0), corner(sa2, sb2, yb, h0), corner(sa2, sb2, yt, h1), corner(sa, sb, yt, h1), out);
    f(-1, 1, 1, 1, [nx, 0, -ny]); f(1, 1, 1, -1, [tx, 0, -ty]); f(1, -1, -1, -1, [-nx, 0, ny]); f(-1, -1, -1, 1, [-tx, 0, ty]);
    quad(corner(-1, -1, yt, h1), corner(1, -1, yt, h1), corner(1, 1, yt, h1), corner(-1, 1, yt, h1), [0, 1, 0]);
  };

  let lines = 0;
  /** a wall along px, py: its material, height (m), colour and surface class, and its look's seed */
  const wallLine = (px: number[], py: number[], mat: number, hgt: number, c: RGB, cls: number, seed: number, hash: number): void => {
    const n = px.length;
    const t = mat === MAT.sheet ? 0.08 : mat === MAT.hoarding ? 0.06 : 0.2;
    let run = 0, nextPilaster = 0;
    for (let s = 0; s + 1 < n; s++) {
      const dx = px[s + 1] - px[s], dy = py[s + 1] - py[s];
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const tx = dx / len, ty = dy / len, nx = -ty, ny = tx;
      // a piece every 8 m, so the wall follows the ground; one piece where the ground under the segment is a straight line
      // (most of Accra), which draws the same wall with a fraction of the triangles
      let pieces = Math.max(1, Math.ceil(len / 8));
      if (pieces > 1) {
        const g0 = terrain.heightAt(px[s], py[s]), g1 = terrain.heightAt(px[s + 1], py[s + 1]);
        let straight = true;
        for (let pc = 1; pc < pieces && straight; pc++) {
          const f = pc / pieces;
          straight = Math.abs(terrain.heightAt(px[s] + dx * f, py[s] + dy * f) - (g0 + (g1 - g0) * f)) < 0.05;
        }
        if (straight) pieces = 1;
      }
      for (let pc = 0; pc < pieces; pc++) {
        const f0 = pc / pieces, f1 = (pc + 1) / pieces;
        let ax = px[s] + dx * f0, ay = py[s] + dy * f0, bx = px[s] + dx * f1, by = py[s] + dy * f1;
        if (pc === 0 && s > 0) { ax -= tx * t / 2; ay -= ty * t / 2; }
        if (pc === pieces - 1 && s + 2 < n) { bx += tx * t / 2; by += ty * t / 2; }
        if (cut?.((ax + bx) / 2, (ay + by) / 2)) continue;
        const ga = terrain.heightAt(ax, ay), gb = terrain.heightAt(bx, by);
        const u0 = run + len * f0, u1 = run + len * f1;
        const ha = hgt, hb = hgt;
        const L = (x: number, y: number, sgn: number) => [x + nx * t / 2 * sgn, y + ny * t / 2 * sgn];
        const [alx, aly] = L(ax, ay, 1), [blx, bly] = L(bx, by, 1), [arx, ary] = L(ax, ay, -1), [brx, bry] = L(bx, by, -1);
        // left face, right face, top
        quad(vert(alx, ga - 0.2, -aly, u0, -0.2, c, cls, seed, hash), vert(blx, gb - 0.2, -bly, u1, -0.2, c, cls, seed, hash),
          vert(blx, gb + hb, -bly, u1, hb, c, cls, seed, hash), vert(alx, ga + ha, -aly, u0, ha, c, cls, seed, hash), [nx, 0, -ny]);
        quad(vert(brx, gb - 0.2, -bry, u1, -0.2, c, cls, seed, hash), vert(arx, ga - 0.2, -ary, u0, -0.2, c, cls, seed, hash),
          vert(arx, ga + ha, -ary, u0, ha, c, cls, seed, hash), vert(brx, gb + hb, -bry, u1, hb, c, cls, seed, hash), [-nx, 0, ny]);
        quad(vert(alx, ga + ha, -aly, u0, ha, c, cls, seed, hash), vert(blx, gb + hb, -bly, u1, hb, c, cls, seed, hash),
          vert(brx, gb + hb, -bry, u1, hb, c, cls, seed, hash), vert(arx, ga + ha, -ary, u0, ha, c, cls, seed, hash), [0, 1, 0]);
      }
      // pilasters on panel walls, every 4 m along the line
      if (mat === MAT.panel) {
        while (nextPilaster <= run + len) {
          const f = (nextPilaster - run) / len;
          const x = px[s] + dx * f, y = py[s] + dy * f;
          if (f >= 0 && !cut?.(x, y)) {
            box(x, y, tx, ty, 0.36, 0.36, terrain.heightAt(x, y), -0.2, hgt + 0.18, lighten(c, 0.08), cls, seed, hash);
          }
          nextPilaster += 4;
        }
      }
      run += len;
    }
    lines++;
  };
  const hexRGB = (h: string): RGB => { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  for (let k = ch ? ch.wl.first : 0; ch && k < ch.wl.first + ch.wl.count; k++) {
    const n = w.len[k], v0 = w.vert[k];
    if (n < 2) continue;
    // (the editor's change to it, by its index among the block's walls)
    const ed = edits?.edits?.[k - ch.wl.first];
    if (ed?.hidden) continue;
    const mat = ed?.mat ?? w.mat[k], hgt = ed?.h ?? w.h[k] / 10, cs = w.cs[k];
    const look = wallColourOf(mat, w.typ[k], cs & 15, cs >> 4, w.pal[k]);
    const seed = osmSeed(k * 7919 + ci * 131 + cj, 0) & 255, hash = (seed * 31) & 255;
    const px: number[] = [], py: number[] = [];
    if (ed?.pts && ed.pts.length >= 2) for (const [x, y] of ed.pts) { px.push(x); py.push(y); }
    else for (let s = 0; s < n; s++) { px.push(ox + w.verts[(v0 + s) * 2] * q); py.push(oy + w.verts[(v0 + s) * 2 + 1] * q); }
    wallLine(px, py, mat, hgt, ed?.colour ? hexRGB(ed.colour) : look.c, look.cls, seed, hash);
  }
  // walls drawn in the editor
  for (const a of edits?.added ?? []) {
    if (a.hidden || a.pts.length < 2) continue;
    const look = wallColourOf(a.mat, TYP.bungalow, 0, 0, 0);
    let hs = 0;
    for (let i = 0; i < a.id.length; i++) hs = (hs * 31 + a.id.charCodeAt(i)) >>> 0;
    const seed = hs & 255;
    wallLine(a.pts.map((p) => p[0]), a.pts.map((p) => p[1]), a.mat, a.h, a.colour ? hexRGB(a.colour) : look.c, look.cls, seed, (seed * 31) & 255);
  }

  // gates: a metal leaf between two posts
  for (let k = ch ? ch.gt.first : 0; ch && k < ch.gt.first + ch.gt.count; k++) {
    const x = ox + w.gq[2 * k] * q, y = oy + w.gq[2 * k + 1] * q;
    if (cut?.(x, y)) continue;
    const head = (w.gHead[k] / 256) * Math.PI * 2, width = w.gW[k] / 10;
    const tx = Math.cos(head), ty = Math.sin(head);
    const g = terrain.heightAt(x, y);
    const seed = osmSeed(k * 104729 + ci * 17 + cj, 1) & 255;
    const gc = GATE_COLOURS[seed % GATE_COLOURS.length];
    const spec = specOf(w.gTyp[k]);
    const post = lighten(wallColour(spec, w.gCs[k] & 15, w.gPal[k]), 0.35);
    box(x, y, tx, ty, Math.max(width - 0.3, 0.8), 0.07, g, 0.05, 2.1, gc, CLS.metal, seed, seed);
    for (const s of [-1, 1]) box(x + tx * s * (width / 2 - 0.06), y + ty * s * (width / 2 - 0.06), tx, ty, 0.4, 0.4, g, -0.2, 2.35, post, CLS.fence, seed, seed);
    lines++;
  }
  if (nv === 0) return null;
  const idx32 = new Uint32Array(idx);
  return {
    ci, cj, buildings: lines,
    positions: pos.a.slice(0, pos.n), uvs: uv.a.slice(0, uv.n), colors: col.a.slice(0, col.n), styles: sty.a.slice(0, sty.n), walls: wal.a.slice(0, wal.n),
    indices: nv < 65536 ? new Uint16Array(idx32) : idx32,
    bounds: new Float32Array([minX, minY, minZ, maxX, maxY, maxZ]),
    genMs: performance.now() - t0,
  };
}

