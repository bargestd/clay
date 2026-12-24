// Where the waste bins stand (Kobina, 14 Dec 2026: waste bins in Accra's compounds and streets, from his models; the
// glue is src/gen/wasteBins.ts, the drawing src/render/wasteBins.ts). A child module of yard.rs (its one line
// `#[path = "bins.rs"] mod bins;`), so it reads the Yard's gathered compound walls, outlines and road edges as they are
// and asks its `room`; nothing of the Yard is changed. Its own: every gate of the chunk (the Yard keeps only those a car
// goes through), each building's kind, and the road's junctions.
//
// What stands where (estimates from street pictures of Accra, until Kobina's own say otherwise):
//
//   gate bins   a household's wheelie bin (240 L, the assembly's and Zoomlion's door-to-door collection) outside its
//               compound's gate on the verge, beside the pier, where the ground before the road edge holds it; else
//               just inside beside the pier, clear of a leaf's swing and a sliding leaf's run. Planned and estate
//               areas most (55%, 60%), commercial 30%, informal 15% (Nima's households mostly walk theirs to the skip
//               or pay a tricycle), sparse 25%; one gate in five of those two bins
//   yard bins   a plastic bin, a small wheelie or a painted oil drum against a house's back or side wall in its yard,
//               about half of houses (informal 60%: the drum where rubbish waits or is burnt)
//   shop drums  a painted oil drum at a shop's front (mixed buildings and kiosks), 30%, where it stands off the road
//   skips       the communal skip containers: by a market (70%), and at road junctions, a chunk's share by its
//               buildings' contexts (a km2: informal 6, commercial 4, industrial 2, planned 1.5, estate 1, sparse 0.3),
//               each with a heap of tied bags at an end 75% of the time, at both ends 35%
//
// Each found spot is checked free: no compound wall, outline or road edge (carriageway, sidewalk, shoulder) through
// its footprint (`Yard::room`), none of the bins already placed, and its footprint is blocked (`Yard::block`) for what
// is placed after it. Out: records of seven floats (type, x, y, heading clockwise from north, variant, half sizes); the glue gives
// each its height on the drawn ground.
use super::*;
use std::collections::HashMap;

/** Props ids (src/render/props.ts PROP): a bin (the wheelie or a drum), a skip, a heap of bags */
const T_BIN: f32 = 41.0;
const T_SKIP: f32 = 42.0;
const T_HEAP: f32 = 43.0;
/** models (wasm/accra-bins): bits 0-2 of the variant. One plastic bin, the 240 L wheelie, in a paint of its own each
 *  (Kobina, 15 Dec 2026), and the painted drum */
const M_WHEELIE: u32 = 0;
const M_DRUM: u32 = 2;
/** half sizes along and out (m) of each model's footprint, with a few cm round it */
fn half(m: u32) -> (f32, f32) {
    match m {
        M_WHEELIE => (0.36, 0.42),
        _ => (0.33, 0.33),
    }
}
/** a gate bin's inner edge at least this far from the gate's middle (m): past the yard plants' gate spots */
const GATE_PLANTS: f32 = 3.15;
const SKIP_HL: f32 = 1.75;
const SKIP_HD: f32 = 1.02;
const HEAP_R: f32 = 1.15;

/** the TYP ids (src/gen/typology.ts) */
const TY_UNKNOWN: u32 = 0;
const TY_COMPOUND: u32 = 1;
const TY_BUNGALOW: u32 = 2;
const TY_VILLA: u32 = 3;
const TY_BLOCK: u32 = 4;
const TY_MIXED: u32 = 5;
const TY_KIOSK: u32 = 7;
const TY_MARKET: u32 = 20;
/** CTX ids: informal, commercial, planned, estate, industrial, sparse */
const GATE_RATE: [f32; 6] = [0.15, 0.3, 0.55, 0.6, 0.2, 0.25];
const YARD_RATE: [f32; 6] = [0.6, 0.45, 0.45, 0.4, 0.3, 0.45];
const SKIP_KM2: [f32; 6] = [6.0, 4.0, 1.5, 1.0, 2.0, 0.3];

fn house(t: u32) -> bool {
    matches!(t, TY_UNKNOWN | TY_COMPOUND | TY_BUNGALOW | TY_VILLA | TY_BLOCK)
}

/** a number 0..1 from a seed and a salt (salts 650-699 are the bins': the claims in the side sessions' notes) */
fn h01(seed: u32, salt: u32) -> f32 {
    let mut x = seed.wrapping_mul(0x9e37_79b9) ^ salt.wrapping_mul(0x85eb_ca6b);
    x ^= x >> 16;
    x = x.wrapping_mul(0x7feb_352d);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846c_a68b);
    x ^= x >> 16;
    (x >> 8) as f32 / 16_777_216.0
}

fn pick(r: f32, w: &[f32]) -> u32 {
    let mut a = 0.0;
    for (k, &p) in w.iter().enumerate() {
        a += p;
        if r < a {
            return k as u32;
        }
    }
    (w.len() - 1) as u32
}

#[wasm_bindgen]
pub struct BinSites {
    /** x, y, along the wall (compound on the right), width */
    gates: Vec<f32>,
    /** a building's kind, context and seed, by its pack index */
    info: HashMap<u32, (u32, u32, u32)>,
    /** the road's carriageway centre lines' ends: x, y, the direction into the road from the end */
    ends: Vec<f32>,
    /** the road surfaces a bin may not stand on (carriageways, pavements, decks, medians; not the laterite
     *  shoulders, where bins do stand): per surface its box (x0, y0, x1, y1) and its rings' range in `sring` */
    sbox: Vec<f32>,
    sfirst: Vec<u32>,
    /** a ring's first point in `spts` (one past the last ring: the end) */
    sring: Vec<u32>,
    spts: Vec<f32>,
    /** what is placed: x, y, radius */
    placed: Vec<f32>,
    /** the yard plants' ground (src/gen/yardPlants.ts yardTaken): x, y, radius; their gardens: x, y, along x, y (unit),
     *  half long, half short */
    plants: Vec<f32>,
    gardens: Vec<f32>,
    out: Vec<f32>,
    /** the skips placed, for where their litter can lie (`litter_begin`) */
    litter: Vec<Strips>,
    /** the chunk's contexts, counted, for its share of skips */
    ctx_n: [u32; 6],
    area: f32,
    ox: f32,
    oy: f32,
}

