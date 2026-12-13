//! JavaScript's arithmetic where it is not IEEE's plain one (copied from wasm/accra-rig/src/jsmath.rs, which checked
//! them against V8): what the hair's code calls of it.
//!
//! - **hypot** is V8's builtin (builtins/math.tq MathHypot: the largest magnitude taken out, a compensated sum of the
//!   squares, the root times the largest), in plain IEEE steps; `sqrt(x² + y² + z²)` differs from it in a third of
//!   cases.
//! - **min / max** are Math.min's and Math.max's: NaN wins, and −0 is below +0.
//! - **round** is ECMAScript's (ties toward +∞): V8's Float64Round, ceil then back one if past the half.
//! - **atan2, acos are the page's own** (imported from `Math`, as the rig's are): V8's are C (fdlibm) compiled per CPU,
//!   so no one Rust copy matches V8 on every machine; the import is the same function the TypeScript calls. Only a
//!   hat's rule calls them (hat.rs), a few thousand times a placing under a hat.
//! - **x ** 2** is `x * x` in V8 (fdlibm's pow returns x*x for y = 2; 2·10^7 inputs, 0 differ, Node 26.3.1).
//! - A store into an Int8Array is ToInt8 (`to_i8`); into a Float32Array, `as f32` (round to nearest even, as the
//!   store does).
//! Everything else the ported code does is IEEE's own (+, −, ×, ÷, sqrt, floor, ceil, %, comparisons), the same in f64
//! here as in JavaScript's numbers.

mod imp {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = acos)]
        pub fn acos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = performance, js_name = now)]
        pub fn now() -> f64;
    }
}
/// Math.atan2 (the page's)
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    imp::atan2(y, x)
}
/// Math.acos (the page's)
#[inline]
pub fn acos(x: f64) -> f64 {
    imp::acos(x)
}
/// performance.now() (the clothes' time a placing reports, as the TypeScript measures it)
#[inline]
pub fn now() -> f64 {
    imp::now()
}

/// Math.PI
pub const PI: f64 = std::f64::consts::PI;

/// Math.hypot over 1 to 4 numbers (V8's MathHypot)
#[inline]
pub fn hypot(xs: &[f64]) -> f64 {
    let mut abs = [0.0f64; 4];
    let mut nan = false;
    let mut max = 0.0f64;
    for (i, &v) in xs.iter().enumerate() {
        if v.is_nan() {
            nan = true;
        } else {
            let a = v.abs();
            abs[i] = a;
            if a > max {
                max = a;
            }
        }
    }
    if max == f64::INFINITY {
        return f64::INFINITY;
    }
    if nan {
        return f64::NAN;
    }
    if max == 0.0 {
        return 0.0;
    }
    // (Kahan summation, each normalised to the largest)
    let mut sum = 0.0f64;
    let mut comp = 0.0f64;
    for &a in abs.iter().take(xs.len()) {
        let n = a / max;
        let s = n * n - comp;
        let p = sum + s;
        comp = (p - sum) - s;
        sum = p;
    }
    sum.sqrt() * max
}
/// Math.hypot of three numbers
#[inline]
pub fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    hypot(&[a, b, c])
}
/// Math.hypot of four numbers
#[inline]
pub fn hypot4(a: f64, b: f64, c: f64, d: f64) -> f64 {
    hypot(&[a, b, c, d])
}

/// `x || 1` for a number: 1 where x is 0, −0 or NaN
#[inline(always)]
pub fn or1(x: f64) -> f64 {
    or(x, 1.0)
}
/// `x || y` for a number
#[inline(always)]
pub fn or(x: f64, y: f64) -> f64 {
    if x == 0.0 || x.is_nan() {
        y
    } else {
        x
    }
}

/// Math.min(a, b)
#[inline]
pub fn min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if b < a || (b == 0.0 && a == 0.0 && !a.is_sign_negative() && b.is_sign_negative()) {
        b
    } else {
        a
    }
}
/// Math.max(a, b)
#[inline]
pub fn max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if b > a || (b == 0.0 && a == 0.0 && a.is_sign_negative() && !b.is_sign_negative()) {
        b
    } else {
        a
    }
}

/// Math.round
#[inline]
pub fn round(x: f64) -> f64 {
    let c = x.ceil();
    if c - 0.5 <= x {
        c
    } else {
        c - 1.0
    }
}

/// a number stored into an Int8Array (ECMAScript ToInt8: NaN and ±∞ to 0, else truncated, modulo 2^8)
#[inline]
pub fn to_i8(x: f64) -> i8 {
    if !x.is_finite() {
        return 0;
    }
    let t = x.trunc();
    if t.abs() < 9.0e15 {
        (t as i64) as i8
    } else {
        // (past 2^53 every number is a multiple of 256's powers: what is left modulo 2^8)
        (t % 256.0) as i64 as i8
    }
}

/// a Float32Array's element as JavaScript reads it: past the end, undefined (NaN in arithmetic)
#[inline(always)]
pub fn at32(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
