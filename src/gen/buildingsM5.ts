// M5 building shells (runs in generation workers): decides roof style, pitch, colours and heights per building from the
// pack data and hands the geometry to the Rust kernel (wasm/accra-gen: straight skeleton roofs, eaves, parapets).
// Output attributes: position, uv, colour and a 4-byte style [surface class, building type, floors, seed] the shaders read.
import init, { BuildingMesher } from '../wasm/pkg/accra_gen.js';
import wasmUrl from '../wasm/pkg/accra_gen_bg.wasm?url';
import { osmSeed, locationSeed } from '../core/hash';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import { plainBlind, plainWallColour, type ChunkMesh, type StrawMesh } from './buildings';
import type { TerrainSampler } from './terrainSampler';
import { rgb565ToLinear, type RGB } from './palettes';
import { CLS, CTX, PF, RK, RK_CLS, RK_TILED, ST, TYP, planParapetParts, planRoof, planRoofKind, planRoofParts, planSecret, planWall, roofColour, roofKindByte, roofKindColour, secretKind, specOf, THATCH_EAVE, thatchColour, thatchPitch, wallColour, type RoofKind, type RoofParts, type RoofPlan, type SecretPlan } from './typology';
import { rand01 } from '../core/hash';
import type { ChunkBuildingEdits } from './worldEdits';
import type { HeroSpec, ProceduralOverride } from '../hero/types';
import type { BuildingEdit } from '../data/worldEdits';
import { OPEN_MAX, OPEN_W, facadeBays, newOpenings, planOpenings, writeConcrete, writeRecord, writeShop } from './openings';
import { BC, buildingConcrete } from './buildingConcrete';
import { LOOK_BYTES, concreteOf, packConcrete } from '../surface/look';
import { balconyCuts, balconyCutsOn, balconyDoors, balconyDoorsFor } from './balconies';

const PARAMS = 12;
const BYTES = 12;

/** Coarse M0 type codes (common.py BTYPE) -> M5 types, for packs built before the typology stage. */
const LEGACY: Record<number, number> = {
  0: TYP.unknown, 1: TYP.compound, 2: TYP.block, 3: TYP.mixed, 4: TYP.kiosk, 5: TYP.warehouse, 6: TYP.church, 7: TYP.mosque, 8: TYP.school,
  9: TYP.hospital, 10: TYP.hotel, 11: TYP.civic, 12: TYP.shed, 13: TYP.carport, 14: TYP.construction, 15: TYP.stadium, 16: TYP.transport,
  17: TYP.midrise, 18: TYP.retail, 19: TYP.mixed,
};

let kernel: BuildingMesher | null = null;
/** Quality.roofKit (set by the generation worker at init): pitched roofs get a kind and an age (typology.ts RK) */
let roofKit = false;
export function setRoofKit(on: boolean): void { roofKit = on; }
/** Quality.secretRoofs (set by the generation worker at init): the share of the planner's secret roofs built (0 none) */
let secretScale = 0;
export function setSecretRoofs(v: number): void { secretScale = v; }
/** Quality.openings (set by the generation worker at init): each building's openings record and the kernel's tags for
 *  the facade shader (src/gen/openings.ts) */
let openings = false, openDebug = false;
/** `debug` (?opendbg=1): each chunk mesh also carries its doors' spots for the look tools (tools/looks/openings.mjs) */
export function setOpenings(on: boolean, debug = false): void { openings = on; openDebug = on && debug; }
/** the doors' spots while a chunk is built (debug): x, y on the wall, its outward normal, the kind, the building */
const openDoors: number[] = [];
const openTmp = newOpenings();
const openRing = new Float64Array(2 * 1024);
const secretTmp: SecretPlan = { style: 0, parapet: 0, pitch: 0, tankDeck: 0 };
const kindTmp: RoofKind = { kind: 0, age: 0, colour: [0, 0, 0] };
const partsTmp: RoofParts = { flags: 0, fascia: [0, 0, 0] };

/** the kernel, made if there is none yet (Low and Medium, for the houses with thatch: plainThatch.ts) */
export async function needBuildingKernel(): Promise<void> { if (!kernel) await initBuildingKernel(); }
export async function initBuildingKernel(): Promise<void> {
  await init({ module_or_path: wasmUrl });
  kernel = new BuildingMesher();
}

/** Everything the shell and the LOD0 detail need to know about one building; filled by `planBuilding` (reused to avoid garbage). */
export interface BuildingPlan {
  seed: number; typed: boolean; typ: number; ctx: number; pal: number;
  hgt: number; minh: number; n0: number; v0: number;
  cx: number; cy: number; area: number; g: number; gmin: number;
  roof: RoofPlan; pitched: boolean;
  yEave: number; yBase: number;
  wallCls: number; wallC: RGB; roofC: RGB;
  /** the roof's kind and age for the kernel (typology.ts roofKindByte; 0 none) */
  roofK: number;
  /** what of it is concrete with a look of its own (src/gen/buildingConcrete.ts BC; 0 none) and the look's bytes */
  conc: number; concLook: Uint8Array;
}