impl BinSites {
    /** whether (x, y) is on a road surface (even-odd over a surface's rings, its holes too) */
    fn on_road(&self, x: f32, y: f32) -> bool {
        for (k, b) in self.sbox.chunks_exact(4).enumerate() {
            if x < b[0] || x > b[2] || y < b[1] || y > b[3] {
                continue;
            }
            let mut inside = false;
            for r in self.sfirst[2 * k]..self.sfirst[2 * k + 1] {
                let (a, e) = (self.sring[r as usize] as usize, self.sring[r as usize + 1] as usize);
                let pts = &self.spts[a * 2..e * 2];
                let n = e - a;
                let mut j = n - 1;
                for i in 0..n {
                    let (xi, yi, xj, yj) = (pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1]);
                    if (yi > y) != (yj > y) && x < xi + (y - yi) / (yj - yi) * (xj - xi) {
                        inside = !inside;
                    }
                    j = i;
                }
            }
            if inside {
                return true;
            }
        }
        false
    }

    /** whether a box (middle, front direction, half sizes) has its middle or a corner on a road surface */
    fn box_on_road(&self, x: f32, y: f32, fx: f32, fy: f32, hl: f32, hd: f32) -> bool {
        let (ux, uy) = (fy, -fx);
        self.on_road(x, y)
            || [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].iter().any(|&(a, b)| self.on_road(x + ux * a * hl + fx * b * hd, y + uy * a * hl + fy * b * hd))
    }

    fn free_of_placed(&self, x: f32, y: f32, r: f32) -> bool {
        self.placed.chunks_exact(3).all(|p| (p[0] - x).hypot(p[1] - y) > p[2] + r)
    }

    /// a box free: its middle (x, y), its along direction (ux, uy) and half sizes, out to the right of u; `own` a
    /// building whose outline is not in the way
    fn free_box(&self, y: &Yard, x: f32, yy: f32, ux: f32, uy: f32, hl: f32, hd: f32, own: f32) -> bool {
        let (nx, ny) = (uy, -ux);
        let (ax, ay) = (x - nx * hd, yy - ny * hd);
        // (from its back edge out past its front, and from its front edge back: what crosses it either way)
        y.room(ax, ay, ux, uy, -hl, hl, 2.0 * hd, own) >= 2.0 * hd - 1e-3
            && y.room(x + nx * hd, yy + ny * hd, -ux, -uy, -hl, hl, 2.0 * hd, own) >= 2.0 * hd - 1e-3
            && self.free_of_placed(x, yy, hl.min(hd))
            && self.clear_of_plants(x, yy, ux, uy, hl, hd)
    }

    /// clear of the yard plants (each a circle: the box's nearest point farther than its radius) and of their gardens
    /// (rectangles: apart along one of the four axes), with a few cm round them
    fn clear_of_plants(&self, x: f32, yy: f32, ux: f32, uy: f32, hl: f32, hd: f32) -> bool {
        const PAD: f32 = 0.05;
        let (nx, ny) = (uy, -ux);
        let round = self.plants.chunks_exact(3).all(|p| {
            let (dx, dy) = (p[0] - x, p[1] - yy);
            let a = ((dx * ux + dy * uy).abs() - hl).max(0.0);
            let b = ((dx * nx + dy * ny).abs() - hd).max(0.0);
            a * a + b * b > (p[2] + PAD) * (p[2] + PAD)
        });
        round
            && self.gardens.chunks_exact(6).all(|g| {
                let (dx, dy, vx, vy) = (g[0] - x, g[1] - yy, g[2], g[3]);
                let (wx, wy) = (vy, -vx);
                [(ux, uy), (nx, ny), (vx, vy), (wx, wy)].iter().any(|&(ax, ay)| {
                    let ra = hl * (ux * ax + uy * ay).abs() + hd * (nx * ax + ny * ay).abs();
                    let rb = g[4] * (vx * ax + vy * ay).abs() + g[5] * (wx * ax + wy * ay).abs();
                    (dx * ax + dy * ay).abs() > ra + rb + PAD
                })
            })
    }

    /// placed, if it stands off the road surfaces: (x, y) facing (fx, fy), its half sizes along and out
    fn put(&mut self, y: &mut Yard, t: f32, x: f32, yy: f32, fx: f32, fy: f32, variant: u32, hl: f32, hd: f32) -> bool {
        if self.box_on_road(x, yy, fx, fy, hl, hd) {
            return false;
        }
        self.out.extend_from_slice(&[t, x, yy, fx.atan2(fy), variant as f32, hl, hd]);
        self.placed.extend_from_slice(&[x, yy, hl.max(hd)]);
        // (its footprint in the way of what is placed after it: the yards' plants, a carport)
        let (ux, uy) = (fy, -fx);
        let c = [(-hl, -hd), (hl, -hd), (hl, hd), (-hl, hd)];
        let ring: Vec<f32> = c.iter().flat_map(|&(a, b)| [x + ux * a + fx * b, yy + uy * a + fy * b]).collect();
        y.block(&ring);
        true
    }

    /// whether (x, y) is inside a building's outline: crossings of a ray east, counted per building
    fn in_building(y: &Yard, x: f32, yy: f32) -> bool {
        let (i0, i1, j0, j1, ok) = y.cells(x, x + 80.0, yy, yy);
        if !ok {
            return false;
        }
        let mut seen: Vec<u32> = Vec::new();
        let mut odd: HashMap<i32, bool> = HashMap::new();
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * y.gw + i;
                for t in y.start[c]..y.start[c + 1] {
                    let k = y.items[t as usize];
                    if seen.contains(&k) {
                        continue;
                    }
                    seen.push(k);
                    let s = &y.segs[k as usize * 5..][..5];
                    if s[4] < 0.0 || (s[1] > yy) == (s[3] > yy) {
                        continue;
                    }
                    let cx = s[0] + (yy - s[1]) / (s[3] - s[1]) * (s[2] - s[0]);
                    if cx > x {
                        let e = odd.entry(s[4] as i32).or_insert(false);
                        *e = !*e;
                    }
                }
            }
        }
        odd.values().any(|&v| v)
    }

    /// the farthest road edge (owner -2) crossed by the ray from (x, y) along (dx, dy) within `len` m: its distance, or 0
    fn last_road_edge(y: &Yard, x: f32, yy: f32, dx: f32, dy: f32, len: f32) -> f32 {
        let (bx, by) = (x + dx * len, yy + dy * len);
        let (i0, i1, j0, j1, ok) = y.cells(x.min(bx), x.max(bx), yy.min(by), yy.max(by));
        if !ok {
            return 0.0;
        }
        let mut far = 0.0f32;
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * y.gw + i;
                for t in y.start[c]..y.start[c + 1] {
                    let s = &y.segs[y.items[t as usize] as usize * 5..][..5];
                    if s[4] != -2.0 {
                        continue;
                    }
                    let (ex, ey) = (s[2] - s[0], s[3] - s[1]);
                    let den = dx * ey - dy * ex;
                    if den.abs() < 1e-6 {
                        continue;
                    }
                    let (wx, wy) = (s[0] - x, s[1] - yy);
                    let tt = (wx * ey - wy * ex) / den;
                    let uu = (wx * dy - wy * dx) / den;
                    if tt > 0.0 && tt < len && (0.0..=1.0).contains(&uu) {
                        far = far.max(tt);
                    }
                }
            }
        }
        far
    }

    /// the building nearest a gate on its compound's side (as the Yard's gate_owner), or -1
    fn owner(y: &Yard, x: f32, yy: f32, nx: f32, ny: f32) -> f32 {
        let (i0, i1, j0, j1, ok) = y.cells(x - OWNER_R, x + OWNER_R, yy - OWNER_R, yy + OWNER_R);
        let (mut best, mut who) = (OWNER_R, -1.0);
        if !ok {
            return who;
        }
        for j in j0..=j1 {
            for i in i0..=i1 {
                let c = j * y.gw + i;
                for t in y.start[c]..y.start[c + 1] {
                    let s = &y.segs[y.items[t as usize] as usize * 5..][..5];
                    if s[4] < 0.0 {
                        continue;
                    }
                    let (ax, ay, dx, dy) = (s[0], s[1], s[2] - s[0], s[3] - s[1]);
                    let l2 = (dx * dx + dy * dy).max(1e-6);
                    let u = (((x - ax) * dx + (yy - ay) * dy) / l2).clamp(0.0, 1.0);
                    let (px, py) = (ax + dx * u - x, ay + dy * u - yy);
                    if px * nx + py * ny < 0.3 {
                        continue;
                    }
                    let d = px.hypot(py);
                    if d < best {
                        best = d;
                        who = s[4];
                    }
                }
            }
        }
        who
    }

    /// a gate's bins: outside on the verge beside the pier, else just inside
    fn gate_bins(&mut self, y: &mut Yard, g: usize) {
        let (gx, gy, ux, uy, w) = (self.gates[g * 5], self.gates[g * 5 + 1], self.gates[g * 5 + 2], self.gates[g * 5 + 3], self.gates[g * 5 + 4]);
        // (the compound on the right of u, the street on the left)
        let (cx, cy) = (uy, -ux);
        let who = Self::owner(y, gx, gy, cx, cy);
        let seed = ((gx * 20.0) as i32 as u32).wrapping_mul(73_856_093) ^ ((gy * 20.0) as i32 as u32).wrapping_mul(19_349_663);
        let (typ, ctx) = if who >= 0.0 { self.info.get(&(who as u32)).map_or((TY_UNKNOWN, 2), |i| (i.0, i.1)) } else { (TY_UNKNOWN, 2) };
        if !house(typ) || h01(seed, 650) >= GATE_RATE[ctx.min(5) as usize] {
            return;
        }
        let n = if h01(seed, 651) < 0.2 { 2 } else { 1 };
        let model = M_WHEELIE;
        let (hl, hd) = half(model);
        let paint = pick(h01(seed, 653), &[0.4, 0.1, 0.22, 0.1, 0.1, 0.03, 0.03, 0.02]);
        let first = if h01(seed, 654) < 0.5 { 1.0 } else { -1.0 };
        let mut done = 0;
        // (outside: from the wall's face, 0.12 m out from its line; inside: past a sliding leaf's run, 0.5 m in)
        for (side, off) in [(-1.0f32, 0.12f32), (1.0, 0.5)] {
            for s in [first, -first] {
                let mut k = 0;
                while done < n && k < n {
                    // (clear of the gate's opening, and of the yard plants' gate spots, either side of every gate 2.3 m
                    // from its middle with a crown up to 0.85 m round it: pipeline/accra_pipeline/yardplants.py, the
                    // bougainvillea and pots by the gate; a bin grew through one in the first look)
                    let along = s * ((w / 2.0 + 0.45).max(GATE_PLANTS) + hl + k as f32 * (2.0 * hl + 0.08));
                    // (its front faces away from the wall: the street outside, the compound inside)
                    let (fx, fy) = (cx * side, cy * side);
                    let (bx, by) = (gx + ux * along + fx * (off + hd), gy + uy * along + fy * (off + hd));
                    // (no other gate's opening there)
                    let clear = (0..self.gates.len() / 5).all(|o| {
                        o == g || {
                            let (ox, oy) = (self.gates[o * 5], self.gates[o * 5 + 1]);
                            (ox - bx).hypot(oy - by) > self.gates[o * 5 + 4] / 2.0 + 0.6 + hl
                        }
                    });
                    // (outside: no road edge between the wall and its front, or it would stand in the road)
                    let verge = side > 0.0 || {
                        let (sx, sy) = (gx + ux * along + fx * 0.06, gy + uy * along + fy * 0.06);
                        y.room(sx, sy, -fy, fx, -hl, hl, off + 2.0 * hd, -9.0) >= off + 2.0 * hd - 0.06 - 1e-3
                    };
                    // (the box's along direction with its front (f) on its right: u' = (-fy, fx))
                    if clear && verge && !y.walled(bx, by, gx + fx * 0.3, gy + fy * 0.3) && self.free_box(y, bx, by, -fy, fx, hl, hd, -9.0) {
                        let age = (h01(seed, 655 + k) * 16.0) as u32;
                        let v = model | ((paint & 7) << 3) | (age.min(15) << 6) | home_bits(seed, k as u32);
                        let j = (h01(seed, 657 + k) - 0.5) * 0.5;
                        let (jx, jy) = (fx * j.cos() - fy * j.sin(), fx * j.sin() + fy * j.cos());
                        if !self.put(y, T_BIN, bx, by, jx, jy, v, hl, hd) {
                            break;
                        }
                        done += 1;
                    } else {
                        break;
                    }
                    k += 1;
                }
                if done > 0 {
                    return;
                }
            }
        }
    }
}

