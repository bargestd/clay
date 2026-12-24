//! Which of its models each placement of a batch is drawn with, near, middle or far, by how far off the eye is for its size
//! (src/render/placedAssets.ts; the boats' models: craft.rs), and each level's placements side by side as its instanced draw takes
//! them: the page's buffers are views of this memory and are sent as they lie. A pick is one pass over the placements when the eye has
//! moved, a batch's rows are laid out again only when one of them changes its level; nothing is made after a batch is in.
use crate::{craft::LEVELS, run::SHADE, view};

/// the numbers an instance has, stream by stream: its matrix, its colour, its waterline, and from the water its buoyancy, the rates of
/// that, and how it stands at her sides (src/render/kit/material.ts FLOAT_PARS)
pub const STREAMS: [usize; 6] = [16, 3, 1, 4, 3, 4];
/// those from here on come with the water's answers
const RIDES: usize = 3;
/// a placement goes back to a nearer model only this much inside the distance it left it at, so it does not go to and fro on the line
const BACK: f32 = 0.9;

pub struct Batch {
    n: usize,
    /// what the page gave (an empty stream: it has none)
    given: [Vec<f32>; STREAMS.len()],
    /// each one's stretch, and the level it is drawn with
    size: Vec<f32>,
    level: Vec<u8>,
    /// and whether it is drawn at all: a boat under way that is out of the picture is not
    seen: Vec<bool>,
    /// from how far off (m) the models after the first are drawn, of a placement of its own size
    far: Vec<f32>,
    /// the placements by level, and how many each has
    order: Vec<u32>,
    pub counts: [u32; LEVELS],
    /// stream by stream, level by level, room for all of them in each
    pub out: [Vec<f32>; STREAMS.len()],
    /// it is to be laid out whether or not a level changes
    fresh: bool,
}

