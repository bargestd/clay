//! What is worked out once of a model that is dropped into the sea or stands in the rain: the places on it the rain strikes (faces open
//! to the sky, by how much of each there is), the places water drips off it (its lowest edges and overhangs),
//! a mesh's triangles sorted by what they are made of, a stone, and a coconut in its husk.
//! Called when a thing is made, never in a frame.
use wasm_bindgen::prelude::*;

type V = [f32; 3];
fn at(p: &[f32], i: u32) -> V { let i = i as usize * 3; [p[i], p[i + 1], p[i + 2]] }
fn sub(a: V, b: V) -> V { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn unit(a: V) -> V { let l = dot(a, a).sqrt().max(1e-9); [a[0] / l, a[1] / l, a[2] / l] }
struct Dice(u32);
impl Dice { fn next(&mut self) -> f32 { let mut x = self.0; x ^= x << 13; x ^= x >> 17; x ^= x << 5; self.0 = x; (x >> 8) as f32 / 16777216.0 } }

/// how high (or, `low`, how low) a mesh is over a grid of SIDE x SIDE on its box; NaN where there is none of it
const SIDE: usize = 64;
struct Tops { lo: V, step: [f32; 2], y: Vec<f32> }
fn tops(pos: &[f32], idx: &[u32], low: bool) -> Tops {
    let (mut lo, mut hi) = ([f32::MAX; 3], [f32::MIN; 3]);
    for q in pos.chunks_exact(3) { for k in 0..3 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } }
    let step = [((hi[0] - lo[0]) / SIDE as f32).max(1e-5), ((hi[2] - lo[2]) / SIDE as f32).max(1e-5)];
    let mut y = vec![f32::NAN; SIDE * SIDE];
    for t in idx.chunks_exact(3) {
        let (a, b, c) = (at(pos, t[0]), at(pos, t[1]), at(pos, t[2]));
        let area = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
        let range = |k: usize, s: f32, l: f32| { let (m, n) = (a[k].min(b[k]).min(c[k]), a[k].max(b[k]).max(c[k])); ((((m - l) / s) as usize).min(SIDE - 1), (((n - l) / s) as usize).min(SIDE - 1)) };
        let ((i0, i1), (j0, j1)) = (range(0, step[0], lo[0]), range(2, step[1], lo[2]));
        for j in j0..=j1 { for i in i0..=i1 {
            let (x, z) = (lo[0] + (i as f32 + 0.5) * step[0], lo[2] + (j as f32 + 0.5) * step[1]);
            let h = if area.abs() < 1e-9 { if low { a[1].min(b[1]).min(c[1]) } else { a[1].max(b[1]).max(c[1]) } } else {
                let u = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / area;
                let v = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / area;
                // (a little over its edges: a thin rail between two middles of squares is there too)
                if u < -0.3 || v < -0.3 || u + v > 1.3 { continue; }
                let (u, v) = (u.clamp(0.0, 1.0), v.clamp(0.0, 1.0));
                a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1])
            };
            let q = &mut y[j * SIDE + i];
            if q.is_nan() || (low && h < *q) || (!low && h > *q) { *q = h; }
        } }
    }
    Tops { lo, step, y }
}

