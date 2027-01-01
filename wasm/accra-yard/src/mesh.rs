//! A model in the props kit's vertices (src/render/kit/material.ts): a place, a normal, a colour, the layer's own coordinates
//! in tiles, and the layer with how much of its paint is tinted, how much is metal and how much glows. Made once a session.
//! Metres, y up, a thing's front at -z, standing on y = 0, as the kit's own (src/render/kit/build.ts).
pub type V = [f32; 3];

/// the kit's layers (build.ts L) and the metres of a tile of each
pub mod layer {
    pub const STEEL_PAINT: u8 = 0;
    pub const STEEL_RUSTY: u8 = 1;
    pub const GALVANISED: u8 = 2;
    pub const SHEET: u8 = 3;
    pub const RUST: u8 = 4;
    pub const TIMBER: u8 = 5;
    pub const WOOD_PAINTED: u8 = 6;
    pub const PLASTIC: u8 = 7;
    pub const FABRIC: u8 = 8;
    pub const RUBBER: u8 = 9;
    pub const CONCRETE: u8 = 10;
    pub const STEEL: u8 = 11;
    pub const PLYWOOD: u8 = 12;
}
pub const TILE: [f32; 13] = [1.5, 1.5, 1.2, 1.2, 1.5, 2.0, 1.5, 1.0, 0.6, 0.5, 2.0, 1.0, 1.2];

/// what a face is made of
#[derive(Clone, Copy)]
pub struct S { pub layer: u8, pub paint: f32, pub tint: u32, pub metal: f32, pub glow: f32 }
/// a scan as it is, multiplied by a colour as it reads (white: untouched)
pub const fn raw(layer: u8, tint: u32) -> S { S { layer, paint: 0.0, tint, metal: 0.0, glow: 0.0 } }
/// a painted surface: the scan's paint in this colour, its chips and rust as scanned
pub const fn painted(layer: u8, tint: u32) -> S { S { layer, paint: 1.0, tint, metal: 0.0, glow: 0.0 } }
pub const fn metal(layer: u8, tint: u32, metal: f32) -> S { S { layer, paint: 0.0, tint, metal, glow: 0.0 } }

pub fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
pub fn mul(a: V, k: f32) -> V { [a[0] * k, a[1] * k, a[2] * k] }
pub fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub fn norm(a: V) -> V { mul(a, 1.0 / dot(a, a).sqrt().max(1e-9)) }

/// a place and three axes: what a part is made in
#[derive(Clone, Copy)]
pub struct At { pub o: V, pub x: V, pub y: V, pub z: V }
pub const HERE: At = At { o: [0.0; 3], x: [1.0, 0.0, 0.0], y: [0.0, 1.0, 0.0], z: [0.0, 0.0, 1.0] };
impl At {
    pub fn p(&self, a: V) -> V { add(self.o, self.d(a)) }
    pub fn d(&self, a: V) -> V { add(add(mul(self.x, a[0]), mul(self.y, a[1])), mul(self.z, a[2])) }
    /// another inside it
    pub fn then(&self, b: At) -> At { At { o: self.p(b.o), x: self.d(b.x), y: self.d(b.y), z: self.d(b.z) } }
}
/// at a place, turned about up (radians, as three.js turns)
pub fn at(x: f32, y: f32, z: f32, turn: f32) -> At {
    let (s, c) = turn.sin_cos();
    At { o: [x, y, z], x: [c, 0.0, -s], y: [0.0, 1.0, 0.0], z: [s, 0.0, c] }
}
/// the same, then leant about its own x
pub fn leant(x: f32, y: f32, z: f32, turn: f32, lean: f32) -> At {
    let (s, c) = lean.sin_cos();
    at(x, y, z, turn).then(At { o: [0.0; 3], x: [1.0, 0.0, 0.0], y: [0.0, c, s], z: [0.0, -s, c] })
}

#[derive(Default)]
pub struct Mesh {
    pub pos: Vec<f32>, pub nrm: Vec<i8>, pub col: Vec<u8>, pub uv: Vec<f32>, pub kit: Vec<u8>, pub idx: Vec<u32>,
    /// where the next part's texture starts: each part has its own piece of the tile, so that two alike never show it twice
    seed: u32,
    frame: Vec<At>,
}

