//! Boats that take on water (docs/research/sea-shore/05, 4.3; Kobina, 22 Dec 2026: "depends on the condition. Wallow sometimes
//! or sink sometimes"). A hull is the drawn one's own sections (wasm/accra-sea craft_table.rs `floods`, a kind of boat told once), stood up as columns, each
//! lifted by the sea outside it and pressed by the water inside it. A hole passes 0.62 x area x sqrt(2 g x head); a side under
//! water is a weir. Nothing is thrown by dice and nothing runs out on a timer: full of water she still has her wood's own lift
//! (its volume times what the sea weighs more than it does), and floats awash for as long as that carries what is aboard.
//!
//! Only boats with something about them are here (a hole, a load, water in them): a whole one rides as it always has.
//! `step` takes the nearest few every frame and one of the others in turn, so a frame's work is the preset's, not the fleet's.
use wasm_bindgen::prelude::*;

/// (the model's own steps along it, so what is laid on her side here lies on the sides drawn)
pub const STATIONS: usize = 29;
/// and round her, from one side's top to the other's
const ROUND: f64 = 8.0;
/// columns along her
const NX: usize = 14;
/// a boat handed over: its matrix (16), its kind (`hull`), then its key, load (kg), age (0..1), engine (0, 1), water in her at the start
/// (m3), baled (0, 1), the depth of the sea there (m; under 0: she is on land), and how far her model's origin is under the water when
/// nothing is wrong (m)
pub const ROW: usize = 16 + 1 + 8;
/// a kind of hull told once, in its model's frame: her length, her wood's thickness (mm), how far in her inside is drawn (m), her engine
/// (kg) and where (x, y, z; not a number: an outboard at her quarter), what more there is to her to move (kg), her usual load (kg), her
/// stations (half her width, her keel, her sides' top), and where she is not round, her outside: at each station half of it, SKIN places
/// one as far as the next from her side's top to her keel (how far out, how high)
const HULL: usize = 9;
const SKIN: usize = 9;
type Skin = [[[f64; 2]; SKIN]; STATIONS];
/// a hole: whose (her place in the list), along her (0 bow, 1 stern), round her (0 and pi the sides' tops, pi / 2 the keel), its
/// radius (m), how many times longer than wide, open (0..1), its seed
pub const HOLE: usize = 7;
/// most holes in one boat
pub const HOLES: usize = 7;
/// the kit's picture of raw wood (src/render/kit/material.ts)
const TIMBER: u8 = 5;
const G: f64 = 9.81;
const SEA: f64 = 1025.0;
const NZ: usize = 8;
/// what a load still weighs under water, of itself: nets, chain, fish and ice
const SOAKED: f64 = 0.7;
/// a bucket's worth (m3/s)
const BUCKET: f64 = 0.012;

#[derive(Clone, Copy, Default)]
struct Col { x: f64, z: f64, bo: f64, bi: f64, g: f64, a: f64 }
#[derive(Clone, Copy, Default)]
struct Hole { t: f64, a: f64, r: f64, long: f64, open: f64, seed: f64, at: [f64; 3], out: [f64; 2], q: f64, head: f64, over: f64,
    /// how high the sea outside stands over its middle
    sea: f64 }

/// how she is
pub const WHOLE: u8 = 0;
pub const FILLING: u8 = 1;
pub const WALLOWS: u8 = 2;
pub const SINKING: u8 = 3;
pub const SUNK: u8 = 4;

struct Boat {
    row: Vec<f32>,
    holes: Vec<Hole>,
    size: [f64; 3],
    len: f64,
    sh: Shape,
    engine: f64,
    /// her engine's place, where it is no outboard
    inboard: Option<[f64; 3]>,
    extra: f64,
    cols: Vec<Col>,
    wood: f64,
    cap: f64,
    /// what keeps her at the depth and level she is drawn at when nothing is wrong: gear stowed where it is needed
    gear: [f64; 3],
    y: f64, p: f64, r: f64,
    vy: f64, vp: f64, vr: f64,
    vol: f64,
    level: f64,
    slosh: [f64; 4],
    q: f64,
    state: u8,
    share: f64,
    ground: f64,
    lag: f64,
    calm: f64,
    ride: [f64; 7],
    sent: [f64; 5],
    next: f64,
    dice: u32,
}

fn section(st: &[[f64; 3]; STATIONS], t: f64) -> [f64; 3] {
    let u = t.clamp(0.0, 1.0) * (STATIONS - 1) as f64;
    let i = (u as usize).min(STATIONS - 2);
    let f = u - i as f64;
    std::array::from_fn(|k| st[i][k] + (st[i + 1][k] - st[i][k]) * f)
}

