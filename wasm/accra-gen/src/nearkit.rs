//! The fittings of a hand-built model, packed a bar at a time (22 Dec 2026). A beach's near parts (near_* in Blender: the
//! bars' counters, shelves, rails, lamps, pots and signs) were 17 MB of its model, all of it fetched and on the GPU
//! however far off the bar. Here they are a file a bar (public/data/v1/landmarks/near/, written by examples/nearpack.rs
//! through tools/hero/nearpack.mjs), fetched when somebody comes near (src/render/nearKits.ts), and read by one call into
//! one mesh: the bar's own fittings and every repeated part that stands at it (a pot, a rail's bar), each set in its
//! place, 24 bytes a vertex, one draw.
//!
//! What a file keeps: positions as whole steps of a grid (0.05 to 0.8 mm, by the bar's size), normals as three bytes
//! pointing as near as three bytes can, texture coordinates as half floats round zero (the scans repeat, so a whole
//! number taken off changes nothing), a look a run of vertices, a repeated part once with where its copies stand. Each
//! is written as the change from the one before, its low and high bytes apart, which gzip then packs well.
//!
//! What the shader did for a repeated part with one of the bars' scans on it (a place of its own along the grain and a
//! little lighter or darker than the next: src/render/heroMaterial.ts INSTANCED_WORLD) is done here, once, so the mesh
//! is drawn by the same program as a part there is one of.
//!
//! Pieces that show from afar (a sign, a rail) come first and the small ones after them, so a bar farther off can be
//! drawn with the first alone (`far`).

use wasm_bindgen::prelude::*;

const MAGIC: u32 = u32::from_le_bytes(*b"NKT1");
const LOOK: usize = 9;
#[cfg(not(target_arch = "wasm32"))]
const HEAD: usize = 44;
#[cfg(not(target_arch = "wasm32"))]
const SHAPE: usize = 36;
/// a copy's place is kept in twentieths of a millimetre from the bar's middle
const PLACE: f64 = 0.000_05;
/// ... its turn and its size in this many steps to one (a long board turned a little is out at its far end by as little)
const FINE: f64 = 2_000_000.0;

/// a look's flag: one of the bars' scans, which a repeated part has at a place of its own, in a shade of its own
pub const SCAN: u8 = 1;
/// a look's flag: its texture coordinates count (the others' are worked out where they stand)
pub const TEX: u8 = 2;
/// a look's flag: a stick's (a joist, a rafter, a rail), one length of it drawn out to each copy's own. Its scan runs on up
/// its own axis (y) by the copy's length, never stretched with it
pub const LONG: u8 = 4;

/// a surface's look: heroMaterial.ts' aCol and aPbr, and the flags above
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Look {
    pub col: [u8; 4],
    pub pbr: [u8; 4],
    pub flags: u8,
}

/// where a copy of a repeated part stands: three.js' position, quaternion and scale
#[derive(Clone, Copy, Debug)]
pub struct Trs {
    pub t: [f64; 3],
    pub q: [f64; 4],
    pub s: [f64; 3],
}

impl Trs {
    /// Matrix4.compose: the three columns, then the place
    pub fn matrix(&self) -> [[f64; 3]; 4] {
        let [x, y, z, w] = self.q;
        let (x2, y2, z2) = (x + x, y + y, z + z);
        let (xx, xy, xz, yy, yz, zz) = (x * x2, x * y2, x * z2, y * y2, y * z2, z * z2);
        let (wx, wy, wz) = (w * x2, w * y2, w * z2);
        let [sx, sy, sz] = self.s;
        [
            [(1.0 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx],
            [(xy - wz) * sy, (1.0 - (xx + zz)) * sy, (yz + wx) * sy],
            [(xz + wy) * sz, (yz - wx) * sz, (1.0 - (xx + yy)) * sz],
            self.t,
        ]
    }
}

/// a part's share of its copy's own look (src/render/heroMaterial.ts INSTANCED_WORLD): how far along the grain, how light
fn own_place(t: [f64; 3]) -> (f64, f64) {
    let d = t[0] * 1.7183 + t[1] * 0.8191 + t[2] * 2.6651;
    let r = d - d.floor();
    let k = r * 7.31;
    (r, 0.86 + 0.2 * (k - k.floor()))
}

/// the half float nearest `v` (to the even one of two as near)
pub fn half(v: f32) -> u16 {
    let b = v.to_bits();
    let (s, a) = (((b >> 16) & 0x8000) as u16, b & 0x7fff_ffff);
    if a >= 0x477f_f000 {
        return s | 0x7bff;
    }
    // (under 2^-14 it counts in whole 2^-24ths)
    if a < 0x3880_0000 {
        return s | (f32::from_bits(a) * 16_777_216.0).round_ties_even() as u16;
    }
    let r = a - 0x3800_0000;
    let (h, rest) = ((r >> 13) as u16, r & 0x1fff);
    s | (h + (rest > 0x1000 || (rest == 0x1000 && h & 1 == 1)) as u16)
}

pub fn unhalf(h: u16) -> f32 {
    let (s, a) = (((h & 0x8000) as u32) << 16, (h & 0x7fff) as u32);
    let v = if a < 0x400 { a as f32 / 16_777_216.0 } else { f32::from_bits((a << 13) + 0x3800_0000) };
    f32::from_bits(v.to_bits() | s)
}

/// a half float's bits as a whole number that grows as the half does (so the change from one to the next is small)
#[cfg(not(target_arch = "wasm32"))]
fn rank(h: u16) -> i16 {
    if h & 0x8000 != 0 { -((h & 0x7fff) as i16) } else { h as i16 }
}

fn unrank(r: i16) -> u16 {
    if r < 0 { 0x8000 | r.unsigned_abs() } else { r as u16 }
}

/// a direction as three signed bytes, its longest side at the full 127
#[inline]
fn bytes3(n: [f64; 3]) -> [i8; 3] {
    let m = n[0].abs().max(n[1].abs()).max(n[2].abs());
    if !(m > 0.0) {
        return [0, 127, 0];
    }
    let f = 127.0 / m;
    [(n[0] * f).round() as i8, (n[1] * f).round() as i8, (n[2] * f).round() as i8]
}

struct Read<'a> {
    b: &'a [u8],
    at: usize,
}

