/* tslint:disable */
/* eslint-disable */

export class BespokeGrid {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * deepest() for each point (x y z a point), within its zone's bit mask (0: every region): out takes the height
     * and the vertex's normal (4 a point), the height NaN where none was found
     */
    deepest_all(pts: Float64Array, masks: Uint32Array, reach: number, near: number, out: Float64Array): void;
    /**
     * Bespoke's rest drape (ADR-0036): the made cloth (its outer surface: `rest` x y z a vertex, `tris` three a
     * triangle) let fall under gravity onto this body for `frames` frames (drape.rs: stretch hard, bending `flat` of
     * the way to lying flat, each free vertex tethered to its nearest `pinned` one and within its reach of its made
     * place, by `height`, its height over the body), kept drape.rs CLEAR off the skin of its zone (`masks`, a vertex's
     * regions as a bit mask, 0 every region): the draped positions. Nothing pinned: the cloth as made
     */
    drape(rest: Float32Array, tris: Uint32Array, pinned: Uint8Array, height: Float32Array, masks: Uint32Array, flat: number, frames: number): Float32Array;
    /**
     * the maker's body as body.ts holds it: positions, unit normals, each vertex's region, the flat grid (a cell's
     * vertices are items[start[c] .. start[c + 1]]), its low corner and its size in cells
     */
    constructor(pos: Float32Array, normal: Float32Array, region: Uint8Array, start: Int32Array, items: Int32Array, lo: Float64Array, dims: Int32Array);
}

/**
 * A garment level's cloth and what the fit does to it after the wasm's fit (cloth.ts), held in the clothes worker's
 * memory once a garment level (its people share it: fitter.ts ReadyStore): the cloth (clothOf), its rings
 * (ringsOf), the pieces seated on it (seatsOf), its waist (waistOf). A fit's cloth goes in and its render copy comes
 * out, read through the getters (one copy each)
 */
export class ClothFit {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * fitter.ts carried, then the render copy: placed glasses' `pos` carried by bone `b` (its street matrix, 12 a bone,
     * after its map from the rest), read by render_positions and render_normals
     */
    carried(pos: Float32Array, street: Float32Array, from_rest: Float32Array, b: number): void;
    /**
     * skinned's glasses: their rest carried to the street rest by the head's own map (`from_rest` bone `b`), read by
     * render_positions and render_normals
     */
    carried_rest(pos: Float32Array, from_rest: Float32Array, b: number): void;
    /**
     * render vertices to their cloth vertices (`Uint32Array.from(ids, (r) => of[r])`: one past them 0)
     */
    cloth_ids(ids: Uint32Array): Uint32Array;
    /**
     * fitter.ts hatVolume's crown: the triangles none of whose corners is in the brim's group (`brim` −1: none)
     */
    crown(brim: number): Uint32Array;
    /**
     * fitter.ts make's placed glasses: with the editor level's 15 `anchors`, the level's rest with them after it (each
     * with its part) and `ids` theirs; else the level's rest and `ids` (WardrobeEyewear's order) on it
     */
    eyewear(anchors: Float32Array, ids: Uint32Array, reference: string): WardrobeEyewear;
    /**
     * placed glasses' parts (`Uint8Array.from(group, (x) => Math.max(0, x - 1))`), and with `anchors` the editor
     * level's five after them (0, 1, 2, 1, 2)
     */
    eyewear_parts(anchors: boolean): Uint8Array;
    /**
     * placed glasses' rest with the editor level's five anchors after the level's own vertices
     */
    eyewear_pos(anchors: Float32Array): Float32Array;
    /**
     * fitOne after the wasm's fit (in place on `pos`): a bottom's waist line as made (level), the pieces put back over
     * the cloth (seat), then its belt and what rides it (stiffen)
     */
    finish(pos: Float32Array): void;
    /**
     * each cloth vertex's first render vertex (Cloth.first)
     */
    first(): Uint32Array;
    /**
     * fitOne's fit: the wasm's fit under what is worn (`X.fit_under(W, stack, true)`), then `finish` on it
     */
    fit_under(x: WardrobeGarment, body: WardrobeBody, stack: WardrobeStack): Float32Array;
    /**
     * measureStance's `wardrobe_footwear(W, foot, st, cloth.tri, side, landmarks)`
     */
    footwear(body: WardrobeBody, foot: boolean, pos: Float32Array, side: Int8Array, landmarks: string): string;
    /**
     * fitter.ts make's garment: `new WardrobeGarment(cloth.pos, cloth.tri, cloth.group, scaled, pinned, category,
     * template)` on this cloth, without its arrays through JavaScript
     */
    garment(scaled: Uint8Array, pinned: Uint32Array, category: string, template: string): WardrobeGarment;
    /**
     * each cloth vertex's rigid group (Cloth.group)
     */
    group(): Uint8Array;
    has_stiff(): boolean;
    has_waist(): boolean;
    /**
     * fitter.ts hatVolume: the crown's triangles (`brim` −1: none), and `wardrobe_hat_volume` of `pos` over them; none
     * (undefined) where no triangle is the crown's
     */
    hat_volume(pos: Float32Array, brim: number, rim: Uint32Array, landmarks: string): Float32Array | undefined;
    /**
     * tuckOf's: `X.hide(W, cloth.pos, loops, lengths)`, on the cloth as made
     */
    hide_rest(x: WardrobeGarment, body: WardrobeBody, loops: Uint32Array, lengths: Uint32Array): Uint32Array;
    /**
     * fitter.ts levelAnchors: placed glasses' anchors on a level other than the editor's (the bridge, the left and
     * right hinges, the left and right tips)
     */
    level_anchors(): Uint32Array;
    /**
     * cloth.ts level alone (the A/B)
     */
    level_only(pos: Float32Array): void;
    /**
     * fitter.ts make's openings: each opening's render vertices (`ids`, `lengths` a one) as its cloth vertices, each
     * once (`[...new Set(ids.map((r) => of[r]))]`), as [count, ids...] an opening; one past the render vertices
     * (undefined in the TypeScript) 0xffffffff
     */
    loops(ids: Uint32Array, lengths: Uint32Array): Uint32Array;
    morph_delta(): Float32Array;
    morph_index(): Uint32Array;
    morph_keys(): Uint32Array;
    morph_start(): Uint32Array;
    /**
     * clothOf: the level's render positions (3 a vertex, `vertices` of them), its triangles, its rigid groups
     */
    constructor(positions: Float32Array, indices: Uint32Array, rigid: Uint8Array, vertices: number);
    /**
     * each render vertex's cloth vertex (Cloth.of)
     */
    of(): Uint32Array;
    /**
     * the cloth's rest positions (Cloth.pos)
     */
    pos(): Float32Array;
    /**
     * the render copy of cloth positions `pos` and of their normals (toRender, vertexNormals), read by
     * render_positions and render_normals
     */
    render(pos: Float32Array): void;
    render_normals(): Float32Array;
    render_positions(): Float32Array;
    /**
     * the rings' count (the openings and the whole)
     */
    ring_count(): number;
    /**
     * fit's rings and render copy: where the rings stand on `pos` (placeRings, PLACE numbers a ring: returned), the
     * cloth moved by their `edits` (10 a ring; none: not moved, the fit as it is) read by `ringed`, and the render
     * copy of what results (toRender of it and of its vertexNormals) read by render_positions and render_normals
     */
    ring_fit(pos: Float32Array, edits: Float64Array): Float64Array;
    /**
     * ring `i`'s loop (Rings.defs[i].loop)
     */
    ring_loop(i: number): Uint32Array;
    /**
     * Rings.ring and Rings.share (for the A/B)
     */
    ring_of(): Uint8Array;
    ring_share(): Float32Array;
    /**
     * the last ring_fit's cloth moved by its edits
     */
    ringed(): Float32Array;
    /**
     * the seated points (Seats.vertex.length)
     */
    seat_count(): number;
    /**
     * cloth.ts seat alone (the A/B)
     */
    seat_only(pos: Float32Array): void;
    seats_at(): Float32Array;
    seats_start(): Uint32Array;
    seats_tri(): Uint32Array;
    /**
     * Seats' arrays (for the A/B): vertex, tri, at, start
     */
    seats_vertex(): Uint32Array;
    /**
     * pose_render's map set on a garment (WardrobeGarment.set_render(of, tri), copied here, not through JavaScript)
     */
    set_render_on(x: WardrobeGarment): void;
    /**
     * ringsOf: the level's openings (`ids` their render vertices, `lengths` a one), in the manifest's order
     */
    set_rings(ids: Uint32Array, lengths: Uint32Array): void;
    /**
     * seatsOf on the reference's vertices `body`
     */
    set_seats(body: Float32Array): void;
    /**
     * waistOf: its opening's cloth vertices, its category's waistband (m), its belt's triangles ([first, count] pairs)
     */
    set_waist(lp: Uint32Array, width: number, stiff: Uint32Array): void;
    /**
     * measureStance's `wardrobe_sides(st, cloth.tri, crotch)`
     */
    sides(pos: Float32Array, crotch: Float32Array): Int8Array;
    skin_index(): Uint16Array;
    skin_weight(): Float32Array;
    /**
     * fitter.ts skinned's loops for one garment at a skin level: its street rest's render copy (render_positions,
     * render_normals), each render vertex's bones and weights (skin_index, skin_weight: `influences` a vertex), and its
     * correctives' morphs on the render vertices (morph_keys, and morph_start into morph_index and morph_delta)
     */
    skinned(x: WardrobeGarment, level: number): number;
    /**
     * measureStance's soles: each cloth vertex's side where its rigid group is one of `anchored`, else 0
     */
    sole_side(side: Int8Array, anchored: Uint8Array): Int8Array;
    /**
     * cloth.ts stiffen alone (the A/B)
     */
    stiffen_only(pos: Float32Array): void;
    /**
     * toRender of `values`, `k` a cloth vertex
     */
    to_render(values: Float32Array, k: number): Float32Array;
    /**
     * its triangles (Cloth.tri)
     */
    tri(): Uint32Array;
    /**
     * tuckOf's: `X.tucked_under(W, cloth.pos, covered)`, on the cloth as made
     */
    tucked_under_rest(x: WardrobeGarment, body: WardrobeBody, covered: Uint32Array): Uint32Array;
    /**
     * the cloth's vertices
     */
    vertices(): number;
    waist_at(): Float32Array;
    waist_band(): number;
    waist_depth(): Float32Array;
    waist_made(): Float64Array;
    waist_main(): Uint8Array;
    waist_on(): Int32Array;
    /**
     * the stiff band's: which 0 vertex, 1 start, 2 nbr, 3 rider, 4 on (u32); its share by stiff_share
     */
    waist_stiff(which: number): Uint32Array;
    waist_stiff_share(): Float32Array;
    /**
     * Waist's arrays (for the A/B): theta, depth, made, main, on, at; and the stiff band's (an empty array: none)
     */
    waist_theta(): Float32Array;
}

