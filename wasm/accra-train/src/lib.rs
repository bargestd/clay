//! The railway's own geometry and driving (docs/research/train, 29 Dec 2026). Made once at load, never in a frame, but
//! for the driving's step.
mod cab;
pub mod desk;
pub mod doors;
pub mod drive;
pub mod hands;
mod keep;
pub mod stand;
pub mod station;
pub mod stage;
pub mod approach; pub mod laid;
pub mod boarding; pub mod stationwork;
pub mod lamps;
pub mod pack;
pub mod sounds;
pub mod pesa;
pub mod saloon;
pub mod side;
pub mod skin;
pub mod screen;
pub mod solid;
pub mod stones;
pub mod way;
use wasm_bindgen::prelude::*;

/// a mesh handed over: numbers a vertex as its reader takes them, and the triangles
#[wasm_bindgen]
pub struct Mesh { v: Vec<f32>, i: Vec<u32> }
#[wasm_bindgen]
impl Mesh {
    /// (made once: copied out)
    pub fn vertices(&self) -> Vec<f32> { self.v.clone() }
    pub fn indices(&self) -> Vec<u32> { self.i.clone() }
    /// loose stones' corners as the track's shader keeps its parts': along, `part`, across, seed
    pub fn marks(&self, part: f32) -> Vec<f32> { self.v.chunks_exact(6).flat_map(|c| [c[3], part, c[4], c[5]]).collect() }
}

/// a piece of track's loose stones: `len` m long, `n` of them (stones.rs)
#[wasm_bindgen]
pub fn loose_stones(len: f32, n: u32, seed: u32) -> Mesh { let (v, i) = stones::piece(len, n, seed); Mesh { v, i } }

/// a solid handed over: places (3), normals (3, bytes), paint, part, u, v (4 bytes), triangles
#[wasm_bindgen]
pub struct Model { s: solid::Solid }
#[wasm_bindgen]
impl Model {
    /// (made once: copied out). x along the car, y up, z to its right: three's axes
    pub fn places(&self) -> Vec<f32> { self.s.p.chunks_exact(3).flat_map(|p| [p[0], p[2], -p[1]]).collect() }
    pub fn normals(&self) -> Vec<i8> { self.s.n.chunks_exact(3).flat_map(|n| { let q = |v: f32| (v * 127.0).round() as i8; [q(n[0]), q(n[2]), q(-n[1]), 0] }).collect() }
    pub fn paint(&self) -> Vec<u8> { self.s.a.clone() }
    pub fn indices(&self) -> Vec<u32> { self.s.i.clone() }
}
/// the models as they ship (pack.rs), read out one by one
#[wasm_bindgen]
pub struct Pack { m: Vec<pack::Part>, b: Vec<Vec<u8>> }
#[wasm_bindgen]
impl Pack {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: &[u8]) -> Result<Pack, String> { let (m, b) = pack::read(bytes).ok_or("not a pack of the train's models")?; Ok(Pack { m, b }) }
    pub fn places(&mut self, k: usize) -> Vec<f32> { std::mem::take(&mut self.m[k].p) }
    pub fn normals(&mut self, k: usize) -> Vec<i8> { std::mem::take(&mut self.m[k].n) }
    pub fn paint(&mut self, k: usize) -> Vec<u8> { std::mem::take(&mut self.m[k].a) }
    pub fn indices(&mut self, k: usize) -> Vec<u32> { std::mem::take(&mut self.m[k].i) }
    pub fn plain(&mut self, k: usize) -> Vec<u8> { std::mem::take(&mut self.b[k]) }
}
/// a car of unit 002 at a level: its solid, then its glass
#[wasm_bindgen]
pub fn pesa_car(red: bool, level: u32) -> Vec<Model> { let (s, g) = pesa::car(red, level); vec![Model { s }, Model { s: g }] }
/// what casts a car's shadow: its third level without its panes, so that the sun comes in through them
#[wasm_bindgen]
pub fn pesa_shell(red: bool) -> Model { let (mut s, _) = pesa::car(red, 2); let a = std::mem::take(&mut s.a); s.i = s.i.chunks_exact(3).filter(|t| !(pesa::id::GLASS..=pesa::id::SCREEN).contains(&a[t[0] as usize * 4])).flatten().copied().collect(); s.a = a; Model { s } }
#[wasm_bindgen]
pub fn pesa_bogie(joint: bool, level: u32) -> Model { Model { s: pesa::bogie(joint, level) } }

