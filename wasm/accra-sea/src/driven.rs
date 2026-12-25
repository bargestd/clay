//! The boats the player has to do with (the game's own: wasm/accra-phys boat.rs, craft_ride.rs), among those that go by a table (run.rs): the
//! wakes, the spray and the sea that is kept out of a hull are the same for both, and ask only where a boat was at a moment. A run knows that
//! for ever; here it is kept as she makes it, a row every tenth of a second for as long as a wake lasts. And from the physics' last two
//! snapshots what the page draws: her matrix, that of what turns when she is steered, the paddle's, the water at her side (src/render/water/
//! driven.ts). One call a boat a frame; nothing is allocated after a boat's first.
//!
//! Her own axes are x ahead, y up, z right; her drawn model lies the other way round, its bow at -x (craft_table.rs `model`).
use crate::craft_table::{self as table, By, Kind};
use crate::run::{At, Runs, LASTS, LONGEST, TILE};

/// how many of them there are at once: more than that are the game's without a wake
pub const SLOTS: usize = 6;
/// what is told of a boat: the physics' record of her twice, the snapshot before and the last (src/game/shared.ts VEH_REC, V)
pub const REC: usize = 32;
/// what is given back a boat: her matrix, the steered part's, the paddle's (16 each), her waterline (m over her floor line), the water at her side
/// as the floating program has it (4: kit/material.ts aWave), which level of detail she is drawn at, whether the paddle is held; the paddle's own
/// waterline and the water at it (1 and 4)
pub const OUT: usize = 48 + 1 + 4 + 2 + 5;
/// a row of the way she came by every so often (s), and how many
const ROW: f64 = 0.1;
const ROWS: usize = (LASTS / ROW) as usize + 4;
/// she is somewhere else than she was: the way she came by is another (m)
const JUMP: f64 = 25.0;

// (the record: wasm/accra-phys layout.rs)
const FLAGS: usize = 8;
const STEER: usize = 9;
const ENGINE: usize = 10;
const BENDS: usize = 11;
const SKIN: usize = 13;
const SLAM: usize = 14;
const LEVEL: usize = 19;
const ALONG: usize = 24;
const PADDLE: usize = 25;
const PADDLE_Z: usize = 30;
const ACROSS: usize = 31;
const SCREW: u32 = 128;
const HELD: u32 = 256;

pub struct Kept {
    pub kind: u32,
    pub k: &'static Kind,
    rows: Vec<At>,
    /// where the newest row is, and its time
    head: usize,
    last: f64,
    now: At,
    t: f64,
    /// the way she lies (x, z), which is not always the way she goes
    pub lies: [f64; 2],
    pub place: [f32; 16],
    /// her engine's push (-1 .. 1), and none with its screw out of the water
    pub engine: f64,
    /// the water's height along her (a + b x + c x2, x from her middle to her stern, the world's metres), and how hard she comes down on it (m/s)
    pub level: [f64; 3],
    pub comes: f64,
    near: u8,
}

type V3 = [f64; 3];
fn add(a: V3, b: V3, s: f64) -> V3 { std::array::from_fn(|k| a[k] + b[k] * s) }
fn dot(a: V3, b: V3) -> f64 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn cross(a: V3, b: V3) -> V3 { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn unit(a: V3) -> V3 { let l = dot(a, a).sqrt().max(1e-9); a.map(|v| v / l) }
/// a turn's three axes
fn axes(q: [f64; 4]) -> [V3; 3] {
    let [x, y, z, w] = q;
    [[1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y)], [2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)],
        [2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y)]]
}
fn matrix(a: [V3; 3], at: V3) -> [f32; 16] {
    let c = |v: V3, w: f64| [v[0] as f32, v[1] as f32, v[2] as f32, w as f32];
    let (x, y, z, o) = (c(a[0], 0.0), c(a[1], 0.0), c(a[2], 0.0), c(at, 1.0));
    std::array::from_fn(|k| [x, y, z, o][k >> 2][k & 3])
}
/// a number as the floating program reads it (buoy.rs `packed`), with no rate
fn step(v: f64, of: f64) -> f32 { ((v / of).round().clamp(-2047.0, 2047.0) * 4096.0) as f32 }