/// `n` places on the faces the sky sees, as likely as there is of each seen from above: x, y, z and the way it faces, six floats each
#[wasm_bindgen]
pub fn strike_points(pos: &[f32], idx: &[u32], n: usize, seed: u32) -> Vec<f32> {
    let g = tops(pos, idx, false);
    let mut sum = 0.0;
    let mut faces: Vec<(f32, [u32; 3], V)> = Vec::new();
    for t in idx.chunks_exact(3) {
        let (a, b, c) = (at(pos, t[0]), at(pos, t[1]), at(pos, t[2]));
        let mut m = cross(sub(b, a), sub(c, a));
        // (a sheet with one side is struck on the one that is up)
        if m[1] < 0.0 { m = [-m[0], -m[1], -m[2]]; }
        if m[1] < 0.12 * dot(m, m).sqrt() || m[1] < 1e-9 { continue; }
        sum += m[1];
        faces.push((sum, [t[0], t[1], t[2]], unit(m)));
    }
    let mut out = Vec::with_capacity(n * 6);
    let mut d = Dice(seed | 1);
    if faces.is_empty() { return out; }
    for _ in 0..n * 6 {
        if out.len() >= n * 6 { break; }
        let r = d.next() * sum;
        let (_, t, m) = faces[faces.partition_point(|f| f.0 < r).min(faces.len() - 1)];
        let (mut u, mut v) = (d.next(), d.next());
        if u + v > 1.0 { u = 1.0 - u; v = 1.0 - v; }
        let (a, b, c) = (at(pos, t[0]), at(pos, t[1]), at(pos, t[2]));
        let p: V = std::array::from_fn(|k| a[k] + u * (b[k] - a[k]) + v * (c[k] - a[k]));
        let (i, j) = ((((p[0] - g.lo[0]) / g.step[0]) as usize).min(SIDE - 1), (((p[2] - g.lo[2]) / g.step[1]) as usize).min(SIDE - 1));
        let top = g.y[j * SIDE + i];
        if top.is_nan() || p[1] < top - 0.03 - g.step[0].max(g.step[1]) { continue; }
        out.extend([p[0], p[1], p[2], m[0], m[1], m[2]]);
    }
    out
}

/// up to `n` places water drips from: where its underside comes lowest within a hand or so, and round its overhangs' edges; x, y, z each
#[wasm_bindgen]
pub fn drip_points(pos: &[f32], idx: &[u32], n: usize, seed: u32) -> Vec<f32> {
    let g = tops(pos, idx, true);
    let get = |i: isize, j: isize| if i < 0 || j < 0 || i >= SIDE as isize || j >= SIDE as isize { f32::NAN } else { g.y[j as usize * SIDE + i as usize] };
    let mut d = Dice(seed | 1);
    let mut all: Vec<(f32, V)> = Vec::new();
    for j in 0..SIDE as isize { for i in 0..SIDE as isize {
        let y = get(i, j);
        if y.is_nan() { continue; }
        let (mut edge, mut lower) = (0, 0);
        for (a, b) in [(-1, 0), (1, 0), (0, -1), (0, 1), (-2, 0), (2, 0), (0, -2), (0, 2)] {
            let q = get(i + a, j + b);
            if q.is_nan() { edge += 1; } else if q < y - 0.002 { lower += 1; }
        }
        if lower > 1 || (edge == 0 && lower > 0) { continue; }
        let p = [g.lo[0] + (i as f32 + 0.5) * g.step[0], y, g.lo[2] + (j as f32 + 0.5) * g.step[1]];
        // (the outer edges first: what runs down the sides comes to them)
        all.push((d.next() * if edge > 0 { 1.0 } else { 0.35 }, p));
    } }
    all.sort_by(|a, b| b.0.total_cmp(&a.0));
    let apart = ((SIDE * SIDE) as f32 * g.step[0] * g.step[1] / n.max(1) as f32).sqrt() * 0.4;
    let mut out: Vec<f32> = Vec::new();
    for (_, p) in all {
        if out.len() >= n * 3 { break; }
        if out.chunks_exact(3).all(|q| (q[0] - p[0]).hypot(q[2] - p[2]) > apart) { out.extend(p); }
    }
    out
}

/// a mesh's triangles sorted by group: `of` each point's group (a triangle's is its first point's), `groups` of them; first how many indices each has
#[wasm_bindgen]
pub fn by_group(idx: &[u32], of: &[u8], groups: usize) -> Vec<u32> {
    let mut l: Vec<Vec<u32>> = vec![Vec::new(); groups];
    for t in idx.chunks_exact(3) { l[(of[t[0] as usize] as usize).min(groups - 1)].extend(t); }
    l.iter().map(|g| g.len() as u32).chain(l.iter().flatten().copied()).collect()
}

