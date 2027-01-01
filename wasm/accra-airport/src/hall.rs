//! Terminal 3's check-in hall (docs/research/airport): its floor, walls, roof and islands, and what stands in it.
//! The hall's own axes: x along the building (the check-in islands stand at -35, 0 and 35), y from the passport wall (0) out to the glass front (52.8), z from its floor.
//! What stands once is in the shell; what stands many times is a part, made once, with its places.
use accra_rooms::{finish::*, lift::Mark, shape::*, Mesh, Spot, P};
use crate::gallery::{wall, STAIR0, STAIR1};
use crate::moves::Moves;
use crate::walk::Walk;
use wasm_bindgen::prelude::*;

pub(crate) type C = [u8; 3];
/// finishes of the terminal's own (src/airport/hallShader.ts): stone slabs, the roof's ribbed deck, back-painted glass in panels, moulded leaves; plaid woven bags, ribbed treads, pierced steel, rubber, the upper floors' broad flags, tarmac, frosted squares
pub const SLAB: u8 = 40; pub const DECK: u8 = 41; pub const PANEL: u8 = 42; pub const LEAF: u8 = 43; pub const WOVEN: u8 = 44; pub const RIBS: u8 = 45; pub const CLAD: u8 = 57; /** a toilet's mirror: its colour says where on it (red), the room's depth and height (green), its width and whose it is (blue) */ pub const MIRRORED: u8 = 58; pub const PIERCED: u8 = 46; pub const RUBBER: u8 = 47; pub const FLAG: u8 = 48; pub const ROAD: u8 = 49; pub const FROST: u8 = 50; pub const BRUSHED: u8 = 51;
pub(crate) const NAVY: C = [20, 42, 76]; pub(crate) const BLACK: C = [26, 27, 31]; pub(crate) const PALE: C = [216, 233, 229]; pub(crate) const TEAL: C = [12, 116, 128]; pub(crate) const AQUA: C = [66, 172, 178]; pub(crate) const WHITE: C = [238, 242, 244];
pub(crate) const COPPER: C = [168, 98, 62]; pub(crate) const CREAM: C = [224, 214, 194]; pub(crate) const COAL: C = [62, 63, 69]; pub(crate) const GREY: C = [139, 136, 134]; pub(crate) const ASH: C = [178, 174, 168]; pub(crate) const STEEL: C = [178, 181, 184]; pub(crate) const PLASTER: C = [234, 238, 240]; pub(crate) const MULLION: C = [118, 120, 122]; pub(crate) const GLASS: C = [255, 255, 255];
/// the hall's edges: its ends, its depth, and the bay before it with the doors to the kerb
pub const X0: f32 = -55.7; pub const X1: f32 = 55.8; pub const DEEP: f32 = 39.2; pub const BAY0: f32 = -39.6; pub const BAY1: f32 = 37.3; pub const FRONT: f32 = 52.8;
/// the way through to passport control, and how far its lobby goes back
pub const WAY0: f32 = -33.0; pub const WAY1: f32 = 22.0; pub const LOBBY: f32 = -13.0;
/// where the roof's trusses run, the pilasters under them, and the panels of triangles on the passport wall
pub(crate) const BEAMS: [f32; 6] = [-37.9, -21.6, -5.4, 10.9, 27.1, 43.4];
/// each island: its middle, how many desks a side
pub const ISLANDS: [(f32, usize); 3] = [(-35.0, 10), (0.0, 8), (35.0, 10)];
const PITCH: f32 = 2.05; const HALF: f32 = 4.3; const MID: f32 = 20.4; const HEAD: f32 = 3.05; const TOP: f32 = 3.9;
/// a tile of the floor's pattern
const TILE: f32 = 1.2;
/// the underside of the roof's deck
pub fn deck(y: f32) -> f32 { 12.3 - 5.6 * (y.max(0.0) / FRONT).powf(1.3) }