/// the desk's model at a level, then the ink and glass over it
#[wasm_bindgen]
pub fn pesa_desk(level: u32) -> Vec<Model> { let d = desk::Desk::new(level); vec![Model { s: d.s }, Model { s: d.d }] }

/// the saloon made at load: both cars' shells, Kobina's seats with the light each stands in, the maps the sun is stopped by (saloon.rs)
#[wasm_bindgen]
pub struct SaloonMaker { m: Vec<saloon::Mesh>, l: Vec<saloon::Light> }
#[wasm_bindgen]
impl SaloonMaker {
    /// `seats`: public/textures/seats.bin
    #[wasm_bindgen(constructor)]
    pub fn new(seats: &[u8]) -> SaloonMaker { SaloonMaker { m: saloon::unpack(seats), l: vec![saloon::Light::new(false), saloon::Light::new(true)] } }
    /// the seats alone: the rest is in the pack
    pub fn seats_only(seats: &[u8]) -> SaloonMaker { SaloonMaker { m: saloon::unpack(seats), l: vec![] } }
    pub fn shell(&self, red: bool, level: u32) -> Vec<Model> { let (s, g) = saloon::shell(red, level, &self.l[red as usize]); vec![Model { s }, Model { s: g }] }
    pub fn seat_places(&self, k: usize) -> Vec<f32> { self.m[k].p.concat() }
    pub fn seat_normals(&self, k: usize) -> Vec<i8> { self.m[k].n.iter().flat_map(|n| [(n[0] * 127.0) as i8, (n[1] * 127.0) as i8, (n[2] * 127.0) as i8, 0]).collect() }
    pub fn seat_uvs(&self, k: usize) -> Vec<u16> { self.m[k].uv.clone() }
    pub fn seat_indices(&self, k: usize) -> Vec<u32> { self.m[k].i.clone() }
    pub fn seat_light(&self, kind: usize) -> Vec<u8> { saloon::seat_light(&self.m, kind, &self.l) }
    pub fn tops(&self) -> Vec<u8> { [&self.l[0].tops.0[..], &self.l[1].tops.0[..]].concat() }
    pub fn mask(&self) -> Vec<u8> { saloon::mask() }
}
/// which seats are drawn this frame, at which level (saloon.rs `Pick`); read where it lies
#[wasm_bindgen]
pub struct SeatPick { p: saloon::Pick, w: [f32; 16], v: [f32; 24], e: [f32; 6] }
#[wasm_bindgen]
impl SeatPick {
    #[wasm_bindgen(constructor)]
    pub fn new() -> SeatPick { SeatPick { p: saloon::Pick::new(), w: [0.0; 16], v: [0.0; 24], e: [0.0; 6] } }
    /// where the page writes the car's matrix, the view's six planes, and the eye with the three levels' ends
    pub fn matrix(&self) -> *const f32 { self.w.as_ptr() }
    pub fn planes(&self) -> *const f32 { self.v.as_ptr() }
    pub fn eye(&self) -> *const f32 { self.e.as_ptr() }
    pub fn begin(&mut self) { self.p.begin(); }
    pub fn car(&mut self, red: bool, door_l: f32, door_r: f32, lit: bool) { let (e, d) = ([self.e[0], self.e[1], self.e[2]], [self.e[3], self.e[4], self.e[5]]); self.p.car(red, &self.w, &e, &self.v, &d, [door_l, door_r, lit as u32 as f32]); }
    pub fn count(&self, k: usize) -> usize { self.p.a[k].len() / 8 }
    pub fn places(&self, k: usize) -> *const f32 { self.p.m[k].as_ptr() }
    pub fn states(&self, k: usize) -> *const f32 { self.p.a[k].as_ptr() }
    /// how many of a kind both cars hold
    pub fn seats(&self, kind: usize) -> usize { [false, true].iter().map(|r| saloon::seats(*r).iter().filter(|s| s.kind == kind).count()).sum() }
}
impl Default for SeatPick { fn default() -> Self { Self::new() } }

