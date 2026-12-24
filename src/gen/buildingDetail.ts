// LOD0 building detail (generation workers): rooftop clutter and facade add-ons as instanced props, placed per building from
// its type, roof and seed. Output is the Props format of src/render/props.ts: per instance type, x, y, z (ground / base height),
// heading (rad, clockwise from north), variant. Flat roofs only for clutter (a pitched roof's surface height is not known here);
// facade add-ons sit on the street-facing wall of the building.
//   tanks (straight on the slab), yard tanks on their stands (houses with pitched roofs), stair bulkheads, roof AC condensers, solar water heaters and panels, dishes,
//   rebar stumps on unfinished top floors, wall-mounted split AC units, door canopies, shop awnings with sign boards.
import { rand01 } from '../core/hash';
import { shopColourIndex, shopVariant } from '../core/shopColours';
import type { ChunkSlice, DecodedPack, YardData } from '../data/pack';
import type { BuildingEdit } from '../data/worldEdits';
import type { ChunkBuildingEdits, Moved } from './worldEdits';
import type { TerrainSampler } from './terrainSampler';
import { newPlan, planEdited, tankDecksM5 } from './buildingsM5';
import { STAND, STAND_H, STAND_PAIR, standScale, DECK } from './stands';
import { CLS, ST, TYP } from './typology';
import { facadeBays, newOpenings, planOpenings, shopNumber, shopSells } from './openings';
import { porchRoom, roomReady, yard } from './porchRoom';
import { porchKind, porchesOn } from './porches';
import { carportsOn, planCarport } from './carports';
import { AerialBatch, aerialParts, aerialWalls, aerialsOn } from './aerials';
import { binsBuilding, binsFinish, binsOn } from './wasteBins';
import { clearWaysIn, onClearWay } from './footbridgeClear';

/** the TV aerials' buildings of the chunk being made (Quality.aerials: src/gen/aerials.ts, wasm/accra-aerials) */
const aerialBatch = new AerialBatch();

/** Props ids of M5 (src/render/props.ts PROP continues after the road furniture). */
export const BPROP = {
  tank: 20, bulkhead: 21, acRoof: 22, solarHeater: 23, solarPanel: 24, dish: 25, rebar: 26, acWall: 27, canopy: 28, awning: 29, sign: 30, shopGate: 31,
  tankStand: 34, tankStand2: 35,
  // a carport inside the gate (src/gen/carports.ts; variant: kind, size, colour, depth, age)
  carport: 36,
  // a TV dish or Yagi (src/gen/aerials.ts, wasm/accra-aerials)
  aerial: 40,
  // a shop's goods out in front of it (src/render/trade.ts setFronts; variant: what it sells, SHOP_KINDS, | seed << 3)
  shopFront: 46,
} as const;

let frontsOut = false;
/** at the worker's init (Quality.shopRoom and trade on): open shops put goods out where there is room */
export function setShopFronts(on: boolean): void { frontsOut = on; }
export const shopFrontsOn = (): boolean => frontsOut;
/** how far out each kind's goods come from its wall (m), and half how wide they stand (tools/trade/shops/recipes.json) */
const FRONT_OUT = [1.75, 0.9, 0.6, 0.85, 1.5, 0.95], FRONT_HALF = [1.8, 1.65, 1.8, 1.75, 1.95, 1.9];

/** a shop's gates by its seed (src/render/kit/shopGates.ts: perforated grille, roller shutter, glass doors, steel bar
 *  grille, ribbed steel doors): roller shutters the most, glass the fewest */
function shopKind(seed: number): number {
  const r = rand01(seed, 177);
  return r < 0.24 ? 0 : r < 0.54 ? 1 : r < 0.64 ? 2 : r < 0.84 ? 3 : 4;
}

export interface BuildingDetail { props: Float32Array; count: number; genMs: number }

