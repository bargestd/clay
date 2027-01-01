//! Where a vehicle is filled, mended, washed and resprayed (docs/game/vehicle-life.md "Places", src/services): the
//! workshops' models and what is solid of them, the charger that stands at some pump islands, and the lookup that
//! says which pump or bay a place is at, through a grid: what it costs does not grow with how many there are.
pub mod mesh;
pub mod parts;
pub mod pump;
pub mod yard;
use wasm_bindgen::prelude::*;

/// a model's buffers, taken once by the page
#[wasm_bindgen]
pub struct Model(mesh::Mesh);
#[wasm_bindgen]
impl Model {
    pub fn positions(&self) -> Vec<f32> { self.0.pos.clone() }
    pub fn normals(&self) -> Vec<i8> { self.0.nrm.clone() }
    pub fn colours(&self) -> Vec<u8> { self.0.col.clone() }
    pub fn uvs(&self) -> Vec<f32> { self.0.uv.clone() }
    pub fn kit(&self) -> Vec<u8> { self.0.kit.clone() }
    pub fn indices(&self) -> Vec<u32> { self.0.idx.clone() }
}
/// a yard of a trade (yard.rs: 0 vulcanizer, 1 spraying, 2 car wash, 3 engine works), near or from afar
#[wasm_bindgen]
pub fn yard_model(kind: u32, near: bool) -> Model { Model(yard::model(kind as usize % yard::KINDS, near)) }
/// its painted signs, one geometry for all four trades
#[wasm_bindgen]
pub fn yard_signs() -> Model { Model(yard::signs()) }
#[wasm_bindgen]
pub fn charger_model() -> Model { let mut m = mesh::Mesh::default(); m.reseed(9); parts::charger(&mut m); Model(m) }
/// a company's pump (src/fuel/atlas.ts COMPANIES, in order): 0 all of it, 1 from across the forecourt, 2 its boxes
#[wasm_bindgen]
pub fn pump_model(company: u32, level: u32) -> Model { let mut m = mesh::Mesh::default(); m.reseed(21); pump::pump(&mut m, company as usize, [pump::Level::Near, pump::Level::Mid, pump::Level::Far][level.min(2) as usize]); Model(m) }
/// its pictures, in the sheet of signs (public/textures/fuel-signs.ktx2): the computer's face and the company's mark
#[wasm_bindgen]
pub fn pump_signs(company: u32) -> Model { let mut m = mesh::Mesh::default(); pump::pump_signs(&mut m, company as usize); Model(m) }
/// one of the things about a forecourt (accra-fuel station.rs `Thing`: 1 the fire point, 2 a bin, 3 the oil, 4 a cone, 5 air and water), and what is written on the last
#[wasm_bindgen]
pub fn forecourt_model(kind: u32, company: u32, near: bool) -> Model { let mut m = mesh::Mesh::default(); m.reseed(30 + kind); pump::thing(&mut m, kind, company as usize, near); Model(m) }
#[wasm_bindgen]
pub fn forecourt_signs() -> Model { let mut m = mesh::Mesh::default(); pump::thing_signs(&mut m); Model(m) }
/// numbers a place of `forecourts`
pub const PLACE: usize = 8;
/// What stands on the forecourts of these stations (rows as src/fuel/row.ts writes them): which station, what (0 a pump), its company, x, y, the way it faces (degrees), how high
/// over the ground there, how worn
#[wasm_bindgen]
pub fn forecourts(rows: &[f64]) -> Vec<f32> {
    accra_fuel::station::read(rows).iter().enumerate().flat_map(|(i, s)| s.places().into_iter().map(move |p| [i as f32, p.what as u8 as f32, s.c as f32, p.x as f32, p.y as f32, p.h.rem_euclid(360.0) as f32, p.on as f32, s.wear as f32]).collect::<Vec<_>>()).flatten().collect()
}
/// where a charger would stand on a station's islands: x, y, the way along the island (degrees), how high; none: there is no room
/// Numbers a box of `station_boxes`: the part, which of its kind, x, y, the bearing of its width, width, depth, foot and head over the ground
pub const BOX: usize = 9;
/// a station's parts as boxes, for the editor's outline
#[wasm_bindgen]
pub fn station_boxes(row: &[f64]) -> Vec<f64> { accra_fuel::station::read(row).first().map_or(vec![], |s| accra_fuel::boxes::boxes(s).iter().flat_map(|b| [b.part as u8 as f64, b.k as f64, b.x, b.y, b.h, b.w, b.d, b.lo, b.hi]).collect()) }
/// every station's parts, for what a click in the editor is on. Two steps, for the ground is another module's: which boxes the ray passes near, then, told the ground under each, the first it meets
#[wasm_bindgen]
pub struct StationPick { boxes: Vec<(u32, accra_fuel::boxes::Bx)>, rings: Vec<Vec<f64>> }
#[wasm_bindgen]
impl StationPick {
    /// `ends`: where each station's outline of its ground ends in `rings` (x, y one after another), in numbers
    #[wasm_bindgen(constructor)]
    pub fn new(rows: &[f64], rings: &[f64], ends: &[u32]) -> StationPick {
        let boxes = accra_fuel::station::read(rows).iter().enumerate().flat_map(|(k, s)| accra_fuel::boxes::boxes(s).into_iter().map(move |b| (k as u32, b))).collect();
        let mut at = 0; let rings = ends.iter().map(|&e| { let r = rings[at..e as usize].to_vec(); at = e as usize; r }).collect();
        StationPick { boxes, rings }
    }
    /// the boxes the ray may meet: their number, x, y each
    pub fn near(&self, ox: f64, oy: f64, dx: f64, dy: f64) -> Vec<f64> {
        self.boxes.iter().enumerate().filter(|(_, (_, b))| b.beside([ox, oy], [dx, dy]).is_some_and(|m| m < 0.5)).flat_map(|(k, (_, b))| [k as f64, b.x, b.y]).collect()
    }
    /// of those (`of`, and the ground under each), the first the ray meets: station, part, which, how far; nothing: none
    pub fn hit(&self, ray: &[f64], of: &[u32], ground: &[f64]) -> Vec<f64> {
        let (o, d) = ([ray[0], ray[1], ray[2]], [ray[3], ray[4], ray[5]]);
        let best = of.iter().zip(ground).filter_map(|(&k, &g)| { let (s, b) = self.boxes.get(k as usize)?; Some((b.hit(o, d, g)?, *s, b)) }).min_by(|a, b| a.0.total_cmp(&b.0));
        best.map_or(vec![], |(t, s, b)| vec![s as f64, b.part as u8 as f64, b.k as f64, t])
    }
    /// the station whose ground a place is on, -1 none
    pub fn ground(&self, x: f64, y: f64) -> i32 { self.rings.iter().position(|r| accra_fuel::boxes::within(r, x, y)).map_or(-1, |k| k as i32) }
}
#[wasm_bindgen]
pub fn charger_place(row: &[f64]) -> Vec<f32> { accra_fuel::station::read(row).first().and_then(|s| s.charger()).map_or(vec![], |p| vec![p.x as f32, p.y as f32, p.h as f32, p.on as f32]) }

