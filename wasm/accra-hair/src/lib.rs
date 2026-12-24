//! Adam's hair worker's own code in wasm (src/human/hair; Kobina, 13 Dec 2026: "rust/wasm from TS is very important to
//! me. Migrate all we can"), ported bit for bit: what a grow runs of it, by its cost in the worker (threadprof, 13 Dec
//! 2026: the bindings 16.6 s of the hair workers' 33 s in 15 s among 19 people), not his hair system's (src/hair/vendor,
//! his project, used as it is):
//! - fit.ts SkinIndex, its cells and `bind` (closestBary, triNormal, fromHead): skin.rs;
//! - grow.ts restOf (the cards' rest: bound to the body within 8 cm, the bound kept) and onTheSkin: skin.rs;
//! - place.ts nearAnchors: near.rs;
//! - the placing (13 Dec 2026, Kobina: "if anthing can be come rust/wasm it must become rust/wasm"): place.ts placeHair
//!   and basePlaces with grow.ts placeNow's own part (place.rs); fit.ts HeadWarp, its solve and read, warpCards
//!   (warp.rs); headScale, vertexTurns, polar, boundVertices, placeBound, RootKeep (turns.rs); restBox, ClothesShell,
//!   clothesOver, restCards (shell.rs); hat.ts hatOverHair (hat.rs);
//! - grow.ts's own loops: init's toHead and ringsOf, overRoots, grow's softening over the rings, trimAtSlits, scalpHash
//!   (grow.rs).
//!
//! - slim.rs (20 Dec 2026; not a port): a grown head's cards and strands cut to what the level may cost.
//!
//! Each is a class holding its set-up (the base mesh's triangles hashed, the anchors) and its last answer in buffers it
//! keeps; the wrapper (src/human/hair/fitWasm.ts) reads the answer through views on this module's memory and copies it
//! into the arrays the worker transfers.
mod grow;
mod hat;
mod js;
mod near;
mod place;
mod shell;
mod skin;
mod slim;
mod turns;
mod warp;

use wasm_bindgen::prelude::*;

/// fit.ts SkinIndex: hm08's triangles with a corner above `min_y` hashed on a 1 cm lattice (base places), and roots
/// bound to them
#[wasm_bindgen]
pub struct HairSkin {
    idx: skin::SkinIndex,
    rest_vertex: Vec<u32>,
}

#[wasm_bindgen]
impl HairSkin {
    /// `pos` hm08's base places (3 a vertex), `tri` its triangles (3 a triangle), `min_y` the cut (base places)
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], tri: &[u32], min_y: f64) -> HairSkin {
        HairSkin { idx: skin::SkinIndex::new(pos, tri, min_y), rest_vertex: Vec::new() }
    }

    /// SkinIndex.bind(json, roots, reach): `roots` in his head space (3 a root), `scale` and `ox`, `oy`, `oz` the hair
    /// head's fit (json.fit.scale, json.fit.offset); the binding into this one's buffers (`count`, `*_ptr`). Its count
    pub fn bind(&mut self, roots: &[f32], reach: f64, scale: f64, ox: f64, oy: f64, oz: f64) -> u32 {
        self.idx.bind(roots, reach, scale, [ox, oy, oz]);
        self.idx.out.count as u32
    }

    /// grow.ts onTheSkin(bind.lift, facial ? rnd : null) on the last binding: `facial` false, rnd is not read
    pub fn on_the_skin(&mut self, rnd: &[f32], facial: bool) {
        self.idx.on_the_skin(if facial { Some(rnd) } else { None });
    }

    /// grow.ts restOf's binding: `pos` the cards' vertices (his head space), bound within `reach`, only the bound kept
    /// (the binding packed in the buffers, each one's card vertex in `rest_vertex_ptr`). How many
    pub fn rest(&mut self, pos: &[f32], reach: f64, scale: f64, ox: f64, oy: f64, oz: f64) -> u32 {
        self.idx.bind(pos, reach, scale, [ox, oy, oz]);
        self.idx.keep_bound(&mut self.rest_vertex) as u32
    }

    pub fn count(&self) -> u32 {
        self.idx.out.count as u32
    }
    pub fn tri_ptr(&self) -> usize {
        self.idx.out.tri.as_ptr() as usize
    }
    pub fn bary_ptr(&self) -> usize {
        self.idx.out.bary.as_ptr() as usize
    }
    pub fn lift_ptr(&self) -> usize {
        self.idx.out.lift.as_ptr() as usize
    }
    pub fn vertex_ptr(&self) -> usize {
        self.idx.out.vertex.as_ptr() as usize
    }
    pub fn rest_vertex_ptr(&self) -> usize {
        self.rest_vertex.as_ptr() as usize
    }
}