impl<'a> Read<'a> {
    fn take(&mut self, n: usize) -> Option<&'a [u8]> {
        let s = self.b.get(self.at..self.at.checked_add(n)?)?;
        self.at += n;
        Some(s)
    }
    fn u16(&mut self) -> Option<usize> { self.take(2).map(|b| u16::from_le_bytes([b[0], b[1]]) as usize) }
    fn u32(&mut self) -> Option<usize> { self.take(4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]) as usize) }
    fn f32(&mut self) -> Option<f64> { self.take(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]) as f64) }

    /// `n` numbers, each the change from the one before, low bytes then high bytes
    fn changes16(&mut self, n: usize, mut to: impl FnMut(usize, i16)) -> Option<()> {
        let (lo, hi) = (self.take(n)?, self.take(n)?);
        let mut p = 0u16;
        for i in 0..n {
            let z = lo[i] as u16 | (hi[i] as u16) << 8;
            p = p.wrapping_add((z >> 1) ^ (z & 1).wrapping_neg());
            to(i, p as i16);
        }
        Some(())
    }

    /// the same with three bytes a number
    fn changes24(&mut self, n: usize, mut to: impl FnMut(usize, i32)) -> Option<()> {
        let (lo, mi, hi) = (self.take(n)?, self.take(n)?, self.take(n)?);
        let mut p = 0u32;
        for i in 0..n {
            let z = lo[i] as u32 | (mi[i] as u32) << 8 | (hi[i] as u32) << 16;
            p = p.wrapping_add((z >> 1) ^ (z & 1).wrapping_neg());
            to(i, p as i32);
        }
        Some(())
    }
}

struct Shape {
    verts: usize,
    idx: usize,
    copies: usize,
    far: usize,
    runs: usize,
    step: f64,
    at: [f64; 3],
}

/// A bar's fittings as one mesh for the GPU: positions as four 16-bit whole numbers (the fourth unused), normals as four
/// signed bytes, texture coordinates as two half floats, aCol and aPbr. A position times `step` is metres from
/// (`x`, the model's ground, `z`), the bar's middle in the model's own frame.
///
/// aPbr's third byte is free: no hand-built model says how shaded a corner is (`_o`), so it is 255 in all of them. It is
/// kept for the light of the bar's own lamps on the vertex at night, the wrong way round (255 none), so that a mesh
/// nothing was worked out for looks as it did. The lists stay here until the page's side has copied them: a pass over
/// `pos`, `nrm` and `pbr` after `read` needs no second reading.
#[wasm_bindgen]
pub struct NearKit {
    pos: Vec<i16>,
    nrm: Vec<i8>,
    uv: Vec<u16>,
    col: Vec<u8>,
    pbr: Vec<u8>,
    idx16: Vec<u16>,
    idx32: Vec<u32>,
    far: u32,
    x: f64,
    z: f64,
    step: f64,
}