impl Kept {
    pub fn new(kind: u32) -> Option<Kept> {
        let k = table::kind(kind)?;
        Some(Kept { kind, k, rows: vec![At::default(); ROWS], head: 0, last: 0.0, now: At::default(), t: f64::NEG_INFINITY, lies: [1.0, 0.0], place: [0.0; 16], engine: 0.0, level: [0.0; 3], comes: 0.0, near: 0 })
    }
    /// where she was at `t` (the boats' clock); a little ahead of now: on the way she goes
    pub fn at(&self, t: f64) -> At {
        if t >= self.t { let d = (t - self.t).min(0.2) * self.now.speed; return At { x: self.now.x + self.now.ex * d, z: self.now.z + self.now.ez * d, ..self.now }; }
        let row = |back: usize| &self.rows[(self.head + ROWS - back) % ROWS];
        if t >= self.last { return At::mix(row(0), &self.now, (t - self.last) / (self.t - self.last).max(1e-6)); }
        let u = (self.last - t) / ROW;
        let i = u as usize;
        if i + 1 >= ROWS { return *row(ROWS - 1); }
        At::mix(row(i), row(i + 1), u - i as f64)
    }
    /// she is as the physics has her: `p` its record of her in the snapshot before (None: she was not in it), `c` in the last, `f` how far from the
    /// one to the other the frame is, `gap` between them (s), `from` where each counts its places from (east, north); `t` the boats' clock.
    /// How long her wake is followed back (s)
    #[allow(clippy::too_many_arguments)]
    pub fn drive(&mut self, p: Option<&[f32]>, c: &[f32], f: f64, gap: f64, from: [[f64; 2]; 2], t: f64, eye: V3, times: f64, lasted: f64, out: &mut [f32]) -> f64 {
        let f = if p.is_some() { f } else { 1.0 };
        let p = p.unwrap_or(c);
        let at = |r: &[f32], o: [f64; 2]| [r[0] as f64 + o[0], r[1] as f64, r[2] as f64 - o[1]];
        let (was, is) = (at(p, from[0]), at(c, from[1]));
        let mix = |k: usize| p[k] as f64 + (c[k] - p[k]) as f64 * f;
        let place = add(was, add(is, was, -1.0), f);
        let same = if (3..7).map(|k| p[k] * c[k]).sum::<f32>() < 0.0 { -1.0 } else { 1.0 };
        let q: [f64; 4] = std::array::from_fn(|k| p[3 + k] as f64 * same + (c[3 + k] as f64 - p[3 + k] as f64 * same) * f);
        let l = q.iter().map(|v| v * v).sum::<f64>().sqrt().max(1e-9);
        let [x, y, z] = axes(q.map(|v| v / l));
        self.place = matrix([x.map(|v| -v), y, z.map(|v| -v)], place);
        // ---- the way she goes
        let flat = |r: &[f32]| { let a = axes([r[3] as f64, r[4] as f64, r[5] as f64, r[6] as f64])[0]; let l = a[0].hypot(a[2]).max(1e-6); [a[0] / l, a[2] / l] };
        let (h0, h1) = (flat(p), flat(c));
        let l = x[0].hypot(x[2]).max(1e-6);
        self.lies = [x[0] / l, x[2] / l];
        let v = if gap > 1e-4 { [(is[0] - was[0]) / gap, (is[2] - was[2]) / gap] } else { [self.now.ex * self.now.speed, self.now.ez * self.now.speed] };
        let fast = v[0].hypot(v[1]);
        let turns = if gap > 1e-4 { (h0[0] * h1[1] - h0[1] * h1[0]).atan2(h0[0] * h1[0] + h0[1] * h1[1]) / gap } else { self.now.bend * fast.max(2.0) };
        // (standing still she has no way: the one she lies)
        let g = ((fast - 0.4) / 1.0).clamp(0.0, 1.0);
        let e = [self.lies[0] * (1.0 - g) + v[0] / fast.max(1e-6) * g, self.lies[1] * (1.0 - g) + v[1] / fast.max(1e-6) * g];
        let l = e[0].hypot(e[1]);
        let e = if l > 1e-3 { [e[0] / l, e[1] / l] } else { self.lies };
        // (in the air, or on the sand, she does nothing to the water)
        let line = [mix(LEVEL), mix(ALONG), mix(ACROSS), mix(BENDS)];
        let wet = if line[0] < -5.0 { 0.0 } else { (mix(SKIN) / 0.06).clamp(0.0, 1.0) };
        let jumped = !(t - self.t < 1.0 && t >= self.t - 1e-6) || (place[0] - self.now.x).hypot(place[2] - self.now.z) > JUMP;
        let bend = turns / fast.max(2.0);
        let ease = if jumped { 1.0 } else { ((t - self.t) * 9.0).clamp(0.0, 1.0) };
        let now = At { x: place[0], z: place[2], ex: e[0], ez: e[1], speed: fast * wet, bend: self.now.bend + (bend - self.now.bend) * ease };
        if jumped {
            self.rows.fill(At { speed: 0.0, ..now });
            (self.last, self.t) = (t, t);
        } else {
            while t >= self.last + ROW {
                let when = self.last + ROW;
                let row = At::mix(&self.now, &now, if t > self.t { ((when - self.t) / (t - self.t)).clamp(0.0, 1.0) } else { 1.0 });
                self.head = (self.head + 1) % ROWS;
                self.rows[self.head] = row;
                self.last = when;
            }
        }
        let dt = if jumped { 0.0 } else { t - self.t };
        (self.now, self.t) = (now, t);
        // ---- how far back: no more of her way than a wake's tile holds, and that growing no faster than the clock
        let (mut far, mut box_, mut a) = (0.0, [now.x, now.z, now.x, now.z], now);
        let mut all = LASTS;
        for i in 0..ROWS - 2 {
            let b = &self.rows[(self.head + ROWS - i) % ROWS];
            far += (a.x - b.x).hypot(a.z - b.z);
            box_ = [box_[0].min(b.x), box_[1].min(b.z), box_[2].max(b.x), box_[3].max(b.z)];
            if far > LONGEST || (box_[2] - box_[0]).max(box_[3] - box_[1]) > TILE - 36.0 { all = (t - self.last + i as f64 * ROW).clamp(2.0, LASTS); break; }
            a = *b;
        }
        let lasts = if jumped { all.min(3.0) } else { all.min(lasted + dt) };
        // ---- what she throws up
        let flags = c[FLAGS] as u32;
        self.engine = if flags & SCREW != 0 { mix(ENGINE) } else { 0.0 };
        self.level = [place[1] + y[1] * line[0], -x[1] + y[1] * line[1], y[1] * line[3]];
        // (the blow is in g, two for a slap and seventeen for a jet ski off a breaker's top: no more than so much is thrown up, or it stood six metres high)
        // (and a slap of a wave's side is nothing much: at speed there is one every second, and each threw a puff of its own)
        self.comes = 2.4 * (1.0 - (-0.15 * (mix(SLAM) - 1.4).max(0.0)).exp());
        // ---- what is drawn: what is steered about its pivot (the bars and the outboard about what is upright, the wheel about what lies along her)
        out[..16].copy_from_slice(&self.place);
        let world = |v: P| add(add(add(place, x, v[0]), y, v[1]), z, v[2]);
        if let Some(d) = &self.k.drive {
            // (what steers to her right: the bars turn that way, a tiller the other way, a wheel's top to the right)
            let (s, co) = mix(STEER).sin_cos();
            let o = world(d.pivot.map(|v| v as f64));
            let turned = match d.by {
                By::Bars => [add(x.map(|v| v * co), z, s), y, add(z.map(|v| v * co), x, -s)],
                By::Tiller => [add(x.map(|v| v * co), z, -s), y, add(z.map(|v| v * co), x, s)],
                By::Wheel => [x, add(y.map(|v| v * co), z, s), add(z.map(|v| v * co), y, -s)],
            };
            let v = d.pivot.map(|v| v as f64);
            let o = add(add(add(o, turned[0], -v[0]), turned[1], -v[1]), turned[2], -v[2]);
            out[16..32].copy_from_slice(&matrix([turned[0].map(|v| -v), turned[1], turned[2].map(|v| -v)], o));
        } else { out[16..32].copy_from_slice(&self.place); }
        let held = flags & HELD != 0;
        if held {
            // (her paddle's model lies along x, its grip's end at -0.63, its blade's face along y: craft.rs `paddle`; that face looks ahead)
            let (dx, dz) = (mix(PADDLE + 3), mix(PADDLE_Z));
            let w = [dx, -(1.0 - dx * dx - dz * dz).max(0.0).sqrt(), dz];
            let way = unit(add(add(x.map(|v| v * w[0]), y, w[1]), z, w[2]));
            let face = unit(add(x, way, -dot(x, way)));
            let top = world([mix(PADDLE), mix(PADDLE + 1), mix(PADDLE + 2)]);
            let (wide, mid) = (cross(way, face), add(top, way, 0.63));
            out[32..48].copy_from_slice(&matrix([way, face, wide], mid));
            // (the water she lies in, seen from the paddle: how far its middle is over it, how that grows along it and across; it dips, and all of
            // it would be under by her own line)
            let at = add(mid, place, -1.0);
            let on = -dot(at, x);
            let over = dot(at, y) - line[0] - line[1] * on + line[2] * dot(at, z) - line[3] * on * on;
            let grows = |a: P| dot(a, y) + (line[1] + 2.0 * line[3] * on) * dot(a, x) + line[2] * dot(a, z);
            out[55] = -over as f32;
            out[56..60].copy_from_slice(&[0.0, step(-grows(way), 0.0005), step(-grows(wide), 0.0005), 0.0]);
        }
        out[48] = line[0] as f32;
        out[49..53].copy_from_slice(&[0.0, step(line[1], 0.0005), step(line[2], 0.0005), step(line[3], 0.00025)]);
        // ---- and how finely: nearer by a twelfth to go back to a finer one
        let d = add(place, eye, -1.0);
        let d = dot(d, d).sqrt();
        let to = crate::craft::far_own(self.kind, times);
        let mut level = 0;
        for (i, r) in to.iter().enumerate() { if times > 0.0 && d > *r * if self.near as usize > i { 0.92 } else { 1.0 } { level = i as u8 + 1; } }
        self.near = level;
        out[53] = level as f32;
        out[54] = held as u32 as f32;
        lasts
    }
}
type P = V3;

