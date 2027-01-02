//! A plain 3D Fourier transform on a grid whose sides are powers of two, in batches of lines so the inner loop is a vector one.
use crate::par::{par, P};

pub type C = [f32; 2];
const B: usize = 16;

struct Plan { n: usize, rev: Vec<u32>, tw: Vec<C> }
impl Plan {
    fn new(n: usize, inv: bool) -> Plan {
        let bits = n.trailing_zeros();
        let rev = (0..n as u32).map(|i| if bits == 0 { 0 } else { i.reverse_bits() >> (32 - bits) }).collect();
        let s = if inv { 1.0 } else { -1.0 };
        let tw = (0..n / 2).map(|i| { let a = s * std::f64::consts::TAU * i as f64 / n as f64; [a.cos() as f32, a.sin() as f32] }).collect();
        Plan { n, rev, tw }
    }
    /// `B` lines side by side: re[i][lane], im[i][lane], already in bit-reversed order
    fn run(&self, re: &mut [[f32; B]], im: &mut [[f32; B]]) {
        let n = self.n;
        let mut len = 2;
        while len <= n {
            let (half, step) = (len / 2, n / len);
            for s in (0..n).step_by(len) {
                for k in 0..half {
                    let [wr, wi] = self.tw[k * step];
                    let (a, b) = (s + k, s + k + half);
                    let (ar, ai, br, bi) = (re[a], im[a], re[b], im[b]);
                    for l in 0..B {
                        let (tr, ti) = (br[l] * wr - bi[l] * wi, br[l] * wi + bi[l] * wr);
                        re[a][l] = ar[l] + tr; im[a][l] = ai[l] + ti;
                        re[b][l] = ar[l] - tr; im[b][l] = ai[l] - ti;
                    }
                }
            }
            len *= 2;
        }
    }
}

/// in place, not scaled
pub fn fft3(d: &mut [C], dims: [usize; 3], inv: bool) {
    let [nx, ny, nz] = dims;
    let p = P(d.as_mut_ptr());
    let lines = |n: usize, stride: usize, outer: usize, at: &(dyn Fn(usize, usize) -> usize + Sync), inner: usize| {
        let plan = Plan::new(n, inv);
        par(outer, |o| {
            let p = &p;
            let (mut re, mut im) = (vec![[0f32; B]; n], vec![[0f32; B]; n]);
            let mut i = 0;
            while i < inner {
                let m = B.min(inner - i);
                for l in 0..m { let b = at(o, i + l); for k in 0..n { let v = unsafe { *p.0.add(b + k * stride) }; let r = plan.rev[k] as usize; re[r][l] = v[0]; im[r][l] = v[1]; } }
                plan.run(&mut re, &mut im);
                for l in 0..m { let b = at(o, i + l); for k in 0..n { unsafe { *p.0.add(b + k * stride) = [re[k][l], im[k][l]] } } }
                i += m;
            }
        });
    };
    lines(nx, 1, nz, &|o, i| (o * ny + i) * nx, ny);
    lines(ny, nx, nz, &|o, i| o * ny * nx + i, nx);
    lines(nz, nx * ny, ny, &|o, i| o * nx + i, nx);
}
