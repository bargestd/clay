//! Who rides and who leads: Adam's street people (src/npc) as the records their own shader reads (six texels: place twice,
//! clip, look, cloth, skin), in the poses tools/animals/ridepose.mjs baked; and the ropes from their hands to the halter.
use crate::math::*; use crate::skel::*; use crate::pose::{Body, Do, Pose};
pub const PERSON: usize = 24; pub const ROPE: usize = 12; pub const WHO: usize = 4; pub const PL: usize = 3;
/// one of the four people: its skeleton's first row, its clips (idle, walk, trot, canter: first row, rows), metres a turn of its walk
#[derive(Default, Clone, Copy)] pub struct Who { pub base: f32, pub clip: [[f32; 2]; 4], pub stride: f32 }
/// one person's own time: how far through the clip, which it was in, the row it left and when
#[derive(Default, Clone, Copy)] pub struct Go { t: f32, clip: u8, on: bool, from: f32, at: f32, row: f32 }
#[derive(Default, Clone, Copy)] pub struct Pair { pub rider: Go, pub handler: Go }
pub struct Riders { pub who: [Who; WHO], pub hands: Vec<f32>, pub near: f32, pub mid: f32, pub hair: f32, pub most: usize, pub n: usize, pub lists: Vec<Vec<f32>>, pub ropes: Vec<f32>, pub cards: Vec<f32> }