/// place.ts nearAnchors for one PlaceCtx: its anchors given once
#[wasm_bindgen]
pub struct HairNear {
    n: near::Near,
}

#[wasm_bindgen]
impl HairNear {
    /// `anchor_at` PlaceCtx.anchorAt, `anchor_ids` anchorIds, `render_of` renderOf, `anchor_head` anchorHead
    #[wasm_bindgen(constructor)]
    pub fn new(anchor_at: &[f32], anchor_ids: &[u32], render_of: &[u32], anchor_head: u32) -> HairNear {
        HairNear { n: near::Near::new(anchor_at, anchor_ids, render_of, anchor_head) }
    }
    /// nearAnchors(c, pos): false for its null; else each vertex's four in `at_ptr` (u32) and `w_ptr` (f32), 4 a vertex
    pub fn near(&mut self, pos: &[f32]) -> bool {
        self.n.near(pos)
    }
    pub fn at_ptr(&self) -> usize {
        self.n.at.as_ptr() as usize
    }
    pub fn w_ptr(&self) -> usize {
        self.n.w.as_ptr() as usize
    }
}

/// place.ts PlaceCtx: what every placing reads, given once a worker
#[wasm_bindgen]
pub struct HairPlaceCtx {
    c: place::Ctx,
}

#[wasm_bindgen]
impl HairPlaceCtx {
    /// the hair head's fit (json.fit: `scale`, offset `ox`, `oy`, `oz`), hm08's base places, each base vertex's render
    /// vertex, the anchors (base vertices, the head's first), their base places, how many are the head's, the base's
    /// triangles and each vertex's (CSR)
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(scale: f64, ox: f64, oy: f64, oz: f64, base_pos: &[f32], render_of: &[u32], anchor_ids: &[u32], anchor_src: &[f32], anchor_head: u32, base_tri: &[u32], vt_at: &[u32], vt_tri: &[u32]) -> HairPlaceCtx {
        HairPlaceCtx {
            c: place::Ctx {
                s: scale,
                f: [ox, oy, oz],
                base_pos: base_pos.to_vec(),
                render_of: render_of.to_vec(),
                anchor_ids: anchor_ids.to_vec(),
                anchor_src: anchor_src.to_vec(),
                anchor_head: anchor_head as usize,
                base_tri: base_tri.to_vec(),
                vt_at: vt_at.to_vec(),
                vt_tri: vt_tri.to_vec(),
            },
        }
    }
}

/// a person's placing in the hair worker (grow.ts Placing: its memo, the style it grew last, what it is placed on),
/// and its last placing's answers, read through the pointers
#[wasm_bindgen]
pub struct HairPlacing {
    p: place::Placing,
}