/// a kind of hull (HULL)
#[derive(Clone)]
struct Hull { n: [f64; HULL], st: [[f64; 3]; STATIONS], skin: Option<Box<Skin>> }
impl Hull {
    fn read(d: &[f32]) -> Option<Hull> {
        let v = |k: usize| d[k] as f64;
        let on = HULL + STATIONS * 3;
        if d.len() != on && d.len() != on + STATIONS * SKIN * 2 { return None; }
        let skin: Option<Box<Skin>> = (d.len() > on).then(|| Box::new(std::array::from_fn(|i| std::array::from_fn(|j| [0, 1].map(|k| v(on + (i * SKIN + j) * 2 + k))))));
        let st = std::array::from_fn(|i| match &skin {
            Some(s) => [s[i].iter().map(|p| p[0]).fold(0.05, f64::max), s[i][SKIN - 1][1], s[i][0][1]],
            None => std::array::from_fn(|k| v(HULL + i * 3 + k)),
        });
        Some(Hull { n: std::array::from_fn(v), st, skin })
    }
}
/// a hull as she stands in the world (m)
struct Shape {
    len: f64,
    tall: f64,
    wall: f64,
    /// half her width, her keel and her side at each station
    st: [[f64; 3]; STATIONS],
    skin: Option<Box<Skin>>,
}
/// a cut across her: half her width, her keel, her side's top; and where she is not round, half her outside
#[derive(Clone, Copy)]
struct Ring { s: [f64; 3], skin: Option<[[f64; 2]; SKIN]> }
impl Ring {
    /// how high her outside (or, `thick` in, her inside) is at `z` off her middle
    fn low(&self, z: f64, thick: f64) -> f64 {
        let s = self.s;
        let (h, floor) = (s[0] - thick, s[1] + thick);
        let c = z / h.max(1e-3);
        if c.abs() >= 1.0 { return s[2]; }
        let Some(k) = &self.skin else { return floor + (1.0 - (1.0 - c * c).sqrt()) * (s[2] - floor) };
        let c = c.abs() * s[0];
        for j in (0..SKIN - 1).rev() {
            let (p, q) = (k[j], k[j + 1]);
            if p[0] >= c { let y = q[1] + (p[1] - q[1]) * ((c - q[0]) / (p[0] - q[0]).max(1e-6)).clamp(0.0, 1.0); return floor + (y - s[1]) / (s[2] - s[1]).max(1e-6) * (s[2] - floor); }
        }
        s[2]
    }
    /// a place `a` round her, how high and how far to her +z side: 0 that side's top, pi / 2 her keel, pi the other's top
    fn on(&self, a: f64) -> [f64; 2] {
        let Some(k) = &self.skin else { let (sn, cs) = a.sin_cos(); return [self.s[2] - sn * (self.s[2] - self.s[1]), cs * self.s[0]] };
        let f = a.clamp(0.0, std::f64::consts::PI) / std::f64::consts::PI * (2 * SKIN - 2) as f64;
        let j = (f as usize).min(2 * SKIN - 3);
        let at = |j: usize| if j < SKIN { [k[j][1], k[j][0]] } else { let p = k[2 * SKIN - 2 - j]; [p[1], -p[0]] };
        let (p, q) = (at(j), at(j + 1));
        [0, 1].map(|e| p[e] + (q[e] - p[e]) * (f - j as f64))
    }
    /// the way out of her there (up, to her +z side)
    fn out(&self, a: f64) -> [f64; 2] {
        let n = if self.skin.is_some() {
            let d = std::f64::consts::PI / (4 * SKIN - 4) as f64;
            let (p, q) = (self.on((a - d).max(0.0)), self.on((a + d).min(std::f64::consts::PI)));
            [q[1] - p[1], p[0] - q[0]]
        } else { let (sn, cs) = a.sin_cos(); [-sn * self.s[0], cs * (self.s[2] - self.s[1])] };
        let l = n[0].hypot(n[1]).max(1e-6);
        [n[0] / l, n[1] / l]
    }
    /// metres a radian round her there
    fn around(&self, a: f64) -> f64 {
        match &self.skin {
            Some(k) => (k.windows(2).map(|p| (p[1][0] - p[0][0]).hypot(p[1][1] - p[0][1])).sum::<f64>() * 2.0 / std::f64::consts::PI).max(0.1),
            None => (self.s[0] * a.sin()).hypot((self.s[2] - self.s[1]) * a.cos()).max(0.2),
        }
    }
}
impl Shape {
    fn new(h: &Hull, size: [f64; 3]) -> Shape {
        Shape { len: h.n[0] * size[0], tall: size[1], wall: h.n[2] * size[2], st: h.st.map(|s| [s[0] * size[2], s[1] * size[1], s[2] * size[1]]),
            skin: h.skin.as_ref().map(|k| Box::new(k.map(|r| r.map(|p| [p[0] * size[2], p[1] * size[1]])))) }
    }
    fn ring(&self, t: f64) -> Ring {
        let u = t.clamp(0.0, 1.0) * (STATIONS - 1) as f64;
        let i = (u as usize).min(STATIONS - 2);
        let f = u - i as f64;
        Ring { s: section(&self.st, t), skin: self.skin.as_ref().map(|k| std::array::from_fn(|j| [0, 1].map(|e| k[i][j][e] + (k[i + 1][j][e] - k[i][j][e]) * f))) }
    }
    /// a place `u` along her and `v` round her from a hole's middle: on her outside, and `into` of the way to her inside. A round one's
    /// flat between the model's own steps, and her inside is a little narrower and stands a little higher; another's hole goes straight in
    fn on_side(&self, h: &Hole, u: f64, v: f64, into: f64) -> [f64; 3] {
        let (mid, r) = (self.ring(h.t), self.ring(h.t + u / self.len));
        let arc = mid.around(h.a);
        if self.skin.is_some() {
            // (across the way straight out of her middle, wherever her side is under that)
            let lean = [0, 1].map(|e| self.lean(h.t, h.a)[e] * u);
            let mut a = h.a + v / arc;
            for _ in 0..8 { let p = r.on(a); a = (a + (v - ((p[0] - h.at[1] - lean[0]) * -h.out[1] + (p[1] - h.at[2] - lean[1]) * h.out[0])) / arc).clamp(0.0, std::f64::consts::PI); }
            let (p, d) = (r.on(a), self.deep(&mid, h.a) * into);
            return [h.at[0] + u, p[0] - h.out[0] * d, p[1] - h.out[1] * d];
        }
        let s = r.s;
        let f = (h.a + v / arc).clamp(0.0, std::f64::consts::PI) / std::f64::consts::PI * ROUND;
        let j = f.floor().min(ROUND - 1.0);
        let on = |j: f64| { let (sn, cs) = (j / ROUND * std::f64::consts::PI).sin_cos(); [s[2] - sn * (s[2] - s[1]), cs * s[0]] };
        let (p, q) = (on(j), on(j + 1.0));
        let y = p[0] + (q[0] - p[0]) * (f - j);
        let z = p[1] + (q[1] - p[1]) * (f - j);
        [h.at[0] + u, y + 0.04 * self.tall * into, z * (1.0 - 0.06 * into)]
    }
    /// how far in her inside is drawn, `a` round her; under her deck her planks and frames alone: what is past them is her bilge, in the dark
    fn deep(&self, r: &Ring, a: f64) -> f64 { (if self.decked(a) { 0.4 } else { 1.0 }) * self.wall.min(0.9 * r.s[0]) }
    /// under her deck, in the boat that has one (her side is all rail and bulwark to 40 degrees round her; her deck is 10 to 40 cm over her planks)
    fn decked(&self, a: f64) -> bool { self.skin.is_some() && a > 0.7 && a < std::f64::consts::PI - 0.7 }
    /// how a place `a` round her goes up and out, a metre along her
    fn lean(&self, t: f64, a: f64) -> [f64; 2] {
        let (p, q) = (self.ring(t - 0.02).on(a), self.ring(t + 0.02).on(a));
        [0, 1].map(|e| (q[e] - p[e]) / (0.04 * self.len))
    }
    /// where on her side a place in her frame is: along her (0 to 1), round her, and how far off it (m)
    fn nearest(&self, p: [f64; 3]) -> [f64; 3] {
        let t = p[0] / self.len + 0.5;
        let r = self.ring(t);
        let (a, off) = if r.skin.is_some() {
            let n = 2 * SKIN - 2;
            let at = |j: usize| r.on(j as f64 / n as f64 * std::f64::consts::PI);
            (0..n).map(|j| {
                let (q, e) = (at(j), at(j + 1));
                let d = [e[0] - q[0], e[1] - q[1]];
                let f = (((p[1] - q[0]) * d[0] + (p[2] - q[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]).max(1e-9)).clamp(0.0, 1.0);
                ((j as f64 + f) / n as f64 * std::f64::consts::PI, (p[1] - q[0] - d[0] * f).hypot(p[2] - q[1] - d[1] * f))
            }).fold((0.0, f64::MAX), |m, q| if q.1 < m.1 { q } else { m })
        } else {
            let s = r.s;
            let (c, u) = (p[2] / s[0], ((s[2] - p[1]) / (s[2] - s[1])).max(0.0));
            // (over her gunwales it is that far off them: the air over her counted as her side, 23 Dec 2026)
            (u.atan2(c).clamp(0.0, std::f64::consts::PI), ((c.hypot(u) - 1.0) * s[0]).hypot((p[1] - s[2]).max(0.0)))
        };
        [t.clamp(0.02, 0.98), a, off + ((t - 0.5).abs() - 0.5).max(0.0) * self.len]
    }
}

impl Boat {
    fn new(row: &[f32], hull: &Hull) -> Boat {
        let v = |k: usize| row[k] as f64;
        let size: [f64; 3] = std::array::from_fn(|c| (v(c * 4).powi(2) + v(c * 4 + 1).powi(2) + v(c * 4 + 2).powi(2)).sqrt().max(1e-6));
        let sh = Shape::new(hull, size);
        let len = sh.len;
        let mut cols = Vec::with_capacity(NX * NZ);
        let (mut wood, mut cap) = (0.0, 0.0);
        for i in 0..NX {
            let t = (i as f64 + 0.5) / NX as f64;
            let ring = sh.ring(t);
            let s = ring.s;
            let thick = (hull.n[1] / 1000.0).min(0.7 * s[0]);
            for j in 0..NZ {
                let z = ((j as f64 + 0.5) / NZ as f64 * 2.0 - 1.0) * s[0];
                let c = Col { x: (t - 0.5) * len, z, bo: ring.low(z, 0.0), bi: ring.low(z, thick), g: s[2], a: len / NX as f64 * 2.0 * s[0] / NZ as f64 };
                wood += (c.bi - c.bo) * c.a;
                cap += (c.g - c.bi) * c.a;
                cols.push(c);
            }
        }
        let mut b = Boat { row: row.to_vec(), holes: Vec::new(), size, len, sh, engine: hull.n[3], inboard: hull.n[4].is_finite().then(|| std::array::from_fn(|k| hull.n[4 + k] * size[k])), extra: hull.n[7] * (len / hull.n[0]), cols, wood, cap, gear: [0.0; 3], y: -v(ROW - 1), p: 0.0, r: 0.0, vy: 0.0, vp: 0.0, vr: 0.0, vol: 0.0, level: -9.0,
            slosh: [0.0; 4], q: 0.0, state: WHOLE, share: 1.0, ground: 0.0, lag: 0.0, calm: 0.0, ride: [0.0; 7], sent: [9.0; 5], next: 0.0, dice: row[17].to_bits() | 1 };
        // (her usual load, an ordinary age and her engine: what she carries besides to float as she is drawn)
        let usual = b.pull([hull.n[8], 0.4, 1.0]);
        b.gear = usual.map(|f| -f);
        b.vol = v(ROW - 4).clamp(0.0, b.cap);
        b
    }
    fn v(&self, k: usize) -> f64 { self.row[17 + k] as f64 }
    /// the sea stands in her as it does outside: her sides are under. (Full to the brim but swimming she keeps her own still water: the
    /// waves drawn through her sides from outside met it in torn patches, 24 Dec 2026)
    fn flooded(&self) -> bool { self.state > WALLOWS }
    fn afloat(&self) -> bool { self.v(6) > 0.0 }
    /// how high a place in her is over the water outside (m)
    fn up(&self, v: [f64; 3]) -> f64 {
        let ((sp, cp), (sr, cr)) = (self.p.sin_cos(), self.r.sin_cos());
        self.y + cr * (sp * v[0] + cp * v[1]) - sr * v[2]
    }
    /// what the sea, the water in her, her wood and what is aboard do: up (N), and the turns that raise her stern and lower her +z side
    fn pull(&self, [load, age, engine]: [f64; 3]) -> [f64; 3] {
        let ((sp, cp), (sr, cr)) = (self.p.sin_cos(), self.r.sin_cos());
        let k = (cr * cp).max(0.2);
        let mut o = [0.0; 3];
        let mut push = |f: f64, x: f64, y: f64, z: f64| {
            o[0] += f;
            o[1] += f * (cp * x - sp * y);
            o[2] -= f * (sr * (sp * x + cp * y) + cr * z);
        };
        for c in &self.cols {
            let base = self.y + cr * sp * c.x - sr * c.z;
            let su = (-base / k - c.bo).clamp(0.0, c.g - c.bo);
            let fi = ((self.level - base) / k - c.bi).clamp(0.0, c.g - c.bi);
            if su > 0.0 { push(SEA * G * c.a * su, c.x, c.bo + su * 0.5, c.z); }
            if fi > 0.0 { push(-SEA * G * c.a * fi, c.x, c.bi + fi * 0.5, c.z); }
        }
        let mid = section(&self.sh.st, 0.5);
        let deep = mid[2] - mid[1];
        // (wawa, 0.32 to 0.38 of water's weight dry; an old hull is soaked)
        let wood = self.wood * (350.0 + 350.0 * age);
        push(-wood * G, 0.0, mid[1] + 0.42 * deep, 0.0);
        let wet = |y: f64, x: f64| ((self.level.max(if self.state >= WALLOWS { 0.0 } else { -9.0 }) - self.up([x, y, 0.0])) / 0.5).clamp(0.0, 1.0);
        let (lx, ly) = (-0.04 * self.len, mid[1] + 0.3);
        push(-load * G * (1.0 - (1.0 - SOAKED) * wet(ly, lx)), lx, ly, 0.0);
        let [ex, ey, ez] = self.inboard.unwrap_or_else(|| { let s = section(&self.sh.st, 0.88); [0.38 * self.len, s[2], -s[0] - 0.15] });
        push(-engine * self.engine * G * (1.0 - 0.15 * wet(ey, ex)), ex, ey, ez);
        let out = wet(ly, 0.0);
        [o[0] + self.gear[0].min(0.0) * (1.0 - (1.0 - SOAKED) * out) + self.gear[0].max(0.0) * (1.0 - out), o[1] + self.gear[1] * (1.0 - out), o[2] + self.gear[2] * (1.0 - out)]
    }
    /// the level of the water in her: flat, wherever its volume reaches
    fn fill(&mut self) {
        let ((sp, cp), (sr, cr)) = (self.p.sin_cos(), self.r.sin_cos());
        let k = (cr * cp).max(0.2);
        let (mut lo, mut hi) = (f64::MAX, f64::MIN);
        for c in self.cols.iter().filter(|c| c.g - c.bi > 0.01) {
            let base = self.y + cr * sp * c.x - sr * c.z;
            lo = lo.min(base + c.bi * k);
            hi = hi.max(base + c.g * k);
        }
        if self.vol < 0.002 { self.level = lo - 0.01; return; }
        if self.vol >= self.cap * 0.999 { self.level = hi; return; }
        // (from where it was: mostly right the second time)
        let mut l = self.level.clamp(lo, hi);
        for _ in 0..12 {
            let (mut v, mut a) = (0.0, 0.0);
            for c in &self.cols {
                let h = (l - self.y - cr * sp * c.x + sr * c.z) / k - c.bi;
                if h > 0.0 { if h < c.g - c.bi { v += h * c.a; a += c.a; } else { v += (c.g - c.bi) * c.a; } }
            }
            let d = self.vol - v;
            if d.abs() < 2e-4 { break; }
            if d > 0.0 { lo = l } else { hi = l }
            let n = l + d * k / a.max(1e-3);
            l = if n > lo && n < hi { n } else { (lo + hi) * 0.5 };
        }
        self.level = l;
    }
    fn place(&mut self, k: usize) {
        let ring = self.sh.ring(self.holes[k].t);
        let s = ring.s;
        let h = &mut self.holes[k];
        // (straight out of her side there)
        h.out = ring.out(h.a);
        if ring.skin.is_some() { let p = ring.on(h.a); h.at = [(h.t - 0.5) * self.len, p[0], p[1]]; return; }
        let (sn, cs) = h.a.sin_cos();
        let high = s[2] - s[1];
        h.at = [(h.t - 0.5) * self.len, s[1] + (1.0 - sn) * high, cs * s[0]];
    }
    /// `dt` s more of it; `fast`: her holes let that many times as much through (to know where she ends)
    fn step(&mut self, dt: f64, t: f64, tide: f64, fast: f64) {
        self.fill();
        let ph = (self.dice % 97) as f64;
        // (the sea laps at her: more as it moves her more)
        let chop = if fast > 1.0 { 0.03 } else { 0.03 + (0.1 * self.ride[4].abs()).min(0.12) };
        let lap = |side: f64| chop * ((1.1 * t + ph + side).sin() + 0.6 * (1.9 * t + 2.0 * ph - side).sin());
        let mut q = 0.0;
        for k in 0..self.holes.len() {
            let y = self.up(self.holes[k].at);
            let level = self.level;
            let h = &mut self.holes[k];
            // (one half out of the water: the part under it, and how deep the middle of that is)
            let under = |s: f64| { let d = s - y; if d > h.r { d } else { (d + h.r).max(0.0) * 0.5 } };
            let (o, l) = (under(0.0), under(level));
            let area = std::f64::consts::PI * h.r * h.r * h.long * h.open * ((level.max(0.0) - y) / (2.0 * h.r) + 0.5).clamp(0.0, 1.0);
            let head = o - l;
            h.head = head;
            h.sea = -y;
            h.over = l;
            h.q = head.signum() * 0.62 * area * (2.0 * G * head.abs()).sqrt();
            // (never past level with the sea in one step)
            let most = head.abs() * 5.0 / dt;
            q += (h.q * fast).clamp(-most, most);
        }
        let seg = self.len / NX as f64;
        let mut top = 0.0;
        let mut over = 0.0;
        for i in 0..NX {
            let tt = (i as f64 + 0.5) / NX as f64;
            let s = section(&self.sh.st, tt);
            for side in [-1.0, 1.0] {
                let g = self.up([(tt - 0.5) * self.len, s[2], side * s[0]]);
                top += g / (2 * NX) as f64;
                over += 1.7 * seg * ((lap(side) - g).max(0.0).powf(1.5) - (self.level - g).max(0.0).powf(1.5));
            }
        }
        if self.vol > self.cap * 0.995 { over = over.min(0.0); if top < 0.0 { over = 0.0; q = q.max(0.0); } }
        // (a bucket is no use only once the sea comes over her sides: a boat filled through a hole can be baled when it is boarded)
        if self.v(5) > 0.5 && self.vol > 0.02 && top > 0.1 && self.state <= WALLOWS { q -= BUCKET * fast; }
        let was = self.vol;
        self.vol = (self.vol + (q + over) * dt).clamp(0.0, self.cap);
        self.q += ((self.vol - was) / dt - self.q) * (dt * 2.0).min(1.0);

        let load = [self.v(1), self.v(2), self.v(3)];
        let f = self.pull(load);
        let mid = section(&self.sh.st, 0.5);
        let wood = self.wood * (350.0 + 350.0 * load[1]);
        let m = wood + load[0] + self.gear[0].min(0.0) / -G + self.vol * SEA + self.extra;
        let (ip, ir) = (m * self.len * self.len / 15.0, m * 0.42 * (mid[0] / 1.05).powi(2));
        let (mut fy, mut mp, mut mr) = (f[0], f[1], f[2]);
        // the bed under her: her keel, her bilges and her sides' tops rest on it
        let bed = -(self.v(6) + tide);
        let mut touch = 0.0;
        if self.y - 0.6 * self.len * self.p.abs() - mid[0] * self.r.abs() < bed + 0.3 {
            let ((sp, cp), (sr, cr)) = (self.p.sin_cos(), self.r.sin_cos());
            for i in 0..8 {
                let ring = self.sh.ring((i as f64 + 0.5) / 8.0);
                let s = ring.s;
                let low = if ring.skin.is_some() { (ring.low(0.75 * s[0], 0.0) - s[1]) / (s[2] - s[1]).max(0.01) } else { 0.34 };
                let x = ((i as f64 + 0.5) / 8.0 - 0.5) * self.len;
                for (c, u) in [(-1.0, 1.0), (-0.75, low), (0.0, 0.0), (0.75, low), (1.0, 1.0)] {
                    let (y, z) = (s[1] + u * (s[2] - s[1]), c * s[0]);
                    let deep = bed - (self.y + cr * (sp * x + cp * y) - sr * z);
                    if deep <= 0.0 { continue; }
                    let (xx, zz) = (cp * x - sp * y, sr * (sp * x + cp * y) + cr * z);
                    let v = self.vy + self.vp * xx - self.vr * zz;
                    let n = (deep.min(0.3) * 2.0e4 - v * 3.0e3).max(0.0);
                    fy += n; mp += n * xx; mr -= n * zz;
                    touch += 1.0;
                }
            }
        }
        self.ground = if touch > 0.0 { (self.ground + dt * 2.0).min(1.0) } else { (self.ground - dt).max(0.0) };
        let was_r = self.vr;
        self.vy += fy / m * dt;
        self.vp += mp / ip * dt;
        self.vr += mr / ir * dt;
        // (the water slows her: a hull going down has all her length to push it aside)
        let drag = if top < 0.0 { 0.5 * SEA * 1.2 * self.len * 2.0 * mid[0] * 0.75 / m * self.vy.abs() } else { 0.0 };
        self.vy *= (-dt * (if top < 0.0 { 0.3 } else { 2.6 } + drag)).exp();
        self.vp *= (-dt * (2.6 + 3.0 * self.ground)).exp();
        self.vr *= (-dt * (1.7 + 4.0 * self.ground)).exp();
        self.y += self.vy * dt;
        self.p = (self.p + self.vp * dt).clamp(-1.0, 1.0);
        self.r = (self.r + self.vr * dt).clamp(-1.3, 1.3);
        // the surface inside swings to the low side a moment after her, and back
        let s = &mut self.slosh;
        s[1] = (s[1] + (-7.0 * s[0] - (self.vr - was_r) * 3.2 - self.ride[6] * 0.5 * dt) * dt) * (-0.9 * dt).exp();
        s[0] = (s[0] + s[1] * dt).clamp(-0.2, 0.2);
        s[3] = (s[3] + (-1.4 * s[2] - self.ride[5] * 0.4 * dt) * dt) * (-0.7 * dt).exp();
        s[2] = (s[2] + s[3] * dt).clamp(-0.06, 0.06);

        let awash = top < 0.12 && self.vol > 0.75 * self.cap || top < 0.0;
        self.state = if self.ground > 0.5 && top < 0.1 { SUNK } else if top < -1.2 || (top < -0.1 && self.vy < -0.03) { SINKING } else if awash || self.vol > 0.15 * self.cap && self.q < 2e-4 && self.holes.iter().any(|h| h.open > 0.02 && h.head + h.over > 0.0) { WALLOWS } else if self.q > 2e-5 || self.vol > 0.02 { FILLING } else { WHOLE };
        self.share = (0.3 + 1.6 * top).clamp(0.3, 1.0) * (1.2 * top.min(0.0)).exp() * (1.0 - self.ground);
        let still = self.vy.abs() < 2e-3 && self.vp.abs() < 5e-4 && self.vr.abs() < 1e-3 && self.q.abs() < 2e-6;
        self.calm = if still { self.calm + dt } else { 0.0 };
    }
    fn settle(&mut self) {
        let mut t = 0.0;
        while t < 240.0 && self.calm < 3.0 { self.step(0.05, t, 0.0, 20.0); t += 0.05; }
        for _ in 0..80 { self.step(0.05, t, 0.0, 1.0); t += 0.05; }
    }
    /// how she stands now, as a matrix (three's) with her own size in it
    fn matrix(&self, dy: f64, p: f64, r: f64) -> [f64; 16] {
        let ((sp, cp), (sr, cr)) = (p.sin_cos(), r.sin_cos());
        let own = [[cp, sp * cr, sp * sr], [-sp, cp * cr, cp * sr], [0.0, -sr, cr]];
        let m = |c: usize, e: usize| self.row[c * 4 + e] as f64;
        let mut o = [0.0; 16];
        for c in 0..3 { for e in 0..3 { o[c * 4 + e] = (0..3).map(|i| m(i, e) / self.size[i] * own[c][i]).sum::<f64>() * self.size[c]; } }
        for e in 0..3 { o[12 + e] = m(3, e); }
        o[13] += dy;
        o[15] = 1.0;
        o
    }
    fn die(&mut self) -> f64 {
        self.dice = self.dice.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.dice >> 8) as f64 / 16777216.0
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Boats {
    all: Vec<Boat>,
    hulls: Vec<Option<Hull>>,
    tide: f64,
    turn: usize,
    near: Vec<u32>,
    /// where each of the near is this moment, the sea's moving and all: a matrix, the share she takes of it, whether the sea stands
    /// in her (POSE)
    poses: Vec<f32>,
    /// those that stand otherwise than last told: her place in the list, her matrix, her waterline (STAND)
    stands: Vec<f32>,
    out: Vec<f32>,
    bytes: Vec<u8>,
    jets: Vec<f32>,
}
/// a pouring hole's tube: corners round it (the last on the first) and rings along it (the first its shut root)
const POUR_ROUND: usize = 13;
const POUR_ON: usize = 9;
const POSE: usize = 18;
const STAND: usize = 21;

impl Boats {
    /// whether she stands otherwise than when last told: then her matrix (16), her waterline in her model's frame (its height at her
    /// middle more than when she is whole, and how it leans along and across her, 3) and how much of the sea's moving she takes
    fn moved(&mut self, k: usize) {
        let tide = self.tide;
        let b = &mut self.all[k];
        if !b.afloat() {
            if b.sent[4] == 0.0 { return; }
            b.sent = [0.0; 5];
            self.stands.push(k as f32);
            self.stands.extend_from_slice(&b.row[..16]);
            self.stands.extend([-100.0, 0.0, 0.0, 0.0]);
            return;
        }
        let dy = b.y + b.v(7) + (1.0 - b.share) * tide;
        let now = [dy, b.p, b.r, b.vol, b.share];
        if (now[0] - b.sent[0]).abs() < 1e-3 && (now[1] - b.sent[1]).abs() < 1e-4 && (now[2] - b.sent[2]).abs() < 3e-4 && (now[4] - b.sent[4]).abs() < 0.01 { return; }
        b.sent = now;
        let ((sp, cp), (sr, cr)) = (b.p.sin_cos(), b.r.sin_cos());
        self.stands.push(k as f32);
        self.stands.extend(b.matrix(dy, b.p, b.r).iter().map(|v| *v as f32));
        // (level where cr (sp x + cp y) - sr z + y0 = 0, x, y and z the model's own)
        let k = 1.0 / (cp * cr).max(0.1) / b.size[1];
        self.stands.extend([(-b.y * k - b.v(7) / b.size[1]) as f32, (-sp * cr * k * b.size[0]) as f32, (sr * k * b.size[2]) as f32, b.share as f32]);
    }
    /// where she is at `now`, with the same sums as src/render/kit/material.ts FLOAT_NORMAL
    fn pose(&mut self, k: usize, now: f64, riding: bool) {
        let b = &self.all[k];
        let v = &b.ride;
        let on = b.afloat();
        let (h, p, r) = if !on { (0.0, 0.0, 0.0) } else if riding {
            let dt = (now - v[3]).clamp(0.0, 0.12);
            (v[0] + v[4] * dt, v[1] + v[5] * dt, v[2] + v[6] * dt)
        } else {
            let ph = b.row[12] as f64 * 0.131 + b.row[14] as f64 * 0.0719;
            (self.tide + (now * 0.83 + ph).sin() * 0.09, (now * 0.47 + ph * 0.6).sin() * 0.008, -(now * 0.61 + ph * 1.7).sin() * 0.035)
        };
        let s = b.share;
        let m = if on { b.matrix(b.y + b.v(7) + (1.0 - s) * self.tide, b.p, b.r) } else { std::array::from_fn(|i| b.row[i] as f64) };
        // (the shader turns the model's own places, then her matrix stands them up)
        let ((sp, cp), (sr, cr)) = ((p * s).sin_cos(), (r * s).sin_cos());
        let own = [[cp, sp * cr, sp * sr], [-sp, cp * cr, cp * sr], [0.0, -sr, cr]];
        for o in own { for e in 0..4 { self.poses.push((0..3).map(|i| m[i * 4 + e] * o[i]).sum::<f64>() as f32); } }
        for e in 0..4 { self.poses.push((m[12 + e] + m[4 + e] * h * s) as f32); }
        self.poses.extend([s as f32, if on && b.flooded() { 1.0 } else { 0.0 }]);
    }
}

#[wasm_bindgen]
impl Boats {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Boats { Boats::default() }
    /// numbers a boat, a hole, most holes in one, numbers a place of the near and a telling of one that moved
    pub fn sizes() -> Vec<u32> { vec![ROW as u32, HOLE as u32, HOLES as u32, POSE as u32, STAND as u32, POUR_ROUND as u32, POUR_ON as u32] }
    /// a kind of hull (HULL), before any boat of it
    pub fn hull(&mut self, kind: usize, data: &[f32]) {
        if kind >= self.hulls.len() { self.hulls.resize(kind + 1, None); }
        self.hulls[kind] = Hull::read(data);
    }
    /// the boats there are and their holes. One already here (by her key) goes on as she is, unless how much water she starts with
    /// was changed; a new one with an open hole is where she would have ended by now (`settled`), or starts from nothing
    pub fn set(&mut self, rows: &[f32], holes: &[f32], settled: bool) {
        let old = std::mem::take(&mut self.all);
        let key = |r: &[f32]| r[17].to_bits();
        let hulls = &self.hulls;
        self.all = rows.chunks_exact(ROW).map(|r| {
            let mut b = Boat::new(r, hulls.get(r[16] as usize).and_then(|h| h.as_ref()).expect("boats: a hull nobody told of"));
            if let Some(o) = old.iter().find(|o| key(&o.row) == key(r) && o.afloat() == b.afloat()) {
                let share = (b.cap / o.cap).min(4.0);
                if o.row[ROW - 4] == r[ROW - 4] { b.vol = (o.vol * share).min(b.cap); }
                (b.y, b.p, b.r, b.slosh, b.state, b.share, b.ground, b.ride, b.lag) = (o.y - o.v(7).mul_add(-1.0, b.v(7)), o.p, o.r, o.slosh, o.state, o.share, o.ground, o.ride, o.lag);
                b.sent = [9.0; 5];
                b.dice = o.dice;
                b.calm = -1.0;
            }
            b
        }).collect();
        for h in holes.chunks_exact(HOLE) {
            let v = |k: usize| h[k] as f64;
            let Some(b) = self.all.get_mut(h[0] as usize) else { continue };
            if b.holes.len() >= HOLES { continue; }
            b.holes.push(Hole { t: v(1).clamp(0.02, 0.98), a: v(2).clamp(0.0, std::f64::consts::PI), r: v(3).max(0.002), long: v(4).max(0.2), open: v(5).clamp(0.0, 1.0), seed: v(6), ..Default::default() });
            let k = b.holes.len() - 1;
            b.place(k);
        }
        if settled { for b in self.all.iter_mut().filter(|b| b.calm >= 0.0 && b.afloat()) { b.settle(); } }
    }
    /// she was put elsewhere (the editor's drag): her matrix as she stands with nothing wrong
    pub fn base(&mut self, boat: usize, m: &[f32]) { if let Some(b) = self.all.get_mut(boat) { b.row[..16].copy_from_slice(&m[..16]); b.sent = [9.0; 5]; } }
    /// how the sea moves one of them: heave, pitch, roll, when, and their rates (the place worker's)
    pub fn ride(&mut self, boat: usize, v: &[f32]) {
        if let Some(b) = self.all.get_mut(boat) { for k in 0..7 { b.ride[k] = v[k] as f64; } }
    }
    /// `dt` s on, for an eye at (x, z), the nearest `most` in full; gives how many of them are near (their places in `near`)
    pub fn step(&mut self, dt: f64, t: f64, x: f64, z: f64, tide: f64, most: usize) -> usize {
        if (tide - self.tide).abs() > 0.02 { self.tide = tide; for b in &mut self.all { b.calm = b.calm.min(0.0); } }
        let dt = dt.clamp(0.0, 0.1);
        let far = |b: &Boat| (b.row[12] as f64 - x).hypot(b.row[14] as f64 - z);
        self.near.clear();
        for _ in 0..most.min(self.all.len()) {
            let mut best = (260.0, usize::MAX);
            for (k, b) in self.all.iter().enumerate() {
                let d = far(b);
                if d < best.0 && !self.near.contains(&(k as u32)) { best = (d, k); }
            }
            if best.1 == usize::MAX { break; }
            self.near.push(best.1 as u32);
        }
        let all = self.all.len();
        for k in 0..all {
            let b = &mut self.all[k];
            if !b.afloat() || b.calm > 4.0 { continue; }
            b.lag = (b.lag + dt).min(4.0);
            // (the clock stands, paused or drawn twice: nothing of her moves, and what comes in a second is not nothing over nothing)
            if b.lag < 1e-5 { continue; }
            if self.near.contains(&(k as u32)) {
                let n = (b.lag / (1.0 / 60.0)).round().clamp(1.0, 8.0);
                let d = b.lag / n;
                for i in 0..n as usize { b.step(d, t - b.lag + d * i as f64, self.tide, 1.0); }
                b.lag = 0.0;
            } else if k == self.turn % all {
                let n = (b.lag / 0.05).ceil().clamp(1.0, 80.0);
                let d = b.lag / n;
                for i in 0..n as usize { b.step(d, t - b.lag + d * i as f64, self.tide, 1.0); }
                b.lag = 0.0;
            }
        }
        self.turn = self.turn.wrapping_add(1);
        self.near.len()
    }
    /// a frame of it in one call (`step`, then every one's `moved` and the near ones' `pose`): how many are near and how many stand
    /// otherwise, as near + 256 x those. `riding`: by what `ride` told, else by the clock's slow swell
    #[allow(clippy::too_many_arguments)]
    pub fn frame(&mut self, dt: f64, t: f64, x: f64, z: f64, tide: f64, most: usize, riding: bool) -> usize {
        let n = self.step(dt, t, x, z, tide, most);
        self.stands.clear();
        for k in 0..self.all.len() { self.moved(k); }
        self.poses.clear();
        for i in 0..n { self.pose(self.near[i] as usize, t, riding); }
        n + 256 * (self.stands.len() / STAND)
    }
    pub fn near_ptr(&self) -> *const u32 { self.near.as_ptr() }
    pub fn poses_ptr(&self) -> *const f32 { self.poses.as_ptr() }
    pub fn stands_ptr(&self) -> *const f32 { self.stands.as_ptr() }
    /// all of them told again (what draws them was made again)
    pub fn again(&mut self) { for b in &mut self.all { b.sent = [9.0; 5]; } }
    /// how she is: her state, the water in her (m3), what more of it comes a second (m3), how full (0..1), how far down she is (m)
    pub fn how(&self, boat: usize) -> Vec<f32> {
        self.all.get(boat).map_or(Vec::new(), |b| vec![b.state as f32, b.vol as f32, b.q as f32, (b.vol / b.cap) as f32, (-b.y - b.v(7)) as f32])
    }
    /// the water in her as a sheet in her model's frame, 25 along by 7 across: x, y, z, how deep it is there and how foamy; then a tube
    /// of water a pouring hole. Nothing where she is dry, or going down, when the sea's own water stands in her
    pub fn sheet(&mut self, boat: usize) -> usize {
        self.out.clear();
        let Some(b) = self.all.get(boat) else { return 0 };
        if !b.afloat() || b.flooded() { return 0; }
        let ((sp, cp), (sr, cr)) = (b.p.sin_cos(), b.r.sin_cos());
        let dry = b.vol < 0.01;
        if dry { self.out.resize(25 * 7 * 5, 0.0); }
        let k = (cr * cp).max(0.2);
        let little = (b.vol / 0.3).min(1.0);
        let high = |x: f64, z: f64| (b.level + (b.slosh[0] * z + b.slosh[2] * x * 0.35) * little - b.y - cr * sp * x + sr * z) / k;
        for i in 0..if dry { 0 } else { 25 } {
            let t = 0.02 + 0.96 * i as f64 / 24.0;
            let (ring, x) = (b.sh.ring(t), (t - 0.5) * b.len);
            let s = ring.s;
            let thick = 0.05f64.min(0.6 * s[0]);
            // (from side to side as far as it is over her inside)
            let wet = |z: f64| high(x, z) - ring.low(z, thick);
            let h = s[0] - thick;
            let (mut lo, mut hi) = (f64::MAX, f64::MIN);
            for j in 0..=24 { let z = h * (j as f64 / 12.0 - 1.0) * 0.999; if wet(z) > 0.0 { lo = lo.min(z); hi = hi.max(z); } }
            let edge = |mut a: f64, mut o: f64| { for _ in 0..6 { let m = (a + o) * 0.5; if wet(m) > 0.0 { a = m } else { o = m } } a };
            if lo > hi { lo = 0.0; hi = 0.0; } else {
                if lo > -h * 0.99 { lo = edge(lo, lo - h / 12.0); }
                if hi < h * 0.99 { hi = edge(hi, hi + h / 12.0); }
            }
            for j in 0..7 {
                let z = lo + (hi - lo) * j as f64 / 6.0;
                let y = high(x, z).min(s[2] - 0.01);
                let foam: f64 = b.holes.iter().filter(|h| h.q > 5e-4).map(|h| {
                    let throw = if h.over > 0.0 { 0.1 } else { 0.25 + 0.3 * (2.0 * G * h.head.max(0.0)).sqrt() };
                    let d = (x - h.at[0]).hypot(z - (h.at[2] - h.out[1] * throw)) / (0.25 + h.r * 1.5);
                    (h.q * 30.0).min(1.0) * (-d * d).exp() * (-h.over * 2.0).exp()
                }).sum();
                // (over an open hole there is no plank under it but the sea: as deep as that looks. Else the bare bed showed through the hole)
                let into: f64 = if wet(z) <= 0.0 { 0.0 } else { b.holes.iter().filter(|h| h.open > 0.02 && h.r > 0.03).map(|h| {
                    let d = ((x - h.at[0]) / (0.45 + h.r * h.long * 1.3)).hypot((z - h.at[2]) / (0.3 + h.r * 1.3));
                    0.9 * (1.0 - d * d).max(0.0).sqrt()
                }).fold(0.0, f64::max) };
                self.out.extend([(x / b.size[0]) as f32, (y / b.size[1]) as f32, (z / b.size[2]) as f32, (wet(z).max(0.0) + into) as f32, foam.min(1.0) as f32]);
            }
        }
        // what pours in: a tube from the hole's torn edge, as high as the sea stands over it, thrown in at the speed of its head and
        // falling to the water in her (or to her floor); shut at its root, so nothing is seen past it. Its corners say how far down
        // it they are (0 to 1, less than 0 by a hair more) and how far round (m)
        let up = [cr * sp, cr * cp, -sr];
        let dot = |v: [f64; 3]| v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
        let mut any = !dry;
        for h in &b.holes {
            // (a hand's breadth a second through it is water that slops there, no stream)
            if h.q < (0.12 * std::f64::consts::PI * h.r * h.r * h.long).max(2e-5) || h.over > h.r * 0.8 { continue; }
            any = true;
            let side = |u: f64, v: f64, into: f64| b.sh.on_side(h, u, v, into);
            // (round her from her +z side's top is down there and up on the other: on that side what poured in stood over the sea, till 25 Dec 2026)
            let down = if h.a > std::f64::consts::FRAC_PI_2 { -1.0 } else { 1.0 };
            let mid = side(0.0, 0.0, 0.5);
            // (what of it is under the sea outside: the head at its middle drives it; one half out poured from a hand over the sea, till 25 Dec 2026)
            let sea = h.sea;
            let speed = 0.9 * (2.0 * G * wet_head(h)).sqrt();
            let half = section(&b.sh.st, h.t);
            let floor = b.level.max(b.y + half[1] + 0.03) - (b.y + dot(mid));
            let w = -(h.out[0] * up[1] + h.out[1] * up[2]) * speed;
            for k in 0..POUR_ON {
                let s = (k.max(1) - 1) as f64 / (POUR_ON - 2) as f64;
                let thin = (1.0 - 0.3 * s * (2.0 - s)) * (1.0 + 0.08 * s * (14.0 * s + h.seed).sin());
                for j in 0..POUR_ROUND {
                    let f = (j as f64 / (POUR_ROUND - 1) as f64 - 0.25) * std::f64::consts::TAU;
                    let r = h.r * ragged(f, h.seed) * 1.03;
                    let (u, v) = (f.cos() * r * h.long, -f.sin() * r);
                    let rise = |p: [f64; 3]| dot([p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]]);
                    let mut p = side(u, v, 0.35);
                    // (no higher than the sea outside; the root shut where the wet part has its middle)
                    let mut low = v;
                    for _ in 0..2 {
                        let over = rise(p) - sea;
                        if over > 0.0 { low += (over + 0.01) * down / h.out[1].abs().max(0.35); p = side(u, low, 0.35); }
                    }
                    if k == 0 { p = side(0.0, ((h.r - sea) * 0.5).max(0.0) * down, 0.1); }
                    // (each strand falls by itself, to the water in her)
                    let t = s * ((w + (w * w + 2.0 * G * (rise(p) - floor).max(0.0)).sqrt()) / G).clamp(0.04, 1.1);
                    let drop = 0.5 * G * t * t;
                    let x = mid[0] + (p[0] - mid[0]) * if k == 0 { 1.0 } else { thin };
                    let y = p[1] - h.out[0] * speed * t - up[1] * drop;
                    let z = (p[2] - h.out[1] * speed * t - up[2] * drop).clamp(-half[0] * 0.9, half[0] * 0.9);
                    self.out.extend([(x - up[0] * drop) / b.size[0], y / b.size[1], z / b.size[2], -(0.02 + s), j as f64 / (POUR_ROUND - 1) as f64 * 5.0 * h.r * (0.5 + 0.5 * h.long)].map(|v| v as f32));
                }
            }
        }
        if !any { self.out.clear(); }
        self.out.len()
    }
    pub fn read(&self) -> *const f32 { self.out.as_ptr() }
    /// her holes' ragged edges, from her outside to her inside, with their splinters, and the boards nailed over the plugged ones:
    /// triangles in her model's frame, how many corners. In `read` all their places, then their normals, then where each lies on the
    /// kit's wood; in `rim_bytes` all their colours (3), then the kit's picture (4)
    pub fn rims(&mut self, boat: usize) -> usize {
        self.out.clear();
        self.bytes.clear();
        let Some(b) = self.all.get(boat) else { return 0 };
        let (mut nor, mut uvs, mut kit) = (Vec::new(), Vec::new(), Vec::new());
        let mut at = |tri: [[f64; 3]; 3], uv: [[f64; 2]; 3], what: f32| {
            let e = |k: usize, i: usize| tri[k][i] - tri[0][i];
            let n = [e(1, 1) * e(2, 2) - e(1, 2) * e(2, 1), e(1, 2) * e(2, 0) - e(1, 0) * e(2, 2), e(1, 0) * e(2, 1) - e(1, 1) * e(2, 0)];
            let l = (n[0] * n[0] + n[1] * n[1] + n[2] * n[2]).sqrt().max(1e-9);
            for k in 0..3 {
                self.out.extend((0..3).map(|i| (tri[k][i] / b.size[i]) as f32));
                nor.extend(n.map(|v| (v / l) as f32));
                let [along, across] = uv[k];
                uvs.extend([across / 2.0, along / 2.0].map(|v| v as f32));
                self.bytes.extend_from_slice(if what > 1.5 { &[14, 12, 10] } else if what > 0.5 { &[255, 236, 200] } else { &[226, 200, 158] });
                kit.extend_from_slice(&[TIMBER, 0, 0, 0]);
            }
        };
        for h in &b.holes {
            let spot = |u: f64, v: f64, into: f64| b.sh.on_side(h, u, v, into);
            if h.open > 0.02 {
                if h.r < 0.02 { continue; }
                let edge = |k: usize| { let f = k as f64 / 48.0 * std::f64::consts::TAU; let r = h.r * ragged(f, h.seed); [f.cos() * r * h.long, f.sin() * r, r * f] };
                for k in 0..48 {
                    let (p, q) = (edge(k), edge((k + 1) % 48));
                    let (o0, o1, i0, i1) = (spot(p[0], p[1], -0.24), spot(q[0], q[1], -0.24), spot(p[0], p[1], 1.0), spot(q[0], q[1], 1.0));
                    let u = |e: [f64; 3], d: f64| [e[0] + d, e[2]];
                    at([o0, i0, o1], [u(p, 0.0), u(p, 0.05), u(q, 0.0)], 0.0);
                    at([o1, i0, i1], [u(q, 0.0), u(p, 0.05), u(q, 0.05)], 0.0);
                    // (and past them, under a deck, the dark: nothing is drawn there to be seen)
                    if b.sh.decked(h.a) { at([i0, spot(0.0, 0.0, 1.0), i1], [[0.0; 2]; 3], 2.0); }
                    // (splinters along the grain, off the ends of the planks)
                    let f = (k as f64 + 0.5) / 48.0 * std::f64::consts::TAU;
                    let wild = ((k as f64 * 12.9898 + h.seed * 78.233).sin() * 43758.5453).fract().abs();
                    if f.cos().abs() > 0.55 && wild > 0.35 {
                        let len = h.r * (0.25 + 0.7 * wild) * -f.cos().signum();
                        let tip = spot(p[0] + len, (p[1] + q[1]) * 0.5, 0.6 + 1.6 * (wild - 0.6));
                        at([o0, o1, tip], [u(p, 0.0), u(q, 0.0), [p[0] + len, p[2]]], 0.0);
                        at([i1, i0, tip], [u(q, 0.05), u(p, 0.05), [p[0] + len, p[2]]], 0.0);
                    }
                }
            } else {
                // boards over it, inside and out, bent to her side: planks a hand or so wide, sawn by eye
                let (w, e) = (h.r * h.long * 1.35 + 0.05, h.r * 1.3 + 0.04);
                let many = (2.0 * e / 0.15).round().clamp(1.0, 7.0) as usize;
                for (into, turn) in [(-0.45, false), (1.45, true)] {
                    for k in 0..many {
                        let odd = |n: f64| (((k as f64 + n) * 12.9898 + h.seed * 78.233 + into * 3.1).sin() * 43758.5453).rem_euclid(1.0);
                        let (v0, v1) = (e * (2.0 * k as f64 / many as f64 - 1.0) + 0.004, e * (2.0 * (k + 1) as f64 / many as f64 - 1.0) - 0.004);
                        let (u0, u1, skew) = (-w * (0.9 + 0.22 * odd(0.0)), w * (0.9 + 0.22 * odd(0.3)), (odd(0.6) - 0.5) * 0.012);
                        let lift = into + (odd(0.8) - 0.5) * 0.3;
                        let c = |i: usize, v: f64, d: f64| {
                            let u = u0 + (u1 - u0) * i as f64 / 6.0;
                            (spot(u, v + skew * (i as f64 / 3.0 - 1.0), d), [u + 1.7 * odd(0.1), v + 0.37 * odd(0.2)])
                        };
                        let base = lift.clamp(0.0, 1.0);
                        for i in 0..6 {
                            let mut quad = |q: [([f64; 3], [f64; 2]); 4]| for t in (if turn { [0, 1, 2, 0, 2, 3] } else { [0, 2, 1, 0, 3, 2] }).chunks_exact(3) { at([q[t[0]].0, q[t[1]].0, q[t[2]].0], [q[t[0]].1, q[t[1]].1, q[t[2]].1], 1.0); };
                            quad([c(i, v0, lift), c(i + 1, v0, lift), c(i + 1, v1, lift), c(i, v1, lift)]);
                            // (its edges and its two ends)
                            quad([c(i, v0, base), c(i + 1, v0, base), c(i + 1, v0, lift), c(i, v0, lift)]);
                            quad([c(i, v1, lift), c(i + 1, v1, lift), c(i + 1, v1, base), c(i, v1, base)]);
                            if i == 0 { quad([c(0, v0, base), c(0, v0, lift), c(0, v1, lift), c(0, v1, base)]); }
                            if i == 5 { quad([c(6, v0, lift), c(6, v0, base), c(6, v1, base), c(6, v1, lift)]); }
                        }
                    }
                }
            }
        }
        let n = self.out.len() / 3;
        self.out.append(&mut nor);
        self.out.append(&mut uvs);
        self.bytes.append(&mut kit);
        n
    }
    pub fn rim_bytes(&self) -> *const u8 { self.bytes.as_ptr() }
    /// what the ship's program cuts out of her side and paints round it, in fours: how many holes, whether her engine is off, her
    /// scale along and across; her scale up, half her width by the engine and how that changes along her, her engine's place;
    /// then three fours a hole: where along her (m), its radius, how many times as long, its seed; half her width there, her keel,
    /// and how each changes along her; her sides' top and its change, the way round her, and metres a radian of that. In a hull that is
    /// not round, its seed less than 0 by 1 more; how high it is, how far to her +z side, and how each changes along her; the way straight
    /// out of her there (up, to her +z side), and how far in it goes
    pub fn cuts(&self, boat: usize) -> Vec<f32> {
        let Some(b) = self.all.get(boat) else { return Vec::new() };
        let slope = |t: f64| { let (p, q) = (section(&b.sh.st, t - 0.02), section(&b.sh.st, t + 0.02)); [0, 1, 2].map(|k| (q[k] - p[k]) / (0.04 * b.len)) };
        let e = 0.88;
        let mut o = vec![0.0, if b.v(3) > 0.5 { 0.0 } else { 1.0 }, b.size[0], b.size[2], b.size[1], section(&b.sh.st, e)[0], slope(e)[0], (e - 0.5) * b.len];
        for h in b.holes.iter().filter(|h| h.open > 0.02) {
            let ring = b.sh.ring(h.t);
            if ring.skin.is_some() {
                let d = b.sh.lean(h.t, h.a);
                // (how far in it cuts, and that much more a metre round her from its middle: through her bulwark and its lining, or her planks alone and not
                // the deck over them. A hole in her bottom went through the wheelhouse's side, 25 Dec 2026)
                let (far, more) = if b.sh.decked(h.a) { (0.04, 0.3) } else { (b.sh.deep(&ring, h.a) + 0.12, 1.0) };
                o.extend([h.at[0], h.r, h.long, -1.0 - h.seed, h.at[1], h.at[2], d[0], d[1], h.out[0], h.out[1], far, more]);
            } else {
                let (s, d) = (ring.s, slope(h.t));
                o.extend([h.at[0], h.r, h.long, h.seed, s[0], s[1], d[0], d[1], s[2], d[2], h.a, ring.around(h.a)]);
            }
            o[0] += 1.0;
        }
        o.iter().map(|v| *v as f32).collect()
    }
    /// which of `boats` (a kind and a matrix each) a place of the world is on, where along her and round her, and how far off her side it
    /// is (m); empty: none is near
    pub fn hit(&self, boats: &[f32], x: f64, y: f64, z: f64) -> Vec<f64> { self.laid(boats, Some([x, y, z])).hit([x, y, z]).map_or(Vec::new(), |h| h.to_vec()) }
    /// where the first of a boat's side is along a ray, between `from` and `to` m, whether the sea is over it or not: a click on her. (The
    /// place where the ray first comes near her is short of her side, and above it where she is looked down on: a hole made there stood a
    /// hand higher than the click, 24 Dec 2026.) Below her waterline she curves away under the sea, and the ray of a click a hand under it
    /// passes beneath her: the plank it comes nearest is the one meant. Empty: no boat is on it
    #[allow(clippy::too_many_arguments)]
    pub fn along(&self, boats: &[f32], ox: f64, oy: f64, oz: f64, dx: f64, dy: f64, dz: f64, from: f64, to: f64) -> Vec<f64> {
        let all = self.laid(boats, None);
        let at = |t: f64| [ox + dx * t, oy + dy * t, oz + dz * t];
        let mut by: Option<[f64; 4]> = None;
        let mut t = from;
        while t < to {
            let near = all.hit(at(t));
            if let Some(h) = near { if h[3] < by.map_or(0.5, |b| b[3]) && h[2].sin() > 0.35 && h[1] > 0.02 && h[1] < 0.98 { by = near; } }
            if let Some(mut h) = near.filter(|h| h[3] <= 0.12) {
                let mut s = t + 0.01;
                while s < t + 0.7 { match all.hit(at(s)) { Some(n) if n[3] <= h[3] => { h = n; t = s; } _ => break } s += 0.01; }
                // (past her end, or over her gunwale)
                if h[3] > 0.035 { t += 0.3; } else { return at(t).to_vec(); }
            }
            t += 0.08;
        }
        by.map_or(Vec::new(), |h| { let k = h[0] as usize * 17; self.spot(boats[k] as usize, &boats[k + 1..k + 17], h[1], h[2])[..3].to_vec() })
    }
    /// a place on the outside of a hull of a kind that stands as `m`, `t` along her and `a` round her, and the way out of her there, in the world
    pub fn spot(&self, kind: usize, m: &[f32], t: f64, a: f64) -> Vec<f64> {
        let Some(h) = self.hulls.get(kind).and_then(|h| h.as_ref()) else { return Vec::new() };
        let size: [f64; 3] = std::array::from_fn(|c| (m[c * 4] as f64).hypot(m[c * 4 + 1] as f64).hypot(m[c * 4 + 2] as f64).max(1e-6));
        let sh = Shape::new(h, size);
        let ring = sh.ring(t);
        let (p, n) = (ring.on(a), ring.out(a));
        let turned = |v: [f64; 3], e: usize| (0..3).map(|c| m[c * 4 + e] as f64 / size[c] * v[c]).sum::<f64>();
        let v = [(t - 0.5) * sh.len, p[0], p[1]];
        (0..3).map(|e| turned(v, e) + m[12 + e] as f64).chain((0..3).map(|e| turned([0.0, n[0], n[1]], e))).collect()
    }
    /// she is struck: a hole of radius `r` (m) at t along her and a round her, `long` times as long. One near another joins it.
    /// Gives her holes as they now are (HOLE numbers each, less whose), for the page to keep
    pub fn strike(&mut self, boat: usize, t: f64, a: f64, r: f64, long: f64) -> Vec<f32> {
        let Some(b) = self.all.get_mut(boat) else { return Vec::new() };
        let seed = (b.die() * 97.0).floor();
        if !(t + a + r + long).is_finite() { return Vec::new(); }
        let mut n = Hole { t: t.clamp(0.02, 0.98), a: a.clamp(0.0, std::f64::consts::PI), r: r.clamp(0.002, 0.5), long: long.max(0.2), open: 1.0, seed, ..Default::default() };
        let mid = section(&b.sh.st, n.t)[0];
        let full = b.holes.len() >= HOLES;
        let mut k = 0;
        while k < b.holes.len() {
            let h = b.holes[k];
            let d = ((h.t - n.t) * b.len / h.long.max(n.long)).hypot((h.a - n.a) * mid);
            let last = full && k + 1 == b.holes.len() && b.holes.len() >= HOLES;
            if d < h.r + n.r + 0.04 || last {
                let (p, q) = (h.r * h.r * h.long * h.open, n.r * n.r * n.long);
                let w = q / (p + q).max(1e-9);
                n.t = h.t + (n.t - h.t) * w;
                n.a = h.a + (n.a - h.a) * w;
                n.long = h.long + (n.long - h.long) * w;
                n.r = ((p + q) / n.long).sqrt().min(0.6);
                n.seed = h.seed;
                b.holes.remove(k);
            } else { k += 1; }
        }
        b.holes.push(n);
        let k = b.holes.len() - 1;
        b.place(k);
        b.calm = 0.0;
        b.holes.iter().flat_map(|h| [h.t, h.a, h.r, h.long, h.open, h.seed].map(|v| v as f32)).collect()
    }
    pub fn jets_ptr(&self) -> *const f32 { self.jets.as_ptr() }
    /// what spouts in through the near boats' holes since last asked: groups of drops for the page's splashes (their twelve numbers:
    /// splash.rs), about (ox, oz)
    pub fn spouts(&mut self, t: f64, ox: f64, oz: f64) -> usize {
        self.jets.clear();
        for (n, &k) in self.near.iter().enumerate() {
            let b = &mut self.all[k as usize];
            if !b.afloat() || t < b.next || self.poses.len() < (n + 1) * POSE { continue; }
            b.next = t + 0.09;
            // (as she was drawn this frame, on the swell)
            let m: [f64; 16] = std::array::from_fn(|i| self.poses[n * POSE + i] as f64);
            for i in 0..b.holes.len() {
                let h = b.holes[i];
                // (over the water in her: under it, it only wells up)
                if h.q < 2e-5 || h.over > h.r * 1.2 { continue; }
                let u = 0.9 * (2.0 * G * wet_head(&h)).sqrt();
                let sea = h.sea;
                let (down, wide) = (((h.r - sea) * 0.5).max(0.0), ((h.r + sea.min(h.r)) * 0.5).max(0.0));
                let l = [h.at[0] / b.size[0], (h.at[1] - down - h.out[0] * 0.06) / b.size[1], (h.at[2] - h.out[1] * 0.06) / b.size[2]];
                let w = |e: usize| (0..3).map(|c| m[c * 4 + e] * l[c]).sum::<f64>() + m[12 + e];
                // (inward, flat along the ground of it)
                let d = [-(m[8] * h.out[1] + m[4] * h.out[0]) / b.size[2], -(m[10] * h.out[1] + m[6] * h.out[0]) / b.size[2]];
                let groups = ((h.q * 220.0).sqrt() * 1.6).clamp(1.0, 4.0) as usize;
                let low = w(1) - (b.up(h.at) - down - b.level.max(b.y + section(&b.sh.st, h.t)[1] + 0.05)).max(0.0);
                for _ in 0..groups {
                    let die = b.die();
                    let lift = (-h.out[0] * u).max(0.0).powi(2) / (2.0 * G) * 0.8 + 0.01;
                    self.jets.extend([w(0) - ox, w(1), w(2) - oz, t, d[0] * u, d[1] * u, lift, (0.004 + 0.02 * h.r).min(0.012), wide * 0.8, low, 7.0 + 0.99, die].map(|v| v as f32));
                }
            }
        }
        self.jets.len()
    }
}

/// the sea's height over the middle of what of a hole is under it (m)
fn wet_head(h: &Hole) -> f64 {
    (h.sea - (h.sea.min(h.r) - h.r) * 0.5).max(0.02)
}
/// boats as they stand, to ask where on one a place is
struct Laid { all: Vec<(usize, Shape, [f64; 9], [f64; 3])> }
/// whether a place is far from a boat `len` long at `o`
fn off_her(len: f64, o: [f64; 3], p: [f64; 3]) -> bool { (p[0] - o[0]).powi(2) + (p[1] - o[1]).powi(2) + (p[2] - o[2]).powi(2) > (0.5 * len + 5.0).powi(2) }
impl Boats {
    /// `near`: only those by that place
    fn laid(&self, boats: &[f32], near: Option<[f64; 3]>) -> Laid {
        Laid { all: boats.chunks_exact(17).enumerate().filter_map(|(i, b)| {
            let h = self.hulls.get(b[0] as usize)?.as_ref()?;
            let m = |k: usize| b[1 + k] as f64;
            let size: [f64; 3] = std::array::from_fn(|c| (0..3).map(|e| m(c * 4 + e).powi(2)).sum::<f64>().sqrt().max(1e-6));
            if near.is_some_and(|p| off_her(h.n[0] * size[0], [m(12), m(13), m(14)], p)) { return None; }
            Some((i, Shape::new(h, size), std::array::from_fn(|k| m(k / 3 * 4 + k % 3) / size[k / 3]), [m(12), m(13), m(14)]))
        }).collect() }
    }
}
impl Laid {
    /// which, along her, round her, how far off
    fn hit(&self, p: [f64; 3]) -> Option<[f64; 4]> {
        let mut best: Option<[f64; 4]> = None;
        for (i, sh, m, o) in &self.all {
            if off_her(sh.len, *o, p) { continue; }
            let d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
            let [t, a, off] = sh.nearest(std::array::from_fn(|c| (0..3).map(|e| d[e] * m[c * 3 + e]).sum()));
            if best.is_none_or(|b| off < b[3]) { best = Some([*i as f64, t, a, off]); }
        }
        best
    }
}
/// how far out a hole's edge is, of its radius, at the angle `f` round it (the ship's program has the same sums:
/// src/render/kit/material.ts)
pub fn ragged(f: f64, s: f64) -> f64 { 1.0 + 0.13 * (3.0 * f + s).sin() + 0.09 * (7.0 * f + 2.0 * s).sin() + 0.06 * (13.0 * f + 5.0 * s).sin() }

#[cfg(test)]
mod tests {
    use super::*;
    /// the 14 m canoe (src/render/kit/models.ts, wasm/accra-sea craft_table.rs)
    fn round() -> Vec<f32> {
        let mut r = vec![14.0, 80.0, 0.0, 120.0, f32::NAN, f32::NAN, f32::NAN, 3500.0, 400.0];
        for i in 0..STATIONS {
            let t = i as f64 / (STATIONS - 1) as f64;
            let half = 1.05 * (std::f64::consts::PI * t.clamp(0.001, 0.999)).sin().powf(0.55).max(0.07);
            let (d, sheer) = (0.95 * (1.0 + 0.55 * (2.0 * t - 1.0).powi(4)), 0.45 * (2.0 * t - 1.0).powi(6));
            let y = |a: f64| sheer + d * (1.0 - a.sin() * 0.95) + 0.05 - d * 0.05;
            r.extend([half as f32, y(std::f64::consts::FRAC_PI_2) as f32, y(0.0) as f32]);
        }
        r
    }
    fn boats() -> Boats { let mut b = Boats::new(); b.hull(0, &round()); b }
    /// one of them over `depth` m of sea
    fn canoe(load: f32, age: f32, engine: f32, depth: f32) -> Vec<f32> {
        let mut r = vec![1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 100.0, -0.28, 50.0, 1.0, 0.0];
        r.extend([1.0, load, age, engine, 0.0, 0.0, depth, 0.28]);
        r
    }
    fn hole(r: f32) -> Vec<f32> { vec![0.0, 0.6, 2.1, r, 1.0, 1.0, 3.0] }
    /// steps her till she is still or `most` s are gone: when, how she is
    fn run(b: &mut Boats, most: f64) -> (f64, Vec<f32>) {
        let mut t = 0.0;
        while t < most { b.step(1.0 / 30.0, t, 100.0, 50.0, 0.0, 1); t += 1.0 / 30.0; if b.all[0].state == SUNK || b.all[0].calm > 3.0 { break; } }
        (t, b.how(0))
    }
    #[test]
    fn whole_she_floats_as_drawn() {
        let mut b = boats();
        b.set(&canoe(400.0, 0.4, 1.0, 4.0), &[], false);
        let (w, c, g) = (b.all[0].wood, b.all[0].cap, b.all[0].gear);
        let (_, h) = run(&mut b, 60.0);
        println!("wood {w:.2} m3, holds {c:.2} m3, gear {:.0} kg {:.0} {:.0}; {h:?} pitch {:.4} roll {:.4}", -g[0] / G, g[1], g[2], b.all[0].p, b.all[0].r);
        assert!(h[0] == 0.0 && h[4].abs() < 0.01 && b.all[0].p.abs() < 0.002 && b.all[0].r.abs() < 0.004);
    }
    #[test]
    fn a_load_puts_her_down() {
        let mut b = boats();
        b.set(&canoe(2500.0, 0.4, 1.0, 4.0), &[], false);
        let (_, h) = run(&mut b, 60.0);
        println!("2.5 t: {h:?}");
        assert!(h[0] == 0.0 && h[4] > 0.05 && h[4] < 0.3);
    }
    #[test]
    fn holes_let_in_what_they_should() {
        for (r, lo, hi) in [(0.05, 4.0, 11.0), (0.2, 50.0, 180.0), (0.005, 0.03, 0.15)] {
            let mut b = boats();
            b.set(&canoe(400.0, 0.4, 1.0, 4.0), &hole(r), false);
            for i in 0..30 { b.step(1.0 / 60.0, i as f64 / 60.0, 100.0, 50.0, 0.0, 1); }
            let q = b.all[0].holes[0].q * 1000.0;
            println!("{:.0} cm across: {q:.2} l/s at {:.2} m", r * 200.0, b.all[0].holes[0].head);
            assert!(q > lo && q < hi);
        }
    }
    #[test]
    fn her_condition_decides() {
        let mut bad = false;
        let name = ["whole", "filling", "wallows", "sinking", "sunk"];
        for (load, age, engine, sinks) in [(0.0, 0.2, 0.0, false), (400.0, 0.4, 1.0, false), (2500.0, 0.4, 1.0, true), (400.0, 1.0, 1.0, false), (1200.0, 1.0, 1.0, false), (2000.0, 1.0, 1.0, true), (1200.0, 0.2, 1.0, false)] {
            let mut b = boats();
            b.set(&canoe(load, age, engine, 6.0), &hole(0.2), false);
            let (t, h) = run(&mut b, 900.0);
            let mut s = boats();
            s.set(&canoe(load, age, engine, 6.0), &hole(0.2), true);
            println!("pitch {:.2} roll {:.2} ground {:.1} v {:.4} level {:.2}", b.all[0].p, b.all[0].r, b.all[0].ground, b.all[0].vy, b.all[0].level);
            println!("load {load} kg, age {age}, engine {engine}: {} after {t:.0} s, {:.2} m down, {:.1} m3; settled {} {:.2} m", name[h[0] as usize], h[4], h[1], name[s.all[0].state as usize], s.how(0)[4]);
            bad |= (h[0] as u8 == SUNK) != sinks || s.all[0].state != h[0] as u8;
        }
        assert!(!bad);
    }
    #[test]
    fn a_bucket_beats_a_small_hole() {
        let mut r = canoe(400.0, 0.4, 1.0, 4.0);
        r[ROW - 3] = 1.0;
        let mut b = boats();
        b.set(&r, &hole(0.05), false);
        let (_, h) = run(&mut b, 300.0);
        println!("baled: {h:?}");
        assert!(h[1] < 0.1);
    }
    #[test]
    fn boarded_up_she_can_be_baled() {
        let mut b = boats();
        let mut r = canoe(400.0, 0.4, 1.0, 4.0);
        let mut h = hole(0.2);
        b.set(&r, &h, false);
        for i in 0..900 { b.step(1.0 / 30.0, i as f64 / 30.0, 100.0, 50.0, 0.0, 1); }
        let full = b.how(0);
        h[5] = 0.0;
        b.set(&r, &h, false);
        for i in 0..300 { b.step(1.0 / 30.0, i as f64 / 30.0, 100.0, 50.0, 0.0, 1); }
        let shut = b.how(0);
        r[ROW - 3] = 1.0;
        b.set(&r, &h, false);
        for i in 0..3000 { b.step(1.0 / 30.0, i as f64 / 30.0, 100.0, 50.0, 0.0, 1); }
        let baled = b.how(0);
        println!("filled {full:?}, boarded {shut:?}, baled 100 s {baled:?}");
        assert!(full[1] > 1.0 && (shut[1] - full[1]).abs() < 0.3 && shut[0] as u8 == FILLING);
        assert!(baled[1] < shut[1] - 0.9);
    }
    #[test]
    fn what_pours_in_falls_to_the_water_in_her() {
        let mut b = boats();
        b.set(&canoe(400.0, 0.2, 1.0, 2.0), &[0.0, 0.5, 0.75, 0.2, 1.6, 1.0, 3.0], false);
        for i in 0..200 { b.frame(0.05, i as f64 * 0.05, 100.0, 50.0, 0.0, 4, false); }
        let n = b.sheet(0);
        assert_eq!(n, (25 * 7 + POUR_ROUND * POUR_ON) * 5, "the sheet and one tube");
        let tube: Vec<&[f32]> = b.out[25 * 7 * 5..].chunks_exact(5).collect();
        let ring = |k: usize| { let r = &tube[k * POUR_ROUND..(k + 1) * POUR_ROUND]; [0, 1, 2].map(|c| r.iter().map(|p| p[c]).sum::<f32>() / POUR_ROUND as f32) };
        let (from, to) = (ring(1), ring(POUR_ON - 1));
        assert!(to[1] < from[1] - 0.05, "it falls: {from:?} {to:?}");
        assert!(to[2].abs() < from[2].abs(), "it comes inward: {from:?} {to:?}");
        assert!(tube.iter().all(|p| p[3] < -0.01 && p.iter().all(|v| v.is_finite())));
        // (dry on land: nothing)
        let mut row = canoe(400.0, 0.2, 1.0, 2.0);
        let end = row.len();
        row[end - 2] = -1.0;
        b.set(&row, &[0.0, 0.5, 0.75, 0.2, 1.6, 1.0, 3.0], false);
        assert_eq!(b.sheet(0), 0);
    }
    /// the same hole on either side pours the same, and none of it from over the sea outside (it wells up a hand as it comes in, square to her side)
    #[test]
    fn both_sides_pour_alike() {
        let tops = [0.7f32, std::f32::consts::PI - 0.7].map(|a| {
            let mut b = boats();
            b.set(&canoe(400.0, 0.4, 1.0, 4.0), &[0.0, 0.5, a, 0.3, 1.0, 1.0, 3.0], false);
            for i in 0..5 { b.frame(0.02, i as f64 * 0.02, 100.0, 50.0, 0.0, 4, false); }
            b.sheet(0);
            let h = &b.all[0].holes[0];
            assert!(h.over <= h.r * 0.8 && h.head < h.r, "half out of the water: {} {}", h.head, h.over);
            let sea = -b.all[0].y;
            b.out[25 * 7 * 5..].chunks_exact(5).map(|p| p[1] as f64 - sea).fold(f64::MIN, f64::max)
        });
        println!("over the sea by {tops:?}");
        assert!((tops[0] - tops[1]).abs() < 0.03 && tops[1] < 0.08);
    }
    #[test]
    fn a_clock_that_stands_leaves_her_be() {
        let mut b = boats();
        b.set(&canoe(400.0, 0.4, 1.0, 4.0), &hole(0.2), false);
        b.frame(0.0, 1.0, 0.0, 0.0, 0.0, 6, true);
        assert!(b.how(0).iter().all(|v| v.is_finite()), "{:?}", b.how(0));
        for i in 0..60 { b.frame(1.0 / 60.0, 1.0 + i as f64 / 60.0, 0.0, 0.0, 0.0, 6, true); }
        let was = b.how(0);
        for _ in 0..30 { b.frame(0.0, 2.0, 0.0, 0.0, 0.0, 6, true); }
        assert!(was[1] > 0.02 && b.how(0) == was, "{was:?} {:?}", b.how(0));
    }
    #[test]
    fn near_holes_join() {
        let mut b = boats();
        b.set(&canoe(400.0, 0.4, 1.0, 4.0), &hole(0.1), false);
        assert_eq!(b.strike(0, 0.61, 2.15, 0.1, 1.0).len(), 6);
        assert_eq!(b.strike(0, 0.3, 1.0, 0.1, 1.0).len(), 12);
        for k in 0..12 { b.strike(0, 0.05 + 0.07 * k as f64, 0.6, 0.02, 1.0); }
        assert!(b.all[0].holes.len() <= HOLES);
        assert_eq!(b.frame(1.0 / 60.0, 0.0, 100.0, 50.0, 0.0, 1, false), 257);
        let m = b.stands[1..17].to_vec();
        let (x, y, z) = (m[12] as f64 + 1.4, m[13] as f64 + 0.5, m[14] as f64 - 0.9);
        let mut one = vec![0.0];
        one.extend(m);
        let side = b.hit(&one, x, y, z)[1..].to_vec();
        println!("{side:?}, rims {}, cuts {}", b.rims(0), b.cuts(0).len());
        assert!((side[0] - 0.6).abs() < 0.01 && side[2] < 0.2);
    }
}