#[wasm_bindgen]
impl BinSites {
    #[wasm_bindgen(constructor)]
    pub fn new() -> BinSites {
        BinSites { gates: Vec::new(), info: HashMap::new(), ends: Vec::new(), sbox: Vec::new(), sfirst: Vec::new(), sring: vec![0], spts: Vec::new(), placed: Vec::new(), plants: Vec::new(), gardens: Vec::new(), out: Vec::new(), litter: Vec::new(), ctx_n: [0; 6], area: 0.0, ox: 0.0, oy: 0.0 }
    }

    /** the yard plants of the chunk's buildings, as the preset deals them (src/gen/yardPlants.ts, the yard-plants
     *  session's): `taken` x, y from the chunk centre (cx, cy) and radius, a circle each (yardTaken); `gardens` x, y from
     *  the centre, half long, half short, heading in 256ths of a turn clockwise from north, kind, 0 (yardGardens). No
     *  bin is put on them (a gate bin grew through a bougainvillea in the first look) */
    pub fn plants(&mut self, taken: &[f32], gardens: &[f32], cx: f32, cy: f32) {
        for t in taken.chunks_exact(3) {
            self.plants.extend_from_slice(&[cx + t[0], cy + t[1], t[2]]);
        }
        for g in gardens.chunks_exact(7) {
            let h = g[4] * std::f32::consts::TAU / 256.0;
            self.gardens.extend_from_slice(&[cx + g[0], cy + g[1], h.sin(), h.cos(), g[2], g[3]]);
        }
    }

