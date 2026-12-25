//! The waterline near the camera as a table by arclength (src/render/gpuocean/accraCoast.ts, in TypeScript until 23 Dec
//! 2026): the zero contour of the coast field, traced both ways from the point nearest the camera and slid along as it
//! moves, which the shore ribbon is drawn along and the wash's columns follow.
use crate::js::root;

/// entries and spacing of the table: MAIN_TABLE_N and MAIN_TABLE_STEP in vendor/shaders/ocean.wgsl
pub const TABLE_N: usize = 2048;
pub const TABLE_STEP: f64 = 0.8;
const CENTRE: f64 = (TABLE_N as f64 - 1.0) / 2.0;
/// how wide the ways up the beach are taken together (entries each side, three times over: some 9 m of shore), see `soft`
const SOFT: usize = 9;
/// the table is slid when the camera's place on it is this far (m of arclength) from its centre
const SLIDE_AT: f64 = 320.0;

/// the coast field: signed distance to the waterline (m, + on land) on the texels that are stored, a stretch a row
/// (src/gen/terrainSampler.ts CoastGrid; its first channel alone)
pub struct Field {
    pub x0: f64,
    pub y1: f64,
    pub res: f64,
    pub w: f64,
    pub h: f64,
    /// a row: first stored column, end column, offset of its first texel
    pub rows: Vec<[i32; 3]>,
    pub dw: Vec<f32>,
}

impl Field {
    /// bilinear; NaN where none is stored (the field holds 60 m either side of the waterline)
    pub fn at(&self, x: f64, z: f64) -> f64 {
        let fx = (x - self.x0) / self.res - 0.5;
        let fy = (self.y1 + z) / self.res - 0.5;
        if !(fx >= 0.0 && fy >= 0.0 && fx < self.w - 1.0 && fy < self.h - 1.0) { return f64::NAN; }
        let (i, j) = (fx.floor(), fy.floor());
        let (tx, ty) = (fx - i, fy - j);
        let (i, j) = (i as i32, j as usize);
        let (r, q) = (self.rows[j], self.rows[j + 1]);
        if i < r[0] || i + 1 >= r[1] || i < q[0] || i + 1 >= q[1] { return f64::NAN; }
        let (a, b) = ((r[2] + i - r[0]) as usize, (q[2] + i - q[0]) as usize);
        let d = |k: usize| self.dw[k] as f64;
        (d(a) * (1.0 - tx) + d(a + 1) * tx) * (1.0 - ty) + (d(b) * (1.0 - tx) + d(b + 1) * tx) * ty
    }

    /// the unit gradient (up the beach)
    fn grad(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        let e = 3.0;
        let gx = self.at(x + e, z) - self.at(x - e, z);
        let gz = self.at(x, z + e) - self.at(x, z - e);
        let l = root(gx, gz);
        if !(l > 1e-6) { return None; }
        Some([gx / l, gz / l])
    }

    /// the point of the waterline nearest (x, z), if the field reaches it
    fn nearest(&self, x: f64, z: f64) -> Option<[f64; 2]> {
        let (mut px, mut pz) = (x, z);
        let mut d = self.at(px, pz);
        if d.is_nan() {
            // beyond the field's band: looked for on rings round the camera, 32 m apart
            let mut best = f64::INFINITY;
            for r in 1..=28 {
                let big = r as f64 * 32.0;
                for k in 0..8 * r {
                    let a = (k as f64 / (8 * r) as f64) * 2.0 * std::f64::consts::PI;
                    let (qx, qz) = (x + a.cos() * big, z + a.sin() * big);
                    let q = self.at(qx, qz).abs();
                    if q < best { best = q; px = qx; pz = qz; }
                }
                if best < f64::INFINITY { break; }
            }
            if best == f64::INFINITY { return None; }
            d = self.at(px, pz);
        }
        let mut it = 0;
        while it < 12 && d.abs() > 0.02 {
            let g = self.grad(px, pz)?;
            px -= g[0] * d;
            pz -= g[1] * d;
            d = self.at(px, pz);
            if d.is_nan() { return None; }
            it += 1;
        }
        Some([px, pz])
    }
}

/// what `follow` did
pub enum Moved { No, Slid(f64), Reset }

