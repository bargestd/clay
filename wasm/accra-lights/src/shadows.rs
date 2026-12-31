//! The few placed lights that throw shadows (Quality.lightShadows): which of the lights in view have a place in the
//! atlas, and which places are drawn again this frame. What stands still is drawn once and kept; a light whose place or
//! beam changed, or by which something moved (`touch`), is drawn again, the longest waiting first, a few a frame.
//! A spot, a panel or a disc is one tile; a light that shines all round, or a tube, six, on the world's axes.

use crate::placed::{cross, EXT};
use crate::REC;

/// floats a view to draw: its tile, the light's place (3), the view's right (3), up (3) and forward (3), the tangent of its
/// half angle, near, far
pub const JOB: usize = 16;
/// a light already in the atlas counts for this much more, so two of a kind do not swap places back and forth
const KEEP: f32 = 1.4;
/// half the angle a panel's one view takes in (its tangent): the shader has the same (src/render/lights/shapes.ts)
pub const PANEL_TAN: f32 = 2.75;
pub const NEAR: f32 = 0.06;

#[derive(Clone, Copy, Default)]
struct Held {
    key: f32,
    tile: usize,
    tiles: usize,
    /// what it was drawn as; 0: not drawn yet
    drawn: u64,
    dirty: bool,
    waited: u32,
    wanted: bool,
    at: [f32; 4],
}

#[derive(Default)]
pub struct Pool {
    tiles: usize,
    most: usize,
    redraws: usize,
    held: Vec<Held>,
    want: Vec<(f32, usize)>,
    pub jobs: Vec<f32>,
}

fn print_of(r: &[f32], e: &[f32]) -> u64 {
    let mut h = 0xcbf2_9ce4_8422_2325u64;
    for x in r[..8].iter().chain(&e[..6]) { h = (h ^ x.to_bits() as u64).wrapping_mul(0x100_0000_01b3); }
    h | 1
}

impl Pool {
    pub fn set(&mut self, tiles: usize, most: usize, redraws: usize) {
        *self = Pool { tiles: tiles.min(31), most, redraws, ..Default::default() };
    }
    /// something moved within r of p: the lights that reach it are drawn again
    pub fn touch(&mut self, p: [f32; 3], r: f32) {
        for h in &mut self.held {
            let d = (h.at[0] - p[0]).powi(2) + (h.at[1] - p[1]).powi(2) + (h.at[2] - p[2]).powi(2);
            if d < (h.at[3] + r).powi(2) { h.dirty = true; }
        }
    }
    /// the first tile (from 1) of a light that is drawn, else 0
    pub fn tile_of(&self, key: f32) -> u32 {
        self.held.iter().find(|h| h.key == key && h.drawn != 0).map_or(0, |h| h.tile as u32 + 1)
    }
    fn room(&self, n: usize) -> Option<usize> {
        (0..(self.tiles + 1).saturating_sub(n)).find(|&t| self.held.iter().all(|h| t + n <= h.tile || h.tile + h.tiles <= t))
    }

