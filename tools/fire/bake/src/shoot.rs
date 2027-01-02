//! A moment of the fluid as a picture from the front (along z): how thick, how hot, how it moves, and how much light gets to what is seen from each of six sides.
use crate::{par::{par, P}, sim::{Sim, V4}};

/// what a frame shows of the box: its middle and how far across (m)
#[derive(Clone, Copy, Debug)]
pub struct Window { pub x: f32, pub y: f32, pub w: f32, pub h: f32 }
pub struct Look {
    /// how much one of soot hides a metre, one of flame, and how deep light goes into it beside what is seen through it
    pub soot: f32, pub flame: f32, pub light: f32,
    /// where flame begins and is full
    pub hot: [f32; 2],
}
pub struct Pic { pub w: usize, pub h: usize, /** right, top, back, alpha */ pub a: Vec<V4>, /** left, bottom, front, heat */ pub b: Vec<V4>, /** m/s across and up, weight */ pub v: Vec<[f32; 3]> }

/// where the gas is: its left, right, bottom and top, all but the last thin wisps of it
pub fn extent(s: &Sim, look: &Look) -> Option<[f32; 4]> {
    let [nx, ny, nz] = s.n; let (mut cx, mut cy) = (vec![0f64; nx], vec![0f64; ny]);
    for z in (0..nz).step_by(2) { for y in 0..ny { for x in 0..nx { let d = thick(&s.q[(z * ny + y) * nx + x], look).min(2.0) as f64; if d > 0.05 { cx[x] += d; cy[y] += d; } } } }
    let ends = |c: &[f64]| -> Option<(f32, f32)> { let all: f64 = c.iter().sum(); if all <= 0.0 { return None; } let (mut a, mut lo, mut hi) = (0.0, 0, c.len()); for (i, v) in c.iter().enumerate() { a += v; if a < all * 0.003 { lo = i; } if a < all * 0.997 { hi = i + 1; } } Some((lo as f32 * s.h, (hi + 1) as f32 * s.h)) };
    let (x, y) = (ends(&cx)?, ends(&cy)?);
    Some([x.0, x.1, y.0, y.1])
}
#[inline] fn flame(q: &V4, l: &Look) -> f32 { ((q[0] - l.hot[0]) / (l.hot[1] - l.hot[0])).clamp(0.0, 1.0) }
#[inline] fn thick(q: &V4, l: &Look) -> f32 { q[1].max(0.0) * l.soot + flame(q, l) * l.flame }

