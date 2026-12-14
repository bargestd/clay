//! Adam's figure in wasm (Kobina, 13 Dec 2026: "if anthing can be come rust/wasm it must become rust/wasm"): the
//! computing loops of src/human/figure.ts, skin.ts, baseLayer.ts and layerForm.ts, ported as they are, the same
//! answers to the bit (js.rs keeps JavaScript's number semantics). The TypeScript stays behind `?figure=ts` for the A/B
//! (src/human/figureWasm.ts is the glue).
//!
//! - form.rs: the base layer's form at a switch of the body's level (layerForm.ts makeForm and every function it runs:
//!   the pants' rays against the outfit, the layer's field and triangles, the hem's field, the level's skin and layer,
//!   the outfit's hide): `FormKernel`, one a person in its body worker, the body sent once; and each function on its
//!   own for the figure's own switch on the page.
//! - normals.rs: the far level's own normals (figure.ts farNormals), over its vertices' runs only.
//! - skin.rs: the skin's islands, their frames and the palms' and soles' ridges (skin.ts uvIslands, islandFrames,
//!   ridgeLayout), and the figure's own per-vertex loops (figure.ts).
//!
//! Inputs cross once a call (`&[T]` copied in), answers are taken out of the kernel whole (`take_*`, moved, one copy
//! to JavaScript); a per-pose path writes and reads views on this module's memory (`FarNormals`).

use wasm_bindgen::prelude::*;

pub mod editor;
pub mod form;
pub mod js;
pub mod misc;
pub mod normals;
pub mod skin;

use form::{Group, Mesh};

/// a level's name as its number (hair/lod.ts BODY_LEVELS: the editor's 0, then close, near, middle, far)
fn groups_of(g: &[i32]) -> Vec<Group> {
    g.chunks_exact(3).map(|c| Group { first: c[0] as u32, count: c[1] as u32, part: c[2] }).collect()
}

/// meshes for the pants' rays: the outfit's garments as fitted at rest, each its positions and triangles
#[wasm_bindgen]
#[derive(Default)]
pub struct RayMeshes {
    meshes: Vec<(Vec<f32>, Vec<u32>)>,
}
#[wasm_bindgen]
impl RayMeshes {
    #[wasm_bindgen(constructor)]
    pub fn new() -> RayMeshes {
        RayMeshes::default()
    }
    pub fn clear(&mut self) {
        self.meshes.clear();
    }
    pub fn add(&mut self, positions: &[f32], index: &[u32]) {
        self.meshes.push((positions.to_vec(), index.to_vec()));
    }
    pub fn count(&self) -> u32 {
        self.meshes.len() as u32
    }
}
impl RayMeshes {
    fn view(&self) -> Vec<Mesh<'_>> {
        self.meshes.iter().map(|(p, i)| Mesh { positions: p, index: i }).collect()
    }
}

/// a layer as built (layerForm.ts LayerBuilt), its arrays taken out once each
#[wasm_bindgen]
pub struct Built {
    b: form::Built,
}
#[wasm_bindgen]
impl Built {
    pub fn take_field(&mut self) -> Vec<f32> {
        std::mem::take(&mut self.b.field)
    }
    pub fn take_base_tris(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.b.base_tris)
    }
    pub fn take_layer(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.b.layer)
    }
    pub fn take_skin(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.b.skin)
    }
    pub fn take_exposed(&mut self) -> Vec<u8> {
        std::mem::take(&mut self.b.exposed)
    }
}

