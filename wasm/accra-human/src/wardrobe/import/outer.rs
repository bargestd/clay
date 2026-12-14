//! A garment's street levels made again by Kobina's remesh from its editor level (Adam at scale, items 3 and 4, 14 Dec
//! 2026; tools/human/wardrobe/remesh_levels.mjs drives it): the editor level's outer surface and the pieces that stand
//! off it ([`outer`]), a set of its triangles as a mesh for the remesh ([`sub_mesh`]), and a remeshed mesh as a level's
//! cloth: welded, its openings found, its render vertices by material ([`level_cloth`]). Each gives what the tool's
//! JavaScript gave before (the same triangles in the same order, the same loops and render vertices): the means,
//! areas and costs it compared are taken in f64 as JavaScript took them.

use crate::wardrobe::geom::bvh::Bvh;
use crate::wardrobe::geom::vec::*;

/// an extra piece leaves the outer surface when it stands off the main piece by less than this (m) everywhere
pub const EXTRA_OFF: f64 = 0.003;
/// a triangle is seen from outside when this many of its rays escape
pub const EXTRA_SEEN: u32 = 2;
/// the rays a triangle casts over the sphere
pub const EXTRA_RAYS: u32 = 48;
/// a piece smaller than this share of the main piece's area is a scrap (a zip's teeth, a stitch's tab): no level shows it
pub const EXTRA_SHARE: f64 = 0.005;
/// how far a distance is looked for (m)
pub const CAP: f32 = 0.2;

/// each item's id by its key, the ids in the order the keys first come, and how many there are (a sort, not a hash
/// map: the module every Adam worker loads stays small)
pub fn first_ids(keys: &[[u32; 3]]) -> (Vec<u32>, usize) {
    let mut ord: Vec<([u32; 3], u32)> = keys.iter().enumerate().map(|(i, &k)| (k, i as u32)).collect();
    ord.sort_unstable();
    // (each run of one key: its first item, and the run each item is in)
    let mut run = vec![0u32; keys.len()];
    let mut firsts: Vec<(u32, u32)> = Vec::new();
    for (i, &(k, v)) in ord.iter().enumerate() {
        if i == 0 || ord[i - 1].0 != k {
            firsts.push((v, firsts.len() as u32));
        }
        run[v as usize] = (firsts.len() - 1) as u32;
    }
    firsts.sort_unstable();
    let mut rank = vec![0u32; firsts.len()];
    for (k, &(_, r)) in firsts.iter().enumerate() {
        rank[r as usize] = k as u32;
    }
    (run.iter().map(|&r| rank[r as usize]).collect(), firsts.len())
}

/// each vertex's welded id, by position (−0 as 0), in the order the vertices first come; and how many there are
pub fn weld_by_position(pos: &[f32]) -> (Vec<u32>, usize) {
    let keys: Vec<[u32; 3]> = pos.chunks_exact(3).map(|p| [(p[0] + 0.0).to_bits(), (p[1] + 0.0).to_bits(), (p[2] + 0.0).to_bits()]).collect();
    first_ids(&keys)
}

/// the items of a sorted list whose key is `k`
fn run_of<T>(list: &[(u64, T)], k: u64) -> &[(u64, T)] {
    let a = list.partition_point(|e| e.0 < k);
    let b = a + list[a..].partition_point(|e| e.0 == k);
    &list[a..b]
}

#[inline]
fn edge_key(a: u32, b: u32) -> u64 {
    if a < b { ((a as u64) << 32) | b as u64 } else { ((b as u64) << 32) | a as u64 }
}

/// a triangle's middle, its corners' mean taken in f64
fn centre(pos: &[f32], t: [u32; 3]) -> V3 {
    let c = |k: usize| ((pos[3 * t[0] as usize + k] as f64 + pos[3 * t[1] as usize + k] as f64 + pos[3 * t[2] as usize + k] as f64) / 3.0) as f32;
    [c(0), c(1), c(2)]
}

/// a triangle's area, in f64
fn area(pos: &[f32], t: [u32; 3]) -> f64 {
    let p = |v: u32, k: usize| pos[3 * v as usize + k] as f64;
    let e = [p(t[1], 0) - p(t[0], 0), p(t[1], 1) - p(t[0], 1), p(t[1], 2) - p(t[0], 2)];
    let f = [p(t[2], 0) - p(t[0], 0), p(t[2], 1) - p(t[0], 1), p(t[2], 2) - p(t[0], 2)];
    let x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    0.5 * (x[0] * x[0] + x[1] * x[1] + x[2] * x[2]).sqrt()
}

