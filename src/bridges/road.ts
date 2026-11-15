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
import { lookOf, type RoadLook, type RoadMaterial } from '../roads/look';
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
  /** the city look (src/roads/look.ts RoadLook), and Clay's surface the look's material sets with it */
  look?: Record<string, unknown>;
  surface?: string;
  /** the sides (src/roads/sides.ts RoadSides) */
  sides?: { l?: unknown; r?: unknown };
  /** Clay's furniture: a raised median, bus stops at nodes, the bays' size */
  furniture?: { median?: boolean; busStops?: unknown; busStop?: unknown };
}
/** the keys of a road's data the bridge keeps */
export const ROAD_KEYS = ['class', 'lanes', 'laneWidth', 'shoulderWidth', 'oneWay', 'look', 'surface', 'sides', 'furniture'] as const;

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
    look: { material: MATERIAL_OF_LAYER[num(s.surface, 0)] ?? 'asphalt' },
    sides: { l: NO_SIDE, r: NO_SIDE },
  };
}

/** a bridge's road record: its own, or made from an older record's settings */
export function roadRecOf(def: Pick<BridgeDef, 'road' | 'settings' | 'name'>): BridgeRoadRec {
  if (def.road) return def.road;
  return roadFromSettings(def.settings as Record<string, unknown> | undefined, !!def.name?.startsWith('Footway'));
}

/** the road on a bridge, made whole (`id`: the bridge's, its look's variation) */
export function roadOf(def: Pick<BridgeDef, 'id' | 'road' | 'settings' | 'name'>): BridgeRoad {
  const rec = roadRecOf(def), data = rec as unknown as Record<string, unknown>;
  const profile = resolveRoadProfile({ ...data, class: isRoadClassId(rec.class) ? rec.class : 'residential' });
  const look = lookOf(def.id, data);
  const f = (rec.furniture ?? {}) as Record<string, unknown>;
  const sides = { l: rec.sides?.l ?? NO_SIDE, r: rec.sides?.r ?? NO_SIDE };
  return {
    profile, look, sides, median: f.median === true && profile.medianWidth > 0,
    stops: readBusStops(f), stop: f.busStop ? readBusStopConfig(f) : DEFAULT_BUS_STOP_CONFIG,
    hw: profile.carriagewayHalfWidth, shoulder: profile.shoulderWidth, spanL: sideSpan(sides.l), spanR: sideSpan(sides.r),
  };
}
