//! A placed interchange's decks (src/roads/interchange.ts, which says what a kit is; Rust since 20 Dec 2026, bit for bit:
//! tools/terrain/editcheck.mjs), in the kit's own axes: u along the heading, v to its left. Only in the small module: the
//! structures worker builds them (feature `kit`).
use crate::deck::{resolve, Deck, Env, Make};
use crate::js::{hi, hyp, lo};
use crate::mesh::{Batch, Decal};
use crate::terrain::Terrain;
use crate::GroundTerrain;
use wasm_bindgen::prelude::*;

struct Site<'a> {
    t: &'a Terrain,
    x: f64,
    y: f64,
    ch: f64,
    sh: f64,
    su: f64,
    sv: f64,
    railed: bool,
    /// the ground roads crossing it, in its unscaled axes: u0, v0, u1, v1, half width each
    under: &'a [f64],
    /// every deck of it, once they are made
    decks: &'a [Deck],
}
impl Site<'_> {
    fn map(&self, u: f64, v: f64) -> (f64, f64) { (self.x + u * self.ch - v * self.sh, self.y + u * self.sh + v * self.ch) }
}
impl Env for Site<'_> {
    fn ground(&self, u: f64, v: f64) -> f64 { let (x, y) = self.map(u, v); self.t.height_at(x, y) }
    fn natural(&self, u: f64, v: f64) -> Option<f64> { let (x, y) = self.map(u, v); Some(self.t.natural_at(x, y)) }
    fn in_road(&self, u: f64, v: f64) -> bool {
        let (u, v) = (u / self.su, v / self.sv);
        self.under.chunks_exact(5).any(|r| {
            let (du, dv) = (r[2] - r[0], r[3] - r[1]);
            let l2 = du * du + dv * dv;
            let l2 = if l2 == 0.0 { 1e-9 } else { l2 };
            let t = hi(0.0, lo(1.0, ((u - r[0]) * du + (v - r[1]) * dv) / l2));
            hyp(r[0] + du * t - u, r[1] + dv * t - v) < r[4] + 0.6
        })
    }
    fn overhead(&self, x: f64, y: f64, z0: f64, z1: f64) -> bool { self.decks.iter().any(|d| d.over(x, y, z0, z1)) }
    fn railed(&self) -> bool { self.railed }
}

/// A long span that stays up between its ends (interchange.ts HOLD): longer than `len` it rises from its ends at `grade` to
/// `h` m above the ground and holds that height
fn held(p: &[f64], e: &mut [f64], [h, grade, len]: [f64; 3]) {
    let mut s = vec![0.0];
    for w in p.chunks_exact(2).collect::<Vec<_>>().windows(2) { s.push(s[s.len() - 1] + hyp(w[1][0] - w[0][0], w[1][1] - w[0][1])); }
    let l = s[s.len() - 1];
    if l < len { return; }
    let (first, last) = (e[0], e[e.len() - 1]);
    for (v, s) in e.iter_mut().zip(s) {
        let start = s < l - s;
        *v = hi(*v, lo(h, (if start { first } else { last }) + grade * if start { s } else { l - s }));
    }
}

#[wasm_bindgen]
pub struct GroundKit { s: Batch, d: Decal, tri: Vec<u16>, built: Vec<u8>, z0: f64 }

#[wasm_bindgen]
impl GroundKit {
    /// `at`: where it stands (x, y, its heading's cosine and sine, its stretch along u and v), how its levels are scaled,
    /// whether it stands where it was laid (its decks then take the pipeline's absolute heights, as the city's do: straight
    /// between their points, where the cars on them are), whether its edges are railed, and the height, grade and least
    /// length long spans hold (0: none).
    /// `decks`: `n` of them, each: number, width, span, layer, lanes, one-way, raised by, points, whether it has absolute
    /// heights, then u and v a point, the heights over the ground, the flags, and the absolute heights where it has them
    #[wasm_bindgen(constructor)]
    pub fn new(ground: &GroundTerrain, at: &[f64], under: &[f64], decks: &[f64], n: usize) -> GroundKit {
        let (levels, in_place, hold) = (at[6], at[7] != 0.0, [at[9], at[10], at[11]]);
        let mut o = GroundKit { s: Batch::default(), d: Decal::default(), tri: Vec::new(), built: Vec::new(), z0: 0.0 };
        ground.with(|t| {
            let mut env = Site { t, x: at[0], y: at[1], ch: at[2], sh: at[3], su: at[4], sv: at[5], railed: at[8] != 0.0, under, decks: &[] };
            o.z0 = env.ground(0.0, 0.0);
            let (mut ds, mut k) = (Vec::new(), 0);
            for _ in 0..n {
                let h = &decks[k..k + 9];
                let (m, abs, span, dh) = (h[7] as usize, h[8] != 0.0, h[2] != 0.0, h[6]);
                k += 9;
                let p = &decks[k..k + 2 * m];
                let (e, fl) = (&decks[k + 2 * m..k + 3 * m], &decks[k + 3 * m..k + 4 * m]);
                k += 4 * m;
                let z = if abs { k += m; &decks[k - m..k] } else { &[] };
                let mut e0 = e.to_vec();
                if !abs && span && hold[0] > 0.0 { held(p, &mut e0, hold); }
                let place = in_place && abs;
                let line: Vec<_> = (0..m).map(|i| {
                    // levels scale the height above the ground; a raised or lowered deck keeps its ends where they meet
                    // the ground; on or below the land as it was (a slip road down into a cutting), as given
                    let h = e0[i];
                    let h = if h < 0.05 { h } else { hi(0.07, hi(0.07, (h - 0.1) * levels) + dh * lo(1.0, hi(0.0, (h - 0.5) / 2.5))) };
                    // in place: the ground the pipeline set the deck on (z - e) and the height over it
                    (p[2 * i] * env.su, p[2 * i + 1] * env.sv, if place { z[i] - e[i] + h } else { h }, fl[i] as u8)
                }).collect();
                let d = Deck::new(Make { k: h[0], w: h[1], span, layer: h[3] as u8, lanes: h[4], oneway: h[5] != 0.0, abs: place, ..Default::default() }, &line, &env);
                o.built.push(d.is_some() as u8);
                ds.extend(d);
            }
            resolve(&mut ds);
            env.decks = &ds;
            o.s.begin(0);
            o.d.begin(0, false);
            (o.s.z0, o.d.z0) = (o.z0, o.z0);
            for (i, d) in ds.iter().enumerate() {
                d.build(&env, &mut o.s, &mut o.d);
                o.tri.resize(o.s.idx.len() / 3, i as u16);
            }
        });
        o
    }
    pub fn z0(&self) -> f64 { self.z0 }
    /// which of the decks given were long enough to make
    pub fn built(&self) -> Vec<u8> { self.built.clone() }
    /// the deck each triangle of the solid is of
    pub fn tri(&self) -> Vec<u16> { self.tri.clone() }
    pub fn positions(&self) -> Vec<f32> { self.s.p.clone() }
    pub fn colors(&self) -> Vec<u8> { self.s.col.clone() }
    pub fn layers(&self) -> Vec<u8> { self.s.layer.clone() }
    pub fn indices(&self) -> Vec<u32> { self.s.idx.clone() }
    pub fn paint_positions(&self) -> Vec<f32> { self.d.p.clone() }
    pub fn paint_uvs(&self) -> Vec<f32> { self.d.uv.clone() }
    pub fn paint_params(&self) -> Vec<u8> { self.d.prm.clone() }
    pub fn paint_indices(&self) -> Vec<u32> { self.d.idx.clone() }
}
