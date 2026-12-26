// Buildings placed in the editor (Clay's Place Building, its categories), built by the game's own generators like
// any building of the packs (runs in the generation workers): the block's placed buildings become a small pack of
// their own (a footprint each: a rectangle, turned, or the outline it was reshaped to), the M5 kernel (or the plain shells on Low and Medium) builds
// them, and their mesh is merged into the block's, so they cost no draw of their own. Saved in world.json
// `blocks["ci,cj"].placed` (src/data/worldEdits.ts BuildingPlace).
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { BuildingPlace } from '../data/worldEdits';
import type { HeroSpec, ProceduralOverride } from '../hero/types';
import type { ChunkMesh } from './buildings';
import { concreteFar } from './buildingConcrete';
import { CTX, TYP } from './typology';

// roof:shape and roof:material codes of the pack (pipeline common.py), the M0 shells' building types (common.py BTYPE)
const ROOF_SHAPE: Record<string, number> = { flat: 1, gable: 2, hip: 3, skillion: 1 };
const ROOF_MAT: Record<string, number> = { sheet: 1, concrete: 2, tile: 3 };
const BTYPE: Partial<Record<number, number>> = { [TYP.kiosk]: 4, [TYP.warehouse]: 5, [TYP.church]: 6, [TYP.mosque]: 7, [TYP.shed]: 12 };

function hex565(hex: string): number {
  const v = parseInt(hex.slice(1), 16);
  return (((v >> 19) & 31) << 11) | (((v >> 10) & 63) << 5) | ((v >> 3) & 31);
}

/** a stable 32-bit key from a placed building's id: its look (the seed) stays when it moves */
function keyOf(id: string): number {
  let h = 2166136261;
  for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619);
  return h >>> 0;
}

/** the height (m) a placed building's floors make */
export const placedHeight = (b: BuildingPlace): number => 3.2 + (Math.max(1, b.floors) - 1) * (b.floorH ?? 3.1) + 0.25;

/** the four corners of a placed building's footprint (local metres, counter-clockwise) */
export function placedCorners(b: BuildingPlace): [number, number][] {
  const c = Math.cos(b.turn), s = Math.sin(b.turn), hw = b.w / 2, hd = b.d / 2;
  return ([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]] as [number, number][]).map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c]);
}

/** a placed building's footprint as it stands (local metres): its rings, the outer counter-clockwise first, then any
 *  courtyards clockwise; its reshaped outline (BuildingPlace.shape, src/editor/modules/buildingShape.tsx), else its
 *  rectangle */
export function placedRings(b: BuildingPlace): [number, number][][] {
  const sh = b.shape;
  if (!sh?.length || sh[0].length < 6) return [placedCorners(b)];
  const c = Math.cos(b.turn), s = Math.sin(b.turn);
  return sh.map((r) => {
    const out: [number, number][] = [];
    for (let k = 0; k + 1 < r.length; k += 2) out.push([b.x + r[k] * c - r[k + 1] * s, b.y + r[k] * s + r[k + 1] * c]);
    return out;
  });
}

