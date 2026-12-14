//! Cages and layering (Phase E; PROMPT §8, W5; ADR-0022): garments worn over garments, each fitted over what is under
//! it, on the body cage's fixed ids.
//!
//! - **Heights (E1).** A fitted garment's height over each body-cage vertex, read through its binding: each garment
//!   vertex's signed distance to the skin of its own region, laid on the three corners of its main anchor's cage
//!   triangle (its heaviest), the lowest (the inner side) and the highest (the outer side, so the cloth's thickness is
//!   in it). A cage
//!   vertex no main anchor touches isn't covered. The **inner cage** is the body cage raised by the lowest height where
//!   covered, the **outer cage** by the highest plus the template's ε: §8's cages, per vertex rather than by one
//!   average, so a top tight at the chest and loose at the belly is both.
//! - **The stack (E2).** What is worn so far, as a height field over the body cage: each cage triangle's barycentric
//!   grid of CELLS × CELLS cells, each holding the highest of the worn garments' vertices whose main anchor falls in it
//!   or next to it, as height over that triangle's plane (and each body-cage vertex's highest outer height, the
//!   cages'). A garment put on over it is first fitted on the body alone without the push-out (a fraction of a
//!   millisecond); each of its vertices then needs to rise by as much as the field under its main anchor reaches past
//!   its own height over the same plane, plus its own ε (§8's gap between a cage and what binds to it). Both heights
//!   are over one plane at one place, so the skin's curvature cancels, and a sleeve hanging by the torso is never
//!   under it, since it isn't anchored there. Each need is laid on its main anchor's cage triangle, relaxed over the
//!   cage (each vertex keeping at least its own, as fit::resolve's need is), and the garment is fitted again, with
//!   the push-out, on the body cage raised by it, so the cloth rises smoothly: a loose jumper already clear of the
//!   shirt under it doesn't move, and where it would pass through, it rises just enough. A last push-out moves
//!   whatever is still within PUSH_GAP of the field out along the planes' normals. No skin or BVH query: the stack
//!   costs a fit without the push-out and a few passes over the vertices. Its binding is the one made at import on the
//!   body cage: any layer fits over any other, since every cage has the same ids. The same push-out runs in the
//!   street rest, over the street body's cage, which is made once a body (`repose`), not a frame.
//! - **The hang (29 Nov 2026).** A hem hanging below the regions its garment binds (the police uniform's untucked
//!   shirts, over the thighs: a top binds no thigh) is anchored on the triangles at the region's edge, past them: the
//!   field there is the cloth at that edge, not what is under the hem, and the raised fit would swing it on the lifted
//!   triangles' frames as on a lever. `hanging` weighs it (past its triangle, over skin its garment doesn't bind); the
//!   needs and both push-outs leave it, and `hold_hanging` keeps it where the fit alone puts it, moved with its
//!   triangle. No vertex of the Wardrobe's own garments hangs.
//! - **The tuck (E3).** A tucked top is fitted before the bottom, the bottom over it; untucked, the other way round
//!   (the outfit's order). The top's triangles over skin the bottom's body hide mask hides (Phase F's, its margin from
//!   the waist included) are hidden, and left off the stack, so the bottom fits over the top's visible part and not
//!   round a skirt no one sees. The strip under the waistband stays drawn.
//! - **The clearance from below (Adam at scale, item 8b, 14 Dec 2026).** The field holds the lower garments' vertices,
//!   not their faces, and the push-outs move the upper garment's vertices, not its faces: on the street's coarse levels
//!   (a skirt of 184 vertices at near, 24 at middle) a hoodie's back stood 17 mm inside a skirt triangle whose corners
//!   fill no cell under it, and its own triangles' chords cut 5 to 12 mm inside the skirt's waistband between corners
//!   each clear; the skirt showed through. So after the push-outs the lines' push-out runs at every vertex too, each by
//!   its own need (`push_out_lines_by`, no relaxation), and `clear_below` measures the other way, from each drawn lower
//!   vertex along its own line, moving the garment's crossing triangles out past it with their lining. Over the near
//!   crowd's twelve outfits at the near and middle levels, 92 lower vertices through and 87 upper vertices inside
//!   became 6 and 0, none over 2.6 mm (worklog). Both run from the near level down (WardrobeGarment::set_level): the
//!   editor's and the close level's cloth is fine enough for the field. `wardrobe_set_clearance` turns either off.
//! - **The measure (E4, and the need).** An upper garment's clearance over what is below: from each upper vertex's
//!   closest skin point of its own region, along the skin's normal, the upper vertex's height less the outermost
//!   crossing on that line, within REACH past it, by a lower triangle of its own region (a sleeve hanging by the
//!   torso, or a thigh raised to the belly, is another part of the body's, not the cloth under).

use super::body::{region_index, Cage};
use super::fit::surface::Surface;
use super::fit::{CageAt, CageTopo};
use super::format::Binding;
use super::geom::bvh::Bvh;
use super::geom::laplacian::Adjacency;
use super::geom::vec::*;

/// how much farther out than an upper vertex a lower garment's crossing still counts in the measure (m): a stack of
/// four layers' thickness and gaps
pub const REACH: f32 = 0.05;
/// how far from its region's skin a vertex is still measured (m): a stack's thickness and a loose hem's hang
pub const LINE_REACH: f32 = 0.15;
/// the stack's cells along each side of a cage triangle's barycentric grid (about 1.2 cm on a 5 cm triangle)
pub const CELLS: usize = 4;
/// what the last push-out leaves between a garment and the stack under it (m)
pub const PUSH_GAP: f32 = 0.001;
/// the push-out's rounds (each measured again), and its relaxation passes over the garment
pub const PUSH_ROUNDS: u32 = 3;
pub const PUSH_PASSES: u32 = 3;

