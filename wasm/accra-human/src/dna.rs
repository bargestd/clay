//! The `HumanDNA` as the bake reads it, and its compact binary form (PROMPT.md §3: under 4 KB as JSON, under 1 KB as
//! binary). Both walk the schema table (`schema.rs`), so a new field reaches the binary form with no code here.
//!
//! Binary: `HDNA`, u16 schema version, u16 flags (0), then the DNA object in schema order:
//! - a number: u16, quantised over its range (an error of at most range / 131,070, under half the canonical step, so
//!   JSON → binary → JSON gives back the same DNA exactly);
//! - an integer (the seed): u32, or nothing when its range is one value (the version, already in the header);
//! - a boolean or an enum: u8; three numbers: three u16;
//! - an id string (preset ids, slots, garments, pins, tags): one LEB128 code, 2i + 1 for the i-th id already written
//!   (a repeat costs one byte; the table starts with "default" and the schema's group paths, what `pins` holds), else
//!   2·k, then the rest as a string after the k bytes it shares with the id before it;
//! - any other string: a LEB128 length and its UTF-8;
//! - an object: its required fields, then each optional field as a u8 flag and the value when present;
//! - a record or a list: a LEB128 count, then the entries; an enum key is a u8. An id key (a control name) is one
//!   LEB128 code: odd for a name in the dictionary (names.rs; the step from the previous key's place, zigzagged, so
//!   sorted names cost a byte each), even for any other name, front-coded against the key before it;
//! - a reference owned by another system: its declared fields, then a count of the others, each an id-coded key and
//!   its value: 0 and an id-coded string, or 1 and its JSON text.
//!
//! Decoding checks every length and index against what is left, so a hostile or truncated buffer fails cleanly.

use crate::json::{self, Json};
use crate::names;
use crate::schema::{self, Field, Key, Kind, Pat, DNA, FACE_REGIONS, SCHEMA_VERSION};

pub const MAGIC: &[u8; 4] = b"HDNA";

/// what the bake reads from a validated DNA
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Params {
    pub age: f32,
    pub sex: f32,
    pub height: f32,
    pub weight: f32,
    pub muscle: f32,
    pub body_fat: f32,
    /// body.definition, 0 where absent (ADR-0044)
    pub definition: f32,
    /// body.proportions by control name, sorted (as the validator leaves them); the bake resolves each name among the
    /// manifest's proportion controls only, so a name in the wrong record does nothing (and is reported)
    pub proportions: Vec<(String, f32)>,
    /// body.regionalShape, likewise among the regional controls
    pub regional: Vec<(String, f32)>,
    pub preset_blend: Vec<(String, f32)>,
    /// by FACE_REGIONS index
    pub region_blends: Vec<(usize, Vec<(String, f32)>)>,
    pub asymmetry: f32,
    /// face.sculpt: landmark offsets (m, at the base head's size), sorted by landmark id (ADR-0009)
    pub sculpt: Vec<(String, [f32; 3])>,
    /// face.lips in the schema's order (upper volume, upper height, lower volume, lower height, bite, philtrum, bow), 0
    /// where absent: a normal bite (morph.rs NORMAL_BITE)
    pub lips: [f32; 7],
    /// face.shape in the schema's order (nose top, hump, forehead width, forehead height, fat, cheek fat), 0 where absent
    pub shape: [f32; 6],
    /// face.eyeShape, the left eye then the right, each in EYE_FIELDS' order, 0 where absent
    pub eye: [[f32; 9]; 2],
    /// face.earShape, the left ear then the right, each in EAR_FIELDS' order, 0 where absent
    pub ear: [[f32; 7]; 2],
}

/// face.lips' fields, in Params::lips's order
pub const LIP_FIELDS: [&str; 7] = ["upperVolume", "upperHeight", "lowerVolume", "lowerHeight", "bite", "philtrum", "bow"];
/// face.shape's fields, in Params::shape's order
pub const SHAPE_FIELDS: [&str; 6] = ["noseTop", "hump", "foreheadWidth", "foreheadHeight", "fat", "cheekFat"];
/// an eye's fields (face.eyeShape.l, .r), in Params::eye's order
pub const EYE_FIELDS: [&str; 9] = ["open", "height", "width", "up", "apart", "depth", "tilt", "fold", "epicanthus"];
/// an ear's fields (face.earShape.l, .r), in Params::ear's order
pub const EAR_FIELDS: [&str; 7] = ["size", "out", "outTop", "up", "forward", "turn", "lobe"];
/// the sides' keys, in Params::eye's and Params::ear's order
pub const SIDES: [&str; 2] = ["l", "r"];

