//! JavaScript's number semantics, for the ports to give the TypeScript's answers to the bit (as accra-human's
//! finish.rs keeps them): every sum and product in f64 in the TypeScript's order, rounded to f32 only where the
//! TypeScript stores into a Float32Array; Math.min and Math.max carrying a NaN and putting −0 below +0; V8's own
//! Math.hypot (a compensated sum over the largest, not sqrt(x² + y² + z²), which differs from it in a third of cases);
//! a Map's or Set's key for a number (SameValueZero). `x ** 2` is `x * x` in V8 (checked over 2·10⁷ doubles in Node).

/// Math.min of two
#[inline(always)]
pub fn jmin(a: f64, b: f64) -> f64 {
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
pub fn jmax(a: f64, b: f64) -> f64 {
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
#[inline(always)]
pub fn jmin3(a: f64, b: f64, c: f64) -> f64 {
    jmin(jmin(a, b), c)
}
#[inline(always)]
pub fn jmax3(a: f64, b: f64, c: f64) -> f64 {
    jmax(jmax(a, b), c)
}
/// a number's truth (`!x` false): not 0, −0 or NaN
#[inline(always)]
pub fn truthy(x: f64) -> bool {
    x != 0.0 && !x.is_nan()
}
/// V8's Math.hypot (src/builtins/math.tq MathHypot), its arguments' absolute values given (`nan`: one of them NaN)
#[inline(always)]
fn hypot_of(abs: &[f64], nan: bool) -> f64 {
    let mut max = 0.0;
    for &a in abs {
        if a > max {
            max = a;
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
    let mut sum = 0.0;
    let mut compensation = 0.0;
    for &a in abs {
        let n = a / max;
        let summand = n * n - compensation;
        let preliminary = sum + summand;
        compensation = (preliminary - sum) - summand;
        sum = preliminary;
    }
    sum.sqrt() * max
}
#[inline(always)]
fn z(x: f64) -> f64 {
    if x.is_nan() {
        0.0
    } else {
        x.abs()
    }
}
#[inline(always)]
pub fn hypot2(a: f64, b: f64) -> f64 {
    hypot_of(&[z(a), z(b)], a.is_nan() || b.is_nan())
}
#[inline(always)]
pub fn hypot3(a: f64, b: f64, c: f64) -> f64 {
    hypot_of(&[z(a), z(b), z(c)], a.is_nan() || b.is_nan() || c.is_nan())
}
/// `Math.hypot(...) || 1`
#[inline(always)]
pub fn len_or1(a: f64, b: f64, c: f64) -> f64 {
    let l = hypot3(a, b, c);
    if truthy(l) {
        l
    } else {
        1.0
    }
}
/// a Map's or Set's key for a number: SameValueZero (−0 is +0, every NaN one key)
#[inline(always)]
pub fn fkey(x: f64) -> u64 {
    if x == 0.0 {
        0
    } else if x.is_nan() {
        0x7ff8_0000_0000_0000
    } else {
        x.to_bits()
    }
}
/// a typed array's element at an index (undefined, NaN here, past its end)
#[inline(always)]
pub fn at32(a: &[f32], i: usize) -> f64 {
    match a.get(i) {
        Some(&x) => x as f64,
        None => f64::NAN,
    }
}
/// `f[ix[i]]`: an element of `f` at an index read from `ix` (NaN when either is past its end)
#[inline(always)]
pub fn at_ix(f: &[f32], ix: &[u32], i: usize) -> f64 {
    match ix.get(i) {
        Some(&k) => at32(f, k as usize),
        None => f64::NAN,
    }
}
/// a typed array's write at an index (none past its end, as a typed array's)
#[inline(always)]
pub fn put<T: Copy>(a: &mut [T], i: usize, x: T) {
    if let Some(e) = a.get_mut(i) {
        *e = x;
    }
}

/// A map from numbers' keys (fkey) to small integers, by open addressing: a Map's lookups, with nothing allocated per
/// entry. Its slots double when it is half full
pub struct KeyTable {
    keys: Vec<u64>,
    vals: Vec<u32>,
    used: Vec<bool>,
    len: usize,
    mask: usize,
    /// 64 less the slots' bits: a key's home is its product's top bits (the keys here are doubles of whole numbers,
    /// their low bits all 0, so a product's low bits are too)
    shift: u32,
}
impl KeyTable {
    pub fn new(expect: usize) -> KeyTable {
        let mut cap = 16;
        while cap < 2 * expect.max(1) {
            cap <<= 1;
        }
        KeyTable { keys: vec![0; cap], vals: vec![0; cap], used: vec![false; cap], len: 0, mask: cap - 1, shift: 64 - cap.trailing_zeros() }
    }
    pub fn clear(&mut self) {
        self.used.iter_mut().for_each(|u| *u = false);
        self.len = 0;
    }
    #[inline(always)]
    fn home(&self, k: u64) -> usize {
        (k.wrapping_mul(0x9E37_79B9_7F4A_7C15) >> self.shift) as usize
    }
    #[inline]
    pub fn get(&self, k: u64) -> Option<u32> {
        let mut i = self.home(k);
        loop {
            if !self.used[i] {
                return None;
            }
            if self.keys[i] == k {
                return Some(self.vals[i]);
            }
            i = (i + 1) & self.mask;
        }
    }
    /// the key's value, or `v` put in for it; whether it was new
    #[inline]
    pub fn get_or(&mut self, k: u64, v: u32) -> (u32, bool) {
        if 2 * (self.len + 1) > self.keys.len() {
            self.grow();
        }
        let mut i = self.home(k);
        loop {
            if !self.used[i] {
                self.used[i] = true;
                self.keys[i] = k;
                self.vals[i] = v;
                self.len += 1;
                return (v, true);
            }
            if self.keys[i] == k {
                return (self.vals[i], false);
            }
            i = (i + 1) & self.mask;
        }
    }
    pub fn len(&self) -> usize {
        self.len
    }
    /// every key and its value, in the table's order
    pub fn entries(&self) -> impl Iterator<Item = (u64, u32)> + '_ {
        (0..self.keys.len()).filter(|&i| self.used[i]).map(|i| (self.keys[i], self.vals[i]))
    }
    fn grow(&mut self) {
        let old_k = std::mem::take(&mut self.keys);
        let old_v = std::mem::take(&mut self.vals);
        let old_u = std::mem::take(&mut self.used);
        let cap = 2 * old_k.len();
        self.keys = vec![0; cap];
        self.vals = vec![0; cap];
        self.used = vec![false; cap];
        self.mask = cap - 1;
        self.shift = 64 - cap.trailing_zeros();
        self.len = 0;
        for i in 0..old_k.len() {
            if old_u[i] {
                self.get_or(old_k[i], old_v[i]);
            }
        }
    }
}

/// Lists of numbers by key (a Map of arrays, `l.push(x)` in the order met): the keys given ids as first met, the
/// entries then laid out by id in two flat arrays (counting sort), each key's in the order pushed
pub struct Buckets {
    pub table: KeyTable,
    /// (key's id, value) as pushed
    pending: Vec<(u32, u32)>,
    pub start: Vec<u32>,
    pub items: Vec<u32>,
}
impl Buckets {
    pub fn new(expect: usize) -> Buckets {
        Buckets { table: KeyTable::new(expect), pending: Vec::with_capacity(expect), start: Vec::new(), items: Vec::new() }
    }
    #[inline]
    pub fn push(&mut self, key: u64, v: u32) {
        let id = self.table.len() as u32;
        let (id, _) = self.table.get_or(key, id);
        self.pending.push((id, v));
    }
    /// the lists laid out (after the last push)
    pub fn seal(&mut self) {
        let k = self.table.len();
        self.start = vec![0; k + 1];
        for &(id, _) in &self.pending {
            self.start[id as usize + 1] += 1;
        }
        for i in 0..k {
            self.start[i + 1] += self.start[i];
        }
        let mut at: Vec<u32> = self.start[..k].to_vec();
        self.items = vec![0; self.pending.len()];
        for &(id, v) in &self.pending {
            self.items[at[id as usize] as usize] = v;
            at[id as usize] += 1;
        }
        self.pending = Vec::new();
    }
    /// a key's list (after seal), empty when none
    #[inline]
    pub fn list(&self, key: u64) -> &[u32] {
        match self.table.get(key) {
            Some(id) => &self.items[self.start[id as usize] as usize..self.start[id as usize + 1] as usize],
            None => &[],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn min_max_like_js() {
        assert!(jmin(1.0, f64::NAN).is_nan());
        assert!(jmin(0.0, -0.0).is_sign_negative());
        assert!(!jmax(0.0, -0.0).is_sign_negative());
        assert_eq!(jmax3(1.0, 3.0, 2.0), 3.0);
        assert_eq!(hypot3(3.0, 4.0, 0.0), 5.0);
    }
    #[test]
    fn buckets_keep_order() {
        let mut b = Buckets::new(4);
        b.push(7, 1);
        b.push(9, 2);
        b.push(7, 3);
        b.seal();
        assert_eq!(b.list(7), &[1, 3]);
        assert_eq!(b.list(9), &[2]);
        assert_eq!(b.list(5), &[] as &[u32]);
    }
}