    /** a job starts: the chunk's centre and size (m) */
    pub fn begin(&mut self, ox: f32, oy: f32, size: f32) {
        self.gates.clear();
        self.info.clear();
        self.ends.clear();
        self.sbox.clear();
        self.sfirst.clear();
        self.sring.clear();
        self.sring.push(0);
        self.spts.clear();
        self.placed.clear();
        self.plants.clear();
        self.gardens.clear();
        self.out.clear();
        self.ctx_n = [0; 6];
        self.area = size * size;
        self.ox = ox;
        self.oy = oy;
    }

    /** the chunk's own gates (every width): their points quantised from (cx, cy), headings (256 a turn: the street on
     *  the left), widths (dm) */
    pub fn gates(&mut self, gq: &[i16], head: &[u8], w: &[u8], cx: f32, cy: f32, q: f32) {
        for k in 0..w.len().min(head.len()).min(gq.len() / 2) {
            let a = head[k] as f32 / 256.0 * std::f32::consts::TAU;
            self.gates.extend_from_slice(&[cx + gq[2 * k] as f32 * q, cy + gq[2 * k + 1] as f32 * q, a.cos(), a.sin(), (w[k] as f32 / 10.0).max(0.8)]);
        }
    }

    /** the road pack's surfaces of a chunk (as Yard::roads takes them, with their kinds: src/data/pack.ts rsKind) */
    #[allow(clippy::too_many_arguments)]
    pub fn surfaces(&mut self, kind: &[u8], ring_first: &[u32], rings: &[u16], ring_vert: &[u32], ring_len: &[u16], verts: &[i32], r_lo: u32,
        v_lo: u32, cx: f32, cy: f32, q: f32) {
        let reach = self.area.sqrt() / 2.0 + 40.0;
        for (i, &rf) in ring_first.iter().enumerate() {
            if kind.get(i).copied().unwrap_or(0) == 2 {
                continue;
            }
            let (mut x0, mut y0, mut x1, mut y1) = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
            let first = self.sring.len() as u32 - 1;
            for r in rf..rf + rings.get(i).copied().unwrap_or(0) as u32 {
                let r = (r - r_lo) as usize;
                if r >= ring_vert.len() {
                    continue;
                }
                let v0 = (ring_vert[r] - v_lo) as usize;
                let n = ring_len[r] as usize;
                if (v0 + n) * 2 > verts.len() || n < 3 {
                    continue;
                }
                for k in 0..n {
                    let (x, y) = (cx + verts[(v0 + k) * 2] as f32 * q, cy + verts[(v0 + k) * 2 + 1] as f32 * q);
                    self.spts.extend_from_slice(&[x, y]);
                    x0 = x0.min(x);
                    y0 = y0.min(y);
                    x1 = x1.max(x);
                    y1 = y1.max(y);
                }
                self.sring.push(self.spts.len() as u32 / 2);
            }
            let last = self.sring.len() as u32 - 1;
            if last == first || (x0.max(self.ox - reach) > x1.min(self.ox + reach)) || (y0.max(self.oy - reach) > y1.min(self.oy + reach)) {
                // (none of it near: dropped)
                self.spts.truncate(self.sring[first as usize] as usize * 2);
                self.sring.truncate(first as usize + 1);
                continue;
            }
            self.sbox.extend_from_slice(&[x0, y0, x1, y1]);
            self.sfirst.extend_from_slice(&[first, last]);
        }
    }

    /** the road pack's lines of a chunk (quantised from (cx, cy)): the carriageways' centre lines' (kind 40) ends */
    pub fn lines(&mut self, kind: &[u8], len: &[u16], first: &[u32], verts: &[i32], v_lo: u32, cx: f32, cy: f32, q: f32) {
        for k in 0..kind.len().min(len.len()).min(first.len()) {
            let n = len[k] as usize;
            if kind[k] != 40 || n < 2 {
                continue;
            }
            let v0 = (first[k] - v_lo) as usize;
            if (v0 + n) * 2 > verts.len() {
                continue;
            }
            let p = |i: usize| (cx + verts[(v0 + i) * 2] as f32 * q, cy + verts[(v0 + i) * 2 + 1] as f32 * q);
            for (a, b) in [(0, 1), (n - 1, n - 2)] {
                let ((x, y), (x1, y1)) = (p(a), p(b));
                let l = (x1 - x).hypot(y1 - y).max(1e-6);
                self.ends.extend_from_slice(&[x, y, (x1 - x) / l, (y1 - y) / l]);
            }
        }
    }

    /**
     * A building of the chunk, as the building-detail job plans it: its pack index, kind, context and seed; its
     * outline (x, y corners), the index of its front edge (the pack's; 255 none), its door's and its yard tanks'
     * spots (NaN: none). A house may get a bin in its yard; a shop a drum at its front; a market a skip.
     */
    /**
     * The chunk's buildings, one call: `meta` four a building (pack index, kind, context, seed), `front` its front edge
     * (255 none), `spots` four (door x, y, yard tanks x, y: NaN none), `lens` its outline's corners, `rings` the
     * outlines' x, y run on one after another. Then `finish`.
     */
    pub fn buildings(&mut self, y: &mut Yard, meta: &[u32], front: &[u8], spots: &[f32], lens: &[u16], rings: &[f32]) {
        let n = lens.len().min(front.len()).min(meta.len() / 4).min(spots.len() / 4);
        let mut v = 0usize;
        for k in 0..n {
            let m = lens[k] as usize;
            if (v + m) * 2 > rings.len() {
                break;
            }
            let (a, s) = (&meta[k * 4..k * 4 + 4], &spots[k * 4..k * 4 + 4]);
            self.building(y, a[0], a[1], a[2], a[3], &rings[v * 2..(v + m) * 2], front[k] as u32, s[0], s[1], s[2], s[3]);
            v += m;
        }
    }
}

