//! The file, read: `ACLP`, a version, how many of each, the bodies' rest joints, the clips, the parts, the parts' bits.
//! Every part is decoded once into its keys; a clip's pose is its six parts put together.
use crate::math::*;
use crate::seat;

pub const NB: usize = 18;
pub const PARENT: [i32; NB] = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 10];
pub const HIPS: usize = 0;
pub const HEAD: usize = 4;
pub const HAND_L: usize = 7;
pub const HAND_R: usize = 10;
pub const FOOT_L: usize = 13;
pub const FOOT_R: usize = 16;
pub const PROP: usize = 17;

pub const MAGIC: u32 = u32::from_le_bytes(*b"ACLP");
pub const VERSION: u16 = 2;
/// a clip's six parts: which bones each drives, the left's before the right's
pub const SLOTS: usize = 6;
pub const SLOT: [&[usize]; SLOTS] = [&[0], &[11, 12, 13], &[14, 15, 16], &[1, 2, 3, 4], &[5, 6, 7], &[8, 9, 10]];
/// what kind of part each takes (0 hips, 1 leg, 2 trunk, 3 arm) and whether it is the right one of two
pub const KIND: [u8; SLOTS] = [0, 1, 1, 2, 3, 3];
pub const RIGHT: [bool; SLOTS] = [false, false, true, false, false, true];
/// a kind's bones, as its left (or only) slot has them
pub const KIND_BONES: [&[usize]; 4] = [&[0], &[11, 12, 13], &[1, 2, 3, 4], &[5, 6, 7]];

/// how far a bone's turn reaches (m): from its joint to the furthest end it carries. A step of its numbers is the turn
/// that moves that end by `STEP_AT` at most
pub const REACH: [f32; NB] = [1.75, 1.4, 1.2, 0.45, 0.35, 0.75, 0.48, 0.2, 0.75, 0.48, 0.2, 0.95, 0.55, 0.22, 0.95, 0.55, 0.22, 0.2];
const STEP_AT: f32 = 0.0004;
/// the step of a turn's numbers (each of the three kept is off by half of it at most)
#[inline]
pub fn step(b: usize) -> f32 {
    STEP_AT / (1.732 * REACH[b])
}
/// the step of the hips' place (m)
pub const POS_STEP: f32 = 0.0002;

pub const F_LOOP: u16 = 1;
/// a standing clip: its feet are held where they stand, in every body (rows.rs)
pub const F_PLANTED: u16 = 2;
/// the phone (or whatever the prop bone carries) is out
pub const F_PROP: u16 = 4;
/// seated: the hip joints stay at one place, the legs come from the seat (seat.rs)
pub const F_SEATED: u16 = 8;
/// the same bit in a seated one: an arm of theirs hangs beside the seat, so not on a chair with arms (it went through them)
pub const F_HANGS: u16 = F_PLANTED;
/// who sits so (two bits: anyone, men, women, the old), on what (two: any seat, one with a back, at a table with the hands on
/// it, the ground), only while there is music, seldom, and for the low table
pub const WHO: u32 = 4;
pub const ON: u32 = 6;
pub const AT_TABLE: u16 = 2;
pub const ON_GROUND: u16 = 3;
pub const F_MUSIC: u16 = 256;
pub const F_FEW: u16 = 512;
pub const F_LOW: u16 = 1024;
/// one not at a table: how far ahead they lean or reach at the height of a table's top, so how near one may be (`reach`)
pub const F_REACH: u16 = F_LOW | 8192;
/// a table's edge is at least this far from the hip joints of who sits by a motion with these flags (m; tools/npc/clips.py REACHES; the two that
/// reach furthest only for a moment, telling and clapping, brush a stall's edge at 45 cm)
pub fn reach(flags: u16) -> f32 {
    match flags & F_REACH { 0 => 0.0, F_LOW => 0.42, F_LEFT => 0.44, _ => 0.60 }
}
/// with a glass or a phone in the hand: only for those who are given one
pub const F_BUSY: u16 = 2048;
/// a drink in the hand, lifted to the lips and down again: the simulation makes a sip now and then of it
pub const F_SIPS: u16 = 4096;
/// what the prop bone carries is in the left hand (rows.rs; in a seated one a part of F_REACH)
pub const F_LEFT: u16 = 8192;
/// among the legs' bits (`Clip::legs`): told or laughed at, so only for one with company (accra-sim sit.rs, gaze.rs)
pub const WITH: u32 = 1 << 23;
/// the same: their left hand lies on the thigh (rows.rs puts it there in every body: 5 to 13 cm over it, it was)
pub const RESTS: u32 = 1 << 22;
/// the same, found at load (look.rs `spread`): the elbows or hands go further to the side or behind than a seat in a row has room for
pub const WIDE: u32 = 1 << 21;
/// how far back the shoulders of one who sits so go: which of seat.rs BEHIND (the top two bits)
pub const LEANS: u32 = 14;