/// the bay: the middle of where a vehicle stands (x, z), its clear width, its depth
#[wasm_bindgen]
pub fn yard_bay() -> Vec<f32> { yard::BAY.to_vec() }
/// the shed's tubes: x, up, z of each
#[wasm_bindgen]
pub fn yard_lamps() -> Vec<f32> { yard::LAMPS.concat() }
/// where the shop of a trade stands: x, z, half its width and depth, its height
#[wasm_bindgen]
pub fn yard_shop(kind: u32) -> Vec<f32> { yard::SHOP[kind as usize % yard::KINDS].to_vec() }

/// a lookup's answer, by column
pub mod col { pub const INDEX: usize = 0; pub const DIST: usize = 1; pub const OUT: usize = 4; }
const CELL: f32 = 64.0;

/// places over the city in cells of 64 m: `near` looks at the few cells a reach touches, `nearest` goes out ring by ring and stops
#[wasm_bindgen]
pub struct Places {
    x: Vec<f32>, y: Vec<f32>,
    x0: f32, y0: f32, nx: i32, ny: i32,
    /// where each cell's own begin in `of`, and the places in order of cell
    start: Vec<u32>, of: Vec<u32>,
    /// the coarse cells (16 by 16 of the fine) that hold any: a bit each, so that empty country is stepped over
    any: Vec<u64>, cx: i32,
    out: [f32; col::OUT],
}
#[wasm_bindgen]
impl Places {
    /// x, y of each (the city's metres)
    #[wasm_bindgen(constructor)]
    pub fn new(xy: &[f32]) -> Places {
        let n = xy.len() / 2;
        let (x, y): (Vec<f32>, Vec<f32>) = xy.chunks_exact(2).map(|p| (p[0], p[1])).unzip();
        let lo = |v: &[f32]| v.iter().copied().fold(f32::MAX, f32::min); let hi = |v: &[f32]| v.iter().copied().fold(f32::MIN, f32::max);
        let (x0, y0) = if n == 0 { (0.0, 0.0) } else { (lo(&x) - 1.0, lo(&y) - 1.0) };
        let (nx, ny) = if n == 0 { (1, 1) } else { (((hi(&x) - x0) / CELL) as i32 + 1, ((hi(&y) - y0) / CELL) as i32 + 1) };
        let cell = |i: usize| ((y[i] - y0) / CELL) as usize * nx as usize + ((x[i] - x0) / CELL) as usize;
        let mut start = vec![0u32; (nx * ny) as usize + 1];
        for i in 0..n { start[cell(i) + 1] += 1; }
        for k in 1..start.len() { start[k] += start[k - 1]; }
        let (mut fill, mut of) = (start.clone(), vec![0u32; n]);
        for i in 0..n { let c = cell(i); of[fill[c] as usize] = i as u32; fill[c] += 1; }
        let cx = nx / 16 + 1; let mut any = vec![0u64; ((cx * (ny / 16 + 1)) as usize + 63) / 64];
        for i in 0..n { let k = (((y[i] - y0) / CELL) as i32 / 16 * cx + ((x[i] - x0) / CELL) as i32 / 16) as usize; any[k >> 6] |= 1 << (k & 63); }
        Places { x, y, x0, y0, nx, ny, start, of, any, cx, out: [-1.0; col::OUT] }
    }
    pub fn count(&self) -> u32 { self.x.len() as u32 }
    /// where the answers are: index, distance, and the same of a second
    pub fn out_ptr(&self) -> *const f32 { self.out.as_ptr() }

