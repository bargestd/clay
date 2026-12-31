//! The shops' windows seen from afar (src/mall/panes.ts): every open front as one picture of the shop behind it with how deep each thing in it stands, so that a room shows in the window
//! that shifts as one walks by. Here: the place of each picture on the sheet, the quads that show them, and which are shown.
use super::Mall;
use wasm_bindgen::prelude::*;

/// the sheet's width and a row's height (pixels), a picture's pixels a metre and its least and most width
pub const ACROSS: u32 = 4096;
const ROW: u32 = 176;
const FINE: f32 = 58.0;
const LEAST: u32 = 96;
const MOST: u32 = 1024;
/// from how many sides each is taken, side by side: from the left, straight on, from the right
pub const VIEWS: u32 = 3;
/// how far inside its front a picture hangs (m): behind the glass
pub const IN: f32 = 0.24;

#[wasm_bindgen]
pub struct Panes { cells: Vec<u32>, down: u32, pos: Vec<f32>, at: Vec<f32>, cell: Vec<f32>, size: Vec<f32>, deep: Vec<f32> }
#[wasm_bindgen]
impl Panes {
    /// `fronts`: seven numbers each: its ends as seen from outside, left to right (east, north), the floor and the head of its opening, and how deep the shop is behind it
    #[wasm_bindgen(constructor)]
    pub fn new(fronts: &[f32]) -> Panes {
        let n = fronts.len() / 7; let wide: Vec<u32> = fronts.chunks_exact(7).map(|f| (((f[2] - f[0]).hypot(f[3] - f[1]) * FINE) as u32 / 4 * 4).clamp(LEAST, MOST)).collect();
        // (the widest first, each on the first row with room left for it)
        let mut order: Vec<usize> = (0..n).collect(); order.sort_by_key(|&i| (std::cmp::Reverse(wide[i]), i));
        let mut rows: Vec<u32> = vec![]; let mut cells = vec![0u32; n * 4];
        for i in order { let w = wide[i]; let r = rows.iter().position(|&x| x + w * VIEWS <= ACROSS).unwrap_or_else(|| { rows.push(0); rows.len() - 1 }); cells[i * 4..i * 4 + 4].copy_from_slice(&[rows[r], r as u32 * ROW, w, ROW]); rows[r] += w * VIEWS; }
        let down = (rows.len() as u32 * ROW).max(ROW); let mut p = Panes { cells, down, pos: vec![], at: vec![], cell: vec![], size: vec![], deep: vec![] };
        for (i, f) in fronts.chunks_exact(7).enumerate() {
            let w = (f[2] - f[0]).hypot(f[3] - f[1]); let d = [(f[2] - f[0]) / w, (f[3] - f[1]) / w]; let (mid, tall) = ([(f[0] + f[2]) * 0.5, (f[1] + f[3]) * 0.5], f[5] - f[4]); let y = f[4] + tall * 0.5; let c = &p.cells[i * 4..i * 4 + 4];
            // (the middle one of its three; a texel off its edge all round, so none of its neighbours shows)
            let c = [(c[0] as f32 + c[2] as f32 * 1.5) / ACROSS as f32, (c[1] as f32 + ROW as f32 * 0.5) / down as f32, (c[2] as f32 * 0.5 - 1.5) / ACROSS as f32, (ROW as f32 * 0.5 - 1.5) / down as f32];
            for (u, v) in [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
                // (outward is (d1, -d0): it hangs that much the other way)
                p.pos.extend([mid[0] + d[0] * u * w * 0.5 - d[1] * IN, y + v * tall * 0.5, -(mid[1] + d[1] * u * w * 0.5 + d[0] * IN)]);
                p.at.extend([u * w * 0.5, v * tall * 0.5]); p.cell.extend(c); p.size.extend([d[0], d[1], w * 0.5, tall * 0.5]); p.deep.push(f[6]);
            }
        }
        p
    }
    pub fn across(&self) -> u32 { ACROSS }
    pub fn down(&self) -> u32 { self.down }
    /// each picture's place on the sheet: left, foot, width, height, the first of its three
    pub fn cells(&self) -> Vec<u32> { self.cells.clone() }
    pub fn positions(&self) -> Vec<f32> { self.pos.clone() }
    /// a corner's place on its front (m from its middle), its picture's middle and half its size on the sheet, and its front's direction and half its size
    pub fn places(&self) -> Vec<f32> { self.at.clone() }
    pub fn pictures(&self) -> Vec<f32> { self.cell.clone() }
    pub fn depths(&self) -> Vec<f32> { self.deep.clone() }
    pub fn sizes(&self) -> Vec<f32> { self.size.clone() }
    /// the triangles of those that are shown (1), into the page's own list; how many numbers of it are set
    pub fn shown(&self, on: &[u8], into: &mut [u16]) -> usize {
        let mut k = 0; for (i, _) in on.iter().enumerate().filter(|(_, v)| **v != 0) { let a = i as u16 * 4; if k + 6 > into.len() { break; } into[k..k + 6].copy_from_slice(&[a, a + 1, a + 2, a, a + 2, a + 3]); k += 6; } k
    }
}
#[wasm_bindgen]
impl Mall {
    /// how deep shop `i` is behind one of its fronts (m)
    pub fn front_deep(&self, i: usize, ax: f32, ay: f32, bx: f32, by: f32) -> f32 {
        let w = (bx - ax).hypot(by - ay).max(0.01); let d = [(bx - ax) / w, (by - ay) / w];
        self.units[i].ring.iter().map(|p| (p[1] - ay) * d[0] - (p[0] - ax) * d[1]).fold(1.0, f32::max)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_front_has_a_place_of_its_own() {
        let mut f = vec![]; for i in 0..122 { let w = 1.6 + (i * 37 % 100) as f32 * 0.2; f.extend([i as f32, 0.0, i as f32 + w, 0.0, 0.1, 3.0, 8.0]); }
        let p = Panes::new(&f); let c: Vec<&[u32]> = p.cells.chunks_exact(4).collect(); assert_eq!(c.len(), 122);
        for (i, a) in c.iter().enumerate() { assert!(a[0] + a[2] * VIEWS <= ACROSS && a[1] + a[3] <= p.down()); for b in &c[..i] { assert!(a[1] != b[1] || a[0] + a[2] * VIEWS <= b[0] || b[0] + b[2] * VIEWS <= a[0], "{a:?} on {b:?}"); } }
        let used: u32 = c.iter().map(|a| a[2]).sum::<u32>() * VIEWS * ROW; assert!(used as f32 > 0.8 * (ACROSS * p.down()) as f32, "little of it is lost");
        // it hangs inside: a front along east seen from the south has its room to the north
        assert!((p.pos[2] + IN).abs() < 1e-6 && p.pos[0] == 0.0, "{:?}", &p.pos[..3]);
        let mut to = [0u16; 12]; assert_eq!(p.shown(&[0, 1, 0, 1], &mut to), 12); assert_eq!(to[..7], [4, 5, 6, 4, 6, 7, 12]);
    }
}
