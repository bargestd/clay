//! The Wardrobe (docs/adam/wardrobe/PROMPT.md): conforming garments for every Adam body, fitted in the
//! worker at bake time (W2, W14). Phase 0 is only the scaffold: the module, its tests, the age bands (W11) and the
//! minors rule (W12) that every later phase reads, and the generator version that the fit cache's key carries (W14).
//!
//! The phases fill it in, each in the folder the spec names (ADR-0016):
//!   Phase A  format.rs, body.rs   the garment's payload (§6, byte for byte with src/human/wardrobe/format), the
//!                                 registries, and the body contract's cage, regions and landmarks (§5)
//!   Phase B  geom/         closest point and ray queries, frames, the cotangent Laplacian, the CG solver, the 3×3 SVD
//!   Phase C  fit/          local-frame binding with several anchors, detail, push-out, relaxation, rigid groups (§7.1–7.5)
//!   Phase D  skin/         skin-weight transfer with inpainting (§7.6), correctives (§7.7)
//!   Phase E  layers/       inner and outer cages, layering (§8)
//!   Phase F  hide/         body hide masks (§7.8)
//!   Phase G  categories/   footwear, eyewear and hat solvers (§7.10–7.12)
//!   Phase H  import/       the garment importer's offline half (§9)
//! Same rules as the rest of the crate (perf-rust-wasm): structure of arrays, one call per batch, nothing allocated in
//! a hot loop, deterministic (fixed-order sums, no HashMap iteration).

use std::rc::Rc;

use wasm_bindgen::prelude::*;

pub mod bespoke;
pub mod body;
pub mod categories;
pub mod drape;
pub mod settle;
pub mod fit;
pub mod format;
pub mod geom;
pub mod hide;
pub mod import;
pub mod layers;
pub mod skin;

/// The fit generator's version: part of the fitted-mesh cache key, hash(DNA, garment id + version, layer stack, level,
/// GEN_VERSION) (W14). Bump it whenever a change to this module changes a fitted vertex.
pub const GEN_VERSION: u32 = 1;

/// The age bands a garment declares (W11, PROMPT §5), in this order everywhere (the manifest's `ageBands`, the
/// reference bodies, the authoring guide).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
#[repr(u8)]
pub enum AgeBand {
    Infant = 0,
    Child = 1,
    Teen = 2,
    Adult = 3,
}

/// The bands' names, as the manifest writes them.
pub const AGE_BANDS: [&str; 4] = ["infant", "child", "teen", "adult"];

/// The first age (years) of each band. PROMPT §5 gives the bands in whole years (infant 0–2, child 3–9, teen 10–17,
/// adult 18+); the DNA's age is continuous, so a band runs from its first year up to, not including, the next band's
/// (2.5 is an infant). ADR-0015 records this reading.
pub const BAND_START: [f32; 4] = [0.0, 3.0, 10.0, 18.0];

/// The reference body's age for each band (W1): the bodies the garments are authored on, exported by
/// tools/human/wardrobe/export_refs.mjs. Sex 0.5, every other DNA field at its default.
pub const REFERENCE_AGE: [f32; 4] = [1.0, 6.0, 14.0, 30.0];

/// Under this age the base layer is mandatory (W12); the same number as src/human/contract.ts's ADULT_AGE.
pub const ADULT_AGE: f32 = 18.0;

impl AgeBand {
    pub const ALL: [AgeBand; 4] = [AgeBand::Infant, AgeBand::Child, AgeBand::Teen, AgeBand::Adult];

    /// The band a body of this age is in. Ages outside the DNA's range (and NaN) fall to the nearest end.
    pub fn of(age: f32) -> AgeBand {
        if age >= BAND_START[3] {
            AgeBand::Adult
        } else if age >= BAND_START[2] {
            AgeBand::Teen
        } else if age >= BAND_START[1] {
            AgeBand::Child
        } else {
            AgeBand::Infant
        }
    }

    pub fn name(self) -> &'static str {
        AGE_BANDS[self as usize]
    }

    pub fn from_name(s: &str) -> Option<AgeBand> {
        AGE_BANDS.iter().position(|b| *b == s).map(|i| AgeBand::ALL[i])
    }
}

/// Whether a body of this age must wear the base layer (W12): every minor, in the editor and at runtime.
pub fn base_layer_required(age: f32) -> bool {
    // NaN counts as a minor: the safeguard never fails open
    !(age >= ADULT_AGE)
}

/// ADR-0030: each body corrective key's pose, as wardrobe_street_pose's turns (JSON [[street bone, axis, degrees]], the
/// axis the left side's, as the turns take it): the key's bone alone turned to the key's angle, as the body's own
/// correctives were made (Poser::make_shapes)
#[wasm_bindgen]
pub fn wardrobe_key_turns(human: &crate::Human) -> Result<String, String> {
    let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
    let rig = human.rig().ok_or("no rig loaded")?;
    let mut out = Vec::with_capacity(p.keys.len());
    for k in &p.keys {
        let name = rig.street_names.get(k.bone as usize).ok_or("a key on no street bone")?;
        let a = if name.ends_with('R') { [k.axis[0], -k.axis[1], -k.axis[2]] } else { k.axis };
        out.push(format!("[[{:?},[{},{},{}],{}]]", name, a[0], a[1], a[2], k.angle.to_degrees()));
    }
    Ok(format!("[{}]", out.join(",")))
}

/// The stack's fit over the coarse levels (layers' "clearance from below"; Adam at scale, item 8b, 14 Dec 2026): bit 1
/// the clearance from below (layers::clear_below), bit 2 the lines' push-out at every vertex, not the seams' alone. 3,
/// both, by default; 0 fits as before them (the street's ?overclear=0). At the near, middle and far levels only
static CLEARANCE: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(3);

/// CLEARANCE's bits, this instance's fits from now (the clothes worker's 'load': the street's `?overclear=0|1|2|3`)
#[wasm_bindgen]
pub fn wardrobe_set_clearance(mode: u32) {
    CLEARANCE.store(mode, std::sync::atomic::Ordering::Relaxed);
}

/// A hang's hold off the legs at the editor and close levels (skin::hold; Kobina, 14 Dec 2026: "the legs tear through
/// her dress when live cloth is off"): 1 on, 0 as before it. Off unless the clothes worker sets it (the street's
/// `?leghold=0`), so the tools' poses (the import's own correctives, the checks) are as they were
static LEG_HOLD: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

/// LEG_HOLD, this instance's reposes and poses from now (the clothes worker's 'load')
#[wasm_bindgen]
pub fn wardrobe_set_leg_hold(on: u32) {
    LEG_HOLD.store(on, std::sync::atomic::Ordering::Relaxed);
}

/// The shell's reach (skin::shell): 1 only the hang's own vertices bound (as made), 0 every vertex (the trials'). Read
/// at each repose
#[wasm_bindgen]
pub fn wardrobe_set_shell_scope(on: u32) {
    skin::shell::set_scope(on != 0);
}

/// A hang's folds untangled after its skinning at the editor and close levels (skin::untangle; Kobina, 14 Dec 2026: "my
/// biggest gripe is with the clothes tearing it's so consistent"): 1 on, 0 as before it. Off unless the clothes worker
/// sets it (the street's `?untangle=0`), so the tools' poses are as they were
static UNTANGLE: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

/// UNTANGLE, this instance's reposes and poses from now (the clothes worker's 'load')
#[wasm_bindgen]
pub fn wardrobe_set_untangle(on: u32) {
    UNTANGLE.store(on, std::sync::atomic::Ordering::Relaxed);
}

/// A hang's inner face carried by its outer face after the skinning, the hold and the untangle, at the editor and close
/// levels (skin::shell: the shell's two faces, skinned, held and untangled each on its own, crossed in a stride and
/// showed as shards; Kobina, 14 Dec 2026, "my biggest gripe is with the clothes tearing"): 1 on, 0 as before it. Off
/// unless the clothes worker sets it (the street's `?shell=0`), so the tools' poses are as they were
static SHELL: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);

/// SHELL, this instance's reposes and poses from now (the clothes worker's 'load')
#[wasm_bindgen]
pub fn wardrobe_set_shell(on: u32) {
    SHELL.store(on, std::sync::atomic::Ordering::Relaxed);
}

/// the untangle's rings, rounds, sweeps and growth (skin::untangle RINGS, ROUNDS, SWEEPS, GROW), for the tools' trials
#[wasm_bindgen]
pub fn wardrobe_set_untangle_shape(rings: u32, rounds: u32, sweeps: u32, grow: u32) {
    skin::untangle::set_shape(rings as usize, rounds as usize, sweeps as usize, grow as usize);
}

/// the hold's reach, side and gap (m: skin::hold REACH, SIDE, GAP), for the tools' trials
#[wasm_bindgen]
pub fn wardrobe_set_leg_hold_shape(reach: f32, side: f32, gap: f32) {
    skin::hold::set_shape(reach, side, gap);
}

/// GEN_VERSION, for the worker and the Node tools
#[wasm_bindgen]
pub fn wardrobe_gen_version() -> u32 {
    GEN_VERSION
}

/// The age band of a body of this age (AgeBand's number: 0 infant .. 3 adult)
#[wasm_bindgen]
pub fn wardrobe_age_band(age: f32) -> u8 {
    AgeBand::of(age) as u8
}

/// Whether a body of this age must wear the base layer (W12)
#[wasm_bindgen]
pub fn wardrobe_base_layer_required(age: f32) -> bool {
    base_layer_required(age)
}

/// The registries as canonical JSON (keys sorted, comments dropped): the Phase A check deep-compares it with the
/// TypeScript side's registry.json
#[wasm_bindgen]
pub fn wardrobe_registry_canonical() -> String {
    format::registry_canonical()
}

/// A garment level read and written back (HGLD v1): the bytes the Rust side writes, or the reason it refused them
#[wasm_bindgen]
pub fn wardrobe_lod_roundtrip(bytes: &[u8]) -> Result<Vec<u8>, String> {
    format::Lod::read(bytes).map(|l| l.write())
}

/// A binding in floats quantised by the Rust side (format::quantise_binding, with its own scales): offsetScale and
/// detailScale as f32, then cageTri u16, bary u16, localOffset i16, anchorWeight u16 and detail i16, little-endian
/// and unpadded. The Phase A check compares it with lod.ts's quantiseBinding on the same floats.
#[wasm_bindgen]
pub fn wardrobe_quantise_binding(anchors: usize, cage_tri: &[u32], bary: &[f32], local_offset: &[f32], anchor_weight: &[f32], detail: &[f32]) -> Vec<u8> {
    let b = format::Binding { anchors, cage_tri: cage_tri.to_vec(), bary: bary.to_vec(), local_offset: local_offset.to_vec(), anchor_weight: anchor_weight.to_vec(), detail: detail.to_vec() };
    let (os, ds) = format::binding_scales(&b);
    let (ct, ba, off, w, det) = format::quantise_binding(&b, os, ds);
    let mut out = Vec::with_capacity(8 + 2 * (ct.len() + ba.len() + off.len() + w.len() + det.len()));
    out.extend_from_slice(&os.to_le_bytes());
    out.extend_from_slice(&ds.to_le_bytes());
    for x in ct.iter().chain(&ba) {
        out.extend_from_slice(&x.to_le_bytes());
    }
    for x in &off {
        out.extend_from_slice(&x.to_le_bytes());
    }
    for x in &w {
        out.extend_from_slice(&x.to_le_bytes());
    }
    for x in &det {
        out.extend_from_slice(&x.to_le_bytes());
    }
    out
}

/// A manifest read by the fit's reader: "ok" and what it found, or the reason it refused it
#[wasm_bindgen]
pub fn wardrobe_manifest_check(text: &str) -> String {
    match format::Manifest::parse(text) {
        Ok(m) => format!("ok {} {} {} levels", m.id, m.category, m.lods.len()),
        Err(e) => e,
    }
}

/// W11, Bespoke D3, D4: why a garment (its manifest) can't be worn by a body of this age and sex, or "" when it can
/// (format::Registry::unwearable; registry.ts unwearable is the same rule, and the Bespoke check compares them)
#[wasm_bindgen]
pub fn wardrobe_unwearable(manifest: &str, age: f32, sex: f32) -> String {
    match format::Manifest::parse(manifest) {
        Ok(m) => format::registry().unwearable(&m, age, sex).unwrap_or_default(),
        Err(e) => format!("unread: {e}"),
    }
}

/// The body cage's counts, read by the Rust side: [base vertices, cage vertices, cage triangles, base check]
#[wasm_bindgen]
pub fn wardrobe_cage_summary(bytes: &[u8]) -> Result<Vec<u32>, String> {
    let c = body::Cage::read(bytes)?;
    Ok(vec![c.base_vertices as u32, c.vertices() as u32, c.tris.len() as u32, c.base_check])
}

/// A body as the fit sees it (Phase C): the body cage, and the body's signed distance (geom::sdf, built once on hm08
/// and refitted to each bake). `set` takes a bake at rest, in the base's topology.
#[wasm_bindgen]
#[derive(Clone)]
pub struct WardrobeBody {
    /// (the cage and its topology in Rc, the same for every person's body: a fork shares them; 13 Dec 2026)
    cage: Rc<body::Cage>,
    topo: Rc<fit::CageTopo>,
    skin: fit::surface::Surface,
    pos: Vec<f32>,
}

#[wasm_bindgen]
impl WardrobeBody {
    #[wasm_bindgen(constructor)]
    pub fn new(base_bin: &[u8], cage_bin: &[u8]) -> Result<WardrobeBody, String> {
        let base = crate::pack::read_base(base_bin).map_err(|e| format!("base.bin: {e:?}"))?;
        let cage = body::Cage::read(cage_bin)?;
        if cage.base_vertices != base.n {
            return Err(format!("cage.bin is for {} base vertices, base.bin has {}", cage.base_vertices, base.n));
        }
        let tris = geom::base_triangles(&base.faces);
        let skin = fit::surface::Surface::new(&base.pos, &tris, &cage);
        let topo = fit::CageTopo::of(&cage);
        Ok(WardrobeBody { cage: Rc::new(cage), topo: Rc::new(topo), skin, pos: base.pos })
    }

    /// another body for another person's fit in the same worker (Adam's pool, src/human/pool.ts): the cage, the
    /// topology and the distance field as this one holds them, without reading the files and building them again
    pub fn fork(&self) -> WardrobeBody {
        self.clone()
    }

    /// the base triangles the masks are over (3 base vertices each), in their order
    pub fn triangles(&self) -> Vec<u32> {
        self.skin.sdf.bvh.tris.iter().flatten().copied().collect()
    }

    /// a body bake at rest (3 floats a base vertex)
    pub fn set(&mut self, pos: &[f32]) -> Result<(), String> {
        if pos.len() != self.pos.len() {
            return Err(format!("a bake of {} floats, the base has {}", pos.len(), self.pos.len()));
        }
        self.pos.copy_from_slice(pos);
        self.skin.refit(pos);
        Ok(())
    }
}

/// What is worn on one body so far, in one state (the fit, or the street rest; Phase E): the garments put on
/// (WardrobeGarment::fit_over, layer_street) in the outfit's order, as a height field over the body cage of what is
/// drawn of each (layers::Field), and over the fit each body-cage vertex's highest outer height (the cages').
#[wasm_bindgen]
pub struct WardrobeStack {
    lift: Vec<f32>,
    field: layers::Field,
    below: layers::Below,
    worn: u32,
}

#[wasm_bindgen]
impl WardrobeStack {
    #[wasm_bindgen(constructor)]
    pub fn new(body: &WardrobeBody) -> WardrobeStack {
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        WardrobeStack { lift: vec![0.0; body.cage.vertices()], field: layers::Field::new(&body.cage, &body.topo, &at, &body.pos), below: layers::Below::default(), worn: 0 }
    }

    /// nothing worn
    pub fn clear(&mut self) {
        self.lift.fill(0.0);
        self.field.clear();
        self.below.clear();
        self.worn = 0;
    }

    /// the heights (a float a cage vertex)
    pub fn heights(&self) -> Vec<f32> {
        self.lift.clone()
    }

    pub fn worn(&self) -> u32 {
        self.worn
    }
}

/// E4's measure: each vertex of `above` (fitted on `body`, set to the same pose), its clearance over `below`: its
/// height over its closest skin of its own region (`region`, the garment's regions()), less `below`'s outermost
/// crossing of that line by a triangle with a corner of that region (`below_region`, the lower garment's regions());
/// NaN where `below` doesn't cross it. Negative is inside. `below_indices` may leave out triangles not drawn (a tucked
/// top's)
#[wasm_bindgen]
pub fn wardrobe_layer_clearance(body: &WardrobeBody, below: &[f32], below_indices: &[u32], below_region: &[u8], above: &[f32], region: &[u8]) -> Result<Vec<f32>, String> {
    if region.len() != above.len() / 3 || below_region.len() != below.len() / 3 {
        return Err("a region a vertex of each garment".into());
    }
    if below_indices.iter().any(|&v| v as usize >= below_region.len()) {
        return Err("an index past the lower garment's vertices".into());
    }
    let tris = geom::vec::tris_of(below_indices);
    let bvh = geom::bvh::Bvh::new(below, &tris);
    Ok(layers::clearance(&body.skin, &bvh, &layers::region_masks(&tris, below_region), above, region))
}

