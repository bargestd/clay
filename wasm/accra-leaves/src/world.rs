//! The street corner: its ground heights on a grid, and its picture as triangles (position, normal, material).
use crate::math::*;
pub const X0: f32 = -150.0; pub const Z0: f32 = -5.0;
/// the street's grid: 159 m of it, 5 cm a cell
pub const C: f32 = 0.05; pub const NX: usize = 3180; pub const NZ: usize = 220;
/// the street in segments: what is put away and brought back as the simulation's window follows the camera
pub const SC: usize = 30; pub const SEG: f32 = 1.5; pub const NS_: usize = NX / SC;
/// west of the corner the compound wall and its gate repeat every MOD metres; every second one has a tree
pub const MOD: f32 = 8.6;
pub fn fold(x: f32) -> (f32, i32) { if x >= -9.0 { (x, 0) } else { let k = ((-9.0 - x) / MOD).ceil(); (x + k * MOD, k as i32) } }
pub fn trees() -> Vec<f32> { (0..9).map(|i| TREE.0 - i as f32 * MOD * 2.0).filter(|&x| x > X0 + 3.0).collect() }
pub const KERB: f32 = 0.14; const CX: f32 = 3.0; const CR: f32 = 1.7;
/// metres out from the kerb's face (+ on the road)
pub fn road_d(x: f32, z: f32) -> f32 {
    let (qx, qz) = (x - CX + CR, z + CR); let (a, b) = (qx.max(0.0), qz.max(0.0));
    qx.max(qz).min(0.0) + (a * a + b * b).sqrt() - CR
}
pub const TREE: (f32, f32, f32) = (-0.85, -1.08, 0.17);
pub const POLE: (f32, f32, f32) = (1.95, -0.62, 0.12);
/// the compound wall's pieces: x0, x1, z0, z1, height
pub const WALLS: [(f32, f32, f32, f32, f32); 9] = [
    (-9.0, -5.3, -2.5, -2.3, 1.95), (-5.3, -5.1, -3.5, -2.3, 1.95), (-5.3, -2.5, -3.5, -3.42, 1.8), (-2.7, -2.5, -3.5, -2.3, 1.95),
    (-2.7, 0.9, -2.5, -2.3, 1.95), (0.7, 0.9, -5.0, -2.3, 1.95),
    (-5.42, -5.06, -2.54, -2.2, 2.15), (-2.74, -2.38, -2.54, -2.2, 2.15), (0.62, 1.0, -2.6, -2.2, 2.15) ];
pub fn ground(wx: f32, z: f32) -> f32 {
    let (x, k) = fold(wx);
    for w in WALLS.iter() { if x >= w.0 && x < w.1 && z >= w.2 && z < w.3 { return w.4; } }
    if x < 0.7 && z < -2.5 && !(x > -5.1 && x < -2.7 && z > -3.42) { return 1.95; } // inside the compound: closed
    for t in [TREE, POLE] { if k % 2 != 0 { break; } if (x - t.0).hypot(z - t.1) < t.2 { return 3.0; } }
    if road_d(wx, z) < 0.0 { KERB } else { 0.0 }
}