export class Human {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * what one parameter moves (ADR-0001), at the DNA set last: the number of targets, or −1 for a name not known.
     * The targets, their weights and rates are then read through the affected_* views.
     */
    affected(name: string): number;
    affected_ids_ptr(): number;
    affected_rates_ptr(): number;
    affected_scale(): number;
    affected_scale_rate(): number;
    affected_weights_ptr(): number;
    /**
     * bake the DNA set last into the buffers; the determinism hash
     */
    bake(): number;
    /**
     * the last rest bake with the expressions at `weights` (one a shape, expressions.json's order) and the looks
     * added on the CPU, normals and tangents made from the result (bake.rs): what the GPU shows, exactly. The carry is
     * made anew. For the tools and the tests; the hash
     */
    bake_expression(weights: Float32Array): number;
    /**
     * gather every level from the last bake (`posed`: from the last pose instead); the determinism hash
     */
    bake_levels(posed: boolean): number;
    /**
     * bake the DNA set last in the street rig's rest (arms hanging, palms in: rig.rs); the determinism hash. The
     * buffers hold the posed body; `street_ptr` its 48 street joints, `joints_ptr` its full-rig joints as morphed
     */
    bake_street(): number;
    /**
     * the street's levels cut from the pack's body (cut.rs): levels.bin for `spec`, cut::PER_LEVEL numbers a level
     * (close, near, middle, far): the triangles of the head, the hands, the feet and the body; of the eyes, the teeth,
     * the tongue and a lash set (0: left out); the face's share of the error. The same bytes for any body on show
     */
    cut_levels(spec: Float32Array): Uint8Array;
    /**
     * the DNA set last, canonical JSON
     */
    dna(): string;
    /**
     * the carry let go once its lists have been read out (the worker's bake sends them to the page, which draws them
     * on the GPU, and poses nothing with them after): its buffers freed, 13 MB a person, so a worker's next person
     * makes its carry in the same memory instead of the wasm memory growing by one a person (13 Dec 2026). Nothing of
     * the character changes; pose_expression needs `expressions` again after this
     */
    drop_carry(): void;
    /**
     * the DNA set last, in the binary form
     */
    encode(): Uint8Array;
    expr_entries_ptr(): number;
    /**
     * the entries' floats (8 an entry)
     */
    expr_entry_floats(): number;
    expr_offsets_ptr(): number;
    expr_seal_ptr(): number;
    expr_seal_table_len(): number;
    expr_seal_table_ptr(): number;
    /**
     * carry the expressions onto the character of the last rest bake (`bake`), for the GPU (expr.rs): the per
     * render vertex lists (`expr_offsets_ptr`, 2 floats a render vertex: first entry, count), the entries
     * (`expr_entries_ptr`, 8 floats each), the eyeballs (`eye_flags`), the seal (`expr_seal_ptr`, SEAL_STRIDE floats a
     * render vertex: hold, rest gap, side; `expr_seal_table_ptr`, the eyeballs' radii, left then right). The answer (JSON): {entries, most (the longest list), scale (the face's size against the
     * base's), eyes: [cx, cy, cz, r] left then right, blinkGain (the blinks' scale, left and right), blinkColumns,
     * blinkPairs (per blink corrective, per column: its angle, the gain it adds), lipColumns (the lips' seal, per column
     * across the slit: its x in mm, its gain), sealed (render vertices held), sealTable: {rows, cols,
     * stepDeg, stride}}
     */
    expressions(): string;
    /**
     * per render vertex: 0, or 1 / 2 for the left / right eyeball (the looks turn them)
     */
    eye_flags(): Uint8Array;
    /**
     * the face regions per render vertex (FACE_REGIONS index, 255 none; a part's vertices none), for the editor's
     * hover and Blend. Empty before load_face
     */
    face_regions(): Uint8Array;
    /**
     * another person on the same pack (Adam's pool, src/human/pool.ts): the pack's files shared, not copied; the
     * rig, the face, the expressions and the levels as this one has them loaded; its body this one's until its own
     * DNA is set and baked. Fork once the pack is fully loaded (load_face refuses a shared pack)
     */
    fork(): Human;
    /**
     * another Human on this one's pack files, to load a face of its own (load_face): the targets, the base and the
     * controls shared, not read again; this one, faceless, stays as it is. The wardrobe worker's two Humans, the
     * references' without the face and the character's with it, were two whole packs (58 MB each; Adam, 13 Dec 2026).
     * Made from a faceless Human with its rig loaded, then load_face: the same Human as one read with the face
     */
    fork_for_face(): Human;
    /**
     * the full rig's skin a render vertex as the poses skin it (pose.rs Influences::cut, the editor's 8): 8 bones a
     * vertex (rig.json's order), heaviest first, a vertex with fewer padded with bone 0 at no weight
     */
    full_skin_index(): Uint8Array;
    /**
     * the weights to full_skin_index's bones, 8 a render vertex, summing to 1 (the padding 0)
     */
    full_skin_weight(): Float32Array;
    /**
     * the triangle groups: (first index, index count) pairs, the body first, then each face part
     */
    group_count(): number;
    groups_ptr(): number;
    index_count(): number;
    /**
     * index_count of them
     */
    index_ptr(): number;
    influences(): number;
    joint_count(): number;
    /**
     * 3 per full-rig joint (rig.json's order), from the last street bake
     */
    joints_ptr(): number;
    /**
     * the face's landmarks on the last bake, in face.json's order: 3 floats each as baked, then 3 each without the
     * sculpt (as baked less what the sculpt moved them, times the face's scale). Empty before load_face. For the
     * rest pose's bake (bake), not the street bake
     */
    landmark_positions(): Float32Array;
    level_count(): number;
    /**
     * the level's triangles (three level vertices each); fixed per pack
     */
    level_index(l: number): Uint32Array;
    /**
     * the levels (JSON): [{name, vertices, triangles, uv, influences, fold, groups: [{part (-1 the body), first,
     * count}]}]
     */
    level_info(): string;
    /**
     * 3 per level vertex, the last level bake
     */
    level_normal_ptr(l: number): number;
    /**
     * 3 per level vertex, the last level bake
     */
    level_position_ptr(l: number): number;
    /**
     * per level vertex, the render vertex it gathers; fixed per pack
     */
    level_render(l: number): Uint32Array;
    /**
     * 4 street bones per level vertex (u8, heaviest first; the unused weigh 0); fixed per pack
     */
    level_skin_index(l: number): Uint8Array;
    /**
     * 4 weights per level vertex, summing to 1; fixed per pack
     */
    level_skin_weight(l: number): Float32Array;
    /**
     * 4 per level vertex (none without UVs), the last level bake
     */
    level_tangent_ptr(l: number): number;
    /**
     * 2 per level vertex (empty without UVs); fixed per pack
     */
    level_uv(l: number): Float32Array;
    level_vertex_count(l: number): number;
    /**
     * the live drag preview for one parameter (ADR-0001 as amended in Phase 4): the DNA set last is baked with the
     * parameter raised by `up` and lowered by `down` (0: none, at a bound), and the render positions' and normals'
     * slopes each way are kept, per unit of the parameter; then the DNA itself is baked, so the bake buffers hold it.
     * A drag of dc shows bake + max(dc, 0)·slope up + min(dc, 0)·slope down: exact for a control (linear), a
     * secant for a macro, with the stature scale and the floor in it. The hash of the bake
     */
    live(name: string, up: number, down: number): number;
    /**
     * the live slopes: 4 × 3 floats a render vertex (positions up, positions down, normals up, normals down)
     */
    live_ptr(): number;
    /**
     * load the expressions (expressions.json, expressions.htgt: tools/human/expressions.py, ADR-0010), after the
     * face. The answer (JSON): {shapes: [{name, kind}], looks: [{shape, eye ("l" | "r"), yawDeg, pitchDeg}]}
     */
    load_expressions(json_text: string, htgt: Uint8Array): string;
    /**
     * load the face (face.json, face-parts.bin, face-parts.htgt: tools/human/face.py, ADR-0009): the landmarks the
     * sculpt solve reads, and the parts, which join the bake (vertices and triangle groups after the body's) and the
     * rig. The answer (JSON): {parts: [{id, kind, vertices, triangles}], landmarks, slots, renderVertices, indices}
     */
    load_face(face_json: string, bin: Uint8Array, slots: Uint8Array): string;
    /**
     * load the street's levels (levels.bin: tools/human/levels.py, ADR-0014), after the face and the rig; the answer
     * (JSON) is `level_info`'s
     */
    load_levels(bytes: Uint8Array): string;
    /**
     * load the rig (rig.json, rig-joints.htgt, rig-weights.bin); the answer (JSON): {bones, joints, streetBones,
     * worstCutPct (the most of a vertex's weight the cut to 4 dropped)}
     */
    load_rig(rig_json: string, joints: Uint8Array, weights: Uint8Array): string;
    /**
     * the last bake's measurements, cm, in the order of MeasurementPins (measure.rs NAMES)
     */
    measure(): Float32Array;
    /**
     * the DNA's measurements from its weights alone (cm, MeasurementPins' order): the same as `measure` after a plain
     * bake to 1e-3 cm, and right after a street bake too (which poses the bake's own positions)
     */
    measure_weights(): Float32Array;
    constructor(manifest: string, calibration: string, measures: string, base: Uint8Array, bundles: Uint8Array, offsets: Uint32Array);
    /**
     * 3 per vertex
     */
    normal_ptr(): number;
    /**
     * the full rig's skin matrices alone for a street pose (`pose`'s bones, with the extra turns set; no skinning, no
     * normals, the posed buffers left as they were): for a body skinned on the GPU on the full rig (src/human/gpuSkin.ts,
     * Adam at scale, 13 Dec 2026). Read with pose_bones_ptr
     */
    pose_bones(street: Float32Array): void;
    /**
     * the full bones' skin matrices of the last pose: 12 per bone (3 × 4 by rows, street rest to pose)
     */
    pose_bones_ptr(): number;
    /**
     * pose the full rig by a street pose (18 bones' 3 × 4 matrices by rows, street rest to pose: a clip's frame on
     * the body's own joints; or 48 with the fingers', ADR-0013); `mode` 0 the street's own skinning (18 bones, 4 influences), 1 the full rig, 2 the full
     * rig with its correctives, 3 dual quaternions on the full rig (the correctives' reference). The posed body is
     * in the posed_* buffers; the hash
     */
    pose(street: Float32Array, mode: number): number;
    /**
     * the last carry's character at `weights` (as bake_expression, without the bake and the carry made anew):
     * positions, normals and tangents for the tools' many expressions on one character. Needs `expressions` first
     */
    pose_expression(weights: Float32Array): number;
    /**
     * the full bones' extra turns for the poses after (4 per bone, x y z w in the rest's axes, rig.json's order; empty:
     * none): ADR-0013
     */
    pose_extra(extra: Float32Array): void;
    /**
     * the map the hair rides at a level the full rig skins (Adam's open items, 14 Dec 2026): the last pose's full-rig
     * head bone's skin matrix after the street head's map from the body's rest (street_from_rest's), 3 × 4 by rows,
     * the body's rest to the pose. The scalp follows the full rig's head, and that stands a few mm from the street rig's
     * (pose.rs splits the neck's and the spine's turns over more bones, each placed from its own joints): carried by the
     * street head's map, as before, the hair slid 1.5 to 6 mm on the scalp. Empty before a pose, without a rig or a
     * street bake
     */
    pose_hair_head(): Float32Array;
    /**
     * the correctives' weights at the last pose (one per key), and the keys' names (JSON)
     */
    pose_keys(): string;
    /**
     * 3 per vertex, the last pose
     */
    posed_normal_ptr(): number;
    /**
     * 3 per vertex, the last pose
     */
    posed_position_ptr(): number;
    /**
     * 3 per vertex
     */
    position_ptr(): number;
    /**
     * the full rig on the body of the last street bake (pose.rs): its rest, its twist bones' rules and its corrective
     * shapes (made here, per body); the answer (JSON): {keys, moved (vertices over all shapes)}
     */
    prepare_pose(): string;
    /**
     * `prepare_pose` without its correctives (Adam at scale, 14 Dec 2026): the full rig on the body of the last street
     * bake, its 34 keys' shapes left to the first `pose` that reads them (mode 2, the `corrected` skin of the ladder's
     * L0 and L1). Every other pose, `pose_bones` and `pose_extra` read none, and the shapes depend only on this rest
     * and the rig (a bake drops the poser), so they come out the same to the bit whenever they are made. The rig is
     * about 0.6 ms of prepare_pose's 14 (the body worker's prepare: worker.ts, `?lazykeys=0` for the old way). The
     * answer as prepare_pose's ({keys, moved: 0})
     */
    prepare_rig(): string;
    /**
     * set the DNA from the binary form (dna.rs)
     */
    set_dna_binary(bytes: Uint8Array): string;
    /**
     * set the DNA from JSON text; the report (JSON): {ok, issues, unknown, statureM (the bake's), askedStatureM (the
     * DNA's height before the controls), scale, face: {d, sampleMax, unusual}}, or {ok: false, refused}
     */
    set_dna(text: string): string;
    /**
     * 4 street bones per render vertex (u8), heaviest first
     */
    skin_index_ptr(): number;
    /**
     * 4 weights per render vertex, summing to 1
     */
    skin_weight_ptr(): number;
    /**
     * solve the DNA's pins (body.measurementsLocked, cm); the report (JSON): {ok, converged, worstPct, iterations,
     * evaluations, before, after (cm, every measurement), changed: [{field, key?, before, after}]}
     */
    solve(): string;
    /**
     * each street bone's map from the body's rest (as the last street bake morphed it) to the street rest: 12 per bone
     * (3 × 4 by rows; x ↦ turn (x − joint) + its street joint, rig.rs street_rest and repose). ADR-0013: the stage
     * carries the expressions, made in the body's rest, onto a posed head through the head's
     */
    street_from_rest(): Float32Array;
    /**
     * 3 per street bone (48: Clay's 18, then the fingers), in the rest, from the last street bake
     */
    street_ptr(): number;
    /**
     * 4 per vertex (w: handedness)
     */
    tangent_ptr(): number;
    target_count(): number;
    /**
     * the moves `after - before` of the last pose's skin (render vertices, 3 a vertex) taken back to the rest the
     * poses skin from: each moved vertex's by the inverse of its full skin's blend there (full_skin's 8 bones, the last
     * pose's bones), so that rest moved by them is posed by those bones to `after`. The shoes' press made at a still
     * pose and kept in the rest the GPU skins (gpuSkin.ts FullPalette, the near levels): 0 where nothing moved, and the
     * move as it is where the blend cannot be turned back (a vertex squashed to nothing)
     */
    unskin_moves(before: Float32Array, after: Float32Array): Float32Array;
    /**
     * 2 per vertex
     */
    uv_ptr(): number;
    vertex_count(): number;
}

