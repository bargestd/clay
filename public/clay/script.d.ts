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
   *  Or something that happens in the world, by its name (Happens). Any other name is a message sent with `world.send` */
  on(event: 'player:near' | 'player:far', then: () => void, how?: { within?: number }): void;
  on<K extends keyof Happens>(event: K, then: (what: Happens[K]) => void): void;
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

/** A script on the whole game: `export const rules = onGame({ ... })`. It is on no one thing, and runs from the start of the game to its end.
 *  `this` has world, props, on, after and every, as in a Script */
export function onGame(what: {
  props?: Record<string, Prop>;
  keep?: boolean;
  start?(this: any): void;
  update?(this: any, dt: number): void;
  stop?(this: any): void;
}): unknown;

/** A script on an area drawn on the ground: `export const market = onArea({ ... })`. `this` has what it has in onGame, and `this.area` */
export function onArea(what: {
  props?: Record<string, Prop>;
  keep?: boolean;
  start?(this: any): void;
  /** someone the area notices came in, or went out. Who it notices is set under its Properties */
  enter?(this: any, who: Who): void;
  leave?(this: any, who: Who): void;
  update?(this: any, dt: number): void;
  stop?(this: any): void;
}): unknown;
/** whoever plays (on foot, or in the vehicle they are in), one of the game's own people or vehicles by its number, or
 *  an animal by its number and what it is: 'horse', 'dog' */
export interface Who { readonly player: boolean; readonly person?: number; readonly car?: number; readonly animal?: number; readonly kind?: string }
/** `this.area`: its middle, the side of a square as large (m), and what stands in it */
export interface Area { readonly id: string; readonly name: string; readonly x: number; readonly y: number; readonly side: number; find(name?: string): Thing[] }

/** What a script can wait for with `on`, and what it is told. The sun and the rain are in every world; the rest where the game has people and vehicles */
export interface Happens {
  /** six in the morning, and six in the evening */
  'day:started': { hour: number };
  'night:started': { hour: number };
  'rain:started': { rain: number };
  'rain:stopped': { rain: number };
  /** a vehicle ran into something hard; `speed`: how much of it was lost (km/h) */
  'car:crashed': { speed: number; with: 'the world' | 'a car' | 'a person' | 'a loose thing'; car: number; x: number; y: number };
  /** whoever plays got in, and out */
  'car:entered': { car: number };
  'car:left': { car: number };
  'car:door': { open: boolean; car: number; x: number; y: number };
  'car:burning': { car: number; x: number; y: number };
  'car:exploded': { car: number; x: number; y: number };
  /** knocked down (`car`: by which, -1 by none), and up again */
  'person:down': { person: number; car: number };
  'person:up': { person: number };
  'person:killed': { person: number; car: number };
  /** whoever plays pushed into them */
  'person:bumped': { person: number };
  /** a vehicle went by within `gap` metres (`speed`: km/h) */
  'person:missed': { gap: number; person: number; speed: number; car: number; x: number; y: number };
  /** a lamp post, a sign or a kiosk was knocked over */
  'thing:broken': { speed: number; car: number; x: number; y: number };
}

/** Something that stands in the world. What a script changes lasts until Play ends; the project itself is not changed */
export interface Thing {
  readonly id: string;
  /** as the list has it */
  readonly name: string;
  /** 'model' for what was placed; or 'light', 'sound', 'effect', 'text', 'area', or what else it is. What is no model stays where it is:
   *  of a light `shown`, `power` and `color` can be changed, of a sound `shown` and `power`, of an effect `shown` and `color`, of a text
   *  `shown`, `color` and `words`. Anything else can be read, and can hear */
  readonly kind: string;
  /** how strong a light or a sound is: 1 as it was made */
  power?: number;
  /** '#rrggbb' */
  color?: string;
  /** what a text says */
  words?: string;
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
  /** all of that name, whatever they are; with no name, every model that was placed */
  find(name?: string): Thing[];
  /** the first light of that name, and all of them (with no name, every light) */
  light(name: string): Light | undefined;
  lights(name?: string): Light[];
  /** a line on the screen */
  say(text: string, seconds?: number): void;
  /** the picture shakes, and the gamepad with it, for a second or so: 0.3 is a knock, 1 a blast (0.6 when it is left out). `kind`: one of the game's own, by its name (Camera shakes in the editor); the plain one when it is left out */
  shake(strength?: number, kind?: string): void;
  /** the world's sky, clouds and weather, where its Sky and weather pack is on: which is in use, and what is set for it. What is set here lasts until Play ends */
  readonly sky: Made;
  readonly clouds: Made;
  readonly weather: Made;
  /** to every script that listens with `on(event, ...)` */
  send(event: string, data?: any): void;
}

/** A part of the world that can be somebody's own */
export interface Made {
  /** which there is now: `clay` (clouds: or `none`), or one of your own as `file.js:name` */
  readonly name: string;
  use(name: string): void;
  /** one of the props of your own */
  get(prop: string): any;
  set(prop: string, value: number | string | boolean): void;
}