/// a garment's heights over the body cage, per cage vertex
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Heights {
    pub covered: Vec<bool>,
    /// the lowest and highest height of the vertices anchored round it (0 where not covered)
    pub inner: Vec<f32>,
    pub outer: Vec<f32>,
}

/// each vertex's main anchor: the slot of its heaviest (the lowest slot on a tie)
#[inline]
pub fn main_anchor(b: &Binding, v: usize) -> usize {
    let k = b.anchors;
    let mut best = v * k;
    for j in v * k + 1..v * k + k {
        if b.anchor_weight[j] > b.anchor_weight[best] {
            best = j;
        }
    }
    best
}

/// the cage vertices a binding covers (its vertices' main anchors' corners): the same on every body
pub fn cover(b: &Binding, topo: &CageTopo, cage_vertices: usize) -> Vec<bool> {
    let n = b.anchor_weight.len() / b.anchors.max(1);
    let mut c = vec![false; cage_vertices];
    for v in 0..n {
        for &x in &topo.tris[b.cage_tri[main_anchor(b, v)] as usize] {
            c[x as usize] = true;
        }
    }
    c
}

/// a fitted garment's heights (`pos`) over the body cage `at` (E1): each vertex's height over the plane of its main
/// anchor's cage triangle, laid on that triangle's corners. The vertices `skip` marks (a tucked top's hidden part, E3;
/// empty: none) are left out
pub fn heights(b: &Binding, topo: &CageTopo, at: &CageAt, pos: &[f32], skip: &[bool]) -> Heights {
    let cv = at.pos.len() / 3;
    let mut h = Heights { covered: vec![false; cv], inner: vec![f32::INFINITY; cv], outer: vec![f32::NEG_INFINITY; cv] };
    for v in 0..pos.len() / 3 {
        if skip.get(v) == Some(&true) {
            continue;
        }
        let t = b.cage_tri[main_anchor(b, v)] as usize;
        let y = over(at, topo, t, get(pos, v));
        for &x in &topo.tris[t] {
            let x = x as usize;
            h.covered[x] = true;
            h.inner[x] = h.inner[x].min(y);
            h.outer[x] = h.outer[x].max(y);
        }
    }
    for x in 0..cv {
        if !h.covered[x] {
            h.inner[x] = 0.0;
            h.outer[x] = 0.0;
        }
    }
    h
}

/// a point's height over cage triangle `t`'s plane on `at`
#[inline]
pub fn over(at: &CageAt, topo: &CageTopo, t: usize, p: V3) -> f32 {
    dot(sub(p, get(&at.pos, topo.tris[t][0] as usize)), at.frames[t].n)
}

/// the stack after a garment is put on: where it covers, its outer height if higher
pub fn push(stack: &mut [f32], own: &Heights) {
    for (x, s) in stack.iter_mut().enumerate() {
        if own.covered[x] {
            *s = s.max(own.outer[x]);
        }
    }
}

/// a barycentric position's cell on its triangle's grid
#[inline]
fn cell(alpha: f32, beta: f32) -> (usize, usize) {
    let c = |x: f32| ((x * CELLS as f32).floor().max(0.0) as usize).min(CELLS - 1);
    (c(alpha), c(beta))
}

/// the skin's bulge over a cage triangle at a barycentric position, a unit of it: 0 at the corners (on the skin), ¼ at
/// an edge's middle, ⅓ at the centre
#[inline]
fn bump(alpha: f32, beta: f32) -> f32 {
    let gamma = 1.0 - alpha - beta;
    alpha * beta + beta * gamma + gamma * alpha
}

/// What is worn so far (E2): each cage triangle's grid of heights over the skin, NEG_INFINITY where nothing is, and
/// each triangle's skin bulge over its plane (`bulge` × bump, fitted to the body's own vertices on it). A height is
/// read over the skin, not the plane: on a child's arm a 3 cm cage triangle's middle is 5 mm under the skin, and a
/// lower garment's height laid on the cells round it carried that curve to an upper vertex nearer a corner
#[derive(Clone, Debug, Default)]
pub struct Field {
    pub h: Vec<f32>,
    pub bulge: Vec<f32>,
    pub worn: bool,
}

impl Field {
    /// nothing worn on `body` (its cage `at`)
    pub fn new(cage: &Cage, topo: &CageTopo, at: &CageAt, body: &[f32]) -> Field {
        let nt = topo.tris.len();
        let (mut num, mut den) = (vec![0.0f64; nt], vec![0.0f64; nt]);
        for v in 0..cage.map_tri.len().min(body.len() / 3) {
            let t = cage.map_tri[v] as usize;
            let q = bump(cage.map_a[v], cage.map_b[v]) as f64;
            num[t] += q * over(at, topo, t, get(body, v)) as f64;
            den[t] += q * q;
        }
        let bulge = (0..nt).map(|t| if den[t] > 1e-9 { (num[t] / den[t]) as f32 } else { 0.0 }).collect();
        Field { h: vec![f32::NEG_INFINITY; nt * CELLS * CELLS], bulge, worn: false }
    }

    pub fn clear(&mut self) {
        self.h.fill(f32::NEG_INFINITY);
        self.worn = false;
    }

    /// a point's height over the skin under it on triangle `t` at (alpha, beta)
    #[inline]
    pub fn rel(&self, at: &CageAt, topo: &CageTopo, t: usize, p: V3, alpha: f32, beta: f32) -> f32 {
        over(at, topo, t, p) - self.bulge[t] * bump(alpha, beta)
    }

