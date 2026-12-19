//! One connected part of the collection: its triangles, its own box (its long axis and what it measures along and
//! across), and whose mast it is.

/// a mast taken from the collection: its number there (docs/worklog/telecom-session.md), its name, where its axis
/// stands in the collection (m, the files' x and z)
pub struct Mast { pub id: usize, pub name: &'static str, pub x: f32, pub z: f32 }
const fn m(id: usize, name: &'static str, x: f32, yb: f32) -> Mast { Mast { id, name, x: x * 0.01, z: -yb * 0.01 } }
pub const ALL: [(f32, f32); 31] = [(34.,2606.),(996.,1103.),(-997.,1195.),(2108.,1150.),(519.,-795.),(-1878.,2607.),(-446.,-755.),(-2165.,1141.),(-13.,-2689.),(2401.,-782.),(-1558.,-759.),(1515.,-683.),(-1038.,-2662.),(-1634.,2584.),(958.,-2688.),(-1426.,2594.),(-2545.,-806.),(-1831.,-2706.),(2018.,-2639.),(-3065.,-773.),(2957.,-696.),(-1088.,2576.),(-804.,2556.),(3321.,-797.),(1508.,2565.),(3715.,-763.),(-2230.,-2737.),(-705.,2558.),(-3558.,-807.),(2903.,-2692.),(-3925.,-808.)];
pub const MASTS: [Mast; 16] = [
    m(0, "tower53", 34., 2606.), m(1, "lattice43", 996., 1103.), m(2, "lattice34", -997., 1195.), m(3, "lattice33", 2108., 1150.),
    m(4, "ladder28", 519., -795.), m(6, "monopole20", -446., -755.), m(7, "monopole27", -2165., 1141.), m(10, "bands20", -1558., -759.),
    m(11, "lattice19", 1515., -683.), m(8, "guyed21", -13., -2689.), m(9, "lattice20", 2401., -782.), m(16, "roof14", -2545., -806.),
    m(19, "tripod12", -3065., -773.), m(23, "pole10", 3321., -797.), m(28, "tripod6", -3558., -807.), m(30, "sled6", -3925., -808.),
];

pub struct Part { pub group: u8, pub tris: Vec<[[f32; 3]; 3]>, pub c: [f32; 3], pub axis: [f32; 3], pub ext: [f32; 3], pub lo: [f32; 3], pub hi: [f32; 3] }

fn dot(a: [f32; 3], b: [f32; 3]) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn norm(a: [f32; 3]) -> [f32; 3] { let l = dot(a, a).sqrt().max(1e-12); [a[0] / l, a[1] / l, a[2] / l] }

impl Part {
    pub fn new(group: u8, tris: Vec<[[f32; 3]; 3]>) -> Part {
        // the farthest pair from a start: the long axis (cheap, and exact for a straight member)
        let pts = || tris.iter().flatten();
        let mut lo = [1e9f32; 3]; let mut hi = [-1e9f32; 3]; let mut c = [0f64; 3];
        for p in pts() { for k in 0..3 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); c[k] += p[k] as f64; } }
        let n = (tris.len() * 3) as f64;
        let mid = [(c[0] / n) as f32, (c[1] / n) as f32, (c[2] / n) as f32];
        let far = |q: [f32; 3]| *pts().max_by(|a, b| dot(sub(**a, q), sub(**a, q)).total_cmp(&dot(sub(**b, q), sub(**b, q)))).unwrap();
        let a = far(mid); let b = far(a);
        // (the ends' middles: the mean of the points in the last 2% each side, so the axis runs down the member's middle)
        let mut ax = norm(sub(b, a));
        for _ in 0..3 {
            let (mut t0, mut t1) = (1e9f32, -1e9f32);
            for p in pts() { let t = dot(*p, ax); t0 = t0.min(t); t1 = t1.max(t); }
            let e = (t1 - t0) * 0.02;
            let (mut e0, mut n0, mut e1, mut n1) = ([0f32; 3], 0f32, [0f32; 3], 0f32);
            let (mut l0, mut h0, mut l1, mut h1) = ([1e9f32; 3], [-1e9f32; 3], [1e9f32; 3], [-1e9f32; 3]);
            for p in pts() {
                let t = dot(*p, ax);
                if t < t0 + e { n0 += 1.0; for k in 0..3 { l0[k] = l0[k].min(p[k]); h0[k] = h0[k].max(p[k]); } }
                if t > t1 - e { n1 += 1.0; for k in 0..3 { l1[k] = l1[k].min(p[k]); h1[k] = h1[k].max(p[k]); } }
            }
            if n0 == 0.0 || n1 == 0.0 { break; }
            for k in 0..3 { e0[k] = (l0[k] + h0[k]) / 2.0; e1[k] = (l1[k] + h1[k]) / 2.0; }
            let d = sub(e1, e0);
            if dot(d, d) < 1e-8 { break; }
            ax = norm(d);
        }
        let h = if ax[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
        let u0 = norm(cross(h, ax)); let v0 = cross(ax, u0);
        // (the cross section's narrowest box over 12 turns)
        let mut best = (1e9f32, [0f32; 3], [0f32; 3]);
        for k in 0..12 {
            let (s, co) = (k as f32 * std::f32::consts::PI / 24.0).sin_cos();
            let u = [0, 1, 2].map(|i| u0[i] * co + v0[i] * s); let v = cross(ax, u);
            let mut l = [1e9f32; 3]; let mut g = [-1e9f32; 3];
            for p in pts() { for (i, e) in [ax, u, v].iter().enumerate() { let t = dot(*p, *e); l[i] = l[i].min(t); g[i] = g[i].max(t); } }
            let e = [g[0] - l[0], g[1] - l[1], g[2] - l[2]];
            let m = [(g[0] + l[0]) / 2.0, (g[1] + l[1]) / 2.0, (g[2] + l[2]) / 2.0];
            if e[1] * e[2] < best.0 { best = (e[1] * e[2], e, [0, 1, 2].map(|i| ax[i] * m[0] + u[i] * m[1] + v[i] * m[2])); }
        }
        let (_, e, c) = best;
        Part { group, tris, c, axis: ax, ext: [e[0], e[1].max(e[2]), e[1].min(e[2])], lo, hi }
    }
    pub fn diag(&self) -> f32 { dot(sub(self.hi, self.lo), sub(self.hi, self.lo)).sqrt() }
    /// a straight thin part (a brace, a rod, a tube): its one segment, as wide as it is on the mean over the ways it is
    /// seen from; none when it is bent or thick, or its surface is too little for its box (a bowed cable)
    pub fn straight(&self) -> Option<crate::skel::Seg> {
        let [l, a, b] = self.ext;
        if a > 0.18 || l < 3.0 * a || l < 0.22 { return None; }
        let area: f32 = self.tris.iter().map(|q| { let c = cross(sub(q[1], q[0]), sub(q[2], q[0])); 0.5 * dot(c, c).sqrt() }).sum();
        if area < 0.5 * l * 2.0 * (a + b) { return None; }
        let e = |s: f32| [0, 1, 2].map(|k| self.c[k] + self.axis[k] * l * 0.5 * s);
        Some(crate::skel::Seg { a: e(-1.0), b: e(1.0), r: (a + b) / 4.0 })
    }
    /// a thick round pole as a clean lathe: its radius along it, straightened, `n` sides
    pub fn lathe(&self, n: usize) -> Vec<[[f32; 3]; 3]> {
        let [l, ..] = self.ext;
        let k = (l / 0.5).ceil() as usize;
        let mut r = vec![0f32; k + 1];
        let mut put = |p: [f32; 3]| { let d = sub(p, self.c); let t = dot(d, self.axis); let i = (((t / l + 0.5) * k as f32).round() as usize).min(k); r[i] = r[i].max((dot(d, d) - t * t).max(0.0).sqrt()); };
        for q in &self.tris { for (a, b) in [(0, 1), (1, 2), (2, 0)] { for j in 0..24 { let t = j as f32 / 24.0; put([0, 1, 2].map(|c| q[a][c] + (q[b][c] - q[a][c]) * t)); } } }
        // (flanges and steps left out: the middle value of its foot's quarter and of its top's)
        let (r0, r1) = { let a: Vec<f32> = r[..k / 4 + 1].to_vec(); let b: Vec<f32> = r[k - k / 4..].to_vec(); let m = |mut v: Vec<f32>| { v.sort_by(f32::total_cmp); v[v.len() / 2] }; (m(a), m(b)) };
        let h = if self.axis[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
        let u = norm(cross(h, self.axis)); let v = cross(self.axis, u);
        let at = |s: f32, r: f32, i: usize| { let (y, x) = (i as f32 / n as f32 * std::f32::consts::TAU).sin_cos(); [0, 1, 2].map(|c| self.c[c] + self.axis[c] * l * 0.5 * s + (u[c] * x + v[c] * y) * r) };
        let mut o = Vec::new();
        for i in 0..n { let (a, b, c, d) = (at(-1.0, r0, i), at(-1.0, r0, i + 1), at(1.0, r1, i + 1), at(1.0, r1, i)); o.push([a, b, c]); o.push([a, c, d]); if i > 1 { o.push([at(1.0, r1, 0), at(1.0, r1, i - 1), at(1.0, r1, i)]); } }
        o
    }
    /// a round straight rod or tube of one thickness: as wide as deep, with a circle's surface, not a box's or an angle's
    pub fn rod(&self) -> bool {
        let [l, a, b] = self.ext;
        if self.straight().is_none() || b < 0.9 * a || l < 6.0 * a { return false; }
        let area: f32 = self.tris.iter().map(|q| { let c = cross(sub(q[1], q[0]), sub(q[2], q[0])); 0.5 * dot(c, c).sqrt() }).sum();
        (area / (std::f32::consts::PI * a * (l + a * 0.5)) - 1.0).abs() < 0.12
    }
    /// that rod with `n` sides, open at its ends where they are thin
    pub fn tube(&self, n: usize) -> Vec<[[f32; 3]; 3]> {
        let h = if self.axis[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] };
        let u = norm(cross(h, self.axis)); let v = cross(self.axis, u);
        let r = (self.ext[1] + self.ext[2]) / 4.0;
        let at = |s: f32, i: usize| { let (y, x) = (i as f32 / n as f32 * std::f32::consts::TAU).sin_cos(); [0, 1, 2].map(|c| self.c[c] + self.axis[c] * self.ext[0] * 0.5 * s + (u[c] * x + v[c] * y) * r) };
        let mut o = Vec::new();
        for i in 0..n { let (a, b, c, d) = (at(-1.0, i), at(-1.0, i + 1), at(1.0, i + 1), at(1.0, i)); o.push([a, b, c]); o.push([a, c, d]); if i > 1 && r > 0.02 { for s in [1.0, -1.0] { let (x, y) = if s > 0.0 { (i - 1, i) } else { (i, i - 1) }; o.push([at(s, 0), at(s, x), at(s, y)]); } } }
        o
    }
    /// a guy wire: black, long, slanted
    pub fn guy(&self) -> bool { self.group == 5 && self.ext[0] > 4.0 && self.ext[1] < 0.06 && self.axis[1].abs() > 0.5 && self.axis[1].abs() < 0.995 }
    /// the mast it belongs to (its number in the collection), -1 none
    pub fn mast(&self) -> i32 {
        let mut best = (1e9f32, -1i32);
        // (a guy wire by its top end)
        let p = if self.guy() { let s = if self.axis[1] > 0.0 { 0.5 } else { -0.5 } * self.ext[0]; [self.c[0] + self.axis[0] * s, 0.0, self.c[2] + self.axis[2] * s] } else { self.c };
        for (k, (x, yb)) in ALL.iter().enumerate() {
            let (dx, dz) = (p[0] - x * 0.01, p[2] + yb * 0.01);
            let d = (dx * dx + dz * dz).sqrt();
            if d < best.0 { best = (d, k as i32); }
        }
        if best.0 < 4.8 { best.1 } else { -1 }
    }
}