/// layerForm.ts buildLayer
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn build_layer(src: &[u32], base: &[f32], vertices: u32, ix: &[u32], body_tris: u32, iso: f64, cut: Option<Vec<u8>>) -> Built {
    Built { b: form::build_layer(src, base, vertices as usize, ix, body_tris as usize, iso, cut.as_deref()) }
}
/// layerForm.ts layerTris
#[wasm_bindgen]
pub fn layer_tris(field: &[f32], ix: &[u32], body_tris: u32, iso: f64) -> Vec<u32> {
    form::layer_tris(field, ix, body_tris as usize, iso)
}
/// baseLayer.ts baseLayerIndices: the layer, the skin and the exposed vertices, as a Built (its field and baseTris
/// empty)
#[wasm_bindgen]
pub fn base_layer_indices(index: &[u32], body_tris: u32, field: &[f32], iso: f64, inside: f64) -> Built {
    let (layer, skin, exposed) = form::base_layer_indices(index, body_tris as usize, field, iso, inside);
    Built { b: form::Built { field: Vec::new(), base_tris: Vec::new(), layer, skin, exposed } }
}
/// baseLayer.ts rayHits over meshes
#[wasm_bindgen]
pub fn ray_hits(pts: &[f32], nrm: &[f32], meshes: &RayMeshes, reach: f64, cell: f64) -> Vec<f32> {
    form::ray_hits(pts, nrm, &meshes.view(), reach, cell)
}
/// layerForm.ts pantsHits
#[wasm_bindgen]
pub fn pants_hits(cover: &RayMeshes, t: &[u32], pos: &[f32], nrm: &[f32], ix: &[u32]) -> Vec<f32> {
    form::pants_hits(&cover.view(), t, pos, nrm, ix)
}
/// layerForm.ts pantsCover: whether hidden, and the cut (`take_cut`, empty when none: `has_cut` says)
#[wasm_bindgen]
pub struct Cover {
    hidden: bool,
    cut: Option<Vec<u8>>,
}
#[wasm_bindgen]
impl Cover {
    pub fn hidden(&self) -> bool {
        self.hidden
    }
    pub fn has_cut(&self) -> bool {
        self.cut.is_some()
    }
    pub fn take_cut(&mut self) -> Vec<u8> {
        self.cut.take().unwrap_or_default()
    }
}
#[wasm_bindgen]
pub fn pants_cover(hits: &[f32], t: &[u32], ix: &[u32], pos: &[f32], trim: bool, lift: Option<Vec<f32>>) -> Cover {
    let (hidden, cut) = form::pants_cover(hits, t, ix, pos, trim, lift.as_deref());
    Cover { hidden, cut }
}
/// layerForm.ts maskTris, one mask
#[wasm_bindgen]
pub fn mask_tris(a: &mut [u32], m: &[u32], body_tris: u32) {
    form::mask_tris(a, m, body_tris as usize)
}
/// layerForm.ts hiddenVerts
#[wasm_bindgen]
pub fn hidden_verts(m: &[u32], f: &[u32], body_tris: u32, n: u32) -> Vec<u8> {
    form::hidden_verts(m, f, body_tris as usize, n as usize)
}
/// layerForm.ts fillCover
#[wasm_bindgen]
pub fn fill_cover(f: &[u32], body_tris: u32, hid: &[u8], shown: &[u8]) -> Vec<u8> {
    form::fill_cover(f, body_tris as usize, hid, shown)
}
/// baseLayer.ts hemField
#[wasm_bindgen]
pub fn hem_field(field: &[f32], pos: &[f32], index: &[u32], body_tris: u32, iso: f64, reach: f64) -> Vec<f32> {
    form::hem_field(field, pos, index, body_tris as usize, iso, reach)
}
/// layerForm.ts levelLayer: `verts` marked in place; the skin, the layer and the corners added (in order)
#[wasm_bindgen]
pub struct LevelLayer {
    skin: Vec<u32>,
    layer: Vec<u32>,
    outer: Vec<u32>,
}
#[wasm_bindgen]
impl LevelLayer {
    pub fn take_skin(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.skin)
    }
    pub fn take_layer(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.layer)
    }
    pub fn take_outer(&mut self) -> Vec<u32> {
        std::mem::take(&mut self.outer)
    }
}
#[wasm_bindgen]
pub fn level_layer(full: &[u32], body: u32, hem: &[f32], iso: f64, verts: &mut [u8]) -> LevelLayer {
    let (skin, layer, outer) = form::level_layer(full, body as usize, hem, iso, verts);
    LevelLayer { skin, layer, outer }
}
/// layerForm.ts hideAtLevel: `a` hidden in place; the vertices hidden all round and the cover (`has_*` say whether)
#[wasm_bindgen]
pub struct Hid {
    hid: Option<Vec<u8>>,
    cover: Option<Vec<u8>>,
}
#[wasm_bindgen]
impl Hid {
    pub fn has_hid(&self) -> bool {
        self.hid.is_some()
    }
    pub fn has_cover(&self) -> bool {
        self.cover.is_some()
    }
    pub fn take_hid(&mut self) -> Vec<u8> {
        self.hid.take().unwrap_or_default()
    }
    pub fn take_cover(&mut self) -> Vec<u8> {
        self.cover.take().unwrap_or_default()
    }
}
/// `groups` a level's groups flat (first, count, part a group); `m` the hide (None: none), `editor_hid` the editor's
/// mask's hiddenVerts where the TypeScript would ask for it, `f` the editor's index (None: no cover made)
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn hide_at_level(level: u8, groups: &[i32], a: &mut [u32], full: &[u32], n: u32, m: Option<Vec<u32>>, hide_level: u8, editor_hid: Option<Vec<u8>>, f: Option<Vec<u32>>,
    body_tris: u32) -> Hid {
    let g = groups_of(groups);
    let (hid, cover) = form::hide_at_level(level, Some(&g), a, full, n as usize, m.as_deref(), hide_level, editor_hid.as_deref(), f.as_deref(), body_tris as usize);
    Hid { hid, cover }
}