    /// a garment put on at `pos` (over the body cage `at`): each vertex's height over its main anchor's triangle laid
    /// on its cell and the cells round it, and over each edge-neighbour of that triangle it lies over (within ON, the
    /// normals within ACROSS_DEG), on its cell there; the vertices `skip` marks (a tucked top's hidden part) left out.
    /// At a seam the cloth under one garment's vertex may be anchored on the triangle across it: a shirt's torso by
    /// the armpit, under a jumper's sleeve
    pub fn add(&mut self, b: &Binding, topo: &CageTopo, at: &CageAt, pos: &[f32], skip: &[bool]) {
        let across = ACROSS_DEG.to_radians().cos();
        for v in 0..pos.len() / 3 {
            if skip.get(v) == Some(&true) {
                continue;
            }
            let p = get(pos, v);
            let m = main_anchor(b, v);
            let t = b.cage_tri[m] as usize;
            let (al, be) = (b.bary[2 * m], b.bary[2 * m + 1]);
            let (i, j) = cell(al, be);
            let y = self.rel(at, topo, t, p, al, be);
            for a in i.saturating_sub(1)..=(i + 1).min(CELLS - 1) {
                for c in j.saturating_sub(1)..=(j + 1).min(CELLS - 1) {
                    let x = &mut self.h[(t * CELLS + a) * CELLS + c];
                    *x = x.max(y);
                }
            }
            for &u in &topo.across[t] {
                let u = u as usize;
                if u >= topo.tris.len() || dot(at.frames[u].n, at.frames[t].n) < across {
                    continue;
                }
                let (al, be) = project(at, topo, u, p);
                if al >= -ON && be >= -ON && al + be <= 1.0 + ON {
                    let (i, j) = cell(al, be);
                    let y = self.rel(at, topo, u, p, al, be);
                    let x = &mut self.h[(u * CELLS + i) * CELLS + j];
                    *x = x.max(y);
                }
            }
        }
        self.worn = true;
    }
}

/// how far past a triangle's edges (in barycentric terms) a point still counts as over it
pub const ON: f32 = 0.15;
/// the most a neighbouring cage triangle's normal may turn from a vertex's own for the vertex to be laid on it too
pub const ACROSS_DEG: f32 = 60.0;

/// a point's barycentric position (CageAt::point's α and β) over cage triangle `t`'s plane
fn project(at: &CageAt, topo: &CageTopo, t: usize, p: V3) -> (f32, f32) {
    let tr = topo.tris[t];
    let (a, b, c) = (get(&at.pos, tr[0] as usize), get(&at.pos, tr[1] as usize), get(&at.pos, tr[2] as usize));
    let (v0, v1, v2) = (sub(b, a), sub(c, a), sub(p, a));
    let (d00, d01, d11, d20, d21) = (dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1));
    let den = d00 * d11 - d01 * d01;
    if den.abs() < 1e-12 {
        return (-1.0, -1.0);
    }
    let (wb, wc) = ((d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den);
    (1.0 - wb - wc, wb)
}

/// each vertex's need: how far it must rise over its main anchor's plane to clear what `field` holds there by `gap`
/// (0 where clear or over nothing); the vertices `skip` marks, and with `only` all but those, left at 0
#[allow(clippy::too_many_arguments)]
pub fn needs(field: &Field, b: &Binding, topo: &CageTopo, at: &CageAt, pos: &[f32], gap: f32, skip: &[bool], only: Option<&[bool]>, hang: &[f32]) -> Vec<f32> {
    (0..pos.len() / 3)
        .map(|v| {
            if skip.get(v) == Some(&true) || only.is_some_and(|o| !o[v]) {
                return 0.0;
            }
            let m = main_anchor(b, v);
            let t = b.cage_tri[m] as usize;
            let (al, be) = (b.bary[2 * m], b.bary[2 * m + 1]);
            let (i, j) = cell(al, be);
            let u = field.h[(t * CELLS + i) * CELLS + j];
            if u == f32::NEG_INFINITY {
                return 0.0;
            }
            (u + gap - field.rel(at, topo, t, get(pos, v), al, be)).max(0.0) * (1.0 - hang.get(v).copied().unwrap_or(0.0))
        })
        .collect()
}

/// how far past its main anchor's triangle (in barycentric terms, the triangle's own size) a vertex starts to hang, and
/// how much farther it hangs wholly
pub const HANG_FROM: f32 = 0.5;
pub const HANG_OVER: f32 = 1.0;
/// how far from the skin (m) a vertex's nearest skin is looked for
pub const HANG_REACH: f32 = 0.3;