class Out {
  a = new Float32Array(6 * 2048); n = 0;
  push(type: number, x: number, y: number, z: number, head: number, variant: number): void {
    if (this.n + 6 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a; let o = this.n;
    a[o++] = type; a[o++] = x; a[o++] = y; a[o++] = z; a[o++] = head; a[o++] = variant;
    this.n = o;
  }
}

/** a point inside the ring at least `inset` metres from every edge, by seeded rejection sampling; null when the roof is too small */
function pointInside(ring: Float64Array, n: number, seed: number, salt: number, inset: number, bb: number[]): [number, number] | null {
  for (let t = 0; t < 12; t++) {
    const x = bb[0] + rand01(seed, salt + t * 2) * (bb[2] - bb[0]);
    const y = bb[1] + rand01(seed, salt + t * 2 + 1) * (bb[3] - bb[1]);
    let inside = false, near = Infinity;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = ring[2 * i], ay = ring[2 * i + 1], bx = ring[2 * j], by = ring[2 * j + 1];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      near = Math.min(near, Math.hypot(x - (ax + dx * u), y - (ay + dy * u)));
    }
    if (inside && near >= inset) return [x, y];
  }
  return null;
}


const INST: readonly number[] = [TYP.school, TYP.hospital, TYP.hotel, TYP.midrise, TYP.retail, TYP.civic, TYP.stadium, TYP.transport];
const ARCH: readonly number[] = [TYP.church, TYP.mosque];
const SHOP: readonly number[] = [TYP.mixed, TYP.market];
const fract = (x: number) => x - Math.floor(x);

/** The bays the facade shader lays along one wall segment (`facade()` in FACADE_GLSL, src/render/materials.ts): geometry that has to sit
 *  on a door, a window pier or a painted sign band is placed from this. Keep the two in step. `edge` is the ring edge index. */
interface Bays { margin: number; nb: number; bw: number; hs: number; sd: number; hash: number; inst: boolean; fh: number; ww: number; doorBay: number }
function bayLayout(typ: number, glass: boolean, length: number, seed: number, edge: number): Bays {
  const hash = (seed * 31 + edge * 97) & 255;                       // roof.rs wall_segments
  const hs = hash / 255, sd = seed / 255;
  const L = Math.min(Math.round(length * 4), 255) * 0.25;           // the attribute stores quarter metres
  const tower = typ === TYP.tower || glass;
  const inst = INST.includes(typ), arch = ARCH.includes(typ), shop = SHOP.includes(typ);
  const margin = tower ? 0 : 0.55 + 0.45 * hs;
  const usable = Math.max(L - 2 * margin, 0);
  const bw0 = tower ? 1.5 : inst ? 2.7 + 0.9 * sd : arch ? 3.4 + 1.2 * sd : 2.6 + 1.3 * sd;
  const nb = Math.max(1, Math.floor(usable / bw0 + 0.5));
  const bw = usable / nb;
  const ww = tower ? bw : inst ? bw - (0.5 + 0.4 * sd) : arch ? 1.05 : Math.min(Math.max(bw * (0.34 + 0.14 * sd), 0.8), 1.55);
  return { margin, nb, bw, hs, sd, hash, inst, ww, fh: tower ? 3.6 : inst ? 3.5 : shop ? 3.4 : arch ? 6.5 : 3.0, doorBay: Math.floor(fract(sd * 7.31 + hs) * nb) };
}

/** where an edited building's front door now is (src/gen/openings.ts planOpenings, as the facade draws it): [x, y,
 *  heading], or [] with no door; for the canopy over it */
const doorTmp = newOpenings();
function doorCanopy(bp: ReturnType<typeof newPlan>, party: number, front: number, ring: Float64Array | number[], n: number, floors: number, ed?: BuildingEdit): number[] {
  const r = ring instanceof Float64Array ? ring : Float64Array.from(ring);
  const o = planOpenings(doorTmp, bp.typ, bp.ctx, bp.seed, r, n, front, party, floors, bp.roof.style === ST.flat || bp.roof.style >= ST.secret, bp.wallCls === CLS.glass, ed);
  if (!o.door.kind || o.door.edge < 0) return [];
  // (a porch at the door, Quality.porches: src/gen/porches.ts, laid out with the balconies; no canopy under it)
  if (porchKind(o, bp.typ, bp.seed, floors, ed?.porch) >= 0) return [];
  const e = o.door.edge, k2 = (e + 1) % n, ax = r[2 * e], ay = r[2 * e + 1], L = Math.hypot(r[2 * k2] - ax, r[2 * k2 + 1] - ay);
  if (L < 1e-3) return [];
  const tx = (r[2 * k2] - ax) / L, ty = (r[2 * k2 + 1] - ay) / L, B = facadeBays(bp.typ, bp.wallCls === CLS.glass, L, bp.seed & 255, e);
  const u = B.margin + (o.door.bay + 0.5) * B.bw;
  return [ax + tx * u, ay + ty * u, Math.atan2(ty, -tx)];
}

