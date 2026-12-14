//! A hang's inner face carried by its outer face after the skinning, at the levels posed on the CPU (the editor's and
//! the close level's). Kobina, 14 Dec 2026, of a red polka mini skirt and a green maxi dress at L1: "my biggest gripe is
//! with the clothes tearing it's so consistent".
//!
//! Why: a made skirt or dress is a thick shell: its outer face, and its inner face (the lining side, wound the other
//! way) 1.5 to 2.5 mm under it, joined only at the hem. Each face is
//! skinned, held off the legs (hold.rs) and untangled (untangle.rs) on its own, so in a stride the two faces part by
//! more than the shell's thickness and cross: the inner face shows through the outer as dark shards (the polka skirt
//! at L1 walking: 6 turned triangles left after the untangle, 255 triangles crossing the other face a frame; bent,
//! 37 and 549).
//!
//! What is done: at a repose, each vertex facing in (its normal against the way out from the garment's own upright
//! axis) that has a triangle facing out and the other way to it within REACH (the outer face over it; the two faces
//! are joined at the hem, so they are one piece of the cloth) is bound to the closest such triangle: the barycentrics of
//! its closest point and its offset from it in that triangle's own frame (its normal, its first edge, their cross).
//! After the skinning, the hold and the untangle, each bound vertex is put back at that offset from its triangle as
//! posed: the inner face follows the outer face at the shell's own thickness, and the two never cross.
//!
//! Cost: once a repose, each inward vertex against the outer face's triangles near it (a grid of REACH cells); a pose, each bound
//! vertex one triangle's frame and a few multiplies. Nothing is allocated a pose.

use crate::wardrobe::geom::vec::*;

/// the farthest an inner face's vertex is bound to an outer face (m): a made shell is 1.5 to 2.5 mm thick, a hem's
/// turn-up a few mm more
pub const REACH: f32 = 0.012;
/// a face faces out (or in) when its normal's cosine with the way out from the garment's axis is over this
pub const FACING: f32 = 0.2;
/// the outer triangle over an inner vertex faces the other way: their normals' cosine under minus this
pub const OPPOSED: f32 = 0.5;

#[derive(Clone, Debug, Default)]
pub struct Shell {
    /// how many of the bound come first: a piece laid over another (a waistband on the skirt's top), placed before the
    /// inner faces, which may be bound to them
    over: usize,
    /// the bound vertices (cloth vertices)
    v: Vec<u32>,
    /// each one's outer triangle (cloth vertices)
    t: Vec<[u32; 3]>,
    /// its closest point's barycentrics on it
    b: Vec<[f32; 3]>,
    /// its offset from that point in the outer face's frame there: along the normal, the first edge, their cross
    o: Vec<[f32; 3]>,
    /// the outer faces' triangles: the frames' normals are their corners' (summed over these), smooth across their edges
    ot: Vec<[u32; 3]>,
    /// the corners' normals, this pose's (scratch, 1 a cloth vertex: only the outer faces' written)
    vn: Vec<V3>,
}

impl Shell {
    pub fn is_empty(&self) -> bool {
        self.v.is_empty()
    }
    pub fn len(&self) -> usize {
        self.v.len()
    }
}

/// a triangle's frame: its unit normal, its unit first edge, their cross (None: degenerate)
#[inline]
fn frame(a: V3, b: V3, c: V3) -> Option<(V3, V3, V3)> {
    let e = sub(b, a);
    let n = cross(e, sub(c, a));
    let (ln, le) = (len(n), len(e));
    if ln < 1e-12 || le < 1e-9 {
        return None;
    }
    let n = scale(n, 1.0 / ln);
    let e = scale(e, 1.0 / le);
    Some((n, e, cross(n, e)))
}

/// the outer faces' corners' normals into `vn` (each its triangles' area-weighted sum) from `pos`
fn normals(ot: &[[u32; 3]], pos: &[f32], vn: &mut [V3]) {
    for t in ot {
        for &v in t {
            vn[v as usize] = [0.0; 3];
        }
    }
    for t in ot {
        let (a, b, c) = (get(pos, t[0] as usize), get(pos, t[1] as usize), get(pos, t[2] as usize));
        let nr = cross(sub(b, a), sub(c, a));
        for &v in t {
            vn[v as usize] = add(vn[v as usize], nr);
        }
    }
}

