// The placed lights as they are kept, edited and saved, and the one set of functions the panel and an agent both call
// (docs/research/placeable-lights README decisions 6 to 9; Kobina, 27 Dec 2026: "placeable lights of different types that can be used
// by AI agent and human alike", "entities with lights should have their lights customisable").
//
//   const book = new LightBook(host);
//   book.describe()                               every field: its unit, what it may be, what it does
//   book.kinds()                                  the ready-made lights
//   book.place([{ kind: 'porch_tube', at_m: [2, 1, 2.6] }])     east, north, up
//   book.set([{ id: 'light-3', lumens: 1200 }, { id: 'kiosk-1/tube', kelvin: 3000 }])     an entity's light: that copy alone
//   book.set([...], { on: 'model' })              the model's own light: every copy that has not its own value
//   book.revert(['kiosk-1/tube'], ['kelvin'])     back to the model's; book.apply(['kiosk-1/tube']) the copy's made the model's
//   book.list({ near_m: [0, 0, 1], within_m: 10 }), book.remove(ids), book.measure({ at_m, facing })
//
// Every write is checked whole before any of it is done: one bad field, and nothing changes; the answer says which, and what
// would have done. A number out of its range is brought into it and said so. Edits only: nothing here runs in a frame; the
// records are made in wasm (accra-lights placed.rs).

import { LAMPS, LAMP_NAMES, MOUNTS, footing, lampBack, poleTo, stands, type LampName, type Mount } from './fixtures';

export type LightType = 'point' | 'spot' | 'tube' | 'panel' | 'disc' | 'road';
/** in the order of placed.rs */
export const TYPES: LightType[] = ['point', 'spot', 'tube', 'panel', 'disc', 'road'];
export const BEHAVIOURS = ['steady', 'voltage_sag', 'failing_tube', 'flame', 'battery', 'sodium_warm_up', 'generator'] as const;
export type Behaviour = (typeof BEHAVIOURS)[number];
export type Vec3 = [number, number, number];

export interface LightDoc {
  id: string; name: string; kind: string; type: LightType;
  /** east, north, up */
  at_m: Vec3;
  lumens: number; kelvin: number; colour: string;
  /** how strong what it bounces off a room's walls is: 1 as in life */
  bounce: number;
  reach_m: number;
  bearing_deg: number; down_deg: number; roll_deg: number;
  beam_full_deg: number; beam_gone_deg: number;
  length_m: number; height_m: number; bulb_radius_m: number;
  /** where its light stops: found from what it is fixed to, or never */
  stop: 'auto' | 'none';
  lit: 'night' | 'always' | 'hours'; from_h: number; to_h: number;
  behaviour: Behaviour; behaviour_amount: number;
  shadow: boolean; glow: boolean; body: boolean; hidden: boolean;
  power_area: string;
  /** the lamp it is (fixtures.ts), what holds it, how long that is, and the lamp's own colour ('': as made) */
  lamp: LampName; mount: Mount; mount_m: number; finish: string;
  /** where its light stops as last found: the plane (its way out and how far, east north up) and the place it was found from;
   *  of no use once the light has moved. Never written by hand (`fix`) */
  fixed?: Fixed;
}
export type Fixed = [number, number, number, number, number, number, number];
type Key = keyof LightDoc;

interface Field { label: string; unit?: string; min?: number; max?: number; step?: number; of?: readonly string[]; what: string; group: string; types?: LightType[]; log?: boolean }
const AIMED: LightType[] = ['spot', 'tube', 'panel', 'disc', 'road'];
/** what each field is: the panel is drawn from this and an agent reads it */
export const FIELDS: Partial<Record<Key, Field>> = {
  name: { label: 'Name', what: 'Its name in the list.', group: 'light' },
  type: { label: 'Shape', of: TYPES, what: 'point: all round. spot: a cone. tube: a line. panel: a rectangle. disc: a round face. road: an even patch, long along the road.', group: 'light' },
  lumens: { label: 'Light', unit: 'lm', min: 1, max: 60000, log: true, what: 'All the light it gives. A 9 W bulb is 806, a 1.2 m tube 2,500, a street lamp 14,200.', group: 'light' },
  kelvin: { label: 'Colour temperature', unit: 'K', min: 1000, max: 12000, step: 50, what: 'Lower is more orange: flame 1,850, warm bulb 3,000, daylight tube 6,500. Used when colour is empty.', group: 'light' },
  colour: { label: 'Own colour', what: "'#rrggbb', or '' to use the temperature.", group: 'light' },
  reach_m: { label: 'Reach', unit: 'm', min: 0.5, max: 80, step: 0.1, what: 'Its light is gone there. The cost is the pixels inside it.', group: 'light' },
  bounce: { label: 'Bounced light', min: 0, max: 3, step: 0.05, what: 'How strong its light is after it comes back off the walls of a room (rooms only). 1 is as in life, 0 none.', group: 'light' },
  at_m: { label: 'Place', unit: 'm', what: 'East, north and up.', group: 'where' },
  bearing_deg: { label: 'Faces', unit: '° from north', min: 0, max: 360, step: 1, what: 'The way it faces, clockwise from north.', group: 'where', types: AIMED },
  down_deg: { label: 'Looks down', unit: '°', min: -90, max: 90, step: 0.5, what: '90 is straight down, 0 level, -90 straight up.', group: 'where', types: AIMED },
  roll_deg: { label: 'Turned', unit: '°', min: -180, max: 180, step: 1, what: 'Turned about the way it faces: a tube at 0 lies level.', group: 'where', types: ['tube', 'panel', 'road'] },
  beam_full_deg: { label: 'Full to', unit: '°', min: 0, max: 88, step: 0.5, what: 'Full light within this angle of the middle.', group: 'shape', types: ['spot'] },
  beam_gone_deg: { label: 'Gone at', unit: '°', min: 1, max: 89, step: 0.5, what: 'No light past this angle.', group: 'shape', types: ['spot'] },
  length_m: { label: 'Length or width', unit: 'm', min: 0.02, max: 12, step: 0.01, what: "A tube's length, a panel's width, a disc's diameter.", group: 'shape', types: ['tube', 'panel', 'disc'] },
  height_m: { label: 'Height', unit: 'm', min: 0.02, max: 8, step: 0.01, what: "A panel's other side.", group: 'shape', types: ['panel'] },
  bulb_radius_m: { label: 'Bulb radius', unit: 'm', min: 0.01, max: 0.5, step: 0.005, what: 'Of the bulb or the tube.', group: 'shape', types: ['point', 'spot', 'tube', 'road'] },
  stop: { label: 'Stops at what it is fixed to', of: ['auto', 'none'], what: 'auto: no light passes the wall, floor or ceiling it is on.', group: 'shadow' },
  shadow: { label: 'May throw a shadow', what: 'High and Ultra draw a few, for the lights that light most of the view.', group: 'shadow' },
  lit: { label: 'Lit', of: ['night', 'always', 'hours'], what: 'hours: from from_h to to_h.', group: 'when' },
  from_h: { label: 'From', unit: 'h', min: 0, max: 24, step: 0.25, what: 'Hour of the day it goes on.', group: 'when' },
  to_h: { label: 'To', unit: 'h', min: 0, max: 24, step: 0.25, what: 'Hour it goes off; may be past midnight.', group: 'when' },
  behaviour: { label: 'Burns', of: BEHAVIOURS, what: 'How its light varies.', group: 'when' },
  behaviour_amount: { label: 'How much', min: 0, max: 2, step: 0.05, what: '1 is usual.', group: 'when' },
  power_area: { label: 'Power area', what: 'Kept for the power cuts, which are not built yet.', group: 'when' },
  lamp: { label: 'Lamp', of: LAMP_NAMES, what: Object.entries(LAMPS).map(([k, v]) => `${k}: ${v.label}`).join('. ') + '.', group: 'lamp' },
  mount: { label: 'Held by', of: MOUNTS, what: 'fixed: on the surface. cord, stem: hung from above. arm: out from a wall. pole, tripod: down to the ground.', group: 'lamp' },
  mount_m: { label: 'How long', unit: 'm', min: 0.02, max: 30, step: 0.01, what: "The cord's, the arm's or the pole's length. A pole's follows the lamp as it is moved, so its foot stays on the ground.", group: 'lamp' },
  finish: { label: 'Its own colour', what: "Of the lamp's case and pole: '#rrggbb', or '' as made.", group: 'lamp' },
  glow: { label: 'Glow', what: 'The halo an eye sees round it.', group: 'look' },
  body: { label: 'Draw the lamp', what: 'Its bulb, tube or panel drawn. Off where a model has its own.', group: 'look' },
  hidden: { label: 'Hidden', what: 'Not lit, but kept.', group: 'look' },
};

