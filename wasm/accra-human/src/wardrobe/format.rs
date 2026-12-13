//! The Wardrobe's formats (Phase A; PROMPT §6, ADR-0018): the registries (src/human/wardrobe/format/registry.json,
//! the same file TypeScript reads), the parts of a garment manifest the fit needs, and a level's buffers (HGLD v1,
//! byte for byte what src/human/wardrobe/format/lod.ts reads and writes).
//!
//! HGLD v1, little-endian: a 64-byte header, then the sections in a fixed order, each on a 4-byte boundary (zero
//! padded). See lod.ts for the table; `layout` computes the same offsets.

use crate::json::{self, Json};
use std::sync::OnceLock;

pub const HGLD_VERSION: u16 = 1;
pub const HEADER: usize = 64;
const UNORM: f32 = 65535.0;

// ---- the registries

pub const REGISTRY_JSON: &str = include_str!("../../../../src/human/wardrobe/format/registry.json");

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Template {
    pub epsilon: f32,
    pub sigma: f32,
    pub radius: f32,
    pub detail: f32,
    pub scale_normal: bool,
    pub inflate: f32,
    pub hide_distance: f32,
    pub relax: u32,
    /// the half-width (m) of the band about the body's midline (x = 0) where a vertex of the torso, neck or head is
    /// bound to both sides at once, blended across the band (bind.rs); 0, the default, binds every vertex to its own
    /// nearest
    pub midline: f32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct OpeningSpec {
    pub name: String,
    /// landmarks and their weights: the opening's centre is their weighted mean
    pub at: Vec<(String, f32)>,
    /// the segment, from one mix of landmarks to another, that passes through the opening (Phase G's matching)
    pub axis: [Vec<(String, f32)>; 2],
}

/// G2: the band of cloth within `width` of an opening takes only `allow`'s bones
#[derive(Clone, Debug, PartialEq)]
pub struct Waistband {
    pub opening: String,
    pub width: f32,
    pub allow: Vec<String>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Zone {
    pub regions: Vec<String>,
    pub allow: Vec<String>,
    /// within `radius` of the landmark, these bones are allowed too
    pub near: Option<(String, f32, Vec<String>)>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FitKind {
    Wrap,
    Landmark,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RigidMode {
    Rigid,
    RigidScaled,
}

#[derive(Clone, Debug, PartialEq)]
pub struct CategorySpec {
    pub name: String,
    pub part: String,
    /// the parts it takes in its slot (Bespoke D9: a dress and a onepiece fill the top and the bottom): `part` when
    /// the registry gives none
    pub fills: Vec<String>,
    /// Bespoke D2: cloth that hangs from a support ring and doesn't follow the legs
    pub hang: bool,
    pub layer: String,
    pub fit: FitKind,
    pub budget: u32,
    pub tuckable: bool,
    pub binds: Vec<String>,
    pub openings: Vec<OpeningSpec>,
    pub rigid: Vec<String>,
    pub rigid_mode: Vec<(String, RigidMode)>,
    /// rigid groups the push-out leaves where the binding puts them (a shoe's sole and heel)
    pub anchored: Vec<String>,
    /// body regions the push-out does not hold the garment's vertices bound to them off the skin (a shoe's toe box)
    pub push_ignore: Vec<String>,
    pub sides: bool,
    pub waistband: Option<Waistband>,
    pub skin_allow: Vec<String>,
    pub zones: Vec<Zone>,
    pub hide_regions: Vec<String>,
    pub hide_margin: f32,
    pub hide_optional: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub struct FitParams {
    pub anchors: usize,
    pub smooth_iterations: u32,
    pub smooth_lambda: f32,
    pub resolve_rounds: u32,
    pub rigid_falloff_rings: u32,
    pub rigid_scale: [f32; 2],
    pub head_scale: [f32; 2],
    pub strain_warn: f32,
    pub strain_fail: f32,
    pub rigid_rms_max: f32,
    pub penetration_rest: f32,
    pub penetration_rom: f32,
    pub detail_energy_min: f32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct SkinParams {
    pub d_max: f32,
    pub theta_max_deg: f32,
    pub influences: usize,
    pub smooth_passes: u32,
    pub cg_tolerance: f64,
    pub cg_max_iterations: u32,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Registry {
    pub version: u32,
    /// (name, from, to, reference age): half-open [from, to)
    pub bands: Vec<(String, f32, f32, f32)>,
    pub levels: Vec<String>,
    /// (name, the people program's colour class number): what a tint slot may take (W15)
    pub tint_classes: Vec<(String, u8)>,
    pub stack: Vec<String>,
    pub attach: Vec<String>,
    pub max_stack: u32,
    pub templates: Vec<(String, Template)>,
    pub fit: FitParams,
    pub skin: SkinParams,
    pub hide_rays: u32,
    pub hide_cone_deg: f32,
    pub hide_opening_margin: f32,
    pub rigid_material_suffix: String,
    pub rigid_max_component_vertices: u32,
    pub rigid_max_component_fraction: f32,
    pub corrective_drop_below: f32,
    /// Bespoke D3: who each line is for
    pub lines: Vec<(String, LineSpec)>,
    /// Bespoke D4: the shapes that make a garment adult-only
    pub adult_only: AdultOnly,
    pub categories: Vec<CategorySpec>,
}

/// a line's garments: the bands they are packed for, the ages they are worn at when the line gives them (the toddler
/// line's under 3), and a half-open sex range (from ≤ sex < below) when it has one
#[derive(Clone, Debug, PartialEq)]
pub struct LineSpec {
    pub bands: Vec<String>,
    /// W11 (7 Dec 2026): years, half-open (from ≤ age < to); a side not given is open
    pub ages: Option<(f32, f32)>,
    pub sex_from: Option<f32>,
    pub sex_below: Option<f32>,
}

/// a shape that makes a recipe adult-only: its block, and a parameter's values (none: the block always is)
#[derive(Clone, Debug, PartialEq)]
pub struct AdultShape {
    pub name: String,
    pub blocks: Vec<String>,
    pub param: Option<String>,
    pub is: Vec<String>,
}

/// Bespoke D4 (registry.json adultOnly)
#[derive(Clone, Debug, PartialEq)]
pub struct AdultOnly {
    pub categories: Vec<String>,
    pub shapes: Vec<AdultShape>,
    pub slit_name: String,
    pub slit_blocks: Vec<String>,
    /// the parameters a slit is read by: its side, its height (a share of the skirt's length) and the skirt's length
    pub slit_side: String,
    pub slit_height: String,
    pub slit_length: String,
    /// a slit whose top is above this drop is adult-only
    pub slit_above: f32,
    pub drop: Vec<(String, f32)>,
    pub lengths: Vec<(String, String)>,
}

fn num(j: &Json, k: &str) -> Result<f64, String> {
    j.get(k).and_then(Json::num).ok_or_else(|| format!("registry: {k} is not a number"))
}
fn f(j: &Json, k: &str) -> Result<f32, String> {
    num(j, k).map(|x| x as f32)
}
fn boolean(j: &Json, k: &str) -> bool {
    matches!(j.get(k), Some(Json::Bool(true)))
}
fn strs(j: Option<&Json>) -> Vec<String> {
    j.and_then(Json::arr).map(|a| a.iter().filter_map(|x| x.str().map(String::from)).collect()).unwrap_or_default()
}
/// [[landmark, weight], ...]
fn mix(j: Option<&Json>) -> Vec<(String, f32)> {
    j.and_then(Json::arr)
        .unwrap_or(&[])
        .iter()
        .filter_map(|p| match p.arr() {
            Some([l, w]) => Some((l.str()?.to_string(), w.num()? as f32)),
            _ => None,
        })
        .collect()
}
fn pair(j: &Json, k: &str) -> Result<[f32; 2], String> {
    let a = j.get(k).and_then(Json::arr).ok_or_else(|| format!("registry: {k} is not a pair"))?;
    match a {
        [x, y] => Ok([x.num().unwrap_or(f64::NAN) as f32, y.num().unwrap_or(f64::NAN) as f32]),
        _ => Err(format!("registry: {k} is not a pair")),
    }
}

impl Registry {
    pub fn parse(text: &str) -> Result<Registry, String> {
        let j = json::parse(text).map_err(|e| format!("registry: {} at {}", e.what, e.at))?;
        let bands = j
            .get("bands")
            .and_then(Json::arr)
            .ok_or("registry: no bands")?
            .iter()
            .map(|b| Ok((b.get("name").and_then(Json::str).ok_or("registry: a band has no name")?.to_string(), f(b, "from")?, f(b, "to")?, f(b, "reference")?)))
            .collect::<Result<Vec<_>, String>>()?;
        let layers = j.get("layers").ok_or("registry: no layers")?;
        let mut templates = Vec::new();
        for (name, t) in j.get("templates").and_then(Json::obj).ok_or("registry: no templates")? {
            templates.push((
                name.clone(),
                Template {
                    epsilon: f(t, "epsilon")?,
                    sigma: f(t, "sigma")?,
                    radius: f(t, "radius")?,
                    detail: f(t, "detail")?,
                    scale_normal: boolean(t, "scaleNormal"),
                    inflate: f(t, "inflate")?,
                    hide_distance: f(t, "hideDistance")?,
                    relax: num(t, "relax")? as u32,
                    midline: t.get("midline").and_then(Json::num).unwrap_or(0.0) as f32,
                },
            ));
        }
        let fj = j.get("fit").ok_or("registry: no fit")?;
        let fit = FitParams {
            anchors: num(fj, "anchors")? as usize,
            smooth_iterations: num(fj, "smoothIterations")? as u32,
            smooth_lambda: f(fj, "smoothLambda")?,
            resolve_rounds: num(fj, "resolveRounds")? as u32,
            rigid_falloff_rings: num(fj, "rigidFalloffRings")? as u32,
            rigid_scale: pair(fj, "rigidScale")?,
            head_scale: pair(fj, "headScale")?,
            strain_warn: f(fj, "strainWarn")?,
            strain_fail: f(fj, "strainFail")?,
            rigid_rms_max: f(fj, "rigidRmsMax")?,
            penetration_rest: f(fj, "penetrationRest")?,
            penetration_rom: f(fj, "penetrationRom")?,
            detail_energy_min: f(fj, "detailEnergyMin")?,
        };
        let sj = j.get("skinTransfer").ok_or("registry: no skinTransfer")?;
        let skin = SkinParams {
            d_max: f(sj, "dMax")?,
            theta_max_deg: f(sj, "thetaMax")?,
            influences: num(sj, "influences")? as usize,
            smooth_passes: num(sj, "smoothPasses")? as u32,
            cg_tolerance: num(sj, "cgTolerance")?,
            cg_max_iterations: num(sj, "cgMaxIterations")? as u32,
        };
        let hj = j.get("hide").ok_or("registry: no hide")?;
        let rj = j.get("rigid").ok_or("registry: no rigid")?;
        let mut categories = Vec::new();
        for (name, c) in j.get("categories").and_then(Json::obj).ok_or("registry: no categories")? {
            let openings = c
                .get("openings")
                .and_then(Json::arr)
                .unwrap_or(&[])
                .iter()
                .map(|o| {
                    let axis = o.get("axis").and_then(Json::arr).unwrap_or(&[]);
                    OpeningSpec {
                        name: o.get("name").and_then(Json::str).unwrap_or("").to_string(),
                        at: mix(o.get("at")),
                        axis: [mix(axis.first()), mix(axis.get(1))],
                    }
                })
                .collect();
            let skin_j = c.get("skin").ok_or_else(|| format!("registry: {name} has no skin"))?;
            let zones = skin_j
                .get("zones")
                .and_then(Json::arr)
                .unwrap_or(&[])
                .iter()
                .map(|z| Zone {
                    regions: strs(z.get("regions")),
                    allow: strs(z.get("allow")),
                    near: z.get("near").map(|n| (n.get("at").and_then(Json::str).unwrap_or("").to_string(), n.get("radius").and_then(Json::num).unwrap_or(0.0) as f32, strs(n.get("allow")))),
                })
                .collect();
            let rigid_mode = c
                .get("rigidMode")
                .and_then(Json::obj)
                .unwrap_or(&[])
                .iter()
                .map(|(k, v)| (k.clone(), if v.str() == Some("rigidScaled") { RigidMode::RigidScaled } else { RigidMode::Rigid }))
                .collect();
            let hide = c.get("hide");
            let part = c.get("part").and_then(Json::str).unwrap_or("").to_string();
            let fills = if c.get("fills").is_some() { strs(c.get("fills")) } else { vec![part.clone()] };
            categories.push(CategorySpec {
                name: name.clone(),
                part,
                fills,
                hang: boolean(c, "hang"),
                layer: c.get("layer").and_then(Json::str).ok_or_else(|| format!("registry: {name} has no layer"))?.to_string(),
                fit: if c.get("fit").and_then(Json::str) == Some("landmark") { FitKind::Landmark } else { FitKind::Wrap },
                budget: num(c, "budget")? as u32,
                tuckable: boolean(c, "tuckable"),
                binds: strs(c.get("binds")),
                openings,
                rigid: strs(c.get("rigid")),
                rigid_mode,
                anchored: strs(c.get("anchored")),
                push_ignore: strs(c.get("pushIgnore")),
                sides: boolean(c, "sides"),
                waistband: c.get("waistband").map(|w| Waistband {
                    opening: w.get("opening").and_then(Json::str).unwrap_or("").to_string(),
                    width: w.get("width").and_then(Json::num).unwrap_or(0.0) as f32,
                    allow: strs(w.get("allow")),
                }),
                skin_allow: strs(skin_j.get("allow")),
                zones,
                hide_regions: strs(hide.and_then(|h| h.get("regions"))),
                hide_margin: hide.and_then(|h| h.get("margin")).and_then(Json::num).unwrap_or(0.0) as f32,
                hide_optional: hide.map(|h| boolean(h, "optional")).unwrap_or(false),
            });
        }
        let lines = j
            .get("lines")
            .and_then(Json::obj)
            .ok_or("registry: no lines")?
            .iter()
            .filter(|(k, _)| k != "//")
            .map(|(k, l)| (k.clone(), LineSpec { bands: strs(l.get("bands")), ages: ages_of(l.get("ages")), sex_from: l.get("sexFrom").and_then(Json::num).map(|x| x as f32), sex_below: l.get("sexBelow").and_then(Json::num).map(|x| x as f32) }))
            .collect();
        let aj = j.get("adultOnly").ok_or("registry: no adultOnly")?;
        let sl = aj.get("slit").ok_or("registry: adultOnly has no slit")?;
        let st = |k: &str| sl.get(k).and_then(Json::str).unwrap_or("").to_string();
        let adult_only = AdultOnly {
            categories: strs(aj.get("categories")),
            shapes: aj
                .get("shapes")
                .and_then(Json::arr)
                .unwrap_or(&[])
                .iter()
                .map(|x| AdultShape { name: x.get("name").and_then(Json::str).unwrap_or("").to_string(), blocks: strs(x.get("blocks")), param: x.get("param").and_then(Json::str).map(String::from), is: strs(x.get("is")) })
                .collect(),
            slit_name: st("name"),
            slit_blocks: strs(sl.get("blocks")),
            slit_side: st("side"),
            slit_height: st("height"),
            slit_length: st("length"),
            slit_above: f(sl, "above")?,
            drop: aj.get("drop").and_then(Json::obj).unwrap_or(&[]).iter().filter_map(|(k, v)| Some((k.clone(), v.num()? as f32))).collect(),
            lengths: aj.get("lengths").and_then(Json::obj).unwrap_or(&[]).iter().filter_map(|(k, v)| Some((k.clone(), v.str()?.to_string()))).collect(),
        };
        Ok(Registry {
            version: num(&j, "version")? as u32,
            bands,
            levels: strs(j.get("levels")),
            tint_classes: j.get("tintClasses").and_then(Json::obj).ok_or("registry: no tintClasses")?.iter().map(|(k, v)| (k.clone(), v.num().unwrap_or(0.0) as u8)).collect(),
            stack: strs(layers.get("stack")),
            attach: strs(layers.get("attach")),
            max_stack: num(layers, "maxStack")? as u32,
            templates,
            fit,
            skin,
            hide_rays: num(hj, "rays")? as u32,
            hide_cone_deg: f(hj, "coneDeg")?,
            hide_opening_margin: f(hj, "openingMargin")?,
            rigid_material_suffix: rj.get("materialSuffix").and_then(Json::str).unwrap_or("_rigid").to_string(),
            rigid_max_component_vertices: num(rj, "maxComponentVertices")? as u32,
            rigid_max_component_fraction: f(rj, "maxComponentFraction")?,
            corrective_drop_below: f(j.get("correctives").ok_or("registry: no correctives")?, "dropBelow")?,
            lines,
            adult_only,
            categories,
        })
    }

    /// the band a body of this age is in (registry.ts bandOf; an age that is not a number is the infant's, as Outfit
    /// treats it)
    pub fn band_of(&self, age: f32) -> &str {
        if !age.is_finite() {
            return &self.bands[0].0;
        }
        for (name, from, to, _) in &self.bands {
            if age >= *from && age < *to {
                return name;
            }
        }
        if age < 0.0 { &self.bands[0].0 } else { &self.bands[self.bands.len() - 1].0 }
    }

    /// Bespoke D4: the adult-only shape a garment has (by its category, or its recipe's block and parameters), or
    /// none; registry.ts adultShape. A shape it can't read counts as adult-only
    pub fn adult_shape(&self, category: &str, recipe: Option<&(String, Vec<(String, Json)>)>) -> Option<String> {
        let a = &self.adult_only;
        if a.categories.iter().any(|c| c == category) {
            return Some(format!("a {category}"));
        }
        let (block, params) = recipe?;
        let param = |k: &str| params.iter().find(|(n, _)| n == k).map(|x| &x.1);
        for s in &a.shapes {
            if !s.blocks.iter().any(|b| b == block) {
                continue;
            }
            match &s.param {
                None => return Some(s.name.clone()),
                Some(p) => {
                    if let Some(Json::Str(v)) = param(p) {
                        if s.is.iter().any(|x| x == v) {
                            return Some(s.name.clone());
                        }
                    }
                }
            }
        }
        if a.slit_blocks.iter().any(|b| b == block) {
            let side = param(&a.slit_side);
            if side.is_some() && side != Some(&Json::Str("none".into())) {
                let at = match param(&a.slit_length) {
                    Some(Json::Str(l)) => a.lengths.iter().find(|(k, _)| k == l).map(|x| x.1.as_str()),
                    _ => None,
                };
                let hem = at.and_then(|at| a.drop.iter().find(|(k, _)| k == at).map(|x| x.1));
                let h = match param(&a.slit_height) {
                    Some(Json::Num(h)) => *h as f32,
                    _ => f32::NAN,
                };
                match hem {
                    Some(hem) if (0.0..=1.0).contains(&h) => {
                        if h > 0.0 && hem * (1.0 - h) < a.slit_above {
                            return Some(a.slit_name.clone());
                        }
                    }
                    _ => return Some(format!("{} (its length or height unread)", a.slit_name)),
                }
            }
        }
        None
    }

    /// the age range a garment is worn at: its own, else its line's (the toddler line's under 3), else none (any age)
    pub fn ages_for(&self, m: &Manifest) -> Option<(f32, f32)> {
        m.ages.or_else(|| m.line.as_ref().and_then(|line| self.lines.iter().find(|(n, _)| n == line)).and_then(|(_, l)| l.ages))
    }

    /// why a garment can't be worn by this body, or none when it can (registry.ts unwearable, the same rule; the
    /// Bespoke check compares them):
    /// - W11: an age range set (the garment's own, else its line's) is kept; with none any age wears it, fitted to the
    ///   body (Kobina, 7 Dec 2026: "unless a piece of clothing has age range set, any human at any age should be able
    ///   to wear it. resized to fit their body size"). Until then it was the bands the garment was packed for;
    /// - D3: a line is one of the registry's, and its sex range where it gives one (none since ADR-0035);
    /// - D4: an adult-only shape is never worn under 18 (nor at an age that is not a number).
    pub fn unwearable(&self, m: &Manifest, age: f32, sex: f32) -> Option<String> {
        // (NaN is in no range: the comparisons are false)
        if let Some((from, to)) = self.ages_for(m) {
            if !(age >= from && age < to) {
                return Some(format!("made for {}, not {age} (W11)", ages_text(from, to)));
            }
        }
        if let Some(line) = &m.line {
            let Some(l) = self.lines.iter().find(|(n, _)| n == line).map(|x| &x.1) else {
                return Some(format!("an unknown line {line} (D3)"));
            };
            if l.sex_from.is_some_and(|from| !(sex >= from)) || l.sex_below.is_some_and(|below| !(sex < below)) {
                return Some(format!("the {line} line is not for sex {sex} (D3)"));
            }
        }
        if super::base_layer_required(age) {
            if let Some(shape) = self.adult_shape(&m.category, m.recipe.as_ref()) {
                return Some(format!("{shape} is adult-only, and the body is {age} (D4)"));
            }
        }
        None
    }

    pub fn category(&self, name: &str) -> Option<&CategorySpec> {
        self.categories.iter().find(|c| c.name == name)
    }
    pub fn template(&self, name: &str) -> Option<&Template> {
        self.templates.iter().find(|(n, _)| n == name).map(|(_, t)| t)
    }
    pub fn stacks(&self, layer: &str) -> bool {
        self.stack.iter().any(|l| l == layer)
    }
}

/// an age range as registry.json and garment.json give it ({ from?, to? }, years): (from, to), a side not given open
fn ages_of(j: Option<&Json>) -> Option<(f32, f32)> {
    let j = j?;
    let from = j.get("from").and_then(Json::num).map_or(0.0, |x| x as f32);
    let to = j.get("to").and_then(Json::num).map_or(f32::INFINITY, |x| x as f32);
    Some((from, to))
}

/// a range in words: "under 3", "18 and over", "3 to 9" (registry.ts agesText)
fn ages_text(from: f32, to: f32) -> String {
    if !to.is_finite() {
        format!("{from} and over")
    } else if from <= 0.0 {
        format!("under {to}")
    } else {
        format!("{from} to {}", to.ceil() - 1.0)
    }
}

/// the registry, parsed once
pub fn registry() -> &'static Registry {
    static R: OnceLock<Registry> = OnceLock::new();
    R.get_or_init(|| Registry::parse(REGISTRY_JSON).expect("registry.json"))
}

/// registry.json as Rust read it, keys sorted and the comment left out (the check compares it with TypeScript's)
pub fn registry_canonical() -> String {
    fn sort(j: &Json) -> Json {
        match j {
            Json::Arr(a) => Json::Arr(a.iter().map(sort).collect()),
            Json::Obj(o) => {
                let mut kv: Vec<(String, Json)> = o.iter().filter(|(k, _)| k != "//").map(|(k, v)| (k.clone(), sort(v))).collect();
                kv.sort_by(|a, b| a.0.cmp(&b.0));
                Json::Obj(kv)
            }
            x => x.clone(),
        }
    }
    sort(&json::parse(REGISTRY_JSON).expect("registry.json")).to_string()
}

// ---- the manifest, as the fit reads it

#[derive(Clone, Debug, PartialEq)]
pub struct RigidGroupSpec {
    pub id: u8,
    pub name: String,
    pub mode: RigidMode,
}

#[derive(Clone, Debug, PartialEq)]
pub struct OpeningDef {
    pub name: String,
    pub loop_ids: Vec<u32>,
    pub landmark: String,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Manifest {
    pub id: String,
    pub version: String,
    pub category: String,
    pub layer: String,
    pub age_bands: Vec<String>,
    pub fit_template: String,
    pub tuckable: bool,
    pub default_tucked: bool,
    /// heelHeight, ballSoleThickness, toeStiffness
    pub heel: Option<[f32; 3]>,
    /// bridgeAnchor, hingeL, hingeR, templeTipL, templeTipR
    pub eyewear: Option<[u32; 5]>,
    pub rigid_groups: Vec<RigidGroupSpec>,
    pub openings: Vec<OpeningDef>,
    /// (name, material index, colour class number, default)
    pub tint_slots: Vec<(String, u32, u8, [f32; 3])>,
    pub lods: Vec<(String, String, u32, u32)>,
    /// the reference's sex (authoredOn.sex: 0.5 when it gives none; Bespoke D5)
    pub authored_sex: f32,
    /// Bespoke D3: who it is for
    pub line: Option<String>,
    /// W11 (7 Dec 2026): the ages it is worn at when it sets them, years, half-open (over its line's); none, any age
    pub ages: Option<(f32, f32)>,
    /// Bespoke D8: its recipe's block and parameters (what D4's shapes read)
    pub recipe: Option<(String, Vec<(String, Json)>)>,
}

impl Manifest {
    pub fn parse(text: &str) -> Result<Manifest, String> {
        let j = json::parse(text).map_err(|e| format!("manifest: {} at {}", e.what, e.at))?;
        let s = |k: &str| j.get(k).and_then(Json::str).map(String::from).ok_or_else(|| format!("manifest: {k} is missing"));
        let v = num(&j, "schemaVersion").map_err(|_| "manifest: schemaVersion is missing".to_string())?;
        if v != 1.0 {
            return Err(format!("manifest: schemaVersion {v}, this reads 1"));
        }
        let reg = registry();
        let category = s("category")?;
        let spec = reg.category(&category).ok_or_else(|| format!("manifest: unknown category {category}"))?;
        let layer = s("layer")?;
        if reg.stacks(&spec.layer) && !reg.stacks(&layer) || !reg.stacks(&spec.layer) && layer != spec.layer {
            return Err(format!("manifest: a {category} is not worn on {layer}"));
        }
        let fit_template = s("fitTemplate")?;
        if reg.template(&fit_template).is_none() {
            return Err(format!("manifest: unknown fit template {fit_template}"));
        }
        let age_bands = strs(j.get("ageBands"));
        if age_bands.is_empty() || age_bands.iter().any(|b| !reg.bands.iter().any(|(n, ..)| n == b)) {
            return Err("manifest: ageBands".into());
        }
        let opt = j.get("options");
        let heel = j.get("heel").map(|h| [f(h, "heelHeight").unwrap_or(0.0), f(h, "ballSoleThickness").unwrap_or(0.0), f(h, "toeStiffness").unwrap_or(0.0)]);
        let eyewear = j.get("eyewear").map(|e| {
            let g = |k: &str| e.get(k).and_then(Json::num).unwrap_or(0.0) as u32;
            [g("bridgeAnchor"), g("hingeL"), g("hingeR"), g("templeTipL"), g("templeTipR")]
        });
        let rigid_groups = j
            .get("rigidGroups")
            .and_then(Json::arr)
            .unwrap_or(&[])
            .iter()
            .map(|g| RigidGroupSpec {
                id: g.get("id").and_then(Json::num).unwrap_or(0.0) as u8,
                name: g.get("name").and_then(Json::str).unwrap_or("").to_string(),
                mode: if g.get("mode").and_then(Json::str) == Some("rigidScaled") { RigidMode::RigidScaled } else { RigidMode::Rigid },
            })
            .collect();
        let openings = j
            .get("openings")
            .and_then(Json::arr)
            .unwrap_or(&[])
            .iter()
            .map(|o| OpeningDef {
                name: o.get("name").and_then(Json::str).unwrap_or("").to_string(),
                loop_ids: o.get("loopVertexIds").and_then(Json::arr).unwrap_or(&[]).iter().filter_map(|x| x.num().map(|x| x as u32)).collect(),
                landmark: o.get("landmark").and_then(Json::str).unwrap_or("").to_string(),
            })
            .collect();
        let mut tint_slots = Vec::new();
        for t in j.get("tintSlots").and_then(Json::arr).unwrap_or(&[]) {
            let d = t.get("default").and_then(Json::arr).unwrap_or(&[]);
            let c = |i: usize| d.get(i).and_then(Json::num).unwrap_or(0.0) as f32;
            let class = t.get("class").and_then(Json::str).unwrap_or("");
            let class = reg.tint_classes.iter().find(|(k, _)| k == class).map(|x| x.1).ok_or_else(|| format!("manifest: a tint slot's class {class} is not one of the street's (W15)"))?;
            tint_slots.push((t.get("name").and_then(Json::str).unwrap_or("").to_string(), t.get("materialIndex").and_then(Json::num).unwrap_or(0.0) as u32, class, [c(0), c(1), c(2)]));
        }
        let lods = j
            .get("lods")
            .and_then(Json::arr)
            .unwrap_or(&[])
            .iter()
            .map(|l| {
                (
                    l.get("level").and_then(Json::str).unwrap_or("").to_string(),
                    l.get("file").and_then(Json::str).unwrap_or("").to_string(),
                    l.get("vertexCount").and_then(Json::num).unwrap_or(0.0) as u32,
                    l.get("triangleCount").and_then(Json::num).unwrap_or(0.0) as u32,
                )
            })
            .collect::<Vec<_>>();
        if lods.first().map(|l| l.0.as_str()) != Some("editor") {
            return Err("manifest: the first level is the editor's".into());
        }
        let line = j.get("line").and_then(Json::str).map(String::from);
        let ages = ages_of(j.get("ages"));
        if let Some(l) = &line {
            if !reg.lines.iter().any(|(n, _)| n == l) {
                return Err(format!("manifest: unknown line {l}"));
            }
        }
        let recipe = match j.get("recipe") {
            None => None,
            Some(r) => Some((
                r.get("block").and_then(Json::str).ok_or("manifest: a recipe names its block")?.to_string(),
                r.get("params").and_then(Json::obj).ok_or("manifest: a recipe has its params")?.to_vec(),
            )),
        };
        let authored_sex = j.get("authoredOn").and_then(|a| a.get("sex")).and_then(Json::num).map_or(0.5, |x| x as f32);
        if !(0.0..=1.0).contains(&authored_sex) {
            return Err("manifest: authoredOn.sex is 0..1".into());
        }
        Ok(Manifest {
            authored_sex,
            line,
            ages,
            recipe,
            id: s("id")?,
            version: s("version")?,
            category,
            layer,
            age_bands,
            fit_template,
            tuckable: opt.map(|o| boolean(o, "tuckable")).unwrap_or(false),
            default_tucked: opt.map(|o| boolean(o, "defaultTucked")).unwrap_or(false),
            heel,
            eyewear,
            rigid_groups,
            openings,
            tint_slots,
            lods,
        })
    }
}

// ---- a level's buffers (HGLD v1)

/// a level's corrective with this bit set in its id is the garment's own for that body key (ADR-0030: fitted at tool
/// time, added to the body's carried across); without it, the reference body's whole corrective for the key
pub const OWN_CORRECTIVE: u32 = 0x8000_0000;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Corrective {
    pub body_corrective_id: u32,
    pub vertex_ids: Vec<u32>,
    pub deltas: Vec<f32>,
}

/// HGLD flags (ADR-0024): a level placed by the landmarks (eyewear, §7.11): no anchors, nothing binds it; the
/// runtime places it (WardrobeEyewear) and skins it to the head
pub const FLAG_PLACED: u32 = 1;

/// a garment level, as HGLD v1 holds it (the binding quantised: lod.ts and ADR-0018)
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Lod {
    pub level: u8,
    pub anchors: u8,
    pub influences: u8,
    pub skeleton: u8,
    pub cage_triangles: u32,
    pub body_triangles: u32,
    pub rigid_groups: u16,
    pub offset_scale: f32,
    pub detail_scale: f32,
    pub body_check: u32,
    pub flags: u32,
    pub positions: Vec<f32>,
    pub normals: Vec<f32>,
    pub uvs: Vec<f32>,
    pub indices: Vec<u32>,
    pub cage_tri: Vec<u16>,
    pub bary: Vec<u16>,
    pub local_offset: Vec<i16>,
    pub anchor_weight: Vec<u16>,
    pub detail: Vec<i16>,
    pub bone_index: Vec<u16>,
    pub bone_weight: Vec<f32>,
    pub rigid_group: Vec<u8>,
    pub inner_cage: Vec<f32>,
    pub outer_cage: Vec<f32>,
    pub body_hide_mask: Vec<u32>,
    pub correctives: Vec<Corrective>,
}

const fn pad4(x: usize) -> usize {
    (x + 3) & !3
}

/// every section's byte offset (lod.ts `lodLayout`), and the whole length
pub fn layout(n: usize, t: usize, k: usize, i: usize, cv: usize, bt: usize, corr: &[usize]) -> ([usize; 15], Vec<usize>, usize) {
    let sizes = [12 * n, 12 * n, 8 * n, 12 * t, 2 * k * n, 4 * k * n, 6 * k * n, 2 * k * n, 6 * n, 2 * i * n, 4 * i * n, n, 12 * cv, 12 * cv, 4 * bt.div_ceil(32)];
    let mut at = HEADER;
    let mut o = [0usize; 15];
    for (s, size) in sizes.iter().enumerate() {
        o[s] = at;
        at = pad4(at + size);
    }
    let mut c = Vec::with_capacity(corr.len());
    for m in corr {
        c.push(at);
        at = pad4(at + 8 + 16 * m);
    }
    (o, c, at)
}

fn u16_at(b: &[u8], o: usize) -> u16 {
    u16::from_le_bytes([b[o], b[o + 1]])
}
fn u32_at(b: &[u8], o: usize) -> u32 {
    u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]])
}
fn f32_at(b: &[u8], o: usize) -> f32 {
    f32::from_bits(u32_at(b, o))
}

impl Lod {
    pub fn vertices(&self) -> usize {
        self.positions.len() / 3
    }

    pub fn read(b: &[u8]) -> Result<Lod, String> {
        if b.len() < HEADER || &b[0..4] != b"HGLD" {
            return Err("garment level: not HGLD".into());
        }
        let version = u16_at(b, 4);
        if version != HGLD_VERSION {
            return Err(format!("garment level: HGLD v{version}, this reads v{HGLD_VERSION}"));
        }
        let (k, i) = (b[6] as usize, b[7] as usize);
        let (n, t, cv, ct) = (u32_at(b, 8) as usize, u32_at(b, 12) as usize, u32_at(b, 16) as usize, u32_at(b, 20));
        let (bt, c) = (u32_at(b, 24) as usize, u32_at(b, 28) as usize);
        if u32_at(b, 52) as usize != b.len() {
            return Err("garment level: its length is not the header's".into());
        }
        let (_, _, mut at) = layout(n, t, k, i, cv, bt, &[]);
        let mut ms = Vec::with_capacity(c);
        for _ in 0..c {
            if at + 8 > b.len() {
                return Err("garment level: correctives run past the end".into());
            }
            let m = u32_at(b, at + 4) as usize;
            ms.push(m);
            at = pad4(at + 8 + 16 * m);
        }
        let (o, co, end) = layout(n, t, k, i, cv, bt, &ms);
        if end != b.len() {
            return Err("garment level: its sections do not fill it".into());
        }
        let f32s = |o: usize, len: usize| (0..len).map(|j| f32_at(b, o + 4 * j)).collect::<Vec<f32>>();
        let u16s = |o: usize, len: usize| (0..len).map(|j| u16_at(b, o + 2 * j)).collect::<Vec<u16>>();
        let i16s = |o: usize, len: usize| (0..len).map(|j| u16_at(b, o + 2 * j) as i16).collect::<Vec<i16>>();
        let u32s = |o: usize, len: usize| (0..len).map(|j| u32_at(b, o + 4 * j)).collect::<Vec<u32>>();
        let lod = Lod {
            level: b[32],
            anchors: k as u8,
            influences: i as u8,
            skeleton: b[33],
            cage_triangles: ct,
            body_triangles: bt as u32,
            rigid_groups: u16_at(b, 34),
            offset_scale: f32_at(b, 36),
            detail_scale: f32_at(b, 40),
            body_check: u32_at(b, 44),
            flags: u32_at(b, 48),
            positions: f32s(o[0], 3 * n),
            normals: f32s(o[1], 3 * n),
            uvs: f32s(o[2], 2 * n),
            indices: u32s(o[3], 3 * t),
            cage_tri: u16s(o[4], k * n),
            bary: u16s(o[5], 2 * k * n),
            local_offset: i16s(o[6], 3 * k * n),
            anchor_weight: u16s(o[7], k * n),
            detail: i16s(o[8], 3 * n),
            bone_index: u16s(o[9], i * n),
            bone_weight: f32s(o[10], i * n),
            rigid_group: b[o[11]..o[11] + n].to_vec(),
            inner_cage: f32s(o[12], 3 * cv),
            outer_cage: f32s(o[13], 3 * cv),
            body_hide_mask: u32s(o[14], bt.div_ceil(32)),
            correctives: co
                .iter()
                .zip(&ms)
                .map(|(&at, &m)| Corrective { body_corrective_id: u32_at(b, at), vertex_ids: u32s(at + 8, m), deltas: f32s(at + 8 + 4 * m, 3 * m) })
                .collect(),
        };
        if let Some(v) = lod.rigid_group.iter().position(|&g| g as u16 > lod.rigid_groups) {
            return Err(format!("garment level: vertex {v} is in rigid group {} of {}", lod.rigid_group[v], lod.rigid_groups));
        }
        if lod.indices.iter().any(|&x| x as usize >= n) {
            return Err("garment level: an index is past the vertices".into());
        }
        if lod.cage_tri.iter().any(|&x| x as u32 >= ct) {
            return Err("garment level: an anchor is past the cage".into());
        }
        Ok(lod)
    }

    pub fn write(&self) -> Vec<u8> {
        let (n, t, k, i) = (self.vertices(), self.indices.len() / 3, self.anchors as usize, self.influences as usize);
        let (cv, bt) = (self.inner_cage.len() / 3, self.body_triangles as usize);
        let ms: Vec<usize> = self.correctives.iter().map(|c| c.vertex_ids.len()).collect();
        let (o, co, end) = layout(n, t, k, i, cv, bt, &ms);
        let mut b = vec![0u8; end];
        b[0..4].copy_from_slice(b"HGLD");
        let put16 = |b: &mut [u8], o: usize, x: u16| b[o..o + 2].copy_from_slice(&x.to_le_bytes());
        let put32 = |b: &mut [u8], o: usize, x: u32| b[o..o + 4].copy_from_slice(&x.to_le_bytes());
        put16(&mut b, 4, HGLD_VERSION);
        b[6] = self.anchors;
        b[7] = self.influences;
        put32(&mut b, 8, n as u32);
        put32(&mut b, 12, t as u32);
        put32(&mut b, 16, cv as u32);
        put32(&mut b, 20, self.cage_triangles);
        put32(&mut b, 24, self.body_triangles);
        put32(&mut b, 28, self.correctives.len() as u32);
        b[32] = self.level;
        b[33] = self.skeleton;
        put16(&mut b, 34, self.rigid_groups);
        put32(&mut b, 36, self.offset_scale.to_bits());
        put32(&mut b, 40, self.detail_scale.to_bits());
        put32(&mut b, 44, self.body_check);
        put32(&mut b, 48, self.flags);
        put32(&mut b, 52, end as u32);
        let f32s = |b: &mut [u8], o: usize, a: &[f32]| a.iter().enumerate().for_each(|(j, x)| b[o + 4 * j..o + 4 * j + 4].copy_from_slice(&x.to_bits().to_le_bytes()));
        let u32s = |b: &mut [u8], o: usize, a: &[u32]| a.iter().enumerate().for_each(|(j, x)| b[o + 4 * j..o + 4 * j + 4].copy_from_slice(&x.to_le_bytes()));
        let u16s = |b: &mut [u8], o: usize, a: &[u16]| a.iter().enumerate().for_each(|(j, x)| b[o + 2 * j..o + 2 * j + 2].copy_from_slice(&x.to_le_bytes()));
        let i16s = |b: &mut [u8], o: usize, a: &[i16]| a.iter().enumerate().for_each(|(j, x)| b[o + 2 * j..o + 2 * j + 2].copy_from_slice(&x.to_le_bytes()));
        f32s(&mut b, o[0], &self.positions);
        f32s(&mut b, o[1], &self.normals);
        f32s(&mut b, o[2], &self.uvs);
        u32s(&mut b, o[3], &self.indices);
        u16s(&mut b, o[4], &self.cage_tri);
        u16s(&mut b, o[5], &self.bary);
        i16s(&mut b, o[6], &self.local_offset);
        u16s(&mut b, o[7], &self.anchor_weight);
        i16s(&mut b, o[8], &self.detail);
        u16s(&mut b, o[9], &self.bone_index);
        f32s(&mut b, o[10], &self.bone_weight);
        b[o[11]..o[11] + n].copy_from_slice(&self.rigid_group);
        f32s(&mut b, o[12], &self.inner_cage);
        f32s(&mut b, o[13], &self.outer_cage);
        u32s(&mut b, o[14], &self.body_hide_mask);
        for (c, &at) in self.correctives.iter().zip(&co) {
            put32(&mut b, at, c.body_corrective_id);
            put32(&mut b, at + 4, c.vertex_ids.len() as u32);
            u32s(&mut b, at + 8, &c.vertex_ids);
            f32s(&mut b, at + 8 + 4 * c.vertex_ids.len(), &c.deltas);
        }
        b
    }
}

// ---- the binding's quantisation (lod.ts `bindingScales`, `quantiseBinding`)

/// a binding in floats: K anchors a vertex (cage triangle, barycentrics alpha and beta, offset in the anchor's frame,
/// weight), and the detail (§7.3) a vertex
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Binding {
    pub anchors: usize,
    pub cage_tri: Vec<u32>,
    pub bary: Vec<f32>,
    pub local_offset: Vec<f32>,
    pub anchor_weight: Vec<f32>,
    pub detail: Vec<f32>,
}

/// the offset and detail scales: the largest magnitude over i16's range, never 0, rounded to f32 as lod.ts does
pub fn binding_scales(b: &Binding) -> (f32, f32) {
    let mo = b.local_offset.iter().fold(0.0f64, |m, &x| m.max((x as f64).abs()));
    let md = b.detail.iter().fold(0.0f64, |m, &x| m.max((x as f64).abs()));
    ((mo.max(1e-6) / 32767.0) as f32, (md.max(1e-6) / 32767.0) as f32)
}

/// floats to HGLD's integers (round half away from zero, as JavaScript's Math.round does for these non-negative
/// and symmetric cases: ties are rounded up, toward +infinity, on both sides); the anchor weights sum to 65535
pub fn quantise_binding(b: &Binding, offset_scale: f32, detail_scale: f32) -> (Vec<u16>, Vec<u16>, Vec<i16>, Vec<u16>, Vec<i16>) {
    // Math.round: floor(x + 0.5), in f64 (the TypeScript side computes in doubles)
    let round = |x: f64| (x + 0.5).floor();
    let k = b.anchors;
    let n = if k == 0 { 0 } else { b.anchor_weight.len() / k };
    let cage_tri = b.cage_tri.iter().map(|&x| x as u16).collect();
    let bary = b.bary.iter().map(|&x| round(x as f64 * UNORM as f64).clamp(0.0, 65535.0) as u16).collect();
    let off = b.local_offset.iter().map(|&x| round(x as f64 / offset_scale as f64).clamp(-32767.0, 32767.0) as i16).collect();
    let det = b.detail.iter().map(|&x| round(x as f64 / detail_scale as f64).clamp(-32767.0, 32767.0) as i16).collect();
    let mut w = vec![0u16; k * n];
    for v in 0..n {
        let (mut sum, mut best) = (0i64, 0usize);
        for a in 0..k {
            let q = round(b.anchor_weight[v * k + a] as f64 * UNORM as f64).clamp(0.0, 65535.0) as u16;
            w[v * k + a] = q;
            sum += q as i64;
            if q > w[v * k + best] {
                best = a;
            }
        }
        w[v * k + best] = (w[v * k + best] as i64 + 65535 - sum).max(0) as u16;
    }
    (cage_tri, bary, off, w, det)
}

impl Lod {
    /// the binding decoded (what the fit reads), anchor weights renormalised
    pub fn binding(&self) -> Binding {
        let k = self.anchors as usize;
        let mut w: Vec<f32> = self.anchor_weight.iter().map(|&x| x as f32 / UNORM).collect();
        for v in 0..w.len() / k.max(1) {
            let s: f32 = w[v * k..v * k + k].iter().sum();
            if s > 0.0 {
                w[v * k..v * k + k].iter_mut().for_each(|x| *x /= s);
            }
        }
        Binding {
            anchors: k,
            cage_tri: self.cage_tri.iter().map(|&x| x as u32).collect(),
            bary: self.bary.iter().map(|&x| x as f32 / UNORM).collect(),
            local_offset: self.local_offset.iter().map(|&x| x as f32 * self.offset_scale).collect(),
            anchor_weight: w,
            detail: self.detail.iter().map(|&x| x as f32 * self.detail_scale).collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_registry_parses_and_names_every_category() {
        let r = registry();
        assert_eq!(r.categories.len(), 13);
        for c in ["top.longSleeve", "top.shortSleeve", "top.sleeveless", "bottom.shorts", "bottom.trousers", "headwear.hat", "eyewear", "footwear", "base.top", "base.bottom", "bottom.skirt", "dress", "onepiece"] {
            assert!(r.category(c).is_some(), "{c}");
        }
        // Bespoke D9: a dress and a onepiece fill the top and the bottom; the rest their own part
        assert_eq!(r.category("dress").unwrap().fills, ["top", "bottom"]);
        assert_eq!(r.category("onepiece").unwrap().fills, ["top", "bottom"]);
        assert_eq!(r.category("bottom.skirt").unwrap().fills, ["bottom"]);
        // D9: no budget over a top's and a bottom's together
        let most = r.category("top.longSleeve").unwrap().budget + r.category("bottom.trousers").unwrap().budget;
        assert!(r.categories.iter().all(|c| c.budget <= most));
        assert_eq!(r.lines.iter().map(|l| l.0.as_str()).collect::<Vec<_>>(), ["toddler", "unisex", "women", "men"]);
        assert_eq!(r.template("regular").unwrap().epsilon, 0.005);
        assert_eq!(r.fit.anchors, 4);
        assert_eq!(r.bands.iter().map(|b| b.0.as_str()).collect::<Vec<_>>(), ["infant", "child", "teen", "adult"]);
        // the bands are the crate's own (wardrobe::AgeBand)
        for (k, (_, from, _, reference)) in r.bands.iter().enumerate() {
            assert_eq!(*from, super::super::BAND_START[k]);
            assert_eq!(*reference, super::super::REFERENCE_AGE[k]);
        }
    }

    /// a manifest with a line and a recipe, as Bespoke packs one
    fn bespoke(category: &str, bands: &str, line: &str, block: &str, params: &str) -> Manifest {
        let layer = registry().category(category).unwrap().layer.clone();
        let t = format!(
            r#"{{"schemaVersion":1,"id":"bespoke/x","name":"X","version":"1","category":"{category}","layer":"{layer}","ageBands":[{bands}],"fitTemplate":"regular","authoredOn":{{"band":"adult","bodyBundleVersion":"1"}},"line":"{line}","recipe":{{"schema":1,"block":"{block}","params":{{{params}}}}},"options":{{}},"rigidGroups":[],"openings":[],"tintSlots":[],"materials":[{{"name":"main","baseColor":[1,1,1]}}],"simulation":"none","lods":[{{"level":"editor","file":"x.hgld","vertexCount":3,"triangleCount":1}}],"license":{{"source":"adam","licence":"CC0-1.0","author":"adam"}}}}"#
        );
        Manifest::parse(&t).unwrap()
    }

    #[test]
    fn wearable_follows_the_age_range_the_line_and_the_shape() {
        let r = registry();
        let all = r#""child","teen","adult""#;
        let tee = bespoke("top.shortSleeve", all, "unisex", "bodice", r#""neck":"crew","sleeve":"short","hem":"hip""#);
        // no age range set: any age wears it, fitted to the body (Kobina, 7 Dec 2026), whatever bands it is packed for
        for (age, sex) in [(1.0, 0.5), (6.0, 0.0), (14.0, 1.0), (30.0, 0.5), (90.0, 0.0), (f32::NAN, 0.5)] {
            assert_eq!(r.unwearable(&tee, age, sex), None, "{age} {sex}");
        }
        // every line on any body (ADR-0035) and at any age: the line is the cut
        let women = bespoke("top.sleeveless", r#""teen","adult""#, "women", "bodice", r#""neck":"crew","sleeve":"none","hem":"hip","back":"closed""#);
        let men = bespoke("top.sleeveless", r#""teen","adult""#, "men", "bodice", r#""neck":"crew","sleeve":"none","hem":"hip""#);
        for sex in [0.0, 0.4999, 0.5, 1.0] {
            for age in [2.0, 6.0, 14.0, 30.0] {
                assert_eq!(r.unwearable(&women, age, sex), None, "women at {age}, {sex}");
                assert_eq!(r.unwearable(&men, age, sex), None, "men at {age}, {sex}");
            }
        }
        // W11: the toddler line's ages (under 3), and a garment's own range over its line's
        let onesie = bespoke("onepiece", r#""infant""#, "toddler", "onesie", r#""sleeve":"short","legs":"none","ease":"regular""#);
        assert_eq!(r.unwearable(&onesie, 0.0, 0.5), None);
        assert_eq!(r.unwearable(&onesie, 2.999, 0.5), None);
        for age in [3.0, 6.0, 30.0, f32::NAN] {
            assert!(r.unwearable(&onesie, age, 0.5).is_some_and(|w| w.ends_with("(W11)")), "a onesie at {age}");
        }
        let mut big = onesie.clone();
        big.ages = Some((0.0, 10.0));
        assert_eq!(r.unwearable(&big, 6.0, 0.5), None, "its own range over its line's");
        let mut grown = tee.clone();
        grown.ages = Some((18.0, f32::INFINITY));
        assert!(r.unwearable(&grown, 17.0, 0.5).is_some_and(|w| w.ends_with("(W11)")));
        assert_eq!(r.unwearable(&grown, 18.0, 0.5), None);
        // D4: the shapes under 18, at 17.999 and at an age that is not a number; never at 18
        let crop = bespoke("top.sleeveless", r#""adult""#, "women", "bodice", r#""neck":"crew","sleeve":"none","hem":"crop""#);
        let mut crop_teen = crop.clone();
        crop_teen.age_bands = vec!["teen".into(), "adult".into()];
        assert!(r.unwearable(&crop_teen, 17.999, 0.0).is_some_and(|w| w.ends_with("(D4)")));
        assert!(r.unwearable(&crop_teen, f32::NAN, 0.0).is_some());
        assert_eq!(r.unwearable(&crop_teen, 18.0, 0.0), None);
        // slits: a knee skirt's 20 % slit tops out under mid-thigh (2 × 0.8 = 1.6), 30 % over it (1.4)
        let skirt = |p: &str| r.adult_shape("bottom.skirt", bespoke("bottom.skirt", r#""teen","adult""#, "women", "skirt", p).recipe.as_ref());
        assert_eq!(skirt(r#""length":"knee","slit":"left","slitHeight":0.2"#), None);
        assert!(skirt(r#""length":"knee","slit":"left","slitHeight":0.3"#).is_some());
        assert_eq!(skirt(r#""length":"knee","slit":"none","slitHeight":0.9"#), None);
        assert!(skirt(r#""length":"mini","slit":"none""#).is_some());
        assert!(skirt(r#""length":"knee","slit":"left","slitHeight":"high""#).is_some(), "an unread height is adult-only");
        assert!(r.adult_shape("base.top", None).is_some() && r.adult_shape("top.shortSleeve", None).is_none());
    }

    fn sample(n: usize, k: usize) -> Lod {
        let s = |i: usize| ((i * 2654435761) % 1000) as f32 / 1000.0 - 0.5;
        Lod {
            level: 0,
            anchors: k as u8,
            influences: 4,
            skeleton: 1,
            cage_triangles: 3000,
            body_triangles: 26756,
            rigid_groups: 2,
            offset_scale: 1e-5,
            detail_scale: 2e-6,
            body_check: 891310221,
            flags: 3,
            positions: (0..3 * n).map(s).collect(),
            normals: (0..3 * n).map(|i| s(i + 7)).collect(),
            uvs: (0..2 * n).map(|i| s(i + 3)).collect(),
            indices: (0..3 * (n - 2)).map(|i| (i / 3 + i % 3) as u32).collect(),
            cage_tri: (0..k * n).map(|i| (i % 3000) as u16).collect(),
            bary: (0..2 * k * n).map(|i| (i * 31 % 65536) as u16).collect(),
            local_offset: (0..3 * k * n).map(|i| (i as i32 * 37 % 65535 - 32767) as i16).collect(),
            anchor_weight: (0..k * n).map(|i| (i * 13 % 65536) as u16).collect(),
            detail: (0..3 * n).map(|i| (i as i32 * 11 % 65535 - 32767) as i16).collect(),
            bone_index: (0..4 * n).map(|i| (i % 48) as u16).collect(),
            bone_weight: (0..4 * n).map(|i| s(i + 5) + 0.5).collect(),
            rigid_group: (0..n).map(|i| (i % 3) as u8).collect(),
            inner_cage: (0..3 * 1502).map(|i| s(i + 1)).collect(),
            outer_cage: (0..3 * 1502).map(|i| s(i + 2)).collect(),
            body_hide_mask: (0..26756usize.div_ceil(32)).map(|i| (i as u32).wrapping_mul(2654435761)).collect(),
            correctives: vec![Corrective { body_corrective_id: 7, vertex_ids: vec![1, 5, 9], deltas: (0..9).map(|i| s(i + 9)).collect() }, Corrective { body_corrective_id: 12, vertex_ids: vec![], deltas: vec![] }],
        }
    }

    #[test]
    fn a_level_round_trips_byte_for_byte() {
        for n in [3usize, 5, 17, 101] {
            let lod = sample(n, 4);
            let bytes = lod.write();
            assert_eq!(bytes.len() % 4, 0);
            let back = Lod::read(&bytes).unwrap();
            assert_eq!(back, lod);
            assert_eq!(back.write(), bytes);
        }
        // the binding (cageTri to detail) is 62 bytes a vertex at K = 4 (§13.1: at most 64)
        let n = 1000;
        let (o, _, _) = layout(n, 1, 4, 4, 0, 0, &[]);
        assert_eq!(o[9] - o[4], 62 * n);
    }

    #[test]
    fn a_broken_level_is_refused() {
        let mut bytes = sample(5, 4).write();
        assert!(Lod::read(&bytes[..bytes.len() - 4]).is_err());
        bytes[0] = b'X';
        assert!(Lod::read(&bytes).is_err());
        let mut lod = sample(5, 4);
        lod.indices[0] = 99;
        assert!(Lod::read(&lod.write()).is_err());
        let mut lod = sample(5, 4);
        lod.rigid_group[0] = 9;
        assert!(Lod::read(&lod.write()).is_err());
    }

    #[test]
    fn quantised_bindings_keep_their_precision_and_sum() {
        let n = 50;
        let k = 4;
        let s = |i: usize| ((i * 2654435761) % 10007) as f32 / 10007.0;
        let mut b = Binding { anchors: k, cage_tri: (0..k * n).map(|i| (i % 3000) as u32).collect(), bary: (0..2 * k * n).map(|i| s(i) * 0.5).collect(), local_offset: (0..3 * k * n).map(|i| (s(i + 1) - 0.5) * 0.12).collect(), anchor_weight: vec![0.0; k * n], detail: (0..3 * n).map(|i| (s(i + 2) - 0.5) * 0.01).collect() };
        for v in 0..n {
            let w: Vec<f32> = (0..k).map(|a| s(v * k + a + 3) + 0.01).collect();
            let t: f32 = w.iter().sum();
            for a in 0..k {
                b.anchor_weight[v * k + a] = w[a] / t;
            }
        }
        let (os, ds) = binding_scales(&b);
        let (ct, ba, lo, aw, de) = quantise_binding(&b, os, ds);
        for v in 0..n {
            assert_eq!(aw[v * k..v * k + k].iter().map(|&x| x as u32).sum::<u32>(), 65535);
        }
        let lod = Lod { anchors: k as u8, cage_tri: ct, bary: ba, local_offset: lo, anchor_weight: aw, detail: de, offset_scale: os, detail_scale: ds, ..Default::default() };
        let back = lod.binding();
        let err = |a: &[f32], b: &[f32]| a.iter().zip(b).fold(0.0f32, |m, (x, y)| m.max((x - y).abs()));
        assert!(err(&back.local_offset, &b.local_offset) <= os * 0.5 + 1e-9);
        assert!(err(&back.detail, &b.detail) <= ds * 0.5 + 1e-9);
        assert!(err(&back.bary, &b.bary) <= 0.5 / 65535.0 + 1e-7);
        assert!(err(&back.anchor_weight, &b.anchor_weight) < 1e-4);
    }

    #[test]
    fn a_manifest_is_read_and_a_wrong_one_refused() {
        let ok = r#"{"schemaVersion":1,"id":"test/tee","name":"Tee","version":"1","category":"top.shortSleeve","layer":"inner","ageBands":["adult","teen"],"fitTemplate":"regular","authoredOn":{"band":"adult","bodyBundleVersion":"1"},"options":{"tuckable":true},"rigidGroups":[{"id":1,"name":"button.1","mode":"rigid"}],"openings":[{"name":"neck","loopVertexIds":[1,2,3],"landmark":"neck"}],"tintSlots":[{"name":"main","materialIndex":0,"class":"TOP","default":[0.5,0.5,0.5]}],"materials":[{"name":"main","baseColor":[1,1,1]}],"simulation":"none","lods":[{"level":"editor","file":"tee.editor.hgld","vertexCount":3,"triangleCount":1}],"license":{"source":"adam","licence":"CC0-1.0","author":"adam"}}"#;
        let m = Manifest::parse(ok).unwrap();
        assert_eq!(m.category, "top.shortSleeve");
        assert!(m.tuckable && !m.default_tucked);
        assert_eq!(m.rigid_groups[0].id, 1);
        assert_eq!(m.tint_slots[0].2, 1);
        for (from, to) in [("\"layer\":\"inner\"", "\"layer\":\"head\""), ("\"fitTemplate\":\"regular\"", "\"fitTemplate\":\"baggy\""), ("\"category\":\"top.shortSleeve\"", "\"category\":\"cape\""), ("\"schemaVersion\":1", "\"schemaVersion\":2"), ("\"level\":\"editor\"", "\"level\":\"near\""), ("\"class\":\"TOP\"", "\"class\":\"PRINT\"")] {
            assert!(Manifest::parse(&ok.replace(from, to)).is_err(), "{to}");
        }
    }
}
