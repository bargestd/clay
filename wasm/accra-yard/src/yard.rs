//! A workshop's yard: 13 m along the road by 9.4 m back from it. x runs along the road, y up, the road on the -z side. On the
//! left the bay under its shed, which a vehicle drives into nose first; on the right, at the back, the container or kiosk
//! the kit already has (src/services/draw.ts sets it there); before it what the trade needs. Four trades, one model each.
use crate::mesh::{layer::*, *};
use crate::parts::*;

pub const W: f32 = 13.0;
pub const D: f32 = 9.4;
/// the bay: the middle of where a vehicle stands, how wide it is clear, and how deep
pub const BAY: [f32; 4] = [-3.5, 0.75, 4.7, 7.0];
pub const VULCANIZER: usize = 0;
pub const SPRAYING: usize = 1;
pub const WASH: usize = 2;
pub const ENGINE: usize = 3;
pub const KINDS: usize = 4;
/// the shop at the back: its middle and half its size, and how high (what stands there is the kit's: the far form has a box of this size)
pub const SHOP: [[f32; 5]; KINDS] = [[3.6, 3.25, 1.25, 0.95, 2.5], [3.3, 3.1, 3.03, 1.22, 2.75], [3.3, 3.1, 3.03, 1.22, 2.75], [3.3, 3.1, 3.03, 1.22, 2.75]];
/// the sign over the bay: its middle, as wide and high as this (the sign's own model: signs())
pub const SIGN: [f32; 5] = [-3.5, 3.86, -3.06, 4.4, 1.1];
/// the one on two posts at the yard's corner, across the road's own line so that who drives by reads it
pub const POLE_SIGN: [f32; 5] = [6.0, 2.6, -3.55, 2.0, 0.5];

const XL: f32 = -6.06;
const XR: f32 = -0.94;
const ZF: f32 = -2.62;
const ZB: f32 = 4.22;
const HF: f32 = 4.42;
const HB: f32 = 3.72;
fn roof_y(z: f32) -> f32 { HF + (HB - HF) * (z - ZF) / (ZB - ZF) }

/// the brown a zinc sheet goes to. The rust's own scan is flat, and its blotches come round again every metre: a sheet that has gone is the same zinc, browner
/// towards its lower end and where the next sheet laps it, each by its own amount
const RUSTED: u32 = 0xa56b47;
fn mix(a: u32, b: u32, k: f32) -> u32 { let k = k.clamp(0.0, 1.0); [16, 8, 0].iter().fold(0, |o, &s| { let (x, y) = (((a >> s) & 255) as f32, ((b >> s) & 255) as f32); o | (((x + (y - x) * k) as u32) << s) }) }
/// one sheet from its low end (corners 0, 1) to its high end (3, 2), in lengths, browner downwards: `q` seen from its front, `both` its back as well
fn sheet(m: &mut Mesh, q: [V; 4], s: S, k: u32, near: bool, both: f32) {
    if !near || s.layer != GALVANISED { m.quad(q, s); if both > 0.0 { m.quad([q[1], q[0], q[3], q[2]].map(|p| add(p, [0.0, -both, 0.0])), S { tint: shade(s.tint, 0.8), ..s }); } return; }
    let gone = s.tint & 255 < 0x70; let from = [rnd(k + 11), rnd(k + 23)]; const N: usize = 3; let long = dot(sub(q[3], q[0]), sub(q[3], q[0])).sqrt();
    let at = |t: f32, r: usize| { let (a, b) = if r == 0 { (q[0], q[3]) } else { (q[1], q[2]) }; add(a, mul(sub(b, a), t)) };
    let tint = |i: usize, r: usize| { let t = i as f32 / N as f32; let n = rnd(k * 31 + (i * 2 + r) as u32 + 5); if gone { mix(s.tint, 0xb9b0a4, t * 0.55 * n + 0.35 * (n - 0.5)) } else { mix(s.tint, RUSTED, (0.85 - t * 1.9).max(0.0) * n + 0.1 * n) } };
    for i in 0..N {
        let (a, b) = (i as f32 / N as f32, (i + 1) as f32 / N as f32); let p = [at(a, 0), at(a, 1), at(b, 1), at(b, 0)]; let c = [tint(i, 0), tint(i, 1), tint(i + 1, 1), tint(i + 1, 0)]; let o = [from[0], from[1] - a * long / TILE[s.layer as usize]];
        m.quad_tints(p, s, c, o);
        if both > 0.0 { m.quad_tints([p[1], p[0], p[3], p[2]].map(|v| add(v, [0.0, -both, 0.0])), s, [c[1], c[0], c[3], c[2]].map(|t| shade(t, 0.8)), o); }
    }
}

struct Look { post: S, post_w: f32, round: bool, beam: S, roof: [S; 3], wall: [S; 2] }
fn look(kind: usize) -> Look {
    let zinc = raw(GALVANISED, 0xe9ebea); let old = raw(GALVANISED, 0xb9b0a4); let rust = raw(GALVANISED, RUSTED);
    match kind {
        VULCANIZER => Look { post: raw(TIMBER, 0xcdbfae), post_w: 0.13, round: true, beam: raw(TIMBER, 0xbfb09e), roof: [old, rust, zinc], wall: [rust, old] },
        SPRAYING => Look { post: painted(STEEL_RUSTY, 0x2c5c8e), post_w: 0.1, round: false, beam: painted(STEEL_RUSTY, 0x2c5c8e), roof: [zinc, zinc, old], wall: [painted(SHEET, 0xe6e8e6), painted(SHEET, 0xd9dcda)] },
        WASH => Look { post: raw(CONCRETE, 0xe6e4de), post_w: 0.24, round: false, beam: painted(STEEL_PAINT, 0xdfe3e4), roof: [painted(SHEET, 0x2b6fb0), painted(SHEET, 0x2f76b8), painted(SHEET, 0x2867a6)], wall: [raw(CONCRETE, 0xf2f0ea), raw(CONCRETE, 0xf2f0ea)] },
        _ => Look { post: painted(STEEL_RUSTY, 0x6b2f22), post_w: 0.12, round: false, beam: painted(STEEL_RUSTY, 0x6b2f22), roof: [old, zinc, rust], wall: [old, rust] },
    }
}

