// Vehicle damage (Kobina, 25 Oct 2026: built new): a car keeps the dents its hard contacts made (where, which way, how
// deep, how wide), and its model's vertices are pushed in by them: a smooth falloff from each dent's middle, a fold
// where metal creases (a fixed variation by place, so a dent is never a perfect bowl and is the same each time it is
// worked out), a little give towards the car's middle line, every vertex's push capped so a car is crumpled and never
// turned inside out. The wheels are left as they are (they turn in the shader). Normals are worked out again from the
// triangles. The model's own vertices come once per model from the page (src/game/draw.ts); the dented ones go back
// for that car's own copy of its model.
//
// Lamps and glass do not dent (Kobina, 25 Oct 2026: "as regards head and tail lights, they don't deform when hit, they
// break/shutter, same for window glass"): each model's lamps and windows are split once into pieces (by part, side and
// place along the car: a head lamp, a tail lamp, a side window's half), and a piece a dent pushes in by more than
// dmg.lampBreak or dmg.glassBreak (1.2 and 2 cm: tunables, tune.rs) anywhere is broken whole: the page draws a broken lamp's lens dark and unlit and leaves a
// broken window's glass out, and throws its shards (src/game/draw.ts, shards.ts). A windscreen is laminated: it cracks
// and stays, so it is never broken here.
//
// Cost: per working-out, vertices x dents (at most 24) and a pass over the triangles: a 30,000-vertex car with a few
// dents is about a millisecond in the worker; it runs when a car has new dents, at most five times a second a car.
use crate::tune::{get, on, T};
use rapier3d::prelude::*;

/// the model's parts (tools/npc/cars.py, carpack.py): glass, a turn signal, head and tail lamps, a mirror's glass, a
/// fog lamp
const GLASS: u8 = 3;
const SIGNAL: u8 = 4;
const HEAD: u8 = 7;
const TAIL: u8 = 8;
const MIRROR: u8 = 9;
const FOG: u8 = 13;
/// a broken piece, as `broken` marks its vertices: a lamp's lens, or glass gone
pub const BROKE_LAMP: u8 = 1;
pub const BROKE_GLASS: u8 = 2;

pub const MAX_DENTS: usize = 24;

#[derive(Clone, Copy)]
pub struct Dent {
    /// in the car's frame: the middle of it, the way it pushes (unit, into the car), how deep (m), how wide (m)
    pub at: Vector,
    pub dir: Vector,
    pub depth: f32,
    pub radius: f32,
}

/// a model's own vertices, normals, triangles and each vertex's part byte (the model's aPM.x: its part in the low five
/// bits, 128 a wheel's), and its lamps' and windows' pieces (each such vertex's piece + 1, 0 for the rest; and what
/// each piece is: BROKE_LAMP, BROKE_GLASS, or 0 a windscreen)
pub struct Base {
    pub pos: Vec<f32>,
    pub nrm: Vec<f32>,
    pub idx: Vec<u32>,
    pub part: Vec<u8>,
    pub piece: Vec<u16>,
    pub kinds: Vec<u8>,
}

impl Base {
    pub fn new(pos: Vec<f32>, nrm: Vec<f32>, idx: Vec<u32>, part: Vec<u8>) -> Base {
        let n = pos.len() / 3;
        let mut piece = vec![0u16; n];
        let mut keys: Vec<u32> = Vec::new();
        let mut kinds: Vec<u8> = Vec::new();
        for i in 0..n {
            let b = part.get(i).copied().unwrap_or(0);
            let p = b & 31;
            if b & 128 != 0 || !matches!(p, GLASS | SIGNAL | HEAD | TAIL | MIRROR | FOG) {
                continue;
            }
            let (x, z, nx) = (pos[3 * i], pos[3 * i + 2], nrm.get(3 * i).copied().unwrap_or(0.0));
            // (glass facing ahead from the front half: the windscreen, all one piece that never breaks)
            let screen = p == GLASS && nx > 0.45 && x > 0.0;
            let side = if z < -0.25 { 0 } else if z > 0.25 { 2 } else { 1 };
            let bin = if screen { 0 } else { ((x / 0.6).floor() as i32 + 64).clamp(0, 127) as u32 };
            let key = (p as u32) << 16 | (screen as u32) << 15 | side << 8 | bin;
            let k = match keys.iter().position(|&q| q == key) {
                Some(k) => k,
                None => {
                    keys.push(key);
                    kinds.push(if screen { 0 } else if p == GLASS || p == MIRROR { BROKE_GLASS } else { BROKE_LAMP });
                    keys.len() - 1
                }
            };
            piece[i] = (k + 1).min(u16::MAX as usize) as u16;
        }
        Base { pos, nrm, idx, part, piece, kinds }
    }
}

