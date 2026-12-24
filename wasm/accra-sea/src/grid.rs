//! The surface's grid and the shore's ribbon as the card is given them (the live sea, and the inland water): what vendor/ocean.js
//! buildVertices, buildRibbonVertices and buildIndices made of them, and blocks.rs `indices`, in 16 bits. The grid is cut into rows of
//! blocks (blocks.rs), and every row has the triangles of the first over again, so many corners further on: one row's list does for
//! them all (and a second where the last row is thinner), and a draw says which corner to count from. It was ten megabytes a water at
//! 32 bits a corner, and the ribbon's three. (tools/sea/framecheck.mjs: the same triangles in the same order.)
#![cfg(feature = "wasm")]
use crate::blocks::BLOCKS;
use wasm_bindgen::prelude::*;

/// the ribbon's band (m) and the growth of the grid's cells: RIBBON_SPAN and CELL_GROWTH in vendor/ocean.js
const SPAN: f64 = 28.0;
const GROWTH: f64 = 1.12;

/// the triangles of a row of blocks of a grid `n` cells wide, and of the last row if that has fewer cells
#[wasm_bindgen]
pub fn grid_indices(n: usize) -> Vec<u16> {
    let size = n.div_ceil(BLOCKS);
    let mut out = Vec::with_capacity(size * n * 12);
    for rows in [size, n % size] {
        for bx in 0..BLOCKS { cells(&mut out, n, bx * size, (bx * size + size).min(n), rows); }
    }
    out
}
/// two triangles a cell, a row of cells after another, of the columns `x0` to `x1`
fn cells(out: &mut Vec<u16>, n: usize, x0: usize, x1: usize, rows: usize) {
    for z in 0..rows {
        for x in x0..x1 {
            let a = (z * (n + 1) + x) as u16;
            let c = a + n as u16 + 1;
            out.extend_from_slice(&[a, c, a + 1, a + 1, c, c + 1]);
        }
    }
}
/// its corners, rows `from` to `to`: x and z round its middle (the shader draws it out from there: warpVertex), and nothing
#[wasm_bindgen]
pub fn grid_vertices(n: usize, cell: f64, from: usize, to: usize) -> Vec<f32> {
    let half = n as f64 / 2.0;
    (from..to).flat_map(|z| (0..=n).flat_map(move |x| [((x as f64 - half) * cell) as f32, ((z as f64 - half) * cell) as f32, 0.0])).collect()
}

/// the triangles of half the ribbon, `across` cells wide and `along` long in all: the other half's are the same, further on
#[wasm_bindgen]
pub fn ribbon_indices(across: usize, along: usize) -> Vec<u16> {
    let mut out = Vec::with_capacity(across * along * 3);
    cells(&mut out, across, 0, across, along / 2);
    out
}
/// its corners: how far across it they are (0 to 1), how far along (m; as far apart as the grid's there), and how wide a cell is there
#[wasm_bindgen]
pub fn ribbon_vertices(across: usize, along: usize, cell: f64, linear: f64) -> Vec<f32> {
    let half = along as f64 / 2.0;
    let axis = |i: f64| {
        let (a, sign) = (i.abs(), if i < 0.0 { -1.0 } else { 1.0 });
        if a <= linear { sign * a * cell } else { sign * (linear * cell + cell * (GROWTH.powf(a - linear) - 1.0) / (GROWTH - 1.0)) }
    };
    let wide = SPAN / across as f64;
    let mut out = Vec::with_capacity((across + 1) * (along + 1) * 3);
    for z in 0..=along {
        let a = (z as f64 - half).abs().min(half - 1.0);
        let c = crate::js::max(wide, axis(a + 1.0) - axis(a)) as f32;
        let at = axis(z as f64 - half) as f32;
        for x in 0..=across { out.extend_from_slice(&[(x as f64 / across as f64) as f32, at, c]); }
    }
    out
}