/** of the home bins, the share waiting for the lorry, full over the rim with the lid up, and of those the share with
 *  flies about them (an estimate: the houses are collected from about once a week) */
const FULL_RATE: f32 = 0.35;
const FULL_FLIES: f32 = 0.6;
/// a home bin's variant bits 10-14 (wasm/accra-bins): shut and clean, or full, with flies or without; nothing lies round
/// it (it stands by a drain or a wall more often than not) and no roaches, until the editor puts them there
fn home_bits(seed: u32, k: u32) -> u32 {
    let none = 2 | 16;
    (if h01(seed, 690 + k) >= FULL_RATE { none | 4 | 8 } else if h01(seed, 694 + k) < FULL_FLIES { none } else { none | 8 }) << 10
}

impl BinSites {
    #[allow(clippy::too_many_arguments)]
    fn building(&mut self, y: &mut Yard, b: u32, typ: u32, ctx: u32, seed: u32, ring: &[f32], front: u32, door_x: f32, door_y: f32,
        tank_x: f32, tank_y: f32) {
        let ctx = ctx.min(5);
        self.info.insert(b, (typ, ctx, seed));
        self.ctx_n[ctx as usize] += 1;
        let n = ring.len() / 2;
        if n < 3 || !y.ready {
            return;
        }
        // (the ring's turn, for which side of an edge is out)
        let mut area = 0.0;
        for k in 0..n {
            let (a, c) = (2 * k, 2 * ((k + 1) % n));
            area += ring[a] * ring[c + 1] - ring[c] * ring[a + 1];
        }
        let cw = area < 0.0;
        let edge = |k: usize| {
            let (a, c) = (2 * k, 2 * ((k + 1) % n));
            // (a counter-clockwise ring has its inside on the left of each edge, so the right is out; a clockwise one reversed)
            let (ax, ay, bx, by) = if cw { (ring[c], ring[c + 1], ring[a], ring[a + 1]) } else { (ring[a], ring[a + 1], ring[c], ring[c + 1]) };
            let l = (bx - ax).hypot(by - ay);
            (ax, ay, (bx - ax) / l.max(1e-6), (by - ay) / l.max(1e-6), l)
        };
        let (mut fmx, mut fmy) = (f32::NAN, f32::NAN);
        if (front as usize) < n {
            let (ax, ay, ux, uy, l) = edge(front as usize);
            fmx = ax + ux * l / 2.0;
            fmy = ay + uy * l / 2.0;
        }
        let me = b as f32;
        if house(typ) && h01(seed, 660) < YARD_RATE[ctx as usize] {
            // ---- a bin in the yard: against a back or side wall, the spot farthest from the front, clear of the door and tanks
            // (a drum in four of ten yards that have a bin in the informal compounds, where painted oil drums are the
            // common bin; one in five elsewhere; the wheelie in the rest)
            let model = if h01(seed, 661) >= if ctx == 0 { 0.6 } else { 0.8 } { M_DRUM } else { M_WHEELIE };
            let (hl, hd) = half(model);
            let mut best: Option<(f32, f32, f32, f32, f32)> = None;
            for k in 0..n {
                if k as u32 == front {
                    continue;
                }
                let (ax, ay, ux, uy, l) = edge(k);
                if l < 2.0 * hl + 0.6 {
                    continue;
                }
                let (nx, ny) = (uy, -ux);
                for t in [0.25f32, 0.5, 0.75, 0.12, 0.88] {
                    let along = accra_ground::small::clamp(l * t, hl + 0.3, l - hl - 0.3);
                    let (bx, by) = (ax + ux * along + nx * (0.3 + hd), ay + uy * along + ny * (0.3 + hd));
                    if (!door_x.is_nan() && (bx - door_x).hypot(by - door_y) < 1.8) || (!tank_x.is_nan() && (bx - tank_x).hypot(by - tank_y) < 2.2) {
                        continue;
                    }
                    let score = if fmx.is_nan() { h01(seed, 662 + k as u32) } else { (bx - fmx).hypot(by - fmy) };
                    if best.map_or(true, |b| score > b.0) && self.free_box(y, bx, by, ux, uy, hl, hd + 0.3, me) {
                        best = Some((score, bx, by, nx, ny));
                    }
                }
            }
            if let Some((_, bx, by, nx, ny)) = best {
                let paint = pick(h01(seed, 663), &[0.3, 0.08, 0.2, 0.1, 0.12, 0.05, 0.1, 0.05]);
                let age = (8.0 + h01(seed, 664) * 8.0) as u32;
                // (its back to the wall: its front faces out of it)
                let about = if model == M_WHEELIE { home_bits(seed, 2) } else { 0 };
                self.put(y, T_BIN, bx, by, nx, ny, model | (paint << 3) | (age.min(15) << 6) | about, hl, hd);
            }
        } else if (typ == TY_MIXED || typ == TY_KIOSK) && (front as usize) < n && h01(seed, 665) < 0.3 {
            // ---- a drum at a shop's front, off the road, beside its middle
            let (ax, ay, ux, uy, l) = edge(front as usize);
            let (nx, ny) = (uy, -ux);
            let (hl, hd) = half(M_DRUM);
            for t in [0.2f32, 0.8, 0.5] {
                let along = accra_ground::small::clamp(l * t, hl + 0.2, (l - hl - 0.2).max(hl + 0.2));
                let (bx, by) = (ax + ux * along + nx * (0.35 + hd), ay + uy * along + ny * (0.35 + hd));
                if !door_x.is_nan() && (bx - door_x).hypot(by - door_y) < 1.2 {
                    continue;
                }
                if self.free_box(y, bx, by, ux, uy, hl, hd + 0.2, me) {
                    let paint = pick(h01(seed, 666), &[0.25, 0.2, 0.15, 0.12, 0.1, 0.06, 0.07, 0.05]);
                    if self.put(y, T_BIN, bx, by, nx, ny, M_DRUM | (paint << 3) | (((8.0 + h01(seed, 667) * 8.0) as u32).min(15) << 6), hl, hd) {
                        break;
                    }
                }
            }
        } else if typ == TY_MARKET && h01(seed, 668) < 0.7 {
            // ---- a skip by a market: along one of its walls, a metre off, its long side to the wall
            for k0 in 0..n {
                let k = (k0 + (h01(seed, 669) * n as f32) as usize) % n;
                let (ax, ay, ux, uy, l) = edge(k);
                if l < 2.0 * SKIP_HL + 1.0 {
                    continue;
                }
                let (nx, ny) = (uy, -ux);
                let (bx, by) = (ax + ux * l / 2.0 + nx * (1.0 + SKIP_HD), ay + uy * l / 2.0 + ny * (1.0 + SKIP_HD));
                if self.free_box(y, bx, by, ux, uy, SKIP_HL, SKIP_HD + 0.5, me) {
                    // (its back to the market: its front, a long side, faces out)
                    if self.skip_with_heaps(y, seed, bx, by, nx, ny) {
                        break;
                    }
                }
            }
        }
    }

}

