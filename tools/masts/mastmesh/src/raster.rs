//! The far pictures: a mast's near mesh drawn from the side (orthographic) at SS times the size and filtered down, so a
//! brace thinner than a texel still adds its share of cover. Each texel: its cover; the mean colour, normal and how
//! much of it is the mast's own steel (what a paint covers) over the samples that hit; empty texels take what is
//! nearest, so filtering never pulls in a colour the mast has not.

pub struct Tri { pub p: [[f32; 3]; 3], pub n: [f32; 3], pub c: [f32; 3], pub st: f32 }
pub const SS: usize = 8;

/// `az`: the way the camera looks at the mast from (radians, 0: from +z, turning towards +x); half width r, height h
/// (from y0). Returns w*h*8: r, g, b, cover, normal xyz (the picture's own right, up, towards the camera), steel
pub fn view(tris: &[Tri], az: f32, r: f32, y0: f32, h: f32, w: usize, ht: usize) -> Vec<f32> {
    let (s, c) = az.sin_cos();
    let (ww, hh) = (w * SS, ht * SS);
    let mut z = vec![f32::MIN; ww * hh];
    let mut id = vec![u32::MAX; ww * hh];
    for (ti, t) in tris.iter().enumerate() {
        // (right = (cos, 0, -sin), towards the camera = (sin, 0, cos))
        let q = t.p.map(|p| [(p[0] * c - p[2] * s + r) / (2.0 * r) * ww as f32, (1.0 - (p[1] - y0) / h) * hh as f32, p[0] * s + p[2] * c]);
        let d = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
        if d.abs() < 1e-9 { continue; }
        let f = |k: usize| (q[0][k].min(q[1][k]).min(q[2][k]), q[0][k].max(q[1][k]).max(q[2][k]));
        let ((x0, x1), (y0, y1)) = (f(0), f(1));
        for y in (y0 - 0.5).ceil().max(0.0) as usize..((y1 - 0.5).floor() + 1.0).clamp(0.0, hh as f32) as usize {
            for x in (x0 - 0.5).ceil().max(0.0) as usize..((x1 - 0.5).floor() + 1.0).clamp(0.0, ww as f32) as usize {
                let (px, py) = (x as f32 + 0.5, y as f32 + 0.5);
                let a = ((q[1][0] - px) * (q[2][1] - py) - (q[2][0] - px) * (q[1][1] - py)) / d;
                let b = ((q[2][0] - px) * (q[0][1] - py) - (q[0][0] - px) * (q[2][1] - py)) / d;
                let e = 1.0 - a - b;
                if a < 0.0 || b < 0.0 || e < 0.0 { continue; }
                let zz = a * q[0][2] + b * q[1][2] + e * q[2][2];
                if zz > z[y * ww + x] { z[y * ww + x] = zz; id[y * ww + x] = ti as u32; }
            }
        }
    }
    let mut o = vec![0f32; w * ht * 8];
    for y in 0..ht { for x in 0..w {
        let a = &mut o[(y * w + x) * 8..(y * w + x) * 8 + 8];
        let mut n = 0.0;
        for j in 0..SS { for i in 0..SS {
            let t = id[(y * SS + j) * ww + x * SS + i];
            if t == u32::MAX { continue; }
            let t = &tris[t as usize];
            n += 1.0;
            let m = [t.n[0] * c - t.n[2] * s, t.n[1], t.n[0] * s + t.n[2] * c];
            let f = if m[2] < 0.0 { -1.0 } else { 1.0 };
            for k in 0..3 { a[k] += t.c[k]; a[4 + k] += m[k] * f; }
            a[7] += t.st;
        } }
        if n > 0.0 { for k in [0, 1, 2, 4, 5, 6, 7] { a[k] /= n; } }
        a[3] = n / (SS * SS) as f32;
    } }
    // the empty texels: grown outwards from the covered ones
    let mut has: Vec<bool> = (0..w * ht).map(|i| o[i * 8 + 3] > 0.0).collect();
    for _ in 0..w.max(ht) {
        let was = has.clone();
        let mut any = false;
        for y in 0..ht as i32 { for x in 0..w as i32 {
            let i = (y * w as i32 + x) as usize;
            if was[i] { continue; }
            let mut s = [0f32; 8]; let mut n = 0.0;
            for (dx, dy) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                let (u, v) = (x + dx, y + dy);
                if u < 0 || v < 0 || u >= w as i32 || v >= ht as i32 { continue; }
                let j = (v * w as i32 + u) as usize;
                if was[j] { n += 1.0; for k in 0..8 { s[k] += o[j * 8 + k]; } }
            }
            if n > 0.0 { for k in 0..8 { if k != 3 { o[i * 8 + k] = s[k] / n; } } has[i] = true; any = true; }
        } }
        if !any { break; }
    }
    o
}