export function newPlan(): BuildingPlan {
  return { seed: 0, typed: false, typ: 0, ctx: 0, pal: 0, hgt: 0, minh: 0, n0: 0, v0: 0, cx: 0, cy: 0, area: 0, g: 0, gmin: 0,
    roof: null as unknown as RoofPlan, pitched: false, yEave: 0, yBase: 0, wallCls: 0, wallC: [0, 0, 0], roofC: [0, 0, 0], roofK: 0, conc: 0, concLook: new Uint8Array(LOOK_BYTES) };
}

/** Roof style, colours, heights and ground for building `b` of a pack (the chunk centre is (ox, oy)). */
export function planBuilding(o: BuildingPlan, p: DecodedPack, b: number, ox: number, oy: number, terrain: TerrainSampler): BuildingPlan {
  const q = p.quant;
  const oqx = Math.round(ox / q), oqy = Math.round(oy / q);
  const src = p.flags[b] & 3;
  const r0 = p.ringFirst[b];
  const v0 = p.ringVert[r0];
  const n0 = p.ringLen[r0];
  const seed = src === 2 ? locationSeed(oqx + p.verts[v0 * 2], oqy + p.verts[v0 * 2 + 1]) : osmSeed(p.key[b], src);
  const typed = !!p.typ;
  const typ = typed ? p.typ![b] : LEGACY[p.type[b]] ?? TYP.unknown;
  const ctx = typed ? p.ctx![b] : CTX.planned;
  const pal = typed ? p.pal![b] : (seed & 15) | (((seed >> 4) % 12) << 4);
  const hgt = Math.max(p.h[b] / 10, 2.5);
  const minh = p.minh[b] / 10;
  const shapeTag = p.roof[b] & 15, roofMat = p.roof[b] >> 4;

  // ground: centroid for the facade datum, lowest corner for the base so slopes never show a gap
  let sx = 0, sy = 0, area2 = 0;
  for (let k = 0; k < n0; k++) {
    const x = ox + p.verts[(v0 + k) * 2] * q, y = oy + p.verts[(v0 + k) * 2 + 1] * q;
    sx += x; sy += y;
    const k2 = (k + 1) % n0;
    area2 += x * (oy + p.verts[(v0 + k2) * 2 + 1] * q) - (ox + p.verts[(v0 + k2) * 2] * q) * y;
  }
  const cx = sx / n0, cy = sy / n0, area = Math.abs(area2) / 2;
  const g = terrain.heightAt(cx, cy);
  let gmin = g;
  for (let k = 0; k < n0; k++) gmin = Math.min(gmin, terrain.heightAt(ox + p.verts[(v0 + k) * 2] * q, oy + p.verts[(v0 + k) * 2 + 1] * q));

  const plan = planRoof(typ, ctx, shapeTag, roofMat, hgt, area, seed);
  // (a secret roof: the sheet hidden behind its parapet, Quality.secretRoofs; it takes a sheet kind, so roofKit too)
  if (roofKit && planSecret(secretTmp, typ, ctx, shapeTag, roofMat, area, hgt, seed, secretScale)) {
    plan.style = secretTmp.style; plan.parapet = secretTmp.parapet; plan.pitch = secretTmp.pitch; plan.tankDeck = secretTmp.tankDeck;
    plan.overhang = 0; plan.maxRise = 0; plan.roofCls = CLS.sheet;
  }
  let roofK = 0;
  if (roofKit && plan.style !== ST.flat && plan.roofCls !== CLS.concrete) {
    planRoofKind(kindTmp, typ, ctx, roofMat, plan.style === ST.skillion, seed, area, hgt);
    if (plan.style >= ST.secret) {
      const k = secretKind(kindTmp.kind, typ, ctx, area, hgt, seed);
      if (k !== kindTmp.kind) { kindTmp.kind = k; kindTmp.colour = roofKindColour(k, rand01(seed, 53)); }
    }
    roofK = roofKindByte(kindTmp);
    const wasTile = plan.roofCls === CLS.tile, tiled = RK_TILED(kindTmp.kind);
    plan.roofCls = RK_CLS[kindTmp.kind];
    if (tiled && !wasTile) {
      plan.pitch = Math.max(plan.pitch, 0.4) + rand01(seed, 54) * 0.1;
      plan.overhang = 0.4 + rand01(seed, 55) * 0.15;
    }
  }
  const pitched = plan.style === ST.hip || plan.style === ST.gable || plan.style === ST.skillion;
  const yEave = typ === TYP.carport ? g + hgt : pitched ? g + Math.max(hgt - 0.8, 2.4) : g + hgt - 0.25;
  const yTopMin = Math.max(yEave, g + minh + 0.5);
  const yBase = typ === TYP.carport ? yTopMin - 0.5 : minh > 0 ? g + minh : gmin - 0.6;

  // colours: tagged colours win, otherwise the type's palette at the neighbour-aware index
  const spec = specOf(typ);
  o.seed = seed; o.typed = typed; o.typ = typ; o.ctx = ctx; o.pal = pal; o.hgt = hgt; o.minh = minh; o.n0 = n0; o.v0 = v0;
  o.cx = cx; o.cy = cy; o.area = area; o.g = g; o.gmin = gmin; o.roof = plan; o.pitched = pitched; o.yEave = yEave; o.yBase = yBase;
  o.wallCls = planWall(typ, ctx, seed);
  o.wallC = (p.flags[b] >> 6) & 1 ? rgb565ToLinear(p.col[b]) : wallColour(spec, ctx, pal & 15);
  o.roofC = (p.flags[b] >> 5) & 1 ? rgb565ToLinear(p.rcol[b]) : roofK ? kindTmp.colour : roofColour(plan.roofCls, ctx, pal >> 4);
  o.roofK = roofK;
  o.conc = 0;
  return o;
}

