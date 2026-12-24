/* @ts-self-types="./accra_jewel.d.ts" */

/**
 * a body at its rest in base order (a bake's), the frames found on it
 */
export class JewelBody {
    static __wrap(ptr) {
        const obj = Object.create(JewelBody.prototype);
        obj.__wbg_ptr = ptr;
        JewelBodyFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JewelBodyFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jewelbody_free(ptr, 0);
    }
    /**
     * placeFrame at a place (`spot` frame.rs SPOT_*, `finger` 0 thumb .. 4 little): 0, its frame in `frame_out` (o,
     * x, y, z, has radius, radius, has surface, surface); else why not (frame.rs E_* | the slot)
     * @param {JewelStatics} st
     * @param {number} spot
     * @param {boolean} right
     * @param {number} finger
     * @returns {number}
     */
    frame(st, spot, right, finger) {
        _assertClass(st, JewelStatics);
        const ret = wasm.jewelbody_frame(this.__wbg_ptr, st.__wbg_ptr, spot, right, finger);
        return ret;
    }
    /**
     * the last frame found (FRAME_LEN numbers)
     * @returns {Float64Array}
     */
    frame_out() {
        const ret = wasm.jewelbody_frame_out(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * placed.ts bodyOf: the rest in the render order (`rest`, `rn`) put in base order (`src` each render vertex's base
     * vertex; each base vertex its first render vertex's), `n` base vertices
     * @param {Float32Array} rest
     * @param {Float32Array} rn
     * @param {Uint32Array} src
     * @param {number} n
     * @returns {JewelBody}
     */
    static from_render(rest, rn, src, n) {
        const ptr0 = passArrayF32ToWasm0(rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(rn, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(src, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.jewelbody_from_render(ptr0, len0, ptr1, len1, ptr2, len2, n);
        return JewelBody.__wrap(ret);
    }
    /**
     * the last frame's hole, a finger's (HOLE_PLANES × HOLE_WAYS; none: empty)
     * @returns {Float64Array}
     */
    hole_out() {
        const ret = wasm.jewelbody_hole_out(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * a body already in base order
     * @param {Float32Array} pos
     * @param {Float32Array} nrm
     */
    constructor(pos, nrm) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.jewelbody_new(ptr0, len0, ptr1, len1);
        this.__wbg_ptr = ret;
        JewelBodyFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the normals in base order (a copy)
     * @returns {Float32Array}
     */
    nrm() {
        const ret = wasm.jewelbody_nrm(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * the positions in base order (a copy)
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.jewelbody_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
}
if (Symbol.dispose) JewelBody.prototype[Symbol.dispose] = JewelBody.prototype.free;

/**
 * the skin a chain rests on (jewel.ts chainSkin), and its rests found (chainRest)
 */
export class JewelChainSkin {
    static __wrap(ptr) {
        const obj = Object.create(JewelChainSkin.prototype);
        obj.__wbg_ptr = ptr;
        JewelChainSkinFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JewelChainSkinFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jewelchainskin_free(ptr, 0);
    }
    /**
     * TriIndex.closest(p, bary, rings) on this skin: the triangle (its first-corner index, −1 none) and the
     * barycentrics (the proof's: closest checked against the TypeScript's on its own)
     * @param {number} x
     * @param {number} y
     * @param {number} z
     * @param {number} rings
     * @returns {Float64Array}
     */
    closest(x, y, z, rings) {
        const ret = wasm.jewelchainskin_closest(this.__wbg_ptr, x, y, z, rings);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the chain draped over the skin at its rest (chain.rs chain_drape): `params` its placement's piece with the
     * rest's move, tilt and size in the extra's places; each of its DRAPE_PARTS parts' move in the chain's own frame
     * (3 each), then each part's distance moved (m)
     * @param {Float32Array} pts
     * @param {Float64Array} frame
     * @param {Float64Array} params
     * @param {number} tol
     * @returns {Float64Array}
     */
    drape(pts, frame, params, tol) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(frame, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(params, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.jewelchainskin_drape(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, tol);
        var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v4;
    }
    /**
     * the skin with the clothes over it (jewel.ts dressedSkin, then chainSkin on it): `nrm` the skin's normals,
     * `dress` the regions dressed (neck, torso, upperArm.L, upperArm.R: their indices), the garments' positions and
     * triangles packed one after another with each one's count of floats and of indices and its stand-off where drawn,
     * `room` the room left over the outermost (jewel.ts DRESS_ROOM)
     * @param {Float32Array} pos
     * @param {Float32Array} nrm
     * @param {Uint32Array} tri
     * @param {Uint8Array} labels
     * @param {Int32Array} keep
     * @param {number} oy
     * @param {Int32Array} dress
     * @param {Float32Array} cloth_pos
     * @param {Uint32Array} cloth_tri
     * @param {Uint32Array} cloth_verts
     * @param {Uint32Array} cloth_tris
     * @param {Float64Array} cloth_push
     * @param {number} room
     * @returns {JewelChainSkin}
     */
    static dressed(pos, nrm, tri, labels, keep, oy, dress, cloth_pos, cloth_tri, cloth_verts, cloth_tris, cloth_push, room) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(nrm, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray8ToWasm0(labels, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ptr4 = passArray32ToWasm0(keep, wasm.__wbindgen_malloc);
        const len4 = WASM_VECTOR_LEN;
        const ptr5 = passArray32ToWasm0(dress, wasm.__wbindgen_malloc);
        const len5 = WASM_VECTOR_LEN;
        const ptr6 = passArrayF32ToWasm0(cloth_pos, wasm.__wbindgen_malloc);
        const len6 = WASM_VECTOR_LEN;
        const ptr7 = passArray32ToWasm0(cloth_tri, wasm.__wbindgen_malloc);
        const len7 = WASM_VECTOR_LEN;
        const ptr8 = passArray32ToWasm0(cloth_verts, wasm.__wbindgen_malloc);
        const len8 = WASM_VECTOR_LEN;
        const ptr9 = passArray32ToWasm0(cloth_tris, wasm.__wbindgen_malloc);
        const len9 = WASM_VECTOR_LEN;
        const ptr10 = passArrayF64ToWasm0(cloth_push, wasm.__wbindgen_malloc);
        const len10 = WASM_VECTOR_LEN;
        const ret = wasm.jewelchainskin_dressed(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, oy, ptr5, len5, ptr6, len6, ptr7, len7, ptr8, len8, ptr9, len9, ptr10, len10, room);
        return JewelChainSkin.__wrap(ret);
    }
    /**
     * `keep` the regions kept (scalp, face, neck, torso, upperArm.L, upperArm.R: their indices), `oy` the neck's
     * height
     * @param {Float32Array} pos
     * @param {Uint32Array} tri
     * @param {Uint8Array} labels
     * @param {Int32Array} keep
     * @param {number} oy
     */
    constructor(pos, tri, labels, keep, oy) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(labels, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(keep, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.jewelchainskin_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, oy);
        this.__wbg_ptr = ret;
        JewelChainSkinFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the skin's positions it rests on (dressed: as moved out over the clothes; the proof's)
     * @returns {Float32Array}
     */
    pos() {
        const ret = wasm.jewelchainskin_pos(this.__wbg_ptr);
        var v1 = getArrayF32FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * chainRest: `pts` the chain's points, `frame` the neck's frame (FRAME_LEN), `params` its placement's piece
     * (PARAMS_LEN), `tol` how far its links may go into the skin; its move (3), tilt and size
     * @param {Float32Array} pts
     * @param {Float64Array} frame
     * @param {Float64Array} params
     * @param {number} tol
     * @returns {Float64Array}
     */
    rest(pts, frame, params, tol) {
        const ptr0 = passArrayF32ToWasm0(pts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(frame, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArrayF64ToWasm0(params, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.jewelchainskin_rest(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, tol);
        var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v4;
    }
}
if (Symbol.dispose) JewelChainSkin.prototype[Symbol.dispose] = JewelChainSkin.prototype.free;

/**
 * jewel.ts placement, through a staging of its own (one a thread): a place's frame (FRAME_LEN numbers, as JewelBody
 * gives it) written at 0, the piece's (place.rs PARAMS_LEN) after it, `place` writes the 4 × 4 matrix by columns
 * after those, then a ring's grow each way round (jewel.ts ringGrow, HOLE_WAYS; 0 for any other piece). A ring's
 * frame's hole goes in a staging of its own (`hole_ptr`: 1 if there is one, then HOLE_PLANES × HOLE_WAYS)
 */
export class JewelPlacer {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JewelPlacerFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jewelplacer_free(ptr, 0);
    }
    /**
     * where the hole's staging is (1 + HOLE_PLANES × HOLE_WAYS f64s)
     * @returns {number}
     */
    hole_ptr() {
        const ret = wasm.jewelplacer_hole_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    constructor() {
        const ret = wasm.jewelplacer_new();
        this.__wbg_ptr = ret;
        JewelPlacerFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    place() {
        wasm.jewelplacer_place(this.__wbg_ptr);
    }
    /**
     * where the staging is (FRAME_LEN + PARAMS_LEN + 16 + HOLE_WAYS f64s)
     * @returns {number}
     */
    ptr() {
        const ret = wasm.jewelplacer_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) JewelPlacer.prototype[Symbol.dispose] = JewelPlacer.prototype.free;

/**
 * placed.ts place(): each piece where its bone has it in a pose, `M` its placement, carried by its street bone's map
 * from the rest (shoe.ts boneMap: street ∘ fromRest), or, where the body is skinned on the full rig and the piece has
 * a full rig bone (`set_full`), by that bone's skin matrix after the street bone's map from the rest (shoe.ts fullMap:
 * bones ∘ fromRest; 14 Dec 2026, a ring rode its street finger bone 7 mm, up to 19, off the finger the full rig
 * skins). Its pieces and the rest's maps are kept; a pose is written into its staging (`street_ptr`, and the full
 * rig's bones into `bones_ptr`'s), then `place` (or `place_full`) writes each piece's matrix (16 numbers, by columns)
 * at its slot in `out_ptr`
 */
export class JewelPoser {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JewelPoserFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jewelposer_free(ptr, 0);
    }
    /**
     * where the full rig's bones of a pose are written (`len` f32s: the staging grown to it first; read the pointer
     * again after, the memory may have moved)
     * @param {number} len
     * @returns {number}
     */
    bones_ptr(len) {
        const ret = wasm.jewelposer_bones_ptr(this.__wbg_ptr, len);
        return ret >>> 0;
    }
    clear() {
        wasm.jewelposer_clear(this.__wbg_ptr);
    }
    /**
     * `street_len` a pose's numbers (48 bones × 12)
     * @param {number} street_len
     */
    constructor(street_len) {
        const ret = wasm.jewelposer_new(street_len);
        this.__wbg_ptr = ret;
        JewelPoserFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a slot emptied
     * @param {number} slot
     */
    off(slot) {
        wasm.jewelposer_off(this.__wbg_ptr, slot);
    }
    /**
     * where the matrices are read (16 f64s a slot)
     * @returns {number}
     */
    out_ptr() {
        const ret = wasm.jewelposer_out_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each piece's matrix in the pose staged (mul(boneMap(street, fromRest, bone), M)); the slots written
     * @returns {number}
     */
    place() {
        const ret = wasm.jewelposer_place(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * each piece's matrix in the pose staged with the full rig's bones staged too: a piece with a full rig bone by
     * mul(fullMap(bones, full, fromRest, bone), M), the others as `place`; the slots written
     * @returns {number}
     */
    place_full() {
        const ret = wasm.jewelposer_place_full(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * the body's maps from its rest (the rig's fromRest)
     * @param {Float32Array} from_rest
     */
    set_from_rest(from_rest) {
        const ptr0 = passArrayF32ToWasm0(from_rest, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.jewelposer_set_from_rest(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a slot's full rig bone (its place in the pose's bones; -1: none, carried by its street bone)
     * @param {number} slot
     * @param {number} full
     */
    set_full(slot, full) {
        wasm.jewelposer_set_full(this.__wbg_ptr, slot, full);
    }
    /**
     * a piece at a slot: its placement and its street bone
     * @param {number} slot
     * @param {Float64Array} m
     * @param {number} bone
     */
    set_piece(slot, m, bone) {
        const ptr0 = passArrayF64ToWasm0(m, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.jewelposer_set_piece(this.__wbg_ptr, slot, ptr0, len0, bone);
    }
    /**
     * @returns {number}
     */
    street_len() {
        const ret = wasm.jewelposer_street_len(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * where a pose is written (street_len f32s)
     * @returns {number}
     */
    street_ptr() {
        const ret = wasm.jewelposer_street_ptr(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) JewelPoser.prototype[Symbol.dispose] = JewelPoser.prototype.free;

/**
 * what the frames are found from that is the body pack's (once a pack): each base vertex's region, the base mesh,
 * its triangles, the ears' vertices; the contract's sockets, the face's landmarks, the regions' indices and the neck's
 * base, by slot (frame.rs SOCKETS, FACES, REGIONS)
 */
export class JewelStatics {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        JewelStaticsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_jewelstatics_free(ptr, 0);
    }
    /**
     * @param {Uint8Array} labels
     * @param {Float32Array} base
     * @param {Uint32Array} tri
     * @param {Uint32Array} ears
     */
    constructor(labels, base, tri, ears) {
        const ptr0 = passArray8ToWasm0(labels, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF32ToWasm0(base, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray32ToWasm0(tri, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArray32ToWasm0(ears, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        const ret = wasm.jewelstatics_new(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        this.__wbg_ptr = ret;
        JewelStaticsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * a face landmark's base vertex
     * @param {number} slot
     * @param {number} vertex
     */
    set_face(slot, vertex) {
        wasm.jewelstatics_set_face(this.__wbg_ptr, slot, vertex);
    }
    /**
     * the neck's base (landmarks.neckBase): its triangle and barycentrics
     * @param {number} t0
     * @param {number} t1
     * @param {number} t2
     * @param {number} b0
     * @param {number} b1
     * @param {number} b2
     */
    set_neck_base(t0, t1, t2, b0, b1, b2) {
        wasm.jewelstatics_set_neck_base(this.__wbg_ptr, t0, t1, t2, b0, b1, b2);
    }
    /**
     * the regions' indices: neck, hand.L, hand.R, forearm.L, forearm.R (−1: none)
     * @param {Int32Array} r
     */
    set_regions(r) {
        const ptr0 = passArray32ToWasm0(r, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        wasm.jewelstatics_set_regions(this.__wbg_ptr, ptr0, len0);
    }
    /**
     * a socket (SocketDef: its vertices and weights, its triangle, its rest's turn)
     * @param {number} slot
     * @param {Uint32Array} verts
     * @param {Float64Array} w
     * @param {number} t0
     * @param {number} t1
     * @param {number} t2
     * @param {number} qx
     * @param {number} qy
     * @param {number} qz
     * @param {number} qw
     */
    set_socket(slot, verts, w, t0, t1, t2, qx, qy, qz, qw) {
        const ptr0 = passArray32ToWasm0(verts, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(w, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        wasm.jewelstatics_set_socket(this.__wbg_ptr, slot, ptr0, len0, ptr1, len1, t0, t1, t2, qx, qy, qz, qw);
    }
}
if (Symbol.dispose) JewelStatics.prototype[Symbol.dispose] = JewelStatics.prototype.free;

/**
 * placed.ts statics' ears: the base vertices whose byte in face-parts.bin's regions is `k`
 * @param {Uint8Array} bytes
 * @param {number} k
 * @returns {Uint32Array}
 */
export function jewel_ears(bytes, k) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.jewel_ears(ptr0, len0, k);
    var v2 = getArrayU32FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
    return v2;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_throw_41e9ee4f547fc59a: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_atan2_1f1d952f4f9e6f73: function(arg0, arg1) {
            const ret = Math.atan2(arg0, arg1);
            return ret;
        },
        __wbg_cos_77a7b8084d9f297a: function(arg0) {
            const ret = Math.cos(arg0);
            return ret;
        },
        __wbg_sin_848a5eb10f7e70a1: function(arg0) {
            const ret = Math.sin(arg0);
            return ret;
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
        "./accra_jewel_bg.js": import0,
    };
}

const JewelBodyFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jewelbody_free(ptr, 1));
const JewelChainSkinFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jewelchainskin_free(ptr, 1));
const JewelPlacerFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jewelplacer_free(ptr, 1));
const JewelPoserFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jewelposer_free(ptr, 1));
const JewelStaticsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_jewelstatics_free(ptr, 1));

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
        module_or_path = new URL('accra_jewel_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