/// the slab in six castings, each with its own piece of the concrete, what has been spilt on it, the painted bay, its lip to the road
fn slab(m: &mut Mesh, kind: usize, near: bool) {
    let (w, d) = (W - 0.5, D - 0.5);
    let base = match kind { WASH => 0x9c9d98, SPRAYING => 0x979389, ENGINE => 0x7d786f, _ => 0x898174 };
    let dark = |x: f32, z: f32| -> f32 {
        // (oil and water where the vehicles stand and where the work is done)
        let bay = (1.0 - ((x - BAY[0]) / 2.6).powi(2) - ((z - 0.8) / 3.6).powi(2)).max(0.0);
        let work = (1.0 - ((x - 3.2) / 2.4).powi(2) - ((z + 0.9) / 1.9).powi(2)).max(0.0);
        // (and in no order: what was spilt once and trodden about. Two sizes of it, each fixed to its own spot)
        let spot = |s: f32, k: u32| { let (a, b) = (x / s + 40.0, z / s + 40.0); let (i, j, u, v) = (a.floor(), b.floor(), a.fract(), b.fract()); let r = |i: f32, j: f32| rnd(k + kind as u32 * 977 + i as u32 * 131 + j as u32 * 17); let (u, v) = (u * u * (3.0 - 2.0 * u), v * v * (3.0 - 2.0 * v)); (r(i, j) * (1.0 - u) + r(i + 1.0, j) * u) * (1.0 - v) + (r(i, j + 1.0) * (1.0 - u) + r(i + 1.0, j + 1.0) * u) * v };
        let old = ((spot(2.3, 1) - 0.5) * 1.6).max(0.0) + ((spot(0.8, 2) - 0.62) * 1.8).max(0.0); let (bay, work) = (bay.sqrt(), work.sqrt());
        (1.0 - match kind { WASH => 0.3 * bay + 0.08 * work + 0.34 * old, ENGINE => 0.26 * bay + 0.34 * work + 0.95 * old, VULCANIZER => 0.2 * bay + 0.22 * work + 0.8 * old, _ => 0.1 * bay + 0.12 * work + 0.45 * old }).max(0.28)
    };
    let (nx, nz) = if near { (3, 2) } else { (1, 1) };
    for i in 0..nx {
        for j in 0..nz {
            let g = if near { 0.018 } else { 0.0 };
            let (x0, x1) = (-w / 2.0 + w * i as f32 / nx as f32 + g, -w / 2.0 + w * (i + 1) as f32 / nx as f32 - g);
            let (z0, z1) = (-d / 2.0 + d * j as f32 / nz as f32 + g, -d / 2.0 + d * (j + 1) as f32 / nz as f32 - g);
            let tone = 0.94 + 0.1 * rnd((kind * 10 + i * 2 + j) as u32 + 7); let from = [rnd((i * 7 + j * 3 + kind) as u32 + 40), rnd((i * 5 + j * 11 + kind) as u32 + 90)];
            let n = if near { 7 } else { 2 };
            let turn = near && (i + j) % 2 == 1;
            for a in 0..n {
                for b in 0..n {
                    let f = |k: usize, lo: f32, hi: f32| lo + (hi - lo) * k as f32 / n as f32;
                    let (xa, xb, za, zb) = (f(a, x0, x1), f(a + 1, x0, x1), f(b, z0, z1), f(b + 1, z0, z1));
                    let q = [[xa, 0.0, zb], [xb, 0.0, zb], [xb, 0.0, za], [xa, 0.0, za]];
                    let c = q.map(|p| shade(base, tone * dark(p[0], p[2])));
                    // (the texture runs on over a casting's own pieces, and the other way round on the next)
                    if turn { let o = [from[0] - (zb - z0) / 2.0, from[1] + (xa - x0) / 2.0]; m.quad_tints([q[1], q[2], q[3], q[0]], raw(CONCRETE, base), [c[1], c[2], c[3], c[0]], [o[0], o[1] + (xb - xa) / 2.0]); } else { m.quad_tints(q, raw(CONCRETE, base), c, [from[0] + (xa - x0) / 2.0, from[1] + (zb - z0) / 2.0]); }
                }
            }
            if near { let s = raw(CONCRETE, 0x4a4843); m.quad([[x0 - g, -0.006, z1 + g], [x1 + g, -0.006, z1 + g], [x1 + g, -0.006, z0 - g], [x0 - g, -0.006, z0 - g]], s); }
        }
    }
    // the sides, down into the ground; the front runs down to the footway
    let (x, z, s) = (w / 2.0, d / 2.0, raw(CONCRETE, shade(base, 0.8)));
    m.quad([[-x, -0.55, z], [x, -0.55, z], [x, 0.0, z], [-x, 0.0, z]], s);
    m.quad([[-x, -0.55, -z], [-x, -0.55, z], [-x, 0.0, z], [-x, 0.0, -z]], s);
    m.quad([[x, -0.55, z], [x, -0.55, -z], [x, 0.0, -z], [x, 0.0, z]], s);
    m.quad([[-x, 0.0, -z], [x, 0.0, -z], [x, -0.14, -z - 0.7], [-x, -0.14, -z - 0.7]], raw(CONCRETE, shade(base, 0.9)));
    m.quad([[x, -0.55, -z - 0.7], [-x, -0.55, -z - 0.7], [-x, -0.14, -z - 0.7], [x, -0.14, -z - 0.7]], s);
    for (q, k) in [(-x, 1.0f32), (x, -1.0)] { let p = [[q, -0.55, -z - 0.7], [q, -0.55, -z], [q, 0.0, -z], [q, -0.14, -z - 0.7]]; m.quad(if k > 0.0 { p } else { [p[1], p[0], p[3], p[2]] }, s); }
    if !near { return; }
    // the bay's lines, worn: each in short lengths, some of them gone
    let yellow = painted(STEEL_RUSTY, 0xd9a520);
    let (bx, hw) = (BAY[0], 1.95);
    for side in [-hw, hw] {
        for k in 0..11 {
            let (za, zb) = (-3.9 + k as f32 * 0.62, -3.9 + (k + 1) as f32 * 0.62); let r = rnd((kind * 50 + k) as u32 + if side > 0.0 { 300 } else { 200 });
            if r < 0.16 { continue; }
            let s = S { tint: shade(0xe0ab22, 0.72 + 0.3 * r), ..yellow }; let x = bx + side;
            m.quad([[x - 0.055, 0.004, zb], [x + 0.055, 0.004, zb], [x + 0.055, 0.004, za], [x - 0.055, 0.004, za]], s);
        }
    }
    for k in 0..6 { let (xa, xb) = (bx - hw + k as f32 * 0.65, bx - hw + (k + 1) as f32 * 0.65); m.quad([[xa, 0.004, 2.98], [xb, 0.004, 2.98], [xb, 0.004, 2.87], [xa, 0.004, 2.87]], S { tint: shade(0xe0ab22, 0.75 + 0.25 * rnd(k + 400)), ..yellow }); }
    // the stop a wheel meets
    for x in [bx - 0.85, bx + 0.85] { m.bo(at(x, 0.0, 3.1, 0.0), 0.75, 0.11, 0.16, painted(STEEL_RUSTY, 0xd9a520)); }
}

