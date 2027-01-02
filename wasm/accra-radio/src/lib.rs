//! The car radio's sums (src/sound/radio): what a station plays at a time (`programme`), who and what a player's own file is by its tags (`tags`),
//! which trotro or taxi of the street is heard (`near`), and the noise between two stations (`hiss`). On the page, a call when a song begins, when a file
//! is added, a few times a second while a radio passes: nothing here runs a frame.
mod programme;
mod tags;

pub use programme::Programme;
pub use tags::Tags;
use wasm_bindgen::prelude::*;

/// The project's own hash (src/core/hash.ts, lowbias32)
#[inline]
pub(crate) fn hash32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x21f0_aaad);
    x ^= x >> 15;
    x = x.wrapping_mul(0x735a_2d97);
    x ^ (x >> 15)
}

/// The noise of a receiver between two stations, made once: `n` samples at `rate`. STAND-IN for a recording (the sound bank has none of a radio): hiss with the slow
/// swell of a dial being turned and two whistles sliding past, through a small speaker's band; its ends fade to nothing, so it can be cut in anywhere.
#[wasm_bindgen]
pub fn hiss(n: usize, rate: f32, seed: u32) -> Vec<f32> {
    let (mut out, mut s) = (Vec::with_capacity(n), seed | 1);
    // (one-pole filters: what is over 4.2 kHz and under 350 Hz goes)
    let (hi, lo) = (1.0 - (-std::f32::consts::TAU * 4200.0 / rate).exp(), 1.0 - (-std::f32::consts::TAU * 350.0 / rate).exp());
    let (mut a, mut b, mut ph, mut most) = (0.0f32, 0.0f32, 0.0f32, 1e-6f32);
    for k in 0..n {
        s ^= s << 13;
        s ^= s >> 17;
        s ^= s << 5;
        let (t, white) = (k as f32 / n as f32, s as f32 / 2_147_483_648.0 - 1.0);
        // (the whistle of a carrier passed over: down to nothing and up again, twice)
        let u = (t * 2.0).fract() - 0.5;
        ph = (ph + (260.0 + 5200.0 * u.abs()) / rate).fract();
        let x = white * (0.55 + 0.45 * (t * 23.0).sin().abs()) + (ph * std::f32::consts::TAU).sin() * 0.16 * (1.0 - 2.0 * u.abs());
        a += (x - a) * hi;
        b += (a - b) * lo;
        let edge = (t * 14.0).min((1.0 - t) * 6.0).min(1.0);
        let y = (a - b) * edge;
        most = most.max(y.abs());
        out.push(y);
    }
    for y in &mut out {
        *y *= 0.5 / most;
    }
    out
}

/// The nearest vehicle with a radio on in the street's snapshot (src/npc/layout.ts: twelve numbers a vehicle, `recs` the run of them): a trotro (`trotro`: 1 for each model that is
/// one) or a taxi within `reach` m of the ear (`x`, `y`, `z` in the records' own axes). Its place in the run x 2, and 1 if it is the one heard before, which is the one within 5 m
/// of where that was (`hx`, `hz`) and is kept until another is 4 m nearer; or -1.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn near(recs: &[f32], trotro: &[u8], x: f32, y: f32, z: f32, reach: f32, hx: f32, hz: f32) -> i32 {
    let (mut best, mut d) = (-1, reach);
    for (k, r) in recs.chunks_exact(12).enumerate() {
        let (dx, dy, dz) = (r[4] - x, r[5] - y, r[6] - z);
        let q = (dx * dx + dy * dy + dz * dz).sqrt();
        if q >= reach {
            continue;
        }
        let held = (r[4] - hx).abs() < 5.0 && (r[6] - hz).abs() < 5.0;
        let q = if held { q - 4.0 } else { q };
        if q >= d {
            continue;
        }
        // (flags + 8 x kind + 512 x its panel slot; a parked one's wheels' turn is below zero: nobody is in it)
        let f = r[9].max(0.0) as u32;
        if (f & 2 != 0 || trotro.get(((f % 512) >> 3) as usize) == Some(&1)) && r[11] >= 0.0 {
            (best, d) = (k as i32 * 2 + held as i32, q);
        }
    }
    best
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hiss_is_bounded_and_fades() {
        let h = hiss(24_000, 48_000.0, 7);
        assert!(h.iter().all(|v| v.abs() <= 0.5001 && v.is_finite()));
        assert!(h[0].abs() < 0.01 && h[23_999].abs() < 0.01);
        let e: f32 = h[8000..16_000].iter().map(|v| v * v).sum::<f32>() / 8000.0;
        assert!(e.sqrt() > 0.03, "{}", e.sqrt());
    }

    #[test]
    fn nearest_radio() {
        let rec = |x: f32, flags: f32, roll: f32| [0.0, 0.0, 0.0, 0.0, x, 0.0, 0.0, 0.0, 0.0, flags, 0.0, roll];
        let mut r = Vec::new();
        r.extend(rec(3.0, 8.0, 1.0)); // a plain car, nearest
        r.extend(rec(14.0, 32.0, 1.0)); // a trotro (kind 4)
        r.extend(rec(7.0, 2.0, 1.0)); // a taxi
        r.extend(rec(5.0, 34.0, -1.0)); // a parked trotro
        let (t, none) = ([0u8, 0, 0, 0, 1], 1e9);
        assert_eq!(near(&r, &t, 0.0, 0.0, 0.0, 20.0, none, none), 4);
        // (the one heard is kept until another is 4 m nearer)
        assert_eq!(near(&r, &t, 9.0, 0.0, 0.0, 20.0, 15.0, 1.0), 3);
        assert_eq!(near(&r, &t, 8.0, 0.0, 0.0, 20.0, 15.0, 1.0), 4);
        assert_eq!(near(&r, &t, 0.0, 0.0, 0.0, 6.0, none, none), -1);
        // (the one held is not heard from further off than any other)
        assert_eq!(near(&r, &t, 0.0, 0.0, 0.0, 6.9, 7.0, 0.0), -1);
    }
}