/// what is heard of a train this frame (sounds.rs); read where it lies
#[wasm_bindgen]
pub struct TrainSounds { s: sounds::Sounds, w: [f32; 32] }
#[wasm_bindgen]
impl TrainSounds {
    #[wasm_bindgen(constructor)]
    pub fn new() -> TrainSounds { TrainSounds { s: sounds::Sounds::default(), w: [0.0; 32] } }
    /// where its two cars' matrices go
    pub fn cars(&self) -> *const f32 { self.w.as_ptr() }
    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, of: &mut Driving, x: f32, y: f32, z: f32, rx: f32, ry: f32, rz: f32, dt: f32) -> usize { self.s.step(&mut of.d, &self.w, &sounds::Ear { at: [x, y, z], right: [rx, ry, rz] }, dt); self.s.n }
    /// the sound `test_names` has at `k`, alone; 99: enough
    pub fn test(&mut self, k: usize) { if k == 99 { self.s.stop(); } else { self.s.test(k); } }
    pub fn level(&mut self, kind: usize, to: f32) { if let Some(l) = self.s.level.get_mut(kind) { *l = to.clamp(0.0, 4.0); } }
    /// how long the rails it runs on are, bolted end to end (m); 0: welded
    pub fn rails(&mut self, long: f32) { self.s.rails = long; }
    pub fn engines(&self) -> *const f32 { self.s.eng.as_ptr() }
    pub fn runs(&self) -> *const f32 { self.s.run.as_ptr() }
    pub fn hear(&self) -> *const f32 { self.s.hear.as_ptr() }
    pub fn shots(&self) -> *const f32 { self.s.shot.as_ptr() }
}
impl Default for TrainSounds { fn default() -> Self { Self::new() } }

/// what the trains' lamps light this frame (lamps.rs); read where it lies
#[wasm_bindgen]
pub struct TrainLamps { l: lamps::Lamps, w: [f32; 16] }
#[wasm_bindgen]
impl TrainLamps {
    #[wasm_bindgen(constructor)]
    pub fn new() -> TrainLamps { TrainLamps { l: lamps::Lamps::new(), w: [0.0; 16] } }
    pub fn matrix(&self) -> *const f32 { self.w.as_ptr() }
    pub fn begin(&mut self, x: f32, y: f32, z: f32) { self.l.begin(); self.l.eye = [x, y, z]; }
    pub fn car(&mut self, red: bool, front: u32, lit: bool, left: f32, right: f32) { self.l.car(&self.w, red, front, lit, [left, right]); }
    pub fn count(&self) -> usize { self.l.o.len() / lamps::REC }
    pub fn lights(&self) -> *const f32 { self.l.o.as_ptr() }
}
impl Default for TrainLamps { fn default() -> Self { Self::new() } }