fn n(v: Option<&Json>, def: f64) -> f32 {
    v.and_then(Json::num).unwrap_or(def) as f32
}

fn weights(v: Option<&Json>) -> Vec<(String, f32)> {
    v.and_then(Json::arr)
        .map(|a| {
            a.iter()
                .filter_map(|p| Some((p.get("presetId")?.str()?.to_string(), p.get("weight")?.num()? as f32)))
                .collect()
        })
        .unwrap_or_default()
}

/// the bake's numbers from a DNA the validator has already passed
pub fn params(dna: &Json) -> Params {
    let body = dna.get("body");
    let b = |k: &str, d: f64| n(body.and_then(|b| b.get(k)), d);
    let record = |name: &str| -> Vec<(String, f32)> {
        let mut out: Vec<(String, f32)> = body
            .and_then(|b| b.get(name))
            .and_then(Json::obj)
            .map(|kv| kv.iter().filter_map(|(k, v)| Some((k.clone(), v.num()? as f32))).collect())
            .unwrap_or_default();
        out.sort_by(|a, b| a.0.cmp(&b.0));
        out
    };
    let face = dna.get("face");
    let mut region_blends = Vec::new();
    if let Some(kv) = face.and_then(|f| f.get("regionBlends")).and_then(Json::obj) {
        for (k, v) in kv {
            if let Some(r) = FACE_REGIONS.iter().position(|x| x == k) {
                region_blends.push((r, weights(Some(v))));
            }
        }
    }
    Params {
        age: b("age", 30.0),
        sex: b("sex", 0.5),
        height: b("height", 0.5),
        weight: b("weight", 0.5),
        muscle: b("muscle", 0.5),
        body_fat: b("bodyFat", 0.5),
        definition: b("definition", 0.0),
        proportions: record("proportions"),
        regional: record("regionalShape"),
        preset_blend: weights(face.and_then(|f| f.get("presetBlend"))),
        region_blends,
        asymmetry: n(face.and_then(|f| f.get("asymmetry")), 0.0),
        sculpt: {
            let mut out: Vec<(String, [f32; 3])> = face
                .and_then(|f| f.get("sculpt"))
                .and_then(Json::obj)
                .map(|kv| {
                    kv.iter()
                        .filter_map(|(k, v)| {
                            let a = v.arr()?;
                            Some((k.clone(), [a.first()?.num()? as f32, a.get(1)?.num()? as f32, a.get(2)?.num()? as f32]))
                        })
                        .collect()
                })
                .unwrap_or_default();
            out.sort_by(|a, b| a.0.cmp(&b.0));
            out
        },
        lips: {
            let l = face.and_then(|f| f.get("lips"));
            LIP_FIELDS.map(|k| n(l.and_then(|l| l.get(k)), 0.0))
        },
        shape: {
            let l = face.and_then(|f| f.get("shape"));
            SHAPE_FIELDS.map(|k| n(l.and_then(|l| l.get(k)), 0.0))
        },
        eye: {
            let e = face.and_then(|f| f.get("eyeShape"));
            SIDES.map(|s| EYE_FIELDS.map(|k| n(e.and_then(|e| e.get(s)).and_then(|e| e.get(k)), 0.0)))
        },
        ear: {
            let e = face.and_then(|f| f.get("earShape"));
            SIDES.map(|s| EAR_FIELDS.map(|k| n(e.and_then(|e| e.get(s)).and_then(|e| e.get(k)), 0.0)))
        },
    }
}

// ---- binary

fn varint(mut x: usize, out: &mut Vec<u8>) {
    loop {
        let b = (x & 0x7f) as u8;
        x >>= 7;
        if x == 0 {
            out.push(b);
            return;
        }
        out.push(b | 0x80);
    }
}

fn quant(x: f64, min: f64, max: f64) -> u16 {
    if max <= min {
        return 0;
    }
    (((x - min) / (max - min)).clamp(0.0, 1.0) * 65535.0).round() as u16
}

fn unquant(q: u16, min: f64, max: f64) -> f64 {
    if max <= min {
        return min;
    }
    // clamped: min + 1.0 * (max - min) can round past max (−0.03 + 0.06), which the validator would then report
    (min + (q as f64 / 65535.0) * (max - min)).clamp(min, max)
}