/// a colour as it reads, to the light the kit's vertices hold
fn light(hex: u32) -> [u8; 3] {
    [16, 8, 0].map(|s| { let c = ((hex >> s) & 255) as f32 / 255.0; let l = if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) }; (l * 255.0).round() as u8 })
}
/// a number 0..1 for a part (the same each time)
pub fn rnd(k: u32) -> f32 {
    let mut h = k.wrapping_mul(0x9e37_79b9) ^ 0x5bd1_e995;
    h ^= h >> 15; h = h.wrapping_mul(0x85eb_ca6b); h ^= h >> 13; h = h.wrapping_mul(0xc2b2_ae35); h ^= h >> 16;
    (h & 0xff_ffff) as f32 / 16_777_216.0
}
/// a colour so much lighter or darker (1: as it is)
pub fn shade(hex: u32, k: f32) -> u32 { [16, 8, 0].iter().fold(0, |a, &s| a | (((((hex >> s) & 255) as f32 * k).clamp(0.0, 255.0) as u32) << s)) }

impl Mesh {
    pub fn tris(&self) -> usize { self.idx.len() / 3 }
    fn here(&self) -> At { self.frame.last().copied().unwrap_or(HERE) }
    /// what `f` makes stands at `a`, inside what is already set
    pub fn within(&mut self, a: At, f: impl FnOnce(&mut Mesh)) { let w = self.here().then(a); self.frame.push(w); f(self); self.frame.pop(); }
    fn vert(&mut self, p: V, n: V, uv: [f32; 2], s: &S, c: [u8; 3]) -> u32 {
        let (h, k) = (self.here(), (self.pos.len() / 3) as u32);
        let (p, n) = (h.p(p), h.d(n));
        self.pos.extend(p); self.nrm.extend([n[0], n[1], n[2], 0.0].map(|v| (v * 127.0).round() as i8)); self.col.extend(c);
        self.uv.extend(uv); self.kit.extend([s.layer, (s.paint * 255.0) as u8, (s.metal * 255.0) as u8, (s.glow * 255.0) as u8]);
        k
    }
    fn start(&mut self) -> [f32; 2] { self.seed += 1; [rnd(self.seed * 2), rnd(self.seed * 2 + 1)] }
    /// the next parts' pieces of the tiles, and so their look: a model is the same each time it is made
    pub fn reseed(&mut self, k: u32) { self.seed = k * 1000; }

    /// a flat face a b c d, seen from the side they run counter-clockwise on; the texture in metres along a to b
    pub fn quad(&mut self, q: [V; 4], s: S) { let o = self.start(); self.quad_from(q, s, o, [s.tint; 4]); }
    /// the same with a colour at each corner
    pub fn quad_tints(&mut self, q: [V; 4], s: S, tints: [u32; 4], from: [f32; 2]) { self.quad_from(q, s, from, tints); }
    fn quad_from(&mut self, q: [V; 4], s: S, o: [f32; 2], tints: [u32; 4]) {
        let (n, u, t) = (norm(cross(sub(q[2], q[0]), sub(q[3], q[1]))), norm(sub(q[1], q[0])), TILE[s.layer as usize]); let v = cross(u, n);
        let k: Vec<u32> = (0..4).map(|i| { let d = sub(q[i], q[0]); self.vert(q[i], n, [o[0] + dot(d, u) / t, o[1] + dot(d, v) / t], &s, light(tints[i])) }).collect();
        self.idx.extend([k[0], k[1], k[2], k[0], k[2], k[3]]);
    }
    /// a flat piece of any outline, counter-clockwise from the side it is seen on, thick by `t` behind: a door, a bonnet, a can
    pub fn plate(&mut self, pts: &[[f32; 2]], t: f32, front: S, back: S) {
        let o = self.start();
        for (z, s, flip) in [(0.0f32, front, false), (t, back, true)] {
            let c = light(s.tint); let tl = TILE[s.layer as usize]; let n = [0.0, 0.0, if flip { 1.0 } else { -1.0 }];
            let k: Vec<u32> = pts.iter().map(|p| self.vert([p[0], p[1], z], n, [o[0] + p[0] / tl, o[1] - p[1] / tl], &s, c)).collect();
            for i in 1..pts.len() - 1 { if flip { self.idx.extend([k[0], k[i], k[i + 1]]); } else { self.idx.extend([k[0], k[i + 1], k[i]]); } }
        }
        for i in 0..pts.len() {
            let (a, b) = (pts[i], pts[(i + 1) % pts.len()]);
            self.quad([[a[0], a[1], 0.0], [b[0], b[1], 0.0], [b[0], b[1], t], [a[0], a[1], t]], front);
        }
    }