/// each triangle `test` names: how many of `rays` rays from its middle, spread over the sphere (both its sides), meet
/// nothing of the garment (`pos`, `tris`) or the body (`body`, its triangles numbered after the garment's) within
/// `reach`
pub fn seen_counts(pos: &[f32], tris: &[[u32; 3]], test: &[u32], body_pos: &[f32], body_tris: &[[u32; 3]], rays: u32, reach: f32) -> Vec<u32> {
    let nv = (pos.len() / 3) as u32;
    let own = tris.len() as u32;
    let mut all_pos = Vec::with_capacity(pos.len() + body_pos.len());
    all_pos.extend_from_slice(pos);
    all_pos.extend_from_slice(body_pos);
    let mut all: Vec<[u32; 3]> = tris.to_vec();
    all.extend(body_tris.iter().map(|t| [t[0] + nv, t[1] + nv, t[2] + nv]));
    let bvh = Bvh::new(&all_pos, &all);
    let n = rays.max(4) as usize;
    let golden = std::f32::consts::PI * (3.0 - 5f32.sqrt());
    let dirs: Vec<V3> = (0..n)
        .map(|i| {
            let y = 1.0 - 2.0 * (i as f32 + 0.5) / n as f32;
            let r = (1.0 - y * y).max(0.0).sqrt();
            let a = golden * i as f32;
            [r * a.cos(), y, r * a.sin()]
        })
        .collect();
    test.iter()
        .map(|&t| {
            if t >= own {
                return 0;
            }
            let tr = all[t as usize];
            let (a, b, c) = (get(&all_pos, tr[0] as usize), get(&all_pos, tr[1] as usize), get(&all_pos, tr[2] as usize));
            let mid = scale(add(add(a, b), c), 1.0 / 3.0);
            let nrm = normalize(cross(sub(b, a), sub(c, a)));
            let mut seen = 0u32;
            for &d in &dirs {
                let k = dot(d, nrm);
                if k.abs() < 0.05 {
                    continue;
                }
                let o = add(mid, scale(nrm, if k > 0.0 { 2e-4 } else { -2e-4 }));
                if bvh.ray(o, d, reach, |h, _| h != t).is_none() {
                    seen += 1;
                }
            }
            seen
        })
        .collect()
}

/// an extra piece: its triangles, its area against the main piece's, how far it stands off the main piece (the 99th
/// centile and the most of its triangles' middles, m)
#[derive(Clone, Debug, PartialEq)]
pub struct Piece {
    pub tris: Vec<u32>,
    pub share: f64,
    pub p99: f32,
    pub most: f32,
}

/// the editor level's outer surface, see [`outer`]
#[derive(Clone, Debug, PartialEq)]
pub struct Outer {
    /// the main piece's triangles
    pub main: Vec<u32>,
    /// its mean distance off the body, m
    pub off: f32,
    /// the soft triangles' pieces, split at the openings
    pub pieces: u32,
    /// the extra pieces, the largest first
    pub extras: Vec<Piece>,
    /// the scraps left out, and their area together against the main piece's
    pub scraps: u32,
    pub scrap_share: f64,
}

