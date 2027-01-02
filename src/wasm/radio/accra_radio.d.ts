/* tslint:disable */
/* eslint-disable */

/**
 * what a place in the round is: a song's number, or -1 - a jingle's
 */
export class Programme {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Finds what is on at `t` (s since 1970): its song (`item`), how far into it (`from`) and how long it still has (`left`). False: the station has nothing
     */
    at(t: number): boolean;
    /**
     * Moves the station so that `item` is `from` s in at `t`: a song the player picks, one that ended before its time, the song that plays on when the list has changed.
     * False: it has no such song
     */
    hold(item: number, from: number, t: number): boolean;
    /**
     * `songs`, `jingles`: their lengths (s), less what one laps over the next
     */
    constructor(songs: Float32Array, jingles: Float32Array, every: number, seed: number, shuffled: boolean);
    /**
     * the round's places, for a check
     */
    places(): Int32Array;
    /**
     * Moves it on to the next song (`by` 1) or back to the one before (-1) at `t`, from its beginning
     */
    skip(by: number, t: number): boolean;
    readonly from: number;
    readonly item: number;
    readonly left: number;
    readonly round: number;
}

export class Tags {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the bytes asked for; whether more are (never, once all that can be known is)
     */
    feed(bytes: Uint8Array): boolean;
    /**
     * of a file of `size` bytes called `name`; the first bytes are asked for at once
     */
    constructor(size: number, name: string);
    readonly artist: string;
    readonly ask_at: number;
    readonly ask_len: number;
    /**
     * what the bytes are ("mp3", "m4a", "flac", "ogg", "opus", "wav", "aac"; "": none of them)
     */
    readonly kind: string;
    /**
     * its length by the file's own head (s), 0: it does not say
     */
    readonly seconds: number;
    readonly title: string;
}

/**
 * The noise of a receiver between two stations, made once: `n` samples at `rate`. STAND-IN for a recording (the sound bank has none of a radio): hiss with the slow
 * swell of a dial being turned and two whistles sliding past, through a small speaker's band; its ends fade to nothing, so it can be cut in anywhere.
 */
export function hiss(n: number, rate: number, seed: number): Float32Array;

/**
 * The nearest vehicle with a radio on in the street's snapshot (src/npc/layout.ts: twelve numbers a vehicle, `recs` the run of them): a trotro (`trotro`: 1 for each model that is
 * one) or a taxi within `reach` m of the ear (`x`, `y`, `z` in the records' own axes). Its place in the run x 2, and 1 if it is the one heard before, which is the one within 5 m
 * of where that was (`hx`, `hz`) and is kept until another is 4 m nearer; or -1.
 */
export function near(recs: Float32Array, trotro: Uint8Array, x: number, y: number, z: number, reach: number, hx: number, hz: number): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_programme_free: (a: number, b: number) => void;
    readonly __wbg_tags_free: (a: number, b: number) => void;
    readonly hiss: (a: number, b: number, c: number) => [number, number];
    readonly near: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly programme_at: (a: number, b: number) => number;
    readonly programme_from: (a: number) => number;
    readonly programme_hold: (a: number, b: number, c: number, d: number) => number;
    readonly programme_item: (a: number) => number;
    readonly programme_left: (a: number) => number;
    readonly programme_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly programme_places: (a: number) => [number, number];
    readonly programme_round: (a: number) => number;
    readonly programme_skip: (a: number, b: number, c: number) => number;
    readonly tags_artist: (a: number) => [number, number];
    readonly tags_ask_at: (a: number) => number;
    readonly tags_ask_len: (a: number) => number;
    readonly tags_feed: (a: number, b: number, c: number) => number;
    readonly tags_kind: (a: number) => [number, number];
    readonly tags_new: (a: number, b: number, c: number) => number;
    readonly tags_seconds: (a: number) => number;
    readonly tags_title: (a: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