/// A person's switches made in its body worker (layerForm.ts makeForm): the body sent once (`set_body`, the hems
/// made on it kept: four), the levels once a pack (`add_level`), the outfit's garments each switch (`cover`), then
/// `make`; the form's arrays taken out after (`take_*`)
#[wasm_bindgen]
pub struct FormKernel {
    body: Option<form::Body>,
    levels: Vec<form::Level>,
    hems: form::Hems,
    cover: RayMeshes,
    made: Option<form::Made>,
}
/// `make`'s bits
const PANTS_MODE: u32 = 1;
const HIDDEN: u32 = 2;
const SHOWN: u32 = 4;
const HAS_CUT: u32 = 8;
const HAS_EDITOR_HID: u32 = 16;
const HAS_LVL: u32 = 32;
const HAS_LVL_HID: u32 = 64;
const HAS_COVER: u32 = 128;

#[wasm_bindgen]
impl FormKernel {
    #[wasm_bindgen(constructor)]
    pub fn new() -> FormKernel {
        FormKernel { body: None, levels: Vec::new(), hems: Vec::new(), cover: RayMeshes::default(), made: None }
    }
    /// the body the forms are made on (FormBody); the hems made on the last one let go
    #[allow(clippy::too_many_arguments)]
    pub fn set_body(&mut self, src: &[u32], layer: &[f32], pants: &[f32], iso: f64, vertices: u32, index: &[u32], body_tris: u32, rest_pos: &[f32], rest_nrm: &[f32]) {
        self.body = Some(form::Body {
            src: src.to_vec(),
            layer: layer.to_vec(),
            pants: pants.to_vec(),
            iso,
            vertices: vertices as usize,
            index: index.to_vec(),
            body_tris: body_tris as usize,
            rest_pos: rest_pos.to_vec(),
            rest_nrm: rest_nrm.to_vec(),
        });
        self.hems.clear();
    }
    pub fn has_body(&self) -> bool {
        self.body.is_some()
    }
    pub fn clear_levels(&mut self) {
        self.levels.clear();
    }
    /// a street level (FormLevel): its number, its triangles in render vertices, its groups flat (first, count, part)
    pub fn add_level(&mut self, name: u8, full: &[u32], groups: &[i32]) {
        self.levels.push(form::Level { name, full: full.to_vec(), groups: groups_of(groups) });
    }
    /// the outfit's garments for the next `make` (cleared, then each added)
    pub fn cover_clear(&mut self) {
        self.cover.clear();
    }
    pub fn cover_add(&mut self, positions: &[f32], index: &[u32]) {
        self.cover.add(positions, index);
    }
    /// the switch's form (FormAsk: `has_cover` the garments added count; `lift`, `hide`, `shoe_hide` None when null);
    /// its bits (PANTS_MODE, HIDDEN, SHOWN, HAS_*), or 0 with no body
    #[allow(clippy::too_many_arguments)]
    pub fn make(&mut self, level: u8, base_wanted: bool, pants_wanted: bool, has_cover: bool, trim: bool, lift: Option<Vec<f32>>, hide: Option<Vec<u32>>, hide_level: u8,
        shoe_hide: Option<Vec<u32>>) -> u32 {
        let b = match self.body.as_ref() {
            Some(b) => b,
            None => return 0,
        };
        let meshes = if has_cover { Some(self.cover.view()) } else { None };
        let a = form::Ask { level, base_wanted, pants_wanted, cover: meshes, trim, lift: lift.as_deref(), hide: hide.as_deref(), hide_level, shoe_hide: shoe_hide.as_deref() };
        let m = form::make_form(b, &a, &self.levels, &mut self.hems);
        let mut bits = 0;
        if m.pants_mode {
            bits |= PANTS_MODE;
        }
        if m.hidden {
            bits |= HIDDEN;
        }
        if m.shown {
            bits |= SHOWN;
        }
        if m.cut.is_some() {
            bits |= HAS_CUT;
        }
        if m.editor_hid.is_some() {
            bits |= HAS_EDITOR_HID;
        }
        if let Some(l) = m.lvl.as_ref() {
            bits |= HAS_LVL;
            if l.5.is_some() {
                bits |= HAS_LVL_HID;
            }
        }
        if m.cover.is_some() {
            bits |= HAS_COVER;
        }
        self.made = Some(m);
        bits
    }
    pub fn take_field(&mut self) -> Vec<f32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.built.field))
    }
    pub fn take_base_tris(&mut self) -> Vec<u32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.built.base_tris))
    }
    pub fn take_layer(&mut self) -> Vec<u32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.built.layer))
    }
    pub fn take_skin(&mut self) -> Vec<u32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.built.skin))
    }
    pub fn take_exposed(&mut self) -> Vec<u8> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.built.exposed))
    }
    pub fn take_cut(&mut self) -> Vec<u8> {
        self.made.as_mut().and_then(|m| m.cut.take()).unwrap_or_default()
    }
    pub fn take_index(&mut self) -> Vec<u32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.index))
    }
    pub fn take_editor_hid(&mut self) -> Vec<u8> {
        self.made.as_mut().and_then(|m| m.editor_hid.take()).unwrap_or_default()
    }
    pub fn take_outer(&mut self) -> Vec<u32> {
        self.made.as_mut().map_or_else(Vec::new, |m| std::mem::take(&mut m.outer))
    }
    pub fn take_cover(&mut self) -> Vec<u8> {
        self.made.as_mut().and_then(|m| m.cover.take()).unwrap_or_default()
    }
    pub fn take_lvl_full(&mut self) -> Vec<u32> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).map_or_else(Vec::new, |l| std::mem::take(&mut l.0))
    }
    pub fn take_lvl_hem(&mut self) -> Vec<f32> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).map_or_else(Vec::new, |l| std::mem::take(&mut l.1))
    }
    pub fn take_lvl_skin(&mut self) -> Vec<u32> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).map_or_else(Vec::new, |l| std::mem::take(&mut l.2))
    }
    pub fn take_lvl_layer(&mut self) -> Vec<u32> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).map_or_else(Vec::new, |l| std::mem::take(&mut l.3))
    }
    pub fn take_lvl_index(&mut self) -> Vec<u32> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).map_or_else(Vec::new, |l| std::mem::take(&mut l.4))
    }
    pub fn take_lvl_hid(&mut self) -> Vec<u8> {
        self.made.as_mut().and_then(|m| m.lvl.as_mut()).and_then(|l| l.5.take()).unwrap_or_default()
    }
    /// the form's arrays let go (after the takes)
    pub fn done(&mut self) {
        self.made = None;
    }
}
impl Default for FormKernel {
    fn default() -> Self {
        Self::new()
    }
}

