//! EZ-Tree's generator in our Rust (Kobina, 11 Dec 2026: "check the ez tree website where they even have tree presets.
//! and a ton of great options. we can adopt"). A port of dgreenheck/ez-tree src/lib/tree.js (MIT, July 2026, dcf309b):
//! the same options, the same random numbers in the same order, so its presets and seeds give the same trees. The
//! skeleton: each branch a run of sections, each turned at random by its level's gnarliness (more on thin wood),
//! twisted, and turned towards the force; deciduous trees' terminal shoot goes on as the next level; children spread
//! along and round their parent in stratified slots; leaves recorded along the last level and at its tips. The meshing:
//! EZ-Tree's tubes (bark wrapped round a whole number of times, by the branch's radius) or our half tube (only the half
//! facing the camera, turned to it in the vertex shader, its bark laid by the true angle round the axis), and its leaf
//! quads, one or two crossed, base on the branch, with its rounded normals.
//!
//! The options arrive as a flat array (OPT_* below) from the plant playground (tools/veg/plants.ts) and the bake.

/// a quaternion (x, y, z, w), three.js's conventions
#[derive(Clone, Copy, Debug)]
pub struct Q { pub x: f64, pub y: f64, pub z: f64, pub w: f64 }
/// an Euler turn, order XYZ (three.js's default)
#[derive(Clone, Copy, Debug, Default)]
pub struct E { pub x: f64, pub y: f64, pub z: f64 }

impl Q {
    pub const ID: Q = Q { x: 0.0, y: 0.0, z: 0.0, w: 1.0 };
    pub fn euler(e: E) -> Q {
        let (c1, c2, c3) = ((e.x / 2.0).cos(), (e.y / 2.0).cos(), (e.z / 2.0).cos());
        let (s1, s2, s3) = ((e.x / 2.0).sin(), (e.y / 2.0).sin(), (e.z / 2.0).sin());
        Q { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 + s1 * s2 * c3, w: c1 * c2 * c3 - s1 * s2 * s3 }
    }
    pub fn axis(ax: [f64; 3], a: f64) -> Q {
        let s = (a / 2.0).sin();
        Q { x: ax[0] * s, y: ax[1] * s, z: ax[2] * s, w: (a / 2.0).cos() }
    }
    /// self * b
    pub fn mul(self, b: Q) -> Q {
        let a = self;
        Q {
            x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
            y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
            z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
            w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
        }
    }
    /// the turn taking unit vector a to unit vector b
    pub fn from_to(a: [f64; 3], b: [f64; 3]) -> Q {
        let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        if d < -0.999999 { return Q::axis(if a[0].abs() < 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] }, std::f64::consts::PI); }
        let c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        let q = Q { x: c[0], y: c[1], z: c[2], w: 1.0 + d };
        let l = (q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w).sqrt();
        Q { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }
    }
    pub fn rot(self, v: [f64; 3]) -> [f64; 3] {
        let (qx, qy, qz, qw) = (self.x, self.y, self.z, self.w);
        let tx = 2.0 * (qy * v[2] - qz * v[1]);
        let ty = 2.0 * (qz * v[0] - qx * v[2]);
        let tz = 2.0 * (qx * v[1] - qy * v[0]);
        [v[0] + qw * tx + qy * tz - qz * ty, v[1] + qw * ty + qz * tx - qx * tz, v[2] + qw * tz + qx * ty - qy * tx]
    }
    /// three.js Quaternion.slerp: from self towards b by t
    pub fn slerp(self, qb: Q, t: f64) -> Q {
        if t == 0.0 { return self; }
        if t == 1.0 { return qb; }
        let (x, y, z, w) = (self.x, self.y, self.z, self.w);
        let mut cos_half = w * qb.w + x * qb.x + y * qb.y + z * qb.z;
        let mut r = if cos_half < 0.0 { cos_half = -cos_half; Q { x: -qb.x, y: -qb.y, z: -qb.z, w: -qb.w } } else { qb };
        if cos_half >= 1.0 { return self; }
        let sq = 1.0 - cos_half * cos_half;
        if sq <= f64::EPSILON {
            let s = 1.0 - t;
            r = Q { x: s * x + t * r.x, y: s * y + t * r.y, z: s * z + t * r.z, w: s * w + t * r.w };
            let l = (r.x * r.x + r.y * r.y + r.z * r.z + r.w * r.w).sqrt();
            return Q { x: r.x / l, y: r.y / l, z: r.z / l, w: r.w / l };
        }
        let sin_half = sq.sqrt();
        let half = sin_half.atan2(cos_half);
        let ra = ((1.0 - t) * half).sin() / sin_half;
        let rb = (t * half).sin() / sin_half;
        Q { x: x * ra + r.x * rb, y: y * ra + r.y * rb, z: z * ra + r.z * rb, w: w * ra + r.w * rb }
    }
    /// three.js Euler.setFromQuaternion, order XYZ
    pub fn to_euler(self) -> E {
        let (x, y, z, w) = (self.x, self.y, self.z, self.w);
        let (x2, y2, z2) = (x + x, y + y, z + z);
        let (xx, xy, xz) = (x * x2, x * y2, x * z2);
        let (yy, yz, zz) = (y * y2, y * z2, z * z2);
        let (wx, wy, wz) = (w * x2, w * y2, w * z2);
        let (m11, m12, m13) = (1.0 - (yy + zz), xy - wz, xz + wy);
        let (m22, m23) = (1.0 - (xx + zz), yz - wx);
        let (m32, m33) = (yz + wx, 1.0 - (xx + yy));
        let ey = m13.clamp(-1.0, 1.0).asin();
        if m13.abs() < 0.9999999 { E { x: (-m23).atan2(m33), y: ey, z: (-m12).atan2(m11) } } else { E { x: m32.atan2(m22), y: ey, z: 0.0 } }
    }
}

/// EZ-Tree's random numbers (src/lib/rng.js), bit for bit
pub struct Rng { w: i32, z: i32 }
impl Rng {
    pub fn new(seed: i64) -> Rng { Rng { w: (123456789i64 + seed) as i32, z: (987654321i64 - seed) as i32 } }
    /// between min and max (its random(max, min))
    pub fn random(&mut self, max: f64, min: f64) -> f64 {
        self.z = (36969i64 * (self.z & 65535) as i64 + (self.z >> 16) as i64) as i32;
        self.w = (18000i64 * (self.w & 65535) as i64 + (self.w >> 16) as i64) as i32;
        let r = (self.z.wrapping_shl(16) as i64 + (self.w & 65535) as i64) as u32;
        (max - min) * (r as f64 / 4294967296.0) + min
    }
    pub fn f(&mut self) -> f64 { self.random(1.0, 0.0) }
    /// EZ-Tree's shuffledIndices
    pub fn shuffled(&mut self, n: usize) -> Vec<usize> {
        let mut a: Vec<usize> = (0..n).collect();
        for k in (1..n).rev() {
            let r = (self.f() * (k + 1) as f64).floor() as usize;
            a.swap(k, r.min(k));
        }
        a
    }
}

