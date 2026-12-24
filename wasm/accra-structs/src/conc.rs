//! Concrete with a look of its own, in the vertices its program reads (src/surface/material.ts): position, the part's
//! tint, the look's twelve bytes, centimetres over the ground and under the face's top, metres on the face (an upright
//! face's along it, u running along (n.z, -n.x) of its normal; a top's or soffit's its two plan metres).

/// the concrete's plain tint: 1 to the program
pub const TINT: [u8; 3] = [214, 212, 206];

#[derive(Default)]
pub struct Conc {
    pub pos: Vec<f32>,
    pub col: Vec<u8>,
    pub la: Vec<u8>,
    pub lb: Vec<u8>,
    pub lc: Vec<u8>,
    pub hgt: Vec<u16>,
    pub along: Vec<f32>,
    pub idx: Vec<u32>,
    pub lo: [f32; 3],
    pub hi: [f32; 3],
}

#[inline]
fn cm(m: f32) -> u16 {
    (m * 100.0 + 0.5).clamp(0.0, 65535.0) as u16
}

#[inline]
pub fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
#[inline]
pub fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
#[inline]
pub fn unit(a: [f32; 3]) -> Option<[f32; 3]> {
    let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt();
    if l < 1e-9 { None } else { Some([a[0] / l, a[1] / l, a[2] / l]) }
}

impl Conc {
    pub fn new() -> Self {
        Conc { lo: [f32::INFINITY; 3], hi: [f32::NEG_INFINITY; 3], ..Default::default() }
    }

    pub fn reserve(&mut self, v: usize, i: usize) {
        self.pos.reserve(v * 3);
        self.col.reserve(v * 3);
        self.la.reserve(v * 4);
        self.lb.reserve(v * 4);
        self.lc.reserve(v * 4);
        self.hgt.reserve(v * 2);
        self.along.reserve(v * 2);
        self.idx.reserve(i);
    }

    /// A flat face of three or four corners, counter-clockwise from its front (three.js axes: y up). `off` is added to
    /// the corners for the stored position only (the metres on the face stay small), `ground` and `top` are heights in
    /// the corners' own frame.
    pub fn face(&mut self, p: &[[f32; 3]], off: [f32; 3], look: &[u8], tint: [u8; 3], ground: f32, top: f32) {
        let n = if p.len() == 4 { cross(sub(p[2], p[0]), sub(p[3], p[1])) } else { cross(sub(p[1], p[0]), sub(p[2], p[0])) };
        let Some(n) = unit(n) else { return };
        let side = n[1].abs() <= 0.7;
        let h = (n[0] * n[0] + n[2] * n[2]).sqrt().max(1e-6);
        let (tx, tz) = (n[2] / h, -n[0] / h);
        let v0 = (self.pos.len() / 3) as u32;
        for c in p {
            for k in 0..3 {
                let q = c[k] + off[k];
                self.pos.push(q);
                self.lo[k] = self.lo[k].min(q);
                self.hi[k] = self.hi[k].max(q);
            }
            self.col.extend_from_slice(&tint);
            self.la.extend_from_slice(&look[0..4]);
            self.lb.extend_from_slice(&look[4..8]);
            self.lc.extend_from_slice(&look[8..12]);
            self.hgt.push(cm(c[1] - ground));
            self.hgt.push(if n[1] > 0.7 { 0 } else { cm(top - c[1]) });
            if side {
                self.along.push(c[0] * tx + c[2] * tz);
                self.along.push(0.0);
            } else {
                self.along.push(c[0]);
                self.along.push(-c[2]);
            }
        }
        self.idx.extend_from_slice(&[v0, v0 + 1, v0 + 2]);
        if p.len() == 4 {
            self.idx.extend_from_slice(&[v0, v0 + 2, v0 + 3]);
        }
    }
}