/**
 * fitter.ts overLayer's shape: baseLayerIndices' layer and exposed skin on the base's own triangles (each base vertex
 * its own render vertex), the shape by finish.rs's twin of BaseLayerShape (PoseFinish's layer), made once a Fitter
 */
export class OverLayer {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the body `pos` (3 a base vertex) with the layer's shape on it: `out = pos.slice()`, then BaseLayerShape.apply
     * (pos, vertexNormals(pos, tri, n), out, …) over it
     */
    apply(pos: Float32Array): Float32Array;
    /**
     * `tri` the base's triangles, `n` its vertices, `field` the layer's field a base vertex, `iso` and `offset` the
     * contract's
     */
    constructor(tri: Uint32Array, n: number, field: Float32Array, iso: number, offset: number);
}

/**
 * A person's poses finished (finish.ts PoseFinisher): the set-ups given once, then `finish` a pose. Inputs are
 * written through views (`position_ptr`, `normal_ptr`, `street_ptr`, `bones_ptr`) or copied from other wasm memory
 * (`finish_from`, the Human's posed buffers); outputs read through views (`position_ptr` pressed in place,
 * `hide_ptr`, `shape_*_ptr`, `bounds_ptr`). Every buffer is made at set-up.
 */
export class PoseFinish {
    free(): void;
    [Symbol.dispose](): void;
    bones_len(): number;
    bones_ptr(): number;
    /**
     * the bounds: box min x y z, max x y z, sphere centre x y z, radius (10 doubles)
     */
    bounds_ptr(): number;
    clear_layer(): void;
    clear_shoes(): void;
    /**
     * the pose finished (PoseFinisher.finish): the skin written into `position_ptr` and the rest pressed in place,
     * the hide, the shape and the bounds made. Its bits: FINISHED_SHOES (the hide made), _SHAPE, _OUTSIDE, _NAN_SORT
     */
    finish(): number;
    /**
     * `finish` with the skin and the full rig's bones copied in from elsewhere in this module's memory (the Human's
     * posed buffers: posed_position_ptr, posed_normal_ptr, pose_bones_ptr), the street written into `street_ptr`.
     * # Safety
     * each pointer is to as many floats as this finisher holds (3 a vertex, `bones_len`) in this module's memory
     */
    finish_from(position: number, normal: number, bones: number): number;
    hide_len(): number;
    /**
     * the shoes' hide mask (a bit a triangle of the press's), `hide_len` words
     */
    hide_ptr(): number;
    /**
     * a person's finisher: `vertices` the posed skin's render vertices, `street` and `bones` its pose's floats (the
     * street's matrices, 12 a bone; the full rig's, 12 a bone)
     */
    constructor(vertices: number, street: number, bones: number);
    normal_ptr(): number;
    /**
     * the pose's skin (3 a vertex): written before `finish`, pressed in place by it
     */
    position_ptr(): number;
    /**
     * the base layer's shape (baseLayer.ts LayerShapeSetup): made once here (BaseLayerShape's constructor)
     */
    set_layer(src: Uint32Array, layer: Uint32Array, vertices: number, field: Float32Array, exposed: Uint8Array, offset: number, outer: Uint32Array, outside: boolean): void;
    /**
     * the placed shoes' press (shoe.ts ShoePress), flat: each foot's vertices (`feet_*`) and moves, each leg's
     * vertices, the triangles; `full` the full rig's foot L, foot R, shin L, shin R (−1: not in it); `b` both shoes'
     * placements on their feet (16 + 16, by columns); `shaft_b` the shafts' on the shins (empty: no shaft) with the
     * legs' weights and deep flags; the hide maps of each side and their boxes (lo xyz, hi xyz, left then right);
     * the measures (`size` 3, the stations' arrays, `back` and `front` with `has` bit 1 back, bit 2 front: not null)
     */
    set_shoes(feet_l: Uint32Array, feet_r: Uint32Array, legs_l: Uint32Array, legs_r: Uint32Array, tri: Uint32Array, full: Float64Array, from_rest: Float32Array, b: Float64Array, shaft_b: Float64Array, shaft_w_l: Float32Array, shaft_w_r: Float32Array, shaft_deep_l: Uint8Array, shaft_deep_r: Uint8Array, moves_l: Float32Array, moves_r: Float32Array, scale: number, hide_l: Float32Array, hide_r: Float32Array, boxes: Float64Array, size: Float64Array, insole: Float64Array, inner_width: Float64Array, inner_mid: Float64Array, inner_top: Float64Array, back: number, front: number, has: number): void;
    /**
     * the layer's shape (3 a render vertex of the layer's set-up, `shape_len` floats each); `shape_out_*` kept
     * outside the skin (null: not asked)
     */
    shape_len(): number;
    shape_nrm_ptr(): number;
    shape_out_nrm_ptr(): number;
    shape_out_pos_ptr(): number;
    shape_pos_ptr(): number;
    street_len(): number;
    street_ptr(): number;
    vertices(): number;
}

/**
 * what sink_under gives: the cloth let down (cage positions), and its triangles not drawn (packed, a bit a triangle)
 */
export class SunkCloth {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    covered(): Uint32Array;
    pos(): Float32Array;
}

/**
 * `thin`, for the tools: the corners' source vertices, the new places, each triangle's source
 */
export class ThinnedMesh {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    corner(): Uint32Array;
    of(): Uint32Array;
    pos(): Float32Array;
}

/**
 * A body as the fit sees it (Phase C): the body cage, and the body's signed distance (geom::sdf, built once on hm08
 * and refitted to each bake). `set` takes a bake at rest, in the base's topology.
 */
export class WardrobeBody {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * another body for another person's fit in the same worker (Adam's pool, src/human/pool.ts): the cage, the
     * topology and the distance field as this one holds them, without reading the files and building them again
     */
    fork(): WardrobeBody;
    constructor(base_bin: Uint8Array, cage_bin: Uint8Array);
    /**
     * a body bake at rest (3 floats a base vertex)
     */
    set(pos: Float32Array): void;
    /**
     * the base triangles the masks are over (3 base vertices each), in their order
     */
    triangles(): Uint32Array;
}

/**
 * G4: a pair of glasses (§7.11, categories::eyewear), placed by the landmarks
 */
export class WardrobeEyewear {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * `pos` on the reference head; `part` each vertex's (0 the front, 1 the left temple, 2 the right); `ids` the
     * bridge anchor, the left and right hinges, the left and right temple tips; `reference` the head's landmarks (JSON)
     */
    constructor(pos: Float32Array, part: Uint8Array, ids: Uint32Array, reference: string);
    /**
     * what the last solve did, as JSON
     */
    report(): string;
    /**
     * on a head (`landmarks`, JSON), the front pushed off `body`'s face (as last set) when `clear`; `nose` the nose
     * bridge's delta (3 floats, or empty). The positions
     */
    solve(body: WardrobeBody, landmarks: string, clear: boolean, nose: Float32Array): Float32Array;
}

/**
 * A garment level being fitted (Phase C): bound once on its authoring body, then fitted to any body.
 * (The garment, its binding and its skin, made on its reference and the same for everyone, are in Rc: `fork` gives
 * another person the garment without copying them; a rigid group's shape set for a body copies the garment on write,
 * a fork's own then. Adam, 13 Dec 2026)
 */
