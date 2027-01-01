// Chunk building geometry (runs in generation workers). M0 = the reference viewer's look on the new data:
// extruded walls with metre-space facade UVs (u along the wall, v above ground), flat earcut roofs (courtyards kept),
// hipped / gabled / pyramidal metal roofs on near-rectangular houses, tagged roof:shape and colours respected.
// Made in Rust (wasm/accra-gen/src/shells.rs); what the pack holds goes over and the mesh comes back.
// M5 replaces the roofs with the straight skeleton and the facades with LOD0 geometry and trim sheets.
import { rand01 } from '../core/hash';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import { PlainShells } from '../wasm/pkg/accra_gen.js';
import { kernelMemory } from './roadKernel';
import { editRows } from './solids';
import type { TerrainSampler } from './terrainSampler';
import type { ChunkBuildingEdits } from './worldEdits';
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
  /** the near mesh of Low and Medium: what stands on its fuel stations' forecourts (src/fuel/forecourt.ts) */
  things?: Float32Array;
  /** walls: the jersey barriers' concrete with each one's look (Quality.concrete; src/surface/material.ts) */
  conc?: ConcMesh;
  ci: number;
  cj: number;
  buildings: number;
  /** walls: their solid upright faces, for what stands behind them (src/gen/tops.ts uprightsOf) */
  uprights?: Float32Array;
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
  /** Low and Medium, a chunk with buildings open at the ground: how many of the indices, the first ones, are their blocks
   *  (src/gen/opens.ts; Quality.openNear) */
  head?: number;
  /** ... and its near mesh: each corner's building's box (steps of 2 m: west, north, east, south in the scene's axes); its
   *  colours have a fourth byte, 0 on the closed blocks and 255 on the open forms (less on a face laid on another: shells.rs LAYER) */
  around?: Int16Array;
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

/** a chunk's buildings that are open at the ground, for its shells (Quality.openNear) */
export interface OpenShells {
  /** src/gen/opens.gen.ts OPENS: five numbers a building */
  rows: Float64Array;
  /** pack indices of the footprints under a fuel station's canopy */
  under: ReadonlySet<number> | undefined;
  edits: ChunkBuildingEdits | null;
  /** the near mesh instead of the chunk's own: the solids' file, its triangles' colours, the stations' rows */
  /** written here: the buildings (pack indices) whose blocks come first */
  heads?: Set<number>;
  near?: { file: Uint8Array | null; paint: Uint16Array | null; stations: Float64Array | null };
}

const NO8 = new Uint8Array(0), NO16 = new Uint16Array(0), NO64 = new Float64Array(0);
let kernel: PlainShells | null = null;
function shells(): PlainShells {
  if (kernel) return kernel;
  // (the lists in the order shells.rs Colours names them; a tagged colour's levels, 32 of red and blue, 64 of green)
  const lists = [CONTAINER, INDUSTRIAL, WORSHIP, TALL, WALLS, TILE, METAL, CONCRETE], lut = new Uint8Array(96);
  for (let k = 0; k < 32; k++) lut[k] = rgb565ToLinear(k << 11)[0];
  for (let k = 0; k < 64; k++) lut[32 + k] = rgb565ToLinear(k << 5)[1];
  return (kernel = new PlainShells(Uint8Array.from(lists.flat(2)), Uint8Array.from(lists, (l) => l.length), lut));
}

/** `skip`: buildings left out (hidden in the editor: src/gen/worldEdits.ts, which also makes the edited `p`) */
export function buildChunkMesh(p: DecodedPack | null, s: Pick<ChunkSlice, 'ci' | 'cj' | 'first' | 'count'>, chunkCentre: [number, number], terrain: TerrainSampler, skip?: ReadonlySet<number>, opens?: OpenShells | null): ChunkMesh | null {
  const t0 = performance.now(), near = opens?.near;
  if (s.count === 0 && !near?.stations) return null;
  const K = shells();
  K.begin(chunkCentre[0], chunkCentre[1], !!near);
  if (p && s.count) {
    const a = s.first, b = a + s.count, r0 = p.ringFirst[a], r1 = b < p.rings.length ? p.ringFirst[b] : p.ringLen.length;
    const v0 = p.ringVert[r0], v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
    // (shells.rs: 1 left out, 2 under a canopy, 4 and 8 the walls' and the roof's colour are the editor's)
    const mark = new Uint8Array(s.count), put = (k: number, v: number) => { if (k >= a && k < b) mark[k - a] |= v; };
    if (skip) for (const k of skip) put(k, 1);
    if (opens?.under) for (const k of opens.under) put(k, 2);
    if (opens?.edits) for (const [k, e] of opens.edits.raw) put(k, (e.wallColour || e.wallMat ? 4 : 0) | (e.roofColour || e.roofMat ? 8 : 0));
    const ok = K.buildings(terrain.k, p.quant, p.type.subarray(a, b), p.h.subarray(a, b), p.minh.subarray(a, b), p.rings.subarray(a, b), p.ringLen.subarray(r0, r1), p.verts.subarray(v0 * 2, v1 * 2),
      p.flags.subarray(a, b), p.key.subarray(a, b), p.roof.subarray(a, b), p.col.subarray(a, b), p.rcol.subarray(a, b), mark,
      opens?.rows ?? NO64, opens ? editRows(opens.edits, a) : NO64, near?.file ?? NO8, near?.paint ?? NO16);
    if (ok < 0) console.warn(`solids ${s.ci}_${s.cj}: a file that is not one`);
  }
  if (near?.stations) K.stations(terrain.k, near.stations);
  if (opens && !near) opens.heads = new Set(Array.from(K.heads(), (k) => k + s.first));
  const at = K.finish(), M = kernelMemory(), [pa, pn, ua, un, ca, cn, ia, n, short, head, built, ra, rn] = new Uint32Array(M, at, 13);
  if (!pn) return null;
  const mesh: ChunkMesh = {
    ci: s.ci, cj: s.cj, buildings: built,
    positions: new Float32Array(M, pa, pn).slice(), uvs: new Float32Array(M, ua, un).slice(), colors: new Uint8Array(M, ca, cn).slice(),
    indices: short ? new Uint16Array(M, ia, n).slice() : new Uint32Array(M, ia, n).slice(),
    bounds: K.bounds(), genMs: 0,
  };
  if (near) mesh.around = new Int16Array(M, ra, rn).slice();
  else if (head) mesh.head = head;
  mesh.genMs = performance.now() - t0;
  return mesh;
}