#[wasm_bindgen]
impl HairPlacing {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> HairPlacing {
        HairPlacing { p: place::Placing::new() }
    }
    /// grow.ts keepGrown: a new style (its sets and cards follow)
    pub fn keep_begin(&mut self) {
        self.p.keep_begin();
    }
    /// one of its sets: `kind` 0 the head's, 1 the face's; its strands' count, binding and randoms (aRnd)
    #[allow(clippy::too_many_arguments)]
    // (arrays taken as Vecs: the glue's copy into the module is kept as it is, not copied again)
    pub fn keep_set(&mut self, kind: u8, count: u32, bind_count: u32, tri: Vec<u32>, bary: Vec<f32>, lift: Vec<f32>, vertex: Vec<u32>, rnd: Vec<f32>) {
        self.p.sets.push(place::Set {
            kind,
            count: count as usize,
            bind: skin::Bound { count: bind_count as usize, tri, bary, lift, vertex },
            rnd,
            keep: None,
            root: Vec::new(),
            rot: Vec::new(),
            sphere: None,
        });
    }
    /// its cards as grown (his head space): places, normals, the strands' directions
    pub fn keep_cards(&mut self, pos: Vec<f32>, nrm: Vec<i8>, tan: Vec<i8>) {
        self.p.cards = Some(place::Cards { pos, nrm, tan, rest: None, out_pos: Vec::new(), out_nrm: Vec::new(), out_tan: Vec::new() });
    }
    /// the cards' rest (after keep_cards): the card vertices bound to the body and their binding
    pub fn keep_rest(&mut self, vertex: Vec<u32>, bind_count: u32, tri: Vec<u32>, bary: Vec<f32>, lift: Vec<f32>, bvertex: Vec<u32>) {
        if let Some(c) = self.p.cards.as_mut() {
            c.rest = Some((vertex, skin::Bound { count: bind_count as usize, tri, bary, lift, vertex: bvertex }));
        }
    }
    /// the character's render positions (PlaceRequest.pos)
    pub fn set_pos(&mut self, pos: Vec<f32>) {
        self.p.pos = Some(pos);
    }
    /// the clothes worn: none, then each that can lie under hair (fit.ts UNDER_HAIR) added
    pub fn garments_clear(&mut self) {
        self.p.garments.clear();
    }
    /// `push`: how far it is drawn standing off where it was fitted (fit.ts ShellGarment.push; 0 none)
    pub fn garment_add(&mut self, positions: Vec<f32>, index: Vec<u32>, tucked: Vec<u32>, has_tucked: bool, push: f64) {
        self.p.garments.push(shell::Garment { positions, index, tucked: if has_tucked { Some(tucked) } else { None }, push });
    }
    /// the hat worn (hat.ts HatVolume: `head` its centre, rim centre, rim normal, rows, cols), or none
    pub fn hat_set(&mut self, head: &[f64], radius: &[f32], rim: &[f32]) {
        let g = |i: usize| head.get(i).copied().unwrap_or(f64::NAN);
        self.p.hat = Some(hat::Hat {
            centre: [g(0), g(1), g(2)],
            rim_centre: [g(3), g(4), g(5)],
            rim_normal: [g(6), g(7), g(8)],
            rows: g(9),
            cols: g(10),
            radius: radius.to_vec(),
            rim: rim.to_vec(),
        });
    }
    pub fn hat_clear(&mut self) {
        self.p.hat = None;
    }
    /// placeNow: the hair onto the character; false where it answers null (nothing grown, no positions)
    pub fn place(&mut self, ctx: &HairPlaceCtx) -> bool {
        let id = &ctx.c as *const place::Ctx as usize;
        self.p.place(id, &ctx.c)
    }
    /// the answers: the sets (their kinds, counts, roots and turns: 4 f32 a root), the cards (`cards_n` vertices:
    /// places f32 ×3, normals and directions i8 ×4), the numbers (`res_ptr`, f64: place.rs R_*)
    pub fn sets(&self) -> u32 {
        self.p.sets.len() as u32
    }
    pub fn set_kind(&self, i: u32) -> u8 {
        self.p.sets[i as usize].kind
    }
    pub fn set_count(&self, i: u32) -> u32 {
        self.p.sets[i as usize].count as u32
    }
    pub fn root_ptr(&self, i: u32) -> usize {
        self.p.sets[i as usize].root.as_ptr() as usize
    }
    pub fn rot_ptr(&self, i: u32) -> usize {
        self.p.sets[i as usize].rot.as_ptr() as usize
    }
    pub fn cards_n(&self) -> u32 {
        self.p.cards.as_ref().map_or(0, |c| (c.pos.len() / 3) as u32)
    }
    pub fn has_cards(&self) -> bool {
        self.p.cards.is_some()
    }
    pub fn cards_pos_ptr(&self) -> usize {
        self.p.cards.as_ref().map_or(0, |c| c.out_pos.as_ptr() as usize)
    }
    pub fn cards_nrm_ptr(&self) -> usize {
        self.p.cards.as_ref().map_or(0, |c| c.out_nrm.as_ptr() as usize)
    }
    pub fn cards_tan_ptr(&self) -> usize {
        self.p.cards.as_ref().map_or(0, |c| c.out_tan.as_ptr() as usize)
    }
    pub fn res_ptr(&self) -> usize {
        self.p.res.as_ptr() as usize
    }
}

/// what a hair worker keeps of the base for its grows (grow.ts init's `hp` and `ring`), and grow.ts's own loops
#[wasm_bindgen]
pub struct HairGrowKit {
    k: grow::Kit,
}

