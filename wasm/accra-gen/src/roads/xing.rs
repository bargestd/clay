//! The level crossings in the road chunks (src/gen/roads.ts; Rust since 20 Dec 2026, bit for bit): the road regraded level
//! with the rails at the sunk ones, the tables laid across the roads, what each takes out of the road's own surface and the
//! sidewalks, and where a line stops either side of the track. What a crossing is: accra_ground::crossings.
use super::line::{hash32, length, rand01};
use super::mesh::Batch;
use super::poly::{hi, lo};
use super::surf::{paver, ROAD_Y, WHITE};
use crate::walls::jround;
use accra_ground::crossings::{head_width, Cross, Field, CHECK, FD, FW, HEAD_UP, SINK, TROUGH, TROUGH_DEPTH};
use accra_ground::drape::On;
use accra_ground::terrain::{Terrain, BED_N, MESH_STEP};
use std::f64::consts::PI;

// src/gen/roadKinds.ts L
const ASPHALT_WORN: u8 = 1;
const PAVERS: u8 = 5;
const CONCRETE_CLEAN: u8 = 8;
const LATERITE_ROUGH: u8 = 13;
const BALLAST: u8 = 15;
const TIMBER: u8 = 17;
/// src/rail/crossings.ts FIN (3: earth)
const BLOCKS: u8 = 0;
const BOARDS: u8 = 1;
const TAR: u8 = 2;
/// the paving's pattern `uni` (src/gen/roads.ts PAVE)
const UNI: f64 = 1.0;

type Rgb = [u8; 3];

fn bare_graded(t: &Terrain, x: f64, y: f64) -> f64 { t.bare_at(x, y) + t.grade.as_ref().map_or(0.0, |g| g.at(x, y, false)) }

/// A sunk crossing's plane: the height at its middle and the rise a metre along the track, a least-squares line through the
/// ground over the table's whole width, a sample every 0.5 m; the same in every worker and chunk (from the bare ground and
/// the grading, not any chunk's tile)
fn plane(t: &Terrain, f: &Field, i: usize, hl: f64, hw: f64) -> [f64; 2] {
    if let Some(p) = f.plane.borrow()[i] { return p; }
    let c = &f.x[i];
    let (mut n, mut ss, mut sh, mut sss, mut ssh) = (0.0, 0.0, 0.0, 0.0, 0.0);
    let mut s = -hl;
    while s <= hl + 1e-9 {
        let mut d = -hw;
        while d <= hw + 1e-9 {
            let h = bare_graded(t, c.cx + s * c.tx - d * c.ty, c.cy + s * c.ty + d * c.tx);
            n += 1.0;
            ss += s;
            sh += h;
            sss += s * s;
            ssh += s * h;
            d += 0.5;
        }
        s += 0.5;
    }
    let den = n * sss - ss * ss;
    let b = if den > 1e-9 { (n * ssh - ss * sh) / den } else { 0.0 };
    let p = [(sh - b * ss) / n, b];
    f.plane.borrow_mut()[i] = Some(p);
    p
}

