//! The city's lakes, lagoons and rivers by their outlines, as the plain sheet of Low and Medium is laid (src/render/water/inlandSurface.ts gives
//! the same rings it is made of, the editor's changes in them): how high the water stands at a place. Asked by the place worker for the eye alone
//! (src/render/water/plainFresh.ts), at most four times a second. Before, the worker walked the ground's classes from the place to the point that
//! carries a water's level, cell to cell of 10 m: a narrow lagoon's cells do not all touch, and it was told dry (25 Dec 2026). (The physics has
//! its own of these with a grid, the banks and the current: accra-phys water/inland.rs.)
use wasm_bindgen::prelude::*;

struct Lake {
    level: f64,
    /// west, south, east, north
    of: [f64; 4],
    size: f64,
    /// its points in `Lakes::p`, from and to
    at: (usize, usize),
}

#[wasm_bindgen]
pub struct Lakes {
    lakes: Vec<Lake>,
    p: Vec<[f64; 2]>,
}

#[wasm_bindgen]
impl Lakes {
    /// one after another a water: its level (m), how many points, each x east and y north
    #[wasm_bindgen(constructor)]
    pub fn new(rows: &[f64]) -> Lakes {
        let mut o = Lakes { lakes: Vec::new(), p: Vec::with_capacity(rows.len() / 2) };
        let mut i = 0;
        while i + 2 <= rows.len() {
            let (level, n) = (rows[i], rows[i + 1] as usize);
            i += 2;
            if i + 2 * n > rows.len() { break; }
            let from = o.p.len();
            o.p.extend(rows[i..i + 2 * n].chunks_exact(2).map(|q| [q[0], q[1]]));
            i += 2 * n;
            let ring = &o.p[from..];
            if n < 3 { continue; }
            let mut of = [f64::INFINITY, f64::INFINITY, f64::NEG_INFINITY, f64::NEG_INFINITY];
            let mut size = 0.0;
            for (k, a) in ring.iter().enumerate() {
                let b = ring[(k + 1) % n];
                of = [of[0].min(a[0]), of[1].min(a[1]), of[2].max(a[0]), of[3].max(a[1])];
                size += a[0] * b[1] - b[0] * a[1];
            }
            o.lakes.push(Lake { level, of, size: (0.5 * size).abs(), at: (from, from + n) });
        }
        o
    }

    /// how high the water stands at a place, m (NaN: none there). Of two outlines round it the smaller's: a pond in a salt works
    pub fn level(&self, x: f64, y: f64) -> f64 {
        let (mut level, mut size) = (f64::NAN, f64::INFINITY);
        for l in &self.lakes {
            if x < l.of[0] || y < l.of[1] || x > l.of[2] || y > l.of[3] || l.size >= size { continue; }
            let ring = &self.p[l.at.0..l.at.1];
            let mut b = ring[ring.len() - 1];
            let mut inside = false;
            for &a in ring {
                if (a[1] > y) != (b[1] > y) && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) { inside = !inside; }
                b = a;
            }
            if inside { (level, size) = (l.level, l.size); }
        }
        level
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_smaller_water_round_a_place() {
        // (a lake 100 by 60 m with a bay cut out of its north side, a pond in it, and one with no points)
        let rows = [4.0, 6.0, 0.0, 0.0, 100.0, 0.0, 100.0, 60.0, 60.0, 60.0, 50.0, 20.0, 40.0, 60.0, 9.0, 0.0, 2.5, 4.0, 10.0, 10.0, 20.0, 10.0, 20.0, 20.0, 10.0, 20.0];
        let l = Lakes::new(&rows);
        assert_eq!(l.level(80.0, 30.0), 4.0);
        assert_eq!(l.level(15.0, 15.0), 2.5);
        assert!(l.level(50.0, 40.0).is_nan() && l.level(-1.0, 5.0).is_nan() && l.level(50.0, 61.0).is_nan());
        assert!(Lakes::new(&[]).level(0.0, 0.0).is_nan() && Lakes::new(&[1.0, 9.0, 0.0]).level(0.0, 0.0).is_nan());
    }
}