pub struct Coast {
    field: Option<Field>,
    /// the local frame the table is handed out in
    pub origin: [f64; 2],
    /// how far up the beach the tide has the still waterline from the mean one (m): what is handed out is there
    pub shift: f64,
    /// arclength of the stretch that is real coast (empty when lo > hi)
    pub range: [f64; 2],
    p: Vec<[f64; 2]>,
    n: Vec<[f32; 2]>,
    /// the ways up the beach as they are handed out
    up: Vec<[f32; 2]>,
    /// the surf's wash runs fifteen metres up the sand: along the shore's own normals, which turn by as many degrees at every small
    /// point of it, it was pressed together there into tongues with straight sides and square corners (seen from 25 m up, 23 Dec
    /// 2026). Its columns go up the beach the way the shore round them lies; the waterline itself is as it was
    pub soft: bool,
    /// first and last traced entries
    k0: i32,
    k1: i32,
    /// where `clear` was last worked out, what it was there, and what it is on its way there
    room: ([f64; 2], [f64; 2], [f64; 2]),
    /// the table as the ribbon's vertex shader reads it: P.x, P.z in the local frame, N.x, N.z
    pub texels: Vec<f32>,
    /// the texels changed since they were last sent
    pub dirty: bool,
}

#[cfg(test)]
impl Coast {
    /// another one along the same shore
    pub fn at_rest(&self) -> Coast {
        let f = self.field.as_ref().map(|f| Field { x0: f.x0, y1: f.y1, res: f.res, w: f.w, h: f.h, rows: f.rows.clone(), dw: f.dw.clone() });
        let mut c = Coast::new(f);
        c.soft = self.soft;
        c.follow(0.0, 0.0);
        c
    }
}

impl Coast {
    pub fn field(&self) -> Option<&Field> { self.field.as_ref() }
    pub fn new(field: Option<Field>) -> Self {
        let mut c = Coast { field, origin: [0.0; 2], shift: 0.0, range: [1.0, -1.0], p: vec![[0.0; 2]; TABLE_N], n: vec![[0.0; 2]; TABLE_N], up: vec![[1.0, 0.0]; TABLE_N], soft: false, k0: 1, k1: 0, room: ([f64::NAN; 2], [0.0; 2], [0.0; 2]),
            texels: vec![0.0; TABLE_N * 4], dirty: false };
        // (no coast near: a straight stretch far away, all of it cut)
        for k in 0..TABLE_N {
            c.p[k] = [4e6, (k as f64 - CENTRE) * TABLE_STEP];
            c.n[k] = [1.0, 0.0];
        }
        c.ways();
        c.write();
        c
    }

    pub fn add_texels(&mut self, data: &[f32]) {
        if let Some(f) = &mut self.field { f.dw.extend(data.chunks_exact(4).map(|t| t[0])); }
    }

    pub fn traced(&self) -> bool { self.k1 >= self.k0 }

    /// `up` from `n`: as they are, or each the mean of those round it
    pub fn ways(&mut self) {
        self.up.copy_from_slice(&self.n);
        if !self.soft { return; }
        let (mut a, last) = (self.up.clone(), TABLE_N as i64 - 1);
        for _ in 0..3 {
            let at = |k: i64| k.clamp(0, last) as usize;
            let w = SOFT as i64;
            let mut s = [0.0f64; 2];
            for k in -w..=w { for c in 0..2 { s[c] += a[at(k)][c] as f64; } }
            for k in 0..TABLE_N as i64 {
                let l = root(s[0], s[1]).max(1e-6);
                self.up[k as usize] = [(s[0] / l) as f32, (s[1] / l) as f32];
                for c in 0..2 { s[c] += a[at(k + w + 1)][c] as f64 - a[at(k - w)][c] as f64; }
            }
            a.copy_from_slice(&self.up);
        }
    }

    /// the table in the local frame (again when the origin has moved)
    pub fn write(&mut self) {
        let [ox, oz] = self.origin;
        for (t, (p, n)) in self.texels.chunks_exact_mut(4).zip(self.p.iter().zip(&self.up)) {
            t[0] = (p[0] + n[0] as f64 * self.shift - ox) as f32;
            t[1] = (p[1] + n[1] as f64 * self.shift - oz) as f32;
            t[2] = n[0];
            t[3] = n[1];
        }
        self.dirty = true;
    }

