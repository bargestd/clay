//! What has touched the ground lately: the feet, hooves, paws and tyres the game's, the street's and the animals'
//! workers tell (wasm/accra-touch; docs/research/sea-shore/03-interaction.md, 4.1), in one ring in the order they came.
//! Each list is written into `room` as it was sent and put in by `take`: places about one origin of this ring's own, times
//! on this worker's clock. The prints are made of them as they come (prints.rs); the shore playground reads them back (`since`).
use crate::prints::Prints;
use crate::splash::Splashes;
use crate::wash::Wash;
use accra_touch::{read_head, Touch, WORDS};
use wasm_bindgen::prelude::*;

/// (a mark's place is kept to a millimetre: f32 about an origin nearer than this, m)
const FAR: f64 = 2048.0;
const WHO: usize = 4;
const WHAT: usize = 8;

#[wasm_bindgen]
pub struct Touches {
    ring: Vec<[u32; WORDS]>,
    /// records put in since the start; the next one's place in the ring is its low bits
    all: u32,
    lost: u32,
    inbox: Vec<[u32; WORDS]>,
    pub(crate) ox: f64,
    pub(crate) oz: f64,
    /// how many of each kind each writer has told
    by: [u32; WHO * WHAT],
    /// what they leave in the sand (prints.rs), once it is asked for
    pub(crate) marks: Prints,
    /// the sea's water, as the page last told it (wash.rs)
    pub(crate) wash: Wash,
    /// what the water does about them (splash.rs), once it is asked for
    pub(crate) splash: Splashes,
}

