//! Which vehicles a picture needs, when the picture is made later than the list (Quality.lifeCull; src/npc/life.ts).
//!
//! The list of vehicles is written here, in the worker, twenty times a second, and drawn from until the next one has
//! come: by then the camera has turned and gone on. So none is left out of it. Every vehicle within range has its record,
//! and within its group the records stand in the order in which the camera could come to see them: a vehicle's class is
//! the first of BINS (a turn of so many degrees together with a move of so many metres) after which some of it might be
//! in the picture. The page knows every frame how far the camera has turned and moved since the list was made, takes the
//! first bin that holds that, and draws so many from the front of each group: one number a group, and no loop over
//! vehicles on the main thread. Past the last bin it draws the group whole. So nothing in the picture is ever missing or
//! late, however quick the turn or however long the worker takes; a quick turn only draws more.
//!
//! What is asked of a vehicle is asked of a ball round it (half its way since the last snapshot on top: it is drawn on
//! its way between the two), and of its flattened shadow, of two balls and what lies between them: one round its place on
//! the ground, one where its roof's shadow falls. "Outside" is proved for every turn and move of a bin at once:
//! - by a side of the picture: the ball lies further out than the side's plane can swing;
//! - or by the view's round cone, for what is behind the camera, which the sides alone say too little about.
//!
//! What stands behind solid walls (walls.rs) is in none of the bins either, though it is where the camera looks. That holds
//! whichever way the camera turns, but only this near to where it was: the page draws all of a bin and what is behind walls
//! in it once the camera has gone further than `C_WALL`, or its near plane reaches further than `C_NEAR`.
//!
//! Until `set_view` is called with a mode nothing here runs, and the snapshot is what it was.

use crate::util::turn;
use crate::walls::Walls;
use crate::{Cam, N_MODEL, N_ROLE};

/// the turns (degrees), and what a class can be: in one of the bins, in one of them but behind walls, or in none
pub const BINS: usize = 5;
pub const HID: usize = BINS;
pub const OUT: usize = BINS + 1;
pub const NC: usize = BINS + 2;
const TURNS: [f32; BINS] = [1.0, 4.0, 10.0, 22.0, 45.0];
/// how far the camera may have moved (m): a little, what it moves in the time a list is in use (at its speed when the list
/// was asked for), and what a camera that circles something four and a half metres off moves as it turns
const MOVE: f32 = 0.15;
const LATE: f32 = 0.2;
const ORBIT: f32 = 4.5;
/// what the camera may have moved for the walls' answer to hold: a little, and what it moves in the time a list is in use,
/// most of the time (m, s); no walls are asked where that is more than this (m) or the camera is higher over the ground (m)
const WALL_MOVE: f32 = 0.12;
const WALL_LATE: f32 = 0.13;
const WALL_MOST: f32 = 4.0;
const WALL_AGL: f32 = 60.0;
/// its near plane goes in and out as it moves: so much further off than it is now is allowed for
const NEAR: [f32; 2] = [1.15, 0.05];
/// round a vehicle's box and its shadow on the ground, for the walls (m): the box is a little large already (`sizes`), the
/// soft patch under it goes a quarter of a metre further out
const ROUND: f32 = 0.05;
const PATCH: f32 = 0.32;
/// a sun half a degree off the one the list was made with still throws every shadow inside what was asked about
const SUN_OFF: f32 = 0.012;