    /// carries the trace on from entry `k` by one step in direction `dir` (1 or -1); false at the end of the field
    fn step(&mut self, k: i32, dir: i32) -> bool {
        let Some(f) = &self.field else { return false };
        let (o, t) = (k as usize, (k + dir) as usize);
        let (p, n, d) = (self.p[o], [self.n[o][0] as f64, self.n[o][1] as f64], dir as f64);
        // tangent = landward normal rotated -90 degrees (gpuocean's convention: land on the (dz, -dx) side)
        let (mut px, mut pz) = (p[0] - n[1] * TABLE_STEP * d, p[1] + n[0] * TABLE_STEP * d);
        for _ in 0..2 {
            let q = f.at(px, pz);
            if q.is_nan() { return false; }
            let Some(g) = f.grad(px, pz) else { return false };
            px -= g[0] * q;
            pz -= g[1] * q;
        }
        let Some(g) = f.grad(px, pz) else { return false };
        if g[0] * n[0] + g[1] * n[1] < 0.3 { return false; } // (a cusp: the coast ends here)
        self.p[t] = [px, pz];
        self.n[t] = [g[0] as f32, g[1] as f32];
        true
    }

    fn extend(&mut self) {
        while self.k1 < TABLE_N as i32 - 1 && self.step(self.k1, 1) { self.k1 += 1; }
        while self.k0 > 0 && self.step(self.k0, -1) { self.k0 -= 1; }
        // (past the traced stretch the entries run straight on: the shader cuts them, the wash's edge columns still read them)
        for k in self.k1 as usize + 1..TABLE_N {
            let (p, n) = (self.p[k - 1], self.n[k - 1]);
            self.p[k] = [p[0] - n[1] as f64 * TABLE_STEP, p[1] + n[0] as f64 * TABLE_STEP];
            self.n[k] = n;
        }
        for k in (0..self.k0 as usize).rev() {
            let (p, n) = (self.p[k + 1], self.n[k + 1]);
            self.p[k] = [p[0] + n[1] as f64 * TABLE_STEP, p[1] - n[0] as f64 * TABLE_STEP];
            self.n[k] = n;
        }
        self.range = [(self.k0 as f64 - CENTRE) * TABLE_STEP, (self.k1 as f64 - CENTRE) * TABLE_STEP];
        self.room.0 = [f64::NAN; 2];
        self.ways();
        self.write();
    }

    /// keeps the table on the coast nearest the camera
    pub fn follow(&mut self, x: f64, z: f64) -> Moved {
        let Some(f) = &self.field else { return Moved::No };
        let Some(s) = f.nearest(x, z) else { return Moved::No }; // (inland or out at sea: the last stretch stays)
        if self.traced() {
            let (mut best, mut bd, mut k) = (self.k0, f64::INFINITY, self.k0);
            while k <= self.k1 {
                let p = self.p[k as usize];
                let d = (p[0] - s[0]) * (p[0] - s[0]) + (p[1] - s[1]) * (p[1] - s[1]);
                if d < bd { bd = d; best = k; }
                k += 4;
            }
            if bd < 30.0 * 30.0 {
                let m = crate::js::round(best as f64 - CENTRE);
                if m.abs() * TABLE_STEP < SLIDE_AT { return Moved::No; }
                // slide by m entries: what overlaps is kept as traced, the far end is traced on
                let (mi, last) = (m as i32, TABLE_N as i32 - 1);
                let (to, from) = ((-mi).max(0) as usize, mi.max(0) as usize);
                let len = TABLE_N - to.max(from);
                self.p.copy_within(from..from + len, to);
                self.n.copy_within(from..from + len, to);
                self.k0 = (self.k0 - mi).max(0);
                self.k1 = (self.k1 - mi).min(last);
                self.extend();
                return Moved::Slid(-m * TABLE_STEP);
            }
        }
        let Some(g) = f.grad(s[0], s[1]) else { return Moved::No };
        let k = CENTRE.floor() as usize;
        self.p[k] = s;
        self.n[k] = [g[0] as f32, g[1] as f32];
        self.k0 = k as i32;
        self.k1 = k as i32;
        self.extend();
        Moved::Reset
    }

