//! `cargo run --release --example need -- <clips.bin>`: for each clip, how far (mm at the tips, the rig) the straight line between
//! rows is off with 1, 1/2, 1/3 ... of its frames, and the step over its loop's end beside the step within it
use accra_clips::{math::*, pack::tips, store::*};
fn main() {
    let st = Store::read(&std::fs::read(std::env::args().nth(1).unwrap()).unwrap()).unwrap();
    let rig = st.heads[0];
    let mut l = Local::default();
    for (k, c) in st.clips.iter().enumerate() {
        let n = c.len as usize;
        let mut pose = |t: f32| {
            st.pose(c, t, &mut l);
            tips(&l, &rig, &rig)
        };
        let far = |a: &[V], b: &[V]| a.iter().zip(b).map(|(x, y)| len(sub(*x, *y))).fold(0.0f32, f32::max) * 1000.0;
        let f: Vec<_> = (0..n).map(|i| pose(i as f32 / n as f32)).collect();
        let step = (0..n - 1).map(|i| far(&f[i], &f[i + 1])).fold(0.0, f32::max);
        print!("{k:2} n {n:3} rows {:3} low {:3} step {:5.1} over the end {:5.1} | ", c.rows, c.low, step, far(&f[n - 1], &f[0]));
        for div in [1.25f32, 1.5, 2.0, 2.5, 3.0, 4.0] {
            let r = (n as f32 / div) as usize;
            let at: Vec<_> = (0..r).map(|i| pose(i as f32 / r as f32)).collect();
            let off = (0..n).map(|i| { let x = i as f32 * r as f32 / n as f32; let (a, t) = (x as usize, x.fract()); let m: Vec<V> = (0..at[0].len()).map(|j| lerp(at[a][j], at[(a + 1) % r][j], t)).collect(); far(&m, &f[i]) }).fold(0.0, f32::max);
            print!("{r}:{off:.1} ");
        }
        println!();
    }
}