/// the options' places in the flat array (EZ-Tree's options.js names)
pub const OPT_SEED: usize = 0;
pub const OPT_TYPE: usize = 1; // 0 deciduous, 1 evergreen
pub const OPT_LEVELS: usize = 2;
pub const OPT_ANGLE: usize = 3; // [4]: levels 0..3 (0 unused)
pub const OPT_CHILDREN: usize = 7; // [4]
pub const OPT_FORCE_DIR: usize = 11; // [3]
pub const OPT_FORCE: usize = 14;
pub const OPT_GNARL: usize = 15; // [4]
pub const OPT_LENGTH: usize = 19; // [4]
pub const OPT_RADIUS: usize = 23; // [4]
pub const OPT_SECTIONS: usize = 27; // [4]
pub const OPT_SEGMENTS: usize = 31; // [4]
pub const OPT_START: usize = 35; // [4]
pub const OPT_TAPER: usize = 39; // [4]
pub const OPT_TWIST: usize = 43; // [4]
pub const OPT_LEAF_ANGLE: usize = 47;
pub const OPT_LEAF_COUNT: usize = 48;
pub const OPT_LEAF_START: usize = 49;
pub const OPT_LEAF_SIZE: usize = 50;
pub const OPT_LEAF_VAR: usize = 51;
pub const OPT_LEAF_DOUBLE: usize = 52;
pub const OPT_LEAF_ROUND: usize = 53;
pub const OPT_TEX_X: usize = 54;
pub const OPT_TEX_Y: usize = 55;
/// the meshing: half tubes, every Nth ring, the share of the segments, every Nth leaf and its size, how thin a branch
/// gets a half tube (radius, in the tree's units; 0 all, a large number none)
pub const OPT_HALF: usize = 56;
pub const OPT_SECTION_STRIDE: usize = 57;
pub const OPT_SEGMENT_FACTOR: usize = 58;
pub const OPT_LEAF_STRIDE: usize = 59;
pub const OPT_LEAF_SCALE: usize = 60;
/// the root base (ours): how much wider the trunk is at the ground (0.5: half as wide again), over what height (in trunk
/// radii, the flare's e-folding), lobes round the foot, their strength (in trunk radii) and sharpness (1 soft lobes, 6
/// thin buttress fins), surface roots running out from it, their length (trunk radii) and thickness (a share of the
/// trunk's radius)
pub const OPT_FLARE: usize = 61;
pub const OPT_FLARE_H: usize = 62;
pub const OPT_LOBES: usize = 63;
pub const OPT_LOBE_AMP: usize = 64;
pub const OPT_LOBE_SHARP: usize = 65;
pub const OPT_ROOTS: usize = 66;
pub const OPT_ROOT_LEN: usize = 67;
pub const OPT_ROOT_R: usize = 68;
/// the thinnest branch meshed (its radius at its base, in the tree's units; 0 every one): a level of detail's cut
pub const OPT_MIN_R: usize = 69;
/// the clear trunk (ours; Kobina, 11 Dec 2026: "there isn't a way to set tree trunk height. like the height before the
/// branches come"): how far up the trunk its first branch comes, in the tree's units along the trunk; 0 leaves it to
/// EZ-Tree's own start for level 1 (a share of the trunk's length), over 0 sets it in place of that share
pub const OPT_CLEAR: usize = 70;
pub const N_OPT: usize = 71;

/// The levels of detail (EZ-Tree's own LOD options, and ours): ring stride, share of the segments, every Nth leaf, the
/// leaves' scale (so the crown keeps its fill), the thinnest branch kept (a share of the trunk's radius), whether the
/// leaves stay crossed pairs. The playground shows these and the bake writes them, so what is looked at is what ships.
pub const LOD_NAMES: [&str; 3] = ["near", "mid", "far"];
pub const LODS: [[f64; 6]; 3] = [
    [1.0, 1.0, 1.0, 1.0, 0.0, 1.0],
    [2.0, 0.6, 3.0, 1.55, 0.1, 1.0],
    [4.0, 0.4, 8.0, 2.4, 0.22, 0.0],
];
impl Opts {
    /// these options at a level of detail
    pub fn at_lod(&self, lod: usize) -> Opts {
        let l = LODS[lod.min(2)];
        let mut o = self.o.clone();
        o[OPT_SECTION_STRIDE] = l[0];
        o[OPT_SEGMENT_FACTOR] = l[1];
        o[OPT_LEAF_STRIDE] = l[2];
        o[OPT_LEAF_SCALE] = l[3] * if self.o[OPT_LEAF_SCALE] > 0.0 { self.o[OPT_LEAF_SCALE] } else { 1.0 };
        o[OPT_MIN_R] = l[4] * self.o[OPT_RADIUS];
        if l[5] < 0.5 { o[OPT_LEAF_DOUBLE] = 0.0; }
        Opts { o }
    }
}

pub struct Opts { o: Vec<f64> }
impl Opts {
    pub fn new(a: &[f32]) -> Opts {
        let mut o: Vec<f64> = a.iter().map(|&x| x as f64).collect();
        o.resize(N_OPT, 0.0);
        Opts { o }
    }
    fn at(&self, base: usize, level: usize) -> f64 { self.o[base + level.min(3)] }
    /// these options with one of them set (the game's bake: whole tubes, OPT_HALF 0)
    pub fn with(&self, k: usize, v: f64) -> Opts { let mut o = self.o.clone(); o[k] = v; Opts { o } }
    pub fn get(&self, k: usize) -> f64 { self.o[k] }
    fn levels(&self) -> usize { (self.o[OPT_LEVELS].max(0.0) as usize).min(3) }
    fn deciduous(&self) -> bool { self.o[OPT_TYPE] < 0.5 }
}

#[derive(Clone, Copy)]
pub struct Section { pub origin: [f64; 3], pub orient: E, pub radius: f64 }
/// `limb`: which of the trunk's branches it grows from (1 to 31; 0 the trunk), for the game's wind, which sways a limb
/// and all on it together (src/render/vegetation.ts vegLimb)
pub struct SkBranch { pub sections: Vec<Section>, pub segments: usize, pub base_radius: f64, pub level: usize, pub limb: u8 }
/// `twig`: the branch it grows on (its index in Skeleton branches; the game draws a twig's leaves as one card, eden.rs)
pub struct SkLeaf { pub origin: [f64; 3], pub orient: E, pub size: f64, pub limb: u8, pub twig: u32 }
pub struct Skeleton { pub branches: Vec<SkBranch>, pub leaves: Vec<SkLeaf> }