export class WardrobeGarment {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * C1–C2 on the authoring body (`body` set to it). `quantise`: keep the binding as HGLD v1 holds it, so every fit
     * after is the game's. What the binding found, as JSON.
     */
    bind(body: WardrobeBody, quantise: boolean): string;
    /**
     * G3: the reposed shoe bent at the balls for its pitches (categories::footwear::break_ball): the street rest the
     * heel pose wants. `landmarks` the street rest's (JSON), `side` each vertex's (wardrobe_sides), `pitch` the left's
     * and the right's (wardrobe_footwear's). The bent street rest
     */
    break_ball(landmarks: string, side: Int8Array, pitch: Float32Array): Float32Array;
    /**
     * E1: §8's inner and outer cages of the last fit on `body` (`fit_over`'s), cage-topology order: the inner's 3 floats
     * a cage vertex, then the outer's
     */
    cages(body: WardrobeBody): Float32Array;
    corrective_count(): number;
    corrective_deltas(k: number): Float32Array;
    /**
     * J2: key `k`'s corrective on the current body (repose's) as a sparse morph target: the cloth vertices it moves, and
     * their deltas (3 a vertex) in the street rest. Its weight is the body's own key's (Human::pose_keys), mirrored
     */
    corrective_ids(k: number): Uint32Array;
    /**
     * the correctives' sizes on the current body (vertices a key), as JSON
     */
    corrective_sizes(): string;
    /**
     * the cage vertices the garment covers (1 a covered one), from its binding: the same on every body
     */
    cover(body: WardrobeBody): Uint8Array;
    /**
     * signed distances per vertex of `pos` (a pose of the garment) to the skin of `body` as last set: `mask` 0 the
     * vertex's own region and those linked to it (the fit's and the report's), 1 its own region only, 2 every region
     */
    distances_at(body: WardrobeBody, pos: Float32Array, mask: number): Float32Array;
    /**
     * the last fit's signed distance per vertex to the skin of its own regions (+∞ beyond reach): the penetration
     * dots' data (I2)
     */
    distances(body: WardrobeBody): Float32Array;
    /**
     * the keys' own correctives that best give every recorded drape: for each vertex, the shapes S minimising
     * Σ_poses |Σ_k a_k S_k − D|² + ridge Σ_k |S_k|² (the poses' activations the same for every vertex, so one solve),
     * added to the garment's own and the record cleared. Returns how many keys were given a shape
     */
    drape_fit(ridge: number, smooth: number): number;
    /**
     * the run under way (the check's and the look's): the skinned cloth it was last carried with, then the draped
     */
    drape_preview(): Float32Array;
    /**
     * the run's drape recorded for the fit, in the pose the last drape_step was in: the drape less the skinned cloth,
     * carried back to the street rest by each vertex's inverse blended turn, with the activations of the keys the pose
     * drives. Returns how many vertices the drape moved more than a millimetre
     */
    drape_record(human: Human, which: number): number;
    /**
     * Bespoke D6 (ADR-0034), at tool time: one step of a hang's drape, in the pose `body` and `human` were last given,
     * on the reposed garment skinned as the check poses it (`which` 0 or 1, with its correctives). `first` begins the
     * run at the skinned cloth (the rest's, at the start of a sweep); otherwise the run is carried to it (drape.rs
     * Drape::step: the cloth rides the skinning) and `frames` frames solved against the posed body. Its support (the
     * vertices the hang's rule leaves the body's weights) is pinned where the skinning puts it
     */
    drape_step(body: WardrobeBody, human: Human, which: number, first: boolean, frames: number): void;
    /**
     * the triangles drawn (3 indices each): all but a tucked top's hidden ones
     */
    drawn(): Uint32Array;
    /**
     * C3–C5 on `body`, with the push-out when `resolve`: the fitted positions
     */
    fit(body: WardrobeBody, resolve: boolean): Float32Array;
    /**
     * E2: fitted over what `stack` holds (the garments put on before it, on this body), then put on the stack. A
     * garment first on is fitted as `fit` fits it. The fitted positions
     */
    fit_over(body: WardrobeBody, stack: WardrobeStack, resolve: boolean): Float32Array;
    /**
     * fit_over without putting it on the stack: the runtime puts it on with its ring edits (put_on), so the layers
     * above fit over the cloth as edited (the K4 review: a tee's hem widened went through the jacket over it)
     */
    fit_under(body: WardrobeBody, stack: WardrobeStack, resolve: boolean): Float32Array;
    /**
     * the garment for another person in the same worker (Adam's pool, 13 Dec 2026): what it is and what was made on
     * its reference (the garment, its binding and its skin) shared, not copied; everything a fit makes on a body its
     * own from here. A fork of a garment made ready is that garment made ready again, to the bit
     */
    fork(): WardrobeGarment;
    has_render(): boolean;
    /**
     * F1–F2 (§7.8, ADR-0021): the body's skin this garment hides, made on `body` as last set with the garment at
     * `pos` (at import: its band's reference body and the garment's rest, W7; the check also makes it on other bodies
     * to compare). `loops`: its opening loops' vertices one loop after another, `lengths` each loop's count. The base
     * vertices covered, packed (32 a word, the lowest bit first); hide_triangles and hide_report after
     */
    hide(body: WardrobeBody, pos: Float32Array, loops: Uint32Array, lengths: Uint32Array): Uint32Array;
    /**
     * what the last `hide` did, as JSON
     */
    hide_report(): string;
    /**
     * the base triangles the last `hide` hides, packed (HGLD's bodyHideMask at the editor level)
     */
    hide_triangles(): Uint32Array;
    /**
     * J6: `hide` for the street's packed people (ADR-0026), seen from metres off and walking, not up close in the
     * editor: the cloth met `extra` farther than the template's hideDistance, and the slit's views within `slit_deg`
     * of the skin's normal (the editor's 80°: skin within 5.7 gaps of an opening drawn). Skin left drawn under cloth
     * shows through it as the street's people walk without correctives; skin hidden by a slit shows the cloth's
     * inside, a shadow at the street's distances
     */
    hide_tuned(body: WardrobeBody, pos: Float32Array, loops: Uint32Array, lengths: Uint32Array, extra: number, slit_deg: number): Uint32Array;
    /**
     * E2 in the street rest: after `repose`, the garment pushed clear of what `stack` holds there (`body` set to the
     * street rest), and put on it; the poses start from it. The street-rest positions
     */
    layer_street(body: WardrobeBody, stack: WardrobeStack): Float32Array;
    /**
     * what the street never reads let go (the pooled worker's, once the garment is made ready; Adam, 13 Dec 2026): the
     * transfer's dense weights (skin_dense, the checks'), level 1 (the close level at 4: J2's skinned meshes and the
     * drape's record, the tools') and level 4 (the check's comparison; kept for a garment whose repose fades by it,
     * correctives 4). The levels the street poses with (0, 2) and reposes with (3) stay as they are
     */
    lean(): void;
    leg_held(): number;
    /**
     * the hang's holds off the legs on the current body (skin::hold: repose's), and how many vertices the last pose
     * moved by them
     */
    leg_holds(): number;
    /**
     * the cage lift the last `fit_over` used (a float a cage vertex)
     */
    lifted(): Float32Array;
    /**
     * this garment's lining at `pos` on `body`, packed, a bit a triangle: settle::lining
     */
    lining(body: WardrobeBody, pos: Float32Array, band: number, loops: Uint32Array): Uint32Array;
    /**
     * `lining` of the garment at rest, on the reference body it was made on
     */
    lining_rest(body: WardrobeBody, band: number, loops: Uint32Array): Uint32Array;
    /**
     * H4–H5 (ADR-0024): this level as HGLD v1 bytes, from its binding (`bind`, quantised), its skin (`transfer_skin`),
     * its correctives (`repose` on the authoring body) and what the importer measured on it. The render vertices split
     * the cloth's at UV seams: `split` is each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the
     * render triangles. A render vertex takes its cloth vertex's position, normal, binding, skin and group, so the
     * vertices at one rest position are one cloth vertex again when the level is read (the fit runs on the cloth).
     * `which` the skin's level (0 the full rig at 8, 1 at 4, 2 the street's 18 at 4; the correctives go with 0 and 1),
     * `level` the garment level's index, `cages` the inner then the outer cage (`cages`), `hide` the body hide mask at
     * the matching body level over `body_triangles`, `rigid_groups` the manifest's count
     */
    lod(body: WardrobeBody, level: number, which: number, split: Uint32Array, uvs: Float32Array, indices: Uint32Array, cages: Float32Array, hide: Uint32Array, body_triangles: number, rigid_groups: number): Uint8Array;
    /**
     * `pos` the rest positions, `indices` 3 a triangle, `group` each vertex's rigid group (0 none), `scaled` the
     * rigidScaled groups' ids, `pinned` the opening loops' vertices; `category` and `template` by their registry names
     */
    constructor(pos: Float32Array, indices: Uint32Array, group: Uint8Array, scaled: Uint8Array, pinned: Uint32Array, category: string, template: string);
    /**
     * ADR-0030: the garment's own correctives (one a body key; set_own_correctives' or own_push's), as sparse shapes
     */
    own_corrective_count(): number;
    own_corrective_deltas(k: number): Float32Array;
    own_corrective_ids(k: number): Uint32Array;
    /**
     * ADR-0030, at tool time: the garment pushed off the body in the pose `body` and `human` were last given (a key's
     * pose, wardrobe_key_turns', or any other the tool samples), on the reposed garment. Posed as the check poses it
     * (the full rig, `which` 0 at 8 influences or 1 at 4, with its correctives), each vertex the check calls inside
     * (contact::classify's OWN or LINKED_CLEAR) is moved out along its skin's normal to `margin` (m) over it; each move
     * spreads to the cloth around within `reach`, or three times its own length when that is more (m along its edges,
     * fading as (1 - d/reach)², the largest that reaches a vertex kept) and is carried back to the street rest by the
     * inverse of the vertex's blended turn. The move is shared among the keys the pose drives, a_k / Σ a² of it to key
     * k's own corrective (the least change that gives the whole move at this pose, Σ a_k δ_k = δ); a pose that drives
     * none is left. A hang (Bespoke D6, ADR-0034) passes `lift` (m, 0 for every other garment): cloth inside a limb's
     * side or underside (its skin's normal under LIFT_NORMAL_Y up) is lifted straight up over it instead, when that
     * clears it within `lift` and within LIFT_PER_MOVE times the move out along the normal: a calf raised behind lifts
     * the hem over it, where moved out sideways the hem wrapped the ankle and the foot came through the cloth. Returns
     * how many vertices it found inside
     */
    own_push(body: WardrobeBody, human: Human, which: number, margin: number, reach: number, lift: number): number;
    /**
     * Bespoke D6 (ADR-0034): a hang's own correctives smoothed over about `radius` of the cloth (m), each key's moves
     * by drape_fit's Jacobi passes, the cloth at the support (a hang share under a half) kept as it is and moves under
     * `floor` (m) dropped. Many poses' pushes into one key are crumpled cloth at each pose between them; the push that
     * follows clears what the smoothing leaves inside. Returns the passes
     */
    own_smooth(radius: number, floor: number): number;
    /**
     * how many of its own correctives the last set_own_correctives limited (skin::hold limit), and the steepest edge
     * of them as they are now (the check's: a move apart over its edge's length)
     */
    own_steeped(): number;
    own_steepest(): number;
    /**
     * each vertex of `pos` (a pose of the garment) against `body` as last set (the body in the same pose):
     * skin::contact's classes, 0 clear, 1 inside its own region's skin, 2 inside a linked region's (1 and 2:
     * penetration), 3 inside where the body touches itself under the cloth, 4 inside an unlinked region's (3 and 4:
     * contact); after transfer_skin
     */
    penetration_at(body: WardrobeBody, pos: Float32Array): Uint8Array;
    /**
     * the garment posed as the body was by its last `pose` (`street`: the same 18 matrices): `which` 0 the full rig
     * at 8 influences, 1 at 4, 4 at 8 by the body's own weights unmasked (with `correct`, the correctives first, at
     * the body's keys' weights), 2 the street's 18
     */
    pose(human: Human, street: Float32Array, which: number, correct: boolean): Float32Array;
    /**
     * Fitter.pose's work for this garment in one call (Adam at scale, 13 Dec 2026): `pose`, then cloth.ts toRender of
     * it and of its vertexNormals, bit for bit; read with render_positions and render_normals
     */
    pose_render(human: Human, street: Float32Array, which: number, correct: boolean): void;
    /**
     * what the last push-out (fit_over's or layer_street's) did, as JSON: the vertices it moved, the most (m)
     */
    pushed(): string;
    /**
     * J1's cache: `pos`, this garment's fit_over on this body over the same garments below (kept from an earlier fit),
     * put on `stack` as fit_over leaves it, without fitting again: the layers above a changed one re-fit over it, and
     * those below are only put back. The tuck (set_tucked) must be as it was for that fit
     */
    put_on(body: WardrobeBody, stack: WardrobeStack, pos: Float32Array): void;
    /**
     * each vertex's region (body::REGIONS) as the binding chose it
     */
    regions(): Uint8Array;
    /**
     * the last pose_render's render normals
     */
    render_normals(): Float32Array;
    /**
     * the last pose_render's render positions (3 a render vertex)
     */
    render_positions(): Float32Array;
    /**
     * the last pose_render's bounding sphere, as three.js's computeBoundingSphere makes it: centre x, y, z, radius
     */
    render_sphere(): Float64Array;
    /**
     * the last pose_render's squeeze for its wrinkles (wrinkleField.ts) against the fit's `rest`, 3 a render vertex
     */
    render_wrinkle(rest: WrinkleRest): Float32Array;
    /**
     * C6, the last fit's report as JSON
     */
    report(body: WardrobeBody): string;
    /**
     * the garment fitted to a body (`fitted`, in the body's rest as baked) into the street rest, by the body's own
     * weights under it (the repose's level, ADR-0020) and the body's own map (Human::street_from_rest, after
     * bake_street); with the body's correctives (prepare_pose), the garment's own through its binding (§7.7). The
     * garment in the street rest
     */
    repose(body: WardrobeBody, human: Human, fitted: Float32Array): Float32Array;
    /**
     * §7.9's rigidity of `pos` (the largest RMS of a rigid group off its shaped rest's Kabsch fit), in metres
     */
    rigidity_at(pos: Float32Array): number;
    /**
     * G3: the rigid groups the push-out leaves where the binding puts them (the category's `anchored`: a shoe's sole
     * and heel blocks), the cloth within fit::HOLD of them spared the push in part; the others not
     */
    set_anchored(groups: Uint8Array): void;
    /**
     * how `repose` makes the correctives: 1 the body's through the binding's cage anchors (§7.7's formula as written,
     * the default: ADR-0020), 2 the body's through each vertex's closest skin point, 0 the garment's own by the body's
     * rule at the keys' strength, 3 at full strength (Poser::shapes_of): the check's comparisons; 4 the body's through
     * the binding faded to the garment's own by the body's rule where the garment's weights part from the body's at a
     * key (ADR-0030: a made garment's)
     */
    set_correctives(how: number): void;
    /**
     * the two-scale detail's strength for the next bind (§7.3, the fit template's `detail`): a street level made by
     * Kobina's remesh (tools/human/wardrobe/remesh_levels.mjs; Adam at scale, items 3 and 4, 14 Dec 2026) is bound
     * at 0, its cloth itself to the cage. The detail is the cloth's folds over its smoothed self, and a level of a few
     * hundred triangles has no folds: smoothed at the close level's ten steps its broad triangles shrank by 4 cm at
     * the median and up to 18 at the far level (the levels cut before the remesh: 9 and 27), and that gap, turned
     * with the fitted surface's frames on another body, threw a point of a zip jacket's back hem 16 cm out
     */
    set_detail(k: number): void;
    /**
     * the template's detail strength (§7.3), before `bind`: 0 binds the garment itself, the shrink-wrap §7.3 fixes (the
     * check's comparison)
     */
    set_detail_strength(k: number): void;
    /**
     * Bespoke D6: a hang's slit for the next transfer_skin (`at` 0 none, 1 left, 2 right, 3 front, 4 back; `top` its
     * top's height on the reference)
     */
    set_hang_slit(at: number, top: number): void;
    /**
     * the garment level this is (the fitter's, as it makes it ready: 0 the editor's .. 4 far). The stack's fit over the
     * coarse levels (CLEARANCE) runs from the near level down: the editor and close levels' cloth is fine enough for
     * the push-outs alone, and at the editor's the two would cost an outfit of four 126 ms, not 38
     */
    set_level(level: number): void;
    /**
     * G1–G2: the opening loops by name, as JSON [{"name": ..., "loop": [vertex ids]}, ...] (the manifest's, or what
     * `wardrobe_openings` matched); the waistband's band is taken from its opening
     */
    set_openings(json: string): void;
    /**
     * ADR-0030: the garment's own correctives, a pack's (its level's flagged ones, in cloth vertices) or the tool's:
     * `keys` each shape's body key (the flag allowed), `counts` its vertices, `ids` and `deltas` (3 a vertex, in the
     * street rest) one shape after another; a vertex twice in a shape (a pack's render copies) kept once. They replace
     * any before, are kept across bodies, and repose adds them to the body's carried across
     */
    set_own_correctives(keys: Uint32Array, counts: Uint32Array, ids: Uint32Array, deltas: Float32Array): void;
    /**
     * the render map (cloth.ts Cloth.of: each render vertex's cloth vertex) and the cloth's triangles (Cloth.tri), for
     * pose_render: set once a garment level (its forks made after share it)
     */
    set_render(of: Uint32Array, tri: Uint32Array): void;
    /**
     * G3–G5: a rigid group's shape on the body the next fit is for: `kind` 0 as authored, 1 scaled by `s` about its
     * centroid, 2 scaled by `s` along the unit axis (x, y, z) only
     */
    set_shape(group: number, kind: number, x: number, y: number, z: number, s: number): void;
    /**
     * G3: a shoe's toe stiffness for the next transfer_skin (0 free, 1 locked: the toe bones' weight moved onto the foot)
     */
    set_toe_stiffness(k: number): void;
    /**
     * E3: worn tucked, these triangles (tucked_under's) are hidden and left off the stack, so the bottom fits over the
     * rest; empty, untucked
     */
    set_tucked(hidden: Uint32Array): void;
    /**
     * The one-time drape (settle.rs; Kobina, 20 Dec 2026: "ahead of time drape. one only"): `pos`, this garment as
     * fitted over `stack` on `body`, given `room` (m) off what carries it, let fall by `fall` (0 as fitted, 1 all the
     * way) with a cloth of softness `soft` (0 a canvas, 1 a fine jersey) for `frames` frames, and pushed clear again of
     * the skin and of what it is worn over. The same numbers give the same cloth, so an outfit keeps the numbers alone
     */
    settle(body: WardrobeBody, stack: WardrobeStack, pos: Float32Array, fall: number, room: number, soft: number, frames: number): Float32Array;
    /**
     * G5: the brim (rigid group `group`) scaled by the head: the crown's rim loop `rim` fitted (`fitted`, a fit with
     * the brim as authored) over at rest, clamped to headScale. Sets the shape for the next fit; the scale
     */
    shape_brim(group: number, rim: Uint32Array, fitted: Float32Array): number;
    /**
     * G3 (a shoe worn as one shell, its whole a rigid group `group`, side +1 left / −1 right): shaped for a foot along
     * its length as a sole is (footwear::sole_shape), across it by `across` and upright by `up` (the target foot's
     * width and height at the ball over the reference's, measured by the caller on the bodies), so a wider or higher
     * foot isn't through it; the height from the shell's sole (fit::rigid::Shape::Frame).
     * [axis x, y, z, along, across, up, ease, L_r, L_t]
     */
    shape_shell(group: number, side: number, reference: string, target: string, across: number, up: number): Float32Array;
    /**
     * G3: the sole (rigid group `group`, on side +1 left / −1 right) shaped for a foot: scaled along the reference
     * foot's length by (L_t + e) / (L_r + e) (footwear::sole_shape). `reference` and `target`: the landmarks as JSON.
     * [axis x, y, z, scale, ease, L_r, L_t]
     */
    shape_sole(group: number, side: number, reference: string, target: string): Float32Array;
    /**
     * the inner face's vertices bound to the outer face on the current body (skin::shell: repose's), and how many the
     * last pose placed
     */
    shell_bound(): number;
    shell_placed(): number;
    /**
     * this garment's cloth at `pos` let down where `over` (at `over_pos`) covers it, and its triangles covered to `keep`
     * metres from what shows: settle::sink
     */
    sink_under(body: WardrobeBody, pos: Float32Array, over: WardrobeGarment, over_pos: Float32Array, keep: number): SunkCloth;
    /**
     * a level's weights (0 full at 8, 1 full at 4, 2 street at 4, 3 the repose's): bones (full-rig ids for 0–1,
     * street ids for 2–3), `influences` a vertex, heaviest first
     */
    skin_bones(which: number): Uint16Array;
    /**
     * the transfer's own weights before any cut: the bones that appear (full-rig ids), then a row a vertex
     */
    skin_dense_bones(): Uint16Array;
    skin_dense(): Float32Array;
    skin_influences(which: number): number;
    /**
     * what the last transfer did (D5's report), as JSON: stage 1's copies, stage 2's unknowns and its solve, the
     * masks' largest removal, the refills, the rigid groups, and the largest share each level's cut lost
     */
    skin_report(): string;
    skin_weights(which: number): Float32Array;
    /**
     * the smooth surface S at rest (C2), for pictures
     */
    smooth(): Float32Array;
    /**
     * the fit's own strain per triangle of `pos` (a pose of the garment) against `body` as last set (the body in the
     * same pose): what the cloth adds over its cage's own change from the binding's body, as `strains(body, true)`
     * reads it for the fit (Bespoke Phase 5's check: a tight dress's stride under §14's strain gate)
     */
    strains_at(body: WardrobeBody, pos: Float32Array): Float32Array;
    /**
     * the last fit's strain per triangle, the fit's own (`own`, what the gate reads) or §7.9's as written: the
     * strain heat-map's data (I2) and the check's pictures
     */
    strains(body: WardrobeBody, own: boolean): Float32Array;
    /**
     * J2: the garment in the street rest on the current body (repose's), what a skinned mesh's rest is
     */
    street_rest(): Float32Array;
    /**
     * D1–D3 (§7.6) on the authoring body (`body` set to it, the garment bound on it): the full rig's weights, cut to
     * 8 and to 4, and reduced to the street's bones. `landmarks`: the authoring body's, as JSON {name: [x, y, z]} (the
     * sleeves' shoulder rule). What the transfer did, as JSON
     */
    transfer_skin(body: WardrobeBody, rig: WardrobeRig, landmarks: string): string;
    /**
     * E3: as a top tucked into a bottom, its triangles inside it (packed, a bit a triangle), hidden: those over skin
     * the bottom's body hide mask hides (`bottom_covered`, the bottom's `hide` on the same body, its base vertices
     * packed). `pos` the top on `body` (at import, the band's reference and the garment's rest; the mask, made once
     * there, serves every body). Not kept: set_tucked
     */
    tucked_under(body: WardrobeBody, pos: Float32Array, bottom_covered: Uint32Array): Uint32Array;
    /**
     * the triangles the untangle looks at on the current body (a hang's all but slivers; skin::untangle: repose's), and
     * the last pose's turned before it and after it
     */
    untangle_triangles(): number;
    untangled(): Uint32Array;
}