/// sheets side by side from the origin along x, standing h high, seen from both sides
fn sheets(m: &mut Mesh, a: At, w: f32, h: f32, s: [S; 2], k: u32, near: bool) {
    let n = if near { (w / 0.88).round().max(1.0) as usize } else { 1 };
    m.within(a, |m| {
        for i in 0..n {
            let (x0, x1) = (w * i as f32 / n as f32 - if near { 0.03 } else { 0.0 }, w * (i + 1) as f32 / n as f32);
            let r = rnd(k + i as u32); let c = s[if r > 0.72 { 1 } else { 0 }]; let c = S { tint: shade(c.tint, 0.84 + 0.2 * rnd(k + 90 + i as u32)), ..c };
            let (t, z) = (h - if near { 0.07 * r } else { 0.0 }, if near { (i % 2) as f32 * 0.008 } else { 0.0 });
            sheet(m, [[x1, 0.0, z], [x0, 0.0, z], [x0, t, z], [x1, t, z]], c, k + 7 * i as u32, near, 0.0);
            sheet(m, [[x0, 0.0, z + 0.004], [x1, 0.0, z + 0.004], [x1, t, z + 0.004], [x0, t, z + 0.004]], c, k + 7 * i as u32, near, 0.0);
        }
    });
}

/// the booth's back wall as `sheets` makes it, its face in small pieces whose corners have the colour of what has been sprayed there over the years: strongest in the middle of each try, gone
/// at its edge. The face is one sheet still, so a patch has no edge but where the paint ends
fn tried(m: &mut Mesh, a: At, w: f32, h: f32, s: [S; 2], k: u32) {
    let cs = [0xb8322au32, 0x2b5fa8, 0x3a3f45, 0xd9a520, 0x2f6b4a]; let n = (w / 0.88).round() as usize;
    let spots: Vec<(f32, f32, f32, u32)> = (0..15u32).map(|k| (0.35 + (w - 0.7) * (k as f32 + 0.9 * rnd(k + 20)) / 15.0, 0.45 + 1.6 * rnd(k + 40), 0.2 + 0.42 * rnd(k + 60) * rnd(k + 61), cs[(k * 3 % 5) as usize])).collect();
    m.within(a, |m| for i in 0..n {
        let (x0, x1) = (w * i as f32 / n as f32 - 0.03, w * (i + 1) as f32 / n as f32); let r = rnd(k + i as u32); let c = s[if r > 0.72 { 1 } else { 0 }]; let base = shade(c.tint, 0.84 + 0.2 * rnd(k + 90 + i as u32));
        let (t, z) = (h - 0.07 * r, (i % 2) as f32 * 0.008); let tile = TILE[c.layer as usize]; let o = [rnd(k + i as u32 * 3), rnd(k + i as u32 * 5)];
        const C: usize = 6; const R: usize = 15; let x = |a: usize| x1 + (x0 - x1) * a as f32 / C as f32; let y = |b: usize| if b == R + 1 { t } else { 2.5 * b as f32 / R as f32 };
        let tint = |a: usize, b: usize| { let (px, py) = (x(a), y(b)); let mut q = base; for (j, &(sx, sy, sr, sc)) in spots.iter().enumerate() {
            let (dx, dy) = (px - sx, (py - sy) * (1.0 + 0.3 * rnd(j as u32 + 90))); let d = (dx * dx + dy * dy).sqrt() / (sr * (0.85 + 0.3 * rnd((a * 31 + b * 7 + i * 13) as u32 + 400))); let v = (1.0 - d * d).clamp(0.0, 1.0); q = mix(q, sc, (0.3 + 0.32 * rnd(j as u32 + 77)) * v); } q };
        for b in 0..=R { for a in 0..C { let p = |a: usize, b: usize| [x(a), y(b), z]; m.quad_tints([p(a, b), p(a + 1, b), p(a + 1, b + 1), p(a, b + 1)], c, [tint(a, b), tint(a + 1, b), tint(a + 1, b + 1), tint(a, b + 1)], [o[0] + (x1 - x(a)) / tile, o[1] - y(b) / tile]); } }
        m.quad([[x0, 0.0, z + 0.004], [x1, 0.0, z + 0.004], [x1, t, z + 0.004], [x0, t, z + 0.004]], S { tint: base, ..c });
    });
}

