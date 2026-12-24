// The people's animation for the game: the street-life rig's 18 bones and its baked clips (tools/npc/pack_models.py
// -> people.bin), read once into local rotations so they can be sampled, blended and turned into poses here, and
// written back out as the rows the people shader reads (src/npc/materials.ts boneRow), so a game-driven person is drawn
// by the same shader as every other person in the street.
//
// A baked frame holds each bone's skinning matrix [R | t] with every rest orientation the identity, so R is the bone's
// turn in model space and its joint is at R * head + t. Here a pose is kept as each bone's turn relative to its parent
// (the parent's rest frame is the model's axes) and the hips' place; forward kinematics with a skeleton's own bone
// heads gives the model-space pose of that skeleton (the rig's, or one of the Sketchfab people's, whose heads are
// recovered from the clips' extra columns, as tools/npc/people/lowpoly.py retarget lays them out). Model space: X the
// person's left, Y up, Z forward, feet on y = 0.
//
// Cost: a sample is 18 quaternion lerps; a pose 18 rotations and adds; the rows 18 matrices. Nothing allocated after
// load.
use rapier3d::prelude::*;

pub const NB: usize = 18;
pub const PARENT: [i32; NB] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
pub const HIPS: usize = 0;
pub const SPINE: usize = 1;
pub const CHEST: usize = 2;
pub const NECK: usize = 3;
pub const HEAD: usize = 4;
pub const UARM_L: usize = 5;
pub const FARM_L: usize = 6;
pub const HAND_L: usize = 7;
pub const UARM_R: usize = 8;
pub const FARM_R: usize = 9;
pub const HAND_R: usize = 10;
pub const THIGH_L: usize = 11;
pub const SHIN_L: usize = 12;
pub const FOOT_L: usize = 13;
pub const THIGH_R: usize = 14;
pub const SHIN_R: usize = 15;
pub const FOOT_R: usize = 16;
pub const PROP: usize = 17;

/// the rows a person's live pose takes in the snapshot: the rig's matrices (3 texels a bone), then the translations of
/// the person's own skeleton (one texel a bone; the rig's rows serve when it is the rig)
pub const ROWS_RIG: usize = NB * 12;
pub const ROWS: usize = ROWS_RIG + NB * 4;

#[derive(Clone, Copy)]
pub struct Clip {
    pub row: u32,
    pub len: u32,
    /// metres a loop carries the body (0: standing)
    pub stride: f32,
}

impl Clip {
    /// the speed it walks at when played at its own rate (m/s, frames at 30 a second)
    pub fn speed(&self) -> f32 {
        self.stride / (self.len.max(1) as f32 / 30.0)
    }
}

#[derive(Clone, Copy)]
pub struct Local {
    pub rot: [Rotation; NB],
    /// the hips' joint in model space, the rig's
    pub hips: Vector,
}

impl Default for Local {
    fn default() -> Self {
        Local { rot: [Rotation::IDENTITY; NB], hips: Vector::new(0.0, 0.936, 0.0) }
    }
}

#[derive(Clone, Copy)]
pub struct BonePose {
    /// each bone's turn and joint in model space
    pub rot: [Rotation; NB],
    pub pos: [Vector; NB],
}

impl Default for BonePose {
    fn default() -> Self {
        BonePose { rot: [Rotation::IDENTITY; NB], pos: [Vector::ZERO; NB] }
    }
}

pub struct Anim {
    /// bone heads per skeleton (0: the rig)
    pub heads: Vec<[Vector; NB]>,
    frames: usize,
    rot: Vec<Rotation>,
    hips: Vec<Vector>,
    pub clips: Vec<Clip>,
    /// how each clip plays as a gesture (gesture.rs; the road-rage pack's: lib.rs set_rage), by clip; none: from the
    /// waist up, in place
    pub moves: Vec<crate::gesture::Move>,
    /// the moves kit (character/traverse.rs; lib.rs set_kit): None where the page did not ask for it (the game)
    pub kit: Option<crate::character::traverse::Kit>,
}