/// The editor level's outer surface (`pos`, `tris`; `rigid` a vertex's rigid group, 0 the cloth; `openings` the
/// openings' loops in its vertices): its soft triangles split into pieces at the openings' loops (welded by position),
/// the piece bordering half the loops' edges or more that lies farthest from the body (its mean over up to 400 of its
/// triangles' middles: the inside and the rim lie under it); then the extras, the soft triangles off that piece by more
/// than EXTRA_OFF that can be seen from outside the person (a hood's shell, a collar's top, a pocket's face, a hem's band;
/// their linings and undersides left), in pieces, each with its share of the main piece's area and how far it stands off
/// it, the scraps (under EXTRA_SHARE each) left out. None when no piece borders half the openings
pub fn outer(pos: &[f32], tris: &[[u32; 3]], rigid: &[u8], openings: &[Vec<u32>], body_pos: &[f32], body_tris: &[[u32; 3]]) -> Option<Outer> {
    let nt = tris.len();
    let (weld, _) = weld_by_position(pos);
    let w = |v: u32| weld[v as usize];
    let mut barrier: Vec<u64> = openings.iter().flat_map(|l| (0..l.len()).map(move |i| edge_key(w(l[i]), w(l[(i + 1) % l.len()])))).collect();
    barrier.sort_unstable();
    barrier.dedup();
    let is_barrier = |k: u64| barrier.binary_search(&k).is_ok();
    // (each edge's triangles, in their order: the list sorted by edge, then triangle)
    let mut edges: Vec<(u64, u32)> = Vec::with_capacity(3 * nt);
    for (t, tr) in tris.iter().enumerate() {
        for j in 0..3 {
            edges.push((edge_key(w(tr[j]), w(tr[(j + 1) % 3])), t as u32));
        }
    }
    edges.sort_unstable();
    let soft = |t: usize| rigid.is_empty() || tris[t].iter().all(|&v| rigid[v as usize] == 0);
    // the pieces, each flooded from its lowest triangle
    let mut piece = vec![u32::MAX; nt];
    let mut pieces: Vec<Vec<u32>> = Vec::new();
    let mut stack = Vec::new();
    for s0 in 0..nt {
        if piece[s0] != u32::MAX || !soft(s0) {
            continue;
        }
        let id = pieces.len() as u32;
        let mut ts = Vec::new();
        piece[s0] = id;
        stack.push(s0 as u32);
        while let Some(t) = stack.pop() {
            ts.push(t);
            let tr = tris[t as usize];
            for j in 0..3 {
                let k = edge_key(w(tr[j]), w(tr[(j + 1) % 3]));
                if is_barrier(k) {
                    continue;
                }
                for &(_, s) in run_of(&edges, k) {
                    if piece[s as usize] == u32::MAX && soft(s as usize) {
                        piece[s as usize] = id;
                        stack.push(s);
                    }
                }
            }
        }
        pieces.push(ts);
    }
    let mut loop_edges = vec![0usize; pieces.len()];
    for &k in &barrier {
        let mut seen: Vec<u32> = run_of(&edges, k).iter().map(|e| piece[e.1 as usize]).filter(|&p| p != u32::MAX).collect();
        seen.sort_unstable();
        seen.dedup();
        for p in seen {
            loop_edges[p as usize] += 1;
        }
    }
    let body = Bvh::new(body_pos, body_tris);
    let off_body = |p: V3| body.closest(p, 0.4 * 0.4).map_or(0.4, |q| q.d2.sqrt()) as f64;
    let mut pick = None;
    let mut best = f64::NEG_INFINITY;
    for (id, ts) in pieces.iter().enumerate() {
        if (loop_edges[id] as f32) < 0.5 * barrier.len() as f32 {
            continue;
        }
        let step = (ts.len() / 400).max(1);
        let (mut d, mut n) = (0.0f64, 0usize);
        for i in (0..ts.len()).step_by(step) {
            d += off_body(centre(pos, tris[ts[i] as usize])) as f64;
            n += 1;
        }
        let m = d / n as f64;
        if m > best {
            best = m;
            pick = Some(id);
        }
    }
    let main = pieces[pick?].clone();
    // the extras
    let mut in_main = vec![false; nt];
    for &t in &main {
        in_main[t as usize] = true;
    }
    let main_tris: Vec<[u32; 3]> = main.iter().map(|&t| tris[t as usize]).collect();
    let main_bvh = Bvh::new(pos, &main_tris);
    let main_area: f64 = main_tris.iter().map(|&t| area(pos, t)).sum();
    let far: Vec<(u32, f32)> = (0..nt)
        .filter(|&t| !in_main[t] && soft(t))
        .map(|t| (t as u32, main_bvh.closest(centre(pos, tris[t]), CAP * CAP).map_or(CAP, |q| q.d2.sqrt())))
        .filter(|&(_, d)| d as f64 > EXTRA_OFF)
        .collect();
    let mut out = Outer { main, off: best as f32, pieces: pieces.len() as u32, extras: Vec::new(), scraps: 0, scrap_share: 0.0 };
    if far.is_empty() {
        return Some(out);
    }
    let test: Vec<u32> = far.iter().map(|x| x.0).collect();
    let seen = seen_counts(pos, tris, &test, body_pos, body_tris, EXTRA_RAYS, 1.0);
    let kept: Vec<(u32, f32)> = far.iter().zip(&seen).filter(|(_, &s)| s >= EXTRA_SEEN).map(|(x, _)| *x).collect();
    // in pieces: welded by position, joined through shared corners
    let mut parent: Vec<u32> = (0..weld.len() as u32).map(|_| u32::MAX).collect();
    fn find(parent: &mut [u32], mut x: u32) -> u32 {
        while parent[x as usize] != x {
            let up = parent[parent[x as usize] as usize];
            parent[x as usize] = up;
            x = up;
        }
        x
    }
    for &(t, _) in &kept {
        for &v in &tris[t as usize] {
            let c = w(v) as usize;
            if parent[c] == u32::MAX {
                parent[c] = c as u32;
            }
        }
    }
    for &(t, _) in &kept {
        let tr = tris[t as usize];
        let a = find(&mut parent, w(tr[0]));
        for k in 1..3 {
            let c = find(&mut parent, w(tr[k]));
            if c != a {
                parent[c as usize] = a;
            }
        }
    }
    // (the pieces in the order their first triangles come)
    let mut slot = vec![u32::MAX; parent.len()];
    let mut groups: Vec<Vec<(u32, f32)>> = Vec::new();
    for &(t, d) in &kept {
        let r = find(&mut parent, w(tris[t as usize][0])) as usize;
        if slot[r] == u32::MAX {
            slot[r] = groups.len() as u32;
            groups.push(Vec::new());
        }
        groups[slot[r] as usize].push((t, d));
    }
    // (the closed parts it is seen on, whole; a piece seen on a part another piece is seen on joins it)
    let (comp, closed, members) = closed_parts(tris, &edges, &in_main, soft);
    struct Grown {
        seen: Vec<(u32, f32)>,
        share: f64,
        parts: Vec<u32>,
    }
    let mut grown: Vec<Grown> = Vec::new();
    let mut owner = vec![u32::MAX; members.len()];
    for g in &groups {
        let share = g.iter().map(|&(t, _)| area(pos, tris[t as usize])).sum::<f64>() / main_area;
        if share < EXTRA_SHARE {
            out.scraps += 1;
            out.scrap_share += share;
            continue;
        }
        let mut parts: Vec<u32> = Vec::new();
        for &(t, _) in g {
            let c = comp[t as usize];
            if closed[c as usize] && !parts.contains(&c) {
                parts.push(c);
            }
        }
        let into = parts.iter().map(|&c| owner[c as usize]).find(|&p| p != u32::MAX);
        let p = match into {
            Some(p) => p as usize,
            None => {
                grown.push(Grown { seen: Vec::new(), share: 0.0, parts: Vec::new() });
                grown.len() - 1
            }
        };
        grown[p].seen.extend_from_slice(g);
        grown[p].share += share;
        for c in parts {
            if !grown[p].parts.contains(&c) {
                grown[p].parts.push(c);
            }
            owner[c as usize] = p as u32;
        }
    }
    for p in grown {
        let mut d: Vec<f32> = p.seen.iter().map(|x| x.1).collect();
        d.sort_unstable_by(|a, b| a.total_cmp(b));
        let mut ts: Vec<u32> = p.seen.iter().map(|x| x.0).chain(p.parts.iter().flat_map(|&c| members[c as usize].iter().copied())).collect();
        ts.sort_unstable();
        ts.dedup();
        out.extras.push(Piece { tris: ts, share: p.share, p99: d[((d.len() - 1) as f64 * 0.99) as usize], most: *d.last().unwrap() });
    }
    out.extras.sort_by(|a, b| b.share.total_cmp(&a.share));
    Some(out)
}

