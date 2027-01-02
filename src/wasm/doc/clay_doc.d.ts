/* tslint:disable */
/* eslint-disable */

export class Doc {
    free(): void;
    [Symbol.dispose](): void;
    back(changes: string): void;
    begin(): string;
    changes(): string;
    clashes(changes: string): string;
    /**
     * `parts`: a list of [path, value], or [path] for what is gone. Whether anything changed
     */
    edit(by: string, step: number, label: string, parts: string): boolean;
    found(text: string): void;
    go(changes: string, saved_at: string): string;
    hear(by: string, step: number, label: string, changes: string, own: boolean): void;
    mine(): string;
    /**
     * `text`: the file's data as JSON.stringify writes it
     */
    constructor(text: string);
    /**
     * the operations since one of them, in order
     */
    ops(after: number): string;
    part(path: string): string | undefined;
    quiet(keep: string): void;
    settled(): void;
    stop(): void;
    take(by: string, step: number, label: string, changes: string): void;
    text(): string;
    /**
     * {"did": changes, "left": how many}, or nothing to do
     */
    turn(by: string, again: boolean): string | undefined;
    untouched(): void;
    went(): void;
    whole(text: string): void;
    readonly behind: boolean;
}

/**
 * prefabs (../prefab.rs; src/prefab): the world's masters, and its copies laid out
 */
export class Prefabs {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a list of copies: {"lists":{list:[records]},"bad":[[copy,why]],"asleep":[[copy,piece]]}
     */
    lay(copies: string): string;
    static local(copy: string, list: string, now: string): string;
    loops(outer: string, inner: string): boolean;
    constructor(masters: string);
    own(copy: string, piece: string, now: string): string | undefined;
    set(id: string, master?: string | null): void;
    within(id: string): string[];
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_doc_free: (a: number, b: number) => void;
    readonly __wbg_prefabs_free: (a: number, b: number) => void;
    readonly doc_back: (a: number, b: number, c: number) => void;
    readonly doc_begin: (a: number) => [number, number];
    readonly doc_behind: (a: number) => number;
    readonly doc_changes: (a: number) => [number, number];
    readonly doc_clashes: (a: number, b: number, c: number) => [number, number];
    readonly doc_edit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly doc_found: (a: number, b: number, c: number) => void;
    readonly doc_go: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly doc_hear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly doc_mine: (a: number) => [number, number];
    readonly doc_new: (a: number, b: number) => number;
    readonly doc_ops: (a: number, b: number) => [number, number];
    readonly doc_part: (a: number, b: number, c: number) => [number, number];
    readonly doc_quiet: (a: number, b: number, c: number) => void;
    readonly doc_settled: (a: number) => void;
    readonly doc_stop: (a: number) => void;
    readonly doc_take: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly doc_text: (a: number) => [number, number];
    readonly doc_turn: (a: number, b: number, c: number, d: number) => [number, number];
    readonly doc_untouched: (a: number) => void;
    readonly doc_went: (a: number) => void;
    readonly doc_whole: (a: number, b: number, c: number) => void;
    readonly prefabs_lay: (a: number, b: number, c: number) => [number, number];
    readonly prefabs_local: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly prefabs_loops: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly prefabs_new: (a: number, b: number) => number;
    readonly prefabs_own: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly prefabs_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly prefabs_within: (a: number, b: number, c: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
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