/// IEEE half to float
fn half(h: u16) -> f32 {
    let s = ((h >> 15) & 1) as u32;
    let e = ((h >> 10) & 0x1f) as i32;
    let m = (h & 0x3ff) as u32;
    let bits = if e == 0 {
        if m == 0 {
            s << 31
        } else {
            // subnormal
            let mut e2 = -1i32;
            let mut m2 = m;
            while m2 & 0x400 == 0 {
                m2 <<= 1;
                e2 -= 1;
            }
            (s << 31) | (((e2 + 1 + 127 - 15) as u32) << 23) | ((m2 & 0x3ff) << 13)
        }
    } else if e == 31 {
        (s << 31) | 0x7f80_0000 | (m << 13)
    } else {
        (s << 31) | (((e - 15 + 127) as u32) << 23) | (m << 13)
    };
    f32::from_bits(bits)
}

/// a turn from a 3 x 3 that may carry a scale (the prop bone folds a phone): columns made orthonormal first
fn turn(c0: Vector, c1: Vector, c2: Vector) -> Rotation {
    let x = c0.normalize_or(Vector::X);
    let y = (c1 - x * x.dot(c1)).normalize_or(Vector::Y);
    let z = x.cross(y);
    let z = if z.dot(c2) < 0.0 { -z } else { z };
    Rotation::from_mat3(&Mat3::from_cols(x, y, z)).normalize()
}

impl Anim {
    /// `data`: the clips' block of people.bin as halves, `frames` rows of `w` RGBA texels (the rig's three a bone, then
    /// one a bone for each other skeleton); `heads`: the rig's bone heads (people.json bones); `clips`: row, length,
    /// stride for each clip, in people.json's order
    pub fn new(data: &[u16], frames: usize, skeletons: usize, heads: &[f32], clips: &[f32]) -> Anim {
        let w = NB * 3 + NB * skeletons.saturating_sub(1);
        let mut rig = [Vector::ZERO; NB];
        for b in 0..NB {
            rig[b] = Vector::new(heads[b * 3], heads[b * 3 + 1], heads[b * 3 + 2]);
        }
        let mut rot = vec![Rotation::IDENTITY; frames * NB];
        let mut hips = vec![Vector::ZERO; frames];
        let mut world = [Rotation::IDENTITY; NB];
        let texel = |f: usize, t: usize, c: usize| half(data[(f * w + t) * 4 + c]);
        for f in 0..frames {
            for b in 0..NB {
                let r = |i: usize, c: usize| texel(f, b * 3 + i, c);
                let c0 = Vector::new(r(0, 0), r(1, 0), r(2, 0));
                let c1 = Vector::new(r(0, 1), r(1, 1), r(2, 1));
                let c2 = Vector::new(r(0, 2), r(1, 2), r(2, 2));
                world[b] = turn(c0, c1, c2);
                if b == HIPS {
                    let a = Mat3::from_cols(c0, c1, c2);
                    hips[f] = a * rig[HIPS] + Vector::new(r(0, 3), r(1, 3), r(2, 3));
                }
            }
            for b in 0..NB {
                let p = PARENT[b];
                rot[f * NB + b] = if p < 0 { world[b] } else { (world[p as usize].inverse() * world[b]).normalize() };
            }
        }
        // the other skeletons' heads, from a frame of the clips: their joint is where the rig's is, so
        // h = h_rig + A^-1 (t_rig - t_s)
        let mut all = vec![rig];
        for s in 1..skeletons {
            let f = 0usize;
            let mut h = [Vector::ZERO; NB];
            for b in 0..NB {
                let r = |i: usize, c: usize| texel(f, b * 3 + i, c);
                let a = Mat3::from_cols(Vector::new(r(0, 0), r(1, 0), r(2, 0)), Vector::new(r(0, 1), r(1, 1), r(2, 1)), Vector::new(r(0, 2), r(1, 2), r(2, 2)));
                let t_rig = Vector::new(r(0, 3), r(1, 3), r(2, 3));
                let x = NB * 3 + (s - 1) * NB + b;
                let t_s = Vector::new(texel(f, x, 0), texel(f, x, 1), texel(f, x, 2));
                h[b] = rig[b] + a.inverse() * (t_rig - t_s);
            }
            all.push(h);
        }
        let clips = clips.chunks_exact(3).map(|c| Clip { row: c[0] as u32, len: c[1] as u32, stride: c[2] }).collect();
        Anim { heads: all, frames, rot, hips, clips, moves: Vec::new(), kit: None }
    }

