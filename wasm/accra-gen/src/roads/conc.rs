//! Concrete with a look of its own (src/gen/roads.ts ConcSolid, which says what the strips are for; Rust since 20 Dec
//! 2026, bit for bit): what a call of the kernel adds to one, and the whole made into its mesh: each face's direction, the
//! faces in a row as strips with metres carried along them, the vertices made once for each strip they are in.
use super::poly::{hi, lo};
use crate::walls::jround;
use wasm_bindgen::prelude::*;

const NO: u32 = u32::MAX;
/// cos 30 degrees (the turn that starts a strip of its own), as JavaScript has it
const TURN: f64 = 0.8660254037844387;
/// a strip's first metres are wrapped to this, so the values stay exact as floats
const WRAP: f64 = 1024.0;

/// what a call adds: vertices with their look, and faces of four corners each (the last NO: a triangle)
#[derive(Default)]
pub struct Conc {
    pub base: u32,
    pub nv: u32,
    pub p: Vec<f32>,
    pub col: Vec<u8>,
    pub look: [Vec<u8>; 3],
    /// metres over the ground under it (`floor`, set before a section), and its height
    pub hg: Vec<f32>,
    pub f: Vec<u32>,
    pub bb: [f64; 6],
    pub floor: f64,
    pub now: [u8; 12],
}
impl Conc {
    pub fn begin(&mut self, base: u32) {
        self.base = base;
        self.nv = 0;
        self.p.clear();
        self.col.clear();
        for l in &mut self.look { l.clear(); }
        self.hg.clear();
        self.f.clear();
        self.bb = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    }
    pub fn v(&mut self, x: f64, y: f64, h: f64, col: [u8; 3]) -> u32 {
        let q = [x, h, -y];
        self.p.extend_from_slice(&[q[0] as f32, q[1] as f32, q[2] as f32]);
        self.col.extend_from_slice(&col);
        for k in 0..3 {
            self.look[k].extend_from_slice(&self.now[4 * k..4 * k + 4]);
            if q[k] < self.bb[k] { self.bb[k] = q[k]; }
            if q[k] > self.bb[k + 3] { self.bb[k + 3] = q[k]; }
        }
        self.hg.extend_from_slice(&[(h - self.floor) as f32, h as f32]);
        self.nv += 1;
        self.base + self.nv - 1
    }
    #[inline]
    pub fn quad(&mut self, a: u32, b: u32, c: u32, d: u32) { self.f.extend_from_slice(&[a, b, c, d]); }
}

/// a whole mesh of it, staged and made: one a worker
#[wasm_bindgen]
#[derive(Default)]
pub struct ConcKernel {
    p: Vec<f32>,
    col: Vec<u8>,
    look: [Vec<u8>; 3],
    hg: Vec<f32>,
    f: Vec<u32>,
    op: Vec<f32>,
    ocol: Vec<u8>,
    olook: [Vec<u8>; 3],
    ohs: Vec<u16>,
    ou: Vec<f32>,
    oi: Vec<u32>,
    span: [u32; 16],
}

#[wasm_bindgen]
impl ConcKernel {
    #[wasm_bindgen(constructor)]
    pub fn new() -> ConcKernel { ConcKernel::default() }

    /// room for `nv` vertices and `nf` faces: where the places, colours, three parts of the look, heights and faces go
    pub fn room(&mut self, nv: usize, nf: usize) -> *const u32 {
        self.p.resize(3 * nv, 0.0);
        self.col.resize(3 * nv, 0);
        for l in &mut self.look { l.resize(4 * nv, 0); }
        self.hg.resize(2 * nv, 0.0);
        self.f.resize(4 * nf, 0);
        self.span[..7].copy_from_slice(&[self.p.as_ptr() as u32, self.col.as_ptr() as u32, self.look[0].as_ptr() as u32, self.look[1].as_ptr() as u32, self.look[2].as_ptr() as u32, self.hg.as_ptr() as u32, self.f.as_ptr() as u32]);
        self.span.as_ptr()
    }

