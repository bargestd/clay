// Chunk building geometry (runs in generation workers). M0 = the reference viewer's look on the new data:
// extruded walls with metre-space facade UVs (u along the wall, v above ground), flat earcut roofs (courtyards kept),
// hipped / gabled / pyramidal metal roofs on near-rectangular houses, tagged roof:shape and colours respected.
// M5 replaces the roofs with the straight skeleton and the facades with LOD0 geometry and trim sheets.
import earcut from 'earcut';
import { osmSeed, locationSeed, rand01 } from '../core/hash';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { TerrainSampler } from './terrainSampler';
import { CONCRETE, CONTAINER, INDUSTRIAL, METAL, TALL, TILE, WALLS, WORSHIP, rgb565ToLinear, type RGB } from './palettes';
import type { ConcMesh } from './roads';

/** The pieces one crash broke off a wall or a jersey unit (src/destruct/crackFracture.ts fracture, as the walls job
 *  places it): what they are and their colours, each body's middle, mass and convex parts, its mesh, and the rubble */
export interface FracturePieces {
  /** the damage record's serial (src/game/barriers.ts) */
  serial: number;
  /** what they are (wasm/accra-phys DEBRIS variant: 0 concrete, 1 sandcrete, 2 a precast panel's) */
  what: number;
  /** the bodies as the physics takes them (wasm/accra-phys lib.rs fracture), the page to fill in each one's variant
   *  (its slot), velocity and spin: per body 0, its mass (kg), its middle (east, north, up: local metres), 0 x 6, its
   *  parts' count, then per part its corners' count and corners (three.js axes from the middle) */
  bodies: Float32Array;
  /** the bodies' meshes, one after another (three.js axes from each body's middle; positions, normals, colours (the
   *  walls' linear bytes: the wall's own, the broken inside's), indices from each body's first vertex), and per body:
   *  its first vertex, its first index, its index count, its own faces' index count (the rest are broken faces) */
  pos: Float32Array; nrm: Float32Array; col: Uint8Array; idx: Uint32Array; at: Uint32Array;
  /** rubble boxes as the physics takes them (lib.rs fracture_boxes), 15 floats each, the page to fill in the velocity
   *  and spin: variant, mass (kg), middle (east, north, up), 0 x 6, half sizes (along, up, across), turn (radians) */
  rubble: Float32Array;
}

/** Thatch roofs' straw (wasm/accra-gen thatch.rs): a mesh in the hand-built models' vertex layout, drawn with their
 *  material (src/render/heroMaterial.ts landmark, finish 70), its positions from (origin[0], 0, -origin[1]) */
export interface StrawMesh {
  origin: [number, number];
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Uint8Array; pbr: Uint8Array;
  indices: Uint16Array | Uint32Array;
  /** about its origin (minX, minY, minZ, maxX, maxY, maxZ) */
  bounds: Float32Array;
}

