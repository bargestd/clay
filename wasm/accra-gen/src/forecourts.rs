//! Where a wall is left out of the city's (src/workers/gen.worker.ts wallCutsAt): the hand-built landmarks' forecourts,
//! rectangles known for the whole city and kept here once a worker, and the fuel stations near the chunk being built
//! (src/fuel/index.ts fuelCutRows). The walls ask at every step of a line, tens of thousands of times a chunk: until 19 Dec
//! 2026 each was a call out to the page, which went through every rectangle of the city.
use std::cell::Cell;
use std::collections::HashMap;

/// a square of the rectangles' index (m)
const CELL: f64 = 500.0;

/// a station's forecourt: its middle, its axes, half its sides; the way to its totem; the ends of its entry and exit signs. With `hu` under nothing, an outline: a place in it, how far
/// it reaches from there (`hv`), and its corners for `signs` (the ground laid for it, src/fuel/ground.ts)
struct Station { x: f64, y: f64, ux: f64, uy: f64, hu: f64, hv: f64, ax: f64, ay: f64, signs: Vec<[f64; 2]> }

#[derive(Default)]
pub(crate) struct Forecourts {
    rects: Vec<[f64; 4]>,
    /// by square: its place in `lists`
    cells: HashMap<(i32, i32), u32>,
    lists: Vec<Vec<u32>>,
    /// the square asked last and its list (u32::MAX: none there): a line's steps are mostly in one
    last: Cell<Option<(i32, i32, u32)>>,
    stations: Vec<Station>,
}

impl Forecourts {
    /// the city's rectangles: west, south, east, north each
    pub fn set(&mut self, r: &[f64]) {
        *self = Forecourts { stations: std::mem::take(&mut self.stations), ..Default::default() };
        for q in r.chunks_exact(4) {
            let n = self.rects.len() as u32;
            self.rects.push([q[0], q[1], q[2], q[3]]);
            let c = |v: f64| (v / CELL).floor() as i32;
            for i in c(q[0])..=c(q[2]) { for j in c(q[1])..=c(q[3]) {
                let at = *self.cells.entry((i, j)).or_insert_with(|| { self.lists.push(Vec::new()); self.lists.len() as u32 - 1 });
                self.lists[at as usize].push(n);
            } }
        }
    }

    /// the stations near the chunk: eight numbers each, how many signs, then their ends
    pub fn set_stations(&mut self, r: &[f64]) {
        self.stations.clear();
        let mut k = 0;
        while k + 9 <= r.len() {
            let n = r[k + 8] as usize;
            let s = &r[k..];
            self.stations.push(Station { x: s[0], y: s[1], ux: s[2], uy: s[3], hu: s[4], hv: s[5], ax: s[6], ay: s[7], signs: s[9..9 + 2 * n].chunks_exact(2).map(|q| [q[0], q[1]]).collect() });
            k += 9 + 2 * n;
        }
    }

    fn near(&self, x: f64, y: f64) -> u32 {
        let (i, j) = ((x / CELL).floor() as i32, (y / CELL).floor() as i32);
        if let Some((a, b, l)) = self.last.get() { if a == i && b == j { return l; } }
        let l = self.cells.get(&(i, j)).copied().unwrap_or(u32::MAX);
        self.last.set(Some((i, j, l)));
        l
    }

    pub fn cut(&self, x: f64, y: f64) -> bool {
        let l = self.near(x, y);
        if l != u32::MAX && self.lists[l as usize].iter().any(|&n| { let r = &self.rects[n as usize]; x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3] }) { return true; }
        self.stations.iter().any(|s| s.cut(x, y))
    }
}

/// which of these points (x, y pairs) lie on a station's forecourt (`rows`: src/fuel/index.ts fuelCutRows): 1 each
/// (src/gen/roads.ts: the rule-placed billboards stand off them)
#[wasm_bindgen::prelude::wasm_bindgen]
pub fn on_forecourt(rows: &[f64], xy: &[f64]) -> Vec<u8> {
    let mut f = Forecourts::default();
    f.set_stations(rows);
    xy.chunks_exact(2).map(|p| f.stations.iter().any(|s| s.cut(p[0], p[1])) as u8).collect()
}

impl Station {
    /// on the forecourt, within 8 m of the way to its totem, or 3 m of a sign (src/fuel/index.ts fuelCutRows)
    fn cut(&self, x: f64, y: f64) -> bool {
        let (dx, dy) = (x - self.x, y - self.y);
        if self.hu < 0.0 {
            if dx * dx + dy * dy > self.hv * self.hv { return false; }
            let (q, mut a, mut inside) = (&self.signs, self.signs.len() - 1, false);
            for b in 0..q.len() { let (p, r) = (q[a], q[b]); if (p[1] > y) != (r[1] > y) && x < (r[0] - p[0]) * (y - p[1]) / (r[1] - p[1]) + p[0] { inside = !inside; } a = b; }
            return inside;
        }
        if (dx * self.ux + dy * self.uy).abs() <= self.hu && (dx * self.uy - dy * self.ux).abs() <= self.hv { return true; }
        let l2 = self.ax * self.ax + self.ay * self.ay;
        if l2 > 0.0 {
            let k = ((dx * self.ax + dy * self.ay) / l2).clamp(0.0, 1.0);
            let (ex, ey) = (dx - self.ax * k, dy - self.ay * k);
            if ex * ex + ey * ey <= 64.0 { return true; }
        }
        self.signs.iter().any(|g| (x - g[0]) * (x - g[0]) + (y - g[1]) * (y - g[1]) <= 9.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rectangles_by_square() {
        let mut f = Forecourts::default();
        f.set(&[-10.0, -20.0, 1200.0, 30.0, 2000.0, 2000.0, 2010.0, 2010.0]);
        assert!(f.cut(-10.0, 0.0) && f.cut(1200.0, 30.0) && f.cut(700.0, -20.0) && f.cut(2005.0, 2005.0));
        assert!(!f.cut(-10.1, 0.0) && !f.cut(1200.0, 30.1) && !f.cut(2005.0, 1999.0) && !f.cut(9000.0, 9000.0));
    }

    #[test]
    fn an_outline() {
        let mut f = Forecourts::default();
        f.set_stations(&[5.0, 5.0, 0.0, 1.0, -1.0, 8.0, 0.0, 0.0, 4.0, 0.0, 0.0, 10.0, 0.0, 10.0, 10.0, 0.0, 10.0]);
        assert!(f.cut(5.0, 5.0) && f.cut(0.1, 9.9) && !f.cut(-0.1, 5.0) && !f.cut(10.1, 5.0) && !f.cut(5.0, 20.0));
    }

    #[test]
    fn a_station() {
        let mut f = Forecourts::default();
        f.set_stations(&[0.0, 0.0, 0.0, 1.0, 10.0, 5.0, 40.0, 0.0, 1.0, 0.0, 50.0]);
        assert!(f.cut(4.9, 9.9) && f.cut(40.0, 7.9) && f.cut(0.0, 52.9));
        assert_eq!(on_forecourt(&[0.0, 0.0, 0.0, 1.0, 10.0, 5.0, 40.0, 0.0, 0.0], &[4.9, 9.9, 0.0, 11.0]), [1, 0]);
        assert!(!f.cut(0.0, 11.0) && !f.cut(49.0, 0.0) && !f.cut(0.0, 53.1));
    }
}
