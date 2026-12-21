//! One leaf: what it is made as, how it flies, scrapes along the ground and comes to lie, and the air that lifts it
//! again. The street playground (sim.rs) and the game (game.rs) both run these; neither has a leaf of its own.
use crate::math::*; use crate::species::*;
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum St { Free, Air, Settle, Rest }
#[derive(Clone, Copy)]
pub struct Leaf { pub p: V3, pub v: V3, pub q: Q, pub w: V3, pub len: f32, pub wid: f32, pub sig: f32, pub ut: f32, pub curl: f32, pub seed: f32, pub vol: f32,
    pub sp: u8, pub var: u8, pub stage: u8, pub st: St, pub t: f32, pub tq: Q, pub ty: f32, pub ax: (f32, f32), pub fl: f32, pub ao: f32, pub hid: bool, pub lean: bool }
pub const NONE: Leaf = Leaf { p: v3(0.0, 0.0, 0.0), v: v3(0.0, 0.0, 0.0), q: Q(0.0, 0.0, 0.0, 1.0), w: v3(0.0, 0.0, 0.0), len: 0.1, wid: 0.05, sig: 0.1, ut: 1.0, curl: 0.0, seed: 0.0, vol: 0.0,
    sp: 0, var: 0, stage: 0, st: St::Free, t: 0.0, tq: Q(0.0, 0.0, 0.0, 1.0), ty: 0.0, ax: (0.0, 0.0), fl: 0.0, ao: 1.0, hid: false, lean: false };