#[derive(Clone, Copy, Debug, Default)]
pub struct Part {
    pub kind: u8,
    pub loops: bool,
    pub keys: u32,
    /// where its keys' turns start in `Store::turns` (a key's bones together), and its places in `Store::places`
    pub at: u32,
    pub place: u32,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Ref {
    pub part: u16,
    /// the hips' and the trunk's only: the part seen in the mirror (a right limb always is)
    pub mirror: bool,
    /// keys of the part it starts at
    pub shift: u16,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Clip {
    /// its length in frames at 30 a second
    pub len: u32,
    /// the keys it is known at (a part's are these, or a half, a quarter ... of them, or one)
    pub keys: u32,
    /// the rows the GPU needs of it, and on Low
    pub rows: u32,
    pub low: u32,
    pub flags: u16,
    /// which set it belongs to (the pack's own numbers: the street's, the bars', ...)
    pub set: u16,
    /// metres a loop carries the body
    pub stride: f32,
    /// a seated one: the legs that go with it (a bit a pose of `Store::poses`)
    pub legs: u32,
    pub refs: [Ref; SLOTS],
}
impl Clip {
    pub fn loops(&self) -> bool {
        self.flags & F_LOOP != 0
    }
}

/// a pose: each bone's turn against its parent's, and where the rig's hips are
#[derive(Clone, Copy, Debug)]
pub struct Local {
    pub rot: [Q; NB],
    pub hips: V,
}
impl Default for Local {
    fn default() -> Self {
        Local { rot: [[0.0, 0.0, 0.0, 1.0]; NB], hips: [0.0, 0.936, 0.0] }
    }
}

pub struct Store {
    /// each body's rest joints (0 the rig's)
    pub heads: Vec<[V; NB]>,
    pub clips: Vec<Clip>,
    pub parts: Vec<Part>,
    pub turns: Vec<Q>,
    pub places: Vec<V>,
    /// the legs of those who sit (seat.rs)
    pub poses: Vec<seat::Pose>,
}

/// bits read in order, the lowest first
struct Bits<'a> {
    b: &'a [u8],
    at: usize,
}
impl Bits<'_> {
    #[inline]
    fn get(&mut self, n: u32) -> u32 {
        if n == 0 {
            return 0;
        }
        let (i, s) = (self.at >> 3, (self.at & 7) as u32);
        let mut w = 0u64;
        for k in 0..5 {
            w |= (*self.b.get(i + k).unwrap_or(&0) as u64) << (8 * k);
        }
        self.at += n as usize;
        ((w >> s) & ((1u64 << n) - 1)) as u32
    }
    #[inline]
    fn signed(&mut self) -> i32 {
        self.get(16) as u16 as i16 as i32
    }
}

/// one track of `n` whole numbers: as they are above their least, or each one's change from the one before, or the
/// change of that change
fn track(b: &mut Bits, n: usize, out: &mut Vec<i32>) {
    out.clear();
    let mode = b.get(2);
    let first = b.signed();
    if mode == 0 {
        let w = b.get(5);
        out.extend((0..n).map(|_| first + b.get(w) as i32));
        return;
    }
    let mut v = first;
    let mut d = if mode == 2 { b.signed() } else { 0 };
    let least = b.signed();
    let w = b.get(5);
    out.push(v);
    for k in 1..n {
        if mode == 1 {
            v += least + b.get(w) as i32;
        } else {
            if k > 1 {
                d += least + b.get(w) as i32;
            }
            v += d;
        }
        out.push(v);
    }
}