#[wasm_bindgen]
impl HairGrowKit {
    /// the base's `n` places, its triangles, the hair head's fit (scale, offset)
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], n: u32, tri: &[u32], scale: f64, ox: f64, oy: f64, oz: f64) -> HairGrowKit {
        HairGrowKit { k: grow::Kit::new(pos, n as usize, tri, scale, [ox, oy, oz]) }
    }
    /// the base's places on his head (3 a vertex)
    pub fn hp_ptr(&self) -> usize {
        self.k.hp.as_ptr() as usize
    }
    pub fn hp_len(&self) -> u32 {
        self.k.hp.len() as u32
    }
    /// the rings (ringsOf: `at` n + 1, `nb`), for the proof
    pub fn ring_at_ptr(&self) -> usize {
        self.k.at.as_ptr() as usize
    }
    pub fn ring_nb_ptr(&self) -> usize {
        self.k.nb.as_ptr() as usize
    }
    pub fn ring_nb_len(&self) -> u32 {
        self.k.nb.len() as u32
    }
    /// grow's two passes over the rings, on its `edit` (4 a vertex), in place
    pub fn smooth(&mut self, edit: &mut [f32]) {
        self.k.smooth(edit);
    }
    /// scalpHash: begun, given each face's bytes, its two lanes read
    pub fn hash_begin(&mut self) {
        self.k.ha = 0x811c_9dc5;
        self.k.hb = 0x9e37_79b9;
    }
    pub fn hash(&mut self, face: &[u8]) {
        self.k.hash(face);
    }
    pub fn hash_a(&self) -> u32 {
        self.k.ha
    }
    pub fn hash_b(&self) -> u32 {
        self.k.hb
    }
    /// overRoots: his roots' cache with more roots (read through the pointers, then let go with roots_drop)
    pub fn over_roots(&mut self, tri: &[u32], data: &[f32], start: &[u32], per_tri: &[u16], over: f64) {
        self.k.over_roots(tri, data, start, per_tri, over);
    }
    pub fn roots_n(&self) -> u32 {
        self.k.roots_tri.len() as u32
    }
    pub fn roots_tri_ptr(&self) -> usize {
        self.k.roots_tri.as_ptr() as usize
    }
    pub fn roots_data_ptr(&self) -> usize {
        self.k.roots_data.as_ptr() as usize
    }
    pub fn roots_start_ptr(&self) -> usize {
        self.k.roots_start.as_ptr() as usize
    }
    pub fn roots_per_tri_ptr(&self) -> usize {
        self.k.roots_per_tri.as_ptr() as usize
    }
    pub fn roots_drop(&mut self) {
        self.k.roots_tri = Vec::new();
        self.k.roots_data = Vec::new();
        self.k.roots_start = Vec::new();
        self.k.roots_per_tri = Vec::new();
    }
}

/// trimAtSlits: the brow hairs cut at the slits (`len` cut in place)
#[wasm_bindgen]
pub fn hair_trim_at_slits(count: u32, rnd: &[f32], root: &[f32], comb: &[f32], len: &mut [f32], slits: &[f64]) {
    grow::trim_at_slits(count as usize, rnd, root, comb, len, slits);
}

/// a grown head's cards and strands cut to what its level may cost (slim.rs)
#[wasm_bindgen]
#[derive(Default)]
pub struct HairSlim {
    s: slim::Slim,
}

#[wasm_bindgen]
impl HairSlim {
    #[wasm_bindgen(constructor)]
    pub fn new() -> HairSlim {
        HairSlim::default()
    }
    /// the cards within `most` triangles: the triangles left
    pub fn cards(&mut self, pos: &[f32], nrm: &[i8], index: &[u32], most: u32) -> u32 {
        self.s.cards(pos, nrm, index, most as usize);
        (self.s.index.len() / 3) as u32
    }
    /// the strands within each part's cap: each part's widening
    pub fn strands(&mut self, rnd: &[f32], map: &[f32], caps: &[u32], drawn: &[u8], wider: f32) -> Vec<f32> {
        self.s.strands(rnd, map, caps, drawn, wider)
    }
    /// the kept ones of an attribute (`size` bytes each), read through `out_ptr`
    pub fn gather(&mut self, src: &[u8], size: u32) {
        self.s.gather(src, size as usize);
    }
    pub fn out_ptr(&self) -> usize {
        self.s.out.as_ptr() as usize
    }
    pub fn kept(&self) -> u32 {
        self.s.keep.len() as u32
    }
    pub fn cards_had(&self) -> u32 {
        self.s.cards
    }
    pub fn cards_kept(&self) -> u32 {
        self.s.kept
    }
    pub fn index_ptr(&self) -> usize {
        self.s.index.as_ptr() as usize
    }
    pub fn index_len(&self) -> u32 {
        self.s.index.len() as u32
    }
    pub fn pos_ptr(&self) -> usize {
        self.s.pos.as_ptr() as usize
    }
}

/// the probe's counts (the `probe` feature: which branches a run reached; skin.rs `at`)
#[cfg(feature = "probe")]
#[wasm_bindgen]
pub fn probe_counts() -> Vec<f64> {
    // SAFETY: single-threaded wasm
    unsafe { (*std::ptr::addr_of!(skin::HITS)).iter().map(|&x| x as f64).collect() }
}
#[cfg(feature = "probe")]
#[wasm_bindgen]
pub fn probe_reset() {
    // SAFETY: single-threaded wasm
    unsafe { (*std::ptr::addr_of_mut!(skin::HITS)).fill(0) }
}