/// a train driven, for a page without the game's worker (the game steps `drive::Drive` in its own)
#[wasm_bindgen]
pub struct Driving { d: drive::Drive, left: f32 }
#[wasm_bindgen]
impl Driving {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Driving { Driving { d: drive::Drive::new(), left: 0.0 } }
    #[allow(clippy::too_many_arguments)]
    pub fn set_line(&mut self, s0: f32, step: f32, z: &[f32], bend: &[f32], limit: &[f32], stops: &[f32], due: &[f32]) { self.d.line = drive::Line::new(s0, step, z, bend, limit, stops, due); }
    /// `dt` seconds on, in steps of 1/120 s (at most a quarter of a second caught up)
    pub fn run(&mut self, dt: f32) { self.left = (self.left + dt).min(0.25); while self.left >= drive::DT { self.left -= drive::DT; self.d.step(); } }
    /// where the joint is along the line, drawn between two steps
    pub fn place(&self) -> f64 { self.d.s + (self.d.v * self.left) as f64 }
    pub fn stand(&mut self, s: f64, cab: u32) { self.d.stand(s, cab); }
    /// already going, as a train taken over on the way is (m/s, up its line)
    pub fn roll(&mut self, v: f64) { self.d.roll(v); }
    pub fn ready(&mut self) { self.d.ready(); }
    /// the same place on a line that has just been laid anew (set_line): only its number along it differs
    pub fn shift(&mut self, s: f64) { self.d.s = s; self.d.aim(5.0); }
    pub fn set(&mut self, control: u32, v: f32) { if let Some(c) = self.d.c.get_mut(control as usize) { let r = drive::RANGE[control as usize]; *c = v.clamp(r[0], r[1]); } }
    pub fn help(&mut self, bits: u32) { self.d.help = bits; }
    pub fn rail(&mut self, kind: u32) { self.d.rail = kind; }
    pub fn people(&mut self, n: f32) { self.d.people = n; }
    pub fn clock(&mut self, t: f32) { self.d.clock = t; }
    pub fn set_due(&mut self, due: &[f32]) { self.d.line.due.clear(); self.d.line.due.extend_from_slice(due); }
    /// when it is due at each stop from a cab: `start` (s of the day), `pace` m/s between them, `stand` s at each, to the ten seconds
    pub fn plan(&mut self, cab: u32, start: f32, pace: f32, stand: f32) -> Vec<f32> { self.d.line.plan(cab, start, pace, stand); self.d.line.due.clone() }
    pub fn helps(&self) -> u32 { self.d.help }
    /// the whole of it as numbers, for a saved game, and back (keep.rs; false: not one of these, nothing changed)
    pub fn save(&self) -> Vec<f64> { self.d.save() }
    pub fn load(&mut self, row: &[f64]) -> bool { self.left = 0.0; self.d.load(row) }
    pub fn change_ends(&mut self) -> bool { self.d.change_ends() }
    pub fn hint(&self) -> String { self.d.hint() }
    /// the engines stopped, or started; whether they are to run now
    pub fn ignition(&mut self) -> bool { self.d.ignition() }
    pub fn engines_on(&self) -> bool { self.d.engine != [0.0; 2] || self.d.crank != [0.0; 2] }
    /// its rails: their gauge (m), the stretches without any (from, to), buffers at the start and the end
    pub fn set_rails(&mut self, gauge: f32, gaps: &[f32], start: bool, end: bool) { let l = &mut self.d.line; l.gauge = gauge; l.gaps = gaps.chunks_exact(2).map(|g| [g[0], g[1]]).collect(); l.buffers = [start, end]; }
    /// off the rails, and how (drive::off; 0: on them); taken off here and now; what the wreck does; lifted back on
    pub fn off(&self) -> u32 { self.d.off }
    /// whether a vehicle of `kg` met at `met` m/s takes a train off its rails
    pub fn throws(kg: f32, met: f32) -> bool { drive::Drive::throws(kg, met) }
    /// it ran into a vehicle: its mass (kg), how fast they met (m/s); true: that took it off the rails
    pub fn struck(&mut self, kg: f32, met: f32) -> bool { self.d.struck(kg, met) }
    pub fn derail(&mut self) { self.d.derail(drive::off::ASKED); }
    pub fn thrown(&mut self, v: f32, jolt: f32, over: f32) { self.d.thrown(v, jolt, over); }
    pub fn rerail(&mut self) { self.left = 0.0; self.d.rerail(); }
    pub fn velocity(&self) -> f32 { self.d.v }
    /// what happened since last asked (drive::event), once
    pub fn events(&mut self) -> u32 { std::mem::take(&mut self.d.events) }
    pub fn block_ptr(&self) -> *const f32 { self.d.out.as_ptr() }
    pub fn controls_ptr(&self) -> *const f32 { self.d.c.as_ptr() }
    pub fn mass(&self) -> f32 { self.d.mass() }
    /// how far each door stands open and its lamp, eight numbers a car (doors.rs)
    pub fn doors_ptr(&self) -> *const f32 { self.d.doors.out.as_ptr() }
    /// a hand on a door; what it did (0 nothing, 1 it opens, 2 it shuts, 3 it is locked)
    pub fn press(&mut self, car: usize, door: usize) -> u32 { self.d.press(car, door) }
}
impl Default for Driving { fn default() -> Self { Self::new() } }