/// the outer face's frame at a point of triangle `q` (barycentrics `w`): the corners' normals mixed (smooth from one
/// triangle to the next, so an inner face bound to two of them does not part at a crease between them), the first
/// edge square to it, their cross. None: degenerate
#[inline]
fn smooth_frame(pos: &[f32], vn: &[V3], q: [u32; 3], w: [f32; 3]) -> Option<(V3, V3, V3)> {
    let m = add(add(scale(vn[q[0] as usize], w[0]), scale(vn[q[1] as usize], w[1])), scale(vn[q[2] as usize], w[2]));
    let lm = len(m);
    if lm < 1e-12 {
        return frame(get(pos, q[0] as usize), get(pos, q[1] as usize), get(pos, q[2] as usize));
    }
    let n = scale(m, 1.0 / lm);
    let e = sub(get(pos, q[1] as usize), get(pos, q[0] as usize));
    let e = sub(e, scale(n, dot(e, n)));
    let le = len(e);
    if le < 1e-9 {
        return None;
    }
    let e = scale(e, 1.0 / le);
    Some((n, e, cross(n, e)))
}

fn find(p: &mut [u32], mut x: u32) -> u32 {
    while p[x as usize] != x {
        p[x as usize] = p[p[x as usize] as usize];
        x = p[x as usize];
    }
    x
}

/// the shell of a hang on its street rest `street` (3 a cloth vertex) and its cloth triangles `tris`: empty when the
/// garment has no inner face under an outer one
/// the shell's cut: this share of the waist's height over the hips above the waist (a skirt's waistband sits about the
/// waist, a high one a little over it; a bodice's bust is some 0.8 of it over the waist)
pub const WAIST_OVER: f32 = 0.3;

/// each vertex of `rest` (the garment as fitted) under the cut about the waist (1) or over it (0), from the body's
/// waist and hip landmarks: the shell binds only under it (the skirt of a dress, all of a skirt)
pub fn below_waist(rest: &[f32], landmarks: &[(String, V3)]) -> Result<Vec<f32>, String> {
    let lm = |n: &str| landmarks.iter().find(|(k, _)| k == n).map(|x| x.1).ok_or_else(|| format!("shell: no {n} landmark"));
    let (wl, wr, hl, hr) = (lm("waist.L")?, lm("waist.R")?, lm("hip.L")?, lm("hip.R")?);
    let (yw, yh) = (0.5 * (wl[1] + wr[1]), 0.5 * (hl[1] + hr[1]));
    let cut = yw + WAIST_OVER * (yw - yh).max(0.0);
    Ok((0..rest.len() / 3).map(|v| if rest[3 * v + 1] <= cut { 1.0 } else { 0.0 }).collect())
}

static SCOPE: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(1);
/// 1 (as made): only the vertices under the cut about the waist bound (below_waist); 0 every vertex (the trials'
/// wardrobe_set_shell_scope)
pub fn set_scope(on: bool) {
    SCOPE.store(on as u32, std::sync::atomic::Ordering::Relaxed);
}
fn scope() -> bool {
    SCOPE.load(std::sync::atomic::Ordering::Relaxed) != 0
}

