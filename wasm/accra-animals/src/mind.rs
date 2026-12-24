//! What an animal does: stand, graze or peck, wander its area, lie, follow a path (ridden, led), stay on its rope, and a
//! dove's flight when someone comes too near. Slow choices by its own dice; everything the body shows is eased.
use crate::math::*;
use crate::pose::{Body, Do};
use crate::skel::*;
use crate::riders::Pair;

#[derive(Clone, Copy, PartialEq)]
pub enum Task { Stand, Graze, Lie, Wander, Path, Led, Tethered }
impl Task { pub fn of(k: u32) -> Task { use Task::*; [Stand, Graze, Lie, Wander, Path, Led, Tethered][(k as usize).min(6)] } }
#[derive(Clone, Copy, PartialEq)]
enum Now { Stand, Eat, Lie, Sit, Go, Fly }

pub struct Animal {
    pub id: u32, pub model: usize, pub fly_model: i32, pub layer: f32, pub task: Task, pub b: Body, pub d: Do, pub dye: [f32; 3], pub tack: f32, pub cloth: f32, pub rider: bool, pub handler: bool, pub pair: Pair,
    home: [f64; 2], home_yaw: f32, area: Vec<[f64; 2]>, r: f32, path: Vec<[f64; 2]>, walk: f32, looped: u32, gait: usize, seg: usize, back: bool,
    now: Now, left: f32, goal: [f64; 2], look: f32, look_left: f32, rng: Rng, air: [f64; 2], air_t: f32, air_len: f32, alt: f32,
    pub lod: u8, pub known: bool,
}
/// a kind's own speeds (walk, trot, canter; m/s) and how fast it turns (rad/s)
fn paces(k: Kind) -> ([f32; 3], f32) {
    use Kind::*;
    match k { Horse => ([1.45, 3.4, 6.2], 1.1), Dog => ([1.05, 2.3, 4.6], 2.8), Cat => ([0.65, 1.7, 3.6], 3.0), Cattle => ([0.95, 2.2, 4.0], 0.8), Goat => ([0.9, 1.9, 3.8], 2.2), Hen | Cock => ([0.42, 0.9, 1.6], 3.6), Chick => ([0.28, 0.6, 0.9], 4.5), Dove => ([0.26, 0.5, 0.7], 4.0) }
}
fn inside(a: &[[f64; 2]], p: [f64; 2]) -> bool {
    let mut c = false; let mut j = a.len() - 1;
    for i in 0..a.len() { if (a[i][1] > p[1]) != (a[j][1] > p[1]) && p[0] < (a[j][0] - a[i][0]) * (p[1] - a[i][1]) / (a[j][1] - a[i][1]) + a[i][0] { c = !c; } j = i; }
    c
}

