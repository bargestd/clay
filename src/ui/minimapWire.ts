// What the minimap's page side (src/ui/minimap.ts) and its worker (src/workers/minimap.worker.ts) share: the pose's
// layout in shared memory, the tiles' size and bound, and the messages.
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
  | { type: 'stats' };

export interface MinimapStats {
  /** redraws, ms a redraw (moving average), tiles painted, ms a tile (moving average, longest) */
  draws: number; drawMs: number; paints: number; paintMs: number; paintMax: number;
  /** tiles kept, and at most */
  tiles: number; cap: number;
  /** the scale drawn: the tiles' level and m a CSS pixel */
  level: number; mpp: number;
}

export type MinimapAnswer =
  | { type: 'ready'; ms: number; bytes: number; held: number; wasm: number; lines: number; res: number }
  | { type: 'stats'; stats: MinimapStats }
  | { type: 'error'; message: string };