#[wasm_bindgen]
impl NearKit {
    /// a bar's file (unzipped) read and set out; nothing where it is not one
    pub fn read(file: &[u8]) -> Option<NearKit> {
        let mut r = Read { b: file, at: 0 };
        if r.u32()? as u32 != MAGIC {
            return None;
        }
        let (x, z, step) = (r.f32()?, r.f32()?, r.f32()?);
        let (nl, ns, nv, ni) = (r.u16()?, r.u16()?, r.u32()?, r.u32()?);
        let (ov, oi, nc, wide) = (r.u32()?, r.u32()?, r.u32()?, r.u32()?);
        let mut looks = Vec::with_capacity(nl);
        for _ in 0..nl {
            let b = r.take(LOOK)?;
            looks.push(Look { col: [b[0], b[1], b[2], b[3]], pbr: [b[4], b[5], b[6], b[7]], flags: b[8] });
        }
        let mut shapes = Vec::with_capacity(ns);
        for _ in 0..ns {
            shapes.push(Shape { verts: r.u32()?, idx: r.u32()?, copies: r.u32()?, far: r.u32()?, runs: r.u32()?, step: r.f32()?, at: [r.f32()?, r.f32()?, r.f32()?] });
        }
        let mut runs = Vec::new();
        for _ in 0..shapes.iter().map(|s| s.runs).sum::<usize>() {
            let (n, l) = (r.u32()?, r.u32()?);
            runs.push((n, *looks.get(l)?));
        }
        // the shapes' own vertices and triangles
        let (mut p, mut n, mut t) = (vec![[0i16; 3]; nv], vec![[0i8; 3]; nv], vec![[0u16; 2]; nv]);
        for k in 0..3 {
            r.changes16(nv, |i, v| p[i][k] = v)?;
        }
        for k in 0..3 {
            let mut q = 0u8;
            for (i, d) in r.take(nv)?.iter().enumerate() {
                q = q.wrapping_add(*d);
                n[i][k] = q as i8;
            }
        }
        for k in 0..2 {
            r.changes16(nv, |i, v| t[i][k] = unrank(v))?;
        }
        let mut idx = vec![0u32; ni];
        {
            // (how far back from the newest vertex: nought is the next new one)
            let (lo, hi) = (r.take(ni)?, r.take(ni)?);
            let top = if wide & 1 != 0 { r.take(ni)? } else { &[][..] };
            let mut at = 0;
            for s in &shapes {
                let mut new = 0u32;
                for i in at..at + s.idx {
                    let c = *lo.get(i)? as u32 | (*hi.get(i)? as u32) << 8 | (top.get(i).copied().unwrap_or(0) as u32) << 16;
                    let v = new.wrapping_sub(c);
                    if v >= s.verts as u32 {
                        return None;
                    }
                    new += (c == 0) as u32;
                    idx[i] = v;
                }
                at += s.idx;
            }
        }
        // where the copies stand
        let mut trs = vec![Trs { t: [0.0; 3], q: [0.0; 4], s: [0.0; 3] }; nc];
        for k in 0..3 {
            r.changes24(nc, |i, v| trs[i].t[k] = v as f64 * PLACE + [x, 0.0, z][k])?;
        }
        for k in 0..4 {
            r.changes24(nc, |i, v| trs[i].q[k] = v as f64)?;
        }
        for k in 0..3 {
            r.changes24(nc, |i, v| trs[i].s[k] = v as f64 / FINE)?;
        }
        let mut a = 0;
        for s in &shapes {
            let big = r.f32()?;
            for c in trs.get_mut(a..a + s.copies)? {
                let l = c.q.iter().map(|v| v * v).sum::<f64>().sqrt();
                for v in &mut c.q {
                    *v /= l;
                }
                for v in &mut c.s {
                    *v *= big;
                }
            }
            a += s.copies;
        }

        // the whole bar in one: what shows from afar, then the rest
        let mut o = NearKit {
            pos: Vec::with_capacity(ov * 4), nrm: Vec::with_capacity(ov * 4), uv: Vec::with_capacity(ov * 2), col: Vec::with_capacity(ov * 4), pbr: Vec::with_capacity(ov * 4),
            idx16: Vec::new(), idx32: Vec::with_capacity(oi), far: 0, x, z, step,
        };
        for far in [true, false] {
            let (mut v0, mut i0, mut c0, mut r0) = (0, 0, 0, 0);
            for s in &shapes {
                let (sp, sn, st) = (p.get(v0..v0 + s.verts)?, n.get(v0..v0 + s.verts)?, t.get(v0..v0 + s.verts)?);
                let (si, sr) = (&idx[i0..i0 + s.idx], &runs[r0..r0 + s.runs]);
                if s.copies == 0 {
                    if (s.far > 0) == far {
                        o.stand(sp, sn, st, si, sr);
                    }
                } else {
                    let list = if far { &trs[c0..c0 + s.far.min(s.copies)] } else { &trs[c0 + s.far.min(s.copies)..c0 + s.copies] };
                    for c in list {
                        o.copy(s, c, sp, sn, st, si, sr);
                    }
                }
                v0 += s.verts;
                i0 += s.idx;
                c0 += s.copies;
                r0 += s.runs;
            }
            if far {
                o.far = o.idx32.len() as u32;
            }
        }
        // (65,535 is no vertex's number: WebGL2 starts a new strip at it)
        if o.pos.len() / 4 <= 65535 {
            o.idx16 = o.idx32.iter().map(|i| *i as u16).collect();
            o.idx32 = Vec::new();
        }
        Some(o)
    }

    pub fn verts(&self) -> u32 { (self.pos.len() / 4) as u32 }
    pub fn indices(&self) -> u32 { (self.idx16.len() + self.idx32.len()) as u32 }
    /// how many of the indices are what shows from afar: the first
    pub fn far(&self) -> u32 { self.far }
    /// two bytes an index, or four
    pub fn short(&self) -> bool { !self.idx16.is_empty() }
    pub fn x(&self) -> f64 { self.x }
    pub fn z(&self) -> f64 { self.z }
    pub fn step(&self) -> f64 { self.step }
    pub fn pos_ptr(&self) -> *const i16 { self.pos.as_ptr() }
    pub fn nrm_ptr(&self) -> *const i8 { self.nrm.as_ptr() }
    pub fn uv_ptr(&self) -> *const u16 { self.uv.as_ptr() }
    pub fn col_ptr(&self) -> *const u8 { self.col.as_ptr() }
    pub fn pbr_ptr(&self) -> *const u8 { self.pbr.as_ptr() }
    pub fn idx_ptr(&self) -> *const u8 { if self.short() { self.idx16.as_ptr() as *const u8 } else { self.idx32.as_ptr() as *const u8 } }
}

impl NearKit {
    /// a part there is one of: on the bar's own grid already
    fn stand(&mut self, p: &[[i16; 3]], n: &[[i8; 3]], t: &[[u16; 2]], idx: &[u32], runs: &[(usize, Look)]) {
        let b = (self.pos.len() / 4) as u32;
        for v in p {
            self.pos.extend_from_slice(&[v[0], v[1], v[2], 0]);
        }
        for v in n {
            self.nrm.extend_from_slice(&[v[0], v[1], v[2], 0]);
        }
        for v in t {
            self.uv.extend_from_slice(v);
        }
        for (k, l) in runs {
            for _ in 0..*k {
                self.col.extend_from_slice(&l.col);
                self.pbr.extend_from_slice(&l.pbr);
            }
        }
        self.idx32.extend(idx.iter().map(|i| b + i));
    }

