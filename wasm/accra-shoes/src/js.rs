//! JavaScript's arithmetic where it is not IEEE's plain one, as the TypeScript this crate stands for meets it (the
//! helpers are the ones wasm/accra-human/src/finish.rs and wasm/accra-hair/src/js.rs checked against V8):
//! - **cos, sin, atan2, hypot are the page's own**, imported from `Math`: V8's are C (fdlibm) compiled per CPU, so no
//!   one Rust copy matches V8 on every machine; the import is the same function the TypeScript calls. They run a few
//!   times a body or a fit (a foot's frame, a shoe's turns), never a vertex;
//! - Math.min and Math.max carry a NaN and put −0 below +0; Math.round rounds a half up (V8's Float64Round);
//! - a read past an array, or at a NaN index, is undefined there and NaN here (`rd32`, `rd64`): it compares false and
//!   spreads through a sum as undefined does;
//! - a store into a Float32Array is `as f32` (round to nearest even, as the store does).
//! Everything else is IEEE's own (+, −, ×, ÷, sqrt, floor, comparisons), the same in f64 here as in JavaScript.

mod imp {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = cos)]
        pub fn cos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = sin)]
        pub fn sin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = hypot)]
        pub fn hypot(a: f64, b: f64) -> f64;
    }
}
/// Math.cos (the page's)
#[inline]
pub fn cos(x: f64) -> f64 {
    imp::cos(x)
}
/// Math.sin (the page's)
#[inline]
pub fn sin(x: f64) -> f64 {
    imp::sin(x)
}
/// Math.atan2 (the page's)
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    imp::atan2(y, x)
}
/// Math.hypot of two (the page's)
#[inline]
pub fn hypot(a: f64, b: f64) -> f64 {
    imp::hypot(a, b)
}

/// Math.min of two
#[inline(always)]
pub fn min(a: f64, b: f64) -> f64 {
    if a < b {
        a
    } else if b < a {
        b
    } else if a == b {
        if a == 0.0 && (a.is_sign_negative() || b.is_sign_negative()) {
            -0.0
        } else {
            a
        }
    } else {
        f64::NAN
    }
}
/// Math.max of two
#[inline(always)]
pub fn max(a: f64, b: f64) -> f64 {
    if a > b {
        a
    } else if b > a {
        b
    } else if a == b {
        if a == 0.0 && !(a.is_sign_negative() && b.is_sign_negative()) {
            0.0
        } else {
            a
        }
    } else {
        f64::NAN
    }
}
/// Math.round (V8's Float64Round: up from a half)
#[inline(always)]
pub fn round(x: f64) -> f64 {
    let c = x.ceil();
    if c - 0.5 <= x {
        c
    } else {
        c - 1.0
    }
}
/// a typed array's element at a number: undefined (NaN here) past its end or at a NaN. The indices here are whole
/// numbers or NaN by construction (floors, rounds, counts)
#[inline(always)]
pub fn rd32(a: &[f32], i: f64) -> f64 {
    if i >= 0.0 && i < a.len() as f64 {
        a[i as usize] as f64
    } else {
        f64::NAN
    }
}
#[inline(always)]
pub fn rd64(a: &[f64], i: f64) -> f64 {
    if i >= 0.0 && i < a.len() as f64 {
        a[i as usize]
    } else {
        f64::NAN
    }
}
/// an array's element at a whole index (undefined, NaN, past its end)
#[inline(always)]
pub fn at32(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