/// A garment level being fitted (Phase C): bound once on its authoring body, then fitted to any body.
/// (The garment, its binding and its skin, made on its reference and the same for everyone, are in Rc: `fork` gives
/// another person the garment without copying them; a rigid group's shape set for a body copies the garment on write,
/// a fork's own then. Adam, 13 Dec 2026)
#[wasm_bindgen]
#[derive(Clone)]
pub struct WardrobeGarment {
    g: Rc<fit::Garment>,
    category: String,
    bound: Option<Rc<fit::Bound>>,
    out: Vec<f32>,
    stats: fit::FitStats,
    sc: fit::Scratch,
    /// Phase D: the skin (transfer_skin), and on the current body the garment in the street rest and its correctives
    /// (repose)
    skin: Option<Rc<GarmentSkin>>,
    street: Vec<f32>,
    shapes: Rc<Vec<skin::correctives::GarmentShape>>,
    work: Vec<f32>,
    /// the body's correctives carried across on the current body (repose's), and the garment's own (ADR-0030: fitted at
    /// tool time by own_push, or a pack's by set_own_correctives), one a body key; `shapes` is the two summed
    carried: Vec<skin::correctives::GarmentShape>,
    /// (in Rc, `shapes` too: made with the garment and shared with its forks; changed only by the tools' passes, which
    /// copy them on write)
    own: Rc<Vec<skin::correctives::GarmentShape>>,
    /// Phase F: the last hide mask (base vertices covered, packed), its triangles, and what was done
    hidden: Option<(Vec<u32>, Vec<u32>, hide::HideStats)>,
    /// Phase E: the last fit's heights over the body cage, and the lift it was fitted on
    heights: Option<layers::Heights>,
    lifted: Vec<f32>,
    pushed: layers::PushStats,
    /// E3: tucked into a bottom, its hidden triangles (packed; empty when not tucked) and the vertices they leave off
    /// the stack
    tuck: Vec<u32>,
    tuck_skip: Vec<bool>,
    /// each vertex's closest skin triangle the seams' push-out last found (its walks' start)
    near: Vec<u32>,
    /// Phase G: the opening loops by name (set_openings), and what the side masks and the waistband did
    openings: Vec<(String, Vec<u32>)>,
    limits: categories::sides::LimitStats,
    /// G3: a shoe's toe stiffness (the manifest's heel.toeStiffness), and the vertices its lock moved
    toe_stiffness: f32,
    toes_locked: u32,
    /// Bespoke D6: a hang's slit for the next transfer_skin, and the vertices its rule weighted
    hang_slit: skin::hang::Slit,
    hung: u32,
    /// each vertex's share of the hang's rule (empty for any other garment); its drape (ADR-0034), made at the first
    /// drape_step, the run under way, and the drapes recorded for the keys' fit
    hang_share: Vec<f32>,
    /// each cloth vertex under the shell's cut about the waist (1) or over it (0): skin::shell::below_waist
    shell_below: Vec<f32>,
    drape: Option<drape::Drape>,
    drape_run: Option<drape::Run>,
    drape_fit: Option<DrapeFit>,
    /// cloth.ts's work after each pose in Rust (clothrender.rs, Adam at scale 13 Dec 2026): the render map (each render
    /// vertex's cloth vertex) and the cloth's triangles, set once and shared with the forks; the last pose's cloth
    /// normals, render positions and render normals
    render: Option<Rc<(Vec<u32>, Vec<u32>)>>,
    cnrm: Vec<f32>,
    rpos: Vec<f32>,
    rnrm: Vec<f32>,
    /// the garment level this is (0 the editor's, 1 close, 2 near, 3 middle, 4 far: the worker's GARMENT_LEVELS; set_level)
    level: u8,
    /// a hang's hold off the legs on the current body (repose's, at the editor and close levels with LEG_HOLD on;
    /// skin::hold), and how many vertices the last pose moved
    hold: skin::hold::Hold,
    held: u32,
    /// how many of its own correctives the last set_own_correctives limited (skin::hold limit)
    steeped: u32,
    /// a hang's untangle after its skinning (repose's, at the editor and close levels with UNTANGLE on;
    /// skin::untangle), the last pose's hang triangles turned before it and after, and the rig's root bone (the hang's
    /// frame; u16::MAX none)
    untangle: skin::untangle::Untangle,
    untangled: (u32, u32),
    root_bone: u16,
    /// a hang's inner face bound to its outer face (repose's, at the editor and close levels with SHELL on;
    /// skin::shell), and how many vertices the last pose placed by it
    shell: skin::shell::Shell,
    shelled: u32,
}

impl WardrobeGarment {
    /// a rigid group's shape for the next fit (`group` checked by the caller). The garment is shared with the forks
    /// (Rc): it is copied on write, and only when the shape changes
    fn put_shape(&mut self, group: u8, shape: fit::rigid::Shape) {
        if self.g.shape[group as usize] != shape {
            Rc::make_mut(&mut self.g).shape[group as usize] = shape;
        }
    }
}

/// Bespoke D6 (ADR-0034): the drapes recorded for the keys' least-squares fit: Σ a aᵀ over the poses (k × k), and
/// Σ a_k D for each key k (k × 3n, D the drape less the skinned cloth carried back to the street rest)
#[derive(Clone, Debug, Default)]
struct DrapeFit {
    k: usize,
    poses: u32,
    ata: Vec<f64>,
    atd: Vec<f64>,
}

/// a garment's skin: the transfer's weights, cut for each level (I5), and what the transfer did
#[derive(Clone, Debug)]
struct GarmentSkin {
    dense: skin::Dense,
    /// 0 the full rig at 8 (the editor), 1 at 4 (close), 2 the street's 18 at 4, 3 the street's 48 at 4 (the repose: the
    /// body's weights unmasked), 4 the full rig at 8 from the body's weights unmasked (the check's comparison)
    levels: [skin::Weights; 5],
    lost: [f32; 5],
    stats: skin::SkinStats,
    /// each vertex's closest skin point on the authoring body (stage 1's), which the correctives come through
    near: Vec<skin::Near>,
    /// how the correctives are made: 1 the body's through the binding's cage anchors (§7.7, the default), 2 the body's
    /// through each vertex's closest skin point, 0 and 3 the garment's own by the body's rule, 4 the first faded to the
    /// third where the weights part (set_correctives)
    correctives: u8,
}