/// a stone about its middle, some `r` m to its sides: a ball cut flat by planes, its edges worn, its faces uneven: the places of the
/// corners of its 5,120 triangles (x, y, z each), then the way each faces
#[wasm_bindgen]
pub fn stone(r: f32, seed: u32) -> Vec<f32> {
    let mut d = Dice(seed | 1);
    let mut dir = |s: f32| { let y = d.next() * 2.0 - 1.0; let a = d.next() * std::f32::consts::TAU; let c = (1.0 - y * y).sqrt(); ([a.cos() * c, y, a.sin() * c], s * d.next()) };
    let cuts: Vec<(V, f32)> = (0..16).map(|_| { let (n, f) = dir(0.3); (n, 0.72 + f) }).collect();
    let lumps: Vec<(V, f32, f32)> = (0..26).map(|k| { let (n, f) = dir(6.283); let w = 3.0 * 1.13f32.powi(k); (n.map(|v| v * w), f, 0.05 / w.powf(0.9)) }).collect();
    let far = |p: V| {
        // (a smooth least of the planes' distances: the edges between two cuts are worn round)
        let k = 26.0;
        let s: f32 = cuts.iter().map(|(n, d)| (-k * d / dot(*n, p).max(0.05)).exp()).sum::<f32>() + (-k * 1.12f32).exp();
        let l = -s.ln() / k;
        l + lumps.iter().map(|(w, f, a)| a * (dot(*w, p) + f).sin()).sum::<f32>()
    };
    let put = |p: V| { let q = unit(p); let l = far(q) * r; [q[0] * l * 1.12, q[1] * l * 0.78, q[2] * l] };
    ball(4, put)
}

/// a ball of 20 triangles cut in four `steps` times, each corner put where `put` has that way out from the middle: the places of the
/// corners of its triangles, then the way each faces
fn ball(steps: usize, put: impl Fn(V) -> V) -> Vec<f32> {
    let g = (1.0 + 5f32.sqrt()) / 2.0;
    let ico: Vec<V> = vec![[-1.0, g, 0.0], [1.0, g, 0.0], [-1.0, -g, 0.0], [1.0, -g, 0.0], [0.0, -1.0, g], [0.0, 1.0, g], [0.0, -1.0, -g], [0.0, 1.0, -g], [g, 0.0, -1.0], [g, 0.0, 1.0], [-g, 0.0, -1.0], [-g, 0.0, 1.0]];
    let mut tri: Vec<[V; 3]> = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].iter().map(|t| t.map(|i: usize| unit(ico[i]))).collect();
    for _ in 0..steps {
        tri = tri.iter().flat_map(|[a, b, c]| {
            let m = |p: &V, q: &V| unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
            let (x, y, z) = (m(a, b), m(b, c), m(c, a));
            [[*a, x, z], [x, *b, y], [z, y, *c], [x, y, z]]
        }).collect();
    }
    let (mut out, mut faces) = (Vec::with_capacity(tri.len() * 18), Vec::with_capacity(tri.len() * 9));
    for t in tri { for p in t {
        // (which way it faces, from the places a little to either side)
        let a = unit(cross(p, if p[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] }));
        let b = cross(p, a);
        let e = 0.012;
        let n = cross(sub(put(std::array::from_fn(|k| p[k] + a[k] * e)), put(std::array::from_fn(|k| p[k] - a[k] * e))), sub(put(std::array::from_fn(|k| p[k] + b[k] * e)), put(std::array::from_fn(|k| p[k] - b[k] * e))));
        let n = unit(if dot(n, p) < 0.0 { [-n[0], -n[1], -n[2]] } else { n });
        out.extend(put(p)); faces.extend(n);
    } }
    out.extend(faces);
    out
}