/// Each vertex's hang (0 to 1; empty when none hangs): how far it hangs below the regions it binds to, over skin of a
/// region it doesn't. An untucked shirt's hem over the thighs (29 Nov 2026: a top binds no thigh) is anchored on the
/// triangles at the torso's edge, at the hip, and lies past them by one to six triangles. What the field holds in the
/// cell its clamped anchor falls in is the cloth at the hip (the trousers' waist), not what is under the hem: the hem,
/// 35 mm under the hip's plane, asked a 48 mm lift and flared out. And the raised fit swung it on the tilted
/// triangles' frames as on a lever (300 mm on a woman's). So `needs` (and the push-out) leave a hang, and
/// `hold_hanging` keeps it where the fit alone puts it, moved with its triangle; the refit carries it with the cage
/// under its anchors, its offset not turned by their frames (fit::refit, from the binding's: Bound::hang). Only a hem
/// over the thighs of a garment that doesn't bind them hangs: a vertex past its triangle over skin its garment binds
/// (a loose sleeve by the torso, a collar standing off the neck) is no hang, nor a trouser hem over the foot, a maxi's
/// over the shins, a shoe's collar or a hat's brim (taken as hanging over any unbound skin, 116 of the library's 287
/// garments fitted otherwise, by up to 9 cm). `pos` the garment on `skin`'s body (fitted alone, or at rest on its
/// reference), `regions` its category's (a bit a region)
pub fn hanging(b: &Binding, topo: &CageTopo, at: &CageAt, pos: &[f32], skin: &Surface, regions: u32) -> Vec<f32> {
    let thighs = ["thigh.L", "thigh.R"].iter().filter_map(|r| region_index(r)).fold(0u32, |m, r| m | 1 << r) & !regions;
    if thighs == 0 {
        return Vec::new();
    }
    let w: Vec<f32> = (0..pos.len() / 3)
        .map(|v| {
            let t = b.cage_tri[main_anchor(b, v)] as usize;
            let p = get(pos, v);
            let (al, be) = project(at, topo, t, p);
            let k = (((-al).max(-be).max(al + be - 1.0) - HANG_FROM) / HANG_OVER).clamp(0.0, 1.0);
            if k == 0.0 {
                return 0.0;
            }
            match skin.sdf.signed(p, HANG_REACH) {
                Some((_, q)) if thighs >> skin.region[q.tri as usize] & 1 == 1 => k,
                _ => 0.0,
            }
        })
        .collect();
    if w.iter().any(|&x| x > 0.0) {
        w
    } else {
        Vec::new()
    }
}

/// whether `lift` (cage_lift's) moves a corner of any triangle a hanging vertex (`w`) is anchored to: where it moves
/// none, the raised fit leaves those vertices as the fit alone does and hold_hanging has nothing to do, so the stack
/// fits once with the push-out off the skin, not without it, held, then pushed out (fit::resolve_raised)
pub fn lift_reaches(b: &Binding, topo: &CageTopo, lift: &[f32], w: &[f32]) -> bool {
    let k = b.anchors;
    w.iter().enumerate().any(|(v, &h)| {
        h > 0.0
            && (v * k..v * k + k).any(|j| {
                b.anchor_weight[j] > 0.0 && topo.tris[b.cage_tri[j] as usize].iter().any(|&c| lift.get(c as usize).is_some_and(|&x| x != 0.0))
            })
    })
}

/// the raised fit's hanging vertices (`w`, `hanging`'s) drawn to `alone` (the fit on the body alone) moved by their
/// main anchor triangle's lift (its corners' mean, along its normal): the lift raises the cloth at the region's edge
/// and the hem below it hangs on, not swung on the triangle's frame
pub fn hold_hanging(b: &Binding, topo: &CageTopo, at: &CageAt, lift: &[f32], w: &[f32], alone: &[f32], pos: &mut [f32]) {
    for (v, &k) in w.iter().enumerate() {
        if k <= 0.0 {
            continue;
        }
        let t = b.cage_tri[main_anchor(b, v)] as usize;
        let d = topo.tris[t].iter().map(|&c| lift.get(c as usize).copied().unwrap_or(0.0)).sum::<f32>() / 3.0;
        let target = mad(get(alone, v), at.frames[t].n, d);
        let p = get(pos, v);
        set(pos, v, add(p, scale(sub(target, p), k)));
    }
}

/// the vertices over what `field` holds (their main anchor's cell taken): the raised fit's resolve leaves them to the
/// push-out off the layers under them (fit::resolve's `over`)
pub fn worn_under(field: &Field, b: &Binding, vertices: usize) -> Vec<bool> {
    (0..vertices)
        .map(|v| {
            let m = main_anchor(b, v);
            let (i, j) = cell(b.bary[2 * m], b.bary[2 * m + 1]);
            field.h[(b.cage_tri[m] as usize * CELLS + i) * CELLS + j] != f32::NEG_INFINITY
        })
        .collect()
}

/// relaxation: `passes` of each value becoming the mean of its neighbours' where that is more, never less than `need`
pub fn spread(need: &[f32], adj: &Adjacency, passes: u32) -> Vec<f32> {
    let mut f = need.to_vec();
    if f.iter().all(|&x| x == 0.0) {
        return f;
    }
    let mut next = vec![0.0f32; f.len()];
    for _ in 0..passes {
        for (x, nx) in next.iter_mut().enumerate() {
            let nb = adj.neighbours(x);
            let m = if nb.is_empty() { 0.0 } else { nb.iter().map(|&y| f[y as usize]).sum::<f32>() / nb.len() as f32 };
            *nx = need[x].max(m);
        }
        std::mem::swap(&mut f, &mut next);
    }
    f
}

/// how far to raise each body-cage vertex (E2): each garment vertex's need on its main anchor triangle's corners (the
/// most of them), relaxed over the cage `passes` times
pub fn cage_lift(b: &Binding, topo: &CageTopo, cage_vertices: usize, need: &[f32], passes: u32) -> Vec<f32> {
    let mut at = vec![0.0f32; cage_vertices];
    for (v, &x) in need.iter().enumerate() {
        if x > 0.0 {
            for &c in &topo.tris[b.cage_tri[main_anchor(b, v)] as usize] {
                at[c as usize] = at[c as usize].max(x);
            }
        }
    }
    spread(&at, &topo.adj, passes)
}

/// one garment worn (E2's seams): its drawn triangles, each one's regions (a bit a region of its corners) and all of
/// them, and its BVH, made when a line first meets its regions
#[derive(Default)]
pub struct Part {
    pub pos: Vec<f32>,
    pub tris: Vec<[u32; 3]>,
    pub regions: Vec<u32>,
    pub any: u32,
    pub bvh: std::cell::OnceCell<Bvh>,
    /// its drawn vertices (each once, a corner of a drawn triangle) and each one's region, and their lines out of the
    /// skin (one a drawn vertex), each made when a garment over it first asks for its region (clear_below: a line is a
    /// closest point on the skin, and a garment over this one asks only for the regions it covers: a tank over
    /// trousers, none of the legs')
    pub verts: Vec<u32>,
    pub vregion: Vec<u8>,
    pub lines: std::cell::RefCell<Vec<LineSlot>>,
}

