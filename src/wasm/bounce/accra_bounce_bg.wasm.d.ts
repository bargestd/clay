/* tslint:disable */
/* eslint-disable */
export const memory: WebAssembly.Memory;
export const __wbg_job_free: (a: number, b: number) => void;
export const __wbg_mixer_free: (a: number, b: number) => void;
export const __wbg_tracer_free: (a: number, b: number) => void;
export const job_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
export const job_out: (a: number, b: number) => [number, number];
export const job_points: (a: number) => number;
export const job_run: (a: number, b: number, c: number, d: number) => number;
export const mixer_bytes: (a: number) => number;
export const mixer_keep: (a: number, b: number, c: number, d: number) => void;
export const mixer_mix: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
export const mixer_new: () => number;
export const mixer_ptr: (a: number, b: number) => number;
export const mixer_put: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
export const mixer_room: (a: number, b: number, c: number, d: number) => void;
export const tracer_add: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
export const tracer_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
export const tracer_propose: (a: number, b: number, c: number, d: number, e: number) => [number, number];
export const tracer_ready: (a: number) => number;
export const __wbindgen_externrefs: WebAssembly.Table;
export const __wbindgen_malloc: (a: number, b: number) => number;
export const __wbindgen_free: (a: number, b: number, c: number) => void;
export const __wbindgen_start: () => void;
