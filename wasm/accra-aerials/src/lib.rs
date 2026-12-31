//! TV aerials on Accra's buildings (Kobina, 14 Dec 2026: "TV antennas and satellite dishes ... cheap, instanced, high
//! quality"): his three dish models (15 Dec: a white and a blue offset dish, a big black mesh dish; tools/aerials/
//! dishes.py, with the city's Asstv on them) and UHF Yagis on galvanised or timber masts, many leaning or bent.
//!
//! Three parts, one module:
//!   models   the Yagi at three levels, made once a page (src/render/aerials.ts; the dishes come from dishes.bin)
//!   place    where a chunk's aerials stand, once a chunk in the generation worker (src/gen/aerials.ts)
//!   Aerials  the page's records by chunk, each one's instance made when its chunk arrives, and `select`: which are
//!            drawn at which level, into the twelve instance buffers (four models, three levels), on a refresh (8 m of
//!            travel or a new view), never a frame
use std::collections::HashMap;
use accra_view::{List, View, OUT};
use wasm_bindgen::prelude::*;

pub mod dishbin;
pub mod models;
pub mod place;

pub mod rng {
    /// a 32-bit mix (lowbias32)
    pub fn hash32(mut x: u32) -> u32 {
        x ^= x >> 16;
        x = x.wrapping_mul(0x7feb352d);
        x ^= x >> 15;
        x = x.wrapping_mul(0x846ca68b);
        x ^ (x >> 16)
    }
    /// 0..1 from a seed and a salt
    pub fn rnd(seed: u32, salt: u32) -> f32 {
        (hash32(seed ^ salt.wrapping_add(0x9e37_79b9).wrapping_mul(0x85eb_ca6b)) >> 8) as f32 / 16_777_216.0
    }
}

/// A model's arrays (models.rs Mesh), for the page to make its geometry once
#[wasm_bindgen]
pub struct ModelMesh {
    m: models::Mesh,
}

#[wasm_bindgen]
impl ModelMesh {
    /// `kind`: 2 the Yagi (the only coded one); `level`: 0 near, 1 middle, 2 far
    #[wasm_bindgen(constructor)]
    pub fn new(kind: u32, level: u32) -> ModelMesh { ModelMesh { m: models::model(kind, level) } }
    pub fn positions(&self) -> Vec<f32> { self.m.pos.clone() }
    pub fn normals(&self) -> Vec<f32> { self.m.nrm.clone() }
    pub fn kuv(&self) -> Vec<f32> { self.m.kuv.clone() }
    pub fn rod(&self) -> Vec<f32> { self.m.rod.clone() }
    pub fn kit(&self) -> Vec<u8> { self.m.kit.clone() }
    pub fn colors(&self) -> Vec<u8> { self.m.col.clone() }
    pub fn aer(&self) -> Vec<u8> { self.m.aer.clone() }
    pub fn indices(&self) -> Vec<u32> { self.m.idx.clone() }
}

/// A level of one of Kobina's dish models (dishbin.rs), for the page to make its geometry once
#[wasm_bindgen]
pub struct DishMesh {
    m: dishbin::DishMesh,
}

#[wasm_bindgen]
impl DishMesh {
    /// `bin` dishes.bin, `mid` dishmid.bin; `model` in dishes.bin's order (0 white, 1 blue, 2 mesh); `level` 0 near,
    /// 1 middle, 2 far
    #[wasm_bindgen(constructor)]
    pub fn new(bin: &[u8], mid: &[u8], model: u32, level: u32) -> DishMesh { DishMesh { m: dishbin::level(bin, mid, model as usize, level as usize) } }
    pub fn positions(&self) -> Vec<f32> { self.m.pos.clone() }
    pub fn normals(&self) -> Vec<f32> { self.m.nrm.clone() }
    pub fn uvs(&self) -> Vec<f32> { self.m.uv.clone() }
    /// layer, flags a vertex
    pub fn lf(&self) -> Vec<u8> { self.m.lf.clone() }
    pub fn pivots(&self) -> Vec<f32> { self.m.piv.clone() }
    pub fn indices(&self) -> Vec<u32> { self.m.idx.clone() }
}

/// a chunk's aerials (place.rs)
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn place(rings: &[f32], ring_len: &[u16], params: &[f32], seeds: &[u32], party: &[u32], obst: &[f32], obst_len: &[u16], share: f32) -> Vec<f32> {
    place::place(rings, ring_len, params, seeds, party, obst, obst_len, share)
}