pub fn build(street: &[f32], tris: &[[u32; 3]], share: &[f32]) -> Shell {
    let n = street.len() / 3;
    let tris: Vec<[u32; 3]> = tris
        .iter()
        .copied()
        .filter(|t| t.iter().all(|&v| (v as usize) < n))
        .collect();
    if tris.is_empty() {
        return Shell::default();
    }
    // the garment's upright axis (its drawn vertices' mean in x and z), each vertex's normal (its triangles' summed)
    let mut used = vec![false; n];
    let mut vn = vec![[0.0f32; 3]; n];
    let mut tn = Vec::with_capacity(tris.len());
    for t in &tris {
        let (a, b, c) = (
            get(street, t[0] as usize),
            get(street, t[1] as usize),
            get(street, t[2] as usize),
        );
        let nr = cross(sub(b, a), sub(c, a));
        for &v in t {
            used[v as usize] = true;
            vn[v as usize] = add(vn[v as usize], nr);
        }
        tn.push(normalize(nr));
    }
    let (mut cx, mut cz, mut cn) = (0.0f64, 0.0f64, 0u32);
    for v in 0..n {
        if used[v] {
            cx += street[3 * v] as f64;
            cz += street[3 * v + 2] as f64;
            cn += 1;
        }
    }
    let (cx, cz) = ((cx / cn as f64) as f32, (cz / cn as f64) as f32);
    let out_at = |p: V3| normalize([p[0] - cx, 0.0, p[2] - cz]);
    // the outer face's triangles (facing out from the axis) in a grid of REACH cells
    let cell = |p: V3| -> (i32, i32, i32) {
        (
            (p[0] / REACH).floor() as i32,
            (p[1] / REACH).floor() as i32,
            (p[2] / REACH).floor() as i32,
        )
    };
    let mut grid: std::collections::HashMap<(i32, i32, i32), Vec<u32>> =
        std::collections::HashMap::new();
    let mut ot = Vec::new();
    for (i, t) in tris.iter().enumerate() {
        let (a, b, c) = (
            get(street, t[0] as usize),
            get(street, t[1] as usize),
            get(street, t[2] as usize),
        );
        if dot(tn[i], out_at(scale(add(add(a, b), c), 1.0 / 3.0))) < FACING {
            continue;
        }
        ot.push(*t);
        let (lo, hi) = (cell(min3(min3(a, b), c)), cell(max3(max3(a, b), c)));
        for x in lo.0..=hi.0 {
            for y in lo.1..=hi.1 {
                for z in lo.2..=hi.2 {
                    grid.entry((x, y, z)).or_default().push(i as u32);
                }
            }
        }
    }
    let mut s = Shell::default();
    if grid.is_empty() {
        return s;
    }
    s.vn = vec![[0.0; 3]; n];
    normals(&ot, street, &mut s.vn);
    s.ot = ot;
    // the cloth's pieces (triangles joined by shared vertices): a piece laid over another is bound to it
    let mut par: Vec<u32> = (0..n as u32).collect();
    for t in &tris {
        let (a, b) = (find(&mut par, t[0]), find(&mut par, t[1]));
        par[a as usize] = b;
        let (b, c) = (find(&mut par, t[1]), find(&mut par, t[2]));
        par[b as usize] = c;
    }
    let piece: Vec<u32> = (0..n as u32).map(|v| find(&mut par, v)).collect();
    // two passes: 0 the outer faces laid over another piece's outer face, 1 the inner faces under an outer face
    for pass in 0..2 {
        if pass == 1 {
            s.over = s.v.len();
        }
        for v in 0..n {
            // (only a vertex under the cut about the waist, below_waist: a bodice's own faces are skinned as the body
            // is, and binding them turned a bodycon dress's bust over in a stride)
            if !used[v] || (scope() && share.get(v).is_some_and(|&s| s <= 0.0)) {
                continue;
            }
            let p = get(street, v);
            let nv = normalize(vn[v]);
            let facing = dot(nv, out_at(p));
            // (pass 0: an outer face's vertex; pass 1: an inner face's, facing in toward the axis)
            if (pass == 0 && facing < FACING) || (pass == 1 && facing > -FACING) {
                continue;
            }
            let c = cell(p);
            let mut best: Option<(f32, u32, [f32; 3])> = None;
            for x in c.0 - 1..=c.0 + 1 {
                for y in c.1 - 1..=c.1 + 1 {
                    for z in c.2 - 1..=c.2 + 1 {
                        let Some(l) = grid.get(&(x, y, z)) else {
                            continue;
                        };
                        for &i in l {
                            let q = tris[i as usize];
                            if q.contains(&(v as u32)) {
                                continue;
                            }
                            // (pass 0: another piece's outer face under it, facing the same way; pass 1: the outer face over
                            // it, facing the other way)
                            let agree = dot(nv, tn[i as usize]);
                            if (pass == 0 && (piece[q[0] as usize] == piece[v] || agree < OPPOSED))
                                || (pass == 1 && agree > -OPPOSED)
                            {
                                continue;
                            }
                            let (a, b, cc) = (
                                get(street, q[0] as usize),
                                get(street, q[1] as usize),
                                get(street, q[2] as usize),
                            );
                            let w = closest_bary(p, a, b, cc);
                            let x = sub(p, bary(a, b, cc, w));
                            if pass == 0 && dot(x, tn[i as usize]) <= 0.0 {
                                continue;
                            }
                            let d = len2(x);
                            if d < REACH * REACH && best.map_or(true, |(bd, _, _)| d < bd) {
                                best = Some((d, i, w));
                            }
                        }
                    }
                }
            }
            let Some((_, i, w)) = best else { continue };
            let q = tris[i as usize];
            let (a, b, cc) = (
                get(street, q[0] as usize),
                get(street, q[1] as usize),
                get(street, q[2] as usize),
            );
            let Some((fn_, fe, fc)) = smooth_frame(street, &s.vn, q, w) else {
                continue;
            };
            let r = sub(p, bary(a, b, cc, w));
            s.v.push(v as u32);
            s.t.push(q);
            s.b.push(w);
            s.o.push([dot(r, fn_), dot(r, fe), dot(r, fc)]);
        }
    }
    s
}