/// the vehicles' cells: the groups of out.rs up to the far one, and the far one a cell a role (it is drawn a role at a
/// time: a far vehicle is its role's own model and not all eight)
pub const CELLS: usize = 3 * N_MODEL + N_ROLE;
/// what the second header row holds (src/npc/layout.ts C, keep in step), in floats from the row's start: how the list was
/// made, then every cell's counts: how many from the front of the cell bin 0 needs, bin 1, ..., and last how many are in any
/// bin, walls or not. COUNTS floats, two counts to each (the second 4,096 times over)
pub const C_MODE: usize = 0;
pub const C_QUAT: usize = 1;
pub const C_AT: usize = 5;
pub const C_TAN: usize = 8;
pub const C_EPS: usize = 10;
pub const C_SUN: usize = 15;
/// how far the camera may have moved, and how far off its near plane may be, for what is behind walls to stay hidden (m)
pub const C_WALL: usize = 18;
pub const C_NEAR: usize = 19;
/// how far from the camera, in a straight line, the far cells begin (m): every vehicle nearer than this comes before them
pub const C_MID: usize = 20;
pub const COUNTS: usize = (BINS + 1).div_ceil(2);
const PAIR: u32 = 4096;
pub const C_CELL: usize = 24;
/// per role: the far cell's first texel, and how many it holds
pub const C_FAR: usize = C_CELL + CELLS * COUNTS;
/// lists of records by their first texel, four to a texel: per role the vehicles whose flattened shadow is that role's,
/// the beaches' quads (whose shadow is their own far model's), and all of them for the soft patches; each its first texel,
/// how many it holds, and its counts
pub const LIST: usize = 2 + COUNTS;
pub const CASTS: usize = N_ROLE + 1;
pub const QUADS: u32 = N_ROLE as u32;
pub const C_CAST: usize = C_FAR + 2 * N_ROLE;
pub const C_PATCH: usize = C_CAST + LIST * CASTS;
/// the drivers' and the riders' groups' counts (their starts and wholes are with the other groups')
pub const C_DRV: usize = C_PATCH + LIST;
pub const C_RIDER: usize = C_DRV + 4 * COUNTS;
/// the people's groups' counts (a variant's levels after one another, as they are drawn), their hairstyles' lists' (the full
/// ones, then the light), and per variant how many shadows its people throw into the picture: a variant's are drawn whole or
/// not at all
pub const C_PED: usize = C_RIDER + 6 * COUNTS;
pub const C_HAIR: usize = C_PED + PEDS * COUNTS;
pub const C_SHADE: usize = C_HAIR + HAIRS * COUNTS;
pub const PEDS: usize = 4 * crate::MAX_VARIANT;
pub const HAIRS: usize = 32;
/// the room a person is given: height, and to each side of where they stand (m). In every frame of every clip the street has a
/// body is within 2.05 and 1.0 of it, and nobody is over 1.08 of that size (tools/occlusion/peoplebounds.mjs holds them against this)
const PERSON: [f32; 3] = [2.35, 1.15, 1.15];
const _: () = assert!(C_SHADE + crate::MAX_VARIANT * COUNTS <= 1024 && CELLS * NC < u16::MAX as usize && CASTS < 16 && NC <= 8);

/// A group's counts written at `at` (zero before) from how many of each class it holds
pub fn counts(out: &mut [f32], at: usize, of: &[u32]) {
    let mut n = 0;
    for (c, k) in of[..=BINS].iter().enumerate() {
        n += k;
        out[at + c / 2] += (if c % 2 == 0 { n } else { n * PAIR }) as f32;
    }
}
/// and the `i`th of them read back
pub fn count(out: &[f32], at: usize, i: usize) -> usize {
    (out[at + i / 2] as u32 >> (12 * (i as u32 & 1)) & (PAIR - 1)) as usize
}

#[derive(Default)]
pub struct Cull {
    /// 0: as before, nothing here is used; 1: by the view; 2: and by the walls
    pub mode: u8,
    /// the vehicles' flattened shadows are drawn (Quality.lifeShadows 1 and up): their lists are written
    pub casts: bool,
    /// the view: the camera's turn (three's quaternion), the tangents of its half angles across and up, how far it may
    /// have moved in each bin
    q: [f32; 4],
    tan: [f32; 2],
    eps: [f32; BINS],
    /// where it is, the way it looks and the inward normals of the picture's four sides (east, north, up)
    at: [f32; 3],
    fwd: [f32; 3],
    side: [[f32; 3]; 4],
    /// per bin the sine and cosine of its turn, and the cosine and sine of the cone that holds the view and the turn: for
    /// one ball, and for several with what lies between them (a cone of a quarter turn at least: what is outside of it is
    /// then convex)
    turn: [[f32; 2]; BINS],
    cone: [[f32; 2]; BINS],
    cone_hull: [[f32; 2]; BINS],
    /// the sun as the shaders have it (three's axes), and where a thing a metre up throws its shadow from, against the way
    /// it falls (east, north), with that way's length (src/npc/materials.ts FLATTEN_CLIMB)
    sun: [f32; 3],
    ray: [f32; 2],
    ray_len: f32,
    /// per model: its height, the ball round it about its middle, the circle round its place on the ground, half its length
    /// and half its width
    hull: Vec<[f32; 5]>,
    /// the solid walls round the camera, whether they are asked at this snapshot, how far the camera may move for their
    /// answer, how far off its near plane may be, and how far off that may cut a wall open
    pub walls: Walls,
    walled: bool,
    give: f32,
    near: f32,
    cut: f32,
    /// per vehicle, parked car and quad (out.rs scratch): its shadow's class
    pub shade: Vec<u8>,
    /// this snapshot's records: the first texel << 7 | the list its shadow is in (its role's, or QUADS) << 3 | its shadow's
    /// class
    pub cast: Vec<u32>,
}

impl Cull {
    pub fn new(vehicles: usize) -> Cull {
        Cull { shade: vec![0; vehicles], cast: Vec::with_capacity(vehicles), ..Cull::default() }
    }