pub struct Mesh { pub v: Vec<f32> }
impl Mesh {
    fn p(&mut self, p: V3, n: V3, m: f32) { self.v.extend_from_slice(&[p.x, p.y, p.z, n.x, n.y, n.z, m]); }
    fn tri(&mut self, a: V3, b: V3, c: V3, m: f32) { let n = (b - a).cross(c - a).norm(); for q in [a, b, c] { self.p(q, n, m); } }
    fn quad(&mut self, a: V3, b: V3, c: V3, d: V3, m: f32) { self.tri(a, b, c, m); self.tri(a, c, d, m); }
    fn boxy(&mut self, a: V3, b: V3, m: f32, top: f32) {
        let q = |x: f32, y: f32, z: f32| v3(x, y, z);
        self.quad(q(a.x, b.y, a.z), q(a.x, b.y, b.z), q(b.x, b.y, b.z), q(b.x, b.y, a.z), top);
        self.quad(q(a.x, a.y, b.z), q(b.x, a.y, b.z), q(b.x, b.y, b.z), q(a.x, b.y, b.z), m);
        self.quad(q(b.x, a.y, a.z), q(a.x, a.y, a.z), q(a.x, b.y, a.z), q(b.x, b.y, a.z), m);
        self.quad(q(a.x, a.y, a.z), q(a.x, a.y, b.z), q(a.x, b.y, b.z), q(a.x, b.y, a.z), m);
        self.quad(q(b.x, a.y, b.z), q(b.x, a.y, a.z), q(b.x, b.y, a.z), q(b.x, b.y, b.z), m);
    }
    /// a smooth sheet f(u, v) -> point; `m` gives each face's material
    fn sheet(&mut self, nu: usize, nv: usize, f: &dyn Fn(f32, f32) -> V3, m: &dyn Fn(f32, f32) -> f32) {
        let e = 0.004; let nrm = |u: f32, v: f32| { let n = (f(u, (v + e).min(1.0)) - f(u, (v - e).max(0.0))).cross(f((u + e).min(1.0), v) - f((u - e).max(0.0), v)); n.norm() };
        for i in 0..nu { for j in 0..nv {
            let (u0, u1, v0, v1) = (i as f32 / nu as f32, (i + 1) as f32 / nu as f32, j as f32 / nv as f32, (j + 1) as f32 / nv as f32);
            let mt = m((u0 + u1) * 0.5, (v0 + v1) * 0.5);
            for (u, v) in [(u0, v0), (u0, v1), (u1, v1), (u0, v0), (u1, v1), (u1, v0)] { self.p(f(u, v), nrm(u, v), mt); }
        } }
    }
    /// a tapering limb
    fn limb(&mut self, a: V3, b: V3, ra: f32, rb: f32, n: usize, m: f32) {
        let d = (b - a).norm(); let s = if d.y.abs() > 0.9 { v3(1.0, 0.0, 0.0) } else { v3(0.0, 1.0, 0.0) }; let x = d.cross(s).norm(); let y = d.cross(x);
        for i in 0..n { let (p, q) = (i as f32 / n as f32 * 6.28319, (i + 1) as f32 / n as f32 * 6.28319);
            let (u, w) = (x * p.cos() + y * p.sin(), x * q.cos() + y * q.sin());
            for (pt, nn) in [(a + u * ra, u), (b + u * rb, u), (b + w * rb, w), (a + u * ra, u), (b + w * rb, w), (a + w * ra, w)] { self.p(pt, nn, m); } }
    }
}
/// materials: 0 asphalt 1 paving 2 kerb 3 wall 4 coping 5 tree pit 6 bark 7 pole 8 gate 9 far ground
pub fn street() -> Mesh {
    let mut m = Mesh { v: vec![] };
    let q = |x: f32, y: f32, z: f32| v3(x, y, z);
    m.quad(q(-260.0, 0.0, -60.0), q(-260.0, 0.0, 60.0), q(90.0, 0.0, 60.0), q(90.0, 0.0, -60.0), 0.0);
    // the pavement: its outline along the kerb's face, round the corner
    let mut o: Vec<(f32, f32)> = vec![(-230.0, 0.0)]; let n = 22;
    for i in 0..=n { let a = (1.0 - i as f32 / n as f32) * 1.5708; o.push((CX - CR + CR * a.cos(), -CR + CR * a.sin())); }
    o.push((CX, -30.0));
    let mut inn = o.clone(); // 14 cm in
    for (i, p) in o.iter().enumerate() { let a = if i == 0 { 1.5708 } else if i > n + 1 { 0.0 } else { (1.0 - (i - 1) as f32 / n as f32) * 1.5708 }; inn[i] = (p.0 - 0.14 * a.cos(), p.1 - 0.14 * a.sin()); }
    for i in 0..o.len() - 1 {
        let (a, b, c, d) = (o[i], o[i + 1], inn[i + 1], inn[i]);
        let na = v3(a.0 - d.0, 0.0, a.1 - d.1).norm(); let nb = v3(b.0 - c.0, 0.0, b.1 - c.1).norm();
        let bv = 0.018; // its worn edge
        let up = v3(0.0, 1.0, 0.0); let ba = (na + up).norm(); let bb = (nb + up).norm();
        for (p, nn) in [(q(a.0, 0.0, a.1), na), (q(b.0, 0.0, b.1), nb), (q(b.0, KERB - bv, b.1), nb), (q(a.0, 0.0, a.1), na), (q(b.0, KERB - bv, b.1), nb), (q(a.0, KERB - bv, a.1), na)] { m.p(p, nn, 2.0); }
        let (a2, b2) = ((a.0 - na.x * bv, a.1 - na.z * bv), (b.0 - nb.x * bv, b.1 - nb.z * bv));
        for (p, nn) in [(q(a.0, KERB - bv, a.1), ba), (q(b.0, KERB - bv, b.1), bb), (q(b2.0, KERB, b2.1), bb), (q(a.0, KERB - bv, a.1), ba), (q(b2.0, KERB, b2.1), bb), (q(a2.0, KERB, a2.1), ba)] { m.p(p, nn, 2.0); }
        m.quad(q(a2.0, KERB, a2.1), q(b2.0, KERB, b2.1), q(c.0, KERB, c.1), q(d.0, KERB, d.1), 2.0);
        let hub = (CX - CR - 3.0, -CR - 3.0);
        m.tri(q(d.0, KERB, d.1), q(c.0, KERB, c.1), q(hub.0, KERB, hub.1), 1.0);
    }
    m.tri(q(-230.0, KERB, -0.14), q(CX - CR - 3.0, KERB, -CR - 3.0), q(-230.0, KERB, -8.0), 1.0);
    let mods = ((-9.0 - X0) / MOD) as i32;
    for k in 0..=mods { let off = -(k as f32) * MOD; for (i, w) in WALLS.iter().enumerate() {
        if k > 0 && (i == 5 || i == 8) { continue; }
        let x0 = w.0 + off; let x1 = if k > 0 && i == 4 { -0.4 + off } else { w.1 + off }; let z0 = if i == 5 { -30.0 } else { w.2 };
        let gate = i == 2;
        m.boxy(q(x0, KERB, z0), q(x1, w.4, w.3), if gate { 8.0 } else { 3.0 }, if gate { 8.0 } else { 4.0 });
        if !gate { let o = if i > 5 { 0.05 } else { 0.035 }; m.boxy(q(x0 - o, w.4, z0 - o), q(x1 + o, w.4 + 0.06, w.3 + o), 4.0, 4.0); }
    } }
    // the trees: each trunk flared at its foot, and its limbs
    for (n, tx) in trees().into_iter().enumerate() { let (tr, tz) = ((tx, TREE.1, TREE.2), TREE.1); let (py, sd) = if n == 0 { (14, 18) } else { (5, 8) };
        m.quad(q(tx - 0.5, KERB + 0.004, tz - 0.5), q(tx - 0.5, KERB + 0.004, tz + 0.5), q(tx + 0.5, KERB + 0.004, tz + 0.5), q(tx + 0.5, KERB + 0.004, tz - 0.5), 5.0);
        for k in 0..py { let f = |t: f32| { let y = KERB + t * 2.7; let r = tr.2 * (1.0 + 0.9 * (-t * 9.0).exp() - 0.35 * t); (v3(tr.0 + 0.10 * (t * 3.0).sin(), y, tr.1 + 0.12 * t * t), r) };
            let (a, b) = (f(k as f32 / py as f32), f((k + 1) as f32 / py as f32)); m.limb(a.0, b.0, a.1, b.1, sd, 6.0); }
        for (a, b, ra, rb) in limbs() { if n > 0 && rb < 0.01 { continue; } let o = v3(tx - TREE.0, 0.0, 0.0); m.limb(a + o, b + o, ra, rb, if n == 0 { 6 } else { 4 }, 6.0); }
    }
    m.limb(v3(POLE.0, KERB, POLE.1), v3(POLE.0, 9.0, POLE.1), POLE.2, 0.09, 4, 7.0);
    m
}
pub fn limbs() -> Vec<(V3, V3, f32, f32)> {
    let mut r = Rng(0x51ed); let top = v3(TREE.0 + 0.014, KERB + 2.7, TREE.1 + 0.12); let mut out = vec![];
    for i in 0..6 { let a = i as f32 * 1.0472 + r.s() * 0.3; let mut p = top; let mut d = v3(a.cos(), 0.75 + r.s() * 0.2, a.sin()).norm(); let mut rad = 0.075;
        for k in 0..4 { let l = 0.75 - 0.08 * k as f32; let e = p + d * l; out.push((p, e, rad, rad * 0.72)); 
            for _ in 0..2 { let dd = (d + v3(r.s(), r.s() * 0.5, r.s()) * 0.9).norm(); out.push((e, e + dd * r.r(0.4, 0.75), rad * 0.4, 0.006)); }
            p = e; rad *= 0.72; d = (d + v3(r.s() * 0.45, r.s() * 0.25 - 0.08, r.s() * 0.45)).norm(); } }
    out
}

