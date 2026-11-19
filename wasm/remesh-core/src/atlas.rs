//! New UVs for the new mesh, made for baking into: the faces are grouped by which way they face (a handful of
//! directions chosen for the model), each connected group is laid flat by looking straight down its direction, turned
//! to its narrowest box, and the boxes are packed into the square at one scale, so a texel covers the same area of
//! surface everywhere (but for the slope within a group, at most 1 / cos(angle)).
//!
//! The mesh that comes out is the one drawn and exported: vertices are split where two groups meet (a UV seam) and
//! where an edge is sharper than the crease angle (two normals).

use crate::math::{corner_angle, V3};
use crate::poly::{edge_map, face_len, split_quad, PolyMesh, NONE};
use crate::source::tangents;
use std::collections::{HashMap, HashSet};

#[derive(Default)]
pub struct Unwrapped {
    pub pos: Vec<V3>,
    pub nrm: Vec<V3>,
    /// u from the left, v from the top (glTF's)
    pub uv: Vec<[f32; 2]>,
    pub tan: Vec<[f32; 4]>,
    /// what is drawn and baked: each quad as two triangles
    pub tris: Vec<[u32; 3]>,
    /// the faces themselves over the same vertices (a triangle's fourth corner is NONE)
    pub faces: Vec<[u32; 4]>,
    /// the faces' edges as pairs of vertices, each edge once
    pub wire: Vec<u32>,
    pub charts: usize,
    /// the share of the square the charts' boxes cover
    pub fill: f32,
    /// atlas widths a unit of length
    pub scale: f32,
}

struct Chart {
    faces: Vec<u32>,
    /// mesh vertex to its place in `xy`
    local: HashMap<u32, u32>,
    xy: Vec<[f32; 2]>,
    w: f32,
    h: f32,
    at: [f32; 2],
}

struct Skyline {
    /// (x, y, width), left to right, covering 0..1
    segs: Vec<(f32, f32, f32)>,
}

impl Skyline {
    fn new() -> Self {
        Skyline { segs: vec![(0.0, 0.0, 1.0)] }
    }
    fn fit(&self, i: usize, w: f32, h: f32) -> Option<f32> {
        let x = self.segs[i].0;
        if x + w > 1.0 + 1e-6 {
            return None;
        }
        let (mut y, mut left, mut j) = (0.0f32, w, i);
        while left > 1e-7 {
            if j >= self.segs.len() {
                return None;
            }
            y = y.max(self.segs[j].1);
            left -= self.segs[j].2;
            j += 1;
        }
        if y + h > 1.0 + 1e-6 {
            None
        } else {
            Some(y)
        }
    }
    fn insert(&mut self, w: f32, h: f32) -> Option<(f32, f32)> {
        let mut best: Option<(usize, f32)> = None;
        for i in 0..self.segs.len() {
            if let Some(y) = self.fit(i, w, h) {
                if best.map_or(true, |(_, by)| y < by - 1e-7) {
                    best = Some((i, y));
                }
            }
        }
        let (i, y) = best?;
        let x = self.segs[i].0;
        let end = x + w;
        self.segs.insert(i, (x, y + h, w));
        let k = i + 1;
        while k < self.segs.len() {
            let (sx, sy, sw) = self.segs[k];
            if sx >= end - 1e-7 {
                break;
            }
            let s_end = sx + sw;
            if s_end <= end + 1e-7 {
                self.segs.remove(k);
            } else {
                self.segs[k] = (end, sy, s_end - end);
                break;
            }
        }
        // (neighbours at one height become one segment)
        let mut j = 0;
        while j + 1 < self.segs.len() {
            if (self.segs[j].1 - self.segs[j + 1].1).abs() < 1e-7 {
                self.segs[j].2 += self.segs[j + 1].2;
                self.segs.remove(j + 1);
            } else {
                j += 1;
            }
        }
        Some((x, y))
    }
}

