//! The flagmen of the level crossings (src/rail/flagmen.ts draws them, Adam's people): where each stands, off the road and out in it, where the street's sidewalk is on his side, and what he
//! does: out into the road when the crossing shuts, his flag up once he faces the cars, back to his post when it opens. A dozen numbers a man a frame, for those there are.
use crate::crossings::{Field, RailCrossings};
use std::rc::Rc;
use wasm_bindgen::prelude::*;
/// the line across the road searched for his post (m between samples), and how far in from the kerb's face onto the sidewalk he waits (m)
const SEARCH: f64 = 0.1; const KERB_IN: f64 = 0.6;
/// `TURN` rad/s walking; there within `THERE` m; the flag goes up or down in `RAISE` s
const TURN: f64 = 5.0; const THERE: f64 = 0.2; const RAISE: f64 = 0.7;
const POST: u8 = 0; const OUT: u8 = 1; const FLAG: u8 = 2; const BACK: u8 = 3;
/// what a step tells: he sets off walking; he is there
const WALKS: u8 = 1; const STANDS: u8 = 2;
#[derive(Clone, Default)] struct Site { i: usize, edge: f64, d: f64, post: [f64; 2], road: [f64; 2], face_road: f64, face_post: f64, raise: f64, kerb: f64, xy: Vec<f32>, mode: u8, at: [f64; 2], heading: f64, up: f64, last: f64 }
fn seed(n: i32) -> impl FnMut() -> f64 { let mut n = n; move || { n = n.wrapping_add(0x6D2B79F5); let u = |v: i32, k: u32| ((v as u32) >> k) as i32; let mut t = (n ^ u(n, 15)).wrapping_mul(1 | n); t = t.wrapping_add((t ^ u(t, 7)).wrapping_mul(61 | t)) ^ t; (t ^ u(t, 14)) as u32 as f64 / 4294967296.0 } }
/// map (east, north) to three's turn about +y
fn angle(dx: f64, dy: f64) -> f64 { dx.atan2(-dy) } fn wrap(a: f64) -> f64 { a.sin().atan2(a.cos()) }
/// The flag: its stick (eight sides, `foot` to `top`, `r` at its top and a little more at its foot) and its cloth square to it along +z, `hoist` by `fly` from `high` down, in six by twelve
/// pieces (the shader hangs it: src/rail/flagmen.ts). Twelve numbers a corner: place, normal, colour, then how far down the cloth and along it, and 1 where it is cloth
#[allow(clippy::too_many_arguments)]
#[wasm_bindgen] pub fn flag_corners(foot: f64, top: f64, r: f64, high: f64, hoist: f64, fly: f64, wood: &[f32], red: &[f32]) -> Vec<f32> {
    let (r1, h, mid) = (r * 1.15, top - foot, (top + foot) / 2.0); let mut o: Vec<f32> = vec![]; let mut put = |p: [f64; 3], n: [f64; 3], c: &[f32], u: [f64; 3]| { o.extend(p.map(|v| v as f32)); o.extend(n.map(|v| v as f32)); o.extend(&c[..3]); o.extend(u.map(|v| v as f32)); };
    let ring = |k: usize| (k as f64 / 8.0 * std::f64::consts::TAU).sin_cos(); let slope = (r1 - r) / h; let l = (1.0 + slope * slope).sqrt();
    for (r, y) in [(r, h / 2.0), (r1, -h / 2.0)] { for k in 0..=8 { let (s, c) = ring(k); put([r * s, y + mid, r * c], [s / l, slope / l, c / l], wood, [0.0; 3]); } }
    for (r, e) in [(r, 1.0), (r1, -1.0)] { for _ in 0..8 { put([0.0, h / 2.0 * e + mid, 0.0], [0.0, e, 0.0], wood, [0.0; 3]); } for k in 0..=8 { let (s, c) = ring(k); put([r * s, h / 2.0 * e + mid, r * c], [0.0, e, 0.0], wood, [0.0; 3]); } }
    for j in 0..=6 { for i in 0..=12 { let (u, v) = (j as f64 / 6.0, i as f64 / 12.0); put([0.0, high - u * hoist, v * fly], [1.0, 0.0, 0.0], red, [u, v, 1.0]); } } o
}
#[wasm_bindgen] pub fn flag_faces() -> Vec<u16> {
    let mut o = vec![]; for x in 0..8u16 { let (a, b, c, d) = (x, x + 9, x + 10, x + 1); o.extend([a, b, d, b, c, d]); }
    for k in 0..8u16 { o.extend([26 + k, 27 + k, 18 + k]); } for k in 0..8u16 { o.extend([44 + k, 43 + k, 35 + k]); }
    for j in 0..6u16 { for i in 0..12u16 { let a = 52 + j * 13 + i; let b = a + 13; o.extend([a, b, a + 1, a + 1, b, b + 1]); } } o
}
#[wasm_bindgen] pub struct Flagmen { f: Rc<Field>, s: Vec<Site>, o: [f64; 8] }
#[wasm_bindgen]
impl Flagmen {
    /// a man for each of these crossings
    #[wasm_bindgen(constructor)] pub fn new(x: &RailCrossings, at: &[u32]) -> Flagmen {
        let f = x.inner(); let s = at.iter().map(|i| { let i = *i as usize; let c = &f.x[i]; let mut rnd = seed(0x51a9 + i as i32 * 977); let side = if rnd() < 0.5 { -1.0 } else { 1.0 }; let edge = if rnd() < 0.5 { -1.0 } else { 1.0 };
            // (across the track: the table's reach, the strip the walkers stand back from and the cars' stop line, as the street simulation draws them (graph.rs set_rails); he stands
            //  halfway between the walkers' line and the cars')
            let w = c.d + 0.48; let (stop, walk) = ((w + 4.0).max(6.5), (w + 2.0).max(4.0)); let d = side * (stop + walk) / 2.0; let mid = (c.a + c.b) / 2.0; let road = c.point(mid + c.k * d, d);
            // (his post until the street simulation says where the sidewalk is: just inside the road's edge, which is the sidewalk's outer edge where there is one)
            let post = c.point((if edge < 0.0 { c.a } else { c.b }) + c.k * d - edge * KERB_IN, d);
            // (in the road he faces the cars on his side: along the road away from the track; at his post, the road)
            let t = c.dir(mid); let (rx, ry) = ((c.k * t[0] - t[1]) * side, (c.k * t[1] + t[0]) * side); Site { i, edge, d, post, road, face_road: angle(rx, ry), face_post: angle(road[0] - post[0], road[1] - post[1]), ..Default::default() } }).collect();
        Flagmen { f, s, o: [0.0; 8] }
    }
    /// ten numbers a man: his crossing, his post, his place in the road, the way he faces there, at his post, how high the sidewalk is and how far its kerb is from him, how far from the track
    pub fn rows(&self) -> Vec<f64> { self.s.iter().flat_map(|s| [s.i as f64, s.post[0], s.post[1], s.road[0], s.road[1], s.face_road, s.face_post, s.raise, s.kerb, s.d]).collect() }
    /// The places the street simulation is asked the sidewalk's height at (its own walk_raise, so he stands where its walkers do): along the line across the road at his distance from the
    /// track, from his spot in the road out past the road's edge
    pub fn asks(&mut self, k: usize) -> Vec<f32> { let s = &mut self.s[k]; let c = &self.f.x[s.i]; let from = (c.a + c.b) / 2.0 + c.k * s.d; let to = (if s.edge < 0.0 { c.a } else { c.b }) + c.k * s.d + s.edge * 0.5; let n = (((to - from).abs() / SEARCH).ceil() as usize + 1).max(2); let dir = if to < from { -1.0 } else { 1.0 };
        s.xy = (0..n).flat_map(|j| c.point(from + dir * j as f64 * SEARCH, s.d).map(|v| v as f32)).collect(); s.xy.clone() }
    /// The heights there: the first raised one is the kerb's face, he waits 0.6 m in from it on the sidewalk (a narrow one: its middle). No sidewalk: as laid, on the ground
    pub fn raised(&mut self, k: usize, up: &[f32]) { let s = &mut self.s[k]; let n = up.len().min(s.xy.len() / 2); let Some(f) = up[..n].iter().position(|u| *u > 0.0) else { return }; let mut e = f; while e + 1 < n && up[e + 1] > 0.0 { e += 1; }
        let at = (f + (KERB_IN / SEARCH).round() as usize).min(((f + e) as f64 / 2.0).round() as usize); s.post = [s.xy[at * 2] as f64, s.xy[at * 2 + 1] as f64]; s.raise = up[at] as f64; s.kerb = (at - f) as f64 * SEARCH + SEARCH / 2.0; s.face_post = angle(s.road[0] - s.post[0], s.road[1] - s.post[1]); }
    /// the men by how far their posts are from a place, nearest first: which, and how far
    pub fn nearest(&self, x: f64, y: f64) -> Vec<f64> { let mut o: Vec<[f64; 2]> = self.s.iter().enumerate().map(|(k, s)| [k as f64, (s.post[0] - x).hypot(s.post[1] - y)]).collect(); o.sort_by(|a, b| a[1].total_cmp(&b[1])); o.concat() }
    /// he is there from now on: at his post, or with a train already coming out in the road, flag up
    pub fn begin(&mut self, k: usize, shut: bool) { let s = &mut self.s[k]; (s.mode, s.at, s.heading, s.up) = if shut { (FLAG, s.road, s.face_road, 1.0) } else { (POST, s.post, s.face_post, 0.0) }; s.last = 0.0; self.tell(k); }
    /// his clip has begun again: how far it has carried him along
    pub fn clip(&mut self, k: usize, z: f64) { self.s[k].last = z; }
    /// `dt` s on, his walking clip having carried him to `z` along itself: what he does now (1 sets off walking, 2 is there); `out` then holds him
    pub fn step(&mut self, k: usize, dt: f64, z: f64, shut: bool) -> u8 {
        let s = &mut self.s[k]; let mut told = 0; if shut && (s.mode == POST || s.mode == BACK) { s.mode = OUT; told |= WALKS; s.last = z; } else if !shut && (s.mode == OUT || s.mode == FLAG) { s.mode = BACK; told |= WALKS; s.last = z; }
        let dz = z - s.last; s.last = z;
        if s.mode == OUT || s.mode == BACK {
            let to = if s.mode == OUT { s.road } else { s.post }; let (dx, dy) = (to[0] - s.at[0], to[1] - s.at[1]); let left = dx.hypot(dy); s.heading += wrap(angle(dx, dy) - s.heading) * (TURN * dt).min(1.0);
            // (his clip's travel along where he faces; slowing into the spot)
            let fwd = if dz > 0.0 && dz < 1.0 { dz.min(left) } else { 0.0 }; s.at[0] += s.heading.sin() * fwd; s.at[1] -= s.heading.cos() * fwd; if left < THERE { s.mode = if s.mode == OUT { FLAG } else { POST }; told |= STANDS; }
        } else { let face = if s.mode == FLAG { s.face_road } else { s.face_post }; s.heading += wrap(face - s.heading) * (3.0 * dt).min(1.0); }
        // (the flag: raised once he faces the cars, lowered as he leaves the road)
        let up = if s.mode == FLAG && wrap(s.face_road - s.heading).abs() < 0.35 { 1.0f64 } else { 0.0 }; let d = up - s.up; if d != 0.0 { s.up += d.signum() * d.abs().min(dt / RAISE); } self.tell(k); told
    }
    /// He, as last stepped: east, north, his heading, how high over the ground he stands (a raised sidewalk's top on his side of the kerb, the kerb walked down over a stride across its
    /// face as the street's walkers do: ped.rs kerb_up), how far his flag is up, eased, how far it is up, what he does, nothing
    pub fn out(&self) -> *const f64 { self.o.as_ptr() }
}
impl Flagmen { fn tell(&mut self, k: usize) { let s = &self.s[k]; let mut up = 0.0; if s.raise > 0.0 { let t = (s.at[0] - s.post[0]).hypot(s.at[1] - s.post[1]); let u = ((s.kerb + 0.25 - t) / 0.45).clamp(0.0, 1.0); up = s.raise * u * u * (3.0 - 2.0 * u); } self.o = [s.at[0], s.at[1], s.heading, up, s.up * s.up * (3.0 - 2.0 * s.up), s.up, s.mode as f64, 0.0]; } }
