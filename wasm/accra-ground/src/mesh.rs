//! What a call adds to a mesh (src/gen/roads.ts Solid and Decals, which keep the mesh itself and take each batch in order).
//! Here and not with the roads' kernels (wasm/accra-gen/src/roads) because the decks are built in both modules.

#[derive(Default)]
pub struct Batch {
    /// the batch's first vertex in the mesh
    pub base: u32,
    pub nv: u32,
    pub p: Vec<f32>,
    pub layer: Vec<u8>,
    pub col: Vec<u8>,
    /// road coordinates, four a vertex: empty until the first vertex that has them (its batch's earlier ones zeros)
    pub road: Vec<f32>,
    pub idx: Vec<u32>,
    /// least and greatest x, up, -y
    pub bb: [f64; 6],
    /// the height its vertices are over (a placed structure's root; 0 for a chunk's)
    pub z0: f64,
}

impl Batch {
    pub fn begin(&mut self, base: u32) {
        self.base = base;
        self.nv = 0;
        self.p.clear();
        self.layer.clear();
        self.col.clear();
        self.road.clear();
        self.idx.clear();
        self.bb = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    }
    #[inline]
    fn put(&mut self, x: f64, y: f64, h: f64, layer: u8, col: [u8; 3]) -> u32 {
        let q = [x, h - self.z0, -y];
        self.p.extend_from_slice(&[q[0] as f32, q[1] as f32, q[2] as f32]);
        self.layer.push(layer);
        self.col.extend_from_slice(&col);
        for k in 0..3 {
            if q[k] < self.bb[k] { self.bb[k] = q[k]; }
            if q[k] > self.bb[k + 3] { self.bb[k + 3] = q[k]; }
        }
        self.nv += 1;
        self.base + self.nv - 1
    }
    /// a vertex: map x, y, height
    #[inline]
    pub fn v(&mut self, x: f64, y: f64, h: f64, layer: u8, col: [u8; 3]) -> u32 {
        if !self.road.is_empty() { self.road.extend_from_slice(&[0.0; 4]); }
        self.put(x, y, h, layer, col)
    }
    /// a vertex with road coordinates
    #[inline]
    pub fn vr(&mut self, x: f64, y: f64, h: f64, layer: u8, col: [u8; 3], r: [f64; 4]) -> u32 {
        if self.road.is_empty() { self.road.resize(4 * self.nv as usize, 0.0); }
        self.road.extend_from_slice(&[r[0] as f32, r[1] as f32, r[2] as f32, r[3] as f32]);
        self.put(x, y, h, layer, col)
    }
    #[inline]
    pub fn tri(&mut self, a: u32, b: u32, c: u32) { self.idx.extend_from_slice(&[a, b, c]); }
    #[inline]
    pub fn quad(&mut self, a: u32, b: u32, c: u32, d: u32) { self.idx.extend_from_slice(&[a, b, c, a, c, d]); }
}

#[derive(Default)]
pub struct Decal {
    pub base: u32,
    pub nv: u32,
    pub p: Vec<f32>,
    /// u: metres along, w: across (-1..1, or 0..1 for blobs and dust)
    pub uv: Vec<f32>,
    /// kind, fade, seed, size
    pub prm: Vec<u8>,
    pub idx: Vec<u32>,
    pub bb: [f64; 6],
    pub z0: f64,
    /// where something lies over the road near the chunk (a railway crossing's table: `on_tables`) each vertex is kept as
    /// it was before it became floats: map x, y, height
    pub keep: bool,
    pub at: Vec<f64>,
}

impl Decal {
    pub fn begin(&mut self, base: u32, keep: bool) {
        self.base = base;
        self.nv = 0;
        self.keep = keep;
        self.p.clear();
        self.uv.clear();
        self.prm.clear();
        self.idx.clear();
        self.at.clear();
        self.bb = [f64::INFINITY, f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
    }
    #[inline]
    pub fn v(&mut self, x: f64, y: f64, h: f64, u: f64, w: f64, prm: [u8; 4]) -> u32 {
        let q = [x, h - self.z0, -y];
        self.p.extend_from_slice(&[q[0] as f32, q[1] as f32, q[2] as f32]);
        self.uv.extend_from_slice(&[u as f32, w as f32]);
        self.prm.extend_from_slice(&prm);
        if self.keep { self.at.extend_from_slice(&[x, y, h]); }
        for k in 0..3 {
            if q[k] < self.bb[k] { self.bb[k] = q[k]; }
            if q[k] > self.bb[k + 3] { self.bb[k + 3] = q[k]; }
        }
        self.nv += 1;
        self.base + self.nv - 1
    }
    /// whether a-b-c faces up, from the corners as they are stored (all three this batch's)
    fn up(&self, a: u32, b: u32, c: u32) -> bool {
        let q = |i: u32| { let i = 3 * (i - self.base) as usize; (self.p[i] as f64, self.p[i + 2] as f64) };
        let ((ax, az), (bx, bz), (cx, cz)) = (q(a), q(b), q(c));
        (bz - az) * (cx - ax) - (bx - ax) * (cz - az) >= 0.0
    }
    /// Every vertex kept raised by the railway crossings' tables it lies on: one within 0.3 m of the road's ground there goes
    /// up by the table's height, so the marks follow its panel and ramps instead of showing through them (a patch of earth
    /// over the new line's table on Aflao Road, 10 Dec) or hiding under them
    pub fn on_tables(&mut self, x: &crate::crossings::Field, ground: impl Fn(f64, f64) -> f64) {
        if !x.near(&[self.bb[0], -self.bb[5], self.bb[3], -self.bb[2]]) { return; }
        (self.bb[1], self.bb[4]) = (f64::INFINITY, f64::NEG_INFINITY);
        for (q, p) in self.at.chunks_exact(3).zip(self.p.chunks_exact_mut(3)) {
            let mut h = q[2];
            let l = x.lift_at(q[0], q[1]);
            if l > 0.0 && h - ground(q[0], q[1]) < 0.3 { h += l; }
            p[1] = h as f32;
            if h < self.bb[1] { self.bb[1] = h; }
            if h > self.bb[4] { self.bb[4] = h; }
        }
    }
    /// a triangle, and a quad, wound to face up whatever order the corners came in
    pub fn tri_up(&mut self, a: u32, b: u32, c: u32) { let t = if self.up(a, b, c) { [a, b, c] } else { [a, c, b] }; self.idx.extend_from_slice(&t); }
    pub fn quad_up(&mut self, a: u32, b: u32, c: u32, d: u32) {
        let t = if self.up(a, b, c) { [a, b, c, a, c, d] } else { [a, c, b, a, d, c] };
        self.idx.extend_from_slice(&t);
    }
}