/// all of them, on the page: `rec` the two records of whichever is told next, `out` what is drawn of each
pub struct Driven { pub rec: [f32; REC * 2], pub out: [f32; SLOTS * OUT] }
impl Default for Driven { fn default() -> Self { Driven { rec: [0.0; REC * 2], out: [0.0; SLOTS * OUT] } } }

impl Runs {
    /// room for the player's boats behind the drawn ones, once and for good; nobody in it yet
    fn moor(&mut self) {
        if self.list.len() > self.own[0] { return; }
        for _ in 0..SLOTS {
            self.boats.push((self.list.len(), 0.0));
            self.list.push(crate::run::Run::keeps());
        }
        self.place.resize(self.boats.len() * 16, 0.0);
    }
    /// which of all the boats is the player's `i`th
    pub fn nth(&self, i: usize) -> usize { self.own[1] + i }
    /// the player's `i`th boat is one of kind `kind` from now on (none: nobody's). Whether she can be
    pub fn takes(&mut self, i: usize, kind: Option<u32>) -> bool {
        self.moor();
        if i >= SLOTS { return false; }
        let k = kind.and_then(Kept::new);
        let r = &mut self.list[self.own[0] + i];
        let ok = k.is_some();
        // (a wake as strong as the drawn canoes'; the heavy hull of the fishing boat makes more of one, the dugout hardly any)
        (r.craft, r.half, r.wake, r.lasts) = match &k {
            Some(k) => ((k.kind == table::JET) as usize, k.k.long as f64 * 0.5, match k.kind { table::JET => 1.15, table::CANOE_SMALL => 0.5, table::FISHING_BOAT => 1.4, _ => 1.1 }, 3.0),
            None => (0, 1.0, 0.0, 3.0),
        };
        r.kept = Some(Box::new(k.unwrap_or_else(|| Kept::new(table::JET).unwrap())));
        ok
    }
    /// he is as his record has it
    #[allow(clippy::too_many_arguments)]
    pub fn driven(&mut self, d: &mut Driven, i: usize, before: bool, f: f64, gap: f64, from: [[f64; 2]; 2], t: f64, eye: V3, times: f64) {
        let Some(r) = self.list.get_mut(self.own[0] + i) else { return };
        let Some(k) = &mut r.kept else { return };
        let (p, c) = d.rec.split_at(REC);
        r.lasts = k.drive(before.then_some(p), c, f, gap, from, t, eye, times, r.lasts, &mut d.out[i * OUT..(i + 1) * OUT]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn record(x: f32, z: f32, yaw: f32, steer: f32) -> [f32; REC] {
        let mut r = [0.0; REC];
        (r[0], r[2], r[4], r[6], r[STEER], r[ENGINE], r[SKIN], r[LEVEL], r[FLAGS]) = (x, z, (yaw * 0.5).sin(), (yaw * 0.5).cos(), steer, 1.0, 1.0, 0.3, (SCREW | HELD) as f32);
        (r[PADDLE + 1], r[PADDLE + 2]) = (1.0, 0.5);
        r
    }
    /// the way she came by is where she was, whatever the frames were; a wake follows her and no other boat's place is changed by it
    #[test]
    fn driven_way() {
        let mut runs = Runs::default();
        let mut d = Driven::default();
        assert!(runs.takes(0, Some(table::JET)) && !runs.takes(1, None));
        // (round a circle of 40 m at 12 m/s, the world's origin moved on the way)
        let where_ = |t: f64| { let a = t * 0.3; ([40.0 * a.cos(), 40.0 * a.sin()], a) };
        let mut t = 0.0;
        for i in 0..2400 {
            t += if i % 7 == 0 { 0.031 } else { 0.011 };
            let o = if i > 600 { 256.0 } else { 0.0 };
            let rec = |t: f64| { let (p, a) = where_(t); record((p[0] - o) as f32, p[1] as f32, (-a - std::f64::consts::FRAC_PI_2) as f32, 0.2) };
            d.rec[..REC].copy_from_slice(&rec(t - 0.004));
            d.rec[REC..].copy_from_slice(&rec(t + 0.004));
            runs.driven(&mut d, 0, true, 0.5, 0.008, [[o, 0.0]; 2], t, [0.0; 3], 1.0);
        }
        let k = runs.nth(0);
        for s in [0.0, 0.05, 0.33, 1.0, 4.0, 9.0] {
            let (a, (p, w)) = (runs.boat(k, t - s), where_(t - s));
            assert!((a.x - p[0]).hypot(a.z - p[1]) < 0.06, "{s}: {a:?} {p:?}");
            assert!((a.speed - 12.0).abs() < 0.1 && (a.ex + w.sin()).abs() < 0.03 && (a.bend - 1.0 / 40.0).abs() < 1e-3, "{a:?}");
        }
        // (200 m of it and no more; a tile)
        assert!((runs.list[0].lasts - 200.0 / 12.0).abs() < 0.3, "{}", runs.list[0].lasts);
        assert_eq!(runs.frame(t, 0.0, 0.0, 900.0, 4), 1);
        let o = &d.out[..OUT];
        // (her bow is at -x of her model; she lies the way she goes; her waterline 30 cm up)
        let (_, a) = where_(t);
        assert!((o[0] as f64 - a.sin()).abs() < 1e-3 && (o[2] as f64 + a.cos()).abs() < 1e-3 && (o[48] - 0.3).abs() < 1e-6);
        // the drawn runs told again: she goes on as she was
        runs.set(&[1.0, 2.0, 0.0, 6.0, 2.0, 1.0, 16.0, 0.0, 0.0, 200.0, 30.0]);
        assert_eq!((runs.own, runs.nth(0)), ([1, 2], 2));
        assert!((runs.boat(2, t).x - where_(t).0[0]).abs() < 0.06);
        runs.takes(0, None);
        assert_eq!(runs.frame(t, 0.0, 0.0, 900.0, 4), 2);
    }
    /// the paddle is under water where it is under the water she lies in, however she lies
    #[test]
    fn paddle_dips() {
        for turn in [0.0f32, 0.7, 2.5] {
            let (mut runs, mut d) = (Runs::default(), Driven::default());
            runs.takes(0, Some(table::CANOE_SMALL));
            let mut r = record(3.0, -2.0, turn, 0.0);
            (r[ALONG], r[ACROSS], r[BENDS]) = (0.06, -0.11, 0.004);
            (r[PADDLE], r[PADDLE + 1], r[PADDLE + 2], r[PADDLE + 3], r[PADDLE_Z]) = (-1.2, 1.1, 0.5, 0.35, 0.25);
            d.rec[REC..].copy_from_slice(&r);
            runs.driven(&mut d, 0, false, 1.0, 0.0, [[0.0; 2]; 2], 0.0, [0.0; 3], 1.0);
            let o = d.out.map(|v| v as f64);
            for q in [[-0.63, 0.0, 0.0], [0.17, 0.0, 0.05], [0.7, 0.01, 0.0], [0.58, 0.0, -0.12]] {
                // (where that is in her own model, and how far over her water there: as kit/material.ts has it)
                let w = [0, 1, 2].map(|e| o[32 + e] * q[0] + o[36 + e] * q[1] + o[40 + e] * q[2] + o[44 + e] - o[12 + e]);
                let p = [0, 4, 8].map(|c| w[0] * o[c] + w[1] * o[c + 1] + w[2] * o[c + 2]);
                let hers = p[1] - o[48] - 0.06 * p[0] + 0.11 * p[2] - 0.004 * p[0] * p[0];
                let its = q[1] - o[55] - o[57] / 4096.0 * 0.0005 * q[0] - o[58] / 4096.0 * 0.0005 * q[2];
                assert!((hers - its).abs() < 0.012, "{turn} {q:?}: {hers} {its}");
            }
        }
    }
    /// the bars turn the way she is steered, a tiller the other, and both about their own axis
    #[test]
    fn steered() {
        for (kind, steer) in [(table::JET, 0.4f32), (table::CANOE, 0.4), (table::FISHING_BOAT, 1.0)] {
            let mut runs = Runs::default();
            let mut d = Driven::default();
            runs.takes(0, Some(kind));
            d.rec[REC..].copy_from_slice(&record(0.0, 0.0, 0.0, steer));
            runs.driven(&mut d, 0, false, 1.0, 0.0, [[0.0; 2]; 2], 0.0, [0.0; 3], 1.0);
            let drive = table::kind(kind).unwrap().drive.unwrap();
            let to = |p: table::P| { let (m, p) = (&d.out[16..32], table::model(p)); [0, 1, 2].map(|e| m[e] * p[0] + m[4 + e] * p[1] + m[8 + e] * p[2] + m[12 + e]) };
            let v = drive.pivot;
            let o = to(v);
            assert!((0..3).all(|k| (o[k] - v[k]).abs() < 1e-5), "{o:?} {v:?}");
            // (a hand's breadth ahead of it, above it: to the right is +z here, facing east)
            let (ahead, over) = (to([v[0] + 0.3, v[1], v[2]]), to([v[0], v[1] + 0.3, v[2]]));
            match drive.by {
                By::Bars => assert!(ahead[2] - v[2] > 0.1),
                By::Tiller => assert!(ahead[2] - v[2] < -0.1),
                By::Wheel => assert!(over[2] - v[2] > 0.1),
            }
        }
    }
}
