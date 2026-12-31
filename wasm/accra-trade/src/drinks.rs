//! The drinks one by one (Kobina, 22 Dec 2026: docs/worklog/drinks-session.md): a piece that holds bottles names a set of
//! places (tools/trade/drinks/make.py, at the end of trade.bin), and a stand near the eye has a bottle, a glass or a lump of
//! ice made for each of them here, on a refresh: which drink, how full, how cold, how it leans, by the stand's own seed, so
//! it holds the same ones each time one comes back to it. src/render/tradeBottles.ts draws them.
//!
//! The nearest stands first, whole: one that would run past the cap keeps its drinks as painted faces. The bottles are then
//! dealt to the meshes they are drawn on, nearest first (so the costly pixels hide each other): each to the leanest that is as
//! good as the finest from where the eye is, by its own shape (`needs`: tools/trade/bottles/rings.py), and none that is out of
//! view, or in a fridge seen from behind. The finest meshes have a fixed room; what does not fit goes to the next. A step nearer
//! deals them again without laying them (`deal`).
use super::{chill, frame, has, hash, unit, Piece, Stand, View};

/// floats a bottle (src/render/tradeBottles.ts BOTTLE_REC): x, y, z of its foot, its row; its turn (a quaternion); how full,
/// how cold, its own number, and its flags (1 its cap is off, 2 it is under a roof, 4 nothing to throw a shadow on, 8 no wall behind it, 16 a pale one
/// close behind, 32 its place's own wall close behind, 64 in a fridge that lights it, 8 with it in the second line there;
/// under a roof their fraction is the way the stand looks out, of a whole turn (in a fridge its 32 steps, and within one of them how
/// far along the shelf the bottle stands: `CASE`)); the light of the lamps over its stand
/// (barlight.rs); whether it is a mug (its handle: `grips`); two spare
pub const BOTTLE: usize = 16;
/// a lump of ice: x, y, z, half its size; its turn; its own number, under a roof (2: no wall behind), the way it looks out (one spare);
/// the lamps' light as a bottle has it
const PLACE: usize = 16;
/// the meshes a bottle can be drawn on, finest first (rings.py MESHES)
pub const MESHES: usize = 6;
/// the lists they are dealt to: a mesh each for the ones that are seen through, then for the plain ones (src/render/tradeDrinks.ts)
pub const LISTS: usize = MESHES * 2;
/// what one of the kernel's lists holds besides: the lumps of ice near and further, the mugs' handles near, further and plain, the feet
const OTHERS: usize = 6;
/// a drink's row in a list of them, with this over it if it is in a mug, whose handle is drawn by itself (tools/trade/pack.py)
const GRIP: u32 = 0x100;
/// handles at once: near, further than `GRIP_TO`, and those of mugs too far off to be seen through (`real`)
const GRIPS: [usize; 3] = [48, 64, 64];
/// the finer handle, and the finer lump of ice, within (m)
const GRIP_TO: f32 = 1.6;
const LUMP_TO: f32 = 1.4;
/// how much water stands on a bottle kept warm, cool, on ice, iced
const COLD: [f32; 4] = [0.0, 0.34, 0.68, 1.0];
/// how wide a fridge's shelf is told as (m): its lamps are up both sides of the door, so a bottle by one is lit from there
const CASE: f32 = 0.6;
/// further in than this in its row (m), a bottle on a fridge's shelf stands in the second line, behind another
const LINE: f32 = -0.07;

#[derive(Clone, Copy)]
struct Set {
    first: usize,
    count: usize,
    painted: i32,
    roof: bool,
    /// a pale wall close behind it: a shop's shelf, a fridge
    pale: bool,
    /// its place's own wall (or a bar's mirror) close behind it
    wall: bool,
    /// in a fridge, behind its door, in the light of its own lamps
    case: bool,
    /// so many of its places, the first, are its first line (0: it has none told apart): see `lean`
    line: usize,
    bottles: usize,
}

