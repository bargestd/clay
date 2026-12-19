//! The telecom masts (Kobina, 19 Dec 2026), from his "Antennas Collection" (32 OBJ files, every mast in one scene, 1.14 M
//! triangles) to what the game draws (src/render/masts.ts):
//!
//!   near   each mast's own parts, bolts under 5 cm above head height left out, decimated together by his remesher's
//!          edge collapse (wasm/remesh-core, used as it is), so the triangles go where the shape needs them
//!   mid    every thin part (a brace, a rod, a cable, a ladder: skel.rs) as straight strips turned to the camera in the
//!          vertex shader, two triangles each, as covered as it is wide on the screen; the dishes, panels, boxes and the
//!          thick poles decimated far down; small fittings gone
//!   far    two triangles and a picture: the mast from eight sides (raster.rs)
//!
//! A guy wire is a strip at every level. Under each mast a concrete pad that goes down into a slope, and round it a
//! fenced compound with two equipment cabinets and a generator, flagged so an instance can go without them.
//!
//!   cargo run --release --manifest-path tools/masts/mastmesh/Cargo.toml -- "<collection>" <out dir>
//!
//! Writes masts.bin (layout: `write`), mastcards.raw (w*h*8 floats a view, every mast's eight views in turn) and
//! <name>_{near,mid}.ppm, pictures to look at.
mod obj;
mod part;
mod raster;
mod skel;
use part::{Mast, Part, MASTS};
use raster::Tri;
use remesh_core::{decimate, math::v3, source::Source};
use skel::{dist, Seg, P};
use std::fmt::Write as _;

/// the collection's file -> material group (docs/worklog/telecom-session.md)
const GROUP: [u8; 32] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 4, 4, 4, 5, 5, 6, 7, 7, 7, 8, 8, 9, 9, 10, 11];
/// the materials: name, colour (sRGB; the means of his maps), metalness, roughness, which of the detail layers
/// (tools/masts/tex.py LAYERS: 0 chipped paint, 1 galvanised, 2 plastic, 3 concrete, 4 cloth, 5 a cabinet's door, 6 its louvres)
const MATS: [(&str, [u8; 3], f32, f32, u8); 12] = [
    ("galvanised", [158, 160, 160], 0.3, 0.5, 1), ("grey paint", [173, 170, 163], 0.0, 0.5, 0), ("dark grey paint", [118, 117, 110], 0.0, 0.5, 0),
    ("black paint", [36, 35, 32], 0.0, 0.5, 0), ("off-white paint", [196, 190, 180], 0.0, 0.48, 0), ("black plastic", [30, 30, 31], 0.0, 0.6, 2),
    ("red paint", [134, 58, 46], 0.0, 0.5, 0), ("white paint", [214, 214, 212], 0.0, 0.45, 0), ("radome cloth", [190, 184, 180], 0.0, 0.7, 4),
    ("concrete", [132, 128, 120], 0.0, 0.9, 3), ("cabinet", [176, 178, 174], 0.0, 0.5, 5), ("cabinet louvres", [176, 178, 174], 0.0, 0.5, 6),
];
const M_PLASTIC: u8 = 5; const M_CONC: u8 = 9; const M_CAB: u8 = 10; const M_LOUV: u8 = 11;
/// group -> material
const MAT_OF: [u8; 12] = [0, 1, 2, 3, 4, 5, 6, 0, 7, 0, 8, 9];
/// a vertex's flags: the mast's own steel (what a paint covers); the compound; a guy wire; the foundation pad
const F_STEEL: u8 = 1; const F_YARD: u8 = 2; const F_GUY: u8 = 4; const F_PAD: u8 = 8;

const CARD_W: usize = 64; const CARD_H: usize = 256; const VIEWS: usize = 8;

#[derive(Clone, Copy)]
struct Vert { p: P, n: P, uv: [f32; 2], mat: u8, fl: u8 }
#[derive(Default)]
struct Mesh { v: Vec<Vert>, i: Vec<u32> }
#[derive(Clone, Copy)]
struct Strip { s: Seg, mat: u8, fl: u8 }

