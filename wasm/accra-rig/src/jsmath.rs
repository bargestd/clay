//! JavaScript's arithmetic where it is not IEEE's plain one, so the rig's numbers are the TypeScript's to the bit.
//!
//! - **sin, cos, atan2, asin, acos are the page's own** (imported from `Math`): V8's are C (fdlibm, and glibc's sin and
//!   cos) compiled per CPU, and on arm64 clang fuses their multiply-adds (an fdlibm asin with fused multiply-adds
//!   matches V8 on 2^20 inputs of 2^20; without, 1.2 % differ), so no one Rust copy matches V8 on every machine. Rust's
//!   own (musl's, unfused) differ from this Mac's V8 on 0.1 to 1.4 % of inputs (13 Dec 2026, 10^7 each). The import
//!   is the same C function the TypeScript calls, on every engine and CPU; it costs 3 to 5 ns a call over Rust's.
//! - **hypot** is V8's builtin (builtins/math.tq MathHypot: the largest magnitude taken out, a compensated sum of the
//!   squares, the root times the largest), written in plain IEEE steps, so it is copied here (10^7 inputs, 0 differ).
//! - **round** is ECMAScript's (ties toward +∞, −0 kept): V8's Float64Round, ceil then back one if past the half.
//! - **min / max** are Math.min's and Math.max's: NaN wins, and +0 is greater than −0.
//! - **The page's answers are kept** (a direct-mapped table a function, 4096 entries, keyed by the input's bits): the
//!   functions are pure, so an answer kept is the answer the page would give, to the bit. A street person's step asks
//!   about 785 of them (13 Dec 2026: the clips' turns clamped and read again, the same angles wrapped in each check);
//!   71 % had been asked just before.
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
        #[wasm_bindgen(js_namespace = Math, js_name = asin)]
        pub fn asin(x: f64) -> f64;
        #[wasm_bindgen(js_namespace = Math, js_name = acos)]
        pub fn acos(x: f64) -> f64;
    }
}

const MEMO_BITS: u32 = 12;
const MEMO: usize = 1 << MEMO_BITS;
/// a function's kept answers: the input's bits (two for atan2), the answer
struct Memo {
    a: [u64; MEMO],
    b: [u64; MEMO],
    v: [f64; MEMO],
}
const EMPTY: Memo = Memo { a: [0; MEMO], b: [0; MEMO], v: [0.0; MEMO] };
// (wasm without threads: one caller at a time)
static mut MEMOS: [Memo; 5] = [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
const SIN: usize = 0;
const COS: usize = 1;
const ATAN2: usize = 2;
const ASIN: usize = 3;
const ACOS: usize = 4;

/// the tables made true before any is read: every entry keyed by +0 (and +0, +0 for atan2) with the page's answer there
pub fn init() {
    let at0 = [js::sin(0.0), js::cos(0.0), js::atan2(0.0, 0.0), js::asin(0.0), js::acos(0.0)];
    // SAFETY: single-threaded wasm; no other reference to the tables is alive here
    let m = unsafe { &mut *std::ptr::addr_of_mut!(MEMOS) };
    for (k, t) in m.iter_mut().enumerate() {
        t.a.fill(0);
        t.b.fill(0);
        t.v.fill(at0[k]);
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
/// Math.asin
#[inline]
pub fn asin(x: f64) -> f64 {
    kept(ASIN, x, 0.0, || js::asin(x))
}
/// Math.acos
#[inline]
pub fn acos(x: f64) -> f64 {
    kept(ACOS, x, 0.0, || js::acos(x))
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
