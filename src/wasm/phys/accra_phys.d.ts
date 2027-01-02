/* tslint:disable */
/* eslint-disable */

export class Areas {
    free(): void;
    [Symbol.dispose](): void;
    count(): number;
    /**
     * who came in and who went out since the last look: how many answers, SAY floats each at `said_ptr`
     */
    look(g: Game): number;
    constructor();
    said_ptr(): number;
    /**
     * All of them anew (accra-areas Areas::set). Who is in one now is noticed again.
     */
    set(d: Float64Array): void;
}

export class Game {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Where somebody taken to a city point (three.js x, z) is put down: the point in scratch 0 .. 2, the way they face (clockwise from north) in 3; false: nowhere.
     * On foot: the very point, where that is open ground or water; where something is built on it, or it is a building's or a station's own middle (`named`: a sign of the
     * map), the edge of its road, facing it; with no road near, the nearest open ground. `driving`: the kerb-side lane of the nearest road, and nowhere else.
     */
    arrive(x: number, z: number, heading: number, named: boolean, driving: boolean): boolean;
    /**
     * The walls near a blast (EV_BLAST's place, three.js's axes; its strength), for the soot on them (src/game/blaze.ts): eight times how far the nearest is (-1: none within 5.5 m times the
     * cube root of the strength) and the way out of it (x, z), way i an eighth of a turn on from east towards south, from 0.9 m over the blast. Only what stands and stays: buildings, walls,
     * barriers; no ground, no vehicle, nobody, no pole or tree. Eight rays, asked for once a blast
     */
    blast_walls(x: number, y: number, z: number, strength: number): Float32Array;
    /**
     * the areas that set the camera, all anew: as Areas::set has them, and clay-camera VIEW numbers each (three.js)
     */
    camera_areas(areas: Float64Array, views: Float64Array): void;
    /**
     * where the page's camera is (a city point), in scratch 0 .. 2
     */
    camera_eye(): void;
    /**
     * the way the camera looks (the game's while it follows the player, else the free one's), in scratch 0 .. 2
     */
    camera_forward(): void;
    /**
     * where the free camera looks, on the collision world (in scratch 0 .. 2, the surface's normal in 3 .. 5)
     */
    camera_hit(): boolean;
    /**
     * how full of water a car is (0 .. 1), for the test page and the checks
     */
    car_water(slot: number): number;
    /**
     * person `slot` made to do one of the kit's: 0 crouch, 1 stand up, 2 squat, 3 jump (or go over what is ahead), 4 dive
     */
    char_do(slot: number, what: number): boolean;
    /**
     * what person `slot` is doing of the kit's (character/traverse.rs state), with in scratch 0 the clip, 1 its frame (a
     * climber's height), 2 how they walk, 3 .. 6 what the last jump press found ahead (how far, how high, how deep, the
     * ground past it; -1 nothing), 7 .. 12 where their wrists rest in their own skeleton (left, right: what the page hangs
     * a stick or a frame from)
     */
    char_doing(slot: number): number;
    char_down(slot: number): boolean;
    char_fall(slot: number): boolean;
    /**
     * Person `slot` plays clip `clip` (the game's clips: clips.json's, then clips.game.json's) for `secs` (0: once, its
     * own length), turning to face a city point (x, y, z) when `aim`; `queue`: after the one it plays. False when there
     * is no such person, or they are down.
     */
    char_gesture(slot: number, clip: number, secs: number, x: number, y: number, z: number, aim: boolean, queue: boolean): boolean;
    char_gesturing(slot: number): boolean;
    /**
     * What person `slot`'s body is doing (character.rs mode: 0 on its feet ... 7 at the wheel; -1 nobody there), with
     * in scratch 0 .. 2 its hips (city x, y, z), 3 the hips' height over the ground, 4 their speed (m/s), 5 seconds in
     * this, 6 the gesture it plays (its clip, -1 none), 7 the vehicle that knocked it down (-1 none)
     */
    char_info(slot: number): number;
    /**
     * knocks a person over: an impulse at the chest (N s) and a velocity for the whole body (m/s); a person in a
     * vehicle is thrown out of it first, from where they sat
     */
    char_knock(slot: number, ix: number, iy: number, iz: number, vx: number, vy: number, vz: number): void;
    /**
     * its feet (or, down, under its hips), in scratch 0 .. 2
     */
    char_pos(slot: number): boolean;
    /**
     * person `slot` shows clip `id` of the kit where they stand, from `frame` at `rate` (0: held there); -1: no more
     */
    char_show(slot: number, id: number, frame: number, rate: number): boolean;
    /**
     * A person of `variant` (skeleton `skel`) on its feet at a city point (three.js x, y, z), facing `heading`
     * (clockwise from north, rad). Returns its slot, or -1.
     */
    char_spawn(variant: number, skel: number, x: number, y: number, z: number, heading: number): number;
    /**
     * person `slot` walks on their own at `speed` (m/s) the way `heading` (clockwise from north, rad); 0 stands. Not
     * the player.
     */
    char_stroll(slot: number, heading: number, speed: number): boolean;
    /**
     * how person `slot` walks: 0 as everyone, 1 old and slow, 2 a shuffle, 3 with a stick, 4 with a walking frame
     */
    char_style(slot: number, style: number): boolean;
    char_valid(slot: number): boolean;
    chunk_begin(key: number, cx: number, cy: number, fresh: boolean): void;
    /**
     * the ground part's heightfield triangles over open drains taken out (statics.rs cut)
     */
    chunk_cut(cells: Uint32Array): void;
    chunk_end(): void;
    chunk_has(key: number): boolean;
    chunk_heightfield(nx: number, nz: number, cell: number, e0: number, n0: number, h: Float32Array): void;
    /**
     * the chunk keys held
     */
    chunk_keys(): Uint32Array;
    chunk_mesh(kind: number, v: Float32Array, idx: Uint32Array): void;
    chunk_prims(r: Float32Array): void;
    chunk_remove(key: number): void;
    chunk_roads(r: Float32Array): void;
    /**
     * a compound walls mesh with each triangle's wall material (src/gen/walls.ts WALL_MAT; 255 a gate): blows into it
     * crack, hole or break through the wall by its material (wall_hit)
     */
    chunk_walls(v: Float32Array, idx: Uint32Array, mats: Uint8Array): void;
    /**
     * a chunk part's walls taken out, the rest of it kept (then chunk_begin(key, .., false), chunk_walls, chunk_end put
     * them back as they are now: a crash's fracture, src/destruct/pieces.ts)
     */
    chunk_walls_clear(key: number): void;
    /**
     * Person `person` (a slot; the player's alone for now) gets into `craft` (a slot) at `seat` (-1: the first free), from where their hips are
     * drawn now: from the sand, a craft alongside, or `from_water` hanging on her side (slower, over the place they hold). Turned over, she is turned
     * back first. False when they cannot
     */
    craft_board(person: number, craft: number, seat: number, from_water: boolean): boolean;
    /**
     * what the player does with a craft: 0 nothing, 1 walks to her, 2 gets in, 3 at the helm, 4 on her deck, 5 gets out, 6 walks along her to her helm
     */
    craft_doing(): number;
    /**
     * The nearest craft within `within` m of person `who` (their hips): its slot, or -1. For who swims: the placed ones are looked at too
     */
    craft_near(who: number, within: number): number;
    /**
     * One put there by the page with the ground at y (a test page's, a graph's), on the water over it or on the sand, the one put before gone; `board`: the
     * player put with it, at its helm. Its slot, or -1
     */
    craft_put(kind: number, design: number, x: number, y: number, z: number, heading: number, board: boolean): number;
    /**
     * a seat of `craft` (a slot) nobody has: the one who steers' first; -1 none
     */
    craft_seat_free(craft: number): number;
    /**
     * A craft of `kind` (accra_sea craft_table) and `design` at a city point (three.js x, y, z), heading clockwise from north (rad), with `water`
     * m3 in her. Her slot, or -1: a wreck, or no slot free (the farthest one nobody is in gives hers up first)
     */
    craft_spawn(kind: number, design: number, x: number, y: number, z: number, heading: number, water: number): number;
    /**
     * what of each vertex is broken (damage.rs BROKE_*), a byte a vertex, after deform
     */
    def_broken_ptr(): number;
    def_nrm_ptr(): number;
    def_pos_ptr(): number;
    /**
     * Works the vehicle in `slot`'s dents into its model: the floats written (def_pos_ptr, def_nrm_ptr), 0 if it has no
     * model's vertices yet or nothing new.
     */
    deform(slot: number): number;
    /**
     * Drops a box (0) or a ball (1) at a city point (three.js x, y, z).
     */
    drop_at(kind: number, x: number, y: number, z: number): void;
    /**
     * the player gets in at the wheel of `slot` (on foot and standing; or with no person, straight in): walking to
     * its door, opening it, getting in and shutting it (board.rs), or seated at once (`now`: a test's or a dev key's;
     * a motorbike's, or a vehicle with no seat, always). True when it began.
     */
    enter_vehicle(slot: number, now: boolean): boolean;
    /**
     * 0 nothing, 1 on the way, 2 going down onto an edge or up from it, 3 sitting on it
     */
    errand_doing(): number;
    /**
     * The player taken through a tree of points (four numbers each: three.js x, how high, z, the one before it or -1) to point `to`, there to do `act` (STAND .. FISH), facing `heading` (as a
     * person's: about up from +z); `kind`: which kind of craft (craft_table.rs; -1: any). False: they are not on their feet, or there is no way
     */
    errand_go(nodes: Float64Array, to: number, act: number, heading: number, kind: number): boolean;
    /**
     * the events have been read
     */
    ev_clear(): void;
    /**
     * floats of events since they were last cleared (EV_REC each): the step's, and what the graphs' calls did before it
     */
    ev_len(): number;
    ev_ptr(): number;
    /**
     * the player gets out of what it drives, beside the driver's door (on the left: they drive on the right): braking to
     * a stop, opening the door, stepping out and shutting it (board.rs), or out at once (`now`)
     */
    exit_vehicle(now: boolean): boolean;
    /**
     * the floor just under a place (three.js x, y, z): within `down` m of it, from half a metre over it, so a floor
     * under a roof is found where `ground` finds the roof; NaN where there is none
     */
    floor_under(x: number, y: number, z: number, down: number): number;
    /**
     * The pieces a crash broke off a wall or a jersey unit, loose (their shapes made by the walls job, thrown by the page:
     * src/destruct/pieces.ts). Each record: its variant (DEBRIS: how the page draws it), mass (kg), middle (city east,
     * north, up), velocity and spin (three.js axes), its parts' count, then per part its corners' count and corners
     * (three.js axes from its middle): one body of convex hulls. They lie a while and go, as the debris do.
     */
    fracture(r: Float32Array): void;
    /**
     * A crash's small pieces as boxes (as `debris` throws them): each record its variant (DEBRIS 0 concrete, 1
     * sandcrete, 2 precast), mass, middle (city east, north, up), velocity and spin (three.js axes), half sizes, its turn
     * about up (radians)
     */
    fracture_boxes(r: Float32Array): void;
    /**
     * the ground's height under a city point (three.js x, z), NaN where no collision is loaded
     */
    ground(x: number, z: number): number;
    /**
     * (checks) where a person's 18 joints are drawn (physics, x y z each), then where what is held is (its place, and its x and its y), and the fists
     */
    hands_joints(slot: number): Float32Array;
    /**
     * person `slot` takes against the player (a test's sparring partner)
     */
    hands_rile(slot: number): void;
    /**
     * (checks) what is held, how far out, aiming, rounds; then each person's hurt and mood (0 calm, 1 fights, 2 runs)
     */
    hands_state(): Float32Array;
    /**
     * what is to be in the player's hands (0 nothing, 1 the phone, 2 wood, 3 a baton, 4 a handgun, 5 a rifle), and for the phone how: 0 looked at, 1 held, 2 at
     * the ear, and in which hand (0 the right, 1 the left, 2 both)
     */
    hands_take(item: number, mode: number, side: number): void;
    has_mesh(model: number): boolean;
    input_ptr(): number;
    /**
     * the vehicle nearest the player (or, with no player, the camera's focus) within `radius` metres of its edge: one
     * of the game's, or a street car standing nearer, which becomes the game's for it (traffic.rs)
     */
    nearest_vehicle(radius: number): number;
    constructor();
    out_len(): number;
    out_ptr(): number;
    /**
     * The person nearest `slot` within `radius` (m) in front of them, on their feet: one of the game's, or one of the
     * street's, whom the game takes (handed back once they have stood a while). -1: nobody.
     */
    person_near(slot: number, radius: number): number;
    /**
     * A boulder at a city point (three.js x, z), `y` the water's level there: solid at once, in place of the last one. What to draw comes back:
     * its corners about (x, y - FOOT, z), a face's three after one another, six numbers each: where it is, and which way its face looks there
     * (round, not a facet at a time)
     */
    pg_boulder(x: number, y: number, z: number, half: number, high: number, lump: number): Float32Array;
    /**
     * person `slot` bumped as if the player had walked into them at `speed` (m/s): the event the graphs answer
     */
    pg_bump(slot: number, speed: number): boolean;
    /**
     * Everything of the game's gone but the player (and, `keep_vehicle`, what they drive): its vehicles, its people,
     * what lies loose, the walls
     */
    pg_clear(keep_vehicle: boolean): void;
    /**
     * (a check) how far each ankle and wrist is from where it is put (left foot, right, left hand, right; m) in scratch 0 .. 3
     */
    pg_craft_gap(): boolean;
    /**
     * A ladder to climb (the moves kit's): its foot at a city point (three.js x, y, z), climbed facing `heading` (clockwise
     * from north, rad), leaning `lean` from upright (rad), its top `h` over its foot
     */
    pg_ladder(x: number, y: number, z: number, heading: number, lean: number, h: number): void;
    /**
     * the moves kit's ladders gone
     */
    pg_ladders_clear(): void;
    /**
     * Vehicle `slot` set going at `speed` (m/s) the way it faces; `hold`: an autopilot holds that speed and way until
     * its first hard contact, after which it brakes (`brake_after`) or rolls on. False when there is no such vehicle.
     */
    pg_launch(slot: number, speed: number, hold: boolean, brake_after: boolean): boolean;
    /**
     * (a check) on a bicycle: how far each ankle and wrist is from where ride.rs put it (left foot, right, left hand,
     * right; m) in scratch 0 .. 3, the bike's lean (rad) and its cranks' angle in 4 and 5; false when not on one
     */
    pg_ride_gap(): boolean;
    /**
     * person `slot`, down, falling from now on: no balance to stand it out (a test's limp drop)
     * (a check) the player at the wheel of what they drive: how far each hand (left, right) is from where it holds the
     * model's steering wheel turned as it is now, in scratch 0 .. 1 (m); false where there is no wheel or nobody at it
     */
    pg_rim_gap(): boolean;
    /**
     * `n` more of vehicle `slot`'s model stood to its right as it stands, `gap` metres between their sides (a row for an explosion to go along)
     */
    pg_row(slot: number, n: number, gap: number): void;
    /**
     * a fixed wall for a test: its middle at a city point (three.js x, y, z), half extents (along its length, up,
     * across), turned `heading` (clockwise from north, rad)
     */
    pg_wall(x: number, y: number, z: number, hx: number, hy: number, hz: number, heading: number): void;
    player(): number;
    player_char(): number;
    /**
     * the player on foot at a city point, facing `heading` (clockwise from north); any person it was before goes
     */
    player_spawn(x: number, y: number, z: number, heading: number): number;
    /**
     * the player takes the wheel of `slot` (-1: gets out of whatever it drives)
     */
    possess(slot: number): void;
    possessed(): number;
    /**
     * The nearest road to a city point (within 150 m), as a place to put something: a vehicle (`person` false) in the
     * kerb-side lane of the way it faces (vehicles keep right), a person at the road's edge; facing along the road the
     * way nearest `heading` (clockwise from north; a one-way road's own way). On the road's surface: of the decks and
     * the ground under that point, the one nearest the point's height. The point (city) in scratch 0 .. 2, the heading
     * in 3; false, with nothing written, when no road is near.
     */
    road_near(x: number, y: number, z: number, heading: number, person: boolean): boolean;
    /**
     * the page's answer to ASKS: which kind comes (its number there), how long (m), how heavy (kg), in how many seconds; `kind` under 0: nothing swims there
     */
    rod_fish(kind: number, long: number, kg: number, wait: number): void;
    /**
     * (checks) what it does, how much line is out, the pull (N), what the fish has left (-1: none on it)
     */
    rod_state(): Float32Array;
    scratch(i: number): number;
    /**
     * the beaches, when they change (accra-sea bed.rs Beach::read)
     */
    sea_beach(row: Float64Array): void;
    sea_block(): number;
    sea_calm(x0: number, z0: number, res: number, w: number, by: number, d: Uint16Array): void;
    /**
     * a flat sea at `level` everywhere, for a test page with no sea of its own
     */
    sea_flat(level: number): void;
    /**
     * where a telling is written (sea.rs HEAD 64-bit floats, then the wash's block of 32-bit ones), before `sea_told`
     */
    sea_inbox(): number;
    /**
     * how the page draws its waves leaning: choppiness, the lean of tall crests (east, south), 1 over their height, their number a metre
     */
    sea_lean(chop: number, x: number, z: number, amp: number, k: number): void;
    /**
     * one of the five fields of the swell's noise, once
     */
    sea_noise(k: number, size: number, heights: Float32Array): void;
    /**
     * a window of the page's fields round the player, half floats: how far off the shore (less than 0 at sea), how sheltered. The first
     * texel's own corner (world x, z), a texel's size, how many in a row, what they are taken times. No texels: none
     */
    sea_shore(x0: number, z0: number, res: number, w: number, d: Uint16Array): void;
    /**
     * how long each is
     */
    static sea_sizes(): Uint32Array;
    sea_told(): void;
    /**
     * Something done to vehicle `slot`, by its place in SERVICES: 0 fuel (`a` litres put in), 1 repair, 2 wash, 3 tyres, 4 paint (`a` the packed colour, `b` the finish), 5 age (`a`: 0 .. 1), 6 hurt
     * (`a` off its engine and its body), 7 blow up, 8 a wheel (`a` which, `b` 1 burst, 2 bent, 3 off), 9 set on fire (`a` seconds of fuse, 0 its own), 10 its alarm goes (`a` s after), 11 its key
     * turned: a ringing alarm stops, 12 dirt (`a`: 0 .. 1, `b` mud), 13 a lid torn off (`a` which). False: no such vehicle
     */
    service(slot: number, what: number, a: number, b: number): boolean;
    /**
     * The people's clips: clips.bin (the street's, with every body's joints), clips.game.bin (the player's own) and
     * clips.kit.bin (the moves kit's), whole, in this order; an empty one where the page has none (anim.rs)
     */
    set_anim(street: Uint8Array, own: Uint8Array, kit: Uint8Array): void;
    /**
     * Each vehicle model's bicycle numbers, ride.rs BIKE_REC floats a model in set_models' order (src/workers/game.worker.ts
     * bikeTable, from vehicles.json `bike`; all 0 for a model that is not one)
     */
    set_bikes(v: Float32Array): void;
    /**
     * How a pack's clips play as moves of the whole body or gestures (clips.game.json): per clip 22 numbers as
     * set_rage takes them
     */
    set_clip_moves(meta: Float32Array): void;
    /**
     * The page's placed craft near the player, CRAFT_REC numbers each: what F can find besides the game's own
     */
    set_crafts(v: Float64Array): void;
    /**
     * Each vehicle model's driver's door, board.rs DOOR_REC floats a model in set_models' order (src/workers/game.worker.ts
     * doorTable, from vehicles.json `panels` and `steps`): its hinge's pivot (x, z), full angle, window belt, 1 where it
     * has one; then the steps up to it where its sill is high (a truck's): the sill, the door's back edge, where along
     * they are (x from, to), how far out their outer edge is (|z|), how many (up to 4) and their tops.
     */
    set_doors(v: Float32Array): void;
    /**
     * the people variants the cars' drivers are drawn as, a man and a woman (src/npc/driver.ts DRIVERS: people.json's
     * order as street life loaded it; 255 none): a jacked car's driver gets out as one of them (board.rs)
     */
    set_drivers(v: Uint8Array): void;
    /**
     * which clips stand and move: idle, then walk, jog, run, fast run
     */
    set_gaits(idle: number, walk: number, jog: number, run: number, fast: number): void;
    /**
     * the ticket gates that are shut, the same way: none of them moves between two tellings
     */
    set_gates(r: Float64Array): void;
    /**
     * the hands' clips by their numbers (-1: none) in this file's order, and each strike's frame of contact; without them there is nothing of it
     */
    set_hand_clips(at: Int32Array, lands: Float32Array): void;
    /**
     * What each model is: 1 driven by a battery, 2 the police's, an ambulance or a fire engine, 4 its engine at the tail (added up; a bus's is at its tail as it is)
     */
    set_kinds(k: Uint8Array): void;
    /**
     * The moves kit (character/traverse.rs): its clips' records (ACT_REC floats each, in its order) and their root
     * tracks, the game's clips holding theirs already (set_anim). Only the page that asks for it has it.
     */
    set_kit(recs: Float32Array, roots: Float32Array): void;
    /**
     * Each vehicle model's bonnet, boot and outside mirrors, lids.rs LID_REC floats a model in set_models' order
     * (src/workers/game.worker.ts lidTable)
     */
    set_lids(v: Float32Array): void;
    /**
     * Each street variant's head load, six floats a variant (src/game/draw.ts loadBoxes, from its model): the load's
     * centre and half extents in the variant's rest pose (m); all 0 for a variant that carries none.
     */
    set_loads(v: Float32Array): void;
    /**
     * a vehicle model's own vertices (x, y, z), normals, triangles and each vertex's part byte (its aPM.x: the part, 128 a
     * wheel's), from the page
     */
    set_mesh(model: number, pos: Float32Array, nrm: Float32Array, idx: Uint32Array, part: Uint8Array): void;
    /**
     * the vehicle models' numbers, MODEL_REC each, in vehicles.json's order
     */
    set_models(t: Float32Array): void;
    /**
     * the boxes the page moves, all of them, MOVER_REC numbers each
     */
    set_movers(r: Float64Array): void;
    /**
     * The clips of the body's own moves (character.rs Moves), by their index in the game's clips (-1: none): the
     * stagger back, up from the back, up from the front, the jump standing, running, in the air, a hard landing,
     * crawling, scrambling on all fours, into a car's driver's seat, out of it; `air`: where in each jump the feet
     * leave the ground and land (parts of it: the standing jump's two, the running one's two), then the car clips'
     * six marks each (board.rs; -1: none)
     */
    set_moves(r: Int32Array, air: Float32Array): void;
    /**
     * the people variant the player is drawn as, and its skeleton (people.json)
     */
    set_player_look(variant: number, skel: number): void;
    /**
     * How the road-rage pack's clips play (clips.game.json, src/workers/game.worker.ts): per clip 22 numbers, its index in
     * the game's clips, whole (1), seated (1), a still pose's seconds held, then its path (nine x, z points).
     */
    set_rage(meta: Float32Array): void;
    /**
     * the people variants an okada's rider may be (men: people.json's order as street life loaded it)
     */
    set_riders(v: Uint8Array): void;
    /**
     * the anglers' clips by their numbers (-1: none): standing with it, the cast
     */
    set_rod_clips(at: Int32Array): void;
    /**
     * the pose at the wheel (vehicles.json driver.poses.rig: the drivers' own, tools/npc/cabin.py), the rig's 18
     * skinning matrices by rows with the hips' joint at the origin
     */
    set_seat_pose(m: Float32Array): void;
    /**
     * how they sit on an edge: a clip's number (-1: they do not)
     */
    set_sit_clip(at: number): void;
    /**
     * A skeleton's rest joints given outright (18 x 3, the rig's order; anim.rs set_heads): the main character's own,
     * as the next skeleton after the pack's. After set_anim, before set_player_look names it
     */
    set_skeleton(s: number, heads: Float32Array): void;
    /**
     * each street people variant's skeleton (people.json), for the people the game takes
     */
    set_skeletons(s: Uint8Array): void;
    /**
     * the trains near, all of them, TRAIN_REC numbers each (none: gone), and the one the player is on (-1)
     */
    set_trains(r: Float64Array, aboard: number): void;
    /**
     * ... and given back to the vehicle made again for it
     */
    set_vehicle_condition(slot: number, c: Float32Array): void;
    set_vehicle_lights(slot: number, on: boolean): void;
    /**
     * Whether the walls and jersey units throw their own box debris when struck (true at first); false while the page
     * throws a crash's real pieces (`fracture`, src/destruct/pieces.ts)
     */
    set_wall_debris(on: boolean): void;
    /**
     * The water's clips by their index in the game's clips (-1: none), in src/game/water.ts CLIPS' order, and how high the water stands in each
     * (m; below 0: as swim.rs has it)
     */
    set_water_clips(at: Int32Array, line: Float32Array): void;
    /**
     * the physics' shapes within `reach` m of a place (three.js), as lines: END floats an end, from that place
     */
    shape_lines(x: number, y: number, z: number, reach: number, kinds: number, cap: number): Float32Array;
    /**
     * the player's energy, deep tiredness, sweat and their top's wetness (0 .. 1), the fastest pace they have the
     * energy for (2 a run, 1 a jog, 0 a walk), the pace asked of them now, and the metres jogged and run since they
     * were last set: in scratch 0 .. 7 (stamina.rs)
     */
    stamina(): void;
    /**
     * the same set (a test's): each 0 .. 1, a negative one left as it is
     */
    stamina_set(energy: number, tired: number, sweat: number, wet: number): void;
    /**
     * One fixed step. `first`: the first step of this frame, which takes the frame's presses and look.
     */
    step(first: boolean): void;
    /**
     * What the player does in the water (character/swim.rs Swim::state), the breath left, how deep the hips are under its face, how much the arms
     * and legs go, the nose up (rad), the seconds of it: a read-out for the test page and the checks
     */
    swim_state(): Float32Array;
    touch_clear(): void;
    /**
     * how many marks wait, and the list's address (accra-touch `sheet`: the header and the marks, 32 bytes each)
     */
    touch_n(): number;
    /**
     * the sea's level now (m over its mean)
     */
    touch_sea(level: number): void;
    touch_sheet(): number;
    /**
     * write what touches the ground within `r` of (x, z), world metres, at most `cap` marks a list (0: nothing)
     */
    touch_window(x: number, z: number, r: number, cap: number): void;
    traffic_arrive(): void;
    traffic_cmd_clear(): void;
    traffic_cmd_len(): number;
    /**
     * commands for the street worker since they were last read (CMD_REC floats each)
     */
    traffic_cmd_ptr(): number;
    /**
     * the street's colliders in use: cars, people (for the overlay and the checks)
     */
    traffic_counts(): number;
    /**
     * where the worker writes a new near list (NEAR_LEN floats), then calls traffic_arrive
     */
    traffic_near_ptr(): number;
    traffic_obs_ptr(): number;
    /**
     * The obstacles for the street worker (OB_LEN floats at traffic_obs_ptr), written now: the player's vehicle or
     * the player on foot first (the street's near list is about them), then the game's other vehicles and its people
     * off their feet or not the player's, then the street furniture knocked loose (OK_THING), all within KEEP_R of the
     * player; the physics' time after them. Each still one carries the room round it (ROOM_*), measured once where it
     * lies. Returns how many (0: no player: the street carries on as if the game were off).
     * Cost: a few products an obstacle (OB_CAP at most), a scan of the room ring each, and four box sweeps for each of
     * at most ROOM_PER_STEP obstacles a call that has not been measured where it now stands (none while nothing moves).
     */
    traffic_obstacles(): number;
    /**
     * Vehicle `slot`'s condition to keep in a saved game: its record, then what is not in it. Empty: no such vehicle
     */
    vehicle_condition(slot: number): Float32Array;
    /**
     * (a check) vehicle `slot` held still far from the focus (traffic.rs park_far)
     */
    vehicle_frozen(slot: number): boolean;
    vehicle_is_bike(slot: number): boolean;
    vehicle_lights(slot: number): boolean;
    /**
     * how it turns and how it sits, for tests: its turn rate about its own forward (roll), up (yaw) and right (pitch)
     * axes in scratch 0 .. 2 (rad/s), how far its up is from the sky's (scratch 3, rad) and its heading (scratch 4, rad
     * about up, 0 = east, three's sense)
     */
    vehicle_motion(slot: number): boolean;
    /**
     * its ground point, in scratch 0 .. 2
     */
    vehicle_pos(slot: number): boolean;
    /**
     * Vehicle `slot` stood on its wheels at a place (three.js; `y` its ground), still, and otherwise as it is. false: there is none, or it floats
     */
    vehicle_put(slot: number, x: number, y: number, z: number, heading: number): boolean;
    vehicle_remove(slot: number): void;
    vehicle_reset(slot: number): void;
    /**
     * okada `slot` with its rider on it (the model's own: thrown off by a hard hit), or not
     */
    vehicle_rider(slot: number, on: boolean): void;
    /**
     * someone at the wheel of `slot` (its engine running), or nobody: the player taking it gets them out first (board.rs
     * jacks); a car taken from the traffic has its driver already (traffic.rs adopt_car)
     */
    vehicle_set_driver(slot: number, on: boolean): void;
    /**
     * A vehicle of model `m` with its ground point at a city point (three.js x, y, z), heading clockwise from north
     * (rad). Returns its slot, or -1 when the model is unknown or every slot is taken.
     */
    vehicle_spawn(m: number, x: number, y: number, z: number, heading: number): number;
    /**
     * forward speed, m/s (backwards below zero)
     */
    vehicle_speed(slot: number): number;
    /**
     * on its side or its roof (its up more than about 70 degrees from the sky's), or a bike that has gone over
     */
    vehicle_upset(slot: number): boolean;
    vehicle_valid(slot: number): boolean;
    /**
     * its velocity, in scratch 0 .. 2 (m/s)
     */
    vehicle_velocity(slot: number): boolean;
    /**
     * the water at a world place (x, z): level, bed, slope x and z, flow x and z, broken, the surf's height; empty: none (tests, the editor)
     */
    water_here(x: number, z: number): Float32Array;
    /**
     * the city's lakes, lagoons and rivers (inland.rs Inland::read)
     */
    waters(v: Float64Array): void;
    /**
     * the same for many places at once (x, z each), eight numbers a place (level NaN: none), after the physics' own time
     */
    waters_here(xz: Float64Array): Float32Array;
    /**
     * Writes the snapshot of the world as it now is.
     */
    write(): void;
}