    /// a box w x h x d, its foot's middle at the origin. `faces`: 1 -x, 2 +x, 4 -z, 8 +z, 16 top, 32 bottom
    pub fn bx(&mut self, w: f32, h: f32, d: f32, s: S, faces: u8) {
        let (x, z) = (w / 2.0, d / 2.0);
        if faces & 4 > 0 { self.quad([[x, 0.0, -z], [-x, 0.0, -z], [-x, h, -z], [x, h, -z]], s); }
        if faces & 8 > 0 { self.quad([[-x, 0.0, z], [x, 0.0, z], [x, h, z], [-x, h, z]], s); }
        if faces & 1 > 0 { self.quad([[-x, 0.0, -z], [-x, 0.0, z], [-x, h, z], [-x, h, -z]], s); }
        if faces & 2 > 0 { self.quad([[x, 0.0, z], [x, 0.0, -z], [x, h, -z], [x, h, z]], s); }
        if faces & 16 > 0 { self.quad([[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]], s); }
        if faces & 32 > 0 { self.quad([[-x, 0.0, -z], [x, 0.0, -z], [x, 0.0, z], [-x, 0.0, z]], s); }
    }
    pub fn bo(&mut self, a: At, w: f32, h: f32, d: f32, s: S) { self.within(a, |m| m.bx(w, h, d, s, 31)); }
    /// a square bar from a to b, `w` wide and `h` high
    pub fn beam(&mut self, a: V, b: V, w: f32, h: f32, s: S) {
        let d = sub(b, a); let l = dot(d, d).sqrt(); let y = mul(d, 1.0 / l);
        let side = if y[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { norm(cross([0.0, 1.0, 0.0], y)) };
        self.within(At { o: a, x: side, y, z: cross(side, y) }, |m| m.bx(w, l, h, s, 63));
    }

    /// what is turned about the line from `o` along `y`: (radius, along) from foot to head, n corners round. `from`, `turn`: a part of the way
    pub fn lathe(&mut self, a: At, prof: &[(f32, f32)], n: usize, s: S, flat: bool) { self.lathe_part(a, prof, n, s, flat, 0.0, std::f32::consts::TAU); }
    pub fn lathe_part(&mut self, a: At, prof: &[(f32, f32)], n: usize, s: S, flat: bool, from: f32, turn: f32) {
        let (o, t, c) = (self.start(), TILE[s.layer as usize], light(s.tint));
        self.within(a, |m| {
            let r = prof.iter().fold(0.0f32, |k, p| k.max(p.0)); let mut v = 0.0;
            let slope = |i: usize| { let (p, q) = (prof[i], prof[i + 1]); let l = ((q.0 - p.0).powi(2) + (q.1 - p.1).powi(2)).sqrt().max(1e-6); ([(q.1 - p.1) / l, -(q.0 - p.0) / l], l) };
            for i in 0..prof.len() - 1 {
                let (nn, l) = slope(i);
                // (round corners where two faces meet at less than about forty degrees)
                let meet = |j: usize| { let (k, _) = slope(j); if flat || k[0] * nn[0] + k[1] * nn[1] < 0.75 { nn } else { [k[0] + nn[0], k[1] + nn[1]] } };
                let (n0, n1) = (if i > 0 { meet(i - 1) } else { nn }, if i + 2 < prof.len() { meet(i + 1) } else { nn });
                let mut k = vec![];
                for j in 0..=n {
                    let f = j as f32 / n as f32; let (sn, cs) = (from + turn * f).sin_cos(); let u = o[0] + turn * r * f / t;
                    for (p, nr, w) in [(prof[i], n0, v), (prof[i + 1], n1, v + l)] { let q = norm([cs * nr[0], nr[1], sn * nr[0]]); k.push(m.vert([cs * p.0, p.1, sn * p.0], q, [u, o[1] - w / t], &s, c)); }
                }
                for j in 0..n { let b = j * 2; if prof[i].0 > 1e-5 { m.idx.extend([k[b], k[b + 1], k[b + 2]]); } if prof[i + 1].0 > 1e-5 { m.idx.extend([k[b + 2], k[b + 1], k[b + 3]]); } }
                v += l;
            }
        });
    }
    /// a round bar from a to b
    pub fn rod(&mut self, a: V, b: V, r: f32, n: usize, s: S) {
        let d = sub(b, a); let l = dot(d, d).sqrt(); let y = mul(d, 1.0 / l);
        let x = norm(cross(y, if y[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }));
        self.lathe(At { o: a, x, y, z: cross(x, y) }, &[(r, 0.0), (r, l)], n, s, false);
    }
    /// a hose through these places with one ring at each, so that it bends and never opens at a bend: 2 n triangles a length. Its ends are open (they go into something)
    pub fn tube(&mut self, pts: &[V], r: f32, n: usize, s: S) {
        let (o, t, c, k) = (self.start(), TILE[s.layer as usize], light(s.tint), pts.len()); let mut ring: Vec<u32> = Vec::with_capacity((n + 1) * k); let mut v = 0.0;
        let along = |i: usize| norm(sub(pts[(i + 1).min(k - 1)], pts[i.max(1) - 1]));
        let d = along(0); let mut x = norm(cross(d, if d[1].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }));
        for i in 0..k {
            // (the ring is carried along the way, so the hose does not twist)
            let d = along(i); x = norm(sub(x, mul(d, dot(x, d)))); let z = cross(x, d); if i > 0 { let e = sub(pts[i], pts[i - 1]); v += dot(e, e).sqrt(); }
            for j in 0..=n { let f = j as f32 / n as f32; let (sn, cs) = (f * std::f32::consts::TAU).sin_cos(); let q = add(mul(x, cs), mul(z, sn)); ring.push(self.vert(add(pts[i], mul(q, r)), q, [o[0] + f * std::f32::consts::TAU * r / t, o[1] - v / t], &s, c)); }
        }
        for i in 0..k - 1 { for j in 0..n { let (a, b) = (i * (n + 1) + j, (i + 1) * (n + 1) + j); self.idx.extend([ring[a], ring[b], ring[a + 1], ring[a + 1], ring[b], ring[b + 1]]); } }
    }
    /// a flat face showing a piece of a picture: corners a b c d counter-clockwise from the side it is seen on, a at the picture's foot on its left. `uv`: left, foot, right, head, as the texture is read
    pub fn picture(&mut self, q: [V; 4], uv: [f32; 4], s: S) {
        let n = norm(cross(sub(q[2], q[0]), sub(q[3], q[1]))); let c = light(s.tint);
        let k: Vec<u32> = [(0, 0, 1), (1, 2, 1), (2, 2, 3), (3, 0, 3)].iter().map(|&(i, a, b)| self.vert(q[i], n, [uv[a], uv[b]], &s, c)).collect();
        self.idx.extend([k[0], k[1], k[2], k[0], k[2], k[3]]);
    }
    /// a bar through these places, round (a hose, a handle)
    pub fn hose(&mut self, pts: &[V], r: f32, n: usize, s: S) { for w in pts.windows(2) { self.rod(w[0], w[1], r, n, s); } }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// every triangle is seen from the side its normals point to
    pub fn faces_out(m: &Mesh) -> usize {
        let p = |i: u32| { let k = i as usize * 3; [m.pos[k], m.pos[k + 1], m.pos[k + 2]] };
        m.idx.chunks(3).filter(|t| { let n = cross(sub(p(t[1]), p(t[0])), sub(p(t[2]), p(t[0]))); let k = t[0] as usize * 4; dot(n, [m.nrm[k] as f32, m.nrm[k + 1] as f32, m.nrm[k + 2] as f32]) < -1e-9 }).count()
    }
    #[test]
    fn faces_look_outwards() {
        let mut m = Mesh::default(); let s = raw(layer::STEEL, 0xffffff);
        m.bx(1.0, 2.0, 3.0, s, 63); assert_eq!(faces_out(&m), 0);
        // (a box's faces look away from its middle)
        for (k, n) in m.nrm.chunks(4).enumerate() { let p = [m.pos[k * 3], m.pos[k * 3 + 1] - 1.0, m.pos[k * 3 + 2]]; assert!(dot(p, [n[0] as f32, n[1] as f32, n[2] as f32]) > 0.0); }
        let mut m = Mesh::default(); m.lathe(HERE, &[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)], 12, s, false); assert_eq!(faces_out(&m), 0);
        for (k, n) in m.nrm.chunks(4).enumerate() { let p = [m.pos[k * 3], m.pos[k * 3 + 1] - 0.5, m.pos[k * 3 + 2]]; assert!(dot(p, [n[0] as f32, n[1] as f32, n[2] as f32]) > -1e-3, "{k} {p:?} {n:?}"); }
        let mut m = Mesh::default(); m.beam([0.0; 3], [1.0, 0.4, 0.2], 0.1, 0.2, s); m.plate(&[[0.0, 0.0], [1.0, 0.0], [1.0, 1.0], [0.0, 1.0]], 0.1, s, s); m.rod([0.0; 3], [0.0, 0.0, 2.0], 0.1, 6, s);
        assert_eq!(faces_out(&m), 0);
    }
}
