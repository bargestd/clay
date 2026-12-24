//! The worker's API (src/human/worker.ts): one `Human` per worker, made once from the pack's files.
//!
//! - **A DNA** is set as JSON text or the binary form, validated (anything the validator changed is reported), and
//!   turned into target weights; the report also carries the stature, the scale and the face's plausibility.
//! - **A bake** writes positions, normals and tangents into buffers made once; the worker reads them through views
//!   (`*_ptr`, into wasm memory) and copies them out. The topology (UVs, triangles) is fixed per pack: read it once.
//! - **Measurements, the solve, an affected set**: from the DNA set last. The solve reads the DNA's own pins
//!   (`body.measurementsLocked`, cm) and answers with the controls it would change; the DNA stays the caller's.
//!
//! Small structured answers are JSON text; anything mesh-sized goes through views. Errors are strings (Clay's
//! remesh-core does the same), so everything here also runs natively, in the tests.

use std::rc::Rc;

use wasm_bindgen::prelude::*;

use crate::bake::Baker;
use crate::dna::{self, Params};
use crate::json::Json;
use crate::levels::Levels;
use crate::measure::{Measurer, COUNT, NAMES};
use crate::morph::{self, Param, Weights};
use crate::pack::Pack;
use crate::pose::Poser;
use crate::rig::{Rig, StreetRest, INFLUENCES, STREET, STREET_ALL};
use crate::schema::{self, Issue, Refusal, FACE_REGIONS};
use crate::solve;
use crate::space::FaceSpace;

// prepare_pose in two halves, for the WebGPU kernel's bench only (api_keys.rs; Adam at scale, plan item 5; not landed)
#[cfg(feature = "gpukernel")]
#[path = "api_keys.rs"]
mod api_keys;

#[wasm_bindgen]
#[derive(Clone)]
pub struct Human {
    /// the pack's files, shared by every person forked from this one in the worker (Human::fork): the morph targets
    /// alone are 33 MB, and a crowd's worker holds many people (Adam's pool, src/human/pool.ts)
    pack: Rc<Pack>,
    baker: Baker,
    measurer: Measurer,
    face: FaceSpace,
    dna: Json,
    params: Params,
    weights: Weights,
    aff_ids: Vec<u32>,
    aff_w: Vec<f32>,
    aff_d: Vec<f32>,
    aff_scale: [f32; 2],
    /// the live drag preview's slopes (live): positions up, positions down, normals up, normals down, 3 floats a
    /// render vertex each
    live: Vec<f32>,
    /// the pack's rig, one copy a worker (Rc: every person forked there shares it, Adam 13 Dec 2026)
    rig: Option<Rc<Rig>>,
    /// the last street bake: full-rig joints (3 each), the street joints in the rest (3 each, 48 bones)
    joints: Vec<f32>,
    street: Vec<f32>,
    /// the street skin per render vertex: 4 bones, 4 weights
    skin_index: Rc<Vec<u8>>,
    skin_weight: Rc<Vec<f32>>,
    /// the last street bake's rest, and the full rig posed on it (prepare_pose), with its own bake buffers
    rest: Option<StreetRest>,
    rest_pos: Vec<f32>,
    poser: Option<Poser>,
    posed: Option<Baker>,
    /// the full bones' skin matrices of the last pose (3 × 4 by rows each)
    bones: Vec<f32>,
    /// the expressions (expr.rs), once loaded after the face, and their last carry onto the character
    expr: Option<Rc<crate::expr::Expressions>>,
    carried: crate::expr::Carried,
    /// the morphed vertices the last carry was made on (pose_expression starts from them)
    expr_rest: Vec<f32>,
    /// the street's levels (levels.rs, ADR-0014), once loaded after the face and the rig
    levels: Option<Levels>,
}

fn level_of(ls: &Option<Levels>, l: u32) -> Option<&crate::levels::Level> {
    ls.as_ref().and_then(|ls| ls.levels.get(l as usize))
}

fn num(x: f64) -> Json {
    Json::Num((x * 1e6).round() / 1e6)
}

fn obj(kv: Vec<(&str, Json)>) -> Json {
    Json::Obj(kv.into_iter().map(|(k, v)| (k.to_string(), v)).collect())
}

fn refused(why: &str) -> String {
    obj(vec![("ok", Json::Bool(false)), ("refused", Json::Str(why.to_string()))]).to_string()
}

fn refusal(r: Refusal) -> String {
    refused(match r {
        Refusal::TooLong => "too long",
        Refusal::NotJson => "not JSON",
        Refusal::NotAnObject => "not an object",
        Refusal::Version => "another schemaVersion: migrate first",
    })
}

/// "body.age", "body.proportions:<control>", "face.presetBlend:<i>", "face.regionBlends:<region>:<j>", ...
fn param(name: &str) -> Option<Param> {
    let (head, rest) = name.split_once(':').unwrap_or((name, ""));
    Some(match (head, rest) {
        ("body.age", "") => Param::Age,
        ("body.sex", "") => Param::Sex,
        ("body.height", "") => Param::Height,
        ("body.weight", "") => Param::Weight,
        ("body.muscle", "") => Param::Muscle,
        ("body.bodyFat", "") => Param::BodyFat,
        ("body.definition", "") => Param::Definition,
        ("body.proportions", c) if !c.is_empty() => Param::Proportion(c.to_string()),
        ("body.regionalShape", c) if !c.is_empty() => Param::Regional(c.to_string()),
        ("face.presetBlend", i) => Param::Preset(i.parse().ok()?),
        ("face.regionBlends", rj) => {
            let (r, j) = rj.split_once(':')?;
            Param::Region(FACE_REGIONS.iter().position(|x| *x == r)?, j.parse().ok()?)
        }
        _ => return None,
    })
}

impl Human {
    /// the pack's files: the manifest, calibration and measures (JSON text), base.bin, and the bundles in the
    /// manifest's order, end to end, with `offsets` (one more than the bundles: each start, then the end)
    pub fn from_files(manifest: &str, calibration: &str, measures: &str, base: &[u8], bundles: &[u8], offsets: &[u32]) -> Result<Human, String> {
        Human::from_owned(manifest, calibration, measures, base, bundles.to_vec(), offsets)
    }