/// The road regraded level with the rails at the sunk crossings, as it is on the ground (02-level-crossings.md): the mesh
/// corners of every cell under a table and its ramps set onto one plane, level across the track and rising along it, so the
/// road, the table, the track, the trains, the street's wheels and the terrain all lie on the same ground there. Before
/// (11 Dec 2026) the track lay level across at its middle's ground while the table and the road followed the terrain's own
/// fall across it: at Beach Road 16 per cent over a pit in the coastal terrain, the low rail 9 cm over the paving and the
/// sleepers' ends through it; at five more 4 to 7 cm. A chunk's own edge corners stay as they are (each tile leaves its
/// edges to the ground: level_chunk). `tile`: the chunk's, BED_N a side (empty: none); whether it has one after
pub fn level(t: &Terrain, f: &Field, b: &[f64; 4], tile: &mut Vec<f32>) -> bool {
    const N: i64 = BED_N as i64;
    const ST: f64 = MESH_STEP;
    let [x0, y0, x1, y1] = *b;
    let (h2, last) = (ST / 2.0, N as f64 - 1.0);
    let mut cells: Vec<u8> = Vec::new();
    for i in 0..f.x.len() {
        let c = &f.x[i];
        if c.drop <= 0.0 { continue; }
        let (bx0, by0, bx1, by1) = (c.bb[0] - 2.0 * ST, c.bb[1] - 2.0 * ST, c.bb[2] + 2.0 * ST, c.bb[3] + 2.0 * ST);
        if bx0 > x1 || bx1 < x0 || by0 > y1 || by1 < y0 { continue; }
        // (the table's reach about its middle, straight along the track there: its length, the skewed ends, the ramps)
        let (hl, hw) = ((c.b - c.a) / 2.0 + c.k.abs() * c.d + 0.3, c.d + 0.3);
        let [h0, rise] = plane(t, f, i, hl, hw);
        let (ax, ay) = (c.tx.abs(), c.ty.abs());
        // (the cells the table's rectangle overlaps, by separating axes: 1; the cells round them: 2)
        cells.clear();
        cells.resize((N * N) as usize, 0);
        let (u0, u1) = (hi(0.0, ((bx0 - x0) / ST).floor()) as i64, lo(last, ((bx1 - x0) / ST).floor()) as i64);
        let (v0, v1) = (hi(0.0, ((y1 - by1) / ST).floor()) as i64, lo(last, ((y1 - by0) / ST).floor()) as i64);
        let mut any = false;
        for cv in v0..=v1 { for cu in u0..=u1 {
            let (qx, qy) = (x0 + (cu as f64 + 0.5) * ST - c.cx, y1 - (cv as f64 + 0.5) * ST - c.cy);
            if (qx * c.tx + qy * c.ty).abs() > hl + h2 * (ax + ay) || (-qx * c.ty + qy * c.tx).abs() > hw + h2 * (ax + ay)
                || qx.abs() > h2 + hl * ax + hw * ay || qy.abs() > h2 + hl * ay + hw * ax { continue; }
            cells[(cv * N + cu) as usize] = 1;
            any = true;
        } }
        if !any { continue; }
        let inside = |a: i64, e: i64| a >= 0 && e >= 0 && a < N && e < N;
        for cv in v0..=v1 { for cu in u0..=u1 {
            if cells[(cv * N + cu) as usize] != 1 { continue; }
            for e in cv - 1..=cv + 1 { for a in cu - 1..=cu + 1 {
                if inside(a, e) && cells[(e * N + a) as usize] == 0 { cells[(e * N + a) as usize] = 2; }
            } }
        } }
        // (a corner of a cell under the table onto the plane; one only of the cells round them halfway there, so the road
        // and the ground ease back to their own over two cells, not one)
        if tile.is_empty() { tile.resize((N * N) as usize, 0.0); }
        for v in (v0 - 1).max(1)..=(v1 + 2).min(N - 1) { for u in (u0 - 1).max(1)..=(u1 + 2).min(N - 1) {
            let mut m = 0;
            for (a, e) in [(u, v), (u - 1, v), (u, v - 1), (u - 1, v - 1)] {
                if inside(a, e) { match cells[(e * N + a) as usize] { 1 => m = 1, 2 if m != 1 => m = 2, _ => {} } }
            }
            if m == 0 { continue; }
            let (x, y) = (x0 + u as f64 * ST, y1 - v as f64 * ST);
            let sx = (x - c.cx) * c.tx + (y - c.cy) * c.ty;
            let on = h0 + rise * sx - t.bare_at(x, y) - t.grade.as_ref().map_or(0.0, |g| g.at(x, y, false));
            let o = &mut tile[(v * N + u) as usize];
            *o = if m == 1 { on } else { *o as f64 + (on - *o as f64) * 0.5 } as f32;
        } }
    }
    !tile.is_empty()
}

/// what a table takes out of the surfaces it crosses, as a staged area (poly.rs Rings) each: how many
fn area(out: &mut Vec<f64>, left: Vec<[f64; 2]>, right: Vec<[f64; 2]>) {
    out.extend_from_slice(&[1.0, 2.0 * (left.len() + right.len()) as f64]);
    for q in left.iter().chain(right.iter().rev()) { out.extend_from_slice(q); }
}
fn far(c: &Cross, b: &[f64; 4]) -> bool { c.bb[0] > b[2] + 2.0 || c.bb[2] < b[0] - 2.0 || c.bb[1] > b[3] + 2.0 || c.bb[3] < b[1] - 2.0 }

