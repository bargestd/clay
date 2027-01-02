//! The animals (Kobina, 22 Dec 2026): what each does (mind.rs), its gaits and poses on its own model's joints (pose.rs), and
//! which are drawn at which level. src/workers/animals.worker.ts calls `frame` once a frame and copies the reply; nothing is
//! allocated in a frame once its lists have grown. The work a frame is bounded by the preset's cap: of all the placements
//! only a share is looked at each frame to find which have come near.
mod ground;
mod math;
mod mind;
mod pose;
mod riders;
mod skel;
mod touch;
use ground::Ground;
use math::*;
use mind::Animal;
use pose::{feet, pose, Pose};
use riders::Riders;
use skel::*;

/// words an animal drawn
pub const INST: usize = 12;
const LEVELS: usize = 4;
pub struct World {
    models: Vec<Model>, all: Vec<Animal>, near: Vec<u32>, walk: usize, ground: Ground, cap: usize, reach: f32, now_reach: f32, bias: f32,
    lists: Vec<Vec<f32>>, tack: Vec<Vec<f32>>, bones: Vec<f32>, people: Riders, clock: f32, hold: i32, order: Vec<(f32, u32)>, out: Vec<f32>, freeze: bool,
    /// what their feet mark the ground with (touch.rs; nothing until a window is set)
    touch: accra_touch::Writer,
    /// the areas that notice animals, looked at ten times a second (none: nothing), and who came and went: the area, 1 in or 0 out, the animal's id
    areas: accra_areas::Areas, area_t: f32, came: Vec<f32>,
}
static mut W: Option<World> = None;
static mut F: Vec<f64> = Vec::new();
static mut G: Vec<f32> = Vec::new();
#[allow(static_mut_refs)]
fn w() -> &'static mut World { unsafe { W.as_mut().unwrap() } }
/// room for `n` f64 / f32 from the page
#[no_mangle] #[allow(static_mut_refs)] pub extern "C" fn doubles(n: usize) -> *mut f64 { unsafe { if F.len() < n { F.resize(n, 0.0); } F.as_mut_ptr() } }
#[no_mangle] #[allow(static_mut_refs)] pub extern "C" fn floats(n: usize) -> *mut f32 { unsafe { if G.len() < n { G.resize(n, 0.0); } G.as_mut_ptr() } }
#[allow(static_mut_refs)] fn f64s() -> &'static [f64] { unsafe { &F } }
#[allow(static_mut_refs)] fn f32s() -> &'static [f32] { unsafe { &G } }

/// `cap` the most drawn, `reach` how far (m), `bias` the levels' sizes on the screen times this
#[no_mangle] pub extern "C" fn start(cap: usize, reach: f32, bias: f32, x0: f64, z0: f64) {
    unsafe { W = Some(World::new(cap, reach, bias, x0, z0)); }
}
/// a model in the pack's order: head and tail of each bone, belly, size, first picture, then each bone's parent (in the f32 room)
#[no_mangle] pub extern "C" fn model(kind: u32, nb: usize) { let f = f32s(); let m = Model::new(Kind::of(kind), nb, f, &f[nb * 6 + 3..]); let w = w(); w.models.push(m); for _ in 0..LEVELS { w.lists.push(Vec::with_capacity(w.cap * INST)); } }
/// every animal at one level, for looking at it (the playground's `level`); under 0: by its size on the screen
#[no_mangle] pub extern "C" fn hold(l: i32) { w().hold = l; }
/// the last model's saddle and the halter's left side (in the f32 room): it has tack of its own shape, its lists after those before it
#[no_mangle] pub extern "C" fn ride() { let f = f32s(); let w = w(); let m = w.models.last_mut().unwrap(); m.ride = [f[0], f[1], f[2]]; m.bit = [f[3], f[4], f[5]]; m.tack = w.tack.len() as i32; for _ in 0..LEVELS { w.tack.push(Vec::with_capacity(w.cap * INST)); } }
/// the riders and handlers (riders.rs Riders::set, in the f32 room)
#[no_mangle] pub extern "C" fn people(n: usize) { let f = &f32s()[..n]; w().people.set(f); }
/// an animal (mind.rs Animal::new, in the f64 room); its id is used again only after `remove`
#[export_name = "add"] pub extern "C" fn add_animal(n: usize) { let w = w(); let a = Animal::new(&f64s()[..n], &w.models); w.all.push(a); }
#[no_mangle] pub extern "C" fn remove(id: u32) { let w = w(); if let Some(k) = w.all.iter().position(|a| a.id == id) { w.all.swap_remove(k); w.near.clear(); for a in &mut w.all { a.known = false; } w.walk = 0; } }
#[no_mangle] pub extern "C" fn corners(n: usize) { let w = w(); for q in f32s()[..n * 3].chunks_exact(3) { w.ground.put(q[0] as i32, q[1] as i32, q[2]); } }
#[no_mangle] pub extern "C" fn ground_changed() { w().ground.forget(); }
/// the areas that notice animals (accra-areas Areas::set, in the f64 room)
#[no_mangle] pub extern "C" fn areas(n: usize) { let w = w(); w.areas.set(&f64s()[..n]); w.area_t = 0.0; }
/// who came into one and went out of one in the last frame: how many floats, three each
#[no_mangle] pub extern "C" fn came() -> *const f32 { w().came.as_ptr() }
#[no_mangle] pub extern "C" fn came_len() -> usize { w().came.len() }
/// tools: every animal in the pose it has, not moving on
#[no_mangle] pub extern "C" fn freeze(on: u32) { w().freeze = on != 0; }
/// a frame. In the f64 room: the eye (x, y, z), dt, pixels a metre at a metre, the origin (x, z); then the view-projection
/// about the eye (16). The reply: counts, then the lists (World::reply)
#[no_mangle] pub extern "C" fn frame() -> *const f32 { let v = f64s(); let mut m = [0f32; 16]; for k in 0..16 { m[k] = v[7 + k] as f32; } let w = w(); w.frame([v[0], v[1], v[2]], v[3] as f32, v[4] as f32, [v[5], v[6]], &m); w.out.as_ptr() }
#[no_mangle] pub extern "C" fn frame_len() -> usize { w().out.len() }