/** where a building's front door is (as doorCanopy finds it, porch or none): x, y on its wall, or null with no door;
 *  a carport keeps clear of the way to it (src/gen/carports.ts) */
function doorSpot(bp: ReturnType<typeof newPlan>, party: number, front: number, ring: Float64Array, n: number, floors: number, ed?: BuildingEdit): [number, number] | null {
  const o = planOpenings(doorTmp, bp.typ, bp.ctx, bp.seed, ring, n, front, party, floors, bp.roof.style === ST.flat || bp.roof.style >= ST.secret, bp.wallCls === CLS.glass, ed);
  if (!o.door.kind || o.door.edge < 0) return null;
  const e = o.door.edge, k2 = (e + 1) % n, ax = ring[2 * e], ay = ring[2 * e + 1], L = Math.hypot(ring[2 * k2] - ax, ring[2 * k2 + 1] - ay);
  if (L < 1e-3) return null;
  const B = facadeBays(bp.typ, bp.wallCls === CLS.glass, L, bp.seed & 255, e), u = B.margin + (o.door.bay + 0.5) * B.bw;
  return [ax + ((ring[2 * k2] - ax) / L) * u, ay + ((ring[2 * k2 + 1] - ay) / L) * u];
}

/** `skip`: pack building indices that are authored (src/gen/hero); they get no generated clutter. `shops`: the shop gates
 *  as records for the models (src/render/shopGates.ts, Quality.shopGates), with the editor's choice of each building's
 *  (`edits`, by pack index: BuildingEdit.shopGate, shopOpen). `bare`: buildings the roof kernel draws from an authored
 *  spec (src/hero/kit.ts `kernel()`): their storeys and roof are the spec's, not the pack's, so they keep only the
 *  shopfronts' gates, signs and awnings (on the ground floor) and get no roof clutter or wall units. `ed`: the editor's
 *  buildings (src/gen/worldEdits.ts; `p` is then the pack as the edits change it, editedPack): each planned as its
 *  shell is (planEdited: its settings, its outline as it now stands) and its parts placed on that outline; a yard's
 *  tanks go with a moved house, and none stand where a reshaped one now covers their spot. */