struct Job { origin: [f64; 3], orient: E, length: f64, radius: f64, level: usize, sections: usize, segments: usize, limb: u8 }

fn add(a: [f64; 3], b: [f64; 3]) -> [f64; 3] { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
fn lerp(a: [f64; 3], b: [f64; 3], t: f64) -> [f64; 3] { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }

/// EZ-Tree's #generateSkeleton
pub fn skeleton(op: &Opts) -> Skeleton {
    let o = &op.o;
    let mut rng = Rng::new(o[OPT_SEED] as i64);
    let levels = op.levels();
    let mut sk = Skeleton { branches: Vec::new(), leaves: Vec::new() };
    let mut queue = std::collections::VecDeque::new();
    queue.push_back(Job { origin: [0.0; 3], orient: E::default(), length: op.at(OPT_LENGTH, 0), radius: op.at(OPT_RADIUS, 0), level: 0,
        sections: op.at(OPT_SECTIONS, 0).max(1.0) as usize, segments: op.at(OPT_SEGMENTS, 0).max(3.0) as usize, limb: 0 });
    let fd = { let d = [o[OPT_FORCE_DIR], o[OPT_FORCE_DIR + 1], o[OPT_FORCE_DIR + 2]]; let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-9); [d[0] / l, d[1] / l, d[2] / l] };
    while let Some(b) = queue.pop_front() {
        // (#growBranch)
        let mut orient = b.orient;
        let mut origin = b.origin;
        let seg_len = b.length / b.sections as f64;
        let mut secs: Vec<Section> = Vec::with_capacity(b.sections + 1);
        for i in 0..=b.sections {
            let mut r = b.radius;
            if i == b.sections && b.level == levels { r = 0.001; }
            else if op.deciduous() { r *= 1.0 - op.at(OPT_TAPER, b.level) * (i as f64 / b.sections as f64); }
            else { r *= 1.0 - i as f64 / b.sections as f64; }
            secs.push(Section { origin, orient, radius: r });
            origin = add(origin, Q::euler(orient).rot([0.0, seg_len, 0.0]));
            let g = (1.0 / r.sqrt()).max(1.0) * op.at(OPT_GNARL, b.level);
            orient.x += rng.random(g, -g);
            orient.z += rng.random(g, -g);
            let mut qs = Q::euler(orient).mul(Q::axis([0.0, 1.0, 0.0], op.at(OPT_TWIST, b.level)));
            let up = qs.rot([0.0, 1.0, 0.0]);
            let ax = [up[1] * fd[2] - up[2] * fd[1], up[2] * fd[0] - up[0] * fd[2], up[0] * fd[1] - up[1] * fd[0]];
            let s = (ax[0] * ax[0] + ax[1] * ax[1] + ax[2] * ax[2]).sqrt();
            if s > 1e-6 {
                let full = s.atan2(up[0] * fd[0] + up[1] * fd[1] + up[2] * fd[2]);
                let step = o[OPT_FORCE] / r;
                let a = step.clamp(-full, full);
                qs = Q::axis([ax[0] / s, ax[1] / s, ax[2] / s], a).mul(qs);
            }
            orient = qs.to_euler();
        }
        let last = *secs.last().unwrap();
        if op.deciduous() {
            if b.level < levels {
                queue.push_back(Job { origin: last.origin, orient: last.orient, length: op.at(OPT_LENGTH, b.level + 1), radius: last.radius,
                    level: b.level + 1, sections: b.sections, segments: b.segments,
                    // (the trunk's leader, going on from its top: a limb of its own)
                    limb: if b.level == 0 { 31 } else { b.limb } });
            } else {
                let size = o[OPT_LEAF_SIZE] * (1.0 + rng.random(o[OPT_LEAF_VAR], -o[OPT_LEAF_VAR]));
                sk.leaves.push(SkLeaf { origin: last.origin, orient: last.orient, size, limb: b.limb, twig: sk.branches.len() as u32 });
            }
        }
        if b.level == levels {
            // (generateLeaves)
            let off = rng.f();
            let count = o[OPT_LEAF_COUNT].max(0.0) as usize;
            if count > 0 {
                let start = o[OPT_LEAF_START];
                let step = (1.0 - start) / count as f64;
                let slots = rng.shuffled(count);
                for i in 0..count {
                    let t = start + (i as f64 + rng.f()) * step;
                    let (org, par) = along(&secs, t);
                    let jit = rng.random(0.5, -0.5);
                    let ang = std::f64::consts::TAU * (off + (slots[i] as f64 + jit) / count as f64);
                    let q = Q::euler(par).mul(Q::axis([0.0, 1.0, 0.0], ang).mul(Q::axis([1.0, 0.0, 0.0], o[OPT_LEAF_ANGLE].to_radians())));
                    let size = o[OPT_LEAF_SIZE] * (1.0 + rng.random(o[OPT_LEAF_VAR], -o[OPT_LEAF_VAR]));
                    sk.leaves.push(SkLeaf { origin: org, orient: q.to_euler(), size, limb: b.limb, twig: sk.branches.len() as u32 });
                }
            }
        } else if b.level < levels {
            // (generateChildBranches)
            let count = op.at(OPT_CHILDREN, b.level).max(0.0) as usize;
            let level = b.level + 1;
            let off = rng.f();
            let start = if b.level == 0 && o[OPT_CLEAR] > 0.0 { (o[OPT_CLEAR] / b.length.max(1e-6)).clamp(0.0, 0.98) } else { op.at(OPT_START, level) };
            let step = (1.0 - start) / count.max(1) as f64;
            let slots = rng.shuffled(count);
            for i in 0..count {
                let t = start + (i as f64 + rng.f()) * step;
                let (org, par, rad) = along_r(&secs, t);
                let jit = rng.random(0.5, -0.5);
                let ang = std::f64::consts::TAU * (off + (slots[i] as f64 + jit) / count as f64);
                let q = Q::euler(par).mul(Q::axis([0.0, 1.0, 0.0], ang).mul(Q::axis([1.0, 0.0, 0.0], op.at(OPT_ANGLE, level).to_radians())));
                let len = op.at(OPT_LENGTH, level) * if op.deciduous() { 1.0 } else { 1.0 - t };
                queue.push_back(Job { origin: org, orient: q.to_euler(), length: len, radius: op.at(OPT_RADIUS, level) * rad, level,
                    sections: op.at(OPT_SECTIONS, level).max(1.0) as usize, segments: op.at(OPT_SEGMENTS, level).max(3.0) as usize,
                    limb: if b.level == 0 { (i % 31 + 1) as u8 } else { b.limb } });
            }
        }
        sk.branches.push(SkBranch { sections: secs, segments: b.segments, base_radius: b.radius, level: b.level, limb: b.limb });
    }
    sk
}