impl Batch {
    fn new(given: [&[f32]; STREAMS.len()], far: &[f32]) -> Batch {
        let n = given[0].len() / STREAMS[0];
        let given = given.map(|g| g.to_vec());
        let out = std::array::from_fn(|s| vec![0.0; if given[s].is_empty() { 0 } else { n * STREAMS[s] * LEVELS }]);
        let mut b = Batch { n, given, size: vec![1.0; n], level: vec![0; n], seen: vec![true; n], far: far.to_vec(), order: vec![0; n], counts: [0; LEVELS], out, fresh: true };
        for k in 0..n { b.sized(k); }
        b
    }
    pub fn len(&self) -> usize { self.n }
    fn sized(&mut self, k: usize) {
        let m = &self.given[0][k * 16..k * 16 + 12];
        self.size[k] = (0..3).map(|a| m[a * 4] * m[a * 4] + m[a * 4 + 1] * m[a * 4 + 1] + m[a * 4 + 2] * m[a * 4 + 2]).fold(1e-6, f32::max).sqrt();
    }
    fn pick(&mut self, eye: [f32; 3], times: f32) -> bool {
        let mut moved = self.fresh;
        for k in 0..self.n {
            let m = &self.given[0][k * 16 + 12..k * 16 + 15];
            let d2 = (m[0] - eye[0]) * (m[0] - eye[0]) + (m[1] - eye[1]) * (m[1] - eye[1]) + (m[2] - eye[2]) * (m[2] - eye[2]);
            let was = self.level[k];
            let mut l = 0;
            for (i, far) in self.far.iter().enumerate() {
                let at = far * times * self.size[k] * if was > i as u8 { BACK } else { 1.0 };
                l += (d2 > at * at) as u8;
            }
            moved |= l != was;
            self.level[k] = l;
        }
        if moved { self.lay(0..STREAMS.len(), true); }
        self.fresh = false;
        moved
    }
    fn lay(&mut self, streams: std::ops::Range<usize>, order: bool) {
        if order {
            self.counts = [0; LEVELS];
            for (l, _) in self.level.iter().zip(&self.seen).filter(|v| *v.1) { self.counts[*l as usize] += 1; }
            let mut at = 0;
            for l in 0..LEVELS { for k in 0..self.n { if self.level[k] == l as u8 && self.seen[k] { self.order[at] = k as u32; at += 1; } } }
        }
        for s in streams {
            let (w, given) = (STREAMS[s], &self.given[s]);
            if given.is_empty() { continue; }
            let mut from = 0;
            for l in 0..LEVELS {
                let to = &mut self.out[s][l * self.n * w..(l + 1) * self.n * w];
                let those = &self.order[from..from + self.counts[l] as usize];
                for (o, k) in to.chunks_exact_mut(w).zip(those) { o.copy_from_slice(&given[*k as usize * w..(*k as usize + 1) * w]); }
                from += those.len();
            }
        }
    }
    /// which placement a level's i'th is
    pub fn whose(&self, level: usize, i: usize) -> usize {
        let from: u32 = self.counts[..level].iter().sum();
        self.order.get(from as usize + i).map_or(0, |k| *k as usize)
    }
    /// one of them stands elsewhere
    pub fn put(&mut self, k: usize, m: &[f32]) {
        self.given[0][k * 16..k * 16 + 16].copy_from_slice(m);
        self.sized(k);
        self.fresh = true;
    }
    /// all of them do, every frame: boats under way (run.rs), `m` where they are now, seen from `eye`. Whether another model is drawn for
    /// one of them, or one has come into the picture or gone out of it (her shadow with her: run.rs SHADE; one too far off to be seen has a
    /// matrix of nothing): then all their numbers are laid out again, else their places alone
    pub fn go(&mut self, m: &[f32], eye: [f32; 3], times: f32) -> bool {
        if m.len() != self.given[0].len() { return false; }
        self.given[0].copy_from_slice(m);
        let view = view::now();
        for k in 0..self.n {
            self.sized(k);
            let m = &m[k * 16..k * 16 + 16];
            let seen = m[5] != 0.0 && view::sees(&view, [m[12] as f64, 1.0, m[14] as f64], 7.0 + SHADE);
            self.fresh |= seen != self.seen[k];
            self.seen[k] = seen;
        }
        let other = self.pick(eye, times);
        if !other { self.lay(0..1, false); }
        other
    }
    /// what the water does with them
    pub fn ride(&mut self, r: [&[f32]; STREAMS.len() - RIDES]) {
        for (g, r) in self.given[RIDES..].iter_mut().zip(r) { if g.len() == r.len() { g.copy_from_slice(r); } }
        self.lay(RIDES..STREAMS.len(), false);
    }
}