pub(crate) const HEADER: usize = 16;
pub(crate) const CLIP_BYTES: usize = 20 + SLOTS * 4;
pub(crate) const PART_BYTES: usize = 8;

impl Store {
    pub fn read(b: &[u8]) -> Result<Store, &'static str> {
        let u16at = |o: usize| b.get(o..o + 2).map(|x| u16::from_le_bytes([x[0], x[1]])).unwrap_or(0);
        let u32at = |o: usize| b.get(o..o + 4).map(|x| u32::from_le_bytes([x[0], x[1], x[2], x[3]])).unwrap_or(0);
        if b.len() < HEADER || u32at(0) != MAGIC {
            return Err("not a clips file");
        }
        if u16at(4) != VERSION {
            return Err("a clips file of another version");
        }
        let (nc, np, ns, nl) = (u16at(6) as usize, u16at(8) as usize, u16at(10) as usize, u16at(12) as usize);
        let legs_at = HEADER + ns * NB * 12;
        let clips_at = legs_at + nl * seat::POSE_F * 4;
        let parts_at = clips_at + nc * CLIP_BYTES;
        let bits_at = parts_at + np * PART_BYTES;
        if b.len() < bits_at {
            return Err("a clips file cut short");
        }
        let f = |o: usize| f32::from_bits(u32at(o));
        let heads = (0..ns).map(|s| core::array::from_fn(|k| core::array::from_fn(|c| f(HEADER + (s * NB + k) * 12 + c * 4)))).collect();
        let clips: Vec<Clip> = (0..nc)
            .map(|i| {
                let o = clips_at + i * CLIP_BYTES;
                let refs = core::array::from_fn(|s| {
                    let p = u16at(o + 20 + s * 4);
                    Ref { part: p & 0x7fff, mirror: p >> 15 == 1, shift: u16at(o + 22 + s * 4) }
                });
                Clip { len: u16at(o) as u32, keys: u16at(o + 2) as u32, rows: u16at(o + 4) as u32, low: u16at(o + 6) as u32, flags: u16at(o + 8), set: u16at(o + 10), stride: f(o + 12), legs: u32at(o + 16), refs }
            })
            .collect();
        let poses = (0..nl).map(|k| seat::Pose::read(&core::array::from_fn::<f32, { seat::POSE_F }, _>(|i| f(legs_at + (k * seat::POSE_F + i) * 4)))).collect();
        if clips.iter().any(|c| c.keys == 0 || c.len == 0 || c.refs.iter().any(|r| r.part as usize >= np)) {
            return Err("a clip without its parts");
        }
        let (mut parts, mut turns, mut places, mut t) = (Vec::with_capacity(np), Vec::new(), Vec::new(), Vec::new());
        for i in 0..np {
            let o = parts_at + i * PART_BYTES;
            let (kind, loops, keys) = (b[o], b[o + 1] != 0, u16at(o + 2) as usize);
            let Some(bones) = KIND_BONES.get(kind as usize) else { return Err("a part of no kind") };
            let mut bits = Bits { b: &b[bits_at..], at: u32at(o + 4) as usize * 8 };
            let (at, place) = (turns.len(), places.len());
            turns.resize(at + keys * bones.len(), [0.0f32; 4]);
            for (j, &bone) in bones.iter().enumerate() {
                // three of the turn's four numbers, the fourth (`drop`) from them; all four where none stays large
                let drop = bits.get(3) as usize;
                let st = step(bone);
                for c in 0..4 {
                    if c == drop {
                        continue;
                    }
                    track(&mut bits, keys, &mut t);
                    for (k, v) in t.iter().enumerate() {
                        turns[at + k * bones.len() + j][c] = *v as f32 * st;
                    }
                }
                for k in 0..keys {
                    let q = &mut turns[at + k * bones.len() + j];
                    if drop < 4 {
                        q[drop] = (1.0 - qdot(*q, *q)).max(0.0).sqrt();
                    }
                    *q = qnorm(*q);
                }
            }
            if kind == 0 {
                places.resize(place + keys, [0.0f32; 3]);
                for c in 0..3 {
                    track(&mut bits, keys, &mut t);
                    for (k, v) in t.iter().enumerate() {
                        places[place + k][c] = *v as f32 * POS_STEP;
                    }
                }
            }
            parts.push(Part { kind, loops, keys: keys as u32, at: at as u32, place: place as u32 });
        }
        Ok(Store { heads, clips, parts, turns, places, poses })
    }

    /// slot `s` of clip `c` at `at` (0 .. 1 over the clip: a loop's end is its start, a one-off's is its last key)
    #[inline]
    pub fn slot(&self, c: &Clip, s: usize, at: f32, out: &mut Local) {
        let r = c.refs[s];
        let p = &self.parts[r.part as usize];
        let (n, bones) = (p.keys as usize, KIND_BONES[p.kind as usize].len());
        let (a, b, t) = if n == 1 {
            (0, 0, 0.0)
        } else if p.loops {
            let f = at * n as f32;
            // (a key's own time comes out a hair under it: put on it)
            let near = (f + 0.5).floor();
            let f = if (f - near).abs() < 1e-3 { near } else { f };
            let k = f.floor();
            ((k as usize + r.shift as usize) % n, (k as usize + 1 + r.shift as usize) % n, f - k)
        } else {
            let f = at.clamp(0.0, 1.0) * (n - 1) as f32;
            let near = (f + 0.5).floor();
            let f = if (f - near).abs() < 1e-3 { near } else { f };
            let k = (f.floor() as usize).min(n - 1);
            (k, (k + 1).min(n - 1), f - k as f32)
        };
        let flip = r.mirror || RIGHT[s];
        for (j, &bone) in SLOT[s].iter().enumerate() {
            let q = self.turns[p.at as usize + a * bones + j];
            let q = if t > 0.0 { nlerp(q, self.turns[p.at as usize + b * bones + j], t) } else { q };
            out.rot[bone] = if flip { mirror(q) } else { q };
        }
        if s == 0 {
            let v = self.places[p.place as usize + a];
            let v = if t > 0.0 { lerp(v, self.places[p.place as usize + b], t) } else { v };
            out.hips = if flip { [-v[0], v[1], v[2]] } else { v };
        }
    }

    /// clip `c`'s pose at `at` (0 .. 1 over it: see `slot`)
    pub fn pose(&self, c: &Clip, at: f32, out: &mut Local) {
        for s in 0..SLOTS {
            self.slot(c, s, at, out);
        }
        out.rot[PROP] = [0.0, 0.0, 0.0, 1.0];
    }

    /// row `k` of `n` over clip `c`: a loop's are the starts of `n` even stretches, a one-off's run from its first frame
    /// to its last
    pub fn row(&self, c: &Clip, k: u32, n: u32, out: &mut Local) {
        let at = if c.loops() { k as f32 / n as f32 } else { k as f32 / (n.max(2) - 1) as f32 };
        self.pose(c, at, out);
    }
}

/// a pose's joints and turns in the model's space, for the body whose rest joints are `h`
pub fn fk(l: &Local, rig: &[V; NB], h: &[V; NB], rot: &mut [Q; NB], pos: &mut [V; NB]) {
    let k = h[HIPS][1] / rig[HIPS][1];
    rot[HIPS] = l.rot[HIPS];
    pos[HIPS] = add(h[HIPS], mul(sub(l.hips, rig[HIPS]), k));
    for b in 1..NB {
        let p = PARENT[b] as usize;
        rot[b] = qmul(rot[p], l.rot[b]);
        pos[b] = add(pos[p], qv(rot[p], sub(h[b], h[p])));
    }
}
