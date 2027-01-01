/* tslint:disable */
/* eslint-disable */

export class Mall {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the same with the open court's own sky in it: where in the picture anything of the open air is, empty where nothing is
     */
    air_in_view(m: Float32Array, ex: number, ey: number, which: number): Float32Array;
    /**
     * where one stands having just come in to a shop, and the way that shows the most of it: east, north, level, turn (degrees from north). Clear of what
     * stands there; empty for a shop with no room to stand
     */
    arrive(i: number): Float32Array;
    /**
     * what is out of sight (sight.rs): left out (as it comes) or drawn all the same, to compare the two
     */
    ask_walls(on: boolean): void;
    /**
     * The last shop is a branch of one of the mall's in another building (the airport's: src/mall/branch.ts): its floor, how high its front may go, whose lettering it has, which part of
     * that building it is in. None of the mall is made then
     */
    at_branch(z: number, tall: number, word: number, part: number): void;
    boards(): Float32Array;
    /**
     * what a walker meets of its shops: from, to, the floor it stands on (five numbers each)
     */
    branch_walls(): Float32Array;
    /**
     * everything but what is in the shops; how many triangles
     */
    build(): number;
    /**
     * the last shop's ceiling (0xrrggbb), before `build`
     */
    ceiling(c: number): void;
    /**
     * the floors: the walkways on their slopes, the court, every room, upstairs and the stair to it
     */
    collide_floors(): Float32Array;
    /**
     * the walls, the fittings and the rails, but not the doors (`leaf_line`), nor the lift's (`lift_movers`)
     */
    collide_walls(): Float32Array;
    colours(glass: boolean): Uint8Array;
    /**
     * the jets' pad: its middle (east, north, up), the way its long side runs (rad, anticlockwise from east), its size, its jets along and across
     */
    court_pad(): Float32Array;
    /**
     * is the floor of the open court seen from a place over the roofs, no further than `far`: the pit is some 8 m deep under its parapet and 40 m across
     */
    court_seen(x: number, y: number, up: number, far: number): boolean;
    /**
     * the door a hand could reach from a place facing a way (east, north): the shop's number (-1 none, -2 the mall's own), and whether it is open
     */
    door_near(x: number, y: number, z: number, fx: number, fy: number): Int32Array;
    /**
     * a shop's door: its middle and the way out of it
     */
    door_of(i: number): Float32Array;
    /**
     * the doors a step on, given who is about (east, north, their level, ...): each leaf that moved, its number then its place (17 numbers)
     */
    doors(dt: number, who: Float32Array): Float32Array;
    /**
     * rows of drinks in all, tins and bottles
     */
    drink_rows(): Uint32Array;
    /**
     * which thing for sale is which of the city's drinks (-1: none); before anything is fitted
     */
    drinks(of: Int32Array): void;
    /**
     * the pieces that stand where they are and bear what is on them: tables, sofas, beds
     */
    firm_pieces(): Uint32Array;
    /**
     * the court's tables, the same way: its shop is one past the last
     */
    fit_court(seed: number): number;
    /**
     * a kiosk in the walkways (kiosk.rs), after the court; how many there are
     */
    fit_kiosk(k: number): number;
    /**
     * lamps of its own (east, north, up)
     */
    fit_lamps(): Float32Array;
    /**
     * a shop fitted out (kinds as `fit`): its standing things into `room_*`, its goods into `goods_*`; how many goods. Its solids stay, for `step`
     */
    fit_shop(i: number, kind: number, style: number, seed: number): number;
    /**
     * the outside models that are no shop's goods (lift cabins, the doors' eyes, seats in the walkways): the places of one kind
     */
    fixed_at(k: number): Float32Array;
    floor(x: number, y: number): number;
    /**
     * how far a place is from the inside: 0 in the mall, else metres to the nearest way in
     */
    from_in(x: number, y: number): number;
    /**
     * how deep shop `i` is behind one of its fronts (m)
     */
    front_deep(i: number, ax: number, ay: number, bx: number, by: number): number;
    /**
     * a front (a shop's, then the mall's ways out): 0 near by, 1 far off, 2 what its letters throw on the wall
     */
    front_piece(i: number, what: number): Piece;
    /**
     * how high a shop's glass goes
     */
    front_top(i: number): number;
    /**
     * the shops' fronts then the mall's own ways out
     */
    fronts(): number;
    /**
     * which fronts are within `r` of a place
     */
    fronts_near(x: number, y: number, r: number): Uint8Array;
    goods_colours(lot: number, far: boolean): Uint8Array;
    /**
     * how many of each piece, in the order the places and colours below are in
     */
    goods_counts(lot: number, far: boolean): Uint32Array;
    /**
     * a lot's places and colours, in the order of its counts
     */
    goods_places(lot: number, far: boolean): Float32Array;
    /**
     * where the plants of a kind stand: a matrix each (three's axes)
     */
    green_places(kind: number): Float32Array;
    /**
     * a shop's ceiling lamps, on a grid square to its door: at most about sixteen however large it is (east, north, up)
     */
    hall_lamps(i: number): Float32Array;
    /**
     * What the ear at (x, y), standing on `z` and turned `yaw` degrees from north, hears: every tenth of a second LOOPS going sounds first (their count is in
     * `heard_loops`), then what happened. `people` 0 to 1: how busy the mall is. How many numbers there are at `heard_ptr`
     */
    hear(dt: number, x: number, y: number, z: number, yaw: number, people: number): number;
    /**
     * something happened that the mall does not see by itself (the lift taken, a shutter going, a thing knocked over): heard at the next `hear`. `sort` and `loud` 0 to 1 as `KNOCK` has them
     */
    heard_happen(what: number, sort: number, loud: number, x: number, y: number, z: number): void;
    /**
     * whether the going sounds are in what was heard last
     */
    heard_loops(): boolean;
    heard_ptr(): number;
    /**
     * how many numbers the going sounds take, and one thing that happened
     */
    heard_sizes(): Uint32Array;
    index(glass: boolean): Uint32Array;
    /**
     * the water dispenser's bottle among the city's drinks: upright, and on its neck
     */
    kegs(up: number, turned: number): void;
    /**
     * one of them moved since they were laid last
     */
    kegs_moved(): boolean;
    kiosks(): number;
    /**
     * Something was heard at (x, y, z), `hard` or only slid: which of `knock_names` it is, by the loose thing nearest there; -1 when the mall has no recording of it.
     * `broke`: a plate, a cup, a vase in pieces
     */
    knock_as(broke: boolean, hard: boolean, x: number, y: number, z: number): number;
    static knock_names(): string;
    /**
     * the line a door's leaf bars now, and its foot: x, y, x, y, z
     */
    leaf_line(i: number): Float32Array;
    /**
     * a leaf's metal or its glass, made where it hinges
     */
    leaf_piece(i: number, glass: boolean): Piece;
    leaf_place(i: number): Float32Array;
    leaf_shop(i: number): number;
    /**
     * how wide a leaf is
     */
    leaf_wide(i: number): number;
    leaves(): number;
    /**
     * how far each leaf's hinge is within `r` of a place: 1 near, 0 not
     */
    leaves_near(x: number, y: number, r: number): Uint8Array;
    /**
     * the lettering (tools/mall/letters.py), before `build`
     */
    letters(file: Uint8Array): void;
    levels(): Uint8Array;
    /**
     * the button someone's eye rests on within reach (east, north, up; the way they look), or -1: `CALL` on
     */
    lift_aim(x: number, y: number, z: number, dx: number, dy: number, dz: number): number;
    /**
     * the cabin's floor under someone who rides in it, or `z` as they gave it
     */
    lift_floor(x: number, y: number, z: number): number;
    lift_lit(): number;
    /**
     * what of it moves and stands in one's way, for the game's physics (wasm/accra-phys movers.rs MOVER_REC, the mall's place in the city added): the cabin's floor, which
     * carries, each landing's doors and the cabin's own while they are shut
     */
    lift_movers(east: number, north: number, up: number): Float64Array;
    /**
     * what a hand near it presses without looking for it: the call button by its doors; inside, the other floor's. -1: nothing
     */
    lift_near(x: number, y: number, z: number): number;
    lift_press(i: number): void;
    lift_sign(i: number): Piece;
    lift_sign_rides(i: number): boolean;
    /**
     * what lights up: how many, one's shape and whether it goes with the cabin, and which burn now
     */
    lift_signs(): number;
    /**
     * where its cabin's floor is, and its two levels
     */
    lift_state(): Float32Array;
    /**
     * has what `lift_movers` tells changed since this was last asked
     */
    lift_stirs(): boolean;
    /**
     * what a look from there along (`d`, a metre long) meets first: a shop and how far off it is; -1 for the mall itself (its floors, ceilings and walls); nothing: []
     */
    look(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): Float32Array;
    /**
     * how many there are, given now, moved or broken
     */
    loose_count(): Uint32Array;
    loose_edits(): number;
    loose_give(): Uint32Array;
    /**
     * What lies elsewhere or is broken, put back as it was made once nobody is within `far` m of its place nor of it (0: all of it); how many copies to write
     */
    loose_home(x: number, y: number, far: number): number;
    loose_hues(): Uint32Array;
    static loose_made_of(): string;
    /**
     * One stands at (x, y) on `z`: which loose things the physics is to have, the nearest `most` within `reach` m, and which it is to let go of. True when
     * either list has something in it (`loose_give`, `loose_take`)
     */
    loose_near(x: number, y: number, z: number, reach: number, most: number): boolean;
    static loose_open(): Uint32Array;
    /**
     * of those to give, the pieces they are, the shops they are in and their matrices
     */
    loose_pieces(): Uint32Array;
    loose_places(): Float32Array;
    loose_shops(): Uint32Array;
    /**
     * each loose piece: its number, what it is made of (`loose_made_of`), its form, 1 when it never breaks, its weight, its pieces' colour
     */
    static loose_table(): Float32Array;
    loose_take(): Uint32Array;
    /**
     * what the physics said of them after a step (own.rs, 18 numbers each); how many copies are to be written again, at `loose_edits`
     */
    loose_told(told: Float32Array): number;
    lot(k: number): Float32Array;
    /**
     * how many lots the last shop fitted has, and one's middle and reach
     */
    lots(): number;
    /**
     * the kind each unit is fitted as (255: none), before the places are asked for: a shop with a mirror gets one of its own
     */
    mirrors(kinds: Uint8Array): void;
    near_bottles(): Float32Array;
    /**
     * the drinks laid for an eye there (three's axes: stock.rs `Near::lay`); how many bottles
     */
    near_drinks(x: number, y: number, z: number, reach: number, most: number, two: number): number;
    near_looks(kind: number): Uint8Array;
    near_places(kind: number): Float32Array;
    constructor(court: Float32Array, hall: Float32Array, ways: Float32Array, court_ring: Float32Array, hall_ring: Float32Array, hall_top: Float32Array, tops: Float32Array, walls: Float32Array, gates: Float32Array, lamps: Float32Array);
    normals(glass: boolean): Int8Array;
    /**
     * how much of the sun may come to a place (src/mall/place.ts mallOpen, with the city's shadows): all under the open court, none 14 m in from it, and by the ways out
     */
    open_at(x: number, y: number): number;
    /**
     * that, over a square of the plan from (`x`, `y`), `side` m, as `n` bytes a side
     */
    open_field(n: number, x: number, y: number, side: number): Uint8Array;
    /**
     * which parts of that building are looked into (a bit each), before `sight`
     */
    open_parts(on: number): void;
    pane_colours(): Uint8Array;
    pane_index(): Uint32Array;
    pane_normals(): Int8Array;
    /**
     * the glass of its cases, as the room
     */
    pane_positions(): Float32Array;
    /**
     * which part a place is in: 0 the ground floor, 1 the gallery or the stair, 2 the lobby, 3 burgers, 4 on: a hall
     */
    part_at(x: number, y: number, z: number): number;
    /**
     * and where what lies past the building is, the sky with it: over the court only above its walls' heads, which hide all behind them from the floor within
     */
    past_in_view(m: Float32Array, ex: number, ey: number, which: number): Float32Array;
    /**
     * how full each lot is drawn from a place: 2 full, 1 plain, 0 not (its shop's picture stands in). The nearest `full` within `near` metres (half that in a
     * supermarket, whose lots are many), the rest while their shop is within `mid`. A lot keeps its level until 1.5 m past where it changed. True when any changed
     */
    pick(x: number, y: number, z: number, near: number, mid: number, full: number): boolean;
    positions(glass: boolean): Float32Array;
    /**
     * every rack as a box: its middle, half its size, how it is turned (three's axes)
     */
    rack_blocks(): Float32Array;
    rack_colours(kind: number): Uint8Array;
    /**
     * how many racks stand in the mall; for the light's bake each one's design, place and shop's colour
     */
    rack_count(): number;
    rack_design(key: number): number;
    /**
     * each design's key, and how wide, deep and high it is
     */
    rack_designs(): Float32Array;
    /**
     * what a design stands in; `of` the goods on it: the piece, then where the next piece's begin
     */
    rack_frame(design: number): Piece;
    rack_goods(design: number, kind: number): Float32Array;
    rack_goods_looks(design: number, kind: number): Uint8Array;
    /**
     * every design there can be, whether a shop has it or not, in one order: what tools/mall/racks.mjs takes pictures of
     */
    static rack_keys(): Uint32Array;
    /**
     * the most that can be near at once within `reach` m of an eye anywhere: racks, then rows of goods of each kind
     */
    rack_most(reach: number): Uint32Array;
    /**
     * how many near the eye now
     */
    rack_near(): number;
    rack_place(i: number): Float32Array;
    /**
     * the racks of a kind in view, near or far, or (kind -1) all whose goods are pictures: places, and each one's colour with its design after it
     */
    rack_places(kind: number): Float32Array;
    /**
     * after `racks_pick`: the near racks' rows of a kind (0 to 4: stock.rs ROW on)
     */
    rack_rows(kind: number): Float32Array;
    rack_rows_looks(kind: number): Uint8Array;
    /**
     * What each rack is drawn as for an eye there (map axes, `z` its feet) looking along (`dx`, `dy`), `cos` of half as wide as it sees and some more (-1: all
     * round): itself within `near` m (0.5 m more once it is), else its picture, nothing where its shop is a picture itself; `near` below nothing: every one its picture. True when anything changed
     */
    racks_pick(x: number, y: number, z: number, dx: number, dy: number, cos: number, near: number): boolean;
    /**
     * the last shop is upstairs (its floor at the gallery's level): said before `build`
     */
    raise(): void;
    /**
     * how high the ceiling is over the mall's own ground (0.1 m a step, 0: open air) on a grid of cells `step` wide from (x0, y0): what the rain stops at (src/render/rain.ts)
     */
    roof_map(x0: number, y0: number, step: number, w: number, h: number): Uint8Array;
    /**
     * a roof is over a place in the mall (the court has none)
     */
    roofed(x: number, y: number): boolean;
    room_colours(): Uint8Array;
    room_index(): Uint32Array;
    room_normals(): Int8Array;
    room_positions(): Float32Array;
    /**
     * the shops, the court, and the kiosks that have anything in them
     */
    rooms(): number;
    /**
     * a hall's screen: its middle (three's axes), the way it faces, how wide, how tall
     */
    screen(k: number): Float32Array;
    static seat(): Piece;
    /**
     * a seat in reach in a hall: where one sits (east, north, the seat's level)
     */
    seat_near(x: number, y: number, z: number): Float32Array;
    seats(k: number): Float32Array;
    /**
     * what of the open air can be seen from an eye there: 1 the sky, over the court, and a bit each from 2 on for the ways out the ground outside is seen through.
     * (From the upper floor any of it is all of it)
     */
    sees(x: number, y: number, z: number): number;
    /**
     * can the open air be seen from an eye there: through one of the ways out, or over the court
     */
    sees_out(x: number, y: number, z: number): boolean;
    /**
     * the mall's walls as they stand empty, for what is thrown (`collide_walls` has the fittings too, as high as one's chest)
     */
    shell_walls(): Float32Array;
    /**
     * four bytes a metre: the ground floor's two places (255: none), and the upper floor's two
     */
    shine_map(): Uint8Array;
    /**
     * east, north, up of each place: the walkways', the shops with mirrors', then the upper floor's
     */
    shine_places(): Float32Array;
    /**
     * the shop a place at a level is in, or -1
     */
    shop_at(x: number, y: number, z: number): number;
    shop_lamps(i: number): Float32Array;
    /**
     * deep in a hall with its door shut: nothing of the mall outside can be seen from there (the hall whose door faces the arch: the shell still can)
     */
    shut_in(x: number, y: number, z: number): number;
    /**
     * a shop's shutters, down: steel slats from the head of its front to the floor, a bar along the foot; empty where it has none
     */
    shutter(i: number): Piece;
    /**
     * what the shutters bar, for the game's physics (its records, `at` the mall's anchor in the city and its datum); `down`: 1 for each shop whose shutter is down
     */
    shutter_solids(ax: number, ay: number, az: number, down: Uint8Array): Float32Array;
    /**
     * Looks round from an eye there (`z` its feet) that looks along (`dx`, `dy`, `dz` up), its picture `tw` and `th` to either side of its middle a metre off (`tw` nothing: all round).
     * True when `sights` came out another
     */
    sight(x: number, y: number, z: number, dx: number, dy: number, dz: number, tw: number, th: number): boolean;
    /**
     * 1 where it is in sight: each lot (as `levels`), each shop's room (`rooms`), each shop's front and each gate (as `fronts_near`), each door's leaf (as `leaves_near`)
     */
    sights(): Uint8Array;
    /**
     * once the shops are fitted: where each going sound comes from. `kinds`: each shop's (fitout.ts KINDS), 0 where it has none. How many places
     */
    sound_places(kinds: Uint8Array): number;
    /**
     * a walker of half a width `r` from one place (east, north, the level they stand at) by a step, kept off the walls of the storey they are on: where they
     * are, their level, the shop they are in (-1: none)
     */
    step(x: number, y: number, z: number, dx: number, dy: number, r: number): Float32Array;
    /**
     * what the shops sell (`stock::Stock::new`), before any is fitted
     */
    stock(items: Float32Array, mesh: Float32Array): void;
    /**
     * where in the picture the sun can fall on anything (src/mall/place.ts mallOpen): under the open court and as far round it as it comes in, by the gates, and outside
     */
    sun_in_view(m: Float32Array, ex: number, ey: number, which: number): Float32Array;
    /**
     * the till one could pay at from there: the shop's number (one past the last: the court's; then the kiosks), or -1
     */
    till_near(x: number, y: number, z: number): number;
    tills(): Float32Array;
    /**
     * 1 for each box (its two corners on the plan, then its top) of the city that stays under the roofs seen from an eye in the mall that sees the open air by the court alone: it looks out over the
     * head of the court's far wall. The eye may be half a metre off
     */
    under_roofs(ex: number, ey: number, ez: number, boxes: Float32Array): Uint8Array;
    /**
     * a shop: its ring anticlockwise, what each edge is (0 a wall, 2 its front, 3 its back on a passage), the edge its door is in (-1: none), its floor's
     * triangles; its wall, its floor and its own colour (0xrrggbb), its floor's finish; its lettering's
     * two colours and its front (`front::Look`)
     */
    unit(ring: Float32Array, kinds: Uint8Array, door: number, tris: Float32Array, wall: number, floor: number, floor_f: number, accent: number, ink: number, second: number, look: Uint8Array): void;
    /**
     * the ground floor's shop a place is in, or -1
     */
    unit_at(x: number, y: number): number;
    unit_level(i: number): number;
    upper_boards(): Float32Array;
    /**
     * lamps: east, north, up, which (0 under the gallery, 1 the lobby's, 2 a hall's wall)
     */
    upper_lamps(): Float32Array;
    /**
     * upstairs' parts: 1 the lobby, 2 on the halls (0 is in the shell)
     */
    upper_parts(): number;
    upper_piece(i: number, glass: boolean): Piece;
    /**
     * which upstairs parts can be seen from an eye there (bit 0 the lobby, then a bit a hall): from the hall the lobby through its arch; a hall from itself, or by its door
     */
    upper_seen(x: number, y: number, z: number): number;
    /**
     * a door opened or shut by hand: both its leaves, away from who does it, and left as they are put a good while
     */
    use_door(i: number, x: number, y: number): void;
    /**
     * where in the picture those ways out are (`which`: of `sees`): left, foot, right, head, each from 0 to 1; the whole of it standing by one (`e`: the eye); empty
     * where none is. `m`: from the mall's axes to the picture's, three's sixteen numbers
     */
    ways_in_view(m: Float32Array, ex: number, ey: number, which: number): Float32Array;
}