fn sub(a: P, b: P) -> P { [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
fn cross(a: P, b: P) -> P { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
fn dot(a: P, b: P) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
fn norm(a: P) -> P { let l = dot(a, a).sqrt().max(1e-12); a.map(|x| x / l) }
fn lin(c: u8) -> f32 { let x = c as f32 / 255.0; if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) } }

/// a mast's parts (its own frame) in triangles of about `target`: (triangle, material, flags)
fn reduce(parts: &[(&Part, u8, u8)], target: usize, crease: f32) -> Vec<([P; 3], u8, u8)> {
    // (every material and flag in its own place, 64 m apart, so one run shares the triangles out over the whole mast and
    // each one left says what it is by where it is; the collapse works in f64 and its result is kept to 0.1 mm there)
    let mut s = Source::default();
    let mut keys: Vec<(u8, u8)> = Vec::new();
    for (p, m, f) in parts {
        let k = keys.iter().position(|x| *x == (*m, *f)).unwrap_or_else(|| { keys.push((*m, *f)); keys.len() - 1 });
        let (v, t) = skel::weld(&p.tris);
        let base = s.wpos.len() as u32;
        for q in v { s.wpos.push(v3(q[0] + k as f32 * 64.0, q[1], q[2])); }
        for q in t { s.wtris.push(q.map(|i| i + base)); }
    }
    let m = decimate::decimate(&s, target, crease).expect("decimate");
    m.faces.iter().map(|f| {
        let q = [0, 1, 2].map(|k| { let p = m.pos[f[k] as usize]; [p.x, p.y, p.z] });
        let k = ((q[0][0] + 32.0) / 64.0).floor();
        (q.map(|p| [p[0] - k * 64.0, p[1], p[2]]), keys[k as usize].0, keys[k as usize].1)
    }).filter(|(q, _, _)| { let c = cross(sub(q[1], q[0]), sub(q[2], q[0])); dot(c, c) > 1e-12 }).collect()
}

/// shared vertices with normals, split where the surface turns more than `crease` degrees
fn mesh_of(tris: &[([P; 3], u8, u8)], crease: f32) -> Mesh {
    let cosc = crease.to_radians().cos();
    let key = |p: P, m: u8, f: u8| ((p[0] * 5e3).round() as i32, (p[1] * 5e3).round() as i32, (p[2] * 5e3).round() as i32, m, f);
    let fnr: Vec<P> = tris.iter().map(|(q, _, _)| cross(sub(q[1], q[0]), sub(q[2], q[0]))).collect();
    let mut at: std::collections::HashMap<_, Vec<usize>> = Default::default();
    for (i, (q, m, f)) in tris.iter().enumerate() { for p in q { at.entry(key(*p, *m, *f)).or_default().push(i); } }
    let mut out = Mesh::default();
    let mut id: std::collections::HashMap<_, u32> = Default::default();
    for (i, (q, m, f)) in tris.iter().enumerate() {
        for p in q {
            let k = key(*p, *m, *f);
            let me = norm(fnr[i]);
            let mut n = [0f32; 3];
            for &j in &at[&k] { if dot(norm(fnr[j]), me) > cosc { for c in 0..3 { n[c] += fnr[j][c]; } } }
            let n = norm(n);
            let e = [(n[0] * 90.0).round() as i32, (n[1] * 90.0).round() as i32, (n[2] * 90.0).round() as i32];
            let v = *id.entry((k, e)).or_insert_with(|| { out.v.push(Vert { p: *p, n, uv: [0.0; 2], mat: *m, fl: *f }); out.v.len() as u32 - 1 });
            out.i.push(v);
        }
    }
    out
}

/// a box from lo to hi, its sides' uv over each side (v down), `mats` for its front (+z), back, its other sides, its top
fn cuboid(m: &mut Mesh, lo: P, hi: P, mats: [u8; 4], fl: u8) {
    let f = |m: &mut Mesh, q: [P; 4], n: P, mat: u8| {
        let b = m.v.len() as u32;
        for (p, uv) in q.iter().zip([[0.0, 1.0], [1.0, 1.0], [1.0, 0.0], [0.0, 0.0]]) { m.v.push(Vert { p: *p, n, uv, mat, fl }); }
        m.i.extend([b, b + 1, b + 2, b, b + 2, b + 3]);
    };
    let (a, b) = (lo, hi);
    f(m, [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]], [0., 0., 1.], mats[0]);
    f(m, [[b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]]], [0., 0., -1.], mats[1]);
    f(m, [[b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]]], [1., 0., 0.], mats[2]);
    f(m, [[a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]]], [-1., 0., 0.], mats[2]);
    f(m, [[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]]], [0., 1., 0.], mats[3]);
}

