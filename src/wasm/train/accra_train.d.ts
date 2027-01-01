/* tslint:disable */
/* eslint-disable */

export class Approach {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where the ground is wanted: each row's two sides and its middle, x and y
     */
    asks(): Float32Array;
    /**
     * `along`: where it meets the road, along from the station's middle; `out`: how far out from the platform's edge
     */
    constructor(along: number, out: number);
    /**
     * The ground there, from the platform's top. The heights of it: from the slab to the road, lifted where the ground between comes through, no step from one row to the next
     */
    on(ground: Float32Array): void;
    /**
     * its middle line as pieces for the clearing of plants and walls: x, y of each piece's middle, the way it goes, half its length and half its width
     */
    pieces(): Float32Array;
    /**
     * as the car park is (accra-phys statics.rs PRIM_REC), for a station whose middle is at `e`, `n`, `u`, turned `a`
     */
    solids(e: number, n: number, u: number, a: number): Float32Array;
    /**
     * the station's own trees (five numbers each, x and y first) without those that would stand on it or at its kerb
     */
    spares(trees: Float32Array): Float32Array;
}

/**
 * the driver's hands and eye (hands.rs): the browser's events in, the controls and the camera's place out
 */
export class CabHands {
    free(): void;
    [Symbol.dispose](): void;
    aim(yaw: number, pitch: number, fov: number): void;
    at(desk: LiveDesk, x: number, y: number): number;
    blur(d: Driving): void;
    /**
     * where the car's matrix goes; where the eye's is
     * (`step` says: 1 seated, 2 something to say, 4 a control under the pointer)
     */
    car_ptr(): number;
    down(d: Driving, desk: LiveDesk, x: number, y: number, py: number): void;
    fov(): number;
    /**
     * a key of `cab_keys` pressed or let go; what the page has to do (hands::does)
     */
    key(d: Driving, k: number, down: boolean): number;
    moved(d: Driving, x: number, y: number, py: number, dx: number, dy: number, high: number): void;
    constructor();
    /**
     * what was last touched and how it stands, once ("" when nothing was)
     */
    said(d: Driving): string;
    seated(): boolean;
    sit(on: boolean): void;
    step(d: Driving, desk: LiveDesk, dt: number, wide: number): number;
    under(): number;
    up(d: Driving): void;
    view_ptr(): number;
    wheel(d: Driving, by: number): void;
}

/**
 * a train driven, for a page without the game's worker (the game steps `drive::Drive` in its own)
 */
export class Driving {
    free(): void;
    [Symbol.dispose](): void;
    block_ptr(): number;
    change_ends(): boolean;
    clock(t: number): void;
    controls_ptr(): number;
    derail(): void;
    /**
     * how far each door stands open and its lamp, eight numbers a car (doors.rs)
     */
    doors_ptr(): number;
    engines_on(): boolean;
    /**
     * what happened since last asked (drive::event), once
     */
    events(): number;
    help(bits: number): void;
    helps(): number;
    hint(): string;
    /**
     * the engines stopped, or started; whether they are to run now
     */
    ignition(): boolean;
    load(row: Float64Array): boolean;
    mass(): number;
    constructor();
    /**
     * off the rails, and how (drive::off; 0: on them); taken off here and now; what the wreck does; lifted back on
     */
    off(): number;
    people(n: number): void;
    /**
     * where the joint is along the line, drawn between two steps
     */
    place(): number;
    /**
     * when it is due at each stop from a cab: `start` (s of the day), `pace` m/s between them, `stand` s at each, to the ten seconds
     */
    plan(cab: number, start: number, pace: number, stand: number): Float32Array;
    /**
     * a hand on a door; what it did (0 nothing, 1 it opens, 2 it shuts, 3 it is locked)
     */
    press(car: number, door: number): number;
    rail(kind: number): void;
    ready(): void;
    rerail(): void;
    /**
     * already going, as a train taken over on the way is (m/s, up its line)
     */
    roll(v: number): void;
    /**
     * `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
     */
    run(dt: number): void;
    /**
     * the whole of it as numbers, for a saved game, and back (keep.rs; false: not one of these, nothing changed)
     */
    save(): Float64Array;
    set(control: number, v: number): void;
    set_due(due: Float32Array): void;
    set_line(s0: number, step: number, z: Float32Array, bend: Float32Array, limit: Float32Array, stops: Float32Array, due: Float32Array): void;
    /**
     * its rails: their gauge (m), the stretches without any (from, to), buffers at the start and the end
     */
    set_rails(gauge: number, gaps: Float32Array, start: boolean, end: boolean): void;
    /**
     * the same place on a line that has just been laid anew (set_line): only its number along it differs
     */
    shift(s: number): void;
    stand(s: number, cab: number): void;
    /**
     * it ran into a vehicle: its mass (kg), how fast they met (m/s); true: that took it off the rails
     */
    struck(kg: number, met: number): boolean;
    thrown(v: number, jolt: number, over: number): void;
    /**
     * whether a vehicle of `kg` met at `met` m/s takes a train off its rails
     */
    static throws(kg: number, met: number): boolean;
    velocity(): number;
}