    fn cell(&self, cx: i32, cy: i32, x: f32, y: f32, best: &mut (i32, f32)) {
        let c = (cy * self.nx + cx) as usize;
        for &i in &self.of[self.start[c] as usize..self.start[c + 1] as usize] {
            let d = (self.x[i as usize] - x).powi(2) + (self.y[i as usize] - y).powi(2);
            if d < best.1 { *best = (i as i32, d); }
        }
    }
    /// the nearest within `reach`, or -1; its distance goes to `out`
    pub fn near(&mut self, x: f32, y: f32, reach: f32) -> i32 {
        let mut best = (-1, reach * reach);
        let at = |v: f32, o: f32, n: i32| (((v - o) / CELL).floor() as i32).clamp(0, n - 1);
        if x + reach >= self.x0 && y + reach >= self.y0 {
            let (a, b, c, d) = (at(x - reach, self.x0, self.nx), at(x + reach, self.x0, self.nx), at(y - reach, self.y0, self.ny), at(y + reach, self.y0, self.ny));
            for cy in c..=d { for cx in a..=b { self.cell(cx, cy, x, y, &mut best); } }
        }
        self.out[col::INDEX] = best.0 as f32; self.out[col::DIST] = best.1.sqrt();
        best.0
    }
    /// every one within `reach`, nearest first, `cap` at most
    pub fn within(&self, x: f32, y: f32, reach: f32, cap: u32) -> Vec<u32> {
        let at = |v: f32, o: f32, n: i32| (((v - o) / CELL).floor() as i32).clamp(0, n - 1); let mut l: Vec<(f32, u32)> = Vec::new();
        for cy in at(y - reach, self.y0, self.ny)..=at(y + reach, self.y0, self.ny) { for cx in at(x - reach, self.x0, self.nx)..=at(x + reach, self.x0, self.nx) {
            let c = (cy * self.nx + cx) as usize;
            for &i in &self.of[self.start[c] as usize..self.start[c + 1] as usize] { let d = (self.x[i as usize] - x).hypot(self.y[i as usize] - y); if d <= reach { l.push((d, i)); } }
        } }
        l.sort_by(|a, b| a.0.total_cmp(&b.0)); l.truncate(cap as usize); l.into_iter().map(|p| p.1).collect()
    }
    /// the nearest of all: coarse squares of a kilometre outwards, until none further can be nearer
    pub fn nearest(&mut self, x: f32, y: f32) -> i32 {
        let mut best = (-1, f32::MAX); let big = CELL * 16.0;
        let (gx, gy) = (((x - self.x0) / big).floor() as i32, ((y - self.y0) / big).floor() as i32);
        let (mx, my) = (self.cx, self.ny / 16 + 1);
        let most = (gx.abs().max((mx - gx).abs())).max(gy.abs().max((my - gy).abs())) + 1;
        for r in 0..=most {
            if best.0 >= 0 && ((r - 1) as f32 * big).max(0.0).powi(2) > best.1 { break; }
            for cy in (gy - r).max(0)..=(gy + r).min(my - 1) {
                let edge = (cy - gy).abs() == r; let mut cx = gx - r;
                while cx <= gx + r {
                    if cx >= 0 && cx < mx { let k = (cy * mx + cx) as usize; if self.any[k >> 6] >> (k & 63) & 1 == 1 { for fy in cy * 16..(cy * 16 + 16).min(self.ny) { for fx in cx * 16..(cx * 16 + 16).min(self.nx) { self.cell(fx, fy, x, y, &mut best); } } } }
                    cx += if edge || r == 0 { 1 } else { 2 * r };
                }
            }
        }
        self.out[col::INDEX] = best.0 as f32; self.out[col::DIST] = best.1.sqrt();
        best.0
    }
}

