// Where the ground under a wheel is soft (grass, earth, sand): the terrain's heightfield where no carriageway runs. The
// carriageways a collision chunk brings (statics.rs roads: the road generator's centre lines with their half widths)
// are drawn into a grid of 2 m cells once, when they arrive, so a wheel's question is a bit read; a pavement inside a
// road's corridor counts as road. A chunk's grid is made with its ground (`ground`), so open land with no road in its
// chunk is soft (Kobina, 25 Oct 2026: "driving through grass should mark": a chunk that brought no roads had no grid,
// and a place with no grid answered hard, so grass far from any road took no tracks). Where no ground is held, not
// soft. For the wear a wheel leaves on soft ground and the dust it throws up (src/game/tyres.ts).
//
// A chunk's grid is one, whichever of its collision parts brings what: the ground comes in part 0 and the carriageways in
// part 1, whose keys differ by 1 << 24 (src/workers/game.worker.ts PART). Each made a grid of its own until 5 Nov 2026,
// and a wheel's question was answered by whichever came first: once the levelled roads (4938c9d) brought the ground
// part in ahead of the roads part, every road read as soft ground and every car left a worn track wherever it went
// (Kobina: "since we levelled the roads and ground recently, driving anywhere draws tyre screech marks").
//
// Cost: per chunk's roads, the cells round each segment (some tens of thousands of tests, a fraction of a millisecond,
// in the chunk's insertion); 7.8 kB a chunk held. A question: the held grids looked through (tens) and a bit.
use crate::statics::ROAD_REC;

const CELL: f32 = 2.0;
const SIDE: f32 = 500.0;
const N: usize = (SIDE / CELL) as usize;
/// a carriageway's shoulder counted as road beyond its half width (m)
const SHOULDER: f32 = 0.8;
/// a collision part's key less its part: the chunk's (src/workers/game.worker.ts PART)
const CELL_KEY: u32 = (1 << 24) - 1;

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
    /// the grid of the chunk of part `key` (centred at cx, cy), made all soft if it is new
    fn grid(&mut self, key: u32, cx: f64, cy: f64) -> &mut Grid {
        let key = key & CELL_KEY;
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

    /// a part gone: its chunk's ground (part 0) takes the grid with it; its carriageways (part 1) leave it all soft
    pub fn remove(&mut self, key: u32) {
        let (cell, part) = (key & CELL_KEY, key >> 24);
        if part == 0 {
            self.grids.retain(|g| g.key != cell);
        } else if part == 1 {
            if let Some(g) = self.grids.iter_mut().find(|g| g.key == cell) {
                g.bits.fill(0);
            }
        }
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

#[cfg(test)]
mod tests {
    use super::*;

    /// a road along north = 0 through a chunk centred at (1000, 2000): on it hard, 20 m off it soft, whichever part comes
    /// first; its carriageways' part gone, all soft; its ground gone, nothing known
    #[test]
    fn one_grid_a_chunk() {
        let (ground, roads) = (5 * 4096 + 7, 5 * 4096 + 7 + (1 << 24));
        let road = [-200.0, 0.0, 200.0, 0.0, 4.0, 2.0];
        for ground_first in [true, false] {
            let mut s = Surface::default();
            if ground_first {
                s.ground(ground, 1000.0, 2000.0);
                s.roads(roads, 1000.0, 2000.0, &road);
            } else {
                s.roads(roads, 1000.0, 2000.0, &road);
                s.ground(ground, 1000.0, 2000.0);
            }
            assert!(!s.soft(1000.0, 2000.0), "on the road, ground first {ground_first}");
            assert!(s.soft(1000.0, 2020.0), "off the road, ground first {ground_first}");
            s.remove(roads);
            assert!(s.soft(1000.0, 2000.0), "its carriageways gone");
            s.remove(ground);
            assert!(!s.soft(1000.0, 2020.0), "its ground gone");
        }
    }
}