    /// how far round its place at arclength `t` (`most` m at most) the shore is this stretch of it alone: for the wash, all the water by the
    /// waterline, and for the surf's own mesh all the sea within `out` m. Both are drawn along this stretch, `ALONG` m either way, and the open
    /// grid is let down round them by the field alone, whichever shore it is off (ocean.wgsl inFilm, surf.wgsl sheetOver). Round a jetty's end,
    /// where the trace stops, on the far side of a spit and across a harbour's mouth nothing was drawn, and the bed lay bare (24 Dec 2026)
    pub fn clear(&mut self, t: f64, most: f64, out: f64, dt: f64) -> [f64; 2] {
        let k = ((t / TABLE_STEP + CENTRE).round().max(0.0) as usize).min(TABLE_N - 1);
        let c = self.p[k];
        let first = self.room.0[0].is_nan() && self.room.2 == [0.0; 2];
        if !(root(c[0] - self.room.0[0], c[1] - self.room.0[1]) < 4.0) {
            self.room.0 = c;
            self.room.1 = self.reach(k, most, out);
        }
        // (nearer at once, farther at a run: the waves' own height goes by it)
        for (now, to) in self.room.2.iter_mut().zip(self.room.1) { *now = if first || to <= *now { to } else { to.min(*now + 40.0 * dt) }; }
        self.room.2
    }
    fn reach(&self, k: usize, most: f64, out: f64) -> [f64; 2] {
        const EVERY: usize = 10;
        const ALONG: f64 = 165.0;
        /// the grid ends some 7 m off the waterline inside the wash's circle (ocean.wgsl sJ0)
        const WASH: f64 = 10.0;
        let Some(f) = &self.field else { return [most; 2] };
        let (c, far) = (self.p[k], (ALONG / TABLE_STEP) as usize);
        let (a, b) = (k.saturating_sub(far).max(self.k0 as usize), (k + far).min(self.k1 as usize));
        let mut found = [most; 2];
        for ring in 1..=(most / 10.0).ceil() as usize {
            let r = ring as f64 * 10.0;
            let n = (r * 0.55).ceil() as usize;
            for q in 0..n {
                let (s, co) = (q as f64 / n as f64 * std::f64::consts::TAU).sin_cos();
                let (x, z) = (c[0] + co * r, c[1] + s * r);
                let off = -f.at(x, z);
                // (the grid is let down to some 4 m within `out`, and a column's own place is drawn to the field's: ocean.wgsl railAt)
                if !(off > 1.0 && off < out - 4.0) || (off > WASH && found[1] < most) { continue; }
                let (mut best, mut at) = (f64::INFINITY, a);
                for j in (a..=b).step_by(EVERY) {
                    let d = (self.p[j][0] - x) * (self.p[j][0] - x) + (self.p[j][1] - z) * (self.p[j][1] - z);
                    if d < best { (best, at) = (d, j); }
                }
                let (v, up) = ([x - self.p[at][0], z - self.p[at][1]], self.n[at]);
                let (over, along) = (v[0] * up[0] as f64 + v[1] * up[1] as f64, (v[1] * up[0] as f64 - v[0] * up[1] as f64).abs());
                // (on its land side; past either end; farther out than the waves' mesh goes; or by the waterline of some other shore)
                let end = at < a + EVERY || at + EVERY > b;
                if !(over > 3.0 || (end && along > 12.0) || best.sqrt() > if off < WASH { off + 12.0 } else { out + 6.0 }) { continue; }
                let room = (r - 12.0).max(0.0);
                found[1] = found[1].min(room);
                if off < WASH { found[0] = room; return found; }
            }
        }
        found
    }

    /// the waterline at arclength t: P.x, P.z in the local frame, N.x, N.z
    pub fn sample(&self, t: f64) -> [f32; 4] {
        let f = t / TABLE_STEP + CENTRE;
        let last = TABLE_N as f64 - 1.0;
        let fc = f.max(0.0).min(last);
        let j = fc.floor().min(TABLE_N as f64 - 2.0);
        let a = fc - j;
        let j = j as usize;
        let (p, q, m, n) = (self.p[j], self.p[j + 1], self.up[j], self.up[j + 1]);
        let nx = m[0] as f64 * (1.0 - a) + n[0] as f64 * a;
        let nz = m[1] as f64 * (1.0 - a) + n[1] as f64 * a;
        let inv = 1.0 / root(nx, nz).max(1e-6);
        let over = (f - fc) * TABLE_STEP;
        [
            (p[0] * (1.0 - a) + q[0] * a - self.origin[0] - nz * inv * over + nx * inv * self.shift) as f32,
            (p[1] * (1.0 - a) + q[1] * a - self.origin[1] + nx * inv * over + nz * inv * self.shift) as f32,
            (nx * inv) as f32,
            (nz * inv) as f32,
        ]
    }

