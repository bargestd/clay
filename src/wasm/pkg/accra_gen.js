/* @ts-self-types="./accra_gen.d.ts" */

/**
 * Walls and roofs of a chunk's buildings (straight-skeleton roofs, parapets, eaves). The caller decides what to build
 * (style, pitch, colours, heights) per building; this builds the geometry. See `roof.rs` for the output layout.
 */
export class BuildingMesher {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        BuildingMesherFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_buildingmesher_free(ptr, 0);
    }
    /**
     * `rings`: rings per building; `ring_len`: vertices per ring; `verts`: x, y pairs in `quant` units relative to
     * (ox, oy). `params` (f32 x 12 per building): style, pitch, overhang, maxRise, yBase, yEave, yGround, parapet,
     * uOff, front edge, party-wall mask, parts bits (style < 0 skips the building; a secret roof's maxRise is its open
     * deck for the water tanks, roof.rs Bld::tank_deck). `bytes` (u8 x 12): wall rgb, roof rgb, wall class, roof class, type, floors, seed, roof kind and age.
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Float32Array} params
     * @param {Uint8Array} bytes
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     */
    add(rings, ring_len, verts, params, bytes, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(params, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        wasm.buildingmesher_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ox, oy, quant);
    }
    clear() {
        wasm.buildingmesher_clear(this.__wbg_ptr);
    }
    /**
     * @returns {Uint8Array}
     */
    colors() {
        const ret = wasm.buildingmesher_colors(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Outcome counts: skeleton, without eaves, hip instead of gable, flat fallback, skillion, skipped.
     * @returns {Uint32Array}
     */
    counts() {
        const ret = wasm.buildingmesher_counts(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    index_count() {
        const ret = wasm.buildingmesher_index_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.buildingmesher_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    constructor() {
        const ret = wasm.buildingmesher_new();
        this.__wbg_ptr = ret;
        BuildingMesherFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.buildingmesher_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The parts pass (Quality.roofParts, roof.rs roofparts): with `on`, `add` emits each pitched roof's parts (caps,
     * flashing, fascia, gutters, downpipes) in place of its shell. Then `params[11]` holds the parts' bits, the wall
     * colour the fascia's and `params[6]` the lowest ground under the house (the downpipes' feet).
     * @param {boolean} on
     */
    set_parts_mode(on) {
        wasm.buildingmesher_set_parts_mode(this.__wbg_ptr, on);
    }
    /**
     * @returns {Uint8Array}
     */
    styles() {
        const ret = wasm.buildingmesher_styles(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * Where each secret roof leaves its slab open for the water tanks (roof.rs Roofer::tank_deck_of), for the same
     * input as `add` (builds nothing): 7 floats a building, the deck's corner x, y, the unit way back along the edge
     * into it, the unit way along the edge out of it (the square is corner + s * back + t * along, s and t in 0 to
     * side), and the side; side 0 where there is none.
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Float32Array} params
     * @param {Uint8Array} bytes
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     * @returns {Float32Array}
     */
    tank_decks(rings, ring_len, verts, params, bytes, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(params, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ret = wasm.buildingmesher_tank_decks(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ox, oy, quant);
        var v6 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v6;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.buildingmesher_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    vertex_count() {
        const ret = wasm.buildingmesher_vertex_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Per vertex [wall segment length (0.25 m), edge class, segment hash, 0].
     * @returns {Uint8Array}
     */
    walls() {
        const ret = wasm.buildingmesher_walls(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
}
if (Symbol.dispose) BuildingMesher.prototype[Symbol.dispose] = BuildingMesher.prototype.free;

/**
 * A blow's crack pattern (src/destruct/crackPattern.ts reads it): its cracks, the pieces it frees, where they were,
 * the holes they left and the outline of what comes away. Flat arrays, each list with its starts (in floats).
 */
export class CrackPatternOut {
    static __wrap(ptr) {
        const obj = Object.create(CrackPatternOut.prototype);
        obj.__wbg_ptr = ptr;
        CrackPatternOutFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CrackPatternOutFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_crackpatternout_free(ptr, 0);
    }
    /**
     * @returns {Float32Array}
     */
    boundary() {
        const ret = wasm.crackpatternout_boundary(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    crack_at() {
        const ret = wasm.crackpatternout_crack_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    crack_half() {
        const ret = wasm.crackpatternout_crack_half(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    crack_pts() {
        const ret = wasm.crackpatternout_crack_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    freed_dims() {
        const ret = wasm.crackpatternout_freed_dims(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Uint8Array}
     */
    freed_mask() {
        const ret = wasm.crackpatternout_freed_mask(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    hole_at() {
        const ret = wasm.crackpatternout_hole_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    hole_pts() {
        const ret = wasm.crackpatternout_hole_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Uint32Array}
     */
    piece_at() {
        const ret = wasm.crackpatternout_piece_at(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    piece_info() {
        const ret = wasm.crackpatternout_piece_info(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    piece_pts() {
        const ret = wasm.crackpatternout_piece_pts(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) CrackPatternOut.prototype[Symbol.dispose] = CrackPatternOut.prototype.free;

export class Extruder {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        ExtruderFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_extruder_free(ptr, 0);
    }
    /**
     * Extrude every building of a chunk. Returns the vertex count; read buffers with positions()/uvs()/indices().
     * @param {Uint8Array} rings
     * @param {Uint16Array} ring_len
     * @param {Int32Array} verts
     * @param {Uint16Array} heights_dm
     * @param {number} ox
     * @param {number} oy
     * @param {number} quant
     * @returns {number}
     */
    extrude(rings, ring_len, verts, heights_dm, ox, oy, quant) {
        const ptr0 = passArray8ToWasm0(rings, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray16ToWasm0(ring_len, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray16ToWasm0(heights_dm, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.extruder_extrude(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ox, oy, quant);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    index_count() {
        const ret = wasm.extruder_index_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.extruder_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {Uint16Array} detail
     * @param {number} dw
     * @param {number} dh
     * @param {Float64Array} dbounds
     * @param {number} dres
     * @param {Uint16Array} ring
     * @param {number} rw
     * @param {number} rh
     * @param {Float64Array} rbounds
     * @param {number} rres
     * @param {number} h_offset
     * @param {number} h_step
     */
    constructor(detail, dw, dh, dbounds, dres, ring, rw, rh, rbounds, rres, h_offset, h_step) {
        const ptr0 = passArray16ToWasm0(detail, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(dbounds, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(ring, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(rbounds, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.extruder_new(ptr0, len0, dw, dh, ptr1, len1, dres, ptr2, len2, rw, rh, ptr3, len3, rres, h_offset, h_step);
        this.__wbg_ptr = ret;
        ExtruderFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.extruder_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.extruder_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Extruder.prototype[Symbol.dispose] = Extruder.prototype.free;

/**
 * A broken mesh with its broken faces split to `len` and moved by one 3D self-affine noise field (so pieces that met
 * still fit), the solid's own faces flat and still (src/destruct/crackFracture.ts roughen reads it).
 */
export class RoughOut {
    static __wrap(ptr) {
        const obj = Object.create(RoughOut.prototype);
        obj.__wbg_ptr = ptr;
        RoughOutFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        RoughOutFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_roughout_free(ptr, 0);
    }
    /**
     * @returns {Uint32Array}
     */
    indices() {
        const ret = wasm.roughout_indices(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    normals() {
        const ret = wasm.roughout_normals(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {number}
     */
    outer() {
        const ret = wasm.roughout_outer(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {Float32Array}
     */
    positions() {
        const ret = wasm.roughout_positions(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @returns {Float32Array}
     */
    uvs() {
        const ret = wasm.roughout_uvs(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) RoughOut.prototype[Symbol.dispose] = RoughOut.prototype.free;

export class Walls {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WallsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_walls_free(ptr, 0);
    }
    /**
     * the median barriers and guard rails as pieces of their own, each its own collider a crash can move (wasm/accra-phys
     * lib.rs jersey_hit, rail_hit), PRIM_REC numbers each: a jersey unit as its section swept along it (its foot on the
     * ground, its top, its mesh in the variant), a rail's span post to post as a capsule lying along it at its beams (as
     * deep as the rail, both faces or the one, its top at the beams' top)
     * @returns {Float64Array}
     */
    barrier_prims() {
        const ret = wasm.walls_barrier_prims(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a chunk begun: its middle and size (m); for the M0 program (`plain`), the wire panels made, a fresh break's look
     * @param {number} ox
     * @param {number} oy
     * @param {number} size
     * @param {boolean} plain
     * @param {boolean} wires
     * @param {Uint8Array} fresh
     */
    begin(ox, oy, size, plain, wires, fresh) {
        const ptr0 = passArray8ToWasm0(fresh, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.walls_begin(this.__wbg_ptr, ox, oy, size, plain, wires, ptr0, len0);
    }
    /**
     * every wall built, without the stretches its gates stand in (`cuts`: each gate's middle, its direction along the
     * wall, half its opening) and, but for his own, where a footbridge's way comes down (`ways`: a line and half its
     * width); `bends`, `damage`: the session's crashes (walls.ts BEND_REC, wallDamage.ts DMG_REC)
     * @param {any} site
     * @param {boolean} cut
     * @param {Float64Array} cuts
     * @param {Float64Array} ways
     * @param {Float32Array} bends
     * @param {Float32Array} damage
     */
    build(site, cut, cuts, ways, bends, damage) {
        const ptr0 = passArrayF64ToWasm0(cuts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(ways, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF32ToWasm0(bends, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF32ToWasm0(damage, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.walls_build(this.__wbg_ptr, site, cut, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    }
    /**
     * how many walls and gates were built
     * @returns {number}
     */
    count() {
        const ret = wasm.walls_count(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * a gap walled up, in the look of the wall last found near
     * @param {number} ax
     * @param {number} ay
     * @param {number} bx
     * @param {number} by
     */
    fill(ax, ay, bx, by) {
        wasm.walls_fill(this.__wbg_ptr, ax, ay, bx, by);
    }
    /**
     * the gates' piers and, without the models (`kit`: Quality.gates), their leaves, eighteen numbers a gate: x, y, its
     * direction along the wall (x, y), the way across its opening (x, y), width, height, its paint and its piers'
     * colour, whether it has piers, lamps, its seed, the side of a door beside it, then its piers' places in `piers`
     * (first, count), and for the door's leaf its width and place; answers the ground at each
     * @param {Float64Array} recs
     * @param {Float64Array} piers
     * @param {boolean} kit
     * @returns {Float64Array}
     */
    gates(recs, piers, kit) {
        const ptr0 = passArrayF64ToWasm0(recs, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(piers, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.walls_gates(this.__wbg_ptr, ptr0, len0, ptr1, len1, kit);
        var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v3;
    }
    /**
     * the walls to build, in order (ROW numbers each): `pts` x, y in turn; `verts` the pack's corners, `quant` m a step
     * from the chunk's middle; `zs` a height for each point of the lines that have their own; `looks` 12 bytes each
     * @param {Float64Array} rows
     * @param {Float64Array} pts
     * @param {Int32Array} verts
     * @param {number} quant
     * @param {Float64Array} zs
     * @param {Float64Array} gaps
     * @param {Uint8Array} looks
     */
    load(rows, pts, verts, quant, zs, gaps, looks) {
        const ptr0 = passArrayF64ToWasm0(rows, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(zs, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArrayF64ToWasm0(gaps, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray8ToWasm0(looks, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        wasm.walls_load(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, quant, ptr3, len3, ptr4, len4, ptr5, len5);
    }
    /**
     * the wall segment nearest (x, y) within `r` m: its row, or -1 (its direction and the point on it: near_*)
     * @param {number} x
     * @param {number} y
     * @param {number} r
     * @returns {number}
     */
    near(x, y, r) {
        const ret = wasm.walls_near(this.__wbg_ptr, x, y, r);
        return ret;
    }
    /**
     * ... and its colour (0xrrggbb)
     * @returns {number}
     */
    near_colour() {
        const ret = wasm.walls_near_colour(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {number}
     */
    near_dir() {
        const ret = wasm.walls_near_dir(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    near_x() {
        const ret = wasm.walls_near_x(this.__wbg_ptr);
        return ret;
    }
    /**
     * @returns {number}
     */
    near_y() {
        const ret = wasm.walls_near_y(this.__wbg_ptr);
        return ret;
    }
    constructor() {
        const ret = wasm.walls_new();
        this.__wbg_ptr = ret;
        WallsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the pieces a crash's fracture threw, once (FracturePieces): how many; each one's serial, what it is, and its arrays
     * @returns {number}
     */
    pieces() {
        const ret = wasm.walls_pieces(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {number} n
     * @returns {Uint8Array}
     */
    pieces_col(n) {
        const ret = wasm.walls_pieces_col(this.__wbg_ptr, n);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * 0 the bodies, 1 positions, 2 normals, 3 the rubble
     * @param {number} n
     * @param {number} k
     * @returns {Float32Array}
     */
    pieces_f(n, k) {
        const ret = wasm.walls_pieces_f(this.__wbg_ptr, n, k);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    pieces_serial(n) {
        const ret = wasm.walls_pieces_serial(this.__wbg_ptr, n);
        return ret;
    }
    /**
     * 0 the triangles, 1 where each body's begin
     * @param {number} n
     * @param {number} k
     * @returns {Uint32Array}
     */
    pieces_u(n, k) {
        const ret = wasm.walls_pieces_u(this.__wbg_ptr, n, k);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {number}
     */
    pieces_what(n) {
        const ret = wasm.walls_pieces_what(this.__wbg_ptr, n);
        return ret;
    }
    /**
     * @param {number} n
     * @returns {Uint32Array}
     */
    solid_i(n) {
        const ret = wasm.walls_solid_i(this.__wbg_ptr, n);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * @param {number} n
     * @returns {Uint8Array}
     */
    solid_m(n) {
        const ret = wasm.walls_solid_m(this.__wbg_ptr, n);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * a piece's corners, triangles and materials (none: no wall has one)
     * @param {number} n
     * @returns {Float32Array}
     */
    solid_v(n) {
        const ret = wasm.walls_solid_v(this.__wbg_ptr, n);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the walls built as the game's collision: every triangle but the barriers' (their records stand for them), each with
     * its wall's material (255 a gate), and the mesh fences' panels (two triangles each, of their fence's type: their
     * wires are drawn on some presets only), about the chunk's middle (east, north, height), in pieces: binned by their
     * middles into squares of the chunk, halved until each has few enough (src/gen/collide.ts PIECE); answers how many
     * @returns {number}
     */
    solids() {
        const ret = wasm.walls_solids(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where each array of the mesh lies and how long it is (a pointer and a count each; they hold until the next call):
     * positions, uvs, colours, aStyle, aWall, the triangles (16 bits each where they fit: under 65,536 corners), the box,
     * spike runs, wire panels, their triangles (the same), and the concrete's positions, colours, three looks, heights,
     * places, triangles and box
     * @returns {Uint32Array}
     */
    spans() {
        const ret = wasm.walls_spans(this.__wbg_ptr);
        var v1 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) Walls.prototype[Symbol.dispose] = Walls.prototype.free;

/**
 * The cracks and freed pieces a blow makes. `p`: w, h, u, v, ru, rv, peak, core, rc, block length, course height
 * (0 0: no joints), open, breach, spall, hole rx, ry (0 0: none), chip u0, u1, v, e (e < 0: none), px, seed.
 * @param {Float64Array} p
 * @returns {CrackPatternOut}
 */
export function crack_pattern(p) {
    const ptr0 = passArrayF64ToWasm0(p, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.crack_pattern(ptr0, len0);
    return CrackPatternOut.__wrap(ret);
}

/**
 * the point `d` m along a line (x, y in turn): a gate's middle
 * @param {Float64Array} pts
 * @param {number} d
 * @returns {Float64Array}
 */
export function point_along(pts, d) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.point_along(ptr0, len0, d);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * Roughen a broken mesh: `outer` the index count of the solid's own faces (first), the rest broken faces; `len` the
 * longest edge left on a broken face, `amp` how far they move, `big`..`small` the noise's wavelengths.
 * @param {Float32Array} positions
 * @param {Float32Array} normals
 * @param {Float32Array} uvs
 * @param {Uint32Array} indices
 * @param {number} outer
 * @param {number} len
 * @param {number} amp
 * @param {number} big
 * @param {number} small
 * @param {number} seed
 * @returns {RoughOut}
 */
export function roughen(positions, normals, uvs, indices, outer, len, amp, big, small, seed) {
    const ptr0 = passArrayF32ToWasm0(positions, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(normals, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(uvs, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(indices, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.roughen(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, outer, len, amp, big, small, seed);
    return RoughOut.__wrap(ret);
}

/**
 * the module's memory, for the arrays `spans` points at
 * @returns {any}
 */
export function wasm_memory() {
    const ret = wasm.wasm_memory();
    return ret;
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
        __wbg_bodiesAt_8d226850ca42ccb9: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesAt(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_bodiesIdx_5afaedf1c2fe82ad: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesIdx(arg2 >>> 0);
            const ptr1 = passArray32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_bodiesOf_4c709aea0649e9a1: function(arg0, arg1, arg2) {
            const ret = arg1.bodiesOf(arg2 >>> 0);
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_cracksOf_489184b29768f172: function(arg0, arg1, arg2) {
            const ret = arg1.cracksOf(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_cut_25e8cf32c1fbc99b: function(arg0, arg1, arg2) {
            const ret = arg0.cut(arg1, arg2);
            return ret;
        },
        __wbg_heightAt_e9bcfec5066100e9: function(arg0, arg1, arg2) {
            const ret = arg0.heightAt(arg1, arg2);
            return ret;
        },
        __wbg_placed_89d284d923e93394: function(arg0, arg1, arg2, arg3) {
            const ret = arg1.placed(getArrayF64FromWasm0(arg2, arg3));
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_restAt_98a2a51e82a13272: function(arg0, arg1, arg2) {
            const ret = arg1.restAt(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_restIdx_2abfba85f198f803: function(arg0, arg1, arg2) {
            const ret = arg1.restIdx(arg2 >>> 0);
            const ptr1 = passArray32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_rubbleOf_c956cd9b2858672c: function(arg0, arg1, arg2) {
            const ret = arg1.rubbleOf(arg2 >>> 0);
            const ptr1 = passArrayF32ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_span_65c15237fac08bec: function(arg0, arg1, arg2, arg3) {
            const ret = arg1.span(getArrayF64FromWasm0(arg2, arg3));
            const ptr1 = passArrayF64ToWasm0(ret, wasm.__wbindgen_malloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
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
        "./accra_gen_bg.js": import0,
    };
}

const BuildingMesherFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_buildingmesher_free(ptr, 1));
const CrackPatternOutFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_crackpatternout_free(ptr, 1));
const ExtruderFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_extruder_free(ptr, 1));
const RoughOutFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_roughout_free(ptr, 1));
const WallsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_walls_free(ptr, 1));

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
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
    cachedDataViewMemory0 = null;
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
        module_or_path = new URL('accra_gen_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