/// place every box (w, h) scaled by `s` and grown by `pad`; None if they do not all fit
fn pack(sizes: &[(f32, f32)], order: &[usize], s: f32, pad: f32) -> Option<Vec<[f32; 2]>> {
    let mut sky = Skyline::new();
    let mut at = vec![[0.0f32; 2]; sizes.len()];
    for &i in order {
        let (w, h) = (sizes[i].0 * s + pad, sizes[i].1 * s + pad);
        let (x, y) = sky.insert(w, h)?;
        at[i] = [x + pad * 0.5, y + pad * 0.5];
    }
    Some(at)
}

/// the turn (cos, sin) that lays the points' narrowest bounding box along the axes
fn narrowest_box(pts: &[[f32; 2]]) -> (f32, f32) {
    if pts.len() < 3 {
        return (1.0, 0.0);
    }
    // convex hull (monotone chain)
    let mut p: Vec<[f32; 2]> = pts.to_vec();
    p.sort_by(|a, b| a[0].total_cmp(&b[0]).then(a[1].total_cmp(&b[1])));
    p.dedup();
    if p.len() < 3 {
        return (1.0, 0.0);
    }
    let cross = |o: [f32; 2], a: [f32; 2], b: [f32; 2]| (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    let mut hull: Vec<[f32; 2]> = Vec::with_capacity(p.len() * 2);
    for &q in &p {
        while hull.len() >= 2 && cross(hull[hull.len() - 2], hull[hull.len() - 1], q) <= 0.0 {
            hull.pop();
        }
        hull.push(q);
    }
    let lower = hull.len() + 1;
    for &q in p.iter().rev().skip(1) {
        while hull.len() >= lower && cross(hull[hull.len() - 2], hull[hull.len() - 1], q) <= 0.0 {
            hull.pop();
        }
        hull.push(q);
    }
    hull.pop();
    let n = hull.len();
    if n < 3 {
        return (1.0, 0.0);
    }
    let step = (n / 128).max(1);
    let (mut best, mut best_area) = ((1.0f32, 0.0f32), f32::INFINITY);
    for i in (0..n).step_by(step) {
        let (a, b) = (hull[i], hull[(i + 1) % n]);
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let l = (dx * dx + dy * dy).sqrt();
        if l < 1e-20 {
            continue;
        }
        let (c, s) = (dx / l, dy / l);
        let (mut x0, mut x1, mut y0, mut y1) = (f32::INFINITY, f32::NEG_INFINITY, f32::INFINITY, f32::NEG_INFINITY);
        for q in &hull {
            // turned by minus the edge's angle
            let x = q[0] * c + q[1] * s;
            let y = -q[0] * s + q[1] * c;
            x0 = x0.min(x);
            x1 = x1.max(x);
            y0 = y0.min(y);
            y1 = y1.max(y);
        }
        let area = (x1 - x0) * (y1 - y0);
        if area < best_area {
            best_area = area;
            best = (c, -s);
        }
    }
    best
}

/// `angle_deg`: how far a face may lean from its group's direction; `crease_deg`: edges sharper than this get two
/// normals (180 for none); `pad`: the gap kept between charts, as a share of the atlas's side
pub fn unwrap(mesh: &PolyMesh, angle_deg: f32, crease_deg: f32, pad: f32) -> Unwrapped {
    let nf = mesh.faces.len();
    let nv = mesh.pos.len();
    if nf == 0 {
        return Unwrapped::default();
    }
    let av: Vec<V3> = mesh.faces.iter().map(|f| mesh.area_vec(f)).collect();
    let farea: Vec<f32> = av.iter().map(|a| a.len()).collect();
    let fnrm: Vec<V3> = av.iter().map(|a| a.norm()).collect();

    // the directions: the largest face not yet within reach of one starts the next, which then settles on the mean
    // of the faces within its reach
    let cos_t = angle_deg.clamp(10.0, 85.0).to_radians().cos();
    let mut axis_of = vec![NONE; nf];
    let mut axes: Vec<V3> = Vec::new();
    loop {
        let mut seed = None;
        let mut big = 0.0f32;
        for f in 0..nf {
            if axis_of[f] == NONE && farea[f] > big {
                big = farea[f];
                seed = Some(f);
            }
        }
        let Some(s) = seed else { break };
        let mut d = fnrm[s];
        for _ in 0..3 {
            let mut acc = V3::ZERO;
            for f in 0..nf {
                if axis_of[f] == NONE && fnrm[f].dot(d) > cos_t {
                    acc += av[f];
                }
            }
            let nd = acc.norm();
            if nd == V3::ZERO || fnrm[s].dot(nd) <= cos_t {
                break;
            }
            d = nd;
        }
        let id = axes.len() as u32;
        axes.push(d);
        for f in 0..nf {
            if axis_of[f] == NONE && fnrm[f].dot(d) > cos_t {
                axis_of[f] = id;
            }
        }
        if axes.len() >= 256 {
            break;
        }
    }
    if axes.is_empty() {
        axes.push(crate::math::v3(0.0, 1.0, 0.0));
    }
    let nearest_axis = |n: V3| -> u32 {
        let (mut best, mut bd) = (0u32, f32::NEG_INFINITY);
        for (i, a) in axes.iter().enumerate() {
            let d = n.dot(*a);
            if d > bd {
                bd = d;
                best = i as u32;
            }
        }
        best
    };
    for f in 0..nf {
        axis_of[f] = nearest_axis(fnrm[f]);
    }

    // charts: faces joined across an edge that share a direction
    let edges = edge_map(&mesh.faces);
    let flood = |axis_of: &[u32]| -> (Vec<u32>, Vec<Vec<u32>>) {
        let mut chart = vec![NONE; nf];
        let mut lists: Vec<Vec<u32>> = Vec::new();
        for start in 0..nf {
            if chart[start] != NONE {
                continue;
            }
            let c = lists.len() as u32;
            chart[start] = c;
            let mut list = vec![start as u32];
            let mut head = 0;
            while head < list.len() {
                let fi = list[head] as usize;
                head += 1;
                let f = &mesh.faces[fi];
                let n = face_len(f);
                for k in 0..n {
                    let (a, b) = (f[k], f[(k + 1) % n]);
                    let Some(e) = edges.get(&(a.min(b), a.max(b))) else { continue };
                    if e.0 != 2 {
                        continue;
                    }
                    let g = if e.1[0] as usize == fi { e.1[1] } else { e.1[0] } as usize;
                    if chart[g] == NONE && axis_of[g] == axis_of[fi] {
                        chart[g] = c;
                        list.push(g as u32);
                    }
                }
            }
            lists.push(list);
        }
        (chart, lists)
    };
    let (mut chart, mut lists) = flood(&axis_of);

    // a chart of one or two faces joins the neighbour it shares the most edge with, where it can still be seen from
    // that neighbour's direction
    let mut small: Vec<usize> = (0..lists.len()).filter(|&c| lists[c].len() <= 2).collect();
    if !small.is_empty() && small.len() < lists.len() {
        small.sort_by(|a, b| lists[*a].len().cmp(&lists[*b].len()));
        let mut changed = false;
        for &c in &small {
            let mut shared: HashMap<u32, f32> = HashMap::new();
            for &fi in &lists[c] {
                let f = &mesh.faces[fi as usize];
                let n = face_len(f);
                for k in 0..n {
                    let (a, b) = (f[k], f[(k + 1) % n]);
                    let Some(e) = edges.get(&(a.min(b), a.max(b))) else { continue };
                    if e.0 != 2 {
                        continue;
                    }
                    let g = if e.1[0] == fi { e.1[1] } else { e.1[0] } as usize;
                    if chart[g] as usize != c {
                        *shared.entry(axis_of[g]).or_insert(0.0) += (mesh.pos[a as usize] - mesh.pos[b as usize]).len();
                    }
                }
            }
            let mut cands: Vec<(u32, f32)> = shared.into_iter().collect();
            cands.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
            for (ax, _) in cands {
                if lists[c].iter().all(|&fi| fnrm[fi as usize].dot(axes[ax as usize]) > 0.25) {
                    for &fi in &lists[c] {
                        axis_of[fi as usize] = ax;
                    }
                    changed = true;
                    break;
                }
            }
        }
        if changed {
            let r = flood(&axis_of);
            chart = r.0;
            lists = r.1;
        }
    }

    // each chart flat, turned to its narrowest box
    let mut charts: Vec<Chart> = Vec::with_capacity(lists.len());
    for list in lists {
        let axis = axes[axis_of[list[0] as usize] as usize];
        let (t, b) = axis.basis();
        let mut local: HashMap<u32, u32> = HashMap::new();
        let mut xy: Vec<[f32; 2]> = Vec::new();
        for &fi in &list {
            let f = &mesh.faces[fi as usize];
            for k in 0..face_len(f) {
                local.entry(f[k]).or_insert_with(|| {
                    let p = mesh.pos[f[k] as usize];
                    xy.push([p.dot(t), p.dot(b)]);
                    xy.len() as u32 - 1
                });
            }
        }
        let (c, s) = narrowest_box(&xy);
        let (mut x0, mut x1, mut y0, mut y1) = (f32::INFINITY, f32::NEG_INFINITY, f32::INFINITY, f32::NEG_INFINITY);
        for q in xy.iter_mut() {
            *q = [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
            x0 = x0.min(q[0]);
            x1 = x1.max(q[0]);
            y0 = y0.min(q[1]);
            y1 = y1.max(q[1]);
        }
        let (mut w, mut h) = (x1 - x0, y1 - y0);
        if h > w {
            // a quarter turn, so the long side lies along x
            for q in xy.iter_mut() {
                *q = [q[1] - y0, x1 - q[0]];
            }
            std::mem::swap(&mut w, &mut h);
        } else {
            for q in xy.iter_mut() {
                *q = [q[0] - x0, q[1] - y0];
            }
        }
        charts.push(Chart { faces: list, local, xy, w, h, at: [0.0, 0.0] });
    }

    // pack at the largest scale at which they all fit
    let sizes: Vec<(f32, f32)> = charts.iter().map(|c| (c.w, c.h)).collect();
    let mut order: Vec<usize> = (0..charts.len()).collect();
    order.sort_by(|a, b| sizes[*b].1.total_cmp(&sizes[*a].1).then(sizes[*b].0.total_cmp(&sizes[*a].0)).then(a.cmp(b)));
    let total: f32 = sizes.iter().map(|s| s.0 * s.1).sum::<f32>().max(1e-30);
    let widest = sizes.iter().map(|s| s.0.max(s.1)).fold(0.0f32, f32::max).max(1e-30);
    let mut pad = pad.clamp(0.0, 0.05);
    let mut hi = (1.0 / total.sqrt()).min((1.0 - pad) / widest);
    let mut lo = 0.0f32;
    let mut placed = None;
    for _ in 0..18 {
        let mid = (lo + hi) * 0.5;
        match pack(&sizes, &order, mid, pad) {
            Some(at) => {
                lo = mid;
                placed = Some(at);
            }
            None => hi = mid,
        }
    }
    while placed.is_none() {
        // (so many charts that the gaps alone do not fit: give the gaps up)
        pad *= 0.5;
        lo = if lo > 0.0 { lo * 0.5 } else { hi * 0.25 };
        placed = pack(&sizes, &order, lo, pad);
        if pad < 1e-6 {
            placed = Some(vec![[0.0, 0.0]; sizes.len()]);
            lo = (1.0 / widest).min(1.0) * 0.5;
        }
    }
    let scale = lo;
    for (c, at) in charts.iter_mut().zip(placed.unwrap()) {
        c.at = at;
    }

    // corner normals
    let mut vstart = vec![0u32; nv + 1];
    for f in &mesh.faces {
        for k in 0..face_len(f) {
            vstart[f[k] as usize + 1] += 1;
        }
    }
    for v in 0..nv {
        vstart[v + 1] += vstart[v];
    }
    let mut fill = vstart.clone();
    let mut vfaces = vec![0u32; vstart[nv] as usize];
    let mut vangle = vec![0.0f32; vstart[nv] as usize];
    for (fi, f) in mesh.faces.iter().enumerate() {
        let n = face_len(f);
        for k in 0..n {
            let v = f[k] as usize;
            let slot = fill[v] as usize;
            fill[v] += 1;
            vfaces[slot] = fi as u32;
            vangle[slot] = corner_angle(mesh.pos[f[(k + n - 1) % n] as usize], mesh.pos[v], mesh.pos[f[(k + 1) % n] as usize]);
        }
    }
    let smooth_all = crease_deg >= 179.0;
    let cos_c = crease_deg.clamp(0.0, 180.0).to_radians().cos();
    let corner_normal = |fi: usize, v: usize| -> V3 {
        let mut acc = V3::ZERO;
        for s in vstart[v] as usize..vstart[v + 1] as usize {
            let g = vfaces[s] as usize;
            if smooth_all || g == fi || fnrm[fi].dot(fnrm[g]) >= cos_c {
                acc += fnrm[g] * vangle[s].max(1e-4);
            }
        }
        let n = acc.norm();
        if n == V3::ZERO {
            fnrm[fi]
        } else {
            n
        }
    };

    // the mesh that is drawn: a vertex for each (mesh vertex, chart, normal)
    let mut out = Unwrapped { charts: charts.len(), scale, ..Default::default() };
    let mut key: HashMap<(u32, u32, [i16; 3]), u32> = HashMap::with_capacity(nv * 2);
    let mut face_out = vec![[NONE; 4]; nf];
    for (ci, c) in charts.iter().enumerate() {
        out.fill += c.w * c.h * scale * scale;
        for &fi in &c.faces {
            let f = &mesh.faces[fi as usize];
            for k in 0..face_len(f) {
                let v = f[k];
                let n = corner_normal(fi as usize, v as usize);
                let q = [(n.x * 512.0).round() as i16, (n.y * 512.0).round() as i16, (n.z * 512.0).round() as i16];
                let id = *key.entry((v, ci as u32, q)).or_insert_with(|| {
                    let xy = c.xy[c.local[&v] as usize];
                    out.pos.push(mesh.pos[v as usize]);
                    out.nrm.push(n);
                    // (the chart was laid out with y up; the image's rows run down)
                    out.uv.push([c.at[0] + xy[0] * scale, 1.0 - (c.at[1] + xy[1] * scale)]);
                    out.pos.len() as u32 - 1
                });
                face_out[fi as usize][k] = id;
            }
        }
    }
    let _ = chart;
    let mut seen: HashSet<(u32, u32)> = HashSet::with_capacity(nf * 2);
    for (fi, f) in mesh.faces.iter().enumerate() {
        let o = face_out[fi];
        let n = face_len(f);
        for k in 0..n {
            let (a, b) = (f[k], f[(k + 1) % n]);
            if seen.insert((a.min(b), a.max(b))) {
                out.wire.push(o[k]);
                out.wire.push(o[(k + 1) % n]);
            }
        }
        if n == 3 {
            out.tris.push([o[0], o[1], o[2]]);
        } else {
            let two = split_quad(&out.pos, o);
            out.tris.push(two[0]);
            out.tris.push(two[1]);
        }
    }
    out.faces = face_out;
    out.tan = tangents(&out.pos, &out.nrm, &out.uv, &out.tris);
    out
}
