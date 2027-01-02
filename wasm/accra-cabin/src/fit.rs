//! Where a body's inside is: its skin, its glass and its doors, felt out with rays (accra-bounce's tree), so one kit of parts fits every vehicle.
use crate::mesh::*;
use accra_bounce::bvh::Scene;
use std::rc::Rc;

/// A door, felt from the triangles that are designated it: its shape from the side (x, y; round it the way a clock's hands go, the nose to the right), the foot of its
/// window, which panel it is, on which side, whether it slides, where the window's foot runs (its height at x = 0, and its slope), the path of its inner panel (as the
/// shape), and its skin for rays
#[derive(Clone, Default)]
pub struct Door { pub at: Vec<[f32; 2]>, pub belt: f32, pub panel: u8, pub side: f32, pub slides: bool, pub foot: [f32; 2], pub path: Vec<[f32; 2]>, pub skin: Option<Rc<Scene>> }
impl Door {
    pub fn top(&self) -> f32 { self.at.iter().map(|p| p[1]).fold(f32::MIN, f32::max) }
    /// how far along it reaches at height `y`
    pub fn row(&self, y: f32) -> Option<(f32, f32)> {
        let (mut a, mut b) = (f32::MAX, f32::MIN);
        for k in 0..self.at.len() {
            let (p, q) = (self.at[k], self.at[(k + 1) % self.at.len()]);
            if (p[1] - y) * (q[1] - y) <= 0.0 && (p[1] - q[1]).abs() > 1e-6 { let x = p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); a = a.min(x); b = b.max(x); }
        }
        (b > a).then_some((a, b))
    }
    /// the foot of its window over there
    pub fn sill(&self, x: f32) -> f32 { self.foot[0] + self.foot[1] * x }
    /// how far out its skin is, seen from the side; None: it has none there
    pub fn out(&self, x: f32, y: f32) -> Option<f32> { self.skin.as_ref()?.hit([x, y, self.side * 3.0], [1e-4, 1e-4, -self.side], 3.0, 0, false).map(|h| 3.0 - h.t) }
    /// the place on its edge below the window that is nearest
    pub fn edge(&self, q: [f32; 2]) -> [f32; 2] {
        let n = self.at.len(); let mut best = (f32::MAX, q);
        for k in 0..n { let (a, b) = (self.at[k], self.at[(k + 1) % n]); let d = [b[0] - a[0], b[1] - a[1]]; let l = (d[0] * d[0] + d[1] * d[1]).max(1e-9); let t = (((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l).clamp(0.0, 1.0); let p = [a[0] + d[0] * t, a[1] + d[1] * t]; if p[1] > self.sill(p[0]) + 0.03 { continue; } let e = (p[0] - q[0]).hypot(p[1] - q[1]); if e < best.0 { best = (e, p); } }
        best.1
    }
    pub fn low(&self) -> f32 { self.at.iter().map(|p| p[1]).fold(f32::MAX, f32::min) }
    pub fn along(&self) -> (f32, f32) { self.at.iter().filter(|p| p[1] <= self.belt + 0.03).fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[0]), s.1.max(p[0]))) }
}

