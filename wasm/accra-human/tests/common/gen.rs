//! Schema-shaped DNA documents, mostly well-formed and often wrong (tests/fuzz.rs; examples/fuzz_bake.rs includes
//! this file by path, so the native and the wasm fuzz bake see the same documents).
#![allow(dead_code)]

use accra_human::json::Json;
use accra_human::schema::{Key, Kind};

pub struct Rng(pub u32);

impl Rng {
    pub fn next(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x9e37_79b9);
        accra_human::hash32(self.0)
    }
    pub fn unit(&mut self) -> f64 {
        self.next() as f64 / 4_294_967_296.0
    }
    pub fn below(&mut self, n: usize) -> usize {
        (self.next() as usize) % n.max(1)
    }
    pub fn chance(&mut self, p: f64) -> bool {
        self.unit() < p
    }
}

pub const CHARS: &[char] = &['a', 'b', 'z', 'Q', '0', '9', '-', '_', '.', '/', ':', ' ', '"', '\\', '\n', '\u{1}', 'é', '😀', '{'];

pub fn text(r: &mut Rng, max: usize) -> String {
    (0..r.below(max + 8)).map(|_| CHARS[r.below(CHARS.len())]).collect()
}

pub fn id(r: &mut Rng) -> String {
    let words = ["armslegs/foot-scale", "torso/torso-scale-horiz", "nose", "preset-003", "a", "b.c", "x:y"];
    if r.chance(0.8) {
        format!("{}{}", words[r.below(words.len())], if r.chance(0.5) { r.below(40).to_string() } else { String::new() })
    } else {
        text(r, 70)
    }
}

/// anything at all
pub fn junk(r: &mut Rng, depth: usize) -> Json {
    match r.below(if depth > 3 { 4 } else { 6 }) {
        0 => Json::Null,
        1 => Json::Bool(r.chance(0.5)),
        2 => Json::Num([0.0, -1.0, 1e300, -1e-300, 0.5, 4_294_967_296.0, -7.25][r.below(7)]),
        3 => Json::Str(text(r, 12)),
        4 => Json::Arr((0..r.below(4)).map(|_| junk(r, depth + 1)).collect()),
        _ => Json::Obj((0..r.below(4)).map(|_| (id(r), junk(r, depth + 1))).collect()),
    }
}

pub fn num_in(r: &mut Rng, min: f64, max: f64) -> f64 {
    let span = max - min;
    match r.below(10) {
        0 => min,
        1 => max,
        2 => min - span * r.unit(),
        3 => max + span * r.unit(),
        _ => min + span * r.unit(),
    }
}

pub fn count(r: &mut Rng, max: usize) -> usize {
    if r.chance(0.02) { max + 1 + r.below(3) } else { r.below(max.min(10) + 1) }
}

/// a document shaped by the schema, often wrong
pub fn gen(r: &mut Rng, kind: &Kind, depth: usize) -> Json {
    if depth > 0 && r.chance(0.04) {
        return junk(r, depth);
    }
    match kind {
        Kind::Num { min, max, .. } => Json::Num(num_in(r, *min, *max)),
        Kind::Int { min, max, .. } => {
            let x = num_in(r, *min, *max);
            Json::Num(if r.chance(0.7) { x.round() } else { x })
        }
        Kind::Bool { .. } => Json::Bool(r.chance(0.5)),
        Kind::Str { max, .. } => Json::Str(if r.chance(0.6) { id(r) } else { text(r, *max) }),
        Kind::Triple { min, max, .. } => {
            let n = if r.chance(0.9) { 3 } else { r.below(5) };
            Json::Arr((0..n).map(|_| Json::Num(num_in(r, *min, *max))).collect())
        }
        Kind::Enum { values, .. } => Json::Str(if r.chance(0.9) { values[r.below(values.len())].to_string() } else { text(r, 8) }),
        Kind::Obj { fields, .. } | Kind::Ref { fields, .. } => {
            let mut kv: Vec<(String, Json)> = Vec::new();
            for fd in fields.iter() {
                if r.chance(if fd.opt { 0.5 } else { 0.93 }) {
                    kv.push((fd.name.to_string(), gen(r, fd.kind, depth + 1)));
                }
            }
            for _ in 0..r.below(3) {
                if r.chance(0.3) {
                    kv.push((id(r), junk(r, depth + 1)));
                }
            }
            if r.chance(0.3) && kv.len() > 1 {
                let i = r.below(kv.len());
                let j = r.below(kv.len());
                kv.swap(i, j);
            }
            if r.chance(0.05) && !kv.is_empty() {
                let dup = kv[r.below(kv.len())].clone();
                kv.push(dup);
            }
            Json::Obj(kv)
        }
        Kind::Rec { key, val, max } => {
            let n = count(r, *max);
            let mut kv = Vec::with_capacity(n);
            for _ in 0..n {
                let k = match key {
                    Key::Id => id(r),
                    Key::Enum { values, .. } => {
                        if r.chance(0.9) { values[r.below(values.len())].to_string() } else { text(r, 8) }
                    }
                };
                let v = if r.chance(0.03) { Json::Null } else { gen(r, val, depth + 1) };
                kv.push((k, v));
            }
            Json::Obj(kv)
        }
        Kind::List { item, max } => Json::Arr((0..count(r, *max)).map(|_| gen(r, item, depth + 1)).collect()),
    }
}