/// Where a vehicle stands at each side of each dispenser: x, y and the way it may face (rad), two a dispenser. `d`: x, y, the way
/// one face looks (rad); `out`: from the dispenser's middle to the vehicle's
#[wasm_bindgen]
pub fn stands(d: &[f32], out: f32) -> Vec<f32> {
    d.chunks_exact(3).flat_map(|p| [0.0f32, std::f32::consts::PI].into_iter().flat_map(move |t| { let (s, c) = (p[2] + t).sin_cos(); [p[0] + s * out, p[1] + c * out, p[2] + t + std::f32::consts::FRAC_PI_2] })).collect()
}
/// how far a place is from a vehicle's own box (0 within it), and which side of it: the vehicle at x, y, its nose along `h` (rad, clockwise from north)
#[wasm_bindgen]
pub fn from_box(px: f32, py: f32, x: f32, y: f32, h: f32, long: f32, wide: f32) -> f32 {
    let (s, c) = h.sin_cos(); let (dx, dy) = (px - x, py - y);
    ((dx * s + dy * c).abs() - long / 2.0).max(0.0).hypot(((dx * c - dy * s).abs() - wide / 2.0).max(0.0))
}
/// how a vehicle stands in a bay: 1 in it (its middle inside the lines, along them within 35 degrees, either way round), else 0. The yard at yx, yy, its
/// heading `yh` (rad)
#[wasm_bindgen]
pub fn in_bay(x: f32, y: f32, h: f32, yx: f32, yy: f32, yh: f32) -> bool {
    let (s, c) = yh.sin_cos(); let (dx, dy) = (x - yx, y - yy);
    let (lx, lz) = (dx * c - dy * s - yard::BAY[0], -dx * s - dy * c - yard::BAY[1]);
    lx.abs() < 1.35 && lz.abs() < 2.9 && (h - yh).cos().abs() > 0.82
}