#[wasm_bindgen]
impl WardrobeGarment {
    /// `pos` the rest positions, `indices` 3 a triangle, `group` each vertex's rigid group (0 none), `scaled` the
    /// rigidScaled groups' ids, `pinned` the opening loops' vertices; `category` and `template` by their registry names
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], indices: &[u32], group: &[u8], scaled: &[u8], pinned: &[u32], category: &str, template: &str) -> Result<WardrobeGarment, String> {
        if !indices.len().is_multiple_of(3) {
            return Err("garment: the indices are not whole triangles".into());
        }
        let g = fit::garment_for(pos, geom::vec::tris_of(indices), group.to_vec(), scaled, pinned, category, template)?;
        Ok(WardrobeGarment {
            g: Rc::new(g),
            category: category.to_string(),
            bound: None,
            out: Vec::new(),
            stats: fit::FitStats::default(),
            sc: fit::Scratch::default(),
            skin: None,
            street: Vec::new(),
            shapes: Rc::new(Vec::new()),
            work: Vec::new(),
            carried: Vec::new(),
            own: Rc::new(Vec::new()),
            hidden: None,
            heights: None,
            lifted: Vec::new(),
            pushed: layers::PushStats::default(),
            tuck: Vec::new(),
            tuck_skip: Vec::new(),
            near: Vec::new(),
            openings: Vec::new(),
            limits: Default::default(),
            toe_stiffness: 0.0,
            toes_locked: 0,
            hang_slit: Default::default(),
            hung: 0,
            hang_share: Vec::new(),
            shell_below: Vec::new(),
            drape: None,
            drape_run: None,
            drape_fit: None,
            render: None,
            cnrm: Vec::new(),
            rpos: Vec::new(),
            rnrm: Vec::new(),
            level: 0,
            hold: Default::default(),
            held: 0,
            steeped: 0,
            untangle: Default::default(),
            untangled: (0, 0),
            root_bone: u16::MAX,
            shell: Default::default(),
            shelled: 0,
        })
    }

    /// the garment for another person in the same worker (Adam's pool, 13 Dec 2026): what it is and what was made on
    /// its reference (the garment, its binding and its skin) shared, not copied; everything a fit makes on a body its
    /// own from here. A fork of a garment made ready is that garment made ready again, to the bit
    pub fn fork(&self) -> WardrobeGarment {
        self.clone()
    }

    /// what the street never reads let go (the pooled worker's, once the garment is made ready; Adam, 13 Dec 2026): the
    /// transfer's dense weights (skin_dense, the checks'), level 1 (the close level at 4: J2's skinned meshes and the
    /// drape's record, the tools') and level 4 (the check's comparison; kept for a garment whose repose fades by it,
    /// correctives 4). The levels the street poses with (0, 2) and reposes with (3) stay as they are
    pub fn lean(&mut self) {
        if let Some(s) = self.skin.as_mut() {
            let s = Rc::make_mut(s);
            s.dense = Default::default();
            s.levels[1] = Default::default();
            if s.correctives != 4 {
                s.levels[4] = Default::default();
            }
        }
    }

    /// the template's detail strength (§7.3), before `bind`: 0 binds the garment itself, the shrink-wrap §7.3 fixes (the
    /// check's comparison)
    pub fn set_detail_strength(&mut self, k: f32) {
        Rc::make_mut(&mut self.g).template.detail = k;
    }

    /// C1–C2 on the authoring body (`body` set to it). `quantise`: keep the binding as HGLD v1 holds it, so every fit
    /// after is the game's. What the binding found, as JSON.
    pub fn bind(&mut self, body: &WardrobeBody, quantise: bool) -> String {
        let (mut b, st) = fit::bind::bind(&self.g, &body.cage, &body.topo, &body.pos, &body.skin);
        if quantise {
            b.binding = fit::quantised(&b.binding);
        }
        let (os, ds) = format::binding_scales(&b.binding);
        self.bound = Some(Rc::new(b));
        let hist: Vec<String> = st.anchors.iter().map(|x| x.to_string()).collect();
        format!(
            "{{\"anchors\":[{}],\"nearestMax\":{},\"relabelled\":{},\"probed\":{},\"offsetScale\":{os},\"detailScale\":{ds}}}",
            hist.join(","),
            st.nearest_max,
            st.relabelled,
            st.probed
        )
    }

    /// C3–C5 on `body`, with the push-out when `resolve`: the fitted positions
    pub fn fit(&mut self, body: &WardrobeBody, resolve: bool) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        self.stats = fit::fit(&self.g, b, &body.cage, &body.topo, &body.pos, resolve.then_some(&body.skin), &mut self.out, &mut self.sc);
        Ok(self.out.clone())
    }

    /// E2: fitted over what `stack` holds (the garments put on before it, on this body), then put on the stack. A
    /// garment first on is fitted as `fit` fits it. The fitted positions
    pub fn fit_over(&mut self, body: &WardrobeBody, stack: &mut WardrobeStack, resolve: bool) -> Result<Vec<f32>, String> {
        self.fit_under(body, stack, resolve)?;
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        self.stack_on(body, stack, &at);
        Ok(self.out.clone())
    }

    /// fit_over without putting it on the stack: the runtime puts it on with its ring edits (put_on), so the layers
    /// above fit over the cloth as edited (the K4 review: a tee's hem widened went through the jacket over it)
    pub fn fit_under(&mut self, body: &WardrobeBody, stack: &WardrobeStack, resolve: bool) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if stack.lift.len() != body.cage.vertices() {
            return Err("the stack is for another cage".into());
        }
        let skin = resolve.then_some(&body.skin);
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        self.lifted = vec![0.0; body.cage.vertices()];
        self.pushed = layers::PushStats::default();
        if stack.field.worn {
            // on the body alone, without the push-out; then raised by each vertex's need over the stack, fitted again with
            // it (its resolve holding a vertex over what is worn only out of the skin: the layers under it hold the ε),
            // and pushed clear of them
            fit::fit(&self.g, b, &body.cage, &body.topo, &body.pos, None, &mut self.out, &mut self.sc);
            // (a hem hanging below the regions it binds to is left by the needs and the push-out, and kept where the
            // fit alone puts it, out of the skin, moved with its triangle: layers::hanging)
            let hang = layers::hanging(&b.binding, &body.topo, &at, &self.out, &body.skin, self.g.regions);
            let need = layers::needs(&stack.field, &b.binding, &body.topo, &at, &self.out, self.g.template.epsilon, &self.tuck_skip, None, &hang);
            if need.iter().any(|&x| x > 0.0) {
                self.lifted = layers::cage_lift(&b.binding, &body.topo, body.cage.vertices(), &need, self.g.template.relax.max(1));
            }
            let over = layers::worn_under(&stack.field, &b.binding, self.g.vertices());
            if layers::lift_reaches(&b.binding, &body.topo, &self.lifted, &hang) {
                // (held before the push-out of the skin, so it holds the hem out of it too)
                let alone = self.out.clone();
                fit::fit_raised(&self.g, b, &body.cage, &body.topo, &body.pos, &self.lifted, None, Some(&over), &mut self.out, &mut self.sc);
                layers::hold_hanging(&b.binding, &body.topo, &at, &self.lifted, &hang, &alone, &mut self.out);
                self.stats = skin.map_or_else(fit::FitStats::default, |s| fit::resolve_raised(&self.g, b, &body.topo, s, Some(&over), &mut self.out, &mut self.sc));
            } else {
                self.stats = fit::fit_raised(&self.g, b, &body.cage, &body.topo, &body.pos, &self.lifted, skin, Some(&over), &mut self.out, &mut self.sc);
            }
            self.pushed = layers::push_out(&stack.field, &b.binding, &body.topo, &at, &mut self.out, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &hang);
            let seam = layers::seam(&b.binding, &body.topo, &b.region);
            self.near.resize(self.g.vertices(), u32::MAX);
            // (the coarse levels' two, near to far (set_level): a body garment's, not a shoe's, a hat's or glasses',
            // which sit by the body's own parts. Adam at scale, item 8b, 14 Dec 2026)
            // (the clearance from below at the editor's and the close level too: 20 Dec 2026, a tee under a hoodie came through
            // it at the chest and the shoulder)
            let mode = CLEARANCE.load(std::sync::atomic::Ordering::Relaxed) & if self.level >= 2 { 3 } else { 1 };
            let clothes = !(self.category == "footwear" || self.category == "eyewear" || self.category.starts_with("headwear"));
            let s = layers::push_out_lines(&body.skin, &stack.below, &mut self.out, &b.region, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &seam, &mut self.near, &hang);
            self.pushed = layers::PushStats { pushed: self.pushed.pushed + s.pushed, most: self.pushed.most.max(s.most) };
            if mode & 2 == 2 && clothes {
                // (the lines at every other vertex, each by its own need: layers' "clearance from below")
                let rest: Vec<bool> = seam.iter().map(|&x| !x).collect();
                let s = layers::push_out_lines_by(&body.skin, &stack.below, &mut self.out, &b.region, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &rest, &mut self.near, &hang, 0);
                self.pushed = layers::PushStats { pushed: self.pushed.pushed + s.pushed, most: self.pushed.most.max(s.most) };
            }
            // (the clearance from below, last: measured from the cloth under it, its own vertices)
            if mode & 1 == 1 && clothes {
                let c = layers::clear_below(&body.skin, &stack.below, &mut self.out, &self.g.tris, &self.tuck, &b.region, layers::PUSH_GAP, &self.tuck_skip);
                self.pushed = layers::PushStats { pushed: self.pushed.pushed + c.pushed, most: self.pushed.most.max(c.most) };
            }
        } else {
            self.stats = fit::fit(&self.g, b, &body.cage, &body.topo, &body.pos, skin, &mut self.out, &mut self.sc);
        }
        Ok(self.out.clone())
    }

    /// The one-time drape (settle.rs; Kobina, 20 Dec 2026: "ahead of time drape. one only"): `pos`, this garment as
    /// fitted over `stack` on `body`, given `room` (m) off what carries it, let fall by `fall` (0 as fitted, 1 all the
    /// way) with a cloth of softness `soft` (0 a canvas, 1 a fine jersey) for `frames` frames, and pushed clear again of
    /// the skin and of what it is worn over. The same numbers give the same cloth, so an outfit keeps the numbers alone
    #[allow(clippy::too_many_arguments)]
    pub fn settle(&mut self, body: &WardrobeBody, stack: &WardrobeStack, pos: &[f32], fall: f32, room: f32, soft: f32, frames: u32) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        let (carried, neck) = settle::carried(&self.openings);
        let mut out = settle::settle(&self.g, &body.skin, &stack.below, pos, &carried, neck, &self.tuck_skip, &settle::Settle { fall, room, soft, frames });
        if stack.field.worn {
            let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
            let hang = layers::hanging(&b.binding, &body.topo, &at, &out, &body.skin, self.g.regions);
            layers::push_out(&stack.field, &b.binding, &body.topo, &at, &mut out, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &hang);
            let seam = layers::seam(&b.binding, &body.topo, &b.region);
            self.near.resize(self.g.vertices(), u32::MAX);
            layers::push_out_lines(&body.skin, &stack.below, &mut out, &b.region, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &seam, &mut self.near, &hang);
            layers::clear_below(&body.skin, &stack.below, &mut out, &self.g.tris, &self.tuck, &b.region, layers::PUSH_GAP, &self.tuck_skip);
        }
        self.out.clear();
        self.out.extend_from_slice(&out);
        Ok(out)
    }

    /// this garment's lining at `pos` on `body`, packed, a bit a triangle: settle::lining
    pub fn lining(&self, body: &WardrobeBody, pos: &[f32], band: f32, loops: &[u32]) -> Result<Vec<u32>, String> {
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        Ok(settle::lining(&self.g, &body.skin, pos, band, loops))
    }

    /// `lining` of the garment at rest, on the reference body it was made on
    pub fn lining_rest(&self, body: &WardrobeBody, band: f32, loops: &[u32]) -> Vec<u32> {
        settle::lining(&self.g, &body.skin, &self.g.rest, band, loops)
    }

    /// this garment's cloth at `pos` let down where `over` (at `over_pos`) covers it, and its triangles covered to `keep`
    /// metres from what shows: settle::sink
    pub fn sink_under(&self, body: &WardrobeBody, pos: &[f32], over: &WardrobeGarment, over_pos: &[f32], keep: f32) -> Result<SunkCloth, String> {
        if pos.len() != self.g.rest.len() || over_pos.len() != over.g.rest.len() {
            return Err("sink_under: positions for other garments".into());
        }
        let (pos, covered) = settle::sink(&self.g, &body.skin, pos, over_pos, &over.g.tris, keep);
        Ok(SunkCloth { pos, covered })
    }

    /// J1's cache: `pos`, this garment's fit_over on this body over the same garments below (kept from an earlier fit),
    /// put on `stack` as fit_over leaves it, without fitting again: the layers above a changed one re-fit over it, and
    /// those below are only put back. The tuck (set_tucked) must be as it was for that fit
    pub fn put_on(&mut self, body: &WardrobeBody, stack: &mut WardrobeStack, pos: &[f32]) -> Result<(), String> {
        if self.bound.is_none() {
            return Err("the garment isn't bound".into());
        }
        if stack.lift.len() != body.cage.vertices() {
            return Err("the stack is for another cage".into());
        }
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        self.out.clear();
        self.out.extend_from_slice(pos);
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        self.stack_on(body, stack, &at);
        Ok(())
    }

    /// the fitted positions (`out`) put on `stack`: their heights, the field and the lines below
    fn stack_on(&mut self, body: &WardrobeBody, stack: &mut WardrobeStack, at: &fit::CageAt) {
        let b = self.bound.as_ref().expect("bound");
        let h = layers::heights(&b.binding, &body.topo, at, &self.out, &self.tuck_skip);
        layers::push(&mut stack.lift, &h);
        stack.field.add(&b.binding, &body.topo, at, &self.out, &self.tuck_skip);
        stack.below.add(&self.out, &self.g.tris, &b.region, &self.tuck);
        stack.worn += 1;
        self.heights = Some(h);
    }

    /// E2 in the street rest: after `repose`, the garment pushed clear of what `stack` holds there (`body` set to the
    /// street rest), and put on it; the poses start from it. The street-rest positions
    pub fn layer_street(&mut self, body: &WardrobeBody, stack: &mut WardrobeStack) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if self.street.len() != self.g.rest.len() {
            return Err("not reposed on this body: repose first".into());
        }
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        let hang = layers::hanging(&b.binding, &body.topo, &at, &self.street, &body.skin, self.g.regions);
        self.pushed = layers::push_out(&stack.field, &b.binding, &body.topo, &at, &mut self.street, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &hang);
        let seam = layers::seam(&b.binding, &body.topo, &b.region);
        self.near.resize(self.g.vertices(), u32::MAX);
        let s = layers::push_out_lines(&body.skin, &stack.below, &mut self.street, &b.region, &self.g.adj, layers::PUSH_GAP, &self.tuck_skip, &seam, &mut self.near, &hang);
        self.pushed = layers::PushStats { pushed: self.pushed.pushed + s.pushed, most: self.pushed.most.max(s.most) };
        stack.field.add(&b.binding, &body.topo, &at, &self.street, &self.tuck_skip);
        stack.below.add(&self.street, &self.g.tris, &b.region, &self.tuck);
        stack.worn += 1;
        Ok(self.street.clone())
    }

    /// what the last push-out (fit_over's or layer_street's) did, as JSON: the vertices it moved, the most (m)
    pub fn pushed(&self) -> String {
        format!("{{\"pushed\":{},\"most\":{}}}", self.pushed.pushed, self.pushed.most)
    }

    /// the cage lift the last `fit_over` used (a float a cage vertex)
    pub fn lifted(&self) -> Vec<f32> {
        self.lifted.clone()
    }

    /// E1: §8's inner and outer cages of the last fit on `body` (`fit_over`'s), cage-topology order: the inner's 3 floats
    /// a cage vertex, then the outer's
    pub fn cages(&self, body: &WardrobeBody) -> Result<Vec<f32>, String> {
        let h = self.heights.as_ref().ok_or("no fit_over yet")?;
        let at = layers::body_cage(&body.cage, &body.topo, &body.pos);
        let (mut i, o) = layers::cages(&at, &body.topo, h, self.g.template.epsilon);
        i.extend_from_slice(&o);
        Ok(i)
    }

    /// the cage vertices the garment covers (1 a covered one), from its binding: the same on every body
    pub fn cover(&self, body: &WardrobeBody) -> Result<Vec<u8>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        Ok(layers::cover(&b.binding, &body.topo, body.cage.vertices()).iter().map(|&c| c as u8).collect())
    }

    /// E3: as a top tucked into a bottom, its triangles inside it (packed, a bit a triangle), hidden: those over skin
    /// the bottom's body hide mask hides (`bottom_covered`, the bottom's `hide` on the same body, its base vertices
    /// packed). `pos` the top on `body` (at import, the band's reference and the garment's rest; the mask, made once
    /// there, serves every body). Not kept: set_tucked
    pub fn tucked_under(&self, body: &WardrobeBody, pos: &[f32], bottom_covered: &[u32]) -> Result<Vec<u32>, String> {
        let b = self.bound.as_ref().ok_or("the top isn't bound")?;
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        Ok(layers::tucked(pos, &self.g.tris, &b.region, &body.skin, &body.skin.sdf.bvh.tris, bottom_covered))
    }

    /// E3: worn tucked, these triangles (tucked_under's) are hidden and left off the stack, so the bottom fits over the
    /// rest; empty, untucked
    pub fn set_tucked(&mut self, hidden: &[u32]) -> Result<(), String> {
        if !hidden.is_empty() && hidden.len() != self.g.tris.len().div_ceil(32) {
            return Err(format!("{} words for {} triangles", hidden.len(), self.g.tris.len()));
        }
        self.tuck = hidden.to_vec();
        self.tuck_skip = layers::hidden_vertices(&self.g.tris, hidden, self.g.vertices());
        Ok(())
    }

    /// the triangles drawn (3 indices each): all but a tucked top's hidden ones
    pub fn drawn(&self) -> Vec<u32> {
        self.g.tris.iter().enumerate().filter(|(t, _)| self.tuck.get(t / 32).is_none_or(|w| w >> (t % 32) & 1 == 0)).flat_map(|(_, tr)| *tr).collect()
    }

    /// C6, the last fit's report as JSON
    pub fn report(&mut self, body: &WardrobeBody) -> Result<String, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        Ok(fit::report::report(&self.g, b, &body.topo, &self.out, &body.skin, self.stats, &mut self.sc).json())
    }

    /// the last fit's strain per triangle, the fit's own (`own`, what the gate reads) or §7.9's as written: the
    /// strain heat-map's data (I2) and the check's pictures
    pub fn strains(&mut self, body: &WardrobeBody, own: bool) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        let mut out = Vec::new();
        if own {
            fit::report::fit_strains(&self.g, b, &body.topo, &self.sc.cage, &self.out, &mut out);
        } else {
            geom::strain::strains(&self.g.rest, &self.out, &self.g.tris, &mut out);
        }
        Ok(out)
    }

    /// the last fit's signed distance per vertex to the skin of its own regions (+∞ beyond reach): the penetration
    /// dots' data (I2)
    pub fn distances(&self, body: &WardrobeBody) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        let mut out = Vec::new();
        fit::report::distances(&self.g, b, &self.out, &body.skin, &mut out);
        Ok(out)
    }

    /// each vertex's region (body::REGIONS) as the binding chose it
    pub fn regions(&self) -> Vec<u8> {
        self.bound.as_ref().map_or_else(Vec::new, |b| b.region.clone())
    }

    /// the smooth surface S at rest (C2), for pictures
    pub fn smooth(&self) -> Vec<f32> {
        self.bound.as_ref().map_or_else(Vec::new, |b| b.smooth.clone())
    }

    /// signed distances per vertex of `pos` (a pose of the garment) to the skin of `body` as last set: `mask` 0 the
    /// vertex's own region and those linked to it (the fit's and the report's), 1 its own region only, 2 every region
    pub fn distances_at(&self, body: &WardrobeBody, pos: &[f32], mask: u32) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        let reach = fit::report::PENETRATION_REACH;
        Ok((0..self.g.vertices())
            .map(|v| {
                let m = match mask {
                    0 => b.mask(v),
                    1 => 1 << b.region[v],
                    _ => u32::MAX,
                };
                body.skin.signed(geom::vec::get(pos, v), reach, m).map_or(f32::INFINITY, |x| x.0)
            })
            .collect())
    }

    /// each vertex of `pos` (a pose of the garment) against `body` as last set (the body in the same pose):
    /// skin::contact's classes, 0 clear, 1 inside its own region's skin, 2 inside a linked region's (1 and 2:
    /// penetration), 3 inside where the body touches itself under the cloth, 4 inside an unlinked region's (3 and 4:
    /// contact); after transfer_skin
    pub fn penetration_at(&self, body: &WardrobeBody, pos: &[f32]) -> Result<Vec<u8>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        let mut out = Vec::new();
        skin::contact::classify(pos, &b.region, &s.near, &body.skin, self.g.template.epsilon, &mut out);
        Ok(out)
    }

    /// the fit's own strain per triangle of `pos` (a pose of the garment) against `body` as last set (the body in the
    /// same pose): what the cloth adds over its cage's own change from the binding's body, as `strains(body, true)`
    /// reads it for the fit (Bespoke Phase 5's check: a tight dress's stride under §14's strain gate)
    pub fn strains_at(&self, body: &WardrobeBody, pos: &[f32]) -> Result<Vec<f32>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        let mut at = fit::CageAt::default();
        at.compute(&body.cage, &body.topo, &body.pos, self.g.template.inflate);
        let mut out = Vec::new();
        fit::report::fit_strains(&self.g, b, &body.topo, &at, pos, &mut out);
        Ok(out)
    }

    /// D1–D3 (§7.6) on the authoring body (`body` set to it, the garment bound on it): the full rig's weights, cut to
    /// 8 and to 4, and reduced to the street's bones. `landmarks`: the authoring body's, as JSON {name: [x, y, z]} (the
    /// sleeves' shoulder rule). What the transfer did, as JSON
    pub fn transfer_skin(&mut self, body: &WardrobeBody, rig: &WardrobeRig, landmarks: &str) -> Result<String, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        let reg = format::registry();
        let spec = reg.category(&self.category).ok_or_else(|| format!("no category {:?}", self.category))?;
        let lm = categories::parse_landmarks(landmarks)?;
        if rig.w.vertices() * 3 != body.pos.len() {
            return Err(format!("rig-weights.bin has {} vertices, the body {}", rig.w.vertices(), body.pos.len() / 3));
        }
        // G2: the side masks (by piece under the crotch) and the waistband (the band over the cloth from its opening)
        let side = match (spec.sides, categories::landmark(&lm, "crotch")) {
            (true, Some(c)) => categories::sides::sides(&self.g.rest, &self.g.tris, c),
            _ => Vec::new(),
        };
        let band = spec.waistband.as_ref().and_then(|w| self.openings.iter().find(|(n, _)| *n == w.opening)).map(|o| o.1.clone()).unwrap_or_default();
        let (limit, region, ls) = categories::sides::limits(spec, &rig.w, &self.g.rest, &self.g.adj, &b.region, &side, &band);
        self.limits = ls;
        let (c, known, near) = skin::copy(&self.g, &b.region, &body.skin, &rig.w, &reg.skin);
        // the repose's weights: the body's own under each vertex, unmasked (the street rest is the body's shape, not a
        // pose of it: ADR-0020), the rigid groups whole
        let mut raw = c.clone();
        skin::rigid(&self.g, &mut raw.m, raw.bones.len());
        let (mut dense, stats) = skin::finish(&self.g, &region, &rig.w, spec, &lm, &reg.skin, c, &known, &limit);
        // Bespoke D6: a hang's weights below the hips its own rule's, in the repose's too (its rest follows the thighs as
        // its poses do, not the skin under each vertex)
        self.hung = 0;
        self.hang_share.clear();
        self.shell_below.clear();
        self.drape = None;
        self.drape_run = None;
        self.drape_fit = None;
        if spec.hang {
            self.hang_share = skin::hang::shares(&self.g.rest, &lm)?;
            self.shell_below = skin::shell::below_waist(&self.g.rest, &lm)?;
            self.hung = skin::hang::apply(&self.g.rest, &rig.w, &lm, &mut dense, self.hang_slit)?;
            self.root_bone = rig.w.bones.iter().position(|b| b == "root").map_or(u16::MAX, |i| i as u16);
            skin::hang::apply(&self.g.rest, &rig.w, &lm, &mut raw, self.hang_slit)?;
        }
        self.toes_locked = if self.toe_stiffness > 0.0 { skin::toe_lock(&mut dense, &rig.w, self.toe_stiffness) } else { 0 };
        let k = reg.skin.influences;
        let (f8, l8) = dense.cut(crate::pose::EDITOR_INFLUENCES);
        let (f4, l4) = dense.cut(k);
        let (s18, l18) = dense.fold(&rig.w, k, false);
        let (s48, l48) = raw.fold(&rig.w, k, true);
        let (r8, lr8) = raw.cut(crate::pose::EDITOR_INFLUENCES);
        self.skin = Some(Rc::new(GarmentSkin { dense, levels: [f8, f4, s18, s48, r8], lost: [l8, l4, l18, l48, lr8], stats, near, correctives: 1 }));
        Ok(self.skin_report())
    }

    /// what the last transfer did (D5's report), as JSON: stage 1's copies, stage 2's unknowns and its solve, the
    /// masks' largest removal, the refills, the rigid groups, and the largest share each level's cut lost
    pub fn skin_report(&self) -> String {
        let Some(s) = &self.skin else { return "null".into() };
        let st = &s.stats;
        format!(
            concat!(
                "{{\"copied\":{},\"inpainted\":{},\"bones\":{},\"cgIterations\":{},\"cgResidual\":{},\"converged\":{},",
                "\"isolated\":{},\"masked\":{},\"refilled\":{},\"rigid\":{},\"lost8\":{},\"lost4\":{},\"lostStreet\":{},\"lostRepose\":{},",
                "\"sides\":{{\"left\":{},\"right\":{},\"moved\":{},\"waistband\":{}}},\"toesLocked\":{},\"hung\":{}}}"
            ),
            st.copied, st.inpainted, st.bones, st.cg_iterations, st.cg_residual, st.converged,
            st.isolated, st.masked, st.refilled, st.rigid, s.lost[0], s.lost[1], s.lost[2], s.lost[3],
            self.limits.left, self.limits.right, self.limits.moved, self.limits.waistband, self.toes_locked, self.hung
        )
    }

    /// a level's weights (0 full at 8, 1 full at 4, 2 street at 4, 3 the repose's): bones (full-rig ids for 0–1,
    /// street ids for 2–3), `influences` a vertex, heaviest first
    pub fn skin_bones(&self, which: u32) -> Vec<u16> {
        self.skin.as_ref().and_then(|s| s.levels.get(which as usize)).map_or_else(Vec::new, |w| w.bone.clone())
    }
    pub fn skin_weights(&self, which: u32) -> Vec<f32> {
        self.skin.as_ref().and_then(|s| s.levels.get(which as usize)).map_or_else(Vec::new, |w| w.w.clone())
    }
    pub fn skin_influences(&self, which: u32) -> u32 {
        self.skin.as_ref().and_then(|s| s.levels.get(which as usize)).map_or(0, |w| w.k as u32)
    }
    /// the transfer's own weights before any cut: the bones that appear (full-rig ids), then a row a vertex
    pub fn skin_dense_bones(&self) -> Vec<u16> {
        self.skin.as_ref().map_or_else(Vec::new, |s| s.dense.bones.clone())
    }
    pub fn skin_dense(&self) -> Vec<f32> {
        self.skin.as_ref().map_or_else(Vec::new, |s| s.dense.m.clone())
    }

    /// the garment fitted to a body (`fitted`, in the body's rest as baked) into the street rest, by the body's own
    /// weights under it (the repose's level, ADR-0020) and the body's own map (Human::street_from_rest, after
    /// bake_street); with the body's correctives (prepare_pose), the garment's own through its binding (§7.7). The
    /// garment in the street rest
    pub fn repose(&mut self, body: &WardrobeBody, human: &crate::Human, fitted: &[f32]) -> Result<Vec<f32>, String> {
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        if fitted.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", fitted.len(), self.g.rest.len()));
        }
        let m = human.street_from_rest();
        if m.len() < 12 * s.levels[3].bone.iter().map(|&b| b as usize + 1).max().unwrap_or(0) {
            return Err("no street bake yet: bake_street first".into());
        }
        skin::blend(fitted, &s.levels[3], &m, &mut self.street);
        let drop = format::registry().corrective_drop_below;
        self.carried = match (human.poser(), self.bound.as_ref()) {
            (Some(p), Some(b)) if s.correctives == 1 => skin::correctives::transfer(&b.binding, &body.cage, &body.topo, &p.shapes, drop),
            (Some(p), Some(b)) if s.correctives == 4 => {
                // ADR-0030's fade: the body's carried across where the garment's weights carry it with the skin, the
                // garment's own by the body's rule where they part (a category's masks)
                let inf = |w: &skin::Weights| crate::pose::Influences { offsets: (0..=w.vertices()).map(|v| (v * w.k) as u32).collect(), bone: w.bone.iter().map(|&b| b as u8).collect(), w: w.w.clone() };
                let (own, body_w) = (inf(&s.levels[0]), inf(&s.levels[4]));
                let carried = skin::correctives::transfer(&b.binding, &body.cage, &body.topo, &p.shapes, 0.0);
                let rule: Vec<_> = p.shapes_of(&self.street, &own, 0.0, false).into_iter().map(|x| skin::correctives::GarmentShape { idx: x.idx, d: x.d }).collect();
                skin::correctives::faded(&carried, &rule, &p.parting(&self.street, &own, &body_w), drop)
            }
            (Some(p), _) if s.correctives == 2 => skin::correctives::transfer_near(&s.near, &body.skin.sdf.bvh.tris, &p.shapes, drop),
            (Some(p), _) => {
                // 0 and 3 (the garment's own, the keys' strength or full)
                let w = &s.levels[0];
                let inf = crate::pose::Influences { offsets: (0..=w.vertices()).map(|v| (v * w.k) as u32).collect(), bone: w.bone.iter().map(|&b| b as u8).collect(), w: w.w.clone() };
                p.shapes_of(&self.street, &inf, drop, s.correctives == 3).into_iter().map(|x| skin::correctives::GarmentShape { idx: x.idx, d: x.d }).collect()
            }
            _ => Vec::new(),
        };
        self.shapes = Rc::new(skin::correctives::merged(&self.carried, &self.own));
        // (a hang's hold off the legs, at the levels posed on the CPU: skin::hold)
        self.hold = if LEG_HOLD.load(std::sync::atomic::Ordering::Relaxed) != 0 && self.level < 2 && !self.hang_share.is_empty() {
            let nb = 3 * human.rig().map_or(0, |r| r.body_n);
            let body_rest = human.street_rest();
            skin::hold::build(fitted, &self.street, &self.hang_share, &body_rest[..nb.min(body_rest.len())], &body.skin)
        } else {
            Default::default()
        };
        // (a hang's folds untangled after its skinning, at the same levels: skin::untangle)
        self.untangle = if UNTANGLE.load(std::sync::atomic::Ordering::Relaxed) != 0 && self.level < 2 && !self.hang_share.is_empty() && self.root_bone != u16::MAX {
            skin::untangle::build(&self.street, &self.g.tris)
        } else {
            Default::default()
        };
        // (a hang's inner face bound to its outer face, at the same levels: skin::shell)
        self.shell = if SHELL.load(std::sync::atomic::Ordering::Relaxed) != 0 && self.level < 2 && !self.hang_share.is_empty() {
            skin::shell::build(&self.street, &self.g.tris, &self.shell_below)
        } else {
            Default::default()
        };
        // (a hang's drape is made from the street rest: on the next drape_step, from this body's)
        self.drape = None;
        self.drape_run = None;
        Ok(self.street.clone())
    }

    /// how `repose` makes the correctives: 1 the body's through the binding's cage anchors (§7.7's formula as written,
    /// the default: ADR-0020), 2 the body's through each vertex's closest skin point, 0 the garment's own by the body's
    /// rule at the keys' strength, 3 at full strength (Poser::shapes_of): the check's comparisons; 4 the body's through
    /// the binding faded to the garment's own by the body's rule where the garment's weights part from the body's at a
    /// key (ADR-0030: a made garment's)
    pub fn set_correctives(&mut self, how: u8) {
        if let Some(s) = self.skin.as_mut() {
            Rc::make_mut(s).correctives = how.min(4);
        }
    }

    /// J2: the garment in the street rest on the current body (repose's), what a skinned mesh's rest is
    pub fn street_rest(&self) -> Vec<f32> {
        self.street.clone()
    }

    /// J2: key `k`'s corrective on the current body (repose's) as a sparse morph target: the cloth vertices it moves, and
    /// their deltas (3 a vertex) in the street rest. Its weight is the body's own key's (Human::pose_keys), mirrored
    pub fn corrective_ids(&self, k: u32) -> Vec<u32> {
        self.shapes.get(k as usize).map_or_else(Vec::new, |s| s.idx.clone())
    }
    pub fn corrective_deltas(&self, k: u32) -> Vec<f32> {
        self.shapes.get(k as usize).map_or_else(Vec::new, |s| s.d.iter().flatten().copied().collect())
    }
    pub fn corrective_count(&self) -> u32 {
        self.shapes.len() as u32
    }

    /// the correctives' sizes on the current body (vertices a key), as JSON
    pub fn corrective_sizes(&self) -> String {
        format!("[{}]", self.shapes.iter().map(|s| s.len().to_string()).collect::<Vec<_>>().join(","))
    }

    /// ADR-0030: the garment's own correctives, a pack's (its level's flagged ones, in cloth vertices) or the tool's:
    /// `keys` each shape's body key (the flag allowed), `counts` its vertices, `ids` and `deltas` (3 a vertex, in the
    /// street rest) one shape after another; a vertex twice in a shape (a pack's render copies) kept once. They replace
    /// any before, are kept across bodies, and repose adds them to the body's carried across
    pub fn set_own_correctives(&mut self, keys: &[u32], counts: &[u32], ids: &[u32], deltas: &[f32]) -> Result<(), String> {
        use skin::correctives::{add, merged, GarmentShape};
        let total: usize = counts.iter().map(|&c| c as usize).sum();
        if keys.len() != counts.len() || ids.len() != total || deltas.len() != 3 * total {
            return Err(format!("own correctives: {} keys, {} counts, {} ids and {} delta floats don't agree", keys.len(), counts.len(), ids.len(), deltas.len()));
        }
        let nc = self.g.rest.len() / 3;
        if ids.iter().any(|&v| v as usize >= nc) {
            return Err("own correctives: a vertex past the cloth".into());
        }
        let mut own: Vec<GarmentShape> = Vec::new();
        let mut at = 0;
        for (&k, &c) in keys.iter().zip(counts) {
            let k = (k & !format::OWN_CORRECTIVE) as usize;
            if own.len() <= k {
                own.resize(k + 1, GarmentShape::default());
            }
            let mut pairs: Vec<(u32, [f32; 3])> = (at..at + c as usize).map(|i| (ids[i], [deltas[3 * i], deltas[3 * i + 1], deltas[3 * i + 2]])).collect();
            pairs.sort_by_key(|p| p.0);
            pairs.dedup_by_key(|p| p.0);
            own[k] = add(&own[k], &GarmentShape { idx: pairs.iter().map(|p| p.0).collect(), d: pairs.iter().map(|p| p.1).collect() });
            at += c as usize;
        }
        // (a hang's own correctives at the levels posed on the CPU limited to skin::hold STEEP, once: skin::hold)
        self.steeped = 0;
        if LEG_HOLD.load(std::sync::atomic::Ordering::Relaxed) != 0 && self.level < 2 && !self.hang_share.is_empty() {
            let (mut d, mut q) = (Vec::new(), Vec::new());
            for sh in own.iter_mut() {
                if let Some((out, _)) = skin::hold::limit(sh, &self.g.rest, &self.g.adj, &mut d, &mut q) {
                    *sh = out;
                    self.steeped += 1;
                }
            }
        }
        self.own = Rc::new(own);
        self.shapes = Rc::new(merged(&self.carried, &self.own));
        Ok(())
    }

    /// Bespoke D6 (ADR-0034): a hang's own correctives smoothed over about `radius` of the cloth (m), each key's moves
    /// by drape_fit's Jacobi passes, the cloth at the support (a hang share under a half) kept as it is and moves under
    /// `floor` (m) dropped. Many poses' pushes into one key are crumpled cloth at each pose between them; the push that
    /// follows clears what the smoothing leaves inside. Returns the passes
    pub fn own_smooth(&mut self, radius: f32, floor: f32) -> u32 {
        use skin::correctives::{merged, GarmentShape};
        let n = self.g.rest.len() / 3;
        let passes = if radius > 0.0 { fit::refit::passes_for(&self.g, radius) } else { 0 };
        let held: Vec<bool> = (0..n).map(|v| self.hang_share.get(v).map_or(true, |&u| u < 0.5)).collect();
        let (mut d, mut next) = (vec![0.0f32; 3 * n], vec![0.0f32; 3 * n]);
        for sh in Rc::make_mut(&mut self.own).iter_mut() {
            if sh.idx.is_empty() {
                continue;
            }
            d.fill(0.0);
            for (i, &v) in sh.idx.iter().enumerate() {
                d[3 * v as usize..3 * v as usize + 3].copy_from_slice(&sh.d[i]);
            }
            for _ in 0..passes {
                for v in 0..n {
                    let nb = self.g.adj.neighbours(v);
                    if held[v] || nb.is_empty() {
                        next[3 * v..3 * v + 3].copy_from_slice(&d[3 * v..3 * v + 3]);
                        continue;
                    }
                    for c in 0..3 {
                        let mean = nb.iter().map(|&u| d[3 * u as usize + c]).sum::<f32>() / nb.len() as f32;
                        next[3 * v + c] = 0.5 * d[3 * v + c] + 0.5 * mean;
                    }
                }
                d.copy_from_slice(&next);
            }
            let mut out = GarmentShape::default();
            for v in 0..n {
                let o = &d[3 * v..3 * v + 3];
                if o.iter().map(|x| x * x).sum::<f32>() > floor * floor {
                    out.idx.push(v as u32);
                    out.d.push([o[0], o[1], o[2]]);
                }
            }
            *sh = out;
        }
        self.shapes = Rc::new(merged(&self.carried, &self.own));
        passes
    }

    /// ADR-0030: the garment's own correctives (one a body key; set_own_correctives' or own_push's), as sparse shapes
    pub fn own_corrective_count(&self) -> u32 {
        self.own.len() as u32
    }
    pub fn own_corrective_ids(&self, k: u32) -> Vec<u32> {
        self.own.get(k as usize).map_or_else(Vec::new, |s| s.idx.clone())
    }
    pub fn own_corrective_deltas(&self, k: u32) -> Vec<f32> {
        self.own.get(k as usize).map_or_else(Vec::new, |s| s.d.iter().flatten().copied().collect())
    }

    /// ADR-0030, at tool time: the garment pushed off the body in the pose `body` and `human` were last given (a key's
    /// pose, wardrobe_key_turns', or any other the tool samples), on the reposed garment. Posed as the check poses it
    /// (the full rig, `which` 0 at 8 influences or 1 at 4, with its correctives), each vertex the check calls inside
    /// (contact::classify's OWN or LINKED_CLEAR) is moved out along its skin's normal to `margin` (m) over it; each move
    /// spreads to the cloth around within `reach`, or three times its own length when that is more (m along its edges,
    /// fading as (1 - d/reach)², the largest that reaches a vertex kept) and is carried back to the street rest by the
    /// inverse of the vertex's blended turn. The move is shared among the keys the pose drives, a_k / Σ a² of it to key
    /// k's own corrective (the least change that gives the whole move at this pose, Σ a_k δ_k = δ); a pose that drives
    /// none is left. A hang (Bespoke D6, ADR-0034) passes `lift` (m, 0 for every other garment): cloth inside a limb's
    /// side or underside (its skin's normal under LIFT_NORMAL_Y up) is lifted straight up over it instead, when that
    /// clears it within `lift` and within LIFT_PER_MOVE times the move out along the normal: a calf raised behind lifts
    /// the hem over it, where moved out sideways the hem wrapped the ankle and the foot came through the cloth. Returns
    /// how many vertices it found inside
    pub fn own_push(&mut self, body: &WardrobeBody, human: &crate::Human, which: u32, margin: f32, reach: f32, lift: f32) -> Result<u32, String> {
        const OWN_REACH_PER_MOVE: f32 = 3.0;
        const LIFT_NORMAL_Y: f32 = 0.5;
        const LIFT_PER_MOVE: f32 = 4.0;
        const LIFT_STEP: f32 = 0.004;
        const LIFT_BAND: f32 = 0.06;
        use geom::vec::*;
        use skin::contact;
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if self.street.len() != self.g.rest.len() {
            return Err("not reposed on this body: repose first".into());
        }
        if which > 1 {
            return Err(format!("own_push: no full-rig level {which}"));
        }
        let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
        let a2: f32 = p.active.iter().map(|a| a * a).sum();
        if a2 == 0.0 {
            return Ok(0);
        }
        let mut mats = Vec::new();
        p.bone_matrices(&mut mats);
        skin::correctives::apply(&self.street, &self.shapes, &p.active, &mut self.work);
        let w = &s.levels[which as usize];
        let mut pos = Vec::new();
        skin::blend(&self.work, w, &mats, &mut pos);
        let mut cls = Vec::new();
        contact::classify(&pos, &b.region, &s.near, &body.skin, self.g.template.epsilon, &mut cls);
        let n = pos.len() / 3;
        // (the lift only within LIFT_BAND of the hem, the cloth's lowest at the rest)
        let hem_y = if lift > 0.0 { (0..n).map(|v| self.g.rest[3 * v + 1]).fold(f32::INFINITY, f32::min) } else { f32::NEG_INFINITY };
        // the moves where the cloth is inside, then spread along the edges: (move, distance from its source)
        let mut src: Vec<Option<([f32; 3], f32)>> = vec![None; n];
        let mut inside = 0u32;
        for v in 0..n {
            if cls[v] != contact::OWN && cls[v] != contact::LINKED_CLEAR {
                continue;
            }
            let pv = get(&pos, v);
            let Some((d, q)) = body.skin.signed(pv, fit::report::PENETRATION_REACH, fit::bind::LINKED[b.region[v] as usize]) else { continue };
            if d >= margin {
                continue;
            }
            let nrm = normalize(body.skin.sdf.pseudo_normal(&q));
            let out = scale(nrm, margin - d);
            let mut mv = out;
            if lift > 0.0 && nrm[1] < LIFT_NORMAL_Y && self.g.rest[3 * v + 1] < hem_y + LIFT_BAND {
                let mask = fit::bind::LINKED[b.region[v] as usize];
                let most = lift.min(LIFT_PER_MOVE * (margin - d));
                let mut up = LIFT_STEP;
                while up <= most {
                    let clear = body.skin.signed([pv[0], pv[1] + up, pv[2]], 2.0 * lift, mask).is_none_or(|(du, _)| du >= margin);
                    if clear {
                        mv = [0.0, up, 0.0];
                        break;
                    }
                    up += LIFT_STEP;
                }
            }
            src[v] = Some((mv, 0.0));
            inside += 1;
        }
        if inside == 0 {
            return Ok(0);
        }
        // (a move's reach at least OWN_REACH_PER_MOVE times its length: at the vest's armhole foot under a raised arm a
        // rim vertex went 2–3 cm out, and faded over 4 cm it stood as a spike)
        // (a lift spreads over `reach` alone, along the hem: it is a tent over the limb, not a step to soften)
        let reach_of = |m: &[f32; 3]| if m[0] == 0.0 && m[2] == 0.0 && m[1] > 0.0 && lift > 0.0 { reach } else { reach.max(OWN_REACH_PER_MOVE * len(*m)) };
        let fade = |m: &[f32; 3], d: f32| len(*m) * (1.0 - d / reach_of(m)).max(0.0).powi(2);
        for _ in 0..256 {
            let mut changed = false;
            for v in 0..n {
                let pv = get(&pos, v);
                let mut cur = src[v].map_or(0.0, |(m, d)| fade(&m, d));
                for &u in self.g.adj.neighbours(v) {
                    let Some((m, du)) = src[u as usize] else { continue };
                    let dd = du + len(sub(get(&pos, u as usize), pv));
                    let f = fade(&m, dd);
                    if dd < reach_of(&m) && f > cur + 1e-7 {
                        src[v] = Some((m, dd));
                        cur = f;
                        changed = true;
                    }
                }
            }
            if !changed {
                break;
            }
        }
        // carried back to the street rest by the vertex's blended turn (the full rig's matrices, its weights at `which`)
        let mut sh = skin::correctives::GarmentShape::default();
        for (v, x) in src.iter().enumerate() {
            let Some((m, d)) = *x else { continue };
            let f = (1.0 - d / reach_of(&m)).max(0.0).powi(2);
            if f * len(m) < 1e-4 {
                continue;
            }
            let mut t = [0.0f32; 9];
            for i in v * w.k..v * w.k + w.k {
                let (bone, wt) = (w.bone[i] as usize, w.w[i]);
                if wt == 0.0 {
                    continue;
                }
                let r = &mats[12 * bone..12 * bone + 12];
                for (j, e) in [0, 1, 2, 4, 5, 6, 8, 9, 10].iter().enumerate() {
                    t[j] += wt * r[*e];
                }
            }
            let Some(inv) = crate::pose::inv3(&t) else { continue };
            sh.idx.push(v as u32);
            sh.d.push(crate::pose::app(&inv, scale(m, f)));
        }
        let own = Rc::make_mut(&mut self.own);
        if own.len() < p.active.len() {
            own.resize(p.active.len(), Default::default());
        }
        for (k, &a) in p.active.iter().enumerate() {
            if a == 0.0 {
                continue;
            }
            let f = a / a2;
            let part = skin::correctives::GarmentShape { idx: sh.idx.clone(), d: sh.d.iter().map(|&d| scale(d, f)).collect() };
            own[k] = skin::correctives::add(&own[k], &part);
        }
        self.shapes = Rc::new(skin::correctives::merged(&self.carried, &self.own));
        Ok(inside)
    }

    /// Bespoke D6 (ADR-0034), at tool time: one step of a hang's drape, in the pose `body` and `human` were last given,
    /// on the reposed garment skinned as the check poses it (`which` 0 or 1, with its correctives). `first` begins the
    /// run at the skinned cloth (the rest's, at the start of a sweep); otherwise the run is carried to it (drape.rs
    /// Drape::step: the cloth rides the skinning) and `frames` frames solved against the posed body. Its support (the
    /// vertices the hang's rule leaves the body's weights) is pinned where the skinning puts it
    pub fn drape_step(&mut self, body: &WardrobeBody, human: &crate::Human, which: u32, first: bool, frames: u32) -> Result<(), String> {
        use geom::vec::*;
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        if self.hang_share.is_empty() {
            return Err("drape_step: not a hang".into());
        }
        if self.street.len() != self.g.rest.len() {
            return Err("not reposed on this body: repose first".into());
        }
        if which > 1 {
            return Err(format!("drape_step: no full-rig level {which}"));
        }
        let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
        if self.drape.is_none() {
            // pinned: the support; each vertex's height over the body at rest, its anchors' heights blended
            let k = b.binding.anchors;
            let height: Vec<f32> = (0..self.g.vertices()).map(|v| (v * k..v * k + k).map(|j| b.binding.anchor_weight[j] * b.binding.local_offset[3 * j + 2]).sum::<f32>().max(0.0)).collect();
            let pinned = self.hang_share.iter().map(|&u| u < 0.5).collect();
            self.drape = Some(drape::Drape::new(&self.street, &self.g.tris, &self.g.adj, pinned, &height));
        }
        let mut mats = Vec::new();
        p.bone_matrices(&mut mats);
        skin::correctives::apply(&self.street, &self.shapes, &p.active, &mut self.work);
        let mut pos = Vec::new();
        skin::blend(&self.work, &s.levels[which as usize], &mats, &mut pos);
        let d = self.drape.as_ref().unwrap();
        if first || self.drape_run.as_ref().map_or(true, |r| r.x.len() != pos.len()) {
            self.drape_run = Some(d.begin(&pos));
        }
        let skin_ = &body.skin;
        let near = |_: usize, q: V3| {
            let (_, nr) = skin_.signed(q, drape::REACH, u32::MAX)?;
            Some((nr.point, normalize(skin_.sdf.pseudo_normal(&nr))))
        };
        d.step(self.drape_run.as_mut().unwrap(), &pos, near, frames);
        Ok(())
    }

    /// the run under way (the check's and the look's): the skinned cloth it was last carried with, then the draped
    pub fn drape_preview(&self) -> Vec<f32> {
        self.drape_run.as_ref().map_or_else(Vec::new, |r| [r.guide.clone(), r.x.clone()].concat())
    }

    /// the run's drape recorded for the fit, in the pose the last drape_step was in: the drape less the skinned cloth,
    /// carried back to the street rest by each vertex's inverse blended turn, with the activations of the keys the pose
    /// drives. Returns how many vertices the drape moved more than a millimetre
    pub fn drape_record(&mut self, human: &crate::Human, which: u32) -> Result<u32, String> {
        use geom::vec::*;
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        let run = self.drape_run.as_ref().ok_or("drape_record: no drape under way")?;
        let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
        let w = &s.levels[which.min(1) as usize];
        let n = run.x.len() / 3;
        let k = p.active.len();
        let fit = self.drape_fit.get_or_insert_with(|| DrapeFit { k, poses: 0, ata: vec![0.0; k * k], atd: vec![0.0; k * 3 * n] });
        if fit.k != k || fit.atd.len() != k * 3 * n {
            return Err("drape_record: the keys or the cloth changed since the last record".into());
        }
        let mut mats = Vec::new();
        p.bone_matrices(&mut mats);
        let act: Vec<usize> = (0..k).filter(|&i| p.active[i] != 0.0).collect();
        for &i in &act {
            for &j in &act {
                fit.ata[i * k + j] += (p.active[i] * p.active[j]) as f64;
            }
        }
        fit.poses += 1;
        let mut moved = 0;
        for v in 0..n {
            let m = sub(get(&run.x, v), get(&run.guide, v));
            if len(m) < 1e-4 {
                continue;
            }
            if len(m) > 1e-3 {
                moved += 1;
            }
            let mut t = [0.0f32; 9];
            for i in v * w.k..v * w.k + w.k {
                let (bone, wt) = (w.bone[i] as usize, w.w[i]);
                if wt == 0.0 {
                    continue;
                }
                let r = &mats[12 * bone..12 * bone + 12];
                for (j, e) in [0, 1, 2, 4, 5, 6, 8, 9, 10].iter().enumerate() {
                    t[j] += wt * r[*e];
                }
            }
            let Some(inv) = crate::pose::inv3(&t) else { continue };
            let d = crate::pose::app(&inv, m);
            for &i in &act {
                for c in 0..3 {
                    fit.atd[i * 3 * n + 3 * v + c] += (p.active[i] * d[c]) as f64;
                }
            }
        }
        Ok(moved)
    }

    /// the keys' own correctives that best give every recorded drape: for each vertex, the shapes S minimising
    /// Σ_poses |Σ_k a_k S_k − D|² + ridge Σ_k |S_k|² (the poses' activations the same for every vertex, so one solve),
    /// added to the garment's own and the record cleared. Returns how many keys were given a shape
    pub fn drape_fit(&mut self, ridge: f32, smooth: f32) -> Result<u32, String> {
        let Some(fit) = self.drape_fit.take() else { return Ok(0) };
        let (k, n) = (fit.k, fit.atd.len() / (3 * fit.k.max(1)));
        // the keys some pose drove, and their normal equations, solved by Cholesky
        let keys: Vec<usize> = (0..k).filter(|&i| fit.ata[i * k + i] > 0.0).collect();
        let m = keys.len();
        if m == 0 {
            return Ok(0);
        }
        let mut g = vec![0.0f64; m * m];
        for (a, &i) in keys.iter().enumerate() {
            for (b, &j) in keys.iter().enumerate() {
                g[a * m + b] = fit.ata[i * k + j] + if a == b { ridge as f64 } else { 0.0 };
            }
        }
        let mut l = vec![0.0f64; m * m];
        for i in 0..m {
            for j in 0..=i {
                let mut sum = g[i * m + j];
                for q in 0..j {
                    sum -= l[i * m + q] * l[j * m + q];
                }
                if i == j {
                    if sum <= 0.0 {
                        return Err("drape_fit: the poses' activations aren't positive definite (raise the ridge)".into());
                    }
                    l[i * m + i] = sum.sqrt();
                } else {
                    l[i * m + j] = sum / l[j * m + j];
                }
            }
        }
        let solve = |rhs: &mut [f64]| {
            for i in 0..m {
                let mut s = rhs[i];
                for q in 0..i {
                    s -= l[i * m + q] * rhs[q];
                }
                rhs[i] = s / l[i * m + i];
            }
            for i in (0..m).rev() {
                let mut s = rhs[i];
                for q in i + 1..m {
                    s -= l[q * m + i] * rhs[q];
                }
                rhs[i] = s / l[i * m + i];
            }
        };
        // each key's shape over the whole cloth, solved vertex by vertex
        let mut dense = vec![0.0f32; m * 3 * n];
        let mut rhs = vec![0.0f64; m];
        for v in 0..n {
            for c in 0..3 {
                for (a, &i) in keys.iter().enumerate() {
                    rhs[a] = fit.atd[i * 3 * n + 3 * v + c];
                }
                if rhs.iter().all(|&x| x == 0.0) {
                    continue;
                }
                solve(&mut rhs);
                for a in 0..m {
                    dense[a * 3 * n + 3 * v + c] = rhs[a] as f32;
                }
            }
        }
        // smoothed over about `smooth` of the cloth (m): one drape's folds are its own pose's, and a key's share of
        // several poses' folds is crumpled cloth at every pose between them; the cloth held at the support keeps none
        let passes = if smooth > 0.0 { fit::refit::passes_for(&self.g, smooth) } else { 0 };
        let held: Vec<bool> = (0..n).map(|v| self.hang_share.get(v).map_or(true, |&u| u < 0.5)).collect();
        let mut next = vec![0.0f32; 3 * n];
        for a in 0..m {
            let d = &mut dense[a * 3 * n..(a + 1) * 3 * n];
            for v in 0..n {
                if held[v] {
                    d[3 * v..3 * v + 3].copy_from_slice(&[0.0; 3]);
                }
            }
            for _ in 0..passes {
                for v in 0..n {
                    let nb = self.g.adj.neighbours(v);
                    if held[v] || nb.is_empty() {
                        next[3 * v..3 * v + 3].copy_from_slice(&d[3 * v..3 * v + 3]);
                        continue;
                    }
                    for c in 0..3 {
                        let mean = nb.iter().map(|&u| d[3 * u as usize + c]).sum::<f32>() / nb.len() as f32;
                        next[3 * v + c] = 0.5 * d[3 * v + c] + 0.5 * mean;
                    }
                }
                d.copy_from_slice(&next);
            }
        }
        let mut shapes = vec![skin::correctives::GarmentShape::default(); m];
        for (a, sh) in shapes.iter_mut().enumerate() {
            for v in 0..n {
                let o = &dense[a * 3 * n + 3 * v..a * 3 * n + 3 * v + 3];
                if o.iter().map(|x| x * x).sum::<f32>() > 1e-10 {
                    sh.idx.push(v as u32);
                    sh.d.push([o[0], o[1], o[2]]);
                }
            }
        }
        let own = Rc::make_mut(&mut self.own);
        if own.len() < k {
            own.resize(k, Default::default());
        }
        for (a, &i) in keys.iter().enumerate() {
            own[i] = skin::correctives::add(&own[i], &shapes[a]);
        }
        self.shapes = Rc::new(skin::correctives::merged(&self.carried, &self.own));
        self.drape_run = None;
        Ok(m as u32)
    }

    /// H4–H5 (ADR-0024): this level as HGLD v1 bytes, from its binding (`bind`, quantised), its skin (`transfer_skin`),
    /// its correctives (`repose` on the authoring body) and what the importer measured on it. The render vertices split
    /// the cloth's at UV seams: `split` is each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the
    /// render triangles. A render vertex takes its cloth vertex's position, normal, binding, skin and group, so the
    /// vertices at one rest position are one cloth vertex again when the level is read (the fit runs on the cloth).
    /// `which` the skin's level (0 the full rig at 8, 1 at 4, 2 the street's 18 at 4; the correctives go with 0 and 1),
    /// `level` the garment level's index, `cages` the inner then the outer cage (`cages`), `hide` the body hide mask at
    /// the matching body level over `body_triangles`, `rigid_groups` the manifest's count
    #[allow(clippy::too_many_arguments)]
    pub fn lod(&self, body: &WardrobeBody, level: u8, which: u32, split: &[u32], uvs: &[f32], indices: &[u32], cages: &[f32], hide: &[u32], body_triangles: u32, rigid_groups: u16) -> Result<Vec<u8>, String> {
        let b = self.bound.as_ref().ok_or("the garment isn't bound")?;
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        let nc = self.g.rest.len() / 3;
        let n = split.len();
        if uvs.len() != 2 * n {
            return Err(format!("lod: {} UV floats for {n} render vertices", uvs.len()));
        }
        if split.iter().any(|&c| c as usize >= nc) || indices.iter().any(|&v| v as usize >= n) || !indices.len().is_multiple_of(3) {
            return Err("lod: a render vertex past the cloth, or an index past the render vertices".into());
        }
        if which > 2 {
            return Err(format!("lod: no skin level {which}"));
        }
        if !cages.len().is_multiple_of(6) || hide.len() != (body_triangles as usize).div_ceil(32) {
            return Err("lod: the cages or the hide mask are not their sizes".into());
        }
        if self.g.group.iter().any(|&gid| gid as u16 > rigid_groups) {
            return Err("lod: a vertex in a rigid group past the manifest's".into());
        }
        // the cloth's normals, area-weighted
        let mut nrm = vec![[0f32; 3]; nc];
        for t in &self.g.tris {
            let (a, bb, c) = (geom::vec::get(&self.g.rest, t[0] as usize), geom::vec::get(&self.g.rest, t[1] as usize), geom::vec::get(&self.g.rest, t[2] as usize));
            let f = geom::vec::cross(geom::vec::sub(bb, a), geom::vec::sub(c, a));
            for &v in t {
                nrm[v as usize] = geom::vec::add(nrm[v as usize], f);
            }
        }
        let k = b.binding.anchors;
        let (os, ds) = format::binding_scales(&b.binding);
        let (cage_tri, bary, off, aw, det) = format::quantise_binding(&b.binding, os, ds);
        let w = &s.levels[which as usize];
        let mut l = format::Lod {
            level,
            anchors: k as u8,
            influences: w.k as u8,
            skeleton: if which == 2 { 1 } else { 0 },
            cage_triangles: body.cage.tris.len() as u32,
            body_triangles,
            rigid_groups,
            offset_scale: os,
            detail_scale: ds,
            body_check: body.cage.base_check,
            flags: 0,
            uvs: uvs.to_vec(),
            indices: indices.to_vec(),
            inner_cage: cages[..cages.len() / 2].to_vec(),
            outer_cage: cages[cages.len() / 2..].to_vec(),
            body_hide_mask: hide.to_vec(),
            ..Default::default()
        };
        for &c in split {
            let c = c as usize;
            l.positions.extend_from_slice(&self.g.rest[3 * c..3 * c + 3]);
            l.normals.extend_from_slice(&geom::vec::normalize(nrm[c]));
            l.cage_tri.extend_from_slice(&cage_tri[k * c..k * c + k]);
            l.bary.extend_from_slice(&bary[2 * k * c..2 * k * c + 2 * k]);
            l.local_offset.extend_from_slice(&off[3 * k * c..3 * k * c + 3 * k]);
            l.anchor_weight.extend_from_slice(&aw[k * c..k * c + k]);
            l.detail.extend_from_slice(&det[3 * c..3 * c + 3]);
            l.bone_index.extend_from_slice(&w.bone[w.k * c..w.k * c + w.k]);
            l.bone_weight.extend_from_slice(&w.w[w.k * c..w.k * c + w.k]);
            l.rigid_group.push(self.g.group[c]);
        }
        if which < 2 {
            let mut copies: Vec<Vec<u32>> = vec![Vec::new(); nc];
            for (r, &c) in split.iter().enumerate() {
                copies[c as usize].push(r as u32);
            }
            for (id, sh) in self.shapes.iter().enumerate() {
                let mut c = format::Corrective { body_corrective_id: id as u32, ..Default::default() };
                for (&v, d) in sh.idx.iter().zip(&sh.d) {
                    for &r in &copies[v as usize] {
                        c.vertex_ids.push(r);
                        c.deltas.extend_from_slice(d);
                    }
                }
                if !c.vertex_ids.is_empty() {
                    l.correctives.push(c);
                }
            }
            // the garment's own as well, flagged (a runtime that carries the body's across again adds these: ADR-0030)
            for (id, sh) in self.own.iter().enumerate() {
                let mut c = format::Corrective { body_corrective_id: id as u32 | format::OWN_CORRECTIVE, ..Default::default() };
                for (&v, d) in sh.idx.iter().zip(&sh.d) {
                    for &r in &copies[v as usize] {
                        c.vertex_ids.push(r);
                        c.deltas.extend_from_slice(d);
                    }
                }
                if !c.vertex_ids.is_empty() {
                    l.correctives.push(c);
                }
            }
        }
        Ok(l.write())
    }

    /// F1–F2 (§7.8, ADR-0021): the body's skin this garment hides, made on `body` as last set with the garment at
    /// `pos` (at import: its band's reference body and the garment's rest, W7; the check also makes it on other bodies
    /// to compare). `loops`: its opening loops' vertices one loop after another, `lengths` each loop's count. The base
    /// vertices covered, packed (32 a word, the lowest bit first); hide_triangles and hide_report after
    pub fn hide(&mut self, body: &WardrobeBody, pos: &[f32], loops: &[u32], lengths: &[u32]) -> Result<Vec<u32>, String> {
        self.hide_tuned(body, pos, loops, lengths, 0.0, hide::SLIT_DEG)
    }

    /// J6: `hide` for the street's packed people (ADR-0026), seen from metres off and walking, not up close in the
    /// editor: the cloth met `extra` farther than the template's hideDistance, and the slit's views within `slit_deg`
    /// of the skin's normal (the editor's 80°: skin within 5.7 gaps of an opening drawn). Skin left drawn under cloth
    /// shows through it as the street's people walk without correctives; skin hidden by a slit shows the cloth's
    /// inside, a shadow at the street's distances
    pub fn hide_tuned(&mut self, body: &WardrobeBody, pos: &[f32], loops: &[u32], lengths: &[u32], extra: f32, slit_deg: f32) -> Result<Vec<u32>, String> {
        if !(0.0..=0.2).contains(&extra) || !(0.0..=89.0).contains(&slit_deg) {
            return Err(format!("hide: extra {extra} m and a slit of {slit_deg}° are out of range"));
        }
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        let reg = format::registry();
        let spec = reg.category(&self.category).ok_or_else(|| format!("no category {:?}", self.category))?;
        let mut ls = Vec::with_capacity(lengths.len());
        let mut at = 0usize;
        for &k in lengths {
            let l = loops.get(at..at + k as usize).ok_or("hide: the loops are shorter than their lengths")?;
            if l.iter().any(|&v| v as usize >= self.g.vertices()) {
                return Err("hide: a loop vertex past the garment's".into());
            }
            ls.push(l.to_vec());
            at += k as usize;
        }
        let mut regions = 0u32;
        for r in &spec.hide_regions {
            regions |= 1 << body::region_index(r).ok_or_else(|| format!("hide: no region {r:?}"))?;
        }
        let margin = if spec.hide_margin > 0.0 { spec.hide_margin } else { reg.hide_opening_margin };
        let p = hide::HideParams { rays: reg.hide_rays, cone_deg: reg.hide_cone_deg, d_max: self.g.template.hide_distance + extra, loop_margin: reg.hide_opening_margin, margin, regions, slit_deg };
        let bvh = geom::bvh::Bvh::new(pos, &self.g.tris);
        let tris = &body.skin.sdf.bvh.tris;
        let b = hide::Body { pos: &body.pos, tris, region: &body.skin.region, bvh: &body.skin.sdf.bvh };
        let (c, st) = hide::coverage(&b, &hide::Cloth { pos, bvh: &bvh, loops: &ls }, &p);
        let covered = hide::pack(&c);
        let flat: Vec<u32> = tris.iter().flatten().copied().collect();
        let mut t = hide::triangle_mask(&flat, Some, &covered);
        // a triangle of a region the category doesn't hide stays, whatever its corners
        for (i, &r) in body.skin.region.iter().enumerate() {
            if regions >> r & 1 == 0 {
                t[i / 32] &= !(1 << (i % 32));
            }
        }
        self.hidden = Some((covered.clone(), t, st));
        Ok(covered)
    }

    /// the base triangles the last `hide` hides, packed (HGLD's bodyHideMask at the editor level)
    pub fn hide_triangles(&self) -> Vec<u32> {
        self.hidden.as_ref().map_or_else(Vec::new, |h| h.1.clone())
    }

    /// what the last `hide` did, as JSON
    pub fn hide_report(&self) -> String {
        let Some((_, _, s)) = &self.hidden else { return "null".into() };
        format!(
            "{{\"hideable\":{},\"hit\":{},\"poke\":{},\"tested\":{},\"seen\":{},\"slit\":{},\"margin\":{},\"covered\":{},\"triangles\":{}}}",
            s.hideable, s.hit, s.poke, s.tested, s.seen, s.slit, s.margin, s.covered, s.triangles
        )
    }

    /// G1–G2: the opening loops by name, as JSON [{"name": ..., "loop": [vertex ids]}, ...] (the manifest's, or what
    /// `wardrobe_openings` matched); the waistband's band is taken from its opening
    pub fn set_openings(&mut self, json: &str) -> Result<(), String> {
        let j = crate::json::parse(json).map_err(|e| format!("openings: {} at {}", e.what, e.at))?;
        let mut out = Vec::new();
        for o in j.arr().ok_or("openings: not a list")? {
            let name = o.get("name").and_then(crate::json::Json::str).ok_or("openings: a name")?.to_string();
            let lp: Vec<u32> = o.get("loop").and_then(crate::json::Json::arr).unwrap_or(&[]).iter().filter_map(|x| x.num().map(|x| x as u32)).collect();
            if lp.iter().any(|&v| v as usize >= self.g.vertices()) {
                return Err(format!("openings: {name}'s loop is past the garment's vertices"));
            }
            out.push((name, lp));
        }
        self.openings = out;
        Ok(())
    }

    /// G3: the reposed shoe bent at the balls for its pitches (categories::footwear::break_ball): the street rest the
    /// heel pose wants. `landmarks` the street rest's (JSON), `side` each vertex's (wardrobe_sides), `pitch` the left's
    /// and the right's (wardrobe_footwear's). The bent street rest
    pub fn break_ball(&mut self, landmarks: &str, side: &[i8], pitch: &[f32]) -> Result<Vec<f32>, String> {
        if self.street.len() != self.g.rest.len() {
            return Err("not reposed on this body: repose first".into());
        }
        if side.len() * 3 != self.street.len() || pitch.len() != 2 {
            return Err("break_ball: a side a vertex and two pitches".into());
        }
        let lm = categories::parse_landmarks(landmarks)?;
        categories::footwear::break_ball(&mut self.street, side, &lm, [pitch[0], pitch[1]])?;
        Ok(self.street.clone())
    }

    /// G3: the rigid groups the push-out leaves where the binding puts them (the category's `anchored`: a shoe's sole
    /// and heel blocks), the cloth within fit::HOLD of them spared the push in part; the others not
    pub fn set_anchored(&mut self, groups: &[u8]) {
        Rc::make_mut(&mut self.g).set_anchored(groups);
    }

    /// Bespoke D6: a hang's slit for the next transfer_skin (`at` 0 none, 1 left, 2 right, 3 front, 4 back; `top` its
    /// top's height on the reference)
    pub fn set_hang_slit(&mut self, at: u8, top: f32) {
        self.hang_slit = skin::hang::Slit { at, top };
    }

    /// the two-scale detail's strength for the next bind (§7.3, the fit template's `detail`): a street level made by
    /// Kobina's remesh (tools/human/wardrobe/remesh_levels.mjs; Adam at scale, items 3 and 4, 14 Dec 2026) is bound
    /// at 0, its cloth itself to the cage. The detail is the cloth's folds over its smoothed self, and a level of a few
    /// hundred triangles has no folds: smoothed at the close level's ten steps its broad triangles shrank by 4 cm at
    /// the median and up to 18 at the far level (the levels cut before the remesh: 9 and 27), and that gap, turned
    /// with the fitted surface's frames on another body, threw a point of a zip jacket's back hem 16 cm out
    pub fn set_detail(&mut self, k: f32) {
        Rc::make_mut(&mut self.g).template.detail = k;
    }

    /// the garment level this is (the fitter's, as it makes it ready: 0 the editor's .. 4 far). The stack's fit over the
    /// coarse levels (CLEARANCE) runs from the near level down: the editor and close levels' cloth is fine enough for
    /// the push-outs alone, and at the editor's the two would cost an outfit of four 126 ms, not 38
    pub fn set_level(&mut self, level: u8) {
        self.level = level;
    }

    /// G3: a shoe's toe stiffness for the next transfer_skin (0 free, 1 locked: the toe bones' weight moved onto the foot)
    pub fn set_toe_stiffness(&mut self, k: f32) {
        self.toe_stiffness = k.clamp(0.0, 1.0);
    }

    /// G3–G5: a rigid group's shape on the body the next fit is for: `kind` 0 as authored, 1 scaled by `s` about its
    /// centroid, 2 scaled by `s` along the unit axis (x, y, z) only
    pub fn set_shape(&mut self, group: u8, kind: u8, x: f32, y: f32, z: f32, s: f32) -> Result<(), String> {
        if self.g.shape.get(group as usize).is_none() {
            return Err(format!("no rigid group {group}"));
        }
        let shape = match kind {
            0 => fit::rigid::Shape::Rest,
            1 => fit::rigid::Shape::Uniform(s),
            2 => fit::rigid::Shape::Axis { axis: geom::vec::normalize([x, y, z]), scale: s },
            _ => return Err(format!("no shape kind {kind}")),
        };
        self.put_shape(group, shape);
        Ok(())
    }

    /// G3: the sole (rigid group `group`, on side +1 left / −1 right) shaped for a foot: scaled along the reference
    /// foot's length by (L_t + e) / (L_r + e) (footwear::sole_shape). `reference` and `target`: the landmarks as JSON.
    /// [axis x, y, z, scale, ease, L_r, L_t]
    pub fn shape_sole(&mut self, group: u8, side: i8, reference: &str, target: &str) -> Result<Vec<f32>, String> {
        let (r, t) = (categories::parse_landmarks(reference)?, categories::parse_landmarks(target)?);
        let mem = self.g.members.get(group as usize).ok_or_else(|| format!("no rigid group {group}"))?;
        let (shape, ease, lr, lt) = categories::footwear::sole_shape(&self.g.rest, mem, &r, &t, side).ok_or("the feet have no heel or toe-tip landmarks")?;
        let fit::rigid::Shape::Axis { axis, scale } = shape else { unreachable!() };
        self.put_shape(group, shape);
        Ok(vec![axis[0], axis[1], axis[2], scale, ease, lr, lt])
    }

    /// G3 (a shoe worn as one shell, its whole a rigid group `group`, side +1 left / −1 right): shaped for a foot along
    /// its length as a sole is (footwear::sole_shape), across it by `across` and upright by `up` (the target foot's
    /// width and height at the ball over the reference's, measured by the caller on the bodies), so a wider or higher
    /// foot isn't through it; the height from the shell's sole (fit::rigid::Shape::Frame).
    /// [axis x, y, z, along, across, up, ease, L_r, L_t]
    pub fn shape_shell(&mut self, group: u8, side: i8, reference: &str, target: &str, across: f32, up: f32) -> Result<Vec<f32>, String> {
        if !(across.is_finite() && across > 0.0 && up.is_finite() && up > 0.0) {
            return Err(format!("shape_shell: across {across}, up {up}"));
        }
        let (r, t) = (categories::parse_landmarks(reference)?, categories::parse_landmarks(target)?);
        let mem = self.g.members.get(group as usize).ok_or_else(|| format!("no rigid group {group}"))?;
        let (shape, ease, lr, lt) = categories::footwear::sole_shape(&self.g.rest, mem, &r, &t, side).ok_or("the feet have no heel or toe-tip landmarks")?;
        let fit::rigid::Shape::Axis { axis, scale } = shape else { unreachable!() };
        let c = fit::rigid::centroids(&self.g)[group as usize];
        let (n, _) = fit::rigid::frame_of(axis);
        let base = mem.iter().map(|&v| geom::vec::dot(geom::vec::sub(geom::vec::get(&self.g.rest, v as usize), c), n)).fold(f32::INFINITY, f32::min);
        self.put_shape(group, fit::rigid::Shape::Frame { axis, along: scale, across, up, base });
        Ok(vec![axis[0], axis[1], axis[2], scale, across, up, ease, lr, lt])
    }

    /// G5: the brim (rigid group `group`) scaled by the head: the crown's rim loop `rim` fitted (`fitted`, a fit with
    /// the brim as authored) over at rest, clamped to headScale. Sets the shape for the next fit; the scale
    pub fn shape_brim(&mut self, group: u8, rim: &[u32], fitted: &[f32]) -> Result<f32, String> {
        if fitted.len() != self.g.rest.len() || rim.len() < 3 || rim.iter().any(|&v| v as usize >= self.g.vertices()) {
            return Err("shape_brim: the fit or the rim doesn't fit the garment".into());
        }
        if self.g.shape.get(group as usize).is_none() {
            return Err(format!("no rigid group {group}"));
        }
        let s = categories::hat::brim_scale(categories::openings::ring(&self.g.rest, rim).perimeter, categories::openings::ring(fitted, rim).perimeter, format::registry().fit.head_scale);
        self.put_shape(group, fit::rigid::Shape::Uniform(s));
        Ok(s)
    }

    /// §7.9's rigidity of `pos` (the largest RMS of a rigid group off its shaped rest's Kabsch fit), in metres
    pub fn rigidity_at(&self, pos: &[f32]) -> Result<f32, String> {
        if pos.len() != self.g.rest.len() {
            return Err(format!("{} floats for a garment of {}", pos.len(), self.g.rest.len()));
        }
        Ok(fit::rigid::rigidity(&self.g, pos))
    }

    /// the garment posed as the body was by its last `pose` (`street`: the same 18 matrices): `which` 0 the full rig
    /// at 8 influences, 1 at 4, 4 at 8 by the body's own weights unmasked (with `correct`, the correctives first, at
    /// the body's keys' weights), 2 the street's 18
    pub fn pose(&mut self, human: &crate::Human, street: &[f32], which: u32, correct: bool) -> Result<Vec<f32>, String> {
        let s = self.skin.as_ref().ok_or("no skin yet: transfer_skin first")?;
        if self.street.len() != self.g.rest.len() {
            return Err("not reposed on this body: repose first".into());
        }
        let mut out = Vec::new();
        match which {
            0 | 1 | 4 => {
                let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
                let mut mats = Vec::new();
                p.bone_matrices(&mut mats);
                if correct {
                    skin::correctives::apply(&self.street, &self.shapes, &p.active, &mut self.work);
                } else {
                    self.work.clone_from(&self.street);
                }
                skin::blend(&self.work, &s.levels[which as usize], &mats, &mut out);
                // (a hang's hold off the legs, against the body as the same pose put it: skin::hold)
                self.held = if self.hold.is_empty() || LEG_HOLD.load(std::sync::atomic::Ordering::Relaxed) == 0 {
                    0
                } else {
                    skin::hold::apply(&mut self.hold, human.posed_body(), &self.g.adj, &mut out)
                };
                // (then its folds untangled, in the pelvis's frame, the hold's pushes with the skinning's, the cloth it
                // moves kept off the legs as the hold keeps it: skin::untangle)
                self.untangled = if self.untangle.is_empty() || UNTANGLE.load(std::sync::atomic::Ordering::Relaxed) == 0 {
                    (0, 0)
                } else {
                    let held = !self.hold.is_empty() && LEG_HOLD.load(std::sync::atomic::Ordering::Relaxed) != 0;
                    let keep = if held { Some((&self.hold, human.posed_body())) } else { None };
                    let (w, root) = (&s.levels[which as usize], self.root_bone as usize);
                    skin::untangle::apply(&mut self.untangle, w, &mats, root, &self.street, &self.g.adj, keep, &mut out)
                };
                // (then its inner face put back under its outer face at the shell's thickness: skin::shell)
                self.shelled = if self.shell.is_empty() || SHELL.load(std::sync::atomic::Ordering::Relaxed) == 0 {
                    0
                } else {
                    skin::shell::apply(&mut self.shell, &mut out)
                };
            }
            2 => {
                if street.len() < 12 * skin::STREET {
                    return Err(format!("a street pose is {} floats", 12 * skin::STREET));
                }
                skin::blend(&self.street, &s.levels[2], street, &mut out);
            }
            _ => return Err(format!("no level {which}")),
        }
        Ok(out)
    }

    /// the hang's holds off the legs on the current body (skin::hold: repose's), and how many vertices the last pose
    /// moved by them
    pub fn leg_holds(&self) -> u32 {
        self.hold.len() as u32
    }
    pub fn leg_held(&self) -> u32 {
        self.held
    }
    /// the triangles the untangle looks at on the current body (a hang's all but slivers; skin::untangle: repose's), and
    /// the last pose's turned before it and after it
    pub fn untangle_triangles(&self) -> u32 {
        self.untangle.len() as u32
    }
    /// the inner face's vertices bound to the outer face on the current body (skin::shell: repose's), and how many the
    /// last pose placed
    pub fn shell_bound(&self) -> u32 {
        self.shell.len() as u32
    }
    pub fn shell_placed(&self) -> u32 {
        self.shelled
    }
    pub fn untangled(&self) -> Vec<u32> {
        vec![self.untangled.0, self.untangled.1]
    }
    /// how many of its own correctives the last set_own_correctives limited (skin::hold limit), and the steepest edge
    /// of them as they are now (the check's: a move apart over its edge's length)
    pub fn own_steeped(&self) -> u32 {
        self.steeped
    }
    pub fn own_steepest(&self) -> f32 {
        let mut d = Vec::new();
        self.own.iter().map(|sh| skin::hold::steepest(sh, &self.g.rest, &self.g.adj, &mut d)).fold(0.0, f32::max)
    }

    /// the render map (cloth.ts Cloth.of: each render vertex's cloth vertex) and the cloth's triangles (Cloth.tri), for
    /// pose_render: set once a garment level (its forks made after share it)
    pub fn set_render(&mut self, of: &[u32], tri: &[u32]) {
        self.render = Some(Rc::new((of.to_vec(), tri.to_vec())));
    }
    pub fn has_render(&self) -> bool {
        self.render.is_some()
    }
    /// Fitter.pose's work for this garment in one call (Adam at scale, 13 Dec 2026): `pose`, then cloth.ts toRender of
    /// it and of its vertexNormals, bit for bit; read with render_positions and render_normals
    pub fn pose_render(&mut self, human: &crate::Human, street: &[f32], which: u32, correct: bool) -> Result<(), String> {
        let r = self.render.clone().ok_or("no render map: set_render first")?;
        let p = self.pose(human, street, which, correct)?;
        crate::clothrender::vertex_normals(&p, &r.1, p.len() / 3, &mut self.cnrm);
        crate::clothrender::to_render(&r.0, &p, 3, &mut self.rpos);
        crate::clothrender::to_render(&r.0, &self.cnrm, 3, &mut self.rnrm);
        Ok(())
    }
    /// the last pose_render's render positions (3 a render vertex)
    pub fn render_positions(&self) -> Vec<f32> {
        self.rpos.clone()
    }
    /// the last pose_render's render normals
    pub fn render_normals(&self) -> Vec<f32> {
        self.rnrm.clone()
    }
    /// the last pose_render's bounding sphere, as three.js's computeBoundingSphere makes it: centre x, y, z, radius
    pub fn render_sphere(&self) -> Vec<f64> {
        crate::clothrender::bounding_sphere(&self.rpos).to_vec()
    }
    /// the last pose_render's squeeze for its wrinkles (wrinkleField.ts) against the fit's `rest`, 3 a render vertex
    pub fn render_wrinkle(&mut self, rest: &mut crate::clothrender::WrinkleRest) -> Vec<f32> {
        let mut out = Vec::new();
        rest.field_into(&self.rpos, &mut out);
        out
    }
}

