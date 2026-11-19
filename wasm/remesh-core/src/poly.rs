//! The new mesh while it is being made: positions and faces of three or four corners. What the quad engine or the
//! decimator returns is cleaned here (faces that are not faces, edges with three faces, sides facing the wrong way,
//! the small holes the quad extraction leaves), then relaxed along the surface and pulled back onto the original.

use crate::math::V3;
use crate::source::Source;
use std::collections::{HashMap, HashSet};

pub const NONE: u32 = u32::MAX;

#[derive(Clone, Default)]
pub struct PolyMesh {
    pub pos: Vec<V3>,
    /// a triangle's fourth corner is NONE
    pub faces: Vec<[u32; 4]>,
}

#[inline]
pub fn face_len(f: &[u32; 4]) -> usize {
    if f[3] == NONE {
        3
    } else {
        4
    }
}

#[inline]
fn ekey(a: u32, b: u32) -> (u32, u32) {
    (a.min(b), a.max(b))
}

/// per undirected edge: how many faces have it, and the first two of them
pub fn edge_map(faces: &[[u32; 4]]) -> HashMap<(u32, u32), (u32, [u32; 2])> {
    let mut m: HashMap<(u32, u32), (u32, [u32; 2])> = HashMap::with_capacity(faces.len() * 2);
    for (fi, f) in faces.iter().enumerate() {
        let n = face_len(f);
        for k in 0..n {
            let e = m.entry(ekey(f[k], f[(k + 1) % n])).or_insert((0, [NONE, NONE]));
            if e.0 < 2 {
                e.1[e.0 as usize] = fi as u32;
            }
            e.0 += 1;
        }
    }
    m
}

impl PolyMesh {
    pub fn quads(&self) -> usize {
        self.faces.iter().filter(|f| f[3] != NONE).count()
    }
    pub fn tris(&self) -> usize {
        self.faces.len() - self.quads()
    }
    /// along the face's normal, as long as its area
    pub fn area_vec(&self, f: &[u32; 4]) -> V3 {
        let (a, b, c) = (self.pos[f[0] as usize], self.pos[f[1] as usize], self.pos[f[2] as usize]);
        if f[3] == NONE {
            (b - a).cross(c - a) * 0.5
        } else {
            (c - a).cross(self.pos[f[3] as usize] - b) * 0.5
        }
    }
    pub fn center(&self, f: &[u32; 4]) -> V3 {
        let n = face_len(f);
        let mut c = V3::ZERO;
        for k in 0..n {
            c += self.pos[f[k] as usize];
        }
        c * (1.0 / n as f32)
    }
    pub fn mean_edge(&self) -> f32 {
        let (mut sum, mut n) = (0.0f64, 0usize);
        for f in &self.faces {
            let k = face_len(f);
            for i in 0..k {
                sum += (self.pos[f[i] as usize] - self.pos[f[(i + 1) % k] as usize]).len() as f64;
                n += 1;
            }
        }
        if n == 0 {
            0.0
        } else {
            (sum / n as f64) as f32
        }
    }
    pub fn area(&self) -> f32 {
        self.faces.iter().map(|f| self.area_vec(f).len() as f64).sum::<f64>() as f32
    }
    /// (edges with one face, edges with more than two)
    pub fn open_and_nonmanifold(&self) -> (usize, usize) {
        let m = edge_map(&self.faces);
        (m.values().filter(|e| e.0 == 1).count(), m.values().filter(|e| e.0 > 2).count())
    }
    /// drop the vertices no face uses
    pub fn compact(&mut self) {
        let mut map = vec![NONE; self.pos.len()];
        let mut pos = Vec::with_capacity(self.pos.len());
        for f in self.faces.iter_mut() {
            for i in f.iter_mut() {
                if *i == NONE {
                    continue;
                }
                if map[*i as usize] == NONE {
                    map[*i as usize] = pos.len() as u32;
                    pos.push(self.pos[*i as usize]);
                }
                *i = map[*i as usize];
            }
        }
        self.pos = pos;
    }
}