    /// Skeleton `s`'s rest joints given outright (18 x 3, the rig's order), not worked out from the clips: the next
    /// after the pack's for one the clips do not carry (the main character's own: tools/npc/hero/skin.py sets his
    /// joints in his own limbs), or one of the pack's in place of what `new` made of it. The rig's (0) stay
    pub fn set_heads(&mut self, s: usize, heads: &[f32]) {
        if s == 0 || s > self.heads.len() || heads.len() < NB * 3 {
            return;
        }
        let mut h = [Vector::ZERO; NB];
        for b in 0..NB {
            h[b] = Vector::new(heads[b * 3], heads[b * 3 + 1], heads[b * 3 + 2]);
        }
        if s == self.heads.len() {
            self.heads.push(h);
        } else {
            self.heads[s] = h;
        }
    }

    /// a pose given as the rig's 18 skinning matrices (3 x 4 by rows, as a clip's frame is) as local turns and the
    /// hips' joint
    pub fn local_of(&self, m: &[f32]) -> Local {
        let rig = &self.heads[0];
        let mut world = [Rotation::IDENTITY; NB];
        let mut l = Local::default();
        for b in 0..NB {
            let r = |i: usize, c: usize| m[b * 12 + i * 4 + c];
            let (c0, c1, c2) = (Vector::new(r(0, 0), r(1, 0), r(2, 0)), Vector::new(r(0, 1), r(1, 1), r(2, 1)), Vector::new(r(0, 2), r(1, 2), r(2, 2)));
            world[b] = turn(c0, c1, c2);
            if b == HIPS {
                l.hips = Mat3::from_cols(c0, c1, c2) * rig[HIPS] + Vector::new(r(0, 3), r(1, 3), r(2, 3));
            }
        }
        for b in 0..NB {
            let p = PARENT[b];
            l.rot[b] = if p < 0 { world[b] } else { (world[p as usize].inverse() * world[b]).normalize() };
        }
        l
    }

    /// clip `c` at `phase` (0 .. 1 of a loop) into `out`, between its two nearest frames
    pub fn sample(&self, c: usize, phase: f32, out: &mut Local) {
        let Some(clip) = self.clips.get(c) else { return };
        let len = clip.len.max(1) as usize;
        let fr = phase.rem_euclid(1.0) * len as f32;
        let f0 = (fr as usize).min(len - 1);
        let f1 = (f0 + 1) % len;
        let t = fr - f0 as f32;
        let (a, b) = ((clip.row as usize + f0).min(self.frames - 1), (clip.row as usize + f1).min(self.frames - 1));
        for k in 0..NB {
            out.rot[k] = nlerp(self.rot[a * NB + k], self.rot[b * NB + k], t);
        }
        out.hips = self.hips[a].lerp(self.hips[b], t);
    }

    /// forward kinematics with skeleton `s`'s bone heads: the model-space pose
    pub fn fk(&self, l: &Local, s: usize, out: &mut BonePose) {
        let h = &self.heads[s.min(self.heads.len() - 1)];
        let rig = &self.heads[0];
        let k = h[HIPS].y / rig[HIPS].y;
        for b in 0..NB {
            let p = PARENT[b];
            if p < 0 {
                out.rot[b] = l.rot[b];
                out.pos[b] = h[HIPS] + (l.hips - rig[HIPS]) * k;
            } else {
                let p = p as usize;
                out.rot[b] = out.rot[p] * l.rot[b];
                out.pos[b] = out.pos[p] + out.rot[p] * (h[b] - h[p]);
            }
        }
    }