/// F3: a hide mask on one of the body's levels: `covered` (packed, a bit a base vertex: an outfit's is the OR of its
/// garments') to that level's triangles, packed. `level` 0 the editor's render triangles, 1–4 the street's close,
/// near, middle and far (after load_levels). A triangle is hidden when its three corners' base vertices are covered;
/// the face's parts never are
#[wasm_bindgen]
pub fn wardrobe_hide_level(human: &crate::Human, level: u32, covered: &[u32]) -> Result<Vec<u32>, String> {
    let topo = human.topology();
    // a body render vertex's base vertex (a face part's lies past the base's, and past the mask)
    let nb = human.base_vertices();
    let base = |r: u32| topo.src.get(r as usize).copied().filter(|&b| (b as usize) < nb);
    if level == 0 {
        let [first, count] = topo.groups.first().copied().ok_or("no render topology")?;
        let mut m = hide::triangle_mask(&topo.tris, base, covered);
        // only the body's group
        for t in 0..topo.tris.len() / 3 {
            let i = 3 * t as u32;
            if i < first || i >= first + count {
                m[t / 32] &= !(1 << (t % 32));
            }
        }
        return Ok(m);
    }
    let ls = human.street_levels().ok_or("no levels loaded: load_levels first")?;
    let lv = ls.levels.get(level as usize - 1).ok_or_else(|| format!("no level {level}"))?;
    let mut m = hide::triangle_mask(&lv.index, |v| lv.render.get(v as usize).and_then(|&r| base(r)), covered);
    for t in 0..lv.index.len() / 3 {
        let i = 3 * t as u32;
        let body = lv.groups.iter().any(|g| g.part == crate::levels::NONE && i >= g.first && i < g.first + g.count);
        if !body {
            m[t / 32] &= !(1 << (t % 32));
        }
    }
    Ok(m)
}