    /// as `from_files`, the bundles' bytes taken as they are (the pack keeps them: not copied again)
    pub fn from_owned(manifest: &str, calibration: &str, measures: &str, base: &[u8], bundles: Vec<u8>, offsets: &[u32]) -> Result<Human, String> {
        if offsets.is_empty() || offsets.windows(2).any(|w| w[0] > w[1]) || *offsets.last().unwrap() as usize > bundles.len() {
            return Err("the bundles' offsets are not in order or run past the bytes".into());
        }
        let pack = Pack::load_whole(manifest, calibration, base, bundles, offsets).map_err(|e| format!("the pack: {e:?}"))?;
        let measurer = Measurer::new(&pack, measures).map_err(|e| format!("measures.json: {e:?}"))?;
        let baker = Baker::new(&pack);
        let face = FaceSpace::new(&pack);
        let (dna, _) = schema::validate(&schema::default_of(&schema::DNA)).map_err(|e| format!("the default DNA: {e:?}"))?;
        let params = dna::params(&dna);
        let weights = morph::weights(&pack, &params);
        Ok(Human { pack: Rc::new(pack), baker, measurer, face, dna, params, weights, aff_ids: Vec::new(), aff_w: Vec::new(), aff_d: Vec::new(), aff_scale: [1.0, 0.0], live: Vec::new(), rig: None, joints: Vec::new(), street: Vec::new(), skin_index: Rc::new(Vec::new()), skin_weight: Rc::new(Vec::new()), rest: None, rest_pos: Vec::new(), poser: None, posed: None, bones: Vec::new(), expr: None, carried: Default::default(), expr_rest: Vec::new(), levels: None })
    }

    pub fn params(&self) -> &Params {
        &self.params
    }

    pub fn weights(&self) -> &Weights {
        &self.weights
    }

    pub fn rig(&self) -> Option<&Rig> {
        self.rig.as_deref()
    }

    /// the render topology (the Wardrobe's hide masks on the editor's triangles, Phase F)
    pub(crate) fn topology(&self) -> &crate::bake::Topology {
        &self.baker.topo
    }

    /// the base mesh's vertex count
    pub(crate) fn base_vertices(&self) -> usize {
        self.pack.base.n
    }

    /// the street's levels, once loaded (the Wardrobe's hide masks on each level, Phase F)
    pub(crate) fn street_levels(&self) -> Option<&Levels> {
        self.levels.as_ref()
    }

    /// the full rig on the last street bake (prepare_pose)
    /// the last street bake's body in the street rest, 3 per morph vertex (the rig's weights' vertices; not wasm)
    pub fn street_rest(&self) -> &[f32] {
        &self.rest_pos
    }
    pub fn poser(&self) -> Option<&Poser> {
        self.poser.as_ref()
    }
    /// the last pose's body (`pose`: the posed buffers' positions as skinned), 3 per morph vertex; empty before one (not
    /// wasm: a hang's hold off the legs, wardrobe skin::hold)
    pub fn posed_body(&self) -> &[f32] {
        self.posed.as_ref().map_or(&[], |b| &b.morphed)
    }
    /// the last bake's positions, 3 per morph vertex (after bake: the body's rest as morphed; after bake_street: the
    /// street rest; not wasm)
    pub fn morphed(&self) -> &[f32] {
        &self.baker.morphed
    }

    fn take(&mut self, v: Json, issues: Vec<Issue>) -> String {
        self.params = dna::params(&v);
        self.weights = morph::weights(&self.pack, &self.params);
        self.dna = v;
        let d = self.face.space.mahalanobis(&self.face.coords(&self.pack, &self.params));
        obj(vec![
            ("ok", Json::Bool(true)),
            ("issues", Json::Arr(issues.iter().map(|i| obj(vec![("path", Json::Str(i.path.clone())), ("what", Json::Str(i.what.to_string()))])).collect())),
            ("unknown", Json::Arr(self.weights.unknown.iter().map(|u| Json::Str(u.clone())).collect())),
            ("statureM", num(morph::baked_stature(&self.pack, &self.weights) as f64)),
            ("askedStatureM", num(self.weights.stature as f64)),
            ("scale", num(self.weights.scale as f64)),
            ("face", obj(vec![
                ("d", num(d)),
                ("sampleMax", num(self.face.sample_max)),
                ("unusual", num(self.face.unusual)),
                // the identity block (ADR-0009): its distance from the mean face (whitened), the sculpt's worst miss, the
                // safety guard against the source identities
                ("identityD", num(self.weights.identity.iter().map(|x| (x * x) as f64).sum::<f64>().sqrt())),
                ("sculptMissMm", num(self.weights.sculpt_miss as f64 * 1000.0)),
                ("nearestSource", num(if self.weights.guard.before.is_finite() { self.weights.guard.before as f64 } else { -1.0 })),
                ("pushed", Json::Bool(self.weights.guard.pushed)),
                ("dMin", num(crate::identity::D_MIN as f64)),
                // the face's size against the base head's, times the stature scale: a sculpt offset of 1 mm moves its
                // landmark this many mm in the bake
                ("faceScale", num((self.weights.k_face * self.weights.scale) as f64)),
            ])),
        ])
        .to_string()
    }
}

impl Human {
    /// the parts a person holds, each cloned and let go in turn (examples/mem_parts.rs counts the bytes each clone
    /// takes: what a crowd's worker holds a person); the part's name, or None past the last
    #[doc(hidden)]
    pub fn clone_part(&self, k: u32) -> Option<&'static str> {
        use std::hint::black_box;
        Some(match k {
            0 => { black_box(self.baker.clone()); "baker" }
            1 => { black_box(self.baker.topo.clone()); "baker.topo" }
            2 => { black_box(self.measurer.clone()); "measurer" }
            3 => { black_box(self.face.clone()); "face" }
            4 => { black_box(self.dna.clone()); "dna" }
            5 => { black_box(self.params.clone()); "params" }
            6 => { black_box(self.weights.clone()); "weights" }
            7 => { black_box((self.aff_ids.clone(), self.aff_w.clone(), self.aff_d.clone())); "aff" }
            8 => { black_box(self.live.clone()); "live" }
            9 => { black_box(self.rig.clone()); "rig" }
            10 => { black_box((self.joints.clone(), self.street.clone())); "joints+street" }
            11 => { black_box((self.skin_index.clone(), self.skin_weight.clone())); "skin" }
            12 => { black_box(self.rest.clone()); "rest" }
            13 => { black_box(self.rest_pos.clone()); "rest_pos" }
            14 => { black_box(self.poser.clone()); "poser" }
            15 => { black_box(self.posed.clone()); "posed" }
            16 => { black_box(self.bones.clone()); "bones" }
            17 => { black_box(self.expr.clone()); "expr" }
            18 => { black_box(self.carried.clone()); "carried" }
            19 => { black_box(self.expr_rest.clone()); "expr_rest" }
            20 => { black_box(self.levels.clone()); "levels" }
            21 => { black_box(self.clone()); "ALL (fork)" }
            _ => return None,
        })
    }
}

#[wasm_bindgen]
impl Human {
    #[wasm_bindgen(constructor)]
    pub fn new(manifest: &str, calibration: &str, measures: &str, base: &[u8], bundles: Vec<u8>, offsets: &[u32]) -> Result<Human, String> {
        Human::from_owned(manifest, calibration, measures, base, bundles, offsets)
    }

    /// another person on the same pack (Adam's pool, src/human/pool.ts): the pack's files shared, not copied; the
    /// rig, the face, the expressions and the levels as this one has them loaded; its body this one's until its own
    /// DNA is set and baked. Fork once the pack is fully loaded (load_face refuses a shared pack)
    pub fn fork(&self) -> Human {
        self.clone()
    }