    /// The mesh from what was staged, its least corner here: where the places, colours, looks, heights, metres and indices
    /// lie, each with how many
    pub fn finish(&mut self, x0: f64, y0: f64, z0: f64) -> *const u32 {
        let ConcKernel { p, col, look, hg: t, f, op, ocol, olook, ohs, ou, oi, span } = self;
        let (nv, nf) = (p.len() / 3, f.len() / 4);
        let at = |v: u32, k: usize| p[3 * v as usize + k] as f64;
        // ---- a vertex's face top: the highest corner of the faces it is in
        for q in f.chunks_exact(4) {
            let mut m = f32::NEG_INFINITY;
            for &v in q { if v != NO { m = m.max(p[3 * v as usize + 1]); } }
            for &v in q { if v != NO && m > t[2 * v as usize + 1] { t[2 * v as usize + 1] = m; } }
        }
        // ---- each face's direction (three.js axes): an upright face's along it, as the shader's ((n.z, -n.x) of its normal
        // level); a top's or soffit's along its longest edge (the deck's way on a deck, a cap's on a cap: the formwork's
        // grain follows it), one way round (x, then z, rising) so a face gets the same in every chunk; none for a sliver
        let mut dir = vec![(0f32, 0f32); nf];
        let mut kind = vec![0u8; nf];
        for (i, q) in f.chunks_exact(4).enumerate() {
            let [a, b, c, d] = [q[0], q[1], q[2], q[3]];
            // (the diagonals' cross for a quad, (b - a) x (c - a) for a triangle: the normal of a face a little out of
            // plane too)
            let (e1, g0, g1) = if d != NO { (c, b, d) } else { (b, a, c) };
            let u = [0, 1, 2].map(|k| at(e1, k) - at(a, k));
            let v = [0, 1, 2].map(|k| at(g1, k) - at(g0, k));
            let (nx, ny, nz) = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
            let (hl, nl) = ((nx * nx + nz * nz).sqrt(), (nx * nx + ny * ny + nz * nz).sqrt());
            if nl < 1e-9 { continue; }
            if ny.abs() <= 0.7 * nl {
                if hl > 1e-9 { kind[i] = 1; dir[i] = ((nz / hl) as f32, (-nx / hl) as f32); }
                continue;
            }
            let (mut bx, mut bz, mut bl) = (0.0, 0.0, 0.0);
            let n = if d != NO { 4 } else { 3 };
            for k in 0..n {
                let (i0, i1) = (q[k], q[(k + 1) % n]);
                let (ex, ez) = (at(i1, 0) - at(i0, 0), at(i1, 2) - at(i0, 2));
                let el = ex * ex + ez * ez;
                if el > bl { bl = el; bx = ex; bz = ez; }
            }
            if bl < 1e-8 { continue; }
            let l = bl.sqrt();
            let sg = if bx < -1e-6 * l || (bx.abs() <= 1e-6 * l && bz < 0.0) { -1.0 } else { 1.0 };
            kind[i] = 2;
            dir[i] = ((sg * bx / l) as f32, (sg * bz / l) as f32);
        }
        // ---- places: the vertices welded by place, to the centimetre (an open-addressed table of the first at each)
        let q: Vec<[i32; 3]> = p.chunks_exact(3).map(|q| [jround((q[0] as f64 - x0) * 100.0) as i32, jround((q[1] as f64 - y0) * 100.0) as i32, jround((q[2] as f64 - z0) * 100.0) as i32]).collect();
        let cm = (nv * 2).next_power_of_two().max(16) - 1;
        let mut tab = vec![NO; cm + 1];
        let place: Vec<u32> = q.iter().enumerate().map(|(v, k)| {
            let mut h = (k[0].wrapping_mul(73856093) ^ k[1].wrapping_mul(19349663) ^ k[2].wrapping_mul(83492791)) as u32 as usize & cm;
            loop {
                let w = tab[h];
                if w == NO { tab[h] = v as u32; return v as u32; }
                if q[w as usize] == *k { return w; }
                h = (h + 1) & cm;
            }
        }).collect();
        let of = |v: u32| place[v as usize] as usize;
        // the faces at each place (only those with a direction), as one list in place order
        let mut at0 = vec![0u32; nv + 1];
        for (i, q) in f.chunks_exact(4).enumerate() { if kind[i] != 0 { for &v in q { if v != NO { at0[of(v) + 1] += 1; } } } }
        for i in 0..nv { at0[i + 1] += at0[i]; }
        let mut fill = at0.clone();
        let mut at_f = vec![0u32; at0[nv] as usize];
        for (i, q) in f.chunks_exact(4).enumerate() { if kind[i] != 0 { for &v in q { if v != NO { let k = &mut fill[of(v)]; at_f[*k as usize] = i as u32; *k += 1; } } } }
        // ---- the strips: faces of one kind sharing a corner's place and turned less than TURN (an upright face from its
        // neighbour, a top or soffit from the strip's first face); each corner's metres kept on its face (a pair in `uw`)
        let mut strip = vec![NO; nf];
        let mut cu = vec![NO; nf * 4];
        let mut seen = vec![(NO, 0u32); nv];
        let mut uw: Vec<[f32; 2]> = Vec::with_capacity(nv);
        let mut queue: Vec<u32> = Vec::new();
        let wrap = |x: f64| x - (x / WRAP).floor() * WRAP;
        let mut ns = 0;
        for f0 in 0..nf {
            if kind[f0] == 0 || strip[f0] != NO { continue; }
            let sid = ns;
            ns += 1;
            strip[f0] = sid;
            let v0 = f[4 * f0];
            let (xs, zs, hz) = (at(v0, 0), at(v0, 2), kind[f0] == 2);
            // (a top's or soffit's strip: one direction, its first face's, and its places the world's turned to it.
            // Carried from face to face across a curved deck they came to a corner by paths of different lengths, and the
            // faces between sheared until the scan was streaks)
            let (sx, sz) = (dir[f0].0 as f64, dir[f0].1 as f64);
            let (a0, b0) = (wrap(xs * sx + zs * sz), if hz { wrap(-xs * sz + zs * sx) } else { 0.0 });
            seen[of(v0)] = (sid, uw.len() as u32);
            uw.push([a0 as f32, b0 as f32]);
            queue.clear();
            queue.push(f0 as u32);
            let mut qi = 0;
            while qi < queue.len() {
                let i = queue[qi] as usize;
                qi += 1;
                let q = &f[4 * i..4 * i + 4];
                let (dx, dz) = (dir[i].0 as f64, dir[i].1 as f64);
                // (an upright face: a corner known, the face's others from it along the face's own direction)
                let known = if hz { None } else { q.iter().find(|&&v| v != NO && seen[of(v)].0 == sid).map(|&v| (v, seen[of(v)].1)) };
                for (k, &v) in q.iter().enumerate() {
                    if v == NO { continue; }
                    let pl = of(v);
                    if seen[pl].0 != sid {
                        seen[pl] = (sid, uw.len() as u32);
                        uw.push(if hz {
                            let (ex, ez) = (at(v, 0) - xs, at(v, 2) - zs);
                            [(a0 + ex * sx + ez * sz) as f32, (b0 - ex * sz + ez * sx) as f32]
                        } else {
                            let (kv, ki) = known.unwrap();
                            let (ex, ez) = (at(v, 0) - at(kv, 0), at(v, 2) - at(kv, 2));
                            [(uw[ki as usize][0] as f64 + ex * dx + ez * dz) as f32, 0.0]
                        });
                    }
                    cu[4 * i + k] = seen[pl].1;
                    for &g in &at_f[at0[pl] as usize..at0[pl + 1] as usize] {
                        let gi = g as usize;
                        if strip[gi] != NO || kind[gi] != kind[i] { continue; }
                        let (gx, gz) = (dir[gi].0 as f64, dir[gi].1 as f64);
                        // (an upright face joins its neighbour turned less than TURN; a top or soffit the strip's first
                        // face, its longest edge either way round)
                        if if hz { (gx * sx + gz * sz).abs() < TURN } else { gx * dx + gz * dz < TURN } { continue; }
                        strip[gi] = sid;
                        queue.push(g);
                    }
                }
            }
        }
        // ---- the vertices again, one for each strip a vertex is in (a short list a vertex: the strips it was made for)
        op.clear();
        ocol.clear();
        for l in olook.iter_mut() { l.clear(); }
        ohs.clear();
        ou.clear();
        oi.clear();
        let mut head = vec![NO; nv];
        let mut made: Vec<(u32, u32)> = Vec::with_capacity(nv);
        let cm = |v: f64| lo(65535.0, hi(0.0, jround(v * 100.0))) as u16;
        for (i, q) in f.chunks_exact(4).enumerate() {
            let sid = strip[i];
            let mut id = [NO; 4];
            for k in 0..4 {
                let v = q[k] as usize;
                if q[k] == NO { continue; }
                let mut e = head[v];
                while e != NO && made[e as usize].0 != sid { e = made[e as usize].1; }
                if e == NO {
                    e = made.len() as u32;
                    made.push((sid, head[v]));
                    head[v] = e;
                    op.extend_from_slice(&p[3 * v..3 * v + 3]);
                    ocol.extend_from_slice(&col[3 * v..3 * v + 3]);
                    for (o, l) in olook.iter_mut().zip(&*look) { o.extend_from_slice(&l[4 * v..4 * v + 4]); }
                    ohs.extend_from_slice(&[cm(t[2 * v] as f64), cm(t[2 * v + 1] as f64 - p[3 * v + 1] as f64)]);
                    let c = cu[4 * i + k];
                    ou.extend_from_slice(if c != NO { &uw[c as usize] } else { &[0.0; 2] });
                }
                id[k] = e;
            }
            oi.extend_from_slice(&[id[0], id[1], id[2]]);
            if id[3] != NO { oi.extend_from_slice(&[id[0], id[2], id[3]]); }
        }
        *span = [
            op.as_ptr() as u32, op.len() as u32, ocol.as_ptr() as u32, ocol.len() as u32, olook[0].as_ptr() as u32, olook[0].len() as u32, olook[1].as_ptr() as u32, olook[1].len() as u32,
            olook[2].as_ptr() as u32, olook[2].len() as u32, ohs.as_ptr() as u32, ohs.len() as u32, ou.as_ptr() as u32, ou.len() as u32, oi.as_ptr() as u32, oi.len() as u32,
        ];
        span.as_ptr()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_wall_runs_on_and_a_corner_does_not() {
        // two upright quads in a line, and one round a right corner: the first two share their vertices and metres
        let mut k = ConcKernel::new();
        k.room(8, 3);
        for (v, (x, z)) in [(0.0, 0.0), (2.0, 0.0), (4.0, 0.0), (4.0, 3.0)].into_iter().enumerate() {
            for up in 0..2 { let i = 2 * v + up; k.p[3 * i..3 * i + 3].copy_from_slice(&[x, up as f32, z]); k.hg[2 * i] = up as f32; k.hg[2 * i + 1] = up as f32; }
        }
        k.f.copy_from_slice(&[0, 2, 3, 1, 2, 4, 5, 3, 4, 6, 7, 5]);
        k.finish(0.0, 0.0, 0.0);
        assert_eq!((k.op.len() / 3, k.oi.len()), (10, 18));
        let u: Vec<f32> = k.ou.chunks_exact(2).map(|c| c[0]).collect();
        assert_eq!((u[1] - u[0]).abs(), 2.0);
        assert_eq!((u[4] - u[0]).abs(), 4.0);
        // (the foot's face top a metre over it, the top's none)
        assert_eq!(&k.ohs[..4], &[0, 100, 0, 100]);
    }
}