    /// a copy of a repeated part, set where it stands
    #[allow(clippy::too_many_arguments)]
    fn copy(&mut self, s: &Shape, c: &Trs, p: &[[i16; 3]], n: &[[i8; 3]], t: &[[u16; 2]], idx: &[u32], runs: &[(usize, Look)]) {
        let b = (self.pos.len() / 4) as u32;
        let m = c.matrix();
        let k = 1.0 / self.step;
        // (in steps from the start: the columns, and where the shape's own middle comes to)
        let col = |j: usize| [m[j][0] * s.step * k, m[j][1] * s.step * k, m[j][2] * s.step * k];
        let (a0, a1, a2) = (col(0), col(1), col(2));
        let mut o = [0.0; 3];
        for (i, v) in o.iter_mut().enumerate() {
            *v = (m[0][i] * s.at[0] + m[1][i] * s.at[1] + m[2][i] * s.at[2] + m[3][i] - [self.x, 0.0, self.z][i]) * k;
        }
        let q = |v: f64| v.round().max(-32767.0).min(32767.0) as i16;
        for v in p {
            let (x, y, z) = (v[0] as f64, v[1] as f64, v[2] as f64);
            self.pos.extend_from_slice(&[q(a0[0] * x + a1[0] * y + a2[0] * z + o[0]), q(a0[1] * x + a1[1] * y + a2[1] * z + o[1]), q(a0[2] * x + a1[2] * y + a2[2] * z + o[2]), 0]);
        }
        // (a normal turns the other way about under a stretch: over the scale twice, for the columns have it once)
        let f = [1.0 / (c.s[0] * c.s[0]), 1.0 / (c.s[1] * c.s[1]), 1.0 / (c.s[2] * c.s[2])];
        let (mut was, mut is) = ([0i8; 3], [0i8, 127, 0]);
        for v in n {
            // (a flat face's are all one)
            if *v != was {
                let (x, y, z) = (v[0] as f64 * f[0], v[1] as f64 * f[1], v[2] as f64 * f[2]);
                is = bytes3([m[0][0] * x + m[1][0] * y + m[2][0] * z, m[0][1] * x + m[1][1] * y + m[2][1] * z, m[0][2] * x + m[1][2] * y + m[2][2] * z]);
                was = *v;
            }
            self.nrm.extend_from_slice(&[is[0], is[1], is[2], 0]);
        }
        let (r, k) = own_place(c.t);
        let along = (r - r.round()) as f32;
        let mut at = 0;
        for (n, l) in runs {
            let scan = l.flags & SCAN != 0;
            let run = if l.flags & LONG != 0 { c.s[1] as f32 } else { 1.0 };
            for v in &t[at..at + n] {
                self.uv.extend_from_slice(&[v[0], if scan { half(unhalf(v[1]) * run + along) } else { v[1] }]);
            }
            at += n;
            let shade = |v: u8| if scan { (v as f64 * k).round().min(255.0) as u8 } else { v };
            let col = [shade(l.col[0]), shade(l.col[1]), shade(l.col[2]), l.col[3]];
            for _ in 0..*n {
                self.col.extend_from_slice(&col);
                self.pbr.extend_from_slice(&l.pbr);
            }
        }
        self.idx32.extend(idx.iter().map(|i| b + i));
    }
}

/// The writer, and what checks what it wrote: for the tools only, none of it in the wasm.
#[cfg(not(target_arch = "wasm32"))]
pub mod write {
    use super::*;

    /// a part as the model has it: own axes for a repeated one, the model's frame for one there is one of
    #[derive(Clone, Default)]
    pub struct Part {
        pub pos: Vec<[f32; 3]>,
        pub nrm: Vec<[f32; 3]>,
        /// (u, 1 - v), as the loader has them (src/gen/landmark.ts)
        pub uv: Vec<[f32; 2]>,
        /// how many vertices in turn, and their look
        pub runs: Vec<(usize, usize)>,
        pub idx: Vec<u32>,
        /// where its copies stand, those that show from afar first; none: it stands as it is
        pub copies: Vec<Trs>,
        /// how many of the copies show from afar (a part there is one of: 1 if it does)
        pub far: usize,
        /// a stick: one length of it, drawn out to each copy's (LONG)
        pub long: bool,
    }

    /// what the file cannot hold exactly, at its worst
    #[derive(Clone, Copy, Debug, Default)]
    pub struct Error {
        /// millimetres
        pub pos: f64,
        /// degrees
        pub nrm: f64,
        /// texels of a 1024 picture, at pieces up to two repeats long and at the longer ones
        pub uv: f64,
        pub uv_long: f64,
        /// of 255
        pub col: f64,
    }