    /// another Human on this one's pack files, to load a face of its own (load_face): the targets, the base and the
    /// controls shared, not read again; this one, faceless, stays as it is. The wardrobe worker's two Humans, the
    /// references' without the face and the character's with it, were two whole packs (58 MB each; Adam, 13 Dec 2026).
    /// Made from a faceless Human with its rig loaded, then load_face: the same Human as one read with the face
    pub fn fork_for_face(&self) -> Result<Human, String> {
        if self.pack.face.is_some() {
            return Err("fork_for_face: this Human's face is loaded already (fork it)".into());
        }
        let mut h = self.clone();
        h.pack = Rc::new(self.pack.faceless());
        Ok(h)
    }

    /// set the DNA from JSON text; the report (JSON): {ok, issues, unknown, statureM (the bake's), askedStatureM (the
    /// DNA's height before the controls), scale, face: {d, sampleMax, unusual}}, or {ok: false, refused}
    pub fn set_dna(&mut self, text: &str) -> String {
        match schema::validate_text(text) {
            Ok((v, issues)) => self.take(v, issues),
            Err(r) => refusal(r),
        }
    }

    /// set the DNA from the binary form (dna.rs)
    pub fn set_dna_binary(&mut self, bytes: &[u8]) -> String {
        match dna::decode(bytes) {
            Err(e) => refused(e),
            Ok(v) => match schema::validate(&v) {
                Ok((v, issues)) => self.take(v, issues),
                Err(r) => refusal(r),
            },
        }
    }

    /// the DNA set last, canonical JSON
    pub fn dna(&self) -> String {
        self.dna.to_string()
    }

    /// the DNA set last, in the binary form
    pub fn encode(&self) -> Vec<u8> {
        dna::encode(&self.dna)
    }

    /// bake the DNA set last into the buffers; the determinism hash
    pub fn bake(&mut self) -> u32 {
        self.baker.bake(&self.pack, &self.weights)
    }

    /// load the rig (rig.json, rig-joints.htgt, rig-weights.bin); the answer (JSON): {bones, joints, streetBones,
    /// worstCutPct (the most of a vertex's weight the cut to 4 dropped)}
    pub fn load_rig(&mut self, rig_json: &str, joints: &[u8], weights: &[u8]) -> Result<String, String> {
        let mut rig = Rig::load(&self.pack, rig_json, joints.to_vec(), weights)?;
        if let Some(face) = &self.pack.face {
            rig.extend(face)?;
        }
        let src = &self.baker.topo.src;
        self.skin_index = Rc::new(src.iter().flat_map(|&v| rig.skin_bone[v as usize]).collect());
        self.skin_weight = Rc::new(src.iter().flat_map(|&v| rig.skin_w[v as usize]).collect());
        let out = obj(vec![
            ("bones", num(rig.bones.len() as f64)),
            ("joints", num(rig.joint_names.len() as f64)),
            ("streetBones", num(STREET_ALL as f64)),
            ("worstCutPct", num(rig.worst_cut as f64 * 100.0)),
        ])
        .to_string();
        self.rig = Some(Rc::new(rig));
        self.levels = None;
        Ok(out)
    }

    /// load the face (face.json, face-parts.bin, face-parts.htgt: tools/human/face.py, ADR-0009): the landmarks the
    /// sculpt solve reads, and the parts, which join the bake (vertices and triangle groups after the body's) and the
    /// rig. The answer (JSON): {parts: [{id, kind, vertices, triangles}], landmarks, slots, renderVertices, indices}
    pub fn load_face(&mut self, face_json: &str, bin: &[u8], slots: &[u8]) -> Result<String, String> {
        let face = crate::face::Face::load(&self.pack, face_json, bin, slots.to_vec())?;
        if let Some(rig) = &mut self.rig {
            Rc::make_mut(rig).extend(&face)?;
        }
        let parts = face
            .parts
            .iter()
            .map(|p| {
                obj(vec![
                    ("id", Json::Str(p.id.clone())),
                    ("kind", Json::Str(p.kind.clone())),
                    ("vertices", num(p.n as f64)),
                    ("triangles", num((p.corners.len() / 3) as f64)),
                ])
            })
            .collect();
        let (landmarks, n_slots) = (face.landmarks.len(), face.slot_count());
        Rc::get_mut(&mut self.pack).ok_or("the pack is shared by a fork: load the face before forking")?.face = Some(face);
        // the bake's buffers grow by the parts; the street rest and the poses start again
        self.baker = Baker::new(&self.pack);
        if let Some(rig) = &self.rig {
            let src = &self.baker.topo.src;
            self.skin_index = Rc::new(src.iter().flat_map(|&v| rig.skin_bone[v as usize]).collect());
            self.skin_weight = Rc::new(src.iter().flat_map(|&v| rig.skin_w[v as usize]).collect());
        }
        self.rest = None;
        self.rest_pos.clear();
        self.poser = None;
        self.posed = None;
        self.expr = None;
        self.levels = None;
        self.weights = morph::weights(&self.pack, &self.params);
        Ok(obj(vec![
            ("parts", Json::Arr(parts)),
            ("landmarks", num(landmarks as f64)),
            ("slots", num(n_slots as f64)),
            ("renderVertices", num(self.baker.topo.vertices() as f64)),
            ("indices", num(self.baker.topo.tris.len() as f64)),
        ])
        .to_string())
    }

    /// load the expressions (expressions.json, expressions.htgt: tools/human/expressions.py, ADR-0010), after the
    /// face. The answer (JSON): {shapes: [{name, kind}], looks: [{shape, eye ("l" | "r"), yawDeg, pitchDeg}]}
    pub fn load_expressions(&mut self, json_text: &str, htgt: &[u8]) -> Result<String, String> {
        let t = &self.baker.topo;
        let ex = crate::expr::Expressions::load(&self.pack, json_text, htgt.to_vec(), &t.src, &t.tris)?;
        let shapes = ex
            .names
            .iter()
            .zip(&ex.kinds)
            .map(|(n, k)| obj(vec![("name", Json::Str(n.clone())), ("kind", Json::Str(k.clone()))]))
            .collect();
        let looks = ex
            .looks
            .iter()
            .map(|l| {
                obj(vec![
                    ("shape", num(l.shape as f64)),
                    ("eye", Json::Str(if l.eye == 0 { "l" } else { "r" }.into())),
                    ("yawDeg", num(l.yaw as f64)),
                    ("pitchDeg", num(l.pitch as f64)),
                ])
            })
            .collect();
        let out = obj(vec![("shapes", Json::Arr(shapes)), ("looks", Json::Arr(looks))]).to_string();
        self.expr = Some(Rc::new(ex));
        Ok(out)
    }

