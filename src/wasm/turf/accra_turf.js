/* @ts-self-types="./accra_turf.d.ts" */

/**
 * the patch file's patches for the patch under a cell: their boxes in buckets of 64 x 64 cells (built once a load),
 * their runs
 */
export class Patches {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PatchesFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_patches_free(ptr, 0);
    }
    /**
     * the patch over cell (i, j) of the class grid (-1: none)
     * @param {number} i
     * @param {number} j
     * @returns {number}
     */
    at(i, j) {
        const ret = wasm.patches_at(this.__wbg_ptr, i, j);
        return ret;
    }
    /**
     * `boxes`: each patch's cells' box (i0, j0, i1, j1); `start`: where each patch's runs begin, and the end
     * @param {number} w
     * @param {number} h
     * @param {Uint16Array} boxes
     * @param {Uint32Array} start
     * @param {Uint16Array} runs
     */
    constructor(w, h, boxes, start, runs) {
        const ptr0 = passArray16ToWasm0(boxes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(start, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray16ToWasm0(runs, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ret = wasm.patches_new(w, h, ptr0, len0, ptr1, len1, ptr2, len2);
        this.__wbg_ptr = ret;
        PatchesFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) Patches.prototype[Symbol.dispose] = Patches.prototype.free;

/**
 * the height of grass's own surface under a point, from its triangles (a bridge's slope, a cutting's bank stand
 * above the ground): the triangles in a 2 m grid, the one under the point found, its height by its corners'; off them
 * all, the one it is least outside of, carried on up to about a third of its size
 */
export class Surface {
    static __wrap(ptr) {
        const obj = Object.create(Surface.prototype);
        obj.__wbg_ptr = ptr;
        SurfaceFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        SurfaceFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_surface_free(ptr, 0);
    }
    /**
     * the height under (x, y: map metres, y north); NaN: off it
     * @param {number} x
     * @param {number} y
     * @returns {number}
     */
    height_at(x, y) {
        const ret = wasm.surface_height_at(this.__wbg_ptr, x, y);
        return ret;
    }
    /**
     * `p`: each triangle's corners' x and z; `y`: their heights
     * @param {Float64Array} p
     * @param {Float64Array} y
     */
    constructor(p, y) {
        const ptr0 = passArrayF64ToWasm0(p, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArrayF64ToWasm0(y, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ret = wasm.surface_new(ptr0, len0, ptr1, len1);
        this.__wbg_ptr = ret;
        SurfaceFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
}
if (Symbol.dispose) Surface.prototype[Symbol.dispose] = Surface.prototype.free;

export class Turf {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        TurfFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_turf_free(ptr, 0);
    }
    /**
     * a mesh's marked triangles, where they stand (`m`: its world matrix, column-major), and the first that holds the
     * point (`wx`, `wz`: world x and z) the seed if none is yet
     * @param {Float32Array} pos
     * @param {Uint32Array} idx
     * @param {Uint8Array} mark
     * @param {number} stride
     * @param {number} offset
     * @param {number} want
     * @param {boolean} strip
     * @param {Float64Array} m
     * @param {number} src
     * @param {number} wx
     * @param {number} wz
     */
    add(pos, idx, mark, stride, offset, want, strip, m, src, wx, wz) {
        const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passArray8ToWasm0(mark, wasm.__wbindgen_malloc);
        const len2 = WASM_VECTOR_LEN;
        const ptr3 = passArrayF64ToWasm0(m, wasm.__wbindgen_malloc);
        const len3 = WASM_VECTOR_LEN;
        wasm.turf_add(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, stride, offset, want, strip, ptr3, len3, src, wx, wz);
    }
    /**
     * the joined triangles' corners (x, z each) and heights, in the order they were reached
     * @returns {Float64Array}
     */
    comp_xz() {
        const ret = wasm.turf_comp_xz(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * @returns {Float64Array}
     */
    comp_y() {
        const ret = wasm.turf_comp_y(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    /**
     * the grid `runs` laid: its west edge (world x), its north edge (world z) and its cell (m)
     * @returns {Float64Array}
     */
    grid() {
        const ret = wasm.turf_grid(this.__wbg_ptr);
        var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v1;
    }
    constructor() {
        const ret = wasm.turf_new();
        this.__wbg_ptr = ret;
        TurfFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * the triangles joined to the seed by a corner (2 cm), at most about `cap`; then laid on a grid (a quarter of a
     * metre, coarser for a large one) as runs (row, first, past the last), north to south; empty: no seed
     * @param {number} cap
     * @returns {Uint16Array}
     */
    runs(cap) {
        const ret = wasm.turf_runs(this.__wbg_ptr, cap);
        var v1 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
        return v1;
    }
    /**
     * the seed's mesh (-1: no grass under the point)
     * @returns {number}
     */
    seed_src() {
        const ret = wasm.turf_seed_src(this.__wbg_ptr);
        return ret;
    }
    /**
     * the joined triangles' own surface, for the height under a point (`Surface`)
     * @returns {Surface}
     */
    surface() {
        const ret = wasm.turf_surface(this.__wbg_ptr);
        return Surface.__wrap(ret);
    }
}
if (Symbol.dispose) Turf.prototype[Symbol.dispose] = Turf.prototype.free;

/**
 * whether any of the points (x, y pairs) is inside an area: `rings` its outline then its holes, each starting at the
 * pair `starts` gives (the points first kept to the outline's box)
 * @param {Float64Array} pts
 * @param {Float64Array} rings
 * @param {Uint32Array} starts
 * @returns {boolean}
 */
export function any_in_area(pts, rings, starts) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(rings, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(starts, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.any_in_area(ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * whether any of the points (x, y pairs) is inside `ring`
 * @param {Float64Array} pts
 * @param {Float64Array} ring
 * @returns {boolean}
 */
export function any_inside(pts, ring) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.any_inside(ptr0, len0, ptr1, len1);
    return ret !== 0;
}

/**
 * how far (m) a point is from each of some lines (infinity: a line of no length): `pts` their points, x and y in turn,
 * `at` where each begins in them (and where the last ends), `broken` the points whose stretch on is a gap
 * @param {number} x
 * @param {number} y
 * @param {Float64Array} pts
 * @param {Uint32Array} at
 * @param {Uint32Array} broken
 * @returns {Float64Array}
 */
export function line_dists(x, y, pts, at, broken) {
    const ptr0 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray32ToWasm0(broken, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.line_dists(x, y, ptr0, len0, ptr1, len1, ptr2, len2);
    var v4 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v4;
}

/**
 * where a ray (its start and direction: east, north, up) crosses the same lines over the ground, nearest first: four
 * numbers each, how far along it (m), which line, and where (x, y)
 * @param {Float64Array} o
 * @param {Float64Array} d
 * @param {Float64Array} pts
 * @param {Uint32Array} at
 * @param {Uint32Array} broken
 * @param {number} far
 * @returns {Float64Array}
 */
export function line_rays(o, d, pts, at, broken, far) {
    const ptr0 = passArrayF64ToWasm0(o, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(d, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray32ToWasm0(at, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArray32ToWasm0(broken, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.line_rays(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, far);
    var v6 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v6;
}

/**
 * the corners (in its own frame: about x, y, turned by `turn`) of a fence that stands as it was put round a compound
 * reaching `h0`, put round one reaching `h1`; empty where it does not stand so any more
 * @param {Float64Array} own
 * @param {number} x
 * @param {number} y
 * @param {number} turn
 * @param {number} h0
 * @param {number} h1
 * @returns {Float64Array}
 */
export function mast_refit(own, x, y, turn, h0, h1) {
    const ptr0 = passArrayF64ToWasm0(own, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.mast_refit(ptr0, len0, x, y, turn, h0, h1);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * a fence's corners round a compound reaching `h` m from its mast, the mast not turned: clockwise, so a line's left is the
 * outside; the last side is the mast's front
 * @param {number} h
 * @returns {Float64Array}
 */
export function mast_ring(h) {
    const ret = wasm.mast_ring(h);
    var v1 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v1;
}

/**
 * How full of grass a patch's ground is: its cells (runs) sampled, at most about 3000, each class's weight (`weights`
 * by the class, the low four bits), averaged, to three decimals. `rect`: the class grid's cells under the runs, `rw`
 * wide from column `i0` and row `j0` (the grid `gw` x `gh` cells of 10 m, its west and north edges `gx0`, `gy1`)
 * @param {Uint16Array} runs
 * @param {number} x0
 * @param {number} y1
 * @param {number} cell
 * @param {Float64Array} weights
 * @param {Uint8Array} rect
 * @param {number} i0
 * @param {number} j0
 * @param {number} rw
 * @param {number} gw
 * @param {number} gh
 * @param {number} gx0
 * @param {number} gy1
 * @returns {number}
 */
export function patch_fill(runs, x0, y1, cell, weights, rect, i0, j0, rw, gw, gh, gx0, gy1) {
    const ptr0 = passArray16ToWasm0(runs, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(weights, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(rect, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.patch_fill(ptr0, len0, x0, y1, cell, ptr1, len1, ptr2, len2, i0, j0, rw, gw, gh, gx0, gy1);
    return ret;
}

/**
 * A patch's outline from its cells (runs: row, first, past the last): the edges between its cells and others traced
 * into loops, the loop round its largest stretch kept (or the largest round `at`, x then y, if given), its steps cut
 * twice, simplified by its size to at most 300 nodes, each to two decimals; x, y pairs
 * @param {Uint16Array} runs
 * @param {number} x0
 * @param {number} y1
 * @param {number} cell
 * @param {number} min_tol
 * @param {Float64Array} at
 * @returns {Float64Array}
 */
export function patch_ring(runs, x0, y1, cell, min_tol, at) {
    const ptr0 = passArray16ToWasm0(runs, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF64ToWasm0(at, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.patch_ring(ptr0, len0, x0, y1, cell, min_tol, ptr1, len1);
    var v3 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v3;
}

/**
 * points (x, y pairs) on a grid of `step` inside `ring`, rows from its south edge, the first at half a step in; `cap`
 * (0: none) stops before a row once that many are found
 * @param {Float64Array} ring
 * @param {number} step
 * @param {number} cap
 * @returns {Float64Array}
 */
export function ring_grid(ring, step, cap) {
    const ptr0 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.ring_grid(ptr0, len0, step, cap);
    var v2 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v2;
}

/**
 * the cells of a grid (`w` by `h`, west edge `x0`, north edge `y1`, `cell` m) whose middles are inside `ring`, as runs
 * (row, first, past the last)
 * @param {Float64Array} ring
 * @param {number} w
 * @param {number} h
 * @param {number} x0
 * @param {number} y1
 * @param {number} cell
 * @returns {Uint16Array}
 */
export function ring_runs(ring, w, h, x0, y1, cell) {
    const ptr0 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.ring_runs(ptr0, len0, w, h, x0, y1, cell);
    var v2 = getArrayU16FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 2, 2);
    return v2;
}

/**
 * A site's grass under an outline: of a mesh's grass triangles (aCol's alpha, the finish, 13, its flag taken off)
 * those whose middles (where they stand, `m`) are inside `ring` (map x, y pairs: y = -z), joined by a corner where they
 * stand (2 cm, in three dimensions), and for each stretch the middle of its first triangle in the mesh's own frame
 * (x, y, z each)
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {Uint8Array} col
 * @param {Float64Array} m
 * @param {Float64Array} ring
 * @returns {Float64Array}
 */
export function site_seeds(pos, idx, col, m, ring) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(col, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(m, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF64ToWasm0(ring, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.site_seeds(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    var v6 = getArrayF64FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
    return v6;
}

/**
 * whether one of `pts` (map x, y pairs) lies in a grass triangle of a mesh (`mark` one byte a vertex, `want` its value)
 * where it stands (`m`)
 * @param {Float32Array} pos
 * @param {Uint32Array} idx
 * @param {Uint8Array} mark
 * @param {number} want
 * @param {Float64Array} m
 * @param {Float64Array} pts
 * @returns {boolean}
 */
export function turf_hit(pos, idx, mark, want, m, pts) {
    const ptr0 = passArrayF32ToWasm0(pos, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray32ToWasm0(idx, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArray8ToWasm0(mark, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF64ToWasm0(m, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF64ToWasm0(pts, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ret = wasm.turf_hit(ptr0, len0, ptr1, len1, ptr2, len2, want, ptr3, len3, ptr4, len4);
    return ret !== 0;
}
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
        "./accra_turf_bg.js": import0,
    };
}

const PatchesFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_patches_free(ptr, 1));
const SurfaceFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_surface_free(ptr, 1));
const TurfFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_turf_free(ptr, 1));

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU16FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint16ArrayMemory0().subarray(ptr / 2, ptr / 2 + len);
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
        module_or_path = new URL('accra_turf_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