/// where `t` (0..1) along the sections is: origin, orientation (EZ-Tree's qB.slerp(qA, alpha))
fn along(secs: &[Section], t: f64) -> ([f64; 3], E) { let (o, e, _) = along_r(secs, t); (o, e) }
fn along_r(secs: &[Section], t: f64) -> ([f64; 3], E, f64) {
    let n = secs.len();
    let si = ((t * (n - 1) as f64).floor() as usize).min(n - 1);
    let a = &secs[si];
    let b = if si == n - 1 { a } else { &secs[si + 1] };
    let alpha = (t - si as f64 / (n - 1) as f64) / (1.0 / (n - 1) as f64);
    let org = lerp(a.origin, b.origin, alpha);
    let rad = (1.0 - alpha) * a.radius + alpha * b.radius;
    let q = Q::euler(b.orient).slerp(Q::euler(a.orient), alpha);
    (org, q.to_euler(), rad)
}

/// a mesh for the playground and the bake: positions, normals, uvs, indices; for bark, per vertex its ring's centre and
/// radius (axis xyz r), the branch's way there (dir xyz) and the ring's fixed across (ref xyz) and where round it the
/// vertex is (s: -1..1 across the half tube, or the angle / tau round a whole one) and its branch level; for leaves, the
/// leaf's base and size
#[derive(Default)]
pub struct Out {
    pub pos: Vec<f32>, pub nrm: Vec<f32>, pub uv: Vec<f32>, pub idx: Vec<u32>,
    pub axis: Vec<f32>, pub dir: Vec<f32>, pub across: Vec<f32>, pub base: Vec<f32>,
    /// the foot's lobes on a half tube (base x 2): per vertex its ring's lobe height (m), that height's and the ring's
    /// radius's rise per metre up the trunk, and the number of lobes (their sharpness in base w); zeros elsewhere
    pub foot: Vec<f32>,
    /// per vertex, the limb it is on (SkBranch limb), and the bark's tiles round its tube (the game's anti-tiling wraps
    /// its cells on that count: src/render/vegetation.ts vWrap)
    pub limb: Vec<u8>,
    pub wrap: Vec<f32>,
    /// per leaf vertex, the twig the leaf grows on (SkLeaf twig: the playground picks a leaf's picture by it, so a twig
    /// is in flower or in leaf as a whole)
    pub twig: Vec<u32>,
}

fn push3(v: &mut Vec<f32>, a: [f64; 3]) { v.extend_from_slice(&[a[0] as f32, a[1] as f32, a[2] as f32]); }

