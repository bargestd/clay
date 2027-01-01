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
} as const;
export const MM_LEN = 8;

/** a tile's pixels a side */
export const TILE = 256;
/** the tiles kept at most for a canvas of w x h device pixels (a disc as wide as the narrower side): two views' worth,
 *  a tile drawn at half its size or more */
export const tileCap = (w: number, h: number): number => {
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
  /** the pumps, chargers, workshops, train stations, airport and mall of the city (x, y and which, three a sign: src/services/map.ts), once and when the editor changes them */
  | { type: 'signs'; at: Float32Array };

export interface MinimapStats {
  /** redraws, ms a redraw (moving average), tiles painted, ms a tile (moving average, longest) */
  draws: number; drawMs: number; paints: number; paintMs: number; paintMax: number;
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
  /** the player came to the waypoint */
  | { type: 'arrived' }
  /** the roads are in (for routes): how long they took (ms), bytes they hold, wasm's memory now */
  | { type: 'roads'; ms: number; held: number; wasm: number }
  | { type: 'stats'; stats: MinimapStats }
  | { type: 'error'; message: string };