/**
 * A remeshed mesh as a street level's cloth (import::outer::level_cloth): welded, its open loops matched to the editor
 * level's openings (`ed_pos`, `loops` flat and `lens`), its render vertices by material
 */
export class WardrobeLevelCloth {
    free(): void;
    [Symbol.dispose](): void;
    groups(): Uint32Array;
    /**
     * the triangles in the render vertices, by material, and the groups (material, first triangle, count)
     */
    indices(): Uint32Array;
    loop_lens(): Uint32Array;
    /**
     * each opening found: its index among the editor level's
     */
    loop_openings(): Uint32Array;
    /**
     * their loops in the cloth's vertices, flat, and each one's count
     */
    loops(): Uint32Array;
    /**
     * `pos`, `uv` a vertex, `tri`, `mat` a triangle: the remesh's
     */
    constructor(pos: Float32Array, uv: Float32Array, tri: Uint32Array, mat: Uint32Array, ed_pos: Float32Array, loops: Uint32Array, lens: Uint32Array);
    /**
     * the cloth, welded
     */
    pos(): Float32Array;
    /**
     * the render vertices: each one's cloth vertex, and its UV
     */
    split(): Uint32Array;
    tri(): Uint32Array;
    /**
     * the open loops no opening took
     */
    unmatched(): number;
    uvs(): Float32Array;
}

/**
 * A garment's editor level's outer surface, for its street levels made again by Kobina's remesh (Adam at scale, items
 * 3 and 4, 14 Dec 2026; import::outer::outer): the main piece (its soft triangles split at the openings, the one
 * bordering half the openings' edges that lies farthest from the body) and the extras that stand off it and can be
 * seen from outside (a hood's shell, a collar's top, a pocket's face), the scraps left out
 */
export class WardrobeOuter {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * each extra piece's share of the main piece's area, and how far it stands off it (the 99th centile, the most, m)
     */
    extra_stats(): Float64Array;
    /**
     * extra piece `i`'s triangles
     */
    extra_tris(i: number): Uint32Array;
    /**
     * the extra pieces, the largest first
     */
    extras(): number;
    /**
     * the main piece's triangles
     */
    main_tris(): Uint32Array;
    /**
     * `pos`, `idx` the editor level (its render vertices); `rigid` each vertex's rigid group (0 the cloth; empty: all
     * cloth); `loops` the openings' loops in its vertices, flat, `lens` each one's count; the body's surface
     */
    constructor(pos: Float32Array, idx: Uint32Array, rigid: Uint8Array, loops: Uint32Array, lens: Uint32Array, body_pos: Float32Array, body_idx: Uint32Array);
    /**
     * its mean distance off the body, m
     */
    off(): number;
    /**
     * the pieces the soft triangles fell into
     */
    pieces(): number;
    scrap_share(): number;
    /**
     * the scraps left out, and their share of the main piece's area together
     */
    scraps(): number;
}

/**
 * The body's weights on the full rig and its street bones (rig.json, rig-weights.bin): what the skin transfer copies
 */
export class WardrobeRig {
    free(): void;
    [Symbol.dispose](): void;
    bones(): number;
    constructor(rig_json: string, weights: Uint8Array);
    /**
     * each full bone's street bone among the 18
     */
    street_of(): Uint8Array;
    /**
     * each base vertex's weights on the 18 street bones (a full bone's on its street bone, the fingers' on their
     * hand), 18 a vertex, summing to 1: what the street's LBS skins the body by (the importer's unposing reads them)
     */
    street_weights(): Float32Array;
}

/**
 * What is worn on one body so far, in one state (the fit, or the street rest; Phase E): the garments put on
 * (WardrobeGarment::fit_over, layer_street) in the outfit's order, as a height field over the body cage of what is
 * drawn of each (layers::Field), and over the fit each body-cage vertex's highest outer height (the cages').
 */
export class WardrobeStack {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * nothing worn
     */
    clear(): void;
    /**
     * the heights (a float a cage vertex)
     */
    heights(): Float32Array;
    constructor(body: WardrobeBody);
    worn(): number;
}

/**
 * Some of a level's triangles as a mesh for the remesh (import::outer::sub_mesh): `groups` the level's (material, first
 * triangle, count, three a group), `tris` the triangles wanted. Its positions, UVs, triangles and their materials
 */
export class WardrobeSubMesh {
    free(): void;
    [Symbol.dispose](): void;
    mat(): Uint32Array;
    constructor(pos: Float32Array, uv: Float32Array, idx: Uint32Array, groups: Uint32Array, tris: Uint32Array);
    pos(): Float32Array;
    tri(): Uint32Array;
    uv(): Float32Array;
}

/**
 * A garment's rest for its wrinkles (wrinkleField.ts WrinkleRest, made once a fit), and its scratch: the clothes
 * worker keeps one a fitted garment and works out each pose's squeeze with it (WardrobeGarment::render_wrinkle)
 */
export class WrinkleRest {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * the squeeze on `pos` (its render positions, 3 a vertex), 3 a vertex
     */
    field(pos: Float32Array): Float32Array;
    /**
     * the fitted garment's render positions (3 a vertex), UVs (2) and triangles
     */
    constructor(pos: Float32Array, uv: Float32Array, index: Uint32Array);
    /**
     * the UVs' metres a unit (the median of its triangles')
     */
    uv_scale(): number;
    /**
     * the render vertices it was made for
     */
    vertices(): number;
}

export function bundle_version(): number;

/**
 * How near a variant's street rest, scaled about the origin (the feet), comes to a person's, over the same vertices
 * (x, y, z each): the scale that fits best (least squares) and the distances left at the vertices, as
 * `[scale, median, 95th percentile, farthest]` (m). The sums in f64, in index order.
 */
export function far_fit(person: Float32Array, variant: Float32Array): Float32Array;

/**
 * A level's own normals over these positions (levels.rs own_normals: area-weighted over its triangles), for a
 * variant's far rest drawn by everyone of that variant
 */
export function far_normals(position: Float32Array, index: Uint32Array): Float32Array;

/**
 * lowbias32 (C. Wellons): the same function as `hash32` in Clay's src/core/hash.ts and the perf-rust-wasm skill's
 * bit tricks, so a seed picks the same thing in TypeScript, Python and here.
 */
export function hash32(x: number): number;

/**
 * the SIMD paths on (the default) or off (their scalar twins, the same bits): the `?simd=` A/B
 */
export function set_simd(on: boolean): void;

/**
 * this module was built with simd128 (its SIMD paths exist)
 */
export function simd_built(): boolean;

/**
 * thinned to `most` triangles or a little under: the finest cells that hold it
 */
export function thin_mesh(pos: Float32Array, tri: Uint32Array, most: number): ThinnedMesh;

/**
 * The age band of a body of this age (AgeBand's number: 0 infant .. 3 adult)
 */
export function wardrobe_age_band(age: number): number;

/**
 * Whether a body of this age must wear the base layer (W12)
 */
export function wardrobe_base_layer_required(age: number): boolean;

/**
 * the body as the last bake left it, in the base's vertices: after `bake`, the rest the garments are fitted in (the
 * check's proof that a body made here is the one fitted)
 */
export function wardrobe_body_morphed(human: Human, base_vertices: number): Float32Array;

