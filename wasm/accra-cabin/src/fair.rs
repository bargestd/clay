//! A body's shine made even (docs/research/car-paint/README.md; Kobina, 1 Jan 2027: "the vehicle reflections still don't look great"). A mirror shows twice what its surface leans: on a
//! body of few triangles the normals wander a degree or three from corner to corner, and every line mirrored in it kinks at every edge. Here each corner's normal is brought to the
//! even run of its neighbours' (a plane laid through how they lean, two corners out, so a curve stays as curved as it is right up to a panel's edge), round after round, and never more than `MOST` from where it was: what was noise is gone, and a line pressed into a door, a wing's fold or a hard edge stays. Over a
//! shut line the two skins are neighbours too, so a reflection goes on from a door to the wing. No triangle more; run once a car, in the packer, never in a frame.
//! Looked at with the car makers' own test, stripes mirrored in the body ("Paint and wear" in playground/interiors.html; src/playground/stripes.ts).
use crate::{mend::{C, T, GLASS, PAINT}, mesh::*};
use std::collections::HashMap;

fn len(a: V) -> f32 { dot(a, a).sqrt() }
/// how far a normal may go from where it was (degrees); the rounds; how alike two neighbours' must be to be one surface (the cosine); how near two skins are neighbours over a shut line (m)
pub const MOST: f32 = 5.0;
const ROUNDS: usize = 40;
const ALIKE: f32 = 0.94;
const OVER: f32 = 0.014;

/// which corners are made even together: a body's skins; its panes among themselves; nothing else
fn kind(t: &T) -> u8 { if t.turns > 0 || t.when > 0 { 0 } else { match t.part { PAINT | 24 | 25 => 1, 0 => 2, GLASS => 3, _ => 0 } } }