/// a stand whose drinks may be drawn one by one: how far off it is, whose grid and which, its recipe, whether it is at the near
/// level, where its middle mesh's instance is (its third colour is told to fold the painted ones: which mesh, where in its list, or
/// in that of the shadows alone), whether its lamp is out
pub struct Want {
    pub d: f32,
    pub stand: Stand,
    pub recipe: usize,
    pub near: bool,
    pub mid: Option<(usize, usize, bool)>,
    pub dark: bool,
    /// the bottles on it, at most (`held`)
    pub drinks: usize,
}

#[derive(Default)]
pub struct Drinks {
    sets: Vec<Set>,
    places: Vec<[f32; PLACE]>,
    lists: Vec<(usize, usize)>,
    items: Vec<u32>,
    /// within this of the eye a stand's drinks are drawn one by one (m), this many of them at most
    pub reach: f32,
    most: usize,
    /// each drink's height (m), then from how far off each mesh is good enough for it, its cap on, then off, then from right over it
    /// (bottles.rs)
    needs: Vec<[f32; 1 + 3 * MESHES]>,
    /// nearer than this they are seen through (m; 0: none)
    real: f32,
    /// what their meshes' distances are taken by: under 1 on a smaller screen, where less is seen
    near: f32,
    room: [usize; LISTS],
    ice_to: f32,
    ice_room: usize,
    /// nearer than this the bottles' own feet are drawn (m), and the painted faces fold out of the shadow
    feet_to: f32,
    pub wants: Vec<Want>,
    /// no near level on this preset: of a fridge's shelf only the first line is drawn one by one, and none of it is gone. Its middle
    /// mesh, that is all it has there, has the others: twice as many shelves have their bottles for the same number drawn
    pub lean: bool,
    /// what the frames they are laid in are told from (lib.rs `ORIGIN`): the view's planes are the city's
    pub origin: [f32; 2],
    all: Vec<[f32; BOTTLE]>,
    lumps: Vec<[f32; BOTTLE]>,
    /// those in view: how far off (squared), what that is taken for, how much of its body is seen round its top, which it is
    keys: Vec<(f32, f32, f32, u32)>,
    pub out: [Vec<f32>; LISTS],
    pub ice: [Vec<f32>; 2],
    /// the mugs among them, whose handles are drawn (GRIPS)
    pub grips: [Vec<f32>; 3],
    /// the ones whose own feet are drawn: what they do to what they stand on
    pub feet: Vec<f32>,
    /// the view they were laid in, how large things are seen in it, and how far off the nearest was when they were last dealt, in
    /// view or not (m)
    view: View,
    size: f32,
    nearest: f32,
}

type Q = [f32; 4];
#[inline]
fn mul(a: Q, b: Q) -> Q {
    [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
    ]
}
#[inline]
fn about_y(a: f32) -> Q {
    let (s, c) = (a * 0.5).sin_cos();
    [0.0, s, 0.0, c]
}
fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn norm(a: [f32; 3]) -> [f32; 3] {
    let l = (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]).sqrt().max(1e-9);
    [a[0] / l, a[1] / l, a[2] / l]
}
/// how a piece stands, by its matrix: square to its own top, which runs with the ground (a table on a slope tips its glasses)
fn stands(m: &[f32; 16]) -> Q {
    let x = norm([m[0], m[1], m[2]]);
    let y = norm(cross([m[8], m[9], m[10]], x));
    let z = cross(x, y);
    let t = x[0] + y[1] + z[2];
    if t > 0.0 {
        let s = (t + 1.0).sqrt() * 2.0;
        [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, 0.25 * s]
    } else if x[0] > y[1] && x[0] > z[2] {
        let s = (1.0 + x[0] - y[1] - z[2]).max(1e-9).sqrt() * 2.0;
        [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]
    } else if y[1] > z[2] {
        let s = (1.0 + y[1] - x[0] - z[2]).max(1e-9).sqrt() * 2.0;
        [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]
    } else {
        let s = (1.0 + z[2] - x[0] - y[1]).max(1e-9).sqrt() * 2.0;
        [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]
    }
}