/**
 * The crossings and signals of one line as a train passes: each shuts before it and opens behind it; a signal goes red once a train is in the stretch it guards. Fixed rows, no allocation a frame
 */
export class LineLife {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * as another stood, whose crossing `from[k]` is this one's k (or none: -1): the document has changed, not the train
     */
    carry(was: LineLife, from: Int32Array): void;
    count(): number;
    /**
     * `crossings`: (along, half its width along the track, 1 worked by hand, its line's number) each; `signals`: (along, the way it faces a train from: 1 up the line, -1 down it, how far it guards, 1 a semaphore, its line's number) each; `lines` of them
     */
    constructor(crossings: Float64Array, signals: Float64Array, lines: number);
    out(): number;
    /**
     * a frame on, with half a train's length. Out: for each crossing how far down its booms are (0 to 1) and how long its lamps have flashed (s, 0: dark); then each signal, 1 red, 0 clear (an arm moves between)
     */
    step(dt: number, half: number): void;
    /**
     * the train on line `k`: its middle and its speed (none there: far off)
     */
    train(k: number, s: number, v: number): void;
}

/**
 * The drawn lines as a pack of roads with nothing else in it, cut at the chunks' borders as the pipeline cuts them, a run after another chunk by chunk (src/data/roads.ts: kind 30)
 */
export class LinePack {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * put in order, chunk by chunk; then each chunk: i, j, its first run, how many
     */
    chunks(): Int32Array;
    first(): Uint32Array;
    /**
     * a line, `wide` as the pack has it, open at `gaps`
     */
    line(way: RailWay, wide: number, x0: number, y0: number, chunk: number, q: number, gaps: Float64Array): void;
    long(): Uint16Array;
    constructor();
    points(): Int32Array;
    /**
     * the chunks these places are in are in it too (a road drawn with a crossing reaches them)
     */
    reach(p: Float64Array, x0: number, y0: number, chunk: number): void;
    wide(): Uint8Array;
}

/**
 * a desk alive: the state of its parts for the shader, what its screens show, what the hand is on
 */
export class LiveDesk {
    free(): void;
    [Symbol.dispose](): void;
    count(): number;
    /**
     * `wide`: the letters' widths; `names`: the stops', a line each
     */
    constructor(wide: Float32Array, names: string, stops: Float32Array, due: Float32Array);
    pick(x: number, y: number, z: number, dx: number, dy: number, dz: number): number;
    place(control: number): Float32Array;
    /**
     * the screens drawn again: how many plates, or 0 when nothing has changed
     */
    screens(block: Float32Array, controls: Float32Array): number;
    screens_ptr(): number;
    set_due(due: Float32Array): void;
    state(block: Float32Array, controls: Float32Array, under: number): number;
    table(): Float32Array;
}

/**
 * a mesh handed over: numbers a vertex as its reader takes them, and the triangles
 */
export class Mesh {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    indices(): Uint32Array;
    /**
     * loose stones' corners as the track's shader keeps its parts': along, `part`, across, seed
     */
    marks(part: number): Float32Array;
    /**
     * (made once: copied out)
     */
    vertices(): Float32Array;
}

/**
 * a solid handed over: places (3), normals (3, bytes), paint, part, u, v (4 bytes), triangles
 */
export class Model {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    indices(): Uint32Array;
    normals(): Int8Array;
    paint(): Uint8Array;
    /**
     * (made once: copied out). x along the car, y up, z to its right: three's axes
     */
    places(): Float32Array;
}

/**
 * the models as they ship (pack.rs), read out one by one
 */
export class Pack {
    free(): void;
    [Symbol.dispose](): void;
    indices(k: number): Uint32Array;
    constructor(bytes: Uint8Array);
    normals(k: number): Int8Array;
    paint(k: number): Uint8Array;
    places(k: number): Float32Array;
    plain(k: number): Uint8Array;
}

/**
 * A station's plants as the city's plant layer takes a chunk's (src/render/vegetation.ts `attach`): its beds' shrubs, close along each, and its trees.
 */
export class Planting {
    free(): void;
    [Symbol.dispose](): void;
    cells(): Uint16Array;
    looks(): Uint8Array;
    /**
     * `beds`: station.json's (x0, y0, x1, y1, its soil, how tall, light); `trees`: x, y, z, the model's number, how tall over the model's own; `high`: each shrub kind's height at a scale of 1;
     * `m`: the station's own matrix; `chunk`: a chunk's side (m); `step`: a model's step in a record's scale
     */
    constructor(beds: Float32Array, trees: Float32Array, high: Float32Array, m: Float32Array, chunk: number, step: number);
    records(): Float32Array;
    ox: number;
    oz: number;
}

/**
 * a platform along a line: its slab in the road's materials, and what stands on it in this file's paints, both from `o` (three's axes)
 */
export class Platform {
    free(): void;
    [Symbol.dispose](): void;
    colours(): Uint8Array;
    indices(): Uint32Array;
    layers(): Uint8Array;
    /**
     * `from`..`to` m along the line, on its right (`side` 1) or left (-1); `top` over the rails, `wide`, its edge `gap` from the track's middle; `old`: the old line's (plain concrete, no band);
     * `roof`: how much of its length is under the canopy (m); `rails`: the rails' top every 2 m along the whole line; `east`, `north`, `up`: where it is measured from
     */
    constructor(way: RailWay, from: number, to: number, side: number, top: number, wide: number, gap: number, old: boolean, roof: number, rails: Float32Array, east: number, north: number, up: number);
    places(): Float32Array;
    steel(): Model;
}

