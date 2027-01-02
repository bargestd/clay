// What the editor's Playground window (src/editor/ui/Playground.tsx) and the game worker's playground
// (src/workers/playground.ts) say to each other, through the page's game (src/game/game.ts playground): the physics'
// tunables (wasm/accra-phys tune.rs), the clock (slow motion, pause, a step at a time), the scenes a test sets up, and
// what the scene's people and vehicles are doing.

/** a tunable as the physics describes it (tune.rs DEFS) */
export interface TuneDef {
  key: string;
  group: string;
  label: string;
  unit: string;
  def: number;
  min: number;
  max: number;
  step: number;
  /** takes effect for what is spawned next */
  spawn: boolean;
  /** 0 or 1 */
  switch: boolean;
  doc: string;
}

/** the scenes, and what each takes (numbers, names, switches; any left out take their defaults in the worker) */
export type SceneName =
  // road rage: people round the player, a gesture, a bump, a car passing close, the player's own rage
  | 'crowd' | 'gesture' | 'bump' | 'nearMiss' | 'playerRage' | 'stroll'
  // someone in front of the player who takes against them and fights (wasm/accra-phys hands.rs hands_rile); people and a wall further off
  | 'spar' | 'targets'
  // crashes: a car into someone, into an okada and its rider, into another car, into a wall; someone shoved, dropped;
  // the street's person right in front of the player knocked down (taken from the street: a head load falls off)
  | 'crashPerson' | 'crashOkada' | 'crashCar' | 'crashWall' | 'shove' | 'drop' | 'knockStreet'
  // the player on foot at a point; at the wheel of a car (at a point, or where they stand; at a point with `kmh`, it set
  // going at that speed until it hits something); out of it; walking up to a car and getting in (`driver`: someone at
  // its wheel, got out of it first)
  | 'player' | 'drive' | 'leave' | 'board'
  // the player's energy, deep tiredness, sweat and their top's wetness set (each 0 .. 1; one left out stays)
  | 'stamina'
  // the moves kit (wasm/accra-phys character/traverse.rs): how someone walks (old, with a stick ...); made to crouch, stand,
  // squat, jump, dive; a clip of it shown where they stand; old people walking across; a ladder to climb
  | 'style' | 'moves' | 'show' | 'old' | 'ladder'
  // a plain block to stand on, dive off and climb out onto (its middle, half extents along, up and across, heading);
  // somebody else put somewhere, knocked out or not
  // a boulder in the water (`half` as wide, `high` over it, `lump`: how uneven), its corners sent back to draw
  | 'block' | 'someone' | 'boulder'
  // everything of the game's gone but the player
  | 'clear';
export type SceneArgs = Record<string, number | string | boolean>;

export type PgRequest =
  | { type: 'pg'; op: 'info' }
  | { type: 'pg'; op: 'set'; k: number; v: number }
  | { type: 'pg'; op: 'reset' }
  | { type: 'pg'; op: 'time'; scale: number; paused: boolean }
  | { type: 'pg'; op: 'step'; n: number }
  | { type: 'pg'; op: 'scene'; name: SceneName; args: SceneArgs }
  /** `n` more of a vehicle's model stood beside it, `gap` metres between their sides (a row of cars, for an explosion to go along) */
  | { type: 'pg'; op: 'row'; slot: number; n: number; gap: number }
  /** the status ten times a second while on */
  | { type: 'pg'; op: 'watch'; on: boolean };

/** someone of the game's: their slot, the player or not, what their body does (0 on their feet, 1 standing a shove
 *  out, 2 struck, 3 falling, 4 down and stirring, 5 limp, 6 getting up, 7 at the wheel) and for how long, their hips
 *  (three.js) and height over the ground, speed, the gesture they play, who knocked them down */
export interface PgPerson { slot: number; player: boolean; mode: number; secs: number; x: number; y: number; z: number; hips: number; speed: number; gesture: string; by: number; doing?: PgDoing }
/** what someone does of the moves kit (src/game/moves.ts): its state (wasm/accra-phys traverse.rs state: 0 nothing, 1 an act,
 *  2 gathering, 3 in the air, 4 landing, 5 up a ladder, 6 up a wall, 7 pulling up, 8 squatting, 9 a clip shown, 10 crouched,
 *  11 going up to something), the clip (by its place in the kit) and its frame, how they walk (0 as everyone, 1 slow, 2 a
 *  shuffle, 3 with a stick, 4 with a walking frame), what their last jump press found ahead (how far, how high, how deep,
 *  the ground past it; -1 nothing), where their wrists rest in their own skeleton (left then right, x y z) */
export interface PgDoing { state: number; clip: number; frame: number; style: number; found: number[]; wrists: number[] }
export interface PgVehicle { slot: number; player: boolean; bike: boolean; speed: number; x: number; y: number; z: number; upset: boolean }
/** a line of what happened: game seconds, the event's name and what it carries */
export interface PgEvent { t: number; name: string; a: number[] }
/** what the player drives, timed (m/s, s, m): its speed, top speed, 0 to 100 km/h (NaN not yet), the last run down
 *  to a stop: from its fastest, how far and how long */
export interface PgDrive { slot: number; speed: number; top: number; zeroTo100: number; stop: { from: number; dist: number; secs: number } | null }
/** the player's energy, deep tiredness, the sweat on their skin and their top's wetness (0 .. 1: wasm/accra-phys
 *  stamina.rs), the fastest pace they have the energy for and the pace asked of them now (0 a walk, 1 a jog, 2 a run),
 *  and the metres jogged and run since they were last set */
export interface PgStamina { energy: number; tired: number; sweat: number; wet: number; can: number; pace: number; jogged: number; ran: number }
export interface PgStatus { time: number; scale: number; paused: boolean; people: PgPerson[]; vehicles: PgVehicle[]; log: PgEvent[]; drive?: PgDrive; stamina?: PgStamina }

export type PgResponse =
  | { type: 'pgInfo'; defs: TuneDef[]; values: number[]; gestures: string[] }
  | { type: 'pgStatus'; s: PgStatus }
  /** a scene set up (or why not), where it is (three.js) and the way along it (unit, x and z), for the camera */
  | { type: 'pgScene'; name: SceneName; ok: boolean; note: string; at?: [number, number, number]; way?: [number, number]; mesh?: Float32Array };

/** what a person's body is doing, by PgPerson.mode */
export const MODES = ['on their feet', 'standing a shove out', 'struck', 'falling', 'down', 'limp', 'getting up', 'at the wheel'] as const;