/// the middles of the shed's two tubes (x, up, z), hung under its purlins
pub const LAMPS: [[f32; 3]; 2] = [[(XL + XR) / 2.0, 4.11, -0.75], [(XL + XR) / 2.0, 3.80, 2.3]];
fn shed(m: &mut Mesh, kind: usize, near: bool) {
    let l = look(kind); let w = l.post_w;
    for x in [XL, XR] {
        for z in [ZF, (ZF + ZB) / 2.0, ZB] {
            let h = roof_y(z) - 0.16;
            if l.round && near { m.rod([x, -0.3, z], [x + (rnd((z * 9.0) as i32 as u32) - 0.5) * 0.06, h, z], w / 2.0, 8, l.post); } else { m.bo(at(x, -0.3, z, 0.0), w, h + 0.3, w, l.post); }
            if near && kind == WASH { m.bo(at(x, 0.0, z, 0.0), w + 0.012, 0.9, w + 0.012, painted(STEEL_RUSTY, 0x2b6fb0)); }
            // (a knee from post to beam)
            if near && kind != WASH { let d = if z > 0.0 && z > 3.0 { -1.0 } else { 1.0 }; m.beam([x, h - 0.6, z], [x, h - 0.02, z + 0.55 * d], 0.05, 0.05, l.beam); }
        }
        m.beam([x, roof_y(ZF - 0.34) - 0.09, ZF - 0.34], [x, roof_y(ZB + 0.3) - 0.09, ZB + 0.3], 0.07, 0.14, l.beam);
    }
    let rows = if near { 6 } else { 0 };
    for k in 0..rows { let z = ZF - 0.28 + (ZB - ZF + 0.5) * k as f32 / (rows - 1) as f32; m.beam([XL - 0.24, roof_y(z) - 0.02, z], [XR + 0.24, roof_y(z) - 0.02, z], 0.05, 0.05, l.beam); }
    // the roof: sheets in two courses, the upper over the lower, a few of them newer or older than the rest
    let (x0, x1, z0, z1) = (XL - 0.3, XR + 0.3, ZF - 0.42, ZB + 0.38);
    let (nx, nz) = if near { (7, 2) } else { (1, 1) };
    for j in 0..nz {
        for i in 0..nx {
            let r = rnd((kind * 100 + i * 9 + j * 31) as u32 + 5);
            let s = l.roof[if r < 0.6 { 0 } else if r < 0.82 { 1 } else { 2 }]; let s = S { tint: shade(s.tint, 0.86 + 0.18 * rnd((i * 17 + j * 3 + kind * 7) as u32 + 60)), ..s };
            let (xa, xb) = (x0 + (x1 - x0) * i as f32 / nx as f32 - if near { 0.03 } else { 0.0 }, x0 + (x1 - x0) * (i + 1) as f32 / nx as f32 + if near { 0.03 } else { 0.0 });
            let (za, zb) = (z0 + (z1 - z0) * j as f32 / nz as f32, z0 + (z1 - z0) * (j + 1) as f32 / nz as f32 + if near && j == 0 { 0.18 } else { 0.0 });
            let up = if near { 0.03 + if j == 0 { 0.014 } else { 0.0 } + (i % 2) as f32 * 0.006 } else { 0.03 };
            let y = |z: f32| roof_y(z) + up;
            sheet(m, [[xa, y(zb), zb], [xb, y(zb), zb], [xb, y(za), za], [xa, y(za), za]], s, (kind * 1000 + i * 40 + j * 7) as u32, near, 0.005);
        }
    }
    if near { m.beam([x0, roof_y(z1) + 0.0, z1 - 0.02], [x1, roof_y(z1) + 0.0, z1 - 0.02], 0.1, 0.09, raw(GALVANISED, 0xcfd2d2)); }
    // two tubes under the roof, for the night
    for p in LAMPS { if near { m.bo(at(p[0], p[1], p[2], 0.0), 1.26, 0.045, 0.09, painted(PLASTIC, 0xe9ebea)); } m.bo(at(p[0], p[1] - 0.032, p[2], 0.0), 1.18, 0.03, 0.03, S { glow: 1.0, ..painted(PLASTIC, 0xf2f6ff) }); }
    // the walls: at the back, and for the sprayer at the left
    match kind {
        WASH => {
            // rendered walls, blue to the knee and white over it, a pier between every two pieces: no piece is as long as the scan's own tile, so its marks are never seen twice
            let blue = raw(CONCRETE, 0x5f93c4); let pier = raw(CONCRETE, 0xe0dfd9);
            for x in [XL + 0.02, XR - 0.02] {
                let n = if near { 4 } else { 1 }; let d = (ZB - ZF - 0.2) / n as f32;
                for i in 0..n { let z = ZF + 0.1 + d * (i as f32 + 0.5); m.bo(at(x, 0.0, z, 0.0), 0.15, 0.85, d, blue); }
                if near { for i in [1, 3] { m.bo(at(x, 0.0, ZF + 0.1 + d * i as f32, 0.0), 0.2, 0.86, 0.22, pier); } m.bo(at(x, 0.85, (ZF + ZB) / 2.0, 0.0), 0.19, 0.05, ZB - ZF - 0.2, pier); }
            }
            let n = if near { 3 } else { 1 }; let w = (XR - XL - 0.2) / n as f32;
            for i in 0..n { let x = XL + 0.1 + w * (i as f32 + 0.5); m.bo(at(x, 0.0, ZB, 0.0), w, 0.85, 0.15, blue); m.bo(at(x, 0.85, ZB, 0.0), w, 1.45, 0.15, l.wall[1]); }
            if near { for i in 1..n { m.bo(at(XL + 0.1 + w * i as f32, 0.0, ZB, 0.0), 0.24, 2.32, 0.21, pier); } m.bo(at((XL + XR) / 2.0, 2.3, ZB, 0.0), XR - XL - 0.2, 0.06, 0.21, pier); }
        }
        SPRAYING => {
            let (a, w) = (at(XL + 0.06, 0.02, ZB + 0.05, 0.0), XR - XL - 0.12); if near { tried(m, a, w, 3.3, l.wall, 700); } else { sheets(m, a, w, 3.3, l.wall, 700, false); }
            // (open on the yard's side: how a colour looks is seen from there)
            sheets(m, at(XL - 0.06, 0.02, ZB, std::f32::consts::FRAC_PI_2), ZB - ZF - 0.3, 3.1, l.wall, 720, near);
        }
        _ => { sheets(m, at(XL + 0.06, 0.02, ZB + 0.06, 0.0), XR - XL - 0.12, if kind == ENGINE { 2.6 } else { 2.1 }, l.wall, 760 + kind as u32, near); if near { for y in [0.5, 1.8] { m.beam([XL, y, ZB + 0.03], [XR, y, ZB + 0.03], 0.04, 0.06, l.beam); } } }
    }
    // the board the sign is painted on, and its two posts at the corner
    let b = if kind == VULCANIZER { raw(PLYWOOD, 0xd8c9b2) } else { painted(STEEL_PAINT, 0xd9dcdc) };
    // (in four sheets, a rib over each join: no sheet is as long as its texture's tile, so none shows it twice)
    let (w, n) = (SIGN[3] + 0.06, if near { 4 } else { 1 });
    for i in 0..n {
        let k = w / n as f32;
        m.bo(at(SIGN[0] - w / 2.0 + k * (i as f32 + 0.5), SIGN[1] - SIGN[4] / 2.0 - 0.03, SIGN[2] + 0.035, 0.0), k, SIGN[4] + 0.06, 0.05, b);
    }
    if near { for x in [-w / 4.0, 0.0, w / 4.0] { m.beam([SIGN[0] + x, SIGN[1] - SIGN[4] / 2.0, SIGN[2] + 0.085], [SIGN[0] + x, SIGN[1] + SIGN[4] / 2.0, SIGN[2] + 0.085], 0.05, 0.04, l.beam); } }
    let p = POLE_SIGN;
    for z in [-0.88, 0.88] { m.beam([p[0], -0.3, p[2] + z], [p[0], p[1] + p[4] / 2.0 + 0.06, p[2] + z], 0.06, 0.06, l.beam); }
    m.bo(at(p[0], p[1] - p[4] / 2.0 - 0.02, p[2], 0.0), 0.03, p[4] + 0.04, p[3] + 0.04, b);
}