/// where a train stands and how it is drawn (stand.rs): the page writes `input`, steps, and reads the rest where it lies
#[wasm_bindgen]
pub struct TrainStand { s: stand::Stand, two: [f32; 32] }
#[wasm_bindgen]
impl TrainStand {
    #[wasm_bindgen(constructor)]
    pub fn new(a: f64, b: f64, c: f64, d: f64) -> TrainStand { TrainStand { s: stand::Stand { near: [a, b, c, d], ..Default::default() }, two: [0.0; 32] } }
    pub fn input(&self) -> *const f64 { self.s.i.as_ptr() }
    pub fn step(&mut self) { self.s.step(); }
    pub fn cars(&self) -> *const f32 { self.s.car.as_ptr() }
    pub fn bogies(&self) -> *const f32 { self.s.bog.as_ptr() }
    /// a car whose joint is at one place and whose nose is towards the other: its matrix
    pub fn one(&mut self, x: f64, y: f64, z: f64, tx: f64, ty: f64, tz: f64) -> *const f32 { self.s.one([x, y, z], [tx, ty, tz]); self.s.m.as_ptr() }
    /// where both cars' matrices go for `door`
    pub fn both(&self) -> *const f32 { self.two.as_ptr() }
    /// the door under the view's (x, y): 8 x the car + the door, -1 none (`cam`: the camera's matrix; its half height a metre off; its width over its height)
    #[allow(clippy::too_many_arguments)]
    pub fn door(&self, of: &Driving, cam: &[f32], x: f32, y: f32, tall: f32, wide: f32, reach: f32) -> i32 { stand::door(&of.d.doors, &self.two, cam, x, y, tall, wide, reach) }
}

