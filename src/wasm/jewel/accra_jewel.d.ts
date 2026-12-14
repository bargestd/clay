/* tslint:disable */
/* eslint-disable */

/**
 * a body at its rest in base order (a bake's), the frames found on it
 */
export class JewelBody {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * placeFrame at a place (`spot` frame.rs SPOT_*, `finger` 0 thumb .. 4 little): 0, its frame in `frame_out` (o,
     * x, y, z, has radius, radius, has surface, surface); else why not (frame.rs E_* | the slot)
     */
    frame(st: JewelStatics, spot: number, right: boolean, finger: number): number;
    /**
     * the last frame found (FRAME_LEN numbers)
     */
    frame_out(): Float64Array;
    /**
     * placed.ts bodyOf: the rest in the render order (`rest`, `rn`) put in base order (`src` each render vertex's base
     * vertex; each base vertex its first render vertex's), `n` base vertices
     */
    static from_render(rest: Float32Array, rn: Float32Array, src: Uint32Array, n: number): JewelBody;
    /**
     * the last frame's hole, a finger's (HOLE_PLANES × HOLE_WAYS; none: empty)
     */
    hole_out(): Float64Array;
    /**
     * a body already in base order
     */
    constructor(pos: Float32Array, nrm: Float32Array);
    /**
     * the normals in base order (a copy)
     */
    nrm(): Float32Array;
    /**
     * the positions in base order (a copy)
     */
    pos(): Float32Array;
}

/**
 * the skin a chain rests on (jewel.ts chainSkin), and its rests found (chainRest)
 */
export class JewelChainSkin {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * TriIndex.closest(p, bary, rings) on this skin: the triangle (its first-corner index, −1 none) and the
     * barycentrics (the proof's: closest checked against the TypeScript's on its own)
     */
    closest(x: number, y: number, z: number, rings: number): Float64Array;
    /**
     * the chain draped over the skin at its rest (chain.rs chain_drape): `params` its placement's piece with the
     * rest's move, tilt and size in the extra's places; each of its DRAPE_PARTS parts' move in the chain's own frame
     * (3 each), then each part's distance moved (m)
     */
    drape(pts: Float32Array, frame: Float64Array, params: Float64Array, tol: number): Float64Array;
    /**
     * the skin with the clothes over it (jewel.ts dressedSkin, then chainSkin on it): `nrm` the skin's normals,
     * `dress` the regions dressed (neck, torso, upperArm.L, upperArm.R: their indices), the garments' positions and
     * triangles packed one after another with each one's count of floats and of indices and its stand-off where drawn,
     * `room` the room left over the outermost (jewel.ts DRESS_ROOM)
     */
    static dressed(pos: Float32Array, nrm: Float32Array, tri: Uint32Array, labels: Uint8Array, keep: Int32Array, oy: number, dress: Int32Array, cloth_pos: Float32Array, cloth_tri: Uint32Array, cloth_verts: Uint32Array, cloth_tris: Uint32Array, cloth_push: Float64Array, room: number): JewelChainSkin;
    /**
     * `keep` the regions kept (scalp, face, neck, torso, upperArm.L, upperArm.R: their indices), `oy` the neck's
     * height
     */
    constructor(pos: Float32Array, tri: Uint32Array, labels: Uint8Array, keep: Int32Array, oy: number);
    /**
     * the skin's positions it rests on (dressed: as moved out over the clothes; the proof's)
     */
    pos(): Float32Array;
    /**
     * chainRest: `pts` the chain's points, `frame` the neck's frame (FRAME_LEN), `params` its placement's piece
     * (PARAMS_LEN), `tol` how far its links may go into the skin; its move (3), tilt and size
     */
    rest(pts: Float32Array, frame: Float64Array, params: Float64Array, tol: number): Float64Array;
}

/**
 * jewel.ts placement, through a staging of its own (one a thread): a place's frame (FRAME_LEN numbers, as JewelBody
 * gives it) written at 0, the piece's (place.rs PARAMS_LEN) after it, `place` writes the 4 × 4 matrix by columns
 * after those, then a ring's grow each way round (jewel.ts ringGrow, HOLE_WAYS; 0 for any other piece). A ring's
 * frame's hole goes in a staging of its own (`hole_ptr`: 1 if there is one, then HOLE_PLANES × HOLE_WAYS)
 */
export class JewelPlacer {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where the hole's staging is (1 + HOLE_PLANES × HOLE_WAYS f64s)
     */
    hole_ptr(): number;
    constructor();
    place(): void;
    /**
     * where the staging is (FRAME_LEN + PARAMS_LEN + 16 + HOLE_WAYS f64s)
     */
    ptr(): number;
}

/**
 * placed.ts place(): each piece where its bone has it in a pose, `M` its placement, carried by its street bone's map
 * from the rest (shoe.ts boneMap: street ∘ fromRest), or, where the body is skinned on the full rig and the piece has
 * a full rig bone (`set_full`), by that bone's skin matrix after the street bone's map from the rest (shoe.ts fullMap:
 * bones ∘ fromRest; 14 Dec 2026, a ring rode its street finger bone 7 mm, up to 19, off the finger the full rig
 * skins). Its pieces and the rest's maps are kept; a pose is written into its staging (`street_ptr`, and the full
 * rig's bones into `bones_ptr`'s), then `place` (or `place_full`) writes each piece's matrix (16 numbers, by columns)
 * at its slot in `out_ptr`
 */
