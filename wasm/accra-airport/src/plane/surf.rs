//! Surfaces for the plane: sheets over rows of points, their normals worked out and creased where they fold, every face turned the way it is said to look; and cushions.
use accra_rooms::{cross, sub, unit, Mesh, P};
use std::f32::consts::{PI, TAU};

/// which way a sheet looks: at a point's height and side (the line down the cabin), away from a point, or along a way
#[derive(Clone, Copy)]
pub enum Look { Axis(f32, f32), From(P), To(P), Way(P) }
pub type Paint = ([u8; 3], u8);
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn turn(c: P, look: Look) -> P { match look { Look::Axis(x, z) => [x - c[0], 0.0, z - c[2]], Look::From(p) => sub(c, p), Look::To(p) => sub(p, c), Look::Way(d) => d } }

/// rows of points, each as long as the first; smooth along the rows' way, and across them but where they fold more than about 35 degrees
pub fn sheet(m: &mut Mesh, rows: &[Vec<P>], look: Look, (col, f): Paint) {
    let (r, c) = (rows.len(), rows[0].len());
    let face = |i: usize, j: usize| -> P {
        let (a, b, d, e) = (rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]);
        let n = unit(cross(sub(d, a), sub(e, b)));
        let mid = [(a[0] + d[0]) * 0.5, (a[1] + d[1]) * 0.5, (a[2] + d[2]) * 0.5];
        if dot(n, turn(mid, look)) < 0.0 { [-n[0], -n[1], -n[2]] } else { n }
    };
    let n: Vec<Vec<P>> = (0..r - 1).map(|i| (0..c - 1).map(|j| face(i, j)).collect()).collect();
    for i in 0..r - 1 { for j in 0..c - 1 {
        let own = n[i][j];
        let corner = |a: usize, b: usize| -> P {
            let mut s = own;
            for (p, q) in [(a as i32 - 1, b as i32 - 1), (a as i32 - 1, b as i32), (a as i32, b as i32 - 1), (a as i32, b as i32)] {
                if p < 0 || q < 0 || p as usize >= r - 1 || q as usize >= c - 1 || (p as usize, q as usize) == (i, j) { continue; }
                let k = n[p as usize][q as usize];
                if dot(k, own) > 0.8 { s = [s[0] + k[0], s[1] + k[1], s[2] + k[2]]; }
            }
            unit(s)
        };
        let q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)];
        let v = q.map(|(a, b)| m.vert(rows[a][b], corner(a, b), col, f));
        let g = cross(sub(rows[i][j + 1], rows[i][j]), sub(rows[i + 1][j + 1], rows[i][j]));
        let g = if dot(g, g) < 1e-14 { cross(sub(rows[i + 1][j + 1], rows[i][j]), sub(rows[i + 1][j], rows[i][j])) } else { g };
        if dot(g, own) > 0.0 { m.idx.extend([v[0], v[1], v[2], v[0], v[2], v[3]]); } else { m.idx.extend([v[0], v[2], v[1], v[0], v[3], v[2]]); }
    } }
}
/// an outline (x, z) drawn out along y, over the places given
pub fn sweep(m: &mut Mesh, prof: &[[f32; 2]], ys: &[f32], look: Look, p: Paint) { sheet(m, &ys.iter().map(|&y| prof.iter().map(|q| [q[0], y, q[1]]).collect()).collect::<Vec<_>>(), look, p); }
/// from a to b in steps no longer than `most`
pub fn steps(a: f32, b: f32, most: f32) -> Vec<f32> { let n = ((b - a).abs() / most).ceil().max(1.0) as usize; (0..=n).map(|i| a + (b - a) * i as f32 / n as f32).collect() }
/// a flat four-cornered piece cut fine enough to carry its light
pub fn flat(m: &mut Mesh, q: [P; 4], most: f32, look: Look, p: Paint) {
    let l = |a: P, b: P| { let d = sub(b, a); dot(d, d).sqrt() };
    let (u, v) = (steps(0.0, 1.0, most / l(q[0], q[1]).max(l(q[3], q[2])).max(1e-3)), steps(0.0, 1.0, most / l(q[0], q[3]).max(l(q[1], q[2])).max(1e-3)));
    let mix = |a: P, b: P, t: f32| -> P { [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
    sheet(m, &v.iter().map(|&t| u.iter().map(|&s| mix(mix(q[0], q[1], s), mix(q[3], q[2], s), t)).collect()).collect::<Vec<_>>(), look, p);
}
/// a box from its two corners, cut fine; `skip` bits: faces left out (1 low x, 2 high x, 4 low y, 8 high y, 16 low z, 32 high z)
pub fn boxed(m: &mut Mesh, a: P, b: P, most: f32, skip: u8, p: Paint) {
    for (k, ax) in [(1u8, 0usize), (2, 0), (4, 1), (8, 1), (16, 2), (32, 2)] {
        if skip & k != 0 { continue; }
        let hi = k & 0b101010 != 0; let (u, v) = ((ax + 1) % 3, (ax + 2) % 3);
        let at = |i: f32, j: f32| -> P { let mut o = [0.0; 3]; o[ax] = if hi { b[ax] } else { a[ax] }; o[u] = a[u] + (b[u] - a[u]) * i; o[v] = a[v] + (b[v] - a[v]) * j; o };
        let mut d = [0.0; 3]; d[ax] = if hi { 1.0 } else { -1.0 };
        flat(m, [at(0., 0.), at(1., 0.), at(1., 1.), at(0., 1.)], most, Look::Way(d), p);
    }
}
/// a cushion: a box gone round. `h` its halves; `e` how square, up and round (1 a ball, 0.2 a box); leant back by `tilt` about x
#[derive(Clone, Copy)]
pub struct Soft { pub c: P, pub h: P, pub e: [f32; 2], pub tilt: f32, pub n: usize, pub k: usize }
pub fn soft(m: &mut Mesh, s: Soft, (col, f): Paint) {
    let g = |v: f32, e: f32| v.signum() * v.abs().powf(e);
    let (st, ct) = s.tilt.sin_cos();
    let lean = |p: P| -> P { [p[0], p[1] * ct + p[2] * st, p[2] * ct - p[1] * st] };
    let base = (m.pos.len() / 3) as u32;
    for i in 0..=s.k { for j in 0..s.n {
        let (a, b) = (-PI * 0.5 + PI * i as f32 / s.k as f32, TAU * (j as f32 + 0.5) / s.n as f32);
        let (sa, ca) = a.sin_cos(); let (sb, cb) = b.sin_cos(); let ca = ca.max(0.0);
        let p = lean([s.h[0] * g(ca, s.e[0]) * g(cb, s.e[1]), s.h[1] * g(ca, s.e[0]) * g(sb, s.e[1]), s.h[2] * g(sa, s.e[0])]);
        let n = lean(unit([g(ca, 2.0 - s.e[0]) * g(cb, 2.0 - s.e[1]) / s.h[0], g(ca, 2.0 - s.e[0]) * g(sb, 2.0 - s.e[1]) / s.h[1], g(sa, 2.0 - s.e[0]) / s.h[2]]));
        m.vert([s.c[0] + p[0], s.c[1] + p[1], s.c[2] + p[2]], n, col, f);
    } }
    let n = s.n as u32;
    for i in 0..s.k as u32 { for j in 0..n {
        let (a, b, c, d) = (base + i * n + j, base + i * n + (j + 1) % n, base + (i + 1) * n + (j + 1) % n, base + (i + 1) * n + j);
        if i > 0 { m.idx.extend([a, b, c]); }
        if i + 1 < s.k as u32 { m.idx.extend([a, c, d]); }
    } }
}
/// a round thing turned about a line from `a` along `d`: how far along, how wide
pub fn turned(m: &mut Mesh, a: P, d: P, prof: &[(f32, f32)], n: usize, p: Paint) {
    let d = unit(d); let u = unit(cross(d, if d[2].abs() > 0.9 { [1.0, 0.0, 0.0] } else { [0.0, 0.0, 1.0] })); let v = cross(d, u);
    let rows: Vec<Vec<P>> = prof.iter().map(|&(t, r)| (0..=n).map(|i| { let (s, c) = (TAU * i as f32 / n as f32).sin_cos(); std::array::from_fn(|k| a[k] + d[k] * t + (u[k] * c + v[k] * s) * r) }).collect()).collect();
    // (the profile runs from the near end over the outside to the far end: what is on its left as it goes is the outside, so a dish looks into itself)
    for w in 0..rows.len() - 1 {
        let ((t0, r0), (t1, r1)) = (prof[w], prof[w + 1]); let (along, out) = (r0 - r1, t1 - t0); let (tm, rm) = (0.5 * (t0 + t1), 0.5 * (r0 + r1));
        let look = if out.abs() < along.abs() * 0.05 { let g = along.signum(); Look::Way([d[0] * g, d[1] * g, d[2] * g]) } else { let t = tm - along / out * rm; let q: P = std::array::from_fn(|k| a[k] + d[k] * t); if out > 0.0 { Look::From(q) } else { Look::To(q) } };
        sheet(m, &rows[w..w + 2], look, p);
    }
}
/// a bar from place to place
pub fn bar(m: &mut Mesh, path: &[P], r: f32, n: usize, p: Paint) {
    for w in path.windows(2) { let d = sub(w[1], w[0]); let l = dot(d, d).sqrt(); turned(m, w[0], d, &[(0.0, 0.0), (0.0, r), (l, r), (l, 0.0)], n, p); }
}
/// a picture off the sheet (its box in 255ths) on four corners: low left, low right, high right, high left as one looks at it
pub fn picture(m: &mut Mesh, q: [P; 4], at: [u8; 4], f: u8) {
    let n = unit(cross(sub(q[1], q[0]), sub(q[3], q[0])));
    let uv = [[at[0], at[3]], [at[2], at[3]], [at[2], at[1]], [at[0], at[1]]];
    let i: Vec<u32> = (0..4).map(|k| m.vert(q[k], n, [uv[k][0], uv[k][1], 0], f)).collect();
    m.idx.extend([i[0], i[1], i[2], i[0], i[2], i[3]]);
}
