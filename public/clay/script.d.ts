/** A script on a thing: `export default class Name extends Script`. All of start, update and stop may be left out. */
export class Script {
  /** the thing it is on */
  readonly thing: Thing;
  readonly world: World;
  /** what was set for this one under Properties; what `static props` says until then */
  readonly props: any;
  /** what can be set under Properties, each by its name */
  static props?: Record<string, Prop>;

  /** once, when Play is pressed */
  start?(): void;
  /** before every picture; `dt`: seconds since the last one. Written only if it is needed */
  update?(dt: number): void;
  /** when Play ends. Clay puts everything back by itself */
  stop?(): void;
  /** the script was saved while playing. This one starts, and goes on with what the old one held: see the guide. Written only to keep it
   *  another way: what `save` gives is handed to the new one's `load`, after its `start` */
  save?(): any;
  load?(kept: any): void;
  /** false: saved while playing, it starts afresh */
  static keep?: boolean;
  /** instead of all that: this one takes over from `old`, which is not stopped, and `start` is not called */
  swap?(old: any): void;

  /** `player:near` and `player:far`: whoever plays came within `within` metres along the ground (3 unless said), or went away again.
   *  Any other name is a message sent with `world.send` */
  on(event: 'player:near' | 'player:far', then: () => void, how?: { within?: number }): void;
  on(event: string, then: (data?: any) => void): void;
  /** once, in so many seconds. What it gives back calls it off */
  after(seconds: number, then: () => void): () => void;
  /** again and again, so many seconds apart. What it gives back ends it */
  every(seconds: number, then: () => void): () => void;
}

/** A script on a block: `export const name = onBlock({ ... })`. `this` has world, props, on, after and every, as in a Script */
export function onBlock(what: {
  props?: Record<string, Prop>;
  /** false: saved while playing, it starts afresh */
  keep?: boolean;
  load?(this: any, block: Block): void;
  update?(this: any, block: Block, dt: number): void;
  unload?(this: any, block: Block): void;
}): unknown;

/** Something that stands in the world. What a script changes lasts until Play ends; the project itself is not changed */
export interface Thing {
  readonly id: string;
  /** as the list has it */
  readonly name: string;
  /** metres east and north of the world's middle */
  x: number;
  y: number;
  /** metres above the ground */
  z: number;
  /** which way it is turned: degrees, against the clock */
  turn: number;
  /** 1 is the size it was placed at */
  size: number;
  shown: boolean;
  /** the lights its model carries */
  readonly lights: Light[];
  /** metres along the ground */
  distanceTo(other: { x: number; y: number }): number;
}

export interface Light {
  readonly id: string;
  readonly name: string;
  on: boolean;
  /** 1 is as bright as it was made */
  power: number;
  /** '#rrggbb', or '' for its own */
  color: string;
}

export interface Block {
  /** its place from the middle one, "0,0": east, north */
  readonly id: string;
  /** its middle, and its side (m) */
  readonly x: number;
  readonly y: number;
  readonly side: number;
  /** what was placed in it, by name if one is given */
  find(name?: string): Thing[];
}

export interface World {
  /** seconds since Play was pressed */
  readonly time: number;
  /** the hour of the day, 0 to 24 */
  readonly hour: number;
  /** whoever plays: where they look from */
  readonly player: { readonly x: number; readonly y: number; readonly z: number };
  /** the first of that name or id */
  thing(name: string): Thing | undefined;
  /** all of that name, or everything */
  find(name?: string): Thing[];
  light(name: string): Light | undefined;
  /** a line on the screen */
  say(text: string, seconds?: number): void;
  /** to every script that listens with `on(event, ...)` */
  send(event: string, data?: any): void;
}

interface About { /** its name under Properties */ label?: string; /** a line under it */ hint?: string }
export interface Prop { type: string; start: any }
/** what can be set for a script under Properties */
export const prop: {
  number(start: number, how?: About & { min?: number; max?: number; step?: number; unit?: string }): Prop;
  text(start: string, how?: About): Prop;
  yes(start: boolean, how?: About): Prop;
  color(start: string, how?: About): Prop;
  choice(start: string, list: string[], how?: About): Prop;
  /** something in the world, picked from a list; the script has it as a Thing, or undefined */
  thing(how?: About): Prop;
};
