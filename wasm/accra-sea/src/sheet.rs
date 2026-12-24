//! The surf's own mesh (surfMesh.wgsl): the open sea's grid has cells of metres from a hundred metres off, a breaking wave's
//! front is one. A strip a wave, laid along the shore round the camera: its rows gather at the wave's crest, over the lip
//! and under it, and thin out over the trough between two waves. All strips are one lattice, drawn once a wave.

/// a strip's rows: behind the crest, over the top of the lip, back under it, down the hollow to its foot, and on to the next wave
/// (surfMesh.wgsl)
pub const BACK: usize = 20;
pub const TOP: usize = 9;
pub const UNDER: usize = 6;
pub const DOWN: usize = 10;
pub const AHEAD: usize = 19;
pub const ROWS: usize = BACK + TOP + UNDER + DOWN + AHEAD;
/// it is even this far either side of the camera (m), half as wide as the sea's own cells there, for the heaps of the broken water;
/// then each cell is so much wider than the last
const EVEN: f64 = 10.0;
const GROWS: f64 = 1.035;

/// the lattice for cells of `cell` m, `reach` m either way along the shore: row, metres along, the cell's width; and its indices
pub fn lattice(cell: f64, reach: f64) -> (Vec<f32>, Vec<u16>) {
    let mut half = vec![(0.0, 0.5 * cell)];
    let (mut at, mut c) = (0.0, 0.5 * cell);
    while at < reach {
        if at >= EVEN { c *= GROWS; }
        at += c;
        half.push((at, c));
    }
    let cols: Vec<(f64, f64)> = half[1..].iter().rev().map(|p| (-p.0, p.1)).chain(half.iter().copied()).collect();
    let n = ROWS + 1;
    assert!(cols.len() * n < 65536);
    let mut v = Vec::with_capacity(cols.len() * n * 3);
    for (y, c) in &cols { for r in 0..n { v.extend([r as f32, *y as f32, *c as f32]); } }
    let mut idx = Vec::with_capacity((cols.len() - 1) * ROWS * 6);
    for j in 0..cols.len() - 1 {
        for r in 0..ROWS {
            let a = (j * n + r) as u16;
            let b = a + n as u16;
            idx.extend([a, b, a + 1, a + 1, b, b + 1]);
        }
    }
    (v, idx)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lays() {
        for cell in [0.4, 0.3] {
            let (v, i) = lattice(cell, 150.0);
            println!("cell {cell}: {} columns, {} vertices, {} triangles a strip", v.len() / 3 / (ROWS + 1), v.len() / 3, i.len() / 3);
            assert!(i.iter().all(|k| (*k as usize) < v.len() / 3));
            assert!((v[1] + 150.0).abs() < 6.0);
        }
    }
}