    /// carry the expressions onto the character of the last rest bake (`bake`), for the GPU (expr.rs): the per
    /// render vertex lists (`expr_offsets_ptr`, 2 floats a render vertex: first entry, count), the entries
    /// (`expr_entries_ptr`, 8 floats each), the eyeballs (`eye_flags`), the seal (`expr_seal_ptr`, SEAL_STRIDE floats a
    /// render vertex: hold, rest gap, side; `expr_seal_table_ptr`, the eyeballs' radii, left then right). The answer (JSON): {entries, most (the longest list), scale (the face's size against the
    /// base's), eyes: [cx, cy, cz, r] left then right, blinkGain (the blinks' scale, left and right), blinkColumns,
    /// blinkPairs (per blink corrective, per column: its angle, the gain it adds), lipColumns (the lips' seal, per column
    /// across the slit: its x in mm, its gain), sealed (render vertices held), sealTable: {rows, cols,
    /// stepDeg, stride}}
    pub fn expressions(&mut self) -> Result<String, String> {
        let ex = self.expr.as_ref().ok_or("no expressions loaded")?;
        let t = &self.baker.topo;
        ex.carry(&self.pack, &self.baker.morphed, &t.src, &t.tris, &mut self.carried);
        self.expr_rest.clear();
        self.expr_rest.extend_from_slice(&self.baker.morphed);
        let c = &self.carried;
        use crate::expr::{SEAL_COLS, SEAL_ROWS, SEAL_STEP_P, SEAL_STEP_T, SEAL_STRIDE};
        Ok(obj(vec![
            ("entries", num((c.entries.len() / 8) as f64)),
            ("most", num(c.most as f64)),
            ("scale", num(c.scale as f64)),
            ("eyes", Json::Arr(c.eyes.iter().map(|&x| num(x as f64)).collect())),
            ("blinkGain", Json::Arr(c.blink_gain.iter().map(|&x| num(x as f64)).collect())),
            (
                "blinkColumns",
                Json::Arr(
                    c.blink_cols
                        .iter()
                        .map(|cols| Json::Arr(cols.iter().map(|&(a, g)| Json::Arr(vec![num(a.to_degrees() as f64), num(g as f64)])).collect()))
                        .collect(),
                ),
            ),
            (
                "blinkPairs",
                obj(c
                    .pair_cols
                    .iter()
                    .map(|(t, _, cols)| {
                        (ex.names[*t].as_str(), Json::Arr(cols.iter().map(|&(a, g)| Json::Arr(vec![num(a.to_degrees() as f64), num(g as f64)])).collect()))
                    })
                    .collect()),
            ),
            ("lipColumns", Json::Arr(c.lip_cols.iter().map(|&(x, g)| Json::Arr(vec![num((x * 1000.0) as f64), num(g as f64)])).collect())),
            ("sealed", num(c.sealed as f64)),
            (
                "sealTable",
                obj(vec![
                    ("rows", num(SEAL_ROWS as f64)),
                    ("cols", num(SEAL_COLS as f64)),
                    ("stepDeg", Json::Arr(vec![num(SEAL_STEP_T as f64), num(SEAL_STEP_P as f64)])),
                    ("stride", num(SEAL_STRIDE as f64)),
                ]),
            ),
        ])
        .to_string())
    }
    /// the last carry's character at `weights` (as bake_expression, without the bake and the carry made anew):
    /// positions, normals and tangents for the tools' many expressions on one character. Needs `expressions` first
    pub fn pose_expression(&mut self, weights: &[f32]) -> Result<u32, String> {
        let ex = self.expr.as_ref().ok_or("no expressions loaded")?;
        if self.expr_rest.len() != self.baker.morphed.len() {
            return Err("no carry: call expressions first".into());
        }
        self.baker.morphed.copy_from_slice(&self.expr_rest);
        ex.apply(&self.carried, weights, &mut self.baker.morphed);
        let h = self.baker.finish();
        self.baker.morphed.copy_from_slice(&self.expr_rest);
        Ok(h)
    }
    /// the carry let go once its lists have been read out (the worker's bake sends them to the page, which draws them
    /// on the GPU, and poses nothing with them after): its buffers freed, 13 MB a person, so a worker's next person
    /// makes its carry in the same memory instead of the wasm memory growing by one a person (13 Dec 2026). Nothing of
    /// the character changes; pose_expression needs `expressions` again after this
    pub fn drop_carry(&mut self) {
        self.carried = Default::default();
        self.expr_rest = Vec::new();
    }
    pub fn expr_seal_ptr(&self) -> *const f32 {
        self.carried.seal.as_ptr()
    }
    pub fn expr_seal_table_ptr(&self) -> *const f32 {
        self.carried.seal_table.as_ptr()
    }
    pub fn expr_seal_table_len(&self) -> u32 {
        self.carried.seal_table.len() as u32
    }
    /// the last rest bake with the expressions at `weights` (one a shape, expressions.json's order) and the looks
    /// added on the CPU, normals and tangents made from the result (bake.rs): what the GPU shows, exactly. The carry is
    /// made anew. For the tools and the tests; the hash
    pub fn bake_expression(&mut self, weights: &[f32]) -> Result<u32, String> {
        let ex = self.expr.as_ref().ok_or("no expressions loaded")?;
        self.baker.bake(&self.pack, &self.weights);
        let t = &self.baker.topo;
        ex.carry(&self.pack, &self.baker.morphed, &t.src, &t.tris, &mut self.carried);
        ex.apply(&self.carried, weights, &mut self.baker.morphed);
        Ok(self.baker.finish())
    }
    pub fn expr_offsets_ptr(&self) -> *const f32 {
        self.carried.offsets.as_ptr()
    }
    pub fn expr_entries_ptr(&self) -> *const f32 {
        self.carried.entries.as_ptr()
    }
    /// the entries' floats (8 an entry)
    pub fn expr_entry_floats(&self) -> u32 {
        self.carried.entries.len() as u32
    }
    /// per render vertex: 0, or 1 / 2 for the left / right eyeball (the looks turn them)
    pub fn eye_flags(&self) -> Vec<u8> {
        self.carried.eye_flag.clone()
    }

    /// the triangle groups: (first index, index count) pairs, the body first, then each face part
    pub fn group_count(&self) -> u32 {
        self.baker.topo.groups.len() as u32
    }
    pub fn groups_ptr(&self) -> *const u32 {
        self.baker.topo.groups.as_ptr() as *const u32
    }

    /// the face regions per render vertex (FACE_REGIONS index, 255 none; a part's vertices none), for the editor's
    /// hover and Blend. Empty before load_face
    pub fn face_regions(&self) -> Vec<u8> {
        match &self.pack.face {
            Some(f) => self.baker.topo.src.iter().map(|&v| f.region.get(v as usize).copied().unwrap_or(255)).collect(),
            None => Vec::new(),
        }
    }

    /// the face's landmarks on the last bake, in face.json's order: 3 floats each as baked, then 3 each without the
    /// sculpt (as baked less what the sculpt moved them, times the face's scale). Empty before load_face. For the
    /// rest pose's bake (bake), not the street bake
    pub fn landmark_positions(&self) -> Vec<f32> {
        let Some(f) = &self.pack.face else { return Vec::new() };
        let k = self.weights.k_face * self.weights.scale;
        let mv = &self.weights.sculpt_move;
        let mut out = Vec::with_capacity(6 * f.landmarks.len());
        for l in &f.landmarks {
            let v = l.vertex as usize;
            out.extend_from_slice(&self.baker.morphed[3 * v..3 * v + 3]);
        }
        for (i, l) in f.landmarks.iter().enumerate() {
            let v = l.vertex as usize;
            for a in 0..3 {
                out.push(self.baker.morphed[3 * v + a] - k * mv.get(3 * i + a).copied().unwrap_or(0.0));
            }
        }
        out
    }

