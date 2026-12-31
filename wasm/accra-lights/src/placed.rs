//! Placed lights (docs/research/placeable-lights, 27 Dec 2026): what a light placed by hand or carried by an entity is
//! beyond a plain record (its shape, the plane its light stops at, how it burns, its hours, its shadow), made here from
//! the numbers the editor and the agents' functions set (`DEF` floats a light), and the sums over a light's shape that
//! the shader does too (src/render/lights/shapes.ts), for measuring the light at a place.

use crate::{F_NIGHT, F_NO_GLOW, REC};
use std::f32::consts::PI;

/// floats beside a record, by slot:
///   0 shape (0 a point or a spot, 1 a tube, 2 a panel, 3 a disc), 1-3 its long axis (unit, world), 4 half its length
///   or width (m), 5 half its height (m)
///   6-8 the way its stop plane faces (unit; zero: none), 9 the plane: lit where n.p >= this
///   10 how it burns (B_*), 11 its phase, 12-13 the hours it is lit from and to (the same: the record's night flag)
///   14 it may have a shadow, 15 its power area (kept for the power cuts, not read yet), 16 its key: the same light keeps
///   it through every edit, 17 how much it varies, 18 its lit face is drawn (src/render/lights/bodies.ts), 19 a road lamp's beam
pub const EXT: usize = 20;
/// floats a light as it is set (src/render/lights/doc.ts writes them):
///   0-2 position (three's axes), 3 type (0 point, 1 spot, 2 tube, 3 panel, 4 disc, 5 a road lamp), 4 lumens, 5 kelvin,
///   6-8 a colour of its own (sRGB 0-1; the first under 0: none), 9 reach, 10-11 the beam's half angles (degrees),
///   12 bearing (degrees from north), 13 how far it looks down, 14 its turn about the way it faces, 15 length, width or
///   diameter, 16 height, 17 the source's radius, 18 night only, 19 glow, 20 a stop plane, 21-23 its way, 24 its place
///   along it, 25-26 behaviour and how much, 27-28 hours, 29 shadow, 30 power area, 31 key, 32 its lit face drawn,
///   33 the lamp it is (fittings.rs), 34 what holds it (1 on the surface, 2 a cord, 3 a stem, 4 a wall arm, 5 a pole, 6 a
///   tripod), 35 how long that is, 36-38 the lamp's own colour (sRGB 0-1; the first under 0: as made), 39 how far behind the
///   light its back ends, 40 how strong the light it bounces off the room is (accra-bounce; 1 as in life)
pub const DEF: usize = 41;

pub const B_STEADY: u32 = 0;
pub const B_SAG: u32 = 1;
pub const B_TUBE: u32 = 2;
pub const B_FLAME: u32 = 3;
pub const B_BATTERY: u32 = 4;
pub const B_SODIUM: u32 = 5;
pub const B_GENERATOR: u32 = 6;

