// The kinds of camera shake a game has (world.json `shakes`; made in the editor, src/editor/modules/shakes.tsx): each has a name, how far and
// how fast it turns the view, how long it lasts and how the gamepad's motors go with it. A script, a graph, an area or an event sets one off by
// its id; one that names none, or one that is gone, gets the plain shake. What an event sets off is the game's to say: a kind, the plain one
// (nothing said) or `none`. The engine has no kinds of its own.
export interface ShakeKind {
  name: string;
  /** the most the view turns at the hardest (degrees): to the sides, up and down, over */
  side: number; up: number; over: number;
  /** swings a second, and while it is held */
  speed: number; held: number;
  /** how long the hardest one lasts (s) */
  lasts: number;
  /** of the gamepad's strong motor and its weak one (1: as the plain shake) */
  strong: number; weak: number;
}
/** what can set one off by itself */
export const SHAKE_EVENTS = { knock: 'Crash, landing', blast: 'Blast', area: 'Shaking area' } as const;
export type ShakeEvent = keyof typeof SHAKE_EVENTS;
export interface ShakesRec { kinds: Record<string, ShakeKind>; on?: Partial<Record<ShakeEvent, string>> }
/** what a new one starts as: the plain shake (wasm/clay-camera shake.rs PLAIN) */
export const NEW_SHAKE: ShakeKind = { name: 'Shake', side: 1.6, up: 2.06, over: 1.49, speed: 11, held: 7, lasts: 1, strong: 1, weak: 1 };
const RAD = Math.PI / 180;
/** the kinds as the Rust has them, and each one's number there */
export function packShakes(r: ShakesRec | undefined): { at: Map<string, number>; numbers: Float32Array } {
  const l = Object.entries(r?.kinds ?? {});
  return { at: new Map(l.map(([id], i) => [id, i + 1])), numbers: Float32Array.from(l.flatMap(([, k]) => [k.side * RAD, k.up * RAD, k.over * RAD, k.speed, k.held, k.lasts, k.strong, k.weak])) };
}
