//! The station's platform, which follows its line: its paving, edge and back, the slopes at its ends, and past the building the rail along its back, lamp posts, benches, names and beds.
//! In the station's own finishes (station.rs `f`). Beside the building its light is the building's own picture's (`slab`: where the 56 m by it lie in it); past that, the open sky's and
//! its lamp posts'. Made when the station is put down or its line moves; nothing a frame.
use crate::{solid::{add, mul, unit, V3}, station::{bench, f, post, Part, BROWN, C, GROUND, HX, STONE, TERR, Y0, YELLOW}, way::RailWay};
use wasm_bindgen::prelude::*;
/// half of what the picture holds of it
const NEAR: f32 = 28.0;
#[wasm_bindgen] pub struct Stage { p: Vec<f32>, n: Vec<i8>, c: Vec<u8>, t: Vec<u16>, l: Vec<u8>, i: Vec<u32>, lamps: Vec<f32>, beds: Vec<f32> }
struct Lay<'a> { way: &'a RailWay, mid: f64, side: f64, gap: f64, o: [f64; 2], z: Box<dyn Fn(f64) -> f32 + 'a> }
impl Lay<'_> {
    /// the station's own x (along, the building's middle 0), y (from the edge) and z (from its top): where that is from its middle (east, north, up), and the ways x and y run there
    fn at(&self, x: f32, y: f32, z: f32) -> (V3, V3, V3) { let s = self.mid - self.side * x as f64; let p = self.way.place(s); let (sn, cs) = p[2].sin_cos(); let d = self.gap + y as f64; let k = self.side;
        ([(p[0] + k * d * sn - self.o[0]) as f32, (p[1] - k * d * cs - self.o[1]) as f32, z + (self.z)(s)], [(-k * cs) as f32, (-k * sn) as f32, 0.0], [(k * sn) as f32, (-k * cs) as f32, 0.0]) }
}
#[wasm_bindgen]
impl Stage {
    /// `mid`: how far along the line its middle is; `half` its length, `wide` its width past the building; `side` 1 right of the line, -1 left; `rails`: the rails' top every 2 m, less the
    /// station's own level
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(way: &RailWay, mid: f64, half: f32, side: f64, gap: f64, wide: f32, rails: &[f32], east: f64, north: f64, slab: &[f32]) -> Stage {
        let z = |s: f64| { let k = (s / 2.0).clamp(0.0, rails.len() as f64 - 1.000001).max(0.0); let i = k as usize; let j = (i + 1).min(rails.len() - 1); rails[i] + (rails[j] - rails[i]) * (k - i as f64) as f32 };
        let lay = Lay { way, mid, side, gap, o: [east, north], z: Box::new(z) }; let mut o = Stage { p: vec![], n: vec![], c: vec![], t: vec![], l: vec![], i: vec![], lamps: vec![], beds: vec![] }; let half = half.max(NEAR + 4.0);
        // where posts, benches, names and beds stand past the building
        let mut posts = vec![]; let mut x = 30.0; while x < half - 1.0 { posts.extend([-x, x]); x += 24.0; }
        for p in &posts { o.lamps.extend([*p, wide - 1.45, 5.0]); }
        let night = |x: f32, y: f32, strips: bool| { let mut e = 0.0f32; if strips { for p in [-17.5f32, -12.5, -7.5, 7.5, 12.5, 17.5] { for r in [1.75f32, 4.75] { let q = (x - p).powi(2) + (y - r).powi(2) + 24.0; e += 820.0 * 24.0 / (q * q); } } } for p in &posts { let (a, b) = (x - p, y - (wide - 1.45)); let q = a * a + b * b + 25.0; e += 2600.0 * 25.0 / (q * q); } ((e / 260.0).min(1.0).sqrt() * 255.0) as u8 };
        let mut rows = vec![-half]; let step = |rows: &mut Vec<f32>, to: f32, by: f32| { let a = *rows.last().unwrap(); let n = ((to - a) / by).ceil().max(1.0); for k in 1..=n as usize { rows.push(a + (to - a) * k as f32 / n); } }; step(&mut rows, -NEAR, 2.0); for x in [-HX, HX, NEAR] { step(&mut rows, x, 4.0); } step(&mut rows, half, 2.0);
        let mut strip = |a: [f32; 2], b: [f32; 2], c: C, k: u8, skip: bool| { let (dy, dz) = (b[0] - a[0], b[1] - a[1]); let l = dy.hypot(dz); let (ny, nz) = (-dz / l, dy / l); let mut last: Option<u32> = None;
            for (nth, x) in rows.iter().enumerate() { for side in 0..2 { let edge = (x.abs() - NEAR).abs() < 1e-3; if side == 1 && !edge { continue; } if skip && x.abs() < HX - 1e-3 { last = None; continue; } let _ = nth; let v = (o.p.len() / 3) as u32; let in_picture = nz > 0.5 && (x.abs() < NEAR - 1e-3 || edge && (side == 1) == (*x < 0.0)) && a[0] < Y0 && slab.len() == 4;
                for q in [a, b] { let (p, _, w) = lay.at(*x, q[0], q[1]); let n = add(mul(w, ny), [0.0, 0.0, nz]); o.p.extend([p[0], p[2], -p[1]]); o.n.extend([(n[0] * 127.0) as i8, (n[2] * 127.0) as i8, (-n[1] * 127.0) as i8, 0]); o.c.extend([c[0], c[1], c[2], k]);
                    if in_picture { let e = |v: f32, a: f32, b: f32| ((a + (b - a) * v.clamp(0.0, 1.0)) * 65534.0) as u16; o.t.extend([e((x + NEAR) / (2.0 * NEAR), slab[0], slab[2]), e(q[0] / Y0, slab[1], slab[3])]); } else { o.t.extend([65535, 65535]); } o.l.extend([if q[1] < -0.3 { 200 } else { 255 }, 0, if nz > 0.5 { night(*x, q[0], !in_picture) } else { night(*x, q[0], true) / 3 }, 0]); }
                if let (Some(u), 0) = (last, side) { o.i.extend([u, v, v + 1, u, v + 1, u + 1]); } last = Some(v); } } };
        strip([0.14, -2.0], [0.14, -0.2], STONE, f::CONCRETE, false); strip([0.14, -0.2], [0.0, -0.2], STONE, f::CONCRETE, false); strip([0.0, -0.2], [0.0, 0.0], STONE, f::CONCRETE, false); strip([0.0, 0.0], [0.6, 0.0], STONE, f::CONCRETE, false); strip([0.6, 0.0], [1.0, 0.0], YELLOW, f::TACTILE, false); let mut y = 1.0; while y < Y0 - 0.1 { let e = if Y0 - y < 2.0 { Y0 } else { y + 1.4 }; strip([y, 0.0], [e, 0.0], TERR, f::TERRAZZO, false); y = e; }
        if wide > Y0 + 0.05 { strip([Y0, 0.0], [wide, 0.0], TERR, f::TERRAZZO, true); } strip([wide, 0.0], [wide, -2.0], STONE, f::CONCRETE, true);
        // (the winding of a wall: `strip`'s face looks to the left of the way from a to b)
        let run = GROUND * 12.0; let mut m = Part::new(12); let w = |x: f32, y: f32, z: f32| lay.at(x, y, z).0;
        for s in [-1.0f32, 1.0] { let (a, b) = (s * half, s * (half + run)); let q = [w(a, 0.14, 0.0), w(b, 0.14, -GROUND), w(b, wide, -GROUND), w(a, wide, 0.0)]; m.pane(if s > 0.0 { q } else { [q[1], q[0], q[3], q[2]] }, STONE, f::CONCRETE); let k = m.ink(STONE, f::CONCRETE);
            for (y, inner) in [(0.14f32, true), (wide, false)] { let q = [w(a, y, -2.0), w(b, y, -2.0), w(b, y, -GROUND), w(a, y, 0.0)]; if (s > 0.0) == inner { m.s.face(&q, k); } else { m.s.face(&[q[1], q[0], q[3], q[2]], k); } }
            // the rail along its back, from the terrace to the foot of the slope
            let n = ((half + run - 18.3) / 2.0).round() as usize; let l: Vec<V3> = (0..=n).map(|k| { let x = 18.3 + (half + run - 18.3) * k as f32 / n as f32; w(s * x, wide - 0.08, -GROUND * ((x - half) / run).max(0.0)) }).collect(); for h in [0.24f32, 0.42, 0.6, 0.78, 1.05] { let q: Vec<V3> = l.iter().map(|p| [p[0], p[1], p[2] + h]).collect(); m.s.fine = 6; m.tube(&q, if h > 1.0 { 0.024 } else { 0.007 }, BROWN, f::ANODISED); m.s.fine = 12; } for p in &l { m.bar(*p, [p[0], p[1], p[2] + 1.05], 0.035, BROWN, f::ANODISED); } }
        // what stands on it, each made at its own middle and set down
        let mut put = |x: f32, y: f32, make: &dyn Fn(&mut Part)| { let mut q = Part::new(16); make(&mut q); let (c, ex, ey) = lay.at(x, y, 0.0); let b = m.s.count(); for k in 0..q.s.count() as usize { let g = |v: &[f32]| -> V3 { [v[k * 3], v[k * 3 + 1], v[k * 3 + 2]] }; let (p, n) = (g(&q.s.p), g(&q.s.n)); let r = |v: V3| add(add(mul(ex, v[0]), mul(ey, v[1])), [0.0, 0.0, v[2]]); let a = q.s.a[k * 4..k * 4 + 4].to_vec(); let ink = q.ink[a[0] as usize]; let id = m.ink([ink[0], ink[1], ink[2]], ink[3]); m.s.v(add(c, r(p)), unit(r(n)), id, [a[2], a[3]]); } m.s.i.extend(q.s.i.iter().map(|i| i + b)); };
        for p in &posts { put(*p, wide - 0.6, &|q| post(q, [0.0, 0.0, 0.0], 5.0, &[[0.0, -1.0]])); let e = p.signum(); let (b, n, g) = (p + e * 11.0, p + e * 6.0, p + e * 16.0);
            if b.abs() < half - 2.0 { put(b, wide - 0.75, &|q| bench(q, 0.0, 0.0, 0.0, std::f32::consts::PI, 2.4)); }
            if n.abs() < half - 2.0 { put(n, wide - 0.5, &|q| { for x in [-1.0f32, 1.0] { q.bar([x, 0.0, 0.0], [x, 0.0, 2.6], 0.06, BROWN, f::ANODISED); } q.boxed([-1.1, -0.03, 2.0], [1.1, 0.03, 2.55], 0.006, BROWN, f::ANODISED); for s in [1.0f32, -1.0] { let v = |a: f32, b: f32| -> V3 { [-a * s * 1.06, s * 0.032, 2.275 + b * 0.25] }; q.sign([v(-1.0, -1.0), v(1.0, -1.0), v(1.0, 1.0), v(-1.0, 1.0)], 0, false); } }); }
            if g.abs() < half - 2.5 { put(g, wide - 0.55, &|q| { for (lo, hi) in [([-1.5f32, -0.35f32, 0.0f32], [1.5f32, -0.27f32, 0.42f32]), ([-1.5, 0.27, 0.0], [1.5, 0.35, 0.42]), ([-1.5, -0.27, 0.0], [-1.42, 0.27, 0.42]), ([1.42, -0.27, 0.0], [1.5, 0.27, 0.42])] { q.boxed(lo, hi, 0.006, STONE, f::CONCRETE); } q.pane([[-1.42, -0.27, 0.36], [1.42, -0.27, 0.36], [1.42, 0.27, 0.36], [-1.42, 0.27, 0.36]], [74, 54, 40], f::SOIL); }); o.beds.extend([g - 1.42, wide - 0.82, g + 1.42, wide - 0.28, 0.36, 0.9, 255.0, 0.0, 60.0]); } }
        o.take(&m, 0.0); o
    }
    /// the drive to the road with it (approach.rs), for a station turned `a`
    pub fn approach(&mut self, d: &crate::approach::Approach, a: f32) { let mut m = Part::new(8); d.draw(&mut m); let was = self.l.len() / 4; self.take(&m, a);
        // (by night it is lit at the car park's end alone: the lamps are there, none stands along it)
        for k in 0..m.s.count() as usize { let away = (m.s.p[k * 3].abs() - crate::station::FX).hypot(m.s.p[k * 3 + 1] - 32.6); let lit = (1.0 - away / 14.0).clamp(0.0, 1.0); let l = &mut self.l[(was + k) * 4 + 2]; *l = (*l as f32 * lit) as u8; } }
    pub fn places(&self) -> Vec<f32> { self.p.clone() } pub fn normals(&self) -> Vec<i8> { self.n.clone() } pub fn tints(&self) -> Vec<u8> { self.c.clone() } pub fn spots(&self) -> Vec<u16> { self.t.clone() } pub fn light(&self) -> Vec<u8> { self.l.clone() } pub fn indices(&self) -> Vec<u32> { self.i.clone() }
    /// its lamps' heads (x, y, z in the station's own way), and its beds as station.json has them
    pub fn lamps(&self) -> Vec<f32> { self.lamps.clone() } pub fn beds(&self) -> Vec<f32> { self.beds.clone() }
}
impl Stage {
    /// a part's faces after what there is, turned `a` about up
    fn take(&mut self, m: &Part, a: f32) { let (sn, cs) = a.sin_cos();
        let b = (self.p.len() / 3) as u32; for k in 0..m.s.count() as usize { let v = |a: &[f32]| [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]]; let turned = |q: [f32; 3]| [q[0] * cs - q[1] * sn, q[0] * sn + q[1] * cs, q[2]]; let (p, n) = (turned(v(&m.s.p)), turned(v(&m.s.n))); self.p.extend([p[0], p[2], -p[1]]); self.n.extend([(n[0] * 127.0) as i8, (n[2] * 127.0) as i8, (-n[1] * 127.0) as i8, 0]); let a = &m.s.a[k * 4..k * 4 + 4]; let c = m.ink[a[0] as usize]; self.c.extend(if c[3] == f::SIGN { [a[2], a[3], c[2], c[3]] } else { c }); self.t.extend([65535, 65535]); self.l.extend([240, 0, if n[2] > 0.5 { 150 } else { 80 }, 0]); } self.i.extend(m.s.i.iter().map(|i| i + b));
    }
}
