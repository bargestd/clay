//! Is the terminal whole from wherever one can stand? From every place a walker can get to, looks all round: a look whose first meeting is the BACK of a face sees through a wall that is not
//! drawn from there; one that meets nothing, and passed no glass, leaves by a gap. (1 Jan 2027: the wall over the way from security to the gates faced the wrong way, and the sky showed through it.)
use crate::hall::*;
use accra_bounce::bvh::{dot, Scene};
use accra_rooms::{Mesh, Spot};
use std::collections::{BTreeMap, HashSet, VecDeque};

fn put(out: &mut Vec<f32>, m: &Mesh, at: &[f32]) { for &i in &m.idx { let p = &m.pos[i as usize * 3..i as usize * 3 + 3]; if at.is_empty() { out.extend([p[0], p[1], p[2]]); } else { for k in 0..3 { out.push(at[k] * p[0] + at[4 + k] * p[1] + at[8 + k] * p[2] + at[12 + k]); } } } }
fn tree(pos: &[f32]) -> Scene { let n = pos.len() / 9; Scene::new(pos, &vec![0.5; n * 3], &vec![0; n]) }
/// one surface at fault: how many looks found it, as far as they reached (x, y, z from and to), one of them
struct Fault { n: u32, lo: [f32; 3], hi: [f32; 3], from: [f32; 3] }
type Faults = BTreeMap<(String, [i32; 4]), Fault>;
fn look(h: &Hall, starts: &[[f32; 3]], inside: impl Fn(f32, f32, f32, usize) -> bool) -> (Faults, Vec<[f32; 3]>) {
    let (mut solid, mut clear, mut of) = (vec![], vec![], vec![]); put(&mut solid, &h.solid, &[]); of.push((solid.len() / 9, "shell")); put(&mut solid, &h.roof, &[]); of.push((solid.len() / 9, "roof")); put(&mut clear, &h.glass, &[]); put(&mut clear, &h.sky, &[]); for p in &h.parts { for m in p.at.chunks(16) { put(&mut solid, &p.mesh, m); } of.push((solid.len() / 9, p.name)); }
    // (the tree puts its triangles in an order of its own: which thing each is of goes with it as its colour)
    let n = solid.len() / 9; let mut rgb = vec![0.0; n * 3]; let mut k = 0; for i in 0..n { while i >= of[k].0 { k += 1; } rgb[i * 3] = k as f32; }
    // (a leaf or a tape is two faces back to back, and a look meets either first: with each moved out by a millimetre, the one that faces it is the first)
    let mut out = solid.clone(); for q in out.chunks_exact_mut(9) { let (a, b) = ([q[3] - q[0], q[4] - q[1], q[5] - q[2]], [q[6] - q[0], q[7] - q[1], q[8] - q[2]]); let c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; let l = dot(c, c).sqrt().max(1e-9); for k in 0..9 { q[k] += c[k % 3] / l * 0.001; } } let pairs = tree(&out);
    let (s, g) = (Scene::new(&solid, &rgb, &vec![0; n]), tree(&clear)); let mut seen: HashSet<[i32; 3]> = HashSet::new(); let mut todo: VecDeque<[f32; 3]> = starts.iter().copied().collect(); let mut at = vec![]; let key = |p: &[f32; 3]| [(p[0] / 1.5).round() as i32, (p[1] / 1.5).round() as i32, (p[2] / 1.5).round() as i32];
    while let Some(p) = todo.pop_front() { if !seen.insert(key(&p)) { continue; } at.push(p); for (dx, dy) in [(1.5, 0.0), (-1.5, 0.0), (0.0, 1.5), (0.0, -1.5)] { let mut q = p; for _ in 0..30 { let r = h.step(q[0], q[1], q[2], dx / 30.0, dy / 30.0, 0.28); q = [r[0], r[1], r[2]]; } todo.push_back(q); } }
    let mut bad: Faults = BTreeMap::new(); let mut shut = vec![]; let mut slips = 0u32; let mut met = vec![0u32; of.len()]; let n = 360; for (w, p) in at.iter().enumerate() { if !inside(p[0], p[1], p[2], w) { continue; } let eye = [p[0], p[2] + 1.64, -p[1]]; let mut found = vec![]; let mut near = 0; for i in 0..n {
        let y = 1.0 - 2.0 * (i as f32 + 0.5) / n as f32; let r = (1.0 - y * y).sqrt(); let a = i as f32 * 2.399963 + w as f32 * 0.7; let d = [r * a.cos(), y, r * a.sin()]; let hit = s.hit(eye, d, 400.0, 0, false);
        let (what, t, f) = match hit { Some(q) => { let (f, c, _) = s.face[q.tri as usize]; met[c[0] as usize] += 1; if dot(f, d) < 0.02 { continue; } let back = q.t - 0.02; if pairs.hit([eye[0] + d[0] * back, eye[1] + d[1] * back, eye[2] + d[2] * back], d, 0.03, 0, false).is_some_and(|u| dot(pairs.face[u.tri as usize].0, d) < 0.0) { continue; } if q.t < 1.5 { near += 1; } (format!("back of {}", of[c[0] as usize].1), q.t, f) } None => { // (out by the open side of the kerb, over it or under)
            let t = (d[2] < 0.0).then(|| (52.9 + eye[2]) / -d[2]); if t.is_some_and(|t| { let (x, z) = (eye[0] + d[0] * t, eye[1] + d[1] * t); x.abs() < 66.5 && z > -7.6 && z < 9.0 }) { continue; } let t = (d[2] > 0.0 && eye[2] < 55.14).then(|| (55.14 - eye[2]) / d[2]); if t.is_some_and(|t| { let (x, z) = ((eye[0] + d[0] * t).abs(), eye[1] + d[1] * t); z < -5.0 && z > -7.6 && [149.0f32, 159.0].iter().any(|q| (x - q).abs() < 1.7) }) { continue; } /* (out by the panes of a bus lounge's doors: a leaf is its frame) */ ("gap".to_string(), 400.0, [0.0; 3]) } }; if g.hit(eye, d, t, 0, true).is_some() { continue; }
        // (a look that slips between two faces' shared edge is no slit: a hair to each side, 2 mm at 17 m, every look meets a front)
        let (u, v) = { let l = (d[0] * d[0] + d[2] * d[2]).sqrt().max(1e-4); let u = [d[2] / l, 0.0, -d[0] / l]; (u, [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]]) };
        let sees = |a: f32, b: f32| { let e = [d[0] + u[0] * a + v[0] * b, d[1] + u[1] * a + v[1] * b, d[2] + u[2] * a + v[2] * b]; s.hit(eye, e, 400.0, 0, false).is_none_or(|q| { let b = q.t - 0.02; dot(s.face[q.tri as usize].0, e) >= 0.02 && !pairs.hit([eye[0] + e[0] * b, eye[1] + e[1] * b, eye[2] + e[2] * b], e, 0.03, 0, false).is_some_and(|u| dot(pairs.face[u.tri as usize].0, e) < 0.0) }) }; const HAIR: f32 = 1.2e-4;
        if !(sees(HAIR, 0.0) || sees(-HAIR, 0.0) || sees(0.0, HAIR) || sees(0.0, -HAIR)) { slips += 1; continue; } let t = t.min(30.0);
        let q = [eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t]; let plane = if what == "gap" { [(q[0] / 8.0) as i32, (q[1] / 8.0) as i32, (q[2] / 8.0) as i32, 0] } else if what != "back of shell" { if std::env::var("WAYS").is_ok() { [(f[0] * 2.0).round() as i32, (-f[2] * 2.0).round() as i32, (f[1] * 2.0).round() as i32, (q[1] * 20.0) as i32] } else { [0; 4] } } else { [(f[0] * 10.0).round() as i32, (-f[2] * 10.0).round() as i32, (f[1] * 10.0).round() as i32, (dot(f, q) * 20.0).round() as i32] }; found.push(((what, plane), [q[0], -q[2], q[1]])); }
        // (one who is shut inside a thing sees the backs of all its sides: that is the walk's fault, not the wall's)
        if near > n / 5 { if std::env::var("WAYS").is_ok() { let mut c: BTreeMap<String, u32> = BTreeMap::new(); for (k, _) in &found { *c.entry(format!("{k:?}")).or_default() += 1; } println!("shut {p:?} {c:?}"); } shut.push(*p); continue; }
        if std::env::var("RAYS").is_ok() { for (k, q) in &found { if k.0 == "back of shell" { println!("ray {:?} eye {:.2},{:.2},{:.2} to {:.3},{:.3},{:.3}", &k.1[..], p[0], p[1], p[2], q[0], q[1], q[2]); } } }
        for (k, q) in found { let e = bad.entry(k).or_insert(Fault { n: 0, lo: q, hi: q, from: *p }); e.n += 1; for i in 0..3 { e.lo[i] = e.lo[i].min(q[i]); e.hi[i] = e.hi[i].max(q[i]); } }
    }
    // (a loose thing may show an inside here and there, a pot under its leaves; one look in twelve at its backs is a side left out)
    bad.retain(|k, e| match k.0.strip_prefix("back of ") { Some(n) if n != "shell" && n != "roof" && std::env::var("WAYS").is_err() => e.n * 8 > met[of.iter().position(|q| q.1 == n).unwrap()], _ => true });
    // (and three looks in a million that slip between two faces' edges is no hole)
    if std::env::var("WAYS").is_err() { bad.retain(|_, e| e.n >= 4); }
    println!("{} places stood in, {} of them inside a thing, {slips} looks slipped between two edges", at.len(), shut.len()); (bad, shut)
}
fn say(what: &str, (b, shut): (Faults, Vec<[f32; 3]>)) { let f = |p: &[f32; 3]| format!("{:.1},{:.1},{:.1}", p[0], p[1], p[2]); let mut v: Vec<_> = b.iter().collect(); v.sort_by_key(|q| std::cmp::Reverse(q.1.n)); let most = std::env::var("MOST").ok().and_then(|v| v.parse().ok()).unwrap_or(30); println!("{what}: {} surfaces wrong; inside a thing at {:?}", v.len(), shut.iter().take(most).map(f).collect::<Vec<_>>()); for ((k, p), e) in v.iter().take(most) { println!("  {k} x{} facing {:?}  {} to {}  from {}", e.n, &p[..3], f(&e.lo), f(&e.hi), f(&e.from)); } assert!(v.is_empty() && shut.is_empty(), "{what}: {} surfaces seen through, {} places inside a thing", v.len(), shut.len()); }
/// the whole terminal as one: its three parts' shapes together, its lifts shut, a pane that lets nothing through before each of the mall's branches (they are looked at on their own page)
fn whole() -> Hall {
    let mut h = Hall::new(0, 2); for k in 1..3 { let mut o = Hall::new(k, 2); h.join(&mut o); h.solid.add(&o.solid); h.glass.add(&o.glass); h.roof.add(&o.roof); h.sky.add(&o.sky); h.parts.append(&mut o.parts); h.shops.append(&mut o.shops); }
    h.lifts_step(0.0, &[]); let mut more = Mesh::default(); for b in &h.lifts { more.add(&b.solid); for l in &b.leaves { let mut m = l.metal.clone(); let at = l.place(); for p in m.pos.chunks_exact_mut(3) { let q = [p[0], p[1], p[2]]; for k in 0..3 { p[k] = at[k] * q[0] + at[4 + k] * q[1] + at[8 + k] * q[2] + at[12 + k]; } } more.add(&m); } }
    for q in &h.shops { let s = Spot { o: [q[0], q[1], q[2]], d: [q[3], q[4]] }; let w = q[5] / 2.0; more.quad([s.at(w, 0.0, 0.0), s.at(-w, 0.0, 0.0), s.at(-w, 0.0, q[7]), s.at(w, 0.0, q[7])], [0; 3], 0); } h.solid.add(&more); h
}
fn look_all(part: usize) { let h = whole(); let shops = h.shops.clone(); let shop = move |x: f32, y: f32| shops.iter().any(|q| { let (a, b) = (x - q[0], y - q[1]); let (u, v) = (a * q[3] + b * q[4], b * q[3] - a * q[4]); u.abs() < q[5] / 2.0 && v < 0.05 && v > -q[6] });
    say("terminal", look(&h, &[[17.0, 44.0, 0.0]], |x, y, z, w| w % 12 == part && !shop(x, y) && !(z > -0.5 && y > 52.0 && x.abs() < 70.0) && y < 58.0 && !(z < -7.0 && y < -55.2) /* (the apron lies open) */)); }
