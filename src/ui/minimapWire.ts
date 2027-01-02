// What the minimap's page side (src/ui/minimap.ts, src/ui/bigMap.ts) and its worker (src/workers/minimap.worker.ts)
// share: the pose's layout in shared memory, the tiles' size and bound, and the messages.
import type { MinimapScheme } from './minimapSchemes';

/** the pose: Float32 in shared memory, written by the page once a frame, read by the worker on its own frames */
export const MM = {
  /** where the view is (local m: east, north): the player while the game's camera follows them, else the camera */
  x: 0, y: 1,
  /** which way the camera looks and the player faces (rad, clockwise from north) */
  camHeading: 2, heading: 3,
  /** height above the ground (m) and speed over it (m/s): the scale */
  agl: 4, speed: 5,
  /** 1: redraw every frame whether or not anything moved (the measuring tools' worst case) */
  force: 6,
  /** how routes are found: 0 on foot (either way along a road); 1 in a vehicle (from the road it is on, one-way roads
   *  one way); 2 the free camera (as a vehicle, from whichever road near it serves best) */
  drive: 7,
  /** what the player drives or rides (KIND; 0: nothing), for the instruments (src/workers/instruments.ts): its speed along itself (m/s, astern -), its revs of the
   *  redline (0 .. 1) and the redline (rpm), its gear (-1 reverse), how far it is steered (rad, right +), how it leans (rad, right +) and climbs (rad, up +), which way it
   *  goes (rad from north), how hard a craft's engine pushes (-1 .. 1), the water in her (m3) */
  kind: 8, along: 9, revs: 10, redline: 11, gear: 12, steer: 13, lean: 14, pitch: 15, course: 16, throttle: 17, water: 18,
  /** 1 its lamps are on, 2 the handbrake; how far it has come since they got in and how far is left to the waypoint (m); the hour (0 .. 24) */
  flags: 19, trip: 20, toGo: 21, hour: 22,
  /** its condition (src/game/shared.ts HL): the fuel or the battery's charge, a share of full, and the litres it holds; how warm the engine is (degrees C); which warning
   *  lamps are lit (WARN), a blinking one only in its lit half, so that what has not changed is not drawn again */
  fuel: 23, tank: 24, temp: 25, warn: 26,
} as const;
export const MM_LEN = 32;
/** the warning lamps (bits of MM.warn): low on fuel, a damaged engine and one about to stop, a flat, bent or lost tyre, an open or lost lid; then what it runs on (fuel, a
 *  battery; neither: nothing to show) and a blink's dark half */
export const WARN = { fuel: 1, engine: 2, stop: 4, tyre: 8, lid: 16, burns: 32, electric: 64, dark: 128 } as const;
/** below this share of the tank the fuel lamp is lit */
export const LOW_FUEL = 0.12;
/** what the player drives: the instruments' kinds (from `boat` on, afloat) */
export const KIND = { none: 0, car: 1, moto: 2, bicycle: 3, quad: 4, boat: 5, jet: 6, canoe: 7 } as const;

/** A moving part of a vehicle's screens, over the painted picture: where (px of the design's screens on its sheet: x, y and a size, a box or a radius), and how it looks */
export interface Widget {
  k: 'wipe' | 'map' | 'dial' | 'arc' | 'speed' | 'gear' | 'clock' | 'bar' | 'heading' | 'trip' | 'togo' | 'radio' | 'fuel' | 'temp' | 'warn';
  at: number[];
  /** how the fuel and the temperature are shown: a bar (x, y, w, h), a bar bent round a number (x, y, radius, width), steps one over the other (x, y, w, h), words alone
   *  (x, y, size), a box with its name and a bar (x, y, w, h, corner); and a radio's card that is there only for a moment after a change, and a radio on a screen of its own round the drawing there */
  form?: 'bar' | 'arc' | 'steps' | 'text' | 'box' | 'flash' | 'open';
  /** what it shows, on a scale that ends at `top` (the charge in words with a `top`: how far it still goes, that far when full); what stands in an arc's middle */
  of?: 'speed' | 'revs'; top?: number; name?: 'speed' | 'gear' | 'revs'; marks?: string[]; from?: number; to?: number; size?: number; al?: 'left' | 'center' | 'right';
  /** its colours; `bg` the patch under it that takes the painted one out ('none': there is none), `soft` how far that patch's edge fades (px) */
  ink?: string; hot?: string; rim?: string; red?: string; bg?: string; soft?: number;
}
/** a design's screens: their size on its sheet (px) and what moves on them */
export interface Glass { w: number; h: number; ink: string; dim: string; hot: string; bg: string; parts: Widget[] }

/** What the radio of the vehicle the player is in shows (src/sound/radio/face.ts): drawn by the instruments on the dashboards' radio card and, for a moment after a change, at the
 *  meter. Times are ms since 1970: a page's clock and a worker's begin at different moments */
