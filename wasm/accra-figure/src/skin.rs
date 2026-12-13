//! The skin's per-topology and per-bake loops (src/human/skin.ts uvIslands, islandFrames, ridgeLayout with
//! handPrint), ported as they are: the same answers to the bit, every sum in f64 in the TypeScript's order, f32 where
//! it stores into a Float32Array, V8's Math.hypot, Math.round's ties up, Map orders kept as first met, the sorts stable
//! with the TypeScript's comparators.

use crate::js::*;
use std::collections::HashMap;

/// uvIslands: each render vertex's island (union-find over the body's triangles, the first `tris` indices)
pub fn uv_islands(n: usize, index: &[u32], tris: usize) -> Vec<i32> {
    let mut parent: Vec<i32> = (0..n as i32).collect();
    // (an index past the parents or the index is undefined in the TypeScript: its find is undefined, a write to it
    // dropped, and a write of it a 0)
    fn find(parent: &mut [i32], i: Option<usize>) -> Option<usize> {
        let mut i = i?;
        if i >= parent.len() {
            return None;
        }
        while parent[i] as usize != i {
            parent[i] = parent[parent[i] as usize];
            i = parent[i] as usize;
        }
        Some(i)
    }
    let mut t = 0;
    while t < tris {
        let a = find(&mut parent, index.get(t).map(|&x| x as usize));
        let b = find(&mut parent, index.get(t + 1).map(|&x| x as usize));
        let c = find(&mut parent, index.get(t + 2).map(|&x| x as usize));
        let cv = c.map_or(0, |c| c as i32);
        if let Some(a) = a {
            parent[a] = cv;
        }
        if let Some(b) = b {
            parent[b] = cv;
        }
        t += 3;
    }
    (0..n).map(|i| find(&mut parent, Some(i)).map_or(0, |r| r as i32)).collect()
}