/// How a yard lies on its ground: the plane through the heights of a grid of points, lifted until nothing of the ground
/// shows through by more than `over`. `h`: heights, row by row, n across (x, along the road) and m back. Returns the height
/// at the middle, how it rises along x and along z, and the most the ground is below it.
#[wasm_bindgen]
pub fn lie(h: &[f32], n: u32, m: u32, w: f32, d: f32, over: f32) -> Vec<f32> {
    let (n, m) = (n as usize, m as usize); let (mut s, mut sx, mut sz, mut xx, mut zz) = (0.0f64, 0.0f64, 0.0f64, 0.0f64, 0.0f64);
    let p = |i: usize, j: usize| (w as f64 * (i as f64 / (n - 1) as f64 - 0.5), d as f64 * (j as f64 / (m - 1) as f64 - 0.5));
    for j in 0..m { for i in 0..n { let (x, z) = p(i, j); let v = h[j * n + i] as f64; s += v; sx += v * x; sz += v * z; xx += x * x; zz += z * z; } }
    let (mid, a, b) = (s / (n * m) as f64, sx / xx, sz / zz); let (mut up, mut down) = (f64::MIN, f64::MIN);
    for j in 0..m { for i in 0..n { let (x, z) = p(i, j); let r = h[j * n + i] as f64 - (mid + a * x + b * z); up = up.max(r); down = down.max(-r); } }
    let y = mid + up + over as f64;
    vec![y as f32, a as f32, b as f32, (y - mid + down) as f32]
}

/// How much of a record a solid takes: a market stand's own (wasm/accra-trade `solid_row`), which the collision's worker reads
const REC: usize = 14;
/// what no vehicle moves (wasm/accra-phys)
const FIXED: f32 = 12.0;
/// The solid things of the yards within a square (the city's metres), in the stands' records: the worker adds the ground's
/// height at the yard's middle. `yards`: x, y, heading (rad, clockwise from north, towards the road), trade, and how high its slab lies over the ground there
#[wasm_bindgen]
pub fn solid(yards: &[f32], x0: f32, y0: f32, x1: f32, y1: f32) -> Vec<f32> {
    let mut out = vec![];
    for y in yards.chunks_exact(5) {
        if y[0] < x0 || y[0] >= x1 || y[1] < y0 || y[1] >= y1 { continue; }
        let (s, c) = y[2].sin_cos();
        // (the model's -z looks along the heading; its x is to the right of who stands in the yard looking at the road)
        for b in yard::solids(y[3] as usize % yard::KINDS) {
            let (dx, dy) = (b[0] * c - b[1] * s, -b[0] * s - b[1] * c);
            let r = [0.0, y[0] + dx, y[1] + dy, y[4] + b[4] + b[5] / 2.0, b[2], b[3], b[5] / 2.0, -y[2], FIXED, 0.0, y[2], 1.0, y[0], y[1]];
            debug_assert_eq!(r.len(), REC);
            out.extend(r);
        }
    }
    out
}

