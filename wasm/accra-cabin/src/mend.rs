//! A packed body put right round its panels (docs/research/car-interiors/README.md "The bodies themselves"), the same for every vehicle. Which triangles are a door, a
//! bonnet, a boot is what they are designated in the vehicles editor, whole triangles: nothing here moves that border or cuts along a line (Kobina, 31 Dec 2026).
//! What is skin and was taken for the cabin is painted; every shut line is opened to a real gap, with an edge turned in on both its sides, a gutter round a lid's opening
//! and rubber round a door's; a door is shut from behind; the lids are given pressed backs. The packed file stays as it is: a level goes in, a level comes out, in the
//! same vertex. Run once a car, never in a frame.
use crate::mesh::*;
use accra_bounce::bvh::Scene;
use std::collections::HashMap;

/// a shut line's width (m), how deep a lid's edge turns in, the gutter round its opening (how deep, how wide, how high its rubber stands), how deep a door's edge and
/// its opening's go in, and how far a door's rubber reaches in
pub const GAP: f32 = 0.006; const TURN: f32 = 0.010; const GUTTER: [f32; 3] = [0.024, 0.024, 0.013]; pub const DOOR: f32 = 0.046; const LIP: f32 = 0.014;
/// the flange a door's metal has all round on its inside, in from its edge (its inner panel sits down behind it), and beside its window
pub const HEM: f32 = 0.034; const FRAME: f32 = 0.010;
pub const GLASS: u8 = 3; const PLASTIC: u8 = 6; pub const PAINT: u8 = 1; const TAIL: u8 = 8;
/// The rubber (Kobina, 31 Dec 2026: "the panel inner lining rubber is a great idea but I don't like the implementation. they appear line double lines or mesh. make them flat meshes
/// we add depth to"): one flat strip along an edge, two triangles a stretch, its bulb, groove and lip drawn in the light (src/npc/rubber.ts) from how far across it a place is
/// (`strip`: the atlas coordinate's x, its y at the top, where the atlas has nothing). Its share of light is how fit.rs knows it, darker than any skin: SEAL holds nothing in, HOLD does
const RUBBER: [u8; 3] = [38, 38, 40];
/** the blue of a cover that is counted the door's while the inside is fitted, and stays with the roof when the body is written (tools/npc/insidepack.mjs) */ pub const STAYS: u8 = 18;
pub const SEAL: u8 = 60; pub const HOLD: u8 = 56; const ACROSS: u16 = 65535;
const SKIN: [u8; 4] = [PAINT, 24, 25, 0];

#[derive(Clone, Copy, Default)]
pub struct C { pub p: V, pub n: V, pub c: [u8; 4], pub uv: [u16; 2] }
/// a triangle: its corners, its part, the byte a turning part has (0: none), its panel (0 the body, 1 front door, 2 rear door, 3 bonnet, 4 boot, 5 and 6 bumpers), and when it is
/// drawn (0 always, 1 with the boot open, 2 with the bonnet open)
#[derive(Clone, Copy, Default)]
pub struct T { pub c: [C; 3], pub part: u8, pub turns: u8, pub panel: u8, pub when: u8, /** of an outside mirror (a front door's bit over its occlusion's lowest) */ pub mir: bool }
impl T {
    pub fn mid(&self) -> V { mul(add(add(self.c[0].p, self.c[1].p), self.c[2].p), 1.0 / 3.0) }
    /// its face's way, as long as twice its area
    pub fn face(&self) -> V { cross(sub(self.c[1].p, self.c[0].p), sub(self.c[2].p, self.c[0].p)) }
    fn skin(&self) -> bool { SKIN.contains(&self.part) }
}
pub fn unpack(v: &[u8], idx: &[u32]) -> Vec<T> { unpacked(v, idx, false) }
/// `fine`: its normals are an octahedron's twelve bits twice (fair.rs), as `repack` writes them
pub fn unpacked(v: &[u8], idx: &[u32], fine: bool) -> Vec<T> {
    let f = |o: usize| f32::from_le_bytes(v[o..o + 4].try_into().unwrap()); let s = |o: usize| v[o] as i8 as f32 / 127.0;
    let at = |k: u32| { let o = k as usize * 24; C { p: [f(o), f(o + 4), f(o + 8)], n: if fine { crate::fair::unoct([v[o + 12], v[o + 13], v[o + 14]]) } else { [s(o + 12), s(o + 13), s(o + 14)] }, c: [v[o + 16], v[o + 17], v[o + 18], v[o + 19]], uv: [u16::from_le_bytes([v[o + 20], v[o + 21]]), u16::from_le_bytes([v[o + 22], v[o + 23]])] } };
    idx.chunks_exact(3).map(|t| {
        let o = t[0] as usize * 24; let (b, low) = (v[o + 15], v[o + 19] & 1);
        T { c: [at(t[0]), at(t[1]), at(t[2])], part: b & 31, turns: if b >= 128 { b } else { 0 }, panel: if b >= 32 && b < 128 { b / 32 + 3 * low } else { 0 }, when: 0, mir: b >> 5 == 1 && t.iter().all(|&k| v[k as usize * 24 + 19] & 3 == 2) }
    }).collect()
}
/// back into the packed vertex, equal corners shared; and where the always, the boot's and the bonnet's end in the index
pub fn repack(ts: &[T], fine: bool) -> (Vec<u8>, Vec<u32>, [usize; 3]) {
    let mut have: HashMap<[u8; 24], u32> = HashMap::with_capacity(ts.len()); let (mut v, mut i, mut ends) = (vec![], vec![], [0; 3]);
    for w in 0..3u8 {
        for t in ts.iter().filter(|t| t.when == w) { for c in &t.c {
            let mut b = [0u8; 24];
            let n = crate::fair::oct(c.n); for a in 0..3 { b[a * 4..a * 4 + 4].copy_from_slice(&c.p[a].to_le_bytes()); b[12 + a] = if fine { n[a] } else { (c.n[a] * 127.0).round() as i8 as u8 }; }
            b[15] = if t.turns > 0 { t.turns } else { t.part + 32 * (if t.panel > 3 { t.panel - 3 } else { t.panel }) };
            b[16..19].copy_from_slice(&c.c[..3]); b[19] = if t.turns > 0 { c.c[3] } else { c.c[3] & 252 | (t.mir && t.panel == 1) as u8 * 2 | (t.panel > 3) as u8 };
            b[20..22].copy_from_slice(&c.uv[0].to_le_bytes()); b[22..24].copy_from_slice(&c.uv[1].to_le_bytes());
            let n = have.len() as u32; let k = *have.entry(b).or_insert_with(|| { v.extend(b); n }); i.push(k);
        } }
        ends[w as usize] = i.len();
    }
    (v, i, ends)
}

/// a lid: 3 the bonnet, 4 the boot; whether it opens in two leaves; whether it is given a back
#[derive(Clone, Default)]
pub struct Lid { pub panel: u8, pub two: bool, pub back: bool, /** a tailgate that drops: its back one flat liner */ pub plate: bool }
#[derive(Default)]
pub struct Mended { pub ts: Vec<T>, pub tally: Vec<(&'static str, usize)> }

type K = [i32; 3];
pub fn key(p: V) -> K { p.map(|x| (x * 10000.0).round() as i32) }
/// which piece moves as one: the panel, and its side where the two sides are hung apart
fn moves(t: &T, two: bool) -> u8 { match t.panel { 0 => 0, 3 => 6, 4 if !two => 8, p => p * 2 + (t.mid()[2] > 0.0) as u8 } }
/// the way a panel faces, roughly
fn outward(panel: u8, z: f32) -> V { match panel { 1 | 2 => [0.0, 0.0, z.signum()], 3 => [0.25, 0.968, 0.0], 4 => [-0.75, 0.66, 0.0], 5 => [1.0, 0.0, 0.0], _ => [-1.0, 0.0, 0.0] } }
fn flat(view: u8, p: V) -> [f32; 2] { match view { 0 => [p[0], p[1]], 1 => [p[0], p[2]], _ => [p[2], p[1]] } }
fn between(a: &C, b: &C, t: f32) -> C {
    let m = |x: u8, y: u8| mix(x as f32, y as f32, t).round() as u8; let u = |x: u16, y: u16| mix(x as f32, y as f32, t).round() as u16;
    C { p: lerp(a.p, b.p, t), n: unit(lerp(a.n, b.n, t)), c: [m(a.c[0], b.c[0]), m(a.c[1], b.c[1]), m(a.c[2], b.c[2]), m(a.c[3], b.c[3])], uv: [u(a.uv[0], b.uv[0]), u(a.uv[1], b.uv[1])] }
}
/// a triangle parted along a line across its view (nothing done where it only brushes past it, or where the line's stretch `a` to `b` is not on it)
fn part(t: &T, view: u8, a: [f32; 2], b: [f32; 2], out: &mut Vec<T>) {
    let d = [b[0] - a[0], b[1] - a[1]]; let l = (d[0] * d[0] + d[1] * d[1]).sqrt(); if l < 1e-6 { out.push(*t); return; } let d = [d[0] / l, d[1] / l];
    let q = t.c.map(|c| flat(view, c.p)); let s = q.map(|q| { let h = (q[0] - a[0]) * -d[1] + (q[1] - a[1]) * d[0]; if h.abs() < 4e-4 { 0.0 } else { h } });
    if s.iter().all(|&x| x >= 0.0) || s.iter().all(|&x| x <= 0.0) { out.push(*t); return; }
    // (where the line crosses it, along the stretch)
    let along = |q: [f32; 2]| (q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]; let (mut lo, mut hi) = (f32::MAX, f32::MIN);
    for k in 0..3 { let j = (k + 1) % 3; if s[k] == 0.0 { let x = along(q[k]); lo = lo.min(x); hi = hi.max(x); } if s[k] * s[j] < 0.0 { let f = s[k] / (s[k] - s[j]); let x = mix(along(q[k]), along(q[j]), f); lo = lo.min(x); hi = hi.max(x); } }
    if hi < 2e-4 || lo > l - 2e-4 { out.push(*t); return; }
    for sign in [1.0f32, -1.0] {
        let mut p: Vec<C> = vec![];
        for k in 0..3 {
            let j = (k + 1) % 3;
            if s[k] * sign >= 0.0 { p.push(t.c[k]); }
            // (the same place whichever of its two triangles asks)
            if s[k] * s[j] < 0.0 { let (u, w) = if key(t.c[k].p) < key(t.c[j].p) { (k, j) } else { (j, k) }; p.push(between(&t.c[u], &t.c[w], s[u] / (s[u] - s[w]))); }
        }
        for k in 1..p.len().max(2) - 1 { let n = T { c: [p[0], p[k], p[k + 1]], ..*t }; let f = n.face(); if dot(f, f) > 1e-14 { out.push(n); } }
    }
}

/// some of the triangles for rays to meet. The tree puts them in an order of its own: which one was met is written where it keeps a colour
fn scene(ts: &[T], ok: impl Fn(&T) -> bool) -> Scene {
    let (mut p, mut id) = (vec![], vec![]);
    for (i, t) in ts.iter().enumerate() { if ok(t) { for c in &t.c { p.extend(c.p); } id.extend([i as f32, 0.0, 0.0]); } }
    let n = id.len() / 3; Scene::new(&p, &id, &vec![0; n])
}
/// skin that was taken for the cabin (black patches with torn edges on a bonnet or a boot): what lies under the open sky and goes on from the paint beside it. A body with a
/// livery of its own (trucks, vans, the police) has no paint part: its skin is the trim's or the livery's, and what goes on from it takes its colour. There what faces out into
/// the open counts too, not only what lies under the sky: the pieces round a truck's windscreen stand upright, and were holes once the old cabin was taken out
fn repaint(ts: &mut [T]) -> usize {
    let s = scene(ts, |t| t.turns == 0); let livery = !ts.iter().any(|t| t.part == PAINT);
    // (what lies right under a pane is within, however near the glass: a visor's hinge, an old mirror's foot. A ray set off past the pane it nearly touches saw the sky)
    let panes = scene(ts, |t| t.turns == 0 && t.part == GLASS); let within = |c: V, d: V| panes.hit(mad(c, d, 0.0003), d, 0.03, 0, true).is_some();
    // (a big triangle is asked at its middle and near each corner: a truck's light bar stands right over the middle of its roof's, and the roof had holes under it)
    let spots = |t: &T| -> Vec<V> { let (c, f) = (t.mid(), t.face()); let mut o = vec![c]; if 0.5 * dot(f, f).sqrt() > 0.03 { for k in 0..3 { let p = t.c[k].p; o.push([0, 1, 2].map(|q| c[q] + (p[q] - c[q]) * 0.7)); } } o };
    let out = |t: &T| { let f = unit(t.face()); spots(t).into_iter().any(|c| [f, mul(f, -1.0)].iter().any(|&n| {
        let a = unit(cross(n, if n[1].abs() < 0.9 { [0.0, 1.0, 0.0] } else { [1.0, 0.0, 0.0] })); let b = cross(n, a);
        [n, mad(n, a, 0.5), mad(n, a, -0.5), mad(n, b, 0.5), mad(n, b, -0.5)].iter().filter(|&&d| { let d = unit(d); s.hit(mad(c, d, 0.004), d, 6.0, 0, true).is_none() }).count() >= 4
    })) };
    let open: Vec<bool> = ts.iter().map(|t| t.turns == 0 && (10..=12).contains(&t.part) && if livery { out(t) } else {
        let ways: [V; 5] = [[0.0, 1.0, 0.0], [0.5, 0.86, 0.0], [-0.5, 0.86, 0.0], [0.0, 0.86, 0.5], [0.0, 0.86, -0.5]];
        spots(t).into_iter().any(|c| ways.iter().filter(|&&d| !within(c, d) && s.hit(mad(c, d, 0.004), d, 3.0, 0, true).is_none()).count() >= 4)
    }).collect();
    let mut edges: HashMap<(K, K), Vec<u32>> = HashMap::new();
    for (i, t) in ts.iter().enumerate() { if t.turns > 0 { continue; } for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); edges.entry((a.min(b), a.max(b))).or_default().push(i as u32); } }
    let mut now: Vec<u32> = ts.iter().enumerate().filter(|(_, t)| t.turns == 0 && if livery { matches!(t.part, 0 | 24 | 25) } else { matches!(t.part, 1 | 24) }).map(|x| x.0 as u32).collect(); let mut n = 0;
    while let Some(i) = now.pop() {
        let t = ts[i as usize]; let f = unit(t.face());
        for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); for &j in &edges[&(a.min(b), a.max(b))] {
            let o = &mut ts[j as usize]; if !open[j as usize] || !(10..=12).contains(&o.part) || dot(unit(o.face()), f).abs() < 0.8 { continue; }
            // (on a painted car within one panel only: past a bonnet's back edge is the black scuttle, not more bonnet)
            if !livery && o.panel != t.panel { continue; }
            if livery { o.part = t.part; for c in &mut o.c { let k = t.c[k].c; c.c = [k[0], k[1], k[2], c.c[3].max(200)]; c.uv = t.c[0].uv; } }
            else { o.part = PAINT; let dark = (t.c.iter().map(|c| c.c[3] as u32).sum::<u32>() / 3) as u8; for c in &mut o.c { c.c = [255, 255, 255, dark.max(c.c[3]).max(200)]; } }
            n += 1; now.push(j);
        } }
    }
    // (what is left of a painted car's under the open sky, and dark: its scuttle's black trim, or it went with the old cabin and left a hole)
    if !livery { for (i, t) in ts.iter_mut().enumerate() { if open[i] && t.panel == 0 && (10..=12).contains(&t.part) && t.c.iter().all(|c| c.c[..3].iter().all(|&k| k < 40)) { t.part = 6; n += 1; } } }
    n
}

