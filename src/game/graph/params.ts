// The game's live values a graph can read and set (Kobina, 12 Dec 2026: "for things like the control of the speed of
// the AC where values are involved, I want to be able to control them through the game graph"): the catalogue, by key.
// It is plain data, read by the node library (nodes.ts param.get, param.set), the compiler's checks, the game worker
// (each value's range, its default before the page has said) and the editor's Graphs tab. What each key IS on the page
// (a uniform, a field) is bound there, by the system that owns it: src/game/params.ts bindParam.
//
// Adding one: a row here, then a bindParam call where the system lives (a getter and a setter that only write a field
// or a uniform: never a rebuild), then `npm run graphs -- --schema` for the catalogue an AI reads.
//
// Cost: nothing a frame. A set is a number written into a field or a uniform; a graph's set reaches the page as one
// message, and only when the value changes.

export interface ParamDef {
  /** `system.name`, the key graphs and the page know it by */
  key: string;
  /** who owns it, as the editor groups them */
  group: string;
  label: string;
  unit: string;
  doc: string;
  def: number;
  min: number;
  max: number;
  step: number;
  /** a whole number, or a switch (0 or 1) */
  int?: boolean;
}

export const PARAMS: readonly ParamDef[] = [
  { key: 'acUnits.fanSpeed', group: 'AC units', label: 'Fan speed', unit: 'rad/s', def: 7.5, min: 0, max: 60, step: 0.1,
    doc: 'how fast the air conditioners\' outdoor fans turn (src/render/acUnits.ts spin: a uniform; 7.5 is 1.2 turns a second)' },
  { key: 'wind.speed', group: 'Wind', label: 'Wind speed', unit: 'm/s', def: 4.5, min: 0, max: 30, step: 0.1,
    doc: 'the one wind (src/core/wind.ts): the grass, the trees, the flags, the clothes and the effects all feel it' },
  { key: 'wind.from', group: 'Wind', label: 'Wind from', unit: '°', def: 215, min: 0, max: 360, step: 1,
    doc: 'the compass side the wind comes from (0 north, 90 east)' },
  { key: 'wind.gust', group: 'Wind', label: 'Gusts', unit: '', def: 0.7, min: 0, max: 1, step: 0.01,
    doc: 'how much the wind gusts and wanders (0 steady .. 1)' },
  { key: 'flies.volume', group: 'Bugs', label: 'Flies buzzing', unit: '', def: 0.35, min: 0, max: 1, step: 0.01,
    doc: 'how loud the flies over the skips and the heaps of bags buzz (src/sound/ambience.ts: 0 silent, 1 as loud as they go)' },
  { key: 'music.volume', group: 'Music', label: 'Bars\' music', unit: '', def: 0.6, min: 0, max: 1, step: 0.01,
    doc: 'how loud the beach bars\' music plays (src/sound/barMusic.ts: 0 silent, 1 as loud as it goes)' },
  { key: 'world.hour', group: 'World', label: 'Time of day', unit: 'h', def: 9, min: 0, max: 24, step: 0.1,
    doc: 'the hour (0 midnight, 12 noon): the sun goes with it, and the city to night (src/render/dayTime.ts)' },
  { key: 'world.rain', group: 'World', label: 'Rain', unit: '', def: 0, min: 0, max: 1, step: 0.01,
    doc: 'how hard it rains (src/render/weather.ts: 0 dry .. 1 a downpour)' },
];

export const PARAM_KEYS: readonly string[] = PARAMS.map((p) => p.key);
export const PARAM_BY_KEY: ReadonlyMap<string, ParamDef> = new Map(PARAMS.map((p) => [p.key, p]));

/** a value kept to its parameter's range (and whole, where it is) */
export function clampParam(d: ParamDef, v: number): number {
  const x = Math.min(d.max, Math.max(d.min, Number.isFinite(v) ? v : d.def));
  return d.int ? Math.round(x) : x;
}