fn vulcanizer(m: &mut Mesh) {
    for (k, (x, z, n, r, w)) in [(1.35f32, 3.55f32, 5usize, 0.32f32, 0.21f32), (1.45, 2.8, 4, 0.31, 0.2), (5.55, 3.7, 4, 0.4, 0.26), (5.75, 2.75, 3, 0.33, 0.21), (-5.45, 3.75, 4, 0.31, 0.2)].into_iter().enumerate() { stack(m, x, z, n, r, w, k as u32 + 3); }
    // painted ones sunk in the ground: the yard's edge
    for k in 0..4 { let x = 1.2 + k as f32 * 1.12; standing_tyre(m, x, -4.1, std::f32::consts::FRAC_PI_2, 0.0, 0.32, 0.2, 0.3, painted(PLASTIC, if k % 2 == 0 { 0xe8e6de } else { 0xb8322a })); }
    compressor(m, at(2.1, 0.0, 1.2, 0.35), 0xb2281e);
    coil(m, 0.9, 0.35, 0.3, 0xc23a22, 5);
    m.hose(&[[1.55, 0.5, 1.15], [1.3, 0.1, 0.8], [1.15, 0.02, 0.5]], 0.013, 5, painted(PLASTIC, 0xc23a22));
    drum(m, 4.3, -0.6, 0x2f6b4a, true, Some(0.42));
    wheel(m, at(3.35, 0.0, -1.2, 0.0), 0.32, 0.2);
    standing_tyre(m, 5.1, -0.55, 0.4, 0.0, 0.31, 0.19, 0.0, raw(RUBBER, 0xffffff));
    form(m, at(4.9, 0.0, 1.45, 0.1), 1.5);
    jack(m, at(-5.25, 0.0, -0.6, 0.5));
    // one hung on a post: what is sold here
    m.within(At { o: [XR - 0.02, 2.2, ZF - 0.12], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, -1.0], z: [0.0, 1.0, 0.0] }, |m| tyre(m, at(0.0, 0.0, 0.0, 0.0), 0.32, 0.2, 16, true, raw(RUBBER, 0xffffff)));
}
fn spraying(m: &mut Mesh) {
    compressor(m, at(1.5, 0.0, 1.1, 0.2), 0x2b6fb0);
    coil(m, 0.55, -0.2, 0.34, 0xd9a520, 15);
    m.hose(&[[0.9, 0.5, 1.05], [0.6, 0.1, 0.5], [0.5, 0.02, 0.1]], 0.013, 5, painted(PLASTIC, 0xd9a520));
    // a bonnet across two trestles in its new colour, a door in primer against a stand, one still to do
    for x in [3.0, 4.3] { trestle(m, at(x, 0.0, -0.9, std::f32::consts::FRAC_PI_2), 1.15, 0.78); }
    bonnet_skin(m, At { o: [3.65, 0.86, -1.38], x: [1.0, 0.0, 0.0], y: [0.0, 0.0, 1.0], z: [0.0, -1.0, 0.0] }.then(at(0.0, 0.0, 0.0, 0.0)), S { metal: 0.25, ..painted(PLASTIC, 0xb01c1c) });
    door_skin(m, leant(5.65, 0.02, 0.3, -0.9, 0.16), painted(PLASTIC, 0x8d9296));
    door_skin(m, leant(5.95, 0.02, 1.25, -1.2, 0.18), painted(STEEL_PAINT, 0x2f6b4a));
    bench(m, at(3.5, 0.0, 1.35, 0.0), 1.9, 0.6, 0.86, raw(PLYWOOD, 0xcabca6));
    for k in 0..8u32 { let (x, r) = (2.72 + k as f32 * 0.22, 0.055 + 0.035 * rnd(k + 5)); tin(m, x, 0.86, 1.3 + 0.24 * (rnd(k + 15) - 0.5), r, r * 2.3, [0xb01c1c, 0x1f4f9c, 0xe9e7df, 0x1d1f22, 0xd9a520, 0x2f6b4a, 0x8d9296, 0x6a1f5c][k as usize]); }
    for k in 0..4u32 { tin(m, 2.9 + k as f32 * 0.33, 0.265, 1.35, 0.11, 0.25, [0x8d9296, 0xe9e7df, 0x1f4f9c, 0x1d1f22][k as usize]); }
    gun(m, at(4.3, 0.86, 1.25, 0.8));
    gun(m, At { o: [XL + 0.05, 1.25, 1.0], ..HERE }.then(at(0.0, 0.0, 0.0, -1.57)));
    // the strips that hang over the way in, drawn back to the wall's side
    for (x, s) in [(XL + 0.1, 1.0f32)] {
        for k in 0..6 { let (a, b) = (x + s * k as f32 * 0.09, x + s * (k as f32 * 0.09 + 0.1)); let z = ZF - 0.02 + 0.06 * (k % 2) as f32; let c = painted(FABRIC, if k % 2 == 0 { 0x6f93ad } else { 0x7ea3bd }); let (a, b) = if s > 0.0 { (a, b) } else { (b, a) }; m.quad([[b, 0.25, z], [a, 0.25, z], [a, 3.2, z], [b, 3.2, z]], c); m.quad([[a, 0.25, z + 0.004], [b, 0.25, z + 0.004], [b, 3.2, z + 0.004], [a, 3.2, z + 0.004]], c); }
    }
}
fn wash(m: &mut Mesh) {
    washer(m, at(1.1, 0.0, -0.4, -0.5));
    for (x, z, c, full) in [(-0.2f32, 1.25f32, 0x2b6fb0u32, true), (2.15, 0.75, 0xd33a22, true), (2.5, 1.05, 0xe0a91a, false)] { bucket(m, x, z, c, full); }
    coil(m, 0.3, -1.6, 0.4, 0x2f8a4c, 25);
    m.hose(&[[0.68, 0.02, -1.5], [1.9, 0.02, -1.35], [3.2, 0.02, -0.6], [4.25, 0.02, -0.35], [4.4, 0.35, -0.2]], 0.014, 5, painted(PLASTIC, 0x2f8a4c));
    drum(m, 2.9, 1.35, 0x2b6fb0, false, Some(0.86));
    form(m, at(3.9, 0.0, 1.35, 0.0), 1.4);
    // the gully across the way in, its grating
    m.bo(at(BAY[0], 0.0, -3.35, 0.0), 4.5, 0.006, 0.3, raw(STEEL, 0x3c3f42));
    for k in 0..22 { m.bo(at(BAY[0] - 2.15 + k as f32 * 0.205, 0.006, -3.35, 0.0), 0.05, 0.012, 0.28, raw(STEEL_RUSTY, 0x8b8782)); }
    // cloths drying on a line from the shed to a pole
    let (a, b) = ([XR + 0.1, 2.05, -2.45], [2.4f32, 2.05, -2.45]);
    m.beam([2.4, -0.2, -2.45], [2.4, 2.12, -2.45], 0.05, 0.05, painted(STEEL_RUSTY, 0xdfe3e4));
    m.hose(&[a, [0.7, 1.96, -2.45], b], 0.004, 4, BLACK);
    for k in 0..5u32 {
        let (x, w, h) = (-0.55 + k as f32 * 0.55, 0.4 + 0.08 * rnd(k + 3), 0.42 + 0.2 * rnd(k + 9)); let c = painted(FABRIC, [0xe0a91a, 0x6fa3c8, 0xd98a9a, 0xe8e6de, 0x7bb08a][k as usize]); let y = 1.99;
        m.quad([[x + w, y - h, -2.47], [x, y - h * 0.94, -2.47], [x, y, -2.45], [x + w, y, -2.45]], c); m.quad([[x, y - h * 0.94, -2.466], [x + w, y - h, -2.466], [x + w, y, -2.446], [x, y, -2.446]], c);
    }
}
fn engines(m: &mut Mesh) {
    gantry(m, at(3.3, 0.0, -1.0, 0.0), 2.3, 2.5);
    engine(m, at(3.3, 0.72, -1.0, 0.15));
    // (slung: two falls of chain from the hook to its ends)
    for x in [-0.22f32, 0.22] { m.rod([3.3, 1.26, -1.0], [3.3 + x, 1.22, -1.0 - x * 0.15], 0.009, 4, BARE); }
    engine(m, at(5.3, 0.3, 0.9, -0.4)); for x in [-0.17, 0.17] { m.within(at(5.3, 0.0, 0.9, -0.4), |m| m.bo(at(x, 0.0, 0.0, 0.0), 0.09, 0.3, 0.5, WOOD)); }
    bench(m, at(2.1, 0.0, 1.35, 0.0), 2.1, 0.62, 0.88, raw(TIMBER, 0xa39482));
    vice(m, at(1.35, 0.88, 1.18, 0.0));
    for (x, r, h) in [(1.9f32, 0.07f32, 0.16f32), (2.15, 0.05, 0.2), (2.4, 0.09, 0.07)] { m.lathe(at(x, 0.88, 1.38, 0.0), &[(r, 0.0), (r, h), (r * 0.5, h), (r * 0.5, h * 0.4)], 10, raw(RUST, 0xc8beb4), true); }
    m.bo(at(2.8, 0.88, 1.35, 0.3), 0.42, 0.2, 0.2, painted(STEEL_PAINT, 0xb02018)); m.bo(at(2.8, 1.08, 1.35, 0.3), 0.3, 0.03, 0.03, BARE);
    for (x, z, c, w) in [(0.1f32, 3.95f32, 0x1f4f9cu32, true), (0.72 - 1.0, 3.35, 0x8a2a1c, true), (6.05, -0.2, 0x2f6b4a, true)] { drum(m, x, z, c, w, None); }
    bottles(m, at(-0.35, 0.0, 1.9, -1.5));
    tools(m, at(-3.4, 1.0, ZB - 0.02, 0.0), 2.3, 0.95);
    jack(m, at(-1.5, 0.0, -1.7, -0.6));
    wheel(m, at(5.6, 0.0, -2.1, 0.0), 0.31, 0.2); wheel(m, at(5.57, 0.2, -2.13, 0.7), 0.31, 0.2);
    // batteries for charging
    for k in 0..3 { m.bo(at(-5.6, 0.0, 1.7 + k as f32 * 0.36, 0.05 * k as f32), 0.2, 0.2, 0.3, BLACK); m.bo(at(-5.6, 0.2, 1.7 + k as f32 * 0.36, 0.05 * k as f32), 0.18, 0.015, 0.28, painted(PLASTIC, [0xb8322a, 0x2b6fb0, 0x2b6fb0][k])); }
}

