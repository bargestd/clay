/* tslint:disable */
/* eslint-disable */

/**
 * what an edit leaves: the added plants to be stood on the ground, and the beds
 */
export class Edits {
    free(): void;
    [Symbol.dispose](): void;
    add_n(): number;
    /**
     * floats (x, y, record) a plant to be stood on the ground: the city's own x, y
     */
    add_ptr(): number;
    beds_n(): number;
    /**
     * the beds: x, z from the chunk's middle, (the ground's height, the caller's), crown radius, base, top, leaf, then a
     * row of leaves, a seed, and which record it is under
     */
    beds_ptr(): number;
    /**
     * nothing from an edit: a chunk with none
     */
    clear(): void;
    /**
     * Every road-side tree of a chunk's records (inst, prm, as the edits left them: one whose crown, or the metre
     * past it, is over a road surface of road_mask's, where the painted leaves lay before) not given its own leaves by
     * an edit nor switched off by one: a bed of `row` (the default leaves, LV floats; Kobina, 21 Dec 2026: "add fallen
     * leaves to only the plant that had the previous flat texture (only road side trees)"). Not the shrubs or the
     * palms. Without road_mask for this chunk, none. Returns the beds there are now.
     */
    default_beds(inst: Float32Array, prm: Uint8Array, row: Float32Array, key: number): number;
    constructor();
    /**
     * The chunk's road surfaces (the road pack's: `verts` x, y pairs times `q` from the chunk's centre, `rings` each
     * ring's vertex count, `surfs` each surface's ring count, its holes after its outline) filled at 2 m, for
     * default_beds' road-side trees. Empty: a chunk with no roads.
     */
    road_mask(verts: Int32Array, q: number, rings: Uint16Array, surfs: Uint16Array): void;
    /**
     * Where the city's own plants of the next chunk do not stand: on a station's plot or a platform (`plots`: nine numbers each, src/rail/laid.ts `clear`, of which the
     * first six are read) and on a track (`tracks`: x0, y0, x1, y1). What is planted by hand stands where it was put. Taken by one `edit`, then forgotten
     */
    set_clear(plots: Float64Array, tracks: Float64Array): void;
    /**
     * four floats a tree's model and a shrub's kind: radius, base and top at scale 1, leaf
     */
    set_crowns(models: Float32Array, shrubs: Float32Array): void;
}

/**
 * The tables, the plants' worker-side code: one a generation worker, filled once from TypeScript
 */
