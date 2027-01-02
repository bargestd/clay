/* @ts-self-types="./accra_phys.d.ts" */

export class Areas {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AreasFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_areas_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.areas_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * who came in and who went out since the last look: how many answers, SAY floats each at `said_ptr`
     * @param {Game} g
     * @returns {number}
     */
    look(g) {
        _assertClass(g, Game);
        const ret = wasm.areas_look(this.__wbg_ptr, g.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.areas_new();
        this.__wbg_ptr = ret;
        AreasFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    said_ptr() {
        const ret = wasm.areas_said_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * All of them anew (accra-areas Areas::set). Who is in one now is noticed again.
     * @param {Float64Array} d
     */
    set(d) {
        const ptr0 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.areas_set(this.__wbg_ptr, ptr0, len0);
    }
}
if (Symbol.dispose) Areas.prototype[Symbol.dispose] = Areas.prototype.free;

export class Game {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GameFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_game_free(ptr, 0);
    }
    /**
     * Where somebody taken to a city point (three.js x, z) is put down: the point in scratch 0 .. 2, the way they face (clockwise from north) in 3; false: nowhere.
     * On foot: the very point, where that is open ground or water; where something is built on it, or it is a building's or a station's own middle (`named`: a sign of the
     * map), the edge of its road, facing it; with no road near, the nearest open ground. `driving`: the kerb-side lane of the nearest road, and nowhere else.
     * @param {number} x
     * @param {number} z
     * @param {number} heading
     * @param {boolean} named
     * @param {boolean} driving
     * @returns {boolean}
     */
    arrive(x, z, heading, named, driving) {
        const ret = wasm.game_arrive(this.__wbg_ptr, x, z, heading, named, driving);
        return ret !== 0;
    }
    /**
     * The walls near a blast (EV_BLAST's place, three.js's axes; its strength), for the soot on them (src/game/blaze.ts): eight times how far the nearest is (-1: none within 5.5 m times the
     * cube root of the strength) and the way out of it (x, z), way i an eighth of a turn on from east towards south, from 0.9 m over the blast. Only what stands and stays: buildings, walls,
     * barriers; no ground, no vehicle, nobody, no pole or tree. Eight rays, asked for once a blast
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} strength
     * @returns {Float32Array}
     */
    blast_walls(x, y, z, strength) {
        const ret = wasm.game_blast_walls(this.__wbg_ptr, x, y, z, strength);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the areas that set the camera, all anew: as Areas::set has them, and clay-camera VIEW numbers each (three.js)
     * @param {Float64Array} areas
     * @param {Float64Array} views
     */
    camera_areas(areas, views) {
        const ptr0 = passArrayF64ToWasm0(areas, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(views, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_camera_areas(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * where the page's camera is (a city point), in scratch 0 .. 2
     */
    camera_eye() {
        wasm.game_camera_eye(this.__wbg_ptr);
    }
    /**
     * the way the camera looks (the game's while it follows the player, else the free one's), in scratch 0 .. 2
     */
    camera_forward() {
        wasm.game_camera_forward(this.__wbg_ptr);
    }
    /**
     * where the free camera looks, on the collision world (in scratch 0 .. 2, the surface's normal in 3 .. 5)
     * @returns {boolean}
     */
    camera_hit() {
        const ret = wasm.game_camera_hit(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * how full of water a car is (0 .. 1), for the test page and the checks
     * @param {number} slot
     * @returns {number}
     */
    car_water(slot) {
        const ret = wasm.game_car_water(this.__wbg_ptr, slot);
        return ret;
    }
    /**
     * person `slot` made to do one of the kit's: 0 crouch, 1 stand up, 2 squat, 3 jump (or go over what is ahead), 4 dive
     * @param {number} slot
     * @param {number} what
     * @returns {boolean}
     */
    char_do(slot, what) {
        const ret = wasm.game_char_do(this.__wbg_ptr, slot, what);
        return ret !== 0;
    }
    /**
     * what person `slot` is doing of the kit's (character/traverse.rs state), with in scratch 0 the clip, 1 its frame (a
     * climber's height), 2 how they walk, 3 .. 6 what the last jump press found ahead (how far, how high, how deep, the
     * ground past it; -1 nothing), 7 .. 12 where their wrists rest in their own skeleton (left, right: what the page hangs
     * a stick or a frame from)
     * @param {number} slot
     * @returns {number}
     */
    char_doing(slot) {
        const ret = wasm.game_char_doing(this.__wbg_ptr, slot);
        return ret;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    char_down(slot) {
        const ret = wasm.game_char_down(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    char_fall(slot) {
        const ret = wasm.game_char_fall(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * Person `slot` plays clip `clip` (the game's clips: clips.json's, then clips.game.json's) for `secs` (0: once, its
     * own length), turning to face a city point (x, y, z) when `aim`; `queue`: after the one it plays. False when there
     * is no such person, or they are down.
     * @param {number} slot
     * @param {number} clip
     * @param {number} secs
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {boolean} aim
     * @param {boolean} queue
     * @returns {boolean}
     */
    char_gesture(slot, clip, secs, x, y, z, aim, queue) {
        const ret = wasm.game_char_gesture(this.__wbg_ptr, slot, clip, secs, x, y, z, aim, queue);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    char_gesturing(slot) {
        const ret = wasm.game_char_gesturing(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * What person `slot`'s body is doing (character.rs mode: 0 on its feet ... 7 at the wheel; -1 nobody there), with
     * in scratch 0 .. 2 its hips (city x, y, z), 3 the hips' height over the ground, 4 their speed (m/s), 5 seconds in
     * this, 6 the gesture it plays (its clip, -1 none), 7 the vehicle that knocked it down (-1 none)
     * @param {number} slot
     * @returns {number}
     */
    char_info(slot) {
        const ret = wasm.game_char_info(this.__wbg_ptr, slot);
        return ret;
    }
    /**
     * knocks a person over: an impulse at the chest (N s) and a velocity for the whole body (m/s); a person in a
     * vehicle is thrown out of it first, from where they sat
     * @param {number} slot
     * @param {number} ix
     * @param {number} iy
     * @param {number} iz
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     */
    char_knock(slot, ix, iy, iz, vx, vy, vz) {
        wasm.game_char_knock(this.__wbg_ptr, slot, ix, iy, iz, vx, vy, vz);
    }
    /**
     * its feet (or, down, under its hips), in scratch 0 .. 2
     * @param {number} slot
     * @returns {boolean}
     */
    char_pos(slot) {
        const ret = wasm.game_char_pos(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * person `slot` shows clip `id` of the kit where they stand, from `frame` at `rate` (0: held there); -1: no more
     * @param {number} slot
     * @param {number} id
     * @param {number} frame
     * @param {number} rate
     * @returns {boolean}
     */
    char_show(slot, id, frame, rate) {
        const ret = wasm.game_char_show(this.__wbg_ptr, slot, id, frame, rate);
        return ret !== 0;
    }
    /**
     * A person of `variant` (skeleton `skel`) on its feet at a city point (three.js x, y, z), facing `heading`
     * (clockwise from north, rad). Returns its slot, or -1.
     * @param {number} variant
     * @param {number} skel
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @returns {number}
     */
    char_spawn(variant, skel, x, y, z, heading) {
        const ret = wasm.game_char_spawn(this.__wbg_ptr, variant, skel, x, y, z, heading);
        return ret;
    }
    /**
     * person `slot` walks on their own at `speed` (m/s) the way `heading` (clockwise from north, rad); 0 stands. Not
     * the player.
     * @param {number} slot
     * @param {number} heading
     * @param {number} speed
     * @returns {boolean}
     */
    char_stroll(slot, heading, speed) {
        const ret = wasm.game_char_stroll(this.__wbg_ptr, slot, heading, speed);
        return ret !== 0;
    }
    /**
     * how person `slot` walks: 0 as everyone, 1 old and slow, 2 a shuffle, 3 with a stick, 4 with a walking frame
     * @param {number} slot
     * @param {number} style
     * @returns {boolean}
     */
    char_style(slot, style) {
        const ret = wasm.game_char_style(this.__wbg_ptr, slot, style);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    char_valid(slot) {
        const ret = wasm.game_char_valid(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * @param {number} key
     * @param {number} cx
     * @param {number} cy
     * @param {boolean} fresh
     */
    chunk_begin(key, cx, cy, fresh) {
        wasm.game_chunk_begin(this.__wbg_ptr, key, cx, cy, fresh);
    }
    /**
     * the ground part's heightfield triangles over open drains taken out (statics.rs cut)
     * @param {Uint32Array} cells
     */
    chunk_cut(cells) {
        const ptr0 = passArray32ToWasm0(cells, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_chunk_cut(this.__wbg_ptr, ptr0, len0);
    }
    chunk_end() {
        wasm.game_chunk_end(this.__wbg_ptr);
    }
    /**
     * @param {number} key
     * @returns {boolean}
     */
    chunk_has(key) {
        const ret = wasm.game_chunk_has(this.__wbg_ptr, key);
        return ret !== 0;
    }
    /**
     * @param {number} nx
     * @param {number} nz
     * @param {number} cell
     * @param {number} e0
     * @param {number} n0
     * @param {Float32Array} h
     */
    chunk_heightfield(nx, nz, cell, e0, n0, h) {
        const ptr0 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_chunk_heightfield(this.__wbg_ptr, nx, nz, cell, e0, n0, ptr0, len0);
    }
    /**
     * the chunk keys held
     * @returns {Uint32Array}
     */
    chunk_keys() {
        const ret = wasm.game_chunk_keys(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} kind
     * @param {Float32Array} v
     * @param {Uint32Array} idx
     */
    chunk_mesh(kind, v, idx) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_chunk_mesh(this.__wbg_ptr, kind, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {Float32Array} r
     */
    chunk_prims(r) {
        const ptr0 = passArrayF32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_chunk_prims(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} key
     */
    chunk_remove(key) {
        wasm.game_chunk_remove(this.__wbg_ptr, key);
    }
    /**
     * @param {Float32Array} r
     */
    chunk_roads(r) {
        const ptr0 = passArrayF32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_chunk_roads(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a compound walls mesh with each triangle's wall material (src/gen/walls.ts WALL_MAT; 255 a gate): blows into it
     * crack, hole or break through the wall by its material (wall_hit)
     * @param {Float32Array} v
     * @param {Uint32Array} idx
     * @param {Uint8Array} mats
     */
    chunk_walls(v, idx, mats) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(mats, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.game_chunk_walls(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * a chunk part's walls taken out, the rest of it kept (then chunk_begin(key, .., false), chunk_walls, chunk_end put
     * them back as they are now: a crash's fracture, src/destruct/pieces.ts)
     * @param {number} key
     */
    chunk_walls_clear(key) {
        wasm.game_chunk_walls_clear(this.__wbg_ptr, key);
    }
    /**
     * Person `person` (a slot; the player's alone for now) gets into `craft` (a slot) at `seat` (-1: the first free), from where their hips are
     * drawn now: from the sand, a craft alongside, or `from_water` hanging on her side (slower, over the place they hold). Turned over, she is turned
     * back first. False when they cannot
     * @param {number} person
     * @param {number} craft
     * @param {number} seat
     * @param {boolean} from_water
     * @returns {boolean}
     */
    craft_board(person, craft, seat, from_water) {
        const ret = wasm.game_craft_board(this.__wbg_ptr, person, craft, seat, from_water);
        return ret !== 0;
    }
    /**
     * what the player does with a craft: 0 nothing, 1 walks to her, 2 gets in, 3 at the helm, 4 on her deck, 5 gets out, 6 walks along her to her helm
     * @returns {number}
     */
    craft_doing() {
        const ret = wasm.game_craft_doing(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The nearest craft within `within` m of person `who` (their hips): its slot, or -1. For who swims: the placed ones are looked at too
     * @param {number} who
     * @param {number} within
     * @returns {number}
     */
    craft_near(who, within) {
        const ret = wasm.game_craft_near(this.__wbg_ptr, who, within);
        return ret;
    }
    /**
     * One put there by the page with the ground at y (a test page's, a graph's), on the water over it or on the sand, the one put before gone; `board`: the
     * player put with it, at its helm. Its slot, or -1
     * @param {number} kind
     * @param {number} design
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @param {boolean} board
     * @returns {number}
     */
    craft_put(kind, design, x, y, z, heading, board) {
        const ret = wasm.game_craft_put(this.__wbg_ptr, kind, design, x, y, z, heading, board);
        return ret;
    }
    /**
     * a seat of `craft` (a slot) nobody has: the one who steers' first; -1 none
     * @param {number} craft
     * @returns {number}
     */
    craft_seat_free(craft) {
        const ret = wasm.game_craft_seat_free(this.__wbg_ptr, craft);
        return ret;
    }
    /**
     * A craft of `kind` (accra_sea craft_table) and `design` at a city point (three.js x, y, z), heading clockwise from north (rad), with `water`
     * m3 in her. Her slot, or -1: a wreck, or no slot free (the farthest one nobody is in gives hers up first)
     * @param {number} kind
     * @param {number} design
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @param {number} water
     * @returns {number}
     */
    craft_spawn(kind, design, x, y, z, heading, water) {
        const ret = wasm.game_craft_spawn(this.__wbg_ptr, kind, design, x, y, z, heading, water);
        return ret;
    }
    /**
     * what of each vertex is broken (damage.rs BROKE_*), a byte a vertex, after deform
     * @returns {number}
     */
    def_broken_ptr() {
        const ret = wasm.game_def_broken_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    def_nrm_ptr() {
        const ret = wasm.game_def_nrm_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    def_pos_ptr() {
        const ret = wasm.game_def_pos_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Works the vehicle in `slot`'s dents into its model: the floats written (def_pos_ptr, def_nrm_ptr), 0 if it has no
     * model's vertices yet or nothing new.
     * @param {number} slot
     * @returns {number}
     */
    deform(slot) {
        const ret = wasm.game_deform(this.__wbg_ptr, slot);
        return ret >>> 0;
    }
    /**
     * Drops a box (0) or a ball (1) at a city point (three.js x, y, z).
     * @param {number} kind
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    drop_at(kind, x, y, z) {
        wasm.game_drop_at(this.__wbg_ptr, kind, x, y, z);
    }
    /**
     * the player gets in at the wheel of `slot` (on foot and standing; or with no person, straight in): walking to
     * its door, opening it, getting in and shutting it (board.rs), or seated at once (`now`: a test's or a dev key's;
     * a motorbike's, or a vehicle with no seat, always). True when it began.
     * @param {number} slot
     * @param {boolean} now
     * @returns {boolean}
     */
    enter_vehicle(slot, now) {
        const ret = wasm.game_enter_vehicle(this.__wbg_ptr, slot, now);
        return ret !== 0;
    }
    /**
     * 0 nothing, 1 on the way, 2 going down onto an edge or up from it, 3 sitting on it
     * @returns {number}
     */
    errand_doing() {
        const ret = wasm.game_errand_doing(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The player taken through a tree of points (four numbers each: three.js x, how high, z, the one before it or -1) to point `to`, there to do `act` (STAND .. FISH), facing `heading` (as a
     * person's: about up from +z); `kind`: which kind of craft (craft_table.rs; -1: any). False: they are not on their feet, or there is no way
     * @param {Float64Array} nodes
     * @param {number} to
     * @param {number} act
     * @param {number} heading
     * @param {number} kind
     * @returns {boolean}
     */
    errand_go(nodes, to, act, heading, kind) {
        const ptr0 = passArrayF64ToWasm0(nodes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.game_errand_go(this.__wbg_ptr, ptr0, len0, to, act, heading, kind);
        return ret !== 0;
    }
    /**
     * the events have been read
     */
    ev_clear() {
        wasm.game_ev_clear(this.__wbg_ptr);
    }
    /**
     * floats of events since they were last cleared (EV_REC each): the step's, and what the graphs' calls did before it
     * @returns {number}
     */
    ev_len() {
        const ret = wasm.game_ev_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ev_ptr() {
        const ret = wasm.game_ev_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the player gets out of what it drives, beside the driver's door (on the left: they drive on the right): braking to
     * a stop, opening the door, stepping out and shutting it (board.rs), or out at once (`now`)
     * @param {boolean} now
     * @returns {boolean}
     */
    exit_vehicle(now) {
        const ret = wasm.game_exit_vehicle(this.__wbg_ptr, now);
        return ret !== 0;
    }
    /**
     * the floor just under a place (three.js x, y, z): within `down` m of it, from half a metre over it, so a floor
     * under a roof is found where `ground` finds the roof; NaN where there is none
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} down
     * @returns {number}
     */
    floor_under(x, y, z, down) {
        const ret = wasm.game_floor_under(this.__wbg_ptr, x, y, z, down);
        return ret;
    }
    /**
     * The pieces a crash broke off a wall or a jersey unit, loose (their shapes made by the walls job, thrown by the page:
     * src/destruct/pieces.ts). Each record: its variant (DEBRIS: how the page draws it), mass (kg), middle (city east,
     * north, up), velocity and spin (three.js axes), its parts' count, then per part its corners' count and corners
     * (three.js axes from its middle): one body of convex hulls. They lie a while and go, as the debris do.
     * @param {Float32Array} r
     */
    fracture(r) {
        const ptr0 = passArrayF32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_fracture(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * A crash's small pieces as boxes (as `debris` throws them): each record its variant (DEBRIS 0 concrete, 1
     * sandcrete, 2 precast), mass, middle (city east, north, up), velocity and spin (three.js axes), half sizes, its turn
     * about up (radians)
     * @param {Float32Array} r
     */
    fracture_boxes(r) {
        const ptr0 = passArrayF32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_fracture_boxes(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ground's height under a city point (three.js x, z), NaN where no collision is loaded
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    ground(x, z) {
        const ret = wasm.game_ground(this.__wbg_ptr, x, z);
        return ret;
    }
    /**
     * (checks) where a person's 18 joints are drawn (physics, x y z each), then where what is held is (its place, and its x and its y), and the fists
     * @param {number} slot
     * @returns {Float32Array}
     */
    hands_joints(slot) {
        const ret = wasm.game_hands_joints(this.__wbg_ptr, slot);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * person `slot` takes against the player (a test's sparring partner)
     * @param {number} slot
     */
    hands_rile(slot) {
        wasm.game_hands_rile(this.__wbg_ptr, slot);
    }
    /**
     * (checks) what is held, how far out, aiming, rounds; then each person's hurt and mood (0 calm, 1 fights, 2 runs)
     * @returns {Float32Array}
     */
    hands_state() {
        const ret = wasm.game_hands_state(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what is to be in the player's hands (0 nothing, 1 the phone, 2 wood, 3 a baton, 4 a handgun, 5 a rifle), and for the phone how: 0 looked at, 1 held, 2 at
     * the ear, and in which hand (0 the right, 1 the left, 2 both)
     * @param {number} item
     * @param {number} mode
     * @param {number} side
     */
    hands_take(item, mode, side) {
        wasm.game_hands_take(this.__wbg_ptr, item, mode, side);
    }
    /**
     * @param {number} model
     * @returns {boolean}
     */
    has_mesh(model) {
        const ret = wasm.game_has_mesh(this.__wbg_ptr, model);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    input_ptr() {
        const ret = wasm.game_input_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the vehicle nearest the player (or, with no player, the camera's focus) within `radius` metres of its edge: one
     * of the game's, or a street car standing nearer, which becomes the game's for it (traffic.rs)
     * @param {number} radius
     * @returns {number}
     */
    nearest_vehicle(radius) {
        const ret = wasm.game_nearest_vehicle(this.__wbg_ptr, radius);
        return ret;
    }
    constructor() {
        const ret = wasm.game_new();
        this.__wbg_ptr = ret;
        GameFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    out_len() {
        const ret = wasm.game_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.game_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The person nearest `slot` within `radius` (m) in front of them, on their feet: one of the game's, or one of the
     * street's, whom the game takes (handed back once they have stood a while). -1: nobody.
     * @param {number} slot
     * @param {number} radius
     * @returns {number}
     */
    person_near(slot, radius) {
        const ret = wasm.game_person_near(this.__wbg_ptr, slot, radius);
        return ret;
    }
    /**
     * A boulder at a city point (three.js x, z), `y` the water's level there: solid at once, in place of the last one. What to draw comes back:
     * its corners about (x, y - FOOT, z), a face's three after one another, six numbers each: where it is, and which way its face looks there
     * (round, not a facet at a time)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} half
     * @param {number} high
     * @param {number} lump
     * @returns {Float32Array}
     */
    pg_boulder(x, y, z, half, high, lump) {
        const ret = wasm.game_pg_boulder(this.__wbg_ptr, x, y, z, half, high, lump);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * person `slot` bumped as if the player had walked into them at `speed` (m/s): the event the graphs answer
     * @param {number} slot
     * @param {number} speed
     * @returns {boolean}
     */
    pg_bump(slot, speed) {
        const ret = wasm.game_pg_bump(this.__wbg_ptr, slot, speed);
        return ret !== 0;
    }
    /**
     * Everything of the game's gone but the player (and, `keep_vehicle`, what they drive): its vehicles, its people,
     * what lies loose, the walls
     * @param {boolean} keep_vehicle
     */
    pg_clear(keep_vehicle) {
        wasm.game_pg_clear(this.__wbg_ptr, keep_vehicle);
    }
    /**
     * (a check) how far each ankle and wrist is from where it is put (left foot, right, left hand, right; m) in scratch 0 .. 3
     * @returns {boolean}
     */
    pg_craft_gap() {
        const ret = wasm.game_pg_craft_gap(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * A ladder to climb (the moves kit's): its foot at a city point (three.js x, y, z), climbed facing `heading` (clockwise
     * from north, rad), leaning `lean` from upright (rad), its top `h` over its foot
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @param {number} lean
     * @param {number} h
     */
    pg_ladder(x, y, z, heading, lean, h) {
        wasm.game_pg_ladder(this.__wbg_ptr, x, y, z, heading, lean, h);
    }
    /**
     * the moves kit's ladders gone
     */
    pg_ladders_clear() {
        wasm.game_pg_ladders_clear(this.__wbg_ptr);
    }
    /**
     * Vehicle `slot` set going at `speed` (m/s) the way it faces; `hold`: an autopilot holds that speed and way until
     * its first hard contact, after which it brakes (`brake_after`) or rolls on. False when there is no such vehicle.
     * @param {number} slot
     * @param {number} speed
     * @param {boolean} hold
     * @param {boolean} brake_after
     * @returns {boolean}
     */
    pg_launch(slot, speed, hold, brake_after) {
        const ret = wasm.game_pg_launch(this.__wbg_ptr, slot, speed, hold, brake_after);
        return ret !== 0;
    }
    /**
     * (a check) on a bicycle: how far each ankle and wrist is from where ride.rs put it (left foot, right, left hand,
     * right; m) in scratch 0 .. 3, the bike's lean (rad) and its cranks' angle in 4 and 5; false when not on one
     * @returns {boolean}
     */
    pg_ride_gap() {
        const ret = wasm.game_pg_ride_gap(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * person `slot`, down, falling from now on: no balance to stand it out (a test's limp drop)
     * (a check) the player at the wheel of what they drive: how far each hand (left, right) is from where it holds the
     * model's steering wheel turned as it is now, in scratch 0 .. 1 (m); false where there is no wheel or nobody at it
     * @returns {boolean}
     */
    pg_rim_gap() {
        const ret = wasm.game_pg_rim_gap(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * `n` more of vehicle `slot`'s model stood to its right as it stands, `gap` metres between their sides (a row for an explosion to go along)
     * @param {number} slot
     * @param {number} n
     * @param {number} gap
     */
    pg_row(slot, n, gap) {
        wasm.game_pg_row(this.__wbg_ptr, slot, n, gap);
    }
    /**
     * a fixed wall for a test: its middle at a city point (three.js x, y, z), half extents (along its length, up,
     * across), turned `heading` (clockwise from north, rad)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} hx
     * @param {number} hy
     * @param {number} hz
     * @param {number} heading
     */
    pg_wall(x, y, z, hx, hy, hz, heading) {
        wasm.game_pg_wall(this.__wbg_ptr, x, y, z, hx, hy, hz, heading);
    }
    /**
     * @returns {number}
     */
    player() {
        const ret = wasm.game_player(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    player_char() {
        const ret = wasm.game_player_char(this.__wbg_ptr);
        return ret;
    }
    /**
     * the player on foot at a city point, facing `heading` (clockwise from north); any person it was before goes
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @returns {number}
     */
    player_spawn(x, y, z, heading) {
        const ret = wasm.game_player_spawn(this.__wbg_ptr, x, y, z, heading);
        return ret;
    }
    /**
     * the player takes the wheel of `slot` (-1: gets out of whatever it drives)
     * @param {number} slot
     */
    possess(slot) {
        wasm.game_possess(this.__wbg_ptr, slot);
    }
    /**
     * @returns {number}
     */
    possessed() {
        const ret = wasm.game_possessed(this.__wbg_ptr);
        return ret;
    }
    /**
     * The nearest road to a city point (within 150 m), as a place to put something: a vehicle (`person` false) in the
     * kerb-side lane of the way it faces (vehicles keep right), a person at the road's edge; facing along the road the
     * way nearest `heading` (clockwise from north; a one-way road's own way). On the road's surface: of the decks and
     * the ground under that point, the one nearest the point's height. The point (city) in scratch 0 .. 2, the heading
     * in 3; false, with nothing written, when no road is near.
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @param {boolean} person
     * @returns {boolean}
     */
    road_near(x, y, z, heading, person) {
        const ret = wasm.game_road_near(this.__wbg_ptr, x, y, z, heading, person);
        return ret !== 0;
    }
    /**
     * the page's answer to ASKS: which kind comes (its number there), how long (m), how heavy (kg), in how many seconds; `kind` under 0: nothing swims there
     * @param {number} kind
     * @param {number} long
     * @param {number} kg
     * @param {number} wait
     */
    rod_fish(kind, long, kg, wait) {
        wasm.game_rod_fish(this.__wbg_ptr, kind, long, kg, wait);
    }
    /**
     * (checks) what it does, how much line is out, the pull (N), what the fish has left (-1: none on it)
     * @returns {Float32Array}
     */
    rod_state() {
        const ret = wasm.game_rod_state(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {number}
     */
    scratch(i) {
        const ret = wasm.game_scratch(this.__wbg_ptr, i);
        return ret;
    }
    /**
     * the beaches, when they change (accra-sea bed.rs Beach::read)
     * @param {Float64Array} row
     */
    sea_beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_sea_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    sea_block() {
        const ret = wasm.game_sea_block(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x0
     * @param {number} z0
     * @param {number} res
     * @param {number} w
     * @param {number} by
     * @param {Uint16Array} d
     */
    sea_calm(x0, z0, res, w, by, d) {
        const ptr0 = passArray16ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_sea_calm(this.__wbg_ptr, x0, z0, res, w, by, ptr0, len0);
    }
    /**
     * a flat sea at `level` everywhere, for a test page with no sea of its own
     * @param {number} level
     */
    sea_flat(level) {
        wasm.game_sea_flat(this.__wbg_ptr, level);
    }
    /**
     * where a telling is written (sea.rs HEAD 64-bit floats, then the wash's block of 32-bit ones), before `sea_told`
     * @returns {number}
     */
    sea_inbox() {
        const ret = wasm.game_sea_inbox(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how the page draws its waves leaning: choppiness, the lean of tall crests (east, south), 1 over their height, their number a metre
     * @param {number} chop
     * @param {number} x
     * @param {number} z
     * @param {number} amp
     * @param {number} k
     */
    sea_lean(chop, x, z, amp, k) {
        wasm.game_sea_lean(this.__wbg_ptr, chop, x, z, amp, k);
    }
    /**
     * one of the five fields of the swell's noise, once
     * @param {number} k
     * @param {number} size
     * @param {Float32Array} heights
     */
    sea_noise(k, size, heights) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_sea_noise(this.__wbg_ptr, k, size, ptr0, len0);
    }
    /**
     * a window of the page's fields round the player, half floats: how far off the shore (less than 0 at sea), how sheltered. The first
     * texel's own corner (world x, z), a texel's size, how many in a row, what they are taken times. No texels: none
     * @param {number} x0
     * @param {number} z0
     * @param {number} res
     * @param {number} w
     * @param {Uint16Array} d
     */
    sea_shore(x0, z0, res, w, d) {
        const ptr0 = passArray16ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_sea_shore(this.__wbg_ptr, x0, z0, res, w, ptr0, len0);
    }
    /**
     * how long each is
     * @returns {Uint32Array}
     */
    static sea_sizes() {
        const ret = wasm.game_sea_sizes();
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    sea_told() {
        wasm.game_sea_told(this.__wbg_ptr);
    }
    /**
     * Something done to vehicle `slot`, by its place in SERVICES: 0 fuel (`a` litres put in), 1 repair, 2 wash, 3 tyres, 4 paint (`a` the packed colour, `b` the finish), 5 age (`a`: 0 .. 1), 6 hurt
     * (`a` off its engine and its body), 7 blow up, 8 a wheel (`a` which, `b` 1 burst, 2 bent, 3 off), 9 set on fire (`a` seconds of fuse, 0 its own), 10 its alarm goes (`a` s after), 11 its key
     * turned: a ringing alarm stops, 12 dirt (`a`: 0 .. 1, `b` mud), 13 a lid torn off (`a` which). False: no such vehicle
     * @param {number} slot
     * @param {number} what
     * @param {number} a
     * @param {number} b
     * @returns {boolean}
     */
    service(slot, what, a, b) {
        const ret = wasm.game_service(this.__wbg_ptr, slot, what, a, b);
        return ret !== 0;
    }
    /**
     * The people's clips: clips.bin (the street's, with every body's joints), clips.game.bin (the player's own) and
     * clips.kit.bin (the moves kit's), whole, in this order; an empty one where the page has none (anim.rs)
     * @param {Uint8Array} street
     * @param {Uint8Array} own
     * @param {Uint8Array} kit
     */
    set_anim(street, own, kit) {
        const ptr0 = passArray8ToWasm0(street, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(own, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(kit, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.game_set_anim(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * Each vehicle model's bicycle numbers, ride.rs BIKE_REC floats a model in set_models' order (src/workers/game.worker.ts
     * bikeTable, from vehicles.json `bike`; all 0 for a model that is not one)
     * @param {Float32Array} v
     */
    set_bikes(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_bikes(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * How a pack's clips play as moves of the whole body or gestures (clips.game.json): per clip 22 numbers as
     * set_rage takes them
     * @param {Float32Array} meta
     */
    set_clip_moves(meta) {
        const ptr0 = passArrayF32ToWasm0(meta, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_clip_moves(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The page's placed craft near the player, CRAFT_REC numbers each: what F can find besides the game's own
     * @param {Float64Array} v
     */
    set_crafts(v) {
        const ptr0 = passArrayF64ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_crafts(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Each vehicle model's driver's door, board.rs DOOR_REC floats a model in set_models' order (src/workers/game.worker.ts
     * doorTable, from vehicles.json `panels` and `steps`): its hinge's pivot (x, z), full angle, window belt, 1 where it
     * has one; then the steps up to it where its sill is high (a truck's): the sill, the door's back edge, where along
     * they are (x from, to), how far out their outer edge is (|z|), how many (up to 4) and their tops.
     * @param {Float32Array} v
     */
    set_doors(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_doors(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the people variants the cars' drivers are drawn as, a man and a woman (src/npc/driver.ts DRIVERS: people.json's
     * order as street life loaded it; 255 none): a jacked car's driver gets out as one of them (board.rs)
     * @param {Uint8Array} v
     */
    set_drivers(v) {
        const ptr0 = passArray8ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_drivers(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * which clips stand and move: idle, then walk, jog, run, fast run
     * @param {number} idle
     * @param {number} walk
     * @param {number} jog
     * @param {number} run
     * @param {number} fast
     */
    set_gaits(idle, walk, jog, run, fast) {
        wasm.game_set_gaits(this.__wbg_ptr, idle, walk, jog, run, fast);
    }
    /**
     * the ticket gates that are shut, the same way: none of them moves between two tellings
     * @param {Float64Array} r
     */
    set_gates(r) {
        const ptr0 = passArrayF64ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_gates(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the hands' clips by their numbers (-1: none) in this file's order, and each strike's frame of contact; without them there is nothing of it
     * @param {Int32Array} at
     * @param {Float32Array} lands
     */
    set_hand_clips(at, lands) {
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(lands, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_set_hand_clips(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * What each model is: 1 driven by a battery, 2 the police's, an ambulance or a fire engine, 4 its engine at the tail (added up; a bus's is at its tail as it is)
     * @param {Uint8Array} k
     */
    set_kinds(k) {
        const ptr0 = passArray8ToWasm0(k, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_kinds(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The moves kit (character/traverse.rs): its clips' records (ACT_REC floats each, in its order) and their root
     * tracks, the game's clips holding theirs already (set_anim). Only the page that asks for it has it.
     * @param {Float32Array} recs
     * @param {Float32Array} roots
     */
    set_kit(recs, roots) {
        const ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(roots, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_set_kit(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * Each vehicle model's bonnet, boot and outside mirrors, lids.rs LID_REC floats a model in set_models' order
     * (src/workers/game.worker.ts lidTable)
     * @param {Float32Array} v
     */
    set_lids(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_lids(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Each street variant's head load, six floats a variant (src/game/draw.ts loadBoxes, from its model): the load's
     * centre and half extents in the variant's rest pose (m); all 0 for a variant that carries none.
     * @param {Float32Array} v
     */
    set_loads(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_loads(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a vehicle model's own vertices (x, y, z), normals, triangles and each vertex's part byte (its aPM.x: the part, 128 a
     * wheel's), from the page
     * @param {number} model
     * @param {Float32Array} pos
     * @param {Float32Array} nrm
     * @param {Uint32Array} idx
     * @param {Uint8Array} part
     */
    set_mesh(model, pos, nrm, idx, part) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.game_set_mesh(this.__wbg_ptr, model, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * the vehicle models' numbers, MODEL_REC each, in vehicles.json's order
     * @param {Float32Array} t
     */
    set_models(t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_models(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the boxes the page moves, all of them, MOVER_REC numbers each
     * @param {Float64Array} r
     */
    set_movers(r) {
        const ptr0 = passArrayF64ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_movers(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The clips of the body's own moves (character.rs Moves), by their index in the game's clips (-1: none): the
     * stagger back, up from the back, up from the front, the jump standing, running, in the air, a hard landing,
     * crawling, scrambling on all fours, into a car's driver's seat, out of it; `air`: where in each jump the feet
     * leave the ground and land (parts of it: the standing jump's two, the running one's two), then the car clips'
     * six marks each (board.rs; -1: none)
     * @param {Int32Array} r
     * @param {Float32Array} air
     */
    set_moves(r, air) {
        const ptr0 = passArray32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(air, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_set_moves(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * the people variant the player is drawn as, and its skeleton (people.json)
     * @param {number} variant
     * @param {number} skel
     */
    set_player_look(variant, skel) {
        wasm.game_set_player_look(this.__wbg_ptr, variant, skel);
    }
    /**
     * How the road-rage pack's clips play (clips.game.json, src/workers/game.worker.ts): per clip 22 numbers, its index in
     * the game's clips, whole (1), seated (1), a still pose's seconds held, then its path (nine x, z points).
     * @param {Float32Array} meta
     */
    set_rage(meta) {
        const ptr0 = passArrayF32ToWasm0(meta, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_rage(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the people variants an okada's rider may be (men: people.json's order as street life loaded it)
     * @param {Uint8Array} v
     */
    set_riders(v) {
        const ptr0 = passArray8ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_riders(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the anglers' clips by their numbers (-1: none): standing with it, the cast
     * @param {Int32Array} at
     */
    set_rod_clips(at) {
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_rod_clips(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the pose at the wheel (vehicles.json driver.poses.rig: the drivers' own, tools/npc/cabin.py), the rig's 18
     * skinning matrices by rows with the hips' joint at the origin
     * @param {Float32Array} m
     */
    set_seat_pose(m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_seat_pose(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how they sit on an edge: a clip's number (-1: they do not)
     * @param {number} at
     */
    set_sit_clip(at) {
        wasm.game_set_sit_clip(this.__wbg_ptr, at);
    }
    /**
     * A skeleton's rest joints given outright (18 x 3, the rig's order; anim.rs set_heads): the main character's own,
     * as the next skeleton after the pack's. After set_anim, before set_player_look names it
     * @param {number} s
     * @param {Float32Array} heads
     */
    set_skeleton(s, heads) {
        const ptr0 = passArrayF32ToWasm0(heads, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_skeleton(this.__wbg_ptr, s, ptr0, len0);
    }
    /**
     * each street people variant's skeleton (people.json), for the people the game takes
     * @param {Uint8Array} s
     */
    set_skeletons(s) {
        const ptr0 = passArray8ToWasm0(s, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_skeletons(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the trains near, all of them, TRAIN_REC numbers each (none: gone), and the one the player is on (-1)
     * @param {Float64Array} r
     * @param {number} aboard
     */
    set_trains(r, aboard) {
        const ptr0 = passArrayF64ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_trains(this.__wbg_ptr, ptr0, len0, aboard);
    }
    /**
     * ... and given back to the vehicle made again for it
     * @param {number} slot
     * @param {Float32Array} c
     */
    set_vehicle_condition(slot, c) {
        const ptr0 = passArrayF32ToWasm0(c, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_set_vehicle_condition(this.__wbg_ptr, slot, ptr0, len0);
    }
    /**
     * @param {number} slot
     * @param {boolean} on
     */
    set_vehicle_lights(slot, on) {
        wasm.game_set_vehicle_lights(this.__wbg_ptr, slot, on);
    }
    /**
     * Whether the walls and jersey units throw their own box debris when struck (true at first); false while the page
     * throws a crash's real pieces (`fracture`, src/destruct/pieces.ts)
     * @param {boolean} on
     */
    set_wall_debris(on) {
        wasm.game_set_wall_debris(this.__wbg_ptr, on);
    }
    /**
     * The water's clips by their index in the game's clips (-1: none), in src/game/water.ts CLIPS' order, and how high the water stands in each
     * (m; below 0: as swim.rs has it)
     * @param {Int32Array} at
     * @param {Float32Array} line
     */
    set_water_clips(at, line) {
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(line, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.game_set_water_clips(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * the physics' shapes within `reach` m of a place (three.js), as lines: END floats an end, from that place
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} reach
     * @param {number} kinds
     * @param {number} cap
     * @returns {Float32Array}
     */
    shape_lines(x, y, z, reach, kinds, cap) {
        const ret = wasm.game_shape_lines(this.__wbg_ptr, x, y, z, reach, kinds, cap);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the player's energy, deep tiredness, sweat and their top's wetness (0 .. 1), the fastest pace they have the
     * energy for (2 a run, 1 a jog, 0 a walk), the pace asked of them now, and the metres jogged and run since they
     * were last set: in scratch 0 .. 7 (stamina.rs)
     */
    stamina() {
        wasm.game_stamina(this.__wbg_ptr);
    }
    /**
     * the same set (a test's): each 0 .. 1, a negative one left as it is
     * @param {number} energy
     * @param {number} tired
     * @param {number} sweat
     * @param {number} wet
     */
    stamina_set(energy, tired, sweat, wet) {
        wasm.game_stamina_set(this.__wbg_ptr, energy, tired, sweat, wet);
    }
    /**
     * One fixed step. `first`: the first step of this frame, which takes the frame's presses and look.
     * @param {boolean} first
     */
    step(first) {
        wasm.game_step(this.__wbg_ptr, first);
    }
    /**
     * What the player does in the water (character/swim.rs Swim::state), the breath left, how deep the hips are under its face, how much the arms
     * and legs go, the nose up (rad), the seconds of it: a read-out for the test page and the checks
     * @returns {Float32Array}
     */
    swim_state() {
        const ret = wasm.game_swim_state(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    touch_clear() {
        wasm.game_touch_clear(this.__wbg_ptr);
    }
    /**
     * how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
     * @returns {number}
     */
    touch_n() {
        const ret = wasm.game_touch_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the sea's level now (m over its mean)
     * @param {number} level
     */
    touch_sea(level) {
        wasm.game_touch_sea(this.__wbg_ptr, level);
    }
    /**
     * @returns {number}
     */
    touch_sheet() {
        const ret = wasm.game_touch_sheet(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * write what touches the ground within `r` of (x, z), world metres, at most `cap` marks a list (0: nothing)
     * @param {number} x
     * @param {number} z
     * @param {number} r
     * @param {number} cap
     */
    touch_window(x, z, r, cap) {
        wasm.game_touch_window(this.__wbg_ptr, x, z, r, cap);
    }
    traffic_arrive() {
        wasm.game_traffic_arrive(this.__wbg_ptr);
    }
    traffic_cmd_clear() {
        wasm.game_traffic_cmd_clear(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    traffic_cmd_len() {
        const ret = wasm.game_traffic_cmd_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * commands for the street worker since they were last read (CMD_REC floats each)
     * @returns {number}
     */
    traffic_cmd_ptr() {
        const ret = wasm.game_traffic_cmd_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the street's colliders in use: cars, people (for the overlay and the checks)
     * @returns {number}
     */
    traffic_counts() {
        const ret = wasm.game_traffic_counts(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where the worker writes a new near list (NEAR_LEN floats), then calls traffic_arrive
     * @returns {number}
     */
    traffic_near_ptr() {
        const ret = wasm.game_traffic_near_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    traffic_obs_ptr() {
        const ret = wasm.game_traffic_obs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The obstacles for the street worker (OB_LEN floats at traffic_obs_ptr), written now: the player's vehicle or
     * the player on foot first (the street's near list is about them), then the game's other vehicles and its people
     * off their feet or not the player's, then the street furniture knocked loose (OK_THING), all within KEEP_R of the
     * player; the physics' time after them. Each still one carries the room round it (ROOM_*), measured once where it
     * lies. Returns how many (0: no player: the street carries on as if the game were off).
     * Cost: a few products an obstacle (OB_CAP at most), a scan of the room ring each, and four box sweeps for each of
     * at most ROOM_PER_STEP obstacles a call that has not been measured where it now stands (none while nothing moves).
     * @returns {number}
     */
    traffic_obstacles() {
        const ret = wasm.game_traffic_obstacles(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Vehicle `slot`'s condition to keep in a saved game: its record, then what is not in it. Empty: no such vehicle
     * @param {number} slot
     * @returns {Float32Array}
     */
    vehicle_condition(slot) {
        const ret = wasm.game_vehicle_condition(this.__wbg_ptr, slot);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * (a check) vehicle `slot` held still far from the focus (traffic.rs park_far)
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_frozen(slot) {
        const ret = wasm.game_vehicle_frozen(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_is_bike(slot) {
        const ret = wasm.game_vehicle_is_bike(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_lights(slot) {
        const ret = wasm.game_vehicle_lights(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * how it turns and how it sits, for tests: its turn rate about its own forward (roll), up (yaw) and right (pitch)
     * axes in scratch 0 .. 2 (rad/s), how far its up is from the sky's (scratch 3, rad) and its heading (scratch 4, rad
     * about up, 0 = east, three's sense)
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_motion(slot) {
        const ret = wasm.game_vehicle_motion(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * its ground point, in scratch 0 .. 2
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_pos(slot) {
        const ret = wasm.game_vehicle_pos(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * Vehicle `slot` stood on its wheels at a place (three.js; `y` its ground), still, and otherwise as it is. false: there is none, or it floats
     * @param {number} slot
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @returns {boolean}
     */
    vehicle_put(slot, x, y, z, heading) {
        const ret = wasm.game_vehicle_put(this.__wbg_ptr, slot, x, y, z, heading);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     */
    vehicle_remove(slot) {
        wasm.game_vehicle_remove(this.__wbg_ptr, slot);
    }
    /**
     * @param {number} slot
     */
    vehicle_reset(slot) {
        wasm.game_vehicle_reset(this.__wbg_ptr, slot);
    }
    /**
     * okada `slot` with its rider on it (the model's own: thrown off by a hard hit), or not
     * @param {number} slot
     * @param {boolean} on
     */
    vehicle_rider(slot, on) {
        wasm.game_vehicle_rider(this.__wbg_ptr, slot, on);
    }
    /**
     * someone at the wheel of `slot` (its engine running), or nobody: the player taking it gets them out first (board.rs
     * jacks); a car taken from the traffic has its driver already (traffic.rs adopt_car)
     * @param {number} slot
     * @param {boolean} on
     */
    vehicle_set_driver(slot, on) {
        wasm.game_vehicle_set_driver(this.__wbg_ptr, slot, on);
    }
    /**
     * A vehicle of model `m` with its ground point at a city point (three.js x, y, z), heading clockwise from north
     * (rad). Returns its slot, or -1 when the model is unknown or every slot is taken.
     * @param {number} m
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} heading
     * @returns {number}
     */
    vehicle_spawn(m, x, y, z, heading) {
        const ret = wasm.game_vehicle_spawn(this.__wbg_ptr, m, x, y, z, heading);
        return ret;
    }
    /**
     * forward speed, m/s (backwards below zero)
     * @param {number} slot
     * @returns {number}
     */
    vehicle_speed(slot) {
        const ret = wasm.game_vehicle_speed(this.__wbg_ptr, slot);
        return ret;
    }
    /**
     * on its side or its roof (its up more than about 70 degrees from the sky's), or a bike that has gone over
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_upset(slot) {
        const ret = wasm.game_vehicle_upset(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_valid(slot) {
        const ret = wasm.game_vehicle_valid(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * its velocity, in scratch 0 .. 2 (m/s)
     * @param {number} slot
     * @returns {boolean}
     */
    vehicle_velocity(slot) {
        const ret = wasm.game_vehicle_velocity(this.__wbg_ptr, slot);
        return ret !== 0;
    }
    /**
     * the water at a world place (x, z): level, bed, slope x and z, flow x and z, broken, the surf's height; empty: none (tests, the editor)
     * @param {number} x
     * @param {number} z
     * @returns {Float32Array}
     */
    water_here(x, z) {
        const ret = wasm.game_water_here(this.__wbg_ptr, x, z);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the city's lakes, lagoons and rivers (inland.rs Inland::read)
     * @param {Float64Array} v
     */
    waters(v) {
        const ptr0 = passArrayF64ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.game_waters(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the same for many places at once (x, z each), eight numbers a place (level NaN: none), after the physics' own time
     * @param {Float64Array} xz
     * @returns {Float32Array}
     */
    waters_here(xz) {
        const ptr0 = passArrayF64ToWasm0(xz, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.game_waters_here(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * Writes the snapshot of the world as it now is.
     */
    write() {
        wasm.game_write(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Game.prototype[Symbol.dispose] = Game.prototype.free;

export class Hearing {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        HearingFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_hearing_free(ptr, 0);
    }
    /**
     * how much of a sound at a place is kept from the ear: 0 nothing between, 0.6 it comes over or round, 1 all behind walls
     * @param {Game} g
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} sx
     * @param {number} sy
     * @param {number} sz
     * @returns {number}
     */
    behind(g, x, y, z, sx, sy, sz) {
        _assertClass(g, Game);
        const ret = wasm.hearing_behind(this.__wbg_ptr, g.__wbg_ptr, x, y, z, sx, sy, sz);
        return ret;
    }
    /**
     * one more way looked, from the ear (three.js)
     * @param {Game} g
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    listen(g, x, y, z) {
        _assertClass(g, Game);
        wasm.hearing_listen(this.__wbg_ptr, g.__wbg_ptr, x, y, z);
    }
    constructor() {
        const ret = wasm.hearing_new();
        this.__wbg_ptr = ret;
        HearingFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * how shut in the ear is: 0 out in the open, 1 a room all round
     * @returns {number}
     */
    shut() {
        const ret = wasm.hearing_shut(this.__wbg_ptr);
        return ret;
    }
    /**
     * how big the room is: the mean way to its walls (m)
     * @returns {number}
     */
    size() {
        const ret = wasm.hearing_size(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Hearing.prototype[Symbol.dispose] = Hearing.prototype.free;

export class Places {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PlacesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_places_free(ptr, 0);
    }
    constructor() {
        const ret = wasm.places_new();
        this.__wbg_ptr = ret;
        PlacesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * all of them anew: the areas (accra-areas Areas::set), and VIEW numbers each
     * @param {Float64Array} areas
     * @param {Float64Array} views
     */
    set(areas, views) {
        const ptr0 = passArrayF64ToWasm0(areas, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(views, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.places_set(this.__wbg_ptr, ptr0, len0, ptr1, len1);
    }
    /**
     * @returns {number}
     */
    shake() {
        const ret = wasm.places_shake(this.__wbg_ptr);
        return ret;
    }
    /**
     * `dt` s later with the player there (three.js); false: nothing is set by any area
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dt
     * @returns {boolean}
     */
    step(x, y, z, dt) {
        const ret = wasm.places_step(this.__wbg_ptr, x, y, z, dt);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    wide() {
        const ret = wasm.places_wide(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) Places.prototype[Symbol.dispose] = Places.prototype.free;

export class Shake {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ShakeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_shake_free(ptr, 0);
    }
    /**
     * a blow on top of what shakes already (0 .. 1)
     * @param {number} s
     */
    add(s) {
        wasm.shake_add(this.__wbg_ptr, s);
    }
    /**
     * shaken all the while (0 .. 1), until it is told 0
     * @param {number} s
     */
    hold(s) {
        wasm.shake_hold(this.__wbg_ptr, s);
    }
    /**
     * a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
     * @param {number} s
     */
    least(s) {
        wasm.shake_least(this.__wbg_ptr, s);
    }
    /**
     * @returns {number}
     */
    level() {
        const ret = wasm.shake_level(this.__wbg_ptr);
        return ret;
    }
    /**
     * a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
     * @param {number} s
     * @param {number} far
     * @param {number} reach
     */
    near(s, far, reach) {
        wasm.shake_near(this.__wbg_ptr, s, far, reach);
    }
    constructor() {
        const ret = wasm.shake_new();
        this.__wbg_ptr = ret;
        ShakeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
     * @returns {number}
     */
    out() {
        const ret = wasm.shake_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `dt` s later; false: nothing shakes, and there is nothing to read
     * @param {number} dt
     * @returns {boolean}
     */
    step(dt) {
        const ret = wasm.shake_step(this.__wbg_ptr, dt);
        return ret !== 0;
    }
    /**
     * still at once: the view was put somewhere else
     */
    still() {
        wasm.shake_still(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Shake.prototype[Symbol.dispose] = Shake.prototype.free;

/**
 * a world with a piece of ground and one train in it: the playground's
 */
export class WreckYard {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WreckYardFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wreckyard_free(ptr, 0);
    }
    /**
     * a bed of ballast along a line: east, north and the rails' top at each of its points; `half` its top's half width
     * @param {Float64Array} line
     * @param {number} half
     */
    bed(line, half) {
        const ptr0 = passArrayF64ToWasm0(line, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wreckyard_bed(this.__wbg_ptr, ptr0, len0, half);
    }
    /**
     * something that stands: its middle (east, north, up), its half sizes along, up and across, its turn round up (rad, counterclockwise)
     * @param {number} east
     * @param {number} north
     * @param {number} up
     * @param {number} along
     * @param {number} high
     * @param {number} wide
     * @param {number} turn
     */
    block(east, north, up, along, high, wide, turn) {
        wasm.wreckyard_block(this.__wbg_ptr, east, north, up, along, high, wide, turn);
    }
    /**
     * @returns {number}
     */
    cars_ptr() {
        const ret = wasm.wreckyard_cars_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    clear() {
        wasm.wreckyard_clear(this.__wbg_ptr);
    }
    /**
     * What its wheels do to the ground, as the game's tyre marks and dust take it (layout.rs: a snapshot's head and its vehicles): its bogies as three vehicles sliding on earth, a car on
     * its side where its lower side drags, as if a vehicle stood there upright. `way`: the driving's speed (its sign); `t` s. How many numbers `drags_ptr` then holds
     * @param {number} t
     * @param {number} way
     * @returns {number}
     */
    drags(t, way) {
        const ret = wasm.wreckyard_drags(this.__wbg_ptr, t, way);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    drags_ptr() {
        const ret = wasm.wreckyard_drags_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground: `n` x `n` heights `cell` m apart, from its north-west corner (east, north), rows southwards; and what was there before is gone
     * @param {number} east
     * @param {number} north
     * @param {number} n
     * @param {number} cell
     * @param {Float32Array} h
     */
    ground(east, north, n, cell, h) {
        const ptr0 = passArrayF32ToWasm0(h, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wreckyard_ground(this.__wbg_ptr, east, north, n, cell, ptr0, len0);
    }
    /**
     * its hardest knock since this was last asked (m/s)
     * @returns {number}
     */
    jolt() {
        const ret = wasm.wreckyard_jolt(this.__wbg_ptr);
        return ret;
    }
    /**
     * a wreck as it was saved, lying still
     * @param {Float32Array} cars
     * @param {number} mass
     */
    lie(cars, mass) {
        const ptr0 = passArrayF32ToWasm0(cars, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wreckyard_lie(this.__wbg_ptr, ptr0, len0, mass);
    }
    constructor() {
        const ret = wasm.wreckyard_new();
        this.__wbg_ptr = ret;
        WreckYardFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the train let go of: its cars' matrices (32), its weight (kg), its speed along the green car (m/s), what took it off, the bend it was in (thrown_by)
     * @param {Float32Array} cars
     * @param {number} mass
     * @param {number} speed
     * @param {number} how
     * @param {number} bend
     * @param {number} seed
     */
    off(cars, mass, speed, how, bend, seed) {
        const ptr0 = passArrayF32ToWasm0(cars, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wreckyard_off(this.__wbg_ptr, ptr0, len0, mass, speed, how, bend, seed);
    }
    /**
     * @returns {number}
     */
    over() {
        const ret = wasm.wreckyard_over(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {boolean}
     */
    rest() {
        const ret = wasm.wreckyard_rest(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    speed() {
        const ret = wasm.wreckyard_speed(this.__wbg_ptr);
        return ret;
    }
    /**
     * its cars' matrices, its weight, its speed along x, y, z, its turn round up and over its side (rad/s)
     * @param {Float32Array} cars
     * @param {number} mass
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     * @param {number} spin
     * @param {number} roll
     */
    start(cars, mass, vx, vy, vz, spin, roll) {
        const ptr0 = passArrayF32ToWasm0(cars, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.wreckyard_start(this.__wbg_ptr, ptr0, len0, mass, vx, vy, vz, spin, roll);
    }
    /**
     * @param {number} dt
     */
    step(dt) {
        wasm.wreckyard_step(this.__wbg_ptr, dt);
    }
    /**
     * @returns {boolean}
     */
    whole() {
        const ret = wasm.wreckyard_whole(this.__wbg_ptr);
        return ret !== 0;
    }
}
if (Symbol.dispose) WreckYard.prototype[Symbol.dispose] = WreckYard.prototype.free;

export class Yard {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        YardFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_yard_free(ptr, 0);
    }
    /**
     * the player has gone `near` m from everything there: what was broken comes back; how many did
     * @param {number} x
     * @param {number} z
     * @param {number} near
     * @returns {number}
     */
    away(x, z, near) {
        const ret = wasm.yard_away(this.__wbg_ptr, x, z, near);
        return ret >>> 0;
    }
    /**
     * boxes that stay: middle, half its size, then how it is turned about the upright; seven numbers each
     * @param {number} group
     * @param {number} mat
     * @param {Float32Array} b
     */
    blocks(group, mat, b) {
        const ptr0 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_blocks(this.__wbg_ptr, group, mat, ptr0, len0);
    }
    /**
     * @param {number} loose
     * @param {number} pieces
     * @param {number} voices
     * @param {number} scrapes
     * @param {number} soft
     */
    caps(loose, pieces, voices, scrapes, soft) {
        wasm.yard_caps(this.__wbg_ptr, loose, pieces, voices, scrapes, soft);
    }
    /**
     * a placed thing's part: its fields, where each is from (0 this one, 1 its kind, 2 as made, 3 a changed material, 4 the
     * material, 5 its parent, 6 plain), then its weight, its volume (l), what it gives at, breaks at and is held by (J), its
     * wear, whether it is still there, and whether it floats
     * @param {number} id
     * @param {number} kind
     * @param {number} part
     * @returns {Float32Array}
     */
    card(id, kind, part) {
        const ret = wasm.yard_card(this.__wbg_ptr, id, kind, part);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * what is held carried in front of a look; false once it is gone
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {boolean}
     */
    carry(x, y, z, dx, dy, dz) {
        const ret = wasm.yard_carry(this.__wbg_ptr, x, y, z, dx, dy, dz);
        return ret !== 0;
    }
    /**
     * let go, or thrown along a look at `speed` m/s (what is heavy goes slower)
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} speed
     */
    cast(dx, dy, dz, speed) {
        wasm.yard_cast(this.__wbg_ptr, dx, dy, dz, speed);
    }
    /**
     * of the thing `mesh_next` just made: -1 no vehicle, else its kind, whether it is drawn as its model, and the bent model's
     * vertices, where they are, face and are hurt (0 vertices: it is as it was made)
     * @returns {Int32Array}
     */
    coach() {
        const ret = wasm.yard_coach(this.__wbg_ptr);
        var v1 = getArrayI32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * things there, pieces, blows, breaks, pieces made, soft things live, bodies awake
     * @returns {Uint32Array}
     */
    count() {
        const ret = wasm.yard_count(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    drag(x, y, z) {
        wasm.yard_drag(this.__wbg_ptr, x, y, z);
    }
    /**
     * a vehicle kind's model, from now on drawn in place of its boxes: where, facing, colour and atlas place (5) a vertex,
     * its part byte, the triangles and the draw group of each. What comes back is the model made finer: how many vertices
     * and corners, the corners of each of eight groups, then where, facing, the five, and the corners
     * @param {number} kind
     * @param {Float32Array} pos
     * @param {Float32Array} nrm
     * @param {Float32Array} _with
     * @param {Uint8Array} part
     * @param {Uint32Array} idx
     * @param {Uint8Array} of
     * @returns {Float32Array}
     */
    dress(kind, pos, nrm, _with, part, idx, of) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(_with, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(part, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray8ToWasm0(of, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.yard_dress(this.__wbg_ptr, kind, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
        var v7 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v7;
    }
    dry_up() {
        wasm.yard_dry_up(this.__wbg_ptr);
    }
    events_clear() {
        wasm.yard_events_clear(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    events_len() {
        const ret = wasm.yard_events_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    events_ptr() {
        const ret = wasm.yard_events_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} mat
     * @param {number} x0
     * @param {number} z0
     * @param {number} x1
     * @param {number} z1
     * @param {number} y
     */
    floor(mat, x0, z0, x1, z1, y) {
        wasm.yard_floor(this.__wbg_ptr, mat, x0, z0, x1, z1, y);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {boolean} run
     */
    foot(x, y, z, run) {
        wasm.yard_foot(this.__wbg_ptr, x, y, z, run);
    }
    /**
     * a thing of a kind made here, where its model stands (`m`: the matrix it is drawn with), asleep until something meets it
     * (`hue`: its own paint, 0 as its kind has it)
     * @param {number} id
     * @param {number} kind
     * @param {number} hue
     * @param {Float32Array} m
     */
    give(id, kind, hue, m) {
        const ptr0 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_give(this.__wbg_ptr, id, kind, hue, ptr0, len0);
    }
    /**
     * @param {Uint32Array} ids
     * @param {Uint16Array} kinds
     * @param {Uint32Array} hues
     * @param {Float32Array} m
     */
    give_all(ids, kinds, hues, m) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(hues, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(m, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.yard_give_all(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * @param {number} slot
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} force
     * @returns {boolean}
     */
    grab(slot, x, y, z, force) {
        const ret = wasm.yard_grab(this.__wbg_ptr, slot, x, y, z, force);
        return ret !== 0;
    }
    /**
     * @param {number} a
     * @param {number} b
     * @param {number} wet
     * @returns {number}
     */
    grip(a, b, wet) {
        const ret = wasm.yard_grip(this.__wbg_ptr, a, b, wet);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} z
     * @returns {number}
     */
    ground_at(x, z) {
        const ret = wasm.yard_ground_at(this.__wbg_ptr, x, z);
        return ret;
    }
    /**
     * The loose thing a look meets within `far` m, taken hold of there (`force` N at most): the kind it is, -1 when it was broken off something, -2 nothing
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @param {number} far
     * @param {number} force
     * @returns {number}
     */
    hold(x, y, z, dx, dy, dz, far, force) {
        const ret = wasm.yard_hold(this.__wbg_ptr, x, y, z, dx, dy, dz, far, force);
        return ret;
    }
    let_go() {
        wasm.yard_let_go(this.__wbg_ptr);
    }
    /**
     * a placed thing taken up and let go from `h` m over where it stood, turned a little; false for what is fixed
     * @param {number} id
     * @param {number} h
     * @returns {boolean}
     */
    lift(id, h) {
        const ret = wasm.yard_lift(this.__wbg_ptr, id, h);
        return ret !== 0;
    }
    /**
     * a material's fields and where each is from
     * @param {number} m
     * @returns {Float32Array}
     */
    mat_card(m) {
        const ret = wasm.yard_mat_card(this.__wbg_ptr, m);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * Triangles that stay (a room, a table's model at each of `places`: a matrix each, or none for as they are), called back by `group` (`unmesh`)
     * @param {number} group
     * @param {number} mat
     * @param {Float32Array} pos
     * @param {Uint32Array} idx
     * @param {Float32Array} places
     */
    mesh(group, mat, pos, idx, places) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(places, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.yard_mesh(this.__wbg_ptr, group, mat, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * @returns {boolean}
     */
    mesh_clear() {
        const ret = wasm.yard_mesh_clear(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * the next thing that changed made into triangles, its solid parts and then its clear ones; its slot, or -1 when none did
     * @returns {number}
     */
    mesh_next() {
        const ret = wasm.yard_mesh_next(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {Uint32Array}
     */
    mesh_ptrs() {
        const ret = wasm.yard_mesh_ptrs(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * A kind made from a model `size` times as large as its points: `mat` the material's row, `sort` 0 boxes, 1 turned round, 2 a ball; `tough`: never breaks; `kg` its
     * weight, `hue` its pieces' colour (0: the material's). Its number
     * @param {number} mat
     * @param {number} sort
     * @param {boolean} tough
     * @param {number} kg
     * @param {number} hue
     * @param {number} size
     * @param {Float32Array} pos
     * @returns {number}
     */
    model(mat, sort, tough, kg, hue, size, pos) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.yard_model(this.__wbg_ptr, mat, sort, tough, kg, hue, size, ptr0, len0);
        return ret;
    }
    /**
     * @param {number} loose
     * @param {number} pieces
     * @param {number} voices
     * @param {number} scrapes
     * @param {number} soft
     */
    constructor(loose, pieces, voices, scrapes, soft) {
        const ret = wasm.yard_new(loose, pieces, voices, scrapes, soft);
        this.__wbg_ptr = ret;
        YardFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    own_len() {
        const ret = wasm.yard_own_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    own_ptr() {
        const ret = wasm.yard_own_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Somebody walking, their feet there: 75 kg that shoves what is loose and is stopped by nothing (what they walk on and into is the page's own)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     */
    person(x, y, z) {
        wasm.yard_person(this.__wbg_ptr, x, y, z);
    }
    /**
     * the nearest thing along a line: slot, serial, thing, part, how far, and the way its face looks; empty for none
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} dx
     * @param {number} dy
     * @param {number} dz
     * @returns {Float32Array}
     */
    pick(x, y, z, dx, dy, dz) {
        const ret = wasm.yard_pick(this.__wbg_ptr, x, y, z, dx, dy, dz);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `own`: what this one has of its own, f::N numbers a part (NaN: as its kind), or nothing
     * @param {number} id
     * @param {number} kind
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} turn
     * @param {Float32Array} own
     */
    place(id, kind, x, y, z, turn, own) {
        const ptr0 = passArrayF32ToWasm0(own, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_place(this.__wbg_ptr, id, kind, x, y, z, turn, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    poses_len() {
        const ret = wasm.yard_poses_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    poses_ptr() {
        const ret = wasm.yard_poses_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * x, z, how wide, the material, for each puddle
     * @returns {Float32Array}
     */
    puddles() {
        const ret = wasm.yard_puddles(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} how
     * @param {number} felt
     */
    rain(how, felt) {
        wasm.yard_rain(this.__wbg_ptr, how, felt);
    }
    /**
     * @param {number} id
     */
    restore(id) {
        wasm.yard_restore(this.__wbg_ptr, id);
    }
    /**
     * @param {number} kind
     * @param {number} part
     * @param {number} k
     * @param {number} x
     */
    set_kind(kind, part, k, x) {
        wasm.yard_set_kind(this.__wbg_ptr, kind, part, k, x);
    }
    /**
     * a material's field changed (NaN: as it was made), or a kind's part's; the things of it are made again by the page
     * @param {number} m
     * @param {number} k
     * @param {number} x
     */
    set_mat(m, k, x) {
        wasm.yard_set_mat(this.__wbg_ptr, m, k, x);
    }
    /**
     * the slot a placed thing is in, -1 when it is broken up
     * @param {number} id
     * @returns {number}
     */
    slot(id) {
        const ret = wasm.yard_slot(this.__wbg_ptr, id);
        return ret;
    }
    /**
     * @returns {number}
     */
    soft_idx_len() {
        const ret = wasm.yard_soft_idx_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    soft_idx_ptr() {
        const ret = wasm.yard_soft_idx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    soft_len() {
        const ret = wasm.yard_soft_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    soft_ptr() {
        const ret = wasm.yard_soft_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where a slot's thing is and how fast it goes, or nothing
     * @param {number} slot
     * @returns {Float32Array}
     */
    state(slot) {
        const ret = wasm.yard_state(this.__wbg_ptr, slot);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `dt` s go by; steps taken
     * @param {number} dt
     * @returns {number}
     */
    step(dt) {
        const ret = wasm.yard_step(this.__wbg_ptr, dt);
        return ret >>> 0;
    }
    /**
     * what lies about that nobody placed: gone
     */
    sweep() {
        wasm.yard_sweep(this.__wbg_ptr);
    }
    /**
     * no longer the engine's: it stays as it lies
     * @param {number} id
     */
    take(id) {
        wasm.yard_take(this.__wbg_ptr, id);
    }
    /**
     * @param {Uint32Array} ids
     */
    take_all(ids) {
        const ptr0 = passArray32ToWasm0(ids, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.yard_take_all(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {number} x0
     * @param {number} y0
     * @param {number} z0
     * @param {number} x1
     * @param {number} y1
     * @param {number} z1
     */
    tank(x0, y0, z0, x1, y1, z1) {
        wasm.yard_tank(this.__wbg_ptr, x0, y0, z0, x1, y1, z1);
    }
    /**
     * thrown from a place at a speed (m/s along each axis), cleared after `life` s; its slot, -1 when there is no room
     * @param {number} kind
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} vx
     * @param {number} vy
     * @param {number} vz
     * @param {number} kg
     * @param {number} life
     * @returns {number}
     */
    throw(kind, x, y, z, vx, vy, vz, kg, life) {
        const ret = wasm.yard_throw(this.__wbg_ptr, kind, x, y, z, vx, vy, vz, kg, life);
        return ret;
    }
    /**
     * @param {number} group
     */
    unmesh(group) {
        wasm.yard_unmesh(this.__wbg_ptr, group);
    }
    /**
     * @param {number} id
     */
    unplace(id) {
        wasm.yard_unplace(this.__wbg_ptr, id);
    }
    /**
     * @param {number} mat
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} hx
     * @param {number} hy
     * @param {number} hz
     */
    wall(mat, x, y, z, hx, hy, hz) {
        wasm.yard_wall(this.__wbg_ptr, mat, x, y, z, hx, hy, hz);
    }
}
if (Symbol.dispose) Yard.prototype[Symbol.dispose] = Yard.prototype.free;

/**
 * tunable `k`'s value now (NaN: no such tunable)
 * @param {number} k
 * @returns {number}
 */
export function get_tune(k) {
    const ret = wasm.get_tune(k);
    return ret;
}

/**
 * @param {number} n
 * @returns {Uint8Array}
 */
export function matter_grain(n) {
    const ret = wasm.matter_grain(n);
    var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v1;
}

/**
 * what there is to choose from, once, as JSON: materials, sound sets, things, weights to strike with
 * @returns {string}
 */
export function matter_lists() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.matter_lists();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {any}
 */
export function matter_memory() {
    const ret = wasm.matter_memory();
    return ret;
}

/**
 * tunable `k` set to `v` (clamped to its range); false when there is no such tunable
 * @param {number} k
 * @param {number} v
 * @returns {boolean}
 */
export function set_tune(k, v) {
    const ret = wasm.set_tune(k, v);
    return ret !== 0;
}

/**
 * The table as JSON: [{ key, group, label, unit, def, min, max, step, spawn, switch, doc }] in its order (an index is
 * a tunable's number for set_tune)
 * @returns {string}
 */
export function tune_info() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.tune_info();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * every tunable back to its default
 */
export function tune_reset() {
    wasm.tune_reset();
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_memory_caa4a6165639c8b5: function() {
            const ret = wasm.memory;
            return ret;
        },
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./accra_phys_bg.js": import0,
    };
}

const AreasFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_areas_free(ptr, 1));
const GameFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_game_free(ptr, 1));
const HearingFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_hearing_free(ptr, 1));
const PlacesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_places_free(ptr, 1));
const ShakeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_shake_free(ptr, 1));
const WreckYardFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wreckyard_free(ptr, 1));
const YardFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_yard_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

let cachedInt32ArrayMemory0 = null;
function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
        cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint16ArrayMemory0 = null;
function getUint16ArrayMemory0() {
    if (cachedUint16ArrayMemory0 === null || cachedUint16ArrayMemory0.byteLength === 0) {
        cachedUint16ArrayMemory0 = new Uint16Array(wasm.memory.buffer);
    }
    return cachedUint16ArrayMemory0;
}

let cachedUint32ArrayMemory0 = null;
function getUint32ArrayMemory0() {
    if (cachedUint32ArrayMemory0 === null || cachedUint32ArrayMemory0.byteLength === 0) {
        cachedUint32ArrayMemory0 = new Uint32Array(wasm.memory.buffer);
    }
    return cachedUint32ArrayMemory0;
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function passArray16ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 2, 2) >>> 0;
    getUint16ArrayMemory0().set(arg, ptr / 2);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getUint32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedFloat32ArrayMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedInt32ArrayMemory0 = null;
    cachedUint16ArrayMemory0 = null;
    cachedUint32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

/** made once a page: a second init while the first is in flight waits for it (tools/build-wasm.mjs, initOnce) */
let __wbg_init_once;
function __wbg_init(module_or_path) {
    if (wasm !== undefined) return Promise.resolve(wasm);
    return __wbg_init_once ??= __wbg_init_first(module_or_path).catch((e) => { __wbg_init_once = undefined; throw e; });
}
async function __wbg_init_first(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('accra_phys_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