/// `wardrobe_hide_level` the other way: the base vertices a level's hidden triangles stand on, packed, 32 a word. What
/// a garment keeps of its hide since 20 Dec 2026 (HGLD flag 2, tools/human/wardrobe/hide_vertices.mjs), so that it
/// holds over whatever levels the body is cut to
#[wasm_bindgen]
pub fn wardrobe_hide_vertices(human: &crate::Human, level: u32, mask: &[u32]) -> Result<Vec<u32>, String> {
    let topo = human.topology();
    let nb = human.base_vertices();
    let mut out = vec![0u32; nb.div_ceil(32)];
    let mut put = |r: u32| {
        if let Some(&b) = topo.src.get(r as usize).filter(|&&b| (b as usize) < nb) {
            out[b as usize / 32] |= 1 << (b % 32);
        }
    };
    if level == 0 {
        let hid = topo.tris.chunks_exact(3).enumerate().filter(|(t, _)| t / 32 < mask.len() && hide::bit(mask, *t));
        hid.for_each(|(_, c)| c.iter().for_each(|&r| put(r)));
        return Ok(out);
    }
    let ls = human.street_levels().ok_or("no levels loaded: load_levels first")?;
    let lv = ls.levels.get(level as usize - 1).ok_or_else(|| format!("no level {level}"))?;
    let hid = lv.index.chunks_exact(3).enumerate().filter(|(t, _)| t / 32 < mask.len() && hide::bit(mask, *t));
    hid.for_each(|(_, c)| c.iter().filter_map(|&v| lv.render.get(v as usize)).for_each(|&r| put(r)));
    // (the base vertices the level left out: covered when every level vertex as near over the mesh as the nearest, or
    // one edge farther, is: the hide's edge stays where it was or draws back, so no skin goes that was shown)
    let mut near = vec![Vec::new(); nb];
    let [first, count] = topo.groups.first().copied().ok_or("no render topology")?;
    for t in topo.tris[first as usize..(first + count) as usize].chunks_exact(3) {
        let b = [0, 1, 2].map(|k| topo.src[t[k] as usize]);
        for k in 0..3 {
            near[b[k] as usize].extend([b[(k + 1) % 3], b[(k + 2) % 3]]);
        }
    }
    let mut on = vec![false; nb];
    for &r in lv.render.iter() {
        if let Some(&b) = topo.src.get(r as usize).filter(|&&b| (b as usize) < nb) {
            on[b as usize] = true;
        }
    }
    let own = out.clone();
    let (mut seen, mut mark) = (vec![0u32; nb], 0);
    for v in (0..nb).filter(|&v| !on[v] && !near[v].is_empty()) {
        mark += 1;
        seen[v] = mark;
        let (mut ring, mut found, mut covered) = (vec![v as u32], false, true);
        while covered && !ring.is_empty() {
            let last = found;
            let mut next = Vec::new();
            for &x in &ring {
                for &y in &near[x as usize] {
                    if seen[y as usize] != mark {
                        seen[y as usize] = mark;
                        if on[y as usize] {
                            found = true;
                            covered &= hide::bit(&own, y as usize);
                        }
                        next.push(y);
                    }
                }
            }
            if last {
                break;
            }
            ring = next;
        }
        if found && covered {
            out[v / 32] |= 1 << (v % 32);
        }
    }
    Ok(out)
}