/// a drawn vertex's line as far as it is known: not asked for yet, none (its skin past LINE_REACH), or made
#[derive(Clone, Copy, Debug, Default)]
pub enum LineSlot {
    #[default]
    Unasked,
    None,
    Made(Line),
}

/// a lower garment's vertex on its line out of the skin (clear_below): the skin point, the skin's normal there, the
/// vertex's height along it, and its region
#[derive(Clone, Copy, Debug)]
pub struct Line {
    pub q: V3,
    pub n: V3,
    pub h: f32,
    pub region: u8,
}

impl Part {
    /// the lines out of the skin of its own region (`line_from`; none past LINE_REACH) of the drawn vertices in the
    /// regions `want` names (a bit a region), added to `out`; each made the first time it is asked for
    pub fn lines_in(&self, skin: &Surface, want: u32, out: &mut Vec<Line>) {
        let mut slots = self.lines.borrow_mut();
        if slots.len() != self.verts.len() {
            slots.resize(self.verts.len(), LineSlot::Unasked);
        }
        let mut start = u32::MAX;
        for ((&v, &r), slot) in self.verts.iter().zip(&self.vregion).zip(slots.iter_mut()) {
            if want >> r & 1 == 0 {
                continue;
            }
            if let LineSlot::Unasked = slot {
                *slot = match line_from(skin, get(&self.pos, v as usize), r, &mut start, true) {
                    Some((q, n, h)) => LineSlot::Made(Line { q, n, h, region: r }),
                    None => LineSlot::None,
                };
            }
            if let LineSlot::Made(l) = slot {
                out.push(*l);
            }
        }
    }
}

/// What is worn so far, garment by garment
#[derive(Default)]
pub struct Below {
    pub parts: Vec<Part>,
}

impl Below {
    /// a garment put on: its positions, its triangles but those `hidden` hides (packed; empty, none), its regions
    pub fn add(&mut self, pos: &[f32], tris: &[[u32; 3]], region: &[u8], hidden: &[u32]) {
        let mut p = Part { pos: pos.to_vec(), ..Default::default() };
        let mut drawn = vec![false; region.len()];
        for (t, tr) in tris.iter().enumerate() {
            if hidden.get(t / 32).is_some_and(|w| w >> (t % 32) & 1 == 1) {
                continue;
            }
            p.tris.push(*tr);
            let m = tr.iter().fold(0u32, |m, &v| m | 1 << region[v as usize]);
            p.regions.push(m);
            p.any |= m;
            for &v in tr {
                drawn[v as usize] = true;
            }
        }
        for (v, _) in drawn.iter().enumerate().filter(|(_, &d)| d) {
            p.verts.push(v as u32);
            p.vregion.push(region[v]);
        }
        self.parts.push(p);
    }

    pub fn clear(&mut self) {
        self.parts.clear();
    }

    /// the outermost crossing of the line (q, n) within `h + REACH` by a worn triangle of region `region`
    pub fn outermost(&self, q: V3, n: V3, h: f32, region: u8) -> Option<f32> {
        self.parts
            .iter()
            .filter(|p| p.any >> region & 1 == 1)
            .filter_map(|p| outermost(p.bvh.get_or_init(|| Bvh::new(&p.pos, &p.tris)), &p.regions, q, n, h, region))
            .reduce(f32::max)
    }
}

/// the garment vertices by a region seam: their main anchor's cage triangle has a corner whose triangles are of two
/// regions or more (the armpit, the shoulder, the crotch, the neck), or is of another region than the vertex's
/// (`region`, the binding's): a sleeve's underside bound to the torso's cage, which the field reads against the torso
/// cloth under it, not the sleeve (a child's arms brought down for the street rest put a jacket's 49 mm into the jumper's)
pub fn seam(b: &Binding, topo: &CageTopo, region: &[u8]) -> Vec<bool> {
    let cv = topo.adj.vertices();
    let mut first = vec![u8::MAX; cv];
    let mut border = vec![false; cv];
    for (t, tr) in topo.tris.iter().enumerate() {
        for &x in tr {
            let x = x as usize;
            if first[x] == u8::MAX {
                first[x] = topo.region[t];
            } else if first[x] != topo.region[t] {
                border[x] = true;
            }
        }
    }
    (0..region.len())
        .map(|v| {
            let t = b.cage_tri[main_anchor(b, v)] as usize;
            topo.region[t] != region[v] || topo.tris[t].iter().any(|&x| border[x as usize])
        })
        .collect()
}

/// the push-out by the skin's lines (E2's seams, where the field's planes don't meet): rounds of each vertex `only`
/// marks still within `gap` of what is below (by the measure's line, clearance) moved out along that line, the moves
/// relaxed over the garment; after the first round only what moved is measured again. The vertices `skip` marks stay;
/// a hang (`hanging`'s weight) is measured and moved the less the more it hangs: its region's skin isn't under it (an
/// untucked hem over the thighs measured from the belly was drawn 5 cm in to the trousers' fly)
#[allow(clippy::too_many_arguments)]
pub fn push_out_lines(skin: &Surface, below: &Below, pos: &mut [f32], region: &[u8], adj: &Adjacency, gap: f32, skip: &[bool], only: &[bool], near: &mut [u32], hang: &[f32]) -> PushStats {
    push_out_lines_by(skin, below, pos, region, adj, gap, skip, only, near, hang, PUSH_PASSES)
}

