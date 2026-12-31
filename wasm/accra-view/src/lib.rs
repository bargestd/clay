//! The one test of what the picture may show, for every kernel that chooses its lists itself, and the lists (docs/core/README.md parts 2 and 5). It stood word for word in eight of them. A plain
//! crate, compiled into each: src/render/viewCull.ts packs the 33 floats, src/core/scene/copies.ts reads the lists.

/// the picture as viewCull.ts packs it: margin, the eye, the shadow's way along the ground a metre of height, sun, how near is always kept, how far a shadow is followed, six planes
pub const VIEW: usize = 33;

#[derive(Clone, Copy, Default)]
pub struct View {
    pub on: bool,
    /// how much wider than the camera's it is on every side (radians)
    pub margin: f32,
    pub c: [f32; 3],
    sx: f32,
    sz: f32,
    pub sun: bool,
    near_keep: f32,
    shadow_max: f32,
    pub pl: [f32; 24],
}

/// in no picture
pub const OUT: u8 = 0;
/// only its shadow may be
pub const CASTS: u8 = 1;
/// it may be in the picture
pub const SEEN: u8 = 2;

impl View {
    pub fn of(v: &[f32]) -> View {
        let mut pl = [0.0; 24];
        pl.copy_from_slice(&v[9..VIEW]);
        View { on: v[0] > 0.0, margin: v[0].to_radians(), c: [v[1], v[2], v[3]], sx: v[4], sz: v[5], sun: v[6] > 0.5, near_keep: v[7], shadow_max: v[8], pl }
    }
    /// a ball in the widened picture
    #[inline]
    pub fn sees(&self, x: f32, y: f32, z: f32, r: f32) -> bool { !self.on || self.pl.chunks_exact(4).all(|p| p[0] * x + p[1] * y + p[2] * z + p[3] >= -r) }
    /// what of a ball that throws its shadow from `h` m over the ground (0: it throws none) may be in the picture: SEEN, CASTS or OUT
    #[inline]
    pub fn how(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> u8 {
        if !self.on { return SEEN; }
        let (dx, dy, dz, n) = (x - self.c[0], y - self.c[1], z - self.c[2], self.near_keep + r);
        if dx * dx + dy * dy + dz * dz < n * n || self.sees(x, y, z, r) { return SEEN; }
        if h <= 0.0 || !self.sun { return OUT; }
        let (mut ox, mut oz) = (self.sx * h, self.sz * h);
        let len = ox.hypot(oz);
        if len > self.shadow_max { ox *= self.shadow_max / len; oz *= self.shadow_max / len; }
        self.sees(x + ox / 2.0, y - h / 2.0, z + oz / 2.0, r + len.min(self.shadow_max) / 2.0 + h / 2.0) as u8
    }
    #[inline]
    pub fn keeps(&self, x: f32, y: f32, z: f32, r: f32, h: f32) -> bool { self.how(x, y, z, r, h) != OUT }
    /// a ball at `p` from the eye (three's axes) in the picture the eye has from where it is now: past the four sides alone, which meet in it, so they go with it. (`sees` has them where the
    /// picture was last chosen, and `keeps` lets by all that is near)
    pub fn ahead(&self, p: [f32; 3], r: f32) -> bool { !self.on || self.pl[..16].chunks_exact(4).all(|q| q[0] * p[0] + q[1] * p[1] + q[2] * p[2] >= -r) }
    /// how large things are seen in it, beside a picture 50 degrees high
    pub fn size(&self) -> f32 {
        if !self.on { return 1.0; }
        // (between its lower and its upper side, less the margin)
        let half = (-(0..3).map(|k| self.pl[8 + k] * self.pl[12 + k]).sum::<f32>()).clamp(-1.0, 1.0).acos() * 0.5 - self.margin;
        (0.466_31 / half.max(0.1).tan()).clamp(0.5, 3.0)
    }
}

/// the copies of one mesh: those the picture may show, then those that only cast
#[derive(Default, Clone)]
pub struct List {
    pub mats: Vec<f32>,
    pub own: Vec<f32>,
    mats2: Vec<f32>,
    own2: Vec<f32>,
    pub seen: u32,
}

impl List {
    pub fn clear(&mut self) { for v in [&mut self.mats, &mut self.own, &mut self.mats2, &mut self.own2] { v.clear(); } self.seen = 0; }
    /// one more: its matrix, its own floats
    #[inline]
    pub fn add(&mut self, how: u8, m: &[f32], own: &[f32]) {
        if how == SEEN { self.mats.extend_from_slice(m); self.own.extend_from_slice(own); self.seen += 1; } else if how == CASTS { self.mats2.extend_from_slice(m); self.own2.extend_from_slice(own); }
    }
    /// all are in: those that only cast behind the others
    pub fn close(&mut self) { self.mats.extend_from_slice(&self.mats2); self.own.extend_from_slice(&self.own2); }
    pub fn count(&self) -> u32 { (self.mats.len() / 16) as u32 }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// looking along -z from the origin, 45 degrees to each side, the sun in the west: shadows fall east
    #[test]
    fn seen_casting_or_out() {
        let q = std::f32::consts::FRAC_1_SQRT_2;
        let mut v = vec![4.0, 0.0, 1.7, 0.0, 1.0, 0.0, 1.0, 30.0, 120.0];
        for p in [[q, 0.0, -q, 0.0], [-q, 0.0, -q, 0.0], [0.0, q, -q, 0.0], [0.0, -q, -q, 0.0], [0.0, 0.0, -1.0, 0.0], [0.0, 0.0, 1.0, 1e4]] { v.extend(p); }
        let w = View::of(&v);
        assert_eq!((w.how(0.0, 1.0, -40.0, 1.0, 2.0), w.how(-36.0, 1.0, -32.0, 1.0, 2.0), w.how(-41.5, 1.0, 38.0, 1.0, 2.0), w.how(-36.0, 1.0, -32.0, 1.0, 0.0)), (SEEN, CASTS, OUT, OUT));
        v[0] = 0.0;
        assert_eq!(View::of(&v).how(0.0, 0.0, 900.0, 1.0, 0.0), SEEN);
        let mut l = List::default();
        for (how, x) in [(CASTS, 1.0f32), (SEEN, 2.0), (OUT, 3.0), (SEEN, 4.0)] { l.add(how, &[x; 16], &[x]); }
        l.close();
        assert_eq!((l.count(), l.seen, l.own.clone()), (3, 2, vec![2.0, 4.0, 1.0]));
        l.clear(); l.close();
        assert_eq!((l.count(), l.seen), (0, 0));
    }
}
