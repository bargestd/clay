// The road on a bridge (Kobina, 12 Nov 2026: "the road on top approach is shit. bring in the road settings since they
// work together ... widening the road widens the bridge, adding road infra like drains, side walk also does same"; 13
// Nov: "why is the pavement material only 2. did you check the drawn hand drawn road tool and it's options? i see no
// side walk controls and bus stop settings. look at the roads tool"). It is a drawn road's own data, as the Road tool
// keeps it on a road entity (src/editor/panels/roads.tsx): Clay's class, lanes, lane width, shoulder and one way
// (src/editor/vendor/roads/roadClasses.ts resolveRoadProfile), the city look (material, block paving, wear, paint:
// src/roads/look.ts), each side's kerb, footway, drain and verge in their order (src/roads/sides.ts), and the bus stops
// at its nodes (Clay's furniture: src/editor/vendor/roads/busStops.ts). The editor shows it with the Road tool's own
// bands; the bridge is as wide as it is.
//
// Pure data and arithmetic (no three.js): the generation workers build from it, the traffic's worker and the editor
// index the decks by it. A side's widths are worked out here as src/roads/sides.ts itemWidth does (that file reads
// Clay's furniture, which this must not pull into every worker).
import { ROAD_CLASSES, isRoadClassId, resolveRoadProfile, type RoadClassId, type RoadProfile } from '../editor/vendor/roads/roadClasses';
import { DEFAULT_BUS_STOP_CONFIG, readBusStopConfig, readBusStops, type BusStopConfig, type BusStopSpec } from '../editor/vendor/roads/busStops';
import { lookOf, seedOf, type RoadLook, type RoadMaterial } from '../roads/look';
import { CITY_CLASS, carriedLook, cityLook, citySeed } from '../roads/cityLook';
import type { RoadEdit } from '../roads/types';
import { L } from '../gen/roadKinds';
import type { BridgeDef } from './types';

/** a drawn road's data as a bridge keeps it (world.json `bridges[].road`; on the bridge's entity, its keys at the top of
 *  its data, where the Road tool's bands read and write them) */
export interface BridgeRoadRec {
  class?: RoadClassId;
  lanes?: number;
  laneWidth?: number;
  shoulderWidth?: number;
  oneWay?: boolean;
  /** what the road it carries is made of, as the city has it (tools/roads/bridgeseed.py, onelook.py): what the deck is
   *  made of while nothing says otherwise (unset: the city's asphalt) */
  base?: RoadMaterial;
  /** what is set of its own look (src/roads/look.ts RoadLook): the rest is the road's it carries (baseLook; Kobina, 18 Dec
   *  2026: "the bridge roads should be same as or inherit from regular roads not a special kind"), and Clay's surface */
  look?: Record<string, unknown>;
  surface?: string;
  /** the sides (src/roads/sides.ts RoadSides) */
  sides?: { l?: unknown; r?: unknown };
  /** Clay's furniture: a raised median, bus stops at nodes, the bays' size */
  furniture?: { median?: boolean; busStops?: unknown; busStop?: unknown };
}
/** the keys of a road's data the bridge keeps */
export const ROAD_KEYS = ['class', 'lanes', 'laneWidth', 'shoulderWidth', 'oneWay', 'base', 'look', 'surface', 'sides', 'furniture'] as const;

/** a side's widths: what is on, in its order (src/roads/sides.ts) */
interface SideRaw { order?: unknown; on?: Record<string, unknown>; curb?: Record<string, unknown>; footway?: Record<string, unknown>; drain?: Record<string, unknown>; plants?: Record<string, unknown> }
/** a kerb's width and a drain's walls (src/roads/sides.ts CURB_W, DRAIN_WALL) */
const CURB_W = 0.15;
const DRAIN_WALL: Record<string, number> = { u: 0.12, v: 0.15, storm: 0.3, closed: 0.1 };
const DRAIN_W: Record<string, number> = { u: 0.6, v: 0.9, storm: 3, closed: 0.6 };
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** how wide a side is, past the carriageway's shoulder (m) */
export function sideSpan(raw: unknown): number {
  const s = (raw && typeof raw === 'object' ? raw : {}) as SideRaw, on = s.on ?? {};
  let w = 0;
  if (on.curb === true) w += CURB_W;
  if (on.footway === true) w += Math.min(8, Math.max(0.5, num(s.footway?.w, 2.4)));
  if (on.drain === true) { const k = String(s.drain?.kind ?? 'u'); w += num(s.drain?.w, DRAIN_W[k] ?? 0.6) + 2 * (DRAIN_WALL[k] ?? 0.12); }
  if (on.plants === true) w += Math.min(8, Math.max(0.6, num(s.plants?.w, 1.6)));
  return w;
}

/** nothing on a side: what a bridge's road has until it is given more (a deck's edge is its rail) */
export const NO_SIDE = { on: { curb: false, footway: false, drain: false, plants: false } };

