//! What is drawn of the leaves, and how: rungs by size on the screen. 0 the curled sheet, 1 a folded one, 2 a flat card.
//! Past `reach` no leaf is drawn singly: as leaves thin out (each shrinks away in its own turn, those left a little
//! larger), the heap's sheet rises to take their place, so nothing is seen to go. The count has a cap: over it the reach
//! draws in by itself. Segments out of view cost one test.
use crate::leaf::*; use crate::math::*; use crate::sim::*; use crate::species::*; use crate::world::*;
pub const RUNGS: usize = 3;
/// pixels long on the screen at which a leaf goes down a rung
pub const PX: [f32; 2] = [52.0, 15.0];
pub struct Eye { pub vp: [f32; 16], pub p: V3, pub fpx: f32 }
#[derive(Default, Clone, Copy)]
pub struct Counts { pub n: [usize; RUNGS], pub tiles: [usize; 3], pub seen: usize }
pub fn in_view(m: &[f32; 16], a: V3, b: V3) -> bool {
    let mut out = [0u8; 5]; for k in 0..8 { let p = v3(if k & 1 > 0 { b.x } else { a.x }, if k & 2 > 0 { b.y } else { a.y }, if k & 4 > 0 { b.z } else { a.z });
        let c = |r: usize| m[r] * p.x + m[4 + r] * p.y + m[8 + r] * p.z + m[12 + r]; let (x, y, w) = (c(0), c(1), c(3)); out[0] += (x < -w) as u8; out[1] += (x > w) as u8; out[2] += (y < -w) as u8; out[3] += (y > w) as u8; out[4] += (w < 0.01) as u8; }
    out.iter().all(|&o| o < 8)
}
/// how much of the leaves is left at a distance (the heap's shader works out the same)
pub fn left(d: f32, reach: f32) -> f32 { 1.0 - ss(reach * 0.4, reach, d) }
/// its picture in the atlas
pub fn layer(l: &Leaf) -> f32 { ((l.sp as usize * 2 + l.var as usize) * STAGES + l.stage as usize) as f32 }
/// the share of the reach to draw to, with f of the cap drawn
pub fn refit_reach(fit: f32, f: f32) -> f32 { clamp(fit * if f > 1.0 { 0.94 } else if f < 0.9 { 1.015 } else { 1.0 }, 0.12, 1.0) }
/// the rung a leaf at d (m) is drawn at and how much larger, or none: it has thinned out, or is under a pixel
pub fn rung(l: &Leaf, air: bool, sh: f32, d: f32, reach: f32, fpx: f32, full: bool) -> Option<(usize, f32)> {
    let h = (l.seed * 7919.13).fract(); let px = l.len * fpx / d; let mut z = sh;
        if full { if d > 130.0 { return None; } } else if !air { let k = left(d, reach); if h >= k { return None; } z *= ss(0.0, 0.14, k - h) * (1.0 + 0.45 * (1.0 - k)); } else if d > 90.0 { return None; } else { z *= (1.0 + d * 0.012).min(1.7); }
        if px < 1.2 && !full { return None; }
        // each leaf has its own line, a fifth either way, so no line is seen across the street
        let j = 0.8 + 0.4 * (l.seed * 331.7).fract(); let r = if full { 0 } else if px > PX[0] * j { 0 } else if px > PX[1] * j { 1 } else { 2 };
    Some((r, z))
}
pub fn pack(s: &mut Sim, e: &Eye, out: &mut [Vec<f32>; RUNGS], tiles: &mut [Vec<f32>; 3]) -> Counts {
    let mut c = Counts::default(); let full = s.pr.full; let reach = if full { 400.0 } else { s.pr.reach * s.fit }; for v in out.iter_mut() { v.clear(); } for v in tiles.iter_mut() { v.clear(); }
    let cap = s.pr.cap; let (wet, ex) = (s.pr.wet, e.p); let mut made = 0;
    let mut put = |l: &Leaf, air: bool, sh: f32| {
        let d = l.p - ex; let d = d.len().max(0.05); let Some((r, z)) = rung(l, air, sh, d, reach, e.fpx, full) else { return };
        out[r].extend_from_slice(&[l.p.x, l.p.y, l.p.z, layer(l), l.q.0, l.q.1, l.q.2, l.q.3, l.len * z, l.wid * z, l.curl, l.seed, l.ao, if l.stage == 4 { 1.0 } else { wet }, l.fl, if air { 1.0 } else { 0.0 }]); };
    // the nearest segments not yet laid are laid, a few a frame
    let near = seg(ex.x) as i32; let rs = (reach / SEG) as i32 + 1;
    let draws = s.pr.budget > 0;
    if draws { for k in 0..=rs { for q in [near - k, near + k] { if q >= 0 && (q as usize) < NS_ && !s.laid[q as usize] && made < 3 { let q = q as usize; if q < s.win || q >= s.win + WIN || !s.pr.live { s.lay_seg(q); made += 1; } } } } }
    for k in 0..NS_ { let (a, b) = (X0 + k as f32 * SEG, X0 + (k + 1) as f32 * SEG); let dx = (a - ex.x).max(ex.x - b).max(0.0);
        if draws && dx < reach && !s.still[k].is_empty() && in_view(&e.vp, v3(a, 0.0, -3.6), v3(b, 0.7, 5.0)) { c.seen += 1; for l in &s.still[k] { if !l.hid { put(l, false, 1.0); } } } }
    if s.pr.live { for l in &s.l { if l.st != St::Free && !l.hid { put(l, l.st == St::Air, 1.0); } } }
    for p in &s.puff { put(&p.l, true, if p.land > 0.0 { 1.0 - ss(0.3, 0.9, p.land) } else { ss(0.0, 0.1, p.l.t) }); }
    // the heap's sheet in tiles of two segments, finer near
    for k in (0..NS_).step_by(2) { let (a, b) = (X0 + k as f32 * SEG, X0 + (k + 2) as f32 * SEG); let dx = (a - ex.x).max(ex.x - b).max(0.0); let d = dx.hypot((ex.y - 0.2).max(0.0)); if d > s.pr.heap || !in_view(&e.vp, v3(a, 0.0, -3.6), v3(b, 0.7, 3.0)) { continue; } tiles[if full || d < 5.0 { 0 } else if d < 20.0 { 1 } else { 2 }].push(a); }
    if !full { let n: usize = out.iter().map(|v| v.len() / 16).sum(); let f = n as f32 / cap.max(1) as f32; s.fit = refit_reach(s.fit, f); }
    for r in 0..RUNGS { c.n[r] = out[r].len() / 16; } for r in 0..3 { c.tiles[r] = tiles[r].len(); } c
}