fn put_bytes(b: &[u8], out: &mut Vec<u8>) {
    varint(b.len(), out);
    out.extend_from_slice(b);
}

fn put_str(s: &str, out: &mut Vec<u8>) {
    put_bytes(s.as_bytes(), out);
}

/// the id table's first entries, before anything is read: "default", then every group path of the schema in schema
/// order ("body", "body.proportions", ... what `pins` holds). Derived from the schema table, so it moves with the
/// schema version, which the binary form checks first.
fn seeds() -> Vec<Vec<u8>> {
    fn walk(fields: &[Field], path: &str, out: &mut Vec<Vec<u8>>) {
        for fd in fields {
            let p = if path.is_empty() { fd.name.to_string() } else { format!("{path}.{}", fd.name) };
            match fd.kind {
                Kind::Obj { fields, .. } | Kind::Ref { fields, .. } => {
                    out.push(p.clone().into_bytes());
                    walk(fields, &p, out);
                }
                Kind::Rec { .. } | Kind::List { .. } => out.push(p.into_bytes()),
                _ => {}
            }
        }
    }
    let mut out = vec![b"default".to_vec()];
    if let Kind::Obj { fields, .. } = &DNA {
        walk(fields, "", &mut out);
    }
    out
}

/// a validated DNA as bytes
pub fn encode(dna: &Json) -> Vec<u8> {
    let mut e = Enc { out: Vec::with_capacity(512), ids: seeds(), prev: Vec::new() };
    e.out.extend_from_slice(MAGIC);
    e.out.extend_from_slice(&(SCHEMA_VERSION as u16).to_le_bytes());
    e.out.extend_from_slice(&0u16.to_le_bytes());
    put(dna, &DNA, &mut e);
    e.out
}

/// how many id strings a back-reference can reach (the seeds included)
const MAX_IDS: usize = 256;

/// the encoder: the bytes, the id strings written so far, and the last one
struct Enc {
    out: Vec<u8>,
    ids: Vec<Vec<u8>>,
    prev: Vec<u8>,
}

fn shared(a: &[u8], b: &[u8]) -> usize {
    a.iter().zip(b).take_while(|(x, y)| x == y).count()
}

fn zigzag(d: i64) -> usize {
    (if d >= 0 { 2 * d } else { -2 * d - 1 }) as usize
}

fn unzigzag(z: usize) -> i64 {
    let z = z as i64;
    if z & 1 == 0 {
        z >> 1
    } else {
        -((z + 1) >> 1)
    }
}

impl Enc {
    /// an extra field's key or string value: coded as an id, without moving the id the next one is front-coded against
    /// (so a list's ids, a garment's say, keep sharing their prefixes across the extras between them)
    fn id_aside(&mut self, s: &str) {
        let prev = std::mem::take(&mut self.prev);
        self.id(s);
        self.prev = prev;
    }

    fn id(&mut self, s: &str) {
        let s = s.as_bytes();
        if let Some(i) = self.ids.iter().position(|x| x == s) {
            varint(2 * i + 1, &mut self.out);
        } else {
            let k = shared(&self.prev, s);
            varint(2 * k, &mut self.out);
            put_bytes(&s[k..], &mut self.out);
            if self.ids.len() < MAX_IDS {
                self.ids.push(s.to_vec());
            }
        }
        self.prev = s.to_vec();
    }
}