/// islandFrames: each render vertex's island frame (4 a vertex) into `out`
pub fn island_frames(comp: &[i32], index: &[u32], tris: usize, pos: &[f32], uv: &[f32], out: &mut [f32]) {
    let n = comp.len();
    let mut a3 = vec![0f64; n];
    let mut a2 = vec![0f64; n];
    let mut m = vec![0f64; 5 * n];
    let p = |i: usize| at32(pos, i);
    let u = |i: usize| at32(uv, i);
    let mut t = 0;
    while t < tris {
        let (i, j, k) = match (index.get(t), index.get(t + 1), index.get(t + 2)) {
            (Some(&i), Some(&j), Some(&k)) => (i as usize, j as usize, k as usize),
            _ => break,
        };
        let c = match comp.get(i) {
            Some(&c) if c >= 0 && (c as usize) < n => c as usize,
            _ => {
                t += 3;
                continue;
            }
        };
        let (ux, uy, uz) = (p(3 * j) - p(3 * i), p(3 * j + 1) - p(3 * i + 1), p(3 * j + 2) - p(3 * i + 2));
        let (vx, vy, vz) = (p(3 * k) - p(3 * i), p(3 * k + 1) - p(3 * i + 1), p(3 * k + 2) - p(3 * i + 2));
        let (cx, cy, cz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
        let (e1u, e1v, e2u, e2v) = (u(2 * j) - u(2 * i), u(2 * j + 1) - u(2 * i + 1), u(2 * k) - u(2 * i), u(2 * k + 1) - u(2 * i + 1));
        let area = 0.5 * hypot3(cx, cy, cz);
        let det = e1u * e2v - e1v * e2u;
        a3[c] += area;
        a2[c] += 0.5 * det.abs();
        if det.abs() < 1e-14 || area < 1e-14 {
            t += 3;
            continue;
        }
        let (tx, ty, tz) = ((ux * e2v - vx * e1v) / det, (uy * e2v - vy * e1v) / det, (uz * e2v - vz * e1v) / det);
        let (bx, by, bz) = ((vx * e1u - ux * e2u) / det, (vy * e1u - uy * e2u) / det, (vz * e1u - uz * e2u) / det);
        let l = 2.0 * area;
        let (nx, ny, nz) = (cx / l, cy / l, cz / l);
        let (mut px, mut py, mut pz) = (-ny * nx, 1.0 - ny * ny, -ny * nz);
        let w = hypot3(px, py, pz);
        if w < 1e-3 {
            t += 3;
            continue;
        }
        px /= w;
        py /= w;
        pz /= w;
        let (hx, hy, hz) = (py * nz - pz * ny, pz * nx - px * nz, px * ny - py * nx);
        let wt = area * w * w;
        m[5 * c] += wt * (hx * tx + hy * ty + hz * tz);
        m[5 * c + 1] += wt * (hx * bx + hy * by + hz * bz);
        m[5 * c + 2] += wt * (px * tx + py * ty + pz * tz);
        m[5 * c + 3] += wt * (px * bx + py * by + pz * bz);
        m[5 * c + 4] += wt;
        t += 3;
    }
    let mut frame = vec![0f64; 4 * n];
    let mut done = vec![false; n];
    for v in 0..n {
        let c = comp[v];
        if c < 0 || c as usize >= n {
            continue;
        }
        let c = c as usize;
        if !done[c] {
            done[c] = true;
            let s = if a2[c] > 1e-12 { (a3[c] / a2[c]).sqrt() } else { 1.0 };
            let ww = m[5 * c + 4];
            let (mut a, mut b, mut cc, mut d) = (s, 0.0, 0.0, s);
            if ww > 0.0 {
                let (ma, mb, mc, md) = (m[5 * c] / ww, m[5 * c + 1] / ww, m[5 * c + 2] / ww, m[5 * c + 3] / ww);
                let dt = (ma * md - mb * mc).abs();
                if dt > 0.05 * s * s {
                    let r = s / dt.sqrt();
                    a = ma * r;
                    b = mb * r;
                    cc = mc * r;
                    d = md * r;
                }
            }
            frame[4 * c] = a;
            frame[4 * c + 1] = b;
            frame[4 * c + 2] = cc;
            frame[4 * c + 3] = d;
        }
        for q in 0..4 {
            put(out, 4 * v + q, frame[4 * c + q] as f32);
        }
    }
}

/// skin.ts smooth
#[inline]
fn smooth(a: f64, b: f64, x: f64) -> f64 {
    let t = jmin(1.0, jmax(0.0, (x - a) / (b - a)));
    t * t * (3.0 - 2.0 * t)
}
/// V8's Math.round: the nearest whole number, ties up (−0 for −0.5 to 0)
#[inline]
fn jround(x: f64) -> f64 {
    if x.is_nan() || x.is_infinite() || x == x.trunc() {
        return x;
    }
    let r = x.ceil();
    if r - 0.5 > x {
        r - 1.0
    } else {
        r
    }
}

type V2 = [f64; 2];
#[inline]
fn sub2(a: V2, b: V2) -> V2 {
    [a[0] - b[0], a[1] - b[1]]
}
#[inline]
fn add2(a: V2, b: V2) -> V2 {
    [a[0] + b[0], a[1] + b[1]]
}
#[inline]
fn mul2(a: V2, k: f64) -> V2 {
    [a[0] * k, a[1] * k]
}
#[inline]
fn dot2(a: V2, b: V2) -> f64 {
    a[0] * b[0] + a[1] * b[1]
}
#[inline]
fn unit2(a: V2) -> V2 {
    let l = hypot2(a[0], a[1]);
    let l = if truthy(l) { l } else { 1.0 };
    [a[0] / l, a[1] / l]
}
fn circle3(a: V2, b: V2, c: V2) -> [f64; 3] {
    let d = 2.0 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
    if d.abs() < 1e-9 {
        return [0.0, 0.0, 1e6];
    }
    let (a2, b2, c2) = (dot2(a, a), dot2(b, b), dot2(c, c));
    let x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
    let y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
    [x, y, hypot2(a[0] - x, a[1] - y)]
}
fn cross(a: &[f64; 3], c: &[f64; 3]) -> [f64; 3] {
    [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]
}

/// the ridges' layout (ridgeLayout less its once-a-topology check): `out` (4 a vertex, zeroed first), the hands'
/// uniforms (16 a hand, 4 each) and which hands were written (bit 0 the left's block, bit 1 the right's)
pub fn ridge_layout(comp: &[i32], index: &[u32], tris: usize, pos: &[f32], nrm: &[f32], out: &mut [f32], uni: &mut [[f64; 4]; 32]) -> u32 {
    out.iter_mut().for_each(|x| *x = 0.0);
    let n = comp.len();
    let p = |i: usize| at32(pos, i);
    let (mut xp, mut xm, mut fp, mut fm) = (0usize, 0usize, -1i64, -1i64);
    for i in 0..n {
        if p(3 * i) > p(3 * xp) {
            xp = i;
        }
        if p(3 * i) < p(3 * xm) {
            xm = i;
        }
        if p(3 * i) > 0.02 && (fp < 0 || p(3 * i + 1) < p(3 * fp as usize + 1)) {
            fp = i as i64;
        }
        if p(3 * i) < -0.02 && (fm < 0 || p(3 * i + 1) < p(3 * fm as usize + 1)) {
            fm = i as i64;
        }
    }
    let members = |c: i32| -> Vec<usize> { (0..n).filter(|&i| comp[i] == c).collect() };
    let mut wrote = 0;
    if n > 0 {
        for (r, c) in [comp[xp], comp[xm]].into_iter().enumerate() {
            let v = members(c);
            if v.len() > 50 && hand_print(uni, r * 16, r as f64, &v, comp, index, tris, pos, nrm, out) {
                wrote |= 1 << r;
            }
        }
    }
    if fp >= 0 && fm >= 0 {
        for (k, c) in [comp[fp as usize], comp[fm as usize]].into_iter().enumerate() {
            let v = members(c);
            let side = if k == 0 { 1.0 } else { -1.0 };
            let (mut cx, mut cz) = (0.0, 0.0);
            let len = v.len() as f64;
            for &i in &v {
                cx += p(3 * i) / len;
                cz += p(3 * i + 2) / len;
            }
            for &i in &v {
                put(out, 4 * i, smooth(0.4, 0.8, -at32(nrm, 3 * i + 1)) as f32);
                put(out, 4 * i + 1, (2 + k) as f32);
                put(out, 4 * i + 2, ((p(3 * i + 2) - cz) * 1000.0) as f32);
                put(out, 4 * i + 3, (-side * (p(3 * i) - cx) * 1000.0) as f32);
            }
        }
    }
    wrote
}

/// Dijkstra's distances over the welded surface from `src` (handPrint's dist: its own binary heap, as the
/// TypeScript's, so its pops come in the same order)
fn dist(src: &[usize], adj: &[Vec<usize>], wp: &[f64], hd: &mut Vec<f64>, hi: &mut Vec<usize>) -> Vec<f64> {
    let w = adj.len();
    let len = |a: usize, c: usize| hypot3(wp[3 * a] - wp[3 * c], wp[3 * a + 1] - wp[3 * c + 1], wp[3 * a + 2] - wp[3 * c + 2]) * 1000.0;
    let mut d = vec![f64::INFINITY; w];
    hd.clear();
    hi.clear();
    fn push(hd: &mut Vec<f64>, hi: &mut Vec<usize>, x: f64, i: usize) {
        hd.push(x);
        hi.push(i);
        let mut k = hd.len() - 1;
        while k > 0 {
            let p = (k - 1) >> 1;
            if hd[p] <= hd[k] {
                break;
            }
            hd.swap(p, k);
            hi.swap(p, k);
            k = p;
        }
    }
    for &s in src {
        d[s] = 0.0;
        push(hd, hi, 0.0, s);
    }
    while !hd.is_empty() {
        let (x, i) = (hd[0], hi[0]);
        let (lx, li) = (hd.pop().unwrap(), hi.pop().unwrap());
        if !hd.is_empty() {
            hd[0] = lx;
            hi[0] = li;
            let mut k = 0;
            loop {
                let l = 2 * k + 1;
                let r = l + 1;
                let mut s = k;
                if l < hd.len() && hd[l] < hd[s] {
                    s = l;
                }
                if r < hd.len() && hd[r] < hd[s] {
                    s = r;
                }
                if s == k {
                    break;
                }
                hd.swap(s, k);
                hi.swap(s, k);
                k = s;
            }
        }
        if x > d[i] {
            continue;
        }
        for &j in &adj[i] {
            let y = x + len(i, j);
            if y < d[j] {
                d[j] = y;
                push(hd, hi, y, j);
            }
        }
    }
    d
}

/// one hand's print (handPrint): its vertices' share, region and place into `out`, its landmarks into
/// uni[b..b+16]; whether it got that far (an island it cannot read leaves both untouched)
#[allow(clippy::too_many_arguments)]
fn hand_print(uni: &mut [[f64; 4]; 32], b: usize, region: f64, vs: &[usize], comp: &[i32], index: &[u32], tris: usize, pos: &[f32], nrm: &[f32], out: &mut [f32]) -> bool {
    let p = |i: usize| at32(pos, i);
    let nv = vs.len() as f64;
    let mut m = [0f64; 3];
    for &i in vs {
        for k in 0..3 {
            m[k] += p(3 * i + k) / nv;
        }
    }
    let mut cm = [0f64; 9];
    for &i in vs {
        for a in 0..3 {
            for c in 0..3 {
                cm[3 * a + c] += (p(3 * i + a) - m[a]) * (p(3 * i + c) - m[c]);
            }
        }
    }
    let eig = |prev: &[[f64; 3]]| -> [f64; 3] {
        let mut v = [0.3, 0.5, 0.7];
        for _ in 0..60 {
            let mut w = [0f64; 3];
            for a in 0..3 {
                w[a] = cm[3 * a] * v[0] + cm[3 * a + 1] * v[1] + cm[3 * a + 2] * v[2];
            }
            for q in prev {
                let d = w[0] * q[0] + w[1] * q[1] + w[2] * q[2];
                for k in 0..3 {
                    w[k] -= d * q[k];
                }
            }
            let l = hypot3(w[0], w[1], w[2]);
            let l = if truthy(l) { l } else { 1.0 };
            v = [w[0] / l, w[1] / l, w[2] / l];
        }
        v
    };
    // (Math.sign(m[0]) || 1)
    let side = if m[0] > 0.0 { 1.0 } else if m[0] < 0.0 { -1.0 } else { 1.0 };
    let mut e1 = eig(&[]);
    let e2p = eig(&[e1]);
    let mut e3 = cross(&e1, &e2p);
    if e1[0] * side < 0.0 {
        e1 = [-e1[0], -e1[1], -e1[2]];
    }
    if e3[0] * side > 0.0 {
        e3 = [-e3[0], -e3[1], -e3[2]];
    }
    let e2 = if side > 0.0 { cross(&e3, &e1) } else { cross(&e1, &e3) };
    let q = |x: f64, y: f64, z: f64| -> V2 {
        let (dx, dy, dz) = (x - m[0], y - m[1], z - m[2]);
        [(dx * e1[0] + dy * e1[1] + dz * e1[2]) * 1000.0, (dx * e2[0] + dy * e2[1] + dz * e2[2]) * 1000.0]
    };
    // (the weld: a key a vertex's place rounded to 10 µm, the first met its own)
    let mut key: HashMap<(u64, u64, u64), usize> = HashMap::with_capacity(vs.len());
    let mut weld = vec![usize::MAX; comp.len()];
    let mut wp: Vec<f64> = Vec::with_capacity(3 * vs.len());
    for &i in vs {
        let k = (fkey(jround(p(3 * i) * 1e5)), fkey(jround(p(3 * i + 1) * 1e5)), fkey(jround(p(3 * i + 2) * 1e5)));
        let next = wp.len() / 3;
        let w = *key.entry(k).or_insert_with(|| {
            wp.extend_from_slice(&[p(3 * i), p(3 * i + 1), p(3 * i + 2)]);
            next
        });
        weld[i] = w;
    }
    let ww = wp.len() / 3;
    let c0 = comp[vs[0]];
    let mut adj: Vec<Vec<usize>> = vec![Vec::new(); ww];
    // (the edges in the order met, each its count)
    let mut edge_at: HashMap<usize, usize> = HashMap::new();
    let mut edges: Vec<(usize, u32)> = Vec::new();
    let mut t = 0;
    while t < tris {
        let ci = index.get(t).and_then(|&x| comp.get(x as usize)).copied();
        if ci != Some(c0) {
            t += 3;
            continue;
        }
        let wl = |o: usize| index.get(t + o).map_or(usize::MAX, |&x| weld.get(x as usize).copied().unwrap_or(usize::MAX));
        let (a, c, d) = (wl(0), wl(1), wl(2));
        if a >= ww || c >= ww || d >= ww {
            t += 3;
            continue;
        }
        for (x, y) in [(a, c), (c, d), (d, a)] {
            let k = if x < y { x * ww + y } else { y * ww + x };
            match edge_at.get(&k) {
                None => {
                    edge_at.insert(k, edges.len());
                    edges.push((k, 1));
                    adj[x].push(y);
                    adj[y].push(x);
                }
                Some(&e) => edges[e].1 += 1,
            }
        }
        t += 3;
    }
    let len = |a: usize, c: usize| hypot3(wp[3 * a] - wp[3 * c], wp[3 * a + 1] - wp[3 * c + 1], wp[3 * a + 2] - wp[3 * c + 2]) * 1000.0;
    let mut ring: Vec<usize> = Vec::new();
    for &(k, e) in &edges {
        if e == 1 {
            ring.push(k / ww);
            ring.push(k % ww);
        }
    }
    if ring.is_empty() {
        return false;
    }
    let (mut hd, mut hi) = (Vec::new(), Vec::new());
    let gw = dist(&ring, &adj, &wp, &mut hd, &mut hi);
    let mut tips: Vec<usize> = Vec::new();
    for i in 0..ww {
        if !gw[i].is_finite() || adj[i].iter().any(|&j| gw[j] > gw[i]) {
            continue;
        }
        let mut top = true;
        let mut j = 0;
        while j < ww && top {
            if gw[j] > gw[i] && len(i, j) < 12.0 {
                top = false;
            }
            j += 1;
        }
        if top {
            tips.push(i);
        }
    }
    tips.sort_by(|&a, &c| (gw[c] - gw[a]).partial_cmp(&0.0).unwrap_or(std::cmp::Ordering::Equal));
    if tips.len() < 5 {
        return false;
    }
    let five: Vec<usize> = tips[..5].to_vec();
    let qq = |w: usize| q(wp[3 * w], wp[3 * w + 1], wp[3 * w + 2]);
    let mut thumb = five[0];
    for &c in &five[1..] {
        thumb = if gw[thumb] < gw[c] { thumb } else { c };
    }
    let mut wc: V2 = [0.0, 0.0];
    for &w in &ring {
        wc = add2(wc, mul2(qq(w), 1.0 / ring.len() as f64));
    }
    let mut rest: Vec<usize> = five.iter().copied().filter(|&w| w != thumb).collect();
    let mut md: V2 = [0.0, 0.0];
    for &w in &rest {
        md = add2(md, unit2(sub2(qq(w), wc)));
    }
    md = unit2(md);
    let mut pv: V2 = [-md[1], md[0]];
    if dot2(sub2(qq(thumb), wc), pv) < 0.0 {
        pv = mul2(pv, -1.0);
    }
    rest.sort_by(|&a, &c| (dot2(sub2(qq(c), wc), pv) - dot2(sub2(qq(a), wc), pv)).partial_cmp(&0.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut digits = vec![thumb];
    digits.extend_from_slice(&rest);
    let gd: Vec<Vec<f64>> = digits.iter().map(|&w| dist(&[w], &adj, &wp, &mut hd, &mut hi)).collect();
    let mut webs: Vec<V2> = Vec::with_capacity(4);
    for k in 0..4 {
        let dab = gd[k][digits[k + 1]];
        let mut best: i64 = -1;
        for w in 0..ww {
            if gd[k][w] + gd[k + 1][w] <= dab + 2.0 && (best < 0 || gw[w] < gw[best as usize]) {
                best = w as i64;
            }
        }
        if best < 0 {
            return false;
        }
        webs.push(qq(best as usize));
    }
    let tt: Vec<V2> = digits.iter().map(|&w| qq(w)).collect();
    let ax: Vec<V2> = (0..digits.len())
        .map(|k| {
            let mut c: V2 = [0.0, 0.0];
            let mut cn = 0usize;
            for v in 0..ww {
                if gd[k][v] > 14.0 && gd[k][v] < 30.0 {
                    c = add2(c, qq(v));
                    cn += 1;
                }
            }
            if cn > 0 {
                unit2(sub2(tt[k], mul2(c, 1.0 / cn as f64)))
            } else {
                md
            }
        })
        .collect();
    let along = |k: usize, pt: V2| dot2(sub2(tt[k], pt), ax[k]);
    let ll = [
        along(0, webs[0]),
        along(1, webs[1]),
        along(2, mul2(add2(webs[1], webs[2]), 0.5)),
        along(3, mul2(add2(webs[2], webs[3]), 0.5)),
        along(4, webs[3]),
    ];
    if ll.iter().any(|&x| !(x > 10.0)) {
        return false;
    }
    let bb: Vec<V2> = (0..5).map(|k| sub2(tt[k], mul2(ax[k], ll[k]))).collect();
    let uu = ax[2];
    let mut vv: V2 = [-uu[1], uu[0]];
    if dot2(sub2(tt[0], bb[2]), vv) < 0.0 {
        vv = mul2(vv, -1.0);
    }
    let o = bb[2];
    let at = |a: f64, bv: f64| -> V2 { add2(o, add2(mul2(uu, a), mul2(vv, bv))) };
    let b_of = |pt: V2| dot2(sub2(pt, o), vv);
    let aw = dot2(sub2(wc, o), uu);
    let lp = jmax(40.0, -aw);
    let (bi, bl) = (b_of(bb[1]), b_of(bb[4]));
    let br = bi + 0.45 * (bi - b_of(bb[2])) + 6.0;
    let bu = bl - 10.0;
    let mut crease = |p0: V2, p1: V2, p2: V2, w: f64, k: usize| {
        let [cx, cy, r] = circle3(p0, p1, p2);
        uni[b + 7 + k] = [cx, cy, r, w];
        uni[b + 10 + k] = [p0[0], p0[1], p2[0], p2[1]];
    };
    let a_of = |pt: V2| dot2(sub2(pt, o), uu);
    let bm = (bi + b_of(bb[2])) / 2.0;
    let b3 = b_of(bb[3]);
    let (a1, a3, a4) = (a_of(bb[1]), a_of(bb[3]), a_of(bb[4]));
    crease(at(a4 - 0.17 * lp, bu - 3.0), at(a3 - 0.16 * lp, b3), at((a1 + 0.0) / 2.0 - 0.07 * lp, bm), 0.9, 0);
    crease(at(a1 - 0.27 * lp, br + 1.0), at(-0.36 * lp, 0.1 * bi), at(a4 - 0.34 * lp, bl + 3.0), 0.8, 1);
    crease(at(a1 - 0.265 * lp, br + 1.0), at(-0.6 * lp, bi - 6.0), at(-0.95 * lp, 0.9 * bi), 1.0, 2);
    let wr = at(-lp + 5.0, 0.0);
    uni[b + 13] = [wr[0], wr[1], uu[0], uu[1]];
    let far = at(-2.4 * lp, 0.9 * lp);
    let th = sub2(tt[0], mul2(ax[0], ll[0] + 0.3 * lp));
    uni[b + 14] = [far[0], far[1], th[0], th[1]];
    uni[b + 15] = [vv[0], vv[1], bu - 4.0, br + 0.35 * lp];
    for k in 0..5 {
        uni[b + k] = [tt[k][0], tt[k][1], ax[k][0], ax[k][1]];
    }
    let dw = sub2(webs[1], webs[3]);
    let hw = 0.5 * hypot2(dw[0], dw[1]) / 2.0 + 1.5;
    uni[b + 5] = [ll[0], ll[1], ll[2], ll[3]];
    uni[b + 6] = [ll[4], hw, 0.0, 0.0];
    for &i in vs {
        let pt = q(p(3 * i), p(3 * i + 1), p(3 * i + 2));
        let d = at32(nrm, 3 * i) * e3[0] + at32(nrm, 3 * i + 1) * e3[1] + at32(nrm, 3 * i + 2) * e3[2];
        put(out, 4 * i, (smooth(0.1, 0.45, d) * smooth(-lp + 1.0, -lp + 5.0, dot2(sub2(pt, o), uu))) as f32);
        put(out, 4 * i + 1, region as f32);
        put(out, 4 * i + 2, pt[0] as f32);
        put(out, 4 * i + 3, pt[1] as f32);
    }
    true
}