/// Corners that lie on another triangle's edge with none of its own there: seen from most places a hair's crack that shows as a row of dots. The edge is given the corner
fn heal(ts: Vec<T>) -> (Vec<T>, usize) {
    const TOL: f32 = 6e-4; const CELL: f32 = 0.04;
    let mut n: HashMap<(K, K), u8> = HashMap::new();
    for t in ts.iter().filter(|t| t.turns == 0) { for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); let e = n.entry((a.min(b), a.max(b))).or_default(); *e = e.saturating_add(1); } }
    let open = |t: &T, k: usize| { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); n[&(a.min(b), a.max(b))] == 1 };
    let cell = |p: V| p.map(|x| (x / CELL).floor() as i32); let mut near: HashMap<[i32; 3], Vec<V>> = HashMap::new(); let mut had = std::collections::HashSet::new();
    for t in ts.iter().filter(|t| t.turns == 0) { for k in 0..3 { if open(t, k) { for p in [t.c[k].p, t.c[(k + 1) % 3].p] { if had.insert(key(p)) { near.entry(cell(p)).or_default().push(p); } } } } }
    let mut out = Vec::with_capacity(ts.len()); let mut added = 0;
    for t in ts {
        if t.turns > 0 { out.push(t); continue; }
        let mut ring: Vec<C> = vec![]; let mut more = false;
        for k in 0..3 {
            let (a, b) = (t.c[k], t.c[(k + 1) % 3]); ring.push(a); if !open(&t, k) { continue; }
            let d = sub(b.p, a.p); let l = dot(d, d).sqrt(); if l < 0.004 { continue; } let mut on: Vec<(f32, V)> = vec![];
            let mut seen = std::collections::HashSet::new(); let m = (l / CELL * 2.0).ceil() as i32 + 1;
            for q in 0..=m { let c = cell(mad(a.p, d, q as f32 / m as f32)); for x in -1..=1 { for y in -1..=1 { for z in -1..=1 { let c = [c[0] + x, c[1] + y, c[2] + z]; if !seen.insert(c) { continue; } for &p in near.get(&c).into_iter().flatten() {
                let s = dot(sub(p, a.p), d) / (l * l); if s * l < 0.0015 || (1.0 - s) * l < 0.0015 { continue; } let e = sub(p, mad(a.p, d, s)); if dot(e, e) < TOL * TOL { on.push((s, p)); } } } } } }
            on.sort_by(|a, b| a.0.total_cmp(&b.0)); on.dedup_by(|a, b| (a.0 - b.0) * l < 0.0008);
            for (s, p) in on { more = true; ring.push(C { p, ..between(&a, &b, s) }); }
        }
        if !more { out.push(t); continue; }
        // (parted by the best-shaped corner first: an ear at a time)
        while ring.len() > 3 {
            let m = ring.len(); let f = t.face(); let shape = |i: usize| { let (a, b, c) = (ring[(i + m - 1) % m].p, ring[i].p, ring[(i + 1) % m].p); let x = cross(sub(b, a), sub(c, b)); let area = dot(x, x).sqrt(); if dot(x, f) <= 0.0 { return -1.0; } let e = sub(c, a); let g = sub(b, a); let h = sub(c, b); area / dot(e, e).max(dot(g, g)).max(dot(h, h)) };
            let Some(i) = (0..m).filter(|&i| shape(i) > 1e-5).max_by(|&a, &b| shape(a).total_cmp(&shape(b))) else { break };
            out.push(T { c: [ring[(i + m - 1) % m], ring[i], ring[(i + 1) % m]], ..t }); ring.remove(i); added += 1;
        }
        if ring.len() == 3 { out.push(T { c: [ring[0], ring[1], ring[2]], ..t }); }
    }
    (out, added)
}

/// one stretch of a shut line: its two ends, the panel on each side (the one that opens first), the way out of each side's skin and in over it from the line
#[derive(Clone)]
struct Seam { p: [V; 2], who: [u8; 2], panel: [u8; 2], n: [V; 2], inw: [V; 2], part: [u8; 2], col: [[u8; 4]; 2] }
fn seams(ts: &[T], two: bool) -> Vec<Seam> {
    let mut e: HashMap<(K, K), Vec<(u32, u8)>> = HashMap::new();
    for (i, t) in ts.iter().enumerate() { if t.turns > 0 || t.part == GLASS || t.part == 23 || (10..=12).contains(&t.part) { continue; } for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); if a != b { e.entry((a.min(b), a.max(b))).or_default().push((i as u32, k as u8)); } } }
    let mut es: Vec<_> = e.into_iter().filter(|x| x.1.len() > 1).collect(); es.sort_by(|a, b| a.0.cmp(&b.0));
    let mut out = vec![];
    for (_, on) in es {
        let lead = on.iter().map(|x| ts[x.0 as usize].panel).filter(|&p| (1..=4).contains(&p)).max(); let Some(lead) = lead else { continue };
        let z = ts[on[0].0 as usize].mid()[2]; let o = outward(lead, z);
        // (of each side the face that is its skin there: the one that lies flattest to the way out)
        let mut best: Vec<(u8, f32, u32, u8)> = vec![];
        for &(i, k) in &on { let t = &ts[i as usize]; let m = moves(t, two); let f = dot(unit(t.face()), o).abs(); match best.iter_mut().find(|b| b.0 == m) { Some(b) => if f > b.1 { *b = (m, f, i, k); }, None => best.push((m, f, i, k)) } }
        if best.len() < 2 { continue; } best.sort_by(|a, b| b.0.cmp(&a.0)); best.truncate(2);
        if best.iter().any(|b| b.1 < 0.12) { continue; }
        let t0 = &ts[best[0].2 as usize]; let k = best[0].3 as usize; let p = [t0.c[k].p, t0.c[(k + 1) % 3].p]; let along = unit(sub(p[1], p[0])); let mid = lerp(p[0], p[1], 0.5);
        let mut s = Seam { p, who: [best[0].0, best[1].0], panel: [0; 2], n: [[0.0; 3]; 2], inw: [[0.0; 3]; 2], part: [0; 2], col: [[255; 4]; 2] };
        for q in 0..2 { let t = &ts[best[q].2 as usize]; let mut n = unit(t.face()); if dot(n, o) < 0.0 { n = mul(n, -1.0); } let mut d = unit(cross(n, along)); if dot(d, sub(t.mid(), mid)) < 0.0 { d = mul(d, -1.0); } s.panel[q] = t.panel; s.n[q] = n; s.inw[q] = d; s.part[q] = t.part; s.col[q] = t.c[0].c; }
        out.push(s);
    }
    out
}

fn quad(ts: &mut Vec<T>, p: [V; 4], face: V, part: u8, col: [[u8; 4]; 4], panel: u8, when: u8) {
    let c = |k: usize| C { p: p[k], n: face, c: col[k], uv: [0; 2] };
    for t in [[0, 1, 2], [0, 2, 3]] { let mut t = T { c: [c(t[0]), c(t[1]), c(t[2])], part, turns: 0, panel, when, mir: false }; let f = t.face(); if dot(f, f) < 1e-15 { continue; } if dot(f, face) < 0.0 { t.c.swap(1, 2); } ts.push(t); }
}
/// a strip of rubber: `p` its lip's two ends and then its other side's, the way round a quad goes
fn strip(ts: &mut Vec<T>, p: [V; 4], face: V, panel: u8, light: u8) {
    let from = ts.len(); quad(ts, p, face, PLASTIC, [[RUBBER[0], RUBBER[1], RUBBER[2], light]; 4], panel, 0);
    for t in &mut ts[from..] { for c in &mut t.c { c.uv = [if c.p == p[0] || c.p == p[1] { 0 } else { ACROSS }, ACROSS]; } }
}
/// an edge in a gap: little light gets down there, the sun's neither, so its colour goes too (a white van's gaps showed white)
/// the most shade's share of light a gap's wall is baked with: darker than any skin (106 of 255 in every body), by which the paint's shader knows it and takes the sky off its coat
const WALL: u8 = 96;
fn deep(c: [u8; 4], k: f32) -> [u8; 4] { let f = |x: u8| (x as f32 * k) as u8; [f(c[0]), f(c[1]), f(c[2]), (k.max(0.3) * 255.0) as u8] }

/// every shut line a gap: its two sides drawn back from it and their edges turned in; round a lid's opening a gutter with its rubber standing at the inner side; behind a
/// door's edge the opening's rubber (so nothing shows through a shut one, and an open one has its seal)
fn open_up(ts: &mut Vec<T>, two: bool) -> (Vec<Seam>, usize) {
    let ss = seams(ts, two); let mut push: HashMap<(K, u8), (V, f32)> = HashMap::new();
    for s in &ss { for q in 0..2 { for p in s.p { let e = push.entry((key(p), s.who[q])).or_default(); e.0 = add(e.0, s.inw[q]); e.1 += 1.0; } } }
    // (round a corner of the line further, so the gap is as wide there)
    let by: HashMap<(K, u8), V> = push.into_iter().map(|(k, (d, n))| { let l = dot(d, d).sqrt() / n; (k, mul(unit(d), 0.5 * GAP / l.clamp(0.55, 1.0))) }).collect();
    for t in ts.iter_mut().filter(|t| t.turns == 0) { let w = moves(t, two); for c in &mut t.c { if let Some(d) = by.get(&(key(c.p), w)) { c.p = add(c.p, *d); } } }
    let from = ts.len(); let at = |p: V, w: u8| by.get(&(key(p), w)).map_or(p, |d| add(p, *d));
    // (each corner of the line looks one way and lies in one way, the mean of its stretches', so a turned edge is one piece with its next)
    let (mut look, mut lie): (HashMap<(K, u8), V>, HashMap<(K, u8), V>) = Default::default();
    for s in &ss { for q in 0..2 { for p in s.p { let k = (key(p), s.who[q]); let e = look.entry(k).or_default(); *e = add(*e, s.n[q]); let e = lie.entry(k).or_default(); *e = add(*e, s.inw[q]); } } }
    let lids = scene(&ts[..from], |t| t.turns == 0 && (t.panel == 3 || t.panel == 4)); let skins = scene(&ts[..from], |t| t.turns == 0);
    // (where each door's window has its foot: below it the flange is wide, beside the glass narrow)
    let panes: Vec<(u8, f32, f32, f32)> = ts[..from].iter().filter(|t| t.turns == 0 && t.part == GLASS && (t.panel == 1 || t.panel == 2)).flat_map(|t| t.c.map(|c| (t.panel, c.p[2].signum(), c.p[0], c.p[1]))).collect();
    let sill = |panel: u8, p: V| panes.iter().filter(|g| g.0 == panel && g.1 * p[2] > 0.0 && (g.2 - p[0]).abs() < 0.3).map(|g| g.3).fold(f32::MAX, f32::min);
    for s in &ss {
        let lid = s.panel[0] == 3 || s.panel[0] == 4; let k = |p: V, q: usize| (key(p), s.who[q]);
        // (how it goes in: a lid's edge square to its skin; a door's straight across the car, as the kit's cards do)
        let into = |p: V, q: usize| if lid { mul(unit(look[&k(p, q)]), -1.0) } else { [0.0, 0.0, -p[2].signum()] };
        let a = [at(s.p[0], s.who[0]), at(s.p[1], s.who[0])]; let b = [at(s.p[0], s.who[1]), at(s.p[1], s.who[1])];
        let (ia, mut ib) = ([into(s.p[0], 0), into(s.p[1], 0)], [into(s.p[0], 1), into(s.p[1], 1)]);
        // (a riser at the lid's edge: square to it is back or forward, a ledge in the open over the Escalade's scuttle. Where nothing is over it, it goes the lid's way, down)
        if lid { let over = |e: V, i: V| skins.hit(mad(e, i, -0.001), i.map(|x| -x + 1e-5), 0.30, 0, false).is_none(); for k in 0..2 { if over(mad(b[k], ib[k], GUTTER[0]), ia[k]) { ib[k] = ia[k]; } } } let under = [mul(unit(lie[&k(s.p[0], 1)]), -1.0), mul(unit(lie[&k(s.p[1], 1)]), -1.0)];
        // (between a van's two back doors: two deep edges and nothing under them, as what reached over the middle would go with the other door)
        let pair = s.panel[0] == s.panel[1]; let (da, db) = if pair { (0.030, 0.030) } else if lid { (TURN, GUTTER[0]) } else { (DOOR, DOOR + 0.004) };
        let shade = |c: [u8; 4], n: f32, f: f32| [n, n, f, f].map(|k| { let mut d = deep(c, k); d[3] = d[3].min(WALL); d }); let paint = |q: usize| if s.part[q] == 24 { PAINT } else { s.part[q] };
        quad(ts, [a[0], a[1], mad(a[1], ia[1], da), mad(a[0], ia[0], da)], mul(s.inw[0], -1.0), paint(0), shade(s.col[0], 0.42, if lid { 0.15 } else { 0.5 }), s.panel[0], 0);
        quad(ts, [b[0], b[1], mad(b[1], ib[1], db), mad(b[0], ib[0], db)], mul(s.inw[1], -1.0), paint(1), shade(s.col[1], 0.32, 0.06), s.panel[1], 0);
        // (a door's flange: off the very corners of its turned edge, so there is no gap between the two)
        for (q, e, i, d) in [(0usize, a, ia, da), (1, b, ib, db)] { if lid || !(1..=2).contains(&s.panel[q]) { continue; }
            let deep_in = [mad(e[0], i[0], d), mad(e[1], i[1], d)]; let to: [V; 2] = std::array::from_fn(|k| { let mut l = lie[&(key(s.p[k]), s.who[q])]; l[2] = 0.0; mad(deep_in[k], unit(l), if e[k][1] < sill(s.panel[q], e[k]) { HEM } else { FRAME }) });
            strip(ts, [to[0], to[1], deep_in[1], deep_in[0]], mul(add(i[0], i[1]), 0.5), s.panel[q], HOLD); }
        if pair { continue; }
        let foot = [mad(b[0], ib[0], db), mad(b[1], ib[1], db)]; let far = |w: f32| [mad(foot[0], under[0], w), mad(foot[1], under[1], w)]; let out = mul(add(ib[0], ib[1]), -0.5);
        if lid {
            let g = far(GUTTER[1]); quad(ts, [foot[0], foot[1], g[1], g[0]], out, paint(1), shade(s.col[1], 0.12, 0.3), s.panel[1], 0);
            // (the rubber ends under the shut lid: where the lid dips behind its edge, as the Escalade's bonnet does, it stood out over the paint as a dark slot)
            let tall = [0, 1].map(|k| lids.hit(mad(g[k], ib[k], -0.10), ib[k].map(|x| x + 1e-5), 0.20, 0, false).map_or(GUTTER[2], |h| (0.10 - h.t - 0.004).min(GUTTER[2])));
            if tall[0].max(tall[1]) > 0.002 { strip(ts, [mad(g[0], ib[0], -tall[0]), mad(g[1], ib[1], -tall[1]), g[1], g[0]], s.inw[1], s.panel[1], HOLD); }
        // (between two doors it is the post's, not one of theirs: a strip that went with the rear door hung off its edge as a black flap)
        } else if (1..=2).contains(&s.panel[1]) { let (g, h) = (far(GAP + LIP), far(-LIP)); let d = |p: V, k: usize| mad(p, ib[k], 0.002); strip(ts, [d(g[0], 0), d(g[1], 1), d(h[1], 1), d(h[0], 0)], out, 0, HOLD); }
        else { let g = far(GAP + LIP); strip(ts, [g[0], g[1], foot[1], foot[0]], out, s.panel[1], HOLD); }
    }
    let n = ts.len() - from; (ss, n)
}

/// A door shut from behind below its window: a sheet of dark trim a hand's edge in from its skin, as far as the skin goes, behind whatever card the door has of its own (where
/// that does not reach the door's edges, or is not there). A designed inside leaves it out with the old cabin and brings its own
fn plates(ts: &mut Vec<T>) -> usize {
    let from = ts.len();
    for panel in [1u8, 2] { for s in [-1.0f32, 1.0] {
        let is = |t: &T| t.turns == 0 && t.panel == panel && t.mid()[2] * s > 0.0; let own: Vec<T> = ts.iter().filter(|t| is(t)).copied().collect(); if own.len() < 8 { continue; }
        let skin = |t: &T| t.part != GLASS && !(10..=12).contains(&t.part) && t.part != 9; let z = { let mut v: Vec<f32> = own.iter().filter(|t| skin(t) && unit(t.face())[2].abs() > 0.7).map(|t| t.mid()[2].abs()).collect(); if v.len() < 4 { continue; } v.sort_by(f32::total_cmp); v[v.len() / 2] };
        let belt = own.iter().filter(|t| t.part == GLASS).flat_map(|t| t.c.map(|c| c.p[1])).fold(f32::MAX, f32::min).min(own.iter().flat_map(|t| t.c.map(|c| c.p[1])).fold(f32::MIN, f32::max)) - 0.01;
        let (lo, hi) = own.iter().filter(|t| skin(t)).flat_map(|t| t.c).fold(([f32::MAX; 2], [f32::MIN; 2]), |b, c| ([b.0[0].min(c.p[0]), b.0[1].min(c.p[1])], [b.1[0].max(c.p[0]), b.1[1].max(c.p[1])]));
        let sc = scene(&own, |t| skin(t) && t.c.iter().all(|c| c.p[2].abs() > z - 0.14)); let inner = scene(&own, |t| (10..=12).contains(&t.part));
        let at = |x: f32, y: f32| sc.hit([x, y, s * 3.0], [1e-4, 1e-4, -s], 3.0 - z + 0.16, 0, false).map(|h| 3.0 - h.t);
        const N: usize = 9; const M: usize = 5; let mut rows: Vec<[Option<V>; M]> = vec![];
        for j in 0..N {
            let y = mix(belt, lo[1] + 0.012, j as f32 / (N - 1) as f32); let xs: Vec<f32> = (0..=90).map(|k| mix(lo[0], hi[0], k as f32 / 90.0)).filter(|&x| at(x, y).is_some()).collect();
            let mut row = [None; M]; if xs.len() > 4 { let (a, b) = (xs[0] + 0.004, xs[xs.len() - 1] - 0.004); for (k, q) in row.iter_mut().enumerate() { let x = mix(a, b, k as f32 / (M - 1) as f32); let out = at(x, y).or_else(|| at(x.clamp(a + 0.02, b - 0.02), y)).unwrap_or(z);
                let card = inner.hit([x, y, 0.0], [1e-4, 1e-4, s], 2.0, 0, false).map_or(0.0, |h| h.t + 0.006); *q = Some([x, y, s * (out - DOOR + 0.006).max(card).min(out - 0.012)]); } }
            rows.push(row);
        }
        for w in rows.windows(2) { for k in 0..M - 1 { if let [Some(a), Some(b), Some(c), Some(d)] = [w[0][k], w[0][k + 1], w[1][k + 1], w[1][k]] { quad(ts, [a, b, c, d], [0.0, 0.0, -s], 10, [[255, 255, 255, 120]; 4], panel, 0); } } }
    } }
    ts.len() - from
}