/// the Yagis' bearing (deg): towards the Accra UHF transmitters. NOT FOUND in a source (14 Dec 2026): an estimate for
/// Kobina to correct; each mast within YAGI_SCATTER of it, a bent one twice that
pub const YAGI_AZ: f32 = 250.0;
const YAGI_SCATTER: f32 = 9.0;
/// a record as kept: three's x, y, z of its middle, model, the instance matrix (16), the instance's aInst (4)
const KEPT: usize = 24;
const MODELS: usize = 4;
const LEVELS: usize = 3;
/// a model's sphere for the view test round its middle (m, at scale 1), and its height for the shadow's reach: the
/// white dish, the mesh dish, the Yagi, the blue dish (place.rs M_*)
const REACH: [f32; 4] = [0.75, 1.9, 1.0, 1.0];
const HEIGHT: [f32; 4] = [0.7, 2.6, 1.2, 0.9];
/// a model's middle over its record's height (m): a dish's over its bracket plate, the mesh dish's over its feet, the
/// Yagi's over its mast's foot (plus its lift)
const MIDDLE: [f32; 4] = [0.15, 1.3, 0.5, 0.25];


/// a record's instance: its matrix (three's, column-major) and aInst, its middle and its model. aInst: a small dish
/// (src/render/aerials.ts dish material): the post's lift (m), the head's turn and tilt (rad), bits (1 on a post) + age;
/// the mesh dish: 0, 0, 0, age; a Yagi (the kit material): lift, the head's turn, reach (the model's units), bits + age
fn kept(r: &[f32], out: &mut Vec<f32>) {
    let (x, y, z, head, var) = (r[1], r[2], r[3], r[4], r[5] as u32);
    let model = var & 3;
    let lift = ((var >> 2) & 63) as f32 * 0.1;
    let h = rng::rnd((x * 7.31).to_bits() ^ (y * 3.17).to_bits().rotate_left(13), 1);
    let h2 = rng::rnd((x * 7.31).to_bits() ^ (y * 3.17).to_bits().rotate_left(13), 2);
    let (px, py, pz) = (x, z, -y);
    let ry = |a: f32| { let (c, s) = ((-a).cos(), (-a).sin()); [[c, 0.0, -s], [0.0, 1.0, 0.0], [s, 0.0, c]] };
    if model != place::M_YAGI {
        let (mid, inst) = if model == place::M_MESH {
            (MIDDLE[1], [0.0, 0.0, 0.0, 0.8 + 0.199 * h])
        } else {
            let yaw = (((var >> 8) & 127) as f32 / 127.0 * 180.0 - 90.0).to_radians();
            let tilt = (((var >> 15) & 31) as f32 * 1.5).to_radians();
            let post = (var >> 20) & 1;
            (MIDDLE[model as usize], [lift, yaw, tilt, post as f32 + (0.15 + 0.85 * h.sqrt()) * 0.999])
        };
        out.extend_from_slice(&[px, py + mid, pz, model as f32]);
        for col in ry(head).iter() { out.extend_from_slice(&[col[0], col[1], col[2], 0.0]); }
        out.extend_from_slice(&[px, py, pz, 1.0]);
        out.extend_from_slice(&inst);
        return;
    }
    let reach = ((var >> 8) & 15) as f32 * 0.05;
    let pole = (var >> 15) & 3;
    let plate = (var >> 17) & 1;
    let lean = [0.0f32, 2.0, 4.0, 7.0][((var >> 19) & 3) as usize].to_radians();
    let way = ((var >> 21) & 3) as f32 * 1.5708 + 0.4;
    let bent = (var >> 23) & 1;
    let age = 0.25 + 0.75 * h.sqrt();
    // where the head looks: the transmitters (the instance turns the model by -head about y; the head turns it back to
    // the target first)
    let target = YAGI_AZ + (h2 * 2.0 - 1.0) * YAGI_SCATTER * if bent == 1 { 2.0 } else { 1.0 };
    let turn = head - target.to_radians();
    // the matrix: the lean (about a level axis, `way`) times the heading
    let (ax, az) = (way.cos(), way.sin());
    let (cl, sl) = (lean.cos(), lean.sin());
    let k = [ax, 0.0, az];
    let rl = |v: [f32; 3]| -> [f32; 3] {
        // Rodrigues about k
        let kv = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
        let kd = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
        [v[0] * cl + kv[0] * sl + k[0] * kd * (1.0 - cl), v[1] * cl + kv[1] * sl + k[1] * kd * (1.0 - cl), v[2] * cl + kv[2] * sl + k[2] * kd * (1.0 - cl)]
    };
    out.extend_from_slice(&[px, py + MIDDLE[2] + lift, pz, model as f32]);
    for col in ry(head).iter() {
        let v = rl(*col);
        out.extend_from_slice(&[v[0], v[1], v[2], 0.0]);
    }
    out.extend_from_slice(&[px, py, pz, 1.0]);
    // (the kit material's bits: paint none, the pole, on a plate, bent)
    let bits = pole << 2 | plate << 4 | bent << 6;
    out.extend_from_slice(&[lift, turn, reach, bits as f32 + age * 0.999]);
}

#[wasm_bindgen]
pub struct Aerials {
    chunks: HashMap<u64, Vec<f32>>,
    total: usize,
    lists: Vec<List>,
}