    /// Per model its length, width and height (m). A little is added all round: the packed sizes are the bodies', and a
    /// mirror, a wheel or a load may stand out (tools/occlusion/carbounds.mjs holds every level of every model against
    /// this); a motorbike's leave out who rides it, all of a quad's (`ridden`).
    pub fn sizes(&mut self, len: &[f32; N_MODEL], wid: &[f32; N_MODEL], role: &[u8; N_MODEL], height: &[f32]) {
        self.hull = (0..N_MODEL)
            .map(|m| {
                let h = height.get(m).copied().unwrap_or(3.6) + if role[m] == crate::M_MOTO { 0.65 } else { 0.3 };
                // (a car's width comes without its mirrors: src/npc/assets.ts)
                let (l, w) = (0.5 * len[m] + 0.2, 0.5 * wid[m] / 0.84 + 0.1);
                [h, (l * l + w * w + (0.5 * h + 0.1).powi(2)).sqrt(), ((l + 0.05).powi(2) + (w + 0.15).powi(2)).sqrt(), l, w]
            })
            .collect();
    }

    /// Model `m` (0: none) carries people who are none of its own (the beaches' quads, rides.rs): they sit up over it, to 1.93 m
    /// where the quad is 1.05 m high (tools/occlusion/carbounds.mjs). Asked for when the sizes come and when the quads do:
    /// nothing until both are there
    pub fn ridden(&mut self, m: usize) {
        if let Some([h, ball, _, l, w]) = self.hull.get_mut(m).filter(|_| m > 0) {
            *h += 0.3;
            *ball = (*l * *l + *w * *w + (0.5 * *h + 0.1).powi(2)).sqrt();
        }
    }