/// A number plate as it is packed: its middle, its way out, along it (its picture's u), up it, half its size, its picture's corners, its colour
struct Tag { c: V, n: V, u: V, v: V, h: [f32; 2], uv: [[f32; 2]; 2], col: [u8; 4] }
/// the packed plates, flat boards of two triangles, taken out
fn take_tags(ts: &mut Vec<T>) -> Vec<Tag> {
    let is = |t: &T| t.part == 23 && t.turns == 0; let all: Vec<T> = ts.iter().filter(|t| is(t)).copied().collect(); let mut out = vec![];
    for x in [1.0f32, -1.0] {
        let c: Vec<C> = all.iter().filter(|t| t.mid()[0] * x > 0.0).flat_map(|t| t.c).collect(); if c.len() < 6 { continue; }
        let f = |c: &C| [c.uv[0] as f32, c.uv[1] as f32]; let (lo, hi) = c.iter().map(f).fold(([f32::MAX; 2], [f32::MIN; 2]), |b, q| ([b.0[0].min(q[0]), b.0[1].min(q[1])], [b.1[0].max(q[0]), b.1[1].max(q[1])]));
        let at = |u: f32, v: f32| c.iter().min_by(|a, b| { let d = |c: &C| { let q = f(c); (q[0] - u).abs() + (q[1] - v).abs() }; d(a).total_cmp(&d(b)) }).unwrap().p; let (tl, tr, bl) = (at(lo[0], lo[1]), at(hi[0], lo[1]), at(lo[0], hi[1]));
        let (u, v) = (sub(tr, tl), sub(tl, bl)); let h = [0.5 * dot(u, u).sqrt(), 0.5 * dot(v, v).sqrt()]; if h[0] < 0.05 || h[1] < 0.02 { continue; } let (u, v) = (unit(u), unit(v)); let mut n = unit(cross(u, v)); if n[0] * x < 0.0 { n = mul(n, -1.0); }
        out.push(Tag { c: add(tl, sub(mul(u, h[0]), mul(v, h[1]))), n, u, v, h, uv: [lo, hi], col: c[0].c });
    }
    if out.len() * 2 < all.len() { return vec![]; } ts.retain(|t| !is(t)); out
}
/// The number plates hung: a plate with round corners and a bevelled edge in a black frame that goes back to the skin wherever that is (Kobina, 31 Dec 2026: "there's no
/// depth. the plates have squared edges"). One that lay across a shut line is moved the least up or down that takes it off it, one across two doors onto the left one
fn tags(ts: &mut Vec<T>, list: Vec<Tag>, two: bool) -> usize {
    let from = ts.len(); let was = ts.clone();
    for g in list {
        let into = [-g.n[0] + 1e-4, -g.n[1] + 1e-4, -g.n[2] + 1e-4]; let near = |t: &T| t.turns == 0 && !(10..=12).contains(&t.part) && { let d = sub(t.mid(), g.c); dot(d, d) < 1.2 }; let s = scene(&was, near); if was.iter().filter(|t| near(t)).count() < 4 { continue; }
        // (what is behind it at a place: how far out, which triangle's panel, whether a plate may hang on it. A triangle is found by its colour, the tree puts them in its own order)
        let feel = |du: f32, dv: f32| -> Option<(f32, u8, bool)> { let q = mad(mad(g.c, g.u, du), g.v, dv); let h = s.hit(mad(q, g.n, 0.4), into, 0.8, 0, false)?; let t = &was[s.face[h.tri as usize].1[0] as usize]; Some((0.4 - h.t, moves(t, two), !matches!(t.part, GLASS | 7 | 8 | 4))) };
        let bed = |du: f32, dv: f32| -> Option<(u8, f32)> { let mut who = None; let mut far = f32::MIN; for a in 0..9 { for b in 0..5 { let f = feel(du + (a as f32 / 4.0 - 1.0) * (g.h[0] + 0.012), dv + (b as f32 / 2.0 - 1.0) * (g.h[1] + 0.012))?; let lid = if f.1 >= 10 { 10 } else { f.1 }; if !f.2 || *who.get_or_insert(lid) != lid { return None; } far = far.max(f.0); } } who.map(|w| (w, far)) };
        let aside: &[f32] = if two && g.n[0] < 0.0 { &[1.0, -1.0, 0.0] } else { &[0.0] }; let left = if g.u[2] > 0.0 { -1.0 } else { 1.0 }; let mut set = None;
        'found: for &a in aside { for k in 0..=15 { for s in [1.0f32, -1.0] { let (du, dv) = (a * left * (g.h[0] + 0.045), s * 0.01 * k as f32); if let Some(b) = bed(du, dv) { set = Some((du, dv, b.0, b.1)); break 'found; } } } }
        // (nowhere clear of a line: where it was, on what is behind its middle)
        let (du, dv, _, far) = set.unwrap_or_else(|| { let f = feel(0.0, 0.0); (0.0, 0.0, f.map_or(0, |f| f.1), (0..45).filter_map(|k| feel(((k % 9) as f32 / 4.0 - 1.0) * g.h[0], ((k / 9) as f32 / 2.0 - 1.0) * g.h[1])).map(|f| f.0).filter(|&d| d < 0.05).fold(-0.02, f32::max)) });
        let c = mad(mad(g.c, g.u, du), g.v, dv); let panel = s.hit(mad(c, g.n, 0.4), into, 0.8, 0, false).map_or(0, |h| was[s.face[h.tri as usize].1[0] as usize].panel);
        // (round it, the corners' radius the drawn border's and what lies outside that)
        const N: usize = 3; let rad = 0.115 * 2.0 * g.h[1]; let ring = |by: f32| -> Vec<[f32; 2]> { let (h, r) = ([g.h[0] + by, g.h[1] + by], (rad + by).max(0.001)); [(1.0f32, 1.0f32, 0.0f32), (-1.0, 1.0, 1.0), (-1.0, -1.0, 2.0), (1.0, -1.0, 3.0)].iter().flat_map(|&(x, y, q)| (0..=N).map(move |k| { let a = (q + k as f32 / N as f32) * std::f32::consts::FRAC_PI_2; [x * (h[0] - r) + r * a.cos(), y * (h[1] - r) + r * a.sin()] })).collect() };
        let face = far + 0.012; let put = |q: [f32; 2], out: f32| mad(mad(mad(c, g.u, q[0]), g.v, q[1]), g.n, out);
        let uv = |q: [f32; 2]| -> [u16; 2] { let (a, b) = (0.5 + 0.5 * q[0] / g.h[0], 0.5 - 0.5 * q[1] / g.h[1]); [mix(g.uv[0][0], g.uv[1][0], a.clamp(0.0, 1.0)) as u16, mix(g.uv[0][1], g.uv[1][1], b.clamp(0.0, 1.0)) as u16] };
        let lean = |q: [f32; 2], k: f32| { let i = [(q[0].abs() - (g.h[0] - rad)).max(0.0) * q[0].signum(), (q[1].abs() - (g.h[1] - rad)).max(0.0) * q[1].signum()]; unit(add(mul(g.n, 1.0 - k), mul(unit(add(mul(g.u, i[0]), mul(g.v, i[1]))), k))) };
        let tri = |ts: &mut Vec<T>, p: [C; 3], part: u8| { let mut t = T { c: p, part, turns: 0, panel, when: 0, mir: false }; if dot(t.face(), t.face()) < 1e-16 { return; } if dot(t.face(), t.c[0].n) < 0.0 { t.c.swap(1, 2); } if panel >= 5 { part_at_middle(&t, ts); } else { ts.push(t); } };
        let white = |k: f32| [g.col[0], g.col[1], g.col[2], (255.0 * k) as u8]; let black = |k: f32| [20u8, 20, 21, (255.0 * k) as u8];
        let (r0, r1) = (ring(-0.0016), ring(0.0)); let m = r0.len(); let v0: Vec<C> = r0.iter().map(|&q| C { p: put(q, face), n: g.n, c: white(1.0), uv: uv(q) }).collect();
        for k in 1..m - 1 { tri(ts, [v0[0], v0[k], v0[k + 1]], 23); }
        // (its edge; then the frame: up beside it, over, down, and back to the skin)
        let steps: [(f32, f32, f32, f32); 5] = [(0.0012, -0.0042, 0.35, 0.0), (0.0016, -0.0004, 0.8, 0.1), (0.0060, -0.0004, 1.0, 0.1), (0.0085, -0.0032, 0.9, 0.7), (0.0090, 99.0, 0.35, 1.0)];
        let edge: Vec<C> = r1.iter().map(|&q| C { p: put(q, face - 0.0030), n: lean(q, 0.6), c: white(0.7), uv: uv(q) }).collect(); for k in 0..m { let j = (k + 1) % m; tri(ts, [C { n: lean(r0[k], 0.4), ..v0[k] }, edge[k], edge[j]], 23); tri(ts, [C { n: lean(r0[k], 0.4), ..v0[k] }, edge[j], C { n: lean(r0[j], 0.4), ..v0[j] }], 23); }
        let mut last: Option<Vec<C>> = None;
        for (by, down, k, l) in steps { let q = ring(by); let row: Vec<C> = q.iter().map(|&q| { let out = if down > 1.0 { feel(du + q[0], dv + q[1]).map_or(far - 0.02, |f| f.0.max(far - 0.09)) - 0.003 } else { face + down }; C { p: put(q, out), n: lean(q, l), c: black(k), uv: [0; 2] } }).collect();
            if let Some(a) = &last { for i in 0..m { let j = (i + 1) % m; tri(ts, [a[i], row[i], row[j]], PLASTIC); tri(ts, [a[i], row[j], a[j]], PLASTIC); } } last = Some(row); }
    }
    ts.len() - from
}
/// Ahenfie Motors' badge on the nose: how high its middle is, how tall it is, and the disc it stands on (its radius; 0: straight on the paint)
pub struct Badge { pub y: f32, pub z: f32, pub tall: f32, pub disc: f32, /** the maker's own is taken out for it, and it is left to be drawn by itself (`Skin`) */ pub bare: bool }
/// The badge hung in the middle of the nose (Kobina, 31 Dec 2026: "add the chromium logos to the steering wheel and the front"; "always opt for normal map and POM to save on
/// tris"): the logo itself is the shader's, by the pixel (src/npc/badge.ts). On paint it is the skin under it once more, cut to the badge's square and a hair's breadth out, of
/// the same paint and leaning the same way, so nothing of the patch shows but the logo. Over a grille it is a flat black disc with a wall round it (its rim the shader's), and
/// whatever stood there of the maker's own is taken out. It goes with what it is on, a bonnet or a bumper. The place on the badge, in its heights, goes in the picture's
/// coordinates (materials.ts lBdg): the logo alone in the left half of its box, on a disc in the right
fn hang(ts: &mut Vec<T>, b: &Badge) -> usize {
    let near = |t: &T| t.turns == 0 && t.when == 0 && t.part != 23 && t.part != GLASS && !(10..=12).contains(&t.part) && t.mid()[0] > 0.8 && (t.mid()[2] - b.z).abs() < 0.8 && (t.mid()[1] - b.y).abs() < 0.8;
    let was = ts.clone(); let s = scene(&was, near); let hit = |o: V, d: V, far: f32| s.hit(o, [d[0] + 1e-5, d[1] + 1e-5, d[2] + 1e-5], far, 0, false).map(|h| (h.t, was[s.face[h.tri as usize].1[0] as usize]));
    let Some((t0, _)) = hit([4.6, b.y, b.z], [-1.0, 0.0, 0.0], 4.6) else { return 0 }; let c = [4.6 - t0, b.y, b.z]; let mut n = [1.0, 0.0, 0.0]; let on_disc = b.disc > 0.0; let r = if on_disc { b.disc } else { 0.5 * b.tall };
    // (the way it faces: the plane through what lies under it, felt out twice, the second time from straight over it)
    // (on the middle it faces neither side, whatever the skin there says)
    let frame = |n: V| { let u = unit(cross([0.0, 1.0, 0.0], n)); (u, cross(n, u)) };
    if !on_disc { for _ in 0..2 { let (u, v) = frame(n); let at = |w: V, k: f32| hit(mad(mad(c, w, k), n, 0.3), mul(n, -1.0), 0.6).map(|h| mad(mad(c, w, k), n, 0.3 - h.0)); let (Some(p), Some(q)) = (at(v, -0.8 * r), at(v, 0.8 * r)) else { break }; let d = unit(sub(q, p)); let e = if b.z.abs() < 0.002 { [0.0, 0.0, -1.0] } else { match (at(u, -0.8 * r), at(u, 0.8 * r)) { (Some(p), Some(q)) => unit(sub(q, p)), _ => u } }; n = unit(cross(e, d)); if n[0] < 0.0 { n = mul(n, -1.0); } } }
    // (across to the right as one stands before it, and up)
    let (u, v) = frame(n); let feel = |q: [f32; 2]| hit(mad(mad(mad(c, u, q[0]), v, q[1]), n, 0.3), mul(n, -1.0), 0.6).map(|h| (0.3 - h.0, h.1.panel));
    let tall = if on_disc { b.disc / 0.8 } else { b.tall }; let uv = |p: V| -> [u16; 2] { let d = sub(p, c); let q = [dot(d, u) / tall, dot(d, v) / tall]; [(65535.0 * (if on_disc { 0.375 } else { 0.125 } + 0.12 * q[0])) as u16, (65535.0 * (0.538 + 0.036 * q[1])) as u16] };
    let from;
    if on_disc {
        let mut far = f32::MIN; for i in 0..=12 { for j in 0..=12 { let q = [(i as f32 / 6.0 - 1.0) * r, (j as f32 / 6.0 - 1.0) * r]; if q[0].hypot(q[1]) <= r { if let Some(f) = feel(q) { far = far.max(f.0); } } } }
        // (the maker's own, or a grille's bar: gone where the disc covers all of it)
        ts.retain(|t| { let gone = near(t) && t.c.iter().all(|p| { let d = sub(p.p, c); dot(d, u).hypot(dot(d, v)) < r * 1.03 && (-0.07..0.03 + far).contains(&dot(d, n)) }); !gone }); if b.bare { return 0; }
        from = ts.len(); let face = far + 0.004; let panel = feel([0.0, 0.0]).map_or(0, |f| f.1); const N: usize = 20;
        let at = |k: usize, out: f32| { let a = std::f32::consts::TAU * ((k % N) as f32 + 0.5) / N as f32; let side = add(mul(u, a.cos()), mul(v, a.sin())); (mad(mad(c, side, r), n, out), side) };
        let mut push = |mut t: T| { if dot(t.face(), t.c[0].n) < 0.0 { t.c.swap(1, 2); } if panel >= 5 { part_at_middle(&t, ts); } else { ts.push(t); } };
        for i in 1..N - 1 { push(T { c: [0, i, i + 1].map(|i| { let p = at(i, face).0; C { p, n, c: [36, 36, 38, 255], uv: uv(p) } }), part: PLASTIC, turns: 0, panel, when: 0, mir: false }); }
        for i in 0..N { let e = |k: usize, out: f32| { let (p, n) = at(k, out); C { p, n, c: [200, 202, 206, if out < 0.0 { 110 } else { 255 }], uv: [0; 2] } }; let low = -0.05 - far.max(0.0); let q = [e(i, face), e(i, low), e(i + 1, low), e(i + 1, face)]; for t in [[0, 1, 2], [0, 2, 3]] { push(T { c: t.map(|k| q[k]), part: 2, turns: 0, panel, when: 0, mir: false }); } }
    } else {
        // (only the outermost skin: what is seen from straight over it)
        from = ts.len(); if b.bare { return 0; } let half = [0.60 * tall];
        for t in was.iter().filter(|t| near(t)) {
            let f = unit(t.face()); if dot(f, n) < 0.3 { continue; } let m = t.mid(); let d = sub(m, c); if dot(d, n).abs() > 0.12 { continue; }
            let mut poly: Vec<C> = t.c.to_vec();
            for (ax, h) in [(u, half[0]), (mul(u, -1.0), half[0]), (v, 0.65 * tall), (mul(v, -1.0), 0.45 * tall)] { let g = |p: &C| h - dot(sub(p.p, c), ax); let mut out = vec![]; for i in 0..poly.len() { let (a, e) = (poly[i], poly[(i + 1) % poly.len()]); let (x, y) = (g(&a), g(&e)); if x >= 0.0 { out.push(a); } if (x >= 0.0) != (y >= 0.0) { out.push(between(&a, &e, x / (x - y))); } } poly = out; if poly.len() < 3 { break; } }
            if poly.len() < 3 { continue; }
            let mid = mul(poly.iter().fold([0.0; 3], |s, p| add(s, p.p)), 1.0 / poly.len() as f32); let d = sub(mid, c); let Some(top) = feel([dot(d, u), dot(d, v)]) else { continue }; if (top.0 - dot(d, n)).abs() > 0.004 { continue; }
            for p in &mut poly { p.uv = uv(p.p); p.p = mad(p.p, f, 0.0007); }
            for k in 1..poly.len() - 1 { let t = T { c: [poly[0], poly[k], poly[k + 1]], ..*t }; let a = t.face(); if dot(a, a) < 1e-14 { continue; } if t.panel >= 5 { part_at_middle(&t, ts); } else { ts.push(t); } }
        }
    }
    ts.len() - from
}
/// a bumper's halves are hung apart: what lies over the middle is parted there
fn part_at_middle(t: &T, out: &mut Vec<T>) { part(t, 2, [0.0, -1.0], [0.0, 9.0], out); }