/// the soft triangles off the main piece in parts, joined through shared edges (welded by position: `edges` every
/// triangle's edges sorted by key), and which parts are closed (each edge of it shared by two or more of
/// its triangles: a hood made as a ring of shell, rim and lining, a hem's band, a pocket's box). Each triangle's part
/// (u32::MAX: not one of them), whether each part is closed, each part's triangles in order. An extra seen on a closed
/// part takes the part whole: taking only its triangles seen from outside left the part's edge ragged where the shell
/// turns into the lining, and the remesh carried it as a crown of flaps (Adam at scale, items 3 and 4: 717's hood at
/// near, middle and far, 14 Dec 2026)
fn closed_parts(tris: &[[u32; 3]], edges: &[(u64, u32)], in_main: &[bool], soft: impl Fn(usize) -> bool) -> (Vec<u32>, Vec<bool>, Vec<Vec<u32>>) {
    let nt = tris.len();
    let cand: Vec<bool> = (0..nt).map(|t| !in_main[t] && soft(t)).collect();
    let mut parent: Vec<u32> = (0..nt as u32).collect();
    fn root(parent: &mut [u32], mut x: u32) -> u32 {
        while parent[x as usize] != x {
            let up = parent[parent[x as usize] as usize];
            parent[x as usize] = up;
            x = up;
        }
        x
    }
    let mut open_tri: Vec<u32> = Vec::new();
    let mut i = 0;
    while i < edges.len() {
        let k = edges[i].0;
        let mut j = i;
        let mut first = u32::MAX;
        let mut n = 0;
        while j < edges.len() && edges[j].0 == k {
            let t = edges[j].1;
            if cand[t as usize] {
                n += 1;
                if first == u32::MAX {
                    first = t;
                } else {
                    let (a, b) = (root(&mut parent, first), root(&mut parent, t));
                    if a != b {
                        parent[b as usize] = a;
                    }
                }
            }
            j += 1;
        }
        if n == 1 {
            open_tri.push(first);
        }
        i = j;
    }
    let mut comp = vec![u32::MAX; nt];
    let mut slot = vec![u32::MAX; nt];
    let mut members: Vec<Vec<u32>> = Vec::new();
    for t in 0..nt {
        if !cand[t] {
            continue;
        }
        let r = root(&mut parent, t as u32) as usize;
        if slot[r] == u32::MAX {
            slot[r] = members.len() as u32;
            members.push(Vec::new());
        }
        comp[t] = slot[r];
        members[slot[r] as usize].push(t as u32);
    }
    let mut closed = vec![true; members.len()];
    for t in open_tri {
        closed[comp[t as usize] as usize] = false;
    }
    (comp, closed, members)
}

/// some of a level's triangles (`tris` of `idx`) as a mesh for the remesh: its render vertices as they first come
/// (split at UV seams already), their positions and UVs, its triangles in them, each one's material (`groups` the
/// level's, material, first triangle and count, three a group; empty: all material 0)
pub fn sub_mesh(pos: &[f32], uv: &[f32], idx: &[u32], groups: &[u32], tris: &[u32]) -> (Vec<f32>, Vec<f32>, Vec<u32>, Vec<u32>) {
    let mut mat = vec![0u32; idx.len() / 3];
    for g in groups.chunks_exact(3) {
        let (first, end) = ((g[1] as usize).min(mat.len()), ((g[1] + g[2]) as usize).min(mat.len()));
        mat[first..end].fill(g[0]);
    }
    let mut map = vec![u32::MAX; pos.len() / 3];
    let (mut p, mut u, mut tri, mut m) = (Vec::new(), Vec::new(), Vec::with_capacity(3 * tris.len()), Vec::with_capacity(tris.len()));
    for &t in tris {
        m.push(mat[t as usize]);
        for k in 0..3 {
            let v = idx[3 * t as usize + k] as usize;
            if map[v] == u32::MAX {
                map[v] = (p.len() / 3) as u32;
                p.extend_from_slice(&pos[3 * v..3 * v + 3]);
                u.extend_from_slice(&uv[2 * v..2 * v + 2]);
            }
            tri.push(map[v]);
        }
    }
    (p, u, tri, m)
}

/// a mesh's open loops as the importer walks them (pipeline.ts boundaryLoops): each vertex's first open edge out of it,
/// the loops from the lowest vertex up, each followed until it comes back to a vertex already walked; those of 3
/// vertices or more
pub fn open_loops(n: usize, tri: &[u32]) -> Vec<Vec<u32>> {
    let mut keys: Vec<u64> = tri.chunks_exact(3).flat_map(|t| (0..3).map(move |c| edge_key(t[c], t[(c + 1) % 3]))).collect();
    keys.sort_unstable();
    let once = |k: u64| {
        let a = keys.partition_point(|&x| x < k);
        a + 1 == keys.len() || keys.get(a + 1) != Some(&k)
    };
    let mut next = vec![u32::MAX; n];
    for t in tri.chunks_exact(3) {
        for c in 0..3 {
            let (a, b) = (t[c], t[(c + 1) % 3]);
            if once(edge_key(a, b)) && next[a as usize] == u32::MAX {
                next[a as usize] = b;
            }
        }
    }
    let mut seen = vec![false; n];
    let mut loops = Vec::new();
    for s in 0..n {
        if next[s] == u32::MAX || seen[s] {
            continue;
        }
        let mut lp = Vec::new();
        let mut v = s as u32;
        while v != u32::MAX && !seen[v as usize] {
            seen[v as usize] = true;
            lp.push(v);
            v = next[v as usize];
        }
        if lp.len() >= 3 {
            loops.push(lp);
        }
    }
    loops
}