#[derive(Default, Debug, Clone)]
pub struct CleanReport {
    /// faces that were not faces (a corner twice, no area, crossed over themselves, a copy of another)
    pub dropped: usize,
    /// faces removed from edges that had three or more
    pub nonmanifold: usize,
    /// faces turned to face the way the original does
    pub flipped: usize,
    /// faces of pieces too small to keep (one or two faces on their own)
    pub stray: usize,
    pub holes_filled: usize,
    pub hole_faces: usize,
}

fn flip(f: &mut [u32; 4]) {
    if f[3] == NONE {
        f.swap(1, 2);
    } else {
        f.swap(1, 3);
    }
}

fn has_directed(f: &[u32; 4], a: u32, b: u32) -> bool {
    let n = face_len(f);
    (0..n).any(|k| f[k] == a && f[(k + 1) % n] == b)
}

/// make what a remesher returned a clean surface; `max_hole` is the longest hole (edges) that is closed; `orient`:
/// turn every piece to face the way the original does (for the quad engine, which decides its faces' sides itself;
/// not for the decimator, whose triangles are the original's own and already face its way: asking the nearest
/// surface would turn a panel round wherever another, facing the other way, lies just behind it)
pub fn clean(mesh: &mut PolyMesh, src: &Source, max_hole: usize, orient: bool) -> CleanReport {
    let mut rep = CleanReport::default();
    let nv = mesh.pos.len() as u32;
    let tiny = (src.diag * 1e-7) * (src.diag * 1e-7);

    // 1. faces that are not faces
    let mut faces: Vec<[u32; 4]> = Vec::with_capacity(mesh.faces.len());
    let mut seen: HashSet<[u32; 4]> = HashSet::with_capacity(mesh.faces.len());
    for f in &mesh.faces {
        let mut v = [NONE; 4];
        let mut k = 0usize;
        let mut bad = false;
        for &i in f {
            if i == NONE {
                continue;
            }
            if i >= nv || !mesh.pos[i as usize].finite() {
                bad = true;
                break;
            }
            if k > 0 && v[k - 1] == i {
                continue;
            }
            v[k] = i;
            k += 1;
        }
        if !bad && k > 1 && v[0] == v[k - 1] {
            k -= 1;
            v[k] = NONE;
        }
        if bad || k < 3 || (k == 4 && (v[0] == v[2] || v[1] == v[3])) {
            rep.dropped += 1;
            continue;
        }
        if mesh.area_vec(&v).len() <= tiny {
            rep.dropped += 1;
            continue;
        }
        if k == 4 {
            // crossed over itself: both ways of cutting it in two give halves facing opposite ways
            let p = |i: usize| mesh.pos[v[i] as usize];
            let n1 = (p(1) - p(0)).cross(p(2) - p(0));
            let n2 = (p(2) - p(0)).cross(p(3) - p(0));
            let m1 = (p(1) - p(0)).cross(p(3) - p(0));
            let m2 = (p(2) - p(1)).cross(p(3) - p(1));
            if n1.dot(n2) < 0.0 && m1.dot(m2) < 0.0 {
                rep.dropped += 1;
                continue;
            }
        }
        let mut key = v;
        key.sort_unstable();
        if !seen.insert(key) {
            rep.dropped += 1;
            continue;
        }
        faces.push(v);
    }
    mesh.faces = faces;

    // 2. an edge keeps its two largest faces
    for _ in 0..4 {
        let m = edge_map(&mesh.faces);
        let bad: HashSet<(u32, u32)> = m.iter().filter(|(_, e)| e.0 > 2).map(|(k, _)| *k).collect();
        if bad.is_empty() {
            break;
        }
        let mut at: HashMap<(u32, u32), Vec<u32>> = HashMap::new();
        for (fi, f) in mesh.faces.iter().enumerate() {
            let n = face_len(f);
            for k in 0..n {
                let e = ekey(f[k], f[(k + 1) % n]);
                if bad.contains(&e) {
                    at.entry(e).or_default().push(fi as u32);
                }
            }
        }
        let mut kill = vec![false; mesh.faces.len()];
        for fs in at.values_mut() {
            fs.sort_by(|a, b| {
                let (aa, ab) = (mesh.area_vec(&mesh.faces[*a as usize]).len2(), mesh.area_vec(&mesh.faces[*b as usize]).len2());
                ab.total_cmp(&aa).then(a.cmp(b))
            });
            for &f in &fs[2..] {
                kill[f as usize] = true;
            }
        }
        let before = mesh.faces.len();
        let mut k = 0;
        mesh.faces.retain(|_| {
            k += 1;
            !kill[k - 1]
        });
        rep.nonmanifold += before - mesh.faces.len();
    }

    // 3. one facing a piece, and that the original's
    let m = edge_map(&mesh.faces);
    let nf = mesh.faces.len();
    let mut comp = vec![NONE; nf];
    let mut comps: Vec<Vec<u32>> = Vec::new();
    for start in 0..nf {
        if comp[start] != NONE {
            continue;
        }
        let c = comps.len() as u32;
        comp[start] = c;
        let mut list = vec![start as u32];
        let mut head = 0;
        while head < list.len() {
            let fi = list[head] as usize;
            head += 1;
            let f = mesh.faces[fi];
            let n = face_len(&f);
            for k in 0..n {
                let (a, b) = (f[k], f[(k + 1) % n]);
                let Some(e) = m.get(&ekey(a, b)) else { continue };
                if e.0 != 2 {
                    continue;
                }
                let g = if e.1[0] as usize == fi { e.1[1] } else { e.1[0] } as usize;
                if comp[g] != NONE {
                    continue;
                }
                if orient && has_directed(&mesh.faces[g], a, b) {
                    flip(&mut mesh.faces[g]);
                }
                comp[g] = c;
                list.push(g as u32);
            }
        }
        comps.push(list);
    }
    let mut kill = vec![false; nf];
    for list in &comps {
        if list.len() <= 2 && nf > 8 {
            for &f in list {
                kill[f as usize] = true;
            }
            rep.stray += list.len();
            continue;
        }
        if !orient {
            continue;
        }
        let step = (list.len() / 300).max(1);
        let mut vote = 0.0f32;
        for &fi in list.iter().step_by(step) {
            let f = &mesh.faces[fi as usize];
            let av = mesh.area_vec(f);
            if let Some(h) = src.closest(mesh.center(f), f32::INFINITY) {
                vote += av.dot(src.normal_at(&h));
            }
        }
        if vote < 0.0 {
            for &fi in list {
                flip(&mut mesh.faces[fi as usize]);
            }
            rep.flipped += list.len();
        }
    }
    if rep.stray > 0 {
        let mut k = 0;
        mesh.faces.retain(|_| {
            k += 1;
            !kill[k - 1]
        });
    }

    // 4. the small holes: loops of open edges with the original surface across them
    if max_hole >= 3 {
        fill_holes(mesh, src, max_hole, &mut rep);
    }
    mesh.compact();
    rep
}

