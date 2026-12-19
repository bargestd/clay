//! A thin part (a lattice brace, a ring of them, a cable, a rod, a ladder) as the lines down its middle: the surface is
//! cut into bands by how far they are along it from its one end, each band's connected pieces are the nodes of a graph
//! (a Reeb graph), the graph's runs are straightened, and each straight run becomes one segment with a radius. A part
//! that is not thin gives None and stays a mesh.
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};

pub type P = [f32; 3];
#[derive(Clone, Copy, Debug)]
pub struct Seg { pub a: P, pub b: P, pub r: f32 }

fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
pub fn len(a: P) -> f32 { dot(a, a).sqrt() }
pub fn dist(a: P, b: P) -> f32 { len(sub(a, b)) }
/// how far p is from the segment ab
fn off(p: P, a: P, b: P) -> f32 {
    let d = sub(b, a);
    let t = (dot(sub(p, a), d) / dot(d, d).max(1e-12)).clamp(0.0, 1.0);
    dist(p, [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t])
}

pub fn weld(tris: &[[P; 3]]) -> (Vec<P>, Vec<[u32; 3]>) {
    let mut id = HashMap::new();
    let mut v = Vec::new();
    let mut t = Vec::new();
    for q in tris {
        let k = q.map(|p| *id.entry(p.map(|x| (x * 2e4).round() as i32)).or_insert_with(|| { v.push(p); v.len() as u32 - 1 }));
        if k[0] != k[1] && k[1] != k[2] && k[0] != k[2] { t.push(k); }
    }
    (v, t)
}

