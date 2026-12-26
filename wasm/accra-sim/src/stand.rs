//! The ground under the points street life stands at: stalls and stops, the birds' spots, the parking spots, the open ground people wander
//! over, the beaches' rides. The worker (src/workers/sim.worker.ts) has the ground, so it is asked: all of them at the start, those in a road
//! chunk when its ground is laid flat under its roads or changes, those the street paths' edits placed. MOST a call, so that neither module
//! keeps room for all of them (`stand_begin`, then `stand_commit` until it gives none).
use crate::Sim;
use wasm_bindgen::prelude::*;

const MOST: usize = 8192;
/// the open ground's place among the lists: the only one the edits put new points in
const WANDER: usize = 3;

#[derive(Default)]
pub struct Stands {
    /// only those with no height yet, or those in the box (west, south, east, north)
    new: bool,
    b: [f64; 4],
    /// how far through the lists it is
    list: usize,
    at: usize,
    who: Vec<u32>,
    x: Vec<f32>,
    y: Vec<f32>,
    z: Vec<f32>,
}

impl Sim {
    fn stand_next(&mut self) -> usize {
        let (g, rd, a) = (&self.g, &self.rd, &mut self.st);
        let lists: [[&[f32]; 3]; 5] = [[&g.sx, &g.sy, &g.sz], [&g.bx, &g.by, &g.bz], [&g.kx, &g.ky, &g.kz], [&g.wx, &g.wy, &g.wz], [&rd.px, &rd.py, &rd.pz]];
        a.who.clear();
        a.x.clear();
        a.y.clear();
        while a.list < lists.len() {
            let [x, y, z] = lists[a.list];
            while a.at < x.len() && a.x.len() < MOST {
                let i = a.at;
                a.at += 1;
                let (px, py) = (x[i] as f64, y[i] as f64);
                if if a.new { a.list == WANDER && z[i].is_nan() } else { px >= a.b[0] && py >= a.b[1] && px <= a.b[2] && py <= a.b[3] } {
                    a.who.push((a.list << 28 | i) as u32);
                    a.x.push(x[i]);
                    a.y.push(y[i]);
                }
            }
            if a.x.len() == MOST { break; }
            a.list += 1;
            a.at = 0;
        }
        a.z.resize(a.x.len(), 0.0);
        a.x.len()
    }
}

#[wasm_bindgen]
impl Sim {
    /// The points in a box, or only those with no height yet (`new`): how many heights are wanted first, at `stand_x`, `stand_y`
    /// (east, north), to be written into `stand_z`; then `stand_commit`
    pub fn stand_begin(&mut self, new: bool, x0: f64, y0: f64, x1: f64, y1: f64) -> usize {
        let a = &mut self.st;
        (a.new, a.b, a.list, a.at) = (new, [x0, y0, x1, y1], 0, 0);
        self.stand_next()
    }
    /// they are written: how many more are wanted, in the same places (0: that was all)
    pub fn stand_commit(&mut self) -> usize {
        let (g, rd) = (&mut self.g, &mut self.rd);
        let to: [&mut [f32]; 5] = [&mut g.sz, &mut g.bz, &mut g.kz, &mut g.wz, &mut rd.pz];
        for (&w, &z) in self.st.who.iter().zip(&self.st.z) { to[(w >> 28) as usize][(w & 0x0fff_ffff) as usize] = z; }
        let n = self.stand_next();
        if n == 0 { self.rides_ready(); }
        n
    }
    pub fn stand_x(&self) -> *const f32 { self.st.x.as_ptr() }
    pub fn stand_y(&self) -> *const f32 { self.st.y.as_ptr() }
    pub fn stand_z(&mut self) -> *mut f32 { self.st.z.as_mut_ptr() }
}
