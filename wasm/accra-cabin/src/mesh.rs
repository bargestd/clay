//! The shapes an interior is put together from: sheets laid over a grid of places, boxes with their edges taken off, bars along a line, turned parts.
//! A round thing is given its roundness by its directions, not by its triangles: a sheet's are the mean of the faces that meet at a corner except along a
//! line named hard; a box's corners keep their face's own, so the narrow cut between two faces reads as a round edge (24 corners, 44 triangles).
//! The vehicle's frame: x ahead, y up, z to its right; metres.
use std::f32::consts::TAU;
pub use accra_bounce::bvh::{cross, dot, mad, sub, V};

pub fn add(a: V, b: V) -> V { [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
pub fn mul(a: V, k: f32) -> V { [a[0] * k, a[1] * k, a[2] * k] }
pub fn lerp(a: V, b: V, t: f32) -> V { mad(a, sub(b, a), t) }
pub fn unit(a: V) -> V { let l = dot(a, a).sqrt(); if l > 1e-9 { mul(a, 1.0 / l) } else { [0.0, 1.0, 0.0] } }
pub fn mix(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
pub fn smooth(a: f32, b: f32, x: f32) -> f32 { let t = ((x - a) / (b - a)).clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }
/// 1 between `a` and `b`, gone `e` outside them
pub fn span(a: f32, b: f32, e: f32, x: f32) -> f32 { smooth(a - e, a, x) * (1.0 - smooth(b, b + e, x)) }

pub type Uv = [f32; 2];
/// What a part is to the vehicles' program: its part (10 trim, 11 seat, 12 dash and wheel), the panel it moves with (0 none, else 1 + the panel's
/// number: 0 front door, 1 rear door, 2 bonnet, 3 boot), whether it turns with the steering wheel, and when it is drawn (0 always, 1 the boot open,
/// 2 the bonnet open); `gone`: not there when its shadow is baked (a door that is open)
#[derive(Clone, Copy, Default)]
pub struct St { pub part: u8, pub panel: u8, pub wheel: bool, pub when: u8 }
pub const TRIM: St = St { part: 10, panel: 0, wheel: false, when: 0 };
pub const SEAT: St = St { part: 11, panel: 0, wheel: false, when: 0 };
pub const DASH: St = St { part: 12, panel: 0, wheel: false, when: 0 };
impl St {
    pub fn on(self, panel: u8) -> St { St { panel: panel + 1, ..self } }
    pub fn wheel(self) -> St { St { wheel: true, ..self } }
    pub fn when(self, when: u8) -> St { St { when, ..self } }
}

#[derive(Default)]
pub struct Mesh { pub p: Vec<V>, pub n: Vec<V>, pub uv: Vec<Uv>, pub st: Vec<St>, /** white, or what a flat part says of the room behind it (Kit::bay) */ pub c: Vec<[u8; 3]>, pub i: [Vec<u32>; 3], /** named runs of triangles, for the counts */ pub tally: Vec<(&'static str, usize)> }

impl Mesh {
    pub fn tris(&self) -> usize { self.i.iter().map(|x| x.len() / 3).sum() }
    pub fn count(&mut self, name: &'static str, from: usize) {
        let n = self.tris() - from;
        match self.tally.iter_mut().find(|x| x.0 == name) { Some(x) => x.1 += n, None => self.tally.push((name, n)) }
    }
    pub fn v(&mut self, p: V, n: V, uv: Uv, st: St) -> u32 { self.p.push(p); self.n.push(n); self.uv.push(uv); self.st.push(st); self.c.push([255; 3]); (self.p.len() - 1) as u32 }
    pub fn tri(&mut self, a: u32, b: u32, c: u32) {
        let (pa, pb, pc) = (self.p[a as usize], self.p[b as usize], self.p[c as usize]);
        let x = cross(sub(pb, pa), sub(pc, pa));
        if dot(x, x) < 1e-14 { return; }
        self.i[self.st[a as usize].when as usize].extend([a, b, c]);
    }

    /// A sheet over `nu` by `nv` places. `hu`, `hv`: the columns and rows along which it is creased; `wrap`: its last column is its first; `flip`: it
    /// faces the other way (it faces along the way of its columns crossed with the way of its rows)
    #[allow(clippy::too_many_arguments)]
    pub fn sheet(&mut self, nu: usize, nv: usize, at: &dyn Fn(usize, usize) -> V, uv: &dyn Fn(usize, usize) -> Uv, hu: &[usize], hv: &[usize], wrap: bool, flip: bool, st: St) {
        let pos: Vec<V> = (0..nv).flat_map(|j| (0..nu).map(move |i| (i, j))).map(|(i, j)| at(i, j)).collect();
        let g = |h: &[usize], n: usize| -> Vec<usize> { (0..n - 1).map(|c| h.iter().filter(|&&x| x > 0 && x <= c).count()).collect() };
        let (gu, gv) = (g(hu, nu), g(hv, nv));
        let (mu, mv) = (gu[nu - 2] + 1, gv[nv - 2] + 1);
        let key = |i: usize, j: usize, a: usize, b: usize| ((j * nu + i) * mu + a) * mv + b;
        let mut nrm = vec![[0.0f32; 3]; nu * nv * mu * mv];
        let sg = if flip { -1.0 } else { 1.0 };
        for j in 0..nv - 1 { for i in 0..nu - 1 {
            let q = [pos[j * nu + i], pos[j * nu + i + 1], pos[(j + 1) * nu + i + 1], pos[(j + 1) * nu + i]];
            let f = mul(cross(sub(q[2], q[0]), sub(q[3], q[1])), sg);
            for (c, d) in [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)] {
                let k = key(c, d, gu[i], gv[j]); nrm[k] = add(nrm[k], f);
                if wrap && gu[0] == gu[nu - 2] && (c == 0 || c == nu - 1) { let k = key(nu - 1 - c, d, gu[i], gv[j]); nrm[k] = add(nrm[k], f); }
            }
        } }
        let mut made = vec![u32::MAX; nrm.len()];
        for j in 0..nv - 1 { for i in 0..nu - 1 {
            let mut q = [0u32; 4];
            for (s, (c, d)) in [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)].into_iter().enumerate() {
                let k = key(c, d, gu[i], gv[j]);
                if made[k] == u32::MAX { made[k] = self.v(pos[d * nu + c], unit(nrm[k]), uv(c, d), st); }
                q[s] = made[k];
            }
            // (the diagonal that is shorter: a bent quad creases the way the shape does)
            let l = |a: u32, b: u32| { let d = sub(self.p[a as usize], self.p[b as usize]); dot(d, d) };
            let t = if l(q[0], q[2]) <= l(q[1], q[3]) { [q[0], q[1], q[2], q[0], q[2], q[3]] } else { [q[0], q[1], q[3], q[1], q[2], q[3]] };
            for t in t.chunks_exact(3) { if flip { self.tri(t[0], t[2], t[1]); } else { self.tri(t[0], t[1], t[2]); } }
        } }
    }

    /// A box with its edges taken off by `r`: `ax` its three ways, `h` its half sizes. `uv(face, a, b)`: a face (2 x way, + 1 the far one), across it -1 to 1
    pub fn rbox(&mut self, c: V, ax: [V; 3], h: V, r: f32, uv: &dyn Fn(usize, f32, f32) -> Uv, st: St) {
        let r = r.min(h[0] * 0.9).min(h[1] * 0.9).min(h[2] * 0.9);
        let mut id = [[0u32; 8]; 3];           // a corner's three vertices, by the face's way
        for (k, row) in id.iter_mut().enumerate() { for (c8, slot) in row.iter_mut().enumerate() {
            let s = [if c8 & 1 > 0 { 1.0 } else { -1.0 }, if c8 & 2 > 0 { 1.0 } else { -1.0 }, if c8 & 4 > 0 { 1.0f32 } else { -1.0 }];
            let mut p = c;
            for a in 0..3 { p = mad(p, ax[a], s[a] * if a == k { h[a] } else { h[a] - r }); }
            *slot = self.v(p, mul(ax[k], s[k]), uv(k * 2 + (s[k] > 0.0) as usize, s[(k + 1) % 3], s[(k + 2) % 3]), st);
        } }
        // The rounding beside a face with a picture on it is of the plain face's colour, with points of its own. (With the two faces' own points it swept over all that lies
        // between the picture and that colour on the sheet: a hair's breadth of other pictures along the edge of every screen)
        let plain = |m: &Mesh, k: usize, c8: usize| { let on = id[k][c8 & 1 << k]; (0..8).all(|o| o & 1 << k != c8 & 1 << k || m.uv[id[k][o] as usize] == m.uv[on as usize]) };
        let mut rim = id;
        for k in 0..3 { for c8 in 0..8 { if plain(self, k, c8) { continue; }
            if let Some(o) = [(k + 1) % 3, (k + 2) % 3].into_iter().find(|&o| plain(self, o, c8)) { let (v, w) = (id[k][c8] as usize, id[o][c8] as usize); rim[k][c8] = self.v(self.p[v], self.n[v], self.uv[w], st); }
        } }
        let face = |m: &mut Mesh, q: &[u32]| {
            let (a, b, d) = (m.p[q[0] as usize], m.p[q[1] as usize], m.p[q[2] as usize]);
            let out = q.iter().fold([0.0; 3], |s, &x| add(s, m.n[x as usize]));
            let ok = dot(cross(sub(b, a), sub(d, a)), out) > 0.0;
            for k in 1..q.len() - 1 { if ok { m.tri(q[0], q[k], q[k + 1]); } else { m.tri(q[0], q[k + 1], q[k]); } }
        };
        for k in 0..3 {
            let (u, v) = (1 << ((k + 1) % 3), 1 << ((k + 2) % 3));
            for s in [0, 1 << k] { face(self, &[id[k][s], id[k][s | u], id[k][s | u | v], id[k][s | v]]); }
            let (a, b) = ((k + 1) % 3, (k + 2) % 3);
            for sa in [0, 1 << a] { for sb in [0, 1 << b] { let (lo, hi) = (sa | sb, sa | sb | 1 << k); face(self, &[rim[a][lo], rim[a][hi], rim[b][hi], rim[b][lo]]); } }
        }
        for c8 in 0..8 { face(self, &[rim[0][c8], rim[1][c8], rim[2][c8]]); }
    }

    /// A bar along a line, `r` across at each place, `n` sides; `shut`: its end meets its start
    pub fn bar(&mut self, path: &[V], r: f32, n: usize, shut: bool, uv: &dyn Fn(f32, f32) -> Uv, st: St) {
        let m = path.len();
        let way = |i: usize| -> V {
            let (a, b) = if shut { (path[(i + m - 1) % m], path[(i + 1) % m]) } else { (path[i.saturating_sub(1)], path[(i + 1).min(m - 1)]) };
            unit(sub(b, a))
        };
        // (carried along the line: no twist)
        let mut fr: Vec<(V, V)> = Vec::with_capacity(m + 1);
        let d0 = way(0);
        let mut u = unit(cross(d0, if d0[1].abs() < 0.8 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] }));
        for i in 0..m { let d = way(i); u = unit(mad(u, d, -dot(u, d))); fr.push((u, cross(d, u))); }
        let rows = if shut { m + 1 } else { m };
        let at = |k: usize, i: usize| { let (u, v) = fr[i % m]; let a = TAU * (k % n) as f32 / n as f32; mad(mad(path[i % m], u, r * a.cos()), v, r * a.sin()) };
        self.sheet(n + 1, rows, &at, &|k, i| uv(i as f32 / (rows - 1) as f32, k as f32 / n as f32), &[], &[], true, false, st);
    }

    /// A turned part: `prof` (across, along `way` from `c`), its row hard where the third is over 0; a face with the picture `face` over its last ring
    pub fn turned(&mut self, c: V, way: V, up: V, prof: &[(f32, f32, u8)], n: usize, side: Uv, face: Option<[f32; 4]>, st: St) {
        let w = unit(way); let u = unit(mad(up, w, -dot(up, w))); let r = cross(w, u);
        let hard: Vec<usize> = prof.iter().enumerate().filter(|x| x.1 .2 > 0).map(|x| x.0).collect();
        let ring = |a: f32, b: f32, k: usize| { let t = TAU * (k % n) as f32 / n as f32; mad(mad(mad(c, w, b), u, a * t.cos()), r, a * t.sin()) };
        if prof.len() > 1 { self.sheet(n + 1, prof.len(), &|k, j| ring(prof[j].0, prof[j].1, k), &|_, _| side, &[], &hard, true, false, st); }
        let last = prof[prof.len() - 1];
        if last.0 > 1e-4 {
            let uv = |k: usize| match face { Some(q) => { let t = TAU * k as f32 / n as f32; [mix(q[0], q[2], 0.5 + 0.5 * t.sin()), mix(q[1], q[3], 0.5 - 0.5 * t.cos())] } None => side };
            let ids: Vec<u32> = (0..n).map(|k| self.v(ring(last.0, last.1, k), w, uv(k), st)).collect();
            for k in 1..n - 1 { self.tri(ids[0], ids[k], ids[k + 1]); }
        }
    }
}

impl Mesh {
    /// from vertex `first` on: where two sheets meet and lean less than about a right angle apart, one direction for both (a seam that does not show)
    pub fn soften(&mut self, first: usize) {
        use std::collections::HashMap;
        let mut at: HashMap<[i32; 3], Vec<usize>> = HashMap::new();
        for k in first..self.p.len() { let p = self.p[k]; at.entry([(p[0] * 2000.0).round() as i32, (p[1] * 2000.0).round() as i32, (p[2] * 2000.0).round() as i32]).or_default().push(k); }
        for ids in at.values() { if ids.len() > 1 { let s = unit(ids.iter().fold([0.0; 3], |s, &k| add(s, self.n[k]))); for &k in ids { if dot(self.n[k], s) > 0.3 { self.n[k] = s; } } } }
    }
}

// ---------------------------------------------------------------- openings
/// A line round parted into pieces with no corner turned in: its ears taken off, and put together again two by two where they stay so
pub fn convex(ring: &[[f32; 2]]) -> Vec<Vec<[f32; 2]>> {
    let turn = |a: [f32; 2], b: [f32; 2], c: [f32; 2]| (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    let mut p = ring.to_vec(); let area: f32 = (0..p.len()).map(|k| { let (a, b) = (p[k], p[(k + 1) % p.len()]); a[0] * b[1] - a[1] * b[0] }).sum(); if area < 0.0 { p.reverse(); }
    let ok = |p: &[[f32; 2]]| (0..p.len()).all(|k| turn(p[k], p[(k + 1) % p.len()], p[(k + 2) % p.len()]) >= -1e-9);
    if ok(&p) { return vec![p]; }
    let mut out: Vec<Vec<[f32; 2]>> = vec![];
    while p.len() > 3 {
        let n = p.len(); let ear = |i: usize| { let (a, b, c) = (p[(i + n - 1) % n], p[i], p[(i + 1) % n]); turn(a, b, c) > 1e-12 && !(0..n).any(|k| k != i && k != (i + n - 1) % n && k != (i + 1) % n && turn(a, b, p[k]) >= 0.0 && turn(b, c, p[k]) >= 0.0 && turn(c, a, p[k]) >= 0.0) };
        let Some(i) = (0..n).find(|&i| ear(i)) else { break }; out.push(vec![p[(i + n - 1) % n], p[i], p[(i + 1) % n]]); p.remove(i);
    }
    out.push(p);
    'again: loop {
        for a in 0..out.len() { for b in a + 1..out.len() { let (n, m) = (out[a].len(), out[b].len()); for i in 0..n { for j in 0..m {
            if out[a][i] != out[b][(j + 1) % m] || out[a][(i + 1) % n] != out[b][j] { continue; }
            let q: Vec<[f32; 2]> = (0..n).map(|k| out[a][(i + 1 + k) % n]).chain((2..m).map(|k| out[b][(j + k) % m])).collect(); if ok(&q) { out[a] = q; out.remove(b); continue 'again; }
        } } } }
        return out;
    }
}
#[derive(Clone, Copy)]
struct Cut { p: V, n: V, uv: Uv, q: [f32; 2] }
impl Mesh {
    /// Openings cut through a surface: of the triangles from `from` on (its place in the first index), what lies in one of `holes` as `on` sees it is taken out. The corners
    /// along a cut are given to the triangles beside it too: no crack
    pub fn pierce(&mut self, from: usize, on: &dyn Fn(V) -> [f32; 2], holes: &[Vec<[f32; 2]>]) {
        let holes: Vec<Vec<[f32; 2]>> = holes.iter().flat_map(|h| convex(h)).collect(); if holes.is_empty() { return; }
        let side = |a: [f32; 2], b: [f32; 2], q: [f32; 2]| { let d = [b[0] - a[0], b[1] - a[1]]; ((q[1] - a[1]) * d[0] - (q[0] - a[0]) * d[1]) / d[0].hypot(d[1]).max(1e-9) };
        let half = |p: &[Cut], a: [f32; 2], b: [f32; 2], s: f32| -> Vec<Cut> { let n = p.len(); let mut o = vec![]; let h: Vec<f32> = p.iter().map(|c| { let h = side(a, b, c.q) * s; if h.abs() < 1e-6 { 0.0 } else { h } }).collect();
            for k in 0..n { let j = (k + 1) % n; if h[k] >= 0.0 { o.push(p[k]); } if h[k] * h[j] < 0.0 { let t = h[k] / (h[k] - h[j]); let (x, y) = (p[k], p[j]); o.push(Cut { p: lerp(x.p, y.p, t), n: unit(lerp(x.n, y.n, t)), uv: [mix(x.uv[0], y.uv[0], t), mix(x.uv[1], y.uv[1], t)], q: [mix(x.q[0], y.q[0], t), mix(x.q[1], y.q[1], t)] }); } } o };
        let area = |p: &[Cut]| (1..p.len().max(2) - 1).map(|k| (p[k].q[0] - p[0].q[0]) * (p[k + 1].q[1] - p[0].q[1]) - (p[k].q[1] - p[0].q[1]) * (p[k + 1].q[0] - p[0].q[0])).sum::<f32>().abs();
        let tail = self.i[0].split_off(from); let mut have: std::collections::HashMap<[i32; 5], u32> = Default::default(); let mut cuts: Vec<V> = vec![]; let mut done: Vec<[u32; 3]> = vec![];
        for t in tail.chunks_exact(3) {
            let c: Vec<Cut> = t.iter().map(|&v| { let k = v as usize; Cut { p: self.p[k], n: self.n[k], uv: self.uv[k], q: on(self.p[k]) } }).collect(); let mut now = vec![c.clone()]; let mut touched = false;
            for h in &holes { let mut next = vec![]; for p in now { let (mut rest, mut out) = (p.clone(), vec![]);
                for k in 0..h.len() { let (a, b) = (h[k], h[(k + 1) % h.len()]); let o = half(&rest, a, b, -1.0); if area(&o) > 1e-10 { out.push(o); } rest = half(&rest, a, b, 1.0); if rest.len() < 3 || area(&rest) <= 1e-10 { rest.clear(); break; } }
                if rest.is_empty() { next.push(p); } else { touched = true; next.extend(out); } } now = next; }
            if !touched { done.push([t[0], t[1], t[2]]); continue; }
            let st = self.st[t[0] as usize]; let col = self.c[t[0] as usize];
            for p in now { let ids: Vec<u32> = p.iter().map(|c| { let k = [(c.p[0] * 2e4).round() as i32, (c.p[1] * 2e4).round() as i32, (c.p[2] * 2e4).round() as i32, (c.uv[0] * 3e4).round() as i32, (c.uv[1] * 3e4).round() as i32];
                *have.entry(k).or_insert_with(|| { cuts.push(c.p); self.p.push(c.p); self.n.push(c.n); self.uv.push(c.uv); self.st.push(st); self.c.push(col); (self.p.len() - 1) as u32 }) }).collect();
                for k in 1..ids.len() - 1 { if ids[0] != ids[k] && ids[k] != ids[k + 1] && ids[0] != ids[k + 1] { done.push([ids[0], ids[k], ids[k + 1]]); } } }
        }
        for t in done {
            let mut ring: Vec<u32> = vec![]; for k in 0..3 { let (a, b) = (t[k], t[(k + 1) % 3]); ring.push(a); let (pa, pb) = (self.p[a as usize], self.p[b as usize]); let d = sub(pb, pa); let l = dot(d, d);
                let mut more: Vec<(f32, V)> = cuts.iter().filter_map(|&p| { let s = dot(sub(p, pa), d) / l; if s * l.sqrt() < 1e-4 || (1.0 - s) * l.sqrt() < 1e-4 { return None; } let e = sub(p, mad(pa, d, s)); (dot(e, e) < 4e-10).then_some((s, p)) }).collect(); more.sort_by(|a, b| a.0.total_cmp(&b.0)); more.dedup_by(|a, b| (a.0 - b.0) * l.sqrt() < 1e-4);
                for (s, p) in more { let (x, y) = (a as usize, b as usize); let n = unit(lerp(self.n[x], self.n[y], s)); let uv = [mix(self.uv[x][0], self.uv[y][0], s), mix(self.uv[x][1], self.uv[y][1], s)]; let (st, c) = (self.st[x], self.c[x]); self.p.push(p); self.n.push(n); self.uv.push(uv); self.st.push(st); self.c.push(c); ring.push((self.p.len() - 1) as u32); } }
            // (from the corner that leaves no triangle flat)
            let m = ring.len(); if m == 3 { self.tri(ring[0], ring[1], ring[2]); continue; }
            let least = |s: usize| (1..m - 1).map(|k| { let (a, b, c) = (self.p[ring[s] as usize], self.p[ring[(s + k) % m] as usize], self.p[ring[(s + k + 1) % m] as usize]); let x = cross(sub(b, a), sub(c, a)); dot(x, x) }).fold(f32::MAX, f32::min);
            let s = (0..m).max_by(|&a, &b| least(a).total_cmp(&least(b))).unwrap(); for k in 1..m - 1 { self.tri(ring[s], ring[(s + k) % m], ring[(s + k + 1) % m]); }
        }
    }
    /// what an opening shows between two lines round it, `a` the one that is seen first and `b` further in: its sides face in over the opening
    pub fn sides(&mut self, a: &[V], b: &[V], uv: &dyn Fn(usize, usize) -> Uv, st: St) {
        let n = a.len(); if n < 3 { return; } let c = mul(a.iter().fold([0.0; 3], |s, &p| add(s, p)), 1.0 / n as f32);
        let face = (0..n).map(|k| { let (p, q, r) = (a[k], a[(k + 1) % n], b[k]); dot(cross(sub(q, p), sub(r, p)), sub(c, p)) }).sum::<f32>();
        self.sheet(n + 1, 2, &|i, j| if j == 0 { a[i % n] } else { b[i % n] }, &|i, j| uv(i % n, j), &[], &[], true, face < 0.0, st);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    /// a square with an L cut out of it: as much area gone as the L has, and every edge inside it shared by two
    #[test]
    fn openings() {
        let mut m = Mesh::default(); m.sheet(5, 5, &|i, j| [i as f32 * 0.25, 0.1 * (i as f32 * 0.25), j as f32 * 0.25], &|i, j| [i as f32 * 0.25, j as f32 * 0.25], &[], &[], false, false, TRIM);
        let hole = vec![[0.2, 0.2], [0.8, 0.2], [0.8, 0.5], [0.45, 0.5], [0.45, 0.7], [0.2, 0.7]]; let all = |m: &Mesh| m.i[0].chunks_exact(3).map(|t| { let p = |k: usize| m.p[t[k] as usize]; let x = cross(sub(p(1), p(0)), sub(p(2), p(0))); 0.5 * x[1].abs() }).sum::<f32>();
        m.pierce(0, &|p| [p[0], p[2]], &[hole]); assert!((all(&m) - (1.0 - 0.6 * 0.3 - 0.25 * 0.2)).abs() < 1e-3, "{}", all(&m));
        let k = |v: u32| m.p[v as usize].map(|x| (x * 1e4).round() as i32); let mut e: std::collections::HashMap<([i32; 3], [i32; 3]), i32> = Default::default();
        for t in m.i[0].chunks_exact(3) { for i in 0..3 { let (a, b) = (k(t[i]), k(t[(i + 1) % 3])); *e.entry((a.min(b), a.max(b))).or_default() += 1; } }
        let edge = |p: [i32; 3]| p[0] == 0 || p[0] == 10000 || p[2] == 0 || p[2] == 10000; let inl = |p: [i32; 3]| { let (x, z) = (p[0] as f32 / 1e4, p[2] as f32 / 1e4); let on = |v: f32, w: f32| (v - w).abs() < 2e-3; (on(x, 0.2) || on(x, 0.8) || on(x, 0.45)) || (on(z, 0.2) || on(z, 0.5) || on(z, 0.7)) };
        for ((a, b), n) in &e { if *n == 1 { assert!(edge(*a) && edge(*b) || inl(*a) && inl(*b), "{a:?} {b:?}"); } }
    }
}
