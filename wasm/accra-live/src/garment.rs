//! live.ts LiveGarment: a garment's cloth, made from its spec on the body at rest (its constructor), and stepped a
//! frame at a time (step, and what step runs: planes, windField, air, stretch, bend, tether, collide, place), its
//! render positions and normals out (render). Line for line the TypeScript's, in its order: the same Maps' and Sets'
//! insertion orders, the same sorts (stable, on the same keys), the same f64 arithmetic in the same order, the page's
//! own Math functions (jsmath.rs), and Float32Array rounding where it stores into one.
use crate::body::Body;
use crate::cells::{Cells, FxMap, FxSet, Heap};
use crate::geom::{closest, dihedral, frame_on, normals_at};
use crate::jsmath::{self, atan2, cos, hypot3, max, max3, min, min3, pow, round, sin, truthy, PI};

/// live.ts LIVE (Kobina's values, as they are)
pub mod live {
    pub const SUBSTEPS: usize = 6;
    pub const PASSES: usize = 3;
    pub const LIGHT: f64 = 0.0;
    pub const FLOOR_MASS: f64 = 0.5;
    pub const G: f64 = 9.81;
    pub const RHO_AIR: f64 = 1.2;
    pub const CN: f64 = 1.1;
    pub const CT: f64 = 0.04;
    pub const RHO_SOFT: f64 = 0.14;
    pub const RHO_STIFF: f64 = 0.36;
    pub const BEND_SOFT: f64 = 0.008;
    pub const BEND_STIFF: f64 = 0.06;
    pub const TAPE_BEND: f64 = 0.06;
    pub const TAPE_WEIGHT: f64 = 0.25;
    pub const KEEP: f64 = 0.6;
    pub const SETTLE_AFTER: f64 = 1.0;
    pub const SETTLE_OVER: f64 = 1.0;
    pub const SETTLE_KEEP: f64 = 0.02;
    pub const STILL: f64 = 2.5e-4;
    pub const RESTLESS: f64 = 0.02;
    pub const STILL_MOST: f64 = 0.005;
    pub const SLEEP_AFTER: f64 = 2.5;
    pub const SAME_POSE: f64 = 1e-5;
    pub const MU_S: f64 = 0.7;
    pub const MU_K: f64 = 0.45;
    pub const BAND: f64 = 0.025;
    pub const BAND_NEAR: f64 = 0.015;
    pub const UP: f64 = 0.55;
    pub const REST: f64 = 0.008;
    pub const SHOD: f64 = 0.05;
    pub const COLLAR: f64 = 0.07;
    pub const LAYER: f64 = 0.006;
    pub const MIN: f64 = 0.002;
    pub const STRUT_AT: [f64; 2] = [0.04, 0.12];
    pub const STRUT_SLACK: f64 = 0.002;
    /// Math.PI / 4
    pub const STRUT_TURN: f64 = std::f64::consts::PI / 4.0;
    pub const SLACK: f64 = 0.015;
    pub const ENV: f64 = 0.5;
    pub const ENV_MAX: f64 = 0.3;
    pub const FLOOR_GAP: f64 = 0.003;
    pub const SPEED: f64 = 8.0;
    pub const AIR_CAP: f64 = 400.0;
    pub const INSIDE: f64 = 0.015;
    pub const BEHIND: f64 = 0.025;
    pub const OVER: f64 = 0.02;
    pub const GAP: f64 = 0.002;
    pub const STITCH: f64 = 0.004;
    pub const REACH: f64 = 0.08;
    pub const STAY: f64 = 0.002;
    pub const FACING: f64 = 0.5;
    pub const ASTRAY: f64 = 0.04;
    pub const GUIDED: f64 = 0.5;
    pub const SMALL: f64 = 0.07;
    pub const ONTO: f64 = 0.015;
    pub const ON_SHARE: f64 = 0.5;
    pub const FOLLOW: f64 = 0.85;
    pub const SNUG: f64 = 0.03;
    pub const LOOSE: f64 = 0.08;
    pub const GIVE: f64 = 0.35;
    pub const JUMP_FROM: f64 = 0.04;
    pub const JUMP_TO: f64 = 0.12;
    pub const BETWEEN: bool = true;
    pub const BEND_STEP: f64 = 1.0;
}
use live::*;

/// a garment is asleep after more than this many still frames (half a second)
pub const QUIET: i32 = 30;

/// BODY_REGIONS (contract.ts): the upper arms', the forearms', the hands'
const UPPER_ARM: [u8; 2] = [4, 5];
const FOREARM: [u8; 2] = [6, 7];
const HAND: [u8; 2] = [8, 9];

/// a cloth's areal density (kg/m²) and bending length (m): live.ts clothOf
pub fn cloth_of(stiffness: f64, weight: Option<f64>) -> (f64, f64) {
    let st = min(1.0, max(0.0, stiffness));
    let rho = match weight {
        Some(w) if w > 0.0 => w,
        _ => RHO_SOFT + (RHO_STIFF - RHO_SOFT) * st,
    };
    (rho, BEND_SOFT * pow(BEND_STIFF / BEND_SOFT, st))
}

/// a quantile of `a` (q 0..1): Float64Array.from(a).sort(), its element at floor(q·(n−1))
fn quantile(a: &[f64], q: f64) -> f64 {
    if a.is_empty() {
        return 0.0;
    }
    let mut s = a.to_vec();
    // (a typed array's sort: numeric, −0 before +0, NaN last; total_cmp's order for these)
    s.sort_by(|x, y| x.total_cmp(y));
    let n = s.len() as f64;
    let i = min(n - 1.0, max(0.0, (q * (n - 1.0)).floor()));
    s[i as usize]
}

/// the air on the step: the wind's velocity, how much it gusts, its clock, the fictitious acceleration (LiveAir)
#[derive(Clone, Copy)]
pub struct Air {
    pub wind: [f64; 3],
    pub gust: f64,
    pub time: f64,
    pub accel: Option<[f64; 3]>,
}

/// a garment as the page gives it (LiveSpec)
pub struct Spec<'a> {
    pub positions: &'a [f32],
    pub index: &'a [u32],
    pub rigid: Vec<u8>,
    pub support: &'a [u32],
    pub stiffness: f64,
    pub weight: Option<f64>,
    /// carry.opening, carry.rest, carry.shoes: each `!== false`
    pub opening: bool,
    pub rest: bool,
    pub shoes: bool,
    pub shod: Option<Vec<u32>>,
    pub taped: Option<Vec<u32>>,
    pub worn: Option<Vec<u32>>,
    pub pins: Option<Vec<u32>>,
    pub unpins: Option<Vec<u32>>,
}

pub struct Garment {
    pub n: usize,
    pub of: Vec<u32>,
    pub first: Vec<u32>,
    pub tri: Vec<u32>,
    rigid_tri: Vec<u32>,
    rigid_of: Vec<u8>,
    pub x: Vec<f64>,
    prev: Vec<f64>,
    v: Vec<f64>,
    g0: Vec<f64>,
    g1: Vec<f64>,
    gs: Vec<f64>,
    pub w: Vec<f64>,
    pub pinned: Vec<u8>,
    free: Vec<i32>,
    pub lead: Vec<i32>,
    followers: Vec<i32>,
    bind_t: Vec<i32>,
    bind_b: Vec<f64>,
    fr: [f64; 12],
    #[allow(dead_code)]
    pub why: Vec<u8>,
    ea: Vec<i32>,
    eb: Vec<i32>,
    el0: Vec<f64>,
    el: Vec<f64>,
    hi: Vec<i32>,
    h0: Vec<f64>,
    hc: Vec<f64>,
    h_tape: Vec<u8>,
    rho: f64,
    bend_length: f64,
    lam: Vec<f64>,
    pub anchor: Vec<i32>,
    pub tlen: Vec<f64>,
    tnow: Vec<f64>,
    pub env: Vec<f64>,
    pub sta: Vec<i32>,
    pub stb: Vec<i32>,
    stl0: Vec<f64>,
    stl: Vec<f64>,
    carry: Vec<f64>,
    carry_now: Vec<f64>,
    arm: Vec<u8>,
    pub clear: Vec<f64>,
    pub ceil: Vec<f64>,
    pub rest_d: Vec<f64>,
    pub rest_n: Vec<f64>,
    near: Vec<i32>,
    plane: Vec<f64>,
    pub has: Vec<u8>,
    robin: i64,
    #[allow(dead_code)]
    kept_tri: Vec<i32>,
    n_now: Vec<f64>,
    n_guide: Vec<f64>,
    rid_tri: Vec<i32>,
    ridden: Vec<i32>,
    local: Vec<f64>,
    air_tri: Vec<i32>,
    wind_at: Vec<f64>,
    accel: Vec<f64>,
    start: Vec<f64>,
    pub quiet: i32,
    pub moved: f64,
    pub calm: f64,
    /// render's scratch: the welded cloth's normals, the rigid groups'
    scratch_n: Vec<f64>,
    scratch_m: Vec<f64>,
}

/// union-find's find with path halving (live.ts `find`, `fd`)
#[inline]
fn find(parent: &mut [i32], mut i: usize) -> usize {
    while parent[i] as usize != i {
        parent[i] = parent[parent[i] as usize];
        i = parent[i] as usize;
    }
    i
}

/// a CSR list of each vertex's items, in the order pushed
struct Lists {
    start: Vec<u32>,
    items: Vec<u32>,
}
impl Lists {
    /// from (vertex, item) pairs in push order
    fn new(n: usize, pairs: &[(u32, u32)]) -> Lists {
        let mut start = vec![0u32; n + 1];
        for &(v, _) in pairs {
            start[v as usize + 1] += 1;
        }
        for v in 0..n {
            start[v + 1] += start[v];
        }
        let mut fill: Vec<u32> = start[..n].to_vec();
        let mut items = vec![0u32; pairs.len()];
        for &(v, u) in pairs {
            items[fill[v as usize] as usize] = u;
            fill[v as usize] += 1;
        }
        Lists { start, items }
    }
    #[inline]
    fn of(&self, v: usize) -> &[u32] {
        &self.items[self.start[v] as usize..self.start[v + 1] as usize]
    }
}

