//! What is for sale, from the city's own stock (tools/mall/goods.py, public/textures/mall_goods.bin): labelled goods by the row, and the things with a mesh of
//! their own (fruit, shoes, clothes, the laptop, the phone). A row is one copy: up to eight across, two deep and a card of a third behind; the shader
//! (src/mall/goodsMaterial.ts) stands each up from its product's sizes and outline. Far off a row, however many levels it is stacked, is one box with its
//! picture repeated.
use super::{fit::{Fit, Rng, Spot}, Mesh};

pub const FAR_ROW: usize = super::wares::PAST;
/// near rows by how a thing is made (goods.py KIND; a roll is a box)
pub const ROW: usize = FAR_ROW + 1; pub const FIRST_MESH: usize = ROW + 5;
const ACROSS: usize = 8;
/// the departments past the eight aisles
pub const CHILL: usize = 8; pub const FROZEN: usize = 9; pub const SPIRITS: usize = 10; pub const HANG: usize = 11; pub const BOXES: usize = 12; pub const PHONES: usize = 13;
pub const TOYS: usize = 14; pub const MAKEUP: usize = 15; pub const MEDS: usize = 16; pub const HAIR: usize = 17; pub const BOOKS: usize = 18; pub const PERFUME: usize = 19; pub const SHOEBOX: usize = 20; pub const SPINES: usize = 21; pub const LEAF: usize = 22; pub const LASH: usize = 23; pub const DEPTS: usize = 24; pub const CARE: usize = 6;
/// the meshes, in the pack's order
pub const FRUITS: usize = 15; pub const SHOES: usize = 15; pub const WEAR: usize = 22; pub const LAPTOP: usize = 32; pub const PHONE: usize = 33; pub const CART: usize = 35; pub const BASKET: usize = 36; pub const PANEL: usize = 37; pub const MONITOR: usize = 38; pub const MONITOR_OFFICE: usize = 39; pub const MONITOR_SALE: usize = 40; pub const WAX_FOLD: usize = 41; pub const WAX_HUNG: usize = 42; pub const WAX_ROLL: usize = 43; pub const HIGHTOP: usize = 44; pub const STOOL: usize = 45;
/// Kobina's three packs (tools/mall/goods_packs.py) and the beach's umbrellas
pub const BENCH: usize = 46; pub const PLANK: usize = 47; pub const DINER: usize = 48; pub const SQUARE: usize = 49; pub const SOFA: usize = 50; pub const LOUNGE: usize = 51; pub const CADDY: usize = 52; pub const BOWL: usize = 53; pub const PLATES: usize = 54; pub const COFFEE: usize = 55; pub const MICRO: usize = 56; pub const SQUEEZE: usize = 57;
pub const DONUT: usize = 58; pub const SUGARED: usize = 59; pub const DANISH: usize = 60; pub const SWIRL: usize = 61; pub const SALAD: usize = 62; pub const ROLLER: usize = 63; pub const PRESS: usize = 64;
/// their adverts: burger, hot dog, hot dog (tall), the coffees, new taste, the prices, iced latte, the ultimate hot dog; how wide and tall
pub const ADS: usize = 65; pub const AD: [[f32; 2]; 8] = [[1.5, 0.79], [1.5, 0.79], [0.9, 1.02], [1.5, 1.04], [0.62, 1.24], [0.62, 1.24], [0.62, 1.24], [0.65, 1.24]];
pub const PARASOL: usize = 73;
/// the street's own: the popcorn machine, its bags, the market's woven basket
pub const POPPER: usize = 76; pub const POPCORN: usize = 77; pub const WOVEN: usize = 78;
/// past the first pack's, the outside models with their look baked (home.rs, tools/mall/homepack.py)
pub const MESHES: usize = super::home::PAST;
pub const PIECES: usize = FIRST_MESH + MESHES;
/// the clothes worn on top, and the trousers (from WEAR)
pub const TOPS: [usize; 8] = [0, 1, 4, 5, 6, 7, 8, 9]; pub const LEGS: [usize; 2] = [2, 3];

#[derive(Clone, Copy)]
pub struct Item { pub w: f32, pub h: f32, pub d: f32, pub pitch: f32, pub kind: u8 }
#[derive(Default)]
pub struct Stock { /// each thing's row among the city's real drinks (-1: none), which the near ones are drawn as (`Mall::near_drinks`)
    pub drink: Vec<i32>, pub items: Vec<Item>, pub depts: Vec<Vec<u8>>, pub mesh: Vec<[f32; 3]> }