/// The sunk level crossings' tables near a chunk (the old lines in town), cut out of the road's own surface under them.
/// Such a table lies 12 mm over the road, and the road is drawn a little towards the eye to stay over the terrain
/// (src/main.ts roadMat's depth offset): from a few metres off it won, in jagged patches through the paving (Beach Road,
/// 11 Dec 2026). Cut along the table's rows to the ramps' middle, 6 mm over the road, so no ground shows at its edge and the
/// road still covers the ramps' feet; from one road edge to the other, as the table
pub fn tables(f: &Field, b: &[f64; 4], out: &mut Vec<f64>) -> usize {
    let mut n = 0;
    for c in &f.x {
        if c.drop <= 0.0 || far(c, b) { continue; }
        let w = (c.t + c.d) / 2.0;
        let m = hi(2.0, ((c.b - c.a) / 0.75).ceil());
        let row = |side: f64| (0..=m as usize).map(|j| { let s = c.a + (j as f64 / m) * (c.b - c.a); c.point(if side > 0.0 { s + c.k * w } else { s - c.k * w }, side * w) }).collect();
        area(out, row(1.0), row(-1.0));
        n += 1;
    }
    n
}
/// The strips of track through the crossings near a chunk, cut out of the city's raised sidewalks: a sidewalk stops at the
/// track, faced there, instead of running on over the rails 13 cm up (L4, 10 Dec: its face showed black once the kerb was
/// broken there)
pub fn strips(f: &Field, b: &[f64; 4], out: &mut Vec<f64>) -> usize {
    let mut n = 0;
    for c in &f.x {
        if far(c, b) { continue; }
        let [from, to, w] = c.strip();
        let (mut left, mut right) = (Vec::new(), Vec::new());
        let mut d = from;
        loop {
            left.push(c.point(d, w));
            right.push(c.point(d, -w));
            if d >= to { break; }
            d = lo(to, d + 2.0);
        }
        area(out, left, right);
        n += 1;
    }
    n
}

/// A line's stretches clear of the crossings it passes (a culvert carries a drain under the track, its ends either side
/// capped), from and to along it each; none where it crosses none
pub fn clear(f: Option<&Field>, p: &[f64], hw: f64) -> Option<Vec<[f64; 2]>> {
    let mut cut = Vec::new();
    f?.across(p, hw + 0.3, &mut cut);
    if cut.is_empty() { return None; }
    let (total, mut out, mut s) = (length(p), Vec::new(), 0.0);
    for q in cut.chunks_exact(2) {
        if q[0] - s >= 0.5 { out.push([s, q[0]]); }
        s = hi(s, q[1]);
    }
    if total - s >= 0.5 { out.push([s, total]); }
    Some(out)
}

/// Which of a chunk's eight neighbours the tables laid in it reach into: a bit each, west to east and in that south to
/// north, the chunk's own 4
pub fn reach(f: &Field, b: &[f64; 4]) -> u32 {
    let chunk = b[2] - b[0];
    let mut out = 0;
    for c in f.x.iter().filter(|c| c.within(b)) {
        for k in 0..9 {
            let (x, y) = (b[0] + (k / 3 - 1) as f64 * chunk, b[1] + (k % 3 - 1) as f64 * chunk);
            if k != 4 && c.meets(&[x, y, x + chunk, y + chunk]) { out |= 1 << k; }
        }
    }
    out
}

/// a band of a table across one side, from the middle out: from, to (m from the track's middle), the heights there, its stuff
type Band = (f64, f64, f64, f64, u8, Rgb);

