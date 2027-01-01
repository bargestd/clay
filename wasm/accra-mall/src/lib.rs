//! Chale City Mall made from its plan (tools/mall/plan.py, src/mall/plan.json; docs/research/accra-mall): the walkways, the hall and the court on their
//! slope, every shop's room and front, and the lines a walker meets. Once, at load; nothing here runs in a frame but `Mall::step`.
//! Map axes in (x east, y north, z up), three's out (x, z, -y).
use wasm_bindgen::prelude::*;
pub mod cinema;
pub mod city;
pub mod court;
pub mod doors;
pub mod fields;
pub mod panes;
pub mod fit;
pub mod food;
pub mod front;
pub mod hear;
pub mod home;
pub mod letters;
pub mod lift;
pub mod loose;
pub mod whole;
pub mod market;
pub mod racks;
pub mod shine;
pub mod shops;
pub mod sight;
pub mod solid;
pub mod stock;
pub mod wares;

pub use accra_rooms::{cross, finish, sub, unit, Mesh, P};
use finish::*;

/// the walkways' level at a place: 1 in 28 down the east corridor from the main door's floor to the west wing's, the court flat at the hall's level and
/// eased into what is round it (docs/research/accra-mall: the slope is ours, the two ends are the outside model's)
pub const NORTH: f32 = 1.0; pub const WEST: f32 = -1.95; pub const COURT: f32 = -0.55;
const A0: [f32; 2] = [48.0, 18.0]; const A1: [f32; 2] = [-9.0, -42.0]; const EASE: f32 = 12.0;
/// the louvred entrance's doors stand at the main floor's level, the court a metre and a half under it: the passage goes down between them (1 in 11 at the most)
const DOORS3: [[f32; 2]; 2] = [[-36.1, 38.2], [-42.7, 29.7]]; const RAMP: [f32; 2] = [1.6, 18.6];
fn ramp(x: f32, y: f32) -> f32 { let [a, b] = DOORS3; let d = [b[0] - a[0], b[1] - a[1]]; let t = (((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1])).clamp(0.0, 1.0); 1.0 - ((((a[0] + d[0] * t - x).hypot(a[1] + d[1] * t - y)) - RAMP[0]) / (RAMP[1] - RAMP[0])).clamp(0.0, 1.0) }
fn slope(x: f32, y: f32) -> f32 { let d = [A1[0] - A0[0], A1[1] - A0[1]]; let t = ((x - A0[0]) * d[0] + (y - A0[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]); NORTH + (WEST - NORTH) * t.clamp(0.0, 1.0) }
fn off_ring(r: &[[f32; 2]], x: f32, y: f32) -> f32 {
    let (mut best, mut inside) = (f32::MAX, false);
    for i in 0..r.len() {
        let (a, b) = (r[i], r[(i + 1) % r.len()]);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let t = (((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy).max(1e-9)).clamp(0.0, 1.0);
        let (ex, ey) = (x - a[0] - dx * t, y - a[1] - dy * t);
        best = best.min(ex * ex + ey * ey);
        if (a[1] > y) != (b[1] > y) && x < a[0] + dx * (y - a[1]) / dy { inside = !inside; }
    }
    if inside { 0.0 } else { best.sqrt() }
}

pub struct Unit { pub ring: Vec<[f32; 2]>, pub kinds: Vec<u8>, pub door: i32, pub tris: Vec<f32>, pub z: f32, pub wall: [u8; 3], pub floor: [u8; 3], pub floor_f: u8, pub accent: [u8; 3], pub ink: [u8; 3], pub second: [u8; 3], pub look: front::Look, pub above: [u8; 3], pub up: bool, /** which shop's lettering it has, and which part of a building it is a branch in (`branch`) */ pub word: usize, pub part: u8, /** a branch: as high as it may go (m; 0: the mall's own) */ pub tall: f32 }
impl Unit {
    /// an edge: its ends, its way along, its way out, its length
    pub fn edge(&self, i: usize) -> ([f32; 2], [f32; 2], [f32; 2], [f32; 2], f32) {
        let (a, b) = (self.ring[i], self.ring[(i + 1) % self.ring.len()]);
        let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt().max(1e-4);
        let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
        (a, b, d, [d[1], -d[0]], l)
    }
    fn reflex(&self, i: usize) -> bool { let n = self.ring.len(); let (_, _, d, _, _) = self.edge((i + n - 1) % n); let (_, _, e, _, _) = self.edge(i); d[0] * e[1] - d[1] * e[0] < 0.0 }
    /// the doorway along its edge: from, to
pub fn doorway(&self) -> (f32, f32) { let (_, _, _, _, l) = self.edge(self.door.max(0) as usize); front::doorway(l, self.look) }
}

/// a room's clear height, the walkway's ceiling, the hall's and the court's walls
pub const ROOM: f32 = 3.4; const WAY: f32 = 4.3; pub const HALL: f32 = 8.8; const OPEN: f32 = 5.6; const T: f32 = 0.12;

#[wasm_bindgen]
pub struct Mall { /** its shops stand in another building, each at a level and under a ceiling of its own: none of the mall about them */ pub(crate) branch: bool, /** the parts of it that are looked into now (a bit each) */ pub(crate) open: u8, /** where the ground outside is seen from in here (city.rs) */ pub(crate) outs: Vec<[f32; 4]>, /** the court's clipped plants */ pub(crate) greens: Vec<court::Green>, /** shops behind the walls of the one stood in are drawn too (to compare) */ pub(crate) bare: bool, pub(crate) sight: sight::Sight, pub(crate) units: Vec<Unit>, pub(crate) court: Vec<f32>, pub(crate) hall: Vec<f32>, pub(crate) ways: Vec<f32>, court_ring: Vec<[f32; 2]>, hall_ring: Vec<[f32; 2]>, hall_top: Vec<f32>, tops: Vec<f32>, walls: Vec<f32>, gates: Vec<f32>, lamps: Vec<f32>, shell: Mesh, glass: Mesh, fixed: Vec<front::Fixed>, fronts: Vec<front::Front>, pub(crate) leaves: Vec<doors::Leaf>, words: letters::Letters, pub(crate) mirrored: Vec<usize>, pub(crate) solids: Vec<[f32; 4]>, pub(crate) shell_solids: [usize; 2], /** where one stands to pay, and in which shop */ pub(crate) pays: Vec<(usize, P)>, grid: Vec<Vec<u32>>, pub(crate) upper: cinema::Upper, grid_up: Vec<Vec<u32>>, fitted: Option<fit::Fit>, parts: Vec<fit::Part>, first: usize, pub(crate) stock: stock::Stock, rows: Vec<stock::DrinkRow>, near: stock::Near, pub(crate) racks: racks::Racks, ears: hear::Hear, loose: loose::Loose }
fn pairs(v: &[f32]) -> Vec<[f32; 2]> { v.chunks_exact(2).map(|c| [c[0], c[1]]).collect() }
const CELL: f32 = 4.0; const GX: i32 = 60; const GY: i32 = 64; const OX: f32 = -124.0; const OY: f32 = -112.0;

#[wasm_bindgen]
impl Mall {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::too_many_arguments)]
    pub fn new(court: Vec<f32>, hall: Vec<f32>, ways: Vec<f32>, court_ring: &[f32], hall_ring: &[f32], hall_top: Vec<f32>, tops: Vec<f32>, walls: Vec<f32>, gates: Vec<f32>, lamps: Vec<f32>) -> Mall {
        Mall { branch: false, open: 255, outs: Vec::new(), bare: false, sight: sight::Sight::default(), units: Vec::new(), court, hall, ways, court_ring: pairs(court_ring), hall_ring: pairs(hall_ring), hall_top, tops, walls, gates, lamps, shell: Mesh::default(), glass: Mesh::default(), fixed: Vec::new(), fronts: Vec::new(), leaves: Vec::new(), words: letters::Letters::default(), solids: Vec::new(), shell_solids: [0; 2], pays: Vec::new(), grid: Vec::new(), upper: cinema::Upper::default(), grid_up: Vec::new(), fitted: None, parts: Vec::new(), first: 0, stock: stock::Stock::default(), rows: Vec::new(), near: stock::Near::default(), racks: racks::Racks::default(), mirrored: Vec::new(), ears: hear::Hear::default(), loose: loose::Loose::default(), greens: Vec::new() }
    }
    /// a shop: its ring anticlockwise, what each edge is (0 a wall, 2 its front, 3 its back on a passage), the edge its door is in (-1: none), its floor's
    /// triangles; its wall, its floor and its own colour (0xrrggbb), its floor's finish; its lettering's
    /// two colours and its front (`front::Look`)
    #[allow(clippy::too_many_arguments)]
    pub fn unit(&mut self, ring: &[f32], kinds: Vec<u8>, door: i32, tris: Vec<f32>, wall: u32, floor: u32, floor_f: u8, accent: u32, ink: u32, second: u32, look: &[u8]) {
        let c = |v: u32| [(v >> 16) as u8, (v >> 8) as u8, v as u8];
        let mut u = Unit { ring: pairs(ring), kinds, door, tris, z: WEST, wall: c(wall), floor: c(floor), floor_f, accent: c(accent), ink: c(ink), second: c(second), look: front::Look { kind: look[0], frame: look[1], door: look[2], at: look[3], sign: look[4], head: look[5], over: 0.0 }, above: [232, 230, 224], up: false, word: self.units.len(), part: 0, tall: 0.0 };
        if door >= 0 { let (a, b, _, _, _) = u.edge(door as usize); u.z = self.floor((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5) + 0.015; }
        self.units.push(u);
    }
    /// The last shop is a branch of one of the mall's in another building (the airport's: src/mall/branch.ts): its floor, how high its front may go, whose lettering it has, which part of
    /// that building it is in. None of the mall is made then
    pub fn at_branch(&mut self, z: f32, tall: f32, word: usize, part: u8) { self.branch = true; if let Some(u) = self.units.last_mut() { u.z = z + 0.012; u.tall = tall; u.word = word; u.part = part; u.look.over = tall - 0.05; } }
    /// which parts of that building are looked into (a bit each), before `sight`
    pub fn open_parts(&mut self, on: u8) { self.open = on; }
    /// what a walker meets of its shops: from, to, the floor it stands on (five numbers each)
    pub fn branch_walls(&self) -> Vec<f32> { self.solids.iter().flat_map(|s| [s[0], s[1], s[2], s[3], self.floor((s[0] + s[2]) * 0.5, (s[1] + s[3]) * 0.5)]).collect() }
    /// the last shop's ceiling (0xrrggbb), before `build`
    pub fn ceiling(&mut self, c: u32) { if let Some(u) = self.units.last_mut() { u.above = [(c >> 16) as u8, (c >> 8) as u8, c as u8]; } }
    /// the lettering (tools/mall/letters.py), before `build`
    pub fn letters(&mut self, file: &[u8]) { self.words = letters::Letters::read(file); }
    /// what the shops sell (`stock::Stock::new`), before any is fitted
    pub fn stock(&mut self, items: &[f32], mesh: &[f32]) { self.stock = stock::Stock::new(items, mesh); }
    pub fn floor(&self, x: f32, y: f32) -> f32 {
        if self.branch { return self.units.iter().map(|u| (off_ring(&u.ring, x, y), u.z)).min_by(|a, b| a.0.total_cmp(&b.0)).map_or(0.0, |u| u.1); }
        let o = off_ring(&self.court_ring, x, y);
        let s = slope(x, y);
        let l = if o >= EASE { s } else { let k = o / EASE; COURT + (s - COURT) * k };
        l + (NORTH - l) * ramp(x, y)
    }
    pub fn unit_level(&self, i: usize) -> f32 { self.units[i].z }
    /// everything but what is in the shops; how many triangles
    pub fn build(&mut self) -> usize {
        let (mut m, mut g) = (Mesh::default(), Mesh::default());
        let mut solids: Vec<[f32; 4]> = Vec::new(); let (mut fronts, mut leaves) = (Vec::new(), Vec::new());
        let (white, warm, slate) = ([232, 230, 224], [214, 205, 190], [74, 72, 70]);
        // ---- the floors and ceilings, cut to 2 m so they follow the slope
        let has_up = self.units.iter().any(|u| u.up);
        let lay = |m: &mut Mesh, t: &[f32], col: [u8; 3], f: u8, up: f32, down: bool| for c in t.chunks_exact(6) { let c = [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]]]; if has_up && !down { for c in cinema::round_the_lift(c) { self.pave(m, c, col, f, up, down, 0); } } else { self.pave(m, c, col, f, up, down, 0); } };
        lay(&mut m, &self.ways, [214, 200, 176], WALK, 0.0, false);
        lay(&mut m, &self.hall, [214, 200, 176], WALK, 0.0, false);
        lay(&mut m, &self.court, [140, 129, 116], PAVING, 0.0, false);
        lay(&mut m, &self.tops, white, CEILING, WAY, true);
        // (the hall's ceiling is level, and over the whole of it)
        let top = COURT + HALL;
        for t in self.hall_top.chunks_exact(6) { let q = if has_up { cinema::over_hall(t) } else { t.chunks_exact(2).map(|c| [c[0], c[1]]).collect() }; for t in q.chunks_exact(3) { m.tri([t[2][0], t[2][1], top], [t[1][0], t[1][1], top], [t[0][0], t[0][1], top], white, PAINT); } }
        // ---- walls: a strip from the floor (less a little) up, on the walkway's side
        let strip = |m: &mut Mesh, a: [f32; 2], b: [f32; 2], lo: f32, hi: f32, col: [u8; 3], f: u8| {
            let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
            let n = (l / 2.0).ceil().max(1.0) as usize;
            for i in 0..n {
                let p = |t: f32| [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
                let (p, q) = (p(i as f32 / n as f32), p((i + 1) as f32 / n as f32));
                let (zp, zq) = (self.floor(p[0], p[1]), self.floor(q[0], q[1]));
                m.quad([[p[0], p[1], zp + lo], [q[0], q[1], zq + lo], [q[0], q[1], zq + hi], [p[0], p[1], zp + hi]], col, f);
            }
        };
        let mut gates = Vec::new(); let mut fixed: Vec<front::Fixed> = Vec::new();
        let open = |x: f32, y: f32| off_ring(&self.court_ring, x, y) < 9.0 && off_ring(&self.hall_ring, x, y) > 0.3;
        for w in self.walls.chunks_exact(4) {
            let (a, b) = ([w[0], w[1]], [w[2], w[3]]);
            // (seats along a blank wall, where there is the length for them and a lamp over them: not behind the shops)
            let l = (b[0] - a[0]).hypot(b[1] - a[1]); let c = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]; let lit = self.lamps.chunks_exact(2).any(|q| (q[0] - c[0]).hypot(q[1] - c[1]) < 6.0); let n = if lit { ((l - 0.4) / 3.0) as usize } else { 0 }; let (d, side) = ([(b[0] - a[0]) / l, (b[1] - a[1]) / l], home::SIZE[home::SEATS - home::BED_QUILT]);
            for i in 0..n { let t = l * (i as f32 + 0.5) / n as f32; let into = |t: f32, k: f32| [a[0] + d[0] * t - d[1] * k, a[1] + d[1] * t + d[0] * k]; let c = into(t, side[2] * 0.5 + 0.05); fixed.push((home::SEATS, front::faces([c[0], c[1], self.floor(c[0], c[1])], [-d[1], d[0]], [1.0; 3])));
                let (p, q) = (into(t - side[0] * 0.5, side[2] + 0.05), into(t + side[0] * 0.5, side[2] + 0.05)); let (e, f) = (into(t - side[0] * 0.5, 0.0), into(t + side[0] * 0.5, 0.0)); for s in [(e, p), (p, q), (q, f)] { solids.push([s.0[0], s.0[1], s.1[0], s.1[1]]); } }
            strip(&mut m, b, a, -0.05, 0.12, slate, METAL); strip(&mut m, b, a, 0.12, if open((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5) { OPEN } else { WAY }, warm, PAINT);
            solids.push([a[0], a[1], b[0], b[1]]);
        }
        // the ways out: the same aluminium as the shops', a pair that slides in the middle
        for w in self.gates.chunks_exact(4) {
            let (a, b) = ([w[0], w[1]], [w[2], w[3]]); let (za, zb) = (self.floor(a[0], a[1]), self.floor(b[0], b[1]));
            let u = Unit { ring: vec![a, b], kinds: vec![2, 2], door: 0, tris: vec![], z: self.floor((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5), wall: warm, floor: white, floor_f: TILE, accent: slate, ink: white, second: white, look: front::Look { kind: front::FULL, door: front::SLIDE, sign: front::UNSIGNED, ..front::Look::default() }, above: white, up: false, word: 999, part: 0, tall: 0.0 };
            let mut f = front::Front::default(); front::front(&u, 999, 0, &self.words, za.min(zb) - 0.05, za.max(zb) + WAY, &mut f, &mut leaves, &mut solids);
            g.add(&f.glass); f.glass = Mesh::default(); gates.push(f);
        }
        // the hall's walls over the walkways' ceilings
        for i in 0..self.hall_ring.len() {
            let (a, b) = (self.hall_ring[i], self.hall_ring[(i + 1) % self.hall_ring.len()]);
            let n = (((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt() / 2.0).ceil() as usize;
            for k in 0..n {
                let p = |t: f32| { let (x, y) = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); [x, y, self.floor(x, y) + WAY - 0.02] };
                let (p, q) = (p(k as f32 / n as f32), p((k + 1) as f32 / n as f32));
                if has_up && cinema::in_block((p[0] + q[0]) * 0.5, (p[1] + q[1]) * 0.5) { continue; }
                let (p1, q1) = ([p[0], p[1], top], [q[0], q[1], top]);
                m.quad([q, p, p1, q1], warm, PAINT);
            }
        }
        // the court: the roof's edge round it, inside and out, and the posts that hold it
        for i in 0..self.court_ring.len() {
            let (a, b) = (self.court_ring[i], self.court_ring[(i + 1) % self.court_ring.len()]);
            let l = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt(); let d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
            let at = |t: f32, o: f32, z: f32| -> P { let (x, y) = (a[0] + d[0] * t + d[1] * o, a[1] + d[1] * t - d[0] * o); [x, y, self.floor(x, y) + z] };
            // (a white board along the roof's edge, a grey gutter over it, the cream wall behind: the video's)
            m.block(at(l * 0.5, 0.15, WAY - 0.35), d, l + 0.3, 0.3, 0.62, [236, 235, 230], PAINT);
            m.block(at(l * 0.5, 0.07, WAY + 0.27), d, l + 0.56, 0.46, 0.13, [128, 131, 133], METAL);
            m.block(at(l * 0.5, 0.19, WAY + 0.40), d, l + 0.3, 0.26, 0.85, [222, 210, 178], PAINT);
        }
        for (p, d) in self.court_posts() { court::pillar(&mut m, p, d); for e in court::round(p, d, court::PILLAR * 0.5 + 0.015) { solids.push(e); } }
        // ---- the shops
        let mut up_solids: Vec<[f32; 4]> = Vec::new();
        for (ui, u) in self.units.iter().enumerate() {
            let z = u.z; let mut made = front::Front::default();
            // (the cinema makes its own rooms)
            if u.up && u.kinds.iter().all(|&k| k != 2) { fronts.push(made); continue; }
            for t in u.tris.chunks_exact(6) {
                m.tri([t[0], t[1], z], [t[2], t[3], z], [t[4], t[5], z], u.floor, u.floor_f);
                m.tri([t[4], t[5], z + ROOM], [t[2], t[3], z + ROOM], [t[0], t[1], z + ROOM], u.above, if u.above[1] > 200 { CEILING } else { PAINT });
            }
            for i in 0..u.ring.len() {
                let (a, b, d, o, l) = u.edge(i);
                let at = |t: f32, out: f32, h: f32| -> P { [a[0] + d[0] * t + o[0] * out, a[1] + d[1] * t + o[1] * out, h] };
                let k = u.kinds[i];
                let (e0, e1) = (if u.reflex(i) { -T } else { 0.0 }, l + if u.reflex((i + 1) % u.ring.len()) { T } else { 0.0 });
                let mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
                let top = if open(mid[0], mid[1]) { OPEN } else { WAY };
                if k != 2 {
                    // its inside face, and the passage's side
                    m.quad([at(e1, -T, z), at(e0, -T, z), at(e0, -T, z + ROOM), at(e1, -T, z + ROOM)], u.wall, PAINT);
                    m.quad([at(e1, -T + 0.012, z), at(e0, -T + 0.012, z), at(e0, -T - 0.0, z + 0.1), at(e1, -T, z + 0.1)], slate, PAINT);
                    if u.up { up_solids.push([a[0], a[1], b[0], b[1]]); continue; }
                    if !self.branch { strip(&mut m, a, b, -0.05, 0.12, slate, METAL); strip(&mut m, a, b, 0.12, top, warm, PAINT); }
                    solids.push([a[0], a[1], b[0], b[1]]);
                    continue;
                }
                if u.up { front::front(u, ui, i, &self.words, z - 0.05, cinema::ROOF, &mut made, &mut leaves, &mut up_solids); continue; }
                if self.branch { let n = leaves.len(); front::front(u, u.word, i, &self.words, z - 0.05, z + u.tall, &mut made, &mut leaves, &mut solids); for l in &mut leaves[n..] { l.shop = ui as _; } continue; }
                self.step_face(&mut m, u, i, slate);
                let (fa, fb) = (self.floor(a[0], a[1]), self.floor(b[0], b[1]));
                front::front(u, ui, i, &self.words, fa.min(fb).min(z) - 0.05, fa.max(fb).max(z) + top, &mut made, &mut leaves, &mut solids);
                // the slot of light in the walkway's ceiling, a hand's breadth of black air grille beside it
                if top == WAY && l > 1.5 { let n = (l / 2.0).ceil() as usize; for k in 0..n {
                    let q = |t: f32, out: f32, h: f32| -> P { let (x, y) = (a[0] + d[0] * t + o[0] * out, a[1] + d[1] * t + o[1] * out); [x, y, self.floor(x, y) + WAY - h] };
                    let (s, e) = (l * k as f32 / n as f32, l * (k + 1) as f32 / n as f32); let c = q((s + e) * 0.5, 1.5, 0.0); if off_ring(&self.hall_ring, c[0], c[1]) < 0.4 || self.unit_at(c[0], c[1]) >= 0 { continue; }
                    for (from, to, h, c, f) in [(1.36, 1.64, 0.012, [206, 206, 204], PAINT), (1.42, 1.58, 0.016, [236, 243, 255], LAMP), (0.98, 1.1, 0.012, [22, 22, 24], PAINT)] { m.quad([q(s, to, h), q(e, to, h), q(e, from, h), q(s, from, h)], c, f); }
                } }
            }
            g.add(&made.glass); made.glass = Mesh::default(); fronts.push(made);
        }
        fronts.extend(gates);
        // ---- upstairs: its gallery goes with the shell, the rest is drawn by itself
        if has_up { let sign = self.units.iter().rposition(|u| u.up).unwrap_or(0); let mut u = cinema::make(&self.words, sign, self.foot()); m.add(&std::mem::take(&mut u.parts[0])); g.add(&std::mem::take(&mut u.panes[0])); solids.extend(&u.ground); u.solids.extend(up_solids); leaves.extend(cinema::leaves()); leaves.append(&mut u.leaves); fixed.append(&mut u.fixed); self.upper = u; }
        // ---- the walkways' downlights
        for c in self.lamps.chunks_exact(2) { let h = self.floor(c[0], c[1]) + WAY - 0.012; disc(&mut m, [c[0], c[1], h], 0.19, [220, 222, 224], METAL, 0.0); disc(&mut m, [c[0], c[1], h - 0.004], 0.15, [255, 246, 230], LAMP, 0.0); }
        let n = m.idx.len() / 3 + g.idx.len() / 3;
        self.shell = m; self.glass = g; for f in fronts.iter_mut() { fixed.append(&mut f.fixed); } self.fixed = fixed; self.fronts = fronts; self.leaves = leaves; self.shell_solids = [solids.len(), self.upper.solids.len()]; self.solids = solids;
        self.file(); self.outs = self.outs();
        n
    }
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn pave(&self, m: &mut Mesh, t: [[f32; 2]; 3], col: [u8; 3], f: u8, up: f32, down: bool, depth: u32) {
        let d = |a: [f32; 2], b: [f32; 2]| (a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2);
        let e = [d(t[0], t[1]), d(t[1], t[2]), d(t[2], t[0])];
        let k = if e[0] >= e[1] && e[0] >= e[2] { 0 } else if e[1] >= e[2] { 1 } else { 2 };
        if e[k] > 9.0 && depth < 24 {
            let (a, b, c) = (t[k], t[(k + 1) % 3], t[(k + 2) % 3]);
            let q = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
            self.pave(m, [a, q, c], col, f, up, down, depth + 1); self.pave(m, [q, b, c], col, f, up, down, depth + 1);
            return;
        }
        let v = t.map(|p| [p[0], p[1], self.floor(p[0], p[1]) + up]);
        if down { m.tri(v[2], v[1], v[0], col, f) } else { m.tri(v[0], v[1], v[2], col, f) }
    }
    /// the upright between a shop's floor and the walkway along its front: the one is level, the other slopes. A walkway that stands higher shows its edge inside, on a skirting; a
    /// lower one the shop's slab outside. (Without it one looked in under the floor, at the ground outside)
    fn step_face(&self, m: &mut Mesh, u: &Unit, i: usize, slate: [u8; 3]) {
        // (a little over and under: the floors are laid in lengths of 3 m, this in halves)
        const LAP: f32 = 0.03; let (a, _, d, _, l) = u.edge(i); let n = (l / 0.5).ceil().max(1.0) as usize;
        let at = |t: f32| { let (x, y) = (a[0] + d[0] * t, a[1] + d[1] * t); (x, y, self.floor(x, y)) };
        for k in 0..n {
            let (p, q) = (at(l * k as f32 / n as f32), at(l * (k + 1) as f32 / n as f32));
            // (`face`: from one height to another at either end, seen from inside or out)
            let mut face = |lo: [f32; 2], hi: [f32; 2], inside: bool, c: [u8; 3], f: u8| if hi[0] > lo[0] || hi[1] > lo[1] { let v = [[p.0, p.1, lo[0]], [q.0, q.1, lo[1]], [q.0, q.1, hi[1].max(lo[1])], [p.0, p.1, hi[0].max(lo[0])]]; m.quad(if inside { [v[1], v[0], v[3], v[2]] } else { v }, c, f); };
            let (z, foot) = (u.z - LAP, u.z + 0.12); let up = |h: f32| (h + if h > u.z { LAP } else { 0.0 }).max(z);
            if p.2 > u.z || q.2 > u.z { face([z; 2], [up(p.2).min(foot), up(q.2).min(foot)], true, slate, PAINT); face([foot; 2], [up(p.2).max(foot), up(q.2).max(foot)], true, u.wall, PAINT); }
            if p.2 < u.z || q.2 < u.z { face([p.2.min(u.z) - LAP, q.2.min(u.z) - LAP], [u.z; 2], false, slate, PAINT); }
        }
    }
    pub(crate) fn file(&mut self) { self.grid = Mall::filed(&self.solids); self.grid_up = Mall::filed(&self.upper.solids); }
    fn filed(solids: &[[f32; 4]]) -> Vec<Vec<u32>> {
        let mut grid = vec![Vec::new(); (GX * GY) as usize];
        for (i, s) in solids.iter().enumerate() {
            let c = |v: f32, o: f32, n: i32| (((v - o) / CELL) as i32).clamp(0, n - 1);
            for y in c(s[1].min(s[3]) - 0.6, OY, GY)..=c(s[1].max(s[3]) + 0.6, OY, GY) { for x in c(s[0].min(s[2]) - 0.6, OX, GX)..=c(s[0].max(s[2]) + 0.6, OX, GX) { grid[(y * GX + x) as usize].push(i as u32); } }
        }
        grid
    }
    /// a walker of half a width `r` from one place (east, north, the level they stand at) by a step, kept off the walls of the storey they are on: where they
    /// are, their level, the shop they are in (-1: none)
    pub fn step(&self, x: f32, y: f32, z: f32, dx: f32, dy: f32, r: f32) -> Vec<f32> {
        let n = ((dx * dx + dy * dy).sqrt() / (r * 0.5)).ceil().max(1.0);
        let (mut x, mut y, mut z) = (x, y, z);
        for _ in 0..n as usize {
            let (grid, solids) = if z > cinema::HALF { (&self.grid_up, &self.upper.solids) } else { (&self.grid, &self.solids) };
            x += dx / n; y += dy / n;
            for _ in 0..3 {
                let (cx, cy) = (((x - OX) / CELL) as i32, ((y - OY) / CELL) as i32);
                if cx < 0 || cy < 0 || cx >= GX || cy >= GY { break; }
                for &i in &grid[(cy * GX + cx) as usize] {
                    let s = solids[i as usize];
                    let (ex, ey) = (s[2] - s[0], s[3] - s[1]);
                    let t = (((x - s[0]) * ex + (y - s[1]) * ey) / (ex * ex + ey * ey).max(1e-9)).clamp(0.0, 1.0);
                    let (px, py) = (x - s[0] - ex * t, y - s[1] - ey * t);
                    let l = (px * px + py * py).sqrt();
                    if l < r && l > 1e-6 { x += px / l * (r - l); y += py / l * (r - l); }
                }
            }
            // (a sliding pair not open yet; a leaf on a spring gives way: doors.rs)
            for l in self.leaves.iter() {
                if !l.slides || (l.o[2] - z).abs() > 1.5 || (l.o[0] - x).abs() > 4.0 || (l.o[1] - y).abs() > 4.0 { continue; }
                let s = l.line(); let (ex, ey) = (s[2] - s[0], s[3] - s[1]); let t = (((x - s[0]) * ex + (y - s[1]) * ey) / (ex * ex + ey * ey).max(1e-9)).clamp(0.0, 1.0); let (px, py) = (x - s[0] - ex * t, y - s[1] - ey * t); let k = px.hypot(py);
                if k < r && k > 1e-6 { x += px / k * (r - k); y += py / k * (r - k); }
            }
            z = self.level(x, y, z);
        }
        let u = self.shop_at(x, y, z);
        vec![x, y, if u >= 0 && z < cinema::HALF { self.units[u as usize].z } else { z }, u as f32]
    }
    /// a shop's ceiling lamps, on a grid square to its door: at most about sixteen however large it is (east, north, up)
    pub fn hall_lamps(&self, i: usize) -> Vec<f32> { if shops::is_hall(&self.units[i], 26) { shops::bank::lamps(&self.units[i]) } else { Vec::new() } }
    pub fn shop_lamps(&self, i: usize) -> Vec<f32> {
        let u = &self.units[i]; if i == front::BUREAU && !self.branch { return shops::bank::bureau_lamps(u); }
        let (_, _, d, o, _) = u.edge(u.door.max(0) as usize);
        let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]);
        for p in &u.ring { let q = [p[0] * d[0] + p[1] * d[1], p[0] * o[0] + p[1] * o[1]]; for k in 0..2 { lo[k] = lo[k].min(q[k]); hi[k] = hi[k].max(q[k]); } }
        let area = (hi[0] - lo[0]) * (hi[1] - lo[1]);
        let gap = (area.sqrt() / 4.0).clamp(2.8, 5.2);
        let n = [0, 1].map(|k| ((hi[k] - lo[k]) / gap).round().max(1.0) as usize);
        let mut v = Vec::new();
        for a in 0..n[0] { for b in 0..n[1] {
            let (s, t) = (lo[0] + (hi[0] - lo[0]) * (a as f32 + 0.5) / n[0] as f32, lo[1] + (hi[1] - lo[1]) * (b as f32 + 0.5) / n[1] as f32);
            let (x, y) = (d[0] * s + o[0] * t, d[1] * s + o[1] * t);
            if off_ring(&u.ring, x, y) == 0.0 { v.extend([x, y, u.z + ROOM]); }
        } }
        v
    }
    /// a shop's door: its middle and the way out of it
    pub fn door_of(&self, i: usize) -> Vec<f32> { let u = &self.units[i]; let (a, _, d, o, _) = u.edge(u.door.max(0) as usize); let (s, e) = u.doorway(); let t = (s + e) * 0.5; vec![a[0] + d[0] * t, a[1] + d[1] * t, o[0], o[1]] }
    /// where one stands having just come in to a shop, and the way that shows the most of it: east, north, level, turn (degrees from north). Clear of what
    /// stands there; empty for a shop with no room to stand
    pub fn arrive(&self, i: usize) -> Vec<f32> {
        let u = &self.units[i]; let d = self.door_of(i); let (inn, along) = ([-d[2], -d[3]], [d[3], -d[2]]);
        let solids = if u.up { &self.upper.solids } else { &self.solids };
        let (mut lo, mut hi) = ([f32::MAX; 2], [f32::MIN; 2]); for p in &u.ring { for k in 0..2 { lo[k] = lo[k].min(p[k]); hi[k] = hi[k].max(p[k]); } }
        let near: Vec<[f32; 4]> = solids.iter().filter(|s| s[0].min(s[2]) < hi[0] + 1.0 && s[0].max(s[2]) > lo[0] - 1.0 && s[1].min(s[3]) < hi[1] + 1.0 && s[1].max(s[3]) > lo[1] - 1.0).copied().collect();
        let clear = |x: f32, y: f32| near.iter().map(|s| { let (ex, ey) = (s[2] - s[0], s[3] - s[1]); let t = (((x - s[0]) * ex + (y - s[1]) * ey) / (ex * ex + ey * ey).max(1e-9)).clamp(0.0, 1.0); (x - s[0] - ex * t).hypot(y - s[1] - ey * t) }).fold(f32::MAX, f32::min);
        // (spread out from the doorway over spots a walker fits in: never behind a counter one cannot get round to)
        const W: i32 = 61; const D: i32 = 48; const S: f32 = 0.15; let at = |a: i32, b: i32| { let (n, w) = (a as f32 * S, (b - W / 2) as f32 * S); (n, w, d[0] + inn[0] * n + along[0] * w, d[1] + inn[1] * n + along[1] * w) };
        let mut seen = vec![false; (W * D) as usize]; let mut next = std::collections::VecDeque::from([(0i32, W / 2)]); seen[(W / 2) as usize] = true; let mut best = (f32::MAX, [0.0f32; 2]);
        while let Some((a, b)) = next.pop_front() {
            let (n, w, x, y) = at(a, b); let c = clear(x, y);
            if n > 0.8 && c > 0.36 && self.shop_at(x, y, if u.up { cinema::UP } else { u.z }) == i as i32 { let cost = (n - 1.5).abs() + w.abs() * 0.7 + (0.7 - c).max(0.0) * 2.0; if cost < best.0 { best = (cost, [x, y]); } }
            for (p, q) in [(a + 1, b), (a - 1, b), (a, b + 1), (a, b - 1)] { if p < 0 || q < 0 || p >= D || q >= W || seen[(p * W + q) as usize] { continue; } let (_, _, x, y) = at(p, q); if p > 0 && clear(x, y) < 0.3 { continue; } if p == 0 { continue; } seen[(p * W + q) as usize] = true; next.push_back((p, q)); }
        }
        // (its door stands shut in the walls, or its way in is wider than a door: the nearest clear spot to it)
        if best.0 == f32::MAX { for a in 1..D { for b in 0..W { let (n, w, x, y) = at(a, b); let c = clear(x, y); let cost = (n - 1.5).abs() + w.abs() * 0.7; if cost < best.0 && c > 0.36 && self.shop_at(x, y, if u.up { cinema::UP } else { u.z }) == i as i32 { best = (cost, [x, y]); } } } }
        if best.0 == f32::MAX { return vec![]; }
        // (how far one sees to the shop's walls each way, over a fan of it: a counter is looked over, and out of the window is no view of the shop)
        let [x, y] = best.1; let far = |a: f32| { let (s, c) = a.sin_cos(); (0..u.ring.len()).fold((40.0f32, false), |f, k| { let (l, m, _, _, _) = u.edge(k); let (ex, ey) = (m[0] - l[0], m[1] - l[1]); let det = s * ey - c * ex; if det.abs() < 1e-6 { return f; }
            let (px, py) = (l[0] - x, l[1] - y); let (t, q) = ((px * ey - py * ex) / det, (px * c - py * s) / det); if t > 0.0 && t < f.0 && (0.0..=1.0).contains(&q) { (t, u.kinds[k] == 2) } else { f } }) };
        let into = inn[0].atan2(inn[1]); let turn = (-7..=7).map(|k| { let a = into + k as f32 * 0.14; ((-4..=4).map(|j| { let (t, glass) = far(a + j as f32 * 0.12); if glass { 0.0 } else { t.min(14.0) } }).sum::<f32>() - (k as f32).abs() * 1.4, a) }).max_by(|a, b| a.0.total_cmp(&b.0)).unwrap().1;
        vec![x, y, if u.up { self.level(x, y, cinema::UP) } else { u.z }, turn.to_degrees().rem_euclid(360.0)]
    }
    /// the shop a place at a level is in, or -1
    pub fn shop_at(&self, x: f32, y: f32, z: f32) -> i32 { if self.branch { let i = self.unit_at(x, y); return if i >= 0 && (self.units[i as usize].z - z).abs() < 2.5 { i } else { -1 }; } if z < cinema::HALF { return self.unit_at(x, y); } let p = self.part_at(x, y, z); if p == 1 { return -1; } self.units.iter().position(|u| u.up && (p == 3) == u.kinds.contains(&2)).map_or(-1, |i| i as i32) }
    /// the ground floor's shop a place is in, or -1
    pub fn unit_at(&self, x: f32, y: f32) -> i32 { self.units.iter().position(|u| !u.up && off_ring(&u.ring, x, y) == 0.0).map_or(-1, |i| i as i32) }
    pub fn positions(&self, glass: bool) -> Vec<f32> { if glass { self.glass.pos.clone() } else { self.shell.pos.clone() } }
    pub fn normals(&self, glass: bool) -> Vec<i8> { if glass { self.glass.nrm.clone() } else { self.shell.nrm.clone() } }
    pub fn colours(&self, glass: bool) -> Vec<u8> { if glass { self.glass.col.clone() } else { self.shell.col.clone() } }
    pub fn index(&self, glass: bool) -> Vec<u32> { if glass { self.glass.idx.clone() } else { self.shell.idx.clone() } }
    /// the shops' fronts then the mall's own ways out
    pub fn fronts(&self) -> usize { self.fronts.len() }
    /// how high a shop's glass goes
    pub fn front_top(&self, i: usize) -> f32 { front::top(self.units[i].look) }
}
pub fn disc(m: &mut Mesh, c: P, r: f32, col: [u8; 3], f: u8, _t: f32) {
    let n = 14; let at = |i: usize| { let a = i as f32 / n as f32 * std::f32::consts::TAU; [c[0] + a.cos() * r, c[1] + a.sin() * r, c[2]] };
    for i in 0..n { m.tri(c, at(i + 1), at(i), col, f); }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    pub(crate) fn small(look: &[u8; 6]) -> Mall {
        let mut m = Mall::new(vec![], vec![], vec![0., 0., 20., 0., 20., 8., 0., 0., 20., 8., 0., 8.], &[-300., 0., -299., 0., -299., 1.], &[-400., 0., -399., 0., -399., 1.], vec![], vec![], vec![], vec![], vec![]);
        m.unit(&[0., -10., 10., -10., 10., 0., 0., 0.], vec![0, 0, 2, 0], 2, vec![0., -10., 10., -10., 10., 0., 0., -10., 10., 0., 0., 0.], 0xffffff, 0xffffff, 1, 0xff0000, 0, 0, look);
        m.build(); m
    }
    #[test]
    fn a_walker_goes_in_by_the_door_and_not_through_the_glass() {
        let m = small(&[1, 0, 0, 0, 0, 1]);
        assert!(m.step(5.0, 3.0, 0.0, 0.0, -6.0, 0.3)[1] < -2.0, "the doorway is open");
        assert!(m.step(1.5, 3.0, 0.0, 0.0, -6.0, 0.3)[1] > 0.1, "the glass is not");
        assert!(m.step(5.0, -8.0, 0.0, 0.0, -6.0, 0.3)[1] > -9.8, "nor the back wall");
        assert_eq!(m.unit_at(5.0, -5.0), 0); assert_eq!(m.unit_at(5.0, 4.0), -1);
    }
    #[test]
    fn one_arrives_inside_the_door_looking_in() {
        let m = small(&[1, 0, 0, 0, 0, 1]); let a = m.arrive(0);
        assert_eq!(m.unit_at(a[0], a[1]), 0); assert!(a[1] > -3.0, "near the door {a:?}"); assert!((a[3] - 180.0).abs() < 70.0, "looking in {a:?}");
        let b = m.step(a[0], a[1], a[2], 0.0, 0.0, 0.3); assert!((a[0] - b[0]).hypot(a[1] - b[1]) < 1e-3, "clear of the walls");
    }
    /// along a shop's front nothing is open between its floor and the walkway's, whichever is the higher
    #[test]
    fn no_step_along_a_front_is_open() {
        let m = small(&[1, 0, 0, 0, 0, 1]); let z = m.unit_level(0); let (mut over, mut under) = (0, 0); let s = &m.shell;
        let v = |i: u32| -> P { let i = i as usize * 3; [s.pos[i], s.pos[i + 1], s.pos[i + 2]] };
        for k in 1..100 { let x = k as f32 * 0.1; let f = m.floor(x, 0.0); let h = (f + z) * 0.5; if (f - z).abs() < 0.02 { continue; }
            if f > z { over += 1 } else { under += 1 } let way = if f > z { 1.0f32 } else { -1.0 };
            // (looked at level, from the lower side; positions are in three's axes: x, z, -y)
            let seen = s.idx.chunks_exact(3).any(|t| { let q = [v(t[0]), v(t[1]), v(t[2])]; let e = q.map(|p| [p[0] - x, p[1] - h]); let w = |a: [f32; 2], b: [f32; 2]| a[0] * b[1] - a[1] * b[0]; let c = [w(e[0], e[1]), w(e[1], e[2]), w(e[2], e[0])];
                q.iter().all(|p| p[2].abs() < 0.2) && c.iter().all(|c| c * way > 0.0) });
            let seen = seen || s.idx.chunks_exact(3).any(|t| { let q = [v(t[0]), v(t[1]), v(t[2])]; let e = q.map(|p| [p[0] - x - 0.013, p[1] - h]); let w = |a: [f32; 2], b: [f32; 2]| a[0] * b[1] - a[1] * b[0]; let c = [w(e[0], e[1]), w(e[1], e[2]), w(e[2], e[0])]; q.iter().all(|p| p[2].abs() < 0.2) && c.iter().all(|c| c * way > 0.0) });
            assert!(seen, "open at {x}: walkway {f}, shop {z}"); }
        assert!(over > 5 && under > 5, "{over} {under}: the slope runs along it");
    }
    #[test]
    fn the_level_goes_down_evenly_and_a_shop_meets_it_at_its_door() {
        let m = small(&[1, 0, 0, 0, 0, 1]);
        assert!((m.floor(48.0, 60.0) - NORTH).abs() < 1e-4 && (m.floor(-60.0, -30.0) - WEST).abs() < 1e-4);
        let (a, b) = (m.floor(20.0, -12.0), m.floor(19.31, -12.72)); assert!((a - b - 1.0 / 28.0).abs() < 0.003, "{}", a - b);
        assert!((m.unit_level(0) - m.floor(5.0, 0.0) - 0.015).abs() < 1e-4);
    }
    /// a branch in another building: at its own floor, nothing of it over its ceiling, none of the mall about it, out of sight with the part it is in
    #[test]
    fn a_branch_keeps_under_its_ceiling() {
        for look in [[1u8, 0, 0, 0, 0, 1], [0, 1, 2, 0, 0, 0], [3, 1, 2, 0, 0, 1], [5, 3, 4, 0, 1, 3], [6, 1, 2, 0, 2, 4], [4, 0, 0, 0, 0, 2], [7, 0, 1, 1, 0, 1], [2, 2, 1, 0, 3, 5]] { for (z, tall) in [(-7.5f32, 2.9f32), (5.05, 3.25), (0.0, 3.6)] {
            let n: Vec<f32> = vec![]; let mut m = Mall::new(n.clone(), n.clone(), n.clone(), &[], &[], n.clone(), n.clone(), n.clone(), n.clone(), n);
            m.unit(&[0., -8., 8., -8., 8., 0., 0., 0.], vec![0, 0, 2, 0], 2, vec![0., -8., 8., -8., 8., 0., 0., -8., 8., 0., 0., 0.], 0xffffff, 0xffffff, 1, 0xff0000, 0, 0, &look); m.at_branch(z, tall, 24, 1); m.build();
            for f in &m.fronts { for (_, y) in [&f.near, &f.far].iter().flat_map(|q| q.pos.chunks_exact(3).filter(|p| p[2] < 0.05).map(|p| (p[0], p[1]))) { assert!(y > z - 0.1 && y < z + tall + 0.02, "{look:?} at {z}: {y}"); } }
            assert!((m.unit_level(0) - z).abs() < 0.05 && m.shop_at(4.0, -4.0, z) == 0 && m.branch_walls().chunks_exact(5).all(|w| (w[4] - z).abs() < 0.05));
            m.open_parts(1); m.sight(4.0, 3.0, z, 0.0, -1.0, 0.0, 0.8, 0.5); assert!(m.sights().iter().all(|&v| v == 0)); m.open_parts(2); m.sight(4.0, 3.0, z, 0.0, -1.0, 0.0, 0.8, 0.5); assert!(m.sights().iter().all(|&v| v == 1));
            // (from behind it nothing that is in it; turned away from it nothing at all)
            let p = m.parts.len(); m.sight(4.0, -12.0, z, 0.0, 1.0, 0.0, 0.8, 0.5); assert!(m.sights()[..p + 1].iter().all(|&v| v == 0)); m.sight(4.0, 3.0, z, 0.0, 1.0, 0.0, 0.8, 0.5); assert!(m.sights().iter().all(|&v| v == 0)); } }
    }
}
