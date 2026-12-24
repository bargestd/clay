//! The sums of a frame that vendor/waveField.js `update` and the two loops of vendor/ocean.js `update` make: how far each scrolled
//! copy of the waves' noise and of the ripples' has gone, and each layer of waves and of ripples as the shaders have it. The same
//! numbers to the bit (tools/sea/framecheck.mjs); the arrays and objects those made anew every frame are not.
#![cfg(feature = "wasm")]
use crate::js::hypot;
use std::f64::consts::PI;
use wasm_bindgen::prelude::*;

const GRAVITY: f64 = 9.81;
/// (CAPILLARY_SIGMA_RHO, SCALE_RATIO and the tables: vendor/ocean.js; host.ts CAP_DISPERSION)
const SIGMA: f64 = 7.4e-5;
const RATIO: f64 = 0.68;
const LAYERS: usize = 8;
const CAPS: usize = 6;
const COPIES: usize = 5;
const DIR: [f64; LAYERS] = [0.0, 0.9, -0.75, 0.45, -0.35, 0.7, -1.0, 0.2];
const UV: [[f64; 2]; LAYERS] = [[0.11, 0.63], [0.42, 0.17], [0.78, 0.55], [0.05, 0.91], [0.33, 0.4], [0.66, 0.08], [0.9, 0.77], [0.24, 0.31]];
const CAP_ANGLE: [f64; 3] = [0.4, -0.8, 1.7];
const CAP_ANISO: [f64; 3] = [0.0, 0.45, -0.35];
const CAP_SCALE: [f64; 3] = [1.0, 0.72, 0.52];
const CAP_UV: [[f64; 2]; CAPS] = [[0.19, 0.47], [0.61, 0.83], [0.07, 0.29], [0.37, 0.71], [0.83, 0.13], [0.53, 0.59]];
/// (vendor/waveField.js: COPY_FACTORS, COPY_FACTORS_Y, COPY_OFFSETS)
const ALONG: [f64; COPIES] = [-0.65, -0.3, 0.1, 0.4, 0.7];
const ACROSS: [f64; COPIES] = [0.5, -0.35, -0.65, 0.2, 0.35];
const FROM: [[f64; 2]; COPIES] = [[0.13, 0.71], [0.53, 0.29], [0.87, 0.61], [0.31, 0.07], [0.67, 0.43]];

/// what comes out: the two fields' copies (20 each), the layers (8 numbers each), the ripples' (8 each), the waves' lean x and z
const FIELDS: usize = 40;
const RIPPLES: usize = FIELDS + LAYERS * 8;
const LEAN: usize = RIPPLES + CAPS * 8;
const OUT: usize = LEAN + 2;

/// one water's
#[wasm_bindgen]
pub struct WaveSums {
    copies: [[f64; COPIES * 2]; 2],
    phases: [f64; LAYERS],
    caps: [f64; CAPS],
    set: Set,
    out: Box<[f32; OUT]>,
}

fn frac(v: f64) -> f64 { v - v.floor() }
fn turn(degrees: f64) -> f64 { degrees * PI / 180.0 }

/// a layer of waves or of ripples as its settings have it: what it goes on by in a second, and where in its tile it starts (`from`: with nothing gone)
#[derive(Clone, Copy, Default)]
struct Layer { rate: f64, uv: f64, from: f64 }
/// all that goes by the settings and the local frame's origin alone: the powers, the turns, the roots. Worked out anew where one of them has
/// changed, not every frame (24 Dec 2026)
#[derive(Default)]
struct Set {
    key: [f64; 15],
    /// how fast each copy of the two noises goes, along and across
    copies: [[f64; COPIES * 2]; 2],
    waves: [Layer; LAYERS],
    caps: [Layer; CAPS],
    count: usize,
}

#[wasm_bindgen]
impl WaveSums {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> WaveSums {
        WaveSums { copies: [[0.0; COPIES * 2]; 2], phases: [0.0; LAYERS], caps: [0.0; CAPS], set: Set { key: [f64::NAN; 15], ..Default::default() }, out: Box::new([0.0; OUT]) }
    }
    /// where the frame's numbers lie, and how many
    pub fn ptr(&self) -> *const f32 { self.out.as_ptr() }
    pub fn len() -> usize { OUT }