/// push_out_lines with its moves relaxed over the garment `passes` times (0: each vertex by its own need alone: the
/// stack's fit at every vertex but the seams' after them, clear_below's companion)
#[allow(clippy::too_many_arguments)]
pub fn push_out_lines_by(skin: &Surface, below: &Below, pos: &mut [f32], region: &[u8], adj: &Adjacency, gap: f32, skip: &[bool], only: &[bool], near: &mut [u32], hang: &[f32], passes: u32) -> PushStats {
    let mut st = PushStats::default();
    if below.parts.is_empty() {
        return st;
    }
    let n = pos.len() / 3;
    let (mut moved, mut now) = (vec![false; n], only.to_vec());
    // the regions anything worn has: a vertex of none (a hand, the neck) has nothing to be pushed off
    let any = below.parts.iter().fold(0u32, |m, p| m | p.any);
    for _ in 0..PUSH_ROUNDS {
        let (mut need, mut dir) = (vec![0.0f32; n], vec![None; n]);
        for v in 0..n {
            let keep = 1.0 - hang.get(v).copied().unwrap_or(0.0);
            if !now[v] || skip.get(v) == Some(&true) || any >> region[v] & 1 == 0 || keep <= 0.0 {
                continue;
            }
            let Some((q, nr, h)) = line_from(skin, get(pos, v), region[v], &mut near[v], true) else { continue };
            dir[v] = Some(nr);
            if let Some(t) = below.outermost(q, nr, h, region[v]) {
                need[v] = (t + gap - h).max(0.0) * keep;
            }
        }
        if need.iter().all(|&x| x == 0.0) {
            break;
        }
        let f = spread(&need, adj, passes);
        for v in 0..n {
            now[v] = need[v] > 0.0;
        }
        for v in 0..n {
            let keep = 1.0 - hang.get(v).copied().unwrap_or(0.0);
            if f[v] <= 0.0 || skip.get(v) == Some(&true) || keep <= 0.0 {
                continue;
            }
            // a neighbour the relaxation reached moves along its own line
            let d = match dir[v] {
                Some(d) => d,
                None => match line_from(skin, get(pos, v), region[v], &mut near[v], true) {
                    Some((_, nr, _)) => nr,
                    None => continue,
                },
            };
            let p = get(pos, v);
            set(pos, v, mad(p, d, f[v] * keep));
            moved[v] = true;
            st.most = st.most.max(f[v] * keep);
        }
    }
    st.pushed = moved.iter().filter(|&&m| m).count() as u32;
    st
}

/// what a push-out did: the vertices it moved and the most it moved one (m)
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct PushStats {
    pub pushed: u32,
    pub most: f32,
}

/// how far apart two crossings of one line may be and still be one cloth (m): a garment's outside and its lining (2
/// to 3 mm at the close and near levels) and a pocket or a placket sewn over them
pub const CLOTH_GAP: f32 = 0.008;
/// how far past a crossing the rest of its cloth is looked for (m): its shells and what is sewn on them
pub const CLOTH_REACH: f32 = 0.03;

/// The clearance from below (Adam at scale, item 8b, 14 Dec 2026): rounds of each drawn vertex of what is worn under
/// the garment, on its own line out of the skin (its region's, `Part::lines_in`), met by the garment's triangles inside
/// it: there the garment is under the cloth it goes over. The field and the push-outs measure from the garment's own
/// vertices, so they miss two cases the coarse levels are made of: a lower vertex standing out through the middle of
/// one of its triangles (corners each clear, its face a chord inside the skirt's waistband: woman 714's hoodie, 5 mm
/// at near, 12 at middle), and its vertices inside a lower triangle whose own vertices are too few to fill the field's
/// cells (her hoodie's back, 17 mm into a skirt of 184 vertices). The first crossing found is moved out to `gap` past
/// the lower vertex, and the crossings beyond it that are its own cloth (within CLOTH_GAP of each other: its lining,
/// its outside, a pocket over them) with it, by the same, so the shells keep their thickness: each crossing's
/// triangle moves its corners along the line by their share of it (the least move that carries the crossing so far),
/// a corner by the most it is asked (not relaxed over the garment: see below). A crossing counts
/// on a triangle of the lower vertex's region only (`region_masks` of `region`): at a seam the line meets the body's
/// other part's cloth (a sleeve by the torso), not the cloth over it. The triangles `hidden` hides (a tucked top's,
/// packed) and the vertices `skip` marks stay. Every line is measured again each round (a move can carry a triangle
/// into a line that met nothing). The lines are made once a lower garment, shared by every garment over it
#[allow(clippy::too_many_arguments)]
pub fn clear_below(skin: &Surface, below: &Below, pos: &mut [f32], tris: &[[u32; 3]], hidden: &[u32], region: &[u8], gap: f32, skip: &[bool]) -> PushStats {
    let mut st = PushStats::default();
    if below.parts.is_empty() || tris.is_empty() {
        return st;
    }
    let n = pos.len() / 3;
    let masks = region_masks(tris, region);
    let shown = |t: u32| hidden.get(t as usize / 32).is_none_or(|w| w >> (t % 32) & 1 == 0);
    // (only the lines of the regions the garment's drawn triangles cover: a line of another meets none of them)
    let covers = masks.iter().enumerate().filter(|&(t, _)| shown(t as u32)).fold(0u32, |m, (_, &x)| m | x);
    let mut lines = Vec::new();
    for p in &below.parts {
        p.lines_in(skin, covers, &mut lines);
    }
    if lines.is_empty() {
        return st;
    }
    let mut bvh = Bvh::new(pos, tris);
    let (mut need, mut dir, mut moved) = (vec![0.0f32; n], vec![[0.0f32; 3]; n], vec![false; n]);
    let mut hits = Vec::new();
    for round in 0..PUSH_ROUNDS {
        if round > 0 {
            bvh.refit(pos);
        }
        need.fill(0.0);
        dir.fill([0.0; 3]);
        let mut met = false;
        for ln in &lines {
            let reach = ln.h + gap;
            if reach <= 0.0 {
                continue;
            }
            bvh.ray_all(ln.q, ln.n, reach + CLOTH_REACH, &mut hits);
            let ok = |x: &&crate::wardrobe::geom::bvh::Hit| shown(x.tri) && masks[x.tri as usize] >> ln.region & 1 == 1;
            let mut cloth = hits.iter().filter(ok);
            let Some(first) = cloth.next() else { continue };
            if first.t >= reach {
                continue;
            }
            met = true;
            let d = reach - first.t;
            let mut last = first.t;
            for x in std::iter::once(first).chain(cloth) {
                if x.t - last > CLOTH_GAP {
                    break;
                }
                last = x.t;
                let tr = tris[x.tri as usize];
                let w2: f32 = tr.iter().zip(&x.bary).filter(|(&v, _)| skip.get(v as usize) != Some(&true)).map(|(_, &w)| w * w).sum();
                if w2 <= 1e-6 {
                    continue;
                }
                for (&v, &w) in tr.iter().zip(&x.bary) {
                    let v = v as usize;
                    if skip.get(v) == Some(&true) || w <= 0.0 {
                        continue;
                    }
                    let m = d * w / w2;
                    need[v] = need[v].max(m);
                    dir[v] = mad(dir[v], ln.n, m);
                }
            }
        }
        if !met {
            break;
        }
        // (each corner by its own most, not relaxed over the garment: on a coarse level, the push-outs' three passes
        // carried a 20 mm need across whole panels, 717's hoodie hem 44 mm past what cleared her skirt)
        for v in 0..n {
            if need[v] <= 0.0 || skip.get(v) == Some(&true) || len2(dir[v]) == 0.0 {
                continue;
            }
            set(pos, v, mad(get(pos, v), normalize(dir[v]), need[v]));
            moved[v] = true;
            st.most = st.most.max(need[v]);
        }
    }
    st.pushed = moved.iter().filter(|&&m| m).count() as u32;
    st
}