/// A lid's back: what is pressed into one, a frame that stands out all round (and round its window) and a sheet behind the skin between, with two ribs across. Paint
/// where the lid is metal, dark trim where it has a window (a tailgate). Felt out with rays from inside, so it lies in front of whatever the lid has
fn back(ts: &mut Vec<T>, ss: &[Seam], who: u8, panel: u8, two: bool, plate: bool, when: u8) -> usize {
    let mine: Vec<T> = ts.iter().filter(|t| t.turns == 0 && t.panel == panel && moves(t, two) == who).copied().collect(); if mine.len() < 6 { return 0; }
    let z = mine[0].mid()[2]; let o = outward(panel, z); let mut m = [0.0; 3];
    for t in &mine { if t.part == GLASS { continue; } let f = t.face(); let u = unit(f); if dot(u, o).abs() > 0.5 { m = add(m, if dot(f, o) < 0.0 { mul(f, -1.0) } else { f }); } }
    let m = unit([m[0], m[1], if two { m[2] * 0.0 } else { 0.0 }]); let e1: V = [0.0, 0.0, 1.0]; let e2 = unit(cross(m, e1));
    let on = |p: V| [dot(p, e1), dot(p, e2)]; let line: Vec<([f32; 2], [f32; 2])> = ss.iter().filter(|s| s.who.contains(&who)).map(|s| (on(s.p[0]), on(s.p[1]))).collect(); if line.len() < 4 { return 0; }
    /// round a middle, how far out the lines are: the outline as it is seen from there, thinned to its corners
    fn round(line: &[([f32; 2], [f32; 2])], c: [f32; 2], on: &dyn Fn([f32; 2]) -> bool) -> Vec<[f32; 2]> {
        const N: usize = 160; let mut r = vec![0.0f32; N];
        for (k, r) in r.iter_mut().enumerate() { let a = k as f32 / N as f32 * std::f32::consts::TAU; let d = [a.cos(), a.sin()];
            for (p, q) in line { let e = [q[0] - p[0], q[1] - p[1]]; let w = [p[0] - c[0], p[1] - c[1]]; let det = d[1] * e[0] - d[0] * e[1]; if det.abs() < 1e-9 { continue; } let t = (w[1] * e[0] - w[0] * e[1]) / det; let s = (d[0] * w[1] - d[1] * w[0]) / det; if t > 0.02 && (-0.02..=1.02).contains(&s) { *r = r.max(t); } } }
        let good = r.iter().filter(|&&x| x > 0.0).count(); if good * 2 < N { return vec![]; }
        for k in 0..N { if r[k] == 0.0 { let a = (1..N).map(|j| r[(k + N - j) % N]).find(|&x| x > 0.0).unwrap(); let b = (1..N).map(|j| r[(k + j) % N]).find(|&x| x > 0.0).unwrap(); r[k] = a.min(b); } }
        // (no further out than the lid itself goes without a break wider than a hand: a line of another piece beyond it is not its edge)
        for (k, r) in r.iter_mut().enumerate() { let a = k as f32 / N as f32 * std::f32::consts::TAU; let (mut last, mut t) = (0.0f32, 0.05f32); while t < *r { if on([c[0] + a.cos() * t, c[1] + a.sin() * t]) { last = t; } else if t - last > 0.10 { break; } t += 0.012; } if last > 0.05 && *r - last > 0.016 { *r = last; } }
        // (a spike or a notch one ray wide is a crack in the line, not its shape)
        let was = r.clone(); for k in 0..N { let (a, b) = (was[(k + N - 1) % N], was[(k + 1) % N]); r[k] = was[k].min(a.max(b)).max(a.min(b)); }
        let p: Vec<V> = (0..=N).map(|k| { let a = (k % N) as f32 / N as f32 * std::f32::consts::TAU; [c[0] + r[k % N] * a.cos(), c[1] + r[k % N] * a.sin(), 0.0] }).collect();
        let far = (0..N).max_by(|&a, &b| r[a].total_cmp(&r[b])).unwrap(); let turned: Vec<V> = (0..=N).map(|k| p[(k + far) % N]).collect();
        let mut t = vec![turned[0]]; crate::fit::simplify(&turned[..=N / 2], 0.007, &mut t); crate::fit::simplify(&turned[N / 2..], 0.007, &mut t); t.pop(); t.iter().map(|p| [p[0], p[1]]).collect()
    }
    let mean = |l: &[([f32; 2], [f32; 2])]| { let (mut a, mut b) = ([f32::MAX; 2], [f32::MIN; 2]); for (p, q) in l { for x in [p, q] { for k in 0..2 { a[k] = a[k].min(x[k]); b[k] = b[k].max(x[k]); } } } [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1])] };
    let c = mean(&line); let all = scene(&mine, |_| true); let far = mine.iter().map(|t| dot(t.mid(), m)).fold(f32::MAX, f32::min) - 0.4; let is = |q: [f32; 2]| all.hit(mad(add(mul(e1, q[0]), mul(e2, q[1])), m, far), m, 3.0, 0, true).is_some(); let ring = round(&line, c, &is); if ring.len() < 4 { return 0; }
    let s = scene(&mine, |t| t.part != GLASS); let pane: Vec<([f32; 2], [f32; 2])> = { let mut e: HashMap<(K, K), (u8, V, V)> = HashMap::new(); for t in mine.iter().filter(|t| t.part == GLASS) { for k in 0..3 { let (a, b) = (t.c[k].p, t.c[(k + 1) % 3].p); let (x, y) = (key(a), key(b)); e.entry((x.min(y), x.max(y))).or_insert((0, a, b)).0 += 1; } } e.values().filter(|x| x.0 == 1).map(|x| (on(x.1), on(x.2))).collect() };
    let window = if pane.len() > 3 { round(&pane, mean(&pane), &|_| true) } else { vec![] };
    let hit = |q: [f32; 2]| { let base = add(mul(e1, q[0]), mul(e2, q[1])); let near = mine.iter().map(|t| dot(t.mid(), m)).fold(f32::MAX, f32::min) - 0.4; let h = s.hit(mad(base, m, near), m, 3.0, 0, false)?; let o = s.hit(mad(base, m, near + 3.0), mul(m, -1.0), 3.0, 0, false)?; Some((near + h.t).max(near + 3.0 - o.t - 0.09)) };
    // (nothing of it further in than a hand's breadth behind its skin is its inside: a shelf's cord, a stay)
    // (how far out the lid's inside is, felt once over a net; asked for a place, the nearest within `r` of it)
    const NET: usize = 72; let (nlo, nhi) = ring.iter().fold(([f32::MAX; 2], [f32::MIN; 2]), |b, p| ([b.0[0].min(p[0]), b.0[1].min(p[1])], [b.1[0].max(p[0]), b.1[1].max(p[1])])); let cell = [(nhi[0] - nlo[0]) / NET as f32, (nhi[1] - nlo[1]) / NET as f32];
    let net: Vec<f32> = (0..NET * NET).map(|k| hit([nlo[0] + ((k % NET) as f32 + 0.5) * cell[0], nlo[1] + ((k / NET) as f32 + 0.5) * cell[1]]).unwrap_or(99.0)).collect();
    let depth = |q: [f32; 2], r: f32| -> f32 { let f = |v: f32, k: usize| (((v - nlo[k]) / cell[k]).floor() as i32).clamp(0, NET as i32 - 1); let mut b = f32::MAX; for y in f(q[1] - r, 1)..=f(q[1] + r, 1) { for x in f(q[0] - r, 0)..=f(q[0] + r, 0) { b = b.min(net[y as usize * NET + x as usize]); } } b };
    let inset = |ring: &[[f32; 2]], by: f32| -> Vec<[f32; 2]> { let n = ring.len(); (0..n).map(|k| { let (a, p, b) = (ring[(k + n - 1) % n], ring[k], ring[(k + 1) % n]); let u = unit([p[0] - a[0], p[1] - a[1], 0.0]); let v = unit([b[0] - p[0], b[1] - p[1], 0.0]); let (x, y) = ([-u[1], u[0]], [-v[1], v[0]]); let h = [x[0] + y[0], x[1] + y[1]]; let l = (h[0] * h[0] + h[1] * h[1]).sqrt().max(1e-6); let co = (h[0] * x[0] + h[1] * x[1]) / l; let k = by / (l * co.max(0.45)); [p[0] + h[0] * k, p[1] + h[1] * k] }).collect() };
    let trim = plate || !window.is_empty(); let (part, col) = if trim { (PLASTIC, [38, 40, 43]) } else { let t = mine.iter().filter(|t| t.skin()).max_by(|a, b| dot(a.face(), a.face()).total_cmp(&dot(b.face(), b.face()))); t.map_or((PAINT, [255; 3]), |t| (t.part, [t.c[0].c[0], t.c[0].c[1], t.c[0].c[2]])) }; let part = if part == 24 { PAINT } else { part };
    let from = ts.len(); let tone = |k: f32| [col[0], col[1], col[2], (k * 255.0) as u8];
    // (where the lid has nothing there, off its rim or in a hole of it: as deep as it is a little further in)
    let lift = |q: [f32; 2], d: f32, r: f32, or: f32| -> f32 { let h = (0..14).map(|k| { let t = k as f32 * 0.03; depth([mix(q[0], c[0], t), mix(q[1], c[1], t)], r) }).find(|&h| h < 90.0).unwrap_or(or); h - d };
    let mid_h = depth(c, 0.03); let mid_h = if mid_h > 90.0 { mine.iter().map(|t| dot(t.mid(), m)).sum::<f32>() / mine.len() as f32 } else { mid_h };
    // a sheet of places (across, along, how far out), its faces with how open each corner is; let down wherever the lid would stand through one of them; then drawn, facing in
    #[derive(Default)] struct Sheet { p: Vec<V>, f: Vec<([usize; 3], [f32; 3], bool)> }
    impl Sheet {
        fn ring(&mut self, q: &[[f32; 2]], h: impl Fn([f32; 2]) -> f32) -> Vec<usize> { q.iter().map(|&q| { self.p.push([q[0], q[1], h(q)]); self.p.len() - 1 }).collect() }
        fn band(&mut self, a: &[usize], b: &[usize], ta: f32, tb: f32, free: bool) { let n = a.len(); for k in 0..n { let j = (k + 1) % n; self.f.push(([a[k], a[j], b[j]], [ta, ta, tb], free)); self.f.push(([a[k], b[j], b[k]], [ta, tb, tb], free)); } }
    }
    let lay = |ts: &mut Vec<T>, mut s: Sheet| {
        for _ in 0..4 { for f in 0..s.f.len() { let (k, _, free) = s.f[f]; if !free { continue; } let p = k.map(|k| s.p[k]); let mut over = 0.0f32;
            for a in 0..=6 { for b in 0..=6 - a { let (u, v) = (a as f32 / 6.0, b as f32 / 6.0); let w = 1.0 - u - v; let q = [0, 1, 2].map(|i| p[0][i] * w + p[1][i] * u + p[2][i] * v); let h = depth([q[0], q[1]], 0.0); if h < 90.0 { over = over.max(q[2] - h + 0.004); } } }
            if over > 0.0 { for k in k { s.p[k][2] -= over; } } } }
        for (k, t, _) in &s.f {
            let p = k.map(|k| add(add(mul(e1, s.p[k][0]), mul(e2, s.p[k][1])), mul(m, s.p[k][2]))); let f = cross(sub(p[1], p[0]), sub(p[2], p[0])); if dot(f, f) < 1e-14 { continue; }
            let f = unit(f); let back = dot(f, m) > 0.0; let n = if back { mul(f, -1.0) } else { f }; let c = |i: usize| C { p: p[i], n, c: tone(t[i]), uv: [0; 2] };
            ts.push(T { c: if back { [c(0), c(2), c(1)] } else { [c(0), c(1), c(2)] }, part, turns: 0, panel, when, mir: false });
        }
    };
    let press = |ts: &mut Vec<T>, ring: &[[f32; 2]], ribs: bool| {
        // (its edge, up from the lid's turned one; the frame; down into the sheet; and the sheet itself, in to its middle)
        let c = [ring.iter().map(|p| p[0]).sum::<f32>() / ring.len() as f32, ring.iter().map(|p| p[1]).sum::<f32>() / ring.len() as f32];
        let wide = { let (a, b) = ring.iter().fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[1]), s.1.max(p[1]))); b - a }; let w = (wide * 0.16).clamp(0.02, 0.055); let mut s = Sheet::default();
        let r0 = s.ring(&inset(ring, 0.004), |q| lift(q, 0.003, 0.0, mid_h)); let r1 = s.ring(&inset(ring, 0.010), |q| lift(q, 0.020, 0.012, mid_h)); let r2 = s.ring(&inset(ring, w), |q| lift(q, 0.022, 0.02, mid_h));
        let q3 = inset(ring, w + 0.012); let r3 = s.ring(&q3, |q| lift(q, 0.008, 0.02, mid_h)); let half: Vec<[f32; 2]> = q3.iter().map(|q| [mix(q[0], c[0], 0.5), mix(q[1], c[1], 0.5)]).collect(); let r4 = s.ring(&half, |q| lift(q, 0.008, 0.03, mid_h)); let hub = s.ring(&[c], |q| lift(q, 0.008, 0.04, mid_h))[0];
        s.band(&r0, &r1, 0.55, 0.9, false); s.band(&r1, &r2, 1.0, 1.0, true); s.band(&r2, &r3, 0.8, 0.45, true); s.band(&r3, &r4, 0.6, 0.95, true); for k in 0..r4.len() { s.f.push(([r4[k], r4[(k + 1) % r4.len()], hub], [0.95; 3], true)); }
        lay(ts, s); if !ribs { return; }
        // two ribs, a V from the middle of the lid's lower edge to its upper corners
        let (lo, hi) = q3.iter().fold(([f32::MAX; 2], [f32::MIN; 2]), |b, p| ([b.0[0].min(p[0]), b.0[1].min(p[1])], [b.1[0].max(p[0]), b.1[1].max(p[1])]));
        for side in [-1.0f32, 1.0] {
            let w = hi[0] - lo[0]; let (a, b) = ([c[0] + side * w * 0.10, lo[1] + 0.012], [c[0] + side * w * 0.36, hi[1] - 0.012]); let d = unit([b[0] - a[0], b[1] - a[1], 0.0]); let y = [-d[1], d[0]]; const SEG: usize = 5;
            let mut s = Sheet::default(); let rows: Vec<Vec<usize>> = [(-0.036, 0.007), (-0.023, 0.021), (0.023, 0.021), (0.036, 0.007)].iter().map(|&(o, up)| { let q: Vec<[f32; 2]> = (0..=SEG).map(|k| { let t = k as f32 / SEG as f32; [mix(a[0], b[0], t) + y[0] * o, mix(a[1], b[1], t) + y[1] * o] }).collect(); s.ring(&q, |q| lift(q, up, 0.03, mid_h)) }).collect();
            for (i, (t0, t1)) in [(0.5, 0.9), (1.0, 1.0), (0.9, 0.5)].into_iter().enumerate() { for k in 0..SEG { let (p, q) = (&rows[i], &rows[i + 1]); s.f.push(([p[k], p[k + 1], q[k + 1]], [t0, t0, t1], i == 1)); s.f.push(([p[k], q[k + 1], q[k]], [t0, t1, t1], i == 1)); } }
            lay(ts, s);
        }
    };
    if plate {
        // (a pickup's tailgate: one flat liner, as far in as the deepest of the gate, with a shallow tray in it; fitted to the gate's every fold it was a crumpled sheet)
        let in_ = net.iter().copied().filter(|&h| h < 90.0).fold(f32::MAX, f32::min) - 0.004; let mut s = Sheet::default();
        let r: Vec<Vec<usize>> = [(0.004, 99.0), (0.010, in_ - 0.010), (0.055, in_ - 0.010), (0.067, in_)].into_iter().map(|(by, h)| s.ring(&inset(&ring, by), |q| if h > 90.0 { lift(q, 0.003, 0.0, mid_h) } else { h })).collect();
        for (k, (a, b)) in [(0.5, 0.9), (1.0, 1.0), (0.85, 0.5)].into_iter().enumerate() { s.band(&r[k], &r[k + 1], a, b, false); }
        let q3 = inset(&ring, 0.067); let half = s.ring(&q3.iter().map(|q| [mix(q[0], c[0], 0.3), mix(q[1], c[1], 0.3)]).collect::<Vec<_>>(), |_| in_); s.band(&r[3], &half, 0.55, 0.95, false);
        s.p.push([c[0], c[1], in_]); let hub = s.p.len() - 1; for k in 0..half.len() { s.f.push(([half[k], half[(k + 1) % half.len()], hub], [0.95; 3], false)); }
        lay(ts, s); return ts.len() - from;
    }
    if window.is_empty() { press(ts, &ring, true); return ts.len() - from; }
    // with a window: a sheet under it, and a frame round it from the lid's edge to the glass's
    let foot = window.iter().map(|p| p[1]).fold(f32::MAX, f32::min); let low = ring.iter().map(|p| p[1]).fold(f32::MAX, f32::min); let split = foot - 0.045;
    let clip = |ring: &[[f32; 2]], y: f32, over: bool| -> Vec<[f32; 2]> { let n = ring.len(); let mut v = vec![]; let g = |p: [f32; 2]| if over { p[1] - y } else { y - p[1] }; for k in 0..n { let (p, q) = (ring[k], ring[(k + 1) % n]); if g(p) >= 0.0 { v.push(p); } if g(p) * g(q) < 0.0 { let t = g(p) / (g(p) - g(q)); v.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } } v };
    if split - low > 0.12 { let r = clip(&ring, split, false); if r.len() > 3 { press(ts, &r, false); } }
    let up = clip(&ring, if split - low > 0.12 { split } else { low - 1.0 }, true); if up.len() > 3 {
        let lines = |r: &[[f32; 2]]| -> Vec<([f32; 2], [f32; 2])> { (0..r.len()).map(|k| (r[k], r[(k + 1) % r.len()])).collect() }; let wc = mean(&lines(&window));
        let mut ang: Vec<f32> = up.iter().chain(window.iter()).map(|p| (p[1] - wc[1]).atan2(p[0] - wc[0])).collect(); ang.sort_by(f32::total_cmp); ang.dedup_by(|a, b| (*a - *b).abs() < 0.05);
        let to = |l: &[([f32; 2], [f32; 2])], a: f32| { let d = [a.cos(), a.sin()]; let mut r = 0.0f32; for (p, q) in l { let e = [q[0] - p[0], q[1] - p[1]]; let w = [p[0] - wc[0], p[1] - wc[1]]; let det = d[1] * e[0] - d[0] * e[1]; if det.abs() < 1e-9 { continue; } let t = (w[1] * e[0] - w[0] * e[1]) / det; let s = (d[0] * w[1] - d[1] * w[0]) / det; if t > 0.0 && (-1e-3..=1.001).contains(&s) { r = r.max(t); } } r };
        let (lo, li) = (lines(&up), lines(&window)); let mut s = Sheet::default(); let mut rings = vec![];
        for (k, (d, r)) in [(0.003, 0.0), (0.018, 0.01), (0.016, 0.008), (0.002, 0.012)].into_iter().enumerate() {
            let q: Vec<[f32; 2]> = ang.iter().map(|&a| { let (o, i) = (to(&lo, a), to(&li, a)); let i = i.min(o - 0.012); let r = match k { 0 => o - 0.004, 1 => mix(o, i, 0.2).max(o - 0.012), 2 => i + 0.004, _ => i - 0.002 }; [wc[0] + a.cos() * r, wc[1] + a.sin() * r] }).collect();
            // (the window's own edge: as far out as the skin round it, not as what is behind the glass)
            rings.push(s.ring(&q, |q| { let g = [q[0] - wc[0], q[1] - wc[1]]; let l = (g[0] * g[0] + g[1] * g[1]).sqrt(); let far = (0..8).map(|j| { let t = if k > 1 { 1.0 + j as f32 * 0.008 / l } else { 1.0 - j as f32 * 0.012 / l }; depth([wc[0] + g[0] * t, wc[1] + g[1] * t], r) }).find(|&h| h < 90.0).unwrap_or(mid_h); far - d }));
        }
        s.band(&rings[0], &rings[1], 0.55, 0.9, false); s.band(&rings[1], &rings[2], 1.0, 1.0, true); s.band(&rings[2], &rings[3], 0.9, 0.5, false); lay(ts, s);
    }
    ts.len() - from
}