    /// Orders each run's vertices as the triangles first use them, takes whole numbers off the scans' texture
    /// coordinates so each piece's lie round nought, and leaves out coordinates that do not count.
    pub fn tidy(p: &mut Part, looks: &[Look]) {
        let n = p.pos.len();
        // the pieces: vertices the triangles join
        let mut root: Vec<u32> = (0..n as u32).collect();
        fn find(r: &mut [u32], mut i: u32) -> u32 {
            while r[i as usize] != i {
                r[i as usize] = r[r[i as usize] as usize];
                i = r[i as usize];
            }
            i
        }
        for t in p.idx.chunks(3) {
            let a = find(&mut root, t[0]);
            for v in &t[1..] {
                let b = find(&mut root, *v);
                root[b as usize] = a;
            }
        }
        let mut flags = vec![0u8; n];
        let mut at = 0;
        for (k, l) in &p.runs {
            flags[at..at + k].fill(looks[*l].flags | if looks[*l].col[3] == MIRROR { 128 } else { 0 });
            at += k;
        }
        let mut lo = vec![[f32::MAX; 2]; n];
        let mut hi = vec![[f32::MIN; 2]; n];
        for i in 0..n {
            let r = find(&mut root, i as u32) as usize;
            for k in 0..2 {
                lo[r][k] = lo[r][k].min(p.uv[i][k]);
                hi[r][k] = hi[r][k].max(p.uv[i][k]);
            }
        }
        for i in 0..n {
            if flags[i] & TEX == 0 {
                p.uv[i] = [0.0; 2];
            } else if flags[i] & 128 == 0 {
                let r = find(&mut root, i as u32) as usize;
                for k in 0..2 {
                    let c = ((lo[r][k] as f64 + hi[r][k] as f64) * 0.5).round();
                    p.uv[i][k] = (p.uv[i][k] as f64 - c) as f32;
                }
            }
        }
        // the order of use, run by run (a run's triangles come together, in the runs' order)
        let mut new = vec![u32::MAX; n];
        let mut order: Vec<u32> = Vec::with_capacity(n);
        for i in &p.idx {
            if new[*i as usize] == u32::MAX {
                new[*i as usize] = order.len() as u32;
                order.push(*i);
            }
        }
        // (vertices no triangle uses go)
        let mut of = Vec::with_capacity(n);
        for (r, (k, _)) in p.runs.iter().enumerate() {
            of.extend(std::iter::repeat(r).take(*k));
        }
        let mut runs: Vec<(usize, usize)> = Vec::new();
        let mut last = usize::MAX;
        for v in &order {
            let r = of[*v as usize];
            if r != last {
                assert!(last == usize::MAX || r > last, "a run's triangles are not together");
                runs.push((0, p.runs[r].1));
                last = r;
            }
            runs.last_mut().unwrap().0 += 1;
        }
        p.runs = runs;
        for i in &mut p.idx {
            *i = new[*i as usize];
        }
        p.pos = order.iter().map(|v| p.pos[*v as usize]).collect();
        p.nrm = order.iter().map(|v| p.nrm[*v as usize]).collect();
        p.uv = order.iter().map(|v| p.uv[*v as usize]).collect();
    }

    /// the bars' mirror (src/surface/bar.ts BAR_MIRROR): its coordinates are metres, no whole number may be taken off
    const MIRROR: u8 = 92;

    fn put16(out: &mut Vec<u8>, v: impl Iterator<Item = i16> + Clone) {
        let mut p = 0u16;
        let z: Vec<u16> = v
            .map(|v| {
                let d = (v as u16).wrapping_sub(p) as i16;
                p = v as u16;
                ((d << 1) ^ (d >> 15)) as u16
            })
            .collect();
        out.extend(z.iter().map(|z| *z as u8));
        out.extend(z.iter().map(|z| (*z >> 8) as u8));
    }

    fn put24(out: &mut Vec<u8>, v: impl Iterator<Item = i32>) {
        let mut p = 0i32;
        let z: Vec<u32> = v
            .map(|v| {
                let d = v - p;
                p = v;
                assert!(d.abs() < 1 << 22, "a copy stands too far from the next");
                ((d << 1) ^ (d >> 31)) as u32
            })
            .collect();
        for s in [0, 8, 16] {
            out.extend(z.iter().map(|z| (*z >> s) as u8));
        }
    }

    /// three signed bytes whose direction is the nearest to `n` of all the lengths they may have
    fn nearest3(n: [f32; 3]) -> [i8; 3] {
        let n = n.map(|v| v as f64);
        let m = n[0].abs().max(n[1].abs()).max(n[2].abs());
        if !(m > 0.0) {
            return [0, 127, 0];
        }
        let mut best = ([0i8; 3], -2.0);
        for k in 24..=127 {
            let v = n.map(|c| (c * k as f64 / m).round());
            let c = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
            if c > best.1 + 1e-12 {
                best = (v.map(|c| c as i8), c);
            }
        }
        best.0
    }

    pub fn at(m: &[[f64; 3]; 4], p: [f32; 3]) -> [f64; 3] {
        let p = p.map(|v| v as f64);
        [0, 1, 2].map(|i| m[0][i] * p[0] + m[1][i] * p[1] + m[2][i] * p[2] + m[3][i])
    }

