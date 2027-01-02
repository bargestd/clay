// What a trigger area sets of the player's camera while they are in it (the editor: an area's Properties, "The camera in it"; world.json
// `triggers[].camera`): farther off or nearer, higher, tipped, wider, shaken all the while, or stood at a place and turned after them, as
// a fixed camera in a room. Of two areas at once the one come into last has it. Looked at in Rust: with a player who has a body in the
// game's worker (wasm/accra-phys camera_set.rs), where whoever plays is the camera itself on the page (src/camera/places.ts), which has
// only what makes sense there: wider and shaken.
import { NEW_TRIGGER, packAreas, type TriggerRec } from './areas';

export interface AreaCamera {
  /** how far back it follows, times what it is (1) */
  back?: number;
  /** how much higher (m), and tipped up or down (degrees, up +) */
  up?: number; tip?: number;
  /** how much wider it sees (degrees; less than 0: closer) */
  wide?: number;
  /** shaken all the while (0 .. 1) */
  shake?: number;
  /** how long it takes to come and go (s) */
  ease?: number;
  /** stood here and turned after the player: local metres, x east, y north, and its height over the sea */
  stand?: [number, number, number];
}
export const PLAIN_CAMERA = { back: 1, up: 0, tip: 0, wide: 0, shake: 0, ease: 1 } as const;
/** numbers an area in `views` (wasm/clay-camera places.rs VIEW) */
const VIEW = 10;

/** the areas that set the camera, as Rust takes them */
export function packCameras(list: readonly TriggerRec[], ground: (x: number, y: number) => number): { areas: Float64Array; views: Float64Array } {
  const on = list.filter((a) => a.camera && !a.hidden && a.ring.length > 2), views = new Float64Array(on.length * VIEW);
  on.forEach(({ camera }, k) => {
    const c = { ...PLAIN_CAMERA, ...camera }, s = camera!.stand;
    views.set([c.back, c.up, (c.tip * Math.PI) / 180, c.wide, c.shake, c.ease, s ? 1 : 0, s ? s[0] : 0, s ? s[2] : 0, s ? -s[1] : 0], k * VIEW);
  });
  return { areas: packAreas(on.map((a) => ({ ...a, who: NEW_TRIGGER.who })), ground).data, views };
}