/// the push-out (E2): rounds of each vertex still within `gap` of what `field` holds moved out along its main anchor's
/// plane normal, the moves relaxed over the garment (`adj`) so the cloth moves together; after the first round only
/// what moved is measured again. The vertices `skip` marks stay
#[allow(clippy::too_many_arguments)]
pub fn push_out(field: &Field, b: &Binding, topo: &CageTopo, at: &CageAt, pos: &mut [f32], adj: &Adjacency, gap: f32, skip: &[bool], hang: &[f32]) -> PushStats {
    let mut st = PushStats::default();
    let n = pos.len() / 3;
    let (mut moved, mut now) = (vec![false; n], vec![false; n]);
    for round in 0..PUSH_ROUNDS {
        let need = needs(field, b, topo, at, pos, gap, skip, (round > 0).then_some(&now[..]), hang);
        if need.iter().all(|&x| x == 0.0) {
            break;
        }
        let f = spread(&need, adj, PUSH_PASSES);
        now.fill(false);
        for (v, &d) in f.iter().enumerate() {
            if d > 0.0 && skip.get(v) != Some(&true) {
                let t = b.cage_tri[main_anchor(b, v)] as usize;
                let p = get(pos, v);
                set(pos, v, mad(p, at.frames[t].n, d));
                moved[v] = true;
                now[v] = true;
                st.most = st.most.max(d);
            }
        }
    }
    st.pushed = moved.iter().filter(|&&m| m).count() as u32;
    st
}

/// each cage vertex's normal: its triangles' cross products summed (area-weighted), made unit
pub fn cage_normals(pos: &[f32], tris: &[[u32; 3]]) -> Vec<V3> {
    let mut n = vec![[0.0f32; 3]; pos.len() / 3];
    for t in tris {
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        let f = cross(sub(b, a), sub(c, a));
        for &x in t {
            n[x as usize] = add(n[x as usize], f);
        }
    }
    n.iter().map(|&x| normalize(x)).collect()
}

/// `at` raised by `by` (per cage vertex) along its vertex normals, its frames and areas made again
pub fn raise(at: &mut CageAt, topo: &CageTopo, by: &[f32]) {
    let nrm = cage_normals(&at.pos, &topo.tris);
    for (x, &d) in by.iter().enumerate() {
        if d != 0.0 {
            let p = get(&at.pos, x);
            set(&mut at.pos, x, mad(p, nrm[x], d));
        }
    }
    at.refresh(topo);
}

/// §8's inner and outer cages of a fitted garment (cage-topology order, HGLD's innerCage and outerCage): the body cage
/// raised along its vertex normals by the lowest height, and by the highest plus ε, where the garment covers
pub fn cages(at: &CageAt, topo: &CageTopo, h: &Heights, eps: f32) -> (Vec<f32>, Vec<f32>) {
    let nrm = cage_normals(&at.pos, &topo.tris);
    let (mut inner, mut outer) = (at.pos.clone(), at.pos.clone());
    for (x, n) in nrm.iter().enumerate() {
        if h.covered[x] {
            let p = get(&at.pos, x);
            set(&mut inner, x, mad(p, *n, h.inner[x]));
            set(&mut outer, x, mad(p, *n, h.outer[x] + eps));
        }
    }
    (inner, outer)
}

