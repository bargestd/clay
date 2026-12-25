//! The packer (native): baked clips (each frame the rig's 18 matrices, 3 x 4 by rows, 30 a second) into the file store.rs
//! reads. Four steps a clip, each held to a distance at the ends of the limbs (the tips: finger ends, toes, heels, the
//! top of the head) over every frame of the source:
//!
//!   keys    the fewest evenly spaced keys each part needs (`THIN`), all of them halves of one number, so that a pose at
//!           one of the clip's keys is a pose at a key of each part
//!   share   a part the store already has that does as well (`SHARE`): another clip's, the other side's, the mirrored
//!           clip's, or one of them starting elsewhere in its round
//!   pack    whole steps in as few bits as the part's range needs
//!   rows    the fewest rows the shader's straight line between two of them needs (`ROWS`, on Low `LOW`; those who sit,
//!           and the `loose`, `SAT`)
use crate::math::*;
use crate::store::*;

/// metres at the tips
pub const THIN: f32 = 0.0010;
pub const SHARE: f32 = 0.0015;
pub const ROWS: f32 = 0.0025;
pub const LOW: f32 = 0.0060;
pub const SAT: f32 = 0.0100;

pub struct Source {
    pub name: String,
    pub flags: u16,
    pub set: u16,
    pub stride: f32,
    pub legs: u32,
    /// rows as few as those who sit have: slow, or never close by for long
    pub loose: bool,
    pub loc: Vec<Local>,
}