/** the road as the builders want it */
export interface BridgeRoad {
  profile: RoadProfile;
  look: RoadLook;
  /** each side as kept (src/roads/sides.ts readSide makes it whole), left and right as the bridge runs */
  sides: { l: unknown; r: unknown };
  median: boolean;
  stops: BusStopSpec[];
  stop: BusStopConfig;
  /** the carriageway's half width (lanes and median), the shoulder, and each side's span past it (m) */
  hw: number; shoulder: number; spanL: number; spanR: number;
}

/** the city's surface layers as the look's materials (an older record's `surface`) */
const MATERIAL_OF_LAYER: Record<number, RoadMaterial> = {
  [L.asphalt]: 'asphalt', [L.asphaltWorn]: 'asphaltWorn', [L.asphaltLight]: 'asphaltDusty', [L.concrete]: 'concrete', [L.concreteOld]: 'concreteOld',
  [L.pavers]: 'pavers', [L.laterite]: 'laterite', [L.gravel]: 'gravel',
};

/** (the packs' three asphalts were one road's luck of the draw: the city's is one, src/roads/look.ts CITY_ASPHALT) */
const cityOwn = (m: unknown): RoadMaterial => (m === undefined || m === 'asphalt' || m === 'asphaltDusty' ? 'asphaltWorn' : m as RoadMaterial);

/** a city bridge's record from before 18 Dec 2026, its deck's material copied into its look when it was made from the
 *  city's roads: what it was made from, not a look of its own */
export function withBase(road: BridgeRoadRec): BridgeRoadRec {
  const look = road.look;
  if (road.base !== undefined || !look || Object.keys(look).length !== 1 || look.material === undefined) return road;
  const { look: _l, ...rest } = road;
  return { ...rest, base: cityOwn(look.material) };
}

/** a road's data from an older record's settings (12 Nov: width, lanes, one way, a surface layer, sides of its own) */
export function roadFromSettings(st: Record<string, unknown> | undefined, footway = false): BridgeRoadRec {
  const s = st ?? {}, lanes = Math.max(1, Math.round(num(s.lanes, 2))), width = num(s.width, 7.3);
  const cls: RoadClassId = footway || width < 4 ? 'track' : lanes >= 4 ? 'arterial' : lanes <= 1 ? 'lane' : 'residential';
  const spec = ROAD_CLASSES[cls];
  return {
    class: cls,
    lanes: Math.min(spec.maxLanes, Math.max(spec.minLanes, lanes)),
    laneWidth: +(width / Math.min(spec.maxLanes, Math.max(spec.minLanes, lanes))).toFixed(3),
    shoulderWidth: 0,
    oneWay: s.oneway === true,
    base: cityOwn(MATERIAL_OF_LAYER[num(s.surface, 1)]),
    sides: { l: NO_SIDE, r: NO_SIDE },
  };
}

/** a bridge's road record: its own, or made from an older record's settings */
export function roadRecOf(def: Pick<BridgeDef, 'road' | 'settings' | 'name'>): BridgeRoadRec {
  if (def.road) return def.road;
  return roadFromSettings(def.settings as Record<string, unknown> | undefined, !!def.name?.startsWith('Footway'));
}

type LookDef = Pick<BridgeDef, 'id' | 'road' | 'settings' | 'name' | 'nodes' | 'ways' | 'carried'>;
/** the look a bridge's road has while nothing of its own is set: the city's for a road of its class there, with what was
 *  set on the city road it carries (`carried`: src/roads/cityLook.ts carriedLook) */
export function baseLook(def: LookDef): RoadLook {
  const rec = roadRecOf(def), m = def.nodes[def.nodes.length >> 1] ?? { x: 0, y: 0 }, way = def.ways?.[0];
  return {
    ...cityLook(CITY_CLASS[rec.class ?? 'residential'] ?? 11, m.x, m.y, way === undefined ? seedOf(def.id) : citySeed(way), rec.base),
    shoulder: 'same', ...def.carried,
  };
}

/** a bridge with the look set on the city road it carries, as the workers are given it: its road starts from it */
export function withCarried(d: BridgeDef, edits: readonly RoadEdit[]): BridgeDef {
  const m = d.nodes[d.nodes.length >> 1], look = m && carriedLook(edits, d.ways, m.x, m.y);
  return look ? { ...d, carried: look } : d;
}

/** the road on a bridge, made whole (`id`: the bridge's, its look's variation) */
export function roadOf(def: LookDef): BridgeRoad {
  const rec = roadRecOf(def), data = rec as unknown as Record<string, unknown>;
  const profile = resolveRoadProfile({ ...data, class: isRoadClassId(rec.class) ? rec.class : 'residential' });
  const look = lookOf(def.id, data, baseLook(def));
  const f = (rec.furniture ?? {}) as Record<string, unknown>;
  const sides = { l: rec.sides?.l ?? NO_SIDE, r: rec.sides?.r ?? NO_SIDE };
  return {
    profile, look, sides, median: f.median === true && profile.medianWidth > 0,
    stops: readBusStops(f), stop: f.busStop ? readBusStopConfig(f) : DEFAULT_BUS_STOP_CONFIG,
    hw: profile.carriagewayHalfWidth, shoulder: profile.shoulderWidth, spanL: sideSpan(sides.l), spanR: sideSpan(sides.r),
  };
}