/// rings of a branch as a tube: whole (`cols` = segs + 1) or half (s from -1 to 1 across, turned to the camera in the
/// vertex shader), v from `v0` by length in the bark's own tiles
#[allow(clippy::too_many_arguments)]
fn tube(m: &mut Out, rings: &[Section], segs: usize, cols: usize, half: bool, wraps: f64, tile: f64, level: usize, v0: f64) {
    let start = (m.pos.len() / 3) as u32;
    let mut v = v0;
    for (k, s) in rings.iter().enumerate() {
        if k > 0 {
            let p = rings[k - 1].origin;
            let d = [s.origin[0] - p[0], s.origin[1] - p[1], s.origin[2] - p[2]];
            v += (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() / tile;
        }
        let q = Q::euler(s.orient);
        let dir = q.rot([0.0, 1.0, 0.0]);
        let rx = q.rot([1.0, 0.0, 0.0]);
        for j in 0..cols {
            let (ang, sv) = if half {
                let sv = -1.0 + 2.0 * j as f64 / (cols - 1) as f64;
                (sv * std::f64::consts::FRAC_PI_2, sv)
            } else {
                let a = std::f64::consts::TAU * j as f64 / segs as f64;
                (a, a / std::f64::consts::TAU)
            };
            let n = q.rot([ang.cos(), 0.0, ang.sin()]);
            push3(&mut m.pos, [s.origin[0] + n[0] * s.radius, s.origin[1] + n[1] * s.radius, s.origin[2] + n[2] * s.radius]);
            push3(&mut m.nrm, n);
            // (a whole tube's bark goes round the way the half tube's shader lays it: by the angle from the ring's x,
            // turned the other way, so a whole tube and a half one meet without a seam)
            m.uv.extend_from_slice(&[if half { 0.0 } else { ((0.5 - j as f64 / segs as f64) * wraps) as f32 }, v as f32]);
            m.axis.extend_from_slice(&[s.origin[0] as f32, s.origin[1] as f32, s.origin[2] as f32, s.radius as f32]);
            push3(&mut m.dir, dir);
            m.across.extend_from_slice(&[rx[0] as f32, rx[1] as f32, rx[2] as f32, sv as f32]);
            m.base.extend_from_slice(&[if half { 1.0 } else { 0.0 }, wraps as f32, level as f32, 0.0]);
            m.foot.extend_from_slice(&[0.0; 4]);
        }
    }
    let n = cols as u32;
    for i in 0..rings.len() as u32 - 1 {
        for j in 0..n - 1 {
            let v1 = start + i * n + j;
            let (v2, v3) = (v1 + 1, v1 + n);
            let v4 = v2 + n;
            m.idx.extend_from_slice(&[v1, v3, v2, v2, v3, v4]);
        }
    }
}

/// does the tree have a root base (a flare, lobes or roots)?
fn has_foot(o: &[f64]) -> bool { o[OPT_FLARE] > 0.0 || o[OPT_LOBE_AMP] > 0.0 || o[OPT_ROOTS] >= 1.0 }

/// The trunk's foot: from a little under the ground up to the first section above the flare, the trunk widening towards the ground (by OPT_FLARE, over OPT_FLARE_H trunk radii) and
/// lobed round (OPT_LOBES, soft or as buttress fins); it meets the trunk above at that section's own ring, so the two
/// join with no step. `whole` is the trunk's sides when it goes on as a whole tube: its outline is then that polygon,
/// a flat side up to 1 - cos(pi / sides) inside the round, so the foot has a multiple of its sides and eases from round
/// at the ground to that polygon at its top ring (a half tube's outline is round, and the foot stays round). Returns the
/// section the trunk goes on from and the bark's v there. Where the trunk is a half tube (`whole` None, `half_cols` its
/// vertices a ring) the foot is one too, its lobes made in the vertex shader at each vertex's true angle round the trunk
/// (rings of radius, lobe height and their rises: `foot_half`), so it costs a half tube and meets the trunk's own.
fn foot(m: &mut Out, b: &SkBranch, o: &[f64], wraps: f64, tile: f64, whole: Option<usize>, half_cols: usize) -> (usize, f64) {
    use std::f64::consts::TAU;
    let secs = &b.sections;
    let n = secs.len();
    let r0 = b.base_radius.max(1e-4);
    let fh = (o[OPT_FLARE_H].max(0.3)) * r0;
    let base = secs[0].origin;
    let amp0 = o[OPT_LOBE_AMP].max(0.0);
    // (the first section at or over three flare heights (or the buttresses' reach), so both have died away there)
    let reach = (3.0 * fh).max(2.6 * amp0 * r0 * 0.9);
    let mut k = 1;
    while k < n - 2 && secs[k].origin[1] - base[1] < reach { k += 1; }
    let htop = secs[k].origin[1] - base[1];
    let lobes = o[OPT_LOBES].max(0.0).round();
    let amp = o[OPT_LOBE_AMP].max(0.0);
    let sharp = o[OPT_LOBE_SHARP].max(0.5);
    let flare = o[OPT_FLARE].max(0.0);
    // (as many sides as the trunk (Kobina, 11 Dec 2026: the base "should count like the main bole"); a whole tube more
    // only where it has lobes, four sides a lobe, for their shape is its own geometry; a half tube's lobes are drawn by
    // its shader at the outline and in each pixel, so it keeps the trunk's columns)
    let want = if lobes >= 1.0 && amp > 0.0 { ((lobes as usize) * 4).max(b.segments) } else { b.segments.max(3) };
    let segs = match whole { Some(t) if t >= 3 => t * ((want + t - 1) / t).max(1), _ => want };
    // (the trunk's polygon's radius at angle a round the ring, as a share of the round's: 1 at its corners)
    let poly = |a: f64| -> f64 {
        match whole { Some(t) if t >= 3 => {
            let w = TAU / t as f64;
            let x = a.rem_euclid(w) - w * 0.5;
            (w * 0.5).cos() / x.cos()
        } _ => 1.0 }
    };
    let cols = segs + 1;
    // (rings: about two a trunk section it covers, four to six, closer low down where the flare changes fastest)
    let rings = (2 * k).clamp(4, 6);
    let ef = |h: f64, s: f64| { let a = (-h / s).exp(); let t = (-htop / s).exp(); ((a - t) / (1.0 - t)).max(0.0) };
    let mut grid: Vec<[f64; 3]> = Vec::with_capacity((rings + 1) * cols);
    let mut ring_at: Vec<(Section, f64)> = Vec::with_capacity(rings + 1);
    // (how far ring i has eased to the trunk's polygon: none low down, all of it at the top ring, over the top third)
    let pw = |i: usize| -> f64 { let x = ((i as f64 / rings as f64 - 0.66) / 0.34).clamp(0.0, 1.0); x * x * (3.0 - 2.0 * x) };
    for i in 0..=rings {
        // (rings closer together low down, where the foot changes fastest; the first sunk a little into the ground)
        // (along the trunk's sections by length share, each ring turned between its two sections' turns from the lower
        // to the upper: along_r keeps EZ-Tree's own order, from the upper back to the lower, which its child branches
        // need bit for bit and which would swing these rings to and fro, twisting the bark; the top ring is the
        // section the trunk goes on from itself, so the two meet exactly)
        let f = (i as f64 / rings as f64).powf(1.7) * k as f64;
        let (mut org, ori, rad) = if i == rings { (secs[k].origin, secs[k].orient, secs[k].radius) } else {
            let si = (f.floor() as usize).min(k - 1);
            let al = f - si as f64;
            let (a, b) = (&secs[si], &secs[si + 1]);
            (lerp(a.origin, b.origin, al), Q::euler(a.orient).slerp(Q::euler(b.orient), al).to_euler(), a.radius + (b.radius - a.radius) * al)
        };
        let q = Q::euler(ori);
        if i == 0 { let d = q.rot([0.0, 1.0, 0.0]); org = [org[0] - d[0] * 0.4 * r0, org[1] - d[1] * 0.4 * r0, org[2] - d[2] * 0.4 * r0]; }
        let h = (org[1] - base[1]).max(0.0);
        ring_at.push((Section { origin: org, orient: ori, radius: rad }, h));
        let e = ef(h, fh);
        // (a lobe climbs the trunk as high as it stands out: a buttress fin of two trunk radii reaches about as high)
        let eb = ef(h, (fh * 1.8).max(amp * r0 * 0.9));
        let wp = pw(i);
        for j in 0..cols {
            let a = TAU * j as f64 / segs as f64;
            let lobe = if lobes >= 1.0 { (0.5 + 0.5 * (lobes * a + 0.7).cos()).powf(sharp) } else { 0.0 };
            let rr = rad * (1.0 + flare * e) * (1.0 + (poly(a) - 1.0) * wp) + r0 * amp * lobe * eb;
            let d = q.rot([a.cos(), 0.0, a.sin()]);
            grid.push([org[0] + d[0] * rr, org[1] + d[1] * rr, org[2] + d[2] * rr]);
        }
    }
    if whole.is_none() {
        let rr: Vec<(f64, f64)> = ring_at.iter().map(|(s, h)| (s.radius * (1.0 + flare * ef(*h, fh)), r0 * amp * ef(*h, (fh * 1.8).max(amp * r0 * 0.9)))).collect();
        foot_half(m, &ring_at, &rr, half_cols, if lobes >= 1.0 && amp > 0.0 { lobes } else { 0.0 }, sharp, wraps, tile);
        return (k, ring_at.windows(2).map(|w| dist(w[0].0.origin, w[1].0.origin)).sum::<f64>() / tile);
    }
    let start = (m.pos.len() / 3) as u32;
    let mut v = 0.0;
    for i in 0..=rings {
        let (s, _) = ring_at[i];
        if i > 0 {
            let p = ring_at[i - 1].0.origin;
            let d = [s.origin[0] - p[0], s.origin[1] - p[1], s.origin[2] - p[2]];
            v += (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() / tile;
        }
        let q = Q::euler(s.orient);
        let dir = q.rot([0.0, 1.0, 0.0]);
        let rx = q.rot([1.0, 0.0, 0.0]);
        for j in 0..cols {
            let p = grid[i * cols + j];
            // (the normal from the surface itself: round the ring and up it)
            let jl = if j == 0 { segs - 1 } else { j - 1 };
            let jr = if j == segs { 1 } else { j + 1 };
            let pa = grid[i * cols + jl];
            let pb = grid[i * cols + jr];
            let (lo, hi) = (i.saturating_sub(1), (i + 1).min(rings));
            let pc = grid[lo * cols + j];
            let pd = grid[hi * cols + j];
            let du = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
            let dv = [pd[0] - pc[0], pd[1] - pc[1], pd[2] - pc[2]];
            let mut nn = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]];
            let out = [p[0] - s.origin[0], p[1] - s.origin[1], p[2] - s.origin[2]];
            if nn[0] * out[0] + nn[1] * out[1] + nn[2] * out[2] < 0.0 { nn = [-nn[0], -nn[1], -nn[2]]; }
            let l = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt().max(1e-12);
            // (eased to the round's own normal as the ring eases to the trunk's polygon: the trunk's whole tube is lit
            // by round normals on its flat sides, so the two shade alike where they meet)
            let wp = pw(i);
            let a = TAU * j as f64 / segs as f64;
            let rd = q.rot([a.cos(), 0.0, a.sin()]);
            let mut nn = [nn[0] / l * (1.0 - wp) + rd[0] * wp, nn[1] / l * (1.0 - wp) + rd[1] * wp, nn[2] / l * (1.0 - wp) + rd[2] * wp];
            let l2 = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt().max(1e-12);
            nn = [nn[0] / l2, nn[1] / l2, nn[2] / l2];
            push3(&mut m.pos, p);
            push3(&mut m.nrm, nn);
            m.uv.extend_from_slice(&[((0.5 - j as f64 / segs as f64) * wraps) as f32, v as f32]);
            m.axis.extend_from_slice(&[s.origin[0] as f32, s.origin[1] as f32, s.origin[2] as f32, s.radius as f32]);
            push3(&mut m.dir, dir);
            m.across.extend_from_slice(&[rx[0] as f32, rx[1] as f32, rx[2] as f32, (j as f64 / segs as f64) as f32]);
            m.base.extend_from_slice(&[0.0, wraps as f32, 0.0, 0.0]);
            m.foot.extend_from_slice(&[0.0; 4]);
        }
    }
    let nc = cols as u32;
    for i in 0..rings as u32 {
        for j in 0..nc - 1 {
            let v1 = start + i * nc + j;
            let (v2, v3) = (v1 + 1, v1 + nc);
            let v4 = v2 + nc;
            m.idx.extend_from_slice(&[v1, v3, v2, v2, v3, v4]);
        }
    }
    (k, v)
}