pub fn shoot(s: &Sim, win: Window, w: usize, h: usize, look: &Look, top_only: bool) -> Pic {
    let [nx, ny, nz] = s.n; const D: usize = 2; let (lx, ly, lz) = (nx / D, ny / D, nz / D); let dh = s.h * D as f32;
    // the light's way in from six sides, on a grid half as fine
    let mut den = vec![0f32; lx * ly * lz];
    { let p = P(den.as_mut_ptr()); par(lz, |z| { let p = &p; for y in 0..ly { for x in 0..lx { let mut a = 0.0; for k in 0..D * D * D { let (i, j, l) = (x * D + k % D, y * D + k / D % D, z * D + k / D / D); a += thick(&s.q[(l * ny + j) * nx + i], look); } unsafe { *p.0.add((z * ly + y) * lx + x) = a / (D * D * D) as f32 * look.light; } } } }); }
    let mut lit = vec![[0f32; 6]; lx * ly * lz];
    { let p = P(lit.as_mut_ptr()); let den = &den; let at = |x: usize, y: usize, z: usize| (z * ly + y) * lx + x;
      let run = |side: usize, n: usize, idx: &dyn Fn(usize) -> usize, p: &P<[f32; 6]>| { for dir in 0..2 { let mut t = 0f32; for k in 0..n { let i = idx(if dir == 0 { n - 1 - k } else { k }); let d = den[i] * dh; t += d * 0.5; unsafe { (*p.0.add(i))[side * 2 + dir] = t; } t += d * 0.5; } } };
      par(lz, |z| { let p = &p; for y in 0..ly { run(0, lx, &|k| at(k, y, z), p); } for x in 0..lx { run(1, ly, &|k| at(x, k, z), p); } });
      par(ly, |y| { let p = &p; for x in 0..lx { run(2, lz, &|k| at(x, y, k), p); } }); }
    // what light is left after so much: mostly straight on, some that was thrown about on the way and gets deeper
    let through = |t: f32| 0.72 * (-t).exp() + 0.28 * (-t * 0.22).exp();
    let (mut a, mut b, mut v) = (vec![[0f32; 4]; w * h], vec![[0f32; 4]; w * h], vec![[0f32; 3]; w * h]);
    let (pa, pb, pv) = (P(a.as_mut_ptr()), P(b.as_mut_ptr()), P(v.as_mut_ptr())); let lit = &lit;
    par(h, |j| { let (pa, pb, pv) = (&pa, &pb, &pv);
        for i in 0..w {
            // (four rays a point, its own share each)
            let (mut sa, mut sb, mut sv) = ([0f32; 4], [0f32; 4], [0f32; 3]);
            for sub in 0..4 {
                let px = win.x + ((i as f32 + 0.25 + 0.5 * (sub % 2) as f32) / w as f32 - 0.5) * win.w; let py = win.y + (0.5 - (j as f32 + 0.25 + 0.5 * (sub / 2) as f32) / h as f32) * win.h;
                let (gx, gy) = (px / s.h - 0.5, py / s.h - 0.5);
                if gx < 0.0 || gy < 0.0 || gx >= (nx - 1) as f32 || gy >= (ny - 1) as f32 { continue; }
                let (x0, y0) = (gx as usize, gy as usize); let (fx, fy) = (gx - x0 as f32, gy - y0 as f32);
                let (hx, hy) = (((gx + 0.5) / D as f32 - 0.5).clamp(0.0, (lx - 1) as f32 - 0.001), ((gy + 0.5) / D as f32 - 0.5).clamp(0.0, (ly - 1) as f32 - 0.001)); let (hx0, hy0) = (hx as usize, hy as usize); let (hfx, hfy) = (hx - hx0 as f32, hy - hy0 as f32);
                let mut left = 1f32;
                // (the eye is at +z)
                for z in (0..nz).rev() {
                    let g = |x: usize, y: usize| &s.q[(z * ny + y) * nx + x];
                    let (c0, c1, c2, c3) = (g(x0, y0), g(x0 + 1, y0), g(x0, y0 + 1), g(x0 + 1, y0 + 1));
                    if c0[1] + c1[1] + c2[1] + c3[1] + c0[0] + c1[0] + c2[0] + c3[0] < 0.02 { continue; }
                    let (w0, w1, w2, w3) = ((1.0 - fx) * (1.0 - fy), fx * (1.0 - fy), (1.0 - fx) * fy, fx * fy);
                    let q: V4 = [c0[0] * w0 + c1[0] * w1 + c2[0] * w2 + c3[0] * w3, c0[1] * w0 + c1[1] * w1 + c2[1] * w2 + c3[1] * w3, 0.0, 0.0];
                    let d = thick(&q, look); if d < 0.003 { continue; }
                    let o = 1.0 - (-d * s.h).exp(); let k = left * o;
                    let hz = z / D; let l = |x: usize, y: usize| &lit[(hz * ly + y) * lx + x]; let (l0, l1, l2, l3) = (l(hx0, hy0), l(hx0 + 1, hy0), l(hx0, hy0 + 1), l(hx0 + 1, hy0 + 1));
                    let (u0, u1, u2, u3) = ((1.0 - hfx) * (1.0 - hfy), hfx * (1.0 - hfy), (1.0 - hfx) * hfy, hfx * hfy);
                    let t = |c: usize| through(l0[c] * u0 + l1[c] * u1 + l2[c] * u2 + l3[c] * u3);
                    // right +x (0), left (1), top +y (2), bottom (3), front +z (4), back (5)
                    sa[0] += k * t(0); sb[0] += k * t(1); sa[1] += k * t(2); sb[1] += k * t(3); sb[2] += k * t(4); sa[2] += k * t(5);
                    let f = flame(&q, look); let fd = f * look.flame; sb[3] += k * (fd / d) * (0.25 + 0.75 * f) * (q[0] / 1.1).min(1.25);
                    let u = &s.u[(z * ny + y0) * nx + x0]; sv[0] += k * u[0]; sv[1] += k * u[1]; sv[2] += k;
                    left *= 1.0 - o; if left < 0.004 { break; }
                }
                sa[3] += 1.0 - left;
            }
            for e in &mut sa { *e *= 0.25; } for e in &mut sb { *e *= 0.25; }
            let o = sa[3].max(1e-4);
            // (what still reaches the frame's edge ends softly there)
            let e = { let f = |i: usize, n: usize| ((i.min(n - 1 - i) as f32 + 0.5) / n as f32 / 0.045).min(1.0); let k = f(i, w) * if top_only { f(j.min(h / 2), h) } else { f(j, h) }; k * k * (3.0 - 2.0 * k) };
            sa[3] *= e; sb[3] *= e; sv[2] *= e;
            unsafe { *pa.0.add(j * w + i) = [sa[0] / o, sa[1] / o, sa[2] / o, sa[3]]; *pb.0.add(j * w + i) = [sb[0] / o, sb[1] / o, sb[2] / o, sb[3]]; let m = (sv[2] / e.max(1e-4)).max(1e-5); *pv.0.add(j * w + i) = [sv[0] / m, sv[1] / m, sv[2] * 0.25]; }
        }
    });
    Pic { w, h, a, b, v }
}
/// colours carried out of what is seen into what is not, so a smooth read at its edge does not bring in black
pub fn spread(p: &mut Pic) {
    let (w, h) = (p.w, p.h); let mut known: Vec<bool> = p.a.iter().map(|v| v[3] > 0.02).collect();
    for _ in 0..12 { let was = known.clone(); for y in 0..h { for x in 0..w { let i = y * w + x; if was[i] { continue; }
        let (mut a, mut b, mut v, mut n) = ([0f32; 3], [0f32; 3], [0f32; 2], 0f32);
        for (dx, dy) in [(-1i32, 0i32), (1, 0), (0, -1), (0, 1), (1, 1), (-1, -1), (1, -1), (-1, 1)] { let (u, t) = (x as i32 + dx, y as i32 + dy); if u < 0 || t < 0 || u >= w as i32 || t >= h as i32 { continue; } let j = t as usize * w + u as usize; if was[j] { for k in 0..3 { a[k] += p.a[j][k]; b[k] += p.b[j][k]; } v[0] += p.v[j][0]; v[1] += p.v[j][1]; n += 1.0; } }
        if n > 0.0 { for k in 0..3 { p.a[i][k] = a[k] / n; p.b[i][k] = b[k] / n; } p.v[i][0] = v[0] / n; p.v[i][1] = v[1] / n; known[i] = true; } } } }
    for i in 0..w * h { if !known[i] { for k in 0..3 { p.a[i][k] = 0.45; p.b[i][k] = 0.45; } p.v[i] = [0.0; 3]; } }
}