export function buildBuildingDetail(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  shops = false, edits?: Map<number, BuildingEdit>, bare?: Set<number>, yards?: YardData | null, yardShare = 0, ed?: ChunkBuildingEdits | null): BuildingDetail | null {
  const t0 = performance.now();
  if (s.count === 0 || !p.typ) return null;
  const q = p.quant;
  const [ox, oy] = centre;
  const out = new Out();
  const bp = newPlan();
  const ring = new Float64Array(2 * 256);
  // secret roofs with their slab open for the tanks (roof.rs tank_deck_of): their deck's level, the tanks placed after
  // the loop in the corner the kernel cut
  const decks = new Map<number, [number, number]>();
  const aerials = aerialsOn();
  if (aerials) aerialBatch.reset();
  for (let i = 0; i < s.count; i++) {
    const b = s.first + i;
    if (skip?.has(b)) continue;
    const ovs = ed?.overrides.get(b);
    planEdited(bp, p, b, ox, oy, terrain, ovs, ed);
    // (the outline as it now stands: the editor's reshaped or moved one)
    const gp = ed?.geo ?? p, gr = gp.ringFirst[b], v0 = gp.ringVert[gr], n0 = gp.ringLen[gr];
    const { typ, seed, area, hgt } = bp;
    if (n0 < 3 || n0 > 256 || area < 12) continue;
    const flat = bp.roof.style === ST.flat;
    const deck = bp.yEave;                                   // top of a flat roof deck (parapet stands above it)
    const floors = Math.max(1, ovs && ovs.floors > 0 ? ovs.floors : p.levels[b]);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let k = 0; k < n0; k++) {
      const x = ox + gp.verts[(v0 + k) * 2] * q, y = oy + gp.verts[(v0 + k) * 2 + 1] * q;
      ring[2 * k] = x; ring[2 * k + 1] = y;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const bb = [minX, minY, maxX, maxY];
    const wide = area > 60;
    const kern = bare?.has(b) ?? false;
    if (!kern && bp.roof.style >= ST.secret && bp.roof.tankDeck > 0) decks.set(b, [bp.yEave, seed]);
    // ---- the TV aerials (Quality.aerials): this building to the batch, placed in Rust after the loop
    if (aerials && !kern) {
      const ae = edits?.get(b);
      aerialBatch.add(ring, n0, typ, bp.ctx, bp.roof.style, bp.yEave, bp.g, bp.roof.pitch, bp.roof.maxRise, bp.roof.parapet, floors,
        bp.roof.overhang, area, seed, aerialWalls(gp.party ? gp.party[b] : 0, gp.front ? gp.front[b] : 255), aerialParts(bp), bp.wallCls === CLS.glass,
        ae?.aerials ?? -1, ae?.yagi === undefined ? -1 : ae.yagi ? 1 : 0, ae?.dishYaw, ae?.dishTilt);
    }
    // ---- the yard's tanks on their stand, where the roof cannot carry them (a pitched roof, a secret one with no deck)
    if (yards && !kern && !flat && !(bp.roof.style >= ST.secret && bp.roof.tankDeck > 0) && b < yards.at.length && yards.at[b] >= 0
      && (typ === TYP.unknown || typ === TYP.compound || typ === TYP.bungalow || typ === TYP.villa) && rand01(seed, 190) < yardShare) {
      yardTanks(out, yards, yards.at[b], ox, oy, q, seed, floors, terrain, ed?.moved.get(b), ed?.shaped.has(b) ? { ring, n: n0 } : undefined);
    }
    // ---- a carport beside the house (Quality.carports: src/gen/carports.ts), clear of the yard's tanks and of the way
    // from the gate to its door
    if (carportsOn && !kern) {
      const yk = yards && b < yards.at.length ? yards.at[b] : -1;
      const door = gp.party ? doorSpot(bp, gp.party[b], gp.front ? gp.front[b] : 255, ring, n0, floors, edits?.get(b)) : null;
      planCarport(out, BPROP.carport, b, typ, seed, floors, bp.wallC, terrain, yk >= 0 ? [ox + yards!.q[2 * yk] * q, oy + yards!.q[2 * yk + 1] * q] : null, edits?.get(b)?.carport, door);
    }
    // ---- the waste bins (Quality.wasteBins: src/gen/wasteBins.ts): this building to the batch, placed in Rust after the
    // loop (a house's bin in its yard clear of its door and its tanks' spot, a shop's drum, a market's skip)
    if (binsOn() && !kern) {
      const yk = yards && b < yards.at.length ? yards.at[b] : -1;
      const fr = gp.front ? gp.front[b] : 255;
      const door = gp.party && (typ <= TYP.mixed || typ === TYP.kiosk) ? doorSpot(bp, gp.party[b], fr, ring, n0, floors, edits?.get(b)) : null;
      binsBuilding(b, typ, bp.ctx, seed, ring, n0, fr, door, yk >= 0 ? [ox + yards!.q[2 * yk] * q, oy + yards!.q[2 * yk + 1] * q] : null);
    }

    // ---- rooftop clutter on flat roofs (the TV aerials kept clear of it: from `clutter0` on)
    const clutter0 = out.n;
    if (!kern && flat && wide && typ !== TYP.kiosk && typ !== TYP.shed && typ !== TYP.hut && typ !== TYP.carport) {
      const big = typ === TYP.tower || typ === TYP.midrise || typ === TYP.hotel || typ === TYP.hospital || typ === TYP.retail || typ === TYP.civic;
      const tankP = big ? 0.6 : typ === TYP.block || typ === TYP.mixed || typ === TYP.unfinished ? 0.55 : 0.28;
      if (rand01(seed, 61) < tankP) {
        const nt = 1 + (rand01(seed, 62) < 0.35 ? 1 : 0) + (big && area > 400 ? 1 : 0);
        for (let t = 0; t < nt; t++) {
          const pt = pointInside(ring, n0, seed, 63 + t * 4, 1.4, bb);
          if (pt) out.push(BPROP.tank, pt[0], pt[1], deck, rand01(seed, 70 + t) * 6.28, tankVariant(seed, 66 + t));
        }
      }
      // a stair or lift room on buildings with several storeys
      if (floors >= 3 && rand01(seed, 71) < (big ? 0.85 : 0.7)) {
        const pt = pointInside(ring, n0, seed, 72, 2.2, bb);
        if (pt) out.push(BPROP.bulkhead, pt[0], pt[1], deck, Math.round(rand01(seed, 73) * 4) * 1.5708, big && area > 300 ? 1 : 0);
      }
      // roof AC condensers on commercial and institutional buildings
      if ((big || typ === TYP.mixed) && rand01(seed, 74) < 0.45) {
        // (variant 1: the twin-fan commercial condenser, on the big ones; 0: a row of split units. A row stands side
        // by side across its heading, the units 0.3 m apart: src/render/acUnits.ts)
        const kind = big ? 1 : 0;
        const nac = 1 + ((rand01(seed, 75) * (kind ? 3 : 4)) | 0);
        const pt = pointInside(ring, n0, seed, 76, kind ? 2.4 : 1.6, bb);
        const hd = Math.floor(rand01(seed, 79) * 4) * 1.5708, step = kind ? 1.7 : 1.1;
        if (pt) for (let t = 0; t < nac; t++) {
          const o = (t - (nac - 1) / 2) * step;
          out.push(BPROP.acRoof, pt[0] + Math.cos(hd) * o, pt[1] - Math.sin(hd) * o, deck, hd, kind);
        }
      }
      // solar: water heaters on villas and blocks, panels on a few
      if ((typ === TYP.villa || typ === TYP.block || typ === TYP.bungalow) && rand01(seed, 77) < 0.16) {
        const pt = pointInside(ring, n0, seed, 78, 1.6, bb);
        if (pt) out.push(rand01(seed, 79) < 0.6 ? BPROP.solarHeater : BPROP.solarPanel, pt[0], pt[1], deck, Math.round(rand01(seed, 80) * 4) * 1.5708, 0);
      }
      // (the props' plain dish where the aerials are off; with them on, the batch places every dish)
      if (!aerials && rand01(seed, 81) < 0.18) {
        const pt = pointInside(ring, n0, seed, 82, 0.9, bb);
        if (pt) out.push(BPROP.dish, pt[0], pt[1], deck, rand01(seed, 83) * 6.28, 0);
      }
    }
    if (aerials && !kern && out.n > clutter0) aerialBatch.avoid(out.a, clutter0, out.n);
    // rebar stumps at the corners of an unfinished top floor (the roof is the slab for the next storey)
    if (!kern && typ === TYP.unfinished) {
      const stride = Math.max(1, Math.round(n0 / 6));
      for (let k = 0; k < n0; k += stride) {
        out.push(BPROP.rebar, ring[2 * k], ring[2 * k + 1], deck, rand01(seed, 90 + k) * 6.28, (rand01(seed, 120 + k) * 3) | 0);
      }
      const pt = pointInside(ring, n0, seed, 130, 1.2, bb);
      if (pt) out.push(BPROP.rebar, pt[0], pt[1], deck, rand01(seed, 131) * 6.28, 1);
    }

    // ---- facade add-ons on the street-facing wall, placed on the shader's bays
    const front = gp.front ? gp.front[b] : 255;
    if (front !== 255 && front < n0 && bp.wallCls !== CLS.metal) {
      const k2 = (front + 1) % n0;
      const ax = ring[2 * front], ay = ring[2 * front + 1], bx = ring[2 * k2], by = ring[2 * k2 + 1];
      const L = Math.hypot(bx - ax, by - ay);
      if (L > 2.5 && (gp.party![b] >> front & 1) === 0) {
        const tx = (bx - ax) / L, ty = (by - ay) / L;
        // outward normal of a counter-clockwise ring: to the right of the edge
        const nx = ty, ny = -tx;
        const heading = Math.atan2(nx, ny);                       // clockwise from north, the direction the wall faces
        const g = bp.g;
        const glass = bp.wallCls === CLS.glass;
        const B = bayLayout(typ, glass, L, seed & 255, front);
        const at = (u: number): [number, number] => [ax + tx * u, ay + ty * u];
        const clear = bp.yEave - g;                               // wall height available for signs and units
        if (SHOP.includes(typ) && !glass) {
          // a gate in every shopfront's opening (the shader's: its bay's width less 0.55 m, 0.04 to 2.45 m high): the
          // building's kind, each shut or open (as about half the shader's are); the variant: kind | open << 3 |
          // the width in 5 cm << 4 | the building's seed << 16 (its paint)
          if (shops) {
            const ed = edits?.get(b), kind = ed?.shopGate ?? shopKind(seed), share = ed?.shopOpen ?? 0.45;
            for (let k = 0; k < B.nb; k++) {
              const [px, py] = at(B.margin + (k + 0.5) * B.bw);
              const open = rand01(seed, 180 + k) < share ? 8 : 0;
              out.push(BPROP.shopGate, px, py, g, heading, kind | open | (Math.round(Math.max(0.5, B.bw - 0.55) * 20) << 4) | ((seed & 255) << 16));
              // (its goods outside, at two open shops in three: the ground free to the next wall, house, road or pavement)
              // (none where the gate's leaves stand out from the wall, open: they would stand in the goods)
              if (frontsOut && open && kind < 3 && B.bw >= 2.9 && B.bw <= 4.7 && roomReady() && rand01(seed, 210 + k) < 0.66) {
                const sells = ed?.shopSells ?? shopSells(shopNumber(seed), k), u = B.margin + (k + 0.5) * B.bw, w = Math.min(FRONT_HALF[sells], B.bw * 0.5) - 0.05, D = FRONT_OUT[sells];
                if (porchRoom(ax, ay, tx, ty, u - w, u + w, D, b) >= D) {
                  out.push(BPROP.shopFront, px, py, g, heading, sells | ((rand01(seed, 230 + k) * 4096) | 0) << 3);
                  // (and what the job places after them, the waste bins, keeps clear of them)
                  const [cx, cy] = at(u - w), [dx, dy] = at(u + w);
                  yard().block(new Float32Array([cx, cy, dx, dy, dx + nx * D, dy + ny * D, cx + nx * D, cy + ny * D]));
                }
              }
            }
          }
          // a sign board over every shopfront bay (on the painted band, 2.55 to 3.15 m) and an awning under it on most
          if (clear >= 3.2) {
            for (let k = 0; k < B.nb; k++) {
              const [px, py] = at(B.margin + (k + 0.5) * B.bw);
              const ci = shopColourIndex(B.hash, k, seed & 255);
              out.push(BPROP.sign, px, py, g + 2.85, heading, shopVariant(B.bw - 0.2, ci));
              if (rand01(seed, 150 + k) < 0.65) out.push(BPROP.awning, px, py, g + 2.55, heading, shopVariant(B.bw - 0.3, ci));
            }
          }
        } else if (kern) {
          // (a kernel-drawn spec: its wall heights and openings are not the pack's)
        } else if (!glass && (typ === TYP.compound || typ === TYP.bungalow || typ === TYP.villa || typ === TYP.block || typ === TYP.unfinished)) {
          // a canopy over the door and split-system outdoor units on the piers between the windows
          if (L > 3.2 && rand01(seed, 160) < 0.5) {
            // (a door set in the editor, Quality.openings: the canopy over it where it now is, none without one; none
            // with a porch there)
            const ed = edits?.get(b), dc = porchesOn || (ed && (ed.door || ed.era !== undefined)) ? doorCanopy(bp, gp.party![b], front, ring, n0, floors, ed) : null;
            if (dc) { if (dc.length) out.push(BPROP.canopy, dc[0], dc[1], g + 2.32, dc[2], 0); }
            else {
              const [px, py] = at(B.margin + (B.doorBay + 0.5) * B.bw);
              out.push(BPROP.canopy, px, py, g + 2.32, heading, 0);
            }
          }
          if (B.nb >= 2 && B.bw - B.ww >= 1.05) {
            const top = floors - (typ === TYP.unfinished ? 2 : 1);   // the top floor of an unfinished building is an open frame
            const nac = top >= 1 ? 1 + ((rand01(seed, 162) * 3) | 0) : top >= 0 && rand01(seed, 163) < 0.5 ? 1 : 0;
            for (let k = 0; k < nac; k++) {
              const pier = 1 + Math.floor(rand01(seed, 164 + k) * (B.nb - 1));       // between bay pier - 1 and bay pier
              const fl = Math.min(top, top >= 1 && rand01(seed, 170 + k) < 0.6 ? 1 : 0);
              if (fl === 0 && (pier === B.doorBay || pier === B.doorBay + 1)) continue;
              const [px, py] = at(B.margin + pier * B.bw);
              out.push(BPROP.acWall, px, py, g + fl * B.fh + 1.85, heading, 0);
            }
          }
        } else if (!glass && B.inst) {
          // outdoor units above the window heads on institutional and mid-rise fronts
          const nac = Math.min(floors * 2, 6);
          for (let k = 0; k < nac; k++) {
            const bay = Math.floor(rand01(seed, 164 + k) * B.nb);
            const fl = Math.floor(rand01(seed, 170 + k) * floors);
            if (fl === 0 && bay === B.doorBay) continue;
            const y = g + fl * B.fh + 2.7;
            if (y + 0.2 > g + hgt - 0.3) continue;
            const [px, py] = at(B.margin + (bay + 0.5) * B.bw);
            out.push(BPROP.acWall, px, py, y, heading, 0);
          }
        }
      }
    }
  }
  if (decks.size) tanksOnDecks(out, p, s, centre, terrain, decks, ed);
  if (aerials) aerialBatch.place((t, x, y, z, h, v) => out.push(t, x, y, z, h, v));
  // (the bins: the chunk's batch placed, and the gates' bins and the junctions' skips)
  // (none where a footbridge's stairs or ramp comes down)
  if (binsOn()) { const ways = clearWaysIn(centre, 500); binsFinish(terrain, (t, x, y, z, h, v) => { if (!onClearWay(ways, x, y)) out.push(t, x, y, z, h, v); }); }
  if (out.n === 0) return null;
  return { props: out.a.slice(0, out.n), count: out.n / 6, genMs: performance.now() - t0 };
}