export const LIGHT_DEFAULT: Omit<LightDoc, 'id'> = {
  name: 'Light', kind: 'custom', type: 'point', at_m: [0, 0, 2.4], lumens: 806, kelvin: 3000, colour: '', bounce: 1, reach_m: 9, bearing_deg: 0, down_deg: 90, roll_deg: 0,
  beam_full_deg: 25, beam_gone_deg: 45, length_m: 1.2, height_m: 0.3, bulb_radius_m: 0.03, stop: 'auto', lit: 'night', from_h: 18, to_h: 23,
  behaviour: 'steady', behaviour_amount: 1, shadow: true, glow: true, body: true, hidden: false, power_area: '',
  lamp: 'none', mount: 'none', mount_m: 0.3, finish: '',
};

/** a ready-made light: what it sets, how high it is put over the ground, and whether its numbers have a source (accra-night.md) */
export interface Kind { label: string; up_m: number; from: 'source' | 'estimate'; set: Partial<LightDoc> }
const night = (from_h: number, to_h: number) => ({ lit: 'hours' as const, from_h, to_h });
export const KINDS: Record<string, Kind> = {
  led_bulb: { label: 'LED bulb, daylight', up_m: 2.4, from: 'source', set: { lamp: 'onion_bulb', mount: 'fixed', type: 'point', lumens: 806, kelvin: 6500, reach_m: 9, bulb_radius_m: 0.03, ...night(18, 23), behaviour: 'voltage_sag' } },
  warm_bulb: { label: 'LED bulb, warm', up_m: 2.4, from: 'estimate', set: { lamp: 'onion_bulb', mount: 'fixed', type: 'point', lumens: 800, kelvin: 3000, reach_m: 9, bulb_radius_m: 0.03, ...night(18, 23), behaviour: 'voltage_sag' } },
  compact_fluorescent: { label: 'Spiral fluorescent bulb, 23 W', up_m: 2.4, from: 'estimate', set: { lamp: 'spiral_bulb', mount: 'cord', mount_m: 0.4, type: 'point', lumens: 1450, kelvin: 6500, reach_m: 11, bulb_radius_m: 0.03, ...night(18, 23), behaviour: 'voltage_sag' } },
  porch_tube: { label: 'Porch tube, 1.2 m', up_m: 2.6, from: 'source', set: { lamp: 'batten', mount: 'fixed', type: 'tube', lumens: 2500, kelvin: 6200, reach_m: 13, length_m: 1.2, bulb_radius_m: 0.013 } },
  failing_tube: { label: 'Porch tube, failing', up_m: 2.6, from: 'estimate', set: { lamp: 'batten', mount: 'fixed', type: 'tube', lumens: 1900, kelvin: 6200, reach_m: 12, length_m: 1.2, bulb_radius_m: 0.013, behaviour: 'failing_tube' } },
  kiosk_tube: { label: 'Kiosk LED tube', up_m: 2.2, from: 'estimate', set: { lamp: 'bare_tube', mount: 'fixed', type: 'tube', lumens: 1800, kelvin: 6500, reach_m: 10, length_m: 1.2, bulb_radius_m: 0.013, ...night(18, 22), behaviour: 'voltage_sag' } },
  gate_panel: { label: 'Gate canopy light', up_m: 4, from: 'estimate', set: { lamp: 'flat_square', mount: 'fixed', type: 'panel', lumens: 4000, kelvin: 5000, reach_m: 14, length_m: 1.2, height_m: 0.3, behaviour: 'generator' } },
  security_flood: { label: 'Security flood, 50 W', up_m: 4, from: 'source', set: { lamp: 'flood', mount: 'arm', mount_m: 0.12, type: 'panel', lumens: 6000, kelvin: 6500, reach_m: 24, length_m: 0.26, height_m: 0.17, down_deg: 45 } },
  seller_lamp: { label: "Seller's LED lamp", up_m: 0.6, from: 'source', set: { type: 'disc', lumens: 40, kelvin: 6500, reach_m: 3.5, length_m: 0.08, ...night(18, 1), behaviour: 'battery' } },
  seller_torch: { label: "Seller's torch", up_m: 1, from: 'estimate', set: { lamp: 'slim_torch', type: 'spot', lumens: 100, kelvin: 6500, reach_m: 7, beam_full_deg: 8, beam_gone_deg: 22, bulb_radius_m: 0.02, ...night(18, 1), behaviour: 'battery' } },
  lantern: { label: 'Bobo (kerosene lantern)', up_m: 0.7, from: 'source', set: { type: 'point', lumens: 45, kelvin: 1850, reach_m: 4, bulb_radius_m: 0.015, ...night(18, 1), behaviour: 'flame' } },
  pressure_lantern: { label: 'Pressure lantern', up_m: 1, from: 'source', set: { type: 'point', lumens: 800, kelvin: 4000, reach_m: 9, bulb_radius_m: 0.03, ...night(18, 1), behaviour: 'flame', behaviour_amount: 0.3 } },
  charcoal: { label: 'Charcoal grill', up_m: 0.7, from: 'estimate', set: { type: 'disc', lumens: 20, kelvin: 1200, reach_m: 2.5, length_m: 0.4, down_deg: -90, ...night(17, 1), behaviour: 'flame', glow: false } },
  sachet_pile: { label: 'Lit water sachets', up_m: 0.8, from: 'estimate', set: { type: 'point', lumens: 30, kelvin: 7000, reach_m: 3.5, bulb_radius_m: 0.15, ...night(18, 1), behaviour: 'battery', glow: false } },
  sodium_street: { label: 'Street lamp, sodium', up_m: 10, from: 'source', set: { type: 'road', lumens: 20000, kelvin: 2000, colour: '#ffb559', reach_m: 34, bulb_radius_m: 0.1, down_deg: 90, behaviour: 'sodium_warm_up' } },
  led_street: { label: 'Street lamp, LED 100 W', up_m: 9, from: 'source', set: { type: 'road', lumens: 14200, kelvin: 4000, reach_m: 32, bulb_radius_m: 0.1, down_deg: 90 } },
  solar_street: { label: 'Street lamp, solar', up_m: 6, from: 'estimate', set: { type: 'road', lumens: 4000, kelvin: 6000, reach_m: 22, bulb_radius_m: 0.1, down_deg: 90, ...night(18, 6), behaviour: 'battery' } },
  fuel_canopy: { label: 'Fuel canopy, 100 W', up_m: 5, from: 'source', set: { lamp: 'recessed_square', mount: 'fixed', type: 'panel', lumens: 14933, kelvin: 4000, reach_m: 24, length_m: 0.405, height_m: 0.405, behaviour: 'generator' } },
  canopy_strip: { label: 'Red canopy strip, 3 m', up_m: 5, from: 'estimate', set: { type: 'tube', lumens: 900, colour: '#ff2010', reach_m: 9, length_m: 3, bulb_radius_m: 0.01, behaviour: 'generator' } },
  billboard_flood: { label: 'Billboard arm flood', up_m: 4, from: 'source', set: { lamp: 'flood', mount: 'arm', mount_m: 0.6, type: 'panel', lumens: 6000, kelvin: 4000, reach_m: 20, length_m: 0.26, height_m: 0.17, down_deg: -35, ...night(18, 0) } },
  digital_billboard: { label: 'Digital billboard, 6 × 3 m', up_m: 5, from: 'source', set: { type: 'panel', lumens: 17000, kelvin: 6500, reach_m: 32, length_m: 6, height_m: 3, down_deg: 0, glow: false } },
  shop_sign: { label: 'Backlit shop sign', up_m: 3.5, from: 'estimate', set: { type: 'panel', lumens: 1900, kelvin: 6500, reach_m: 13, length_m: 3, height_m: 1, down_deg: 0, glow: false, ...night(18, 23) } },
  festoon_bulb: { label: 'Festoon bulb', up_m: 2.8, from: 'source', set: { type: 'point', lumens: 40, kelvin: 2700, reach_m: 3.5, bulb_radius_m: 0.03, shadow: false, ...night(18, 1) } },
  bar_wash: { label: 'Bar colour wash', up_m: 2.5, from: 'estimate', set: { lamp: 'flood', mount: 'arm', mount_m: 0.12, type: 'panel', lumens: 1000, colour: '#3a3cff', reach_m: 9, length_m: 0.2, height_m: 0.15, down_deg: 20, ...night(18, 1) } },
  pitch_flood: { label: 'Pitch flood, 200 W', up_m: 12, from: 'estimate', set: { type: 'spot', lumens: 24000, kelvin: 5000, reach_m: 60, beam_full_deg: 18, beam_gone_deg: 38, bulb_radius_m: 0.15, down_deg: 40, ...night(18, 22) } },
  site_flood: { label: 'Building-site flood', up_m: 3, from: 'source', set: { lamp: 'flood', mount: 'tripod', mount_m: 3, type: 'panel', lumens: 6000, kelvin: 6500, reach_m: 24, length_m: 0.26, height_m: 0.17, down_deg: 35, behaviour: 'generator' } },
  // the lamps of a house, a shop and a yard (27 Dec 2026). Lumens: an ordinary one of its kind and size
  double_tube: { label: 'Two tubes on a batten, 1.2 m', up_m: 2.6, from: 'estimate', set: { type: 'tube', lumens: 5000, kelvin: 6500, reach_m: 16, length_m: 1.2, bulb_radius_m: 0.013, lamp: 'double_batten', mount: 'fixed' } },
  flat_round: { label: 'Flat LED, round, 18 W', up_m: 2.7, from: 'estimate', set: { type: 'disc', lumens: 1500, kelvin: 6000, reach_m: 11, length_m: 0.22, lamp: 'flat_round', mount: 'fixed' } },
  flat_square: { label: 'Flat LED, square, 24 W', up_m: 2.7, from: 'estimate', set: { type: 'panel', lumens: 2000, kelvin: 6000, reach_m: 12, length_m: 0.3, height_m: 0.3, lamp: 'flat_square', mount: 'fixed' } },
  recessed_round: { label: 'Recessed, round, 12 W', up_m: 2.7, from: 'estimate', set: { type: 'disc', lumens: 960, kelvin: 4000, reach_m: 9, length_m: 0.15, lamp: 'recessed_round', mount: 'fixed' } },
  recessed_square: { label: 'Recessed, square, 18 W', up_m: 2.7, from: 'estimate', set: { type: 'panel', lumens: 1440, kelvin: 4000, reach_m: 11, length_m: 0.2, height_m: 0.2, lamp: 'recessed_square', mount: 'fixed' } },
  ceiling_dome: { label: 'Glass dome ceiling light', up_m: 2.7, from: 'estimate', set: { type: 'disc', lumens: 1200, kelvin: 3000, reach_m: 10, length_m: 0.32, lamp: 'glass_dome', mount: 'fixed' } },
  bulkhead: { label: 'Bulkhead wall light', up_m: 2.2, from: 'estimate', set: { type: 'disc', lumens: 700, kelvin: 4000, reach_m: 8, length_m: 0.2, lamp: 'bulkhead', mount: 'fixed' } },
  globe_pendant: { label: 'Glass globe on a stem', up_m: 2.3, from: 'estimate', set: { type: 'point', lumens: 1000, kelvin: 2900, reach_m: 10, bulb_radius_m: 0.125, lamp: 'globe', mount: 'stem', mount_m: 0.45 } },
  pier_globe: { label: 'Gate pier globe', up_m: 2.6, from: 'estimate', set: { type: 'point', lumens: 800, kelvin: 3000, reach_m: 9, bulb_radius_m: 0.1, lamp: 'globe', mount: 'fixed', down_deg: -90 } },
  woven_pendant: { label: 'Woven basket pendant', up_m: 2.1, from: 'estimate', set: { type: 'spot', lumens: 600, kelvin: 2700, reach_m: 8, beam_full_deg: 48, beam_gone_deg: 78, bulb_radius_m: 0.03, lamp: 'woven_shade', mount: 'cord', mount_m: 0.6 } },
  enamel_pendant: { label: 'Enamel shade pendant', up_m: 2.2, from: 'estimate', set: { type: 'spot', lumens: 750, kelvin: 3000, reach_m: 9, beam_full_deg: 50, beam_gone_deg: 80, bulb_radius_m: 0.03, lamp: 'enamel_shade', mount: 'cord', mount_m: 0.6 } },
  chandelier: { label: 'Chandelier, six candles', up_m: 2.4, from: 'estimate', set: { type: 'point', lumens: 2400, kelvin: 2700, reach_m: 13, bulb_radius_m: 0.2, lamp: 'chandelier', mount: 'stem', mount_m: 0.35 } },
  pole_flood: { label: 'Flood on a pole, 100 W', up_m: 5, from: 'estimate', set: { type: 'panel', lumens: 11000, kelvin: 5700, reach_m: 28, length_m: 0.34, height_m: 0.24, down_deg: 45, lamp: 'flood', mount: 'pole', mount_m: 5 } },
  twin_flood: { label: 'Two floods on a pole', up_m: 6, from: 'estimate', set: { type: 'panel', lumens: 20000, kelvin: 5700, reach_m: 34, length_m: 0.8, height_m: 0.24, down_deg: 45, lamp: 'twin_flood', mount: 'pole', mount_m: 6 } },
  pitch_mast: { label: 'Pitch mast, four floods', up_m: 10, from: 'estimate', set: { type: 'panel', lumens: 60000, kelvin: 5700, reach_m: 60, length_m: 1.3, height_m: 1, down_deg: 40, lamp: 'quad_flood', mount: 'pole', mount_m: 10, ...night(18, 22) } },
  stadium_flood: { label: 'Large LED flood, 400 W', up_m: 8, from: 'estimate', set: { type: 'panel', lumens: 52000, kelvin: 5700, reach_m: 55, length_m: 0.6, height_m: 0.5, down_deg: 40, lamp: 'stadium_flood', mount: 'pole', mount_m: 8 } },
  work_light: { label: 'Halogen work light, 500 W', up_m: 1.8, from: 'estimate', set: { type: 'panel', lumens: 9500, kelvin: 2950, reach_m: 22, length_m: 0.22, height_m: 0.16, down_deg: 15, lamp: 'work_light', mount: 'tripod', mount_m: 1.8 } },
  slim_torch: { label: 'Torch, slim black', up_m: 1, from: 'estimate', set: { type: 'spot', lumens: 300, kelvin: 6000, reach_m: 25, beam_full_deg: 4, beam_gone_deg: 16, bulb_radius_m: 0.0125, down_deg: 0, lamp: 'slim_torch', behaviour: 'battery' } },
  metal_torch: { label: 'Torch, worn metal', up_m: 1, from: 'estimate', set: { type: 'spot', lumens: 120, kelvin: 3400, reach_m: 18, beam_full_deg: 5, beam_gone_deg: 20, bulb_radius_m: 0.0255, down_deg: 0, lamp: 'metal_torch', behaviour: 'battery' } },
};

