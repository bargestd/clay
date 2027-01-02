// What the page's kit (src/game/kit/index.ts) and the game worker's (src/workers/kit.ts) say to each other: saved games,
// starting at a place, the physics' shapes, areas, tables, the panels a graph shows, and a graph watched as it runs.
import type { Value } from '../graph/types';
import type { Row } from './panel/formula';
import type { TableFile } from './tables';

/** a vehicle as it is kept: by its model's name (its number may change), where, which way (radians clockwise from north) */
export interface SavedVehicle { model: string; x: number; y: number; z: number; heading: number; lights: boolean; /** its fuel, its damage, its dirt and its paint (wasm/accra-phys health.rs vehicle_condition; none in a save from before there were any) */ cond?: number[] }
export interface SavedPlayer {
  x: number; y: number; z: number; heading: number;
  /** which of the vehicles they are in, -1 on foot */
  in: number;
  /** what is in their hands (HELD), how it is held and in which hand */
  held: [number, number, number];
  /** energy, deep tiredness, sweat, wet (0 .. 1) */
  body: [number, number, number, number];
}
/** the game's own part of a saved game: what the worker has */
export interface SaveState {
  /** the game's clock (s) */
  time: number;
  player: SavedPlayer | null;
  vehicles: SavedVehicle[];
  /** each graph's variables marked "save", by the graph's id and the variable's name */
  vars: Record<string, Record<string, Value>>;
}
/** a place to stand: three.js axes, heading in radians clockwise from north; `y` null: on the ground there */
export interface Place { x: number; y: number | null; z: number; heading: number }

/** what a graph watched as it runs did since the last word: the nodes reached and how often, the values that went into
 *  each input (by "node.pin", as text), its variables */
export interface WatchWord { graph: string; hits: Record<string, number>; values: Record<string, string>; vars: Record<string, string>; stopped: string | null }

export type KitRequest = { type: 'kit' } & (
  | { op: 'save'; id: number }
  | { op: 'load'; state: SaveState }
  | { op: 'place'; at: Place }
  /** the player taken to a place of the city at once, in what they drive: to the road by it, where something is built there or it is a building's own middle (`named`) */
  | { op: 'trip'; at: { x: number; z: number; heading: number }; named: boolean; id: number }
  | { op: 'shapes'; on: boolean; reach: number; kinds: number; cap: number }
  | { op: 'areas'; names: string[]; data: Float64Array }
  /** the areas that set the player's camera, and what each sets (./cameras.ts) */
  | { op: 'cameras'; areas: Float64Array; views: Float64Array }
  | { op: 'tables'; tables: TableFile[] }
  | { op: 'button'; screen: string; button: string }
  /** a panel's rule tells the graphs something, or asks them (answered with `answer`) */
  | { op: 'says'; screen: string; message: string; number: number; text: string; row: string }
  | { op: 'asks'; screen: string; message: string; number: number; text: string; row: string; id: number }
  /** every graph's variables */
  | { op: 'vars'; id: number }
  | { op: 'setVar'; graph: string; name: string; value: Value }
  | { op: 'tunes'; id: number }
  | { op: 'watch'; graph: string | null; stops: string[]; gate: SharedArrayBuffer | null }
  | { op: 'spawn'; model: string; at: Place; id: number }
  | { op: 'hear'; rays: number }
  /** an animal came into an area or went out of it: their own worker saw it (src/animals), the graphs hear it here */
  | { op: 'animal'; name: string; inside: boolean; animal: number; kind: string }
  /** what the page's scripts wait for, by the events' own names, and whether any is on an area (src/script); none: nothing is told */
  | { op: 'listen'; events: string[]; areas: boolean }
);
export type KitResponse = { type: 'kit' } & (
  | { op: 'saved'; id: number; state: SaveState }
  /** a saved game or a place is in: what could not be put back */
  | { op: 'loaded'; missing: string[] }
  | { op: 'shapes'; at: [number, number, number]; v: Float32Array; ms: number }
  | { op: 'area'; name: string; inside: boolean; player: boolean; person: number; vehicle: number; animal?: number; kind?: string }
  | { op: 'happened'; event: string; a: number[] }
  /** a graph asks for a save or a load */
  | { op: 'ask'; what: 'save' | 'load'; slot: string }
  | { op: 'screen'; screen: string; show: boolean }
  | { op: 'screenSet'; screen: string; name: string; value: string | number }
  | { op: 'screenList'; screen: string; name: string; rows: Row[] }
  | { op: 'answer'; id: number; yes: boolean; words: string }
  | { op: 'vars'; id: number; vars: Record<string, Record<string, Value>> }
  | { op: 'tunes'; id: number; values: Record<string, number> }
  | { op: 'watch'; word: WatchWord }
  | { op: 'spawned'; id: number; ok: boolean }
  /** a trip is over: how they came; null: called off by another, or there was nowhere to stand and they are back where they were */
  | { op: 'arrived'; id: number; by: 'foot' | 'vehicle' | null }
  /** how shut in the ear is (0 in the open .. 1), when it has changed: for the page's own sounds */
  | { op: 'room'; shut: number }
);
