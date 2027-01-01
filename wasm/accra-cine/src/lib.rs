//! The cinematic camera (Kobina, 1 Jan 2027: "switch cams with C. from drive/pilot cam to chase cam to cinematic cam ... used throughout the game"). One director for everything that
//! carries the player: cars, bikes and craft (accra-phys), the jets (accra-flight), the trains (accra-train). It is told what it films and, through `World`, what stands round it; it takes
//! a shot that can be seen, holds it some seconds, and cuts: sooner when the view is blocked or what it films has gone by. With nowhere to film from it gives None: the chase view stands in.
//! Axes: three.js's (y up), metres. No allocation. A step asks two lines of sight and one floor; a cut asks up to six and two for every place it tries, sixteen places at the most.
pub type P = [f64; 3];
fn add(a: P, b: P, k: f64) -> P { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
fn sub(a: P, b: P) -> P { add(a, b, -1.0) }
fn len(a: P) -> f64 { (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt() }
fn unit(a: P, or: P) -> P { let l = len(a); if l > 1e-6 { [a[0] / l, a[1] / l, a[2] / l] } else { or } }
/// along the ground
fn flat(a: P, or: P) -> P { unit([a[0], 0.0, a[2]], or) }
fn ease(t: f64) -> f64 { let t = t.clamp(0.0, 1.0); t * t * (3.0 - 2.0 * t) }

/// what stands round it, as far as the caller knows
pub trait World {
    /// nothing solid between the two
    fn clear(&self, from: P, to: P) -> bool;
    /// the height of what one would stand on under this place (roofs too); None: not known
    fn floor(&self, at: P) -> Option<f64>;
}

/// what is filmed
#[derive(Clone, Copy)]
pub struct Subject {
    /// its middle
    pub at: P,
    /// the way its nose points (unit), and how it moves (m/s)
    pub way: P, pub vel: P,
    /// half its length, half its width, its height (m)
    pub half: f64, pub wide: f64, pub high: f64,
    /// off the ground: a place beside its way is in the air with it
    pub air: bool,
    /// how far off the camera may stand (m): no farther than the world round it is known
    pub reach: f64,
}
#[derive(Clone, Copy, Debug)]
pub struct Pose { pub eye: P, /** the way it looks (unit) */ pub dir: P, /** degrees, up and down the view */ pub fov: f64 }
impl Pose {
    /// its matrix as three.js has it (columns; it looks along -z), without the place
    pub fn axes(&self) -> [P; 3] { let d = self.dir; let x = unit([-d[2], 0.0, d[0]], [1.0, 0.0, 0.0]); let z = [-d[0], -d[1], -d[2]]; [x, [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], z] }
}

/// A shot that goes along with it. Lengths: of its half length, of its size (the half length, at most BIG) and metres. `up` from its foot: of its height, of its size, metres
struct Ride { ahead: [[f64; 3]; 2], side: [f64; 2], up: [[f64; 3]; 2], /** looks at: half lengths ahead, half widths to the camera's side, heights up */ to: [f64; 3], fov: f64, secs: f64, /** how fast it comes round with it (1/s) */ swing: f64 }
const BIG: f64 = 9.0;
const RIDES: [Ride; 5] = [
    // before its nose, off one corner, low
    Ride { ahead: [[1.0, 1.0, 2.6], [1.0, 0.6, 1.6]], side: [0.75, 1.0], up: [[0.5, 0.0, 0.2], [0.4, 0.0, 0.2]], to: [0.15, 0.0, 0.5], fov: 44.0, secs: 6.5, swing: 3.0 },
    // alongside, from its nose back to its tail
    Ride { ahead: [[0.5, 0.0, 0.0], [-0.5, 0.0, 0.0]], side: [1.6, 1.6], up: [[0.45, 0.0, 0.3], [0.45, 0.0, 0.3]], to: [0.0, 0.0, 0.48], fov: 42.0, secs: 7.0, swing: 2.5 },
    // by its back wheel, along its flank
    Ride { ahead: [[-1.0, -0.15, -1.2], [-1.0, -0.15, -1.0]], side: [0.05, 0.75], up: [[0.25, 0.0, 0.3], [0.25, 0.0, 0.3]], to: [1.5, 0.6, 0.4], fov: 54.0, secs: 5.0, swing: 7.0 },
    // behind it and rising
    Ride { ahead: [[-1.0, -1.2, -3.0], [-1.0, -2.0, -6.0]], side: [0.5, 0.0], up: [[1.0, 0.5, 1.2], [1.0, 1.9, 5.0]], to: [0.3, 0.0, 0.5], fov: 50.0, secs: 8.0, swing: 1.6 },
    // far ahead through a long lens
    Ride { ahead: [[1.0, 3.5, 12.0], [1.0, 2.6, 9.0]], side: [0.35, 0.3], up: [[0.6, 0.0, 0.7], [0.6, 0.0, 0.7]], to: [0.3, 0.0, 0.5], fov: 24.0, secs: 6.0, swing: 2.2 },
];
/// shots by number: the rides, then a place by its way that it goes past, one farther off through a long lens, and a slow turn round it standing
const PASS: usize = 5; const FAR: usize = 6; const ORBIT: usize = 7;
const MOVING: [usize; 8] = [PASS, 0, 1, FAR, 3, 2, PASS, 4];
const STILL: [usize; 4] = [ORBIT, 3, 0, 1];
/// faster than this it is under way (m/s); how long a view may be blocked; the shortest shot; how long until it looks again when there was nowhere
const GOES: f64 = 3.0; const BLOCKED: f64 = 0.35; /** and its lower half alone */ const HID: f64 = 0.9; const LEAST: f64 = 1.5; const AGAIN: f64 = 1.0;
/// how near the floor, and how far from a wall behind it
const OVER: f64 = 0.45; const BEHIND: f64 = 0.5;

#[derive(Default)]
pub struct Director {
    shot: Option<usize>, t: f64, side: f64, post: P, turn: f64, way: P, lift: f64, fov: f64, blocked: f64, hid: f64, wait: f64, next: usize, seed: u32, going: bool,
    /// how close the player has it (the wheel)
    near: f64,
    /// counts up with every cut, for whoever draws between two steps
    pub cuts: u32,
}
impl Director {
    /// the view is asked for again: a fresh shot
    pub fn reset(&mut self) { self.shot = None; self.wait = 0.0; }
    /// the world's origin moved
    pub fn shift(&mut self, d: P) { self.post = add(self.post, d, 1.0); }
    pub fn shot(&self) -> Option<usize> { self.shot }
    fn rand(&mut self) -> u32 { let mut x = self.seed.wrapping_add(0x9e37_79b9); self.seed = x; x ^= x >> 16; x = x.wrapping_mul(0x21f0_aaad); x ^= x >> 15; x = x.wrapping_mul(0x735a_2d97); x ^ (x >> 15) }

    fn eye(shot: usize, s: &Subject, way: P, side: f64, post: P, turn: f64, t: f64) -> P {
        let b = s.half.min(BIG); let foot = s.at[1] - s.high * 0.5;
        if shot == ORBIT { let r = s.half * 0.8 + b * 1.1 + 2.6; let a = turn + t * 0.10 * side; return [s.at[0] + a.cos() * r, foot + s.high * 0.75 + b * 0.25 + 0.3, s.at[2] + a.sin() * r]; }
        if shot >= PASS { return post; }
        let r = &RIDES[shot]; let k = ease(t / r.secs); let of = |q: &[[f64; 3]; 2], a: f64, b: f64| { let v = |i: usize| q[i][0] * a + q[i][1] * b + q[i][2]; v(0) + (v(1) - v(0)) * k };
        let out = [-way[2], 0.0, way[0]]; let p = add(add(s.at, way, of(&r.ahead, s.half, b)), out, side * (s.wide + r.side[0] * b + r.side[1]));
        [p[0], foot + of(&r.up, s.high, b), p[2]]
    }
    fn target(shot: usize, s: &Subject, way: P, side: f64) -> P {
        if shot >= PASS { return s.at; }
        let to = &RIDES[shot].to; let out = [-way[2], 0.0, way[0]]; let p = add(add(s.at, way, to[0] * s.half), out, side * to[1] * s.wide); [p[0], s.at[1] + s.high * (to[2] - 0.5), p[2]]
    }
    /// a lens that holds it at this distance: `tight` of its size
    fn lens(s: &Subject, d: f64, tight: f64, least: f64) -> f64 { (2.0 * ((s.half.min(BIG) * 1.05 + s.high * 0.35 + 0.5) * tight / d.max(1.0)).atan()).to_degrees().clamp(least, 62.0) }
    /// its upper half is seen from there; and its lower: a low wall hides only that
    fn sees(w: &dyn World, s: &Subject, at: P, eye: P) -> bool { let d = unit(sub(eye, at), [0.0, 1.0, 0.0]); w.clear([at[0], at[1] + s.high * 0.2, at[2]], add(eye, d, BEHIND)) }
    fn sees_foot(w: &dyn World, s: &Subject, at: P, eye: P) -> bool { w.clear([at[0], at[1] - s.high * 0.22, at[2]], eye) }
    fn sees_all(w: &dyn World, s: &Subject, at: P, eye: P) -> bool { Self::sees(w, s, at, eye) && Self::sees_foot(w, s, at, eye) }

    /// this shot from this side, if it can be filmed now and in the seconds to come
    fn can(&self, shot: usize, side: f64, turn: f64, s: &Subject, w: &dyn World) -> Option<P> {
        let (speed, nose) = (len(s.vel), flat(s.way, [1.0, 0.0, 0.0])); let foot = s.at[1] - s.high * 0.5; let b = s.half.min(BIG); let mut post = [0.0; 3];
        if shot == PASS || shot == FAR {
            let go = flat(s.vel, nose); let out = [-go[2], 0.0, go[0]]; let far = shot == FAR;
            let n = (speed * if far { 4.2 } else { 3.0 }).clamp(s.half + 10.0, s.reach.max(s.half + 10.0)); let off = s.wide + if far { 12.0 + b * 2.0 } else { 2.4 + b * 0.25 }; let up = if far { 3.0 + b * 0.8 } else { 1.0 + b * 0.10 };
            post = add(add(s.at, go, n), out, side * off);
            if s.air { post[1] = s.at[1] + s.vel[1] * (n / speed.max(1.0)) + if far { b } else { -b * 0.5 }; if let Some(f) = w.floor(post) { post[1] = post[1].max(f + up); } }
            else { let f = w.floor([post[0], foot + 6.0, post[2]])?; if (f - foot).abs() > 2.5 + n * 0.06 { return None; } post[1] = f + up; }
            // seen where it is, half way, and as it comes by
            let t = n / speed.max(1.0); return [0.15, 0.5, 0.95].iter().all(|k| Self::sees_all(w, s, add(s.at, s.vel, t * k), post)).then_some(post);
        }
        let ahead = if shot == ORBIT { 0.0 } else { 2.0 };
        for t in [0.0, ahead] {
            let q = Subject { at: add(s.at, s.vel, t), ..*s }; let e = Self::eye(shot, &q, nose, side, post, turn, t); if !Self::sees_all(w, &q, q.at, e) { return None; }
            if t == 0.0 && w.floor([e[0], e[1].max(foot) + 1.0, e[2]]).is_some_and(|f| f > e[1] + 0.6) { return None; }
        }
        Some(post)
    }
    fn pick(&mut self, s: &Subject, w: &dyn World) -> bool {
        let going = len(s.vel) > GOES; let list: &[usize] = if going { &MOVING } else { &STILL }; let was = self.shot; self.shot = None; self.going = going;
        let r = self.rand(); let turn = (-s.way[2]).atan2(-s.way[0]) + (r >> 8 & 255) as f64 / 255.0 * 4.0 - 2.0;
        for k in 0..list.len() {
            let shot = list[(self.next + k) % list.len()]; if Some(shot) == was && list.len() > 1 && shot != ORBIT { continue; }
            for side in if r & 1 == 0 { [1.0, -1.0] } else { [-1.0, 1.0] } {
                let Some(post) = self.can(shot, side, turn, s, w) else { continue };
                self.next = (self.next + k + 1) % list.len(); self.shot = Some(shot); self.side = side; self.post = post; self.turn = turn; self.t = 0.0; self.blocked = 0.0; self.hid = 0.0; self.lift = 0.0; self.fov = 0.0; self.way = flat(s.way, [1.0, 0.0, 0.0]); self.cuts = self.cuts.wrapping_add(1); return true;
            }
        }
        self.cuts = self.cuts.wrapping_add(was.is_some() as u32); self.wait = AGAIN; false
    }
    fn over(&self, s: &Subject) -> bool {
        let Some(shot) = self.shot else { return true }; if self.blocked > BLOCKED || self.hid > HID { return true; } if self.t < LEAST { return false; }
        let going = len(s.vel) > GOES; if going && !self.going && self.t > 2.5 { return true; }
        match shot {
            ORBIT => self.t > 14.0,
            PASS | FAR => { let d = sub(s.at, self.post); let gone = d[0] * s.vel[0] + d[1] * s.vel[1] + d[2] * s.vel[2] > 0.0; let l = len(d); self.t > 14.0 || l > s.reach * 1.5 + 40.0 || (gone && l > (len(s.vel) * 1.6).max(s.half * 2.0 + 14.0)) || (!going && self.t > 5.0) }
            _ => self.t > RIDES[shot].secs,
        }
    }
    /// once a step. `zoom`: the wheel's turns since the last one
    pub fn step(&mut self, s: &Subject, w: &dyn World, zoom: f64, dt: f64) -> Option<Pose> {
        if self.near == 0.0 { self.near = 1.0; } self.near = (self.near * (1.0 + zoom * 0.1)).clamp(0.55, 1.6); self.t += dt;
        if self.shot.is_none() { self.wait -= dt; if self.wait > 0.0 { return None; } }
        if self.over(s) && !self.pick(s, w) { return None; }
        let shot = self.shot?;
        let swing = RIDES.get(shot).map_or(3.0, |r| r.swing); let to = flat(s.way, self.way); self.way = flat(add(self.way, sub(to, self.way), 1.0 - (-dt * swing).exp()), to);
        let mut eye = Self::eye(shot, s, self.way, self.side, self.post, self.turn, self.t);
        // over the ground under it, eased: a kerb is not a jolt of the view
        let need = w.floor([eye[0], eye[1].max(s.at[1]) + 1.0, eye[2]]).map_or(0.0, |f| (f + OVER - eye[1]).clamp(0.0, 6.0)); self.lift = if self.t == 0.0 { need } else { self.lift + (need - self.lift) * (1.0 - (-dt * 8.0).exp()) }; eye[1] += self.lift;
        if Self::sees(w, s, s.at, eye) { self.blocked = 0.0; } else { self.blocked += dt; }
        if Self::sees_foot(w, s, s.at, eye) { self.hid = 0.0; } else { self.hid += dt; }
        let aim = sub(Self::target(shot, s, self.way, self.side), eye); let d = len(aim);
        let want = match shot { PASS => Self::lens(s, d, 1.25, 13.0), FAR => Self::lens(s, d, 1.15, 8.0), ORBIT => 46.0, _ => RIDES[shot].fov };
        self.fov = if self.fov == 0.0 { want } else { self.fov + (want - self.fov) * (1.0 - (-dt * 5.0).exp()) };
        Some(Pose { eye, dir: unit(aim, self.way), fov: (self.fov * self.near).clamp(6.0, 75.0) })
    }
}

/// The chase view, for what has none of its own (the trains): behind it on a spring, the player's look round it, over the ground
#[derive(Default)]
pub struct Chase { way: P, set: bool, far: f64, /** how much nearer it has come to see it */ near: f64 }
impl Chase {
    pub fn reset(&mut self) { self.set = false; }
    /// `look`: round and up (rad)
    pub fn step(&mut self, s: &Subject, w: &dyn World, look: [f64; 2], zoom: f64, dt: f64) -> Pose {
        if self.far == 0.0 { self.far = 1.0; } self.far = (self.far * (1.0 + zoom * 0.1)).clamp(0.5, 3.0);
        let fresh = !self.set; let to = flat(s.way, [1.0, 0.0, 0.0]); self.way = if self.set { flat(add(self.way, sub(to, self.way), 1.0 - (-dt * 1.8).exp()), to) } else { to }; self.set = true;
        if self.near == 0.0 || fresh { self.near = 1.0; } let b = s.half.min(BIG); let r = (s.half + b * 1.5 + 2.5) * self.far * self.near; let (a, e) = (self.way[2].atan2(self.way[0]) + look[0], (0.24 - look[1]).clamp(-0.1, 1.35));
        let top = [s.at[0], s.at[1] + s.high * 0.35, s.at[2]]; let mut eye = [top[0] - a.cos() * e.cos() * r, top[1] + e.sin() * r, top[2] - a.sin() * e.cos() * r];
        // (nearer, as far as it can be seen from)
        let ok = w.clear(top, eye); self.near = (self.near + if ok && w.clear(top, add(top, sub(eye, top), 1.08)) { dt * 0.35 } else if !ok { -dt * 1.6 } else { 0.0 }).clamp(0.35, 1.0);
        if let Some(f) = w.floor([eye[0], eye[1].max(s.at[1]) + 1.0, eye[2]]) { eye[1] = eye[1].max(f + 1.2); }
        Pose { eye, dir: unit(sub(top, eye), self.way), fov: 55.0 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a street between blocks, with gaps in them
    struct Street(Vec<[f64; 6]>);
    impl World for Street {
        fn clear(&self, a: P, b: P) -> bool { !self.0.iter().any(|q| { let (mut t0, mut t1) = (0.0f64, 1.0f64); for k in 0..3 { let d = b[k] - a[k]; if d.abs() < 1e-9 { if a[k] < q[k] || a[k] > q[k + 3] { return false; } continue; } let (x, y) = ((q[k] - a[k]) / d, (q[k + 3] - a[k]) / d); t0 = t0.max(x.min(y)); t1 = t1.min(x.max(y)); } t0 <= t1 }) }
        fn floor(&self, at: P) -> Option<f64> { Some(self.0.iter().filter(|q| at[0] > q[0] && at[0] < q[3] && at[2] > q[2] && at[2] < q[5] && at[1] > q[4]).map(|q| q[4]).fold(0.0, f64::max)) }
    }
    fn street(gap: f64) -> Street { let mut v = vec![]; for i in -40..200 { let x = i as f64 * 22.0; for s in [-1.0, 1.0] { if (i * 7 + s as i32) % 5 == 0 { continue; } let (a, b) = (s * gap, s * (gap + 14.0)); v.push([x, 0.0, a.min(b), x + 18.0, 8.0, a.max(b)]); } } Street(v) }
    fn film(half: f64, wide: f64, high: f64, v: f64, gap: f64, air: bool) -> (f64, Vec<usize>, u32) {
        let (w, mut d, dt) = (street(gap), Director::default(), 1.0 / 60.0); let mut s = Subject { at: [0.0, high * 0.5 + if air { 300.0 } else { 0.0 }, 0.0], way: [1.0, 0.0, 0.0], vel: [v, 0.0, 0.0], half, wide, high, air, reach: if air { 330.0 } else { 90.0 } };
        let (mut shown, mut kinds, mut bad) = (0.0, vec![], 0.0f64);
        for i in 0..60 * 90 {
            s.at[0] += v * dt; s.at[2] = (i as f64 * dt * 0.5).sin() * 1.5;
            let Some(p) = d.step(&s, &w, 0.0, dt) else { bad = 0.0; continue }; shown += dt; let k = d.shot().unwrap(); if !kinds.contains(&k) { kinds.push(k); }
            assert!(p.eye.iter().chain(&p.dir).all(|v| v.is_finite()) && (6.0..=75.0).contains(&p.fov)); assert!(p.eye[1] > 0.2, "under the ground {p:?}"); assert!(w.0.iter().all(|q| !(0..3).all(|k| p.eye[k] > q[k] && p.eye[k] < q[k + 3])) || d.blocked > 0.0, "in a wall {p:?}");
            // it is in the picture, and not hidden for longer than a moment
            let to = unit(sub(s.at, p.eye), [0.0; 3]); let c = to[0] * p.dir[0] + to[1] * p.dir[1] + to[2] * p.dir[2]; assert!(c > 0.45 || k == 2, "shot {k}: {c}"); let e = sub(p.eye, s.at); assert!(!(e[0].abs() < half * 0.95 && e[2].abs() < wide * 0.95 && e[1].abs() < high * 0.5), "inside it: shot {k}");
            bad = if Director::sees(&w, &s, s.at, p.eye) { 0.0 } else { bad + dt }; assert!(bad < BLOCKED + 0.1);
        }
        println!("{half} m half, {v} m/s, walls {gap} m off: filmed {shown:.0} of 90 s, shots {kinds:?}, {} cuts", d.cuts); (shown, kinds, d.cuts)
    }
    #[test] fn a_car_in_a_street() { let (t, k, c) = film(2.2, 0.9, 1.5, 14.0, 9.0, false); assert!(t > 85.0 && k.len() >= 5 && (9..32).contains(&c)); }
    #[test] fn a_car_in_a_lane() { let (t, _, _) = film(2.2, 0.9, 1.5, 7.0, 3.5, false); assert!(t > 60.0); }
    #[test] fn a_car_standing() { let (t, _, c) = film(2.2, 0.9, 1.5, 0.0, 9.0, false); assert!(t > 80.0 && c < 20); }
    #[test] fn a_bike() { let (t, k, _) = film(1.0, 0.4, 1.7, 9.0, 7.0, false); assert!(t > 80.0 && k.len() >= 5); }
    #[test] fn a_train() { let (t, k, _) = film(21.0, 1.5, 4.2, 22.0, 30.0, false); assert!(t > 80.0 && k.len() >= 5); }
    #[test] fn a_jet_in_the_air() { let (t, k, c) = film(18.0, 12.4, 7.0, 110.0, 30.0, true); assert!(t > 88.0 && k.len() >= 6 && c < 32); }
    #[test] fn nowhere_to_film_from() { let w = Street(vec![[-5.0, -1.0, -5.0, 5.0, 9.0, 5.0]]); let mut d = Director::default(); let s = Subject { at: [0.0, 1.0, 0.0], way: [1.0, 0.0, 0.0], vel: [0.0; 3], half: 2.2, wide: 0.9, high: 1.5, air: false, reach: 90.0 }; for _ in 0..300 { assert!(d.step(&s, &w, 0.0, 1.0 / 60.0).is_none()); } }
}