/** A house's tanks in its yard on their stand (Kobina, 11 Dec 2026: "only tanks not on roofs stand on a platform"),
 *  at the spot the pipeline found behind the house (yards.py: off its back or side wall, in its compound, clear of the
 *  gate). The stand's kind from the seed: a welded angle-iron stand 50%, sandcrete block piers under a slab 25%, a
 *  braced tower 10% (two storeys and up; else a steel stand), a concrete pad on the ground 15%. Where two fit, two
 *  tanks side by side on a double stand 55% of the time. Estimates until his pictures say otherwise. The stand stands
 *  on the highest of its deck's corners (its legs run into the ground on the low side). */
function yardTanks(out: Out, y: YardData, k: number, ox: number, oy: number, q: number, seed: number, floors: number, terrain: TerrainSampler,
  mv?: Moved, shaped?: { ring: Float64Array; n: number }): void {
  let x = ox + y.q[2 * k] * q, yy = oy + y.q[2 * k + 1] * q;
  let head = (y.head[k] / 256) * Math.PI * 2;
  // (a house the editor moved takes its tanks with it; one it reshaped over their spot has none there)
  if (mv) {
    const c = Math.cos(mv.turn), sn = Math.sin(mv.turn), lx = (x - mv.cx) * mv.sx, ly = (yy - mv.cy) * mv.sz;
    x = mv.cx + mv.dx + lx * c - ly * sn; yy = mv.cy + mv.dy + lx * sn + ly * c; head -= mv.turn;
  }
  if (shaped && nearOrIn(shaped.ring, shaped.n, x, yy, 1.6)) return;
  const tx = Math.sin(head), ty = Math.cos(head);
  const r = rand01(seed, 191);
  const kind = r < 0.5 ? STAND.steel : r < 0.75 ? STAND.block : r < 0.85 ? (floors >= 2 ? STAND.tower : STAND.steel) : STAND.plinth;
  const two = y.fit[k] === 2 && rand01(seed, 192) < 0.55;
  const [w, l] = two ? DECK.double : DECK.single;
  let g = -Infinity;
  for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g = Math.max(g, terrain.heightAt(x + tx * a * l / 2 + ty * c * w / 2, yy + ty * a * l / 2 - tx * c * w / 2));
  }
  const v = kind | (Math.floor(rand01(seed, 193) * 16) << 2) | (Math.floor(rand01(seed, 194) * 8) << 6);
  out.push(two ? BPROP.tankStand2 : BPROP.tankStand, x, yy, g, head, v);
  const top = g + STAND_H[kind] * standScale(v);
  if (two) {
    for (let t = 0; t < 2; t++) {
      const d = t ? STAND_PAIR : -STAND_PAIR;
      out.push(BPROP.tank, x + tx * d, yy + ty * d, top, rand01(seed, 195 + t) * 6.28, tankVariant(seed, 197 + t));
    }
  }
  else out.push(BPROP.tank, x, yy, top, rand01(seed, 195) * 6.28, tankVariant(seed, 196));
}