#[wasm_bindgen]
impl BinSites {
    /** the gates' bins and the junctions' skips, once the chunk's buildings are in; the records in `take` */
    pub fn finish(&mut self, y: &mut Yard) {
        if !y.ready {
            return;
        }
        for g in 0..self.gates.len() / 5 {
            self.gate_bins(y, g);
        }
        // ---- skips at junctions: the chunk's share by its buildings' contexts
        let tot: u32 = self.ctx_n.iter().sum();
        if tot == 0 {
            return;
        }
        let km2 = self.area / 1e6;
        let want: f32 = (0..6).map(|c| SKIP_KM2[c] * self.ctx_n[c] as f32 / tot as f32).sum::<f32>() * km2;
        let cseed = ((self.ox * 0.5) as i32 as u32).wrapping_mul(2_654_435_761) ^ ((self.oy * 0.5) as i32 as u32);
        let mut want = want.floor() as u32 + (h01(cseed, 670) < want.fract()) as u32;
        // the junctions: carriageway ends three or more meet at, in this chunk
        let half = (self.area.sqrt()) / 2.0;
        let mut seen: Vec<(f32, f32)> = Vec::new();
        let mut juncs: Vec<(f32, f32, Vec<(f32, f32)>)> = Vec::new();
        for e in self.ends.chunks_exact(4) {
            if (e[0] - self.ox).abs() > half || (e[1] - self.oy).abs() > half || seen.iter().any(|s| (s.0 - e[0]).hypot(s.1 - e[1]) < 1.5) {
                continue;
            }
            seen.push((e[0], e[1]));
            let arms: Vec<(f32, f32)> = self.ends.chunks_exact(4).filter(|f| (f[0] - e[0]).hypot(f[1] - e[1]) < 1.5).map(|f| (f[2], f[3])).collect();
            if arms.len() >= 3 {
                juncs.push((e[0], e[1], arms));
            }
        }
        // (in an order of their own, so the share falls on junctions spread over the chunk)
        let place = |j: usize| h01(cseed ^ (juncs[j].0 as i32 as u32) ^ ((juncs[j].1 as i32 as u32) << 11), 671);
        let mut order: Vec<usize> = (0..juncs.len()).collect();
        accra_ground::small::sort(&mut order, |&a, &b| place(a).total_cmp(&place(b)).is_lt());
        for (jx, jy, arms) in order.into_iter().map(|j| &juncs[j]) {
            let (jx, jy) = (*jx, *jy);
            if want == 0 {
                break;
            }
            // the corners: between neighbouring arms, along the bisector, past the road's edges there
            let mut ang: Vec<f32> = arms.iter().map(|a| a.1.atan2(a.0)).collect();
            accra_ground::small::sort(&mut ang, |a, b| a.total_cmp(b).is_lt());
            let mut placed = false;
            for k in 0..ang.len() {
                let (a0, mut a1) = (ang[k], ang[(k + 1) % ang.len()]);
                if a1 <= a0 {
                    a1 += std::f32::consts::TAU;
                }
                if a1 - a0 < 1.0 {
                    continue;
                }
                let m = (a0 + a1) / 2.0;
                let (dx, dy) = (m.cos(), m.sin());
                let edge = Self::last_road_edge(y, jx, jy, dx, dy, 25.0);
                if edge <= 0.0 {
                    continue;
                }
                // (the skip's middle a metre and its half depth past the road's edge, its front to the junction)
                let d = edge + 1.0 + SKIP_HD;
                let (bx, by) = (jx + dx * d, jy + dy * d);
                if Self::in_building(y, bx, by) || y.walled(jx + dx * edge, jy + dy * edge, bx, by) {
                    continue;
                }
                if self.free_box(y, bx, by, dy, -dx, SKIP_HL, SKIP_HD + 0.3, -9.0) {
                    let s = cseed ^ (bx as i32 as u32).wrapping_mul(31) ^ (by as i32 as u32);
                    if self.skip_with_heaps(y, s, bx, by, -dx, -dy) {
                        placed = true;
                        break;
                    }
                }
            }
            if placed {
                want -= 1;
            }
        }
    }

    /** after `finish`: the skips placed, each with the strips before and behind it its litter could lie on. How many (0:
     *  nothing more to ask; a chunk has one or two, most none) */
    pub fn litter_begin(&mut self) -> u32 {
        self.litter.clear();
        for (o, r) in self.out.chunks_exact(7).enumerate() {
            if r[0] == T_SKIP {
                self.litter.push(Strips::of(o * 7 + 4, r[1] as f64, r[2] as f64, r[3] as f64));
            }
        }
        self.litter.len() as u32
    }

    /** the road pack's lines of a chunk near (quantised from (cx, cy)): its kerbs, drains, ditches, crossings and
     *  barriers; `w` their widths (dm) */
    #[allow(clippy::too_many_arguments)]
    pub fn litter_lines(&mut self, kind: &[u8], len: &[u16], first: &[u32], w: &[u8], verts: &[i32], v_lo: u32, cx: f64, cy: f64, q: f64) {
        for k in 0..kind.len().min(len.len()).min(first.len()).min(w.len()) {
            // (src/gen/roads.ts LK)
            let half = match kind[k] {
                0 | 1 => 0.15,
                10..=13 => (w[k] as f64 / 10.0).max(0.4) / 2.0 + 0.15,
                31 => 0.2,
                32 => 0.3,
                _ => continue,
            };
            self.litter_line(verts, (first[k] - v_lo) as usize, len[k] as usize, cx, cy, q, half);
        }
    }

