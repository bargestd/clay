//! JavaScript's arithmetic where it is not IEEE's plain one, so the cloth's numbers are live.ts's to the bit (as
//! wasm/accra-rig's jsmath.rs, copied, not shared: the crates are separate modules).
//!
//! - **sin, cos, atan2 and pow are the page's own** (imported from `Math`): V8's are C (fdlibm) compiled per CPU, and
//!   on arm64 clang fuses their multiply-adds, so no one Rust copy matches V8 on every machine. The import is the same
//!   C function the TypeScript calls, on every engine and CPU. `x ** y` is Math.pow (one function in V8); `x ** 2` is
//!   `x * x` (fdlibm's pow returns x*x for y = 2; 6·10^6 inputs, 0 differ on Node 26, 13 Dec 2026), written so here.
//! - **hypot** is V8's builtin (builtins/math.tq MathHypot: the largest magnitude taken out, a compensated sum of the
//!   squares, the root times the largest), written in plain IEEE steps, so it is copied here.
//! - **round** is ECMAScript's (ties toward +∞, −0 kept): ceil then back one if past the half.
//! - **min / max** are Math.min's and Math.max's: NaN wins, and +0 is greater than −0.
//! - **ToInt32** for the body grid's hash (`^` on doubles).
//! - **The page's answers are kept** (a direct-mapped table a function, 4096 entries, keyed by the input's bits): the
//!   functions are pure, so an answer kept is the answer the page would give, to the bit. A step's pow asks the same
//!   two or three things every frame.
mod js {
    use wasm_bindgen::prelude::*;
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = Math, js_name = sin)]
        pub fn sin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = cos)]
        pub fn cos(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = atan2)]
        pub fn atan2(y: f64, x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = pow)]
        pub fn pow(x: f64, y: f64) -> f64;
    }
}

const MEMO_BITS: u32 = 12;
const MEMO: usize = 1 << MEMO_BITS;
/// a function's kept answers: the input's bits (two for atan2 and pow), the answer
struct Memo {
    a: [u64; MEMO],
    b: [u64; MEMO],
    v: [f64; MEMO],
}
const EMPTY: Memo = Memo { a: [0; MEMO], b: [0; MEMO], v: [0.0; MEMO] };
// (wasm without threads: one caller at a time)
static mut MEMOS: [Memo; 4] = [EMPTY, EMPTY, EMPTY, EMPTY];
static mut READY: bool = false;
const SIN: usize = 0;
const COS: usize = 1;
const ATAN2: usize = 2;
const POW: usize = 3;

/// the tables made true before any is read: every entry keyed by +0 (and +0, +0) with the page's answer there
pub fn init() {
    // SAFETY: single-threaded wasm; no other reference to the tables is alive here
    unsafe {
        if *std::ptr::addr_of!(READY) {
            return;
        }
        let at0 = [js::sin(0.0), js::cos(0.0), js::atan2(0.0, 0.0), js::pow(0.0, 0.0)];
        let m = &mut *std::ptr::addr_of_mut!(MEMOS);
        for (k, t) in m.iter_mut().enumerate() {
            t.a.fill(0);
            t.b.fill(0);
            t.v.fill(at0[k]);
        }
        *std::ptr::addr_of_mut!(READY) = true;
    }
}
#[inline]
fn slot(a: u64, b: u64) -> usize {
    let h = (a ^ (a >> 29) ^ b.rotate_left(17)).wrapping_mul(0x9e37_79b9_7f4a_7c15);
    (h >> (64 - MEMO_BITS)) as usize
}
#[inline]
fn kept(f: usize, x: f64, y: f64, call: impl FnOnce() -> f64) -> f64 {
    let (a, b) = (x.to_bits(), y.to_bits());
    let i = slot(a, b);
    // SAFETY: single-threaded wasm; the reference lives only in this call, which calls no other kept()
    let t = unsafe { &mut (*std::ptr::addr_of_mut!(MEMOS))[f] };
    if t.a[i] == a && t.b[i] == b {
        return t.v[i];
    }
    let v = call();
    t.a[i] = a;
    t.b[i] = b;
    t.v[i] = v;
    v
}
/// Math.sin
#[inline]
pub fn sin(x: f64) -> f64 {
    kept(SIN, x, 0.0, || js::sin(x))
}
/// Math.cos
#[inline]
pub fn cos(x: f64) -> f64 {
    kept(COS, x, 0.0, || js::cos(x))
}
/// Math.atan2
#[inline]
pub fn atan2(y: f64, x: f64) -> f64 {
    kept(ATAN2, y, x, || js::atan2(y, x))
}
/// Math.pow, `x ** y` (not for y = 2: write x * x)
#[inline]
pub fn pow(x: f64, y: f64) -> f64 {
    kept(POW, x, y, || js::pow(x, y))
}

/// Math.PI
pub const PI: f64 = std::f64::consts::PI;

/// Math.hypot of three numbers (V8's MathHypot)
#[inline]
pub fn hypot3(x: f64, y: f64, z: f64) -> f64 {
    let xs = [x, y, z];
    let mut abs = [0.0f64; 3];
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
    for &a in abs.iter() {
        let n = a / max;
        let s = n * n - comp;
        let p = sum + s;
        comp = (p - sum) - s;
        sum = p;
    }
    sum.sqrt() * max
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

/// ECMAScript ToInt32 of a number (`x ^ y`, `x | 0`)
#[inline]
pub fn to_int32(x: f64) -> i32 {
    if !x.is_finite() {
        return 0;
    }
    let t = x.trunc();
    if t.abs() < 9.2e18 {
        (t as i64) as i32
    } else {
        ((t % 4294967296.0) as i64) as i32
    }
}

/// a number's truth (`if (x)`): neither 0 nor NaN
#[inline]
pub fn truthy(x: f64) -> bool {
    x != 0.0 && !x.is_nan()
}

/// a number as a JavaScript Map's or a template string's key: +0 for −0 (`${-0}` is "0"), one NaN
#[inline]
pub fn key_bits(x: f64) -> u64 {
    if x == 0.0 {
        0
    } else if x.is_nan() {
        0x7ff8_0000_0000_0000
    } else {
        x.to_bits()
    }
}