/// the underside of the body that went with a door is given back to it
fn covers(ts: &mut [T]) -> usize {
    let mut n = 0;
    for panel in [1u8, 2] { for s in [-1.0f32, 1.0] {
        let is = |t: &T| t.turns == 0 && t.panel == panel && t.mid()[2] * s > 0.0;
        let mut low: Vec<(f32, f32)> = ts.iter().filter(|t| is(t) && t.skin() && unit(t.face())[2].abs() > 0.6).map(|t| { let f = t.face(); (t.c.iter().map(|c| c.p[1]).fold(f32::MAX, f32::min), dot(f, f).sqrt()) }).collect(); if low.len() < 4 { continue; }
        low.sort_by(|a, b| a.0.total_cmp(&b.0)); let all: f32 = low.iter().map(|x| x.1).sum(); let mut sum = 0.0; let foot = low.iter().find(|x| { sum += x.1; sum > 0.01 * all }).unwrap().0;
        for t in ts.iter_mut().filter(|t| t.turns == 0 && t.panel == panel && t.mid()[2] * s > 0.0) { if t.mid()[1] < foot - 0.02 && unit(t.face())[1].abs() > 0.6 { t.panel = 0; n += 1; } }
    } }
    n
}

/// A thin strip of trim that runs on past a door on its outside (a van's side moulding) is one piece the length of the body: it is parted at the door's own edges, as they are
/// designated, at the strip's height, and the door takes its stretch with it (it was left standing across the open doorway)
fn strips(ts: Vec<T>) -> (Vec<T>, usize) {
    // (a strip marked here a door's, there the body's, is still one strip: parted at the doors' edges, whatever its triangles were marked)
    let trim = |t: &T| t.turns == 0 && t.panel < 3 && matches!(t.part, 2 | 5 | 6);
    // (its pieces, by their shared corners)
    let mut of: HashMap<K, usize> = HashMap::new(); let mut up: Vec<usize> = vec![]; fn top(up: &mut [usize], mut a: usize) -> usize { while up[a] != a { up[a] = up[up[a]]; a = up[a]; } a }
    let id: Vec<usize> = ts.iter().map(|t| if !trim(t) { usize::MAX } else { let k = t.c.map(|c| *of.entry(key(c.p)).or_insert_with(|| { up.push(up.len()); up.len() - 1 })); let a = top(&mut up, k[0]); for q in &k[1..] { let b = top(&mut up, *q); up[b] = a; } a }).collect();
    let mut b: HashMap<usize, (V, V)> = HashMap::new(); let id: Vec<usize> = id.into_iter().map(|i| if i == usize::MAX { i } else { top(&mut up, i) }).collect();
    for (t, &i) in ts.iter().zip(&id) { if i == usize::MAX { continue; } let e = b.entry(i).or_insert(([f32::MAX; 3], [f32::MIN; 3])); for c in &t.c { for k in 0..3 { e.0[k] = e.0[k].min(c.p[k]); e.1[k] = e.1[k].max(c.p[k]); } } }
    // (where each door's edges are at a height)
    let doors: Vec<(u8, f32, Scene, V, V)> = [1u8, 2].iter().flat_map(|&p| [(p, -1.0f32), (p, 1.0)]).filter_map(|(p, s)| { let is = |t: &T| t.turns == 0 && t.panel == p && t.part != GLASS && t.mid()[2] * s > 0.0 && unit(t.face())[2].abs() > 0.5; let q: Vec<V> = ts.iter().filter(|t| is(t)).flat_map(|t| t.c.map(|c| c.p)).collect(); if q.len() < 12 { return None; }
        let (lo, hi) = q.iter().fold(([f32::MAX; 3], [f32::MIN; 3]), |b, p| ([0, 1, 2].map(|k| b.0[k].min(p[k])), [0, 1, 2].map(|k| b.1[k].max(p[k])))); Some((p, s, scene(&ts, is), lo, hi)) }).collect();
    let mut cut: HashMap<usize, Vec<(u8, f32, f32)>> = HashMap::new();
    for (&i, (lo, hi)) in &b { if hi[1] - lo[1] > 0.16 || hi[0] - lo[0] < 0.4 || lo[2] * hi[2] < 0.0 { continue; } let y = 0.5 * (lo[1] + hi[1]);
        for (p, s, sc, dl, dh) in &doors { if lo[2] * s < 0.0 || y < dl[1] || y > dh[1] { continue; } let on = |x: f32| sc.hit([x, y, s * 3.0], [1e-4, 1e-4, -s], 3.0, 0, false).map(|h| 3.0 - h.t); let n = ((dh[0] - dl[0]) / 0.004) as usize; let xs: Vec<f32> = (0..=n).map(|k| dl[0] + 0.004 * k as f32).filter(|&x| on(x).is_some()).collect();
            let (Some(&x0), Some(&x1)) = (xs.first(), xs.last()) else { continue }; let z = on(0.5 * (x0 + x1)).unwrap_or(0.0); let far = lo[2].abs().max(hi[2].abs());
            if far > z - 0.012 && far < z + 0.08 && hi[0].min(x1) - lo[0].max(x0) > 0.03 && (lo[0] < x0 - 0.02 || hi[0] > x1 + 0.02) { cut.entry(i).or_default().push((*p, x0, x1)); } } }
    let mut out = Vec::with_capacity(ts.len()); let mut n = 0;
    for (t, i) in ts.into_iter().zip(id) { let Some(c) = cut.get(&i) else { out.push(t); continue }; let mut now = vec![t];
        for &(_, a, b) in c { for x in [a, b] { let mut next = vec![]; for t in &now { part(t, 0, [x, -9.0], [x, 9.0], &mut next); } now = next; } }
        for mut t in now { let x = t.mid()[0]; if let Some(c) = c.iter().find(|c| x > c.1 && x < c.2) { t.panel = c.0; n += 1; } else { t.panel = 0; } out.push(t); } }
    (out, n)
}