impl Stock {
    /// `items`: width, height, depth, pitch, kind, its departments as bits; `mesh`: a mesh's size
    pub fn new(items: &[f32], mesh: &[f32]) -> Stock {
        let mut s = Stock { drink: Vec::new(), items: Vec::new(), depts: vec![Vec::new(); DEPTS], mesh: mesh.chunks_exact(3).map(|c| [c[0], c[1], c[2]]).collect() };
        for (i, c) in items.chunks_exact(6).enumerate() {
            s.items.push(Item { w: c[0], h: c[1], d: c[2], pitch: c[3], kind: c[4] as u8 });
            for (k, d) in s.depts.iter_mut().enumerate() { if (c[5] as u32) >> k & 1 == 1 { d.push(i as u8); } }
        }
        s
    }
    pub(crate) fn pick(&self, dept: usize, r: &mut Rng) -> usize { let d = &self.depts[dept]; d[((r.f() * d.len() as f32) as usize).min(d.len() - 1)] as usize }
    /// a row of one thing, its front at y, in `room` (across, up, deep); stacked where such things are. `most` across
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn row(&self, f: &mut Fit, s: &Spot, x: f32, y: f32, z: f32, i: usize, room: [f32; 3], most: usize, turn: f32, r: &mut Rng) { self.row_of(f, s, x, y, z, i, room, most, turn, false, r); }
    #[allow(clippy::too_many_arguments)]
    fn row_of(&self, f: &mut Fit, s: &Spot, x: f32, y: f32, z: f32, i: usize, room: [f32; 3], most: usize, turn: f32, cold: bool, r: &mut Rng) {
        let q = self.items[i];
        let n = ((room[0] / q.pitch) as usize).clamp(1, ACROSS.min(most));
        let deep = ((room[2] / (q.d + 0.006)) as usize).clamp(1, 3);
        let tall = match q.kind { 1 | 3 => 1, 5 => 4, 0 | 6 => 3, _ => if q.h > 0.16 || q.d < 0.03 { 1 } else { 3 } };
        let up = ((room[1] / q.h) as usize).clamp(1, tall);
        let kind = match q.kind { 4 => 2, 5 => 4, 6 => 1, k => k as usize };
        for l in 0..up { f.lay(ROW + kind, s, x, y, z + l as f32 * q.h, turn, [i as u8, (n | deep << 4 | (up - 1) << 6) as u8, (r.f() * 255.0) as u8, if l > 0 { 0 } else if cold { 254 } else { 255 }]); }
    }
    /// one bay's shelf: two runs, mostly of one thing
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn shelf(&self, f: &mut Fit, s: &Spot, y: f32, z: f32, room: [f32; 2], dept: usize, w: f32, r: &mut Rng) {
        let a = self.pick(dept, r); let b = if r.f() < 0.55 { self.pick(dept, r) } else { a };
        for (x, i) in [(-w * 0.25, a), (w * 0.25, b)] { self.row_of(f, s, x, y, z, i, [w * 0.5 - 0.02, room[0], room[1]], 8, 0.0, dept == CHILL, r); }
    }
    /// a thing with its own mesh, `size` times as large
    #[allow(clippy::too_many_arguments)]
    pub(crate) fn thing(&self, f: &mut Fit, s: &Spot, k: usize, x: f32, y: f32, z: f32, turn: f32, size: f32, c: [u8; 3]) { f.put(FIRST_MESH + k, s, x, y, z, turn, size, c); }
}
/// the copy's colour that has a till's screen show picture `k` (goods.py 'pos': a sale, a cafe's keys, the stock, nobody served); goods.ts picks by the colour
pub const BARE: [u8; 3] = [0, 0, 0];
pub fn shows(k: usize) -> [u8; 3] { [[2, 0, 0], [7, 0, 0], [12, 0, 0], [16, 0, 0]][k & 3] }
/// whether a copy is a row of real drinks: those are not in a lot's own lists near by, but laid from where the eye is
pub(crate) fn is_drink(st: &Stock, k: usize, c: [u8; 4]) -> bool { k <= ROW + 1 && k >= ROW && st.drink.get(c[0] as usize).is_some_and(|&d| d >= 0) }
/// a row of them, and the shop's part it is in (from RACK on: the rack, racks.rs)
pub const RACK: usize = 1 << 24;
pub struct DrinkRow { pub part: usize, pub kind: usize, pub m: [f32; 16], pub c: [u8; 4] }
/// what the last `near_drinks` made: the bottles (wasm/accra-trade drinks.rs BOTTLE floats each), then the rows still painted, tins and bottles
#[derive(Default)]
pub struct Near { /** the water dispenser's bottle among the city's drinks (`keg`), and whether one moved since */ pub keg: [i32; 2], pub stale: bool, pub bottles: Vec<f32>, pub places: [Vec<f32>; 2], pub looks: [Vec<u8>; 2], order: Vec<(f32, u32)> }
const BOTTLE: usize = 16;
fn chance(a: u32, b: u32) -> f32 { let mut h = a.wrapping_mul(0x9E37_79B9) ^ b.wrapping_mul(0x85EB_CA6B); h ^= h >> 15; h = h.wrapping_mul(0x2C1B_3C6D); h ^= h >> 12; h = h.wrapping_mul(0x297A_2D39); h ^= h >> 15; (h >> 8) as f32 / 16_777_216.0 }
/// how a matrix is turned, as a quaternion
fn quat(m: &[f32; 16]) -> [f32; 4] {
    let l = (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]).sqrt().max(1e-6); let e = |r: usize, c: usize| m[c * 4 + r] / l; let t = [e(0, 0), e(1, 1), e(2, 2)];
    let k = (0..3).max_by(|&a, &b| t[a].total_cmp(&t[b])).unwrap(); let w = t[0] + t[1] + t[2];
    if w > t[k] { let s = (w + 1.0).sqrt() * 2.0; return [(e(2, 1) - e(1, 2)) / s, (e(0, 2) - e(2, 0)) / s, (e(1, 0) - e(0, 1)) / s, s * 0.25]; }
    let (i, j) = ((k + 1) % 3, (k + 2) % 3); let s = (1.0 + t[k] - t[i] - t[j]).max(1e-9).sqrt() * 2.0; let mut q = [0.0; 4];
    q[k] = s * 0.25; q[i] = (e(i, k) + e(k, i)) / s; q[j] = (e(j, k) + e(k, j)) / s; q[3] = (e(j, i) - e(i, j)) / s; q
}
impl Near {
    /// A water dispenser's bottle, wherever and however it lies (its matrix), drawn as the drinks are and on the half that is seen; `row`: its two among the city's drinks, upright and
    /// on its neck, by how it was made; how full
    pub fn keg(&mut self, m: &[f32; 16], row: [i32; 2], turned: bool, own: f32) {
        if row[turned as usize] < 0 { return; }
        let q = quat(m); let front = (-m[8].atan2(m[10]) / std::f32::consts::TAU).rem_euclid(1.0).min(0.999); let up = m[5].abs() > 0.9;
        // (under a roof, a pale wall close behind; lying down, or on the dispenser, nothing to stand on; its cap is off there)
        let flags = 18.0 + front + if up && !turned { 0.0 } else { 4.0 } + turned as u8 as f32;
        self.bottles.extend([m[12], m[13], m[14], row[turned as usize] as f32, q[0], q[1], q[2], q[3], if turned { 0.74 } else { 1.0 }, 0.0, own, flags, 0.0, 0.0, 0.0, 0.0]);
    }
    /// From the eye (three's axes): the nearest rows of the parts drawn whole as real bottles, within `reach` m and `most` of them, those within `two` m two
    /// lines deep. A painted row says in its count's top bits how many of its lines are not to be drawn
    #[allow(clippy::too_many_arguments)]
    pub fn lay(&mut self, st: &Stock, rows: &[DrinkRow], whole: impl Fn(usize) -> bool, eye: [f32; 3], reach: f32, most: usize, two: f32) {
        self.bottles.clear(); self.order.clear();
        for k in 0..2 { self.places[k].clear(); self.looks[k].clear(); }
        for (i, r) in rows.iter().enumerate() { if whole(r.part) { let d = [r.m[12] - eye[0], r.m[13] + 0.1 - eye[1], r.m[14] - eye[2]]; self.order.push(((d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt(), i as u32)); } }
        self.order.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        for &(d, i) in &self.order {
            let r = &rows[i as usize]; let q = st.items[r.c[0] as usize]; let (n, deep) = ((r.c[1] & 15) as usize, (r.c[1] >> 4 & 3) as usize);
            let lines = if d < two { deep.min(2) } else { 1 };
            let real = d < reach && self.bottles.len() / BOTTLE + n * lines <= most;
            if real {
                let (sn, cs) = (r.m[8], r.m[0]); let half = sn.atan2(cs) * 0.5;
                // (a pale back close behind it, under a shelf; the way it looks out as a part of a turn: tradeBottles.ts aFront)
                let flags = 18.0 + (-sn.atan2(cs) / std::f32::consts::TAU).rem_euclid(1.0).min(0.999);
                for l in 0..lines { for c in 0..n {
                    let own = (i << 6) | (l << 4 | c) as u32; let h = |k: u32| chance(own, k + r.c[2] as u32 * 8);
                    // (one bought here and there: the one behind it shows)
                    if l == 0 && deep > 1 && h(1) < 0.04 { continue; }
                    let (x, z) = (((n - 1) as f32 * 0.5 - c as f32) * q.pitch + (h(2) - 0.5) * 0.004, l as f32 * (q.d + 0.006) + h(3) * 0.007 + q.d * 0.5);
                    let t = half + (h(4) - 0.5) * 0.14;
                    self.bottles.extend([r.m[12] + cs * x + sn * z, r.m[13], r.m[14] - sn * x + cs * z, st.drink[r.c[0] as usize] as f32, 0.0, t.sin(), 0.0, t.cos(), 1.0, if r.c[3] == 254 { 0.34 + 0.2 * h(5) } else { 0.0 }, h(6), flags, 0.0, 0.0, 0.0, 0.0]);
                } }
            }
            let gone = if real { lines } else { 0 };
            if gone < deep || !real { self.places[r.kind].extend(r.m); self.looks[r.kind].extend([r.c[0], (r.c[1] & 63) | (gone as u8) << 6, r.c[2], 255]); }
        }
    }
}
pub fn is_row(k: usize) -> bool { (ROW..FIRST_MESH).contains(&k) }

/// a row's mesh. A corner: its place on a thing of unit size (what is round: how far round from the eye, its ring in y), its normal, and in the tint which one
/// across, which row back, and what it is (0 a box's face, 1 round, 3 the far box, 5 a pouch, 6 lying down, its print on top)
pub fn piece(k: usize) -> Mesh {
    let mut m = Mesh::default();
    let quad = |q: [[f32; 3]; 4], n: [f32; 3], t: [u8; 4], m: &mut Mesh| { let b = m.nrm.len(); quad2(q, [t; 2], m); for v in m.nrm[b..].chunks_exact_mut(4) { for a in 0..3 { v[a] = (n[a] * 127.0) as i8; } } };
    // Only what the eye can see of each thing is here, and the shader turns that to the eye, thing by thing (goods.ts ROW_AT): of a box its front, its top and
    // one side, each swung half round when looked at from the other; of a round thing or a pouch the half towards the eye. (three's axes: the front faces -z)
    let front = [[0.5, 0.0, 0.0], [-0.5, 0.0, 0.0], [-0.5, 1.0, 0.0], [0.5, 1.0, 0.0f32]];
    let faces: [([[f32; 3]; 4], [f32; 3]); 3] = [
        (front, [0.0, 0.0, -1.0]), ([[0.5, 1.0, 0.0], [-0.5, 1.0, 0.0], [-0.5, 1.0, 1.0], [0.5, 1.0, 1.0]], [0.0, 1.0, 0.0]),
        ([[0.5, 0.0, 1.0], [0.5, 0.0, 0.0], [0.5, 1.0, 0.0], [0.5, 1.0, 1.0]], [1.0, 0.0, 0.0]),
    ];
    if k == FAR_ROW { for (q, n) in &faces { quad(*q, *n, [0, 0, 255, 3], &mut m); } return m; }
    for c in 0..ACROSS as u8 {
        for back in 0..3u8 { match k - ROW {
            0 | 1 => {
                if back == 2 { continue; }
                // (the row behind is seen between the ones before it: fewer sides, its body in one; every ring from the shoulder up, or a cap would run into its neck)
                let of: &[u8] = if k == ROW { &[0, 1, 2, 3] } else if back == 0 { &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9] } else { &[0, 4, 5, 6, 7, 8, 9] };
                let n = if back == 0 { 7 } else { 4 }; let end = of[of.len() - 1];
                let at = |j: usize| (j as f32 / n as f32 - 0.5) * std::f32::consts::PI * 1.1;
                // (the top goes right across, from the near rim to the far one: blue 1)
                for g in of.windows(2) { let far = if g[1] == end { 1 } else { 255 }; for j in 0..n { let v = |a: f32, i: u8| [a, i as f32, 0.0]; quad2([v(at(j), g[0]), v(at(j + 1), g[0]), v(at(j + 1), g[1]), v(at(j), g[1])], [[c, back, 255, 1], [c, back, far, 1]], &mut m); } }
            }
            // a pouch: pinched at the top, swelling round to a thin edge; its angle in x, how far up it in y
            3 => { let (n, up) = if back == 0 { (6, 4) } else { (4, 1) }; for i in 0..n { for j in 0..up { let v = |a: usize, b: usize| [(a as f32 / n as f32 - 0.5) * std::f32::consts::PI * 1.2, b as f32 / up as f32, 0.0]; quad2([v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)], [[c, back, 255, 5]; 2], &mut m); } } }
            t => for (q, n) in &faces { quad(*q, *n, [c, back, 255, if t == 4 { 6 } else { 0 }], &mut m); },
        } }
    }
    m
}
/// four corners, the first two and the last two of a mark each
fn quad2(q: [[f32; 3]; 4], t: [[u8; 4]; 2], m: &mut Mesh) { let b = (m.pos.len() / 3) as u32; for (i, p) in q.iter().enumerate() { m.pos.extend(p); m.nrm.extend([0, 0, -127, 0]); m.col.extend(t[i / 2]); } m.idx.extend([b, b + 1, b + 2, b, b + 2, b + 3]); }

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    /// a stock of one tin, one bottle, one box and one pouch, in every department
    pub fn few() -> Stock { let all = 0xff_ffff as f32; Stock::new(&[0.08, 0.1, 0.08, 0.087, 0.0, all, 0.07, 0.29, 0.07, 0.077, 1.0, all, 0.1, 0.17, 0.028, 0.104, 2.0, all, 0.14, 0.2, 0.05, 0.147, 3.0, all, 0.2, 0.05, 0.15, 0.204, 5.0, all], &[0.4f32; MESHES * 3]) }
    #[test]
    fn the_nearest_rows_are_real_bottles_and_the_rest_stay_painted() {
        let mut st = few(); st.drink = vec![3, 7, -1, -1, -1]; let mut r = Rng::new(3); let s = Spot { o: [10.0, 20.0, 1.0], d: [0.6, 0.8] }; let mut f = Fit::empty();
        for k in 0..3 { st.row(&mut f, &s, k as f32, 0.4, 0.0, 1, [0.6, 0.33, 0.2], 8, 0.0, &mut r); }
        let rows: Vec<DrinkRow> = f.goods.iter().map(|g| DrinkRow { part: 0, kind: g.0 - ROW, m: g.1, c: g.2 }).collect();
        let m = rows[0].m; let eye = [m[12] - m[8], m[13], m[14] - m[10]];
        let mut near = Near::default(); near.lay(&st, &rows, |_| true, eye, 5.0, 20, 5.0);
        let got = near.bottles.len() / BOTTLE; assert!((11..=14).contains(&got), "{got}"); assert_eq!(near.looks[1].len(), 8 , "the first has no line left to paint");
        for b in near.bottles.chunks_exact(BOTTLE) { assert_eq!(b[3], 7.0); let v = [b[0] - m[12], b[2] - m[14]]; let (x, z) = (v[0] * m[0] + v[1] * m[2], v[0] * m[8] + v[1] * m[10]); assert!(x.abs() < 0.3 && (0.03..0.13).contains(&z), "{x} {z}"); }
        near.lay(&st, &rows, |_| false, eye, 5.0, 20, 5.0); assert!(near.bottles.is_empty() && near.places[1].is_empty());
    }
    #[test]
    fn a_row_fits_its_shelf() {
        let st = few(); let mut r = Rng::new(3); let s = Spot { o: [0.0; 3], d: [1.0, 0.0] };
        for i in 0..5 { let mut f = Fit::empty(); st.row(&mut f, &s, 0.0, 0.4, 0.0, i, [0.6, 0.33, 0.36], 8, 0.0, &mut r); let q = st.items[i]; for g in &f.goods { let (n, deep) = ((g.2[1] & 15) as f32, (g.2[1] >> 4 & 3) as f32); assert!(n * q.pitch <= 0.601 && (deep - 1.0) * (q.d + 0.006) < 0.36 && g.1[13] + q.h <= 0.34, "{i}: {n} {deep}"); } assert_eq!(f.goods.iter().filter(|g| g.2[3] > 0).count(), 1); }
    }
}