/**
 * the body as its last `pose` left it, in the base's vertices (3 floats each): `mode` 0 the street's skinning by
 * `street`, 1 the full rig, 2 the full rig with its correctives (the poser's last turns)
 */
export function wardrobe_body_pose(human: Human, street: Float32Array, mode: number): Float32Array;

/**
 * the body of the last street bake in the street rest, in the base's vertices
 */
export function wardrobe_body_street_rest(human: Human): Float32Array;

/**
 * worker.ts 'load': the base's vertices (the most a base triangle names, plus one)
 */
export function wardrobe_body_vertices(w: WardrobeBody): number;

/**
 * The body cage's counts, read by the Rust side: [base vertices, cage vertices, cage triangles, base check]
 */
export function wardrobe_cage_summary(bytes: Uint8Array): Uint32Array;

/**
 * A mesh's pieces turned to face away from the body (import::outer::face_out; Adam at scale, items 3 and 4, 14 Dec
 * 2026: the remeshed street levels of the skirts whose shell is wound to face the body): `idx` 3 a triangle, returned
 * with each open piece that faces the body (`body_pos`, `body_idx`) over more of its area than away, and each closed
 * one wound inward (its signed volume under 0), turned round; the triangles within `near` (m) of the body leave the
 * vote. The last entry is how many pieces were turned
 */
export function wardrobe_face_out(pos: Float32Array, idx: Uint32Array, body_pos: Float32Array, body_idx: Uint32Array, near: number): Uint32Array;

/**
 * measureStance's floor: the lowest of the street rest's heights (Math.min over every third from the second)
 */
export function wardrobe_floor(rest: Float32Array): number;

/**
 * fitter.ts footInShoe: the foot inside a shoe, a side at a time, OR'd into `covered` (a bit a base vertex)
 */
export function wardrobe_foot_in_shoe(covered: Uint32Array, body: Float32Array, shoe: Float32Array, loops: Uint32Array, lengths: Uint32Array): void;

/**
 * G3: a pair of shoes measured (§7.10, categories::footwear): `side` each vertex's (wardrobe_sides; 0 for what the shoe
 * does not stand on, its upper: the category's anchored groups are its soles and heels), `landmarks` the body's it is
 * worn on; with `foot`, h_heel and s_b over `body`'s foot as last set. As JSON, the left then the right
 */
export function wardrobe_footwear(body: WardrobeBody, foot: boolean, pos: Float32Array, indices: Uint32Array, side: Int8Array, landmarks: string): string;

/**
 * GEN_VERSION, for the worker and the Node tools
 */
export function wardrobe_gen_version(): number;

/**
 * fitter.ts hash53 (cyrb53) of a string's UTF-16 code units, as hex
 */
export function wardrobe_hash53(s: string, seed: number): string;

/**
 * G5: a fitted hat's HatVolume (categories::hat): `indices` the crown's triangles only, `rim` its rim loop,
 * `landmarks` the body's. Flat: centre, rim centre, rim normal, rows, columns, the radii, the rim's distances
 */
export function wardrobe_hat_volume(pos: Float32Array, indices: Uint32Array, rim: Uint32Array, landmarks: string): Float32Array;

/**
 * G3: the street pose that stands a body in its shoes (§7.10): each foot turned by its pitch (`pitch`: left, right;
 * radians, plantar flexion) at the ankle, and the hips lifted so the balls' contacts (`ball`: the left's x, y, z then
 * the right's, in the street rest) stand on `floor`. The 18 bones' matrices, then the lift (one float more)
 */
export function wardrobe_heel_pose(human: Human, pitch: Float32Array, ball: Float32Array, floor: number): Float32Array;

/**
 * fitter.ts fit's hide of a garment with ring edits: `hidden |= (mask & ~(made & ~as)) | (as & ~made)`, word by word
 */
export function wardrobe_hide_edit(hidden: Uint32Array, mask: Uint32Array, made: Uint32Array, as_edited: Uint32Array): void;

/**
 * F3: a hide mask on one of the body's levels: `covered` (packed, a bit a base vertex: an outfit's is the OR of its
 * garments') to that level's triangles, packed. `level` 0 the editor's render triangles, 1–4 the street's close,
 * near, middle and far (after load_levels). A triangle is hidden when its three corners' base vertices are covered;
 * the face's parts never are
 */
export function wardrobe_hide_level(human: Human, level: number, covered: Uint32Array): Uint32Array;

/**
 * F3: the vertex records (the main character's and the close people's): `masks` the worn garments' coverages (each
 * packed over `n` base vertices, one after another, at most 32), per base vertex a bit a garment that covers it
 */
export function wardrobe_hide_records(masks: Uint32Array, n: number): Uint32Array;

/**
 * F3: an index list (3 a triangle) with the triangles `hidden` marks taken out: the street's pack-time removal
 */
export function wardrobe_hide_strip(index: Uint32Array, hidden: Uint32Array): Uint32Array;

/**
 * `wardrobe_hide_level` the other way: the base vertices a level's hidden triangles stand on, packed, 32 a word. What
 * a garment keeps of its hide since 20 Dec 2026 (HGLD flag 2, tools/human/wardrobe/hide_vertices.mjs), so that it
 * holds over whatever levels the body is cut to
 */
export function wardrobe_hide_vertices(human: Human, level: number, mask: Uint32Array): Uint32Array;

/**
 * ADR-0030: each body corrective key's pose, as wardrobe_street_pose's turns (JSON [[street bone, axis, degrees]], the
 * axis the left side's, as the turns take it): the key's bone alone turned to the key's angle, as the body's own
 * correctives were made (Poser::make_shapes)
 */
export function wardrobe_key_turns(human: Human): string;

/**
 * E4's measure: each vertex of `above` (fitted on `body`, set to the same pose), its clearance over `below`: its
 * height over its closest skin of its own region (`region`, the garment's regions()), less `below`'s outermost
 * crossing of that line by a triangle with a corner of that region (`below_region`, the lower garment's regions());
 * NaN where `below` doesn't cross it. Negative is inside. `below_indices` may leave out triangles not drawn (a tucked
 * top's)
 */
export function wardrobe_layer_clearance(body: WardrobeBody, below: Float32Array, below_indices: Uint32Array, below_region: Uint8Array, above: Float32Array, region: Uint8Array): Float32Array;

/**
 * lod.ts readLod's checks of a level: 0 none failed; 1 a vertex's rigid group past the groups, 2 an index past the
 * vertices, 3 an anchor past the cage; [what, where]
 */
export function wardrobe_lod_check(rigid: Uint8Array, groups: number, indices: Uint32Array, vertices: number, cage_tri: Uint16Array, cage_triangles: number): Uint32Array;

/**
 * H4 (ADR-0024): a placed garment's level (eyewear, §7.11: the landmarks place it, no cage binds it) as HGLD v1: no
 * anchors and format::FLAG_PLACED, every vertex `bone`'s alone (the head: full-rig ids with `skeleton` 0, street ids
 * with 1), its body hide mask empty and no cages. `rest` the cloth at rest on the authoring body, `group` its rigid
 * groups; `split` each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the render triangles
 */
export function wardrobe_lod_placed(body: WardrobeBody, level: number, skeleton: number, bone: number, rest: Float32Array, group: Uint8Array, split: Uint32Array, uvs: Float32Array, indices: Uint32Array, body_triangles: number, rigid_groups: number): Uint8Array;

/**
 * A garment level read and written back (HGLD v1): the bytes the Rust side writes, or the reason it refused them
 */
export function wardrobe_lod_roundtrip(bytes: Uint8Array): Uint8Array;

/**
 * A manifest read by the fit's reader: "ok" and what it found, or the reason it refused it
 */
export function wardrobe_manifest_check(text: string): string;

/**
 * fitter.ts hide's union: the garments' covered masks (`all`, `words` each) OR'd
 */
export function wardrobe_mask_union(all: Uint32Array, words: number): Uint32Array;

/**
 * G1–G2: one opening of a category measured on a fitted garment: [through (0/1), the centre's offset from its
 * landmarks', the radius, the perimeter] (m)
 */
export function wardrobe_opening_measure(pos: Float32Array, lp: Uint32Array, category: string, opening: string, landmarks: string): Float32Array;

/**
 * G1–G2: a garment's openings named by its category's landmarks (categories::openings). `loops`: candidate loops one
 * after another, `lengths` each one's count (empty: the mesh's own boundary loops). `landmarks` the body's it is worn
 * on, as JSON. As JSON: the loops tried, and for each of the category's openings the loop it took (an index, or −1),
 * whether its line passes through it, and the offset of its centre
 */
export function wardrobe_openings(pos: Float32Array, indices: Uint32Array, loops: Uint32Array, lengths: Uint32Array, category: string, landmarks: string): string;

/**
 * fitter.ts fit's hidden mask: each garment's mask OR'd in (`masks` one after another, `words` each)
 */
export function wardrobe_or_masks(hidden: Uint32Array, masks: Uint32Array): void;

/**
 * Each point's distance (`points`, 3 a point) to a surface (`b_pos`, `b_idx`), m, looked for out to `cap` (a point
 * with nothing nearer gets `cap`): the outer surface's extras, a hood or collar standing off the main piece (Adam at
 * scale, items 3 and 4, 14 Dec 2026)
 */
export function wardrobe_point_distances(points: Float32Array, b_pos: Float32Array, b_idx: Uint32Array, cap: number): Float32Array;

/**
 * A binding in floats quantised by the Rust side (format::quantise_binding, with its own scales): offsetScale and
 * detailScale as f32, then cageTri u16, bary u16, localOffset i16, anchorWeight u16 and detail i16, little-endian
 * and unpadded. The Phase A check compares it with lod.ts's quantiseBinding on the same floats.
 */
export function wardrobe_quantise_binding(anchors: number, cage_tri: Uint32Array, bary: Float32Array, local_offset: Float32Array, anchor_weight: Float32Array, detail: Float32Array): Uint8Array;

/**
 * H5 (ADR-0024): a garment level cut by half-edge collapses on the file's own UVs (import::reduce). `pos` the cloth
 * (welded), `indices` its triangles, `uv` 2 a corner (3 × triangle + corner; empty: none), `key` a triangle's material
 * and rigid group (equal where they are), `target` the triangles wanted. Six a triangle kept: its three cloth vertices,
 * then the three source corners whose UVs it keeps; then the collapses, the refusals and the passes
 */
export function wardrobe_reduce(pos: Float32Array, indices: Uint32Array, uv: Float32Array, key: Uint32Array, target: number): Uint32Array;

/**
 * The registries as canonical JSON (keys sorted, comments dropped): the Phase A check deep-compares it with the
 * TypeScript side's registry.json
 */
export function wardrobe_registry_canonical(): string;

/**
 * Which of a garment's triangles can be seen from outside the person (Adam at scale, items 3 and 4, 14 Dec 2026: the
 * street levels made by Kobina's remesh from the editor level's outer surface take a hood's shell, a collar's top and a
 * pocket's face along, and leave their linings and undersides): for each triangle `test` names, rays from its middle
 * in `rays` directions spread over the sphere (both its sides), against the garment's own triangles (`pos`, `idx`) and
 * the body's (`body_pos`, `body_idx`); a ray that meets nothing within `reach` (m) escapes. Each tested triangle's
 * escaped rays (at most 255)
 */
export function wardrobe_seen_from_outside(pos: Float32Array, idx: Uint32Array, test: Uint32Array, body_pos: Float32Array, body_idx: Uint32Array, rays: number, reach: number): Uint8Array;

/**
 * CLEARANCE's bits, this instance's fits from now (the clothes worker's 'load': the street's `?overclear=0|1|2|3`)
 */
export function wardrobe_set_clearance(mode: number): void;

/**
 * LEG_HOLD, this instance's reposes and poses from now (the clothes worker's 'load')
 */
export function wardrobe_set_leg_hold(on: number): void;

/**
 * the hold's reach, side and gap (m: skin::hold REACH, SIDE, GAP), for the tools' trials
 */
export function wardrobe_set_leg_hold_shape(reach: number, side: number, gap: number): void;

/**
 * SHELL, this instance's reposes and poses from now (the clothes worker's 'load')
 */
export function wardrobe_set_shell(on: number): void;

/**
 * The shell's reach (skin::shell): 1 only the hang's own vertices bound (as made), 0 every vertex (the trials'). Read
 * at each repose
 */
export function wardrobe_set_shell_scope(on: number): void;

/**
 * UNTANGLE, this instance's reposes and poses from now (the clothes worker's 'load')
 */
export function wardrobe_set_untangle(on: number): void;

/**
 * the untangle's rings, rounds, sweeps and growth (skin::untangle RINGS, ROUNDS, SWEEPS, GROW), for the tools' trials
 */
export function wardrobe_set_untangle_shape(rings: number, rounds: number, sweeps: number, grow: number): void;

