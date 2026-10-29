// Where the ground under a wheel is soft (grass, earth, sand): the terrain's heightfield where no carriageway runs. The
// carriageways a collision chunk brings (statics.rs roads: the road generator's centre lines with their half widths)
// are drawn into a grid of 2 m cells once, when they arrive, so a wheel's question is a bit read; a pavement inside a
// road's corridor counts as road. A chunk's grid is made with its ground (`ground`), so open land with no road in its
// chunk is soft (Kobina, 25 Oct 2026: "driving through grass should mark": a chunk that brought no roads had no grid,
// and a place with no grid answered hard, so grass far from any road took no tracks). Where no ground is held, not
// soft. For the wear a wheel leaves on soft ground and the dust it throws up (src/game/tyres.ts).
//
// Cost: per chunk's roads, the cells round each segment (some tens of thousands of tests, a fraction of a millisecond,
// in the chunk's insertion); 7.8 kB a chunk held. A question: the held grids looked through (tens) and a bit.
use crate::statics::ROAD_REC;

const CELL: f32 = 2.0;
const SIDE: f32 = 500.0;
const N: usize = (SIDE / CELL) as usize;
/// a carriageway's shoulder counted as road beyond its half width (m)
const SHOULDER: f32 = 0.8;

struct Grid {
    key: u32,
    /// the chunk's south-west corner (east, north)
    e0: f64,
    n0: f64,
    bits: Vec<u64>,
}

#[derive(Default)]
pub struct Surface {
    grids: Vec<Grid>,
}

impl Surface {
    /// chunk `key`'s grid (centred at cx, cy), made all soft if it is new
    fn grid(&mut self, key: u32, cx: f64, cy: f64) -> &mut Grid {
        let (e0, n0) = (cx - SIDE as f64 * 0.5, cy - SIDE as f64 * 0.5);
        match self.grids.iter().position(|g| g.key == key) {
            Some(k) => &mut self.grids[k],
            None => {
                self.grids.push(Grid { key, e0, n0, bits: vec![0; N * N / 64 + 1] });
                self.grids.last_mut().unwrap()
            }
        }
    }

    /// a chunk's ground has come (its heightfield): soft wherever its roads, when they come, do not run
    pub fn ground(&mut self, key: u32, cx: f64, cy: f64) {
        self.grid(key, cx, cy);
    }

    /// a collision part's carriageways (`key` the part's, the chunk centred at cx, cy; segments from the centre)
    pub fn roads(&mut self, key: u32, cx: f64, cy: f64, r: &[f32]) {
        let g = self.grid(key, cx, cy);
        let h = SIDE * 0.5;
        for s in r.chunks_exact(ROAD_REC) {
            let (x0, y0, x1, y1, half) = (s[0] + h, s[1] + h, s[2] + h, s[3] + h, s[4] + SHOULDER);
            let (dx, dy) = (x1 - x0, y1 - y0);
            let l2 = (dx * dx + dy * dy).max(1e-6);
            let i0 = ((x0.min(x1) - half) / CELL).floor().max(0.0) as usize;
            let i1 = (((x0.max(x1) + half) / CELL).floor() as usize).min(N - 1);
            let j0 = ((y0.min(y1) - half) / CELL).floor().max(0.0) as usize;
            let j1 = (((y0.max(y1) + half) / CELL).floor() as usize).min(N - 1);
            for j in j0..=j1 {
                for i in i0..=i1 {
                    let (px, py) = ((i as f32 + 0.5) * CELL, (j as f32 + 0.5) * CELL);
                    let u = (((px - x0) * dx + (py - y0) * dy) / l2).clamp(0.0, 1.0);
                    let (qx, qy) = (x0 + dx * u - px, y0 + dy * u - py);
                    if qx * qx + qy * qy <= half * half {
                        let b = j * N + i;
                        g.bits[b >> 6] |= 1 << (b & 63);
                    }
                }
            }
        }
    }

    pub fn remove(&mut self, key: u32) {
        self.grids.retain(|g| g.key != key);
    }

    /// whether a city point (east, north) is off every carriageway, where roads are known
    pub fn soft(&self, east: f64, north: f64) -> bool {
        for g in &self.grids {
            let (x, y) = (east - g.e0, north - g.n0);
            if x < 0.0 || y < 0.0 || x >= SIDE as f64 || y >= SIDE as f64 {
                continue;
            }
            let b = (y as f32 / CELL) as usize * N + (x as f32 / CELL) as usize;
            return g.bits[b >> 6] & (1 << (b & 63)) == 0;
        }
        false
    }
}
