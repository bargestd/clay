//! A sparse matrix in compressed rows, f64 (B4; ADR-0016). Built from triplets in a fixed order: sorted by (row,
//! column), duplicates summed in that order, so the same input always gives the same matrix to the bit.

#[derive(Clone, Debug, PartialEq)]
pub struct Csr {
    pub n: usize,
    /// row r's entries are `start[r]..start[r + 1]`
    pub start: Vec<u32>,
    pub col: Vec<u32>,
    pub val: Vec<f64>,
}

impl Csr {
    /// an n × n matrix from (row, column, value) triplets; the triplets are sorted in place
    pub fn from_triplets(n: usize, t: &mut [(u32, u32, f64)]) -> Csr {
        t.sort_unstable_by(|a, b| (a.0, a.1).cmp(&(b.0, b.1)).then(a.2.total_cmp(&b.2)));
        let mut start = vec![0u32; n + 1];
        let mut col = Vec::with_capacity(t.len());
        let mut val: Vec<f64> = Vec::with_capacity(t.len());
        let mut last = (u32::MAX, u32::MAX);
        for &(r, c, v) in t.iter() {
            assert!((r as usize) < n && (c as usize) < n, "csr: ({r}, {c}) outside {n}");
            if (r, c) == last {
                *val.last_mut().unwrap() += v;
            } else {
                col.push(c);
                val.push(v);
                start[r as usize + 1] += 1;
                last = (r, c);
            }
        }
        for r in 0..n {
            start[r + 1] += start[r];
        }
        Csr { n, start, col, val }
    }

    pub fn nnz(&self) -> usize {
        self.val.len()
    }

    #[inline]
    pub fn row(&self, r: usize) -> (&[u32], &[f64]) {
        let (a, b) = (self.start[r] as usize, self.start[r + 1] as usize);
        (&self.col[a..b], &self.val[a..b])
    }

    /// y = A·x
    pub fn mul(&self, x: &[f64], y: &mut [f64]) {
        for (r, yr) in y.iter_mut().enumerate().take(self.n) {
            let (c, v) = self.row(r);
            let mut s = 0.0;
            for k in 0..c.len() {
                s += v[k] * x[c[k] as usize];
            }
            *yr = s;
        }
    }

    pub fn get(&self, r: usize, c: usize) -> f64 {
        let (cols, vals) = self.row(r);
        cols.binary_search(&(c as u32)).map(|k| vals[k]).unwrap_or(0.0)
    }

    pub fn diag(&self) -> Vec<f64> {
        (0..self.n).map(|r| self.get(r, r)).collect()
    }

    /// whether A = Aᵀ to `tol`
    pub fn is_symmetric(&self, tol: f64) -> bool {
        (0..self.n).all(|r| {
            let (c, v) = self.row(r);
            c.iter().zip(v).all(|(&c, &v)| (self.get(c as usize, r) - v).abs() <= tol * (1.0 + v.abs()))
        })
    }

    /// the block of the rows and columns `keep` marks, and each kept index's place in it (u32::MAX for the others)
    pub fn block(&self, keep: &[bool]) -> (Csr, Vec<u32>) {
        let mut at = vec![u32::MAX; self.n];
        let mut m = 0u32;
        for (i, &k) in keep.iter().enumerate() {
            if k {
                at[i] = m;
                m += 1;
            }
        }
        let mut start = vec![0u32; m as usize + 1];
        let (mut col, mut val) = (Vec::new(), Vec::new());
        for r in 0..self.n {
            if at[r] == u32::MAX {
                continue;
            }
            let (c, v) = self.row(r);
            for k in 0..c.len() {
                if at[c[k] as usize] != u32::MAX {
                    col.push(at[c[k] as usize]);
                    val.push(v[k]);
                }
            }
            start[at[r] as usize + 1] = col.len() as u32;
        }
        (Csr { n: m as usize, start, col, val }, at)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn triplets_are_summed_and_ordered() {
        let mut t = vec![(1, 0, 2.0), (0, 1, 1.0), (1, 0, 3.0), (0, 0, 4.0), (1, 1, -1.0)];
        let a = Csr::from_triplets(2, &mut t);
        assert_eq!(a.start, vec![0, 2, 4]);
        assert_eq!(a.col, vec![0, 1, 0, 1]);
        assert_eq!(a.val, vec![4.0, 1.0, 5.0, -1.0]);
        let mut y = [0.0; 2];
        a.mul(&[1.0, 2.0], &mut y);
        assert_eq!(y, [6.0, 3.0]);
        assert_eq!(a.diag(), vec![4.0, -1.0]);
        assert!(!a.is_symmetric(1e-12));
        let (b, at) = a.block(&[false, true]);
        assert_eq!((b.n, b.val.clone(), at), (1, vec![-1.0], vec![u32::MAX, 0]));
    }
}