    /// The rows the people shader reads for a person of skeleton `s` in pose `rig` (the rig's, from the same turns)
    /// and `own` (theirs): the rig's skinning matrices by rows, then their own skeleton's translations.
    pub fn write_rows(&self, rig: &BonePose, own: &BonePose, s: usize, out: &mut [f32]) {
        let hr = &self.heads[0];
        let hs = &self.heads[s.min(self.heads.len() - 1)];
        for b in 0..NB {
            let m = Mat3::from_quat(rig.rot[b]);
            let t = rig.pos[b] - m * hr[b];
            let o = b * 12;
            for i in 0..3 {
                out[o + i * 4] = m.x_axis[i];
                out[o + i * 4 + 1] = m.y_axis[i];
                out[o + i * 4 + 2] = m.z_axis[i];
            }
            out[o + 3] = t.x;
            out[o + 7] = t.y;
            out[o + 11] = t.z;
            let ts = own.pos[b] - Mat3::from_quat(own.rot[b]) * hs[b];
            let x = ROWS_RIG + b * 4;
            out[x..x + 4].copy_from_slice(&[ts.x, ts.y, ts.z, 0.0]);
        }
    }
}

#[inline]
pub fn nlerp(a: Rotation, b: Rotation, t: f32) -> Rotation {
    let b = if a.dot(b) < 0.0 { -b } else { b };
    (a * (1.0 - t) + b * t).normalize()
}

/// blend `b` into `a` by `w`
pub fn blend(a: &mut Local, b: &Local, w: f32) {
    if w <= 0.0 {
        return;
    }
    for k in 0..NB {
        a.rot[k] = nlerp(a.rot[k], b.rot[k], w);
    }
    a.hips = a.hips.lerp(b.hips, w);
}

/// how much of a leg's reach the IK eases into (m)
const IK_SOFT: f32 = 0.03;

/// Two-bone IK for a leg (thigh `a`, shin `b`, foot `c`): the ankle onto `target` (model space), the knee bending the
/// way it bent, the foot keeping its turn. Only the pose (model space) changes: it is what is drawn and what a ragdoll
/// starts from.
pub fn leg_ik(pose: &mut BonePose, a: usize, b: usize, c: usize, target: Vector) {
    let (hip, knee, ankle) = (pose.pos[a], pose.pos[b], pose.pos[c]);
    let l1 = (knee - hip).length();
    let l2 = (ankle - knee).length();
    if l1 < 1e-4 || l2 < 1e-4 {
        return;
    }
    let to = target - hip;
    // (the last IK_SOFT of the leg's reach is approached ever more slowly: the idle stands with the legs all but
    // straight, where the knee's bend changes fastest with the reach, and a target 2.6 cm lower moved the knee 6.6 cm in
    // a step. Stretched to its length, the ankle stops 1.5 cm short)
    let mut d = to.length();
    let start = l1 + l2 - IK_SOFT;
    if d > start {
        let x = (d - start) / IK_SOFT;
        d = start + IK_SOFT * x / (1.0 + x);
    }
    let d = d.clamp((l1 - l2).abs() + 1e-3, l1 + l2 - 1e-3);
    let dir = to.normalize_or(Vector::NEG_Y);
    // the bend: the knee's way off the hip-to-ankle line as it is now
    let kv = knee - hip;
    let mut perp = kv - dir * kv.dot(dir);
    if perp.length_squared() < 1e-8 {
        perp = pose.rot[a] * Vector::Z;
        perp -= dir * perp.dot(dir);
    }
    let perp = perp.normalize_or(Vector::Z);
    let cos_a = ((l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d)).clamp(-1.0, 1.0);
    let sin_a = (1.0 - cos_a * cos_a).sqrt();
    let k2 = hip + (dir * cos_a + perp * sin_a) * l1;
    let end = hip + dir * d;
    let q1 = Rotation::from_rotation_arc(kv.normalize_or(Vector::NEG_Y), (k2 - hip).normalize_or(Vector::NEG_Y));
    let shin_old = (q1 * (ankle - knee)).normalize_or(Vector::NEG_Y);
    let q2 = Rotation::from_rotation_arc(shin_old, (end - k2).normalize_or(Vector::NEG_Y));
    let foot = pose.rot[c];
    pose.rot[a] = (q1 * pose.rot[a]).normalize();
    pose.rot[b] = (q2 * q1 * pose.rot[b]).normalize();
    pose.pos[b] = k2;
    pose.pos[c] = end;
    pose.rot[c] = foot;
}