export class RailWay {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * a line of the city's own (public/data/v1/rail/routes.json): its samples as they are, `step` m apart, each `unit`s on from the one before. No nodes: its bends are measured
     * from the samples, over 40 m each way, so that a surveyed line's small shakes are no bends
     */
    static along(x0: number, y0: number, dx: Int32Array, dy: Int32Array, unit: number, step: number): RailWay;
    /**
     * where `s` m along it is, read from `out`: east, north, its heading (rad, counterclockwise from east), its bend (1/m, + to the left), its own height or none (`rise`)
     */
    at(s: number): void;
    /**
     * it within `r` m of a place, every 4 m: east, north
     */
    bed_by(x: number, y: number, r: number): Float64Array;
    /**
     * `off` m to one side of it `s` m along (right: +): east, north, its heading, then the place on the line itself
     */
    beside(s: number, off: number): Float64Array;
    /**
     * a platform beside it as boxes 10 m long, those within `r` m of a place: each box's middle (east, north), its turn, then the line's place there (its height is the ground's at that)
     */
    boxes_by(s: number, off: number, long: number, x: number, y: number, r: number): Float64Array;
    /**
     * Where the city's plants, walls and kiosks keep off a platform `long` by `wide` m beside it, a station's plot (half along, out) behind it, and the drive to its road (approach.rs),
     * with a tree's crown to spare: as a fuel station's forecourt is told (src/fuel/index.ts fuelCutRows). `side` 1 right of the line, -1 left
     */
    clear(s: number, side: number, off: number, long: number, wide: number, station: boolean, plot_x: number, plot_y: number, drive_along: number, drive_out: number): Float64Array;
    /**
     * A level crossing of it `s` m along, for a road `wide` m wide turned `turn` rad from square to it, as the city's file has one (rail_track.py): first sample (cm: x, y), the
     * road's edges along the samples, how far along they start, their step, the road's direction (east, north), then the samples' centimetres
     */
    cross(s: number, wide: number, turn: number): Float64Array;
    /**
     * for the driving, every `step` m from its start: east, north, its bend, its limit (km/h, the bends' own up to `most`)
     */
    drive(step: number, most: number): Float64Array;
    length(): number;
    /**
     * Where a straight road through (x, y) in the direction `r`, `reach` m each way, goes over this line: how far along the line, the road's turn there from square, how far along the
     * road. One nearly along the track cannot cross it
     */
    met(x: number, y: number, r: number, reach: number): Float64Array;
    /**
     * the place on it nearest to a point: how far along, how far to the right of it
     */
    near(x: number, y: number): Float64Array;
    /**
     * `nodes`: east, north and the radius wanted there (m; 0: `soft`, as wide as fits up to it) of each
     */
    constructor(nodes: Float64Array, soft: number);
    /**
     * how far along each node's bend has its middle, and its radius as laid (0: none)
     */
    nodes(): Float64Array;
    out(): number;
    radii(): Float32Array;
    /**
     * The heights the line's own file has for it (bridges, cuttings), a sample every `step` m, `n` of them; `runs`: each stretch that has any, its first sample and how many, their
     * centimetres one stretch after another in `cm`. `at` tells them after the bend: not a number where the line lies on the ground
     */
    rise(step: number, n: number, runs: Uint32Array, cm: Int32Array): void;
    /**
     * The line as the road chunks hold their railway: runs cut at the chunks' borders (`chunk` m a side, the first's corner at `x0`, `y0`), a point every 4 m, `gaps` (from, to along it)
     * left out. Each run: its chunk (i, j), how many points, then each point from the chunk's middle (`q` m a unit)
     */
    runs(x0: number, y0: number, chunk: number, q: number, gaps: Float64Array): Int32Array;
    /**
     * its first sample, then centimetres from the one before (x, y) of each after it: as the track's file has it
     */
    samples(): Int32Array;
    /**
     * A train's service on it: how fast it goes (m/s: the line's own speed `most`, km/h, held to its tightest bend) and where it stops, in order: its stations and stops
     * (`at`), or one end and the other where it has fewer than two of them. It keeps to the longest stretch with no rails taken up (`gaps`), its own half-length clear of
     * both ends; none on a stretch too short to run on
     */
    service(most: number, gaps: Float64Array, at: Float64Array): Float64Array;
}

/**
 * the saloon made at load: both cars' shells, Kobina's seats with the light each stands in, the maps the sun is stopped by (saloon.rs)
 */
export class SaloonMaker {
    free(): void;
    [Symbol.dispose](): void;
    mask(): Uint8Array;
    /**
     * `seats`: public/textures/seats.bin
     */
    constructor(seats: Uint8Array);
    seat_indices(k: number): Uint32Array;
    seat_light(kind: number): Uint8Array;
    seat_normals(k: number): Int8Array;
    seat_places(k: number): Float32Array;
    seat_uvs(k: number): Uint16Array;
    /**
     * the seats alone: the rest is in the pack
     */
    static seats_only(seats: Uint8Array): SaloonMaker;
    shell(red: boolean, level: number): Model[];
    tops(): Uint8Array;
}