/// the view's planes from the matrix about the eye: each a, b, c, d of unit normal
fn planes(m: &[f32; 16]) -> [[f32; 4]; 5] {
    let r = |i: usize| [m[i], m[4 + i], m[8 + i], m[12 + i]]; let (x, y, w) = (r(0), r(1), r(3)); let mut o = [[0.0; 4]; 5];
    for k in 0..4 { o[0][k] = w[k] + x[k]; o[1][k] = w[k] - x[k]; o[2][k] = w[k] + y[k]; o[3][k] = w[k] - y[k]; o[4][k] = w[k]; }
    for p in &mut o { let l = (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]).sqrt().max(1e-9); for q in p.iter_mut() { *q /= l; } } o
}

impl World {
    pub fn new(cap: usize, reach: f32, bias: f32, x0: f64, z0: f64) -> World {
        World { models: vec![], all: vec![], near: Vec::with_capacity(cap * 4), walk: 0, ground: Ground::new(x0, z0), cap, reach, now_reach: reach, bias, lists: vec![], tack: vec![],
            bones: Vec::with_capacity(cap * NB * 12), people: Riders::new(), clock: 0.0, hold: -1, order: Vec::with_capacity(cap * 4), out: Vec::new(), freeze: false, touch: accra_touch::Writer::new(accra_touch::BY_ANIMALS), areas: Default::default(), area_t: 0.0, came: vec![] }
    }
    /// who has come near and who has gone: a share of the placements a frame, all of them within about a second
    fn gather(&mut self, eye: [f64; 3]) {
        let n = self.all.len(); if n == 0 { return; } let far = (self.reach + 30.0) as f64;
        for _ in 0..(n / 60 + 32).min(n) {
            self.walk = (self.walk + 1) % n; let a = &mut self.all[self.walk]; let (dx, dz) = (a.b.x - eye[0], a.b.z - eye[2]);
            if !a.known && dx * dx + dz * dz < far * far { a.known = true; self.near.push(self.walk as u32); }
        }
        let all = &mut self.all; self.near.retain(|&k| { let a = &mut all[k as usize]; let (dx, dz) = (a.b.x - eye[0], a.b.z - eye[2]); let keep = dx * dx + dz * dz < (far + 20.0) * (far + 20.0); if !keep { a.known = false; a.b.placed = false; } keep });
    }
    pub fn frame(&mut self, eye: [f64; 3], dt: f32, fpx: f32, org: [f64; 2], vp: &[f32; 16]) {
        self.ground.frame(); self.gather(eye); let dt = dt.min(0.1);
        for l in self.lists.iter_mut().chain(self.tack.iter_mut()) { l.clear(); } self.bones.clear(); self.people.clear(); self.order.clear();
        for &k in &self.near { let a = &self.all[k as usize]; let (dx, dy, dz) = ((a.b.x - eye[0]) as f32, a.b.y - eye[1] as f32, (a.b.z - eye[2]) as f32); self.order.push(((dx * dx + dz * dz + if a.b.placed { dy * dy } else { 0.0 }).sqrt(), k)); }
        // (the nearest ones, as many as the preset draws: past that the reach comes in, and goes out again slowly)
        if self.order.len() > self.cap { self.order.select_nth_unstable_by(self.cap - 1, |a, b| a.0.total_cmp(&b.0)); self.now_reach = self.reach.min(self.order[self.cap - 1].0); self.order.truncate(self.cap); } else { self.now_reach = self.reach; }
        let pl = planes(vp); let t = (self.walk as f32 * 0.0) + self.time(dt);
        for q in 0..self.order.len() {
            let (dist, k) = self.order[q]; let k = k as usize; let mut push = [0.0f32; 2]; let (x, z) = (self.all[k].b.x, self.all[k].b.z); let me = self.models[self.all[k].model].size * self.all[k].b.size;
            for &(_, o) in &self.order { if o as usize == k { continue; } let b = &self.all[o as usize]; let (dx, dz) = ((x - b.b.x) as f32, (z - b.b.z) as f32); let r = 0.42 * (me + self.models[b.model].size * b.b.size) + 0.1; let d2 = dx * dx + dz * dz; if d2 < r * r { let d = d2.sqrt().max(0.02); let s = (r - d) / r / d; push[0] += dx * s; push[1] += dz * s; } }
            let kind = self.models[self.all[k].model].kind; if !self.freeze { self.all[k].think(kind, eye, push, dt); }
            let g = &mut self.ground; let a = &mut self.all[k]; let flying = a.d.fly > 0.0; let mi = if flying && a.fly_model >= 0 { a.fly_model as usize } else { a.model }; let m = &self.models[mi]; let s = a.b.size;
            // on its ground, or not drawn until that is known
            let Some(h) = g.at(a.b.x, a.b.z) else { continue }; let (sy, cy) = a.b.yaw.sin_cos(); let half = m.leg * 0.6 * s;
            let hf = g.at(a.b.x + (sy * half) as f64, a.b.z + (cy * half) as f64).unwrap_or(h); let hh = g.at(a.b.x - (sy * half) as f64, a.b.z - (cy * half) as f64).unwrap_or(h);
            let sd = 0.2 * m.leg * s; let hl = g.at(a.b.x + (cy * sd) as f64, a.b.z - (sy * sd) as f64).unwrap_or(h); let hr = g.at(a.b.x - (cy * sd) as f64, a.b.z + (sy * sd) as f64).unwrap_or(h);
            // the ground's slope under it, east and south, in one number (thousandths): its shadow lies along it
            let (gf, gs) = ((hf - hh) / (2.0 * half), (hl - hr) / (2.0 * sd)); let q = |v: f32| ((v.clamp(-1.0, 1.0) + 1.0) * 1000.0).round(); let lean = q(gf * sy + gs * cy) * 2048.0 + q(gf * cy - gs * sy);
            let y = (hf + hh) * 0.5; let pitch = -((hf - hh) / (2.0 * half)).atan() * if flying { 0.0 } else { 0.85 }; let roll = ((hl - hr) / (2.0 * sd)).atan() * if flying { 0.0 } else { 0.35 };
            if a.b.placed { a.b.y = ease_to(a.b.y, y, 14.0, dt); a.b.pitch = ease_to(a.b.pitch, pitch, 8.0, dt); a.b.roll = ease_to(a.b.roll, roll, 8.0, dt); } else { a.b.y = y; a.b.pitch = pitch; a.b.roll = roll; }
            let d = a.d; let were = a.b.feet.map(|f| f.up);
            if !self.freeze || !a.b.placed { feet(m, &mut a.b, &d, dt, |x, z| g.at(x, z).unwrap_or(h)); }
            if self.touch.on() { touch::feet(&mut self.touch, m, &a.b, &d, were, a.id); }
            // seen? (its shadow may be where it is not: the ball is wide)
            let alt = a.altitude(); let c = [(a.b.x - eye[0]) as f32, a.b.y + alt + m.leg * s - eye[1] as f32, (a.b.z - eye[2]) as f32]; let rad = m.size * s * 1.6;
            if pl.iter().any(|p| p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -rad) { continue; }
            let px = m.size * s * fpx / dist.max(0.3) * self.bias; if px < 5.0 { continue; }
            let at = [240.0, 95.0, 36.0]; let mut lv = at.iter().position(|&v| px > v).unwrap_or(3); let was = a.lod as usize; if lv != was && was < 4 && lv.abs_diff(was) == 1 { let e = at[lv.min(was)]; if (px / e - 1.0).abs() < 0.08 { lv = was; } } if self.hold >= 0 { lv = self.hold as usize; } a.lod = lv as u8;
            let row = (self.bones.len() / (NB * 12)) as f32; let mut o = Pose { p: [[0.0; 3]; NB], r: [M::I; NB] }; pose(m, &a.b, &d, t, &mut o);
            for b in 0..NB { if b < m.nb { let r = &o.r[b].0; let q = sub(o.p[b], o.r[b].v(m.head[b])); for i in 0..3 { self.bones.extend_from_slice(&[r[0][i], r[1][i], r[2][i], q[i]]); } } else { self.bones.extend_from_slice(&[0.0; 12]); } }
            // (smaller at the end of its reach rather than gone at once)
            let fade = ease((self.now_reach - dist) / (0.06 * self.now_reach)); if fade < 0.02 { self.bones.truncate(row as usize * NB * 12); continue; }
            let inst = [(a.b.x - org[0]) as f32, a.b.y + alt, (a.b.z - org[1]) as f32, s, a.b.yaw, if mi == a.model { a.layer } else { m.layer }, row, fade, a.dye[0], a.dye[1], if flying { -alt } else { a.dye[2] }, lean];
            self.lists[mi * LEVELS + lv].extend_from_slice(&inst);
            if a.tack > 0.0 && m.tack >= 0 { let mut i2 = inst; i2[8] = a.cloth; i2[9] = a.tack; self.tack[m.tack as usize + lv].extend_from_slice(&i2); }
            if a.rider || a.handler {
                let (x0, z0, y0) = (a.b.x, a.b.z, a.b.y + alt); let (sy, cy) = a.b.yaw.sin_cos(); let led = a.pair.handler;
                self.people.mount(m, &a.b, &d, &o, [inst[0], y0, inst[2]], a.id, a.rider, a.handler, dist, fade, t, dt, &mut a.pair, |q| g.at(x0 + (q[0] * cy + q[2] * sy) as f64, z0 + (q[2] * cy - q[0] * sy) as f64).unwrap_or(h) - y0);
                if self.touch.on() && a.handler { touch::handler(&mut self.touch, m, &a.b, &d, led, a.pair.handler, a.id); }
            }
        }
        self.look(dt); self.reply();
    }
    /// those near enough to be moved stand where they are; the rest are where they were put
    fn look(&mut self, dt: f32) {
        self.came.clear(); if self.areas.is_empty() { return; } self.area_t += dt; if self.area_t < 0.1 { return; } self.area_t = 0.0;
        for &k in &self.near { let a = &self.all[k as usize]; if a.b.placed { self.areas.mark(a.b.x, (a.b.y + a.altitude()) as f64, a.b.z, accra_areas::ANIMALS, a.id); } }
        let came = &mut self.came; self.areas.told(|area, inside, id| came.extend_from_slice(&[area as f32, inside as u32 as f32, id as f32]));
    }
    fn time(&mut self, dt: f32) -> f32 { if !self.freeze { self.clock = (self.clock + dt) % 4096.0; } self.clock }
    /// words: animals drawn, near, all, the reach now, corners asked for, lists, the clock; the lists' counts; the people's
    /// (riders.rs reply: a count a list, their hair's, the ropes'); then each animal list, the corners (i, j), the people's
    /// records, their hair's list, the ropes, the bones
    fn reply(&mut self) {
        let o = &mut self.out; o.clear(); let drawn = self.bones.len() / (NB * 12);
        o.extend_from_slice(&[drawn as f32, self.near.len() as f32, self.all.len() as f32, self.now_reach, (self.ground.ask.len() / 2) as f32, (self.lists.len() + self.tack.len()) as f32, self.clock]);
        for l in self.lists.iter().chain(self.tack.iter()) { o.push((l.len() / INST) as f32); }
        let counts = o.len(); o.resize(counts + riders::WHO * riders::PL + 2, 0.0);
        for l in self.lists.iter().chain(self.tack.iter()) { o.extend_from_slice(l); }
        for &a in &self.ground.ask { o.push(a as f32); } self.people.reply(o, counts); o.extend_from_slice(&self.bones);
    }
}

#[cfg(test)]
mod tests;
