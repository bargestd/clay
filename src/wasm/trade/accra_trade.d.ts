/* tslint:disable */
/* eslint-disable */

/**
 * Drinks somebody else has put out, one by one (Chale City Mall's shelves: wasm/accra-mall stock.rs says which stand where): dealt to the same meshes by the
 * same rules as the stands' own. Its calls are named as `Trade`'s, so src/render/tradeDrinks.ts draws either
 */
export class Shelf {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * dealt as seen from there (three's axes); `view` as `select` has it
     */
    deal(view: Float32Array, x: number, y: number, z: number): void;
    drinks_count(level: number): number;
    drinks_nearest(): number;
    drinks_ptr(level: number): number;
    drinks_step(): number;
    constructor();
    /**
     * the bottles there are, 16 floats each (drinks.rs BOTTLE)
     */
    put(bottles: Float32Array): void;
    set_drink_needs(needs: Float32Array): void;
    set_drink_reach(reach: number, most: number, real: number, near: number, room: Uint32Array, ice_to: number, ice_room: number, feet_to: number): void;
}

export class Trade {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * stands whose ground is wanted after a `select`: four points each at `points_ptr` (x, y as f64), their heights to be
     * written at `heights_ptr` (f64), then `grounded`
     */
    asked(): number;
    /**
     * stands at a level at the last refresh
     */
    at_level(level: number): number;
    /**
     * what somebody carries on their head: the bottles of a set in its own frame, packed one of 64 ways (BOTTLE floats each;
     * src/render/tradeLoads.ts, once for each look at loading; its painted faces are told the same `look`)
     */
    carried_drinks(set: number, look: number, chill: number): Float32Array;
    /**
     * what is solid of the city's own in a box of the ground, for its block's collision job (src/gen/collide.ts), which
     * has the ground: PRIM_REC each, and in the last three whether the ground's height at the stand is still to be added
     * (1) and the stand's own x, y
     */
    city_solids(x0: number, y0: number, x1: number, y1: number, hour: number): Float32Array;
    /**
     * how far the nearest stand drawn in its pieces is from the last `select`'s camera (m; infinite: none)
     */
    closest(): number;
    count(mesh: number): number;
    /**
     * the stands open near a place, the nearest `cap` of them, for the street life (wasm/accra-sim hawk.rs set_stands,
     * CROWD_F floats each: key, east, north, foot, three's yaw, how busy, the seller's x and z, pose, how many customers'
     * places, four of them, how far the seller's feet are over the foot, and each customer's, what each does; then what each
     * sits on, the seller first: seats.rs). The places are sized with the stand; a key is
     * the stand's for good (the city's its record's number, a placed one's from its seed)
     */
    crowd(x: number, y: number, r: number, cap: number, hour: number): Float32Array;
    /**
     * the drinks of the last `select` dealt to their meshes again, the eye having gone further than `drinks_step` (three's axes)
     */
    deal_drinks(cx: number, cy: number, cz: number): void;
    /**
     * the bottles of a list after a `select` or a `deal_drinks` (drinks.rs LISTS; after them the lumps of ice near and further, the
     * mugs' handles near, further and plain, those whose feet are drawn), BOTTLE floats each at `drinks_ptr`
     */
    drinks_count(level: number): number;
    /**
     * how far off the nearest of them is (m)
     */
    drinks_nearest(): number;
    drinks_ptr(level: number): number;
    /**
     * how far the eye may go before they are dealt again (m; infinite: there are none)
     */
    drinks_step(): number;
    /**
     * the city's own of a kind (its recipe) that stands where an edit says it did, by its record's index, or -1. `z`: its foot's
     * height, of one on a floor or a shelf, where others stand right over it (NaN: on the ground, or not known)
     */
    find(kind: number, x: number, y: number, z: number): number;
    /**
     * whether the shops' goods are other than at the last call (their solids are asked for again)
     */
    fronts_moved(): boolean;
    /**
     * the heights are written: the stands stand on the ground (another `select` draws them)
     */
    grounded(): void;
    heights_ptr(): number;
    insts_ptr(mesh: number): number;
    /**
     * a car has knocked over the stand whose solid box stood over (x, y): not drawn from now on. What its loose body is
     * drawn with: its recipe, its box's middle over its foot (x, its underside, z), its size, its colours A, B, C, and
     * its age and seed as an instance has them. Empty: none stands there
     */
    knock(x: number, y: number): Float32Array;
    /**
     * the lamps of the stands open near a place, the nearest `cap` of them, as records of the local lights (20 floats:
     * src/render/lights/records.ts writeLight): a bare LED bulb each, most of them cool, one in three warm
     */
    lamps(x: number, y: number, r: number, cap: number, hour: number): Float32Array;
    /**
     * the light of the lamps over each, one float (barlight.rs)
     */
    lits_ptr(mesh: number): number;
    /**
     * the stand knocked loose that stood at (x, y), where its body is now: `p` and `q` the underside of its solid box and
     * its turn (three's). Its matrix (column by column) and its instance are at `loose_ptr`, twenty numbers; no size when
     * none stood there. Once a frame for each loose one (src/game/draw.ts drawLoose)
     */
    loose(x: number, y: number, px: number, py: number, pz: number, qx: number, qy: number, qz: number, qw: number): void;
    loose_ptr(): number;
    mats_ptr(mesh: number): number;
    /**
     * the stands standing on known ground within `r` m of a place, the city's and the placed: 8 floats each (recipe, x, y,
     * foot, heading's sine and cosine, size, seed), at most `cap`, for their people and their solids
     */
    near(x: number, y: number, r: number, cap: number, hour: number): Float32Array;
    /**
     * `meshes`: how many the pack has; `recipes`, `pieces`, `colours`: its tables
     */
    constructor(meshes: number, recipes: Float32Array, pieces: Float32Array, colours: Float32Array);
    /**
     * what the matrices of the last `select` are told from (the city's x and y, m): the page sets the group there. Far from
     * the city's middle a float knows a place to a millimetre, which is seen on a glass at arm's length
     */
    origin_x(): number;
    origin_y(): number;
    /**
     * the outlines of the city's and the placed stands in a box of the ground (and a kiosk's length round it), eight floats
     * each (four corners, x and y), for what a house's yard is laid out with after them (wasm/accra-gen yard.rs `stands`)
     */
    outlines(x0: number, y0: number, x1: number, y1: number): Float32Array;
    /**
     * the colour (0xRRGGBB) a stand of a seed picks for itself where none is set: `k` 0 its A, 1 its B, 2 its C
     */
    own_colour(recipe: number, seed: number, k: number): number;
    /**
     * the stand a ray meets first (three's axes, `d` of length 1) within `far` m: how far along, which of the city's
     * (its record's index; -1 - n the nth placed), its recipe, x, y, foot. Empty: none
     */
    pick(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): Float32Array;
    /**
     * the same of the ones placed in the editor, `feet` the height each stands at
     */
    placed_solids(feet: Float32Array, hour: number): Float32Array;
    points_ptr(): number;
    /**
     * the ground the stands take within `r` m of a place, for the grass to be kept off it (src/render/grassPress.ts), as
     * its two attributes take them, one after the other, four floats a stand in each, in three's axes: the middle of what
     * is solid of it and its foot (x, y, z, 0); the way its width runs (x, z), half its depth and its width. Shut ones too:
     * the ground under them is as trodden
     */
    press_boxes(x: number, y: number, r: number, cap: number): Float32Array;
    /**
     * the city's own as it came: its record
     */
    record(i: number): Float32Array;
    /**
     * how many of them, the first, are in the picture; the others only throw a shadow into it
     */
    seen(mesh: number): number;
    /**
     * which are drawn at which level: `view` viewCull.pack's 33 floats, the camera in three's axes, the levels' reach (m;
     * near 0: none are made into pieces), the hour (0..24)
     */
    select(view: Float32Array, cx: number, cy: number, cz: number, near: number, mid: number, far: number, hour: number): void;
    /**
     * the lamps of the hand-built bars (barlight.rs LAMP floats each), all of them each time: what stands in them has their
     * light where no real light reaches
     */
    set_bar_lamps(rows: Float32Array): void;
    /**
     * where the hawkers at red lights keep their stores now (the simulation's: src/render/tradeLoads.ts): x, y, height,
     * heading each, of recipe `recipe`
     */
    set_bases(recipe: number, at: Float32Array): void;
    /**
     * the city's own: REC floats each, all of them, once
     */
    set_city(recs: Float32Array): void;
    /**
     * the city's own as the pipeline packs them (public/data/v1/stands.bin, pipeline/accra_pipeline/trade.py: "TRD2", the
     * count, the cells, each cell's place and first stand, then the columns); how many there are, 0 for another file
     */
    set_city_file(b: Uint8Array): number;
    /**
     * the pieces as they are at arm's reach (trade_close.bin, Quality.tradeClose): within `reach` m; `swaps` four numbers
     * each: a piece's near solid and clear mesh and its close ones (-1: no such part), numbered on from the pack's own
     */
    set_close(reach: number, meshes: number, swaps: Int32Array): void;
    /**
     * from how far off each mesh is good enough for each drink (bottles.rs `bottle_needs`)
     */
    set_drink_needs(needs: Float32Array): void;
    /**
     * within `reach` m of the eye a stand's drinks are drawn one by one, `most` at most (Quality.drinks), seen through nearer than
     * `real`; what their meshes' distances are taken by; each list's room (drinks.rs LISTS); the ice's reach and room; how near
     * their feet are drawn
     */
    set_drink_reach(reach: number, most: number, real: number, near: number, room: Uint32Array, ice_to: number, ice_room: number, feet_to: number): void;
    /**
     * the drinks' places at the end of trade.bin (drinks.rs `put`)
     */
    set_drinks(sets: Float32Array, places: Float32Array, lists: Float32Array, items: Uint32Array): void;
    /**
     * the editor's changes to the city's own (EDIT floats each), all of them each time
     */
    set_edits(edits: Float32Array): void;
    /**
     * the recipe each kind of shop puts outside (src/gen/openings.ts SHOP_KINDS' order)
     */
    set_front_recipes(of: Uint32Array): void;
    /**
     * a chunk's props (src/gen/buildingDetail.ts: type, x, y, ground, heading, variant): the goods out in front of its
     * shops are taken from them; none drops the chunk's
     */
    set_fronts(key: number, props: Float32Array): void;
    /**
     * where each recipe's lamp hangs: three floats a recipe, x, height (below 0: it has none), z
     */
    set_lamps(t: Float32Array): void;
    /**
     * how far the long recipes' far form is drawn (Quality.tradeLong, m; 0 or less than the others' reach: as the others)
     */
    set_long(reach: number): void;
    /**
     * stands drawn at the near level at most (Quality.tradeNearCap; 0: all within its reach)
     */
    set_near_cap(n: number): void;
    /**
     * who stands at each recipe's stands, seventeen floats a recipe: the seller's x, height and z, the pose (-1 nobody, 0
     * standing, 1 seated), how many places customers have, four of those (x, z), and what each does there (hawk.rs STAND_F)
     */
    set_people(t: Float32Array): void;
    /**
     * the ones placed from the asset library: REC floats each, all of them each time
     */
    set_placed(recs: Float32Array): void;
    /**
     * what in the recipes is sat on, and the tables: eight floats each (seats.rs Place, after the recipe's number)
     */
    set_seats(t: Float32Array): void;
    /**
     * the recipes' solid boxes, seven floats each (the recipe, its middle and size in the stand's frame): a stand is
     * solid as the one box round them
     */
    set_solids(boxes: Float32Array): void;
    /**
     * how far the eye may go before the stands are chosen again (m; infinite: none has drinks to draw soon, and none near was left out
     * for being beside the view)
     */
    stands_step(): number;
    /**
     * the stations nearest a place, at most `cap`: middle (east, north) and reach each, for the porters (hawk.rs
     * set_porters)
     */
    stations_near(x: number, y: number, cap: number): Float32Array;
    total(): number;
    /**
     * the ground moved (a sculpt, a road laid again): every stand on it asks again
     */
    unground(): void;
    /**
     * the city's own whose place, as the city has them, is in a box of the ground: their records' indices
     */
    within(x0: number, y0: number, x1: number, y1: number): Uint32Array;
}

/**
 * its triangles, the wall's first: it hides most of the rest
 */
export function bottle_faces(sizes: Uint32Array, k: number): Uint16Array;

/**
 * each drink's height (m), then from how many metres each mesh is good enough for it, its cap on, then off
 */
export function bottle_needs(file: Uint8Array): Float32Array;

/**
 * its vertices: which column (0 the one towards the eye, whole numbers either way), which ring (of all the meshes' together), and
 * packed in one: 1 for the top's · 4 x the mesh · 64 x how many columns there are each side of the middle
 */
export function bottle_points(sizes: Uint32Array, k: number): Float32Array;

/**
 * the drinks' table as the shader reads it, four floats a texel: the file's own rows, then for each drink the rows its rings take.
 * A mesh's head: steps, columns on them each side, a cork's steps, flags (rings.py) · a wall's ring: how far along
 * the outline, the least and the greatest rise of its faces, the outline's sample · a top's ring: how far along, 1 a hem, 0, its part
 */
export function bottle_table(file: Uint8Array): Float32Array;

/**
 * its triangles
 */
export function handle_faces(along: number, round: number): Uint16Array;

/**
 * half a mug's handle (part 4): how far round the half towards the eye 0..1, how far up it; the vertex shader bends it by its
 * row's bow
 */
export function handle_points(along: number, round: number): Float32Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_shelf_free: (a: number, b: number) => void;
    readonly __wbg_trade_free: (a: number, b: number) => void;
    readonly bottle_faces: (a: number, b: number, c: number) => [number, number];
    readonly bottle_needs: (a: number, b: number) => [number, number];
    readonly bottle_points: (a: number, b: number, c: number) => [number, number];
    readonly bottle_table: (a: number, b: number) => [number, number];
    readonly handle_faces: (a: number, b: number) => [number, number];
    readonly handle_points: (a: number, b: number) => [number, number];
    readonly shelf_deal: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly shelf_drinks_count: (a: number, b: number) => number;
    readonly shelf_drinks_nearest: (a: number) => number;
    readonly shelf_drinks_ptr: (a: number, b: number) => number;
    readonly shelf_drinks_step: (a: number) => number;
    readonly shelf_new: () => number;
    readonly shelf_put: (a: number, b: number, c: number) => void;
    readonly shelf_set_drink_needs: (a: number, b: number, c: number) => void;
    readonly shelf_set_drink_reach: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly trade_asked: (a: number) => number;
    readonly trade_at_level: (a: number, b: number) => number;
    readonly trade_carried_drinks: (a: number, b: number, c: number, d: number) => [number, number];
    readonly trade_city_solids: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly trade_closest: (a: number) => number;
    readonly trade_count: (a: number, b: number) => number;
    readonly trade_crowd: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly trade_deal_drinks: (a: number, b: number, c: number, d: number) => void;
    readonly trade_drinks_count: (a: number, b: number) => number;
    readonly trade_drinks_nearest: (a: number) => number;
    readonly trade_drinks_ptr: (a: number, b: number) => number;
    readonly trade_drinks_step: (a: number) => number;
    readonly trade_find: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly trade_fronts_moved: (a: number) => number;
    readonly trade_grounded: (a: number) => void;
    readonly trade_heights_ptr: (a: number) => number;
    readonly trade_insts_ptr: (a: number, b: number) => number;
    readonly trade_knock: (a: number, b: number, c: number) => [number, number];
    readonly trade_lamps: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly trade_lits_ptr: (a: number, b: number) => number;
    readonly trade_loose: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly trade_loose_ptr: (a: number) => number;
    readonly trade_mats_ptr: (a: number, b: number) => number;
    readonly trade_near: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly trade_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly trade_origin_x: (a: number) => number;
    readonly trade_origin_y: (a: number) => number;
    readonly trade_outlines: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly trade_own_colour: (a: number, b: number, c: number, d: number) => number;
    readonly trade_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly trade_placed_solids: (a: number, b: number, c: number, d: number) => [number, number];
    readonly trade_points_ptr: (a: number) => number;
    readonly trade_press_boxes: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly trade_record: (a: number, b: number) => [number, number];
    readonly trade_seen: (a: number, b: number) => number;
    readonly trade_select: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly trade_set_bar_lamps: (a: number, b: number, c: number) => void;
    readonly trade_set_bases: (a: number, b: number, c: number, d: number) => void;
    readonly trade_set_city: (a: number, b: number, c: number) => void;
    readonly trade_set_city_file: (a: number, b: number, c: number) => number;
    readonly trade_set_close: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly trade_set_drink_needs: (a: number, b: number, c: number) => void;
    readonly trade_set_drink_reach: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly trade_set_drinks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly trade_set_edits: (a: number, b: number, c: number) => void;
    readonly trade_set_front_recipes: (a: number, b: number, c: number) => void;
    readonly trade_set_fronts: (a: number, b: number, c: number, d: number) => void;
    readonly trade_set_lamps: (a: number, b: number, c: number) => void;
    readonly trade_set_long: (a: number, b: number) => void;
    readonly trade_set_near_cap: (a: number, b: number) => void;
    readonly trade_set_people: (a: number, b: number, c: number) => void;
    readonly trade_set_placed: (a: number, b: number, c: number) => void;
    readonly trade_set_seats: (a: number, b: number, c: number) => void;
    readonly trade_set_solids: (a: number, b: number, c: number) => void;
    readonly trade_stands_step: (a: number) => number;
    readonly trade_stations_near: (a: number, b: number, c: number, d: number) => [number, number];
    readonly trade_total: (a: number) => number;
    readonly trade_unground: (a: number) => void;
    readonly trade_within: (a: number, b: number, c: number, d: number, e: number) => [number, number];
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