/// A body's windows where its model has them wrong. `guard`: what stands that near outside a pane and along it goes (a police van's wire guards came without their picture of wire: white
/// sheets over every window). `greys`: flat faces of these greys at a window's height are its panes (an armoured car's came as plain dark sheets, some of them as its old cabin's)
fn windows(ts: &mut Vec<T>, guard: f32, greys: &[u8]) -> usize {
    let n = |t: &T| { let c = cross(sub(t.c[1].p, t.c[0].p), sub(t.c[2].p, t.c[0].p)); let l = dot(c, c).sqrt().max(1e-9); (mul(c, 1.0 / l), 0.5 * l) }; let mut k = 0;
    for t in ts.iter_mut().filter(|t| matches!(t.part, 0 | 10) && t.turns == 0) { let c = t.c[0].c; if c[0] == c[1] && c[1] == c[2] && greys.contains(&c[0]) && n(t).1 > 0.018 && t.mid()[1] > 1.4 { t.part = GLASS; for q in &mut t.c { q.c = [25, 31, 36, 255]; } k += 1; } }
    if guard > 0.0 { let glass = scene(ts, |t| t.part == GLASS); let was = ts.len(); 
        // (a guard goes whole, with the part of it that hangs down past its window: a guard is what shares its corners)
        let of = |t: &T| t.part == 0 && t.turns == 0 && t.c[0].c[0] > 200; let mut up: Vec<usize> = (0..ts.len()).collect(); let mut at: HashMap<K, usize> = HashMap::new();
        fn root(up: &mut [usize], mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }
        for (i, t) in ts.iter().enumerate().filter(|(_, t)| of(t)) { for c in &t.c { let o = *at.entry(key(c.p)).or_insert(i); let (a, b) = (root(&mut up, i), root(&mut up, o)); up[a] = b; } }
        let mut sum: HashMap<usize, (f32, f32, usize)> = HashMap::new();
        for i in 0..ts.len() { if !of(&ts[i]) { continue; } let (n, a) = n(&ts[i]); let on = [-1.0f32, 1.0].iter().any(|&s| glass.hit(ts[i].mid(), mul(n, s), guard, 0, false).is_some()); let r = root(&mut up, i); let e = sum.entry(r).or_default(); *e = (e.0 + a, e.1 + if on { a } else { 0.0 }, e.2 + 1); }
        let gone: Vec<bool> = (0..ts.len()).map(|i| of(&ts[i]) && { let e = sum[&root(&mut up, i)]; e.2 < 200 && e.1 > 0.12 * e.0 || { let (n, a) = n(&ts[i]); a > 0.002 && [-1.0f32, 1.0].iter().any(|&s| glass.hit(ts[i].mid(), mul(n, s), guard, 0, false).is_some()) } }).collect();
        let mut g = gone.iter(); ts.retain(|_| !*g.next().unwrap()); k += was - ts.len(); }
    k
}
/// a body's windows: of the triangles it asks for, those that share corners together
fn by_window(ts: &[T], of: impl Fn(&T) -> bool) -> Vec<Vec<T>> {
    let panes: Vec<T> = ts.iter().filter(|t| of(t)).copied().collect(); let mut up: Vec<usize> = (0..panes.len()).collect(); fn top(up: &mut [usize], mut a: usize) -> usize { while up[a] != a { up[a] = up[up[a]]; a = up[a]; } a }
    let mut at: HashMap<K, usize> = HashMap::new(); for (i, t) in panes.iter().enumerate() { for c in &t.c { let o = *at.entry(c.p.map(|x| (x * 500.0).round() as i32)).or_insert(i); let (a, b) = (top(&mut up, i), top(&mut up, o)); up[a] = b; } }
    let mut sets: std::collections::BTreeMap<usize, Vec<T>> = Default::default(); for (i, t) in panes.iter().enumerate() { let a = top(&mut up, i); sets.entry(a).or_default().push(*t); }
    sets.into_values().collect()
}
/// The windows in the order they are laid over what is behind them: each whole before the next, the back's first and the windscreen last. Packed as they came, one triangle of every pane
/// and then the other, a window seen through the windscreen was half under it and half over it: pale shards
fn glazed(ts: &mut Vec<T>) {
    let of = |t: &T| t.part == GLASS && t.turns == 0; let mut sets = by_window(ts, of); ts.retain(|t| !of(t));
    let ahead = |s: &Vec<T>| { let f = s.iter().fold([0.0; 3], |a, t| { let f = t.face(); let m = t.mid(); add(a, if f[2] * m[2] + 0.2 * f[0] * m[0] < 0.0 { mul(f, -1.0) } else { f }) }); (unit(f)[0] * 2.0).round() };
    sets.sort_by(|a, b| ahead(a).total_cmp(&ahead(b))); for s in sets { ts.extend(s); }
}
/// the line round some points
fn hull(mut p: Vec<[f32; 2]>) -> Vec<[f32; 2]> {
    p.sort_by(|a, b| a[0].total_cmp(&b[0]).then(a[1].total_cmp(&b[1]))); p.dedup(); let turn = |a: [f32; 2], b: [f32; 2], c: [f32; 2]| (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let run = |it: &mut dyn Iterator<Item = [f32; 2]>| { let mut o: Vec<[f32; 2]> = vec![]; for q in it { while o.len() > 1 && turn(o[o.len() - 2], o[o.len() - 1], q) < 1e-7 { o.pop(); } o.push(q); } o.pop(); o };
    let mut a = run(&mut p.iter().copied()); a.extend(run(&mut p.iter().rev().copied())); a
}
/// A body that was built shut, its windows laid on it as dark sheets (our own bus): what of its skin lies behind a pane, up to `deep` in from it, is cut out along the pane's edge, under
/// its frame, so that there is something to look into
fn opened(ts: &mut Vec<T>, deep: f32) -> usize {
    if deep <= 0.0 { return 0; } let of = |t: &T| (t.part == GLASS || t.part == 14) && t.turns == 0;
    let sets = by_window(ts, of);
    let was = ts.len();
    for set in &sets {
        // (a lit board over the windscreen, part 14, had the skin before it)
        let (glass, board) = (scene(set, |_| true), set[0].part == 14);
        // (which way is out: away from the middle line, or from the middle of its length)
        let f = set.iter().fold([0.0; 3], |s, t| { let f = t.face(); let m = t.mid(); let out = f[2] * m[2] + 0.2 * f[0] * m[0]; add(s, if out < 0.0 { mul(f, -1.0) } else { f }) }); let out = unit(f); if out[1].abs() > 0.7 { continue; }
        let view = if out[2].abs() > out[0].abs() { 0 } else { 2 }; let ring = hull(set.iter().flat_map(|t| t.c.map(|c| flat(view, c.p))).collect()); if ring.len() < 3 { continue; }
        let (lo, hi) = ring.iter().fold(([f32::MAX; 2], [f32::MIN; 2]), |s, q| ([s.0[0].min(q[0]), s.0[1].min(q[1])], [s.1[0].max(q[0]), s.1[1].max(q[1])]));
        for h in crate::mesh::convex(&ring) {
            let mut next = Vec::with_capacity(ts.len());
            for t in ts.iter() {
                // (the frames and posts between its windows are the same black as the boards behind them: those are narrow)
                let f = unit(t.face()); let q = t.c.map(|c| flat(view, c.p)); let off = (0..2).any(|k| q.iter().all(|p| p[k] <= lo[k]) || q.iter().all(|p| p[k] >= hi[k]));
                if off || !matches!(t.part, 0..=2 | 6 | 15 | 24 | 25) || t.turns != 0 || dot(f, out).abs() < 0.3 || t.part == 6 && (0..2).any(|k| { let (a, b) = q.iter().fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[k]), s.1.max(p[k]))); b - a < 0.15 }) { next.push(*t); continue; }
                let (mut rest, mut left) = (t.c.to_vec(), vec![]);
                for k in 0..h.len() { let (a, b) = (h[k], h[(k + 1) % h.len()]); let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-9);
                    let side: Vec<f32> = rest.iter().map(|c| { let q = flat(view, c.p); let x = ((q[1] - a[1]) * (b[0] - a[0]) - (q[0] - a[0]) * (b[1] - a[1])) / l; if x.abs() < 2e-4 { 0.0 } else { x } }).collect();
                    let half = |s: f32| { let n = rest.len(); let mut o: Vec<C> = vec![]; for i in 0..n { let j = (i + 1) % n; if side[i] * s >= 0.0 { o.push(rest[i]); } if side[i] * side[j] < 0.0 { let (u, w) = if key(rest[i].p) < key(rest[j].p) { (i, j) } else { (j, i) }; o.push(between(&rest[u], &rest[w], side[u] / (side[u] - side[w]))); } } o };
                    if side.iter().any(|&x| x < 0.0) { left.push(half(-1.0)); } rest = if side.iter().any(|&x| x > 0.0) { half(1.0) } else { vec![] }; if rest.len() < 3 { break; } }
                // (only what lies close behind it)
                let mid = |p: &[C]| mul(p.iter().fold([0.0; 3], |s, c| add(s, c.p)), 1.0 / p.len() as f32);
                if rest.len() < 3 || glass.hit(mid(&rest), out.map(|x| x + 1e-5), deep, 0, false).is_none() && !(board && glass.hit(mid(&rest), out.map(|x| 1e-5 - x), 0.04, 0, false).is_some()) { next.push(*t); continue; }
                for p in left { for k in 1..p.len().max(2) - 1 { let n = T { c: [p[0], p[k], p[k + 1]], ..*t }; let f = n.face(); if dot(f, f) > 1e-12 { next.push(n); } } }
            }
            *ts = next;
        }
    }
    arches(ts);
    // (one even, flat glass: the panes were painted with a sky of their own, triangle by triangle, and bent to catch the light)
    for t in ts.iter_mut().filter(|t| t.part == GLASS && t.turns == 0) { let f = t.face(); let m = t.mid(); let n = unit(if f[2] * m[2] + 0.2 * f[0] * m[0] < 0.0 { mul(f, -1.0) } else { f }); for q in &mut t.c { q.c = [25, 31, 36, 255]; q.n = n; } }
    was.abs_diff(ts.len())
}
/// how far in from its tyres a wheel's arch is closed: the front ones turn, and swing in as they do
pub fn swing(axle: f32) -> f32 { if axle > 0.0 { 0.30 } else { 0.05 } }
/// A body built shut has its wheel arches as one drum an axle, from side to side and right round: across the floor inside, and under the road outside. Each is made two, a side its own, closed
/// inside the tyre, and what lies below the skirt is left out
fn arches(ts: &mut Vec<T>) {
    let mut axles: Vec<[f32; 3]> = vec![];
    for t in ts.iter().filter(|t| t.part == 5 && t.turns != 0) { for c in &t.c { let (x, z) = (c.p[0], c.p[2].abs()); if let Some(a) = axles.iter_mut().find(|a| x > a[0] - 0.6 && x < a[1] + 0.6) { *a = [a[0].min(x), a[1].max(x), a[2].min(z)]; } else { axles.push([x, x, z]); } } }
    let wide = |t: &T| { let z = t.c.map(|c| c.p[2]); t.part == 6 && t.turns == 0 && z.iter().fold(f32::MIN, |a, &b| a.max(b)) > 1.0 && z.iter().fold(f32::MAX, |a, &b| a.min(b)) < -1.0 };
    for a in axles {
        let mine = |t: &T| wide(t) && t.c.iter().all(|c| c.p[0] > a[0] - 0.4 && c.p[0] < a[1] + 0.4 && c.p[1] < a[2] + 0.5);
        let reach = ts.iter().filter(|t| mine(t)).flat_map(|t| t.c).fold(0.0f32, |s, c| s.max(c.p[2].abs())); if reach == 0.0 { continue; }
        let drum: Vec<T> = ts.iter().filter(|t| mine(t)).copied().collect(); ts.retain(|t| !mine(t));
        let (inner, mid) = (a[2] - swing(a[0]) + 0.015, [0.5 * (a[0] + a[1]), 0.45]); let mut seen = std::collections::HashSet::new();
        // (it is drawn twice, one just inside the other: the outer is kept)
        for t in drum { if t.c.iter().any(|c| c.p[2].abs() < reach - 0.02) || t.c.iter().all(|c| c.p[1] < 0.33) { continue; }
            for s in [-1.0f32, 1.0] {
                let c = t.c.map(|c| C { p: [c.p[0], c.p[1], if c.p[2] * s > 0.0 { c.p[2] } else { inner * s }], ..c }); let n = T { c, ..t }; let f = n.face(); if dot(f, f) > 1e-12 { ts.push(n); }
                let e: Vec<C> = c.iter().filter(|c| c.p[2].abs() < inner + 1e-4).copied().collect(); if e.len() != 2 { continue; }
                let (p, q) = (key(e[0].p), key(e[1].p)); if !seen.insert(if p < q { (p, q) } else { (q, p) }) { continue; }
                let mut cap = [e[0], e[1], C { p: [mid[0], mid[1], inner * s], ..e[0] }]; for c in &mut cap { c.n = [0.0, 0.0, s]; } let mut n = T { c: cap, ..t }; let f = n.face(); if dot(f, f) < 1e-12 { continue; } if f[2] * s < 0.0 { n.c.swap(0, 1); } ts.push(n);
            }
        }
    }
}
/// their rows: 13, how near a guard stands; 14, two greys; 15, how far behind the glass a body that is shut has its skin
/// A window's rubber: one strip on the back of the glass all the way round its edge, ending on the very line the inside's trim starts at (kit.rs `reveals`), so nothing crosses
/// anything; and behind the trim, where the model leaves a crack between the glass and the body, a plain cover out from it (31 Dec 2026: along the bonnet's back and the tall
/// cabs' roofs the inside showed through, two to five centimetres of it). Only the stretches where something can be seen past the edge have a cover.
fn seals(ts: &mut Vec<T>) -> usize {
    const WIDE: f32 = 0.045; const FOOT: f32 = 0.24; const IN: f32 = 0.003; const BAND: f32 = 0.014;
    // (the roof: the height above which a quarter of a square metre faces up, whatever it is painted as; the lamps on it stand over that)
    let mut up: Vec<(f32, f32)> = ts.iter().filter(|t| t.turns == 0 && t.part != GLASS).filter_map(|t| { let f = t.face(); let l = dot(f, f).sqrt(); (f[1] > 0.7 * l && l > 1e-9).then(|| (t.mid()[1], 0.5 * f[1])) }).collect(); up.sort_by(|a, b| b.0.total_cmp(&a.0));
    let mut sum = 0.0; let tall = up.iter().find(|u| { sum += u.1; sum > 0.25 }).map_or(0.0, |u| u.0);
    let pos: Vec<V> = ts.iter().filter(|t| t.part == GLASS && t.turns == 0).flat_map(|t| t.c.map(|c| c.p)).collect(); let panes: Vec<([u32; 3], u8)> = ts.iter().filter(|t| t.part == GLASS && t.turns == 0).enumerate().map(|(i, t)| ([i as u32 * 3, i as u32 * 3 + 1, i as u32 * 3 + 2], t.panel)).collect();
    let rims = crate::fit::rims(&|v| pos[v as usize], &panes); let from = ts.len();
    // (against what stays: the old cabin goes when the designed one is put in, and a band that ended at its dash left the Cayenne open under the windscreen)
    let all = scene(ts, |t| t.turns == 0 && !(10..=12).contains(&t.part));
    // (is there a way out from a place: past everything whose outside is that way)
    let open = |o: V, d: V| { let (mut o, mut far) = (o, 0.7f32); for _ in 0..12 { let Some(h) = all.hit(o, d.map(|x| x + 1e-5), far, 0, false) else { return true }; let n = all.face[h.tri as usize].0; if dot(n, d) > 0.0 || ts[all.face[h.tri as usize].1[0] as usize].part == GLASS { return false; } o = mad(o, d, h.t + 2e-4); far -= h.t; } false };
    let livery = !ts.iter().any(|t| t.part == PAINT); // (its skin is part 0, which on a painted car is trim)
    let long = ts.iter().filter(|t| t.turns == 0).flat_map(|t| t.c).map(|c| c.p[0].abs()).fold(0.0, f32::max); let mut more: Vec<([V; 4], V, u8, u8)> = vec![]; let mut bands = vec![];
    // (a cover over the head of a door's window that has no frame is the roof's, behind its edge: with the door open it stood on top of the glass, a black stub. The insides are fitted with it as the door's: it is only marked here)
    let stays = |a: V, b: V, w: V, out: V, panel: u8| matches!(panel, 1 | 2) && w[1] >= 0.3 && { let mut o = mad(lerp(a, b, 0.6), out, 1e-3); let mut to = true; for _ in 0..6 { let Some(h) = all.hit(o, out.map(|x| x + 1e-5), 0.12, 0, false) else { break }; let t = &ts[all.face[h.tri as usize].1[0] as usize]; if t.panel == panel && t.part != GLASS { to = false; break; } o = mad(o, out, h.t + 2e-4); } to };
    // (one pane behind another, as the G63's windows are made: the rubber is the inner one's, once)
    let mids: Vec<(V, f32)> = rims.iter().map(|r| { let c = mul(r.at.iter().fold([0.0; 3], |s, &p| add(s, p)), 1.0 / r.at.len() as f32); (c, r.at.iter().map(|&p| { let q = sub(p, c); dot(q, q).sqrt() }).fold(0.0, f32::max)) }).collect();
    let behind: Vec<bool> = rims.iter().enumerate().map(|(i, r)| rims.iter().enumerate().any(|(j, o)| { let d = sub(mids[j].0, mids[i].0); let deep = -dot(d, r.out); i != j && o.panel == r.panel && dot(r.out, o.out) > 0.9 && dot(d, d) < 0.06 * 0.06 && (mids[j].1 / mids[i].1 - 1.0).abs() < 0.12 && (deep > 1e-4 || deep.abs() <= 1e-4 && j < i) })).collect();
    for (ri, r) in rims.iter().enumerate() {
        let n = r.at.len(); let c = mul(r.at.iter().fold([0.0; 3], |s, &p| add(s, p)), 1.0 / n as f32); if c[1] < 0.38 * tall || c[1] > 0.97 * tall { continue; }
        // (a lamp's glass is no window: small, and at an end)
        let size = r.at.iter().map(|&p| { let q = sub(p, c); dot(q, q).sqrt() }).fold(0.0, f32::max); if size < 0.2 || size < 0.42 && c[0].abs() > 0.62 * long { continue; }
        #[cfg(not(target_arch = "wasm32"))] if std::env::var("SEALS").is_ok() { println!("  rim {} at {:.2?} mid {c:.2?} out {:.2?} panel {} shut {} tall {tall:.2}", n, r.at.first(), r.out, r.panel, r.shut); }
        // (as it is looked at from the street too: level, and a little down on it)
        let level = |up: f32| add(unit([r.out[0], 0.0, r.out[2]]), [0.0, up, 0.0]);
        let ahead = r.out[0] > 0.3 && r.panel == 0; let away = |p: V| { let q = sub(p, c); unit(mad(q, r.out, -dot(q, r.out))) };
        let count = if r.shut { n } else { n - 1 };
        // (each stretch's way out: straight from it, not from the middle of the pane, or a long low window's ends would lean. A windscreen's foot goes on forward under the bonnet's
        // back edge, flatter than the glass: the cowl, which some models leave out; its head up behind the roof's edge)
        // (which side is out is the outline's own way round, where it closes. From the pane's middle it came out wrong along the sides of the notch over an inside mirror: the rubber
        // turned into the glass there and ended in two spikes, seen from the driver's own eyes, 1 Jan 2027)
        let round = if r.shut { (0..n).map(|i| dot(cross(sub(r.at[i], c), sub(r.at[(i + 1) % n], c)), r.out)).sum::<f32>() } else { 0.0 };
        let ways: Vec<(V, f32, bool)> = (0..count).map(|i| {
            let (a, b) = (r.at[i], r.at[(i + 1) % n]); let mut w = unit(cross(sub(b, a), r.out)); if if round != 0.0 { round < 0.0 } else { dot(w, away(mul(add(a, b), 0.5))) < 0.0 } { w = mul(w, -1.0); }
            let foot = ahead && w[1] < -0.2; if foot && r.out[1] > 0.45 { w = unit(add(w, unit([r.out[0], 0.0, r.out[2]]))); } (w, if foot { FOOT } else { WIDE }, foot || ahead && w[1] > 0.2) }).collect();
        // (two stretches meet in a corner cut across, with no wedge left open between them)
        let corner = |i: usize, j: Option<usize>| { let w = ways[i].0; match j { Some(j) if dot(w, ways[j].0) > 0.1 => { let m = add(w, ways[j].0); mul(m, 2.0 / dot(m, m)) } _ => w } };
        for i in 0..count {
            let (a, b) = (r.at[i], r.at[(i + 1) % n]); let along = sub(b, a); let l = dot(along, along).sqrt(); if l < 0.004 { continue; }
            let (w, wide, always) = ways[i]; let (wa, wb) = (corner(i, if i > 0 { Some(i - 1) } else { r.shut.then(|| count - 1) }), corner(i, if i + 1 < count { Some(i + 1) } else { r.shut.then_some(0) }));
            let k = ((l / 0.18).ceil() as usize).max(1); let at = |t: f32, o: f32| mad(mad(lerp(a, b, t), lerp(wa, wb, t), o), r.out, -IN - (0.3 * o.max(0.0)).min(0.005) - 0.1 * o.max(0.0));
            let edge = |i: usize| { let p = r.at[i % n]; let q = sub(c, p); let flat = unit(mad(q, r.out, -dot(q, r.out))); mad(mad(p, r.out, -0.004), flat, -0.004) };
            if !behind[ri] { bands.push(([mad(mad(a, wa, -BAND), r.out, -0.002), mad(mad(b, wb, -BAND), r.out, -0.002), edge(i + 1), edge(i)], mul(r.out, -1.0), r.panel)); }
            // (never out through the skin: a flat-faced cab stands back under its windscreen. At a windscreen's foot that is paint: the Cayenne has a strip of black trim there and
            // then nothing for a hand's breadth, and the band ended at the strip. Past trim only where there is nothing under the way on: at the corners the wing is, and it stood out over it)
            let foot = wide == FOOT; let under = |p: V| all.hit(add(p, [1e-5, 0.002, 1e-5]), [1e-5, -1.0, 1e-5], 0.16, 0, false).is_some_and(|h| all.face[h.tri as usize].0[1] > 0.3);
            let skin = |t: u32, p: V, e: V| !foot || { let k = ts[all.face[t as usize].1[0] as usize].part; (k != 0 || livery) && k != 6 || [0.12, 0.4, 0.7, 1.0].iter().any(|&u| under(lerp(p, e, u))) };
            // (and never lying on the paint: where the skin dips over the band its front edge stood out of it, a dark slot along the Escalade's bonnet)
            let over = |p: V| all.hit(p, [1e-5, -1.0, 1e-5], 0.05, 0, false).is_some_and(|h| { let f = &all.face[h.tri as usize]; f.0[1] > 0.5 && (ts[f.1[0] as usize].part == PAINT || livery) }) && all.hit(p, [1e-5, 1.0, 1e-5], 0.25, 0, false).is_none();
            let back = |a: V, b: V| { let mut u = 1.0f32; while u > 0.1 && over(lerp(a, b, u)) { u -= 0.05; } lerp(a, b, u) };
            let far = |t: f32| { let (o, e) = (at(t, 0.0), at(t, wide)); let d = sub(e, o); let l = dot(d, d).sqrt(); let d = mul(d, 1.0 / l); let (mut p, mut z) = (o, 0.0);
                for _ in 0..12 { let Some(h) = all.hit(p, d.map(|x| x + 1e-5), l - z, 0, false) else { break }; z += h.t; if dot(all.face[h.tri as usize].0, d) > 0.0 && skin(h.tri, mad(p, d, h.t), e) { return mad(o, d, (z - 0.004).max(0.0)); } p = mad(p, d, h.t + 2e-4); z += 2e-4; if z >= l { break; } } e };
            for q in 0..k { let (s, e) = (q as f32 / k as f32, (q + 1) as f32 / k as f32); let mut seen = 0;
                if !always { for x in [0.15, 0.5, 0.85] { for y in [0.12, 0.4, 0.75] { let o = at(s + (e - s) * x, y * wide); for d in [level(0.08), level(0.33), r.out, add(r.out, mul(w, 0.6)), add(r.out, mul(w, -0.6)), add(r.out, mul(unit(along), 0.6)), add(r.out, mul(unit(along), -0.6))] { seen += open(o, unit(d)) as usize; } } } }
                // (a stretch that lies on the paint from its near edge on hides no crack)
                if (always || seen > 1) && !(over(lerp(at(s, 0.0), far(s), 0.3)) && over(lerp(at(e, 0.0), far(e), 0.3))) {
                    let p = [at(s, 0.0), at(e, 0.0), back(at(e, 0.0), far(e)), back(at(s, 0.0), far(s))];
                    // (one piece with the last where the two are one flat band)
                    if let Some((l, _, _, _)) = more.last_mut().filter(|(l, _, _, _)| q > 0 && l[1] == p[0] && { let far = lerp(l[3], p[2], { let (x, y) = (sub(p[1], l[0]), sub(p[0], l[0])); dot(y, x) / dot(x, x) }); let d = sub(far, l[2]); dot(d, d) < 9e-6 }) { l[1] = p[1]; l[2] = p[2]; } else { more.push((p, r.out, r.panel, if stays(lerp(p[0], p[1], 0.5), lerp(p[3], p[2], 0.5), w, r.out, r.panel) { STAYS } else { 17 })); } } }
        }
    }
    for (p, n, panel, blue) in more { quad(ts, p, n, PLASTIC, [[16, 16, blue, SEAL]; 4], panel, 0); }
    for (p, n, panel) in bands { strip(ts, p, n, panel, SEAL); }
    ts.len() - from
}
pub fn windows_of(k: &[f32]) -> (f32, Vec<u8>, f32, (u8, f32)) { let g = |n: f32| k.chunks_exact(3).find(|k| k[0] == n); (g(13.0).map_or(0.0, |k| k[1]), g(14.0).map_or(vec![], |k| vec![k[1] as u8, k[2] as u8]), g(15.0).map_or(0.0, |k| k[1]), g(16.0).map_or((255, 0.0), |k| (k[1] as u8, k[2]))) }