    /** the compound walls of a chunk near */
    pub fn litter_walls(&mut self, len: &[u16], first: &[u32], verts: &[i32], v_lo: u32, cx: f64, cy: f64, q: f64) {
        for k in 0..len.len().min(first.len()) {
            self.litter_line(verts, (first[k] - v_lo) as usize, len[k] as usize, cx, cy, q, 0.12);
        }
    }

    /** each skip told where its litter lies (its variant's bits 10-11: 0 before it, 1 behind it, 2 nowhere, and then no
     *  roaches either, bit 14: wasm/accra-bins) */
    pub fn litter_end(&mut self) {
        for s in self.litter.drain(..) {
            let side = s.side();
            self.out[s.at] = (self.out[s.at] as u32 | side << 10 | ((side == 2) as u32) << 14) as f32;
        }
    }

    /** the records placed: type, x, y, heading (clockwise from north), variant, half sizes along and out */
    pub fn take(&self) -> Vec<f32> {
        self.out.clone()
    }
}

/** points across a strip, along it, and in both */
const ACROSS: [f64; 3] = [1.12, 1.45, 1.8];
const ALONG: usize = 9;
const STRIP: usize = ACROSS.len() * ALONG;
/** where a skip's litter could lie: the strip before its front, then the one behind it, a drain, a kerb or a wall through
 *  either (the litter would hang over the channel or go into the stone) marked as it is met */
struct Strips {
    /** its variant's place in `out` */
    at: usize,
    x: f64,
    y: f64,
    /** from (x, y) */
    pts: [[f64; 2]; 2 * STRIP],
    taken: [bool; 2 * STRIP],
}
impl Strips {
    fn of(at: usize, x: f64, y: f64, head: f64) -> Strips {
        let (fx, fy) = (head.sin(), head.cos());
        let mut pts = [[0.0; 2]; 2 * STRIP];
        let mut k = 0;
        for side in [1.0, -1.0] {
            for out in ACROSS {
                for i in 0..ALONG {
                    let a = -1.6 + 0.4 * i as f64;
                    pts[k] = [fx * out * side + fy * a, fy * out * side - fx * a];
                    k += 1;
                }
            }
        }
        Strips { at, x, y, pts, taken: [false; 2 * STRIP] }
    }

    /// a wall's or a drain's piece from (ax, ay), along (dx, dy), `half` a side
    fn cross(&mut self, ax: f64, ay: f64, dx: f64, dy: f64, half: f64) {
        let (ax, ay) = (ax - self.x, ay - self.y);
        let l2 = dx * dx + dy * dy;
        let l2 = if l2 > 0.0 { l2 } else { 1.0 };
        let off = |px: f64, py: f64| {
            let u = ((px * dx + py * dy) / l2).clamp(0.0, 1.0);
            let (ex, ey) = (px - dx * u, py - dy * u);
            ex * ex + ey * ey
        };
        if off(-ax, -ay) > (3.0 + half) * (3.0 + half) {
            return;
        }
        let r = half + 0.12;
        for (p, t) in self.pts.iter().zip(&mut self.taken) {
            *t |= off(p[0] - ax, p[1] - ay) < r * r;
        }
    }

    /// 0 before its front, 1 behind it, 2 nowhere (a point met is let by)
    fn side(&self) -> u32 {
        let hit = |s: &[bool]| s.iter().filter(|&&t| t).count();
        if hit(&self.taken[..STRIP]) <= 1 { 0 } else if hit(&self.taken[STRIP..]) <= 1 { 1 } else { 2 }
    }
}

impl BinSites {
    /** a polyline `half` wide a side, against every skip's strips */
    #[allow(clippy::too_many_arguments)]
    fn litter_line(&mut self, verts: &[i32], v0: usize, n: usize, cx: f64, cy: f64, q: f64, half: f64) {
        if (v0 + n) * 2 > verts.len() {
            return;
        }
        for e in verts[v0 * 2..(v0 + n) * 2].windows(4).step_by(2) {
            let (ax, ay) = (cx + e[0] as f64 * q, cy + e[1] as f64 * q);
            let (dx, dy) = ((e[2] - e[0]) as f64 * q, (e[3] - e[1]) as f64 * q);
            for s in &mut self.litter {
                s.cross(ax, ay, dx, dy, half);
            }
        }
    }

    /** a skip at (x, y) facing (fx, fy), and its heaps of bags at its ends where they fit */
    fn skip_with_heaps(&mut self, y: &mut Yard, seed: u32, x: f32, yy: f32, fx: f32, fy: f32) -> bool {
        let paint = pick(h01(seed, 680), &[0.25, 0.3, 0.2, 0.15, 0.1]);
        let age = (6.0 + h01(seed, 681) * 10.0) as u32;
        if !self.put(y, T_SKIP, x, yy, fx, fy, 3 | (paint << 3) | (age.min(15) << 6), SKIP_HL, SKIP_HD) {
            return false;
        }
        let (ux, uy) = (fy, -fx);
        let heaps = if h01(seed, 682) < 0.35 { 2 } else if h01(seed, 683) < 0.75 { 1 } else { 0 };
        let first = if h01(seed, 684) < 0.5 { 1.0 } else { -1.0 };
        let mut n = 0;
        for s in [first, -first] {
            if n >= heaps {
                break;
            }
            let (hx, hy) = (x + ux * s * (SKIP_HL + HEAP_R + 0.1) + fx * 0.3, yy + uy * s * (SKIP_HL + HEAP_R + 0.1) + fy * 0.3);
            if self.free_box(y, hx, hy, ux, uy, HEAP_R, HEAP_R, -9.0) {
                if self.put(y, T_HEAP, hx, hy, fx, fy, 5 | ((h01(seed, 685 + n) * 8.0) as u32) << 3, HEAP_R, HEAP_R) {
                    n += 1;
                }
            }
        }
        true
    }
}