const srgbToLinearByte = (v: number) => Math.round(Math.pow(v / 255, 2.2) * 255);
function hexLinear(hex: string): RGB {
  const v = parseInt(hex.slice(1), 16);
  return [srgbToLinearByte((v >> 16) & 255), srgbToLinearByte((v >> 8) & 255), srgbToLinearByte(v & 255)];
}

/** whether a building's settings give it a thatch roof: picked, and not with a shape or a material that takes none */
export const wantsThatch = (ov?: ProceduralOverride): boolean =>
  ov?.roofKind === 'thatch' && ov.roof !== 'flat' && ov.roof !== 'secret' && ov.roof !== 'secretGable' && ov.roofMat !== 'concrete';

/** Authored settings on a procedurally built building (HeroSpec.procedural): roof shape, pitch, colours, height. `p`, `b`:
 *  the building's outline as it stands. */
function applyOverride(bp: BuildingPlan, spec: HeroSpec, p: DecodedPack, b: number): void {
  const ov = spec.procedural!;
  const plan = { ...bp.roof };
  if (ov.roof) plan.style = ST[ov.roof];
  if (ov.roofMat) plan.roofCls = CLS[ov.roofMat];
  // (thatch asked for on a roof the generator made flat, or hid behind a parapet: thatch has to stand steep, so a hip. A
  // shape or a material picked with it stands: a flat, secret or concrete roof takes none)
  const thatch = roofKit && wantsThatch(ov);
  if (thatch) {
    if (plan.style === ST.flat || plan.style >= ST.secret) plan.style = ST.hip;
    plan.roofCls = RK_CLS[RK.thatch];
  }
  // (a secret roof is sheet, whatever the material says)
  const secret = plan.style >= ST.secret;
  if (secret) plan.roofCls = CLS.sheet;
  // (a roof material set in the editor keeps the generated kind where it is of that material, else the commonest one)
  if (bp.roofK && (ov.roof === 'flat' || ov.roofMat === 'concrete')) bp.roofK = 0;
  else if (bp.roofK && ov.roofMat) {
    const k = bp.roofK & 15, tiled = RK_TILED(k);
    if (ov.roofMat === 'tile' && !tiled) bp.roofK = (bp.roofK & 0xf0) | RK.clay;
    if (ov.roofMat === 'sheet' && tiled) bp.roofK = (bp.roofK & 0xf0) | RK.ibr;
  }
  // (the editor's surface and age, Quality.roofKit: a roof made pitched there gets a kind of its own first)
  if (roofKit && plan.style !== ST.flat && plan.roofCls !== CLS.concrete) {
    if (!bp.roofK) { planRoofKind(kindTmp, bp.typ, bp.ctx, 0, plan.style === ST.skillion, bp.seed, bp.area, bp.hgt); bp.roofK = roofKindByte(kindTmp); if (!ov.roofColour) bp.roofC = kindTmp.colour; }
    let k = ov.roofKind ? RK[ov.roofKind] : bp.roofK & 15;
    if (secret && (RK_TILED(k) || k === RK.thatch)) k = secretKind(k, bp.typ, bp.ctx, bp.area, bp.hgt, bp.seed);
    // (thatch with no age picked is a few rains old, each house its own: grey right through only when asked for)
    const own = (bp.roofK >> 4) / 15, age = ov.roofAge ?? (thatch ? 0.08 + 0.42 * own : own);
    if (ov.roofKind && k !== (bp.roofK & 15) && !ov.roofColour) bp.roofC = roofKindColour(k, rand01(bp.seed, 53));
    bp.roofK = k | (Math.round(Math.min(1, Math.max(0, age)) * 15) << 4);
    plan.roofCls = RK_CLS[k];
  }
  if (ov.roof) {
    // (a secret roof the generator chose keeps its own pitch and parapet; its tanks' deck too, from bp.roof)
    const was = bp.roof.style >= ST.secret;
    plan.pitch = ov.pitch ?? (secret ? (was ? bp.roof.pitch : 0.16) : plan.roofCls === CLS.tile ? 0.5 : 0.27);
    plan.parapet = ov.roof === 'flat' ? 0.9 : secret ? (was ? bp.roof.parapet : 1.2) : 0;
    plan.overhang = ov.roof === 'flat' || secret ? 0 : ov.overhang ?? (plan.roofCls === CLS.tile ? 0.55 : 0.4);
    plan.maxRise = 0;
  }
  if (thatch) {
    // steep, with a deep eave (src/gen/typology.ts), whatever the roof was; the straw its age's colour
    plan.pitch = ov.pitch ?? thatchPitch(shortSide(p, b, p.quant)); plan.overhang = ov.overhang ?? THATCH_EAVE;
    plan.parapet = 0; plan.maxRise = 0; plan.tankDeck = 0;
    bp.roofC = thatchColour((bp.roofK >> 4) / 15, rand01(bp.seed, 53));
  }
  // (the parapet's height and the tanks' open deck, on the roofs that have them)
  if (ov.parapet !== undefined && (plan.style === ST.flat || secret)) plan.parapet = ov.parapet;
  if (ov.tankDeck !== undefined && secret) plan.tankDeck = ov.tankDeck ? 3 : 0;
  bp.roof = plan;
  bp.pitched = plan.style === ST.hip || plan.style === ST.gable || plan.style === ST.skillion;
  // (floors 0: the editor changed only the roof or the walls, and the data's height stands: src/gen/worldEdits.ts)
  // (a plinth raises the authored walls, src/gen/hero/build.ts, so the roof over them goes up with it)
  if (spec.floors > 0) bp.hgt = (spec.plinth ?? 0) + (spec.groundH ?? 3.2) + (spec.floors - 1) * (spec.floorH ?? 3.1) + (bp.pitched ? 0.8 : 0.25);
  bp.yEave = bp.pitched ? bp.g + Math.max(bp.hgt - 0.8, 2.4) : bp.g + bp.hgt - 0.25;
  if (ov.wall) bp.wallC = hexLinear(ov.wall);
  if (ov.roofColour) bp.roofC = hexLinear(ov.roofColour);
  // (concrete walls are the render's class to the kernel and the shader, its record saying what they are: CLS.concrete is
  // a flat roof's)
  if (ov.wallMat) bp.wallCls = ov.wallMat === 'render' || ov.wallMat === 'concrete' ? CLS.wall : CLS[ov.wallMat];
  if (ov.wallMat === 'concrete' || ov.surfaceLook) {
    bp.conc = (ov.wallMat === 'concrete' ? BC.walls : 0) | BC.roof;
    packConcrete(concreteOf(ov.surfaceLook, buildingConcrete(ov.concId ?? spec.id)), bp.concLook);
  }
  // the authored skin draws the walls (src/gen/hero): the kernel's walls shrink to nothing under its roof
  if (ov.roofOnly) bp.yBase = bp.yEave - 0.02;
  // a footprint the data calls a roof on posts (OSM building:part=roof) that the street shows is a building: its
  // walls go down to the ground, not 0.5 m under the eaves
  else if (bp.typ === TYP.carport) bp.yBase = bp.minh > 0 ? bp.g + bp.minh : bp.gmin - 0.6;
}

