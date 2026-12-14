//! The rig (ADR-0008): MakeHuman's default skeleton (163 bones, CC0) made for any body, and its reduction to Clay's
//! street rig (ADR-0004). Data from tools/human/rig.py: rig.json, rig-joints.htgt, rig-weights.bin.
//!
//! - **Joints** move with the targets exactly as vertices do: J(w) = J0 + Σ w_t·ΔJ_t (targets by id, joints by
//!   index), then the bake's floor and scale. MakeHuman's joints are means of helper vertices its targets move, so this
//!   is MakeHuman's own skeleton for the body, not an estimate.
//! - **The fold** sums each vertex's full-rig weights onto the street bone each full bone names (18 bones and the 30
//!   finger bones), then keeps the 4 heaviest and renormalises: fold, then cut. It is made once per pack (it doesn't
//!   depend on the body).
//! - **The street rest.** Clay's clips turn bones from the street rig's rest (arms hanging, palms in, every bone's rest
//!   turn the identity) and don't retarget turns, so a body must stand in that rest: the upper arms, forearms, thighs and
//!   shins are turned onto the rig's directions (shortest turn, parents first), hands and fingers follow their forearm,
//!   feet stay level, the torso and head keep their own shape. The body is posed there by the folded weights, put back
//!   on the floor, and its normals and tangents baked from the posed positions.

use crate::htgt::Store;
use crate::json::{self, Json};
use crate::morph::Weights;
use crate::pack::Pack;

/// the street rig's bones (Clay's src/npc/pose.ts), then 30 finger bones
pub const STREET: usize = 18;
pub const STREET_ALL: usize = 48;
pub const INFLUENCES: usize = 4;
pub const WEIGHTS_MAGIC: &[u8; 4] = b"HWGT";

#[derive(Clone, Debug)]
pub struct Bone {
    pub name: String,
    pub parent: i32,
    pub head: u16,
    pub tail: u16,
    pub plane: [u16; 3],
    /// the street bone (index into `Rig::street_names`) its weight folds onto
    pub street: u8,
    pub vrm: Option<String>,
    pub mixamo: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Rest {
    /// turned onto the rig's direction toward this street bone's joint
    Align(u8),
    /// level: no turn (feet, soles flat)
    Level,
    /// the parent's turn (torso, head, hands, fingers, the prop)
    Follow,
}

#[derive(Clone)]
pub struct Rig {
    pub joint_names: Vec<String>,
    /// the joints at the base, 3 floats each, in the pack's frame (before the floor and scale)
    pub base: Vec<f32>,
    deltas: Store,
    pub bones: Vec<Bone>,
    pub street_names: Vec<String>,
    pub street_parent: Vec<i32>,
    pub street_joint: Vec<u16>,
    /// the street rig's rest joints (18)
    pub rig_rest: Vec<[f32; 3]>,
    rest: Vec<Rest>,
    /// full-rig weights per base vertex (CSR): influences heaviest first, u16 summing to 65535
    pub offsets: Vec<u32>,
    pub full_bone: Vec<u8>,
    pub full_w: Vec<u16>,
    /// the street skin per base vertex: bones heaviest first (unused slots: bone 0, weight 0), weights summing to 1
    pub skin_bone: Vec<[u8; INFLUENCES]>,
    pub skin_w: Vec<[f32; INFLUENCES]>,
    /// the largest share of a vertex's weight the cut to 4 dropped
    pub worst_cut: f32,
    /// the body's vertices; the weights past them are the face's parts' (extend)
    pub body_n: usize,
    /// the full rig's head bone and the street rig's, found once (Human.pose_hair_head); none: either missing
    pub hair_head: Option<(usize, usize)>,
}

/// a body's street skeleton: joints as baked (`at`), each bone's turn into the street rest (3 × 3 by rows), the
/// joints in the rest (`own`)
#[derive(Clone, Debug, PartialEq)]
pub struct StreetRest {
    pub at: Vec<[f32; 3]>,
    pub turn: Vec<[f32; 9]>,
    pub own: Vec<[f32; 3]>,
}

fn bad(what: &str) -> String {
    format!("rig.json: {what}")
}

fn u32_at(b: &[u8], p: usize) -> u32 {
    u32::from_le_bytes([b[p], b[p + 1], b[p + 2], b[p + 3]])
}

fn ints(j: Option<&Json>, what: &str) -> Result<Vec<i64>, String> {
    j.and_then(Json::arr).ok_or_else(|| bad(what))?.iter().map(|x| x.num().map(|v| v as i64).ok_or_else(|| bad(what))).collect()
}

fn names(j: Option<&Json>, what: &str) -> Result<Vec<String>, String> {
    j.and_then(Json::arr).ok_or_else(|| bad(what))?.iter().map(|x| x.str().map(str::to_string).ok_or_else(|| bad(what))).collect()
}

const I3: [f32; 9] = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0];