fn put(v: &Json, kind: &Kind, e: &mut Enc) {
    match kind {
        Kind::Num { min, max, def, .. } => e.out.extend_from_slice(&quant(v.num().unwrap_or(*def), *min, *max).to_le_bytes()),
        Kind::Int { min, max, .. } if min == max => {}
        Kind::Int { def, .. } => e.out.extend_from_slice(&(v.num().unwrap_or(*def) as u32).to_le_bytes()),
        Kind::Bool { def } => e.out.push(if let Json::Bool(b) = v { *b } else { *def } as u8),
        Kind::Str { def, pat: Pat::Id, .. } => e.id(v.str().unwrap_or(def)),
        Kind::Str { def, .. } => put_str(v.str().unwrap_or(def), &mut e.out),
        Kind::Triple { min, max, def, .. } => {
            for k in 0..3 {
                let x = v.arr().and_then(|a| a.get(k)).and_then(Json::num).unwrap_or(def[k]);
                e.out.extend_from_slice(&quant(x, *min, *max).to_le_bytes());
            }
        }
        Kind::Enum { values, def, .. } => {
            let s = v.str().unwrap_or(def);
            e.out.push(values.iter().position(|x| *x == s).unwrap_or(0) as u8);
        }
        Kind::Obj { fields, .. } => put_fields(v, fields, false, e),
        Kind::Ref { fields, .. } => put_fields(v, fields, true, e),
        Kind::Rec { key, val, .. } => {
            let kv = v.obj().unwrap_or(&[]);
            varint(kv.len(), &mut e.out);
            let (mut prev, mut prev_place): (&[u8], i64) = (&[], -1);
            for (k, x) in kv {
                match key {
                    Key::Id => {
                        match names::place(k) {
                            Some(i) => {
                                varint(2 * zigzag(i as i64 - prev_place - 1) + 1, &mut e.out);
                                prev_place = i as i64;
                            }
                            None => {
                                let n = shared(prev, k.as_bytes());
                                varint(2 * n, &mut e.out);
                                put_bytes(&k.as_bytes()[n..], &mut e.out);
                            }
                        }
                        prev = k.as_bytes();
                    }
                    Key::Enum { values, .. } => e.out.push(values.iter().position(|x| x == k).unwrap_or(0) as u8),
                }
                put(x, val, e);
            }
        }
        Kind::List { item, .. } => {
            let a = v.arr().unwrap_or(&[]);
            varint(a.len(), &mut e.out);
            for x in a {
                put(x, item, e);
            }
        }
    }
}

fn put_fields(v: &Json, fields: &[Field], extra: bool, e: &mut Enc) {
    for fd in fields {
        let x = v.get(fd.name);
        if fd.opt {
            e.out.push(x.is_some() as u8);
            if let Some(x) = x {
                put(x, fd.kind, e);
            }
        } else {
            put(x.unwrap_or(&Json::Null), fd.kind, e);
        }
    }
    if extra {
        let rest: Vec<&(String, Json)> =
            v.obj().unwrap_or(&[]).iter().filter(|(k, _)| !fields.iter().any(|fd| fd.name == k)).collect();
        varint(rest.len(), &mut e.out);
        for (k, x) in rest {
            e.id_aside(k);
            match x {
                Json::Str(s) => {
                    e.out.push(0);
                    e.id_aside(s);
                }
                _ => {
                    e.out.push(1);
                    put_str(&x.to_string(), &mut e.out);
                }
            }
        }
    }
}

struct Reader<'a> {
    b: &'a [u8],
    i: usize,
    /// the id strings read so far, and the last one
    ids: Vec<Vec<u8>>,
    prev: Vec<u8>,
}

type R<T> = Result<T, &'static str>;

impl<'a> Reader<'a> {
    fn take(&mut self, n: usize) -> R<&'a [u8]> {
        if self.b.len() - self.i < n {
            return Err("truncated");
        }
        let s = &self.b[self.i..self.i + n];
        self.i += n;
        Ok(s)
    }
    fn u8(&mut self) -> R<u8> {
        Ok(self.take(1)?[0])
    }
    fn u16(&mut self) -> R<u16> {
        let s = self.take(2)?;
        Ok(u16::from_le_bytes([s[0], s[1]]))
    }
    fn u32(&mut self) -> R<u32> {
        let s = self.take(4)?;
        Ok(u32::from_le_bytes([s[0], s[1], s[2], s[3]]))
    }
    fn varint(&mut self) -> R<usize> {
        let mut x = 0usize;
        for k in 0..5 {
            let b = self.u8()?;
            x |= ((b & 0x7f) as usize) << (7 * k);
            if b & 0x80 == 0 {
                return Ok(x);
            }
        }
        Err("bad length")
    }
    fn str(&mut self) -> R<String> {
        let n = self.varint()?;
        let s = self.take(n)?;
        std::str::from_utf8(s).map(str::to_string).map_err(|_| "bad UTF-8")
    }
    fn id_aside(&mut self) -> R<String> {
        let prev = std::mem::take(&mut self.prev);
        let s = self.id();
        self.prev = prev;
        s
    }
    fn id(&mut self) -> R<String> {
        let code = self.varint()?;
        let s = if code & 1 == 1 {
            self.ids.get(code >> 1).ok_or("bad id reference")?.clone()
        } else {
            let k = code >> 1;
            if k > self.prev.len() {
                return Err("bad id prefix");
            }
            let len = self.varint()?;
            let mut s = self.prev[..k].to_vec();
            s.extend_from_slice(self.take(len)?);
            if self.ids.len() < MAX_IDS {
                self.ids.push(s.clone());
            }
            s
        };
        self.prev = s.clone();
        String::from_utf8(s).map_err(|_| "bad UTF-8")
    }
    fn count(&mut self, max: usize) -> R<usize> {
        let n = self.varint()?;
        if n > max || n > self.b.len() - self.i {
            return Err("count too large");
        }
        Ok(n)
    }
}