/// a piece's matrix in its stand, moved and turned a little by the stand's seed (`n`: its number in the recipe)
pub fn piece_at(s: &Stand, p: &Piece, n: usize) -> [f32; 16] {
    let (mut at, mut turn) = (p.at, p.turn);
    if p.jit > 0.0 || p.jit_turn > 0.0 {
        let h = hash(s.seed ^ n as u32 ^ 0x9e37_0000);
        at[0] += (unit(hash(h ^ 1)) - 0.5) * 2.0 * p.jit;
        at[2] += (unit(hash(h ^ 2)) - 0.5) * 2.0 * p.jit;
        turn += (unit(hash(h ^ 3)) - 0.5) * 2.0 * p.jit_turn;
    }
    frame(s, at, turn, p.tilt, p.scale)
}

/// how many times as near a drink looks as it is, for the triangles it needs, by how steeply it is looked down on (the sine: 1 from right
/// over it): the round of its top is seen whole, and not at a slant (tools/trade/bottles/rings.py `round_top`)
fn over(steep: f32) -> f32 {
    1.0 + 1.2 * (steep - 0.35).max(0.0)
}
/// and how much of its body is seen round that, its far side too (its columns go all the way round it: src/render/tradeBottles.ts bPlace)
fn round_it(steep: f32) -> f32 {
    let t = ((steep - 0.85) / 0.15).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}
/// how many times as near a drink looks as it is, for the triangles it needs, looked up at from under its foot, where nothing hides that:
/// its columns go all the way round it
fn under(steep: f32) -> f32 {
    1.0 + 2.5 * steep.max(0.0)
}

impl Drinks {
    /// the tail of trade.bin as pack.py wrote it: `sets` 8 floats each (first, count, reach, the painted faces' mesh or -1,
    /// under a roof, how many are its first line), `places` 16, `lists` 2, `items` the drinks' rows
    pub fn put(&mut self, sets: &[f32], places: &[f32], lists: &[f32], items: &[u32]) {
        self.places = places.chunks_exact(PLACE).map(|p| p.try_into().unwrap()).collect();
        self.lists = lists.chunks_exact(2).map(|l| (l[0] as usize, l[1] as usize)).collect();
        self.items = items.to_vec();
        self.sets = sets
            .chunks_exact(8)
            .map(|s| {
                let (first, count) = (s[0] as usize, s[1] as usize);
                Set { first, count, painted: s[3] as i32, roof: s[4] > 0.5, pale: s[4] == 2.0, wall: s[4] == 3.0, case: s[4] == 4.0, line: s[5] as usize, bottles: self.places[first..first + count].iter().filter(|p| p[0] >= 0.0).count() }
            })
            .collect();
    }
    /// how far a stand's drinks are drawn one by one, how many at most; within which they are seen through; what the meshes'
    /// distances are taken by; each list's room; the ice's reach and room; their feet's reach
    #[allow(clippy::too_many_arguments)]
    pub fn set_reach(&mut self, reach: f32, most: usize, real: f32, near: f32, room: &[u32], ice_to: f32, ice_room: usize, feet_to: f32) {
        (self.reach, self.most, self.real, self.near, self.ice_to, self.ice_room, self.feet_to) = (reach, most, real, near, ice_to, ice_room, feet_to);
        for k in 0..LISTS {
            self.room[k] = room.get(k).copied().unwrap_or(0) as usize;
            self.out[k].reserve(self.room[k] * BOTTLE);
        }
        self.all.reserve(most);
        self.keys.reserve(most);
        self.lumps.reserve(ice_room);
        self.feet.reserve(if feet_to > 0.0 { most * BOTTLE } else { 0 });
        self.ice.iter_mut().for_each(|l| l.reserve(ice_room * BOTTLE));
        (0..3).for_each(|k| self.grips[k].reserve(GRIPS[k] * BOTTLE));
    }
    /// `needs`, as bottles.rs `bottle_needs` reads them from trade_bottles.bin
    pub fn set_needs(&mut self, needs: &[f32]) {
        self.needs = needs.chunks_exact(1 + 3 * MESHES).map(|n| n.try_into().unwrap()).collect();
    }
    /// bottles in the sets of a recipe's pieces, at most (the ice is besides: a set of nothing else, a bucket of it, counts as one)
    pub fn of(&self, pieces: &[Piece]) -> usize {
        pieces.iter().filter(|p| p.set > 0).map(|p| self.sets.get(p.set - 1).map_or(0, |s| s.bottles.max(1))).sum()
    }
    /// those one stand has: not the pieces it is without, and of a choice only the one it took. (All of a choice counted, a table's
    /// four drinks took the room of twenty)
    pub fn held(&self, pieces: &[Piece], s: &Stand) -> usize {
        pieces.iter().enumerate().filter(|(n, p)| p.set > 0 && has(p, s, *n)).map(|(_, p)| self.sets.get(p.set - 1).map_or(0, |q| if self.lean && q.line > 0 { q.line } else { q.bottles.max(1) })).sum()
    }
    pub fn painted(&self, set: usize) -> i32 {
        self.sets.get(set).map_or(-1, |s| s.painted)
    }
    pub fn clear(&mut self) {
        self.wants.clear();
        self.all.clear();
        self.lumps.clear();
        self.undeal();
    }
    fn undeal(&mut self) {
        self.keys.clear();
        self.feet.clear();
        self.out.iter_mut().chain(&mut self.ice).chain(&mut self.grips).for_each(Vec::clear);
        self.nearest = f32::INFINITY;
    }

