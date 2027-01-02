/* @ts-self-types="./accra_ground.d.ts" */

export class Blaze {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BlazeFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_blaze_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    ask_ptr() {
        const ret = wasm.blaze_ask_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    bit_ptr() {
        const ret = wasm.blaze_bit_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * an explosion at (x, height, z): `strength` 1 is a car's tank. `slot`: whose, -1 none
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} strength
     * @param {number} slot
     */
    blast(x, y, z, strength, slot) {
        wasm.blaze_blast(this.__wbg_ptr, x, y, z, strength, slot);
    }
    /**
     * @returns {number}
     */
    car_ptr() {
        const ret = wasm.blaze_car_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * petrol alight on the ground, or something small burning by itself: how wide (m), how long (s)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} wide
     * @param {number} secs
     */
    catch(x, y, z, wide, secs) {
        wasm.blaze_catch(this.__wbg_ptr, x, y, z, wide, secs);
    }
    /**
     * everything gone, and the dice thrown from `seed` on (a scrub back in the playground)
     * @param {number} seed
     */
    clear(seed) {
        wasm.blaze_clear(this.__wbg_ptr, seed);
    }
    /**
     * @returns {number}
     */
    cloth_ptr() {
        const ret = wasm.blaze_cloth_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the marks as cloths over the ground (`CLOTH` x `CLOTH` points each), made from now on
     */
    cloths() {
        wasm.blaze_cloths(this.__wbg_ptr);
    }
    /**
     * the eye: place, ahead, right, up (3 each), half the view's width and height (tangents), the sun's way (3), the wind (2), how much a flame's light counts beside the day's (1: night)
     * @returns {number}
     */
    eye_ptr() {
        const ret = wasm.blaze_eye_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the ground's height where there is no terrain (the playground)
     * @param {number} h
     */
    flat(h) {
        wasm.blaze_flat(this.__wbg_ptr, h);
    }
    /**
     * a vehicle that no longer smokes
     * @param {number} slot
     */
    forget(slot) {
        wasm.blaze_forget(this.__wbg_ptr, slot);
    }
    /**
     * @returns {number}
     */
    light_ptr() {
        const ret = wasm.blaze_light_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a mark laid by hand: on the ground (`wall` 0), or on a wall whose way out is (nx, nz)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} reach
     * @param {number} strength
     * @param {number} nx
     * @param {number} nz
     */
    mark(x, y, z, reach, strength, nx, nz) {
        wasm.blaze_mark(this.__wbg_ptr, x, y, z, reach, strength, nx, nz);
    }
    /**
     * @returns {number}
     */
    mark_ptr() {
        const ret = wasm.blaze_mark_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * room for so many puffs, sparks, broken pieces and marks on the ground
     * @param {number} puffs
     * @param {number} sparks
     * @param {number} bits
     * @param {number} marks
     */
    constructor(puffs, sparks, bits, marks) {
        const ret = wasm.blaze_new(puffs, sparks, bits, marks);
        this.__wbg_ptr = ret;
        BlazeFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {GroundTerrain} t
     */
    on(t) {
        _assertClass(t, GroundTerrain);
        wasm.blaze_on(this.__wbg_ptr, t.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.blaze_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    puff_ptr() {
        const ret = wasm.blaze_puff_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    puff_room() {
        const ret = wasm.blaze_puff_room(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * what the books' frames show: for each book its frames' times, how wide each is (m) and how far its middle has risen
     * @param {Float32Array} b
     */
    set_books(b) {
        const ptr0 = passArrayF32ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.blaze_set_books(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * bare metal on the road: where, which way it goes (m/s), how hard (0 .. 1)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} vx
     * @param {number} vz
     * @param {number} hard
     */
    spark(x, y, z, vx, vz, hard) {
        wasm.blaze_spark(this.__wbg_ptr, x, y, z, vx, vz, hard);
    }
    /**
     * @returns {number}
     */
    spark_ptr() {
        const ret = wasm.blaze_spark_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a frame: everything moved on by `dt`, and the lists for the page written
     * @param {number} dt
     */
    step(dt) {
        wasm.blaze_step(this.__wbg_ptr, dt);
    }
    /**
     * what the page found of the lamps' light at the puffs asked about
     * @param {number} a
     * @param {number} b
     */
    told(a, b) {
        wasm.blaze_told(this.__wbg_ptr, a, b);
    }
    /**
     * a vehicle as this snapshot has it: what the page wrote at `car_ptr`
     * @param {number} slot
     */
    vehicle(slot) {
        wasm.blaze_vehicle(this.__wbg_ptr, slot);
    }
}
if (Symbol.dispose) Blaze.prototype[Symbol.dispose] = Blaze.prototype.free;

export class Flagmen {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        FlagmenFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_flagmen_free(ptr, 0);
    }
    /**
     * The places the street simulation is asked the sidewalk's height at (its own walk_raise, so he stands where its walkers do): along the line across the road at his distance from the
     * track, from his spot in the road out past the road's edge
     * @param {number} k
     * @returns {Float32Array}
     */
    asks(k) {
        const ret = wasm.flagmen_asks(this.__wbg_ptr, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * he is there from now on: at his post, or with a train already coming out in the road, flag up
     * @param {number} k
     * @param {boolean} shut
     */
    begin(k, shut) {
        wasm.flagmen_begin(this.__wbg_ptr, k, shut);
    }
    /**
     * his clip has begun again: how far it has carried him along
     * @param {number} k
     * @param {number} z
     */
    clip(k, z) {
        wasm.flagmen_clip(this.__wbg_ptr, k, z);
    }
    /**
     * the men by how far their posts are from a place, nearest first: which, and how far
     * @param {number} x
     * @param {number} y
     * @returns {Float64Array}
     */
    nearest(x, y) {
        const ret = wasm.flagmen_nearest(this.__wbg_ptr, x, y);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a man for each of these crossings
     * @param {RailCrossings} x
     * @param {Uint32Array} at
     */
    constructor(x, at) {
        _assertClass(x, RailCrossings);
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.flagmen_new(x.__wbg_ptr, ptr0, len0);
        this.__wbg_ptr = ret;
        FlagmenFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * He, as last stepped: east, north, his heading, how high over the ground he stands (a raised sidewalk's top on his side of the kerb, the kerb walked down over a stride across its
     * face as the street's walkers do: ped.rs kerb_up), how far his flag is up, eased, how far it is up, what he does, nothing
     * @returns {number}
     */
    out() {
        const ret = wasm.flagmen_out(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The heights there: the first raised one is the kerb's face, he waits 0.6 m in from it on the sidewalk (a narrow one: its middle). No sidewalk: as laid, on the ground
     * @param {number} k
     * @param {Float32Array} up
     */
    raised(k, up) {
        const ptr0 = passArrayF32ToWasm0(up, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.flagmen_raised(this.__wbg_ptr, k, ptr0, len0);
    }
    /**
     * ten numbers a man: his crossing, his post, his place in the road, the way he faces there, at his post, how high the sidewalk is and how far its kerb is from him, how far from the track
     * @returns {Float64Array}
     */
    rows() {
        const ret = wasm.flagmen_rows(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * `dt` s on, his walking clip having carried him to `z` along itself: what he does now (1 sets off walking, 2 is there); `out` then holds him
     * @param {number} k
     * @param {number} dt
     * @param {number} z
     * @param {boolean} shut
     * @returns {number}
     */
    step(k, dt, z, shut) {
        const ret = wasm.flagmen_step(this.__wbg_ptr, k, dt, z, shut);
        return ret;
    }
}
if (Symbol.dispose) Flagmen.prototype[Symbol.dispose] = Flagmen.prototype.free;

/**
 * the ground laid flat under the roads, as the road chunks made it (RoadBed)
 */
export class GroundBed {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundBedFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundbed_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    at(x, y) {
        const ret = wasm.groundbed_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @returns {number}
     */
    corner(i, j) {
        const ret = wasm.groundbed_corner(this.__wbg_ptr, i, j);
        return ret;
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.groundbed_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} ci
     * @param {number} cj
     * @returns {boolean}
     */
    has(ci, cj) {
        const ret = wasm.groundbed_has(this.__wbg_ptr, ci, cj);
        return ret !== 0;
    }
    /**
     * @param {number} x0
     * @param {number} y1
     * @param {number} gx
     * @param {number} gy
     */
    constructor(x0, y1, gx, gy) {
        const ret = wasm.groundbed_new(x0, y1, gx, gy);
        this.__wbg_ptr = ret;
        GroundBedFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a chunk's tile (empty: none)
     * @param {number} ci
     * @param {number} cj
     * @param {Float32Array} z
     */
    set(ci, cj, z) {
        const ptr0 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundbed_set(this.__wbg_ptr, ci, cj, ptr0, len0);
    }
    /**
     * a chunk's tile, a copy (empty: none)
     * @param {number} ci
     * @param {number} cj
     * @returns {Float32Array}
     */
    tile(ci, cj) {
        const ret = wasm.groundbed_tile(this.__wbg_ptr, ci, cj);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) GroundBed.prototype[Symbol.dispose] = GroundBed.prototype.free;

export class GroundKit {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundKitFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundkit_free(ptr, 0);
    }
    /**
     * which of the decks given were long enough to make
     * @returns {Uint8Array}
     */
    built() {
        const ret = wasm.groundkit_built(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    colors() {
        const ret = wasm.groundkit_colors(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.groundkit_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    layers() {
        const ret = wasm.groundkit_layers(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `at`: where it stands (x, y, its heading's cosine and sine, its stretch along u and v), how its levels are scaled,
     * whether it stands where it was laid (its decks then take the pipeline's absolute heights, as the city's do: straight
     * between their points, where the cars on them are), whether its edges are railed, and the height, grade and least
     * length long spans hold (0: none).
     * `decks`: `n` of them, each: number, width, span, layer, lanes, one-way, raised by, points, whether it has absolute
     * heights, then u and v a point, the heights over the ground, the flags, and the absolute heights where it has them
     * @param {GroundTerrain} ground
     * @param {Float64Array} at
     * @param {Float64Array} under
     * @param {Float64Array} decks
     * @param {number} n
     */
    constructor(ground, at, under, decks, n) {
        _assertClass(ground, GroundTerrain);
        const ptr0 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(under, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(decks, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.groundkit_new(ground.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, n);
        this.__wbg_ptr = ret;
        GroundKitFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Uint32Array}
     */
    paint_indices() {
        const ret = wasm.groundkit_paint_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    paint_params() {
        const ret = wasm.groundkit_paint_params(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    paint_positions() {
        const ret = wasm.groundkit_paint_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    paint_uvs() {
        const ret = wasm.groundkit_paint_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.groundkit_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the deck each triangle of the solid is of
     * @returns {Uint16Array}
     */
    tri() {
        const ret = wasm.groundkit_tri(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {number}
     */
    z0() {
        const ret = wasm.groundkit_z0(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) GroundKit.prototype[Symbol.dispose] = GroundKit.prototype.free;

/**
 * the ground as the terrain draws it, on a bed (MeshGround)
 */
export class GroundMesh {
    static __wrap(ptr) {
        const obj = Object.create(GroundMesh.prototype);
        obj.__wbg_ptr = ptr;
        GroundMeshFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundMeshFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundmesh_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    at(x, y, high) {
        const ret = wasm.groundmesh_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @returns {number}
     */
    bare(i, j) {
        const ret = wasm.groundmesh_bare(this.__wbg_ptr, i, j);
        return ret;
    }
    /**
     * @param {number} i
     * @param {number} j
     * @param {boolean} sculpted
     * @returns {number}
     */
    corner(i, j, sculpted) {
        const ret = wasm.groundmesh_corner(this.__wbg_ptr, i, j, sculpted);
        return ret;
    }
    /**
     * Convex polygons (in the room: how many numbers each has, then its x, y pairs; `n` numbers in all) split until
     * each piece lies on the ground as drawn (drape.rs): the answer in the same form; returns its length
     * @param {number} n
     * @param {number} level
     * @param {number} force
     * @param {boolean} fine
     * @param {boolean} high
     * @returns {number}
     */
    drape(n, level, force, fine, high) {
        const ret = wasm.groundmesh_drape(this.__wbg_ptr, n, level, force, fine, high);
        return ret >>> 0;
    }
    /**
     * n x n heights as drawn, `cell` apart from (x0, y1) eastward, its rows southward (the collision's heightfield)
     * @param {number} x0
     * @param {number} y1
     * @param {number} cell
     * @param {number} n
     * @returns {Float32Array}
     */
    field(x0, y1, cell, n) {
        const ret = wasm.groundmesh_field(this.__wbg_ptr, x0, y1, cell, n);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} sculpted
     * @returns {number}
     */
    flat_at(x, y, sculpted) {
        const ret = wasm.groundmesh_flat_at(this.__wbg_ptr, x, y, sculpted);
        return ret;
    }
    /**
     * `n` points' heights (x, y pairs in the room) into the answer, as drawn
     * @param {number} n
     * @param {boolean} high
     */
    heights(n, high) {
        wasm.groundmesh_heights(this.__wbg_ptr, n, high);
    }
    /**
     * where a line needs points to stay on the ground as drawn: how many parameters, in the answer
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @param {boolean} fine
     * @param {boolean} high
     * @returns {number}
     */
    line(x0, y0, x1, y1, fine, high) {
        const ret = wasm.groundmesh_line(this.__wbg_ptr, x0, y0, x1, y1, fine, high);
        return ret >>> 0;
    }
    /**
     * on no bed (`on_bed`: on one)
     * @param {GroundTerrain} t
     */
    constructor(t) {
        _assertClass(t, GroundTerrain);
        const ret = wasm.groundmesh_new(t.__wbg_ptr);
        this.__wbg_ptr = ret;
        GroundMeshFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {GroundTerrain} t
     * @param {GroundBed} b
     * @returns {GroundMesh}
     */
    static on_bed(t, b) {
        _assertClass(t, GroundTerrain);
        _assertClass(b, GroundBed);
        const ret = wasm.groundmesh_on_bed(t.__wbg_ptr, b.__wbg_ptr);
        return GroundMesh.__wrap(ret);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    road_at(x, y, high) {
        const ret = wasm.groundmesh_road_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * the market stands' solids (wasm/accra-trade city_solids: 14 numbers each, the twelfth whether it stands on the
     * ground, the last two its foot) stood on the ground as drawn, from a chunk's centre: src/gen/collide.ts collideStands
     * @param {Float32Array} recs
     * @param {number} cx
     * @param {number} cy
     */
    stand(recs, cx, cy) {
        var ptr0 = passArrayF32ToWasm0(recs, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        wasm.groundmesh_stand(this.__wbg_ptr, ptr0, len0, recs, cx, cy);
    }
}
if (Symbol.dispose) GroundMesh.prototype[Symbol.dispose] = GroundMesh.prototype.free;

/**
 * the ground (TerrainSampler)
 */
export class GroundTerrain {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        GroundTerrainFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_groundterrain_free(ptr, 0);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    bare_at(x, y) {
        const ret = wasm.groundterrain_bare_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    base_at(x, y) {
        const ret = wasm.groundterrain_base_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the beaches' beds under the surf (src/render/water/beach.ts beachRow); empty: none
     * @param {Float64Array} row
     */
    beach(row) {
        const ptr0 = passArrayF64ToWasm0(row, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_beach(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the ground laid flat under the roads, for every height here (none: undefined)
     * @param {GroundBed} b
     */
    bed(b) {
        _assertClass(b, GroundBed);
        wasm.groundterrain_bed(this.__wbg_ptr, b.__wbg_ptr);
    }
    /**
     * a block's chords (sculpt.ts SculptField.chords)
     * @param {number} ci
     * @param {number} cj
     * @returns {Float32Array}
     */
    chords(ci, cj) {
        const ret = wasm.groundterrain_chords(this.__wbg_ptr, ci, cj);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Float64Array} b
     * @param {number} res
     * @param {number} w
     * @param {number} h
     * @param {Int32Array} rows
     * @param {Float32Array} data
     */
    coast(b, res, w, h, rows, data) {
        const ptr0 = passArrayF64ToWasm0(b, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        wasm.groundterrain_coast(this.__wbg_ptr, ptr0, len0, res, w, h, ptr1, len1, ptr2, len2);
    }
    /**
     * @returns {number}
     */
    coast_ptr() {
        const ret = wasm.groundterrain_coast_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    drawn_at(x, y, high) {
        const ret = wasm.groundterrain_drawn_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    fine_off(x, y) {
        const ret = wasm.groundterrain_fine_off(this.__wbg_ptr, x, y);
        return ret !== 0;
    }
    /**
     * the heightmaps changed: what was made from them is made again
     */
    forget() {
        wasm.groundterrain_forget(this.__wbg_ptr);
    }
    /**
     * metres the grading adds (`high`: the ground as it was beside a cutting)
     * @param {number} x
     * @param {number} y
     * @param {boolean} high
     * @returns {number}
     */
    grade_at(x, y, high) {
        const ret = wasm.groundterrain_grade_at(this.__wbg_ptr, x, y, high);
        return ret;
    }
    /**
     * the gradings: four numbers a patch (its corner, its size, in mesh steps), and their three surfaces one after another
     * @param {number} x0
     * @param {number} y1
     * @param {number} res
     * @param {Int32Array} at
     * @param {Float32Array} z
     */
    grade(x0, y1, res, at, z) {
        const ptr0 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.groundterrain_grade(this.__wbg_ptr, x0, y1, res, ptr0, len0, ptr1, len1);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    height_at(x, y) {
        const ret = wasm.groundterrain_height_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * `n` points' heights (x, y pairs in the room) into the answer: heightAt, or with `unsculpted` the ground without the
     * editor's sculpting
     * @param {number} n
     * @param {boolean} unsculpted
     */
    heights(n, unsculpted) {
        wasm.groundterrain_heights(this.__wbg_ptr, n, unsculpted);
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    high_at(x, y) {
        const ret = wasm.groundterrain_high_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the ground laid flat under a chunk's roads (drape.rs level_chunk; empty: nothing moves)
     * @param {number} i0
     * @param {number} j0
     * @param {Uint8Array} mask
     * @returns {Float32Array}
     */
    level_chunk(i0, j0, mask) {
        const ptr0 = passArray8ToWasm0(mask, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.groundterrain_level_chunk(this.__wbg_ptr, i0, j0, ptr0, len0);
        var v2 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v2;
    }
    /**
     * where a heightmap lies (0 the detail one, 1 the ring), so a worker keeps no other copy of it
     * @param {number} which
     * @returns {number}
     */
    map_ptr(which) {
        const ret = wasm.groundterrain_map_ptr(this.__wbg_ptr, which);
        return ret >>> 0;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    natural_at(x, y) {
        const ret = wasm.groundterrain_natural_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * the heightmaps (north-first rows of 16-bit numbers: metres are `off` + n x `step`), each with its bounds (west,
     * south, east, north) and spacing
     * @param {Uint16Array} detail
     * @param {number} dw
     * @param {number} dh
     * @param {Float64Array} db
     * @param {number} dres
     * @param {Uint16Array} ring
     * @param {number} rw
     * @param {number} rh
     * @param {Float64Array} rb
     * @param {number} rres
     * @param {number} off
     * @param {number} step
     */
    constructor(detail, dw, dh, db, dres, ring, rw, rh, rb, rres, off, step) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(db, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rb, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.groundterrain_new(ptr0, len0, dw, dh, ptr1, len1, dres, ptr2, len2, rw, rh, ptr3, len3, rres, off, step);
        this.__wbg_ptr = ret;
        GroundTerrainFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    no_bed() {
        wasm.groundterrain_no_bed(this.__wbg_ptr);
    }
    /**
     * how far off the open sea's shore (x, y) is, m, more than 0 at sea; NaN where the coast's field does not reach
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    offshore(x, y) {
        const ret = wasm.groundterrain_offshore(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * where the last batch's answer lies
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.groundterrain_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the mesh of the beach's rock shelf `k` in at most about `most` vertices (accra-sea rock.rs pack), over the ground without
     * the shelves; empty: there is none
     * @param {number} k
     * @param {number} most
     * @returns {Float32Array}
     */
    rock(k, most) {
        const ret = wasm.groundterrain_rock(this.__wbg_ptr, k, most);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * room for a batch of `n` numbers: where to write them
     * @param {number} n
     * @returns {number}
     */
    room(n) {
        const ret = wasm.groundterrain_room(this.__wbg_ptr, n);
        return ret >>> 0;
    }
    /**
     * rows of a heightmap from `j0` changed
     * @param {number} which
     * @param {number} j0
     * @param {Uint16Array} z
     */
    rows(which, j0, z) {
        const ptr0 = passArray16ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_rows(this.__wbg_ptr, which, j0, ptr0, len0);
    }
    /**
     * @param {number} which
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    sample(which, x, y) {
        const ret = wasm.groundterrain_sample(this.__wbg_ptr, which, x, y);
        return ret;
    }
    /**
     * metres sculpted at (x, y); the highest raise and the deepest cut of any tile so far
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    sculpt_at(x, y) {
        const ret = wasm.groundterrain_sculpt_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @returns {number}
     */
    sculpt_down() {
        const ret = wasm.groundterrain_sculpt_down(this.__wbg_ptr);
        return ret;
    }
    /**
     * the editor's sculpting: its grid of blocks, no block sculpted yet (`gx` 0: no sculpting)
     * @param {number} x0
     * @param {number} y0
     * @param {number} chunk
     * @param {number} gx
     * @param {number} gy
     */
    sculpt(x0, y0, chunk, gx, gy) {
        wasm.groundterrain_sculpt(this.__wbg_ptr, x0, y0, chunk, gx, gy);
    }
    /**
     * a block's tile (empty: not sculpted)
     * @param {number} ci
     * @param {number} cj
     * @param {Float32Array} z
     */
    sculpt_tile(ci, cj, z) {
        const ptr0 = passArrayF32ToWasm0(z, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.groundterrain_sculpt_tile(this.__wbg_ptr, ci, cj, ptr0, len0);
    }
    /**
     * @returns {number}
     */
    sculpt_up() {
        const ret = wasm.groundterrain_sculpt_up(this.__wbg_ptr);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    unsculpted_at(x, y) {
        const ret = wasm.groundterrain_unsculpted_at(this.__wbg_ptr, x, y);
        return ret;
    }
}
if (Symbol.dispose) GroundTerrain.prototype[Symbol.dispose] = GroundTerrain.prototype.free;

/**
 * inland water (water.worker.ts InlandAssets): the cells the ground's classes call water, where the ground is not below sea level
 * (that is the sea's) and not the open coast's beach (cells the 10 m land cover calls water there are surf)
 */
export class InlandMaps {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        InlandMapsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_inlandmaps_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    cells() {
        const ret = wasm.inlandmaps_cells(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint16Array}
     */
    level_coarse() {
        const ret = wasm.inlandmaps_level_coarse(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    level() {
        const ret = wasm.inlandmaps_level(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    look() {
        const ret = wasm.inlandmaps_look(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `classes` over `g` (cells a row, rows, west, north, size, east, south); `detail` over `dg`, metres as `off` + n x `step`; the
     * coast field's rows and numbers over `cg` (none: empty); `bodies`: x, y, level (NaN: none), area, look (0: its name does
     * not say) each; `rings`: their outlines, one after another: level, how many points, x and y each (none: empty); `levels`: x, y,
     * level each, the editor's; `own`: see own_looks
     * @param {Uint8Array} classes
     * @param {Float64Array} g
     * @param {Uint16Array} detail
     * @param {Float64Array} dg
     * @param {number} off
     * @param {number} step
     * @param {Int32Array} coast_rows
     * @param {Float32Array} coast
     * @param {Float64Array} cg
     * @param {Float64Array} bodies
     * @param {Float64Array} rings
     * @param {Float64Array} levels
     * @param {Float64Array} own
     */
    constructor(classes, g, detail, dg, off, step, coast_rows, coast, cg, bodies, rings, levels, own) {
        const ptr0 = passArray8ToWasm0(classes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(g, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(dg, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(coast_rows, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF32ToWasm0(coast, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF64ToWasm0(cg, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArrayF64ToWasm0(bodies, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArrayF64ToWasm0(rings, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        const ptr9 = passArrayF64ToWasm0(levels, wasm.__wbindgen_malloc);
        const len9 = WASM_VECTOR_LEN;
        const ptr10 = passArrayF64ToWasm0(own, wasm.__wbindgen_malloc);
        const len10 = WASM_VECTOR_LEN;
        const ret = wasm.inlandmaps_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, off, step, ptr4, len4, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9, ptr10, len10);
        this.__wbg_ptr = ret;
        InlandMapsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float64Array}
     */
    range() {
        const ret = wasm.inlandmaps_range(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    shore() {
        const ret = wasm.inlandmaps_shore(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * at half the classes' resolution, then halved again and again down to one, one after another
     * @returns {Uint16Array}
     */
    wet() {
        const ret = wasm.inlandmaps_wet(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
}
if (Symbol.dispose) InlandMaps.prototype[Symbol.dispose] = InlandMaps.prototype.free;

export class Lakes {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        LakesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_lakes_free(ptr, 0);
    }
    /**
     * how high the water stands at a place, m (NaN: none there). Of two outlines round it the smaller's: a pond in a salt works
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    level(x, y) {
        const ret = wasm.lakes_level(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * one after another a water: its level (m), how many points, each x east and y north
     * @param {Float64Array} rows
     */
    constructor(rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.lakes_new(ptr0, len0);
        this.__wbg_ptr = ret;
        LakesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) Lakes.prototype[Symbol.dispose] = Lakes.prototype.free;

export class Pond {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PondFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pond_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    bed() {
        const ret = wasm.pond_bed(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    faces() {
        const ret = wasm.pond_faces(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    hole() {
        const ret = wasm.pond_hole(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * `line`: x east, y north, one after another; `width` over 0: a river along them, else they are an outline. `depth` of the bed under
     * the ground, `slope` how steeply it falls from the bank, `level` the water's height (all from the ground, m; the level is negative)
     * @param {Float64Array} line
     * @param {number} width
     * @param {number} depth
     * @param {number} slope
     * @param {number} level
     * @param {number} ground
     */
    constructor(line, width, depth, slope, level, ground) {
        const ptr0 = passArrayF64ToWasm0(line, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pond_new(ptr0, len0, width, depth, slope, level, ground);
        this.__wbg_ptr = ret;
        PondFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        const ret = wasm.pond_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * its corners are the bed's: the page lays them at the water's level
     * @returns {Uint32Array}
     */
    water() {
        const ret = wasm.pond_water(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Pond.prototype[Symbol.dispose] = Pond.prototype.free;

/**
 * the crossings for the page's side (src/rail/crossings.ts Crossings)
 */
export class RailCrossings {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RailCrossingsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_railcrossings_free(ptr, 0);
    }
    /**
     * @returns {Float64Array}
     */
    boxes() {
        const ret = wasm.railcrossings_boxes(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} i
     * @param {number} s
     * @returns {Float64Array}
     */
    dir(i, s) {
        const ret = wasm.railcrossings_dir(this.__wbg_ptr, i, s);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    drop_at(x, y) {
        const ret = wasm.railcrossings_drop_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    lift_at(x, y) {
        const ret = wasm.railcrossings_lift_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * @param {Float64Array} f
     * @param {number} n
     */
    constructor(f, n) {
        const ptr0 = passArrayF64ToWasm0(f, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.railcrossings_new(ptr0, len0, n);
        this.__wbg_ptr = ret;
        RailCrossingsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @param {number} x
     * @param {number} y
     * @param {number} pad
     * @returns {boolean}
     */
    on_track(x, y, pad) {
        const ret = wasm.railcrossings_on_track(this.__wbg_ptr, x, y, pad);
        return ret !== 0;
    }
    /**
     * @param {number} i
     * @param {number} s
     * @param {number} d
     * @returns {Float64Array}
     */
    point(i, s, d) {
        const ret = wasm.railcrossings_point(this.__wbg_ptr, i, s, d);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * eight numbers a crossing: the road's extent (a, b), the skew, how far the table reaches, its middle, half the road's
     * extent along the track, how long before a train it is shut
     * @returns {Float64Array}
     */
    rows() {
        const ret = wasm.railcrossings_rows(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @param {number} i
     * @returns {Float64Array}
     */
    strip(i) {
        const ret = wasm.railcrossings_strip(this.__wbg_ptr, i);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * ten numbers a crossing for the street's graph (wasm/accra-sim graph.rs set_fine): its box, and its strip of track, where the
     * sidewalks stop: the middle, the way there, half its length, half its width
     * @returns {Float32Array}
     */
    strips() {
        const ret = wasm.railcrossings_strips(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the crossings whose middle is in the box
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @returns {Uint32Array}
     */
    within(x0, y0, x1, y1) {
        const ret = wasm.railcrossings_within(this.__wbg_ptr, x0, y0, x1, y1);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) RailCrossings.prototype[Symbol.dispose] = RailCrossings.prototype.free;

/**
 * the sea bed in both heightmaps, and what the renderers make of them (water.worker.ts SeaBedAssets)
 */
export class SeaBedMaps {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaBedMapsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seabedmaps_free(ptr, 0);
    }
    /**
     * @param {number} which
     * @returns {Uint16Array}
     */
    beds(which) {
        const ret = wasm.seabedmaps_beds(this.__wbg_ptr, which);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    detail() {
        const ret = wasm.seabedmaps_detail(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * as SeaExtent's; `shape`: depth, edge, falloff, taper, or empty: the bed as it is
     * @param {Uint16Array} detail
     * @param {Float64Array} dg
     * @param {Uint16Array} ring
     * @param {Float64Array} rg
     * @param {number} off
     * @param {number} step
     * @param {Float64Array} pts
     * @param {Float64Array} shape
     */
    constructor(detail, dg, ring, rg, off, step, pts, shape) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(dg, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rg, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(shape, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ret = wasm.seabedmaps_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, off, step, ptr4, len4, ptr5, len5);
        this.__wbg_ptr = ret;
        SeaBedMapsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    nodes() {
        const ret = wasm.seabedmaps_nodes(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    ring() {
        const ret = wasm.seabedmaps_ring(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * the rows that hold sea: the detail grid's first and one after its last, the ring's
     * @returns {Uint32Array}
     */
    rows() {
        const ret = wasm.seabedmaps_rows(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * (0: the detail grid's, 1: the ring's)
     * @param {number} which
     * @returns {Uint16Array}
     */
    slopes(which) {
        const ret = wasm.seabedmaps_slopes(this.__wbg_ptr, which);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
}
if (Symbol.dispose) SeaBedMaps.prototype[Symbol.dispose] = SeaBedMaps.prototype.free;

/**
 * the sea's extent made into what each part of the game reads (water.worker.ts SeaAssets)
 */
export class SeaExtent {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SeaExtentFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_seaextent_free(ptr, 0);
    }
    /**
     * @returns {Uint16Array}
     */
    bed_detail() {
        const ret = wasm.seaextent_bed_detail(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint16Array}
     */
    bed_ring() {
        const ret = wasm.seaextent_bed_ring(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    mask() {
        const ret = wasm.seaextent_mask(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * `detail` (empty: no beds are asked for) and `ring`, the heightmaps, with their grids (cells a row, rows, west, north, size);
     * metres are `off` + n x `step`; `pts`: the extent (x, y each), empty: the default
     * @param {Uint16Array} detail
     * @param {Float64Array} dg
     * @param {Uint16Array} ring
     * @param {Float64Array} rg
     * @param {number} off
     * @param {number} step
     * @param {Float64Array} pts
     */
    constructor(detail, dg, ring, rg, off, step, pts) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(dg, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rg, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.seaextent_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, off, step, ptr4, len4);
        this.__wbg_ptr = ret;
        SeaExtentFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Uint8Array}
     */
    nodes() {
        const ret = wasm.seaextent_nodes(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    ring() {
        const ret = wasm.seaextent_ring(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
}
if (Symbol.dispose) SeaExtent.prototype[Symbol.dispose] = SeaExtent.prototype.free;

export class StreetGround {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        StreetGroundFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_streetground_free(ptr, 0);
    }
    /**
     * a bridge (src/bridges/path.ts Stations): what each station has (`Line`), and its road's reach left and right
     * @param {Float64Array} x
     * @param {Float64Array} y
     * @param {Float64Array} z
     * @param {Float64Array} z0
     * @param {Float64Array} nx
     * @param {Float64Array} ny
     * @param {number} el
     * @param {number} er
     */
    bridge(x, y, z, z0, nx, ny, el, er) {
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
        wasm.streetground_bridge(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, el, er);
    }
    /**
     * the level crossings' tables a road rises onto
     * @param {RailCrossings} x
     */
    crossings(x) {
        _assertClass(x, RailCrossings);
        wasm.streetground_crossings(this.__wbg_ptr, x.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    high_ptr() {
        const ret = wasm.streetground_high_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {GroundMesh} g
     */
    constructor(g) {
        _assertClass(g, GroundMesh);
        const ret = wasm.streetground_new(g.__wbg_ptr);
        this.__wbg_ptr = ret;
        StreetGroundFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * The editor's street paths, as points (east, north, height) or as lines in the graphics card's order (east, height, -north):
     * the heights left to the ground, whose places are listed at the end (their number last), given with a crossing's table; a
     * height of -1000 and a little is that much over the ground (a walker on a raised sidewalk). Returns how much is the answer
     * @param {Float32Array} raw
     * @param {boolean} lines
     * @returns {number}
     */
    paths(raw, lines) {
        var ptr0 = passArrayF32ToWasm0(raw, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.streetground_paths(this.__wbg_ptr, ptr0, len0, raw, lines);
        return ret >>> 0;
    }
    /**
     * all the bridges given: which are over each cell
     */
    ready() {
        wasm.streetground_ready(this.__wbg_ptr);
    }
    /**
     * `n` points of roads made what they stand on: each brings its own height (NaN: it is on the ground), or with `bare` none does
     * @param {number} n
     * @param {boolean} bare
     */
    road(n, bare) {
        wasm.streetground_road(this.__wbg_ptr, n, bare);
    }
    /**
     * room for `n` points; where to write them, and where their heights are read
     * @param {number} n
     */
    room(n) {
        wasm.streetground_room(this.__wbg_ptr, n);
    }
    /**
     * `n` points on the ground as drawn
     * @param {number} n
     */
    stand(n) {
        wasm.streetground_stand(this.__wbg_ptr, n);
    }
    /**
     * The same for stations of roads, three points each: left, right, centre. A bridge is level across, so where the centre's own
     * height is not the one it gets, both edges have the centre's: they lie beside the deck, where the lanes' own record has the
     * height from before the bridge was changed. (What it gets is rounded to be kept and its own is not, so nearly every deck is
     * made level, a bridge's or not; as the TypeScript had it, and the record is level across too)
     * @param {number} n
     */
    stations(n) {
        wasm.streetground_stations(this.__wbg_ptr, n);
    }
    /**
     * @returns {number}
     */
    x_ptr() {
        const ret = wasm.streetground_x_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    y_ptr() {
        const ret = wasm.streetground_y_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    z_ptr() {
        const ret = wasm.streetground_z_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) StreetGround.prototype[Symbol.dispose] = StreetGround.prototype.free;

export class Timetable {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TimetableFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_timetable_free(ptr, 0);
    }
    /**
     * the next `n` calls at the stop nearest to `at` m: for each when it arrives, when it leaves, and which way it goes on (1 up its route, -1 down it)
     * @param {number} i
     * @param {number} at
     * @param {number} t
     * @param {number} n
     * @returns {Float64Array}
     */
    calls(i, at, t, n) {
        const ret = wasm.timetable_calls(this.__wbg_ptr, i, at, t, n);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {number}
     */
    count() {
        const ret = wasm.timetable_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * how far open its doors are at `t` (0 to 1): from 2 s after it stops, shut 3 s before it goes, two seconds each way. Running: 0
     * @param {number} i
     * @param {number} t
     * @returns {number}
     */
    doors(i, t) {
        const ret = wasm.timetable_doors(this.__wbg_ptr, i, t);
        return ret;
    }
    /**
     * @returns {Uint8Array}
     */
    flags() {
        const ret = wasm.timetable_flags(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * train `i` is driven by the player: where it is and how fast (m/s, up its route), in place of its timetable; none (-1): all as timed
     * @param {number} i
     * @param {number} s
     * @param {number} v
     */
    hold(i, s, v) {
        wasm.timetable_hold(this.__wbg_ptr, i, s, v);
    }
    /**
     * the routes' trains (routes.json's order, then the lines' drawn in the editor; each its gauge, samples, its speed in m/s, how many stations, and their places in m; `step` m a sample). No speed
     * (0): 002 at the line's, 100 km/h, the second on the old line held to 50; the joint is kept a train's half-length from the ends
     * @param {number} step
     * @param {Float64Array} rows
     */
    constructor(step, rows) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.timetable_new(step, ptr0, len0);
        this.__wbg_ptr = ret;
        TimetableFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * where train `i`'s joint is along its route at `t` (s on the scene's clock)
     * @param {number} i
     * @param {number} t
     * @returns {number}
     */
    place(i, t) {
        const ret = wasm.timetable_place(this.__wbg_ptr, i, t);
        return ret;
    }
    /**
     * The crossings' flags at `t` (1: a train is coming within the crossing's warning, is on it or has not cleared it; 2: and is within NEAR seconds of it, or on it); true if any changed. It is on the
     * road from its nose at `rs - half` until its tail is past `rs + half`, 2 m more each way (a point at `rs` alone opened a wide road, Beach Road's 28 m, with the train's tail on half of it).
     * Its sweep from now to `warn` seconds on is taken: it never turns round inside one (it stands at an end for TURN s)
     * @param {number} t
     * @returns {boolean}
     */
    step(t) {
        const ret = wasm.timetable_step(this.__wbg_ptr, t);
        return ret !== 0;
    }
    /**
     * when it next stands at each of its stops (s on the scene's clock, the nearest such time not yet over), in its stops' order; and how long a stop is at the least
     * @param {number} i
     * @returns {Float64Array}
     */
    stops(i) {
        const ret = wasm.timetable_stops(this.__wbg_ptr, i);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the crossings to shut: each its route (-1: no train runs), the road's middle along it (m), half the road's extent along the track, how long before a train it is shut (s)
     * @param {Int16Array} route
     * @param {Float64Array} rs
     * @param {Float32Array} half
     * @param {Float32Array} warn
     */
    watch(route, rs, half, warn) {
        const ptr0 = passArray16ToWasm0(route, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(rs, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(half, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(warn, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.timetable_watch(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * the way it goes then (1 up its route, -1 down it); standing, the way it will leave
     * @param {number} i
     * @param {number} t
     * @returns {number}
     */
    way(i, t) {
        const ret = wasm.timetable_way(this.__wbg_ptr, i, t);
        return ret;
    }
}
if (Symbol.dispose) Timetable.prototype[Symbol.dispose] = Timetable.prototype.free;

export class TrackPick {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrackPickFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trackpick_free(ptr, 0);
    }
    /**
     * A line of the file: `head` its gauge, length, first sample (x, y), band, steel and gone; `dx`, `dy` centimetres from the
     * sample before; `up` its lifted stretches (first sample, how many, their centimetres); `kinds` (first sample, kind) and
     * `cuts` (from, to in m) by stretch
     * @param {Float64Array} head
     * @param {Int32Array} dx
     * @param {Int32Array} dy
     * @param {Int32Array} up
     * @param {Float64Array} kinds
     * @param {Float64Array} cuts
     */
    add(head, dx, dy, up, kinds, cuts) {
        const ptr0 = passArrayF64ToWasm0(head, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(dx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(dy, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(up, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(kinds, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArrayF64ToWasm0(cuts, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.trackpick_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the rows already filled that a box, grown by `pad`, touches, filled again (their ground changed); how many
     * @param {number} x0
     * @param {number} y0
     * @param {number} x1
     * @param {number} y1
     * @param {number} pad
     * @param {boolean} feet
     * @returns {number}
     */
    again(x0, y0, x1, y1, pad, feet) {
        const ret = wasm.trackpick_again(this.__wbg_ptr, x0, y0, x1, y1, pad, feet);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    counts() {
        const ret = wasm.trackpick_counts(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    data_ptr() {
        const ret = wasm.trackpick_data_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    feet_ptr() {
        const ret = wasm.trackpick_feet_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * every line is in: the pieces by cell; how many rows
     * @returns {number}
     */
    made() {
        const ret = wasm.trackpick_made(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the rows the last call filled; their samples, and the feet of their ballast (ROW x 4 numbers a row)
     * @returns {Uint32Array}
     */
    needed() {
        const ret = wasm.trackpick_needed(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {GroundTerrain} t
     * @param {RailCrossings | null} [crossings]
     */
    constructor(t, crossings) {
        _assertClass(t, GroundTerrain);
        let ptr0 = 0;
        if (!isLikeNone(crossings)) {
            _assertClass(crossings, RailCrossings);
            ptr0 = crossings.__destroy_into_raw();
        }
        const ret = wasm.trackpick_new(t.__wbg_ptr, ptr0);
        this.__wbg_ptr = ret;
        TrackPickFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the batches' arrays, one after another (BATCHES x 3 x CAP x 4)
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.trackpick_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The pieces within `far` of the camera (its height over its own ground `agl`) into the batches, positions from (ox, oy): level 0 within `near`, 1 within `mid`,
     * 2 within `far`, the loose stones within `stones`; and the rows they need that no pick had yet, filled (`needed`)
     * @param {number} cx
     * @param {number} cy
     * @param {number} cz
     * @param {number} agl
     * @param {number} ox
     * @param {number} oy
     * @param {number} near
     * @param {number} mid
     * @param {number} far
     * @param {number} stones
     */
    pick(cx, cy, cz, agl, ox, oy, near, mid, far, stones) {
        wasm.trackpick_pick(this.__wbg_ptr, cx, cy, cz, agl, ox, oy, near, mid, far, stones);
    }
}
if (Symbol.dispose) TrackPick.prototype[Symbol.dispose] = TrackPick.prototype.free;

/**
 * a piece for the page, read once
 */
export class TrackPiece {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TrackPieceFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_trackpiece_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    colours() {
        const ret = wasm.trackpiece_colours(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * (no piece has 65,536 corners: checked here)
     * @returns {Uint16Array}
     */
    index() {
        const ret = wasm.trackpiece_index(this.__wbg_ptr);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    marks() {
        const ret = wasm.trackpiece_marks(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {boolean} old
     * @param {number} lod
     */
    constructor(old, lod) {
        const ret = wasm.trackpiece_new(old, lod);
        this.__wbg_ptr = ret;
        TrackPieceFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        const ret = wasm.trackpiece_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    places() {
        const ret = wasm.trackpiece_places(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) TrackPiece.prototype[Symbol.dispose] = TrackPiece.prototype.free;

export class Tyres {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TyresFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_tyres_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    ask_ptr() {
        const ret = wasm.tyres_ask_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Where each tyre of the `n` vehicles written stands (`ox`, `oy`: the snapshot's own origin, `time` its clock), and
     * the height of the ground there; how many the page is to tell of (`ask`: five numbers each), or -1 for a snapshot
     * already seen
     * @param {number} n
     * @param {number} ox
     * @param {number} oy
     * @param {number} time
     * @returns {number}
     */
    feet(n, ox, oy, time) {
        const ret = wasm.tyres_feet(this.__wbg_ptr, n, ox, oy, time);
        return ret;
    }
    /**
     * room for so many marks and puffs (0: none of them), and whether the grass shows the wear
     * @param {number} seg_cap
     * @param {number} puff_cap
     * @param {boolean} grass
     */
    constructor(seg_cap, puff_cap, grass) {
        const ret = wasm.tyres_new(seg_cap, puff_cap, grass);
        this.__wbg_ptr = ret;
        TyresFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the ground the tyres stand on (none given: its height is asked of the page with the rest, for every tyre)
     * @param {GroundTerrain} t
     */
    on(t) {
        _assertClass(t, GroundTerrain);
        wasm.tyres_on(this.__wbg_ptr, t.__wbg_ptr);
    }
    /**
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.tyres_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    puff_ptr() {
        const ret = wasm.tyres_puff_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The tyres `feet` found, with what the page told of them: marks, puffs and wear begun at `now` (s on the page's clock)
     * @param {number} now
     */
    roll(now) {
        wasm.tyres_roll(this.__wbg_ptr, now);
    }
    /**
     * @returns {number}
     */
    seg_ptr() {
        const ret = wasm.tyres_seg_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the vehicle models: five numbers each (front axle, rear axle, radius, half track, there or not), by their place
     * @param {Float64Array} m
     */
    set_models(m) {
        const ptr0 = passArrayF64ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.tyres_set_models(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * where the page writes the vehicles' records, and where the rings, the questions, the wear's map and the answers lie
     * @returns {number}
     */
    veh_ptr() {
        const ret = wasm.tyres_veh_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * The grass's wear, once a frame with where the player is (three.js x, z) and the page's clock: laid again round them,
     * from the worn segments still kept, when they have gone RELAY m from its middle; which rows to send is in the answers.
     * (Round them, always: the TypeScript laid it round the oldest worn segment when that was further off than RELAY, so
     * the grass by the player lost its wear and the map was laid again every frame)
     * @param {number} x
     * @param {number} z
     * @param {number} now
     */
    wear(x, z, now) {
        wasm.tyres_wear(this.__wbg_ptr, x, z, now);
    }
    /**
     * @returns {number}
     */
    wear_ptr() {
        const ret = wasm.tyres_wear_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * tracks broken at each change of ground, as they were: for the proof against the TypeScript alone
     */
    with_gaps() {
        wasm.tyres_with_gaps(this.__wbg_ptr);
    }
}
if (Symbol.dispose) Tyres.prototype[Symbol.dispose] = Tyres.prototype.free;

export class WaterSeen {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WaterSeenFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_waterseen_free(ptr, 0);
    }
    /**
     * whether the camera is in one of those boxes, over it, or in a square beside one (off the map too): there it is not asked, the water is seen
     * @returns {boolean}
     */
    by_the_sea() {
        const ret = wasm.waterseen_by_the_sea(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * where the page writes the frame's camera (CAM numbers)
     * @returns {number}
     */
    cam_ptr() {
        const ret = wasm.waterseen_cam_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the sea's extent on the ring heightmap's grid: 1 inside (empty: everywhere)
     * @param {Uint8Array} mask
     */
    extent(mask) {
        const ptr0 = passArray8ToWasm0(mask, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.waterseen_extent(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * the inland water's coarse grid of looks, and how many looks there are
     * @param {Uint8Array} grid
     * @param {number} w
     * @param {number} h
     * @param {number} cell
     * @param {number} x0
     * @param {number} y1
     * @param {number} looks
     */
    inland(grid, w, h, cell, x0, y1, looks) {
        const ptr0 = passArray8ToWasm0(grid, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.waterseen_inland(this.__wbg_ptr, ptr0, len0, w, h, cell, x0, y1, looks);
    }
    /**
     * whether inland water can be in view within `range` m: how much of each look, near water counting for more
     * @param {number} range
     * @returns {boolean}
     */
    inland_seen(range) {
        const ret = wasm.waterseen_inland_seen(this.__wbg_ptr, range);
        return ret !== 0;
    }
    /**
     * how much of each look was in view at the last `inland_seen` (`inland`'s count of numbers)
     * @returns {number}
     */
    looks_ptr() {
        const ret = wasm.waterseen_looks_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {GroundTerrain} t
     */
    constructor(t) {
        _assertClass(t, GroundTerrain);
        const ret = wasm.waterseen_new(t.__wbg_ptr);
        this.__wbg_ptr = ret;
        WaterSeenFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Where the sea and its shore can show, as boxes (min x, y, z, max x, y, z; three's axes), for whether any of it is seen
     * (src/render/gpuocean/seaSeen.ts; Quality.seaHide): squares of LEAF m wherever some of one is sea or shore as `sea` has them, four in one as far as they go, to
     * 512 m. As high as the waves and the swash stand, and a little wider.
     * The whole map is a tenth of a second: it is done in `parts` calls, one a frame, and nothing is told before the last
     * @param {number} wash
     * @param {number} parts
     * @returns {Float32Array | undefined}
     */
    sea_boxes(wash, parts) {
        const ret = wasm.waterseen_sea_boxes(this.__wbg_ptr, wash, parts);
        let v1;
        if (ret[0] !== 0) {
            v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
            wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        }
        return v1;
    }
    /**
     * whether the sea can be in view within `range` m. Below sea level on the ring heightmap and inside the extent is sea,
     * and so is the shore itself, up to `wash` m up the beach from its waterline: the ring's cells are as wide as a beach
     * @param {number} range
     * @param {number} wash
     * @returns {boolean}
     */
    sea(range, wash) {
        const ret = wasm.waterseen_sea(this.__wbg_ptr, range, wash);
        return ret !== 0;
    }
}
if (Symbol.dispose) WaterSeen.prototype[Symbol.dispose] = WaterSeen.prototype.free;

/**
 * How sharp each node's edge is after a reshape (0 natural .. 1 sharp). A node kept keeps its own: by its index when as
 * many nodes are left (a drag, a move, a turn), else by its place. A new one (put on the line, a corner rounded, rings
 * merged) takes that of the old outline where it lies, which passes from each node's to the next's; off the old outline,
 * the nearer node's.
 * @param {Float64Array} old
 * @param {Float64Array} levels
 * @param {Float64Array} _new
 * @returns {Float64Array}
 */
export function carry_edges(old, levels, _new) {
    const ptr0 = passArrayF64ToWasm0(old, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(levels, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(_new, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.carry_edges(ptr0, len0, ptr1, len1, ptr2, len2);
    var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v4;
}

/**
 * the coast field's distance to the waterline alone, in half floats: beyond what is stored, far off on the side it is on
 * (terrainMaps.ts coastTexels' first channel)
 * @param {Int32Array} rows
 * @param {Float32Array} data
 * @param {number} w
 * @param {number} h
 * @returns {Uint16Array}
 */
export function coast_distance(rows, data, w, h) {
    const ptr0 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(data, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.coast_distance(ptr0, len0, ptr1, len1, w, h);
    var v3 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v3;
}

/**
 * The flag: its stick (eight sides, `foot` to `top`, `r` at its top and a little more at its foot) and its cloth square to it along +z, `hoist` by `fly` from `high` down, in six by twelve
 * pieces (the shader hangs it: src/rail/flagmen.ts). Twelve numbers a corner: place, normal, colour, then how far down the cloth and along it, and 1 where it is cloth
 * @param {number} foot
 * @param {number} top
 * @param {number} r
 * @param {number} high
 * @param {number} hoist
 * @param {number} fly
 * @param {Float32Array} wood
 * @param {Float32Array} red
 * @returns {Float32Array}
 */
export function flag_corners(foot, top, r, high, hoist, fly, wood, red) {
    const ptr0 = passArrayF32ToWasm0(wood, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(red, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.flag_corners(foot, top, r, high, hoist, fly, ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * @returns {Uint16Array}
 */
export function flag_faces() {
    const ret = wasm.flag_faces();
    var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v1;
}

/**
 * Each ring band's share of its blades this frame (src/render/grass.ts update), into `out`. `bands`: four numbers a
 * band (its near edge (m), its kind (0 grass, 1 mown, 2 new growth), its ring's blades a m², its ring's half size (m));
 * `g`: the eye's height over the ground, metres a pixel at a metre, the bound near (blades a m², cover over a blade's
 * size, height), the mown blades' lowest and highest, Quality.grassMown, MIN_PX, FAR_GROW, 1080p's metres a pixel
 * @param {Float64Array} bands
 * @param {Float64Array} g
 * @param {Float64Array} out
 */
export function grass_shares(bands, g, out) {
    const ptr0 = passArrayF64ToWasm0(bands, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(g, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    var ptr2 = passArrayF64ToWasm0(out, wasm.__wbindgen_malloc);
    var len2 = WASM_VECTOR_LEN;
    wasm.grass_shares(ptr0, len0, ptr1, len1, ptr2, len2, out);
}

/**
 * The mown rings' blades a m² for the plan (src/render/grass.ts plan), into `out`, one a ring: the rings from 0 to D0,
 * then doubling, out to `reach`; each the most any height of the eye (0.1 m to 60 m, x1.25) needs at its near edge
 * for blades lo to hi tall, at 1080p's metres a pixel. The number of rings. One call a plan, not one a ring.
 * @param {number} n
 * @param {number} cov
 * @param {number} lo
 * @param {number} hi
 * @param {number} reach
 * @param {number} d0
 * @param {number} px
 * @param {Float64Array} out
 * @returns {number}
 */
export function mown_rings(n, cov, lo, hi, reach, d0, px, out) {
    var ptr0 = passArrayF64ToWasm0(out, wasm.__wbindgen_malloc);
    var len0 = WASM_VECTOR_LEN;
    const ret = wasm.mown_rings(n, cov, lo, hi, reach, d0, px, ptr0, len0, out);
    return ret >>> 0;
}

/**
 * Each ring's box (local m: west, south, east, north), four numbers a ring; a ring of fewer than three points an empty
 * one (west past east), near nothing. Rings as in `ring_cells`.
 * @param {Float64Array} pts
 * @param {Uint32Array} start
 * @returns {Float32Array}
 */
export function ring_boxes(pts, start) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.ring_boxes(ptr0, len0, ptr1, len1);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * The cells (by their middles) inside each ring, in order: three numbers a run (cell of its west end, cells in it, the
 * ring). Rings one after another (local m), each from `start[k]` to `start[k + 1]`; the grid `w` x `h` of `cell` m from
 * its west and north edges. `inset`: per ring, how far inside its outline a cell's middle must lie (0: anywhere in it).
 * @param {Float64Array} pts
 * @param {Uint32Array} start
 * @param {Float64Array} inset
 * @param {number} w
 * @param {number} h
 * @param {number} x0
 * @param {number} y1
 * @param {number} cell
 * @returns {Uint32Array}
 */
export function ring_cells(pts, start, inset, w, h, x0, y1, cell) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(inset, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.ring_cells(ptr0, len0, ptr1, len1, ptr2, len2, w, h, x0, y1, cell);
    var v4 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * Outlines as triangles (ear clipping): x, y and the ring's own value, nine numbers a triangle. Rings as in `ring_cells`.
 * @param {Float64Array} pts
 * @param {Uint32Array} start
 * @param {Float32Array} val
 * @returns {Float32Array}
 */
export function ring_tris(pts, start, val) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(val, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.ring_tris(ptr0, len0, ptr1, len1, ptr2, len2);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * Outlines as triangles on the ground for the slots' draws (src/render/grass.ts trisOf): `ring_tris`'s, laid out as
 * drawn: each corner's place (x, 0, -y; three.js), then each corner's value, then the box over them (west, -north as
 * three's z, east, -south). Rings as in `ring_cells`.
 * @param {Float64Array} pts
 * @param {Uint32Array} start
 * @param {Float32Array} val
 * @returns {Float32Array}
 */
export function ring_tris_ground(pts, start, val) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(val, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.ring_tris_ground(ptr0, len0, ptr1, len1, ptr2, len2);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}

/**
 * The least of the number in column `at` over the rows `rows` of `table` (`row_w` floats a row): the share before
 * Mission grass any patch has (src/render/grass.ts fillTable). 1 with no rows.
 * @param {Float32Array} table
 * @param {number} row_w
 * @param {Uint32Array} rows
 * @param {number} at
 * @returns {number}
 */
export function rows_least(table, row_w, rows, at) {
    const ptr0 = passArrayF32ToWasm0(table, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.rows_least(ptr0, len0, row_w, ptr1, len1, at);
    return ret;
}

/**
 * The most of each of `n` numbers from column `at` on, over the rows `rows` of `table` (`row_w` floats a row): the
 * plants a m² any patch asks of each kind (src/render/grass.ts fillTable).
 * @param {Float32Array} table
 * @param {number} row_w
 * @param {Uint32Array} rows
 * @param {number} at
 * @param {number} n
 * @returns {Float32Array}
 */
export function rows_most(table, row_w, rows, at, n) {
    const ptr0 = passArrayF32ToWasm0(table, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.rows_most(ptr0, len0, row_w, ptr1, len1, at, n);
    var v3 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v3;
}

/**
 * where the sea is not open sea, 0 to 1 in half floats: ground below sea level that the open sea (which reaches the ground's
 * edges) only gets to through a gap narrower than PASSAGE. Those are the lagoons that are open to it (the Densu delta) and the
 * basins behind breakwaters: still, silted water at sea level, which the heightmap cannot tell from sea
 * @param {Uint16Array} z
 * @param {number} w
 * @param {number} h
 * @param {number} res
 * @param {number} off
 * @param {number} step
 * @returns {Uint16Array}
 */
export function sea_sheltered(z, w, h, res, off, step) {
    const ptr0 = passArray16ToWasm0(z, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.sea_sheltered(ptr0, len0, w, h, res, off, step);
    var v2 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v2;
}

/**
 * The most the grass's rows ask (GrassBlades.fillTable): blades a m², new growth a m², the shortest and the tallest
 * height of those that grow any, over the rows `rows` of the patches' table (`row_w` floats a row: density, height, -,
 * new growth first) whose box (four numbers each, in `rows`' order) comes within `r` m of (x, y) (local m). A row whose
 * box is infinite counts anywhere (All grass, the roads' grass). Four numbers; no heights: 0 and 0.
 * @param {Float32Array} table
 * @param {number} row_w
 * @param {Uint32Array} rows
 * @param {Float32Array} boxes
 * @param {number} x
 * @param {number} y
 * @param {number} r
 * @returns {Float32Array}
 */
export function turf_bound(table, row_w, rows, boxes, x, y, r) {
    const ptr0 = passArrayF32ToWasm0(table, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(rows, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(boxes, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.turf_bound(ptr0, len0, row_w, ptr1, len1, ptr2, len2, x, y, r);
    var v4 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v4;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_copy_to_typed_array_88899a52af046901: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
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
        "./accra_ground_bg.js": import0,
    };
}

const BlazeFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_blaze_free(ptr, 1));
const FlagmenFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_flagmen_free(ptr, 1));
const GroundBedFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundbed_free(ptr, 1));
const GroundKitFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundkit_free(ptr, 1));
const GroundMeshFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundmesh_free(ptr, 1));
const GroundTerrainFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_groundterrain_free(ptr, 1));
const InlandMapsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_inlandmaps_free(ptr, 1));
const LakesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_lakes_free(ptr, 1));
const PondFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pond_free(ptr, 1));
const RailCrossingsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_railcrossings_free(ptr, 1));
const SeaBedMapsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seabedmaps_free(ptr, 1));
const SeaExtentFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_seaextent_free(ptr, 1));
const StreetGroundFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_streetground_free(ptr, 1));
const TimetableFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_timetable_free(ptr, 1));
const TrackPickFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trackpick_free(ptr, 1));
const TrackPieceFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_trackpiece_free(ptr, 1));
const TyresFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_tyres_free(ptr, 1));
const WaterSeenFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_waterseen_free(ptr, 1));

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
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

function isLikeNone(x) {
    return x === undefined || x === null;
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
        module_or_path = new URL('accra_ground_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