    /// bake the DNA set last in the street rig's rest (arms hanging, palms in: rig.rs); the determinism hash. The
    /// buffers hold the posed body; `street_ptr` its 48 street joints, `joints_ptr` its full-rig joints as morphed
    pub fn bake_street(&mut self) -> Result<u32, String> {
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let (h, rest) = self.baker.bake_street(&self.pack, &self.weights, rig, &mut self.joints);
        self.street.clear();
        self.street.extend(rest.own.iter().flatten());
        self.rest_pos.clear();
        self.rest_pos.extend_from_slice(&self.baker.morphed);
        self.rest = Some(rest);
        self.poser = None;
        let mut h = h;
        for x in &self.street {
            h = crate::hash32(h ^ x.to_bits());
        }
        Ok(h)
    }

    /// the full rig on the body of the last street bake (pose.rs): its rest, its twist bones' rules and its corrective
    /// shapes (made here, per body); the answer (JSON): {keys, moved (vertices over all shapes)}
    pub fn prepare_pose(&mut self) -> Result<String, String> {
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let rest = self.rest.as_ref().ok_or("no street bake yet: bake_street first")?;
        let mut p = Poser::new(rig, rest, &self.joints);
        p.make_shapes(rig, &self.rest_pos);
        let moved: usize = p.shapes.iter().map(|s| s.idx.len()).sum();
        let out = obj(vec![("keys", num(p.keys.len() as f64)), ("moved", num(moved as f64))]).to_string();
        self.poser = Some(p);
        if self.posed.is_none() {
            self.posed = Some(Baker::with_topo(&self.pack, self.baker.topo.clone()));
        }
        Ok(out)
    }

    /// `prepare_pose` without its correctives (Adam at scale, 14 Dec 2026): the full rig on the body of the last street
    /// bake, its 34 keys' shapes left to the first `pose` that reads them (mode 2, the `corrected` skin of the ladder's
    /// L0 and L1). Every other pose, `pose_bones` and `pose_extra` read none, and the shapes depend only on this rest
    /// and the rig (a bake drops the poser), so they come out the same to the bit whenever they are made. The rig is
    /// about 0.6 ms of prepare_pose's 14 (the body worker's prepare: worker.ts, `?lazykeys=0` for the old way). The
    /// answer as prepare_pose's ({keys, moved: 0})
    pub fn prepare_rig(&mut self) -> Result<String, String> {
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let rest = self.rest.as_ref().ok_or("no street bake yet: bake_street first")?;
        let p = Poser::new(rig, rest, &self.joints);
        let out = obj(vec![("keys", num(p.keys.len() as f64)), ("moved", num(0.0))]).to_string();
        self.poser = Some(p);
        if self.posed.is_none() {
            self.posed = Some(Baker::with_topo(&self.pack, self.baker.topo.clone()));
        }
        Ok(out)
    }

    /// the full bones' extra turns for the poses after (4 per bone, x y z w in the rest's axes, rig.json's order; empty:
    /// none): ADR-0013
    pub fn pose_extra(&mut self, extra: &[f32]) -> Result<(), String> {
        let p = self.poser.as_mut().ok_or("no full rig yet: prepare_pose first")?;
        p.set_extra(extra);
        Ok(())
    }