export class Plants {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * One chunk's plants (src/gen/vegetation.ts buildVegChunk): its `count` placements (x, y in 1/4096ths of the chunk,
     * a, b, and the shrubs' stored kinds where `kinds` is not empty), its 16 cells' counts, its key, centre and side;
     * `density` the share kept (the large always), `only` the look checks' one model (-1 none). Returns the plants
     * kept; their records in inst / prm (the ground's height left 0), the cells' counts, and their places in lxy.
     */
    build(x: Uint16Array, y: Uint16Array, a: Uint8Array, b: Uint8Array, kinds: Uint8Array, cells: Uint16Array, key: number, c0: number, c1: number, size: number, density: number, only: number): number;
    cells_ptr(): number;
    /**
     * src/veg/dealt.ts vegDeal: a tree's model and record scale by its species and tone (a plant placed by hand)
     */
    deal(sp: number, tone: number, x: number, y: number, h: number, hp: number, s: number): number;
    /**
     * src/veg/dealt.ts vegDealCity: one of the pipeline's trees, its colour the city's; its tone after in `tone()`
     */
    deal_city(sp: number, tone: number, x: number, y: number, h: number, hp: number, s: number): number;
    /**
     * A chunk's records (inst, prm, cells) with its edits, into inst / prm / cells; returns how many.
     * `removed`: the plants taken out (qx * 4096 + qy); `masks`: the areas' bits, one after the other
     */
    edit(e: Edits, inst: Float32Array, prm: Uint8Array, cells: Uint16Array, removed: Int32Array, added: Float64Array, areas: Float64Array, masks: Uint8Array, leaves: Float32Array, key: number, c0: number, c1: number, size: number, density: number): number;
    inst_ptr(): number;
    lxy_ptr(): number;
    constructor();
    prm_ptr(): number;
    /**
     * the city's colours (src/veg/dealt.ts): the three colour pools (coloured, green and yellow, green and white), their
     * shares, the green's share in flower, the colour kind and the flamboyant
     */
    set_city(pools: Int32Array, shares: Float64Array, flowering: number, colour_kind: number, flamboyant: number): void;
    /**
     * the city's colours dealt (the default) or every tree as its pipeline tone says, as before 12 Dec 2026 (the look
     * checks' ?vegcity=0, to measure what the colours cost)
     */
    set_city_on(on: boolean): void;
    /**
     * the shrubs' kinds a plant placed by hand is dealt from (src/veg/shrubs.ts SHRUB_GARDEN)
     */
    set_garden(k: Uint32Array, w: Float64Array): void;
    /**
     * every kind's height range (its sizes' lowest and highest over 0) and its look rows: `looks` rows of `len` models
     * from `at` in `rows`
     */
    set_kinds(lo: Float64Array, hi: Float64Array, at: Uint32Array, looks: Uint32Array, len: Uint32Array, rows: Int32Array): void;
    /**
     * the palms' models by species (-1 none), the species' heights, the height classes' factors, the size classes' scales
     */
    set_misc(palms: Int32Array, species_h: Float64Array, ht: Float64Array, scale: Float64Array): void;
    /**
     * every model's height at scale 1, kind and whether it flowers (src/veg/eden.gen.ts VEG_TREE_MODELS)
     */
    set_models(height: Float64Array, kind: Int32Array, flower: Uint8Array): void;
    /**
     * the pools: `of` (64: species * 8 + tone, the pool it deals from or -1), each pool `n` entries from `at` and its
     * `total`; the entries' kind, look, running weight and tone
     */
    set_pools(of: Int32Array, at: Uint32Array, n: Uint32Array, total: Float64Array, kind: Int32Array, look: Uint8Array, acc: Float32Array, tone: Uint8Array): void;
    /**
     * the shrubs' kind lists (src/veg/shrubs.ts SHRUB_ANY, NEW_WILD, NEW_GARDEN): kinds and weights
     */
    set_shrubs(any_k: Uint32Array, any_w: Float64Array, wild_k: Uint32Array, wild_w: Float64Array, garden_k: Uint32Array, garden_w: Float64Array): void;
    /**
     * the tone the last deal_city dealt
     */
    tone(): number;
}

export class Selector {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * A chunk's plants: `inst` is x, y, z, scale a plant (x and z from the chunk origin, y the ground height), `prm`
     * its four parameter bytes, `cells` the 16 cell counts in order.
     */
    add_chunk(key: number, ox: number, oz: number, inst: Float32Array, prm: Uint8Array, cells: Uint16Array): void;
    /**
     * How much tree stands over each part of the square of side `2 half` centred on (`ox`, `oz`) (a chunk's), as
     * CAN_N x CAN_N bytes (row j at z = oz - half + (j + 0.5) cell, x the same way): 255 under a crown, falling off
     * to 0 a little past its edge, where its leaves still fall. From the trees of every loaded chunk that reach the
     * square, so a crown over a chunk's edge is in both chunks' tiles; shrubs and plants under 3 m left out. The
     * roads' fallen leaves lie only where this is (src/render/canopyAtlas.ts, roadMaterial.ts ROAD_LEAVES). Returns
     * the trees laid; the tile is at `canopy_ptr` until the next call.
     */
    canopy(ox: number, oz: number, half: number): number;
    canopy_ptr(): number;
    chunk_count(): number;
    far_b_ptr(): number;
    /**
     * The chunk last added: its block (u32::MAX: it has no impostors), the first plant of its run, its plants, its
     * block's origin, and its records (`far_n()` of them in `far_f`, four floats each, and `far_b`, a word each).
     */
    far_block(): number;
    /**
     * the block the last add or remove left without a chunk (u32::MAX: none): the page may free it
     */
    far_emptied(): number;
    far_f_ptr(): number;
    far_n(): number;
    far_ox(): number;
    far_oz(): number;
    far_start(): number;
    /**
     * the last pass in numbers (HEAD floats): the lists' counts, the thresholds at 24, plants looked at at 27, runs
     * at 33, plants held at 34, blocks in use at 35
     */
    head_ptr(): number;
    hidden(): number;
    /**
     * the impostors' hiding after the last pass (`hide`): rows of HIDE_W floats, as many as the view's rows
     */
    hide_ptr(): number;
    /**
     * where list `l` (model * 4 + rung) started in the output after the last pass, and how many records it put there
     */
    list_at(l: number): number;
    list_count(l: number): number;
    loaded(): number;
    /**
     * `caps`: the records the trees of each rung may take in all (cards, mid crown, far crown, shadow), then each
     * shrub kind's on its near and far rungs, fade bands included. A rung's stretch comes first (its models' lists in
     * it one after another: `list_at` and `list_cap` of a tree's list are its rung's), then each shrub list's own place
     */
    constructor(caps: Uint32Array);
    out_b_ptr(): number;
    out_f_ptr(): number;
    /**
     * records `out_f` and `out_b` hold (every list's place, used or not)
     */
    out_len(): number;
    ranges_len(): number;
    /**
     * the runs of impostors in view: block, first index byte, indices, three floats a run
     */
    ranges_ptr(): number;
    remove_chunk(key: number): void;
    /**
     * The instance lists for a camera. `p`:
     *   0..3  camera position (world, three.js axes)
     *   3     pixels a metre of plant covers at a metre's distance (viewport height / (2 tan(fov / 2)))
     *   4..7  pixel heights where cards, the mid crown and the far crown end (0 for cards: none on this preset)
     *   7     fade band (share of a threshold on each side of it)
     *   8     extra share kept on each side for the camera's travel until the next call
     *   9..12 caps: plants as cards, as mid crowns, as far crowns
     *   12    shadow range (m, horizontal; 0 = none)   13 its cap
     *   14,15 the origin the records are written from (x, z)
     *   16..40 six planes of the (widened) view frustum, normals inward: nx, ny, nz, d
     *   40    the radius impostors are drawn within (m, horizontal)   41 the height on screen under which they are not (px)
     *   42,43 the shrubs' near and far models above these heights on screen (px)   44,45 their caps
     *   46..55 the hiding (`hide`, Quality.vegHide): the view's turn (world to view, rows), 55, 56 the wide frustum's
     *   scales, 57 its rows (0: off), 58 how far the camera may go before the next call (m); 60 is the worker's
     * The records are in `out_f` and `out_b` at each list's place; the counts and the rest are in `head`. Returns the
     * number of records written.
     */
    select(p: Float32Array): number;
    /**
     * Keep the impostors: `verts` vertices a plant (4, or 8 with a trunk strip), `plants` to a block, a chunk within
     * `span` metres of its block's origin.
     */
    set_far(verts: number, plants: number, span: number): void;
    /**
     * per tree model (src/veg/eden.gen.ts VEG_TREE_MODELS): its height at scale 1 (m)
     */
    set_models(height: Float32Array): void;
    /**
     * per shrub kind: its height at scale 1 (m)
     */
    set_shrubs(height: Float32Array): void;
    /**
     * the pixel thresholds of the last pass (0 cards, 1 mid crown, 2 far crown); f32::MAX = that rung is off
     */
    shrub_threshold(k: number): number;
    threshold(k: number): number;
    /**
     * plants the last pass looked at one by one, and plants held
     */
    visited(): number;
}

export class TexKit {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the memory let go (the worker keeps the module for the next picture)
     */
    clear(): void;
    /**
     * src/veg/coverMips.ts coverMips over the loaded picture: its levels below it down to 1 x 1 (`levels()` of them),
     * `ch` the cover's channel, `cut` the shader's test, `srgb` the colour averaged as light. Each value as the
     * TypeScript makes it, in the same order (a byte's cover and its sRGB decode read from tables of what the division
     * and the decode give; a texel's place among the tiles from per-column and per-row tables), rows walked as slices
     */
    cover(ch: number, cut: number, srgb: boolean): number;
    /**
     * src/workers/veg.worker.ts halveFlat, `times` over (each while both sides are over 8): the loaded picture's sides
     * halved, its colour averaged as light where `srgb`, its alpha as it is. The result is the picture (`px`, `width`,
     * `height`)
     */
    halve_flat(times: number, srgb: boolean): void;
    /**
     * src/workers/veg.worker.ts halve, `times` over (while a layer's side is over 8): a strip of `layers` square layers
     * each to half its side, the mean of four texels. The result is the picture (`width` its layers' side)
     */
    halve_layers(times: number, layers: number): void;
    height(): number;
    /**
     * level `l` (1 the first below the picture)'s start in `out`, width and height
     */
    level_at(l: number): number;
    level_h(l: number): number;
    level_w(l: number): number;
    /**
     * The picture written into `room` as the decoder gave it (top row first), made RGBA with alpha as stored and bottom
     * row first, within each of `layers` bands of rows on its own (a strip of square layers: each layer's rows turned
     * in place, as src/workers/veg.worker.ts flipInto did). `fmt`: 0 RGBA, 1 RGBX (alpha 255), 2 BGRA, 3 BGRX.
     */
    load(fmt: number, layers: number): void;
    /**
     * The mip levels below the loaded picture, down to 1 x 1, made here so the GPU makes none while the game runs
     * (13 Dec 2026: three.js rebuilt a texture array's every level after each layer it sent, 118 times for the barks
     * and the shrubs, about 17 ms of the GPU's time each). The picture is a strip of `layers` layers, each `width` x
     * height / `layers` (one: a flat picture); each texel the mean of the four under it, its colour averaged as light
     * where `srgb` (the sRGB decode table, the 4096-step encode), its alpha and a linear picture's channels as they
     * are, rounded. Each level holds all the layers one after another (`level_at`, and `level_w` x `level_h` a layer);
     * returns how many levels. Checked against the GPU's own generateMipmap: tools/veg/texcheck.ts mipCheck
     */
    mips(layers: number, srgb: boolean): number;
    constructor(lin: Float32Array, enc: Uint8Array);
    out_ptr(): number;
    px_len(): number;
    px_ptr(): number;
    /**
     * Room for a w x h picture (RGBA): its bytes are written straight into it (`px_ptr`), then `load` sorts them
     */
    room(w: number, h: number): number;
    width(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_edits_free: (a: number, b: number) => void;
    readonly __wbg_plants_free: (a: number, b: number) => void;
    readonly __wbg_selector_free: (a: number, b: number) => void;
    readonly __wbg_texkit_free: (a: number, b: number) => void;
    readonly edits_add_n: (a: number) => number;
    readonly edits_add_ptr: (a: number) => number;
    readonly edits_beds_n: (a: number) => number;
    readonly edits_beds_ptr: (a: number) => number;
    readonly edits_clear: (a: number) => void;
    readonly edits_default_beds: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly edits_new: () => number;
    readonly edits_road_mask: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly edits_set_clear: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly edits_set_crowns: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly plants_build: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number) => number;
    readonly plants_cells_ptr: (a: number) => number;
    readonly plants_deal: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly plants_deal_city: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly plants_edit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number) => number;
    readonly plants_inst_ptr: (a: number) => number;
    readonly plants_lxy_ptr: (a: number) => number;
    readonly plants_new: () => number;
    readonly plants_prm_ptr: (a: number) => number;
    readonly plants_set_city: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly plants_set_city_on: (a: number, b: number) => void;
    readonly plants_set_garden: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly plants_set_kinds: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly plants_set_misc: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly plants_set_models: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly plants_set_pools: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number) => void;
    readonly plants_set_shrubs: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly plants_tone: (a: number) => number;
    readonly selector_add_chunk: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly selector_canopy: (a: number, b: number, c: number, d: number) => number;
    readonly selector_canopy_ptr: (a: number) => number;
    readonly selector_chunk_count: (a: number) => number;
    readonly selector_far_b_ptr: (a: number) => number;
    readonly selector_far_block: (a: number) => number;
    readonly selector_far_emptied: (a: number) => number;
    readonly selector_far_f_ptr: (a: number) => number;
    readonly selector_far_n: (a: number) => number;
    readonly selector_far_ox: (a: number) => number;
    readonly selector_far_oz: (a: number) => number;
    readonly selector_far_start: (a: number) => number;
    readonly selector_head_ptr: (a: number) => number;
    readonly selector_hidden: (a: number) => number;
    readonly selector_hide_ptr: (a: number) => number;
    readonly selector_list_at: (a: number, b: number) => number;
    readonly selector_list_count: (a: number, b: number) => number;
    readonly selector_loaded: (a: number) => number;
    readonly selector_new: (a: number, b: number) => number;
    readonly selector_out_b_ptr: (a: number) => number;
    readonly selector_out_f_ptr: (a: number) => number;
    readonly selector_out_len: (a: number) => number;
    readonly selector_ranges_len: (a: number) => number;
    readonly selector_ranges_ptr: (a: number) => number;
    readonly selector_remove_chunk: (a: number, b: number) => void;
    readonly selector_select: (a: number, b: number, c: number) => number;
    readonly selector_set_far: (a: number, b: number, c: number, d: number) => void;
    readonly selector_set_models: (a: number, b: number, c: number) => void;
    readonly selector_set_shrubs: (a: number, b: number, c: number) => void;
    readonly selector_shrub_threshold: (a: number, b: number) => number;
    readonly selector_threshold: (a: number, b: number) => number;
    readonly selector_visited: (a: number) => number;
    readonly texkit_clear: (a: number) => void;
    readonly texkit_cover: (a: number, b: number, c: number, d: number) => number;
    readonly texkit_halve_flat: (a: number, b: number, c: number) => void;
    readonly texkit_halve_layers: (a: number, b: number, c: number) => void;
    readonly texkit_height: (a: number) => number;
    readonly texkit_level_at: (a: number, b: number) => number;
    readonly texkit_level_h: (a: number, b: number) => number;
    readonly texkit_level_w: (a: number, b: number) => number;
    readonly texkit_load: (a: number, b: number, c: number) => void;
    readonly texkit_mips: (a: number, b: number, c: number) => number;
    readonly texkit_new: (a: number, b: number, c: number, d: number) => number;
    readonly texkit_out_ptr: (a: number) => number;
    readonly texkit_px_len: (a: number) => number;
    readonly texkit_px_ptr: (a: number) => number;
    readonly texkit_room: (a: number, b: number, c: number) => number;
    readonly texkit_width: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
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