/**
 * How far one surface strays from another (Adam at scale, items 3 and 4, 14 Dec 2026: a garment's street levels made by
 * Kobina's remesh from its editor level's outer surface, a step at a time, each step's shape measured both ways):
 * every vertex of `a` and the middle of each of its triangles (`a_idx`; empty: its vertices alone), each one's distance
 * to the surface of `b` (`b_pos`, `b_idx`), looked for out to `cap` (m; a point with nothing nearer counts as `cap`).
 * [mean, the 99th centile, the most, the points measured], m
 */
export function wardrobe_shape_distance(a_pos: Float32Array, a_idx: Uint32Array, b_pos: Float32Array, b_idx: Uint32Array, cap: number): Float32Array;

/**
 * heel.ts shellScales: a shell's scales on a target foot, across and upright (each ball its landmark, or empty)
 */
export function wardrobe_shell_scales(ref_pos: Float32Array, ref_ball: Float64Array, pos: Float32Array, ball: Float64Array): Float64Array;

/**
 * G2: each vertex's side (+1 left, −1 right, 0 the middle) by piece under the crotch (categories::sides)
 */
export function wardrobe_sides(pos: Float32Array, indices: Uint32Array, crotch: Float32Array): Int8Array;

/**
 * a street pose for a body (after prepare_pose): `turns` as JSON [[street bone, [axis x, y, z], degrees], ...], each a
 * local turn (the right side's axes mirrored to (x, −y, −z), as rom_sheet's), composed down the street's parents. The
 * 18 bones' 3 × 4 matrices by rows, street rest to pose: what Human::pose takes
 */
export function wardrobe_street_pose(human: Human, turns: string): Float32Array;

/**
 * W11, Bespoke D3, D4: why a garment (its manifest) can't be worn by a body of this age and sex, or "" when it can
 * (format::Registry::unwearable; registry.ts unwearable is the same rule, and the Bespoke check compares them)
 */