/// a desk alive: the state of its parts for the shader, what its screens show, what the hand is on
#[wasm_bindgen]
pub struct LiveDesk { d: desk::Desk, state: Vec<f32>, s: screen::Screens, stops: Vec<f32>, due: Vec<f32> }
#[wasm_bindgen]
impl LiveDesk {
    /// `wide`: the letters' widths; `names`: the stops', a line each
    #[wasm_bindgen(constructor)]
    pub fn new(wide: &[f32], names: &str, stops: Vec<f32>, due: Vec<f32>) -> LiveDesk { let mut d = desk::Desk::make(0, false); d.s = Default::default(); d.d = Default::default(); let n = d.count(); LiveDesk { d, state: vec![0.0; n * 4 + 4], s: screen::Screens::new(wide, names.split('\n').map(|t| t.as_bytes().to_vec()).collect()), stops, due } }
    pub fn set_due(&mut self, due: &[f32]) { self.due.clear(); self.due.extend_from_slice(due); }
    pub fn count(&self) -> usize { self.d.count() }
    pub fn table(&self) -> Vec<f32> { self.d.table() }
    pub fn state(&mut self, block: &[f32], controls: &[f32], under: i32) -> *const f32 { self.d.blind(controls[drive::ctl::BLIND]); self.d.state(block, controls, under, &mut self.state); self.state.as_ptr() }
    /// the screens drawn again: how many plates, or 0 when nothing has changed
    pub fn screens(&mut self, block: &[f32], controls: &[f32]) -> usize { if self.s.make(block, controls, &self.stops, &self.due) { self.s.q.len() / 16 } else { 0 } }
    pub fn screens_ptr(&self) -> *const f32 { self.s.q.as_ptr() }
    #[allow(clippy::too_many_arguments)]
    pub fn pick(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, dz: f32) -> i32 { self.d.pick([x, y, z], [dx, dy, dz], &[]) }
    pub fn place(&self, control: usize) -> Vec<f32> { self.d.place(control).to_vec() }
}
/// the driver's hands and eye (hands.rs): the browser's events in, the controls and the camera's place out
#[wasm_bindgen]
#[derive(Default)]
pub struct CabHands { h: hands::Hands }
#[wasm_bindgen]
impl CabHands {
    #[wasm_bindgen(constructor)]
    pub fn new() -> CabHands { CabHands::default() }
    pub fn sit(&mut self, on: bool) { self.h.sit(on); }
    pub fn seated(&self) -> bool { self.h.seated }
    pub fn under(&self) -> i32 { self.h.under }
    pub fn aim(&mut self, yaw: f32, pitch: f32, fov: f32) { self.h.yaw = yaw; self.h.pitch = pitch; if fov > 0.0 { self.h.fov = fov; } }
    pub fn fov(&self) -> f32 { self.h.fov }
    /// a key of `cab_keys` pressed or let go; what the page has to do (hands::does)
    pub fn key(&mut self, d: &mut Driving, k: u32, down: bool) -> u32 { self.h.key(&mut d.d, k, down) }
    pub fn blur(&mut self, d: &mut Driving) { self.h.blur(&mut d.d); }
    pub fn down(&mut self, d: &mut Driving, desk: &LiveDesk, x: f32, y: f32, py: f32) { self.h.down(&mut d.d, &desk.d, x, y, py); }
    #[allow(clippy::too_many_arguments)]
    pub fn moved(&mut self, d: &mut Driving, x: f32, y: f32, py: f32, dx: f32, dy: f32, high: f32) { self.h.moved(&mut d.d, x, y, py, dx, dy, high); }
    pub fn up(&mut self, d: &mut Driving) { self.h.up(&mut d.d); }
    pub fn wheel(&mut self, d: &mut Driving, by: f32) { self.h.wheel(&mut d.d, by); }
    pub fn at(&mut self, desk: &LiveDesk, x: f32, y: f32) -> i32 { self.h.at(&desk.d, x, y) }
    /// where the car's matrix goes; where the eye's is
    /// (`step` says: 1 seated, 2 something to say, 4 a control under the pointer)
    pub fn car_ptr(&self) -> *const f32 { self.h.car.as_ptr() }
    pub fn view_ptr(&self) -> *const f32 { self.h.view.as_ptr() }
    pub fn step(&mut self, d: &mut Driving, desk: &LiveDesk, dt: f32, wide: f32) -> u32 { let a = d.d.out[drive::out::ACC]; self.h.step(&mut d.d, &desk.d, dt, wide, a); self.h.seated as u32 + 2 * (self.h.said >= 0) as u32 + 4 * (self.h.under >= 0) as u32 }
    /// what was last touched and how it stands, once ("" when nothing was)
    pub fn said(&mut self, d: &Driving) -> String { let c = std::mem::replace(&mut self.h.said, -1); if c < 0 { return String::new(); } let c = c as usize; let w = hands::Hands::word(c, d.d.c[c]); if w.is_empty() { desk::NAMES[c].into() } else { format!("{}: {w}", desk::NAMES[c]) } }
}
#[wasm_bindgen]
extern "C" {
    /// the page's own knowledge of the ground (and the roofs on it, where it has them)
    pub type Heights;
    /// how high it is at a place (east, north, m)
    #[wasm_bindgen(method)]
    fn at(this: &Heights, x: f64, y: f64) -> f64;
}
struct Lands<'a>(&'a Heights);
impl accra_cine::World for Lands<'_> {
    // (only heights are known: the line between the two is held against them at eight places; over one of them alone is a bridge it goes under, not a house)
    fn clear(&self, a: [f64; 3], b: [f64; 3]) -> bool { (1..=8).filter(|&k| { let t = k as f64 / 8.0; let p = [0, 1, 2].map(|i| a[i] + (b[i] - a[i]) * t); self.0.at(p[0], -p[2]) > p[1] }).count() < 2 }
    fn floor(&self, p: [f64; 3]) -> Option<f64> { let h = self.0.at(p[0], -p[2]); (h < p[1] + 1.0).then_some(h) }
}
/// A train seen from outside: from behind it, or by the cinematic camera (wasm/accra-cine). For its driver and for whoever rides in it
#[wasm_bindgen]
#[derive(Default)]
pub struct TrainView { chase: accra_cine::Chase, cine: accra_cine::Director, m: [f32; 17] }
#[wasm_bindgen]
impl TrainView {
    #[wasm_bindgen(constructor)]
    pub fn new() -> TrainView { TrainView::default() }
    pub fn reset(&mut self) { self.chase.reset(); self.cine.reset(); }
    /// its middle (three's), the way its driven end points, its speed that way (m/s), its whole length; `look`: the player's own turn, round and up. The camera's matrix goes to `view_ptr`, its field of view (degrees) after it
    #[allow(clippy::too_many_arguments)]
    pub fn step(&mut self, film: bool, lands: &Heights, x: f64, y: f64, z: f64, dx: f64, dy: f64, dz: f64, speed: f64, long: f64, round: f64, up: f64, zoom: f64, dt: f64) {
        let s = accra_cine::Subject { at: [x, y, z], way: [dx, dy, dz], vel: [dx * speed, dy * speed, dz * speed], half: long * 0.5, wide: 1.5, high: 3.9, air: false, reach: 260.0 };
        let w = Lands(lands); let p = if film { self.cine.step(&s, &w, zoom, dt) } else { None }.unwrap_or_else(|| self.chase.step(&s, &w, [round, up], zoom, dt));
        for (c, a) in p.axes().iter().enumerate() { for k in 0..3 { self.m[c * 4 + k] = a[k] as f32; } self.m[c * 4 + 3] = 0.0; } for k in 0..3 { self.m[12 + k] = p.eye[k] as f32; } self.m[15] = 1.0; self.m[16] = p.fov as f32;
    }
    pub fn view_ptr(&self) -> *const f32 { self.m.as_ptr() }
    pub fn shot(&self) -> i32 { self.cine.shot().map_or(-1, |k| k as i32) }
}
/// the sounds that can be tried, then the kinds that have a level, a line each
#[wasm_bindgen]
pub fn sound_tests() -> String { sounds::TESTS.map(|t| t.0).join("\n") }
#[wasm_bindgen]
pub fn sound_levels() -> String { sounds::LEVELS.join("\n") }
#[wasm_bindgen]
pub fn cab_keys() -> String { hands::KEYS.join("\n") }
/// the desk's words, and its controls' names, ranges and the driver's eye, for the page
#[wasm_bindgen]
pub fn desk_words() -> String { desk::WORDS.iter().chain(&desk::WORDS2).copied().collect::<Vec<_>>().join("\n") }
#[wasm_bindgen]
pub fn control_names() -> String { desk::NAMES.join("\n") }
#[wasm_bindgen]
pub fn control_ranges() -> Vec<f32> { drive::RANGE.concat() }
#[wasm_bindgen]
pub fn driver_eye() -> Vec<f32> { desk::EYE.to_vec() }
#[wasm_bindgen]
pub fn door_names() -> String { doors::NAMES.join("\n") }
#[wasm_bindgen]
pub fn lock_words() -> String { screen::LOCKS.join("\n") }