/// F3: an index list (3 a triangle) with the triangles `hidden` marks taken out: the street's pack-time removal
#[wasm_bindgen]
pub fn wardrobe_hide_strip(index: &[u32], hidden: &[u32]) -> Vec<u32> {
    hide::strip(index, hidden)
}

/// F3: the vertex records (the main character's and the close people's): `masks` the worn garments' coverages (each
/// packed over `n` base vertices, one after another, at most 32), per base vertex a bit a garment that covers it
#[wasm_bindgen]
pub fn wardrobe_hide_records(masks: &[u32], n: u32) -> Vec<u32> {
    let w = (n as usize).div_ceil(32);
    let parts: Vec<&[u32]> = if w == 0 { Vec::new() } else { masks.chunks(w).collect() };
    hide::records(&parts, n as usize)
}

/// The body's weights on the full rig and its street bones (rig.json, rig-weights.bin): what the skin transfer copies
#[wasm_bindgen]
pub struct WardrobeRig {
    w: skin::RigWeights,
}

#[wasm_bindgen]
impl WardrobeRig {
    #[wasm_bindgen(constructor)]
    pub fn new(rig_json: &str, weights: &[u8]) -> Result<WardrobeRig, String> {
        Ok(WardrobeRig { w: skin::RigWeights::read(rig_json, weights)? })
    }
    pub fn bones(&self) -> u32 {
        self.w.bones.len() as u32
    }
    /// each full bone's street bone among the 18
    pub fn street_of(&self) -> Vec<u8> {
        (0..self.w.bones.len()).map(|b| self.w.street18(b) as u8).collect()
    }
    /// each base vertex's weights on the 18 street bones (a full bone's on its street bone, the fingers' on their
    /// hand), 18 a vertex, summing to 1: what the street's LBS skins the body by (the importer's unposing reads them)
    pub fn street_weights(&self) -> Vec<f32> {
        let n = self.w.vertices();
        let mut out = vec![0.0f32; n * skin::STREET];
        for v in 0..n {
            for i in self.w.offsets[v] as usize..self.w.offsets[v + 1] as usize {
                out[v * skin::STREET + self.w.street18(self.w.bone[i] as usize)] += self.w.w[i] as f32 / 65535.0;
            }
        }
        out
    }
}