/// the inner face of the posed cloth `pos` (3 a cloth vertex) put back under its outer face at the shell's own
/// thickness. Returns how many vertices were placed
pub fn apply(s: &mut Shell, pos: &mut [f32]) -> u32 {
    let n = pos.len() / 3;
    let mut moved = 0;
    if s.vn.len() != n || s.ot.iter().any(|t| t.iter().any(|&x| x as usize >= n)) {
        return 0;
    }
    normals(&s.ot, pos, &mut s.vn);
    for k in 0..s.v.len() {
        let (v, q) = (s.v[k] as usize, s.t[k]);
        if v >= n || q.iter().any(|&x| x as usize >= n) {
            continue;
        }
        let (a, b, c) = (
            get(pos, q[0] as usize),
            get(pos, q[1] as usize),
            get(pos, q[2] as usize),
        );
        let Some((fn_, fe, fc)) = smooth_frame(pos, &s.vn, q, s.b[k]) else {
            continue;
        };
        let o = s.o[k];
        let p = add(
            add(
                add(bary(a, b, c, s.b[k]), scale(fn_, o[0])),
                scale(fe, o[1]),
            ),
            scale(fc, o[2]),
        );
        set(pos, v, p);
        moved += 1;
    }
    moved
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a tube of `ring` ways round and `rows` rows, its outer face facing out at radius `r`, its inner face facing in
    /// `th` under it, the two joined at the hem (row 0): (positions, triangles, the first inner vertex)
    fn tube(ring: usize, rows: usize, r: f32, th: f32) -> (Vec<f32>, Vec<[u32; 3]>, usize) {
        let mut p = Vec::new();
        for face in 0..2 {
            for y in 0..rows {
                for k in 0..ring {
                    let a = k as f32 / ring as f32 * std::f32::consts::TAU;
                    let rr = if face == 0 || y == 0 { r } else { r - th };
                    p.extend_from_slice(&[rr * a.cos(), 0.6 + 0.05 * y as f32, rr * a.sin()]);
                }
            }
        }
        let inner = ring * rows;
        let at = |face: usize, y: usize, k: usize| -> u32 {
            // (the hem's row is the outer face's: the faces are joined there)
            if face == 1 && y == 0 { (k % ring) as u32 } else { (face * inner + y * ring + k % ring) as u32 }
        };
        let mut t = Vec::new();
        for face in 0..2 {
            for y in 0..rows - 1 {
                for k in 0..ring {
                    let (a, b, c, d) = (at(face, y, k), at(face, y, k + 1), at(face, y + 1, k), at(face, y + 1, k + 1));
                    // (wound so the outer face's normals point out, the inner face's in)
                    if face == 0 {
                        t.push([a, c, b]);
                        t.push([b, c, d]);
                    } else {
                        t.push([a, b, c]);
                        t.push([b, d, c]);
                    }
                }
            }
        }
        (p, t, inner)
    }

    #[test]
    fn the_inner_face_is_bound_and_follows_the_outer() {
        let (rest, tris, inner) = tube(24, 6, 0.2, 0.0025);
        let mut s = build(&rest, &tris, &[]);
        // every inner vertex above the hem is bound; no outer one is
        assert_eq!(s.len(), 24 * 5);
        assert!(s.v.iter().all(|&v| v as usize >= inner));
        // at rest, apply puts each where it was
        let mut pos = rest.clone();
        assert_eq!(apply(&mut s, &mut pos), (24 * 5) as u32);
        for (a, b) in pos.iter().zip(&rest) {
            assert!((a - b).abs() < 1e-5);
        }
        // the outer face moved and turned (a sway), the inner left behind: placed again under it at its thickness
        let mut pos = rest.clone();
        for v in 0..inner {
            let (x, y, z) = (pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]);
            let a = 0.3 * (y - 0.6);
            pos[3 * v] = x * a.cos() - y * a.sin() + 0.04;
            pos[3 * v + 1] = x * a.sin() + y * a.cos();
            pos[3 * v + 2] = z;
        }
        apply(&mut s, &mut pos);
        for k in 0..s.len() {
            let v = s.v[k] as usize;
            let q = s.t[k];
            let (a, b, c) = (get(&pos, q[0] as usize), get(&pos, q[1] as usize), get(&pos, q[2] as usize));
            let (n, _, _) = smooth_frame(&pos, &s.vn, q, s.b[k]).unwrap();
            let _ = (a, b, c);
            let d = dot(sub(get(&pos, v), bary(a, b, c, s.b[k])), n);
            assert!(d < -0.002 && d > -0.003, "vertex {v} at {d} off its outer triangle");
        }
    }

    #[test]
    fn a_single_face_binds_nothing() {
        let (rest, tris, inner) = tube(24, 6, 0.2, 0.0025);
        let outer: Vec<[u32; 3]> = tris.into_iter().filter(|t| t.iter().all(|&v| (v as usize) < inner)).collect();
        assert!(build(&rest, &outer, &[]).is_empty());
    }
}