    /// pose the full rig by a street pose (18 bones' 3 × 4 matrices by rows, street rest to pose: a clip's frame on
    /// the body's own joints; or 48 with the fingers', ADR-0013); `mode` 0 the street's own skinning (18 bones, 4 influences), 1 the full rig, 2 the full
    /// rig with its correctives, 3 dual quaternions on the full rig (the correctives' reference). The posed body is
    /// in the posed_* buffers; the hash
    pub fn pose(&mut self, street: &[f32], mode: u32) -> Result<u32, String> {
        if street.len() < 12 * STREET {
            return Err(format!("a street pose is {} floats", 12 * STREET));
        }
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let p = self.poser.as_mut().ok_or("no full rig yet: prepare_pose first")?;
        let b = self.posed.as_mut().ok_or("no full rig yet: prepare_pose first")?;
        // (the correctives made at the first pose that reads them, after prepare_rig: one per key once made)
        if mode == 2 && p.shapes.len() != p.keys.len() {
            p.make_shapes(rig, &self.rest_pos);
        }
        p.set_street(street);
        match mode {
            0 => p.street_lbs(rig, &self.rest_pos, street, &mut b.morphed),
            1 => p.lbs(rig, &self.rest_pos, false, &mut b.morphed),
            2 => p.lbs(rig, &self.rest_pos, true, &mut b.morphed),
            3 => p.dqs(rig, &self.rest_pos, &mut b.morphed),
            _ => return Err(format!("no pose mode {mode}")),
        }
        p.bone_matrices(&mut self.bones);
        Ok(b.finish())
    }
    /// the full rig's skin matrices alone for a street pose (`pose`'s bones, with the extra turns set; no skinning, no
    /// normals, the posed buffers left as they were): for a body skinned on the GPU on the full rig (src/human/gpuSkin.ts,
    /// Adam at scale, 13 Dec 2026). Read with pose_bones_ptr
    pub fn pose_bones(&mut self, street: &[f32]) -> Result<(), String> {
        if street.len() < 12 * STREET {
            return Err(format!("a street pose is {} floats", 12 * STREET));
        }
        let p = self.poser.as_mut().ok_or("no full rig yet: prepare_pose first")?;
        p.set_street(street);
        p.bone_matrices(&mut self.bones);
        Ok(())
    }
    /// the full rig's skin a render vertex as the poses skin it (pose.rs Influences::cut, the editor's 8): 8 bones a
    /// vertex (rig.json's order), heaviest first, a vertex with fewer padded with bone 0 at no weight
    pub fn full_skin_index(&self) -> Vec<u8> {
        self.full_skin().0
    }
    /// the weights to full_skin_index's bones, 8 a render vertex, summing to 1 (the padding 0)
    pub fn full_skin_weight(&self) -> Vec<f32> {
        self.full_skin().1
    }
    fn full_skin(&self) -> (Vec<u8>, Vec<f32>) {
        let Some(rig) = &self.rig else { return (Vec::new(), Vec::new()) };
        let inf = crate::pose::Influences::cut(rig, crate::pose::EDITOR_INFLUENCES);
        let src = &self.baker.topo.src;
        let k = crate::pose::EDITOR_INFLUENCES;
        let (mut ix, mut w) = (vec![0u8; k * src.len()], vec![0.0f32; k * src.len()]);
        for (r, &v) in src.iter().enumerate() {
            let (a, b) = (inf.offsets[v as usize] as usize, inf.offsets[v as usize + 1] as usize);
            for (j, q) in (a..b).enumerate() {
                ix[k * r + j] = inf.bone[q];
                w[k * r + j] = inf.w[q];
            }
        }
        (ix, w)
    }
    /// the moves `after - before` of the last pose's skin (render vertices, 3 a vertex) taken back to the rest the
    /// poses skin from: each moved vertex's by the inverse of its full skin's blend there (full_skin's 8 bones, the last
    /// pose's bones), so that rest moved by them is posed by those bones to `after`. The shoes' press made at a still
    /// pose and kept in the rest the GPU skins (gpuSkin.ts FullPalette, the near levels): 0 where nothing moved, and the
    /// move as it is where the blend cannot be turned back (a vertex squashed to nothing)
    pub fn unskin_moves(&self, before: &[f32], after: &[f32]) -> Result<Vec<f32>, String> {
        let rig = self.rig.as_ref().ok_or("no rig loaded")?;
        let src = &self.baker.topo.src;
        if before.len() != 3 * src.len() || after.len() != before.len() {
            return Err(format!("{} and {} floats for {} vertices", before.len(), after.len(), src.len()));
        }
        let inf = crate::pose::Influences::cut(rig, crate::pose::EDITOR_INFLUENCES);
        let b = &self.bones;
        let mut out = vec![0.0f32; before.len()];
        for (r, &v) in src.iter().enumerate() {
            let d = [
                (after[3 * r] - before[3 * r]) as f64,
                (after[3 * r + 1] - before[3 * r + 1]) as f64,
                (after[3 * r + 2] - before[3 * r + 2]) as f64,
            ];
            if d == [0.0; 3] {
                continue;
            }
            // (the blend's turn and stretch: its 3 × 3, the bones' rows weighted)
            let mut m = [0.0f64; 9];
            for q in inf.offsets[v as usize] as usize..inf.offsets[v as usize + 1] as usize {
                let (o, w) = (12 * inf.bone[q] as usize, inf.w[q] as f64);
                if o + 12 > b.len() {
                    return Err("no pose's bones yet".into());
                }
                for i in 0..3 {
                    for j in 0..3 {
                        m[3 * i + j] += w * b[o + 4 * i + j] as f64;
                    }
                }
            }
            let det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
            let x = if det.abs() < 1e-9 {
                d
            } else {
                // (Cramer's rule: m · x = d)
                let inv = [
                    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
                    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
                    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
                ];
                [
                    (inv[0] * d[0] + inv[1] * d[1] + inv[2] * d[2]) / det,
                    (inv[3] * d[0] + inv[4] * d[1] + inv[5] * d[2]) / det,
                    (inv[6] * d[0] + inv[7] * d[1] + inv[8] * d[2]) / det,
                ]
            };
            for k in 0..3 {
                out[3 * r + k] = x[k] as f32;
            }
        }
        Ok(out)
    }
    /// 3 per vertex, the last pose
    pub fn posed_position_ptr(&self) -> *const f32 {
        self.posed.as_ref().map_or(std::ptr::null(), |b| b.position.as_ptr())
    }
    /// the full bones' skin matrices of the last pose: 12 per bone (3 × 4 by rows, street rest to pose)
    pub fn pose_bones_ptr(&self) -> *const f32 {
        self.bones.as_ptr()
    }
    /// 3 per vertex, the last pose
    pub fn posed_normal_ptr(&self) -> *const f32 {
        self.posed.as_ref().map_or(std::ptr::null(), |b| b.normal.as_ptr())
    }
    /// the correctives' weights at the last pose (one per key), and the keys' names (JSON)
    pub fn pose_keys(&self) -> String {
        match &self.poser {
            None => "[]".into(),
            Some(p) => Json::Arr(p.keys.iter().zip(p.active.iter().chain(std::iter::repeat(&0.0))).map(|(k, a)| obj(vec![("key", Json::Str(k.name.clone())), ("w", num(*a as f64))])).collect()).to_string(),
        }
    }

    /// 3 per full-rig joint (rig.json's order), from the last street bake
    pub fn joints_ptr(&self) -> *const f32 {
        self.joints.as_ptr()
    }
    pub fn joint_count(&self) -> u32 {
        (self.joints.len() / 3) as u32
    }
    /// 3 per street bone (48: Clay's 18, then the fingers), in the rest, from the last street bake
    pub fn street_ptr(&self) -> *const f32 {
        self.street.as_ptr()
    }
    /// each street bone's map from the body's rest (as the last street bake morphed it) to the street rest: 12 per bone
    /// (3 × 4 by rows; x ↦ turn (x − joint) + its street joint, rig.rs street_rest and repose). ADR-0013: the stage
    /// carries the expressions, made in the body's rest, onto a posed head through the head's
    pub fn street_from_rest(&self) -> Vec<f32> {
        let mut out = Vec::with_capacity(12 * STREET_ALL);
        if let Some(r) = &self.rest {
            for b in 0..r.turn.len() {
                out.extend_from_slice(&from_rest_of(r, b));
            }
        }
        out
    }
    /// the map the hair rides at a level the full rig skins (Adam's open items, 14 Dec 2026): the last pose's full-rig
    /// head bone's skin matrix after the street head's map from the body's rest (street_from_rest's), 3 × 4 by rows,
    /// the body's rest to the pose. The scalp follows the full rig's head, and that stands a few mm from the street rig's
    /// (pose.rs splits the neck's and the spine's turns over more bones, each placed from its own joints): carried by the
    /// street head's map, as before, the hair slid 1.5 to 6 mm on the scalp. Empty before a pose, without a rig or a
    /// street bake
    pub fn pose_hair_head(&self) -> Vec<f32> {
        let (Some(rig), Some(r)) = (&self.rig, &self.rest) else { return Vec::new() };
        let Some((fh, sh)) = rig.hair_head else { return Vec::new() };
        if self.bones.len() < 12 * (fh + 1) || sh >= r.turn.len() {
            return Vec::new();
        }
        let (g, f) = (&self.bones[12 * fh..12 * fh + 12], from_rest_of(r, sh));
        let mut out = vec![0.0f32; 12];
        for i in 0..3 {
            for j in 0..4 {
                let mut v = if j == 3 { g[4 * i + 3] } else { 0.0 };
                for k in 0..3 {
                    v += g[4 * i + k] * f[4 * k + j];
                }
                out[4 * i + j] = v;
            }
        }
        out
    }
    /// 4 street bones per render vertex (u8), heaviest first
    pub fn skin_index_ptr(&self) -> *const u8 {
        self.skin_index.as_ptr()
    }
    /// 4 weights per render vertex, summing to 1
    pub fn skin_weight_ptr(&self) -> *const f32 {
        self.skin_weight.as_ptr()
    }
    pub fn influences(&self) -> u32 {
        INFLUENCES as u32
    }