/// how many corners were made even
pub fn fair(ts: &mut [T]) -> usize {
    // one place leaning one way: a corner here, whoever's it is
    let mut at: HashMap<(u8, [i32; 3]), Vec<u32>> = HashMap::new(); let (mut p, mut n, mut k): (Vec<V>, Vec<V>, Vec<u8>) = (vec![], vec![], vec![]); let mut of: Vec<[u32; 3]> = vec![[u32::MAX; 3]; ts.len()];
    for (q, t) in ts.iter().enumerate() {
        let w = kind(t); if w == 0 { continue; }
        for (j, c) in t.c.iter().enumerate() {
            let c: &C = c; let m = unit(c.n); let l = at.entry((w, c.p.map(|x| (x * 2000.0).round() as i32))).or_default();
            of[q][j] = match l.iter().find(|&&i| dot(n[i as usize], m) > 0.985) { Some(&i) => i, None => { let i = p.len() as u32; p.push(c.p); n.push(m); k.push(w); l.push(i); i } };
        }
    }
    // who is beside whom, and how near (nearer counts for more)
    let mut by: Vec<Vec<(u32, f32)>> = vec![vec![]; p.len()];
    let mut join = |a: u32, b: u32| { if a == b || a == u32::MAX || b == u32::MAX { return; } let (i, j) = (a as usize, b as usize); if k[i] != k[j] || dot(n[i], n[j]) < ALIKE || by[i].iter().any(|x| x.0 == b) { return; }
        let w = 1.0 / len(sub(p[i], p[j])).max(0.004); by[i].push((b, w)); by[j].push((a, w)); };
    for t in &of { join(t[0], t[1]); join(t[1], t[2]); join(t[2], t[0]); }
    let cell = |v: V| v.map(|x| (x / OVER).floor() as i32); let mut grid: HashMap<[i32; 3], Vec<u32>> = HashMap::new(); for (i, v) in p.iter().enumerate() { grid.entry(cell(*v)).or_default().push(i as u32); }
    for i in 0..p.len() { let c = cell(p[i]); for d in 0..27 { let g = [c[0] + d % 3 - 1, c[1] + d / 3 % 3 - 1, c[2] + d / 9 - 1]; for &b in grid.get(&g).map_or(&[][..], |x| x) { if b as usize > i && len(sub(p[i], p[b as usize])) < OVER { join(i as u32, b); } } } }
    // how much of each neighbour's normal goes into a corner's: the value there of a plane fitted to them over the surface (worked out once, the same for every round)
    let rows: Vec<Vec<(u32, f32)>> = (0..p.len()).map(|i| {
        if by[i].len() < 2 { return vec![]; }
        let mut near: Vec<u32> = vec![i as u32]; for &(b, _) in &by[i] { if !near.contains(&b) { near.push(b); } }
        for &(b, _) in &by[i] { for &(e, _) in &by[b as usize] { if near.len() < 40 && !near.contains(&e) && dot(n[i], n[e as usize]) > ALIKE { near.push(e); } } }
        let m = n[i]; let u = unit(cross(if m[0].abs() < 0.7 { [1.0, 0.0, 0.0] } else { [0.0, 1.0, 0.0] }, m)); let v = cross(m, u);
        let far = by[i].iter().map(|&(b, _)| len(sub(p[i], p[b as usize]))).sum::<f32>() / by[i].len() as f32 * 1.2;
        let at: Vec<[f64; 4]> = near.iter().map(|&b| { let d = sub(p[b as usize], p[i]); let w = (-dot(d, d) / (far * far)).exp().max(1e-4); [1.0, (dot(d, u) / far) as f64, (dot(d, v) / far) as f64, w as f64] }).collect();
        let mut a = [[0.0f64; 3]; 3]; for q in &at { for r in 0..3 { for c in 0..3 { a[r][c] += q[r] * q[c] * q[3]; } } } a[1][1] += 1e-4 * a[0][0]; a[2][2] += 1e-4 * a[0][0];
        let det = |x: [f64; 3], y: [f64; 3], z: [f64; 3]| x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]); let d = det(a[0], a[1], a[2]); if d.abs() < 1e-12 { return vec![]; }
        // (the first row of its inverse: what the fit gives at the corner itself)
        let inv = [(a[1][1] * a[2][2] - a[1][2] * a[2][1]) / d, (a[0][2] * a[2][1] - a[0][1] * a[2][2]) / d, (a[0][1] * a[1][2] - a[0][2] * a[1][1]) / d];
        near.iter().zip(&at).map(|(&b, q)| (b, ((inv[0] * q[0] + inv[1] * q[1] + inv[2] * q[2]) * q[3]) as f32)).collect()
    }).collect();
    let (s, c) = MOST.to_radians().sin_cos(); let (mut now, mut next) = (n.clone(), n.clone());
    for _ in 0..ROUNDS {
        for i in 0..p.len() {
            if rows[i].is_empty() { continue; }
            let mut m = [0.0f32; 3]; for &(b, x) in &rows[i] { m = add(m, mul(now[b as usize], x)); }
            let v = unit(m); let d = dot(v, n[i]);
            next[i] = if d >= c { v } else { add(mul(n[i], c), mul(unit(sub(v, mul(n[i], d))), s)) };
        }
        std::mem::swap(&mut now, &mut next);
    }
    for (t, o) in ts.iter_mut().zip(&of) { for j in 0..3 { if o[j] != u32::MAX { t.c[j].n = now[o[j] as usize]; } } }
    p.len()
}