fn dist(a: [f64; 3], b: [f64; 3]) -> f64 { ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() }

/// the foot as a half tube of the trunk's own columns (`half_cols`), so it costs what the bole costs and their vertices
/// meet at the ring they share: per ring its section (axis, turn), radius with the flare and lobe height (`rr`). The
/// shader (tools/veg/plants.ts HALF_TUBE) turns each ring to the eye, puts its two edge vertices at the furthest any lobe
/// reaches on that side (the outline shows every fin as it turns past) and lays the lobes' normals in each pixel.
#[allow(clippy::too_many_arguments)]
fn foot_half(m: &mut Out, rings: &[(Section, f64)], rr: &[(f64, f64)], half_cols: usize, lobes: f64, sharp: f64, wraps: f64, tile: f64) {
    let n = half_cols.max(3) - 1;
    let cols = n + 1;
    // (sharp lobes are buttress fins: planks standing off the trunk, which no outline or shading on a half tube can
    // stand for; they are their own wedges (`fins`) and the half tube under them is the flared round)
    let fin = lobes >= 1.0 && sharp >= 4.0;
    if fin { fins(m, rings, rr, lobes, sharp, wraps, tile); }
    let lobes = if fin { 0.0 } else { lobes };
    let start = (m.pos.len() / 3) as u32;
    let last = rings.len() - 1;
    let mut v = 0.0;
    for i in 0..=last {
        let (s, _) = rings[i];
        if i > 0 { v += dist(rings[i - 1].0.origin, s.origin) / tile; }
        // (the rises per metre along the trunk, from the rings either side)
        let (lo, hi) = (i.saturating_sub(1), (i + 1).min(last));
        let dh = dist(rings[lo].0.origin, rings[hi].0.origin).max(1e-6);
        let (dr, da) = ((rr[hi].0 - rr[lo].0) / dh, (rr[hi].1 - rr[lo].1) / dh);
        let q = Q::euler(s.orient);
        let dir = q.rot([0.0, 1.0, 0.0]);
        let rx = q.rot([1.0, 0.0, 0.0]);
        for j in 0..cols {
            let sv = -1.0 + 2.0 * j as f64 / n as f64;
            let at = [s.origin[0] + rx[0] * sv * rr[i].0, s.origin[1] + rx[1] * sv * rr[i].0, s.origin[2] + rx[2] * sv * rr[i].0];
            push3(&mut m.pos, at);
            push3(&mut m.nrm, rx);
            m.uv.extend_from_slice(&[0.0, v as f32]);
            m.axis.extend_from_slice(&[s.origin[0] as f32, s.origin[1] as f32, s.origin[2] as f32, rr[i].0 as f32]);
            push3(&mut m.dir, dir);
            m.across.extend_from_slice(&[rx[0] as f32, rx[1] as f32, rx[2] as f32, sv as f32]);
            m.base.extend_from_slice(&[2.0, wraps as f32, 0.0, sharp as f32]);
            m.foot.extend_from_slice(&[rr[i].1 as f32, da as f32, dr as f32, lobes as f32]);
        }
    }
    let nc = cols as u32;
    for i in 0..last as u32 {
        for j in 0..nc - 1 {
            let v1 = start + i * nc + j;
            let (v2, v3) = (v1 + 1, v1 + nc);
            m.idx.extend_from_slice(&[v1, v3, v2, v2, v3, v2 + nc]);
        }
    }
}