/// a yard, near or from afar
pub fn model(kind: usize, near: bool) -> Mesh {
    let mut m = Mesh::default(); m.reseed(kind as u32 + 1);
    slab(&mut m, kind, near); shed(&mut m, kind, near);
    if near { match kind { VULCANIZER => vulcanizer(&mut m), SPRAYING => spraying(&mut m), WASH => wash(&mut m), _ => engines(&mut m) } return m; }
    // from afar: the shop a box in its colour, and what stands before it in a few more
    let s = SHOP[kind];
    m.bo(at(s[0], 0.0, s[1], 0.0), s[2] * 2.0, s[4], s[3] * 2.0, if kind == VULCANIZER { painted(WOOD_PAINTED, 0xb9a268) } else { painted(SHEET, 0x35618a) });
    match kind {
        VULCANIZER => { for (x, z, h) in [(1.4f32, 3.2f32, 1.1f32), (5.6, 3.3, 1.1), (-5.45, 3.75, 0.8)] { m.bo(at(x, 0.0, z, 0.3), 0.62, h, 0.62, raw(RUBBER, 0xffffff)); } m.bo(at(2.1, 0.2, 1.2, 0.35), 1.3, 0.8, 0.45, painted(STEEL_PAINT, 0xb2281e)); }
        SPRAYING => { m.bo(at(3.65, 0.78, -0.9, 0.0), 1.3, 0.08, 0.95, painted(PLASTIC, 0xb01c1c)); m.bo(at(3.5, 0.0, 1.35, 0.0), 1.9, 0.9, 0.6, raw(PLYWOOD, 0xcabca6)); m.bo(at(1.5, 0.2, 1.1, 0.2), 1.3, 0.8, 0.45, painted(STEEL_PAINT, 0x2b6fb0)); }
        WASH => { m.bo(at(2.9, 0.0, 1.35, 0.0), 0.56, 0.86, 0.56, painted(STEEL_PAINT, 0x2b6fb0)); }
        _ => { m.beam([2.15, 2.5, -1.0], [4.45, 2.5, -1.0], 0.1, 0.13, painted(STEEL_RUSTY, 0x9c4a24)); for x in [2.15, 4.45] { m.bo(at(x, 0.0, -1.0, 0.0), 0.07, 2.5, 0.4, painted(STEEL_RUSTY, 0x9c4a24)); } m.bo(at(3.3, 0.72, -1.0, 0.0), 0.5, 0.6, 0.3, raw(RUST, 0x8f8a86)); m.bo(at(2.1, 0.0, 1.35, 0.0), 2.1, 0.88, 0.62, raw(TIMBER, 0xa39482)); }
    }
    m
}

