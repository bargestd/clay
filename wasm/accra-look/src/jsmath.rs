//! JavaScript's arithmetic where it is not IEEE's plain one, so the look's numbers are the TypeScript's to the bit.
//! - **atan2 and acos are the page's own**, imported from `Math` (V8's C, compiled per CPU: no one Rust copy matches it
//!   on every machine; accra-rig's jsmath.rs measured Rust's own off on 0.1 to 1.4 % of inputs on this Mac).
//! - **hypot, round, min and max** are accra-rig's (src/jsmath.rs lines 110 to 193, copied by line range with sed, not
//!   retyped): V8's MathHypot in plain IEEE steps, ECMAScript's round, Math.min's and Math.max's NaN and signed zero.
#![allow(dead_code)]
mod js {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = acos)]
        pub fn acos(x: f64) -> f64;
    }
}
/// Math.atan2
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    js::atan2(y, x)
}
/// Math.acos
#[inline]
pub fn acos(x: f64) -> f64 {
    js::acos(x)
}
/// Math.PI
pub const PI: f64 = std::f64::consts::PI;
/// ECMAScript's ToInt32 (an Int32Array's store): NaN and the infinities 0, else the integer part modulo 2^32
#[inline]
pub fn to_int32(x: f64) -> i32 {
    // (in range: the integer part itself, the common case, without the modulo's library call)
    if x.abs() < 2147483648.0 {
        return x as i32;
    }
    if !x.is_finite() {
        return 0;
    }
    let t = x.trunc();
    let m = t.rem_euclid(4294967296.0);
    (if m >= 2147483648.0 { m - 4294967296.0 } else { m }) as i32
}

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
#[inline]
pub fn hypot2(a: f64, b: f64) -> f64 {
    hypot(&[a, b])
}
#[inline]
pub fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    hypot(&[a, b, c])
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
/// Math.max(a, b, c)
#[inline]
pub fn max3(a: f64, b: f64, c: f64) -> f64 {
    max(max(a, b), c)
}