/** a light a model carries: its place from the model's own (east, north, up before the model is turned), its id kept for good */
export type ModelLight = Omit<LightDoc, 'id'> & { id: string };
export interface LightModel { label: string; lights: ModelLight[] }
/** a placed copy: what it changes of the model's lights, field by field, and nothing else */
export interface LitEntity { id: string; model: string; at_m: Vec3; turn_deg: number; /** stretched along its own east, north and up */ scale?: Vec3; road?: string; changes: Record<string, Partial<LightDoc>> }
/** a road's lamps: the share that work */
export interface LampRoad { label: string; working_share: number }

export interface Surface { point: Vec3; normal: Vec3 }
export interface LightHost {
  /** the nearest surface within so far of a place (none: null) */
  surface(at: Vec3, within: number): Surface | null;
  /** lux on a surface facing so, from the lights as they are drawn, with the lights that give the most */
  measure(at: Vec3, facing: Vec3): { lux: number; from: { key: number; lux: number }[] };
  changed(): void;
  /** how high the ground is there (none: a pole keeps the length it was given) */
  ground?(x: number, y: number): number | null;
}
/** what a write did */
export interface Wrote { ok: boolean; ids: string[]; adjusted: string[]; refused: string[] }
export interface SavedLights { version: 1; lights: Partial<LightDoc>[]; models: Record<string, LightModel>; entities: LitEntity[]; roads: Record<string, LampRoad> }