/// A line round, drawn in by `by` (either way round)
pub fn inset(ring: &[[f32; 2]], by: f32) -> Vec<[f32; 2]> {
    let n = ring.len(); let area: f32 = (0..n).map(|k| { let (a, b) = (ring[k], ring[(k + 1) % n]); a[0] * b[1] - a[1] * b[0] }).sum(); let s = if area > 0.0 { 1.0 } else { -1.0 };
    (0..n).map(|k| { let (a, p, b) = (ring[(k + n - 1) % n], ring[k], ring[(k + 1) % n]); let w = |a: [f32; 2], b: [f32; 2]| { let d = [b[0] - a[0], b[1] - a[1]]; let l = d[0].hypot(d[1]).max(1e-6); [-s * d[1] / l, s * d[0] / l] };
        let (x, y) = (w(a, p), w(p, b)); let h = [x[0] + y[0], x[1] + y[1]]; let l = h[0].hypot(h[1]).max(1e-6); let co = (h[0] * x[0] + h[1] * x[1]) / l; let k = by / (l * co.max(0.45)); [p[0] + h[0] * k, p[1] + h[1] * k] }).collect()
}
/// a line round, thinned to what its shape needs
pub fn thin(ring: &[[f32; 2]], tol: f32) -> Vec<[f32; 2]> {
    let n = ring.len(); if n < 6 { return ring.to_vec(); } let p: Vec<V> = (0..=n).map(|k| [ring[k % n][0], ring[k % n][1], 0.0]).collect();
    let far = (0..n).max_by(|&a, &b| { let d = |k: usize| (p[k][0] - p[0][0]).hypot(p[k][1] - p[0][1]); d(a).total_cmp(&d(b)) }).unwrap(); let mut o = vec![p[0]]; simplify(&p[..=far], tol, &mut o); simplify(&p[far..], tol, &mut o); o.pop(); o.iter().map(|p| [p[0], p[1]]).collect()
}
/// A surface laid inside a line round (a door's path): u from its rear to its front, v from its top to its foot, its four sides the line's own between the four corners
/// that lie furthest out that way
pub struct Patch { sides: [Vec<(f32, [f32; 2])>; 4] }
impl Patch {
    /// the corners of a line that goes round as a clock's hands: rear top, front top, front foot, rear foot
    pub fn corners(p: &[[f32; 2]]) -> [usize; 4] {
        let (lo, hi) = p.iter().fold(([f32::MAX; 2], [f32::MIN; 2]), |b, p| ([b.0[0].min(p[0]), b.0[1].min(p[1])], [b.1[0].max(p[0]), b.1[1].max(p[1])])); let w = [(hi[0] - lo[0]).max(1e-3), (hi[1] - lo[1]).max(1e-3)];
        [(-1.0f32, 1.0f32), (1.0, 1.0), (1.0, -1.0), (-1.0, -1.0)].map(|(a, b)| (0..p.len()).max_by(|&i, &j| { let f = |k: usize| a * (p[k][0] - lo[0]) / w[0] + b * (p[k][1] - lo[1]) / w[1]; f(i).total_cmp(&f(j)) }).unwrap())
    }
    pub fn new(p: &[[f32; 2]], c: [usize; 4]) -> Patch {
        let n = p.len(); let walk = |a: usize, b: usize, back: bool| { let mut v = vec![p[a]]; let mut k = a; while k != b { k = (k + 1) % n; v.push(p[k]); } if back { v.reverse(); }
            let mut run = 0.0; let mut o = vec![(0.0, v[0])]; for q in v.windows(2) { run += (q[1][0] - q[0][0]).hypot(q[1][1] - q[0][1]); o.push((run, q[1])); } for x in &mut o { x.0 /= run.max(1e-6); } o };
        Patch { sides: [walk(c[0], c[1], false), walk(c[1], c[2], false), walk(c[2], c[3], true), walk(c[3], c[0], true)] }
    }
    fn on(s: &[(f32, [f32; 2])], t: f32) -> [f32; 2] { for w in s.windows(2) { if t <= w[1].0 { let k = ((t - w[0].0) / (w[1].0 - w[0].0).max(1e-9)).clamp(0.0, 1.0); return [mix(w[0].1[0], w[1].1[0], k), mix(w[0].1[1], w[1].1[1], k)]; } } s[s.len() - 1].1 }
    pub fn at(&self, u: f32, v: f32) -> [f32; 2] {
        let s = &self.sides; let (t, r, b, l) = (Self::on(&s[0], u), Self::on(&s[1], v), Self::on(&s[2], u), Self::on(&s[3], v)); let c = [s[0][0].1, s[0][s[0].len() - 1].1, s[2][s[2].len() - 1].1, s[2][0].1];
        [0, 1].map(|k| mix(t[k], b[k], v) + mix(l[k], r[k], u) - mix(mix(c[0][k], c[1][k], u), mix(c[3][k], c[2][k], u), v))
    }
}

/// rays start this far off the middle line (m): a body's two halves meet on it, and a ray sent along the seam goes between them
pub const OFF: f32 = 0.002;

/// The numbers a vehicle comes with (public/data/v1/npc/vehicles.json): its cabin's box, the driver's hip, the floor, the steering wheel (its middle, the way
/// its face looks, its radius), the rows behind (their hips' x), the boot's edge, the bonnet's
#[derive(Clone, Default)]
pub struct Fit { pub cowl: f32, pub tail: f32, pub roof_x: (f32, f32), pub belt: f32, pub roof: f32, pub half: f32, pub hip: V, pub floor: f32, pub wheel: V, pub face: V, pub rim: f32, pub rows: Vec<f32>, pub van: bool, /** a wall right behind the last seats: a pickup's, a truck's */ pub cab: bool,
    pub doors: Vec<Door>, pub boot: f32, pub bonnet: [f32; 4],
    /** a bus's: where people get in (the side, from where to where along it), and its wheels under the floor (from, to, how near the middle, how high) */ pub ways: Vec<(f32, f32, f32)>, pub wheels: Vec<[f32; 4]> }
impl Fit { /** a body as wide as a bus: people sit two and two on either side of an aisle */ pub fn bus(&self) -> bool { self.van && self.half > 1.1 } }

pub struct Body { /** everything but the glass; 1: gone with the doors and the lids open */ pub solid: Scene, pub glass: Scene, rims: Vec<Rim>, /** its corners but the old cabin's and the glass's, their parts and panels */ keep: Vec<([u32; 3], u8, u8)>, /** which of them are an edge's rubber */ rubber: Vec<bool>, pub at: Vec<V>,
    /** the back tyres: how near the middle they come, how high */ pub tyre: Option<(f32, f32, f32, f32)>, /** every axle's tyres: from, to, how near the middle, how high */ pub wheels: Vec<[f32; 4]> }
/// a window's edge: its corners in order, the way out of the glass, the panel it moves with
pub struct Rim { pub at: Vec<V>, pub out: V, pub panel: u8, pub shut: bool }