/**
 * which seats are drawn this frame, at which level (saloon.rs `Pick`); read where it lies
 */
export class SeatPick {
    free(): void;
    [Symbol.dispose](): void;
    begin(): void;
    car(red: boolean, door_l: number, door_r: number, lit: boolean): void;
    count(k: number): number;
    eye(): number;
    /**
     * where the page writes the car's matrix, the view's six planes, and the eye with the three levels' ends
     */
    matrix(): number;
    constructor();
    places(k: number): number;
    planes(): number;
    /**
     * how many of a kind both cars hold
     */
    seats(kind: number): number;
    states(k: number): number;
}

/**
 * The pieces standing along the lines, sorted each time the eye has moved a metre (or a crossing works) into what is drawn: each sort's near ones, its far ones, none past `reach`
 */
export class SideSet {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where sort `k`'s begin, near (0) or far (1)
     */
    at(k: number, level: number): number;
    counts(): number;
    /**
     * how many of sort `k` there can be
     */
    most(k: number): number;
    /**
     * rows of eight: its sort, east, up, north, heading (rad from east), what drives it (-1 nothing, -2 always lit, else k: crossing k, or 10000 + k: signal k), its words' cell, 0
     */
    constructor(rows: Float64Array, sorts: number);
    /**
     * whether anything is to be drawn anew: twenty numbers each (its matrix; booms' fall, lamps' time, words' cell, 0), sort by sort, near then far
     */
    step(x: number, y: number, z: number, near: number, reach: number, life: LineLife): boolean;
}

export class Stage {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the drive to the road with it (approach.rs), for a station turned `a`
     */
    approach(d: Approach, a: number): void;
    beds(): Float32Array;
    indices(): Uint32Array;
    /**
     * its lamps' heads (x, y, z in the station's own way), and its beds as station.json has them
     */
    lamps(): Float32Array;
    light(): Uint8Array;
    /**
     * `mid`: how far along the line its middle is; `half` its length, `wide` its width past the building; `side` 1 right of the line, -1 left; `rails`: the rails' top every 2 m, less the
     * station's own level
     */
    constructor(way: RailWay, mid: number, half: number, side: number, gap: number, wide: number, rails: Float32Array, east: number, north: number, slab: Float32Array);
    normals(): Int8Array;
    places(): Float32Array;
    spots(): Uint16Array;
    tints(): Uint8Array;
}