#[derive(Default)]
pub struct Levels {
    pub list: Vec<Batch>,
    /// the batches the last pick laid out again
    pub changed: Vec<u32>,
}
impl Levels {
    /// a batch: its placements stream by stream, and from how far off its middle and far models are drawn (m); which it is
    pub fn add(&mut self, given: [&[f32]; STREAMS.len()], far: &[f32]) -> usize {
        self.list.push(Batch::new(given, far));
        self.changed.reserve(self.list.len());
        self.list.len() - 1
    }
    /// the eye at `eye`, the distances `times` as far (Quality.assetLods): how many batches changed
    pub fn pick(&mut self, eye: [f32; 3], times: f32) -> usize {
        self.changed.clear();
        for (i, b) in self.list.iter_mut().enumerate() { if b.pick(eye, times) { self.changed.push(i as u32); } }
        self.changed.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn at(x: f32, s: f32) -> [f32; 16] { [s, 0.0, 0.0, 0.0, 0.0, s, 0.0, 0.0, 0.0, 0.0, s, 0.0, x, 0.0, 0.0, 1.0] }

    /// boats under way: those out of the picture are in no level's draw, the others stand where they are, each with her own numbers
    #[test]
    fn levels_in_view() {
        let n = 30;
        let place = |t: f32| -> Vec<f32> { (0..n).flat_map(|k| { let a = k as f32 * 0.21 + t; let mut m = at(300.0 * a.sin(), 1.0); m[14] = -300.0 * a.cos(); m }).collect() };
        let c: Vec<f32> = (0..n).flat_map(|k| [k as f32; 3]).collect();
        let mut l = Levels::default();
        let b = l.add([&place(0.0), &c, &[], &[], &[], &[]], &[16.0, 60.0]);
        let q = &mut l.list[b];
        let (mut few, mut again) = (n, 0);
        for i in 0..400 {
            let (m, v) = (place(i as f32 * 0.003), view::tests::level([0.0, 2.0, 0.0], i as f64 * 0.01, None));
            view::tell(Some(v));
            again += q.go(&m, [0.0, 2.0, 0.0], 1.0) as usize;
            let count = q.counts.iter().sum::<u32>() as usize;
            few = few.min(count);
            let mut drawn = vec![false; n];
            for (level, count) in q.counts.iter().enumerate() { for i in 0..*count as usize {
                let (k, o) = (q.whose(level, i), level * n + i);
                drawn[k] = true;
                assert!(q.out[0][o * 16..o * 16 + 16] == m[k * 16..k * 16 + 16] && q.out[1][o * 3] == k as f32);
            } }
            for k in 0..n { assert!(drawn[k] || !v.sees([m[k * 16 + 12] as f64, 1.0, m[k * 16 + 14] as f64], 40.0)); }
        }
        view::tell(None);
        assert!(q.go(&place(0.0), [0.0; 3], 1.0) && q.counts == [0, 0, n as u32]);
        assert!(few < n / 2 && again < 200, "{few} {again}");
    }
    /// every placement is in one level's draw, the nearer in the finer model, a larger one longer, none to and fro on the line; its other
    /// numbers go with it
    #[test]
    fn levels_pick() {
        let n = 40;
        let m: Vec<f32> = (0..n).flat_map(|k| at(k as f32 * 3.0, 1.0)).chain(at(30.0, 2.0)).collect();
        let c: Vec<f32> = (0..=n).flat_map(|k| [k as f32; 3]).collect();
        let (a, v, w): (Vec<f32>, Vec<f32>, Vec<f32>) = (vec![0.0; (n + 1) * 4], vec![0.0; (n + 1) * 3], vec![]);
        let mut l = Levels::default();
        let b = l.add([&m, &c, &[], &a, &v, &w], &[16.0, 60.0]);
        assert!(l.pick([0.0; 3], 1.0) == 1 && l.changed == [0]);
        // 0 to 15 m: six; to 60 m: fifteen and the one twice as large, which is near till 32 m
        let q = &l.list[b];
        assert_eq!(q.counts, [7, 15, 19]);
        let mut seen = vec![0; n + 1];
        for (level, count) in q.counts.iter().enumerate() {
            for i in 0..*count as usize {
                let k = q.whose(level, i);
                seen[k] += 1;
                let o = (level * (n + 1) + i) * 16;
                assert_eq!(q.out[0][o..o + 16], m[k * 16..k * 16 + 16]);
                assert_eq!(q.out[1][(level * (n + 1) + i) * 3], k as f32);
            }
        }
        assert!(seen.iter().all(|s| *s == 1));
        // the eye a little to and fro: nothing changes; no eye at all: nothing is laid out
        assert_eq!(l.pick([0.4, 0.0, 0.0], 1.0), 0);
        assert_eq!(l.pick([-0.9, 0.0, 0.0], 1.0), 1);
        assert_eq!(l.pick([0.4, 0.0, 0.0], 1.0), 0);
        // the water's answers follow the order; one of them dragged off is far
        let a: Vec<f32> = (0..=n).flat_map(|k| [k as f32; 4]).collect();
        l.list[b].ride([&a, &v, &w]);
        let q = &l.list[b];
        for (level, count) in q.counts.iter().enumerate() { for i in 0..*count as usize { assert_eq!(q.out[3][(level * (n + 1) + i) * 4], q.whose(level, i) as f32); } }
        l.list[b].put(0, &at(900.0, 1.0));
        assert_eq!(l.pick([0.4, 0.0, 0.0], 1.0), 1);
        let q = &l.list[b];
        assert!((0..q.counts[2] as usize).any(|i| q.whose(2, i) == 0));
        // half as far on a lower preset
        l.pick([0.0; 3], 0.5);
        assert_eq!(l.list[b].counts[0], 2 + 0);
    }
}
