//! A hang's folds untangled after the skinning, at the levels posed on the CPU (the editor's and the close level's).
//! Kobina, 14 Dec 2026, of a red polka mini skirt and a green maxi dress at L1: "my biggest gripe is with the clothes
//! tearing it's so consistent".
//!
//! Why they fold: the hang's rule (hang.rs, ADR-0032) puts the cloth under the hips on the pelvis and the two thighs,
//! the lap's all on the thighs a third of the way to the knee. Skinned linearly, the thighs turn that cloth about the
//! hip joints, and each stride lifts the cloth under the crotch line above the cloth over it (the polka skirt's front
//! middle, walking: rest 0.70 m posed at 0.74, over rest 0.744 posed at 0.737); bent knees and crouching lift it more.
//! The band between folds through itself, and its back faces show as shards and holes. The own correctives (from the
//! pack) add their own steps (hold.rs limits them; the maxi's hem shards at the back of the shins are theirs).
//!
//! What is done: a triangle is **turned** when its posed normal points away from its rest normal turned by its own
//! corners' skinning (each corner's blended 3 x 3, the weights' rotations without their translations): a fold made by
//! the weights' change across the triangle or by the correctives, not a bend its bones make (a lap lying along raised
//! thighs is not turned). The turned triangles' corners and RINGS rings round them make a region; in it the cloth's
//! displacement off its rest carried by the root bone (the pelvis: the skirt's own frame) is filled in from the
//! region's edge (SWEEPS Gauss-Seidel sweeps of each vertex to its neighbours' mean), so the patch takes its rest shape
//! carried between the moves at its edge, and the fold is spread out instead of crossed. Then the triangles at the
//! region are looked at again; any still turned add their corners and RINGS rings, and the whole region one ring more,
//! ROUNDS rounds at most. Every triangle of a hang is looked at but slivers (a hem's edge band, under SLIVER high): a
//! deep bend folds its waist too (cower: the maxi's at the hip line).
//!
//! The hold off the legs goes first (hold.rs), so its pushes are untangled with the skinning's, and each vertex the fill
//! moves is kept off its legs' skin as the hold keeps it (a projected Gauss-Seidel: hold::planes, hold::keep), so the
//! patch lies over a raised thigh and not through it (filled freely, it laid the lap through the thighs: skin through
//! the cloth at L1 went from 2941 points to 9452, 147 people).
//!
//! Cost: once a repose, the triangles' rest normals and each vertex's triangles; a pose, each vertex's blended rotation
//! (its influences' 3 x 3s), each triangle's normal against its corners' three summed and applied to its rest normal,
//! and the sweeps over the region only where something is turned (each vertex there kept off its legs' planes, taken
//! from the posed body once a pose). The scratch is kept: nothing is allocated a pose once the first has sized it.

use super::hold::{self, Hold};
use super::Weights;
use crate::wardrobe::geom::laplacian::Adjacency;
use crate::wardrobe::geom::vec::*;

/// rings round the turned triangles' corners taken into the region
pub const RINGS: usize = 2;
/// rounds of filling and looking again, the region a ring wider each round
pub const ROUNDS: usize = 3;
/// Gauss-Seidel sweeps a round
pub const SWEEPS: usize = 20;
/// rings round the whole region added each round after the first
pub const GROW: usize = 1;
/// a triangle lower than this (m, its least height at rest) is a sliver: a hem's edge band, 2 to 3 mm high, turns over
/// at a breath and cannot be seen doing it; it is not looked at (it is still moved with the region round it)
pub const SLIVER: f32 = 0.004;

/// RINGS, ROUNDS, SWEEPS and GROW as the tools' trials set them (wardrobe_set_untangle_shape)
static SHAPE: std::sync::Mutex<[usize; 4]> = std::sync::Mutex::new([RINGS, ROUNDS, SWEEPS, GROW]);
pub fn set_shape(rings: usize, rounds: usize, sweeps: usize, grow: usize) {
    if let Ok(mut s) = SHAPE.lock() {
        *s = [rings, rounds, sweeps, grow];
    }
}
fn shape() -> [usize; 4] {
    SHAPE.lock().map_or([RINGS, ROUNDS, SWEEPS, GROW], |s| *s)
}