export class StationWork {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * whether one of `r` round there is in a wall, a counter, a seat
     */
    blocked(x: number, y: number, r: number): boolean;
    /**
     * Who is in the station at `hour`, as the street's simulation takes who stands and sits at the market's stands (accra-sim hawk.rs STAND_F): a clerk at each ticket window, one behind
     * the cafe's counter, people at the machines, on the benches and the seats, and with `wait` along the platform (without: those who board stand there, boarding.rs). Its middle at `e`, `n`, `u`, turned `a`; `key` its people's own, 64 apart
     */
    crowd(e: number, n: number, u: number, a: number, key: number, hour: number, share: number, wait: boolean): Float32Array;
    /**
     * a hand on a door before one (who looks along `fx`, `fy`): whether there was one, 1 opened, 2 shut
     */
    door(x: number, y: number, fx: number, fy: number): number;
    door_near(x: number, y: number, fx: number, fy: number): number;
    /**
     * an eye that flies at `x`, `y`, `z`: the doors open for it as for a walker, and shut after it
     */
    eye(x: number, y: number, z: number): void;
    floor(x: number, y: number): number;
    gate_for(k: number, y: number): void;
    /**
     * a box in each lane whose gate is shut (accra-phys movers.rs MOVER_REC: east, north, its middle's height, half sizes along, up and across, turn, rise, 1 there or 0 not), for a
     * station as `solids` has it: nobody walks through a gate that has not let them
     */
    gates(e: number, n: number, u: number, a: number): Float64Array;
    heard(): number;
    kinds(): Uint8Array;
    /**
     * which lanes stand open, as bits
     */
    lanes(): number;
    leaves(): number;
    /**
     * each leaf's place: sixteen floats, three's axes, in the station's own way
     */
    leaves_ptr(): number;
    /**
     * which leaves show red, by their numbers in the list, as bits: a cubicle taken, or shut with the walker in it
     */
    locked(): bigint;
    /**
     * what is in reach and looked at: its number, or -1
     */
    near(x: number, y: number, fx: number, fy: number): number;
    constructor(stops: Float32Array, doors: Float32Array, spots: Float32Array, half: number, wide: number);
    /**
     * a lane's gate opened to one who may pass
     */
    pass(lane: number): void;
    /**
     * The station for its passengers: its middle at `e`, `n`, `u`, turned `a`; `key` its own; `busy` how full it is (0 to 1). Then the gates' line and each lane's middle, how many sliding doors and
     * where, the plan's columns, rows, first corner and square, and of each square the floor's height, or 99 where nobody can stand
     */
    plan(e: number, n: number, u: number, a: number, key: number, hour: number, share: number): Float32Array;
    /**
     * a click along a ray (in the station's own axes): the nearest leaf it meets within `far`. -1 none, 1 opened, 2 shut, 3 slid, 10 and over: a gate of that lane, which is not opened by it
     */
    press(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number;
    /**
     * which lanes are shut fast, as bits
     */
    shut(): number;
    /**
     * the street's people at its doors (accra-sim board.rs): the sliding door `k` held open for one who comes by, or lane `k`'s gate opened to one who stands at `y`
     */
    slide_for(k: number): void;
    /**
     * what of it stops a person or a car in the game (wasm/accra-phys statics.rs PRIM_REC, in the city's metres), for its middle at `e`, `n`, `u`, turned `a` rad: its walls and counters, and its
     * floors as boxes, the slopes in steps of a few centimetres. Its doors are not among them: they open for whoever comes
     */
    solids(e: number, n: number, u: number, a: number): Float32Array;
    /**
     * the doors and gates `dt` on; how many leaves moved
     */
    step(dt: number): number;
    /**
     * a cubicle (the nth of them) taken by somebody, or free again: its door shut and locked
     */
    take(nth: number, on: boolean): void;
    take_heard(): Float32Array;
    /**
     * a walker of `r` round goes `dx`, `dy`: where to, and the floor there; a hinged door walked into swings open before them. `edge`: kept from stepping off the platform
     */
    walk(x: number, y: number, dx: number, dy: number, r: number, edge: boolean): Float32Array;
}

/**
 * what the trains' lamps light this frame (lamps.rs); read where it lies
 */
export class TrainLamps {
    free(): void;
    [Symbol.dispose](): void;
    begin(x: number, y: number, z: number): void;
    car(red: boolean, front: number, lit: boolean, left: number, right: number): void;
    count(): number;
    lights(): number;
    matrix(): number;
    constructor();
}

/**
 * what is heard of a train this frame (sounds.rs); read where it lies
 */
export class TrainSounds {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * where its two cars' matrices go
     */
    cars(): number;
    engines(): number;
    hear(): number;
    level(kind: number, to: number): void;
    constructor();
    /**
     * how long the rails it runs on are, bolted end to end (m); 0: welded
     */
    rails(long: number): void;
    runs(): number;
    shots(): number;
    step(of: Driving, x: number, y: number, z: number, rx: number, ry: number, rz: number, dt: number): number;
    /**
     * the sound `test_names` has at `k`, alone; 99: enough
     */
    test(k: number): void;
}

/**
 * where a train stands and how it is drawn (stand.rs): the page writes `input`, steps, and reads the rest where it lies
 */
export class TrainStand {
    free(): void;
    [Symbol.dispose](): void;
    bogies(): number;
    /**
     * where both cars' matrices go for `door`
     */
    both(): number;
    cars(): number;
    /**
     * the door under the view's (x, y): 8 x the car + the door, -1 none (`cam`: the camera's matrix; its half height a metre off; its width over its height)
     */
    door(of: Driving, cam: Float32Array, x: number, y: number, tall: number, wide: number, reach: number): number;
    input(): number;
    constructor(a: number, b: number, c: number, d: number);
    /**
     * a car whose joint is at one place and whose nose is towards the other: its matrix
     */
    one(x: number, y: number, z: number, tx: number, ty: number, tz: number): number;
    step(): void;
}

/**
 * A train seen from outside: from behind it, or by the cinematic camera (wasm/accra-cine). For its driver and for whoever rides in it
 */
export class TrainView {
    free(): void;
    [Symbol.dispose](): void;
    constructor();
    reset(): void;
    shot(): number;
    /**
     * its middle (three's), the way its driven end points, its speed that way (m/s), its whole length; `look`: the player's own turn, round and up. The camera's matrix goes to `view_ptr`, its field of view (degrees) after it
     */
    step(film: boolean, lands: any, x: number, y: number, z: number, dx: number, dy: number, dz: number, speed: number, long: number, round: number, up: number, zoom: number, dt: number): void;
    view_ptr(): number;
}

export function cab_keys(): string;

export function control_names(): string;

export function control_ranges(): Float32Array;

/**
 * how a crossing is guarded: 0 not at all, 1 half barriers with lights, 2 barriers right across with lights, 3 the old hand barriers, 4 lights alone
 * (a number each in rows of six: kind, boom's length, east, north, heading (rad from east), and 1 where it moves or is lit with the crossing)
 */
export function crossing_gear(way: RailWay, s: number, wide: number, turn: number, guard: number, signs: boolean, stops: boolean, posts: number, away: number, before: number, after: number): Float64Array;

/**
 * The road put down with a crossing, `reach` m each way: a corner every 6 m along so that it lies down on uneven ground. How many corners its ring has, the corners; then each marking: 0 a
 * dash down its middle between one track and the next, 1 a stop line (each comes up on its right: Ghana drives on the right), which side it is on, its number there, and its two ends.
 * `turn` rad from square to the track; `met`: the other tracks along it; `lines` 1: dashes, 2: stop lines
 */
export function crossing_road(x: number, y: number, heading: number, turn: number, wide: number, reach: number, met: Float64Array, lines: number): Float64Array;

/**
 * the desk's words, and its controls' names, ranges and the driver's eye, for the page
 */
export function desk_words(): string;

export function door_names(): string;

export function driver_eye(): Float32Array;

/**
 * how far past its own track a crossing's gates stand, before and after it: beyond tracks laid close beside (up to 30 m). `met`: how far along the road each other track is
 */
export function gates_past(met: Float64Array): Float64Array;

export function lock_words(): string;

/**
 * a piece of track's loose stones: `len` m long, `n` of them (stones.rs)
 */
export function loose_stones(len: number, n: number, seed: number): Mesh;

export function pesa_bogie(joint: boolean, level: number): Model;

/**
 * a car of unit 002 at a level: its solid, then its glass
 */
export function pesa_car(red: boolean, level: number): Model[];

/**
 * the desk's model at a level, then the ink and glass over it
 */
export function pesa_desk(level: number): Model[];

/**
 * what casts a car's shadow: its third level without its panes, so that the sun comes in through them
 */
export function pesa_shell(red: boolean): Model;

/**
 * Where passengers sit, two to each of Kobina's benches: how many, then of each its car (1 the red), x, y to the left, the floor under it, which way it looks (1 the cab), the seat's height; then the floor
 */
export function rider_places(): Float32Array;

/**
 * a trackside piece's model (`kind`), its boom so long, near (0) or far (1)
 */
export function side_piece(kind: number, size: number, level: number): Model;

export function sound_levels(): string;

/**
 * the sounds that can be tried, then the kinds that have a level, a line each
 */
export function sound_tests(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_approach_free: (a: number, b: number) => void;
    readonly __wbg_cabhands_free: (a: number, b: number) => void;
    readonly __wbg_driving_free: (a: number, b: number) => void;
    readonly __wbg_get_planting_ox: (a: number) => number;
    readonly __wbg_get_planting_oz: (a: number) => number;
    readonly __wbg_linelife_free: (a: number, b: number) => void;
    readonly __wbg_linepack_free: (a: number, b: number) => void;
    readonly __wbg_livedesk_free: (a: number, b: number) => void;
    readonly __wbg_mesh_free: (a: number, b: number) => void;
    readonly __wbg_model_free: (a: number, b: number) => void;
    readonly __wbg_pack_free: (a: number, b: number) => void;
    readonly __wbg_planting_free: (a: number, b: number) => void;
    readonly __wbg_platform_free: (a: number, b: number) => void;
    readonly __wbg_railway_free: (a: number, b: number) => void;
    readonly __wbg_saloonmaker_free: (a: number, b: number) => void;
    readonly __wbg_seatpick_free: (a: number, b: number) => void;
    readonly __wbg_set_planting_ox: (a: number, b: number) => void;
    readonly __wbg_set_planting_oz: (a: number, b: number) => void;
    readonly __wbg_sideset_free: (a: number, b: number) => void;
    readonly __wbg_stage_free: (a: number, b: number) => void;
    readonly __wbg_stationwork_free: (a: number, b: number) => void;
    readonly __wbg_trainlamps_free: (a: number, b: number) => void;
    readonly __wbg_trainsounds_free: (a: number, b: number) => void;
    readonly __wbg_trainstand_free: (a: number, b: number) => void;
    readonly __wbg_trainview_free: (a: number, b: number) => void;
    readonly approach_asks: (a: number) => [number, number];
    readonly approach_new: (a: number, b: number) => number;
    readonly approach_on: (a: number, b: number, c: number) => void;
    readonly approach_pieces: (a: number) => [number, number];
    readonly approach_solids: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly approach_spares: (a: number, b: number, c: number) => [number, number];
    readonly cab_keys: () => [number, number];
    readonly cabhands_aim: (a: number, b: number, c: number, d: number) => void;
    readonly cabhands_at: (a: number, b: number, c: number, d: number) => number;
    readonly cabhands_blur: (a: number, b: number) => void;
    readonly cabhands_car_ptr: (a: number) => number;
    readonly cabhands_down: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly cabhands_fov: (a: number) => number;
    readonly cabhands_key: (a: number, b: number, c: number, d: number) => number;
    readonly cabhands_moved: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly cabhands_new: () => number;
    readonly cabhands_said: (a: number, b: number) => [number, number];
    readonly cabhands_seated: (a: number) => number;
    readonly cabhands_sit: (a: number, b: number) => void;
    readonly cabhands_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly cabhands_under: (a: number) => number;
    readonly cabhands_up: (a: number, b: number) => void;
    readonly cabhands_view_ptr: (a: number) => number;
    readonly cabhands_wheel: (a: number, b: number, c: number) => void;
    readonly control_names: () => [number, number];
    readonly control_ranges: () => [number, number];
    readonly crossing_gear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly crossing_road: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly desk_words: () => [number, number];
    readonly door_names: () => [number, number];
    readonly driver_eye: () => [number, number];
    readonly driving_block_ptr: (a: number) => number;
    readonly driving_change_ends: (a: number) => number;
    readonly driving_clock: (a: number, b: number) => void;
    readonly driving_controls_ptr: (a: number) => number;
    readonly driving_derail: (a: number) => void;
    readonly driving_doors_ptr: (a: number) => number;
    readonly driving_engines_on: (a: number) => number;
    readonly driving_events: (a: number) => number;
    readonly driving_help: (a: number, b: number) => void;
    readonly driving_helps: (a: number) => number;
    readonly driving_hint: (a: number) => [number, number];
    readonly driving_ignition: (a: number) => number;
    readonly driving_load: (a: number, b: number, c: number) => number;
    readonly driving_mass: (a: number) => number;
    readonly driving_new: () => number;
    readonly driving_off: (a: number) => number;
    readonly driving_people: (a: number, b: number) => void;
    readonly driving_place: (a: number) => number;
    readonly driving_plan: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly driving_press: (a: number, b: number, c: number) => number;
    readonly driving_rail: (a: number, b: number) => void;
    readonly driving_ready: (a: number) => void;
    readonly driving_rerail: (a: number) => void;
    readonly driving_roll: (a: number, b: number) => void;
    readonly driving_run: (a: number, b: number) => void;
    readonly driving_save: (a: number) => [number, number];
    readonly driving_set: (a: number, b: number, c: number) => void;
    readonly driving_set_due: (a: number, b: number, c: number) => void;
    readonly driving_set_line: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => void;
    readonly driving_set_rails: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly driving_shift: (a: number, b: number) => void;
    readonly driving_stand: (a: number, b: number, c: number) => void;
    readonly driving_struck: (a: number, b: number, c: number) => number;
    readonly driving_thrown: (a: number, b: number, c: number, d: number) => void;
    readonly driving_throws: (a: number, b: number) => number;
    readonly driving_velocity: (a: number) => number;
    readonly gates_past: (a: number, b: number) => [number, number];
    readonly linelife_carry: (a: number, b: number, c: number, d: number) => void;
    readonly linelife_count: (a: number) => number;
    readonly linelife_new: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly linelife_out: (a: number) => number;
    readonly linelife_step: (a: number, b: number, c: number) => void;
    readonly linelife_train: (a: number, b: number, c: number, d: number) => void;
    readonly linepack_chunks: (a: number) => [number, number];
    readonly linepack_first: (a: number) => [number, number];
    readonly linepack_line: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly linepack_long: (a: number) => [number, number];
    readonly linepack_new: () => number;
    readonly linepack_points: (a: number) => [number, number];
    readonly linepack_reach: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly linepack_wide: (a: number) => [number, number];
    readonly livedesk_count: (a: number) => number;
    readonly livedesk_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly livedesk_pick: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly livedesk_place: (a: number, b: number) => [number, number];
    readonly livedesk_screens: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly livedesk_screens_ptr: (a: number) => number;
    readonly livedesk_set_due: (a: number, b: number, c: number) => void;
    readonly livedesk_state: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly livedesk_table: (a: number) => [number, number];
    readonly lock_words: () => [number, number];
    readonly loose_stones: (a: number, b: number, c: number) => number;
    readonly mesh_indices: (a: number) => [number, number];
    readonly mesh_marks: (a: number, b: number) => [number, number];
    readonly mesh_vertices: (a: number) => [number, number];
    readonly model_indices: (a: number) => [number, number];
    readonly model_normals: (a: number) => [number, number];
    readonly model_paint: (a: number) => [number, number];
    readonly model_places: (a: number) => [number, number];
    readonly pack_indices: (a: number, b: number) => [number, number];
    readonly pack_new: (a: number, b: number) => [number, number, number];
    readonly pack_normals: (a: number, b: number) => [number, number];
    readonly pack_paint: (a: number, b: number) => [number, number];
    readonly pack_places: (a: number, b: number) => [number, number];
    readonly pack_plain: (a: number, b: number) => [number, number];
    readonly pesa_bogie: (a: number, b: number) => number;
    readonly pesa_car: (a: number, b: number) => [number, number];
    readonly pesa_desk: (a: number) => [number, number];
    readonly pesa_shell: (a: number) => number;
    readonly planting_cells: (a: number) => [number, number];
    readonly planting_looks: (a: number) => [number, number];
    readonly planting_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => number;
    readonly planting_records: (a: number) => [number, number];
    readonly platform_colours: (a: number) => [number, number];
    readonly platform_indices: (a: number) => [number, number];
    readonly platform_layers: (a: number) => [number, number];
    readonly platform_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => number;
    readonly platform_places: (a: number) => [number, number];
    readonly platform_steel: (a: number) => number;
    readonly railway_along: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly railway_at: (a: number, b: number) => void;
    readonly railway_bed_by: (a: number, b: number, c: number, d: number) => [number, number];
    readonly railway_beside: (a: number, b: number, c: number) => [number, number];
    readonly railway_boxes_by: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly railway_clear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly railway_cross: (a: number, b: number, c: number, d: number) => [number, number];
    readonly railway_drive: (a: number, b: number, c: number) => [number, number];
    readonly railway_length: (a: number) => number;
    readonly railway_met: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly railway_near: (a: number, b: number, c: number) => [number, number];
    readonly railway_new: (a: number, b: number, c: number) => number;
    readonly railway_nodes: (a: number) => [number, number];
    readonly railway_out: (a: number) => number;
    readonly railway_radii: (a: number) => [number, number];
    readonly railway_rise: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly railway_runs: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly railway_samples: (a: number) => [number, number];
    readonly railway_service: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly rider_places: () => [number, number];
    readonly saloonmaker_mask: (a: number) => [number, number];
    readonly saloonmaker_new: (a: number, b: number) => number;
    readonly saloonmaker_seat_indices: (a: number, b: number) => [number, number];
    readonly saloonmaker_seat_light: (a: number, b: number) => [number, number];
    readonly saloonmaker_seat_normals: (a: number, b: number) => [number, number];
    readonly saloonmaker_seat_places: (a: number, b: number) => [number, number];
    readonly saloonmaker_seat_uvs: (a: number, b: number) => [number, number];
    readonly saloonmaker_seats_only: (a: number, b: number) => number;
    readonly saloonmaker_shell: (a: number, b: number, c: number) => [number, number];
    readonly saloonmaker_tops: (a: number) => [number, number];
    readonly seatpick_begin: (a: number) => void;
    readonly seatpick_car: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly seatpick_count: (a: number, b: number) => number;
    readonly seatpick_eye: (a: number) => number;
    readonly seatpick_matrix: (a: number) => number;
    readonly seatpick_new: () => number;
    readonly seatpick_places: (a: number, b: number) => number;
    readonly seatpick_planes: (a: number) => number;
    readonly seatpick_seats: (a: number, b: number) => number;
    readonly seatpick_states: (a: number, b: number) => number;
    readonly side_piece: (a: number, b: number, c: number) => number;
    readonly sideset_at: (a: number, b: number, c: number) => number;
    readonly sideset_counts: (a: number) => number;
    readonly sideset_most: (a: number, b: number) => number;
    readonly sideset_new: (a: number, b: number, c: number) => number;
    readonly sideset_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly sound_levels: () => [number, number];
    readonly sound_tests: () => [number, number];
    readonly stage_approach: (a: number, b: number, c: number) => void;
    readonly stage_beds: (a: number) => [number, number];
    readonly stage_indices: (a: number) => [number, number];
    readonly stage_lamps: (a: number) => [number, number];
    readonly stage_light: (a: number) => [number, number];
    readonly stage_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => number;
    readonly stage_normals: (a: number) => [number, number];
    readonly stage_places: (a: number) => [number, number];
    readonly stage_spots: (a: number) => [number, number];
    readonly stage_tints: (a: number) => [number, number];
    readonly stationwork_blocked: (a: number, b: number, c: number, d: number) => number;
    readonly stationwork_crowd: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly stationwork_door: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly stationwork_door_near: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly stationwork_eye: (a: number, b: number, c: number, d: number) => void;
    readonly stationwork_floor: (a: number, b: number, c: number) => number;
    readonly stationwork_gate_for: (a: number, b: number, c: number) => void;
    readonly stationwork_gates: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly stationwork_heard: (a: number) => number;
    readonly stationwork_kinds: (a: number) => [number, number];
    readonly stationwork_lanes: (a: number) => number;
    readonly stationwork_leaves: (a: number) => number;
    readonly stationwork_leaves_ptr: (a: number) => number;
    readonly stationwork_locked: (a: number) => bigint;
    readonly stationwork_near: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly stationwork_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly stationwork_pass: (a: number, b: number) => void;
    readonly stationwork_plan: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly stationwork_press: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly stationwork_shut: (a: number) => number;
    readonly stationwork_slide_for: (a: number, b: number) => void;
    readonly stationwork_solids: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly stationwork_step: (a: number, b: number) => number;
    readonly stationwork_take: (a: number, b: number, c: number) => void;
    readonly stationwork_take_heard: (a: number) => [number, number];
    readonly stationwork_walk: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly trainlamps_begin: (a: number, b: number, c: number, d: number) => void;
    readonly trainlamps_car: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly trainlamps_count: (a: number) => number;
    readonly trainlamps_lights: (a: number) => number;
    readonly trainlamps_matrix: (a: number) => number;
    readonly trainlamps_new: () => number;
    readonly trainsounds_cars: (a: number) => number;
    readonly trainsounds_engines: (a: number) => number;
    readonly trainsounds_hear: (a: number) => number;
    readonly trainsounds_level: (a: number, b: number, c: number) => void;
    readonly trainsounds_new: () => number;
    readonly trainsounds_rails: (a: number, b: number) => void;
    readonly trainsounds_runs: (a: number) => number;
    readonly trainsounds_shots: (a: number) => number;
    readonly trainsounds_step: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly trainsounds_test: (a: number, b: number) => void;
    readonly trainstand_bogies: (a: number) => number;
    readonly trainstand_both: (a: number) => number;
    readonly trainstand_cars: (a: number) => number;
    readonly trainstand_door: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => number;
    readonly trainstand_input: (a: number) => number;
    readonly trainstand_new: (a: number, b: number, c: number, d: number) => number;
    readonly trainstand_one: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly trainstand_step: (a: number) => void;
    readonly trainview_new: () => number;
    readonly trainview_reset: (a: number) => void;
    readonly trainview_shot: (a: number) => number;
    readonly trainview_step: (a: number, b: number, c: any, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number) => void;
    readonly trainview_view_ptr: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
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