/// The far level's own normals over its runs (figure.ts farNormals): the positions written into `p_ptr` over `runs`,
/// `make`, the normals read from `n_ptr` over the same runs. One a far level's index
#[wasm_bindgen]
pub struct FarNormals {
    k: normals::Packed,
}
#[wasm_bindgen]
impl FarNormals {
    #[wasm_bindgen(constructor)]
    pub fn new(ix: &[u32], vertices: u32) -> FarNormals {
        FarNormals { k: normals::packed(ix, vertices as usize) }
    }
    /// the runs, in floats: start, count and the start in the packed arrays, a run
    pub fn runs(&self) -> Vec<u32> {
        self.k.runs.clone()
    }
    /// the packed positions (written by the page) and normals (read), `len` floats each
    pub fn p_ptr(&mut self) -> *mut f32 {
        self.k.p.as_mut_ptr()
    }
    pub fn n_ptr(&self) -> *const f32 {
        self.k.n.as_ptr()
    }
    pub fn len(&self) -> u32 {
        self.k.p.len() as u32
    }
    pub fn is_empty(&self) -> bool {
        self.k.p.is_empty()
    }
    pub fn make(&mut self) {
        let k = &mut self.k;
        normals::far_normals_at(&k.p, &k.at, &mut k.n, &k.own);
    }
}