/// the pad under a mast (half size `hp`), and the compound round it (half size `hy`): slab, two cabinets and a generator.
/// (Its fence is one of the game's own since 19 Dec 2026, a drawn chain-link fence filed under the mast:
/// src/editor/mastFence.ts)
fn site(hp: f32, hy: f32) -> Mesh {
    let mut m = Mesh::default();
    cuboid(&mut m, [-hp, -2.2, -hp], [hp, 0.14, hp], [M_CONC; 4], F_PAD);
    if hy <= 0.0 { return m; }
    cuboid(&mut m, [-hy, -2.2, -hy], [hy, 0.06, hy], [M_CONC; 4], F_YARD);
    // the equipment: along the back, inside the fence, their doors to the middle (+z)
    let z = -hy + 0.45;
    let mut kit = |x: f32, w: f32, d: f32, h: f32, side: u8, front: u8| {
        cuboid(&mut m, [x - w / 2.0 - 0.08, 0.0, z - 0.08], [x + w / 2.0 + 0.08, 0.22, z + d + 0.08], [M_CONC; 4], F_YARD);
        cuboid(&mut m, [x - w / 2.0, 0.22, z], [x + w / 2.0, 0.22 + h, z + d], [front, M_CAB, side, 1], F_YARD);
        cuboid(&mut m, [x - w / 2.0 - 0.04, 0.22 + h, z - 0.04], [x + w / 2.0 + 0.04, 0.27 + h, z + d + 0.04], [1; 4], F_YARD);
    };
    kit(-hy + 0.9, 0.75, 0.8, 1.9, M_LOUV, M_CAB);
    kit(-hy + 1.85, 0.75, 0.8, 1.6, M_LOUV, M_CAB);
    if hy > 2.6 { kit(hy - 1.5, 2.1, 1.0, 1.45, M_LOUV, M_LOUV); }
    m
}