/** the block's placed buildings as a pack of their own, and their authored settings for the M5 kernel */
export function placedPack(list: BuildingPlace[], ci: number, cj: number, centre: [number, number], quant: number): { pack: DecodedPack; slice: ChunkSlice; overrides: Map<number, HeroSpec> } {
  const bs = list.filter((b) => !b.hidden && !b.model);
  const n = bs.length;
  const u8 = () => new Uint8Array(n), u16 = () => new Uint16Array(n);
  // (each one's rings: a rectangle's four corners, or its reshaped outline and courtyards)
  const rs = bs.map(placedRings);
  const nr = rs.reduce((a, r) => a + r.length, 0), nv = rs.reduce((a, r) => a + r.reduce((x, q) => x + q.length, 0), 0);
  const p: DecodedPack = {
    pi: 0, pj: 0, chunks: [], key: new Uint32Array(n), flags: u8(), type: u8(), h: u16(), minh: u16(), levels: u8(), roof: u8(), mat: u8(),
    rcol: u16(), col: u16(), typ: u8(), fl: u8(), front: u8(), pal: u8(), rdd: u8(), ctx: u8(), party: u16(),
    rings: u8(), ringFirst: new Uint32Array(n), ringLen: new Uint16Array(nr), ringVert: new Uint32Array(nr),
    verts: new Int32Array(nv * 2), quant, bytes: 0, roads: null,
  };
  const overrides = new Map<number, HeroSpec>();
  let ri = 0, vi = 0;
  bs.forEach((b, i) => {
    p.key[i] = keyOf(b.id);
    p.flags[i] = (b.wallColour ? 1 << 6 : 0) | (b.roofColour ? 1 << 5 : 0);
    p.type[i] = BTYPE[b.typ] ?? 0;
    p.h[i] = Math.round(placedHeight(b) * 10);
    p.levels[i] = Math.min(255, Math.max(1, b.floors));
    p.roof[i] = ((b.roofMat ? ROOF_MAT[b.roofMat] ?? 0 : 0) << 4) | (b.roof ? ROOF_SHAPE[b.roof] ?? 0 : 0);
    if (b.wallColour) p.col[i] = hex565(b.wallColour);
    if (b.roofColour) p.rcol[i] = hex565(b.roofColour);
    p.typ![i] = b.typ;
    p.ctx![i] = b.ctx ?? CTX.planned;
    p.pal![i] = p.key[i] & 0xff;
    p.front![i] = 0;
    p.rdd![i] = 255;
    p.rings[i] = rs[i].length;
    p.ringFirst[i] = ri;
    for (const ring of rs[i]) {
      p.ringLen[ri] = ring.length; p.ringVert[ri] = vi; ri++;
      for (const [x, y] of ring) {
        p.verts[vi * 2] = Math.round((x - centre[0]) / quant);
        p.verts[vi * 2 + 1] = Math.round((y - centre[1]) / quant);
        vi++;
      }
    }
    const pr: ProceduralOverride = {};
    if (b.roof) pr.roof = b.roof as ProceduralOverride['roof'];
    if (b.roofMat === 'thatch') { pr.roofKind = 'thatch'; if (b.roofAge !== undefined) pr.roofAge = b.roofAge; }
    else if (b.roofMat) pr.roofMat = b.roofMat as ProceduralOverride['roofMat'];
    if (b.roofColour) pr.roofColour = b.roofColour as ProceduralOverride['roofColour'];
    if (b.wallColour) pr.wall = b.wallColour as ProceduralOverride['wall'];
    if (b.wallMat) pr.wallMat = b.wallMat as ProceduralOverride['wallMat'];
    if (b.surfaceLook || b.wallMat === 'concrete') { pr.surfaceLook = b.surfaceLook; pr.concId = b.id; }
    // (concrete walls have the concrete's own colour)
    if (b.wallMat === 'concrete') pr.wall = concreteFar(b.surfaceLook, b.id);
    overrides.set(i, { id: b.id, floors: Math.max(1, b.floors), floorH: b.floorH, groundH: 3.2, procedural: pr, skin: [] });
  });
  const none = { first: 0, count: 0 };
  const slice: ChunkSlice = { ci, cj, first: 0, count: n, surf: none, line: none, bridge: none, furn: none, cable: none };
  return { pack: p, slice, overrides };
}

/** two chunk meshes as one (the block's and its placed buildings'): one draw */
export function mergeMeshes(a: ChunkMesh | null, b: ChunkMesh | null): ChunkMesh | null {
  if (!a || !b) return a ?? b;
  const na = a.positions.length / 3, nv = na + b.positions.length / 3;
  const cat = <T extends Float32Array | Uint8Array>(x: T, y: T, C: new (n: number) => T): T => { const o = new C(x.length + y.length); o.set(x); o.set(y, x.length); return o; };
  const idx = nv < 65536 ? new Uint16Array(a.indices.length + b.indices.length) : new Uint32Array(a.indices.length + b.indices.length);
  idx.set(a.indices);
  for (let k = 0; k < b.indices.length; k++) idx[a.indices.length + k] = b.indices[k] + na;
  const ab = a.bounds, bb = b.bounds;
  return {
    ci: a.ci, cj: a.cj, buildings: a.buildings + b.buildings,
    positions: cat(a.positions, b.positions, Float32Array), uvs: cat(a.uvs, b.uvs, Float32Array), colors: cat(a.colors, b.colors, Uint8Array),
    styles: a.styles && b.styles ? cat(a.styles, b.styles, Uint8Array) : a.styles, walls: a.walls && b.walls ? cat(a.walls, b.walls, Uint8Array) : a.walls,
    // (the openings' tags and records, Quality.openings: b's records follow a's, its tags made with their base; a mesh
    // without them gets tags that say none)
    ...(a.opens || b.opens ? { opens: cat(a.opens ?? new Uint8Array(na * 4), b.opens ?? new Uint8Array(nv * 4 - na * 4), Uint8Array),
      openRec: cat(a.openRec ?? new Uint8Array(0), b.openRec ?? new Uint8Array(0), Uint8Array) } : {}),
    indices: idx,
    // (a's indices come first, so its open buildings' blocks still do: src/gen/opens.ts)
    ...(a.head ? { head: a.head } : {}),
    bounds: new Float32Array([Math.min(ab[0], bb[0]), Math.min(ab[1], bb[1]), Math.min(ab[2], bb[2]), Math.max(ab[3], bb[3]), Math.max(ab[4], bb[4]), Math.max(ab[5], bb[5])]),
    genMs: a.genMs + b.genMs,
  };
}
