//! JavaScript's own arithmetic where it is not Rust's, so that what was TypeScript gives the same bits here.

/// Math.hypot(a, b) as V8 has it: scaled by the larger, the squares summed with Kahan's correction
#[inline]
pub fn hypot(a: f64, b: f64) -> f64 {
    hypot_n([a.abs(), b.abs()])
}
/// Math.hypot(a, b, c)
#[inline]
pub fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    hypot_n([a.abs(), b.abs(), c.abs()])
}
#[inline]
fn hypot_n<const N: usize>(v: [f64; N]) -> f64 {
    let mut m = 0.0f64;
    for x in v {
        if x.is_nan() { return f64::NAN; }
        if x > m { m = x; }
    }
    if m == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for x in v {
        let n = x / m;
        let s = n * n - comp;
        let p = sum + s;
        comp = (p - sum) - s;
        sum = p;
    }
    sum.sqrt() * m
}
/// the length of (x, y) by its root alone: a tenth of `hypot`'s time or f64::hypot's, and its last digit may be another. For all that no older
/// code's bits are held against
#[inline(always)]
pub fn root(x: f64, y: f64) -> f64 { (x * x + y * y).sqrt() }
/// Math.round: halves up
#[inline]
pub fn round(x: f64) -> f64 {
    let c = x.ceil();
    if c - 0.5 > x { c - 1.0 } else { c }
}
/// Math.max, Math.min of two numbers that are not NaN (a compare and a select: they vectorise)
#[inline(always)]
pub fn max(a: f64, b: f64) -> f64 { if a > b { a } else { b } }
#[inline(always)]
pub fn min(a: f64, b: f64) -> f64 { if a < b { a } else { b } }