/// a thing that stands many times: its mesh, its glass, and where (matrices for three)
pub struct Part { pub name: &'static str, pub mesh: Mesh, pub at: Vec<f32>, /** the same seen from farther off; empty where it would not be a quarter lighter */ pub far: Mesh }
/// `signs`: middle (3), way along (2), width, height, which; `lamps`: place, kind (0 pendant, 1 under a canopy, 2 in a low ceiling, 3 in a booth); `cams`: the security cameras (place, the way each looks, how far down)
#[wasm_bindgen]
pub struct Hall { pub(crate) edits: crate::edit::Edits, pub(crate) solid: Mesh, pub(crate) glass: Mesh, pub(crate) roof: Mesh, pub(crate) sky: Mesh, pub(crate) parts: Vec<Part>, pub(crate) signs: Vec<f32>, pub(crate) lamps: Vec<f32>, pub(crate) walk: Walk, pub(crate) moves: Moves, pub(crate) cams: Vec<f32>, pub(crate) screens: Vec<f32>, pub(crate) lifts: Vec<crate::terminal::Bank>, /** where the mall's shops have branches: a front's middle and way, its width, depth and height, which shop */ pub(crate) shops: Vec<[f32; 9]>, /** rooms with no way to see out but by their own door: from and to (x, y, z each), and which door */ pub(crate) shut: Vec<([f32; 6], usize)> }

pub(crate) fn hash(a: i32, b: i32) -> f32 { let mut h = (a as u32).wrapping_mul(0x9E37_79B1) ^ (b as u32).wrapping_mul(0x85EB_CA77); h ^= h >> 15; h = h.wrapping_mul(0x2C1B_3C6D); h ^= h >> 12; h = h.wrapping_mul(0x297A_2D39); h ^= h >> 15; (h & 0xFFFF) as f32 / 65535.0 }
/// a thin tube between two places, open at its ends (they are inside others)
pub(crate) fn rod(m: &mut Mesh, a: P, b: P, r: f32, n: usize, c: C, f: u8) { tube(m, &[a, b], &[r, r], n, c, f); }
/// a wall facing out of its frame, from x0 to x1 and up to `h`, with openings (middle, width, height) whose upper corners are cut off by `cut`
pub(crate) fn pierced(m: &mut Mesh, s: Spot, x0: f32, x1: f32, h: f32, opens: &[(f32, f32, f32, f32)], c: C, f: u8) {
    let mut face = |a: f32, b: f32, z0: f32, z1: f32| if b - a > 0.001 && z1 - z0 > 0.001 { m.quad([s.at(b, 0.0, z0), s.at(a, 0.0, z0), s.at(a, 0.0, z1), s.at(b, 0.0, z1)], c, f); };
    let mut x = x0;
    for &(mid, w, top, _) in opens { face(x, mid - w / 2.0, 0.0, h); face(mid - w / 2.0, mid + w / 2.0, top, h); x = mid + w / 2.0; }
    face(x, x1, 0.0, h);
    for &(mid, w, top, cut) in opens { if cut > 0.0 { let (a, b) = (mid - w / 2.0, mid + w / 2.0);
        m.tri(s.at(a, 0.0, top), s.at(a, 0.0, top - cut), s.at(a + cut, 0.0, top), c, f); m.tri(s.at(b, 0.0, top), s.at(b - cut, 0.0, top), s.at(b, 0.0, top - cut), c, f); } }
}
/// the triangles of the passport wall and the booths: squares halved this way and that, in the terminal's blues
pub(crate) fn facets(m: &mut Mesh, s: Spot, x: f32, y: f32, z: f32, w: f32, h: f32, n: (usize, usize), seed: i32) {
    let pal = [TEAL, WHITE, NAVY, AQUA, [30, 74, 116], WHITE, TEAL]; let (a, b) = (w / n.0 as f32, h / n.1 as f32);
    for i in 0..n.0 { for j in 0..n.1 {
        let q = |u: usize, v: usize| s.at(x - w / 2.0 + (i + u) as f32 * a, y, z + (j + v) as f32 * b); let (p00, p10, p11, p01) = (q(0, 0), q(1, 0), q(1, 1), q(0, 1));
        let k = (hash(i as i32 + seed * 17, j as i32) * 6.99) as usize; let (c, d) = (pal[k], pal[(k + 1 + (hash(j as i32, i as i32 + seed) * 4.0) as usize) % 7]);
        if (i + j) % 2 == 0 { m.tri(p10, p00, p11, c, SATIN); m.tri(p00, p01, p11, d, SATIN); } else { m.tri(p10, p00, p01, c, SATIN); m.tri(p10, p01, p11, d, SATIN); }
    } }
    for (dx, dz, ww, hh) in [(0.0, -0.05, w + 0.1, 0.05), (0.0, h, w + 0.1, 0.05), (-w / 2.0 - 0.025, 0.0, 0.05, h), (w / 2.0 + 0.025, 0.0, 0.05, h)] { s.boxed(m, x + dx, y, z + dz, ww, 0.06, hh, WHITE, SATIN); }
}
/// dark boards with pale battens standing off them: the hall's upper walls
pub(crate) fn battens(m: &mut Mesh, s: Spot, x0: f32, x1: f32, z0: f32, z1: f32) {
    m.quad([s.at(x1, 0.0, z0), s.at(x0, 0.0, z0), s.at(x0, 0.0, z1), s.at(x1, 0.0, z1)], BLACK, PAINT);
    let n = ((z1 - z0) / 0.24) as usize; for i in 0..n { s.boxed(m, (x0 + x1) / 2.0, 0.045, z0 + 0.10 + i as f32 * 0.24, x1 - x0, 0.09, 0.075, [186, 186, 182], SATIN); }
}
/// a place on a wall or a stand in the plan's frame, as a matrix (its own +y the way it faces)
pub(crate) fn place(s: Spot, x: f32, y: f32, z: f32) -> [f32; 16] { let p = s.at(x, y, z); let d = s.d; [d[0], 0.0, -d[1], 0.0, 0.0, 1.0, 0.0, 0.0, d[1], 0.0, d[0], 0.0, p[0], p[2], -p[1], 1.0] }
pub(crate) const HERE: Spot = Spot { o: [0.0; 3], d: [1.0, 0.0] };

pub(crate) struct Build { pub h: Hall, pub level: u8 }
impl Build {
    pub fn part(&mut self, name: &'static str, mesh: Mesh) { self.h.parts.push(Part { name, mesh, at: vec![], far: Mesh::default() }); }
    /// a plant on the floor: by turns a fern in a tall vase and Kobina's monstera in its own pot and stand (src/airport/plants.ts)
    pub fn plant(&mut self, s: Spot, x: f32, y: f32, z: f32) { let of = |n: &str| self.h.parts.iter().find(|p| p.name == n).map_or(0, |p| p.at.len()); let name = if of("vase") > of("monstera") { "monstera" } else { "vase" }; self.put(name, s, x, y, z); }
    pub fn put(&mut self, name: &str, s: Spot, x: f32, y: f32, z: f32) { let m = place(s, x, y, z); self.h.parts.iter_mut().find(|p| p.name == name).expect("a part before its places").at.extend(m); }
    /// words or a picture in a frame's face. A screen's is glass, a little back in a black edge of its own
    pub fn sign(&mut self, s: Spot, x: f32, y: f32, z: f32, w: f32, h: f32, id: u32) {
        if screen(id) { let (e, d) = if w > 2.5 { (0.045, 0.05) } else { (0.02, 0.026) }; let m = &mut self.h.solid; for g in [-1.0f32, 1.0] { s.boxed(m, x + g * (w + e) / 2.0, y + d / 2.0 - 0.004, z - h / 2.0 - e, e, d, h + 2.0 * e, [15, 15, 17], SATIN); s.boxed(m, x, y + d / 2.0 - 0.004, z + g * (h + e) / 2.0 - e / 2.0, w, d, e, [15, 15, 17], SATIN); } }
        self.leaned(s, x, y, z, w, h, 0.0, id); }
    /// the same with its top leaning back, and nothing round it
    #[allow(clippy::too_many_arguments)]
    pub fn leaned(&mut self, s: Spot, x: f32, y: f32, z: f32, w: f32, h: f32, lean: f32, id: u32) { let p = s.at(x, y, z); self.h.signs.extend([p[0], p[1], p[2], -s.d[0], -s.d[1], w, h, id as f32, lean]); }
    pub fn lamp(&mut self, p: P, kind: u8) { self.h.lamps.extend([p[0], p[1], p[2], kind as f32]); }
    /// what stands in the way, from its frame's own floor up
    pub fn block(&mut self, s: Spot, x: f32, y: f32, w: f32, d: f32, h: f32) { let (a, b) = (s.at(x - w / 2.0, y - d / 2.0, 0.0), s.at(x + w / 2.0, y + d / 2.0, 0.0)); self.h.walk.blocks.push([a[0].min(b[0]), a[1].min(b[1]), a[0].max(b[0]), a[1].max(b[1]), s.o[2], s.o[2] + h]); }
    /// a floor to stand on, or a slope: `along` 0 rises from z0 to z1 with x, 1 with y
    pub fn stand(&mut self, r: [f32; 4], z0: f32, z1: f32, along: u8) { self.h.walk.floors.push(crate::walk::Floor { r, z0, z1, along, goes: [0.0; 2] }); }

    /// the stone floor, tile by tile: cream slabs, grey ways, dark bands with their corners cut round each island, and squares of triangles between them
    fn floor(&mut self) {
        let (n0, n1) = ((X0 / TILE).floor() as i32, (X1 / TILE).ceil() as i32); let rows = (FRONT / TILE).ceil() as i32;
        // (a tile: how it is halved, its two colours. Halves: 0 the lower right and the upper left, 1 the lower left and the upper right)
        // the ring round an island, an oblong of whole tiles with its corners cut: 2 in it, 1 on it, 0 outside. (From the tile's middle where it runs straight, from each half's where it is cut)
        let oct = |x: f32, y: f32, dx: f32, dy: f32, less: i32| -> bool { ISLANDS.iter().any(|&(c, n)| { let g = |v: f32| ((v / TILE).floor() + 0.5) * TILE; let (u, v) = (x - g(c), y - g(MID)); let (a, b) = (8 - less, ((n as f32 * PITCH / 2.0 + 3.0) / TILE).round() as i32 - less); let cut = (u + dx).abs() + (v + dy).abs(); u.abs() < (a as f32 + 0.5) * TILE && v.abs() < (b as f32 + 0.5) * TILE && cut < (a + b - 3) as f32 * TILE - 0.1 }) };
        let grey = |_x: f32, y: f32| -> bool { (y > 2.3 && y < 3.7) || (y > 40.2 && y < 41.6) };
        let m = &mut self.h.solid; let f = SLAB;
        for j in 0..rows { let mut run: Option<(i32, C)> = None; let y0 = j as f32 * TILE; let y1 = (y0 + TILE).min(FRONT);
            let flat = |m: &mut Mesh, a: i32, b: i32, c: C| { let (x0, x1) = ((a as f32 * TILE).max(X0), (b as f32 * TILE).min(X1)); m.quad([[x0, y0, 0.0], [x1, y0, 0.0], [x1, y1, 0.0], [x0, y1, 0.0]], c, f); };
            for i in n0..=n1 {
                let (x, y) = ((i as f32 + 0.5) * TILE, (j as f32 + 0.5) * TILE); let e = TILE / 3.0;
                // which stuff each half is (their middles lie a sixth of a tile from the tile's own)
                let stuff = |dx: f32, dy: f32| -> C { if oct(x, y, dx, dy, 0) && !oct(x, y, dx, dy, 1) { COAL } else if grey(x, y) { GREY } else { CREAM } };
                let rose = { let (bi, bj) = ((i + 200).div_euclid(4) - 50, (j - 2).div_euclid(4)); let (l, b) = (bi as f32 * 4.0 * TILE, (bj as f32 * 4.0 + 2.0) * TILE); let far = |v: f32| l + v * TILE;
                    // (only whole squares: none that a band, a grey way or a wall would cut)
                    let free = (0..4).all(|a| (0..4).all(|c| { let (p, q) = (far(a as f32 + 0.5), b + (c as f32 + 0.5) * TILE); !oct(p, q, 0.0, 0.0, 0) && !grey(p, q) && p > X0 + 0.7 && p < X1 - 0.7 && q < DEEP })); (free && j >= 2 && (bi + bj).rem_euclid(2) == 0).then(|| ((i + 200).rem_euclid(4), (j - 2).rem_euclid(4))) };
                let (c0, c1, h) = if let Some((u, v)) = rose { // the square of triangles: four pinwheels, their dark sails outward
                    let (p, q) = (u % 2, v % 2); let turn = (u / 2 + v / 2 * 2 + bjseed(j)) as usize; let ring = [COAL, ASH, GREY, CREAM]; let k = (p + 2 * q) as usize; let g = [0usize, 1, 3, 2][k];
                    (ring[(g * 2 + turn) % 4], ring[(g * 2 + 1 + turn) % 4], (p + q) % 2)
                } else { let (a, b) = (stuff(e, -e), stuff(-e, e)); let (c, d) = (stuff(-e, -e), stuff(e, e)); if a != b { (a, b, 0) } else if c != d { (c, d, 1) } else { (a, a, 2) } };
                let gone = y0 >= DEEP && (x < BAY0 - 0.1 || x > BAY1 + 0.1) && i < n1; let one = h == 2 && i < n1 && !gone; let c = one.then_some(c0);
                if let Some((s, k)) = run { if c != Some(k) { flat(m, s, i, k); run = None; } }
                if i == n1 { break; } if gone { continue; }
                if let Some(k) = c { if run.is_none() { run = Some((i, k)); } continue; }
                let (x0, x1) = ((i as f32 * TILE).max(X0), ((i + 1) as f32 * TILE).min(X1)); let (a, b, c, d) = ([x0, y0, 0.0], [x1, y0, 0.0], [x1, y1, 0.0], [x0, y1, 0.0]);
                if h == 0 { m.tri(a, b, c, c0, f); m.tri(a, c, d, c1, f); } else { m.tri(a, b, d, c0, f); m.tri(b, c, d, c1, f); }
            }
        }
        m.quad([[X0, LOBBY, 0.0], [X1, LOBBY, 0.0], [X1, 0.0, 0.0], [X0, 0.0, 0.0]], CREAM, f);
    }

    /// the wall to passport control: the way through below, the food court's windows above, dark battens, a stepped copper line
    fn passport(&mut self) {
        let s = HERE; let (mid, wide) = ((X0 + X1) / 2.0, X1 - X0);
        pierced(&mut self.h.solid, s, X0, X1, 3.5, &[((WAY0 + WAY1) / 2.0, WAY1 - WAY0, 3.5, 0.0), ((STAIR0 + STAIR1) / 2.0, STAIR1 - STAIR0, 3.5, 0.0)], PALE, PANEL);
        for (a, b) in [(X0, WAY0), (WAY1, STAIR0), (STAIR1, X1)] { self.block(s, (a + b) / 2.0, -0.3, b - a, 0.6, 4.9); self.h.solid.quad([s.at(b, 0.012, 0.0), s.at(a, 0.012, 0.0), s.at(a, 0.012, 0.16), s.at(b, 0.012, 0.16)], BLACK, SATIN); }
        // the fascia over the way, standing out, its row of air nozzles
        s.boxed(&mut self.h.solid, mid, 0.35, 3.5, wide, 0.7, 0.85, NAVY, SATIN); s.boxed(&mut self.h.solid, mid, 0.36, 3.46, wide, 0.74, 0.045, COPPER, SATIN);
        let n = (wide / 1.45) as i32; for i in 0..n { self.put("nozzle", s, mid + (i as f32 - (n - 1) as f32 / 2.0) * 1.45, 0.7, 3.93); }
        battens(&mut self.h.solid, s, X0, X1, 4.35, 5.05);
        // windows between the panels of triangles
        let mut edge = X0; let edges: Vec<(f32, f32)> = BEAMS.iter().map(|b| (b - 1.75, b + 1.75)).chain([(X1, X1)]).map(|(a, b)| { let r = (edge, a); edge = b; r }).collect();
        for (k, &(a, b)) in edges.iter().enumerate() {
            let c = (a + b) / 2.0; let w = b - a; if w < 1.0 { continue; }
            // (the steps of the copper line: some bays reach higher than others)
            let top = if k % 2 == 0 { 8.15 } else { 7.75 }; let m = &mut self.h.solid;
            for (z, h) in [(5.05, 0.09), (top - 0.09, 0.09)] { s.boxed(m, c, 0.0, z, w, 0.16, h, MULLION, SATIN); }
            let n = (w / 2.4).round() as i32; for i in 0..=n { s.boxed(m, a + w * i as f32 / n as f32, 0.0, 5.05, 0.06, 0.14, top - 5.05, MULLION, SATIN); } s.boxed(m, c, 0.0, 6.45, w, 0.12, 0.05, MULLION, SATIN);
            self.h.glass.quad([s.at(b, 0.0, 5.1), s.at(a, 0.0, 5.1), s.at(a, 0.0, top), s.at(b, 0.0, top)], GLASS, 0);
            battens(m, s, a, b, top, 9.0); s.boxed(m, c, 0.05, 9.0, w + 0.05, 0.14, 0.05, COPPER, SATIN);
            let step = if k % 2 == 0 { 0.42 } else { 0.0 }; s.boxed(m, c, 0.0, 9.05, w, 0.1, 0.55 + step, NAVY, SATIN); s.boxed(m, c, 0.05, 9.6 + step, w + 0.05, 0.14, 0.05, COPPER, SATIN);
            m.quad([s.at(b, 0.0, 9.65), s.at(a, 0.0, 9.65), s.at(a, 0.0, 12.4), s.at(b, 0.0, 12.4)], PLASTER, PAINT);
        }
        for (i, &x) in BEAMS.iter().enumerate() { let m = &mut self.h.solid; m.quad([s.at(x + 1.75, 0.0, 5.05), s.at(x - 1.75, 0.0, 5.05), s.at(x - 1.75, 0.0, 12.4), s.at(x + 1.75, 0.0, 12.4)], PLASTER, PAINT); facets(m, s, x, 0.10, 5.1, 3.3, 3.3, (4, 4), i as i32 + 3); s.boxed(m, x, 0.05, 8.5, 3.5, 0.1, 1.1, NAVY, SATIN); }
        // ---- the lobby through the way: white portals, a low ceiling with rows of lights, the officers' desks before a dark wall
        { let m = &mut self.h.solid; m.quad([[X0, 0.0, 3.5], [35.6, 0.0, 3.5], [35.6, LOBBY, 3.5], [X0, LOBBY, 3.5]], [226, 226, 222], CEILING);
          m.quad([[35.6, LOBBY, 0.0], [X0, LOBBY, 0.0], [X0, LOBBY, 3.5], [35.6, LOBBY, 3.5]], PALE, PANEL); let b = Spot { o: [0.0, LOBBY, 0.0], d: [1.0, 0.0] }; b.boxed(m, (X0 + 35.6) / 2.0, 0.05, 2.5, 35.6 - X0, 0.1, 1.0, BLACK, SATIN);
          for (x, d) in [(X0, [0.0, -1.0]), (35.6, [0.0, 1.0])] { let e = Spot { o: [x, LOBBY / 2.0, 0.0], d }; m.quad([e.at(6.5, 0.0, 0.0), e.at(-6.5, 0.0, 0.0), e.at(-6.5, 0.0, 3.5), e.at(6.5, 0.0, 3.5)], PALE, PANEL); } }
        self.block(s, mid, LOBBY - 0.3, wide, 0.6, 4.0);
        for i in 0..6 { let x = WAY0 + (WAY1 - WAY0) * i as f32 / 5.0; s.boxed(&mut self.h.solid, x, -0.35, 0.0, 0.9, 0.7, 3.5, PALE, GLOSS); s.boxed(&mut self.h.solid, x, -0.35, 0.0, 0.94, 0.74, 0.14, BLACK, SATIN); self.block(s, x, -0.35, 0.9, 0.7, 3.5); }
        for i in 0..11 { let x = X0 + 4.0 + i as f32 * 7.96; for y in [-3.0, -7.0, -11.0] { self.h.solid.quad([[x - 0.6, y + 0.3, 3.49], [x + 0.6, y + 0.3, 3.49], [x + 0.6, y - 0.3, 3.49], [x - 0.6, y - 0.3, 3.49]], [255, 250, 240], LAMP); self.lamp([x, y, 3.42], 2); } }
        for i in 0..9 { let x = WAY0 + 5.5 + i as f32 * 5.5; self.put("officer", Spot { o: [0.0, -9.2, 0.0], d: [1.0, 0.0] }, x, 0.0, 0.0); self.block(s, x, -9.4, 2.2, 1.6, 1.3); self.sign(Spot { o: [0.0, -8.5, 0.0], d: [1.0, 0.0] }, x, 0.0, 2.45, 0.42, 0.42, 60 + i); }
        // what hangs over the way, and on the fascia
        for (x, id) in [(-22.0, 1), (0.0, 2), (14.0, 1), (41.5, 3)] { self.sign(s, x, 1.18, 3.12, 3.4, 0.5, id); let m = &mut self.h.solid; s.boxed(m, x, 1.1, 2.83, 3.5, 0.14, 0.58, BLACK, SATIN); for e in [-1.4, 1.4] { rod(m, s.at(x + e, 1.1, 3.4), s.at(x + e, 0.68, 3.6), 0.02, 5, BLACK, SATIN); } }
        for (x, id) in [(-46.5, 3), (19.0, 3)] { self.sign(s, x, 0.24, 8.62, 3.0, 0.5, id); s.boxed(&mut self.h.solid, x, 0.14, 8.33, 3.1, 0.18, 0.58, BLACK, SATIN); }
    }

    /// an end of the hall: booths in a pale wall, a navy band, battens, plaster to the roof
    fn end(&mut self, s: Spot, k: i32) {
        let h = DEEP / 2.0; let opens: Vec<(f32, f32, f32, f32)> = [-13.2, -6.6, 0.0, 6.6, 13.2].iter().map(|&x| (x, if x == 0.0 { 2.6 } else { 4.6 }, 2.75, 0.7)).collect();
        pierced(&mut self.h.solid, s, -h, h, 3.55, &opens, PALE, PANEL); s.boxed(&mut self.h.solid, 0.0, 0.05, 3.55, 2.0 * h, 0.1, 0.62, NAVY, SATIN); s.boxed(&mut self.h.solid, 0.0, 0.07, 3.52, 2.0 * h, 0.14, 0.04, COPPER, SATIN);
        battens(&mut self.h.solid, s, -h, h, 4.17, 6.9); s.boxed(&mut self.h.solid, 0.0, 0.05, 6.9, 2.0 * h, 0.12, 0.75, NAVY, SATIN);
        self.h.solid.quad([s.at(h, 0.0, 7.65), s.at(-h, 0.0, 7.65), s.at(-h, 0.0, 12.4), s.at(h, 0.0, 12.4)], PLASTER, PAINT); self.h.solid.quad([s.at(h, 0.012, 0.0), s.at(13.2 + 2.3, 0.012, 0.0), s.at(13.2 + 2.3, 0.012, 0.15), s.at(h, 0.012, 0.15)], BLACK, SATIN);
        // (the lit white boxes set in the battens)
        for x in [-9.0, 5.0] { s.boxed(&mut self.h.solid, x, 0.1, 5.2, 6.4, 0.2, 1.0, BLACK, SATIN); self.sign(s, x, 0.215, 5.7, 6.2, 0.86, if x < 0.0 { 20 } else { 21 }); }
        for (i, &(x, w, top, cut)) in opens.iter().enumerate() {
            let deep = 2.4; let m = &mut self.h.solid; let (a, b) = (x - w / 2.0, x + w / 2.0);
            if i == 2 { // the way to the offices: grey steel doors, set back a little
                let q = Spot { o: s.at(x, -0.35, 0.0), d: s.d }; if k == 0 { for e in [-1.0f32, 1.0] { q.boxed(m, e * 0.66, 0.0, 0.0, 1.28, 0.06, 2.3, [150, 154, 156], SATIN); q.boxed(m, e * 0.12, 0.06, 0.95, 0.03, 0.05, 0.4, STEEL, CHROME); q.boxed(m, e * 0.66, 0.035, 1.35, 0.34, 0.02, 0.6, [32, 40, 48], GLOSS); }
                } q.boxed(m, 0.0, -0.04, 2.3, 2.6, 0.06, 0.5, PALE, GLOSS); for e in [-1.0, 1.0] { q.boxed(m, e * 1.35, 0.17, 0.0, 0.1, 0.4, 2.75, WHITE, SATIN); } q.boxed(m, 0.0, 0.17, 2.7, 2.7, 0.4, 0.1, WHITE, SATIN); self.sign(s, x, 0.03, 3.02, 0.9, 0.3, 4); if k == 0 { self.block(s, x, -0.4, 2.8, 0.7, 3.0); } continue; }
            // the opening's own thickness (its cut corners too), the room behind, the counter across it
            let side = |m: &mut Mesh, p: [f32; 2], q: [f32; 2], c: C, f: u8| m.quad([s.at(p[0], 0.0, p[1]), s.at(q[0], 0.0, q[1]), s.at(q[0], -deep, q[1]), s.at(p[0], -deep, p[1])], c, f);
            side(m, [a, 0.0], [a, top - cut], WHITE, SATIN); side(m, [a, top - cut], [a + cut, top], AQUA, SATIN); side(m, [a + cut, top], [b - cut, top], WHITE, SATIN); side(m, [b - cut, top], [b, top - cut], AQUA, SATIN); side(m, [b, top - cut], [b, 0.0], WHITE, SATIN);
            m.quad([s.at(b, -deep, 0.0), s.at(a, -deep, 0.0), s.at(a, -deep, top), s.at(b, -deep, top)], [206, 214, 214], SATIN); m.quad([s.at(a, 0.0, 0.004), s.at(b, 0.0, 0.004), s.at(b, -deep, 0.004), s.at(a, -deep, 0.004)].map(|p| p), GREY, SLAB); m.quad([s.at(b, 0.0, 0.004), s.at(a, 0.0, 0.004), s.at(a, -deep, 0.004), s.at(b, -deep, 0.004)], GREY, SLAB);
            s.boxed(m, x, -0.45, 0.0, w, 0.10, 1.0, WHITE, GLOSS); s.boxed(m, x, -0.52, 1.0, w, 0.5, 0.045, [52, 56, 62], MARBLED); facets(m, s, x, -0.385, 0.08, w - 0.3, 0.86, (6, 1), i as i32 * 3 + k);
            for e in 0..3 { let q = a + w * (e as f32 + 0.5) / 3.0; s.boxed(m, q, -0.75, 1.045, 0.05, 0.05, 0.12, BLACK, SATIN); s.boxed(m, q, -0.8, 1.15, 0.5, 0.03, 0.32, BLACK, SATIN); }
            for e in 1..3 { s.boxed(m, a + w * e as f32 / 3.0, -0.42, 1.045, 0.035, 0.05, top - 1.35, MULLION, SATIN); }
            s.boxed(m, x, -0.35, top - 0.36, w - 1.1, 0.1, 0.34, BLACK, SATIN); m.quad([s.at(a + 0.5, -0.8, top - 0.01), s.at(b - 0.5, -0.8, top - 0.01), s.at(b - 0.5, -1.1, top - 0.01), s.at(a + 0.5, -1.1, top - 0.01)], [255, 248, 236], LAMP);
            self.h.glass.quad([s.at(b, -0.42, 1.28), s.at(a, -0.42, 1.28), s.at(a, -0.42, top - 0.36), s.at(b, -0.42, top - 0.36)], GLASS, 0);
            self.sign(s, x, -0.29, top - 0.19, w - 1.2, 0.3, 30 + k as u32 * 4 + if i > 2 { i as u32 - 1 } else { i as u32 }); self.sign(s, x, -deep + 0.02, 1.75, w - 0.8, 0.95, 40 + (k * 4 + i as i32) as u32 % 4);
            for e in [-1.2, 1.2] { let p = s.at(x + e, -1.0, top - 0.08); self.lamp(p, 3); } self.block(s, x, -0.6, w, 0.6, 1.1);
        }
        for w in opens.windows(2) { let (a, b) = (w[0].0 + w[0].1 / 2.0, w[1].0 - w[1].1 / 2.0); self.h.solid.quad([s.at(b, 0.012, 0.0), s.at(a, 0.012, 0.0), s.at(a, 0.012, 0.15), s.at(b, 0.012, 0.15)], BLACK, SATIN); }
        for (a, b) in if k == 0 { vec![(-h, h)] } else { vec![(-h, -1.3), (1.3, h)] } { self.block(s, (a + b) / 2.0, -0.3, b - a, 0.1, 4.0); }
    }

    /// the glass to the kerb with its doors, the walls either side of the bay, the banners across it
    fn front(&mut self) {
        let mid = (BAY0 + BAY1) / 2.0; let s = Spot { o: [mid, FRONT, 0.0], d: [-1.0, 0.0] }; let w = BAY1 - BAY0; let high = 4.6; let n = 48; let step = w / n as f32;
        let door = |i: i32| [6, 7, 18, 19, 28, 29, 40, 41].contains(&i);
        for i in 0..=n { let x = -w / 2.0 + i as f32 * step; let wide = i % 6 == 0; let inside = i % 2 == 1 && door(i); s.boxed(&mut self.h.solid, x, 0.0, if inside { 2.5 } else { 0.0 }, if wide { 0.16 } else { 0.06 }, if wide { 0.3 } else { 0.14 }, if inside { high - 2.5 } else { high }, [52, 55, 60], SATIN); }
        for (z, h) in [(2.5, 0.12), (3.55, 0.05), (high, 0.14)] { s.boxed(&mut self.h.solid, 0.0, 0.0, z, w, 0.16, h, [52, 55, 60], SATIN); }
        for i in 0..n { let (a, b) = (-w / 2.0 + i as f32 * step, -w / 2.0 + (i + 1) as f32 * step); if !door(i) { s.boxed(&mut self.h.solid, (a + b) / 2.0, 0.0, 0.0, step, 0.14, 0.1, [52, 55, 60], SATIN); s.boxed(&mut self.h.solid, (a + b) / 2.0, 0.0, 1.05, step, 0.08, 0.05, [52, 55, 60], SATIN); }
            self.h.glass.quad([s.at(b, 0.0, if door(i) { 2.6 } else { 0.1 }), s.at(a, 0.0, if door(i) { 2.6 } else { 0.1 }), s.at(a, 0.0, high), s.at(b, 0.0, high)], GLASS, 0); }
        for i in [6, 18, 28, 40] { let x = -w / 2.0 + (i + 1) as f32 * step; self.door(Spot { o: s.at(x, 0.1, 0.0), d: s.d }, "leaf", step, false); self.sign(s, x, 0.13, 3.05, 2.2, 0.42, 5); s.boxed(&mut self.h.solid, x, 0.08, 2.82, 2.3, 0.08, 0.48, BLACK, SATIN); }
        self.h.solid.quad([s.at(w / 2.0, 0.0, high), s.at(-w / 2.0, 0.0, high), s.at(-w / 2.0, 0.0, 8.0), s.at(w / 2.0, 0.0, 8.0)], PLASTER, PAINT);
        { let mut a = -w / 2.0; for i in [6, 18, 28, 40, 48] { let b = -w / 2.0 + i as f32 * step; self.block(s, (a + b) / 2.0, 0.0, b - a, 0.4, 5.0); a = b + 2.0 * step; } }
        // the bay's two sides and the hall's front either side of it
        for (o, d, l) in [([BAY0, (DEEP + FRONT) / 2.0, 0.0], [0.0, -1.0], FRONT - DEEP), ([BAY1, (DEEP + FRONT) / 2.0, 0.0], [0.0, 1.0], FRONT - DEEP), ([(X0 + BAY0) / 2.0, DEEP, 0.0], [-1.0, 0.0], BAY0 - X0), ([(X1 + BAY1) / 2.0, DEEP, 0.0], [-1.0, 0.0], X1 - BAY1)] {
            let q = Spot { o, d }; let m = &mut self.h.solid; pierced(m, q, -l / 2.0, l / 2.0, 3.55, &[], PALE, PANEL); q.boxed(m, 0.0, 0.05, 3.55, l, 0.1, 0.62, NAVY, SATIN); battens(m, q, -l / 2.0, l / 2.0, 4.17, 6.2); m.quad([q.at(l / 2.0, 0.0, 6.2), q.at(-l / 2.0, 0.0, 6.2), q.at(-l / 2.0, 0.0, 12.0), q.at(l / 2.0, 0.0, 12.0)], PLASTER, PAINT);
            q.boxed(m, 0.0, 0.01, 0.0, l, 0.02, 0.15, BLACK, SATIN); self.block(q, 0.0, -0.3, l, 0.6, 9.0); }
        // the beam across, its pilasters, its banners
        let b = Spot { o: [mid, DEEP, 0.0], d: [-1.0, 0.0] }; b.boxed(&mut self.h.solid, 0.0, 0.0, 5.0, w, 0.5, 1.55, BLACK, SATIN); for z in [5.0, 6.5] { for y in [-0.26, 0.26] { b.boxed(&mut self.h.solid, 0.0, y, z, w, 0.03, 0.05, COPPER, SATIN); } }
        for (k, x) in BEAMS.iter().enumerate() { if *x > BAY0 + 1.0 && *x < BAY1 - 1.0 { HERE.boxed(&mut self.h.solid, *x, DEEP, 0.0, 0.8, 0.8, 7.7, PLASTER, SATIN); HERE.boxed(&mut self.h.solid, *x, DEEP, 0.0, 0.84, 0.84, 0.16, BLACK, SATIN); self.block(HERE, *x, DEEP, 0.8, 0.8, 7.0); if k < 4 { self.sign(Spot { o: [*x + 8.1, DEEP - 0.26, 0.0], d: [-1.0, 0.0] }, 0.0, 0.0, 5.78, 12.4, 1.24, 10 + k as u32 % 3); } } }
        for (a, t) in [(X0, BAY0), (BAY1, X1)] { let _ = (a, t); }
    }

    /// one of the islands: two rows of desks back to back with the belts between, under a lit roof with a navy fascia, a hedge along its top
    fn island(&mut self, k: usize) {
        let (c, n) = ISLANDS[k]; let long = n as f32 * PITCH + 0.3; let half = long / 2.0; let thick = 1.1; let (y0, y1) = (MID - half - thick, MID + half + thick); let whole = y1 - y0; let m = &mut self.h.solid;
        // the two ends, clad in pale glass; the desks' side of them has its upper corner cut
        for (y, out) in [(y0, -1.0f32), (y1, 1.0)] { let s = Spot { o: [c, y, 0.0], d: [out, 0.0] };
            m.quad([s.at(HALF, 0.0, 0.12), s.at(-HALF, 0.0, 0.12), s.at(-HALF, 0.0, HEAD), s.at(HALF, 0.0, HEAD)], PALE, PANEL); m.quad([s.at(-HALF, -thick, 0.12), s.at(HALF, -thick, 0.12), s.at(HALF, -thick, HEAD), s.at(-HALF, -thick, HEAD)], PALE, PANEL);
            for e in [-1.0f32, 1.0] { let q = Spot { o: s.at(e * HALF, -thick / 2.0, 0.0), d: if e > 0.0 { [s.d[1], -s.d[0]] } else { [-s.d[1], s.d[0]] } }; m.quad([q.at(thick / 2.0, 0.0, 0.12), q.at(-thick / 2.0, 0.0, 0.12), q.at(-thick / 2.0, 0.0, HEAD), q.at(thick / 2.0, 0.0, HEAD)], PALE, PANEL); }
            s.boxed(m, 0.0, -thick / 2.0, 0.0, HALF * 2.0 - 0.06, thick - 0.06, 0.12, BLACK, SATIN);
        }
        let s = Spot { o: [c, MID, 0.0], d: [1.0, 0.0] };
        // the roof over the desks: its soffit with strips of light, the fascia round it, copper under and over
        m.quad([s.at(-HALF, whole / 2.0, HEAD), s.at(HALF, whole / 2.0, HEAD), s.at(HALF, -whole / 2.0, HEAD), s.at(-HALF, -whole / 2.0, HEAD)], WHITE, SATIN); m.quad([s.at(-HALF, -whole / 2.0, TOP - 0.1), s.at(HALF, -whole / 2.0, TOP - 0.1), s.at(HALF, whole / 2.0, TOP - 0.1), s.at(-HALF, whole / 2.0, TOP - 0.1)], [196, 198, 196], SATIN);
        for (x, y, w, d) in [(HALF, 0.0, 0.12, whole + 0.12), (-HALF, 0.0, 0.12, whole + 0.12), (0.0, whole / 2.0, HALF * 2.0, 0.12), (0.0, -whole / 2.0, HALF * 2.0, 0.12)] { s.boxed(m, x, y, HEAD, w, d, TOP - HEAD, NAVY, SATIN); s.boxed(m, x, y, HEAD - 0.03, w + 0.03, d + if w < 1.0 { 0.03 } else { 0.0 }, 0.035, COPPER, SATIN); }
        // the belts down the middle: two, with a wall of steel between
        for e in [-1.0, 1.0] { s.boxed(m, e * 0.72, 0.0, 0.0, 1.0, long, 0.42, [120, 124, 128], SATIN); s.boxed(m, e * 0.72, 0.0, 0.42, 0.82, long, 0.012, [38, 38, 40], CARPET); for g in [-0.46, 0.46] { s.boxed(m, e * 0.72 + g, 0.0, 0.42, 0.06, long, 0.12, STEEL, ANODISED); } } s.boxed(m, 0.0, 0.0, 0.0, 0.12, long, 1.7, [206, 212, 212], SATIN);
        self.block(s, 0.0, 0.0, HALF * 2.0 - 0.3, whole, TOP);
        for (y, z) in [(-whole / 2.0 - 0.07, 0.0), (whole / 2.0 + 0.07, 0.0)] { let _ = z; for i in 0..7 { let q = Spot { o: [c, MID + y, 0.0], d: if y < 0.0 { [-1.0, 0.0] } else { [1.0, 0.0] } }; self.put("nozzle", q, (i as f32 - 3.0) * 1.25, 0.0, 3.5); } }
        for (i, e) in [-1.0f32, 1.0].iter().enumerate() {
            let q = Spot { o: [c, MID, 0.0], d: [0.0, -e] }; // (its own y out to those who queue)
            for d in 0..n { let x = (d as f32 - (n - 1) as f32 / 2.0) * PITCH; self.put("desk", q, x, HALF - 0.35, 0.0); self.put("dress", q, x, HALF - 0.35, 0.0);
                self.sign(q, x, HALF - 0.12, 2.52, 0.98, 0.55, 70 + (k * 2 + i) as u32); self.sign(q, x, HALF + 0.075, 3.22, 0.3, 0.2, 100 + (k * 20 + i * 10 + d) as u32);
                let m = &mut self.h.solid; m.quad([q.at(x - 0.6, 3.1, HEAD - 0.01), q.at(x + 0.6, 3.1, HEAD - 0.01), q.at(x + 0.6, 2.95, HEAD - 0.01), q.at(x - 0.6, 2.95, HEAD - 0.01)], [255, 250, 240], LAMP); self.lamp(q.at(x, 3.0, HEAD - 0.08), 1); }
            let l = (whole / 1.12) as i32; for j in 0..l { self.put("nozzle", q, (j as f32 - (l - 1) as f32 / 2.0) * 1.12, HALF + 0.06, 3.52); }
            // the glass canopy on its thin rods
            let m = &mut self.h.solid; for j in 0..=(whole / 2.4) as i32 { let x = -whole / 2.0 + 0.3 + j as f32 * (whole - 0.6) / ((whole / 2.4) as i32) as f32; rod(m, q.at(x, HALF + 0.05, 3.2), q.at(x, HALF + 1.15, 2.99), 0.018, 5, STEEL, ANODISED); rod(m, q.at(x, HALF + 0.05, 3.78), q.at(x, HALF + 1.05, 3.02), 0.010, 4, STEEL, ANODISED); }
            q.boxed(m, 0.0, HALF + 1.2, 2.985, whole, 0.03, 0.03, STEEL, ANODISED); let g = &mut self.h.glass; g.quad([q.at(whole / 2.0, HALF + 1.2, 3.02), q.at(whole / 2.0, HALF + 0.06, 3.24), q.at(-whole / 2.0, HALF + 0.06, 3.24), q.at(-whole / 2.0, HALF + 1.2, 3.02)], GLASS, 0);
            // the hedge, a metre at a time
            let l = whole.round() as i32; for j in 0..l { self.put("hedge", q, (j as f32 + 0.5 - l as f32 / 2.0) * whole / l as f32, HALF - 0.14, TOP); }
        }
        for (y, d) in [(y0, [-1.0, 0.0]), (y1, [1.0, 0.0])] { let q = Spot { o: [c, y, 0.0], d }; for j in 0..8 { self.put("hedge", q, (j as f32 - 3.5) * 1.07, -0.14, TOP); }
            // the island's letter on its corners, and the board on its end
            for e in [-1.0f32, 1.0] { s.boxed(&mut self.h.solid, e * (HALF + 0.12), y - MID, 3.02, 0.62, 0.62, 0.86, BLACK, SATIN); self.sign(q, e * d[0] * (HALF + 0.12), 0.315, 3.45, 0.58, 0.754, 6 + k as u32); let r = Spot { o: [c + e * (HALF + 0.43), y, 0.0], d: [0.0, -e] }; self.sign(r, 0.0, 0.005, 3.45, 0.58, 0.754, 6 + k as u32); }
            q.boxed(&mut self.h.solid, 0.0, 0.05, 0.95, 3.5, 0.1, 2.0, BLACK, SATIN); self.sign(q, 0.0, 0.105, 1.95, 3.36, 1.86, 50); }
    }

    /// what stands on the floor: ropes, machines, trolleys, bins, benches, planters
    fn things(&mut self) {
        for (k, &(c, n)) in ISLANDS.iter().enumerate() { let half = n as f32 * PITCH / 2.0; for e in [-1.0f32, 1.0] {
            let q = Spot { o: [c, MID, 0.0], d: [0.0, -e] };
            // two mazes a side: five ropes, four lanes there and back, each rope open at one end by turns; one comes in at the outer corner and leaves before the desks. All within the dark band
            for g in [-1.0f32, 1.0] { let mid = g * (half * 0.5); let n = if k == 1 { 3 } else { 4 }; let w = n as f32 * 1.6; for lane in 0..4 { let y = HALF + 2.0 + lane as f32 * 1.05; let left = lane % 2 == 0; for j in 0..=n { let gone = lane > 0 && lane < 3 && j == if left { 0 } else { n }; let x = mid + j as f32 * 1.6 - w / 2.0; if gone { continue; } self.put("post", q, x, y, 0.0); self.block(q, x, y, 0.16, 0.16, 1.0); let open = (lane > 0 && lane < 3 && j == if left { 1 } else { n }) || j == 0 || (lane == 3 && j == n); if !open { self.put("belt", q, x - 0.8, y, 0.0); self.block(q, x - 0.8, y, 1.6, 0.04, 1.0); } } }
                let t = mid + g * (w / 2.0 + 0.9); let id = 80 + ((k as f32 * 2.0 + e.max(0.0) + g.max(0.0)) as u32 % 3); let y = HALF + 5.4; self.put("totem", q, t, y, 0.0); self.sign(q, t, y + 0.045, 1.22, 0.52, 1.9, id); self.sign(Spot { o: q.o, d: [-q.d[0], -q.d[1]] }, -t, -(y - 0.045), 1.22, 0.52, 1.9, id); self.block(q, t, y, 0.6, 0.35, 2.2); }
        } }
        for c in [-17.5f32, 17.5] { for i in 0..5 { let s = Spot { o: [c, 35.6, 0.0], d: [1.0, 0.0] }; let x = (i as f32 - 2.0) * 1.5; self.put("machine", s, x, 0.0, 0.0); { let [z, y, t, w, h] = crate::machines::TOUCH; self.leaned(s, x, y + 0.0008, z, w, h, t, 90); let [z, y, w, h] = crate::machines::MARK; self.sign(s, x, y, z, w, h, 348); } self.block(s, x, -0.02, 0.66, 0.66, 1.8); } }
        // the trolleys, nested in rows by the doors, and a few left about
        for (x, y, n) in [(-24.0, 50.6, 12), (4.0, 50.6, 9), (24.5, 50.6, 11)] { for i in 0..n { self.put("trolley", Spot { o: [x, y, 0.0], d: [0.0, 1.0] }, 0.0, i as f32 * 0.24, 0.0); } self.block(HERE, x - n as f32 * 0.12, y, n as f32 * 0.24 + 1.0, 0.7, 1.0); }
        for (i, (x, y)) in [(-14.0, 6.3), (19.0, 30.4), (-47.6, 27.0), (46.2, 12.2), (8.5, 43.5), (-20.3, 44.2)].iter().enumerate() { let a = i as f32 * 1.9 + 0.5; self.put("trolley", Spot { o: [*x, *y, 0.0], d: [a.cos(), a.sin()] }, 0.0, 0.0, 0.0); self.block(HERE, *x, *y, 0.8, 0.8, 1.0); }
        for (x, y) in [(-53.6, 2.2), (53.8, 2.2), (-34.2, 1.2), (23.4, 1.2), (-5.4, 38.4), (10.9, 38.4), (-21.6, 38.4), (27.1, 38.4), (-53.8, 38.2), (53.9, 38.2)] { self.put("bin", HERE, x, y, 0.0); self.block(HERE, x, y, 0.46, 0.46, 0.9); }
        for (x, y, d) in [(-54.2f32, 19.6 - 9.9, [0.0f32, -1.0f32]), (54.3, 19.6 + 9.9, [0.0, 1.0]), (-13.5, 43.4, [1.0, 0.0]), (2.8, 43.4, [1.0, 0.0]), (19.0, 43.4, [1.0, 0.0]), (-29.7, 43.4, [1.0, 0.0])] { let s = Spot { o: [x, y, 0.0], d }; self.put("seats", s, 0.0, 0.0, 0.0); self.block(s, 0.0, 0.0, 2.5, 0.7, 0.8); }
        for x in [-29.7, -13.5, 2.8, 19.0] { let s = Spot { o: [x, 44.6, 0.0], d: [1.0, 0.0] }; self.put("trough", s, 0.0, 0.0, 0.0); for j in 0..3 { self.put("bush", s, j as f32 - 1.0, 0.0, 0.42); } self.block(s, 0.0, 0.0, 3.1, 0.6, 1.0); }
    }

    /// the roof: a ribbed white deck, trusses of round tube from the front to the passport wall, light joists between them, panes of sky, lamps on rods
    fn roof(&mut self) {
        let rows = 16; let ys: Vec<f32> = (0..=rows).map(|i| i as f32 * FRONT / rows as f32).collect(); let sky = |x: f32| BEAMS.windows(2).any(|w| ((w[0] + w[1]) / 2.0 - x).abs() < 2.4);
        let mut xs = vec![X0]; for w in BEAMS.windows(2) { let c = (w[0] + w[1]) / 2.0; xs.extend([c - 2.4, c + 2.4]); } xs.push(X1);
        for w in ys.windows(2) { for v in xs.windows(2) { let (a, b) = (w[0], w[1]); let q = [[v[0], b, deck(b)], [v[1], b, deck(b)], [v[1], a, deck(a)], [v[0], a, deck(a)]]; let lit = sky((v[0] + v[1]) / 2.0) && a >= 3.0 && b < 38.0;
            if lit { self.h.sky.quad(q, GLASS, 0); for e in 0..4 { let x = v[0] + (v[1] - v[0]) * e as f32 / 3.0; rod(&mut self.h.roof, [x, a, deck(a) - 0.03], [x, b, deck(b) - 0.03], 0.04, 4, WHITE, SATIN); } rod(&mut self.h.roof, [v[0], b, deck(b) - 0.03], [v[1], b, deck(b) - 0.03], 0.05, 4, WHITE, SATIN); } else { self.h.solid.quad(q, WHITE, DECK); } } }
        let m = &mut self.h.roof; let fine = if self.level > 1 { 6 } else { 5 };
        // a truss: two tubes above, one below, webs between; at the passport wall and at the pilasters it comes down to a node
        for &x in &BEAMS { let bays = 14; let y = |i: usize| 0.5 + i as f32 * (DEEP - 0.9) / bays as f32; let up = |i: usize, e: f32| [x + e * 1.1, y(i), deck(y(i)) - 0.35]; let low = |i: usize| { let t = i as f32 / bays as f32; let bow = 1.0 - (2.0 * t - 1.0).powi(4); [x, y(i), deck(y(i)) - 0.8 - 1.25 * bow - 0.6 * (1.0 - bow)] };
            for i in 0..bays { for e in [-1.0, 1.0] { rod(m, up(i, e), up(i + 1, e), 0.085, fine, WHITE, SATIN); rod(m, up(i, e), low(i), 0.045, fine, WHITE, SATIN); rod(m, low(i), up(i + 1, e), 0.045, fine, WHITE, SATIN); } rod(m, low(i), low(i + 1), 0.12, fine + 2, WHITE, SATIN); rod(m, up(i, -1.0), up(i, 1.0), 0.04, fine, WHITE, SATIN); }
            // (its two raking legs to the wall's node, as in the pictures)
            for e in [-1.0, 1.0] { rod(m, [x + e * 4.2, 7.4, deck(7.4) - 0.4], [x, 0.3, 8.75], 0.11, fine + 2, WHITE, SATIN); rod(m, [x + e * 2.0, 5.0, deck(5.0) - 0.4], [x, 0.3, 8.75], 0.05, fine, WHITE, SATIN); } ball(m, [x, 0.32, 8.75], [0.2; 3], 10, 6, WHITE, SATIN); rod(m, [x, 0.3, 8.75], low(1), 0.12, fine + 2, WHITE, SATIN); }
        // joists across, a light lattice each 2.2 m
        let step = [4.4, 2.2, 2.2, 2.2][self.level.min(3) as usize]; let bay = if self.level == 0 { 2.0 } else { 1.0 }; let mut y = 1.4; while y < FRONT - 0.6 { let (t, b) = (deck(y) - 0.1, deck(y) - 0.72); let (a, z) = if y < DEEP { (X0, X1) } else { (BAY0, BAY1) };
            rod(m, [a, y, t], [z, y, t], 0.032, 4, WHITE, SATIN); rod(m, [a, y, b], [z, y, b], 0.036, 4, WHITE, SATIN); let n = ((z - a) / bay) as i32; let w = (z - a) / n as f32; for i in 0..n { let x = a + i as f32 * w; let (p, q) = if i % 2 == 0 { (t, b) } else { (b, t) }; rod(m, [x, y, p], [x + w, y, q], 0.018, 3, WHITE, SATIN); } y += step; }
        for w in BEAMS.windows(2) { for e in [0.12f32, 0.88] { let x = w[0] + (w[1] - w[0]) * e; for i in 0..12 { let (a, b) = (1.0 + i as f32 * 3.2, 1.0 + (i + 1) as f32 * 3.2); rod(m, [x, a, deck(a) - 0.2], [x, b, deck(b) - 0.2], 0.05, 4, WHITE, SATIN); } } }
        // bell lamps on rods
        for i in 0..12 { let x = X0 + 5.0 + i as f32 * 9.2; for j in 0..6 { let y = 4.5 + j as f32 * 7.6; if j == 5 && !(BAY0 + 1.0..BAY1 - 1.0).contains(&x) { continue; } let z = (deck(y) - 3.2).max(5.2); self.put("pendant", HERE, x, y, z); rod(&mut self.h.roof, [x, y, z + 0.3], [x, y, deck(y) - 0.1], 0.012, 4, [200, 200, 200], SATIN); self.lamp([x, y, z - 0.05], 0); } }
    }
}
fn bjseed(j: i32) -> i32 { (j - 2).div_euclid(4) }

/// the things made once
pub(crate) fn parts(b: &mut Build) {
    let s = HERE; let n = [10, 14, 18, 24][b.level.min(3) as usize];
    // an air nozzle: a white ring in the fascia, a ball in it turned down
    if b.level == 0 { let mut m = Mesh::default(); let ringy = |y: f32, r: f32| -> Vec<P> { (0..n).map(|i| { let a = -(i as f32) / n as f32 * std::f32::consts::TAU; [a.cos() * r, y, a.sin() * r] }).collect() };
      // (from farther off: its ring, its ball's face, the dark of its mouth)
      skin(&mut m, &[ringy(0.06, 0.15), ringy(0.05, 0.19), ringy(0.0, 0.215)], WHITE, SATIN); let e = 0.5f32; let mouth = |r: f32, o: f32| -> Vec<P> { (0..n).map(|i| { let a = -(i as f32) / n as f32 * std::f32::consts::TAU; let (u, v) = (a.cos() * r, a.sin() * r); [u, 0.02 + o * e.cos() + v * e.sin() * 0.9, -(o + 0.013) * e.sin() + v * e.cos()] }).collect() }; skin(&mut m, &[mouth(0.075, 0.138), ringy(0.07, 0.15)], [226, 228, 228], SATIN); cap(&mut m, &mouth(0.075, 0.138), [18, 19, 21], SATIN); b.part("nozzle", m); }
    else { let mut m = Mesh::default(); let ringy = |y: f32, r: f32| -> Vec<P> { (0..n).map(|i| { let a = -(i as f32) / n as f32 * std::f32::consts::TAU; [a.cos() * r, y, a.sin() * r] }).collect() };
      skin(&mut m, &[ringy(0.05, 0.15), ringy(0.06, 0.19), ringy(0.0, 0.215)], WHITE, SATIN); ball(&mut m, [0.0, 0.02, 0.0], [0.155, 0.13, 0.155], n, 8, [226, 228, 228], SATIN);
      let e = 0.5f32; let q: Vec<P> = (0..n).map(|i| { let a = -(i as f32) / n as f32 * std::f32::consts::TAU; let (u, v) = (a.cos() * 0.075, a.sin() * 0.075); [u, 0.02 + 0.142 * e.cos() + v * e.sin() * 0.9, -0.155 * e.sin() + v * e.cos()] }).collect(); cap(&mut m, &q, [18, 19, 21], SATIN); b.part("nozzle", m); }
    // (the hedges, the troughs' plants, and what grows in the pots are the mall's and the city's own: terminal.rs `greens`)
    b.part("hedge", Mesh::default()); b.part("bush", Mesh::default());
    // a rope post and the belt between two
    if b.level == 0 { let mut m = Mesh::default(); turned(&mut m, [0.0; 3], &[(1.0, 0.004), (1.0, 0.032), (0.89, 0.034), (0.885, 0.030), (0.03, 0.030), (0.022, 0.15), (0.0, 0.172)], 8, STEEL, CHROME); b.part("post", m); }
    else { let mut m = Mesh::default(); let c = [0.0; 3]; turned(&mut m, c, &[(1.0, 0.004), (1.0, 0.028), (0.985, 0.036), (0.89, 0.036), (0.885, 0.031), (0.05, 0.031), (0.035, 0.05), (0.022, 0.15), (0.012, 0.168), (0.0, 0.172)], n, STEEL, CHROME); for z in [0.905f32, 0.965] { turned(&mut m, [0.0, 0.0, z], &[(0.008, 0.0365), (0.0, 0.0375), (-0.008, 0.0365)], n, BLACK, SATIN); } b.part("post", m); }
    { let mut m = Mesh::default(); let k = 6; for i in 0..k { let at = |j: usize| { let t = j as f32 / k as f32; ((t - 0.5) * 1.53, 0.91 - 0.05 * (1.0 - (2.0 * t - 1.0).powi(2))) }; let ((x0, z0), (x1, z1)) = (at(i), at(i + 1)); m.quad([[x0, 0.0, z0], [x1, 0.0, z1], [x1, 0.0, z1 + 0.05], [x0, 0.0, z0 + 0.05]], [24, 24, 28], CLOTH); m.quad([[x1, 0.0, z1], [x0, 0.0, z0], [x0, 0.0, z0 + 0.05], [x1, 0.0, z1 + 0.05]], [24, 24, 28], CLOTH); } b.part("belt", m); }
    // what makes a desk the terminal's: a white front with its corner cut, a lit teal triangle in it, a pale top, the screen's box over it
    { let mut m = Mesh::default(); let w = 1.16; let x = 0.38; let y = 0.10; // (the front stands before the desk, clear of the belt beside it)
      s.boxed(&mut m, x, y - 0.03, 0.0, w, 0.05, 0.10, BLACK, SATIN); let (a, bb) = (x - w / 2.0, x + w / 2.0); let f = |u: f32, z: f32, o: f32| -> P { [u, y + o, z] };
      let q = [f(bb, 0.10, 0.0), f(a, 0.10, 0.0), f(a, 1.12, 0.06), f(bb, 1.12, 0.06)]; m.quad(q, WHITE, GLOSS); let r = [f(a, 0.10, -0.06), f(bb, 0.10, -0.06), f(bb, 1.12, 0.0), f(a, 1.12, 0.0)]; m.quad(r, WHITE, SATIN);
      for (u, d) in [(a, -1.0f32), (bb, 1.0)] { let p = [f(u, 0.10, -0.06), f(u, 0.10, 0.0), f(u, 1.12, 0.06), f(u, 1.12, 0.0)]; m.quad(if d < 0.0 { [p[0], p[1], p[2], p[3]] } else { [p[3], p[2], p[1], p[0]] }, WHITE, GLOSS); m.quad(if d < 0.0 { [p[3], p[2], p[1], p[0]] } else { [p[0], p[1], p[2], p[3]] }, WHITE, GLOSS); }
      m.tri(f(a + 0.10, 0.18, 0.012), f(a + 0.10, 1.02, 0.062), f(a + 0.62, 0.18, 0.012), TEAL, GLOSS); m.tri(f(a + 0.10, 0.18, 0.012), f(a + 0.62, 0.18, 0.012), f(a + 0.10, 1.02, 0.062), TEAL, GLOSS); m.tri(f(a + 0.68, 0.18, 0.012), f(a + 0.16, 1.02, 0.062), f(a + 0.86, 0.18, 0.012), AQUA, GLOSS); m.tri(f(a + 0.68, 0.18, 0.012), f(a + 0.86, 0.18, 0.012), f(a + 0.16, 1.02, 0.062), AQUA, GLOSS);
      s.boxed(&mut m, x, y - 0.02, 1.12, w + 0.04, 0.26, 0.04, [232, 234, 232], MARBLED);
      s.boxed(&mut m, 0.0, 0.16, 2.2, 1.04, 0.13, 0.64, [24, 25, 28], SATIN); for e in [-0.35, 0.35] { rod(&mut m, [e, 0.14, 2.8], [e, 0.14, 3.06], 0.015, 5, STEEL, ANODISED); } b.part("dress", m); b.part("desk", Mesh::default()); }
    // an officer's desk at passport control
    { let mut m = Mesh::default(); s.boxed(&mut m, 0.0, 0.0, 0.0, 2.1, 0.9, 1.05, NAVY, SATIN); s.boxed(&mut m, 0.0, 0.05, 1.05, 2.2, 1.1, 0.05, WHITE, GLOSS); facets(&mut m, s, 0.0, 0.46, 0.12, 1.9, 0.84, (6, 2), 9); s.boxed(&mut m, 0.0, 0.42, 1.1, 2.1, 0.02, 0.0, WHITE, SATIN); s.boxed(&mut m, 0.45, -0.2, 1.1, 0.5, 0.04, 0.34, BLACK, SATIN); for e in [-1.0, 1.0] { s.boxed(&mut m, e * 1.02, 0.5, 1.1, 0.05, 0.05, 1.6, STEEL, ANODISED); } s.boxed(&mut m, 0.0, 0.5, 2.18, 2.1, 0.09, 0.54, NAVY, SATIN); b.part("officer", m); }
    // a self-service machine
    // (the machine one checks in at: machines.rs)
    // a trolley: a basket at the handle, a deck between two bent tubes, three wheels
    if b.level == 0 { let mut m = Mesh::default(); let blue = [18, 74, 158]; use crate::bridges::bar; for e in [-1.0f32, 1.0] { for (p, q) in [([e * 0.29, 0.46, 0.16], [e * 0.29, -0.30, 0.20]), ([e * 0.29, -0.28, 0.19], [e * 0.29, -0.41, 0.31]), ([e * 0.29, -0.40, 0.29], [e * 0.29, -0.57, 1.02])] { bar(&mut m, p, q, 0.028, STEEL, CHROME); } bar(&mut m, [e * 0.29, 0.44, 0.17], [e * 0.20, 0.63, 0.15], 0.036, blue, SATIN); s.boxed(&mut m, e * 0.29, -0.32, 0.01, 0.036, 0.11, 0.11, [30, 30, 32], CLOTH); }
      bar(&mut m, [-0.21, 0.62, 0.15], [0.21, 0.62, 0.15], 0.036, blue, SATIN); s.boxed(&mut m, 0.0, 0.5, 0.01, 0.036, 0.11, 0.11, [30, 30, 32], CLOTH); for i in 0..6 { let y = -0.24 + i as f32 * 0.13; let z = 0.198 - i as f32 * 0.004; m.quad([[-0.29, y - 0.009, z], [0.29, y - 0.009, z], [0.29, y + 0.009, z], [-0.29, y + 0.009, z]], STEEL, CHROME); } bar(&mut m, [-0.31, -0.585, 1.025], [0.31, -0.585, 1.025], 0.04, blue, SATIN);
      s.boxed(&mut m, 0.0, -0.46, 0.42, 0.52, 0.016, 0.34, WHITE, SATIN); s.boxed(&mut m, 0.0, -0.40, 0.80, 0.54, 0.16, 0.012, STEEL, CHROME); s.boxed(&mut m, 0.0, -0.325, 0.80, 0.54, 0.012, 0.14, STEEL, CHROME); b.part("trolley", m); }
    else { let mut m = Mesh::default(); let blue = [18, 74, 158]; for e in [-1.0f32, 1.0] { tube(&mut m, &[[e * 0.29, 0.46, 0.16], [e * 0.29, -0.28, 0.20], [e * 0.29, -0.40, 0.30], [e * 0.29, -0.50, 0.96], [e * 0.29, -0.58, 1.02]], &[0.016; 5], 7, STEEL, CHROME); tube(&mut m, &[[e * 0.29, 0.44, 0.17], [e * 0.20, 0.62, 0.15], [0.0, 0.68, 0.15]], &[0.02; 3], 7, blue, SATIN); rod(&mut m, [e * 0.29, -0.3, 0.2], [e * 0.29, -0.32, 0.10], 0.014, 6, STEEL, CHROME);
        let w: Vec<Vec<P>> = [-0.02f32, -0.018, 0.018, 0.02].iter().zip([0.045f32, 0.062, 0.062, 0.045]).map(|(o, r)| (0..12).map(|i| { let a = i as f32 / 12.0 * std::f32::consts::TAU; [e * 0.29 + o, -0.32 + a.cos() * r, 0.062 + a.sin() * r] }).collect()).collect(); skin(&mut m, &w, [30, 30, 32], CLOTH); cap(&mut m, &{ let mut q = w[0].clone(); q.reverse(); q }, STEEL, SATIN); cap(&mut m, &w[3], STEEL, SATIN); }
      { let w: Vec<Vec<P>> = [-0.02f32, -0.018, 0.018, 0.02].iter().zip([0.045f32, 0.062, 0.062, 0.045]).map(|(o, r)| (0..12).map(|i| { let a = i as f32 / 12.0 * std::f32::consts::TAU; [*o, 0.5 + a.cos() * r, 0.062 + a.sin() * r] }).collect()).collect(); skin(&mut m, &w, [30, 30, 32], CLOTH); cap(&mut m, &{ let mut q = w[0].clone(); q.reverse(); q }, STEEL, SATIN); cap(&mut m, &w[3], STEEL, SATIN); }
      for i in 0..6 { let y = -0.24 + i as f32 * 0.13; rod(&mut m, [-0.29, y, 0.19 - i as f32 * 0.004], [0.29, y, 0.19 - i as f32 * 0.004], 0.009, 5, STEEL, CHROME); } tube(&mut m, &[[-0.31, -0.585, 1.025], [0.31, -0.585, 1.025]], &[0.022; 2], 8, blue, SATIN);
      s.boxed(&mut m, 0.0, -0.46, 0.42, 0.52, 0.016, 0.34, WHITE, SATIN); s.boxed(&mut m, 0.0, -0.40, 0.80, 0.54, 0.16, 0.012, STEEL, CHROME); s.boxed(&mut m, 0.0, -0.325, 0.80, 0.54, 0.012, 0.14, STEEL, CHROME); b.part("trolley", m); }
    // a bin, a bench, a trough and what grows in it, a totem, a bell lamp, a leaf of the doors
    // (the station's own bin, its outline and its green: wasm/accra-train station.rs `bin`; Kobina, 1 Jan 2027: "replace the bins with the ones we used in the train station")
    { let mut m = Mesh::default(); turned(&mut m, [0.0; 3], &[(0.0, 0.0), (0.60, 0.0), (0.60, 0.12), (0.72, 0.13), (0.72, 0.20), (0.68, 0.20), (0.68, 0.19), (0.03, 0.19), (0.0, 0.17)][1..], n.max(14), [22, 104, 62], ANODISED); b.part("bin", m); }
    { let mut m = Mesh::default(); s.boxed(&mut m, 0.0, 0.0, 0.05, 3.0, 0.52, 0.40, [30, 31, 34], SATIN); s.boxed(&mut m, 0.0, 0.0, 0.0, 2.9, 0.44, 0.05, BLACK, SATIN); s.boxed(&mut m, 0.0, 0.0, 0.45, 2.92, 0.44, 0.006, [52, 38, 28], CARPET); b.part("trough", m); }
    { let mut m = Mesh::default(); s.boxed(&mut m, 0.0, 0.0, 0.0, 0.66, 0.42, 0.03, STEEL, ANODISED); s.boxed(&mut m, 0.0, 0.0, 0.03, 0.58, 0.08, 2.2, NAVY, GLOSS); b.part("totem", m); }
    { let mut m = Mesh::default(); turned(&mut m, [0.0; 3], &[(0.34, 0.02), (0.33, 0.07), (0.22, 0.085), (0.19, 0.13), (0.05, 0.24), (0.0, 0.27)], n + 4, [206, 208, 208], ANODISED); let q: Vec<P> = ring([0.0, 0.0, 0.03], 0.235, 0.235, n + 4, 0.0, 0.0).into_iter().rev().collect(); cap(&mut m, &q, [255, 244, 226], LAMP); let e = [(0.0f32, 0.27f32), (0.03, 0.235)]; let rr: Vec<Vec<P>> = e.iter().map(|v| ring([0.0, 0.0, v.0], v.1, v.1, n + 4, 0.0, 0.0)).collect(); skin(&mut m, &rr.into_iter().rev().map(|mut r| { r.reverse(); r }).collect::<Vec<_>>(), WHITE, SATIN); b.part("pendant", m); }
    { let mut m = Mesh::default(); let w = 1.58; for (x, z, ww, h) in [(0.0, 0.02, w, 0.12), (0.0, 2.38, w, 0.08), (-w / 2.0 + 0.03, 0.02, 0.06, 2.44), (w / 2.0 - 0.03, 0.02, 0.06, 2.44)] { s.boxed(&mut m, x, 0.0, z, ww, 0.045, h, [58, 61, 66], SATIN); } b.part("leaf", m); }
}

/// the check-in hall, how finely its many small things are made (Quality.airport: 0 to 3)
pub fn build(level: u8) -> Hall {
    let mut b = Build::new(level, [X0 - 12.0, -20.0, X1 + 12.0, FRONT + 24.0]);
    parts(&mut b); crate::things::more(&mut b); b.floor(); b.passport(); b.end(Spot { o: [X0, DEEP / 2.0, 0.0], d: [0.0, -1.0] }, 0); b.end(Spot { o: [X1, DEEP / 2.0, 0.0], d: [0.0, 1.0] }, 1); b.front(); b.stand([X0, 0.0, X1, DEEP + 0.5], 0.0, 0.0, 0); b.stand([BAY0, DEEP, BAY1, FRONT], 0.0, 0.0, 0); b.stand([X1 - 0.1, 14.4, X1 + 7.6, 24.8], 0.0, 0.0, 0); for k in 0..3 { b.island(k); } b.things(); b.roof(); b.gallery(); b.kerb(); b.watch_room(); b.hall_cams();
    // (the lobby through the way is passport control's own room: airside.rs `officers`. What is left of it either side: toilets)
    b.carve([WAY0 - 0.03, -20.0, -0.5, 24.0, -0.72, 3.6]); { let m = &mut b.h.solid; for (x, d) in [(WAY0 - 0.14, [0.0f32, 1.0f32]), (24.14, [0.0, -1.0])] { wall(m, Spot { o: [x, -6.5, 0.0], d }, -6.5, 6.5, 0.0, 3.5, PALE, PANEL); } }
    for (x, w) in [(-44.3f32, 11.0f32), (29.9, 11.0)] { b.carve([x - w / 2.0 - 0.1, -8.0, 0.01, x + w / 2.0 + 0.1, 0.5, 3.49]); b.toilets(Spot { o: [x, 0.0, 0.0], d: [1.0, 0.0] }, w, 7.6, 3.5); }
    b.link(); b.lift(Spot { o: [48.2, -1.9, 0.0], d: [1.0, 0.0] }, [0.0, crate::gallery::UP], [Mark::One, Mark::Two], 2.9);
    b.done()
}
/// the parts as they are made for the lowest preset (his fittings: the far ones of the station's files) are what the others show from farther off
fn fars(h: &mut Hall) { let mut f = Build::new(0, [0.0, 0.0, 1.0, 1.0]); parts(&mut f); crate::things::more(&mut f); let mut low: Vec<(&str, Mesh)> = f.h.parts.into_iter().map(|p| (p.name, p.mesh)).filter(|p| !crate::toilets::OURS.contains(&p.0)).collect(); low.extend(crate::toilets::fittings(true));
        for p in &mut h.parts { if let Some(k) = low.iter().position(|l| l.0 == p.name) { let m = low.swap_remove(k).1; if m.idx.len() * 4 <= p.mesh.idx.len() * 3 { p.far = m; } } } }
#[wasm_bindgen]
impl Hall {
    #[wasm_bindgen(constructor)]
    pub fn new(which: u8, level: u8) -> Hall { let mut h = match which { 1 => crate::arrivals::build(level), 2 => crate::airside::build(level), _ => build(level) }; fars(&mut h); h }
    pub(crate) fn mesh(&self, k: usize) -> &Mesh { match k { 0 => &self.solid, 1 => &self.glass, 2 => &self.roof, 3 => &self.sky, _ if k < 4 + self.parts.len() => &self.parts[k - 4].mesh, _ => &self.parts[k - 4 - self.parts.len()].far } }
    /// 0 the shell, 1 its glass, 2 the roof's steel, 3 its panes of sky, then the parts, then the parts from farther off
    pub fn positions(&self, k: usize) -> Vec<f32> { self.mesh(k).pos.clone() }
    pub fn normals(&self, k: usize) -> Vec<i8> { self.mesh(k).nrm.clone() }
    pub fn colours(&self, k: usize) -> Vec<u8> { self.mesh(k).col.clone() }
    pub fn index(&self, k: usize) -> Vec<u32> { self.mesh(k).idx.clone() }
    pub fn parts(&self) -> usize { self.parts.len() }
    /// whether a part never rests (steps, a belt's plates, what rides on it)
    pub fn part_runs(&self, k: usize) -> bool { self.moves.runs(k) }
    pub fn part_name(&self, k: usize) -> String { self.parts[k].name.into() }
    pub fn part_places(&self, k: usize) -> Vec<f32> { self.parts[k].at.clone() }
    pub fn signs(&self) -> Vec<f32> { self.signs.clone() }
    pub fn lamps(&self) -> Vec<f32> { self.lamps.clone() }
    /// the security cameras: place (3), the way each looks (degrees, as the page's `faces`), how far up or down
    pub fn cams(&self) -> Vec<f32> { self.cams.clone() }
    /// the screens that show them: middle (3), width, height, all facing the hall (-x)
    pub fn screens(&self) -> Vec<f32> { self.screens.clone() }
    pub fn deck_at(&self, y: f32) -> f32 { deck(y) }
}
/// the boards that are screens (hallBoards.ts has the same): the flights, the desks', the belts', the gates', the adverts
fn screen(id: u32) -> bool { matches!(id, 50 | 70..=75 | 249 | 256..=258 | 274..=277 | 285 | 286 | 288 | 289) }
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn it_is_whole() {
        for l in 0..4 { let h = build(l); let t = |m: &Mesh| m.idx.len() / 3; println!("level {l}: shell {} glass {} roof {} signs {} lamps {} blocks {}", t(&h.solid), t(&h.glass), t(&h.roof), h.signs.len() / 8, h.lamps.len() / 4, h.walk.blocks.len());
            for p in &h.parts { println!("  {} {} x {} = {}", p.name, t(&p.mesh), p.at.len() / 16, t(&p.mesh) * p.at.len() / 16); }
            for m in [&h.solid, &h.glass, &h.roof].into_iter().chain(h.parts.iter().map(|p| &p.mesh)) { assert!(m.pos.iter().all(|v| v.is_finite())); } }
    }
    #[test]
    fn nobody_walks_through_a_desk() { let h = build(1); let p = h.step(8.0, MID, 0.0, -6.0, 0.0, 0.3); assert!(p[0] > HALF - 0.2, "{p:?}"); let q = h.step(-26.0, 5.0, 0.0, 0.0, -9.0, 0.3); assert!(q[1] < -2.0, "{q:?}"); }
}
/// the noise the stuffs are drawn with: the mall's own (accra-mall fields.rs noise_tile), four neighbours in one texel, joining on itself
#[wasm_bindgen]
pub fn noise(n: usize) -> Vec<u8> {
    let hash = |x: f32, y: f32| -> f32 { let f = |v: f32| v - v.floor(); let mut q = [f(x * 0.1031), f(y * 0.1031), f(x * 0.1031)]; let d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); for v in &mut q { *v += d; } f((q[0] + q[1]) * q[2]) };
    let v = |i: usize, j: usize| (hash((i % n) as f32, (j % n) as f32) * 255.0 + 0.5) as u8; let mut o = Vec::with_capacity(n * n * 4);
    for j in 0..n { for i in 0..n { o.extend([v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)]); } } o
}