/// A new dent from a contact: the place and the way into the car (its frame), and how sharply the car's speed changed
/// (m/s). A dent near one already there deepens it instead.
pub fn add(dents: &mut Vec<Dent>, at: Vector, dir: Vector, jolt: f32) {
    let depth = (0.035 * jolt.powf(1.25)).clamp(0.01, 0.32) * get(T::DentDepth);
    let radius = (0.28 + 0.07 * jolt).clamp(0.28, 1.1) * get(T::DentRadius);
    if let Some(d) = dents.iter_mut().find(|d| (d.at - at).length() < d.radius * 0.6) {
        d.depth = (d.depth + depth * 0.7).min(0.4);
        d.radius = d.radius.max(radius);
        d.dir = (d.dir + dir).normalize_or(d.dir);
        return;
    }
    if dents.len() < MAX_DENTS {
        dents.push(Dent { at, dir, depth, radius });
    } else if let Some(d) = dents.iter_mut().min_by(|a, b| (a.at - at).length().total_cmp(&(b.at - at).length())) {
        d.depth = (d.depth + depth * 0.5).min(0.4);
    }
}

/// a fixed variation in [-1, 1] by place (a hash of the vertex's 12 cm cell, blended across the cell's corners in x)
pub fn crease(p: Vector) -> f32 {
    let h = |x: i32, y: i32, z: i32| {
        let mut v = (x as u32).wrapping_mul(0x9e37_79b1) ^ (y as u32).wrapping_mul(0x85eb_ca77) ^ (z as u32).wrapping_mul(0xc2b2_ae3d);
        v ^= v >> 15;
        v = v.wrapping_mul(0x2c1b_3c6d);
        v ^= v >> 12;
        (v & 0xffff) as f32 / 32768.0 - 1.0
    };
    let q = p * 8.0;
    let (x, y, z) = (q.x.floor(), q.y.floor(), q.z.floor());
    let t = q.x - x;
    let a = h(x as i32, y as i32, z as i32);
    let b = h(x as i32 + 1, y as i32, z as i32);
    a + (b - a) * (t * t * (3.0 - 2.0 * t))
}

/// The panels of a vehicle that blew up, bowed out: the roof and the lids up, the doors and the wings out, the ends a little; 4 cm everywhere to 10 cm beside the engine and the tank (`at`: where
/// they are along it). By how near each vertex is to the vehicle's own outline there (its top and its side, by slices of its length), so that what is inside stays; nothing below the sills, and
/// nothing of a wheel
fn bow(base: &Base, at: [f32; 2], pos: &mut [f32], moved: &mut [f32]) {
    const SLICES: usize = 16;
    let body = |i: usize| (base.part.get(i).copied().unwrap_or(0) & 128 == 0).then(|| Vector::new(base.pos[3 * i], base.pos[3 * i + 1], base.pos[3 * i + 2]));
    let n = base.pos.len() / 3;
    let (mut lo, mut hi) = (Vector::splat(f32::MAX), Vector::splat(f32::MIN));
    for p in (0..n).filter_map(body) { (lo, hi) = (lo.min(p), hi.max(p)); }
    let long = (hi.x - lo.x).max(0.1);
    let (mut top, mut side) = ([lo.y; SLICES], [0.0f32; SLICES]);
    let slice = |x: f32| (x - lo.x) / long * (SLICES - 1) as f32;
    for p in (0..n).filter_map(body) {
        let k = (slice(p.x) + 0.5) as usize;
        // (a mirror and an aerial stand out of the outline: the side is taken under the glass, the top near the middle)
        if p.z.abs() < hi.z * 0.6 { top[k] = top[k].max(p.y); }
        if p.y < lo.y + (hi.y - lo.y) * 0.6 { side[k] = side[k].max(p.z.abs()); }
    }
    let of = |t: &[f32; SLICES], x: f32| { let s = slice(x); let k = (s as usize).min(SLICES - 2); t[k] + (t[k + 1] - t[k]) * (s - k as f32).clamp(0.0, 1.0) };
    let step = |a: f32, b: f32, x: f32| { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) };
    for i in 0..n {
        let Some(p) = body(i) else { continue };
        let (up, wide) = ((of(&top, p.x) - lo.y).max(0.2), of(&side, p.x).max(0.2));
        let near = at.into_iter().map(|x| { let d = (p.x - x) * (p.x - x) + 0.5 * p.z * p.z; 1.0 / (1.0 + d * d) }).fold(0.0, f32::max);
        // (in swells half a metre across, no two panels alike)
        let much = (0.05 + 0.05 * near) * (0.85 + 0.15 * crease(p * 0.3));
        let (high, out, end) = ((p.y - lo.y) / up, p.z.abs() / wide, ((p.x - lo.x) / long * 2.0 - 1.0).abs());
        // (a lid and a wing are held along their middle and lift at their edges; a roof, its rails whole, at its middle)
        let held = if up > (hi.y - lo.y) * 0.85 { 1.0 - 0.45 * out.min(1.0) } else { 0.55 + 0.45 * out.min(1.0) };
        let sill = step(0.12, 0.36, (p.y - lo.y) / (hi.y - lo.y));
        let v = Vector::new(p.x.signum() * 0.5 * step(0.9, 1.0, end), step(0.8, 0.98, high) * held, p.z.signum() * step(0.72, 0.97, out) * (1.0 - 0.4 * step(0.7, 1.0, high))) * (much * sill);
        pos[3 * i] += v.x;
        pos[3 * i + 1] += v.y;
        pos[3 * i + 2] += v.z;
        moved[i] += v.length();
    }
}