/// rows 17 and 18: where the driver's eyes are
pub fn eye_of(k: &[f32]) -> Option<V> { let g = |n: f32| k.chunks_exact(3).find(|k| k[0] == n); let (a, b) = (g(17.0)?, g(18.0)?); Some([a[1], a[2], b[1]]) }

/// What its maker left in the colour a part is picked by, a loud cyan no vehicle is made in: the strips in the BMW 4's and the DB11's noses, and the undersides of their mirrors. Low down it
/// is the black trim a nose has there; higher, on a body that has paint, it is paint. A mirror's own glass is found after this, by what looks back (`glasses`), and is not touched here
fn undyed(ts: &mut [T]) -> usize {
    let painted = ts.iter().any(|t| t.part == PAINT); let mut n = 0;
    for t in ts.iter_mut() {
        // (the window frames and strips of the same two, a pale steel blue marked as plastic: bright trim, which is metal)
        if t.turns == 0 && t.part == 0 { let c = t.c[0].c; if c[0] >= 120 && c[2] as i32 - c[0] as i32 >= 14 && (c[2] as i32 - c[0] as i32) < 70 && c[1] >= c[0] && c[1] as i32 <= c[2] as i32 + 2 { t.part = 2; for c in &mut t.c { let g = ((c.c[0] as u32 + c.c[1] as u32 + c.c[2] as u32) / 3) as u8; c.c = [g, g, g, c.c[3]]; } n += 1; continue; } }
        let c = t.c[0].c; if t.turns > 0 || t.part != 0 || c[1] < 200 || c[2] < 200 || c[0] as i32 > c[1] as i32 - 60 { continue; } let f = t.face(); let back = f[0] < -0.7 * dot(f, f).sqrt();
        if t.mir && back { continue; }
        if painted && t.mid()[1] > 0.55 { t.part = PAINT; for c in &mut t.c { c.c = [255, 255, 255, c.c[3].max(150)]; } } else { t.part = PLASTIC; for c in &mut t.c { c.c = [26, 26, 28, c.c[3]]; } }
        n += 1;
    }
    n
}

/// Which of an outside mirror is its glass: of what looks back on it, the most there is of one colour that is not black, or a pane. In the models it is half marked as a mirror and half
/// as paint (a flat teal plate to the driver), its black frame as a mirror too, and the BMW 4's as a window, which one sees into the empty housing through
fn glasses(ts: &mut [T]) {
    for s in [-1.0f32, 1.0] {
        let (mut lo, mut hi) = ([9.0f32; 3], [-9.0f32; 3]);
        for t in ts.iter().filter(|t| t.mir && t.mid()[2] * s > 0.0) { for c in &t.c { for a in 0..3 { lo[a] = lo[a].min(c.p[a]); hi[a] = hi[a].max(c.p[a]); } } }
        if lo[0] > hi[0] { continue; }
        // (what lies wholly in it is its own, marked or not)
        for t in ts.iter_mut().filter(|t| t.turns == 0 && t.panel == 1 && !t.mir) { if t.c.iter().all(|c| (0..3).all(|a| c.p[a] > lo[a] - 0.012 && c.p[a] < hi[a] + 0.012)) && t.c.iter().any(|c| c.p[2].abs() > lo[2].abs().max(hi[2].abs()) - if t.c[0].c[0] != t.c[0].c[1] { 0.20 } else { 0.16 }) { t.mir = true; } /* (a tint of its own is its glass: the Escalade's last corner) */ }
        let back = |t: &T| t.mir && t.mid()[2] * s > 0.0 && matches!(t.part, 0 | GLASS | 9) && { let f = t.face(); f[0] < -0.7 * dot(f, f).sqrt() };
        let kind = |t: &T| if t.part == GLASS { [255, 0, 0] } else { let c = t.c[0].c; [c[0] >> 5, c[1] >> 5, c[2] >> 5] };
        let mut sums: Vec<([u8; 3], f32)> = vec![];
        for t in ts.iter().filter(|t| back(t) && (t.part == GLASS || t.c[0].c[..3].iter().any(|&c| c > 56))) { let f = t.face(); let a = dot(f, f).sqrt(); let k = kind(t); match sums.iter_mut().find(|x| x.0 == k) { Some(x) => x.1 += a, None => sums.push((k, a)) } }
        let Some(glass) = sums.into_iter().max_by(|a, b| a.1.total_cmp(&b.1)).map(|x| x.0) else { continue };
        // (one or two of its colour turned further still are its corner: a pale splinter in the Escalade's. More than that, and it is the housing's colour too)
        let far = ts.iter().filter(|t| t.mir && t.mid()[2] * s > 0.0 && matches!(t.part, 0 | 9) && kind(t) == glass && { let f = t.face(); f[0] >= -0.2 * dot(f, f).sqrt() }).count();
        for t in ts.iter_mut().filter(|t| t.mir && t.mid()[2] * s > 0.0) {
            // (a corner of it may be turned further than the rest: its colour is nowhere else on the housing)
            let to = if glass == [255, 0, 0] { -0.7 } else if far <= 2 { 1.1 } else { -0.2 }; let f = t.face();
            if matches!(t.part, 0 | GLASS | 9) && kind(t) == glass && f[0] < to * dot(f, f).sqrt() { t.part = 9; } else if t.part == 9 { let c = t.c[0].c; t.part = if c[..3].iter().all(|&c| c > 250) { PAINT } else if c[..3].iter().all(|&c| c < 56) { PLASTIC } else { 0 }; }
        }
    }
}

/// The outside mirrors' glass turned to the driver, as theirs is who drives it: at its middle it shows the road straight behind and a strip of the vehicle's own side, and it is a
/// little domed (`DOME` m), so that its edges show more. As the models had it, it looked straight back from where it stood, and showed the driver sky or asphalt alone
fn aimed(ts: &mut [T], eye: V) -> usize {
    const DOME: f32 = 1.3; const GLASS9: u8 = 9; let mut n = 0;
    for s in [-1.0f32, 1.0] {
        let (mut sum, mut all) = ([0.0; 3], 0.0);
        for t in ts.iter().filter(|t| t.mir && t.part == GLASS9 && t.mid()[2] * s > 0.0) { let f = t.face(); let a = dot(f, f).sqrt(); sum = mad(sum, t.mid(), a); all += a; }
        if all < 1e-5 { continue; }
        let c = mul(sum, 1.0 / all); let to = unit([eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]]); let back = unit([-1.0, -0.035, s * 0.04]); let mid = unit(add(to, back));
        for t in ts.iter_mut().filter(|t| t.mir && t.part == GLASS9 && t.mid()[2] * s > 0.0) { n += 1; for q in &mut t.c { let d = [q.p[0] - c[0], q.p[1] - c[1], q.p[2] - c[2]]; let d = mad(d, mid, -dot(d, mid)); q.n = unit(mad(mid, d, 1.0 / DOME)); } }
    }
    n
}

pub fn mend(v: &[u8], idx: &[u32], lids: &[Lid], badge: Option<Badge>, mid: f32, panes: (f32, Vec<u8>, f32, (u8, f32)), eye: Option<V>) -> Mended {
    let mut ts = unpack(v, idx); let k = windows(&mut ts, panes.0, &panes.1) + opened(&mut ts, panes.2); let mut m = Mended::default(); m.tally.push(("windows", k)); let two = lids.iter().any(|l| l.panel == 4 && l.two);
    let mut signs = take_tags(&mut ts);
    // (a front that is not built round the vehicle's middle line has its plate on its own)
    for t in signs.iter_mut().filter(|t| t.c[0] > 0.0) { t.c[2] += mid; }
    // (a piece of the old cab's back wall marked as the door beside it, by one corner: its seal was a rod across the tow truck's cab. No door is that deep)
    for t in ts.iter_mut().filter(|t| t.turns == 0 && matches!(t.panel, 1 | 2) && t.c.iter().map(|c| c.p[2].abs()).fold(f32::MIN, f32::max) - t.c.iter().map(|c| c.p[2].abs()).fold(f32::MAX, f32::min) > 0.42) { t.panel = 0; }
    let n = strays(&mut ts); m.tally.push(("strays", n));
    if let Some(e) = eye { let n = scraps(&mut ts, e); m.tally.push(("scraps", n)); }
    let n = repaint(&mut ts); m.tally.push(("painted", n)); let n = undyed(&mut ts); m.tally.push(("cyan", n));
    let n = bulkhead(&mut ts); m.tally.push(("bulkhead", n));
    let n = hem(&mut ts); m.tally.push(("bonnet's hem", n));
    let n = sheets(&mut ts); m.tally.push(("sheets in one grey", n));
    let n = lenses(&mut ts); m.tally.push(("lenses whole", n));
    for t in ts.iter_mut().filter(|t| t.turns == 0 && t.skin() && t.panel == panes.3.0 && t.c.iter().map(|c| c.p[1]).fold(f32::MAX, f32::min) > panes.3.1) { t.part = PLASTIC; for c in &mut t.c { c.c = [24, 24, 24, c.c[3]]; } }
    // (what opens in two halves is parted down the car's middle, or a triangle over it is torn between them)
    let mut out = Vec::with_capacity(ts.len()); for t in &ts { if t.turns == 0 && (t.panel == 5 || t.panel == 6 || t.panel == 4 && two) { part(t, 2, [0.0, -1.0], [0.0, 9.0], &mut out); } else { out.push(*t); } } m.tally.push(("halved", out.len() - ts.len())); ts = out;
    let (h, n) = strips(ts); ts = h; m.tally.push(("strips", n));
    let (h, n) = heal(ts); ts = h; m.tally.push(("cracks closed", n));
    let n = covers(&mut ts); m.tally.push(("given back", n));
    let (ss, n) = open_up(&mut ts, two); m.tally.push(("shut lines", n));
    let n = plates(&mut ts); m.tally.push(("doors shut", n));
    let n = tags(&mut ts, signs, two); m.tally.push(("number plates", n));
    let n = seals(&mut ts); m.tally.push(("seals", n));
    // (only its colour changes, so it comes after all that goes by the skin beside a gap: before them the Range Rover had a slit up its middle post and a wedge under its rear window, open)
    let n = frames(&mut ts); m.tally.push(("window frames", n));
    let n = crate::fair::fair(&mut ts); m.tally.push(("corners evened", n));
    if let Some(b) = badge { let n = hang(&mut ts, &b); m.tally.push(("badge", n)); }
    // (what is hung apart in halves: each corner on its own side of the middle, by which the shader tells them, and no further from it than nothing at all: a corner on the
    // middle itself went with the other half, and a van's open back doors had a sheet drawn out between them)
    for t in ts.iter_mut().filter(|t| t.turns == 0 && (t.panel >= 5 || t.panel == 4 && two)) { let s = t.mid()[2].signum(); for c in &mut t.c { if c.p[2] * s < 1e-6 { c.p[2] = s * 1e-6; } } }
    for l in lids.iter().filter(|l| l.back) { let who: &[u8] = if l.panel == 3 { &[6] } else if two { &[8, 9] } else { &[8] }; for &w in who { let window = ts.iter().any(|t| t.panel == l.panel && t.part == GLASS); let n = back(&mut ts, &ss, w, l.panel, two, l.plate, if l.panel == 3 { 2 } else if window { 0 } else { 1 }); m.tally.push(("back", n)); } }
    glazed(&mut ts); glasses(&mut ts); if let Some(e) = eye { let n = aimed(&mut ts, e); m.tally.push(("mirrors", n)); } m.ts = ts; m
}

/// The body's own wall between the engine and the feet is in the car's paint on some, and stands in the front of an open doorway as a pale plate (the G63's): what faces back into
/// the cabin ahead of the doors, with skin beside it, is black; and the lip the windscreen stands on, a finger high (the Range Rover's was a row of white dashes), and what trim lies along
/// its glass's foot (the BMW 4's pale gasket came through our strip there as a broken white line from the driver's seat, the Urus's black one with the sky in it)
fn bulkhead(ts: &mut [T]) -> usize {
    let front = ts.iter().filter(|t| t.turns == 0 && t.panel == 1).flat_map(|t| t.c.map(|c| c.p[0])).fold(f32::MIN, f32::max); if front == f32::MIN { return 0; }
    let all = scene(ts, |t| t.turns == 0 && t.part == PAINT); let mut n = 0;
    for t in ts.iter_mut().filter(|t| t.turns == 0 && t.part == PAINT && t.panel == 0) { let c = t.mid(); if c[0] < front - 0.12 || c[0] > front + 0.45 || unit(t.face())[0] > -0.7 { continue; }
        let low = t.c.iter().map(|c| c.p[1]).fold(f32::MIN, f32::max) - t.c.iter().map(|c| c.p[1]).fold(f32::MAX, f32::min) < 0.015;
        if !low && all.hit([c[0] + 0.004, c[1], c[2]], [1e-4, 1e-4, c[2].signum()], 0.35, 0, false).is_none() || all.hit([c[0] - 0.004, c[1], c[2]], [-1.0, 1e-4, 1e-4], 0.10, 0, false).is_some() { continue; }
        t.part = PLASTIC; for c in &mut t.c { c.c = [10, 10, 10, c.c[3]]; } n += 1; }
    let glass: Vec<[V; 3]> = ts.iter().filter(|t| t.turns == 0 && t.part == GLASS && t.panel == 0 && t.c.iter().all(|c| c.p[0] > front - 0.6) && unit(t.face())[2].abs() < 0.6).map(|t| t.c.map(|c| c.p)).collect();
    if glass.is_empty() || !ts.iter().any(|t| t.part == PAINT) { return n; }
    let low = glass.iter().flatten().map(|p| p[1]).fold(f32::MAX, f32::min);
    // (and what of the car's paint runs on under the glass: the Mini's stood in the dash's two corners as pale scraps)
    let panes = scene(ts, |t| t.turns == 0 && t.part == GLASS && t.panel == 0);
    for t in ts.iter_mut().filter(|t| t.turns == 0 && t.part == PAINT && t.panel == 0) {
        let c = t.mid(); if c[0] < front - 0.6 || unit(t.face())[1].abs() < 0.5 { continue; }
        if ![c, t.c[0].p, t.c[1].p, t.c[2].p].iter().all(|p| { let q = [0, 1, 2].map(|k| c[k] + (p[k] - c[k]) * 0.35); panes.hit([q[0], q[1] + 0.002, q[2]], [1e-4, 1.0, 1e-4], 0.35, 0, true).is_some() }) { continue; }
        t.part = PLASTIC; for c in &mut t.c { c.c = [10, 10, 10, c.c[3]]; } n += 1; }
    let by = |p: V| glass.iter().any(|g| (0..3).any(|k| { let (a, d) = (g[k], sub(g[(k + 1) % 3], g[k])); let u = (dot(sub(p, a), d) / dot(d, d).max(1e-9)).clamp(0.0, 1.0); let q = sub(p, mad(a, d, u)); dot(q, q) < 0.03 * 0.03 }));
    for t in ts.iter_mut().filter(|t| t.turns == 0 && t.part == 0 && t.panel == 0) {
        if t.c.iter().any(|c| c.p[1] < low - 0.05 || c.p[1] > low + 0.09) || !by(t.mid()) { continue; }
        t.part = PLASTIC; for c in &mut t.c { c.c = [10, 10, 10, c.c[3]]; } n += 1; }
    n
}