/** whether (x, y) is inside the ring or within `pad` metres of it */
function nearOrIn(ring: Float64Array, n: number, x: number, y: number, pad: number): boolean {
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[2 * i], ay = ring[2 * i + 1], bx = ring[2 * j], by = ring[2 * j + 1];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    if (Math.hypot(x - (ax + dx * u), y - (ay + dy * u)) < pad) return true;
  }
  return inside;
}

/** A roof tank's look and size (src/render/roofTanks.ts): bits 0 and 1 the look (0 his worn black tank, 1 his worn
 *  white one, 2 a new black one; black is what Accra's roofs mostly carry, the white fades out of fashion, about one in
 *  seven new), bits 2 to 5 its size over his 1000 L tank's in hundredths (to about 1500 L). Estimates. */
function tankVariant(seed: number, salt: number): number {
  const r = rand01(seed, salt);
  const look = r < 0.16 ? 1 : r < 0.3 ? 2 : 0;
  return look | (Math.floor(rand01(seed, salt + 50) * 16) << 2);
}

/** The water tanks on secret roofs' open decks (Kobina, 11 Dec 2026: "some parapets hosting secret roof have a roof
 *  cut out for water tanks"): one to four 1000 to 2000 L tanks standing on the slab, in rows in the square the kernel cut out
 *  of the hidden roof (wasm roof.rs notch_corner), clear of the box gutter along its inner edges. */