/**
 * A building planned as the editor left it: from its data (`p`, the edited copy of the pack: its height, roof and
 * colours) and its outline there (its seed, area and roof plan: reshaping or moving it keeps its look), then stood on
 * the ground where its outline now is (`edits.geo`: moved, the ground shifted with its centre; reshaped, the base on its
 * new corners' lowest ground), then its settings (`ovs`, applyOverride). The shells, the tank decks and the detail
 * (src/gen/buildingDetail.ts) all plan with it, so they agree.
 */
export function planEdited(bp: BuildingPlan, p: DecodedPack, b: number, ox: number, oy: number, terrain: TerrainSampler, ovs?: HeroSpec,
  edits?: Pick<ChunkBuildingEdits, 'moved' | 'shaped' | 'geo'> | null): BuildingPlan {
  planBuilding(bp, p, b, ox, oy, terrain);
  const geo = edits?.geo;
  if (geo && edits.shaped.has(b)) groundOn(bp, geo, b, ox, oy, terrain);
  else {
    const mv = edits?.moved.get(b);
    if (mv) {
      const dg = terrain.heightAt(mv.cx + mv.dx, mv.cy + mv.dy) - bp.g;
      bp.g += dg; bp.gmin += dg; bp.yEave += dg; bp.yBase += dg; bp.cx += mv.dx; bp.cy += mv.dy;
    }
  }
  if (ovs) applyOverride(bp, ovs, geo ?? p, b);
  return bp;
}

/** a reshaped building stood on its outline as it now stands in `geo`: planBuilding's ground rules on the new corners
 *  (the facade datum at their middle, the base under the lowest of them) */
function groundOn(bp: BuildingPlan, geo: DecodedPack, b: number, ox: number, oy: number, terrain: TerrainSampler): void {
  const q = geo.quant, r0 = geo.ringFirst[b], v0 = geo.ringVert[r0], n = geo.ringLen[r0];
  let sx = 0, sy = 0, gmin = Infinity;
  for (let k = 0; k < n; k++) {
    const x = ox + geo.verts[(v0 + k) * 2] * q, y = oy + geo.verts[(v0 + k) * 2 + 1] * q;
    sx += x; sy += y; gmin = Math.min(gmin, terrain.heightAt(x, y));
  }
  const cx = sx / n, cy = sy / n, g = terrain.heightAt(cx, cy), dg = g - bp.g;
  gmin = Math.min(gmin, g);
  const onLowest = bp.typ !== TYP.carport && !(bp.minh > 0);
  bp.yBase = onLowest ? gmin - 0.6 : bp.yBase + dg;
  bp.g = g; bp.gmin = gmin; bp.yEave += dg; bp.cx = cx; bp.cy = cy;
}
/** One building's input for the kernel as `bp` plans it (wasm lib.rs BuildingMesher::add): PARAMS floats and BYTES
 *  bytes at slot `i`. */
