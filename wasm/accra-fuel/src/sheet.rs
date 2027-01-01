//! Where each drawing of the signs lies in their sheet: src/fuel/atlas.ts DRAWINGS, by the same rule (a test holds the two together).
//! A cell, its uv at the foot's left and the head's right (v up, across the whole cell), its width over its height.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Drawing { pub cell: u8, pub uv: [f64; 4], pub wide: f64 }
const fn of(cell: u8, r: [f64; 4], w: f64, h: f64) -> Drawing {
    Drawing { cell, uv: [r[0] / w, 1.0 - r[3] / h, r[2] / w, 1.0 - r[1] / h], wide: (r[2] - r[0]) / (r[3] - r[1]) }
}
const fn square(k: u8) -> Drawing { of(k, [8.0, 8.0, 504.0, 504.0], 512.0, 512.0) }
const fn quarter(cell: u8, k: u8) -> Drawing {
    let (x, y) = ((k & 1) as f64 * 512.0, (k >> 1) as f64 * 128.0);
    of(16 + cell, [x + 8.0, y + 8.0, x + 504.0, y + 120.0], 1024.0, 256.0)
}
pub const fn mark(c: usize) -> Drawing { square(c as u8) }
pub const fn name(c: usize) -> Drawing { of(16 + c as u8, [12.0, 8.0, 1012.0, 248.0], 1024.0, 256.0) }
pub const fn shop(c: usize) -> Drawing { quarter(12 + (c as u8 >> 2), c as u8 & 3) }
pub const PRICES: [Drawing; 2] = [square(12), square(13)];
pub const NOTICES: Drawing = square(14);
pub const PUMP_FACE: Drawing = square(15);
pub const ENTRY: Drawing = quarter(15, 0);
pub const EXIT: Drawing = quarter(15, 1);
pub const SERVICE: Drawing = quarter(15, 2);
pub const AIR: Drawing = quarter(15, 3);
#[cfg(test)]
mod tests {
    use super::*;
    /// the sheet's table as the page has it: read from the file itself
    #[test]
    fn the_same_rule_as_the_page() {
        let t = include_str!("../../../src/fuel/atlas.ts");
        for s in ["[cell, 8, 8, 504, 504]", "[16 + cell, 12, 8, 1012, 248]", "const x = (k & 1) * 512, y = (k >> 1) * 128; return [16 + cell, x + 8, y + 8, x + 504, y + 120]",
            "quarter(12 + (k >> 2), k & 3)", "'price-red': square(12)", "'price-white': square(13)", "notices: square(14)", "'pump-face': square(15)", "entry: quarter(15, 0), exit: quarter(15, 1), service: quarter(15, 2), air: quarter(15, 3)"] {
            assert!(t.contains(s), "src/fuel/atlas.ts no longer says: {s}");
        }
        assert!((name(0).wide - 1000.0 / 240.0).abs() < 1e-9 && (shop(5).wide - 496.0 / 112.0).abs() < 1e-9 && shop(5).cell == 29);
    }
}