export interface ChunkMesh {
  /** walls: the jersey barriers' concrete with each one's look (Quality.concrete; src/surface/material.ts) */
  conc?: ConcMesh;
  ci: number;
  cj: number;
  buildings: number;
  positions: Float32Array;
  uvs: Float32Array;
  colors: Uint8Array;
  /** M5: per-vertex [surface class, building type, floors, seed] (4 bytes), read by the building shader */
  styles?: Uint8Array;
  /** M5: per-vertex [wall segment length (0.25 m), edge class (0 side, 1 front, 2 party), segment hash, finish (compound
   *  walls: src/gen/wallStyles.ts WALL_FINISH; 0 elsewhere)] */
  walls?: Uint8Array;
  /** M5 with Quality.openings: per-vertex the building's openings tag (wasm roof.rs Mesh::open: [edge, index low, index
   *  high | ci << 4, cj | 128]) and the chunk's openings records, OPEN_W texels a building (src/gen/openings.ts) */
  opens?: Uint8Array;
  openRec?: Uint8Array;
  /** with ?opendbg=1: the doors' spots, 6 a door [x, y, outward nx, ny, kind, building] (tools/looks/openings.mjs) */
  openDoors?: Float32Array;
  indices: Uint16Array | Uint32Array;
  bounds: Float32Array;     // minX, minY, minZ, maxX, maxY, maxZ (three.js axes)
  genMs: number;
  /** the roofs' parts (Quality.roofParts, src/gen/buildingsM5.ts PART_TILES): the chunk cut into tiles, each its own
   *  mesh drawn by its distance; the record's own arrays are then empty */
  tiles?: ChunkMesh[];
  /** a tile's thatch roofs' straw (wasm thatch.rs), a mesh of its own */
  straw?: StrawMesh;
  /** M5 walls: the chunk's gates as records for the instanced models (src/gen/walls.ts GATE_REC; Quality.gates) */
  gates?: Float32Array;
  /** walls: the wire mesh panels (src/gen/wallStyles.ts WIRE_STRIDE floats a vertex; src/render/wireMesh.ts), drawn
   *  blended with the chunk's bounds, and their triangles */
  wire?: Float32Array;
  wireIdx?: Uint16Array | Uint32Array;
  /** M5 walls: the old walls' spike runs (src/gen/walls.ts SPIKE_REC; src/render/wallSpikes.ts, Quality.wallSpikes) */
  spikes?: Float32Array;
  /** walls: the pieces crashes broke off in this chunk, once (src/gen/walls.ts; src/destruct/pieces.ts), and the chunk's
   *  walls collision as they are now (the physics' walls of part `key` replaced before the pieces fly) */
  fracture?: FracturePieces[];
  fractureWalls?: { key: number; meshes: { kind: number; v: Float32Array; i: Uint32Array; m?: Uint8Array }[] };
  /** the buildings as occluders for the occlusion worker (src/gen/occluders.ts; Quality.occlusion) */
  occ?: Int16Array;
}

// type codes (pipeline common.py BTYPE)
const T = { kiosk: 4, industrial: 5, church: 6, mosque: 7, shed: 12, roof: 13, construction: 14 } as const;
const NO_WINDOWS = new Set<number>([T.kiosk, T.industrial, T.shed, T.roof, T.construction]);
// roof:shape codes (common.py ROOF_SHAPE)
const RS = { flat: 1, gabled: 2, hipped: 3, pyramidal: 4, halfHipped: 7 } as const;
// roof:material codes (common.py ROOF_MATERIAL)
const RM = { metal: 1, concrete: 2, tile: 3 } as const;

const NO_WINDOW_U = 10000; // facade u offset the shader reads as "no windows"
/** whether a plain shell has no windows (its coarse type, common.py BTYPE) */
export const plainBlind = (type: number): boolean => NO_WINDOWS.has(type);
/** a plain shell's wall colour (`seed`: the building's) */
export function plainWallColour(p: DecodedPack, b: number, seed: number): RGB {
  const type = p.type[b], hgt = Math.max(p.h[b] / 10, 2.5), r1 = rand01(seed, 1);
  if ((p.flags[b] >> 6) & 1) return rgb565ToLinear(p.col[b]);
  if (type === T.kiosk) return CONTAINER[(r1 * CONTAINER.length) | 0];
  if (type === T.industrial) return INDUSTRIAL[(r1 * INDUSTRIAL.length) | 0];
  if (type === T.church || type === T.mosque) return WORSHIP[(r1 * WORSHIP.length) | 0];
  return hgt > 20 ? TALL[(r1 * TALL.length) | 0] : WALLS[(r1 * WALLS.length) | 0];
}