/// The dented vertices and their normals into `pos` and `nrm` (as long as the base's positions), and per vertex in
/// `broken` what of it is broken (BROKE_LAMP, BROKE_GLASS, 0). `blown`: it blew up, and where along it its engine and its
/// tank are: every lamp and window of it is broken, the windscreen too, and its panels are bowed out (`bow`). `hit`: a scratch, a float a piece.
pub fn deform(base: &Base, dents: &[Dent], blown: Option<[f32; 2]>, pos: &mut Vec<f32>, nrm: &mut Vec<f32>, moved: &mut Vec<f32>, broken: &mut Vec<u8>, hit: &mut Vec<f32>) {
    let n = base.pos.len() / 3;
    pos.clear();
    pos.extend_from_slice(&base.pos);
    moved.clear();
    moved.resize(n, 0.0);
    for i in 0..n {
        if base.part.get(i).copied().unwrap_or(0) & 128 != 0 {
            continue;
        }
        let v = Vector::new(base.pos[3 * i], base.pos[3 * i + 1], base.pos[3 * i + 2]);
        let mut push = Vector::ZERO;
        for d in dents {
            let r2 = (v - d.at).length_squared();
            let rr = d.radius * d.radius;
            if r2 >= rr {
                continue;
            }
            let x = 1.0 - r2 / rr;
            let f = x * x;
            // into the car along the dent's way, a fifth of it towards the middle line (the panel caves, the body gives)
            let mid = Vector::new(0.0, 0.0, -v.z).normalize_or(Vector::ZERO);
            let dir = (d.dir * 0.8 + mid * 0.2).normalize_or(d.dir);
            push += dir * (d.depth * f * (1.0 + 0.25 * crease(v)));
        }
        let l = push.length();
        let most = get(T::MaxPush);
        if l > most {
            push *= most / l.max(1e-6);
        }
        pos[3 * i] += push.x;
        pos[3 * i + 1] += push.y;
        pos[3 * i + 2] += push.z;
        moved[i] = push.length();
    }
    if let Some(at) = blown { bow(base, at, pos, moved); }
    // the lamps and windows pushed in past what they take: broken, each piece whole
    hit.clear();
    hit.resize(base.kinds.len(), 0.0);
    for i in 0..n {
        let k = base.piece[i] as usize;
        if k > 0 {
            hit[k - 1] = hit[k - 1].max(moved[i]);
        }
    }
    broken.clear();
    broken.resize(n, 0);
    for i in 0..n {
        let k = base.piece[i] as usize;
        if k == 0 {
            continue;
        }
        let kind = base.kinds[k - 1];
        let limit = if kind == BROKE_GLASS { get(T::GlassBreak) } else { get(T::LampBreak) };
        if blown.is_some() {
            broken[i] = if kind == BROKE_LAMP { BROKE_LAMP } else { BROKE_GLASS };
        } else if kind != 0 && on(T::BreakOn) && hit[k - 1] > limit {
            broken[i] = kind;
        }
    }
    // the normals again: each triangle's (area-weighted) summed at its corners
    nrm.clear();
    nrm.resize(pos.len(), 0.0);
    for t in base.idx.chunks_exact(3) {
        let (a, b, c) = (t[0] as usize, t[1] as usize, t[2] as usize);
        if a >= n || b >= n || c >= n {
            continue;
        }
        let pa = Vector::new(pos[3 * a], pos[3 * a + 1], pos[3 * a + 2]);
        let pb = Vector::new(pos[3 * b], pos[3 * b + 1], pos[3 * b + 2]);
        let pc = Vector::new(pos[3 * c], pos[3 * c + 1], pos[3 * c + 2]);
        let f = (pb - pa).cross(pc - pa);
        for k in [a, b, c] {
            nrm[3 * k] += f.x;
            nrm[3 * k + 1] += f.y;
            nrm[3 * k + 2] += f.z;
        }
    }
    // (the model's own normals where nothing moved, so its smoothing stays; the new ones blended in by how far a vertex
    // moved, all of them past 2 cm)
    for k in 0..n {
        let w = (moved[k] / 0.02).min(1.0);
        let own = Vector::new(base.nrm[3 * k], base.nrm[3 * k + 1], base.nrm[3 * k + 2]);
        let new = Vector::new(nrm[3 * k], nrm[3 * k + 1], nrm[3 * k + 2]).normalize_or(own);
        let v = (own * (1.0 - w) + new * w).normalize_or(Vector::Y);
        nrm[3 * k] = v.x;
        nrm[3 * k + 1] = v.y;
        nrm[3 * k + 2] = v.z;
    }
}