export class Panes {
    free(): void;
    [Symbol.dispose](): void;
    across(): number;
    /**
     * each picture's place on the sheet: left, foot, width, height, the first of its three
     */
    cells(): Uint32Array;
    depths(): Float32Array;
    down(): number;
    /**
     * `fronts`: seven numbers each: its ends as seen from outside, left to right (east, north), the floor and the head of its opening, and how deep the shop is behind it
     */
    constructor(fronts: Float32Array);
    pictures(): Float32Array;
    /**
     * a corner's place on its front (m from its middle), its picture's middle and half its size on the sheet, and its front's direction and half its size
     */
    places(): Float32Array;
    positions(): Float32Array;
    /**
     * the triangles of those that are shown (1), into the page's own list; how many numbers of it are set
     */
    shown(on: Uint8Array, into: Uint16Array): number;
    sizes(): Float32Array;
}

/**
 * a piece's mesh, near or far
 */
export class Piece {
    free(): void;
    [Symbol.dispose](): void;
    colours(): Uint8Array;
    /**
     * how many are made here; the pack's own meshes come after them
     */
    static count(): number;
    index(): Uint32Array;
    constructor(k: number, far: boolean);
    normals(): Int8Array;
    positions(): Float32Array;
}

/**
 * a metre of clipped hedge's leaves: sprays from the trees' own pictures (public/mall/green.webp, tools/mall/green.py) laid over its skin, `share` of them, each larger the fewer there are.
 * Nine numbers a corner, three's axes: place, the way it is lit (the plant's own, not the card's), its spot on the picture, how much light reaches it
 */