#[derive(Clone, Debug, Default)]
pub struct Untangle {
    /// the cloth's triangles
    tri: Vec<[u32; 3]>,
    /// each one's rest normal (unnormalised), the street rest's
    nrest: Vec<[f32; 3]>,
    /// each cloth vertex's hang triangles (CSR: `at[at_start[v]..at_start[v + 1]]`)
    at_start: Vec<u32>,
    at: Vec<u32>,
    // the scratch, kept between poses
    mark: Vec<u8>,
    have: Vec<u8>,
    seen: Vec<u8>,
    region: Vec<u32>,
    front: Vec<u32>,
    next: Vec<u32>,
    turned: Vec<u32>,
    d: Vec<f32>,
    /// each region vertex's rest as the root carries it (3 a cloth vertex), and its planes off the legs (by its place in
    /// the region: hold::planes, the body as posed) and how many
    base: Vec<f32>,
    planes: Vec<[(V3, V3, f32); 2]>,
    nplanes: Vec<u8>,
    /// each cloth vertex's blended rotation this pose (rotations)
    rot: Vec<f32>,
}

impl Untangle {
    pub fn is_empty(&self) -> bool {
        self.tri.is_empty()
    }
    pub fn len(&self) -> usize {
        self.tri.len()
    }
}

/// the untangle of a hang on its street rest `street` (3 a cloth vertex) and its cloth triangles `tris`
pub fn build(street: &[f32], tris: &[[u32; 3]]) -> Untangle {
    let n = street.len() / 3;
    let mut u = Untangle::default();
    for t in tris {
        if t.iter().all(|&v| (v as usize) < n) {
            let (a, b, c) = (get(street, t[0] as usize), get(street, t[1] as usize), get(street, t[2] as usize));
            let nr = cross(sub(b, a), sub(c, a));
            // (its least height: twice its area over its longest edge)
            let long = len2(sub(b, a)).max(len2(sub(c, b))).max(len2(sub(a, c))).sqrt();
            if len2(nr).sqrt() < SLIVER * long {
                continue;
            }
            u.tri.push(*t);
            u.nrest.push(nr);
        }
    }
    let mut count = vec![0u32; n + 1];
    for t in &u.tri {
        for &v in t {
            count[v as usize + 1] += 1;
        }
    }
    for v in 0..n {
        count[v + 1] += count[v];
    }
    let mut fill = count.clone();
    u.at = vec![0; count[n] as usize];
    for (i, t) in u.tri.iter().enumerate() {
        for &v in t {
            u.at[fill[v as usize] as usize] = i as u32;
            fill[v as usize] += 1;
        }
    }
    u.at_start = count;
    u
}

/// each cloth vertex's blended rotation into `rot` (9 a vertex, row-major): its influences' rotations (`mats`' 3 x 3s)
/// weighted. Once a pose: a triangle's own turn is then its three corners' sum applied to its rest normal
fn rotations(w: &Weights, mats: &[f32], n: usize, rot: &mut Vec<f32>) {
    rot.clear();
    rot.resize(9 * n, 0.0);
    for v in 0..n {
        let m = &mut rot[9 * v..9 * v + 9];
        for i in v * w.k..v * w.k + w.k {
            let wt = w.w[i];
            let o = 12 * w.bone[i] as usize;
            if wt == 0.0 || o + 12 > mats.len() {
                continue;
            }
            let r = &mats[o..o + 12];
            for row in 0..3 {
                for col in 0..3 {
                    m[3 * row + col] += wt * r[4 * row + col];
                }
            }
        }
    }
}

#[inline]
fn is_turned(u: &Untangle, i: usize, pos: &[f32]) -> bool {
    let t = u.tri[i];
    let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
    let np = cross(sub(b, a), sub(c, a));
    let (ra, rb, rc) = (9 * t[0] as usize, 9 * t[1] as usize, 9 * t[2] as usize);
    let nr = u.nrest[i];
    let mut e = [0.0f32; 3];
    for row in 0..3 {
        for col in 0..3 {
            let k = 3 * row + col;
            e[row] += (u.rot[ra + k] + u.rot[rb + k] + u.rot[rc + k]) * nr[col];
        }
    }
    dot(np, e) < 0.0
}