/// a street pose for a body (after prepare_pose): `turns` as JSON [[street bone, [axis x, y, z], degrees], ...], each a
/// local turn (the right side's axes mirrored to (x, −y, −z), as rom_sheet's), composed down the street's parents. The
/// 18 bones' 3 × 4 matrices by rows, street rest to pose: what Human::pose takes
#[wasm_bindgen]
pub fn wardrobe_street_pose(human: &crate::Human, turns: &str) -> Result<Vec<f32>, String> {
    use crate::pose::{qaxis, qmul, Quat};
    let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
    let rig = human.rig().ok_or("no rig loaded")?;
    let t = crate::json::parse(turns).map_err(|e| format!("turns: {} at {}", e.what, e.at))?;
    let mut local: Vec<Quat> = vec![[0.0, 0.0, 0.0, 1.0]; skin::STREET];
    for x in t.arr().ok_or("turns: not a list")? {
        let x = x.arr().filter(|x| x.len() == 3).ok_or("turns: [bone, axis, degrees]")?;
        let name = x[0].str().ok_or("turns: a bone's name")?;
        let b = rig.street_names.iter().position(|s| s == name).filter(|&b| b < skin::STREET).ok_or_else(|| format!("turns: no street bone {name:?}"))?;
        let a = x[1].arr().filter(|a| a.len() == 3).ok_or("turns: an axis")?;
        let mut a = [a[0].num().unwrap_or(0.0) as f32, a[1].num().unwrap_or(0.0) as f32, a[2].num().unwrap_or(0.0) as f32];
        if name.ends_with('R') {
            a = [a[0], -a[1], -a[2]];
        }
        let l = geom::vec::len(a);
        if l == 0.0 {
            return Err("turns: a zero axis".into());
        }
        local[b] = qaxis(geom::vec::scale(a, 1.0 / l), (x[2].num().unwrap_or(0.0) as f32).to_radians());
    }
    let mut world = local.clone();
    for b in 0..skin::STREET {
        let q = rig.street_parent[b];
        if q >= 0 {
            world[b] = qmul(world[q as usize], local[b]);
        }
    }
    Ok(p.street_matrices(&world, [0.0, 0.0, 0.0]))
}

/// G3: the street pose that stands a body in its shoes (§7.10): each foot turned by its pitch (`pitch`: left, right;
/// radians, plantar flexion) at the ankle, and the hips lifted so the balls' contacts (`ball`: the left's x, y, z then
/// the right's, in the street rest) stand on `floor`. The 18 bones' matrices, then the lift (one float more)
#[wasm_bindgen]
pub fn wardrobe_heel_pose(human: &crate::Human, pitch: &[f32], ball: &[f32], floor: f32) -> Result<Vec<f32>, String> {
    let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
    let rig = human.rig().ok_or("no rig loaded")?;
    if pitch.len() != 2 || ball.len() != 6 {
        return Err("heel pose: two pitches and two balls".into());
    }
    let foot = |n: &str| rig.street_names.iter().position(|s| s == n).filter(|&b| b < skin::STREET).ok_or_else(|| format!("no street bone {n}"));
    let (fl, fr) = (foot("footL")?, foot("footR")?);
    let mut turns: Vec<crate::pose::Quat> = vec![[0.0, 0.0, 0.0, 1.0]; skin::STREET];
    turns[fl] = categories::footwear::pitch_quat(pitch[0]);
    turns[fr] = categories::footwear::pitch_quat(pitch[1]);
    let m = p.street_matrices(&turns, [0.0, 0.0, 0.0]);
    let lift = categories::footwear::lift([&m[12 * fl..12 * fl + 12], &m[12 * fr..12 * fr + 12]], [[ball[0], ball[1], ball[2]], [ball[3], ball[4], ball[5]]], floor);
    let mut out = p.street_matrices(&turns, [0.0, lift, 0.0]);
    out.push(lift);
    Ok(out)
}

/// H4 (ADR-0024): a placed garment's level (eyewear, §7.11: the landmarks place it, no cage binds it) as HGLD v1: no
/// anchors and format::FLAG_PLACED, every vertex `bone`'s alone (the head: full-rig ids with `skeleton` 0, street ids
/// with 1), its body hide mask empty and no cages. `rest` the cloth at rest on the authoring body, `group` its rigid
/// groups; `split` each render vertex's cloth vertex, `uvs` 2 a render vertex, `indices` the render triangles
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn wardrobe_lod_placed(body: &WardrobeBody, level: u8, skeleton: u8, bone: u16, rest: &[f32], group: &[u8], split: &[u32], uvs: &[f32], indices: &[u32], body_triangles: u32, rigid_groups: u16) -> Result<Vec<u8>, String> {
    let nc = rest.len() / 3;
    let n = split.len();
    if group.len() != nc || uvs.len() != 2 * n || split.iter().any(|&c| c as usize >= nc) || indices.iter().any(|&v| v as usize >= n) || !indices.len().is_multiple_of(3) {
        return Err("lod_placed: the cloth, its groups, the render vertices and the triangles don't match".into());
    }
    if group.iter().any(|&g| g as u16 > rigid_groups) {
        return Err("lod_placed: a vertex in a rigid group past the manifest's".into());
    }
    // the cloth's normals, area-weighted over the render triangles' cloth vertices
    let mut nrm = vec![[0f32; 3]; nc];
    for t in indices.chunks_exact(3) {
        let c = [split[t[0] as usize] as usize, split[t[1] as usize] as usize, split[t[2] as usize] as usize];
        let (a, b, d) = (geom::vec::get(rest, c[0]), geom::vec::get(rest, c[1]), geom::vec::get(rest, c[2]));
        let f = geom::vec::cross(geom::vec::sub(b, a), geom::vec::sub(d, a));
        for &v in &c {
            nrm[v] = geom::vec::add(nrm[v], f);
        }
    }
    let mut l = format::Lod {
        level,
        anchors: 0,
        influences: 1,
        skeleton,
        cage_triangles: body.cage.tris.len() as u32,
        body_triangles,
        rigid_groups,
        offset_scale: 1.0,
        detail_scale: 1.0,
        body_check: body.cage.base_check,
        flags: format::FLAG_PLACED,
        uvs: uvs.to_vec(),
        indices: indices.to_vec(),
        body_hide_mask: vec![0; (body_triangles as usize).div_ceil(32)],
        ..Default::default()
    };
    for &c in split {
        let c = c as usize;
        l.positions.extend_from_slice(&rest[3 * c..3 * c + 3]);
        l.normals.extend_from_slice(&geom::vec::normalize(nrm[c]));
        l.detail.extend_from_slice(&[0, 0, 0]);
        l.bone_index.push(bone);
        l.bone_weight.push(1.0);
        l.rigid_group.push(group[c]);
    }
    Ok(l.write())
}

/// Each point's distance (`points`, 3 a point) to a surface (`b_pos`, `b_idx`), m, looked for out to `cap` (a point
/// with nothing nearer gets `cap`): the outer surface's extras, a hood or collar standing off the main piece (Adam at
/// scale, items 3 and 4, 14 Dec 2026)
#[wasm_bindgen]
pub fn wardrobe_point_distances(points: &[f32], b_pos: &[f32], b_idx: &[u32], cap: f32) -> Vec<f32> {
    let bvh = geom::bvh::Bvh::new(b_pos, &geom::vec::tris_of(b_idx));
    (0..points.len() / 3).map(|v| bvh.closest(geom::vec::get(points, v), cap * cap).map_or(cap, |q| q.d2.sqrt())).collect()
}

/// How far one surface strays from another (Adam at scale, items 3 and 4, 14 Dec 2026: a garment's street levels made by
/// Kobina's remesh from its editor level's outer surface, a step at a time, each step's shape measured both ways):
/// every vertex of `a` and the middle of each of its triangles (`a_idx`; empty: its vertices alone), each one's distance
/// to the surface of `b` (`b_pos`, `b_idx`), looked for out to `cap` (m; a point with nothing nearer counts as `cap`).
/// [mean, the 99th centile, the most, the points measured], m
#[wasm_bindgen]
pub fn wardrobe_shape_distance(a_pos: &[f32], a_idx: &[u32], b_pos: &[f32], b_idx: &[u32], cap: f32) -> Vec<f32> {
    let bvh = geom::bvh::Bvh::new(b_pos, &geom::vec::tris_of(b_idx));
    let at = |p: geom::vec::V3| bvh.closest(p, cap * cap).map_or(cap, |q| q.d2.sqrt());
    let mut d: Vec<f32> = (0..a_pos.len() / 3).map(|v| at(geom::vec::get(a_pos, v))).collect();
    for t in a_idx.chunks_exact(3) {
        let (x, y, z) = (geom::vec::get(a_pos, t[0] as usize), geom::vec::get(a_pos, t[1] as usize), geom::vec::get(a_pos, t[2] as usize));
        d.push(at([(x[0] + y[0] + z[0]) / 3.0, (x[1] + y[1] + z[1]) / 3.0, (x[2] + y[2] + z[2]) / 3.0]));
    }
    if d.is_empty() {
        return vec![0.0; 4];
    }
    let n = d.len();
    let mean = (d.iter().map(|&x| x as f64).sum::<f64>() / n as f64) as f32;
    let most = d.iter().fold(0.0f32, |m, &x| m.max(x));
    let k = ((n - 1) as f64 * 0.99) as usize;
    let (_, p99, _) = d.select_nth_unstable_by(k, |a, b| a.total_cmp(b));
    vec![mean, *p99, most, n as f32]
}

/// Which of a garment's triangles can be seen from outside the person (Adam at scale, items 3 and 4, 14 Dec 2026: the
/// street levels made by Kobina's remesh from the editor level's outer surface take a hood's shell, a collar's top and a
/// pocket's face along, and leave their linings and undersides): for each triangle `test` names, rays from its middle
/// in `rays` directions spread over the sphere (both its sides), against the garment's own triangles (`pos`, `idx`) and
/// the body's (`body_pos`, `body_idx`); a ray that meets nothing within `reach` (m) escapes. Each tested triangle's
/// escaped rays (at most 255)
#[wasm_bindgen]
pub fn wardrobe_seen_from_outside(pos: &[f32], idx: &[u32], test: &[u32], body_pos: &[f32], body_idx: &[u32], rays: u32, reach: f32) -> Vec<u8> {
    let (tris, body) = (geom::vec::tris_of(idx), geom::vec::tris_of(body_idx));
    import::outer::seen_counts(pos, &tris, test, body_pos, &body, rays, reach).into_iter().map(|n| n.min(255) as u8).collect()
}

/// A mesh's pieces turned to face away from the body (import::outer::face_out; Adam at scale, items 3 and 4, 14 Dec
/// 2026: the remeshed street levels of the skirts whose shell is wound to face the body): `idx` 3 a triangle, returned
/// with each open piece that faces the body (`body_pos`, `body_idx`) over more of its area than away, and each closed
/// one wound inward (its signed volume under 0), turned round; the triangles within `near` (m) of the body leave the
/// vote. The last entry is how many pieces were turned
#[wasm_bindgen]
pub fn wardrobe_face_out(pos: &[f32], idx: &[u32], body_pos: &[f32], body_idx: &[u32], near: f32) -> Vec<u32> {
    let (mut tris, body) = (geom::vec::tris_of(idx), geom::vec::tris_of(body_idx));
    let turned = import::outer::face_out(pos, &mut tris, body_pos, &body, near);
    let mut out: Vec<u32> = tris.iter().flatten().copied().collect();
    out.push(turned);
    out
}

/// a mesh's welded loops, flat, and their lengths: `loops` the vertices, `lens` each loop's count
fn loops_of(loops: &[u32], lens: &[u32], n: usize, what: &str) -> Result<Vec<Vec<u32>>, String> {
    if lens.iter().map(|&k| k as usize).sum::<usize>() != loops.len() || loops.iter().any(|&v| v as usize >= n) {
        return Err(format!("{what}: the loops' lengths add up to their vertices, each one of the mesh's"));
    }
    let mut at = 0;
    Ok(lens
        .iter()
        .map(|&k| {
            let l = loops[at..at + k as usize].to_vec();
            at += k as usize;
            l
        })
        .collect())
}

/// a mesh's triangles, checked against its vertices
fn checked_tris(idx: &[u32], n: usize, what: &str) -> Result<Vec<[u32; 3]>, String> {
    if !idx.len().is_multiple_of(3) || idx.iter().any(|&v| v as usize >= n) {
        return Err(format!("{what}: three of its vertices a triangle"));
    }
    Ok(geom::vec::tris_of(idx))
}

/// A garment's editor level's outer surface, for its street levels made again by Kobina's remesh (Adam at scale, items
/// 3 and 4, 14 Dec 2026; import::outer::outer): the main piece (its soft triangles split at the openings, the one
/// bordering half the openings' edges that lies farthest from the body) and the extras that stand off it and can be
/// seen from outside (a hood's shell, a collar's top, a pocket's face), the scraps left out
#[wasm_bindgen]
pub struct WardrobeOuter {
    o: import::outer::Outer,
}

#[wasm_bindgen]
impl WardrobeOuter {
    /// `pos`, `idx` the editor level (its render vertices); `rigid` each vertex's rigid group (0 the cloth; empty: all
    /// cloth); `loops` the openings' loops in its vertices, flat, `lens` each one's count; the body's surface
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], idx: &[u32], rigid: &[u8], loops: &[u32], lens: &[u32], body_pos: &[f32], body_idx: &[u32]) -> Result<WardrobeOuter, String> {
        let n = pos.len() / 3;
        let tris = checked_tris(idx, n, "outer")?;
        let body = checked_tris(body_idx, body_pos.len() / 3, "outer's body")?;
        if !rigid.is_empty() && rigid.len() != n {
            return Err("outer: a rigid group a vertex, or none".into());
        }
        let openings = loops_of(loops, lens, n, "outer")?;
        let o = import::outer::outer(pos, &tris, rigid, &openings, body_pos, &body).ok_or("no outer surface: no piece borders half the openings")?;
        Ok(WardrobeOuter { o })
    }
    /// the main piece's triangles
    pub fn main_tris(&self) -> Vec<u32> {
        self.o.main.clone()
    }
    /// its mean distance off the body, m
    pub fn off(&self) -> f32 {
        self.o.off
    }
    /// the pieces the soft triangles fell into
    pub fn pieces(&self) -> u32 {
        self.o.pieces
    }
    /// the extra pieces, the largest first
    pub fn extras(&self) -> u32 {
        self.o.extras.len() as u32
    }
    /// extra piece `i`'s triangles
    pub fn extra_tris(&self, i: u32) -> Vec<u32> {
        self.o.extras.get(i as usize).map_or_else(Vec::new, |x| x.tris.clone())
    }
    /// each extra piece's share of the main piece's area, and how far it stands off it (the 99th centile, the most, m)
    pub fn extra_stats(&self) -> Vec<f64> {
        self.o.extras.iter().flat_map(|x| [x.share, x.p99 as f64, x.most as f64]).collect()
    }
    /// the scraps left out, and their share of the main piece's area together
    pub fn scraps(&self) -> u32 {
        self.o.scraps
    }
    pub fn scrap_share(&self) -> f64 {
        self.o.scrap_share
    }
}

/// Some of a level's triangles as a mesh for the remesh (import::outer::sub_mesh): `groups` the level's (material, first
/// triangle, count, three a group), `tris` the triangles wanted. Its positions, UVs, triangles and their materials
#[wasm_bindgen]
pub struct WardrobeSubMesh {
    pos: Vec<f32>,
    uv: Vec<f32>,
    tri: Vec<u32>,
    mat: Vec<u32>,
}

#[wasm_bindgen]
impl WardrobeSubMesh {
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], uv: &[f32], idx: &[u32], groups: &[u32], tris: &[u32]) -> Result<WardrobeSubMesh, String> {
        let n = pos.len() / 3;
        checked_tris(idx, n, "sub mesh")?;
        if uv.len() != 2 * n || tris.iter().any(|&t| t as usize >= idx.len() / 3) {
            return Err("sub mesh: a UV a vertex, and triangles of the level".into());
        }
        let (pos, uv, tri, mat) = import::outer::sub_mesh(pos, uv, idx, groups, tris);
        Ok(WardrobeSubMesh { pos, uv, tri, mat })
    }
    pub fn pos(&self) -> Vec<f32> {
        self.pos.clone()
    }
    pub fn uv(&self) -> Vec<f32> {
        self.uv.clone()
    }
    pub fn tri(&self) -> Vec<u32> {
        self.tri.clone()
    }
    pub fn mat(&self) -> Vec<u32> {
        self.mat.clone()
    }
}

/// A remeshed mesh as a street level's cloth (import::outer::level_cloth): welded, its open loops matched to the editor
/// level's openings (`ed_pos`, `loops` flat and `lens`), its render vertices by material
#[wasm_bindgen]
pub struct WardrobeLevelCloth {
    c: import::outer::LevelCloth,
}

#[wasm_bindgen]
impl WardrobeLevelCloth {
    /// `pos`, `uv` a vertex, `tri`, `mat` a triangle: the remesh's
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], uv: &[f32], tri: &[u32], mat: &[u32], ed_pos: &[f32], loops: &[u32], lens: &[u32]) -> Result<WardrobeLevelCloth, String> {
        let n = pos.len() / 3;
        checked_tris(tri, n, "level cloth")?;
        if uv.len() != 2 * n || mat.len() != tri.len() / 3 {
            return Err("level cloth: a UV a vertex, a material a triangle".into());
        }
        let openings = loops_of(loops, lens, ed_pos.len() / 3, "level cloth's openings")?;
        Ok(WardrobeLevelCloth { c: import::outer::level_cloth(pos, uv, tri, mat, ed_pos, &openings) })
    }
    /// the cloth, welded
    pub fn pos(&self) -> Vec<f32> {
        self.c.pos.clone()
    }
    pub fn tri(&self) -> Vec<u32> {
        self.c.tri.clone()
    }
    /// each opening found: its index among the editor level's
    pub fn loop_openings(&self) -> Vec<u32> {
        self.c.loops.iter().map(|l| l.0).collect()
    }
    /// their loops in the cloth's vertices, flat, and each one's count
    pub fn loops(&self) -> Vec<u32> {
        self.c.loops.iter().flat_map(|l| l.1.iter().copied()).collect()
    }
    pub fn loop_lens(&self) -> Vec<u32> {
        self.c.loops.iter().map(|l| l.1.len() as u32).collect()
    }
    /// the open loops no opening took
    pub fn unmatched(&self) -> u32 {
        self.c.unmatched
    }
    /// the render vertices: each one's cloth vertex, and its UV
    pub fn split(&self) -> Vec<u32> {
        self.c.split.clone()
    }
    pub fn uvs(&self) -> Vec<f32> {
        self.c.uvs.clone()
    }
    /// the triangles in the render vertices, by material, and the groups (material, first triangle, count)
    pub fn indices(&self) -> Vec<u32> {
        self.c.indices.clone()
    }
    pub fn groups(&self) -> Vec<u32> {
        self.c.groups.iter().flatten().copied().collect()
    }
}

