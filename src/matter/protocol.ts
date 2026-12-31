// What the page and the materials engine's worker say to each other (src/workers/matter.worker.ts), and the engine's lists as it
// gives them once (wasm/accra-phys/src/matter/yard.rs matter_lists).
export interface MatRow { id: string; name: string; parent: string; group: string; hue: number; look: number }
export interface SetRow { id: string; name: string; needs: string }
export interface PartRow { name: string; mat: string; half: [number, number, number]; at: [number, number, number]; q: [number, number, number, number] }
export interface KindRow { n: number; id: string; name: string; group: string; say: string; parts: PartRow[] }
export interface RamRow { n: number; id: string; name: string; kg: number; kmh: number; up: number; wheels: number; hard: number }
export interface Lists { fields: number; mats: MatRow[]; sets: SetRow[]; kinds: KindRow[]; rams: RamRow[]; sound0: number }

/** a vehicle's look with its mesh: the kind of vehicle, whether the engine has its model, and that model bent (null: as it was made) */
export interface CoachMsg { kind: number; /** 0 drawn as its box, 1 its model, 2 its model with nobody on it, 3 only who was on it */ worn: number; pos: Float32Array | null; nrm: Float32Array | null; /** a vertex: how far moved (255: 25 cm), what of it is broken (1 a lamp, 2 glass gone, 3 a windscreen) */ hurt: Uint8Array | null }
export interface MeshMsg { coach: CoachMsg | null;  slot: number; clear: boolean; pos: Float32Array; nrm: Float32Array; loc: Float32Array; col: Uint8Array; tag: Uint8Array; idx: Uint32Array }
export type Caps = [loose: number, pieces: number, voices: number, scrapes: number, soft: number];
export type ToYard = { t: 'init'; caps: Caps } | { t: 'call'; n: number; f: string; a: unknown[] } | { t: 'tick'; dt: number; poses: Float32Array; soft: Float32Array };
export type FromYard = { t: 'ready'; lists: Lists; grain: Uint8Array } | { t: 'reply'; n: number; r: unknown; bad?: string } | Frame;
export interface Frame {
  t: 'frame'; poses: Float32Array; soft: Float32Array; softLen: number; softIdx: Uint32Array | null; ev: Float32Array; /** the things drawn from models of their own that moved, came to rest or broke (own.rs: 18 numbers each) */ own: Float32Array; meshes: MeshMsg[]; puddles: Float32Array;
  /** things, pieces, blows, breaks, pieces made, soft things live, bodies awake */
  count: Uint32Array; steps: number; ms: number;
}
/** (yard.rs: SLOTS, POSE; mod.rs: EV_REC and what each event is) */
export const SLOTS = 640, POSE = 8, EV_REC = 12, SOFT_ROOM = 32768;
export const EV = { sound: 1, dust: 2, fate: 3, splash: 4, knock: 5, pour: 6 } as const;
