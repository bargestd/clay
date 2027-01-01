//! The signs on the maps (a pump, a charger, a workshop): all of the city's, held once; which of them a view has, and the
//! nearest of each kind to the player wherever it is. Asked once a redraw.
use wasm_bindgen::prelude::*;

/// added to a sign's kind: the nearest of its kind to the player
pub const NEAREST: f32 = 8.0;
const KINDS: usize = 8;

#[wasm_bindgen]
pub struct Signs { at: Vec<f32>, out: Vec<f32> }

#[wasm_bindgen]
impl Signs {
    /// x, y (local m) and kind (0 to 7), three a sign, in the order they are drawn
    #[wasm_bindgen(constructor)]
    pub fn new(at: &[f32]) -> Signs { Signs { at: at.to_vec(), out: Vec::with_capacity(at.len() + 3 * KINDS) } }

    /// the signs from west `w` to east `e` and south `s` to north `n`, in their order; after them the nearest of each kind to (x, y), in that
    /// view or not, its kind with NEAREST added. How many; they are at `ptr`, three numbers each
    pub fn view(&mut self, w: f32, s: f32, e: f32, n: f32, x: f32, y: f32) -> u32 {
        let (mut best, mut far) = ([usize::MAX; KINDS], [f32::INFINITY; KINDS]);
        for (i, p) in self.at.chunks_exact(3).enumerate() {
            let (k, d) = (p[2] as usize % KINDS, (p[0] - x).powi(2) + (p[1] - y).powi(2));
            if d < far[k] { far[k] = d; best[k] = i; }
        }
        self.out.clear();
        for (i, p) in self.at.chunks_exact(3).enumerate() {
            if p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n && best[p[2] as usize % KINDS] != i { self.out.extend_from_slice(p); }
        }
        for &i in best.iter().filter(|&&i| i != usize::MAX) { let p = &self.at[i * 3..i * 3 + 3]; self.out.extend_from_slice(&[p[0], p[1], p[2] + NEAREST]); }
        (self.out.len() / 3) as u32
    }
    pub fn ptr(&self) -> *const f32 { self.out.as_ptr() }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn what_is_in_the_view_and_the_nearest_of_each() {
        let mut s = Signs::new(&[0.0, 0.0, 0.0, 10.0, 0.0, 0.0, 500.0, 0.0, 0.0, 900.0, 900.0, 2.0]);
        assert_eq!(s.view(-50.0, -50.0, 50.0, 50.0, 9.0, 1.0), 3);
        assert_eq!(s.out, [0.0, 0.0, 0.0, 10.0, 0.0, 8.0, 900.0, 900.0, 10.0]);
        assert_eq!(Signs::new(&[]).view(0.0, 0.0, 1.0, 1.0, 0.0, 0.0), 0);
    }
}