/// A scrap that was marked as a door's and hangs nowhere on it (a belt's bracket, a corner of the old seat: 5 to 17 cm in from the door) goes back to the body: opened with the door it
/// was a splinter in the air, with a rubber of its own (the Golf's under its door, the G63's over it). What stands outside the door is its mirror, its handle;
/// the old cabin is nothing to hang on, it goes
fn strays(ts: &mut [T]) -> usize {
    let mut n = 0;
    for panel in [1u8, 2] { for s in [-1.0f32, 1.0] {
        let own: Vec<usize> = (0..ts.len()).filter(|&i| ts[i].turns == 0 && ts[i].panel == panel && !(10..=12).contains(&ts[i].part) && ts[i].mid()[2] * s > 0.0).collect(); let mut up: Vec<usize> = (0..own.len()).collect(); let mut at: HashMap<K, usize> = HashMap::new();
        fn root(up: &mut [usize], mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }
        for (k, &i) in own.iter().enumerate() { for c in &ts[i].c { let o = *at.entry(key(c.p)).or_insert(k); let (a, b) = (root(&mut up, k), root(&mut up, o)); up[a] = b; } }
        let mut sets: HashMap<usize, Vec<usize>> = HashMap::new(); for (k, &i) in own.iter().enumerate() { sets.entry(root(&mut up, k)).or_default().push(i); }
        let size = |v: &[usize]| { let (lo, hi) = v.iter().flat_map(|&i| ts[i].c).fold(([f32::MAX; 3], [f32::MIN; 3]), |b, c| ([0, 1, 2].map(|k| b.0[k].min(c.p[k])), [0, 1, 2].map(|k| b.1[k].max(c.p[k])))); (0..3).map(|k| hi[k] - lo[k]).fold(0.0, f32::max) };
        let (small, big): (Vec<_>, Vec<_>) = sets.into_values().partition(|v| v.len() <= 40 && size(v) < 0.6); if big.is_empty() { continue; }
        let rest: Vec<V> = big.iter().flatten().flat_map(|&i| ts[i].c.map(|c| c.p)).collect(); let out = rest.iter().map(|p| p[2].abs()).fold(0.0, f32::max);
        let door: Vec<T> = big.iter().flatten().map(|&i| ts[i]).collect(); let door = scene(&door, |_| true);
        for v in small { if v.iter().any(|&i| ts[i].mid()[2].abs() > out - 0.05) { continue; }
            let on = v.iter().any(|&i| { let c = ts[i].mid(); ts[i].c.iter().any(|c| rest.iter().any(|q| { let d = sub(*q, c.p); dot(d, d) < 0.045 * 0.045 })) || [-1.0f32, 1.0].iter().any(|&z| door.hit(c, [1e-4, 1e-4, z], 0.045, 0, false).is_some()) });
            if !on { n += v.len(); for i in v { ts[i].panel = 0; } } }
    } }
    n
}

/// What hangs in the cabin and is neither the old cabin's by its mark nor the skin's: a blind's clips, an old mirror's arms (black scraps through the DB11's left post, two prongs round the
/// G63's mirror, a red disc with two spikes over the Mini's, from the driver's own eyes, 1 Jan 2027). Small pieces of trim up by the glass, seen from a front seat with no glass or paint between, and shut in by glass or paint on every
/// side: what closes a hole in the skin (the plate behind a mirror) is open to the outside and stays
fn scraps(ts: &mut Vec<T>, eye: V) -> usize {
    const BIG: f32 = 0.35;
    let is = |t: &T| t.turns == 0 && !t.mir && (matches!(t.part, 0 | 2 | 5 | 6) && t.panel < 3 || t.part == PAINT && t.panel == 0); let own: Vec<usize> = (0..ts.len()).filter(|&i| is(&ts[i])).collect();
    let mut up: Vec<usize> = (0..own.len()).collect(); let mut at: HashMap<K, usize> = HashMap::new(); fn root(up: &mut [usize], mut i: usize) -> usize { while up[i] != i { up[i] = up[up[i]]; i = up[i]; } i }
    for (k, &i) in own.iter().enumerate() { for c in &ts[i].c { let o = *at.entry(key(c.p)).or_insert(k); let (a, b) = (root(&mut up, k), root(&mut up, o)); up[a] = b; } }
    let mut sets: std::collections::BTreeMap<usize, Vec<usize>> = Default::default(); for (k, &i) in own.iter().enumerate() { sets.entry(root(&mut up, k)).or_default().push(i); }
    let wall = scene(ts, |t| t.turns == 0 && !t.mir && matches!(t.part, GLASS | PAINT)); let eyes = [eye, [eye[0], eye[1], -eye[2]]]; let mut gone = vec![false; ts.len()];
    for v in sets.values() {
        let (lo, hi) = v.iter().flat_map(|&i| ts[i].c).fold(([f32::MAX; 3], [f32::MIN; 3]), |b, c| ([0, 1, 2].map(|k| b.0[k].min(c.p[k])), [0, 1, 2].map(|k| b.1[k].max(c.p[k]))));
        if (0..3).any(|k| hi[k] - lo[k] > BIG) || lo[1] < eye[1] - 0.12 || hi[0] < eye[0] - 0.1 { continue; }
        let clear = |p: V| eyes.iter().any(|&e| { let d = sub(p, e); let l = dot(d, d).sqrt(); wall.hit(e, mul(d, 1.0 / l).map(|x| x + 1e-5), l - 0.004, 0, false).is_none() });
        let shut = |p: V| [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, p[2].signum()], [0.7, 0.7, 0.0]].iter().all(|d: &V| wall.hit(mad(p, *d, 0.003), d.map(|x| x + 1e-4), 0.9, 0, false).is_some());
        let n = v.iter().filter(|&&i| { let p = ts[i].mid(); clear(p) && shut(p) }).count(); if n * 10 < v.len() * 8 { continue; }
        for &i in v { gone[i] = true; }
    }
    // (and what stays there of the car's paint is black: a shelf of it stood in each corner of the Mini's dash)
    let mut n = 0;
    for (i, t) in ts.iter_mut().enumerate() { if gone[i] || t.turns != 0 || t.part != PAINT || t.panel != 0 { continue; } let p = t.mid();
        if p[0] < eye[0] - 0.1 || p[1] < eye[1] - 0.45 || !eyes.iter().any(|&e| { let d = sub(p, e); let l = dot(d, d).sqrt(); dot(t.face(), d) < 0.0 && wall.hit(e, mul(d, 1.0 / l).map(|x| x + 1e-5), l - 0.004, 0, false).is_none() }) { continue; }
        if wall.hit([p[0] + 0.003, p[1] + 0.003, p[2]], [0.7, 0.7, 1e-4], 0.9, 0, false).is_none() { continue; }
        t.part = PLASTIC; for c in &mut t.c { c.c = [10, 10, 10, c.c[3]]; } n += 1; }
    let was = ts.len(); let mut g = gone.iter(); ts.retain(|_| !*g.next().unwrap()); was - ts.len() + n
}

/// The edges of a door's window frame, square to its glass, are in the car's paint on some: blue slivers beside the pillars from every seat (Range Rover, G63, Mini). They are black, as the
/// rubber there is, and marked as it: fit.rs `shell` keeps or drops trim a piece at a time, and as plain trim they took the Range Rover's whole middle post out with them
fn frames(ts: &mut [T]) -> usize {
    if !ts.iter().any(|t| t.part == PAINT) { return 0; }
    let foot = |p: u8, s: f32| ts.iter().filter(|t| t.turns == 0 && t.part == GLASS && t.panel == p).flat_map(|t| t.c.map(|c| c.p)).filter(|c| c[2] * s > 0.0).map(|c| c[1]).fold(f32::MAX, f32::min);
    let feet = [foot(1, 1.0), foot(1, -1.0), foot(2, 1.0), foot(2, -1.0)]; let mut n = 0;
    for t in ts.iter_mut().filter(|t| t.turns == 0 && matches!(t.panel, 1 | 2) && matches!(t.part, 0 | PAINT) && t.c.iter().any(|c| c.c[3] > WALL)) {
        let c = t.mid(); let low = feet[(t.panel as usize - 1) * 2 + (c[2] < 0.0) as usize]; let z = t.c.map(|c| c.p[2].abs());
        if c[1] < low + 0.01 || unit(t.face())[2].abs() > 0.12 || z.iter().fold(f32::MIN, |a, &b| a.max(b)) - z.iter().fold(f32::MAX, |a, &b| a.min(b)) < 0.02 || t.c.iter().all(|c| c.c[..3].iter().all(|&k| k < 70)) { continue; }
        t.part = PLASTIC; for c in &mut t.c { c.c = [12, 12, 12, HOLD]; } n += 1; }
    n
}

/// A bonnet's back edge that runs on under the panel at the windscreen's foot, and out of it into the cabin (the older G-class's, by 37 mm: a bright strip over its dash): brought up to
/// that panel, where nobody sees it from outside
fn hem(ts: &mut [T]) -> usize {
    let scuttle = scene(ts, |t| t.turns == 0 && t.panel == 0 && t.part != GLASS && { let n = unit(t.face()); n[0] > 0.7 && n[1] > 0.2 }); let mut n = 0;
    for t in ts.iter_mut().filter(|t| t.turns == 0 && t.panel == 3) { for c in &mut t.c { if let Some(h) = scuttle.hit([c.p[0] + 1e-4, c.p[1], c.p[2]], [1.0, 1e-4, 1e-4], 0.06, 0, false) { c.p[0] += h.t + 0.003; n += 1; } } }
    n
}

/// A flat or gently bent sheet in a few big triangles, each a grey of its own picked off the source's picture, shows them as a star of wedges (a pickup's bed, the fire engine's roof):
/// one colour over all of such a sheet, where they are near enough to be meant for one. A sheet is what lies in one plane, and what goes on from it over an edge that hardly bends
fn sheets(ts: &mut [T]) -> usize {
    const BIG: f32 = 0.10;
    let size = |t: &T| { let f = t.face(); 0.5 * dot(f, f).sqrt() }; type P = (u8, u8, [i32; 4]);
    let is = |t: &T| t.turns == 0 && matches!(t.part, 0 | PLASTIC); // (how far one colour is from another, 1 the most that still counts as the same: a tenth of white's steps on what is dark, a fifth of its own on what is pale)
    let far = |a: [u8; 4], b: [u8; 4]| (0..3).map(|q| { let (x, y) = (a[q] as f32, b[q] as f32); (x - y).abs() / (x.max(y) * 0.2).max(24.0) }).fold(0.0f32, f32::max);
    let plane = |t: &T| -> P { let n = unit(t.face()); (t.panel, t.part, [(n[0] * 20.0).round() as i32, (n[1] * 20.0).round() as i32, (n[2] * 20.0).round() as i32, (dot(n, t.mid()) * 50.0).round() as i32]) };
    let mut to: Vec<u32> = (0..ts.len() as u32).collect(); fn root(to: &mut [u32], mut i: u32) -> u32 { while to[i as usize] != i { to[i as usize] = to[to[i as usize] as usize]; i = to[i as usize]; } i }
    let mut on: HashMap<P, u32> = HashMap::new(); let mut edges: HashMap<(K, K), u32> = HashMap::new();
    for i in 0..ts.len() { if !is(&ts[i]) { continue; } let (t, f) = (ts[i], unit(ts[i].face())); let mut by = vec![*on.entry(plane(&t)).or_insert(i as u32)];
        for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); let o = *edges.entry((a.min(b), a.max(b))).or_insert(i as u32); let u = &ts[o as usize]; if u.part == t.part && u.panel == t.panel && dot(unit(u.face()), f) > 0.985 { by.push(o); } }
        for o in by { if far(ts[o as usize].c[0].c, t.c[0].c) <= 1.0 { let (a, b) = (root(&mut to, i as u32), root(&mut to, o)); to[a as usize] = b; } } }
    // (its colour is its largest pieces': what is near that takes it, a stripe or a letter that crept in by small steps does not)
    let mut of: HashMap<u32, (f32, [u8; 4])> = HashMap::new(); let at: Vec<u32> = (0..ts.len() as u32).map(|i| root(&mut to, i)).collect();
    let mut tones: HashMap<(u32, [u8; 3]), f32> = HashMap::new(); for (i, t) in ts.iter().enumerate() { if is(t) { let c = t.c[0].c; *tones.entry((at[i], [c[0], c[1], c[2]])).or_default() += size(t); } }
    let mut tones: Vec<_> = tones.into_iter().collect(); tones.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0))); for ((r, c), a) in tones { of.entry(r).or_insert((a, [c[0], c[1], c[2], 0])); }
    let mut n = 0; for (i, t) in ts.iter_mut().enumerate() { if !is(t) { continue; } let Some(&(a, c)) = of.get(&at[i]) else { continue }; let d = far(t.c[0].c, c); if a > BIG && d > 0.0 && d <= 1.5 { for k in &mut t.c { k.c = [c[0], c[1], c[2], k.c[3]]; } n += 1; } }
    n
}

/// A tail lamp's lens is one thing: the source had some of its faces as plain red, dead beside the lit ones, a row of teeth along the lamp's foot. What is the lens's own red and joined to it is lens
fn lenses(ts: &mut [T]) -> usize {
    let mut at: HashMap<(K, K), Vec<u32>> = HashMap::new(); let mut now = vec![]; let mut n = 0;
    for (i, t) in ts.iter().enumerate().filter(|(_, t)| t.turns == 0 && matches!(t.part, 0 | TAIL)) { for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); at.entry((a.min(b), a.max(b))).or_default().push(i as u32); } if t.part == TAIL { now.push(i as u32); } }
    while let Some(i) = now.pop() { let t = ts[i as usize]; for k in 0..3 { let (a, b) = (key(t.c[k].p), key(t.c[(k + 1) % 3].p)); for &o in &at[&(a.min(b), a.max(b))] { let q = &mut ts[o as usize]; if q.part == 0 && q.c[0].c[..3] == t.c[0].c[..3] { q.part = TAIL; n += 1; now.push(o); } } } }
    n
}

/// the lids' rows as src/npc/bodies.ts writes them: panel, in two leaves, back
pub fn lids(k: &[f32]) -> Vec<Lid> { k.chunks_exact(3).filter(|k| k[0] < 9.0).map(|k| Lid { panel: k[0] as u8, two: k[1] > 0.5, back: k[2] > 0.5, plate: k[2] > 1.5 }).collect() }
/// the badge's rows among them: 9, how high, how far to the vehicle's right; 10, how tall, its disc; 11: left out, its place made ready (nothing: no badge)
pub fn badge(k: &[f32]) -> Option<Badge> { let g = |n: f32| k.chunks_exact(3).find(|k| k[0] == n); let (a, b) = (g(9.0)?, g(10.0)?); Some(Badge { y: a[1], z: a[2], tall: b[1], disc: b[2], bare: g(11.0).is_some() }) }

/// row 12: how far to the vehicle's right the middle of its front is
pub fn middle_of(k: &[f32]) -> f32 { k.chunks_exact(3).find(|k| k[0] == 12.0).map_or(0.0, |k| k[1]) }

/// A mended body's front to put a badge on by hand (playground/interiors.html): where a ray meets it, the badge alone anywhere on it, and the middle of the part it is on
pub struct Front { ts: Vec<T>, s: Scene }
impl Front {
    pub fn new(v: &[u8], idx: &[u32]) -> Front { let ts: Vec<T> = unpacked(v, idx, true).into_iter().filter(|t| t.turns == 0 && t.mid()[0] > 0.5).collect(); let s = scene(&ts, |t| t.part != 23 && t.part != GLASS && !(10..=12).contains(&t.part)); Front { ts, s } }
    pub fn ray(&self, o: V, d: V) -> Option<(V, usize)> { self.s.hit(o, [d[0] + 1e-5, d[1] + 1e-5, d[2] + 1e-5], 60.0, 0, false).map(|h| (mad(o, d, h.t), self.s.face[h.tri as usize].1[0] as usize)) }
    pub fn badge(&self, b: &Badge) -> Vec<T> { let mut ts = self.ts.clone(); let n = hang(&mut ts, b); ts.split_off(ts.len() - n) }
    /// from (`y`, `z`), up and down over what is one surface: the same stuff, colour and panel, with no step in it. Its two ends and its middle, by the surface's own length;
    /// for a badge `tall` in a narrow one, the height that leaves as much over it as under it. In the open (a bonnet) there is no middle: `y` as it was
    pub fn middle(&self, y: f32, z: f32, tall: f32) -> Option<[f32; 3]> {
        let at = |y: f32| self.ray([6.0, y, z], [-1.0, 0.0, 0.0]).map(|(p, i)| { let t = &self.ts[i]; let n = unit(t.face()); (p, t.part, t.panel, t.c[0].c, n[1].abs()) });
        let a = at(y)?; let mut line = vec![a.0];
        for step in [0.002f32, -0.002] {
            let mut was = a; let mut k = 0;
            while k < 400 { k += 1; let Some(q) = at(y + step * k as f32) else { break }; let paint = |p: u8| matches!(p, 1 | 24 | 25); let lean = (q.4.max(was.4)).min(0.985); let rise = lean / (1.0 - lean * lean).sqrt();
                if q.2 != a.2 || q.1 != a.1 && !(paint(q.1) && paint(a.1)) || (0..3).any(|c| q.3[c].abs_diff(a.3[c]) > 40) || (q.0[0] - was.0[0]).abs() > 0.006 + 0.0045 * rise { break; }
                was = q; if step > 0.0 { line.insert(0, q.0); } else { line.push(q.0); } }
        }
        let long: Vec<f32> = line.windows(2).scan(0.0, |s, w| { let d = sub(w[1], w[0]); *s += dot(d, d).sqrt(); Some(*s) }).collect(); let all = *long.last()?; let (top, foot) = (line[0][1], line[line.len() - 1][1]);
        if all > 5.0 * tall { return Some([top, foot, y]); }
        let i = long.iter().position(|&l| l >= 0.5 * all)?; let mid = line[i + 1][1]; Some([top, foot, if all < 2.2 * tall { mid - 0.10 * tall * (top - foot) / all } else { mid }])
    }
}