fn round_top(pos: &[f32]) -> f32 { pos.chunks_exact(3).map(|p| p[1]).fold(0.0, f32::max) }
impl Body {
    /// from a packed level: its places, its corners, each vertex's part byte and its colour's last byte (whose lowest bit is the panel's high one)
    pub fn new(pos: &[f32], idx: &[u32], part: &[u8], low: &[u8]) -> Body {
        let at = |v: u32| -> V { let k = v as usize * 3; [pos[k], pos[k + 1], pos[k + 2]] };
        let (mut a, mut w, mut g) = (vec![], vec![], vec![]);
        let mut panes: Vec<([u32; 3], u8)> = vec![]; let (mut keep, mut rubber) = (vec![], vec![]); let mut tyre = None; let mut wheels: Vec<[f32; 4]> = vec![];
        // (scraps of the old seats and belts that were packed as the body's: what stands in from both the skin or the glass beside it and the roof over it)
        let round: Vec<f32> = idx.chunks_exact(3).filter(|t| matches!(part[t[0] as usize] & 31, 1 | 3 | 24 | 25)).flat_map(|t| t.iter().flat_map(|&v| at(v)).collect::<Vec<_>>()).collect(); let m = round.len() / 9; let round = Scene::new(&round, &vec![0.0; m * 3], &vec![0; m]);
        let tall = round_top(pos); let scrap = |t: &[u32]| { let c = mul(add(add(at(t[0]), at(t[1])), at(t[2])), 1.0 / 3.0); let s = if c[2] < 0.0 { -1.0 } else { 1.0 };
            c[1] > 0.4 * tall && round.hit(c, [1e-4, 1.0, 1e-4], 1.4, 0, false).is_some_and(|h| h.t > 0.10) && round.hit(c, [1e-4, 1e-4, s], 1.2, 0, false).is_some_and(|h| h.t > 0.06) && [-1.0f32, 1.0].iter().all(|&x| round.hit(c, [x, 0.12, 1e-4], 3.5, 0, false).is_some_and(|h| h.t > 0.10)) };
        for t in idx.chunks_exact(3) {
            let (b, l) = (part[t[0] as usize], low[t[0] as usize]);
            let (p, moved) = (b & 31, b >= 32 && b < 128);
            let panel = if moved { b / 32 + 3 * (l & 1) } else { 0 };
            if (10..=12).contains(&p) || p == 0 && b < 128 && scrap(t) { continue; }
            if p != 3 { rubber.push(p == 6 && matches!(l & 252, crate::mend::SEAL | crate::mend::HOLD)); keep.push(([t[0], t[1], t[2]], p, panel)); }
            // (a window's seal is seen, and holds nothing in)
            if p == 6 && l & 252 == crate::mend::SEAL { continue; }
            if p == 5 { for &v in t { let q = at(v); if b >= 128 { let z = q[2].abs(); if let Some(w) = wheels.iter_mut().find(|w| q[0] > w[0] - 0.6 && q[0] < w[1] + 0.6) { *w = [w[0].min(q[0]), w[1].max(q[0]), w[2].min(z), w[3].max(q[1])]; } else { wheels.push([q[0], q[0], z, q[1]]); } } if q[0] < 0.0 { let y = tyre.get_or_insert((9.0f32, 0.0f32, 9.0f32, -9.0f32)); *y = (y.0.min(q[2].abs()), y.1.max(q[1]), y.2.min(q[0]), y.3.max(q[0])); } } }
            if p == 5 || p == 2 && b >= 128 { continue; }
            let q: Vec<f32> = t.iter().flat_map(|&v| at(v)).collect();
            if p == 3 { g.extend(q); panes.push(([t[0], t[1], t[2]], panel)); } else { a.extend(q); w.push((1..=4).contains(&panel) as u8); }
        }
        let (n, m) = (w.len(), g.len() / 9);
        Body { solid: Scene::new(&a, &vec![0.0; n * 3], &w), glass: Scene::new(&g, &vec![0.0; m * 3], &vec![0; m]), rims: rims(&at, &panes), keep, rubber, tyre, wheels, at: (0..pos.len() as u32 / 3).map(at).collect() }
    }
    pub fn rims(&self) -> &[Rim] { &self.rims }
    /// where people get into a bus: along each side, where there is glass down by the floor
    pub fn ways(&self, floor: f32, back: f32, front: f32) -> Vec<(f32, f32, f32)> {
        let mut o: Vec<(f32, f32, f32)> = vec![];
        for s in [-1.0f32, 1.0] { let mut x = back; while x < front {
            if self.glass.hit([x, floor + 0.2, s * 0.5], [1e-4, 1e-4, s], 1.2, 0, false).is_some() { match o.last_mut() { Some(w) if w.0 == s && x - w.2 < 0.25 => w.2 = x, _ => o.push((s, x, x)) } }
            x += 0.02; } }
        // (its frame with it)
        o.iter().filter(|w| w.2 - w.1 > 0.4).map(|w| (w.0, w.1 - 0.09, w.2 + 0.09)).collect()
    }
    /// The door `panel` (1 front, 2 rear) on a side as it is designated; `path`: its inner panel's, where it was drawn in the editor (else in from the door's edges by a
    /// finger's width, and along the foot of its window). None: no such door
    pub fn door(&self, panel: u8, side: f32, belt: f32, slides: bool, floor: f32, path: &[[f32; 2]]) -> Option<Door> {
        let tri = |t: &[u32; 3]| [self.at[t[0] as usize], self.at[t[1] as usize], self.at[t[2] as usize]];
        let own: Vec<([V; 3], f32, f32)> = self.keep.iter().filter(|t| t.2 == panel && t.1 != 9).map(|t| { let q = tri(&t.0); let c = mul(add(add(q[0], q[1]), q[2]), 1.0 / 3.0); let n = unit(cross(sub(q[1], q[0]), sub(q[2], q[0]))); (q, c[2] * side, n[2].abs()) }).filter(|t| t.1 > 0.0).collect();
        let mut z: Vec<f32> = own.iter().filter(|t| t.2 > 0.7).map(|t| t.1).collect(); if z.len() < 4 { return None; } z.sort_by(f32::total_cmp); let z = z[z.len() / 2];
        let a: Vec<f32> = own.iter().filter(|t| t.0.iter().all(|p| p[2] * side < z + 0.07 && p[2] * side > z - 0.45)).flat_map(|t| t.0).flatten().collect(); let n = a.len() / 9;
        let (lo, hi) = a.chunks_exact(3).fold(([f32::MAX; 2], [f32::MIN; 2]), |b, p| ([b.0[0].min(p[0]), b.0[1].min(p[1])], [b.1[0].max(p[0]), b.1[1].max(p[1])]));
        let mut d = Door { panel: panel - 1, side, slides, belt, skin: Some(Rc::new(Scene::new(&a, &vec![0.0; n * 3], &vec![0; n]))), ..Default::default() };
        // (its shape: how far along it goes at each of a few heights)
        const N: usize = 40; let (mut back, mut fore) = (vec![], vec![]);
        for j in 0..=N {
            let y = mix(lo[1] + 0.003, hi[1] - 0.003, j as f32 / N as f32); let on = |x: f32| d.out(x, y).is_some(); let m = ((hi[0] - lo[0]) / 0.012) as usize; let at = |k: usize| lo[0] - 0.004 + k as f32 * 0.012;
            let Some(i) = (0..=m + 1).find(|&k| on(at(k))) else { continue }; let e = (0..=m + 1).rev().find(|&k| on(at(k))).unwrap(); if e < i + 2 { continue; }
            let to = |mut o: f32, mut x: f32| { for _ in 0..5 { let c = 0.5 * (o + x); if on(c) { x = c } else { o = c } } x }; back.push([to(at(i) - 0.012, at(i)), y]); fore.push([to(at(e) + 0.012, at(e)), y]);
        }
        if back.len() < 8 { return None; } fore.reverse(); back.extend(fore); d.at = thin(&back, 0.004);
        // (the foot of its window: a straight line under its glass, what turns up at its ends left out)
        let rims: Vec<&Rim> = self.rims.iter().filter(|r| r.panel == panel && r.at.iter().map(|p| p[2]).sum::<f32>() * side > 0.0).collect(); let mut q: Vec<(f32, f32)> = vec![];
        for k in 0..=60 { let x = mix(lo[0], hi[0], k as f32 / 60.0); let mut y = f32::MAX; for r in &rims { let n = r.at.len(); for i in 0..n { let (a, b) = (r.at[i], r.at[(i + 1) % n]); if (a[0] - x) * (b[0] - x) <= 0.0 && (a[0] - b[0]).abs() > 1e-5 { y = y.min(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); } } } if y < 9.0 { q.push((x, y)); } }
        d.foot = [belt, 0.0];
        if q.len() > 6 { let mut keep = q; for lim in [0.03f32, 0.012, 0.0] {
            let n = keep.len() as f32; let (sx, sy) = keep.iter().fold((0.0, 0.0), |s, p| (s.0 + p.0, s.1 + p.1)); let (mx, my) = (sx / n, sy / n); let (a, b) = keep.iter().fold((0.0, 1e-6), |s, p| (s.0 + (p.0 - mx) * (p.1 - my), s.1 + (p.0 - mx).powi(2))); let k = a / b; d.foot = [my - k * mx, k];
            if lim > 0.0 { let next: Vec<_> = keep.iter().copied().filter(|p| p.1 - d.sill(p.0) < lim).collect(); if next.len() < 6 { break; } keep = next; } } }
        d.path = if path.len() > 3 { path.to_vec() } else {
            const IN: f32 = 0.013; let over = |p: [f32; 2]| d.sill(p[0]) + 0.010 + IN - p[1]; let foot = if slides { floor + 0.01 - IN } else { -9.0 }; let under = |p: [f32; 2]| p[1] - foot;
            let clip = |v: &[[f32; 2]], g: &dyn Fn([f32; 2]) -> f32| { let n = v.len(); let mut o = vec![]; for k in 0..n { let (p, q) = (v[k], v[(k + 1) % n]); if g(p) >= 0.0 { o.push(p); } if g(p) * g(q) < 0.0 { let t = g(p) / (g(p) - g(q)); o.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } } o };
            thin(&inset(&clip(&clip(&d.at, &over), &under), IN), 0.007)
        };
        // (round it the way a clock's hands go, whoever drew it)
        let area: f32 = (0..d.path.len()).map(|k| { let (a, b) = (d.path[k], d.path[(k + 1) % d.path.len()]); a[0] * b[1] - a[1] * b[0] }).sum(); if area > 0.0 { d.path.reverse(); }
        (d.path.len() > 3).then_some(d)
    }
    /// what moves with one panel (3 the bonnet, 4 the boot), alone; and how far along the car it goes
    pub fn panel(&self, k: u8) -> Option<(Scene, (f32, f32))> {
        let a: Vec<f32> = self.keep.iter().filter(|t| t.2 == k).flat_map(|t| t.0).flat_map(|v| self.at[v as usize]).collect();
        if a.is_empty() { return None; }
        let x = a.chunks_exact(3).fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[0]), s.1.max(p[0]))); let n = a.len() / 9;
        Some((Scene::new(&a, &vec![0.0; n * 3], &vec![0; n]), x))
    }
    /// It takes the vehicle's own paint (a livery is in its corners' colours)
    pub fn painted(&self) -> bool { self.keep.iter().any(|k| k.1 == 1) }
    /// The body's corners with its designed inside `own` in it: without the old cabin, without the glass (a draw of its own), and without what the old inside left
    /// under other names (straps, pockets, the backs of its cards): trim that an eye in the cabin has before the new surfaces and nobody outside can see
    /// (`doors`: a splinter of the body left across a doorway goes too)
    pub fn shell(&self, own: &Scene, eyes: &[V], room: (V, V), half: f32, doors: &[Door], seats: &[V]) -> Vec<u32> {
        let belt = doors.iter().map(|d| d.belt).fold(f32::MAX, f32::min);
        const OUT: usize = 40;
        let dirs: Vec<V> = (0..OUT).map(|k| { let (u, a) = (1.0 - 2.0 * (k as f32 + 0.5) / OUT as f32, k as f32 * 2.399_963); let r = (1.0 - u * u).sqrt(); [r * a.cos(), u, r * a.sin()] }).collect();
        let clear = |s: &Scene, o: V, e: V| { let d = sub(e, o); let l = dot(d, d).sqrt(); s.hit(mad(o, d, 0.004 / l), mul(d, 1.0 / l), l - 0.01, 0, true).is_none() };
        let stays: Vec<bool> = self.keep.iter().map(|(t, p, panel)| {
            // (a painted livery is paint)
            let p = &if matches!(*p, 24 | 25) { 1 } else { *p };
            if *p > 1 && *p != 6 { return true; }
            let q = [self.at[t[0] as usize], self.at[t[1] as usize], self.at[t[2] as usize]];
            let c = mul(add(add(q[0], q[1]), q[2]), 1.0 / 3.0);
            // (an upright piece of the body's old frame, well in from the sides, by its top: two of the Range Rover's stood up through the boot's floor)
            let c = if *p == 1 && *panel == 0 && c[2].abs() < half - 0.25 { let n = cross(sub(q[1], q[0]), sub(q[2], q[0])); let top = q.into_iter().max_by(|a, b| a[1].total_cmp(&b[1])).unwrap(); if n[1].abs() < 0.3 * dot(n, n).sqrt() && c[1] < room.0[1] { lerp(c, top, 0.85) } else { c } } else { c };
            // (paint a little further on too: the G63's old engine wall showed past the foot well's side through the open door)
            if (0..3).any(|k| c[k] < room.0[k] || c[k] > room.1[k] + if k == 0 && *p == 1 { 0.20 } else { 0.0 }) { return true; }
            // (nothing of the body's paint stands in a doorway, behind its door: three scraps of the G63's old frame hung there with the door open)
            if *panel == 0 && *p == 1 && c[2].abs() > half - 0.32 && doors.iter().any(|d| c[2] * d.side > 0.0 && q.iter().all(|v| v[1] > d.low() + 0.05 && v[1] < d.belt && d.row(v[1]).is_some_and(|r| v[0] > r.0 + 0.05 && v[0] < r.1 - 0.05))) { return false; }
            if *panel == 0 {
                let long = (0..3).map(|k| { let d = sub(q[k], q[(k + 1) % 3]); dot(d, d).sqrt() }).fold(0.0, f32::max); let n = cross(sub(q[1], q[0]), sub(q[2], q[0]));
                if long > 0.25 && dot(n, n).sqrt() / long < 0.006 && doors.iter().any(|d| { let a = d.along(); c[2] * d.side > 0.0 && c[0] > a.0 + 0.03 && c[0] < a.1 - 0.03 && c[1] > d.low() + 0.06 && c[1] < d.belt + 0.3 }) { return false; }
            }
            // (paint: a body may have its old floor, tunnel and dash in the body's own colour. What lies in from the doors' plane is judged as trim is; the doorways' own edges are not)
            // (but an upright plate with the body's skin a hand's breadth outside it is an old lining: the G-class had one, wider than its post, standing in both doorways)
            let plate = || { let n = cross(sub(q[1], q[0]), sub(q[2], q[0])); n[2].abs() > 0.6 * dot(n, n).sqrt() && self.solid.hit([c[0], c[1], c[2] + c[2].signum() * 0.03], [1e-4, 1e-4, c[2].signum()], 0.30, 0, false).is_some() };
            // (a door's own old lining, its skin a hand's breadth outside it: shards of the G63's stood out of its new panel)
            if *p == 1 && (1..=2).contains(panel) && c[1] < belt - 0.03 && { let n = cross(sub(q[1], q[0]), sub(q[2], q[0])); n[2].abs() > 0.6 * dot(n, n).sqrt() } && self.solid.hit([c[0], c[1], c[2] + c[2].signum() * 0.03], [1e-4, 1e-4, c[2].signum()], 0.30, 0, false).is_some_and(|h| h.t > 0.05) { return false; }
            if *p == 1 && (*panel > 0 || c[2].abs() > half - 0.02 && !plate()) { return true; }
            // (an old tunnel in the body's paint, down the middle of the floor: ours stands there. The Range Rover's lay a centimetre over it, a pale strip beside the driver's feet)
            if *p == 1 && q.iter().all(|v| v[2].abs() < 0.35 && v[1] > room.0[1] - 0.02 && v[1] < room.0[1] + 0.45) && c[0] > room.0[0] + 0.10 && c[0] < room.1[0] - 0.05 { return false; }
            let on = [c, lerp(c, q[0], 0.85), lerp(c, q[1], 0.85), lerp(c, q[2], 0.85)];
            if !on.iter().any(|&o| eyes.iter().any(|&e| clear(own, o, e))) { return true; }
            // (what stands free in the middle of the cabin, or is a post's own lining with the skin behind it, is the old inside's whatever cracks the body has round it: the
            // G63's belts' brackets hung in its windows and its posts were pale inside. Not at the windscreen's head: the mirror's foot is there)
            let free = *panel == 0 && q.iter().all(|c| c[2].abs() < half - 0.16 && c[1] > room.0[1] + 0.18 && c[1] < room.1[1] - 0.17 && c[0] > room.0[0] + 0.15 && c[0] < room.1[0] - 0.55);
            let lined = *panel == 0 && *p == 1 && { let n = cross(sub(q[1], q[0]), sub(q[2], q[0])); n[2] * c[2] < 0.0 && plate() }; let cracks = if free || lined || *p == 1 && c[0] > room.1[0] { 60 } else { 5 };
            // (a ray or two that finds its way out by a crack is not somebody looking in)
            on.iter().map(|&o| dirs.iter().filter(|&&d| { let s = mad(o, d, 0.003); self.solid.hit(s, d, 8.0, 0, true).is_none() && self.glass.hit(s, d, 8.0, 0, true).is_none() }).count()).sum::<usize>() > cracks
        }).collect();
        // (trim goes or stays a piece at a time, not a triangle at a time: half a seal is a row of teeth. Pieces are what shares places, of one part and panel)
        let mut up: Vec<usize> = (0..self.keep.len()).collect(); fn root(up: &mut Vec<usize>, mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }
        let mut at: std::collections::HashMap<([i32; 3], u8, u8), usize> = Default::default();
        for (i, (t, p, panel)) in self.keep.iter().enumerate() { if *p != 0 && *p != 6 || self.rubber[i] { continue; } for &v in t { let q = self.at[v as usize]; let k = ([0, 1, 2].map(|a| (q[a] * 5000.0).round() as i32), *p, *panel); let o = *at.entry(k).or_insert(i); let (a, b) = (root(&mut up, i), root(&mut up, o)); up[a] = b; } }
        let mut sum = vec![[0.0f32; 2]; self.keep.len()];
        for (i, (t, p, _)) in self.keep.iter().enumerate() { if *p != 0 && *p != 6 || self.rubber[i] { continue; } let q = t.map(|v| self.at[v as usize]); let n = cross(sub(q[1], q[0]), sub(q[2], q[0])); let r = root(&mut up, i); sum[r][stays[i] as usize] += dot(n, n).sqrt(); }
        let kept: Vec<bool> = self.keep.iter().enumerate().map(|(i, (t, p, panel))| {
            // (the edges' rubber is the body's, always)
            if self.rubber[i] { return true; }
            // (nothing of the body's stands where the front seats now are: a belt's or an old cushion's scrap in a new one)
            if *panel == 0 && (*p <= 1 || *p == 6) { let q = t.map(|v| self.at[v as usize]); let c = mul(add(add(q[0], q[1]), q[2]), 1.0 / 3.0); if seats.iter().any(|h| (-0.34..0.46).contains(&(c[0] - h[0])) && (-0.26..0.32).contains(&(c[1] - h[1])) && (c[2] - h[2]).abs() < 0.21) { return false; } }
            if *p != 0 && *p != 6 { return stays[i]; }
            let [gone, kept] = sum[root(&mut up, i)]; if gone + kept <= 0.0 { return stays[i]; }
            // (the body's own trim in one piece with the old inside, as a floor is, is still parted)
            let share = gone / (gone + kept); if share > 0.5 { false } else if share < 0.35 || *panel > 0 { true } else { stays[i] }
        }).collect();
        // (but a door's only where some of the door it edges stays: the Golf's and the G63's went round old trim that is out, and swung with the door as splinters in the air)
        let edges: Vec<(u8, V, V)> = self.keep.iter().enumerate().filter(|&(i, k)| kept[i] && !self.rubber[i] && matches!(k.2, 1 | 2)).flat_map(|(_, (t, _, p))| [0, 1, 2].map(|k| (*p, self.at[t[k] as usize], self.at[t[(k + 1) % 3] as usize])))
            .chain(self.rims.iter().filter(|r| matches!(r.panel, 1 | 2)).flat_map(|r| (0..r.at.len()).map(|k| (r.panel, r.at[k], r.at[(k + 1) % r.at.len()])))).collect();
        let on = |c: V, panel: u8| edges.iter().any(|e| e.0 == panel && { let d = sub(e.2, e.1); let u = (dot(sub(c, e.1), d) / dot(d, d).max(1e-12)).clamp(0.0, 1.0); let q = sub(c, mad(e.1, d, u)); dot(q, q) < 0.05 * 0.05 });
        self.keep.iter().enumerate().filter(|&(i, (t, _, panel))| kept[i] && (!self.rubber[i] || !matches!(*panel, 1 | 2) || t.iter().any(|&v| on(self.at[v as usize], *panel)))).flat_map(|(_, (t, _, _))| *t).collect()
    }
    fn far(&self, o: V, d: V) -> (Option<f32>, Option<f32>) { (self.solid.hit(o, d, 3.0, 0, false).map(|h| h.t), self.glass.hit(o, d, 3.0, 0, false).map(|h| h.t)) }

    /// The skin on side `s` (-1 left, 1 right) over a stretch of the body, as a gently curved sheet z = f(x, y): fitted to a net of rays, what stands off it (a
    /// handle, a bracket, a hole) thrown out
    pub fn side(&self, s: f32, x: (f32, f32), y: (f32, f32), half: f32) -> Curve {
        let mut pts = vec![];
        for i in 0..9 { for j in 0..7 {
            let (u, v) = (mix(x.0, x.1, 0.06 + 0.88 * i as f32 / 8.0), mix(y.0, y.1, 0.08 + 0.84 * j as f32 / 6.0));
            if let (Some(t), g) = self.far([u, v, 0.0], [1e-4, 1e-4, s]) { if g.map_or(true, |g| g > t) && t > half * 0.6 { pts.push([u, v, t]); } }
        } }
        Curve::new(&pts, half, [0.5 * (x.0 + x.1), 0.5 * (y.0 + y.1)])
    }

    /// `side` for a door: its own skin's outside, never what stands inside it (rays from the middle met the Range Rover's old seats and linings first, and its card stood
    /// 25 cm in from its door)
    pub fn door_side(&self, o: &Door, y: (f32, f32), half: f32) -> Curve {
        let x = o.along(); let mut pts = vec![];
        for i in 0..9 { for j in 0..7 { let (u, v) = (mix(x.0, x.1, 0.06 + 0.88 * i as f32 / 8.0), mix(y.0, y.1, 0.08 + 0.84 * j as f32 / 6.0)); if let Some(t) = o.out(u, v) { if t > half * 0.6 { pts.push([u, v, t]); } } } }
        if pts.len() < 16 { return self.side(o.side, x, y, half); }
        Curve::new(&pts, half, [0.5 * (x.0 + x.1), 0.5 * (y.0 + y.1)])
    }

    /// The roof's lining over `x`: how far it leans to each side before the windows' glass begins (radians from straight up, seen from `eye` on the middle line)
    pub fn lean(&self, x: f32, eye: f32) -> f32 {
        let glass = |a: f32| self.gap(x, eye, a);
        // (from the side window up: one in the roof is not taken for it)
        let mut a = 1.45;
        if !glass(a) && !glass(a - 0.06) { return f32::NAN; }
        a -= 0.06;
        while a > 0.3 { if !glass(a) { let (mut lo, mut hi) = (a, a + 0.05); for _ in 0..10 { let m = 0.5 * (lo + hi); if glass(m) { hi = m } else { lo = m } } return lo; } a -= 0.05; }
        f32::NAN
    }
    /// whether what is over there is a window, or moves away with a door or a lid (the lining stops at it)
    pub fn gap(&self, x: f32, eye: f32, a: f32) -> bool {
        let (o, d) = ([x, eye, OFF], [1e-4, a.cos(), a.sin()]);
        let g = self.glass.hit(o, d, 3.0, 0, false).map_or(9.0, |h| h.t);
        self.solid.hit(o, d, 3.0, 1, false).map_or(true, |h| g < h.t || self.solid.hit(o, d, 3.0, 0, false).map_or(false, |s| s.t < h.t - 0.03 && h.t > 0.9))
    }
    /// how far out to the side the skin is at a place; None: a window is there, or nothing
    pub fn out(&self, x: f32, y: f32, s: f32) -> Option<f32> { match self.far([x, y, 0.0], [1e-4, 1e-4, s]) { (Some(t), g) if g.map_or(true, |g| g > t) => Some(t), _ => None } }
    /// `out`, looked for from `z0` off the middle on
    pub fn out_from(&self, x: f32, y: f32, s: f32, z0: f32) -> Option<f32> { match self.far([x, y, s * z0], [1e-4, 1e-4, s]) { (Some(t), g) if g.map_or(true, |g| g > t) => Some(z0 + t), _ => None } }
    pub fn up_from(&self, o: V, a: f32) -> Option<f32> { self.far(o, [1e-4, a.cos(), a.sin()]).0 }
    pub fn up(&self, x: f32, eye: f32, a: f32) -> Option<f32> { self.far([x, eye, OFF], [1e-4, a.cos(), a.sin()]).0 }
}