/** as world.json keeps them: the entities are the city's own copies, each with its changes, and a road's share is with the road */
export interface WorldLights { version: 1; lights: Partial<LightDoc>[]; models: Record<string, LightModel> }

/** numbers a light as it is handed to wasm (accra-lights placed.rs DEF) */
export const DEF = 41;
const FIXED: Key[] = ['id', 'kind'];
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
const clone = <T>(v: T): T => structuredClone(v);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export class LightBook {
  lights: LightDoc[] = [];
  models: Record<string, LightModel> = {};
  entities: LitEntity[] = [];
  roads: Record<string, LampRoad> = {};
  /** only these are lit (the editor's Solo); empty: all */
  solo: string[] = [];
  /** where lights burn just now (m east, m north), none: everywhere (the editor's isolated blocks) */
  sight: ((x: number, y: number) => boolean) | null = null;
  /** while scripts run (src/script/run.ts): what they changed of a light, shown and never kept */
  playing: ReadonlyMap<string, { off?: boolean; power?: number; colour?: string }> | null = null;
  private readonly past: string[] = [];
  private readonly ahead: string[] = [];
  private readonly planes = new Map<string, { of: string; plane: [number, number, number, number] | null }>();

  constructor(private readonly host: LightHost) {}

  // ------------------------------------------------------------------ reading
  describe(): Record<string, unknown> { return clone(FIELDS) as Record<string, unknown>; }
  kinds(): { kind: string; label: string; up_m: number; numbers: string; sets: Partial<LightDoc> }[] {
    return Object.entries(KINDS).map(([kind, k]) => ({ kind, label: k.label, up_m: k.up_m, numbers: k.from, sets: clone(k.set) }));
  }
  /** a light by its id; an entity's (`entity/light`) with the copy's changes over the model's, in the world */
  get(id: string): LightDoc | null {
    const [e, m] = this.parts(id);
    if (!e) return this.lights.find((l) => l.id === id) ?? null;
    return m ? this.placed(e, m) : null;
  }
  /** the fields a copy has of its own */
  changesOf(id: string): Partial<LightDoc> { const [e, m] = this.parts(id); return e && m ? e.changes[m.id] ?? {} : {}; }
  all(): LightDoc[] {
    return [...this.lights, ...this.entities.flatMap((e) => (this.models[e.model]?.lights ?? []).map((m) => this.placed(e, m)))];
  }
  list(o: { kind?: string; type?: LightType; near_m?: Vec3; within_m?: number } = {}): LightDoc[] {
    return clone(this.all().filter((l) => (!o.kind || l.kind === o.kind) && (!o.type || l.type === o.type)
      && (!o.near_m || Math.hypot(...l.at_m.map((v, i) => v - o.near_m![i])) <= (o.within_m ?? 10))));
  }
  /** a street lamp that does not work: its road's share, the same lamps every time */
  dead(id: string): boolean {
    const [e] = this.parts(id), r = e?.road ? this.roads[e.road] : undefined;
    return !!r && (hash(e!.id) % 1000) / 1000 >= r.working_share;
  }
  measure(o: { at_m: Vec3; facing?: Vec3 }): { lux: number; from: { id: string; lux: number }[]; note: string } {
    const m = this.host.measure(o.at_m, o.facing ?? [0, 0, 1]), ids = new Map(this.all().map((l) => [this.key(l.id), l.id]));
    return { lux: +m.lux.toFixed(2), from: m.from.map((f) => ({ id: ids.get(f.key) ?? '?', lux: +f.lux.toFixed(2) })), note: 'Light straight from the lamps. What stands in between is not counted.' };
  }

  // ------------------------------------------------------------------ writing
  place(list: (Partial<LightDoc> & { kind?: string })[]): Wrote {
    const out = this.wrote(), made: LightDoc[] = [];
    list.forEach((raw, i) => {
      const { kind: k, ...o } = raw, where = `light ${i + 1}`;
      if (k !== undefined && k !== 'custom' && !KINDS[k]) { out.refused.push(`${where}: no kind '${k}'. One of: ${Object.keys(KINDS).join(', ')}`); return; }
      if (!o.at_m) { out.refused.push(`${where}: at_m is needed: [east, north, up] in metres`); return; }
      if (o.id !== undefined && (this.get(o.id) || made.some((m) => m.id === o.id) || o.id.includes('/'))) { out.refused.push(`${where}: the id '${o.id}' is taken or has a '/'`); return; }
      const kind = KINDS[k ?? ''], { id, ...rest } = o, v = this.check(rest, where, out);
      const l: LightDoc = { id: id ?? this.fresh(made), ...clone(LIGHT_DEFAULT), ...(kind ? { ...clone(kind.set), kind: k!, name: kind.label } : {}), ...v };
      if (o.mount_m === undefined) this.foot(l, l, this.host.ground?.(l.at_m[0], l.at_m[1]));
      made.push(l);
    });
    return this.done(out, () => { this.lights.push(...made); out.ids = made.map((m) => m.id); });
  }

  /** lights a model carries from now on (their places in the model's own frame), on every copy */
  addToModel(model: string, label: string, list: (Partial<LightDoc> & { kind?: string })[]): Wrote {
    const out = this.wrote(), had = this.models[model]?.lights ?? [], made: ModelLight[] = [];
    list.forEach((raw, i) => {
      const { kind: k, id, ...o } = raw, kind = KINDS[k ?? ''], where = `light ${i + 1}`;
      if (k !== undefined && k !== 'custom' && !kind) { out.refused.push(`${where}: no kind '${k}'. One of: ${Object.keys(KINDS).join(', ')}`); return; }
      if (!o.at_m) { out.refused.push(`${where}: at_m is needed: [east, north, up] of the model's foot, in metres`); return; }
      if (id !== undefined && (id.includes('/') || [...had, ...made].some((l) => l.id === id))) { out.refused.push(`${where}: the id '${id}' is taken or has a '/'`); return; }
      let n = 1;
      while ([...had, ...made].some((l) => l.id === `light-${n}`)) n++;
      made.push({ ...clone(LIGHT_DEFAULT), ...(kind ? { ...clone(kind.set), kind: k!, name: kind.label } : {}), ...this.check(o, where, out), id: id ?? `light-${n}` });
    });
    return this.done(out, () => { (this.models[model] ??= { label, lights: [] }).lights.push(...made); out.ids = made.map((l) => l.id); });
  }

  /** a light as an editor's row has it, in place of the one with its id (new: added); no step, and nobody is told */
  /** `l` moved by hand from where `was` had it: its pole as long as it takes to stand where it stood, on the ground or on what it was put on */
  carried(l: LightDoc, was: LightDoc): LightDoc {
    const g = this.host.ground;
    if (!g || !stands(l)) return l;
    if (l.at_m.every((v, i) => Math.abs(v - was.at_m[i]) < 2e-3)) return { ...l, mount_m: was.mount_m };
    const now = g(l.at_m[0], l.at_m[1]), then = g(was.at_m[0], was.at_m[1]);
    return now === null || then === null ? l : { ...l, mount_m: poleTo(l, footing(was, then, now)) };
  }
  put(l: LightDoc): void { const i = this.lights.findIndex((x) => x.id === l.id); if (i < 0) this.lights.push(clone(l)); else this.lights[i] = clone(l); }
  drop(id: string): void { this.lights = this.lights.filter((l) => l.id !== id); }
  /** a light taken out of a model: every copy loses it */
  removeFromModel(model: string, ids: string[]): Wrote {
    const out = this.wrote(), m = this.models[model];
    if (!m) out.refused.push(`no model '${model}' carries lights`);
    out.ids = ids;
    return this.done(out, () => { m.lights = m.lights.filter((l) => !ids.includes(l.id)); for (const e of this.entities) if (e.model === model) for (const id of ids) delete e.changes[id]; });
  }

  /** `on: 'model'` writes an entity's light to its model: every copy that has no value of its own there follows */
  set(list: (Partial<LightDoc> & { id: string })[], o: { on?: 'copy' | 'model' } = {}): Wrote {
    const out = this.wrote(), todo: (() => void)[] = [];
    for (const { id, ...own } of list) {
      // (a kind chosen: all it sets, and what is given besides over it)
      const k = KINDS[own.kind ?? ''], raw = k ? { ...clone(k.set), name: k.label, ...own } : own;
      const [e, m] = this.parts(id), l = e ? null : this.lights.find((x) => x.id === id);
      if (!l && !m) { out.refused.push(`no light '${id}'. list() has their ids`); continue; }
      const v = this.check(raw, id, out);
      out.ids.push(id);
      // (its pole's foot stays on the ground)
      if (own.mount_m === undefined && ['at_m', 'down_deg', 'mount', 'lamp'].some((f) => f in v)) {
        const was = l ?? this.placed(e!, m!), now = { ...was, ...v } as LightDoc, g = e ? e.at_m[2] : this.host.ground?.(now.at_m[0], now.at_m[1]);
        if (g !== null && g !== undefined) this.foot(now, v, footing(was, e ? g : this.host.ground!(was.at_m[0], was.at_m[1]) ?? g, g));
      }
      if (l) todo.push(() => Object.assign(l, v));
      else todo.push(() => {
        // (a place and a bearing are kept from the entity, so it can be moved and turned with its lights)
        if (v.at_m) v.at_m = this.into(e!, v.at_m);
        if (v.bearing_deg !== undefined) v.bearing_deg = wrap(v.bearing_deg - e!.turn_deg);
        if (o.on === 'model') {
          Object.assign(m!, v);
          for (const k of Object.keys(v)) delete e!.changes[m!.id]?.[k as Key];
        } else {
          const c = (e!.changes[m!.id] ??= {}) as Record<string, unknown>;
          for (const [k, x] of Object.entries(v)) if (same(x, m![k as Key])) delete c[k]; else c[k] = x;
          if (!Object.keys(c).length) delete e!.changes[m!.id];
        }
      });
    }
    return this.done(out, () => todo.forEach((f) => f()));
  }
  /** a copy's fields back to the model's (none named: all) */
  revert(ids: string[], fields?: Key[]): Wrote {
    return this.each(ids, (e, m) => { if (!fields) delete e.changes[m.id]; else for (const k of fields) delete e.changes[m.id]?.[k]; });
  }
  /** a copy's fields made the model's */
  apply(ids: string[], fields?: Key[]): Wrote {
    return this.each(ids, (e, m) => {
      const c = e.changes[m.id] ?? {};
      for (const k of (fields ?? Object.keys(c)) as Key[]) if (k in c) { Object.assign(m, { [k]: c[k] }); delete c[k]; }
      if (!Object.keys(c).length) delete e.changes[m.id];
    });
  }
  remove(ids: string[]): Wrote {
    const out = this.wrote();
    for (const id of ids) if (!this.lights.some((l) => l.id === id)) out.refused.push(id.includes('/') ? `'${id}' is its entity's: set hidden: true` : `no light '${id}'`);
    out.ids = ids;
    return this.done(out, () => { this.lights = this.lights.filter((l) => !ids.includes(l.id)); });
  }
  duplicate(ids: string[]): Wrote {
    return this.place(ids.flatMap((id) => { const l = this.get(id); if (!l) return []; const { id: _, fixed: _f, ...o } = clone(l); return [{ ...o, at_m: [o.at_m[0] + 0.6, o.at_m[1], o.at_m[2]] as Vec3 }]; }));
  }
  setRoad(id: string, working_share: number): Wrote {
    const out = this.wrote();
    if (!this.roads[id]) out.refused.push(`no road '${id}'. One of: ${Object.keys(this.roads).join(', ')}`);
    else if (!(working_share >= 0 && working_share <= 1)) out.refused.push('working_share: 0 to 1');
    return this.done(out, () => { this.roads[id].working_share = working_share; });
  }

  // ------------------------------------------------------------------ keeping
  save(): SavedLights {
    // (a light keeps what it has set over its kind, and no more)
    const lights = this.lights.map((l) => { const base = { ...LIGHT_DEFAULT, ...(KINDS[l.kind]?.set ?? {}), ...(KINDS[l.kind] ? { name: KINDS[l.kind].label } : {}) } as Record<string, unknown>;
      return Object.fromEntries(Object.entries(l).filter(([k, v]) => FIXED.includes(k as Key) || k === 'at_m' || !same(v, base[k]))) as Partial<LightDoc>; });
    return clone({ version: 1, lights, models: this.models, entities: this.entities, roads: this.roads });
  }
  load(s: SavedLights): void {
    if (s?.version !== 1) throw new Error(`lights saved as version ${s?.version}: this page reads version 1`);
    const c = clone(s);
    this.lights = c.lights.map((l) => ({ ...clone(LIGHT_DEFAULT), ...(KINDS[l.kind ?? ''] ? { ...clone(KINDS[l.kind!].set), name: KINDS[l.kind!].label } : {}), ...l }) as LightDoc);
    this.models = c.models; this.entities = c.entities; this.roads = c.roads;
    this.host.changed();
  }
  /** an undo step opened: the state before what follows (a drag calls it once) */
  step(): void { this.past.push(JSON.stringify(this.save())); if (this.past.length > 100) this.past.shift(); this.ahead.length = 0; }
  /** writes until the next `step` belong to the step open now */
  held = false;
  undo(): boolean { return this.swap(this.past, this.ahead); }
  redo(): boolean { return this.swap(this.ahead, this.past); }

  // ------------------------------------------------------------------ to the lights
  key(id: string): number { return (hash(id) & 0x7fffff) + 1; }
  /** where its light stops, as a plane (null: nowhere): the surface it is fixed to, within a hand of it */
  plane(l: LightDoc): [number, number, number, number] | null {
    if (l.stop !== 'auto') return null;
    if (l.fixed && fits(l.fixed, l.at_m)) return l.fixed.slice(0, 4) as [number, number, number, number];
    const of = l.at_m.join(), was = this.planes.get(l.id);
    if (was?.of === of) return was.plane;
    const s = this.host.surface(l.at_m, 0.35);
    // (two centimetres into it, so the surface itself is lit)
    const plane = s ? [...s.normal, s.normal.reduce((a, n, i) => a + n * s.point[i], 0) - 0.02] as [number, number, number, number] : null;
    this.planes.set(l.id, { of, plane });
    return plane;
  }
  /** what a light is fixed to, found once and kept with it (`p`: the plane in the world, null: nothing there), so the game never has to
   *  look for it; no undo step, and nobody is told */
  fix(id: string, p: [number, number, number, number] | null): void {
    const l = this.get(id), [e, m] = this.parts(id);
    if (!l) return;
    if (!e) { const own = this.lights.find((x) => x.id === id)!; if (p) own.fixed = [...p, ...l.at_m]; else delete own.fixed; return; }
    // (into the model's frame; on the copy only where the copy has its own place)
    const at = this.into(e, l.at_m), to = e.changes[m!.id]?.at_m ? e.changes[m!.id] : m!;
    if (!p) { delete to.fixed; return; }
    const k = e.scale ?? ONE, [s, c] = turn(e.turn_deg), n = [(p[0] * c - p[1] * s) * k[0], (p[0] * s + p[1] * c) * k[1], p[2] * k[2]], len = Math.hypot(...n);
    const o = this.into(e, [p[0] * p[3], p[1] * p[3], p[2] * p[3]]).map((v, i) => v * n[i]).reduce((a, b) => a + b, 0) / len;
    to.fixed = [n[0] / len, n[1] / len, n[2] / len, o, ...at].map((v) => +v.toFixed(5)) as Fixed;
  }
  /** a light with no stop found for where it is now */
  unfixed(l: LightDoc): boolean { return l.stop === 'auto' && !(l.fixed && fits(l.fixed, l.at_m)); }
  forgetPlanes(): void { this.planes.clear(); }
  /** the lights shown as wasm takes them (accra-lights placed.rs DEF) */
  defs(): Float32Array {
    const now = this.playing, all = now ? this.all().map((l) => { const c = now.get(l.id); return c ? { ...l, hidden: l.hidden || !!c.off, lumens: l.lumens * (c.power ?? 1), colour: c.colour || l.colour } : l; }) : this.all();
    const on = all.filter((l) => !l.hidden && l.lumens > 0 && !this.dead(l.id) && (!this.solo.length || this.solo.includes(l.id)) && (!this.sight || this.sight(l.at_m[0], l.at_m[1])));
    const out = new Float32Array(on.length * DEF), areas = new Map<string, number>([['', 0]]);
    on.forEach((l, i) => {
      const c = /^#[0-9a-f]{6}$/i.test(l.colour) ? [1, 3, 5].map((k) => parseInt(l.colour.slice(k, k + 2), 16) / 255) : [-1, 0, 0], p = this.plane(l);
      if (!areas.has(l.power_area)) areas.set(l.power_area, areas.size);
      const h = l.lit === 'hours' ? [l.from_h % 24, l.to_h % 24] : [0, 0];
      // (three's axes: up is y, north -z)
      out.set([l.at_m[0], l.at_m[2], -l.at_m[1], TYPES.indexOf(l.type), l.lumens, l.kelvin, ...c, l.reach_m, l.beam_full_deg, l.beam_gone_deg, l.bearing_deg, l.down_deg, l.roll_deg,
        l.length_m, l.height_m, l.bulb_radius_m, l.lit === 'always' ? 0 : 1, l.glow ? 1 : 0, p ? 1 : 0, ...(p ? [p[0], p[2], -p[1], p[3]] : [0, 0, 0, 0]),
        BEHAVIOURS.indexOf(l.behaviour), l.behaviour_amount, h[0], h[1], l.shadow ? 1 : 0, areas.get(l.power_area)!, this.key(l.id), l.body ? 1 : 0,
        LAMP_NAMES.indexOf(l.lamp), MOUNTS.indexOf(l.mount), l.mount_m, ...(/^#[0-9a-f]{6}$/i.test(l.finish) ? [1, 3, 5].map((k) => parseInt(l.finish.slice(k, k + 2), 16) / 255) : [-1, 0, 0]), lampBack(l), l.bounce], i * DEF);
    });
    return out;
  }

  // ------------------------------------------------------------------ within
  private parts(id: string): [LitEntity | null, ModelLight | null] {
    const [e, m] = id.split('/'), ent = m === undefined ? null : this.entities.find((x) => x.id === e) ?? null;
    return [ent, ent ? this.models[ent.model]?.lights.find((l) => l.id === m) ?? null : null];
  }
  private placed(e: LitEntity, m: ModelLight): LightDoc {
    const l = { ...clone(m), ...clone(e.changes[m.id] ?? {}), id: `${e.id}/${m.id}` } as LightDoc;
    const [s, c] = turn(e.turn_deg), k = e.scale ?? ONE, was = l.at_m, out = (p: readonly number[]): Vec3 => {
      const x = p[0] * k[0], y = p[1] * k[1];
      return [x * c + y * s + e.at_m[0], -x * s + y * c + e.at_m[1], p[2] * k[2] + e.at_m[2]];
    };
    l.at_m = out(was).map(mm) as Vec3;
    if (l.fixed) {
      if (fits(l.fixed, was)) {
        const f = l.fixed, n = [f[0] / k[0], f[1] / k[1], f[2] / k[2]], len = Math.hypot(...n), w = [(n[0] * c + n[1] * s) / len, (-n[0] * s + n[1] * c) / len, n[2] / len], o = out([f[0] * f[3], f[1] * f[3], f[2] * f[3]]);
        l.fixed = [w[0], w[1], w[2], w[0] * o[0] + w[1] * o[1] + w[2] * o[2], ...l.at_m];
      } else delete l.fixed;
    }
    l.bearing_deg = wrap(l.bearing_deg + e.turn_deg);
    return l;
  }
  private into(e: LitEntity, p: Vec3): Vec3 {
    const [s, c] = turn(e.turn_deg), k = e.scale ?? ONE, x = p[0] - e.at_m[0], y = p[1] - e.at_m[1];
    return [(x * c - y * s) / k[0], (x * s + y * c) / k[1], (p[2] - e.at_m[2]) / k[2]].map(mm) as Vec3;
  }
  /** an id nothing has */
  fresh(made: readonly { id: string }[] = []): string { let n = 1; while (this.lights.some((l) => l.id === `light-${n}`) || made.some((l) => l.id === `light-${n}`)) n++; return `light-${n}`; }
  private wrote(): Wrote { return { ok: true, ids: [], adjusted: [], refused: [] }; }
  private done(out: Wrote, go: () => void): Wrote {
    if (out.refused.length) return { ...out, ok: false, ids: [] };
    if (!this.held) this.step();
    go();
    this.host.changed();
    return out;
  }
  private foot(l: LightDoc, to: Partial<LightDoc>, ground: number | null | undefined): void { if (stands(l) && ground !== null && ground !== undefined) to.mount_m = poleTo(l, ground); }
  private each(ids: string[], f: (e: LitEntity, m: ModelLight) => void): Wrote {
    const out = this.wrote(), on: [LitEntity, ModelLight][] = [];
    for (const id of ids) { const [e, m] = this.parts(id); if (e && m) { on.push([e, m]); out.ids.push(id); } else out.refused.push(`'${id}' is no entity's light`); }
    return this.done(out, () => on.forEach(([e, m]) => f(e, m)));
  }
  private swap(from: string[], to: string[]): boolean {
    const s = from.pop();
    if (!s) return false;
    to.push(JSON.stringify(this.save()));
    this.load(JSON.parse(s) as SavedLights);
    return true;
  }
  private check(raw: Record<string, unknown>, where: string, out: Wrote): Partial<LightDoc> {
    const v: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(raw)) {
      const f = FIELDS[k as Key], d = (LIGHT_DEFAULT as Record<string, unknown>)[k], no = (why: string): void => { out.refused.push(`${where}: ${k}: ${why}`); };
      if (k === 'kind' && (x === 'custom' || KINDS[x as string])) { v.kind = x; continue; }
      if (!f) { no(`no such field. The fields: ${Object.keys(FIELDS).join(', ')}`); continue; }
      if (k === 'at_m') { if (Array.isArray(x) && x.length === 3 && x.every((n) => Number.isFinite(n))) v[k] = x.map(mm); else no('three numbers: [east, north, up] in metres'); continue; }
      if (k === 'colour' || k === 'finish') { if (x === '' || (typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x))) v[k] = x; else no("'#rrggbb' or ''"); continue; }
      if (f.of) { if (f.of.includes(x as string)) v[k] = x; else no(`one of: ${f.of.join(', ')}`); continue; }
      if (typeof x !== typeof d || (typeof x === 'number' && !Number.isFinite(x))) { no(`a ${typeof d}, not ${JSON.stringify(x)}`); continue; }
      if (typeof x === 'number') {
        const n = k === 'bearing_deg' ? wrap(x) : Math.min(f.max!, Math.max(f.min!, x));
        if (n !== x && k !== 'bearing_deg') out.adjusted.push(`${where}: ${k}: ${x} brought to ${n} (${f.min} to ${f.max}${f.unit ? ` ${f.unit}` : ''})`);
        v[k] = n;
      } else v[k] = x;
    }
    return v as Partial<LightDoc>;
  }
}
const wrap = (d: number): number => +(((d % 360) + 360) % 360).toFixed(3);
const turn = (deg: number): [number, number] => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
const ONE: Vec3 = [1, 1, 1];
/** whether what it is fixed to was found from where it is */
const fits = (f: Fixed, at: Vec3): boolean => Math.abs(f[4] - at[0]) + Math.abs(f[5] - at[1]) + Math.abs(f[6] - at[2]) < 0.005;
const mm = (v: number): number => +v.toFixed(3);