pub fn skeleton(tris: &[[P; 3]], max_r: f32) -> Option<Vec<Seg>> {
    let (mut v, mut t) = weld(tris);
    if t.len() < 4 { return None; }
    let area: f32 = t.iter().map(|q| { let (a, b) = (sub(v[q[1] as usize], v[q[0] as usize]), sub(v[q[2] as usize], v[q[0] as usize])); let c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; 0.5 * len(c) }).sum();
    // every edge longer than h cut at its middle, until none is
    let h = 0.06;
    let mut mid: HashMap<(u32, u32), u32> = HashMap::new();
    let mut done = Vec::new();
    while let Some(q) = t.pop() {
        let e = [0, 1, 2].map(|k| dist(v[q[k] as usize], v[q[(k + 1) % 3] as usize]));
        let k = if e[0] >= e[1] && e[0] >= e[2] { 0 } else if e[1] >= e[2] { 1 } else { 2 };
        if e[k] <= h { done.push(q); continue; }
        if done.len() + t.len() > 400_000 { return None; }
        let (a, b, c) = (q[k], q[(k + 1) % 3], q[(k + 2) % 3]);
        let m = *mid.entry((a.min(b), a.max(b))).or_insert_with(|| { let (p, r) = (v[a as usize], v[b as usize]); v.push([(p[0] + r[0]) / 2.0, (p[1] + r[1]) / 2.0, (p[2] + r[2]) / 2.0]); v.len() as u32 - 1 });
        t.push([a, m, c]); t.push([m, b, c]);
    }
    let n = v.len();
    let mut adj: Vec<Vec<u32>> = vec![Vec::new(); n];
    for q in &done { for k in 0..3 { let (a, b) = (q[k], q[(k + 1) % 3]); adj[a as usize].push(b); adj[b as usize].push(a); } }
    let walk = |s: usize| {
        let mut d = vec![f32::MAX; n];
        let mut heap = BinaryHeap::new();
        d[s] = 0.0; heap.push(Reverse((0u32, s as u32)));
        while let Some(Reverse((c, a))) = heap.pop() {
            if c as f32 * 1e-5 > d[a as usize] + 2e-5 { continue; }
            for &b in &adj[a as usize] {
                let nd = d[a as usize] + dist(v[a as usize], v[b as usize]);
                if nd < d[b as usize] - 1e-5 { d[b as usize] = nd; heap.push(Reverse(((nd * 1e5) as u32, b))); }
            }
        }
        d
    };
    let d0 = walk(0);
    let s = (0..n).filter(|&i| d0[i] < f32::MAX).max_by(|&a, &b| d0[a].total_cmp(&d0[b]))?;
    let d = walk(s);
    // bands, and their connected pieces
    let w = 0.12;
    let band: Vec<i32> = d.iter().map(|x| if *x == f32::MAX { -1 } else { (x / w) as i32 }).collect();
    let mut node = vec![u32::MAX; n];
    let (mut cen, mut cnt): (Vec<P>, Vec<f32>) = (Vec::new(), Vec::new());
    let mut st = Vec::new();
    for i in 0..n {
        if node[i] != u32::MAX || band[i] < 0 { continue; }
        let id = cen.len() as u32; cen.push([0.0; 3]); cnt.push(0.0);
        node[i] = id; st.push(i);
        while let Some(a) = st.pop() {
            for k in 0..3 { cen[id as usize][k] += v[a][k]; }
            cnt[id as usize] += 1.0;
            for &b in &adj[a] { let b = b as usize; if node[b] == u32::MAX && band[b] == band[a] { node[b] = id; st.push(b); } }
        }
    }
    for (c, k) in cen.iter_mut().zip(&cnt) { for x in c.iter_mut() { *x /= k; } }
    let m = cen.len();
    // (how far out the surface stands from the bands' middles: thick parts stop here)
    let mut rad: Vec<f32> = vec![0.0; m];
    for i in 0..n { if node[i] != u32::MAX { let c = node[i] as usize; rad[c] += dist(v[i], cen[c]) / cnt[c]; } }
    let mut sr = rad.clone(); sr.sort_by(f32::total_cmp);
    if m < 2 || sr[m * 3 / 4] > (max_r * max_r + (0.3 * w) * (0.3 * w)).sqrt() + 0.02 { return None; }
    let mut g: Vec<Vec<u32>> = vec![Vec::new(); m];
    for a in 0..n { for &b in &adj[a] { let (x, y) = (node[a], node[b as usize]); if x != y && x != u32::MAX && !g[x as usize].contains(&y) { g[x as usize].push(y); g[y as usize].push(x); } } }
    // runs between the nodes that are not in the middle of one
    let mut used: std::collections::HashSet<(u32, u32)> = Default::default();
    let mut runs: Vec<Vec<u32>> = Vec::new();
    let mut go = |a: u32, b: u32, used: &mut std::collections::HashSet<(u32, u32)>| {
        let mut r = vec![a];
        let (mut p, mut c) = (a, b);
        while used.insert((p.min(c), p.max(c))) {
            r.push(c);
            if g[c as usize].len() != 2 || c == a { break; }
            let nx = if g[c as usize][0] == p { g[c as usize][1] } else { g[c as usize][0] };
            p = c; c = nx;
        }
        if r.len() > 1 { runs.push(r); }
    };
    for a in 0..m as u32 { if g[a as usize].len() != 2 { for &b in &g[a as usize] { go(a, b, &mut used); } } }
    for a in 0..m as u32 { for &b in &g[a as usize] { if !used.contains(&(a.min(b), a.max(b))) { go(a, b, &mut used); } } }
    // each run straightened (Ramer-Douglas-Peucker), each straight piece a segment, its radius from its own bands
    let mut on: Vec<Vec<u32>> = vec![Vec::new(); m];
    for i in 0..n { if node[i] != u32::MAX { on[node[i] as usize].push(i as u32); } }
    fn rdp(p: &[P], i: usize, j: usize, tol: f32, keep: &mut Vec<usize>) {
        let (mut k, mut b) = (0, tol);
        for q in i + 1..j { let o = off(p[q], p[i], p[j]); if o > b { b = o; k = q; } }
        if k > 0 { rdp(p, i, k, tol, keep); keep.push(k); rdp(p, k, j, tol, keep); }
    }
    let mut out = Vec::new();
    let mut total = 0.0;
    let mut ends: std::collections::HashSet<u32> = Default::default();
    for r in &runs {
        let mut r = r.clone();
        if r.len() > 5 && g[r[0] as usize].len() == 1 { let x = r.remove(0); let (o, c) = (on[x as usize].clone(), r[0] as usize); on[c].extend(o); ends.insert(r[0]); }
        if r.len() > 5 && g[r[r.len() - 1] as usize].len() == 1 { let x = r.pop().unwrap(); let c = r[r.len() - 1]; let o = on[x as usize].clone(); on[c as usize].extend(o); ends.insert(c); }
        let r = &r;
        let p: Vec<P> = r.iter().map(|&i| cen[i as usize]).collect();
        let mut keep = vec![0];
        let j = p.len() - 1;
        if r[0] == r[j] && j > 2 { rdp(&p, 0, j / 2, 0.035, &mut keep); keep.push(j / 2); rdp(&p, j / 2, j, 0.035, &mut keep); } else { rdp(&p, 0, j, 0.035, &mut keep); }
        keep.push(j);
        for w in keep.windows(2) {
            let (mut a, mut b) = (p[w[0]], p[w[1]]);
            let l = dist(a, b);
            if l < 0.02 { continue; }
            let mut o: Vec<f32> = Vec::new();
            for k in w[0]..=w[1] { for &i in &on[r[k] as usize] { let e = sub(b, a).map(|x| x / l); if g[r[k] as usize].len() == 2 { let q = sub(v[i as usize], cen[r[k] as usize]); let t = dot(q, e); o.push((dot(q, q) - t * t).max(0.0).sqrt()); } } }
            if o.is_empty() { for k in [w[0], w[1]] { for &i in &on[r[k] as usize] { o.push(off(v[i as usize], a, b)); } } }
            o.sort_by(f32::total_cmp);
            let rr = o[o.len() / 2].max(0.004);
            // (a free end: the band's middle is short of the tip by half a band)
            let e = sub(b, a).map(|x| x / l);
            let tip = |q: P, n: u32, s: f32| -> P { if g[n as usize].len() != 1 && !ends.contains(&n) { return q; } let m = on[n as usize].iter().map(|&i| s * dot(sub(v[i as usize], q), e)).fold(0.0, f32::max); [q[0] + s * e[0] * m, q[1] + s * e[1] * m, q[2] + s * e[2] * m] };
            if w[0] == 0 { a = tip(a, r[0], -1.0); }
            if w[1] == j { b = tip(b, r[j], 1.0); }
            total += dist(a, b);
            out.push(Seg { a, b, r: rr });
        }
    }
    if out.is_empty() || total < 0.15 { return None; }
    let mut rs: Vec<f32> = out.iter().map(|s| s.r).collect(); rs.sort_by(f32::total_cmp);
    let r = rs[rs.len() / 2];
    let q = area / (2.0 * std::f32::consts::PI * r * total);
    (r <= max_r && total > 5.0 * r && q > 0.35 && q < 3.5).then_some(out)
}