    /// how far up the beach from the tide's waterline a place in the local frame lies, by the shore's field (m; NaN where that has nothing)
    pub fn up_at(&self, x: f64, z: f64) -> f64 {
        self.field.as_ref().map_or(f64::NAN, |f| f.at(x + self.origin[0], z + self.origin[1])) - self.shift
    }

    /// the arclength of the entry nearest (x, z) in the local frame, of every fourth
    pub fn nearest_arc(&self, x: f64, z: f64) -> f64 {
        let (wx, wz) = (x + self.origin[0], z + self.origin[1]);
        let (mut best, mut bd) = (0usize, f64::INFINITY);
        for (k, p) in self.p.iter().enumerate().step_by(4) {
            let d = (p[0] - wx) * (p[0] - wx) + (p[1] - wz) * (p[1] - wz);
            if d < bd { bd = d; best = k; }
        }
        (best as f64 - CENTRE) * TABLE_STEP
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// COAST=<file> cargo test --release real -- --ignored --nocapture: how far round it the shore is clear, all along the real one (the file: cells
    /// a row, rows, west, north, a cell's size as f64; the rows, four i32 each; the distances, f32)
    #[test]
    #[ignore]
    fn real() {
        let b = std::fs::read(std::env::var("COAST").unwrap()).unwrap();
        let h: Vec<f64> = b[..40].chunks_exact(8).map(|c| f64::from_le_bytes(c.try_into().unwrap())).collect();
        let at = 40 + h[1] as usize * 16;
        let rows: Vec<[i32; 3]> = b[40..at].chunks_exact(16).map(|r| std::array::from_fn(|k| i32::from_le_bytes(r[k * 4..k * 4 + 4].try_into().unwrap()) / if k == 2 { 4 } else { 1 })).collect();
        let dw = b[at..].chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect();
        let field = Field { x0: h[2], y1: h[3], res: h[4], w: h[0], h: h[1], rows, dw };
        // (every place on the waterline some 60 m apart: where the sign changes along a row)
        let mut places = Vec::new();
        for (j, r) in field.rows.iter().enumerate().step_by(4) { for i in r[0]..r[1] - 1 {
            let k = (r[2] + i - r[0]) as usize;
            if (field.dw[k] < 0.0) != (field.dw[k + 1] < 0.0) { places.push([field.x0 + (i as f64 + 1.0) * field.res, -(field.y1 - (j as f64 + 0.5) * field.res)]); }
        } }
        let mut c = Coast::new(Some(field));
        c.soft = true;
        let (mut all, mut took) = (Vec::new(), 0);
        for p in &places {
            c.follow(p[0], p[1]);
            let t = c.nearest_arc(p[0], p[1]);
            let k = ((t / TABLE_STEP + CENTRE).round() as usize).min(TABLE_N - 1);
            let t0 = std::time::Instant::now();
            all.push((c.reach(k, 140.0, 110.0), p[0], -p[1]));
            took += t0.elapsed().as_micros();
        }
        let us = took as f64 / all.len() as f64;
        for (name, j) in [("the wash", 0), ("the waves", 1)] {
            let share = |m: f64| all.iter().filter(|a| a.0[j] < m).count() as f64 / all.len() as f64 * 100.0;
            println!("{}, {} places, {us:.0} us each: not clear to 140 m at {:.1} %, to 100 at {:.1}, to 60 at {:.1}, to 45 at {:.1}", name, all.len(), share(139.0), share(100.0), share(60.0), share(45.0));
        }
        all.sort_by(|a, b| a.0[0].total_cmp(&b.0[0]));
        for a in all.iter().step_by(all.len() / 30) { println!("{:.0} {:.0} m at {:.0} {:.0}", a.0[0], a.0[1], a.1, a.2); }
        for a in all.iter().filter(|a| (7600.0..11500.0).contains(&a.1) && a.0[1] < 139.0) { println!("by Labadi: {:.0} {:.0} m at {:.0} {:.0}", a.0[0], a.0[1], a.1, a.2); }
    }
}