export function hedge(share: number): Float32Array;

/**
 * a square of cells, `n` a side, that joins on itself: each one's own value and those of the next along, the next up and the one past both, so one read draws the noise between them
 */
export function noise_tile(n: number): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_mall_free: (a: number, b: number) => void;
    readonly __wbg_panes_free: (a: number, b: number) => void;
    readonly __wbg_piece_free: (a: number, b: number) => void;
    readonly hedge: (a: number) => [number, number];
    readonly mall_air_in_view: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_arrive: (a: number, b: number) => [number, number];
    readonly mall_ask_walls: (a: number, b: number) => void;
    readonly mall_at_branch: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly mall_boards: (a: number) => [number, number];
    readonly mall_branch_walls: (a: number) => [number, number];
    readonly mall_build: (a: number) => number;
    readonly mall_ceiling: (a: number, b: number) => void;
    readonly mall_collide_floors: (a: number) => [number, number];
    readonly mall_collide_walls: (a: number) => [number, number];
    readonly mall_colours: (a: number, b: number) => [number, number];
    readonly mall_court_pad: (a: number) => [number, number];
    readonly mall_court_seen: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly mall_door_near: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_door_of: (a: number, b: number) => [number, number];
    readonly mall_doors: (a: number, b: number, c: number, d: number) => [number, number];
    readonly mall_drink_rows: (a: number) => [number, number];
    readonly mall_drinks: (a: number, b: number, c: number) => void;
    readonly mall_firm_pieces: (a: number) => [number, number];
    readonly mall_fit_court: (a: number, b: number) => number;
    readonly mall_fit_kiosk: (a: number, b: number) => number;
    readonly mall_fit_lamps: (a: number) => [number, number];
    readonly mall_fit_shop: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly mall_fixed_at: (a: number, b: number) => [number, number];
    readonly mall_floor: (a: number, b: number, c: number) => number;
    readonly mall_from_in: (a: number, b: number, c: number) => number;
    readonly mall_front_deep: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly mall_front_piece: (a: number, b: number, c: number) => number;
    readonly mall_front_top: (a: number, b: number) => number;
    readonly mall_fronts: (a: number) => number;
    readonly mall_fronts_near: (a: number, b: number, c: number, d: number) => [number, number];
    readonly mall_goods_colours: (a: number, b: number, c: number) => [number, number];
    readonly mall_goods_counts: (a: number, b: number, c: number) => [number, number];
    readonly mall_goods_places: (a: number, b: number, c: number) => [number, number];
    readonly mall_green_places: (a: number, b: number) => [number, number];
    readonly mall_hall_lamps: (a: number, b: number) => [number, number];
    readonly mall_hear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly mall_heard_happen: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly mall_heard_loops: (a: number) => number;
    readonly mall_heard_ptr: (a: number) => number;
    readonly mall_heard_sizes: (a: number) => [number, number];
    readonly mall_index: (a: number, b: number) => [number, number];
    readonly mall_kegs: (a: number, b: number, c: number) => void;
    readonly mall_kegs_moved: (a: number) => number;
    readonly mall_kiosks: (a: number) => number;
    readonly mall_knock_as: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly mall_knock_names: () => [number, number];
    readonly mall_leaf_line: (a: number, b: number) => [number, number];
    readonly mall_leaf_piece: (a: number, b: number, c: number) => number;
    readonly mall_leaf_place: (a: number, b: number) => [number, number];
    readonly mall_leaf_shop: (a: number, b: number) => number;
    readonly mall_leaf_wide: (a: number, b: number) => number;
    readonly mall_leaves: (a: number) => number;
    readonly mall_leaves_near: (a: number, b: number, c: number, d: number) => [number, number];
    readonly mall_letters: (a: number, b: number, c: number) => void;
    readonly mall_levels: (a: number) => [number, number];
    readonly mall_lift_aim: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly mall_lift_floor: (a: number, b: number, c: number, d: number) => number;
    readonly mall_lift_lit: (a: number) => number;
    readonly mall_lift_movers: (a: number, b: number, c: number, d: number) => [number, number];
    readonly mall_lift_near: (a: number, b: number, c: number, d: number) => number;
    readonly mall_lift_press: (a: number, b: number) => void;
    readonly mall_lift_sign: (a: number, b: number) => number;
    readonly mall_lift_sign_rides: (a: number, b: number) => number;
    readonly mall_lift_signs: (a: number) => number;
    readonly mall_lift_state: (a: number) => [number, number];
    readonly mall_lift_stirs: (a: number) => number;
    readonly mall_look: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly mall_loose_count: (a: number) => [number, number];
    readonly mall_loose_edits: (a: number) => number;
    readonly mall_loose_give: (a: number) => [number, number];
    readonly mall_loose_home: (a: number, b: number, c: number, d: number) => number;
    readonly mall_loose_hues: (a: number) => [number, number];
    readonly mall_loose_made_of: () => [number, number];
    readonly mall_loose_near: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly mall_loose_open: () => [number, number];
    readonly mall_loose_pieces: (a: number) => [number, number];
    readonly mall_loose_places: (a: number) => [number, number];
    readonly mall_loose_shops: (a: number) => [number, number];
    readonly mall_loose_table: () => [number, number];
    readonly mall_loose_take: (a: number) => [number, number];
    readonly mall_loose_told: (a: number, b: number, c: number) => number;
    readonly mall_lot: (a: number, b: number) => [number, number];
    readonly mall_lots: (a: number) => number;
    readonly mall_mirrors: (a: number, b: number, c: number) => void;
    readonly mall_near_bottles: (a: number) => [number, number];
    readonly mall_near_drinks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly mall_near_looks: (a: number, b: number) => [number, number];
    readonly mall_near_places: (a: number, b: number) => [number, number];
    readonly mall_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number) => number;
    readonly mall_normals: (a: number, b: number) => [number, number];
    readonly mall_open_at: (a: number, b: number, c: number) => number;
    readonly mall_open_field: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly mall_open_parts: (a: number, b: number) => void;
    readonly mall_pane_colours: (a: number) => [number, number];
    readonly mall_pane_index: (a: number) => [number, number];
    readonly mall_pane_normals: (a: number) => [number, number];
    readonly mall_pane_positions: (a: number) => [number, number];
    readonly mall_part_at: (a: number, b: number, c: number, d: number) => number;
    readonly mall_past_in_view: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly mall_positions: (a: number, b: number) => [number, number];
    readonly mall_rack_blocks: (a: number) => [number, number];
    readonly mall_rack_colours: (a: number, b: number) => [number, number];
    readonly mall_rack_count: (a: number) => number;
    readonly mall_rack_design: (a: number, b: number) => number;
    readonly mall_rack_designs: (a: number) => [number, number];
    readonly mall_rack_frame: (a: number, b: number) => number;
    readonly mall_rack_goods: (a: number, b: number, c: number) => [number, number];
    readonly mall_rack_goods_looks: (a: number, b: number, c: number) => [number, number];
    readonly mall_rack_keys: () => [number, number];
    readonly mall_rack_most: (a: number, b: number) => [number, number];
    readonly mall_rack_near: (a: number) => number;
    readonly mall_rack_place: (a: number, b: number) => [number, number];
    readonly mall_rack_places: (a: number, b: number) => [number, number];
    readonly mall_rack_rows: (a: number, b: number) => [number, number];
    readonly mall_rack_rows_looks: (a: number, b: number) => [number, number];
    readonly mall_racks_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly mall_raise: (a: number) => void;
    readonly mall_roof_map: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_roofed: (a: number, b: number, c: number) => number;
    readonly mall_room_colours: (a: number) => [number, number];
    readonly mall_room_index: (a: number) => [number, number];
    readonly mall_room_normals: (a: number) => [number, number];
    readonly mall_room_positions: (a: number) => [number, number];
    readonly mall_rooms: (a: number) => number;
    readonly mall_screen: (a: number, b: number) => [number, number];
    readonly mall_seat: () => number;
    readonly mall_seat_near: (a: number, b: number, c: number, d: number) => [number, number];
    readonly mall_seats: (a: number, b: number) => [number, number];
    readonly mall_sees: (a: number, b: number, c: number, d: number) => number;
    readonly mall_sees_out: (a: number, b: number, c: number, d: number) => number;
    readonly mall_shell_walls: (a: number) => [number, number];
    readonly mall_shine_map: (a: number) => [number, number];
    readonly mall_shine_places: (a: number) => [number, number];
    readonly mall_shop_at: (a: number, b: number, c: number, d: number) => number;
    readonly mall_shop_lamps: (a: number, b: number) => [number, number];
    readonly mall_shut_in: (a: number, b: number, c: number, d: number) => number;
    readonly mall_shutter: (a: number, b: number) => number;
    readonly mall_shutter_solids: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_sight: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly mall_sights: (a: number) => [number, number];
    readonly mall_sound_places: (a: number, b: number, c: number) => number;
    readonly mall_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly mall_stock: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly mall_sun_in_view: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_till_near: (a: number, b: number, c: number, d: number) => number;
    readonly mall_tills: (a: number) => [number, number];
    readonly mall_under_roofs: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly mall_unit: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => void;
    readonly mall_unit_at: (a: number, b: number, c: number) => number;
    readonly mall_unit_level: (a: number, b: number) => number;
    readonly mall_upper_boards: (a: number) => [number, number];
    readonly mall_upper_lamps: (a: number) => [number, number];
    readonly mall_upper_parts: (a: number) => number;
    readonly mall_upper_piece: (a: number, b: number, c: number) => number;
    readonly mall_upper_seen: (a: number, b: number, c: number, d: number) => number;
    readonly mall_use_door: (a: number, b: number, c: number, d: number) => void;
    readonly mall_ways_in_view: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly noise_tile: (a: number) => [number, number];
    readonly panes_across: (a: number) => number;
    readonly panes_cells: (a: number) => [number, number];
    readonly panes_depths: (a: number) => [number, number];
    readonly panes_down: (a: number) => number;
    readonly panes_new: (a: number, b: number) => number;
    readonly panes_pictures: (a: number) => [number, number];
    readonly panes_places: (a: number) => [number, number];
    readonly panes_positions: (a: number) => [number, number];
    readonly panes_shown: (a: number, b: number, c: number, d: number, e: number, f: any) => number;
    readonly panes_sizes: (a: number) => [number, number];
    readonly piece_colours: (a: number) => [number, number];
    readonly piece_count: () => number;
    readonly piece_index: (a: number) => [number, number];
    readonly piece_new: (a: number, b: number) => number;
    readonly piece_normals: (a: number) => [number, number];
    readonly piece_positions: (a: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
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
