//! A building's light, traced: what a baker needs to follow the sky's, the rooms' and the night lamps' light about it (examples/station.rs, ../accra-home/examples/house.rs).
use accra_bounce::bvh::{cross, dot, mad, sub, Scene, V};
use accra_train::station::{f, Lamp, Part, Rect};
/// the most the picture holds of each (lux)
pub const INSIDE: f32 = 700.0; pub const NIGHT: f32 = 260.0;
pub struct Rng(pub u32); impl Rng { pub fn f(&mut self) -> f32 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5; (self.0 >> 8) as f32 / 16777216.0 } }
pub fn grey(c: [u8; 4]) -> f32 { let l = |v: u8| (v as f32 / 255.0).powf(2.2); let g = 0.25 * l(c[0]) + 0.6 * l(c[1]) + 0.15 * l(c[2]); match c[3] { f::SIGN | f::LIVE | f::SOLAR => 0.1, f::KENTE => 0.16, f::MIRROR | f::CHROME | f::METAL | f::ANODISED => 0.35, f::LAMP | f::NIGHT => 0.6, _ => g.clamp(0.04, 0.8) } }
pub struct World { pub s: Scene, pub lamps: Vec<Lamp> }
pub fn unit(a: V) -> V { let l = dot(a, a).sqrt().max(1e-9); [a[0] / l, a[1] / l, a[2] / l] }
pub fn about(n: V, r: &mut Rng) -> V { let (a, z) = (r.f() * 6.2831853, r.f() * 2.0 - 1.0); let q = (1.0 - z * z).sqrt(); unit([n[0] + q * a.cos() * 0.999, n[1] + q * a.sin() * 0.999, n[2] + z * 0.999]) }
impl World {
    /// what one lamp gives a face at `p`, one shadow ray
    fn lamp(&self, l: &Lamp, p: V, n: V, r: &mut Rng) -> f32 { let up: V = if l.d[2].abs() > 0.8 { [0.0, 1.0, 0.0] } else { [0.0, 0.0, 1.0] }; let x = unit(cross(up, l.d)); let y = cross(l.d, x); let o = mad(mad(l.o, x, (r.f() * 2.0 - 1.0) * l.half[0]), y, (r.f() * 2.0 - 1.0) * l.half[1]);
        let v = sub(o, p); let q = dot(v, v); let m = q.sqrt(); if m < 0.02 { return 0.0; } let d = [v[0] / m, v[1] / m, v[2] / m]; let (a, b) = (dot(n, d), -dot(l.d, d)); if a <= 0.0 || b <= 0.0 { return 0.0; } let e = l.cd * a * b / q.max(0.05); if e < 0.02 || self.s.hit(p, d, m - 0.01, 0, true).is_some() { 0.0 } else { e } }
    fn near<'a>(&'a self, p: V, night: bool) -> impl Iterator<Item = &'a Lamp> { let far = if night { 15.0f32 } else { 9.0 }; self.lamps.iter().filter(move |l| l.night == night && { let v = sub(l.o, p); dot(v, v) < far * far }) }
    /// what comes in along a ray: sky, rooms' lamps, night's lamps
    fn along(&self, p: V, d: V, left: u32, r: &mut Rng, back: &mut u32) -> [f32; 3] {
        let Some(h) = self.s.hit(p, d, 90.0, 0, false) else { return [if d[2] > 0.0 { 1.0 } else { 0.22 }, 0.0, 0.0] }; let (n, c, _) = self.s.face[h.tri as usize]; if dot(n, d) > 0.0 { *back += 1; return [0.0; 3]; }
        let q = mad(mad(p, d, h.t), n, 0.004); let mut o = [0.0f32; 3];
        for (k, night) in [(1, false), (2, true)] { let l: Vec<&Lamp> = self.near(q, night).collect(); if !l.is_empty() { for _ in 0..2 { let w = l[(r.f() * l.len() as f32) as usize % l.len()]; o[k] += self.lamp(w, q, n, r) * l.len() as f32 * 0.5; } } }
        if left > 0 { let e = self.along(q, about(n, r), left - 1, r, back); for k in 0..3 { o[k] += e[k]; } } [o[0] * c[0], o[1] * c[0], o[2] * c[0]] }
    /// a face's light at `p`, or none where it is inside something
    pub fn at(&self, p: V, n: V, rays: u32, seed: u32) -> Option<[f32; 3]> { let mut r = Rng(seed.wrapping_mul(2654435761) | 1); for _ in 0..3 { r.f(); } let mut o = [0.0f32; 3]; let mut back = 0; let mut first = 0;
        for _ in 0..rays { let mut b = 0; let d = about(n, &mut r); let e = self.along(p, d, 2, &mut r, &mut b); if b > 0 { back += 1; } if e == [0.0; 3] { first += 1; } for k in 0..3 { o[k] += e[k] / rays as f32; } } if back * 5 > rays * 2 && first * 5 > rays * 2 { return None; }
        for (k, night) in [(1, false), (2, true)] { let l: Vec<&Lamp> = self.near(p, night).collect(); for w in l { let d = sub(w.o, p); let m = if dot(d, d) < 6.0 { 10 } else { 5 }; for _ in 0..m { o[k] += self.lamp(w, p, n, &mut r) / m as f32; } } }
        o[0] = (o[0] / ((1.0 + n[2]) * 0.5 + (1.0 - n[2]) * 0.5 * 0.22)).min(1.0); Some(o) }
}
pub fn byte(e: [f32; 3]) -> [u8; 3] { [(e[0].sqrt() * 255.0) as u8, ((e[1] / INSIDE).sqrt().min(1.0) * 255.0) as u8, ((e[2] / NIGHT).sqrt().min(1.0) * 255.0) as u8] }
pub fn all<T: Send, F: Fn(usize) -> T + Sync>(n: usize, f: F) -> Vec<T> { let k = std::thread::available_parallelism().map_or(4, |v| v.get().saturating_sub(3).max(2)); let next = std::sync::atomic::AtomicUsize::new(0); let mut o: Vec<(usize, T)> = std::thread::scope(|s| { let h: Vec<_> = (0..k).map(|_| s.spawn(|| { let mut o = vec![]; loop { let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed); if i >= n { return o; } o.push((i, f(i))); } })).collect(); h.into_iter().flat_map(|h| h.join().unwrap()).collect() }); o.sort_by_key(|q| q.0); o.into_iter().map(|q| q.1).collect() }
pub fn v3(p: &[f32], k: usize) -> V { [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]] }
/// the same as the rays found it, grain and all (none: what lies inside something and has no neighbour that does not)
pub fn raw(w: &World, p: &Part, r: &Rect, rays: u32, seed: u32) -> Vec<[f32; 3]> {
    let c: Vec<V> = (0..4).map(|k| v3(&p.s.p, r.v as usize + k)).collect(); let n = v3(&p.s.n, r.v as usize); let mid = [0, 1, 2].map(|i| (c[0][i] + c[1][i] + c[2][i] + c[3][i]) * 0.25);
        let mut o: Vec<Option<[f32; 3]>> = Vec::with_capacity((r.w * r.h) as usize); for j in 0..r.h { for i in 0..r.w { let (u, v) = (i as f32 / (r.w - 1) as f32, j as f32 / (r.h - 1) as f32);
            // (as the two triangles run, not as the four corners would)
            let mut g = [0.0f32; 3]; for i in 0..3 { g[i] = if v <= u { c[0][i] + (c[1][i] - c[0][i]) * u + (c[2][i] - c[1][i]) * v } else { c[0][i] + (c[3][i] - c[0][i]) * v + (c[2][i] - c[3][i]) * u }; } let m = sub(mid, g); let l = dot(m, m).sqrt(); let g = mad(mad(g, m, (0.02 / l.max(0.02)).min(1.0)), n, 0.012); o.push(w.at(g, n, rays, seed << 16 ^ j << 9 ^ i ^ 77)); } }
        // (what lies inside a wall takes its neighbours'; then the grain is evened over three points)
        for _ in 0..40 { if o.iter().all(|q| q.is_some()) || o.iter().all(|q| q.is_none()) { break; } let was = o.clone(); for j in 0..r.h as i32 { for i in 0..r.w as i32 { if was[(j * r.w as i32 + i) as usize].is_none() { let mut s = [0.0f32; 4]; for (a, b) in [(-1, 0), (1, 0), (0, -1), (0, 1)] { let (x, y) = (i + a, j + b); if x >= 0 && y >= 0 && x < r.w as i32 && y < r.h as i32 { if let Some(e) = was[(y * r.w as i32 + x) as usize] { for k in 0..3 { s[k] += e[k]; } s[3] += 1.0; } } } if s[3] > 0.0 { o[(j * r.w as i32 + i) as usize] = Some([s[0] / s[3], s[1] / s[3], s[2] / s[3]]); } } } } }
        o.iter().map(|q| q.unwrap_or([0.0; 3])).collect() }
