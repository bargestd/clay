/* tslint:disable */
/* eslint-disable */

export class Sim {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * The solid walls that can hide a vehicle (walls.rs), as what draws them comes and goes: a chunk's buildings
     * (src/gen/occluders.ts), about (`ox` east, `oy` north), or a model's uprights (wasm/accra-tops uprights.rs), by a key;
     * whatever had the key before is gone
     */
    add_buildings(key: number, ox: number, oy: number, rings: Int16Array): void;
    add_uprights(key: number, panels: Float32Array): void;
    /**
     * shots at a city point, heard `far` off: for a while whoever walks within that runs away from them
     * (`far` below nothing: no shot but the anti-theft alarm of the parked car there, for so many seconds: accra-phys health.rs)
     */
    alarm(x: number, y: number, far: number): void;
    birds(): number;
    board_asks(): number;
    /**
     * how many passengers there may be (Quality.passengers), and where they sit (accra-train boarding.rs `rider_places`)
     */
    board_places(most: number, d: Float32Array): void;
    /**
     * for the checks: each passenger's ped, what they are at, the station or train (below 0), their place in the city, their way, their place in the car
     */
    board_probe(): Float32Array;
    /**
     * the stations near, each as `plan` has it (accra-train boarding.rs), one after another. One that is where it was keeps its people
     */
    board_stations(d: Float32Array): void;
    /**
     * the sliding doors and gates somebody needs now, three numbers each: the station's key, which door (the gates after the sliding ones, below 0: -1 the first), where they stand (y); read and forgotten
     */
    board_told(): Float32Array;
    /**
     * the trains near, TRAIN_F numbers each: told before each step
     */
    board_trains(d: Float32Array): void;
    /**
     * A bridge as built (src/bridges/path.ts Stations: its height now, `z0` as it was made; its road's reach left and right): nobody walks
     * past the edge of one that has no footway (nofoot.rs). Once all are given, and after an edit of the street paths: how many places
     * that may be, whose ground the worker writes to `sides_z`, then `sides_commit`, which returns how many stretches it closed
     */
    bridge_side(x: Float64Array, y: Float64Array, z: Float64Array, z0: Float64Array, nx: Float64Array, ny: Float64Array, el: number, er: number): void;
    bx_ptr(): number;
    by_ptr(): number;
    bz_ptr(): number;
    /**
     * The far traffic (src/npc/flow.ts), asked after a step: -1 while the instance records stand; otherwise they
     * have been laid out again round the camera and this many end points await a height (east in `flow_qx`, north in
     * `flow_qy`; `flow_qz` NaN where the host is to write its terrain's height, a deck's own elsewhere; `flow_qh` = 1
     * where the ground as it was beside a cutting is meant). Then `flow_commit`.
     */
    flow_begin(): number;
    /**
     * the heights are written: finish the records (`flow_ptr`, REC floats each) and say how many there are
     */
    flow_commit(): number;
    /**
     * four floats about the last layout: its origin east and north (the records are relative to it), how far from
     * the camera it is complete (m; short of the radius only when the cap cut it), and the share of its wanted
     * vehicles the near tier's cap leaves it (the far tier is thinned by the same)
     */
    flow_info_ptr(): number;
    /**
     * floats the record buffer holds at most (the cap times REC)
     */
    flow_len(): number;
    flow_ptr(): number;
    flow_qh_ptr(): number;
    flow_qx_ptr(): number;
    flow_qy_ptr(): number;
    flow_qz_ptr(): number;
    /**
     * The ground right under those who go along a road (foot.rs): how many heights are wanted, at `foot_x`, `foot_y` (east,
     * north; `foot_high` 1: as it was beside a cutting), to be written into `foot_z`; then that they are
     */
    foot_begin(): number;
    foot_commit(): void;
    foot_high(): number;
    foot_x(): number;
    foot_y(): number;
    foot_z(): number;
    /**
     * a person back from the game, on their feet at a city point (east, north, height) facing `h` (three's yaw): from
     * there they walk back to where they were going (or stand there). `flags` 1: the load they carried on their head
     * fell off it in the game (wasm/accra-phys traffic.rs drop_loads): they go on without it. `flags` 2: killed in the
     * game (wasm/accra-phys injury.rs): gone from the street for good.
     */
    game_give_person(slot: number, key: number, x: number, y: number, z: number, h: number, flags: number): void;
    game_near_len(): number;
    /**
     * the near list (NEAR_LEN floats), written by each step while there are obstacles
     */
    game_near_ptr(): number;
    /**
     * where the game worker writes its obstacles (OB_LEN floats), before each step
     */
    game_obs_ptr(): number;
    /**
     * how many of them hold this step (0: none, the game is off)
     */
    game_set(n: number): void;
    /**
     * a person the game has knocked down: held, neither moved nor drawn, until it hands them back
     */
    game_take_person(slot: number, key: number): boolean;
    /**
     * a vehicle the game has taken (hit hard): it leaves the street for good. False if the slot holds another now
     */
    game_take_vehicle(slot: number, key: number): boolean;
    honks(): number;
    horns_len(): number;
    /**
     * the step's horns as the bus has them (sound.rs `horns`): SHOT numbers a sounding
     */
    horns_ptr(): number;
    kx_ptr(): number;
    ky_ptr(): number;
    kz_ptr(): number;
    /**
     * how often the network for decision `d` chose as the rules would have, and how many choices it made
     */
    mind_agree(d: number): Uint32Array;
    /**
     * asks to be let through posted, and drivers who stopped to let a queue through, since the start
     */
    mind_asks(): number;
    /**
     * deadlocks broken and decisions made since the start
     */
    mind_broken(): number;
    mind_decided(): number;
    mind_flashes(): number;
    /**
     * Set a trained network for decision `d` (NET_LEN weights) and whether it makes the decision; empty weights take it
     * away. Returns whether it was taken.
     */
    mind_net(d: number, w: Float32Array, on: boolean): boolean;
    mind_rec_n(): number;
    mind_rec_ptr(): number;
    /**
     * recording of decisions for training on or off; the ring (REC_CAP records of REC_W floats), how many were
     * written in all (the newest at (n - 1) % REC_CAP)
     */
    mind_record(on: boolean): void;
    mind_yield_asked(): number;
    mind_yields(): number;
    n_bird_spots(): number;
    n_parking(): number;
    n_points(): number;
    n_spots(): number;
    n_wander(): number;
    /**
     * `data`: traffic.bin after gunzip. `cfg`: vehicle cap, vehicle radius, people cap, people radius, bird cap,
     * detail, texture width, texture rows, people variants, dog cap, vehicle ceiling, people ceiling, parked-car cap,
     * the far traffic's radius and its cap of records (flow.rs; absent or 0 = none).
     * `models`: length and width per vehicle model. `clips`: row, frames, stride per clip. `variants`: woman (0 / 1),
     * walk clip, what it wears (ped.rs VK_*), its closed shoe (0 trainer, 1 leather, 2 flat), its stride against the
     * rig's and its skeleton's first clip row, per people variant (VT numbers each: src/npc/assets.ts VTAB).
     */
    constructor(data: Uint8Array, cfg: Float32Array, models: Float32Array, clips: Float32Array, variants: Float32Array, seed: number);
    /**
     * false when the data was not a lane graph this build reads
     */
    ok(): boolean;
    out_len(): number;
    /**
     * the snapshot: a float texture's worth of instance records, its first row the header (src/npc/layout.ts)
     */
    out_ptr(): number;
    /**
     * the cars placed in the project (REC floats each), all of them
     */
    own_cars(d: Float32Array): void;
    /**
     * how the project's roads fill: vehicles a kilometre of lane, each role's share. The street is emptied and filled again
     */
    own_traffic(per_km: number, mix: Float32Array): void;
    /**
     * Lay the street paths' edits over the city's lane graph (edits.rs `edits_apply`; an empty list takes them all
     * off). Every vehicle and person starts afresh: the sections they were on may be gone or elsewhere. Returns per
     * record what it found or made (-1: nothing). An edit's work, not a step's.
     */
    paths_edit(d: Float32Array): Float32Array;
    /**
     * how many of the last paths_near answer's ground heights were kept from before (the rest the worker gave)
     */
    paths_hits(): number;
    /**
     * Keep the answer paths_near gave, its heights given (sim.worker.ts), for paths_lines to draw from, and the ground's
     * heights the worker gave for the answers after.
     */
    paths_keep(d: Float32Array): void;
    /**
     * The street paths' lines for the editor, made from the answer kept (pathlines.rs): the layers in `layers`, the rows
     * in `sel` picked, `mode` 0 every line and what can be picked, 1 every line, 2 the stop lines alone (their lights as
     * they are now). Editor only: nothing a step.
     */
    paths_lines(sel: Float32Array, layers: number, mode: number): Float32Array;
    /**
     * The street paths round (x, y) within `r` m for the editor to draw and pick (edits.rs `paths_near`), at most
     * `max_edges` sections, nearest first; then, per stop line in that list's order, what its light shows now (0 red,
     * 1 amber, 2 green) after a count; then the lanes, turns, walking bands and crossings of the layers in `mask`
     * (pathgeom.rs). Editor only: nothing a step.
     */
    paths_near(x: number, y: number, r: number, max_edges: number, mask: number): Float32Array;
    people(): number;
    /**
     * Height profiles of the roads coming into use: lay out up to `max` sample points (east in `qx`, north in `qy`;
     * `qz` NaN where the host is to write its terrain's height, a deck's own height elsewhere; `qh` = 1 where the
     * ground as it was beside a cutting is meant), and, once they are written, keep them
     */
    profile_begin(max: number): number;
    profile_commit(): void;
    qh_ptr(): number;
    qx_ptr(): number;
    qy_ptr(): number;
    qz_ptr(): number;
    /**
     * The level crossings as the street sees them, for checks (scratchpad tools; a page posts 'railProbe' to the sim
     * worker): five numbers a crossing in set_fine's order: its shut flag (0 open, 1 shut, 2 the train near), then of
     * the vehicles whose middle is over its track (the strip and a metre): how many, how many standing (under
     * 0.5 m/s), how many okadas, and how many of them moving faster than 2 m/s. A walk over every vehicle: not per frame
     */
    rail_probe(): Float32Array;
    /**
     * the level crossings shut for a train, a byte each in set_fine's order (src/rail/timetable.ts shutAt): the
     * street's vehicles stop short of them and its walkers wait at their track
     */
    rail_shut(b: Uint8Array): void;
    /**
     * the ground under the roads in a box changed: their profiles are asked for again (Graph::refresh_box), those
     * beyond where a vehicle or a walker can be (step_vehicles' and step_peds' reach round the camera, its run ahead
     * and 60 m) given up until next used
     */
    refresh_box(x0: number, y0: number, x1: number, y1: number): number;
    remove_walls(key: number): void;
    /**
     * a line about the traffic's state, for the checks: mean speed, how many stand still and why
     */
    report(): string;
    rides_n(): number;
    /**
     * the heights are in (or in again): the ones for hire stand on them
     */
    rides_ready(): void;
    rides_x_ptr(): number;
    rides_y_ptr(): number;
    rides_z_ptr(): number;
    /**
     * The clips as the picture has them (accra-clips module.rs): `table` six numbers a clip (its first row, its frames at 30
     * a second, the metres a loop carries the body, its rows, its flags, the legs that go with it), `seats` the poses of legs
     * and each body's hip joints' height at rest, `rows` those of one body, its legs' among them. The clocks here go on in
     * frames; only what is written for the picture is in rows
     */
    set_clips(table: Float32Array, seats: Float32Array, rows: number): void;
    /**
     * Before the first `set_view` (cull.rs): each vehicle model's height (m), for the ball round it, and whether the
     * vehicles' flattened shadows are drawn at all (Quality.lifeShadows 1 and up): their lists are written then
     */
    set_cull(heights: Float32Array, casts: boolean): void;
    /**
     * the level crossings' boxes (west, south, east, north each: src/rail/crossings.ts): the roads through them take
     * their heights every metre (graph.rs PSTEP_FINE)
     */
    set_fine(b: Float32Array): void;
    /**
     * Advance by `dt` seconds of game time (whole steps, at most three) and write the snapshot. `sig_t` is the
     * signals' clock. The camera: position (east, north, height), velocity, view direction (east, north, up), the
     * cosine of the view cone's half angle, height above ground, night (0 / 1).
     * How common each hairstyle is from now on (people dressed after this): a man's eight then a woman's, as relative
     * weights (the editor's hair library). Fewer than sixteen, or none above zero for a sex: that sex's as built.
     */
    set_hair_weights(w: Float32Array): void;
    /**
     * How many vehicles' lamps light the street at night at most, how many show their beams in the air, and how far off (m;
     * lamps.rs): they stand at the end of each snapshot (out.rs H_LAMPS). 0 at most: none looked for
     */
    set_lamps(most: number, beams: number, reach: number): void;
    /**
     * Which way the head goes in each motion of those who sit (accra-clips look.rs `all`), after `set_clips`: without it
     * nobody at a table looks up at anybody
     */
    set_looks(v: Float32Array): void;
    /**
     * How often each vehicle model is the one a taxi is, from now on: a weight per model slot (0: never a taxi; the
     * editor's vehicles' viewer, src/npc/carEdits.ts). None above zero: a taxi a sedan or a hatchback, as built.
     */
    set_model_taxi(w: Float32Array): void;
    /**
     * How common each vehicle model is among its role's from now on (vehicles that appear after this): a weight per
     * model slot (the editor's vehicles' viewer; src/npc/carEdits.ts). Fewer than N_MODEL: the rest as they are.
     */
    set_model_weights(w: Float32Array): void;
    /**
     * How many people have the full model, the near one and the full hair from now on (Cfg::full_n, near_n, hair_full),
     * for a comparison in one page (tools/trade/stands/busytest.mjs) and for a preset turned while playing.
     */
    set_near_limits(full: number, near: number, hair: number): void;
    /**
     * A clothing palette (ped.rs P_*) from now on: its colours as 0xRRGGBB numbers (exact in a float). None: as built.
     */
    set_palette(k: number, colours: Float32Array): void;
    /**
     * Where porters with sacks and yams go besides the markets: circles of east, north, radius (the stations and lorry
     * parks; at most 64)
     */
    set_porters(d: Float32Array): void;
    /**
     * The rides (src/workers/sim.worker.ts, from beach-rides.json): `model` the quad's slot, `most` how many ridden at
     * once (the preset's). `d`: how many tracks, then each: riders wanted, slowest and fastest (m/s), 1 where the line
     * closes on itself (0: there and back), how far apart the two ways run (m), how many points, and those (x, y);
     * then how many quads for hire, each x, y, the way it faces (degrees clockwise from north), its paint (0xRRGGBB, below 0:
     * one of the usual). The heights are the host's to give after (rides_x/y/z), then rides_ready.
     */
    set_rides(d: Float32Array, model: number, most: number): void;
    /**
     * the room beside the roads (pipeline walkroom.py -> walkroom.bin, after gunzip): walkers keep off the roofs and
     * walls beside them, and a vehicle going round something in its lane keeps off them too. False when it was made
     * from another lane graph (then everything beside the roads counts as open, as before)
     */
    set_room(d: Uint8Array): boolean;
    /**
     * how high the sea stands (m over the mean sea; it moves with the tide, src/sea/live.ts): the people on the beaches keep out of the deep
     */
    set_sea(level: number): void;
    /**
     * Adam's slots from now on (src/npc/outfits.ts): `ver` the table's version (given back with the slots' wearers:
     * out.rs H_WEAR), then for each slot ped::SLOT_F numbers (ped.rs Slot::from). The variants become the slots: their
     * sex, walk, stride, skeleton and shoe are the slot's body's and outfit's. A slot not live dresses no one new; the
     * people in it keep it until they go.
     */
    set_slots(ver: number, t: Float32Array): void;
    /**
     * The stands near the player, the nearest first, STAND_F numbers each (at most MAX_STAND, the rest left out): their sellers and
     * customers stand where each says from now on, and traffic.bin's stall and kiosk spots are left empty. Call it
     * when the set round the player changes and when the editor moves or deletes one: the people of a stand that is
     * still where it was stay as they are, those of one moved or gone go with it. Returns how many stands it keeps.
     */
    set_stands(d: Float32Array): number;
    /**
     * The view the next steps' snapshots are for (cull.rs): `mode` 0 as before (`step`'s cone), 1 the vehicles ordered by
     * when the camera could come to see them, 2 and those behind walls after them; the camera's quaternion (three's axes),
     * the tangents of its half angles across and up, how far off its near plane is (m), its speed (m/s), and the sun as the
     * shaders have it
     */
    set_view(mode: number, qx: number, qy: number, qz: number, qw: number, tan_x: number, tan_y: number, near: number, speed: number, sx: number, sy: number, sz: number): void;
    /**
     * What the people dressed from now on wear: how common each outfit is (relative weights in ped.rs OUTFITS' order;
     * none or empty: as built), the share of the grown people who are men (below 0: as built), and the share of the
     * people at a beach in the beach's own clothes.
     */
    set_wardrobe(weights: Float32Array, men: number, beach: number): void;
    sides_begin(): number;
    sides_commit(): number;
    sides_x(): number;
    sides_y(): number;
    sides_z(): number;
    /**
     * the city's signals' timing as the game's lights show it (false: the lane graph's signals are not signals.json's)
     */
    signal_city(timing: Float32Array, amber: number, all_red: number): boolean;
    signal_clear(des: Uint32Array): void;
    signal_off(des: Uint32Array, off: boolean): void;
    /**
     * Signals set while the game runs (placed.rs): what a traffic light at (x, y) would control, then its stop lines
     * and timing, or taken away
     */
    signal_probe(x: number, y: number, reach: number): Float32Array;
    signal_set(des: Uint32Array, stops: Float32Array, timing: Float32Array): void;
    /**
     * after a step: the engine records for where the camera is, read at `sound_ptr` (SND_CAP x SND_REC floats)
     */
    sound(): void;
    sound_len(): number;
    sound_ptr(): number;
    /**
     * The engines heard (sound.rs, src/sound/bus.ts): how many at most and how far (m); 0 none
     */
    sound_set(k: number, reach: number): void;
    /**
     * The points in a box, or only those with no height yet (`new`): how many heights are wanted first, at `stand_x`, `stand_y`
     * (east, north), to be written into `stand_z`; then `stand_commit`
     */
    stand_begin(_new: boolean, x0: number, y0: number, x1: number, y1: number): number;
    /**
     * they are written: how many more are wanted, in the same places (0: that was all)
     */
    stand_commit(): number;
    stand_x(): number;
    stand_y(): number;
    stand_z(): number;
    step(dt: number, sig_t: number, cx: number, cy: number, cz: number, vx: number, vy: number, fx: number, fy: number, fz: number, cos_half: number, agl: number, night: number): number;
    sx_ptr(): number;
    sy_ptr(): number;
    sz_ptr(): number;
    /**
     * The ground round those off the roads, for their shadows (tilt.rs): how many heights are wanted, at `tilt_x`, `tilt_y`
     * (east, north), to be written into `tilt_z`; then that they are
     */
    tilt_begin(): number;
    tilt_commit(): void;
    tilt_x(): number;
    tilt_y(): number;
    tilt_z(): number;
    touch_clear(): void;
    /**
     * how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
     */
    touch_n(): number;
    touch_sheet(): number;
    /**
     * write what touches the ground within `r` of (x, z), world metres (z south), at most `cap` marks a list (0: nothing)
     */
    touch_window(x: number, z: number, r: number, cap: number): void;
    vehicles(): number;
    /**
     * How far over the ground someone standing at each point stands (graph.rs walk_raise: a raised sidewalk's top where
     * the point lies on the sidewalk of the road nearest it, else 0): x, y pairs in, a height each out. For placing a
     * stander from the page (the railway's flagman, src/rail/flagmen.ts: once a crossing, when he is made); a walk
     * over the edges round each point, not per frame
     */
    walk_raise_at(xy: Float32Array): Float32Array;
    wx_ptr(): number;
    wy_ptr(): number;
    wz_ptr(): number;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_sim_free: (a: number, b: number) => void;
    readonly sim_add_buildings: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly sim_add_uprights: (a: number, b: number, c: number, d: number) => void;
    readonly sim_alarm: (a: number, b: number, c: number, d: number) => void;
    readonly sim_birds: (a: number) => number;
    readonly sim_board_asks: (a: number) => number;
    readonly sim_board_places: (a: number, b: number, c: number, d: number) => void;
    readonly sim_board_probe: (a: number) => [number, number];
    readonly sim_board_stations: (a: number, b: number, c: number) => void;
    readonly sim_board_told: (a: number) => [number, number];
    readonly sim_board_trains: (a: number, b: number, c: number) => void;
    readonly sim_bridge_side: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => void;
    readonly sim_bx_ptr: (a: number) => number;
    readonly sim_by_ptr: (a: number) => number;
    readonly sim_bz_ptr: (a: number) => number;
    readonly sim_flow_begin: (a: number) => number;
    readonly sim_flow_commit: (a: number) => number;
    readonly sim_flow_info_ptr: (a: number) => number;
    readonly sim_flow_len: (a: number) => number;
    readonly sim_flow_ptr: (a: number) => number;
    readonly sim_flow_qh_ptr: (a: number) => number;
    readonly sim_flow_qx_ptr: (a: number) => number;
    readonly sim_flow_qy_ptr: (a: number) => number;
    readonly sim_flow_qz_ptr: (a: number) => number;
    readonly sim_foot_begin: (a: number) => number;
    readonly sim_foot_commit: (a: number) => void;
    readonly sim_foot_high: (a: number) => number;
    readonly sim_foot_x: (a: number) => number;
    readonly sim_foot_y: (a: number) => number;
    readonly sim_foot_z: (a: number) => number;
    readonly sim_game_give_person: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly sim_game_near_len: (a: number) => number;
    readonly sim_game_near_ptr: (a: number) => number;
    readonly sim_game_obs_ptr: (a: number) => number;
    readonly sim_game_set: (a: number, b: number) => void;
    readonly sim_game_take_person: (a: number, b: number, c: number) => number;
    readonly sim_game_take_vehicle: (a: number, b: number, c: number) => number;
    readonly sim_honks: (a: number) => number;
    readonly sim_horns_len: (a: number) => number;
    readonly sim_horns_ptr: (a: number) => number;
    readonly sim_kx_ptr: (a: number) => number;
    readonly sim_ky_ptr: (a: number) => number;
    readonly sim_kz_ptr: (a: number) => number;
    readonly sim_mind_agree: (a: number, b: number) => [number, number];
    readonly sim_mind_asks: (a: number) => number;
    readonly sim_mind_broken: (a: number) => number;
    readonly sim_mind_decided: (a: number) => number;
    readonly sim_mind_flashes: (a: number) => number;
    readonly sim_mind_net: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly sim_mind_rec_n: (a: number) => number;
    readonly sim_mind_rec_ptr: (a: number) => number;
    readonly sim_mind_record: (a: number, b: number) => void;
    readonly sim_mind_yield_asked: (a: number) => number;
    readonly sim_mind_yields: (a: number) => number;
    readonly sim_n_bird_spots: (a: number) => number;
    readonly sim_n_parking: (a: number) => number;
    readonly sim_n_points: (a: number) => number;
    readonly sim_n_spots: (a: number) => number;
    readonly sim_n_wander: (a: number) => number;
    readonly sim_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => number;
    readonly sim_ok: (a: number) => number;
    readonly sim_out_len: (a: number) => number;
    readonly sim_out_ptr: (a: number) => number;
    readonly sim_own_cars: (a: number, b: number, c: number) => void;
    readonly sim_own_traffic: (a: number, b: number, c: number, d: number) => void;
    readonly sim_paths_edit: (a: number, b: number, c: number) => [number, number];
    readonly sim_paths_hits: (a: number) => number;
    readonly sim_paths_keep: (a: number, b: number, c: number) => void;
    readonly sim_paths_lines: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly sim_paths_near: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly sim_people: (a: number) => number;
    readonly sim_profile_begin: (a: number, b: number) => number;
    readonly sim_profile_commit: (a: number) => void;
    readonly sim_qh_ptr: (a: number) => number;
    readonly sim_qx_ptr: (a: number) => number;
    readonly sim_qy_ptr: (a: number) => number;
    readonly sim_qz_ptr: (a: number) => number;
    readonly sim_rail_probe: (a: number) => [number, number];
    readonly sim_rail_shut: (a: number, b: number, c: number) => void;
    readonly sim_refresh_box: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly sim_remove_walls: (a: number, b: number) => void;
    readonly sim_report: (a: number) => [number, number];
    readonly sim_rides_n: (a: number) => number;
    readonly sim_rides_ready: (a: number) => void;
    readonly sim_rides_x_ptr: (a: number) => number;
    readonly sim_rides_y_ptr: (a: number) => number;
    readonly sim_rides_z_ptr: (a: number) => number;
    readonly sim_set_clips: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly sim_set_cull: (a: number, b: number, c: number, d: number) => void;
    readonly sim_set_fine: (a: number, b: number, c: number) => void;
    readonly sim_set_hair_weights: (a: number, b: number, c: number) => void;
    readonly sim_set_lamps: (a: number, b: number, c: number, d: number) => void;
    readonly sim_set_looks: (a: number, b: number, c: number) => void;
    readonly sim_set_model_taxi: (a: number, b: number, c: number) => void;
    readonly sim_set_model_weights: (a: number, b: number, c: number) => void;
    readonly sim_set_near_limits: (a: number, b: number, c: number, d: number) => void;
    readonly sim_set_palette: (a: number, b: number, c: number, d: number) => void;
    readonly sim_set_porters: (a: number, b: number, c: number) => void;
    readonly sim_set_rides: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly sim_set_room: (a: number, b: number, c: number) => number;
    readonly sim_set_sea: (a: number, b: number) => void;
    readonly sim_set_slots: (a: number, b: number, c: number, d: number) => void;
    readonly sim_set_stands: (a: number, b: number, c: number) => number;
    readonly sim_set_view: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly sim_set_wardrobe: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly sim_sides_begin: (a: number) => number;
    readonly sim_sides_commit: (a: number) => number;
    readonly sim_sides_x: (a: number) => number;
    readonly sim_sides_y: (a: number) => number;
    readonly sim_sides_z: (a: number) => number;
    readonly sim_signal_city: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly sim_signal_clear: (a: number, b: number, c: number) => void;
    readonly sim_signal_off: (a: number, b: number, c: number, d: number) => void;
    readonly sim_signal_probe: (a: number, b: number, c: number, d: number) => [number, number];
    readonly sim_signal_set: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly sim_sound: (a: number) => void;
    readonly sim_sound_len: (a: number) => number;
    readonly sim_sound_ptr: (a: number) => number;
    readonly sim_sound_set: (a: number, b: number, c: number) => void;
    readonly sim_stand_begin: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly sim_stand_commit: (a: number) => number;
    readonly sim_stand_x: (a: number) => number;
    readonly sim_stand_y: (a: number) => number;
    readonly sim_stand_z: (a: number) => number;
    readonly sim_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly sim_sx_ptr: (a: number) => number;
    readonly sim_sy_ptr: (a: number) => number;
    readonly sim_sz_ptr: (a: number) => number;
    readonly sim_tilt_begin: (a: number) => number;
    readonly sim_tilt_commit: (a: number) => void;
    readonly sim_tilt_x: (a: number) => number;
    readonly sim_tilt_y: (a: number) => number;
    readonly sim_tilt_z: (a: number) => number;
    readonly sim_touch_clear: (a: number) => void;
    readonly sim_touch_n: (a: number) => number;
    readonly sim_touch_sheet: (a: number) => number;
    readonly sim_touch_window: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly sim_vehicles: (a: number) => number;
    readonly sim_walk_raise_at: (a: number, b: number, c: number) => [number, number];
    readonly sim_wx_ptr: (a: number) => number;
    readonly sim_wy_ptr: (a: number) => number;
    readonly sim_wz_ptr: (a: number) => number;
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
