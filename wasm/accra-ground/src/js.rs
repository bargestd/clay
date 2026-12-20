//! JavaScript's arithmetic where Rust's differs, for kernels whose answers are bit for bit what the TypeScript gave.

/// Math.hypot (V8's: over the larger of the two)
#[inline]
pub fn hyp(a: f64, b: f64) -> f64 {
    let (a, b) = (a.abs(), b.abs());
    let m = if b > a { b } else { a };
    if m == 0.0 { return 0.0; }
    let (p, q) = (a / m, b / m);
    (p * p + q * q).sqrt() * m
}
/// Math.round (halves up)
#[inline]
pub fn jround(x: f64) -> f64 {
    let r = x.ceil();
    if r - 0.5 > x { r - 1.0 } else { r }
}
/// Math.min and Math.max for numbers that are numbers
#[inline(always)]
pub fn lo(a: f64, b: f64) -> f64 { if b < a { b } else { a } }
#[inline(always)]
pub fn hi(a: f64, b: f64) -> f64 { if b > a { b } else { a } }
/// `x || 1`
#[inline(always)]
pub fn or1(x: f64) -> f64 { if x == 0.0 { 1.0 } else { x } }