/// the painted faces: the sign over the bay, and the one at the corner from both sides. Its texture runs 0..1 over one sign (src/services/draw.ts says which)
pub fn signs() -> Mesh {
    let mut m = Mesh::default();
    let mut face = |a: At, w: f32, h: f32| {
        let (x, y) = (w / 2.0, h / 2.0); let b = (m.pos.len() / 3) as u32; let n = a.d([0.0, 0.0, -1.0]);
        for (p, uv) in [([x, -y, 0.0], [0.0, 1.0]), ([-x, -y, 0.0], [1.0, 1.0]), ([-x, y, 0.0], [1.0, 0.0]), ([x, y, 0.0], [0.0, 0.0])] {
            m.pos.extend(a.p(p)); m.nrm.extend([n[0], n[1], n[2], 0.0].map(|v| (v * 127.0).round() as i8)); m.col.extend([255u8; 3]); m.uv.extend(uv); m.kit.extend([0u8; 4]);
        }
        m.idx.extend([b, b + 1, b + 2, b, b + 2, b + 3]);
    };
    face(at(SIGN[0], SIGN[1], SIGN[2], 0.0), SIGN[3], SIGN[4]);
    for s in [1.0f32, -1.0] { face(at(POLE_SIGN[0] + 0.021 * s, POLE_SIGN[1], POLE_SIGN[2], -s * std::f32::consts::FRAC_PI_2), POLE_SIGN[3], POLE_SIGN[4]); }
    m
}