export function wardrobe_unwearable(manifest: string, age: number, sex: number): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_bespokegrid_free: (a: number, b: number) => void;
    readonly __wbg_clothfit_free: (a: number, b: number) => void;
    readonly __wbg_human_free: (a: number, b: number) => void;
    readonly __wbg_overlayer_free: (a: number, b: number) => void;
    readonly __wbg_posefinish_free: (a: number, b: number) => void;
    readonly __wbg_sunkcloth_free: (a: number, b: number) => void;
    readonly __wbg_thinnedmesh_free: (a: number, b: number) => void;
    readonly __wbg_wardrobebody_free: (a: number, b: number) => void;
    readonly __wbg_wardrobeeyewear_free: (a: number, b: number) => void;
    readonly __wbg_wardrobegarment_free: (a: number, b: number) => void;
    readonly __wbg_wardrobelevelcloth_free: (a: number, b: number) => void;
    readonly __wbg_wardrobeouter_free: (a: number, b: number) => void;
    readonly __wbg_wardroberig_free: (a: number, b: number) => void;
    readonly __wbg_wardrobestack_free: (a: number, b: number) => void;
    readonly __wbg_wardrobesubmesh_free: (a: number, b: number) => void;
    readonly __wbg_wrinklerest_free: (a: number, b: number) => void;
    readonly bespokegrid_deepest_all: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: any) => void;
    readonly bespokegrid_drape: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number) => [number, number, number, number];
    readonly bespokegrid_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly bundle_version: () => number;
    readonly clothfit_carried: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly clothfit_carried_rest: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly clothfit_cloth_ids: (a: number, b: number, c: number) => [number, number];
    readonly clothfit_crown: (a: number, b: number) => [number, number];
    readonly clothfit_eyewear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly clothfit_eyewear_parts: (a: number, b: number) => [number, number];
    readonly clothfit_eyewear_pos: (a: number, b: number, c: number) => [number, number];
    readonly clothfit_finish: (a: number, b: number, c: number, d: any) => void;
    readonly clothfit_first: (a: number) => [number, number];
    readonly clothfit_fit_under: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly clothfit_footwear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly clothfit_garment: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number];
    readonly clothfit_group: (a: number) => [number, number];
    readonly clothfit_has_stiff: (a: number) => number;
    readonly clothfit_has_waist: (a: number) => number;
    readonly clothfit_hat_volume: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly clothfit_hide_rest: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly clothfit_level_anchors: (a: number) => [number, number];
    readonly clothfit_level_only: (a: number, b: number, c: number, d: any) => void;
    readonly clothfit_loops: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly clothfit_morph_delta: (a: number) => [number, number];
    readonly clothfit_morph_index: (a: number) => [number, number];
    readonly clothfit_morph_keys: (a: number) => [number, number];
    readonly clothfit_morph_start: (a: number) => [number, number];
    readonly clothfit_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => number;
    readonly clothfit_of: (a: number) => [number, number];
    readonly clothfit_pos: (a: number) => [number, number];
    readonly clothfit_render: (a: number, b: number, c: number) => void;
    readonly clothfit_render_normals: (a: number) => [number, number];
    readonly clothfit_render_positions: (a: number) => [number, number];
    readonly clothfit_ring_count: (a: number) => number;
    readonly clothfit_ring_fit: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly clothfit_ring_loop: (a: number, b: number) => [number, number];
    readonly clothfit_ring_of: (a: number) => [number, number];
    readonly clothfit_ring_share: (a: number) => [number, number];
    readonly clothfit_ringed: (a: number) => [number, number];
    readonly clothfit_seat_count: (a: number) => number;
    readonly clothfit_seat_only: (a: number, b: number, c: number, d: any) => void;
    readonly clothfit_seats_at: (a: number) => [number, number];
    readonly clothfit_seats_start: (a: number) => [number, number];
    readonly clothfit_seats_tri: (a: number) => [number, number];
    readonly clothfit_seats_vertex: (a: number) => [number, number];
    readonly clothfit_set_render_on: (a: number, b: number) => void;
    readonly clothfit_set_rings: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly clothfit_set_seats: (a: number, b: number, c: number) => void;
    readonly clothfit_set_waist: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly clothfit_sides: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly clothfit_skin_index: (a: number) => [number, number];
    readonly clothfit_skin_weight: (a: number) => [number, number];
    readonly clothfit_skinned: (a: number, b: number, c: number) => number;
    readonly clothfit_sole_side: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly clothfit_stiffen_only: (a: number, b: number, c: number, d: any) => void;
    readonly clothfit_to_render: (a: number, b: number, c: number, d: number) => [number, number];
    readonly clothfit_tri: (a: number) => [number, number];
    readonly clothfit_tucked_under_rest: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly clothfit_vertices: (a: number) => number;
    readonly clothfit_waist_at: (a: number) => [number, number];
    readonly clothfit_waist_band: (a: number) => number;
    readonly clothfit_waist_depth: (a: number) => [number, number];
    readonly clothfit_waist_made: (a: number) => [number, number];
    readonly clothfit_waist_main: (a: number) => [number, number];
    readonly clothfit_waist_on: (a: number) => [number, number];
    readonly clothfit_waist_stiff: (a: number, b: number) => [number, number];
    readonly clothfit_waist_stiff_share: (a: number) => [number, number];
    readonly clothfit_waist_theta: (a: number) => [number, number];
    readonly far_fit: (a: number, b: number, c: number, d: number) => [number, number];
    readonly far_normals: (a: number, b: number, c: number, d: number) => [number, number];
    readonly hash32: (a: number) => number;
    readonly human_affected: (a: number, b: number, c: number) => number;
    readonly human_affected_ids_ptr: (a: number) => number;
    readonly human_affected_rates_ptr: (a: number) => number;
    readonly human_affected_scale: (a: number) => number;
    readonly human_affected_scale_rate: (a: number) => number;
    readonly human_affected_weights_ptr: (a: number) => number;
    readonly human_bake: (a: number) => number;
    readonly human_bake_expression: (a: number, b: number, c: number) => [number, number, number];
    readonly human_bake_levels: (a: number, b: number) => [number, number, number];
    readonly human_bake_street: (a: number) => [number, number, number];
    readonly human_cut_levels: (a: number, b: number, c: number) => [number, number, number, number];
    readonly human_dna: (a: number) => [number, number];
    readonly human_drop_carry: (a: number) => void;
    readonly human_encode: (a: number) => [number, number];
    readonly human_expr_entries_ptr: (a: number) => number;
    readonly human_expr_entry_floats: (a: number) => number;
    readonly human_expr_offsets_ptr: (a: number) => number;
    readonly human_expr_seal_ptr: (a: number) => number;
    readonly human_expr_seal_table_len: (a: number) => number;
    readonly human_expr_seal_table_ptr: (a: number) => number;
    readonly human_expressions: (a: number) => [number, number, number, number];
    readonly human_eye_flags: (a: number) => [number, number];
    readonly human_face_regions: (a: number) => [number, number];
    readonly human_fork: (a: number) => number;
    readonly human_fork_for_face: (a: number) => [number, number, number];
    readonly human_full_skin_index: (a: number) => [number, number];
    readonly human_full_skin_weight: (a: number) => [number, number];
    readonly human_group_count: (a: number) => number;
    readonly human_groups_ptr: (a: number) => number;
    readonly human_index_count: (a: number) => number;
    readonly human_index_ptr: (a: number) => number;
    readonly human_influences: (a: number) => number;
    readonly human_joint_count: (a: number) => number;
    readonly human_joints_ptr: (a: number) => number;
    readonly human_landmark_positions: (a: number) => [number, number];
    readonly human_level_count: (a: number) => number;
    readonly human_level_index: (a: number, b: number) => [number, number];
    readonly human_level_info: (a: number) => [number, number];
    readonly human_level_normal_ptr: (a: number, b: number) => number;
    readonly human_level_position_ptr: (a: number, b: number) => number;
    readonly human_level_render: (a: number, b: number) => [number, number];
    readonly human_level_skin_index: (a: number, b: number) => [number, number];
    readonly human_level_skin_weight: (a: number, b: number) => [number, number];
    readonly human_level_tangent_ptr: (a: number, b: number) => number;
    readonly human_level_uv: (a: number, b: number) => [number, number];
    readonly human_level_vertex_count: (a: number, b: number) => number;
    readonly human_live: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly human_live_ptr: (a: number) => number;
    readonly human_load_expressions: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly human_load_face: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly human_load_levels: (a: number, b: number, c: number) => [number, number, number, number];
    readonly human_load_rig: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly human_measure: (a: number) => [number, number];
    readonly human_measure_weights: (a: number) => [number, number];
    readonly human_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number];
    readonly human_normal_ptr: (a: number) => number;
    readonly human_pose: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly human_pose_bones: (a: number, b: number, c: number) => [number, number];
    readonly human_pose_bones_ptr: (a: number) => number;
    readonly human_pose_expression: (a: number, b: number, c: number) => [number, number, number];
    readonly human_pose_extra: (a: number, b: number, c: number) => [number, number];
    readonly human_pose_hair_head: (a: number) => [number, number];
    readonly human_pose_keys: (a: number) => [number, number];
    readonly human_posed_normal_ptr: (a: number) => number;
    readonly human_posed_position_ptr: (a: number) => number;
    readonly human_position_ptr: (a: number) => number;
    readonly human_prepare_pose: (a: number) => [number, number, number, number];
    readonly human_prepare_rig: (a: number) => [number, number, number, number];
    readonly human_set_dna: (a: number, b: number, c: number) => [number, number];
    readonly human_set_dna_binary: (a: number, b: number, c: number) => [number, number];
    readonly human_skin_index_ptr: (a: number) => number;
    readonly human_skin_weight_ptr: (a: number) => number;
    readonly human_solve: (a: number) => [number, number];
    readonly human_street_from_rest: (a: number) => [number, number];
    readonly human_street_ptr: (a: number) => number;
    readonly human_tangent_ptr: (a: number) => number;
    readonly human_target_count: (a: number) => number;
    readonly human_unskin_moves: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly human_uv_ptr: (a: number) => number;
    readonly human_vertex_count: (a: number) => number;
    readonly overlayer_apply: (a: number, b: number, c: number) => [number, number];
    readonly overlayer_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly posefinish_bones_len: (a: number) => number;
    readonly posefinish_bones_ptr: (a: number) => number;
    readonly posefinish_bounds_ptr: (a: number) => number;
    readonly posefinish_clear_layer: (a: number) => void;
    readonly posefinish_clear_shoes: (a: number) => void;
    readonly posefinish_finish: (a: number) => number;
    readonly posefinish_finish_from: (a: number, b: number, c: number, d: number) => number;
    readonly posefinish_hide_len: (a: number) => number;
    readonly posefinish_hide_ptr: (a: number) => number;
    readonly posefinish_new: (a: number, b: number, c: number) => number;
    readonly posefinish_normal_ptr: (a: number) => number;
    readonly posefinish_position_ptr: (a: number) => number;
    readonly posefinish_set_layer: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number];
    readonly posefinish_set_shoes: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number, r: number, s: number, t: number, u: number, v: number, w: number, x: number, y: number, z: number, a1: number, b1: number, c1: number, d1: number, e1: number, f1: number, g1: number, h1: number, i1: number, j1: number, k1: number, l1: number, m1: number, n1: number, o1: number, p1: number, q1: number, r1: number, s1: number, t1: number, u1: number, v1: number, w1: number, x1: number, y1: number) => [number, number];
    readonly posefinish_shape_len: (a: number) => number;
    readonly posefinish_shape_nrm_ptr: (a: number) => number;
    readonly posefinish_shape_out_nrm_ptr: (a: number) => number;
    readonly posefinish_shape_out_pos_ptr: (a: number) => number;
    readonly posefinish_shape_pos_ptr: (a: number) => number;
    readonly posefinish_street_len: (a: number) => number;
    readonly posefinish_street_ptr: (a: number) => number;
    readonly posefinish_vertices: (a: number) => number;
    readonly set_simd: (a: number) => void;
    readonly simd_built: () => number;
    readonly sunkcloth_covered: (a: number) => [number, number];
    readonly sunkcloth_pos: (a: number) => [number, number];
    readonly thin_mesh: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly thinnedmesh_corner: (a: number) => [number, number];
    readonly thinnedmesh_of: (a: number) => [number, number];
    readonly thinnedmesh_pos: (a: number) => [number, number];
    readonly wardrobe_age_band: (a: number) => number;
    readonly wardrobe_base_layer_required: (a: number) => number;
    readonly wardrobe_body_morphed: (a: number, b: number) => [number, number, number, number];
    readonly wardrobe_body_pose: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobe_body_street_rest: (a: number) => [number, number, number, number];
    readonly wardrobe_body_vertices: (a: number) => number;
    readonly wardrobe_cage_summary: (a: number, b: number) => [number, number, number, number];
    readonly wardrobe_face_out: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly wardrobe_floor: (a: number, b: number) => number;
    readonly wardrobe_foot_in_shoe: (a: number, b: number, c: any, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly wardrobe_footwear: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly wardrobe_gen_version: () => number;
    readonly wardrobe_hash53: (a: number, b: number, c: number) => [number, number];
    readonly wardrobe_hat_volume: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly wardrobe_heel_pose: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly wardrobe_hide_edit: (a: number, b: number, c: any, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly wardrobe_hide_level: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobe_hide_records: (a: number, b: number, c: number) => [number, number];
    readonly wardrobe_hide_strip: (a: number, b: number, c: number, d: number) => [number, number];
    readonly wardrobe_hide_vertices: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobe_key_turns: (a: number) => [number, number, number, number];
    readonly wardrobe_layer_clearance: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly wardrobe_lod_check: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly wardrobe_lod_placed: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number, number, number];
    readonly wardrobe_lod_roundtrip: (a: number, b: number) => [number, number, number, number];
    readonly wardrobe_manifest_check: (a: number, b: number) => [number, number];
    readonly wardrobe_mask_union: (a: number, b: number, c: number) => [number, number];
    readonly wardrobe_opening_measure: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly wardrobe_openings: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number, number];
    readonly wardrobe_or_masks: (a: number, b: number, c: any, d: number, e: number) => void;
    readonly wardrobe_point_distances: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly wardrobe_quantise_binding: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number];
    readonly wardrobe_reduce: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly wardrobe_registry_canonical: () => [number, number];
    readonly wardrobe_seen_from_outside: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number];
    readonly wardrobe_set_clearance: (a: number) => void;
    readonly wardrobe_set_leg_hold: (a: number) => void;
    readonly wardrobe_set_leg_hold_shape: (a: number, b: number, c: number) => void;
    readonly wardrobe_set_shell: (a: number) => void;
    readonly wardrobe_set_shell_scope: (a: number) => void;
    readonly wardrobe_set_untangle: (a: number) => void;
    readonly wardrobe_set_untangle_shape: (a: number, b: number, c: number, d: number) => void;
    readonly wardrobe_shape_distance: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly wardrobe_shell_scales: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly wardrobe_sides: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly wardrobe_street_pose: (a: number, b: number, c: number) => [number, number, number, number];
    readonly wardrobe_unwearable: (a: number, b: number, c: number, d: number) => [number, number];
    readonly wardrobebody_fork: (a: number) => number;
    readonly wardrobebody_new: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wardrobebody_set: (a: number, b: number, c: number) => [number, number];
    readonly wardrobebody_triangles: (a: number) => [number, number];
    readonly wardrobeeyewear_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly wardrobeeyewear_report: (a: number) => [number, number];
    readonly wardrobeeyewear_solve: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly wardrobegarment_bind: (a: number, b: number, c: number) => [number, number];
    readonly wardrobegarment_break_ball: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly wardrobegarment_cages: (a: number, b: number) => [number, number, number, number];
    readonly wardrobegarment_corrective_count: (a: number) => number;
    readonly wardrobegarment_corrective_deltas: (a: number, b: number) => [number, number];
    readonly wardrobegarment_corrective_ids: (a: number, b: number) => [number, number];
    readonly wardrobegarment_corrective_sizes: (a: number) => [number, number];
    readonly wardrobegarment_cover: (a: number, b: number) => [number, number, number, number];
    readonly wardrobegarment_distances: (a: number, b: number) => [number, number, number, number];
    readonly wardrobegarment_distances_at: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly wardrobegarment_drape_fit: (a: number, b: number, c: number) => [number, number, number];
    readonly wardrobegarment_drape_preview: (a: number) => [number, number];
    readonly wardrobegarment_drape_record: (a: number, b: number, c: number) => [number, number, number];
    readonly wardrobegarment_drape_step: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly wardrobegarment_drawn: (a: number) => [number, number];
    readonly wardrobegarment_fit: (a: number, b: number, c: number) => [number, number, number, number];
    readonly wardrobegarment_fit_over: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobegarment_fit_under: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobegarment_fork: (a: number) => number;
    readonly wardrobegarment_has_render: (a: number) => number;
    readonly wardrobegarment_hide: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly wardrobegarment_hide_report: (a: number) => [number, number];
    readonly wardrobegarment_hide_triangles: (a: number) => [number, number];
    readonly wardrobegarment_hide_tuned: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly wardrobegarment_layer_street: (a: number, b: number, c: number) => [number, number, number, number];
    readonly wardrobegarment_lean: (a: number) => void;
    readonly wardrobegarment_leg_held: (a: number) => number;
    readonly wardrobegarment_leg_holds: (a: number) => number;
    readonly wardrobegarment_lifted: (a: number) => [number, number];
    readonly wardrobegarment_lining: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly wardrobegarment_lining_rest: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly wardrobegarment_lod: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number, number, number];
    readonly wardrobegarment_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly wardrobegarment_own_corrective_count: (a: number) => number;
    readonly wardrobegarment_own_corrective_deltas: (a: number, b: number) => [number, number];
    readonly wardrobegarment_own_corrective_ids: (a: number, b: number) => [number, number];
    readonly wardrobegarment_own_push: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly wardrobegarment_own_smooth: (a: number, b: number, c: number) => number;
    readonly wardrobegarment_own_steeped: (a: number) => number;
    readonly wardrobegarment_own_steepest: (a: number) => number;
    readonly wardrobegarment_penetration_at: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobegarment_pose: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly wardrobegarment_pose_render: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly wardrobegarment_pushed: (a: number) => [number, number];
    readonly wardrobegarment_put_on: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly wardrobegarment_regions: (a: number) => [number, number];
    readonly wardrobegarment_render_normals: (a: number) => [number, number];
    readonly wardrobegarment_render_positions: (a: number) => [number, number];
    readonly wardrobegarment_render_sphere: (a: number) => [number, number];
    readonly wardrobegarment_render_wrinkle: (a: number, b: number) => [number, number];
    readonly wardrobegarment_report: (a: number, b: number) => [number, number, number, number];
    readonly wardrobegarment_repose: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly wardrobegarment_rigidity_at: (a: number, b: number, c: number) => [number, number, number];
    readonly wardrobegarment_set_anchored: (a: number, b: number, c: number) => void;
    readonly wardrobegarment_set_correctives: (a: number, b: number) => void;
    readonly wardrobegarment_set_detail: (a: number, b: number) => void;
    readonly wardrobegarment_set_detail_strength: (a: number, b: number) => void;
    readonly wardrobegarment_set_hang_slit: (a: number, b: number, c: number) => void;
    readonly wardrobegarment_set_level: (a: number, b: number) => void;
    readonly wardrobegarment_set_openings: (a: number, b: number, c: number) => [number, number];
    readonly wardrobegarment_set_own_correctives: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number];
    readonly wardrobegarment_set_render: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wardrobegarment_set_shape: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly wardrobegarment_set_toe_stiffness: (a: number, b: number) => void;
    readonly wardrobegarment_set_tucked: (a: number, b: number, c: number) => [number, number];
    readonly wardrobegarment_settle: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly wardrobegarment_shape_brim: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number];
    readonly wardrobegarment_shape_shell: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly wardrobegarment_shape_sole: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number, number];
    readonly wardrobegarment_shell_bound: (a: number) => number;
    readonly wardrobegarment_shell_placed: (a: number) => number;
    readonly wardrobegarment_sink_under: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly wardrobegarment_skin_bones: (a: number, b: number) => [number, number];
    readonly wardrobegarment_skin_dense: (a: number) => [number, number];
    readonly wardrobegarment_skin_dense_bones: (a: number) => [number, number];
    readonly wardrobegarment_skin_influences: (a: number, b: number) => number;
    readonly wardrobegarment_skin_report: (a: number) => [number, number];
    readonly wardrobegarment_skin_weights: (a: number, b: number) => [number, number];
    readonly wardrobegarment_smooth: (a: number) => [number, number];
    readonly wardrobegarment_strains: (a: number, b: number, c: number) => [number, number, number, number];
    readonly wardrobegarment_strains_at: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly wardrobegarment_street_rest: (a: number) => [number, number];
    readonly wardrobegarment_transfer_skin: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly wardrobegarment_tucked_under: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly wardrobegarment_untangle_triangles: (a: number) => number;
    readonly wardrobegarment_untangled: (a: number) => [number, number];
    readonly wardrobelevelcloth_groups: (a: number) => [number, number];
    readonly wardrobelevelcloth_indices: (a: number) => [number, number];
    readonly wardrobelevelcloth_loop_lens: (a: number) => [number, number];
    readonly wardrobelevelcloth_loop_openings: (a: number) => [number, number];
    readonly wardrobelevelcloth_loops: (a: number) => [number, number];
    readonly wardrobelevelcloth_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly wardrobelevelcloth_pos: (a: number) => [number, number];
    readonly wardrobelevelcloth_split: (a: number) => [number, number];
    readonly wardrobelevelcloth_tri: (a: number) => [number, number];
    readonly wardrobelevelcloth_unmatched: (a: number) => number;
    readonly wardrobelevelcloth_uvs: (a: number) => [number, number];
    readonly wardrobeouter_extra_stats: (a: number) => [number, number];
    readonly wardrobeouter_extra_tris: (a: number, b: number) => [number, number];
    readonly wardrobeouter_extras: (a: number) => number;
    readonly wardrobeouter_main_tris: (a: number) => [number, number];
    readonly wardrobeouter_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly wardrobeouter_off: (a: number) => number;
    readonly wardrobeouter_pieces: (a: number) => number;
    readonly wardrobeouter_scrap_share: (a: number) => number;
    readonly wardrobeouter_scraps: (a: number) => number;
    readonly wardroberig_bones: (a: number) => number;
    readonly wardroberig_new: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wardroberig_street_of: (a: number) => [number, number];
    readonly wardroberig_street_weights: (a: number) => [number, number];
    readonly wardrobestack_clear: (a: number) => void;
    readonly wardrobestack_heights: (a: number) => [number, number];
    readonly wardrobestack_new: (a: number) => number;
    readonly wardrobestack_worn: (a: number) => number;
    readonly wardrobesubmesh_mat: (a: number) => [number, number];
    readonly wardrobesubmesh_new: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number];
    readonly wardrobesubmesh_pos: (a: number) => [number, number];
    readonly wardrobesubmesh_tri: (a: number) => [number, number];
    readonly wardrobesubmesh_uv: (a: number) => [number, number];
    readonly wrinklerest_field: (a: number, b: number, c: number) => [number, number];
    readonly wrinklerest_new: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly wrinklerest_uv_scale: (a: number) => number;
    readonly wrinklerest_vertices: (a: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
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