    /// The bar's file (before gzip). `parts` are tidy; those there is one of come first by custom, any order will do.
    pub fn file(parts: &[Part], looks: &[Look]) -> Vec<u8> {
        // the grid: the bar's middle, and steps small enough for its farthest corner
        let (mut lo, mut hi) = ([f64::MAX; 3], [f64::MIN; 3]);
        let mut grow = |v: [f64; 3]| {
            for i in 0..3 {
                lo[i] = lo[i].min(v[i]);
                hi[i] = hi[i].max(v[i]);
            }
        };
        for p in parts {
            if p.copies.is_empty() {
                p.pos.iter().for_each(|v| grow(v.map(|c| c as f64)));
            }
            for c in &p.copies {
                let m = c.matrix();
                p.pos.iter().for_each(|v| grow(at(&m, *v)));
            }
        }
        // (the middle on a whole 64th of a metre: exact in 32 bits)
        let mid = |i: usize| ((lo[i] + hi[i]) * 0.5 * 64.0).round() / 64.0;
        let (x, z) = (mid(0), mid(2));
        let far = [hi[0] - x, x - lo[0], hi[2] - z, z - lo[2], hi[1], -lo[1]].iter().fold(0.01f64, |a, b| a.max(*b));
        // (and a millimetre over, for a copy's own rounding)
        let step = (((far + 0.001) / 32767.0) as f32).next_up();
        let mut out = Vec::new();
        out.extend(MAGIC.to_le_bytes());
        for v in [x as f32, z as f32, step] {
            out.extend(v.to_le_bytes());
        }
        let step = step as f64;
        let sum = |f: &dyn Fn(&Part) -> usize| parts.iter().map(f).sum::<usize>() as u32;
        let times = |p: &Part| p.copies.len().max(1);
        let wide = parts.iter().any(|p| p.pos.len() > 65535);
        out.extend((looks.len() as u16).to_le_bytes());
        out.extend((parts.len() as u16).to_le_bytes());
        for v in [sum(&|p| p.pos.len()), sum(&|p| p.idx.len()), sum(&|p| p.pos.len() * times(p)), sum(&|p| p.idx.len() * times(p)), sum(&|p| p.copies.len()), wide as u32] {
            out.extend(v.to_le_bytes());
        }
        assert_eq!(out.len(), HEAD);
        for l in looks {
            out.extend(l.col);
            out.extend(l.pbr);
            out.push(l.flags);
        }
        // each shape's own grid
        let mut grids = Vec::new();
        for p in parts {
            let (mut g, mut c) = (step, [x, 0.0, z]);
            if !p.copies.is_empty() {
                let (mut lo, mut hi) = ([f64::MAX; 3], [f64::MIN; 3]);
                for v in &p.pos {
                    for i in 0..3 {
                        lo[i] = lo[i].min(v[i] as f64);
                        hi[i] = hi[i].max(v[i] as f64);
                    }
                }
                c = [0, 1, 2].map(|i| ((lo[i] + hi[i]) * 0.5) as f32 as f64);
                g = (([0, 1, 2].map(|i| (hi[i] - c[i]).max(c[i] - lo[i])).iter().fold(1e-6f64, |a, b| a.max(*b)) / 32767.0) as f32).next_up() as f64;
            }
            grids.push((g, c));
            for v in [p.pos.len(), p.idx.len(), p.copies.len(), p.far, p.runs.len()] {
                out.extend((v as u32).to_le_bytes());
            }
            for v in [g, c[0], c[1], c[2]] {
                out.extend((v as f32).to_le_bytes());
            }
        }
        assert_eq!(out.len(), HEAD + LOOK * looks.len() + SHAPE * parts.len());
        for p in parts {
            for (n, l) in &p.runs {
                out.extend((*n as u32).to_le_bytes());
                out.extend((*l as u32).to_le_bytes());
            }
        }
        for k in 0..3 {
            put16(&mut out, parts.iter().zip(&grids).flat_map(|(p, (g, c))| p.pos.iter().map(move |v| ((v[k] as f64 - c[k]) / g).round() as i16)));
        }
        let n: Vec<[i8; 3]> = parts.iter().flat_map(|p| p.nrm.iter().map(|n| nearest3(*n))).collect();
        for k in 0..3 {
            let mut q = 0u8;
            out.extend(n.iter().map(|v| {
                let d = (v[k] as u8).wrapping_sub(q);
                q = v[k] as u8;
                d
            }));
        }
        for k in 0..2 {
            put16(&mut out, parts.iter().flat_map(|p| p.uv.iter().map(move |v| rank(half(v[k])))));
        }
        let mut codes: Vec<u32> = Vec::new();
        for p in parts {
            let mut new = 0;
            for i in &p.idx {
                codes.push(new - i);
                new += (*i == new) as u32;
            }
        }
        for s in [0, 8, 16].iter().take(if wide { 3 } else { 2 }) {
            out.extend(codes.iter().map(|c| (c >> s) as u8));
        }
        let all: Vec<&Trs> = parts.iter().flat_map(|p| &p.copies).collect();
        for k in 0..3 {
            put24(&mut out, all.iter().map(|c| ((c.t[k] - [x, 0.0, z][k]) / PLACE).round() as i32));
        }
        for k in 0..4 {
            // (a quaternion and its opposite are one turn: the one with w up)
            put24(&mut out, all.iter().map(|c| (c.q[k] * if c.q[3] < 0.0 { -1.0 } else { 1.0 } * FINE).round() as i32));
        }
        let big: Vec<f64> = parts.iter().map(|p| p.copies.iter().flat_map(|c| c.s).fold(1e-6f64, |a, b| a.max(b.abs())) as f32).map(|v| v.next_up() as f64).collect();
        for k in 0..3 {
            put24(&mut out, parts.iter().zip(&big).flat_map(|(p, b)| p.copies.iter().map(move |c| (c.s[k] / b * FINE).round() as i32)));
        }
        for b in big {
            out.extend((b as f32).to_le_bytes());
        }
        out
    }