/// a coconut in its husk lying on its side, about its middle, `r` m to its sides: a little longer than wide, three soft ridges along it,
/// drawn in to the stem's end and dented there. As `stone`, then where each corner is in the picture of one (-1 to 1 about its middle:
/// either half has the whole of it, so there is no seam)
#[wasm_bindgen]
pub fn husk(r: f32, seed: u32) -> Vec<f32> {
    let mut d = Dice(seed | 1);
    let f: [f32; 6] = std::array::from_fn(|_| d.next() * 6.283);
    let put = |p: V| {
        let q = unit(p);
        let (a, side) = (q[2].atan2(q[1]), (1.0 - q[0] * q[0]).max(0.0).sqrt());
        let ridge = 0.035 * (3.0 * a + f[0]).cos() * side * side;
        let rough = 0.008 * (9.0 * q[0] + f[1]).sin() * (4.0 * a + f[2]).sin() * side + 0.005 * (17.0 * q[1] + f[3]).sin() * (15.0 * q[2] + 11.0 * q[0] + f[4]).sin();
        let dent = 0.07 * (-(1.0 - q[0]) / 0.012).exp();
        let l = r * (1.0 + ridge + rough - dent);
        [q[0] * l * if q[0] > 0.0 { 1.2 } else { 1.1 }, q[1] * l * (1.0 - 0.1 * q[0].max(0.0)), q[2] * l * (1.0 - 0.1 * q[0].max(0.0))]
    };
    let mut out = ball(4, put);
    let n = out.len() / 2;
    for i in (0..n).step_by(3) {
        let q = unit([out[i], out[i + 1], out[i + 2]]);
        let (c, l) = (q[2].abs().min(1.0).acos() / std::f32::consts::FRAC_PI_2, q[0].hypot(q[1]).max(1e-6));
        out.extend([q[0] / l * c, q[1] / l * c]);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a table: a top 1 x 1 m at 1 m on a plate of the same size on the floor, and a cube beside them
    fn table() -> (Vec<f32>, Vec<u32>) {
        let mut p = Vec::new(); let mut i = Vec::new();
        for y in [0.0f32, 1.0] { let b = p.len() as u32 / 3; p.extend([0.0, y, 0.0, 1.0, y, 0.0, 1.0, y, 1.0, 0.0, y, 1.0]); i.extend([b, b + 2, b + 1, b, b + 3, b + 2]); }
        (p, i)
    }
    #[test]
    fn rain_strikes_what_the_sky_sees() {
        let (p, i) = table();
        let s = strike_points(&p, &i, 200, 7);
        assert!(s.len() == 1200 && s.chunks_exact(6).all(|q| q[1] > 0.99 && q[4] > 0.99));
        let d = drip_points(&p, &i, 12, 3);
        assert!(d.len() >= 18 && d.chunks_exact(3).all(|q| q[1] < 0.01));
    }
    #[test]
    fn sorted_by_what_they_are_made_of() {
        let (_, i) = table();
        let g = by_group(&i, &[0, 0, 0, 0, 1, 1, 1, 1], 2);
        assert!(g[0] == 6 && g[1] == 6 && g.len() == 14);
    }
    #[test]
    fn a_coconut_is_round() {
        let v = husk(0.1, 3);
        let n = 5120 * 9;
        assert!(v.len() == n * 2 + 5120 * 6);
        for q in v[..n].chunks_exact(3) { let l = dot([q[0], q[1], q[2]], [q[0], q[1], q[2]]).sqrt(); assert!((0.085..0.13).contains(&l), "{l}"); }
        for (q, m) in v[..n].chunks_exact(3).zip(v[n..2 * n].chunks_exact(3)) { assert!(q[0] * m[0] + q[1] * m[1] + q[2] * m[2] > 0.0); }
        assert!(v[2 * n..].iter().all(|u| u.abs() <= 1.0));
    }
    #[test]
    fn a_stone_is_a_stone() {
        let s = stone(0.13, 5);
        assert!(s.len() == 5120 * 18);
        let (p, n) = s.split_at(s.len() / 2);
        let far = p.chunks_exact(3).map(|q| (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]).sqrt()).fold((f32::MAX, 0f32), |a, l| (a.0.min(l), a.1.max(l)));
        println!("{far:?}");
        assert!(far.0 > 0.05 && far.1 < 0.19);
        assert!(p.chunks_exact(3).zip(n.chunks_exact(3)).all(|(q, n)| q.iter().all(|v| v.is_finite()) && q[0] * n[0] + q[1] * n[1] + q[2] * n[2] > 0.0));
    }
}
