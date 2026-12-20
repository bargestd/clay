//! Two things of the standard library in a small form (20 Dec 2026). The compiler makes a copy of a generic function for
//! every place that calls it with a closure of its own: `sort_by` is 5 to 8 KB a copy, and accra-gen held 26 of them
//! (174 KB of 1,016); `f64::clamp` with limits not known beforehand carries the printing of numbers (20 KB) for a
//! message nobody reads. Use these in the kernels compiled to wasm.

/// what a run sorted by insertion is at most: the lists here are mostly the few crossings of one edge
const RUN: usize = 16;

/// `v` in order, what is equal kept as it came: the order `sort_by` gives (a stable order is one order only).
/// `less(a, b)`: a comes before b. Merges from the shorter runs up, so a long list costs n log n as well.
pub fn sort<T: Copy>(v: &mut [T], mut less: impl FnMut(&T, &T) -> bool) {
    let n = v.len();
    for run in v.chunks_mut(RUN) {
        for i in 1..run.len() {
            let x = run[i];
            let mut j = i;
            while j > 0 && less(&x, &run[j - 1]) { run[j] = run[j - 1]; j -= 1; }
            run[j] = x;
        }
    }
    if n <= RUN { return; }
    let mut left: Vec<T> = Vec::with_capacity(n);
    let mut w = RUN;
    while w < n {
        let mut a = 0;
        while a + w < n {
            let (m, e) = (a + w, (a + 2 * w).min(n));
            // (two runs already in order, the common case of a list nearly sorted)
            if less(&v[m], &v[m - 1]) {
                left.clear();
                left.extend_from_slice(&v[a..m]);
                let (mut i, mut j, mut k) = (0, m, a);
                while i < left.len() {
                    if j < e && less(&v[j], &left[i]) { v[k] = v[j]; j += 1; } else { v[k] = left[i]; i += 1; }
                    k += 1;
                }
            }
            a = e;
        }
        w *= 2;
    }
}

/// numbers upwards, -0 and 0 equal (`partial_cmp`; there is no NaN in what is sorted)
#[inline(never)]
pub fn sort_f64(v: &mut [f64]) { sort(v, |a, b| a < b); }

/// numbers upwards, -0 before 0 (`total_cmp`)
#[inline(never)]
pub fn sort_total(v: &mut [f64]) { sort(v, |a, b| a.total_cmp(b).is_lt()); }

/// `clamp` without its check that the limits are the right way round
#[inline]
pub fn clamp<T: PartialOrd>(x: T, lo: T, hi: T) -> T { if x < lo { lo } else if x > hi { hi } else { x } }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_order_as_std() {
        let mut s = 1u32;
        let mut next = || { s ^= s << 13; s ^= s >> 17; s ^= s << 5; s };
        for n in (0..70).chain([127, 128, 129, 1000, 4097]) {
            for spread in [2, 7, 100, 1 << 30] {
                let v: Vec<(u32, usize)> = (0..n).map(|i| (next() % spread, i)).collect();
                let (mut a, mut b) = (v.clone(), v);
                a.sort_by(|p, q| p.0.cmp(&q.0));
                sort(&mut b, |p, q| p.0 < q.0);
                assert_eq!(a, b);
            }
        }
        let z: Vec<f64> = (0..300).map(|_| [-0.0, 0.0, 1.5, -2.0, f64::INFINITY][next() as usize % 5]).collect();
        let bits = |v: &[f64]| v.iter().map(|x| x.to_bits()).collect::<Vec<_>>();
        let (mut a, mut b) = (z.clone(), z.clone());
        a.sort_by(|p, q| p.partial_cmp(q).unwrap());
        sort_f64(&mut b);
        assert_eq!(bits(&a), bits(&b));
        let (mut a, mut b) = (z.clone(), z);
        a.sort_by(f64::total_cmp);
        sort_total(&mut b);
        assert_eq!(bits(&a), bits(&b));
        for x in [-1.0, -0.0, 0.0, 0.5, 1.0, 2.0, f64::NAN] { assert_eq!(clamp(x, 0.0, 1.0).to_bits(), x.clamp(0.0, 1.0).to_bits()); }
    }
}
