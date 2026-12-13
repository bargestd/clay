//! grow.ts's own loops (not his hair system's), bit for bit: init's base on his head (toHead at each base vertex) and
//! its rings (ringsOf), his roots' cache with more roots than he draws (overRoots), the two passes that soften the
//! face's hair's coverage over the rings (grow), the brow hairs cut at the slits (trimAtSlits), the scalp map's hash
//! (scalpHash). What a worker reads at init is kept here (the rings, scratch).
use crate::js::{max, min, round};

/// what a worker keeps of the base for its grows: the base's places on his head (`hp`, f32 as grow.ts keeps them) and
/// each vertex's neighbours along the triangles' edges (an edge two triangles share listed twice)
pub struct Kit {
    pub hp: Vec<f32>,
    pub at: Vec<u32>,
    pub nb: Vec<u32>,
    cov: Vec<f32>,
    /// the hash's two lanes, carried over the faces
    pub ha: u32,
    pub hb: u32,
    /// overRoots' answer
    pub roots_tri: Vec<u32>,
    pub roots_data: Vec<f32>,
    pub roots_start: Vec<u32>,
    pub roots_per_tri: Vec<u16>,
}

impl Kit {
    /// init's: the base's `n` vertices on his head (head.ts toHead: s·x + offset), its rings (grow.ts ringsOf)
    pub fn new(pos: &[f32], n: usize, tri: &[u32], s: f64, f: [f64; 3]) -> Kit {
        let mut hp = vec![0.0f32; n * 3];
        for v in 0..n {
            for k in 0..3 {
                let x = pos.get(v * 3 + k).map_or(f64::NAN, |&x| x as f64);
                hp[v * 3 + k] = (s * x + f[k]) as f32;
            }
        }
        // ringsOf (an index past the base's is left as the typed arrays leave it: not written)
        let mut at = vec![0u32; n + 1];
        for &t in tri {
            let i = t as usize + 1;
            if i <= n {
                at[i] = at[i].wrapping_add(2);
            }
        }
        for v in 0..n {
            at[v + 1] = at[v + 1].wrapping_add(at[v]);
        }
        let mut nb = vec![0u32; at[n] as usize];
        let mut fill: Vec<u32> = at[..n].to_vec();
        let put = |nb: &mut Vec<u32>, fill: &mut Vec<u32>, a: u32, b: u32| {
            if let Some(f) = fill.get_mut(a as usize) {
                if let Some(x) = nb.get_mut(*f as usize) {
                    *x = b;
                }
                *f = f.wrapping_add(1);
            }
        };
        for t in tri.chunks_exact(3) {
            for k in 0..3 {
                let (a, b) = (t[k], t[(k + 1) % 3]);
                put(&mut nb, &mut fill, a, b);
                put(&mut nb, &mut fill, b, a);
            }
        }
        Kit { hp, at, nb, cov: vec![0.0; n], ha: 0, hb: 0, roots_tri: Vec::new(), roots_data: Vec::new(), roots_start: Vec::new(), roots_per_tri: Vec::new() }
    }

    /// grow's two passes over the rings: the beard's and the moustache's coverage (edit's y, 4 a vertex) softened where
    /// the vertex's part is theirs (0.5 to 2.5)
    pub fn smooth(&mut self, edit: &mut [f32]) {
        let nv = self.hp.len() / 3;
        let (at, nb, cov) = (&self.at, &self.nb, &mut self.cov);
        let ed = |edit: &[f32], i: usize| edit.get(i).map_or(f64::NAN, |&x| x as f64);
        for _ in 0..2 {
            for v in 0..nv {
                cov[v] = ed(edit, v * 4 + 1) as f32;
            }
            for v in 0..nv {
                let part = ed(edit, v * 4 + 2);
                if part < 0.5 || part > 2.5 || at[v + 1] == at[v] {
                    continue;
                }
                let mut sum = 0.0f64;
                for &j in &nb[at[v] as usize..at[v + 1] as usize] {
                    sum += cov.get(j as usize).map_or(f64::NAN, |&x| x as f64);
                }
                if let Some(e) = edit.get_mut(v * 4 + 1) {
                    *e = (0.5 * cov[v] as f64 + 0.5 * sum / (at[v + 1].wrapping_sub(at[v])) as f64) as f32;
                }
            }
        }
    }

    /// scalpHash over one face's bytes (its 32-bit words, little-endian; a last part word left out), carried on from the
    /// faces before (`ha`, `hb`: 0x811c9dc5 and 0x9e3779b9 to start)
    pub fn hash(&mut self, d: &[u8]) {
        let (mut a, mut b) = (self.ha, self.hb);
        for w in d.chunks_exact(4) {
            let x = u32::from_le_bytes([w[0], w[1], w[2], w[3]]);
            a = (a ^ x).wrapping_mul(0x0100_0193);
            b = (b ^ x.rotate_left(16)).wrapping_mul(0x85eb_ca6b) ^ (b >> 13);
        }
        self.ha = a;
        self.hb = b;
    }