function writeInput(bp: BuildingPlan, p: DecodedPack, b: number, params: Float32Array, bytes: Uint8Array, i: number, floors: number): void {
  const plan = bp.roof, wallC = bp.wallC, roofC = bp.roofC;
  const o = i * PARAMS;
  // (a secret roof's rise comes from its parapet: the maxRise slot carries its open deck for the tanks, wasm lib.rs)
  params[o] = plan.style; params[o + 1] = plan.pitch; params[o + 2] = plan.overhang; params[o + 3] = plan.style >= ST.secret ? plan.tankDeck : plan.maxRise;
  params[o + 4] = bp.yBase; params[o + 5] = bp.yEave; params[o + 6] = bp.g; params[o + 7] = plan.parapet; params[o + 8] = (bp.seed & 255) * 0.37;
  params[o + 9] = bp.typed ? p.front![b] : 255; params[o + 10] = bp.typed ? p.party![b] : 0; params[o + 11] = 0;
  const c = i * BYTES;
  bytes[c] = wallC[0]; bytes[c + 1] = wallC[1]; bytes[c + 2] = wallC[2];
  bytes[c + 3] = roofC[0]; bytes[c + 4] = roofC[1]; bytes[c + 5] = roofC[2];
  bytes[c + 6] = bp.wallCls; bytes[c + 7] = plan.roofCls; bytes[c + 8] = bp.typ;
  bytes[c + 9] = Math.min(255, Math.max(1, floors)); bytes[c + 10] = bp.seed & 255;
  bytes[c + 11] = plan.style === ST.flat ? 0 : bp.roofK;
}

/** a chunk's slice of the pack's ring arrays */
function chunkRings(p: DecodedPack, s: ChunkSlice): { rings: Uint8Array; ringLen: Uint16Array; verts: Int32Array } {
  const r0 = p.ringFirst[s.first];
  const last = s.first + s.count;
  const r1 = last < p.rings.length ? p.ringFirst[last] : p.ringLen.length;
  const v0 = p.ringVert[r0];
  const v1 = r1 < p.ringLen.length ? p.ringVert[r1] : p.verts.length / 2;
  return { rings: p.rings.subarray(s.first, last), ringLen: p.ringLen.subarray(r0, r1), verts: p.verts.subarray(v0 * 2, v1 * 2) };
}

/** Where the chunk's secret roofs leave their slab open for the water tanks (roof.rs Roofer::tank_deck_of: the same
 *  corner the hidden roof is cut back from), for src/gen/buildingDetail.ts. `want(i, bp)` says which of the chunk's
 *  buildings to ask about, as planned (the others are skipped). 7 floats a building: the corner x, y (world), the unit
 *  way back along the edge into it, the unit way along the edge out of it, and the side (0: none). Null when the kernel
 *  is not loaded or none was asked about. */
export function tankDecksM5(p: DecodedPack, s: ChunkSlice, chunkCentre: [number, number], terrain: TerrainSampler,
  want: (b: number) => boolean, overrides?: Map<number, HeroSpec>, edits?: Pick<ChunkBuildingEdits, 'moved' | 'shaped' | 'geo'> | null): Float32Array | null {
  if (!kernel || s.count === 0) return null;
  const n = s.count;
  const params = new Float32Array(n * PARAMS).fill(-1);
  const bytes = new Uint8Array(n * BYTES);
  const bp = newPlan();
  let any = false;
  for (let i = 0; i < n; i++) {
    const b = s.first + i;
    if (!want(b)) { params[i * PARAMS] = -1; continue; }
    const ovs = overrides?.get(b);
    planEdited(bp, p, b, chunkCentre[0], chunkCentre[1], terrain, ovs, edits);
    if (bp.roof.style < ST.secret || !(bp.roof.tankDeck > 0)) { params[i * PARAMS] = -1; continue; }
    writeInput(bp, edits?.geo ?? p, b, params, bytes, i, ovs && ovs.floors > 0 ? ovs.floors : p.levels[b]);
    any = true;
  }
  if (!any) return null;
  const { rings, ringLen, verts } = chunkRings(edits?.geo ?? p, s);
  return kernel.tank_decks(rings, ringLen, verts, params, bytes, chunkCentre[0], chunkCentre[1], p.quant);
}

/** `skip`: pack building indices drawn by someone else (authored buildings, src/gen/hero); `overrides`: buildings built
 *  here with authored settings; `edits`: the editor's (src/gen/worldEdits.ts): buildings it moved, turned or reshaped
 *  keep the look they had where they stood (their seed, planned from the data's outline) and are built on their
 *  outline as it now stands (`edits.geo`), on the ground there. `parts`: the same roofs'
 *  parts instead of the shells (Quality.roofParts: caps, flashing, fascia, gutters, downpipes; wasm roofparts.rs), for
 *  the chunks near the camera (src/stream/layers.ts roofPartsLayer); only pitched roofs with a kind have any. */