/** `skip`: buildings left out (hidden in the editor: src/gen/worldEdits.ts, which also makes the edited `p`) */
export function buildChunkMesh(p: DecodedPack, s: ChunkSlice, chunkCentre: [number, number], terrain: TerrainSampler, skip?: Set<number>): ChunkMesh | null {
  const t0 = performance.now();
  if (s.count === 0) return null;
  const q = p.quant;
  const [ox, oy] = chunkCentre;
  const oqx = Math.round(ox / q), oqy = Math.round(oy / q);

  // ---- pass 1: upper bounds for the buffers
  let nv = 0, ni = 0;
  for (let b = s.first; b < s.first + s.count; b++) {
    let tot = 0;
    const r0 = p.ringFirst[b];
    for (let r = r0; r < r0 + p.rings[b]; r++) {
      const n = p.ringLen[p.ringFirst[b] + (r - r0)];
      nv += 2 * (n + 1); ni += 6 * n; tot += n;
    }
    nv += Math.max(tot, 12); ni += Math.max(3 * (tot + 2 * p.rings[b]), 18);
  }
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 3);
  const idx = new Uint32Array(ni);
  let v = 0, ii = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  const vert = (x: number, y: number, z: number, u: number, w: number, c: RGB): number => {
    const o = v * 3;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z;
    uv[v * 2] = u; uv[v * 2 + 1] = w;
    col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    return v++;
  };
  // emit a roof triangle wound to face +Y
  const triUp = (a: number, b: number, c: number): void => {
    const ax = pos[a * 3], az = pos[a * 3 + 2];
    const cy = (pos[b * 3 + 2] - az) * (pos[c * 3] - ax) - (pos[b * 3] - ax) * (pos[c * 3 + 2] - az);
    if (cy >= 0) { idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; } else { idx[ii++] = a; idx[ii++] = c; idx[ii++] = b; }
  };
  // emit a vertical triangle wound to face away from (cx, cz)
  const triOut = (a: number, b: number, c: number, cx: number, cz: number): void => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const wx = pos[c * 3] - ax, wy = pos[c * 3 + 1] - ay, wz = pos[c * 3 + 2] - az;
    const nx = uy * wz - uz * wy, nz = ux * wy - uy * wx;
    const mx = (ax + pos[b * 3] + pos[c * 3]) / 3 - cx, mz = (az + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3 - cz;
    if (nx * mx + nz * mz >= 0) { idx[ii++] = a; idx[ii++] = b; idx[ii++] = c; } else { idx[ii++] = a; idx[ii++] = c; idx[ii++] = b; }
  };

  const ring = new Float64Array(2 * 1024);
  const flat: number[] = [];
  const holes: number[] = [];
  let built = 0;

  for (let b = s.first; b < s.first + s.count; b++) {
    if (skip?.has(b)) continue;
    const src = p.flags[b] & 3;
    const r0 = p.ringFirst[b], nr = p.rings[b];
    const v0 = p.ringVert[r0];
    const seed = src === 2
      ? locationSeed(oqx + p.verts[v0 * 2], oqy + p.verts[v0 * 2 + 1])
      : osmSeed(p.key[b], src);
    const type = p.type[b];
    const hgt = Math.max(p.h[b] / 10, 2.5);
    const minh = p.minh[b] / 10;
    const shapeTag = p.roof[b] & 15, roofMat = p.roof[b] >> 4;

    // outer ring -> local metres, counter-clockwise (x east, y north)
    const n0 = p.ringLen[r0];
    if (n0 < 3 || n0 > 1024) continue;
    let area2 = 0, sx = 0, sy = 0;
    for (let k = 0; k < n0; k++) {
      ring[2 * k] = ox + p.verts[(v0 + k) * 2] * q;
      ring[2 * k + 1] = oy + p.verts[(v0 + k) * 2 + 1] * q;
      sx += ring[2 * k]; sy += ring[2 * k + 1];
    }
    for (let k = 0; k < n0; k++) {
      const k2 = (k + 1) % n0;
      area2 += ring[2 * k] * ring[2 * k2 + 1] - ring[2 * k2] * ring[2 * k + 1];
    }
    if (area2 < 0) reverse(ring, n0);
    const area = Math.abs(area2) / 2;
    const cx = sx / n0, cy = sy / n0;

    // ground: centroid for the facade datum, lowest corner for the base so slopes never show a gap
    const g = terrain.heightAt(cx, cy);
    let gmin = g;
    for (let k = 0; k < n0; k++) gmin = Math.min(gmin, terrain.heightAt(ring[2 * k], ring[2 * k + 1]));
    const yt = g + Math.max(hgt, minh + 0.5);
    const yb = type === T.roof ? yt - 0.6 : minh > 0 ? g + minh : gmin - 0.6;

    // colours
    const r2 = rand01(seed, 2), wallC = plainWallColour(p, b, seed);
    const uOff = NO_WINDOWS.has(type) ? NO_WINDOW_U : 0;

    // walls: outer ring + courtyards (holes come in clockwise, so their walls face into the courtyard)
    for (let r = 0; r < nr; r++) {
      const n = p.ringLen[r0 + r];
      const rv = p.ringVert[r0 + r];
      let rx: Float64Array = ring;
      if (r > 0) {
        rx = new Float64Array(2 * n);
        for (let k = 0; k < n; k++) { rx[2 * k] = ox + p.verts[(rv + k) * 2] * q; rx[2 * k + 1] = oy + p.verts[(rv + k) * 2 + 1] * q; }
        // holes must be clockwise
        let a2 = 0;
        for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; a2 += rx[2 * k] * rx[2 * k2 + 1] - rx[2 * k2] * rx[2 * k + 1]; }
        if (a2 > 0) reverse(rx, n);
      }
      const w0 = v;
      let u = uOff;
      for (let k = 0; k <= n; k++) {
        const kk = k % n;
        if (k > 0) { const pk = k - 1; u += Math.hypot(rx[2 * kk] - rx[2 * pk], rx[2 * kk + 1] - rx[2 * pk + 1]); }
        vert(rx[2 * kk], yb, -rx[2 * kk + 1], u, yb - g, wallC);
        vert(rx[2 * kk], yt, -rx[2 * kk + 1], u, yt - g, wallC);
      }
      for (let k = 0; k < n; k++) {
        const b0 = w0 + 2 * k, t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
        idx[ii++] = b0; idx[ii++] = b1; idx[ii++] = t1;
        idx[ii++] = b0; idx[ii++] = t1; idx[ii++] = t0;
      }
    }

    // roof style
    const rect = n0 === 4 && nr === 1 && nearRect(ring);
    let style: 'flat' | 'hipped' | 'gabled' | 'pyramidal' = 'flat';
    if (rect && shapeTag !== RS.flat) {
      if (shapeTag === RS.gabled) style = 'gabled';
      else if (shapeTag === RS.hipped || shapeTag === RS.halfHipped) style = 'hipped';
      else if (shapeTag === RS.pyramidal) style = 'pyramidal';
      else if (shapeTag === 0 && hgt <= 7.5 && area >= 15 && area <= 400 && type !== T.industrial && type !== T.roof) {
        style = r2 < 0.62 ? 'hipped' : 'gabled';
      }
    }
    let roofC: RGB;
    if ((p.flags[b] >> 5) & 1) roofC = rgb565ToLinear(p.rcol[b]);
    else if (roofMat === RM.tile) roofC = TILE[(r2 * TILE.length) | 0];
    else if (style !== 'flat' || roofMat === RM.metal || type === T.kiosk || type === T.shed) roofC = METAL[(rand01(seed, 3) * METAL.length) | 0];
    else roofC = CONCRETE[(r2 * CONCRETE.length) | 0];

    if (style === 'flat') {
      flat.length = 0; holes.length = 0;
      const base = v;
      for (let k = 0; k < n0; k++) { flat.push(ring[2 * k], ring[2 * k + 1]); vert(ring[2 * k], yt, -ring[2 * k + 1], 0, yt - g, roofC); }
      for (let r = 1; r < nr; r++) {
        holes.push(flat.length / 2);
        const n = p.ringLen[r0 + r], rv = p.ringVert[r0 + r];
        for (let k = 0; k < n; k++) {
          const x = ox + p.verts[(rv + k) * 2] * q, y = oy + p.verts[(rv + k) * 2 + 1] * q;
          flat.push(x, y); vert(x, yt, -y, 0, yt - g, roofC);
        }
      }
      const tris = earcut(flat, holes.length ? holes : undefined);
      for (let t = 0; t < tris.length; t += 3) triUp(base + tris[t], base + tris[t + 1], base + tris[t + 2]);
    } else {
      pitchedRoof(style, ring, yt, g, roofC, wallC, cx, cy);
    }
    built++;
  }

  function pitchedRoof(style: 'hipped' | 'gabled' | 'pyramidal', rg: Float64Array, yt: number, g: number, roofC: RGB, wallC: RGB,
    cx: number, cy: number): void {
    const len = (a: number, b: number) => Math.hypot(rg[2 * b] - rg[2 * a], rg[2 * b + 1] - rg[2 * a + 1]);
    const o = len(0, 1) >= len(1, 2) ? 0 : 1;          // q0 -> q1 is a long side
    const qd = (k: number) => (k + o) % 4;
    const L = (len(qd(0), qd(1)) + len(qd(2), qd(3))) / 2;
    const W = (len(qd(1), qd(2)) + len(qd(3), qd(0))) / 2;
    let ux = rg[2 * qd(1)] - rg[2 * qd(0)], uy = rg[2 * qd(1) + 1] - rg[2 * qd(0) + 1];
    const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
    const rh = Math.min(Math.max(W * 0.21, 0.7), 2.2);   // ~12 deg: Accra's low-pitch metal sheet
    const qi: number[] = [];
    for (let k = 0; k < 4; k++) qi.push(vert(rg[2 * qd(k)], yt, -rg[2 * qd(k) + 1], 0, yt - g, roofC));
    if (style === 'pyramidal') {
      const apex = vert(cx, yt + rh * 1.15, -cy, 0, yt - g, roofC);
      for (let k = 0; k < 4; k++) triUp(qi[k], qi[(k + 1) % 4], apex);
      return;
    }
    if (style === 'hipped') {
      const rl = Math.max(0, L / 2 - W / 2);
      const ra = vert(cx - ux * rl, yt + rh, -(cy - uy * rl), 0, yt - g, roofC);
      const rb = vert(cx + ux * rl, yt + rh, -(cy + uy * rl), 0, yt - g, roofC);
      triUp(qi[0], qi[1], rb); triUp(qi[0], rb, ra);
      triUp(qi[1], qi[2], rb);
      triUp(qi[2], qi[3], ra); triUp(qi[2], ra, rb);
      triUp(qi[3], qi[0], ra);
      return;
    }
    // gabled: ridge across the full length, vertical gable triangles in the wall colour (no windows)
    const mid = (a: number, c: number): [number, number] => [(rg[2 * a] + rg[2 * c]) / 2, (rg[2 * a + 1] + rg[2 * c + 1]) / 2];
    const [ax, ay] = mid(qd(3), qd(0)), [bx, by] = mid(qd(1), qd(2));
    const ra = vert(ax, yt + rh, -ay, 0, yt - g, roofC);
    const rb = vert(bx, yt + rh, -by, 0, yt - g, roofC);
    triUp(qi[0], qi[1], rb); triUp(qi[0], rb, ra);
    triUp(qi[2], qi[3], ra); triUp(qi[2], ra, rb);
    const g1 = vert(rg[2 * qd(1)], yt, -rg[2 * qd(1) + 1], NO_WINDOW_U, -1, wallC);
    const g2 = vert(rg[2 * qd(2)], yt, -rg[2 * qd(2) + 1], NO_WINDOW_U, -1, wallC);
    const g3 = vert(bx, yt + rh, -by, NO_WINDOW_U, -1, wallC);
    triOut(g1, g2, g3, cx, -cy);
    const h1 = vert(rg[2 * qd(3)], yt, -rg[2 * qd(3) + 1], NO_WINDOW_U, -1, wallC);
    const h2 = vert(rg[2 * qd(0)], yt, -rg[2 * qd(0) + 1], NO_WINDOW_U, -1, wallC);
    const h3 = vert(ax, yt + rh, -ay, NO_WINDOW_U, -1, wallC);
    triOut(h1, h2, h3, cx, -cy);
  }

  if (v === 0) return null;
  const indices = v < 65536 ? new Uint16Array(idx.subarray(0, ii)) : idx.slice(0, ii);   // typed-array ctor = bulk copy
  return {
    ci: s.ci, cj: s.cj, buildings: built,
    positions: pos.slice(0, v * 3), uvs: uv.slice(0, v * 2), colors: col.slice(0, v * 3), indices,
    bounds: new Float32Array([minX, minY, minZ, maxX, maxY, maxZ]),
    genMs: performance.now() - t0,
  };
}

function reverse(a: Float64Array, n: number): void {
  for (let k = 0; k < n >> 1; k++) {
    const o = n - 1 - k;
    const tx = a[2 * k], ty = a[2 * k + 1];
    a[2 * k] = a[2 * o]; a[2 * k + 1] = a[2 * o + 1]; a[2 * o] = tx; a[2 * o + 1] = ty;
  }
}

function nearRect(rg: Float64Array): boolean {
  for (let k = 0; k < 4; k++) {
    const a = (k + 3) % 4, c = (k + 1) % 4;
    const ex = rg[2 * a] - rg[2 * k], ey = rg[2 * a + 1] - rg[2 * k + 1];
    const fx = rg[2 * c] - rg[2 * k], fy = rg[2 * c + 1] - rg[2 * k + 1];
    const cos = (ex * fx + ey * fy) / (Math.hypot(ex, ey) * Math.hypot(fx, fy) + 1e-9);
    if (Math.abs(cos) > 0.25) return false;
  }
  return true;
}