/// a normal in three bytes, twelve bits each of its octahedron: a fortieth of a degree, where three bytes of x, y and z were half a degree (src/npc/carLevels.ts LodRec.oct; read by wasm/accra-cars)
pub fn oct(n: V) -> [u8; 3] {
    let l = n[0].abs() + n[1].abs() + n[2].abs(); if l == 0.0 { return oct([0.0, 1.0, 0.0]); } let (mut x, mut y) = (n[0] / l, n[2] / l);
    if n[1] < 0.0 { let (a, b) = ((1.0 - y.abs()) * if x >= 0.0 { 1.0 } else { -1.0 }, (1.0 - x.abs()) * if y >= 0.0 { 1.0 } else { -1.0 }); x = a; y = b; }
    let q = |v: f32| ((v * 0.5 + 0.5) * 4095.0).round().clamp(0.0, 4095.0) as u32; let w = q(x) | q(y) << 12; [w as u8, (w >> 8) as u8, (w >> 16) as u8]
}
pub fn unoct(b: [u8; 3]) -> V {
    let w = b[0] as u32 | (b[1] as u32) << 8 | (b[2] as u32) << 16; let g = |v: u32| v as f32 / 4095.0 * 2.0 - 1.0; let (x, z) = (g(w & 4095), g(w >> 12)); let y = 1.0 - x.abs() - z.abs(); let t = (-y).max(0.0);
    unit([x - t * if x >= 0.0 { 1.0 } else { -1.0 }, y, z - t * if z >= 0.0 { 1.0 } else { -1.0 }])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn oct_is_fine() { for i in 0..2000 { let a = i as f32 * 0.7; let y = (i as f32 * 0.37).sin(); let r = (1.0 - y * y).sqrt(); let n = [r * a.cos(), y, r * a.sin()]; assert!(len(sub(unoct(oct(n)), n)) < 0.06f32.to_radians(), "{n:?}"); } }
    /// a round wing of few triangles whose normals wander two degrees: they come back to the round, and an edge stays an edge
    #[test]
    fn a_wing_is_evened() {
        let c = |p: V, n: V| C { p, n, ..Default::default() }; let (nu, nv) = (16usize, 10usize); let mut seed = 7u32; let mut rnd = || { seed = seed.wrapping_mul(1664525).wrapping_add(1013904223); (seed >> 8) as f32 / 16777216.0 - 0.5 };
        let g: Vec<(V, V, V)> = (0..nu * nv).map(|i| { let (u, v) = ((i % nu) as f32 * 0.06, (i / nu) as f32 * 0.07); let n = [u.sin(), u.cos(), 0.0]; let m = unit(add(n, [rnd() * 0.07, rnd() * 0.07, rnd() * 0.07])); ([n[0], n[1], v], n, m) }).collect();
        let mut ts = vec![]; for j in 0..nv - 1 { for i in 0..nu - 1 { let a = j * nu + i; for q in [[a, a + 1, a + nu], [a + 1, a + nu + 1, a + nu]] { ts.push(T { c: q.map(|x| c(g[x].0, g[x].2)), part: PAINT, ..Default::default() }); } } }
        let off = |ts: &[T]| ts.iter().flat_map(|t| t.c).map(|c| { let n = unit([c.p[0], c.p[1], 0.0]); len(sub(n, unit(c.n))).to_degrees() }).sum::<f32>() / (ts.len() * 3) as f32;
        let was = off(&ts); let kinks = |ts: &[T]| { let mut s = 0.0; let mut k = 0; for w in ts.chunks_exact(2) { let e = |c: &C| { let n = unit([c.p[0], c.p[1], 0.0]); sub(unit(c.n), n) }; s += len(sub(e(&w[0].c[0]), e(&w[0].c[1]))).to_degrees(); k += 1; } s / k as f32 }; let (k0, _) = (kinks(&ts), 0); let edge = T { c: [c([0.0, 1.0, 0.0], [0.0, 0.0, -1.0]), c([0.06, 1.0, 0.0], [0.0, 0.0, -1.0]), c([0.0, 0.9, 0.0], [0.0, 0.0, -1.0])], part: PAINT, ..Default::default() }; ts.push(edge); fair(&mut ts);
        let e = ts.pop().unwrap(); assert!(e.c.iter().all(|c| c.n[2] < -0.999)); let now = off(&ts); let k1 = kinks(&ts); assert!(now < was * 0.75 && k1 < k0 * 0.25, "off {was} {now}; from one corner to the next {k0} {k1}");
    }
}