fn fill_holes(mesh: &mut PolyMesh, src: &Source, max_hole: usize, rep: &mut CleanReport) {
    let mut directed: HashSet<(u32, u32)> = HashSet::with_capacity(mesh.faces.len() * 4);
    for f in &mesh.faces {
        let n = face_len(f);
        for k in 0..n {
            directed.insert((f[k], f[(k + 1) % n]));
        }
    }
    // an open edge a -> b, walked the other way: what a face closing the hole would have
    let mut out: HashMap<u32, Vec<u32>> = HashMap::new();
    for &(a, b) in &directed {
        if !directed.contains(&(b, a)) {
            out.entry(b).or_default().push(a);
        }
    }
    let mut starts: Vec<u32> = out.keys().copied().collect();
    starts.sort_unstable();
    for v in out.values_mut() {
        v.sort_unstable();
    }
    let mut loops: Vec<Vec<u32>> = Vec::new();
    for s in starts {
        while let Some(first) = out.get_mut(&s).and_then(|v| v.pop()) {
            let mut lp = vec![s];
            let mut cur = first;
            let mut ok = true;
            while cur != s {
                lp.push(cur);
                match out.get_mut(&cur).and_then(|v| v.pop()) {
                    Some(nx) => cur = nx,
                    None => {
                        ok = false;
                        break;
                    }
                }
                if lp.len() > 200_000 {
                    ok = false;
                    break;
                }
            }
            if ok {
                loops.push(lp);
            }
        }
    }
    for lp in loops {
        let k = lp.len();
        if k < 3 || k > max_hole {
            continue;
        }
        let mut sorted = lp.clone();
        sorted.sort_unstable();
        if sorted.windows(2).any(|w| w[0] == w[1]) {
            continue;
        }
        let mut c = V3::ZERO;
        let mut edge = 0.0f32;
        for (i, &v) in lp.iter().enumerate() {
            c += mesh.pos[v as usize];
            edge += (mesh.pos[v as usize] - mesh.pos[lp[(i + 1) % k] as usize]).len();
        }
        c = c * (1.0 / k as f32);
        edge /= k as f32;
        // an opening the model has runs along the original's open edges; a hole the remesher left does not
        let along = lp.iter().filter(|&&v| src.boundary_dist(mesh.pos[v as usize], edge * 1.25).is_some()).count();
        if along * 2 >= k {
            continue;
        }
        let before = mesh.faces.len();
        if k <= 8 {
            // quads cut off the loop, squarest first, until four or three corners are left
            let mut cyc = lp;
            while cyc.len() > 4 {
                let n = cyc.len();
                let (mut best, mut best_err) = (0usize, f32::INFINITY);
                for i in 0..n {
                    let q = [cyc[i], cyc[(i + 1) % n], cyc[(i + 2) % n], cyc[(i + 3) % n]];
                    let mut err = 0.0;
                    for j in 0..4 {
                        let a = crate::math::corner_angle(mesh.pos[q[(j + 3) % 4] as usize], mesh.pos[q[j] as usize], mesh.pos[q[(j + 1) % 4] as usize]);
                        err += (a - std::f32::consts::FRAC_PI_2).abs();
                    }
                    if err < best_err {
                        best_err = err;
                        best = i;
                    }
                }
                mesh.faces.push([cyc[best], cyc[(best + 1) % n], cyc[(best + 2) % n], cyc[(best + 3) % n]]);
                let (r1, r2) = ((best + 1) % n, (best + 2) % n);
                let mut i = 0;
                cyc.retain(|_| {
                    i += 1;
                    i - 1 != r1 && i - 1 != r2
                });
            }
            if cyc.len() == 4 {
                mesh.faces.push([cyc[0], cyc[1], cyc[2], cyc[3]]);
            } else if cyc.len() == 3 {
                mesh.faces.push([cyc[0], cyc[1], cyc[2], NONE]);
            }
        } else {
            // a longer loop: quads from a vertex in its middle (on the original, where that is near), each taking
            // two of the loop's edges; an odd loop's last edge takes a triangle
            let r = lp.iter().map(|&v| (mesh.pos[v as usize] - c).len()).sum::<f32>() / k as f32;
            mesh.pos.push(src.closest(c, r).map_or(c, |h| h.p));
            let m = mesh.pos.len() as u32 - 1;
            let mut i = 0;
            while i + 2 <= k {
                mesh.faces.push([lp[i], lp[i + 1], lp[(i + 2) % k], m]);
                i += 2;
            }
            if k % 2 == 1 {
                mesh.faces.push([lp[k - 1], lp[0], m, NONE]);
            }
        }
        rep.holes_filled += 1;
        rep.hole_faces += mesh.faces.len() - before;
    }
}