    /// the street's levels cut from the pack's body (cut.rs): levels.bin for `spec`, cut::PER_LEVEL numbers a level
    /// (close, near, middle, far): the triangles of the head, the hands, the feet and the body; of the eyes, the teeth,
    /// the tongue and a lash set (0: left out); the face's share of the error. The same bytes for any body on show
    pub fn cut_levels(&self, spec: &[f32]) -> Result<Vec<u8>, String> {
        let rig = self.rig.as_ref().ok_or("cut: load the rig first")?;
        let (base, v3) = (&self.pack.base, |p: &[f32]| [p[0] as f64, p[1] as f64, p[2] as f64]);
        let mut parts = Vec::new();
        if let Some(face) = &self.pack.face {
            let mut out = vec![0.0; 3 * face.n_parts];
            face.fit(&[], 0.0, 1.0, &base.pos, &mut Vec::new(), &mut out);
            let mut o = 0;
            for p in &face.parts {
                parts.push((p.kind.clone(), out[3 * o..3 * (o + p.n)].chunks_exact(3).map(v3).collect()));
                o += p.n;
            }
        }
        let body = crate::cut::Body {
            topo: &self.baker.topo,
            pos: &base.pos,
            names: &rig.street_names,
            parent: &rig.street_parent,
            joint: rig.street_joint.iter().map(|&j| v3(&rig.base[3 * j as usize..])).collect(),
            skin: (0..base.n).map(|v| (rig.offsets[v] as usize..rig.offsets[v + 1] as usize).map(|k| (rig.bones[rig.full_bone[k] as usize].street, rig.full_w[k] as f64 / 65535.0)).collect()).collect(),
            parts,
        };
        crate::cut::levels(&body, spec)
    }

    /// load the street's levels (levels.bin: tools/human/levels.py, ADR-0014), after the face and the rig; the answer
    /// (JSON) is `level_info`'s
    pub fn load_levels(&mut self, bytes: &[u8]) -> Result<String, String> {
        if self.rig.is_none() {
            return Err("levels: load the rig first".into());
        }
        let n_body = self.pack.base.n;
        let mut parts = Vec::new();
        if let Some(face) = &self.pack.face {
            let mut b = n_body as u32;
            for p in &face.parts {
                parts.push((b, p.n as u32));
                b += p.n as u32;
            }
        }
        self.levels = Some(Levels::load(bytes, &self.baker.topo, n_body, &parts, &self.skin_index, &self.skin_weight)?);
        Ok(self.level_info())
    }

    /// the levels (JSON): [{name, vertices, triangles, uv, influences, fold, groups: [{part (-1 the body), first,
    /// count}]}]
    pub fn level_info(&self) -> String {
        let Some(ls) = &self.levels else { return "[]".into() };
        Json::Arr(
            ls.levels
                .iter()
                .enumerate()
                .map(|(i, l)| {
                    let groups = l
                        .groups
                        .iter()
                        .map(|g| obj(vec![("part", num(if g.part == crate::levels::NONE { -1.0 } else { g.part as f64 })), ("first", num(g.first as f64)), ("count", num(g.count as f64))]))
                        .collect();
                    obj(vec![
                        ("name", Json::Str(l.name.to_string())),
                        ("vertices", num(l.render.len() as f64)),
                        ("triangles", num((l.index.len() / 3) as f64)),
                        ("uv", Json::Bool(l.uv)),
                        ("influences", num(crate::levels::INFLUENCES[i] as f64)),
                        ("fold", Json::Bool(crate::levels::FOLD[i])),
                        ("groups", Json::Arr(groups)),
                    ])
                })
                .collect(),
        )
        .to_string()
    }

    /// gather every level from the last bake (`posed`: from the last pose instead); the determinism hash
    pub fn bake_levels(&mut self, posed: bool) -> Result<u32, String> {
        let ls = self.levels.as_mut().ok_or("no levels loaded")?;
        let b = if posed { self.posed.as_ref().ok_or("no pose yet")? } else { &self.baker };
        Ok(ls.bake(&b.position, &b.normal, &b.tangent))
    }

    pub fn level_count(&self) -> u32 {
        self.levels.as_ref().map_or(0, |l| l.levels.len() as u32)
    }
    pub fn level_vertex_count(&self, l: u32) -> u32 {
        level_of(&self.levels, l).map_or(0, |v| v.render.len() as u32)
    }
    /// the level's triangles (three level vertices each); fixed per pack
    pub fn level_index(&self, l: u32) -> Vec<u32> {
        level_of(&self.levels, l).map_or_else(Vec::new, |v| v.index.to_vec())
    }
    /// per level vertex, the render vertex it gathers; fixed per pack
    pub fn level_render(&self, l: u32) -> Vec<u32> {
        level_of(&self.levels, l).map_or_else(Vec::new, |v| v.render.to_vec())
    }
    /// 2 per level vertex (empty without UVs); fixed per pack
    pub fn level_uv(&self, l: u32) -> Vec<f32> {
        let uv = &self.baker.topo.uv;
        level_of(&self.levels, l).filter(|v| v.uv).map_or_else(Vec::new, |v| v.render.iter().flat_map(|&r| [uv[2 * r as usize], uv[2 * r as usize + 1]]).collect())
    }
    /// 4 street bones per level vertex (u8, heaviest first; the unused weigh 0); fixed per pack
    pub fn level_skin_index(&self, l: u32) -> Vec<u8> {
        level_of(&self.levels, l).map_or_else(Vec::new, |v| v.skin_index.to_vec())
    }
    /// 4 weights per level vertex, summing to 1; fixed per pack
    pub fn level_skin_weight(&self, l: u32) -> Vec<f32> {
        level_of(&self.levels, l).map_or_else(Vec::new, |v| v.skin_weight.to_vec())
    }
    /// 3 per level vertex, the last level bake
    pub fn level_position_ptr(&self, l: u32) -> *const f32 {
        level_of(&self.levels, l).map_or(std::ptr::null(), |v| v.position.as_ptr())
    }
    /// 3 per level vertex, the last level bake
    pub fn level_normal_ptr(&self, l: u32) -> *const f32 {
        level_of(&self.levels, l).map_or(std::ptr::null(), |v| v.normal.as_ptr())
    }
    /// 4 per level vertex (none without UVs), the last level bake
    pub fn level_tangent_ptr(&self, l: u32) -> *const f32 {
        level_of(&self.levels, l).map_or(std::ptr::null(), |v| v.tangent.as_ptr())
    }

    /// the last bake's measurements, cm, in the order of MeasurementPins (measure.rs NAMES)
    pub fn measure(&mut self) -> Vec<f32> {
        self.measurer.full(&self.baker.morphed).iter().map(|m| m * 100.0).collect()
    }

    /// the DNA's measurements from its weights alone (cm, MeasurementPins' order): the same as `measure` after a plain
    /// bake to 1e-3 cm, and right after a street bake too (which poses the bake's own positions)
    pub fn measure_weights(&mut self) -> Vec<f32> {
        self.measurer.from_weights(&self.weights).iter().map(|m| m * 100.0).collect()
    }