fn mul3(a: &[f32; 9], b: &[f32; 9]) -> [f32; 9] {
    let mut o = [0.0f32; 9];
    for r in 0..3 {
        for c in 0..3 {
            o[3 * r + c] = a[3 * r] * b[c] + a[3 * r + 1] * b[3 + c] + a[3 * r + 2] * b[6 + c];
        }
    }
    o
}

/// a 3 × 3 turn (by rows) applied to a vector
pub fn apply_turn(a: &[f32; 9], v: [f32; 3]) -> [f32; 3] {
    app3(a, v)
}

fn app3(a: &[f32; 9], v: [f32; 3]) -> [f32; 3] {
    [a[0] * v[0] + a[1] * v[1] + a[2] * v[2], a[3] * v[0] + a[4] * v[1] + a[5] * v[2], a[6] * v[0] + a[7] * v[1] + a[8] * v[2]]
}

fn sub3(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

fn add3(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

fn unit(v: [f32; 3]) -> [f32; 3] {
    let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
    [v[0] / l, v[1] / l, v[2] / l]
}

/// the shortest turn taking direction a onto direction b (Rodrigues; a and b not opposite)
pub fn turn_onto(a: [f32; 3], b: [f32; 3]) -> [f32; 9] {
    let (a, b) = (unit(a), unit(b));
    let v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let k = 1.0 / (1.0 + c);
    let x = [0.0, -v[2], v[1], v[2], 0.0, -v[0], -v[1], v[0], 0.0];
    let xx = mul3(&x, &x);
    let mut o = I3;
    for i in 0..9 {
        o[i] += x[i] + xx[i] * k;
    }
    o
}

impl Rig {
    pub fn load(pack: &Pack, rig_json: &str, joints: Vec<u8>, weights: &[u8]) -> Result<Rig, String> {
        let r = json::parse(rig_json).map_err(|e| bad(&format!("{e:?}")))?;
        let jn = r.get("joints").ok_or_else(|| bad("joints"))?;
        let joint_names = names(jn.get("names"), "joint names")?;
        let nj = joint_names.len();
        let mut base = Vec::with_capacity(3 * nj);
        for p in jn.get("base").and_then(Json::arr).ok_or_else(|| bad("joint base"))? {
            let p = p.arr().filter(|p| p.len() == 3).ok_or_else(|| bad("a joint"))?;
            for x in p {
                base.push(x.num().ok_or_else(|| bad("a joint"))? as f32);
            }
        }
        if base.len() != 3 * nj {
            return Err(bad("joint base count"));
        }
        let deltas = Store::new(joints).map_err(|e| format!("rig-joints.htgt: {e:?}"))?;
        if deltas.base_count as usize != nj || deltas.len() != pack.targets.len() || deltas.base_check != pack.base.check {
            return Err(format!(
                "rig-joints.htgt: {} joints, {} targets, base {:08x}; the pack has {} joints in rig.json, {} targets, base {:08x}",
                deltas.base_count,
                deltas.len(),
                deltas.base_check,
                nj,
                pack.targets.len(),
                pack.base.check
            ));
        }

        let st = r.get("street").ok_or_else(|| bad("street"))?;
        let street_names = names(st.get("bones"), "street bones")?;
        let street_parent: Vec<i32> = ints(st.get("parent"), "street parents")?.into_iter().map(|x| x as i32).collect();
        let street_joint: Vec<u16> = ints(st.get("joint"), "street joints")?.into_iter().map(|x| x as u16).collect();
        if street_names.len() != STREET_ALL || street_parent.len() != STREET_ALL || street_joint.len() != STREET_ALL {
            return Err(bad("the street skeleton is not 48 bones"));
        }
        if street_joint.iter().any(|&j| j as usize >= nj) || street_parent.iter().enumerate().any(|(b, &p)| p >= b as i32) {
            return Err(bad("a street joint or parent out of order"));
        }
        let mut rig_rest = Vec::with_capacity(STREET);
        for p in st.get("rigRest").and_then(Json::arr).ok_or_else(|| bad("rigRest"))? {
            let p = p.arr().filter(|p| p.len() == 3).ok_or_else(|| bad("rigRest"))?;
            rig_rest.push([p[0].num().unwrap_or(0.0) as f32, p[1].num().unwrap_or(0.0) as f32, p[2].num().unwrap_or(0.0) as f32]);
        }
        if rig_rest.len() != STREET {
            return Err(bad("rigRest is not 18 joints"));
        }
        let sid = |n: &str| street_names.iter().position(|s| s == n);
        let mut rest = vec![Rest::Follow; STREET_ALL];
        for (b, toward) in st.get("align").and_then(Json::obj).ok_or_else(|| bad("align"))? {
            let (b, t) = (sid(b).ok_or_else(|| bad("align bone"))?, sid(toward.str().unwrap_or("")).ok_or_else(|| bad("align target"))?);
            if b >= STREET || t >= STREET || street_parent[t] != b as i32 {
                return Err(bad("align: a street bone toward its child"));
            }
            rest[b] = Rest::Align(t as u8);
        }
        for f in ["footL", "footR"] {
            rest[sid(f).ok_or_else(|| bad("feet"))?] = Rest::Level;
        }

        let mut bones = Vec::new();
        for b in r.get("bones").and_then(Json::arr).ok_or_else(|| bad("bones"))? {
            let n = |k: &str| b.get(k).and_then(Json::num).ok_or_else(|| bad(k));
            let plane = ints(b.get("plane"), "plane")?;
            let street = b.get("street").and_then(Json::str).and_then(sid).ok_or_else(|| bad("a bone's street bone"))?;
            let bone = Bone {
                name: b.get("name").and_then(Json::str).ok_or_else(|| bad("name"))?.to_string(),
                parent: n("parent")? as i32,
                head: n("head")? as u16,
                tail: n("tail")? as u16,
                plane: [plane[0] as u16, plane[1] as u16, plane[2] as u16],
                street: street as u8,
                vrm: b.get("vrm").and_then(Json::str).map(str::to_string),
                mixamo: b.get("mixamo").and_then(Json::str).map(str::to_string),
            };
            if bone.parent >= bones.len() as i32 || [bone.head, bone.tail].iter().chain(&bone.plane).any(|&j| j as usize >= nj) {
                return Err(bad(&format!("bone {}: parent or joints out of range", bone.name)));
            }
            bones.push(bone);
        }

        // ---- the weights
        let w = weights;
        let n = pack.base.n;
        if w.len() < 16 || &w[0..4] != WEIGHTS_MAGIC || u16::from_le_bytes([w[4], w[5]]) != 1 {
            return Err("rig-weights.bin: not HWGT v1".into());
        }
        if u16::from_le_bytes([w[6], w[7]]) as usize != bones.len() || u32_at(w, 8) as usize != n || u32_at(w, 12) != pack.base.check {
            return Err("rig-weights.bin: made for another rig or base".into());
        }
        let off_end = 16 + 4 * (n + 1);
        if w.len() < off_end {
            return Err("rig-weights.bin: short".into());
        }
        let offsets: Vec<u32> = (0..=n).map(|v| u32_at(w, 16 + 4 * v)).collect();
        let m = offsets[n] as usize;
        let wq = off_end + m + m % 2;
        if offsets[0] != 0 || offsets.windows(2).any(|p| p[0] >= p[1]) || w.len() != wq + 2 * m {
            return Err("rig-weights.bin: offsets out of order, a vertex without weight, or the wrong length".into());
        }
        let full_bone = w[off_end..off_end + m].to_vec();
        let full_w: Vec<u16> = (0..m).map(|k| u16::from_le_bytes([w[wq + 2 * k], w[wq + 2 * k + 1]])).collect();
        if full_bone.iter().any(|&b| b as usize >= bones.len()) {
            return Err("rig-weights.bin: a bone out of range".into());
        }
        for v in 0..n {
            let s: u32 = full_w[offsets[v] as usize..offsets[v + 1] as usize].iter().map(|&x| x as u32).sum();
            if s != 65535 {
                return Err(format!("rig-weights.bin: vertex {v}'s weights sum to {s}"));
            }
        }

        let mut rig = Rig {
            joint_names,
            base,
            deltas,
            bones,
            street_names,
            street_parent,
            street_joint,
            rig_rest,
            rest,
            offsets,
            full_bone,
            full_w,
            skin_bone: Vec::new(),
            skin_w: Vec::new(),
            worst_cut: 0.0,
            body_n: n,
            hair_head: None,
        };
        rig.hair_head = rig.bones.iter().position(|b| b.name == "head").zip(rig.street_names.iter().position(|s| s == "head"));
        rig.fold();
        Ok(rig)
    }

    /// the face's parts' weights after the body's (ADR-0009: each part vertex takes its references' MakeHuman weights),
    /// so the street rest and the poses carry the parts; again on a reload replaces them
    pub fn extend(&mut self, face: &crate::face::Face) -> Result<(), String> {
        let n = self.body_n;
        let m = self.offsets[n] as usize;
        self.offsets.truncate(n + 1);
        self.full_bone.truncate(m);
        self.full_w.truncate(m);
        for part in &face.parts {
            for v in 0..part.n {
                let (a, b) = (part.skin_offsets[v] as usize, part.skin_offsets[v + 1] as usize);
                if a >= b || b > part.skin_bones.len() {
                    return Err(format!("face-parts.bin: {}'s vertex {v} has no skin", part.id));
                }
                if part.skin_bones[a..b].iter().any(|&x| x as usize >= self.bones.len()) {
                    return Err(format!("face-parts.bin: {}'s skin names a bone out of range", part.id));
                }
                if part.skin_w[a..b].iter().map(|&x| x as u32).sum::<u32>() != 65535 {
                    return Err(format!("face-parts.bin: {}'s vertex {v}'s weights do not sum to 65535", part.id));
                }
                self.full_bone.extend_from_slice(&part.skin_bones[a..b]);
                self.full_w.extend_from_slice(&part.skin_w[a..b]);
                self.offsets.push(self.full_bone.len() as u32);
            }
        }
        self.fold();
        Ok(())
    }

    /// the fold (ADR-0004): sum onto street bones, sort heaviest first (ties: lower bone), keep 4, renormalise
    fn fold(&mut self) {
        let n = self.offsets.len() - 1;
        self.skin_bone = vec![[0; INFLUENCES]; n];
        self.skin_w = vec![[0.0; INFLUENCES]; n];
        let mut acc = [0u32; STREET_ALL];
        let mut worst = 0.0f32;
        for v in 0..n {
            acc.fill(0);
            for k in self.offsets[v] as usize..self.offsets[v + 1] as usize {
                acc[self.bones[self.full_bone[k] as usize].street as usize] += self.full_w[k] as u32;
            }
            let mut order: Vec<usize> = (0..STREET_ALL).filter(|&b| acc[b] > 0).collect();
            order.sort_by(|&a, &b| acc[b].cmp(&acc[a]).then(a.cmp(&b)));
            order.truncate(INFLUENCES);
            let kept: u32 = order.iter().map(|&b| acc[b]).sum();
            worst = worst.max(1.0 - kept as f32 / 65535.0);
            for (k, &b) in order.iter().enumerate() {
                self.skin_bone[v][k] = b as u8;
                self.skin_w[v][k] = acc[b] as f32 / kept as f32;
            }
        }
        self.worst_cut = worst;
    }

    /// the full-rig joints for the weights (3 floats each), with the bake's floor (morph's return) and scale
    pub fn joints(&self, pack: &Pack, w: &Weights, floor: f32, out: &mut Vec<f32>) {
        out.clear();
        out.extend_from_slice(&self.base);
        for (t, &wt) in w.w.iter().enumerate() {
            if wt == 0.0 {
                continue;
            }
            let tg = self.deltas.target(t);
            for k in 0..tg.count {
                let j = tg.index(k);
                let d = tg.delta(k);
                out[3 * j] += wt * d[0];
                out[3 * j + 1] += wt * d[1];
                out[3 * j + 2] += wt * d[2];
            }
        }
        let s = w.scale;
        debug_assert_eq!(pack.targets.len(), w.w.len());
        for p in out.chunks_exact_mut(3) {
            p[0] *= s;
            p[1] = (p[1] - floor) * s;
            p[2] *= s;
        }
    }

    /// the street skeleton of a body whose full-rig joints are `joints`, and its turn into the street rest
    pub fn street_rest(&self, joints: &[f32]) -> StreetRest {
        let jt = |j: u16| [joints[3 * j as usize], joints[3 * j as usize + 1], joints[3 * j as usize + 2]];
        let at: Vec<[f32; 3]> = self.street_joint.iter().map(|&j| jt(j)).collect();
        let mut turn = vec![I3; STREET_ALL];
        let mut own = at.clone();
        for b in 0..STREET_ALL {
            let p = self.street_parent[b];
            let pt = if p < 0 { I3 } else { turn[p as usize] };
            if p >= 0 {
                let p = p as usize;
                own[b] = add3(own[p], app3(&pt, sub3(at[b], at[p])));
            }
            turn[b] = match self.rest[b] {
                Rest::Align(c) => {
                    let c = c as usize;
                    let now = app3(&pt, sub3(at[c], at[b]));
                    mul3(&turn_onto(now, sub3(self.rig_rest[c], self.rig_rest[b])), &pt)
                }
                Rest::Level => I3,
                Rest::Follow => pt,
            };
        }
        StreetRest { at, turn, own }
    }

    /// pose base-vertex positions (3 floats each) into the street rest by the folded weights, then put the feet back
    /// on the floor (`rest.own` moves with them); returns the floor's shift
    pub fn repose(&self, rest: &mut StreetRest, pos: &mut [f32]) -> f32 {
        let mut floor = f32::INFINITY;
        for (v, p) in pos.chunks_exact_mut(3).enumerate() {
            let x = [p[0], p[1], p[2]];
            let mut o = [0.0f32; 3];
            for k in 0..INFLUENCES {
                let wt = self.skin_w[v][k];
                if wt == 0.0 {
                    continue;
                }
                let b = self.skin_bone[v][k] as usize;
                let q = add3(app3(&rest.turn[b], sub3(x, rest.at[b])), rest.own[b]);
                o = [o[0] + wt * q[0], o[1] + wt * q[1], o[2] + wt * q[2]];
            }
            p.copy_from_slice(&o);
            floor = floor.min(o[1]);
        }
        for p in pos.chunks_exact_mut(3) {
            p[1] -= floor;
        }
        for j in rest.own.iter_mut() {
            j[1] -= floor;
        }
        floor
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_shortest_turn() {
        let r = turn_onto([1.0, 0.0, 0.0], [0.0, 1.0, 0.0]);
        let v = app3(&r, [1.0, 0.0, 0.0]);
        assert!((v[0]).abs() < 1e-6 && (v[1] - 1.0).abs() < 1e-6 && v[2].abs() < 1e-6);
        let a = [0.3, -0.8, 0.2];
        let b = [0.05, -1.0, -0.1];
        let r = turn_onto(a, b);
        let got = unit(app3(&r, a));
        let want = unit(b);
        for k in 0..3 {
            assert!((got[k] - want[k]).abs() < 1e-6);
        }
        let rt = [r[0], r[3], r[6], r[1], r[4], r[7], r[2], r[5], r[8]];
        let id = mul3(&r, &rt);
        for k in 0..9 {
            assert!((id[k] - I3[k]).abs() < 1e-6, "not a rotation");
        }
    }
}