/// a frame's matrices as turns against the parents' and the hips' place
pub fn local_of(m: &[f32], rig: &[V; NB]) -> Local {
    let mut w = [[0.0f32, 0.0, 0.0, 1.0]; NB];
    let mut l = Local::default();
    for b in 0..NB {
        let r = |i: usize, c: usize| m[b * 12 + i * 4 + c] as f64;
        let col = |c: usize| [r(0, c), r(1, c), r(2, c)];
        let n = |v: [f64; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        let (c0, c1) = (col(0), col(1));
        if n(c0) < 1e-4 {
            w[b] = if PARENT[b] >= 0 { w[PARENT[b] as usize] } else { w[b] };
            continue;
        }
        let x = c0.map(|v| v / n(c0));
        let d = x[0] * c1[0] + x[1] * c1[1] + x[2] * c1[2];
        let y = [c1[0] - x[0] * d, c1[1] - x[1] * d, c1[2] - x[2] * d];
        let y = y.map(|v| v / n(y));
        let z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
        w[b] = quat(&core::array::from_fn(|i| [x[i] as f32, y[i] as f32, z[i] as f32]));
        if b == HIPS {
            let h = rig[HIPS];
            l.hips = core::array::from_fn(|i| (r(i, 0) * h[0] as f64 + r(i, 1) * h[1] as f64 + r(i, 2) * h[2] as f64 + r(i, 3)) as f32);
        }
    }
    for b in 0..NB {
        l.rot[b] = if PARENT[b] < 0 { w[b] } else { qnorm(qmul(qinv(w[PARENT[b] as usize]), w[b])) };
    }
    l.rot[PROP] = [0.0, 0.0, 0.0, 1.0];
    l
}

/// the points a pose is judged by: every joint, and the ends
pub const TIPS: usize = 17 + 7;
pub fn tips(l: &Local, rig: &[V; NB], h: &[V; NB]) -> [V; TIPS] {
    let (mut rot, mut pos) = ([[0.0f32; 4]; NB], [[0.0f32; 3]; NB]);
    fk(l, rig, h, &mut rot, &mut pos);
    tips_of(&rot, &pos, h)
}
pub fn tips_of(rot: &[Q; NB], pos: &[V; NB], h: &[V; NB]) -> [V; TIPS] {
    let mut o = [[0.0f32; 3]; TIPS];
    o[..17].copy_from_slice(&pos[..17]);
    let end = |b: usize, v: V| add(pos[b], qv(rot[b], v));
    o[17] = end(7, [0.0, -0.18, 0.0]);
    o[18] = end(10, [0.0, -0.18, 0.0]);
    for (k, f) in [FOOT_L, FOOT_R].into_iter().enumerate() {
        o[19 + k * 2] = end(f, [0.0, -h[f][1], 0.19]);
        o[20 + k * 2] = end(f, [0.0, -h[f][1], -0.055]);
    }
    o[23] = end(HEAD, [0.0, 0.22, 0.1]);
    o
}
fn apart(a: &[V; TIPS], b: &[V; TIPS]) -> f32 {
    a.iter().zip(b).map(|(x, y)| len(sub(*x, *y))).fold(0.0, f32::max)
}

/// a part being made: its bones as its kind has them (a right limb already seen in the mirror)
#[derive(Clone)]
struct Draft {
    kind: u8,
    loops: bool,
    turns: Vec<Vec<Q>>, // keys x bones
    places: Vec<V>,
}
impl Draft {
    fn keys(&self) -> usize {
        self.turns.len()
    }
    /// as the store gives it: slot `s` of a clip at `at`
    fn slot(&self, s: usize, mirror_it: bool, shift: usize, at: f32, out: &mut Local) {
        let n = self.keys();
        let (a, b, t) = if n == 1 {
            (0, 0, 0.0)
        } else if self.loops {
            let f = at * n as f32;
            let near = (f + 0.5).floor();
            let f = if (f - near).abs() < 1e-3 { near } else { f };
            ((f as usize + shift) % n, (f as usize + 1 + shift) % n, f - f.floor())
        } else {
            let f = at.clamp(0.0, 1.0) * (n - 1) as f32;
            let near = (f + 0.5).floor();
            let f = if (f - near).abs() < 1e-3 { near } else { f };
            let k = (f as usize).min(n - 1);
            (k, (k + 1).min(n - 1), f - k as f32)
        };
        let flip = mirror_it || RIGHT[s];
        for (j, &bone) in SLOT[s].iter().enumerate() {
            let q = nlerp(self.turns[a][j], self.turns[b][j], t);
            out.rot[bone] = if flip { mirror(q) } else { q };
        }
        if s == 0 {
            let v = lerp(self.places[a], self.places[b], t);
            out.hips = if flip { [-v[0], v[1], v[2]] } else { v };
        }
    }
}

/// the source at a time between its frames
fn between(c: &Source, f: f32, out: &mut Local) {
    let n = c.loc.len();
    let k = (f.floor() as usize).min(n - 1);
    let j = if c.flags & F_LOOP != 0 { (k + 1) % n } else { (k + 1).min(n - 1) };
    let t = f - k as f32;
    for b in 0..NB {
        out.rot[b] = nlerp(c.loc[k].rot[b], c.loc[j].rot[b], t);
    }
    out.hips = lerp(c.loc[k].hips, c.loc[j].hips, t);
}

fn at_of(c: &Source, f: usize) -> f32 {
    let n = c.loc.len();
    if c.flags & F_LOOP != 0 {
        f as f32 / n as f32
    } else {
        f as f32 / (n.max(2) - 1) as f32
    }
}

/// slot `s` of a clip with `keys` keys
fn draft(c: &Source, s: usize, keys: usize) -> Draft {
    let n = c.loc.len();
    let loops = c.flags & F_LOOP != 0;
    let bones = SLOT[s];
    let mut d = Draft { kind: KIND[s], loops: loops && keys > 1, turns: Vec::new(), places: Vec::new() };
    let take = |l: &Local| -> Vec<Q> { bones.iter().map(|&b| if RIGHT[s] { mirror(l.rot[b]) } else { l.rot[b] }).collect() };
    if keys == 1 {
        // the middle of all it does
        let mut sum = vec![[0.0f32; 4]; bones.len()];
        let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
        for l in &c.loc {
            for (a, q) in sum.iter_mut().zip(take(l)) {
                let g = if qdot(*a, q) < 0.0 { -1.0 } else { 1.0 };
                for i in 0..4 {
                    a[i] += q[i] * g;
                }
            }
            for i in 0..3 {
                lo[i] = lo[i].min(l.hips[i]);
                hi[i] = hi[i].max(l.hips[i]);
            }
        }
        d.turns.push(sum.into_iter().map(qnorm).collect());
        d.places.push(core::array::from_fn(|i| (lo[i] + hi[i]) * 0.5));
        return d;
    }
    let mut l = Local::default();
    for k in 0..keys {
        between(c, if loops { k as f32 * n as f32 / keys as f32 } else { k as f32 * (n - 1) as f32 / (keys - 1) as f32 }, &mut l);
        d.turns.push(take(&l));
        d.places.push(l.hips);
    }
    d
}

/// the most a tip is off with slot `s` taken from `d` and the rest from the source; stops early past `most`
fn off(c: &Source, src: &[[V; TIPS]], rig: &[V; NB], s: usize, d: &Draft, mirror_it: bool, shift: usize, most: f32) -> f32 {
    let mut worst = 0.0f32;
    // (a few frames spread over the clip first: most that are no good fall at once)
    let n = c.loc.len();
    let first = [0, n / 2, n / 4, 3 * n / 4];
    for f in first.into_iter().chain(0..n) {
        let mut l = c.loc[f];
        d.slot(s, mirror_it, shift, at_of(c, f), &mut l);
        worst = worst.max(apart(&tips(&l, rig, rig), &src[f]));
        if worst > most {
            return worst;
        }
    }
    worst
}

struct Out {
    b: Vec<u8>,
    n: usize,
}
impl Out {
    fn put(&mut self, v: u32, bits: u32) {
        for i in 0..bits {
            if self.n & 7 == 0 {
                self.b.push(0);
            }
            *self.b.last_mut().unwrap() |= (((v >> i) & 1) as u8) << (self.n & 7);
            self.n += 1;
        }
    }
    fn signed(&mut self, v: i32) {
        assert!((-32768..=32767).contains(&v), "a number out of a track's reach: {v}");
        self.put(v as i16 as u16 as u32, 16);
    }
    fn whole(&mut self) {
        while self.n & 7 != 0 {
            self.n += 1;
        }
    }
}
fn wide(lo: i32, hi: i32) -> u32 {
    32 - ((hi - lo) as u32).leading_zeros()
}
fn span(v: &[i32]) -> (i32, u32) {
    let (lo, hi) = v.iter().fold((i32::MAX, i32::MIN), |(a, b), x| (a.min(*x), b.max(*x)));
    if v.is_empty() {
        (0, 0)
    } else {
        (lo, wide(lo, hi))
    }
}
fn put_track(o: &mut Out, v: &[i32]) {
    let d: Vec<i32> = v.windows(2).map(|w| w[1] - w[0]).collect();
    let dd: Vec<i32> = d.windows(2).map(|w| w[1] - w[0]).collect();
    let (a, b, c) = (span(v), span(&d), span(&dd));
    let cost = [23 + v.len() as u32 * a.1, 39 + d.len() as u32 * b.1, if d.is_empty() { u32::MAX } else { 55 + dd.len() as u32 * c.1 }];
    let mode = (0..3).min_by_key(|&m| cost[m]).unwrap();
    o.put(mode as u32, 2);
    let (least, w, vals): (i32, u32, &[i32]) = match mode {
        0 => (a.0, a.1, v),
        1 => (b.0, b.1, &d),
        _ => (c.0, c.1, &dd),
    };
    if mode > 0 {
        o.signed(v[0]);
    }
    if mode == 2 {
        o.signed(d[0]);
    }
    o.signed(least);
    o.put(w, 5);
    for x in vals {
        o.put((x - least) as u32, w);
    }
}

pub struct Packed {
    pub file: Vec<u8>,
    /// a line a clip, for the log
    pub notes: Vec<String>,
}

/// `legs`: the poses of the legs of those who sit, seat.rs POSE_F numbers each
pub fn pack(heads: &[[V; NB]], legs: &[f32], clips: &[Source]) -> Packed {
    let rig = &heads[0];
    let mut pool: Vec<Draft> = Vec::new();
    let mut out: Vec<Clip> = Vec::new();
    let mut notes = Vec::new();
    for c in clips {
        let n = c.loc.len();
        let loops = c.flags & F_LOOP != 0;
        let src: Vec<[V; TIPS]> = c.loc.iter().map(|l| tips(l, rig, rig)).collect();
        // ---- keys
        let still: Vec<bool> = (0..SLOTS).map(|s| off(c, &src, rig, s, &draft(c, s, 1), false, 0, THIN) <= THIN).collect();
        let fewest = |most: usize| -> (usize, [usize; SLOTS]) {
            let mut ks = [1usize; SLOTS];
            let mut cost = 0;
            for s in 0..SLOTS {
                if !still[s] {
                    ks[s] = most;
                    let halves: Vec<usize> = if loops {
                        core::iter::successors(Some(most), |k| (k % 2 == 0 && *k > 4).then_some(k / 2)).collect()
                    } else {
                        core::iter::successors(Some(most), |k| ((k - 1) % 2 == 0 && *k > 5).then_some((k - 1) / 2 + 1)).collect()
                    };
                    for k in halves.into_iter().rev() {
                        if k == n || off(c, &src, rig, s, &draft(c, s, k), false, 0, THIN) <= THIN {
                            ks[s] = k;
                            break;
                        }
                        if k == most {
                            return (usize::MAX, ks);
                        }
                    }
                }
                cost += ks[s] * SLOT[s].len();
            }
            (cost, ks)
        };
        let (mut keys, mut best) = (n, fewest(n));
        if loops {
            for m in 1..=n / 4 {
                let t = fewest(m * 4);
                if t.0 < best.0 {
                    (keys, best) = (m * 4, t);
                }
            }
        }
        if still.iter().all(|x| *x) {
            keys = 1;
        }
        // ---- share
        let mut refs = [Ref::default(); SLOTS];
        let mut shared = 0;
        for s in 0..SLOTS {
            let d = draft(c, s, best.1[s]);
            let mut found = None;
            'pool: for (i, p) in pool.iter().enumerate() {
                let k = p.keys();
                let fits = p.kind == d.kind && (k == 1 || (p.loops == loops && if loops { keys % k == 0 && (keys / k).is_power_of_two() } else { k == n || ((n - 1) % (k - 1) == 0 && ((n - 1) / (k - 1)).is_power_of_two()) }));
                if !fits {
                    continue;
                }
                for flip in [false, true] {
                    if flip && d.kind & 1 == 1 {
                        continue;
                    }
                    for shift in 0..if p.loops { k } else { 1 } {
                        if off(c, &src, rig, s, p, flip, shift, SHARE) <= SHARE {
                            found = Some((i, flip, shift));
                            break 'pool;
                        }
                    }
                }
            }
            let (i, flip, shift) = found.unwrap_or_else(|| {
                pool.push(d);
                (pool.len() - 1, false, 0)
            });
            shared += found.is_some() as usize;
            refs[s] = Ref { part: i as u16, mirror: flip, shift: shift as u16 };
        }
        // ---- rows: what a straight line between two of them is off, in the rig and in the tallest and the shortest body
        let mut who: Vec<&[V; NB]> = heads.iter().collect();
        who.sort_by(|a, b| a[HIPS][1].total_cmp(&b[HIPS][1]));
        let who = [rig, who[0], who[who.len() - 1]];
        let full: Vec<Vec<[V; TIPS]>> = who.iter().map(|h| c.loc.iter().map(|l| tips(l, rig, h)).collect()).collect();
        let need = |most: f32| -> usize {
            if !loops {
                return n;
            }
            if keys == 1 {
                return 1;
            }
            'k: for k in 2..n {
                for (h, full) in who.iter().zip(&full) {
                    let mut l = Local::default();
                    let at: Vec<[V; TIPS]> = (0..k)
                        .map(|r| {
                            between(c, r as f32 * n as f32 / k as f32, &mut l);
                            tips(&l, rig, h)
                        })
                        .collect();
                    for f in 0..n {
                        let x = f as f32 * k as f32 / n as f32;
                        let (a, t) = (x as usize, x.fract());
                        let m: [V; TIPS] = core::array::from_fn(|i| lerp(at[a][i], at[(a + 1) % k][i], t));
                        if apart(&m, &full[f]) > most {
                            continue 'k;
                        }
                    }
                }
                return k;
            }
            n
        };
        // (those who sit are never the player: a centimetre at the finger ends)
        let (rows, low) = if c.loose || c.flags & F_SEATED != 0 { (need(SAT), need(SAT * 2.0)) } else { (need(ROWS), need(LOW)) };
        notes.push(format!("{:14} {:4} frames  keys {:4} (hips {} legs {} {} trunk {} arms {} {})  shared {}/6  rows {} low {}", c.name, n, keys, best.1[0], best.1[1], best.1[2], best.1[3], best.1[4], best.1[5], shared, rows, low));
        out.push(Clip { len: n as u32, keys: keys as u32, rows: rows as u32, low: low as u32, flags: c.flags, set: c.set, stride: c.stride, legs: c.legs, refs });
    }
    // ---- the file
    let mut bits = Out { b: Vec::new(), n: 0 };
    let mut parts = Vec::new();
    for p in &pool {
        bits.whole();
        let k = p.keys();
        parts.extend_from_slice(&[p.kind, p.loops as u8]);
        parts.extend_from_slice(&(k as u16).to_le_bytes());
        parts.extend_from_slice(&(bits.b.len() as u32).to_le_bytes());
        for (j, &bone) in KIND_BONES[p.kind as usize].iter().enumerate() {
            let mut q: Vec<Q> = p.turns.iter().map(|t| t[j]).collect();
            for i in 1..k {
                if qdot(q[i - 1], q[i]) < 0.0 {
                    q[i] = q[i].map(|x| -x);
                }
            }
            // the number left out: the one that stays largest, all along above a half
            let least = |c: usize| q.iter().map(|x| x[c]).fold(f32::MAX, f32::min).max(-q.iter().map(|x| x[c]).fold(f32::MIN, f32::max));
            let drop = (0..4).max_by(|a, b| least(*a).total_cmp(&least(*b))).unwrap();
            let drop = if least(drop) > 0.5 { drop } else { 4 };
            if drop < 4 && q[0][drop] < 0.0 {
                q.iter_mut().for_each(|x| *x = x.map(|v| -v));
            }
            bits.put(drop as u32, 3);
            for c in (0..4).filter(|c| *c != drop) {
                put_track(&mut bits, &q.iter().map(|x| (x[c] / step(bone)).round() as i32).collect::<Vec<_>>());
            }
        }
        if p.kind == 0 {
            for c in 0..3 {
                put_track(&mut bits, &p.places.iter().map(|x| (x[c] / POS_STEP).round() as i32).collect::<Vec<_>>());
            }
        }
    }
    let mut file = Vec::new();
    file.extend_from_slice(&MAGIC.to_le_bytes());
    for v in [VERSION, out.len() as u16, pool.len() as u16, heads.len() as u16, (legs.len() / crate::seat::POSE_F) as u16, 0] {
        file.extend_from_slice(&v.to_le_bytes());
    }
    for h in heads {
        for v in h.iter().flatten() {
            file.extend_from_slice(&v.to_le_bytes());
        }
    }
    for v in legs {
        file.extend_from_slice(&v.to_le_bytes());
    }
    for c in &out {
        for v in [c.len as u16, c.keys as u16, c.rows as u16, c.low as u16, c.flags, c.set] {
            file.extend_from_slice(&v.to_le_bytes());
        }
        file.extend_from_slice(&c.stride.to_le_bytes());
        file.extend_from_slice(&c.legs.to_le_bytes());
        for r in &c.refs {
            file.extend_from_slice(&(r.part | (r.mirror as u16) << 15).to_le_bytes());
            file.extend_from_slice(&r.shift.to_le_bytes());
        }
    }
    file.extend_from_slice(&parts);
    file.extend_from_slice(&bits.b);
    let raw: usize = pool.iter().map(|p| p.keys() * KIND_BONES[p.kind as usize].len()).sum();
    notes.push(format!("{} clips, {} parts for {} places, {} turns kept of {}; {} bytes, {} of them the parts' numbers ({:.1} bits a turn)", out.len(), pool.len(), out.len() * SLOTS, raw,
        clips.iter().map(|c| c.loc.len() * 17).sum::<usize>(), file.len(), bits.b.len(), bits.b.len() as f32 * 8.0 / raw as f32));
    Packed { file, notes }
}