/// the bands of crossing `c`'s table, the middle to the ramp's foot, by its finish
fn bands(c: &Cross, seed: u32) -> Vec<Band> {
    let (g, t, d, top, hw) = (c.g, c.t, c.d, c.top, head_width(c.gauge));
    let head = top + HEAD_UP;
    // the looks: the panel's and the ramps' stuff by the finish; steel heads, a rusty check rail, a dark groove, mud
    let ang = c.ty.atan2(c.tx);
    let dust = 0.82 + 0.18 * rand01(seed, 5);
    let conc = [128.0, 122.0, 112.0].map(|v| jround(v * dust) as u8);
    let (panel, ramp): ((u8, Rgb), (u8, Rgb)) = match c.fin {
        BLOCKS => ((PAVERS, paver(ang, UNI, 0.0, 0.4 + 0.3 * rand01(seed, 3))), (CONCRETE_CLEAN, conc)),
        // (the timber layer's vertex colour: the boards' direction (0..pi), their tone, their wear)
        BOARDS => {
            let at = ((ang % PI) + PI) % PI;
            let col = [(jround((at / PI) * 255.0) as i64 % 256) as u8, jround(255.0 * (0.7 + 0.3 * rand01(seed, 7))) as u8, jround(255.0 * rand01(seed, 9)) as u8];
            ((TIMBER, col), (CONCRETE_CLEAN, conc))
        }
        TAR => ((ASPHALT_WORN, WHITE), (ASPHALT_WORN, WHITE)),
        _ => ((LATERITE_ROUGH, WHITE), (LATERITE_ROUGH, WHITE)),
    };
    const STEEL: Rgb = [96, 90, 84];
    const RUST: Rgb = [88, 60, 44];
    const DARK: Rgb = [30, 26, 22];
    const MUD: Rgb = [128, 98, 76];
    let mut out = Vec::with_capacity(8);
    if c.fin != BLOCKS && c.fin != BOARDS {
        // (a floor under the road's own surface would be hidden by it: at a sunk crossing it lies just over it)
        let td = hi(top - TROUGH_DEPTH, 0.004);
        out.extend_from_slice(&[(0.0, g - TROUGH, top, top, panel.0, panel.1), (g - TROUGH, g, td, td, LATERITE_ROUGH, MUD), (g, g + hw, head, head, CONCRETE_CLEAN, STEEL),
            (g + hw, g + hw + TROUGH, td, td, LATERITE_ROUGH, MUD), (g + hw + TROUGH, t, top, top, panel.0, panel.1)]);
    } else {
        let gd = hi(top - FD, 0.004);
        if c.fin == BLOCKS { out.extend_from_slice(&[(0.0, g - FW - CHECK, top, top, panel.0, panel.1), (g - FW - CHECK, g - FW, head, head, CONCRETE_CLEAN, RUST)]); }
        else { out.push((0.0, g - FW, top, top, panel.0, panel.1)); }
        out.extend_from_slice(&[(g - FW, g, gd, gd, CONCRETE_CLEAN, DARK), (g, g + hw, head, head, CONCRETE_CLEAN, STEEL), (g + hw, t, top, top, panel.0, panel.1)]);
    }
    // (the ramp in two strips: its slope, then its last third bent down to its foot a little under the road. Once three
    // strips of a third each, the first two in one plane: the thin strips are what the table costs from a grazing view,
    // Beach Road 11 Dec 2026)
    let em = t + ((d - t) * 2.0) / 3.0;
    out.push((t, em, c.lift_across(t), c.lift_across(em), ramp.0, ramp.1));
    out.push((em, d, c.lift_across(em), -SINK, ramp.0, ramp.1));
    out
}

