//! The playground's exports (tools/leaves/view.js).
use crate::{leaf, lod, paint, sim, world}; use crate::math::*; use crate::species::*; use crate::world::*;
struct App { sim: sim::Sim, at: paint::Atlas, lit: Vec<u8>, inst: [Vec<f32>; 3], tiles: [Vec<f32>; 3], eye: [f32; 20], cnt: lod::Counts, crown: Vec<f32>, field: Vec<f32>, mesh: Vec<f32>, lines: Vec<f32>, info: [f32; 16] }
static mut APP: Option<App> = None;
#[allow(static_mut_refs)]
fn app() -> &'static mut App { unsafe { APP.get_or_insert_with(|| App { sim: sim::Sim::new(), at: paint::Atlas::new(), lit: vec![0; paint::LT * paint::LT * 12], inst: [vec![], vec![], vec![]], tiles: [vec![], vec![], vec![]], eye: [0.0; 20], cnt: Default::default(), crown: vec![], field: vec![0.0; NX * NZ * 2], mesh: vec![], lines: vec![], info: [0.0; 16] }) } }
macro_rules! get { ($($n:ident = $e:expr;)*) => { $(#[no_mangle] pub extern "C" fn $n() -> usize { let a = app(); let _ = &a; $e(a) })* } }
get! {
    atlas_col = |a: &mut App| a.at.col.as_ptr() as usize; atlas_nrm = |a: &mut App| a.at.nrm.as_ptr() as usize; litter_ptr = |a: &mut App| a.lit.as_ptr() as usize;
    eye_ptr = |a: &mut App| a.eye.as_ptr() as usize; crown_ptr = |a: &mut App| a.crown.as_ptr() as usize; field_ptr = |a: &mut App| a.field.as_ptr() as usize; mesh_ptr = |a: &mut App| a.mesh.as_ptr() as usize; lines_ptr = |a: &mut App| a.lines.as_ptr() as usize; info_ptr = |a: &mut App| a.info.as_ptr() as usize;
}
#[no_mangle] pub extern "C" fn paint(sp: usize, var: usize) { app().at.paint(sp, var) }
#[no_mangle] pub extern "C" fn litter(seed: u32) { let a = app(); paint::litter(&a.at, &a.sim.pr.mix, a.sim.pr.green, a.sim.pr.dry, &mut a.lit, seed | 1) }
#[no_mangle] pub extern "C" fn set(k: u32, v: f32) { let a = app(); let p = &mut a.sim.pr; match k { 0 => p.budget = (v as usize).min(sim::CAP), 1 => p.depth = v, 2 => p.green = v, 3 => p.dry = v, 4 => a.sim.set_wet(v), 5 => p.rot = v, 6 => p.wind = v, 7 => p.wdir = v, 8 => p.gust = v, 9 => p.fall = v, 10..=17 => p.mix[k as usize - 10] = v, 18 => p.reach = v, 19 => p.cap = v as usize, 20 => p.puffs = v as usize, 21 => p.heap = v, 22 => p.live = v > 0.5, 23 => p.full = v > 0.5, _ => {} } }
#[no_mangle] pub extern "C" fn seed(s: u32) { app().sim.seed(s) }
#[no_mangle] pub extern "C" fn step(dt: f32) { app().sim.step(dt) }
#[no_mangle] pub extern "C" fn send(kind: usize, kmh: f32, dir: f32, from: f32) { app().sim.send(kind.min(3), kmh / 3.6, dir, from) }
#[no_mangle] pub extern "C" fn focus(x: f32) { app().sim.focus(x) }
/// choose what is drawn for the eye at eye_ptr (its matrix, its place, pixels a metre at a metre); then inst_ptr and inst_n a rung
#[no_mangle] pub extern "C" fn pack() { let a = app(); let mut vp = [0.0; 16]; vp.copy_from_slice(&a.eye[..16]); let e = lod::Eye { vp, p: v3(a.eye[16], a.eye[17], a.eye[18]), fpx: a.eye[19] }; a.cnt = lod::pack(&mut a.sim, &e, &mut a.inst, &mut a.tiles); }
#[no_mangle] pub extern "C" fn inst_ptr(r: usize) -> usize { app().inst[r].as_ptr() as usize }
#[no_mangle] pub extern "C" fn inst_n(r: usize) -> usize { app().cnt.n[r] }
#[no_mangle] pub extern "C" fn tiles_ptr(r: usize) -> usize { app().tiles[r].as_ptr() as usize }
#[no_mangle] pub extern "C" fn tiles_n(r: usize) -> usize { app().cnt.tiles[r] }
/// the share of the loose leaves there are to draw, and how far they are drawn just now
#[no_mangle] pub extern "C" fn share() -> f32 { let s = &app().sim; if s.pr.budget == 0 { 0.0 } else { s.share() } }
#[no_mangle] pub extern "C" fn reach() -> f32 { let s = &app().sim; if s.pr.full { 1e4 } else { s.pr.reach * s.fit } }
#[no_mangle] pub extern "C" fn blow(x: f32, z: f32, u: f32, v: f32) { app().sim.blow = (x, z, u, v) }
#[no_mangle] pub extern "C" fn storm(s: f32) { app().sim.green_burst = s }
/// the heap's heights for the GPU, loose and core a pair a cell: the next segment that changed is made, and its number given (-1: none left)
#[no_mangle] pub extern "C" fn field() -> i32 { let a = app(); let Some(k) = a.sim.dseg.iter().position(|&d| d) else { return -1 }; a.sim.dseg[k] = false;
    for j in 0..NZ { for i in k * SC..(k + 1) * SC { let o = j * NX + i; a.field[o * 2] = a.sim.lit[o]; a.field[o * 2 + 1] = a.sim.core[o]; } }
    // carried on behind the kerb's face and into the walls' feet, so the heap's sheet meets them instead of sinking at them
    for &(o, b) in &a.sim.rim[k] { let o = o as usize; let mut s = (0.0f32, 0.0f32, 0.0f32); for q in [o - 1, o + 1, o - NX, o + NX, o - NX - 1, o - NX + 1, o + NX - 1, o + NX + 1] { if a.sim.rank[q] < b { s.0 += a.field[q * 2]; s.1 += a.field[q * 2 + 1]; s.2 += 1.0; } } if s.2 > 0.0 { a.field[o * 2] = s.0 / s.2; a.field[o * 2 + 1] = s.1 / s.2; } }
    k as i32 }
#[no_mangle] pub extern "C" fn field_all() { app().sim.dseg.fill(true) }
/// a mesh made into mesh_ptr: 0 the street, 1.. the cars. Returns its vertices (7 numbers each)
#[no_mangle] pub extern "C" fn mesh(k: usize) -> usize { let a = app(); a.mesh = if k == 0 { world::street().v } else { world::car(k - 1).v }; a.mesh.len() / 7 }
/// the tree's crown in the plant standing over the corner: leaves in sprays at its limbs' ends
#[no_mangle] pub extern "C" fn crown(n: usize, far: usize, tx: f32) -> usize {
    let a = app(); let tips: Vec<_> = world::limbs().into_iter().filter(|l| l.3 < 0.02).map(|l| (l.0, l.1)).collect(); let mut r = Rng(77); let m = a.sim.pr.mix; let tot: f32 = m.iter().sum::<f32>().max(1e-5); a.crown.clear();
    let ts = trees(); let nt = ts.iter().enumerate().min_by(|x, y| (x.1 - tx).abs().total_cmp(&(y.1 - tx).abs())).map(|x| x.0).unwrap_or(0);
    for (w, &cx) in ts.iter().enumerate().filter(|w| (w.0 == nt) != (far > 0)) { for i in 0..if w == nt { n } else { far } { let (b, t) = tips[i % tips.len()]; let mut q = r.f() * tot; let mut sp = 0; while sp < NS - 1 && q > m[sp] { q -= m[sp]; sp += 1; } let s = &SPECIES[sp]; let var = if s.compound > 0 { 1 } else { (r.f() < s.alt) as usize };
        let d = (t - b).norm(); let k = r.f().powf(0.6); let dir = (d * 0.6 + v3(r.s(), r.s() * 0.7 - 0.15, r.s())).norm(); let e = b + (t - b) * (0.25 + 0.85 * k) + dir * (s.size[var].0 * 0.6 + 0.05 + 0.1 * r.f());
        let nrm = v3(r.s() * 0.6, 1.0, r.s() * 0.6); let f = dir; let n = (nrm - f * nrm.dot(f)).norm(); let x = n.cross(f); let q = leaf::basis(x, n, f); let st = if r.f() < 0.9 { 0 } else { 1 }; let sc = r.r(0.85, 1.2) * if s.size[var].0 < 0.06 { 1.6 } else { 1.0 } * if far > 0 { 1.75 } else { 1.0 }; let e = e + v3(cx - TREE.0, 0.0, 0.0);
        a.crown.extend_from_slice(&[e.x, e.y, e.z, ((sp * 2 + var) * STAGES + st) as f32, q.0, q.1, q.2, q.3, s.size[var].0 * sc, s.size[var].1 * sc, 0.12 + 0.2 * r.f(), r.f(), 0.62 + 0.38 * k, 0.0, 0.35, 2.0]); } }
    a.crown.len() / 16
}
/// the wind drawn as short lines at knee height: x, y, z, strength a vertex
#[no_mangle] pub extern "C" fn lines() -> usize { let a = app(); a.lines.clear(); let mut z = Z0 + 0.4; while z < 4.8 { let xa = a.sim.x0(); let mut x = xa + 0.4; while x < (xa + 17.6).min(8.8) { if world::ground(x, z) < 0.6 { let (u, v, k) = a.sim.air.at(x, z); let m = u.hypot(v); let y = world::ground(x, z) + 0.16; let l = (0.05 + m * 0.07).min(0.5) / m.max(0.01); let s = m + 0.4 * k.sqrt(); a.lines.extend_from_slice(&[x, y, z, s * 0.2, x + u * l, y, z + v * l, s]); } x += 0.3; } z += 0.3; } a.lines.len() / 4 }
/// counts and cars for the page: at rest, in the air, set moving so far, wind at the kerb now, its recent peak, then the cars' x, z, direction, kind (two)
#[no_mangle] pub extern "C" fn info() { let a = app(); let s = &a.sim; let w = s.air.at(s.x0() + 8.4, 0.25); let still: usize = s.still.iter().map(|v| v.len()).sum(); a.info = [s.nrest as f32, s.nair as f32, s.lifted as f32, w.0.hypot(w.1), s.peak, s.moved as f32, still as f32, s.x0(), s.puff.len() as f32, a.cnt.seen as f32, s.fit, 0.0, 0.0, 0.0, 0.0, 0.0]; }
#[no_mangle] pub extern "C" fn car_get(i: usize, f: u32) -> f32 { let c = app().sim.cars[i & 3]; match f { 0 => if c.on { 1.0 } else { 0.0 }, 1 => c.x, 2 => c.z, 3 => c.dir, 4 => c.kind as f32, _ => c.speed } }
/// the wind (m/s, a metre up) that moves a leaf of this plant and age lying flat on the road
#[no_mangle] pub extern "C" fn lifts_at(sp: usize, stage: usize, wet: f32) -> f32 { let s = &SPECIES[sp]; threshold(s.weight(stage), s.curl_at(stage) * (1.0 - 0.75 * wet), wet, stage) / 0.47 }