export function buildChunkMeshM5(p: DecodedPack, s: ChunkSlice, chunkCentre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  overrides?: Map<number, HeroSpec>, edits?: Pick<ChunkBuildingEdits, 'moved' | 'shaped' | 'geo'> | null, parts = false, openBase = 0): ChunkMesh | null {
  const t0 = performance.now();
  if (s.count === 0 || !kernel) return null;
  const q = p.quant;
  const [ox, oy] = chunkCentre;
  const n = s.count;
  const params = new Float32Array(n * PARAMS);
  const bytes = new Uint8Array(n * BYTES);
  const bp = newPlan();
  // (the parts' pass: each building's tile of the chunk, PART_TILES a side, -1 none)
  const tileOf = parts ? new Int8Array(n).fill(-1) : null;
  // (the openings' records, Quality.openings: the buildings' doors and windows for the facade shader, src/gen/openings.ts)
  const openRec = openings && !parts && openBase < OPEN_MAX ? new Uint8Array(Math.min(n, OPEN_MAX - openBase) * OPEN_W * 4) : null;
  const raw = (edits as { raw?: Map<number, BuildingEdit> } | null | undefined)?.raw;
  openDoors.length = 0;
  chunkCuts.length = 0;
  // (balconies are planned for the pack's buildings only, not the editor's placed ones built after them: src/gen/balconyChunk.ts)
  balcHere = openBase === 0;

  for (let i = 0; i < n; i++) {
    const b = s.first + i;
    const ovs = overrides?.get(b);
    planEdited(bp, p, b, ox, oy, terrain, ovs, edits);
    const plan = bp.roof, roofC = bp.roofC;
    const o = i * PARAMS, c = i * BYTES;
    writeInput(bp, edits?.geo ?? p, b, params, bytes, i, ovs && ovs.floors > 0 ? ovs.floors : p.levels[b]);
    if (skip?.has(b)) params[o] = -1;
    // (with no record for it, still planned for its loggias' cuts: src/gen/balconies.ts)
    const rec = !!openRec && i < openRec.length / (OPEN_W * 4);
    if (rec || (balconyCutsOn && balcHere && !parts)) planRecord(bp, edits?.geo ?? p, b, ox, oy, ovs && ovs.floors > 0 ? ovs.floors : p.levels[b], raw?.get(b), rec ? openRec : null, i);
    if (rec) { const sh = raw?.get(b); writeShop(openRec!, i, sh?.shopSells ?? -1, sh?.shopStock ?? -1, bp.seed); }
    if (parts) {
      // the parts' pass: their bits, the fascia's colour in the wall's place, the downpipes' feet on the lowest ground;
      // a flat or secret roof's parapet its coping and outlets (the walls' colour stays), a secret roof its hidden roof's
      // caps and box gutter
      const secret = plan.style >= ST.secret;
      if (plan.style === ST.flat || secret) {
        let f = plan.parapet > 0 || secret ? planParapetParts(bp.typ, bp.ctx, secret, bp.seed, bp.area, bp.hgt, perimeter(p, b, q)) : 0;
        const cope = ovs?.procedural?.coping;
        if (cope !== undefined) f = cope ? f | PF.coping : f & ~PF.coping;
        if (!f && !secret) { params[o] = -1; continue; }
        params[o + 6] = bp.gmin; params[o + 11] = f;
      } else {
        if (!bp.roofK) { params[o] = -1; continue; }
        planRoofParts(partsTmp, bp.typ, bp.ctx, roofC, bp.seed, bp.area, bp.hgt, perimeter(p, b, q));
        params[o + 6] = bp.gmin; params[o + 11] = partsTmp.flags;
        bytes[c] = partsTmp.fascia[0]; bytes[c + 1] = partsTmp.fascia[1]; bytes[c + 2] = partsTmp.fascia[2];
      }
      if (params[o] >= 0) {
        const tc = (v: number) => Math.min(PART_TILES - 1, Math.max(0, Math.floor((v + CHUNK_HALF) / (2 * CHUNK_HALF / PART_TILES))));
        tileOf![i] = tc(bp.cx - ox) + PART_TILES * tc(bp.cy - oy);
      }
    }
  }

  // the chunk's slice of the pack arrays (the edited outlines as they now stand)
  const { rings, ringLen, verts } = chunkRings(edits?.geo ?? p, s);
  if (tileOf) {
    // the parts: one mesh a tile, so the layer draws only the tiles near the camera (src/stream/layers.ts
    // roofPartsLayer); each tile the kernel run on the chunk's buildings with the others skipped
    const style = new Float32Array(n);
    for (let i = 0; i < n; i++) style[i] = params[i * PARAMS];
    const tiles: ChunkMesh[] = [];
    let count = 0;
    for (let t = 0; t < PART_TILES * PART_TILES; t++) {
      let k = 0;
      for (let i = 0; i < n; i++) { const on = tileOf[i] === t; params[i * PARAMS] = on ? style[i] : -1; k += on ? 1 : 0; }
      if (!k) continue;
      kernel.clear();
      kernel.set_parts_mode(true);
      kernel.add(rings, ringLen, verts, params, bytes, ox, oy, q);
      kernel.set_parts_mode(false);
      const straw = readStraw();
      // (a tile whose only pitched roofs are thatch has no other parts: a mesh of nothing, with the straw)
      const m = readKernel(s, k, t0) ?? (straw && emptyTile(s, k, straw, t0));
      if (m) { if (straw) m.straw = straw; count += m.buildings; tiles.push(m); }
    }
    return tiles.length ? partsOf(s, tiles, count, t0) : null;
  }
  kernel.clear();
  kernel.set_open_tag((s.ci & 15) | ((s.cj & 15) << 4), openBase);
  // (the loggias the balconies asked for: wasm/accra-gen cuts.rs)
  kernel.set_cuts(new Float32Array(chunkCuts));
  kernel.add(rings, ringLen, verts, params, bytes, ox, oy, q);
  const mesh = readKernel(s, n - (skip?.size ?? 0), t0);
  if (mesh && openRec) { mesh.opens = kernel.opens(); mesh.openRec = openRec; if (openDebug) mesh.openDoors = new Float32Array(openDoors); }
  return mesh;
}