    /// overRoots: his roots' cache (`tri`, `data` 5 a root, `start` a group, `per_tri`) with `over - 1` more roots a
    /// triangle, drawn as his generator draws them (mulberry32, his group number), each group's after its own
    pub fn over_roots(&mut self, tri: &[u32], data: &[f32], start: &[u32], per_tri: &[u16], over: f64) {
        let groups = start.len().saturating_sub(1);
        let gf = groups as f64;
        let group_of = |r1: f64, r3: f64| -> f64 {
            let f = ((r3 as f32) * 7.31f32 + (r1 as f32) * 3.7f32) as f64;
            min(gf - 1.0, ((f - f.floor()) * gf).floor())
        };
        let mut ntri: Vec<u32> = Vec::new();
        let mut ndata: Vec<f64> = Vec::new();
        let mut ngroup: Vec<f64> = Vec::new();
        let mut out_per = vec![0u16; per_tri.len()];
        for t in 0..per_tri.len() {
            // (his generator, seeded by the triangle: `t * 2246822519 + 31 >>> 0`, exact below 2^53)
            let mut st = ((t as u64).wrapping_mul(2_246_822_519).wrapping_add(31)) as u32;
            let mut r = || {
                st = st.wrapping_add(0x6d2b_79f5);
                let mut x = st;
                x = (x ^ (x >> 15)).wrapping_mul(x | 1);
                x ^= x.wrapping_add((x ^ (x >> 7)).wrapping_mul(x | 61));
                ((x ^ (x >> 14)) as f64) / 4_294_967_296.0
            };
            let want = per_tri[t] as f64 * (over - 1.0);
            let n = want.floor() + if r() < want - want.floor() { 1.0 } else { 0.0 };
            out_per[t] = min(65535.0, per_tri[t] as f64 + n) as u16;
            let mut k = 0.0;
            while k < n {
                let (mut a, mut b) = (r(), r());
                if a + b > 1.0 {
                    a = 1.0 - a;
                    b = 1.0 - b;
                }
                let (r1, r2, r3) = (r(), r(), r());
                ntri.push((t * 3) as u32);
                ndata.extend_from_slice(&[a, b, r1, r2, r3]);
                ngroup.push(group_of(r1, r3));
                k += 1.0;
            }
        }
        let mut size = vec![0u32; groups];
        for &g in &ngroup {
            if g >= 0.0 && (g as usize) < groups {
                size[g as usize] = size[g as usize].wrapping_add(1);
            }
        }
        let mut st = vec![0u32; groups + 1];
        for g in 0..groups {
            st[g + 1] = st[g].wrapping_add(start[g + 1].wrapping_sub(start[g])).wrapping_add(size[g]);
        }
        let total = st[groups] as usize;
        let mut otri = vec![0u32; total];
        let mut odata = vec![0.0f32; total * 5];
        let mut at: Vec<u32> = st[..groups].to_vec();
        for g in 0..groups {
            for k in start[g] as usize..start[g + 1] as usize {
                let o = at[g] as usize;
                at[g] += 1;
                if o < total {
                    otri[o] = tri.get(k).copied().unwrap_or(0);
                    for j in 0..5 {
                        // (`set` of a subarray: past the data's end, what is there is copied short)
                        if let Some(&x) = data.get(k * 5 + j) {
                            odata[o * 5 + j] = x;
                        }
                    }
                }
            }
        }
        for k in 0..ngroup.len() {
            let g = ngroup[k] as usize;
            let o = at[g] as usize;
            at[g] += 1;
            otri[o] = ntri[k];
            for j in 0..5 {
                odata[o * 5 + j] = ndata[k * 5 + j] as f32;
            }
        }
        self.roots_tri = otri;
        self.roots_data = odata;
        self.roots_start = st;
        self.roots_per_tri = out_per;
    }
}

/// trimAtSlits: the brow hairs (rnd's w rounds to 3) cut where they cross a slit (`slits`: the slits' x), each to the
/// room before it along the brow
pub fn trim_at_slits(count: usize, rnd: &[f32], root: &[f32], comb: &[f32], len: &mut [f32], slits: &[f64]) {
    const HALF: f64 = 0.0011;
    let rd = |a: &[f32], i: usize| a.get(i).map_or(f64::NAN, |&x| x as f64);
    for i in 0..count {
        if round(rd(rnd, i * 4 + 3)) != 3.0 {
            continue;
        }
        let (x, cx) = (rd(root, i * 3), rd(comb, i * 3));
        let along = 0.94 * cx.abs() * (0.72 + 0.28 * rd(rnd, i * 4));
        if along < 1e-3 {
            continue;
        }
        for &sx in slits {
            let dx = sx - x;
            if sx * x <= 0.0 || dx * cx <= 0.0 || dx.abs() <= HALF {
                continue;
            }
            let room = (dx.abs() - HALF) / along;
            if rd(len, i) > room {
                if let Some(l) = len.get_mut(i) {
                    *l = max(0.0003, room) as f32;
                }
            }
        }
    }
}