export interface RadioCard {
  /** what it is doing: switched off; playing; between two stations; nothing to play (no station, no songs of the player's own) */
  is: 'off' | 'on' | 'tuning' | 'none';
  name: string; freq: string; colour: string;
  song: string; artist: string;
  /** when the song began and how long it is (ms; 0: not known); the card at the meter is up until `until`; a volume just changed (0 .. 1; -1: not) */
  began: number; long: number; until: number; volume: number;
}

/** a tile's pixels a side */
export const TILE = 256;
/** the sheet a vehicle's map is (wider than high), not the disc it is on foot */
export const isWide = (w: number, h: number): boolean => w > h * 1.15;
/** the tiles kept at most for a canvas of w x h device pixels: two views' worth of the disc on foot (as wide as the narrower side), one and a quarter of a vehicle's
 *  sheet however it is turned; a tile drawn at half its size or more */
export const tileCap = (w: number, h: number): number => {
  if (isWide(w, h)) { const per = Math.ceil(((w + h) * Math.SQRT1_2) / (TILE / 2)) + 1; return Math.ceil(1.25 * per * per); }
  const per = Math.ceil(Math.min(w, h) / (TILE / 2)) + 1;
  return Math.max(24, 2 * per * per);
};
/** and for the full-screen map, while it is open (tiles drawn at 0.64 of their size or more): 1.2 views */
export const bigTileCap = (w: number, h: number): number => Math.ceil(1.2 * (Math.ceil(w / (TILE * 0.64)) + 1) * (Math.ceil(h / (TILE * 0.64)) + 1));
/** the full-screen map's scale (m a CSS pixel): opened at, and at most and least */
export const BIG_MPP = { open: 3, min: 0.35, max: 60 } as const;

export interface MinimapInit {
  type: 'init';
  canvas: OffscreenCanvas;
  pose: SharedArrayBuffer;
  dataRoot: string;
  ground: string;
  overview: string;
  /** the ground's cells kept (m): 10 as it comes, or 20 */
  groundRes: number;
  /** redraws a second at most, 0 = with the screen */
  hz: number;
  /** the colours to start with */
  scheme: MinimapScheme;
}

export type MinimapRequest = MinimapInit | { type: 'size'; w: number; h: number; ratio: number } | { type: 'scheme'; scheme: MinimapScheme }
  | { type: 'stats' }
  /** the waypoint (local m), or none: the route to it is found, drawn and followed */
  | { type: 'route'; to: { x: number; y: number } | null }
  /** the full-screen map's canvas, once, the first time it opens */
  | { type: 'bigCanvas'; canvas: OffscreenCanvas }
  /** the full-screen map opened (its size in device pixels, its pixels a CSS pixel) or shut (w 0) */
  | { type: 'big'; w: number; h: number; ratio: number }
  /** where the full-screen map looks: its centre (local m) and its scale (m a CSS pixel) */
  | { type: 'bigView'; x: number; y: number; mpp: number }
  /** the meter's canvas, once; its size in device pixels (0: hidden) and its redraws a second at most */
  | { type: 'meterCanvas'; canvas: OffscreenCanvas; font: string }
  | { type: 'meter'; w: number; h: number; hz: number }
  /** the screens of the vehicle whose driver's eyes we look from, sent back as pictures (`glass`): pixels a pixel of the sheet, pictures a second at most; null: none */
  | { type: 'glass'; glass: Glass | null; scale: number; hz: number }
  /** the pumps, chargers, workshops, train stations, airport and mall of the city (x, y and which, three a sign: src/services/map.ts), once and when the editor changes them */
  | { type: 'signs'; at: Float32Array }
  /** what the radio shows (heard by src/workers/instruments.ts itself) */
  | { type: 'radio'; card: RadioCard };

export interface MinimapStats {
  /** redraws, ms a redraw (moving average), tiles painted, ms a tile (moving average, longest) */
  draws: number; drawMs: number; meters: number; meterMs: number; glasses: number; glassMs: number; paints: number; paintMs: number; paintMax: number;
  /** tiles kept, and at most */
  tiles: number; cap: number;
  /** the scale drawn: the tiles' level and m a CSS pixel */
  level: number; mpp: number;
  /** the route: its points, the segment the player is on and how far off it they are (m) */
  routePts: number; routeSeg: number; routeOff: number;
}

/** the route as found: whether there is one, its length and what is left of it (m); how long finding it took (ms) and
 *  the junctions it looked at (0 when only what is left changed) */
export interface RouteAnswer { type: 'route'; ok: boolean; length: number; left: number; ms: number; visited: number }

export type MinimapAnswer =
  | { type: 'ready'; ms: number; bytes: number; held: number; wasm: number; lines: number; res: number }
  | RouteAnswer
  /** the vehicle's screens as they are now (the one who gets it closes it) */
  | { type: 'glass'; picture: ImageBitmap }
  /** the player came to the waypoint */
  | { type: 'arrived' }
  /** the roads are in (for routes): how long they took (ms), bytes they hold, wasm's memory now */
  | { type: 'roads'; ms: number; held: number; wasm: number }
  | { type: 'stats'; stats: MinimapStats }
  | { type: 'error'; message: string };