/// a remeshed mesh as a level's cloth, see [`level_cloth`]
#[derive(Clone, Debug, PartialEq)]
pub struct LevelCloth {
    /// the cloth: welded by position
    pub pos: Vec<f32>,
    pub tri: Vec<u32>,
    /// each opening found: its index among the editor level's openings and its loop in the cloth's vertices
    pub loops: Vec<(u32, Vec<u32>)>,
    /// the boundary loops no opening took
    pub unmatched: u32,
    /// the render vertices: each one's cloth vertex and UV; the triangles in them, by material; the groups
    /// (material, first triangle, count)
    pub split: Vec<u32>,
    pub uvs: Vec<f32>,
    pub indices: Vec<u32>,
    pub groups: Vec<[u32; 3]>,
}

/// A remeshed mesh (`pos`, `uv` a vertex, `tri`, `mat` a triangle) as a level's cloth: its vertices welded by position;
/// its boundary loops matched to the editor level's openings (`ed_pos` its vertices, `openings` its loops) as the
/// importer's levelOpenings matches them, the pair whose mean distances both ways are least first; its render vertices
/// (a cloth vertex with a UV) with its triangles ordered by material, as compute's renderSplit orders them
pub fn level_cloth(pos: &[f32], uv: &[f32], tri: &[u32], mat: &[u32], ed_pos: &[f32], openings: &[Vec<u32>]) -> LevelCloth {
    let (weld, n) = weld_by_position(pos);
    let mut wp = vec![0.0f32; 3 * n];
    for (v, &w) in weld.iter().enumerate() {
        wp[3 * w as usize..3 * w as usize + 3].copy_from_slice(&pos[3 * v..3 * v + 3]);
    }
    let wt: Vec<u32> = tri.iter().map(|&v| weld[v as usize]).collect();
    let loops = open_loops(n, &wt);
    // (the costs in f64, as the tool's JavaScript took them)
    let at = |p: &[f32], v: u32| [p[3 * v as usize] as f64, p[3 * v as usize + 1] as f64, p[3 * v as usize + 2] as f64];
    let d = |a: [f64; 3], b: [f64; 3]| ((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2])).sqrt();
    let cost: Vec<Vec<f64>> = openings
        .iter()
        .map(|o| {
            let ps: Vec<[f64; 3]> = o.iter().map(|&r| at(ed_pos, r)).collect();
            loops
                .iter()
                .map(|l| {
                    let ls: Vec<[f64; 3]> = l.iter().map(|&v| at(&wp, v)).collect();
                    let a: f64 = ps.iter().map(|&p| ls.iter().map(|&q| d(q, p)).fold(f64::INFINITY, f64::min)).sum();
                    let b: f64 = ls.iter().map(|&q| ps.iter().map(|&p| d(q, p)).fold(f64::INFINITY, f64::min)).sum();
                    a / ps.len() as f64 + b / ls.len() as f64
                })
                .collect()
        })
        .collect();
    let mut got: Vec<Option<usize>> = vec![None; openings.len()];
    let mut used = vec![false; loops.len()];
    loop {
        let mut best: Option<(usize, usize, f64)> = None;
        for (o, row) in cost.iter().enumerate() {
            if got[o].is_some() {
                continue;
            }
            for (l, &x) in row.iter().enumerate() {
                if !used[l] && best.map_or(true, |b| x < b.2) {
                    best = Some((o, l, x));
                }
            }
        }
        let Some((o, l, _)) = best else { break };
        got[o] = Some(l);
        used[l] = true;
    }
    let named: Vec<(u32, Vec<u32>)> = got.iter().enumerate().filter_map(|(k, g)| g.map(|l| (k as u32, loops[l].clone()))).collect();
    // the render vertices, the triangles by material
    let nt = tri.len() / 3;
    let mut order: Vec<(u32, u32)> = (0..nt).map(|t| (mat[t], t as u32)).collect();
    order.sort_unstable();
    let mut groups = Vec::<[u32; 3]>::new();
    let mut corners: Vec<usize> = Vec::with_capacity(3 * nt);
    for (i, &(_, t)) in order.iter().enumerate() {
        let t = t as usize;
        if groups.last().map_or(true, |g| g[0] != mat[t]) {
            groups.push([mat[t], i as u32, 0]);
        }
        groups.last_mut().unwrap()[2] += 1;
        corners.extend((0..3).map(|k| tri[3 * t + k] as usize));
    }
    // (a render vertex a welded vertex and UV, −0 as 0, in the order they first come)
    let keys: Vec<[u32; 3]> = corners.iter().map(|&v| [weld[v], (uv[2 * v] + 0.0).to_bits(), (uv[2 * v + 1] + 0.0).to_bits()]).collect();
    let (indices, nr) = first_ids(&keys);
    let (mut split, mut uvs) = (vec![0u32; nr], vec![0f32; 2 * nr]);
    for (i, &r) in indices.iter().enumerate().rev() {
        let v = corners[i];
        split[r as usize] = weld[v];
        uvs[2 * r as usize] = uv[2 * v];
        uvs[2 * r as usize + 1] = uv[2 * v + 1];
    }
    LevelCloth { pos: wp, tri: wt, unmatched: (loops.len() - named.len()) as u32, loops: named, split, uvs, indices, groups }
}

