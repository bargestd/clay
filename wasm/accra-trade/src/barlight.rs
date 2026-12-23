//! The lamps of the bar a stand is in, worked out for it once (22 Dec 2026, docs/worklog/drinks-session.md). By the camera the
//! bars' lamps are real lights (src/render/lights/bars.ts); past their reach, and everywhere on Low, there are none, and the
//! bar's own walls and counters carry the light in their corners (wasm/accra-gen/src/lamplight.rs). What stands on them takes
//! it here, by the same lamps and the same law: a stand is small beside its way to a lamp, so all of them that reach it come
//! to one light, told in one number: how much, how much of that straight, and from where. src/render/barLight.ts reads it.

use std::collections::HashMap;

/// floats a lamp (src/gen/landmarkLamps.ts `lampRows`): where it is (x, y up, z south), its reach (m), its candela, its radius
/// (m), the way it shines (0 0 0: all round), the cosines of its cone's edge and of where that starts to fade
pub const LAMP: usize = 11;
/// as lamplight.rs has them: a lamp's units over pi, the brightest told, how wide a lamp is at least (m, squared), what it
/// sends straight up of what it sends down
const UNITS: f32 = 0.1 / std::f32::consts::PI;
pub const MOST: f32 = 4.0;
const WIDE: f32 = 0.8;
const OVER: f32 = 0.5;
/// the lamps' grid (m)
const CELL: f32 = 8.0;

#[derive(Default)]
pub struct BarLamps {
    all: Vec<[f32; LAMP]>,
    cells: HashMap<(i32, i32), Vec<u32>>,
}

fn cell(v: f32) -> i32 {
    (v / CELL).floor() as i32
}

impl BarLamps {
    pub fn of(rows: &[f32]) -> BarLamps {
        let mut l = BarLamps::default();
        for r in rows.as_chunks::<LAMP>().0.iter().filter(|r| r.iter().all(|v| v.is_finite()) && r[3] > 0.0 && r[4] > 0.0) {
            for cx in cell(r[0] - r[3])..=cell(r[0] + r[3]) {
                for cz in cell(r[2] - r[3])..=cell(r[2] + r[3]) {
                    l.cells.entry((cx, cz)).or_default().push(l.all.len() as u32);
                }
            }
            l.all.push(*r);
        }
        l
    }

