/* @ts-self-types="./accra_sim.d.ts" */

export class Sim {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SimFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_sim_free(ptr, 0);
    }
    /**
     * The solid walls that can hide a vehicle (walls.rs), as what draws them comes and goes: a chunk's buildings
     * (src/gen/occluders.ts), about (`ox` east, `oy` north), or a model's uprights (wasm/accra-tops uprights.rs), by a key;
     * whatever had the key before is gone
     * @param {number} key
     * @param {number} ox
     * @param {number} oy
     * @param {Int16Array} rings
     */
    add_buildings(key, ox, oy, rings) {
        const ptr0 = passArray16ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_add_buildings(this.__wbg_ptr, key, ox, oy, ptr0, len0);
    }
    /**
     * @param {number} key
     * @param {Float32Array} panels
     */
    add_uprights(key, panels) {
        const ptr0 = passArrayF32ToWasm0(panels, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_add_uprights(this.__wbg_ptr, key, ptr0, len0);
    }
    /**
     * shots at a city point, heard `far` off: for a while whoever walks within that runs away from them
     * (`far` below nothing: no shot but the anti-theft alarm of the parked car there, for so many seconds: accra-phys health.rs)
     * @param {number} x
     * @param {number} y
     * @param {number} far
     */
    alarm(x, y, far) {
        wasm.sim_alarm(this.__wbg_ptr, x, y, far);
    }
    /**
     * @returns {number}
     */
    birds() {
        const ret = wasm.sim_birds(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    board_asks() {
        const ret = wasm.sim_board_asks(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many passengers there may be (Quality.passengers), and where they sit (accra-train boarding.rs `rider_places`)
     * @param {number} most
     * @param {Float32Array} d
     */
    board_places(most, d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_board_places(this.__wbg_ptr, most, ptr0, len0);
    }
    /**
     * for the checks: each passenger's ped, what they are at, the station or train (below 0), their place in the city, their way, their place in the car
     * @returns {Float32Array}
     */
    board_probe() {
        const ret = wasm.sim_board_probe(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the stations near, each as `plan` has it (accra-train boarding.rs), one after another. One that is where it was keeps its people
     * @param {Float32Array} d
     */
    board_stations(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_board_stations(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the sliding doors and gates somebody needs now, three numbers each: the station's key, which door (the gates after the sliding ones, below 0: -1 the first), where they stand (y); read and forgotten
     * @returns {Float32Array}
     */
    board_told() {
        const ret = wasm.sim_board_told(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the trains near, TRAIN_F numbers each: told before each step
     * @param {Float32Array} d
     */
    board_trains(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_board_trains(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * A bridge as built (src/bridges/path.ts Stations: its height now, `z0` as it was made; its road's reach left and right): nobody walks
     * past the edge of one that has no footway (nofoot.rs). Once all are given, and after an edit of the street paths: how many places
     * that may be, whose ground the worker writes to `sides_z`, then `sides_commit`, which returns how many stretches it closed
     * @param {Float64Array} x
     * @param {Float64Array} y
     * @param {Float64Array} z
     * @param {Float64Array} z0
     * @param {Float64Array} nx
     * @param {Float64Array} ny
     * @param {number} el
     * @param {number} er
     */
    bridge_side(x, y, z, z0, nx, ny, el, er) {
        const ptr0 = passArrayF64ToWasm0(x, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(y, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(z, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(z0, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(nx, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(ny, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.sim_bridge_side(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, el, er);
    }
    /**
     * @returns {number}
     */
    bx_ptr() {
        const ret = wasm.sim_bx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    by_ptr() {
        const ret = wasm.sim_by_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bz_ptr() {
        const ret = wasm.sim_bz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The far traffic (src/npc/flow.ts), asked after a step: -1 while the instance records stand; otherwise they
     * have been laid out again round the camera and this many end points await a height (east in `flow_qx`, north in
     * `flow_qy`; `flow_qz` NaN where the host is to write its terrain's height, a deck's own elsewhere; `flow_qh` = 1
     * where the ground as it was beside a cutting is meant). Then `flow_commit`.
     * @returns {number}
     */
    flow_begin() {
        const ret = wasm.sim_flow_begin(this.__wbg_ptr);
        return ret;
    }
    /**
     * the heights are written: finish the records (`flow_ptr`, REC floats each) and say how many there are
     * @returns {number}
     */
    flow_commit() {
        const ret = wasm.sim_flow_commit(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * four floats about the last layout: its origin east and north (the records are relative to it), how far from
     * the camera it is complete (m; short of the radius only when the cap cut it), and the share of its wanted
     * vehicles the near tier's cap leaves it (the far tier is thinned by the same)
     * @returns {number}
     */
    flow_info_ptr() {
        const ret = wasm.sim_flow_info_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * floats the record buffer holds at most (the cap times REC)
     * @returns {number}
     */
    flow_len() {
        const ret = wasm.sim_flow_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    flow_ptr() {
        const ret = wasm.sim_flow_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    flow_qh_ptr() {
        const ret = wasm.sim_flow_qh_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    flow_qx_ptr() {
        const ret = wasm.sim_flow_qx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    flow_qy_ptr() {
        const ret = wasm.sim_flow_qy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    flow_qz_ptr() {
        const ret = wasm.sim_flow_qz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The ground right under those who go along a road (foot.rs): how many heights are wanted, at `foot_x`, `foot_y` (east,
     * north; `foot_high` 1: as it was beside a cutting), to be written into `foot_z`; then that they are
     * @returns {number}
     */
    foot_begin() {
        const ret = wasm.sim_foot_begin(this.__wbg_ptr);
        return ret >>> 0;
    }
    foot_commit() {
        wasm.sim_foot_commit(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    foot_high() {
        const ret = wasm.sim_foot_high(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    foot_x() {
        const ret = wasm.sim_foot_x(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    foot_y() {
        const ret = wasm.sim_foot_y(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    foot_z() {
        const ret = wasm.sim_foot_z(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a person back from the game, on their feet at a city point (east, north, height) facing `h` (three's yaw): from
     * there they walk back to where they were going (or stand there). `flags` 1: the load they carried on their head
     * fell off it in the game (wasm/accra-phys traffic.rs drop_loads): they go on without it. `flags` 2: killed in the
     * game (wasm/accra-phys injury.rs): gone from the street for good.
     * @param {number} slot
     * @param {number} key
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} h
     * @param {number} flags
     */
    game_give_person(slot, key, x, y, z, h, flags) {
        wasm.sim_game_give_person(this.__wbg_ptr, slot, key, x, y, z, h, flags);
    }
    /**
     * @returns {number}
     */
    game_near_len() {
        const ret = wasm.sim_game_near_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the near list (NEAR_LEN floats), written by each step while there are obstacles
     * @returns {number}
     */
    game_near_ptr() {
        const ret = wasm.sim_game_near_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where the game worker writes its obstacles (OB_LEN floats), before each step
     * @returns {number}
     */
    game_obs_ptr() {
        const ret = wasm.sim_game_obs_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how many of them hold this step (0: none, the game is off)
     * @param {number} n
     */
    game_set(n) {
        wasm.sim_game_set(this.__wbg_ptr, n);
    }
    /**
     * a person the game has knocked down: held, neither moved nor drawn, until it hands them back
     * @param {number} slot
     * @param {number} key
     * @returns {boolean}
     */
    game_take_person(slot, key) {
        const ret = wasm.sim_game_take_person(this.__wbg_ptr, slot, key);
        return ret !== 0;
    }
    /**
     * a vehicle the game has taken (hit hard): it leaves the street for good. False if the slot holds another now
     * @param {number} slot
     * @param {number} key
     * @returns {boolean}
     */
    game_take_vehicle(slot, key) {
        const ret = wasm.sim_game_take_vehicle(this.__wbg_ptr, slot, key);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    honks() {
        const ret = wasm.sim_honks(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    horns_len() {
        const ret = wasm.sim_horns_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the step's horns as the bus has them (sound.rs `horns`): SHOT numbers a sounding
     * @returns {number}
     */
    horns_ptr() {
        const ret = wasm.sim_horns_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    kx_ptr() {
        const ret = wasm.sim_kx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    ky_ptr() {
        const ret = wasm.sim_ky_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    kz_ptr() {
        const ret = wasm.sim_kz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how often the network for decision `d` chose as the rules would have, and how many choices it made
     * @param {number} d
     * @returns {Uint32Array}
     */
    mind_agree(d) {
        const ret = wasm.sim_mind_agree(this.__wbg_ptr, d);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * asks to be let through posted, and drivers who stopped to let a queue through, since the start
     * @returns {number}
     */
    mind_asks() {
        const ret = wasm.sim_mind_asks(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * deadlocks broken and decisions made since the start
     * @returns {number}
     */
    mind_broken() {
        const ret = wasm.sim_mind_broken(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mind_decided() {
        const ret = wasm.sim_mind_decided(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mind_flashes() {
        const ret = wasm.sim_mind_flashes(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Set a trained network for decision `d` (NET_LEN weights) and whether it makes the decision; empty weights take it
     * away. Returns whether it was taken.
     * @param {number} d
     * @param {Float32Array} w
     * @param {boolean} on
     * @returns {boolean}
     */
    mind_net(d, w, on) {
        const ptr0 = passArrayF32ToWasm0(w, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_mind_net(this.__wbg_ptr, d, ptr0, len0, on);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    mind_rec_n() {
        const ret = wasm.sim_mind_rec_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mind_rec_ptr() {
        const ret = wasm.sim_mind_rec_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * recording of decisions for training on or off; the ring (REC_CAP records of REC_W floats), how many were
     * written in all (the newest at (n - 1) % REC_CAP)
     * @param {boolean} on
     */
    mind_record(on) {
        wasm.sim_mind_record(this.__wbg_ptr, on);
    }
    /**
     * @returns {number}
     */
    mind_yield_asked() {
        const ret = wasm.sim_mind_yield_asked(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    mind_yields() {
        const ret = wasm.sim_mind_yields(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    n_bird_spots() {
        const ret = wasm.sim_n_bird_spots(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    n_parking() {
        const ret = wasm.sim_n_parking(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    n_points() {
        const ret = wasm.sim_n_points(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    n_spots() {
        const ret = wasm.sim_n_spots(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    n_wander() {
        const ret = wasm.sim_n_wander(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * `data`: traffic.bin after gunzip. `cfg`: vehicle cap, vehicle radius, people cap, people radius, bird cap,
     * detail, texture width, texture rows, people variants, dog cap, vehicle ceiling, people ceiling, parked-car cap,
     * the far traffic's radius and its cap of records (flow.rs; absent or 0 = none).
     * `models`: length and width per vehicle model. `clips`: row, frames, stride per clip. `variants`: woman (0 / 1),
     * walk clip, what it wears (ped.rs VK_*), its closed shoe (0 trainer, 1 leather, 2 flat), its stride against the
     * rig's and its skeleton's first clip row, per people variant (VT numbers each: src/npc/assets.ts VTAB).
     * @param {Uint8Array} data
     * @param {Float32Array} cfg
     * @param {Float32Array} models
     * @param {Float32Array} clips
     * @param {Float32Array} variants
     * @param {number} seed
     */
    constructor(data, cfg, models, clips, variants, seed) {
        const ptr0 = passArray8ToWasm0(data, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(cfg, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(models, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(clips, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF32ToWasm0(variants, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.sim_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, seed);
        this.__wbg_ptr = ret;
        SimFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * false when the data was not a lane graph this build reads
     * @returns {boolean}
     */
    ok() {
        const ret = wasm.sim_ok(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * @returns {number}
     */
    out_len() {
        const ret = wasm.sim_out_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the snapshot: a float texture's worth of instance records, its first row the header (src/npc/layout.ts)
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.sim_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the cars placed in the project (REC floats each), all of them
     * @param {Float32Array} d
     */
    own_cars(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_own_cars(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * how the project's roads fill: vehicles a kilometre of lane, each role's share. The street is emptied and filled again
     * @param {number} per_km
     * @param {Float32Array} mix
     */
    own_traffic(per_km, mix) {
        const ptr0 = passArrayF32ToWasm0(mix, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_own_traffic(this.__wbg_ptr, per_km, ptr0, len0);
    }
    /**
     * Lay the street paths' edits over the city's lane graph (edits.rs `edits_apply`; an empty list takes them all
     * off). Every vehicle and person starts afresh: the sections they were on may be gone or elsewhere. Returns per
     * record what it found or made (-1: nothing). An edit's work, not a step's.
     * @param {Float32Array} d
     * @returns {Float32Array}
     */
    paths_edit(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_paths_edit(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * how many of the last paths_near answer's ground heights were kept from before (the rest the worker gave)
     * @returns {number}
     */
    paths_hits() {
        const ret = wasm.sim_paths_hits(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Keep the answer paths_near gave, its heights given (sim.worker.ts), for paths_lines to draw from, and the ground's
     * heights the worker gave for the answers after.
     * @param {Float32Array} d
     */
    paths_keep(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_paths_keep(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The street paths' lines for the editor, made from the answer kept (pathlines.rs): the layers in `layers`, the rows
     * in `sel` picked, `mode` 0 every line and what can be picked, 1 every line, 2 the stop lines alone (their lights as
     * they are now). Editor only: nothing a step.
     * @param {Float32Array} sel
     * @param {number} layers
     * @param {number} mode
     * @returns {Float32Array}
     */
    paths_lines(sel, layers, mode) {
        const ptr0 = passArrayF32ToWasm0(sel, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_paths_lines(this.__wbg_ptr, ptr0, len0, layers, mode);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * The street paths round (x, y) within `r` m for the editor to draw and pick (edits.rs `paths_near`), at most
     * `max_edges` sections, nearest first; then, per stop line in that list's order, what its light shows now (0 red,
     * 1 amber, 2 green) after a count; then the lanes, turns, walking bands and crossings of the layers in `mask`
     * (pathgeom.rs). Editor only: nothing a step.
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @param {number} max_edges
     * @param {number} mask
     * @returns {Float32Array}
     */
    paths_near(x, y, r, max_edges, mask) {
        const ret = wasm.sim_paths_near(this.__wbg_ptr, x, y, r, max_edges, mask);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    people() {
        const ret = wasm.sim_people(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Height profiles of the roads coming into use: lay out up to `max` sample points (east in `qx`, north in `qy`;
     * `qz` NaN where the host is to write its terrain's height, a deck's own height elsewhere; `qh` = 1 where the
     * ground as it was beside a cutting is meant), and, once they are written, keep them
     * @param {number} max
     * @returns {number}
     */
    profile_begin(max) {
        const ret = wasm.sim_profile_begin(this.__wbg_ptr, max);
        return ret >>> 0;
    }
    profile_commit() {
        wasm.sim_profile_commit(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    qh_ptr() {
        const ret = wasm.sim_qh_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    qx_ptr() {
        const ret = wasm.sim_qx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    qy_ptr() {
        const ret = wasm.sim_qy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    qz_ptr() {
        const ret = wasm.sim_qz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The level crossings as the street sees them, for checks (scratchpad tools; a page posts 'railProbe' to the sim
     * worker): five numbers a crossing in set_fine's order: its shut flag (0 open, 1 shut, 2 the train near), then of
     * the vehicles whose middle is over its track (the strip and a metre): how many, how many standing (under
     * 0.5 m/s), how many okadas, and how many of them moving faster than 2 m/s. A walk over every vehicle: not per frame
     * @returns {Float32Array}
     */
    rail_probe() {
        const ret = wasm.sim_rail_probe(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the level crossings shut for a train, a byte each in set_fine's order (src/rail/timetable.ts shutAt): the
     * street's vehicles stop short of them and its walkers wait at their track
     * @param {Uint8Array} b
     */
    rail_shut(b) {
        const ptr0 = passArray8ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_rail_shut(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ground under the roads in a box changed: their profiles are asked for again (Graph::refresh_box), those
     * beyond where a vehicle or a walker can be (step_vehicles' and step_peds' reach round the camera, its run ahead
     * and 60 m) given up until next used
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {number}
     */
    refresh_box(x0, y0, x1, y1) {
        const ret = wasm.sim_refresh_box(this.__wbg_ptr, x0, y0, x1, y1);
        return ret >>> 0;
    }
    /**
     * @param {number} key
     */
    remove_walls(key) {
        wasm.sim_remove_walls(this.__wbg_ptr, key);
    }
    /**
     * a line about the traffic's state, for the checks: mean speed, how many stand still and why
     * @returns {string}
     */
    report() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.sim_report(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {number}
     */
    rides_n() {
        const ret = wasm.sim_rides_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the heights are in (or in again): the ones for hire stand on them
     */
    rides_ready() {
        wasm.sim_rides_ready(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    rides_x_ptr() {
        const ret = wasm.sim_rides_x_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rides_y_ptr() {
        const ret = wasm.sim_rides_y_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    rides_z_ptr() {
        const ret = wasm.sim_rides_z_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The clips as the picture has them (accra-clips module.rs): `table` six numbers a clip (its first row, its frames at 30
     * a second, the metres a loop carries the body, its rows, its flags, the legs that go with it), `seats` the poses of legs
     * and each body's hip joints' height at rest, `rows` those of one body, its legs' among them. The clocks here go on in
     * frames; only what is written for the picture is in rows
     * @param {Float32Array} table
     * @param {Float32Array} seats
     * @param {number} rows
     */
    set_clips(table, seats, rows) {
        const ptr0 = passArrayF32ToWasm0(table, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(seats, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.sim_set_clips(this.__wbg_ptr, ptr0, len0, ptr1, len1, rows);
    }
    /**
     * Before the first `set_view` (cull.rs): each vehicle model's height (m), for the ball round it, and whether the
     * vehicles' flattened shadows are drawn at all (Quality.lifeShadows 1 and up): their lists are written then
     * @param {Float32Array} heights
     * @param {boolean} casts
     */
    set_cull(heights, casts) {
        const ptr0 = passArrayF32ToWasm0(heights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_cull(this.__wbg_ptr, ptr0, len0, casts);
    }
    /**
     * the level crossings' boxes (west, south, east, north each: src/rail/crossings.ts): the roads through them take
     * their heights every metre (graph.rs PSTEP_FINE)
     * @param {Float32Array} b
     */
    set_fine(b) {
        const ptr0 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_fine(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * Advance by `dt` seconds of game time (whole steps, at most three) and write the snapshot. `sig_t` is the
     * signals' clock. The camera: position (east, north, height), velocity, view direction (east, north, up), the
     * cosine of the view cone's half angle, height above ground, night (0 / 1).
     * How common each hairstyle is from now on (people dressed after this): a man's eight then a woman's, as relative
     * weights (the editor's hair library). Fewer than sixteen, or none above zero for a sex: that sex's as built.
     * @param {Float32Array} w
     */
    set_hair_weights(w) {
        const ptr0 = passArrayF32ToWasm0(w, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_hair_weights(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * How many vehicles' lamps light the street at night at most, how many show their beams in the air, and how far off (m;
     * lamps.rs): they stand at the end of each snapshot (out.rs H_LAMPS). 0 at most: none looked for
     * @param {number} most
     * @param {number} beams
     * @param {number} reach
     */
    set_lamps(most, beams, reach) {
        wasm.sim_set_lamps(this.__wbg_ptr, most, beams, reach);
    }
    /**
     * Which way the head goes in each motion of those who sit (accra-clips look.rs `all`), after `set_clips`: without it
     * nobody at a table looks up at anybody
     * @param {Float32Array} v
     */
    set_looks(v) {
        const ptr0 = passArrayF32ToWasm0(v, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_looks(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * How often each vehicle model is the one a taxi is, from now on: a weight per model slot (0: never a taxi; the
     * editor's vehicles' viewer, src/npc/carEdits.ts). None above zero: a taxi a sedan or a hatchback, as built.
     * @param {Float32Array} w
     */
    set_model_taxi(w) {
        const ptr0 = passArrayF32ToWasm0(w, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_model_taxi(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * How common each vehicle model is among its role's from now on (vehicles that appear after this): a weight per
     * model slot (the editor's vehicles' viewer; src/npc/carEdits.ts). Fewer than N_MODEL: the rest as they are.
     * @param {Float32Array} w
     */
    set_model_weights(w) {
        const ptr0 = passArrayF32ToWasm0(w, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_model_weights(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * How many people have the full model, the near one and the full hair from now on (Cfg::full_n, near_n, hair_full),
     * for a comparison in one page (tools/trade/stands/busytest.mjs) and for a preset turned while playing.
     * @param {number} full
     * @param {number} near
     * @param {number} hair
     */
    set_near_limits(full, near, hair) {
        wasm.sim_set_near_limits(this.__wbg_ptr, full, near, hair);
    }
    /**
     * A clothing palette (ped.rs P_*) from now on: its colours as 0xRRGGBB numbers (exact in a float). None: as built.
     * @param {number} k
     * @param {Float32Array} colours
     */
    set_palette(k, colours) {
        const ptr0 = passArrayF32ToWasm0(colours, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_palette(this.__wbg_ptr, k, ptr0, len0);
    }
    /**
     * Where porters with sacks and yams go besides the markets: circles of east, north, radius (the stations and lorry
     * parks; at most 64)
     * @param {Float32Array} d
     */
    set_porters(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_porters(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * The rides (src/workers/sim.worker.ts, from beach-rides.json): `model` the quad's slot, `most` how many ridden at
     * once (the preset's). `d`: how many tracks, then each: riders wanted, slowest and fastest (m/s), 1 where the line
     * closes on itself (0: there and back), how far apart the two ways run (m), how many points, and those (x, y);
     * then how many quads for hire, each x, y, the way it faces (degrees clockwise from north), its paint (0xRRGGBB, below 0:
     * one of the usual). The heights are the host's to give after (rides_x/y/z), then rides_ready.
     * @param {Float32Array} d
     * @param {number} model
     * @param {number} most
     */
    set_rides(d, model, most) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_rides(this.__wbg_ptr, ptr0, len0, model, most);
    }
    /**
     * the room beside the roads (pipeline walkroom.py -> walkroom.bin, after gunzip): walkers keep off the roofs and
     * walls beside them, and a vehicle going round something in its lane keeps off them too. False when it was made
     * from another lane graph (then everything beside the roads counts as open, as before)
     * @param {Uint8Array} d
     * @returns {boolean}
     */
    set_room(d) {
        const ptr0 = passArray8ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_set_room(this.__wbg_ptr, ptr0, len0);
        return ret !== 0;
    }
    /**
     * how high the sea stands (m over the mean sea; it moves with the tide, src/sea/live.ts): the people on the beaches keep out of the deep
     * @param {number} level
     */
    set_sea(level) {
        wasm.sim_set_sea(this.__wbg_ptr, level);
    }
    /**
     * Adam's slots from now on (src/npc/outfits.ts): `ver` the table's version (given back with the slots' wearers:
     * out.rs H_WEAR), then for each slot ped::SLOT_F numbers (ped.rs Slot::from). The variants become the slots: their
     * sex, walk, stride, skeleton and shoe are the slot's body's and outfit's. A slot not live dresses no one new; the
     * people in it keep it until they go.
     * @param {number} ver
     * @param {Float32Array} t
     */
    set_slots(ver, t) {
        const ptr0 = passArrayF32ToWasm0(t, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_slots(this.__wbg_ptr, ver, ptr0, len0);
    }
    /**
     * The stands near the player, the nearest first, STAND_F numbers each (at most MAX_STAND, the rest left out): their sellers and
     * customers stand where each says from now on, and traffic.bin's stall and kiosk spots are left empty. Call it
     * when the set round the player changes and when the editor moves or deletes one: the people of a stand that is
     * still where it was stay as they are, those of one moved or gone go with it. Returns how many stands it keeps.
     * @param {Float32Array} d
     * @returns {number}
     */
    set_stands(d) {
        const ptr0 = passArrayF32ToWasm0(d, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_set_stands(this.__wbg_ptr, ptr0, len0);
        return ret >>> 0;
    }
    /**
     * The view the next steps' snapshots are for (cull.rs): `mode` 0 as before (`step`'s cone), 1 the vehicles ordered by
     * when the camera could come to see them, 2 and those behind walls after them; the camera's quaternion (three's axes),
     * the tangents of its half angles across and up, how far off its near plane is (m), its speed (m/s), and the sun as the
     * shaders have it
     * @param {number} mode
     * @param {number} qx
     * @param {number} qy
     * @param {number} qz
     * @param {number} qw
     * @param {number} tan_x
     * @param {number} tan_y
     * @param {number} near
     * @param {number} speed
     * @param {number} sx
     * @param {number} sy
     * @param {number} sz
     */
    set_view(mode, qx, qy, qz, qw, tan_x, tan_y, near, speed, sx, sy, sz) {
        wasm.sim_set_view(this.__wbg_ptr, mode, qx, qy, qz, qw, tan_x, tan_y, near, speed, sx, sy, sz);
    }
    /**
     * What the people dressed from now on wear: how common each outfit is (relative weights in ped.rs OUTFITS' order;
     * none or empty: as built), the share of the grown people who are men (below 0: as built), and the share of the
     * people at a beach in the beach's own clothes.
     * @param {Float32Array} weights
     * @param {number} men
     * @param {number} beach
     */
    set_wardrobe(weights, men, beach) {
        const ptr0 = passArrayF32ToWasm0(weights, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_set_wardrobe(this.__wbg_ptr, ptr0, len0, men, beach);
    }
    /**
     * @returns {number}
     */
    sides_begin() {
        const ret = wasm.sim_sides_begin(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sides_commit() {
        const ret = wasm.sim_sides_commit(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sides_x() {
        const ret = wasm.sim_sides_x(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sides_y() {
        const ret = wasm.sim_sides_y(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sides_z() {
        const ret = wasm.sim_sides_z(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the city's signals' timing as the game's lights show it (false: the lane graph's signals are not signals.json's)
     * @param {Float32Array} timing
     * @param {number} amber
     * @param {number} all_red
     * @returns {boolean}
     */
    signal_city(timing, amber, all_red) {
        const ptr0 = passArrayF32ToWasm0(timing, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_signal_city(this.__wbg_ptr, ptr0, len0, amber, all_red);
        return ret !== 0;
    }
    /**
     * @param {Uint32Array} des
     */
    signal_clear(des) {
        const ptr0 = passArray32ToWasm0(des, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_signal_clear(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * @param {Uint32Array} des
     * @param {boolean} off
     */
    signal_off(des, off) {
        const ptr0 = passArray32ToWasm0(des, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.sim_signal_off(this.__wbg_ptr, ptr0, len0, off);
    }
    /**
     * Signals set while the game runs (placed.rs): what a traffic light at (x, y) would control, then its stop lines
     * and timing, or taken away
     * @param {number} x
     * @param {number} y
     * @param {number} reach
     * @returns {Float32Array}
     */
    signal_probe(x, y, reach) {
        const ret = wasm.sim_signal_probe(this.__wbg_ptr, x, y, reach);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint32Array} des
     * @param {Float32Array} stops
     * @param {Float32Array} timing
     */
    signal_set(des, stops, timing) {
        const ptr0 = passArray32ToWasm0(des, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(stops, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(timing, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.sim_signal_set(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
    }
    /**
     * after a step: the engine records for where the camera is, read at `sound_ptr` (SND_CAP x SND_REC floats)
     */
    sound() {
        wasm.sim_sound(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    sound_len() {
        const ret = wasm.sim_sound_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sound_ptr() {
        const ret = wasm.sim_sound_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The engines heard (sound.rs, src/sound/bus.ts): how many at most and how far (m); 0 none
     * @param {number} k
     * @param {number} reach
     */
    sound_set(k, reach) {
        wasm.sim_sound_set(this.__wbg_ptr, k, reach);
    }
    /**
     * The points in a box, or only those with no height yet (`new`): how many heights are wanted first, at `stand_x`, `stand_y`
     * (east, north), to be written into `stand_z`; then `stand_commit`
     * @param {boolean} _new
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {number}
     */
    stand_begin(_new, x0, y0, x1, y1) {
        const ret = wasm.sim_stand_begin(this.__wbg_ptr, _new, x0, y0, x1, y1);
        return ret >>> 0;
    }
    /**
     * they are written: how many more are wanted, in the same places (0: that was all)
     * @returns {number}
     */
    stand_commit() {
        const ret = wasm.sim_stand_commit(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    stand_x() {
        const ret = wasm.sim_stand_x(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    stand_y() {
        const ret = wasm.sim_stand_y(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    stand_z() {
        const ret = wasm.sim_stand_z(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} dt
     * @param {number} sig_t
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} vx
     * @param {number} vy
     * @param {number} fx
     * @param {number} fy
     * @param {number} fz
     * @param {number} cos_half
     * @param {number} agl
     * @param {number} night
     * @returns {number}
     */
    step(dt, sig_t, cx, cy, cz, vx, vy, fx, fy, fz, cos_half, agl, night) {
        const ret = wasm.sim_step(this.__wbg_ptr, dt, sig_t, cx, cy, cz, vx, vy, fx, fy, fz, cos_half, agl, night);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sx_ptr() {
        const ret = wasm.sim_sx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sy_ptr() {
        const ret = wasm.sim_sy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    sz_ptr() {
        const ret = wasm.sim_sz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The ground round those off the roads, for their shadows (tilt.rs): how many heights are wanted, at `tilt_x`, `tilt_y`
     * (east, north), to be written into `tilt_z`; then that they are
     * @returns {number}
     */
    tilt_begin() {
        const ret = wasm.sim_tilt_begin(this.__wbg_ptr);
        return ret >>> 0;
    }
    tilt_commit() {
        wasm.sim_tilt_commit(this.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    tilt_x() {
        const ret = wasm.sim_tilt_x(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    tilt_y() {
        const ret = wasm.sim_tilt_y(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    tilt_z() {
        const ret = wasm.sim_tilt_z(this.__wbg_ptr);
        return ret >>> 0;
    }
    touch_clear() {
        wasm.sim_touch_clear(this.__wbg_ptr);
    }
    /**
     * how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
     * @returns {number}
     */
    touch_n() {
        const ret = wasm.sim_touch_n(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    touch_sheet() {
        const ret = wasm.sim_touch_sheet(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * write what touches the ground within `r` of (x, z), world metres (z south), at most `cap` marks a list (0: nothing)
     * @param {number} x
     * @param {number} z
     * @param {number} r
     * @param {number} cap
     */
    touch_window(x, z, r, cap) {
        wasm.sim_touch_window(this.__wbg_ptr, x, z, r, cap);
    }
    /**
     * @returns {number}
     */
    vehicles() {
        const ret = wasm.sim_vehicles(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * How far over the ground someone standing at each point stands (graph.rs walk_raise: a raised sidewalk's top where
     * the point lies on the sidewalk of the road nearest it, else 0): x, y pairs in, a height each out. For placing a
     * stander from the page (the railway's flagman, src/rail/flagmen.ts: once a crossing, when he is made); a walk
     * over the edges round each point, not per frame
     * @param {Float32Array} xy
     * @returns {Float32Array}
     */
    walk_raise_at(xy) {
        const ptr0 = passArrayF32ToWasm0(xy, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.sim_walk_raise_at(this.__wbg_ptr, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * @returns {number}
     */
    wx_ptr() {
        const ret = wasm.sim_wx_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    wy_ptr() {
        const ret = wasm.sim_wy_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    wz_ptr() {
        const ret = wasm.sim_wz_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) Sim.prototype[Symbol.dispose] = Sim.prototype.free;
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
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
        "./accra_sim_bg.js": import0,
    };
}

const SimFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_sim_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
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
        module_or_path = new URL('accra_sim_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