function tanksOnDecks(out: Out, p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, decks: Map<number, [number, number]>,
  ed?: ChunkBuildingEdits | null): void {
  const d = tankDecksM5(p, s, centre, terrain, (b) => decks.has(b), ed?.overrides, ed);
  if (!d) return;
  const PITCH = 1.35;                                       // a tank's 1.1 to 1.3 m and room to reach round it
  for (let i = 0; i < s.count; i++) {
    const o = i * 7, side = d[o + 6];
    if (!(side > 0)) continue;
    const [y, seed] = decks.get(s.first + i)!;
    const cx = d[o], cy = d[o + 1], bx = d[o + 2], by = d[o + 3], ax = d[o + 4], ay = d[o + 5];
    // (slots from 0.1 m into the deck's margin by the parapet to 0.3 m short of the hidden roof's edges)
    const L = side - 0.2, nSlot = Math.max(1, Math.floor(L / PITCH));
    const r = rand01(seed, 140);
    const want = Math.min(nSlot * nSlot, 1 + (r < 0.55 ? 1 : 0) + (r < 0.2 ? 1 : 0));
    const step = nSlot > 1 ? (L - PITCH) / (nSlot - 1) : 0, s0 = -0.1 + PITCH / 2 + (nSlot > 1 ? 0 : (L - PITCH) / 2);
    const head = rand01(seed, 141) * 6.28;
    for (let k = 0; k < want; k++) {
      const u = s0 + (k % nSlot) * step, v = s0 + Math.floor(k / nSlot) * step;
      out.push(BPROP.tank, cx + bx * u + ax * v, cy + by * u + ay * v, y, head + k * 1.9, tankVariant(seed, 142 + k));
    }
  }
}