    /// this frame's lights in view (score, slot): who has a place, and the views to draw
    pub fn pick(&mut self, lights: impl Iterator<Item = (f32, usize)>, recs: &[f32], ext: &[f32]) {
        self.jobs.clear();
        if self.tiles == 0 || self.most == 0 { return; }
        let mut want = std::mem::take(&mut self.want);
        want.clear();
        for (score, s) in lights {
            if ext[s * EXT + 14] < 0.5 { continue; }
            let k = if self.held.iter().any(|h| h.key == ext[s * EXT + 16]) { KEEP } else { 1.0 };
            want.push((score * k, s));
        }
        want.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
        want.truncate(self.most);
        for h in &mut self.held { h.wanted = false; }
        for &(_, s) in &want {
            if let Some(h) = self.held.iter_mut().find(|h| h.key == ext[s * EXT + 16]) { h.wanted = true; }
        }
        for &(_, s) in &want {
            let (r, e) = (&recs[s * REC..(s + 1) * REC], &ext[s * EXT..(s + 1) * EXT]);
            let tiles = if e[0] == 1.0 || (e[0] == 0.0 && r[7] < -1.0) { 6 } else { 1 };
            let mut i = self.held.iter().position(|h| h.key == e[16]);
            if let Some(k) = i { if self.held[k].tiles != tiles { self.held.swap_remove(k); i = None; } }
            let i = match i {
                Some(i) => i,
                None => {
                    let mut at = self.room(tiles);
                    if at.is_none() {
                        // (a light no longer in the picks gives up its place only when the place is needed)
                        self.held.retain(|h| h.wanted);
                        at = self.room(tiles);
                    }
                    let Some(tile) = at else { continue };
                    self.held.push(Held { key: e[16], tile, tiles, dirty: true, waited: u32::MAX / 2, wanted: true, ..Default::default() });
                    self.held.len() - 1
                }
            };
            let h = &mut self.held[i];
            h.at = [r[0], r[1], r[2], r[3]];
            if h.drawn != print_of(r, e) { h.dirty = true; }
        }
        // the ones to draw: never drawn first, then the longest waiting
        for h in &mut self.held { if h.dirty { h.waited = h.waited.saturating_add(1); } }
        for _ in 0..self.redraws {
            let Some(i) = (0..self.held.len()).filter(|&i| self.held[i].dirty && self.held[i].wanted).max_by_key(|&i| self.held[i].waited) else { break };
            let Some(&(_, s)) = want.iter().find(|w| ext[w.1 * EXT + 16] == self.held[i].key) else { break };
            let (r, e) = (&recs[s * REC..(s + 1) * REC], &ext[s * EXT..(s + 1) * EXT]);
            let h = &mut self.held[i];
            (h.dirty, h.waited, h.drawn) = (false, 0, print_of(r, e));
            for f in 0..h.tiles {
                let (right, fwd, tan) = if h.tiles == 1 {
                    let tan = if e[0] > 0.0 { PANEL_TAN } else { let c = r[7].max(0.17); (1.0 - c * c).sqrt() / c * 1.05 };
                    ([e[1], e[2], e[3]], [r[4], r[5], r[6]], tan)
                } else {
                    let s = if f & 1 == 0 { 1.0 } else { -1.0 };
                    match f >> 1 { 0 => ([0.0, 0.0, s], [s, 0.0, 0.0], 1.0), 1 => ([s, 0.0, 0.0], [0.0, s, 0.0], 1.0), _ => ([-s, 0.0, 0.0], [0.0, 0.0, s], 1.0) }
                };
                let up = cross(right, fwd);
                self.jobs.push((h.tile + f) as f32);
                self.jobs.extend_from_slice(&r[..3]);
                self.jobs.extend_from_slice(&right);
                self.jobs.extend_from_slice(&up);
                self.jobs.extend_from_slice(&fwd);
                self.jobs.extend_from_slice(&[tan, NEAR, r[3]]);
            }
        }
        self.want = want;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn spot(x: f32, key: f32) -> (Vec<f32>, Vec<f32>) {
        let (mut r, mut e) = (vec![0.0; REC], vec![0.0; EXT]);
        r[0] = x; r[3] = 10.0; r[5] = -1.0; r[7] = 0.7; r[11] = 0.9;
        e[1] = 1.0; e[14] = 1.0; e[16] = key;
        (r, e)
    }

    #[test]
    fn a_still_light_is_drawn_once_and_again_when_something_moves() {
        let (mut p, (r, e)) = (Pool::default(), spot(0.0, 5.0));
        p.set(16, 4, 2);
        p.pick([(1.0, 0)].into_iter(), &r, &e);
        assert_eq!((p.jobs.len() / JOB, p.tile_of(5.0)), (1, 1));
        p.pick([(1.0, 0)].into_iter(), &r, &e);
        assert_eq!(p.jobs.len(), 0);
        p.touch([50.0, 0.0, 0.0], 1.0);
        p.pick([(1.0, 0)].into_iter(), &r, &e);
        assert_eq!(p.jobs.len(), 0);
        p.touch([5.0, 0.0, 0.0], 1.0);
        p.pick([(1.0, 0)].into_iter(), &r, &e);
        assert_eq!(p.jobs.len() / JOB, 1);
    }

    #[test]
    fn only_so_many_lights_and_redraws() {
        let mut p = Pool::default();
        p.set(16, 4, 2);
        let (mut r, mut e) = (vec![], vec![]);
        for i in 0..9 { let (a, b) = spot(i as f32, i as f32 + 1.0); r.extend(a); e.extend(b); }
        for k in 0..5 {
            p.pick((0..9).map(|i| (9.0 - i as f32, i)), &r, &e);
            assert_eq!(p.jobs.len() / JOB, if k < 2 { 2 } else { 0 });
        }
        assert_eq!((1..=9).filter(|&k| p.tile_of(k as f32) > 0).count(), 4);
        // an all-round light takes six tiles beside them
        r[7] = -2.0;
        p.pick((0..9).map(|i| (9.0 - i as f32, i)), &r, &e);
        assert_eq!(p.jobs.len() / JOB, 6);
    }
}