    /// The file read back and laid against what it was made from, corner by corner: the worst of each, or what is wrong.
    pub fn check(file: &[u8], parts: &[Part], looks: &[Look]) -> Result<Error, String> {
        let k = NearKit::read(file).ok_or("it does not read back")?;
        let mut e = Error::default();
        let idx: Vec<usize> = if k.short() { k.idx16.iter().map(|i| *i as usize).collect() } else { k.idx32.iter().map(|i| *i as usize).collect() };
        let mut n = 0;
        for far in [true, false] {
            for p in parts {
                let none = [Trs { t: [0.0; 3], q: [0.0, 0.0, 0.0, 1.0], s: [1.0; 3] }];
                let list: &[Trs] = if !p.copies.is_empty() {
                    if far { &p.copies[..p.far] } else { &p.copies[p.far..] }
                } else if (p.far > 0) == far {
                    &none
                } else {
                    &[]
                };
                let mut look = Vec::with_capacity(p.pos.len());
                for (n, l) in &p.runs {
                    look.extend(std::iter::repeat(looks[*l]).take(*n));
                }
                // (how long the piece is a vertex belongs to: read off the coordinates, which lie round nought)
                for c in list {
                    let m = c.matrix();
                    // (its own place along the grain from where the file has it: a twentieth of a millimetre off at most)
                    let mid = [k.x, 0.0, k.z];
                    let (along, shade) = own_place([0, 1, 2].map(|i| ((c.t[i] - mid[i]) / PLACE).round() * PLACE + mid[i]));
                    for i in &p.idx {
                        let (s, o) = (*i as usize, *idx.get(n).ok_or("too few indices")?);
                        n += 1;
                        let want = at(&m, p.pos[s]);
                        let got = [k.pos[o * 4] as f64 * k.step + k.x, k.pos[o * 4 + 1] as f64 * k.step, k.pos[o * 4 + 2] as f64 * k.step + k.z];
                        e.pos = e.pos.max((0..3).map(|i| (want[i] - got[i]).powi(2)).sum::<f64>().sqrt() * 1000.0);
                        let nn = p.nrm[s].map(|v| v as f64);
                        let f = [0, 1, 2].map(|i| nn[i] / (c.s[i] * c.s[i]));
                        let w = [0, 1, 2].map(|i| m[0][i] * f[0] + m[1][i] * f[1] + m[2][i] * f[2]);
                        let g = [0, 1, 2].map(|i| k.nrm[o * 4 + i] as f64);
                        let l = |v: [f64; 3]| (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
                        let cross = [w[1] * g[2] - w[2] * g[1], w[2] * g[0] - w[0] * g[2], w[0] * g[1] - w[1] * g[0]];
                        e.nrm = e.nrm.max((l(cross)).atan2(w[0] * g[0] + w[1] * g[1] + w[2] * g[2]).to_degrees());
                        let lk = look[s];
                        let own = !p.copies.is_empty() && lk.flags & SCAN != 0;
                        if lk.flags & TEX != 0 {
                            for i in 0..2 {
                                let run = if own && i == 1 && lk.flags & LONG != 0 { c.s[1] } else { 1.0 };
                                let want = p.uv[s][i] as f64 * run + if own && i == 1 { along } else { 0.0 };
                                let d = want - unhalf(k.uv[o * 2 + i]) as f64;
                                let d = if lk.col[3] == MIRROR { d } else { d - d.round() }.abs() * 1024.0;
                                if (p.uv[s][i] as f64 * run).abs() <= 1.5 { e.uv = e.uv.max(d) } else { e.uv_long = e.uv_long.max(d) }
                            }
                        }
                        for i in 0..4 {
                            let want = if own && i < 3 { (lk.col[i] as f64 * shade).min(255.0) } else { lk.col[i] as f64 };
                            e.col = e.col.max((want - k.col[o * 4 + i] as f64).abs()).max((lk.pbr[i] as f64 - k.pbr[o * 4 + i] as f64).abs());
                        }
                    }
                }
            }
            if far && n != k.far as usize {
                return Err(format!("{n} indices show from afar, {} in the file", k.far));
            }
        }
        if n != idx.len() || n != k.indices() as usize {
            return Err(format!("{n} indices, {} read", idx.len()));
        }
        if k.pos.len() != k.nrm.len() || k.pos.len() != k.uv.len() * 2 || k.pos.len() != k.col.len() || k.pos.len() != k.pbr.len() || idx.iter().any(|i| *i >= k.pos.len() / 4) {
            return Err("the vertices' lists differ in length".into());
        }
        Ok(e)
    }

    /// for the packer: what the whole file set out comes to
    pub struct Sum { pub verts: usize, pub indices: usize, pub far: usize, pub short: bool, pub x: f64, pub z: f64, pub step: f64, pub lo: [f64; 3], pub hi: [f64; 3], pub sphere: [f64; 4] }

    /// its size, its box and the sphere round it, in the model's frame
    pub fn sum(file: &[u8]) -> Sum {
        let k = NearKit::read(file).unwrap();
        let p: Vec<[f64; 3]> = k.pos.chunks(4).map(|v| [v[0] as f64 * k.step + k.x, v[1] as f64 * k.step, v[2] as f64 * k.step + k.z]).collect();
        let (mut lo, mut hi) = ([f64::MAX; 3], [f64::MIN; 3]);
        for v in &p {
            for i in 0..3 {
                lo[i] = lo[i].min(v[i]);
                hi[i] = hi[i].max(v[i]);
            }
        }
        let c = [0, 1, 2].map(|i| (lo[i] + hi[i]) * 0.5);
        let r = p.iter().map(|v| (0..3).map(|i| (v[i] - c[i]).powi(2)).sum::<f64>()).fold(0.0f64, f64::max).sqrt();
        Sum { verts: p.len(), indices: k.indices() as usize, far: k.far as usize, short: k.short(), x: k.x, z: k.z, step: k.step, lo, hi, sphere: [c[0], c[1], c[2], r] }
    }
}

#[cfg(test)]
mod tests {
    use super::write::*;
    use super::*;