/// `iters` rounds of moving each vertex towards the middle of its neighbours along the surface, each followed by a
/// pull back onto the original; with no rounds, the pull alone. Vertices on an open edge stay where they are.
pub fn relax_project(mesh: &mut PolyMesh, src: &Source, iters: u32) {
    let nv = mesh.pos.len();
    if nv == 0 {
        return;
    }
    let mut directed: HashSet<(u32, u32)> = HashSet::with_capacity(mesh.faces.len() * 4);
    for f in &mesh.faces {
        let n = face_len(f);
        for k in 0..n {
            directed.insert((f[k], f[(k + 1) % n]));
        }
    }
    let mut fixed = vec![false; nv];
    for &(a, b) in &directed {
        if !directed.contains(&(b, a)) {
            fixed[a as usize] = true;
            fixed[b as usize] = true;
        }
    }
    let reach = mesh.mean_edge() * 2.5;
    for it in 0..=iters {
        let mut vn = vec![V3::ZERO; nv];
        for f in &mesh.faces {
            let av = mesh.area_vec(f);
            for k in 0..face_len(f) {
                vn[f[k] as usize] += av;
            }
        }
        // (round 0 is the pull alone)
        if it > 0 {
            let mut sum = vec![V3::ZERO; nv];
            let mut cnt = vec![0u32; nv];
            for f in &mesh.faces {
                let n = face_len(f);
                for k in 0..n {
                    let (a, b) = (f[k] as usize, f[(k + 1) % n] as usize);
                    sum[a] += mesh.pos[b];
                    cnt[a] += 1;
                    sum[b] += mesh.pos[a];
                    cnt[b] += 1;
                }
            }
            for v in 0..nv {
                if fixed[v] || cnt[v] == 0 {
                    continue;
                }
                let n = vn[v].norm();
                let mut d = sum[v] * (1.0 / cnt[v] as f32) - mesh.pos[v];
                d = d - n * d.dot(n);
                mesh.pos[v] = mesh.pos[v] + d * 0.5;
            }
        }
        for v in 0..nv {
            if fixed[v] {
                continue;
            }
            if let Some(h) = src.closest(mesh.pos[v], reach) {
                let n = vn[v].norm();
                if n == V3::ZERO || src.normal_at(&h).dot(n) > 0.0 {
                    mesh.pos[v] = h.p;
                }
            }
        }
    }
}