    /// The view the next snapshot is for: the camera's quaternion, the tangents of its half angles across and up, how far
    /// off its near plane is, its speed (m/s) and the sun as the shaders have it (three's axes)
    pub fn view(&mut self, mode: u8, q: [f32; 4], tan: [f32; 2], near: f32, speed: f32, sun: [f32; 3]) {
        self.mode = if self.hull.is_empty() { 0 } else { mode };
        (self.q, self.tan, self.sun) = (q, tan, sun);
        // (three's axes to ours: x, y up, z towards us to east, north, up)
        let turned = |v: [f32; 3]| -> [f32; 3] {
            let t = cross([q[0], q[1], q[2]], v).map(|c| 2.0 * c);
            let u = cross([q[0], q[1], q[2]], t);
            let p = [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]];
            [p[0], -p[2], p[1]]
        };
        let (right, up, fwd) = (turned([1.0, 0.0, 0.0]), turned([0.0, 1.0, 0.0]), turned([0.0, 0.0, -1.0]));
        self.fwd = fwd;
        for (k, (axis, t, s)) in [(right, tan[0], -1.0f32), (right, tan[0], 1.0), (up, tan[1], -1.0), (up, tan[1], 1.0)].into_iter().enumerate() {
            let l = 1.0 / (1.0 + t * t).sqrt();
            self.side[k] = core::array::from_fn(|i| (axis[i] * s + fwd[i] * t) * l);
        }
        let half = (tan[0] * tan[0] + tan[1] * tan[1]).sqrt().atan();
        for b in 0..BINS {
            let a = TURNS[b].to_radians();
            self.eps[b] = MOVE + LATE * speed.clamp(0.0, 400.0) + ORBIT * a;
            self.turn[b] = [a.sin(), a.cos()];
            let c = half + a;
            self.cone[b] = [c.cos(), c.sin()];
            let c = c.max(core::f32::consts::FRAC_PI_2);
            self.cone_hull[b] = [c.cos(), c.sin()];
        }
        self.give = WALL_MOVE + WALL_LATE * speed;
        self.near = near * NEAR[0] + NEAR[1];
        // (to the picture's corners; and the lens may have opened a little: src/npc/life.ts cut)
        self.cut = self.near * (1.0 + tan[0] * tan[0] + tan[1] * tan[1]).sqrt() * 1.04;
        let d = 1.0 / sun[1].max(0.24);
        self.ray = [sun[0] * d, -sun[2] * d];
        self.ray_len = (self.ray[0].powi(2) + self.ray[1].powi(2)).sqrt();
    }

    /// The snapshot is written from here (the camera's place), its lists empty
    pub fn begin(&mut self, cam: &Cam) {
        self.at = [cam.x, cam.y, cam.z];
        self.cast.clear();
        self.walled = self.mode > 1 && self.give < WALL_MOST && cam.agl < WALL_AGL && self.walls.any();
        if self.walled {
            self.walls.look(self.at, self.fwd, self.give, self.cut);
        }
    }

    /// The first bin in which some of what lies between these balls (their middles from the camera, one radius) may be in
    /// the picture; OUT: in none.
    ///
    /// A side's plane (inward normal n) swung by up to a leaves the ball (d, r) outside whatever way it swings when the
    /// ball is out of it by more than sin(a) t + cos(a) r, t the length of the tangent from the camera to the ball: that
    /// is an angle past the side of a and the ball's own half angle together. (True while the two make less than a
    /// quarter turn: a ball nearer than 1.41 r counts as seen, and no turn is over 45 degrees.) A move of e makes the ball
    /// e larger. Several balls are outside with all between them when one side has them all out.
    #[inline]
    fn class_of<const N: usize>(&self, d: &[[f32; 3]; N], r: f32) -> usize {
        let mut d2 = [0.0f32; N];
        let mut ahead = [0.0f32; N];
        let mut out = [[0.0f32; 4]; N];
        for k in 0..N {
            d2[k] = dot(d[k], d[k]);
            ahead[k] = dot(d[k], self.fwd);
            for i in 0..4 {
                out[k][i] = -dot(d[k], self.side[i]);
            }
        }
        for b in 0..BINS {
            let r = r + self.eps[b];
            let ([sn, cs], [cc, cn]) = (self.turn[b], if N == 1 { self.cone[b] } else { self.cone_hull[b] });
            let (mut sides, mut behind) = ([true; 4], true);
            let mut near = false;
            for k in 0..N {
                let t2 = d2[k] - r * r;
                if t2 <= r * r {
                    near = true;
                    break;
                }
                let t = t2.sqrt();
                let lim = sn * t + cs * r;
                for i in 0..4 {
                    sides[i] &= out[k][i] > lim;
                }
                behind &= ahead[k] < cc * t - cn * r;
            }
            if near || !(sides[0] | sides[1] | sides[2] | sides[3] | behind) {
                return b;
            }
        }
        OUT
    }

    /// A vehicle's class and its shadow's: its model, where it was at the last snapshot and is now (east, north, height
    /// of the ground under it, heading), and its climb
    #[inline]
    pub fn classes(&self, m: usize, o: [f32; 4], p: [f32; 4], slope: f32) -> (usize, usize) {
        self.classed(self.hull[m], o, p, slope)
    }

    /// The same of a person
    pub fn person(&self, o: [f32; 4], p: [f32; 4]) -> (usize, usize) {
        let [h, l, w] = PERSON;
        let foot = l * l + w * w;
        self.classed([h, (foot + 0.25 * h * h).sqrt(), foot.sqrt(), l, w], o, p, 0.0)
    }

    fn classed(&self, hull: [f32; 5], o: [f32; 4], p: [f32; 4], slope: f32) -> (usize, usize) {
        let [h, ball, foot, ..] = hull;
        let way = 0.5 * ((p[0] - o[0]).powi(2) + (p[1] - o[1]).powi(2) + (p[2] - o[2]).powi(2)).sqrt();
        let mid = [0.5 * (o[0] + p[0]) - self.at[0], 0.5 * (o[1] + p[1]) - self.at[1], 0.5 * (o[2] + p[2]) - self.at[2]];
        let rise = slope.abs().min(0.5);
        let body = self.class_of(&[[mid[0], mid[1], mid[2] + 0.5 * h]], ball + way + rise * foot);
        // (the shadow of its highest point falls this many heights off, further on ground that falls away from the sun)
        let down = h / (1.0 - rise * self.ray_len).max(0.5);
        let off = SUN_OFF * (1.0 + self.ray_len * self.ray_len) * h;
        let r = foot + way + rise * (foot + self.ray_len * down) + off;
        let end = [mid[0] - self.ray[0] * down, mid[1] - self.ray[1] * down, mid[2]];
        let shade = self.class_of(&[mid, end], r);
        if self.walled { self.behind(hull, o, p, rise, down, off, body, shade) } else { (body, shade) }
    }

    /// What is in a bin but behind walls
    #[allow(clippy::too_many_arguments)]
    fn behind(&self, hull: [f32; 5], o: [f32; 4], p: [f32; 4], rise: f32, down: f32, off: f32, body: usize, shade: usize) -> (usize, usize) {
        let [h, _, _, l, w] = hull;
        // (on its way from the one place to the other it turns: its corners go so far out of the straight)
        let round = turn(o[3], p[3]).abs();
        if body >= BINS && shade >= BINS || round > 0.5 {
            return (body, shade);
        }
        let bend = (l * l + w * w).sqrt() * round * round * 0.13;
        let axes = [o, p].map(|q| q[3].sin_cos());
        // (it goes the way (sin, -cos) of its heading)
        let corners = |more: f32| -> [[f32; 2]; 8] {
            let (l, w) = (l + more + bend, w + more + bend);
            core::array::from_fn(|k| {
                let (q, (sn, cs)) = ([o, p][k >> 2], axes[k >> 2]);
                let (a, b) = (if k & 1 > 0 { l } else { -l }, if k & 2 > 0 { w } else { -w });
                [q[0] + sn * a + cs * b, q[1] - cs * a + sn * b]
            })
        };
        let (z0, z1) = (o[2].min(p[2]), o[2].max(p[2]));
        let tilt = rise * l;
        let body = if body < BINS && self.walls.hides(&corners(ROUND), [z0 - tilt - 0.1, z1 + tilt + h]) { HID } else { body };
        if shade >= BINS {
            return (body, shade);
        }
        // (its shadow and the soft patch: on the ground's plane under it, from its place to where its roof's falls)
        let near = corners(PATCH + off);
        let all: [[f32; 2]; 16] = core::array::from_fn(|k| if k < 8 { near[k] } else { [near[k - 8][0] - self.ray[0] * down, near[k - 8][1] - self.ray[1] * down] });
        let tilt = rise * (l + PATCH + off + self.ray_len * down);
        (body, if self.walls.hides(&all, [z0 - tilt - 0.05, z1 + tilt + 0.1]) { HID } else { shade })
    }

    /// The lists of this snapshot's shadows written from texel `at` on, and with the view, the cells' counts
    /// (`cells`: how many records of each class each cell has) and the far cells' starts (`far`: the first texel of the far
    /// group, and `mid`: how far off it begins) into the second header row. Returns the texel after the lists.
    #[allow(clippy::too_many_arguments)]
    pub fn write(&self, out: &mut [f32], w: usize, mut at: usize, cells: &[u32; CELLS * NC], far: usize, mid: f32, origin: (f32, f32)) -> usize {
        let casts = self.casts;
        let row = w * 4;
        out[row + C_MODE] = self.mode as f32;
        out[row + C_QUAT..row + C_QUAT + 4].copy_from_slice(&self.q);
        out[row + C_AT..row + C_AT + 3].copy_from_slice(&[self.at[0] - origin.0, self.at[2], -(self.at[1] - origin.1)]);
        out[row + C_TAN..row + C_TAN + 2].copy_from_slice(&self.tan);
        out[row + C_EPS..row + C_EPS + BINS].copy_from_slice(&self.eps);
        out[row + C_SUN..row + C_SUN + 3].copy_from_slice(&self.sun);
        // (no walls asked: nothing is behind any, wherever the camera goes)
        (out[row + C_WALL], out[row + C_NEAR]) = if self.walled { (self.give, self.near) } else { (1e9, 1e9) };
        out[row + C_MID] = mid;
        let mut first = far;
        for c in 0..CELLS {
            let of = &cells[c * NC..][..NC];
            counts(out, row + C_CELL + c * COUNTS, of);
            if c >= 3 * N_MODEL {
                let (r, n) = (c - 3 * N_MODEL, of.iter().sum::<u32>());
                out[row + C_FAR + 2 * r] = first as f32;
                out[row + C_FAR + 2 * r + 1] = n as f32;
                first += n as usize * 3;
            }
        }
        // (list CASTS: all of them)
        let mut n = [[0u32; NC]; CASTS + 1];
        for &e in &self.cast {
            let (r, c) = ((e >> 3 & 15) as usize, (e & 7) as usize);
            n[CASTS][c] += 1;
            n[r][c] += casts as u32;
        }
        let mut cur = [[0usize; NC]; CASTS + 1];
        for r in 0..=CASTS {
            let h = row + C_CAST + LIST * r;
            let mut sum = 0u32;
            for c in 0..NC {
                cur[r][c] = at * 4 + sum as usize;
                sum += n[r][c];
            }
            counts(out, h + 2, &n[r]);
            out[h] = at as f32;
            out[h + 1] = sum as f32;
            at += sum.div_ceil(4) as usize;
        }
        debug_assert!(at * 4 <= out.len(), "the snapshot has no room for its lists");
        for &e in &self.cast {
            let (r, c) = ((e >> 3 & 15) as usize, (e & 7) as usize);
            for r in if casts { [CASTS, r] } else { [CASTS; 2] }.into_iter().take(1 + casts as usize) {
                if let Some(o) = out.get_mut(cur[r][c]) {
                    *o = (e >> 7) as f32;
                }
                cur[r][c] += 1;
            }
        }
        at
    }
}