    /// the light at a place: the way it comes from times how much of it comes straight, and all of it
    fn at(&self, p: [f32; 3]) -> ([f32; 3], f32) {
        let (mut v, mut all) = ([0.0f32; 3], 0.0f32);
        for &i in self.cells.get(&(cell(p[0]), cell(p[2]))).map_or(&[][..], |c| c) {
            let l = &self.all[i as usize];
            let d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]];
            let d2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
            let q = d2 / (l[3] * l[3]);
            if q.is_nan() || q >= 1.0 {
                continue;
            }
            let i = 1.0 / d2.max(1e-6).sqrt();
            let end = 1.0 - q * q;
            let mut k = l[4] * UNITS * end * end / (d2 + (l[5] * l[5]).max(WIDE));
            if l[6] != 0.0 || l[7] != 0.0 || l[8] != 0.0 {
                let c = ((-(d[0] * l[6] + d[1] * l[7] + d[2] * l[8]) * i - l[9]) / (l[10].max(l[9] + 1e-3) - l[9])).clamp(0.0, 1.0);
                k *= c * c;
            }
            k *= 1.0 - (1.0 - OVER) * (-d[1] * i).max(0.0);
            all += k;
            for (v, d) in v.iter_mut().zip(d) {
                *v += d * i * k;
            }
        }
        (v, all)
    }

    /// the same in one number, exact in a float: how much (8 bits of its square root over MOST), how much of it straight (5),
    /// its way round (6) and up (5). 0: no lamp reaches
    pub fn on(&self, p: [f32; 3]) -> f32 {
        let (v, all) = self.at(p);
        let much = ((all / MOST).sqrt().min(1.0) * 255.0).round() as u32;
        if much == 0 {
            return 0.0;
        }
        let len = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt();
        let straight = ((len / all).min(1.0) * 31.0).round() as u32;
        let round = (v[2].atan2(v[0]) / std::f32::consts::TAU * 64.0).round() as i32 & 63;
        let up = (((v[1] / len.max(1e-9)).clamp(-1.0, 1.0).asin() / std::f32::consts::FRAC_PI_2 * 15.5 + 15.5).round() as u32).min(31);
        (much << 16 | straight << 11 | (round as u32) << 5 | up) as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BULB: [f32; LAMP] = [10.0, 4.0, -6.0, 6.4, 276.0, 0.8, 0.0, 0.0, 0.0, -1.0, 1.0];

    /// as the shader reads it (src/render/barLight.ts)
    fn read(q: f32) -> ([f32; 3], f32) {
        let q = q as u32;
        let (t, s) = ((q >> 16) as f32 / 255.0, (q >> 11 & 31) as f32 / 31.0);
        let (a, e) = ((q >> 5 & 63) as f32 / 64.0 * std::f32::consts::TAU, ((q & 31) as f32 - 15.5) / 15.5 * std::f32::consts::FRAC_PI_2);
        let t = t * t * MOST;
        ([a.cos() * e.cos() * t * s, e.sin() * t * s, a.sin() * e.cos() * t * s], t)
    }

    #[test]
    fn one_lamp_is_told_as_it_is() {
        let l = BarLamps::of(&BULB);
        for p in [[8.0, 2.3, -5.0], [10.0, 1.1, -6.0], [13.0, 1.3, -9.0], [6.0, 2.0, -6.5]] {
            let ((v, all), (w, much)) = (l.at(p), read(l.on(p)));
            assert!((much / all - 1.0).abs() < 0.03, "{all} told {much}");
            // (one lamp: all of it straight, within six degrees)
            let (a, b): (f32, f32) = (v.iter().map(|x| x * x).sum::<f32>().sqrt(), w.iter().map(|x| x * x).sum::<f32>().sqrt());
            assert!((a / all - 1.0).abs() < 1e-3 && v.iter().zip(w).map(|(x, y)| x * y).sum::<f32>() / (a * b) > 0.99, "{v:?} told {w:?}");
        }
        // the counter two metres and a half from its bulb, by hand: 276 cd over pi and ten, 9.08 m2 and its own 0.8, the soft end
        let (_, all) = l.at([12.3, 2.3, -5.0]);
        let d2: f32 = 2.3 * 2.3 + 1.7 * 1.7 + 1.0;
        assert!((all - 8.785 * (1.0 - (d2 / 40.96).powi(2)).powi(2) / (d2 + 0.8)).abs() < 1e-3, "{all}");
    }

    #[test]
    fn out_of_reach_there_is_none() {
        let l = BarLamps::of(&BULB);
        assert_eq!(l.on([17.0, 4.0, -6.0]), 0.0);
        assert_eq!(BarLamps::default().on([10.0, 1.0, -6.0]), 0.0);
        // (a stand whose ground is not known yet)
        assert_eq!(l.on([10.0, f32::NAN, -6.0]), 0.0);
        assert_eq!(l.on([f32::NAN, 1.0, -6.0]), 0.0);
    }

    #[test]
    fn two_lamps_face_to_face_leave_none_straight() {
        let mut b = BULB;
        (b[0], b[1]) = (14.0, 1.0);
        let mut a = BULB;
        a[1] = 1.0;
        let l = BarLamps::of(&[a, b].concat());
        let (v, all) = read(l.on([12.0, 1.0, -6.0]));
        assert!(all > 1.0 && v.iter().all(|x| x.abs() < 0.05), "{v:?} of {all}");
    }

    #[test]
    fn a_flood_lights_its_own_way() {
        let l = BarLamps::of(&[0.0, 6.0, 0.0, 46.0, 3600.0, 0.4, 0.0, -0.5, 0.866, 0.2756, 0.866]);
        assert!(l.on([0.0, 1.0, 9.0]) > 0.0);
        assert_eq!(l.on([0.0, 1.0, -9.0]), 0.0);
    }
}