/// figure.ts farNormals over whole arrays (the proof's, and a caller with no FarNormals)
#[wasm_bindgen]
pub fn far_normals_whole(p: &[f32], ix: &[u32], n: &mut [f32]) {
    let runs = normals::runs_of(ix, n.len() / 3);
    n.iter_mut().for_each(|x| *x = 0.0);
    normals::far_normals(p, ix, n, &runs);
}

/// skin.ts uvIslands
#[wasm_bindgen]
pub fn uv_islands(n: u32, index: &[u32], tris: u32) -> Vec<i32> {
    skin::uv_islands(n as usize, index, tris as usize)
}
/// skin.ts islandFrames into `out` (copied back)
#[wasm_bindgen]
pub fn island_frames(comp: &[i32], index: &[u32], tris: u32, pos: &[f32], uv: &[f32], out: &mut [f32]) {
    skin::island_frames(comp, index, tris as usize, pos, uv, out)
}
/// skin.ts ridgeLayout less its once-a-topology check: `out` written (copied back); the hands' uniforms read after
/// from `uniforms` (32 × 4 doubles), the bits which hands were written (1 the first block's, 2 the second's)
#[wasm_bindgen]
pub struct Ridges {
    uni: [[f64; 4]; 32],
    bits: u32,
}
#[wasm_bindgen]
impl Ridges {
    pub fn bits(&self) -> u32 {
        self.bits
    }
    pub fn uniforms(&self) -> Vec<f64> {
        self.uni.iter().flatten().copied().collect()
    }
}
#[wasm_bindgen]
pub fn ridge_layout(comp: &[i32], index: &[u32], tris: u32, pos: &[f32], nrm: &[f32], out: &mut [f32]) -> Ridges {
    let mut uni = [[0f64; 4]; 32];
    let bits = skin::ridge_layout(comp, index, tris as usize, pos, nrm, out, &mut uni);
    Ridges { uni, bits }
}