#[inline]
fn dot(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Rand(u32);
    impl Rand {
        fn u(&mut self) -> f32 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 17;
            self.0 ^= self.0 << 5;
            (self.0 >> 8) as f32 / 16_777_216.0
        }
        fn s(&mut self) -> f32 { self.u() * 2.0 - 1.0 }
        fn way(&mut self) -> [f32; 3] {
            loop {
                let v = [self.s(), self.s(), self.s()];
                let l = dot(v, v).sqrt();
                if l > 0.1 && l < 1.0 {
                    return v.map(|c| c / l);
                }
            }
        }
        /// three's quaternion of a turn by `a` about any axis
        fn turn(&mut self, a: f32) -> [f32; 4] {
            let (w, (s, c)) = (self.way(), (0.5 * a).sin_cos());
            [w[0] * s, w[1] * s, w[2] * s, c]
        }
    }
    fn mul(a: [f32; 4], b: [f32; 4]) -> [f32; 4] {
        [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
            a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
    }
    fn cull(q: [f32; 4], tan: [f32; 2], speed: f32, sun: [f32; 3], at: [f32; 3]) -> Cull {
        let mut c = Cull::new(4);
        let role: [u8; N_MODEL] = core::array::from_fn(|m| (m % N_ROLE) as u8);
        c.sizes(&[4.6; N_MODEL], &[1.7; N_MODEL], &role, &[1.5; N_MODEL]);
        c.view(1, q, tan, 0.2, speed, sun);
        c.begin(&Cam { x: at[0], y: at[1], z: at[2], ..Cam::default() });
        c
    }
    /// is the point (east, north, up) in the picture of a camera at `at` turned by `q`
    fn shows(q: [f32; 4], tan: [f32; 2], at: [f32; 3], p: [f32; 3]) -> bool {
        // (into three's axes, and by the camera's turn undone)
        let d = [p[0] - at[0], p[2] - at[2], -(p[1] - at[1])];
        let v = [-q[0], -q[1], -q[2]];
        let t = cross(v, d).map(|c| 2.0 * c);
        let u = cross(v, t);
        let c: [f32; 3] = core::array::from_fn(|i| d[i] + q[3] * t[i] + u[i]);
        c[2] < 0.0 && c[0].abs() <= -c[2] * tan[0] && c[1].abs() <= -c[2] * tan[1]
    }

    /// Two counts to a float, and back
    #[test]
    fn counts_come_back() {
        let of = [3u32, 0, 1004, 7, 1, 60, 500];
        let mut out = vec![0.0f32; 8];
        counts(&mut out, 2, &of);
        let mut n = 0;
        for i in 0..=BINS {
            n += of[i] as usize;
            assert_eq!(count(&out, 2, i), n);
        }
        assert!(out[1] == 0.0 && out[2 + COUNTS] == 0.0);
    }

    /// A vehicle or a shadow called hidden is behind a wall from every place its answer holds for, all along its way from its
    /// old place to its new one; and most of what a long wall hides is called so
    #[test]
    fn nothing_behind_walls_shows() {
        let mut r = Rand(60);
        let (mut hid, mut behind) = ([0u32; 2], [0u32; 2]);
        for _ in 0..3000 {
            let at = [9000.0 + 500.0 * r.s(), -5000.0 + 500.0 * r.s(), 11.7];
            let yaw = 6.2832 * r.u();
            let q = [0.0, (-0.5 * yaw).sin(), 0.0, (0.5 * yaw).cos()];
            let mut sun = r.way();
            sun[1] = sun[1].abs();
            let speed = 6.0 * r.u() * r.u();
            let mut c = cull(q, [0.8, 0.5], speed, sun, at);
            // a wall across the view, some way off: the camera looks north, turned clockwise by `yaw`
            let (f, g) = ([yaw.sin(), yaw.cos()], [yaw.cos(), -yaw.sin()]);
            let (d, l, lean, high) = (1.5 + 12.0 * r.u(), 3.0 + 40.0 * r.u(), 0.6 * r.s(), 12.0 + 3.0 * r.u());
            let put = |a: f32, b: f32| [at[0] + f[0] * a + g[0] * b, at[1] + f[1] * a + g[1] * b];
            let (a, b) = (put(d - l * lean, -l), put(d + l * lean, l));
            c.mode = 2;
            c.walls.add_panels(5, vec![a[0], a[1], b[0], b[1], 9.0, high, 1.0, -1.0, -1.0, -1.0, -1.0]);
            c.begin(&Cam { x: at[0], y: at[1], z: at[2], ..Cam::default() });
            for _ in 0..6 {
                let (m, h0) = (put(8.0 + 60.0 * r.u(), 20.0 * r.s()), 6.2832 * r.u());
                let o = [m[0], m[1], 10.0 + 0.3 * r.s(), h0];
                let p = [o[0] + 0.8 * r.s(), o[1] + 0.8 * r.s(), o[2] + 0.05 * r.s(), h0 + 0.3 * r.s() * r.u()];
                let slope = 0.12 * r.s() * r.u();
                let (body, shade) = c.classes(0, o, p, slope);
                let ray = [sun[0] / sun[1].max(0.24), -sun[2] / sun[1].max(0.24)];
                let mut clear = [true; 2];
                for i in 0..160 {
                    let k = r.u();
                    let v: [f32; 4] = core::array::from_fn(|j| o[j] + (p[j] - o[j]) * k);
                    let (fe, fn_) = (v[3].sin(), -v[3].cos());
                    // (its corners first)
                    let e = |b: usize| if i < 8 { if i >> b & 1 > 0 { 1.0 } else { -1.0 } } else { 0.0 };
                    let (l, s, h) = if i < 8 { (2.3 * e(0), 1.0 * e(1), 0.75 + 0.75 * e(2)) } else { (2.3 * r.s(), 1.0 * r.s(), 1.5 * r.u()) };
                    let x = [v[0] + fe * l - fn_ * s, v[1] + fn_ * l + fe * s, v[2] + h + l * slope];
                    let down = h / (1.0 - slope * (ray[0] * fe + ray[1] * fn_)).max(0.5);
                    let n = [x[0] - ray[0] * down, x[1] - ray[1] * down];
                    let n = [n[0], n[1], v[2] + slope * ((n[0] - v[0]) * fe + (n[1] - v[1]) * fn_) + 0.04];
                    let (w, far) = (r.way(), if r.u() < 0.6 { 0.999 } else { r.u() });
                    let eye: [f32; 3] = core::array::from_fn(|j| at[j] + w[j] * far * c.give);
                    for (what, to) in [x, n].into_iter().enumerate() {
                        // (where the line crosses the wall's own line in the plan)
                        let (u, s) = ([to[0] - eye[0], to[1] - eye[1]], [b[0] - a[0], b[1] - a[1]]);
                        let t = ((a[0] - eye[0]) * s[1] - (a[1] - eye[1]) * s[0]) / (u[0] * s[1] - u[1] * s[0]);
                        let along = ((eye[0] + u[0] * t - a[0]) * s[0] + (eye[1] + u[1] * t - a[1]) * s[1]) / (s[0] * s[0] + s[1] * s[1]);
                        let z = eye[2] + (to[2] - eye[2]) * t;
                        clear[what] &= (0.0..=1.0).contains(&t) && (-1e-3..1.001).contains(&along) && z < high + 0.01 && z > 8.99;
                    }
                }
                for (what, class) in [body, shade].into_iter().enumerate() {
                    assert!(class != HID || clear[what], "called hidden and shows: {what}");
                    hid[what] += (class == HID) as u32;
                    behind[what] += (class != OUT && clear[what]) as u32;
                }
            }
        }
        println!("vehicles and shadows called hidden: {hid:?} of {behind:?} behind the wall");
        assert!((0..2).all(|k| hid[k] * 10 > behind[k] * 7 && hid[k] > 2000));
    }

    /// A quad's rider sits up over it: a wall that hides the quad and not the rider's head hides neither (and there are such walls)
    #[test]
    fn a_rider_over_a_wall_shows() {
        let mut r = Rand(1931);
        let q = [0.0, 0.0, 0.0, 1.0];
        let (mut hid, mut lost) = (0u32, 0u32);
        for _ in 0..20_000 {
            let (d, high, far) = (2.0 + 8.0 * r.u(), 10.0 + 1.0 + 1.6 * r.u(), 1.0 + 20.0 * r.u());
            // (north of the camera: a long wall, and the quad on level ground behind it)
            let class = |rider: bool| {
                let mut c = cull(q, [0.8, 0.5], 0.0, [0.3, 0.9, 0.1], [0.0, 0.0, 11.7]);
                c.sizes(&[1.98; N_MODEL], &[1.07; N_MODEL], &[crate::M_MOTO; N_MODEL], &[1.054; N_MODEL]);
                if rider {
                    c.ridden(3);
                }
                c.mode = 2;
                c.walls.add_panels(5, vec![-40.0, d, 40.0, d, 9.0, high, 1.0, -1.0, -1.0, -1.0, -1.0]);
                c.begin(&Cam { x: 0.0, y: 0.0, z: 11.7, ..Cam::default() });
                let p = [0.0, d + 1.2 + far, 10.0, 0.0];
                (c.classes(3, p, p, 0.0).0, c.give)
            };
            let (with, give) = class(true);
            // the top of the rider's head from the highest place the answer holds for: over the wall?
            let eye = 11.7 + give * 0.999;
            let shows = eye + (11.93 - eye) * d / (d + 1.2 + far) > high;
            assert!(!(shows && with == HID), "a head over a wall {:.2} m high, {d:.1} m off, {far:.1} m behind it, is called hidden", high - 10.0);
            hid += (with == HID) as u32;
            lost += (shows && class(false).0 == HID) as u32;
        }
        println!("{hid} hidden; {lost} heads lost without the rider's height");
        assert!(hid > 2000 && lost > 20, "{hid} {lost}");
    }

    /// Whatever turn and move a bin allows, no vehicle that shows then has a later class, nor one whose shadow shows
    #[test]
    fn nothing_seen_is_later() {
        let mut r = Rand(20251225);
        let (mut seen, mut by) = (0u32, [[0u32; NC]; 2]);
        for _ in 0..4000 {
            let q = r.turn(core::f32::consts::PI);
            let a = r.turn(core::f32::consts::PI * 0.7);
            let q = mul(q, a);
            let t = 0.35 + 0.45 * r.u();
            let tan = [t * (0.7 + 1.4 * r.u()), t];
            let at = [9000.0 + 500.0 * r.s(), -5000.0 + 500.0 * r.s(), 1.0 + 30.0 * r.u() * r.u()];
            let mut sun = r.way();
            sun[1] = sun[1].abs();
            let speed = 20.0 * r.u() * r.u();
            let c = cull(q, tan, speed, sun, at);
            for _ in 0..8 {
                let (w, far) = (r.way(), 3.0 + 120.0 * r.u() * r.u());
                let p = [at[0] + w[0] * far, at[1] + w[1] * far, at[2] - 1.5 + w[2] * far * 0.3];
                let o = [p[0] + 1.2 * r.s(), p[1] + 1.2 * r.s(), p[2] + 0.1 * r.s()];
                let slope = 0.15 * r.s() * r.u();
                let at4 = |p: [f32; 3]| [p[0], p[1], p[2], 0.0];
                let (body, shade) = c.classes(0, at4(o), at4(p), slope);
                by[0][body] += 1;
                by[1][shade] += 1;
                // its box and its shadow's, as the shaders put them (materials.ts), somewhere on its way
                let k = r.u();
                let g = [o[0] + (p[0] - o[0]) * k, o[1] + (p[1] - o[1]) * k, o[2] + (p[2] - o[2]) * k];
                let yaw = r.u() * 6.2832;
                let (fe, fn_) = (yaw.sin(), -yaw.cos());
                let mut pts = [[0.0f32; 3]; 96];
                let mut dark = [[0.0f32; 3]; 96];
                let ray = [sun[0] / sun[1].max(0.24), -sun[2] / sun[1].max(0.24)];
                for i in 0..96 {
                    let (l, s, h) = (2.3 * r.s(), 1.0 * r.s(), 1.5 * r.u());
                    pts[i] = [g[0] + fe * l - fn_ * s, g[1] + fn_ * l + fe * s, g[2] + h + l * slope];
                    let down = h / (1.0 - slope * (ray[0] * fe + ray[1] * fn_)).max(0.5);
                    let (e, n) = (pts[i][0] - ray[0] * down, pts[i][1] - ray[1] * down);
                    dark[i] = [e, n, g[2] + slope * ((e - g[0]) * fe + (n - g[1]) * fn_) + 0.04];
                }
                for b in 0..BINS {
                    // (half of them as far as the bin goes)
                    let (ka, km) = (if r.u() < 0.5 { 1.0 } else { r.u() }, if r.u() < 0.5 { 1.0 } else { r.u() });
                    let turn = r.turn(TURNS[b].to_radians() * ka);
                    let (w, m) = (r.way(), c.eps[b] * km);
                    let (q2, at2) = (mul(turn, q), [at[0] + w[0] * m, at[1] + w[1] * m, at[2] + w[2] * m]);
                    if pts.iter().any(|&p| shows(q2, tan, at2, p)) {
                        seen += 1;
                        assert!(body <= b, "a vehicle seen in bin {b} has class {body}");
                    }
                    if dark.iter().any(|&p| shows(q2, tan, at2, p)) {
                        assert!(shade <= b, "a shadow seen in bin {b} has class {shade}");
                    }
                }
            }
        }
        // (and it says something: a good part of them are in no early bin)
        assert!(seen > 20_000, "{seen} seen");
        for (what, n) in ["bodies", "shadows"].iter().zip(by) {
            println!("{what} by class: {n:?}");
            let all: u32 = n.iter().sum();
            assert!(n[0] < all / 2 && n[NC - 1] > all / 8, "{what}: {n:?}");
        }
    }
}