/// the rest at `v` carried by the root's 3 x 4 `r`
#[inline]
fn carried(r: &[f32], street: &[f32], v: usize) -> V3 {
    let x = get(street, v);
    [
        r[0] * x[0] + r[1] * x[1] + r[2] * x[2] + r[3],
        r[4] * x[0] + r[5] * x[1] + r[6] * x[2] + r[7],
        r[8] * x[0] + r[9] * x[1] + r[10] * x[2] + r[11],
    ]
}

/// the folds of the posed cloth `pos` (3 a cloth vertex) untangled: `w` the weights it was skinned with, `mats` the
/// bones' 3 x 4s (12 a bone, rest to pose), `root` the root bone's index in them, `street` the rest it was skinned
/// from, `adj` the cloth's edges, `keep` the hang's hold and the body as posed (base vertices first) when the hold is
/// on: each vertex filled is kept off its legs' skin as the hold keeps it (a projected Gauss-Seidel: the patch lies
/// over a raised thigh, not through it). Returns the triangles turned before, and after
pub fn apply(
    u: &mut Untangle,
    w: &Weights,
    mats: &[f32],
    root: usize,
    street: &[f32],
    adj: &Adjacency,
    keep: Option<(&Hold, &[f32])>,
    pos: &mut [f32],
) -> (u32, u32) {
    let n = pos.len() / 3;
    if u.tri.is_empty() || street.len() != pos.len() || u.at_start.len() != n + 1 || w.vertices() < n
        || 12 * root + 12 > mats.len()
    {
        return (0, 0);
    }
    rotations(w, mats, n, &mut u.rot);
    u.turned.clear();
    for i in 0..u.tri.len() {
        if is_turned(u, i, pos) {
            u.turned.push(i as u32);
        }
    }
    let before = u.turned.len() as u32;
    if before == 0 {
        return (0, 0);
    }
    if u.mark.len() != n {
        u.mark = vec![0; n];
        u.have = vec![0; n];
        u.d = vec![0.0; 3 * n];
        u.base = vec![0.0; 3 * n];
    }
    if u.seen.len() != u.tri.len() {
        u.seen = vec![0; u.tri.len()];
    }
    let r = &mats[12 * root..12 * root + 12];
    let [rings, most, sweeps, grow] = shape();
    u.region.clear();
    u.planes.clear();
    u.nplanes.clear();
    let mut rounds = 0;
    while !u.turned.is_empty() && rounds < most {
        // the turned triangles' corners, then the rings round them
        u.front.clear();
        for k in 0..u.turned.len() {
            let t = u.tri[u.turned[k] as usize];
            for &v in &t {
                if u.mark[v as usize] == 0 {
                    u.mark[v as usize] = 1;
                    u.front.push(v);
                    u.region.push(v);
                }
            }
        }
        // (after the first round, one ring round the whole region too: a fold still turned inside it needs a wider one)
        for _ in 0..if rounds > 0 { grow } else { 0 } {
            u.next.clear();
            for k in 0..u.region.len() {
                let v = u.region[k] as usize;
                if v >= adj.vertices() {
                    continue;
                }
                for &x in adj.neighbours(v) {
                    if (x as usize) < n && u.mark[x as usize] == 0 {
                        u.mark[x as usize] = 1;
                        u.next.push(x);
                    }
                }
            }
            u.region.extend_from_slice(&u.next);
        }
        for _ in 0..rings {
            u.next.clear();
            for k in 0..u.front.len() {
                let v = u.front[k] as usize;
                if v >= adj.vertices() {
                    continue;
                }
                for &x in adj.neighbours(v) {
                    if (x as usize) < n && u.mark[x as usize] == 0 {
                        u.mark[x as usize] = 1;
                        u.next.push(x);
                        u.region.push(x);
                    }
                }
            }
            std::mem::swap(&mut u.front, &mut u.next);
        }
        // each vertex at the region and round it: its displacement off its rest as the root carries it
        for k in 0..u.region.len() {
            let v = u.region[k] as usize;
            let around = if v < adj.vertices() { adj.neighbours(v) } else { &[] };
            for &x in std::iter::once(&(v as u32)).chain(around.iter()) {
                let x = x as usize;
                if x < n && u.have[x] == 0 {
                    u.have[x] = 1;
                    let b = carried(r, street, x);
                    for c in 0..3 {
                        u.base[3 * x + c] = b[c];
                        u.d[3 * x + c] = pos[3 * x + c] - b[c];
                    }
                }
            }
        }
        // the new region vertices' planes off the legs
        for k in u.nplanes.len()..u.region.len() {
            let mut pl = [([0.0; 3], [0.0; 3], 0.0); 2];
            let c = match keep {
                Some((h, body)) => hold::planes(h, body, u.region[k] as usize, &mut pl),
                None => 0,
            };
            u.planes.push(pl);
            u.nplanes.push(c as u8);
        }
        // filled from the edge, each vertex kept off its legs
        for _ in 0..sweeps {
            for k in 0..u.region.len() {
                let v = u.region[k] as usize;
                if v >= adj.vertices() {
                    continue;
                }
                let nb = adj.neighbours(v);
                if nb.is_empty() {
                    continue;
                }
                let mut s = [0.0f32; 3];
                for &x in nb {
                    let x = 3 * x as usize;
                    s[0] += u.d[x];
                    s[1] += u.d[x + 1];
                    s[2] += u.d[x + 2];
                }
                let f = 1.0 / nb.len() as f32;
                let mut dv = scale(s, f);
                if u.nplanes[k] > 0 {
                    let b = get(&u.base, v);
                    dv = sub(hold::keep(&u.planes[k], u.nplanes[k] as usize, add(b, dv)), b);
                }
                u.d[3 * v..3 * v + 3].copy_from_slice(&dv);
            }
        }
        for k in 0..u.region.len() {
            let v = u.region[k] as usize;
            for c in 0..3 {
                pos[3 * v + c] = u.base[3 * v + c] + u.d[3 * v + c];
            }
        }
        // the triangles at the region looked at again
        u.turned.clear();
        for k in 0..u.region.len() {
            let v = u.region[k] as usize;
            for j in u.at_start[v] as usize..u.at_start[v + 1] as usize {
                let i = u.at[j] as usize;
                if u.seen[i] == 0 {
                    u.seen[i] = 1;
                    if is_turned(u, i, pos) {
                        u.turned.push(i as u32);
                    }
                }
            }
        }
        for k in 0..u.region.len() {
            let v = u.region[k] as usize;
            for j in u.at_start[v] as usize..u.at_start[v + 1] as usize {
                u.seen[u.at[j] as usize] = 0;
            }
        }
        rounds += 1;
    }
    let after = u.turned.len() as u32;
    // the scratch left clean for the next pose
    for k in 0..u.region.len() {
        let v = u.region[k] as usize;
        u.mark[v] = 0;
        let around = if v < adj.vertices() { adj.neighbours(v) } else { &[] };
        for &x in std::iter::once(&(v as u32)).chain(around.iter()) {
            u.have[x as usize] = 0;
        }
    }
    (before, after)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: [f32; 12] = [1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0];

    /// a strip of cloth (2 x m vertices, in the x-y plane, facing +z) skinned to one bone
    fn strip(m: usize) -> (Vec<f32>, Vec<[u32; 3]>) {
        let mut p = Vec::new();
        for j in 0..m {
            for i in 0..2 {
                p.extend_from_slice(&[i as f32 * 0.02, -(j as f32) * 0.02, 0.0]);
            }
        }
        let mut t = Vec::new();
        for j in 0..m - 1 {
            let (a, b, c, d) = (2 * j as u32, 2 * j as u32 + 1, 2 * j as u32 + 2, 2 * j as u32 + 3);
            t.push([a, c, b]);
            t.push([b, c, d]);
        }
        (p, t)
    }

    /// a strip folded back on itself in the middle is laid out again; one not folded is left bit for bit
    #[test]
    fn a_fold_is_spread_out_and_a_smooth_pose_left() {
        let m = 12;
        let (rest, tris) = strip(m);
        let n = rest.len() / 3;
        let w = Weights { k: 1, bone: vec![0; n], w: vec![1.0; n] };
        let adj = Adjacency::of(n, &tris);
        let mut u = build(&rest, &tris);
        assert_eq!(u.len(), tris.len());
        // as it is: nothing turned, nothing moved
        let mut pos = rest.clone();
        assert_eq!(apply(&mut u, &w, &ID, 0, &rest, &adj, None, &mut pos), (0, 0));
        assert_eq!(pos, rest);
        // rows 5 and 6 lifted above rows 3 and 4: the strip goes down, up, then down again
        for j in [5usize, 6] {
            for i in 0..2 {
                pos[3 * (2 * j + i) + 1] = -(3.0 - (j as f32 - 5.0)) * 0.02 + 0.03;
            }
        }
        let (before, after) = apply(&mut u, &w, &ID, 0, &rest, &adj, None, &mut pos);
        assert!(before > 0, "the lift turns triangles");
        assert_eq!(after, 0, "none left turned: {pos:?}");
        // the rows' heights go down again, every one
        for j in 1..m {
            assert!(pos[3 * (2 * j) + 1] < pos[3 * (2 * (j - 1)) + 1], "row {j}: {pos:?}");
        }
        // and the scratch is clean
        assert!(u.mark.iter().all(|&x| x == 0) && u.have.iter().all(|&x| x == 0) && u.seen.iter().all(|&x| x == 0));
    }

    /// a bend its bone makes (the whole strip turned over by its bone) is not a fold
    #[test]
    fn a_bend_its_bones_make_is_not_turned() {
        let (rest, tris) = strip(6);
        let n = rest.len() / 3;
        let w = Weights { k: 1, bone: vec![0; n], w: vec![1.0; n] };
        let adj = Adjacency::of(n, &tris);
        let mut u = build(&rest, &tris);
        // the bone turned half a turn about y: every triangle faces -z now, as its bone turned it
        let half = [-1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, -1.0, 0.0];
        let mut pos: Vec<f32> = (0..n).flat_map(|v| [-rest[3 * v], rest[3 * v + 1], -rest[3 * v + 2]]).collect();
        let was = pos.clone();
        assert_eq!(apply(&mut u, &w, &half, 0, &rest, &adj, None, &mut pos), (0, 0));
        assert_eq!(pos, was);
    }

    /// a sliver (2 mm high) is not looked at
    #[test]
    fn a_sliver_is_not_looked_at() {
        let rest = vec![0.0, 0.0, 0.0, 0.05, 0.0, 0.0, 0.025, 0.002, 0.0];
        assert!(build(&rest, &[[0, 1, 2]]).is_empty());
        let rest = vec![0.0, 0.0, 0.0, 0.05, 0.0, 0.0, 0.025, 0.02, 0.0];
        assert_eq!(build(&rest, &[[0, 1, 2]]).len(), 1);
    }

    /// a triangle off the cloth's vertices is left out
    #[test]
    fn a_triangle_off_the_cloth_is_left_out() {
        let (rest, mut tris) = strip(4);
        let n = tris.len();
        tris.push([0, 1, 999]);
        assert_eq!(build(&rest, &tris).len(), n);
    }

    /// with the hold's planes, the region filled is kept off them: the patch lies on the skin, not through it
    #[test]
    fn a_fold_spread_out_is_kept_off_the_legs() {
        let m = 12;
        let (rest, tris) = strip(m);
        let n = rest.len() / 3;
        let w = Weights { k: 1, bone: vec![0; n], w: vec![1.0; n] };
        let adj = Adjacency::of(n, &tris);
        let mut u = build(&rest, &tris);
        // one skin plane under every vertex, z = 0.01 facing +z (the body's three vertices, its middle within the hold's
        // SIDE of the strip), kept 2 mm off
        let body = vec![-0.1, -0.2, 0.01, 0.1, -0.2, 0.01, 0.0, 0.1, 0.01];
        let h = Hold::by_hand((0..n as u32).collect(), vec![[0, 1, 2]; n], vec![[1.0 / 3.0; 3]; n], vec![0.002; n], n);
        let mut pos = rest.clone();
        for j in [5usize, 6] {
            for i in 0..2 {
                pos[3 * (2 * j + i) + 1] = -(3.0 - (j as f32 - 5.0)) * 0.02 + 0.03;
            }
        }
        let was = pos.clone();
        let (before, after) = apply(&mut u, &w, &ID, 0, &rest, &adj, Some((&h, &body)), &mut pos);
        assert!(before > 0 && after == 0, "{before} {after}");
        // every vertex moved is off the plane by the gap; the ones left are where they were
        for v in 0..n {
            if pos[3 * v..3 * v + 3] != was[3 * v..3 * v + 3] {
                assert!(pos[3 * v + 2] > 0.012 - 1e-5, "vertex {v}: {:?}", &pos[3 * v..3 * v + 3]);
            }
        }
    }

}