/// buttress fins: a wedge a lobe, its two faces from the trunk's surface either side of the lobe's crest (where the
/// lobe has fallen to 0.15) out to its crest at the lobe's height, ring by ring up the foot; 4 triangles a fin a ring,
/// a whole tube's vertices (normals and bark as they are), the bark running over the fin from one side to the other
fn fins(m: &mut Out, rings: &[(Section, f64)], rr: &[(f64, f64)], lobes: f64, sharp: f64, wraps: f64, tile: f64) {
    use std::f64::consts::TAU;
    let last = rings.len() - 1;
    let c = 0.15f64.powf(1.0 / sharp);
    let half_w = (2.0 * c - 1.0).clamp(-1.0, 1.0).acos() / lobes;
    let frame = |i: usize| { let q = Q::euler(rings[i].0.orient); (q.rot([1.0, 0.0, 0.0]), q.rot([0.0, 1.0, 0.0]), q.rot([0.0, 0.0, 1.0])) };
    for mi in 0..lobes as usize {
        let th = (TAU * mi as f64 - 0.7) / lobes;
        // (per ring: the left base, the crest, the right base)
        let pts: Vec<[[f64; 3]; 3]> = (0..=last).map(|i| {
            let (o, (rx, _, rz)) = (rings[i].0.origin, frame(i));
            let at = |a: f64, r: f64| { let d = [rx[0] * a.cos() + rz[0] * a.sin(), rx[1] * a.cos() + rz[1] * a.sin(), rx[2] * a.cos() + rz[2] * a.sin()];
                [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r] };
            [at(th - half_w, rr[i].0 * 0.97), at(th, rr[i].0 + rr[i].1), at(th + half_w, rr[i].0 * 0.97)]
        }).collect();
        for side in 0..2 {
            let (a, b) = (side, side + 1);
            let start = (m.pos.len() / 3) as u32;
            let mut v = 0.0;
            for i in 0..=last {
                let (s, _) = rings[i];
                if i > 0 { v += dist(rings[i - 1].0.origin, s.origin) / tile; }
                let (rx, d, _) = frame(i);
                let (lo, hi) = (i.saturating_sub(1), (i + 1).min(last));
                let across = [pts[i][b][0] - pts[i][a][0], pts[i][b][1] - pts[i][a][1], pts[i][b][2] - pts[i][a][2]];
                let len = dist(pts[i][a], pts[i][b]);
                // (the bark's u: the left face from the left base's angle out to the crest, the right on from there, a
                // fixed u a column (the faces' widths at the foot's bottom ring), so no quad shears the bark across its
                // diagonal; it narrows with the fin as the fin narrows up the trunk)
                let _ = len;
                let w0 = dist(pts[0][0], pts[0][1]).max(dist(pts[0][1], pts[0][2]));
                let u_l = (0.5 - (th - half_w) / TAU) * wraps;
                let u_tip = u_l - w0 / tile;
                let (ua, ub) = if side == 0 { (u_l, u_tip) } else { (u_tip, u_tip - w0 / tile) };
                let mid = [(pts[i][0][0] + pts[i][1][0] + pts[i][2][0]) / 3.0, (pts[i][0][1] + pts[i][1][1] + pts[i][2][1]) / 3.0, (pts[i][0][2] + pts[i][1][2] + pts[i][2][2]) / 3.0];
                for (col, u) in [(a, ua), (b, ub)] {
                    let p = pts[i][col];
                    let up = [pts[hi][col][0] - pts[lo][col][0], pts[hi][col][1] - pts[lo][col][1], pts[hi][col][2] - pts[lo][col][2]];
                    let mut nn = [up[1] * across[2] - up[2] * across[1], up[2] * across[0] - up[0] * across[2], up[0] * across[1] - up[1] * across[0]];
                    let face = [(pts[i][a][0] + pts[i][b][0]) * 0.5 - mid[0], (pts[i][a][1] + pts[i][b][1]) * 0.5 - mid[1], (pts[i][a][2] + pts[i][b][2]) * 0.5 - mid[2]];
                    if nn[0] * face[0] + nn[1] * face[1] + nn[2] * face[2] < 0.0 { nn = [-nn[0], -nn[1], -nn[2]]; }
                    let l = (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]).sqrt().max(1e-12);
                    // (the crest rounded: both faces' crest vertices take the way out along the fin, so the far face's
                    // sliver seen edge-on shades as the near one's edge does, no light line down the crest)
                    let mut nn = [nn[0] / l, nn[1] / l, nn[2] / l];
                    if col == 1 {
                        let o = s.origin;
                        let out = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
                        let ol = (out[0] * out[0] + out[1] * out[1] + out[2] * out[2]).sqrt().max(1e-12);
                        nn = [out[0] / ol, out[1] / ol, out[2] / ol];
                    }
                    let l = 1.0;
                    push3(&mut m.pos, p);
                    push3(&mut m.nrm, [nn[0] / l, nn[1] / l, nn[2] / l]);
                    m.uv.extend_from_slice(&[u as f32, v as f32]);
                    m.axis.extend_from_slice(&[s.origin[0] as f32, s.origin[1] as f32, s.origin[2] as f32, rr[i].0 as f32]);
                    push3(&mut m.dir, d);
                    m.across.extend_from_slice(&[rx[0] as f32, rx[1] as f32, rx[2] as f32, (th / TAU) as f32]);
                    m.base.extend_from_slice(&[0.0, wraps as f32, 0.0, 0.0]);
                    m.foot.extend_from_slice(&[0.0; 4]);
                }
            }
            for i in 0..last as u32 {
                let (v1, v2, v3, v4) = (start + i * 2, start + i * 2 + 1, start + i * 2 + 2, start + i * 2 + 3);
                // (wound to face the way its normals do)
                let g = |k: u32| { let k = k as usize * 3; [m.pos[k] as f64, m.pos[k + 1] as f64, m.pos[k + 2] as f64] };
                let (p1, p2, p3) = (g(v1), g(v2), g(v3));
                let e1 = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
                let e2 = [p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]];
                let tn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
                let k = v1 as usize * 3;
                let vn = [m.nrm[k] as f64, m.nrm[k + 1] as f64, m.nrm[k + 2] as f64];
                if tn[0] * vn[0] + tn[1] * vn[1] + tn[2] * vn[2] >= 0.0 { m.idx.extend_from_slice(&[v1, v2, v3, v2, v4, v3]); }
                else { m.idx.extend_from_slice(&[v1, v3, v2, v2, v3, v4]); }
            }
        }
    }
}

/// surface roots: OPT_ROOTS of them, from the foot (on its lobes, where there are as many lobes) running out level
/// and down into the ground, thinning, a little crooked
fn roots(m: &mut Out, b: &SkBranch, o: &[f64], wraps: f64, tile: f64, half: bool) {
    use std::f64::consts::TAU;
    let n = o[OPT_ROOTS].max(0.0).round() as usize;
    if n == 0 { return; }
    let r0 = b.base_radius.max(1e-4);
    let len = o[OPT_ROOT_LEN].max(0.5) * r0;
    let rr = o[OPT_ROOT_R].clamp(0.05, 1.0) * r0;
    let lobes = o[OPT_LOBES].max(0.0).round();
    let base = b.sections[0].origin;
    let mut rng = Rng::new(o[OPT_SEED] as i64 * 31 + 7);
    for i in 0..n {
        // (on a lobe's crest where the roots and lobes go together: cos(lobes a + 0.7) = 1)
        let phi = if lobes as usize == n { (TAU * i as f64 - 0.7) / lobes } else { TAU * (i as f64 + rng.random(0.35, -0.35)) / n as f64 };
        let len_i = len * rng.random(1.15, 0.75);
        let secs_n = 5;
        // (the root's line: out from inside the foot, down its flank to the ground, then along it, sinking slowly, a
        // little crooked; its top shows above the ground all the way)
        let pts: Vec<[f64; 3]> = (0..=secs_n).map(|k| {
            let t = k as f64 / secs_n as f64;
            let d = r0 * 0.45 + t * len_i;
            let wob = (t * 7.0 + i as f64 * 1.7).sin() * 0.12 * t;
            let a = phi + wob;
            let y = base[1] + r0 * 0.7 * (-t * 6.0).exp() + rr * (0.35 - 0.75 * t);
            [base[0] + a.cos() * d, y, base[2] + a.sin() * d]
        }).collect();
        let mut secs = Vec::with_capacity(secs_n + 1);
        for k in 0..=secs_n {
            let (a, b) = (pts[k.saturating_sub(1)], pts[(k + 1).min(secs_n)]);
            let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(1e-9);
            let q = Q::from_to([0.0, 1.0, 0.0], [d[0] / l, d[1] / l, d[2] / l]);
            let t = k as f64 / secs_n as f64;
            secs.push(Section { origin: pts[k], orient: q.to_euler(), radius: rr * (1.0 - 0.75 * t + 0.9 * (-t * 6.0).exp()) * if k == secs_n { 0.35 } else { 1.0 } });
        }
        // (a half tube of three across, turned to the eye like the trunk's: 20 triangles a root, not a whole tube's 80;
        // where the trunk is a whole tube (the game's bake), a whole one of five sides)
        if half { tube(m, &secs, 4, 3, true, (wraps * 0.5).round().max(1.0), tile, 0, 0.0); }
        else { tube(m, &secs, 5, 6, false, (wraps * 0.5).round().max(1.0), tile, 0, 0.0); }
    }
}