/// a table being laid: its vertices (turned by their own corners, so a skew either way comes out right)
struct Lay<'a, 'b> { on: &'a On<'a>, c: &'a Cross, m: &'b mut Batch, pos: Vec<[f64; 3]> }
impl Lay<'_, '_> {
    /// a vertex `s` along the track, `d` across it, `h` over the road (none: just under it)
    fn v(&mut self, s: f64, d: f64, h: Option<f64>, layer: u8, col: Rgb) -> u32 {
        let [x, y] = self.c.point(s, d);
        let z = self.on.h(x, y) + ROAD_Y + h.unwrap_or(-SINK);
        self.pos.push([x, y, z]);
        self.m.v(x, y, z, layer, col)
    }
    /// a quad a-b-c-d (around its edge) facing `n`
    fn face(&mut self, q: [u32; 4], n: [f64; 3]) {
        let at = |i: u32| self.pos[(i - self.m.base) as usize];
        let (a, b, c) = (at(q[0]), at(q[1]), at(q[2]));
        let (u, w) = ([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
        let (cx, cy, cz) = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
        if cx * n[0] + cy * n[1] + cz * n[2] >= 0.0 { self.m.quad(q[0], q[1], q[2], q[3]) } else { self.m.quad(q[0], q[3], q[2], q[1]) }
    }
}

/// A level crossing's table (docs/research/railways README D5, 02-level-crossings.md 2.2): across its road from one edge to
/// the other (its sidewalks too), the panel at the rails' heads, a ramp up to it from each side square to the track
/// (Kobina's "concrete ramp for cars"), the rails' heads drawn in it (under the modelled rails on High and Ultra:
/// src/rail/track.ts lays the rails through it; on Low and Medium they are these), and between, by the site's finish:
///   - paving blocks (the Accra to Tema line, Ayawaso West, 2023; the new line): grey interlocking blocks along the track, a
///     flangeway inside each rail and a check rail beyond it, concrete ramps;
///   - timber boards (the old line by Circle, 2020): boards along the track (the road shader's timber layer), a flangeway
///     inside each rail, concrete ramps;
///   - tar to the rails, broken (Circle, 2026): the road's tar up to them, broken into a trough of mud and stones along
///     each, the ramps tar too;
///   - earth (an unpaved road): laterite all through, a rut along each rail.
/// In the street detail's mesh with the road's materials (no draw of its own), and so in the game's collision; the street's
/// wheels and feet stand on the same shape (Field::lift_at)
pub fn lay(on: &On, c: &Cross, m: &mut Batch) {
    let cell = |v: f64, k: i32| (jround(v * 10.0) as i64 as i32).wrapping_mul(k) as u32;
    let seed = hash32(cell(c.cx, 73856093) ^ cell(c.cy, 19349663));
    // the rows along the track, from the road's one edge to the other (each strip's rows shifted along by the skew)
    let (a, b, k) = (c.a, c.b, c.k);
    let n = hi(2.0, ((b - a) / 0.75).ceil());
    let nu = n as usize;
    let s_at = |j: usize, d: f64| a + (j as f64 / n) * (b - a) + k * d;
    /// how far the bank at an end runs out along the track from a height over the road (1 in 1.5), to its foot under the ground
    fn bank(h: f64) -> f64 { 1.5 * hi(0.0, h) + 0.08 }
    let [tx, ty] = c.dir((a + b) / 2.0);
    let pos = vec![[0.0; 3]; m.nv as usize];
    let mut l = Lay { on, c, m, pos };
    let all = bands(c, seed);
    let (mut inner, mut outer) = (Vec::new(), Vec::new());
    for side in [1.0, -1.0] {
        // the band before: its outer edge's height, its stuff, to stand a step between the two where their heights differ
        let mut prev: Option<(f64, u8, Rgb)> = None;
        for &(e0, e1, h0, h1, layer, col) in &all {
            let (d0, d1) = (side * e0, side * e1);
            inner.clear();
            outer.clear();
            for j in 0..=nu {
                inner.push(l.v(s_at(j, d0), d0, Some(h0), layer, col));
                outer.push(l.v(s_at(j, d1), d1, Some(h1), layer, col));
            }
            for j in 0..nu { l.face([inner[j], inner[j + 1], outer[j + 1], outer[j]], [0.0, 0.0, 1.0]); }
            // a step up or down from the band before: an upright strip facing the lower side, of the higher band's stuff (a
            // groove's sides are the panel's and the rail's; its corners its own, since a layer is the same over a face)
            if let Some((ph, pl, pc)) = prev { if (ph - h0).abs() > 0.006 {
                let out = if h0 < ph { side } else { -side };       // (towards the lower band: out from the middle, or in)
                let up = [-ty * out, tx * out, 0.0];                // (left of the track, times out)
                let (sl, sc) = if h0 < ph { (pl, pc) } else { (layer, col) };
                inner.clear();
                outer.clear();
                for j in 0..=nu {
                    let s = s_at(j, d0);
                    inner.push(l.v(s, d0, Some(ph), sl, sc));
                    outer.push(l.v(s, d0, Some(h0), sl, sc));
                }
                for j in 0..nu { l.face([inner[j], inner[j + 1], outer[j + 1], outer[j]], up); }
                // (and beside it the gap between the two bands' banks, which fall from different heights)
                for (j, sgn) in [(0, -1.0), (nu, 1.0)] {
                    let s = s_at(j, d0);
                    let q = [l.v(s, d0, Some(ph), BALLAST, WHITE), l.v(s + sgn * bank(ph), d0, None, BALLAST, WHITE),
                        l.v(s + sgn * bank(h0), d0, None, BALLAST, WHITE), l.v(s, d0, Some(h0), BALLAST, WHITE)];
                    l.face(q, up);
                }
            } }
            // its two ends, at the road's edges: a bank from the band's edge down to the ground beyond, along the track (as
            // steep as the ballast's shoulders), so the table does not stand on the ground as a slab: the track's own ballast,
            // which the sleepers run into (it was earth until the look of 10 Dec: an orange patch on the new line's sand)
            for (j, sgn) in [(0, -1.0), (nu, 1.0)] {
                let (s0, s1) = (s_at(j, d0), s_at(j, d1));
                let q = [l.v(s0, d0, Some(h0), BALLAST, WHITE), l.v(s1, d1, Some(h1), BALLAST, WHITE),
                    l.v(s1 + sgn * bank(h1), d1, None, BALLAST, WHITE), l.v(s0 + sgn * bank(h0), d0, None, BALLAST, WHITE)];
                l.face(q, [tx * sgn, ty * sgn, 1.0]);
            }
            prev = Some((h1, layer, col));
        }
    }
}