/// z = k0 + k1 x + k2 y + k3 xy + k4 xx + k5 yy about a middle
pub struct Curve { k: [f32; 6], mid: [f32; 2], cap: (f32, f32) }
impl Curve {
    fn new(pts: &[V], half: f32, mid: [f32; 2]) -> Curve {
        let mut c = Curve { k: [half, 0.0, 0.0, 0.0, 0.0, 0.0], mid, cap: (half * 0.7, half * 1.35) };
        let mut keep: Vec<V> = pts.to_vec();
        for round in 0..4 {
            if keep.len() < 8 { break; }
            let mut m = [[0f64; 7]; 6];
            for p in &keep { let b = c.basis(p[0], p[1]); for r in 0..6 { for q in 0..6 { m[r][q] += (b[r] * b[q]) as f64; } m[r][6] += (b[r] * p[2]) as f64; } }
            for (r, row) in m.iter_mut().enumerate() { row[r] += if r == 0 { 1e-6 } else if r < 3 { 1e-4 } else { 3e-3 }; }
            for a in 0..6 { let d = m[a][a]; for q in a..7 { m[a][q] /= d; } for r in 0..6 { if r != a { let f = m[r][a]; for q in a..7 { let v = m[a][q]; m[r][q] -= f * v; } } } }
            for r in 0..6 { c.k[r] = m[r][6] as f32; }
            if round < 3 { let lim = [0.06, 0.035, 0.02][round]; let kept: Vec<V> = keep.iter().copied().filter(|p| (c.raw(p[0], p[1]) - p[2]).abs() < lim).collect(); if kept.len() >= 8 { keep = kept; } }
        }
        let (lo, hi) = keep.iter().fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[2]), s.1.max(p[2])));
        if keep.len() >= 8 { c.cap = (lo - 0.02, hi + 0.02); }
        c
    }
    fn basis(&self, x: f32, y: f32) -> [f32; 6] { let (a, b) = (x - self.mid[0], y - self.mid[1]); [1.0, a, b, a * b, a * a, b * b] }
    fn raw(&self, x: f32, y: f32) -> f32 { self.basis(x, y).iter().zip(&self.k).map(|(a, b)| a * b).sum() }
    pub fn at(&self, x: f32, y: f32) -> f32 { self.raw(x, y).clamp(self.cap.0, self.cap.1) }
}

