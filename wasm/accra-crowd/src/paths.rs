//! People on paths drawn in a project (src/player/packs/people.ts): where each walker of each path is a frame. A path is walked out on its right side
//! and back on its left, round its ends (one that is closed: both ways round, each on its own right), so two on the same path never meet head on. A walker
//! goes round whoever stands in the way, keeps behind one that is slower, gives way where paths cross, and never steps into anyone.
//!
//! x is east and y north (m). `step` takes each walker's travel from `travel_ptr` (what its clip moved it this frame, so its feet stay planted; below 0: none
//! is drawn, its pace is used) and writes OUT numbers a walker at `out_ptr`: x, y, the turn about the up axis that faces it along (0 south, as a body faces
//! +z), its pace (1 its clip's own; 0 standing). Nothing allocates in `step`.
use wasm_bindgen::prelude::*;

pub const OUT: usize = 4;
/// how far ahead one looks (m, s); how near two ever come, and how wide one passes another (m)
const LOOK: f64 = 4.0;
const AHEAD_S: f64 = 3.0;
const NEAR: f64 = 0.5;
const PASS: f64 = 0.7;
/// how far aside one steps off its line (m), in LANES steps either way
const ASIDE: f64 = 1.2;
const LANES: i32 = 4;
const ACCEL: f64 = 1.2;
const DECEL: f64 = 2.5;
const TURN: f64 = 5.0;
/// below this pace one stands rather than shuffles; after so long stood still (s) the first of two goes
const SLOW: f64 = 0.35;
const PATIENCE: f64 = 2.0;