/** What a sky or clouds are drawn into, where they are drawn by hand. Places are metres, x east, y up, z south; arrays are three numbers unless said */
export interface SkyView {
  readonly width: number; readonly height: number;
  /** where it is seen from, and nine numbers, a column at a time, that make a way out of a place in the picture: rays * (x, y, 1), x and y from -1 to 1 */
  readonly eye: Float32Array; readonly rays: Float32Array;
  readonly time: number;
  /** how far the wind has carried them: two numbers, along x and z */
  readonly drift: Float32Array;
  /** the way to the sun, its light on something white, and the sky's own */
  readonly sun: Float32Array; readonly sunLight: Float32Array; readonly skyLight: Float32Array;
  readonly night: number; readonly cover: number;
  /** what is set for them */
  readonly props: any;
  /** for `shade`: the square of ground the picture is of, its corner and its side */
  readonly x: number; readonly z: number; readonly side: number;
}
/** Clouds of your own: `export const puffs = clouds({ ... })`. They are picked under Clouds in the list, beside Clay's. Either `shader`, or `start` to draw them by hand */
export function clouds(what: {
  name?: string;
  about?: string;
  props?: Record<string, Prop>;
  /** a number for each of Low, Medium, High and Ultra, under a name the shader knows */
  quality?: Record<string, number[]>;
  /** GLSL with `vec4 clouds(vec3 from, vec3 way)` in it: their colour, and how much they hide of what is behind */
  shader?: string;
  /** GLSL with `float shade(vec2 at)`: how much of the sun is kept from a place at `height`. Left out, it is worked out from the clouds themselves; false: they lay no shade */
  shade?: string | false;
  height?: number;
  start?(on: { gl: WebGL2RenderingContext; preset: 'low' | 'medium' | 'high' | 'ultra'; quality: Record<string, number> }): { frame(view: SkyView): void; shade?(view: SkyView): void; stop?(): void } | Promise<{ frame(view: SkyView): void; shade?(view: SkyView): void; stop?(): void }>;
}): unknown;

/** A sky of your own: `export const dusk = sky({ ... })`. It is picked under Sky in the list, beside Clay's. Either `shader`, or `start` to draw it by hand */
export function sky(what: {
  name?: string;
  about?: string;
  props?: Record<string, Prop>;
  /** a number for each of Low, Medium, High and Ultra, under a name the shader knows */
  quality?: Record<string, number[]>;
  /** GLSL with `vec3 sky(vec3 from, vec3 way)` in it: the light that comes along that way */
  shader?: string;
  /** there is something to see under the horizon too (space, a cave, water all round): without it the haze lies there */
  round?: boolean;
  /** what it lights with, asked when it or the sun has changed. Each left out is worked out from the sky itself, and the sun is Clay's. Colours as '#rrggbb'; `sunlight` and `skylight` 1 as on a clear day; `height` in degrees */
  light?(now: { sun: [number, number, number]; height: number; night: boolean; cover: number; props: any }): { sun?: string; sunlight?: number; sky?: string; ground?: string; skylight?: number; haze?: string } | undefined;
  /** drawn by hand: each side of a box round the eye, when something has changed; with `moves`, for ever in turn */
  start?(on: { gl: WebGL2RenderingContext; preset: 'low' | 'medium' | 'high' | 'ultra'; quality: Record<string, number> }): { frame(view: SkyView): void; stop?(): void } | Promise<{ frame(view: SkyView): void; stop?(): void }>;
  moves?: boolean;
}): unknown;

/** What the air is like now, each from 0 to 1 unless said. What is left out is none of it; the wind and the cover, as they are set in the world */
export interface Air {
  rain?: number;
  /** how wet everything is; left out, it follows the rain and dries after it */
  wet?: number;
  /** how much of the sky is covered: the sun goes in with it */
  cover?: number;
  /** how near the haze has come, and its colour, '#rrggbb' */
  haze?: number; hazeColor?: string;
  /** metres a second, and the side it comes from: 0 north, 90 east */
  wind?: number; windFrom?: number;
  lightning?: boolean;
  /** how much of what falls is falling (1 when it is left out), and how much lies on what faces up, and its colour (white) */
  falls?: number; ground?: number; groundColor?: string;
}
/** A weather of your own: `export const snow = weather({ ... })`. It is picked under Weather in the list, beside Clay's. `frame`, or `falls`, or both */
export function weather(what: {
  name?: string;
  about?: string;
  props?: Record<string, Prop>;
  quality?: Record<string, number[]>;
  /** asked before every picture. `time`: seconds since it began; `hour`: the world's, 0 to 24; x, y, z: whoever looks (m, y up) */
  frame?(now: { readonly time: number; readonly dt: number; readonly hour: number; readonly night: boolean; readonly x: number; readonly y: number; readonly z: number; readonly props: any }): Air | undefined;
  falls?: {
    /** how many at the most, for each of Low, Medium, High and Ultra (60,000 is the end of it) */
    many?: number[];
    /** how large (m, from its middle), how fast it comes down (m/s; below 0 it rises), how many times as long as it is wide, and how far round the eye they are (m) */
    size?: number; speed?: number; stretch?: number; box?: number;
    /** they give light of their own (embers); without it they are lit by the sun and the sky */
    glows?: boolean;
    /** GLSL with `vec4 fall(vec2 at, float which)`: one of them, at from -1 to 1 across it, which another number from 0 to 1 for each; and, if they swing, `vec3 sway(float which)`: how far from their way (m) */
    shader?: string;
  };
}): unknown;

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