struct Out { name: &'static str, near: Mesh, mid: Mesh, nstrips: Vec<Strip>, mstrips: Vec<Strip>, h: f32, r: f32, steel_h: f32, foot: f32, yard: f32, guy_r: f32, src: usize, lamp: P }

fn build(m: &Mast, all: &[Part]) -> Out {
    let mine: Vec<&Part> = all.iter().filter(|p| p.mast() == m.id as i32).collect();
    let src: usize = mine.iter().map(|p| p.tris.len()).sum();
    // the mast's own frame: its axis at x = z = 0, its foot at y = 0
    let loc = |p: P, y0: f32| [p[0] - m.x, p[1] - y0, p[2] - m.z];
    let off = |p: &Part| ((p.c[0] - m.x).powi(2) + (p.c[2] - m.z).powi(2)).sqrt();
    let mut lows: Vec<f32> = mine.iter().filter(|p| off(p) < 2.0 && !p.guy() && p.diag() > 0.3).map(|p| p.lo[1]).collect();
    lows.sort_by(f32::total_cmp);
    let y0 = lows[0];
    let mut guys = Vec::new();
    let mut parts: Vec<(Part, u8, u8, Option<Vec<Seg>>)> = Vec::new();
    for p in &mine {
        if p.guy() {
            let h = p.ext[0] / 2.0;
            let e = if p.axis[1] > 0.0 { p.axis } else { p.axis.map(|x| -x) };
            let top = loc([0, 1, 2].map(|k| p.c[k] + e[k] * h), y0);
            let low = loc([0, 1, 2].map(|k| p.c[k] - e[k] * h), y0);
            // (on to the ground, and a metre into it for a slope)
            let t = (top[1] + 1.0) / (top[1] - low[1]);
            guys.push(Strip { s: Seg { a: top, b: [0, 1, 2].map(|k| top[k] + (low[k] - top[k]) * t), r: 0.008 }, mat: M_PLASTIC, fl: F_GUY });
            continue;
        }
        // strays: loose anchors and blocks on the ground away from the mast, and what stands by itself beside it
        let hang = p.lo[1] - y0;
        if off(p) > 1.9 && p.hi[1] - y0 < 1.0 && p.diag() < 1.2 && !(m.id == 0 || m.id == 1 || m.id == 2) { continue; }
        if m.id == 23 && off(p) > 0.95 && hang < 4.0 && p.group != 1 { continue; }
        let mut tris: Vec<[P; 3]> = p.tris.iter().map(|t| t.map(|q| loc(q, y0))).collect();
        // (a dish's cloth cover hugs its drum: reduced apart, the two cut through each other at the rim. 2% larger, it
        // stays outside at every level)
        if p.group == 10 { let c = loc(p.c, y0); for t in &mut tris { for q in t { for k in 0..3 { q[k] = c[k] + (q[k] - c[k]) * 1.02; } } } }
        let lp = Part::new(p.group, tris.clone());
        let sk = if let Some(s) = lp.straight() { Some(vec![s]) } else if p.diag() > 0.22 { skel::skeleton(&tris, 0.09) } else { None };
        let straight = sk.as_ref().map_or(false, |s| s.len() <= 6 && s.iter().map(|s| dist(s.a, s.b)).sum::<f32>() > 0.9);
        let pole = p.ext[0] > 3.2 && p.ext[0] > 8.0 * p.ext[1];
        let steel = match p.group { 5 | 8 | 10 | 11 => p.group == 8 && m.id == 10 && straight, _ => (straight && off(p) < 2.6) || pole };
        parts.push((lp, MAT_OF[p.group as usize], if steel { F_STEEL } else { 0 }, sk));
    }
    let h = parts.iter().filter(|p| p.0.ext[0] > 0.3).map(|p| p.0.hi[1]).fold(0.0, f32::max);
    let r = parts.iter().map(|p| p.0.lo[0].abs().max(p.0.hi[0].abs()).hypot(p.0.lo[2].abs().max(p.0.hi[2].abs()))).fold(0.0, f32::max);
    let foot = parts.iter().filter(|p| p.0.lo[1] < 0.5).map(|p| p.0.lo[0].abs().max(p.0.hi[0].abs()).max(p.0.lo[2].abs()).max(p.0.hi[2].abs())).fold(0.3, f32::max);
    let steel_h = parts.iter().filter(|p| p.2 & F_STEEL != 0 && p.0.ext[1] > 0.02).map(|p| p.0.hi[1]).fold(1.0, f32::max);
    let top = parts.iter().filter(|p| p.2 & F_STEEL != 0 && p.0.ext[1] > 0.025).max_by(|a, b| a.0.hi[1].total_cmp(&b.0.hi[1])).map(|p| p.0.c).unwrap_or([0.0; 3]);
    let guy_r = guys.iter().map(|g| { let t = g.s.a[1] / (g.s.a[1] - g.s.b[1]); (g.s.a[0] + (g.s.b[0] - g.s.a[0]) * t).hypot(g.s.a[2] + (g.s.b[2] - g.s.a[2]) * t) }).fold(0.0, f32::max);
    // near: everything but bolts out of reach
    let nt = ((src as f32 * 0.21) as usize).clamp(5000, 22000);
    // (a black cable is a run of ribbons near too: reduced, a 2 cm tube breaks up)
    let cable = |p: &(Part, u8, u8, Option<Vec<Seg>>)| p.1 == M_PLASTIC && p.0.diag() > 0.12 && !p.0.rod();
    let mut cables: Vec<Strip> = Vec::new();
    for p in parts.iter().filter(|p| cable(p)) { for s in skel::skeleton(&p.0.tris, 0.025).unwrap_or_default() { cables.push(Strip { s, mat: p.1, fl: p.2 }); } }
    let np: Vec<(&Part, u8, u8)> = parts.iter().filter(|p| !cable(p) || skel::skeleton(&p.0.tris, 0.025).is_none()).filter(|p| p.0.diag() > if p.0.lo[1] < 3.0 { 0.03 } else { 0.07 }).map(|p| (&p.0, p.1, p.2)).collect();
    // (a round straight rod needs no reducing: eight clean sides, and the triangles go to the dishes and brackets)
    let (rods, rest): (Vec<_>, Vec<_>) = np.into_iter().partition(|p| p.0.rod());
    let rt: usize = rods.iter().map(|p| p.0.tris.len()).sum();
    // (dishes, drums and their covers, whose round edge is what is looked at: his have 16 sides or so, so nearly all of
    // a big one's triangles are kept and half of a small one's, the brackets less)
    let disc = |p: &Part| p.ext[1] > 0.8 * p.ext[0] && p.ext[0] > 0.28 && p.ext[2] < 0.7 * p.ext[0];
    let (discs, rest): (Vec<_>, Vec<_>) = rest.into_iter().partition(|p| disc(p.0));
    let dt: usize = discs.iter().map(|p| p.0.tris.len()).sum();
    let left = nt.saturating_sub(rods.len() * 16 + dt / 2).max(nt / 2);
    let mut near_t = reduce(&rest, left, 30.0);
    // (each by itself: together, the big ones would take the small ones' triangles)
    for d in &discs { let n = d.0.tris.len(); near_t.extend(reduce(&[*d], (if d.0.ext[0] > 0.5 { n * 9 / 10 } else { n * 11 / 20 }).max(60).min(n), 30.0)); }
    let mut dn: Vec<usize> = discs.iter().map(|d| d.0.tris.len()).collect(); dn.sort(); if let Some(x) = dn.get(dn.len() / 2) { print!("    a disc's triangles: {}..{x}..{}", dn[0], dn[dn.len() - 1]); }
    println!("    {:<11} discs {} ({dt} tris), rods {} ({} tris -> {}), the rest {} of {} tris", m.name, discs.len(), rods.len(), rt, rods.len() * 16, rest.len(), rest.iter().map(|p| p.0.tris.len()).sum::<usize>());
    for p in rods { for t in p.0.tube(8) { near_t.push((t, p.1, p.2)); } }
    let mut near = mesh_of(&near_t, 62.0);
    // mid: the thin parts as strips, the rest far down, fittings gone
    let mut mstrips: Vec<Strip> = guys.clone();
    for p in &parts { if let Some(s) = &p.3 { for s in s { mstrips.push(Strip { s: *s, mat: p.1, fl: p.2 }); } } }
    // (a thick pole: a lathe of its own, ten sides)
    let thick = |p: &Part| p.ext[0] > 6.0 && p.ext[0] > 8.0 * p.ext[1] && p.ext[1] > 0.18 && p.ext[2] > 0.8 * p.ext[1];
    let bulk: Vec<(&Part, u8, u8)> = parts.iter().filter(|p| p.3.is_none() && !thick(&p.0) && p.0.diag() > if p.0.lo[1] < 3.0 { 0.25 } else { 0.4 }).map(|p| (&p.0, p.1, p.2)).collect();
    let bt: usize = bulk.iter().map(|p| p.0.tris.len()).sum();
    let mut mid_t = reduce(&bulk, (bulk.len() * 14).clamp(300, bt.max(301)).min(2600), 35.0);
    for p in parts.iter().filter(|p| p.3.is_none() && thick(&p.0)) { for t in p.0.lathe(10) { mid_t.push((t, p.1, p.2)); } }
    let mut mid = mesh_of(&mid_t, 62.0);
    // the pad and the compound (a rooftop kind has neither: it stands on its plates)
    let roof = matches!(m.id, 16 | 19 | 23 | 28 | 30);
    let mut nstrips = guys.clone();
    nstrips.extend(cables);
    let yard = if roof { 0.0 } else { (foot + 1.3).max(2.7) };
    if !roof {
        let s = site(foot + 0.35, yard);
        for m in [&mut near, &mut mid] { let k = m.v.len() as u32; m.v.extend(&s.v); m.i.extend(s.i.iter().map(|i| i + k)); }
        // (each guy's anchor block)
        for g in &guys {
            let t = g.s.a[1] / (g.s.a[1] - g.s.b[1]);
            let (x, z) = (g.s.a[0] + (g.s.b[0] - g.s.a[0]) * t, g.s.a[2] + (g.s.b[2] - g.s.a[2]) * t);
            cuboid(&mut near, [x - 0.25, -1.2, z - 0.25], [x + 0.25, 0.1, z + 0.25], [M_CONC; 4], F_GUY);
        }
    }
    Out { name: m.name, near, mid, nstrips, mstrips, h, r, steel_h, foot, yard, guy_r, src, lamp: [top[0], steel_h + 0.12, top[2]] }
}

fn card_tris(m: &Mesh, strips: &[Strip], az: f32) -> Vec<Tri> {
    let col = |k: u8| MATS[k as usize].1.map(lin);
    let hide = F_YARD | F_PAD | F_GUY;
    let mut t: Vec<Tri> = m.i.chunks_exact(3).filter(|q| m.v[q[0] as usize].fl & hide == 0).map(|q| {
        let v = [0, 1, 2].map(|k| m.v[q[k] as usize]);
        Tri { p: v.map(|v| v.p), n: norm([0, 1, 2].map(|k| v[0].n[k] + v[1].n[k] + v[2].n[k])), c: col(v[0].mat), st: (v[0].fl & F_STEEL) as f32 }
    }).collect();
    let to = [az.sin(), 0.0, az.cos()];
    for s in strips.iter().filter(|s| s.fl & hide == 0) {
        let o = norm(cross(sub(s.s.b, s.s.a), to)).map(|x| x * s.s.r);
        let (a, b) = (s.s.a, s.s.b);
        let q = [0, 1, 2].map(|k| a[k] - o[k]); let w = [0, 1, 2].map(|k| a[k] + o[k]);
        let e = [0, 1, 2].map(|k| b[k] + o[k]); let f = [0, 1, 2].map(|k| b[k] - o[k]);
        for p in [[q, w, e], [q, e, f]] { t.push(Tri { p, n: to, c: col(s.mat), st: (s.fl & F_STEEL) as f32 }); }
    }
    t
}

fn oct(n: P) -> [i8; 2] {
    let s = n[0].abs() + n[1].abs() + n[2].abs();
    let (mut x, mut y) = (n[0] / s, n[1] / s);
    if n[2] < 0.0 { let (a, b) = (x, y); x = (1.0 - b.abs()) * if a < 0.0 { -1.0 } else { 1.0 }; y = (1.0 - a.abs()) * if b < 0.0 { -1.0 } else { 1.0 }; }
    [(x * 127.0).round() as i8, (y * 127.0).round() as i8]
}

/// masts.bin: "MST1", u32 bytes of JSON, the JSON (padded to 4), then for each mast in turn, each padded to 4: mid
/// vertices, mid indices (u16), near strips' vertices, mid strips' vertices. And mastnear_<name>.bin, the near level's
/// vertices and indices, a file a mast: the game asks for one when the camera first comes near such a mast.
///   a vertex, 12 bytes: i16 position xyz (units of the mast's `q` m), u8 uv, u8 material, u8 flags, i8 normal (octahedral)
///   a strip's vertex, 16 bytes (four a strip; the page writes their indices): i16 position xyz, u16 radius (0.1 mm), i8
///   axis xyz, i8 side (-1, 1), u8 material, u8 flags, 2 spare
fn write(outs: &[Out], dir: &str) {
    let mut js = String::from("{\"mats\":[");
    for (k, m) in MATS.iter().enumerate() { let c = m.1.map(lin); let _ = write!(js, "{}[{:.4},{:.4},{:.4},{},{},{}]", if k > 0 { "," } else { "" }, c[0], c[1], c[2], m.2, m.3, m.4); }
    let _ = write!(js, "],\"card\":[{CARD_W},{CARD_H},{VIEWS}],\"masts\":[");
    let mut b: Vec<u8> = Vec::new();
    for (k, o) in outs.iter().enumerate() {
        let q = 1.0 / 32767.0 * (o.h.max(o.guy_r).max(o.r).max(o.yard) + 2.0);
        let i16s = |b: &mut Vec<u8>, p: P| for x in p { b.extend(((x / q).round().clamp(-32767.0, 32767.0) as i16).to_le_bytes()); };
        let mut nb: Vec<u8> = Vec::new();
        for (m, b) in [(&o.near, &mut nb), (&o.mid, &mut b)] {
            assert!(m.v.len() < 65536);
            for v in &m.v {
                i16s(b, v.p);
                b.extend([(v.uv[0] * 255.0) as u8, (v.uv[1] * 255.0) as u8, v.mat, v.fl]);
                for x in oct(v.n) { b.push(x as u8); }
            }
            for i in &m.i { b.extend((*i as u16).to_le_bytes()); }
            while b.len() % 4 > 0 { b.push(0); }
        }
        println!("  mastnear_{} {} bytes", o.name, nb.len());
        std::fs::write(format!("{dir}/mastnear_{}.bin", o.name), nb).unwrap();
        for st in [&o.nstrips, &o.mstrips] {
            for s in st.iter() {
                let ax = norm(sub(s.s.b, s.s.a)).map(|x| (x * 127.0).round() as i8 as u8);
                for (p, sd) in [(s.s.a, -1i8), (s.s.a, 1), (s.s.b, 1), (s.s.b, -1)] {
                    i16s(&mut b, p);
                    b.extend(((s.s.r * 1e4).round() as u16).to_le_bytes());
                    b.extend(ax); b.push(sd as u8); b.extend([s.mat, s.fl, 0, 0]);
                }
            }
        }
        let _ = write!(js, "{}{{\"name\":\"{}\",\"q\":{:.9},\"nv\":[{},{}],\"ni\":[{},{}],\"ns\":[{},{}],\"h\":{:.3},\"r\":{:.3},\"cr\":{:.3},\"ch\":{:.3},\"steel\":{:.3},\"foot\":{:.3},\"yard\":{:.3},\"guy\":{:.3},\"lamp\":[{:.3},{:.3},{:.3}],\"src\":{}}}",
            if k > 0 { "," } else { "" }, o.name, q, o.near.v.len(), o.mid.v.len(), o.near.i.len(), o.mid.i.len(), o.nstrips.len(), o.mstrips.len(), o.h, o.r, o.r * 1.06, o.h + 0.3, o.steel_h, o.foot, o.yard, o.guy_r, o.lamp[0], o.lamp[1], o.lamp[2], o.src);
    }
    js.push_str("]}");
    while js.len() % 4 > 0 { js.push(' '); }
    let mut f = b"MST1".to_vec();
    f.extend((js.len() as u32).to_le_bytes()); f.extend(js.as_bytes()); f.extend(b);
    println!("masts.bin {} bytes", f.len());
    std::fs::write(format!("{dir}/masts.bin"), f).unwrap();
}

fn ppm(path: String, t: &[Tri], az: f32, r: f32, h: f32) {
    let ht = 1000; let w = ((2.0 * r / h) * ht as f32) as usize;
    let o = raster::view(t, az, r, 0.0, h, w, ht);
    let mut f = format!("P6 {w} {ht} 255\n").into_bytes();
    for p in o.chunks_exact(8) {
        let l = (0.35 + 0.75 * (p[4] * 0.45 + p[5] * 0.55 + p[6] * 0.7).max(0.0)).min(1.3);
        for k in 0..3 { let c = (p[k] * l) * p[3] + [0.30, 0.42, 0.60][k] * (1.0 - p[3]); f.push((c.clamp(0.0, 1.0).powf(1.0 / 2.2) * 255.0) as u8); }
    }
    std::fs::write(path, f).unwrap();
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (src, dir) = (&a[1], &a[2]);
    std::fs::create_dir_all(dir).unwrap();
    let hs: Vec<_> = (0..32).map(|k| { let s = format!("{src}/model_{k}.obj"); std::thread::spawn(move || obj::parts(&obj::read(&s)).into_iter().map(|t| Part::new(GROUP[k], t)).collect::<Vec<_>>()) }).collect();
    let all: Vec<Part> = hs.into_iter().flat_map(|h| h.join().unwrap()).collect();
    let mut outs = Vec::new();
    let mut cards: Vec<u8> = Vec::new();
    // (four masts at a time: the machine is shared)
    for g in MASTS.chunks(4) {
        let v: Vec<(Out, Vec<u8>)> = std::thread::scope(|s| {
            let h: Vec<_> = g.iter().map(|m| { let all = &all; s.spawn(move || {
                let o = build(m, all);
                let t = card_tris(&o.near, &o.nstrips, 0.6);
                ppm(format!("{dir}/{}_near.ppm", o.name), &t, 0.6, o.r, o.h + 0.3);
                ppm(format!("{dir}/{}_mid.ppm", o.name), &card_tris(&o.mid, &o.mstrips, 0.6), 0.6, o.r, o.h + 0.3);
                let mut c = Vec::new();
                for k in 0..VIEWS { for x in raster::view(&t, k as f32 * std::f32::consts::TAU / VIEWS as f32, o.r * 1.06, 0.0, o.h + 0.3, CARD_W, CARD_H) { c.extend(x.to_le_bytes()); } }
                (o, c)
            }) }).collect();
            h.into_iter().map(|h| h.join().unwrap()).collect()
        });
        for (o, c) in v {
            println!("{:<11} {:>6} tris -> near {:>5} + {:>3} strips, mid {:>4} + {:>4} strips; {:.1} m high, steel to {:.1}, r {:.1}, foot {:.2}, guys to {:.1}, verts {} {}", o.name, o.src, o.near.i.len() / 3, o.nstrips.len(), o.mid.i.len() / 3, o.mstrips.len(), o.h, o.steel_h, o.r, o.foot, o.guy_r, o.near.v.len(), o.mid.v.len());
            outs.push(o); cards.extend(c);
        }
    }
    write(&outs, dir);
    std::fs::write(format!("{dir}/mastcards.raw"), cards).unwrap();
}
