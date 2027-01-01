//! How the regional jet flies (docs/research/flying). The game steps `fly::Fly` in its worker; `Flight` is the same for a page without one (playground/plane.html).
pub mod aboard;
pub mod eye;
pub mod field;
pub mod fly;
pub mod hands;
pub mod help;
pub mod jet;
pub mod lamps;
pub mod screens;
pub mod sound;
pub mod v3;
#[cfg(test)]
mod tests;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Flight { f: fly::Fly, left: f32, pose: [f64; 7], body: [f32; 16], eye: eye::Eye, tower: [f64; 3], foot: aboard::Aboard, hands: hands::Hands, screens: Option<screens::Screens>, lit: [f32; 20], ear: sound::Ear }
impl Default for Flight { fn default() -> Self { Self::new() } }
#[wasm_bindgen]
impl Flight {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Flight { Flight { f: fly::Fly::new(), left: 0.0, pose: [0.0; 7], body: [0.0; 16], eye: eye::Eye::default(), tower: [0.0, 0.0, 40.0], foot: Default::default(), hands: Default::default(), screens: None, lit: [0.0; 20], ear: Default::default() } }
    /// `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
    pub fn run(&mut self, dt: f32) { self.left = (self.left + dt).min(0.25); while self.left >= fly::DT { self.left -= fly::DT; self.f.step(); } self.put(); }
    /// where it stands between two steps: its middle of weight (east, north, up), and its turn (x, y, z, w; its own forward, left, up)
    fn put(&mut self) { let f = &self.f; let k = self.left; let q = f.q.on(f.w, k); self.pose = [f.at[0] + (f.v.0 * k) as f64, f.at[1] + (f.v.1 * k) as f64, f.at[2] + (f.v.2 * k) as f64, q.1 as f64, q.2 as f64, q.3 as f64, q.0 as f64];
        // the model as three holds it (x to its left, y up, z to its nose; its nose over the ground at 0)
        let [fo, l, u] = q.axes(); let t = |v: v3::V| [v.0, v.2, -v.1]; for (c, v) in [l, u, fo].into_iter().enumerate() { let v = t(v); self.body[c * 4..c * 4 + 3].copy_from_slice(&v); }
        let o = fo * jet::AFT - u * jet::UP; self.body[12] = (self.pose[0] + o.0 as f64) as f32; self.body[13] = (self.pose[2] + o.2 as f64) as f32; self.body[14] = -(self.pose[1] + o.1 as f64) as f32; self.body[15] = 1.0; }
    /// the jet's matrix, in three's axes
    pub fn body(&self) -> *const f32 { self.body.as_ptr() }
    /// seen from (eye.rs): which way, the looker's own turn (rad), how far; `look` gives the camera's matrix, and its fov
    pub fn watch(&mut self, kind: u32, right: f32, up: f32, far: f32) { self.eye.kind(kind); self.eye.look = [right, up]; self.eye.far = far; }
    pub fn tower(&mut self, x: f64, y: f64, z: f64) { self.tower = [x, y, z]; }
    pub fn look(&mut self, dt: f32) -> f32 { let a = &self.foot.o; self.eye.foot = [a[0], a[1], a[2] + a[5], a[3], a[4]]; let q = v3::Q(self.pose[6] as f32, self.pose[3] as f32, self.pose[4] as f32, self.pose[5] as f32); self.eye.step(&self.f, [self.pose[0], self.pose[1], self.pose[2]], q.axes(), self.tower, dt); self.eye.fov }
    /// on foot (aboard.rs): where one is (x, aft, floor, yaw, pitch, the eye over the floor, what is at hand)
    pub fn foot(&self) -> *const f32 { self.foot.o.as_ptr() }
    pub fn door(&mut self, open: bool) { self.foot.door = open; }
    pub fn place(&mut self, x: f32, aft: f32, up: f32, yaw: f32, pitch: f32) { self.foot.put(x, aft, up, yaw, pitch); self.eye.jump(); }
    pub fn turn(&mut self, yaw: f32, pitch: f32) { self.foot.turn(yaw, pitch); }
    pub fn stride(&mut self, right: f32, ahead: f32) { self.foot.stride(right, ahead); }
    // ---- the flight deck (hands.rs, screens.rs, wasm/accra-cockpit)
    /// a frame of the hands: bank, pitch, rudder, lever, brake, trim as the keys have them; `seated`: a pilot is
    #[allow(clippy::too_many_arguments)]
    pub fn hands(&mut self, dt: f32, seated: bool, bank: f32, pitch: f32, rudder: f32, lever: f32, brake: f32, trim: f32) { self.hands.step(&mut self.f, [bank, pitch, rudder, lever, brake, trim], seated, dt); }
    /// the pointer at a place in the view (-1 to 1 each way, `wide` the view's width over its height): the control there, or -1
    pub fn point(&mut self, x: f32, y: f32, wide: f32) -> i32 { if self.hands.held >= 0 { return self.hands.held; } let p = if x.abs() > 1.0 || y.abs() > 1.0 { None } else { self.eye.sight() }; self.hands.under = p.map_or(-1, |(p, d, fov)| { let (o, d) = hands::Hands::sight(p, d, fov, wide, x, y); self.hands.pick(o, d) }); self.hands.under }
    /// what stands about the field: six numbers a box (west, south, east, north, foot, top)
    pub fn walls(&mut self, b: &[f32]) { self.f.walls = b.chunks_exact(6).map(|b| [b[0], b[1], b[2], b[3], b[4], b[5]]).collect(); }
    /// how the frame the walls are in lies: its middle and its turn from the east (rad)
    pub fn lie(&mut self, x: f64, y: f64, turn: f64) { self.f.lie = [x, y, turn.cos(), turn.sin()]; }
    /// where its nose, tips and tail are: east and north of each; and the roofs there, given back
    pub fn reach(&self) -> Vec<f64> { self.f.reach().iter().flat_map(|p| [p[0], p[1]]).collect() }
    pub fn roofs(&mut self, at: &[f32]) { for (r, v) in self.f.roofs.iter_mut().zip(at) { *r = if v.is_finite() { *v } else { f32::MIN }; } }
    /// pushed back by a tug at so many m/s (0: let go); only from standing still
    pub fn tug(&mut self, speed: f32) { if speed == 0.0 || (self.f.o[fly::out::SPEED] < 1.0 && self.f.o[fly::out::WHEELS] >= 2.0 && self.f.c[fly::inp::THRUST] <= 0.0) { self.f.push = -speed; } }
    pub fn pushed(&self) -> bool { self.f.push != 0.0 }
    pub fn grab(&mut self) -> i32 { self.hands.down(&mut self.f) }
    pub fn drag(&mut self, dx: f32, dy: f32) { self.hands.drag(&mut self.f, dx, dy); }
    pub fn drop_it(&mut self) { self.hands.up(); }
    pub fn notch(&mut self, by: f32) -> bool { self.hands.wheel(&mut self.f, by) }
    pub fn press(&mut self, control: usize) { self.hands.press(&mut self.f, control); }
    pub fn control(&self, k: usize) -> f32 { self.hands.c[k] }
    pub fn set_control(&mut self, k: usize, v: f32) { self.hands.c[k] = v; }
    /// what the last touched control is and how it stands; what the page is to know (hands.rs `told`)
    pub fn said(&self) -> String { self.hands.words(&self.f) }
    pub fn told(&mut self) -> u32 { std::mem::take(&mut self.hands.told) }
    pub fn zoom(&mut self, k: f32) { self.eye.zoom = (self.eye.zoom * k).clamp(18.0, 78.0); }
    /// every part as it stands, four numbers each; and what they turn about (fixed): eight each
    pub fn parts(&self) -> *const f32 { self.hands.state.as_ptr() }
    pub fn part_table() -> Vec<f32> { (0..accra_cockpit::PARTS).flat_map(|k| { let p = accra_cockpit::of(k); let t = |v: accra_cockpit::P| [v[0], v[2], -v[1]]; let (o, k) = (t(p.o), t(p.k)); [o[0], o[1], o[2], if p.slides { 1.0 } else { 0.0 }, k[0], k[1], k[2], p.on as f32] }).collect() }
    /// the screens' places in their one picture, as shares of it; its size
    pub fn screen_table() -> Vec<f32> { let [w, h] = accra_cockpit::SHOW; accra_cockpit::SHOWN.iter().flat_map(|r| [r[0] / w, r[1] / h, r[2] / w, r[3] / h]).chain([w, h, screens::MOST as f32]).collect() }
    pub fn letters(&mut self, wide: &[f32]) { self.screens = Some(screens::Screens::new(wide)); }
    /// written again: how many plates and letters there are (0: nothing has changed)
    pub fn write(&mut self) -> usize { match &mut self.screens { Some(s) => if s.make(&self.f, &self.hands) { s.q.len() / 16 } else { 0 }, None => 0 } }
    pub fn written(&self) -> *const f32 { self.screens.as_ref().map_or(std::ptr::null(), |s| s.q.as_ptr()) }
    /// into a pilot's seat; and out of it
    pub fn seat(&mut self, left: bool) { self.eye.side = if left { 1.0 } else { -1.0 }; }
    pub fn rise(&mut self) { let (left, look) = (self.eye.side > 0.0, self.eye.look); self.foot.rise(left, [look[0], look[1] + eye::REST]); }
    pub fn view(&self) -> *const f32 { self.eye.m.as_ptr() }
    /// what is heard of it (sound.rs `Ear::hear`): seventeen numbers
    #[allow(clippy::too_many_arguments)]
    pub fn hear(&mut self, x: f32, y: f32, z: f32, rx: f32, ry: f32, rz: f32, inside: bool, runs: bool, dt: f32) -> *const f32 { self.ear.hear(&self.body, [x, y, z], [rx, ry, rz], inside, runs, &self.f.o, dt); self.ear.o.as_ptr() }
    /// an aircraft's own lamps (lamps.rs `craft`, twelve floats each)
    pub fn craft_lamps(jumbo: bool) -> Vec<f32> { lamps::craft(jumbo) }
    /// the apron's floodlight masts (field.rs): x, y, the way each faces, in the airport's plan
    pub fn masts() -> Vec<f32> { field::masts() }
    /// the landing lights' beam, twenty numbers, good until the next are asked for
    pub fn beam(&mut self) -> *const f32 { self.lit = lamps::beam(&self.body); self.lit.as_ptr() }
    /// a runway's lamps (lamps.rs, eight floats each)
    pub fn lamps(x: f64, y: f64, way: f32, long: f32, wide: f32, level: f32) -> Vec<f32> { lamps::runway([x, y], way, long, wide, level) }
    /// its paint, sixteen floats a piece; and what is solid of the stairs truck and the jumbo, as the physics takes it (field.rs)
    #[allow(clippy::too_many_arguments)]
    pub fn paint(x: f64, y: f64, way: f32, long: f32, wide: f32, near: u32, far: u32) -> Vec<f32> { let n = |v: u32| [(v / 10) as usize, (v % 10) as usize]; field::paint(x, y, way, long, wide, n(near), n(far)) }
    pub fn solids(jumbo: bool, e: f32, n: f32, up: f32, turn: f32) -> Vec<f32> { if jumbo { field::jumbo(e, n, up, turn) } else { field::truck(e, n, up, turn) } }
    /// met something solid, going so fast (m/s): a walking pace stops it, anything faster wrecks it
    pub fn met(&mut self, speed: f32) { if speed > 3.0 { self.f.crash(); } else { self.f.v = v3::V::default(); self.f.w = v3::V::default(); self.f.push = 0.0; self.f.events |= fly::event::SCRAPE; } }
    pub fn pose(&self) -> *const f64 { self.pose.as_ptr() }
    pub fn out(&self) -> *const f32 { self.f.o.as_ptr() }
    pub fn input(&mut self) -> *mut f32 { self.f.c.as_mut_ptr() }
    pub fn events(&mut self) -> u32 { std::mem::take(&mut self.f.events) }
    pub fn set_help(&mut self, bits: u32) { self.f.help = bits; }
    pub fn help(&self) -> u32 { self.f.help }
    pub fn air(&mut self, from: f32, speed: f32, rough: f32) { self.f.wind = v3::V(-from.sin() * speed, -from.cos() * speed, 0.0); self.f.rough = rough.clamp(0.0, 1.0); }
    pub fn ground(&mut self, level: f32, east: f32, north: f32) { self.f.ground = [level, east, north]; }
    pub fn runway(&mut self, x: f64, y: f64, way: f32, long: f32, level: f32) { self.f.runway = fly::Runway { at: [x, y], way, long, level }; }
    pub fn top(&mut self, low: f32, high: f32) { self.f.top = [low, high]; }
    pub fn stand(&mut self, x: f64, y: f64, heading: f32) { self.left = 0.0; self.f.stand(x, y, heading); self.hands.fresh(&mut self.f); self.eye.jump(); self.put(); }
    #[allow(clippy::too_many_arguments)]
    pub fn aloft(&mut self, x: f64, y: f64, z: f64, heading: f32, speed: f32, path: f32, landing: bool) { self.left = 0.0; self.f.aloft(x, y, z, heading, speed, path, landing); self.hands.fresh(&mut self.f); self.eye.jump(); self.put(); }
    pub fn crash(&mut self) { self.f.crash(); }
    /// its middle of weight in the model: aft of the nose, up from the ground
    pub fn middle() -> Vec<f32> { vec![jet::AFT, jet::UP] }
}