    pub fn vertex_count(&self) -> u32 {
        self.baker.topo.vertices() as u32
    }
    pub fn index_count(&self) -> u32 {
        self.baker.topo.tris.len() as u32
    }
    pub fn target_count(&self) -> u32 {
        self.pack.targets.len() as u32
    }
    /// 3 per vertex
    pub fn position_ptr(&self) -> *const f32 {
        self.baker.position.as_ptr()
    }
    /// 3 per vertex
    pub fn normal_ptr(&self) -> *const f32 {
        self.baker.normal.as_ptr()
    }
    /// 4 per vertex (w: handedness)
    pub fn tangent_ptr(&self) -> *const f32 {
        self.baker.tangent.as_ptr()
    }
    /// 2 per vertex
    pub fn uv_ptr(&self) -> *const f32 {
        self.baker.topo.uv.as_ptr()
    }
    /// index_count of them
    pub fn index_ptr(&self) -> *const u32 {
        self.baker.topo.tris.as_ptr()
    }

    /// solve the DNA's pins (body.measurementsLocked, cm); the report (JSON): {ok, converged, worstPct, iterations,
    /// evaluations, before, after (cm, every measurement), changed: [{field, key?, before, after}]}
    pub fn solve(&mut self) -> String {
        let pins: Vec<(usize, f32)> = self
            .dna
            .get("body")
            .and_then(|b| b.get("measurementsLocked"))
            .and_then(Json::obj)
            .map(|kv| kv.iter().filter_map(|(k, v)| Some((solve::measure_index(k)?, v.num()? as f32 / 100.0))).collect())
            .unwrap_or_default();
        let (_, rep) = solve::solve(&self.pack, &mut self.measurer, &self.params, &pins);
        let cm = |a: &[f32; COUNT]| Json::Obj(NAMES.iter().zip(a).map(|(n, m)| (n.to_string(), num(*m as f64 * 100.0))).collect());
        let changed = rep
            .changed
            .iter()
            .map(|(n, a, b)| {
                let mut kv = if n == solve::HEIGHT {
                    vec![("field", Json::Str(n.clone()))]
                } else {
                    vec![("field", Json::Str("body.proportions".into())), ("key", Json::Str(n.clone()))]
                };
                kv.push(("before", num(*a as f64)));
                kv.push(("after", num(*b as f64)));
                obj(kv)
            })
            .collect();
        obj(vec![
            ("ok", Json::Bool(true)),
            ("pins", Json::Num(pins.len() as f64)),
            ("converged", Json::Bool(rep.converged)),
            ("worstPct", num(rep.worst as f64 * 100.0)),
            ("iterations", Json::Num(rep.iterations as f64)),
            ("evaluations", Json::Num(rep.evaluations as f64)),
            ("before", cm(&rep.before)),
            ("after", cm(&rep.after)),
            ("changed", Json::Arr(changed)),
        ])
        .to_string()
    }

    /// what one parameter moves (ADR-0001), at the DNA set last: the number of targets, or −1 for a name not known.
    /// The targets, their weights and rates are then read through the affected_* views.
    pub fn affected(&mut self, name: &str) -> i32 {
        let Some(p) = param(name) else { return -1 };
        let a = morph::affected(&self.pack, &self.params, &p);
        self.aff_ids.clear();
        self.aff_w.clear();
        self.aff_d.clear();
        for (t, w, d) in &a.targets {
            self.aff_ids.push(*t);
            self.aff_w.push(*w);
            self.aff_d.push(*d);
        }
        self.aff_scale = [a.scale, a.d_scale];
        a.targets.len() as i32
    }
    pub fn affected_ids_ptr(&self) -> *const u32 {
        self.aff_ids.as_ptr()
    }
    pub fn affected_weights_ptr(&self) -> *const f32 {
        self.aff_w.as_ptr()
    }
    pub fn affected_rates_ptr(&self) -> *const f32 {
        self.aff_d.as_ptr()
    }
    /// the live drag preview for one parameter (ADR-0001 as amended in Phase 4): the DNA set last is baked with the
    /// parameter raised by `up` and lowered by `down` (0: none, at a bound), and the render positions' and normals'
    /// slopes each way are kept, per unit of the parameter; then the DNA itself is baked, so the bake buffers hold it.
    /// A drag of dc shows bake + max(dc, 0)·slope up + min(dc, 0)·slope down: exact for a control (linear), a
    /// secant for a macro, with the stature scale and the floor in it. The hash of the bake
    pub fn live(&mut self, name: &str, up: f32, down: f32) -> Result<u32, String> {
        let p = param(name).ok_or_else(|| format!("no parameter {name}"))?;
        if !(up >= 0.0 && down >= 0.0 && up.is_finite() && down.is_finite()) {
            return Err("live: the steps are 0 or more".into());
        }
        let n = self.baker.position.len();
        self.live.clear();
        self.live.resize(4 * n, 0.0);
        let steps = [up, -down];
        for (k, &d) in steps.iter().enumerate() {
            if d == 0.0 {
                continue;
            }
            let w = morph::weights(&self.pack, &morph::nudge(&self.params, &p, d));
            self.baker.bake(&self.pack, &w);
            self.live[k * n..(k + 1) * n].copy_from_slice(&self.baker.position);
            self.live[(2 + k) * n..(3 + k) * n].copy_from_slice(&self.baker.normal);
        }
        let hash = self.baker.bake(&self.pack, &self.weights);
        for (k, &d) in steps.iter().enumerate() {
            if d == 0.0 {
                continue;
            }
            for i in 0..n {
                self.live[k * n + i] = (self.live[k * n + i] - self.baker.position[i]) / d;
                self.live[(2 + k) * n + i] = (self.live[(2 + k) * n + i] - self.baker.normal[i]) / d;
            }
        }
        Ok(hash)
    }
    /// the live slopes: 4 × 3 floats a render vertex (positions up, positions down, normals up, normals down)
    pub fn live_ptr(&self) -> *const f32 {
        self.live.as_ptr()
    }
    pub fn affected_scale(&self) -> f32 {
        self.aff_scale[0]
    }
    pub fn affected_scale_rate(&self) -> f32 {
        self.aff_scale[1]
    }
}

// the SIMD proof's own read of the correctives (api_simd.rs; feature simdproof, the proof's builds only)
#[cfg(feature = "simdproof")]
#[path = "api_simd.rs"]
mod api_simd;

/// a street bone's map from the body's rest to the street rest, 3 × 4 by rows (x ↦ turn (x − joint) + its street joint)
fn from_rest_of(r: &crate::rig::StreetRest, b: usize) -> [f32; 12] {
    let (t, a, o) = (&r.turn[b], r.at[b], r.own[b]);
    let mut m = [0.0f32; 12];
    for i in 0..3 {
        let row = [t[3 * i], t[3 * i + 1], t[3 * i + 2]];
        m[4 * i..4 * i + 3].copy_from_slice(&row);
        m[4 * i + 3] = o[i] - (row[0] * a[0] + row[1] * a[1] + row[2] * a[2]);
    }
    m
}