impl Garment {
    pub fn new(s: &Spec, body: &Body) -> Garment {
        // weld the render vertices into the cloth
        let p = s.positions;
        let nr = p.len() / 3;
        let mut at: FxMap<[u64; 3], u32> = FxMap::default();
        let mut of = vec![0u32; nr];
        let mut first: Vec<u32> = Vec::new();
        for r in 0..nr {
            let k = [
                jsmath::key_bits(round(p[3 * r] as f64 * 1e6)),
                jsmath::key_bits(round(p[3 * r + 1] as f64 * 1e6)),
                jsmath::key_bits(round(p[3 * r + 2] as f64 * 1e6)),
            ];
            let c = *at.entry(k).or_insert_with(|| {
                first.push(r as u32);
                (first.len() - 1) as u32
            });
            of[r] = c;
        }
        let n = first.len();
        let mut xx = vec![0f64; 3 * n];
        for c in 0..n {
            let r = first[c] as usize;
            xx[3 * c] = p[3 * r] as f64;
            xx[3 * c + 1] = p[3 * r + 1] as f64;
            xx[3 * c + 2] = p[3 * r + 2] as f64;
        }
        let xr = &xx;
        let dist = |a: usize, b: usize| hypot3(xr[3 * a] - xr[3 * b], xr[3 * a + 1] - xr[3 * b + 1], xr[3 * a + 2] - xr[3 * b + 2]);
        let rig = |r: u32| -> u8 { *s.rigid.get(r as usize).unwrap_or(&0) };
        let mut group = vec![0u8; n];
        for c in 0..n {
            group[c] = rig(first[c]);
        }
        let mut tri_all: Vec<u32> = Vec::new();
        let mut t = 0;
        while t + 2 < s.index.len() {
            let (a, b, c) = (of[s.index[t] as usize], of[s.index[t + 1] as usize], of[s.index[t + 2] as usize]);
            if a != b && b != c && a != c {
                tri_all.extend_from_slice(&[a, b, c]);
            }
            t += 3;
        }
        let mut rigid_tri: Vec<u32> = Vec::new();
        let mut t = 0;
        while t + 2 < s.index.len() {
            if rig(s.index[t]) != 0 && rig(s.index[t + 1]) != 0 && rig(s.index[t + 2]) != 0 {
                rigid_tri.extend_from_slice(&s.index[t..t + 3]);
            }
            t += 3;
        }
        let ta = &tri_all;
        let nt = ta.len() / 3;
        let is_cloth = |t: usize, group: &[u8]| group[ta[3 * t] as usize] == 0 && group[ta[3 * t + 1] as usize] == 0 && group[ta[3 * t + 2] as usize] == 0;
        // areas, the cloth's normals at rest
        let mut area = vec![0f64; nt];
        let mut n0 = vec![0f64; 3 * n];
        for t in 0..nt {
            let (a, b, c) = (3 * ta[3 * t] as usize, 3 * ta[3 * t + 1] as usize, 3 * ta[3 * t + 2] as usize);
            let (ux, uy, uz) = (xr[b] - xr[a], xr[b + 1] - xr[a + 1], xr[b + 2] - xr[a + 2]);
            let (vx, vy, vz) = (xr[c] - xr[a], xr[c + 1] - xr[a + 1], xr[c + 2] - xr[a + 2]);
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            area[t] = 0.5 * hypot3(nx, ny, nz);
            for o in [a, b, c] {
                n0[o] += nx;
                n0[o + 1] += ny;
                n0[o + 2] += nz;
            }
        }
        // edges and hinges (the cloth's), each edge's triangles' area
        let mut index: FxMap<u64, u32> = FxMap::default();
        let (mut ea, mut eb, mut opp, mut e_a): (Vec<i32>, Vec<i32>, Vec<i32>, Vec<f64>) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for t in 0..nt {
            if !is_cloth(t, &group) {
                continue;
            }
            for k in 0..3 {
                let a = ta[3 * t + k];
                let b = ta[3 * t + (k + 1) % 3];
                let c = ta[3 * t + (k + 2) % 3];
                let key = if a < b { a as u64 * n as u64 + b as u64 } else { b as u64 * n as u64 + a as u64 };
                let e = match index.get(&key) {
                    None => {
                        let e = ea.len();
                        index.insert(key, e as u32);
                        ea.push(a as i32);
                        eb.push(b as i32);
                        opp.push(c as i32);
                        opp.push(-1);
                        e_a.push(0.0);
                        e
                    }
                    Some(&e) => {
                        let e = e as usize;
                        if opp[2 * e + 1] == -1 {
                            opp[2 * e + 1] = c as i32;
                        } else {
                            opp[2 * e + 1] = -2;
                        }
                        e
                    }
                };
                e_a[e] += area[t];
            }
        }
        // the pieces, sewn where they meet
        let mut parent: Vec<i32> = (0..n as i32).collect();
        for e in 0..ea.len() {
            let ra = find(&mut parent, ea[e] as usize);
            let rb = find(&mut parent, eb[e] as usize);
            if ra != rb {
                parent[ra] = rb as i32;
            }
        }
        let mut piece = vec![0i32; n];
        for i in 0..n {
            piece[i] = find(&mut parent, i) as i32;
        }
        let mut seams = Cells::new(STITCH);
        for v in 0..n {
            if group[v] == 0 {
                seams.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
            }
        }
        let n_edges = ea.len();
        for v in 0..n {
            if group[v] != 0 {
                continue;
            }
            let mut best = -1i64;
            let mut bd = STITCH;
            seams.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], 1, |u| {
                let u = u as usize;
                if u > v && find(&mut parent, u) != find(&mut parent, v) {
                    let d = dist(u, v);
                    if d < bd {
                        bd = d;
                        best = u as i64;
                    }
                }
            });
            if best >= 0 {
                ea.push(v as i32);
                eb.push(best as i32);
                opp.push(-3);
                opp.push(-3);
                e_a.push(0.0);
            }
        }
        for e in n_edges..ea.len() {
            let ra = find(&mut parent, ea[e] as usize);
            let rb = find(&mut parent, eb[e] as usize);
            if ra != rb {
                parent[ra] = rb as i32;
            }
        }

        // the body under each point at rest: its distance off the skin, the skin's normal
        let mut d = vec![f64::INFINITY; n];
        let mut nb = vec![0f64; 3 * n];
        let mut near = vec![-1i32; n];
        let (bp, bn) = (&body.pos, &body.nrm);
        let on_body = |v: usize, b: i32, near: &mut [i32], d: &mut [f64], nb: &mut [f64]| {
            let (x, y, z) = (xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
            let b = body.walk(x, y, z, b) as usize;
            near[v] = b as i32;
            d[v] = (x - bp[3 * b] as f64) * bn[3 * b] as f64 + (y - bp[3 * b + 1] as f64) * bn[3 * b + 1] as f64 + (z - bp[3 * b + 2] as f64) * bn[3 * b + 2] as f64;
            nb[3 * v] = bn[3 * b] as f64;
            nb[3 * v + 1] = bn[3 * b + 1] as f64;
            nb[3 * v + 2] = bn[3 * b + 2] as f64;
        };
        let mut queue: Vec<u32> = Vec::new();
        for v in 0..n {
            let b = body.search(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], 2);
            if b >= 0 {
                on_body(v, b, &mut near, &mut d, &mut nb);
                queue.push(v as u32);
            }
        }
        {
            let mut pairs: Vec<(u32, u32)> = Vec::with_capacity(6 * nt);
            for t in 0..nt {
                for k in 0..3 {
                    let a = ta[3 * t + k];
                    pairs.push((a, ta[3 * t + (k + 1) % 3]));
                    pairs.push((a, ta[3 * t + (k + 2) % 3]));
                }
            }
            let nbs = Lists::new(n, &pairs);
            let mut q = 0usize;
            let out = |q: &mut usize, queue: &mut Vec<u32>, near: &mut Vec<i32>, d: &mut Vec<f64>, nb: &mut Vec<f64>| {
                while *q < queue.len() {
                    let v = queue[*q] as usize;
                    for &u in nbs.of(v) {
                        if near[u as usize] < 0 {
                            let b = near[v];
                            on_body(u as usize, b, near, d, nb);
                            queue.push(u);
                        }
                    }
                    *q += 1;
                }
            };
            out(&mut q, &mut queue, &mut near, &mut d, &mut nb);
            while queue.len() < n {
                let mut reached = Cells::new(ONTO);
                let before = queue.len();
                for &v in &queue {
                    let v = v as usize;
                    reached.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
                }
                for v in 0..n {
                    if near[v] >= 0 {
                        continue;
                    }
                    let mut best = -1i64;
                    let mut bd = ONTO;
                    reached.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], 1, |u| {
                        let e = dist(u as usize, v);
                        if e < bd {
                            bd = e;
                            best = u as i64;
                        }
                    });
                    if best >= 0 {
                        let b = near[best as usize];
                        on_body(v, b, &mut near, &mut d, &mut nb);
                        queue.push(v as u32);
                    }
                }
                if queue.len() == before {
                    break;
                }
                out(&mut q, &mut queue, &mut near, &mut d, &mut nb);
            }
        }
        // a garment made with a thickness: its inside follows the outside over it
        let mut lead = vec![-1i32; n];
        let mut why = vec![0u8; n];
        let adj = {
            let mut pairs: Vec<(u32, u32)> = Vec::with_capacity(2 * n_edges);
            for e in 0..n_edges {
                pairs.push((ea[e] as u32, eb[e] as u32));
                pairs.push((eb[e] as u32, ea[e] as u32));
            }
            Lists::new(n, &pairs)
        };
        let adj_has = |v: usize, u: u32| adj.of(v).contains(&u);
        let ni = n as i32;
        // (a small piece rides on the cloth by it)
        {
            let mut lo: Vec<Option<[f64; 6]>> = vec![None; n];
            for v in 0..n {
                let k = piece[v] as usize;
                let mut b = lo[k].unwrap_or([f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY]);
                for j in 0..3 {
                    b[j] = min(b[j], xr[3 * v + j]);
                    b[3 + j] = max(b[3 + j], xr[3 * v + j]);
                }
                lo[k] = Some(b);
            }
            for v in 0..n {
                let b = lo[piece[v] as usize].unwrap();
                if group[v] == 0 && hypot3(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < SMALL {
                    lead[v] = ni;
                    why[v] = 7;
                }
            }
        }
        // (a piece lying on another rides on the cloth it lies on)
        // count of each piece (all its points), in insertion order
        let mut count = vec![0u32; n];
        let mut piece_order: Vec<u32> = Vec::new();
        for v in 0..n {
            let k = piece[v] as usize;
            if count[k] == 0 {
                piece_order.push(k as u32);
            }
            count[k] += 1;
        }
        {
            let mut pieces = piece_order.clone();
            // (stable: ties in the Map's insertion order)
            pieces.sort_by(|a, b| count[*b as usize].cmp(&count[*a as usize]));
            let mut of_piece: Vec<Vec<u32>> = vec![Vec::new(); n];
            for v in 0..n {
                if group[v] == 0 && d[v].is_finite() {
                    of_piece[piece[v] as usize].push(v as u32);
                }
            }
            let mut cells = Cells::new(2.0 * ONTO);
            let mut rides = vec![false; n];
            let mut q = [0f64; 4];
            let on2 = ONTO * ONTO;
            let (mut lo, mut hi) = ([0f64; 3], [0f64; 3]);
            for t in 0..nt {
                if !is_cloth(t, &group) || !d[ta[3 * t] as usize].is_finite() {
                    continue;
                }
                let (a, b, c) = (3 * ta[3 * t] as usize, 3 * ta[3 * t + 1] as usize, 3 * ta[3 * t + 2] as usize);
                for j in 0..3 {
                    lo[j] = min3(xr[a + j], xr[b + j], xr[c + j]) - ONTO;
                    hi[j] = max3(xr[a + j], xr[b + j], xr[c + j]) + ONTO;
                }
                cells.add_box(t as u32, &lo, &hi);
            }
            for &k in pieces.iter().skip(1) {
                let k = k as usize;
                let vs = &of_piece[k];
                if vs.is_empty() || lead[vs[0] as usize] >= 0 {
                    continue;
                }
                let mut on = 0usize;
                for &v in vs {
                    let o = 3 * v as usize;
                    let mut hit = false;
                    cells.near(xr[o], xr[o + 1], xr[o + 2], 0, |t| {
                        let t = t as usize;
                        let u = ta[3 * t] as usize;
                        let pu = piece[u] as usize;
                        if hit || pu == k || rides[pu] || (count[pu] as usize) < vs.len() {
                            return;
                        }
                        closest(xr, o, 3 * u, 3 * ta[3 * t + 1] as usize, 3 * ta[3 * t + 2] as usize, &mut q);
                        if q[3] <= on2 {
                            hit = true;
                        }
                    });
                    if hit {
                        on += 1;
                    }
                }
                if (on as f64) < ON_SHARE * vs.len() as f64 {
                    continue;
                }
                rides[k] = true;
                for &v in vs {
                    lead[v as usize] = ni;
                    why[v as usize] = 8;
                }
            }
        }
        {
            let mut cloths = Cells::new(INSIDE);
            for v in 0..n {
                if group[v] == 0 {
                    cloths.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
                }
            }
            for v in 0..n {
                if group[v] != 0 || lead[v] >= 0 || !d[v].is_finite() {
                    continue;
                }
                let o = 3 * v;
                // (facing the body: an inside)
                if n0[o] * nb[o] + n0[o + 1] * nb[o + 1] + n0[o + 2] * nb[o + 2] >= 0.0 {
                    continue;
                }
                let mut best = -1i64;
                let mut bd = INSIDE;
                cloths.near(xr[o], xr[o + 1], xr[o + 2], 1, |u| {
                    let uu = u as usize;
                    if uu == v || adj_has(v, u) || piece[uu] != piece[v] || lead[uu] >= 0 || !(d[uu] > d[v] + 0.0005) {
                        return;
                    }
                    let (dx, dy, dz) = (xr[3 * uu] - xr[o], xr[3 * uu + 1] - xr[o + 1], xr[3 * uu + 2] - xr[o + 2]);
                    let l = (dx * dx + dy * dy + dz * dz).sqrt();
                    if l < bd && dx * nb[o] + dy * nb[o + 1] + dz * nb[o + 2] >= 0.6 * l && n0[3 * uu] * nb[o] + n0[3 * uu + 1] * nb[o + 1] + n0[3 * uu + 2] * nb[o + 2] > 0.0 {
                        bd = l;
                        best = uu as i64;
                    }
                });
                if best < 0 {
                    let m = hypot3(n0[o], n0[o + 1], n0[o + 2]);
                    cloths.near(xr[o], xr[o + 1], xr[o + 2], 1, |u| {
                        let uu = u as usize;
                        if uu == v || adj_has(v, u) || piece[uu] != piece[v] || lead[uu] >= 0 {
                            return;
                        }
                        let (dx, dy, dz) = (xr[3 * uu] - xr[o], xr[3 * uu + 1] - xr[o + 1], xr[3 * uu + 2] - xr[o + 2]);
                        let l = (dx * dx + dy * dy + dz * dz).sqrt();
                        if l < bd && -(dx * n0[o] + dy * n0[o + 1] + dz * n0[o + 2]) >= 0.6 * l * m && n0[3 * uu] * n0[o] + n0[3 * uu + 1] * n0[o + 1] + n0[3 * uu + 2] * n0[o + 2] < 0.0 {
                            bd = l;
                            best = uu as i64;
                        }
                    });
                }
                if best >= 0 {
                    lead[v] = best as i32;
                    why[v] = 1;
                }
            }
        }
        // (a leader that follows: its own leader, out to the outside)
        for v in 0..n {
            let mut u = lead[v];
            while u >= 0 && u < ni && lead[u as usize] >= 0 {
                u = lead[u as usize];
            }
            lead[v] = u;
        }
        // (a scrap of an inside, more than half its neighbours following, follows too)
        {
            let mut pairs: Vec<(u32, u32)> = Vec::new();
            for t in 0..nt {
                if is_cloth(t, &group) {
                    for k in 0..3 {
                        let a = ta[3 * t + k];
                        pairs.push((a, ta[3 * t + (k + 1) % 3]));
                        pairs.push((a, ta[3 * t + (k + 2) % 3]));
                    }
                }
            }
            // (a Set each: the neighbours once; their order is nothing to a count)
            let mut lists = Lists::new(n, &pairs);
            let mut items: Vec<u32> = Vec::with_capacity(lists.items.len());
            let mut start = vec![0u32; n + 1];
            for v in 0..n {
                let s0 = lists.start[v] as usize;
                let s1 = lists.start[v + 1] as usize;
                let l = &mut lists.items[s0..s1];
                l.sort_unstable();
                let mut last = u32::MAX;
                for &u in l.iter() {
                    if u != last {
                        items.push(u);
                        last = u;
                    }
                }
                start[v + 1] = items.len() as u32;
            }
            let nbs = Lists { start, items };
            for _round in 0..8 {
                let mut peel: Vec<u32> = Vec::new();
                for v in 0..n {
                    let l = nbs.of(v);
                    if group[v] != 0 || lead[v] >= 0 || l.is_empty() {
                        continue;
                    }
                    let mut f = 0usize;
                    for &u in l {
                        if lead[u as usize] >= 0 {
                            f += 1;
                        }
                    }
                    if 2 * f > l.len() {
                        peel.push(v as u32);
                    }
                }
                if peel.is_empty() {
                    break;
                }
                for &v in &peel {
                    lead[v as usize] = ni;
                    why[v as usize] = 9;
                }
            }
        }
        // the cloth simulated is its triangles with no follower; a point in none follows the nearest in one
        let mut kept = vec![0u8; n];
        for t in 0..nt {
            if !is_cloth(t, &group) {
                continue;
            }
            let (a, b, cc) = (ta[3 * t] as usize, ta[3 * t + 1] as usize, ta[3 * t + 2] as usize);
            if lead[a] < 0 && lead[b] < 0 && lead[cc] < 0 {
                kept[a] = 1;
                kept[b] = 1;
                kept[cc] = 1;
            }
        }
        {
            let mut into = Cells::new(0.02);
            for v in 0..n {
                if kept[v] != 0 {
                    into.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
                }
            }
            for v in 0..n {
                if group[v] != 0 || kept[v] != 0 || lead[v] >= 0 {
                    continue;
                }
                let mut best = -1i64;
                let mut bd = f64::INFINITY;
                let mut r = 1;
                while r <= 4 && best < 0 {
                    into.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], r, |u| {
                        let du = dist(u as usize, v);
                        if du < bd {
                            bd = du;
                            best = u as i64;
                        }
                    });
                    r += 1;
                }
                lead[v] = best as i32;
                if best >= 0 {
                    why[v] = 2;
                }
            }
        }
        // (a point far lighter than the cloth about it follows the nearest that isn't: LIVE.light, 0 = none)
        #[allow(clippy::absurd_extreme_comparisons)]
        if LIGHT > 0.0 {
            let mut own = vec![0f64; n];
            for t in 0..nt {
                if !is_cloth(t, &group) {
                    continue;
                }
                let (a, b, cc) = (ta[3 * t] as usize, ta[3 * t + 1] as usize, ta[3 * t + 2] as usize);
                if lead[a] < 0 && lead[b] < 0 && lead[cc] < 0 {
                    own[a] += area[t] / 3.0;
                    own[b] += area[t] / 3.0;
                    own[cc] += area[t] / 3.0;
                }
            }
            let mut ms: Vec<f64> = Vec::new();
            for v in 0..n {
                if group[v] == 0 && lead[v] < 0 && own[v] > 0.0 {
                    ms.push(own[v]);
                }
            }
            let light = LIGHT * quantile(&ms, 0.5);
            let mut heavy = Cells::new(0.02);
            for v in 0..n {
                if group[v] == 0 && lead[v] < 0 && own[v] >= light {
                    heavy.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
                }
            }
            for v in 0..n {
                if group[v] != 0 || lead[v] >= 0 || own[v] >= light {
                    continue;
                }
                let mut best = -1i64;
                let mut bd = f64::INFINITY;
                let mut r = 1;
                while r <= 4 && best < 0 {
                    heavy.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], r, |u| {
                        let du = dist(u as usize, v);
                        if du < bd {
                            bd = du;
                            best = u as i64;
                        }
                    });
                    r += 1;
                }
                if best >= 0 {
                    lead[v] = best as i32;
                    why[v] = 3;
                }
            }
        }
        // (worn on the leg itself, a sock: carried by it)
        let mut worn = vec![0u8; n];
        if let Some(wv) = &s.worn {
            if s.shoes {
                for &r in wv {
                    let c = of[r as usize] as usize;
                    if group[c] == 0 {
                        worn[c] = 1;
                        lead[c] = -1;
                    }
                }
            }
        }
        let outer = |v: usize, lead: &[i32]| group[v] == 0 && lead[v] < 0;
        let mut near0: Vec<f64> = Vec::new();
        for v in 0..n {
            if outer(v, &lead) && worn[v] == 0 && d[v].is_finite() && d[v] > -0.01 {
                near0.push(d[v]);
            }
        }
        let d_low = max(0.0, quantile(&near0, 0.05));
        // the graph along the cloth (its edges and stitches)
        let ne = ea.len();
        let mut nbr_start = vec![0i32; n + 1];
        for e in 0..ne {
            nbr_start[ea[e] as usize + 1] += 1;
            nbr_start[eb[e] as usize + 1] += 1;
        }
        for v in 0..n {
            nbr_start[v + 1] += nbr_start[v];
        }
        let mut nbr = vec![0i32; nbr_start[n] as usize];
        let mut nlen = vec![0f64; nbr_start[n] as usize];
        {
            let mut nf: Vec<i32> = nbr_start[..n].to_vec();
            for e in 0..ne {
                let (a, b) = (ea[e] as usize, eb[e] as usize);
                let l = dist(a, b);
                nlen[nf[a] as usize] = l;
                nbr[nf[a] as usize] = b as i32;
                nf[a] += 1;
                nlen[nf[b] as usize] = l;
                nbr[nf[b] as usize] = a as i32;
                nf[b] += 1;
            }
        }
        let along = |from: &[u32], limit: f64| -> (Vec<f64>, Vec<i32>, Vec<i32>) {
            let mut dd = vec![f64::INFINITY; n];
            let mut src = vec![-1i32; n];
            let mut back = vec![-1i32; n];
            let mut heap = Heap::new(n);
            for &v in from {
                dd[v as usize] = 0.0;
                src[v as usize] = v as i32;
                heap.push(0.0, v as i32);
            }
            while heap.size > 0 {
                let (dv, v) = heap.pop();
                let v = v as usize;
                if dv > dd[v] || dv > limit {
                    continue;
                }
                for i in nbr_start[v] as usize..nbr_start[v + 1] as usize {
                    let u = nbr[i] as usize;
                    let nd = dv + nlen[i];
                    if nd < dd[u] {
                        dd[u] = nd;
                        src[u] = src[v];
                        back[u] = v as i32;
                        heap.push(nd, u as i32);
                    }
                }
            }
            (dd, src, back)
        };
        // carried: the support opening's band where it sits on the body, and wherever it rests on skin that faces up
        let mut pinned = vec![0u8; n];
        let mut sup: Vec<u32> = Vec::new();
        let mut in_sup = vec![false; n];
        let mut outs = Cells::new(ONTO);
        for v in 0..n {
            if outer(v, &lead) {
                outs.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
            }
        }
        let outer_of = |v: usize, lead: &[i32]| -> i64 {
            if outer(v, lead) {
                return v as i64;
            }
            let mut best = -1i64;
            let mut bd = f64::INFINITY;
            outs.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], 2, |u| {
                let du = dist(u as usize, v);
                if du < bd {
                    bd = du;
                    best = u as i64;
                }
            });
            best
        };
        for &r in s.support {
            let v = outer_of(of[r as usize] as usize, &lead);
            if v >= 0 && !in_sup[v as usize] {
                in_sup[v as usize] = true;
                sup.push(v as u32);
            }
        }
        if !sup.is_empty() && s.opening {
            let (dd, _, _) = along(&sup, BAND);
            let band = |v: usize| outer(v, &lead) && dd[v] <= BAND && d[v] > -0.01;
            let mut off: Vec<f64> = Vec::new();
            for v in 0..n {
                if band(v) && d[v].is_finite() {
                    off.push(d[v]);
                }
            }
            let nearer = max(d_low, quantile(&off, 0.05)) + BAND_NEAR;
            for v in 0..n {
                if band(v) && d[v] <= nearer {
                    pinned[v] = 1;
                }
            }
            // (an interfaced band there, carried whole)
            let mut biggest = -1i64;
            let mut most = 0u32;
            for &k in &piece_order {
                let c = count[k as usize];
                if c > most {
                    most = c;
                    biggest = k as i64;
                }
            }
            let mut meets: Vec<Option<f64>> = vec![None; n];
            let mut reach: Vec<Option<f64>> = vec![None; n];
            for v in 0..n {
                if !outer(v, &lead) || piece[v] as i64 == biggest {
                    continue;
                }
                let mut m = f64::INFINITY;
                for &u in &sup {
                    m = min(m, dist(u as usize, v));
                }
                let k = piece[v] as usize;
                meets[k] = Some(min(meets[k].unwrap_or(f64::INFINITY), m));
                reach[k] = Some(max(reach[k].unwrap_or(0.0), m));
            }
            for v in 0..n {
                let k = piece[v] as usize;
                if outer(v, &lead) && meets[k].unwrap_or(f64::INFINITY) <= 2.0 * STITCH && reach[k].unwrap_or(f64::INFINITY) <= COLLAR {
                    pinned[v] = 1;
                }
            }
        }
        if s.rest {
            for v in 0..n {
                if outer(v, &lead) && d[v] > -0.01 && d[v] <= d_low + REST && nb[3 * v + 1] >= UP {
                    pinned[v] = 1;
                }
            }
        }
        if let Some(sh) = &s.shod {
            if s.shoes {
                for &r in sh {
                    let v = outer_of(of[r as usize] as usize, &lead);
                    if v >= 0 && d[v as usize] > -0.01 && d[v as usize] <= SHOD {
                        pinned[v as usize] = 1;
                    }
                }
            }
        }
        if s.worn.is_some() && s.shoes {
            for v in 0..n {
                if worn[v] != 0 {
                    pinned[v] = 1;
                } else if outer(v, &lead) && d[v] > -0.01 && d[v] <= SHOD {
                    let mut on = false;
                    outs.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], 1, |u| {
                        if worn[u as usize] != 0 && dist(u as usize, v) <= ONTO {
                            on = true;
                        }
                    });
                    if on {
                        pinned[v] = 1;
                    }
                }
            }
        }
        if let Some(up) = &s.unpins {
            for &r in up {
                let v = outer_of(of[r as usize] as usize, &lead);
                if v >= 0 {
                    pinned[v as usize] = 0;
                }
            }
        }
        if let Some(ps) = &s.pins {
            for &r in ps {
                let v = outer_of(of[r as usize] as usize, &lead);
                if v >= 0 {
                    pinned[v as usize] = 1;
                }
            }
        }
        // (nothing carried: the support opening whole, else the points nearest the skin)
        if !pinned.iter().any(|&p| p != 0) {
            if !sup.is_empty() {
                for &v in &sup {
                    if outer(v as usize, &lead) {
                        pinned[v as usize] = 1;
                    }
                }
            } else {
                for v in 0..n {
                    if outer(v, &lead) && d[v] <= d_low + 0.002 {
                        pinned[v] = 1;
                    }
                }
            }
        }
        // (the graph along the kept cloth: a piece of it joined to nothing carried follows)
        {
            let mut par: Vec<i32> = (0..n as i32).collect();
            for e in 0..ne {
                if outer(ea[e] as usize, &lead) && outer(eb[e] as usize, &lead) {
                    let ra = find(&mut par, ea[e] as usize);
                    let rb = find(&mut par, eb[e] as usize);
                    if ra != rb {
                        par[ra] = rb as i32;
                    }
                }
            }
            let mut held = vec![0u8; n];
            for v in 0..n {
                if pinned[v] != 0 && outer(v, &lead) {
                    let r = find(&mut par, v);
                    held[r] = 1;
                }
            }
            for v in 0..n {
                if outer(v, &lead) && held[find(&mut par, v)] == 0 {
                    lead[v] = ni;
                    why[v] = 4;
                }
            }
        }
        // tethers and the envelope: the length along the cloth to the nearest carried point
        let carried: Vec<u32> = (0..n as u32).filter(|&v| pinned[v as usize] != 0).collect();
        let (dt_, src, back) = along(&carried, f64::INFINITY);
        let tlen = dt_;
        let anchor = src;
        let tnow = tlen.clone();
        let mut env = vec![0f64; n];
        for v in 0..n {
            env[v] = min(ENV_MAX, ENV * tlen[v]);
        }
        // followers ride on the nearest triangle of the cloth simulated
        for v in 0..n {
            if group[v] != 0 && lead[v] < 0 {
                lead[v] = ni;
                why[v] = 5;
            } else if outer(v, &lead) && !tlen[v].is_finite() {
                lead[v] = ni;
                why[v] = 4;
            }
        }
        let mut kept_t: Vec<i32> = Vec::new();
        for t in 0..nt {
            if !is_cloth(t, &group) {
                continue;
            }
            let (a, b, cc) = (ta[3 * t] as usize, ta[3 * t + 1] as usize, ta[3 * t + 2] as usize);
            if lead[a] < 0 && lead[b] < 0 && lead[cc] < 0 {
                kept_t.extend_from_slice(&[a as i32, b as i32, cc as i32]);
            }
        }
        let mut on_tri = Cells::new(0.03);
        for j in 0..kept_t.len() / 3 {
            let (a, b, cc) = (3 * kept_t[3 * j] as usize, 3 * kept_t[3 * j + 1] as usize, 3 * kept_t[3 * j + 2] as usize);
            on_tri.add(j as u32, (xr[a] + xr[b] + xr[cc]) / 3.0, (xr[a + 1] + xr[b + 1] + xr[cc + 1]) / 3.0, (xr[a + 2] + xr[b + 2] + xr[cc + 2]) / 3.0);
        }
        let (mut bind_t, mut bind_b, mut followers): (Vec<i32>, Vec<f64>, Vec<i32>) = (Vec::new(), Vec::new(), Vec::new());
        let mut bound = vec![-1i32; n];
        let mut q = [0f64; 4];
        for v in 0..n {
            if lead[v] < 0 {
                continue;
            }
            let mut best = -1i64;
            let mut bd = f64::INFINITY;
            let (mut b0, mut b1, mut b2) = (0.0, 0.0, 0.0);
            for own in [true, false] {
                let top = if own { 2 } else { 8 };
                let mut r = 1;
                let mut past = 0;
                while r <= top && past < 2 {
                    on_tri.near(xr[3 * v], xr[3 * v + 1], xr[3 * v + 2], r, |j| {
                        let j = j as usize;
                        if own && piece[kept_t[3 * j] as usize] != piece[v] {
                            return;
                        }
                        closest(xr, 3 * v, 3 * kept_t[3 * j] as usize, 3 * kept_t[3 * j + 1] as usize, 3 * kept_t[3 * j + 2] as usize, &mut q);
                        if q[3] < bd {
                            bd = q[3];
                            best = j as i64;
                            b0 = q[0];
                            b1 = q[1];
                            b2 = q[2];
                        }
                    });
                    if best >= 0 {
                        past += 1;
                    }
                    r += 1;
                }
                if best >= 0 {
                    break;
                }
            }
            if best < 0 {
                lead[v] = -1;
                pinned[v] = 1;
                why[v] = 6;
                continue;
            }
            let bj = best as usize;
            lead[v] = kept_t[3 * bj];
            bound[v] = followers.len() as i32;
            followers.push(v as i32);
            bind_t.extend_from_slice(&[kept_t[3 * bj], kept_t[3 * bj + 1], kept_t[3 * bj + 2]]);
            bind_b.extend_from_slice(&[b0, b1, b2]);
        }
        // inverse masses
        let (rho, c) = cloth_of(s.stiffness, s.weight);
        let mut mass = vec![0f64; n];
        for t in 0..nt {
            if !is_cloth(t, &group) {
                continue;
            }
            for k in 0..3 {
                let v = ta[3 * t + k] as usize;
                let m = (area[t] * rho) / 3.0;
                let f = bound[v];
                if f < 0 {
                    mass[v] += m;
                } else {
                    let f = f as usize;
                    for j in 0..3 {
                        mass[bind_t[3 * f + j] as usize] += m * bind_b[3 * f + j];
                    }
                }
            }
        }
        let mut w = vec![0f64; n];
        {
            let mut ms: Vec<f64> = Vec::new();
            for v in 0..n {
                if lead[v] < 0 && pinned[v] == 0 && mass[v] > 0.0 {
                    ms.push(mass[v]);
                }
            }
            let least = FLOOR_MASS * quantile(&ms, 0.5);
            for v in 0..n {
                if lead[v] < 0 && mass[v] > 0.0 {
                    mass[v] = max(mass[v], least);
                }
            }
        }
        let mut free: Vec<i32> = Vec::new();
        for v in 0..n {
            if lead[v] >= 0 {
                continue;
            }
            if pinned[v] != 0 || mass[v] <= 0.0 {
                continue;
            }
            w[v] = 1.0 / mass[v];
            free.push(v as i32);
        }
        // the constraints: stretch at the fitted lengths, bending toward the angles fitted
        let bb = pow(c, 3.0) * rho * G;
        let bt = pow(TAPE_BEND, 3.0) * TAPE_WEIGHT * G;
        let (mut sa, mut sb, mut sl, mut hinges, mut comp, mut h_tape): (Vec<i32>, Vec<i32>, Vec<f64>, Vec<i32>, Vec<f64>, Vec<u8>) =
            (Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new(), Vec::new());
        let nn = n as u64;
        let tri_key = |p: u64, q: u64, r: u64| {
            let lo = p.min(q).min(r);
            let hi = p.max(q).max(r);
            let mid = p + q + r - lo - hi;
            (lo * nn + mid) * nn + hi
        };
        let mut taped: FxSet<u64> = FxSet::default();
        if let Some(tp) = &s.taped {
            if !tp.is_empty() {
                let mut tape = vec![0u8; n];
                for &r in tp {
                    tape[of[r as usize] as usize] = 1;
                }
                for f in 0..followers.len() {
                    if tape[followers[f] as usize] != 0 {
                        taped.insert(tri_key(bind_t[3 * f] as u64, bind_t[3 * f + 1] as u64, bind_t[3 * f + 2] as u64));
                    }
                }
            }
        }
        for e in 0..ne {
            let (a, b) = (ea[e] as usize, eb[e] as usize);
            if !truthy(w[a]) && !truthy(w[b]) {
                continue;
            }
            if lead[a] >= 0 || lead[b] >= 0 {
                continue;
            }
            let l = dist(a, b);
            sa.push(a as i32);
            sb.push(b as i32);
            sl.push(l);
            if opp[2 * e] < 0 || opp[2 * e + 1] < 0 {
                continue;
            }
            let (h3, h4) = (opp[2 * e], opp[2 * e + 1]);
            if lead[h3 as usize] >= 0 || lead[h4 as usize] >= 0 {
                continue;
            }
            hinges.extend_from_slice(&[a as i32, b as i32, h3, h4]);
            let under = !taped.is_empty() && taped.contains(&tri_key(a as u64, b as u64, h3 as u64)) && taped.contains(&tri_key(a as u64, b as u64, h4 as u64));
            h_tape.push(if under { 1 } else { 0 });
            comp.push(max(1e-12, e_a[e]) / ((if under { bb + bt } else { bb }) * 3.0 * l * l));
        }
        let nh = comp.len();
        let mut h0 = vec![0f64; nh];
        for j in 0..nh {
            h0[j] = dihedral(xr, hinges[4 * j] as usize, hinges[4 * j + 1] as usize, hinges[4 * j + 2] as usize, hinges[4 * j + 3] as usize);
        }
        // struts
        let (sta, stb, stl0) = {
            let (mut ua, mut ub, mut ul): (Vec<i32>, Vec<i32>, Vec<f64>) = (Vec::new(), Vec::new(), Vec::new());
            let mut seen: FxSet<u64> = FxSet::default();
            let ct = cos(STRUT_TURN);
            let nl = |v: usize| {
                let l = hypot3(n0[3 * v], n0[3 * v + 1], n0[3 * v + 2]);
                if truthy(l) {
                    l
                } else {
                    1.0
                }
            };
            let flat = |v: usize, u: usize| -> bool {
                let o = 3 * v;
                let lv = nl(v);
                let mut q = back[v];
                loop {
                    let qq = q as usize;
                    let k = 3 * qq;
                    if (n0[o] * n0[k] + n0[o + 1] * n0[k + 1] + n0[o + 2] * n0[k + 2]) / (lv * nl(qq)) < ct {
                        return false;
                    }
                    if qq == u {
                        return true;
                    }
                    q = back[qq];
                }
            };
            for &v in &free {
                let v = v as usize;
                if !tlen[v].is_finite() || !(d[v] < LOOSE) {
                    continue;
                }
                for at in STRUT_AT {
                    let mut u = v;
                    while back[u] >= 0 && tlen[v] - tlen[u] < at {
                        u = back[u] as usize;
                    }
                    if u == v || back[v] == u as i32 || lead[u] >= 0 || tlen[v] - tlen[u] < 0.5 * at || !(d[u] < LOOSE || pinned[u] != 0) {
                        continue;
                    }
                    let key = u as u64 * nn + v as u64;
                    if seen.contains(&key) || !flat(v, u) {
                        continue;
                    }
                    seen.insert(key);
                    ua.push(u as i32);
                    ub.push(v as i32);
                    ul.push(dist(u, v) * (1.0 + STRUT_SLACK));
                }
            }
            (ua, ub, ul)
        };
        // the air on the triangles with a free point
        let mut air: Vec<i32> = Vec::new();
        for t in 0..nt {
            let (a, b, cc) = (ta[3 * t] as usize, ta[3 * t + 1] as usize, ta[3 * t + 2] as usize);
            if is_cloth(t, &group) && (truthy(w[a]) || truthy(w[b]) || truthy(w[cc])) {
                air.extend_from_slice(&[a as i32, b as i32, cc as i32]);
            }
        }
        let (rid_tri, ridden) = {
            let mut on = vec![0u8; n];
            for &v in &bind_t {
                on[v as usize] = 1;
            }
            let mut rt: Vec<i32> = Vec::new();
            let mut j = 0;
            while j < kept_t.len() {
                if on[kept_t[j] as usize] != 0 || on[kept_t[j + 1] as usize] != 0 || on[kept_t[j + 2] as usize] != 0 {
                    rt.extend_from_slice(&kept_t[j..j + 3]);
                }
                j += 3;
            }
            let rd: Vec<i32> = (0..n as i32).filter(|&v| on[v as usize] != 0).collect();
            (rt, rd)
        };
        // the clearance: no nearer the skin than fitted, nor than the garment's own layer
        let mut clear = vec![0f64; n];
        for v in 0..n {
            clear[v] = max(MIN, min(if d[v].is_finite() { d[v] } else { d_low }, d_low + LAYER));
        }
        {
            let mut cells = Cells::new(INSIDE);
            let mut order: Vec<u32> = Vec::new();
            for v in 0..n {
                if lead[v] < 0 && d[v].is_finite() {
                    cells.add(v as u32, xr[3 * v], xr[3 * v + 1], xr[3 * v + 2]);
                    order.push(v as u32);
                }
            }
            // (Array.prototype.sort by d[a] − d[b]: stable, and d finite here)
            order.sort_by(|a, b| d[*a as usize].partial_cmp(&d[*b as usize]).unwrap_or(std::cmp::Ordering::Equal));
            for &v in &order {
                let v = v as usize;
                let o = 3 * v;
                let mut lift = 0.0f64;
                cells.near(xr[o], xr[o + 1], xr[o + 2], 1, |u| {
                    let u = u as usize;
                    if piece[u] == piece[v] || !(d[u] < d[v] - 0.0005) {
                        return;
                    }
                    let (dx, dy, dz) = (xr[o] - xr[3 * u], xr[o + 1] - xr[3 * u + 1], xr[o + 2] - xr[3 * u + 2]);
                    let l = (dx * dx + dy * dy + dz * dz).sqrt();
                    if l > INSIDE || dx * nb[o] + dy * nb[o + 1] + dz * nb[o + 2] < 0.6 * l {
                        return;
                    }
                    lift = max(lift, clear[u] + d[v] - d[u]);
                });
                if lift > clear[v] {
                    clear[v] = min(d[v], lift);
                }
            }
        }
        let mut carry = vec![0f64; n];
        for v in 0..n {
            let q = if d[v].is_finite() { (LOOSE - d[v]) / (LOOSE - SNUG) } else { 0.0 };
            carry[v] = FOLLOW * min(1.0, max(0.0, q));
        }
        let mut arm = vec![0u8; n];
        if let Some(part) = &body.part {
            for v in 0..n {
                let b = near[v];
                let pt = if b >= 0 { part[b as usize] } else { 255 };
                arm[v] = if UPPER_ARM.contains(&pt) || FOREARM.contains(&pt) || HAND.contains(&pt) { 1 } else { 0 };
            }
        }
        let nfol = followers.len();
        let nair = air.len();
        let mut g = Garment {
            n,
            of,
            first,
            tri: tri_all.clone(),
            rigid_tri,
            rigid_of: s.rigid.clone(),
            x: xx.clone(),
            prev: xx.clone(),
            v: vec![0.0; 3 * n],
            g0: xx.clone(),
            g1: xx.clone(),
            gs: xx.clone(),
            w,
            pinned,
            free,
            lead,
            followers,
            bind_t,
            bind_b,
            fr: [0.0; 12],
            why,
            el: sl.clone(),
            el0: sl,
            ea: sa,
            eb: sb,
            hi: hinges,
            h0,
            lam: vec![0.0; nh],
            hc: comp,
            h_tape,
            rho,
            bend_length: c,
            anchor,
            tlen,
            tnow,
            env,
            stl: stl0.clone(),
            stl0,
            sta,
            stb,
            carry,
            carry_now: vec![0.0; n],
            arm,
            clear,
            ceil: vec![f64::INFINITY; n],
            rest_d: d,
            rest_n: nb,
            near,
            plane: vec![0.0; 9 * n],
            has: vec![0; n],
            robin: 0,
            kept_tri: kept_t,
            n_now: vec![0.0; 3 * n],
            n_guide: vec![0.0; 3 * n],
            rid_tri,
            ridden,
            local: vec![0.0; 3 * nfol],
            air_tri: air,
            wind_at: vec![0.0; nair],
            accel: vec![0.0; 3 * n],
            start: vec![0.0; 3 * n],
            quiet: 0,
            moved: 0.0,
            calm: 0.0,
            scratch_n: Vec::new(),
            scratch_m: Vec::new(),
        };
        g.frame_guide();
        g
    }

    /// the points simulated
    pub fn free_count(&self) -> usize {
        self.free.len()
    }

    /// its stiffness and weight changed while it moves: its masses and its bending scaled by the change
    pub fn tune(&mut self, stiffness: f64, weight: Option<f64>) {
        let (rho, bend) = cloth_of(stiffness, weight);
        if (rho - self.rho).abs() < 1e-9 && (bend - self.bend_length).abs() < 1e-12 {
            return;
        }
        let kw = self.rho / rho;
        let kb = (pow(self.bend_length, 3.0) * self.rho) / (pow(bend, 3.0) * rho);
        for v in 0..self.n {
            self.w[v] *= kw;
        }
        let b0 = pow(self.bend_length, 3.0) * self.rho * G;
        let b1 = pow(bend, 3.0) * rho * G;
        let bt = pow(TAPE_BEND, 3.0) * TAPE_WEIGHT * G;
        let kt = (b0 + bt) / (b1 + bt);
        for j in 0..self.hc.len() {
            self.hc[j] *= if self.h_tape[j] != 0 { kt } else { kb };
        }
        self.rho = rho;
        self.bend_length = bend;
        self.quiet = 0;
        self.calm = 0.0;
    }

    /// the carried points as render vertices (each one's first)
    pub fn carried_render(&self, out: &mut Vec<u32>) {
        out.clear();
        for v in 0..self.n {
            if self.pinned[v] != 0 && self.lead[v] < 0 {
                out.push(self.first[v]);
            }
        }
    }
    pub fn carried_share(&self) -> f64 {
        let mut k = 0.0f64;
        for v in 0..self.n {
            k += if self.pinned[v] != 0 && self.lead[v] < 0 { 1.0 } else { 0.0 };
        }
        k / self.n as f64
    }

    /// where the fit puts the garment now (its render positions): a read past the array's end is NaN
    pub fn set_guide(&mut self, render: &[f32]) {
        let at = |i: usize| -> f64 { render.get(i).map(|&x| x as f64).unwrap_or(f64::NAN) };
        let mut most = 0.0f64;
        for c in 0..self.n {
            let r = self.first[c] as usize;
            let o = 3 * c;
            let (x, y, z) = (at(3 * r), at(3 * r + 1), at(3 * r + 2));
            let g1 = &mut self.g1;
            most = max(max(max(most, (x - g1[o]).abs()), (y - g1[o + 1]).abs()), (z - g1[o + 2]).abs());
            g1[o] = x;
            g1[o + 1] = y;
            g1[o + 2] = z;
        }
        self.lengths_now();
        if most <= SAME_POSE {
            return;
        }
        self.quiet = 0;
        self.calm = 0.0;
    }

    fn lengths_now(&mut self) {
        let g = &self.g1;
        let cr = &self.carry;
        let k = GIVE / max(1e-9, FOLLOW);
        for e in 0..self.ea.len() {
            let (ae, be) = (self.ea[e] as usize, self.eb[e] as usize);
            let s = min(cr[ae], cr[be]) * k;
            if s <= 0.0 {
                self.el[e] = self.el0[e];
                continue;
            }
            let (a, b) = (3 * ae, 3 * be);
            let (dx, dy, dz) = (g[a] - g[b], g[a + 1] - g[b + 1], g[a + 2] - g[b + 2]);
            let l = (dx * dx + dy * dy + dz * dz).sqrt();
            self.el[e] = min(max(l, self.el0[e]), self.el0[e] * (1.0 + s));
        }
        for i in 0..self.free.len() {
            let v = self.free[i] as usize;
            let a = self.anchor[v];
            let s = cr[v] * k;
            if a < 0 || s <= 0.0 {
                self.tnow[v] = self.tlen[v];
                continue;
            }
            let (o, q) = (3 * v, 3 * a as usize);
            let (dx, dy, dz) = (g[o] - g[q], g[o + 1] - g[q + 1], g[o + 2] - g[q + 2]);
            let l = (dx * dx + dy * dy + dz * dz).sqrt();
            self.tnow[v] = min(max(l, self.tlen[v]), self.tlen[v] * (1.0 + s));
        }
        let sk = 1.0 + STRUT_SLACK;
        for j in 0..self.sta.len() {
            let (a, b) = (3 * self.sta[j] as usize, 3 * self.stb[j] as usize);
            let (dx, dy, dz) = (g[a] - g[b], g[a + 1] - g[b + 1], g[a + 2] - g[b + 2]);
            let l = (dx * dx + dy * dy + dz * dz).sqrt() * sk;
            self.stl[j] = if l > self.stl0[j] { l } else { self.stl0[j] };
        }
    }

    /// back to the skinned garment, still
    pub fn reset(&mut self) {
        self.x.copy_from_slice(&self.g1);
        self.prev.copy_from_slice(&self.g1);
        self.g0.copy_from_slice(&self.g1);
        self.gs.copy_from_slice(&self.g1);
        self.v.fill(0.0);
        self.quiet = 0;
        self.calm = 0.0;
    }

    /// a frame of `dt` seconds in `air`, colliding with `body`; `t0`..`t1` the share of the move to this pose it covers
    pub fn step(&mut self, dt: f64, air: &Air, body: &Body, t0: f64, t1: f64) {
        let n = self.n;
        let nf = self.free.len();
        let ns = SUBSTEPS;
        let h = dt / ns as f64;
        let span = t1 - t0;
        self.start.copy_from_slice(&self.x);
        self.wind_field(air);
        let moving = air.wind.iter().any(|&u| u != 0.0) || air.accel.map(|a| a.iter().any(|&u| u != 0.0)).unwrap_or(false);
        self.calm = if moving { 0.0 } else { self.calm + dt };
        let settle = min(1.0, max(0.0, (self.calm - SETTLE_AFTER) / SETTLE_OVER));
        let keep = if settle >= 1.0 { 0.0 } else { pow(pow(KEEP, 1.0 - settle) * pow(SETTLE_KEEP, settle), h) };
        {
            let j0 = JUMP_FROM;
            let jw = max(1e-6, JUMP_TO - JUMP_FROM);
            let per = span / max(1e-6, 60.0 * dt);
            let (g0, g1) = (&self.g0, &self.g1);
            for i in 0..nf {
                let v = self.free[i] as usize;
                let o = 3 * v;
                let (dx, dy, dz) = (g1[o] - g0[o], g1[o + 1] - g0[o + 1], g1[o + 2] - g0[o + 2]);
                let m = per * (dx * dx + dy * dy + dz * dz).sqrt();
                let c0 = self.carry[v];
                self.carry_now[v] = if m > j0 { max(c0, min(1.0, (m - j0) / jw)) } else { c0 };
            }
        }
        self.planes(body);
        let (ax, ay, az) = match air.accel {
            Some(a) => (a[0], a[1] - G, a[2]),
            None => (0.0, 0.0 - G, 0.0),
        };
        for s in 1..=ns {
            let t = t0 + (span * s as f64) / ns as f64;
            {
                let (x, g0, g1, gs) = (&mut self.x, &self.g0, &self.g1, &mut self.gs);
                for v in 0..n {
                    if self.pinned[v] == 0 {
                        continue;
                    }
                    let o = 3 * v;
                    gs[o] = g0[o] + (g1[o] - g0[o]) * t;
                    gs[o + 1] = g0[o + 1] + (g1[o + 1] - g0[o + 1]) * t;
                    gs[o + 2] = g0[o + 2] + (g1[o + 2] - g0[o + 2]) * t;
                    x[o] = gs[o];
                    x[o + 1] = gs[o + 1];
                    x[o + 2] = gs[o + 2];
                }
                for i in 0..nf {
                    let fv = self.free[i] as usize;
                    let o = 3 * fv;
                    let nx = g0[o] + (g1[o] - g0[o]) * t;
                    let ny = g0[o + 1] + (g1[o + 1] - g0[o + 1]) * t;
                    let nz = g0[o + 2] + (g1[o + 2] - g0[o + 2]) * t;
                    let fl = self.carry_now[fv];
                    x[o] += fl * (nx - gs[o]);
                    x[o + 1] += fl * (ny - gs[o + 1]);
                    x[o + 2] += fl * (nz - gs[o + 2]);
                    gs[o] = nx;
                    gs[o + 1] = ny;
                    gs[o + 2] = nz;
                }
            }
            if s % 2 == 1 {
                self.air();
            }
            {
                let (x, prev, vel, acc) = (&mut self.x, &mut self.prev, &mut self.v, &self.accel);
                for i in 0..nf {
                    let o = 3 * self.free[i] as usize;
                    prev[o] = x[o];
                    prev[o + 1] = x[o + 1];
                    prev[o + 2] = x[o + 2];
                    vel[o] += h * (ax + acc[o]);
                    vel[o + 1] += h * (ay + acc[o + 1]);
                    vel[o + 2] += h * (az + acc[o + 2]);
                    x[o] += h * vel[o];
                    x[o + 1] += h * vel[o + 1];
                    x[o + 2] += h * vel[o + 2];
                }
            }
            let floor_at = body.floor_was + (body.floor - body.floor_was) * t + FLOOR_GAP;
            for k in 0..PASSES {
                self.stretch(k % 2 == 1);
                if BETWEEN && k < PASSES - 1 {
                    self.collide(floor_at, t, span / ns as f64, false);
                }
            }
            self.bend(h);
            self.tether();
            self.collide(floor_at, t, span / ns as f64, true);
            {
                let (x, prev, vel) = (&self.x, &self.prev, &mut self.v);
                for i in 0..nf {
                    let v = self.free[i] as usize;
                    let o = 3 * v;
                    let k = (if self.has[v] == 2 { 0.99 * keep } else { keep }) / h;
                    let mut vx = (x[o] - prev[o]) * k;
                    let mut vy = (x[o + 1] - prev[o + 1]) * k;
                    let mut vz = (x[o + 2] - prev[o + 2]) * k;
                    let sp = vx * vx + vy * vy + vz * vz;
                    if sp > SPEED * SPEED {
                        let q = SPEED / sp.sqrt();
                        vx *= q;
                        vy *= q;
                        vz *= q;
                    }
                    vel[o] = vx;
                    vel[o + 1] = vy;
                    vel[o + 2] = vz;
                }
            }
        }
        if t1 >= 1.0 {
            self.g0.copy_from_slice(&self.g1);
        }
        self.place();
        let mut most = 0.0f64;
        let mut over = 0usize;
        let mut counted = 0usize;
        let st2 = STILL * STILL;
        {
            let (x, s0) = (&self.x, &self.start);
            for v in 0..n {
                if self.lead[v] >= 0 {
                    continue;
                }
                let i = 3 * v;
                let (dx, dy, dz) = (x[i] - s0[i], x[i + 1] - s0[i + 1], x[i + 2] - s0[i + 2]);
                let dd2 = dx * dx + dy * dy + dz * dz;
                counted += 1;
                if dd2 > most {
                    most = dd2;
                }
                if dd2 > st2 {
                    over += 1;
                }
            }
        }
        self.moved = most.sqrt();
        let settled = self.calm >= SETTLE_AFTER + SETTLE_OVER && over as f64 <= RESTLESS * counted as f64 && self.moved < STILL_MOST;
        self.quiet = if self.moved < STILL || settled { self.quiet + 1 } else { 0 };
        if self.calm >= SLEEP_AFTER {
            self.quiet = self.quiet.max(QUIET + 1);
        }
    }

    /// the followers, each on its triangle where the fit has it on its triangle, in its frame
    fn place(&mut self) {
        normals_at(&self.x, &self.rid_tri, &self.ridden, &mut self.n_now);
        for i in 0..self.followers.len() {
            let o = 3 * self.followers[i] as usize;
            let (l0, l1, l2) = (self.local[3 * i], self.local[3 * i + 1], self.local[3 * i + 2]);
            let bt = &self.bind_t;
            let bb = &self.bind_b;
            frame_on(&self.x, &self.n_now, 3 * bt[3 * i] as usize, 3 * bt[3 * i + 1] as usize, 3 * bt[3 * i + 2] as usize, bb[3 * i], bb[3 * i + 1], bb[3 * i + 2], &mut self.fr);
            let fr = &self.fr;
            for k in 0..3 {
                self.x[o + k] = fr[k] + l0 * fr[3 + k] + l1 * fr[6 + k] + l2 * fr[9 + k];
            }
        }
    }

    /// each follower's place in its triangle's frame as fitted
    fn frame_guide(&mut self) {
        normals_at(&self.g1, &self.rid_tri, &self.ridden, &mut self.n_guide);
        for i in 0..self.followers.len() {
            let o = 3 * self.followers[i] as usize;
            let bt = &self.bind_t;
            let bb = &self.bind_b;
            frame_on(&self.g1, &self.n_guide, 3 * bt[3 * i] as usize, 3 * bt[3 * i + 1] as usize, 3 * bt[3 * i + 2] as usize, bb[3 * i], bb[3 * i + 1], bb[3 * i + 2], &mut self.fr);
            let (g1, fr) = (&self.g1, &self.fr);
            let (ox, oy, oz) = (g1[o] - fr[0], g1[o + 1] - fr[1], g1[o + 2] - fr[2]);
            self.local[3 * i] = ox * fr[3] + oy * fr[4] + oz * fr[5];
            self.local[3 * i + 1] = ox * fr[6] + oy * fr[7] + oz * fr[8];
            self.local[3 * i + 2] = ox * fr[9] + oy * fr[10] + oz * fr[11];
        }
    }

    /// the body's plane under each free point this frame
    fn planes(&mut self, body: &Body) {
        let nf = self.free.len();
        let (bp, bn, bw) = (&body.pos, &body.nrm, &body.was);
        let r2 = REACH * REACH;
        let slice = max(1.0, (nf as f64 / 12.0).ceil()) as i64;
        let from = self.robin;
        self.robin = (self.robin + slice) % (nf.max(1) as i64);
        let dd = |b: usize, x: f64, y: f64, z: f64| {
            let (dx, dy, dz) = (bp[3 * b] as f64 - x, bp[3 * b + 1] as f64 - y, bp[3 * b + 2] as f64 - z);
            dx * dx + dy * dy + dz * dz
        };
        let nfi = nf as i64;
        for i in 0..nf {
            let v = self.free[i] as usize;
            let o3 = 3 * v;
            self.has[v] = 0;
            let (x, g0, g1) = (&self.x, &self.g0, &self.g1);
            let px = x[o3] + g1[o3] - g0[o3];
            let py = x[o3 + 1] + g1[o3 + 1] - g0[o3 + 1];
            let pz = x[o3 + 2] + g1[o3 + 2] - g0[o3 + 2];
            let was = self.near[v];
            let mut b = was;
            if b < 0 || (i as i64 - from + nfi) % nfi < slice {
                let s = body.search(px, py, pz, 1);
                if s >= 0 && (b < 0 || dd(s as usize, px, py, pz) < dd(b as usize, px, py, pz)) {
                    b = s;
                }
            }
            if b < 0 {
                continue;
            }
            b = body.walk(px, py, pz, b);
            if was >= 0 && b != was {
                let (wu, bu) = (was as usize, b as usize);
                let facing = (bn[3 * wu] as f64) * (bn[3 * bu] as f64) + (bn[3 * wu + 1] as f64) * (bn[3 * bu + 1] as f64) + (bn[3 * wu + 2] as f64) * (bn[3 * bu + 2] as f64) < FACING;
                if dd(wu, px, py, pz).sqrt() - dd(bu, px, py, pz).sqrt() < STAY + (if facing { self.clear[v] } else { 0.0 }) {
                    b = was;
                }
            }
            let (gx, gy, gz) = (g1[o3], g1[o3 + 1], g1[o3 + 2]);
            let mut astray = false;
            let (ex, ey, ez) = (px - gx, py - gy, pz - gz);
            if self.carry[v] >= GUIDED * FOLLOW && ex * ex + ey * ey + ez * ez > ASTRAY * ASTRAY {
                let bg = body.walk(gx, gy, gz, b);
                let (bu, gu) = (b as usize, bg as usize);
                if bg >= 0 && (bn[3 * bu] as f64) * (bn[3 * gu] as f64) + (bn[3 * bu + 1] as f64) * (bn[3 * gu + 1] as f64) + (bn[3 * bu + 2] as f64) * (bn[3 * gu + 2] as f64) < 0.0 {
                    b = bg;
                    astray = true;
                }
            }
            self.near[v] = b;
            let bu = b as usize;
            if !astray && dd(bu, px, py, pz) > r2 {
                continue;
            }
            if let Some(part) = &body.part {
                let pt = part[bu];
                if pt == HAND[0] || pt == HAND[1] || (self.arm[v] == 0 && (pt == FOREARM[0] || pt == FOREARM[1] || pt == UPPER_ARM[0] || pt == UPPER_ARM[1])) {
                    continue;
                }
            }
            let o = 9 * v;
            let pl = &mut self.plane;
            pl[o] = bw[3 * bu] as f64;
            pl[o + 1] = bw[3 * bu + 1] as f64;
            pl[o + 2] = bw[3 * bu + 2] as f64;
            pl[o + 3] = bn[3 * bu] as f64;
            pl[o + 4] = bn[3 * bu + 1] as f64;
            pl[o + 5] = bn[3 * bu + 2] as f64;
            pl[o + 6] = bp[3 * bu] as f64 - bw[3 * bu] as f64;
            pl[o + 7] = bp[3 * bu + 1] as f64 - bw[3 * bu + 1] as f64;
            pl[o + 8] = bp[3 * bu + 2] as f64 - bw[3 * bu + 2] as f64;
            self.has[v] = 1;
        }
    }

    /// the wind at each triangle this frame: gusts travelling with it, its direction wandering, a little turbulence
    fn wind_field(&mut self, a: &Air) {
        let (t_, w_, x) = (&self.air_tri, &mut self.wind_at, &self.x);
        let time = a.time;
        let u = hypot3(a.wind[0], a.wind[1], a.wind[2]);
        if u < 1e-6 {
            w_.fill(0.0);
            return;
        }
        let g = min(1.0, max(0.0, a.gust));
        let yaw = g * (0.35 * sin(0.37 * time) + 0.15 * sin(1.13 * time + 1.3));
        let lift = g * 0.12 * sin(0.71 * time + 0.4);
        let (cy, sy, ux, uz) = (cos(yaw), sin(yaw), a.wind[0] / u, a.wind[2] / u);
        let dx = cy * ux - sy * uz;
        let dz = sy * ux + cy * uz;
        let dy = a.wind[1] / u + lift;
        let mut t = 0;
        while t + 2 < t_.len() {
            let (a3, b3, c3) = (3 * t_[t] as usize, 3 * t_[t + 1] as usize, 3 * t_[t + 2] as usize);
            let cx = (x[a3] + x[b3] + x[c3]) / 3.0;
            let cyy = (x[a3 + 1] + x[b3 + 1] + x[c3 + 1]) / 3.0;
            let cz = (x[a3 + 2] + x[b3 + 2] + x[c3 + 2]) / 3.0;
            let tt = time - (cx * dx + cz * dz) / max(0.5, u);
            let gust = 1.0 + g * (0.45 * sin(0.9 * tt) + 0.3 * sin(2.3 * tt + 1.7) + 0.15 * sin(5.3 * tt + 0.4));
            let turb = g * 0.35 * sin(9.0 * cx + 7.1 * tt) * sin(11.0 * cyy - 5.3 * tt + 0.7 * cz);
            let sp = u * max(0.1, gust + turb);
            w_[t] = dx * sp;
            w_[t + 1] = dy * sp + u * g * 0.15 * sin(13.0 * cz + 6.1 * tt);
            w_[t + 2] = dz * sp;
            t += 3;
        }
    }

    /// the air on each triangle, as each free point's acceleration
    fn air(&mut self) {
        let (acc, x, vel, t_, w_, w) = (&mut self.accel, &self.x, &self.v, &self.air_tri, &self.wind_at, &self.w);
        for &f in &self.free {
            let o = 3 * f as usize;
            acc[o] = 0.0;
            acc[o + 1] = 0.0;
            acc[o + 2] = 0.0;
        }
        let kn = 0.5 * RHO_AIR * CN;
        let kt = 0.5 * RHO_AIR * CT;
        let mut t = 0;
        while t + 2 < t_.len() {
            let (a0, b0, c0) = (t_[t] as usize, t_[t + 1] as usize, t_[t + 2] as usize);
            let (a3, b3, c3) = (3 * a0, 3 * b0, 3 * c0);
            let (ux, uy, uz) = (x[b3] - x[a3], x[b3 + 1] - x[a3 + 1], x[b3 + 2] - x[a3 + 2]);
            let (vx, vy, vz) = (x[c3] - x[a3], x[c3 + 1] - x[a3 + 1], x[c3 + 2] - x[a3 + 2]);
            let mut nx = uy * vz - uz * vy;
            let mut ny = uz * vx - ux * vz;
            let mut nz = ux * vy - uy * vx;
            let nl = (nx * nx + ny * ny + nz * nz).sqrt();
            if nl < 1e-14 {
                t += 3;
                continue;
            }
            let area = 0.5 * nl;
            nx /= nl;
            ny /= nl;
            nz /= nl;
            let rx = w_[t] - (vel[a3] + vel[b3] + vel[c3]) / 3.0;
            let ry = w_[t + 1] - (vel[a3 + 1] + vel[b3 + 1] + vel[c3 + 1]) / 3.0;
            let rz = w_[t + 2] - (vel[a3 + 2] + vel[b3 + 2] + vel[c3 + 2]) / 3.0;
            let vn = rx * nx + ry * ny + rz * nz;
            let fnn = kn * area * vn * vn.abs();
            let (tx, ty, tz) = (rx - vn * nx, ry - vn * ny, rz - vn * nz);
            let ft = kt * area * (tx * tx + ty * ty + tz * tz).sqrt();
            let fx = (fnn * nx + ft * tx) / 3.0;
            let fy = (fnn * ny + ft * ty) / 3.0;
            let fz = (fnn * nz + ft * tz) / 3.0;
            let iw = w[a0];
            if truthy(iw) {
                acc[a3] += fx * iw;
                acc[a3 + 1] += fy * iw;
                acc[a3 + 2] += fz * iw;
            }
            let iw = w[b0];
            if truthy(iw) {
                acc[b3] += fx * iw;
                acc[b3 + 1] += fy * iw;
                acc[b3 + 2] += fz * iw;
            }
            let iw = w[c0];
            if truthy(iw) {
                acc[c3] += fx * iw;
                acc[c3 + 1] += fy * iw;
                acc[c3 + 2] += fz * iw;
            }
            t += 3;
        }
        let cap = AIR_CAP;
        for &f in &self.free {
            let o = 3 * f as usize;
            let l2 = acc[o] * acc[o] + acc[o + 1] * acc[o + 1] + acc[o + 2] * acc[o + 2];
            if l2 > cap * cap {
                let q = cap / l2.sqrt();
                acc[o] *= q;
                acc[o + 1] *= q;
                acc[o + 2] *= q;
            }
        }
    }

    /// each edge at its fitted length, then each strut no longer than its length; forwards or backwards
    fn stretch(&mut self, back: bool) {
        let (x, w) = (&mut self.x, &self.w);
        let ne = self.ea.len();
        for i in 0..ne {
            let e = if back { ne - 1 - i } else { i };
            let (ia, ib) = (self.ea[e] as usize, self.eb[e] as usize);
            let (wa, wb) = (w[ia], w[ib]);
            let ws = wa + wb;
            if !truthy(ws) {
                continue;
            }
            let (a, b) = (3 * ia, 3 * ib);
            let (dx, dy, dz) = (x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]);
            let dl = (dx * dx + dy * dy + dz * dz).sqrt();
            if dl < 1e-12 {
                continue;
            }
            let c = dl - self.el[e];
            let k = (if c < 0.0 { 0.6 * c } else { c }) / ws / dl;
            x[a] -= dx * wa * k;
            x[a + 1] -= dy * wa * k;
            x[a + 2] -= dz * wa * k;
            x[b] += dx * wb * k;
            x[b + 1] += dy * wb * k;
            x[b + 2] += dz * wb * k;
        }
        let ns = self.sta.len();
        for i in 0..ns {
            let j = if back { ns - 1 - i } else { i };
            let (ia, ib) = (self.sta[j] as usize, self.stb[j] as usize);
            let (wa, wb) = (w[ia], w[ib]);
            let ws = wa + wb;
            if !truthy(ws) {
                continue;
            }
            let (a, b) = (3 * ia, 3 * ib);
            let (dx, dy, dz) = (x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]);
            let dl = (dx * dx + dy * dy + dz * dz).sqrt();
            if dl <= self.stl[j] {
                continue;
            }
            let k = (dl - self.stl[j]) / ws / dl;
            x[a] -= dx * wa * k;
            x[a + 1] -= dy * wa * k;
            x[a + 2] -= dz * wa * k;
            x[b] += dx * wb * k;
            x[b + 1] += dy * wb * k;
            x[b + 2] += dz * wb * k;
        }
    }

    /// XPBD on each hinge's signed dihedral angle toward the angle fitted
    fn bend(&mut self, h: f64) {
        let (x, w, hi, hc, h0, lam) = (&mut self.x, &self.w, &self.hi, &self.hc, &self.h0, &mut self.lam);
        let nh = hc.len();
        let ih2 = 1.0 / (h * h);
        lam.fill(0.0);
        for j in 0..nh {
            let (i1, i2, i3, i4) = (hi[4 * j] as usize, hi[4 * j + 1] as usize, hi[4 * j + 2] as usize, hi[4 * j + 3] as usize);
            let (w1, w2, w3, w4) = (w[i1], w[i2], w[i3], w[i4]);
            let (p1, p2, p3, p4) = (3 * i1, 3 * i2, 3 * i3, 3 * i4);
            let (ex, ey, ez) = (x[p2] - x[p1], x[p2 + 1] - x[p1 + 1], x[p2 + 2] - x[p1 + 2]);
            let el = (ex * ex + ey * ey + ez * ez).sqrt();
            let (ax, ay, az) = (x[p1] - x[p3], x[p1 + 1] - x[p3 + 1], x[p1 + 2] - x[p3 + 2]);
            let (bx, by, bz) = (x[p2] - x[p3], x[p2 + 1] - x[p3 + 1], x[p2 + 2] - x[p3 + 2]);
            let n1x = ay * bz - az * by;
            let n1y = az * bx - ax * bz;
            let n1z = ax * by - ay * bx;
            let (cx, cy, cz) = (x[p2] - x[p4], x[p2 + 1] - x[p4 + 1], x[p2 + 2] - x[p4 + 2]);
            let (dx, dy, dz) = (x[p1] - x[p4], x[p1 + 1] - x[p4 + 1], x[p1 + 2] - x[p4 + 2]);
            let n2x = cy * dz - cz * dy;
            let n2y = cz * dx - cx * dz;
            let n2z = cx * dy - cy * dx;
            let q1 = n1x * n1x + n1y * n1y + n1z * n1z;
            let q2 = n2x * n2x + n2y * n2y + n2z * n2z;
            if el < 1e-12 || q1 < 1e-24 || q2 < 1e-24 {
                continue;
            }
            let r1 = 1.0 / q1.sqrt();
            let r2 = 1.0 / q2.sqrt();
            let (m1x, m1y, m1z) = (n1x * r1, n1y * r1, n1z * r1);
            let (m2x, m2y, m2z) = (n2x * r2, n2y * r2, n2z * r2);
            let sn = ((m1y * m2z - m1z * m2y) * ex + (m1z * m2x - m1x * m2z) * ey + (m1x * m2y - m1y * m2x) * ez) / el;
            let mut c = atan2(sn, m1x * m2x + m1y * m2y + m1z * m2z) - h0[j];
            if c > PI {
                c -= 2.0 * PI;
            } else if c < -PI {
                c += 2.0 * PI;
            }
            if c > BEND_STEP {
                c = BEND_STEP;
            } else if c < -BEND_STEP {
                c = -BEND_STEP;
            }
            let ie = 1.0 / el;
            let ta = ((x[p3] - x[p2]) * ex + (x[p3 + 1] - x[p2 + 1]) * ey + (x[p3 + 2] - x[p2 + 2]) * ez) * ie;
            let tb = ((x[p4] - x[p2]) * ex + (x[p4 + 1] - x[p2 + 1]) * ey + (x[p4 + 2] - x[p2 + 2]) * ez) * ie;
            let tc = ((x[p3] - x[p1]) * ex + (x[p3 + 1] - x[p1 + 1]) * ey + (x[p3 + 2] - x[p1 + 2]) * ez) * ie;
            let td = ((x[p4] - x[p1]) * ex + (x[p4 + 1] - x[p1 + 1]) * ey + (x[p4 + 2] - x[p1 + 2]) * ez) * ie;
            let (k1x, k1y, k1z) = (n1x / q1, n1y / q1, n1z / q1);
            let (k2x, k2y, k2z) = (n2x / q2, n2y / q2, n2z / q2);
            let (g1x, g1y, g1z) = (-ta * k1x - tb * k2x, -ta * k1y - tb * k2y, -ta * k1z - tb * k2z);
            let (g2x, g2y, g2z) = (tc * k1x + td * k2x, tc * k1y + td * k2y, tc * k1z + td * k2z);
            let (g3x, g3y, g3z) = (-el * k1x, -el * k1y, -el * k1z);
            let (g4x, g4y, g4z) = (-el * k2x, -el * k2y, -el * k2z);
            let alpha = hc[j] * ih2;
            let den = alpha + w1 * (g1x * g1x + g1y * g1y + g1z * g1z) + w2 * (g2x * g2x + g2y * g2y + g2z * g2z) + w3 * (g3x * g3x + g3y * g3y + g3z * g3z) + w4 * (g4x * g4x + g4y * g4y + g4z * g4z);
            if den < 1e-20 {
                continue;
            }
            let dl = (-c - alpha * lam[j]) / den;
            lam[j] += dl;
            if truthy(w1) {
                let k = w1 * dl;
                x[p1] += k * g1x;
                x[p1 + 1] += k * g1y;
                x[p1 + 2] += k * g1z;
            }
            if truthy(w2) {
                let k = w2 * dl;
                x[p2] += k * g2x;
                x[p2 + 1] += k * g2y;
                x[p2 + 2] += k * g2z;
            }
            if truthy(w3) {
                let k = w3 * dl;
                x[p3] += k * g3x;
                x[p3 + 1] += k * g3y;
                x[p3 + 2] += k * g3z;
            }
            if truthy(w4) {
                let k = w4 * dl;
                x[p4] += k * g4x;
                x[p4 + 1] += k * g4y;
                x[p4 + 2] += k * g4z;
            }
        }
    }

    /// each free point within its length along the cloth of what carries it, and within its envelope
    fn tether(&mut self) {
        let (x, prev, gs) = (&mut self.x, &mut self.prev, &self.gs);
        let slack = 1.0 + SLACK;
        for &fv in &self.free {
            let v = fv as usize;
            let o = 3 * v;
            let a = self.anchor[v];
            if a >= 0 {
                let q3 = 3 * a as usize;
                let (dx, dy, dz) = (x[o] - x[q3], x[o + 1] - x[q3 + 1], x[o + 2] - x[q3 + 2]);
                let d2 = dx * dx + dy * dy + dz * dz;
                let lm = self.tnow[v] * slack;
                if d2 > lm * lm {
                    let q = lm / d2.sqrt();
                    let (tx, ty, tz) = (x[q3] + dx * q, x[q3 + 1] + dy * q, x[q3 + 2] + dz * q);
                    prev[o] += tx - x[o];
                    prev[o + 1] += ty - x[o + 1];
                    prev[o + 2] += tz - x[o + 2];
                    x[o] = tx;
                    x[o + 1] = ty;
                    x[o + 2] = tz;
                }
            }
            let r = self.env[v];
            let (dx, dy, dz) = (x[o] - gs[o], x[o + 1] - gs[o + 1], x[o + 2] - gs[o + 2]);
            let d2 = dx * dx + dy * dy + dz * dz;
            if d2 > r * r {
                let q = r / d2.sqrt();
                let (tx, ty, tz) = (gs[o] + dx * q, gs[o + 1] + dy * q, gs[o + 2] + dz * q);
                prev[o] += tx - x[o];
                prev[o + 1] += ty - x[o + 1];
                prev[o + 2] += tz - x[o + 2];
                x[o] = tx;
                x[o + 1] = ty;
                x[o + 2] = tz;
            }
        }
    }

    /// the body: out to the clearance along its plane, the slide over the skin held by friction
    fn collide(&mut self, floor: f64, t: f64, part: f64, friction: bool) {
        let (x, prev, pl, g0, g1, gs, cr) = (&mut self.x, &mut self.prev, &self.plane, &self.g0, &self.g1, &self.gs, &self.carry_now);
        let behind = -BEHIND;
        for &fv in &self.free {
            let v = fv as usize;
            let o = 3 * v;
            let fl = cr[v] * part;
            let (cx, cy, cz) = (fl * (g1[o] - g0[o]), fl * (g1[o + 1] - g0[o + 1]), fl * (g1[o + 2] - g0[o + 2]));
            if x[o + 1] < floor {
                let depth = floor - x[o + 1];
                let sx = x[o] - prev[o] + cx;
                let sz = x[o + 2] - prev[o + 2] + cz;
                let sl = (sx * sx + sz * sz).sqrt();
                x[o + 1] = floor;
                if friction && sl > 0.0 {
                    let k = if sl < MU_S * depth { 1.0 } else { min(1.0, (MU_K * depth) / sl) };
                    x[o] -= sx * k;
                    x[o + 2] -= sz * k;
                }
            }
            if self.has[v] == 0 {
                continue;
            }
            let q = 9 * v;
            let (nx, ny, nz) = (pl[q + 3], pl[q + 4], pl[q + 5]);
            let e = (x[o] - pl[q] - t * pl[q + 6]) * nx + (x[o + 1] - pl[q + 1] - t * pl[q + 7]) * ny + (x[o + 2] - pl[q + 2] - t * pl[q + 8]) * nz;
            let (clear, top) = (self.clear[v], self.ceil[v]);
            if e < behind && self.carry[v] >= GUIDED * FOLLOW {
                let ge = (gs[o] - pl[q] - t * pl[q + 6]) * nx + (gs[o + 1] - pl[q + 1] - t * pl[q + 7]) * ny + (gs[o + 2] - pl[q + 2] - t * pl[q + 8]) * nz;
                if ge >= 0.0 {
                    x[o] = gs[o];
                    prev[o] = gs[o];
                    x[o + 1] = gs[o + 1];
                    prev[o + 1] = gs[o + 1];
                    x[o + 2] = gs[o + 2];
                    prev[o + 2] = gs[o + 2];
                    if friction {
                        self.has[v] = 2;
                    }
                    continue;
                }
            }
            if (e >= clear && e <= top) || e < behind {
                if friction {
                    self.has[v] = 1;
                }
                continue;
            }
            let push = if e < clear { clear - e } else { top - e };
            let depth = push.abs();
            let mut tx = x[o] + nx * push;
            let mut ty = x[o + 1] + ny * push;
            let mut tz = x[o + 2] + nz * push;
            if !friction {
                x[o] = tx;
                x[o + 1] = ty;
                x[o + 2] = tz;
                continue;
            }
            let mx = tx - prev[o] + cx - part * pl[q + 6];
            let my = ty - prev[o + 1] + cy - part * pl[q + 7];
            let mz = tz - prev[o + 2] + cz - part * pl[q + 8];
            let mn = mx * nx + my * ny + mz * nz;
            let (sx, sy, sz) = (mx - nx * mn, my - ny * mn, mz - nz * mn);
            let sl = (sx * sx + sy * sy + sz * sz).sqrt();
            if sl > 0.0 {
                let k = if sl < MU_S * depth { 1.0 } else { min(1.0, (MU_K * depth) / sl) };
                tx -= sx * k;
                ty -= sy * k;
                tz -= sz * k;
            }
            x[o] = tx;
            x[o + 1] = ty;
            x[o + 2] = tz;
            self.has[v] = 2;
        }
    }

    /// the cloth now as render positions and normals (Float32Arrays of `len` floats, zeros past the render vertices)
    pub fn render(&mut self, pos: &mut [f32], nrm: &mut [f32]) {
        let n = self.n;
        let x = &self.x;
        let nn = &mut self.scratch_n;
        nn.clear();
        nn.resize(3 * n, 0.0);
        let tri = &self.tri;
        let mut t = 0;
        while t + 2 < tri.len() {
            let (a, b, c) = (3 * tri[t] as usize, 3 * tri[t + 1] as usize, 3 * tri[t + 2] as usize);
            let (ux, uy, uz) = (x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]);
            let (vx, vy, vz) = (x[c] - x[a], x[c + 1] - x[a + 1], x[c + 2] - x[a + 2]);
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            nn[a] += nx;
            nn[a + 1] += ny;
            nn[a + 2] += nz;
            nn[b] += nx;
            nn[b + 1] += ny;
            nn[b + 2] += nz;
            nn[c] += nx;
            nn[c + 1] += ny;
            nn[c + 2] += nz;
            t += 3;
        }
        let of = &self.of;
        for r in 0..of.len() {
            let o = 3 * of[r] as usize;
            let l = (nn[o] * nn[o] + nn[o + 1] * nn[o + 1] + nn[o + 2] * nn[o + 2]).sqrt();
            let l = if truthy(l) { l } else { 1.0 };
            pos[3 * r] = x[o] as f32;
            pos[3 * r + 1] = x[o + 1] as f32;
            pos[3 * r + 2] = x[o + 2] as f32;
            nrm[3 * r] = (nn[o] / l) as f32;
            nrm[3 * r + 1] = (nn[o + 1] / l) as f32;
            nrm[3 * r + 2] = (nn[o + 2] / l) as f32;
        }
        let rt = &self.rigid_tri;
        if rt.is_empty() {
            return;
        }
        let m = &mut self.scratch_m;
        m.clear();
        m.resize(3 * of.len(), 0.0);
        let mut t = 0;
        while t + 2 < rt.len() {
            let (a, b, c) = (3 * rt[t] as usize, 3 * rt[t + 1] as usize, 3 * rt[t + 2] as usize);
            let p = |i: usize| pos[i] as f64;
            let (ux, uy, uz) = (p(b) - p(a), p(b + 1) - p(a + 1), p(b + 2) - p(a + 2));
            let (vx, vy, vz) = (p(c) - p(a), p(c + 1) - p(a + 1), p(c + 2) - p(a + 2));
            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            m[a] += nx;
            m[a + 1] += ny;
            m[a + 2] += nz;
            m[b] += nx;
            m[b + 1] += ny;
            m[b + 2] += nz;
            m[c] += nx;
            m[c + 1] += ny;
            m[c + 2] += nz;
            t += 3;
        }
        for r in 0..of.len() {
            if *self.rigid_of.get(r).unwrap_or(&0) == 0 {
                continue;
            }
            let o = 3 * r;
            let l = (m[o] * m[o] + m[o + 1] * m[o + 1] + m[o + 2] * m[o + 2]).sqrt();
            if l > 0.0 {
                nrm[o] = (m[o] / l) as f32;
                nrm[o + 1] = (m[o + 1] / l) as f32;
                nrm[o + 2] = (m[o + 2] / l) as f32;
            }
        }
    }
}