impl Default for BinSites {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a 20 x 10 m compound walled round, its gate in the south wall at x 10, a house in the middle, a road south
    fn scene() -> Yard {
        let mut y = Yard::new();
        y.begin(0.0, 0.0, 200.0);
        let q = 0.05;
        let wall = |x0: f32, y0: f32, x1: f32, y1: f32| [(x0 / q) as i32, (y0 / q) as i32, (x1 / q) as i32, (y1 / q) as i32];
        // (the south wall in two pieces either side of the 3 m gate, then east, north, west)
        let mut v: Vec<i32> = Vec::new();
        for w in [wall(0.0, 0.0, 8.5, 0.0), wall(11.5, 0.0, 20.0, 0.0), wall(20.0, 0.0, 20.0, 12.0), wall(20.0, 12.0, 0.0, 12.0), wall(0.0, 12.0, 0.0, 0.0)] {
            v.extend_from_slice(&w);
        }
        y.walls(&v, &[2, 2, 2, 2, 2], 0.0, 0.0, q);
        // (the house: 6 to 14 x, 4 to 9 y)
        let ring: Vec<i32> = [(6.0, 4.0), (14.0, 4.0), (14.0, 9.0), (6.0, 9.0)].iter().flat_map(|&(x, yy)| [(x / q) as i32, (yy / q) as i32]).collect();
        y.outlines(&[0], &[0], &[4], &ring, 0, 0, 7, 0.0, 0.0, q, true);
        // (the road's edge 3 m south of the wall, its far edge 9 m)
        let road: Vec<i32> = [(-30.0, -3.0), (50.0, -3.0), (50.0, -9.0), (-30.0, -9.0)].iter().flat_map(|&(x, yy)| [(x / q) as i32, (yy / q) as i32]).collect();
        y.roads(&[0], &[1], &[0], &[4], &road, 0, 0, 0.0, 0.0, q);
        y.build();
        y
    }

    #[test]
    fn a_gate_bin_stands_on_the_verge() {
        let mut y = scene();
        let mut s = BinSites::new();
        s.begin(0.0, 0.0, 200.0);
        // (the gate at (10, 0), along +x: compound on the right of +x is -y... so along -x: the street (south) on the left)
        let a = (std::f32::consts::PI / std::f32::consts::TAU * 256.0) as u8;
        s.gates(&[(10.0 / 0.05) as i16, 0], &[a], &[30], 0.0, 0.0, 0.05);
        s.info.insert(7, (TY_COMPOUND, 3, 1));
        // (whatever the seed says, try until a bin: the rate is a chance; the road's surface south of its edge)
        s.surfaces(&[0], &[0], &[1], &[0], &[4], &[(-30.0f32 / 0.05) as i32, (-3.0f32 / 0.05) as i32, (50.0f32 / 0.05) as i32, (-3.0f32 / 0.05) as i32,
            (50.0f32 / 0.05) as i32, (-9.0f32 / 0.05) as i32, (-30.0f32 / 0.05) as i32, (-9.0f32 / 0.05) as i32], 0, 0, 0.0, 0.0, 0.05);
        let mut found = false;
        for k in 0..40 {
            s.out.clear();
            s.placed.clear();
            s.gates[1] = k as f32 * 0.051;
            s.gate_bins(&mut y, 0);
            if !s.out.is_empty() {
                let (bx, by) = (s.out[1], s.out[2]);
                assert!(by < -0.4 && by > -2.6, "on the verge between the wall and the road: {by}");
                assert!((bx - 10.0).abs() > 1.5 + 0.45, "beside the gate, not in it: {bx}");
                found = true;
                break;
            }
        }
        assert!(found, "a bin at some gate");
    }

    #[test]
    fn a_yard_bin_against_the_back_wall() {
        let mut y = scene();
        let mut s = BinSites::new();
        s.begin(0.0, 0.0, 200.0);
        let ring = [6.0, 4.0, 14.0, 4.0, 14.0, 9.0, 6.0, 9.0];
        let mut found = false;
        for seed in 0..60 {
            s.out.clear();
            s.placed.clear();
            s.building(&mut y, 7, TY_COMPOUND, 0, seed, &ring, 0, 10.0, 4.0, f32::NAN, f32::NAN);
            if !s.out.is_empty() {
                let (bx, by) = (s.out[1], s.out[2]);
                assert!(!(bx > 6.0 && bx < 14.0 && by > 4.0 && by < 9.0), "not inside the house: {bx} {by}");
                assert!(by > 0.3 && by < 11.7 && bx > 0.3 && bx < 19.7, "inside the compound: {bx} {by}");
                assert!(by > 4.0, "not on the front (south) side: {by}");
                found = true;
                break;
            }
        }
        assert!(found);
    }

    #[test]
    fn litter_keeps_off_drains_and_walls() {
        // a skip at (5, 5) facing north: its strips at y 6.1 to 6.8 and 3.2 to 3.9
        let side = |drain: bool, wall: bool| {
            let mut b = BinSites::new();
            b.begin(0.0, 0.0, 100.0);
            b.out.extend_from_slice(&[T_BIN, 1.0, 1.0, 0.0, 0.0, 0.3, 0.3, T_SKIP, 5.0, 5.0, 0.0, 3.0, 1.75, 1.02]);
            assert_eq!(b.litter_begin(), 1);
            // (points every 0.05 m: a lane line and a drain along y 6.4; a wall along y 3.5)
            b.litter_lines(&[20], &[2], &[7], &[1], &[0, 128, 200, 128], 7, 0.0, 0.0, 0.05);
            if drain {
                b.litter_lines(&[10], &[2], &[7], &[6], &[0, 128, 200, 128], 7, 0.0, 0.0, 0.05);
            }
            if wall {
                b.litter_walls(&[2], &[0], &[0, 70, 200, 70], 0, 0.0, 0.0, 0.05);
            }
            b.litter_end();
            assert_eq!(b.out[4], 0.0, "the bin beside it left as it was");
            b.out[11] as u32
        };
        assert_eq!(side(false, false), 3);
        assert_eq!(side(false, true), 3);
        assert_eq!(side(true, false), 3 | 1 << 10);
        assert_eq!(side(true, true), 3 | 2 << 10 | 1 << 14);
    }

    #[test]
    fn clear_of_the_yard_plants() {
        let mut b = BinSites::new();
        b.begin(0.0, 0.0, 100.0);
        // a shrub 0.5 m round at (11, 10) from a chunk centre at (10, 10); a garden at (13, 10), 2 x 1 m, its long side
        // east (heading 64/256 of a turn)
        b.plants(&[1.0, 0.0, 0.5], &[3.0, 0.0, 1.0, 0.5, 64.0, 0.0, 0.0], 10.0, 10.0);
        // a wheelie (0.36 along x, 0.42 out) at (10, 10): 0.64 m from the shrub's middle, clear of it
        assert!(b.clear_of_plants(10.0, 10.0, 1.0, 0.0, 0.36, 0.42));
        // at (10.2, 10): 0.44 m, in it
        assert!(!b.clear_of_plants(10.2, 10.0, 1.0, 0.0, 0.36, 0.42));
        // in the garden (x 12 to 14), and just clear of it along y
        assert!(!b.clear_of_plants(12.2, 10.0, 1.0, 0.0, 0.36, 0.42));
        assert!(b.clear_of_plants(13.0, 11.0, 1.0, 0.0, 0.36, 0.42));
    }
}