/// how one big face is lit, a texel each `Rect` has: three bytes each
pub fn face(w: &World, p: &Part, r: &Rect, rays: u32, seed: u32) -> Vec<[u8; 3]> {
        let mut e = raw(w, p, r, rays, seed);
        // (the rays' grain, evened wider and wider over what is as bright within what the grain itself could be: a shadow's edge stays)
        for step in [1i32, 2, 4] { let was = e.clone(); for j in 0..r.h as i32 { for i in 0..r.w as i32 { let c = was[(j * r.w as i32 + i) as usize]; let mut out = [0.0f32; 3]; for ch in 0..3 { let top = [1.0, INSIDE, NIGHT][ch]; let sig = 4.0 * (c[ch].max(0.004 * top) * top * 0.5 / rays as f32).sqrt().max(c[ch] * 0.16); let (mut s, mut t) = (0.0, 0.0); for b in -2..=2i32 { for a in -2..=2i32 { let (x, y) = (i + a * step, j + b * step); if x < 0 || y < 0 || x >= r.w as i32 || y >= r.h as i32 { continue; } let q = was[(y * r.w as i32 + x) as usize][ch]; let d = (q - c[ch]) / sig; let k = [0.375f32, 0.25, 0.0625][a.unsigned_abs() as usize] * [0.375f32, 0.25, 0.0625][b.unsigned_abs() as usize] * (-d * d).exp(); s += q * k; t += k; } } out[ch] = s / t; } e[(j * r.w as i32 + i) as usize] = out; } } } (0..r.h as i32).flat_map(|j| { let e = &e; (0..r.w as i32).map(move |i| { let mut s = [0.0f32; 3]; let mut t = 0.0; for b in -1..=1 { for a in -1..=1 { let (x, y) = (i + a, j + b); if x < 0 || y < 0 || x >= r.w as i32 || y >= r.h as i32 { continue; } let q = [0.5f32, 0.25][a.unsigned_abs() as usize] * [0.5f32, 0.25][b.unsigned_abs() as usize]; t += q; for k in 0..3 { s[k] += e[(y * r.w as i32 + x) as usize][k] * q; } } } byte([s[0] / t, s[1] / t, s[2] / t]) }) }).collect::<Vec<_>>()
}
/// a fitting and the wall behind it, for its own shade
pub fn shaded(p: &Part) -> Scene { let (mut t, mut g) = (vec![], vec![]); for i in &p.s.i { t.extend(v3(&p.s.p, *i as usize)); } t.extend([-0.6f32, 0.0, 0.0, 0.6, 0.0, 0.0, 0.6, 0.0, 2.0, -0.6, 0.0, 0.0, 0.6, 0.0, 2.0, -0.6, 0.0, 2.0]); g.resize(t.len() / 3 * 3, 0.5f32); Scene::new(&t, &g, &vec![0; t.len() / 9]) }
/// how much of the room one corner of it sees past the rest of it, and what white china gives back
pub fn shade_at(s: &Scene, p: &Part, i: usize) -> [u8; 3] { let (q, n) = (v3(&p.s.p, i), unit(v3(&p.s.n, i))); let mut r = Rng((i as u32 + 3).wrapping_mul(2654435761) | 1); for _ in 0..3 { r.f(); } let open = (0..128).filter(|_| s.hit(mad(q, n, 0.0015), about(n, &mut r), 0.6, 0, true).is_none()).count() as f32 / 128.0; let open = open / (1.0 - 0.72 * (1.0 - open)); [(open.sqrt() * 255.0) as u8, 0, 0] }