export class JewelPoser {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where the full rig's bones of a pose are written (`len` f32s: the staging grown to it first; read the pointer
     * again after, the memory may have moved)
     */
    bones_ptr(len: number): number;
    clear(): void;
    /**
     * `street_len` a pose's numbers (48 bones × 12)
     */
    constructor(street_len: number);
    /**
     * a slot emptied
     */
    off(slot: number): void;
    /**
     * where the matrices are read (16 f64s a slot)
     */
    out_ptr(): number;
    /**
     * each piece's matrix in the pose staged (mul(boneMap(street, fromRest, bone), M)); the slots written
     */
    place(): number;
    /**
     * each piece's matrix in the pose staged with the full rig's bones staged too: a piece with a full rig bone by
     * mul(fullMap(bones, full, fromRest, bone), M), the others as `place`; the slots written
     */
    place_full(): number;
    /**
     * the body's maps from its rest (the rig's fromRest)
     */
    set_from_rest(from_rest: Float32Array): void;
    /**
     * a slot's full rig bone (its place in the pose's bones; -1: none, carried by its street bone)
     */
    set_full(slot: number, full: number): void;
    /**
     * a piece at a slot: its placement and its street bone
     */
    set_piece(slot: number, m: Float64Array, bone: number): void;
    street_len(): number;
    /**
     * where a pose is written (street_len f32s)
     */
    street_ptr(): number;
}

/**
 * what the frames are found from that is the body pack's (once a pack): each base vertex's region, the base mesh,
 * its triangles, the ears' vertices; the contract's sockets, the face's landmarks, the regions' indices and the neck's
 * base, by slot (frame.rs SOCKETS, FACES, REGIONS)
 */
export class JewelStatics {
    free(): void;
    [Symbol.dispose](): void;
    constructor(labels: Uint8Array, base: Float32Array, tri: Uint32Array, ears: Uint32Array);
    /**
     * a face landmark's base vertex
     */
    set_face(slot: number, vertex: number): void;
    /**
     * the neck's base (landmarks.neckBase): its triangle and barycentrics
     */
    set_neck_base(t0: number, t1: number, t2: number, b0: number, b1: number, b2: number): void;
    /**
     * the regions' indices: neck, hand.L, hand.R, forearm.L, forearm.R (−1: none)
     */
    set_regions(r: Int32Array): void;
    /**
     * a socket (SocketDef: its vertices and weights, its triangle, its rest's turn)
     */
    set_socket(slot: number, verts: Uint32Array, w: Float64Array, t0: number, t1: number, t2: number, qx: number, qy: number, qz: number, qw: number): void;
}

/**
 * placed.ts statics' ears: the base vertices whose byte in face-parts.bin's regions is `k`
 */
export function jewel_ears(bytes: Uint8Array, k: number): Uint32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_jewelbody_free: (a: number, b: number) => void;
    readonly __wbg_jewelchainskin_free: (a: number, b: number) => void;
    readonly __wbg_jewelplacer_free: (a: number, b: number) => void;
    readonly __wbg_jewelposer_free: (a: number, b: number) => void;
    readonly __wbg_jewelstatics_free: (a: number, b: number) => void;
    readonly jewel_ears: (a: number, b: number, c: number) => [number, number];
    readonly jewelbody_frame: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly jewelbody_frame_out: (a: number) => [number, number];
    readonly jewelbody_from_render: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly jewelbody_hole_out: (a: number) => [number, number];
    readonly jewelbody_new: (a: number, b: number, c: number, d: number) => number;
    readonly jewelbody_nrm: (a: number) => [number, number];
    readonly jewelbody_pos: (a: number) => [number, number];
    readonly jewelchainskin_closest: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly jewelchainskin_drape: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly jewelchainskin_dressed: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number) => number;
    readonly jewelchainskin_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly jewelchainskin_pos: (a: number) => [number, number];
    readonly jewelchainskin_rest: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly jewelplacer_hole_ptr: (a: number) => number;
    readonly jewelplacer_new: () => number;
    readonly jewelplacer_place: (a: number) => void;
    readonly jewelplacer_ptr: (a: number) => number;
    readonly jewelposer_bones_ptr: (a: number, b: number) => number;
    readonly jewelposer_clear: (a: number) => void;
    readonly jewelposer_new: (a: number) => number;
    readonly jewelposer_off: (a: number, b: number) => void;
    readonly jewelposer_out_ptr: (a: number) => number;
    readonly jewelposer_place: (a: number) => number;
    readonly jewelposer_place_full: (a: number) => number;
    readonly jewelposer_set_from_rest: (a: number, b: number, c: number) => void;
    readonly jewelposer_set_full: (a: number, b: number, c: number) => void;
    readonly jewelposer_set_piece: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly jewelposer_street_len: (a: number) => number;
    readonly jewelposer_street_ptr: (a: number) => number;
    readonly jewelstatics_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly jewelstatics_set_face: (a: number, b: number, c: number) => void;
    readonly jewelstatics_set_neck_base: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly jewelstatics_set_regions: (a: number, b: number, c: number) => void;
    readonly jewelstatics_set_socket: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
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