/** Low and Medium (Quality.m5 off): the buildings of a chunk that have thatch (`specs`: pack index -> settings), built by
 *  the kernel as High has them from afar (wasm thatch_shell.rs) in the plain shells' layout (its plain_uvs), with the
 *  walls' colour and windows the plain shells give them. Null before the kernel is in (src/gen/plainThatch.ts). */
export function plainThatchShells(p: DecodedPack, s: ChunkSlice, chunkCentre: [number, number], terrain: TerrainSampler, specs: Map<number, HeroSpec>,
  edits?: Pick<ChunkBuildingEdits, 'moved' | 'shaped' | 'geo'> | null): ChunkMesh | null {
  if (!kernel || !specs.size) return null;
  const t0 = performance.now(), n = s.count, [ox, oy] = chunkCentre, geo = edits?.geo ?? p;
  const params = new Float32Array(n * PARAMS).fill(-1), bytes = new Uint8Array(n * BYTES), bp = newPlan();
  const was = roofKit;
  roofKit = true;                                  // (the kinds are off on these presets: thatch is one)
  for (const [b, spec] of specs) {
    planEdited(bp, p, b, ox, oy, terrain, spec, edits);
    if (!spec.procedural?.wall) bp.wallC = plainWallColour(p, b, bp.seed);
    bp.typ = plainBlind(p.type[b]) ? TYP.kiosk : TYP.unknown;
    // (the eaves' height in the floors' place, which nothing reads here but plain_uvs: no window over them)
    writeInput(bp, geo, b, params, bytes, b - s.first, Math.round((bp.yEave - bp.g) * 10));
  }
  roofKit = was;
  const { rings, ringLen, verts } = chunkRings(geo, s);
  kernel.clear();
  kernel.set_cuts(new Float32Array(0));
  kernel.add(rings, ringLen, verts, params, bytes, ox, oy, p.quant);
  kernel.plain_uvs();
  const m = readKernel(s, specs.size, t0);
  if (m) { m.buildings = specs.size; delete m.styles; delete m.walls; }
  return m;
}

/** building `b`'s openings (src/gen/openings.ts) as its record at `k`: on its outline as the kernel builds it (`g`, the
 *  pack as edited) with the editor's settings (`ed`) */
/** the chunk's loggias for the kernel (BuildingMesher::set_cuts, 7 floats a hole) */
const chunkCuts: number[] = [];
/** the chunk being built is the pack's (its buildings have balconies), not the placed buildings' */
let balcHere = true;

function planRecord(bp: BuildingPlan, g: DecodedPack, b: number, ox: number, oy: number, floors: number, ed: BuildingEdit | undefined, out: Uint8Array | null, k: number): void {
  const q = g.quant, r0 = g.ringFirst[b], v0 = g.ringVert[r0], n = Math.min(g.ringLen[r0], 1024);
  for (let j = 0; j < n; j++) { openRing[2 * j] = ox + g.verts[(v0 + j) * 2] * q; openRing[2 * j + 1] = oy + g.verts[(v0 + j) * 2 + 1] * q; }
  const front = bp.typed && g.front ? g.front[b] : 255, party = bp.typed && g.party ? g.party[b] : 0;
  planOpenings(openTmp, bp.typ, bp.ctx, bp.seed, openRing, n, front, party, floors, bp.roof.style === ST.flat || bp.roof.style >= ST.secret,
    bp.wallCls === CLS.glass, ed);
  // (the doors behind its balconies, Quality.balconies: src/gen/balconies.ts)
  if (balconyDoors && balcHere) {
    balconyDoorsFor(openTmp, bp, bp.wallCls === CLS.glass, openRing, n, front, party, floors, ed?.balcony);
    for (let j = 0; j < balconyCuts.length; j += 6) chunkCuts.push(k, balconyCuts[j], balconyCuts[j + 1], balconyCuts[j + 2], balconyCuts[j + 3], balconyCuts[j + 4], balconyCuts[j + 5]);
  }
  if (out) writeRecord(openTmp, out, k);
  if (out && bp.conc) writeConcrete(out, k, bp.conc, bp.yEave + bp.roof.parapet, bp.concLook);
  if (out && openDebug && openTmp.door.edge >= 0) {
    const e = openTmp.door.edge, x0 = openRing[2 * e], y0 = openRing[2 * e + 1], x1 = openRing[2 * ((e + 1) % n)], y1 = openRing[2 * ((e + 1) % n) + 1];
    const L = Math.hypot(x1 - x0, y1 - y0), B = facadeBays(bp.typ, bp.wallCls === CLS.glass, L, bp.seed & 255, e);
    const t = Math.min(1, (B.margin + (openTmp.door.bay + 0.5) * B.bw) / Math.max(L, 1e-3));
    // (counter-clockwise ring: outward is to the right of the edge)
    openDoors.push(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, (y1 - y0) / L, -(x1 - x0) / L, openTmp.door.kind, b);
  }
}

