//! The city's own waters, for the physics: the lakes, ponds, lagoons and rivers the pipeline laid a bed under (data water.json; as the
//! editor reshaped them), each flat at its level, and the way its rivers run: along the nearer of their two banks, to the end that lies
//! nearer the sea (the south). The ground under them is the bed (terrain.py inland_depth: 1:7 down from the bank), so the water at a place
//! is there wherever the ground is under the level of the water about it. (The streams the terrain only paints have no bed: nobody floats
//! in them, and they are not here.)
//!
//! Looked up in a grid of cells 64 m wide, made once: a cell knows the banks that go through it and whose water its middle is in, so a
//! place costs a handful of comparisons however many waters there are.
use std::collections::HashMap;

/// a cell, m; and how far past its outline a water may still stand, m (water.worker.ts INLAND_REACH: the drawn edge is the terrain's own)
const CELL: f64 = 64.0;
const REACH: f64 = 12.0;
/// a river in mid-stream, m/s; slower over this far from its bank, m
const RIVER: f64 = 0.45;
const SLOW: f64 = 5.0;

#[derive(Default)]
struct Cell {
    /// the waters whose outlines go through it or near by: which, whether the cell's middle is in it, its edges here (as numbers of `edges`)
    near: Vec<(u32, bool, Vec<u32>)>,
    /// the water it lies in the middle of, no bank near
    whole: Option<u32>,
}

#[derive(Default)]
pub struct Inland {
    levels: Vec<f32>,
    /// how large each is, m2 (in the salt works two hundred ponds lie in one water's outline: the smallest at a place is the one that is there)
    sizes: Vec<f64>,
    edges: Vec<[f64; 4]>,
    /// the way the water goes along each, m/s and the way round the outline (none where it stands)
    runs: Vec<f32>,
    cells: HashMap<(i32, i32), Cell>,
}