/// bytes back to a DNA (to be validated before use, like any other)
pub fn decode(bytes: &[u8]) -> R<Json> {
    let mut r = Reader { b: bytes, i: 0, ids: seeds(), prev: Vec::new() };
    if r.take(4)? != MAGIC {
        return Err("not a DNA");
    }
    if r.u16()? as u32 != SCHEMA_VERSION {
        return Err("another schema version");
    }
    r.u16()?;
    let v = get(&mut r, &DNA)?;
    if r.i != bytes.len() {
        return Err("trailing bytes");
    }
    Ok(v)
}

fn get(r: &mut Reader, kind: &Kind) -> R<Json> {
    Ok(match kind {
        Kind::Num { min, max, .. } => Json::Num(unquant(r.u16()?, *min, *max)),
        Kind::Int { min, max, .. } if min == max => Json::Num(*min),
        Kind::Int { .. } => Json::Num(r.u32()? as f64),
        Kind::Bool { .. } => Json::Bool(r.u8()? != 0),
        Kind::Str { pat: Pat::Id, .. } => Json::Str(r.id()?),
        Kind::Str { .. } => Json::Str(r.str()?),
        Kind::Triple { min, max, .. } => {
            let mut a = Vec::with_capacity(3);
            for _ in 0..3 {
                a.push(Json::Num(unquant(r.u16()?, *min, *max)));
            }
            Json::Arr(a)
        }
        Kind::Enum { values, .. } => Json::Str(values.get(r.u8()? as usize).ok_or("bad enum")?.to_string()),
        Kind::Obj { fields, .. } => get_fields(r, fields, false)?,
        Kind::Ref { fields, .. } => get_fields(r, fields, true)?,
        Kind::Rec { key, val, max } => {
            let n = r.count(*max)?;
            let mut kv = Vec::with_capacity(n);
            let (mut prev, mut prev_place): (Vec<u8>, i64) = (Vec::new(), -1);
            for _ in 0..n {
                let k = match key {
                    Key::Id => {
                        let code = r.varint()?;
                        if code & 1 == 1 {
                            let i = prev_place + 1 + unzigzag(code >> 1);
                            let name = usize::try_from(i).ok().and_then(|i| names::names().get(i)).ok_or("an unknown control name place (a newer dictionary?)")?;
                            prev_place = i;
                            prev = name.as_bytes().to_vec();
                        } else {
                            let k = code >> 1;
                            if k > prev.len() {
                                return Err("bad key prefix");
                            }
                            let len = r.varint()?;
                            prev.truncate(k);
                            prev.extend_from_slice(r.take(len)?);
                        }
                        String::from_utf8(prev.clone()).map_err(|_| "bad UTF-8")?
                    }
                    Key::Enum { values, .. } => values.get(r.u8()? as usize).ok_or("bad enum key")?.to_string(),
                };
                kv.push((k, get(r, val)?));
            }
            Json::Obj(kv)
        }
        Kind::List { item, max } => {
            let n = r.count(*max)?;
            let mut a = Vec::with_capacity(n);
            for _ in 0..n {
                a.push(get(r, item)?);
            }
            Json::Arr(a)
        }
    })
}