export class Hearing {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * how much of a sound at a place is kept from the ear: 0 nothing between, 0.6 it comes over or round, 1 all behind walls
     */
    behind(g: Game, x: number, y: number, z: number, sx: number, sy: number, sz: number): number;
    /**
     * one more way looked, from the ear (three.js)
     */
    listen(g: Game, x: number, y: number, z: number): void;
    constructor();
    /**
     * how shut in the ear is: 0 out in the open, 1 a room all round
     */
    shut(): number;
    /**
     * how big the room is: the mean way to its walls (m)
     */
    size(): number;
}

export class Places {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    /**
     * all of them anew: the areas (accra-areas Areas::set), and VIEW numbers each
     */
    set(areas: Float64Array, views: Float64Array): void;
    shake(): number;
    /**
     * `dt` s later with the player there (three.js); false: nothing is set by any area
     */
    step(x: number, y: number, z: number, dt: number): boolean;
    wide(): number;
}

export class Shake {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a blow on top of what shakes already (0 .. 1)
     */
    add(s: number): void;
    /**
     * shaken all the while (0 .. 1), until it is told 0
     */
    hold(s: number): void;
    /**
     * a blow as hard as this, where it does not shake harder already: the same one told of again adds nothing
     */
    least(s: number): void;
    level(): number;
    /**
     * a blow so far off (m): whole beside it, a quarter at `reach`, and nothing to speak of at three times that
     */
    near(s: number, far: number, reach: number): void;
    constructor();
    /**
     * round, up and down, over (rad); then the pad's strong motor and its weak one (0 .. 1)
     */
    out(): number;
    /**
     * `dt` s later; false: nothing shakes, and there is nothing to read
     */
    step(dt: number): boolean;
    /**
     * still at once: the view was put somewhere else
     */
    still(): void;
}