/// E3: a tucked top's triangles inside the bottom (packed, a bit a triangle): each corner's closest skin of its own
/// region on a triangle the bottom's body hide mask hides (`bottom`, its covered base vertices packed: Phase F's, made
/// at import with its margin from the waist). The strip under the waistband that the margin leaves stays drawn, so the
/// opening never shows the body's hidden skin; below it the top is hidden. `pos` the top on `skin`'s body (at import,
/// both on the band's reference, so the mask serves every body)
pub fn tucked(pos: &[f32], tris: &[[u32; 3]], region: &[u8], skin: &Surface, body_tris: &[[u32; 3]], bottom: &[u32]) -> Vec<u32> {
    let bit = |v: u32| bottom.get(v as usize / 32).is_some_and(|w| w >> (v % 32) & 1 == 1);
    let inside: Vec<bool> = (0..pos.len() / 3)
        .map(|v| skin.closest(get(pos, v), 0.3, 1 << region[v]).is_some_and(|q| body_tris[q.tri as usize].iter().all(|&x| bit(x))))
        .collect();
    let mut w = vec![0u32; tris.len().div_ceil(32)];
    for (t, tr) in tris.iter().enumerate() {
        if tr.iter().all(|&v| inside[v as usize]) {
            w[t / 32] |= 1 << (t % 32);
        }
    }
    w
}

/// the vertices whose every triangle `hidden` (packed) hides: what a tucked top leaves off the stack
pub fn hidden_vertices(tris: &[[u32; 3]], hidden: &[u32], vertices: usize) -> Vec<bool> {
    if hidden.is_empty() {
        return Vec::new();
    }
    let (mut any, mut shown) = (vec![false; vertices], vec![false; vertices]);
    for (t, tr) in tris.iter().enumerate() {
        let h = hidden.get(t / 32).is_some_and(|w| w >> (t % 32) & 1 == 1);
        for &v in tr {
            any[v as usize] = true;
            shown[v as usize] |= !h;
        }
    }
    (0..vertices).map(|v| any[v] && !shown[v]).collect()
}

/// a vertex's line out of the skin: its closest skin point of its own region, the skin's normal there, and its height
/// along it (None with no skin of its region within LINE_REACH): the measure's (E4) and the seams' push-out
#[inline]
pub fn line(skin: &Surface, p: V3, region: u8) -> Option<(V3, V3, f32)> {
    let q = skin.closest(p, LINE_REACH, 1 << region)?;
    let n = normalize(skin.sdf.pseudo_normal(&q));
    Some((q.point, n, dot(sub(p, q.point), n)))
}

/// `line` by Phase C's walk from the triangle `start` last found (surface::Surface::track), when `check` checked by a
/// BVH query no wider than the walk's distance (the closest point is never farther), so as exact as `line` at a
/// fraction of its cost; `start` updated (u32::MAX: none yet, a full query)
#[inline]
pub fn line_from(skin: &Surface, p: V3, region: u8, start: &mut u32, check: bool) -> Option<(V3, V3, f32)> {
    let mask = 1 << region;
    let q = if *start == u32::MAX {
        skin.closest(p, LINE_REACH, mask)?
    } else {
        let (d, q) = skin.track(p, *start, mask);
        match check.then(|| skin.signed(p, d.abs() * (1.0 - 1e-6), mask)).flatten() {
            Some(r) if r.1.d2 < q.d2 => r.1,
            _ => q,
        }
    };
    if q.d2 > LINE_REACH * LINE_REACH {
        return None;
    }
    *start = q.tri;
    let n = normalize(skin.sdf.pseudo_normal(&q));
    Some((q.point, n, dot(sub(p, q.point), n)))
}

/// the outermost crossing of the line (q, n) within `h + REACH` by a lower triangle of region `region`: its t
#[inline]
pub fn outermost(below: &Bvh, regions: &[u32], q: V3, n: V3, h: f32, region: u8) -> Option<f32> {
    let l = h + REACH;
    if l <= 0.0 {
        return None;
    }
    // the first crossing coming in from the line's far end: the outermost, with no list of every crossing to sort
    below.ray(mad(q, n, l), scale(n, -1.0), l, |t, _| regions[t as usize] >> region & 1 == 1).map(|x| l - x.t)
}

/// E4's measure: each upper vertex's clearance over the lower garment (its height over its closest skin point of its
/// own region, less the outermost crossing of that normal within the upper's height + REACH by a lower triangle with a
/// corner of its region, `below_regions` a mask a triangle), NaN where nothing below crosses the line (or the vertex
/// has no skin of its region within reach)
pub fn clearance(skin: &Surface, below: &Bvh, below_regions: &[u32], above: &[f32], region: &[u8]) -> Vec<f32> {
    (0..above.len() / 3)
        .map(|v| {
            let Some((q, n, h)) = line(skin, get(above, v), region[v]) else { return f32::NAN };
            outermost(below, below_regions, q, n, h, region[v]).map_or(f32::NAN, |t| h - t)
        })
        .collect()
}

/// each triangle's regions (a bit a region of its corners), clearance's `below_regions`
pub fn region_masks(tris: &[[u32; 3]], region: &[u8]) -> Vec<u32> {
    tris.iter().map(|t| t.iter().fold(0u32, |m, &v| m | 1 << region[v as usize])).collect()
}

/// the body cage of `cage` on a body, with no inflation (the heights' reference)
pub fn body_cage(cage: &Cage, topo: &CageTopo, body: &[f32]) -> CageAt {
    let mut at = CageAt::default();
    at.compute(cage, topo, body, 0.0);
    at
}

#[cfg(test)]
mod tests;