#[wasm_bindgen]
impl Touches {
    /// the last `most` records are kept (a power of two)
    #[wasm_bindgen(constructor)]
    pub fn new(most: usize) -> Touches {
        Touches { ring: vec![[0; WORDS]; most.next_power_of_two()], all: 0, lost: 0, inbox: Vec::new(), ox: 0.0, oz: 0.0, by: [0; WHO * WHAT], marks: Prints::default(), wash: Wash::default(), splash: Splashes::default() }
    }
    /// where a list of `n` records of 32 bytes, its header one of them, is to be written
    pub fn room(&mut self, n: usize) -> *mut u32 {
        if self.inbox.len() < n {
            self.inbox.resize(n, [0; WORDS]);
        }
        self.inbox.as_mut_ptr() as *mut u32
    }
    /// the list in `room` put in, sent at `now` (s, this worker's clock); how many
    pub fn take(&mut self, now: f32) -> usize {
        let Some(h) = self.inbox.first() else { return 0 };
        let (ox, oz, n, lost, who) = read_head(h);
        let n = n.min(self.inbox.len() - 1);
        self.lost += lost;
        if (ox - self.ox).abs() > FAR || (oz - self.oz).abs() > FAR {
            let (dx, dz) = ((self.ox - ox) as f32, (self.oz - oz) as f32);
            (self.ox, self.oz) = (ox, oz);
            for w in &mut self.ring {
                (w[0], w[1]) = ((f32::from_bits(w[0]) + dx).to_bits(), (f32::from_bits(w[1]) + dz).to_bits());
            }
            self.marks.moved(dx, dz);
        }
        let (dx, dz) = ((ox - self.ox) as f32, (oz - self.oz) as f32);
        let prints = self.marks.on();
        for k in 1..=n {
            let mut t = Touch::read(&self.inbox[k]);
            t.x += dx;
            t.z += dz;
            t.t += now;
            self.by[(who as usize).min(WHO - 1) * WHAT + (t.what() as usize).min(WHAT - 1)] += 1;
            let at = self.all as usize & (self.ring.len() - 1);
            self.ring[at] = t.words();
            self.all = self.all.wrapping_add(1);
            let mut q = self.wash.at(t.x + self.ox as f32, t.z + self.oz as f32);
            // (whoever told of a body in the water told how high the water stands: out past the wash, which is all that is known here)
            if t.what() == accra_touch::BODY && t.flags() & accra_touch::WET != 0 {
                let w = q.filter(|q| q.depth > 0.004).unwrap_or(crate::read::Water { level: t.y, depth: 1.7, speed: 0.0, s: -50.0, tip: 0.0, high: 0.0, foot: t.y, start: 1.7, up: [0.0; 2] });
                q = Some(crate::read::Water { level: t.y, ..w });
            }
            // (no print is left under more than a hand's breadth of water: the sand there is never still)
            if prints && !q.is_some_and(|q| q.depth > 0.12) && t.what() != accra_touch::BODY { self.marks.put(&t); }
            let up = match &q {
                Some(q) if self.splash.stirs && q.depth > 0.02 => {
                    let s = |dx: f32, dz: f32| self.wash.at(t.x + self.ox as f32 + dx, t.z + self.oz as f32 + dz).map_or(0.0, |p| (p.s - q.s) * 2.0);
                    [s(0.5, 0.0), s(0.0, 0.5)]
                }
                _ => [0.0; 2],
            };
            self.splash.mark(&t, who as usize, q, up, t.y);
        }
        n
    }
    /// how many so far, how many the writers had no room for, then how many of each kind (0 to 7) from each writer (0 to 3)
    pub fn told(&self) -> Vec<u32> {
        let mut v = vec![self.all, self.lost];
        v.extend(self.by);
        v
    }
    /// the records from number `from` on (those still kept), after a header as the writers' (origin, how many)
    pub fn since(&self, from: u32) -> Vec<u32> {
        let n = (self.all.wrapping_sub(from) as usize).min(self.ring.len()).min(self.all as usize);
        let mut v = Vec::with_capacity((n + 1) * WORDS);
        let (a, b) = (self.ox.to_bits(), self.oz.to_bits());
        v.extend([a as u32, (a >> 32) as u32, b as u32, (b >> 32) as u32, n as u32, self.lost, self.all, 0]);
        for k in 0..n {
            v.extend(self.ring[self.all.wrapping_sub((n - k) as u32) as usize & (self.ring.len() - 1)]);
        }
        v
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use accra_touch::{kind, Writer, BY_ANIMALS, BY_GAME, FOOT, HOOF};

    fn send(t: &mut Touches, w: &mut Writer, now: f32) {
        let (p, n) = w.sheet();
        let r = t.room(n + 1);
        unsafe { std::ptr::copy_nonoverlapping(p, r, (n + 1) * WORDS) };
        assert_eq!(t.take(now), n);
        w.clear();
    }
    fn mark(what: u32, at: f32) -> Touch { Touch { x: 0.0, z: 0.0, y: 2.0, t: at, dir: 0.5, kind: kind(what, 0.28, 1, 0, 9), press: 40.0, len: 0.0 } }

    #[test]
    fn two_writers_and_a_long_way() {
        let (mut t, mut g, mut a) = (Touches::new(8), Writer::new(BY_GAME), Writer::new(BY_ANIMALS));
        g.window(9000.0, 5300.0, 30.0, 4);
        a.window(8990.0, 5290.0, 30.0, 4);
        g.push(9001.25, 5301.5, mark(FOOT, 0.0));
        g.pass(0.1);
        g.push(9002.0, 5300.75, mark(FOOT, 0.0));
        a.push(8985.5, 5295.25, mark(HOOF, 0.0));
        send(&mut t, &mut g, 10.0);
        send(&mut t, &mut a, 10.5);
        let v = t.since(0);
        let rec = |v: &[u32], k: usize| { let w: [u32; WORDS] = v[(k + 1) * WORDS..(k + 2) * WORDS].try_into().unwrap(); Touch::read(&w) };
        let h = |v: &[u32]| { let w: [u32; WORDS] = v[..WORDS].try_into().unwrap(); read_head(&w) };
        let (ox, oz, n, ..) = h(&v);
        assert_eq!(n, 3);
        let want = [(9001.25, 5301.5, 9.9, FOOT), (9002.0, 5300.75, 10.0, FOOT), (8985.5, 5295.25, 10.5, HOOF)];
        for (k, w) in want.iter().enumerate() {
            let r = rec(&v, k);
            assert!((ox + r.x as f64 - w.0).abs() < 1e-3 && (oz + r.z as f64 - w.1).abs() < 1e-3 && (r.t - w.2).abs() < 1e-4 && r.what() == w.3 && r.whose() == 9 && (r.size() - 0.28).abs() < 1e-6, "{k}");
        }
        let c = t.told();
        assert_eq!((c[0], c[2 + 8 + FOOT as usize], c[2 + 24 + HOOF as usize]), (3, 2, 1));
        // five kilometres on, the origin goes along and what is kept stays where it was in the world; the ring keeps its last
        g.window(14000.0, 5300.0, 30.0, 4);
        for k in 0..3 { for j in 0..3 { g.push(14000.0 + j as f64, 5300.0 + k as f64, mark(FOOT, 0.0)); } send(&mut t, &mut g, 20.0 + k as f32); }
        let v = t.since(0);
        let (ox, oz, n, _, all) = h(&v);
        assert_eq!((n, all), (8, 12));
        assert!((ox + rec(&v, 7).x as f64 - 14002.0).abs() < 1e-3 && (oz + rec(&v, 7).z as f64 - 5302.0).abs() < 1e-3);
        assert_eq!(h(&t.since(10)).2, 2);
        assert_eq!(h(&t.since(12)).2, 0);
    }
}
