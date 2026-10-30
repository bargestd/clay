// The minimap's colours (src/ui/minimap.ts): a scheme for the day and one for the night, swapped when the sky turns.
// They are a JSON object, src/ui/minimapColours.json: `use` names the day's and the night's, `day` and `night` hold the
// schemes by name, and a scheme names each part of the map:
//   ground     the ground classes (pipeline ground.py), "#rrggbb" each; built: what built-over ground goes to;
//              offMap: what lies off the map
//   waterways  streams (drains, ditches too), rivers (canals too)
//   roads      motorway (and trunk), primary (and secondary), tertiary, residential (and unclassified), service (and
//              tracks), paths (footways: not drawn today)
//   railways, runways
//   route      the route to the waypoint: its line and the edge round it ("none": no edge); pin: the waypoint
//   player     the arrow; north: the badge on the rim and its letter; rim
// Lines, markers and the rim take any CSS colour; the ground's are "#rrggbb". `?mmday=` and `?mmnight=` try another
// scheme by name; `__accra.minimap.colours({...})` lays a scheme's parts over the one shown (tools, look-dev).
import COLOURS from './minimapColours.json';

/** a scheme as the JSON names it (any part may be left out of a change laid over one: colours()) */
export interface SchemeColours {
  name: string;
  ground: Record<(typeof GROUND)[number], string>;
  built: string;
  offMap: string;
  waterways: { streams: string; rivers: string };
  roads: { motorway: string; primary: string; tertiary: string; residential: string; service: string; paths: string };
  railways: string;
  runways: string;
  route: { line: string; edge: string };
  pin: { fill: string; edge: string };
  player: { fill: string; edge: string };
  north: { fill: string; text: string };
  rim: string;
}
export type PartialColours = { [K in keyof SchemeColours]?: SchemeColours[K] extends string ? string : Partial<SchemeColours[K]> };

/** a scheme as the worker draws with it (src/workers/minimap.worker.ts) */
export interface MinimapScheme {
  name: string;
  /** the ground classes' colours, r, g, b each, in the classes' order (GROUND) */
  land: number[];
  /** what built-over ground goes to, and what lies off the map (r, g, b) */
  built: number[];
  void: number[];
  /** a colour a line group, in wasm/accra-map's order (G_*: streams, rivers, runways, paths, service, residential,
   *  railways, tertiary, primary, motorway) */
  lines: string[];
  route: string; routeEdge: string; pin: string; pinEdge: string;
  rim: string; badge: string; badgeText: string; arrow: string; arrowEdge: string;
}

/** the ground classes in ground.bin's order */
export const GROUND = ['laterite', 'earth', 'grass', 'leaves', 'sparse', 'sand', 'mud', 'rock', 'concrete', 'water'] as const;

const rgb = (hex: string, part: string): number[] => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`minimap colours: ${part} is "${hex}"; the ground's colours are #rrggbb`);
  const v = parseInt(m[1], 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};

/** the JSON's scheme as the worker draws with it */
export function toScheme(c: SchemeColours): MinimapScheme {
  const r = c.roads, w = c.waterways;
  return {
    name: c.name,
    land: GROUND.flatMap((g) => rgb(c.ground[g], `ground.${g}`)),
    built: rgb(c.built, 'built'),
    void: rgb(c.offMap, 'offMap'),
    lines: [w.streams, w.rivers, c.runways, r.paths, r.service, r.residential, c.railways, r.tertiary, r.primary, r.motorway],
    route: c.route.line, routeEdge: c.route.edge, pin: c.pin.fill, pinEdge: c.pin.edge,
    rim: c.rim, badge: c.north.fill, badgeText: c.north.text, arrow: c.player.fill, arrowEdge: c.player.edge,
  };
}

/** a scheme with some of its parts changed (the parts given; the rest as they were) */
export function withColours(c: SchemeColours, d: PartialColours): SchemeColours {
  const out = { ...c } as Record<string, unknown>;
  for (const [k, v] of Object.entries(d)) {
    out[k] = v !== null && typeof v === 'object' ? { ...(c as unknown as Record<string, object>)[k], ...v } : v;
  }
  return out as unknown as SchemeColours;
}

const json = COLOURS as unknown as { use: { day: string; night: string }; day: Record<string, SchemeColours>; night: Record<string, SchemeColours> };
export const DAY: Record<string, SchemeColours> = json.day;
export const NIGHT: Record<string, SchemeColours> = json.night;
/** the schemes in use, until a URL asks for others (Kobina's picks, 30 Oct 2026: Verdant and Neon) */
export const DAY_SCHEME = json.use.day;
export const NIGHT_SCHEME = json.use.night;