/// Vehicles, front at +x, middle at 0. Materials: 20 body 21 glass 22 tyre 23 trim 24 the taxi's orange wings 25 lamp 26 tail lamp 27 load
/// (length, width, height, how much of the air it shoves at leaf height, wake strength)
pub const CARS: [(f32, f32, f32, f32, f32); 4] = [(4.4, 1.74, 1.46, 0.82, 2.9), (5.2, 1.86, 2.25, 0.86, 3.1), (7.6, 2.35, 3.1, 0.92, 3.5), (2.0, 0.6, 1.1, 0.74, 2.8)];
pub fn car(kind: usize) -> Mesh {
    let mut m = Mesh { v: vec![] }; let (l, w, h, _, _) = CARS[kind]; let hl = l * 0.5;
    let lerp = |t: &[(f32, f32)], x: f32| -> f32 { for k in 1..t.len() { if x <= t[k].0 { let a = (x - t[k - 1].0) / (t[k].0 - t[k - 1].0); return mix(t[k - 1].1, t[k].1, mix(a, a * a * (3.0 - 2.0 * a), 0.35)); } } t[t.len() - 1].1 };
    let wheel = |m: &mut Mesh, x: f32, r: f32, t: f32, z: f32| { for s in [-1.0f32, 1.0] { let zc = z * s; let (a, b) = (v3(x, r, zc - t * 0.5 * s), v3(x, r, zc + t * 0.5 * s)); m.limb(a, b, r, r, 22, 22.0);
        for i in 0..22 { let (p, q) = (i as f32 / 22.0 * 6.28319, (i + 1) as f32 / 22.0 * 6.28319); let e = |a: f32, rr: f32, o: f32| v3(x + a.cos() * rr, r + a.sin() * rr, b.z + o * s);
            let n = v3(0.0, 0.0, s); for (pt, mt) in [(e(p, r, 0.0), 22.0), (e(q, r, 0.0), 22.0), (e(q, r * 0.62, 0.004), 22.0), (e(p, r, 0.0), 22.0), (e(q, r * 0.62, 0.004), 22.0), (e(p, r * 0.62, 0.004), 22.0)] { m.p(pt, n, mt); }
            for pt in [e(p, r * 0.62, 0.006), e(q, r * 0.62, 0.006), e(0.0, 0.0, 0.02)] { m.p(pt, n, 23.0); } } } };
    if kind == 3 { // an okada and its rider
        wheel(&mut m, 0.65, 0.29, 0.09, 0.0); wheel(&mut m, -0.62, 0.29, 0.1, 0.0);
        m.limb(v3(0.65, 0.29, 0.0), v3(0.42, 0.95, 0.0), 0.035, 0.035, 8, 23.0); m.limb(v3(0.42, 0.95, -0.32), v3(0.42, 0.95, 0.32), 0.018, 0.018, 6, 22.0);
        m.limb(v3(-0.6, 0.72, 0.0), v3(0.42, 0.78, 0.0), 0.10, 0.13, 12, 20.0); m.limb(v3(-0.35, 0.36, 0.0), v3(0.28, 0.36, 0.0), 0.14, 0.14, 12, 23.0);
        m.limb(v3(-0.2, 0.8, 0.0), v3(0.02, 1.32, 0.0), 0.17, 0.19, 14, 27.0); m.limb(v3(0.05, 1.38, 0.0), v3(0.09, 1.62, 0.0), 0.13, 0.11, 14, 22.0);
        for s in [-1.0f32, 1.0] { m.limb(v3(0.0, 1.25, 0.2 * s), v3(0.4, 0.97, 0.28 * s), 0.055, 0.045, 8, 27.0); m.limb(v3(-0.15, 0.82, 0.12 * s), v3(0.22, 0.72, 0.2 * s), 0.085, 0.07, 8, 23.0); m.limb(v3(0.22, 0.72, 0.2 * s), v3(0.02, 0.34, 0.17 * s), 0.07, 0.05, 8, 23.0); }
        return m;
    }
    let (wr, wx0, wx1, sill) = match kind { 0 => (0.31, 1.32, -1.3, 0.2), 1 => (0.34, 1.72, -1.5, 0.26), _ => (0.46, 2.65, -2.1, 0.42) };
    // the body below the windows: half widths and top heights along it, its section a rounded box
    let belt: Vec<(f32, f32)> = match kind { 0 => vec![(-hl, 0.72), (-hl + 0.12, 0.95), (-hl + 0.9, 0.98), (0.7, 0.93), (1.3, 0.86), (hl - 0.15, 0.68), (hl, 0.52)], 1 => vec![(-hl, 1.16), (1.2, 1.16), (hl - 0.55, 1.08), (hl - 0.12, 0.94), (hl, 0.82)], _ => vec![(-hl, 1.05), (1.9, 1.05), (2.0, 1.45), (hl - 0.1, 1.45), (hl, 1.3)] };
    let (bl0, bl1) = (-hl, hl);
    let sect = |x: f32, v: f32, y0: f32, y1: f32, hw: f32, ex: f32| { let a = (v - 0.25) * 6.28319; let (s, c) = a.sin_cos(); let f = |q: f32| q.signum() * q.abs().powf(2.0 / ex); v3(x, (y0 + y1) * 0.5 + f(s) * (y1 - y0) * 0.5, f(c) * hw) };
    let nose = |x: f32| { let e = ((x.abs() - (hl - 0.5)) / 0.5).max(0.0); 1.0 - 0.16 * e * e };
    let body = |u: f32, v: f32| { let x = mix(bl0, bl1, u); sect(x, v, sill, lerp(&belt, x), w * 0.5 * nose(x), 7.0) };
    let wings = move |u: f32, v: f32| -> f32 { let x = mix(bl0, bl1, u); let side = (v > 0.12 && v < 0.42) || (v > 0.58 && v < 0.88);
        for wx in [wx0, wx1] { let y = sill + 0.25 - wr; if side && (x - wx).hypot(y) < wr + 0.12 && (v < 0.2 || v > 0.8) { return 22.0; } }
        if kind == 0 && (x > wx0 - 0.42 || x < wx1 + 0.42) { 24.0 } else if !(0.1..=0.9).contains(&v) { 23.0 } else { 20.0 } };
    if kind < 2 {
        m.sheet(56, 36, &body, &wings);
        for e in [0.0f32, 1.0] { let x = mix(bl0, bl1, e); let c = v3(x, (sill + lerp(&belt, x)) * 0.5, 0.0); for j in 0..36 { let (a, b) = (body(e, j as f32 / 36.0), body(e, (j + 1) as f32 / 36.0)); if e > 0.5 { m.tri(c, a, b, 23.0) } else { m.tri(c, b, a, 23.0) } } }
        // the cabin
        let (g0, g1, roof): (f32, f32, Vec<(f32, f32)>) = if kind == 0 { (-1.75, 1.15, vec![(-1.75, 0.96), (-1.1, 1.36), (-0.5, h), (0.15, h - 0.03), (1.15, 0.92)]) } else { (-hl + 0.03, hl - 0.42, vec![(-hl + 0.03, 2.05), (-hl + 0.22, h - 0.04), (0.0, h), (1.0, h - 0.04), (1.3, h - 0.12), (hl - 0.42, 1.04)]) };
        let cab = |u: f32, v: f32| { let x = mix(g0, g1, u); let top = lerp(&roof, x); let mut p = sect(x, v, 0.7, top, w * 0.5 - 0.03, 6.0); let k = ((p.y - 0.9) / (h - 0.9)).max(0.0); p.z *= 1.0 - 0.17 * k; p };
        let pill: Vec<f32> = if kind == 0 { vec![0.31, 0.62] } else { vec![0.02, 0.27, 0.52, 0.765] };
        let gl = |u: f32, v: f32| -> f32 { let p = { let x = mix(g0, g1, u); let top = lerp(&roof, x); sect(x, v, 0.7, top, 1.0, 6.0) }; let side = p.z.abs() > 0.8; let x01 = u;
            if side { if p.y > h - 0.14 || p.y < belt_y(kind) + 0.03 || pill.iter().any(|q| (x01 - q).abs() < 0.013) || !(0.05..=0.9).contains(&x01) { 20.0 } else { 21.0 } }
            else if p.y > 0.95 { let slope = if kind == 0 { !(0.27..=0.63).contains(&x01) && p.y < h - 0.02 } else { x01 > 0.80 }; if slope && p.z.abs() < 0.86 { 21.0 } else { 20.0 } } else { 20.0 } };
        m.sheet(64, 48, &cab, &gl);
        if kind == 1 { let x = -hl + 0.028; m.quad(v3(x, 1.2, -0.7), v3(x, 1.2, 0.7), v3(x, 1.95, 0.6), v3(x, 1.95, -0.6), 21.0); for i in 0..3 { let z = (i as f32 - 1.0) * 0.6; m.limb(v3(-2.2, h + 0.05, z), v3(0.9, h + 0.05, z), 0.015, 0.015, 5, 23.0); } m.boxy(v3(-2.0, h + 0.05, -0.6), v3(-0.5, h + 0.42, 0.55), 27.0, 27.0); }
        if kind == 0 { m.boxy(v3(-0.5, h - 0.01, -0.28), v3(-0.34, h + 0.12, 0.28), 25.0, 24.0); }
    } else {
        m.boxy(v3(1.9, sill, -1.08), v3(hl - 0.05, 1.5, 1.08), 20.0, 20.0);
        let cab = |u: f32, v: f32| { let x = mix(1.95, hl, u); let top = if x > hl - 0.6 { 2.35 - (x - hl + 0.6) * 1.1 } else { 2.4 }; sect(x, v, 1.1, top, 1.1, 8.0) };
        m.sheet(14, 40, &cab, &|u, v| { let p = sect(0.0, v, 1.1, 2.4, 1.1, 8.0); if p.z.abs() > 1.0 && p.y > 1.55 && p.y < 2.15 && u > 0.2 && u < 0.78 { 21.0 } else { 20.0 } });
        m.quad(v3(hl + 0.005, 1.5, 0.95), v3(hl + 0.005, 1.5, -0.95), v3(hl - 0.42, 2.18, -0.9), v3(hl - 0.42, 2.18, 0.9), 21.0);
        m.boxy(v3(hl - 0.05, 0.4, -1.1), v3(hl + 0.02, 1.5, 1.1), 23.0, 23.0);
        m.boxy(v3(-hl, 0.72, -0.5), v3(2.0, 0.95, 0.5), 23.0, 23.0);
        m.boxy(v3(-hl, 0.95, -w * 0.5), v3(1.75, 2.15, w * 0.5), 27.0, 23.0);
        for i in 0..7 { let x = -hl + 0.1 + i as f32 * 0.88; for s in [-1.0f32, 1.0] { m.boxy(v3(x - 0.04, 0.95, s * w * 0.5 - 0.03), v3(x + 0.04, 2.2, s * w * 0.5 + 0.03), 20.0, 20.0); } }
        let load = |u: f32, v: f32| { let (x, z) = (mix(-hl + 0.1, 1.7, u), mix(1.05, -1.05, v)); v3(x, 2.0 + 0.95 * ((u * 3.14159).sin() * (v * 3.14159).sin()).powf(0.6) + 0.1 * (fbm(x * 3.0, z * 3.0, 4) - 0.5), z) };
        m.sheet(24, 12, &load, &|_, _| 27.5);
    }
    let z = w * 0.5 - 0.03; wheel(&mut m, wx0, wr, 0.2, z - 0.08); wheel(&mut m, wx1, wr, if kind == 2 { 0.4 } else { 0.2 }, z - if kind == 2 { 0.2 } else { 0.08 });
    for s in [-1.0f32, 1.0] { let y = match kind { 0 => 0.58, 1 => 0.75, _ => 0.85 }; let zz = s * (w * 0.5 - 0.32); m.boxy(v3(hl - 0.12, y - 0.07, zz - 0.15), v3(hl + 0.015, y + 0.07, zz + 0.15), 25.0, 25.0); m.boxy(v3(-hl - 0.012, y + 0.05, zz - 0.12), v3(-hl + 0.1, y + 0.2, zz + 0.12), 26.0, 26.0); }
    m
}
fn belt_y(kind: usize) -> f32 { if kind == 0 { 0.95 } else { 1.14 } }