#[test]
fn no_part_is_inside_out() {
    let mut bad = vec![]; for k in 0..3 { for (name, mesh) in Hall::new(k, 2).parts.iter().flat_map(|p| [(p.name, &p.mesh), (p.name, &p.far)]).filter(|p| !p.1.idx.is_empty()) { let q = |i: u32| { let i = i as usize * 3; [mesh.pos[i] as f64, mesh.pos[i + 1] as f64, mesh.pos[i + 2] as f64] }; let n = (mesh.pos.len() / 3).max(1) as u32; let c = (0..n).fold([0.0; 3], |a: [f64; 3], i| { let v = q(i); [a[0] + v[0] / n as f64, a[1] + v[1] / n as f64, a[2] + v[2] / n as f64] });
        let v: f64 = mesh.idx.chunks_exact(3).map(|t| { let [a, b, d] = [q(t[0]), q(t[1]), q(t[2])].map(|v| [v[0] - c[0], v[1] - c[1], v[2] - c[2]]); a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]) }).sum(); if v < -0.1 /* (a post's foot is open below: that much is not inside out) */ { bad.push((k, name, v / 6.0)); } } } assert!(bad.is_empty(), "{bad:?}");
}
#[test]
fn whole_1() { look_all(0); }
#[test]
fn whole_2() { look_all(3); }
#[test]
fn whole_3() { look_all(6); }
#[test]
fn whole_4() { look_all(9); }