fn pack(c: [f32; 3]) -> f32 { let q = |x: f32| (clamp(x, 0.0, 1.0).sqrt() * 255.0 + 0.5).floor(); q(c[0]) * 65536.0 + q(c[1]) * 256.0 + q(c[2]) }
fn h(id: u32, k: u32) -> f32 { Rng(id.wrapping_mul(0x9e37_79b9) ^ k.wrapping_mul(0x85eb_ca6b)).next() }
/// a skin from deep to light, most people in the middle (accra-sim ped.rs dress)
fn skin(u: f32, w: f32) -> [f32; 3] {
    const S: [[f32; 3]; 5] = [[0.100, 0.034, 0.016], [0.150, 0.051, 0.024], [0.200, 0.068, 0.031], [0.245, 0.082, 0.038], [0.300, 0.104, 0.050]];
    let x = if u < 0.14 { u / 0.14 * 0.6 } else if u < 0.46 { 0.6 + (u - 0.14) / 0.32 * 0.9 } else if u < 0.80 { 1.5 + (u - 0.46) / 0.34 } else { 2.5 + (u - 0.80) / 0.2 * 0.8 };
    let (a, f) = (x as usize, x.fract()); let warm = 0.07 * (w - 0.5); [mix(S[a][0], S[a + 1][0], f) * (1.0 + warm), mix(S[a][1], S[a + 1][1], f), mix(S[a][2], S[a + 1][2], f) * (1.0 - warm)]
}
const TOPS: [[f32; 3]; 7] = [[0.72, 0.72, 0.70], [0.02, 0.02, 0.025], [0.45, 0.05, 0.10], [0.06, 0.16, 0.42], [0.62, 0.30, 0.36], [0.05, 0.28, 0.20], [0.33, 0.45, 0.62]];
const LEGS: [[f32; 3]; 5] = [[0.05, 0.09, 0.20], [0.40, 0.31, 0.19], [0.03, 0.03, 0.035], [0.12, 0.13, 0.10], [0.06, 0.20, 0.28]];
/// where a handler walks: at the horse's near side, by its head (its own frame, m)
pub fn beside(m: &Model, s: f32) -> V { [0.62 * s, 0.0, (m.bit[2] - 0.10) * s] }
impl Go {
    /// the clip `c` of `w` at `t` of its turn: the row, and the change from another clip begun
    fn play(&mut self, w: &Who, c: usize, t: f32, time: f32) {
        if self.on && self.clip != c as u8 { self.from = self.row.floor(); self.at = time; }
        if !self.on { self.at = -1000.0; self.from = 0.0; }
        self.on = true; self.clip = c as u8; self.t = t; self.row = w.clip[c][0] + frac(t) * w.clip[c][1];
    }
    /// its clip and how far through it, in turns; None: not about yet (touch.rs)
    pub fn turns(&self) -> Option<(u8, f32)> { self.on.then_some((self.clip, self.t)) }
}
impl Riders {
    pub fn new() -> Riders { Riders { who: Default::default(), hands: vec![], near: 0.0, mid: 0.0, hair: 0.0, most: 0, n: 0, lists: vec![vec![]; WHO * PL], ropes: vec![], cards: vec![] } }
    /// near and middle levels' reach, the hair cards', the most drawn, a skeleton's rows; for each: skeleton, stride, clips (4 x first, rows); then the hands
    pub fn set(&mut self, f: &[f32]) {
        self.near = f[0]; self.mid = f[1]; self.hair = f[2]; self.most = f[3] as usize; let rows = f[4];
        for k in 0..WHO { let q = &f[5 + k * 10..]; let w = &mut self.who[k]; w.base = q[0] * rows; w.stride = q[1]; for c in 0..4 { w.clip[c] = [q[2 + c * 2], q[3 + c * 2]]; } }
        self.hands = f[5 + WHO * 10..].to_vec();
        for l in &mut self.lists { l.reserve(self.most * PERSON); } self.ropes.reserve(self.most * 3 * ROPE);
    }
    pub fn clear(&mut self) { for l in &mut self.lists { l.clear(); } self.ropes.clear(); self.cards.clear(); self.n = 0; }
    fn hand(&self, w: &Who, g: &Go, side: usize) -> V {
        let c = w.clip[g.clip as usize]; let (a, f) = (g.row.floor(), g.row.fract()); let b = if a + 1.0 >= c[0] + c[1] { c[0] } else { a + 1.0 };
        let q = |r: f32| { let o = r as usize * 6 + side * 3; [self.hands[o], self.hands[o + 1], self.hands[o + 2]] }; let (p, n) = (q(a), q(b)); [mix(p[0], n[0], f), mix(p[1], n[1], f), mix(p[2], n[2], f)]
    }
    fn person(&mut self, k: usize, g: &Go, at: V, floor: f32, yaw: f32, dist: f32, fade: f32, time: f32, id: u32) {
        let w = self.who[k]; let woman = k == 1; let rides = k < 2; let u = |n: u32| h(id, n + k as u32 * 16);
        let lv = if dist < self.near { 0 } else if dist < self.mid { 1 } else { 2 };
        // (face, hairstyle: short hair on the men, a high bun on the woman; closed shoes)
        let style = if woman { 9.0 } else { (u(9) * 1.999).floor() }; let look = (u(1) * 7.999).floor() + if woman { 8.0 } else { 0.0 } + style * 32.0;
        let top = if rides { TOPS[(u(2) * 6.999) as usize] } else { [0.84, 0.60, 0.02] }; let leg = LEGS[(u(3) * 4.999) as usize]; let d = 0.85 + 0.25 * u(4);
        let top = if rides { mul(top, d) } else { mul(top, 0.92 + 0.08 * u(4)) };
        self.lists[k * PL + lv].extend_from_slice(&[at[0], floor, at[2], yaw, at[0], at[1], at[2], yaw,
            w.base + w.clip[g.clip as usize][0], w.clip[g.clip as usize][1], 1.0, time - (g.row - w.clip[g.clip as usize][0]) / 30.0, w.base + g.from, look, fade, g.at,
            pack(top), pack(mul(leg, d)), pack([0.05; 3]), pack([0.05; 3]), pack(skin(u(5), u(6))), 1.0 + 4.0 * (u(7) * 7.999).floor() + 32.0 * (u(8) * 7.999).floor() + if woman { 512.0 } else { 0.0 }, pack([0.25, 0.27, 0.30]), 0.0]);
        self.n += 1;
    }
    /// the people of one horse: `o` its pose, `at` its place about the origin, `ground` under a place about it (m, its own frame)
    #[allow(clippy::too_many_arguments)]
    pub fn mount(&mut self, m: &Model, b: &Body, d: &Do, o: &Pose, at: V, id: u32, rides: bool, led: bool, dist: f32, fade: f32, time: f32, dt: f32, p: &mut Pair, mut ground: impl FnMut(V) -> f32) {
        if m.ride[1] <= 0.0 { return; } let s = b.size; let (sy, cy) = b.yaw.sin_cos(); let out = |q: V| add(at, [q[0] * cy + q[2] * sy, q[1], q[2] * cy - q[0] * sy]);
        let of = |bone: usize, q: V| mul(add(o.p[bone], o.r[bone].v(sub(q, m.head[bone]))), s);
        let bit = |side: f32| of(HEAD, [m.bit[0] * side, m.bit[1], m.bit[2]]); let ropes = dist < self.mid && fade > 0.5;
        if rides && self.n < self.most {
            let k = (h(id, 90) < 0.5) as usize; let w = self.who[k]; let clip = if d.speed < 0.15 { 0 } else { 1 + d.gait.min(2) };
            let t = if clip == 0 { p.rider.t + dt / 5.0 } else { b.clock }; p.rider.play(&w, clip, t, time); let seat = of(SPINE, m.ride); let g = p.rider; self.person(k, &g, out(seat), at[1], b.yaw, dist, fade, time, id);
            if ropes { for (side, x) in [(0, 1.0f32), (1, -1.0)] { // (the reins: past the neck's side, hanging a little)
                let (a, c) = (out(bit(x)), out(add(seat, self.hand(&w, &g, side)))); self.ropes.extend_from_slice(&[a[0], a[1], a[2], 0.0, c[0], c[1], c[2], 0.005, x * 0.13 * cy, -0.05, -x * 0.13 * sy, 0.0]);
            } }
        }
        if led && self.n < self.most {
            let k = 2 + (h(id, 91) < 0.5) as usize; let w = self.who[k]; let clip = if d.speed < 0.15 { 0 } else { 1 };
            let t = if clip == 0 { p.handler.t + dt / 4.0 } else { p.handler.t + d.speed * dt / w.stride }; p.handler.play(&w, clip, t, time);
            // at the horse's near side, by its head, the right hand up at the rope
            let mut q = beside(m, s); q[1] = ground(q); let g = p.handler; self.person(k, &g, out(q), at[1] + q[1], b.yaw, dist, fade, time, id);
            if ropes { let (a, c) = (out(bit(1.0)), out(add(q, self.hand(&w, &g, 1)))); self.ropes.extend_from_slice(&[a[0], a[1], a[2], 1.0, c[0], c[1], c[2], 0.008, 0.0, -0.06, 0.0, 0.0]); }
        }
    }
    /// the lists one after the other (their counts to `counts`), then the woman's hair's list: four of her records' first texels to a texel
    pub fn reply(&mut self, out: &mut Vec<f32>, counts: usize) {
        let a = out.len(); let mut at = 0;
        for (k, l) in self.lists.iter().enumerate() { let n = l.len() / PERSON; out[counts + k] = n as f32; if k / PL == 1 && k % PL < 2 && self.hair > 0.0 { for i in 0..n { self.cards.push(((at + i) * 6) as f32); } } at += n; out.extend_from_slice(l); }
        out[counts + WHO * PL] = self.cards.len() as f32; let c = self.cards.len().div_ceil(4) * 4; out.extend_from_slice(&self.cards); out.resize(a + at * PERSON + c, 0.0);
        out[counts + WHO * PL + 1] = (self.ropes.len() / ROPE) as f32; out.extend_from_slice(&self.ropes);
    }
}
