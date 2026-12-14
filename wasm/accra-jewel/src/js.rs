//! JavaScript's arithmetic where it is not IEEE's plain one, so the jewellery's numbers are the TypeScript's to the bit
//! (the rules wasm/accra-rig/src/jsmath.rs checked against V8, 13 Dec 2026; what this crate calls of them):
//!
//! - **sin, cos, atan2 are the page's own** (imported from `Math`): V8's are C (fdlibm) compiled per CPU, so no one
//!   Rust copy matches V8 on every machine; the import is the same function the TypeScript calls. The placement's turns
//!   call them (6 a turn, 2 turns a placement); a ring's or a bracelet's section asks only which of 16 ways round each
//!   point is (`way16`), found by libm's atan2 in the module and by the page's only where the two could disagree.
//! - **hypot** is V8's builtin (builtins/math.tq MathHypot: the largest magnitude taken out, a compensated sum of the
//!   squares, the root times the largest), in plain IEEE steps (copied from accra-rig's jsmath.rs: 10^7 inputs, 0
//!   differ); `sqrt(x² + y² + z²)` differs from it in about a third of cases.
//! - **min / max** are Math.min's and Math.max's: NaN wins, and −0 is below +0.
//! Everything else the ported code does is IEEE's own (+, −, ×, ÷, sqrt, floor, abs, comparisons), the same in f64 here
//! as in JavaScript's numbers; nothing is fused (wasm has no fused multiply-add and Rust never contracts).

mod imp {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = sin)]
        pub fn sin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = cos)]
        pub fn cos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
    }
}

/// Math.sin (the page's)
#[inline]
pub fn sin(x: f64) -> f64 {
    // (sin ±0 is ±0 and cos 0 is 1 in every libm: most of the turns are 0, and those skip the call)
    if x == 0.0 {
        return x;
    }
    imp::sin(x)
}
/// Math.cos (the page's)
#[inline]
pub fn cos(x: f64) -> f64 {
    if x == 0.0 {
        return 1.0;
    }
    imp::cos(x)
}
/// Math.atan2 (the page's)
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    imp::atan2(y, x)
}

/// Math.PI
pub const PI: f64 = std::f64::consts::PI;

/// `Math.min(15, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 16))`: which of 16 ways round (x, y)
/// is in (jewel.ts section). Found by this module's own atan2 (libm's, compiled in: no call out of the module, which
/// cost more than the rest of a wrist's section) wherever its sixteenths are more than 1e-9 from a whole number: the
/// page's atan2 and libm's are each within a couple of ulps of the true angle (about 1e-15 in sixteenths), so the floor
/// is the same; nearer a whole number, and for NaN, by the page's own, so the way is the TypeScript's everywhere
#[inline]
pub fn way16(y: f64, x: f64) -> f64 {
    let f = ((y.atan2(x) + PI) / (2.0 * PI)) * 16.0;
    let fl = f.floor();
    if f - fl > 1e-9 && fl + 1.0 - f > 1e-9 {
        return min(15.0, fl);
    }
    min(15.0, (((atan2(y, x) + PI) / (2.0 * PI)) * 16.0).floor())
}

/// `Math.min(n - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * n))`: which of `n` ways round (x, y)
/// is in (jewel.ts wayOf, a ring's hole), as `way16`: libm's atan2 away from a whole number, the page's near one
#[inline]
pub fn way_n(y: f64, x: f64, n: f64) -> f64 {
    let f = ((y.atan2(x) + PI) / (2.0 * PI)) * n;
    let fl = f.floor();
    if f - fl > 1e-9 && fl + 1.0 - f > 1e-9 {
        return min(n - 1.0, fl);
    }
    min(n - 1.0, (((atan2(y, x) + PI) / (2.0 * PI)) * n).floor())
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
/// Math.hypot(a, b)
#[inline]
pub fn hypot2(a: f64, b: f64) -> f64 {
    hypot(&[a, b])
}
/// Math.hypot(a, b, c)
#[inline]
pub fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    hypot(&[a, b, c])
}
/// Math.hypot(a, b, c, d)
#[inline]
pub fn hypot4(a: f64, b: f64, c: f64, d: f64) -> f64 {
    hypot(&[a, b, c, d])
}

/// `x || 1` for a number: 1 where x is 0, −0 or NaN
#[inline(always)]
pub fn or1(x: f64) -> f64 {
    if x == 0.0 || x.is_nan() {
        1.0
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
/// Math.min(a, b, c)
#[inline]
pub fn min3(a: f64, b: f64, c: f64) -> f64 {
    min(min(a, b), c)
}
/// Math.max(a, b, c)
#[inline]
pub fn max3(a: f64, b: f64, c: f64) -> f64 {
    max(max(a, b), c)
}

/// a Float32Array's element as JavaScript reads it: past the end, undefined (NaN in arithmetic)
#[inline(always)]
pub fn at32(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