impl Animal {
    /// `v`: id, model, flying model, layer, task, x, z, heading, size, dyes (tail, mane, feather), tack, cloth, rider, handler,
    /// radius, loop, gait, points of the area, points of the path, then the points
    pub fn new(v: &[f64], m: &[Model]) -> Animal {
        let f = |i: usize| v[i] as f32; let (na, np) = (v[19] as usize, v[20] as usize); let pts = |a: usize, n: usize| (0..n).map(|i| [v[a + i * 2], v[a + i * 2 + 1]]).collect::<Vec<_>>();
        let id = v[0] as u32; let mut rng = Rng(id.wrapping_mul(0x9e37_79b9) ^ (v[5] * 10.0) as i32 as u32 ^ ((v[6] * 10.0) as i32 as u32).rotate_left(13));
        let k = m[v[1] as usize].kind; let path = pts(21 + na * 2, np); let task = Task::of(v[4] as u32); let seed = rng.next();
        let b = Body { x: v[5], z: v[6], y: 0.0, yaw: f(7), clock: rng.next(), feet: Default::default(), pitch: 0.0, roll: 0.0, placed: false, size: f(8), seed };
        let mut a = Animal { id, model: v[1] as usize, fly_model: v[2] as i32, layer: f(3), task, b, d: Do::default(), dye: [f(9), f(10), f(11)], tack: f(12), cloth: f(13), rider: v[14] > 0.0, handler: v[15] > 0.0, pair: Pair::default(),
            home: [v[5], v[6]], home_yaw: f(7), area: pts(21, na), r: f(16), looped: v[17] as u32, gait: v[18] as usize, path, walk: rng.range(0.92, 1.08), seg: 0, back: false,
            now: Now::Stand, left: rng.range(0.0, 6.0), goal: [v[5], v[6]], look: 0.0, look_left: 0.0, rng, air: [0.0; 2], air_t: 0.0, air_len: 1.0, alt: 0.0, lod: 3, known: false };
        a.d.rider = a.rider;
        if task == Task::Lie { a.now = Now::Lie; a.d.lie = 1.0; a.left = 1e9; }
        if task == Task::Graze && !k.bird() { a.now = Now::Eat; a.left = a.rng.range(5.0, 40.0); a.d.graze = 1.0; }
        a
    }
    fn spot(&mut self) -> [f64; 2] {
        let r = if self.r > 0.0 { self.r } else { 5.0 };
        if self.area.len() > 2 {
            let (mut lo, mut hi) = ([f64::MAX; 2], [f64::MIN; 2]); for p in &self.area { for k in 0..2 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
            for _ in 0..12 { let p = [lo[0] + (hi[0] - lo[0]) * self.rng.next() as f64, lo[1] + (hi[1] - lo[1]) * self.rng.next() as f64]; if inside(&self.area, p) { return p; } }
            return self.home;
        }
        let (a, q) = (self.rng.next() * core::f32::consts::TAU, self.rng.next().sqrt() * r); [self.home[0] + (a.cos() * q) as f64, self.home[1] + (a.sin() * q) as f64]
    }
    fn choose(&mut self, k: Kind) {
        let c = self.rng.next(); let r = &mut self.rng; use Task::*;
        let (now, left) = match self.task {
            Stand => (Now::Stand, 20.0), Lie => (Now::Lie, 1e9),
            Graze | Tethered => if self.now != Now::Go && c < 0.55 && self.now == Now::Eat { (Now::Go, 60.0) } else if c < 0.88 { (Now::Eat, if k.bird() { r.range(2.0, 7.0) } else { r.range(12.0, 45.0) }) } else { (Now::Stand, r.range(3.0, 12.0)) },
            _ if k.bird() => if c < 0.45 { (Now::Eat, r.range(1.5, 5.0)) } else if c < 0.80 { (Now::Go, 30.0) } else { (Now::Stand, r.range(0.8, 3.5)) },
            _ if k.grazer() => if c < 0.45 { (Now::Eat, r.range(8.0, 30.0)) } else if c < 0.80 { (Now::Go, 60.0) } else { (Now::Stand, r.range(4.0, 15.0)) },
            _ => if c < 0.45 { (Now::Go, 60.0) } else if c < 0.72 { (Now::Stand, r.range(2.0, 9.0)) } else if c < 0.88 { (Now::Sit, r.range(8.0, 30.0)) } else { (Now::Lie, r.range(20.0, 90.0)) },
        };
        self.now = now; self.left = left;
        if now == Now::Go {
            self.goal = self.spot();
            if matches!(self.task, Graze | Tethered) { // a few steps on, not across the field
                let (dx, dz) = (self.goal[0] - self.b.x, self.goal[1] - self.b.z); let l = (dx * dx + dz * dz).sqrt().max(1e-3); let s = (1.0f64 + 3.0 * self.rng.next() as f64).min(l) / l; self.goal = [self.b.x + dx * s, self.b.z + dz * s];
            }
            self.gait = if matches!(k, Kind::Dog) && self.rng.next() < 0.35 { 1 } else { 0 };
        }
    }
    /// a frame of it: `eye` where the player is, `push` the way its neighbours press it
    pub fn think(&mut self, k: Kind, eye: [f64; 3], push: [f32; 2], dt: f32) {
        let (pace, turn_rate) = paces(k); let follow = matches!(self.task, Task::Path | Task::Led) && self.path.len() > 1;
        self.left -= dt; let mut want = 0.0f32; let mut to: Option<[f64; 2]> = None; let mut gait = 0;
        let (ex, ez) = ((eye[0] - self.b.x) as f32, (eye[2] - self.b.z) as f32); let near = (ex * ex + ez * ez).sqrt();
        if self.now == Now::Fly { self.fly(dt); return; }
        if k == Kind::Dove && self.fly_model >= 0 && !follow && self.task != Task::Stand && near < 3.2 && eye[1] < self.b.y as f64 + 3.0 {
            let mut g = self.spot(); for _ in 0..5 { let (dx, dz) = (g[0] - eye[0], g[1] - eye[2]); if dx * dx + dz * dz > 30.0 { break; } g = self.spot(); }
            self.air = [self.b.x, self.b.z]; self.goal = g; self.air_t = 0.0; let (dx, dz) = ((g[0] - self.b.x) as f32, (g[1] - self.b.z) as f32); self.air_len = (dx * dx + dz * dz).sqrt().max(1.0); self.now = Now::Fly; return;
        }
        if follow {
            let p = self.path[self.seg]; let (dx, dz) = ((p[0] - self.b.x) as f32, (p[1] - self.b.z) as f32);
            if dx * dx + dz * dz < (0.35 + 0.25 * self.d.speed).powi(2) * self.b.size.max(1.0) {
                let n = self.path.len();
                match self.looped { 0 => self.seg = (self.seg + 1) % n, 1 => { if self.back { if self.seg == 0 { self.back = false; self.seg = 1 } else { self.seg -= 1 } } else if self.seg + 1 == n { self.back = true; self.seg = n - 2 } else { self.seg += 1 } } _ => if self.seg + 1 < n { self.seg += 1 } else { self.task = Task::Stand } }
            }
            gait = self.gait.min(2); want = pace[gait]; if self.task == Task::Led { gait = 0; want = 1.15; } to = Some(self.path[self.seg]);
        } else {
            if self.left <= 0.0 { self.choose(k); }
            if self.now == Now::Go {
                let (dx, dz) = ((self.goal[0] - self.b.x) as f32, (self.goal[1] - self.b.z) as f32); let d = (dx * dx + dz * dz).sqrt();
                if d < 0.18 + 0.2 * self.b.size { self.left = 0.0; } else { gait = self.gait; to = Some(self.goal); want = pace[gait] * clamp(d / (0.6 + 0.5 * pace[gait]), 0.35, 1.0); }
            }
        }
        // up from lying or sitting before a step is taken; the neck up before it hurries
        let up = self.d.lie < 0.03 && self.d.sit < 0.03; if !up { want = 0.0; to = None; }
        let mut dyaw = 0.0;
        if let Some(t) = to {
            let (dx, dz) = ((t[0] - self.b.x) as f32 + push[0] * 1.5, (t[1] - self.b.z) as f32 + push[1] * 1.5); let e = turn(self.b.yaw, dx.atan2(dz));
            dyaw = clamp(e * 2.2, -turn_rate, turn_rate); if e.abs() > 1.2 { want *= 0.35; } else { want *= 1.0 - 0.4 * (e.abs() / 1.2); }
        } else if self.task == Task::Stand && up { let e = turn(self.b.yaw, self.home_yaw); if e.abs() > 0.2 { dyaw = clamp(e, -0.4, 0.4); } }
        want *= self.walk; let acc = pace[gait] * 0.9 + 0.3; self.d.speed = step_to(self.d.speed, want, acc * dt); self.d.turn = ease_to(self.d.turn, dyaw, 5.0, dt);
        // (the gait its speed calls for, with a little to spare either way)
        let g = self.d.gait; let v = self.d.speed / self.walk; let (a, b) = ((pace[0] + pace[1]) * 0.5, (pace[1] + pace[2]) * 0.5);
        self.d.gait = if v > b * 1.05 || (g == 2 && v > b * 0.92) { 2 } else if v > a * 1.05 || (g >= 1 && v > a * 0.92) { 1 } else { 0 };
        self.b.yaw += self.d.turn * dt; if self.b.yaw.abs() > 7.0 { self.b.yaw = turn(0.0, self.b.yaw); }
        let (s, c) = self.b.yaw.sin_cos(); self.b.x += (s * self.d.speed * dt) as f64; self.b.z += (c * self.d.speed * dt) as f64;
        if want == 0.0 && up && !follow && self.task != Task::Stand { self.b.x += (push[0] * 0.25 * dt) as f64; self.b.z += (push[1] * 0.25 * dt) as f64; }
        // its head: about at things, at whoever comes near
        self.look_left -= dt;
        if self.look_left < 0.0 { self.look_left = self.rng.range(1.2, if k.bird() { 2.5 } else { 7.0 }); self.look = if self.rng.next() < 0.45 { 0.0 } else { self.rng.range(-0.8, 0.8) }; }
        let see = near < 7.0 * self.b.size.max(0.6) && !follow && self.now != Now::Eat; let at = if see { clamp(turn(self.b.yaw, ex.atan2(ez)), -1.1, 1.1) } else { self.look * if want > 0.0 { 0.35 } else { 1.0 } };
        self.d.look = ease_to(self.d.look, at, if k.bird() { 14.0 } else { 3.0 }, dt); self.d.alert = ease_to(self.d.alert, if see { 1.0 } else { 0.0 }, 2.5, dt);
        let eat = self.now == Now::Eat && self.d.speed < 0.2 && up;
        if k.bird() { // pecks: quick stabs, a look round between
            let c = frac(self.left * 0.9 + self.b.seed); let peck = if c < 0.55 { 0.72 + 0.28 * (self.left * 17.0).sin() } else { 0.0 }; self.d.graze = ease_to(self.d.graze, if eat { peck } else { 0.0 }, 16.0, dt);
        } else { self.d.graze = step_to(self.d.graze, if eat { 1.0 } else { 0.0 }, dt * 0.8); }
        self.d.chew = ease_to(self.d.chew, if eat { 1.0 } else if k.grazer() && !follow { 0.35 } else { 0.0 }, 3.0, dt);
        self.d.lie = step_to(self.d.lie, if self.now == Now::Lie && self.d.speed < 0.05 { 1.0 } else { 0.0 }, dt * 0.7);
        self.d.sit = step_to(self.d.sit, if self.now == Now::Sit && self.d.speed < 0.05 { 1.0 } else { 0.0 }, dt * 1.3);
    }
    fn fly(&mut self, dt: f32) {
        self.d.speed = 0.0; self.d.graze = 0.0; self.d.alert = 0.0; let time = self.air_len / 6.5 + 0.9; self.air_t += dt / time; let t = self.air_t;
        if t >= 1.0 { self.now = Now::Stand; self.left = 1.5; self.d.fly = 0.0; self.alt = 0.0; self.b.x = self.goal[0]; self.b.z = self.goal[1]; self.b.placed = false; return; }
        self.d.fly = clamp(t * 9.0, 0.0, 1.0).min(clamp((1.0 - t) * 9.0, 0.0, 1.0)); self.d.flap += dt * core::f32::consts::TAU * if t < 0.35 || t > 0.8 { 8.0 } else { 5.0 };
        let k = ease(t) as f64; self.b.x = self.air[0] + (self.goal[0] - self.air[0]) * k; self.b.z = self.air[1] + (self.goal[1] - self.air[1]) * k;
        self.alt = (0.8 + 0.22 * self.air_len).min(5.0) * (core::f32::consts::PI * t).sin(); let (dx, dz) = ((self.goal[0] - self.air[0]) as f32, (self.goal[1] - self.air[1]) as f32); let e = turn(self.b.yaw, dx.atan2(dz)); self.b.yaw += e * (1.0 - (-7.0 * dt).exp());
    }
    pub fn altitude(&self) -> f32 { self.alt }
}