/// the root of `x` in a union-find over triangles, the path halved on the way
fn find(parent: &mut [u32], mut x: u32) -> u32 {
    while parent[x as usize] != x {
        let up = parent[parent[x as usize] as usize];
        parent[x as usize] = up;
        x = up;
    }
    x
}

/// A mesh's pieces: its triangles joined through shared edges (welded by position) in a union-find (`find` gives a
/// triangle's piece), and at each root whether its piece is open (one of its edges has other than two triangles; an
/// edge's triangles are all one piece's)
fn pieces(pos: &[f32], tris: &[[u32; 3]]) -> (Vec<u32>, Vec<bool>) {
    let nt = tris.len();
    let (weld, _) = weld_by_position(pos);
    let w = |v: u32| weld[v as usize];
    let mut edges: Vec<(u64, u32)> = Vec::with_capacity(3 * nt);
    for (t, tr) in tris.iter().enumerate() {
        for j in 0..3 {
            edges.push((edge_key(w(tr[j]), w(tr[(j + 1) % 3])), t as u32));
        }
    }
    edges.sort_unstable();
    let mut parent: Vec<u32> = (0..nt as u32).collect();
    for run in edges.chunk_by(|a, b| a.0 == b.0) {
        let a = find(&mut parent, run[0].1);
        for e in &run[1..] {
            let b = find(&mut parent, e.1);
            if b != a {
                parent[b as usize] = a;
            }
        }
    }
    let mut open = vec![false; nt];
    for run in edges.chunk_by(|a, b| a.0 == b.0) {
        if run.len() != 2 {
            let r = find(&mut parent, run[0].1) as usize;
            open[r] = true;
        }
    }
    (parent, open)
}

/// A mesh's pieces (triangles joined through shared edges, welded by position) turned to face out (Adam at scale, items
/// 3 and 4, 14 Dec 2026), two corners of each of a turned piece's triangles swapped. An open piece faces out when its
/// triangles face away from the body's nearest point over more of their area than face it (those within `near` of the
/// body, m, say nothing: lying on it, either way reads as noise); a closed piece (a collar, a hem's band, a pocket, a
/// hood's ring of shell, rim and lining: every edge two of its triangles') has an outside of its own, and faces out
/// when its signed volume is positive (half of it faces the body whichever way it is wound). Eight of the bespoke
/// skirts and dresses (flared, A-line, high-waisted; the cinched and sun dresses) are made with the shell wound to face
/// the body and the lining to face out, which the double-sided cloth hides at the full levels; their street levels,
/// remeshed from the shell alone, faced the body all over, and the shader's stand-off, along the normals, pushed the
/// skirt into the hips. Returns how many pieces were turned
pub fn face_out(pos: &[f32], tris: &mut [[u32; 3]], body_pos: &[f32], body_tris: &[[u32; 3]], near: f32) -> u32 {
    let nt = tris.len();
    if nt == 0 {
        return 0;
    }
    let (mut parent, open) = pieces(pos, tris);
    let body = Bvh::new(body_pos, body_tris);
    // (at each piece's root: an open piece's area facing away less its area facing the body; a closed piece's signed
    // volume, six times it, in f64)
    let mut score = vec![0.0f64; nt];
    for t in 0..nt {
        let tr = tris[t];
        let r = find(&mut parent, t as u32) as usize;
        if !open[r] {
            let p = |v: u32| [pos[3 * v as usize] as f64, pos[3 * v as usize + 1] as f64, pos[3 * v as usize + 2] as f64];
            let (a, b, c) = (p(tr[0]), p(tr[1]), p(tr[2]));
            score[r] += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
            continue;
        }
        let (a, b, c) = (get(pos, tr[0] as usize), get(pos, tr[1] as usize), get(pos, tr[2] as usize));
        let n = cross(sub(b, a), sub(c, a));
        let m = centre(pos, tr);
        let Some(q) = body.closest(m, f32::INFINITY) else { continue };
        if q.d2 < near * near {
            continue;
        }
        let s = area(pos, tr);
        score[r] += if dot(n, sub(m, q.point)) >= 0.0 { s } else { -s };
    }
    let mut turned = 0;
    let mut flip = vec![false; nt];
    for t in 0..nt {
        if parent[t] == t as u32 && score[t] < 0.0 {
            flip[t] = true;
            turned += 1;
        }
    }
    for t in 0..nt {
        if flip[find(&mut parent, t as u32) as usize] {
            tris[t].swap(1, 2);
        }
    }
    turned
}

#[cfg(test)]
mod tests {
    use super::*;

    /// a square tube round the y axis, half-width `h`, from y 0 to `top`: its rings (bottom 0..4, top 4..8) and 8
    /// triangles facing out
    fn tube(h: f32, top: f32) -> (Vec<f32>, Vec<[u32; 3]>) {
        let c = [[h, h], [-h, h], [-h, -h], [h, -h]];
        let mut pos = Vec::new();
        for y in [0.0, top] {
            for k in c {
                pos.extend_from_slice(&[k[0], y, k[1]]);
            }
        }
        let mut tris = Vec::new();
        for i in 0..4u32 {
            let j = (i + 1) % 4;
            tris.push([i, i + 4, j]);
            tris.push([j, i + 4, j + 4]);
        }
        (pos, tris)
    }

    /// a closed box, half-size `h`, centred at `y`
    fn box_body(h: f32, y: f32) -> (Vec<f32>, Vec<[u32; 3]>) {
        let mut pos = Vec::new();
        for i in 0..8 {
            pos.extend_from_slice(&[if i & 1 == 0 { -h } else { h }, y + if i & 2 == 0 { -h } else { h }, if i & 4 == 0 { -h } else { h }]);
        }
        let f = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
        (pos, f.iter().flat_map(|q| [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]).collect())
    }