/// how far the new surface is from the original, as shares of the model's size: (mean, most), over the new mesh's
/// vertices and face middles
pub fn deviation(mesh: &PolyMesh, src: &Source) -> (f32, f32) {
    let (mut sum, mut n, mut most) = (0.0f64, 0usize, 0.0f32);
    let mut probe = |p: V3| {
        if let Some(h) = src.closest(p, f32::INFINITY) {
            let d = h.d.sqrt();
            sum += d as f64;
            n += 1;
            most = most.max(d);
        }
    };
    for p in &mesh.pos {
        probe(*p);
    }
    for f in &mesh.faces {
        probe(mesh.center(f));
    }
    if n == 0 {
        return (0.0, 0.0);
    }
    ((sum / n as f64) as f32 / src.diag, most / src.diag)
}

/// the two triangles a quad is drawn and baked as: cut along the diagonal that bends it least
pub fn split_quad(pos: &[V3], q: [u32; 4]) -> [[u32; 3]; 2] {
    let p = |i: usize| pos[q[i] as usize];
    let a = (p(1) - p(0)).cross(p(2) - p(0)).norm().dot((p(2) - p(0)).cross(p(3) - p(0)).norm());
    let b = (p(2) - p(1)).cross(p(3) - p(1)).norm().dot((p(3) - p(1)).cross(p(0) - p(1)).norm());
    if a >= b {
        [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    } else {
        [[q[1], q[2], q[3]], [q[1], q[3], q[0]]]
    }
}