/// Every light part of it: what the player is doing at a pump or in a bay, a step at a time (src/services/play.ts asks once a frame)
#[wasm_bindgen]
pub struct Filling {
    /// what has gone in, in this go (litres or kWh), and the share of the tank there was
    pub given: f32,
    pub share: f32,
    /// how fast it runs (of full flow): it opens and shuts over a moment, as a nozzle does
    pub flow: f32,
}
#[wasm_bindgen]
impl Filling {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Filling { Filling { given: 0.0, share: 0.0, flow: 0.0 } }
    pub fn start(&mut self) { self.given = 0.0; self.flow = 0.0; }
    /// one step: `tank` its size, `share` how full it is now, `seconds` a whole tank takes. Returns what goes in now
    pub fn step(&mut self, dt: f32, held: bool, tank: f32, share: f32, seconds: f32) -> f32 {
        let want = if held && share < 0.9995 { 1.0 } else { 0.0 };
        // (the last twentieth goes slower, as the nozzle clicks off)
        let near_full = ((1.0 - share) * 20.0).clamp(0.25, 1.0);
        self.flow += (want * near_full - self.flow) * (dt * 7.0).min(1.0);
        if want == 0.0 { self.flow = 0.0; self.share = share; return 0.0; }
        let now = (self.flow * tank / seconds * dt).min((1.0 - share).max(0.0) * tank);
        self.given += now; self.share = share + now / tank.max(1e-3);
        now
    }
}
impl Default for Filling { fn default() -> Self { Self::new() } }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn finds_what_a_search_finds() {
        let mut k = 1u32; let mut r = |a: f32, b: f32| { k += 1; a + (b - a) * mesh::rnd(k) };
        let xy: Vec<f32> = (0..3000).flat_map(|_| [r(-20000.0, 38000.0), r(-10000.0, 24000.0)]).collect();
        let mut p = Places::new(&xy);
        for _ in 0..2000 {
            let (x, y) = (r(-24000.0, 42000.0), r(-14000.0, 28000.0));
            let all = xy.chunks(2).enumerate().map(|(i, q)| (i as i32, ((q[0] - x).powi(2) + (q[1] - y).powi(2)).sqrt())).fold((-1, f32::MAX), |a, b| if b.1 < a.1 { b } else { a });
            assert_eq!(p.nearest(x, y), all.0);
            assert_eq!(p.near(x, y, 300.0), if all.1 < 300.0 { all.0 } else { -1 });
            let w = p.within(x, y, 900.0, 4096); assert_eq!(w.len(), xy.chunks(2).filter(|q| (q[0] - x).hypot(q[1] - y) <= 900.0).count()); if let Some(&f) = w.first() { assert_eq!(f as i32, all.0); }
        }
        let mut none = Places::new(&[]); assert_eq!(none.nearest(0.0, 0.0), -1); assert_eq!(none.near(0.0, 0.0, 10.0), -1);
    }
    #[test]
    fn a_tank_fills_in_its_time() {
        let mut f = Filling::new(); let (mut share, mut t) = (0.0, 0.0);
        while share < 0.9995 && t < 60.0 { share += f.step(1.0 / 60.0, true, 60.0, share, 12.0) / 60.0; t += 1.0 / 60.0; }
        println!("{t:.1} s, {:.2} l", f.given); assert!((11.0..14.5).contains(&t)); assert!((f.given - 60.0).abs() < 0.2);
    }
    #[test]
    fn lies_over_its_ground() {
        let h: Vec<f32> = (0..35).map(|k| 10.0 + (k % 7) as f32 * 0.02 + (k / 7) as f32 * 0.03 + 0.01 * mesh::rnd(k)).collect();
        let l = lie(&h, 7, 5, 12.5, 8.9, 0.02); assert!((l[1] - 0.12 / 12.5).abs() < 2e-3 && (l[2] - 0.12 / 8.9).abs() < 2e-3 && l[3] < 0.05);
    }
    #[test]
    fn stands_by_its_pump() {
        // a dispenser whose face looks east: one car to the east of it, one to the west, both along north or south
        let s = stands(&[10.0, 20.0, std::f32::consts::FRAC_PI_2], 1.7); assert!((s[0] - 11.7).abs() < 1e-5 && (s[1] - 20.0).abs() < 1e-5 && (s[3] - 8.3).abs() < 1e-5 && s[2].sin().abs() < 1e-5);
        assert!((from_box(10.0, 20.0, s[0], s[1], s[2], 4.4, 1.8) - 0.8).abs() < 1e-4); assert_eq!(from_box(10.0, 20.0, 10.5, 21.0, 0.0, 4.4, 1.8), 0.0);
        // a yard that looks north: its bay is to the west of its middle, and to the south
        assert!(in_bay(-3.5, -0.75, 0.1, 0.0, 0.0, 0.0) && in_bay(-3.5, -0.75, 3.1, 0.0, 0.0, 0.0) && !in_bay(-3.5, -0.75, 1.5, 0.0, 0.0, 0.0) && !in_bay(3.5, 0.75, 0.0, 0.0, 0.0, 0.0));
    }
    #[test]
    fn stands_as_it_is_drawn() {
        // looking north the yard's x runs east... and a turn of a quarter clockwise takes it south
        let r = solid(&[0.0, 0.0, 0.0, 3.0, 0.0], -1.0, -1.0, 1.0, 1.0); let b = yard::solids(3);
        assert!((r[1] - b[0][0]).abs() < 1e-5 && (r[2] + b[0][1]).abs() < 1e-5);
        let r = solid(&[0.0, 0.0, std::f32::consts::FRAC_PI_2, 3.0, 0.0], -1.0, -1.0, 1.0, 1.0);
        assert!((r[1] + b[0][1]).abs() < 1e-5 && (r[2] + b[0][0]).abs() < 1e-5);
    }
}
