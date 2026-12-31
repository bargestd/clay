//! A loose piece made here, seen from every side now that it can fall over (tools/mall/under.mjs finds what is not): faces wound inside out are turned round, and
//! a piece open at its foot gets one. Made once a piece at load.
use super::{cross, sub, unit, Mesh, P};
use std::collections::HashMap;

fn at(m: &Mesh, i: u32) -> P { let i = i as usize * 3; [m.pos[i], m.pos[i + 1], m.pos[i + 2]] }
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }

/// three's axes throughout (y up)
pub fn whole(mut m: Mesh) -> Mesh {
    let n = m.pos.len() / 3; if n == 0 { return m; }
    // points that lie together are one
    let mut seen: HashMap<[i32; 3], u32> = HashMap::new(); let weld: Vec<u32> = (0..n as u32).map(|i| *seen.entry(at(&m, i).map(|v| (v * 20_000.0).round() as i32)).or_insert(i)).collect();
    let tris: Vec<[u32; 3]> = m.idx.chunks_exact(3).map(|t| [t[0], t[1], t[2]]).collect(); let w = |t: &[u32; 3]| t.map(|i| weld[i as usize]);
    // the parts that hang together by an edge
    let mut to: Vec<usize> = (0..tris.len()).collect(); fn root(to: &mut [usize], mut i: usize) -> usize { while to[i] != i { to[i] = to[to[i]]; i = to[i]; } i }
    let mut edge: HashMap<(u32, u32), Vec<usize>> = HashMap::new();
    for (k, t) in tris.iter().enumerate() { let t = w(t); if t[0] == t[1] || t[1] == t[2] || t[2] == t[0] { continue; } for e in 0..3 { let (a, b) = (t[e], t[(e + 1) % 3]); edge.entry((a.min(b), a.max(b))).or_default().push(k); } }
    // (only by edges two share: a disc laid on a side is its own part)
    for v in edge.values().filter(|v| v.len() == 2) { let (a, b) = (root(&mut to, v[0]), root(&mut to, v[1])); to[a] = b; }
    let mut part: HashMap<usize, Vec<usize>> = HashMap::new(); for k in 0..tris.len() { let r = root(&mut to, k); part.entry(r).or_default().push(k); }
    for list in part.values() {
        let mut mid = [0.0f32; 3]; let mut area = 0.0; let mut vol = 0.0;
        for &k in list { let p = tris[k].map(|i| at(&m, i)); let s = dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), cross(sub(p[1], p[0]), sub(p[2], p[0]))).sqrt(); area += s; for a in 0..3 { mid[a] += (p[0][a] + p[1][a] + p[2][a]) / 3.0 * s; } }
        if area < 1e-10 { continue; } mid = mid.map(|v| v / area);
        for &k in list { let p = tris[k].map(|i| sub(at(&m, i), mid)); vol += dot(p[0], cross(p[1], p[2])); }
        // (a flat one has no inside: it is left as it is)
        if vol >= -0.02 * area.powf(1.5) * 0.05 { continue; }
        for &k in list {
            let g = unit(cross(sub(at(&m, tris[k][1]), at(&m, tris[k][0])), sub(at(&m, tris[k][2]), at(&m, tris[k][0])))); m.idx.swap(k * 3 + 1, k * 3 + 2);
            // (its light went by the wound side or by the right one: turned only where it went by the wound one)
            for i in tris[k] { let i = i as usize * 4; let q = [m.nrm[i] as f32, m.nrm[i + 1] as f32, m.nrm[i + 2] as f32]; if dot(q, g) > 0.0 { for a in 0..3 { m.nrm[i + a] = m.nrm[i + a].saturating_neg(); } } }
        }
    }
    // an open foot: loops of edges only one triangle has, all within a tenth of the bottom
    let (lo, hi) = (0..n as u32).fold((f32::MAX, f32::MIN), |b, i| { let y = at(&m, i)[1]; (b.0.min(y), b.1.max(y)) }); let low = lo + (hi - lo) * 0.1 + 0.001;
    let mut next: HashMap<u32, (u32, u32)> = HashMap::new();
    for t in m.idx.chunks_exact(3) { let q = [weld[t[0] as usize], weld[t[1] as usize], weld[t[2] as usize]]; for e in 0..3 { let (a, b) = (q[e], q[(e + 1) % 3]); if edge.get(&(a.min(b), a.max(b))).is_some_and(|v| v.len() == 1) && at(&m, a)[1] < low && at(&m, b)[1] < low { next.insert(b, (a, t[e])); } } }
    let mut done: HashMap<u32, ()> = HashMap::new(); let mut starts: Vec<u32> = next.keys().copied().collect(); starts.sort_unstable();
    for s in starts {
        if done.contains_key(&s) { continue; } let mut loop_ = vec![s]; let mut c = s; done.insert(s, ());
        let closed = loop { let Some(&(k, _)) = next.get(&c) else { break false }; if k == s { break true; } if done.insert(k, ()).is_some() { break false; } loop_.push(k); c = k; };
        if !closed || loop_.len() < 3 { continue; }
        let p: Vec<P> = loop_.iter().map(|&i| at(&m, i)).collect(); let mut c = [0.0f32; 3]; for q in &p { for a in 0..3 { c[a] += q[a] / p.len() as f32; } }
        let turn: f32 = (0..p.len()).map(|i| cross(sub(p[i], c), sub(p[(i + 1) % p.len()], c))[1]).sum(); if turn.abs() < 1e-6 { continue; }
        let from = m.pos.len() as u32 / 3; let col: [u8; 4] = std::array::from_fn(|a| m.col[next[&loop_[0]].1 as usize * 4 + a]);
        for q in std::iter::once(&c).chain(&p) { m.pos.extend(q); m.nrm.extend([0, -127, 0, 0]); m.col.extend(col); }
        for i in 0..p.len() as u32 { let (a, b) = (from + 1 + i, from + 1 + (i + 1) % p.len() as u32); m.idx.extend(if turn < 0.0 { [from, a, b] } else { [from, b, a] }); }
    }
    m
}

#[cfg(test)]
mod tests {
    use super::*;
    /// a tube open at both ends, wound inside out
    #[test]
    fn a_tube_is_turned_out_and_gets_a_foot_and_keeps_its_mouth() {
        let mut m = Mesh::default(); let q = |i: usize, z: f32| { let a = -(i as f32) * std::f32::consts::TAU / 8.0; [a.cos() * 0.1, a.sin() * 0.1, z] };
        for i in 0..8 { m.quad([q(i, 0.0), q(i + 1, 0.0), q(i + 1, 0.3), q(i, 0.3)], [9, 9, 9], 0); }
        let w = whole(m); assert_eq!(w.idx.len() / 3, 16 + 8);
        for t in w.idx.chunks_exact(3) { let p = [t[0], t[1], t[2]].map(|i| at(&w, i)); let g = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))); let out = [p[0][0] + p[1][0] + p[2][0], if g[1].abs() > 0.5 { -9.0 } else { 0.0 }, p[0][2] + p[1][2] + p[2][2]]; assert!(dot(g, out) > 0.0, "{g:?}"); let i = t[0] as usize * 4; assert!(dot(g, [w.nrm[i] as f32, w.nrm[i + 1] as f32, w.nrm[i + 2] as f32]) > 60.0, "{g:?} {:?}", &w.nrm[i..i + 3]); }
    }
}