/// the edges of the panes that belong to one triangle alone, joined into lines and thinned to what their shape needs
pub(crate) fn rims(at: &dyn Fn(u32) -> V, panes: &[([u32; 3], u8)]) -> Vec<Rim> {
    use std::collections::HashMap;
    let q = |v: u32| { let p = at(v); [(p[0] * 500.0).round() as i32, (p[1] * 500.0).round() as i32, (p[2] * 500.0).round() as i32] };
    let mut ids: HashMap<[i32; 3], u32> = HashMap::new();
    let mut place: Vec<V> = vec![];
    let mut id = |v: u32| *ids.entry(q(v)).or_insert_with(|| { place.push(at(v)); (place.len() - 1) as u32 });
    let mut edges: HashMap<(u32, u32), (u32, u32, V, u8, u8)> = HashMap::new();
    // (a pane drawn twice, once for each side, has no edge of one triangle alone: the second is left out)
    let mut had: std::collections::HashSet<[u32; 3]> = Default::default();
    for (t, panel) in panes {
        let mut same = [id(t[0]), id(t[1]), id(t[2])]; same.sort(); if !had.insert(same) { continue; }
        let (a, b, c) = (at(t[0]), at(t[1]), at(t[2]));
        let n = cross(sub(b, a), sub(c, a));
        if dot(n, n) < 1e-12 { continue; }
        // (the way out: away from the middle line, whichever way the pane was wound)
        let n = unit(n); let o = if n[2] * a[2] + 0.4 * n[0] * a[0] < 0.0 { mul(n, -1.0) } else { n };
        let w = [id(t[0]), id(t[1]), id(t[2])];
        for k in 0..3 { let (i, j) = (w[k], w[(k + 1) % 3]); if i != j { let e = edges.entry((i.min(j), i.max(j))).or_insert((i, j, o, *panel, 0)); e.4 += 1; } }
    }
    let mut next: HashMap<u32, Vec<(u32, V, u8)>> = HashMap::new();
    let mut ends: Vec<_> = edges.values().filter(|e| e.4 == 1).collect();
    ends.sort_by_key(|e| (e.0, e.1));
    for e in &ends { next.entry(e.0).or_default().push((e.1, e.2, e.3)); next.entry(e.1).or_default().push((e.0, e.2, e.3)); }
    let mut used: std::collections::HashSet<(u32, u32)> = Default::default();
    let mut out = vec![];
    for e in &ends {
        if used.contains(&(e.0.min(e.1), e.0.max(e.1))) { continue; }
        let (mut line, mut sum, start) = (vec![e.0, e.1], e.2, e.0);
        used.insert((e.0.min(e.1), e.0.max(e.1)));
        let mut shut = false;
        loop {
            let (last, prev) = (line[line.len() - 1], line[line.len() - 2]);
            let dir = unit(sub(place[last as usize], place[prev as usize]));
            let Some(n) = next.get(&last).and_then(|v| v.iter().filter(|x| !used.contains(&(last.min(x.0), last.max(x.0)))).max_by(|a, b| {
                let f = |x: &(u32, V, u8)| dot(unit(sub(place[x.0 as usize], place[last as usize])), dir); f(a).total_cmp(&f(b)) })) else { break };
            used.insert((last.min(n.0), last.max(n.0)));
            sum = add(sum, n.1);
            if n.0 == start { shut = true; break; }
            line.push(n.0);
        }
        let pts: Vec<V> = line.iter().map(|&k| place[k as usize]).collect();
        let long: f32 = pts.windows(2).map(|w| { let d = sub(w[1], w[0]); dot(d, d).sqrt() }).sum();
        if long < 0.35 { continue; }
        let mut thin = vec![pts[0]];
        let half = pts.len() / 2;
        if shut { simplify(&pts[..=half], 0.006, &mut thin); let mut tail = pts[half..].to_vec(); tail.push(pts[0]); simplify(&tail, 0.006, &mut thin); thin.pop(); } else { simplify(&pts, 0.006, &mut thin); }
        out.push(Rim { at: thin, out: unit(sum), panel: e.3, shut });
    }
    out
}
pub fn simplify(p: &[V], tol: f32, out: &mut Vec<V>) {
    let (a, b) = (p[0], p[p.len() - 1]);
    let d = sub(b, a); let l = dot(d, d).max(1e-9);
    let (mut far, mut at) = (0.0, 0);
    for (k, q) in p.iter().enumerate().take(p.len() - 1).skip(1) { let t = (dot(sub(*q, a), d) / l).clamp(0.0, 1.0); let e = sub(*q, mad(a, d, t)); let e = dot(e, e).sqrt(); if e > far { far = e; at = k; } }
    if far > tol { simplify(&p[..=at], tol, out); simplify(&p[at..], tol, out); } else { out.push(b); }
}
