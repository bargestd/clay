//! `cargo run --release --example hands -- <clips.bin>`: how far each body's wrists are from the table's top where the clip has
//! them on it (cm over the hip joints: the table's is 26 or 12)
use accra_clips::{math::*, rows, seat, store::*};
fn main() {
    let st = Store::read(&std::fs::read(std::env::args().nth(1).unwrap()).unwrap()).unwrap();
    const BAND: usize = 512;
    let lay = rows::layout(&st, 7, false);
    let (w, all) = (rows::width(st.heads.len()), (lay.rows + lay.legs) as usize);
    let bands = all.div_ceil(BAND);
    let mut out = vec![0u16; w * bands * BAND * 4];
    let t = std::time::Instant::now();
    rows::write(&st, &lay, BAND, &mut out);
    let a = t.elapsed();
    rows::write_legs(&st, &lay, BAND, &mut out);
    println!("{} rows and {} of legs, {} bands of {BAND}, {:.2} MB; {:.1} ms and {:.1} ms", lay.rows, lay.legs, bands, out.len() as f32 * 2e-6, a.as_secs_f32() * 1e3, (t.elapsed() - a).as_secs_f32() * 1e3);
    print!("body heights (hips): ");
    st.heads.iter().for_each(|h| print!("{:.2} ", h[HIPS][1]));
    println!();
    for (k, _) in st.clips.iter().enumerate().filter(|(_, c)| c.flags & F_SEATED != 0 && c.flags >> ON & 3 == 2) {
        print!("clip {k}: ");
        for (s, h) in st.heads.iter().enumerate() {
            // (the row's skinning matrix on the wrist's rest place)
            let texel = |x: usize| { let o = (((lay.table[k][0] as usize) % BAND) * w * bands + (lay.table[k][0] as usize) / BAND * w + x) * 4; [unhalf(out[o]), unhalf(out[o + 1]), unhalf(out[o + 2]), unhalf(out[o + 3])] };
            let y = |b: usize| {
                let m = texel(b * 3 + 1);
                m[0] * h[b][0] + m[1] * h[b][1] + m[2] * h[b][2] + if s == 0 { m[3] } else { texel(NB * 3 + (s - 1) * NB + b)[1] }
            };
            print!("{:.0}/{:.0} ", (y(7) - seat::middle(h)[1]) * 100.0, (y(10) - seat::middle(h)[1]) * 100.0);
        }
        println!();
    }
    // ---- a hand low over the lap: where the middle of its palm is from the thigh under it, for every pair of legs that may be
    // under that clip and every body (cm: across, up from the bone; a thigh is 6 to 9 thick there)
    println!("palms low over the lap, from the thigh's bone (across / up, least and most over the bodies):");
    for (k, c) in st.clips.iter().enumerate().filter(|(_, c)| c.flags & F_SEATED != 0 && c.flags >> ON & 3 != 2) {
        for (side, hand, thigh) in [("left", 7usize, 11usize), ("right", 10, 14)] {
            for (n, p) in st.poses.iter().enumerate().filter(|(n, p)| c.legs >> n & 1 == 1 && !p.ground) {
                let (mut lo, mut hi, mut low) = ([f32::MAX; 4], [f32::MIN; 4], true);
                for (s, h) in st.heads.iter().enumerate() {
                    let texel = |x: usize| { let o = (((lay.table[k][0] as usize) % BAND) * w * bands + (lay.table[k][0] as usize) / BAND * w + x) * 4; [unhalf(out[o]), unhalf(out[o + 1]), unhalf(out[o + 2]), unhalf(out[o + 3])] };
                    let own = if s == 0 { [0.0; 4] } else { texel(NB * 3 + (s - 1) * NB + hand) };
                    let at = |v: V| -> V { std::array::from_fn(|a| { let m = texel(hand * 3 + a); m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + if s == 0 { m[3] } else { own[a] } }) };
                    let along = |d: f32| at(add(h[hand], mul(unit(sub(h[hand], h[hand - 1]), [0.0, -1.0, 0.0]), d)));
                    let (palm, tip) = (along(0.08), along(0.17));
                    let q = seat::legs(p, 4, &st.heads[0], h);
                    let (a, b) = (q[(thigh - 11) / 3 * 3].0, q[(thigh - 11) / 3 * 3 + 1].0);
                    let t = ((palm[2] - a[2]) / (b[2] - a[2])).clamp(0.0, 1.0);
                    let on = add(a, mul(sub(b, a), t));
                    if palm[1] - on[1] > 0.22 || palm[2] < a[2] + 0.05 { low = false }
                    for (j, v) in [palm[0] - on[0], palm[1] - on[1], tip[0] - on[0], tip[1] - on[1]].into_iter().enumerate() { lo[j] = lo[j].min(v); hi[j] = hi[j].max(v) }
                }
                if low { println!("  clip {k} {side} legs {n}: {:.0}..{:.0} / {:.0}..{:.0}, its fingertips {:.0}..{:.0} / {:.0}..{:.0}", lo[0] * 100.0, hi[0] * 100.0, lo[1] * 100.0, hi[1] * 100.0, lo[2] * 100.0, hi[2] * 100.0, lo[3] * 100.0, hi[3] * 100.0) }
            }
        }
    }
}
