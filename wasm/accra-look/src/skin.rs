//! A mesh's skin on the full rig's palette (gpuSkin.ts `skin8Of` and `rigidSkin8`, ported bit for bit): `k` (at most 8)
//! bones a vertex by the rig's order, and their weights, as the palette's slots in two halves of four (the missing at no
//! weight); none when a bone that carries weight has no slot. A garment's (its bones u16) and the body's (u8).

/// gpuSkin.ts skin8Of into `ix` and `w` (8 a vertex: the first half's 4 for every vertex, then the second's); false: a
/// bone with weight has no slot (the TypeScript's null)
pub fn skin8<I: Copy + Into<usize>>(k: usize, index: &[I], weight: &[f32], slot: &[u8], ix: &mut Vec<u8>, w: &mut Vec<f32>) -> bool {
    if k > 8 || k == 0 {
        return false;
    }
    let n = index.len() / k;
    ix.clear();
    ix.resize(8 * n, 0);
    w.clear();
    w.resize(8 * n, 0.0);
    let (ix0, ix1) = ix.split_at_mut(4 * n);
    let (w0, w1) = w.split_at_mut(4 * n);
    for v in 0..n {
        for j in 0..k {
            // (`!wt`: 0, −0, NaN and past the end skipped)
            let wt = match weight.get(k * v + j) {
                Some(&x) if x != 0.0 && !x.is_nan() => x,
                _ => continue,
            };
            let s = match slot.get(index[k * v + j].into()) {
                Some(&s) if s != 255 => s,
                _ => return false,
            };
            let c = 4 * v + (j & 3);
            if j >> 2 == 0 {
                ix0[c] = s;
                w0[c] = wt;
            } else {
                ix1[c] = s;
                w1[c] = wt;
            }
        }
    }
    true
}