/**
 * a world with a piece of ground and one train in it: the playground's
 */
export class WreckYard {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a bed of ballast along a line: east, north and the rails' top at each of its points; `half` its top's half width
     */
    bed(line: Float64Array, half: number): void;
    /**
     * something that stands: its middle (east, north, up), its half sizes along, up and across, its turn round up (rad, counterclockwise)
     */
    block(east: number, north: number, up: number, along: number, high: number, wide: number, turn: number): void;
    cars_ptr(): number;
    clear(): void;
    /**
     * What its wheels do to the ground, as the game's tyre marks and dust take it (layout.rs: a snapshot's head and its vehicles): its bogies as three vehicles sliding on earth, a car on
     * its side where its lower side drags, as if a vehicle stood there upright. `way`: the driving's speed (its sign); `t` s. How many numbers `drags_ptr` then holds
     */
    drags(t: number, way: number): number;
    drags_ptr(): number;
    /**
     * the ground: `n` x `n` heights `cell` m apart, from its north-west corner (east, north), rows southwards; and what was there before is gone
     */
    ground(east: number, north: number, n: number, cell: number, h: Float32Array): void;
    /**
     * its hardest knock since this was last asked (m/s)
     */
    jolt(): number;
    /**
     * a wreck as it was saved, lying still
     */
    lie(cars: Float32Array, mass: number): void;
    constructor();
    /**
     * the train let go of: its cars' matrices (32), its weight (kg), its speed along the green car (m/s), what took it off, the bend it was in (thrown_by)
     */
    off(cars: Float32Array, mass: number, speed: number, how: number, bend: number, seed: number): void;
    over(): number;
    rest(): boolean;
    speed(): number;
    /**
     * its cars' matrices, its weight, its speed along x, y, z, its turn round up and over its side (rad/s)
     */
    start(cars: Float32Array, mass: number, vx: number, vy: number, vz: number, spin: number, roll: number): void;
    step(dt: number): void;
    whole(): boolean;
}