fn cell(v: f64) -> i32 {
    (v / CELL).floor() as i32
}
/// the cells a stretch goes through or within `more` m of
fn along(a: [f64; 2], b: [f64; 2], more: f64, f: &mut dyn FnMut((i32, i32))) {
    let l = (b[0] - a[0]).hypot(b[1] - a[1]);
    let n = (l / CELL * 2.0).ceil().max(1.0) as usize;
    let mut last = None;
    for k in 0..=n {
        let t = k as f64 / n as f64;
        let (x, z) = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        // (half a cell on: two marks are at most that far apart)
        let r = more + CELL * 0.25;
        let at = (cell(x - r), cell(x + r), cell(z - r), cell(z + r));
        if last == Some(at) { continue; }
        last = Some(at);
        for i in at.0..=at.1 { for j in at.2..=at.3 { f((i, j)); } }
    }
}
fn to(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> f64 {
    let (dx, dz) = (b[0] - a[0], b[1] - a[1]);
    let l = dx * dx + dz * dz;
    let t = if l > 0.0 { (((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l).clamp(0.0, 1.0) } else { 0.0 };
    (p[0] - a[0] - t * dx).hypot(p[1] - a[1] - t * dz)
}
/// whether the stretches p-q and a-b cross
fn cross(p: [f64; 2], q: [f64; 2], a: [f64; 2], b: [f64; 2]) -> bool {
    let side = |o: [f64; 2], e: [f64; 2], c: [f64; 2]| (e[0] - o[0]) * (c[1] - o[1]) - (e[1] - o[1]) * (c[0] - o[0]) > 0.0;
    side(p, q, a) != side(p, q, b) && side(a, b, p) != side(a, b, q)
}

/// a river's two ends on its outline: the two points farthest from each other, the northern one first
fn ends(ring: &[[f64; 2]]) -> [usize; 2] {
    let (mut o, mut far) = ([0, 0], -1.0);
    for i in 0..ring.len() {
        for j in 0..i {
            let d = (ring[i][0] - ring[j][0]).powi(2) + (ring[i][1] - ring[j][1]).powi(2);
            if d > far { far = d; o = if ring[i][1] < ring[j][1] { [i, j] } else { [j, i] }; }
        }
    }
    o
}
/// the outline of a river drawn as a line: down the one side of it and up the other
fn banks(p: &[[f64; 2]], half: f64) -> Vec<[f64; 2]> {
    let n = p.len();
    if n < 2 { return Vec::new(); }
    let side = |k: usize, s: f64| {
        let (a, b) = (p[k.saturating_sub(1)], p[(k + 1).min(n - 1)]);
        let l = (b[0] - a[0]).hypot(b[1] - a[1]).max(1e-6);
        [p[k][0] - (b[1] - a[1]) / l * half * s, p[k][1] + (b[0] - a[0]) / l * half * s]
    };
    (0..n).map(|k| side(k, 1.0)).chain((0..n).rev().map(|k| side(k, -1.0))).collect()
}

impl Inland {
    /// `v`: one after another a water: what it is (0 standing, 1 a river's outline, 2 a river's line), its level, its width (of a line),
    /// how many points, each x east and z south
    pub fn read(v: &[f64]) -> Inland {
        let mut o = Inland::default();
        let mut i = 0;
        while i + 4 <= v.len() {
            let (kind, level, width, n) = (v[i], v[i + 1], v[i + 2], v[i + 3] as usize);
            i += 4;
            if i + 2 * n > v.len() { break; }
            let mut p: Vec<[f64; 2]> = v[i..i + 2 * n].chunks_exact(2).map(|c| [c[0], c[1]]).collect();
            i += 2 * n;
            if kind > 1.5 { p = banks(&p, 0.5 * width); }
            if p.len() >= 3 { o.water(level as f32, &p, kind > 0.5); }
        }
        o
    }
    fn water(&mut self, level: f32, ring: &[[f64; 2]], river: bool) {
        let id = self.levels.len() as u32;
        self.levels.push(level);
        self.sizes.push(0.5 * (0..ring.len()).map(|k| { let (a, b) = (ring[k], ring[(k + 1) % ring.len()]); a[0] * b[1] - b[0] * a[1] }).sum::<f64>().abs());
        let (mut z0, mut z1) = (f64::INFINITY, f64::NEG_INFINITY);
        let ends = if river { ends(ring) } else { [0, 0] };
        for k in 0..ring.len() {
            let (a, b) = (ring[k], ring[(k + 1) % ring.len()]);
            z0 = z0.min(a[1]); z1 = z1.max(a[1]);
            if a == b { continue; }
            let e = self.edges.len() as u32;
            self.edges.push([a[0], a[1], b[0], b[1]]);
            // (from the upper end to the lower one round the outline, down the one bank; then back up the other)
            let down = (k + ring.len() - ends[0]) % ring.len() < (ends[1] + ring.len() - ends[0]) % ring.len();
            self.runs.push(if !river { 0.0 } else if down { RIVER as f32 } else { -RIVER as f32 });
            // (every edge between a place and its cell's middle is among the cell's own: those within half its diagonal)
            let cells = &mut self.cells;
            along(a, b, REACH, &mut |c| {
                let q = &mut cells.entry(c).or_default().near;
                if q.last().map(|l| l.0) != Some(id) { q.push((id, false, Vec::new())); }
                let l = &mut q.last_mut().unwrap().2;
                if l.last() != Some(&e) { l.push(e); }
            });
        }
        // the cells' middles in it or not, a row at a time
        for j in cell(z0)..=cell(z1) {
            let z = (j as f64 + 0.5) * CELL;
            let mut at: Vec<f64> = (0..ring.len()).filter_map(|k| {
                let (a, b) = (ring[k], ring[(k + 1) % ring.len()]);
                ((a[1] > z) != (b[1] > z)).then(|| a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
            }).collect();
            at.sort_by(f64::total_cmp);
            for w in at.chunks_exact(2) {
                for i in cell(w[0])..=cell(w[1]) {
                    let x = (i as f64 + 0.5) * CELL;
                    if x < w[0] || x > w[1] { continue; }
                    let c = self.cells.entry((i, j)).or_default();
                    match c.near.last_mut() { Some(l) if l.0 == id => l.1 = true, _ => if c.whole.is_none_or(|w| self.sizes[id as usize] < self.sizes[w as usize]) { c.whole = Some(id) } }
                }
            }
        }
    }

    /// the level of the water about (x, z), m over the mean sea, how far it is from that water's bank (m; less than 0: on the bank's
    /// side of it), and the way it runs there, m/s east and south. None: no water near
    pub fn at(&self, x: f64, z: f64) -> Option<(f32, f64, [f64; 2])> {
        let c = self.cells.get(&(cell(x), cell(z)))?;
        let mid = [(cell(x) as f64 + 0.5) * CELL, (cell(z) as f64 + 0.5) * CELL];
        let mut best: Option<(f32, f64, [f64; 2])> = None;
        let mut size = f64::INFINITY;
        for (id, middle, edges) in &c.near {
            let (mut inside, mut far, mut nearest) = (*middle, f64::INFINITY, 0);
            for e in edges {
                let [ax, az, bx, bz] = self.edges[*e as usize];
                inside ^= cross(mid, [x, z], [ax, az], [bx, bz]);
                let d = to([x, z], [ax, az], [bx, bz]);
                if d < far { far = d; nearest = *e as usize; }
            }
            let d = if inside { far.min(CELL) } else { -far };
            // (of two whose edges are both near, the one it is in, and of two of those the smaller; or the nearer)
            let own = self.sizes[*id as usize];
            if d <= -REACH || best.is_some_and(|b| if d > 0.0 && b.1 > 0.0 { own >= size } else { d <= b.1 }) { continue; }
            size = own;
            let ([ax, az, bx, bz], v) = (self.edges[nearest], self.runs[nearest] as f64 * accra_sea::bed::smooth(0.0, SLOW, d));
            let l = (bx - ax).hypot(bz - az);
            best = Some((self.levels[*id as usize], d, [(bx - ax) / l * v, (bz - az) / l * v]));
        }
        // (one that is all round, no bank near: where it is in no other, or in a larger one)
        if let Some(id) = c.whole {
            if best.is_none_or(|b| b.1 <= 0.0 || size > self.sizes[id as usize]) { return Some((self.levels[id as usize], CELL, [0.0; 2]));
            }
        }
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_place_is_in_its_water() {
        // (a pond 300 by 200 m with a notch, and a river north to south beside it, with a bend)
        let ring = [[0.0, 0.0], [300.0, 0.0], [300.0, 200.0], [160.0, 200.0], [150.0, 90.0], [140.0, 200.0], [0.0, 200.0]];
        let mut v = vec![0.0, 5.0, 0.0, ring.len() as f64];
        v.extend(ring.iter().flatten());
        v.extend([2.0, 3.0, 30.0, 4.0, 420.0, -300.0, 420.0, 0.0, 520.0, 30.0, 520.0, 500.0]);
        let w = Inland::read(&v);
        let inside = |x: f64, z: f64| { let mut c = false; for k in 0..ring.len() { let (a, b) = (ring[k], ring[(k + 1) % ring.len()]); if (a[1] > z) != (b[1] > z) && x < a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) { c = !c; } } c };
        for i in -40..360 {
            for j in -40..260 {
                let (x, z) = (i as f64 + 0.37, j as f64 + 0.61);
                let at = w.at(x, z);
                assert_eq!(at.is_some_and(|a| a.1 > 0.0), inside(x, z), "{x} {z} {at:?}");
                assert!(at.is_none_or(|a| a.0 == 5.0 && a.1 > -REACH));
            }
        }
        let runs = |x: f64, z: f64| w.at(x, z).unwrap();
        for x in [410.0, 420.0, 430.0] { assert!(runs(x, -150.0).0 == 3.0 && runs(x, -150.0).2[1] > 0.4, "{:?}", runs(x, -150.0)); }
        assert!(runs(520.0, 300.0).2[1] > 0.4 && runs(470.0, 15.0).2[0] > 0.35);
        assert_eq!(w.at(700.0, 0.0).map(|a| a.0), None);
        assert_eq!(runs(150.0, 30.0).2, [0.0; 2]);
        // (a small pond in a large one, in either order: its own level in it, the large one's beside it)
        for turn in [false, true] {
            let big = vec![0.0, 1.0, 0.0, 4.0, 0.0, 0.0, 900.0, 0.0, 900.0, 900.0, 0.0, 900.0];
            let small = vec![0.0, 0.4, 0.0, 4.0, 300.0, 300.0, 560.0, 300.0, 560.0, 540.0, 300.0, 540.0];
            let w = Inland::read(&if turn { [small.clone(), big.clone()] } else { [big, small] }.concat());
            for i in 1..90 { for j in 1..90 {
                let (x, z) = (i as f64 * 10.0 - 4.0, j as f64 * 10.0 - 4.0);
                let own = x > 300.0 && x < 560.0 && z > 300.0 && z < 540.0;
                assert_eq!(w.at(x, z).unwrap().0, if own { 0.4 } else { 1.0 }, "{x} {z}");
            } }
        }
    }
}