    #[test]
    fn halves() {
        // every half float comes back as itself, and the nearest is the nearest
        for h in 0..=0xffffu16 {
            if h & 0x7c00 != 0x7c00 {
                assert_eq!(half(unhalf(h)), h);
                assert_eq!(unrank(rank(h)), if h == 0x8000 { 0 } else { h });
            }
        }
        let mut s = 7u32;
        for _ in 0..200_000 {
            s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let v = (s as f32 / u32::MAX as f32 - 0.5) * 16.0;
            let h = half(v);
            let d = (unhalf(h) - v).abs();
            for n in [h.wrapping_sub(1), h.wrapping_add(1)] {
                if n & 0x7c00 != 0x7c00 && (n ^ h) & 0x8000 == 0 {
                    assert!((unhalf(n) - v).abs() >= d, "{v}");
                }
            }
        }
    }

    fn box_(w: [f32; 3], look: usize) -> Part {
        let mut p = Part::default();
        for (a, s) in [(0, 1.0f32), (0, -1.0), (1, 1.0), (1, -1.0), (2, 1.0), (2, -1.0)] {
            let b = p.pos.len() as u32;
            for (u, v) in [(0.0f32, 0.0f32), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)] {
                let mut q = [0.0; 3];
                let mut n = [0.0; 3];
                q[a] = s * w[a] * 0.5;
                n[a] = s;
                q[(a + 1) % 3] = (u - 0.5) * w[(a + 1) % 3];
                q[(a + 2) % 3] = (v - 0.5) * w[(a + 2) % 3];
                p.pos.push(q);
                p.nrm.push(n);
                p.uv.push([u * 0.13 + 4.2, v * 0.9 - 7.0]);
            }
            p.idx.extend([b, b + 1, b + 2, b, b + 2, b + 3]);
        }
        p.runs = vec![(24, look)];
        p
    }

    #[test]
    fn there_and_back() {
        let looks = [
            Look { col: [188, 180, 170, 74], pbr: [140, 0, 255, 0], flags: SCAN | TEX },
            Look { col: [90, 91, 92, 6], pbr: [97, 217, 255, 76], flags: 0 },
            Look { col: [200, 190, 60, 85], pbr: [184, 0, 255, 10], flags: TEX },
            Look { col: [141, 107, 71, 73], pbr: [140, 0, 255, 0], flags: SCAN | TEX | LONG },
        ];
        let mut kit = box_([3.1, 0.2, 0.7], 0);
        for v in &mut kit.pos {
            *v = [v[0] + 41.37, v[1] + 1.05, v[2] - 17.9];
        }
        let b = box_([0.3, 0.4, 0.02], 2);
        let k = kit.pos.len() as u32;
        kit.pos.extend(b.pos.iter().map(|v| [v[0] + 40.0, v[1] + 2.0, v[2] - 17.0]));
        kit.nrm.extend(&b.nrm);
        kit.uv.extend(&b.uv);
        kit.runs.extend(&b.runs);
        kit.idx.extend(b.idx.iter().map(|i| i + k));
        kit.far = 1;
        let mut pot = box_([0.25, 0.3, 0.25], 1);
        let mut s = 3u32;
        let mut r = || {
            s = s.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            s as f64 / u32::MAX as f64
        };
        for _ in 0..300 {
            let q = [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5];
            let l = q.iter().map(|v| v * v).sum::<f64>().sqrt();
            pot.copies.push(Trs { t: [38.0 + r() * 9.0, r() * 3.0, -20.0 + r() * 8.0], q: q.map(|v| v / l), s: [0.2 + r() * 2.0, 0.2 + r() * 2.0, 0.2 + r() * 2.0] });
        }
        pot.far = 120;
        let mut cane = box_([0.05, 1.0, 0.05], 0);
        cane.copies = pot.copies.iter().take(77).copied().collect();
        // (a joist: one metre of it, drawn out to up to nine)
        let mut joist = box_([1.0, 1.0, 1.0], 3);
        for v in &mut joist.uv {
            *v = [v[0], (v[1] + 7.0) / 1.8];
        }
        joist.copies = pot.copies.iter().take(50).map(|c| Trs { s: [0.07, c.s[1] * 4.0, 0.18], ..*c }).collect();
        let mut parts = vec![kit, pot, cane, joist];
        for p in &mut parts {
            tidy(p, &looks);
        }
        let f = file(&parts, &looks);
        let e = check(&f, &parts, &looks).unwrap();
        println!("{e:?}, {} bytes", f.len());
        // (a repeated part's coordinates are rounded twice, the second time up to one repeat and a half from nought)
        assert!(e.pos < 0.6 && e.nrm < 0.5 && e.uv <= 0.76 && e.col <= 0.51, "{e:?}");
        // a file cut short or that is not one is refused, not read past its end
        for n in [0, 3, 40, HEAD, f.len() / 2, f.len() - 1] {
            assert!(NearKit::read(&f[..n]).is_none());
        }
        let k = NearKit::read(&f).unwrap();
        assert_eq!(k.indices(), (12 + 12 + 300 * 12 + 77 * 12 + 50 * 12) * 3);
        assert_eq!(k.far(), (12 + 12 + 120 * 12) * 3);
        assert!(k.short());
        // the joists' scans run on by their own lengths, not drawn out: half a metre up, 0.5 / 1.8 of the scan
        let (n, c) = (12 + 12 + 300 * 12 + 77 * 12, &parts[3].copies);
        for (j, c) in c.iter().enumerate() {
            let v: Vec<f32> = (0..36).map(|i| unhalf(k.uv[k.idx16[(n + j * 12) * 3 + i] as usize * 2 + 1])).collect();
            let span = v.iter().cloned().fold(f32::MIN, f32::max) - v.iter().cloned().fold(f32::MAX, f32::min);
            assert!((span as f64 - 0.9 / 1.8 * c.s[1]).abs() < 0.01, "{span} for {}", c.s[1]);
        }
    }
}