fn get_fields(r: &mut Reader, fields: &[Field], extra: bool) -> R<Json> {
    let mut kv = Vec::with_capacity(fields.len());
    for fd in fields {
        if fd.opt && r.u8()? == 0 {
            continue;
        }
        kv.push((fd.name.to_string(), get(r, fd.kind)?));
    }
    if extra {
        let n = r.count(schema::MAX_REF_EXTRA)?;
        for _ in 0..n {
            let k = r.id_aside()?;
            let x = match r.u8()? {
                0 => Json::Str(r.id_aside()?),
                1 => json::parse(&r.str()?).map_err(|_| "bad extra field")?,
                _ => return Err("bad extra field"),
            };
            kv.push((k, x));
        }
    }
    Ok(Json::Obj(kv))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::schema::{validate, validate_text, MAKEUP_LAYERS};

    /// a DNA with something in every part: what an authored character might carry
    pub fn typical() -> String {
        r#"{"schemaVersion":1,"assetBundleVersion":"human-v1","seed":12345,
        "body":{"age":34.5,"sex":0.8,"height":0.62,"weight":0.55,"muscle":0.7,"bodyFat":0.35,
          "proportions":{"armslegs/foot-scale":0.2,"armslegs/lowerarm-scale-vert":-0.1,"measure/measure-neck-circ":0.3,
            "torso/torso-scale-horiz":0.25,"neck/neck-scale-vert":-0.2,"hip/hip-scale-horiz":-0.1},
          "regionalShape":{"stomach/stomach-pregnant":-0.3,"buttocks/buttocks-volume":0.2,"breast/breast-dist":0.1},
          "measurementsLocked":{"height":181,"waist":84}},
        "face":{"presetBlend":[{"presetId":"preset-003","weight":0.5},{"presetId":"preset-011","weight":0.3},
          {"presetId":"preset-014","weight":0.2}],
          "regionBlends":{"nose":[{"presetId":"preset-007","weight":0.6}],"mouth":[{"presetId":"preset-002","weight":0.4}]},
          "sculpt":{"chin":[0,-0.002,0.001],"nose-tip":[0,0,0.003]},"asymmetry":0.15},
        "skin":{"melanin":0.82,"pheomelaninRatio":0.3,"hemoglobin":0.5,"roughness":0.5,"ageDetail":0.4,"freckles":0,
          "moles":{"seed":77,"density":0.2},"blemishes":{"seed":78,"density":0.1},"detailMapSet":"default"},
        "eyes":{"irisColor":[0.25,0.15,0.08],"irisPattern":"default","scleraTint":0.05,"pupil":0.5,"limbalRing":0.6},
        "mouth":{"teethSet":"default","teethColor":0.3,"teethAlignment":0.8,"tongue":"default"},
        "nails":{"length":0.1},
        "hair":{"slot":"coils-short-2","colour":[0.95,0.1,0.05]},"eyebrows":{"slot":"brow-04"},
        "eyelashes":{"slot":"lash-02"},"bodyHair":{"arms":{"density":0.3,"length":0.2}},"colorFromHair":true,
        "pins":["body.proportions"]}"#
            .to_string()
    }

    #[test]
    fn sizes_are_inside_the_targets() {
        let (v, issues) = validate_text(&typical()).unwrap();
        assert!(issues.is_empty(), "{issues:?}");
        let json = v.to_string();
        let bin = encode(&v);
        assert!(json.len() < 4096, "JSON {} bytes", json.len());
        assert!(bin.len() < 1024, "binary {} bytes", bin.len());
    }

    const PROPORTIONS: &[&str] = &[
        "armslegs/foot-scale", "armslegs/foot-scale-depth", "armslegs/foot-scale-horiz", "armslegs/foot-scale-vert",
        "armslegs/foot-trans", "armslegs/hand-fingers-diameter", "armslegs/hand-fingers-distance",
        "armslegs/hand-fingers-length", "armslegs/hand-scale", "armslegs/hand-trans", "armslegs/leg-valgus",
        "armslegs/lowerarm-fat", "armslegs/lowerarm-muscle", "armslegs/lowerarm-scale-depth",
        "armslegs/lowerarm-scale-horiz", "armslegs/lowerarm-scale-vert", "armslegs/lowerleg-fat",
        "armslegs/lowerleg-muscle", "armslegs/lowerleg-scale-depth", "armslegs/lowerleg-scale-horiz",
        "armslegs/lowerleg-scale-vert", "armslegs/lowerlegs-height", "armslegs/upperarm-fat", "armslegs/upperarm-muscle",
        "armslegs/upperarm-scale-depth", "armslegs/upperarm-scale-horiz", "armslegs/upperarm-scale-vert",
        "armslegs/upperarm-shoulder-muscle", "armslegs/upperleg-fat", "armslegs/upperleg-muscle",
        "armslegs/upperleg-scale-depth", "armslegs/upperleg-scale-horiz", "armslegs/upperleg-scale-vert",
        "armslegs/upperlegs-height", "hip/hip-scale-depth", "hip/hip-scale-horiz", "hip/hip-scale-vert", "hip/hip-trans",
        "hip/hip-waist", "measure/measure-ankle-circ",
    ];
    const REGIONAL: &[&str] = &[
        "bodyshapes/bodyshapes-elvs-fem-apple", "bodyshapes/bodyshapes-elvs-fem-full-hourglass",
        "bodyshapes/bodyshapes-elvs-man-trapezoid", "breast/breast-dist", "breast/breast-point", "breast/breast-trans",
        "breast/breast-volume-vert", "breast/nipple-point", "buttocks/buttocks-volume", "pelvis/pelvis-tone",
        "stomach/stomach-navel", "stomach/stomach-pregnant", "stomach/stomach-tone", "breast/size", "breast/firmness",
        "bodyshapes/bodyshapes-elvs-man-apple",
    ];

    /// the most a generated or heavily edited person carries: 40 proportion and 16 regional controls with values that
    /// are not round, 8 global presets, two presets in each of the 8 face regions, 16 sculpt points, all makeup, a
    /// facial hair ref, 8 wardrobe items, a name and 4 tags (real control names from human.json)
    fn heavy() -> Json {
        let v = |i: usize| ((i as f64 * 0.731).sin() * 0.987_654_321).to_string();
        let rec = |names: &[&str], k: usize| {
            names.iter().enumerate().map(|(i, n)| format!("\"{n}\":{}", v(i + k))).collect::<Vec<_>>().join(",")
        };
        let presets = |n: usize, k: usize| {
            (0..n).map(|i| format!("{{\"presetId\":\"preset-{:03}\",\"weight\":{}}}", i + k, v(i + k).trim_start_matches('-')))
                .collect::<Vec<_>>()
                .join(",")
        };
        let regions = FACE_REGIONS.iter().enumerate().map(|(i, r)| format!("\"{r}\":[{}]", presets(2, 20 + 2 * i))).collect::<Vec<_>>();
        let sculpt = (0..16).map(|i| format!("\"landmark-{i:02}\":[0.0012345,-0.0023456,{}]", v(i).parse::<f64>().unwrap() * 0.02))
            .collect::<Vec<_>>();
        let makeup = MAKEUP_LAYERS.iter().map(|m| format!("\"{m}\":{{\"color\":[0.61803,0.31415,0.27182],\"amount\":0.45678}}"))
            .collect::<Vec<_>>();
        let wardrobe = (0..8).map(|i| format!("{{\"id\":\"garment-{i:03}-cotton-shirt\",\"fit\":\"regular\"}}")).collect::<Vec<_>>();
        let text = format!(
            r#"{{"schemaVersion":1,"assetBundleVersion":"human-v1","seed":4000000000,
            "body":{{"age":67.891,"sex":0.123456,"height":0.734567,"weight":0.612345,"muscle":0.456789,"bodyFat":0.398765,
              "proportions":{{{}}},"regionalShape":{{{}}},
              "measurementsLocked":{{"height":181.25,"chest":101.5,"waist":88.75,"hips":99.5,"inseam":81.25,"armLength":61.5,
                "shoulderWidth":44.25,"neck":39.5,"headCircumference":57.25,"handLength":19.5,"footLength":27.25}}}},
            "face":{{"presetBlend":[{}],"regionBlends":{{{}}},"sculpt":{{{}}},"asymmetry":0.234567}},
            "skin":{{"melanin":0.876543,"pheomelaninRatio":0.234567,"hemoglobin":0.545454,"roughness":0.565656,
              "ageDetail":0.676767,"freckles":0.121212,"moles":{{"seed":123456789,"density":0.212121}},
              "blemishes":{{"seed":987654321,"density":0.131313}},"makeup":{{{}}},"detailMapSet":"default"}},
            "eyes":{{"irisColor":[0.251234,0.151234,0.081234],"irisPattern":"crypt-dense","scleraTint":0.051234,"pupil":0.451234,"limbalRing":0.651234}},
            "mouth":{{"teethSet":"default","teethColor":0.351234,"teethAlignment":0.851234,"tongue":"default"}},
            "nails":{{"length":0.151234,"color":[0.81234,0.41234,0.41234]}},
            "hair":{{"slot":"coils-short-2","colour":[0.951234,0.101234,0.051234]}},
            "facialHair":{{"slot":"beard-full-3","colour":[0.951234,0.101234,0.251234]}},
            "eyebrows":{{"slot":"brow-04"}},"eyelashes":{{"slot":"lash-02"}},
            "bodyHair":{{"chest":{{"density":0.31234,"length":0.21234}},"arms":{{"density":0.31234,"length":0.21234}},
              "legs":{{"density":0.41234,"length":0.21234}}}},"colorFromHair":true,
            "wardrobe":[{}],"pins":["body.proportions","face.presetBlend","skin"],
            "name":"Market trader, Makola, 60s","tags":["accra","market","elder","generated"]}}"#,
            rec(PROPORTIONS, 0),
            rec(REGIONAL, 100),
            presets(8, 0),
            regions.join(","),
            sculpt.join(","),
            makeup.join(","),
            wardrobe.join(",")
        );
        let (v, issues) = validate_text(&text).unwrap();
        assert!(issues.is_empty(), "{issues:?}");
        v
    }

    #[test]
    fn sizes_of_typical_and_heavy() {
        let (t, _) = validate_text(&typical()).unwrap();
        let h = heavy();
        let d = crate::schema::default_of(&crate::schema::DNA);
        for (name, v) in [("default", &d), ("typical", &t), ("heavy", &h)] {
            eprintln!("size {name}: JSON {} B, binary {} B", v.to_string().len(), encode(v).len());
        }
        if let Json::Obj(kv) = &h {
            let parts: Vec<String> = kv.iter().map(|(k, x)| format!("{k} {}", Json::Obj(vec![(k.clone(), x.clone())]).to_string().len())).collect();
            eprintln!("size heavy by part (JSON): {}", parts.join(", "));
        }
        // the targets (PROMPT.md §3): an authored character inside both, the heavy profile inside the binary one. The
        // heavy JSON can't be: its shape is the spec's, and its 56 control names and 24 preset entries alone take about
        // 2.5 KB (the schema allows 128 controls a record, so no encoding holds every valid DNA to 4 KB of JSON). A
        // ceiling keeps a regression visible.
        assert!(t.to_string().len() < 4096 && encode(&t).len() < 1024);
        assert!(encode(&h).len() < 1024, "heavy binary {} B", encode(&h).len());
        assert!(h.to_string().len() < 6000, "heavy JSON {} B", h.to_string().len());
        // how many body controls fit inside the targets, on top of the typical character
        let names: Vec<&str> = PROPORTIONS.iter().chain(REGIONAL).copied().collect();
        let (mut fit_json, mut fit_bin) = (0, 0);
        for n in 1..=names.len() {
            let mut d = t.clone();
            if let Json::Obj(top) = &mut d {
                let body = &mut top.iter_mut().find(|(k, _)| k == "body").unwrap().1;
                if let Json::Obj(b) = body {
                    for (rec, list) in [("proportions", &names[..n.min(PROPORTIONS.len())]), ("regionalShape", &names[n.min(PROPORTIONS.len())..n])] {
                        let r = &mut b.iter_mut().find(|(k, _)| k == rec).unwrap().1;
                        *r = Json::Obj(list.iter().enumerate().map(|(i, k)| (k.to_string(), Json::Num(-0.98765 + i as f64 * 0.01))).collect());
                    }
                }
            }
            let (d, _) = validate(&d).unwrap();
            if d.to_string().len() < 4096 {
                fit_json = n;
            }
            if encode(&d).len() < 1024 {
                fit_bin = n;
            }
        }
        eprintln!("size: the targets hold with up to {fit_json} body controls (JSON) and {fit_bin} (binary)");
        assert!(fit_json >= 48 && fit_bin == names.len(), "{fit_json} / {fit_bin}");
    }

    #[test]
    fn binary_round_trips_exactly() {
        for v in [validate_text(&typical()).unwrap().0, heavy()] {
            let bin = encode(&v);
            let (back, issues) = validate(&decode(&bin).unwrap()).unwrap();
            assert!(issues.is_empty(), "{issues:?}");
            // the canonical step is coarser than twice the u16 error: the decoded DNA rounds back to the same one
            assert_eq!(back, v);
            assert_eq!(encode(&back), bin);
        }
    }

    #[test]
    fn decode_refuses_damage() {
        let (v, _) = validate_text(&typical()).unwrap();
        let bin = encode(&v);
        for cut in [0, 3, 7, 20, bin.len() - 1] {
            assert!(decode(&bin[..cut]).is_err(), "cut at {cut}");
        }
        let mut longer = bin.clone();
        longer.push(0);
        assert!(decode(&longer).is_err());
    }
}