/// H5 (ADR-0024): a garment level cut by half-edge collapses on the file's own UVs (import::reduce). `pos` the cloth
/// (welded), `indices` its triangles, `uv` 2 a corner (3 × triangle + corner; empty: none), `key` a triangle's material
/// and rigid group (equal where they are), `target` the triangles wanted. Six a triangle kept: its three cloth vertices,
/// then the three source corners whose UVs it keeps; then the collapses, the refusals and the passes
#[wasm_bindgen]
pub fn wardrobe_reduce(pos: &[f32], indices: &[u32], uv: &[f32], key: &[u32], target: u32) -> Result<Vec<u32>, String> {
    if !indices.len().is_multiple_of(3) {
        return Err("reduce: the indices are not whole triangles".into());
    }
    let l = import::reduce::reduce(pos, &geom::vec::tris_of(indices), uv, key, target as usize)?;
    let mut out = Vec::with_capacity(6 * l.tris.len() + 3);
    for (t, c) in l.tris.iter().zip(&l.corner) {
        out.extend_from_slice(t);
        out.extend_from_slice(c);
    }
    out.extend_from_slice(&[l.collapses as u32, l.refused as u32, l.passes as u32]);
    Ok(out)
}

/// G1–G2: a garment's openings named by its category's landmarks (categories::openings). `loops`: candidate loops one
/// after another, `lengths` each one's count (empty: the mesh's own boundary loops). `landmarks` the body's it is worn
/// on, as JSON. As JSON: the loops tried, and for each of the category's openings the loop it took (an index, or −1),
/// whether its line passes through it, and the offset of its centre
#[wasm_bindgen]
pub fn wardrobe_openings(pos: &[f32], indices: &[u32], loops: &[u32], lengths: &[u32], category: &str, landmarks: &str) -> Result<String, String> {
    let spec = format::registry().category(category).ok_or_else(|| format!("no category {category:?}"))?;
    let lm = categories::parse_landmarks(landmarks)?;
    let n = pos.len() / 3;
    let ls: Vec<Vec<u32>> = if lengths.is_empty() {
        categories::boundary_loops(n, &geom::vec::tris_of(indices))
    } else {
        let mut at = 0usize;
        let mut v = Vec::new();
        for &k in lengths {
            let l = loops.get(at..at + k as usize).ok_or("openings: the loops are shorter than their lengths")?;
            if l.iter().any(|&x| x as usize >= n) {
                return Err("openings: a loop vertex past the garment's".into());
            }
            v.push(l.to_vec());
            at += k as usize;
        }
        v
    };
    let t = categories::openings::targets(spec, &lm)?;
    let a = categories::openings::assign(pos, &ls, &t);
    let lj: Vec<String> = ls.iter().map(|l| format!("[{}]", l.iter().map(|x| x.to_string()).collect::<Vec<_>>().join(","))).collect();
    let oj: Vec<String> = t
        .iter()
        .enumerate()
        .map(|(i, tg)| {
            let li = a.loops[i];
            let off = li.map_or(-1.0, |l| geom::vec::len(geom::vec::sub(categories::openings::ring(pos, &ls[l]).centre, tg.centre)));
            format!("{{\"name\":{:?},\"loop\":{},\"through\":{},\"offset\":{off}}}", tg.name, li.map_or(-1, |l| l as i64), a.through[i])
        })
        .collect();
    Ok(format!("{{\"loops\":[{}],\"openings\":[{}],\"cost\":{}}}", lj.join(","), oj.join(","), a.cost))
}

/// G1–G2: one opening of a category measured on a fitted garment: [through (0/1), the centre's offset from its
/// landmarks', the radius, the perimeter] (m)
#[wasm_bindgen]
pub fn wardrobe_opening_measure(pos: &[f32], lp: &[u32], category: &str, opening: &str, landmarks: &str) -> Result<Vec<f32>, String> {
    let spec = format::registry().category(category).ok_or_else(|| format!("no category {category:?}"))?;
    let lm = categories::parse_landmarks(landmarks)?;
    if lp.len() < 3 || lp.iter().any(|&v| v as usize >= pos.len() / 3) {
        return Err("opening: a loop of 3 or more of the garment's vertices".into());
    }
    let t = categories::openings::targets(spec, &lm)?.into_iter().find(|t| t.name == opening).ok_or_else(|| format!("{category} has no opening {opening}"))?;
    let m = categories::openings::measure(pos, lp, &t);
    Ok(vec![m.through as u8 as f32, m.offset, m.radius, m.perimeter])
}

/// G2: each vertex's side (+1 left, −1 right, 0 the middle) by piece under the crotch (categories::sides)
#[wasm_bindgen]
pub fn wardrobe_sides(pos: &[f32], indices: &[u32], crotch: &[f32]) -> Result<Vec<i8>, String> {
    if crotch.len() != 3 {
        return Err("sides: the crotch is a point".into());
    }
    Ok(categories::sides::sides(pos, &geom::vec::tris_of(indices), [crotch[0], crotch[1], crotch[2]]))
}

/// G3: a pair of shoes measured (§7.10, categories::footwear): `side` each vertex's (wardrobe_sides; 0 for what the shoe
/// does not stand on, its upper: the category's anchored groups are its soles and heels), `landmarks` the body's it is
/// worn on; with `foot`, h_heel and s_b over `body`'s foot as last set. As JSON, the left then the right
#[wasm_bindgen]
pub fn wardrobe_footwear(body: &WardrobeBody, foot: bool, pos: &[f32], indices: &[u32], side: &[i8], landmarks: &str) -> Result<String, String> {
    if side.len() * 3 != pos.len() {
        return Err("footwear: a side a vertex".into());
    }
    let lm = categories::parse_landmarks(landmarks)?;
    let h = categories::footwear::measure(pos, &geom::vec::tris_of(indices), side, &lm, foot.then_some(&body.skin.sdf.bvh))?;
    let one = |x: &categories::footwear::Heel| {
        let n = |v: f32| if v.is_finite() { v.to_string() } else { "null".into() };
        format!(
            "{{\"side\":{},\"heel\":[{},{},{}],\"ball\":[{},{},{}],\"ground\":{},\"heelHeight\":{},\"ballSole\":{},\"rise\":{},\"length\":{},\"pitch\":{}}}",
            x.side, x.heel[0], x.heel[1], x.heel[2], x.ball[0], x.ball[1], x.ball[2], x.ground, n(x.heel_height), n(x.ball_sole), x.rise, x.length, x.pitch
        )
    };
    Ok(format!("[{},{}]", one(&h[0]), one(&h[1])))
}

/// G5: a fitted hat's HatVolume (categories::hat): `indices` the crown's triangles only, `rim` its rim loop,
/// `landmarks` the body's. Flat: centre, rim centre, rim normal, rows, columns, the radii, the rim's distances
#[wasm_bindgen]
pub fn wardrobe_hat_volume(pos: &[f32], indices: &[u32], rim: &[u32], landmarks: &str) -> Result<Vec<f32>, String> {
    let lm = categories::parse_landmarks(landmarks)?;
    if rim.len() < 3 || rim.iter().any(|&v| v as usize >= pos.len() / 3) {
        return Err("hat: the rim is a loop of the hat's vertices".into());
    }
    Ok(categories::hat::volume(pos, &geom::vec::tris_of(indices), rim, &lm)?.flat())
}

/// G4: a pair of glasses (§7.11, categories::eyewear), placed by the landmarks
#[wasm_bindgen]
pub struct WardrobeEyewear {
    e: categories::eyewear::Eyewear,
    stats: categories::eyewear::EyewearStats,
}

#[wasm_bindgen]
impl WardrobeEyewear {
    /// `pos` on the reference head; `part` each vertex's (0 the front, 1 the left temple, 2 the right); `ids` the
    /// bridge anchor, the left and right hinges, the left and right temple tips; `reference` the head's landmarks (JSON)
    #[wasm_bindgen(constructor)]
    pub fn new(pos: &[f32], part: &[u8], ids: &[u32], reference: &str) -> Result<WardrobeEyewear, String> {
        let n = pos.len() / 3;
        if part.len() != n || ids.len() != 5 || ids.iter().any(|&v| v as usize >= n) {
            return Err("eyewear: a part a vertex, and 5 anchor ids of its vertices".into());
        }
        let e = categories::eyewear::Eyewear { rest: pos.to_vec(), part: part.to_vec(), bridge: ids[0], hinge: [ids[1], ids[2]], tip: [ids[3], ids[4]], reference: categories::parse_landmarks(reference)? };
        Ok(WardrobeEyewear { e, stats: Default::default() })
    }

    /// on a head (`landmarks`, JSON), the front pushed off `body`'s face (as last set) when `clear`; `nose` the nose
    /// bridge's delta (3 floats, or empty). The positions
    pub fn solve(&mut self, body: &WardrobeBody, landmarks: &str, clear: bool, nose: &[f32]) -> Result<Vec<f32>, String> {
        let lm = categories::parse_landmarks(landmarks)?;
        let mask = ["scalp", "face", "neck"].iter().filter_map(|r| body::region_index(r)).fold(0u32, |m, i| m | 1 << i);
        let f = |p: geom::vec::V3| body.skin.signed(p, 0.05, mask).map_or(0.05, |x| x.0);
        let nose = if nose.len() == 3 { [nose[0], nose[1], nose[2]] } else { [0.0; 3] };
        let (pos, st) = self.e.solve(&lm, clear.then_some(&f as &dyn Fn(geom::vec::V3) -> f32), nose, format::registry().fit.head_scale)?;
        self.stats = st;
        Ok(pos)
    }

    /// what the last solve did, as JSON
    pub fn report(&self) -> String {
        let s = &self.stats;
        format!(
            "{{\"scale\":{},\"clamped\":{},\"push\":{},\"templeScale\":[{},{}],\"tipError\":[{},{}],\"swing\":[{},{}]}}",
            s.scale, s.clamped, s.push, s.temple_scale[0], s.temple_scale[1], s.tip_error[0], s.tip_error[1], s.swing[0], s.swing[1]
        )
    }
}

/// the body as its last `pose` left it, in the base's vertices (3 floats each): `mode` 0 the street's skinning by
/// `street`, 1 the full rig, 2 the full rig with its correctives (the poser's last turns)
#[wasm_bindgen]
pub fn wardrobe_body_pose(human: &crate::Human, street: &[f32], mode: u32) -> Result<Vec<f32>, String> {
    let rig = human.rig().ok_or("no rig loaded")?;
    let p = human.poser().ok_or("no full rig yet: prepare_pose first")?;
    let rest = human.street_rest();
    let mut out = vec![0.0f32; rest.len()];
    match mode {
        0 => {
            if street.len() < 12 * skin::STREET {
                return Err(format!("a street pose is {} floats", 12 * skin::STREET));
            }
            p.street_lbs(rig, rest, street, &mut out)
        }
        1 | 2 => p.lbs(rig, rest, mode == 2, &mut out),
        _ => return Err(format!("no pose mode {mode}")),
    }
    out.truncate(3 * rig.body_n);
    Ok(out)
}

/// the body as the last bake left it, in the base's vertices: after `bake`, the rest the garments are fitted in (the
/// check's proof that a body made here is the one fitted)
#[wasm_bindgen]
pub fn wardrobe_body_morphed(human: &crate::Human, base_vertices: u32) -> Result<Vec<f32>, String> {
    let m = human.morphed();
    let n = 3 * base_vertices as usize;
    if m.len() < n {
        return Err(format!("{} floats baked, {} asked", m.len(), n));
    }
    Ok(m[..n].to_vec())
}

/// the body of the last street bake in the street rest, in the base's vertices
#[wasm_bindgen]
pub fn wardrobe_body_street_rest(human: &crate::Human) -> Result<Vec<f32>, String> {
    let rig = human.rig().ok_or("no rig loaded")?;
    let r = human.street_rest();
    if r.len() < 3 * rig.body_n {
        return Err("no street bake yet: bake_street first".into());
    }
    Ok(r[..3 * rig.body_n].to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// seen from outside: a box's outer faces are seen, a sheet inside it is not, and nothing hits itself
    #[test]
    fn seen_from_outside_tells_a_shell_from_what_it_covers() {
        // a closed box (12 triangles) round a small square sheet at its middle
        let bx: Vec<f32> = vec![-1., -1., -1., 1., -1., -1., 1., 1., -1., -1., 1., -1., -1., -1., 1., 1., -1., 1., 1., 1., 1., -1., 1., 1.];
        let bi: Vec<u32> = vec![0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7];
        let mut pos = bx.clone();
        pos.extend_from_slice(&[-0.2, 0.0, -0.2, 0.2, 0.0, -0.2, 0.2, 0.0, 0.2, -0.2, 0.0, 0.2]);
        let mut idx = bi.clone();
        idx.extend_from_slice(&[8, 10, 9, 8, 11, 10]);
        let s = wardrobe_seen_from_outside(&pos, &idx, &(0..14).collect::<Vec<u32>>(), &[], &[], 64, 10.0);
        assert!(s[..12].iter().all(|&x| x > 8), "{s:?}");
        assert!(s[12..].iter().all(|&x| x == 0), "{s:?}");
    }

    /// the shape measure: a sheet against itself is 0 everywhere; against itself lifted 2 mm, 2 mm at every point; a
    /// point past `cap` counts as `cap`
    #[test]
    fn the_shape_distance_measures_each_point_to_the_other_surface() {
        let (n, h) = (9usize, 0.05f32);
        let sheet = |lift: f32| -> (Vec<f32>, Vec<u32>) {
            let mut pos = Vec::new();
            let mut idx = Vec::new();
            for j in 0..n {
                for i in 0..n {
                    pos.extend_from_slice(&[i as f32 * h, lift, j as f32 * h]);
                }
            }
            for j in 0..n - 1 {
                for i in 0..n - 1 {
                    let a = (j * n + i) as u32;
                    idx.extend_from_slice(&[a, a + 1, a + n as u32, a + 1, a + n as u32 + 1, a + n as u32]);
                }
            }
            (pos, idx)
        };
        let (p0, i0) = sheet(0.0);
        let (p1, _) = sheet(0.002);
        let same = wardrobe_shape_distance(&p0, &i0, &p0, &i0, 0.03);
        assert!(same[2] < 1e-6 && same[3] as usize == n * n + i0.len() / 3, "{same:?}");
        let up = wardrobe_shape_distance(&p1, &i0, &p0, &i0, 0.03);
        assert!((up[0] - 0.002).abs() < 1e-5 && (up[2] - 0.002).abs() < 1e-5 && (up[1] - 0.002).abs() < 1e-5, "{up:?}");
        let far = wardrobe_shape_distance(&[0.0, 1.0, 0.0], &[], &p0, &i0, 0.03);
        assert_eq!(far, vec![0.03, 0.03, 0.03, 1.0]);
    }

    #[test]
    fn bands_follow_the_prompt() {
        // PROMPT §5: infant 0–2, child 3–9, teen 10–17, adult 18+
        let want = [
            (0.0, AgeBand::Infant),
            (1.0, AgeBand::Infant),
            (2.0, AgeBand::Infant),
            (2.99, AgeBand::Infant),
            (3.0, AgeBand::Child),
            (9.0, AgeBand::Child),
            (9.99, AgeBand::Child),
            (10.0, AgeBand::Teen),
            (17.0, AgeBand::Teen),
            (17.99, AgeBand::Teen),
            (18.0, AgeBand::Adult),
            (30.0, AgeBand::Adult),
            (100.0, AgeBand::Adult),
        ];
        for (age, band) in want {
            assert_eq!(AgeBand::of(age), band, "age {age}");
        }
        assert_eq!(AgeBand::of(-1.0), AgeBand::Infant);
        assert_eq!(AgeBand::of(f32::NAN), AgeBand::Infant);
    }

    #[test]
    fn each_reference_body_is_in_its_own_band() {
        for (i, band) in AgeBand::ALL.iter().enumerate() {
            assert_eq!(AgeBand::of(REFERENCE_AGE[i]), *band);
            assert_eq!(AgeBand::of(BAND_START[i]), *band);
            assert_eq!(AgeBand::from_name(band.name()), Some(*band));
        }
        assert_eq!(AgeBand::from_name("toddler"), None);
    }

    #[test]
    fn every_minor_wears_the_base_layer() {
        for a in 0..18 {
            assert!(base_layer_required(a as f32), "age {a}");
            assert!(base_layer_required(a as f32 + 0.999), "age {a}.999");
        }
        assert!(!base_layer_required(18.0));
        assert!(!base_layer_required(80.0));
        // fails safe
        assert!(base_layer_required(f32::NAN));
        // the minors rule and the bands agree: a teen or younger always wears it
        for band in [AgeBand::Infant, AgeBand::Child, AgeBand::Teen] {
            assert!(base_layer_required(REFERENCE_AGE[band as usize]));
        }
    }

    #[test]
    fn the_wasm_exports_say_the_same() {
        assert_eq!(wardrobe_gen_version(), GEN_VERSION);
        assert_eq!(wardrobe_age_band(14.0), AgeBand::Teen as u8);
        assert!(wardrobe_base_layer_required(17.5));
        assert!(!wardrobe_base_layer_required(18.0));
    }
}


/// what sink_under gives: the cloth let down (cage positions), and its triangles not drawn (packed, a bit a triangle)
#[wasm_bindgen]
pub struct SunkCloth {
    pos: Vec<f32>,
    covered: Vec<u32>,
}

#[wasm_bindgen]
impl SunkCloth {
    pub fn pos(&self) -> Vec<f32> {
        self.pos.clone()
    }
    pub fn covered(&self) -> Vec<u32> {
        self.covered.clone()
    }
}