/// figure.ts liftPants
#[wasm_bindgen]
pub fn lift_pants(t: &[u32], ix: &[u32], l: &[f32], p: &[f32], n: &[f32]) -> Vec<f32> {
    misc::lift_pants(t, ix, l, p, n)
}
/// figure.ts buildBaseLayer's marks (baseLayerVerts)
#[wasm_bindgen]
pub fn marks(ix: &[u32], n: u32) -> Vec<u8> {
    misc::marks(ix, n as usize)
}
/// figure.ts layerRunsNow over marks (`most`: u32::MAX for no bound): [start, count] pairs; [u32::MAX] past `most`
#[wasm_bindgen]
pub fn runs_marked(m: &[u8], most: u32) -> Vec<u32> {
    misc::runs_marked(m, most as usize)
}
/// figure.ts levelRunsOf: a level's triangles' runs (null past `most`: [u32::MAX])
#[wasm_bindgen]
pub fn level_runs(full: &[u32], n: u32, most: u32) -> Vec<u32> {
    misc::runs_marked(&misc::marks(full, n as usize), most as usize)
}
/// figure.ts hideLayer
#[wasm_bindgen]
pub fn hide_layer(full: &[u32], hid: &[u8]) -> Vec<u32> {
    misc::hide_layer(full, hid)
}
/// figure.ts coverBodyHair's field
#[wasm_bindgen]
pub fn cover_body_hair(hid: &[u8], src: &[u32], layer: Option<Vec<f32>>, len: u32) -> Vec<f32> {
    misc::cover_body_hair(hid, src, layer.as_deref(), len as usize)
}
/// figure.ts measure: height, neck's height, hand x y z, feet's spread
#[wasm_bindgen]
pub fn measure(p: &[f32]) -> Vec<f64> {
    misc::measure(p).to_vec()
}
/// levels.ts farColours (the tones made: body, face 3 each, hair 3 or empty)
#[wasm_bindgen]
pub fn far_colours(src: &[u32], labels: &[u8], body: &[f64], face: &[f64], hair: &[f64], len: u32) -> Vec<f32> {
    misc::far_colours(src, labels, body, face, if hair.is_empty() { None } else { Some(hair) }, len as usize)
}
/// figure.ts farParts' own() (`ok` false: a corner with no stand-in vertex)
#[wasm_bindgen]
pub struct Own {
    ix: Option<Vec<u16>>,
}
#[wasm_bindgen]
impl Own {
    pub fn ok(&self) -> bool {
        self.ix.is_some()
    }
    pub fn take(&mut self) -> Vec<u16> {
        self.ix.take().unwrap_or_default()
    }
}
#[wasm_bindgen]
pub fn far_own(src: &[u32], local: &[i32]) -> Own {
    Own { ix: misc::far_own(src, local) }
}
#[wasm_bindgen]
pub fn gather3(r: &[u32], a: &[f32]) -> Vec<f32> {
    misc::gather3(r, a)
}
#[wasm_bindgen]
pub fn far_layer(r: &[u32], pa: &[f32], rest: &[f32], na: &[f32], ba: &[f32]) -> Vec<f32> {
    misc::far_layer(r, pa, rest, na, ba)
}
/// figure.ts eyeSpread: r, then the centroid's x y z
#[wasm_bindgen]
pub fn eye_spread(v: &[u32], p: &[f32], su: Option<Vec<f32>>, sd: Option<Vec<f32>>, up: f64, down: f64) -> Vec<f64> {
    misc::eye_spread(v, p, su.as_deref(), sd.as_deref(), up, down).to_vec()
}
#[wasm_bindgen]
pub fn flagged(flags: &[u8], f: u8) -> Vec<u32> {
    misc::flagged(flags, f)
}
#[wasm_bindgen]
pub fn unique_in_order(ix: &[u32], n: u32) -> Vec<u32> {
    misc::unique_in_order(ix, n as usize)
}
#[wasm_bindgen]
pub fn tile_identity(n: u32) -> Vec<f32> {
    misc::tile_identity(n as usize)
}
#[wasm_bindgen]
pub fn cloth_parts(src: &[u32], labels: &[u8], n: u32) -> Vec<u8> {
    misc::cloth_parts(src, labels, n as usize)
}
#[wasm_bindgen]
pub fn all_zero(a: &[f32]) -> bool {
    misc::all_zero(a)
}
#[wasm_bindgen]
pub fn same_f32(a: &[f32], b: &[f32]) -> bool {
    misc::same_f32(a, b)
}
#[wasm_bindgen]
pub fn same_u32(a: &[u32], b: &[u32]) -> bool {
    misc::same_bits(a, b)
}
#[wasm_bindgen]
pub fn same_u8(a: &[u8], b: &[u8]) -> bool {
    misc::same_bits(a, b)
}
/// baseLayer.ts fieldAt
#[wasm_bindgen]
pub fn field_at(src: &[u32], f: &[f32], vertices: u32) -> Vec<f32> {
    form::field_at(src, f, vertices as usize)
}
/// baseLayer.ts pantsField's loop
#[wasm_bindgen]
pub fn pants_field(f: &[f32], base: &[f32], iso: f64, top: f64, ramp: f64) -> Vec<f32> {
    misc::pants_field(f, base, iso, top, ramp)
}

/// figure.ts pickBody's search (the editor's hover and click): the nearest triangle the ray meets, its first index, or
/// -1. `section`: triangles wholly at x > 0 skipped
#[wasm_bindgen]
pub fn pick_body(pos: &[f32], idx: &[u32], tris: u32, section: bool, ox: f64, oy: f64, oz: f64, dx: f64, dy: f64, dz: f64) -> i32 {
    editor::pick_body(pos, idx, tris as usize, section, [ox, oy, oz], [dx, dy, dz])
}
/// figure.ts nearestRest's loop
#[wasm_bindgen]
pub fn nearest(pos: &[f32], n: u32, x: f64, y: f64, z: f64) -> i32 {
    editor::nearest(pos, n as usize, [x, y, z])
}
/// figure.ts garmentHiddenIndex's loop
#[wasm_bindgen]
pub fn hidden_index(m: &[u32], f: &[u32], tris: u32) -> Vec<u32> {
    editor::hidden_index(m, f, tris as usize)
}
/// figure.ts setRigWeights's loop: indices then weights, 4 a vertex each
#[wasm_bindgen]
pub fn rig_weights(index: &[u8], weight: &[f32], n: u32, k: u32) -> Vec<f32> {
    editor::rig_weights(index, weight, n as usize, k as usize)
}
/// figure.ts eyesMiddle's loop: x, y, z
#[wasm_bindgen]
pub fn group_middle(pos: &[f32], idx: &[u32], start: u32, count: u32) -> Vec<f64> {
    editor::group_middle(pos, idx, start as usize, count as usize).to_vec()
}
