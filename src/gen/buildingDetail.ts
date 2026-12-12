// LOD0 building detail (generation workers): rooftop clutter and facade add-ons as instanced props, placed per building from
// its type, roof and seed. Output is the Props format of src/render/props.ts: per instance type, x, y, z (ground / base height),
// heading (rad, clockwise from north), variant. Flat roofs only for clutter (a pitched roof's surface height is not known here);
// facade add-ons sit on the street-facing wall of the building.
//   tanks (black plastic on a stand), stair bulkheads, roof AC condensers, solar water heaters and panels, dishes,
//   rebar stumps on unfinished top floors, wall-mounted split AC units, door canopies, shop awnings with sign boards.
import { rand01 } from '../core/hash';
import { shopColourIndex, shopVariant } from '../core/shopColours';
import type { ChunkSlice, DecodedPack } from '../data/pack';
import type { BuildingEdit } from '../data/worldEdits';
import type { ChunkBuildingEdits } from './worldEdits';
import type { TerrainSampler } from './terrainSampler';
import { newPlan, planEdited, tankDecksM5 } from './buildingsM5';
import { CLS, ST, TYP } from './typology';

/** Props ids of M5 (src/render/props.ts PROP continues after the road furniture). */
export const BPROP = {
  tank: 20, bulkhead: 21, acRoof: 22, solarHeater: 23, solarPanel: 24, dish: 25, rebar: 26, acWall: 27, canopy: 28, awning: 29, sign: 30, shopGate: 31,
} as const;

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

/** `skip`: pack building indices that are authored (src/gen/hero); they get no generated clutter. `shops`: the shop gates
 *  as records for the models (src/render/shopGates.ts, Quality.shopGates), with the editor's choice of each building's
 *  (`edits`, by pack index: BuildingEdit.shopGate, shopOpen). `bare`: buildings the roof kernel draws from an authored
 *  spec (src/hero/kit.ts `kernel()`): their storeys and roof are the spec's, not the pack's, so they keep only the
 *  shopfronts' gates, signs and awnings (on the ground floor) and get no roof clutter or wall units. `ed`: the editor's
 *  buildings (src/gen/worldEdits.ts; `p` is then the pack as the edits change it, editedPack): each planned as its
 *  shell is (planEdited: its settings, its outline as it now stands) and its parts placed on that outline. */
export function buildBuildingDetail(p: DecodedPack, s: ChunkSlice, centre: [number, number], terrain: TerrainSampler, skip?: Set<number>,
  shops = false, edits?: Map<number, BuildingEdit>, bare?: Set<number>, ed?: ChunkBuildingEdits | null): BuildingDetail | null {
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

    // ---- rooftop clutter on flat roofs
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
        const nac = 1 + ((rand01(seed, 75) * 4) | 0);
        const pt = pointInside(ring, n0, seed, 76, 1.6, bb);
        if (pt) for (let t = 0; t < nac; t++) out.push(BPROP.acRoof, pt[0] + t * 1.1, pt[1], deck, 0, 0);
      }
      // solar: water heaters on villas and blocks, panels on a few
      if ((typ === TYP.villa || typ === TYP.block || typ === TYP.bungalow) && rand01(seed, 77) < 0.16) {
        const pt = pointInside(ring, n0, seed, 78, 1.6, bb);
        if (pt) out.push(rand01(seed, 79) < 0.6 ? BPROP.solarHeater : BPROP.solarPanel, pt[0], pt[1], deck, Math.round(rand01(seed, 80) * 4) * 1.5708, 0);
      }
      if (rand01(seed, 81) < 0.18) {
        const pt = pointInside(ring, n0, seed, 82, 0.9, bb);
        if (pt) out.push(BPROP.dish, pt[0], pt[1], deck, rand01(seed, 83) * 6.28, 0);
      }
    }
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
            const [px, py] = at(B.margin + (B.doorBay + 0.5) * B.bw);
            out.push(BPROP.canopy, px, py, g + 2.32, heading, 0);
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
  if (out.n === 0) return null;
  if (decks.size) tanksOnDecks(out, p, s, centre, terrain, decks, ed);
  return { props: out.a.slice(0, out.n), count: out.n / 6, genMs: performance.now() - t0 };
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