const RAD: f32 = PI / 180.0;
type V = [f32; 3];
#[inline]
fn dot(a: V, b: V) -> f32 { a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
#[inline]
fn add(a: V, b: V, k: f32) -> V { [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k] }
#[inline]
pub fn cross(a: V, b: V) -> V { [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
pub(crate) fn lin(c: f32) -> f32 { let c = c.clamp(0.0, 1.0); if c <= 0.04045 { c / 12.92 } else { ((c + 0.055) / 1.055).powf(2.4) } }
fn unit_lum(c: V) -> V { let y = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]).max(1e-4); [c[0] / y, c[1] / y, c[2] / y] }

/// a colour temperature as linear rgb of luminance 1 (records.ts `kelvin`, the same fit)
/// a light of this temperature as it is seen at night: the eye, and a camera on its own white balance, take the light about
/// them for white and make up about a third of the difference from daylight (6,500 K). As measured, a 3,000 K bulb is a
/// strong orange and a lantern red on every wall; nobody sees them so
pub fn kelvin(k: f32) -> V {
    let mired = 153.8 + (1e6 / k.clamp(1000.0, 40000.0) - 153.8) * 0.66;
    let t = 1e4 / mired;
    let r = if t <= 66.0 { 255.0 } else { 329.698_73 * (t - 60.0).powf(-0.133_204_76) };
    let g = if t <= 66.0 { 99.470_8 * t.ln() - 161.119_57 } else { 288.122_17 * (t - 60.0).powf(-0.075_514_85) };
    let b = if t >= 66.0 { 255.0 } else if t <= 19.0 { 0.0 } else { 138.517_73 * (t - 10.0).ln() - 305.044_8 };
    unit_lum([lin(r / 255.0), lin(g / 255.0), lin(b / 255.0)])
}

/// A road lamp's beam: the same light all over a patch of the road, 2 of its heights each way along the road and 1.05 across
/// (soft at the edges), as a batwing lens spreads it; `road` is its candela against straight ahead at slopes x along, y across
const ROAD_AREA: f32 = 4.0 * 2.1;
fn road(x: f32, y: f32) -> f32 {
    let s = |a: f32, b: f32, v: f32| { let t = ((v - a) / (b - a)).clamp(0.0, 1.0); 1.0 - t * t * (3.0 - 2.0 * t) };
    (1.0 + x * x + y * y).powf(1.5) * s(1.6, 2.4, x.abs()) * s(0.7, 1.4, y.abs())
}

/// candela straight ahead for one lumen, by the shape: a point all round; a spot by its squared cone; a tube to its side;
/// a panel or a disc as a matt lit face
pub fn cd_per_lm(kind: u32, inner: f32, outer: f32) -> f32 {
    match kind {
        1 => { let (ci, co) = ((inner.min(outer - 0.5) * RAD).cos(), (outer * RAD).cos()); 1.0 / (2.0 * PI * ((1.0 - ci) + (ci - co) / 3.0)) }
        2 => 1.0 / (PI * PI),
        3 | 4 => 1.0 / PI,
        5 => 1.0 / ROAD_AREA,
        _ => 1.0 / (4.0 * PI),
    }
}

/// one light's record and what goes beside it
pub fn records(d: &[f32], rec: &mut [f32], ext: &mut [f32]) {
    let is_road = d[3] as u32 == 5;
    // (a road lamp is a spot wide enough for its patch, its beam shaped inside it)
    let (kind, inner, outer) = if is_road { (1, 74.0, 76.0) } else { (d[3] as u32, d[10], d[11]) };
    let cd = d[4] * cd_per_lm(d[3] as u32, d[10], d[11]);
    let rgb = if d[6] >= 0.0 { unit_lum([lin(d[6]), lin(d[7]), lin(d[8])]) } else { kelvin(d[5]) };
    let (sb, cb) = (d[12] * RAD).sin_cos();
    let (st, ct) = (d[13] * RAD).sin_cos();
    let (sr, cr) = (d[14] * RAD).sin_cos();
    // (three's axes: north is -z. The way it faces, and its long axis: level to its right, turned about the way it faces)
    let f = [sb * ct, -st, -cb * ct];
    let right = [cb, 0.0, sb];
    let up = cross(right, f);
    let axis = [right[0] * cr + up[0] * sr, right[1] * cr + up[1] * sr, right[2] * cr + up[2] * sr];
    rec[..REC].fill(0.0);
    rec[..3].copy_from_slice(&d[..3]);
    rec[3] = d[9];
    if kind == 1 || kind > 2 { rec[4..7].copy_from_slice(&f); }
    rec[7] = if kind == 1 { (outer * RAD).cos() } else { -2.0 };
    for k in 0..3 { rec[8 + k] = rgb[k] * cd; }
    rec[11] = if kind == 1 { (inner.min(outer - 0.5) * RAD).cos() } else { 1.0 };
    rec[12] = d[17].max(0.01);
    rec[14] = ((if d[18] > 0.5 { F_NIGHT } else { 0 }) | (if d[19] > 0.5 { 0 } else { F_NO_GLOW })) as f32;
    ext[..EXT].fill(0.0);
    ext[0] = kind.saturating_sub(1) as f32;
    ext[1..4].copy_from_slice(&axis);
    if kind >= 2 {
        ext[4] = (d[15] * 0.5).max(0.01);
        // (a disc's light is summed as the square of its area)
        ext[5] = if kind == 3 { (d[16] * 0.5).max(0.01) } else { ext[4] };
    }
    if d[20] > 0.5 { ext[6..10].copy_from_slice(&d[21..25]); }
    ext[10] = d[25];
    ext[17] = d[26];
    // (its own phase, from its key: a row of failing tubes never blinks together)
    ext[11] = noise(d[31], 91.7) * 64.0;
    ext[12] = d[27]; ext[13] = d[28]; ext[14] = d[29]; ext[15] = d[30]; ext[16] = d[31]; ext[18] = d[32]; ext[19] = if is_road { 1.0 } else { 0.0 };
}

fn hash(n: i32, seed: f32) -> f32 {
    let mut x = (n as u32).wrapping_mul(0x9E37_79B9) ^ seed.to_bits();
    x ^= x >> 16; x = x.wrapping_mul(0x21F0_AAAD); x ^= x >> 15; x = x.wrapping_mul(0x735A_2D97); x ^= x >> 15;
    (x >> 8) as f32 / 16_777_216.0
}
/// smooth noise, 0 to 1, a new value every unit
fn noise(t: f32, seed: f32) -> f32 {
    let i = t.floor();
    let f = t - i;
    let f = f * f * (3.0 - 2.0 * f);
    hash(i as i32, seed) * (1.0 - f) + hash(i as i32 + 1, seed) * f
}

/// lit at this hour: by its own hours, else by the record's night flag
pub fn lit(e: &[f32], flags: u32, night: bool, hour: f32) -> bool {
    let (a, b) = (e[12], e[13]);
    if a == b { return night || flags & F_NIGHT == 0; }
    if a < b { hour >= a && hour < b } else { hour >= a || hour < b }
}

/// how bright it is now, against its own strength. The patterns are made by eye (no measured data was found for them):
/// only a flame's rate follows a source, about 5 a second for a lamp's flame
pub fn burn(e: &[f32], time: f32, hour: f32) -> f32 {
    let (p, k) = (e[11], if e[17] > 0.0 { e[17] } else { 1.0 });
    match e[10] as u32 {
        // the evening's low voltage: down for minutes at a time, worst from 7 to 10
        B_SAG => {
            let worst = if (19.0..22.0).contains(&hour) { 1.0 } else { 0.35 };
            1.0 - k * worst * 0.25 * ((noise(time / 9.0 + p, 3.1) - 0.45).max(0.0) * 4.0).min(1.0)
        }
        // a failing tube: steady for some seconds, then a stutter
        B_TUBE => {
            if noise(time * 0.45 + p, 7.7) < 0.68 { return 1.0; }
            if hash((time * 17.0 + p * 5.0) as i32, 1.3) < 0.55 * k.min(1.6) { 0.06 } else { 0.9 }
        }
        B_FLAME => 1.0 - 0.28 * k * noise(time * 5.0 + p, 2.2) - 0.14 * k * noise(time * 11.0 + p, 5.9),
        // run down over the hours since it was lit
        B_BATTERY => {
            let on = if e[12] == e[13] { (hour - 18.0).rem_euclid(24.0) } else { (hour - e[12]).rem_euclid(24.0) };
            1.0 - 0.7 * k.min(1.0) * (on / 9.0).clamp(0.0, 1.0)
        }
        // warms up over its first five minutes
        B_SODIUM => {
            let from = if e[12] == e[13] { 18.0 } else { e[12] };
            0.1 + 0.9 * ((hour - from).rem_euclid(24.0) * 12.0).min(1.0)
        }
        B_GENERATOR => 1.0 - 0.07 * k * noise(time * 2.6 + p, 4.4),
        _ => 1.0,
    }.max(0.0)
}

/// Light on a surface at `p` facing `n` from one light (lux for candela), nothing in the way: the shader's own sums
pub fn lux(r: &[f32], e: &[f32], p: V, n: V) -> f32 {
    if dot([e[6], e[7], e[8]], p) < e[9] { return 0.0; }
    let c = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let d2 = dot(c, c);
    let w = 1.0 - (d2 / (r[3] * r[3])).powi(2);
    if w <= 0.0 { return 0.0; }
    let i = 0.2126 * r[8] + 0.7152 * r[9] + 0.0722 * r[10];
    let (f, a) = ([r[4], r[5], r[6]], [e[1], e[2], e[3]]);
    let v = match e[0] as u32 {
        1 => tube(c, a, e[4], r[12]),
        s if s > 1 => if dot(c, f) >= 0.0 { return 0.0 } else { panel(c, a, cross(a, f), e[4], e[5], s == 3) },
        _ => {
            let d = d2.max(1e-8).sqrt();
            let k = if e[19] > 0.5 {
                let z = -dot(c, f);
                if z <= 0.0 { return 0.0; }
                road(dot(c, a) / z, dot(c, cross(a, f)) / z)
            } else if r[7] > -1.0 { let k = ((-dot(c, f) / d - r[7]) / (r[11] - r[7]).max(1e-3)).clamp(0.0, 1.0); k * k } else { 1.0 };
            let q = k / ((d2 + r[12] * r[12]) * d);
            [c[0] * q, c[1] * q, c[2] * q]
        }
    };
    i * w * w * dot(v, n).max(0.0)
}

/// the light of a tube of one candela to its side, gathered at the origin: the whole length summed exactly
fn tube(c: V, a: V, h: f32, rad: f32) -> V {
    let s = dot(c, a);
    let near = add(c, a, -s);
    let h2 = dot(near, near) + rad * rad;
    let (u0, u1) = (s - h, s + h);
    let (i0, i1) = (1.0 / (h2 + u0 * u0).sqrt(), 1.0 / (h2 + u1 * u1).sqrt());
    let k = (u1 * i1 - u0 * i0) / h2;
    let v = add([near[0] * k, near[1] * k, near[2] * k], a, i0 - i1);
    [v[0] / (2.0 * h), v[1] / (2.0 * h), v[2] / (2.0 * h)]
}

/// a lit face of one candela straight ahead: the sum round its four edges (a matt polygon's light, exact above the horizon)
fn panel(c: V, a: V, b: V, hw: f32, hh: f32, disc: bool) -> V {
    let k = if disc { PI.sqrt() * 0.5 } else { 1.0 };
    let (hw, hh) = (hw * k, hh * k);
    let q = |x: f32, y: f32| { let v = add(add(c, a, x * hw), b, y * hh); let l = dot(v, v).max(1e-12).sqrt(); [v[0] / l, v[1] / l, v[2] / l] };
    let v = [q(-1.0, -1.0), q(1.0, -1.0), q(1.0, 1.0), q(-1.0, 1.0)];
    let mut s = [0.0; 3];
    for i in 0..4 {
        let (p, r) = (v[i], v[(i + 1) & 3]);
        let x = dot(p, r).clamp(-1.0, 1.0);
        let th = x.acos();
        s = add(s, cross(p, r), if th < 1e-3 { 1.0 } else { th / th.sin().max(1e-6) });
    }
    let g = 0.5 / (4.0 * hw * hh) * if dot(s, c) < 0.0 { -1.0 } else { 1.0 };
    [s[0] * g, s[1] * g, s[2] * g]
}

#[cfg(test)]
mod tests {
    use super::*;
    fn def(kind: f32) -> [f32; DEF] {
        let mut d = [0.0; DEF];
        d[1] = 3.0; d[3] = kind; d[4] = 100.0; d[5] = 4000.0; d[6] = -1.0; d[9] = 1000.0; d[10] = 20.0; d[11] = 40.0; d[13] = 90.0;
        d[15] = 1.2; d[16] = 0.6; d[17] = 0.01; d[31] = 7.0;
        d
    }
    fn made(d: &[f32; DEF]) -> ([f32; REC], [f32; EXT]) {
        // (the tests' strengths are candela)
        let mut d = *d;
        d[4] /= cd_per_lm(d[3] as u32, d[10], d[11]);
        let d = &d;
        let (mut r, mut e) = ([0.0; REC], [0.0; EXT]); records(d, &mut r, &mut e); (r, e) }

    #[test]
    fn far_off_every_shape_is_its_candela() {
        for k in 0..6 {
            let mut d = def(k as f32);
            d[1] = 30.0;
            let (r, e) = made(&d);
            let x = lux(&r, &e, [0.0; 3], [0.0, 1.0, 0.0]);
            assert!((x / (100.0 / 900.0) - 1.0).abs() < 0.01, "type {k}: {x}");
        }
    }

    #[test]
    fn close_up_a_shape_is_the_sum_of_its_points() {
        // (against a plain sum over many small lights, 0.4 m off its middle and past its end)
        for k in [2.0f32, 3.0, 4.0] {
            let (r, e) = made(&def(k));
            for at in [[0.1f32, 2.6, 0.05], [0.9, 2.3, 0.3]] {
                let (n, mut sum, mut count) = (200, 0.0f64, 0);
                for i in 0..n {
                    for j in 0..if k == 2.0 { 1 } else { n } {
                        let (x, y) = ((i as f32 + 0.5) / n as f32 * 2.0 - 1.0, (j as f32 + 0.5) / n as f32 * 2.0 - 1.0);
                        if k == 4.0 && x * x + y * y > 1.0 { continue; }
                        count += 1;
                        let q = if k == 2.0 { [x * 0.6 - at[0], 3.0 - at[1], -at[2]] } else { [x * 0.6 - at[0], 3.0 - at[1], y * e[5] - at[2]] };
                        let l = dot(q, q).sqrt();
                        sum += ((q[1] / l) / (l * l) * if k == 2.0 { 1.0 } else { q[1] / l }) as f64;
                    }
                }
                let want = 100.0 * sum as f32 / count as f32;
                let got = lux(&r, &e, at, [0.0, 1.0, 0.0]);
                assert!((got / want - 1.0).abs() < if k == 4.0 { 0.06 } else { 0.01 }, "type {k} at {at:?}: {got} for {want}");
            }
        }
    }

    #[test]
    fn a_stop_plane_hides_what_is_behind_it() {
        let mut d = def(0.0);
        d[20] = 1.0; d[23] = 1.0; d[24] = -0.5;                  // lit where z >= -0.5
        let (r, e) = made(&d);
        assert!(lux(&r, &e, [0.0, 0.0, -0.4], [0.0, 1.0, 0.0]) > 0.0);
        assert_eq!(lux(&r, &e, [0.0, 0.0, -0.6], [0.0, 1.0, 0.0]), 0.0);
    }

    #[test]
    fn lumens_come_out_as_put_in() {
        // the light on a big sphere round it adds up to the lumens
        for k in [0u32, 1, 5] {
            let mut d = def(k as f32);
            d[1] = 0.0; d[4] = 1000.0 * cd_per_lm(k, 20.0, 40.0);
            let (r, e) = made(&d);
            let (n, mut sum) = (400, 0.0f64);
            for i in 0..n {
                let y = (i as f32 + 0.5) / n as f32 * 2.0 - 1.0;
                let s = (1.0 - y * y).sqrt();
                for j in 0..64 {
                    let (z, x) = (j as f32 / 64.0 * 2.0 * PI).sin_cos();
                    let n3 = [s * x, y, s * z];
                    sum += lux(&r, &e, [n3[0] * 10.0, n3[1] * 10.0, n3[2] * 10.0], [-n3[0], -n3[1], -n3[2]]) as f64 * 100.0 * 4.0 * std::f64::consts::PI / (n * 64) as f64;
                }
            }
            assert!((sum / 1000.0 - 1.0).abs() < 0.02, "type {k}: {sum} lm");
        }
    }

    #[test]
    fn it_burns_within_bounds_and_by_its_hours() {
        let mut d = def(0.0);
        d[27] = 18.0; d[28] = 6.0;
        for b in 0..7 {
            d[25] = b as f32;
            let (_, e) = made(&d);
            for i in 0..4000 { let k = burn(&e, i as f32 * 0.03, 20.0); assert!((0.0..=1.001).contains(&k), "{b}: {k}"); }
            assert!(lit(&e, 0, false, 23.0) && lit(&e, 0, false, 2.0) && !lit(&e, 0, true, 12.0));
        }
    }
}