#[wasm_bindgen]
impl Aerials {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Aerials {
        Aerials { chunks: HashMap::new(), total: 0, lists: vec![List::default(); MODELS * LEVELS] }
    }

    /// a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), its aerials kept; an empty one
    /// takes the chunk out. True when it had or has any (a refresh is due)
    pub fn set(&mut self, key: f64, props: &[f32]) -> bool {
        let mut v = Vec::new();
        for r in props.chunks_exact(6) { if r[0] == place::TYPE { kept(r, &mut v); } }
        let had = match self.chunks.remove(&key.to_bits()) { Some(o) => { self.total -= o.len() / KEPT; true } None => false };
        if v.is_empty() { return had; }
        self.total += v.len() / KEPT;
        self.chunks.insert(key.to_bits(), v);
        true
    }

    /// which are drawn at which level: `view` viewCull.pack's 33 floats; the camera in three's axes; the levels' reach
    /// (m): near, middle, far (the mesh dish's at twice: it is four times the small ones' size). Each list
    /// `level * MODELS + model`
    pub fn select(&mut self, view: &[f32], cx: f32, cy: f32, cz: f32, near: f32, mid: f32, far: f32) {
        let vw = View::of(view);
        let (n2, m2, f2) = (near * near, mid * mid, far * far);
        self.lists.iter_mut().for_each(List::clear);
        for recs in self.chunks.values() {
            for r in recs.chunks_exact(KEPT) {
                let (dx, dy, dz) = (r[0] - cx, r[1] - cy, r[2] - cz);
                let model = r[3] as usize;
                let d2 = (dx * dx + dy * dy + dz * dz) * if model as u32 == place::M_MESH { 0.25 } else { 1.0 };
                if d2 > f2 { continue; }
                let level = if d2 < n2 { 0 } else if d2 < m2 { 1 } else { 2 };
                // (the far level casts none)
                let how = vw.how(r[0], r[1], r[2], REACH[model] + r[20] * 0.5, if level < 2 { HEIGHT[model] + r[20] } else { 0.0 });
                if how != OUT { self.lists[level * MODELS + model].add(how, &r[4..20], &r[20..24]); }
            }
        }
        self.lists.iter_mut().for_each(List::close);
    }

    pub fn count(&self, k: usize) -> u32 { self.lists[k].count() }
    /// those of them the picture may show: they stand first, the others only cast
    pub fn seen(&self, k: usize) -> u32 { self.lists[k].seen }
    pub fn mats_ptr(&self, k: usize) -> *const f32 { self.lists[k].mats.as_ptr() }
    pub fn own_ptr(&self, k: usize) -> *const f32 { self.lists[k].own.as_ptr() }
    /// records held
    pub fn total(&self) -> u32 { self.total as u32 }
}

impl Default for Aerials { fn default() -> Self { Self::new() } }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn select_bins_by_distance() {
        let mut a = Aerials::new();
        // three white dishes on walls at 10, 60 and 150 m east of the camera, a mesh dish at 150 m
        let mut props = Vec::new();
        for x in [10.0f32, 60.0, 150.0] { props.extend_from_slice(&[40.0, x, 0.0, 0.0, 0.0, 0.0]); }
        props.extend_from_slice(&[40.0, 150.0, 5.0, 0.0, 0.0, 1.0]);
        props.extend_from_slice(&[22.0, 5.0, 5.0, 0.0, 0.0, 0.0]);
        assert!(a.set(1.0, &props));
        assert_eq!(a.total(), 4);
        let view = [0.0f32; 33];
        a.select(&view, 0.0, 1.0, 0.0, 25.0, 87.5, 120.0);
        assert_eq!((a.count(0), a.count(4), a.count(8)), (1, 1, 0));
        // (the mesh dish at twice the reach: middle)
        assert_eq!(a.count(4 + 1), 1);
        // the matrix's place is three's (x, z, -y)
        assert_eq!(a.lists[0].mats[12], 10.0);
        assert!(a.set(1.0, &[]));
        assert_eq!(a.total(), 0);
    }

    #[test]
    fn a_dish_keeps_its_turn_and_tilt() {
        // a white dish on a post, turned 30 deg left, tilted 12 deg up, lifted 0.8 m
        let var = (8u32 << 2) | (((30.0f32 + 90.0) / 180.0 * 127.0).round() as u32) << 8 | 8 << 15 | 1 << 20;
        let mut v = Vec::new();
        kept(&[40.0, 3.0, 4.0, 5.0, 0.3, var as f32], &mut v);
        assert_eq!(v.len(), KEPT);
        assert!((v[20] - 0.8).abs() < 1e-5);
        assert!((v[21] - 30.0f32.to_radians()).abs() < 0.015);
        assert!((v[22] - 12.0f32.to_radians()).abs() < 1e-5);
        assert_eq!(v[23].floor(), 1.0);
        // its plate at the record's height, three's axes
        assert_eq!((v[16], v[17], v[18]), (3.0, 5.0, -4.0));
    }
}