/// what no vehicle gets through: x, z, half its width and depth, its foot, its height
pub fn solids(kind: usize) -> Vec<[f32; 6]> {
    let mut b = vec![]; let w = look(kind).post_w / 2.0; let s = SHOP[kind];
    for x in [XL, XR] { for z in [ZF, (ZF + ZB) / 2.0, ZB] { b.push([x, z, w, w, 0.0, 3.6]); } }
    b.push([s[0], s[1], s[2], s[3], 0.0, s[4]]);
    b.push([(XL + XR) / 2.0, ZB, (XR - XL) / 2.0, 0.07, 0.0, 2.3]);
    b.push([POLE_SIGN[0], POLE_SIGN[2], 0.05, 0.94, 0.0, 2.9]);
    // the shed's roof, for what lands on it
    b.push([(XL + XR) / 2.0, (ZF + ZB) / 2.0, (XR - XL) / 2.0 + 0.3, (ZB - ZF) / 2.0 + 0.4, HB - 0.02, 0.4]);
    match kind {
        VULCANIZER => b.extend([[1.4, 3.2, 0.36, 0.75, 0.0, 1.2], [5.65, 3.25, 0.42, 0.85, 0.0, 1.25], [-5.45, 3.75, 0.32, 0.32, 0.0, 0.8], [2.1, 1.2, 0.65, 0.3, 0.0, 1.0], [2.9, -4.1, 1.9, 0.12, 0.0, 0.34], [4.3, -0.6, 0.29, 0.29, 0.0, 0.42]]),
        SPRAYING => { b.push([XL - 0.06, (ZF + ZB) / 2.0 + 0.15, 0.05, (ZB - ZF) / 2.0 - 0.15, 0.0, 3.0]); b.extend([[1.5, 1.1, 0.65, 0.3, 0.0, 1.0], [3.5, 1.35, 0.95, 0.3, 0.0, 0.88], [3.65, -0.9, 0.7, 0.6, 0.0, 0.88]]); }
        WASH => { for x in [XL + 0.02, XR - 0.02] { b.push([x, (ZF + ZB) / 2.0, 0.08, (ZB - ZF) / 2.0, 0.0, 0.9]); } b.extend([[1.1, -0.4, 0.34, 0.4, 0.0, 0.9], [2.9, 1.35, 0.29, 0.29, 0.0, 0.86], [5.2, 0.0, 0.72, 0.72, 0.0, 3.6]]); }
        _ => b.extend([[2.15, -1.0, 0.08, 0.66, 0.0, 2.5], [4.45, -1.0, 0.08, 0.66, 0.0, 2.5], [3.3, -1.0, 0.28, 0.18, 0.5, 0.8], [5.3, 0.9, 0.32, 0.26, 0.0, 0.9], [2.1, 1.35, 1.05, 0.31, 0.0, 0.9], [-0.1, 3.65, 0.5, 0.6, 0.0, 0.88], [6.05, -0.2, 0.29, 0.29, 0.0, 0.88]]),
    }
    b
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn size_and_bay() {
        for k in 0..KINDS {
            let (n, f) = (model(k, true), model(k, false));
            println!("kind {k}: near {} far {} triangles, {} solids", n.tris(), f.tris(), solids(k).len());
            assert!(n.tris() < 7500 && f.tris() < 420);
            for m in [&n, &f] { for p in m.pos.chunks(3) { assert!(p.iter().all(|v| v.is_finite())); assert!(p[0].abs() < W / 2.0 + 0.1 && p[2] > -D / 2.0 - 0.6 && p[2] < D / 2.0 + 0.05, "{k} {p:?}"); } }
            // nothing solid where a vehicle stands and comes in
            for b in solids(k) { if b[4] < 3.2 && b[4] + b[5] > 0.12 { let (cx, cz) = ((b[0] - BAY[0]).abs() - b[2], if b[1] + b[3] < 3.3 { 0.0 } else { 1.0 }); assert!(cx > BAY[2] / 2.0 - 0.05 || cz > 0.0, "{k} {b:?}"); } }
        }
    }
}
