//! The station's own shapes through Kobina's remesher (30 Dec 2026: "we need a remesh pass to reduce tri count"). His remesher is wasm (src/wasm/remesh) and runs in node, so it is
//! done in two goes: `write` sets down every loose piece of 24 triangles or more, each shape once however often it stands there, with how far a face may move; tools/train/thin.mjs
//! brings each down; `put` lays what came back in the pieces' places and makes their normals again. Faces that hold the light's picture or a sign are left as they are.
use accra_train::station::{f, Part};
use std::collections::HashMap;
type V = [f32; 3];
struct Piece { tris: Vec<usize>, at: V, key: u64 }
fn at(p: &Part, v: u32) -> V { let k = v as usize * 3; [p.s.p[k], p.s.p[k + 1], p.s.p[k + 2]] }
fn pieces(p: &Part) -> Vec<Piece> {
    let nv = p.s.p.len() / 3; let mut own: Vec<u32> = (0..nv as u32).collect(); fn root(o: &mut [u32], mut a: u32) -> u32 { while o[a as usize] != a { o[a as usize] = o[o[a as usize] as usize]; a = o[a as usize]; } a }
    let mut seen: HashMap<(i32, i32, i32, u8), u32> = HashMap::new(); for v in 0..nv as u32 { let q = at(p, v); let k = |i: usize| (q[i] * 20000.0).round() as i32; let e = *seen.entry((k(0), k(1), k(2), p.s.a[v as usize * 4])).or_insert(v); let (a, b) = (root(&mut own, v), root(&mut own, e)); own[a as usize] = b; }
    for t in p.s.i.chunks_exact(3) { for k in 1..3 { let (a, b) = (root(&mut own, t[0]), root(&mut own, t[k])); own[a as usize] = b; } }
    let mut held = vec![false; nv]; for r in &p.rects { for k in 0..4 { let q = root(&mut own, r.v + k); held[q as usize] = true; } }
    let mut by: HashMap<u32, usize> = HashMap::new(); let mut o: Vec<Piece> = vec![];
    for (n, t) in p.s.i.chunks_exact(3).enumerate() { let r = root(&mut own, t[0]); if held[r as usize] || matches!(p.ink[p.s.a[t[0] as usize * 4] as usize][3], f::SIGN | f::LIVE | f::GATE) { continue; } let k = *by.entry(r).or_insert_with(|| { o.push(Piece { tris: vec![], at: [f32::MAX; 3], key: 0 }); o.len() - 1 }); o[k].tris.push(n); for v in t { let q = at(p, *v); for i in 0..3 { o[k].at[i] = o[k].at[i].min(q[i]); } } }
    o.retain(|q| q.tris.len() >= 24);
    for q in &mut o { let mut h = 0xcbf29ce484222325u64; for t in &q.tris { for k in 0..3 { let c = at(p, p.s.i[t * 3 + k]); for i in 0..3 { h = (h ^ ((c[i] - q.at[i]) * 5000.0).round() as i64 as u64).wrapping_mul(0x100000001b3); } } } q.key = h; }
    o
}
/// every shape once: its key, its triangles, how far a face may move (m); then its corners
pub fn write(parts: &[(&Part, f32)], to: &str) { let mut b: Vec<u8> = vec![]; let mut n = 0u32; let mut had: HashMap<u64, ()> = HashMap::new(); for (p, err) in parts { for q in pieces(p) { if had.insert(q.key, ()).is_some() { continue; } n += 1; b.extend(q.key.to_le_bytes()); b.extend((q.tris.len() as u32).to_le_bytes()); b.extend(err.to_le_bytes()); for t in &q.tris { for k in 0..3 { let c = at(p, p.s.i[t * 3 + k]); for i in 0..3 { b.extend((c[i] - q.at[i]).to_le_bytes()); } } } } } let mut o = n.to_le_bytes().to_vec(); o.extend(b); std::fs::write(to, o).unwrap(); }
pub type Thin = HashMap<u64, (Vec<V>, Vec<u32>)>;
pub fn read(from: &str) -> Thin { let mut o = HashMap::new(); let Ok(b) = std::fs::read(from) else { return o; }; let u = |k: usize| u32::from_le_bytes(b[k..k + 4].try_into().unwrap()); let mut k = 4; for _ in 0..u(0) { let key = u64::from_le_bytes(b[k..k + 8].try_into().unwrap()); let (nv, ni) = (u(k + 8) as usize, u(k + 12) as usize); k += 16; let p = (0..nv).map(|v| [0, 1, 2].map(|i| f32::from_bits(u(k + (v * 3 + i) * 4)))).collect(); k += nv * 12; let i = (0..ni).map(|j| u(k + j * 4)).collect(); k += ni * 4; o.insert(key, (p, i)); } o }
/// triangles before and after
pub fn put(p: &mut Part, thin: &Thin) -> (usize, usize) {
    let was = p.s.i.len() / 3; let all = pieces(p); let mut gone = vec![false; was]; let mut new: Vec<(V, u8, u8, &(Vec<V>, Vec<u32>))> = vec![];
    for q in &all { if let Some(t) = thin.get(&q.key) { let v = p.s.i[q.tris[0] * 3] as usize * 4; new.push((q.at, p.s.a[v], p.s.a[v + 1], t)); for t in &q.tris { gone[*t] = true; } } }
    let nv = p.s.p.len() / 3; let mut keep = vec![false; nv]; for (n, t) in p.s.i.chunks_exact(3).enumerate() { if !gone[n] { for v in t { keep[*v as usize] = true; } } } for r in &p.rects { for k in 0..4 { keep[(r.v + k) as usize] = true; } }
    let mut to = vec![0u32; nv]; let (mut pp, mut nn, mut aa) = (vec![], vec![], vec![]); let mut c = 0; for v in 0..nv { if keep[v] { to[v] = c; c += 1; pp.extend_from_slice(&p.s.p[v * 3..v * 3 + 3]); nn.extend_from_slice(&p.s.n[v * 3..v * 3 + 3]); aa.extend_from_slice(&p.s.a[v * 4..v * 4 + 4]); } }
    let ii: Vec<u32> = p.s.i.chunks_exact(3).enumerate().filter(|(n, _)| !gone[*n]).flat_map(|(_, t)| [to[t[0] as usize], to[t[1] as usize], to[t[2] as usize]]).collect();
    p.s.p = pp; p.s.n = nn; p.s.a = aa; p.s.i = ii; for r in &mut p.rects { r.v = to[r.v as usize]; }
    let sub = |a: V, b: V| [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; let dot = |a: V, b: V| a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let cross = |a: V, b: V| [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (o, id, part, (v, i)) in new {
        // (corners at one place are one; each face's turn there shares its light with those within 50 degrees of it, by how large they are)
        let mut one: HashMap<[i32; 3], Vec<usize>> = HashMap::new(); let key = |q: V| q.map(|c| (c * 20000.0).round() as i32); let face: Vec<V> = i.chunks_exact(3).map(|t| { let q = [0, 1, 2].map(|k| v[t[k] as usize]); cross(sub(q[1], q[0]), sub(q[2], q[0])) }).collect(); for (n, t) in i.chunks_exact(3).enumerate() { for k in t { one.entry(key(v[*k as usize])).or_default().push(n); } }
        let mut had: HashMap<([i32; 3], [i32; 3]), u32> = HashMap::new(); for (n, t) in i.chunks_exact(3).enumerate() { let l = dot(face[n], face[n]).sqrt(); if l < 1e-12 { continue; } let mut c = [0u32; 3]; for k in 0..3 { let q = v[t[k] as usize]; let mut s = [0.0f32; 3]; for m in &one[&key(q)] { let e = dot(face[*m], face[*m]).sqrt(); if e > 1e-12 && dot(face[*m], face[n]) > 0.643 * e * l { for a in 0..3 { s[a] += face[*m][a]; } } } let e = dot(s, s).sqrt().max(1e-12); let s = s.map(|a| a / e); c[k] = *had.entry((key(q), s.map(|a| (a * 60.0).round() as i32))).or_insert_with(|| p.s.v([q[0] + o[0], q[1] + o[1], q[2] + o[2]], s, id, [0, 0])); let w = c[k] as usize * 4 + 1; p.s.a[w] = part; } p.s.tri(c[0], c[1], c[2]); }
    }
    (was, p.s.i.len() / 3)
}