/** the kernel's mesh as a chunk mesh (`n`: the buildings asked for, less those the kernel skipped) */
function readKernel(s: ChunkSlice, n: number, t0: number): ChunkMesh | null {
  const kernel_ = kernel!;
  const nv = kernel_.vertex_count();
  if (nv === 0) return null;
  const positions = kernel_.positions();
  const idx32 = kernel_.indices();
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let k = 0; k < positions.length; k += 3) {
    const x = positions[k], y = positions[k + 1], z = positions[k + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const counts = kernel_.counts();
  return {
    ci: s.ci, cj: s.cj, buildings: Math.max(0, n - counts[5]),
    positions, uvs: kernel_.uvs(), colors: kernel_.colors(), styles: kernel_.styles(), walls: kernel_.walls(),
    indices: nv < 65536 ? new Uint16Array(idx32) : idx32,
    bounds: new Float32Array([minX, minY, minZ, maxX, maxY, maxZ]),
    genMs: performance.now() - t0,
  };
}

/** a building's outer ring's length (m) */
function perimeter(p: DecodedPack, b: number, q: number): number {
  const r0 = p.ringFirst[b], v0 = p.ringVert[r0], n = p.ringLen[r0];
  let L = 0;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    L += Math.hypot(p.verts[(v0 + k2) * 2] - p.verts[(v0 + k) * 2], p.verts[(v0 + k2) * 2 + 1] - p.verts[(v0 + k) * 2 + 1]) * q;
  }
  return L;
}

/** the short side (m) a building's outline would have as a rectangle of its area and its length round: what its roof
 *  spans */
function shortSide(p: DecodedPack, b: number, q: number): number {
  const v0 = p.ringVert[p.ringFirst[b]], n = p.ringLen[p.ringFirst[b]];
  let a = 0;
  for (let k = 0; k < n; k++) { const i = (v0 + k) * 2, j = (v0 + (k + 1) % n) * 2; a += p.verts[i] * p.verts[j + 1] - p.verts[j] * p.verts[i + 1]; }
  const h = perimeter(p, b, q) / 4;
  return h - Math.sqrt(Math.max(0, h * h - Math.abs(a / 2) * q * q));
}

/** the thatch roofs' straw of the parts' pass just run (wasm thatch.rs), null with none */
function readStraw(): StrawMesh | null {
  const k = kernel!;
  if (!k.straw_count()) return null;
  const o = k.straw_origin(), positions = k.straw_positions(), idx = k.straw_indices();
  return { origin: [o[0], o[1]], positions, normals: k.straw_normals(), uvs: k.straw_uvs(), colors: k.straw_colors(), pbr: k.straw_pbr(),
    indices: positions.length / 3 < 65536 ? new Uint16Array(idx) : idx, bounds: k.straw_bounds() };
}

/** the roofs' parts are cut into PART_TILES x PART_TILES tiles a chunk (125 m), drawn each by its distance */
export const PART_TILES = 4;
const CHUNK_HALF = 250;
const EMPTY_F = new Float32Array(0), EMPTY_B = new Uint8Array(0), EMPTY_I = new Uint16Array(0);
/** a tile with nothing but thatch roofs' straw (arrays of its own, which its message hands over), its bounds the straw's */
function emptyTile(s: ChunkSlice, n: number, straw: StrawMesh, t0: number): ChunkMesh {
  const [x, y] = straw.origin, b = straw.bounds;
  return { ci: s.ci, cj: s.cj, buildings: n, positions: new Float32Array(0), uvs: new Float32Array(0), colors: new Uint8Array(0), indices: new Uint16Array(0),
    bounds: new Float32Array([b[0] + x, b[1], b[2] - y, b[3] + x, b[4], b[5] - y]), genMs: performance.now() - t0 };
}
/** a chunk's parts: its tiles' meshes under one record, with nothing of its own */
function partsOf(s: ChunkSlice, tiles: ChunkMesh[], buildings: number, t0: number): ChunkMesh {
  const b = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  for (const t of tiles) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], t.bounds[k]); b[k + 3] = Math.max(b[k + 3], t.bounds[k + 3]); }
  return { ci: s.ci, cj: s.cj, buildings, positions: EMPTY_F, uvs: EMPTY_F, colors: EMPTY_B, indices: EMPTY_I, bounds: b, genMs: performance.now() - t0, tiles };
}