/// the turn whose x, y and z axes are these
pub fn basis(x: V3, y: V3, z: V3) -> Q {
    let t = x.x + y.y + z.z;
    let q = if t > 0.0 { let s = (t + 1.0).sqrt() * 2.0; Q((y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, 0.25 * s) }
        else if x.x > y.y && x.x > z.z { let s = (1.0 + x.x - y.y - z.z).sqrt() * 2.0; Q(0.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s) }
        else if y.y > z.z { let s = (1.0 + y.y - x.x - z.z).sqrt() * 2.0; Q((y.x + x.y) / s, 0.25 * s, (z.y + y.z) / s, (z.x - x.z) / s) }
        else { let s = (1.0 + z.z - x.x - y.y).sqrt() * 2.0; Q((z.x + x.z) / s, (z.y + y.z) / s, 0.25 * s, (x.y - y.x) / s) };
    q.norm()
}
/// its weight and the air that moves it, dry or wet
pub fn refit(wet: f32, l: &mut Leaf) { let s = &SPECIES[l.sp as usize]; l.sig = s.weight(l.stage as usize); l.ut = threshold(l.sig, l.curl, wet, l.stage as usize); }
pub fn pick(r: &mut Rng, mix: &[f32; NS]) -> usize { let t: f32 = mix.iter().sum(); if t <= 0.0 { return 1; } let mut q = r.f() * t; for i in 0..NS { if q < mix[i] { return i; } q -= mix[i]; } NS - 1 }
/// a leaf of the mix: how green, how dry, how wet, and how many it stands for (vk); its age as told, or by green and dry
pub fn make(r: &mut Rng, mix: &[f32; NS], green: f32, dry: f32, wet: f32, vk: f32, stage: Option<usize>) -> Leaf {
    let sp = pick(r, mix); let s = &SPECIES[sp]; let var = (r.f() < s.alt) as usize;
    let stage = stage.unwrap_or_else(|| { let q = r.f(); let gr = green; if q < gr { 0 } else { let t = (q - gr) / (1.0 - gr).max(1e-3); let d = dry; if t < 0.5 * (1.0 - d) { 1 } else if t < 1.0 - 0.75 * d * d { 2 } else { 3 } } });
    let k = r.r(0.72, 1.14) * if stage >= 3 { 0.93 } else { 1.0 }; let (l, w) = s.size[var]; let curl = clamp(s.curl_at(stage) * r.r(0.4, 1.5) * (1.0 - 0.75 * wet), 0.0, 1.0);
    let mut f = Leaf { len: l * k, wid: w * k * r.r(0.9, 1.08), sp: sp as u8, var: var as u8, stage: stage as u8, curl, seed: r.f(), st: St::Air, ..NONE };
    // the room it takes in a heap: its area by how loosely it lies (curled leaves stack high)
    f.vol = f.len * f.wid * 0.6 * (0.0035 + 0.022 * curl * f.wid.sqrt() * 4.0 * 0.8).min(0.02) * vk; refit(wet, &mut f); f
}
/// what lifts it also spins it
pub fn kick(l: &mut Leaf, r: &mut Rng, k: f32) { let (r1, r2, r3, r4) = (r.f(), r.s(), r.s(), r.s()); l.p.y += 0.006; let q = k.sqrt(); l.v = l.v + v3(r2 * 0.2 * q, 0.25 + 0.62 * r1 * q, r3 * 0.2 * q); l.w = v3(r2, r4, r3) * (4.0 + 3.0 * q); }
/// a thin plate in the air (u, v along the ground, k its turbulence) for dt: fluttering, or over and over
pub fn drive(l: &mut Leaf, time: f32, dt: f32, u: f32, v: f32, k: f32) {
    let q = k.sqrt(); let (t, s) = (time, l.seed * 97.0); let p0 = l.p; let nn = |a: f32| noise(t * 3.1 + s + a, p0.x * 1.7 + a + p0.z * 1.3, 21) * 2.0 - 1.0;
    let air = v3(u + nn(0.0) * q * 0.45, (nn(31.0) * 0.72 + 0.30) * q * ss(2.4, 0.4, l.p.y).max(0.1), v + nn(57.0) * q * 0.45);
    let rel = air - l.v; let sp = rel.len(); let n = l.q.rot(v3(0.0, 1.0, 0.0)); let vn = rel.dot(n); let vt = rel - n * vn; let b = 0.6 / l.sig;
    // a thin plate in moving air: it resists across itself far more than along itself
    let kn = b * 1.5 * sp * dt; let kt = b * 0.14 * sp * dt; l.v = l.v + n * (vn * kn / (1.0 + kn)) + vt * (kt / (1.0 + kt)); l.v.y -= 9.81 * dt;
    // the push sits ahead of its middle, so it pitches: flutter, or over and over
    let vtl = vt.len(); if vtl > 1e-3 { let lead = vt * (-1.0 / vtl); let ll = mix(l.wid, l.len, lead.dot(l.q.rot(v3(0.0, 0.0, 1.0))).abs()).max(0.02); let arm = 0.13 * (vtl / sp.max(0.01)); let f = b * 1.5 * sp * vn; let tq = lead.cross(n) * (f * arm * 12.0 / ll); l.w = l.w + tq * dt; }
    let wl = l.w.len(); let damp = 1.0 + dt * (0.9 * b * l.len * wl * 0.5 + 1.2); l.w = l.w * (1.0 / damp); let wl = wl / damp; if wl > 30.0 { l.w = l.w * (30.0 / wl); }
    l.w = l.w + v3(nn(7.0), nn(13.0), nn(19.0)) * (dt * 14.0 * (0.3 + q * 0.4)); let wl = l.w.len(); if wl > 1e-4 { l.q = Q::axis(l.w * (1.0 / wl), wl * dt).mul(l.q).norm(); }
}
/// the part of a flight with the ground under it (top gy, the leaf half deep into it, its up n): it drags, flattens and rolls. Returns its speed along the ground
pub fn scrape(l: &mut Leaf, gy: f32, half: f32, n: V3, wet: f32, dt: f32) -> f32 {
    l.p.y = l.p.y.max(mix(l.p.y, gy + half, 0.5)).max(gy + 0.002); if l.v.y < 0.0 { l.v.y *= -0.08; }
    let hs = l.v.x.hypot(l.v.z); let dec = (0.5 + 0.8 * wet) * 9.81 * dt * 0.8; let f = if hs > dec { (hs - dec) / hs } else { 0.0 }; l.v.x *= f; l.v.z *= f;
    let up = if n.y >= 0.0 { v3(0.0, 1.0, 0.0) } else { v3(0.0, -1.0, 0.0) }; l.w = l.w * (1.0 - 6.0 * dt).max(0.0) + n.cross(up) * (60.0 * dt);
    if hs > 0.4 { let ax = v3(l.v.z / hs, 0.0, -l.v.x / hs); l.w = l.w + ax * (hs * 14.0 * dt * (0.3 + l.curl)); }
    hs * f
}
/// slow enough, flat enough and in air weak enough to lie where it is
pub fn stays(l: &Leaf, hsf: f32, tilt: f32, u: f32, v: f32, k: f32) -> bool { let w2 = u * u + v * v + k * 0.35; let u2 = l.ut * l.ut; ((hsf < 0.3 && w2 < u2 * 0.85) || (hsf < 0.14 && w2 < u2 * 1.3)) && l.t > 0.12 && tilt < 0.85 }
/// the air on a lying leaf (its speed squared) against what moves it: over 1 it goes
pub fn lift(l: &Leaf, w2: f32) -> f32 { let ut = l.ut * (0.82 + 0.4 * l.seed) * if l.lean { 1.25 } else { 1.0 }; w2.sqrt() / ut }
/// the cheap flight, for leaves too far off for the other to be told from it
pub fn puff(l: &mut Leaf, t: f32, dt: f32) { l.t += dt; let dr = 1.0 / (1.0 + dt * 1.5); l.v.x *= dr; l.v.z *= dr; l.v.y = (l.v.y - 3.3 * dt).max(-1.1 - 0.5 * l.seed); l.p = l.p + l.v * dt + v3((t * 7.0 + l.seed * 60.0).sin() * 0.5 * dt, 0.0, (t * 5.0 + l.seed * 90.0).cos() * 0.5 * dt); let wl = l.w.len(); l.q = Q::axis(l.w * (1.0 / wl.max(1e-3)), wl * dt).mul(l.q).norm(); }
/// how a leaf turned q lies on ground leaning (nx, nz), either face up, its heading kept
pub fn lie(q: Q, up: bool, nx: f32, nz: f32) -> Q { let mut n = v3(nx, 1.0, nz).norm(); if !up { n = n * -1.0; } let fwd = q.rot(v3(0.0, 0.0, 1.0)); let f = (fwd - n * fwd.dot(n)).norm(); let r = n.cross(f); basis(r, n, f) }
