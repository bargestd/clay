//! The body pack (public/data/v1/npc/human/, written by tools/human/import_makehuman.py and calibrate_age.py), loaded
//! from bytes the caller fetched: the manifest (`human.json`), the age calibration (`calibration.json`), the base mesh
//! (`base.bin`, HBAS) and the target bundles (`targets/*.htgt`, in the manifest's order). Everything is checked
//! against everything else once, here: each bundle against the base's count and checksum, each target's factors,
//! each control's and preset's references. The bake then indexes without checks.

use std::sync::Arc;

use crate::htgt::{self, Store};
use crate::json::{self, Json};
use crate::schema::FACE_REGIONS;

/// the macro axes a target's name can carry (MakeHuman's factors)
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Axis {
    Gender = 0,
    Age,
    Muscle,
    Weight,
    Height,
    Proportions,
    Cup,
    Firmness,
}
pub const AXES: usize = 8;
pub const NO_FACTOR: u8 = u8::MAX;

/// a factor's values, by axis: the value's index is what a target stores
const AXIS_VALUES: [(&str, &[&str]); AXES] = [
    ("gender", &["female", "male"]),
    ("age", &["baby", "child", "young", "old"]),
    ("muscle", &["min", "average", "max"]),
    ("weight", &["min", "average", "max"]),
    ("height", &["min", "max"]),
    ("proportions", &["uncommon", "ideal"]),
    ("cup", &["min", "average", "max"]),
    ("firmness", &["min", "average", "max"]),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Group {
    Face,
    Proportions,
    Regional,
}

#[derive(Debug, PartialEq)]
pub enum PackError {
    Json(&'static str),
    Base(&'static str),
    Bundle(usize, htgt::Error),
    Mismatch(String),
}

impl From<json::ParseError> for PackError {
    fn from(_: json::ParseError) -> Self {
        PackError::Json("not JSON")
    }
}

pub struct Base {
    pub n: usize,
    /// metres, Clay's axes, [x, y, z] per vertex
    pub pos: Vec<f32>,
    /// four vertex indices per face; a triangle's fourth is 0xFFFF
    pub faces: Vec<[u16; 4]>,
    pub face_uv: Vec<[u16; 4]>,
    pub uv: Vec<f32>,
    pub group: Vec<u8>,
    pub check: u32,
    /// the render order (flag 1, tools/human/render_order.mjs; empty: none): per render vertex, the one it is in the
    /// numbering by first use (bake.rs Topology::new), the body's `order_body` first, then the face's parts'
    pub order: Vec<u32>,
    pub order_body: usize,
}

pub const NO_CORNER: u16 = 0xFFFF;
/// HBAS flags: a render order follows the face groups (tools/human/hbas.py)
pub const FLAG_RENDER_ORDER: u16 = 1;

/// HBAS v1 (tools/human/hbas.py)
pub fn read_base(b: &[u8]) -> Result<Base, PackError> {
    const HEADER: usize = 24;
    if b.len() < HEADER || &b[0..4] != b"HBAS" {
        return Err(PackError::Base("not HBAS"));
    }
    let u16_at = |p: usize| u16::from_le_bytes([b[p], b[p + 1]]);
    let u32_at = |p: usize| u32::from_le_bytes([b[p], b[p + 1], b[p + 2], b[p + 3]]);
    if u16_at(4) != 1 {
        return Err(PackError::Base("not HBAS v1"));
    }
    let (n, f, m, check) = (u32_at(8) as usize, u32_at(12) as usize, u32_at(16) as usize, u32_at(20));
    let need = HEADER + 12 * n + 16 * f + 8 * m + f;
    if b.len() < need || n > NO_CORNER as usize {
        return Err(PackError::Base("short or too many vertices"));
    }
    let mut p = HEADER;
    let f32s = |p: usize, k: usize| -> Vec<f32> { (0..k).map(|i| f32::from_bits(u32_at(p + 4 * i))).collect() };
    let pos = f32s(p, 3 * n);
    p += 12 * n;
    let quads = |p: usize| -> Vec<[u16; 4]> {
        (0..f).map(|i| [u16_at(p + 8 * i), u16_at(p + 8 * i + 2), u16_at(p + 8 * i + 4), u16_at(p + 8 * i + 6)]).collect()
    };
    let faces = quads(p);
    p += 8 * f;
    let face_uv = quads(p);
    p += 8 * f;
    let uv = f32s(p, 2 * m);
    p += 8 * m;
    let group = b[p..p + f].to_vec();
    for (fv, fu) in faces.iter().zip(&face_uv) {
        for k in 0..4 {
            let (a, c) = (fv[k], fu[k]);
            if (a == NO_CORNER) != (c == NO_CORNER) || (k < 3 && a == NO_CORNER) {
                return Err(PackError::Base("a face's corners and uv corners disagree"));
            }
            if a != NO_CORNER && (a as usize >= n || c as usize >= m) {
                return Err(PackError::Base("a face index past the end"));
            }
        }
    }
    if htgt::base_check(&pos) != check {
        return Err(PackError::Base("positions do not match their checksum"));
    }
    // (the render order: u32 r, u32 the body's, u16[r], after the groups padded to 4; each part a permutation of its
    // own render vertices, the body's of 0..body, the parts' of body..r)
    let (mut order, mut order_body) = (Vec::new(), 0);
    if u16_at(6) & FLAG_RENDER_ORDER != 0 {
        let o = need + (4 - need % 4) % 4;
        if b.len() < o + 8 {
            return Err(PackError::Base("the render order is short"));
        }
        let (r, rb) = (u32_at(o) as usize, u32_at(o + 4) as usize);
        if rb > r || b.len() < o + 8 + 2 * r {
            return Err(PackError::Base("the render order is short"));
        }
        order = (0..r).map(|i| u16_at(o + 8 + 2 * i) as u32).collect();
        let mut seen = vec![false; r];
        for (i, &x) in order.iter().enumerate() {
            let x = x as usize;
            if x >= r || (i < rb) != (x < rb) || seen[x] {
                return Err(PackError::Base("the render order is not a permutation of the body's and the parts'"));
            }
            seen[x] = true;
        }
        order_body = rb;
    }
    Ok(Base { n, pos, faces, face_uv, uv, group, check, order, order_body })
}

/// one target of the pack, by its global id (manifest order, bundle by bundle)
pub struct TargetMeta {
    pub bundle: u16,
    pub index: u32,
    /// a value index per axis, NO_FACTOR when the target doesn't vary along it; all NO_FACTOR for a plain target
    pub factors: [u8; AXES],
    /// its y delta at the crown, sole and menton (stature and head height are linear in the weights)
    pub dy_crown: f32,
    pub dy_sole: f32,
    pub dy_menton: f32,
}

impl TargetMeta {
    pub fn is_macro(&self) -> bool {
        self.factors.iter().any(|&f| f != NO_FACTOR)
    }
    pub fn factor(&self, a: Axis) -> u8 {
        self.factors[a as usize]
    }
}

/// what a face control is (ADR-0009): a MakeHuman shape (none in the manifest), one side's asymmetry, or an identity
/// component (GNM's until the face library)
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ControlKind {
    Shape,
    Asym,
    Identity,
}

pub struct Control {
    pub name: String,
    pub group: Group,
    pub kind: ControlKind,
    /// its range (the manifest's): −1..1, 0..1 one-sided, ±5 for an identity component
    pub lo: f32,
    pub hi: f32,
    /// linear: one target driven by the value itself, either sign (an identity component); else the negative side's
    /// targets by −value, the positive side's by value
    pub linear: bool,
    /// FACE_REGIONS index, for a face control that belongs to a region
    pub region: Option<u8>,
    /// global target ids driven by the negative and the positive side
    pub neg: Vec<u32>,
    pub pos: Vec<u32>,
    pub one_sided: bool,
    /// the vertices any of its targets move, sorted
    pub vertices: Vec<u32>,
}

pub struct Preset {
    pub id: String,
    pub placeholder: bool,
    /// (control index, value), sorted by control
    pub controls: Vec<(u32, f32)>,
    /// its asymmetry pattern over the asym controls (control index, value), scaled by the DNA's face.asymmetry
    pub asym: Vec<(u32, f32)>,
}

#[derive(Clone, Copy, Debug)]
pub struct Anchor {
    pub years: f32,
    pub u: f32,
    pub stature_m: f32,
}

#[derive(Clone)]
pub struct Calibration {
    pub crown: usize,
    pub sole: usize,
    pub menton: usize,
    pub stature_sd: f32,
    pub height_sds: f32,
    pub u_min: f32,
    /// by gender: [female, male]
    pub anchors: [Vec<Anchor>; 2],
}

/// (the files' parts in Arc (Rc in all but name in a wasm build without threads; Arc so the native tests can hold a pack in a static): a faceless Human and one with the face loaded share them, `faceless`; Adam, 13 Dec 2026)
pub struct Pack {
    pub base: Arc<Base>,
    pub bundles: Arc<Vec<Store>>,
    pub targets: Arc<Vec<TargetMeta>>,
    pub names: Arc<Vec<String>>,
    pub controls: Arc<Vec<Control>>,
    pub presets: Arc<Vec<Preset>>,
    pub calib: Calibration,
    /// crown to sole, and crown to menton, on the base (the space the targets were authored in)
    pub base_stature: f32,
    pub base_head: f32,
    /// the manifest's version, compared with a DNA's assetBundleVersion
    pub version: u32,
    /// old control names (a head that once drove several axes at once) and the controls they now drive, sorted by name
    pub aliases: Vec<(String, Vec<u32>)>,
    /// the identity controls, in order (their coefficients are the face space's identity block)
    pub identity: Vec<u32>,
    /// the face's landmarks and parts (face.json, face-parts.bin, face-parts.htgt), once loaded
    pub face: Option<crate::face::Face>,
}

fn bad(what: &'static str) -> PackError {
    PackError::Json(what)
}

fn num(v: Option<&Json>, what: &'static str) -> Result<f64, PackError> {
    v.and_then(Json::num).ok_or(bad(what))
}

fn ids(v: Option<&Json>, total: usize) -> Result<Vec<u32>, PackError> {
    let a = v.and_then(Json::arr).ok_or(bad("a control's targets"))?;
    let mut out = Vec::with_capacity(a.len());
    for x in a {
        let i = x.num().ok_or(bad("a control's target id"))?;
        if i < 0.0 || i.fract() != 0.0 || i as usize >= total {
            return Err(bad("a control's target id is out of range"));
        }
        out.push(i as u32);
    }
    Ok(out)
}

fn index_of(values: &[&str], s: &str) -> Option<u8> {
    values.iter().position(|v| *v == s).map(|i| i as u8)
}

impl Pack {
    pub fn load(manifest: &str, calibration: &str, base: &[u8], bundles: Vec<Vec<u8>>) -> Result<Pack, PackError> {
        let stores = bundles.into_iter().enumerate().map(|(k, b)| Store::new(b).map_err(|e| PackError::Bundle(k, e))).collect::<Result<Vec<_>, _>>()?;
        Pack::load_stores(manifest, calibration, base, stores)
    }

    /// as `load`, the bundles end to end in one buffer (`offsets`: each start, then the end), kept as they are: not
    /// copied out bundle by bundle (13 Dec 2026: a worker held the 33 MB twice while it loaded, and the hole the copy
    /// left stayed in its memory)
    pub fn load_whole(manifest: &str, calibration: &str, base: &[u8], whole: Vec<u8>, offsets: &[u32]) -> Result<Pack, PackError> {
        let whole = Arc::new(whole);
        let stores = offsets
            .windows(2)
            .enumerate()
            .map(|(k, w)| Store::part(&whole, w[0] as usize, w[1] as usize).map_err(|e| PackError::Bundle(k, e)))
            .collect::<Result<Vec<_>, _>>()?;
        Pack::load_stores(manifest, calibration, base, stores)
    }

    fn load_stores(manifest: &str, calibration: &str, base: &[u8], bundles: Vec<Store>) -> Result<Pack, PackError> {
        let man = json::parse(manifest)?;
        let base = read_base(base)?;
        if num(man.get("base").and_then(|b| b.get("check")), "base.check")? as u32 != base.check {
            return Err(PackError::Mismatch("base.bin is not the manifest's".into()));
        }
        let version = num(man.get("version"), "version")? as u32;
        let list = man.get("bundles").and_then(Json::arr).ok_or(bad("bundles"))?;
        if list.len() != bundles.len() {
            return Err(PackError::Mismatch(format!("{} bundles given, the manifest lists {}", bundles.len(), list.len())));
        }
        let mut stores = Vec::with_capacity(bundles.len());
        for (k, s) in bundles.into_iter().enumerate() {
            if s.base_count as usize != base.n || s.base_check != base.check {
                return Err(PackError::Mismatch(format!("bundle {k} was built against another base")));
            }
            stores.push(s);
        }

        let calib = read_calibration(&json::parse(calibration)?, base.n)?;
        let y = |v: usize| base.pos[3 * v + 1];
        let base_stature = y(calib.crown) - y(calib.sole);
        let base_head = y(calib.crown) - y(calib.menton);

        let mut targets = Vec::new();
        let mut names = Vec::new();
        for (k, b) in list.iter().enumerate() {
            let ts = b.get("targets").and_then(Json::arr).ok_or(bad("a bundle's targets"))?;
            if ts.len() != stores[k].len() {
                return Err(PackError::Mismatch(format!("bundle {k}: {} targets in the file, {} in the manifest", stores[k].len(), ts.len())));
            }
            for (i, t) in ts.iter().enumerate() {
                let mut factors = [NO_FACTOR; AXES];
                if let Some(fs) = t.get("factors").and_then(Json::obj) {
                    for (axis, value) in fs {
                        let a = AXIS_VALUES.iter().position(|(n, _)| n == axis).ok_or(bad("an unknown factor axis"))?;
                        factors[a] = index_of(AXIS_VALUES[a].1, value.str().unwrap_or("")).ok_or(bad("an unknown factor value"))?;
                    }
                }
                let tg = stores[k].target(i);
                let dy = |v: usize| tg.find(v).map(|r| tg.delta(r)[1]).unwrap_or(0.0);
                targets.push(TargetMeta {
                    bundle: k as u16,
                    index: i as u32,
                    factors,
                    dy_crown: dy(calib.crown),
                    dy_sole: dy(calib.sole),
                    dy_menton: dy(calib.menton),
                });
                names.push(t.get("name").and_then(Json::str).unwrap_or("").to_string());
            }
        }

        let mut controls = Vec::new();
        for c in man.get("controls").and_then(Json::arr).ok_or(bad("controls"))? {
            let name = c.get("name").and_then(Json::str).ok_or(bad("a control's name"))?.to_string();
            let group = match c.get("group").and_then(Json::str) {
                Some("face") => Group::Face,
                Some("proportions") => Group::Proportions,
                Some("regional") => Group::Regional,
                _ => return Err(bad("a control's group")),
            };
            let region = match c.get("region").and_then(Json::str) {
                Some(r) => Some(FACE_REGIONS.iter().position(|x| *x == r).ok_or(bad("a control's region"))? as u8),
                None => None,
            };
            let neg = ids(c.get("neg"), targets.len())?;
            let pos = ids(c.get("pos"), targets.len())?;
            let range = c.get("range").and_then(Json::arr);
            let lo = range.and_then(|r| r.first()).and_then(Json::num).unwrap_or(0.0);
            let hi = range.and_then(|r| r.get(1)).and_then(Json::num).unwrap_or(1.0);
            let kind = match c.get("kind").and_then(Json::str) {
                None => ControlKind::Shape,
                Some("asym") => ControlKind::Asym,
                Some("identity") => ControlKind::Identity,
                Some(_) => return Err(bad("a control's kind")),
            };
            let linear = c.get("linear").map(|x| *x == Json::Bool(true)).unwrap_or(false);
            if linear && (pos.len() != 1 || !neg.is_empty()) {
                return Err(bad("a linear control drives one target"));
            }
            let mut seen = vec![false; base.n];
            for &t in neg.iter().chain(&pos) {
                let m = &targets[t as usize];
                let tg = stores[m.bundle as usize].target(m.index as usize);
                for k in 0..tg.count {
                    seen[tg.index(k)] = true;
                }
            }
            let vertices = (0..base.n as u32).filter(|&v| seen[v as usize]).collect();
            controls.push(Control { name, group, kind, lo: lo as f32, hi: hi as f32, linear, region, neg, pos, one_sided: lo >= 0.0, vertices });
        }
        if controls.windows(2).any(|w| w[0].name >= w[1].name) {
            return Err(bad("controls must be sorted by name, without repeats"));
        }

        let mut presets = Vec::new();
        for p in man.get("presets").and_then(Json::arr).unwrap_or(&[]) {
            let id = p.get("id").and_then(Json::str).ok_or(bad("a preset's id"))?.to_string();
            let placeholder = p.get("tags").and_then(Json::arr).unwrap_or(&[]).iter().any(|t| t.str() == Some("placeholder"));
            let mut cs = Vec::new();
            for (name, v) in p.get("controls").and_then(Json::obj).unwrap_or(&[]) {
                let c = controls.binary_search_by(|c| c.name.as_str().cmp(name)).map_err(|_| bad("a preset names an unknown control"))?;
                if controls[c].group != Group::Face {
                    return Err(bad("a preset sets a body control"));
                }
                cs.push((c as u32, v.num().ok_or(bad("a preset's value"))? as f32));
            }
            cs.sort_by_key(|x| x.0);
            let mut asym = Vec::new();
            for (name, v) in p.get("asymmetry").and_then(Json::obj).unwrap_or(&[]) {
                let c = controls.binary_search_by(|c| c.name.as_str().cmp(name)).map_err(|_| bad("a preset's asymmetry names an unknown control"))?;
                if controls[c].kind != ControlKind::Asym {
                    return Err(bad("a preset's asymmetry sets a control that is not an asymmetry"));
                }
                asym.push((c as u32, v.num().ok_or(bad("a preset's asymmetry value"))? as f32));
            }
            asym.sort_by_key(|x| x.0);
            presets.push(Preset { id, placeholder, controls: cs, asym });
        }
        if presets.windows(2).any(|w| w[0].id >= w[1].id) {
            return Err(bad("presets must be sorted by id, without repeats"));
        }

        let mut aliases = Vec::new();
        for (old, parts) in man.get("aliases").and_then(Json::obj).unwrap_or(&[]) {
            let mut ids = Vec::new();
            for x in parts.arr().ok_or(bad("an alias's controls"))? {
                let name = x.str().ok_or(bad("an alias's control"))?;
                ids.push(controls.binary_search_by(|c| c.name.as_str().cmp(name)).map_err(|_| bad("an alias names an unknown control"))? as u32);
            }
            if controls.binary_search_by(|c| c.name.as_str().cmp(old)).is_ok() {
                return Err(bad("an alias is also a control's name"));
            }
            aliases.push((old.clone(), ids));
        }
        aliases.sort_by(|a, b| a.0.cmp(&b.0));
        let identity = (0..controls.len() as u32).filter(|&c| controls[c as usize].kind == ControlKind::Identity).collect();
        Ok(Pack {
            base: Arc::new(base),
            bundles: Arc::new(stores),
            targets: Arc::new(targets),
            names: Arc::new(names),
            controls: Arc::new(controls),
            presets: Arc::new(presets),
            calib,
            base_stature,
            base_head,
            version,
            aliases,
            identity,
            face: None,
        })
    }

    /// the pack without its face, its files' parts the same (shared, not copied): a Human on it can load a face of
    /// its own while this one's stays as it is (the wardrobe worker's character, face loaded, beside its references'
    /// faceless Human: one copy of the targets between them, not two)
    pub fn faceless(&self) -> Pack {
        Pack {
            base: self.base.clone(),
            bundles: self.bundles.clone(),
            targets: self.targets.clone(),
            names: self.names.clone(),
            controls: self.controls.clone(),
            presets: self.presets.clone(),
            calib: self.calib.clone(),
            base_stature: self.base_stature,
            base_head: self.base_head,
            version: self.version,
            aliases: self.aliases.clone(),
            identity: self.identity.clone(),
            face: None,
        }
    }

    pub fn control(&self, name: &str) -> Option<usize> {
        self.controls.binary_search_by(|c| c.name.as_str().cmp(name)).ok()
    }

    /// an old name's controls (an alias), if it is one
    pub fn alias(&self, name: &str) -> Option<&[u32]> {
        self.aliases.binary_search_by(|a| a.0.as_str().cmp(name)).ok().map(|k| self.aliases[k].1.as_slice())
    }

    pub fn preset(&self, id: &str) -> Option<usize> {
        self.presets.binary_search_by(|p| p.id.as_str().cmp(id)).ok()
    }

    #[inline]
    pub fn target(&self, t: usize) -> htgt::Target<'_> {
        let m = &self.targets[t];
        self.bundles[m.bundle as usize].target(m.index as usize)
    }
}

fn read_calibration(c: &Json, n: usize) -> Result<Calibration, PackError> {
    let lm = c.get("landmarks").ok_or(bad("calibration.landmarks"))?;
    let vertex = |k: &'static str| -> Result<usize, PackError> {
        let v = num(lm.get(k), k)?;
        if v < 0.0 || v as usize >= n {
            return Err(bad("a landmark past the base"));
        }
        Ok(v as usize)
    };
    let mut anchors: [Vec<Anchor>; 2] = [Vec::new(), Vec::new()];
    for (g, name) in ["female", "male"].iter().enumerate() {
        for a in c.get("anchors").and_then(|x| x.get(name)).and_then(Json::arr).ok_or(bad("calibration.anchors"))? {
            anchors[g].push(Anchor {
                years: num(a.get("years"), "anchor years")? as f32,
                u: num(a.get("u"), "anchor u")? as f32,
                stature_m: (num(a.get("statureCm"), "anchor stature")? / 100.0) as f32,
            });
        }
        if anchors[g].is_empty() || anchors[g].windows(2).any(|w| w[0].years >= w[1].years) {
            return Err(bad("calibration anchors must rise in years"));
        }
    }
    Ok(Calibration {
        crown: vertex("crown")?,
        sole: vertex("sole")?,
        menton: vertex("menton")?,
        stature_sd: num(c.get("statureSd"), "statureSd")? as f32,
        height_sds: num(c.get("heightSds"), "heightSds")? as f32,
        u_min: num(c.get("uMin"), "uMin")? as f32,
        anchors,
    })
}