/// EZ-Tree's #meshBranch for every branch: a whole tube, or (`half` and a branch thinner than it at its base) a half
/// tube (segments/2 + 1 vertices a ring on the trunk, a two-vertex ribbon on branches), s from -1 to 1, which the vertex
/// shader turns to face the camera; the trunk on a root base (foot, roots) where the options give one
pub fn bark(sk: &Skeleton, op: &Opts) -> Out {
    let o = &op.o;
    let stride = (o[OPT_SECTION_STRIDE] as usize).max(1);
    let factor = if o[OPT_SEGMENT_FACTOR] > 0.0 { o[OPT_SEGMENT_FACTOR] } else { 1.0 };
    let half_below = o[OPT_HALF];
    let tex_x = o[OPT_TEX_X].max(0.01);
    let mut m = Out::default();
    for b in &sk.branches {
        let segs = ((b.segments as f64 * factor).round() as usize).max(3);
        let wraps = (b.base_radius * tex_x).round().max(1.0);
        if b.level > 0 && b.base_radius < o[OPT_MIN_R] { continue; }
        let half = half_below > 0.0 && b.base_radius < half_below;
        // (v by length along the branch, in the bark's own tiles: a tile is as tall as it is wide round the branch)
        let tile = std::f64::consts::TAU * b.base_radius.max(1e-4) / wraps;
        let first = m.pos.len() / 3;
        let (from, v0) = if b.level == 0 && has_foot(o) {
            roots(&mut m, b, o, wraps, tile, half);
            m.wrap.resize(m.pos.len() / 3, (wraps * 0.5).round().max(1.0) as f32);
            foot(&mut m, b, o, wraps, tile, if half { None } else { Some(segs) }, (segs / 2 + 1).max(3))
        } else { (0, 0.0) };
        let secs = &b.sections[from..];
        let mut rings: Vec<Section> = secs.iter().step_by(stride).copied().collect();
        if (secs.len() - 1) % stride != 0 { rings.push(*secs.last().unwrap()); }
        // (a half tube's normal is rebuilt round in each pixel from where across it is, so beyond the trunk, where its
        // depth against the ground shows, a branch's is a flat ribbon of two vertices a ring)
        let cols = if !half { segs + 1 } else if b.level == 0 { (segs / 2 + 1).max(3) } else { 2 };
        if rings.len() >= 2 { tube(&mut m, &rings, segs, cols, half, wraps, tile, b.level, v0); }
        let _ = first;
        m.limb.resize(m.pos.len() / 3, b.limb);
        m.wrap.resize(m.pos.len() / 3, wraps as f32);
    }
    m
}

/// EZ-Tree's #meshLeaf for every `stride`th leaf
pub fn leaves(sk: &Skeleton, op: &Opts) -> Out {
    let o = &op.o;
    let stride = (o[OPT_LEAF_STRIDE] as usize).max(1);
    let scale = if o[OPT_LEAF_SCALE] > 0.0 { o[OPT_LEAF_SCALE] } else { 1.0 };
    let double = o[OPT_LEAF_DOUBLE] > 0.5;
    let round = o[OPT_LEAF_ROUND] > 0.5;
    let mut m = Out::default();
    for l in sk.leaves.iter().step_by(stride) {
        let w = l.size * scale;
        let q = Q::euler(l.orient);
        for rot in if double { &[0.0, std::f64::consts::FRAC_PI_2][..] } else { &[0.0][..] } {
            let qr = q.mul(Q::euler(E { x: 0.0, y: *rot, z: 0.0 }));
            let i = (m.pos.len() / 3) as u32;
            let corners = [[-w / 2.0, w, 0.0], [-w / 2.0, 0.0, 0.0], [w / 2.0, 0.0, 0.0], [w / 2.0, w, 0.0]];
            let nn = q.rot([0.0, 0.0, 1.0]);
            for (c, uv) in corners.iter().zip([[0.0, 1.0], [0.0, 0.0], [1.0, 0.0], [1.0, 1.0]]) {
                let r = qr.rot(*c);
                let p = add(l.origin, r);
                push3(&mut m.pos, p);
                let n = if round { let a = add(nn, r); let len = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt().max(1e-9); [a[0] / len, a[1] / len, a[2] / len] } else { nn };
                push3(&mut m.nrm, n);
                m.uv.extend_from_slice(&[uv[0], uv[1]]);
                m.base.extend_from_slice(&[l.origin[0] as f32, l.origin[1] as f32, l.origin[2] as f32, w as f32]);
            }
            m.idx.extend_from_slice(&[i, i + 1, i + 2, i, i + 2, i + 3]);
        }
        m.limb.resize(m.pos.len() / 3, l.limb);
        m.twig.resize(m.pos.len() / 3, l.twig);
    }
    m
}

/// the tree's height and its crown's reach (for the playground's camera and the scale to metres)
pub fn bounds(sk: &Skeleton) -> [f32; 4] {
    let (mut top, mut reach) = (0.0f64, 0.0f64);
    for b in &sk.branches { for s in &b.sections { top = top.max(s.origin[1]); reach = reach.max(s.origin[0].hypot(s.origin[2])); } }
    for l in &sk.leaves { top = top.max(l.origin[1] + l.size); }
    [top as f32, reach as f32, sk.branches.len() as f32, sk.leaves.len() as f32]
}

#[cfg(test)]
mod tests {
    use super::*;
    /// the first numbers of EZ-Tree's RNG(23399), from its rng.js run in node
    #[test]
    fn rng_matches_ez_tree() {
        let mut r = Rng::new(23399);
        let got: Vec<f64> = (0..4).map(|_| r.f()).collect();
        let want = [0.30555093940347433, 0.6112000863067806, 0.28489032993093133, 0.1323408444877714];
        for (g, w) in got.iter().zip(want) { assert!((g - w).abs() < 1e-15, "{got:?}"); }
    }
}
