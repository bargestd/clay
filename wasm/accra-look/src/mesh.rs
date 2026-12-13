//! A drawn garment's own loops in view.ts, ported bit for bit: its lowest point (`lowest`), its index with a tucked
//! top's triangles under the waist folded away (`indexOf`), and its render vertices inside the skin (`indexOf`'s
//! `inside`).

/// the lowest y of `pos` (3 a vertex), Infinity for none; a NaN never lower (`p[i] < y`)
pub fn lowest(pos: &[f32]) -> f64 {
    let mut y = f64::INFINITY;
    let mut i = 1;
    while i < pos.len() {
        let p = pos[i] as f64;
        if p < y {
            y = p;
        }
        i += 3;
    }
    y
}

/// view.ts indexOf: `index` into `out`, each triangle `mask` marks (a bit a triangle, packed) folded onto its first
/// corner
pub fn tuck(index: &[u32], mask: &[u32], out: &mut Vec<u32>) {
    out.clear();
    out.extend_from_slice(index);
    // (`t < src.length / 3`: a last part-triangle's too; past the mask's end, no bit)
    let nt = (index.len() + 2) / 3;
    for t in 0..nt {
        let m = mask.get(t >> 5).copied().unwrap_or(0);
        if (m >> (t & 31)) & 1 == 1 {
            let a = out[3 * t];
            if let Some(x) = out.get_mut(3 * t + 1) {
                *x = a;
            }
            if let Some(x) = out.get_mut(3 * t + 2) {
                *x = a;
            }
        }
    }
}

/// view.ts indexOf's `inside`: the vertices whose signed distance to the skin is below 0
pub fn inside(distance: &[f32], out: &mut Vec<u32>) {
    out.clear();
    for (v, &d) in distance.iter().enumerate() {
        if d < 0.0 {
            out.push(v as u32);
        }
    }
}