    /// which of the wanted are drawn one by one: the nearest, while there is room. The rest are handed back by `false`
    pub fn share(&mut self) -> usize {
        self.wants.sort_unstable_by(|a, b| a.d.total_cmp(&b.d));
        let mut n = 0;
        self.wants.iter().take_while(|w| { n += w.drinks; n <= self.most }).count()
    }

    /// the drinks of one set where its piece stands (`m`), by the stand's seed and the piece's number `n`; `airy`: nothing stands
    /// behind them
    #[allow(clippy::too_many_arguments)]
    pub fn lay(&mut self, set: usize, m: &[f32; 16], s: &Stand, n: usize, airy: bool, eye: [f32; 3], vw: Option<&View>) {
        let Some(&g) = self.sets.get(set) else { return };
        let (q, own) = (stands(m), hash(s.seed ^ (n as u32).wrapping_mul(0x9e37_79b1)));
        // (which drink, and whether there is one, by the six bits of the seed that its middle mesh's instance has too: its painted
        // faces are the same drinks, src/render/trade.ts SEEN_GLSL)
        let sort = hash((s.seed & 63) ^ (n as u32).wrapping_mul(0x9e37_79b1));
        let (cold, said) = (COLD[chill(s) as usize], s.flags >> 2 & 7 != 0);
        // which way the stand looks out from under its roof: a 32nd of a turn, over the whole number the flags make
        let front = ((s.sin.atan2(s.cos) / std::f32::consts::TAU * 32.0).round() as i32 & 31) as f32 / 32.0;
        // (a little over: the eye comes nearer before they are laid again)
        let ice2 = if self.ice_to > 0.0 { (self.ice_to + 1.5).powi(2) } else { 0.0 };
        let line = self.lean && g.line > 0;
        for (k, p) in self.places[g.first..g.first + if line { g.line } else { g.count }].iter().enumerate() {
            let h = hash(own ^ (k as u32).wrapping_mul(0x85eb_ca6b));
            let r = |i: u32| unit(hash(h ^ i));
            let which = hash(sort ^ (k as u32).wrapping_mul(0x85eb_ca6b));
            if p[14] < 1.0 && !line && unit(hash(which ^ 1)) >= p[14] {
                continue;
            }
            let (x, y, z) = (p[1] + (r(2) - 0.5) * 2.0 * p[6], p[2], p[3] + (r(3) - 0.5) * 2.0 * p[6]);
            let at: [f32; 3] = std::array::from_fn(|c| m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c]);
            if vw.is_some_and(|v| !v.keeps(at[0] + self.origin[0], at[1] + 0.12, at[2] - self.origin[1], 0.2, 0.0)) {
                continue;
            }
            if p[0] < 0.0 {
                // a lump of ice, any way up
                if (0..3).map(|c| (at[c] - eye[c]).powi(2)).sum::<f32>() < ice2 && self.lumps.len() < self.ice_room {
                    let (a, b) = (r(4) * std::f32::consts::TAU, r(5) * std::f32::consts::TAU);
                    let (u, (sa, ca), (sb, cb)) = (r(6), a.sin_cos(), b.sin_cos());
                    let (v, w) = ((1.0 - u).sqrt(), u.sqrt());
                    self.lumps.push([at[0], at[1], at[2], p[9] + (p[10] - p[9]) * r(7), v * sa, v * ca, w * sb, w * cb, r(8), if !g.roof { 0.0 } else if airy { 2.0 } else { 1.0 }, front, 0.0, s.lit, 0.0, 0.0, 0.0]);
                }
                continue;
            }
            let Some(&(first, count)) = self.lists.get(p[0] as usize) else { continue };
            // (one group, one drink)
            let pick = if p[13] > 0.0 { hash(sort ^ (p[13] as u32).wrapping_mul(0x0019_660d)) } else { hash(which ^ 9) };
            let item = self.items[first + pick as usize % count.max(1)];
            let mut t = mul(q, about_y(p[4] + (r(10) - 0.5) * 2.0 * p[5]));
            if p[7] != 0.0 {
                // (leant towards `to`: its top that way)
                let (sl, cl) = (p[7] * 0.5).sin_cos();
                let lean = mul(mul(about_y(p[8]), [sl, 0.0, 0.0, cl]), about_y(-p[8]));
                t = mul(mul(q, lean), about_y(p[4] + (r(10) - 0.5) * 2.0 * p[5]));
            }
            let wet = if p[11] > -0.5 { p[11] } else if p[11] > -1.5 || said { cold } else { 0.0 } * (0.86 + 0.14 * r(11));
            let round = if g.case {
                66.0 + if p[3] > LINE { 8.0 } else { 0.0 } + front + (p[1] / CASE + 0.5).clamp(0.0, 0.998) / 32.0
            } else if g.roof {
                front + if airy { 10.0 } else if g.pale { 18.0 } else if g.wall { 34.0 } else { 2.0 }
            } else {
                0.0
            };
            let flags = p[12] + round + if p[15] > 0.5 { 0.0 } else { 4.0 };
            // (shut in with its own lamps: the bar's do not reach it)
            let lit = if g.case { 0.0 } else { s.lit };
            self.all.push([at[0], at[1], at[2], (item & (GRIP - 1)) as f32, t[0], t[1], t[2], t[3], p[9] + (p[10] - p[9]) * r(12), wet, r(13), flags, lit, (item / GRIP) as f32, 0.0, 0.0]);
        }
    }

    /// bottles laid by somebody else (lib.rs `Shelf`), in place of all there were
    pub fn put_out(&mut self, bottles: &[f32]) {
        self.clear();
        self.all.extend(bottles.chunks_exact(BOTTLE).map(|b| <[f32; BOTTLE]>::try_from(b).unwrap()));
    }

    /// the view they are dealt in from here on
    pub fn see(&mut self, view: &View) {
        self.view = view.clone();
        self.size = view.size();
    }

    /// Dealt to the lists as they are seen from `eye` (in the frame they were laid in), nearest first. Called again as the eye goes
    /// nearer or further than `step` of where they were dealt last, without laying them again.
    pub fn deal(&mut self, eye: [f32; 3]) {
        self.undeal();
        // which way each 32nd of a turn looks out from a fridge
        let out_of: [[f32; 2]; 32] = std::array::from_fn(|k| (k as f32 / 32.0 * std::f32::consts::TAU).sin_cos()).map(|(s, c)| [s, -c]);
        for b in &self.all {
            self.nearest = self.nearest.min((0..3).map(|c| (b[c] - eye[c]).powi(2)).sum::<f32>());
        }
        for l in &self.lumps {
            self.nearest = self.nearest.min((0..3).map(|c| (l[c] - eye[c]).powi(2)).sum::<f32>());
        }
        self.nearest = self.nearest.sqrt();
        let (slack, near) = (self.step(), self.near * self.size);
        for (i, b) in self.all.iter().enumerate() {
            let flags = b[11] as u32;
            let e = [eye[0] - b[0], eye[1] - b[1], eye[2] - b[2]];
            if flags & 64 != 0 {
                // (a fridge's sides and back are shut: from beside its door or behind it there is nothing to see of them)
                let f = out_of[(b[11].fract() * 32.0) as usize & 31];
                if f[0] * e[0] + f[1] * e[2] < 0.02 - slack {
                    continue;
                }
            }
            // (to the nearest place on its own axis: how large its nearest part is seen)
            let (x, y, z, w) = (b[4], b[5], b[6], b[7]);
            let up = [2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)];
            let h = self.needs.get(b[3] as usize).map_or(0.2, |n| n[0]);
            let rise = e[0] * up[0] + e[1] * up[1] + e[2] * up[2];
            let t = rise.clamp(0.0, h);
            let d2 = (0..3).map(|c| (e[c] - up[c] * t).powi(2)).sum::<f32>();
            // (its shadow runs up to twice its height from it)
            if flags & 4 == 0 && d2 < self.feet_to * self.feet_to && self.view.ahead([-e[0], -e[1], -e[2]], 2.2 * h + 0.05 + slack) {
                self.feet.extend_from_slice(b);
            }
            if self.view.ahead(std::array::from_fn(|c| up[c] * 0.5 * h - e[c]), 0.5 * h + 0.12 + slack) {
                let d = d2.sqrt().max(1e-4);
                // (one on a fridge's shelf throws no shadow either, but that shelf hides its foot)
                let steep = (rise - h) / d;
                self.keys.push((d2, d / over(steep).max(if flags & 68 == 4 { under(-rise / d) } else { 1.0 }), round_it(steep), i as u32));
            }
        }
        self.keys.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for &(d2, clear, round, i) in &self.keys {
            let (b, d) = (&self.all[i as usize], d2.sqrt());
            let flags = b[11] as u32;
            let mut k = 0;
            if let Some(n) = self.needs.get(b[3] as usize) {
                let (above, n) = (&n[1 + 2 * MESHES..], &n[1 + if flags & 1 != 0 { MESHES } else { 0 }..][..MESHES]);
                while k + 1 < MESHES && n[k + 1] * near <= clear && above[k + 1] * near * round <= d {
                    k += 1;
                }
            }
            // (behind another on a fridge's shelf, a strip of it is seen between two)
            if flags & 72 == 72 {
                k += 1;
            }
            let from = if d < self.real { 0 } else { MESHES };
            let Some(k) = (from + k.min(MESHES - 1)..from + MESHES).find(|&k| self.out[k].len() < self.room[k] * BOTTLE) else { continue };
            self.out[k].extend_from_slice(b);
            if b[13] > 0.5 {
                let g = if self.real > 0.0 && d >= self.real { 2 } else { (d > GRIP_TO * near) as usize };
                if self.grips[g].len() < GRIPS[g] * BOTTLE {
                    self.grips[g].extend_from_slice(b);
                }
            }
        }
        for l in &self.lumps {
            let e = [l[0] - eye[0], l[1] - eye[1], l[2] - eye[2]];
            let d2 = e.iter().map(|c| c * c).sum::<f32>();
            if d2 < self.ice_to * self.ice_to && self.view.ahead(e, 2.0 * l[3] + slack) {
                self.ice[(d2 > (LUMP_TO * near).powi(2)) as usize].extend_from_slice(l);
            }
        }
    }

    /// what one of the draws holds: the bottles of each of the LISTS; the ice near and further; the handles near, further and plain;
    /// the feet
    pub fn list(&self, k: usize) -> &[f32] {
        debug_assert!(k < LISTS + OTHERS);
        match k {
            _ if k < LISTS => &self.out[k],
            _ if k < LISTS + 2 => &self.ice[k - LISTS],
            _ if k < LISTS + 5 => &self.grips[k - LISTS - 2],
            _ => &self.feet,
        }
    }

    /// the ones laid, as they came
    pub fn bottles(&self) -> Vec<f32> {
        self.all.concat()
    }

    /// how far the eye may go before they are dealt again (m), by the nearest (none: for good)
    pub fn step(&self) -> f32 {
        if self.nearest < f32::INFINITY { (self.nearest * 0.2).clamp(0.12, 1.5) } else { f32::INFINITY }
    }
    /// how far off the nearest was when they were dealt (m)
    pub fn nearest(&self) -> f32 {
        self.nearest
    }
    /// whether a stand this near has its bottles' own feet drawn (their shadows), so its painted ones throw none
    pub fn feet(&self, d: f32) -> bool {
        d < self.feet_to
    }
}