    /// a frame of `dt` s. The rest is vendor/ocean.js's: `params` by their names there, how many layers, the noises' waves a tile,
    /// how fast the ripples' copies part, and the local frame's origin
    #[allow(clippy::too_many_arguments)]
    pub fn frame(&mut self, dt: f64, wind_speed: f64, wavelength: f64, amplitude: f64, spread: f64, wave_dir: f64, dispersion: f64, lean: f64,
        ripple: f64, ripple_scale: f64, aniso: f64, count: usize, tile: f64, cap_tile: f64, cap_dispersion: f64, ox: f64, oz: f64) {
        let key = [wavelength, amplitude, spread, wave_dir, dispersion, lean, ripple, ripple_scale, aniso, count as f64, tile, cap_tile, cap_dispersion, ox, oz];
        if key != self.set.key { self.settle(key); }
        // the copies of the two noises
        for (f, p) in self.copies.iter_mut().enumerate() {
            for (p, by) in p.iter_mut().zip(&self.set.copies[f]) { *p += by * dt; }
            for i in 0..COPIES {
                let o = f * 20 + i * 4;
                self.out[o] = (FROM[i][0] - p[i]) as f32;
                self.out[o + 1] = (FROM[i][1] - p[COPIES + i]) as f32;
            }
        }
        // the layers of waves, and the ripples': only how far each has gone is new
        let wdt = dt * wind_speed;
        let mut go = |phases: &mut [f64], layers: &[Layer], at: usize| for (i, (p, l)) in phases.iter_mut().zip(layers).enumerate() {
            *p += l.rate * wdt;
            self.out[at + i * 8 + 4] = (l.uv - *p + l.from) as f32;
        };
        go(&mut self.phases, &self.set.waves[..self.set.count], FIELDS);
        go(&mut self.caps, &self.set.caps, RIPPLES);
    }

    fn settle(&mut self, key: [f64; 15]) {
        let [wavelength, amplitude, spread, wave_dir, dispersion, lean, ripple, ripple_scale, aniso, count, tile, cap_tile, cap_dispersion, ox, oz] = key;
        self.set.key = key;
        let k = 2.0 * PI / ripple_scale;
        let speeds = [((GRAVITY * wavelength) / (2.0 * PI)).sqrt() / (wavelength * tile), (GRAVITY / k + SIGMA * k).sqrt() / (ripple_scale * cap_tile)];
        let weight = (1.0 / (COPIES as f64).sqrt()) as f32;
        for (f, (speed, part)) in speeds.into_iter().zip([dispersion, cap_dispersion]).enumerate() {
            for i in 0..COPIES {
                self.set.copies[f][i] = ALONG[i] * part * speed;
                self.set.copies[f][COPIES + i] = ACROSS[i] * part * speed;
                let o = f * 20 + i * 4;
                self.out[o + 2] = weight;
                self.out[o + 3] = 0.0;
            }
        }
        let (spread, count) = (turn(spread), (count as usize).min(LAYERS));
        self.set.count = count;
        let sq: f64 = (0..count).fold(0.0, |a, i| a + RATIO.powf(2.0 * i as f64));
        let norm = amplitude / sq.sqrt();
        let (mut mx, mut mz) = (0.0f64, 0.0f64);
        for i in 0..count {
            let long = wavelength * RATIO.powf(i as f64);
            let side = long * tile;
            let angle = turn(wave_dir) + DIR[i] * spread;
            let share = RATIO.powf(2.0 * i as f64);
            mx += share * angle.cos();
            mz += share * angle.sin();
            let amp = (norm * RATIO.powf(i as f64)) as f32;
            let steep = amp as f64 * 2.0 * PI / long;
            self.set.waves[i] = layer(&mut self.out[FIELDS + i * 8..], (GRAVITY * long / (2.0 * PI)).sqrt() / side, angle, side, amp, UV[i], ox, oz, (steep * steep) as f32);
        }
        let len = { let l = hypot(mx, mz); if l == 0.0 { 1.0 } else { l } };
        self.out[LEAN] = (lean * mx / len) as f32;
        self.out[LEAN + 1] = (lean * mz / len) as f32;
        // the ripples': three the wind's own way, three that ride the waves
        let norm = ripple / (CAP_SCALE.len() as f64).sqrt() / (2.0 * PI);
        let (iso, along) = ((1.0 - aniso).sqrt(), aniso.sqrt());
        for i in 0..CAPS {
            let (rides, j) = (i >= 3, i % 3);
            let long = ripple_scale * CAP_SCALE[j];
            let side = long * if rides { tile } else { cap_tile };
            let k = 2.0 * PI / long;
            let angle = if rides { turn(wave_dir) + CAP_ANISO[j] * spread } else { CAP_ANGLE[j] };
            self.set.caps[i] = layer(&mut self.out[RIPPLES + i * 8..], (GRAVITY / k + SIGMA * k).sqrt() / side, angle, side, (norm * long * if rides { along } else { iso }) as f32, CAP_UV[i], ox, oz, 0.0);
        }
    }
}

/// a layer's eight numbers but the fifth, which goes on every frame. (Its own way is read back as it was written, in 32 bits, for where the origin lies in its tile)
#[allow(clippy::too_many_arguments)]
fn layer(out: &mut [f32], rate: f64, angle: f64, side: f64, amp: f32, uv: [f64; 2], ox: f64, oz: f64, more: f32) -> Layer {
    let (c, s) = (angle.cos() as f32, angle.sin() as f32);
    let (x, z) = (c as f64, s as f64);
    out[..8].copy_from_slice(&[c, s, (1.0 / side) as f32, amp, 0.0, (uv[1] + frac((-ox * z + oz * x) / side)) as f32, more, 0.0]);
    Layer { rate, uv: uv[0], from: frac((ox * x + oz * z) / side) }
}
