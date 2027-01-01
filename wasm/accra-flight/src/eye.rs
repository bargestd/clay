//! Where it is seen from (docs/research/flying/README.md, decision 10): the seat, a chase on a spring that keeps the horizon still, the wing's window, the cinematic one (wasm/accra-cine), the tower. World axes
//! here; the page gets a place and a matrix in three's (east, up, south).
use crate::{fly::Fly, jet::*, v3::V};
pub const SEAT: u32 = 0; pub const CHASE: u32 = 1; pub const WING: u32 = 2; /** cinematic */ pub const CINE: u32 = 3; pub const TOWER: u32 = 4; /** on foot (aboard.rs) */ pub const FOOT: u32 = 5;
/// (left, aft, up in the model): the captain's eye, a passenger's over the wing
const CAPTAIN: V = V(0.50, 2.54, 3.38);
/// how far down a pilot looks at rest (rad): the runway over the shield, the screens under it
pub const REST: f32 = -0.235; pub fn captain(side: f32) -> V { V(CAPTAIN.0 * side, CAPTAIN.1, CAPTAIN.2) }
const WINDOW: V = V(1.12, 20.80, 3.27);
pub fn in_body(model: V) -> V { V(AFT - model.1, model.0, model.2 - UP) }
/// what the director may know of the field: the ground and the boxes that stand on it (fly.rs `walls`), in its axes (east, up, south)
struct Field<'a>(&'a Fly);
impl accra_cine::World for Field<'_> {
    fn clear(&self, a: [f64; 3], b: [f64; 3]) -> bool {
        let (a, b) = ([a[0], -a[2], a[1]], [b[0], -b[2], b[1]]);
        // (the boxes lie in a frame of their own)
        let on = |p: [f64; 3]| { let [x, y] = self.0.among(p[0], p[1]); [x, y, p[2]] }; let (a, b) = (on(a), on(b));
        !self.0.walls.iter().any(|q| { let (mut t0, mut t1) = (0.0f64, 1.0f64); for (k, (lo, hi)) in [(q[0], q[2]), (q[1], q[3]), (q[4], q[5])].into_iter().enumerate() { let (lo, hi, d) = (lo as f64, hi as f64, b[k] - a[k]); if d.abs() < 1e-9 { if a[k] < lo || a[k] > hi { return false; } continue; } let (x, y) = ((lo - a[k]) / d, (hi - a[k]) / d); t0 = t0.max(x.min(y)); t1 = t1.min(x.max(y)); } t0 <= t1 })
    }
    fn floor(&self, p: [f64; 3]) -> Option<f64> { let (x, y) = (p[0], -p[2]); let g = self.0.floor(x, y) as f64; let [x, y] = self.0.among(x, y); Some(self.0.walls.iter().filter(|q| x > q[0] as f64 && x < q[2] as f64 && y > q[1] as f64 && y < q[3] as f64 && p[1] > q[5] as f64).map(|q| q[5] as f64).fold(g, f64::max)) }
}
pub struct Eye { pub kind: u32, /** the looker's own turn: right and up (rad), nearer or farther */ pub look: [f32; 2], pub far: f32, pub at: [f64; 3], pub m: [f32; 16], pub fov: f32, /** the seat's own view (degrees) */ pub zoom: f32, from: [f64; 3], way: V, set: bool, /** which pilot's seat: 1 the captain's, -1 the other */ pub side: f32, /** on foot: where the eye is (in the model), its yaw and pitch */ pub foot: [f32; 5], /** the last look from inside, in the jet's own axes, and how far over to the new one */ was: Option<(V, V, f32)>, t: f32, cine: accra_cine::Director }
impl Default for Eye { fn default() -> Self { Eye { kind: CHASE, look: [0.0; 2], far: 1.0, at: [0.0; 3], m: [0.0; 16], fov: 50.0, zoom: 64.0, from: [0.0; 3], way: V(1.0, 0.0, 0.0), set: false, side: 1.0, foot: [0.0; 5], was: None, t: 1.0, cine: Default::default() } } }
impl Eye {
    /// inside: the eye's place and way in the jet's own axes
    pub fn sight(&self) -> Option<(V, V, f32)> { self.was }
    pub fn jump(&mut self) { self.set = false; self.cine.reset(); self.was = None; self.t = 1.0; }
    /// to another view; between the seat and one's feet the eye goes over, it does not jump
    pub fn kind(&mut self, k: u32) { if k == self.kind { return; } let inside = |k: u32| k == SEAT || k == FOOT; if inside(k) && inside(self.kind) { self.t = 0.0; } else { self.jump(); } self.kind = k; }
    /// `tower`: the place it stands at (east, north, up)
    pub fn step(&mut self, f: &Fly, at: [f64; 3], ax: [V; 3], tower: [f64; 3], dt: f32) {
        let [fo, l, u] = ax; let put = |b: V| { let r = fo * b.0 + l * b.1 + u * b.2; [at[0] + r.0 as f64, at[1] + r.1 as f64, at[2] + r.2 as f64] };
        let turn = |d: V, yaw: f32, up: f32, a: V| -> V { let side = d.cross(a).unit(); let (s, c) = yaw.sin_cos(); let h = d * c + side * s; let (s, c) = up.clamp(-1.4, 1.4).sin_cos(); h * c + side.cross(h) * s };
        // (the wings' span is its width here: nothing is filmed from inside them)
        let film = if self.kind == CINE { let three = |v: V| [v.0 as f64, v.2 as f64, -v.1 as f64]; let high = at[2] as f32 - f.floor(at[0], at[1]);
            self.cine.step(&accra_cine::Subject { at: [at[0], at[2] + 0.6, -at[1]], way: three(fo), vel: three(f.v), half: 18.0, wide: 12.4, high: 6.6, air: high > 12.0, reach: 330.0 }, &Field(f), 0.0, dt as f64) } else { None };
        let (dir, top);
        match self.kind {
            SEAT | FOOT => {
                let (mut p, mut d, mut fov) = if self.kind == SEAT { let d = turn(fo, self.look[0], self.look[1] + REST, u); (in_body(captain(self.side)), V(d.dot(fo), d.dot(l), d.dot(u)), self.zoom) }
                    else { let [x, a, z, yaw, pitch] = self.foot; let (s, c) = yaw.sin_cos(); let (sp, cp) = pitch.sin_cos(); (in_body(V(x, a, z)), V(-c * cp, s * cp, sp), 68.0) };
                if self.t < 1.0 { self.t = (self.t + dt / 0.8).min(1.0); if let Some((q, e, v)) = self.was { let k = self.t * self.t * (3.0 - 2.0 * self.t); p = q + (p - q) * k; d = (e + (d - e) * k).unit(); fov = v + (fov - v) * k; } }
                if self.t >= 1.0 { self.was = Some((p, d, fov)); } self.at = put(p); dir = fo * d.0 + l * d.1 + u * d.2; top = u; self.fov = fov;
            }
            WING => { self.at = put(in_body(WINDOW)); dir = turn((l * 0.97 + fo * 0.16 - u * 0.15).unit(), self.look[0], self.look[1], u); top = u; self.fov = 64.0; }
            CINE if film.is_some() => { let p = film.unwrap(); self.at = [p.eye[0], -p.eye[2], p.eye[1]]; dir = V(p.dir[0] as f32, -p.dir[2] as f32, p.dir[1] as f32); top = V(0.0, 0.0, 1.0); self.fov = (p.fov as f32 * self.far).clamp(5.0, 75.0); }
            _ => {
                let to = put(V(3.0, 0.0, if self.kind != TOWER { 5.5 } else { 1.0 })); let aim = |p: [f64; 3]| V((to[0] - p[0]) as f32, (to[1] - p[1]) as f32, (to[2] - p[2]) as f32); top = V(0.0, 0.0, 1.0);
                match self.kind {
                    // (and where the director finds nowhere to film from)
                    CHASE | CINE => {
                        // (behind the way it goes, not the way it points: a turn swings it out; standing, behind the nose)
                        let k = (f.v.len() / 20.0).clamp(0.0, 1.0); let want = (fo * (1.0 - k * 0.6) + f.v.unit() * (k * 0.6)).unit(); let want = V(want.0, want.1, want.2.clamp(-0.5, 0.5) * 0.7).unit();
                        if !self.set { self.way = want; } else { let t = 1.0 - (-dt * 2.6).exp(); self.way = (self.way + (want - self.way) * t).unit(); }
                        let d = turn(self.way, self.look[0], self.look[1] - 0.20, top); let r = 40.0 * self.far; self.at = [to[0] - (d.0 * r) as f64, to[1] - (d.1 * r) as f64, to[2] - (d.2 * r) as f64 + 1.5]; self.fov = 50.0;
                    }
                    _ => { self.at = tower; self.fov = (2.0 * (30.0 * self.far / aim(self.at).len().max(20.0)).atan()).to_degrees().clamp(3.0, 55.0); }
                }
                let low = f.floor(self.at[0], self.at[1]) as f64 + 1.3; if self.at[2] < low { self.at[2] = low; } dir = aim(self.at).unit();
            }
        }
        self.set = true; self.from = self.at;
        // (three's: it looks along -z; x right, y up)
        let t = |v: V| [v.0, v.2, -v.1]; let back = -dir; let x = top.cross(back).unit(); let y = back.cross(x); for (c, v) in [x, y, back].into_iter().enumerate() { let v = t(v); for r in 0..3 { self.m[c * 4 + r] = v[r]; } self.m[c * 4 + 3] = 0.0; }
        self.m[12] = self.at[0] as f32; self.m[13] = self.at[2] as f32; self.m[14] = -self.at[1] as f32; self.m[15] = 1.0;
    }
}
