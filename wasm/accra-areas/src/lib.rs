//! Areas that notice who comes in and who goes out: a circle or an outline on the map, from a height to a height, and who it notices. Whoever
//! moves things looks them up here: the game's people and vehicles (accra-phys areas.rs), the animals (accra-animals).
//!
//! Cost: a grid of 64 m cells says which areas may hold a place, so a look costs what is near, not how many areas there are.
use std::collections::HashMap;

const CELL: f64 = 64.0;
/// who an area notices, a bit each
pub const PLAYER: u32 = 1;
pub const PEOPLE: u32 = 2;
pub const VEHICLES: u32 = 4;
pub const ANIMALS: u32 = 8;

struct Area {
    who: u32,
    low: f32,
    high: f32,
    /// a circle's radius (its middle the one point), or 0: an outline of points (x, z)
    r: f64,
    pts: Vec<[f64; 2]>,
}
impl Area {
    fn holds(&self, x: f64, y: f64, z: f64) -> bool {
        if y < self.low as f64 || y > self.high as f64 {
            return false;
        }
        if self.r > 0.0 {
            let c = self.pts[0];
            return (x - c[0]).powi(2) + (z - c[1]).powi(2) <= self.r * self.r;
        }
        let (mut inside, mut j) = (false, self.pts.len() - 1);
        for i in 0..self.pts.len() {
            let (a, b) = (self.pts[i], self.pts[j]);
            if (a[1] > z) != (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0] {
                inside = !inside;
            }
            j = i;
        }
        inside
    }
}

#[derive(Default)]
pub struct Areas {
    all: Vec<Area>,
    grid: HashMap<(i32, i32), Vec<u32>>,
    /// who is where: the area and the one in it, at the last look and at this one
    was: Vec<(u32, u32)>,
    now: Vec<(u32, u32)>,
}

impl Areas {
    /// All of them anew: an area after another, its who, lowest and highest height, radius (0: an outline), how many points,
    /// then each point's x and z (three.js). Who is in one now is noticed again.
    pub fn set(&mut self, d: &[f64]) {
        self.all.clear();
        self.grid.clear();
        self.was.clear();
        let mut o = 0;
        while o + 5 <= d.len() {
            let n = d[o + 4] as usize;
            if o + 5 + n * 2 > d.len() {
                break;
            }
            let pts: Vec<[f64; 2]> = d[o + 5..o + 5 + n * 2].chunks_exact(2).map(|p| [p[0], p[1]]).collect();
            let a = Area { who: d[o] as u32, low: d[o + 1] as f32, high: d[o + 2] as f32, r: d[o + 3], pts };
            o += 5 + n * 2;
            let k = self.all.len() as u32;
            // (one that is no shape stays in its place, holding nobody: the numbers are the page's)
            if (a.r > 0.0 && n == 1) || (a.r <= 0.0 && n >= 3) {
                let (mut lo, mut hi) = ([f64::MAX; 2], [f64::MIN; 2]);
                for p in &a.pts {
                    for i in 0..2 {
                        lo[i] = lo[i].min(p[i] - a.r);
                        hi[i] = hi[i].max(p[i] + a.r);
                    }
                }
                let c = |v: f64| (v / CELL).floor() as i32;
                for i in c(lo[0])..=c(hi[0]) {
                    for j in c(lo[1])..=c(hi[1]) {
                        self.grid.entry((i, j)).or_default().push(k);
                    }
                }
            }
            self.all.push(a);
        }
    }
    pub fn len(&self) -> usize {
        self.all.len()
    }
    pub fn is_empty(&self) -> bool {
        self.all.is_empty()
    }
    /// whether area `k` holds a place
    pub fn holds(&self, k: usize, x: f64, y: f64, z: f64) -> bool {
        self.all[k].holds(x, y, z)
    }
    /// one at a place (three.js), of a kind (the bits above), by a number of its own
    pub fn mark(&mut self, x: f64, y: f64, z: f64, who: u32, id: u32) {
        let Some(l) = self.grid.get(&((x / CELL).floor() as i32, (z / CELL).floor() as i32)) else { return };
        for &k in l {
            let a = &self.all[k as usize];
            if a.who & who != 0 && a.holds(x, y, z) {
                self.now.push((k, id));
            }
        }
    }
    /// all are marked: who went out and who came in since the last time (the area, in or out, who)
    pub fn told(&mut self, mut say: impl FnMut(u32, bool, u32)) {
        for (from, to, came) in [(&self.was, &self.now, false), (&self.now, &self.was, true)] {
            for e in from.iter().filter(|e| !to.contains(e)) {
                say(e.0, came, e.1);
            }
        }
        std::mem::swap(&mut self.was, &mut self.now);
        self.now.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn comes_and_goes() {
        let mut a = Areas::default();
        // a circle that notices animals, an outline that notices people
        a.set(&[ANIMALS as f64, -1.0, 3.0, 5.0, 1.0, 0.0, 0.0, PEOPLE as f64, -1.0, 3.0, 0.0, 4.0, 60.0, 60.0, 70.0, 60.0, 70.0, 70.0, 60.0, 70.0]);
        assert_eq!(a.len(), 2);
        let mut look = |at: &[(f64, f64, f64, u32, u32)]| {
            for p in at {
                a.mark(p.0, p.1, p.2, p.3, p.4);
            }
            let mut v = vec![];
            a.told(|k, came, id| v.push((k, came, id)));
            v
        };
        assert_eq!(look(&[(1.0, 0.0, 1.0, ANIMALS, 7), (1.0, 0.0, 1.0, PEOPLE, 7)]), [(0, true, 7)]);
        assert_eq!(look(&[(2.0, 0.0, 1.0, ANIMALS, 7)]), []);
        // (over it, as a bird is; across a cell of the grid)
        assert_eq!(look(&[(2.0, 9.0, 1.0, ANIMALS, 7), (65.0, 0.0, 65.0, PEOPLE, 2), (65.0, 0.0, 65.0, ANIMALS, 3)]), [(0, false, 7), (1, true, 2)]);
        assert_eq!(look(&[]), [(1, false, 2)]);
    }
}