/// a way round, closed: points STEP apart with its corners rounded, and the way it goes at each
struct Route { p: Vec<[f64; 4]>, len: f64 }
const STEP: f64 = 0.25;
impl Route {
    fn new(q: Vec<[f64; 2]>) -> Option<Route> {
        let n = q.len();
        let l: Vec<f64> = (0..n).map(|i| (q[(i + 1) % n][0] - q[i][0]).hypot(q[(i + 1) % n][1] - q[i][1])).collect();
        let len: f64 = l.iter().sum();
        if n < 3 || len.is_nan() || len < 1.0 { return None; }
        let m = (len / STEP).ceil() as usize;
        let (mut i, mut at) = (0, 0.0);
        let mut p: Vec<[f64; 2]> = (0..m).map(|k| {
            let s = len * k as f64 / m as f64;
            while i + 1 < n && at + l[i] < s { at += l[i]; i += 1; }
            let f = if l[i] > 0.0 { ((s - at) / l[i]).min(1.0) } else { 0.0 };
            [q[i][0] + (q[(i + 1) % n][0] - q[i][0]) * f, q[i][1] + (q[(i + 1) % n][1] - q[i][1]) * f]
        }).collect();
        for _ in 0..4 {
            let w = p.clone();
            for k in 0..m { for c in 0..2 { p[k][c] = (w[(k + m - 1) % m][c] + 2.0 * w[k][c] + w[(k + 1) % m][c]) / 4.0; } }
        }
        let p = (0..m).map(|k| {
            let (a, b) = (p[(k + m - 1) % m], p[(k + 1) % m]);
            let d = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-9);
            [p[k][0], p[k][1], (b[0] - a[0]) / d, (b[1] - a[1]) / d]
        }).collect();
        Some(Route { p, len })
    }
    /// the place at `s` along, and the way it goes there
    fn on(&self, s: f64) -> (f64, f64, f64, f64) {
        let m = self.p.len();
        let t = s.rem_euclid(self.len) / self.len * m as f64;
        let i = (t as usize).min(m - 1);
        let (a, b, f) = (self.p[i], self.p[(i + 1) % m], t - i as f64);
        let v = |c: usize| a[c] + (b[c] - a[c]) * f;
        let l = v(2).hypot(v(3)).max(1e-9);
        (v(0), v(1), v(2) / l, v(3) / l)
    }
}
/// a line stepped `o` to its right
fn aside(p: &[[f64; 2]], o: f64, closed: bool) -> Vec<[f64; 2]> {
    let n = p.len();
    let way = |a: [f64; 2], b: [f64; 2]| { let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-9); [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    (0..n).map(|i| {
        let u = if i > 0 { Some(way(p[i - 1], p[i])) } else if closed { Some(way(p[n - 1], p[0])) } else { None };
        let v = if i + 1 < n { Some(way(p[i], p[i + 1])) } else if closed { Some(way(p[n - 1], p[0])) } else { None };
        let (u, v) = (u.or(v).unwrap(), v.or(u).unwrap());
        let (mx, my) = (u[1] + v[1], -u[0] - v[0]);
        let l = mx.hypot(my).max(1e-9);
        // (a sharp corner is cut, not run out to a point)
        let k = (o * 2.0 / l).min(o * 1.6);
        [p[i][0] + mx / l * k, p[i][1] + my / l * k]
    }).collect()
}
/// half round an end, from the right side of the way there to the right side of the way back
fn round(c: [f64; 2], way: [f64; 2], o: f64, out: &mut Vec<[f64; 2]>) {
    for k in 1..6 {
        let a = std::f64::consts::PI * k as f64 / 6.0;
        let (r, f) = (a.cos() * o, a.sin() * o);
        out.push([c[0] + way[1] * r + way[0] * f, c[1] - way[0] * r + way[1] * f]);
    }
}

struct Walker { route: usize, s: f64, lat: f64, want: f64, v: f64, pace: f64, x: f64, y: f64, vx: f64, vy: f64, turn: f64, stood: f64, /** how long its clip has not moved it though it walks (s) */ held: f64 }

#[wasm_bindgen]
pub struct PathWalk { routes: Vec<Route>, w: Vec<Walker>, still: Vec<[f64; 2]>, made: Vec<bool>, travel: Vec<f32>, out: Vec<f32>, near: Vec<(f64, u32)> }

#[wasm_bindgen]
impl PathWalk {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> PathWalk { PathWalk { routes: vec![], w: vec![], still: vec![], made: vec![], travel: vec![], out: vec![], near: vec![] } }
    pub fn clear(&mut self) { self.routes.clear(); self.w.clear(); self.made.clear(); self.travel.clear(); self.out.clear(); }
    /// a path (x, y pairs), `people` on it, spread along it by `seed`; how many walkers there are now
    pub fn path(&mut self, pts: &[f64], closed: bool, width: f64, people: u32, seed: u32) -> u32 {
        let mut p: Vec<[f64; 2]> = vec![];
        for q in pts.chunks_exact(2) { if p.last().is_none_or(|l| (l[0] - q[0]).hypot(l[1] - q[1]) > 0.05) { p.push([q[0], q[1]]); } }
        if closed && p.len() > 2 && (p[0][0] - p[p.len() - 1][0]).hypot(p[0][1] - p[p.len() - 1][1]) < 0.05 { p.pop(); }
        if p.len() < 2 { return self.w.len() as u32; }
        let closed = closed && p.len() > 2;
        let o = (width / 4.0).max(0.35);
        let mut back = p.clone();
        back.reverse();
        let first = self.routes.len();
        if closed {
            self.routes.extend(Route::new(aside(&p, o, true)));
            self.routes.extend(Route::new(aside(&back, o, true)));
        } else {
            let end = |a: [f64; 2], b: [f64; 2]| { let l = (b[0] - a[0]).hypot(b[1] - a[1]); [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
            let n = p.len();
            let mut r = aside(&p, o, false);
            round(p[n - 1], end(p[n - 2], p[n - 1]), o, &mut r);
            r.extend(aside(&back, o, false));
            round(p[0], end(p[1], p[0]), o, &mut r);
            self.routes.extend(Route::new(r));
        }
        let ways = self.routes.len() - first;
        if ways == 0 { return self.w.len() as u32; }
        let mut h = seed ^ 0x9e37_79b9;
        let mut rnd = || { h ^= h << 13; h ^= h >> 17; h ^= h << 5; h as f64 / u32::MAX as f64 };
        for k in 0..people as usize {
            let route = first + k % ways;
            let on = (people as usize).div_ceil(ways) as f64;
            let l = self.routes[route].len;
            // (never more than there is room for, one behind the other)
            if on > l / 1.2 && (k / ways) as f64 >= (l / 1.2).floor() { continue; }
            let s = l * ((k / ways) as f64 + 0.1 + 0.5 * rnd()) / on.min((l / 1.2).floor().max(1.0));
            let (x, y, ux, uy) = self.routes[route].on(s);
            self.w.push(Walker { route, s: s.rem_euclid(l), lat: 0.0, want: 0.0, v: 1.2 + 0.3 * rnd(), pace: 1.0, x, y, vx: 0.0, vy: 0.0, turn: ux.atan2(-uy), stood: 0.0, held: 0.0 });
        }
        let n = self.w.len();
        self.travel.resize(n, -1.0); self.out.resize(n * OUT, 0.0); self.made.resize(n + self.still.len(), false);
        for i in 0..n { self.write(i); }
        n as u32
    }
    /// those who stand (x, y pairs): gone round. Told after the paths
    pub fn stand(&mut self, at: &[f64]) { self.still = at.chunks_exact(2).map(|q| [q[0], q[1]]).collect(); self.made = vec![false; self.w.len() + self.still.len()]; }
    /// a walker's own pace (m/s, its clip's on its body)
    pub fn set_v(&mut self, i: u32, v: f64) { if let Some(w) = self.w.get_mut(i as usize) { w.v = v.clamp(0.4, 3.0); } }
    pub fn set_made(&mut self, i: u32, on: bool) { if let Some(m) = self.made.get_mut(i as usize) { *m = on; } }
    pub fn travel_ptr(&self) -> *const f32 { self.travel.as_ptr() }
    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }
    /// the `most` nearest a place within `range` (m), walkers by their number and the standing after them; one that is drawn already keeps its place against
    /// one a little nearer
    pub fn nearest(&mut self, x: f64, y: f64, most: u32, range: f64) -> Vec<u32> {
        let (w, still, made) = (&self.w, &self.still, &self.made);
        self.near.clear();
        self.near.extend(w.iter().map(|w| [w.x, w.y]).chain(still.iter().copied()).enumerate().filter_map(|(i, p)| {
            let d = (p[0] - x).hypot(p[1] - y) * if made[i] { 0.85 } else { 1.0 };
            (d < range).then_some((d, i as u32))
        }));
        self.near.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        self.near.truncate(most as usize);
        self.near.iter().map(|n| n.1).collect()
    }
    pub fn step(&mut self, dt: f64) {
        if !(dt > 0.0) { return; }
        for i in 0..self.w.len() { self.one(i, dt); self.write(i); }
    }
}
impl PathWalk {
    fn write(&mut self, i: usize) {
        let w = &self.w[i];
        self.out[i * OUT..(i + 1) * OUT].copy_from_slice(&[w.x as f32, w.y as f32, w.turn as f32, w.pace as f32]);
    }
    /// everyone but `i`: where, how they move, and their number (none: one who stands)
    fn others(&self, i: usize) -> impl Iterator<Item = (f64, f64, f64, f64, Option<usize>)> + '_ {
        self.w.iter().enumerate().filter(move |(j, _)| *j != i).map(|(j, w)| (w.x, w.y, w.vx, w.vy, Some(j))).chain(self.still.iter().map(|p| (p[0], p[1], 0.0, 0.0, None)))
    }
    fn one(&mut self, i: usize, dt: f64) {
        let w = &self.w[i];
        let (_, _, ux, uy) = self.routes[w.route].on(w.s + 0.3);
        let (rx, ry) = (uy, -ux);
        // who is in the way, by each lane one could take
        let mut cost = [0.0f64; 2 * LANES as usize + 1];
        let mut room = [f64::INFINITY; 2 * LANES as usize + 1];
        let lane = |k: usize| (k as i32 - LANES) as f64 * ASIDE / LANES as f64;
        for (k, c) in cost.iter_mut().enumerate() { *c = lane(k).abs() * 0.6 + (lane(k) - w.want).abs() * 0.5; }
        for (ox, oy, ovx, ovy, j) in self.others(i) {
            let (dx, dy) = (ox - w.x, oy - w.y);
            if dx * dx + dy * dy > LOOK * LOOK { continue; }
            let (on, side) = (dx * ux + dy * uy, dx * rx + dy * ry);
            if on < 0.0 { continue; }
            let close = w.v - (ovx * ux + ovy * uy);
            if close < 0.05 && on > 1.0 { continue; }
            let t = ((on - NEAR).max(0.0) / close.max(0.3)).min(AHEAD_S + 1.0);
            if t > AHEAD_S { continue; }
            let there = side + (ovx * rx + ovy * ry) * t;
            // (where two cross, the one that came later gives way: the other keeps its line)
            let mine = j.is_some_and(|j| j > i && (ovx * ux + ovy * uy).abs() < 0.5 * ovx.hypot(ovy));
            for k in 0..cost.len() {
                let gap = (there - (lane(k) - w.lat)).abs();
                if gap < PASS {
                    cost[k] += (if mine { 0.6 } else { 3.0 }) * (1.0 - t / (AHEAD_S + 1.0)) * (1.5 - gap / PASS);
                    if !mine && on < room[k] { room[k] = on; }
                }
            }
        }
        let best = (0..cost.len()).min_by(|&a, &b| cost[a].total_cmp(&cost[b])).unwrap();
        let (want, room) = (lane(best), room[best]);
        // its pace: full, or what the room ahead leaves
        let tired = w.stood > PATIENCE;
        let goal = if tired { 1.0 } else if room < 1.6 { ((room - NEAR - 0.15) / 1.0).clamp(0.0, 1.0) } else { 1.0 };
        let mut pace = w.pace + (goal - w.pace).clamp(-DECEL * dt, ACCEL * dt);
        if tired { pace = SLOW; }
        let asked = self.travel[i] as f64;
        let w = &self.w[i];
        if goal < SLOW && pace < SLOW { pace = 0.0; } else if w.pace == 0.0 && !tired { pace = if w.stood > 0.5 && goal >= SLOW { SLOW } else { 0.0 }; }
        let own = asked >= 0.0 && asked < 0.5;
        // (its clip has only begun, or is at its seam: it goes on next frame, and is not held up by anybody. One whose clip never moves it goes by its pace)
        if pace > 0.0 && own && asked < 1e-6 && w.held < 0.4 { let w = &mut self.w[i]; w.held += dt; w.pace = pace; w.want = want; return; }
        let go = if pace == 0.0 { 0.0 } else if own && asked >= 1e-6 { asked } else { w.v * pace * dt };
        if asked >= 1e-6 { self.w[i].held = 0.0; }
        let w = &self.w[i];
        // aside at most half as fast as on
        let lat = w.lat + (want - w.lat).clamp(-0.5 * go, 0.5 * go);
        let on = (go * go - (lat - w.lat) * (lat - w.lat)).max(0.0).sqrt();
        let route = &self.routes[w.route];
        let place = |s: f64, l: f64| { let (x, y, a, b) = route.on(s); (x + b * l, y - a * l) };
        // (never into anyone; the one that has waited longest passes another who waits too, shoulder to shoulder)
        let free = |nx: f64, ny: f64| self.others(i).all(|(ox, oy, _, _, j)| {
            let d = (ox - nx).hypot(oy - ny);
            let least = if j.is_some_and(|j| tired && self.w[j].stood > 0.0 && (w.stood, j) > (self.w[j].stood, i)) { 0.3 } else { NEAR };
            d >= least || d >= (ox - w.x).hypot(oy - w.y)
        });
        // (on and aside, else aside alone: one who stopped right behind somebody steps out round them)
        let way = if go == 0.0 { None } else {
            [(on, lat), (0.0, w.lat + (want - w.lat).clamp(-go, go))].into_iter().map(|(on, lat)| (on, lat, place(w.s + on, lat))).find(|&(on, l, (x, y))| (on > 0.0 || l != w.lat) && free(x, y))
        };
        let w = &mut self.w[i];
        w.want = want;
        if let Some((on, lat, (nx, ny))) = way {
            let (mx, my) = (nx - w.x, ny - w.y);
            w.vx = mx / dt; w.vy = my / dt;
            w.s = (w.s + on).rem_euclid(route.len); w.lat = lat; w.x = nx; w.y = ny;
            w.stood = if on > 0.0 { 0.0 } else { w.stood };
            if mx.hypot(my) > 1e-5 {
                let to = mx.atan2(-my);
                let e = (to - w.turn + std::f64::consts::PI).rem_euclid(std::f64::consts::TAU) - std::f64::consts::PI;
                w.turn += e * (TURN * dt).min(1.0);
            }
            w.pace = pace;
        } else {
            w.vx = 0.0; w.vy = 0.0; w.stood += dt; w.pace = 0.0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(k: &mut PathWalk, secs: usize) -> (f64, f64, Vec<f64>) {
        let n = k.w.len();
        let (mut least, mut stuck, mut gone) = (f64::INFINITY, 0.0f64, vec![0.0; n]);
        let mut jump = 0.0f64;
        for _ in 0..secs * 60 {
            let was: Vec<_> = k.w.iter().map(|w| (w.x, w.y)).collect();
            k.step(1.0 / 60.0);
            for i in 0..n {
                let d = (k.w[i].x - was[i].0).hypot(k.w[i].y - was[i].1);
                gone[i] += d; jump = jump.max(d); stuck = stuck.max(k.w[i].stood);
                for j in 0..i { least = least.min((k.w[i].x - k.w[j].x).hypot(k.w[i].y - k.w[j].y)); }
                for p in &k.still { least = least.min((k.w[i].x - p[0]).hypot(k.w[i].y - p[1])); }
            }
        }
        assert!(jump < 0.12, "a step of {jump} m in a frame");
        (least, stuck, gone)
    }
    #[test]
    fn a_path_is_walked_out_and_back() {
        let mut k = PathWalk::new();
        assert_eq!(k.path(&[0.0, 0.0, 30.0, 0.0, 30.0, 20.0], false, 2.0, 12, 1), 12);
        let (least, stuck, gone) = run(&mut k, 120);
        assert!(least > 0.28, "{least}"); assert!(stuck < 6.0, "{stuck}");
        assert!(gone.iter().all(|&g| g > 90.0), "{gone:?}");
    }
    #[test]
    fn paths_cross_and_people_stand_on_them() {
        let mut k = PathWalk::new();
        k.path(&[-20.0, 0.0, 20.0, 0.0], false, 2.0, 16, 2);
        k.path(&[0.0, -20.0, 0.0, 20.0], false, 2.0, 16, 3);
        k.path(&[-12.0, -12.0, 12.0, -12.0, 12.0, 12.0, -12.0, 12.0], true, 3.0, 20, 4);
        k.stand(&[8.0, -0.5, 8.0, 0.4, 0.5, 9.0]);
        let (least, stuck, gone) = run(&mut k, 300);
        println!("least {least:.2} stuck {stuck:.1} gone {:.0}", gone.iter().cloned().fold(f64::INFINITY, f64::min));
        assert!(least > 0.28, "{least}"); assert!(stuck < 12.0, "{stuck}");
        assert!(gone.iter().all(|&g| g > 150.0), "{gone:?}");
    }
    #[test]
    fn a_clip_that_begins_late_holds_nobody() {
        let mut k = PathWalk::new();
        k.path(&[0.0, 0.0, 30.0, 0.0], false, 2.0, 4, 5);
        let mut x = vec![0.0; 4];
        for f in 0..60 * 30 {
            // (as the page does it: no travel told while it stands, none for three frames after it sets off, none at a loop's seam)
            for i in 0..4 { let p = k.w[i].pace; x[i] = if p > 0.0 { x[i] + 1.0 } else { 0.0 }; k.travel[i] = if p == 0.0 { -1.0 } else if x[i] < 4.0 || f % 64 == 0 { 0.0 } else { (k.w[i].v * p / 60.0) as f32 }; }
            let was: Vec<_> = k.w.iter().map(|w| w.s).collect();
            k.step(1.0 / 60.0);
            if f > 600 { assert!(k.w.iter().zip(&was).any(|(w, s)| w.s != *s) || f % 64 == 0); }
        }
        assert!(k.w.iter().all(|w| w.stood < 1.0));
    }
    #[test]
    fn the_nearest_are_told() {
        let mut k = PathWalk::new();
        k.path(&[0.0, 0.0, 50.0, 0.0], false, 2.0, 3, 1);
        k.stand(&[500.0, 0.0, 501.0, 0.0]);
        assert_eq!(k.nearest(500.0, 0.0, 9, 50.0), vec![3, 4]);
        assert!(k.nearest(0.0, 0.0, 2, 1e4).iter().all(|&i| i < 3));
    }
}