export class Yard {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the player has gone `near` m from everything there: what was broken comes back; how many did
     */
    away(x: number, z: number, near: number): number;
    /**
     * boxes that stay: middle, half its size, then how it is turned about the upright; seven numbers each
     */
    blocks(group: number, mat: number, b: Float32Array): void;
    caps(loose: number, pieces: number, voices: number, scrapes: number, soft: number): void;
    /**
     * a placed thing's part: its fields, where each is from (0 this one, 1 its kind, 2 as made, 3 a changed material, 4 the
     * material, 5 its parent, 6 plain), then its weight, its volume (l), what it gives at, breaks at and is held by (J), its
     * wear, whether it is still there, and whether it floats
     */
    card(id: number, kind: number, part: number): Float32Array;
    /**
     * what is held carried in front of a look; false once it is gone
     */
    carry(x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean;
    /**
     * let go, or thrown along a look at `speed` m/s (what is heavy goes slower)
     */
    cast(dx: number, dy: number, dz: number, speed: number): void;
    /**
     * of the thing `mesh_next` just made: -1 no vehicle, else its kind, whether it is drawn as its model, and the bent model's
     * vertices, where they are, face and are hurt (0 vertices: it is as it was made)
     */
    coach(): Int32Array;
    /**
     * things there, pieces, blows, breaks, pieces made, soft things live, bodies awake
     */
    count(): Uint32Array;
    drag(x: number, y: number, z: number): void;
    /**
     * a vehicle kind's model, from now on drawn in place of its boxes: where, facing, colour and atlas place (5) a vertex,
     * its part byte, the triangles and the draw group of each. What comes back is the model made finer: how many vertices
     * and corners, the corners of each of eight groups, then where, facing, the five, and the corners
     */
    dress(kind: number, pos: Float32Array, nrm: Float32Array, _with: Float32Array, part: Uint8Array, idx: Uint32Array, of: Uint8Array): Float32Array;
    dry_up(): void;
    events_clear(): void;
    events_len(): number;
    events_ptr(): number;
    floor(mat: number, x0: number, z0: number, x1: number, z1: number, y: number): void;
    foot(x: number, y: number, z: number, run: boolean): void;
    /**
     * a thing of a kind made here, where its model stands (`m`: the matrix it is drawn with), asleep until something meets it
     * (`hue`: its own paint, 0 as its kind has it)
     */
    give(id: number, kind: number, hue: number, m: Float32Array): void;
    give_all(ids: Uint32Array, kinds: Uint16Array, hues: Uint32Array, m: Float32Array): void;
    grab(slot: number, x: number, y: number, z: number, force: number): boolean;
    grip(a: number, b: number, wet: number): number;
    ground_at(x: number, z: number): number;
    /**
     * The loose thing a look meets within `far` m, taken hold of there (`force` N at most): the kind it is, -1 when it was broken off something, -2 nothing
     */
    hold(x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, force: number): number;
    let_go(): void;
    /**
     * a placed thing taken up and let go from `h` m over where it stood, turned a little; false for what is fixed
     */
    lift(id: number, h: number): boolean;
    /**
     * a material's fields and where each is from
     */
    mat_card(m: number): Float32Array;
    /**
     * Triangles that stay (a room, a table's model at each of `places`: a matrix each, or none for as they are), called back by `group` (`unmesh`)
     */
    mesh(group: number, mat: number, pos: Float32Array, idx: Uint32Array, places: Float32Array): void;
    mesh_clear(): boolean;
    /**
     * the next thing that changed made into triangles, its solid parts and then its clear ones; its slot, or -1 when none did
     */
    mesh_next(): number;
    mesh_ptrs(): Uint32Array;
    /**
     * A kind made from a model `size` times as large as its points: `mat` the material's row, `sort` 0 boxes, 1 turned round, 2 a ball; `tough`: never breaks; `kg` its
     * weight, `hue` its pieces' colour (0: the material's). Its number
     */
    model(mat: number, sort: number, tough: boolean, kg: number, hue: number, size: number, pos: Float32Array): number;
    constructor(loose: number, pieces: number, voices: number, scrapes: number, soft: number);
    own_len(): number;
    own_ptr(): number;
    /**
     * Somebody walking, their feet there: 75 kg that shoves what is loose and is stopped by nothing (what they walk on and into is the page's own)
     */
    person(x: number, y: number, z: number): void;
    /**
     * the nearest thing along a line: slot, serial, thing, part, how far, and the way its face looks; empty for none
     */
    pick(x: number, y: number, z: number, dx: number, dy: number, dz: number): Float32Array;
    /**
     * `own`: what this one has of its own, f::N numbers a part (NaN: as its kind), or nothing
     */
    place(id: number, kind: number, x: number, y: number, z: number, turn: number, own: Float32Array): void;
    poses_len(): number;
    poses_ptr(): number;
    /**
     * x, z, how wide, the material, for each puddle
     */
    puddles(): Float32Array;
    rain(how: number, felt: number): void;
    restore(id: number): void;
    set_kind(kind: number, part: number, k: number, x: number): void;
    /**
     * a material's field changed (NaN: as it was made), or a kind's part's; the things of it are made again by the page
     */
    set_mat(m: number, k: number, x: number): void;
    /**
     * the slot a placed thing is in, -1 when it is broken up
     */
    slot(id: number): number;
    soft_idx_len(): number;
    soft_idx_ptr(): number;
    soft_len(): number;
    soft_ptr(): number;
    /**
     * where a slot's thing is and how fast it goes, or nothing
     */
    state(slot: number): Float32Array;
    /**
     * `dt` s go by; steps taken
     */
    step(dt: number): number;
    /**
     * what lies about that nobody placed: gone
     */
    sweep(): void;
    /**
     * no longer the engine's: it stays as it lies
     */
    take(id: number): void;
    take_all(ids: Uint32Array): void;
    tank(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): void;
    /**
     * thrown from a place at a speed (m/s along each axis), cleared after `life` s; its slot, -1 when there is no room
     */
    throw(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, kg: number, life: number): number;
    unmesh(group: number): void;
    unplace(id: number): void;
    wall(mat: number, x: number, y: number, z: number, hx: number, hy: number, hz: number): void;
}

/**
 * tunable `k`'s value now (NaN: no such tunable)
 */
export function get_tune(k: number): number;

export function matter_grain(n: number): Uint8Array;

/**
 * what there is to choose from, once, as JSON: materials, sound sets, things, weights to strike with
 */
export function matter_lists(): string;

export function matter_memory(): any;

/**
 * tunable `k` set to `v` (clamped to its range); false when there is no such tunable
 */
export function set_tune(k: number, v: number): boolean;

/**
 * The table as JSON: [{ key, group, label, unit, def, min, max, step, spawn, switch, doc }] in its order (an index is
 * a tunable's number for set_tune)
 */
export function tune_info(): string;

/**
 * every tunable back to its default
 */
export function tune_reset(): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_areas_free: (a: number, b: number) => void;
    readonly __wbg_game_free: (a: number, b: number) => void;
    readonly __wbg_hearing_free: (a: number, b: number) => void;
    readonly __wbg_places_free: (a: number, b: number) => void;
    readonly __wbg_shake_free: (a: number, b: number) => void;
    readonly __wbg_wreckyard_free: (a: number, b: number) => void;
    readonly __wbg_yard_free: (a: number, b: number) => void;
    readonly areas_count: (a: number) => number;
    readonly areas_look: (a: number, b: number) => number;
    readonly areas_new: () => number;
    readonly areas_said_ptr: (a: number) => number;
    readonly areas_set: (a: number, b: number, c: number) => void;
    readonly game_arrive: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly game_blast_walls: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly game_camera_areas: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_camera_eye: (a: number) => void;
    readonly game_camera_forward: (a: number) => void;
    readonly game_camera_hit: (a: number) => number;
    readonly game_car_water: (a: number, b: number) => number;
    readonly game_char_do: (a: number, b: number, c: number) => number;
    readonly game_char_doing: (a: number, b: number) => number;
    readonly game_char_down: (a: number, b: number) => number;
    readonly game_char_fall: (a: number, b: number) => number;
    readonly game_char_gesture: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly game_char_gesturing: (a: number, b: number) => number;
    readonly game_char_info: (a: number, b: number) => number;
    readonly game_char_knock: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly game_char_pos: (a: number, b: number) => number;
    readonly game_char_show: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_char_spawn: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly game_char_stroll: (a: number, b: number, c: number, d: number) => number;
    readonly game_char_style: (a: number, b: number, c: number) => number;
    readonly game_char_valid: (a: number, b: number) => number;
    readonly game_chunk_begin: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_chunk_cut: (a: number, b: number, c: number) => void;
    readonly game_chunk_end: (a: number) => void;
    readonly game_chunk_has: (a: number, b: number) => number;
    readonly game_chunk_heightfield: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly game_chunk_keys: (a: number) => [number, number];
    readonly game_chunk_mesh: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly game_chunk_prims: (a: number, b: number, c: number) => void;
    readonly game_chunk_remove: (a: number, b: number) => void;
    readonly game_chunk_roads: (a: number, b: number, c: number) => void;
    readonly game_chunk_walls: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly game_chunk_walls_clear: (a: number, b: number) => void;
    readonly game_craft_board: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_craft_doing: (a: number) => number;
    readonly game_craft_near: (a: number, b: number, c: number) => number;
    readonly game_craft_put: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly game_craft_seat_free: (a: number, b: number) => number;
    readonly game_craft_spawn: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly game_def_broken_ptr: (a: number) => number;
    readonly game_def_nrm_ptr: (a: number) => number;
    readonly game_def_pos_ptr: (a: number) => number;
    readonly game_deform: (a: number, b: number) => number;
    readonly game_drop_at: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_enter_vehicle: (a: number, b: number, c: number) => number;
    readonly game_errand_doing: (a: number) => number;
    readonly game_errand_go: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly game_ev_clear: (a: number) => void;
    readonly game_ev_len: (a: number) => number;
    readonly game_ev_ptr: (a: number) => number;
    readonly game_exit_vehicle: (a: number, b: number) => number;
    readonly game_floor_under: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_fracture: (a: number, b: number, c: number) => void;
    readonly game_fracture_boxes: (a: number, b: number, c: number) => void;
    readonly game_ground: (a: number, b: number, c: number) => number;
    readonly game_hands_joints: (a: number, b: number) => [number, number];
    readonly game_hands_rile: (a: number, b: number) => void;
    readonly game_hands_state: (a: number) => [number, number];
    readonly game_hands_take: (a: number, b: number, c: number, d: number) => void;
    readonly game_has_mesh: (a: number, b: number) => number;
    readonly game_input_ptr: (a: number) => number;
    readonly game_nearest_vehicle: (a: number, b: number) => number;
    readonly game_new: () => number;
    readonly game_out_len: (a: number) => number;
    readonly game_out_ptr: (a: number) => number;
    readonly game_person_near: (a: number, b: number, c: number) => number;
    readonly game_pg_boulder: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly game_pg_bump: (a: number, b: number, c: number) => number;
    readonly game_pg_clear: (a: number, b: number) => void;
    readonly game_pg_craft_gap: (a: number) => number;
    readonly game_pg_ladder: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly game_pg_ladders_clear: (a: number) => void;
    readonly game_pg_launch: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_pg_ride_gap: (a: number) => number;
    readonly game_pg_rim_gap: (a: number) => number;
    readonly game_pg_row: (a: number, b: number, c: number, d: number) => void;
    readonly game_pg_wall: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly game_player: (a: number) => number;
    readonly game_player_char: (a: number) => number;
    readonly game_player_spawn: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_possess: (a: number, b: number) => void;
    readonly game_possessed: (a: number) => number;
    readonly game_road_near: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly game_rod_fish: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_rod_state: (a: number) => [number, number];
    readonly game_scratch: (a: number, b: number) => number;
    readonly game_sea_beach: (a: number, b: number, c: number) => void;
    readonly game_sea_block: (a: number) => number;
    readonly game_sea_calm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly game_sea_flat: (a: number, b: number) => void;
    readonly game_sea_inbox: (a: number) => number;
    readonly game_sea_lean: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly game_sea_noise: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_sea_shore: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly game_sea_sizes: () => [number, number];
    readonly game_sea_told: (a: number) => void;
    readonly game_service: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly game_set_anim: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly game_set_bikes: (a: number, b: number, c: number) => void;
    readonly game_set_clip_moves: (a: number, b: number, c: number) => void;
    readonly game_set_crafts: (a: number, b: number, c: number) => void;
    readonly game_set_doors: (a: number, b: number, c: number) => void;
    readonly game_set_drivers: (a: number, b: number, c: number) => void;
    readonly game_set_gaits: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly game_set_gates: (a: number, b: number, c: number) => void;
    readonly game_set_hand_clips: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_set_kinds: (a: number, b: number, c: number) => void;
    readonly game_set_kit: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_set_lids: (a: number, b: number, c: number) => void;
    readonly game_set_loads: (a: number, b: number, c: number) => void;
    readonly game_set_mesh: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly game_set_models: (a: number, b: number, c: number) => void;
    readonly game_set_movers: (a: number, b: number, c: number) => void;
    readonly game_set_moves: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_set_player_look: (a: number, b: number, c: number) => void;
    readonly game_set_rage: (a: number, b: number, c: number) => void;
    readonly game_set_riders: (a: number, b: number, c: number) => void;
    readonly game_set_rod_clips: (a: number, b: number, c: number) => void;
    readonly game_set_seat_pose: (a: number, b: number, c: number) => void;
    readonly game_set_sit_clip: (a: number, b: number) => void;
    readonly game_set_skeleton: (a: number, b: number, c: number, d: number) => void;
    readonly game_set_skeletons: (a: number, b: number, c: number) => void;
    readonly game_set_trains: (a: number, b: number, c: number, d: number) => void;
    readonly game_set_vehicle_condition: (a: number, b: number, c: number, d: number) => void;
    readonly game_set_vehicle_lights: (a: number, b: number, c: number) => void;
    readonly game_set_wall_debris: (a: number, b: number) => void;
    readonly game_set_water_clips: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_shape_lines: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly game_stamina: (a: number) => void;
    readonly game_stamina_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_step: (a: number, b: number) => void;
    readonly game_swim_state: (a: number) => [number, number];
    readonly game_touch_clear: (a: number) => void;
    readonly game_touch_n: (a: number) => number;
    readonly game_touch_sea: (a: number, b: number) => void;
    readonly game_touch_sheet: (a: number) => number;
    readonly game_touch_window: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly game_traffic_arrive: (a: number) => void;
    readonly game_traffic_cmd_clear: (a: number) => void;
    readonly game_traffic_cmd_len: (a: number) => number;
    readonly game_traffic_cmd_ptr: (a: number) => number;
    readonly game_traffic_counts: (a: number) => number;
    readonly game_traffic_near_ptr: (a: number) => number;
    readonly game_traffic_obs_ptr: (a: number) => number;
    readonly game_traffic_obstacles: (a: number) => number;
    readonly game_vehicle_condition: (a: number, b: number) => [number, number];
    readonly game_vehicle_frozen: (a: number, b: number) => number;
    readonly game_vehicle_is_bike: (a: number, b: number) => number;
    readonly game_vehicle_lights: (a: number, b: number) => number;
    readonly game_vehicle_motion: (a: number, b: number) => number;
    readonly game_vehicle_pos: (a: number, b: number) => number;
    readonly game_vehicle_put: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly game_vehicle_remove: (a: number, b: number) => void;
    readonly game_vehicle_reset: (a: number, b: number) => void;
    readonly game_vehicle_rider: (a: number, b: number, c: number) => void;
    readonly game_vehicle_set_driver: (a: number, b: number, c: number) => void;
    readonly game_vehicle_spawn: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly game_vehicle_speed: (a: number, b: number) => number;
    readonly game_vehicle_upset: (a: number, b: number) => number;
    readonly game_vehicle_valid: (a: number, b: number) => number;
    readonly game_vehicle_velocity: (a: number, b: number) => number;
    readonly game_water_here: (a: number, b: number, c: number) => [number, number];
    readonly game_waters: (a: number, b: number, c: number) => void;
    readonly game_waters_here: (a: number, b: number, c: number) => [number, number];
    readonly game_write: (a: number) => void;
    readonly get_tune: (a: number) => number;
    readonly hearing_behind: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly hearing_listen: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly hearing_new: () => number;
    readonly hearing_shut: (a: number) => number;
    readonly hearing_size: (a: number) => number;
    readonly matter_grain: (a: number) => [number, number];
    readonly matter_lists: () => [number, number];
    readonly matter_memory: () => any;
    readonly places_new: () => number;
    readonly places_set: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly places_shake: (a: number) => number;
    readonly places_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly places_wide: (a: number) => number;
    readonly set_tune: (a: number, b: number) => number;
    readonly shake_add: (a: number, b: number) => void;
    readonly shake_hold: (a: number, b: number) => void;
    readonly shake_least: (a: number, b: number) => void;
    readonly shake_level: (a: number) => number;
    readonly shake_near: (a: number, b: number, c: number, d: number) => void;
    readonly shake_new: () => number;
    readonly shake_out: (a: number) => number;
    readonly shake_step: (a: number, b: number) => number;
    readonly shake_still: (a: number) => void;
    readonly tune_info: () => [number, number];
    readonly tune_reset: () => void;
    readonly wreckyard_bed: (a: number, b: number, c: number, d: number) => void;
    readonly wreckyard_block: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly wreckyard_cars_ptr: (a: number) => number;
    readonly wreckyard_clear: (a: number) => void;
    readonly wreckyard_drags: (a: number, b: number, c: number) => number;
    readonly wreckyard_drags_ptr: (a: number) => number;
    readonly wreckyard_ground: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly wreckyard_jolt: (a: number) => number;
    readonly wreckyard_lie: (a: number, b: number, c: number, d: number) => void;
    readonly wreckyard_new: () => number;
    readonly wreckyard_off: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly wreckyard_over: (a: number) => number;
    readonly wreckyard_rest: (a: number) => number;
    readonly wreckyard_speed: (a: number) => number;
    readonly wreckyard_start: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wreckyard_step: (a: number, b: number) => void;
    readonly wreckyard_whole: (a: number) => number;
    readonly yard_away: (a: number, b: number, c: number, d: number) => number;
    readonly yard_blocks: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly yard_caps: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly yard_card: (a: number, b: number, c: number, d: number) => [number, number];
    readonly yard_carry: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly yard_cast: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly yard_coach: (a: number) => [number, number];
    readonly yard_count: (a: number) => [number, number];
    readonly yard_drag: (a: number, b: number, c: number, d: number) => void;
    readonly yard_dress: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number];
    readonly yard_dry_up: (a: number) => void;
    readonly yard_events_clear: (a: number) => void;
    readonly yard_events_len: (a: number) => number;
    readonly yard_events_ptr: (a: number) => number;
    readonly yard_floor: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly yard_foot: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly yard_give: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly yard_give_all: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly yard_grab: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly yard_grip: (a: number, b: number, c: number, d: number) => number;
    readonly yard_ground_at: (a: number, b: number, c: number) => number;
    readonly yard_hold: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly yard_let_go: (a: number) => void;
    readonly yard_lift: (a: number, b: number, c: number) => number;
    readonly yard_mat_card: (a: number, b: number) => [number, number];
    readonly yard_mesh: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly yard_mesh_clear: (a: number) => number;
    readonly yard_mesh_next: (a: number) => number;
    readonly yard_mesh_ptrs: (a: number) => [number, number];
    readonly yard_model: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly yard_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly yard_own_len: (a: number) => number;
    readonly yard_own_ptr: (a: number) => number;
    readonly yard_person: (a: number, b: number, c: number, d: number) => void;
    readonly yard_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly yard_place: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly yard_poses_len: (a: number) => number;
    readonly yard_poses_ptr: (a: number) => number;
    readonly yard_puddles: (a: number) => [number, number];
    readonly yard_rain: (a: number, b: number, c: number) => void;
    readonly yard_restore: (a: number, b: number) => void;
    readonly yard_set_kind: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly yard_set_mat: (a: number, b: number, c: number, d: number) => void;
    readonly yard_slot: (a: number, b: number) => number;
    readonly yard_soft_idx_len: (a: number) => number;
    readonly yard_soft_idx_ptr: (a: number) => number;
    readonly yard_soft_len: (a: number) => number;
    readonly yard_soft_ptr: (a: number) => number;
    readonly yard_state: (a: number, b: number) => [number, number];
    readonly yard_step: (a: number, b: number) => number;
    readonly yard_sweep: (a: number) => void;
    readonly yard_take: (a: number, b: number) => void;
    readonly yard_take_all: (a: number, b: number, c: number) => void;
    readonly yard_tank: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly yard_throw: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly yard_unmesh: (a: number, b: number) => void;
    readonly yard_unplace: (a: number, b: number) => void;
    readonly yard_wall: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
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