    /// a square in the plane x = `x`, from (y0, z0), `s` on a side, facing +x
    fn flap(pos: &mut Vec<f32>, tris: &mut Vec<[u32; 3]>, x: f32, y0: f32, z0: f32, s: f32) {
        let b = (pos.len() / 3) as u32;
        for (y, z) in [(y0, z0), (y0 + s, z0), (y0 + s, z0 + s), (y0, z0 + s)] {
            pos.extend_from_slice(&[x, y, z]);
        }
        tris.push([b, b + 1, b + 2]);
        tris.push([b, b + 2, b + 3]);
    }

    #[test]
    fn a_piece_facing_the_body_is_turned_out_and_one_facing_out_kept() {
        // the body: a small closed box round the origin; the garment: two square sheets beside it at x = ±0.2, the
        // one at +x wound to face the box (-x), the one at -x wound to face away (-x too: outward there)
        let bp = [-0.1f32, -0.1, -0.1, 0.1, -0.1, -0.1, 0.1, 0.1, -0.1, -0.1, 0.1, -0.1, -0.1, -0.1, 0.1, 0.1, -0.1, 0.1, 0.1, 0.1, 0.1, -0.1, 0.1, 0.1];
        let bt: Vec<[u32; 3]> = vec![[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
        let x = |s: f32| [s, -0.1, -0.1, s, 0.1, -0.1, s, 0.1, 0.1, s, -0.1, 0.1];
        let pos: Vec<f32> = x(0.2).into_iter().chain(x(-0.2)).collect();
        // ([a, b, c] faces (b − a) × (c − a): at x = 0.2, [0, 1, 2] faces +x, so [0, 2, 1] faces −x, the box; at
        // x = −0.2, [4, 6, 5] faces −x, away from it)
        let mut tris = vec![[0u32, 2, 1], [0, 3, 2], [4, 6, 5], [4, 7, 6]];
        let n = |t: [u32; 3], p: &[f32]| cross(sub(get(p, t[1] as usize), get(p, t[0] as usize)), sub(get(p, t[2] as usize), get(p, t[0] as usize)))[0];
        assert!(n(tris[0], &pos) < 0.0 && n(tris[2], &pos) < 0.0);
        let turned = face_out(&pos, &mut tris, &bp, &bt, 0.002);
        assert_eq!(turned, 1);
        assert!(n(tris[0], &pos) > 0.0 && n(tris[1], &pos) > 0.0, "the +x sheet now faces +x, away from the box");
        assert!(n(tris[2], &pos) < 0.0 && n(tris[3], &pos) < 0.0, "the −x sheet kept");
        assert_eq!(face_out(&pos, &mut tris, &bp, &bt, 0.002), 0, "a second pass turns nothing");
        // two closed tetrahedra beside the box, one wound outward (positive volume) and one inward: half of each faces
        // the box whichever way, so the volume decides
        let tet = |o: [f32; 3]| [o[0], o[1], o[2], o[0] + 0.05, o[1], o[2], o[0], o[1] + 0.05, o[2], o[0], o[1], o[2] + 0.05];
        let pos: Vec<f32> = tet([0.3, 0.0, 0.0]).into_iter().chain(tet([-0.35, 0.0, 0.0])).collect();
        let out_t = |b: u32| [[b, b + 2, b + 1], [b, b + 1, b + 3], [b, b + 3, b + 2], [b + 1, b + 2, b + 3]];
        let mut tris: Vec<[u32; 3]> = out_t(0).into_iter().chain(out_t(4).map(|t| [t[0], t[2], t[1]])).collect();
        let vol = |t: &[[u32; 3]], p: &[f32]| t.iter().map(|tr| dot(get(p, tr[0] as usize), cross(get(p, tr[1] as usize), get(p, tr[2] as usize)))).sum::<f32>();
        assert!(vol(&tris[..4], &pos) > 0.0 && vol(&tris[4..], &pos) < 0.0);
        assert_eq!(face_out(&pos, &mut tris, &bp, &bt, 0.002), 1);
        assert!(vol(&tris[..4], &pos) > 0.0 && vol(&tris[4..], &pos) > 0.0, "the inward one turned, the outward one kept");
    }

    #[test]
    fn the_outer_surface_takes_the_shell_and_its_seen_extras_and_leaves_the_scraps() {
        let (mut pos, mut tris) = tube(0.2, 0.4);
        flap(&mut pos, &mut tris, 0.22, 0.1, -0.05, 0.1); // a pocket's face, 2 cm off the front
        flap(&mut pos, &mut tris, 0.21, 0.3, 0.1, 0.02); // a tab, 1 cm off: a scrap
        let (bp, bt) = box_body(0.1, 0.2);
        let openings = vec![vec![0, 1, 2, 3], vec![4, 5, 6, 7]];
        let o = outer(&pos, &tris, &[], &openings, &bp, &bt).expect("an outer surface");
        assert_eq!(o.main.len(), 8, "the tube is the main piece");
        assert_eq!(o.pieces, 3, "the tube, the pocket and the tab");
        assert!((o.off - 0.1).abs() < 0.02, "the tube stands about 10 cm off the body: {}", o.off);
        assert_eq!(o.extras.len(), 1, "the pocket is an extra: {:?}", o.extras);
        let x = &o.extras[0];
        assert_eq!(x.tris, vec![8, 9]);
        assert!((x.p99 - 0.02).abs() < 1e-4 && (x.most - 0.02).abs() < 1e-4, "it stands 2 cm off: {x:?}");
        assert!((x.share - 0.01 / 0.64).abs() < 1e-6, "its share of the tube: {}", x.share);
        assert_eq!(o.scraps, 1);
        // rigid parts are never the outer surface
        let rigid: Vec<u8> = (0..pos.len() / 3).map(|v| u8::from(v >= 8)).collect();
        let r = outer(&pos, &tris, &rigid, &openings, &bp, &bt).unwrap();
        assert_eq!((r.main.len(), r.pieces, r.extras.len(), r.scraps), (8, 1, 0, 0));
        // with no piece bordering the openings there is none
        assert!(outer(&pos, &tris[8..], &[], &openings, &bp, &bt).is_none());
    }

    #[test]
    fn an_extra_seen_on_a_closed_part_takes_the_part_whole() {
        // (a closed box, 4 cm on a side, 5 mm off the tube's front: its face to the tube is not seen from outside)
        let (mut pos, mut tris) = tube(0.2, 0.4);
        let (bx, bt) = box_body(0.02, 0.2);
        let b = (pos.len() / 3) as u32;
        for v in bx.chunks_exact(3) {
            pos.extend_from_slice(&[v[0] + 0.225, v[1], v[2]]);
        }
        tris.extend(bt.iter().map(|t| [t[0] + b, t[1] + b, t[2] + b]));
        let (bp, btri) = box_body(0.1, 0.2);
        let openings = vec![vec![0, 1, 2, 3], vec![4, 5, 6, 7]];
        let o = outer(&pos, &tris, &[], &openings, &bp, &btri).unwrap();
        // (the box's face to the tube, its two triangles at x = 0.205, is not seen)
        let inner: Vec<u32> = (8..20u32).filter(|&t| tris[t as usize].iter().all(|&v| (pos[3 * v as usize] - 0.205).abs() < 1e-6)).collect();
        assert_eq!(inner.len(), 2);
        let seen = seen_counts(&pos, &tris, &inner, &bp, &btri, EXTRA_RAYS, 1.0);
        assert!(seen.iter().all(|&s| s < EXTRA_SEEN), "the face to the tube is not seen: {seen:?}");
        assert_eq!(o.extras.len(), 1, "{:?}", o.extras);
        assert_eq!(o.extras[0].tris, (8..20).collect::<Vec<u32>>(), "the box whole");
    }

    #[test]
    fn open_loops_walk_as_the_importer_walks_them() {
        let (_, tris) = tube(0.2, 0.4);
        let flat: Vec<u32> = tris.iter().flatten().copied().collect();
        let l = open_loops(8, &flat);
        // (the bottom ring walked from 0, the top from 4, each the way its triangles walk it)
        assert_eq!(l, vec![vec![0, 3, 2, 1], vec![4, 5, 6, 7]]);
    }

    #[test]
    fn a_remeshed_mesh_becomes_a_levels_cloth() {
        let (pos, tris) = tube(0.2, 0.4);
        // the remesh's output: each triangle its own corners (split at every seam), its own UVs, two materials
        let (mut p, mut uv, mut tri, mut mat) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for (t, tr) in tris.iter().enumerate() {
            for (k, &v) in tr.iter().enumerate() {
                p.extend_from_slice(&pos[3 * v as usize..3 * v as usize + 3]);
                uv.extend_from_slice(&[if t % 2 == 0 { 0.0 } else { -0.0 }, k as f32 * 0.5]);
                tri.push(tri.len() as u32);
            }
            mat.push((t % 2) as u32 ^ 1);
        }
        // the editor's openings, the top first, a little larger
        let mut ed = pos.clone();
        for v in ed.iter_mut().step_by(3) {
            *v *= 1.01;
        }
        let c = level_cloth(&p, &uv, &tri, &mat, &ed, &[vec![4, 5, 6, 7], vec![0, 1, 2, 3]]);
        assert_eq!(c.pos.len(), 24, "welded to the tube's 8 corners");
        assert_eq!(c.unmatched, 0);
        // (each opening its own ring, in the cloth's welded vertices)
        let ring = |l: &[u32]| l.iter().map(|&v| map_corner(&c.pos, &pos, v)).collect::<Vec<u32>>();
        assert_eq!(c.loops.iter().map(|l| l.0).collect::<Vec<_>>(), vec![0, 1]);
        let (mut a, mut b) = (c.loops[0].1.clone(), c.loops[1].1.clone());
        a.sort_unstable();
        b.sort_unstable();
        let (mut ra, mut rb) = (ring(&[4, 5, 6, 7]), ring(&[0, 1, 2, 3]));
        ra.sort_unstable();
        rb.sort_unstable();
        assert_eq!((a, b), (ra, rb), "the top ring to the first opening, the bottom to the second");
        assert_eq!(c.groups, vec![[0, 0, 4], [1, 4, 4]], "the triangles by material");
        // (−0 and 0 are one UV, so the render vertices are the corners with their three v's)
        assert!(c.split.len() <= 24 && c.split.len() >= 8, "{}", c.split.len());
        assert_eq!(c.indices.len(), 24);
    }

    /// the welded vertex at the tube's corner `v`
    fn map_corner(welded: &[f32], tube: &[f32], v: u32) -> u32 {
        (0..welded.len() / 3).find(|&w| welded[3 * w..3 * w + 3] == tube[3 * v as usize..3 * v as usize + 3]).unwrap() as u32
    }
}
